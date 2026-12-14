using System.Globalization;
using System.Security;
using System.Text;
using System.Xml.Linq;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Spreadsheet;
using Vaikunth.DtoLibrary;

namespace Vaikunth.HrishikeshaWorkbook.Export;

/// <summary>
/// Adds Excel's own drawing objects to a saved .xlsx: charts (DrawingML charts whose series point at the sheet's cells,
/// with the current values cached), shapes and text boxes (preset geometry with fill, outline and text), and pictures.
/// Each object is anchored to the cell under its top-left corner, using the grid's own column widths and row heights,
/// so it sits over the same cells in Excel as it does on screen. Written as plain XML; our own code.
/// </summary>
public static class XlsxDrawings
{
    private const long Emu = 9525;   // EMU per CSS pixel
    private const string NsXdr = "http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing";
    private const string NsA = "http://schemas.openxmlformats.org/drawingml/2006/main";
    private const string NsR = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    private const string NsC = "http://schemas.openxmlformats.org/drawingml/2006/chart";
    private static readonly CultureInfo Inv = CultureInfo.InvariantCulture;

    public static void Add(MemoryStream xlsx, List<SheetDto> sheets, List<string> names)
    {
        xlsx.Position = 0;
        using (var doc = SpreadsheetDocument.Open(xlsx, true))
        {
            var wbPart = doc.WorkbookPart!;
            var bySheet = wbPart.Workbook.Sheets!.Elements<Sheet>().ToDictionary(s => s.Name!.Value!, s => s.Id!.Value!, StringComparer.Ordinal);
            var bk = new XlsxExtras.SlicerBook();
            for (var si = 0; si < sheets.Count; si++)
            {
                var x = sheets[si].Xport;
                if (x is null || (x.Charts.Count == 0 && x.Shapes.Count == 0 && x.Pics.Count == 0 && x.Slicers.Count == 0)) continue;
                if (!bySheet.TryGetValue(names[si], out var rid)) continue;
                var wsPart = (WorksheetPart)wbPart.GetPartById(rid);
                AddToSheet(doc, wsPart, sheets[si], x, names, bk);
            }
            XlsxExtras.BookSlicers(wbPart, bk);
            doc.Save();
        }
        xlsx.Position = 0;
    }

