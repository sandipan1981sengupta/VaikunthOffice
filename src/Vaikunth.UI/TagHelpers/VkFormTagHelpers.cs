using Microsoft.AspNetCore.Razor.TagHelpers;
using static Vaikunth.UI.TagHelpers.VkHtml;

namespace Vaikunth.UI.TagHelpers;

/// <summary>
/// Labelled box for several lines of text.
///   &lt;vk-textarea id="ssMsg" label="Message" rows="2" max-length="1000" placeholder="…" /&gt;
/// </summary>
[HtmlTargetElement("vk-textarea", TagStructure = TagStructure.WithoutEndTag)]
public sealed class VkTextareaTagHelper : TagHelper
{
    public string Id { get; set; } = "";
    public string? Name { get; set; }
    public string? Label { get; set; }
    public string? Placeholder { get; set; }
    public string? Value { get; set; }
    public int Rows { get; set; } = 3;
    public int? MaxLength { get; set; }
    public bool ReadOnly { get; set; }
    public bool Mandatory { get; set; }
    /// <summary>Extra classes on the outer .vk-field.</summary>
    public string? CssClass { get; set; }
    /// <summary>Extra classes on the textarea itself.</summary>
    public string? InputClass { get; set; }

    public override void Process(TagHelperContext context, TagHelperOutput output)
    {
        output.TagName = "div";
        output.TagMode = TagMode.StartTagAndEndTag;
        output.Attributes.SetAttribute("class", Cls("vk-field", CssClass));
        output.Content.SetHtmlContent($"""
            {LabelHtml(Id, Label, Mandatory)}
            <textarea id="{E(Id)}" name="{E(Name ?? Id)}" class="{Cls("vk-input", "vk-textarea", InputClass)}" rows="{Rows}" placeholder="{E(Placeholder)}"{(MaxLength is int m ? $" maxlength='{m}'" : "")}{(ReadOnly ? " readonly" : "")}{(Mandatory ? " required" : "")}>{E(Value)}</textarea>
            """);
    }

    private static string LabelHtml(string id, string? label, bool mandatory) =>
        string.IsNullOrWhiteSpace(label) ? "" :
            $"<label class='vk-label' for='{E(id)}'>{E(label)}{(mandatory ? " <span class='vk-req'>*</span>" : "")}</label>";
}

/// <summary>
/// File picker shown as a drop zone: click to browse, or drop a file on it. The chosen file's name
/// replaces the title (vk-forms.js). Scripts read .files on the inner &lt;input type="file" id="…"&gt;.
///   &lt;vk-file id="dscFile" label="Certificate" accept=".pfx,.p12" title="Pick your .pfx file" hint="…" icon="certificate" /&gt;
/// Compact="true" gives a one-line bar instead of the tall zone.
/// </summary>
[HtmlTargetElement("vk-file", TagStructure = TagStructure.WithoutEndTag)]
public sealed class VkFileTagHelper : TagHelper
{
    public string Id { get; set; } = "";
    public string? Name { get; set; }
    public string? Label { get; set; }
    public string? Accept { get; set; }
    public bool Multiple { get; set; }
    public string Title { get; set; } = "Pick a file";
    public string? Hint { get; set; }
    public string Icon { get; set; } = "upload";
    public bool Compact { get; set; }
    /// <summary>An id for the drop zone itself (the inner input keeps Id).</summary>
    public string? ZoneId { get; set; }
    /// <summary>Extra classes on the outer .vk-field.</summary>
    public string? CssClass { get; set; }

    public override void Process(TagHelperContext context, TagHelperOutput output)
    {
        output.TagName = "div";
        output.TagMode = TagMode.StartTagAndEndTag;
        output.Attributes.SetAttribute("class", Cls("vk-field", CssClass));
        var label = string.IsNullOrWhiteSpace(Label) ? "" : $"<span class='vk-label'>{E(Label)}</span>";
        output.Content.SetHtmlContent($"""
            {label}
            <label class="{Cls("vk-file", Compact ? "vk-file-compact" : null)}"{(ZoneId is null ? "" : $" id='{E(ZoneId)}'")} data-vk-file>
                <input type="file" id="{E(Id)}" name="{E(Name ?? Id)}"{(Accept is null ? "" : $" accept='{E(Accept)}'")}{(Multiple ? " multiple" : "")} />
                <i class="{Fa(Icon)} vk-file-ic" aria-hidden="true"></i>
                <span class="vk-file-text"><b data-vk-file-title data-empty="{E(Title)}">{E(Title)}</b>{(Hint is null ? "" : $"<small>{E(Hint)}</small>")}</span>
                <span class="vk-file-btn">Browse</span>
            </label>
            """);
    }
}

