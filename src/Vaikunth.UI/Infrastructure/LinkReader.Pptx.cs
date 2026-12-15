using System.Net;
using System.Text;
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using A = DocumentFormat.OpenXml.Drawing;
using P = DocumentFormat.OpenXml.Presentation;

namespace Vaikunth.UI.Infrastructure;

/// <summary>One slide of a linked PowerPoint or Google Slides file, as boxes Vishwaroopa Slides can show.</summary>
public sealed class LinkedSlide
{
    public List<LinkedBox> Boxes { get; set; } = [];
    public string Notes { get; set; } = "";
}

/// <summary>A box on a linked slide. X, Y, W and H are percentages of the slide; FontSize is in the editor's pixels.</summary>
public sealed class LinkedBox
{
    public string Kind { get; set; } = "text";     // text | image | table
    public string? Role { get; set; }               // title | subtitle
    public double X { get; set; }
    public double Y { get; set; }
    public double W { get; set; }
    public double H { get; set; }
    public string Html { get; set; } = "";
    public double FontSize { get; set; } = 24;
    public string? Align { get; set; }
    public string? Valign { get; set; }
    public string? Fill { get; set; }
    public string? Color { get; set; }
    public string? Src { get; set; }
    public double Rot { get; set; }
}

public static partial class LinkReader
{
    private const int MaxPicture = 6 * 1024 * 1024, MaxPictures = 20 * 1024 * 1024, MaxSlides = 300;

    /// <summary>
    /// A PowerPoint file (or Google Slides exported as one) as slides of text, pictures and tables: positions, sizes,
    /// bold / italic / underline, bullets, alignment, fill and text colours, and speaker notes. Charts, SmartArt,
    /// animations and themes are not read; the deck takes this file's theme.
    /// </summary>
    public static LinkedData ReadPptx(byte[] bytes)
    {
        using var doc = PresentationDocument.Open(new MemoryStream(bytes), false);
        var pp = doc.PresentationPart ?? throw new LinkException("That presentation is empty.");
        var size = pp.Presentation?.SlideSize;
        double cx = size?.Cx?.Value ?? 12192000, cy = size?.Cy?.Value ?? 6858000;
        var data = new LinkedData { Kind = "deck", AspectRatio = Math.Abs(cx / cy - 4.0 / 3) < 0.05 ? "4:3" : "16:9" };
        // the editor's slide is 960 (16:9) or 720 (4:3) pixels wide; one point of the file is this many pixels
        var pxPerPt = (data.AspectRatio == "4:3" ? 720.0 : 960.0) / (cx / 12700);
        var ctx = new DeckCtx(cx, cy, pxPerPt);
        foreach (var id in pp.Presentation?.SlideIdList?.Elements<P.SlideId>() ?? [])
        {
            if (data.Slides.Count >= MaxSlides) { data.Cut = true; break; }
            if (id.RelationshipId?.Value is not { } rid || pp.GetPartById(rid) is not SlidePart sp) continue;
            if (sp.Slide?.Show?.Value == false) continue;
            var slide = new LinkedSlide();
            if (sp.Slide?.CommonSlideData?.ShapeTree is { } tree) Walk(tree, sp, ctx, slide.Boxes, null);
            slide.Notes = NotesOf(sp);
            data.Slides.Add(slide);
        }
        if (data.Slides.Count == 0) throw new LinkException("That presentation has no slides.");
        data.Cut |= ctx.PicturesLeftOut;
        return data;
    }

    private sealed class DeckCtx(double cx, double cy, double pxPerPt)
    {
        public double Cx = cx, Cy = cy, PxPerPt = pxPerPt;
        public long PictureBytes;
        public bool PicturesLeftOut;
    }

    /// <summary>Maps a group's child space onto the slide (a:grpSpPr chOff/chExt to off/ext).</summary>
    private sealed record Frame(double Ox, double Oy, double Sx, double Sy, double Cx0, double Cy0)
    {
        public (double X, double Y, double W, double H) Map(double x, double y, double w, double h) => (Ox + (x - Cx0) * Sx, Oy + (y - Cy0) * Sy, w * Sx, h * Sy);
    }

