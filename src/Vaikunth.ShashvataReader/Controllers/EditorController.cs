using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Controllers;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.ShashvataReader.Controllers;

/// <summary>
/// Shashwat Reader: open a PDF into Vaikunth Desk, read it, keep notes and bookmarks. Open/New/Save live in
/// EditorControllerBase. The PDF is drawn in the browser (pdf.js). A small PDF is kept inside the Reader file (base64);
/// a large one is its own file beside it (large-file mode, see PdfFileController), and the Reader file only names its version.
/// </summary>
[Area("reader")]
public sealed class EditorController : EditorControllerBase
{
    private readonly IDocumentFileStore _files;

    public EditorController(IDocumentService documents, CurrentApp current, IDocumentFileStore files) : base(documents, current) { _files = files; }

    /// <summary>A new Reader file has no PDF yet: the page asks the person to pick or drop one.</summary>
    protected override string BlankContent() => JsonSerializer.Serialize(new ReaderContent(), JsonSerializerOptions.Web);

    private static ReaderContent? Read(string? content)
    {
        if (string.IsNullOrEmpty(content)) return null;
        try { return JsonSerializer.Deserialize<ReaderContent>(content, JsonSerializerOptions.Web); }
        catch (JsonException) { return null; }
    }

    /// <summary>Download from the home page: the original PDF, as it was opened.</summary>
    protected override Task<ExportedFile?> ExportAsync(string content, string title, CancellationToken ct)
    {
        var reader = JsonSerializer.Deserialize<ReaderContent>(content, JsonSerializerOptions.Web);
        if (string.IsNullOrEmpty(reader?.Pdf)) return Task.FromResult<ExportedFile?>(null);
        var b64 = reader.Pdf;
        var comma = b64.IndexOf(',');
        if (b64.StartsWith("data:", StringComparison.OrdinalIgnoreCase) && comma > 0) b64 = b64[(comma + 1)..];
        return Task.FromResult<ExportedFile?>(new ExportedFile(Convert.FromBase64String(b64), "application/pdf", ".pdf"));
    }

    /// <summary>A large PDF goes straight from its file on disk (never read into memory).</summary>
    [HttpGet]
    public override async Task<IActionResult> Download(Guid id, CancellationToken ct)
    {
        var doc = await Documents.GetAsync(User.TenantId(), User.UserId(), id);
        if (doc is not null && Read(doc.Content) is { File: { } v } && PdfFileController.ValidVersion(v))
            return Redirect($"/reader/pdf/file?id={id}&v={v}&dl=true&name={Uri.EscapeDataString(doc.Title ?? "")}");
        return await base.Download(id, ct);
    }

    /// <summary>A Reader file in large-file mode must name a PDF that is there, and that PDF counts towards the storage quota.</summary>
    [HttpPost, ValidateAntiForgeryToken]
    public override async Task<IActionResult> Save([FromBody] DocumentSave save)
    {
        if (save is not null && Read(save.Content) is { File: { } v })
        {
            if (save.DocumentId is not Guid id || !PdfFileController.ValidVersion(v))
                return Json(new { ok = false, error = "This PDF's file couldn't be found. Open the PDF again." });
            var path = _files.FullPathOf(PdfFileController.RelPath(User.TenantId(), id, v));
            if (!System.IO.File.Exists(path)) return Json(new { ok = false, error = "This PDF's file couldn't be found. Open the PDF again." });
            save.ExtraBytes = new FileInfo(path).Length;
        }
        return await base.Save(save!);
    }
}
