using System.Globalization;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Spreadsheet;
using A = DocumentFormat.OpenXml.Drawing;

namespace Vaikunth.HrishikeshaWorkbook.Big;

/// <summary>What an import found in one sheet (its settings go into the workbook file; its cells are already in tiles).</summary>
public sealed class ImportedSheet
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "Sheet1";
    public int Rows { get; set; } = 100;
    public int Cols { get; set; } = 26;
    public long Cells { get; set; }
    public Dictionary<string, double> ColW { get; } = new();
    public Dictionary<string, double> RowH { get; } = new();
    public List<int> HiddenRows { get; } = new();
    public List<int> HiddenCols { get; } = new();
    public List<string> Merges { get; } = new();
    public int FreezeRows { get; set; }
    public int FreezeCols { get; set; }
    public string? TabColor { get; set; }
    public bool Hidden { get; set; }
    public bool Gridlines { get; set; } = true;
    public string? Filter { get; set; }
    /// <summary>Web links by cell address (only put into the cells of an ordinary-size workbook).</summary>
    public Dictionary<string, string> Links { get; } = new();
    /// <summary>Notes and comments by cell address, as the workbook's comment objects (JSON).</summary>
    public Dictionary<string, string> Comments { get; } = new();
    /// <summary>Highlight rules and allowed-value rules, each already as the workbook's JSON.</summary>
    public List<string> Rules { get; } = new();
    public List<string> Validations { get; } = new();
    /// <summary>The workbook's defined names (kept on the first sheet only).</summary>
    public Dictionary<string, string> BookNames { get; } = new();
    /// <summary>On the first sheet: the protection of the sheet list, as JSON.</summary>
    public string? BookLock { get; set; }
    /// <summary>The sheet's protection, as JSON (null = not protected).</summary>
    public string? Lock { get; set; }
    /// <summary>Columns unlocked as a whole, as [first, last] pairs (0 = A).</summary>
    public List<int[]> OpenCols { get; } = new();
}

/// <summary>
/// Reads an .xlsx or .csv file a row at a time (never the whole file in memory) and writes its cells into tiles (<see cref="BigBook"/>).
/// Values, formulas (with Excel's last answers as "cv"), number formats, fonts, fills, borders, alignment, merged cells,
/// column widths, row heights, hidden rows and columns and frozen panes are kept.
/// </summary>
public static class XlsxImport
{
    internal static readonly JsonSerializerOptions Json = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
    public static string Q(string s) => JsonSerializer.Serialize(s, Json);

    /// <summary>Band writer: keeps one band of 200 rows, split into column tiles, and writes it when the rows move on.</summary>
    private sealed class Bands
    {
        private readonly BigBook _book; private readonly string _sheet;
        private int _band = -1;
        private readonly Dictionary<int, List<KeyValuePair<string, string>>> _tiles = new();
        private readonly HashSet<int> _done = new();
        public Bands(BigBook book, string sheet) { _book = book; _sheet = sheet; }
        public void Add(int c, int r, string json)
        {
            var b = (r - 1) / BigBook.TileRows;
            if (b != _band) { Flush(); _band = b; }
            var C = c / BigBook.TileCols;
            if (!_tiles.TryGetValue(C, out var l)) _tiles[C] = l = new();
            l.Add(new(Addr.Name(c, r), json));
        }
        public void Flush()
        {
            if (_band < 0 || _tiles.Count == 0) { _tiles.Clear(); return; }
            foreach (var (C, list) in _tiles)
            {
                if (_done.Contains(_band))   // rows came out of order: add to what is there
                {
                    var map = _book.ReadTile(_sheet, _band, C);
                    foreach (var kv in list) map[kv.Key] = kv.Value;
                    _book.WriteTile(_sheet, _band, C, map);
                }
                else _book.WriteTile(_sheet, _band, C, list);
            }
            _done.Add(_band);
            _tiles.Clear();
        }
    }

    // ------------------------------------------------------------ cell text

    private static readonly Regex Numberish = new(@"^\s*[-+]?(\d|\.\d)|^\s*=|^(true|false)$|%\s*$", RegexOptions.IgnoreCase | RegexOptions.Compiled);

    /// <summary>Text typed as text: a leading ' keeps "00123" or "=x" from being read as a number or a formula.</summary>
    public static string TextInput(string s) => s.Length > 0 && (s[0] == '\'' || Numberish.IsMatch(s)) ? "'" + s : s;

    private static string Cell(string input, string style, string? cvJson)
    {
        var sb = new StringBuilder(input.Length + style.Length + 24);
        sb.Append("{\"input\":").Append(Q(input));
        if (style.Length > 0) sb.Append(',').Append(style);
        if (cvJson is not null) sb.Append(",\"cv\":").Append(cvJson);
        sb.Append('}');
        return sb.ToString();
    }

    // ------------------------------------------------------------ .xlsx

