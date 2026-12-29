using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.UI.Controllers;

public sealed class LabelChange
{
    public string? Key { get; set; }
    public string? Reason { get; set; }
}

public sealed class CaseActionRequest
{
    public string Action { get; set; } = "";
    public List<Guid>? Ids { get; set; }
}

/// <summary>
/// Compliance (/compliance): the client admin's screen for sensitivity labels, retention, legal holds, eDiscovery,
/// add-ins and the audit log, plus the small calls every editor makes (a file's label, the add-in store).
/// </summary>
[Authorize]
[Route("compliance")]
public sealed class ComplianceController(ComplianceDesk desk, PlanDesk plans, IComplianceService store, IDocumentService documents, IUserService users) : Controller
{
    private bool IsAdmin => User.IsInRole(AppRoles.TenantAdmin) && !User.IsSuperAdmin();
    private Guid T => User.TenantId();
    private static readonly JsonSerializerOptions Json = ComplianceJson.Options;

    private IActionResult Ok(object o) => new JsonResult(o, Json);
    private IActionResult Fail(string error, int status = 400) => new JsonResult(new { ok = false, error }, Json) { StatusCode = status };

    // =========================================================== the admin screen
    [HttpGet(""), NeedsPlan("compliance")]
    public IActionResult Index()
    {
        if (User.IsSuperAdmin()) return Redirect("/admin");
        if (!IsAdmin) return Redirect("/");
        // X-Partial: the side rail opens the page in place (js/ajax-panel.js) and asks for its content only
        ViewData["Partial"] = Request.Headers["X-Partial"] == "1";
        return View();
    }

    [HttpGet("data"), NeedsPlan("compliance")]
    public async Task<IActionResult> Data()
    {
        if (!IsAdmin) return Fail("Only admins can see this.", 403);
        var docs = await store.AllDocumentsAsync(T);
        var people = await users.ListForTenantAsync(T);
        var cases = await desk.CasesAsync(T);
        var due = await desk.DueAsync(T);
        return Ok(new
        {
            ok = true,
            labels = await desk.LabelsAsync(T),
            retention = await desk.RetentionAsync(T),
            cases = cases.Cases,
            addins = await desk.AddinsAsync(T),
            catalog = ComplianceDesk.Catalog,
            people = people.Select(p => new { id = p.UserId, name = p.DisplayName, email = p.Email }),
            files = docs.Select(d => new { id = d.DocumentId, app = d.App.ToString().ToLowerInvariant(), title = d.Title, owner = d.OwnerName, ownerId = d.OwnerId, modified = d.ModifiedUtc, size = d.SizeBytes, label = d.LabelKey }),
            due,
            heldCount = docs.Count(d => cases.Cases.Any(c => c.Status == "open" && (c.Held.Contains(d.DocumentId) || c.Custodians.Contains(d.OwnerId))))
        });
    }

    [HttpPost("labels"), NeedsPlan("compliance"), ValidateAntiForgeryToken]
    public async Task<IActionResult> SaveLabels([FromBody] LabelPolicy policy)
    {
        if (!IsAdmin) return Fail("Only admins can change labels.", 403);
        var err = await desk.SaveLabelsAsync(T, policy, User.UserId());
        return err is null ? Ok(new { ok = true, labels = await desk.LabelsAsync(T) }) : Fail(err);
    }

    [HttpPost("retention"), NeedsPlan("compliance"), ValidateAntiForgeryToken]
    public async Task<IActionResult> SaveRetention([FromBody] RetentionPolicy policy)
    {
        if (!IsAdmin) return Fail("Only admins can change retention.", 403);
        var err = await desk.SaveRetentionAsync(T, policy, User.UserId());
        return err is null ? Ok(new { ok = true, retention = await desk.RetentionAsync(T), due = await desk.DueAsync(T) }) : Fail(err);
    }

