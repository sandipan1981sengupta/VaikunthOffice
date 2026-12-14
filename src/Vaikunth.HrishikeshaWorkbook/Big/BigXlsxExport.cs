using System.Globalization;
using System.Text.Json;
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Spreadsheet;

namespace Vaikunth.HrishikeshaWorkbook.Big;

/// <summary>Writes a large workbook to an .xlsx file a band of rows at a time (it never holds the whole workbook in memory).
/// Formulas are written with their last answers, and Excel is asked to work them all out again when it opens the file.</summary>
public static class BigXlsxExport
{
    private sealed record Look(bool Bold, bool Italic, bool Underline, bool Strike, string? Font, double? Size, string? Color,
        string? Fill, string? Align, string? VAlign, bool Wrap, int Indent, int Rot, string? Format, int? Decimals, string? Code, string? Border);

    public static void Write(BigBook book, JsonElement stub, string path, CancellationToken ct)
    {
        var looks = new Dictionary<Look, uint> { [new Look(false, false, false, false, null, null, null, null, null, null, false, 0, 0, null, null, null, null)] = 0 };
        using var doc = SpreadsheetDocument.Create(path, SpreadsheetDocumentType.Workbook);
        var wbPart = doc.AddWorkbookPart();
        var sheetsEl = new Sheets();
        uint sid = 1;
        var used = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var s in stub.GetProperty("sheets").EnumerateArray())
        {
            ct.ThrowIfCancellationRequested();
            var name = s.TryGetProperty("name", out var n) ? n.GetString() ?? "Sheet" : "Sheet";
            name = new string(name.Select(ch => "[]:*?/\\".Contains(ch) ? ' ' : ch).ToArray()); if (name.Length > 31) name = name[..31];
            while (!used.Add(name)) name = (name.Length > 28 ? name[..28] : name) + " " + sid;
            var bigId = s.TryGetProperty("bigId", out var b) ? b.GetString() : null;
            var part = wbPart.AddNewPart<WorksheetPart>();
            using (var w = OpenXmlWriter.Create(part))
            {
                w.WriteStartElement(new Worksheet());
                int fr = s.TryGetProperty("freezeRows", out var f1) && f1.TryGetInt32(out var x1) ? x1 : 0, fc = s.TryGetProperty("freezeCols", out var f2) && f2.TryGetInt32(out var x2) ? x2 : 0;
                if (fr > 0 || fc > 0)
                {
                    w.WriteStartElement(new SheetViews()); w.WriteStartElement(new SheetView { WorkbookViewId = 0 });
                    w.WriteElement(new Pane { State = PaneStateValues.Frozen, HorizontalSplit = fc > 0 ? fc : null, VerticalSplit = fr > 0 ? fr : null, TopLeftCell = Addr.Name(fc, fr + 1), ActivePane = fr > 0 && fc > 0 ? PaneValues.BottomRight : fr > 0 ? PaneValues.BottomLeft : PaneValues.TopRight });
                    w.WriteEndElement(); w.WriteEndElement();
                }
                if (s.TryGetProperty("colW", out var cw) && cw.ValueKind == JsonValueKind.Object && cw.EnumerateObject().Any())
                {
                    w.WriteStartElement(new Columns());
                    foreach (var p in cw.EnumerateObject().Select(p => (i: int.TryParse(p.Name, out var i) ? i : -1, px: p.Value.TryGetDouble(out var d) ? d : 96)).Where(p => p.i >= 0).OrderBy(p => p.i))
                        w.WriteElement(new Column { Min = (uint)p.i + 1, Max = (uint)p.i + 1, Width = Math.Max(1, (p.px - 5) / 7), CustomWidth = true });
                    w.WriteEndElement();
                }
                var heights = new Dictionary<int, double>();
                if (s.TryGetProperty("rowH", out var rh) && rh.ValueKind == JsonValueKind.Object)
                    foreach (var p in rh.EnumerateObject()) if (int.TryParse(p.Name, out var ri) && p.Value.TryGetDouble(out var px)) heights[ri] = px;
                w.WriteStartElement(new SheetData());
                if (BigBook.ValidSheetId(bigId))
                    book.EachBand(bigId!, (_, cells) =>
                    {
                        ct.ThrowIfCancellationRequested();
                        var i = 0;
                        while (i < cells.Count)
                        {
                            var r = cells[i].r;
                            var rowAttrs = new List<OpenXmlAttribute> { new("r", "", r.ToString(CultureInfo.InvariantCulture)) };
                            if (heights.TryGetValue(r, out var hpx)) { rowAttrs.Add(new("ht", "", (hpx * 72 / 96).ToString("0.##", CultureInfo.InvariantCulture))); rowAttrs.Add(new("customHeight", "", "1")); }
                            w.WriteStartElement(new Row(), rowAttrs);
                            for (; i < cells.Count && cells[i].r == r; i++) WriteCell(w, cells[i].c, r, cells[i].json, looks);
                            w.WriteEndElement();
                        }
                    });
                w.WriteEndElement();   // sheetData
                if (s.TryGetProperty("merges", out var ms) && ms.ValueKind == JsonValueKind.Array && ms.GetArrayLength() > 0)
                {
                    w.WriteStartElement(new MergeCells());
                    foreach (var m in ms.EnumerateArray()) if (m.GetString() is string mr) w.WriteElement(new MergeCell { Reference = mr });
                    w.WriteEndElement();
                }
                w.WriteEndElement();   // worksheet
            }
            sheetsEl.Append(new Sheet { Name = name, SheetId = sid++, Id = wbPart.GetIdOfPart(part) });
        }
        wbPart.Workbook = new Workbook(sheetsEl, new CalculationProperties { FullCalculationOnLoad = true });
        var stylesPart = wbPart.AddNewPart<WorkbookStylesPart>();
        stylesPart.Stylesheet = Styles(looks);
        wbPart.Workbook.Save();
    }

    private static void WriteCell(OpenXmlWriter w, int c, int r, string json, Dictionary<Look, uint> looks)
    {
        using var d = JsonDocument.Parse(json);
        var e = d.RootElement;
        string S(string k) => e.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : "";
        bool B(string k) => e.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.True;
        int I(string k) => e.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var x) ? x : 0;
        double? D(string k) => e.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetDouble() : null;
        string? N(string k) { var s = S(k); return s.Length == 0 ? null : s; }
        var look = new Look(B("bold"), B("italic"), B("underline"), B("strike"), N("font"), D("size"), N("color"), N("fill"), N("align"), N("valign"), B("wrap"), I("indent"), I("rot"),
            N("format"), e.TryGetProperty("decimals", out var dv) && dv.ValueKind == JsonValueKind.Number ? dv.GetInt32() : null, N("code"), N("border"));
        if (!looks.TryGetValue(look, out var si)) { si = (uint)looks.Count; looks[look] = si; }
        var input = S("input");
        var attrs = new List<OpenXmlAttribute> { new("r", "", Addr.Name(c, r)) };
        if (si > 0) attrs.Add(new("s", "", si.ToString(CultureInfo.InvariantCulture)));
        if (input.StartsWith('=') && input.Length > 1)
        {
            e.TryGetProperty("cv", out var cv);
            if (cv.ValueKind == JsonValueKind.String) attrs.Add(new("t", "", "str"));
            else if (cv.ValueKind is JsonValueKind.True or JsonValueKind.False) attrs.Add(new("t", "", "b"));
            w.WriteStartElement(new Cell(), attrs);
            w.WriteElement(new CellFormula(input[1..]));
            if (cv.ValueKind == JsonValueKind.Number) w.WriteElement(new CellValue(cv.GetRawText()));
            else if (cv.ValueKind == JsonValueKind.String) w.WriteElement(new CellValue(cv.GetString() ?? ""));
            else if (cv.ValueKind is JsonValueKind.True or JsonValueKind.False) w.WriteElement(new CellValue(cv.ValueKind == JsonValueKind.True ? "1" : "0"));
            w.WriteEndElement();
            return;
        }
        if (input.Length == 0) { w.WriteStartElement(new Cell(), attrs); w.WriteEndElement(); return; }
        var text = input[0] == '\'' ? input[1..] : input;
        if (input[0] != '\'' && S("format") != "text" && double.TryParse(input, NumberStyles.Float, CultureInfo.InvariantCulture, out var num))
        {
            w.WriteStartElement(new Cell(), attrs); w.WriteElement(new CellValue(num.ToString("R", CultureInfo.InvariantCulture))); w.WriteEndElement();
        }
        else if (input[0] != '\'' && (input.Equals("TRUE", StringComparison.OrdinalIgnoreCase) || input.Equals("FALSE", StringComparison.OrdinalIgnoreCase)))
        {
            attrs.Add(new("t", "", "b")); w.WriteStartElement(new Cell(), attrs); w.WriteElement(new CellValue(input.Equals("TRUE", StringComparison.OrdinalIgnoreCase) ? "1" : "0")); w.WriteEndElement();
        }
        else
        {
            attrs.Add(new("t", "", "inlineStr")); w.WriteStartElement(new Cell(), attrs);
            w.WriteElement(new InlineString(new Text(text) { Space = SpaceProcessingModeValues.Preserve })); w.WriteEndElement();
        }
    }

    private static string Argb(string hex) { var h = hex.TrimStart('#'); if (h.Length == 3) h = string.Concat(h.Select(ch => $"{ch}{ch}")); return h.Length == 6 ? "FF" + h.ToUpperInvariant() : "FF000000"; }

    private static Stylesheet Styles(Dictionary<Look, uint> looks)
    {
        var fonts = new List<Font>(); var fills = new List<Fill> { new(new PatternFill { PatternType = PatternValues.None }), new(new PatternFill { PatternType = PatternValues.Gray125 }) };
        var borders = new List<Border> { new(new LeftBorder(), new RightBorder(), new TopBorder(), new BottomBorder(), new DiagonalBorder()) };
        var fmts = new List<NumberingFormat>(); var xfs = new List<CellFormat>();
        var fontIx = new Dictionary<string, uint>(); var fillIx = new Dictionary<string, uint>(); var borderIx = new Dictionary<string, uint>(); var fmtIx = new Dictionary<string, uint>();
        uint FontOf(Look l)
        {
            var key = $"{l.Bold}|{l.Italic}|{l.Underline}|{l.Strike}|{l.Font}|{l.Size}|{l.Color}";
            if (fontIx.TryGetValue(key, out var i)) return i;
            var f = new Font();
            if (l.Bold) f.Append(new Bold()); if (l.Italic) f.Append(new Italic()); if (l.Strike) f.Append(new Strike()); if (l.Underline) f.Append(new Underline());
            f.Append(new FontSize { Val = l.Size ?? 11 });
            if (l.Color is not null) f.Append(new Color { Rgb = Argb(l.Color) });
            f.Append(new FontName { Val = (l.Font ?? "Calibri").Split(',')[0].Trim().Trim('\'', '"') });
            fonts.Add(f); return fontIx[key] = (uint)fonts.Count - 1;
        }
        uint FillOf(string? fill)
        {
            if (fill is null || !fill.StartsWith('#')) return 0;
            if (fillIx.TryGetValue(fill, out var i)) return i;
            fills.Add(new Fill(new PatternFill(new ForegroundColor { Rgb = Argb(fill) }, new BackgroundColor { Indexed = 64 }) { PatternType = PatternValues.Solid }));
            return fillIx[fill] = (uint)fills.Count - 1;
        }
        uint BorderOf(string? code)
        {
            if (string.IsNullOrEmpty(code)) return 0;
            if (borderIx.TryGetValue(code, out var i)) return i;
            BorderStyleValues St(char lower) => code.Contains(char.ToUpperInvariant(lower)) ? BorderStyleValues.Medium : code.Contains(lower) ? BorderStyleValues.Thin : BorderStyleValues.None;
            T Side<T>(char ch) where T : BorderPropertiesType, new() { var st = St(ch); var b = new T(); if (st != BorderStyleValues.None) { b.Style = st; b.Append(new Color { Rgb = "FF1F2238" }); } return b; }
            borders.Add(new Border(Side<LeftBorder>('l'), Side<RightBorder>('r'), Side<TopBorder>('t'), Side<BottomBorder>('b'), new DiagonalBorder()));
            return borderIx[code] = (uint)borders.Count - 1;
        }
        uint FmtOf(Look l)
        {
            var dec = l.Decimals;
            string? code = l.Format switch
            {
                "custom" => l.Code, "number" => dec is int d0 ? (d0 > 0 ? "0." + new string('0', d0) : "0") : "0.00",
                "comma" => dec is int d1 ? (d1 > 0 ? "#,##0." + new string('0', d1) : "#,##0") : "#,##0.00",
                "currency" => "\"₹\"#,##0" + (dec is int d2 ? (d2 > 0 ? "." + new string('0', d2) : "") : ".00"),
                "accounting" => "_(\"₹\"* #,##0.00_)", "percent" => dec is int d3 ? (d3 > 0 ? "0." + new string('0', d3) + "%" : "0%") : "0%",
                "scientific" => "0.00E+00", "fraction" => "# ?/?", "date" => "dd/mm/yyyy", "longdate" => "dddd, d mmmm yyyy", "time" => "h:mm:ss AM/PM", "text" => "@",
                _ => null
            };
            if (code is null) return 0;
            if (code == "@") return 49;
            if (fmtIx.TryGetValue(code, out var i)) return i;
            var id = (uint)(164 + fmts.Count);
            fmts.Add(new NumberingFormat { NumberFormatId = id, FormatCode = code });
            return fmtIx[code] = id;
        }
        foreach (var (l, _) in looks.OrderBy(k => k.Value))
        {
            var xf = new CellFormat { FontId = FontOf(l), FillId = FillOf(l.Fill), BorderId = BorderOf(l.Border), NumberFormatId = FmtOf(l) };
            if (xf.FontId!.Value > 0) xf.ApplyFont = true; if (xf.FillId!.Value > 0) xf.ApplyFill = true; if (xf.BorderId!.Value > 0) xf.ApplyBorder = true; if (xf.NumberFormatId!.Value > 0) xf.ApplyNumberFormat = true;
            if (l.Align is not null || l.VAlign is not null || l.Wrap || l.Indent > 0 || l.Rot != 0)
            {
                var al = new Alignment();
                if (l.Align == "center") al.Horizontal = HorizontalAlignmentValues.Center; else if (l.Align == "right") al.Horizontal = HorizontalAlignmentValues.Right; else if (l.Align == "left") al.Horizontal = HorizontalAlignmentValues.Left;
                if (l.VAlign == "top") al.Vertical = VerticalAlignmentValues.Top; else if (l.VAlign == "middle") al.Vertical = VerticalAlignmentValues.Center;
                if (l.Wrap) al.WrapText = true; if (l.Indent > 0) al.Indent = (uint)l.Indent;
                if (l.Rot != 0) al.TextRotation = (uint)(l.Rot == 255 ? 255 : l.Rot > 0 ? l.Rot : 90 - l.Rot);
                xf.Append(al); xf.ApplyAlignment = true;
            }
            xfs.Add(xf);
        }
        var ss = new Stylesheet();
        if (fmts.Count > 0) ss.Append(new NumberingFormats(fmts) { Count = (uint)fmts.Count });
        ss.Append(new Fonts(fonts) { Count = (uint)fonts.Count });
        ss.Append(new Fills(fills) { Count = (uint)fills.Count });
        ss.Append(new Borders(borders) { Count = (uint)borders.Count });
        ss.Append(new CellStyleFormats(new CellFormat()) { Count = 1 });
        ss.Append(new CellFormats(xfs) { Count = (uint)xfs.Count });
        ss.Append(new CellStyles(new CellStyle { Name = "Normal", FormatId = 0, BuiltinId = 0 }) { Count = 1 });
        return ss;
    }
}