    public static List<ImportedSheet> ReadXlsx(string path, BigBook book, Action<double>? progress, CancellationToken ct)
    {
        var result = new List<ImportedSheet>();
        using var doc = SpreadsheetDocument.Open(path, false);
        var wb = doc.WorkbookPart ?? throw new InvalidDataException("This file has no workbook in it.");
        var shared = ReadShared(wb, ct);
        var styles = new StyleMap(wb);
        var sheets = wb.Workbook.Sheets?.Elements<Sheet>().ToList() ?? new();
        var dxfs = wb.WorkbookStylesPart?.Stylesheet?.DifferentialFormats?.Elements<DifferentialFormat>()
            .Select(d => d.Fill?.PatternFill?.BackgroundColor?.Rgb?.Value ?? d.Fill?.PatternFill?.ForegroundColor?.Rgb?.Value ?? d.Font?.Color?.Rgb?.Value).ToList() ?? new();
        for (var si = 0; si < sheets.Count; si++)
        {
            ct.ThrowIfCancellationRequested();
            var sheet = sheets[si];
            if (sheet.Id?.Value is not string rid || wb.GetPartById(rid) is not WorksheetPart part) continue;   // chart sheets etc.
            var info = new ImportedSheet { Id = "s" + result.Count, Name = sheet.Name?.Value ?? "Sheet" + (si + 1), Hidden = sheet.State?.Value is SheetStateValues v && v != SheetStateValues.Visible };
            ReadSheet(part, info, book, shared, styles, f => progress?.Invoke((si + f) / Math.Max(1, sheets.Count)), ct);
            ReadExtras(part, info, dxfs);
            result.Add(info);
        }
        if (result.Count == 0) throw new InvalidDataException("This file has no sheets with cells.");
        if (wb.Workbook.GetFirstChild<WorkbookProtection>() is { } wp && wp.LockStructure?.Value == true)
            result[0].BookLock = ExcelLock.FromBook(wp);
        // defined names that belong to the whole workbook (print areas and other built-in _xlnm names are left out)
        foreach (var dn in wb.Workbook.DefinedNames?.Elements<DefinedName>() ?? Enumerable.Empty<DefinedName>())
        {
            var name = dn.Name?.Value; var text = dn.Text;
            if (string.IsNullOrEmpty(name) || name.StartsWith("_xlnm.", StringComparison.Ordinal) || dn.LocalSheetId is not null || dn.Hidden?.Value == true) continue;
            if (string.IsNullOrWhiteSpace(text) || text.Contains("#REF!")) continue;
            result[0].BookNames[name] = text.TrimStart('=');
        }
        return result;
    }

    private static List<string> ReadShared(WorkbookPart wb, CancellationToken ct)
    {
        var list = new List<string>();
        var part = wb.SharedStringTablePart;
        if (part is null) return list;
        using var r = OpenXmlReader.Create(part);
        while (r.Read())
        {
            if (r.ElementType == typeof(SharedStringItem) && r.IsStartElement)
            {
                var si = (SharedStringItem)r.LoadCurrentElement()!;
                // rich text runs and the plain text both come out as InnerText (phonetic hints are skipped)
                var sb = new StringBuilder();
                foreach (var ch in si.ChildElements)
                {
                    if (ch is Text t) sb.Append(t.Text);
                    else if (ch is Run run) sb.Append(run.Text?.Text);
                }
                list.Add(sb.ToString());
                if ((list.Count & 0xFFFF) == 0) ct.ThrowIfCancellationRequested();
            }
        }
        return list;
    }

