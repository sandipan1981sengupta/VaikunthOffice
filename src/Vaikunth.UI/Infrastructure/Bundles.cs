using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Razor.TagHelpers;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using NUglify;

namespace Vaikunth.UI.Infrastructure;

/// <summary>
/// The style and script bundles. Each bundle is one request instead of many: the files are joined in this order,
/// minified (except in Development, so they stay readable while debugging) and cached by the browser for a year;
/// the address carries a hash of the content, so a changed file gives a new address and is fetched again.
/// Paths are as the browser sees them (static web assets of a library are under _content/{Library}/).
/// </summary>
public static class BundleConfig
{
    private const string UI = "_content/Vaikunth.UI/";
    private static readonly string[] ControlNames =
    [
        "modern-table", "modern-input", "modern-dropdown", "modern-dropdown-with-label", "modern-datepicker", "modern-datepicker-with-label",
        "modern-month-year-picker", "modern-radio", "modern-checkbox", "tab-control", "modern-column-chart", "modern-bar-chart",
        "modern-line-chart", "modern-donut-chart"
    ];

    // the modern controls every editor's windows use (the same ones as the workspace pages)
    private static readonly string[] EditorControls = ["modern-input", "modern-dropdown-with-label", "modern-datepicker-with-label", "modern-radio", "modern-checkbox"];

    private static readonly string[] ControlsCss =
    [
        UI + "lib/modern-controls/CSS/flatpickr.min.css", UI + "lib/modern-controls/bootstrap-icon/bootstrap-icons.min.css",
        UI + "css/Theme/controls-theme.css", UI + "css/Theme/flatpickr-theme.css",
        .. EditorControls.Select(n => UI + "css/web-control/" + n + ".css"),
        UI + "css/Theme/vaikunth-controls.css", UI + "css/Theme/vaikunth-controls-dialog.css"
    ];
    private static readonly string[] ControlsJs =
    [
        UI + "lib/modern-controls/JS/jquery-3.7.1.min.js", UI + "lib/modern-controls/JS/flatpickr-v4.6.13.js",
        .. EditorControls.Select(n => UI + "js/web-control/" + n + ".js")
    ];

