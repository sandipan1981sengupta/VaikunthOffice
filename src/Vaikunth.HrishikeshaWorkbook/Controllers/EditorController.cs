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

    // ------------------------------------------------------------ protection passwords
    public sealed class LockRequest { public string? Password { get; set; } public JsonElement? Lock { get; set; } }

    /// <summary>Without a lock: makes the hash that protects a sheet with this password. With one: says whether the password opens it.</summary>
    [HttpPost, ValidateAntiForgeryToken]
    public IActionResult SheetLock([FromBody] LockRequest q)
    {
        var pw = q?.Password ?? "";
        if (pw.Length > 255) return Json(new { ok = false });
        return q?.Lock is { ValueKind: JsonValueKind.Object } l ? Json(new { ok = ExcelLock.Check(l, pw) }) : Json(new { ok = pw.Length > 0, made = pw.Length > 0 ? ExcelLock.Make(pw) : null });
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

    /// <summary>The person and this browser session (a session cookie), so a password typed once opens the book only here.</summary>
    private string Who(Guid user, bool make = false)
    {
        var t = Request.Cookies["vk_bigkey"];
        if (string.IsNullOrEmpty(t) || t.Length != 32)
        {
            if (!make) return user.ToString("N") + ":-";
            t = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(16));
            Response.Cookies.Append("vk_bigkey", t, new CookieOptions { HttpOnly = true, Secure = Request.IsHttps, SameSite = SameSiteMode.Strict, Path = "/workbook" });
        }
        return user.ToString("N") + ":" + t;
    }

    private async Task<BigBook?> OpenBig(Guid id, bool useCache)
    {
        var user = User.UserId();
        if (useCache && Allowed.TryGetValue((user, id), out var a) && a.until > DateTime.UtcNow && a.tenant == User.TenantId())
            return new BigBook(_files, a.tenant, id).WithKeyOf(Who(user));
        var doc = await Documents.GetAsync(User.TenantId(), user, id);
        if (doc is null || doc.App != SuiteApp.Workbook || BigBook.StubOf(doc.Content) is null) return null;
        Allowed[(user, id)] = (DateTime.UtcNow.AddMinutes(1), User.TenantId());
        return new BigBook(_files, User.TenantId(), id).WithKeyOf(Who(user));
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
        if (book.Locked) return StatusCode(423);
        if (!System.IO.File.Exists(path)) return Content("{}", "application/json");
        Response.Headers.ContentEncoding = "gzip";
        if (!book.IsProtected) return PhysicalFile(path, "application/json");
        return File(book.OpenPlain(path), "application/json");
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
        public string? Password { get; set; }
        public string? Hint { get; set; }
    }
    public sealed class SheetRef { public string Id { get; set; } = ""; public string Name { get; set; } = ""; }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Big([FromBody] BigRequest q, CancellationToken ct)
    {
        if (q is null) return BadRequest();
        var book = await OpenBig(q.Id, useCache: false);
        if (book is null) return Json(new { ok = false, error = "This large workbook isn't there any more." });
        // the password: asking, setting, typing and taking it off
        switch (q.Op)
        {
            case "lockState": return Json(new { ok = true, protectedBook = book.IsProtected, locked = book.Locked, hint = book.ReadLock()?.Hint });
            case "unlock":
                if (string.IsNullOrEmpty(q.Password)) return Json(new { ok = false, error = "Type the password." });
                return Json(await Task.Run(() => book.Unlock(Who(User.UserId(), true), q.Password), ct) ? new { ok = true } : new { ok = false, error = "That password isn't right." } as object);
            case "protect":
            case "unprotect":
                if (string.IsNullOrEmpty(q.Password) || q.Password.Length < 4) return Json(new { ok = false, error = "Use a password of at least 4 characters." });
                await book.Lock.WaitAsync(ct);
                try
                {
                    if (q.Op == "protect")
                    {
                        if (book.IsProtected) return Json(new { ok = false, error = "This workbook already has a password." });
                        await Task.Run(() => book.Protect(Who(User.UserId(), true), q.Password, q.Hint), ct);
                        return Json(new { ok = true });
                    }
                    return Json(await Task.Run(() => book.Unprotect(Who(User.UserId(), true), q.Password), ct) ? new { ok = true } : new { ok = false, error = "That password isn't right." } as object);
                }
                finally { book.Lock.Release(); }
        }
        if (book.Locked) return Json(new { ok = false, locked = true, error = "This workbook has a password. Type it to open the cells." });
        var needsSheet = q.Op is not ("find" or "rename");
        if (needsSheet && !BigBook.ValidSheetId(q.S)) return Json(new { ok = false, error = "Unknown sheet." });
        var sheets = (q.Sheets ?? new()).Where(x => BigBook.ValidSheetId(x.Id)).Select(x => (x.Id, x.Name)).ToList();
        int c1 = Math.Clamp(Math.Min(q.C1, q.C2), 0, 16383), c2 = Math.Clamp(Math.Max(q.C1, q.C2), 0, 16383);
        int r1 = Math.Clamp(Math.Min(q.R1, q.R2), 1, 1048576), r2 = Math.Clamp(Math.Max(q.R1, q.R2), 1, 1048576);

        await book.Lock.WaitAsync(ct);
        // work that changes many tiles is recorded, so it can be undone (the last BigBook.MaxSteps steps)
        string? step = q.Op is "replace" or "clear" or "sort" or "shift" or "copySheet" or "deleteSheet" or "rename" ? book.BeginStep(q.Op) : null;
        var done = false;
        try
        {
            if (step is not null)
            {
                var res = await BigWork(book, q, sheets, c1, r1, c2, r2, ct);
                done = true;
                return res is null ? Json(new { ok = false, error = "Unknown request." }) : Json(Merge(res, step));
            }
            switch (q.Op)
            {
                case "undo":
                case "redo":
                {
                    var ok = await Task.Run(() => book.Restore(q.Text ?? "", q.Op == "redo"), ct);
                    return Json(ok ? new { ok = true } : new { ok = false, error = "That step is too old to take back: only the last " + BigBook.MaxSteps + " big changes are kept." } as object);
                }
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
        finally
        {
            if (step is not null) { if (done) book.EndStep(); else book.CancelStep(); }
            book.Lock.Release();
        }
    }

    private static Dictionary<string, object?> Merge(object res, string step)
    {
        var d = JsonSerializer.Deserialize<Dictionary<string, object?>>(JsonSerializer.Serialize(res, new JsonSerializerOptions(JsonSerializerDefaults.Web))) ?? new();
        d["step"] = step;
        return d;
    }

    /// <summary>The recorded kinds of work. Null for an unknown one.</summary>
    private static async Task<object?> BigWork(BigBook book, BigRequest q, List<(string Id, string Name)> sheets, int c1, int r1, int c2, int r2, CancellationToken ct)
    {
        switch (q.Op)
        {
            case "replace":
                if (string.IsNullOrEmpty(q.Text)) return new { ok = false, error = "Type what to find." };
                return new { ok = true, n = await Task.Run(() => BigOps.Replace(book, q.S, q.Text, q.With ?? "", q.MatchCase), ct) };
            case "clear": return new { ok = true, n = await Task.Run(() => BigOps.Clear(book, q.S, c1, r1, c2, r2, q.What ?? "all"), ct) };
            case "sort": return new { ok = true, n = await Task.Run(() => BigOps.Sort(book, q.S, c1, r1, c2, r2, Math.Clamp(q.By, 0, 16383), q.Desc, q.Header), ct) };
            case "shift":
                if (q.Delta == 0 || !sheets.Any(x => x.Id == q.S)) return new { ok = false, error = "Nothing to move." };
                await Task.Run(() => BigOps.Shift(book, sheets, q.S, q.Rows, q.Rows ? Math.Max(1, q.At) : Math.Max(0, q.At), q.Delta), ct);
                return new { ok = true };
            case "copySheet":
                if (!BigBook.ValidSheetId(q.To)) return new { ok = false, error = "Unknown sheet." };
                book.CopySheet(q.S, q.To!); return new { ok = true };
            case "deleteSheet": book.DeleteSheet(q.S); return new { ok = true };
            case "rename":
                if (string.IsNullOrEmpty(q.OldName) || string.IsNullOrEmpty(q.NewName)) return new { ok = false };
                await Task.Run(() => BigOps.RenameRefs(book, sheets.Select(x => x.Id), q.OldName, q.NewName), ct);
                return new { ok = true };
        }
        return null;
    }

    // ------------------------------------------------------------ an ordinary workbook that grew too big: move its cells to tiles

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> ToBig(Guid id, CancellationToken ct)
    {
        var user = User.UserId(); var tenant = User.TenantId();
        var doc = await Documents.GetAsync(tenant, user, id);
        if (doc is null || doc.App != SuiteApp.Workbook) return Json(new { ok = false, error = "This workbook isn't there any more." });
        if (BigBook.StubOf(doc.Content) is not null) return Json(new { ok = true, url = CurrentApp.EditorUrl(SuiteApp.Workbook, id) });
        var book = new BigBook(_files, tenant, id);
        string stub;
        try { stub = await Task.Run(() => BigConvert.ToBig(doc.Content, book, id), ct); }
        catch (BigConvertRefused ex) { return Json(new { ok = false, error = ex.Message }); }
        var r = await Documents.SaveAsync(tenant, user, new DocumentSave { DocumentId = id, App = SuiteApp.Workbook, Title = doc.Title, Content = stub, ExtraBytes = book.Bytes() });
        if (!r.Succeeded) { try { Directory.Delete(book.Dir, true); } catch { } return Json(new { ok = false, error = r.Error ?? "The workbook couldn't be saved." }); }
        Allowed.TryRemove((user, id), out _);
        return Json(new { ok = true, url = CurrentApp.EditorUrl(SuiteApp.Workbook, id) });
    }

    // ------------------------------------------------------------ downloading a large workbook as .xlsx

    private async Task<IActionResult> BigDownload(Guid id, string content, string title, CancellationToken ct)
    {
        var book = await OpenBig(id, useCache: false);
        if (book is null) return NotFound("This file isn't there any more.");
        if (book.Locked) return StatusCode(423, "Type the workbook's password first.");
        using var doc = JsonDocument.Parse(content);
        var tmp = Path.Combine(Path.GetTempPath(), "vk-" + Guid.NewGuid().ToString("N") + ".xlsx");
        await book.Lock.WaitAsync(ct);
        try { var root = doc.RootElement.Clone(); await Task.Run(() => BigXlsxExport.Write(book, root, tmp, ct), ct); }
        catch { try { System.IO.File.Delete(tmp); } catch { } throw; }   // a stopped or failed export leaves no half file behind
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
        if (await DownloadBlockAsync(id) is string blocked) return StatusCode(403, blocked);
        var doc = await Documents.GetAsync(User.TenantId(), User.UserId(), id);
        if (doc is not null && BigBook.StubOf(doc.Content) is not null) return await BigDownload(id, doc.Content, doc.Title, ct);
        return await base.Download(id, ct);
    }

    [HttpPost, ValidateAntiForgeryToken]
    public override async Task<IActionResult> Export([FromBody] ExportRequest request, CancellationToken ct)
    {
        if (request is not null && BigBook.StubOf(request.Content) is { Doc: Guid id })
        {
            if (await DownloadBlockAsync(id) is string blocked) return StatusCode(403, blocked);
            return await BigDownload(id, request.Content, request.Title, ct);
        }
        return await base.Export(request!, ct);
    }
}
