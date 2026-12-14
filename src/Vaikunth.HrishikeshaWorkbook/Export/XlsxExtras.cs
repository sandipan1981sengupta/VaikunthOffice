using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Spreadsheet;
using Vaikunth.DtoLibrary;
using X14 = DocumentFormat.OpenXml.Office2010.Excel;

namespace Vaikunth.HrishikeshaWorkbook.Export;

/// <summary>
/// The newer Excel objects: Excel 2016 charts (waterfall, funnel, histogram, tree map) as chartex parts, and real slicers
/// over tables (Excel 2013+) and PivotTables (Excel 2010+). Each is wrapped so that older programs show our picture instead.
/// Our own code, written from the published file format.
/// </summary>
internal static class XlsxExtras
{
    private const string NsCx = "http://schemas.microsoft.com/office/drawing/2014/chartex";
    private const string NsX14 = "http://schemas.microsoft.com/office/spreadsheetml/2009/9/main";
    private const string NsX15 = "http://schemas.microsoft.com/office/spreadsheetml/2010/11/main";
    private const string NsMain = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    private const string NsMc = "http://schemas.openxmlformats.org/markup-compatibility/2006";
    private const string NsXdr = "http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing";
    private const string NsA = "http://schemas.openxmlformats.org/drawingml/2006/main";
    private const string NsR = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    private static readonly CultureInfo Inv = CultureInfo.InvariantCulture;

    public static readonly HashSet<string> ChartExKinds = new(StringComparer.Ordinal) { "waterfall", "funnel", "histogram", "treemap" };