    public static readonly IReadOnlyDictionary<string, string[]> All = new Dictionary<string, string[]>(StringComparer.OrdinalIgnoreCase)
    {
        // every page: icons and the suite's styles
        ["kesari.css"] = [UI + "css/vk-kesari.css"],
        ["site.css"] = [UI + "lib/font-awesome-4.7.0/css/font-awesome.min.css", UI + "css/vaikunth.css"],
        // every page: toasts, message boxes and the suite script (VK)
        ["site.js"] = [UI + "js/web-control/toast.js", UI + "js/web-control/messagebox.js", UI + "js/vaikunth.js"],
        // the page people open to fill in a form: the same drop-down and date picker as in the apps
        ["form.css"] = [.. ControlsCss, UI + "css/vk-fields.css", UI + "css/public-page.css"],
        ["form.js"] = [.. ControlsJs, UI + "js/vk-fields.js"],
        // the six editors, after the app's own files: phone screens
        ["suite.css"] = [UI + "css/vk-forms.css", UI + "css/vk-suite.css", UI + "css/vk-phone.css"],
        ["suite.js"] = [UI + "js/vk-forms.js", UI + "js/vk-diff.js", UI + "js/vk-suite.js", UI + "js/vk-phone.js", UI + "js/vk-lang.js"],
        // the workspace pages (super admin): the frame and the ShankhNaad controls
        ["workspace.css"] =
        [
            UI + "css/workspace.css", UI + "css/workspace-phone.css", UI + "css/vk-fields.css",
            UI + "lib/modern-controls/CSS/flatpickr.min.css", UI + "lib/modern-controls/CSS/flatpickr-monthSelect-4.6.13.css",
            UI + "lib/modern-controls/bootstrap-icon/bootstrap-icons.min.css",
            UI + "css/Theme/controls-theme.css", UI + "css/Theme/flatpickr-theme.css",
            .. ControlNames.Append("cee-group-box-modern").Select(n => UI + "css/web-control/" + n + ".css"),
            UI + "css/web-control/messagebox.css",
            UI + "css/Theme/vaikunth-controls.css", UI + "css/Theme/vaikunth-controls-dialog.css", UI + "css/vk-forms.css", UI + "css/compliance.css"
        ],
        ["workspace.js"] =
        [
            UI + "lib/modern-controls/JS/jquery-3.7.1.min.js", UI + "lib/modern-controls/JS/flatpickr-v4.6.13.js",
            UI + "lib/modern-controls/JS/flatpickr-monthSelect-4.6.13.js", UI + "lib/modern-controls/JS/Chart.js-v4.5.1.js",
            .. ControlNames.Select(n => UI + "js/web-control/" + n + ".js"),
            UI + "js/web-control/toast.js", UI + "js/web-control/messagebox.js", UI + "js/vaikunth.js", UI + "js/vk-fields.js", UI + "js/vk-forms.js", UI + "js/workspace.js", UI + "js/ajax-panel.js", UI + "js/vk-lang.js"
        ],
        // each workspace page's own script (small, cached on its own so the big workspace.js stays shared)
        ["home.js"] = [UI + "js/home.js"],
        ["team.js"] = [UI + "js/team.js"],
        ["compliance.js"] = [UI + "js/compliance.js"],
        ["admin.js"] = [UI + "js/admin.js"],
        // Smart tools (/smart): the workbook engine works out formulas, the rest is js/smart
        ["smart.css"] = [UI + "css/suite-pages.css", UI + "css/smart.css"],
        ["smart.js"] = [UI + "js/vk-speech.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-engine.js", .. new[] { "core", "files", "bills", "tender", "pay", "letters", "talk" }.Select(n => UI + $"js/smart/smart-{n}.js"), UI + "js/smart/smart.js"],
        // each editor: the shared editor styles + the app's own, and the app's script
        ["pages.css"] = [.. ControlsCss, UI + "css/vk-fields.css", UI + "css/vk-a11y.css", UI + "css/vk-comply.css", UI + "css/vk-links.css", UI + "css/editor.css", UI + "css/web-control/messagebox.css", "_content/Vaikunth.AksharaPages/css/pages.css", "_content/Vaikunth.AksharaPages/css/pages-suite.css"],
        ["pages.js"] = [.. ControlsJs, UI + "js/vk-fields.js", UI + "js/vk-speech.js", UI + "js/vk-a11y.js", UI + "js/vk-art.js", UI + "js/vk-fontpick.js", UI + "js/vk-colors.js", UI + "js/vk-shapes.js", "_content/Vaikunth.AksharaPages/js/pages.js", "_content/Vaikunth.AksharaPages/js/pages-insert.js", "_content/Vaikunth.AksharaPages/js/pages-review.js", "_content/Vaikunth.AksharaPages/js/pages-flow.js", "_content/Vaikunth.AksharaPages/js/pages-home.js", "_content/Vaikunth.AksharaPages/js/pages-design.js", "_content/Vaikunth.AksharaPages/js/pages-objects.js", "_content/Vaikunth.AksharaPages/js/pages-mail.js", "_content/Vaikunth.AksharaPages/js/pages-info.js", "_content/Vaikunth.AksharaPages/js/pages-new.js", "_content/Vaikunth.AksharaPages/js/pages-tools.js", "_content/Vaikunth.AksharaPages/js/pages-word.js", "_content/Vaikunth.AksharaPages/js/pages-gallery.js", "_content/Vaikunth.AksharaPages/js/pages-chart.js", "_content/Vaikunth.AksharaPages/js/pages-artcolor.js", "_content/Vaikunth.AksharaPages/js/pages-styles.js", "_content/Vaikunth.AksharaPages/js/pages-pro.js", "_content/Vaikunth.AksharaPages/js/pages-verbs.js", "_content/Vaikunth.AksharaPages/js/pages-grammar.js", "_content/Vaikunth.AksharaPages/js/pages-clauses.js", "_content/Vaikunth.AksharaPages/js/pages-suite.js", "_content/Vaikunth.AksharaPages/js/pages-canvas.js", UI + "js/vk-comply.js", UI + "js/vk-addins.js", UI + "js/vk-links.js", UI + "js/vk-live.js"],
        ["workbook.css"] = [.. ControlsCss, UI + "css/vk-fields.css", UI + "css/vk-a11y.css", UI + "css/vk-comply.css", UI + "css/vk-links.css", UI + "css/vk-eq.css", UI + "css/editor.css", UI + "css/web-control/messagebox.css", "_content/Vaikunth.HrishikeshaWorkbook/css/workbook.css", "_content/Vaikunth.HrishikeshaWorkbook/css/workbook-suite.css"],
        ["workbook.js"] = [.. ControlsJs, UI + "js/vk-fields.js", UI + "js/vk-speech.js", UI + "js/vk-a11y.js", UI + "js/vk-eq.js", UI + "js/vk-art.js", UI + "js/vk-fontpick.js", UI + "js/vk-colors.js", UI + "js/vk-shapes.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-engine.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-fns.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-fns2.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-cmds.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-more.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-office.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-pivot.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-tools.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-info.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-insert.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-new.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-look.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-gallery.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-analyze.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-xport.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-query.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-model.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-layout.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-big.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-pro.js", UI + "js/vk-comply.js", UI + "js/vk-addins.js", UI + "js/vk-links.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-forms.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-suite.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-ask.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-tabs.js", "_content/Vaikunth.HrishikeshaWorkbook/js/workbook-guard.js"],
        ["slides.css"] = [.. ControlsCss, UI + "css/vk-fields.css", UI + "css/vk-a11y.css", UI + "css/vk-comply.css", UI + "css/vk-links.css", UI + "css/vk-eq.css", UI + "css/editor.css", UI + "css/web-control/messagebox.css", "_content/Vaikunth.VishwaroopaSlides/css/slides.css", "_content/Vaikunth.VishwaroopaSlides/css/slides-suite.css"],
        ["slides.js"] = [.. ControlsJs, UI + "js/vk-fields.js", UI + "js/vk-speech.js", UI + "js/vk-a11y.js", UI + "js/vk-eq.js", UI + "js/vk-art.js", UI + "js/vk-fontpick.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-themes.js", "_content/Vaikunth.VishwaroopaSlides/js/slides.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-cmds.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-show.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-more.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-home.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-fx.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-ruler.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-smart.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-record.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-design.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-place.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-colors.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-shapefx.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-format.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-picture.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-table.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-chart.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-media.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-master.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-zoom.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-merge.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-info.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-3d.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-extras.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-coauthor.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-new.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-word.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-pro.js", UI + "js/vk-comply.js", UI + "js/vk-addins.js", UI + "js/vk-links.js", UI + "js/vk-live.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-suite.js", "_content/Vaikunth.VishwaroopaSlides/js/slides-canvas.js"],
        ["reader.css"] =
        [
            UI + "css/vk-fields.css", UI + "css/editor.css", UI + "css/web-control/messagebox.css",
            // the suite's modern controls (modern-input, modern-dropdown-with-label, modern-datepicker-with-label, modern-radio, modern-checkbox)
            UI + "lib/modern-controls/CSS/flatpickr.min.css", UI + "lib/modern-controls/bootstrap-icon/bootstrap-icons.min.css",
            UI + "css/Theme/controls-theme.css", UI + "css/Theme/flatpickr-theme.css",
            .. EditorControls.Select(n => UI + "css/web-control/" + n + ".css"),
            UI + "css/Theme/vaikunth-controls.css", UI + "css/Theme/vaikunth-controls-dialog.css", UI + "css/vk-forms.css", "_content/Vaikunth.ShashvataReader/css/reader.css", "_content/Vaikunth.ShashvataReader/css/reader-suite.css", "_content/Vaikunth.ShashvataReader/css/reader-gist.css"
        ],
        // pdf.js's worker (pdf.worker.min.js) is started by pdf.js itself, so it stays a file of its own
        ["reader.js"] =
        [
            UI + "lib/modern-controls/JS/jquery-3.7.1.min.js", UI + "lib/modern-controls/JS/flatpickr-v4.6.13.js",
            .. EditorControls.Select(n => UI + "js/web-control/" + n + ".js"),
            UI + "js/vk-fields.js", UI + "js/vk-forms.js", "_content/Vaikunth.ShashvataReader/lib/pdfjs/pdf.min.js", "_content/Vaikunth.ShashvataReader/js/reader.js", "_content/Vaikunth.ShashvataReader/js/reader-tools.js", "_content/Vaikunth.ShashvataReader/js/reader-pro.js", "_content/Vaikunth.ShashvataReader/js/reader-suite.js", "_content/Vaikunth.ShashvataReader/js/reader-gist.js"
        ],
        // Dhruva Planner uses the same modern controls as the reader (input, dropdown, date picker, checkbox) in its windows
        ["planner.css"] =
        [
            UI + "css/vk-fields.css", UI + "css/editor.css", UI + "css/web-control/messagebox.css",
            UI + "lib/modern-controls/CSS/flatpickr.min.css", UI + "lib/modern-controls/bootstrap-icon/bootstrap-icons.min.css",
            UI + "css/Theme/controls-theme.css", UI + "css/Theme/flatpickr-theme.css",
            .. EditorControls.Select(n => UI + "css/web-control/" + n + ".css"),
            UI + "css/Theme/vaikunth-controls.css", UI + "css/Theme/vaikunth-controls-dialog.css", UI + "css/vk-forms.css", "_content/Vaikunth.DhruvaPlanner/css/planner.css", "_content/Vaikunth.DhruvaPlanner/css/planner-phone.css"
        ],
        // planner-core.js first (the plan and the scheduler), planner.js (views and the task window), then the views that hook into it
        ["planner.js"] =
        [
            UI + "lib/modern-controls/JS/jquery-3.7.1.min.js", UI + "lib/modern-controls/JS/flatpickr-v4.6.13.js",
            .. EditorControls.Select(n => UI + "js/web-control/" + n + ".js"),
            UI + "js/vk-fields.js", UI + "js/vk-forms.js",
            "_content/Vaikunth.DhruvaPlanner/js/planner-core.js", "_content/Vaikunth.DhruvaPlanner/js/planner.js", "_content/Vaikunth.DhruvaPlanner/js/planner-gantt.js",
            "_content/Vaikunth.DhruvaPlanner/js/planner-agile.js", "_content/Vaikunth.DhruvaPlanner/js/planner-views.js", "_content/Vaikunth.DhruvaPlanner/js/planner-io.js",
            "_content/Vaikunth.DhruvaPlanner/js/planner-pro.js", "_content/Vaikunth.DhruvaPlanner/js/planner-smart.js", "_content/Vaikunth.DhruvaPlanner/js/planner-suite.js", "_content/Vaikunth.DhruvaPlanner/js/planner-mpp.js", "_content/Vaikunth.DhruvaPlanner/js/planner-grid.js", "_content/Vaikunth.DhruvaPlanner/js/planner-ready.js", "_content/Vaikunth.DhruvaPlanner/js/planner-phone.js"
        ],
        // Ananta Canvas (diagrams): canvas-core.js first (shapes, lines, drawing), then the editor and what hooks into it
        ["canvas.css"] = [.. ControlsCss, UI + "css/vk-fields.css", UI + "css/editor.css", UI + "css/web-control/messagebox.css", "_content/Vaikunth.AnantaCanvas/css/canvas.css"],
        ["canvas.js"] =
        [
            .. ControlsJs, UI + "js/vk-fields.js", UI + "js/vk-fontpick.js", UI + "js/vk-colors.js",
            "_content/Vaikunth.AnantaCanvas/js/canvas-paint.js", "_content/Vaikunth.AnantaCanvas/js/canvas-core.js", "_content/Vaikunth.AnantaCanvas/js/canvas-shapes.js", "_content/Vaikunth.AnantaCanvas/js/canvas-more.js", "_content/Vaikunth.AnantaCanvas/js/canvas-more2.js", "_content/Vaikunth.AnantaCanvas/js/canvas-more3.js", "_content/Vaikunth.AnantaCanvas/js/canvas-layout.js", "_content/Vaikunth.AnantaCanvas/js/canvas.js", "_content/Vaikunth.AnantaCanvas/js/canvas-panels.js", "_content/Vaikunth.AnantaCanvas/js/canvas-tools.js", "_content/Vaikunth.AnantaCanvas/js/canvas-exact.js", "_content/Vaikunth.AnantaCanvas/js/canvas-draft.js",
            "_content/Vaikunth.AnantaCanvas/js/canvas-kinds.js", "_content/Vaikunth.AnantaCanvas/js/canvas-smart.js", "_content/Vaikunth.AnantaCanvas/js/canvas-data.js", "_content/Vaikunth.AnantaCanvas/js/canvas-data2.js", "_content/Vaikunth.AnantaCanvas/js/canvas-care.js", "_content/Vaikunth.AnantaCanvas/js/canvas-team.js", "_content/Vaikunth.AnantaCanvas/js/canvas-3d.js", "_content/Vaikunth.AnantaCanvas/js/canvas-film.js", "_content/Vaikunth.AnantaCanvas/js/canvas-photo.js", "_content/Vaikunth.AnantaCanvas/js/canvas-io.js", "_content/Vaikunth.AnantaCanvas/js/canvas-cad.js", "_content/Vaikunth.AnantaCanvas/js/canvas-live.js", "_content/Vaikunth.AnantaCanvas/js/canvas-off.js"
        ],
        // calendar and mail live in the workspace, so they only add their own file to workspace.css / workspace.js
        ["days.css"] = ["_content/Vaikunth.VaijayantiDays/css/days.css"],
        ["days.js"] = ["_content/Vaikunth.VaijayantiDays/js/days.js"],
        ["inbox.css"] = ["_content/Vaikunth.SudarshanaInbox/css/inbox.css"],
        ["inbox.js"] = ["_content/Vaikunth.SudarshanaInbox/js/inbox.js"],
    };
}

