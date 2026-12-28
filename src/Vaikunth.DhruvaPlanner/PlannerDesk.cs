using System.Globalization;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;

namespace Vaikunth.DhruvaPlanner;

/// <summary>WhatsApp Business (Cloud API) account, appsettings "WhatsApp". Empty Token = off: reminders then go to the Inbox and by email only.</summary>
public sealed class WhatsAppOptions
{
    public string Token { get; set; } = "";
    /// <summary>The "Phone number ID" of the WhatsApp Business account (not the phone number).</summary>
    public string PhoneNumberId { get; set; } = "";
    /// <summary>The approved template. Its body needs four blanks: {{1}} name, {{2}} project, {{3}} tasks, {{4}} link.</summary>
    public string Template { get; set; } = "task_reminder";
    public string Language { get; set; } = "en";
    public string ApiUrl { get; set; } = "https://graph.facebook.com/v24.0";
    /// <summary>Put before numbers written without a country code.</summary>
    public string CountryCode { get; set; } = "91";
    public bool Ready => Token.Length > 0 && PhoneNumberId.Length > 0;
}

public sealed class WhatsAppSender(IOptions<WhatsAppOptions> options, IHttpClientFactory http, ILogger<WhatsAppSender> log)
{
    public WhatsAppOptions Options => options.Value;

    /// <summary>Digits with the country code, or "" when it isn't a phone number.</summary>
    public string Number(string? phone)
    {
        var plus = (phone ?? "").Trim().StartsWith('+');
        var d = Regex.Replace(phone ?? "", "[^0-9]", "");
        if (!plus) { if (d.StartsWith("00")) d = d[2..]; else { d = d.TrimStart('0'); if (d.Length == 10) d = Options.CountryCode + d; } }
        return d.Length is >= 11 and <= 15 ? d : "";
    }

    /// <summary>Sends the template. Returns what went wrong, or null.</summary>
    public async Task<string?> SendAsync(string number, params string[] blanks)
    {
        var o = Options;
        using var msg = new HttpRequestMessage(HttpMethod.Post, $"{o.ApiUrl.TrimEnd('/')}/{o.PhoneNumberId}/messages");
        msg.Headers.Authorization = new AuthenticationHeaderValue("Bearer", o.Token);
        // WhatsApp refuses line breaks, tabs and long runs of spaces inside a blank
        msg.Content = JsonContent.Create(new
        {
            messaging_product = "whatsapp", recipient_type = "individual", to = number, type = "template",
            template = new { name = o.Template, language = new { code = o.Language }, components = new[] { new { type = "body", parameters = blanks.Select(b => new { type = "text", text = Regex.Replace(b, @"\s+", " ").Trim() }).ToArray() } } }
        });
        try
        {
            using var client = http.CreateClient("whatsapp"); client.Timeout = TimeSpan.FromSeconds(20);
            using var res = await client.SendAsync(msg);
            if (res.IsSuccessStatusCode) return null;
            var body = await res.Content.ReadAsStringAsync();
            string? why = null; try { why = (string?)JsonNode.Parse(body)?["error"]?["message"]; } catch (JsonException) { }
            log.LogWarning("WhatsApp refused a reminder ({Status}): {Why}", (int)res.StatusCode, why ?? "no reason given");
            return why ?? $"WhatsApp answered {(int)res.StatusCode}";
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException) { log.LogWarning(ex, "WhatsApp couldn't be reached."); return "WhatsApp couldn't be reached"; }
    }
}

