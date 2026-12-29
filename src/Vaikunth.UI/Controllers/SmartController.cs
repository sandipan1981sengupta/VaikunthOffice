using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.UI.Controllers;

/// <summary>One of a person's own small lists for the Smart tools, as the browser wrote it. Rev grows with every save.</summary>
public sealed class SmartBook { public int Rev { get; set; } public string Json { get; set; } = ""; }

/// <summary>
/// Smart tools (/smart): Number Guard, Payment Chaser, Tender Desk, Bill Doctor and Speak. The work is done in the browser, so the bills,
/// tenders and voices people put in are not sent to this server. Only what a person chooses to keep is stored here: one small file per
/// person and list, beside the company's documents. Nobody else sees it.
/// </summary>
[Authorize]
public sealed class SmartController(SuiteData data) : Controller
{
    private static readonly string[] Lists = ["dues", "bills", "papers", "jobs"];
    private static string PathOf(Guid tenant, Guid user, string list) => SuiteData.ClientPath(tenant, $"smart/{user:N}-{list}.json");

    [HttpGet("smart")]
    public async Task<IActionResult> Index()
    {
        if (User.IsSuperAdmin()) return Redirect("/admin");
        ViewData["Partial"] = Request.Headers["X-Partial"] == "1";
        return View("~/Views/Suite/Smart.cshtml", await data.ReadAsync<BrandKit>(SuiteData.ClientPath(User.TenantId(), "brand.json")));
    }

    [HttpGet("smart/data/{list}")]
    public async Task<IActionResult> Read(string list)
    {
        if (User.IsSuperAdmin() || !Lists.Contains(list)) return NotFound();
        var b = await data.ReadAsync<SmartBook>(PathOf(User.TenantId(), User.UserId(), list));
        Response.Headers.CacheControl = "no-store";
        return Json(new { rev = b.Rev, json = b.Json });
    }

    public sealed class SaveBody { public int Rev { get; set; } public string Json { get; set; } = ""; }

    [HttpPost("smart/data/{list}"), ValidateAntiForgeryToken, RequestSizeLimit(12_000_000)]
    public async Task<IActionResult> Save(string list, [FromBody] SaveBody body)
    {
        if (User.IsSuperAdmin() || !Lists.Contains(list)) return NotFound();
        if (body.Json.Length > 4_000_000) return Json(new { ok = false, error = "This list is too long to keep. Delete old entries first." });
        try { using var _ = JsonDocument.Parse(body.Json); } catch (JsonException) { return Json(new { ok = false, error = "This list couldn't be read." }); }
        return Json(await data.ChangeAsync<SmartBook, object>(PathOf(User.TenantId(), User.UserId(), list), b =>
        {
            // the same list open in two tabs: the older one never writes over the newer one
            if (b.Rev != body.Rev) return new { ok = false, stale = true, error = "This list was changed in another tab. It has been loaded again, so please repeat your last step." };
            b.Rev++; b.Json = body.Json;
            return new { ok = true, rev = b.Rev };
        }));
    }
}