/// <summary>Builds the bundles from the files on disk and keeps them in memory until a file changes.</summary>
public sealed class BundleService
{
    private sealed record Built(string Signature, byte[] Body, string Hash);

    private readonly IWebHostEnvironment _env;
    private readonly ILogger<BundleService> _log;
    private readonly ConcurrentDictionary<string, Built> _cache = new(StringComparer.OrdinalIgnoreCase);
    private readonly bool _minify;

    public BundleService(IWebHostEnvironment env, ILogger<BundleService> log)
    {
        _env = env;
        _log = log;
        _minify = !env.IsDevelopment();
    }

    /// <summary>The bundle's content and its hash, or null when there is no such bundle.</summary>
    public (byte[] Body, string Hash)? Get(string name)
    {
        if (!BundleConfig.All.TryGetValue(name, out var files)) return null;
        var provider = _env.WebRootFileProvider;
        var infos = files.Select(f => (Path: f, Info: provider.GetFileInfo(f))).ToList();
        var signature = string.Join("|", infos.Select(i => i.Info.Exists ? $"{i.Info.LastModified.Ticks}:{i.Info.Length}" : "missing"));
        if (_cache.TryGetValue(name, out var hit) && hit.Signature == signature) return (hit.Body, hit.Hash);

        var isCss = name.EndsWith(".css", StringComparison.OrdinalIgnoreCase);
        var sb = new StringBuilder();
        foreach (var (path, info) in infos)
        {
            if (!info.Exists) { _log.LogWarning("Bundle {Bundle}: {File} is missing.", name, path); continue; }
            string text;
            using (var stream = info.CreateReadStream())
            using (var reader = new StreamReader(stream)) text = reader.ReadToEnd();
            if (isCss) text = RebaseUrls(text, path);
            if (_minify && !path.Contains(".min.", StringComparison.OrdinalIgnoreCase)) text = Minify(text, isCss, path);
            sb.Append("/* ").Append(Path.GetFileName(path)).Append(" */\n").Append(text);
            sb.Append(isCss ? "\n" : "\n;\n");
        }
        var body = Encoding.UTF8.GetBytes(sb.ToString());
        var hash = Convert.ToHexString(SHA256.HashData(body))[..12].ToLowerInvariant();
        _cache[name] = new Built(signature, body, hash);
        return (body, hash);
    }