    private static void AddToSheet(SpreadsheetDocument doc, WorksheetPart wsPart, SheetDto sheet, SheetXportDto x, List<string> names, XlsxExtras.SlicerBook bk)
    {
        var dp = wsPart.DrawingsPart;
        XDocument xd;
        if (dp is null)
        {
            dp = wsPart.AddNewPart<DrawingsPart>();
            xd = new XDocument(new XElement(XName.Get("wsDr", NsXdr), new XAttribute(XNamespace.Xmlns + "xdr", NsXdr), new XAttribute(XNamespace.Xmlns + "a", NsA)));
            var ws = wsPart.Worksheet;
            var drawing = new Drawing { Id = wsPart.GetIdOfPart(dp) };
            var later = ws.ChildElements.FirstOrDefault(e => e is LegacyDrawing or LegacyDrawingHeaderFooter or Picture or OleObjects or Controls or WebPublishItems or TableParts or WorksheetExtensionList);
            if (later is not null) ws.InsertBefore(drawing, later); else ws.Append(drawing);
            ws.Save();
        }
        else
        {
            using var rs = dp.GetStream(FileMode.Open, FileAccess.Read);
            xd = XDocument.Load(rs);
        }
        var root = xd.Root!;
        var nextId = root.Descendants().Where(e => e.Name.LocalName == "cNvPr").Select(e => (int?)e.Attribute("id") ?? 0).DefaultIfEmpty(0).Max() + 1;
        var grid = new Grid(sheet);

        // everything in the order it's stacked on screen (z), so the front-most object is last
        var items = new List<(double z, Func<XElement> make)>();
        foreach (var ch in x.Charts.Where(c => XlsxExtras.ChartExKinds.Contains(c.Type)))
        {
            var c = ch;
            items.Add((c.Z, () => Anchor(grid, c.X, c.Y, c.W, c.H, XlsxExtras.ChartExFrame(dp, c, names, nextId++, () => nextId++))));
        }
        var slicerRids = new List<string>();
        foreach (var sl in x.Slicers)
        {
            var s0 = sl;
            var el = XlsxExtras.Slicer(doc, wsPart, dp, s0, bk, nextId++, () => nextId++, slicerRids);
            if (el is not null) { var a = Anchor(grid, s0.X, s0.Y, s0.W, s0.H, el); items.Add((s0.Z, () => a)); }
            // no table or PivotTable to hang it on: keep the picture
            else x.Pics.Add(new XportPictureDto { X = s0.X, Y = s0.Y, W = s0.W, H = s0.H, Z = s0.Z, Src = s0.Png ?? "", Name = "Slicer " + s0.Field });
        }
        XlsxExtras.SheetSlicers(wsPart, slicerRids);
        foreach (var ch in x.Charts.Where(c => !XlsxExtras.ChartExKinds.Contains(c.Type)))
        {
            var c = ch;
            items.Add((c.Z, () =>
            {
                var cp = dp.AddNewPart<ChartPart>();
                using (var s = cp.GetStream(FileMode.Create, FileAccess.Write)) { var b = Encoding.UTF8.GetBytes(ChartXml(c, names)); s.Write(b, 0, b.Length); }
                var id = nextId++;
                var frame = $"<xdr:graphicFrame macro='' xmlns:xdr='{NsXdr}' xmlns:a='{NsA}' xmlns:r='{NsR}' xmlns:c='{NsC}'><xdr:nvGraphicFramePr><xdr:cNvPr id='{id}' name='{Esc(string.IsNullOrWhiteSpace(c.Title) ? "Chart " + id : c.Title!)}'/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>" +
                    "<xdr:xfrm><a:off x='0' y='0'/><a:ext cx='0' cy='0'/></xdr:xfrm><a:graphic><a:graphicData uri='http://schemas.openxmlformats.org/drawingml/2006/chart'>" +
                    $"<c:chart r:id='{dp.GetIdOfPart(cp)}'/></a:graphicData></a:graphic></xdr:graphicFrame>";
                return Anchor(grid, c.X, c.Y, c.W, c.H, XElement.Parse(frame));
            }));
        }
        foreach (var sp in x.Shapes) { var s = sp; items.Add((s.Z, () => Anchor(grid, s.X, s.Y, s.W, s.H, XElement.Parse(ShapeXml(s, nextId++))))); }
        foreach (var pic in x.Pics)
        {
            var p = pic;
            var comma = p.Src.IndexOf(',');
            if (!p.Src.StartsWith("data:image/png", StringComparison.OrdinalIgnoreCase) || comma < 0) continue;
            byte[] bytes; try { bytes = Convert.FromBase64String(p.Src[(comma + 1)..]); } catch (FormatException) { continue; }
            if (bytes.Length == 0 || bytes.Length > 12 * 1024 * 1024) continue;
            items.Add((p.Z, () =>
            {
                var ip = dp.AddImagePart(ImagePartType.Png);
                using (var ms = new MemoryStream(bytes)) ip.FeedData(ms);
                var id = nextId++;
                var xml = $"<xdr:pic xmlns:xdr='{NsXdr}' xmlns:a='{NsA}' xmlns:r='{NsR}'><xdr:nvPicPr><xdr:cNvPr id='{id}' name='{Esc(p.Name ?? "Picture " + id)}'/><xdr:cNvPicPr><a:picLocks noChangeAspect='1'/></xdr:cNvPicPr></xdr:nvPicPr>" +
                          $"<xdr:blipFill><a:blip r:embed='{dp.GetIdOfPart(ip)}'/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>" +
                          $"<xdr:spPr><a:xfrm><a:off x='0' y='0'/><a:ext cx='{Px(p.W)}' cy='{Px(p.H)}'/></a:xfrm><a:prstGeom prst='rect'><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic>";
                return Anchor(grid, p.X, p.Y, p.W, p.H, XElement.Parse(xml));
            }));
        }
        foreach (var it in items.OrderBy(i => i.z)) root.Add(it.make());

        using (var ws = dp.GetStream(FileMode.Create, FileAccess.Write)) xd.Save(ws);
    }

