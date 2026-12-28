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
        string? Fill, string? Align, string? VAlign, bool Wrap, int Indent, int Rot, string? Format, int? Decimals, string? Code, string? Border, bool Unlocked = false);

    private const string NsMain = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    private const string NsRel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

    /// <summary>Streams the package straight into a zip on disk, one sheet part at a time, so memory stays flat
    /// however big the workbook is (the Open XML SDK package keeps every part in memory until it is saved).</summary>
    public static void Write(BigBook book, JsonElement stub, string path, CancellationToken ct)
    {
        var looks = new Dictionary<Look, uint> { [new Look(false, false, false, false, null, null, null, null, null, null, false, 0, 0, null, null, null, null)] = 0 };
        var sheets = new List<(string name, int n, bool hidden)>();
        var used = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var xs = new System.Xml.XmlWriterSettings { Encoding = new System.Text.UTF8Encoding(false), CloseOutput = false };
        using var fs = new FileStream(path, FileMode.Create, FileAccess.Write, FileShare.None, 1 << 20);
        using (var zip = new System.IO.Compression.ZipArchive(fs, System.IO.Compression.ZipArchiveMode.Create, leaveOpen: true))
        {
            int n = 0;
            foreach (var s in stub.GetProperty("sheets").EnumerateArray())
            {
                ct.ThrowIfCancellationRequested();
                n++;
                var name = s.TryGetProperty("name", out var nm) ? nm.GetString() ?? "Sheet" : "Sheet";
                name = new string(name.Select(ch => "[]:*?/\\".Contains(ch) ? ' ' : ch).ToArray()); if (name.Length > 31) name = name[..31];
                if (name.Trim().Length == 0) name = "Sheet" + n;
                while (!used.Add(name)) name = (name.Length > 28 ? name[..28] : name) + " " + n;
                sheets.Add((name, n, s.TryGetProperty("hiddenSheet", out var hs) && hs.ValueKind == JsonValueKind.True));
                var bigId = s.TryGetProperty("bigId", out var b) ? b.GetString() : null;
                var entry = zip.CreateEntry($"xl/worksheets/sheet{n}.xml", System.IO.Compression.CompressionLevel.Fastest);
                using var es = entry.Open();
                using var w = System.Xml.XmlWriter.Create(es, xs);
                w.WriteStartDocument(true);
                w.WriteStartElement("worksheet", NsMain);
                w.WriteAttributeString("xmlns", "r", null, NsRel);
                int fr = s.TryGetProperty("freezeRows", out var f1) && f1.TryGetInt32(out var x1) ? x1 : 0, fc = s.TryGetProperty("freezeCols", out var f2) && f2.TryGetInt32(out var x2) ? x2 : 0;
                if (fr > 0 || fc > 0)
                {
                    w.WriteStartElement("sheetViews", NsMain); w.WriteStartElement("sheetView", NsMain); w.WriteAttributeString("workbookViewId", "0");
                    w.WriteStartElement("pane", NsMain);
                    if (fc > 0) w.WriteAttributeString("xSplit", fc.ToString(CultureInfo.InvariantCulture));
                    if (fr > 0) w.WriteAttributeString("ySplit", fr.ToString(CultureInfo.InvariantCulture));
                    w.WriteAttributeString("topLeftCell", Addr.Name(fc, fr + 1));
                    w.WriteAttributeString("activePane", fr > 0 && fc > 0 ? "bottomRight" : fr > 0 ? "bottomLeft" : "topRight");
                    w.WriteAttributeString("state", "frozen");
                    w.WriteEndElement(); w.WriteEndElement(); w.WriteEndElement();
                }
                // columns whose empty cells are unlocked, with their widths
                var open = s.TryGetProperty("openCols", out var oc) && oc.ValueKind == JsonValueKind.Array
                    ? oc.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.Array && x.GetArrayLength() == 2 && x[0].TryGetInt32(out _) && x[1].TryGetInt32(out _)).Select(x => (a: x[0].GetInt32(), b: x[1].GetInt32())).Where(x => x.a >= 0 && x.b < 16384 && x.a <= x.b).ToList() : new();
                if (open.Count > 0)
                {
                    var widths = s.TryGetProperty("colW", out var ow) && ow.ValueKind == JsonValueKind.Object ? ow.EnumerateObject().Where(p => int.TryParse(p.Name, out _) && p.Value.TryGetDouble(out _)).ToDictionary(p => int.Parse(p.Name, CultureInfo.InvariantCulture), p => p.Value.GetDouble()) : new();
                    var ul = new Look(false, false, false, false, null, null, null, null, null, null, false, 0, 0, null, null, null, null, true);
                    if (!looks.TryGetValue(ul, out var us)) { us = (uint)looks.Count; looks[ul] = us; }
                    w.WriteStartElement("cols", NsMain);
                    bool IsOpen(int c) => open.Any(x => c >= x.a && c <= x.b);
                    // one entry for each run of columns that share a width and a lock
                    var starts = new SortedSet<int>();
                    foreach (var (a, z) in open) { starts.Add(a); starts.Add(z + 1); }
                    foreach (var c in widths.Keys) if (c is >= 0 and < 16384) { starts.Add(c); starts.Add(c + 1); }
                    var marks = starts.ToList();
                    for (var k = 0; k + 1 < marks.Count; k++)
                    {
                        int from = marks[k], to = marks[k + 1] - 1; var has = widths.TryGetValue(from, out var px); var free = IsOpen(from);
                        if (!has && !free) continue;
                        w.WriteStartElement("col", NsMain);
                        w.WriteAttributeString("min", (from + 1).ToString(CultureInfo.InvariantCulture)); w.WriteAttributeString("max", (to + 1).ToString(CultureInfo.InvariantCulture));
                        w.WriteAttributeString("width", has ? Math.Max(1, (px - 5) / 7).ToString("0.##", CultureInfo.InvariantCulture) : "9.140625");
                        if (free) w.WriteAttributeString("style", us.ToString(CultureInfo.InvariantCulture));
                        if (has) w.WriteAttributeString("customWidth", "1");
                        w.WriteEndElement();
                    }
                    w.WriteEndElement();
                }
                else if (s.TryGetProperty("colW", out var cw) && cw.ValueKind == JsonValueKind.Object && cw.EnumerateObject().Any())
                {
                    w.WriteStartElement("cols", NsMain);
                    foreach (var p in cw.EnumerateObject().Select(p => (i: int.TryParse(p.Name, out var i) ? i : -1, px: p.Value.TryGetDouble(out var d) ? d : 96)).Where(p => p.i >= 0).OrderBy(p => p.i))
                    {
                        w.WriteStartElement("col", NsMain);
                        var ix = (p.i + 1).ToString(CultureInfo.InvariantCulture);
                        w.WriteAttributeString("min", ix); w.WriteAttributeString("max", ix);
                        w.WriteAttributeString("width", Math.Max(1, (p.px - 5) / 7).ToString("0.##", CultureInfo.InvariantCulture));
                        w.WriteAttributeString("customWidth", "1");
                        w.WriteEndElement();
                    }
                    w.WriteEndElement();
                }
                var heights = new Dictionary<int, double>();
                if (s.TryGetProperty("rowH", out var rh) && rh.ValueKind == JsonValueKind.Object)
                    foreach (var p in rh.EnumerateObject()) if (int.TryParse(p.Name, out var ri) && p.Value.TryGetDouble(out var px)) heights[ri] = px;
                w.WriteStartElement("sheetData", NsMain);
                if (BigBook.ValidSheetId(bigId))
                    book.EachBand(bigId!, (_, cells) =>
                    {
                        ct.ThrowIfCancellationRequested();
                        var i = 0;
                        while (i < cells.Count)
                        {
                            var r = cells[i].r;
                            w.WriteStartElement("row", NsMain);
                            w.WriteAttributeString("r", r.ToString(CultureInfo.InvariantCulture));
                            if (heights.TryGetValue(r, out var hpx)) { w.WriteAttributeString("ht", (hpx * 72 / 96).ToString("0.##", CultureInfo.InvariantCulture)); w.WriteAttributeString("customHeight", "1"); }
                            for (; i < cells.Count && cells[i].r == r; i++) WriteCell(w, cells[i].c, r, cells[i].json, looks);
                            w.WriteEndElement();
                        }
                    });
                w.WriteEndElement();   // sheetData
                if (s.TryGetProperty("protected", out var pt) && pt.ValueKind == JsonValueKind.True)
                {
                    w.WriteStartElement("sheetProtection", NsMain);
                    foreach (var (an, av) in ExcelLock.SheetAttributes(s.TryGetProperty("lock", out var lk) ? lk : null)) w.WriteAttributeString(an, av);
                    w.WriteEndElement();
                }
                if (s.TryGetProperty("filter", out var fl) && fl.ValueKind == JsonValueKind.String && IsRange(fl.GetString())) { w.WriteStartElement("autoFilter", NsMain); w.WriteAttributeString("ref", fl.GetString()); w.WriteEndElement(); }
                if (s.TryGetProperty("merges", out var ms) && ms.ValueKind == JsonValueKind.Array && ms.GetArrayLength() > 0)
                {
                    w.WriteStartElement("mergeCells", NsMain);
                    foreach (var m in ms.EnumerateArray()) if (m.GetString() is string mr) { w.WriteStartElement("mergeCell", NsMain); w.WriteAttributeString("ref", mr); w.WriteEndElement(); }
                    w.WriteEndElement();
                }
                WriteValidations(w, s);
                w.WriteEndElement();   // worksheet
                w.WriteEndDocument();
            }
            void Text(string entryName, string xml)
            {
                var e = zip.CreateEntry(entryName, System.IO.Compression.CompressionLevel.Fastest);
                using var sw = new StreamWriter(e.Open(), new System.Text.UTF8Encoding(false));
                sw.Write(xml);
            }
            static string X(string v) => System.Security.SecurityElement.Escape(v) ?? "";
            var bookLock = stub.TryGetProperty("meta", out var mt) && mt.ValueKind == JsonValueKind.Object && mt.TryGetProperty("structure", out var sx) && sx.ValueKind == JsonValueKind.True
                ? "<workbookProtection " + string.Join(" ", ExcelLock.BookAttributes(mt.TryGetProperty("structLock", out var sl) ? sl : null).Select(a => $"{a.name}=\"{X(a.value)}\"")) + "/>" : "";
            // names given to cells: linked drop-down lists look their choices up through them
            var names = stub.TryGetProperty("names", out var nms) && nms.ValueKind == JsonValueKind.Object
                ? string.Concat(nms.EnumerateObject().Where(p => p.Value.ValueKind == JsonValueKind.String && System.Text.RegularExpressions.Regex.IsMatch(p.Name, @"^[\p{L}_][\p{L}\p{N}_.]*$"))
                    .Select(p => $"<definedName name=\"{X(p.Name)}\">{X(Clean(p.Value.GetString()!.TrimStart('=')))}</definedName>")) : "";
            Text("xl/styles.xml", "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>" + Styles(looks).OuterXml);
            Text("xl/workbook.xml", "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><workbook xmlns=\"" + NsMain + "\" xmlns:r=\"" + NsRel + "\">" + bookLock + "<sheets>" +
                string.Concat(sheets.Select(x => $"<sheet name=\"{X(x.name)}\" sheetId=\"{x.n}\"{(x.hidden && sheets.Any(o => !o.hidden) ? " state=\"hidden\"" : "")} r:id=\"rId{x.n}\"/>")) + "</sheets>" + (names.Length > 0 ? "<definedNames>" + names + "</definedNames>" : "") + "<calcPr fullCalcOnLoad=\"1\"/></workbook>");
            Text("xl/_rels/workbook.xml.rels", "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">" +
                string.Concat(sheets.Select(x => $"<Relationship Id=\"rId{x.n}\" Type=\"{NsRel}/worksheet\" Target=\"worksheets/sheet{x.n}.xml\"/>")) +
                $"<Relationship Id=\"rId{sheets.Count + 1}\" Type=\"{NsRel}/styles\" Target=\"styles.xml\"/></Relationships>");
            Text("_rels/.rels", "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"" + NsRel + "/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>");
            Text("[Content_Types].xml", "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/>" +
                "<Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/><Override PartName=\"/xl/styles.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml\"/>" +
                string.Concat(sheets.Select(x => $"<Override PartName=\"/xl/worksheets/sheet{x.n}.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>")) + "</Types>");
        }
    }

    private static bool IsRange(string? r) => r is not null && System.Text.RegularExpressions.Regex.IsMatch(r, @"^[A-Za-z]{1,3}\d{1,7}(:[A-Za-z]{1,3}\d{1,7})?$");

    /// <summary>Allowed values and drop-down lists.</summary>
    private static void WriteValidations(System.Xml.XmlWriter w, JsonElement sheet)
    {
        if (!sheet.TryGetProperty("validations", out var list) || list.ValueKind != JsonValueKind.Array) return;
        static string S(JsonElement v, string k) => v.TryGetProperty(k, out var x) ? x.ValueKind == JsonValueKind.String ? x.GetString()!.Trim() : x.ValueKind == JsonValueKind.Number ? x.GetRawText() : "" : "";
        var rules = new List<(string range, string type, string f1, string f2, string msg)>();
        foreach (var v in list.EnumerateArray())
        {
            string range = S(v, "range"), kind = S(v, "kind"), v1 = S(v, "value"), v2 = S(v, "value2");
            if (!IsRange(range) || v1.Length == 0) continue;
            if (kind == "list")
            {
                var f = v1[0] == '=' ? v1[1..] : "\"" + string.Join(",", v1.Split(',').Select(x => x.Trim()).Where(x => x.Length > 0)).Replace("\"", "") + "\"";
                if (v1[0] != '=' && f.Length > 257) continue;   // Excel takes at most 255 characters of typed choices
                rules.Add((range, "list", f, "", S(v, "message")));
                continue;
            }
            var type = kind switch { "whole" => "whole", "decimal" => "decimal", "date" => "date", "length" => "textLength", _ => null };
            if (type is null || Num(v1, kind) is not string n1) continue;
            rules.Add((range, type, n1, Num(v2, kind) ?? "", S(v, "message")));
        }
        if (rules.Count == 0) return;
        w.WriteStartElement("dataValidations", NsMain); w.WriteAttributeString("count", rules.Count.ToString(CultureInfo.InvariantCulture));
        foreach (var (range, type, f1, f2, msg) in rules)
        {
            w.WriteStartElement("dataValidation", NsMain);
            w.WriteAttributeString("type", type);
            if (type != "list" && f2.Length == 0) w.WriteAttributeString("operator", "greaterThanOrEqual");
            w.WriteAttributeString("allowBlank", "1"); w.WriteAttributeString("showErrorMessage", "1");
            if (msg.Length > 0) w.WriteAttributeString("error", Clean(msg.Length > 225 ? msg[..225] : msg));
            w.WriteAttributeString("sqref", range);
            w.WriteElementString("formula1", NsMain, Clean(f1));
            if (f2.Length > 0) w.WriteElementString("formula2", NsMain, Clean(f2));
            w.WriteEndElement();
        }
        w.WriteEndElement();
        static string? Num(string t, string kind)
        {
            if (double.TryParse(t, NumberStyles.Float, CultureInfo.InvariantCulture, out var d)) return d.ToString("R", CultureInfo.InvariantCulture);
            return kind == "date" && DateTime.TryParse(t, CultureInfo.InvariantCulture, DateTimeStyles.None, out var dt) ? dt.ToOADate().ToString("R", CultureInfo.InvariantCulture) : null;
        }
    }

    private static void WriteCell(System.Xml.XmlWriter w, int c, int r, string json, Dictionary<Look, uint> looks)
    {
        using var d = JsonDocument.Parse(json);
        var e = d.RootElement;
        string S(string k) => e.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : "";
        bool B(string k) => e.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.True;
        int I(string k) => e.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var x) ? x : 0;
        double? D(string k) => e.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetDouble() : null;
        string? N(string k) { var s = S(k); return s.Length == 0 ? null : s; }
        var look = new Look(B("bold"), B("italic"), B("underline"), B("strike"), N("font"), D("size"), N("color"), N("fill"), N("align"), N("valign"), B("wrap"), I("indent"), I("rot"),
            N("format"), e.TryGetProperty("decimals", out var dv) && dv.ValueKind == JsonValueKind.Number ? dv.GetInt32() : null, N("code"), N("border"), B("unlocked"));
        if (!looks.TryGetValue(look, out var si)) { si = (uint)looks.Count; looks[look] = si; }
        var input = S("input");
        void Open(string? t)
        {
            w.WriteStartElement("c", NsMain);
            w.WriteAttributeString("r", Addr.Name(c, r));
            if (si > 0) w.WriteAttributeString("s", si.ToString(CultureInfo.InvariantCulture));
            if (t != null) w.WriteAttributeString("t", t);
        }
        void V(string v) => w.WriteElementString("v", NsMain, v);
        if (input.StartsWith('=') && input.Length > 1)
        {
            e.TryGetProperty("cv", out var cv);
            Open(cv.ValueKind == JsonValueKind.String ? "str" : cv.ValueKind is JsonValueKind.True or JsonValueKind.False ? "b" : null);
            w.WriteElementString("f", NsMain, Clean(input[1..]));
            if (cv.ValueKind == JsonValueKind.Number) V(cv.GetRawText());
            else if (cv.ValueKind == JsonValueKind.String) V(Clean(cv.GetString() ?? ""));
            else if (cv.ValueKind is JsonValueKind.True or JsonValueKind.False) V(cv.ValueKind == JsonValueKind.True ? "1" : "0");
            w.WriteEndElement();
            return;
        }
        if (input.Length == 0) { Open(null); w.WriteEndElement(); return; }
        var text = input[0] == '\'' ? input[1..] : input;
        if (input[0] != '\'' && S("format") != "text" && double.TryParse(input, NumberStyles.Float, CultureInfo.InvariantCulture, out var num))
        { Open(null); V(num.ToString("R", CultureInfo.InvariantCulture)); w.WriteEndElement(); }
        else if (input[0] != '\'' && (input.Equals("TRUE", StringComparison.OrdinalIgnoreCase) || input.Equals("FALSE", StringComparison.OrdinalIgnoreCase)))
        { Open("b"); V(input.Equals("TRUE", StringComparison.OrdinalIgnoreCase) ? "1" : "0"); w.WriteEndElement(); }
        else
        {
            Open("inlineStr"); w.WriteStartElement("is", NsMain); w.WriteStartElement("t", NsMain);
            w.WriteAttributeString("xml", "space", null, "preserve"); w.WriteString(Clean(text));
            w.WriteEndElement(); w.WriteEndElement(); w.WriteEndElement();
        }
    }

    /// <summary>XML can't hold most control characters: drop them rather than fail the whole export.</summary>
    private static string Clean(string s)
    {
        foreach (var ch in s) if (ch < 0x20 && ch != '\t' && ch != '\n' && ch != '\r' || ch == 0xFFFE || ch == 0xFFFF) return new string(s.Where(x => !(x < 0x20 && x != '\t' && x != '\n' && x != '\r' || x == 0xFFFE || x == 0xFFFF)).ToArray());
        return s;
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
            if (l.Unlocked) { xf.Append(new Protection { Locked = false }); xf.ApplyProtection = true; }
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