    public string? Hash(string name) => Get(name)?.Hash;

    private string Minify(string text, bool css, string path)
    {
        try
        {
            var result = css ? Uglify.Css(text) : Uglify.Js(text);
            if (!result.HasErrors && !string.IsNullOrEmpty(result.Code)) return result.Code;
            _log.LogWarning("Bundle file {File} could not be minified ({Error}); it is used as it is.", path, result.Errors.FirstOrDefault()?.ToString());
        }
        catch (Exception ex) { _log.LogWarning(ex, "Bundle file {File} could not be minified; it is used as it is.", path); }
        return text;
    }

    /// <summary>A stylesheet's url(fonts/x.woff2) is relative to its own folder; in a bundle served from /bundles/ it must start at the site root.</summary>
    private static string RebaseUrls(string css, string path)
    {
        var folder = "/" + path[..(path.LastIndexOf('/') + 1)];
        return Regex.Replace(css, @"url\(\s*(['""]?)(?!data:|https?:|//|/|#)([^'"")]+)\1\s*\)", m =>
        {
            var rel = m.Groups[2].Value.Trim();
            var parts = new List<string>(folder.Trim('/').Split('/', StringSplitOptions.RemoveEmptyEntries));
            foreach (var seg in rel.Split('/'))
            {
                if (seg == "..") { if (parts.Count > 0) parts.RemoveAt(parts.Count - 1); }
                else if (seg != ".") parts.Add(seg);
            }
            return $"url('/{string.Join('/', parts)}')";
        });
    }
}

