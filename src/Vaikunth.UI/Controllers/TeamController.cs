using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.UI.Controllers;

public sealed class TeamViewModel
{
    public List<TeamMemberDto> People { get; init; } = new();
    public TenantDto? Company { get; init; }
    public Guid Me { get; init; }
    public string Show { get; init; } = "all";
    public bool EmailConfigured { get; init; }
    public Guid? Selected { get; init; }
}

/// <summary>
/// The client admin's People page (/team): invite the people in the office by email, resend links,
/// send a password reset, make someone an admin, or switch them off.
/// </summary>
[Authorize(Roles = AppRoles.TenantAdmin)]
[Route("team")]
public sealed class TeamController : Controller
{
    private readonly IUserService _users;
    private readonly ITenantService _tenants;
    private readonly IPasswordLinkService _links;
    private readonly IAccountEmailService _emails;
    private readonly IAppEmailSender _sender;
    private readonly SuiteOptions _suite;

    public TeamController(IUserService users, ITenantService tenants, IPasswordLinkService links, IAccountEmailService emails,
        IAppEmailSender sender, IOptions<SuiteOptions> suite)
    {
        _users = users;
        _tenants = tenants;
        _links = links;
        _emails = emails;
        _sender = sender;
        _suite = suite.Value;
    }

    /// <summary>After a post: the page's own script (fetch) gets {ok, message, url} and reloads only the content;
    /// a plain form post goes back to the page.</summary>
    private IActionResult Back(Guid? sel = null)
    {
        if (Request.Headers.XRequestedWith != "XMLHttpRequest") return RedirectToAction(nameof(Index), new { sel });
        var ok = TempData["Ok"] as string;
        var error = TempData["Error"] as string;
        return Json(new { ok = error is null, message = error ?? ok, url = Url.Action(nameof(Index), new { sel }) });
    }

    /// <summary>The date pickers send dd-mm-yyyy; older forms sent yyyy-mm-dd.</summary>
    private static DateOnly? ParseDate(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return null;
        string[] formats = ["dd-MM-yyyy", "d-M-yyyy", "yyyy-MM-dd", "dd/MM/yyyy"];
        return DateOnly.TryParseExact(text.Trim(), formats, System.Globalization.CultureInfo.InvariantCulture,
            System.Globalization.DateTimeStyles.None, out var d) ? d : null;
    }

    [HttpGet("")]
    public async Task<IActionResult> Index(string show = "all", Guid? sel = null)
    {
        ViewData["Partial"] = Request.Headers["X-Partial"] == "1";
        var people = await _users.ListForTenantAsync(User.TenantId());
        var shown = people;
        var company = (await _tenants.ListAsync()).FirstOrDefault(t => t.TenantId == User.TenantId());
        ViewData["AllCount"] = people.Count;
        ViewData["InvitedCount"] = people.Count(p => p.Status == "Invited");
        ViewData["OffCount"] = people.Count(p => p.Status == "Off");
        return View(new TeamViewModel { People = shown, Company = company, Me = User.UserId(), Show = show, EmailConfigured = _sender.IsConfigured, Selected = sel });
    }

    // ------------------------------------------------------------ Free up space: the company's files, biggest first

    /// <summary>Every file of the company with its size (biggest first), the space each app takes, and the quota.</summary>
    [HttpGet("storage")]
    public async Task<IActionResult> Storage()
    {
        var t = User.TenantId();
        var docs = await HttpContext.RequestServices.GetRequiredService<IComplianceService>().AllDocumentsAsync(t);
        var company = (await _tenants.ListAsync()).FirstOrDefault(x => x.TenantId == t);
        var rows = docs.OrderByDescending(d => d.SizeBytes).Select(d =>
        {
            var a = SuiteApps.For(d.App);
            return new Dictionary<string, object?>
            {
                ["Id"] = d.DocumentId.ToString(), ["Icon"] = a.IconUrl, ["Name"] = d.Title, ["App"] = a.KindOne, ["Owner"] = d.OwnerName,
                ["Size"] = Sizes.Bytes(d.SizeBytes), ["Modified"] = UserExtensions.Ago(d.ModifiedUtc),
                ["bytes"] = d.SizeBytes, ["title"] = d.Title, ["AppName"] = a.Name, ["url"] = CurrentApp.EditorUrl(d.App, d.DocumentId)
            };
        }).ToList();
        var byApp = docs.GroupBy(d => d.App).Select(g => { var a = SuiteApps.For(g.Key); return new { name = a.Name, color = a.Color, icon = a.IconUrl, count = g.Count(), bytes = g.Sum(x => x.SizeBytes), size = Sizes.Bytes(g.Sum(x => x.SizeBytes)) }; })
            .OrderByDescending(x => x.bytes).ToList();
        long used = company?.StorageUsedBytes ?? docs.Sum(d => d.SizeBytes), quota = company?.StorageQuotaBytes ?? 0;
        return Json(new { rows, byApp, used, quota, usedText = Sizes.Bytes(used), quotaText = quota > 0 ? Sizes.Bytes(quota) : "", freeText = quota > 0 ? Sizes.Bytes(Math.Max(0, quota - used)) : "" });
    }

