using System.Buffers.Binary;
using System.Globalization;
using System.IO.Compression;
using System.Text;
using System.Text.Json.Nodes;
using System.Xml.Linq;

namespace Vaikunth.AnantaCanvas.Export;

/// <summary>
/// Opens the old binary drawings (.vsd, .vst, .vss of 2000 to 2010 and most of 5.0) without any other program. The records of the
/// file are written again as the open .vsdx parts in memory, and <see cref="VsdxReader"/> does the rest, so both kinds look the same.
/// Our own code. The places of the values in the records follow the public table of Apache POI (Apache License 2.0).
/// </summary>
public static class VsdReader
{
    private const int MaxStreams = 200_000; private const long MaxAll = 300L * 1024 * 1024;
    private readonly record struct Rec(int T, int Id, int Level, byte[] B);
    private readonly record struct Ptr(int T, int At, int Len, int F);

    public static bool IsOld(byte[] file) => file.Length > 512 && file[0] == 0xD0 && file[1] == 0xCF && file[2] == 0x11 && file[3] == 0xE0;

    public static VsdxReader.Result Read(byte[] file)
    {
        var d = Compound(file, "VisioDocument") ?? throw new CanvasFileException("There is no drawing in this file."); if (d.Length < 0x40 || !Encoding.ASCII.GetString(d, 0, 11).StartsWith("Visio (TM)", StringComparison.Ordinal)) throw new CanvasFileException("There is no drawing in this file.");
        int v = d[0x1A]; if (v < 5) throw new CanvasFileException("This drawing is from before 1997. Files from 5.0 on can be opened.");
        var walk = new Walk(d, v); walk.Go(walk.Pointer(d, 0x24), 0, 0, 0); if (walk.Out.Count < 3) throw new CanvasFileException("This drawing is damaged and can't be read.");
        var r = VsdxReader.Read(new MemoryStream(new Pack(walk.Out, v).Build())); Glue(r.Doc); return r;
    }

    // ------------------------------------------------------------ the file inside the file
    private static byte[]? Compound(byte[] f, string name)
    {
        int I(byte[] b, int o) => o >= 0 && o + 4 <= b.Length ? BinaryPrimitives.ReadInt32LittleEndian(b.AsSpan(o)) : -1; int ss = 1 << Math.Clamp(f[30] | f[31] << 8, 7, 16), per = ss / 4; var most = f.Length / ss + 2;
        var fat = new List<int>(); var parts = new List<int>(); for (var i = 0; i < 109; i++) if (I(f, 76 + i * 4) is >= 0 and var s) parts.Add(s);
        for (int x = I(f, 68), n = 0; x >= 0 && n++ < most; x = I(f, (x + 1) * ss + ss - 4)) for (var i = 0; i < per - 1; i++) if (I(f, (x + 1) * ss + i * 4) is >= 0 and var s) parts.Add(s);
        foreach (var s in parts.Take(most)) for (var i = 0; i < per; i++) fat.Add(I(f, (s + 1) * ss + i * 4));
        byte[] Chain(int s, long len) { using var m = new MemoryStream(); for (var n = 0; s >= 0 && s < fat.Count && n++ < most && m.Length < len; s = fat[s]) { var at = (s + 1L) * ss; if (at >= f.Length) break; m.Write(f, (int)at, (int)Math.Min(ss, f.Length - at)); } var a = m.ToArray(); return a.Length > len ? a[..(int)len] : a; }
        var dir = Chain(I(f, 48), long.MaxValue); byte[]? small = null;
        for (var o = 0; o + 128 <= dir.Length; o += 128)
        {
            var n = Math.Clamp((dir[o + 64] | dir[o + 65] << 8) - 2, 0, 62); var kind = dir[o + 66]; var start = I(dir, o + 116); var len = (long)(uint)I(dir, o + 120);
            if (kind == 5) { small = Chain(start, len); continue; }
            if (kind != 2 || !Encoding.Unicode.GetString(dir, o, n).Equals(name, StringComparison.OrdinalIgnoreCase)) continue;
            if (len >= 4096 || small is null) return Chain(start, len);
            var mf = Chain(I(f, 60), long.MaxValue); using var m = new MemoryStream(); for (int s = start, k = 0; s >= 0 && k++ < 70 && m.Length < len; s = I(mf, s * 4)) if (s * 64 + 64 <= small.Length) m.Write(small, s * 64, 64); return m.ToArray()[..(int)Math.Min(len, m.Length)];
        }
        return null;
    }

