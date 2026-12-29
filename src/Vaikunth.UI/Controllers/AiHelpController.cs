using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.UI.Controllers;

/// <summary>AI help (/ai): the company admin's one switch for everything that uses Claude, and what was used this year.</summary>
[Authorize(Roles = AppRoles.TenantAdmin)]
public sealed class AiHelpController(IClaudeHelp claude, IComplianceService compliance) : Controller
{
    [HttpGet("ai")]
    public async Task<IActionResult> Index()
    {
        if (User.IsSuperAdmin()) return Redirect("/admin");
        // X-Partial: the side rail opens the page in place (js/ajax-panel.js) and asks for its content only
        ViewData["Partial"] = Request.Headers["X-Partial"] == "1";
        return View("~/Views/Suite/AiHelp.cshtml", await claude.StateAsync(User.TenantId()));
    }

    public sealed class Switch { public bool On { get; set; } }

    [HttpPost("ai"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Save([FromBody] Switch s)
    {
        if (User.IsSuperAdmin()) return Json(new { ok = false, error = "Only a company's own admin can change this." });
        if (s.On && !claude.HasKey) return Json(new { ok = false, error = "AI help isn't set up on this server yet." });
        await claude.SwitchAsync(User.TenantId(), s.On, User.DisplayName());
        await compliance.AuditAsync(User.TenantId(), User.UserId(), "ai-switch", null, s.On ? "Switched AI help on" : "Switched AI help off");
        return Json(new { ok = true });
    }
}
