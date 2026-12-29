using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;
using Vaikunth.DtoLibrary;

namespace Vaikunth.ServiceLibrary;

/// <summary>
/// Small settings and lists that belong to a client but don't need a database table (brand kit, approvals, forms, schedules,
/// viewer links). Each is one JSON file beside the client's documents, so backups and "delete client" take them along.
/// One writer at a time per file; a file is written to a temporary name first, so a crash never leaves half a file.
/// </summary>
public sealed class SuiteData(IDocumentFileStore store)
{
    private static readonly ConcurrentDictionary<string, SemaphoreSlim> Gates = new(StringComparer.OrdinalIgnoreCase);
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = false };

    /// <summary>A client's own file, e.g. ClientPath(tenant, "approvals.json").</summary>
    public static string ClientPath(Guid tenant, string name) => $"{tenant:N}/Suite/{name}";
    public string FullPath(string path) => store.FullPathOf(path);

    public async Task<T> ReadAsync<T>(string path) where T : new()
    {
        var full = store.FullPathOf(path);
        if (!File.Exists(full)) return new T();
        try { return JsonSerializer.Deserialize<T>(await File.ReadAllTextAsync(full), Json) ?? new T(); }
        catch (JsonException) { return new T(); }
    }

    /// <summary>Reads, changes and writes back in one go. The function's answer is returned.</summary>
    public async Task<TOut> ChangeAsync<T, TOut>(string path, Func<T, TOut> change) where T : new()
    {
        var full = store.FullPathOf(path);
        var gate = Gates.GetOrAdd(full, _ => new SemaphoreSlim(1, 1));
        await gate.WaitAsync();
        try
        {
            var value = await ReadAsync<T>(path);
            var result = change(value);
            Directory.CreateDirectory(Path.GetDirectoryName(full)!);
            var temp = full + "." + Guid.NewGuid().ToString("N")[..8] + ".saving";
            await File.WriteAllTextAsync(temp, JsonSerializer.Serialize(value, Json));
            File.Move(temp, full, overwrite: true);
            return result;
        }
        finally { gate.Release(); }
    }
    public Task ChangeAsync<T>(string path, Action<T> change) where T : new() => ChangeAsync<T, bool>(path, v => { change(v); return true; });

    public void Delete(string path) { var full = store.FullPathOf(path); if (File.Exists(full)) File.Delete(full); }

    // ---- links that work without signing in: a long random secret that points at one client's one thing ----
    public sealed class LinkTarget
    {
        public string Kind { get; set; } = "";
        public Guid Tenant { get; set; }
        public Guid Owner { get; set; }
        public Guid Doc { get; set; }
        public string Id { get; set; } = "";
        public DateTime? ExpiresUtc { get; set; }
    }
    private static readonly Regex TokenShape = new("^[A-Za-z0-9_-]{20,64}$", RegexOptions.Compiled);
    private static string LinkPath(string token) => $"links/{token}.json";
    public static string NewToken(int bytes = 24) => Convert.ToBase64String(RandomNumberGenerator.GetBytes(bytes)).Replace('+', '-').Replace('/', '_').TrimEnd('=');

    public async Task<string> MakeLinkAsync(LinkTarget target)
    {
        var token = NewToken();
        await ChangeAsync<LinkTarget>(LinkPath(token), t => { t.Kind = target.Kind; t.Tenant = target.Tenant; t.Owner = target.Owner; t.Doc = target.Doc; t.Id = target.Id; t.ExpiresUtc = target.ExpiresUtc; });
        return token;
    }
    public async Task<LinkTarget?> OpenLinkAsync(string? token, string kind)
    {
        if (token is null || !TokenShape.IsMatch(token) || !File.Exists(store.FullPathOf(LinkPath(token)))) return null;
        var t = await ReadAsync<LinkTarget>(LinkPath(token));
        return t.Kind == kind && (t.ExpiresUtc is null || t.ExpiresUtc > DateTime.UtcNow) ? t : null;
    }
    public void CloseLink(string? token) { if (token is not null && TokenShape.IsMatch(token)) Delete(LinkPath(token)); }
}

/// <summary>Company brand kit: set once by the client admin, used by every new file.</summary>
public sealed class BrandKit
{
    public bool On { get; set; }
    public string Company { get; set; } = "";
    public string Tagline { get; set; } = "";
    public string Address { get; set; } = "";
    public string Phone { get; set; } = "";
    public string Email { get; set; } = "";
    public string Web { get; set; } = "";
    public string Gstin { get; set; } = "";
    public string Primary { get; set; } = "#1E2060";
    public string Accent { get; set; } = "#E8B04B";
    /// <summary>modern | classic | clean | friendly | book | report</summary>
    public string Fonts { get; set; } = "modern";
    /// <summary>left | center | band</summary>
    public string Letterhead { get; set; } = "left";
    public string Footer { get; set; } = "";
    /// <summary>The logo as a data: address (PNG or JPEG, made small in the browser before it is sent).</summary>
    public string Logo { get; set; } = "";
    public double LogoRatio { get; set; } = 1;
    public bool OnPages { get; set; } = true;
    public bool OnSlides { get; set; } = true;
    public bool OnWorkbook { get; set; } = true;
    public bool OnPlanner { get; set; } = true;
    /// <summary>New diagrams start in the company's colours.</summary>
    public bool OnCanvas { get; set; } = true;
    /// <summary>Also put the logo and company name in the first rows of a new sheet.</summary>
    public bool SheetTop { get; set; }
    public DateTime? SavedUtc { get; set; }
}