    // ------------------------------------------------------------ pointers and records
    private sealed class Walk(byte[] d, int v)
    {
        public readonly List<Rec> Out = []; private int _n; private long _all;
        private static int U16(byte[] b, int o) => o + 2 <= b.Length ? b[o] | b[o + 1] << 8 : 0;
        private static int I32(byte[] b, int o) => o >= 0 && o + 4 <= b.Length ? BinaryPrimitives.ReadInt32LittleEndian(b.AsSpan(o)) : 0;
        public Ptr Pointer(byte[] b, int o) => v >= 6 ? new(I32(b, o), I32(b, o + 8), I32(b, o + 12), U16(b, o + 16)) : new(U16(b, o), I32(b, o + 8), I32(b, o + 12), U16(b, o + 2));

        public void Go(Ptr p, int idx, int level, int depth)
        {
            if (depth > 40 || ++_n > MaxStreams || p.At < 0 || p.Len <= 0 || p.At >= d.Length) return; var raw = d.AsSpan(p.At, Math.Min(p.Len, d.Length - p.At)); var packed = (p.F & 2) != 0; var c = packed ? Open(raw) : raw.ToArray(); if ((_all += c.Length) > MaxAll) throw new CanvasFileException("This drawing is too large to open here."); var kind = p.F >> 4;
            if (kind is 0xD or 0xC or 0x8) { Records(c, idx, level); return; }
            var b = packed && c.Length >= 4 ? c[4..] : c; Out.Add(new(p.T, idx, level, b)); if (kind != 5 || p.T == 0x16) return;
            int q, count; if (v >= 6) { var o = I32(b, 0); count = I32(b, o); q = o + 8; } else { var o = p.T switch { 0x1D or 0x4E => 30, 0x1E => 54, 0x14 => 130, _ => 10 }; count = U16(b, o); q = o + 2; }
            for (int i = 0, size = v >= 6 ? 18 : 16; i < count && q >= 0 && q + size <= b.Length; i++, q += size) { var n = Pointer(b, q); if (n.T != 0) Go(n, i, level + 1, depth + 1); }
        }

