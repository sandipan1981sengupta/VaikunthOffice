using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.VishwaroopaSlides.Controllers;

public sealed class PollSaveRequest { public Guid DocumentId { get; set; } public SlidePoll Poll { get; set; } = new(); }
public sealed class SlidesIdRequest { public Guid DocumentId { get; set; } public string Id { get; set; } = ""; public bool Open { get; set; } }
public sealed class VoteRequest { public string Voter { get; set; } = ""; public List<int> Picks { get; set; } = new(); }
public sealed class SlideLinkRequest { public Guid DocumentId { get; set; } public SlideLink Link { get; set; } = new(); }
public sealed class SeenRequest { public string Visit { get; set; } = ""; public int Slide { get; set; } public int Seconds { get; set; } public string Name { get; set; } = ""; }

/// <summary>Vishwaroopa Slides: live polls, the phone remote, and links that tell which slides a client opened.</summary>
[Area("slides"), Authorize, Route("slides/suite")]
public sealed class SlidesSuiteController(IDocumentService documents, SlidesDesk desk, BrandDesk brand, ApprovalDesk notices, IUserService users, IOptions<SuiteOptions> suite) : Controller
{
    private string Base => suite.Value.BaseUrl(Request);
    private async Task<bool> MayOpen(Guid doc) => await documents.GetAsync(User.TenantId(), User.UserId(), doc) is { App: SuiteApp.Slides };
    private async Task Look(Guid tenant) { var k = await brand.KitAsync(tenant); ViewData["Kit"] = k.SavedUtc is null ? null : k; }

    // ---- polls ----
    [HttpPost("polls/save"), ValidateAntiForgeryToken]
    public async Task<IActionResult> SavePoll([FromBody] PollSaveRequest r)
    {
        if (!await MayOpen(r.DocumentId)) return Json(new { ok = false, error = "Save the presentation first." });
        var (why, p) = await desk.SavePollAsync(User.TenantId(), User.UserId(), r.DocumentId, r.Poll);
        return Json(new { ok = why is null, error = why, id = p?.Id, question = p?.Question, options = p?.Options, url = p is null ? null : $"{Base}/poll/{p.Token}" });
    }
    [HttpGet("polls/{doc:guid}")]
    public async Task<IActionResult> Polls(Guid doc, string? id)
    {
        if (!await MayOpen(doc)) return NotFound();
        var list = new List<object>();
        foreach (var p in (await desk.PollsAsync(User.TenantId(), doc)).Where(p => id is null || p.Id == id)) { var (n, v) = await desk.CountAsync(User.TenantId(), doc, p); list.Add(new { id = p.Id, question = p.Question, options = p.Options, open = p.Open, many = p.Many, people = n, votes = v, url = $"{Base}/poll/{p.Token}" }); }
        return Json(list);
    }
    [HttpPost("polls/open"), ValidateAntiForgeryToken]
    public async Task<IActionResult> OpenPoll([FromBody] SlidesIdRequest r) => Json(new { ok = await MayOpen(r.DocumentId) && await desk.PollOpenAsync(User.TenantId(), r.DocumentId, r.Id, r.Open) });
    [HttpPost("polls/clear"), ValidateAntiForgeryToken]
    public async Task<IActionResult> ClearPoll([FromBody] SlidesIdRequest r) => Json(new { ok = await MayOpen(r.DocumentId) && await desk.ClearVotesAsync(User.TenantId(), r.DocumentId, r.Id) });

    [AllowAnonymous, HttpGet("/poll/{token}")]
    public async Task<IActionResult> Poll(string token)
    {
        if (await desk.OpenPollAsync(token) is not { } p) return View("Poll", null);
        await Look(p.Link.Tenant); return View("Poll", p.Poll);
    }
    [AllowAnonymous, HttpPost("/poll/{token}"), ValidateAntiForgeryToken, RequestSizeLimit(20_000)]
    public async Task<IActionResult> Vote(string token, [FromBody] VoteRequest r)
    {
        if (await desk.OpenPollAsync(token) is not { } p) return Json(new { ok = false, error = "This poll isn't there any more." });
        if (LinkGuard.TooFast(HttpContext, token, 600)) return Json(new { ok = false, error = "Too many votes at once. Try again in a minute." });
        var why = await desk.VoteAsync(p.Link, p.Poll, r.Voter, r.Picks);
        var (n, v) = await desk.CountAsync(p.Link.Tenant, p.Link.Doc, p.Poll);
        return Json(new { ok = why is null, error = why, people = n, votes = v });
    }

    // ---- the phone remote ----
    [HttpGet("remote")]
    public IActionResult RemoteBase() => Json(new { url = Base + "/remote/" });
    [AllowAnonymous, HttpGet("/remote/{token}")]
    public IActionResult Remote(string token) { ViewData["Token"] = token; ViewData["There"] = RemoteHub.Exists(token); return View("Remote"); }