/// <summary>What someone sent from their phone. Kept apart from the plan as well, so an open editor that saves its own copy never loses it.</summary>
public sealed class PhoneUpdate
{
    public int Seq { get; set; }
    public string Task { get; set; } = "";
    public string By { get; set; } = "";
    public DateTime At { get; set; }
    public int? Progress { get; set; }
    public string Note { get; set; } = "";
    public bool Stuck { get; set; }
    public PlannerFileDto? File { get; set; }
}
public sealed class PhoneBook
{
    public int Seq { get; set; }
    public List<PhoneUpdate> Updates { get; set; } = new();
    /// <summary>A person's name → the secret part of their own link.</summary>
    public Dictionary<string, string> Links { get; set; } = new();
}
public sealed class LateReminder
{
    public Guid Tenant { get; set; }
    public Guid Owner { get; set; }
    public Guid Doc { get; set; }
    public string Time { get; set; } = "09:00";
    public string Zone { get; set; } = "Asia/Kolkata";
    /// <summary>Also tell people about tasks that finish today or tomorrow.</summary>
    public bool Soon { get; set; } = true;
    public string BaseUrl { get; set; } = "";
    public DateTime NextUtc { get; set; }
    public DateTime? LastUtc { get; set; }
    public string Last { get; set; } = "";
}
public sealed class ReminderBook { public List<LateReminder> Items { get; set; } = new(); }

public sealed record PhoneTask(Guid Doc, string Id, string Title, string Phase, DateOnly? Start, DateOnly? Due, int Progress, bool Milestone, bool Done, string Owner, string Notes, List<PlannerFileDto> Files, List<PlannerCommentDto> Comments);

/// <summary>The phone page of Dhruva Planner, everyone's own link, and the daily reminder for late tasks.</summary>
public sealed class PlannerDesk(SuiteData data, IDocumentService documents, IUserService users, ApprovalDesk notices, WhatsAppSender whatsapp)
{
    public const string LinkKind = "plannertasks", RemindPath = "schedules/planner.json";
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<Guid, SemaphoreSlim> Locks = new();
    private static string BookPath(Guid tenant, Guid doc) => $"{tenant:N}/PlannerPhone/{doc:N}.json";
    private static string E(string s) => System.Net.WebUtility.HtmlEncode(s);
    private static string Clip(string? s, int n) { s = (s ?? "").Trim(); return s.Length > n ? s[..n] : s; }
    public WhatsAppSender WhatsApp => whatsapp;

    public Task<PhoneBook> BookAsync(Guid tenant, Guid doc) => data.ReadAsync<PhoneBook>(BookPath(tenant, doc));