    // ------------------------------------------------------------------ anchoring to cells
    private sealed class Grid(SheetDto s)
    {
        private readonly HashSet<int> _hr = new(s.HiddenRows ?? new());
        private readonly HashSet<int> _hc = new(s.HiddenCols ?? new());
        private double ColPx(int c) => _hc.Contains(c) ? 0 : (s.ColW != null && s.ColW.TryGetValue(c.ToString(Inv), out var w) && w > 0 ? w : 96);
        private double RowPx(int r) => _hr.Contains(r) ? 0 : (s.RowH != null && s.RowH.TryGetValue(r.ToString(Inv), out var h) && h > 0 ? h : 24);
        /// <summary>Column (0-based) and the offset inside it for a distance from the sheet's left edge.</summary>
        public (int cell, double off) Col(double x) { x = Math.Max(0, x); var c = 0; while (c < 16383) { var w = ColPx(c); if (x < w || w == 0 && false) break; x -= w; c++; } return (c, x); }
        /// <summary>Row (0-based in the file) and the offset inside it.</summary>
        public (int cell, double off) Row(double y) { y = Math.Max(0, y); var r = 1; while (r < 1048576) { var h = RowPx(r); if (y < h) break; y -= h; r++; } return (r - 1, y); }
    }

    private static XElement Anchor(Grid g, double x, double y, double w, double h, XElement obj)
    {
        XNamespace xdr = NsXdr;
        var (c, co) = g.Col(x); var (r, ro) = g.Row(y);
        return new XElement(xdr + "oneCellAnchor",
            new XElement(xdr + "from", new XElement(xdr + "col", c), new XElement(xdr + "colOff", Px(co)), new XElement(xdr + "row", r), new XElement(xdr + "rowOff", Px(ro))),
            new XElement(xdr + "ext", new XAttribute("cx", Px(Math.Max(4, w))), new XAttribute("cy", Px(Math.Max(4, h)))),
            obj,
            new XElement(xdr + "clientData"));
    }

    internal static long Px(double px) => (long)Math.Round(Math.Max(0, px) * Emu);
    internal static string Esc(string s) => SecurityElement.Escape(s) ?? "";
    internal static string N(double d) => d.ToString("R", Inv);

    internal static string Hex(string? css, string fallback = "115C45")
    {
        if (string.IsNullOrWhiteSpace(css)) return fallback;
        var c = css.Trim();
        if (c.StartsWith('#'))
        {
            var h = c[1..];
            if (h.Length == 3) h = string.Concat(h.Select(ch => $"{ch}{ch}"));
            if (h.Length >= 6 && h[..6].All(Uri.IsHexDigit)) return h[..6].ToUpperInvariant();
        }
        var m = System.Text.RegularExpressions.Regex.Match(c, @"rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)");
        if (m.Success) return string.Concat(Enumerable.Range(1, 3).Select(i => Math.Clamp(int.Parse(m.Groups[i].Value, Inv), 0, 255).ToString("X2")));
        return c.ToLowerInvariant() switch { "white" => "FFFFFF", "black" => "000000", "red" => "FF0000", "blue" => "0000FF", "green" => "008000", _ => fallback };
    }

    // ------------------------------------------------------------------ shapes
    private static readonly Dictionary<string, string> Presets = new()
    {
        ["rect"] = "rect", ["textbox"] = "rect", ["round"] = "roundRect", ["ellipse"] = "ellipse", ["triangle"] = "triangle", ["rtri"] = "rtTriangle", ["diamond"] = "diamond",
        ["parallel"] = "parallelogram", ["trapezoid"] = "trapezoid", ["pentagon"] = "pentagon", ["hexagon"] = "hexagon", ["octagon"] = "octagon", ["plus"] = "plus",
        ["heart"] = "heart", ["moon"] = "moon", ["can"] = "can", ["frame"] = "frame", ["arrowR"] = "rightArrow", ["arrowL"] = "leftArrow", ["arrowU"] = "upArrow",
        ["arrowD"] = "downArrow", ["arrowLR"] = "leftRightArrow", ["chevron"] = "chevron", ["pentArrow"] = "homePlate", ["uturn"] = "uturnArrow", ["star4"] = "star4",
        ["star5"] = "star5", ["star6"] = "star6", ["star8"] = "star8", ["burst"] = "irregularSeal1", ["seal"] = "star12", ["ribbon"] = "ribbon2",
        ["speech"] = "wedgeRoundRectCallout", ["thought"] = "cloudCallout", ["callR"] = "wedgeRectCallout", ["note"] = "foldedCorner", ["process"] = "flowChartProcess",
        ["decision"] = "flowChartDecision", ["terminal"] = "flowChartTerminator", ["data"] = "flowChartInputOutput", ["doc"] = "flowChartDocument",
        ["store"] = "flowChartMagneticDisk", ["brace"] = "rightBrace",
        ["line"] = "line", ["arrowLine"] = "straightConnector1", ["dblArrow"] = "straightConnector1", ["elbow"] = "bentConnector3", ["curve"] = "curvedConnector3"
    };