    [HttpPost("retention/dispose"), NeedsPlan("compliance"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Dispose([FromBody] List<Guid> ids)
    {
        if (!IsAdmin) return Fail("Only admins can remove files.", 403);
        var n = await desk.DisposeAsync(T, ids ?? new(), User.UserId());
        return Ok(new { ok = true, removed = n, due = await desk.DueAsync(T) });
    }

    [HttpPost("cases"), NeedsPlan("compliance"), ValidateAntiForgeryToken]
    public async Task<IActionResult> SaveCase([FromBody] ComplianceCase c)
    {
        if (!IsAdmin) return Fail("Only admins can run eDiscovery.", 403);
        var saved = await desk.SaveCaseAsync(T, c, User.UserId(), User.DisplayName());
        return saved is null ? Fail("Give the case a name.") : Ok(new { ok = true, @case = saved });
    }

    [HttpPost("cases/{id}/search"), NeedsPlan("compliance"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Search(string id, [FromBody] CaseQuery query)
    {
        if (!IsAdmin) return Fail("Only admins can run eDiscovery.", 403);
        var c = (await desk.CasesAsync(T)).Cases.FirstOrDefault(x => x.Id == id);
        var hits = await desk.SearchAsync(T, query, c);
        await store.AuditAsync(T, User.UserId(), "search", null, $"{c?.Name ?? "Search"}: “{query?.Words}” · {hits.Count} file(s)");
        return Ok(new { ok = true, hits });
    }

    [HttpPost("cases/{id}/action"), NeedsPlan("compliance"), ValidateAntiForgeryToken]
    public async Task<IActionResult> CaseAction(string id, [FromBody] CaseActionRequest req)
    {
        if (!IsAdmin) return Fail("Only admins can run eDiscovery.", 403);
        var err = await desk.CaseActionAsync(T, id, req.Action, req.Ids, User.UserId());
        return err is null ? Ok(new { ok = true, cases = (await desk.CasesAsync(T)).Cases }) : Fail(err);
    }

    [HttpGet("cases/{id}/export"), NeedsPlan("compliance")]
    public async Task<IActionResult> Export(string id)
    {
        if (!IsAdmin) return Forbid();
        try
        {
            var (zip, _) = await desk.ExportAsync(T, id, User.UserId(), User.DisplayName());
            var name = (await desk.CasesAsync(T)).Cases.FirstOrDefault(c => c.Id == id)?.Name ?? "case";
            name = string.Concat(name.Select(ch => char.IsLetterOrDigit(ch) || ch is ' ' or '-' ? ch : ' ')).Trim();
            return File(zip, "application/zip", $"eDiscovery - {name} - {DateTime.Now:yyyy-MM-dd}.zip");
        }
        catch (InvalidOperationException ex) { return NotFound(ex.Message); }
    }

    [HttpPost("addins"), NeedsPlan("compliance"), ValidateAntiForgeryToken]
    public async Task<IActionResult> SaveAddins([FromBody] AddinPolicy policy)
    {
        if (!IsAdmin) return Fail("Only admins can change add-ins.", 403);
        var err = await desk.SaveAddinsAsync(T, policy, User.UserId());
        return err is null ? Ok(new { ok = true, addins = await desk.AddinsAsync(T) }) : Fail(err);
    }

    [HttpGet("audit"), NeedsPlan("compliance")]
    public async Task<IActionResult> Audit(string? kind = null, Guid? doc = null, int take = 500)
    {
        if (!IsAdmin) return Fail("Only admins can see the audit log.", 403);
        return Ok(new { ok = true, items = await store.AuditListAsync(T, Math.Clamp(take, 1, 5000), string.IsNullOrWhiteSpace(kind) ? null : kind, doc) });
    }

    // =========================================================== what every editor calls
    /// <summary>The file's label, the label choices and the rules, for the label chip in the editors.</summary>
    [HttpGet("doc/{id:guid}")]
    public async Task<IActionResult> Doc(Guid id)
    {
        if (User.IsSuperAdmin()) return Fail("Super admins have no files.", 403);
        if (await documents.GetAsync(T, User.UserId(), id) is null) return Fail("You can't open this file.", 404);
        var (label, policy) = await desk.LabelOfAsync(T, id);
        var hold = await desk.DeleteBlockAsync(T, id);
        // a plan without Compliance: a label that is on a file keeps protecting it, but nobody picks a new one
        var canPick = (await plans.ForTenantAsync(T)).Compliance;
        return Ok(new { ok = true, label = label?.Key, labels = policy.Labels, canPick, mandatory = canPick && policy.Mandatory, justify = policy.JustifyDowngrade, kept = hold });
    }

    [HttpPost("doc/{id:guid}/label"), NeedsPlan("compliance"), ValidateAntiForgeryToken]
    public async Task<IActionResult> SetLabel(Guid id, [FromBody] LabelChange change)
    {
        if (await documents.GetAsync(T, User.UserId(), id) is null) return Fail("You can't open this file.", 404);
        var err = await desk.SetLabelAsync(T, id, string.IsNullOrWhiteSpace(change?.Key) ? null : change!.Key, change?.Reason, User.UserId());
        return err is null ? Ok(new { ok = true }) : Fail(err);
    }

    /// <summary>The editors note what the label stopped (a print, a copy) and what people printed.</summary>
    [HttpPost("doc/{id:guid}/event"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Event(Guid id, string kind)
    {
        if (kind is not ("print" or "print-blocked" or "copy-blocked" or "share-blocked" or "download-blocked")) return Fail("Unknown event.");
        if (await documents.GetAsync(T, User.UserId(), id) is null) return Fail("You can't open this file.", 404);
        await store.AuditAsync(T, User.UserId(), kind, id, "");
        return Ok(new { ok = true });
    }

    /// <summary>The add-in store for this person in one app.</summary>
    [HttpGet("store")]
    public async Task<IActionResult> Store(string? app = null)
    {
        if (User.IsSuperAdmin()) return Fail("Super admins have no apps.", 403);
        return Ok(await desk.StoreForAsync(T, User.UserId(), app));
    }

    [HttpPost("store/install"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Install(string key, bool on)
    {
        var p = await desk.AddinsAsync(T);
        if (!p.AllowUserInstall && on) return Fail("Your admin hasn't allowed installing add-ins. Ask them to add it for everyone.");
        if (on && ComplianceDesk.Catalog.Concat(p.Custom).All(a => a.Key != key)) return Fail("That add-in isn't in your company's store.");
        if (!on && p.Deployed.Contains(key)) return Fail("Your admin added this add-in for everyone, so it stays.");
        var mine = await desk.MyAddinsAsync(T, User.UserId());
        if (on) mine.Add(key); else mine.Remove(key);
        await desk.SaveMyAddinsAsync(T, User.UserId(), mine);
        await store.AuditAsync(T, User.UserId(), on ? "addin-install" : "addin-remove", null, key);
        return Ok(new { ok = true });
    }
}
