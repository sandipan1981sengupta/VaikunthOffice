using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.UI.Controllers;

public sealed class ShareRequest { public Guid DocumentId { get; set; } public List<Guid> People { get; set; } = new(); public bool CanEdit { get; set; } public string Note { get; set; } = ""; }
public sealed class ApprovalSendRequest { public Guid DocumentId { get; set; } public Guid To { get; set; } public string Note { get; set; } = ""; public DateOnly? Due { get; set; } }
public sealed class ApprovalAnswerRequest { public string Id { get; set; } = ""; public bool Approve { get; set; } public string Note { get; set; } = ""; }

/// <summary>What every editor shares: people of the company, sharing a file, sending it for approval, and the Approvals page.</summary>
[Authorize]
public sealed class SuiteToolsController(IDocumentService documents, IUserService users, ApprovalDesk approvals, PlanDesk plans, IOptions<SuiteOptions> suite, IComplianceService compliance) : Controller
{
    private string BaseUrl => suite.Value.BaseUrl(Request);
    private static string UrlOf(SuiteApp app, Guid id) => CurrentApp.EditorUrl(app, id);

    /// <summary>The company's people for a "pick someone" list (never the person asking).</summary>
    [HttpGet("suite/people")]
    public async Task<IActionResult> People()
    {
        if (User.IsSuperAdmin()) return Json(Array.Empty<object>());
        var me = User.UserId();
        return Json((await users.ListForTenantAsync(User.TenantId())).Where(p => p.IsActive && p.UserId != me).OrderByDescending(p => p.Role == AppRoles.TenantAdmin).ThenBy(p => p.DisplayName)
            .Select(p => new { id = p.UserId, name = p.DisplayName, email = p.Email, job = p.JobTitle ?? "", admin = p.Role == AppRoles.TenantAdmin, tone = Math.Abs(p.AvatarTone) % 6, initials = Names.Initials(p.DisplayName), photo = UserExtensions.PhotoUrl(p.UserId, p.PhotoVersion) }));
    }

