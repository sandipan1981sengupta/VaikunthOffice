using System.IO.Compression;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;
using Microsoft.Extensions.DependencyInjection;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.UI.Controllers;

/// <summary>One user manual on the Help page: the app it is for, what is in it, and its PDF (null when the file isn't on the server).</summary>
public sealed record UserManual(SuiteAppInfo App, string About, int Pages, FileInfo? File)
{
    public string FileName => $"{App.Name} User Manual.pdf";
    public string SizeText => File is null ? "" : $"{File.Length / 1048576.0:0.0} MB";
}

/// <summary>
/// Help (/help): the user manuals of the apps, to read in the browser or to download, one by one or all in one zip.
/// The PDFs are in Vaikunth.UI/Manuals and are copied beside the program when it is built. To bring out a new edition,
/// replace the PDF there and set its page count below. People see the manuals of the apps in their company's plan.
/// </summary>
[Authorize]
[Route("help")]
public sealed class HelpController : Controller
{
    private static readonly string Folder = Path.Combine(AppContext.BaseDirectory, "Manuals");

    /// <summary>Not an app of its own: the five helpers at /smart. Everyone whose plan has them sees their manual.</summary>
    private static readonly SuiteAppInfo Smart = new(default, "smart", "Smart tools", "Five helpers", "#262B6B", "#E8E9F7", "app-smart.svg", "Five helpers for everyday office problems");

    private static readonly (SuiteAppInfo App, string About, int Pages)[] Books =
    [
        (SuiteApps.Pages, "Letters, reports, tables, mail merge, tracked edits, clause library, compare, passwords and printing", 51),
        (SuiteApps.Slides, "Themes, animations, presenter view, live poll, phone remote, recording and handouts", 56),
        (SuiteApps.Workbook, "Formulas, dropdowns, charts, PivotTables, linked data, protection, phone forms and all 508 functions", 72),
        (SuiteApps.Reader, "Summary of any PDF, edit, sign, USB token, read invoices, fill forms, black out, lock and convert PDFs", 37),
        (SuiteApps.Planner, "Gantt chart, sprints, people and hours, baselines, ready plans, phone page, client page and GST invoice", 43),
        (SuiteApps.Canvas, "Every shape and command: flowcharts, floor plans in 3D, exact drafting, photo to diagram, .vsdx and .dwg files", 92),
        (Smart, "Number Guard, Payment Chaser, Tender Desk, Bill Doctor and Speak and it's done, step by step", 18)
    ];

    private async Task<List<UserManual>> Mine()
    {
        var all = User.IsSuperAdmin();
        var apps = User.Apps();
        var smart = (await HttpContext.RequestServices.GetRequiredService<PlanDesk>().ForTenantAsync(User.TenantId())).Smart;
        return Books.Where(b => all || (b.App == Smart ? smart : apps.Has(b.App.App))).Select(b =>
        {
            var file = new FileInfo(Path.Combine(Folder, b.App.Key + ".pdf"));
            return new UserManual(b.App, b.About, b.Pages, file.Exists ? file : null);
        }).ToList();
    }

    private async Task<UserManual?> One(string key) => (await Mine()).FirstOrDefault(m => m.File is not null && string.Equals(m.App.Key, key, StringComparison.OrdinalIgnoreCase));

    [HttpGet("")]
    public async Task<IActionResult> Index()
    {
        // X-Partial: the side rail opens the page in place (js/ajax-panel.js) and asks for its content only
        ViewData["Partial"] = Request.Headers["X-Partial"] == "1";
        return View(await Mine());
    }

    /// <summary>Opens the manual in the browser's own PDF view.</summary>
    [HttpGet("read/{key}")]
    public async Task<IActionResult> Read(string key)
    {
        if (await One(key) is not { File: { } file } m) return NotFound();
        var show = new ContentDispositionHeaderValue("inline");
        show.SetHttpFileName(m.FileName);
        Response.Headers.ContentDisposition = show.ToString();
        return PhysicalFile(file.FullName, "application/pdf", enableRangeProcessing: true);
    }

    [HttpGet("download/{key}")]
    public async Task<IActionResult> Download(string key) =>
        await One(key) is { File: { } file } m ? PhysicalFile(file.FullName, "application/pdf", m.FileName, enableRangeProcessing: true) : NotFound();

    /// <summary>Every manual this person can see, in one zip.</summary>
    [HttpGet("download-all")]
    public async Task<IActionResult> DownloadAll(CancellationToken stop)
    {
        var books = (await Mine()).Where(m => m.File is not null).ToList();
        if (books.Count == 0) return NotFound();
        // built in a temporary file, which goes away by itself once it has been sent
        var temp = new FileStream(Path.Combine(Path.GetTempPath(), Path.GetRandomFileName()), FileMode.CreateNew, FileAccess.ReadWrite,
            FileShare.None, 81920, FileOptions.DeleteOnClose | FileOptions.Asynchronous);
        try
        {
            using (var zip = new ZipArchive(temp, ZipArchiveMode.Create, leaveOpen: true))
                foreach (var m in books)
                {
                    // PDFs are compressed already: storing them as they are is quicker
                    await using var to = zip.CreateEntry(m.FileName, CompressionLevel.NoCompression).Open();
                    await using var from = m.File!.OpenRead();
                    await from.CopyToAsync(to, stop);
                }
            temp.Position = 0;
        }
        catch
        {
            await temp.DisposeAsync();
            throw;
        }
        return File(temp, "application/zip", "Vaikunth Desk User Manuals.zip");
    }
}