    // ================================================================== Excel 2016 charts
    public static string ChartExXml(XportChartDto ch, List<string> names)
    {
        var t = ch.Type;
        var s = ch.Series.FirstOrDefault() ?? new XportSeriesDto();
        var colors = ch.Colors.Count > 0 ? ch.Colors : ["#115C45", "#E8B04B", "#1F56B8", "#C24A1C"];
        var sb = new StringBuilder();
        sb.Append($"<cx:chartSpace xmlns:a='{NsA}' xmlns:r='{NsR}' xmlns:cx='{NsCx}'><cx:chartData><cx:data id='0'>");
        string Nums(IList<double?> v) => string.Concat(v.Select((p, i) => p is double d && double.IsFinite(d) ? $"<cx:pt idx='{i}'>{XlsxDrawings.N(d)}</cx:pt>" : ""));
        if (t != "histogram")
        {
            var cats = ch.CatVals;
            sb.Append("<cx:strDim type='cat'>");
            if (ch.Cats is { } c) sb.Append($"<cx:f>{XlsxDrawings.Esc(XlsxDrawings.Ref(c, names))}</cx:f>");
            sb.Append($"<cx:lvl ptCount='{cats.Count}'>{string.Concat(cats.Select((p, i) => $"<cx:pt idx='{i}'>{XlsxDrawings.Esc(p)}</cx:pt>"))}</cx:lvl></cx:strDim>");
        }
        sb.Append($"<cx:numDim type='{(t == "treemap" ? "size" : "val")}'>");
        if (s.Vals is { } v) sb.Append($"<cx:f>{XlsxDrawings.Esc(XlsxDrawings.Ref(v, names))}</cx:f>");
        sb.Append($"<cx:lvl ptCount='{s.Values.Count}' formatCode='General'>{Nums(s.Values)}</cx:lvl></cx:numDim>");
        sb.Append("</cx:data></cx:chartData><cx:chart>");
        if (!string.IsNullOrWhiteSpace(ch.Title))
            sb.Append($"<cx:title pos='t' align='ctr' overlay='0'><cx:tx><cx:txData><cx:v>{XlsxDrawings.Esc(ch.Title!)}</cx:v></cx:txData></cx:tx></cx:title>");
        sb.Append("<cx:plotArea><cx:plotAreaRegion>");
        var layout = t switch { "waterfall" => "waterfall", "funnel" => "funnel", "treemap" => "treemap", _ => "clusteredColumn" };
        sb.Append($"<cx:series layoutId='{layout}' uniqueId='{{{Guid.NewGuid().ToString().ToUpperInvariant()}}}'>");
        var name = s.NameText ?? "Series 1";
        sb.Append(s.Name is { } nr ? $"<cx:tx><cx:txData><cx:f>{XlsxDrawings.Esc(XlsxDrawings.Ref(nr, names))}</cx:f><cx:v>{XlsxDrawings.Esc(name)}</cx:v></cx:txData></cx:tx>"
                                   : $"<cx:tx><cx:txData><cx:v>{XlsxDrawings.Esc(name)}</cx:v></cx:txData></cx:tx>");
        if (t is "funnel" or "histogram") sb.Append($"<cx:spPr><a:solidFill><a:srgbClr val='{XlsxDrawings.Hex(colors[0])}'/></a:solidFill></cx:spPr>");
        if (t is "treemap")
            for (var i = 0; i < ch.CatVals.Count; i++) sb.Append($"<cx:dataPt idx='{i}'><cx:spPr><a:solidFill><a:srgbClr val='{XlsxDrawings.Hex(colors[i % colors.Count])}'/></a:solidFill></cx:spPr></cx:dataPt>");
        if (t == "waterfall")
            for (var i = 0; i < s.Values.Count; i++) sb.Append($"<cx:dataPt idx='{i}'><cx:spPr><a:solidFill><a:srgbClr val='{((s.Values[i] ?? 0) < 0 ? "C24A1C" : "2E9E5B")}'/></a:solidFill></cx:spPr></cx:dataPt>");
        if (ch.Labels || t is "treemap" or "funnel" or "waterfall")
            sb.Append(t == "treemap"
                ? "<cx:dataLabels pos='inEnd'><cx:visibility seriesName='0' categoryName='1' value='" + (ch.Labels ? "1" : "0") + "'/></cx:dataLabels>"
                : $"<cx:dataLabels pos='{(t == "funnel" ? "ctr" : "outEnd")}'><cx:visibility seriesName='0' categoryName='0' value='1'/></cx:dataLabels>");
        sb.Append("<cx:dataId val='0'/>");
        if (t == "treemap") sb.Append("<cx:layoutPr><cx:parentLabelLayout val='overlapping'/></cx:layoutPr>");
        if (t == "histogram") sb.Append(ch.Bins is int b && b > 0 ? $"<cx:layoutPr><cx:binning intervalClosed='r'><cx:binCount val='{b}'/></cx:binning></cx:layoutPr>" : "<cx:layoutPr><cx:binning intervalClosed='r'/></cx:layoutPr>");
        if (t == "waterfall") sb.Append("<cx:layoutPr><cx:subtotals/></cx:layoutPr>");
        sb.Append("</cx:series></cx:plotAreaRegion>");
        if (t is "waterfall" or "histogram")
            sb.Append($"<cx:axis id='0'><cx:catScaling gapWidth='{(t == "histogram" ? "0" : "0.5")}'/><cx:tickLabels/></cx:axis><cx:axis id='1'><cx:valScaling/>{(ch.Gridlines ? "<cx:majorGridlines/>" : "")}<cx:tickLabels/></cx:axis>");
        if (t == "funnel") sb.Append("<cx:axis id='0'><cx:catScaling gapWidth='0.06'/><cx:tickLabels/></cx:axis>");
        sb.Append("</cx:plotArea>");
        if (ch.Legend != "none" && t is "treemap")
            sb.Append($"<cx:legend pos='{(ch.Legend switch { "top" => "t", "left" => "l", "right" => "r", _ => "b" })}' align='ctr' overlay='0'/>");
        sb.Append("</cx:chart></cx:chartSpace>");
        return sb.ToString();
    }