        private void Records(byte[] c, int idx, int level)
        {
            var head = v >= 6 ? 19 : 12;
            for (var i = 0; i + head <= c.Length;)
            {
                int t, id, lev, len, tail = 0;
                if (v >= 6)
                {
                    t = I32(c, i); id = I32(c, i + 4); var more = I32(c, i + 8); len = I32(c, i + 12); lev = U16(c, i + 16); var u = c[i + 18]; if (t is 0x2C or 0x65 or 0x66 or 0x69 or 0x6A or 0x6B or 0x70 or 0x71 || more != 0) tail = 8;
                    if (v > 6 && t is not (0x1F or 0xC9) && (tail > 0 || t == 0x69 || lev == 2 && u == 0x55 || lev == 2 && u == 0x54 && t is 0xAA or 0xA9 or 0xB4 or 0xB6 || lev == 3 && u != 0x50)) tail += 4;
                }
                else { t = U16(c, i); id = U16(c, i + 2); lev = c[i + 4]; len = I32(c, i + 8); }
                if (t is < 0 or > 0xFF || len < 0 || ++_n > MaxStreams) return; var b = c.AsSpan(i + head, Math.Min(len, c.Length - i - head)).ToArray(); Out.Add(new(t, lev == 0 ? idx : id, level + lev, b)); if (v < 6 && t is >= 0x64 and <= 0x76) Inner(b, level + lev + 1); i += head + len + tail;
            }
        }
        /// <summary>5.0 keeps the rows of a list inside the list; the list of their places stands at its end, last one first.</summary>
        private void Inner(byte[] b, int level)
        {
            if (b.Length < 8) return; var n = U16(b, b.Length - 4); if (n == 0 || n * 4 + 4 > b.Length) return; var end = b.Length - 4 - n * 4;      // the last two bytes say where this list of places begins
            for (var k = 0; k < n; k++) { int q = b.Length - 4 - 4 * (k + 1), t = U16(b, q), a = U16(b, q + 2), z = k + 1 < n ? U16(b, q - 2) : end; if (t is > 0x7F and < 0xD0 && a < z && z <= end) Out.Add(new(t, k, level, b[a..z])); }
        }
        /// <summary>The packing of these files: eight signs a round, either one byte as it is or a piece of the last 4,096 bytes again.</summary>
        private static byte[] Open(ReadOnlySpan<byte> s)
        {
            var o = new MemoryStream(s.Length * 3); var win = new byte[4096]; int pos = 0, i = 0;
            while (i < s.Length)
            {
                int f = s[i++]; for (var k = 0; k < 8 && i < s.Length; k++)
                    if ((f >> k & 1) != 0) { var c = s[i++]; win[pos++ & 4095] = c; o.WriteByte(c); }
                    else { if (i + 1 >= s.Length) { i = s.Length; break; } int a = s[i], b = s[i + 1]; i += 2; int len = (b & 15) + 3, at = (b & 0xF0) << 4 | a; at = at > 4078 ? at - 4078 : at + 18; for (var j = 0; j < len; j++) { var c = win[at + j & 4095]; win[pos++ & 4095] = c; o.WriteByte(c); } }
                if (o.Length > 80 * 1024 * 1024) throw new CanvasFileException("This drawing is too large to open here.");
            }
            return o.ToArray();
        }
    }

    // ------------------------------------------------------------ written again as open parts
    private sealed class Shape { public int Id, Parent; public required XElement X; public Dictionary<int, XElement> Geo = []; public List<string> Names = []; public List<string?> Fields = []; public List<int>? Order; public int Master = -1, MasterShape = -1; public byte[]? Pic; public int Chars, Paras; public string? Text; }
    private sealed class Sheet { public int Id; public string Name = ""; public int Under = -1; public XElement Page = new("PageSheet"); public List<Shape> Shapes = []; public List<int>? Order; }

    private sealed class Pack
    {
        private readonly int _v; private readonly Dictionary<int, string> _names = []; private readonly List<Sheet> _pages = [], _masters = []; private readonly List<string> _colors = []; private readonly List<XElement> _styles = []; private readonly List<(string Path, byte[] B)> _media = [];