    // ---------------- reading ----------------
    private static JsonObject? Parse(string content) { try { return JsonNode.Parse(content) as JsonObject; } catch (JsonException) { return null; } }
    private static string S(JsonNode? n) => n is JsonValue v && v.TryGetValue<string>(out var s) ? s : "";
    private static int I(JsonNode? n) => n is JsonValue v && v.TryGetValue<double>(out var d) ? (int)d : 0;
    private static bool B(JsonNode? n) => n is JsonValue v && v.TryGetValue<bool>(out var b) && b;
    private static DateOnly? D(JsonNode? n) => S(n) is { Length: >= 10 } s && DateOnly.TryParseExact(s[..10], "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) ? d : null;
    private static List<JsonObject> TasksOf(JsonObject root) => (root["tasks"] as JsonArray)?.OfType<JsonObject>().ToList() ?? new();

    /// <summary>Puts updates the plan doesn't have yet into it. True when something changed.</summary>
    public static bool Apply(JsonObject root, PhoneBook book)
    {
        var have = I(root["phoneSeq"]); var fresh = book.Updates.Where(u => u.Seq > have).OrderBy(u => u.Seq).ToList();
        if (fresh.Count == 0) return false;
        var tasks = TasksOf(root); var cols = (root["columns"] as JsonArray)?.OfType<JsonObject>().Select(c => S(c["key"])).Where(k => k.Length > 0).ToList() ?? new();
        var doneKey = cols.Contains("done") ? "done" : cols.LastOrDefault() ?? "done"; var first = cols.FirstOrDefault() ?? "todo";
        foreach (var u in fresh)
        {
            if (tasks.FirstOrDefault(t => S(t["id"]) == u.Task) is not { } t) continue;
            if (u.Progress is int p)
            {
                t["progress"] = p; var st = S(t["status"]);
                if (p >= 100) t["status"] = doneKey;
                else if (st == doneKey || (p > 0 && (st == first || st.Length == 0))) t["status"] = cols.FirstOrDefault(c => c != first && c != doneKey) ?? first;
            }
            JsonArray Arr(string k) { if (t[k] is not JsonArray a) t[k] = a = new JsonArray(); return a; }
            JsonObject Line(string text) => new() { ["by"] = u.By, ["at"] = u.At, ["text"] = text };
            if (u.Note.Length > 0 || u.Stuck) Arr("comments").Add(Line((u.Stuck ? "Stuck: " : "") + (u.Note.Length > 0 ? u.Note : "needs help")));
            if (u.File is { } f) Arr("files").Add(JsonSerializer.SerializeToNode(f, JsonSerializerOptions.Web));
            Arr("log").Add(Line("updated from the phone" + (u.Progress is int q ? $": {q}%" : "") + (u.File is null ? "" : ", added a photo")));
        }
        root["phoneSeq"] = fresh[^1].Seq; return true;
    }

    private static bool Mine(JsonObject t, string name) => S(t["owner"]).Equals(name, StringComparison.OrdinalIgnoreCase) ||
        (t["assign"] as JsonArray)?.OfType<JsonObject>().Any(a => S(a["name"]).Equals(name, StringComparison.OrdinalIgnoreCase)) == true;

    /// <summary>The person's tasks in one plan, late first. Finished ones stay for 14 days.</summary>
    public static List<PhoneTask> TasksFor(JsonObject root, Guid doc, string name)
    {
        var tasks = TasksOf(root); var list = new List<PhoneTask>(); var phase = new List<string>(); var today = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(5.5));
        for (var i = 0; i < tasks.Count; i++)
        {
            var t = tasks[i]; var lv = Math.Max(0, I(t["level"])); var sum = i + 1 < tasks.Count && I(tasks[i + 1]["level"]) > lv;
            if (phase.Count > lv) phase.RemoveRange(lv, phase.Count - lv); while (phase.Count < lv) phase.Add("");
            if (sum) { phase.Add(S(t["title"])); continue; }
            if (!Mine(t, name) || B(t["inactive"])) continue;
            var done = S(t["status"]) == "done" || I(t["progress"]) >= 100; var due = D(t["due"]);
            if (done && due is DateOnly dd && dd < today.AddDays(-14)) continue;
            List<T> L<T>(string k) { try { return t[k].Deserialize<List<T>>(JsonSerializerOptions.Web) ?? new(); } catch (JsonException) { return new(); } }
            list.Add(new PhoneTask(doc, S(t["id"]), S(t["title"]), phase.LastOrDefault(p => p.Length > 0) ?? "", D(t["start"]), due, done ? 100 : I(t["progress"]), B(t["milestone"]), done, S(t["owner"]), Clip(S(t["notes"]), 2000), L<PlannerFileDto>("files"), L<PlannerCommentDto>("comments").TakeLast(5).ToList()));
        }
        return list.OrderBy(t => t.Done).ThenBy(t => t.Due ?? DateOnly.MaxValue).ToList();
    }

    public async Task<(DocumentDto Doc, JsonObject Root)?> PlanAsync(Guid tenant, Guid user, Guid doc)
    {
        if (await documents.GetAsync(tenant, user, doc) is not { App: SuiteApp.Planner } d || Parse(d.Content) is not { } root) return null;
        Apply(root, await BookAsync(tenant, doc)); return (d, root);
    }

    /// <summary>Everything of mine in every project I can open.</summary>
    public async Task<List<(string Title, List<PhoneTask> Tasks)>> MineAsync(Guid tenant, Guid user, string name)
    {
        var all = new List<(string, List<PhoneTask>)>();
        foreach (var s in await documents.RecentAsync(tenant, user, SuiteApp.Planner, 60))
            if (await PlanAsync(tenant, user, s.DocumentId) is { } p && TasksFor(p.Root, s.DocumentId, name) is { Count: > 0 } l) all.Add((p.Doc.Title, l));
        return all;
    }