    private static string Fill(string? f, double? alpha)
    {
        var a = alpha is double al && al < 1 ? $"<a:alpha val='{(int)Math.Round(Math.Clamp(al, 0, 1) * 100000)}'/>" : "";
        if (string.IsNullOrWhiteSpace(f) || f == "none") return "<a:noFill/>";
        if (f.StartsWith("grad:"))
        {
            var p = f[5..].Split(':');
            return $"<a:gradFill rotWithShape='1'><a:gsLst><a:gs pos='0'><a:srgbClr val='{Hex(p[0])}'>{a}</a:srgbClr></a:gs><a:gs pos='100000'><a:srgbClr val='{Hex(p.Length > 1 ? p[1] : p[0])}'>{a}</a:srgbClr></a:gs></a:gsLst><a:lin ang='2700000' scaled='0'/></a:gradFill>";
        }
        return $"<a:solidFill><a:srgbClr val='{Hex(f)}'>{a}</a:srgbClr></a:solidFill>";
    }

    private static string ShapeXml(XportShapeDto s, int id)
    {
        var prst = Presets.TryGetValue(s.Shape, out var p) ? p : "rect";
        var isLine = s.Shape is "line" or "arrowLine" or "dblArrow" or "elbow" or "curve";
        var rot = s.Rot != 0 ? $" rot='{(long)Math.Round(((s.Rot % 360) + 360) % 360 * 60000)}'" : "";
        var flip = (s.FlipH ? " flipH='1'" : "") + (s.FlipV ? " flipV='1'" : "");
        var xfrm = $"<a:xfrm{rot}{flip}><a:off x='0' y='0'/><a:ext cx='{Px(s.W)}' cy='{Px(s.H)}'/></a:xfrm><a:prstGeom prst='{prst}'><a:avLst/></a:prstGeom>";
        var lw = s.LineW ?? (isLine ? 3 : 1.5);
        var lineColor = s.Line ?? (isLine ? "#1F2238" : null);
        var dash = s.Dash == "dot" ? "<a:prstDash val='sysDot'/>" : s.Dash != null ? "<a:prstDash val='dash'/>" : "";
        var ends = s.Shape == "arrowLine" ? "<a:tailEnd type='triangle'/>" : s.Shape == "dblArrow" ? "<a:headEnd type='triangle'/><a:tailEnd type='triangle'/>" : "";
        var ln = string.IsNullOrWhiteSpace(lineColor) || lineColor == "none"
            ? "<a:ln><a:noFill/></a:ln>"
            : $"<a:ln w='{(long)Math.Round(lw * 12700 * 0.75)}'><a:solidFill><a:srgbClr val='{Hex(lineColor, "1F2238")}'/></a:solidFill>{dash}{ends}</a:ln>";
        var ns = $"xmlns:xdr='{NsXdr}' xmlns:a='{NsA}'";
        if (isLine)
            return $"<xdr:cxnSp macro='' {ns}><xdr:nvCxnSpPr><xdr:cNvPr id='{id}' name='{Esc(s.Name ?? "Line " + id)}'/><xdr:cNvCxnSpPr/></xdr:nvCxnSpPr><xdr:spPr>{xfrm}<a:noFill/>{ln}</xdr:spPr></xdr:cxnSp>";

        var fill = Fill(s.Fill, s.Alpha);
        var anchor = s.VAlign switch { "top" => "t", "bottom" => "b", _ => "ctr" };
        var algn = s.Align switch { "left" => "l", "right" => "r", "justify" => "just", _ => "ctr" };
        var sz = (int)Math.Round(Math.Clamp(s.Size * 0.75, 1, 400) * 100);
        var font = string.IsNullOrWhiteSpace(s.Font) ? "" : $"<a:latin typeface='{Esc(s.Font.Split(',')[0].Trim().Trim('\'', '"'))}'/>";
        var ink = $"<a:solidFill><a:srgbClr val='{Hex(s.Color, s.Shape == "textbox" ? "1F2238" : "FFFFFF")}'/></a:solidFill>";
        var rpr = $"lang='en-US' sz='{sz}'{(s.Bold ? " b='1'" : "")}{(s.Italic ? " i='1'" : "")}";
        var paras = (s.Text ?? "").Replace("\r", "").Split('\n')
            .Select(t => t.Length == 0
                ? $"<a:p><a:pPr algn='{algn}'/><a:endParaRPr {rpr}/></a:p>"
                : $"<a:p><a:pPr algn='{algn}'/><a:r><a:rPr {rpr}>{ink}{font}</a:rPr><a:t>{Esc(t)}</a:t></a:r></a:p>");
        var tx = $"<xdr:txBody><a:bodyPr vertOverflow='clip' horzOverflow='clip' wrap='square' lIns='91440' tIns='45720' rIns='91440' bIns='45720' rtlCol='0' anchor='{anchor}'/><a:lstStyle/>{string.Concat(paras)}</xdr:txBody>";
        var kind = s.Shape == "textbox" ? "<xdr:cNvSpPr txBox='1'/>" : "<xdr:cNvSpPr/>";
        return $"<xdr:sp macro='' textlink='' {ns}><xdr:nvSpPr><xdr:cNvPr id='{id}' name='{Esc(s.Name ?? (s.Shape == "textbox" ? "Text box " : "Shape ") + id)}'/>{kind}</xdr:nvSpPr><xdr:spPr>{xfrm}{fill}{ln}</xdr:spPr>{tx}</xdr:sp>";
    }