    private static void Walk(OpenXmlCompositeElement tree, SlidePart sp, DeckCtx ctx, List<LinkedBox> boxes, Frame? frame)
    {
        foreach (var el in tree.Elements())
        {
            switch (el)
            {
                case P.Shape s: Shape(s, sp, ctx, boxes, frame); break;
                case P.Picture pic: Picture(pic, sp, ctx, boxes, frame); break;
                case P.GraphicFrame gf: Table(gf, ctx, boxes, frame); break;
                case P.GroupShape g:
                    var x = g.GroupShapeProperties?.TransformGroup;
                    Frame? inner = frame;
                    if (x?.Offset is { } off && x.Extents is { } ext && x.ChildOffset is { } co && x.ChildExtents is { } ce)
                    {
                        double sx = ce.Cx?.Value > 0 ? (ext.Cx?.Value ?? 0) / (double)ce.Cx!.Value : 1, sy = ce.Cy?.Value > 0 ? (ext.Cy?.Value ?? 0) / (double)ce.Cy!.Value : 1;
                        var (ox, oy, _, _) = frame?.Map(off.X?.Value ?? 0, off.Y?.Value ?? 0, 0, 0) ?? (off.X?.Value ?? 0, off.Y?.Value ?? 0, 0, 0);
                        inner = new Frame(ox, oy, sx * (frame?.Sx ?? 1), sy * (frame?.Sy ?? 1), co.X?.Value ?? 0, co.Y?.Value ?? 0);
                    }
                    Walk(g, sp, ctx, boxes, inner);
                    break;
            }
        }
    }

    private static bool Place(LinkedBox b, A.Transform2D? xf, OpenXmlElement? fallback, DeckCtx ctx, Frame? frame)
    {
        var off = xf?.Offset; var ext = xf?.Extents;
        if ((off is null || ext is null) && fallback is not null)
        {
            var f = fallback.Descendants<A.Transform2D>().FirstOrDefault();
            off = f?.Offset; ext = f?.Extents;
        }
        if (off is null || ext is null) return false;
        double x = off.X?.Value ?? 0, y = off.Y?.Value ?? 0, w = ext.Cx?.Value ?? 0, h = ext.Cy?.Value ?? 0;
        if (frame is not null) (x, y, w, h) = frame.Map(x, y, w, h);
        b.X = Math.Round(x / ctx.Cx * 100, 2); b.Y = Math.Round(y / ctx.Cy * 100, 2);
        b.W = Math.Round(Math.Max(1, w / ctx.Cx * 100), 2); b.H = Math.Round(Math.Max(1, h / ctx.Cy * 100), 2);
        if (xf?.Rotation?.Value is int r && r != 0) b.Rot = Math.Round(r / 60000.0, 1);
        return true;
    }

    /// <summary>The layout's (or else the master's) placeholder of the same type and index, for position and size.</summary>
    private static OpenXmlElement? Inherited(SlidePart sp, P.PlaceholderShape? ph)
    {
        if (ph is null) return null;
        var type = ph.Type?.Value; var idx = ph.Index?.Value;
        static bool Same(P.PlaceholderShape? a, P.PlaceholderValues? type, uint? idx)
        {
            if (a is null) return false;
            var at = a.Type?.Value;
            if (type is not null && at is not null) return Norm(at.Value) == Norm(type.Value);
            return idx is not null && a.Index?.Value == idx;
        }
        // a centred title matches a title, and a content placeholder matches a body
        static P.PlaceholderValues Norm(P.PlaceholderValues v) => v == P.PlaceholderValues.CenteredTitle ? P.PlaceholderValues.Title : v == P.PlaceholderValues.Object ? P.PlaceholderValues.Body : v;
        IEnumerable<P.Shape> shapes(OpenXmlElement? root) => root?.Descendants<P.Shape>() ?? [];
        var layout = sp.SlideLayoutPart;
        var hit = shapes(layout?.SlideLayout).FirstOrDefault(s => Same(s.NonVisualShapeProperties?.ApplicationNonVisualDrawingProperties?.GetFirstChild<P.PlaceholderShape>(), type, idx));
        if (hit?.ShapeProperties?.Transform2D is not null) return hit;
        var master = layout?.SlideMasterPart?.SlideMaster;
        var mtype = type ?? (idx is not null ? P.PlaceholderValues.Body : null);
        return shapes(master).FirstOrDefault(s => Same(s.NonVisualShapeProperties?.ApplicationNonVisualDrawingProperties?.GetFirstChild<P.PlaceholderShape>(), mtype, null));
    }