        public Pack(List<Rec> all, int v)
        {
            _v = v; Encoding.RegisterProvider(CodePagesEncodingProvider.Instance); List<Sheet>? book = null; Sheet? cur = null; Shape? s = null; XElement? style = null; XElement? geo = null; var geoN = 0; var row = 0; var pageNames = new Dictionary<int, int>(); var masterNames = new Dictionary<int, int>(); var at = 0; int nCh = 0, nPa = 0;
            foreach (var r in all)
            {
                var b = r.B; if (book is not null && r.Level <= at) { book = null; cur = null; s = null; style = null; geo = null; }
                switch (r.T)
                {
                    case 0x16: for (var i = 4; i + 4 <= b.Length && _colors.Count < (b.Length > 2 ? b[2] : 0); i += 4) _colors.Add($"#{b[i]:X2}{b[i + 1]:X2}{b[i + 2]:X2}"); break;
                    case 0x33: if (b.Length > 4) _names[r.Id] = Words(b, 4); break;
                    case 0x1D: book = _masters; at = r.Level; cur = null; s = null; style = null; break;
                    case 0x27: book = _pages; at = r.Level; cur = null; s = null; style = null; break;
                    case 0x1A: book = null; cur = null; s = null; at = r.Level; break;
                    case 0x15 or 0x1E when book is not null: cur = new Sheet { Id = r.Id }; if (r.T == 0x15) cur.Under = _v >= 6 ? I(b, 8) : -1; book.Add(cur); s = null; geo = null; break;
                    case 0xC9 when book is not null && r.Level == at + 1: { var into = ReferenceEquals(book, _pages) ? pageNames : masterNames; if (_v >= 6) { var n = I(b, 0); for (var i = 0; i < n && 4 + i * 13 + 12 <= b.Length; i++) into[I(b, 4 + i * 13 + 8)] = I(b, 4 + i * 13); } break; }
                    case 0x4A when book is null: style = new XElement("StyleSheet", new XAttribute("ID", _styles.Count)); Refs(style, b); _styles.Add(style); s = null; cur = null; nCh = nPa = 0; break;
                    case 0x46: s = null; geo = null; break;
                    case 0x47 or 0x48 or 0x4D or 0x4E when cur is not null:
                        s = new Shape { Id = r.Id, X = new XElement("Shape", new XAttribute("ID", r.Id), new XAttribute("Type", r.T switch { 0x47 => "Group", 0x4E => "Foreign", 0x4D => "Guide", _ => "Shape" })) }; Refs(s.X, b); geo = null; geoN = 0; nCh = nPa = 0;
                        if (_v >= 6) { s.Parent = I(b, 10); s.Master = I(b, 18); s.MasterShape = I(b, 26); } else { s.Parent = S(b, 2); s.Master = S(b, 6); s.MasterShape = S(b, 8); } cur.Shapes.Add(s); break;
                    case 0x65: { if (cur is null) break; var o = new List<int>(); if (s is null) cur.Order = o; else s.Order = o; break; }
                    case 0x83: if (cur is not null) (s is null ? cur.Order : s.Order)?.Add(_v >= 6 ? I(b, 0) : S(b, 0)); break;
                    case 0x92 when cur is not null && s is null: Cells(cur.Page, b, ("PageWidth", 1), ("PageHeight", 10), ("PageScale", 37), ("DrawingScale", 46)); break;
                    case 0x9B when s is not null: Cells(s.X, b, ("PinX", 1), ("PinY", 10), ("Width", 19), ("Height", 28), ("LocPinX", 37), ("LocPinY", 46), ("Angle", 55)); if (b.Length > 64) { Cell(s.X, "FlipX", b[63] != 0 ? "1" : "0"); Cell(s.X, "FlipY", b[64] != 0 ? "1" : "0"); } break;
                    case 0x9C when s is not null: Cells(s.X, b, ("TxtPinX", 1), ("TxtPinY", 10), ("TxtWidth", 19), ("TxtHeight", 28), ("TxtLocPinX", 37), ("TxtLocPinY", 46), ("TxtAngle", 55)); break;
                    case 0x9D when s is not null: Cells(s.X, b, ("BeginX", 1), ("BeginY", 10), ("EndX", 19), ("EndY", 28)); break;
                    case 0x85 when (s?.X ?? style) is { } x: Cells(x, b, ("LineWeight", _v >= 6 ? 1 : 4), ("Rounding", _v >= 6 ? 16 : 15)); if (_v >= 6 && b.Length > 26) { Cell(x, "LineColor", Rgb(b, 9)); Cell(x, "LinePattern", b[14]); Cell(x, "BeginArrow", b[25]); Cell(x, "EndArrow", b[26]); } else if (b.Length > 26) { Cell(x, "LineColor", Color(b[12])); Cell(x, "LinePattern", b[13]); Cell(x, "BeginArrow", b[25]); Cell(x, "EndArrow", b[26]); } break;
                    case 0x86 when (s?.X ?? style) is { } x: if (_v >= 6 && b.Length > 10) { Cell(x, "FillForegnd", Rgb(b, 0)); Cell(x, "FillBkgnd", Rgb(b, 5)); Cell(x, "FillPattern", b[10]); if (b[4] > 0) Cell(x, "FillForegndTrans", (b[4] / 255.0).ToString("0.###", CultureInfo.InvariantCulture)); } else if (b.Length > 4) { Cell(x, "FillForegnd", Color(b[2])); Cell(x, "FillBkgnd", Color(b[3])); Cell(x, "FillPattern", b[4]); } break;
                    case 0x87 when (s?.X ?? style) is { } x: if (b.Length > 36) Cell(x, "VerticalAlign", b[36]); break;
                    case 0x94 when (s?.X ?? style) is { } x:
                        if (b.Length < 20) break; var ch = Section(x, "Character"); var rc = new XElement("Row", new XAttribute("IX", nCh++)); if (_v >= 6 && b.Length > 25) { Cell(rc, "Color", Rgb(b, 6)); Cell(rc, "Style", b[11] & 7); if (Num(b, 18) is > 0 and < 20 and var z) Cell(rc, "Size", z); } else { Cell(rc, "Color", Color(b[4])); Cell(rc, "Style", b[5] & 7); if (Num(b, 12) is > 0 and < 20 and var z) Cell(rc, "Size", z); } ch.Add(rc); if (s is not null) s.X.AddAnnotation(new Run(true, _v >= 6 ? I(b, 0) : U(b, 0))); break;
                    case 0x95 when (s?.X ?? style) is { } x: if (b.Length > 58 || _v < 6 && b.Length > 56) { var rp = new XElement("Row", new XAttribute("IX", nPa++)); Cell(rp, "HorzAlign", b[_v >= 6 ? 58 : 56]); Section(x, "Paragraph").Add(rp); if (s is not null) s.X.AddAnnotation(new Run(false, _v >= 6 ? I(b, 0) : U(b, 0))); } break;
                    case 0x6C when s is not null: geo = null; row = 0; break;
                    case 0x89 when s is not null: geo = new XElement("Section", new XAttribute("N", "Geometry"), new XAttribute("IX", geoN++)); row = 0; if (b.Length > 0) { Cell(geo, "NoFill", b[0] & 1); Cell(geo, "NoLine", b[0] >> 1 & 1); Cell(geo, "NoShow", b[0] >> 2 & 1); } s.X.Add(geo); break;
                    case 0x8A or 0x8B or 0x8C or 0x8F or 0x90 or 0xA5 or 0xA6 or 0xC1 or 0xC3 when geo is not null:
                        var g = new XElement("Row", new XAttribute("T", r.T switch { 0x8A => "MoveTo", 0x8C => "ArcTo", 0x8F => "Ellipse", 0x90 => "EllipticalArcTo", _ => "LineTo" }), new XAttribute("IX", ++row)); Cells(g, b, ("X", 1), ("Y", 10)); if (r.T is 0x8C or 0x8F or 0x90) Cells(g, b, ("A", 19)); if (r.T is 0x8F or 0x90) Cells(g, b, ("B", 28), ("C", 37), ("D", 46)); geo.Add(g); break;
                    case 0x0E when s is not null: if (b.Length > 8) s.Text = Words(b, 8); break;
                    case 0x2D when s is not null: s.Names.Add(Words(b, 0)); break;
                    case 0xA1 when s is not null: s.Fields.Add(b.Length > 15 ? b[7] == 0xE8 ? "#" + I(b, 8) : Num(b, 8) is { } num ? num.ToString("0.##", CultureInfo.InvariantCulture) : "" : ""); break;
                    case 0x0C when s is not null: s.Pic = b; break;
                }
            }
            foreach (var p in _pages) p.Name = pageNames.TryGetValue(p.Id, out var n) && _names.TryGetValue(n, out var t) && t.Length > 0 ? t : "Page " + (p.Id + 1); foreach (var p in _masters) p.Name = masterNames.TryGetValue(p.Id, out var n) && _names.TryGetValue(n, out var t) ? t : "";
        }

