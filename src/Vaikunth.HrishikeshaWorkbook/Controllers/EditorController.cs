using System.Collections.Concurrent;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Vaikunth.DtoLibrary;
using Vaikunth.HrishikeshaWorkbook.Big;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Controllers;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.HrishikeshaWorkbook.Controllers;

/// <summary>Hrishikesha Workbook: open, create and save workbooks (Open/New/Save live in EditorControllerBase),
/// open .xlsx / .csv files, and the large-file mode (cells in tiles on disk, fetched as the sheet scrolls).</summary>
[Microsoft.AspNetCore.Mvc.Area("workbook")]
public sealed class EditorController : EditorControllerBase
{
    private readonly IDocumentFileStore _files;
    private readonly IServiceScopeFactory _scopes;
    private readonly IConfiguration _config;
    // who may read which large workbook, remembered for a minute so scrolling doesn't ask the database for every tile
    private static readonly ConcurrentDictionary<(Guid user, Guid doc), (DateTime until, Guid tenant)> Allowed = new();

    public EditorController(IDocumentService documents, CurrentApp current, IDocumentFileStore files, IServiceScopeFactory scopes, IConfiguration config)
        : base(documents, current) { _files = files; _scopes = scopes; _config = config; }

    protected override string BlankContent() =>
        JsonSerializer.Serialize(new WorkbookContent { Sheets = [new SheetDto { Name = "Sheet1" }] }, JsonSerializerOptions.Web);

    protected override Task<ExportedFile?> ExportAsync(string content, string title, CancellationToken ct)
    {
        var book = JsonSerializer.Deserialize<WorkbookContent>(content, JsonSerializerOptions.Web) ?? new WorkbookContent();
        return Task.FromResult<ExportedFile?>(new ExportedFile(Vaikunth.HrishikeshaWorkbook.Export.XlsxExport.Build(book, title),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".xlsx"));
    }

    // ------------------------------------------------------------ saving: a large workbook's tiles count towards storage

    [HttpPost, ValidateAntiForgeryToken]
    public override async Task<IActionResult> Save([FromBody] DocumentSave save)
    {
        if (save?.DocumentId is Guid id && BigBook.StubOf(save.Content) is { } stub)
        {
            if (stub.Doc != id) return Json(new { ok = false, error = "This large workbook's settings belong to another file." });
            save.ExtraBytes = new BigBook(_files, User.TenantId(), id).Bytes();
        }
        return await base.Save(save!);
    }

    // ------------------------------------------------------------ opening an Excel or CSV file

    /// <summary>The file comes as the request body (not a form), so a 2 GB file streams straight to disk.</summary>
    [HttpPost, ValidateAntiForgeryToken, DisableRequestSizeLimit]
    public async Task<IActionResult> Import(string? name, CancellationToken ct)
    {
        var maxMb = _config.GetValue("Storage:MaxImportMb", 2048);
        var max = (long)Math.Max(1, maxMb) * 1024 * 1024;
        var ext = Path.GetExtension(name ?? "").ToLowerInvariant();
        if (ext is not (".xlsx" or ".xlsm" or ".csv" or ".txt" or ".tsv"))
            return Json(new { ok = false, error = "Pick an Excel workbook (.xlsx) or a CSV file. Older .xls files: save them as .xlsx in Excel first." });
        if (Request.ContentLength > max) return Json(new { ok = false, error = $"This file is bigger than the {maxMb:N0} MB limit for opening files." });
        if (HttpContext.Features.Get<IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } f) f.MaxRequestBodySize = max;

