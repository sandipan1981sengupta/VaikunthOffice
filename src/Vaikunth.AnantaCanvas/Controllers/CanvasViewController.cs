using System.Collections.Concurrent;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;

namespace Vaikunth.AnantaCanvas.Controllers;

/// <summary>
/// A diagram for anybody who has its link (/canvas/view/…), without signing in. The page only shows the pictures made when the
/// diagram was last saved: no comments, details, names of people or other files. The link stops when its day has passed, when
/// it is stopped in the editor, when the admin switches such links off, or when its maker can no longer open the diagram.
/// </summary>
[AllowAnonymous, Route("canvas/view")]
public sealed class CanvasViewController(IDocumentService documents, IComplianceService store) : Controller
{
    private static readonly ConcurrentDictionary<string, (int N, DateTime From)> Tries = new();

    public static string HashCode(string token, string code) =>
        Convert.ToHexString(Rfc2898DeriveBytes.Pbkdf2(Encoding.UTF8.GetBytes(code.Trim()), Encoding.UTF8.GetBytes("canvas-link:" + token), 100_000, HashAlgorithmName.SHA256, 32));

    [HttpGet("{key}")]
    public Task<IActionResult> Index(string key) => ShowAsync(key, null);

    /// <summary>The code word comes in the body, so it is never part of an address.</summary>
    [HttpPost("{key}"), IgnoreAntiforgeryToken, RequestSizeLimit(4096)]
    public Task<IActionResult> Index(string key, [FromForm] string? code) => ShowAsync(key, code ?? "");

