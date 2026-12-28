using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.DhruvaPlanner.Controllers;

public sealed class MyTasksModel
{
    public string Name { get; set; } = "";
    /// <summary>Empty = signed in, all my projects. Otherwise the person's own link.</summary>
    public string Token { get; set; } = "";
    public bool Gone { get; set; }
    public BrandKit? Kit { get; set; }
    public List<(string Title, List<PhoneTask> Tasks)> Projects { get; set; } = new();
}
public sealed class PhoneLinkRequest { public Guid DocumentId { get; set; } public string Name { get; set; } = ""; public bool Renew { get; set; } }
public sealed class ReminderRequest { public Guid DocumentId { get; set; } public bool On { get; set; } public string Time { get; set; } = "09:00"; public string Zone { get; set; } = "Asia/Kolkata"; public bool Soon { get; set; } = true; public bool Now { get; set; } }

/// <summary>Dhruva Planner on a phone: my tasks, how far they are, a note and a photo from the site. People without a sign-in use their own link.</summary>
[Area("planner"), Authorize, Route("planner/phone")]
public sealed class PlannerPhoneController(IDocumentService documents, PlannerDesk desk, BrandDesk brand, IDocumentFileStore store, IOptions<SuiteOptions> suite) : Controller
{
    private const long MaxPhoto = 12L * 1024 * 1024;
    private string Base => suite.Value.BaseUrl(Request);
    private string Folder(Guid tenant, Guid doc) => store.FullPathOf($"{tenant:N}/PlannerFiles/{doc:N}");
    private async Task<BrandKit?> Kit(Guid tenant) { var k = await brand.KitAsync(tenant); return k.SavedUtc is null ? null : k; }

    // ---------------- the page ----------------
    [HttpGet("/planner/my")]
    public async Task<IActionResult> My() => View("MyTasks", new MyTasksModel { Name = User.DisplayName(), Kit = await Kit(User.TenantId()), Projects = await desk.MineAsync(User.TenantId(), User.UserId(), User.DisplayName()) });

    [AllowAnonymous, HttpGet("/tasks/{token}")]
    public async Task<IActionResult> ByLink(string token)
    {
        if (await desk.OpenAsync(token) is not { } l || await desk.PlanAsync(l.Tenant, l.Owner, l.Doc) is not { } p) return View("MyTasks", new MyTasksModel { Gone = true });
        return View("MyTasks", new MyTasksModel { Name = l.Id, Token = token, Kit = await Kit(l.Tenant), Projects = [(p.Doc.Title, PlannerDesk.TasksFor(p.Root, l.Doc, l.Id))] });
    }

    [HttpPost("/planner/my"), ValidateAntiForgeryToken, RequestSizeLimit(MaxPhoto + 200_000), RequestFormLimits(MultipartBodyLengthLimit = MaxPhoto + 200_000)]
    public Task<IActionResult> SaveMine(Guid doc, string task, int? progress, string? note, bool stuck, IFormFile? photo) => Save(User.TenantId(), User.UserId(), doc, User.DisplayName(), task, progress, note, stuck, photo);

    [AllowAnonymous, HttpPost("/tasks/{token}"), ValidateAntiForgeryToken, RequestSizeLimit(MaxPhoto + 200_000), RequestFormLimits(MultipartBodyLengthLimit = MaxPhoto + 200_000)]
    public async Task<IActionResult> SaveByLink(string token, string task, int? progress, string? note, bool stuck, IFormFile? photo)
    {
        if (await desk.OpenAsync(token) is not { } l) return Json(new { ok = false, error = "This link was replaced. Ask for the new one." });
        if (LinkGuard.TooFast(HttpContext, token, 40)) return Json(new { ok = false, error = "Too many at once. Wait a minute and try again." });
        return await Save(l.Tenant, l.Owner, l.Doc, l.Id, task, progress, note, stuck, photo);
    }

    private async Task<IActionResult> Save(Guid tenant, Guid user, Guid doc, string name, string task, int? progress, string? note, bool stuck, IFormFile? photo)
    {
        var u = new PhoneUpdate { Task = task ?? "", Progress = progress, Note = note ?? "", Stuck = stuck };
        if (photo is { Length: > 0 })
        {
            if (photo.Length > MaxPhoto) return Json(new { ok = false, error = "The photo is bigger than 12 MB." });
            var head = new byte[12]; await using (var s = photo.OpenReadStream()) await s.ReadAtLeastAsync(head, 12, false);
            var kind = KindOf(head); if (kind is null) return Json(new { ok = false, error = "Pick a photo (JPG, PNG or WebP)." });
            var plan = await desk.PlanAsync(tenant, user, doc);
            if (plan is null || !PlannerDesk.TasksFor(plan.Value.Root, doc, name).Any(t => t.Id == u.Task)) return Json(new { ok = false, error = "This task isn't yours any more. Load the page again." });
            var id = Guid.NewGuid().ToString("N"); Directory.CreateDirectory(Folder(tenant, doc));
            await using (var fs = System.IO.File.Create(Path.Combine(Folder(tenant, doc), id))) await photo.CopyToAsync(fs);
            u.File = new PlannerFileDto { Id = id, Name = $"Site photo {DateTime.UtcNow.AddHours(5.5):d MMM yyyy HH.mm}.{kind}", Size = photo.Length, By = name, At = DateTime.UtcNow };
        }
        var why = await desk.UpdateAsync(tenant, user, doc, name, u, Base);
        return Json(new { ok = why is null, error = why, photo = u.File?.Id });
    }
    private static string? KindOf(byte[] h) => h[0] == 0xFF && h[1] == 0xD8 ? "jpg" : h[0] == 0x89 && h[1] == 0x50 ? "png" : h[0] == 'R' && h[8] == 'W' && h[9] == 'E' ? "webp" : null;

