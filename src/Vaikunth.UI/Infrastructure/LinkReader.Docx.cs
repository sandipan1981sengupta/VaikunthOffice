using System.Globalization;
using System.Security;
using System.Text;
using System.Text.RegularExpressions;
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using W = DocumentFormat.OpenXml.Wordprocessing;
using A = DocumentFormat.OpenXml.Drawing;
using DW = DocumentFormat.OpenXml.Drawing.Wordprocessing;

namespace Vaikunth.UI.Infrastructure;

/// <summary>What a Word file holds besides its body: the default header and footer text and the page set-up.</summary>
public sealed class LinkedDocInfo
{
    public string? Header { get; set; }
    public string? Footer { get; set; }
    /// <summary>portrait | landscape</summary>
    public string? Orientation { get; set; }
    /// <summary>A4 | Letter | Legal | A3 | A5</summary>
    public string? Size { get; set; }
}

public static partial class LinkReader
{
    /// <summary>A Word file as safe HTML for Pages: headings, paragraphs with alignment and indents, bold / italic / underline /
    /// strike / sub- and superscript, font, size, colour and highlight, numbered and bulleted lists (nested), links, pictures,
    /// tables with merged cells and shading, page breaks, and content controls. No script, style sheet or outside address
    /// gets in: pictures become data: addresses and only http(s) / mailto links are kept.</summary>
    public static string DocxToHtml(byte[] bytes) => DocxToHtml(bytes, out _);

    public static string DocxToHtml(byte[] bytes, out LinkedDocInfo info)
    {
        using var doc = WordprocessingDocument.Open(new MemoryStream(bytes), false);
        var main = doc.MainDocumentPart ?? throw new LinkException("That document is empty.");
        var body = main.Document?.Body ?? throw new LinkException("That document is empty.");
        var w = new DocxWriter(main);
        w.Blocks(body.ChildElements);
        w.CloseLists();
        info = new LinkedDocInfo();
        var sect = body.GetFirstChild<W.SectionProperties>() ?? body.Descendants<W.SectionProperties>().LastOrDefault();
        if (sect is not null)
        {
            string? Text(OpenXmlPart? part) => part?.RootElement is { } root ? string.Join(" ", root.Descendants<W.Paragraph>().Select(p => p.InnerText.Trim()).Where(t => t.Length > 0)) : null;
            var hdr = sect.Elements<W.HeaderReference>().FirstOrDefault(h => h.Type is null || h.Type.Value == W.HeaderFooterValues.Default);
            var ftr = sect.Elements<W.FooterReference>().FirstOrDefault(h => h.Type is null || h.Type.Value == W.HeaderFooterValues.Default);
            if (hdr?.Id?.Value is string hid && main.GetPartById(hid) is HeaderPart hp) info.Header = Text(hp);
            if (ftr?.Id?.Value is string fid && main.GetPartById(fid) is FooterPart fp) info.Footer = Text(fp);
            if (sect.GetFirstChild<W.PageSize>() is { } ps)
            {
                double pw = ps.Width?.Value ?? 11906, ph = ps.Height?.Value ?? 16838;
                info.Orientation = ps.Orient?.Value == W.PageOrientationValues.Landscape || pw > ph ? "landscape" : "portrait";
                double a = Math.Min(pw, ph), b = Math.Max(pw, ph);
                info.Size = Math.Abs(a - 12240) < 200 && Math.Abs(b - 15840) < 200 ? "Letter" : Math.Abs(a - 12240) < 200 && Math.Abs(b - 20160) < 200 ? "Legal"
                    : Math.Abs(a - 16838) < 200 ? "A3" : Math.Abs(a - 8391) < 200 ? "A5" : "A4";
            }
        }
        return w.Html;
    }

    private sealed partial class DocxWriter(MainDocumentPart main)
    {
        private readonly StringBuilder _sb = new();
        private readonly Stack<(string Tag, int Level, int NumId)> _lists = new();
        private long _pictureBytes;
        private const long MaxPictures = 20 * 1024 * 1024;
        private readonly W.Styles? _styles = main.StyleDefinitionsPart?.Styles;
        private readonly W.Numbering? _numbering = main.NumberingDefinitionsPart?.Numbering;

        public string Html => _sb.ToString();

        public void Blocks(IEnumerable<OpenXmlElement> items)
        {
            foreach (var el in items)
            {
                switch (el)
                {
                    case W.Paragraph p: Paragraph(p); break;
                    case W.Table t: CloseLists(); Table(t); break;
                    case W.SdtBlock sdt: if (sdt.SdtContentBlock is { } c) Blocks(c.ChildElements); break;
                    case W.CustomXmlBlock cx: Blocks(cx.ChildElements); break;
                }
            }
        }

