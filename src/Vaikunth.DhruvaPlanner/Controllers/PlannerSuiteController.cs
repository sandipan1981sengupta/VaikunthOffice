using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.DhruvaPlanner.Controllers;

// ---- request bodies ----
public sealed class PlanNotifyItem { public List<string> To { get; set; } = new(); public string Subject { get; set; } = ""; public string Html { get; set; } = ""; }
public sealed class PlanNotifyRequest { public Guid DocumentId { get; set; } public List<PlanNotifyItem> Items { get; set; } = new(); }
public sealed class PlanReportPerson { public string Name { get; set; } = ""; public double Done { get; set; } public double Open { get; set; } }
public sealed class PlanReportRequest
{
    public string Title { get; set; } = "";
    public string Finish { get; set; } = "";
    public string Verdict { get; set; } = "";
    public int DonePct { get; set; }
    public int Late { get; set; }
    public int Critical { get; set; }
    public string Cost { get; set; } = "";
    public string Odds { get; set; } = "";
    public List<string> Highlights { get; set; } = new();
    public List<string> Risks { get; set; } = new();
    public List<string[]> Milestones { get; set; } = new();
    public List<string> BurnLabels { get; set; } = new();
    public List<double> BurnIdeal { get; set; } = new();
    public List<double> BurnActual { get; set; } = new();
    public List<PlanReportPerson> People { get; set; } = new();
    public List<string> NextUp { get; set; } = new();
}
public sealed class PlanBudgetRow { public string Key { get; set; } = ""; public string Title { get; set; } = ""; public string Owner { get; set; } = ""; public string Phase { get; set; } = ""; public double PlannedHours { get; set; } public double ActualHours { get; set; } public decimal Rate { get; set; } public decimal Fixed { get; set; } }
public sealed class PlanBudgetRequest { public string Title { get; set; } = ""; public List<PlanBudgetRow> Rows { get; set; } = new(); }
public sealed class PlanInvoiceLine { public string Text { get; set; } = ""; public string Sac { get; set; } = ""; public double Qty { get; set; } public string Unit { get; set; } = ""; public decimal Rate { get; set; } }
public sealed class PlanInvoiceRequest { public string Title { get; set; } = ""; public PlannerBillingDto Billing { get; set; } = new(); public string InvoiceNo { get; set; } = ""; public string Period { get; set; } = ""; public List<PlanInvoiceLine> Lines { get; set; } = new(); }
public sealed class PlanPortalRequest { public Guid DocumentId { get; set; } public bool On { get; set; } public string? Token { get; set; } }
public sealed class PlanSignoffRequest { public string TaskId { get; set; } = ""; public string State { get; set; } = "approved"; public string By { get; set; } = ""; public string Note { get; set; } = ""; public string Email { get; set; } = ""; public string Code { get; set; } = ""; }

/// <summary>Dhruva Planner's links to the rest of the suite: Inbox alerts and mail → issue, leave from Vaijayanti Days,
/// status report (Slides), budget and GST invoice (Workbook), attachments, the client portal and the portfolio.</summary>
[Area("planner"), Authorize, Route("planner/suite")]
public sealed class PlannerSuiteController(IDocumentService documents, IUserService users, IMailService mail, ICalendarService calendar, IDocumentFileStore store, IAppEmailSender email) : Controller
{
    private const long MaxFile = 25L * 1024 * 1024;
    private static readonly Regex LeaveWords = new(@"\b(leave|holiday|vacation|out of office|ooo|off|sick|pto|chhutti)\b|छुट्टी|अवकाश", RegexOptions.IgnoreCase | RegexOptions.Compiled);

    private async Task<List<TeamMemberDto>> PeopleAsync() =>
        (await users.ListForTenantAsync(User.TenantId())).Where(p => p.IsActive).ToList();

    private async Task<DocumentDto?> PlanDocAsync(Guid id)
    {
        var d = await documents.GetAsync(User.TenantId(), User.UserId(), id);
        return d is { App: SuiteApp.Planner } ? d : null;
    }

    // ================= leave from Vaijayanti Days =================
    /// <summary>Days each person is away (all-day events whose name says leave, holiday, OOO…), so the team planner and leveling skip them.
    /// Only the dates leave this method, never the event names.</summary>
    [HttpGet("leave")]
    public async Task<IActionResult> Leave(DateOnly from, DateOnly to)
    {
        if (to < from || to.DayNumber - from.DayNumber > 2000) return BadRequest();
        var result = new Dictionary<string, List<string>>();
        foreach (var p in await PeopleAsync())
        {
            List<CalendarEventDto> evs;
            try { evs = await calendar.ListAsync(User.TenantId(), p.UserId, from.ToDateTime(TimeOnly.MinValue), to.AddDays(1).ToDateTime(TimeOnly.MinValue)); }
            catch (Exception) { continue; }
            var days = new SortedSet<string>();
            foreach (var e in evs.Where(e => e.OwnerId == p.UserId && (e.AllDay || (e.EndUtc - e.StartUtc).TotalHours >= 7) && LeaveWords.IsMatch(e.Title)))
            {
                var first = DateOnly.FromDateTime(e.StartUtc);
                var lastDay = e.AllDay ? DateOnly.FromDateTime(e.EndUtc).AddDays(-1) : DateOnly.FromDateTime(e.EndUtc);
                if (lastDay < first) lastDay = first;
                for (var d = first; d <= lastDay && days.Count <= 400; d = d.AddDays(1))
                    if (d >= from && d <= to) days.Add(d.ToString("yyyy-MM-dd"));
            }
            if (days.Count > 0) result[p.DisplayName] = days.ToList();
        }
        return Json(result);
    }

    // ================= Sudarshana Inbox =================
    /// <summary>The newest messages in my Inbox, to turn one into an issue.</summary>
    [HttpGet("inbox")]
    public async Task<IActionResult> Inbox()
    {
        var list = (await mail.ListAsync(User.TenantId(), User.UserId(), MailFolder.Inbox)).OrderByDescending(m => m.WhenUtc).Take(40)
            .Select(m => new { id = m.MessageId, from = m.FromName, subject = m.Subject, preview = m.Preview, when = m.WhenUtc });
        return Json(list);
    }

    [HttpGet("inbox/{id:guid}")]
    public async Task<IActionResult> InboxMessage(Guid id)
    {
        var m = await mail.OpenAsync(User.TenantId(), User.UserId(), id);
        if (m is null) return NotFound();
        return Json(new { id = m.MessageId, from = m.FromName, email = m.FromEmail, subject = m.Subject, text = HtmlToText(m.BodyHtml), when = m.WhenUtc });
    }