    // ---------------- photos ----------------
    [HttpGet("photo/{doc:guid}/{id}")]
    public async Task<IActionResult> Photo(Guid doc, string id) => await documents.GetAsync(User.TenantId(), User.UserId(), doc) is { App: SuiteApp.Planner } ? await Picture(User.TenantId(), doc, id) : NotFound();
    [AllowAnonymous, HttpGet("/tasks/{token}/photo/{id}")]
    public async Task<IActionResult> LinkPhoto(string token, string id)
    {
        if (await desk.OpenAsync(token) is not { } l || await desk.PlanAsync(l.Tenant, l.Owner, l.Doc) is not { } p || !PlannerDesk.TasksFor(p.Root, l.Doc, l.Id).Any(t => t.Files.Any(f => f.Id == id))) return NotFound();
        return await Picture(l.Tenant, l.Doc, id);
    }
    private async Task<IActionResult> Picture(Guid tenant, Guid doc, string id)
    {
        if (!Regex.IsMatch(id, "^[0-9a-f]{32}$")) return NotFound();
        var path = Path.Combine(Folder(tenant, doc), id); if (!System.IO.File.Exists(path)) return NotFound();
        var head = new byte[12]; await using (var s = System.IO.File.OpenRead(path)) await s.ReadAtLeastAsync(head, 12, false);
        if (KindOf(head) is not { } k) return NotFound();
        Response.Headers.CacheControl = "private, max-age=86400"; Response.Headers.XContentTypeOptions = "nosniff";
        return PhysicalFile(path, k == "jpg" ? "image/jpeg" : "image/" + k);
    }

    // ---------------- for the editor ----------------
    private async Task<DocumentDto?> Mine(Guid id) => await documents.GetAsync(User.TenantId(), User.UserId(), id) is { App: SuiteApp.Planner } d ? d : null;

    /// <summary>What came in from phones after number <paramref name="after"/>.</summary>
    [HttpGet("updates/{doc:guid}")]
    public async Task<IActionResult> Updates(Guid doc, int after) => await Mine(doc) is null ? NotFound() : Json((await desk.BookAsync(User.TenantId(), doc)).Updates.Where(u => u.Seq > after).OrderBy(u => u.Seq));

    [HttpPost("link"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Link([FromBody] PhoneLinkRequest r)
    {
        var name = (r.Name ?? "").Trim(); if (await Mine(r.DocumentId) is not { } d || name.Length is 0 or > 80) return Json(new { ok = false, error = "Pick a person." });
        return Json(new { ok = true, url = $"{Base}/tasks/{await desk.LinkAsync(User.TenantId(), d.OwnerId, d.DocumentId, name, r.Renew)}", mine = $"{Base}/planner/my" });
    }

    [HttpGet("reminder/{doc:guid}")]
    public async Task<IActionResult> Reminder(Guid doc, bool soon = true, string zone = "Asia/Kolkata")
    {
        if (await Mine(doc) is null) return NotFound();
        var r = await desk.ReminderAsync(User.TenantId(), doc); var n = await desk.NudgesAsync(User.TenantId(), User.UserId(), doc, r?.Soon ?? soon, Base, r?.Zone ?? zone);
        return Json(new { on = r is not null, time = r?.Time ?? "09:00", soon = r?.Soon ?? true, last = r?.Last ?? "", lastUtc = r?.LastUtc, whatsapp = desk.WhatsApp.Options.Ready, title = n?.Title, people = n?.List });
    }

    [HttpPost("reminder"), ValidateAntiForgeryToken]
    public async Task<IActionResult> SetReminder([FromBody] ReminderRequest q)
    {
        if (await Mine(q.DocumentId) is null) return Json(new { ok = false, error = "Save the project first." });
        if (!TimeOnly.TryParseExact(q.Time, "HH:mm", out _)) return Json(new { ok = false, error = "Pick a time." });
        var r = new LateReminder { Tenant = User.TenantId(), Owner = User.UserId(), Doc = q.DocumentId, Time = q.Time, Zone = TimeZoneInfo.TryFindSystemTimeZoneById(q.Zone, out _) ? q.Zone : "Asia/Kolkata", Soon = q.Soon, BaseUrl = Base };
        if (q.Now) return Json(new { ok = true, said = await desk.SendAsync(r) });
        var old = await desk.ReminderAsync(User.TenantId(), q.DocumentId); if (old is not null) { r.Last = old.Last; r.LastUtc = old.LastUtc; }
        await desk.SetAsync(User.TenantId(), q.DocumentId, q.On ? r : null); return Json(new { ok = true });
    }
}