        public void CloseLists() { while (_lists.Count > 0) _sb.Append("</").Append(_lists.Pop().Tag).Append('>'); }

        // ------------------------------------------------------------ paragraphs and lists
        private W.Style? Style(string? id) => id is null ? null : _styles?.Elements<W.Style>().FirstOrDefault(s => s.StyleId?.Value == id);

        private W.NumberingProperties? NumberingOf(W.Paragraph p)
        {
            if (p.ParagraphProperties?.NumberingProperties is { } np) return np;
            // a list style (e.g. "List Bullet") carries the numbering
            var st = Style(p.ParagraphProperties?.ParagraphStyleId?.Val?.Value);
            for (var depth = 0; st is not null && depth < 5; depth++)
            {
                if (st.StyleParagraphProperties?.NumberingProperties is { } snp) return snp;
                st = Style(st.BasedOn?.Val?.Value);
            }
            return null;
        }

        private string ListTag(int numId, int level)
        {
            var inst = _numbering?.Elements<W.NumberingInstance>().FirstOrDefault(n => n.NumberID?.Value == numId);
            var absId = inst?.AbstractNumId?.Val?.Value;
            var abs = _numbering?.Elements<W.AbstractNum>().FirstOrDefault(a => a.AbstractNumberId?.Value == absId);
            var lvl = abs?.Elements<W.Level>().FirstOrDefault(l => l.LevelIndex?.Value == level);
            var fmt = lvl?.NumberingFormat?.Val?.Value;
            if (fmt is null || fmt == W.NumberFormatValues.Bullet || fmt == W.NumberFormatValues.None) return "ul";
            var type = fmt == W.NumberFormatValues.LowerLetter ? "a" : fmt == W.NumberFormatValues.UpperLetter ? "A" : fmt == W.NumberFormatValues.LowerRoman ? "i" : fmt == W.NumberFormatValues.UpperRoman ? "I" : "";
            return type.Length == 0 ? "ol" : "ol type=\"" + type + "\"";
        }

        private void Paragraph(W.Paragraph p)
        {
            var np = NumberingOf(p);
            var numId = np?.NumberingId?.Val?.Value ?? 0;
            if (np is not null && numId > 0)
            {
                var level = Math.Clamp(np.NumberingLevelReference?.Val?.Value ?? 0, 0, 8);
                // Word's "List Bullet 2", "List Number 3"... are deeper levels by their style, not by ilvl
                if (np.NumberingLevelReference is null && ListLevelRx().Match((Style(p.ParagraphProperties?.ParagraphStyleId?.Val?.Value)?.StyleName?.Val?.Value ?? "")) is { Success: true } lm)
                    level = Math.Clamp(int.Parse(lm.Groups[1].Value, CultureInfo.InvariantCulture) - 1, 0, 8);
                while (_lists.Count > 0 && (_lists.Peek().Level > level || (_lists.Peek().Level == level && _lists.Peek().NumId != numId)))
                    _sb.Append("</").Append(_lists.Pop().Tag).Append('>');
                while (_lists.Count == 0 || _lists.Peek().Level < level)
                {
                    var lv = _lists.Count == 0 ? Math.Min(level, 0) : _lists.Peek().Level + 1;
                    if (_lists.Count == 0) lv = 0;
                    var tag = ListTag(numId, lv);
                    _sb.Append('<').Append(tag).Append('>');
                    _lists.Push((tag.Split(' ')[0], lv, numId));
                    if (lv >= level) break;
                }
                var inner = Inline(p);
                _sb.Append("<li").Append(ParaStyle(p, false)).Append('>').Append(inner.Length > 0 ? inner : "<br>").Append("</li>");
                return;
            }
            CloseLists();
            var html = Inline(p);
            var t = Tag(p);
            // a paragraph that is only a page break becomes Pages' page break
            if (html == PageBreak) { _sb.Append(PageBreak); return; }
            var lead = "";
            if (html.StartsWith(PageBreak, StringComparison.Ordinal)) { lead = PageBreak; html = html[PageBreak.Length..]; }
            _sb.Append(lead).Append('<').Append(t).Append(ParaStyle(p, true)).Append('>').Append(html.Length > 0 ? html : "<br>").Append("</").Append(t).Append('>');
        }

