using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Jint;
using Jint.Native;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Vaikunth.DtoLibrary;
using Vaikunth.HrishikeshaWorkbook.Big;
using Vaikunth.ServiceLibrary;

namespace Vaikunth.HrishikeshaWorkbook;

/// <summary>A sheet that is emailed by itself, e.g. every Monday at 9.</summary>
public sealed class SheetReport
{
    public string Id { get; set; } = "";
    public Guid Tenant { get; set; }
    public Guid Owner { get; set; }
    public string OwnerName { get; set; } = "";
    public Guid Doc { get; set; }
    public string Sheet { get; set; } = "";
    /// <summary>Empty = everything filled in on the sheet.</summary>
    public string Range { get; set; } = "";
    public List<string> To { get; set; } = new();
    public string Subject { get; set; } = "";
    public string Note { get; set; } = "";
    /// <summary>day | workday | week | month</summary>
    public string Every { get; set; } = "week";
    /// <summary>Weekday (0 = Sunday) for week, day of the month for month.</summary>
    public int Day { get; set; } = 1;
    public string Time { get; set; } = "09:00";
    public string Zone { get; set; } = "Asia/Kolkata";
    public string BaseUrl { get; set; } = "";
    public DateTime NextUtc { get; set; }
    public DateTime? LastUtc { get; set; }
    public string Last { get; set; } = "";
    public int Tries { get; set; }
}
public sealed class ReportBook { public List<SheetReport> Items { get; set; } = new(); }

/// <summary>Works out a sheet on the server with the same formula engine as the browser (workbook-engine.js), and makes it a table for an email.</summary>
public sealed class SheetPrinter(IWebHostEnvironment env, IDocumentService documents, FormDesk forms)
{
    private static readonly string[] Scripts = ["workbook-engine.js", "workbook-fns.js", "workbook-fns2.js", "workbook-forms.js", "workbook-print.js"];
    private static Prepared<Acornima.Ast.Script>[]? _ready;

    private Prepared<Acornima.Ast.Script>[] Ready()
    {
        if (_ready is not null && !env.EnvironmentName.Equals("Development", StringComparison.OrdinalIgnoreCase)) return _ready;
        return _ready = Scripts.Select(s =>
        {
            var file = env.WebRootFileProvider.GetFileInfo("_content/Vaikunth.HrishikeshaWorkbook/js/" + s);
            using var r = new StreamReader(file.CreateReadStream());
            return Engine.PrepareScript(r.ReadToEnd(), s);
        }).ToArray();
    }

    /// <summary>(error, html). The table shows at most 500 rows and 30 columns.</summary>
    public async Task<(string? Error, string Html, string Title)> TableAsync(Guid tenant, Guid owner, Guid doc, string sheet, string range)
    {
        var d = await documents.GetAsync(tenant, owner, doc);
        if (d is null || d.App != SuiteApp.Workbook) return ("The workbook was deleted, or its owner can't open it any more.", "", "");
        if (BigBook.StubOf(d.Content) is not null) return ("Reports work with normal workbooks, not with the large-file mode.", "", d.Title);
        var list = await forms.ListAsync(tenant, doc);
        var fill = new List<object>();
        foreach (var f in list) fill.Add(new { form = f, answers = await forms.AnswersAsync(tenant, doc, f.Id, 0) });
        try
        {
            var html = await Task.Run(() =>
            {
                using var js = new Engine(o => o.TimeoutInterval(TimeSpan.FromSeconds(25)).LimitMemory(700_000_000).LimitRecursion(2000));
                js.Execute("var window = this, self = this;");
                foreach (var s in Ready()) js.Execute(s);
                return js.Invoke("printSheet", d.Content, JsonSerializer.Serialize(fill, JsonSerializerOptions.Web), sheet, range ?? "").AsString();
            });
            return html.StartsWith('!') ? (html[1..], "", d.Title) : (null, html, d.Title);
        }
        catch (Exception ex) when (ex is Jint.Runtime.JavaScriptException or TimeoutException or Jint.Runtime.MemoryLimitExceededException or Jint.Runtime.RecursionDepthOverflowException or Jint.Runtime.ExecutionCanceledException)
        {
            return (ex is TimeoutException ? "The sheet is too heavy to work out for an email. Pick a smaller range." : "The sheet couldn't be worked out: " + ex.Message, "", d.Title);
        }
    }
}

