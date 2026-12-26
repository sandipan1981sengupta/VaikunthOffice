using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.Configuration;
using Vaikunth.ServiceLibrary;

namespace Vaikunth.UI.Infrastructure;

/// <summary>
/// Signed-in links: a person connects their own Google or Microsoft account once, and the server then reads their
/// files (Google Drive / Docs / Sheets / Slides, OneDrive, SharePoint) with that account, so files that are not shared
/// publicly can be linked too. Only read access is asked for. Turned on per provider by putting its app IDs in
/// configuration (appsettings.Local.json):
///   "LinkedData": {
///     "Google":    { "ClientId": "…", "ClientSecret": "…", "ApiKey": "…", "ProjectNumber": "…" },
///     "Microsoft": { "ClientId": "…", "ClientSecret": "…", "Tenant": "common" }
///   }
/// Each person's refresh token is kept encrypted (ASP.NET Data Protection) in the file store and never sent to the
/// browser; the browser only gets a short-lived Google access token for the Drive file picker.
/// </summary>
public sealed class LinkAccounts(IConfiguration config, IDocumentFileStore files, IDataProtectionProvider dp)
{
    public static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(30) };
    private readonly IDataProtector _protect = dp.CreateProtector("Vaikunth.Links.Accounts.v1");
    private static readonly SemaphoreSlim Gate = new(1, 1);

    public sealed record Provider(string Name, string ClientId, string ClientSecret, string AuthorizeUrl, string TokenUrl, string Scope, string? ApiKey, string? AppId);

    public Provider? Get(string name)
    {
        var s = config.GetSection("LinkedData:" + (name == "google" ? "Google" : name == "microsoft" ? "Microsoft" : "-"));
        var id = s["ClientId"]; var secret = s["ClientSecret"];
        if (string.IsNullOrWhiteSpace(id) || string.IsNullOrWhiteSpace(secret)) return null;
        if (name == "google")
            return new Provider("google", id, secret, "https://accounts.google.com/o/oauth2/v2/auth", "https://oauth2.googleapis.com/token",
                "openid email https://www.googleapis.com/auth/drive.file", s["ApiKey"], s["ProjectNumber"] ?? s["AppId"]);
        var tenant = string.IsNullOrWhiteSpace(s["Tenant"]) ? "common" : s["Tenant"]!;
        return new Provider("microsoft", id, secret, $"https://login.microsoftonline.com/{tenant}/oauth2/v2.0/authorize", $"https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token",
            "openid email offline_access User.Read Files.Read.All", null, null);
    }

    public string AuthorizeUrl(Provider p, string redirect, string state)
    {
        var q = new Dictionary<string, string>
        {
            ["client_id"] = p.ClientId, ["redirect_uri"] = redirect, ["response_type"] = "code", ["scope"] = p.Scope, ["state"] = state,
        };
        if (p.Name == "google") { q["access_type"] = "offline"; q["prompt"] = "consent"; q["include_granted_scopes"] = "true"; }
        else q["prompt"] = "select_account";
        return p.AuthorizeUrl + "?" + string.Join("&", q.Select(kv => kv.Key + "=" + Uri.EscapeDataString(kv.Value)));
    }

    // ------------------------------------------------------------ stored tokens (one file per person, encrypted)
    public sealed class Saved
    {
        public string Refresh { get; set; } = "";
        public string? Email { get; set; }
        public DateTime Connected { get; set; }
        [JsonIgnore] public string? Access { get; set; }
        [JsonIgnore] public DateTime AccessUntil { get; set; }
    }

    private static string PathOf(Guid tenant, Guid user) => $"{tenant:N}/_links/{user:N}.json";
    private static readonly Dictionary<(Guid, string), (string token, DateTime until)> AccessCache = new();

    private async Task<Dictionary<string, Saved>> LoadAsync(Guid tenant, Guid user)
    {
        var text = await files.ReadAsync(PathOf(tenant, user));
        if (string.IsNullOrEmpty(text)) return new();
        try { return JsonSerializer.Deserialize<Dictionary<string, Saved>>(_protect.Unprotect(text)) ?? new(); }
        catch (CryptographicException) { return new(); }
        catch (JsonException) { return new(); }
    }

    private async Task SaveAsync(Guid tenant, Guid user, Dictionary<string, Saved> all)
    {
        var path = PathOf(tenant, user);
        var staged = await files.StageAsync(path, _protect.Protect(JsonSerializer.Serialize(all)));
        files.Commit(staged, path);
    }

    public async Task<Dictionary<string, Saved>> AccountsAsync(Guid tenant, Guid user) => await LoadAsync(tenant, user);

    /// <summary>Swaps the sign-in code for tokens and keeps the refresh token.</summary>
    public async Task<string?> ConnectAsync(Provider p, Guid tenant, Guid user, string code, string redirect, CancellationToken ct)
    {
        var form = new Dictionary<string, string> { ["client_id"] = p.ClientId, ["client_secret"] = p.ClientSecret, ["code"] = code, ["redirect_uri"] = redirect, ["grant_type"] = "authorization_code" };
        if (p.Name == "microsoft") form["scope"] = p.Scope;
        using var res = await Http.PostAsync(p.TokenUrl, new FormUrlEncodedContent(form), ct);
        var json = await res.Content.ReadAsStringAsync(ct);
        if (!res.IsSuccessStatusCode) return "The sign-in didn't finish (" + (int)res.StatusCode + "). Try again.";
        using var doc = JsonDocument.Parse(json);
        var refresh = doc.RootElement.TryGetProperty("refresh_token", out var r) ? r.GetString() : null;
        if (string.IsNullOrEmpty(refresh)) return "The account didn't allow offline reading. Try again and accept every permission.";
        var email = doc.RootElement.TryGetProperty("id_token", out var idt) ? EmailOf(idt.GetString()) : null;
        await Gate.WaitAsync(ct);
        try
        {
            var all = await LoadAsync(tenant, user);
            all[p.Name] = new Saved { Refresh = refresh!, Email = email, Connected = DateTime.UtcNow };
            await SaveAsync(tenant, user, all);
        }
        finally { Gate.Release(); }
        lock (AccessCache) AccessCache.Remove((user, p.Name));
        return null;
    }

    public async Task DisconnectAsync(string provider, Guid tenant, Guid user)
    {
        await Gate.WaitAsync();
        try { var all = await LoadAsync(tenant, user); if (all.Remove(provider)) await SaveAsync(tenant, user, all); }
        finally { Gate.Release(); }
        lock (AccessCache) AccessCache.Remove((user, provider));
    }

    /// <summary>A current access token for the person's account, or null when they haven't connected it (or it was revoked).</summary>
    public async Task<string?> AccessTokenAsync(string provider, Guid tenant, Guid user, CancellationToken ct)
    {
        lock (AccessCache) if (AccessCache.TryGetValue((user, provider), out var c) && c.until > DateTime.UtcNow.AddMinutes(1)) return c.token;
        var p = Get(provider); if (p is null) return null;
        var all = await LoadAsync(tenant, user);
        if (!all.TryGetValue(provider, out var saved)) return null;
        var form = new Dictionary<string, string> { ["client_id"] = p.ClientId, ["client_secret"] = p.ClientSecret, ["refresh_token"] = saved.Refresh, ["grant_type"] = "refresh_token" };
        if (p.Name == "microsoft") form["scope"] = p.Scope;
        using var res = await Http.PostAsync(p.TokenUrl, new FormUrlEncodedContent(form), ct);
        if (!res.IsSuccessStatusCode) return null;
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync(ct));
        var token = doc.RootElement.GetProperty("access_token").GetString();
        var secs = doc.RootElement.TryGetProperty("expires_in", out var e) && e.TryGetInt32(out var n) ? n : 3000;
        // Microsoft may hand out a new refresh token: keep it
        if (doc.RootElement.TryGetProperty("refresh_token", out var nr) && nr.GetString() is string fresh && fresh != saved.Refresh)
        {
            await Gate.WaitAsync(ct);
            try { var again = await LoadAsync(tenant, user); if (again.TryGetValue(provider, out var s2)) { s2.Refresh = fresh; await SaveAsync(tenant, user, again); } }
            finally { Gate.Release(); }
        }
        if (string.IsNullOrEmpty(token)) return null;
        lock (AccessCache) AccessCache[(user, provider)] = (token!, DateTime.UtcNow.AddSeconds(secs));
        return token;
    }

    /// <summary>The email inside the sign-in's ID token (only shown to the person; the token came straight from the provider over TLS).</summary>
    private static string? EmailOf(string? idToken)
    {
        if (string.IsNullOrEmpty(idToken)) return null;
        var parts = idToken.Split('.'); if (parts.Length < 2) return null;
        try
        {
            var b = parts[1].Replace('-', '+').Replace('_', '/'); b = b.PadRight(b.Length + (4 - b.Length % 4) % 4, '=');
            using var doc = JsonDocument.Parse(Convert.FromBase64String(b));
            foreach (var k in new[] { "email", "preferred_username", "upn" })
                if (doc.RootElement.TryGetProperty(k, out var v) && v.GetString() is string s && s.Contains('@')) return s;
        }
        catch (Exception x) when (x is FormatException or JsonException) { }
        return null;
    }

    public static AuthenticationHeaderValue Bearer(string token) => new("Bearer", token);
}
