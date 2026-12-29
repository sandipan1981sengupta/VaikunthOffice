using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Vaikunth.AnantaCanvas.Export;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Controllers;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.AnantaCanvas.Controllers;

/// <summary>Ananta Canvas: open, create and save diagrams. Open/New/Save live in EditorControllerBase.</summary>
[Area("canvas")]
public sealed class EditorController(IDocumentService documents, CurrentApp current, IUserService users) : EditorControllerBase(documents, current)
{
    private const string Vsdx = "application/vnd.ms-visio.drawing.main+xml", Docx = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

    public override async Task<IActionResult> Index(Guid? id)
    {
        // the names for "Owner", and the last diagrams for the start screen
        var people = new List<(string Name, string Email)>(); var recent = new List<DocumentSummaryDto>();
        try { people = (await users.ListForTenantAsync(User.TenantId())).Where(p => p.IsActive).OrderBy(p => p.DisplayName).Select(p => (p.DisplayName, p.Email)).ToList(); } catch (Exception) { }
        try { recent = await Documents.RecentAsync(User.TenantId(), User.UserId(), SuiteApp.Canvas, 9); } catch (Exception) { }
        ViewData["People"] = people; ViewData["Recent"] = recent;
        return await base.Index(id);
    }

    /// <summary>Saves, and answers the time of the saved version, so work done without internet can be compared later.</summary>
    [HttpPost, ValidateAntiForgeryToken]
    public override async Task<IActionResult> Save([FromBody] DocumentSave save)
    {
        save.App = SuiteApp.Canvas;
        var r = await Documents.SaveAsync(User.TenantId(), User.UserId(), save);
        if (!r.Succeeded) return Json(new { ok = false, error = r.Error });
        DateTime? at = null;
        try { if (r.Id is Guid id) at = (await Documents.GetAsync(User.TenantId(), User.UserId(), id))?.ModifiedUtc; } catch (Exception) { }
        return Json(new { ok = true, id = r.Id, savedAt = DateTime.Now.ToString("HH:mm"), at });
    }

    /// <summary>The service worker of the offline mode. It lives under /canvas/, so it only ever answers for this app.</summary>
    [HttpGet("/canvas/offline.js"), Microsoft.AspNetCore.Authorization.AllowAnonymous]
    public IActionResult Offline()
    {
        Response.Headers.CacheControl = "no-cache";
        Response.Headers["Service-Worker-Allowed"] = "/canvas/";
        return Content(OfflineWorker.Script, "text/javascript");
    }

    protected override string BlankContent() => """{"v":1,"kind":"","theme":"lotus","pages":[],"fields":[],"img":{},"set":{}}""";

    /// <summary>The browser draws the shapes, so it sends them ready drawn ("flat"). A saved file that isn't flat goes back
    /// to the editor, which opens and downloads it (null).</summary>
    protected override Task<ExportedFile?> ExportAsync(string content, string title, CancellationToken ct)
    {
        if (!content.Contains("\"flat\":1", StringComparison.Ordinal)) return Task.FromResult<ExportedFile?>(null);
        var doc = JsonSerializer.Deserialize<FlatDoc>(content, JsonSerializerOptions.Web) ?? new FlatDoc();
        return Task.FromResult<ExportedFile?>(doc.Fmt == "docx"
            ? new ExportedFile(DocxWriter.Build(doc, title), Docx, ".docx")
            : new ExportedFile(VsdxWriter.Build(doc, title), Vsdx, ".vsdx"));
    }
}
