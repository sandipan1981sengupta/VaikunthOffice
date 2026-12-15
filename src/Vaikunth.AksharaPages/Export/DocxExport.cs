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
            var eqs = new List<string>();
            await converter.ParseBody(Prepare(page.Html ?? "", page.Columns > 1, eqs), ct);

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
            var textWidth = (int)Twips(pw) - (int)Twips(m.Left) - (int)Twips(m.Right);
            Fidelity(body, sect, eqs, textWidth);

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

    // private-use marks carried through the HTML converter, then turned into real Word objects
    private const char TabMark = '\uE000', TabsOpen = '\uE001', TabsClose = '\uE002', EqOpen = '\uE003', EqClose = '\uE004',
        ColsOpen = '\uE005', ColBreak = '\uE006', ColsClose = '\uE007';

    /// <summary>The editor's own marks turned into what Word understands.</summary>
    private static string Prepare(string html, bool columns, List<string> eqs)
    {
        html = Deleted().Replace(html, "");                                        // tracked deletions: accepted
        html = PageBreak().Replace(html, "<p style=\"page-break-before:always\"></p>");
        html = ColumnBreak().Replace(html, columns ? "<p>" + ColBreak + "</p>" : "");
        html = html.Replace("\u200B", "");
        if (!html.Contains("pg-tab") && !html.Contains("data-tabs") && !html.Contains("pg-eq") && !html.Contains("pg-ucols")) return html;

        var doc = new AngleSharp.Html.Parser.HtmlParser().ParseDocument("<!DOCTYPE html><html><body>" + html + "</body></html>");
        var b = doc.Body!;
        foreach (var t in b.QuerySelectorAll("span.pg-tab").ToList()) t.Replace(doc.CreateTextNode(TabMark.ToString()));
        foreach (var q in b.QuerySelectorAll(".pg-eq[data-eq]").ToList())
        {
            eqs.Add(q.GetAttribute("data-eq") ?? "");
            q.Replace(doc.CreateTextNode(EqOpen + (eqs.Count - 1).ToString(System.Globalization.CultureInfo.InvariantCulture) + EqClose));
        }
        foreach (var p in b.QuerySelectorAll("[data-tabs]").ToList())
        {
            var spec = p.GetAttribute("data-tabs") ?? "";
            if (spec.Length > 0) p.Prepend(doc.CreateTextNode(TabsOpen + spec + TabsClose));
        }
        foreach (var u in b.QuerySelectorAll(".pg-ucols").ToList())
        {
            var cols = u.Children.Where(c => c.ClassList.Contains("pg-ucol")).ToList();
            if (cols.Count < 2) continue;
            var kind = (u.ClassList.Contains("pg-ucols-right") ? "R" : "L") + (u.ClassList.Contains("pg-ucols-rule") ? "1" : "0");
            var parts = new List<AngleSharp.Dom.INode>();
            AngleSharp.Dom.IElement Mark(string text) { var e = doc.CreateElement("p"); e.TextContent = text; return e; }
            parts.Add(Mark(ColsOpen + kind));
            parts.AddRange(cols[0].ChildNodes.ToList());
            parts.Add(Mark(ColBreak.ToString()));
            parts.AddRange(cols[1].ChildNodes.ToList());
            parts.Add(Mark(ColsClose.ToString()));
            u.Replace(parts.ToArray());
        }
        return b.InnerHtml;
    }

    private static bool HasMark(string s) { foreach (var c in s) if (c >= '\uE000' && c <= '\uE007') return true; return false; }

    /// <summary>Tab characters, tab stops, equations (Office Math) and uneven column sections, from the marks.</summary>
    private static void Fidelity(Body body, SectionProperties final, List<string> eqs, int textWidth)
    {
        if (!body.Descendants<Text>().Any(t => HasMark(t.Text))) return;

        // 1) tab stops on the paragraph
        foreach (var t in body.Descendants<Text>().Where(t => t.Text.Contains(TabsOpen)).ToList())
        {
            var s = t.Text; var a = s.IndexOf(TabsOpen); var z = s.IndexOf(TabsClose, a); if (z < 0) z = s.Length - 1;
            var spec = s[(a + 1)..z]; t.Text = s[..a] + s[(z + 1)..];
            var para = t.Ancestors<Paragraph>().FirstOrDefault(); if (para is null) continue;
            var tabs = new Tabs();
            foreach (var one in spec.Split(','))
            {
                var mm = TabSpec().Match(one.Trim()); if (!mm.Success) continue;
                var stop = new TabStop
                {
                    Val = mm.Groups[1].Value switch { "c" => TabStopValues.Center, "r" => TabStopValues.Right, "d" => TabStopValues.Decimal, _ => TabStopValues.Left },
                    Position = (int)Twips(double.Parse(mm.Groups[2].Value, System.Globalization.CultureInfo.InvariantCulture)),
                };
                if (mm.Groups[3].Value.Length > 0)
                    stop.Leader = mm.Groups[3].Value switch { "." => TabStopLeaderCharValues.Dot, "-" => TabStopLeaderCharValues.Hyphen, _ => TabStopLeaderCharValues.Underscore };
                tabs.Append(stop);
            }
            if (!tabs.HasChildren) continue;
            var ppr = para.ParagraphProperties ?? para.PrependChild(new ParagraphProperties());
            ppr.RemoveAllChildren<Tabs>();
            ppr.AddChild(tabs, false);
        }

        // 2) tab characters and equations inside runs
        foreach (var run in body.Descendants<Run>().ToList())
        {
            if (!run.Elements<Text>().Any(t => t.Text.Contains(TabMark) || t.Text.Contains(EqOpen))) continue;
            var rpr = run.RunProperties;
            Run Fresh() { var r = new Run(); if (rpr is not null) r.Append(rpr.CloneNode(true)); return r; }
            bool Filled(Run r) => r.ChildElements.Any(c => c is not RunProperties);
            var pieces = new List<OpenXmlElement>(); var cur = Fresh();
            foreach (var child in run.ChildElements.ToList())
            {
                if (child is RunProperties) continue;
                if (child is not Text tx) { cur.Append(child.CloneNode(true)); continue; }
                var s = tx.Text; var sb = new System.Text.StringBuilder();
                void Flush() { if (sb.Length > 0) { cur.Append(new Text(sb.ToString()) { Space = SpaceProcessingModeValues.Preserve }); sb.Clear(); } }
                for (var i = 0; i < s.Length; i++)
                {
                    var c = s[i];
                    if (c == TabMark) { Flush(); cur.Append(new TabChar()); }
                    else if (c == EqOpen)
                    {
                        var j = s.IndexOf(EqClose, i); if (j < 0) j = s.Length;
                        Flush(); if (Filled(cur)) pieces.Add(cur);
                        if (int.TryParse(s[(i + 1)..j], out var n) && n < eqs.Count)
                        {
                            try { pieces.Add(new DocumentFormat.OpenXml.Math.OfficeMath(EqOmml.Build(eqs[n]))); }
                            catch { pieces.Add(new Run(new Text(eqs[n]))); }
                        }
                        cur = Fresh(); i = j;
                    }
                    else sb.Append(c);
                }
                Flush();
            }
            if (Filled(cur)) pieces.Add(cur);
            foreach (var p in pieces) run.InsertBeforeSelf(p);
            run.Remove();
        }

        // 3) uneven columns: sections with their own column widths; column breaks
        var any = false;
        foreach (var para in body.Elements<Paragraph>().ToList())
        {
            var txt = para.InnerText;
            if (txt.Length == 0 || txt[0] < ColsOpen || txt[0] > ColsClose) continue;
            foreach (var r in para.Elements<Run>().ToList()) r.Remove();
            var ppr = para.ParagraphProperties ?? para.PrependChild(new ParagraphProperties());
            ppr.RemoveAllChildren<SpacingBetweenLines>();
            ppr.AddChild(new SpacingBetweenLines { Before = "0", After = "0", Line = "20", LineRule = LineSpacingRuleValues.Exact }, false);
            if (txt[0] == ColBreak) { para.Append(new Run(new Break { Type = BreakValues.Column })); continue; }
            any = true;
            var sp = (SectionProperties)final.CloneNode(true);
            sp.RemoveAllChildren<SectionType>();
            sp.PrependChild(new SectionType { Val = SectionMarkValues.Continuous });
            if (txt[0] == ColsClose)
            {
                // this paragraph ends the uneven part: two columns, a third and two thirds of the line
                sp.RemoveAllChildren<Columns>();
                const int gap = 720;
                var narrow = (textWidth - gap) / 3; var wide = textWidth - gap - narrow;
                var cols = new Columns { EqualWidth = false, ColumnCount = 2, Space = gap.ToString() };
                if (pendingRule) cols.Separator = true;
                cols.Append(new Column { Width = (pendingRight ? wide : narrow).ToString(), Space = gap.ToString() });
                cols.Append(new Column { Width = (pendingRight ? narrow : wide).ToString() });
                sp.AddChild(cols, false);
            }
            else { pendingRight = txt.Length > 1 && txt[1] == 'R'; pendingRule = txt.Length > 2 && txt[2] == '1'; }
            ppr.AddChild(sp, false);
        }
        if (any && !final.Elements<SectionType>().Any()) final.PrependChild(new SectionType { Val = SectionMarkValues.Continuous });

        // anything left (marks inside tables or headings the converter split oddly) is simply dropped
        foreach (var t in body.Descendants<Text>().Where(t => HasMark(t.Text)).ToList())
            t.Text = new string(t.Text.Where(c => c < '\uE000' || c > '\uE007').ToArray());
    }
    [ThreadStatic] private static bool pendingRight, pendingRule;

    [GeneratedRegex(@"<del\b[^>]*class=""[^""]*pg-del[^""]*""[^>]*>.*?</del>", RegexOptions.Singleline | RegexOptions.IgnoreCase)]
    private static partial Regex Deleted();
    [GeneratedRegex(@"<hr\b[^>]*pg-pagebreak[^>]*>", RegexOptions.IgnoreCase)]
    private static partial Regex PageBreak();
    [GeneratedRegex(@"<hr\b[^>]*pg-colbreak[^>]*>", RegexOptions.IgnoreCase)]
    private static partial Regex ColumnBreak();
    [GeneratedRegex(@"^([lcrd])(\d+(?:\.\d+)?)([._-]?)$")]
    private static partial Regex TabSpec();
    [GeneratedRegex(@"<[^>]+>")]
    private static partial Regex Tags();
    [GeneratedRegex(@"<(br|/p|/div)[^>]*>", RegexOptions.IgnoreCase)]
    private static partial Regex Breaks();
}