    private static void ReadSheet(WorksheetPart part, ImportedSheet info, BigBook book, List<string> shared, StyleMap styles, Action<double> progress, CancellationToken ct)
    {
        var bands = new Bands(book, info.Id);
        var sharedF = new Dictionary<uint, (string f, int c, int r)>();
        int maxR = 0, maxC = 0, estRows = 0, nextRow = 1;
        using var rd = OpenXmlReader.Create(part);
        while (rd.Read())
        {
            if (!rd.IsStartElement) continue;
            var t = rd.ElementType;
            if (t == typeof(SheetDimension))
            {
                var dim = (SheetDimension)rd.LoadCurrentElement()!;
                var refText = dim.Reference?.Value ?? "";
                var last = refText.Contains(':') ? refText[(refText.IndexOf(':') + 1)..] : refText;
                if (Addr.TryParse(last.Replace("$", ""), out _, out var er)) estRows = er;
            }
            else if (t == typeof(SheetProperties))
            {
                var sp = (SheetProperties)rd.LoadCurrentElement()!;
                if (sp.TabColor?.Rgb?.Value is string rgb) info.TabColor = StyleMap.Hex(rgb);
            }
            else if (t == typeof(Pane))
            {
                var pane = (Pane)rd.LoadCurrentElement()!;
                if (pane.State?.Value == PaneStateValues.Frozen || pane.State?.Value == PaneStateValues.FrozenSplit)
                {
                    info.FreezeCols = (int)(pane.HorizontalSplit?.Value ?? 0);
                    info.FreezeRows = (int)(pane.VerticalSplit?.Value ?? 0);
                }
            }
            else if (t == typeof(Column))
            {
                var col = (Column)rd.LoadCurrentElement()!;
                int a = (int)(col.Min?.Value ?? 1) - 1, b = Math.Min((int)(col.Max?.Value ?? 1) - 1, 16383);
                if (b - a > 2000) b = a + 2000;   // "all columns" settings
                if (col.Style?.Value is uint cst && styles.Unlocked((int)cst)) info.OpenCols.Add([a, Math.Min((int)(col.Max?.Value ?? 1) - 1, 16383)]);
                for (var c = a; c <= b; c++)
                {
                    if (col.Hidden?.Value == true) info.HiddenCols.Add(c);
                    else if (col.Width?.Value is double w && col.CustomWidth?.Value != false) { var px = Math.Round(w * 7 + 5); if (Math.Abs(px - 96) > 2) info.ColW[c.ToString(CultureInfo.InvariantCulture)] = Math.Clamp(px, 10, 1200); }
                }
            }
            else if (t == typeof(Row))
            {
                var row = (Row)rd.LoadCurrentElement()!;
                var r = (int)(row.RowIndex?.Value ?? (uint)nextRow);
                nextRow = r + 1;
                if (r > 1048576) break;
                if (row.Hidden?.Value == true) info.HiddenRows.Add(r);
                if (row.CustomHeight?.Value == true && row.Height?.Value is double h) { var px = Math.Round(h * 96 / 72); if (Math.Abs(px - 24) > 2 && px >= 8) info.RowH[r.ToString(CultureInfo.InvariantCulture)] = Math.Min(px, 400); }
                var nextCol = 0;
                foreach (var cell in row.Elements<Cell>())
                {
                    int c;
                    if (cell.CellReference?.Value is string a && Addr.TryParse(a, out var pc, out _)) c = pc; else c = nextCol;
                    nextCol = c + 1;
                    if (c > 16383) continue;
                    var json = CellJson(cell, c, r, shared, styles, sharedF);
                    if (json is null) continue;
                    bands.Add(c, r, json);
                    info.Cells++;
                    if (r > maxR) maxR = r; if (c > maxC) maxC = c;
                }
                if ((r & 1023) == 0) { ct.ThrowIfCancellationRequested(); if (estRows > 0) progress(Math.Min(1, (double)r / estRows)); }
            }
            else if (t == typeof(SheetView))
            {
                if (rd.Attributes.FirstOrDefault(a => a.LocalName == "showGridLines").Value is "0" or "false") info.Gridlines = false;
            }
            else if (t == typeof(SheetProtection))
            {
                var pr = (SheetProtection)rd.LoadCurrentElement()!;
                if (pr.Sheet?.Value == true) info.Lock = ExcelLock.FromSheet(pr);
            }
            else if (t == typeof(AutoFilter))
            {
                var af = (AutoFilter)rd.LoadCurrentElement()!;
                if (af.Reference?.Value is string fr) info.Filter = fr.Replace("$", "");
            }
            else if (t == typeof(MergeCell))
            {
                var m = (MergeCell)rd.LoadCurrentElement()!;
                if (m.Reference?.Value is string mr) info.Merges.Add(mr.Replace("$", ""));
            }
        }
        bands.Flush();
        info.Rows = Math.Max(100, maxR);
        info.Cols = Math.Max(26, maxC + 1);
        progress(1);
    }