        private const string PageBreak = "<hr class=\"pg-pagebreak\">";

        private string Tag(W.Paragraph p)
        {
            var id = p.ParagraphProperties?.ParagraphStyleId?.Val?.Value ?? "";
            var st = Style(id);
            var name = (st?.StyleName?.Val?.Value ?? id).Replace(" ", "");
            if (HeadingRx().Match(name) is { Success: true } m && int.TryParse(m.Groups[1].Value, out var lv) && lv is >= 1 and <= 6) return "h" + lv;
            if (st?.StyleParagraphProperties?.OutlineLevel?.Val?.Value is int ol && ol is >= 0 and <= 5) return "h" + (ol + 1);
            if (p.ParagraphProperties?.OutlineLevel?.Val?.Value is int pl && pl is >= 0 and <= 5) return "h" + (pl + 1);
            if (name.Equals("Title", StringComparison.OrdinalIgnoreCase)) return "h1";
            if (name.Equals("Subtitle", StringComparison.OrdinalIgnoreCase)) return "h2";
            if (name.Equals("Quote", StringComparison.OrdinalIgnoreCase) || name.Equals("IntenseQuote", StringComparison.OrdinalIgnoreCase)) return "blockquote";
            return "p";
        }

        private static string ParaStyle(W.Paragraph p, bool indent)
        {
            var css = new List<string>();
            var pp = p.ParagraphProperties;
            var j = pp?.Justification?.Val?.Value;
            if (j == W.JustificationValues.Center) css.Add("text-align:center");
            else if (j == W.JustificationValues.Right || j == W.JustificationValues.End) css.Add("text-align:right");
            else if (j == W.JustificationValues.Both || j == W.JustificationValues.Distribute) css.Add("text-align:justify");
            if (indent && pp?.Indentation is { } ind)
            {
                if (int.TryParse(ind.Left?.Value ?? ind.Start?.Value, out var left) && left > 0) css.Add("margin-left:" + Math.Round(left / 15.0) + "px");
                if (int.TryParse(ind.FirstLine?.Value, out var first) && first > 0) css.Add("text-indent:" + Math.Round(first / 15.0) + "px");
            }
            if (pp?.Shading?.Fill?.Value is string fill && HexRx().IsMatch(fill)) css.Add("background:#" + fill);
            return css.Count == 0 ? "" : " style=\"" + string.Join(";", css) + "\"";
        }

        // ------------------------------------------------------------ text runs, links and pictures
        private string Inline(OpenXmlElement parent)
        {
            var sb = new StringBuilder();
            foreach (var x in parent.ChildElements)
            {
                switch (x)
                {
                    case W.Run r: sb.Append(Run(r)); break;
                    case W.Hyperlink h:
                        var inner = Inline(h);
                        var href = h.Id?.Value is string rid ? main.HyperlinkRelationships.FirstOrDefault(l => l.Id == rid)?.Uri?.ToString() : null;
                        if (href is not null && SafeHref(href)) sb.Append("<a href=\"").Append(SecurityElement.Escape(href)).Append("\">").Append(inner).Append("</a>");
                        else sb.Append(inner);
                        break;
                    case W.SimpleField f: sb.Append(Inline(f)); break;
                    case W.SdtRun sr: if (sr.SdtContentRun is { } c) sb.Append(Inline(c)); break;
                    case W.InsertedRun ins: sb.Append(Inline(ins)); break;
                    case W.CustomXmlRun cx: sb.Append(Inline(cx)); break;
                }
            }
            return sb.ToString();
        }

        private static bool SafeHref(string href) => href.StartsWith("http://", StringComparison.OrdinalIgnoreCase) || href.StartsWith("https://", StringComparison.OrdinalIgnoreCase) || href.StartsWith("mailto:", StringComparison.OrdinalIgnoreCase);