    /// <summary>The drawing object for a chartex chart: the real chart for Excel 2016+, our picture for the rest.</summary>
    public static XElement ChartExFrame(DrawingsPart dp, XportChartDto ch, List<string> names, int id, Func<int> nextId)
    {
        var cp = dp.AddNewPart<ExtendedChartPart>();
        using (var st = cp.GetStream(FileMode.Create, FileAccess.Write)) { var b = Encoding.UTF8.GetBytes(ChartExXml(ch, names)); st.Write(b, 0, b.Length); }
        var title = string.IsNullOrWhiteSpace(ch.Title) ? "Chart " + id : ch.Title!;
        var req = ch.Type == "funnel" ? ("cx2", "http://schemas.microsoft.com/office/drawing/2015/10/21/chartex") : ("cx1", "http://schemas.microsoft.com/office/drawing/2015/9/8/chartex");
        var choice = $"<mc:Choice xmlns:{req.Item1}='{req.Item2}' Requires='{req.Item1}'><xdr:graphicFrame macro=''><xdr:nvGraphicFramePr><xdr:cNvPr id='{id}' name='{XlsxDrawings.Esc(title)}'/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>" +
                     "<xdr:xfrm><a:off x='0' y='0'/><a:ext cx='0' cy='0'/></xdr:xfrm><a:graphic><a:graphicData uri='http://schemas.microsoft.com/office/drawing/2014/chartex'>" +
                     $"<cx:chart xmlns:cx='{NsCx}' r:id='{dp.GetIdOfPart(cp)}'/></a:graphicData></a:graphic></xdr:graphicFrame></mc:Choice>";
        return Wrap(choice, Fallback(dp, ch.Png, ch.W, ch.H, nextId(), title, "This chart needs Excel 2016 or later."));
    }

    private static XElement Wrap(string choice, string fallback) =>
        XElement.Parse($"<mc:AlternateContent xmlns:mc='{NsMc}' xmlns:xdr='{NsXdr}' xmlns:a='{NsA}' xmlns:r='{NsR}'>{choice}<mc:Fallback>{fallback}</mc:Fallback></mc:AlternateContent>");

    private static string Fallback(DrawingsPart dp, string? png, double w, double h, int id, string name, string note)
    {
        var comma = png?.IndexOf(',') ?? -1;
        if (png != null && png.StartsWith("data:image/png", StringComparison.OrdinalIgnoreCase) && comma > 0)
        {
            try
            {
                var bytes = Convert.FromBase64String(png[(comma + 1)..]);
                if (bytes.Length > 0 && bytes.Length < 12 * 1024 * 1024)
                {
                    var ip = dp.AddImagePart(ImagePartType.Png);
                    using (var ms = new MemoryStream(bytes)) ip.FeedData(ms);
                    return $"<xdr:pic><xdr:nvPicPr><xdr:cNvPr id='{id}' name='{XlsxDrawings.Esc(name)}'/><xdr:cNvPicPr><a:picLocks noChangeAspect='1'/></xdr:cNvPicPr></xdr:nvPicPr>" +
                           $"<xdr:blipFill><a:blip r:embed='{dp.GetIdOfPart(ip)}'/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>" +
                           $"<xdr:spPr><a:xfrm><a:off x='0' y='0'/><a:ext cx='{XlsxDrawings.Px(w)}' cy='{XlsxDrawings.Px(h)}'/></a:xfrm><a:prstGeom prst='rect'><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic>";
                }
            }
            catch (FormatException) { }
        }
        return $"<xdr:sp macro='' textlink=''><xdr:nvSpPr><xdr:cNvPr id='{id}' name='{XlsxDrawings.Esc(name)}'/><xdr:cNvSpPr txBox='1'/></xdr:nvSpPr>" +
               $"<xdr:spPr><a:xfrm><a:off x='0' y='0'/><a:ext cx='{XlsxDrawings.Px(w)}' cy='{XlsxDrawings.Px(h)}'/></a:xfrm><a:prstGeom prst='rect'><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val='F3F4F7'/></a:solidFill><a:ln><a:solidFill><a:srgbClr val='C9CCD6'/></a:solidFill></a:ln></xdr:spPr>" +
               $"<xdr:txBody><a:bodyPr anchor='ctr'/><a:lstStyle/><a:p><a:pPr algn='ctr'/><a:r><a:rPr lang='en-US' sz='1000'/><a:t>{XlsxDrawings.Esc(note)}</a:t></a:r></a:p></xdr:txBody></xdr:sp>";
    }