public sealed class ReportDesk(SuiteData data, SheetPrinter printer, IUserService users, ApprovalDesk notices, IAppEmailSender email)
{
    public const string Path = "schedules/workbook.json";
    private static readonly Regex Mail = new(@"^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]{2,}$", RegexOptions.Compiled);
    private static string E(string s) => System.Net.WebUtility.HtmlEncode(s);

    public async Task<List<SheetReport>> ListAsync(Guid tenant, Guid doc) => (await data.ReadAsync<ReportBook>(Path)).Items.Where(i => i.Tenant == tenant && i.Doc == doc).ToList();
    public bool MailReady => email.IsConfigured;

    public static string? Tidy(SheetReport r)
    {
        r.To = r.To.SelectMany(t => t.Split([',', ';', '\n', ' '], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)).Select(t => t.ToLowerInvariant()).Distinct().ToList();
        if (r.To.Count == 0) return "Write at least one email address.";
        if (r.To.Count > 20) return "A report can go to 20 people at most.";
        if (r.To.FirstOrDefault(t => !Mail.IsMatch(t)) is { } bad) return $"“{bad}” isn't an email address.";
        if (r.Every is not ("day" or "workday" or "week" or "month")) r.Every = "week";
        if (!TimeOnly.TryParseExact(r.Time, "HH:mm", out _)) return "Pick a time.";
        r.Day = r.Every == "week" ? Math.Clamp(r.Day, 0, 6) : Math.Clamp(r.Day, 1, 31);
        if (!TimeZoneInfo.TryFindSystemTimeZoneById(r.Zone, out _)) r.Zone = "Asia/Kolkata";
        r.Subject = r.Subject.Length > 150 ? r.Subject[..150] : r.Subject; r.Note = r.Note.Length > 1000 ? r.Note[..1000] : r.Note;
        if (r.Range.Length > 0 && !Regex.IsMatch(r.Range, @"^[A-Za-z]{1,3}\d{1,7}(:[A-Za-z]{1,3}\d{1,7})?$")) return "The cells should look like A1:F20.";
        return null;
    }

