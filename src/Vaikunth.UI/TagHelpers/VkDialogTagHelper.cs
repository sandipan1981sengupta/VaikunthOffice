using Microsoft.AspNetCore.Razor.TagHelpers;
using static Vaikunth.UI.TagHelpers.VkHtml;

namespace Vaikunth.UI.TagHelpers;

/// <summary>
/// A modal &lt;dialog&gt; with a title, body and buttons. Open with document.getElementById(id).showModal()
/// or with any element that has data-open-dialog="id".
///   &lt;vk-dialog id="shareDialog" title="Share" icon="share-alt" ok-text="Send" ok-cmd="shareSend"&gt;...body...&lt;/vk-dialog&gt;
/// Set Action="/admin/create" to make the dialog a real form that posts there (put @Html.AntiForgeryToken() in the body);
/// the OK button then submits it, and Close / × just close it.
/// </summary>
[HtmlTargetElement("vk-dialog")]
public sealed class VkDialogTagHelper(Vaikunth.UI.Infrastructure.CurrentApp current) : TagHelper
{
    /// <summary>The split glass window: a panel in the app's colour on the left (app icon, name and a tip), the form on the right.
    /// On by default; Split="false" keeps the single-column window.</summary>
    public bool Split { get; set; } = true;
    /// <summary>A short tip in the coloured panel. Defaults to how to close and move the window.</summary>
    public string? Tip { get; set; }
    public string Id { get; set; } = "";
    public string Title { get; set; } = "";
    /// <summary>A short line under the title.</summary>
    public string? Subtitle { get; set; }
    /// <summary>Icon on the OK button, e.g. "check".</summary>
    public string? OkIcon { get; set; }
    /// <summary>"danger" makes the OK button red (delete).</summary>
    public string? OkTone { get; set; }
    public string? OkId { get; set; }
    public string? Icon { get; set; }
    public string? OkText { get; set; }
    public string? OkCmd { get; set; }
    public string CancelText { get; set; } = "Close";
    public string Width { get; set; } = "460px";
    public string? Action { get; set; }
    /// <summary>"multipart/form-data" when the dialog uploads a file.</summary>
    public string? Enctype { get; set; }
    /// <summary>Extra classes on the window (e.g. "vk-ev-view").</summary>
    public string? CssClass { get; set; }
    /// <summary>Ids for parts that a page script fills in (title, subtitle, body, footer, a colour band above the title).</summary>
    public string? TitleId { get; set; }
    public string? SubtitleId { get; set; }
    public string? BodyId { get; set; }
    public string? FootId { get; set; }
    public string? BandId { get; set; }
    /// <summary>The × runs this command instead of just closing (e.g. "ask before closing a draft").</summary>
    public string? CloseCmd { get; set; }
    /// <summary>aria-labelledby for the window.</summary>
    public string? LabelledBy { get; set; }

    const string FootOpen = "<!--vk-dialog-foot-->", FootClose = "<!--/vk-dialog-foot-->", HeadOpen = "<!--vk-dialog-hero-->", HeadClose = "<!--/vk-dialog-hero-->";
    /// <summary>Takes a part that a child tag helper marked out of the body.</summary>
    static string? Cut(ref string body, string open, string close)
    {
        var i = body.IndexOf(open, StringComparison.Ordinal); if (i < 0) return null;
        var j = body.IndexOf(close, i, StringComparison.Ordinal); if (j < 0) return null;
        var part = body.Substring(i + open.Length, j - i - open.Length);
        body = body.Remove(i, j + close.Length - i);
        return part;
    }