        private string Run(W.Run r)
        {
            var t = new StringBuilder(); var lead = "";
            foreach (var x in r.ChildElements)
            {
                switch (x)
                {
                    case W.Text tx: t.Append(SecurityElement.Escape(tx.Text)); break;
                    case W.TabChar: t.Append("&emsp;"); break;
                    case W.CarriageReturn: t.Append("<br>"); break;
                    case W.NoBreakHyphen: t.Append("&#8209;"); break;
                    case W.Break br:
                        if (br.Type?.Value == W.BreakValues.Page) { if (t.Length == 0) lead = PageBreak; else t.Append("<br>"); }
                        else t.Append("<br>");
                        break;
                    case W.Drawing d: t.Append(Picture(d)); break;
                    case W.SymbolChar sym when int.TryParse(sym.Char?.Value, NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var code):
                        t.Append("&#").Append(code >= 0xF000 ? code - 0xF000 : code).Append(';'); break;
                }
            }
            if (t.Length == 0) return lead;
            var rp = r.RunProperties; var s = t.ToString();
            if (rp is null) return lead + s;
            static bool On(W.OnOffType? o) => o is not null && (o.Val is null || o.Val.Value);
            if (On(rp.Bold)) s = "<b>" + s + "</b>";
            if (On(rp.Italic)) s = "<i>" + s + "</i>";
            if (rp.Underline?.Val is { } u && u.Value != W.UnderlineValues.None) s = "<u>" + s + "</u>";
            if (On(rp.Strike) || On(rp.DoubleStrike)) s = "<s>" + s + "</s>";
            var va = rp.VerticalTextAlignment?.Val?.Value;
            if (va == W.VerticalPositionValues.Superscript) s = "<sup>" + s + "</sup>";
            else if (va == W.VerticalPositionValues.Subscript) s = "<sub>" + s + "</sub>";
            var css = new List<string>();
            if (rp.Color?.Val?.Value is string c && HexRx().IsMatch(c) && !c.Equals("000000", StringComparison.Ordinal)) css.Add("color:#" + c);
            if (rp.FontSize?.Val?.Value is string hs && int.TryParse(hs, out var half) && half != 22 && half != 24) css.Add("font-size:" + (half / 2.0).ToString(CultureInfo.InvariantCulture) + "pt");
            if (rp.RunFonts?.Ascii?.Value is string font && font.Length < 60 && FontRx().IsMatch(font) && font is not ("Calibri" or "Aptos" or "Times New Roman")) css.Add("font-family:'" + font + "'");
            var hlName = rp.Highlight?.Val?.InnerText;
            var hlHex = string.IsNullOrEmpty(hlName) ? null : Highlight(hlName);
            if (hlHex is null && rp.Shading?.Fill?.Value is string sf && HexRx().IsMatch(sf)) hlHex = "#" + sf;
            if (hlHex is not null) css.Add("background-color:" + hlHex);
            if (On(rp.Caps)) css.Add("text-transform:uppercase");
            if (On(rp.SmallCaps)) css.Add("font-variant:small-caps");
            if (css.Count > 0) s = "<span style=\"" + string.Join(";", css) + "\">" + s + "</span>";
            return lead + s;
        }

        private static string? Highlight(string name) => name.ToLowerInvariant() switch
        {
            "yellow" => "#FFFF00", "green" => "#00FF00", "cyan" => "#00FFFF", "magenta" => "#FF00FF", "blue" => "#0000FF", "red" => "#FF0000",
            "darkblue" => "#000080", "darkcyan" => "#008080", "darkgreen" => "#008000", "darkmagenta" => "#800080", "darkred" => "#800000",
            "darkyellow" => "#808000", "darkgray" => "#808080", "lightgray" => "#C0C0C0", "black" => "#000000", _ => null
        };

        private string Picture(W.Drawing d)
        {
            var blip = d.Descendants<A.Blip>().FirstOrDefault();
            if (blip?.Embed?.Value is not string rid || main.GetPartById(rid) is not ImagePart img) return "";
            var type = img.ContentType;
            if (type is not ("image/png" or "image/jpeg" or "image/gif" or "image/bmp" or "image/webp")) return "";
            using var s = img.GetStream();
            using var ms = new MemoryStream();
            s.CopyTo(ms);
            if (ms.Length > 6 * 1024 * 1024 || _pictureBytes + ms.Length > MaxPictures) return "";
            _pictureBytes += ms.Length;
            var ext = d.Descendants<DW.Extent>().FirstOrDefault();
            var wpx = ext?.Cx?.Value is long cx ? Math.Round(cx / 9525.0) : 0;
            var alt = d.Descendants<DW.DocProperties>().FirstOrDefault()?.Description?.Value ?? "";
            return "<img src=\"data:" + type + ";base64," + Convert.ToBase64String(ms.ToArray()) + "\" alt=\"" + SecurityElement.Escape(alt) + "\""
                + (wpx > 0 ? " style=\"width:" + Math.Min(wpx, 700).ToString(CultureInfo.InvariantCulture) + "px;max-width:100%;height:auto\"" : "") + ">";
        }