    // ================================================================== slicers
    /// <summary>Workbook-wide bookkeeping for slicers while one file is written.</summary>
    public sealed class SlicerBook
    {
        public readonly HashSet<string> CacheNames = new(StringComparer.OrdinalIgnoreCase);
        public readonly HashSet<string> SlicerNames = new(StringComparer.OrdinalIgnoreCase);
        public readonly List<string> PivotCacheRids = new();
        public readonly List<string> TableCacheRids = new();
        public int NextPivotCacheId = 1;
        public readonly Dictionary<string, uint> PivotCacheIds = new();
    }

    private static string Safe(string s) { var n = Regex.Replace(s, @"[^A-Za-z0-9_]", "_"); return n.Length == 0 || !char.IsLetter(n[0]) ? "S" + n : n; }

    /// <summary>
    /// Makes the slicer cache and the slicer for one slicer and returns its drawing object, or null when its table
    /// or PivotTable isn't in the file (the caller then keeps the picture).
    /// </summary>
    public static XElement? Slicer(SpreadsheetDocument doc, WorksheetPart host, DrawingsPart dp, XportSlicerDto sl, SlicerBook bk, int id, Func<int> nextId, List<string> slicerRids)
    {
        var wbPart = doc.WorkbookPart!;
        string cacheXml; bool isTable;
        if (!string.IsNullOrEmpty(sl.Pivot))
        {
            isTable = false;
            PivotTablePart? pt = null; WorksheetPart? ptWs = null;
            foreach (var wsp in wbPart.WorksheetParts)
                foreach (var p in wsp.PivotTableParts)
                    if (string.Equals(p.PivotTableDefinition?.Name?.Value, sl.Pivot, StringComparison.OrdinalIgnoreCase)) { pt = p; ptWs = wsp; }
            var cachePart = pt?.PivotTableCacheDefinitionPart;
            var def = cachePart?.PivotCacheDefinition;
            if (pt is null || ptWs is null || def is null) return null;
            var fields = def.CacheFields?.Elements<CacheField>().ToList() ?? new();
            var fi = fields.FindIndex(f => string.Equals(f.Name?.Value, sl.Field, StringComparison.OrdinalIgnoreCase));
            if (fi < 0) return null;
            var count = fields[fi].SharedItems?.ChildElements.Count ?? 0;
            if (count == 0) return null;
            // the cache gets an id the slicer can point at
            var key = wbPart.GetIdOfPart(cachePart!);
            if (!bk.PivotCacheIds.TryGetValue(key, out var pcId))
            {
                pcId = (uint)bk.NextPivotCacheId++;
                bk.PivotCacheIds[key] = pcId;
                var ext = def.GetFirstChild<PivotCacheDefinitionExtensionList>() ?? def.AppendChild(new PivotCacheDefinitionExtensionList());
                var e = new PivotCacheDefinitionExtension { Uri = "{725AE2AE-9491-48be-B2B4-4EB974FC3084}" };
                e.AddNamespaceDeclaration("x14", NsX14);
                e.Append(new X14.PivotCacheDefinition { PivotCacheId = pcId });
                ext.Append(e);
                def.Save();
            }
            var sheetId = wbPart.Workbook.Sheets!.Elements<Sheet>().First(s => s.Id == wbPart.GetIdOfPart(ptWs)).SheetId!.Value;
            var cname = CacheName(sl.Field, bk);
            var sel = sl.Sel is { Count: > 0 } ? new HashSet<string>(sl.Sel, StringComparer.Ordinal) : null;
            var items = fields[fi].SharedItems!.ChildElements.Select((it, i) =>
            {
                var txt = it.GetAttributes().FirstOrDefault(a => a.LocalName == "v").Value ?? "";
                var on = sel is null || sel.Contains(txt);
                return $"<i x='{i}'{(on ? " s='1'" : "")}/>";
            });
            cacheXml = $"<slicerCacheDefinition xmlns='{NsX14}' xmlns:mc='{NsMc}' mc:Ignorable='x' xmlns:x='{NsMain}' name='{cname}' sourceName='{XlsxDrawings.Esc(sl.Field)}'>" +
                       $"<pivotTables><pivotTable tabId='{sheetId}' name='{XlsxDrawings.Esc(pt.PivotTableDefinition!.Name!.Value!)}'/></pivotTables>" +
                       $"<data><tabular pivotCacheId='{pcId}'><items count='{count}'>{string.Concat(items)}</items></tabular></data></slicerCacheDefinition>";
            sl.Caption ??= sl.Field;
            return Finish(cacheXml, cname);
        }
        else
        {
            isTable = true;
            TableDefinitionPart? tp = null; int col = -1;
            var want = Regex.Replace(sl.Table ?? "", @"[^A-Za-z0-9_]", "");
            foreach (var wsp in wbPart.WorksheetParts.OrderBy(w => w == host ? 0 : 1))
                foreach (var p in wsp.TableDefinitionParts)
                {
                    var cols = p.Table?.TableColumns?.Elements<TableColumn>().ToList() ?? new();
                    var ci = cols.FindIndex(c => string.Equals(c.Name?.Value, sl.Field, StringComparison.OrdinalIgnoreCase));
                    if (ci < 0) continue;
                    var exact = string.Equals(p.Table!.Name?.Value, want, StringComparison.OrdinalIgnoreCase);
                    if (tp is null || exact) { tp = p; col = ci + 1; }
                    if (exact) break;
                }
            if (tp is null) return null;
            var cname = CacheName(sl.Field, bk);
            cacheXml = $"<slicerCacheDefinition xmlns='{NsX14}' xmlns:mc='{NsMc}' mc:Ignorable='x' xmlns:x='{NsMain}' name='{cname}' sourceName='{XlsxDrawings.Esc(sl.Field)}'>" +
                       $"<extLst><x:ext uri='{{2F2917AC-EB37-4324-AD4E-5DD8C200BD13}}' xmlns:x15='{NsX15}'><x15:tableSlicerCache tableId='{tp.Table!.Id!.Value}' column='{col}'/></x:ext></extLst></slicerCacheDefinition>";
            return Finish(cacheXml, cname);
        }

        XElement Finish(string xml, string cname)
        {
            var sc = wbPart.AddNewPart<SlicerCachePart>();
            using (var st = sc.GetStream(FileMode.Create, FileAccess.Write)) { var b = Encoding.UTF8.GetBytes(xml); st.Write(b, 0, b.Length); }
            (isTable ? bk.TableCacheRids : bk.PivotCacheRids).Add(wbPart.GetIdOfPart(sc));
            var sname = sl.Caption ?? sl.Field; var n0 = sname;
            for (var i = 1; !bk.SlicerNames.Add(sname); i++) sname = n0 + " " + i;
            var style = StyleFor(sl.Color);
            slicerRids.Add($"<slicer name='{XlsxDrawings.Esc(sname)}' cache='{cname}' caption='{XlsxDrawings.Esc(sl.Caption ?? sl.Field)}' style='{style}' rowHeight='241300'/>|{(isTable ? "t" : "p")}");
            var req = isTable ? "xmlns:sle15='http://schemas.microsoft.com/office/drawing/2012/slicer' Requires='sle15'" : "xmlns:a14='http://schemas.microsoft.com/office/drawing/2010/main' Requires='a14'";
            var choice = $"<mc:Choice {req}><xdr:graphicFrame macro=''><xdr:nvGraphicFramePr><xdr:cNvPr id='{id}' name='{XlsxDrawings.Esc(sname)}'/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>" +
                         "<xdr:xfrm><a:off x='0' y='0'/><a:ext cx='0' cy='0'/></xdr:xfrm><a:graphic><a:graphicData uri='http://schemas.microsoft.com/office/drawing/2010/slicer'>" +
                         $"<sle:slicer xmlns:sle='http://schemas.microsoft.com/office/drawing/2010/slicer' name='{XlsxDrawings.Esc(sname)}'/></a:graphicData></a:graphic></xdr:graphicFrame></mc:Choice>";
            return Wrap(choice, Fallback(dp, sl.Png, sl.W, sl.H, nextId(), sname, (isTable ? "Table slicer: " : "Slicer: ") + (sl.Caption ?? sl.Field) + ". Needs Excel 2010 or later."));
        }
    }

