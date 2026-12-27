using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Net.Http.Headers;
using PdfSharp.Drawing;
using PdfSharp.Pdf;
using PdfSharp.Pdf.IO;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.ShashvataReader.Controllers;

/// <summary>
/// Large-file mode of Shashwat Reader: a big PDF (above Storage:PdfInlineMb, up to Storage:MaxPdfMb, 2 GB by default) is kept as
/// its own file next to the Reader file, never as text inside it, and never in the database.
/// - The browser sends it in pieces (begin, chunk, attach), so no request is bigger than 16 MB and nothing turns it into text.
/// - pdf.js reads it with HTTP range requests (GET file): only the pages on screen are fetched, so a 1 GB PDF opens at once.
/// - Changing pages (turn, delete, reorder, add blank pages, merge, split out), redacting and making smaller are done here with
///   PDFsharp, because a browser can't hold a 1 GB PDF in memory. A redacted or squeezed page is sent as a picture (pic).
/// Every result first goes to a temporary upload; attach makes it the file's PDF (a new version) and removes older versions.
/// </summary>
[Area("reader"), Authorize, Route("reader/pdf")]
public sealed class PdfFileController(IConfiguration config, IDocumentService documents, IDocumentFileStore files,
    IComplianceService compliance, ILogger<PdfFileController> log) : Controller
{
    private const int MaxChunk = 16 * 1024 * 1024;
    private static readonly ConcurrentDictionary<string, Upload> Uploads = new();
    private static readonly ConcurrentDictionary<(Guid user, Guid doc), (DateTime until, Guid tenant)> Allowed = new();
    // PDFsharp keeps a whole PDF in memory while it works on it: one big job at a time keeps the server safe
    private static readonly SemaphoreSlim Jobs = new(1, 1);

    private sealed class Upload
    {
        public Guid User; public Guid Tenant; public long Size; public long Received; public bool Done; public DateTime Made = DateTime.UtcNow;
        public bool Pics;
    }

    public override void OnActionExecuting(Microsoft.AspNetCore.Mvc.Filters.ActionExecutingContext context)
    {
        if (User.IsSuperAdmin() || !User.Apps().Has(SuiteApp.Reader)) context.Result = StatusCode(403, "Shashwat Reader isn't on your plan.");
        base.OnActionExecuting(context);
    }

    private int MaxPdfMb => int.TryParse(config["Storage:MaxPdfMb"], out var m) && m > 0 ? m : 2048;
    private long MaxPdfBytes => MaxPdfMb * 1024L * 1024L;
    private static JsonResult Fail(string message) => new(new { ok = false, error = message });

    // ------------------------------------------------------------ where things live

    /// <summary>{client}/Reader/{file id}.{version}.pdf, relative to the storage folder.</summary>
    public static string RelPath(Guid tenant, Guid doc, string v) => $"{tenant:N}/Reader/{doc:N}.{v}.pdf";
    public static bool ValidVersion(string? v) => !string.IsNullOrEmpty(v) && v.Length <= 32 && v.All(char.IsAsciiLetterOrDigit);
    private string TempDir() { var d = files.FullPathOf("_imports/pdf"); Directory.CreateDirectory(d); return d; }
    private string TempFile(string t) => Path.Combine(TempDir(), t + ".pdf");
    private string PicDir(string t) => Path.Combine(TempDir(), t + ".pics");
    private static bool ValidToken(string? t) => t is { Length: 32 } && t.All(Uri.IsHexDigit);

    private Upload? Mine(string? t, bool done = true)
    {
        if (!ValidToken(t) || !Uploads.TryGetValue(t!, out var u)) return null;
        if (u.User != User.UserId() || u.Tenant != User.TenantId()) return null;
        if (done && !u.Done) return null;
        return u;
    }

    /// <summary>The Reader file, when this person may open it. Remembered for a minute, so scrolling doesn't ask the database for every piece.</summary>
    private async Task<bool> CanOpen(Guid id)
    {
        var user = User.UserId(); var tenant = User.TenantId();
        if (Allowed.TryGetValue((user, id), out var a) && a.until > DateTime.UtcNow && a.tenant == tenant) return true;
        var doc = await documents.GetAsync(tenant, user, id);
        if (doc is null || doc.App != SuiteApp.Reader) return false;
        Allowed[(user, id)] = (DateTime.UtcNow.AddMinutes(1), tenant);
        return true;
    }

    private async Task<ReaderContent?> ContentOf(Guid id)
    {
        var doc = await documents.GetAsync(User.TenantId(), User.UserId(), id);
        if (doc is null || doc.App != SuiteApp.Reader) return null;
        try { return JsonSerializer.Deserialize<ReaderContent>(doc.Content, JsonSerializerOptions.Web) ?? new ReaderContent(); }
        catch (JsonException) { return new ReaderContent(); }
    }

    /// <summary>Old uploads (a closed tab, a stopped upload) are removed after a day.</summary>
    private void Sweep()
    {
        foreach (var (k, u) in Uploads)
            if (u.Made < DateTime.UtcNow.AddDays(-1) && Uploads.TryRemove(k, out _)) Remove(k);
        try
        {
            foreach (var f in Directory.EnumerateFileSystemEntries(TempDir()))
                if (System.IO.File.GetLastWriteTimeUtc(f) < DateTime.UtcNow.AddDays(-1) && !Uploads.ContainsKey(Path.GetFileName(f).Split('.')[0]))
                { if (Directory.Exists(f)) Directory.Delete(f, true); else System.IO.File.Delete(f); }
        }
        catch (IOException) { }
    }

    private void Remove(string t)
    {
        try { System.IO.File.Delete(TempFile(t)); } catch (IOException) { }
        try { if (Directory.Exists(PicDir(t))) Directory.Delete(PicDir(t), true); } catch (IOException) { }
    }

    private string NewUpload(bool pics, long size, bool done)
    {
        var t = Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant();
        Uploads[t] = new Upload { User = User.UserId(), Tenant = User.TenantId(), Size = size, Received = done ? size : 0, Done = done, Pics = pics };
        if (pics) Directory.CreateDirectory(PicDir(t));
        return t;
    }

    // ------------------------------------------------------------ reading: page by page (HTTP ranges)

    /// <summary>The PDF of a Reader file in large-file mode. pdf.js asks for the pieces it needs (Range: bytes=…).</summary>
    [HttpGet("file")]
    public async Task<IActionResult> Get(Guid id, string v, bool dl = false, string? name = null)
    {
        if (!ValidVersion(v) || !await CanOpen(id)) return NotFound();
        var path = files.FullPathOf(RelPath(User.TenantId(), id, v));
        if (!System.IO.File.Exists(path)) return NotFound();
        if (dl)
        {
            var (label, _) = await HttpContext.RequestServices.GetRequiredService<ComplianceDesk>().LabelOfAsync(User.TenantId(), id);
            if (label is { BlockDownload: true }) return StatusCode(403, $"This file is labelled {label.Name}, so it can't be downloaded.");
            await compliance.AuditAsync(User.TenantId(), User.UserId(), "download", id, "");
            return PhysicalFile(path, "application/pdf", SafeName(name) + ".pdf", enableRangeProcessing: true);
        }
        // a version never changes, so the browser may keep the pieces it has
        Response.Headers.CacheControl = "private, max-age=86400";
        return PhysicalFile(path, "application/pdf", enableRangeProcessing: true);
    }

    /// <summary>A result that isn't kept (Download with marks of a very large PDF).</summary>
    [HttpGet("temp")]
    public IActionResult Temp(string t, string? name = null)
    {
        if (Mine(t) is null || !System.IO.File.Exists(TempFile(t))) return NotFound();
        return PhysicalFile(TempFile(t), "application/pdf", SafeName(name) + ".pdf", enableRangeProcessing: true);
    }

    private static string SafeName(string? title)
    {
        var n = string.Concat((string.IsNullOrWhiteSpace(title) ? "Document" : title.Trim()).Select(c => Path.GetInvalidFileNameChars().Contains(c) || "\"<>|:*?\\/".Contains(c) ? ' ' : c)).Trim();
        if (n.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase)) n = n[..^4];
        if (n.Length > 120) n = n[..120];
        return n.Length == 0 ? "Document" : n;
    }

    // ------------------------------------------------------------ sending a PDF in pieces

    /// <summary>Starts an upload of a PDF of <paramref name="size"/> bytes (or, with pics, a set of page pictures). Answers {ok, t}.</summary>
    [HttpPost("begin"), ValidateAntiForgeryToken]
    public IActionResult Begin(long size, bool pics = false)
    {
        Sweep();
        if (!pics && (size <= 0 || size > MaxPdfBytes))
            return Fail($"This PDF is {Sizes.Bytes(size)}. The most Shashwat Reader takes is {MaxPdfMb:N0} MB.");
        if (Uploads.Count(u => u.Value.User == User.UserId()) > 20) return Fail("Too many uploads at once. Wait for the others to finish.");
        var t = NewUpload(pics, size, done: false);
        if (!pics) System.IO.File.Create(TempFile(t)).Dispose();
        return Json(new { ok = true, t, chunk = MaxChunk });
    }

    /// <summary>One piece (the request body), written at <paramref name="offset"/>. Pieces come in order.</summary>
    [HttpPost("chunk"), ValidateAntiForgeryToken, DisableRequestSizeLimit]
    public async Task<IActionResult> Chunk(string t, long offset, CancellationToken ct)
    {
        var u = Mine(t, done: false);
        if (u is null || u.Pics || u.Done) return Fail("This upload has stopped. Open the PDF again.");
        if (HttpContext.Features.Get<IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } f) f.MaxRequestBodySize = MaxChunk;
        if (offset != u.Received) return Json(new { ok = false, error = "A piece arrived out of order.", received = u.Received });
        long got;
        try
        {
            await using var fs = new FileStream(TempFile(t), FileMode.Open, FileAccess.Write, FileShare.None, 1 << 16, useAsync: true);
            fs.Seek(offset, SeekOrigin.Begin);
            await Request.Body.CopyToAsync(fs, 1 << 16, ct);
            got = fs.Position - offset;
            fs.SetLength(fs.Position);
        }
        catch (Exception ex) when (ex is IOException or BadHttpRequestException or OperationCanceledException)
        {
            return Json(new { ok = false, error = "A piece didn't arrive. Trying again…", received = u.Received, retry = true });
        }
        if (u.Received + got > u.Size) { Uploads.TryRemove(t, out _); Remove(t); return Fail("More arrived than the PDF's size."); }
        u.Received += got;
        if (u.Received == u.Size)
        {
            if (!LooksLikePdf(TempFile(t))) { Uploads.TryRemove(t, out _); Remove(t); return Fail("That file isn't a PDF."); }
            u.Done = true;
        }
        return Json(new { ok = true, received = u.Received, done = u.Done });
    }

    private static bool LooksLikePdf(string path)
    {
        var head = new byte[1024];
        using var fs = System.IO.File.OpenRead(path);
        var n = fs.Read(head, 0, head.Length);
        return System.Text.Encoding.ASCII.GetString(head, 0, n).Contains("%PDF-");
    }

    /// <summary>One page picture (JPEG, the request body) for a redaction or a smaller PDF: page n, w × h points.</summary>
    [HttpPost("pic"), ValidateAntiForgeryToken, DisableRequestSizeLimit]
    public async Task<IActionResult> Pic(string t, int n, CancellationToken ct)
    {
        var u = Mine(t, done: false);
        if (u is null || !u.Pics || n < 1 || n > 100000) return Fail("This upload has stopped. Try again.");
        if (HttpContext.Features.Get<IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } f) f.MaxRequestBodySize = 40 * 1024 * 1024;
        var path = Path.Combine(PicDir(t), n + ".jpg");
        await using (var fs = new FileStream(path, FileMode.Create, FileAccess.Write, FileShare.None, 1 << 16, useAsync: true))
            await Request.Body.CopyToAsync(fs, 1 << 16, ct);
        var head = new byte[3];
        await using (var r = System.IO.File.OpenRead(path)) _ = await r.ReadAsync(head, ct);
        if (head[0] != 0xFF || head[1] != 0xD8) { System.IO.File.Delete(path); return Fail("That page picture isn't a JPEG."); }
        return Json(new { ok = true });
    }

    /// <summary>Makes a finished upload (or a result) the PDF of Reader file <paramref name="id"/>: a new version.
    /// Older versions go, apart from the one the file still points at until the browser saves the new one. Answers {ok, v, size}.</summary>
    [HttpPost("attach"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Attach(string t, Guid id)
    {
        var u = Mine(t);
        if (u is null || u.Pics || !System.IO.File.Exists(TempFile(t))) return Fail("This upload has stopped. Open the PDF again.");
        var content = await ContentOf(id);
        if (content is null) return Fail("This Reader file isn't there any more.");
        // add the page index that lets the browser open any page without fetching the pages before it
        if (new FileInfo(TempFile(t)).Length > 8 * 1024 * 1024 && await Jobs.WaitAsync(TimeSpan.FromMinutes(5)))
        {
            try { await Task.Run(() => PdfFastOpen.Apply(TempFile(t), ex => log.LogInformation(ex, "No page index added to an upload for Reader file {Doc}", id))); }
            finally { Jobs.Release(); }
        }
        var v = Convert.ToHexString(RandomNumberGenerator.GetBytes(6)).ToLowerInvariant();
        var rel = RelPath(User.TenantId(), id, v);
        var full = files.FullPathOf(rel);
        Directory.CreateDirectory(Path.GetDirectoryName(full)!);
        System.IO.File.Move(TempFile(t), full);
        Uploads.TryRemove(t, out _);
        Prune(id, keep: [v, content.File]);
        return Json(new { ok = true, v, size = new FileInfo(full).Length });
    }

    /// <summary>Removes old versions of a file's PDF. Kept: the ones named, the three newest (so Undo can go back two steps)
    /// and any written in the last ten minutes, which a person in another tab may still be reading.</summary>
    private void Prune(Guid id, string?[] keep)
    {
        try
        {
            var dir = files.FullPathOf($"{User.TenantId():N}/Reader");
            var all = Directory.EnumerateFiles(dir, $"{id:N}.*.pdf").Select(f => new FileInfo(f)).OrderByDescending(f => f.LastWriteTimeUtc).ToList();
            foreach (var f in all.Skip(3))
            {
                var v = f.Name.Split('.')[1];
                if (keep.Contains(v) || f.LastWriteTimeUtc > DateTime.UtcNow.AddMinutes(-10)) continue;
                f.Delete();
            }
        }
        catch (IOException ex) { log.LogWarning(ex, "Could not remove old versions of Reader file {Doc}", id); }
    }

    // ------------------------------------------------------------ changing a large PDF on the server

    public sealed class Item
    {
        /// <summary>0 = this file's PDF, 1… = Sources[src-1] (an upload).</summary>
        public int Src { get; set; }
        /// <summary>Page index in that PDF, from 0.</summary>
        public int I { get; set; }
        /// <summary>Extra turn, in degrees (90, 180, 270).</summary>
        public int Rot { get; set; }
        public bool Blank { get; set; }
        /// <summary>Page n of the picture upload (1…); the page becomes that picture.</summary>
        public int Pic { get; set; }
        /// <summary>Size of a blank or picture page, in points.</summary>
        public double W { get; set; }
        public double H { get; set; }
    }

    public sealed class BuildRequest
    {
        public Guid Id { get; set; }
        /// <summary>The version of this file's PDF the pages come from.</summary>
        public string? V { get; set; }
        public List<string> Sources { get; set; } = new();
        public string? Pics { get; set; }
        public List<Item> Items { get; set; } = new();
        /// <summary>Re-save with every stream compressed and unused parts left out (Make smaller, light).</summary>
        public bool Compress { get; set; }
        /// <summary>Clear the title, subject and keywords (a redaction must not leave words behind there).</summary>
        public bool ClearInfo { get; set; }
    }

    /// <summary>Builds a new PDF from pages of this file's PDF, other uploads, blank pages and page pictures. The result is an
    /// upload: attach it to keep it, or download it with temp. Answers {ok, t, size, pages}.</summary>
    [HttpPost("build"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Build([FromBody] BuildRequest r, CancellationToken ct)
    {
        if (r is null || r.Items.Count == 0 || r.Items.Count > 100000) return Fail("There are no pages to make a PDF from.");
        if (!await CanOpen(r.Id)) return Fail("This Reader file isn't there any more.");
        var paths = new List<string?>();
        if (r.Items.Any(i => i.Src == 0 && !i.Blank && i.Pic == 0))
        {
            if (!ValidVersion(r.V)) return Fail("This file's PDF has changed. Open it again.");
            var main = files.FullPathOf(RelPath(User.TenantId(), r.Id, r.V!));
            if (!System.IO.File.Exists(main)) return Fail("This file's PDF has changed. Open it again.");
            paths.Add(main);
        }
        else paths.Add(null);
        foreach (var s in r.Sources)
        {
            var u = Mine(s);
            if (u is null || u.Pics) return Fail("One of the added PDFs didn't finish uploading. Try again.");
            paths.Add(TempFile(s));
        }
        var picDir = r.Pics is null ? null : Mine(r.Pics, done: false) is { Pics: true } ? PicDir(r.Pics) : null;
        if (r.Pics is not null && picDir is null) return Fail("The page pictures didn't all arrive. Try again.");

        if (!await Jobs.WaitAsync(TimeSpan.FromMinutes(10), ct)) return Fail("The server is busy with another large PDF. Try again in a minute.");
        var t = NewUpload(false, 0, done: false);
        try
        {
            var pages = await Task.Run(() => BuildPdf(r, paths, picDir, TempFile(t), ct), ct);
            var u = Uploads[t]; u.Size = u.Received = new FileInfo(TempFile(t)).Length; u.Done = true;
            foreach (var s in r.Sources) { Uploads.TryRemove(s, out _); Remove(s); }
            if (r.Pics is not null) { Uploads.TryRemove(r.Pics, out _); Remove(r.Pics); }
            return Json(new { ok = true, t, size = u.Size, pages });
        }
        catch (Exception ex) when (ex is PdfReaderException or InvalidOperationException or IOException or ArgumentException or OutOfMemoryException or NotSupportedException)
        {
            Uploads.TryRemove(t, out _); Remove(t);
            log.LogWarning(ex, "Building a large PDF failed for Reader file {Doc}", r.Id);
            return Fail(ex is OutOfMemoryException ? "This PDF is too big for the server's memory." : "The PDF couldn't be changed: " + ex.Message);
        }
        finally { Jobs.Release(); }
    }

    private static int BuildPdf(BuildRequest r, List<string?> paths, string? picDir, string outPath, CancellationToken ct)
    {
        var opened = new Dictionary<int, PdfDocument>();
        PdfDocument Src(int k)
        {
            if (opened.TryGetValue(k, out var d)) return d;
            var p = k >= 0 && k < paths.Count ? paths[k] : null;
            if (p is null) throw new ArgumentException("a page comes from a PDF that wasn't sent");
            return opened[k] = PdfReader.Open(p, PdfDocumentOpenMode.Import);
        }
        using var output = new PdfDocument();
        try
        {
            foreach (var it in r.Items)
            {
                ct.ThrowIfCancellationRequested();
                PdfPage page;
                if (it.Pic > 0)
                {
                    var jpg = Path.Combine(picDir ?? throw new ArgumentException("page pictures are missing"), it.Pic + ".jpg");
                    if (!System.IO.File.Exists(jpg)) throw new ArgumentException($"the picture of page {it.Pic} didn't arrive");
                    page = output.AddPage();
                    page.Width = XUnit.FromPoint(Clamp(it.W)); page.Height = XUnit.FromPoint(Clamp(it.H));
                    using var gfx = XGraphics.FromPdfPage(page);
                    using var img = XImage.FromFile(jpg);
                    gfx.DrawImage(img, 0, 0, page.Width.Point, page.Height.Point);
                }
                else if (it.Blank)
                {
                    page = output.AddPage();
                    page.Width = XUnit.FromPoint(Clamp(it.W)); page.Height = XUnit.FromPoint(Clamp(it.H));
                }
                else
                {
                    var doc = Src(it.Src);
                    if (it.I < 0 || it.I >= doc.PageCount) throw new ArgumentException($"page {it.I + 1} isn't in that PDF");
                    page = output.AddPage(doc.Pages[it.I]);
                }
                if (it.Rot % 90 == 0 && it.Rot % 360 != 0) page.Rotate = ((page.Rotate + it.Rot) % 360 + 360) % 360;
            }
            if (r.ClearInfo) { output.Info.Title = ""; output.Info.Subject = ""; output.Info.Keywords = ""; }
            output.Options.CompressContentStreams = true;
            output.Options.NoCompression = false;
            if (r.Compress) { output.Options.UseFlateDecoderForJpegImages = PdfUseFlateDecoderForJpegImages.Automatic; output.Options.EnableCcittCompressionForBilevelImages = true; }
            var count = output.PageCount;
            output.Save(outPath);
            return count;
        }
        finally { foreach (var d in opened.Values) d.Dispose(); }
    }

    private static double Clamp(double pt) => double.IsFinite(pt) ? Math.Clamp(pt, 36, 14400) : 595;

    /// <summary>Drops an upload that is no longer wanted (a cancelled merge, a closed window).</summary>
    [HttpPost("cancel"), ValidateAntiForgeryToken]
    public IActionResult Cancel(string t)
    {
        if (Mine(t, done: false) is not null && Uploads.TryRemove(t, out _)) Remove(t);
        return Json(new { ok = true });
    }
}