        var folder = _files.FullPathOf("_imports");
        Directory.CreateDirectory(folder);
        var tmp = Path.Combine(folder, Guid.NewGuid().ToString("N") + ext);
        try
        {
            await using (var fs = new FileStream(tmp, FileMode.CreateNew, FileAccess.Write, FileShare.None, 1 << 16, useAsync: true))
                await Request.Body.CopyToAsync(fs, 1 << 16, ct);
        }
        catch (Exception ex) when (ex is IOException or BadHttpRequestException or OperationCanceledException)
        {
            try { System.IO.File.Delete(tmp); } catch { }
            return Json(new { ok = false, error = "The upload stopped before the whole file arrived. Try again." });
        }
        var job = ImportJobs.Start(_scopes, tmp, name!, User.TenantId(), User.UserId());
        return Json(new { ok = true, job = job.Id });
    }

    [HttpGet]
    public IActionResult ImportStatus(string job)
    {
        var j = ImportJobs.Get(job ?? "", User.UserId());
        if (j is null) return Json(new { ok = false, error = "That upload isn't running any more." });
        return Json(new { ok = true, state = j.State, progress = Math.Round(j.Progress * 100), url = j.Url, error = j.Error, big = j.Big, cells = j.Cells });
    }

    // ------------------------------------------------------------ large workbooks: tiles and work done on the server

    private async Task<BigBook?> OpenBig(Guid id, bool useCache)
    {
        var user = User.UserId();
        if (useCache && Allowed.TryGetValue((user, id), out var a) && a.until > DateTime.UtcNow && a.tenant == User.TenantId())
            return new BigBook(_files, a.tenant, id);
        var doc = await Documents.GetAsync(User.TenantId(), user, id);
        if (doc is null || doc.App != SuiteApp.Workbook || BigBook.StubOf(doc.Content) is null) return null;
        Allowed[(user, id)] = (DateTime.UtcNow.AddMinutes(1), User.TenantId());
        return new BigBook(_files, User.TenantId(), id);
    }

    /// <summary>One tile (200 rows × 50 columns) as compressed JSON. r and c are tile numbers.</summary>
    [HttpGet]
    public async Task<IActionResult> Tile(Guid id, string s, int r, int c)
    {
        if (!BigBook.ValidSheetId(s) || r < 0 || c < 0 || r > 6000 || c > 400) return BadRequest();
        var book = await OpenBig(id, useCache: true);
        if (book is null) return NotFound();
        Response.Headers.CacheControl = "no-store";
        var path = book.TilePath(s, r, c);
        if (!System.IO.File.Exists(path)) return Content("{}", "application/json");
        Response.Headers.ContentEncoding = "gzip";
        return PhysicalFile(path, "application/json");
    }

    public sealed class BigRequest
    {
        public Guid Id { get; set; }
        public string Op { get; set; } = "";
        public string S { get; set; } = "";
        public Dictionary<string, JsonElement>? Cells { get; set; }
        public int C1 { get; set; }
        public int R1 { get; set; }
        public int C2 { get; set; }
        public int R2 { get; set; }
        public int By { get; set; }
        public bool Desc { get; set; }
        public bool Header { get; set; }
        public string? Text { get; set; }
        public string? With { get; set; }
        public bool MatchCase { get; set; }
        public bool Whole { get; set; }
        public bool Formulas { get; set; }
        public bool Rows { get; set; }
        public int At { get; set; }
        public int Delta { get; set; }
        public string? To { get; set; }
        public string? OldName { get; set; }
        public string? NewName { get; set; }
        public string? What { get; set; }
        public List<SheetRef>? Sheets { get; set; }
    }
    public sealed class SheetRef { public string Id { get; set; } = ""; public string Name { get; set; } = ""; }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Big([FromBody] BigRequest q, CancellationToken ct)
    {
        if (q is null) return BadRequest();
        var book = await OpenBig(q.Id, useCache: false);
        if (book is null) return Json(new { ok = false, error = "This large workbook isn't there any more." });
        var needsSheet = q.Op is not ("find" or "rename");
        if (needsSheet && !BigBook.ValidSheetId(q.S)) return Json(new { ok = false, error = "Unknown sheet." });
        var sheets = (q.Sheets ?? new()).Where(x => BigBook.ValidSheetId(x.Id)).Select(x => (x.Id, x.Name)).ToList();
        int c1 = Math.Clamp(Math.Min(q.C1, q.C2), 0, 16383), c2 = Math.Clamp(Math.Max(q.C1, q.C2), 0, 16383);
        int r1 = Math.Clamp(Math.Min(q.R1, q.R2), 1, 1048576), r2 = Math.Clamp(Math.Max(q.R1, q.R2), 1, 1048576);

        await book.Lock.WaitAsync(ct);
        try
        {
            switch (q.Op)
            {
                case "edit":
                {
                    var map = new Dictionary<string, string?>();
                    foreach (var kv in q.Cells ?? new())
                    {
                        if (!Addr.TryParse(kv.Key, out _, out _)) continue;
                        map[kv.Key] = kv.Value.ValueKind == JsonValueKind.Object ? kv.Value.GetRawText() : null;
                    }
                    return Json(new { ok = true, n = await Task.Run(() => book.ApplyEdits(q.S, map), ct) });
                }
                case "stats": return Json(await Task.Run(() => BigOps.Stats(book, q.S, c1, r1, c2, r2), ct));
                case "find":
                    if (string.IsNullOrEmpty(q.Text)) return Json(new { ok = false, error = "Type what to find." });
                    return Json(await Task.Run(() => BigOps.Find(book, sheets, q.Text, q.MatchCase, q.Whole, q.Formulas), ct));
                case "replace":
                    if (string.IsNullOrEmpty(q.Text)) return Json(new { ok = false, error = "Type what to find." });
                    return Json(new { ok = true, n = await Task.Run(() => BigOps.Replace(book, q.S, q.Text, q.With ?? "", q.MatchCase), ct) });
                case "clear": return Json(new { ok = true, n = await Task.Run(() => BigOps.Clear(book, q.S, c1, r1, c2, r2, q.What ?? "all"), ct) });
                case "sort": return Json(new { ok = true, n = await Task.Run(() => BigOps.Sort(book, q.S, c1, r1, c2, r2, Math.Clamp(q.By, 0, 16383), q.Desc, q.Header), ct) });
                case "shift":
                    if (q.Delta == 0 || !sheets.Any(x => x.Id == q.S)) return Json(new { ok = false, error = "Nothing to move." });
                    await Task.Run(() => BigOps.Shift(book, sheets, q.S, q.Rows, q.Rows ? Math.Max(1, q.At) : Math.Max(0, q.At), q.Delta), ct);
                    return Json(new { ok = true });
                case "copySheet":
                    if (!BigBook.ValidSheetId(q.To)) return Json(new { ok = false, error = "Unknown sheet." });
                    book.CopySheet(q.S, q.To!); return Json(new { ok = true });
                case "deleteSheet": book.DeleteSheet(q.S); return Json(new { ok = true });
                case "rename":
                    if (string.IsNullOrEmpty(q.OldName) || string.IsNullOrEmpty(q.NewName)) return Json(new { ok = false });
                    await Task.Run(() => BigOps.RenameRefs(book, sheets.Select(x => x.Id), q.OldName, q.NewName), ct);
                    return Json(new { ok = true });
                default: return Json(new { ok = false, error = "Unknown request." });
            }
        }
        finally { book.Lock.Release(); }
    }

    // ------------------------------------------------------------ downloading a large workbook as .xlsx

    private async Task<IActionResult> BigDownload(Guid id, string content, string title, CancellationToken ct)
    {
        var book = await OpenBig(id, useCache: false);
        if (book is null) return NotFound("This file isn't there any more.");
        using var doc = JsonDocument.Parse(content);
        var tmp = Path.Combine(Path.GetTempPath(), "vk-" + Guid.NewGuid().ToString("N") + ".xlsx");
        await book.Lock.WaitAsync(ct);
        try { var root = doc.RootElement.Clone(); await Task.Run(() => BigXlsxExport.Write(book, root, tmp, ct), ct); }
        finally { book.Lock.Release(); }
        var fs = new FileStream(tmp, FileMode.Open, FileAccess.Read, FileShare.Read, 1 << 16, FileOptions.DeleteOnClose | FileOptions.Asynchronous);
        return File(fs, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", SafeTitle(title) + ".xlsx");
    }

    private static string SafeTitle(string? title)
    {
        var name = string.Concat((string.IsNullOrWhiteSpace(title) ? "Untitled" : title.Trim()).Select(ch => Path.GetInvalidFileNameChars().Contains(ch) || "\"<>|:*?\\/".Contains(ch) ? ' ' : ch)).Trim();
        if (name.Length > 120) name = name[..120];
        return name.Length == 0 ? "Untitled" : name;
    }

    [HttpGet]
    public override async Task<IActionResult> Download(Guid id, CancellationToken ct)
    {
        var doc = await Documents.GetAsync(User.TenantId(), User.UserId(), id);
        if (doc is not null && BigBook.StubOf(doc.Content) is not null) return await BigDownload(id, doc.Content, doc.Title, ct);
        return await base.Download(id, ct);
    }

    [HttpPost, ValidateAntiForgeryToken]
    public override async Task<IActionResult> Export([FromBody] ExportRequest request, CancellationToken ct)
    {
        if (request is not null && BigBook.StubOf(request.Content) is { Doc: Guid id })
            return await BigDownload(id, request.Content, request.Title, ct);
        return await base.Export(request!, ct);
    }
}