    private static string CacheName(string field, SlicerBook bk)
    {
        var n = "Slicer_" + Safe(field); var b = n;
        for (var i = 1; !bk.CacheNames.Add(n); i++) n = b + i;
        return n;
    }

    private static string StyleFor(string? css)
    {
        var h = XlsxDrawings.Hex(css, "1F56B8");
        int r = Convert.ToInt32(h[..2], 16), g = Convert.ToInt32(h[2..4], 16), b = Convert.ToInt32(h[4..], 16);
        // nearest of Excel's built-in light slicer looks (1 blue, 2 orange, 3 grey, 4 gold, 5 blue-grey, 6 green)
        if (g > r && g > b) return "SlicerStyleLight6";
        if (r > g && r > b) return r - g < 60 ? "SlicerStyleLight4" : "SlicerStyleLight2";
        if (Math.Abs(r - g) < 20 && Math.Abs(g - b) < 20) return "SlicerStyleLight3";
        return "SlicerStyleLight1";
    }

    /// <summary>The sheet's slicers part and its list in the sheet, once all its slicers are made.</summary>
    public static void SheetSlicers(WorksheetPart ws, List<string> slicerRids)
    {
        if (slicerRids.Count == 0) return;
        var ext = ws.Worksheet.GetFirstChild<WorksheetExtensionList>() ?? ws.Worksheet.AppendChild(new WorksheetExtensionList());
        foreach (var kind in new[] { "p", "t" })
        {
            var list = slicerRids.Where(s => s.EndsWith("|" + kind)).Select(s => s[..^2]).ToList();
            if (list.Count == 0) continue;
            var part = ws.AddNewPart<SlicersPart>();
            var xml = $"<slicers xmlns='{NsX14}' xmlns:mc='{NsMc}' mc:Ignorable='x' xmlns:x='{NsMain}'>{string.Concat(list)}</slicers>";
            using (var st = part.GetStream(FileMode.Create, FileAccess.Write)) { var b = Encoding.UTF8.GetBytes(xml); st.Write(b, 0, b.Length); }
            var e = new WorksheetExtension { Uri = kind == "p" ? "{A8765BA9-456A-4dab-B4F3-ACF838C121DE}" : "{3A4CF648-6AED-40f4-86FF-DC5316D8AED3}" };
            e.AddNamespaceDeclaration("x14", NsX14);
            if (kind == "t") e.AddNamespaceDeclaration("x15", NsX15);
            e.Append(new X14.SlicerList(new X14.SlicerRef { Id = ws.GetIdOfPart(part) }));
            ext.Append(e);
        }
        ws.Worksheet.Save();
    }