    private static void Shape(P.Shape s, SlidePart sp, DeckCtx ctx, List<LinkedBox> boxes, Frame? frame)
    {
        var ph = s.NonVisualShapeProperties?.ApplicationNonVisualDrawingProperties?.GetFirstChild<P.PlaceholderShape>();
        var phType = ph?.Type?.Value;
        // dates, footers and slide numbers come from the deck's own footer settings
        if (phType == P.PlaceholderValues.DateAndTime || phType == P.PlaceholderValues.Footer || phType == P.PlaceholderValues.SlideNumber) return;
        var isTitle = phType == P.PlaceholderValues.Title || phType == P.PlaceholderValues.CenteredTitle;
        var isSub = phType == P.PlaceholderValues.SubTitle;
        var isBody = ph is not null && !isTitle && !isSub && (phType is null || phType == P.PlaceholderValues.Body || phType == P.PlaceholderValues.Object);
        var b = new LinkedBox { Role = isTitle ? "title" : isSub ? "subtitle" : null };
        if (!Place(b, s.ShapeProperties?.Transform2D, Inherited(sp, ph), ctx, frame)) return;
        var fill = s.ShapeProperties?.GetFirstChild<A.SolidFill>();
        if (fill is not null && Rgb(fill) is { } fc) b.Fill = fc;
        var defSize = isTitle ? 40.0 : isSub ? 24 : isBody ? 24 : 18;
        var (html, size, align, color) = Text(s.TextBody, isBody, defSize);
        if (html.Length == 0 && b.Fill is null) return;   // empty placeholder or empty frame
        b.Html = html; b.FontSize = Math.Round(Math.Clamp(size * ctx.PxPerPt, 8, 160), 1); b.Align = align; b.Color = color;
        var anchor = s.TextBody?.BodyProperties?.Anchor?.Value;
        b.Valign = anchor == A.TextAnchoringTypeValues.Center ? "middle" : anchor == A.TextAnchoringTypeValues.Bottom ? "bottom" : null;
        b.Valign ??= isTitle ? "middle" : "top";
        boxes.Add(b);
    }

    /// <summary>A text body as safe HTML, with the first font size and alignment found and the text colour if it's one colour.</summary>
    private static (string Html, double Size, string? Align, string? Color) Text(OpenXmlElement? body, bool bullets, double defSize)
    {
        if (body is null) return ("", defSize, null, null);
        var sb = new StringBuilder(); double? size = null; string? align = null; var colors = new HashSet<string>(); var anyRun = false;
        var listOpen = 0;   // nesting depth of open <ul>
        void CloseLists(int to) { while (listOpen > to) { sb.Append("</ul>"); listOpen--; } }
        foreach (var p in body.Elements<A.Paragraph>())
        {
            var pPr = p.ParagraphProperties;
            var lvl = pPr?.Level?.Value ?? 0;
            var bulleted = pPr?.GetFirstChild<A.NoBullet>() is null && (bullets || pPr?.GetFirstChild<A.CharacterBullet>() is not null || pPr?.GetFirstChild<A.AutoNumberedBullet>() is not null);
            if (align is null && pPr?.Alignment?.Value is { } al)
                align = al == A.TextAlignmentTypeValues.Center ? "center" : al == A.TextAlignmentTypeValues.Right ? "right" : al == A.TextAlignmentTypeValues.Justified ? "justify" : null;
            var inner = new StringBuilder();
            foreach (var x in p.ChildElements)
            {
                string? t = null; A.RunProperties? rp = null;
                if (x is A.Run r) { t = r.Text?.Text; rp = r.RunProperties; }
                else if (x is A.Field f) { t = f.Text?.Text; rp = f.RunProperties; }
                else if (x is A.Break) { inner.Append("<br>"); continue; }
                if (string.IsNullOrEmpty(t)) continue;
                anyRun = true;
                var s = WebUtility.HtmlEncode(t);
                if (rp?.Bold?.Value == true) s = "<b>" + s + "</b>";
                if (rp?.Italic?.Value == true) s = "<i>" + s + "</i>";
                if (rp?.Underline?.Value is { } u && u != A.TextUnderlineValues.None) s = "<u>" + s + "</u>";
                if (rp?.FontSize?.Value is int sz && size is null) size = sz / 100.0;
                if (rp?.GetFirstChild<A.SolidFill>() is { } sf && Rgb(sf) is { } c) colors.Add(c); else colors.Add("");
                inner.Append(s);
            }
            if (bulleted && inner.Length > 0)
            {
                var want = (int)Math.Min(lvl, 4) + 1;
                if (listOpen > want) CloseLists(want);
                while (listOpen < want) { sb.Append("<ul>"); listOpen++; }
                sb.Append("<li>").Append(inner).Append("</li>");
            }
            else
            {
                CloseLists(0);
                sb.Append("<div>").Append(inner.Length > 0 ? inner.ToString() : "<br>").Append("</div>");
            }
        }
        CloseLists(0);
        if (!anyRun) return ("", defSize, align, null);
        var html = sb.ToString();
        // drop empty lines at the end
        while (html.EndsWith("<div><br></div>")) html = html[..^"<div><br></div>".Length];
        var color = colors.Count == 1 && colors.First().Length > 0 ? colors.First() : null;
        return (html, size ?? defSize, align, color);
    }

    private static string? Rgb(A.SolidFill f)
    {
        var hex = f.RgbColorModelHex?.Val?.Value;
        return hex is { Length: 6 } ? "#" + hex.ToUpperInvariant() : null;
    }