        private sealed record Run(bool Char, int Len);
        private static int I(byte[] b, int o) => o + 4 <= b.Length ? BinaryPrimitives.ReadInt32LittleEndian(b.AsSpan(o)) : -1;
        private static int U(byte[] b, int o) => o + 2 <= b.Length ? b[o] | b[o + 1] << 8 : 0;
        private static int S(byte[] b, int o) { var n = U(b, o); return n == 0xFFFF ? -1 : n; }
        private static double? Num(byte[] b, int o) => o + 8 <= b.Length && BinaryPrimitives.ReadDoubleLittleEndian(b.AsSpan(o)) is var n && double.IsFinite(n) && Math.Abs(n) < 1e7 ? n : null;
        private static void Cell(XElement x, string n, object v) { var had = x.Elements("Cell").FirstOrDefault(c => (string?)c.Attribute("N") == n); had?.Remove(); x.AddFirst(new XElement("Cell", new XAttribute("N", n), new XAttribute("V", v is double d ? d.ToString("R", CultureInfo.InvariantCulture) : v.ToString()!))); }
        private static void Cells(XElement x, byte[] b, params (string N, int At)[] c) { foreach (var (n, at) in c) if (Num(b, at) is { } v) Cell(x, n, v); }
        private static XElement Section(XElement x, string n) { var s = x.Elements("Section").FirstOrDefault(q => (string?)q.Attribute("N") == n); if (s is null) x.Add(s = new XElement("Section", new XAttribute("N", n))); return s; }
        private static string Rgb(byte[] b, int o) => $"#{b[o + 1]:X2}{b[o + 2]:X2}{b[o + 3]:X2}"; private string Color(int i) => i < _colors.Count ? _colors[i] : "#000000";
        private void Refs(XElement x, byte[] b) { int[] at = _v >= 6 ? [34, 42, 50] : [10, 12, 14]; string[] n = ["LineStyle", "FillStyle", "TextStyle"]; for (var i = 0; i < 3; i++) if ((_v >= 6 ? I(b, at[i]) : S(b, at[i])) is >= 0 and < 100000 and var id) x.SetAttributeValue(n[i], id); }
        private string Words(byte[] b, int o) => Clean((_v > 6 && !Plain(b, o) ? Encoding.Unicode : Encoding.GetEncoding(1252)).GetString(b, o, b.Length - o).TrimEnd('\0'));
        /// <summary>Newer files hold two bytes a letter, but some words were written with one.</summary>
        private static bool Plain(byte[] b, int o) { var e = b.Length; while (e > o && b[e - 1] == 0) e--; if (e - o < 2) return false; for (var i = o; i < e; i++) if (b[i] is < 0x20 or > 0x7E && b[i] is not (9 or 10 or 13)) return false; return true; }
        private static string Clean(string s) { var o = new StringBuilder(s.Length); foreach (var c in s) if (c is '\n' or '\r' or '\t' or '\u2028' || c >= ' ' && !char.IsSurrogate(c) && c is not ('\uFFFE' or '\uFFFF') || char.IsSurrogate(c)) o.Append(c); try { return System.Xml.XmlConvert.VerifyXmlChars(o.ToString()); } catch (System.Xml.XmlException) { return new string([.. o.ToString().Where(c => !char.IsSurrogate(c))]); } }