    /// <summary>The workbook's list of slicer caches and their names, once every sheet is done.</summary>
    public static void BookSlicers(WorkbookPart wbPart, SlicerBook bk)
    {
        if (bk.CacheNames.Count == 0) return;
        var wb = wbPart.Workbook;
        var dn = wb.DefinedNames ?? wb.InsertAfter(new DefinedNames(), (OpenXmlElement?)wb.GetFirstChild<ExternalReferences>() ?? wb.Sheets!);
        foreach (var n in bk.CacheNames) dn.Append(new DefinedName { Name = n, Text = "#N/A" });
        var ext = wb.GetFirstChild<WorkbookExtensionList>() ?? wb.AppendChild(new WorkbookExtensionList());
        if (bk.PivotCacheRids.Count > 0)
        {
            var e = new WorkbookExtension { Uri = "{BBE1A952-AA13-448e-AADC-164F8A28A991}" };
            e.AddNamespaceDeclaration("x14", NsX14);
            e.Append(new X14.SlicerCaches(bk.PivotCacheRids.Select(r => new X14.SlicerCache { Id = r })));
            ext.Append(e);
        }
        if (bk.TableCacheRids.Count > 0)
        {
            var e = new WorkbookExtension { Uri = "{46BE6895-7355-4a93-B00E-2C351335B9C9}" };
            e.AddNamespaceDeclaration("x15", NsX15);
            e.AddNamespaceDeclaration("x14", NsX14);
            e.Append(new DocumentFormat.OpenXml.Office2013.Excel.SlicerCaches(bk.TableCacheRids.Select(r => new X14.SlicerCache { Id = r })));
            ext.Append(e);
        }
        wb.Save();
    }
}
