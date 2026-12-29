using System.Globalization;
using System.IO.Compression;
using System.Text;
using System.Xml.Linq;

namespace Vaikunth.AnantaCanvas.Export;

/// <summary>Writes a drawing as an open .vsdx package: real shapes with outline, colours, words, details and links, and lines
/// joined to their shapes. Lengths are inches and run upwards in the file.</summary>
public static class VsdxWriter
{
    private static readonly XNamespace V = "http://schemas.microsoft.com/office/visio/2012/main", Rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
        Pr = "http://schemas.openxmlformats.org/package/2006/relationships", Ct = "http://schemas.openxmlformats.org/package/2006/content-types";
    private const string RT = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/", VR = "http://schemas.microsoft.com/visio/2010/relationships/";

    private static string N(double v) => (double.IsFinite(v) ? Math.Round(v, 6) : 0).ToString("0.######", CultureInfo.InvariantCulture);
    private static double In(double px) => px / 96;
    private static XElement Cell(string n, string v, string? u = null, string? f = null) =>
        new(V + "Cell", new XAttribute("N", n), new XAttribute("V", v), u is null ? null : new XAttribute("U", u), f is null ? null : new XAttribute("F", f));
    private static XElement Cell(string n, double v, string? u = null, string? f = null) => Cell(n, N(v), u, f);
    /// <summary>Characters that XML doesn't allow are left out.</summary>
    private static string Clean(string? s)
    {
        if (string.IsNullOrEmpty(s)) return "";
        var b = new StringBuilder(s.Length);
        for (var i = 0; i < s.Length; i++)
            if (char.IsHighSurrogate(s[i]) && i + 1 < s.Length && char.IsLowSurrogate(s[i + 1])) { b.Append(s[i]).Append(s[++i]); }
            else if (s[i] is '\t' or '\n' || (s[i] >= ' ' && !char.IsSurrogate(s[i]) && s[i] is not ('\uFFFE' or '\uFFFF'))) b.Append(s[i]);
        return b.ToString();
    }

    private sealed class PageCtx { public int Next = 1; public required FlatPage Page; public readonly Dictionary<string, int> Ids = []; public readonly List<(string Id, string File)> Media = []; public readonly Dictionary<string, int> LayerAt = []; }
    private sealed class Book { public readonly Dictionary<string, (string File, byte[] Bytes)> Media = []; public readonly Dictionary<string, FlatPage> Pages = []; public readonly Dictionary<string, string> Names = []; }

