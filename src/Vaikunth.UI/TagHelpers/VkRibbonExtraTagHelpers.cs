using Microsoft.AspNetCore.Razor.TagHelpers;
using static Vaikunth.UI.TagHelpers.VkHtml;

namespace Vaikunth.UI.TagHelpers;

/// <summary>
/// A search box in the ribbon, with a magnifier inside it.
///   &lt;vk-ribbon-search id="findBox" placeholder="Find in the PDF" /&gt;
/// </summary>
[HtmlTargetElement("vk-ribbon-search", TagStructure = TagStructure.WithoutEndTag)]
public sealed class VkRibbonSearchTagHelper : TagHelper
{
    public string Id { get; set; } = "";
    public string? Placeholder { get; set; }
    public string Icon { get; set; } = "search";
    /// <summary>Extra classes on the box.</summary>
    public string? CssClass { get; set; }

    public override void Process(TagHelperContext context, TagHelperOutput output)
    {
        output.TagName = "span";
        output.TagMode = TagMode.StartTagAndEndTag;
        output.Attributes.SetAttribute("class", Cls("vk-rsearch", CssClass));
        output.Content.SetHtmlContent(
            $"<i class='{Fa(Icon)}' aria-hidden='true'></i><input id='{E(Id)}' type='search' placeholder='{E(Placeholder)}' aria-label='{E(Placeholder)}' autocomplete='off' />");
    }
}

/// <summary>
/// "Page [ 3 ] of 12" in the ribbon. The script sets the number box (Id) and the count (CountId).
///   &lt;vk-ribbon-pager id="pageNo" count-id="pageCount" /&gt;
/// </summary>
[HtmlTargetElement("vk-ribbon-pager", TagStructure = TagStructure.WithoutEndTag)]
public sealed class VkRibbonPagerTagHelper : TagHelper
{
    public string Id { get; set; } = "";
    public string CountId { get; set; } = "";
    public string Label { get; set; } = "Page number";
    /// <summary>Extra classes on the box.</summary>
    public string? CssClass { get; set; }

    public override void Process(TagHelperContext context, TagHelperOutput output)
    {
        output.TagName = "span";
        output.TagMode = TagMode.StartTagAndEndTag;
        output.Attributes.SetAttribute("class", Cls("vk-rpager", CssClass));
        output.Content.SetHtmlContent(
            $"<input id='{E(Id)}' type='number' min='1' value='1' aria-label='{E(Label)}' /> <span>of <b id='{E(CountId)}'>0</b></span>");
    }
}