public static class BundleEndpoints
{
    public static IServiceCollection AddVaikunthBundles(this IServiceCollection services) => services.AddSingleton<BundleService>();

    /// <summary>GET /bundles/site.css?v=hash, /bundles/workspace.js?v=hash ...</summary>
    public static void MapVaikunthBundles(this IEndpointRouteBuilder app)
    {
        app.MapGet("/bundles/{name}", (string name, HttpContext ctx, BundleService bundles) =>
        {
            if (bundles.Get(name) is not var (body, hash)) return Results.NotFound();
            var etag = $"\"{hash}\"";
            ctx.Response.Headers.ETag = etag;
            ctx.Response.Headers.CacheControl = ctx.Request.Query["v"] == hash ? "public, max-age=31536000, immutable" : "no-cache";
            if (ctx.Request.Headers.IfNoneMatch == etag) return Results.StatusCode(StatusCodes.Status304NotModified);
            var type = name.EndsWith(".css", StringComparison.OrdinalIgnoreCase) ? "text/css; charset=utf-8" : "text/javascript; charset=utf-8";
            return Results.Bytes(body, type);
        }).AllowAnonymous();
    }
}

/// <summary>&lt;vk-bundle name="site.css" /&gt; → one &lt;link&gt; or &lt;script&gt; with the bundle's current hash.</summary>
[HtmlTargetElement("vk-bundle", TagStructure = TagStructure.WithoutEndTag)]
public sealed class VkBundleTagHelper : TagHelper
{
    private readonly BundleService _bundles;
    public VkBundleTagHelper(BundleService bundles) => _bundles = bundles;

    public string Name { get; set; } = "";

    public override void Process(TagHelperContext context, TagHelperOutput output)
    {
        var url = $"/bundles/{Name}?v={_bundles.Hash(Name) ?? "0"}";
        output.TagMode = TagMode.StartTagAndEndTag;
        if (Name.EndsWith(".css", StringComparison.OrdinalIgnoreCase))
        {
            output.TagName = "link";
            output.TagMode = TagMode.SelfClosing;
            output.Attributes.SetAttribute("rel", "stylesheet");
            output.Attributes.SetAttribute("href", url);
        }
        else
        {
            output.TagName = "script";
            output.Attributes.SetAttribute("src", url);
        }
    }
}
