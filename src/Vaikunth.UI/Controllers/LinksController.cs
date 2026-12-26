using Microsoft.Extensions.Logging;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.UI.Controllers;

/// <summary>
/// Linked data (/links): Workbook, Pages and Slides read a shared Google Sheet / Doc, OneDrive or SharePoint file,
/// or any public .csv / .xlsx / .docx address, and refresh it later. The server fetches the file, never the browser,
/// so no sign-in or cookie of the person's goes to the other site.
/// </summary>
[Authorize]
[Route("links")]
public sealed class LinksController(ILogger<LinksController> log, LinkAccounts accounts) : Controller
{
    private Func<string, Task<string?>> Tokens(CancellationToken ct)
    {
        Guid tenant = User.TenantId(), user = User.UserId();
        return provider => accounts.AccessTokenAsync(provider, tenant, user, ct);
    }

    // ------------------------------------------------------------ signed-in links (the person's own Google / Microsoft account)

    /// <summary>Which accounts can be connected on this server, and which this person has connected.</summary>
    [HttpGet("accounts")]
    public async Task<IActionResult> Accounts()
    {
        var mine = await accounts.AccountsAsync(User.TenantId(), User.UserId());
        object One(string name) { var p = accounts.Get(name); mine.TryGetValue(name, out var s); return new { configured = p is not null, connected = p is not null && s is not null, email = s?.Email }; }
        var g = accounts.Get("google");
        return Json(new { ok = true, google = One("google"), microsoft = One("microsoft"), picker = g is null || string.IsNullOrEmpty(g.ApiKey) ? null : new { apiKey = g.ApiKey, appId = g.AppId, clientId = g.ClientId } });
    }

    private string CallbackUrl(string provider) => $"{Request.Scheme}://{Request.Host}/links/signin/{provider}/callback";

    [HttpGet("signin/{provider}")]
    public IActionResult SignIn(string provider)
    {
        var p = accounts.Get(provider);
        if (p is null) return Content("This sign-in isn't set up on the server yet.", "text/plain");
        var state = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(16));
        Response.Cookies.Append("vk_link_state", provider + ":" + state, new Microsoft.AspNetCore.Http.CookieOptions { HttpOnly = true, Secure = Request.IsHttps, SameSite = Microsoft.AspNetCore.Http.SameSiteMode.Lax, Path = "/links", MaxAge = TimeSpan.FromMinutes(15) });
        return Redirect(accounts.AuthorizeUrl(p, CallbackUrl(provider), state));
    }

    [HttpGet("signin/{provider}/callback")]
    public async Task<IActionResult> SignInDone(string provider, string? code, string? state, string? error, CancellationToken ct)
    {
        var p = accounts.Get(provider);
        var expected = Request.Cookies["vk_link_state"];
        Response.Cookies.Delete("vk_link_state", new Microsoft.AspNetCore.Http.CookieOptions { Path = "/links" });
        string? problem = null;
        if (p is null) problem = "This sign-in isn't set up on the server.";
        else if (!string.IsNullOrEmpty(error)) problem = error == "access_denied" ? "The sign-in was cancelled." : "The sign-in didn't finish.";
        else if (string.IsNullOrEmpty(code) || string.IsNullOrEmpty(state) || expected != provider + ":" + state) problem = "The sign-in expired. Try again.";
        else problem = await accounts.ConnectAsync(p, User.TenantId(), User.UserId(), code, CallbackUrl(provider), ct);
        // a small page: tells the window that opened the sign-in, then closes
        var msg = System.Text.Json.JsonSerializer.Serialize(new { type = "vk-link-signin", provider, ok = problem is null, error = problem });
        var html = "<!DOCTYPE html><html><head><meta charset='utf-8'><title>Vaikunth Desk</title></head><body style='font:15px system-ui;padding:32px;color:#223'>" +
                   System.Net.WebUtility.HtmlEncode(problem ?? "Connected. You can close this window.") +
                   "<script>try{if(window.opener){window.opener.postMessage(" + msg.Replace("</", "<\\/") + ",location.origin);}}catch(e){}setTimeout(function(){window.close();},600);</script></body></html>";
        return Content(html, "text/html");
    }

    [HttpPost("signout/{provider}"), ValidateAntiForgeryToken]
    public async Task<IActionResult> SignOutOf(string provider)
    {
        if (provider is not ("google" or "microsoft")) return Json(new { ok = false });
        await accounts.DisconnectAsync(provider, User.TenantId(), User.UserId());
        return Json(new { ok = true });
    }

    /// <summary>A short-lived Google access token for the Drive file picker (the picker runs in the browser).</summary>
    [HttpGet("token/google")]
    public async Task<IActionResult> GoogleToken(CancellationToken ct)
    {
        var t = await accounts.AccessTokenAsync("google", User.TenantId(), User.UserId(), ct);
        return t is null ? Json(new { ok = false, error = "Connect your Google account first." }) : Json(new { ok = true, token = t });
    }

    /// <summary>A Word, PowerPoint or Excel file from the person's computer, read the same way as a link (Open Word file in Pages,
    /// Open PowerPoint file in Slides). The file comes as the request body and is not kept.</summary>
    [HttpPost("open"), ValidateAntiForgeryToken, RequestSizeLimit(OpenMax)]
    public async Task<IActionResult> Open(string? name, CancellationToken ct)
    {
        if (Request.ContentLength > OpenMax) return Json(new { ok = false, error = "Pick a file under 50 MB." });
        using var ms = new MemoryStream();
        await Request.Body.CopyToAsync(ms, ct);
        if (ms.Length == 0) return Json(new { ok = false, error = "That file is empty." });
        if (ms.Length > OpenMax) return Json(new { ok = false, error = "Pick a file under 50 MB." });
        try { return Json(new { ok = true, data = LinkReader.ReadUploaded(ms.ToArray(), name) }); }
        catch (LinkException x) { return Json(new { ok = false, error = x.Message }); }
        catch (Exception x) when (x is InvalidDataException or DocumentFormat.OpenXml.Packaging.OpenXmlPackageException or FormatException or System.IO.FileFormatException)
        {
            log.LogInformation(x, "Uploaded file couldn't be read");
            return Json(new { ok = false, error = "That file couldn't be read. It may be damaged or protected with a password." });
        }
    }
    private const int OpenMax = 50 * 1024 * 1024;

    [HttpGet("fetch")]
    public async Task<IActionResult> Fetch(string url, string? sheet, bool all, CancellationToken ct)
    {
        try
        {
            var data = await LinkReader.ReadAsync(url, sheet, all, Tokens(ct), ct);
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