    private static void Picture(P.Picture pic, SlidePart sp, DeckCtx ctx, List<LinkedBox> boxes, Frame? frame)
    {
        var rid = pic.BlipFill?.Blip?.Embed?.Value;
        if (rid is null || sp.GetPartById(rid) is not ImagePart ip) return;
        var b = new LinkedBox { Kind = "image" };
        var ph = pic.NonVisualPictureProperties?.ApplicationNonVisualDrawingProperties?.GetFirstChild<P.PlaceholderShape>();
        if (!Place(b, pic.ShapeProperties?.Transform2D, Inherited(sp, ph), ctx, frame)) return;
        using var s = ip.GetStream();
        using var ms = new MemoryStream();
        s.CopyTo(ms);
        if (ms.Length > MaxPicture || ctx.PictureBytes + ms.Length > MaxPictures) { ctx.PicturesLeftOut = true; return; }
        var type = ip.ContentType;
        // only picture types a browser shows (no .emf / .wmf / .tiff)
        if (type is not ("image/png" or "image/jpeg" or "image/gif" or "image/svg+xml" or "image/webp" or "image/bmp")) { ctx.PicturesLeftOut = true; return; }
        if (type == "image/svg+xml") return;   // an SVG can carry script; the PNG beside it (if any) is used instead
        ctx.PictureBytes += ms.Length;
        b.Src = "data:" + type + ";base64," + Convert.ToBase64String(ms.GetBuffer(), 0, (int)ms.Length);
        boxes.Add(b);
    }

    private static void Table(P.GraphicFrame gf, DeckCtx ctx, List<LinkedBox> boxes, Frame? frame)
    {
        var tbl = gf.Descendants<A.Table>().FirstOrDefault();
        if (tbl is null) return;
        var b = new LinkedBox { Kind = "table" };
        var t = gf.Transform;
        if (t?.Offset is null || t.Extents is null) return;
        double x = t.Offset.X?.Value ?? 0, y = t.Offset.Y?.Value ?? 0, w = t.Extents.Cx?.Value ?? 0, h = t.Extents.Cy?.Value ?? 0;
        if (frame is not null) (x, y, w, h) = frame.Map(x, y, w, h);
        b.X = Math.Round(x / ctx.Cx * 100, 2); b.Y = Math.Round(y / ctx.Cy * 100, 2); b.W = Math.Round(w / ctx.Cx * 100, 2); b.H = Math.Round(h / ctx.Cy * 100, 2);
        var sb = new StringBuilder("<table><tbody>"); double? size = null; var first = true;
        foreach (var tr in tbl.Elements<A.TableRow>())
        {
            sb.Append("<tr>");
            foreach (var tc in tr.Elements<A.TableCell>())
            {
                if (tc.HorizontalMerge?.Value == true || tc.VerticalMerge?.Value == true) continue;
                var tag = first ? "th" : "td";
                var (html, sz, _, _) = Text(tc.TextBody, false, 14);
                size ??= tc.TextBody?.Descendants<A.RunProperties>().FirstOrDefault(r => r.FontSize is not null)?.FontSize?.Value / 100.0;
                var span = (tc.GridSpan?.Value ?? 1) > 1 ? " colspan='" + tc.GridSpan!.Value + "'" : "";
                var rs = (tc.RowSpan?.Value ?? 1) > 1 ? " rowspan='" + tc.RowSpan!.Value + "'" : "";
                sb.Append('<').Append(tag).Append(span).Append(rs).Append('>').Append(html.Length > 0 ? html.Replace("<div>", "").Replace("</div>", "<br>").TrimEnd() : "<br>").Append("</").Append(tag).Append('>');
            }
            sb.Append("</tr>"); first = false;
        }
        b.Html = sb.Append("</tbody></table>").ToString().Replace("<br></td>", "</td>").Replace("<br></th>", "</th>");
        b.FontSize = Math.Round(Math.Clamp((size ?? 14) * ctx.PxPerPt, 8, 60), 1);
        boxes.Add(b);
    }

    private static string NotesOf(SlidePart sp)
    {
        var tree = sp.NotesSlidePart?.NotesSlide?.CommonSlideData?.ShapeTree;
        if (tree is null) return "";
        var body = tree.Descendants<P.Shape>().FirstOrDefault(s => s.NonVisualShapeProperties?.ApplicationNonVisualDrawingProperties?.GetFirstChild<P.PlaceholderShape>()?.Type?.Value == P.PlaceholderValues.Body);
        if (body?.TextBody is null) return "";
        return string.Join("\n", body.TextBody.Elements<A.Paragraph>().Select(p => string.Concat(p.Descendants<A.Text>().Select(t => t.Text)))).Trim();
    }
}