    public static byte[] Build(FlatDoc doc, string title)
    {
        if (doc.Pages.Count == 0) doc.Pages.Add(new FlatPage { Name = "Page 1" });
        var book = new Book(); var taken = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        for (var i = 0; i < doc.Pages.Count; i++)
        {
            var p = doc.Pages[i]; var name = Clean(p.Name).Trim(); if (name.Length == 0) name = $"Page {i + 1}"; if (name.Length > 31) name = name[..31];
            var one = name; for (var n = 2; !taken.Add(one); n++) one = $"{(name.Length > 26 ? name[..26] : name)} ({n})";
            book.Pages[p.Id] = p; book.Names[p.Id] = one;
        }
        using var ms = new MemoryStream();
        using (var zip = new ZipArchive(ms, ZipArchiveMode.Create, true))
        {
            void Put(string path, XElement root)
            {
                using var s = zip.CreateEntry(path, CompressionLevel.Fastest).Open();
                new XDocument(new XDeclaration("1.0", "utf-8", "yes"), root).Save(s, SaveOptions.DisableFormatting);
            }
            // background pages go in as such, and after the others
            var order = doc.Pages.OrderBy(p => p.IsBack).ToList(); var at = order.Select((p, i) => (p.Id, i)).DistinctBy(t => t.Id).ToDictionary(t => t.Id, t => t.i);
            var list = new XElement(V + "Pages", new XAttribute(XNamespace.Xml + "space", "preserve"), new XAttribute(XNamespace.Xmlns + "r", Rel.NamespaceName));
            for (var i = 0; i < order.Count; i++)
            {
                var p = order[i]; var ctx = new PageCtx { Page = p }; for (var n = 0; n < p.Layers.Count; n++) ctx.LayerAt[p.Layers[n].Id] = n;
                var body = Contents(p, ctx, book); Put($"visio/pages/page{i + 1}.xml", body);
                if (ctx.Media.Count > 0) Put($"visio/pages/_rels/page{i + 1}.xml.rels", new XElement(Pr + "Relationships", ctx.Media.Select(m => R(m.Id, RT + "image", "../media/" + m.File))));
                var sheet = new XElement(V + "PageSheet", new XAttribute("LineStyle", 0), new XAttribute("FillStyle", 0), new XAttribute("TextStyle", 0), Cell("PageWidth", In(p.W)), Cell("PageHeight", In(p.H)), Cell("PageScale", "1", "IN_F"), Cell("DrawingScale", "1", "IN_F"), Cell("DrawingSizeType", "3"), Cell("DrawingScaleType", "0"), Cell("PrintPageOrientation", p.W > p.H ? "2" : "1"), Cell("LineJumpStyle", "1"));
                if (p.Layers.Count > 0) sheet.Add(new XElement(V + "Section", new XAttribute("N", "Layer"), p.Layers.Select((l, n) => new XElement(V + "Row", new XAttribute("IX", n), Cell("Name", Clean(l.Name)), Cell("Color", "255"), Cell("Status", "0"), Cell("Visible", l.Off == 1 ? "0" : "1"), Cell("Print", l.Off == 1 ? "0" : "1"), Cell("Active", "0"), Cell("Lock", l.Lk == 1 ? "1" : "0"), Cell("Snap", "1"), Cell("Glue", "1"), Cell("NameUniv", Clean(l.Name))))));
                list.Add(new XElement(V + "Page", new XAttribute("ID", i), new XAttribute("NameU", book.Names[p.Id]), new XAttribute("Name", book.Names[p.Id]), p.IsBack == 1 ? new XAttribute("Background", 1) : null,
                    p.Under is not null && at.TryGetValue(p.Under, out var bk) && order[bk].IsBack == 1 ? new XAttribute("BackPage", bk) : null, new XAttribute("ViewScale", "-1"), new XAttribute("ViewCenterX", N(In(p.W) / 2)), new XAttribute("ViewCenterY", N(In(p.H) / 2)), sheet, new XElement(V + "Rel", new XAttribute(Rel + "id", $"rId{i + 1}"))));
            }
            Put("visio/pages/pages.xml", list);
            Put("visio/pages/_rels/pages.xml.rels", new XElement(Pr + "Relationships", order.Select((_, i) => R($"rId{i + 1}", VR + "page", $"page{i + 1}.xml"))));
            Put("visio/document.xml", Document());
            Put("visio/_rels/document.xml.rels", new XElement(Pr + "Relationships", R("rId1", VR + "pages", "pages/pages.xml")));
            Put("_rels/.rels", new XElement(Pr + "Relationships", R("rId1", VR + "document", "visio/document.xml"), R("rId2", "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties", "docProps/core.xml"), R("rId3", RT + "extended-properties", "docProps/app.xml")));
            XNamespace cp = "http://schemas.openxmlformats.org/package/2006/metadata/core-properties", dc = "http://purl.org/dc/elements/1.1/", dt = "http://purl.org/dc/terms/", xsi = "http://www.w3.org/2001/XMLSchema-instance", ep = "http://schemas.openxmlformats.org/officeDocument/2006/extended-properties";
            Put("docProps/core.xml", new XElement(cp + "coreProperties", new XAttribute(XNamespace.Xmlns + "dc", dc.NamespaceName), new XAttribute(XNamespace.Xmlns + "dcterms", dt.NamespaceName), new XAttribute(XNamespace.Xmlns + "xsi", xsi.NamespaceName), new XElement(dc + "title", Clean(title)), new XElement(dc + "creator", Clean(doc.By)), new XElement(dt + "created", new XAttribute(xsi + "type", "dcterms:W3CDTF"), DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ"))));
            Put("docProps/app.xml", new XElement(ep + "Properties", new XElement(ep + "Application", "Ananta Canvas"), new XElement(ep + "AppVersion", "16.0000")));
            foreach (var m in book.Media.Values) { using var s = zip.CreateEntry("visio/media/" + m.File, CompressionLevel.NoCompression).Open(); s.Write(m.Bytes); }
            Put("[Content_Types].xml", new XElement(Ct + "Types", D("rels", "application/vnd.openxmlformats-package.relationships+xml"), D("xml", "application/xml"), D("png", "image/png"), D("jpg", "image/jpeg"), D("gif", "image/gif"),
                O("/visio/document.xml", "application/vnd.ms-visio.drawing.main+xml"), O("/visio/pages/pages.xml", "application/vnd.ms-visio.pages+xml"), order.Select((_, i) => O($"/visio/pages/page{i + 1}.xml", "application/vnd.ms-visio.page+xml")),
                O("/docProps/core.xml", "application/vnd.openxmlformats-package.core-properties+xml"), O("/docProps/app.xml", "application/vnd.openxmlformats-officedocument.extended-properties+xml")));
        }
        return ms.ToArray();
        static XElement R(string id, string type, string target) => new(Pr + "Relationship", new XAttribute("Id", id), new XAttribute("Type", type), new XAttribute("Target", target));
        static XElement D(string e, string t) => new(Ct + "Default", new XAttribute("Extension", e), new XAttribute("ContentType", t));
        static XElement O(string p, string t) => new(Ct + "Override", new XAttribute("PartName", p), new XAttribute("ContentType", t));
    }

    private static XElement Document() => new(V + "VisioDocument", new XAttribute(XNamespace.Xmlns + "r", Rel.NamespaceName), new XAttribute(XNamespace.Xml + "space", "preserve"),
        new XElement(V + "DocumentSettings", new XAttribute("TopPage", 0), new XAttribute("DefaultTextStyle", 0), new XAttribute("DefaultLineStyle", 0), new XAttribute("DefaultFillStyle", 0), new XAttribute("DefaultGuideStyle", 0), new XElement(V + "GlueSettings", 9), new XElement(V + "SnapSettings", 65847), new XElement(V + "SnapExtensions", 34), new XElement(V + "DynamicGridEnabled", 1)),
        new XElement(V + "Colors"), new XElement(V + "FaceNames", new[] { "Calibri", "Inter", "Noto Sans", "Nirmala UI" }.Select(f => new XElement(V + "FaceName", new XAttribute("NameU", f)))),
        new XElement(V + "StyleSheets", new XElement(V + "StyleSheet", new XAttribute("ID", 0), new XAttribute("NameU", "No Style"), new XAttribute("Name", "No Style"),
            Cell("EnableLineProps", "1"), Cell("EnableFillProps", "1"), Cell("EnableTextProps", "1"), Cell("LineWeight", In(1.5)), Cell("LineColor", "#000000"), Cell("LinePattern", "1"), Cell("Rounding", "0"), Cell("EndArrowSize", "2"), Cell("BeginArrow", "0"), Cell("EndArrow", "0"), Cell("LineCap", "0"), Cell("BeginArrowSize", "2"),
            Cell("FillForegnd", "#FFFFFF"), Cell("FillBkgnd", "#FFFFFF"), Cell("FillPattern", "1"), Cell("ShdwPattern", "0"), Cell("LeftMargin", "0"), Cell("RightMargin", "0"), Cell("TopMargin", "0"), Cell("BottomMargin", "0"), Cell("VerticalAlign", "1"), Cell("TextDirection", "0"),
            new XElement(V + "Section", new XAttribute("N", "Character"), new XElement(V + "Row", new XAttribute("IX", 0), Cell("Font", "Calibri"), Cell("Color", "#000000"), Cell("Style", "0"), Cell("Size", 12.0 / 72))),
            new XElement(V + "Section", new XAttribute("N", "Paragraph"), new XElement(V + "Row", new XAttribute("IX", 0), Cell("SpLine", "-1.2"), Cell("HorzAlign", "1"))))));

    // ------------------------------------------------------------ one page
    private static XElement Contents(FlatPage p, PageCtx c, Book book)
    {
        var shapes = new XElement(V + "Shapes"); var connects = new XElement(V + "Connects");
        var back = p.Back.Where((q, i) => !(i == 0 && q.K == "p" && (q.F ?? "#FFFFFF") == "#FFFFFF" && q.S is null)).ToList();
        if (back.Count > 0) shapes.Add(Shape(new FlatItem { Id = "", N = "Page look", W = p.W, H = p.H, P = back }, p.H, c, book, null));
        foreach (var it in p.Items) if (it.Id.Length > 0) c.Ids.TryAdd(it.Id, 0);
        foreach (var it in p.Items) if (it.Line == 0) c.Ids[it.Id] = -1;
        // ids are given in drawing order, but lines have to know their shapes: number the shapes that are joined first
        foreach (var it in p.Items.Where(i => i.Line == 0)) c.Ids[it.Id] = c.Next++;
        foreach (var it in p.Items) shapes.Add(it.Line == 1 ? Line(it, p.H, c, connects) : Shape(it, p.H, c, book, c.Ids[it.Id]));
        return new XElement(V + "PageContents", new XAttribute(XNamespace.Xmlns + "r", Rel.NamespaceName), new XAttribute(XNamespace.Xml + "space", "preserve"), shapes, connects.HasElements ? connects : null);
    }

    private static XElement New(string type, string? name, int id) => new(V + "Shape", new XAttribute("ID", id), name is null ? null : new XAttribute("NameU", $"{Clean(name)}.{id}"), name is null ? null : new XAttribute("Name", $"{Clean(name)}.{id}"), new XAttribute("Type", type), new XAttribute("LineStyle", 0), new XAttribute("FillStyle", 0), new XAttribute("TextStyle", 0));
    private static void Place(XElement s, double cx, double cy, double w, double h, double deg)
    {
        s.Add(Cell("PinX", cx), Cell("PinY", cy), Cell("Width", w), Cell("Height", h), Cell("LocPinX", w / 2, null, "Width*0.5"), Cell("LocPinY", h / 2, null, "Height*0.5"), Cell("Angle", -deg * Math.PI / 180), Cell("FlipX", "0"), Cell("FlipY", "0"), Cell("ResizeMode", "0"));
    }
    private static void Paint(XElement s, string? fill, string? line, double w, bool dash, double see)
    {
        s.Add(Cell("LineWeight", In(Math.Max(.25, w))), Cell("LineColor", line ?? "#000000"), Cell("LinePattern", line is null ? "0" : dash ? "2" : "1"), Cell("FillForegnd", fill ?? "#FFFFFF"), Cell("FillPattern", fill is null ? "0" : "1"));
        if (see < .995) s.Add(Cell("FillForegndTrans", 1 - see), Cell("LineColorTrans", 1 - see));
    }

    /// <summary>One outline as a Geometry section. Points are px inside (0,0,w,h); in the file they are shares of the size.</summary>
    private static XElement Geometry(double[] d, int ix, double x0, double y0, double w, double h, bool noFill, bool noLine)
    {
        var g = new XElement(V + "Section", new XAttribute("N", "Geometry"), new XAttribute("IX", ix), Cell("NoFill", noFill ? "1" : "0"), Cell("NoLine", noLine ? "1" : "0"), Cell("NoShow", "0"), Cell("NoSnap", "0"), Cell("NoQuickDrag", "0"));
        var i = 0; var row = 1; double sx = 0, sy = 0, px = 0, py = 0; var open = false;
        double X(double v) => w > 0 ? (v - x0) / w : 0; double Y(double v) => h > 0 ? 1 - (v - y0) / h : 0;
        void Add(string t, params (string, double)[] c) => g.Add(new XElement(V + "Row", new XAttribute("T", t), new XAttribute("IX", row++), c.Select(q => Cell(q.Item1, q.Item2))));
        while (i < d.Length)
        {
            var k = (int)d[i++];
            if (k == 0 && i + 1 < d.Length) { sx = px = d[i]; sy = py = d[i + 1]; i += 2; Add("RelMoveTo", ("X", X(px)), ("Y", Y(py))); open = true; }
            else if (k == 1 && i + 1 < d.Length) { px = d[i]; py = d[i + 1]; i += 2; Add("RelLineTo", ("X", X(px)), ("Y", Y(py))); }
            else if (k == 2 && i + 5 < d.Length) { Add("RelCubBezTo", ("X", X(d[i + 4])), ("Y", Y(d[i + 5])), ("A", X(d[i])), ("B", Y(d[i + 1])), ("C", X(d[i + 2])), ("D", Y(d[i + 3]))); px = d[i + 4]; py = d[i + 5]; i += 6; }
            else if (k == 3) { if (open && (Math.Abs(px - sx) > .001 || Math.Abs(py - sy) > .001)) { Add("RelLineTo", ("X", X(sx)), ("Y", Y(sy))); px = sx; py = sy; } }
            else break;
        }
        return g;
    }
    private static (double X, double Y, double W, double H) Box(double[] d)
    {
        double a = 1e9, b = 1e9, c = -1e9, e = -1e9; var i = 0;
        while (i < d.Length) { var n = (int)d[i++] switch { 2 => 6, 3 => 0, _ => 2 }; for (var j = 0; j + 1 < n && i + j + 1 < d.Length; j += 2) { a = Math.Min(a, d[i + j]); c = Math.Max(c, d[i + j]); b = Math.Min(b, d[i + j + 1]); e = Math.Max(e, d[i + j + 1]); } i += n; }
        return a > c ? (0, 0, 1, 1) : (a, b, Math.Max(.01, c - a), Math.Max(.01, e - b));
    }

    private static XElement Shape(FlatItem it, double pageH, PageCtx c, Book book, int? given)
    {
        double w = Math.Max(.5, it.W), h = Math.Max(.5, it.H); var id = given ?? c.Next++;
        var prims = it.P.Where(p => !(p.K == "p" && p.O is < .12)).ToList(); var paths = prims.Where(p => p.K == "p").ToList();
        // one fill and one line for everything: a single shape. Otherwise a group of simple ones.
        var fills = paths.Where(p => p.F is not null).Select(p => p.F).Distinct().ToList(); var lines = paths.Where(p => p.S is not null).Select(p => (p.S, p.W, p.Dash)).Distinct().ToList();
        var single = prims.Count == paths.Count && fills.Count <= 1 && lines.Count <= 1;
        var pic = prims.Count == 1 && prims[0].K == "i" ? prims[0] : null;
        var s = New(pic is not null ? "Foreign" : single ? "Shape" : "Group", it.N, id);
        Place(s, In(it.X + w / 2), In(pageH - it.Y - h / 2), In(w), In(h), it.R);
        if (single) { var l = lines.FirstOrDefault(); Paint(s, fills.FirstOrDefault(), l.S, l.W, l.Dash == 1, it.O); }
        if (it.Ly is not null && c.LayerAt.TryGetValue(it.Ly, out var ly)) s.Add(Cell("LayerMember", ly.ToString()));
        if (it.Tx is { } t) TextCells(s, t.X, t.Y, t.W, t.H, w, h, t.Va);
        if (!string.IsNullOrEmpty(it.Note)) s.Add(Cell("Comment", Clean(it.Note), "STR"));
        if (it.Data is { Count: > 0 }) s.Add(new XElement(V + "Section", new XAttribute("N", "Property"), it.Data.Where(d => d.Length > 1).Select((d, i) => new XElement(V + "Row", new XAttribute("N", $"Row_{i + 1}"), Cell("Value", Clean(d[1]), "STR"), Cell("Prompt", ""), Cell("Label", Clean(d[0])), Cell("Format", ""), Cell("SortKey", ""), Cell("Type", "0"), Cell("Invisible", "0")))));
        var go = it.Go is not null && book.Names.TryGetValue(it.Go, out var pageName) ? pageName : null;
        if (it.Url is not null || go is not null) s.Add(new XElement(V + "Section", new XAttribute("N", "Hyperlink"), new XElement(V + "Row", new XAttribute("N", "Row_1"), Cell("Description", ""), Cell("Address", Clean(it.Url ?? "")), Cell("SubAddress", go ?? ""), Cell("ExtraInfo", ""), Cell("Frame", ""), Cell("NewWindow", "0"), Cell("Default", "1"), Cell("Invisible", "0"))));
        if (it.Tx is { } t2) Characters(s, t2);
        if (pic is not null) Picture(s, pic, c, book);
        else if (single) { var n = 0; foreach (var p in paths) s.Add(Geometry(p.D, n++, 0, 0, w, h, p.F is null, p.S is null)); }
        if (it.Tx is { } t3) s.Add(Words(t3));
        if (pic is null && !single)
        {
            var kids = new XElement(V + "Shapes");
            foreach (var p in prims)
            {
                var kid = c.Next++;
                if (p.K == "p")
                {
                    var b = Box(p.D); var k = New("Shape", null, kid); Place(k, In(b.X + b.W / 2), In(h - b.Y - b.H / 2), In(b.W), In(b.H), 0); Paint(k, p.F, p.S, p.W, p.Dash == 1, (p.O ?? 1) * it.O);
                    k.Add(Geometry(p.D, 0, b.X, b.Y, b.W, b.H, p.F is null, p.S is null)); kids.Add(k);
                }
                else if (p.K == "t")
                {
                    double tw = Math.Max(4, p.Tw) + 8, th = p.Z * 1.3, a = p.R * Math.PI / 180, off = p.A == "middle" ? 0 : p.A == "end" ? -p.Tw / 2 : p.Tw / 2, up = -p.Z * .35;   // the middle of the words, from where they start
                    double cx = p.X + off * Math.Cos(a) - up * Math.Sin(a), cy = p.Y + off * Math.Sin(a) + up * Math.Cos(a); var k = New("Shape", null, kid); Place(k, In(cx), In(h - cy), In(tw), In(th), p.R); Paint(k, null, null, 1, false, 1);
                    var tx = new FlatText { W = tw, H = th, Z = p.Z, C = p.F, Ff = p.Ff, B = p.B, I = p.I, Runs = [new FlatRun { T = p.T ?? "" }] }; TextCells(k, 0, 0, tw, th, tw, th, "middle"); Characters(k, tx); k.Add(Words(tx)); kids.Add(k);
                }
                else { var k = New("Foreign", null, kid); Place(k, In(p.X + p.W / 2), In(h - p.Y - p.H / 2), In(Math.Max(1, p.W)), In(Math.Max(1, p.H)), 0); if (Picture(k, p, c, book)) kids.Add(k); }
            }
            s.Add(kids);
        }
        return s;
    }

    private static void TextCells(XElement s, double x, double y, double w, double h, double sw, double sh, string va)
    {
        s.Add(Cell("LeftMargin", "0"), Cell("RightMargin", "0"), Cell("TopMargin", "0"), Cell("BottomMargin", "0"), Cell("VerticalAlign", va == "top" ? "0" : va == "bottom" ? "2" : "1"),
            Cell("TxtPinX", In(x + w / 2)), Cell("TxtPinY", In(sh - y - h / 2)), Cell("TxtWidth", In(Math.Max(1, w))), Cell("TxtHeight", In(Math.Max(1, h))), Cell("TxtLocPinX", In(Math.Max(1, w) / 2), null, "TxtWidth*0.5"), Cell("TxtLocPinY", In(Math.Max(1, h) / 2), null, "TxtHeight*0.5"), Cell("TxtAngle", "0"));
    }
    private static void Characters(XElement s, FlatText t)
    {
        var runs = t.Runs ?? [new FlatRun { T = t.T ?? "" }]; var font = string.IsNullOrEmpty(t.Ff) || t.Ff == "Inter" ? "Calibri" : Clean(t.Ff);
        s.Add(new XElement(V + "Section", new XAttribute("N", "Character"), runs.Select((r, i) => new XElement(V + "Row", new XAttribute("IX", i), Cell("Font", font), Cell("Color", r.C ?? t.C ?? "#000000"), Cell("Style", ((r.B ?? t.B) == 1 ? 1 : 0) | ((r.I ?? t.I) == 1 ? 2 : 0) | ((r.U ?? t.U) == 1 ? 4 : 0)), Cell("Size", In(r.Z ?? t.Z), "PT")))),
            new XElement(V + "Section", new XAttribute("N", "Paragraph"), new XElement(V + "Row", new XAttribute("IX", 0), Cell("SpLine", "-1.2"), Cell("HorzAlign", t.Al == "left" ? "0" : t.Al == "right" ? "2" : "1"))));
    }
    private static XElement Words(FlatText t)
    {
        var x = new XElement(V + "Text"); var runs = t.Runs ?? [new FlatRun { T = t.T ?? "" }]; x.Add(new XElement(V + "pp", new XAttribute("IX", 0)));
        for (var i = 0; i < runs.Count; i++) { x.Add(new XElement(V + "cp", new XAttribute("IX", i))); x.Add(new XText(Clean(runs[i].T))); }
        return x;
    }

    private static bool Picture(XElement s, FlatPrim p, PageCtx c, Book book)
    {
        var src = p.Src ?? ""; var cut = src.IndexOf(";base64,", StringComparison.Ordinal); if (cut < 0 || !src.StartsWith("data:image/", StringComparison.Ordinal)) return false;
        var kind = src[11..cut]; var ext = kind switch { "png" => "png", "jpeg" or "jpg" => "jpg", "gif" => "gif", _ => null }; if (ext is null) return false;
        if (!book.Media.TryGetValue(src, out var m)) { byte[] b; try { b = Convert.FromBase64String(src[(cut + 8)..]); } catch (FormatException) { return false; } book.Media[src] = m = ($"image{book.Media.Count + 1}.{ext}", b); }
        var rid = c.Media.FirstOrDefault(q => q.File == m.File).Id; if (rid is null) { rid = $"rId{c.Media.Count + 1}"; c.Media.Add((rid, m.File)); }
        double w = p.Crop is { Length: 4 } k ? k[2] : p.W, h = p.Crop is { Length: 4 } k2 ? k2[3] : p.H, ox = p.Crop is { Length: 4 } k3 ? p.X - k3[0] : 0, oy = p.Crop is { Length: 4 } k4 ? k4[1] + k4[3] - (p.Y + p.H) : 0;
        s.Add(Cell("ImgOffsetX", In(ox)), Cell("ImgOffsetY", In(oy)), Cell("ImgWidth", In(p.W)), Cell("ImgHeight", In(p.H)), Cell("LinePattern", "0"), Cell("FillPattern", "0"));
        s.Add(Geometry([0, 0, 0, 1, w, 0, 1, w, h, 1, 0, h, 3], 0, 0, 0, w, h, true, true));
        s.Add(new XElement(V + "ForeignData", new XAttribute("ForeignType", "Bitmap"), new XAttribute("CompressionType", ext == "png" ? "PNG" : ext == "jpg" ? "JPEG" : "GIF"), new XElement(V + "Rel", new XAttribute(Rel + "id", rid))));
        return true;
    }

    // ------------------------------------------------------------ lines, joined to their shapes
    private static int Arrow(string? k) => k switch { "arrow" => 4, "big" => 13, "open" => 3, "hollow" => 14, "dot" => 10, _ => 0 };
    private static XElement Line(FlatItem it, double pageH, PageCtx c, XElement connects)
    {
        var id = c.Next++; var path = it.P.FirstOrDefault(p => p.K == "p")?.D ?? []; var pts = Steps(path);
        var a = it.Ends is { Count: > 1 } ? it.Ends[0] : pts.Count > 0 ? pts[0] : [0, 0]; var b = it.Ends is { Count: > 1 } ? it.Ends[^1] : pts.Count > 0 ? pts[^1] : [0, 0];
        if (pts.Count < 2) pts = [a, b]; else { pts[0] = a; pts[^1] = b; }
        double bx = In(a[0]), by = In(pageH - a[1]), ex = In(b[0]), ey = In(pageH - b[1]), w = ex - bx, h = ey - by;
        var s = New("Shape", "Dynamic connector", id); int? A = it.A is not null && c.Ids.TryGetValue(it.A, out var ai) && ai > 0 ? ai : null, B = it.B is not null && c.Ids.TryGetValue(it.B, out var bi) && bi > 0 ? bi : null;
        s.Add(Cell("PinX", (bx + ex) / 2, null, "GUARD((BeginX+EndX)/2)"), Cell("PinY", (by + ey) / 2, null, "GUARD((BeginY+EndY)/2)"), Cell("Width", w, null, "GUARD(EndX-BeginX)"), Cell("Height", h, null, "GUARD(EndY-BeginY)"), Cell("LocPinX", w / 2, null, "GUARD(Width*0.5)"), Cell("LocPinY", h / 2, null, "GUARD(Height*0.5)"), Cell("Angle", "0", null, "GUARD(0DA)"), Cell("FlipX", "0", null, "GUARD(FALSE)"), Cell("FlipY", "0", null, "GUARD(FALSE)"),
            Cell("BeginX", bx, null, A is null ? null : "_WALKGLUE(BegTrigger,EndTrigger,WalkPreference)"), Cell("BeginY", by, null, A is null ? null : "_WALKGLUE(BegTrigger,EndTrigger,WalkPreference)"), Cell("EndX", ex, null, B is null ? null : "_WALKGLUE(EndTrigger,BegTrigger,WalkPreference)"), Cell("EndY", ey, null, B is null ? null : "_WALKGLUE(EndTrigger,BegTrigger,WalkPreference)"),
            Cell("ObjType", "2"), Cell("ConFixedCode", "6"), Cell("GlueType", "2"), Cell("WalkPreference", "0"));
        if (A is not null) { s.Add(Cell("BegTrigger", "2", null, $"_XFTRIGGER(Sheet.{A}!EventXFMod)")); connects.Add(Join(id, "BeginX", 9, A.Value)); }
        if (B is not null) { s.Add(Cell("EndTrigger", "2", null, $"_XFTRIGGER(Sheet.{B}!EventXFMod)")); connects.Add(Join(id, "EndX", 12, B.Value)); }
        var lw = it.P.FirstOrDefault()?.W ?? 1.5;
        s.Add(Cell("LineWeight", In(Math.Max(.25, lw))), Cell("LineColor", it.S ?? "#000000"), Cell("LinePattern", it.Dash switch { "dash" => "2", "dot" => "3", "dashdot" => "4", "longdash" => "16", _ => "1" }), Cell("FillPattern", "1"), Cell("FillForegnd", it.H1 is "arrow" or "diamond" || it.H2 is "arrow" or "diamond" ? it.S ?? "#000000" : "#FFFFFF"), Cell("BeginArrow", Arrow(it.H1).ToString()), Cell("EndArrow", Arrow(it.H2).ToString()), Cell("BeginArrowSize", "2"), Cell("EndArrowSize", "2"));
        if (it.O < .995) s.Add(Cell("LineColorTrans", 1 - it.O));
        if (it.Ly is not null && c.LayerAt.TryGetValue(it.Ly, out var ly)) s.Add(Cell("LayerMember", ly.ToString()));
        double LX(double x) => In(x) - bx; double LY(double y) => In(pageH - y) - by;
        if (it.Tx is { } t && !string.IsNullOrEmpty(t.T))
        {
            s.Add(Cell("LeftMargin", "0"), Cell("RightMargin", "0"), Cell("TopMargin", "0"), Cell("BottomMargin", "0"), Cell("VerticalAlign", "1"), Cell("TxtPinX", LX(t.X)), Cell("TxtPinY", LY(t.Y)), Cell("TxtWidth", In(t.W + 4)), Cell("TxtHeight", In(t.H + 2)), Cell("TxtLocPinX", In(t.W + 4) / 2, null, "TxtWidth*0.5"), Cell("TxtLocPinY", In(t.H + 2) / 2, null, "TxtHeight*0.5"), Cell("TxtAngle", "0"), Cell("TextBkgnd", "#FFFFFF"));
            Characters(s, t);
        }
        var g = new XElement(V + "Section", new XAttribute("N", "Geometry"), new XAttribute("IX", 0), Cell("NoFill", "1"), Cell("NoLine", "0"), Cell("NoShow", "0"), Cell("NoSnap", "0"));
        for (var i = 0; i < pts.Count; i++) g.Add(new XElement(V + "Row", new XAttribute("T", i == 0 ? "MoveTo" : "LineTo"), new XAttribute("IX", i + 1), Cell("X", LX(pts[i][0])), Cell("Y", LY(pts[i][1]))));
        s.Add(g);
        // ends that have no number of their own in the file are drawn as part of the line
        if (Arrow(it.H1) == 0 && it.H1 is not (null or "none") || Arrow(it.H2) == 0 && it.H2 is not (null or "none"))
        {
            var heads = (it.Heads ?? []).Where(q => q.K == "p" && !q.D.SequenceEqual(path)).ToList(); var n = 1; int first = it.H1 is null or "none" ? 0 : 1;
            for (var j = 0; j < heads.Count && j < 2; j++)
            {
                if (Arrow(j < first ? it.H1 : it.H2) != 0) continue; var row = 1; var hs = Steps(heads[j].D, out var starts);
                var hg = new XElement(V + "Section", new XAttribute("N", "Geometry"), new XAttribute("IX", n++), Cell("NoFill", heads[j].F is null ? "1" : "0"), Cell("NoLine", "0"), Cell("NoShow", "0"), Cell("NoSnap", "0"));
                for (var i = 0; i < hs.Count; i++) hg.Add(new XElement(V + "Row", new XAttribute("T", starts.Contains(i) ? "MoveTo" : "LineTo"), new XAttribute("IX", row++), Cell("X", LX(hs[i][0])), Cell("Y", LY(hs[i][1])))); s.Add(hg);
            }
        }
        if (it.Tx is { } t2 && !string.IsNullOrEmpty(t2.T)) s.Add(Words(t2));
        return s;
        static XElement Join(int from, string cell, int part, int to) => new(V + "Connect", new XAttribute("FromSheet", from), new XAttribute("FromCell", cell), new XAttribute("FromPart", part), new XAttribute("ToSheet", to), new XAttribute("ToCell", "PinX"), new XAttribute("ToPart", 3));
    }
    private static List<double[]> Steps(double[] d) => Steps(d, out _);
    /// <summary>A way as short straight steps, for lines.</summary>
    private static List<double[]> Steps(double[] d, out HashSet<int> starts)
    {
        var o = new List<double[]>(); starts = []; var i = 0; double x = 0, y = 0, sx = 0, sy = 0;
        while (i < d.Length)
        {
            var k = (int)d[i++];
            if (k == 0 && i + 1 < d.Length) { starts.Add(o.Count); x = sx = d[i]; y = sy = d[i + 1]; i += 2; o.Add([x, y]); }
            else if (k == 1 && i + 1 < d.Length) { x = d[i]; y = d[i + 1]; i += 2; o.Add([x, y]); }
            else if (k == 2 && i + 5 < d.Length)
            {
                double dist = Math.Abs(d[i + 4] - x) + Math.Abs(d[i + 5] - y); var n = dist < 30 ? 5 : 20;
                for (var j = 1; j <= n; j++) { double t = (double)j / n, u = 1 - t; o.Add([u * u * u * x + 3 * u * u * t * d[i] + 3 * u * t * t * d[i + 2] + t * t * t * d[i + 4], u * u * u * y + 3 * u * u * t * d[i + 1] + 3 * u * t * t * d[i + 3] + t * t * t * d[i + 5]]); }
                x = d[i + 4]; y = d[i + 5]; i += 6;
            }
            else if (k == 3) { o.Add([sx, sy]); x = sx; y = sy; }
            else break;
        }
        return o;
    }
}
