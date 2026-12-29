using System.Globalization;
using System.IO.Compression;
using System.Text;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using System.Xml;
using System.Xml.Linq;

namespace Vaikunth.AnantaCanvas.Export;

/// <summary>Reads the shapes, lines, words, colours, details, layers and pictures of an open .vsdx drawing.
/// Known flowchart steps become the same steps here; every other shape keeps its own outline.</summary>
public static class VsdxReader
{
    public sealed record Result(JsonObject Doc, List<string> Notes);
    private const int MaxShapes = 6000; private const long MaxPart = 80L * 1024 * 1024, MaxAll = 300L * 1024 * 1024;

    // values the file gives by number
    private static readonly string[] Palette = ["#000000", "#FFFFFF", "#FF0000", "#00FF00", "#0000FF", "#FFFF00", "#FF00FF", "#00FFFF", "#800000", "#008000", "#000080", "#808000", "#800080", "#008080", "#C0C0C0", "#E6E6E6", "#CDCDCD", "#B3B3B3", "#9A9A9A", "#808080", "#666666", "#4D4D4D", "#333333", "#1A1A1A"];
    /// <summary>Common step names, as people call them in any drawing tool, and the step they are here.</summary>
    private static readonly Dictionary<string, string> Known = new(StringComparer.OrdinalIgnoreCase)
    {
        ["process"] = "step", ["step"] = "step", ["decision"] = "decision", ["start/end"] = "start", ["terminator"] = "start", ["start, end"] = "start", ["document"] = "document", ["data"] = "data", ["subprocess"] = "subflow", ["predefined process"] = "subflow", ["sub-flow"] = "subflow",
        ["database"] = "store", ["stored data"] = "store", ["store"] = "store", ["manual input"] = "typed", ["typed in"] = "typed", ["manual operation"] = "byhand", ["by hand"] = "byhand", ["preparation"] = "ready", ["get ready"] = "ready", ["delay"] = "wait", ["wait"] = "wait", ["off-page reference"] = "offpage", ["next page"] = "offpage", ["multiple documents"] = "docs", ["documents"] = "docs"
    };

