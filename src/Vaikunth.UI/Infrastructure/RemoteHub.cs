using System.Collections.Concurrent;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.SignalR;
using Vaikunth.ServiceLibrary;

namespace Vaikunth.UI.Infrastructure;

/// <summary>Slows down anyone who sends too much through a public link. People of one office often share an address, so the limits are generous.</summary>
public static class LinkGuard
{
    private static readonly ConcurrentDictionary<string, (DateTime Minute, int Count)> Busy = new();
    public static bool TooFast(HttpContext http, string token, int perMinute)
    {
        if (Busy.Count > 20000) Busy.Clear();
        var now = DateTime.UtcNow; now = new DateTime(now.Year, now.Month, now.Day, now.Hour, now.Minute, 0, DateTimeKind.Utc);
        return Busy.AddOrUpdate(token + http.Connection.RemoteIpAddress, (now, 1), (_, o) => o.Minute == now ? (now, o.Count + 1) : (now, 1)).Count > perMinute;
    }
}

/// <summary>The phone as a remote for a slide show. The computer that shows opens a session and draws its QR code; a phone that has the
/// code joins it and sends next, back, black and the pointer. The phone gets the slide number, title and speaker notes. Nothing is stored:
/// a session lives in memory, belongs to the person who opened it and ends after 12 hours or when the show's window is closed for 10 minutes.</summary>
[AllowAnonymous]
public sealed class RemoteHub : Hub
{
    private sealed class Session { public Guid Owner; public string Host = ""; public string State = "{}"; public DateTime Seen = DateTime.UtcNow, Made = DateTime.UtcNow; }
    private static readonly ConcurrentDictionary<string, Session> Sessions = new();
    private static readonly Regex Shape = new("^(next|prev|black|end|first|start|pointerOff|goto:[0-9]{1,4}|pointer:[0-9.]{1,6},[0-9.]{1,6})$", RegexOptions.Compiled);
    private const string Mine = "remote";

    public static bool Exists(string? token) => token is not null && Sessions.ContainsKey(token);

    /// <summary>Opens a session, or takes the person's own one back after the connection dropped.</summary>
    [Authorize]
    public async Task<string> Open(string? token)
    {
        var now = DateTime.UtcNow;
        foreach (var old in Sessions.Where(s => s.Value.Made < now.AddHours(-12) || (s.Value.Host == "" && s.Value.Seen < now.AddMinutes(-10))).ToList()) Sessions.TryRemove(old.Key, out _);
        var me = Context.User!.UserId();
        if (token is null || !Sessions.TryGetValue(token, out var s) || s.Owner != me) { token = SuiteData.NewToken(12); s = new Session { Owner = me }; Sessions[token] = s; }
        s.Host = Context.ConnectionId; s.Seen = now;
        Context.Items[Mine] = "host:" + token;
        await Clients.Group("phones:" + token).SendAsync("host", true);
        return token;
    }

    /// <summary>What the show is at now, for the phones.</summary>
    public Task State(string json)
    {
        if (Of("host:") is not { } t || !Sessions.TryGetValue(t, out var s) || json is null || json.Length > 24000) return Task.CompletedTask;
        s.State = json; s.Seen = DateTime.UtcNow;
        return Clients.Group("phones:" + t).SendAsync("state", json);
    }

    public async Task<string?> Join(string token)
    {
        if (token is null || !Sessions.TryGetValue(token, out var s)) return null;
        Context.Items[Mine] = "phone:" + token;
        await Groups.AddToGroupAsync(Context.ConnectionId, "phones:" + token);
        if (s.Host.Length > 0) await Clients.Client(s.Host).SendAsync("phone", true);
        return s.State;
    }

    public Task Cmd(string cmd)
    {
        if (Of("phone:") is not { } t || !Sessions.TryGetValue(t, out var s) || s.Host.Length == 0 || cmd is null || !Shape.IsMatch(cmd)) return Task.CompletedTask;
        return Clients.Client(s.Host).SendAsync("cmd", cmd);
    }

    public Task Close() { if (Of("host:") is { } t && Sessions.TryRemove(t, out _)) return Clients.Group("phones:" + t).SendAsync("closed"); return Task.CompletedTask; }

    public override async Task OnDisconnectedAsync(Exception? why)
    {
        if (Of("host:") is { } t && Sessions.TryGetValue(t, out var s) && s.Host == Context.ConnectionId) { s.Host = ""; s.Seen = DateTime.UtcNow; await Clients.Group("phones:" + t).SendAsync("host", false); }
        await base.OnDisconnectedAsync(why);
    }

    private string? Of(string kind) => Context.Items.TryGetValue(Mine, out var v) && v is string x && x.StartsWith(kind) ? x[kind.Length..] : null;
}