    /// <summary>Alerts for assignments, mentions, watched issues and the daily stand-up, delivered to people's Inbox.</summary>
    [HttpPost("notify"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Notify([FromBody] PlanNotifyRequest body)
    {
        if (await PlanDocAsync(body.DocumentId) is null) return NotFound();
        var people = await PeopleAsync();
        var me = User.UserId();
        var sent = 0;
        foreach (var item in body.Items.Take(60))
        {
            var to = people.Where(p => p.UserId != me && item.To.Any(n => string.Equals(n.Trim(), p.DisplayName, StringComparison.OrdinalIgnoreCase))).ToList();
            if (to.Count == 0 || string.IsNullOrWhiteSpace(item.Subject)) continue;
            var r = await mail.SaveAsync(User.TenantId(), me, new MailSend
            {
                ToText = string.Join("; ", to.Select(p => $"{p.DisplayName} <{p.Email}>")),
                Subject = item.Subject.Length > 200 ? item.Subject[..200] : item.Subject,
                BodyHtml = SafeHtml(item.Html),
                Recipients = to.Select(p => p.UserId).ToList()
            });
            if (r.Succeeded) sent += to.Count;
        }
        return Json(new { ok = true, sent });
    }

    // ================= status report → Vishwaroopa Slides =================
    [HttpPost("report"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Report([FromBody] PlanReportRequest r)
    {
        string E(string s) => WebUtility.HtmlEncode(s ?? "");
        string Bullets(IEnumerable<string> items) => "<ul>" + string.Concat(items.Take(7).Select(i => $"<li>{E(i)}</li>")) + "</ul>";
        SlideBoxDto Text(double x, double y, double w, double h, string html, double size, string? role = null, string? color = null, bool bold = false) =>
            new() { Kind = "text", X = x, Y = y, W = w, H = h, Html = bold ? $"<b>{html}</b>" : html, FontSize = size, Role = role, Color = color };
        var today = DateTime.Today.ToString("d MMM yyyy");
        var slides = new List<SlideDto>
        {
            new() { Layout = "title", Boxes = [Text(8, 30, 84, 18, E(r.Title), 50, "title"), Text(8, 52, 84, 10, $"Status report · {today}", 24, "subtitle")] },
            new() { Layout = "content", Boxes =
            [
                Text(6, 6, 88, 12, "Where we are", 36, "title"),
                Text(6, 22, 27, 26, $"<span style='font-size:44px;color:#5B2A86'><b>{r.DonePct}%</b></span><br>done", 20),
                Text(36, 22, 27, 26, $"<span style='font-size:30px;color:#5B2A86'><b>{E(r.Finish)}</b></span><br>planned finish", 20),
                Text(66, 22, 28, 26, $"<span style='font-size:44px;color:{(r.Late > 0 ? "#B42318" : "#11744F")}'><b>{r.Late}</b></span><br>late tasks · {r.Critical} critical", 20),
                Text(6, 52, 88, 12, E(r.Verdict), 20),
                Text(6, 66, 88, 22, (r.Odds.Length > 0 ? E(r.Odds) + "<br>" : "") + (r.Cost.Length > 0 ? "Planned cost: " + E(r.Cost) : ""), 18, color: "#4B4766")
            ]},
        };
        if (r.Milestones.Count > 0)
        {
            var rows = string.Concat(r.Milestones.Take(10).Select(m => $"<tr><td>{E(m.ElementAtOrDefault(0) ?? "")}</td><td>{E(m.ElementAtOrDefault(1) ?? "")}</td><td>{E(m.ElementAtOrDefault(2) ?? "")}</td></tr>"));
            slides.Add(new SlideDto { Layout = "titleOnly", Boxes = [Text(6, 6, 88, 12, "Milestones", 36, "title"),
                new SlideBoxDto { Kind = "table", X = 6, Y = 22, W = 88, H = Math.Min(70, 8 + r.Milestones.Count * 7), FontSize = 18, TableStyle = "blue",
                    Html = $"<table><tr><th>Milestone</th><th>Date</th><th>State</th></tr>{rows}</table>" }] });
        }
        if (r.BurnLabels.Count > 1)
            slides.Add(new SlideDto { Layout = "titleOnly", Boxes = [Text(6, 6, 88, 12, "Sprint burndown", 36, "title"),
                new SlideBoxDto { Kind = "chart", X = 8, Y = 22, W = 84, H = 68, Chart = new SlideChartDto { Type = "line", Labels = r.BurnLabels,
                    Series = [new SlideSeriesDto { Name = "Ideal", Values = r.BurnIdeal }, new SlideSeriesDto { Name = "Points left", Values = r.BurnActual }] } }] });
        if (r.People.Count > 0)
            slides.Add(new SlideDto { Layout = "titleOnly", Boxes = [Text(6, 6, 88, 12, "Work per person (hours)", 36, "title"),
                new SlideBoxDto { Kind = "chart", X = 8, Y = 22, W = 84, H = 68, Chart = new SlideChartDto { Type = "bar", Labels = r.People.Take(12).Select(p => p.Name).ToList(),
                    Series = [new SlideSeriesDto { Name = "Done", Values = r.People.Take(12).Select(p => Math.Round(p.Done)).ToList() }, new SlideSeriesDto { Name = "Still to do", Values = r.People.Take(12).Select(p => Math.Round(p.Open)).ToList() }] } }] });
        slides.Add(new SlideDto { Layout = "two", Boxes =
        [
            Text(6, 6, 88, 12, "Risks and what's next", 36, "title"),
            Text(6, 22, 42, 70, "<b>Risks</b>" + (r.Risks.Count > 0 ? Bullets(r.Risks) : "<p>No risks found.</p>"), 18, "body"),
            Text(52, 22, 42, 70, "<b>Next up</b>" + (r.NextUp.Count > 0 ? Bullets(r.NextUp) : "<p>Nothing planned yet.</p>") + (r.Highlights.Count > 0 ? "<b>Done lately</b>" + Bullets(r.Highlights) : ""), 18, "body2")
        ]});
        var content = JsonSerializer.Serialize(new SlidesContent { Theme = "white", Slides = slides }, JsonSerializerOptions.Web);
        var title = $"{Trim(r.Title, 120)} · status {DateTime.Today:d MMM}";
        var saved = await documents.SaveAsync(User.TenantId(), User.UserId(), new DocumentSave { App = SuiteApp.Slides, Title = title, Content = content });
        return saved.Succeeded && saved.Id is Guid id
            ? Json(new { ok = true, url = CurrentApp.EditorUrl(SuiteApp.Slides, id), title })
            : Json(new { ok = false, error = saved.Error ?? "The report couldn't be saved." });
    }

    // ================= budget and GST invoice → Hrishikesha Workbook =================
    private static CellDto C(string input, bool bold = false, string? fill = null, string? format = null, string? color = null, string? align = null) =>
        new() { Input = input, Bold = bold, Fill = fill, Format = format, Color = color, Align = align };

    [HttpPost("budget"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Budget([FromBody] PlanBudgetRequest r)
    {
        var sh = new SheetDto { Name = "Budget", Rows = Math.Max(60, r.Rows.Count + 20), Cols = 12, FreezeRows = 3 };
        sh.Cells["A1"] = C(Trim(r.Title, 120) + " · budget", true, null, null, "#5B2A86");
        sh.Cells["A1"].Size = 16;
        string[] head = ["Key", "Task", "Phase", "Owner", "Rate ₹/h", "Planned h", "Actual h", "Fixed ₹", "Planned ₹", "Actual ₹", "Difference ₹", "Used %"];
        for (var i = 0; i < head.Length; i++) sh.Cells[$"{(char)('A' + i)}3"] = C(head[i], true, "#5B2A86", null, "#FFFFFF");
        var row = 4;
        foreach (var x in r.Rows.Take(5000))
        {
            sh.Cells[$"A{row}"] = C(x.Key); sh.Cells[$"B{row}"] = C(x.Title); sh.Cells[$"C{row}"] = C(x.Phase); sh.Cells[$"D{row}"] = C(x.Owner);
            sh.Cells[$"E{row}"] = C(x.Rate.ToString("0.##"), format: "currency");
            sh.Cells[$"F{row}"] = C(Math.Round(x.PlannedHours, 1).ToString("0.#"));
            sh.Cells[$"G{row}"] = C(Math.Round(x.ActualHours, 1).ToString("0.#"));
            sh.Cells[$"H{row}"] = C(x.Fixed.ToString("0.##"), format: "currency");
            sh.Cells[$"I{row}"] = C($"=E{row}*F{row}+H{row}", format: "currency");
            sh.Cells[$"J{row}"] = C($"=E{row}*G{row}+IF(G{row}>0,H{row},0)", format: "currency");
            sh.Cells[$"K{row}"] = C($"=I{row}-J{row}", format: "currency");
            sh.Cells[$"L{row}"] = C($"=IF(I{row}=0,0,J{row}/I{row})", format: "percent");
            row++;
        }
        var last = row - 1;
        sh.Cells[$"A{row + 1}"] = C("Total", true);
        foreach (var col in new[] { "F", "G", "H", "I", "J", "K" })
            sh.Cells[$"{col}{row + 1}"] = C($"=SUM({col}4:{col}{Math.Max(4, last)})", true, "#F0E9F9", col is "F" or "G" ? null : "currency");
        sh.Cells[$"L{row + 1}"] = C($"=IF(I{row + 1}=0,0,J{row + 1}/I{row + 1})", true, "#F0E9F9", "percent");
        sh.ColW["1"] = 280; sh.ColW["2"] = 140; sh.ColW["3"] = 140;
        var content = JsonSerializer.Serialize(new WorkbookContent { Sheets = [sh] }, JsonSerializerOptions.Web);
        var title = $"{Trim(r.Title, 120)} · budget";
        var saved = await documents.SaveAsync(User.TenantId(), User.UserId(), new DocumentSave { App = SuiteApp.Workbook, Title = title, Content = content });
        return saved.Succeeded && saved.Id is Guid id ? Json(new { ok = true, url = CurrentApp.EditorUrl(SuiteApp.Workbook, id), title }) : Json(new { ok = false, error = saved.Error });
    }

    [HttpPost("invoice"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Invoice([FromBody] PlanInvoiceRequest r)
    {
        var b = r.Billing;
        if (r.Lines.Count == 0) return Json(new { ok = false, error = "There's nothing to bill yet." });
        var gstin = new Regex(@"^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$");
        if (b.SellerGstin.Length > 0 && !gstin.IsMatch(b.SellerGstin.ToUpperInvariant())) return Json(new { ok = false, error = "Your GSTIN doesn't look right. It has 15 characters, like 29ABCDE1234F1Z5." });
        if (b.ClientGstin.Length > 0 && !gstin.IsMatch(b.ClientGstin.ToUpperInvariant())) return Json(new { ok = false, error = "The client's GSTIN doesn't look right. It has 15 characters, like 27ABCDE1234F1Z5." });
        var sellerState = b.SellerGstin.Length >= 2 ? b.SellerGstin[..2] : "";
        var pos = b.PlaceOfSupply.Length > 0 ? b.PlaceOfSupply : (b.ClientGstin.Length >= 2 ? b.ClientGstin[..2] : sellerState);
        var intra = sellerState.Length == 0 || pos == sellerState;
        var sh = new SheetDto { Name = "Invoice", Rows = 60, Cols = 8, Gridlines = false };
        void Put(string a, string v, bool bold = false, string? fill = null, string? fmt = null, string? align = null) => sh.Cells[a] = C(v, bold, fill, fmt, null, align);
        Put("A1", "TAX INVOICE", true); sh.Cells["A1"].Size = 18; sh.Cells["A1"].Color = "#5B2A86";
        Put("A3", b.SellerName, true); Put("A4", b.SellerAddress); Put("A5", b.SellerGstin.Length > 0 ? "GSTIN: " + b.SellerGstin.ToUpperInvariant() : "");
        Put("E3", "Invoice no.", true); Put("F3", r.InvoiceNo);
        Put("E4", "Date", true); Put("F4", DateTime.Today.ToString("dd-MM-yyyy"));
        Put("E5", "Period", true); Put("F5", r.Period);
        Put("A7", "Bill to", true); Put("A8", b.ClientName, true); Put("A9", b.ClientAddress); Put("A10", b.ClientGstin.Length > 0 ? "GSTIN: " + b.ClientGstin.ToUpperInvariant() : "");
        Put("E7", "Place of supply", true); Put("F7", pos);
        string[] head = ["#", "Description", "SAC", "Qty", "Unit", "Rate ₹", "Amount ₹"];
        for (var i = 0; i < head.Length; i++) Put($"{(char)('A' + i)}12", head[i], true, "#EEE8F8");
        var row = 13;
        foreach (var (l, i) in r.Lines.Take(40).Select((l, i) => (l, i)))
        {
            Put($"A{row}", (i + 1).ToString()); Put($"B{row}", Trim(l.Text, 200)); Put($"C{row}", l.Sac.Length > 0 ? l.Sac : b.Sac);
            Put($"D{row}", l.Qty.ToString("0.##")); Put($"E{row}", l.Unit); Put($"F{row}", l.Rate.ToString("0.##"), fmt: "currency");
            Put($"G{row}", $"=D{row}*F{row}", fmt: "currency");
            row++;
        }
        var last = row - 1; row++;
        Put($"F{row}", "Taxable value", true); Put($"G{row}", $"=SUM(G13:G{last})", true, fmt: "currency"); var taxable = row++;
        var rate = b.GstRate;
        if (intra)
        {
            Put($"F{row}", $"CGST {rate / 2:0.##}%"); Put($"G{row}", $"=ROUND(G{taxable}*{(rate / 200).ToString(System.Globalization.CultureInfo.InvariantCulture)},2)", fmt: "currency"); row++;
            Put($"F{row}", $"SGST {rate / 2:0.##}%"); Put($"G{row}", $"=ROUND(G{taxable}*{(rate / 200).ToString(System.Globalization.CultureInfo.InvariantCulture)},2)", fmt: "currency"); row++;
        }
        else { Put($"F{row}", $"IGST {rate:0.##}%"); Put($"G{row}", $"=ROUND(G{taxable}*{(rate / 100).ToString(System.Globalization.CultureInfo.InvariantCulture)},2)", fmt: "currency"); row++; }
        Put($"F{row}", "Total", true, "#5B2A86"); sh.Cells[$"F{row}"].Color = "#FFFFFF";
        Put($"G{row}", $"=SUM(G{taxable}:G{row - 1})", true, "#5B2A86", "currency"); sh.Cells[$"G{row}"].Color = "#FFFFFF";
        row += 2;
        Put($"A{row}", "Made with Dhruva Planner from the project's billable milestones and hours. Check the figures before you send it."); sh.Cells[$"A{row}"].Color = "#8A85A0";
        sh.ColW["0"] = 40; sh.ColW["1"] = 330; sh.ColW["5"] = 120; sh.ColW["6"] = 130;
        var content = JsonSerializer.Serialize(new WorkbookContent { Sheets = [sh] }, JsonSerializerOptions.Web);
        var title = $"Invoice {Trim(r.InvoiceNo, 40)} · {Trim(b.ClientName.Length > 0 ? b.ClientName : r.Title, 80)}";
        var saved = await documents.SaveAsync(User.TenantId(), User.UserId(), new DocumentSave { App = SuiteApp.Workbook, Title = title, Content = content });
        return saved.Succeeded && saved.Id is Guid id ? Json(new { ok = true, url = CurrentApp.EditorUrl(SuiteApp.Workbook, id), title, gst = intra ? "CGST + SGST" : "IGST" }) : Json(new { ok = false, error = saved.Error });
    }

    // ================= attachments =================
    private string FilesFolder(Guid tenant, Guid doc) => store.FullPathOf($"{tenant:N}/PlannerFiles/{doc:N}");

    [HttpPost("files"), ValidateAntiForgeryToken, RequestSizeLimit(MaxFile + 1_000_000), RequestFormLimits(MultipartBodyLengthLimit = MaxFile + 1_000_000)]
    public async Task<IActionResult> Upload(Guid documentId, IFormFile? file, CancellationToken ct)
    {
        if (file is null || file.Length == 0) return Json(new { ok = false, error = "Choose a file first." });
        if (file.Length > MaxFile) return Json(new { ok = false, error = "Files can be up to 25 MB." });
        if (await PlanDocAsync(documentId) is null) return NotFound();
        var folder = FilesFolder(User.TenantId(), documentId);
        Directory.CreateDirectory(folder);
        var id = Guid.NewGuid().ToString("N");
        await using (var fs = System.IO.File.Create(Path.Combine(folder, id)))
            await file.CopyToAsync(fs, ct);
        var name = Path.GetFileName(file.FileName);
        if (name.Length > 150) name = name[^150..];
        return Json(new { ok = true, id, name, size = file.Length });
    }

    [HttpGet("files/{documentId:guid}/{id}")]
    public async Task<IActionResult> Download(Guid documentId, string id, string? name)
    {
        if (!Regex.IsMatch(id, "^[0-9a-f]{32}$")) return NotFound();
        if (await PlanDocAsync(documentId) is null) return NotFound();
        var path = Path.Combine(FilesFolder(User.TenantId(), documentId), id);
        if (!System.IO.File.Exists(path)) return NotFound("This file isn't there any more.");
        var safe = string.IsNullOrWhiteSpace(name) ? "file" : string.Concat(name.Split(Path.GetInvalidFileNameChars()));
        return PhysicalFile(path, "application/octet-stream", safe);
    }

    // ================= client portal =================
    private sealed record PortalIndex(Guid Tenant, Guid Owner, Guid Doc);
    private string PortalIndexPath(string token) => store.FullPathOf($"portal/{token}.json");
    private string SignoffPath(Guid tenant, Guid doc) => store.FullPathOf($"{tenant:N}/PlannerPortal/{doc:N}.json");

    /// <summary>Turns the client's link on (a new secret each time) or off.</summary>
    [HttpPost("portal"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Portal([FromBody] PlanPortalRequest r)
    {
        var doc = await PlanDocAsync(r.DocumentId);
        if (doc is null) return NotFound();
        if (!string.IsNullOrEmpty(r.Token) && Regex.IsMatch(r.Token, "^[A-Za-z0-9_-]{20,64}$") && System.IO.File.Exists(PortalIndexPath(r.Token)))
            System.IO.File.Delete(PortalIndexPath(r.Token));
        if (!r.On) return Json(new { ok = true });
        var token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(24)).Replace('+', '-').Replace('/', '_').TrimEnd('=');
        Directory.CreateDirectory(Path.GetDirectoryName(PortalIndexPath(token))!);
        await System.IO.File.WriteAllTextAsync(PortalIndexPath(token), JsonSerializer.Serialize(new PortalIndex(User.TenantId(), doc.OwnerId, doc.DocumentId)));
        return Json(new { ok = true, token, url = $"{Request.Scheme}://{Request.Host}/planner/portal/{token}" });
    }

    /// <summary>Sign-offs the client gave on the portal, merged into the plan by the editor.</summary>
    [HttpGet("signoffs/{documentId:guid}")]
    public async Task<IActionResult> Signoffs(Guid documentId)
    {
        if (await PlanDocAsync(documentId) is null) return NotFound();
        var doc = await PlanDocAsync(documentId);
        var path = SignoffPath(User.TenantId(), documentId);
        if (!System.IO.File.Exists(path) || doc is null) return Content("{}", "application/json");
        var signs = JsonSerializer.Deserialize<Dictionary<string, PlannerSignoffDto>>(await System.IO.File.ReadAllTextAsync(path), JsonSerializerOptions.Web) ?? new();
        PlannerContent? plan = null;
        try { plan = JsonSerializer.Deserialize<PlannerContent>(doc.Content, JsonSerializerOptions.Web); } catch (JsonException) { }
        if (plan is not null) foreach (var kv in signs) if (kv.Value.Fingerprint.Length > 0) kv.Value.Changed = Fingerprint(plan, doc.Title, kv.Key) != kv.Value.Fingerprint;
        return Json(signs, JsonSerializerOptions.Web);
    }

    private async Task<(PortalIndex Index, DocumentDto Doc, PlannerContent Plan)?> OpenPortalAsync(string token)
    {
        if (!Regex.IsMatch(token ?? "", "^[A-Za-z0-9_-]{20,64}$") || !System.IO.File.Exists(PortalIndexPath(token!))) return null;
        var ix = JsonSerializer.Deserialize<PortalIndex>(await System.IO.File.ReadAllTextAsync(PortalIndexPath(token!)));
        if (ix is null) return null;
        var doc = await documents.GetAsync(ix.Tenant, ix.Owner, ix.Doc);
        if (doc is null) return null;
        PlannerContent? plan;
        try { plan = JsonSerializer.Deserialize<PlannerContent>(doc.Content, JsonSerializerOptions.Web); } catch (JsonException) { return null; }
        if (plan is null || !plan.Portal.On || plan.Portal.Token != token) return null;
        return (ix, doc, plan);
    }

    /// <summary>The client's page: no sign-in, read-only, only what the project owner chose to show.</summary>
    [AllowAnonymous, HttpGet("/planner/portal/{token}")]
    public async Task<IActionResult> PortalPage(string token)
    {
        var p = await OpenPortalAsync(token);
        if (p is null) return View("PortalGone");
        var path = SignoffPath(p.Value.Index.Tenant, p.Value.Index.Doc);
        var signs = System.IO.File.Exists(path) ? JsonSerializer.Deserialize<Dictionary<string, PlannerSignoffDto>>(await System.IO.File.ReadAllTextAsync(path), JsonSerializerOptions.Web) ?? new() : new();
        foreach (var t in p.Value.Plan.Tasks) if (signs.TryGetValue(t.Id, out var s)) t.Signoff = s;
        ViewData["Token"] = token;
        ViewData["Title"] = p.Value.Doc.Title;
        return View("Portal", p.Value.Plan);
    }

    // ---- sign-off: a one-time code by email, a fingerprint of what was approved, and a sealed certificate ----
    private sealed record PendingCode(string Hash, string Email, DateTime Expires, int Tries, DateTime Sent);
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, PendingCode> Codes = new();
    private static readonly Regex EmailRx = new(@"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$", RegexOptions.Compiled);
    private sealed record CertRecord(string CertId, Guid Tenant, Guid Doc, string DocTitle, string TaskId, string Milestone, DateOnly? Due, PlannerSignoffDto Signoff, string Payload);
    private string CertPath(string id) => store.FullPathOf($"portal/certs/{id}.json");
    private static string Hash(string s) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(s))).ToLowerInvariant();

    /// <summary>What a client approves: the milestone and every task it waits for, by name and dates (progress left out, so day-to-day updates don't count as a change).</summary>
    internal static string Fingerprint(PlannerContent plan, string docTitle, string taskId)
    {
        var byId = plan.Tasks.ToDictionary(t => t.Id);
        if (!byId.TryGetValue(taskId, out var m)) return "";
        var seen = new SortedDictionary<string, PlannerTaskDto>(StringComparer.Ordinal);
        var stack = new Stack<string>(m.Deps.Select(d => d.Id));
        while (stack.Count > 0)
        {
            var id = stack.Pop();
            if (seen.ContainsKey(id) || !byId.TryGetValue(id, out var t)) continue;
            seen[id] = t;
            foreach (var d in t.Deps) stack.Push(d.Id);
        }
        var sb = new StringBuilder().Append(docTitle).Append('\n').Append($"{m.Id}|{m.Title}|{m.Due:yyyy-MM-dd}\n");
        foreach (var t in seen.Values) sb.Append($"{t.Id}|{t.Title}|{t.Start:yyyy-MM-dd}|{t.Due:yyyy-MM-dd}|{t.Dur}\n");
        return Hash(sb.ToString());
    }

    /// <summary>The server's own signing key (ECDSA P-256), made on first use and kept with the documents.</summary>
    private ECDsa SealKey()
    {
        var path = store.FullPathOf("keys/planner-signoff-key.pem");
        var key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        if (System.IO.File.Exists(path)) { key.ImportFromPem(System.IO.File.ReadAllText(path)); return key; }
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        System.IO.File.WriteAllText(path, key.ExportPkcs8PrivateKeyPem());
        return key;
    }
    private string KeyId() { using var k = SealKey(); return Hash(Convert.ToBase64String(k.ExportSubjectPublicKeyInfo()))[..16]; }
    private static string Payload(CertRecord c, PlannerSignoffDto s) =>
        $"{c.CertId}|{c.Tenant:N}|{c.Doc:N}|{c.TaskId}|{c.Milestone}|{c.Due:yyyy-MM-dd}|{s.State}|{s.By}|{s.Email}|{s.EmailVerified}|{s.At:o}|{s.Fingerprint}|{s.Note}";

    private static string Mask(string e) { var at = e.IndexOf('@'); return at <= 1 ? e : e[0] + new string('•', Math.Min(6, at - 1)) + e[at..]; }

    /// <summary>Step 1: the client types name and email; a 6-digit code goes to that email (10 minutes, 5 tries).</summary>
    [AllowAnonymous, HttpPost("/planner/portal/{token}/code"), ValidateAntiForgeryToken]
    public async Task<IActionResult> PortalCode(string token, [FromBody] PlanSignoffRequest r)
    {
        var p = await OpenPortalAsync(token);
        if (p is null) return NotFound();
        var t = p.Value.Plan.Tasks.FirstOrDefault(x => x.Id == r.TaskId && x.Milestone);
        if (t is null) return Json(new { ok = false, error = "That milestone isn't there any more." });
        var addr = (r.Email ?? "").Trim();
        if (Trim((r.By ?? "").Trim(), 80).Length < 2) return Json(new { ok = false, error = "Type your name." });
        if (!EmailRx.IsMatch(addr) || addr.Length > 200) return Json(new { ok = false, error = "Type a valid email address. The code goes there." });
        var key = token + "|" + t.Id;
        if (Codes.TryGetValue(key, out var old) && old.Sent > DateTime.UtcNow.AddSeconds(-45))
            return Json(new { ok = false, error = "A code was just sent. Please wait a minute before asking for another." });
        var code = RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");
        Codes[key] = new PendingCode(Hash(key + "|" + addr.ToLowerInvariant() + "|" + code), addr, DateTime.UtcNow.AddMinutes(10), 0, DateTime.UtcNow);
        var sent = await email.SendAsync(addr, $"{code} is your code to sign off “{t.Title}”",
            $"<p>Your code to {(r.State == "changes" ? "ask for changes on" : "sign off")} the milestone <b>{WebUtility.HtmlEncode(t.Title)}</b> in <b>{WebUtility.HtmlEncode(p.Value.Doc.Title)}</b> is:</p>" +
            $"<p style='font-size:28px;font-weight:700;letter-spacing:6px'>{code}</p><p>It works for 10 minutes. If you didn't ask for it, ignore this email.</p>");
        if (!sent) return Json(new { ok = false, error = "The code couldn't be emailed just now. Please try again in a few minutes." });
        return Json(new { ok = true, to = Mask(addr) });
    }

    /// <summary>Step 2: the code is checked, the sign-off is fingerprinted, sealed and saved, and the owner is told.</summary>
    [AllowAnonymous, HttpPost("/planner/portal/{token}/signoff"), ValidateAntiForgeryToken]
    public async Task<IActionResult> PortalSignoff(string token, [FromBody] PlanSignoffRequest r)
    {
        var p = await OpenPortalAsync(token);
        if (p is null) return NotFound();
        var t = p.Value.Plan.Tasks.FirstOrDefault(x => x.Id == r.TaskId && x.Milestone);
        if (t is null) return Json(new { ok = false, error = "That milestone isn't there any more." });
        var by = Trim((r.By ?? "").Trim(), 80);
        if (by.Length < 2) return Json(new { ok = false, error = "Type your name so the team knows who signed off." });
        var addr = (r.Email ?? "").Trim();
        var key = token + "|" + t.Id;
        if (!Codes.TryGetValue(key, out var pc) || pc.Expires < DateTime.UtcNow) return Json(new { ok = false, error = "The code has run out. Ask for a new one." });
        if (pc.Tries >= 5) { Codes.TryRemove(key, out _); return Json(new { ok = false, error = "Too many wrong codes. Ask for a new one." }); }
        if (!CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(pc.Hash), Encoding.ASCII.GetBytes(Hash(key + "|" + addr.ToLowerInvariant() + "|" + (r.Code ?? "").Trim()))))
        {
            Codes[key] = pc with { Tries = pc.Tries + 1 };
            return Json(new { ok = false, error = "That code isn't right. Check the email and try again." });
        }
        Codes.TryRemove(key, out _);

        var so = new PlannerSignoffDto
        {
            State = r.State == "changes" ? "changes" : "approved", By = by, Note = Trim((r.Note ?? "").Trim(), 1000), At = DateTime.UtcNow,
            Email = pc.Email, EmailVerified = true, Fingerprint = Fingerprint(p.Value.Plan, p.Value.Doc.Title, t.Id),
            CertId = Convert.ToHexString(RandomNumberGenerator.GetBytes(8)).ToLowerInvariant(), Ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? ""
        };
        var cert = new CertRecord(so.CertId, p.Value.Index.Tenant, p.Value.Index.Doc, p.Value.Doc.Title, t.Id, t.Title, t.Due, so, "");
        var payload = Payload(cert, so);
        using (var k = SealKey()) so.Seal = Convert.ToBase64String(k.SignData(Encoding.UTF8.GetBytes(payload), HashAlgorithmName.SHA256));
        cert = cert with { Signoff = so, Payload = payload };
        Directory.CreateDirectory(Path.GetDirectoryName(CertPath(so.CertId))!);
        await System.IO.File.WriteAllTextAsync(CertPath(so.CertId), JsonSerializer.Serialize(cert, JsonSerializerOptions.Web));

        var path = SignoffPath(p.Value.Index.Tenant, p.Value.Index.Doc);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var signs = System.IO.File.Exists(path) ? JsonSerializer.Deserialize<Dictionary<string, PlannerSignoffDto>>(await System.IO.File.ReadAllTextAsync(path), JsonSerializerOptions.Web) ?? new() : new();
        signs[t.Id] = so;
        await System.IO.File.WriteAllTextAsync(path, JsonSerializer.Serialize(signs, JsonSerializerOptions.Web));
        var certUrl = $"{Request.Scheme}://{Request.Host}/planner/certificate/{so.CertId}";
        try
        {
            var owner = (await users.ListForTenantAsync(p.Value.Index.Tenant)).FirstOrDefault(u => u.UserId == p.Value.Index.Owner);
            if (owner is not null)
                await mail.SaveAsync(p.Value.Index.Tenant, owner.UserId, new MailSend
                {
                    ToText = $"{owner.DisplayName} <{owner.Email}>",
                    Subject = (so.State == "changes" ? "Changes asked on " : "Signed off: ") + t.Title,
                    BodyHtml = $"<p><b>{WebUtility.HtmlEncode(by)}</b> ({WebUtility.HtmlEncode(pc.Email)}, email checked with a one-time code) {(so.State == "changes" ? "asked for changes on" : "signed off")} the milestone <b>{WebUtility.HtmlEncode(t.Title)}</b> in {WebUtility.HtmlEncode(p.Value.Doc.Title)}.</p>" +
                               (string.IsNullOrWhiteSpace(so.Note) ? "" : $"<blockquote>{WebUtility.HtmlEncode(so.Note)}</blockquote>") +
                               $"<p><a href=\"{certUrl}\">See the certificate</a></p>",
                    Recipients = [owner.UserId]
                });
        }
        catch (Exception) { /* the sign-off is saved either way */ }
        // the client gets the certificate link too
        await email.SendAsync(pc.Email, $"Your sign-off of “{t.Title}”", $"<p>Thank you. Your {(so.State == "changes" ? "request for changes on" : "sign-off of")} <b>{WebUtility.HtmlEncode(t.Title)}</b> is recorded.</p><p><a href=\"{certUrl}\">Your certificate</a> (certificate {so.CertId}).</p>");
        return Json(new { ok = true, certificate = certUrl });
    }

    /// <summary>The sign-off certificate: anyone with its link can check that the seal is genuine and whether the plan changed since.</summary>
    [AllowAnonymous, HttpGet("/planner/certificate/{id}")]
    public async Task<IActionResult> Certificate(string id)
    {
        if (!Regex.IsMatch(id ?? "", "^[a-f0-9]{16}$") || !System.IO.File.Exists(CertPath(id!))) return View("PortalGone");
        var c = JsonSerializer.Deserialize<CertRecord>(await System.IO.File.ReadAllTextAsync(CertPath(id!)), JsonSerializerOptions.Web)!;
        bool sealOk;
        using (var k = SealKey())
        {
            var again = Payload(c, c.Signoff);
            sealOk = again == c.Payload && k.VerifyData(Encoding.UTF8.GetBytes(again), Convert.FromBase64String(c.Signoff.Seal), HashAlgorithmName.SHA256);
        }
        bool? changed = null;
        var doc = await documents.GetAsync(c.Tenant, Guid.Empty, c.Doc) ?? await FindDocAsync(c.Tenant, c.Doc);
        if (doc is not null)
        {
            try { var plan = JsonSerializer.Deserialize<PlannerContent>(doc.Content, JsonSerializerOptions.Web); if (plan is not null) changed = Fingerprint(plan, doc.Title, c.TaskId) != c.Signoff.Fingerprint; }
            catch (JsonException) { }
        }
        ViewData["SealOk"] = sealOk; ViewData["Changed"] = changed; ViewData["KeyId"] = KeyId();
        ViewData["Doc"] = c.DocTitle; ViewData["Milestone"] = c.Milestone; ViewData["Due"] = c.Due;
        return View("Certificate", c.Signoff);
    }
    private async Task<DocumentDto?> FindDocAsync(Guid tenant, Guid doc)
    {
        foreach (var u in await users.ListForTenantAsync(tenant))
        {
            var d = await documents.GetAsync(tenant, u.UserId, doc);
            if (d is not null) return d;
        }
        return null;
    }

    // ================= portfolio =================
    /// <summary>Every project I can open, in one line each: dates, progress, late work, slip against the baseline.</summary>
    [HttpGet("portfolio")]
    public async Task<IActionResult> Portfolio()
    {
        var today = DateOnly.FromDateTime(DateTime.Today);
        var list = new List<object>();
        foreach (var s in (await documents.RecentAsync(User.TenantId(), User.UserId(), SuiteApp.Planner, 60)))
        {
            var d = await documents.GetAsync(User.TenantId(), User.UserId(), s.DocumentId);
            if (d is null) continue;
            PlannerContent? p;
            try { p = JsonSerializer.Deserialize<PlannerContent>(d.Content, JsonSerializerOptions.Web); } catch (JsonException) { continue; }
            if (p is null) continue;
            var leaves = p.Tasks.Where((t, i) => !(i + 1 < p.Tasks.Count && p.Tasks[i + 1].Level > t.Level)).ToList();
            bool Done(PlannerTaskDto t) => t.Status == "done" || t.Progress >= 100;
            double W(PlannerTaskDto t) => t.Milestone ? 0 : Math.Max(1, t.Dur);
            var total = leaves.Sum(W);
            var pct = total > 0 ? (int)Math.Round(leaves.Sum(t => W(t) * (Done(t) ? 100 : t.Progress)) / total) : 0;
            var end = leaves.Where(t => t.Due != null).Select(t => t.Due).Max() ?? p.End;
            var bEnd = leaves.Where(t => t.BDue != null).Select(t => t.BDue).Max();
            var late = leaves.Count(t => !Done(t) && t.Due is DateOnly du && du < today);
            var next = leaves.Where(t => t.Milestone && !Done(t) && t.Due != null).OrderBy(t => t.Due).FirstOrDefault();
            var owners = leaves.Where(t => !Done(t) && t.Owner.Length > 0).Select(t => t.Owner).Distinct().ToList();
            list.Add(new
            {
                id = d.DocumentId, title = d.Title, url = CurrentApp.EditorUrl(SuiteApp.Planner, d.DocumentId), start = p.Start, end, baselineEnd = bEnd,
                slip = end is DateOnly e && bEnd is DateOnly be ? e.DayNumber - be.DayNumber : (int?)null,
                pct, late, tasks = leaves.Count, next = next is null ? null : new { title = next.Title, date = next.Due },
                sprint = p.Sprints.FirstOrDefault(x => x.State == "active")?.Name, people = owners, modified = d.ModifiedUtc
            });
        }
        return Json(list);
    }

    // ================= other projects: their tasks, the shared team pool and everyone's load =================
    /// <summary>One project's tasks in short, for links between projects and for a project shown inside another.</summary>
    [HttpGet("plan/{id:guid}/tasks")]
    public async Task<IActionResult> PlanTasks(Guid id)
    {
        var d = await PlanDocAsync(id);
        if (d is null) return NotFound();
        PlannerContent? p;
        try { p = JsonSerializer.Deserialize<PlannerContent>(d.Content, JsonSerializerOptions.Web); } catch (JsonException) { return BadRequest(); }
        if (p is null) return BadRequest();
        var leaves = p.Tasks.Where((t, i) => !(i + 1 < p.Tasks.Count && p.Tasks[i + 1].Level > t.Level)).ToList();
        double W(PlannerTaskDto t) => t.Milestone ? 0 : Math.Max(1, t.Dur);
        var total = leaves.Sum(W);
        var pct = total > 0 ? (int)Math.Round(leaves.Sum(t => W(t) * (t.Status == "done" ? 100 : t.Progress)) / total) : 0;
        return Json(new
        {
            id = d.DocumentId, title = d.Title, start = p.Start, end = leaves.Where(t => t.Due != null).Select(t => t.Due).Max() ?? p.End, pct,
            people = p.People.Where(x => x.Kind == "work").Select(x => x.Name),
            tasks = p.Tasks.Select((t, i) => new { id = t.Id, key = t.Key, title = t.Title, start = t.Start, due = t.Due, progress = t.Status == "done" ? 100 : t.Progress, level = t.Level, milestone = t.Milestone, owner = t.Owner, summary = i + 1 < p.Tasks.Count && p.Tasks[i + 1].Level > t.Level })
        }, JsonSerializerOptions.Web);
    }

    public sealed record SubTaskEdit(string? Title, DateOnly? Start, DateOnly? Due, int? Progress, string? Owner);

    /// <summary>Changes a few things on a task of another project (opened from a project shown inside this one).
    /// Only the fields sent change; everything else in that plan is kept exactly as it was. Its dates are worked out
    /// again the next time that plan opens.</summary>
    [HttpPost("plan/{id:guid}/tasks/{taskId}"), ValidateAntiForgeryToken]
    public async Task<IActionResult> EditPlanTask(Guid id, string taskId, [FromBody] SubTaskEdit body)
    {
        var d = await PlanDocAsync(id);
        if (d is null) return NotFound();
        System.Text.Json.Nodes.JsonNode? root;
        try { root = System.Text.Json.Nodes.JsonNode.Parse(d.Content); } catch (JsonException) { return BadRequest(); }
        if (root?["tasks"] is not System.Text.Json.Nodes.JsonArray tasks) return BadRequest();
        var t = tasks.OfType<System.Text.Json.Nodes.JsonObject>().FirstOrDefault(x => (string?)x["id"] == taskId);
        if (t is null) return NotFound();
        var changes = new List<string>();
        if (body.Title is { } ti && ti.Trim().Length > 0) { t["title"] = Trim(ti.Trim(), 200); changes.Add("the name"); }
        if (body.Start is DateOnly st) { t["start"] = st.ToString("yyyy-MM-dd"); changes.Add("the start"); }
        if (body.Due is DateOnly du) { t["due"] = du.ToString("yyyy-MM-dd"); changes.Add("the finish"); }
        if (body.Start is DateOnly s2 && body.Due is DateOnly d2 && d2 >= s2)
        {
            var n = 0; for (var x = s2; x <= d2; x = x.AddDays(1)) if (x.DayOfWeek != DayOfWeek.Sunday) n++;
            t["dur"] = Math.Max(1, n);
        }
        if (body.Progress is int pr) { pr = Math.Clamp(pr, 0, 100); t["progress"] = pr; if (pr >= 100) t["status"] = "done"; else if ((string?)t["status"] == "done") t["status"] = "doing"; changes.Add("% complete"); }
        if (body.Owner is { } ow) { t["owner"] = Trim(ow.Trim(), 80); changes.Add("the owner"); }
        if (changes.Count == 0) return Json(new { ok = true, changed = 0 });
        if (t["log"] is not System.Text.Json.Nodes.JsonArray log) t["log"] = log = new System.Text.Json.Nodes.JsonArray();
        log.Add(new System.Text.Json.Nodes.JsonObject { ["by"] = User.Identity?.Name ?? "Someone", ["text"] = "changed " + string.Join(", ", changes) + " from another project", ["at"] = DateTime.UtcNow });
        var saved = await documents.SaveAsync(User.TenantId(), User.UserId(), new DocumentSave { DocumentId = d.DocumentId, App = SuiteApp.Planner, Title = d.Title, Content = root.ToJsonString() });
        if (!saved.Succeeded) return StatusCode(403, new { ok = false, error = saved.Error ?? "You can't change that project." });
        return Json(new { ok = true, changed = changes.Count });
    }

    private string PoolPath() => store.FullPathOf($"{User.TenantId():N}/PlannerPool/pool.json");
    public sealed record PoolBody(List<PlannerPersonDto>? People);

    /// <summary>The company's shared team pool: people and costs with their rates, used by every project.</summary>
    [HttpGet("pool")]
    public async Task<IActionResult> Pool()
    {
        var path = PoolPath();
        var list = System.IO.File.Exists(path) ? JsonSerializer.Deserialize<List<PlannerPersonDto>>(await System.IO.File.ReadAllTextAsync(path), JsonSerializerOptions.Web) ?? new() : new();
        return Json(list, JsonSerializerOptions.Web);
    }

    [HttpPost("pool"), ValidateAntiForgeryToken]
    public async Task<IActionResult> SavePool([FromBody] PoolBody body)
    {
        var list = (body.People ?? new()).Where(p => !string.IsNullOrWhiteSpace(p.Name)).Take(500)
            .Select(p => new PlannerPersonDto { Name = Trim(p.Name.Trim(), 80), Email = Trim(p.Email ?? "", 200), Kind = p.Kind is "cost" or "material" ? p.Kind : "work", Group = Trim(p.Group ?? "", 60), Rate = Math.Max(0, p.Rate), MaxUnits = Math.Clamp(p.MaxUnits, 1, 300) })
            .GroupBy(p => p.Name, StringComparer.OrdinalIgnoreCase).Select(g => g.Last()).OrderBy(p => p.Name).ToList();
        var path = PoolPath();
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        await System.IO.File.WriteAllTextAsync(path, JsonSerializer.Serialize(list, JsonSerializerOptions.Web));
        return Json(new { ok = true, count = list.Count });
    }

    /// <summary>Hours each person has in every project I can open, per week for the next 8 weeks (Monday to Friday spread).</summary>
    [HttpGet("pool/load")]
    public async Task<IActionResult> PoolLoad()
    {
        var today = DateOnly.FromDateTime(DateTime.Today);
        var monday = today.AddDays(-(((int)today.DayOfWeek + 6) % 7));
        const int weeks = 8;
        var load = new Dictionary<string, double[]>(StringComparer.OrdinalIgnoreCase);
        var where = new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase);
        var units = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        foreach (var s in await documents.RecentAsync(User.TenantId(), User.UserId(), SuiteApp.Planner, 60))
        {
            var d = await documents.GetAsync(User.TenantId(), User.UserId(), s.DocumentId);
            if (d is null) continue;
            PlannerContent? p;
            try { p = JsonSerializer.Deserialize<PlannerContent>(d.Content, JsonSerializerOptions.Web); } catch (JsonException) { continue; }
            if (p is null) continue;
            foreach (var r in p.People) if (r.Kind == "work") units[r.Name] = Math.Min(units.GetValueOrDefault(r.Name, 300), r.MaxUnits);
            for (var i = 0; i < p.Tasks.Count; i++)
            {
                var t = p.Tasks[i];
                if (i + 1 < p.Tasks.Count && p.Tasks[i + 1].Level > t.Level) continue;
                if (t.Inactive || t.Milestone || t.Owner.Length == 0 || t.Status == "done" || t.Progress >= 100 || t.Start is not DateOnly a || t.Due is not DateOnly b || b < a) continue;
                var days = new List<DateOnly>();
                for (var x = a; x <= b; x = x.AddDays(1)) if (x.DayOfWeek is not (DayOfWeek.Saturday or DayOfWeek.Sunday)) days.Add(x);
                if (days.Count == 0) continue;
                var team = t.Assign is { Count: > 0 } ? t.Assign : [new PlannerAssignDto { Name = t.Owner, Units = t.Units ?? 100 }];
                var unitSum = Math.Max(1, team.Sum(m => Math.Max(1, m.Units)));
                foreach (var m in team)
                {
                    if (string.IsNullOrWhiteSpace(m.Name)) continue;
                    var hours = (t.Work is double tw ? tw * Math.Max(1, m.Units) / unitSum : Math.Max(1, t.Dur) * 8.0 * Math.Max(1, m.Units) / 100.0) * (100 - t.Progress) / 100.0;
                    var per = hours / days.Count;
                    if (!load.TryGetValue(m.Name, out var arr)) load[m.Name] = arr = new double[weeks];
                    foreach (var x in days)
                    {
                        var w = (x.DayNumber - monday.DayNumber) / 7;
                        if (w >= 0 && w < weeks) arr[w] += per;
                    }
                    (where.TryGetValue(m.Name, out var hs) ? hs : where[m.Name] = new()).Add(d.Title);
                }
            }
        }
        return Json(new
        {
            weeks = Enumerable.Range(0, weeks).Select(w => monday.AddDays(7 * w)).ToList(),
            people = load.OrderBy(k => k.Key).Select(k => new { name = k.Key, hours = k.Value.Select(h => Math.Round(h, 1)).ToArray(), capacity = 40.0 * units.GetValueOrDefault(k.Key, 100) / 100, projects = where[k.Key].OrderBy(x => x).ToList() })
        }, JsonSerializerOptions.Web);
    }

    // ---- helpers ----
    private static string Trim(string s, int n) => s.Length > n ? s[..n] : s;
    private static string HtmlToText(string html)
    {
        var t = Regex.Replace(html ?? "", @"<(br|/p|/div|/li|/h\d)[^>]*>", "\n", RegexOptions.IgnoreCase);
        t = Regex.Replace(t, "<[^>]+>", "");
        t = WebUtility.HtmlDecode(t);
        return Regex.Replace(t, @"\n{3,}", "\n\n").Trim();
    }
    /// <summary>Alerts are built by our own page, but still: only simple tags, no scripts or attributes except href.</summary>
    private static string SafeHtml(string html)
    {
        var sb = new StringBuilder();
        foreach (Match m in Regex.Matches(html ?? "", @"<[^>]*>|[^<]+"))
        {
            var v = m.Value;
            if (!v.StartsWith('<')) { sb.Append(v); continue; }
            var tag = Regex.Match(v, @"^</?\s*([a-zA-Z0-9]+)");
            if (!tag.Success) continue;
            var name = tag.Groups[1].Value.ToLowerInvariant();
            if (name is not ("p" or "b" or "i" or "br" or "ul" or "li" or "a" or "blockquote" or "strong" or "em" or "h3" or "small")) continue;
            if (v.StartsWith("</")) { sb.Append($"</{name}>"); continue; }
            var href = Regex.Match(v, "href\\s*=\\s*['\"](/[^'\"]*|https?://[^'\"]*)['\"]", RegexOptions.IgnoreCase);
            sb.Append(name == "a" && href.Success ? $"<a href=\"{WebUtility.HtmlEncode(href.Groups[1].Value)}\">" : $"<{name}>");
        }
        return sb.ToString();
    }
}
