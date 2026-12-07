using Microsoft.AspNetCore.Razor.TagHelpers;

namespace Vaikunth.UI.TagHelpers;

/// <summary>
/// The bar at the bottom of an editor: whatever you put inside on the left, a zoom control on the right.
///   &lt;vk-status-bar zoom="100"&gt;&lt;span id="wordCount"&gt;0 words&lt;/span&gt;&lt;/vk-status-bar&gt;
/// </summary>
[HtmlTargetElement("vk-status-bar")]
public sealed class VkStatusBarTagHelper : TagHelper
{
    public int Zoom { get; set; } = 100;
    public bool ShowZoom { get; set; } = true;
    /// <summary>View buttons next to the zoom, like "read mode / print layout / web layout":
    /// "cmd|arg|icon|Tooltip; ..." – the first one is marked as the view in use.</summary>
    public string? Views { get; set; }

    public override async Task ProcessAsync(TagHelperContext context, TagHelperOutput output)
    {
        var left = (await output.GetChildContentAsync()).GetContent();
        output.TagName = "footer";
        output.Attributes.SetAttribute("class", "vk-status");
        var zoom = !ShowZoom ? "" : $"""
            <div class="vk-zoom">
                <button type="button" data-cmd="zoomOut" title="Zoom out"><i class="fa fa-minus"></i></button>
                <input type="range" min="50" max="200" step="10" value="{Zoom}" data-cmd="zoom" aria-label="Zoom" />
                <button type="button" data-cmd="zoomIn" title="Zoom in"><i class="fa fa-plus"></i></button>
                <span class="vk-zoom-val" id="zoomVal">{Zoom}%</span>
            </div>
            """;
        var views = "";
        if (!string.IsNullOrWhiteSpace(Views))
        {
            var sb = new System.Text.StringBuilder("<div class='vk-views' role='group' aria-label='Views'>");
            var first = true;
            foreach (var part in Views.Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            {
                var f = part.Split('|');
                if (f.Length < 4) continue;
                sb.Append($"<button type='button' class='vk-view-btn{(first ? " on" : "")}' data-cmd='{VkHtml.E(f[0])}' data-arg='{VkHtml.E(f[1])}' data-view-btn title='{VkHtml.E(f[3])}' aria-label='{VkHtml.E(f[3])}'><i class='{VkHtml.Fa(f[2])}' aria-hidden='true'></i></button>");
                first = false;
            }
            views = sb.Append("</div>").ToString();
        }
        output.Content.SetHtmlContent($"<div class='vk-status-left'>{left}</div><div class='vk-status-right'>{views}{zoom}</div>");
    }
}