    // ---------------- writing ----------------
    public async Task<string?> UpdateAsync(Guid tenant, Guid user, Guid doc, string name, PhoneUpdate u, string baseUrl)
    {
        if (await PlanAsync(tenant, user, doc) is not { } plan) return "This project isn't there any more.";
        if (TasksOf(plan.Root).FirstOrDefault(t => S(t["id"]) == u.Task) is not { } task || !Mine(task, name)) return "This task isn't yours any more. Load the page again.";
        if (u.Progress is int p) u.Progress = Math.Clamp(p, 0, 100);
        u.Note = Clip(u.Note, 1000); u.By = name; u.At = DateTime.UtcNow;
        if (u.Progress is null && u.Note.Length == 0 && u.File is null && !u.Stuck) return "Nothing to send yet.";
        await data.ChangeAsync<PhoneBook>(BookPath(tenant, doc), b => { u.Seq = ++b.Seq; b.Updates.Add(u); if (b.Updates.Count > 2000) b.Updates.RemoveRange(0, b.Updates.Count - 2000); });
        var gate = Locks.GetOrAdd(doc, _ => new SemaphoreSlim(1, 1)); await gate.WaitAsync();
        try
        {
            if (await documents.GetAsync(tenant, plan.Doc.OwnerId, doc) is { } d && Parse(d.Content) is { } root && Apply(root, await BookAsync(tenant, doc)))
                await documents.SaveAsync(tenant, plan.Doc.OwnerId, new DocumentSave { DocumentId = doc, App = SuiteApp.Planner, Title = d.Title, Content = root.ToJsonString(JsonSerializerOptions.Web) });
        }
        finally { gate.Release(); }
        if (u.Stuck && (await users.ListForTenantAsync(tenant)).FirstOrDefault(x => x.UserId == plan.Doc.OwnerId && x.IsActive) is { } boss)
            await notices.NoticeAsync(tenant, plan.Doc.OwnerId, boss, $"{name} is stuck: {S(task["title"])}", $"<p><b>{E(name)}</b> is stuck on <b>{E(S(task["title"]))}</b> in {E(plan.Doc.Title)}.</p><p>{E(u.Note)}</p>", baseUrl, $"/planner/editor?id={doc}", "Open the project");
        return null;
    }

    // ---------------- everyone's own link ----------------
    /// <summary>The person's link in this project; made the first time, the same after that.</summary>
    public async Task<string> LinkAsync(Guid tenant, Guid owner, Guid doc, string name, bool renew = false)
    {
        var book = await BookAsync(tenant, doc);
        if (book.Links.TryGetValue(name, out var t)) { if (!renew && await data.OpenLinkAsync(t, LinkKind) is not null) return t; data.CloseLink(t); }
        t = await data.MakeLinkAsync(new SuiteData.LinkTarget { Kind = LinkKind, Tenant = tenant, Owner = owner, Doc = doc, Id = name });
        await data.ChangeAsync<PhoneBook>(BookPath(tenant, doc), b => b.Links[name] = t);
        return t;
    }
    public Task<SuiteData.LinkTarget?> OpenAsync(string token) => data.OpenLinkAsync(token, LinkKind);

    // ---------------- reminders ----------------
    public sealed record Nudge(string Name, string Phone, bool Member, int Late, int Soon, string Text, string Link);
    private static string Days(int n) => n == 1 ? "1 day late" : $"{n} days late";