public sealed class ApprovalStep
{
    public DateTime At { get; set; }
    public string By { get; set; } = "";
    /// <summary>sent | approved | rejected | cancelled | sentAgain</summary>
    public string What { get; set; } = "";
    public string Note { get; set; } = "";
}

/// <summary>One request: "please approve this file".</summary>
public sealed class ApprovalItem
{
    public string Id { get; set; } = "";
    public Guid Doc { get; set; }
    public SuiteApp App { get; set; }
    public string Title { get; set; } = "";
    public Guid FromId { get; set; }
    public string FromName { get; set; } = "";
    public Guid ToId { get; set; }
    public string ToName { get; set; } = "";
    public string Note { get; set; } = "";
    public DateOnly? Due { get; set; }
    /// <summary>waiting | approved | rejected | cancelled</summary>
    public string State { get; set; } = "waiting";
    public string Answer { get; set; } = "";
    public DateTime SentUtc { get; set; }
    public DateTime? DoneUtc { get; set; }
    /// <summary>A fingerprint of the file's content when it was approved, to show if it changed afterwards.</summary>
    public string Fingerprint { get; set; } = "";
    public List<ApprovalStep> Log { get; set; } = new();
}
public sealed class ApprovalBook { public List<ApprovalItem> Items { get; set; } = new(); }