        public byte[] Build()
        {
            XNamespace rel = "http://schemas.openxmlformats.org/package/2006/relationships", o = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"; using var m = new MemoryStream();
            using (var z = new ZipArchive(m, ZipArchiveMode.Create, true))
            {
                void Put(string p, XElement x) { using var s = z.CreateEntry(p, CompressionLevel.Fastest).Open(); x.Save(s, SaveOptions.DisableFormatting); }
                void Rels(string part, IEnumerable<(string Id, string Type, string To)> r) { var i = part.LastIndexOf('/'); Put((i < 0 ? "" : part[..(i + 1)]) + "_rels/" + part[(i + 1)..] + ".rels", new XElement(rel + "Relationships", r.Select(q => new XElement(rel + "Relationship", new XAttribute("Id", q.Id), new XAttribute("Type", "x/" + q.Type), new XAttribute("Target", q.To))))); }
                Rels("", [("rId1", "document", "visio/document.xml")]); Put("visio/document.xml", new XElement("VisioDocument", new XElement("Colors", _colors.Select((c, i) => new XElement("ColorEntry", new XAttribute("IX", i), new XAttribute("RGB", c)))), new XElement("StyleSheets", _styles)));
                Rels("visio/document.xml", [("rId1", "masters", "masters/masters.xml"), ("rId2", "pages", "pages/pages.xml")]);
                void Book(string dir, string top, string one, List<Sheet> L)
                {
                    Put($"visio/{dir}/{dir}.xml", new XElement(top, L.Select(p => new XElement(one, new XAttribute("ID", p.Id), new XAttribute("Name", p.Name), new XAttribute("NameU", p.Name), p.Under >= 0 && one == "Page" ? new XAttribute("BackPage", p.Under) : null, one == "Page" && L.Any(q => q.Under == p.Id) ? new XAttribute("Background", "1") : null, p.Page, new XElement("Rel", new XAttribute(o + "id", "rId" + p.Id))))));
                    Rels($"visio/{dir}/{dir}.xml", L.Select(p => ("rId" + p.Id, "part", $"{one.ToLowerInvariant()}{p.Id}.xml")));
                    foreach (var p in L) { var part = $"visio/{dir}/{one.ToLowerInvariant()}{p.Id}.xml"; var pics = new List<(string, string, string)>(); Put(part, new XElement("Contents", new XElement("Shapes", Tree(p, pics)))); Rels(part, pics); }
                }
                Book("masters", "Masters", "Master", _masters.DistinctBy(p => p.Id).ToList()); Book("pages", "Pages", "Page", _pages.DistinctBy(p => p.Id).ToList()); foreach (var (p, b) in _media) { using var s = z.CreateEntry(p, CompressionLevel.NoCompression).Open(); s.Write(b); }
            }
            return m.ToArray();

            IEnumerable<XElement> Tree(Sheet p, List<(string, string, string)> pics)
            {
                var by = new Dictionary<int, Shape>(); foreach (var s in p.Shapes) by.TryAdd(s.Id, s); var kids = p.Shapes.Where(s => by[s.Id] == s).ToLookup(s => s.Parent > 0 && s.Parent != s.Id && by.ContainsKey(s.Parent) ? s.Parent : 0); var used = new HashSet<int>();
                List<XElement> Of(int parent, List<int>? order, int master, int depth)
                {
                    var L = new List<XElement>(); if (depth > 18) return L;
                    foreach (var s in kids[parent].OrderBy(s => order?.IndexOf(s.Id) is >= 0 and var i ? i : 100000))
                    {
                        if (!used.Add(s.Id)) continue; if (s.Master >= 0) s.X.SetAttributeValue(s.Master == master ? "MasterShape" : "Master", s.Master == master ? s.MasterShape : s.Master); if (Text(s) is { } t) s.X.Add(t);
                        if (s.Pic is { Length: > 8 } b) { var ext = b[0] == 0x89 && b[1] == 'P' ? "png" : b[0] == 0xFF && b[1] == 0xD8 ? "jpg" : b[0] == 'G' && b[1] == 'I' ? "gif" : b[0] == 'B' && b[1] == 'M' ? "bmp" : "emf"; var name = $"m{_media.Count + 1}.{ext}"; if (ext == "emf") b = [0]; _media.Add(("visio/media/" + name, b)); pics.Add(("rId" + pics.Count, "image", "../media/" + name)); s.X.Add(new XElement("ForeignData", new XElement("Rel", new XAttribute(o + "id", "rId" + (pics.Count - 1))))); }
                        var inner = Of(s.Id, s.Order, s.Master >= 0 ? s.Master : master, depth + 1); if (inner.Count > 0) { if ((string?)s.X.Attribute("Type") != "Group") s.X.SetAttributeValue("Type", "Group"); s.X.Add(new XElement("Shapes", inner)); } L.Add(s.X);
                    }
                    return L;
                }
                return Of(0, p.Order, -1, 0);
            }
        }