    // ------------------------------------------------------------------ charts
    internal static string Ref(XportRefDto r, List<string> names)
    {
        var sheet = r.Si >= 0 && r.Si < names.Count ? names[r.Si] : names[0];
        var abs = string.Join(":", r.Range.Trim().ToUpperInvariant().Split(':').Select(a => System.Text.RegularExpressions.Regex.Replace(a, @"^([A-Z]+)(\d+)$", "$$$1$$$2")));
        return "'" + sheet.Replace("'", "''") + "'!" + abs;
    }

    private static string StrCache(IList<string> pts) =>
        $"<c:strCache><c:ptCount val='{pts.Count}'/>" + string.Concat(pts.Select((p, i) => $"<c:pt idx='{i}'><c:v>{Esc(p)}</c:v></c:pt>")) + "</c:strCache>";

    private static string NumCache(IList<double?> pts, string fmt = "General") =>
        $"<c:numCache><c:formatCode>{fmt}</c:formatCode><c:ptCount val='{pts.Count}'/>" +
        string.Concat(pts.Select((p, i) => p is double d && double.IsFinite(d) ? $"<c:pt idx='{i}'><c:v>{N(d)}</c:v></c:pt>" : "")) + "</c:numCache>";

    private static string Rich(string text, int sz, bool bold) =>
        $"<c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz='{sz}' b='{(bold ? 1 : 0)}'/></a:pPr><a:r><a:rPr lang='en-US' sz='{sz}' b='{(bold ? 1 : 0)}'/><a:t>{Esc(text)}</a:t></a:r></a:p></c:rich></c:tx>";

    private static string Title(string? t) => string.IsNullOrWhiteSpace(t) ? "" : $"<c:title>{Rich(t, 1400, true)}<c:overlay val='0'/></c:title>";

    private static string DLbls(bool on, bool pie) => !on ? "" :
        $"<c:dLbls><c:showLegendKey val='0'/><c:showVal val='1'/><c:showCatName val='0'/><c:showSerName val='0'/><c:showPercent val='{(pie ? 1 : 0)}'/><c:showBubbleSize val='0'/>{(pie ? "<c:separator> · </c:separator>" : "")}</c:dLbls>";