    /// <summary>Links, notes, highlight rules and allowed values. They sit after the cells in the sheet's XML and are small,
    /// so they are read in one go once the cells are done.</summary>
    private static void ReadExtras(WorksheetPart part, ImportedSheet info, List<string?> dxfs)
    {
        try
        {
            var links = part.HyperlinkRelationships.ToDictionary(r => r.Id, r => r.Uri.ToString());
            using (var rd = OpenXmlReader.Create(part))
                while (rd.Read())
                {
                    if (!rd.IsStartElement) continue;
                    var t = rd.ElementType;
                    if (t == typeof(SheetData)) { rd.Skip(); continue; }
                    if (t == typeof(Hyperlink))
                    {
                        var h = (Hyperlink)rd.LoadCurrentElement()!;
                        var at = h.Reference?.Value?.Split(':')[0].Replace("$", "");
                        if (at is null) continue;
                        if (h.Id?.Value is string id && links.TryGetValue(id, out var url)) info.Links[at] = url;
                        else if (h.Location?.Value is string loc && loc.Length > 0) info.Links[at] = "#" + loc;
                    }
                    else if (t == typeof(ConditionalFormatting))
                    {
                        var cf = (ConditionalFormatting)rd.LoadCurrentElement()!;
                        var range = string.Join(" ", cf.SequenceOfReferences?.Items.Select(x => x.Value ?? "") ?? Array.Empty<string>()).Split(' ')[0].Replace("$", "");
                        if (range.Length == 0) continue;
                        foreach (var rule in cf.Elements<ConditionalFormattingRule>().OrderBy(r => r.Priority?.Value ?? 0)) if (RuleJson(rule, range, dxfs) is string j) info.Rules.Add(j);
                    }
                    else if (t == typeof(DataValidation))
                    {
                        var dv = (DataValidation)rd.LoadCurrentElement()!;
                        if (ValidationJson(dv) is string j) info.Validations.Add(j);
                    }
                    // newer Excel files keep lists that read another sheet in an extra block at the end
                    else if (t == typeof(DocumentFormat.OpenXml.Office2010.Excel.DataValidation))
                    {
                        var xv = (DocumentFormat.OpenXml.Office2010.Excel.DataValidation)rd.LoadCurrentElement()!;
                        var plain = new DataValidation { Type = xv.Type, Prompt = xv.Prompt, Error = xv.Error, SequenceOfReferences = new ListValue<StringValue> { InnerText = xv.ReferenceSequence?.Text ?? "" } };
                        if (xv.DataValidationForumla1?.Formula?.Text is string x1) plain.Formula1 = new Formula1(x1);
                        if (xv.DataValidationForumla2?.Formula?.Text is string x2) plain.Formula2 = new Formula2(x2);
                        if (ValidationJson(plain) is string j) info.Validations.Add(j);
                    }
                }
            if (part.WorksheetCommentsPart?.Comments is { } cm)
            {
                var authors = cm.Authors?.Elements<Author>().Select(a => a.Text).ToList() ?? new();
                foreach (var c in cm.CommentList?.Elements<Comment>() ?? Enumerable.Empty<Comment>())
                {
                    var at = c.Reference?.Value?.Replace("$", ""); if (string.IsNullOrEmpty(at)) continue;
                    var text = c.CommentText?.InnerText?.Trim() ?? ""; if (text.Length == 0) continue;
                    var by = c.AuthorId?.Value is uint ai && ai < authors.Count ? authors[(int)ai] : null;
                    // Excel puts "Author:" in front of the note's text; that is the author, not the note
                    if (by is not null && text.StartsWith(by + ":", StringComparison.Ordinal)) text = text[(by.Length + 1)..].TrimStart();
                    info.Comments[at] = "{\"text\":" + Q(text) + (by is null ? "" : ",\"by\":" + Q(by)) + "}";
                }
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException) { /* the cells matter most: extras that can't be read are left out */ }
    }

    /// <summary>The nearest of the workbook's four highlight colours to Excel's own fill.</summary>
    private static string Tone(string? argb, string fallback)
    {
        if (string.IsNullOrEmpty(argb) || argb.Length < 6) return fallback;
        var hex = argb[^6..];
        if (!int.TryParse(hex, NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var v)) return fallback;
        int r = v >> 16 & 255, g = v >> 8 & 255, b = v & 255;
        var tones = new (string n, int r, int g, int b)[] { ("red", 255, 199, 206), ("green", 198, 239, 206), ("gold", 255, 235, 156), ("blue", 189, 215, 238), ("red", 255, 0, 0), ("green", 0, 176, 80), ("gold", 255, 192, 0), ("blue", 0, 112, 192) };
        return tones.OrderBy(x => (x.r - r) * (x.r - r) + (x.g - g) * (x.g - g) + (x.b - b) * (x.b - b)).First().n;
    }

    private static string? RuleJson(ConditionalFormattingRule rule, string range, List<string?> dxfs)
    {
        var dxf = rule.FormatId?.Value is uint fi && fi < dxfs.Count ? dxfs[(int)fi] : null;
        var f = rule.Elements<Formula>().Select(x => x.Text ?? "").ToList();
        string J(string kind, string? v1, string? v2, string style) =>
            "{\"range\":" + Q(range) + ",\"kind\":" + Q(kind) + (v1 is null ? "" : ",\"value\":" + Q(v1.Trim('"'))) + (v2 is null ? "" : ",\"value2\":" + Q(v2.Trim('"'))) + ",\"style\":" + Q(style) + "}";
        var type = rule.Type?.Value;
        if (type == ConditionalFormatValues.CellIs)
        {
            var op = rule.Operator?.Value; var tone = Tone(dxf, "red");
            if (op == ConditionalFormattingOperatorValues.GreaterThan || op == ConditionalFormattingOperatorValues.GreaterThanOrEqual) return J("gt", f.ElementAtOrDefault(0), null, tone);
            if (op == ConditionalFormattingOperatorValues.LessThan || op == ConditionalFormattingOperatorValues.LessThanOrEqual) return J("lt", f.ElementAtOrDefault(0), null, tone);
            if (op == ConditionalFormattingOperatorValues.Between) return J("between", f.ElementAtOrDefault(0), f.ElementAtOrDefault(1), tone);
            if (op == ConditionalFormattingOperatorValues.Equal) return J("eq", f.ElementAtOrDefault(0), null, tone);
            return null;
        }
        if (type == ConditionalFormatValues.ContainsText) return J("text", rule.Text?.Value, null, Tone(dxf, "red"));
        if (type == ConditionalFormatValues.DuplicateValues) return J("dup", null, null, Tone(dxf, "red"));
        if (type == ConditionalFormatValues.ContainsBlanks) return J("blank", null, null, Tone(dxf, "gold"));
        if (type == ConditionalFormatValues.Top10)
            return J(rule.Bottom?.Value == true ? "bottom" : "top", (rule.Rank?.Value ?? 10).ToString(CultureInfo.InvariantCulture), null, Tone(dxf, "green"));
        if (type == ConditionalFormatValues.AboveAverage) return J(rule.AboveAverage?.Value == false ? "below" : "above", null, null, Tone(dxf, "green"));
        if (type == ConditionalFormatValues.DataBar) return J("bars", null, null, Tone(rule.GetFirstChild<DataBar>()?.GetFirstChild<Color>()?.Rgb?.Value, "green"));
        if (type == ConditionalFormatValues.ColorScale) return J("scale", null, null, "scale");
        return null;
    }

    private static string? ValidationJson(DataValidation dv)
    {
        var range = (dv.SequenceOfReferences?.Items.FirstOrDefault()?.Value ?? "").Replace("$", "");
        if (range.Length == 0) return null;
        var t = dv.Type?.Value;
        var kind = t == DataValidationValues.List ? "list" : t == DataValidationValues.Whole ? "whole" : t == DataValidationValues.Decimal ? "decimal" : t == DataValidationValues.Date ? "date" : t == DataValidationValues.TextLength ? "length" : null;
        if (kind is null) return null;
        var v1 = dv.Formula1?.Text; var v2 = dv.Formula2?.Text;
        // typed choices come in quotes; anything else is the cells (or the formula) the choices are read from
        if (kind == "list" && v1 is not null) v1 = v1.StartsWith('"') && v1.IndexOf('"', 1) == v1.Length - 1 ? v1.Trim('"') : "=" + v1;
        var msg = dv.Prompt?.Value ?? dv.Error?.Value;
        return "{\"range\":" + Q(range) + ",\"kind\":" + Q(kind) + (v1 is null ? "" : ",\"value\":" + Q(v1)) + (v2 is null ? "" : ",\"value2\":" + Q(v2)) + (msg is null ? "" : ",\"message\":" + Q(msg)) + "}";
    }

    private static string? CellJson(Cell cell, int c, int r, List<string> shared, StyleMap styles, Dictionary<uint, (string f, int c, int r)> sharedF)
    {
        var style = styles.Frag((int)(cell.StyleIndex?.Value ?? 0));
        var isDate = styles.IsDate((int)(cell.StyleIndex?.Value ?? 0));
        var raw = cell.CellValue?.Text;
        var type = cell.DataType?.Value;

        // formulas (shared ones are written once and copied with their references moved)
        string? formula = null;
        if (cell.CellFormula is CellFormula cf)
        {
            var text = cf.Text;
            if (cf.FormulaType?.Value == CellFormulaValues.Shared && cf.SharedIndex?.Value is uint idx)
            {
                if (!string.IsNullOrEmpty(text)) sharedF[idx] = (text, c, r);
                else if (sharedF.TryGetValue(idx, out var master)) text = FormulaRefs.Shift("=" + master.f, c - master.c, r - master.r)[1..];
            }
            if (!string.IsNullOrEmpty(text)) formula = "=" + text;
        }

        string? cv = null, input;
        if (type == CellValues.SharedString)
        {
            var s = int.TryParse(raw, out var i) && i >= 0 && i < shared.Count ? shared[i] : "";
            input = TextInput(s); cv = Q(s);
        }
        else if (type == CellValues.InlineString)
        {
            var s = cell.InlineString?.InnerText ?? "";
            input = TextInput(s); cv = Q(s);
        }
        else if (type == CellValues.String) { input = TextInput(raw ?? ""); cv = Q(raw ?? ""); }
        else if (type == CellValues.Boolean) { var b = raw == "1" || string.Equals(raw, "true", StringComparison.OrdinalIgnoreCase); input = b ? "TRUE" : "FALSE"; cv = b ? "true" : "false"; }
        else if (type == CellValues.Error) { input = raw ?? "#N/A"; cv = Q(raw ?? "#N/A"); }
        else if (type == CellValues.Date && DateTime.TryParse(raw, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out var dt))
        {
            var serial = dt.ToOADate().ToString("R", CultureInfo.InvariantCulture);
            input = serial; cv = serial;
            if (!isDate) style = style.Length > 0 ? style + ",\"format\":\"date\"" : "\"format\":\"date\"";
        }
        else
        {
            if (string.IsNullOrEmpty(raw)) { input = ""; }
            else if (double.TryParse(raw, NumberStyles.Float, CultureInfo.InvariantCulture, out var d)) { input = d.ToString("R", CultureInfo.InvariantCulture); cv = input; }
            else { input = TextInput(raw); cv = Q(raw); }
        }
        if (formula is not null) return Cell(formula, style, cv);
        if (input.Length == 0 && style.Length == 0) return null;
        return Cell(input, style, null);
    }

    // ------------------------------------------------------------ styles

    /// <summary>Turns the file's cell formats (cellXfs) into the browser's cell properties, worked out once per format.</summary>
    private sealed class StyleMap
    {
        private readonly string[] _frag;
        private readonly bool[] _date;
        private readonly bool[] _open;
        public StyleMap(WorkbookPart wb)
        {
            var ss = wb.WorkbookStylesPart?.Stylesheet;
            var theme = ThemeColors(wb);
            var xfs = ss?.CellFormats?.Elements<CellFormat>().ToList() ?? new();
            var fonts = ss?.Fonts?.Elements<Font>().ToList() ?? new();
            var fills = ss?.Fills?.Elements<Fill>().ToList() ?? new();
            var borders = ss?.Borders?.Elements<Border>().ToList() ?? new();
            var codes = ss?.NumberingFormats?.Elements<NumberingFormat>().ToDictionary(n => (int)(n.NumberFormatId?.Value ?? 0), n => n.FormatCode?.Value ?? "") ?? new();
            _frag = new string[xfs.Count]; _date = new bool[xfs.Count]; _open = new bool[xfs.Count];
            for (var i = 0; i < xfs.Count; i++)
            {
                var xf = xfs[i]; var parts = new List<string>();
                var fid = (int)(xf.FontId?.Value ?? 0);
                if (fid > 0 || fonts.Count > 0) if (fid < fonts.Count) FontParts(fonts[fid], theme, parts);
                var fl = (int)(xf.FillId?.Value ?? 0);
                if (fl >= 2 && fl < fills.Count && fills[fl].PatternFill is PatternFill pf && pf.PatternType?.Value != PatternValues.None)
                    if (Color(pf.ForegroundColor, theme) is string fc) parts.Add("\"fill\":" + Q(fc));
                var bd = (int)(xf.BorderId?.Value ?? 0);
                if (bd > 0 && bd < borders.Count && BorderCode(borders[bd]) is string bc) parts.Add("\"border\":" + Q(bc));
                if (xf.Alignment is Alignment al)
                {
                    var h = al.Horizontal?.Value;
                    if (h == HorizontalAlignmentValues.Center || h == HorizontalAlignmentValues.CenterContinuous) parts.Add("\"align\":\"center\"");
                    else if (h == HorizontalAlignmentValues.Right) parts.Add("\"align\":\"right\"");
                    else if (h == HorizontalAlignmentValues.Left) parts.Add("\"align\":\"left\"");
                    var v = al.Vertical?.Value;
                    if (v == VerticalAlignmentValues.Top) parts.Add("\"valign\":\"top\"");
                    else if (v == VerticalAlignmentValues.Center) parts.Add("\"valign\":\"middle\"");
                    if (al.WrapText?.Value == true) parts.Add("\"wrap\":true");
                    if (al.Indent?.Value is uint ind && ind > 0) parts.Add("\"indent\":" + ind);
                    if (al.TextRotation?.Value is uint rot && rot > 0) parts.Add("\"rot\":" + (rot == 255 ? 255 : rot <= 90 ? (int)rot : -(int)(rot - 90)));
                }
                if (xf.Protection?.Locked?.Value == false) { parts.Add("\"unlocked\":true"); _open[i] = true; }
                var nf = (int)(xf.NumberFormatId?.Value ?? 0);
                var (fmtParts, isDate) = NumberFormat(nf, codes.TryGetValue(nf, out var code) ? code : null);
                parts.AddRange(fmtParts); _date[i] = isDate;
                _frag[i] = string.Join(",", parts);
            }
        }
        public string Frag(int i) => i >= 0 && i < _frag.Length ? _frag[i] : "";
        public bool Unlocked(int i) => i >= 0 && i < _open.Length && _open[i];
        public bool IsDate(int i) => i >= 0 && i < _date.Length && _date[i];

        private static void FontParts(Font f, string[] theme, List<string> parts)
        {
            if (f.Bold is not null && f.Bold.Val?.Value != false) parts.Add("\"bold\":true");
            if (f.Italic is not null && f.Italic.Val?.Value != false) parts.Add("\"italic\":true");
            if (f.Underline is not null && f.Underline.Val?.Value != UnderlineValues.None) parts.Add("\"underline\":true");
            if (f.Strike is not null && f.Strike.Val?.Value != false) parts.Add("\"strike\":true");
            var name = f.FontName?.Val?.Value;
            if (!string.IsNullOrEmpty(name) && name is not ("Calibri" or "Aptos Narrow" or "Aptos")) parts.Add("\"font\":" + Q(name));
            if (f.FontSize?.Val?.Value is double sz && Math.Abs(sz - 11) > 0.01) parts.Add("\"size\":" + sz.ToString(CultureInfo.InvariantCulture));
            if (f.Color is not null && Color(f.Color, theme) is string c && c != "#000000") parts.Add("\"color\":" + Q(c));
        }

        private static string? BorderCode(Border b)
        {
            var sb = new StringBuilder();
            void One(BorderPropertiesType? p, char thin)
            {
                var st = p?.Style?.Value; if (st is null || st == BorderStyleValues.None) return;
                sb.Append(st == BorderStyleValues.Medium || st == BorderStyleValues.Thick || st == BorderStyleValues.Double ? char.ToUpperInvariant(thin) : thin);
            }
            One(b.TopBorder, 't'); One(b.RightBorder, 'r'); One(b.BottomBorder, 'b'); One(b.LeftBorder, 'l');
            return sb.Length > 0 ? sb.ToString() : null;
        }

        private static (List<string>, bool) NumberFormat(int id, string? code)
        {
            var p = new List<string>();
            switch (id)
            {
                case 0: return (p, false);
                case 1: p.Add("\"format\":\"number\""); p.Add("\"decimals\":0"); return (p, false);
                case 2: p.Add("\"format\":\"number\""); p.Add("\"decimals\":2"); return (p, false);
                case 3: case 37: case 38: p.Add("\"format\":\"comma\""); p.Add("\"decimals\":0"); return (p, false);
                case 4: case 39: case 40: p.Add("\"format\":\"comma\""); p.Add("\"decimals\":2"); return (p, false);
                case 5: case 6: case 7: case 8: case 41: case 42: case 43: p.Add("\"format\":\"currency\""); return (p, false);
                case 44: p.Add("\"format\":\"accounting\""); return (p, false);
                case 9: p.Add("\"format\":\"percent\""); p.Add("\"decimals\":0"); return (p, false);
                case 10: p.Add("\"format\":\"percent\""); p.Add("\"decimals\":2"); return (p, false);
                case 11: case 48: p.Add("\"format\":\"scientific\""); return (p, false);
                case 12: case 13: p.Add("\"format\":\"fraction\""); return (p, false);
                case 14: p.Add("\"format\":\"date\""); return (p, true);
                case 49: p.Add("\"format\":\"text\""); return (p, false);
            }
            var builtIn = id switch { 15 => "d-mmm-yy", 16 => "d-mmm", 17 => "mmm-yy", 18 => "h:mm AM/PM", 19 => "h:mm:ss AM/PM", 20 => "h:mm", 21 => "h:mm:ss", 22 => "dd/mm/yyyy h:mm", 45 => "mm:ss", 46 => "[h]:mm:ss", 47 => "mm:ss.0", _ => null };
            code ??= builtIn;
            if (string.IsNullOrEmpty(code) || code.Equals("General", StringComparison.OrdinalIgnoreCase)) return (p, false);
            if (code == "@") { p.Add("\"format\":\"text\""); return (p, false); }
            var bare = Regex.Replace(code, "\"[^\"]*\"|\\[[^\\]]*\\]|\\\\.", "");
            var isDate = Regex.IsMatch(bare, "[dmyhs]", RegexOptions.IgnoreCase) && !bare.Contains('0') && !bare.Contains('#');
            p.Add("\"format\":\"custom\""); p.Add("\"code\":" + Q(code));
            return (p, isDate);
        }

        private static string[] ThemeColors(WorkbookPart wb)
        {
            // fallback: a neutral scheme used only when the file has no theme
            var cols = new[] { "#FFFFFF", "#000000", "#E7E6E6", "#44546A", "#4472C4", "#ED7D31", "#A5A5A5", "#FFC000", "#5B9BD5", "#70AD47", "#0563C1", "#954F72" };
            var cs = wb.ThemePart?.Theme?.ThemeElements?.ColorScheme;
            if (cs is null) return cols;
            string? C(A.Color2Type? x) => x?.RgbColorModelHex?.Val?.Value is string h ? "#" + h : x?.SystemColor?.LastColor?.Value is string l ? "#" + l : null;
            // theme index order in cell colours: lt1, dk1, lt2, dk2, accent1..6, hlink, folHlink
            var list = new[] { C(cs.Light1Color), C(cs.Dark1Color), C(cs.Light2Color), C(cs.Dark2Color), C(cs.Accent1Color), C(cs.Accent2Color), C(cs.Accent3Color), C(cs.Accent4Color), C(cs.Accent5Color), C(cs.Accent6Color), C(cs.Hyperlink), C(cs.FollowedHyperlinkColor) };
            for (var i = 0; i < cols.Length; i++) if (list[i] is string s) cols[i] = s;
            return cols;
        }

        private static string? Color(ColorType? c, string[] theme)
        {
            if (c is null || c.Auto?.Value == true) return null;
            string? hex = null;
            if (c.Rgb?.Value is string rgb) hex = Hex(rgb);
            else if (c.Theme?.Value is uint t && t < theme.Length) hex = theme[t];
            else if (c.Indexed?.Value is uint ix) hex = ix switch { 2 or 10 => "#FF0000", 3 or 11 => "#00FF00", 4 or 12 => "#0000FF", 5 or 13 => "#FFFF00", 1 or 8 => "#000000", 0 or 9 => "#FFFFFF", 22 => "#C0C0C0", 23 => "#808080", _ => null };
            if (hex is null) return null;
            if (c.Tint?.Value is double tint && Math.Abs(tint) > 0.001) hex = Tint(hex, tint);
            return hex;
        }

        public static string? HexPublic(string argb) => Hex(argb);
        public static string Hex(string argb) => "#" + (argb.Length == 8 ? argb[2..] : argb).ToUpperInvariant();

        private static string Tint(string hex, double tint)
        {
            int r = Convert.ToInt32(hex.Substring(1, 2), 16), g = Convert.ToInt32(hex.Substring(3, 2), 16), b = Convert.ToInt32(hex.Substring(5, 2), 16);
            double R = r / 255.0, G = g / 255.0, B = b / 255.0, max = Math.Max(R, Math.Max(G, B)), min = Math.Min(R, Math.Min(G, B)), l = (max + min) / 2, h = 0, s = 0;
            if (max != min)
            {
                var d = max - min; s = l > .5 ? d / (2 - max - min) : d / (max + min);
                h = max == R ? (G - B) / d + (G < B ? 6 : 0) : max == G ? (B - R) / d + 2 : (R - G) / d + 4; h /= 6;
            }
            l = tint < 0 ? l * (1 + tint) : l * (1 - tint) + tint;
            double Hue(double p, double q, double t) { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6.0 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3.0 ? p + (q - p) * (2 / 3.0 - t) * 6 : p; }
            double q2 = l < .5 ? l * (1 + s) : l + s - l * s, p2 = 2 * l - q2;
            var (r2, g2, b2) = s == 0 ? (l, l, l) : (Hue(p2, q2, h + 1 / 3.0), Hue(p2, q2, h), Hue(p2, q2, h - 1 / 3.0));
            return "#" + ((int)Math.Round(r2 * 255)).ToString("X2") + ((int)Math.Round(g2 * 255)).ToString("X2") + ((int)Math.Round(b2 * 255)).ToString("X2");
        }
    }

    // ------------------------------------------------------------ .csv / .txt

    public static List<ImportedSheet> ReadCsv(string path, string name, BigBook book, Action<double>? progress, CancellationToken ct)
    {
        var info = new ImportedSheet { Id = "s0", Name = string.IsNullOrWhiteSpace(name) ? "Sheet1" : name[..Math.Min(31, name.Length)] };
        var bands = new Bands(book, info.Id);
        using var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read, 1 << 16);
        long total = Math.Max(1, fs.Length);
        using var sr = new StreamReader(fs, Encoding.UTF8, detectEncodingFromByteOrderMarks: true, 1 << 16);
        // the separator: whichever of , ; tab | appears most in the first line
        var first = sr.ReadLine() ?? "";
        var sep = new[] { ',', ';', '\t', '|' }.OrderByDescending(ch => first.Count(x => x == ch)).First();
        fs.Position = 0; sr.DiscardBufferedData();
        int r = 0, maxC = 0;
        var field = new StringBuilder(); var row = new List<string>();
        bool inQ = false; int ch2;
        void EndRow()
        {
            r++;
            for (var c = 0; c < row.Count && c < 16384; c++)
            {
                var v = row[c]; if (v.Length == 0) continue;
                var input = double.TryParse(v, NumberStyles.Float, CultureInfo.InvariantCulture, out var d) ? d.ToString("R", CultureInfo.InvariantCulture)
                    : v[0] == '=' ? "'" + v : v;
                bands.Add(c, r, "{\"input\":" + Q(input) + "}");
                info.Cells++; if (c > maxC) maxC = c;
            }
            row.Clear();
            if ((r & 4095) == 0) { ct.ThrowIfCancellationRequested(); progress?.Invoke((double)fs.Position / total); }
        }
        while ((ch2 = sr.Read()) >= 0 && r < 1048576)
        {
            var ch = (char)ch2;
            if (inQ)
            {
                if (ch == '"') { if (sr.Peek() == '"') { field.Append('"'); sr.Read(); } else inQ = false; }
                else field.Append(ch);
            }
            else if (ch == '"' && field.Length == 0) inQ = true;
            else if (ch == sep) { row.Add(field.ToString()); field.Clear(); }
            else if (ch == '\n') { row.Add(field.ToString()); field.Clear(); EndRow(); }
            else if (ch != '\r') field.Append(ch);
        }
        if (field.Length > 0 || row.Count > 0) { row.Add(field.ToString()); EndRow(); }
        bands.Flush();
        info.Rows = Math.Max(100, r); info.Cols = Math.Max(26, maxC + 1);
        progress?.Invoke(1);
        return new List<ImportedSheet> { info };
    }
}