        /// <summary>The words with the places where the look changes, and what the fields show.</summary>
        private static XElement? Text(Shape s)
        {
            if (s.Text is not { Length: > 0 } t) return null; var x = new XElement("Text"); var n = 0; var cut = new SortedDictionary<int, List<XElement>>(); int c = 0, p = 0, ci = 0, pi = 0;
            foreach (var r in s.X.Annotations<Run>()) { ref var at = ref c; if (!r.Char) at = ref p; if (at < t.Length || at == 0) { if (!cut.TryGetValue(at, out var L)) cut[at] = L = []; L.Add(new XElement(r.Char ? "cp" : "pp", new XAttribute("IX", r.Char ? ci : pi))); } if (r.Char) ci++; else pi++; at = r.Len <= 0 ? int.MaxValue / 2 : at + r.Len; }
            string Field(int i) { var f = i < s.Fields.Count ? s.Fields[i] : ""; if (f is not ['#', ..]) return f ?? ""; return int.TryParse(f.AsSpan(1), out var k) && k >= 0 && k < s.Names.Count ? s.Names[k] : ""; }
            var b = new StringBuilder(); void Out() { if (b.Length > 0) { x.Add(new XText(b.ToString())); b.Clear(); } } for (var i = 0; i < t.Length; i++) { if (cut.TryGetValue(i, out var L)) { Out(); x.Add(L); } if (t[i] == '\uFFFC' || t[i] == '\u001E') b.Append(Field(n++)); else b.Append(t[i]); } Out(); return x.Value.Trim().Length == 0 ? null : x;
        }
    }

