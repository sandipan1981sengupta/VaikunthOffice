using System.Globalization;
using System.Text.Json;
using ACadSharp;
using ACadSharp.Entities;
using ACadSharp.IO;
using ACadSharp.Tables;
using ACadSharp.Types.Units;
using CSMath;

namespace Vaikunth.AnantaCanvas.Export;

/// <summary>Writes a page as a .dxf or .dwg drawing: outlines, circles, words, hatches, blocks and dimensions stay what they are.
/// The browser sends every length in page px and says how long one px is in the unit of the file.</summary>
public static class CadWriter
{
    public static byte[] Build(JsonElement d, bool dwg)
    {
        var safe = CultureInfo.CurrentCulture; CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
        try { return new Make(d).Run(dwg); }
        finally { CultureInfo.CurrentCulture = safe; }
    }
    private static string? Str(JsonElement e, string n) => e.TryGetProperty(n, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
    private static double Num(JsonElement e, string n, double or = 0) => e.TryGetProperty(n, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetDouble(out var x) && double.IsFinite(x) ? x : or;
    private static IEnumerable<JsonElement> Arr(JsonElement e, string n) => e.TryGetProperty(n, out var v) && v.ValueKind == JsonValueKind.Array ? v.EnumerateArray() : [];

    private sealed class Make
    {
        private readonly JsonElement d; private readonly CadDocument doc = new(ACadVersion.AC1032); private readonly double k, top; private readonly Dictionary<string, Layer> layers = new(StringComparer.OrdinalIgnoreCase); private readonly Dictionary<string, BlockRecord> blocks = new(StringComparer.OrdinalIgnoreCase); private readonly Dictionary<string, LineType> dashes = []; private DimensionStyle style = null!;
        public Make(JsonElement e) { d = e; k = Num(e, "k", 1); top = Num(e, "h"); }

        public byte[] Run(bool dwg)
        {
            doc.Header.InsUnits = Str(d, "unit") switch { "mm" => UnitsType.Millimeters, "cm" => UnitsType.Centimeters, "ft" => UnitsType.Feet, "in" => UnitsType.Inches, _ => UnitsType.Meters };
            var px = 25.4 / 96;                                     // dash lengths as they look on the paper
            foreach (var (key, name, seg) in new[] { ("dash", "DASHED", new[] { 8.0, -5 }), ("dot", "DOT", [0.0, -4]), ("dashdot", "CENTER", [14.0, -4, 3, -4]), ("longdash", "LONGDASH", [14.0, -6]) })
            { var t = new LineType(name) { Description = name }; foreach (var s in seg) t.AddSegment(new LineType.Segment { Length = s * k }); doc.LineTypes.Add(t); dashes[key] = t; }
            _ = px;
            foreach (var l in Arr(d, "layers")) Of(Str(l, "n"), l);
            style = new DimensionStyle("VAIKUNTH") { TextHeight = Num(d, "dimText", 11.5) * k, ArrowSize = 10 * k, ExtensionLineExtension = 5 * k, ExtensionLineOffset = 3 * k, DimensionLineGap = 3 * k, DecimalPlaces = (short)Math.Clamp(Num(d, "dp", 2), 0, 6) }; doc.DimensionStyles.Add(style);
            foreach (var b in Arr(d, "blocks")) { var n = Name(Str(b, "n") ?? "Block"); if (doc.BlockRecords.Contains(n)) continue; var r = new BlockRecord(n); doc.BlockRecords.Add(r); blocks[Str(b, "n") ?? ""] = r; }
            foreach (var b in Arr(d, "blocks")) if (blocks.TryGetValue(Str(b, "n") ?? "", out var r)) foreach (var i in Arr(b, "items")) foreach (var e in One(i, Num(b, "h"))) r.Entities.Add(e);
            foreach (var i in Arr(d, "items")) foreach (var e in One(i, top)) doc.Entities.Add(e);
            foreach (var dim in doc.Entities.OfType<Dimension>().ToList()) try { dim.UpdateBlock(); } catch (Exception x) when (x is not OutOfMemoryException) { }
            using var ms = new MemoryStream();
            if (dwg) { using var w = new DwgWriter(ms, doc); w.Configuration.CloseStream = false; w.Write(); } else { using var w = new DxfWriter(ms, doc, false); w.Configuration.CloseStream = false; w.Write(); }
            return ms.ToArray();
        }
        private static string Name(string n) { var s = string.Concat(n.Select(c => "<>/\\\":;?*|,=`".Contains(c) || c < ' ' ? '_' : c)).Trim(); return s.Length == 0 ? "Layer" : s.Length > 200 ? s[..200] : s; }
        private Layer Of(string? n, JsonElement? l = null)
        {
            if (string.IsNullOrWhiteSpace(n)) return doc.Layers["0"]; if (layers.TryGetValue(n, out var got)) return got; var name = Name(n); if (doc.Layers.TryGetValue(name, out var had)) return layers[n] = had!; var y = new Layer(name);
            if (l is { } e) { if (Colour(Str(e, "c")) is { } c) y.Color = c; if (Num(e, "off") > 0) y.IsOn = false; if (Num(e, "lk") > 0) y.Flags |= LayerFlags.Locked; } doc.Layers.Add(y); return layers[n] = y;
        }
        private static Color? Colour(string? h) => h is { Length: 7 } && h[0] == '#' && int.TryParse(h.AsSpan(1), NumberStyles.HexNumber, null, out var v) ? new Color((byte)(v >> 16), (byte)(v >> 8), (byte)v) : null;
        private static LineWeightType Weight(double px) { var mm = px * 25.4 / 96 * 100; var best = LineWeightType.W25; foreach (var w in Enum.GetValues<LineWeightType>()) if ((int)w > 0 && Math.Abs((int)w - mm) < Math.Abs((int)best - mm)) best = w; return best; }
        private Entity Dress(Entity e, JsonElement i)
        {
            e.Layer = Of(Str(i, "ly")); if (Colour(Str(i, "s")) is { } c) e.Color = c; if (Num(i, "w") is > 0 and var w) e.LineWeight = Weight(w); if (Str(i, "d") is { } q && dashes.TryGetValue(q, out var t)) e.LineType = t; return e;
        }
        private XYZ P(JsonElement a, double h) => new(a[0].GetDouble() * k, (h - a[1].GetDouble()) * k, 0);
        private static double B(JsonElement a) => a.GetArrayLength() > 2 ? -a[2].GetDouble() : 0;
        private LwPolyline Line(IEnumerable<JsonElement> v, bool shut, double h) { var p = new LwPolyline { IsClosed = shut }; foreach (var a in v) { var q = P(a, h); p.Vertices.Add(new LwPolyline.Vertex(new XY(q.X, q.Y)) { Bulge = B(a) }); } return p; }

        private IEnumerable<Entity> One(JsonElement i, double h)
        {
            switch (Str(i, "k"))
            {
                case "p":
                    var v = Arr(i, "v").ToList(); if (v.Count < 2) yield break; var shut = Num(i, "c") > 0;
                    if (shut && v.Count == 2 && Math.Abs(Math.Abs(B(v[0])) - 1) < 1e-4 && Math.Abs(Math.Abs(B(v[1])) - 1) < 1e-4) { var a = P(v[0], h); var b = P(v[1], h); yield return Dress(new Circle(new XYZ((a.X + b.X) / 2, (a.Y + b.Y) / 2, 0), Math.Sqrt((a.X - b.X) * (a.X - b.X) + (a.Y - b.Y) * (a.Y - b.Y)) / 2), i); }
                    else if (!shut && v.Count == 2 && B(v[0]) == 0) yield return Dress(new Line(P(v[0], h), P(v[1], h)), i);
                    else if (!shut && v.Count == 2) { var bl = B(v[0]); var a = P(v[0], h); var b = P(v[1], h); yield return Dress(Arc.CreateFromBulge(new XY(a.X, a.Y), new XY(b.X, b.Y), bl), i); }
                    else yield return Dress(Line(v, shut, h), i); break;
                case "e": { var c = P(i.GetProperty("p"), h); double rx = Num(i, "rx") * k, ry = Num(i, "ry") * k, r = -Num(i, "r") * Math.PI / 180; if (rx <= 0 || ry <= 0) yield break; if (ry > rx) { (rx, ry) = (ry, rx); r += Math.PI / 2; } yield return Dress(new Ellipse { Center = c, MajorAxisEndPoint = new XYZ(rx * Math.Cos(r), rx * Math.Sin(r), 0), RadiusRatio = ry / rx, StartParameter = 0, EndParameter = Math.PI * 2 }, i); break; }
                case "t":
                    {
                        var s = Str(i, "t") ?? ""; if (s.Trim().Length == 0) yield break; var al = Str(i, "al") ?? "center"; var p = P(i.GetProperty("p"), h);
                        yield return Dress(new MText(s.Replace("\\", "\\\\").Replace("{", "\\{").Replace("}", "\\}").Replace("\r", "").Replace("\n", "\\P")) { InsertPoint = p, Height = Math.Max(1e-6, Num(i, "z", 12) * .72 * k), AttachmentPoint = al == "left" ? AttachmentPointType.MiddleLeft : al == "right" ? AttachmentPointType.MiddleRight : AttachmentPointType.MiddleCenter, AlignmentPoint = new XYZ(Math.Cos(-Num(i, "r") * Math.PI / 180), Math.Sin(-Num(i, "r") * Math.PI / 180), 0) }, i); break;
                    }
                case "h":
                    {
                        var x = new Hatch { IsSolid = Str(i, "n") is null or "solid", IsAssociative = false }; foreach (var ring in Arr(i, "vv")) { var pts = ring.EnumerateArray().ToList(); if (pts.Count < 2) continue; var bp = new Hatch.BoundaryPath.Polyline { IsClosed = true }; foreach (var a in pts) { var q = P(a, h); bp.Vertices.Add(new XYZ(q.X, q.Y, B(a))); } var path = new Hatch.BoundaryPath { Flags = BoundaryPathFlags.External | BoundaryPathFlags.Polyline }; path.Edges.Add(bp); x.Paths.Add(path); } if (x.Paths.Count == 0) yield break;
                        if (x.IsSolid) x.Pattern = HatchPattern.Solid;
                        else
                        {
                            var pat = new HatchPattern(Name(Str(i, "n")!).ToUpperInvariant()); foreach (var f in Arr(i, "f")) { double ang = f[0].GetDouble() * Math.PI / 180, gap = f[1].GetDouble() * k, on = f[2].GetDouble() * k, off = f[3].GetDouble() * k, sh = f[4].GetDouble() * k, row = f[5].GetDouble() * k; var pl = new HatchPattern.Line { Angle = ang, BasePoint = new XY(-Math.Sin(ang) * sh, Math.Cos(ang) * sh), Offset = new XY(Math.Cos(ang) * row - Math.Sin(ang) * gap, Math.Sin(ang) * row + Math.Cos(ang) * gap) }; if (on > 0) pl.DashLengths.AddRange([on, -off]); pat.Lines.Add(pl); }
                            x.Pattern = pat; x.PatternType = HatchPatternType.Custom; x.PatternScale = 1;
                        }
                        yield return Dress(x, i); break;
                    }
                case "b": { if (!blocks.TryGetValue(Str(i, "n") ?? "", out var r)) yield break; yield return Dress(new Insert(r) { InsertPoint = P(i.GetProperty("p"), h), XScale = Num(i, "sx", 1), YScale = Num(i, "sy", 1), ZScale = 1, Rotation = -Num(i, "r") * Math.PI / 180 }, i); break; }
                case "d":
                    {
                        var p = Arr(i, "v").Select(a => P(a, h)).ToList(); Dimension? m = null; var t = Str(i, "t");
                        switch (Str(i, "dk"))
                        {
                            case "h" when p.Count > 2: m = new DimensionLinear { FirstPoint = p[0], SecondPoint = p[1], DefinitionPoint = p[2], Rotation = 0 }; break;
                            case "v" when p.Count > 2: m = new DimensionLinear { FirstPoint = p[0], SecondPoint = p[1], DefinitionPoint = p[2], Rotation = Math.PI / 2 }; break;
                            case "al" when p.Count > 2: m = new DimensionAligned(p[0], p[1]) { DefinitionPoint = p[2] }; break;
                            case "rad" when p.Count > 1: m = new DimensionRadius { DefinitionPoint = p[0], AngleVertex = p[1] }; break;
                            case "dia" when p.Count > 1: m = new DimensionDiameter { DefinitionPoint = new XYZ(2 * p[0].X - p[1].X, 2 * p[0].Y - p[1].Y, 0), AngleVertex = p[1] }; break;
                            case "ang" when p.Count > 2: m = new DimensionAngular3Pt { AngleVertex = p[0], FirstPoint = p[1], SecondPoint = p[2], DefinitionPoint = p.Count > 3 ? p[3] : p[2] }; break;
                        }
                        if (m is null) yield break; m.Style = style; if (!string.IsNullOrWhiteSpace(t)) m.Text = t; if (p.Count > 2 && Str(i, "dk") is "rad" or "dia") { m.TextMiddlePoint = p[2]; m.IsTextUserDefinedLocation = true; } yield return Dress(m, i); break;
                    }
            }
        }
    }
}