    [HttpPost("suite/share"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Share([FromBody] ShareRequest r)
    {
        var tenant = User.TenantId(); var me = User.UserId();
        var doc = await documents.GetAsync(tenant, me, r.DocumentId);
        if (doc is null) return Json(new { ok = false, error = "Save the file first, then share it." });
        var pick = (await users.ListForTenantAsync(tenant)).Where(p => p.IsActive && p.UserId != me && r.People.Contains(p.UserId)).ToList();
        if (pick.Count == 0) return Json(new { ok = false, error = "Pick at least one person." });
        int shared = 0, told = 0;
        var note = (r.Note ?? "").Trim(); if (note.Length > 1000) note = note[..1000];
        foreach (var p in pick)
        {
            if (!await documents.ShareAsync(tenant, me, r.DocumentId, p.UserId, r.CanEdit)) continue;
            shared++;
            if (await approvals.NoticeAsync(tenant, me, p, $"{User.DisplayName()} shared “{doc.Title}” with you",
                $"<p><b>{System.Net.WebUtility.HtmlEncode(User.DisplayName())}</b> shared <b>{System.Net.WebUtility.HtmlEncode(doc.Title)}</b> with you. You can {(r.CanEdit ? "change" : "read")} it.</p>" +
                (note.Length > 0 ? $"<blockquote>{System.Net.WebUtility.HtmlEncode(note)}</blockquote>" : ""), BaseUrl, UrlOf(doc.App, doc.DocumentId), "Open the file")) told++;
        }
        if (shared == 0) return Json(new { ok = false, error = "Only someone who owns or can edit this file may share it." });
        await compliance.AuditAsync(tenant, me, "shared", r.DocumentId, string.Join(", ", pick.Select(p => p.DisplayName)));
        return Json(new { ok = true, shared, told });
    }

    // ---- approvals ----
    [HttpGet("approvals"), NeedsPlan("approvals")]
    public async Task<IActionResult> Index()
    {
        if (User.IsSuperAdmin()) return Redirect("/admin");
        ViewData["Partial"] = Request.Headers["X-Partial"] == "1";
        return View("~/Views/Suite/Approvals.cshtml", await approvals.MineAsync(User.TenantId(), User.UserId()));
    }
    private async Task<bool> On() => (await plans.ForTenantAsync(User.TenantId())).Approvals;
    [HttpGet("approvals/count")]
    public async Task<IActionResult> Count() => Json(new { waiting = User.IsSuperAdmin() || !await On() ? 0 : await approvals.WaitingForAsync(User.TenantId(), User.UserId()) });

    [HttpGet("approvals/file/{id:guid}")]
    public async Task<IActionResult> ForFile(Guid id)
    {
        if (!await On()) return Json(new { none = true });
        var (it, changed) = await approvals.ForFileAsync(User.TenantId(), User.UserId(), id);
        if (it is null || (it.FromId != User.UserId() && it.ToId != User.UserId() && await documents.GetAsync(User.TenantId(), User.UserId(), id) is null)) return Json(new { none = true });
        return Json(new { id = it.Id, state = it.State, from = it.FromName, to = it.ToName, note = it.Note, answer = it.Answer, due = it.Due, sent = it.SentUtc, done = it.DoneUtc, changed, forMe = it.ToId == User.UserId() && it.State == "waiting", mine = it.FromId == User.UserId(), log = it.Log });
    }
    [HttpPost("approvals/send"), NeedsPlan("approvals"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Send([FromBody] ApprovalSendRequest r)
    {
        var why = await approvals.SendAsync(User.TenantId(), User.UserId(), User.DisplayName(), r.DocumentId, r.To, r.Note, r.Due, BaseUrl, UrlOf);
        return Json(new { ok = why is null, error = why });
    }
    [HttpPost("approvals/answer"), NeedsPlan("approvals"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Answer([FromBody] ApprovalAnswerRequest r)
    {
        var (why, it) = await approvals.AnswerAsync(User.TenantId(), User.UserId(), User.DisplayName(), r.Id, r.Approve, r.Note, BaseUrl, UrlOf);
        return Json(new { ok = why is null, error = why, state = it?.State });
    }
    [HttpPost("approvals/cancel"), NeedsPlan("approvals"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Cancel([FromBody] ApprovalAnswerRequest r) =>
        Json(new { ok = await approvals.CancelAsync(User.TenantId(), User.UserId(), User.DisplayName(), r.Id) });
}

/// <summary>Company brand kit (/brand): the client admin sets the logo, colours, fonts and letterhead once.</summary>
[Authorize]
public sealed class BrandController(SuiteData data, BrandDesk brand) : Controller
{
    [HttpGet("brand"), NeedsPlan("brand"), Authorize(Roles = AppRoles.TenantAdmin)]
    public async Task<IActionResult> Index()
    {
        ViewData["Partial"] = Request.Headers["X-Partial"] == "1";
        var kit = await brand.KitAsync(User.TenantId());
        if (kit.SavedUtc is null) kit.Company = User.TenantName();
        return View("~/Views/Suite/Brand.cshtml", kit);
    }

    [HttpPost("brand"), NeedsPlan("brand"), Authorize(Roles = AppRoles.TenantAdmin), ValidateAntiForgeryToken, RequestSizeLimit(2_000_000)]
    public async Task<IActionResult> Save([FromBody] BrandKit kit)
    {
        if (BrandDesk.Tidy(kit) is string wrong) return Json(new { ok = false, error = wrong });
        kit.SavedUtc = DateTime.UtcNow;
        await data.ChangeAsync<BrandKit>(BrandDesk.PathOf(User.TenantId()), old =>
        {
            foreach (var p in typeof(BrandKit).GetProperties()) p.SetValue(old, p.GetValue(kit));
        });
        return Json(new { ok = true });
    }

    /// <summary>For the editors: the kit, and the letterhead ready to put in.</summary>
    [HttpGet("brand/kit")]
    public async Task<IActionResult> Kit()
    {
        var k = await brand.KitAsync(User.TenantId());
        return Json(new { on = k.On, ready = k.SavedUtc is not null, kit = k, letterhead = k.SavedUtc is null ? "" : BrandDesk.LetterheadHtml(k) });
    }
    /// <summary>The letterhead of what is on the screen now, before it is saved.</summary>
    [HttpPost("brand/preview"), NeedsPlan("brand"), Authorize(Roles = AppRoles.TenantAdmin), ValidateAntiForgeryToken, RequestSizeLimit(2_000_000)]
    public IActionResult Preview([FromBody] BrandKit kit) => BrandDesk.Tidy(kit) is string wrong ? Json(new { ok = false, error = wrong }) : Json(new { ok = true, html = BrandDesk.LetterheadHtml(kit) });
}