    /// <summary>The first time after <paramref name="after"/> that the report is due, in the person's own time zone.</summary>
    public static DateTime Next(SheetReport r, DateTime after)
    {
        var tz = TimeZoneInfo.TryFindSystemTimeZoneById(r.Zone, out var z) ? z : TimeZoneInfo.Utc;
        var time = TimeOnly.ParseExact(r.Time, "HH:mm");
        var day = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(after, tz));
        for (var i = 0; i < 70; i++, day = day.AddDays(1))
        {
            var ok = r.Every switch
            {
                "day" => true,
                "workday" => day.DayOfWeek is not (DayOfWeek.Saturday or DayOfWeek.Sunday),
                "week" => (int)day.DayOfWeek == r.Day,
                _ => day.Day == Math.Min(r.Day, DateTime.DaysInMonth(day.Year, day.Month))
            };
            if (!ok) continue;
            var local = day.ToDateTime(time);
            if (tz.IsInvalidTime(local)) local = local.AddHours(1);
            var utc = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(local, DateTimeKind.Unspecified), tz);
            if (utc > after) return utc;
        }
        return after.AddDays(7);
    }

    public async Task<string?> AddAsync(SheetReport r)
    {
        r.Id = SuiteData.NewToken(9); r.NextUtc = Next(r, DateTime.UtcNow);
        return await data.ChangeAsync<ReportBook, string?>(Path, b =>
        {
            if (b.Items.Count(i => i.Tenant == r.Tenant && i.Doc == r.Doc) >= 20) return "A workbook can have 20 scheduled reports.";
            b.Items.Add(r); return null;
        });
    }
    public Task<bool> StopAsync(Guid tenant, Guid doc, string id) => data.ChangeAsync<ReportBook, bool>(Path, b => b.Items.RemoveAll(i => i.Tenant == tenant && i.Doc == doc && i.Id == id) > 0);

    /// <summary>Sends one report now. Returns what went wrong, or null.</summary>
    public async Task<string?> SendAsync(SheetReport r, List<string>? only = null)
    {
        var people = await users.ListForTenantAsync(r.Tenant);
        var owner = people.FirstOrDefault(p => p.UserId == r.Owner && p.IsActive);
        if (owner is null) return "The person who made this report isn't active any more.";
        var (why, table, title) = await printer.TableAsync(r.Tenant, r.Owner, r.Doc, r.Sheet, r.Range);
        if (why is not null) return why;
        var subject = r.Subject.Length > 0 ? r.Subject : $"{title}: {r.Sheet}";
        var tz = TimeZoneInfo.TryFindSystemTimeZoneById(r.Zone, out var z) ? z : TimeZoneInfo.Utc;
        var html = (r.Note.Length > 0 ? $"<p>{E(r.Note).Replace("\n", "<br>")}</p>" : "") +
            $"<p><b>{E(title)}</b>, sheet {E(r.Sheet)}, as it was on {TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz):d MMM yyyy, h:mm tt}.</p>{table}" +
            $"<p style=\"color:#666;font-size:12px\">Sent by {E(r.OwnerName)} from Vaikunth Desk.</p>";
        int sent = 0; var failed = new List<string>();
        foreach (var to in only ?? r.To)
        {
            var member = people.FirstOrDefault(p => p.IsActive && p.Email.Equals(to, StringComparison.OrdinalIgnoreCase));
            // people of the company also get it in their Inbox, so it works without a mail server
            var ok = member is not null ? await notices.NoticeAsync(r.Tenant, r.Owner, member, subject, html, r.BaseUrl, $"/workbook/editor?id={r.Doc}", "Open the workbook")
                                        : email.IsConfigured && await email.SendAsync(to, subject, html);
            if (ok) sent++; else failed.Add(to);
        }
        return failed.Count == 0 ? null : email.IsConfigured ? "Not sent to: " + string.Join(", ", failed) : "No mail server is set up (Smtp in appsettings), so it can't go to: " + string.Join(", ", failed);
    }

    /// <summary>Everything that is due. Each report is moved to its next time first, so two servers or a crash never send it twice.</summary>
    public async Task<int> RunDueAsync(DateTime now, ILogger log)
    {
        if (!(await data.ReadAsync<ReportBook>(Path)).Items.Any(i => i.NextUtc <= now)) return 0;
        var due = await data.ChangeAsync<ReportBook, List<SheetReport>>(Path, b =>
        {
            var list = b.Items.Where(i => i.NextUtc <= now).ToList();
            foreach (var i in list) i.NextUtc = Next(i, now);
            return list.Select(i => JsonSerializer.Deserialize<SheetReport>(JsonSerializer.Serialize(i))!).ToList();
        });
        foreach (var r in due)
        {
            string? why;
            try { why = await SendAsync(r); } catch (Exception ex) { why = ex.Message; log.LogWarning(ex, "Scheduled sheet report failed."); }
            await data.ChangeAsync<ReportBook>(Path, b =>
            {
                if (b.Items.FirstOrDefault(i => i.Id == r.Id) is not { } it) return;
                it.LastUtc = DateTime.UtcNow; it.Last = why ?? "sent";
            });
        }
        return due.Count;
    }
}

/// <summary>Looks once a minute for reports that are due.</summary>
public sealed class SheetReportService(IServiceScopeFactory scopes, ILogger<SheetReportService> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        while (await timer.WaitForNextTickAsync(stop))
        {
            try { using var s = scopes.CreateScope(); await s.ServiceProvider.GetRequiredService<ReportDesk>().RunDueAsync(DateTime.UtcNow, log); }
            catch (Exception ex) when (ex is not OperationCanceledException) { log.LogWarning(ex, "Scheduled reports couldn't be checked. Trying again in a minute."); }
        }
    }
}

public static class WorkbookServices
{
    public static IServiceCollection AddWorkbookSuite(this IServiceCollection s)
    {
        s.AddScoped<FormDesk>(); s.AddScoped<SheetPrinter>(); s.AddScoped<ReportDesk>();
        return s.AddHostedService<SheetReportService>();
    }
}