    private sealed class Pack(ZipArchive zip)
    {
        private readonly Dictionary<string, ZipArchiveEntry> _all = zip.Entries.GroupBy(e => e.FullName.TrimStart('/'), StringComparer.OrdinalIgnoreCase).ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);
        private long _read;
        public bool Has(string p) => _all.ContainsKey(p);
        public byte[]? Bytes(string p)
        {
            if (!_all.TryGetValue(p, out var e)) return null;
            if (e.Length > MaxPart || (_read += e.Length) > MaxAll) throw new CanvasFileException("This drawing is too large to open here.");
            using var s = e.Open(); using var m = new MemoryStream(); var buf = new byte[81920]; int n; while ((n = s.Read(buf)) > 0) { if (m.Length + n > MaxPart) throw new CanvasFileException("This drawing is too large to open here."); m.Write(buf, 0, n); }
            return m.ToArray();
        }
        public XElement? Xml(string p)
        {
            var b = Bytes(p); if (b is null) return null;
            using var r = XmlReader.Create(new MemoryStream(b), new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null });
            return XDocument.Load(r, LoadOptions.PreserveWhitespace).Root;
        }
        public Dictionary<string, (string Type, string Target)> Rels(string part)
        {
            var at = part.LastIndexOf('/'); var dir = at < 0 ? "" : part[..at]; var x = Xml((dir.Length > 0 ? dir + "/" : "") + "_rels/" + part[(at + 1)..] + ".rels"); var o = new Dictionary<string, (string, string)>();
            foreach (var r in x?.Elements() ?? []) if ((string?)r.Attribute("TargetMode") != "External") o[(string?)r.Attribute("Id") ?? ""] = (((string?)r.Attribute("Type") ?? "").Split('/')[^1], Path(dir, (string?)r.Attribute("Target") ?? ""));
            return o;
        }
        private static string Path(string dir, string t)
        {
            if (t.StartsWith('/')) return t.TrimStart('/'); var p = new List<string>(dir.Split('/', StringSplitOptions.RemoveEmptyEntries));
            foreach (var s in t.Split('/')) if (s == "..") { if (p.Count > 0) p.RemoveAt(p.Count - 1); } else if (s is not ("." or "")) p.Add(s);
            return string.Join('/', p);
        }
    }

    private static IEnumerable<XElement> E(XElement? x, string n) => x?.Elements().Where(e => e.Name.LocalName == n) ?? [];
    private static string? At(XElement x, string n) => (string?)x.Attribute(n);
    private static double? D(string? s) => double.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out var v) && double.IsFinite(v) ? v : null;
    private static double R(double v) => double.IsFinite(v) ? Math.Round(v, 2) : 0;

    /// <summary>A shape together with where its missing values come from: its master, then the styles.</summary>
    private sealed class Sheet
    {
        public required XElement X; public Sheet? Base; public Book Book = null!; public string? MasterName; public string Part = "";
        private Dictionary<string, XElement>? _cells;
        private Dictionary<string, XElement> Cells => _cells ??= E(X, "Cell").GroupBy(c => At(c, "N") ?? "").ToDictionary(g => g.Key, g => g.Last());
        public XElement? Own(string n) => Cells.TryGetValue(n, out var c) && ((At(c, "F") ?? "") != "Inh" || !string.IsNullOrEmpty(At(c, "V"))) ? c : null;      // "Inh": the formula is the master's, the value is this shape's own
        public XElement? Cell(string n, string? style = null)
        {
            for (var s = this; s is not null; s = s.Base) if (s.Own(n) is { } c) return c;
            if (style is null) return null;
            for (var s = this; s is not null; s = s.Base) if (At(s.X, style) is { } id) return Book.Style(id, style, st => E(st, "Cell").FirstOrDefault(c => At(c, "N") == n && (At(c, "F") ?? "") != "Inh"));
            return null;
        }
        public double? Num(string n, string? style = null) => Cell(n, style) is { } c ? D(At(c, "V")) : null;
        public string? Str(string n) => Cell(n) is { } c ? At(c, "V") : null;
        /// <summary>A section with the master's rows below it: rows of the shape win, cell by cell.</summary>
        public List<(string Key, Dictionary<string, XElement> Cells, string? T)> Rows(string section, string? ix = null)
        {
            var chain = new List<XElement>(); for (var s = this; s is not null; s = s.Base) { var x = E(s.X, "Section").FirstOrDefault(q => At(q, "N") == section && (ix is null || (At(q, "IX") ?? "0") == ix)); if (x is not null) { if (At(x, "Del") == "1") break; chain.Insert(0, x); } }
            var o = new List<(string Key, Dictionary<string, XElement> Cells, string? T)>();
            foreach (var x in chain) foreach (var r in E(x, "Row"))
            {
                var k = At(r, "N") ?? At(r, "IX") ?? ""; var i = o.FindIndex(q => q.Key == k); if (At(r, "Del") == "1") { if (i >= 0) o.RemoveAt(i); continue; }
                if (i < 0) { o.Add((k, [], At(r, "T"))); i = o.Count - 1; } else if (At(r, "T") is { } t && t != o[i].T) o[i] = (k, [], t);
                foreach (var c in E(r, "Cell")) if ((At(c, "F") ?? "") != "Inh" || !string.IsNullOrEmpty(At(c, "V")) || !o[i].Cells.ContainsKey(At(c, "N") ?? "")) o[i].Cells[At(c, "N") ?? ""] = c;
            }
            return section == "Geometry" ? [.. o.OrderBy(r => D(r.Key) ?? 0)] : o;
        }
        public List<string> GeometryIds() { var ids = new SortedSet<int>(); var gone = new HashSet<int>(); for (var s = this; s is not null; s = s.Base) foreach (var q in E(s.X, "Section").Where(q => At(q, "N") == "Geometry")) { var i = (int)(D(At(q, "IX")) ?? 0); if (At(q, "Del") == "1") gone.Add(i); else if (!gone.Contains(i)) ids.Add(i); } return [.. ids.Select(i => i.ToString())]; }
        public string? GeometryCell(string ix, string n) { for (var s = this; s is not null; s = s.Base) { var x = E(s.X, "Section").FirstOrDefault(q => At(q, "N") == "Geometry" && (At(q, "IX") ?? "0") == ix); if (x is not null && E(x, "Cell").FirstOrDefault(c => At(c, "N") == n) is { } c) return At(c, "V"); } return null; }
        public XElement? TextOf() { for (var s = this; s is not null; s = s.Base) if (E(s.X, "Text").FirstOrDefault() is { } t) return t; return null; }
    }

    private sealed class Book
    {
        public required Pack Pack; public Dictionary<string, XElement> Styles = []; public Dictionary<int, string> Colors = []; public Dictionary<string, (string Name, XElement Contents, string Part)> Masters = []; public string[]? Theme; public Dictionary<string, string> Fonts = [];
        public JsonObject Img = []; public Dictionary<string, string> Media = []; public int Lost; public int Count; public bool Cut;
        public XElement? Style(string id, string kind, Func<XElement, XElement?> pick)
        {
            for (var n = 0; n < 12 && Styles.TryGetValue(id, out var s); n++) { if (pick(s) is { } c) return c; if (At(s, kind) is not { } up || up == id) break; id = up; }
            return null;
        }
        public string? Color(XElement? c)
        {
            if (c is null) return null; var v = At(c, "V") ?? ""; if (Regex.IsMatch(v, "^#[0-9A-Fa-f]{6}$")) return v.ToUpperInvariant();
            if (v == "Themed" || v.Length == 0) return null;
            if (int.TryParse(v, out var i)) return Colors.TryGetValue(i, out var q) ? q : i >= 0 && i < Palette.Length ? Palette[i] : null;
            var m = Regex.Match(At(c, "F") ?? "", @"RGB\((\d+),\s*(\d+),\s*(\d+)\)"); return m.Success ? $"#{int.Parse(m.Groups[1].Value) & 255:X2}{int.Parse(m.Groups[2].Value) & 255:X2}{int.Parse(m.Groups[3].Value) & 255:X2}" : null;
        }
    }

    // ------------------------------------------------------------ the file
    public static Result Read(Stream file)
    {
        using var zip = new ZipArchive(file, ZipArchiveMode.Read); var pack = new Pack(zip); var notes = new List<string>();
        var docPart = pack.Rels("").Values.FirstOrDefault(r => r.Type == "document").Target ?? "visio/document.xml"; if (!pack.Has(docPart)) throw new CanvasFileException("There is no drawing in this file. Only .vsdx, .vstx and .vssx can be opened.");
        var root = pack.Xml(docPart)!; var book = new Book { Pack = pack };
        foreach (var s in E(E(root, "StyleSheets").FirstOrDefault(), "StyleSheet")) book.Styles[At(s, "ID") ?? ""] = s;
        foreach (var c in E(E(root, "Colors").FirstOrDefault(), "ColorEntry")) if (int.TryParse(At(c, "IX"), out var i) && At(c, "RGB") is { Length: 7 } rgb) book.Colors[i] = rgb.ToUpperInvariant();
        foreach (var f in E(E(root, "FaceNames").FirstOrDefault(), "FaceName")) if (At(f, "ID") is { } id) book.Fonts[id] = At(f, "NameU") ?? At(f, "Name") ?? "";
        var rels = pack.Rels(docPart);
        if (rels.Values.FirstOrDefault(r => r.Type == "theme").Target is { } tp && pack.Xml(tp)?.Descendants().FirstOrDefault(x => x.Name.LocalName == "clrScheme") is { } scheme)
        {
            string Of(string n, string other) => scheme.Elements().FirstOrDefault(x => x.Name.LocalName == n)?.Elements().FirstOrDefault() is { } q && (At(q, "lastClr") ?? At(q, "val")) is { Length: 6 } hex ? "#" + hex.ToUpperInvariant() : other;
            book.Theme = [Of("dk1", "#1A1A1A"), Of("lt1", "#FFFFFF"), .. Enumerable.Range(1, 6).Select(n => Of("accent" + n, "#4472C4"))];
        }
        if (rels.Values.FirstOrDefault(r => r.Type == "masters").Target is { } mp && pack.Xml(mp) is { } masters)
        {
            var mr = pack.Rels(mp);
            foreach (var m in E(masters, "Master")) if (E(m, "Rel").FirstOrDefault()?.Attributes().FirstOrDefault(a => a.Name.LocalName == "id")?.Value is { } rid && mr.TryGetValue(rid, out var t) && pack.Xml(t.Target) is { } mc) book.Masters[At(m, "ID") ?? ""] = (At(m, "NameU") ?? At(m, "Name") ?? "", mc, t.Target);
        }
        var pagesPart = rels.Values.FirstOrDefault(r => r.Type == "pages").Target; var pagesXml = pagesPart is null ? null : pack.Xml(pagesPart); var pages = new JsonArray(); var ids = new Dictionary<string, string>(); var names = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase); var pr = pagesPart is null ? [] : pack.Rels(pagesPart); var list = E(pagesXml, "Page").Take(200).ToList();
        for (var i = 0; i < list.Count; i++) { var id = "p" + (i + 1).ToString("x") + "v"; ids[At(list[i], "ID") ?? ""] = id; names.TryAdd(At(list[i], "Name") ?? At(list[i], "NameU") ?? "", id); names.TryAdd(At(list[i], "NameU") ?? "", id); }
        var made = new List<JsonObject>();
        for (var i = 0; i < list.Count; i++)
        {
            var p = list[i]; var ps = E(p, "PageSheet").FirstOrDefault(); double? PC(string n) => D(E(ps, "Cell").FirstOrDefault(c => At(c, "N") == n)?.Attribute("V")?.Value);
            // drawings to scale: lengths are real sizes, the page shows them smaller
            double w = PC("PageWidth") ?? 11.69, h = PC("PageHeight") ?? 8.27, k = PC("PageScale") is > 0 and var a && PC("DrawingScale") is > 0 and var b ? a / b : 1; if (k is <= 0 or > 1000) k = 1; if (w * k * 96 > 20000 || h * k * 96 > 20000) k *= 20000 / (Math.Max(w, h) * k * 96);
            var page = new JsonObject { ["id"] = ids[At(p, "ID") ?? ""], ["name"] = Trim(At(p, "Name") ?? At(p, "NameU") ?? $"Page {i + 1}", 60), ["w"] = R(w * k * 96), ["h"] = R(h * k * 96), ["shapes"] = new JsonArray(), ["lines"] = new JsonArray(), ["comments"] = new JsonArray() };
            if (At(p, "Background") == "1") page["back"] = 1; if (At(p, "BackPage") is { } bp && ids.TryGetValue(bp, out var under)) page["under"] = under;
            var layers = new JsonArray(); foreach (var l in E(E(ps, "Section").FirstOrDefault(s => At(s, "N") == "Layer"), "Row")) { string? LC(string n) => E(l, "Cell").FirstOrDefault(c => At(c, "N") == n)?.Attribute("V")?.Value; var lo = new JsonObject { ["id"] = "y" + At(l, "IX"), ["name"] = Trim(LC("Name") ?? "Layer", 60) }; if (LC("Visible") == "0") lo["off"] = 1; if (LC("Lock") == "1") lo["lk"] = 1; layers.Add(lo); }
            if (layers.Count > 0) page["layers"] = layers;
            if (E(p, "Rel").FirstOrDefault()?.Attributes().FirstOrDefault(q => q.Name.LocalName == "id")?.Value is { } rid && pr.TryGetValue(rid, out var part) && pack.Xml(part.Target) is { } body) new PageReader(book, page, h, k, names, part.Target).Run(body);
            made.Add(page);
        }
        // a file of shapes only (.vssx): show the shapes on one page
        if (made.All(p => p["shapes"]!.AsArray().Count + p["lines"]!.AsArray().Count == 0) && book.Masters.Count > 0)
        {
            var page = new JsonObject { ["id"] = "p1v", ["name"] = "Shapes", ["w"] = 1123, ["h"] = 794, ["shapes"] = new JsonArray(), ["lines"] = new JsonArray(), ["comments"] = new JsonArray() }; double x = .5, y = 0, tall = 0; double most = 11.2;
            foreach (var (name, contents, part) in book.Masters.Values.Take(300))
            {
                var top = E(E(contents, "Shapes").FirstOrDefault(), "Shape").FirstOrDefault(); if (top is null) continue; double W(string n) => D(E(top, "Cell").FirstOrDefault(c => At(c, "N") == n)?.Attribute("V")?.Value) ?? 1; double w = Math.Abs(W("Width")), h = Math.Abs(W("Height"));
                if (x + w > most && x > .5) { x = .5; y += tall + .5; tall = 0; } new PageReader(book, page, 0, 1, names, part) { Shift = (x - (W("PinX") - W("LocPinX")), -y - .5 - h - (W("PinY") - W("LocPinY"))) }.Run(contents); x += w + .5; tall = Math.Max(tall, h);
            }
            page["h"] = R(Math.Max(794, (y + tall + 1) * 96)); made = [page];
        }
        if (made.Count == 0) throw new CanvasFileException("There are no pages in this file.");
        foreach (var p in made.OrderBy(p => p["back"] is null ? 0 : 1)) pages.Add(p);
        if (book.Lost > 0) notes.Add($"{book.Lost} {(book.Lost == 1 ? "picture is" : "pictures are")} of a kind that can't be shown (EMF or OLE).");
        if (book.Cut) notes.Add($"Only the first {MaxShapes:N0} shapes were taken.");
        var all = made.SelectMany(p => p["shapes"]!.AsArray()).Select(s => (string?)s!["t"]).ToList(); var kind = all.Count(t => t is "step" or "decision" or "start") > 1 ? "flow" : "";
        return new Result(new JsonObject { ["v"] = 1, ["kind"] = kind, ["theme"] = "lotus", ["pages"] = pages, ["fields"] = new JsonArray(), ["img"] = book.Img, ["set"] = new JsonObject { ["bridges"] = 1 } }, notes);
    }
    private static string Trim(string s, int n) { s = s.Trim(); return s.Length > n ? s[..n] : s; }

    // ------------------------------------------------------------ one page: from inches running up to px running down
    private readonly record struct M(double A, double B, double C, double D, double E, double F)
    {
        public static readonly M One = new(1, 0, 0, 1, 0, 0);
        public (double X, double Y) At(double x, double y) => (A * x + C * y + E, B * x + D * y + F);
        public M Then(M n) => new(A * n.A + C * n.B, B * n.A + D * n.B, A * n.C + C * n.D, B * n.C + D * n.D, A * n.E + C * n.F + E, B * n.E + D * n.F + F);
    }

    private sealed class PageReader(Book book, JsonObject page, double pageH, double k, Dictionary<string, string> names, string part)
    {
        public (double X, double Y) Shift { get; init; }
        private readonly Dictionary<string, (string From, string To)> _glue = []; private readonly Dictionary<string, string> _made = []; private readonly string _pre = "v" + (page["id"]!.GetValue<string>()).Trim('p', 'v') + "x"; private int _g; private int _n;
        private readonly List<(JsonObject Line, string Id)> _lines = [];

        public void Run(XElement contents)
        {
            foreach (var c in E(E(contents, "Connects").FirstOrDefault(), "Connect"))
            {
                var from = At(c, "FromSheet") ?? ""; var cell = At(c, "FromCell") ?? ""; var g = _glue.GetValueOrDefault(from);
                if (cell.StartsWith("Begin", StringComparison.Ordinal)) _glue[from] = (At(c, "ToSheet") ?? "", g.To); else if (cell.StartsWith("End", StringComparison.Ordinal)) _glue[from] = (g.From, At(c, "ToSheet") ?? "");
            }
            foreach (var s in E(E(contents, "Shapes").FirstOrDefault(), "Shape")) Shape(s, new M(1, 0, 0, 1, Shift.X, Shift.Y), null, null, part, 0);
            foreach (var (line, id) in _lines)
            {
                var g = _glue.GetValueOrDefault(id); if (g.From is not null && _made.TryGetValue(g.From, out var a)) line["a"] = new JsonObject { ["s"] = a }; if (g.To is not null && _made.TryGetValue(g.To, out var b)) line["b"] = new JsonObject { ["s"] = b };
            }
        }

        private (double X, double Y) Px((double X, double Y) p) => (p.X * k * 96, (pageH - p.Y) * k * 96);

        private void Shape(XElement x, M up, Sheet? inMaster, string? group, string at, int depth)
        {
            if (depth > 20 || At(x, "Del") == "1") return; if (++book.Count > MaxShapes) { book.Cut = true; return; }
            // the master this shape is made from
            Sheet? from = null; string? mname = null; XElement? kidsFrom = null; var mpart = at;
            if (At(x, "Master") is { } mid && book.Masters.TryGetValue(mid, out var m)) { mname = m.Name; mpart = m.Part; var top = E(E(m.Contents, "Shapes").FirstOrDefault(), "Shape").FirstOrDefault(); if (top is not null) { from = new Sheet { X = top, Book = book, Part = m.Part }; kidsFrom = top; } }
            else if (At(x, "MasterShape") is { } ms && inMaster is not null) { var q = inMaster.X.Descendants().FirstOrDefault(e => e.Name.LocalName == "Shape" && At(e, "ID") == ms); if (q is not null) { from = new Sheet { X = q, Book = book, Part = inMaster.Part }; kidsFrom = q; mpart = inMaster.Part; } }
            var s = new Sheet { X = x, Base = from, Book = book, MasterName = mname, Part = at };
            var type = At(x, "Type") ?? (from is null ? "Shape" : At(from.X, "Type")) ?? "Shape"; if (type == "Guide") return;
            double w = s.Num("Width") ?? 0, h = s.Num("Height") ?? 0, px = s.Num("PinX") ?? 0, py = s.Num("PinY") ?? 0, lx = s.Num("LocPinX") ?? w / 2, ly = s.Num("LocPinY") ?? h / 2, an = s.Num("Angle") ?? 0; int fx = s.Num("FlipX") == 1 ? -1 : 1, fy = s.Num("FlipY") == 1 ? -1 : 1;
            var cos = Math.Cos(an); var sin = Math.Sin(an); var me = up.Then(new M(1, 0, 0, 1, px, py)).Then(new M(cos, sin, -sin, cos, 0, 0)).Then(new M(fx, 0, 0, fy, 0, 0)).Then(new M(1, 0, 0, 1, -lx, -ly));
            if (s.Str("NoShow") == "1") return; var id = At(x, "ID") ?? "";
            var isLine = s.Cell("BeginX") is not null && s.Cell("EndX") is not null; var baseName = Regex.Replace(mname ?? At(x, "NameU") ?? At(x, "Name") ?? "", @"\.\d+$", "").Trim();
            if (isLine && type != "Group" && (_glue.ContainsKey(id) && depth == 0 || s.Str("ObjType") == "2" || (s.Num("BeginArrow", "LineStyle") ?? 0) + (s.Num("EndArrow", "LineStyle") ?? 0) > 0 || Regex.IsMatch(baseName, "connector|line|arrow$", RegexOptions.IgnoreCase) && !baseName.Contains("lane", StringComparison.OrdinalIgnoreCase))) { Line(s, me, id, group); return; }
            var kids = E(E(x, "Shapes").FirstOrDefault(), "Shape").ToList(); var g = group;
            if (type == "Group")
            {
                g = group is null ? "g" + _pre + ++_g : group + "/" + ++_g; var before = page["shapes"]!.AsArray().Count; Own(s, me, w, h, id, g, baseName, mpart); var own = page["shapes"]!.AsArray().Count - before;
                // shapes of the master that aren't written again
                var done = kids.Select(q => At(q, "MasterShape")).ToHashSet(); if (kidsFrom is not null) foreach (var q in E(E(kidsFrom, "Shapes").FirstOrDefault(), "Shape")) if (!done.Contains(At(q, "ID"))) Shape(q, me, from ?? inMaster, g, mpart, depth + 1);
                foreach (var q in kids) Shape(q, me, mname is not null ? from : inMaster, g, at, depth + 1);
                var list = page["shapes"]!.AsArray(); var count = list.Count - before; if (count == 0) return;
                // lines are joined to the group's largest part; words of the group go on top
                if (!_made.ContainsKey(id) || own == 0) { JsonNode? big = null; double most = -1; for (var i = before; i < list.Count; i++) { var a = list[i]!["w"]!.GetValue<double>() * list[i]!["h"]!.GetValue<double>(); if (a > most) { most = a; big = list[i]; } } if (big is not null) _made[id] = big["id"]!.GetValue<string>(); }
                if (own == 1 && list[before]!["t"]!.GetValue<string>() == "words" && count > 1) { var t = list[before]!; list.RemoveAt(before); list.Add(t); }
                if (count == 1) list[^1]!.AsObject().Remove("g"); return;
            }
            Own(s, me, w, h, id, g, baseName, at);
        }

        // ---------------------------------------------------- the shape itself
        private void Own(Sheet s, M me, double w, double h, string id, string? group, string name, string at)
        {
            var text = Text(s); var img = s.X.Descendants().FirstOrDefault(e => e.Name.LocalName == "ForeignData" && e.Parent == s.X) ?? (s.Base is null ? null : E(s.Base.X, "ForeignData").FirstOrDefault());
            var geo = new List<(List<double[]> D, bool Fill, bool Line)>(); foreach (var ix in s.GeometryIds()) { if (s.GeometryCell(ix, "NoShow") == "1") continue; var d = Way(s.Rows("Geometry", ix), w, h); if (d.Count > 1) geo.Add((d, s.GeometryCell(ix, "NoFill") != "1", s.GeometryCell(ix, "NoLine") != "1")); }
            if (geo.Count == 0 && text.Count == 0 && img is null) return;
            // where it lies: the middle and the turn; mirrored outlines are mirrored point by point
            double W = Math.Abs(w), H = Math.Abs(h); var mid = Px(me.At(w / 2, h / 2)); var det = me.A * me.D - me.B * me.C; var turn = Math.Atan2(me.B, me.A); var flip = det < 0; if (flip && Math.Abs(Math.Abs(turn) - Math.PI) < .001 && me.D > 0) turn = 0;      // mirrored left to right
            double sc = k * 96, ct = Math.Cos(turn), st = Math.Sin(turn);
            (double X, double Y) Local(double lx, double ly) { var p = me.At(lx, ly); var c = me.At(w / 2, h / 2); double dx = p.X - c.X, dy = p.Y - c.Y; return ((dx * ct + dy * st + W / 2) * sc, (H / 2 - (-dx * st + dy * ct)) * sc); }   // px from the top left, without the turn
            double pw = Math.Max(1, W * sc), ph = Math.Max(1, H * sc); var o = new JsonObject { ["id"] = _pre + ++_n, ["t"] = "path" }; var style = Style(s, geo.Any(q => q.Fill)); if (geo.Count > 0 && geo.All(q => !q.Fill)) style["f"] = "none"; if (geo.Count > 0 && geo.All(q => !q.Line)) style["s"] = "none";
            double ox = 0, oy = 0, fx0 = 0, fy0 = 0;
            if (img is not null && Media(img, at) is { } pic) { o["t"] = "picture"; o["img"] = pic; style = new JsonObject { ["s"] = "none" }; }
            else if (img is not null && geo.Count == 0 && text.Count == 0) return;
            else if (geo.Count == 0) { o["t"] = "words"; style.Remove("f"); style.Remove("s"); style["pd"] = 2; }
            else if (Known.TryGetValue(name, out var known) && !flip && geo.Count <= 3) o["t"] = known;
            else
            {
                var pts = geo.Select(q => (Seg: q.D.Select(d => { var r = new double[d.Length]; r[0] = d[0]; for (var i = 1; i + 1 < d.Length; i += 2) { var p = Local(d[i], d[i + 1]); r[i] = p.X; r[i + 1] = p.Y; } return r; }).ToList(), q.Fill, q.Line)).ToList();
                // outlines may reach past the frame: the frame grows to hold them
                double x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; foreach (var q in pts) foreach (var d in q.Seg) if (d.Length > 2) { x0 = Math.Min(x0, d[^2]); x1 = Math.Max(x1, d[^2]); y0 = Math.Min(y0, d[^1]); y1 = Math.Max(y1, d[^1]); }
                if (x0 > x1) return; double nw = Math.Max(1, x1 - x0), nh = Math.Max(1, y1 - y0); ox = x0 + nw / 2 - pw / 2; oy = y0 + nh / 2 - ph / 2;
                if (pts.Count == 1 && pts[0].Fill && Simple(pts[0].Seg, x0, y0, nw, nh) is { } simple) { o["t"] = simple; if (simple == "box") style["rd"] = 0; } else o["d"] = string.Join("|", pts.Select(q => Marks(q.Fill, q.Line) + Percent(q.Seg, x0, y0, nw, nh)));
                pw = nw; ph = nh; fx0 = x0; fy0 = y0;
            }
            double cx = mid.X + ox * ct + oy * st, cy = mid.Y - ox * st + oy * ct;       // the page runs down, so the turn is the other way round
            o["x"] = R(cx - pw / 2); o["y"] = R(cy - ph / 2); o["w"] = R(pw); o["h"] = R(ph); var deg = -turn * 180 / Math.PI; if (Math.Abs(deg) > .05) o["r"] = R(deg);
            if (text.Count > 0)
            {
                Put(o, style, text, s); double tw = s.Num("TxtWidth") ?? w, th = s.Num("TxtHeight") ?? h, tx = s.Num("TxtPinX") ?? w / 2, ty = s.Num("TxtPinY") ?? h / 2, tl = s.Num("TxtLocPinX") ?? tw / 2, tb = s.Num("TxtLocPinY") ?? th / 2;
                // words that stand beside or below the shape keep their own frame
                var p1 = Local(tx - tl, ty - tb); var p2 = Local(tx - tl + tw, ty - tb + th); double l = Math.Min(p1.X, p2.X) - fx0, t = Math.Min(p1.Y, p2.Y) - fy0, bw = Math.Abs(p1.X - p2.X), bh = Math.Abs(p1.Y - p2.Y);
                if (bw > 0 && bh >= 0 && Math.Abs(l) + Math.Abs(t) + Math.Abs(bw - pw) + Math.Abs(bh - ph) > 6 && Math.Abs(l) < 20000 && Math.Abs(t) < 20000) o["tx"] = new JsonArray(R(l / pw * 100), R(t / ph * 100), R(Math.Max(8, bw) / pw * 100), R(Math.Max(8, bh) / ph * 100));
            }
            if (style.Count > 0) o["st"] = style; if (group is not null) o["g"] = group; Extras(o, s);
            page["shapes"]!.AsArray().Add(o); if (id.Length > 0) _made.TryAdd(id, o["id"]!.GetValue<string>());
        }
        private static string Marks(bool fill, bool line) => (fill ? "" : "*") + (line ? "" : "=");
        private static string Percent(List<double[]> seg, double x0, double y0, double w, double h)
        {
            var b = new StringBuilder(); string P(double v, double z, double of) => Math.Round((v - z) / of * 100, 3).ToString("0.###", CultureInfo.InvariantCulture);
            foreach (var d in seg) { b.Append(d[0] switch { 0 => 'M', 1 => 'L', 2 => 'C', _ => 'Z' }); for (var i = 1; i + 1 < d.Length; i += 2) { if (i > 1) b.Append(' '); b.Append(P(d[i], x0, w)).Append(' ').Append(P(d[i + 1], y0, h)); } }
            return b.ToString();
        }
        /// <summary>Plain rectangles and ovals keep behaving like rectangles and ovals.</summary>
        private static string? Simple(List<double[]> seg, double x, double y, double w, double h)
        {
            var c = seg.Where(d => d[0] != 3).ToList(); var tol = Math.Max(w, h) * .004 + .05; bool On(double v, double a, double b) => Math.Abs(v - a) < tol || Math.Abs(v - b) < tol;
            if (c.Count is 4 or 5 && c.Skip(1).All(d => d[0] == 1) && c.All(d => On(d[1], x, x + w) && On(d[2], y, y + h)) && c.Take(4).Select(d => (Math.Abs(d[1] - x) < tol, Math.Abs(d[2] - y) < tol)).Distinct().Count() == 4) return "box";
            if (c.Count == 5 && c.Skip(1).All(d => d[0] == 2) && c.All(d => { double ex = (d[^2] - x - w / 2) / (w / 2), ey = (d[^1] - y - h / 2) / (h / 2); return Math.Abs(ex * ex + ey * ey - 1) < .02; })) return Math.Abs(w - h) < tol * 2 ? "circle" : "oval";
            return null;
        }

        private JsonObject Style(Sheet s, bool filled)
        {
            var o = new JsonObject(); var fp = s.Num("FillPattern", "FillStyle") ?? 1; var fc = s.Cell("FillForegnd", "FillStyle"); var fill = book.Color(fc); var (own, edge) = Themed(s);
            if (!filled || fp == 0) o["f"] = "none"; else o["f"] = fill ?? (Follows(fc) ? own : "#FFFFFF");
            var lp = s.Num("LinePattern", "LineStyle") ?? 1; var lc = s.Cell("LineColor", "LineStyle"); var line = book.Color(lc); if (lp == 0) o["s"] = "none"; else o["s"] = line ?? (Follows(lc) ? edge : "#333333");
            if (s.Num("LineWeight", "LineStyle") is { } lw) o["w"] = R(Math.Clamp(lw * 96, .5, 24)); if (Dash(lp) is { } d) o["d"] = d; if (s.Num("FillForegndTrans", "FillStyle") is > 0 and <= 1 and var tr) o["o"] = R(Math.Max(.05, 1 - tr)); if (s.Num("Rounding", "LineStyle") is > 0 and var rd) o["rd"] = R(rd * k * 96);
            return o;
        }
        private static bool Follows(XElement? c) => c is not null && (At(c, "V") == "Themed" || (At(c, "F") ?? "").Contains("THEME", StringComparison.Ordinal));
        /// <summary>Colours a shape takes from the drawing's own colour set. A drawing without a set is black on white.</summary>
        private (string Fill, string Line) Themed(Sheet s)
        {
            if (book.Theme is not { } t) return ("#FFFFFF", "#1A1A1A"); string Of(string n) => s.Num(n) switch { >= 101 and <= 107 and var v => t[(int)v - 100], _ => t[2] };
            string f = Of("QuickStyleFillColor"), l = Of("QuickStyleLineColor"); return s.Num("QuickStyleFillMatrix") == 1 ? (t[1], l) : (f, f == t[1] ? t[0] : Dark(f));
        }
        private static string Dark(string c) => "#" + string.Concat(Enumerable.Range(0, 3).Select(i => ((int)(Convert.ToInt32(c.Substring(1 + i * 2, 2), 16) * .75)).ToString("X2")));
        private static string? Dash(double p) => p switch { 0 or 1 => null, 3 or 10 or 17 => "dot", 4 or 5 or 11 or 12 => "dashdot", 16 or 9 => "longdash", _ => "dash" };

        // ---------------------------------------------------- words
        private sealed record Piece(string T, int Cp, int Pp);
        private static List<Piece> Text(Sheet s)
        {
            var o = new List<Piece>(); if (s.TextOf() is not { } t) return o; int cp = 0, pp = 0; var len = 0;
            void Add(string v) { v = v.Replace("\r\n", "\n").Replace('\r', '\n').Replace('\u2028', '\n'); if (v.Length == 0 || len > 20000) return; len += v.Length; if (o.Count > 0 && o[^1].Cp == cp && o[^1].Pp == pp) o[^1] = o[^1] with { T = o[^1].T + v }; else o.Add(new Piece(v, cp, pp)); }
            foreach (var n in t.Nodes()) if (n is XText x) Add(x.Value); else if (n is XElement e) { if (e.Name.LocalName == "cp") cp = (int)(D(At(e, "IX")) ?? 0); else if (e.Name.LocalName == "pp") pp = (int)(D(At(e, "IX")) ?? 0); else if (e.Name.LocalName == "fld") Add(e.Value); }
            if (o.Count > 0) o[^1] = o[^1] with { T = o[^1].T.TrimEnd('\n', ' ') }; o.RemoveAll(r => r.T.Length == 0); return o.All(r => string.IsNullOrWhiteSpace(r.T)) ? [] : o;
        }
        private void Put(JsonObject o, JsonObject st, List<Piece> text, Sheet s)
        {
            var ch = s.Rows("Character"); var pa = s.Rows("Paragraph");
            XElement? C(int ix, string n) { var r = ch.FirstOrDefault(q => q.Key == ix.ToString()); if (r.Cells is not null && r.Cells.TryGetValue(n, out var c)) return c; for (var q = s; q is not null; q = q.Base) if (At(q.X, "TextStyle") is { } id) return book.Style(id, "TextStyle", y => E(E(E(y, "Section").FirstOrDefault(z => At(z, "N") == "Character"), "Row").FirstOrDefault(), "Cell").FirstOrDefault(z => At(z, "N") == n && (At(z, "F") ?? "") != "Inh")); return null; }
            JsonObject Of(Piece r)
            {
                var q = new JsonObject { ["t"] = r.T }; var b = (int)(D(At2(C(r.Cp, "Style"))) ?? 0); q["b"] = b & 1; if ((b & 2) != 0) q["i"] = 1; if ((b & 4) != 0) q["u"] = 1; q["z"] = R(Math.Clamp((D(At2(C(r.Cp, "Size"))) ?? 8.0 / 72) * 96, 5, 200));
                var c = book.Color(C(r.Cp, "Color")); q["c"] = c ?? ((string?)st["f"] is { Length: 7 } f && f != "none" && Lum(f) < .5 && o["t"]!.GetValue<string>() != "words" ? "#FFFFFF" : "#1A1F3C"); var ff = At2(C(r.Cp, "Font")); if (ff is not null && book.Fonts.TryGetValue(ff, out var fn)) ff = fn; if (ff is { Length: > 0 and < 50 } && ff != "Themed" && !int.TryParse(ff, out _)) q["f"] = ff; return q;
            }
            var runs = text.Select(Of).ToList(); var one = runs[0]; o["text"] = string.Concat(text.Select(r => r.T));
            st["fs"] = one["z"]!.DeepClone(); st["c"] = one["c"]!.DeepClone(); st["b"] = one["b"]!.DeepClone(); if (one["i"] is { } i) st["i"] = i.DeepClone(); if (one["u"] is { } u) st["u"] = u.DeepClone(); if (one["f"] is { } f0) st["ff"] = f0.DeepClone();
            string Key(JsonObject q) { var z = q.DeepClone().AsObject(); z.Remove("t"); return z.ToJsonString(); } if (runs.Any(r => Key(r) != Key(one))) o["rt"] = new JsonArray([.. runs]);
            var hz = pa.FirstOrDefault(q => q.Key == text[0].Pp.ToString()); var al = hz.Cells is not null && hz.Cells.TryGetValue("HorzAlign", out var hc) ? D(At(hc, "V")) : null; al ??= D(At2(StyleRow(s, "Paragraph", "HorzAlign"))); st["al"] = al switch { 0 => "left", 2 => "right", _ => "center" };
            st["va"] = s.Num("VerticalAlign", "TextStyle") switch { 0 => "top", 2 => "bottom", _ => "middle" }; if (st["pd"] is null) st["pd"] = 5;
        }
        private XElement? StyleRow(Sheet s, string section, string n) { for (var q = s; q is not null; q = q.Base) if (At(q.X, "TextStyle") is { } id) return book.Style(id, "TextStyle", y => E(E(E(y, "Section").FirstOrDefault(z => At(z, "N") == section), "Row").FirstOrDefault(), "Cell").FirstOrDefault(z => At(z, "N") == n && (At(z, "F") ?? "") != "Inh")); return null; }
        private static string? At2(XElement? c) => c is null ? null : At(c, "V");
        private static double Lum(string c) => (Convert.ToInt32(c.Substring(1, 2), 16) * .299 + Convert.ToInt32(c.Substring(3, 2), 16) * .587 + Convert.ToInt32(c.Substring(5, 2), 16) * .114) / 255;

        // ---------------------------------------------------- details, links, layers, notes
        private void Extras(JsonObject o, Sheet s)
        {
            var data = new JsonObject(); string? V(Dictionary<string, XElement> c, string n) => c.TryGetValue(n, out var x) ? At(x, "V") : null;
            foreach (var r in s.Rows("Property").Take(60)) { var label = V(r.Cells, "Label"); if (string.IsNullOrWhiteSpace(label)) label = r.Key.Replace("Row_", "Detail "); var v = V(r.Cells, "Value"); if (V(r.Cells, "Invisible") == "1" || string.IsNullOrWhiteSpace(v)) continue; if (V(r.Cells, "Type") == "5" && D(v) is { } day and > 1 and < 80000) v = new DateTime(1899, 12, 30).AddDays(day).ToString("dd-MM-yyyy"); data[Trim(label, 40)] = Trim(v, 500); }
            if (data.Count > 0) o["data"] = data;
            foreach (var r in s.Rows("Hyperlink")) { var a = V(r.Cells, "Address") ?? ""; var sub = V(r.Cells, "SubAddress") ?? ""; if (Regex.IsMatch(a, "^(https?|mailto):", RegexOptions.IgnoreCase)) { o["link"] = new JsonObject { ["k"] = "web", ["v"] = a + (sub.Length > 0 ? "#" + sub : "") }; break; } if (a.Length == 0 && names.TryGetValue(sub.Split('/')[0], out var pid)) { o["link"] = new JsonObject { ["k"] = "page", ["v"] = pid }; break; } }
            if (s.Str("Comment") is { Length: > 0 } note) o["note"] = Trim(note, 1000);
            if (s.Str("LayerMember") is { Length: > 0 } lm && page["layers"] is JsonArray layers && layers.Any(l => (string?)l!["id"] == "y" + lm.Split(';')[0])) o["ly"] = "y" + lm.Split(';')[0];
        }
        private string? Media(XElement fd, string at)
        {
            var rid = E(fd, "Rel").FirstOrDefault()?.Attributes().FirstOrDefault(a => a.Name.LocalName == "id")?.Value; if (rid is null || !book.Pack.Rels(at).TryGetValue(rid, out var r)) return null; if (book.Media.TryGetValue(r.Target, out var had)) return had;
            var kind = System.IO.Path.GetExtension(r.Target).ToLowerInvariant() switch { ".png" => "png", ".jpg" or ".jpeg" => "jpeg", ".gif" => "gif", ".bmp" => "bmp", ".svg" => null, _ => null }; var b = kind is null ? null : book.Pack.Bytes(r.Target); if (b is null || b.Length > 12_000_000) { book.Lost++; return null; }
            var id = "i" + (book.Media.Count + 1) + "v"; book.Media[r.Target] = id; book.Img[id] = $"data:image/{kind};base64," + Convert.ToBase64String(b); return id;
        }

        // ---------------------------------------------------- a line
        private void Line(Sheet s, M me, string id, string? group)
        {
            double w = s.Num("Width") ?? 0, h = s.Num("Height") ?? 0; List<double[]> d = []; foreach (var ix in s.GeometryIds()) { if (s.GeometryCell(ix, "NoShow") == "1") continue; d = Way(s.Rows("Geometry", ix), w, h); if (d.Count > 1) break; }
            var pts = d.Where(q => q.Length > 2).Select(q => Px(me.At(q[^2], q[^1]))).ToList(); var curved = d.Any(q => q[0] == 2);
            if (pts.Count < 2) { double bx = s.Num("BeginX") ?? 0, by = s.Num("BeginY") ?? 0, ex = s.Num("EndX") ?? 0, ey = s.Num("EndY") ?? 0; pts = [Px((bx + Shift.X, by + Shift.Y)), Px((ex + Shift.X, ey + Shift.Y))]; }
            var square = pts.Count > 2 && !curved && pts.Zip(pts.Skip(1)).All(q => Math.Abs(q.First.X - q.Second.X) < 1 || Math.Abs(q.First.Y - q.Second.Y) < 1); var o = new JsonObject { ["id"] = _pre + ++_n, ["k"] = curved && pts.Count < 6 ? "curve" : square ? "elbow" : "straight", ["a"] = P(pts[0]), ["b"] = P(pts[^1]) };
            if (pts.Count > 2 && !(curved && pts.Count < 6) && (!square || pts.Count > 4)) o["pts"] = new JsonArray([.. pts.Skip(1).Take(Math.Min(60, pts.Count - 2)).Select(p => (JsonNode)new JsonArray(R(p.X), R(p.Y)))]);
            var st = Style(s, false); st.Remove("f"); st.Remove("rd"); st["h1"] = Head(s.Num("BeginArrow", "LineStyle") ?? 0); st["h2"] = Head(s.Num("EndArrow", "LineStyle") ?? 0); if ((string?)st["s"] == "none") st["s"] = "#333333";
            var text = Text(s); if (text.Count > 0) { o["text"] = Trim(string.Concat(text.Select(r => r.T)), 300); var q = new JsonObject { ["t"] = "words" }; var ts = new JsonObject(); Put(q, ts, text, s); st["fs"] = ts["fs"]!.DeepClone(); st["c"] = ts["c"]!.DeepClone(); st["b"] = ts["b"]!.DeepClone(); }
            o["st"] = st; if (group is not null) o["g"] = group; if (s.Str("LayerMember") is { Length: > 0 } lm && page["layers"] is JsonArray l && l.Any(z => (string?)z!["id"] == "y" + lm.Split(';')[0])) o["ly"] = "y" + lm.Split(';')[0];
            var mid = pts[pts.Count / 2]; if (page["shapes"]!.AsArray().Any(q => (string?)q!["t"] != "words" && (string?)q["st"]?["f"] != "none" && In(q, pts[0]) && In(q, mid) && In(q, pts[^1]))) o["top"] = 1;
            page["lines"]!.AsArray().Add(o); _lines.Add((o, id));
            static bool In(JsonNode q, (double X, double Y) p) { double x = q["x"]!.GetValue<double>(), y = q["y"]!.GetValue<double>(); return p.X > x && p.X < x + q["w"]!.GetValue<double>() && p.Y > y && p.Y < y + q["h"]!.GetValue<double>(); }
            static JsonObject P((double X, double Y) p) => new() { ["x"] = R(p.X), ["y"] = R(p.Y) };
        }
        private static string Head(double a) => (int)a switch { 0 => "none", 1 or 3 or 9 => "open", 10 or 41 => "dot", 13 or 15 or 16 => "big", 14 or 17 or 18 => "hollow", 20 or 42 => "ring", 11 or 22 => "diamond", 23 => "bar", 24 or 25 or 26 => "one", 27 or 28 => "oneMany", 29 => "zeroMany", 30 => "zeroOne", _ => "arrow" };

        // ---------------------------------------------------- outlines: rows to moves, lines and curves (0, 1, 2, 3 as in FlatPrim), in inches of the shape
        private static List<double[]> Way(List<(string Key, Dictionary<string, XElement> Cells, string? T)> rows, double w, double h)
        {
            var o = new List<double[]>(); double x = 0, y = 0, sx = 0, sy = 0; var open = false;
            foreach (var (_, c, t) in rows)
            {
                double N(string n) => c.TryGetValue(n, out var e) ? D(At(e, "V")) ?? 0 : 0; double X = N("X"), Y = N("Y"); var rel = t?.StartsWith("Rel", StringComparison.Ordinal) == true; if (rel) { X *= w; Y *= h; }
                void To(double a, double b) { o.Add([1, a, b]); x = a; y = b; } if (!open && t is not ("MoveTo" or "RelMoveTo" or "Ellipse" or "InfiniteLine")) { o.Add([0, x, y]); open = true; }
                switch (t)
                {
                    case "MoveTo" or "RelMoveTo": Shut(); o.Add([0, X, Y]); x = sx = X; y = sy = Y; open = true; break;
                    case "LineTo" or "RelLineTo": To(X, Y); break;
                    case "RelCubBezTo": o.Add([2, N("A") * w, N("B") * h, N("C") * w, N("D") * h, X, Y]); x = X; y = Y; break;
                    case "RelQuadBezTo": { double qx = N("A") * w, qy = N("B") * h; o.Add([2, x + (qx - x) * 2 / 3, y + (qy - y) * 2 / 3, X + (qx - X) * 2 / 3, Y + (qy - Y) * 2 / 3, X, Y]); x = X; y = Y; break; }
                    case "ArcTo": { double bow = N("A"), dx = X - x, dy = Y - y, len = Math.Sqrt(dx * dx + dy * dy); if (Math.Abs(bow) < 1e-6 || len < 1e-9) { To(X, Y); break; } double mx = (x + X) / 2 + dy / len * bow, my = (y + Y) / 2 - dx / len * bow; Arc(x, y, mx, my, X, Y, 0, 1); x = X; y = Y; break; }
                    case "EllipticalArcTo" or "RelEllipticalArcTo": { double ax = N("A"), ay = N("B"); if (rel) { ax *= w; ay *= h; } Arc(x, y, ax, ay, X, Y, N("C"), N("D") is > 0 and var ra ? ra : 1); x = X; y = Y; break; }
                    case "Ellipse": { Shut(); double ux = N("A") - X, uy = N("B") - Y, vx = N("C") - X, vy = N("D") - Y; const double q = .5522847; o.Add([0, X + ux, Y + uy]); void Q(double a1, double b1, double a2, double b2) => o.Add([2, X + ux * a1 + vx * b1 + (ux * a2 + vx * b2) * q, Y + uy * a1 + vy * b1 + (uy * a2 + vy * b2) * q, X + ux * a2 + vx * b2 + (ux * a1 + vx * b1) * q, Y + uy * a2 + vy * b2 + (uy * a1 + vy * b1) * q, X + ux * a2 + vx * b2, Y + uy * a2 + vy * b2]); Q(1, 0, 0, 1); Q(0, 1, -1, 0); Q(-1, 0, 0, -1); Q(0, -1, 1, 0); o.Add([3]); open = false; break; }
                    case "PolylineTo": { foreach (var p in Pairs(c, w, h, true, 2)) To(p[0], p[1]); To(X, Y); break; }
                    case "NURBSTo": { Nurbs(c, w, h, X, Y); break; }
                    case "SplineStart" or "SplineKnot": To(X, Y); break;
                    case "InfiniteLine": break;
                }
            }
            Shut(); return o;
            void Shut() { if (open && o.Count > 0 && o[^1][0] is 1 or 2 && Math.Abs(x - sx) < 1e-5 && Math.Abs(y - sy) < 1e-5) o.Add([3]); open = false; }
            // an arc through three points on an ellipse that is turned by c and is d times as wide as high
            void Arc(double x1, double y1, double xm, double ym, double x2, double y2, double c, double d)
            {
                double cs = Math.Cos(-c), sn = Math.Sin(-c); (double, double) U(double a, double b) => ((a * cs - b * sn) / d, a * sn + b * cs); (double X, double Y) Back(double a, double b) { a *= d; return (a * cs + b * sn, -a * sn + b * cs); }
                var (ax, ay) = U(x1, y1); var (bx, by) = U(xm, ym); var (ex, ey) = U(x2, y2); var q = 2 * (ax * (by - ey) + bx * (ey - ay) + ex * (ay - by)); if (Math.Abs(q) < 1e-9) { o.Add([1, x2, y2]); return; }
                double A = ax * ax + ay * ay, B = bx * bx + by * by, E = ex * ex + ey * ey, cx = (A * (by - ey) + B * (ey - ay) + E * (ay - by)) / q, cy = (A * (ex - bx) + B * (ax - ex) + E * (bx - ax)) / q, r = Math.Sqrt((ax - cx) * (ax - cx) + (ay - cy) * (ay - cy)), t1 = Math.Atan2(ay - cy, ax - cx), tm = Math.Atan2(by - cy, bx - cx), t2 = Math.Atan2(ey - cy, ex - cx);
                double Up(double v) { v %= Math.PI * 2; return v < 0 ? v + Math.PI * 2 : v; } var sweep = Up(tm - t1) <= Up(t2 - t1) ? Up(t2 - t1) : Up(t2 - t1) - Math.PI * 2; if (Math.Abs(sweep) < 1e-9) sweep = Math.PI * 2; var n = Math.Max(1, (int)Math.Ceiling(Math.Abs(sweep) / (Math.PI / 2) - 1e-9)); double st = sweep / n, k = 4.0 / 3 * Math.Tan(st / 4);
                for (var i = 0; i < n; i++) { double a = t1 + i * st, b = a + st, c1 = Math.Cos(a), s1 = Math.Sin(a), c2 = Math.Cos(b), s2 = Math.Sin(b); var p = Back(cx + r * (c1 - k * s1), cy + r * (s1 + k * c1)); var u = Back(cx + r * (c2 + k * s2), cy + r * (s2 - k * c2)); var v = i == n - 1 ? (X: x2, Y: y2) : Back(cx + r * c2, cy + r * s2); o.Add([2, p.X, p.Y, u.X, u.Y, v.X, v.Y]); }
            }
            static List<double[]> Pairs(Dictionary<string, XElement> c, double w, double h, bool poly, int size)
            {
                var e = c.TryGetValue(poly ? "A" : "E", out var x) ? (At(x, "F") is { Length: > 5 } f && f.Contains('(') ? f : At(x, "V") ?? "") : ""; var n = Regex.Matches(e, @"-?\d+\.?\d*(?:[eE][-+]?\d+)?").Select(m => D(m.Value) ?? 0).ToList(); var head = poly ? 2 : 4; if (n.Count < head) return []; bool rx = n[head - 2] == 0, ry = n[head - 1] == 0; var o = new List<double[]>();
                for (var i = head; i + size <= n.Count && o.Count < 4000; i += size) { var p = n.GetRange(i, size).ToArray(); if (rx) p[0] *= w; if (ry) p[1] *= h; o.Add(p); } return o;
            }
            // a smooth curve given by control points: walked along in small steps
            void Nurbs(Dictionary<string, XElement> c, double w0, double h0, double X, double Y)
            {
                double N(string n) => c.TryGetValue(n, out var e) ? D(At(e, "V")) ?? 0 : 0; var e = c.TryGetValue("E", out var ec) ? (At(ec, "F") is { Length: > 5 } f && f.Contains('(') ? f : At(ec, "V") ?? "") : ""; var hd = Regex.Matches(e, @"-?\d+\.?\d*(?:[eE][-+]?\d+)?").Take(4).Select(m => D(m.Value) ?? 0).ToList(); var mid = Pairs(c, w0, h0, false, 4); if (hd.Count < 4 || mid.Count == 0) { o.Add([1, X, Y]); x = X; y = Y; return; }
                var deg = Math.Clamp((int)hd[1], 1, 9); double last = hd[0]; var P = new List<double[]> { new[] { x, y, N("C"), N("D") } }; P.AddRange(mid); P.Add([X, Y, N("A"), N("B")]); var K = P.Select(p => p[2]).ToList(); while (K.Count < P.Count + deg + 1) K.Add(last);
                foreach (var p in P) if (p[3] == 0) p[3] = 1; double lo = K[deg], hi = K[P.Count]; if (hi <= lo) { foreach (var p in P.Skip(1)) o.Add([1, p[0], p[1]]); x = X; y = Y; return; }
                var steps = Math.Min(200, P.Count * 8);
                for (var i = 1; i < steps; i++)
                {
                    var t = lo + (hi - lo) * i / steps; var s = deg; while (s < P.Count - 1 && t >= K[s + 1]) s++; var q = new double[deg + 1][]; for (var j = 0; j <= deg; j++) { var p = P[Math.Clamp(j + s - deg, 0, P.Count - 1)]; q[j] = [p[0] * p[3], p[1] * p[3], p[3]]; }
                    for (var r = 1; r <= deg; r++) for (var j = deg; j >= r; j--) { double a = K[Math.Clamp(j + s - deg, 0, K.Count - 1)], b = K[Math.Clamp(j + 1 + s - r, 0, K.Count - 1)], al = b > a ? (t - a) / (b - a) : 0; for (var z = 0; z < 3; z++) q[j][z] = (1 - al) * q[j - 1][z] + al * q[j][z]; }
                    if (q[deg][2] != 0) o.Add([1, q[deg][0] / q[deg][2], q[deg][1] / q[deg][2]]);
                }
                o.Add([1, X, Y]); x = X; y = Y;
            }
        }
    }
}
