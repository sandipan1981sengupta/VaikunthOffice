using System.Net;
using System.Text.RegularExpressions;
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Wordprocessing;
using HtmlToOpenXml;
using Vaikunth.DtoLibrary;

namespace Vaikunth.AksharaPages.Export;

/// <summary>
/// Akshara Pages → Microsoft Word (.docx). The page's HTML becomes Word paragraphs, headings, lists, tables and pictures;
/// paper size, orientation, margins, columns, header, footer and page numbers go with it. Tracked edits are exported
/// as the text would read with them accepted; comment highlights are left out.
/// </summary>
public static partial class DocxExport
{
    private static readonly Dictionary<string, (double Top, double Right, double Bottom, double Left)> Margins = new(StringComparer.OrdinalIgnoreCase)
    {
        ["normal"] = (2.54, 2.54, 2.54, 2.54), ["narrow"] = (1.27, 1.27, 1.27, 1.27), ["moderate"] = (2.54, 1.91, 2.54, 1.91),
        ["wide"] = (2.54, 5.08, 2.54, 5.08), ["none"] = (0.64, 0.64, 0.64, 0.64),
    };
    private static readonly Dictionary<string, (double W, double H)> Paper = new(StringComparer.OrdinalIgnoreCase)
    {
        ["A4"] = (21, 29.7), ["Letter"] = (21.59, 27.94), ["Legal"] = (21.59, 35.56), ["A5"] = (14.8, 21), ["A3"] = (29.7, 42),
    };
    private static uint Twips(double cm) => (uint)Math.Round(cm / 2.54 * 1440);

    public static async Task<byte[]> BuildAsync(PagesContent page, string title, CancellationToken ct = default)
    {
        using var ms = new MemoryStream();
        using (var word = WordprocessingDocument.Create(ms, WordprocessingDocumentType.Document))
        {
            var main = word.AddMainDocumentPart();
            main.Document = new Document(new Body());
            // pictures pasted into the page are data: URIs; never fetch anything from the network
            var converter = new HtmlConverter(main) { ImageProcessing = ImageProcessingMode.EmbedDataUriOnly };
            await converter.ParseBody(Prepare(page.Html ?? ""), ct);

            var (pw, ph) = Paper.TryGetValue(page.PageSize ?? "A4", out var p) ? p : Paper["A4"];
            var landscape = string.Equals(page.Orientation, "landscape", StringComparison.OrdinalIgnoreCase);
            if (landscape) (pw, ph) = (ph, pw);
            var m = Margins.TryGetValue(page.Margins ?? "normal", out var mm) ? mm : Margins["normal"];

            var body = main.Document.Body!;
            body.RemoveAllChildren<SectionProperties>();
            var sect = new SectionProperties();

            var headerText = page.ShowHeader ? Text(page.Header) : "";
            var footerText = page.ShowHeader ? Text(page.Footer) : "";
            var pn = page.PageNumbers ?? "none";
            var style = pn == "bottom-ofn" ? "ofn" : page.PnStyle ?? "plain";
            if (pn == "bottom-ofn") pn = "bottom-center";
            var onTop = pn.StartsWith("top-");
            var onBottom = pn.StartsWith("bottom-") || pn.StartsWith("side-");
            var pnAlign = pn.EndsWith("-left") ? JustificationValues.Left : pn.EndsWith("-right") ? JustificationValues.Right : JustificationValues.Center;
            var pnPrefix = style is "word" or "ofn" ? "Page " : style == "bracket" ? "[ " : page.PnFmt == "-1-" ? "- " : "";
            var pnSuffix = style == "bracket" ? " ]" : page.PnFmt == "-1-" ? " -" : "";
            if (headerText.Length > 0 || onTop)
            {
                var hp = main.AddNewPart<HeaderPart>();
                var h = new Header();
                if (headerText.Length > 0) h.Append(Line(headerText, JustificationValues.Center, false, false));
                if (onTop) h.Append(Line("", pnAlign, true, style == "ofn", pnPrefix, pnSuffix));
                hp.Header = h;
                sect.Append(new HeaderReference { Type = HeaderFooterValues.Default, Id = main.GetIdOfPart(hp) });
            }
            if (footerText.Length > 0 || onBottom)
            {
                var fp = main.AddNewPart<FooterPart>();
                var f = new Footer();
                if (footerText.Length > 0) f.Append(Line(footerText, JustificationValues.Left, false, false));
                if (onBottom) f.Append(Line("", pnAlign, true, style == "ofn", pnPrefix, pnSuffix));
                fp.Footer = f;
                sect.Append(new FooterReference { Type = HeaderFooterValues.Default, Id = main.GetIdOfPart(fp) });
            }
            sect.Append(new PageSize { Width = Twips(pw), Height = Twips(ph), Orient = landscape ? PageOrientationValues.Landscape : PageOrientationValues.Portrait });
            sect.Append(new PageMargin { Top = (int)Twips(m.Top), Bottom = (int)Twips(m.Bottom), Left = Twips(m.Left), Right = Twips(m.Right), Header = 720U, Footer = 720U });
            if (pn != "none" && (page.PnFmt is not null || page.PnStart is not null))
            {
                var nt = new PageNumberType();
                var fmt = page.PnFmt switch { "a" => NumberFormatValues.LowerLetter, "A" => NumberFormatValues.UpperLetter, "i" => NumberFormatValues.LowerRoman, "I" => NumberFormatValues.UpperRoman, _ => (NumberFormatValues?)null };
                if (fmt is not null) nt.Format = fmt.Value;
                if (page.PnStart is int st) nt.Start = st;
                sect.Append(nt);
            }
            if (page.Columns > 1) sect.Append(new Columns { ColumnCount = (Int16Value)(short)Math.Min(3, page.Columns), Space = "567" });
            body.Append(sect);

            word.PackageProperties.Title = title;
            word.PackageProperties.Creator = "Vaikunth Desk · Akshara Pages";
            main.Document.Save();
        }
        return ms.ToArray();
    }