    /// <summary>Deletes the ticked files, whoever made them (an admin's clean-up). Legal holds and "keep" rules still win.
    /// Deleted files go out of everyone's list and stop counting towards storage, as with any delete.</summary>
    [HttpPost("storage/delete"), ValidateAntiForgeryToken]
    public async Task<IActionResult> StorageDelete(List<Guid>? documentIds)
    {
        var t = User.TenantId(); var me = User.UserId();
        var ids = (documentIds ?? new List<Guid>()).Distinct().Take(1000).ToList();
        if (ids.Count == 0) return Json(new { ok = false, message = "Tick the files you want to delete first." });
        var store = HttpContext.RequestServices.GetRequiredService<IComplianceService>();
        var desk = HttpContext.RequestServices.GetRequiredService<ComplianceDesk>();
        var all = (await store.AllDocumentsAsync(t)).ToDictionary(d => d.DocumentId);
        int done = 0, kept = 0; long freed = 0;
        foreach (var id in ids)
        {
            if (!all.TryGetValue(id, out var doc)) continue;
            var why = await desk.DeleteBlockAsync(t, id, doc);
            if (why is not null) { kept++; await store.AuditAsync(t, me, "delete-blocked", id, why); continue; }
            if (await store.AdminDeleteAsync(t, id, me))
            {
                done++; freed += doc.SizeBytes;
                await store.AuditAsync(t, me, "storage-delete", id, $"{doc.Title} · {Sizes.Bytes(doc.SizeBytes)} · made by {doc.OwnerName}");
            }
        }
        if (done == 0) return Json(new { ok = false, message = kept > 0 ? "None of these files could be deleted: your company's keep rules or a legal hold keep them." : "None of these files could be deleted. They may already be gone." });
        var msg = (done == 1 ? "1 file is deleted" : $"{done} files are deleted") + $", {Sizes.Bytes(freed)} freed.";
        if (kept > 0) msg += $" {kept} {(kept == 1 ? "is" : "are")} kept by your company's rules or a legal hold.";
        return Json(new { ok = true, message = msg, done, kept, freed });
    }

    [HttpPost("invite"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Invite(string displayName, string email, string role, string? department, string? jobTitle, string? joiningDate)
    {
        var result = await _users.InviteAsync(new InviteRequest
        {
            TenantId = User.TenantId(), InvitedBy = User.UserId(), DisplayName = displayName ?? "", Email = email ?? "",
            Role = role == AppRoles.TenantAdmin ? AppRoles.TenantAdmin : AppRoles.Member,
            Department = department, JobTitle = jobTitle, JoiningDate = ParseDate(joiningDate)
        });
        if (!result.Succeeded) { TempData["Error"] = result.Error; return Back(); }

        var sent = await _links.CreateAsync(result.Id!.Value, PasswordLinkPurpose.Invite) is string token
                   && await _emails.SendMemberInviteAsync(email!.Trim(), displayName!.Trim(), User.TenantName(), User.DisplayName(), _suite.SetPasswordUrl(Request, token));
        TempData[sent ? "Ok" : "Error"] = sent
            ? $"{displayName} is added. An email with a link to set their password is on its way to {email}."
            : $"{displayName} is added, but the email couldn't be sent: {_sender.LastErrorFor(email!.Trim()) ?? "please try Resend in a minute."}";
        return Back(result.Id);
    }

    /// <summary>Invited people get a fresh welcome link; people with a password get a reset link.</summary>
    [HttpPost("resend"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Resend(Guid userId)
    {
        var person = (await _users.ListForTenantAsync(User.TenantId())).FirstOrDefault(p => p.UserId == userId);
        if (person is null || !person.IsActive) { TempData["Error"] = "Switch them on first, then send the link."; return Back(userId); }
        var purpose = person.IsInvited ? PasswordLinkPurpose.Invite : PasswordLinkPurpose.Reset;
        if (await _links.CreateAsync(userId, purpose) is not string token)
        {
            TempData["Error"] = $"A link was sent to {person.Email} less than a minute ago. Please wait a moment.";
            return Back(userId);
        }
        var url = _suite.SetPasswordUrl(Request, token);
        var sent = person.IsInvited
            ? await _emails.SendMemberInviteAsync(person.Email, person.DisplayName, User.TenantName(), User.DisplayName(), url)
            : await _emails.SendPasswordResetAsync(person.Email, person.DisplayName, url);
        TempData[sent ? "Ok" : "Error"] = sent
            ? (person.IsInvited ? $"A new invite is on its way to {person.Email}." : $"A password reset link is on its way to {person.Email}.")
            : $"The email to {person.Email} couldn't be sent: {_sender.LastErrorFor(person.Email) ?? "check the email settings."}";
        return Back(userId);
    }

    /// <summary>Correct someone's name, department, job title or joining date.</summary>
    [HttpPost("details"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Details(Guid userId, string displayName, string? department, string? jobTitle, string? joiningDate)
    {
        var result = await _users.UpdateMemberAsync(new UpdateMemberRequest
        {
            TenantId = User.TenantId(), UserId = userId, DisplayName = displayName ?? "",
            Department = department, JobTitle = jobTitle, JoiningDate = ParseDate(joiningDate)
        });
        TempData[result.Succeeded ? "Ok" : "Error"] = result.Succeeded ? $"{displayName?.Trim()}'s details are saved." : result.Error;
        return Back(userId);
    }

    [HttpPost("active"), ValidateAntiForgeryToken]
    public async Task<IActionResult> SetActive(Guid userId, bool isActive, string? name)
    {
        if (userId == User.UserId()) { TempData["Error"] = "You can't switch yourself off."; return Back(userId); }
        await _users.SetActiveAsync(User.TenantId(), userId, isActive);
        TempData["Ok"] = isActive ? $"{name} can sign in again." : $"{name} is switched off and can't sign in. Their files stay.";
        return Back(userId);
    }

    [HttpPost("role"), ValidateAntiForgeryToken]
    public async Task<IActionResult> SetRole(Guid userId, string role, string? name)
    {
        if (userId == User.UserId()) { TempData["Error"] = "Ask another admin to change your own role."; return Back(userId); }
        await _users.SetRoleAsync(User.TenantId(), userId, role);
        TempData["Ok"] = role == AppRoles.TenantAdmin ? $"{name} is now an admin." : $"{name} is now a member.";
        return Back(userId);
    }
}
