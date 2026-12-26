using Microsoft.AspNetCore.Razor.TagHelpers;
using static Vaikunth.UI.TagHelpers.VkHtml;

namespace Vaikunth.UI.TagHelpers;

/// <summary>
/// A checkbox, or a toggle switch with IsToggle="true". Posts "true" when on (with a hidden "false" like asp-for does).
///   &lt;vk-checkbox id="RememberMe" label="Keep me signed in" is-toggle="true" checked="true" /&gt;
/// Written with an end tag, what is inside becomes the label (it may hold markup):
///   &lt;vk-checkbox id="dscCompany"&gt;Sign with &lt;b id="coName"&gt;&lt;/b&gt;&lt;/vk-checkbox&gt;
/// </summary>
[HtmlTargetElement("vk-checkbox")]
public sealed class VkCheckboxTagHelper : TagHelper
{
    public string Id { get; set; } = "";
    public string? Name { get; set; }
    public string? Label { get; set; }
    public bool Checked { get; set; }
    public bool IsToggle { get; set; }
    /// <summary>A second, smaller line under the label.</summary>
    public string? Description { get; set; }
    public bool Disabled { get; set; }
    /// <summary>Extra classes on the label.</summary>
    public string? CssClass { get; set; }
    /// <summary>false leaves out the hidden "false" field (for checkboxes that only a script reads).</summary>
    public bool Posts { get; set; } = true;

    public override async Task ProcessAsync(TagHelperContext context, TagHelperOutput output)
    {
        var inner = output.TagMode == TagMode.StartTagAndEndTag ? (await output.GetChildContentAsync()).GetContent() : "";
        output.TagName = "label";
        output.TagMode = TagMode.StartTagAndEndTag;
        output.Attributes.SetAttribute("class", Cls("vk-check", IsToggle ? "vk-toggle" : null, CssClass));
        output.Attributes.SetAttribute("for", Id);
        var name = E(Name ?? Id);
        output.Content.SetHtmlContent($"""
            <input type="checkbox" id="{E(Id)}" name="{name}" value="true"{(Checked ? " checked" : "")}{(Disabled ? " disabled" : "")} />
            <span class="vk-check-box" aria-hidden="true"></span>
            <span class="vk-check-text">{(string.IsNullOrWhiteSpace(inner) ? E(Label) : inner)}{(Description is null ? "" : $"<small class=\"vk-check-desc\">{E(Description)}</small>")}</span>
            {(Posts ? $"<input type=\"hidden\" name=\"{name}\" value=\"false\" />" : "")}
            """);
    }
}