        // ------------------------------------------------------------ tables (merged cells, shading, nested tables)
        private void Table(W.Table t)
        {
            var rows = t.Elements<W.TableRow>().ToList();
            // rowspan: a cell that starts a vertical merge spans the cells below that continue it
            var grid = rows.Select(r => { var col = 0; return r.Elements<W.TableCell>().Select(c => { var span = c.TableCellProperties?.GridSpan?.Val?.Value ?? 1; var at = col; col += span; return (c, at, span); }).ToList(); }).ToList();
            var borders = t.GetFirstChild<W.TableProperties>()?.TableBorders is { } tb && tb.ChildElements.Any(b => b is W.BorderType bt && bt.Val?.Value != W.BorderValues.None && bt.Val?.Value != W.BorderValues.Nil);
            _sb.Append(borders ? "<table class=\"pg-table\" border=\"1\"><tbody>" : "<table class=\"pg-table\"><tbody>");
            for (var ri = 0; ri < rows.Count; ri++)
            {
                var header = rows[ri].TableRowProperties?.GetFirstChild<W.TableHeader>() is not null;
                _sb.Append("<tr>");
                foreach (var (c, at, span) in grid[ri])
                {
                    var vm = c.TableCellProperties?.VerticalMerge;
                    if (vm is not null && (vm.Val is null || vm.Val.Value == W.MergedCellValues.Continue)) continue;
                    var rowspan = 1;
                    if (vm?.Val?.Value == W.MergedCellValues.Restart)
                        for (var k = ri + 1; k < rows.Count; k++)
                        {
                            var below = grid[k].FirstOrDefault(x => x.at == at).c?.TableCellProperties?.VerticalMerge;
                            if (below is not null && (below.Val is null || below.Val.Value == W.MergedCellValues.Continue)) rowspan++; else break;
                        }
                    var tag = header ? "th" : "td";
                    var css = new List<string>();
                    if (c.TableCellProperties?.Shading?.Fill?.Value is string fill && HexRx().IsMatch(fill)) css.Add("background:#" + fill);
                    var va = c.TableCellProperties?.TableCellVerticalAlignment?.Val?.Value;
                    if (va == W.TableVerticalAlignmentValues.Center) css.Add("vertical-align:middle"); else if (va == W.TableVerticalAlignmentValues.Bottom) css.Add("vertical-align:bottom");
                    _sb.Append('<').Append(tag);
                    if (span > 1) _sb.Append(" colspan=\"").Append(span).Append('"');
                    if (rowspan > 1) _sb.Append(" rowspan=\"").Append(rowspan).Append('"');
                    if (css.Count > 0) _sb.Append(" style=\"").Append(string.Join(";", css)).Append('"');
                    _sb.Append('>');
                    var start = _sb.Length;
                    Blocks(c.ChildElements);
                    CloseLists();
                    if (_sb.Length == start) _sb.Append("<br>");
                    _sb.Append("</").Append(tag).Append('>');
                }
                _sb.Append("</tr>");
            }
            _sb.Append("</tbody></table>");
        }

        [GeneratedRegex(@"(?i)^heading(\d)$")] private static partial Regex HeadingRx();
        [GeneratedRegex("^[0-9A-Fa-f]{6}$")] private static partial Regex HexRx();
        [GeneratedRegex(@"(?i)^List (?:Bullet|Number|Continue) (\d)$")] private static partial Regex ListLevelRx();
        [GeneratedRegex(@"^[\p{L}\p{N} \-]+$")] private static partial Regex FontRx();
    }

    /// <summary>A file uploaded from the person's computer (no download): the same reading as a link.</summary>
    public static LinkedData ReadUploaded(byte[] bytes, string? name)
    {
        var kind = Sniff(bytes, "", name);
        LinkedData data;
        switch (kind)
        {
            case "docx":
                var html = DocxToHtml(bytes, out var info);
                data = new LinkedData { Kind = "doc", Html = html, Doc = info };
                break;
            case "pptx": data = ReadPptx(bytes); break;
            case "xlsx": data = ReadXlsx(bytes, null, true); break;
            case "csv": data = new LinkedData { Rows = ReadCsv(DecodeText(bytes)) }; break;
            default: throw new LinkException("Pick a Word (.docx), PowerPoint (.pptx) or Excel (.xlsx / .csv) file. Older .doc and .ppt files: save them in the newer format first.");
        }
        data.Source = "upload";
        data.Name = string.IsNullOrWhiteSpace(name) ? "File" : Path.GetFileNameWithoutExtension(name);
        return data;
    }
}
