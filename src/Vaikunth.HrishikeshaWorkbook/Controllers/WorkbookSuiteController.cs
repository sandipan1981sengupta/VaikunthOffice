using System.Collections.Concurrent;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.HrishikeshaWorkbook.Controllers;

public sealed class FormSaveRequest { public Guid DocumentId { get; set; } public WorkbookForm Form { get; set; } = new(); }
public sealed class FormIdRequest { public Guid DocumentId { get; set; } public string Id { get; set; } = ""; public bool Open { get; set; } }
public sealed class ReportRequest { public Guid DocumentId { get; set; } public SheetReport Report { get; set; } = new(); public bool Test { get; set; } }

/// <summary>Hrishikesha Workbook: phone forms whose answers become rows, and sheets that are emailed on a schedule.</summary>
[Area("workbook"), Authorize, Route("workbook/suite")]
public sealed class WorkbookSuiteController(IDocumentService documents, FormDesk forms, ReportDesk reports, BrandDesk brand, IOptions<SuiteOptions> suite) : Controller
{
    private async Task<bool> MayOpen(Guid doc) => await documents.GetAsync(User.TenantId(), User.UserId(), doc) is { App: SuiteApp.Workbook };
    private string UrlOf(WorkbookForm f) => $"{suite.Value.BaseUrl(Request)}/form/{f.Token}";

    [HttpGet("forms/{doc:guid}")]
    public async Task<IActionResult> Forms(Guid doc) => await MayOpen(doc)
        ? Json((await forms.ListAsync(User.TenantId(), doc)).Select(f => new { form = f, url = UrlOf(f), live = FormDesk.IsOpen(f) })) : NotFound();

    [HttpPost("forms/save"), ValidateAntiForgeryToken]
    public async Task<IActionResult> SaveForm([FromBody] FormSaveRequest r)
    {
        if (!await MayOpen(r.DocumentId)) return Json(new { ok = false, error = "Save the workbook first." });
        var (why, f) = await forms.SaveAsync(User.TenantId(), User.UserId(), r.DocumentId, r.Form);
        return Json(new { ok = why is null, error = why, form = f, url = f is null ? null : UrlOf(f) });
    }
    [HttpPost("forms/open"), ValidateAntiForgeryToken]
    public async Task<IActionResult> OpenForm([FromBody] FormIdRequest r) => Json(new { ok = await MayOpen(r.DocumentId) && await forms.OpenCloseAsync(User.TenantId(), r.DocumentId, r.Id, r.Open) });
    [HttpPost("forms/delete"), ValidateAntiForgeryToken]
    public async Task<IActionResult> DeleteForm([FromBody] FormIdRequest r) => Json(new { ok = await MayOpen(r.DocumentId) && await forms.DeleteAsync(User.TenantId(), r.DocumentId, r.Id) });

    [HttpGet("answers/{doc:guid}")]
    public async Task<IActionResult> Answers(Guid doc, string id, int after) => await MayOpen(doc) ? Json(await forms.AnswersAsync(User.TenantId(), doc, id ?? "", after)) : NotFound();

    // ---- scheduled reports ----
    [HttpGet("reports/{doc:guid}")]
    public async Task<IActionResult> Reports(Guid doc) => await MayOpen(doc)
        ? Json(new { mail = reports.MailReady, items = (await reports.ListAsync(User.TenantId(), doc)).Select(r => new { r.Id, r.Sheet, r.Range, r.To, r.Subject, r.Every, r.Day, r.Time, r.OwnerName, r.NextUtc, r.LastUtc, r.Last }) }) : NotFound();

    [HttpPost("reports/save"), ValidateAntiForgeryToken]
    public async Task<IActionResult> SaveReport([FromBody] ReportRequest q)
    {
        if (!await MayOpen(q.DocumentId)) return Json(new { ok = false, error = "Save the workbook first." });
        var r = q.Report; r.Tenant = User.TenantId(); r.Owner = User.UserId(); r.OwnerName = User.DisplayName(); r.Doc = q.DocumentId; r.BaseUrl = suite.Value.BaseUrl(Request); r.Last = ""; r.LastUtc = null;
        if (q.Test) r.To = [User.Identity!.Name!];
        if (ReportDesk.Tidy(r) is string wrong) return Json(new { ok = false, error = wrong });
        var why = q.Test ? await reports.SendAsync(r, [User.Identity!.Name!.ToLowerInvariant()]) : await reports.AddAsync(r);
        return Json(new { ok = why is null, error = why, next = r.NextUtc });
    }
    [HttpPost("reports/stop"), ValidateAntiForgeryToken]
    public async Task<IActionResult> StopReport([FromBody] FormIdRequest r) => Json(new { ok = await MayOpen(r.DocumentId) && await reports.StopAsync(User.TenantId(), r.DocumentId, r.Id) });

    // ---- the form itself: anyone with the link, no sign-in ----
    private static readonly ConcurrentDictionary<string, (DateTime Minute, int Count)> Busy = new();
    private bool TooFast(string token)
    {
        if (Busy.Count > 20000) Busy.Clear();
        var now = DateTime.UtcNow; now = new DateTime(now.Year, now.Month, now.Day, now.Hour, now.Minute, 0, DateTimeKind.Utc);
        // people of one office often share an address, so the limit is generous
        return Busy.AddOrUpdate(token + HttpContext.Connection.RemoteIpAddress, (now, 1), (_, o) => o.Minute == now ? (now, o.Count + 1) : (now, 1)).Count > 60;
    }

    [AllowAnonymous, HttpGet("/form/{token}")]
    public async Task<IActionResult> Form(string token)
    {
        if (await forms.OpenAsync(token) is not { } f) return View("Form", null);
        var kit = await brand.KitAsync(f.Link.Tenant);
        ViewData["Kit"] = kit.SavedUtc is null ? null : kit; ViewData["Token"] = token;
        return View("Form", f.Form);
    }

    [AllowAnonymous, HttpPost("/form/{token}"), ValidateAntiForgeryToken, RequestSizeLimit(200_000)]
    public async Task<IActionResult> Answer(string token, [FromBody] Dictionary<string, string> got)
    {
        if (await forms.OpenAsync(token) is not { } f) return Json(new { ok = false, error = "This form isn't there any more." });
        if (TooFast(token)) return Json(new { ok = false, error = "Too many answers at once. Wait a minute and try again." });
        if (!string.IsNullOrEmpty(got.GetValueOrDefault("website"))) return Json(new { ok = true });   // a robot filled in the box people can't see
        var why = await forms.AnswerAsync(f.Link, f.Form, got);
        return Json(new { ok = why is null, error = why });
    }
}