    public static string ChartXml(XportChartDto ch, List<string> names)
    {
        var t = ch.Type ?? "column";
        var d3 = t.EndsWith("3d", StringComparison.Ordinal); if (d3) t = t[..^2];
        var colors = ch.Colors.Count > 0 ? ch.Colors : ["#115C45", "#E8B04B", "#1F56B8", "#C24A1C", "#5B2A86", "#14A3A0", "#B0306E", "#7A7E99"];
        string Col(int i) => Hex(colors[i % colors.Count]);
        var nCats = Math.Max(ch.CatVals.Count, ch.Series.Count == 0 ? 0 : ch.Series.Max(s => s.Values.Count));
        var catPts = ch.CatVals.Count > 0 ? ch.CatVals : Enumerable.Range(1, nCats).Select(i => i.ToString(Inv)).ToList();

        string Tx(XportSeriesDto s, int i) => s.Name is { } nr
            ? $"<c:tx><c:strRef><c:f>{Esc(Ref(nr, names))}</c:f>{StrCache([s.NameText ?? "Series " + (i + 1)])}</c:strRef></c:tx>"
            : $"<c:tx><c:v>{Esc(s.NameText ?? "Series " + (i + 1))}</c:v></c:tx>";
        string Cat() => ch.Cats is { } c ? $"<c:cat><c:strRef><c:f>{Esc(Ref(c, names))}</c:f>{StrCache(catPts)}</c:strRef></c:cat>" : $"<c:cat><c:strLit><c:ptCount val='{catPts.Count}'/>{string.Concat(catPts.Select((p, i) => $"<c:pt idx='{i}'><c:v>{Esc(p)}</c:v></c:pt>"))}</c:strLit></c:cat>";
        string Val(XportSeriesDto s, string tag = "val") => s.Vals is { } v ? $"<c:{tag}><c:numRef><c:f>{Esc(Ref(v, names))}</c:f>{NumCache(s.Values)}</c:numRef></c:{tag}>" : $"<c:{tag}><c:numLit>{NumCache(s.Values)[12..^13]}</c:numLit></c:{tag}>";
        string Solid(int i) => $"<a:solidFill><a:srgbClr val='{Col(i)}'/></a:solidFill>";
        string LineSp(int i, bool none = false) => none ? "<c:spPr><a:ln w='28575'><a:noFill/></a:ln></c:spPr>" : $"<c:spPr><a:ln w='28575' cap='rnd'>{Solid(i)}<a:round/></a:ln></c:spPr>";
        string Marker(int i, bool on) => on ? $"<c:marker><c:symbol val='circle'/><c:size val='6'/><c:spPr>{Solid(i)}<a:ln w='9525'><a:solidFill><a:srgbClr val='FFFFFF'/></a:solidFill></a:ln></c:spPr></c:marker>" : "<c:marker><c:symbol val='none'/></c:marker>";

        var group = new StringBuilder();
        var axes = "";
        var pie = false;
        var pct = t.EndsWith("Pct", StringComparison.Ordinal);
        var grouping = t.EndsWith("Stack", StringComparison.Ordinal) ? "stacked" : pct ? "percentStacked" : null;

        string BarGroup(IEnumerable<(XportSeriesDto s, int i)> list, string dir, string grp, bool threeD)
        {
            var sb = new StringBuilder();
            sb.Append(threeD ? "<c:bar3DChart>" : "<c:barChart>").Append($"<c:barDir val='{dir}'/><c:grouping val='{grp}'/><c:varyColors val='0'/>");
            foreach (var (s, i) in list) sb.Append($"<c:ser><c:idx val='{i}'/><c:order val='{i}'/>{Tx(s, i)}<c:spPr>{Solid(i)}</c:spPr><c:invertIfNegative val='0'/>{DLbls(ch.Labels, false)}{Cat()}{Val(s)}</c:ser>");
            sb.Append("<c:gapWidth val='80'/>");
            if (!threeD && grp != "clustered") sb.Append("<c:overlap val='100'/>");
            if (threeD) sb.Append("<c:shape val='box'/>");
            sb.Append("<c:axId val='111'/><c:axId val='222'/>").Append(threeD ? "<c:axId val='0'/></c:bar3DChart>" : "</c:barChart>");
            return sb.ToString();
        }
        string LineGroup(IEnumerable<(XportSeriesDto s, int i)> list, string grp, bool markers, bool smooth)
        {
            var sb = new StringBuilder($"<c:lineChart><c:grouping val='{grp}'/><c:varyColors val='0'/>");
            foreach (var (s, i) in list) sb.Append($"<c:ser><c:idx val='{i}'/><c:order val='{i}'/>{Tx(s, i)}{LineSp(i)}{Marker(i, markers)}{DLbls(ch.Labels, false)}{Cat()}{Val(s)}<c:smooth val='{(smooth ? 1 : 0)}'/></c:ser>");
            sb.Append($"<c:marker val='1'/><c:axId val='111'/><c:axId val='222'/></c:lineChart>");
            return sb.ToString();
        }
        var all = ch.Series.Select((s, i) => (s, i)).ToList();

        switch (t)
        {
            case "column": case "colStack": case "colPct": case "bar": case "barStack": case "barPct":
                {
                    var horiz = t.StartsWith("bar", StringComparison.Ordinal);
                    group.Append(BarGroup(all, horiz ? "bar" : "col", grouping ?? "clustered", d3));
                    axes = Axes(horiz, pct, false, d3);
                    break;
                }
            case "line": case "lineSmooth": case "linePlain": case "lineStack": case "linePct":
                group.Append(LineGroup(all, grouping ?? "standard", t is "line" or "lineSmooth", t == "lineSmooth"));
                axes = Axes(false, pct, false, false);
                break;
            case "area": case "areaStack": case "areaPct":
                group.Append($"<c:areaChart><c:grouping val='{grouping ?? "standard"}'/><c:varyColors val='0'/>");
                foreach (var (s, i) in all) group.Append($"<c:ser><c:idx val='{i}'/><c:order val='{i}'/>{Tx(s, i)}<c:spPr><a:solidFill><a:srgbClr val='{Col(i)}'><a:alpha val='{(grouping == null ? 70000 : 100000)}'/></a:srgbClr></a:solidFill></c:spPr>{DLbls(ch.Labels, false)}{Cat()}{Val(s)}</c:ser>");
                group.Append("<c:axId val='111'/><c:axId val='222'/></c:areaChart>");
                axes = Axes(false, pct, false, false);
                break;
            case "pie": case "pieExplode": case "doughnut":
                {
                    pie = true;
                    var s0 = ch.Series.Count > 0 ? ch.Series[0] : new XportSeriesDto();
                    var dn = t == "doughnut";
                    var tag = dn ? "doughnutChart" : d3 ? "pie3DChart" : "pieChart";
                    var explode = ch.Explode || t == "pieExplode";
                    group.Append($"<c:{tag}><c:varyColors val='1'/><c:ser><c:idx val='0'/><c:order val='0'/>{Tx(s0, 0)}");
                    if (explode) group.Append("<c:explosion val='12'/>");
                    for (var k = 0; k < catPts.Count; k++) group.Append($"<c:dPt><c:idx val='{k}'/><c:bubble3D val='0'/><c:spPr>{Solid(k)}<a:ln w='19050'><a:solidFill><a:srgbClr val='FFFFFF'/></a:solidFill></a:ln></c:spPr></c:dPt>");
                    group.Append($"{DLbls(ch.Labels, true)}{Cat()}{Val(s0)}</c:ser>");
                    if (!d3) group.Append("<c:firstSliceAng val='0'/>");
                    if (dn) group.Append("<c:holeSize val='55'/>");
                    group.Append($"</c:{tag}>");
                    break;
                }
            case "scatter": case "scatterLineMk": case "scatterLine": case "scatterSmoothMk": case "scatterSmooth":
                {
                    var join = t != "scatter"; var smooth = t.StartsWith("scatterSmooth", StringComparison.Ordinal); var marks = t is "scatter" or "scatterLineMk" or "scatterSmoothMk";
                    group.Append($"<c:scatterChart><c:scatterStyle val='{(smooth ? "smoothMarker" : "lineMarker")}'/><c:varyColors val='0'/>");
                    var xsPts = ch.XVals ?? Enumerable.Range(1, nCats).Select(i => (double?)i).ToList();
                    foreach (var (s, i) in all)
                    {
                        var xv = ch.Xs is { } xr ? $"<c:xVal><c:numRef><c:f>{Esc(Ref(xr, names))}</c:f>{NumCache(xsPts)}</c:numRef></c:xVal>" : $"<c:xVal><c:numLit>{NumCache(xsPts)[12..^13]}</c:numLit></c:xVal>";
                        group.Append($"<c:ser><c:idx val='{i}'/><c:order val='{i}'/>{Tx(s, i)}{LineSp(i, !join)}{Marker(i, marks)}{DLbls(ch.Labels, false)}{xv}{Val(s, "yVal")}<c:smooth val='{(smooth ? 1 : 0)}'/></c:ser>");
                    }
                    group.Append("<c:axId val='111'/><c:axId val='222'/></c:scatterChart>");
                    axes = ValAx("111", "222", "b", false, ch.XTitle, false) + ValAx("222", "111", "l", ch.Gridlines, ch.YTitle, false);
                    break;
                }
            case "radar":
                group.Append("<c:radarChart><c:radarStyle val='marker'/><c:varyColors val='0'/>");
                foreach (var (s, i) in all) group.Append($"<c:ser><c:idx val='{i}'/><c:order val='{i}'/>{Tx(s, i)}{LineSp(i)}{Marker(i, true)}{DLbls(ch.Labels, false)}{Cat()}{Val(s)}</c:ser>");
                group.Append("<c:axId val='111'/><c:axId val='222'/></c:radarChart>");
                axes = Axes(false, false, true, false);
                break;
            case "combo":
                group.Append(BarGroup(all.Take(Math.Max(1, all.Count - 1)), "col", "clustered", false));
                if (all.Count > 1) group.Append(LineGroup(all.Skip(all.Count - 1), "standard", true, false));
                axes = Axes(false, false, false, false);
                break;
            default:
                group.Append(BarGroup(all, "col", "clustered", false));
                axes = Axes(false, false, false, false);
                break;
        }

        string Axes(bool horiz, bool percent, bool radar, bool threeD = false)
        {
            var cat = $"<c:catAx><c:axId val='111'/><c:scaling><c:orientation val='{(horiz ? "maxMin" : "minMax")}'/></c:scaling><c:delete val='0'/><c:axPos val='{(horiz ? "l" : "b")}'/>" +
                      (radar ? "<c:majorGridlines/>" : "") + AxTitle(ch.XTitle) +
                      "<c:numFmt formatCode='General' sourceLinked='1'/><c:majorTickMark val='none'/><c:minorTickMark val='none'/><c:tickLblPos val='nextTo'/>" +
                      "<c:spPr><a:ln w='9525'><a:solidFill><a:srgbClr val='BFBFBF'/></a:solidFill></a:ln></c:spPr>" +
                      "<c:crossAx val='222'/><c:crosses val='autoZero'/><c:auto val='1'/><c:lblAlgn val='ctr'/><c:lblOffset val='100'/><c:noMultiLvlLbl val='0'/></c:catAx>";
            return cat + ValAx("222", "111", horiz ? "b" : "l", ch.Gridlines, ch.YTitle, percent, horiz);
        }
        string ValAx(string id, string cross, string pos, bool grid, string? title, bool percent, bool flipCross = false) =>
            $"<c:valAx><c:axId val='{id}'/><c:scaling><c:orientation val='minMax'/></c:scaling><c:delete val='0'/><c:axPos val='{pos}'/>" +
            (grid ? "<c:majorGridlines><c:spPr><a:ln w='9525'><a:solidFill><a:srgbClr val='E3E3E3'/></a:solidFill></a:ln></c:spPr></c:majorGridlines>" : "") + AxTitle(title) +
            $"<c:numFmt formatCode='{(percent ? "0%" : "General")}' sourceLinked='{(percent ? 0 : 1)}'/><c:majorTickMark val='none'/><c:minorTickMark val='none'/><c:tickLblPos val='nextTo'/>" +
            "<c:spPr><a:ln><a:noFill/></a:ln></c:spPr>" +
            $"<c:crossAx val='{cross}'/><c:crosses val='{(flipCross ? "max" : "autoZero")}'/><c:crossBetween val='between'/></c:valAx>";
        string AxTitle(string? text) => string.IsNullOrWhiteSpace(text) ? "" : $"<c:title>{Rich(text, 1000, false)}<c:overlay val='0'/></c:title>";

        var legendPos = ch.Legend switch { "top" => "t", "right" => "r", "left" => "l", "none" => null, _ => "b" };
        var legend = legendPos is null ? "" : $"<c:legend><c:legendPos val='{legendPos}'/><c:overlay val='0'/></c:legend>";
        var view3d = d3 ? (pie ? "<c:view3D><c:rotX val='30'/><c:rotY val='0'/><c:rAngAx val='0'/></c:view3D>" : "<c:view3D><c:rotX val='15'/><c:rotY val='20'/><c:rAngAx val='1'/></c:view3D>") : "";
        var hasTitle = !string.IsNullOrWhiteSpace(ch.Title);
        return "<?xml version='1.0' encoding='UTF-8' standalone='yes'?>" +
               $"<c:chartSpace xmlns:c='{NsC}' xmlns:a='{NsA}' xmlns:r='{NsR}'><c:date1904 val='0'/><c:roundedCorners val='0'/>" +
               $"<c:chart>{Title(ch.Title)}<c:autoTitleDeleted val='{(hasTitle ? 0 : 1)}'/>{view3d}<c:plotArea><c:layout/>{group}{axes}</c:plotArea>{legend}<c:plotVisOnly val='1'/><c:dispBlanksAs val='gap'/></c:chart>" +
               "<c:spPr><a:solidFill><a:srgbClr val='FFFFFF'/></a:solidFill><a:ln w='9525'><a:solidFill><a:srgbClr val='D9D9D9'/></a:solidFill></a:ln></c:spPr>" +
               "<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz='1000'><a:solidFill><a:srgbClr val='404040'/></a:solidFill><a:latin typeface='Calibri'/></a:defRPr></a:pPr><a:endParaRPr lang='en-US'/></a:p></c:txPr>" +
               "</c:chartSpace>";
    }
}
