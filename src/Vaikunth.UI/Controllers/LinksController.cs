using Microsoft.Extensions.Logging;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.UI.Controllers;

/// <summary>
/// Linked data (/links): Workbook, Pages and Slides read a shared Google Sheet / Doc, OneDrive or SharePoint file,
/// or any public .csv / .xlsx / .docx address, and refresh it later. The server fetches the file, never the browser,
/// so no sign-in or cookie of the person's goes to the other site.
/// </summary>
[Authorize]
[Route("links")]
public sealed class LinksController(ILogger<LinksController> log) : Controller
{
    [HttpGet("fetch")]
    public async Task<IActionResult> Fetch(string url, string? sheet, bool all, CancellationToken ct)
    {
        try
        {
            var data = await LinkReader.ReadAsync(url, sheet, all, ct);
            return Json(new { ok = true, data });
        }
        catch (LinkException x) { return Json(new { ok = false, error = x.Message }); }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested) { return Json(new { ok = false, error = "The other site took too long to answer." }); }
        catch (HttpRequestException x) when (x.InnerException is LinkException l) { return Json(new { ok = false, error = l.Message }); }
        catch (HttpRequestException) { return Json(new { ok = false, error = "Couldn't reach that address. Check the link." }); }
        catch (System.Net.Sockets.SocketException) { return Json(new { ok = false, error = "Couldn't find that address. Check the link." }); }
        catch (Exception x) when (x is InvalidDataException or DocumentFormat.OpenXml.Packaging.OpenXmlPackageException or FormatException)
        {
            log.LogInformation(x, "Linked file couldn't be read");
            return Json(new { ok = false, error = "That file couldn't be read. It may be damaged or protected with a password." });
        }
    }
}