    public override async Task ProcessAsync(TagHelperContext context, TagHelperOutput output)
    {
        var body = (await output.GetChildContentAsync()).GetContent();
        var customFoot = Cut(ref body, FootOpen, FootClose);
        var hero = Cut(ref body, HeadOpen, HeadClose);
        output.TagName = "dialog";
        output.Attributes.SetAttribute("id", Id);
        var split = Split && hero is null;
        output.Attributes.SetAttribute("class", "vk-dialog" + (split ? " vk-split" : "") + (string.IsNullOrEmpty(CssClass) ? "" : " " + CssClass));
        if (!string.IsNullOrEmpty(LabelledBy)) output.Attributes.SetAttribute("aria-labelledby", LabelledBy);
        output.Attributes.SetAttribute("style", (split ? $"width:min(calc({Width} + 232px), calc(100vw - 32px))" : $"width:min({Width}, calc(100vw - 32px))") + $";--app:{current.Info.Color};--app-tint:{current.Info.Tint}");
        var posts = !string.IsNullOrEmpty(Action);
        var ok = string.IsNullOrEmpty(OkText) ? "" : posts
            ? $"<button type='submit' class='vk-btn {(OkTone == "danger" ? "vk-btn-danger" : "vk-btn-primary")}'{(OkId is null ? "" : $" id='{E(OkId)}'")}>{(OkIcon is null ? "" : $"<i class='{Fa(OkIcon)}'></i> ")}{E(OkText)}</button>"
            : $"<button type='button' class='vk-btn {(OkTone == "danger" ? "vk-btn-danger" : "vk-btn-primary")}' data-cmd='{E(OkCmd)}'{(OkId is null ? "" : $" id='{E(OkId)}'")}>{(OkIcon is null ? "" : $"<i class='{Fa(OkIcon)}'></i> ")}{E(OkText)}</button>";
        var close = posts ? " formmethod='dialog' formnovalidate" : "";
        var x = string.IsNullOrEmpty(CloseCmd)
            ? $"<button class=\"vk-dialog-x\" value=\"cancel\" aria-label=\"Close\" title=\"Close (Esc)\"{close}><i class=\"fa fa-times\"></i></button>"
            : $"<button type=\"button\" class=\"vk-dialog-x\" data-cmd=\"{E(CloseCmd)}\" aria-label=\"Close\" title=\"Close (Esc)\"><i class=\"fa fa-times\"></i></button>";
        string Id1(string? id) => string.IsNullOrEmpty(id) ? "" : $" id=\"{E(id)}\"";
        var head = hero is not null
            ? $"<div class=\"vk-about-head\">{x}{hero}</div>"
            : $"""
                <div class="vk-dialog-head">
                    {(Icon is null ? "" : $"<span class='vk-dialog-ic'><i class='{Fa(Icon)}'></i></span>")}
                    <div class="vk-dialog-titles"><h3{Id1(TitleId)}>{E(Title)}</h3>{(Subtitle is null && SubtitleId is null ? "" : $"<p class='vk-dialog-sub'{Id1(SubtitleId)}>{E(Subtitle ?? "")}</p>")}</div>
                    {x}
                </div>
              """;
        var foot = customFoot is not null
            ? $"<div class=\"vk-dialog-foot\"{Id1(FootId)}>{customFoot}</div>"
            : $"""
                <div class="vk-dialog-foot"{Id1(FootId)}>
                    <span class="vk-dialog-hint"><kbd>Esc</kbd> closes</span>
                    <button class="vk-btn vk-btn-light" value="cancel"{close}>{E(CancelText)}</button>
                    {ok}
                </div>
              """;
        var app = current.Info;
        var side = !split ? "" : $"""
            <aside class="vk-dlg-side" aria-hidden="true">
                <span class="vk-dlg-side-ic"><img src="{E(app.IconUrl)}" alt="" /></span>
                <small class="vk-dlg-side-eb">{(current.IsSuite ? "Your office suite" : "Vaikunth Desk")}</small>
                <b class="vk-dlg-side-name">{E(app.Name)}</b>
                {(Icon is null ? "" : $"<i class='vk-dlg-side-mark {Fa(Icon)}'></i>")}
                <span class="vk-dlg-side-tip">{(Tip is null ? "<i class='fa fa-keyboard-o'></i> <kbd>Esc</kbd> closes. Drag the title to move the window." : "<i class='fa fa-lightbulb-o'></i> " + E(Tip))}</span>
            </aside>
            """;
        var orbs = split ? "<span class=\"vk-dlg-orb vk-dlg-orb1\" aria-hidden=\"true\"></span><span class=\"vk-dlg-orb vk-dlg-orb2\" aria-hidden=\"true\"></span><span class=\"vk-dlg-orb vk-dlg-orb3\" aria-hidden=\"true\"></span>" : "";
        output.Content.SetHtmlContent($"""
            {orbs}
            <form method="{(posts ? "post" : "dialog")}"{(posts ? $" action='{E(Action)}'" : "")}{(Enctype is null ? "" : $" enctype='{E(Enctype)}'")} class="vk-dialog-inner">
                {side}
                <div class="vk-dlg-main">
                {(BandId is null ? "" : $"<div class='vk-ev-view-band'{Id1(BandId)}></div>")}
                {head}
                <div class="vk-dialog-body"{Id1(BodyId)}>{body}</div>
                {foot}
                </div>
            </form>
            """);
    }
}

/// <summary>Your own buttons for a vk-dialog's footer, in place of Close / OK:
///   &lt;vk-dialog-foot&gt;&lt;button class="vk-btn vk-btn-primary" data-cmd="send"&gt;Send&lt;/button&gt;&lt;/vk-dialog-foot&gt;
/// Leave it empty when a page script fills the footer (set foot-id on the dialog).</summary>
[HtmlTargetElement("vk-dialog-foot", ParentTag = "vk-dialog")]
public sealed class VkDialogFootTagHelper : TagHelper
{
    public override async Task ProcessAsync(TagHelperContext context, TagHelperOutput output)
    {
        var inner = (await output.GetChildContentAsync()).GetContent();
        output.TagName = null;
        output.Content.SetHtmlContent("<!--vk-dialog-foot-->" + inner + "<!--/vk-dialog-foot-->");
    }
}

/// <summary>A big centred heading for a vk-dialog (the About window), in place of the icon and title row.</summary>
[HtmlTargetElement("vk-dialog-hero", ParentTag = "vk-dialog")]
public sealed class VkDialogHeroTagHelper : TagHelper
{
    public override async Task ProcessAsync(TagHelperContext context, TagHelperOutput output)
    {
        var inner = (await output.GetChildContentAsync()).GetContent();
        output.TagName = null;
        output.Content.SetHtmlContent("<!--vk-dialog-hero-->" + inner + "<!--/vk-dialog-hero-->");
    }
}