    /// <summary>Who needs a reminder today, and what it says.</summary>
    public async Task<(string Title, List<Nudge> List)?> NudgesAsync(Guid tenant, Guid owner, Guid doc, bool soon, string baseUrl, string zone)
    {
        if (await PlanAsync(tenant, owner, doc) is not { } plan) return null;
        var tz = TimeZoneInfo.TryFindSystemTimeZoneById(zone, out var z) ? z : TimeZoneInfo.Utc; var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz));
        var people = (plan.Root["people"] as JsonArray)?.OfType<JsonObject>().ToList() ?? new(); var members = (await users.ListForTenantAsync(tenant)).Where(m => m.IsActive).ToList();
        var names = TasksOf(plan.Root).SelectMany(t => (t["assign"] as JsonArray)?.OfType<JsonObject>().Select(a => S(a["name"])).Append(S(t["owner"])) ?? [S(t["owner"])]).Where(n => n.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase);
        var list = new List<Nudge>();
        foreach (var n in names)
        {
            var open = TasksFor(plan.Root, doc, n).Where(t => !t.Done && t.Due is not null).ToList();
            var late = open.Where(t => t.Due < today).ToList(); var near = soon ? open.Where(t => t.Due >= today && t.Due <= today.AddDays(1)).ToList() : new();
            if (late.Count + near.Count == 0) continue;
            var says = late.Select(t => $"{Clip(t.Title, 60)} ({Days(today.DayNumber - t.Due!.Value.DayNumber)})").Concat(near.Select(t => $"{Clip(t.Title, 60)} ({(t.Due == today ? "finish today" : "finish tomorrow")})")).ToList();
            var text = string.Join("; ", says.Take(6)) + (says.Count > 6 ? $" and {says.Count - 6} more" : "");
            list.Add(new Nudge(n, whatsapp.Number(S(people.FirstOrDefault(p => S(p["name"]).Equals(n, StringComparison.OrdinalIgnoreCase))?["phone"])), members.Any(m => m.DisplayName.Equals(n, StringComparison.OrdinalIgnoreCase)), late.Count, near.Count, text, $"{baseUrl}/tasks/{await LinkAsync(tenant, plan.Doc.OwnerId, doc, n)}"));
        }
        return (plan.Doc.Title, list.OrderByDescending(x => x.Late).ToList());
    }

    /// <summary>Sends today's reminders: WhatsApp when the account and the person's number are there, else their Inbox and email.</summary>
    public async Task<string> SendAsync(LateReminder r)
    {
        if (await NudgesAsync(r.Tenant, r.Owner, r.Doc, r.Soon, r.BaseUrl, r.Zone) is not { } n) return "The project was deleted, or its owner can't open it any more.";
        if (n.List.Count == 0) return "Nobody had late tasks.";
        var members = (await users.ListForTenantAsync(r.Tenant)).Where(m => m.IsActive).ToList(); int wa = 0, box = 0; var missed = new List<string>();
        foreach (var p in n.List)
        {
            string? why = "no WhatsApp number";
            if (whatsapp.Options.Ready && p.Phone.Length > 0) why = await whatsapp.SendAsync(p.Phone, p.Name, n.Title, p.Text, p.Link);
            else if (p.Phone.Length > 0) why = "WhatsApp isn't set up";
            if (why is null) { wa++; continue; }
            var to = members.FirstOrDefault(m => m.DisplayName.Equals(p.Name, StringComparison.OrdinalIgnoreCase));
            if (to is not null && await notices.NoticeAsync(r.Tenant, r.Owner, to, p.Late > 0 ? $"{p.Late} late in {n.Title}" : $"Finishing soon in {n.Title}", $"<p>Hello {E(p.Name)}, these tasks in <b>{E(n.Title)}</b> need you:</p><ul>{string.Concat(p.Text.Split("; ").Select(x => $"<li>{E(x)}</li>"))}</ul>", r.BaseUrl, new Uri(p.Link).PathAndQuery, "Update my tasks")) box++;
            else missed.Add($"{p.Name} ({why})");
        }
        var parts = new List<string>(); if (wa > 0) parts.Add($"{wa} by WhatsApp"); if (box > 0) parts.Add($"{box} to the Inbox"); if (missed.Count > 0) parts.Add("not sent to " + string.Join(", ", missed.Take(8)));
        return "Sent: " + string.Join(", ", parts) + ".";
    }

    public async Task<LateReminder?> ReminderAsync(Guid tenant, Guid doc) => (await data.ReadAsync<ReminderBook>(RemindPath)).Items.FirstOrDefault(i => i.Tenant == tenant && i.Doc == doc);
    public Task SetAsync(Guid tenant, Guid doc, LateReminder? r) => data.ChangeAsync<ReminderBook>(RemindPath, b => { b.Items.RemoveAll(i => i.Tenant == tenant && i.Doc == doc); if (r is not null) { r.NextUtc = Next(r, DateTime.UtcNow); b.Items.Add(r); } });

    public static DateTime Next(LateReminder r, DateTime after)
    {
        var tz = TimeZoneInfo.TryFindSystemTimeZoneById(r.Zone, out var z) ? z : TimeZoneInfo.Utc;
        var time = TimeOnly.TryParseExact(r.Time, "HH:mm", out var t) ? t : new TimeOnly(9, 0); var day = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(after, tz));
        for (var i = 0; ; i++)
        {
            var local = day.AddDays(i).ToDateTime(time); if (tz.IsInvalidTime(local)) local = local.AddHours(1);
            var utc = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(local, DateTimeKind.Unspecified), tz); if (utc > after) return utc;
        }
    }

    /// <summary>Is today a day off in the plan's own calendar? Nobody is reminded then.</summary>
    private async Task<bool> DayOffAsync(LateReminder r)
    {
        if (await documents.GetAsync(r.Tenant, r.Owner, r.Doc) is not { } d || Parse(d.Content)?["calendar"] is not JsonObject c) return false;
        var tz = TimeZoneInfo.TryFindSystemTimeZoneById(r.Zone, out var z) ? z : TimeZoneInfo.Utc; var day = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz));
        return (c["week"] is JsonArray { Count: 7 } w && !B(w[(int)day.DayOfWeek])) || (c["holidays"] as JsonArray)?.OfType<JsonObject>().Any(h => D(h["d"]) == day) == true;
    }

    public async Task RunDueAsync(DateTime now, ILogger log)
    {
        if (!(await data.ReadAsync<ReminderBook>(RemindPath)).Items.Any(i => i.NextUtc <= now)) return;
        // moved to the next day first, so a crash or a second server never sends it twice
        var due = await data.ChangeAsync<ReminderBook, List<LateReminder>>(RemindPath, b => { var l = b.Items.Where(i => i.NextUtc <= now).ToList(); foreach (var i in l) i.NextUtc = Next(i, now); return JsonSerializer.Deserialize<List<LateReminder>>(JsonSerializer.Serialize(l))!; });
        foreach (var r in due)
        {
            string last; try { last = await DayOffAsync(r) ? "Nothing sent: a day off in the project." : await SendAsync(r); } catch (Exception ex) { last = "It couldn't be sent: " + ex.Message; log.LogWarning(ex, "Late task reminders failed."); }
            await data.ChangeAsync<ReminderBook>(RemindPath, b => { if (b.Items.FirstOrDefault(i => i.Tenant == r.Tenant && i.Doc == r.Doc) is { } it) { it.LastUtc = DateTime.UtcNow; it.Last = last; } });
        }
    }
}

/// <summary>Looks once a minute for reminders that are due.</summary>
public sealed class LateReminderService(IServiceScopeFactory scopes, ILogger<LateReminderService> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        while (await timer.WaitForNextTickAsync(stop))
        {
            try { using var s = scopes.CreateScope(); await s.ServiceProvider.GetRequiredService<PlannerDesk>().RunDueAsync(DateTime.UtcNow, log); }
            catch (Exception ex) when (ex is not OperationCanceledException) { log.LogWarning(ex, "Late task reminders couldn't be checked. Trying again in a minute."); }
        }
    }
}

public static class PlannerServices
{
    public static IServiceCollection AddPlannerSuite(this IServiceCollection s, IConfiguration config)
    {
        s.Configure<WhatsAppOptions>(config.GetSection("WhatsApp")); s.AddHttpClient("whatsapp");
        s.AddScoped<WhatsAppSender>(); s.AddScoped<PlannerDesk>();
        return s.AddHostedService<LateReminderService>();
    }
}