    // ------------------------------------------------------------ lines that end on a shape belong to it
    private static void Glue(JsonObject doc)
    {
        foreach (var p in doc["pages"]!.AsArray())
        {
            var S = p!["shapes"]!.AsArray().Where(s => (string?)s!["t"] is not "words" and not null).Select(s => (Id: (string)s!["id"]!, X: s["x"]!.GetValue<double>(), Y: s["y"]!.GetValue<double>(), W: s["w"]!.GetValue<double>(), H: s["h"]!.GetValue<double>(), R: (double?)s["r"] ?? 0)).Where(s => s.W > 8 && s.H > 8).ToList(); if (S.Count > 4000) continue;
            foreach (var l in p["lines"]!.AsArray())
            {
                string? At(JsonNode? e, string? not) { if (e?["x"] is null) return null; double x = e["x"]!.GetValue<double>(), y = e["y"]!.GetValue<double>(); string? best = null; var area = 1e12; foreach (var s in S) { if (s.Id == not) continue; double a = s.R * Math.PI / 180, cx = s.X + s.W / 2, cy = s.Y + s.H / 2, dx = x - cx, dy = y - cy, u = Math.Abs(dx * Math.Cos(a) + dy * Math.Sin(a)), w = Math.Abs(-dx * Math.Sin(a) + dy * Math.Cos(a)); if (u > s.W / 2 + 2 || w > s.H / 2 + 2 || u < s.W / 2 - 3 && w < s.H / 2 - 3) continue; if (s.W * s.H < area) { area = s.W * s.H; best = s.Id; } } return best; }
                var from = At(l!["a"], (string?)l["b"]?["s"]); var to = At(l["b"], from ?? (string?)l["a"]?["s"]); if (from is not null) l["a"] = new JsonObject { ["s"] = from }; if (to is not null) l["b"] = new JsonObject { ["s"] = to };
            }
        }
    }
}
