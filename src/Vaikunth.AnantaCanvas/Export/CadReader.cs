using System.Globalization;
using ACadSharp;
using ACadSharp.Entities;
using ACadSharp.IO;
using ACadSharp.Tables;
using ACadSharp.Types.Units;
using CSMath;

namespace Vaikunth.AnantaCanvas.Export;

/// <summary>Reads a .dxf or .dwg drawing (with the open source library ACadSharp, MIT licence) and answers plain items the browser turns into
/// exact shapes: outlines with bends, words, dimensions, hatches and blocks. y grows downwards in what comes out.</summary>
public static class CadReader
{
    private const int MaxItems = 60000, MaxBlocks = 2000;

    public sealed class Item
    {
        public string K { get; set; } = "p";
        public List<double[]>? V { get; set; }
        public List<List<double[]>>? Vv { get; set; }
        public int C { get; set; }
        public string? S { get; set; }
        public double? W { get; set; }
        public string? D { get; set; }
        public string? Ly { get; set; }
        public string? T { get; set; }
        public double[]? P { get; set; }
        public double R { get; set; }
        public double H { get; set; }
        public string? Al { get; set; }
        public string? Va { get; set; }
        public string? N { get; set; }
        public double Z { get; set; } = 1;
        public string? Dk { get; set; }
    }
    public sealed record LayerItem(string N, string? C, bool Off, bool Lk, double? W, string? D);
    public sealed record Result(double Metres, bool Known, List<LayerItem> Layers, Dictionary<string, List<Item>> Blocks, List<Item> Items, List<string> Notes);

    public static Result Read(Stream file, bool dwg)
    {
        CadDocument doc;
        var safe = CultureInfo.CurrentCulture; CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
        try
        {
            if (dwg) { using var r = new DwgReader(file); doc = r.Read(); }
            else { using var r = new DxfReader(file); doc = r.Read(); }
        }
        catch (Exception e) when (e is not OutOfMemoryException) { throw new CanvasFileException(dwg ? "This .dwg file can't be read. Files saved by AutoCAD release 14 up to today can be opened; save an older or damaged one as .dxf and try again." : "This .dxf file can't be read. It may be damaged."); }
        finally { CultureInfo.CurrentCulture = safe; }
        return new Walk(doc).Run();
    }