/// <summary>Sends files for approval and keeps the answers. Notices go to the person's Inbox, and by email when mail is set up.</summary>
public sealed class ApprovalDesk(SuiteData data, IDocumentService documents, IUserService users, IMailService mail, IAppEmailSender email, IComplianceService compliance)
{
    private static string PathOf(Guid t) => SuiteData.ClientPath(t, "approvals.json");
    public static string Print(string content) => Convert.ToHexString(SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(Stable(content)))).ToLowerInvariant()[..32];
    /// <summary>What counts as the file's content: where the reader left off, the zoom and the saved versions don't.</summary>
    private static string Stable(string content)
    {
        try
        {
            if (System.Text.Json.Nodes.JsonNode.Parse(content) is System.Text.Json.Nodes.JsonObject o)
            {
                foreach (var k in new[] { "lastPage", "zoom", "versions", "view", "lastView" }) o.Remove(k);
                return o.ToJsonString();
            }
        }
        catch (JsonException) { }
        return content;
    }

    public async Task<List<ApprovalItem>> MineAsync(Guid tenant, Guid me) =>
        (await data.ReadAsync<ApprovalBook>(PathOf(tenant))).Items.Where(i => i.FromId == me || i.ToId == me).OrderByDescending(i => i.DoneUtc ?? i.SentUtc).ToList();
    public async Task<int> WaitingForAsync(Guid tenant, Guid me) =>
        (await data.ReadAsync<ApprovalBook>(PathOf(tenant))).Items.Count(i => i.ToId == me && i.State == "waiting");

    /// <summary>The newest request about a file (for the bar at the top of the editor), with "changed since approved".</summary>
    public async Task<(ApprovalItem? Item, bool Changed)> ForFileAsync(Guid tenant, Guid me, Guid doc)
    {
        var it = (await data.ReadAsync<ApprovalBook>(PathOf(tenant))).Items.Where(i => i.Doc == doc && i.State != "cancelled").OrderByDescending(i => i.SentUtc).FirstOrDefault();
        if (it is null) return (null, false);
        var changed = false;
        if (it.State == "approved" && it.Fingerprint.Length > 0 && await documents.GetAsync(tenant, me, doc) is { } d) changed = Print(d.Content) != it.Fingerprint;
        return (it, changed);
    }

    public async Task<string?> SendAsync(Guid tenant, Guid me, string myName, Guid doc, Guid to, string note, DateOnly? due, string baseUrl, Func<SuiteApp, Guid, string> urlOf)
    {
        if (to == me) return "Pick someone else: you can't approve your own request.";
        var d = await documents.GetAsync(tenant, me, doc);
        if (d is null) return "This file isn't there any more.";
        var person = (await users.ListForTenantAsync(tenant)).FirstOrDefault(p => p.UserId == to && p.IsActive);
        if (person is null) return "That person isn't in your company any more.";
        if (!await documents.ShareAsync(tenant, me, doc, to, false)) return "Only someone who owns or can edit this file may send it for approval.";
        note = Clip(note, 1000);
        await data.ChangeAsync<ApprovalBook>(PathOf(tenant), b =>
        {
            var old = b.Items.FirstOrDefault(i => i.Doc == doc && i.State == "waiting");
            if (old is not null) { old.State = "cancelled"; old.DoneUtc = DateTime.UtcNow; old.Log.Add(new ApprovalStep { At = DateTime.UtcNow, By = myName, What = "sentAgain" }); }
            b.Items.Add(new ApprovalItem
            {
                Id = Guid.NewGuid().ToString("N"), Doc = doc, App = d.App, Title = d.Title, FromId = me, FromName = myName, ToId = to, ToName = person.DisplayName,
                Note = note, Due = due, SentUtc = DateTime.UtcNow, Log = [new ApprovalStep { At = DateTime.UtcNow, By = myName, What = "sent", Note = note }]
            });
            if (b.Items.Count > 3000) b.Items.RemoveRange(0, b.Items.Count - 3000);
        });
        await compliance.AuditAsync(tenant, me, "approval-sent", doc, $"to {person.DisplayName}");
        await NoticeAsync(tenant, me, person, $"Please approve: {d.Title}",
            $"<p><b>{E(myName)}</b> asks you to approve <b>{E(d.Title)}</b>{(due is DateOnly dd ? $" by <b>{dd:d MMM yyyy}</b>" : "")}.</p>" + (note.Length > 0 ? $"<blockquote>{E(note)}</blockquote>" : ""),
            baseUrl, urlOf(d.App, doc), "Open and approve");
        return null;
    }

    public async Task<(string? Error, ApprovalItem? Item)> AnswerAsync(Guid tenant, Guid me, string myName, string id, bool approve, string note, string baseUrl, Func<SuiteApp, Guid, string> urlOf)
    {
        note = Clip(note, 1000);
        if (!approve && note.Trim().Length < 3) return ("Say what needs to change, so they know what to do.", null);
        var peek = (await data.ReadAsync<ApprovalBook>(PathOf(tenant))).Items.FirstOrDefault(i => i.Id == id);
        if (peek is null || peek.ToId != me) return ("This request isn't for you.", null);
        var d = await documents.GetAsync(tenant, me, peek.Doc);
        if (d is null) return ("This file isn't there any more.", null);
        var print = Print(d.Content);
        var item = await data.ChangeAsync<ApprovalBook, ApprovalItem?>(PathOf(tenant), b =>
        {
            var it = b.Items.FirstOrDefault(i => i.Id == id);
            if (it is null || it.State != "waiting") return null;
            it.State = approve ? "approved" : "rejected"; it.Answer = note; it.DoneUtc = DateTime.UtcNow; it.Fingerprint = approve ? print : "";
            it.Log.Add(new ApprovalStep { At = DateTime.UtcNow, By = myName, What = it.State, Note = note });
            return it;
        });
        if (item is null) return ("This request was already answered or taken back.", null);
        await compliance.AuditAsync(tenant, me, approve ? "approved" : "rejected", item.Doc, note);
        var from = (await users.ListForTenantAsync(tenant)).FirstOrDefault(p => p.UserId == item.FromId);
        if (from is not null)
            await NoticeAsync(tenant, me, from, (approve ? "Approved: " : "Changes needed: ") + item.Title,
                $"<p><b>{E(myName)}</b> {(approve ? "approved" : "did not approve")} <b>{E(item.Title)}</b>.</p>" + (note.Length > 0 ? $"<blockquote>{E(note)}</blockquote>" : ""), baseUrl, urlOf(item.App, item.Doc), "Open the file");
        return (null, item);
    }

    public Task<bool> CancelAsync(Guid tenant, Guid me, string myName, string id) => data.ChangeAsync<ApprovalBook, bool>(PathOf(tenant), b =>
    {
        var it = b.Items.FirstOrDefault(i => i.Id == id && i.FromId == me && i.State == "waiting");
        if (it is null) return false;
        it.State = "cancelled"; it.DoneUtc = DateTime.UtcNow; it.Log.Add(new ApprovalStep { At = DateTime.UtcNow, By = myName, What = "cancelled" });
        return true;
    });

    /// <summary>A message in the person's Inbox, and an email when a mail server is set up. Never throws. True when at least one went out.</summary>
    public async Task<bool> NoticeAsync(Guid tenant, Guid me, TeamMemberDto to, string subject, string html, string baseUrl, string url, string button)
    {
        var ok = false;
        try
        {
            ok = (await mail.SaveAsync(tenant, me, new MailSend { ToText = $"{to.DisplayName} <{to.Email}>", Subject = Clip(subject, 200), BodyHtml = html + $"<p><a href=\"{url}\">{E(button)}</a></p>", Recipients = [to.UserId] })).Succeeded;
        }
        catch (Exception) { /* no Inbox tables yet: the email below still goes */ }
        if (email.IsConfigured)
            ok |= await email.SendAsync(to.Email, Clip(subject, 200), html + $"<p><a href=\"{baseUrl}{url}\" style=\"display:inline-block;padding:10px 18px;border-radius:8px;background:#1E2060;color:#fff;text-decoration:none\">{E(button)}</a></p>");
        return ok;
    }

    private static string E(string s) => System.Net.WebUtility.HtmlEncode(s);
    private static string Clip(string? s, int n) { s = (s ?? "").Trim(); return s.Length > n ? s[..n] : s; }
}