    // ---- links that tell who looked ----
    [HttpGet("links/{doc:guid}")]
    public async Task<IActionResult> Links(Guid doc) => await MayOpen(doc)
        ? Json((await desk.LinksAsync(User.TenantId(), doc)).OrderByDescending(l => l.MadeUtc).Select(l => new
        {
            id = l.Id, who = l.For, url = $"{Base}/view/{l.Token}", open = SlidesDesk.IsOpen(l), on = l.Open, until = l.Until, slides = l.Slides, titles = l.Titles, made = l.MadeUtc, by = l.OwnerName,
            visits = l.Visits.OrderByDescending(v => v.AtUtc).Select(v => new { at = v.AtUtc, last = v.LastUtc, name = v.Name, device = v.Device, seconds = v.Seconds })
        })) : NotFound();
    [HttpPost("links/save"), ValidateAntiForgeryToken]
    public async Task<IActionResult> SaveLink([FromBody] SlideLinkRequest r)
    {
        if (await documents.GetAsync(User.TenantId(), User.UserId(), r.DocumentId) is not { App: SuiteApp.Slides } d) return Json(new { ok = false, error = "Save the presentation first." });
        r.Link.Owner = User.UserId(); r.Link.OwnerName = User.DisplayName(); r.Link.Title = d.Title;
        var (why, l) = await desk.SaveLinkAsync(User.TenantId(), r.DocumentId, r.Link);
        return Json(new { ok = why is null, error = why, id = l?.Id, url = l is null ? null : $"{Base}/view/{l.Token}" });
    }
    [HttpPost("links/picture"), ValidateAntiForgeryToken, RequestSizeLimit(12_000_000)]
    public async Task<IActionResult> Picture(Guid doc, string id, int n, IFormFile file)
    {
        if (!await MayOpen(doc) || file is null) return Json(new { ok = false });
        await using var s = file.OpenReadStream();
        return Json(new { ok = await desk.PictureAsync(User.TenantId(), doc, id ?? "", n, s) });
    }
    [HttpPost("links/open"), ValidateAntiForgeryToken]
    public async Task<IActionResult> OpenLink([FromBody] SlidesIdRequest r) => Json(new { ok = await MayOpen(r.DocumentId) && await desk.LinkOpenAsync(User.TenantId(), r.DocumentId, r.Id, r.Open) });
    [HttpPost("links/delete"), ValidateAntiForgeryToken]
    public async Task<IActionResult> DeleteLink([FromBody] SlidesIdRequest r) => Json(new { ok = await MayOpen(r.DocumentId) && await desk.DeleteLinkAsync(User.TenantId(), r.DocumentId, r.Id) });

    [AllowAnonymous, HttpGet("/view/{token}")]
    public async Task<IActionResult> See(string token)
    {
        if (await desk.OpenSlidesAsync(token) is not { } s) return View("See", null);
        await Look(s.Link.Tenant); ViewData["Token"] = token;
        return View("See", s.Slides);
    }
    [AllowAnonymous, HttpGet("/view/{token}/{n:int}.jpg")]
    public async Task<IActionResult> SlidePicture(string token, int n)
    {
        if (await desk.OpenSlidesAsync(token) is not { } s || !SlidesDesk.IsOpen(s.Slides) || desk.PictureFile(s.Link, s.Slides, n) is not { } path) return NotFound();
        Response.Headers.CacheControl = "private, max-age=3600"; return PhysicalFile(path, "image/jpeg");
    }
    [AllowAnonymous, HttpPost("/view/{token}/seen"), ValidateAntiForgeryToken, RequestSizeLimit(4_000)]
    public async Task<IActionResult> Seen(string token, [FromBody] SeenRequest r)
    {
        if (await desk.OpenSlidesAsync(token) is not { } s || !SlidesDesk.IsOpen(s.Slides) || LinkGuard.TooFast(HttpContext, token, 240)) return Json(new { ok = false });
        // the company's own people looking at their own link are not visits
        if (User.Identity?.IsAuthenticated == true && !User.IsSuperAdmin() && User.TenantId() == s.Link.Tenant) return Json(new { ok = true, own = true });
        if (!System.Text.RegularExpressions.Regex.IsMatch(r.Visit ?? "", "^[A-Za-z0-9]{10,40}$")) return Json(new { ok = false });
        var a = Request.Headers.UserAgent.ToString();
        var device = (a.Contains("iPad") || a.Contains("Tablet") ? "Tablet" : a.Contains("Mobi") ? "Phone" : "Computer") + (a.Contains("Android") ? ", Android" : a.Contains("iPhone") || a.Contains("iPad") ? ", iOS" : a.Contains("Windows") ? ", Windows" : a.Contains("Mac") ? ", Mac" : "");
        var first = await desk.SeenAsync(s.Link, r.Visit!, r.Slide, r.Seconds, r.Name ?? "", device);
        if (first && s.Slides.Tell && (await users.ListForTenantAsync(s.Link.Tenant)).FirstOrDefault(p => p.UserId == s.Slides.Owner && p.IsActive) is { } owner)
            await notices.NoticeAsync(s.Link.Tenant, owner.UserId, owner, $"{s.Slides.For} opened “{s.Slides.Title}”",
                $"<p>The link you made for <b>{System.Net.WebUtility.HtmlEncode(s.Slides.For)}</b> was just opened on a {System.Net.WebUtility.HtmlEncode(device.ToLowerInvariant().Split(',')[0])}. Open the presentation and choose <b>Slide Show, Who viewed it</b> to see which slides they read.</p>", Base, CurrentApp.EditorUrl(SuiteApp.Slides, s.Link.Doc), "Open the presentation");
        return Json(new { ok = true });
    }
}