    /// <summary>A header or footer line; withPage adds the page number (and "of N" for Page X of Y).</summary>
    private static Paragraph Line(string text, JustificationValues align, bool withPage, bool ofTotal, string prefix = "", string suffix = "")
    {
        var para = new Paragraph(new ParagraphProperties(new Justification { Val = align }));
        RunProperties Small() => new(new FontSize { Val = "18" }, new Color { Val = "666666" });
        if (text.Length > 0) para.Append(new Run(Small(), new Text(text + (withPage ? "   " : "")) { Space = SpaceProcessingModeValues.Preserve }));
        if (withPage)
        {
            if (ofTotal && prefix.Length == 0) prefix = "Page ";
            if (prefix.Length > 0) para.Append(new Run(Small(), new Text(prefix) { Space = SpaceProcessingModeValues.Preserve }));
            para.Append(new SimpleField(new Run(Small(), new Text("1"))) { Instruction = " PAGE " });
            if (suffix.Length > 0) para.Append(new Run(Small(), new Text(suffix) { Space = SpaceProcessingModeValues.Preserve }));
            if (ofTotal)
            {
                para.Append(new Run(Small(), new Text(" of ") { Space = SpaceProcessingModeValues.Preserve }));
                para.Append(new SimpleField(new Run(Small(), new Text("1"))) { Instruction = " NUMPAGES " });
            }
        }
        return para;
    }

    private static string Text(string? html) =>
        WebUtility.HtmlDecode(Tags().Replace(Breaks().Replace(html ?? "", " "), "")).Replace('​', ' ').Trim();

    /// <summary>The editor's own marks turned into what Word understands.</summary>
    private static string Prepare(string html)
    {
        html = Deleted().Replace(html, "");                                        // tracked deletions: accepted
        html = PageBreak().Replace(html, "<p style=\"page-break-before:always\"></p>");
        html = ColumnBreak().Replace(html, "");
        html = html.Replace("​", "");
        return html;
    }

    [GeneratedRegex(@"<del\b[^>]*class=""[^""]*pg-del[^""]*""[^>]*>.*?</del>", RegexOptions.Singleline | RegexOptions.IgnoreCase)]
    private static partial Regex Deleted();
    [GeneratedRegex(@"<hr\b[^>]*pg-pagebreak[^>]*>", RegexOptions.IgnoreCase)]
    private static partial Regex PageBreak();
    [GeneratedRegex(@"<hr\b[^>]*pg-colbreak[^>]*>", RegexOptions.IgnoreCase)]
    private static partial Regex ColumnBreak();
    [GeneratedRegex(@"<[^>]+>")]
    private static partial Regex Tags();
    [GeneratedRegex(@"<(br|/p|/div)[^>]*>", RegexOptions.IgnoreCase)]
    private static partial Regex Breaks();
}