/// <summary>
/// A set of choices where one is picked. Look: "list" (rows with a title and a hint), "cards" (rows with
/// an icon), "seg" (a segmented bar) or "swatch" (colour dots).
///   &lt;vk-radio-group name="printWhich" label="Pages" look="list"&gt;
///       &lt;vk-radio value="all" title="All pages" checked="true" /&gt;
///       &lt;vk-radio value="range" title="Some pages"&gt;&lt;vk-input id="printRange" placeholder="1-3, 7" /&gt;&lt;/vk-radio&gt;
///   &lt;/vk-radio-group&gt;
/// Scripts read input[name=…]:checked as usual.
/// </summary>
[HtmlTargetElement("vk-radio-group")]
public sealed class VkRadioGroupTagHelper : TagHelper
{
    public string Name { get; set; } = "";
    public string? Label { get; set; }
    public string Look { get; set; } = "list";
    /// <summary>Extra classes on the group.</summary>
    public string? CssClass { get; set; }

    public override async Task ProcessAsync(TagHelperContext context, TagHelperOutput output)
    {
        context.Items[typeof(VkRadioGroupTagHelper)] = this;
        var inner = (await output.GetChildContentAsync()).GetContent();
        var cls = output.Attributes.TryGetAttribute("class", out var c) ? c.Value?.ToString() : null;
        output.TagName = "div";
        output.TagMode = TagMode.StartTagAndEndTag;
        var choices = Cls("vk-radios", "vk-radios-" + Look, CssClass);
        if (string.IsNullOrWhiteSpace(Label))
        {
            output.Attributes.SetAttribute("class", Cls(choices, cls));
            output.Attributes.SetAttribute("role", "radiogroup");
            output.Content.SetHtmlContent(inner);
            return;
        }
        var group = $"<div class='{choices}' role='radiogroup' aria-label='{E(Label)}'>{inner}</div>";
        output.Attributes.SetAttribute("class", Cls("vk-field", cls));
        output.Content.SetHtmlContent($"<span class='vk-label'>{E(Label)}</span>{group}");
    }
}

/// <summary>One choice inside &lt;vk-radio-group&gt;. What is written inside goes under the title.</summary>
[HtmlTargetElement("vk-radio", ParentTag = "vk-radio-group")]
public sealed class VkRadioTagHelper : TagHelper
{
    public string Value { get; set; } = "";
    public string? Title { get; set; }
    public string? Hint { get; set; }
    /// <summary>An id for the hint, so a script can fill it in.</summary>
    public string? HintId { get; set; }
    public bool Checked { get; set; }
    public bool Disabled { get; set; }
    public string? Icon { get; set; }
    /// <summary>The icon's colour (look="cards") or the dot's colour (look="swatch").</summary>
    public string? Color { get; set; }
    /// <summary>A class for the swatch dot instead of Color.</summary>
    public string? SwatchClass { get; set; }

    public override async Task ProcessAsync(TagHelperContext context, TagHelperOutput output)
    {
        var group = context.Items.TryGetValue(typeof(VkRadioGroupTagHelper), out var g) ? (VkRadioGroupTagHelper)g : null;
        var name = group?.Name ?? "";
        var look = group?.Look ?? "list";
        var inner = (await output.GetChildContentAsync()).GetContent();
        output.TagName = "label";
        output.TagMode = TagMode.StartTagAndEndTag;
        output.Attributes.SetAttribute("class", "vk-radio");
        if (look == "swatch" && Title is not null) output.Attributes.SetAttribute("title", Title);
        var input = $"<input type='radio' name='{E(name)}' value='{E(Value)}'{(Checked ? " checked" : "")}{(Disabled ? " disabled" : "")} />";
        string body;
        if (look == "swatch")
        {
            body = $"<span class='{Cls("vk-radio-dot", SwatchClass)}'{(Color is null ? "" : $" style='background:{E(Color)}'")}></span>";
        }
        else
        {
            var icon = Icon is null ? "" : $"<i class='{Fa(Icon)} vk-radio-ic'{(Color is null ? "" : $" style='color:{E(Color)}'")} aria-hidden='true'></i>";
            var hint = Hint is null && HintId is null ? "" : $"<small{(HintId is null ? "" : $" id='{E(HintId)}'")}>{E(Hint)}</small>";
            var mark = look == "seg" ? "" : "<span class='vk-radio-mark' aria-hidden='true'></span>";
            body = $"{mark}{icon}<span class='vk-radio-body'><b>{E(Title)}</b>{hint}{(string.IsNullOrWhiteSpace(inner) ? "" : $"<span class='vk-radio-more'>{inner}</span>")}</span>";
        }
        output.Content.SetHtmlContent(input + body);
    }
}