    private sealed class Walk(CadDocument doc)
    {
        private readonly Dictionary<string, List<Item>> blocks = new(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, int> skipped = [];
        private double ox, oy; private int count;

        public Result Run()
        {
            var notes = new List<string>(); var (m, known) = Unit(doc.Header.InsUnits, doc.Header.MeasurementUnits.ToString() == "Metric");
            var ents = doc.ModelSpace.Entities.Where(e => !e.IsInvisible).ToList();
            // drawings kept in map coordinates lie millions of units away: bring them near
            double x0 = double.MaxValue, y0 = double.MaxValue;
            foreach (var e in ents)
            {
                try { if (e is XLine or Ray) continue; var b = e.GetBoundingBox(); if (b.Extent != BoundingBoxExtent.Finite || !double.IsFinite(b.Min.X) || Math.Abs(b.Min.X) > 1e12) continue; x0 = Math.Min(x0, b.Min.X); y0 = Math.Min(y0, b.Min.Y); } catch (Exception x) when (x is not OutOfMemoryException) { }
            }
            if (x0 != double.MaxValue && (Math.Abs(x0) > 1e5 || Math.Abs(y0) > 1e5)) { ox = x0; oy = y0; }
            var items = List(ents, 0);
            if (count >= MaxItems) notes.Add($"This drawing is very large. The first {MaxItems:N0} items are shown.");
            foreach (var s in skipped) notes.Add($"{s.Value:N0} {s.Key} {(s.Value == 1 ? "was" : "were")} left out: solid models and pictures can't be shown flat.");
            var layers = doc.Layers.Where(l => l.Name != "Defpoints").Select(l => new LayerItem(l.Name, Hex(l.Color), !l.IsOn || l.Flags.HasFlag(LayerFlags.Frozen), l.Flags.HasFlag(LayerFlags.Locked), Weight(l.LineWeight), Dash(l.LineType))).ToList();
            return new Result(m, known, layers, blocks, items, notes);
        }

        private static (double, bool) Unit(UnitsType u, bool metric) => u switch
        {
            UnitsType.Inches => (.0254, true), UnitsType.Feet or UnitsType.USSurveyFeet => (.3048, true), UnitsType.Millimeters => (.001, true), UnitsType.Centimeters => (.01, true), UnitsType.Meters => (1, true),
            UnitsType.Decimeters => (.1, true), UnitsType.Kilometers => (1000, true), UnitsType.Yards => (.9144, true), UnitsType.Miles => (1609.344, true), UnitsType.Microns => (1e-6, true), _ => (metric ? .001 : .0254, false)
        };

        private List<Item> List(IEnumerable<Entity> ents, int deep)
        {
            var o = new List<Item>();
            foreach (var e in ents)
            {
                if (count >= MaxItems) break;
                try { foreach (var i in One(e, deep)) { if (i.S is null && i.K != "b") i.S = Own(e.Color); i.W ??= Weight(e.LineWeight); i.D ??= Dash(e.LineType); i.Ly ??= e.Layer?.Name; o.Add(i); count++; } }
                catch (Exception x) when (x is not OutOfMemoryException) { Skip("damaged items"); }
            }
            return o;
        }
        private void Skip(string what) => skipped[what] = skipped.GetValueOrDefault(what) + 1;
        private static string? Own(Color c) => c.IsByLayer || c.IsByBlock ? null : Hex(c) ?? "tx";
        private static string? Hex(Color c)
        {
            if (c.IsByLayer || c.IsByBlock) return null; if (!c.IsTrueColor && c.Index is 7 or 0 or 255) return null;
            var rgb = c.IsTrueColor ? [c.R, c.G, c.B] : Color.GetIndexRGB((byte)c.Index).ToArray(); return !c.IsTrueColor && rgb is [> 245, > 245, > 245] ? null : $"#{rgb[0]:X2}{rgb[1]:X2}{rgb[2]:X2}";
        }
        private static double? Weight(LineWeightType w) => (int)w > 0 ? Math.Round(Math.Clamp((int)w / 100.0 / 25.4 * 96, .5, 8), 2) : null;
        private static string? Dash(LineType? t)
        {
            var n = t?.Name.ToUpperInvariant() ?? ""; if (n is "" or "BYLAYER" or "BYBLOCK" or "CONTINUOUS") return null;
            if (n.Contains("CENTER") || n.Contains("DASHDOT") || n.Contains("CHAIN") || n.Contains("PHANTOM") || n.Contains("DIVIDE")) return "dashdot"; if (n.Contains("DOT")) return "dot"; if (n.Contains("LONG")) return "longdash";
            return t!.Segments.Any() ? "dash" : null;
        }

        private double[] Pt(double x, double y, XYZ normal, double bulge = 0) { var flip = normal.Z < 0; if (flip) { x = -x; bulge = -bulge; } return bulge == 0 ? [Math.Round(x - ox, 6), Math.Round(oy - y, 6)] : [Math.Round(x - ox, 6), Math.Round(oy - y, 6), -bulge]; }
        private double[] Pt(XYZ p) => Pt(p.X, p.Y, XYZ.AxisZ);

        private IEnumerable<Item> One(Entity e, int deep)
        {
            switch (e)
            {
                case Line l: if (Math.Abs(l.StartPoint.X - l.EndPoint.X) + Math.Abs(l.StartPoint.Y - l.EndPoint.Y) > 1e-9) yield return new Item { V = [Pt(l.StartPoint), Pt(l.EndPoint)] }; break;
                case Arc a: yield return ArcItem(a.Center, a.Radius, a.StartAngle, a.EndAngle, a.Normal); break;
                case Circle c: yield return new Item { C = 1, V = [Pt(c.Center.X - c.Radius, c.Center.Y, c.Normal, 1), Pt(c.Center.X + c.Radius, c.Center.Y, c.Normal, 1)] }; break;
                case Ellipse el:
                    if (el.IsFullEllipse) { var turn = Math.Atan2(el.MajorAxisEndPoint.Y, el.MajorAxisEndPoint.X); yield return new Item { K = "e", P = Pt(el.Center), V = [[el.MajorAxis / 2, el.MinorAxis / 2]], R = -turn * 180 / Math.PI }; }
                    else yield return Poly(el.PolygonalVertexes(64), false); break;
                case Spline sp:
                    if (sp.TryPolygonalVertexes(Math.Clamp(sp.ControlPoints.Count * 8, 24, 400), out var sv) && sv.Count > 1) yield return Poly(sv, sp.IsClosed); else if ((sp.FitPoints.Count > 1 ? sp.FitPoints : sp.ControlPoints) is { Count: > 1 } fp) yield return Poly(fp, sp.IsClosed); break;
                case LwPolyline lw: if (lw.Vertices.Count > 1) yield return new Item { C = lw.IsClosed ? 1 : 0, V = lw.Vertices.Select(v => Pt(v.Location.X, v.Location.Y, lw.Normal, v.Bulge)).ToList(), W = Math.Abs(lw.ConstantWidth) > 0 ? 3 : null }; break;
                case PolyfaceMesh pf: foreach (var f in Faces(pf)) yield return f; break;
                case Polyline3D p3: { var v = p3.Vertices.Select(x => x.Location).ToList(); if (v.Count > 1) yield return Poly(v, p3.IsClosed); break; }
                case IPolyline ip: { var v = ip.Vertices.ToList(); if (v.Count > 1) yield return new Item { C = ip.IsClosed ? 1 : 0, V = v.Select(x => Pt(x.Location[0], x.Location[1], XYZ.AxisZ, x.Bulge)).ToList() }; break; }
                case AttributeDefinition: break;                                     // only shows inside its block's uses
                case TextEntity t: if (Words(t) is { } w) yield return w; break;
                case MText m: if (Words(m) is { } mw) yield return mw; break;
                case TableEntity te: foreach (var i in Use(te, deep)) yield return i; break;
                case Insert ins: foreach (var i in Use(ins, deep)) yield return i; break;
                case Hatch h: if (Fill(h) is { } hi) yield return hi; break;
                case Solid s: yield return new Item { K = "h", N = "solid", Vv = [[Pt(s.FirstCorner), Pt(s.SecondCorner), Pt(s.FourthCorner), Pt(s.ThirdCorner)]] }; break;
                case Face3D f: yield return Poly([f.FirstCorner, f.SecondCorner, f.ThirdCorner, f.FourthCorner], true); break;
                case Mesh me: foreach (var f in me.Faces) yield return Poly(f.Select(i => me.Vertices[i]).ToList(), true); break;
                case Dimension d: foreach (var i in Measure(d, deep)) yield return i; break;
                case Leader ld: if (ld.Vertices.Count > 1) yield return new Item { K = "d", Dk = "lead", T = " ", V = ld.Vertices.Select(Pt).ToList() }; break;
                case MultiLeader ml: foreach (var i in Note(ml)) yield return i; break;
                case Point p: yield return new Item { K = "d", Dk = "mark", V = [Pt(p.Location)] }; break;
                case XLine or Ray or Viewport or Wipeout: break;
                default: Skip(e is ModelerGeometry ? "solid models" : e is RasterImage ? "pictures" : "special items"); break;
            }
        }
        private Item ArcItem(XYZ c, double r, double a0, double a1, XYZ n)
        {
            var sw = a1 - a0; while (sw <= 1e-12) sw += Math.PI * 2; double[] at(double a, double b) => Pt(c.X + r * Math.Cos(a), c.Y + r * Math.Sin(a), n, b);
            return sw > Math.PI ? new Item { V = [at(a0, Math.Tan(sw / 8)), at(a0 + sw / 2, Math.Tan(sw / 8)), at(a0 + sw, 0)] } : new Item { V = [at(a0, Math.Tan(sw / 4)), at(a0 + sw, 0)] };
        }
        private Item Poly(IEnumerable<XYZ> v, bool shut) => new() { C = shut ? 1 : 0, V = v.Select(Pt).ToList() };
        private IEnumerable<Item> Faces(PolyfaceMesh m)
        {
            var v = m.Vertices.Select(x => x.Location).ToList();
            foreach (var f in m.Faces) { var i = new[] { f.Index1, f.Index2, f.Index3, f.Index4 }.Where(k => k != 0).Select(k => Math.Abs((int)k) - 1).Where(k => k < v.Count).ToList(); if (i.Count > 2) yield return Poly(i.Select(k => v[k]), true); }
        }
        private Item? Words(TextEntity t)
        {
            var s = Clean(t.Value); if (s.Trim().Length == 0 || t is AttributeEntity { Flags: var f } && f.HasFlag(AttributeFlags.Hidden)) return null;
            var usesAlign = t.HorizontalAlignment is not (TextHorizontalAlignment.Left or TextHorizontalAlignment.Fit or TextHorizontalAlignment.Aligned) || t.VerticalAlignment != TextVerticalAlignmentType.Baseline; var p = usesAlign && t.AlignmentPoint != XYZ.Zero ? t.AlignmentPoint : t.InsertPoint;
            return new Item { K = "t", T = s, P = Pt(p.X, p.Y, t.Normal), H = t.Height, R = -t.Rotation * 180 / Math.PI, Al = t.HorizontalAlignment is TextHorizontalAlignment.Center or TextHorizontalAlignment.Middle ? "center" : t.HorizontalAlignment == TextHorizontalAlignment.Right ? "right" : "left", Va = t.HorizontalAlignment == TextHorizontalAlignment.Middle || t.VerticalAlignment == TextVerticalAlignmentType.Middle ? "middle" : t.VerticalAlignment == TextVerticalAlignmentType.Top ? "top" : "base" };
        }
        private Item? Words(MText t)
        {
            var s = string.Join("\n", t.GetPlainTextLines()); if (s.Trim().Length == 0) s = Clean(t.PlainText); if (s.Trim().Length == 0) return null; var a = t.AttachmentPoint.ToString();
            return new Item { K = "t", T = s, P = Pt(t.InsertPoint), H = t.Height, R = -t.Rotation * 180 / Math.PI, Al = a.EndsWith("Center") ? "center" : a.EndsWith("Right") ? "right" : "left", Va = a.StartsWith("Top") ? "top" : a.StartsWith("Middle") ? "middle" : "base", Z = t.RectangleWidth };
        }
        private static string Clean(string? s) => (s ?? "").Replace("%%d", "°", StringComparison.OrdinalIgnoreCase).Replace("%%c", "Ø", StringComparison.OrdinalIgnoreCase).Replace("%%p", "±", StringComparison.OrdinalIgnoreCase).Replace("%%u", "", StringComparison.OrdinalIgnoreCase).Replace("%%o", "", StringComparison.OrdinalIgnoreCase).Replace("%%%", "%");

        private IEnumerable<Item> Use(Insert ins, int deep)
        {
            var b = ins.Block; if (b is null || deep > 8) yield break; var name = b.Name;
            if (!blocks.ContainsKey(name) && blocks.Count < MaxBlocks)
            {
                blocks[name] = []; var (sx, sy) = (ox, oy); (ox, oy) = (0, 0); var before = count; blocks[name] = List(b.Entities.Where(e => !e.IsInvisible), deep + 1); (ox, oy) = (sx, sy);
            }
            var bp = b.BlockEntity?.BasePoint ?? XYZ.Zero; var c = Math.Cos(ins.Rotation); var s = Math.Sin(ins.Rotation);
            if (blocks.TryGetValue(name, out var got) && got.Count > 0)
                for (var i = 0; i < Math.Max(1, (int)ins.RowCount); i++)
                    for (var j = 0; j < Math.Max(1, (int)ins.ColumnCount) && i * j < 4000; j++)
                    {
                        double x = j * ins.ColumnSpacing, y = i * ins.RowSpacing; var kx = ins.XScale * (ins.Normal.Z < 0 ? -1 : 1); var rot = ins.Normal.Z < 0 ? -ins.Rotation : ins.Rotation;
                        yield return new Item { K = "b", N = name, P = [.. Pt(ins.InsertPoint.X + x * c - y * s, ins.InsertPoint.Y + x * s + y * c, ins.Normal), kx, ins.YScale, bp.X, -bp.Y], R = -rot * 180 / Math.PI };
                    }
            foreach (var a in ins.Attributes) if (Words(a) is { } w) { w.S = Own(a.Color); w.Ly = a.Layer?.Name; yield return w; }
        }
        private Item? Fill(Hatch h)
        {
            var rings = new List<List<double[]>>();
            foreach (var p in h.Paths)
            {
                if (p.Flags.HasFlag(BoundaryPathFlags.Textbox)) continue; var ring = new List<double[]>();
                foreach (var e in p.Edges)
                    switch (e)
                    {
                        case Hatch.BoundaryPath.Polyline pl: foreach (var v in pl.Vertices) ring.Add(Pt(v.X, v.Y, h.Normal, v.Z)); break;
                        case Hatch.BoundaryPath.Line l: ring.Add(Pt(l.Start.X, l.Start.Y, h.Normal)); break;
                        case Hatch.BoundaryPath.Arc a: Run(ring, a.PolygonalVertexes(24), h.Normal); break;
                        case Hatch.BoundaryPath.Ellipse el: Run(ring, el.PolygonalVertexes(48), h.Normal); break;
                        case Hatch.BoundaryPath.Spline s: Run(ring, s.PolygonalVertexes(48), h.Normal); break;
                    }
                if (ring.Count > 2 || ring.Count == 2 && ring.Any(r => r.Length > 2)) rings.Add(ring);
            }
            if (rings.Count == 0) return null; var solid = h.IsSolid || h.GradientColor is { Enabled: true };
            return new Item { K = "h", N = solid ? "solid" : h.Pattern?.Name ?? "", Vv = rings, H = Gap(h), Z = h.PatternScale > 0 ? h.PatternScale : 1, R = !solid && h.Pattern?.Lines is [var f, ..] ? f.Angle * 180 / Math.PI : h.PatternAngle * 180 / Math.PI };
        }
        /// <summary>How far apart the lines of a pattern really are.</summary>
        private static double Gap(Hatch h) => h.Pattern?.Lines is [var f, ..] ? Math.Abs(f.Offset.Y * Math.Cos(f.Angle) - f.Offset.X * Math.Sin(f.Angle)) : 0;
        /// <summary>Points of a curve, turned round when it runs the other way than the ring so far.</summary>
        private void Run(List<double[]> ring, List<XYZ> v, XYZ n)
        {
            var p = v.Select(q => Pt(q.X, q.Y, n)).ToList(); if (p.Count == 0) return;
            if (ring.Count > 0) { double d(double[] a, double[] b) => Math.Abs(a[0] - b[0]) + Math.Abs(a[1] - b[1]); if (d(ring[^1], p[^1]) < d(ring[^1], p[0]) && ring.Count > 1) p.Reverse(); } ring.AddRange(p);
        }
        private IEnumerable<Item> Measure(Dimension d, int deep)
        {
            var t = d.Text is null or "" or "<>" ? null : Clean(d.Text.Replace("<>", Math.Round(d.Measurement, 2).ToString(CultureInfo.InvariantCulture))); Item I(string k, params XYZ[] p) => new() { K = "d", Dk = k, T = t, V = p.Select(Pt).ToList(), H = Size(d) };
            switch (d)
            {
                case DimensionLinear l when Math.Abs(Math.Sin(l.Rotation)) < 1e-4: yield return I("h", l.FirstPoint, l.SecondPoint, l.DefinitionPoint); yield break;
                case DimensionLinear l when Math.Abs(Math.Cos(l.Rotation)) < 1e-4: yield return I("v", l.FirstPoint, l.SecondPoint, l.DefinitionPoint); yield break;
                case DimensionLinear l when Math.Abs(Math.Sin(Math.Atan2(l.SecondPoint.Y - l.FirstPoint.Y, l.SecondPoint.X - l.FirstPoint.X) - l.Rotation)) < 1e-3: yield return I("al", l.FirstPoint, l.SecondPoint, l.DefinitionPoint); yield break;
                case DimensionLinear: break;
                case DimensionAligned a: yield return I("al", a.FirstPoint, a.SecondPoint, a.DefinitionPoint); yield break;
                case DimensionRadius r: yield return I("rad", r.DefinitionPoint, r.AngleVertex, r.TextMiddlePoint); yield break;
                case DimensionDiameter r: yield return I("dia", Mid(r.DefinitionPoint, r.AngleVertex), r.AngleVertex, r.TextMiddlePoint); yield break;
                case DimensionAngular3Pt g: yield return I("ang", g.AngleVertex, g.FirstPoint, g.SecondPoint, g.DefinitionPoint); yield break;
            }
            if (d.Block is { } b) foreach (var i in List(b.Entities, deep + 1)) { count--; i.Ly ??= d.Layer?.Name; yield return i; }
        }
        private static double Size(Dimension d) { try { var s = d.GetActiveDimensionStyle(); return s.TextHeight * (s.ScaleFactor > 0 ? s.ScaleFactor : 1); } catch (Exception e) when (e is not OutOfMemoryException) { return 0; } }
        private static XYZ Mid(XYZ a, XYZ b) => new((a.X + b.X) / 2, (a.Y + b.Y) / 2, 0);
        private IEnumerable<Item> Note(MultiLeader m)
        {
            var c = m.ContextData; foreach (var r in c.LeaderRoots) foreach (var l in r.Lines) if (l.Points.Count > 0) yield return new Item { K = "d", Dk = "lead", T = " ", V = [.. l.Points.Select(Pt), Pt(r.ConnectionPoint)] };
            if (c.HasTextContents) { var probe = new MText(c.TextLabel ?? "") { Height = c.TextHeight, InsertPoint = c.TextLocation }; if (Words(probe) is { } w) yield return w; }
        }
    }
}