    private async Task<IActionResult> ShowAsync(string key, string? code)
    {
        Response.Headers.CacheControl = "no-store"; Response.Headers["Referrer-Policy"] = "no-referrer"; Response.Headers["X-Robots-Tag"] = "noindex, nofollow"; Response.Headers["X-Content-Type-Options"] = "nosniff";
        if (key.Length != 64 || !Guid.TryParseExact(key[..32], "N", out var tenant)) return Gone();
        var json = await store.GetSettingAsync(tenant, "canvas.links"); CanvasTeamController.LinkBook? book = null;
        try { if (!string.IsNullOrEmpty(json)) book = JsonSerializer.Deserialize<CanvasTeamController.LinkBook>(json, JsonSerializerOptions.Web); } catch (JsonException) { }
        var token = Encoding.ASCII.GetBytes(key[32..]);
        var link = book is null || book.Off ? null : book.Links.FirstOrDefault(l => CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(l.Token), token));
        if (link is null || link.Until < DateTime.UtcNow) return Gone();
        if (link.Code is not null)
        {
            var now = DateTime.UtcNow; var t = Tries.GetValueOrDefault(link.Token); if (now - t.From > TimeSpan.FromMinutes(10)) t = (0, now);
            if (t.N >= 10) return Page(link, "Too many tries", Ask("There were too many tries. Wait ten minutes, then try again.", false), 429);
            if (code is null) return Page(link, "Code word", Ask(null, true), 200);
            if (!CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(HashCode(link.Token, code)), Encoding.ASCII.GetBytes(link.Code))) { Tries[link.Token] = (t.N + 1, t.From); return Page(link, "Code word", Ask("That isn't the right code word.", true), 200); }
            Tries.TryRemove(link.Token, out _);
        }
        var d = await documents.GetAsync(tenant, link.ById, link.Doc); if (d is null || d.App != SuiteApp.Canvas) return Gone();
        var pages = new List<(string Id, string Name, string Svg)>();
        try
        {
            using var doc = JsonDocument.Parse(string.IsNullOrEmpty(d.Content) ? "{}" : d.Content); var root = doc.RootElement;
            if (root.TryGetProperty("pages", out var ps) && ps.ValueKind == JsonValueKind.Array && root.TryGetProperty("svg", out var svg) && svg.ValueKind == JsonValueKind.Object)
                foreach (var p in ps.EnumerateArray())
                {
                    if (p.TryGetProperty("back", out var b) && b.ValueKind is JsonValueKind.True or JsonValueKind.Number) continue;
                    var id = p.TryGetProperty("id", out var i) ? i.GetString() ?? "" : ""; if (svg.TryGetProperty(id, out var v) && v.GetString() is { Length: > 0 } s) pages.Add((id, p.TryGetProperty("name", out var n) ? n.GetString() ?? "" : "", s));
                }
        }
        catch (JsonException) { return Gone(); }
        var title = WebUtility.HtmlEncode(d.Title); var h = new StringBuilder();
        h.Append("<header><b>").Append(title).Append("</b><span id='n'></span><button id='o' aria-label='Smaller'>−</button><button id='f' aria-label='Whole page'>⤢</button><button id='i' aria-label='Larger'>+</button></header>");
        if (pages.Count > 1) { h.Append("<nav>"); for (var k = 0; k < pages.Count; k++) h.Append($"<button data-p='{k}'{(k == 0 ? " class='on'" : "")}>").Append(WebUtility.HtmlEncode(pages[k].Name)).Append("</button>"); h.Append("</nav>"); }
        h.Append("<main>"); for (var k = 0; k < pages.Count; k++) h.Append($"<section{(k == 0 ? "" : " hidden")}>").Append(pages[k].Svg).Append("</section>");
        if (pages.Count == 0) h.Append("<p class='no'>This diagram has nothing to show yet.</p>");
        return Page(link, d.Title, h.Append("</main>").ToString(), 200, true);
    }

    private static string Ask(string? why, bool form) => "<main class='c'><form method='post'><h1>" + (form ? "This diagram asks for a code word" : "Please wait") + "</h1>" + (why is null ? "" : "<p>" + why + "</p>") + (form ? "<input name='code' type='password' autocomplete='off' autofocus maxlength='100' aria-label='Code word'><button>Open</button>" : "") + "</form></main>";
    private IActionResult Gone() => Page(null, "Not here", "<main class='c'><form><h1>This link no longer works</h1><p>It was stopped, or its last day has passed. Ask the person who sent it for a new one.</p></form></main>", 404);

    /// <summary>Only our own little script may run on this page, whatever the pictures hold.</summary>
    private ContentResult Page(CanvasTeamController.PublicLink? link, string title, string body, int status, bool script = false)
    {
        var nonce = Convert.ToHexString(RandomNumberGenerator.GetBytes(12));
        Response.Headers.ContentSecurityPolicy = $"default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src 'self'; form-action 'self'; base-uri 'none'; script-src 'nonce-{nonce}'; frame-ancestors {(link is { Embed: true } ? "*" : "'none'")}";
        if (link is not { Embed: true }) Response.Headers.XFrameOptions = "DENY";
        return new ContentResult { StatusCode = status, ContentType = "text/html; charset=utf-8", Content = "<!DOCTYPE html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><meta name='robots' content='noindex'><title>" + WebUtility.HtmlEncode(title) + "</title><style>" + Css + "</style></head><body>" + body + (script ? $"<script nonce='{nonce}'>" + Js + "</script>" : "") + "</body></html>" };
    }

    private const string Css = "*{box-sizing:border-box}html,body{height:100%}body{margin:0;display:flex;flex-direction:column;font:15px Inter,'Segoe UI',system-ui,sans-serif;background:#EEF1F9;color:#1B2145}header{display:flex;gap:8px;align-items:center;padding:10px 16px;background:linear-gradient(90deg,#0C1230,#171E3D 45%,#303C70);color:#fff}header b{margin-right:auto;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}button{height:36px;min-width:40px;border:0;border-radius:9px;font:inherit;cursor:pointer;background:rgba(255,255,255,.16);color:#fff}nav{display:flex;gap:6px;padding:8px 16px;background:#fff;border-bottom:1px solid #DDE2F1;overflow-x:auto}nav button{background:#EEF1F9;color:#1B2145;padding:0 14px;white-space:nowrap}nav .on{background:#303C70;color:#fff}main{flex:1;min-height:0;position:relative}section{position:absolute;inset:0;overflow:auto;padding:16px;touch-action:pan-x pan-y}section svg{display:block;margin:auto;max-width:none}[hidden]{display:none!important}.c{display:flex;align-items:center;justify-content:center;padding:20px}form{background:#fff;border-radius:16px;padding:28px;max-width:420px;width:100%;box-shadow:0 10px 40px rgba(23,30,61,.14)}h1{font-size:19px;margin:0 0 10px}p{margin:0 0 14px;color:#555E86}input{width:100%;height:42px;border:1px solid #C9D0E8;border-radius:10px;padding:0 12px;font:inherit;margin-bottom:12px}form button{background:#303C70;width:100%}.no{padding:30px;text-align:center}[data-go]{cursor:pointer}";
    private const string Js = "(function(){var S=[].slice.call(document.querySelectorAll('section')),B=[].slice.call(document.querySelectorAll('nav button')),z=0,at=0;function box(v){var b=(v.getAttribute('viewBox')||'0 0 1000 700').split(/[ ,]+/);return[+b[2],+b[3]]}function fit(){var s=S[at],v=s&&s.querySelector('svg');if(!v)return 1;var b=box(v);return Math.min((s.clientWidth-32)/b[0],(s.clientHeight-32)/b[1])}function put(){var s=S[at],v=s&&s.querySelector('svg');if(!v)return;var b=box(v),k=z||fit();v.setAttribute('width',b[0]*k);v.setAttribute('height',b[1]*k);document.getElementById('n').textContent=Math.round(k*100)+'%'}function show(i){at=i;z=0;S.forEach(function(s,n){s.hidden=n!==i});B.forEach(function(b,n){b.className=n===i?'on':''});put()}B.forEach(function(b,i){b.onclick=function(){show(i)}});function by(k){z=Math.max(.05,Math.min(8,(z||fit())*k));put()}document.getElementById('i').onclick=function(){by(1.25)};document.getElementById('o').onclick=function(){by(.8)};document.getElementById('f').onclick=function(){z=0;put()};window.addEventListener('resize',put);document.addEventListener('wheel',function(e){if(e.ctrlKey){e.preventDefault();by(e.deltaY<0?1.1:.9)}},{passive:false});var d=null;document.addEventListener('mousedown',function(e){var s=e.target.closest('section');if(s)d={s:s,x:e.clientX,y:e.clientY,l:s.scrollLeft,t:s.scrollTop}});document.addEventListener('mousemove',function(e){if(d){d.s.scrollLeft=d.l-(e.clientX-d.x);d.s.scrollTop=d.t-(e.clientY-d.y)}});document.addEventListener('mouseup',function(){d=null});put()})()";
}
