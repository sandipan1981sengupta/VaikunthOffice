using System.Globalization;
using System.Text.RegularExpressions;
using ClosedXML.Excel;
using Vaikunth.DtoLibrary;

namespace Vaikunth.HrishikeshaWorkbook.Export;

/// <summary>
/// Hrishikesha Workbook → Microsoft Excel (.xlsx). Every sheet with its values and live formulas, fonts, fills, borders,
/// alignment, number formats, merged cells, column widths and row heights, hidden rows and columns, frozen panes,
/// comments, links, tables, filters, highlight rules, allowed values, pictures, page setup and defined names.
/// With the browser's export details (sheet.Xport): native Excel charts linked to their cells, shapes and text boxes,
/// PivotTables, custom margins, scale and page breaks, and pictures of objects Excel has no native form for.
/// </summary>
public static partial class XlsxExport
{
    [GeneratedRegex(@"^[A-Z]{1,3}[1-9][0-9]{0,6}$")]
    private static partial Regex Address();

    [GeneratedRegex(@"^[A-Z]{1,3}[1-9][0-9]{0,6}(:[A-Z]{1,3}[1-9][0-9]{0,6})?$")]
    private static partial Regex RangeRx();

    /// <summary>Functions Excel stores with the _xlfn. prefix (newer than Excel 2007).</summary>
    [GeneratedRegex(@"(?<![A-Za-z0-9_.])(CONCAT|TEXTJOIN|IFS|SWITCH|XLOOKUP|XMATCH|MAXIFS|MINIFS|IFNA|LET|LAMBDA|MAP|REDUCE|SCAN|BYROW|BYCOL|MAKEARRAY|ISOMITTED|SEQUENCE|RANDARRAY|UNIQUE|SORTBY|TEXTBEFORE|TEXTAFTER|TEXTSPLIT|VSTACK|HSTACK|TOCOL|TOROW|WRAPROWS|WRAPCOLS|TAKE|DROP|CHOOSEROWS|CHOOSECOLS|EXPAND|ARRAYTOTEXT|VALUETOTEXT|GROUPBY|PIVOTBY|PERCENTOF|TRIMRANGE|STDEV\.S|STDEV\.P|VAR\.S|VAR\.P|MODE\.SNGL|MODE\.MULT|NORM\.DIST|NORM\.INV|NORM\.S\.DIST|NORM\.S\.INV|T\.DIST|T\.DIST\.2T|T\.DIST\.RT|T\.INV|T\.INV\.2T|T\.TEST|F\.DIST|F\.DIST\.RT|F\.INV|F\.INV\.RT|F\.TEST|CHISQ\.DIST|CHISQ\.DIST\.RT|CHISQ\.INV|CHISQ\.INV\.RT|CHISQ\.TEST|BINOM\.DIST|BINOM\.INV|BINOM\.DIST\.RANGE|NEGBINOM\.DIST|HYPGEOM\.DIST|POISSON\.DIST|EXPON\.DIST|GAMMA\.DIST|GAMMA\.INV|GAMMA|GAMMALN\.PRECISE|BETA\.DIST|BETA\.INV|LOGNORM\.DIST|LOGNORM\.INV|WEIBULL\.DIST|PERCENTILE\.INC|PERCENTILE\.EXC|QUARTILE\.INC|QUARTILE\.EXC|RANK\.EQ|RANK\.AVG|CONFIDENCE\.NORM|CONFIDENCE\.T|COVARIANCE\.P|COVARIANCE\.S|Z\.TEST|PHI|GAUSS|CEILING\.MATH|CEILING\.PRECISE|FLOOR\.MATH|FLOOR\.PRECISE|ISO\.CEILING|ERF\.PRECISE|ERFC\.PRECISE|COT|COTH|CSC|CSCH|SEC|SECH|ACOT|ACOTH|ARABIC|BASE|DECIMAL|BITAND|BITOR|BITXOR|BITLSHIFT|BITRSHIFT|COMBINA|PERMUTATIONA|DAYS|ISOWEEKNUM|ISFORMULA|FORMULATEXT|SHEET|SHEETS|NUMBERVALUE|UNICHAR|UNICODE|ENCODEURL|XOR|IFNA|AGGREGATE|DBCS|PDURATION|RRI|STOCKHISTORY|IMCOSH|IMSINH|IMTAN|IMCOT|IMCSC|IMCSCH|IMSEC|IMSECH)\(", RegexOptions.IgnoreCase)]
    private static partial Regex NewFunctions();

    /// <summary>Excel 365 functions that also carry the _xlws. prefix.</summary>
    [GeneratedRegex(@"(?<![A-Za-z0-9_.])(FILTER|SORT)\(", RegexOptions.IgnoreCase)]
    private static partial Regex WsFunctions();

    [GeneratedRegex(@"^(\d{4})-(\d{1,2})-(\d{1,2})$")]
    private static partial Regex IsoDate();

    [GeneratedRegex(@"^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$")]
    private static partial Regex DmyDate();

    public static byte[] Build(WorkbookContent book, string title)
    {
        using var wb = new XLWorkbook();
        wb.Properties.Title = title;
        wb.Properties.Author = "Vaikunth Desk · Hrishikesha Workbook";
        var used = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var sheets = book.Sheets.Count == 0 ? [new SheetDto()] : book.Sheets;
        var names = new List<string>();

        foreach (var sheet in sheets)
        {
            var ws = wb.Worksheets.Add(SheetName(sheet.Name, used));
            names.Add(ws.Name);
            ws.Style.Font.FontName = "Calibri";
            ws.Style.Font.FontSize = 11;
            WriteSheet(ws, sheet);
        }
        if (sheets.Any(s => !s.HiddenSheet))
            for (var i = 0; i < sheets.Count; i++) if (sheets[i].HiddenSheet) wb.Worksheet(names[i]).Visibility = XLWorksheetVisibility.Hidden;
        for (var i = 0; i < sheets.Count; i++)
            foreach (var pv in sheets[i].Xport?.Pivots ?? new()) AddPivot(wb, wb.Worksheet(names[i]), names, pv);

        foreach (var (name, refersTo) in book.Names ?? new())
        {
            if (string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(refersTo)) continue;
            try { wb.DefinedNames.Add(name, refersTo); } catch (Exception) { /* a name Excel doesn't accept is left out */ }
        }

        // Excel works out every formula when the file opens; store the answers too for viewers that don't calculate
        wb.FullCalculationOnLoad = true;
        try { wb.RecalculateAllFormulas(); } catch (Exception) { /* Excel will calculate on open */ }

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        // charts, shapes and pictures go into the drawing parts with the Open XML SDK (ClosedXML has no charts)
        if (sheets.Any(s => s.Xport is { } x && (x.Charts.Count > 0 || x.Shapes.Count > 0 || x.Pics.Count > 0 || x.Slicers.Count > 0)))
        {
            try { XlsxDrawings.Add(ms, sheets, names); }
            catch (Exception ex) { Console.Error.WriteLine("xlsx drawings left out: " + ex); ms.SetLength(0); wb.SaveAs(ms); }   // never lose the download over a drawing: send it without them
        }
        // passwords and permissions of protected sheets, as they were in the file that was opened
        if (sheets.Any(s => s.Protected) || BookLocked(book))
        {
            try { ExcelLock.Apply(ms, sheets, names, book); }
            catch (Exception ex) { Console.Error.WriteLine("xlsx protection left out: " + ex); throw new InvalidOperationException("The protected copy couldn't be made."); }   // never hand out an unprotected copy without saying so
        }
        return ms.ToArray();
    }

    private static bool BookLocked(WorkbookContent b) => b.Meta is { ValueKind: System.Text.Json.JsonValueKind.Object } m && m.TryGetProperty("structure", out var x) && x.ValueKind == System.Text.Json.JsonValueKind.True;

    private static void WriteSheet(IXLWorksheet ws, SheetDto sheet)
    {
        // sizes (pixels → Excel units: width ≈ px / 7, height in points = px × 0.75)
        ws.ColumnWidth = 13;          // the grid's 96 px columns
        ws.RowHeight = 18;            // and 24 px rows, so objects sit over the same cells as on screen
        foreach (var (k, px) in sheet.ColW ?? new())
            if (int.TryParse(k, out var c) && c >= 0 && c < 16384 && px > 0) ws.Column(c + 1).Width = Math.Round(Math.Max(1, (px - 5) / 7.0), 2);
        foreach (var (k, px) in sheet.RowH ?? new())
            if (int.TryParse(k, out var r) && r >= 1 && r <= 1048576 && px > 0) ws.Row(r).Height = Math.Round(px * 0.75, 2);
        foreach (var r in sheet.HiddenRows ?? new()) if (r >= 1 && r <= 1048576) ws.Row(r).Hide();
        foreach (var oc in sheet.OpenCols ?? new()) if (oc is [>= 0, < 16384] && oc[0] <= oc[1]) ws.Columns(oc[0] + 1, oc[1] + 1).Style.Protection.Locked = false;
        foreach (var c in sheet.HiddenCols ?? new()) if (c >= 0 && c < 16384) ws.Column(c + 1).Hide();

        foreach (var (key, cell) in sheet.Cells)
        {
            var address = key.Trim().ToUpperInvariant();
            if (!Address().IsMatch(address) || cell is null) continue;
            WriteCell(ws.Cell(address), cell);
        }

        foreach (var m in sheet.Merges ?? new())
            if (IsRange(m)) try { ws.Range(m).Merge(); } catch (Exception) { }

        foreach (var (a, note) in sheet.Comments ?? new())
        {
            if (!Address().IsMatch(a) || string.IsNullOrWhiteSpace(note?.Text)) continue;
            var cm = ws.Cell(a).CreateComment();
            cm.Author = note.By ?? "Vaikunth Desk";
            if (!string.IsNullOrEmpty(note.By)) cm.AddSignature();
            cm.AddText(note.Text);
        }

        // tables first; a separate filter only when it isn't a table's own
        var tableRanges = new List<string>();
        var tableNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var t in sheet.Tables ?? new())
        {
            if (!IsRange(t.Range)) continue;
            try
            {
                var rng = ws.Range(t.Range);
                if (rng.RowCount() < 2) continue;
                var name = Regex.Replace(t.Name ?? "Table", @"[^A-Za-z0-9_]", "");
                if (name.Length == 0 || !char.IsLetter(name[0])) name = "Table" + name;
                for (var i = 2; !tableNames.Add(name); i++) name = (t.Name ?? "Table") + i;
                var table = rng.CreateTable(name);
                table.Theme = TableTheme(t.Style) ?? t.Style switch
                {
                    "blue" => XLTableTheme.TableStyleMedium2,
                    "gold" => XLTableTheme.TableStyleMedium5,
                    "grey" => XLTableTheme.TableStyleMedium4,
                    "rose" => XLTableTheme.TableStyleMedium3,
                    "plain" => XLTableTheme.TableStyleLight1,
                    _ => XLTableTheme.TableStyleMedium7
                };
                table.ShowRowStripes = t.Banded;
                // a slicer's picks become the table's filter, so the slicer in Excel shows the same buttons pressed
                foreach (var sl in sheet.Xport?.Slicers ?? new())
                {
                    if (sl.Pivot != null || sl.Sel is not { Count: > 0 } || !string.Equals(sl.Table, t.Name, StringComparison.Ordinal)) continue;
                    var field = table.Fields.FirstOrDefault(f => string.Equals(f.Name, sl.Field, StringComparison.OrdinalIgnoreCase));
                    if (field is null) continue;
                    var fc = table.AutoFilter.Column(field.Index + 1);
                    foreach (var v in sl.Sel) fc.AddFilter(v);
                    table.AutoFilter.Reapply();
                }
                tableRanges.Add(t.Range);
            }
            catch (Exception) { /* headings Excel can't use (empty or repeated): keep the cells as they are */ }
        }
        if (IsRange(sheet.Filter) && !tableRanges.Contains(sheet.Filter!, StringComparer.OrdinalIgnoreCase))
            try { ws.Range(sheet.Filter).SetAutoFilter(); } catch (Exception) { }

        foreach (var rule in sheet.Rules ?? new()) AddRule(ws, rule);
        foreach (var v in sheet.Validations ?? new()) AddValidation(ws, v);

        foreach (var im in sheet.Images ?? new()) AddPicture(ws, im.Src, im.X, im.Y, im.W, im.H);
        if (!string.IsNullOrEmpty(sheet.Ink)) AddPicture(ws, sheet.Ink, 0, 0, 0, 0);

        if (sheet.FreezeRows > 0 || sheet.FreezeCols > 0) ws.SheetView.Freeze(Math.Max(0, sheet.FreezeRows), Math.Max(0, sheet.FreezeCols));
        if (Color(sheet.TabColor) is XLColor tab) ws.SetTabColor(tab);
        ws.ShowGridLines = sheet.Gridlines;
        ws.ShowRowColHeaders = sheet.Headings;

        var p = sheet.Page ?? new SheetPageDto();
        ws.PageSetup.PageOrientation = p.Orientation == "landscape" ? XLPageOrientation.Landscape : XLPageOrientation.Portrait;
        var paper = sheet.Xport?.Paper ?? p.Size;
        ws.PageSetup.PaperSize = paper switch
        {
            "A3" => XLPaperSize.A3Paper, "A5" => XLPaperSize.A5Paper, "A6" => (XLPaperSize)70, "Letter" => XLPaperSize.LetterPaper, "Legal" => XLPaperSize.LegalPaper,
            "Tabloid" => XLPaperSize.TabloidPaper, "Executive" => XLPaperSize.ExecutivePaper, "Statement" => XLPaperSize.StatementPaper, "Folio" => XLPaperSize.FolioPaper,
            "B4 (JIS)" => XLPaperSize.B4Paper, "B5 (JIS)" => XLPaperSize.B5Paper, "Envelope DL" => XLPaperSize.DlEnvelope, "Envelope C5" => XLPaperSize.C5Envelope,
            "Envelope #10" => XLPaperSize.No10Envelope, "Index card" => (XLPaperSize)70,
            _ => XLPaperSize.A4Paper
        };
        if (sheet.Xport?.Margins is { } mg)
        {
            double M(string k, double d) => mg.TryGetValue(k, out var v) && v >= 0 && v < 30 ? v / 2.54 : d / 2.54;
            ws.PageSetup.Margins.Top = M("t", 1.91); ws.PageSetup.Margins.Bottom = M("b", 1.91);
            ws.PageSetup.Margins.Left = M("l", 1.78); ws.PageSetup.Margins.Right = M("r", 1.78);
            ws.PageSetup.Margins.Header = M("h", .76); ws.PageSetup.Margins.Footer = M("f", .76);
        }
        else
        {
            var (tb, lr) = p.Margins switch { "narrow" => (1.3, 1.3), "wide" => (2.5, 2.5), _ => (1.9, 1.8) };
            ws.PageSetup.Margins.Top = ws.PageSetup.Margins.Bottom = tb / 2.54;
            ws.PageSetup.Margins.Left = ws.PageSetup.Margins.Right = lr / 2.54;
        }
        if (sheet.Xport?.Scale is int sc && sc is >= 10 and <= 400 && sc != 100 && p.Fit is not ("width" or "page")) ws.PageSetup.Scale = sc;
        foreach (var br in sheet.Xport?.Breaks ?? new()) if (br > 1 && br <= 1048576) ws.PageSetup.AddHorizontalPageBreak(br - 1);
        if (IsRange(p.PrintArea)) ws.PageSetup.PrintAreas.Add(p.PrintArea);
        ws.PageSetup.ShowGridlines = p.PrintGridlines;
        ws.PageSetup.ShowRowAndColumnHeadings = p.PrintHeadings;
        if (p.RepeatHeader) ws.PageSetup.SetRowsToRepeatAtTop(1, 1);
        if (p.Fit == "width") ws.PageSetup.FitToPages(1, 0);
        else if (p.Fit == "page") ws.PageSetup.FitToPages(1, 1);

        if (sheet.Protected) ws.Protect();
    }

    private static void WriteCell(IXLCell x, CellDto cell)
    {
        var input = cell.Input ?? "";
        var fmt = cell.Format;
        if (cell.Unlocked == true) x.Style.Protection.Locked = false;

        if (input.StartsWith('=') && input.Length > 1 && fmt != "text")
        {
            var f = input[1..];
            if (f.TrimStart().StartsWith("SPARKLINE(", StringComparison.OrdinalIgnoreCase)) { }    // a browser-only chart: the cell stays empty
            else x.FormulaA1 = ExcelFormula(f);
        }
        else if (fmt == "text" || input.StartsWith('\'')) x.Value = input.StartsWith('\'') ? input[1..] : input;
        else if (input.Length > 0)
        {
            var t = input.Trim();
            var plain = t.TrimStart('₹', '$').Trim().Replace(",", "");
            if (double.TryParse(plain, NumberStyles.Float, CultureInfo.InvariantCulture, out var number) && !t.EndsWith('%'))
            {
                x.Value = number;
                if (fmt is null && t.StartsWith('₹')) fmt = "currency";
            }
            else if (t.EndsWith('%') && double.TryParse(plain[..^1], NumberStyles.Float, CultureInfo.InvariantCulture, out var pct))
            {
                x.Value = pct / 100;
                fmt ??= "percent";
            }
            else if (IsoDate().Match(t) is { Success: true } iso && TryDate(iso, 1, 2, 3, out var d1)) { x.Value = d1; fmt ??= "date"; }
            else if (DmyDate().Match(t) is { Success: true } dmy && TryDate(dmy, 3, 2, 1, out var d2)) { x.Value = d2; fmt ??= "date"; }
            else if (t.Equals("TRUE", StringComparison.OrdinalIgnoreCase) || t.Equals("FALSE", StringComparison.OrdinalIgnoreCase)) x.Value = t.Equals("TRUE", StringComparison.OrdinalIgnoreCase);
            else x.Value = input;
        }

        var st = x.Style;
        if (cell.Bold) st.Font.Bold = true;
        if (cell.Italic) st.Font.Italic = true;
        if (cell.Underline) st.Font.Underline = XLFontUnderlineValues.Single;
        if (cell.Strike) st.Font.Strikethrough = true;
        if (!string.IsNullOrWhiteSpace(cell.Font) && cell.Font != "Inter") st.Font.FontName = cell.Font;
        if (cell.Size is > 1 and < 410) st.Font.FontSize = cell.Size.Value;
        if (Color(cell.Fill) is XLColor fill) st.Fill.BackgroundColor = fill;
        if (Color(cell.Color) is XLColor ink) st.Font.FontColor = ink;
        st.Alignment.Horizontal = cell.Align switch
        {
            "center" => XLAlignmentHorizontalValues.Center,
            "right" => XLAlignmentHorizontalValues.Right,
            "left" => XLAlignmentHorizontalValues.Left,
            _ => XLAlignmentHorizontalValues.General
        };
        st.Alignment.Vertical = cell.VAlign switch
        {
            "top" => XLAlignmentVerticalValues.Top,
            "middle" => XLAlignmentVerticalValues.Center,
            _ => XLAlignmentVerticalValues.Bottom
        };
        if (cell.Wrap) st.Alignment.WrapText = true;
        if (cell.Indent > 0) st.Alignment.Indent = Math.Min(15, cell.Indent);
        // Excel: 1..90 counterclockwise, 91..180 clockwise (90 + degrees), 255 stacked
        if (cell.Rot == 255) st.Alignment.TextRotation = 255;
        else if (cell.Rot > 0) st.Alignment.TextRotation = Math.Min(90, cell.Rot);
        else if (cell.Rot < 0) st.Alignment.TextRotation = 90 + Math.Min(90, -cell.Rot);
        var nf = fmt == "custom" && !string.IsNullOrWhiteSpace(cell.Code) ? cell.Code : NumberFormat(fmt, cell.Decimals);
        if (nf is not null) st.NumberFormat.Format = nf;
        if (!string.IsNullOrEmpty(cell.Border)) Borders(st, cell.Border);
        if (!string.IsNullOrWhiteSpace(cell.Link))
        {
            var link = cell.Link.Trim();
            try
            {
                if (link.StartsWith('#')) x.SetHyperlink(new XLHyperlink(link[1..]));
                else if (Uri.TryCreate(link, UriKind.Absolute, out var uri) && (uri.Scheme is "http" or "https" or "mailto")) x.SetHyperlink(new XLHyperlink(uri));
            }
            catch (Exception) { }
        }
    }

    /// <summary>Our formula text → what Excel stores: _xlfn. before newer functions, _xlfn._xlws. before FILTER and SORT,
    /// and _xlpm. before the parameter names of LAMBDA and LET.</summary>
    public static string ExcelFormula(string f)
    {
        var names = ParamNames(f);
        if (names.Count > 0)
        {
            var sb = new System.Text.StringBuilder();
            var inStr = false;
            for (var i = 0; i < f.Length;)
            {
                var ch = f[i];
                if (ch == '"') { inStr = !inStr; sb.Append(ch); i++; continue; }
                if (!inStr && (char.IsLetter(ch) || ch == '_') && (i == 0 || !(char.IsLetterOrDigit(f[i - 1]) || f[i - 1] is '_' or '.' or '!' or '$' or '\'')))
                {
                    var j = i; while (j < f.Length && (char.IsLetterOrDigit(f[j]) || f[j] is '_' or '.')) j++;
                    var w = f[i..j];
                    var after = j < f.Length ? f[j] : ' ';
                    if (names.Contains(w) && after != '!') { sb.Append("_xlpm.").Append(w); i = j; continue; }
                    sb.Append(w); i = j; continue;
                }
                sb.Append(ch); i++;
            }
            f = sb.ToString();
        }
        f = WsFunctions().Replace(f, m => "_xlfn._xlws." + m.Groups[1].Value.ToUpperInvariant() + "(");
        return NewFunctions().Replace(f, m => "_xlfn." + m.Groups[1].Value.ToUpperInvariant() + "(");
    }

    /// <summary>The names a formula's LAMBDA and LET calls bring in (every LAMBDA argument but the last, every odd LET argument).</summary>
    private static HashSet<string> ParamNames(string f)
    {
        var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (Match m in Regex.Matches(f, @"(?<![A-Za-z0-9_.])(LAMBDA|LET)\(", RegexOptions.IgnoreCase))
        {
            var args = new List<string>(); var depth = 0; var inStr = false; var start = m.Index + m.Length;
            for (var i = start; i < f.Length; i++)
            {
                var ch = f[i];
                if (ch == '"') inStr = !inStr;
                if (inStr) continue;
                if (ch is '(' or '{') depth++;
                else if (ch is ')' or '}') { if (depth == 0) { args.Add(f[start..i].Trim()); break; } depth--; }
                else if (ch == ',' && depth == 0) { args.Add(f[start..i].Trim()); start = i + 1; }
            }
            var isLet = m.Groups[1].Value.Equals("LET", StringComparison.OrdinalIgnoreCase);
            for (var k = 0; k < args.Count - 1; k++)
                if ((!isLet || k % 2 == 0) && Regex.IsMatch(args[k], @"^[A-Za-z_][A-Za-z0-9_.]*$") && !Address().IsMatch(args[k].ToUpperInvariant())) set.Add(args[k]);
        }
        return set;
    }

    private static bool TryDate(Match m, int y, int mo, int d, out DateTime date)
    {
        date = default;
        try { date = new DateTime(int.Parse(m.Groups[y].Value), int.Parse(m.Groups[mo].Value), int.Parse(m.Groups[d].Value)); return true; }
        catch (ArgumentOutOfRangeException) { return false; }
    }

    private static string? NumberFormat(string? fmt, int? decimals)
    {
        string Dec(int def) { var n = Math.Clamp(decimals ?? def, 0, 10); return n == 0 ? "" : "." + new string('0', n); }
        return fmt switch
        {
            "number" => "#,##0" + Dec(2),
            "comma" => "#,##0" + Dec(2),
            "currency" => "[$₹-4009] #,##,##0" + Dec(0),          // Indian rupee, lakh grouping
            "accounting" => "_([$₹-4009]* #,##0" + Dec(2) + "_);_([$₹-4009]* (#,##0" + Dec(2) + ");_([$₹-4009]* \"-\"_);_(@_)",
            "percent" => "0" + Dec(1) + "%",
            "scientific" => "0" + Dec(2) + "E+00",
            "fraction" => "# ?/?",
            "date" => "dd/mm/yyyy",
            "longdate" => "dddd, d mmmm yyyy",
            "time" => "h:mm AM/PM",
            "datetime" => "dd/mm/yyyy hh:mm",
            "text" => "@",
            "check" => null,
            _ => decimals is not null ? "0" + Dec(0) : null
        };
    }

    private static void Borders(IXLStyle st, string b)
    {
        XLBorderStyleValues Pick(char thin) => b.Contains(char.ToUpperInvariant(thin)) ? XLBorderStyleValues.Medium : b.Contains(thin) ? XLBorderStyleValues.Thin : XLBorderStyleValues.None;
        var top = Pick('t'); if (top != XLBorderStyleValues.None) st.Border.TopBorder = top;
        var bottom = Pick('b'); if (bottom != XLBorderStyleValues.None) st.Border.BottomBorder = bottom;
        var left = Pick('l'); if (left != XLBorderStyleValues.None) st.Border.LeftBorder = left;
        var right = Pick('r'); if (right != XLBorderStyleValues.None) st.Border.RightBorder = right;
    }

    private static void AddRule(IXLWorksheet ws, SheetRuleDto rule)
    {
        if (!IsRange(rule.Range)) return;
        try
        {
            var cf = ws.Range(rule.Range).AddConditionalFormat();
            var (bg, fg) = rule.Style switch
            {
                "gold" => ("#FEF3C7", "#92400E"),
                "green" => ("#DCFCE7", "#166534"),
                "blue" => ("#DBEAFE", "#1E40AF"),
                _ => ("#FDE2E1", "#9B1C1C")
            };
            double.TryParse(rule.Value, NumberStyles.Float, CultureInfo.InvariantCulture, out var v1);
            double.TryParse(rule.Value2, NumberStyles.Float, CultureInfo.InvariantCulture, out var v2);
            IXLStyle? style = rule.Kind switch
            {
                "gt" => cf.WhenGreaterThan(v1),
                "lt" => cf.WhenLessThan(v1),
                "between" => cf.WhenBetween(Math.Min(v1, v2), Math.Max(v1, v2)),
                "eq" => double.TryParse(rule.Value, NumberStyles.Float, CultureInfo.InvariantCulture, out _) ? cf.WhenEquals(v1) : cf.WhenEquals("\"" + (rule.Value ?? "").Replace("\"", "\"\"") + "\""),
                "text" => cf.WhenContains(rule.Value ?? ""),
                "dup" => cf.WhenIsDuplicate(),
                "blank" => cf.WhenIsBlank(),
                "top" => cf.WhenIsTop(Math.Max(1, (int)v1), XLTopBottomType.Items),
                "bottom" => cf.WhenIsBottom(Math.Max(1, (int)v1), XLTopBottomType.Items),
                "above" => cf.WhenIsTrue(AvgTest(rule.Range, ">")),
                "below" => cf.WhenIsTrue(AvgTest(rule.Range, "<")),
                "notblank" => cf.WhenNotBlank(),
                "begins" => cf.WhenStartsWith(rule.Value ?? ""),
                "ends" => cf.WhenEndsWith(rule.Value ?? ""),
                "ne" => cf.WhenNotEquals(v1),
                "ge" => cf.WhenEqualOrGreaterThan(v1),
                "le" => cf.WhenEqualOrLessThan(v1),
                "unique" => cf.WhenIsUnique(),
                _ => null
            };
            if (rule.Kind is "bars" or "bars2") { cf.DataBar(Color(rule.Style) ?? XLColor.FromHtml("#63BE7B")).LowestValue().HighestValue(); return; }
            if (rule.Kind == "scale") { cf.ColorScale().LowestValue(XLColor.FromHtml("#F8696B")).Midpoint(XLCFContentType.Percentile, 50, XLColor.FromHtml("#FFEB84")).HighestValue(XLColor.FromHtml("#63BE7B")); return; }
            if (rule.Kind == "scale2")
            {
                var parts = (rule.Style ?? "").Split(':', ',', ' ').Where(x => x.StartsWith('#')).ToList();
                var lo = parts.Count > 0 ? Color(parts[0]) : null; var hi = parts.Count > 1 ? Color(parts[^1]) : null;
                cf.ColorScale().LowestValue(lo ?? XLColor.FromHtml("#FFFFFF")).HighestValue(hi ?? XLColor.FromHtml("#63BE7B")); return;
            }
            if (rule.Kind == "icons")
            {
                var set = (rule.Style ?? "") switch
                {
                    var x when x.Contains("arrow") => XLIconSetStyle.ThreeArrows,
                    var x when x.Contains("flag") => XLIconSetStyle.ThreeFlags,
                    var x when x.Contains("sign") => XLIconSetStyle.ThreeSigns,
                    var x when x.Contains("symbol") || x.Contains("check") => XLIconSetStyle.ThreeSymbols,
                    _ => XLIconSetStyle.ThreeTrafficLights1
                };
                cf.IconSet(set).AddValue(XLCFIconSetOperator.EqualOrGreaterThan, 0, XLCFContentType.Percent).AddValue(XLCFIconSetOperator.EqualOrGreaterThan, 33, XLCFContentType.Percent).AddValue(XLCFIconSetOperator.EqualOrGreaterThan, 67, XLCFContentType.Percent);
                return;
            }
            if (style is null) return;
            if (rule.Style == "bold") style.Font.Bold = true;
            else { style.Fill.BackgroundColor = XLColor.FromHtml(bg); style.Font.FontColor = XLColor.FromHtml(fg); }
        }
        catch (Exception) { /* a rule Excel can't express is left out */ }
    }

    /// <summary>An Excel PivotTable over the same source. Its cells stay as worked out here, and Excel refreshes them on open.</summary>
    private static void AddPivot(XLWorkbook wb, IXLWorksheet ws, List<string> names, XportPivotDto pv)
    {
        if (pv.SrcSi < 0 || pv.SrcSi >= names.Count || !IsRange(pv.SrcRange) || !Address().IsMatch((pv.At ?? "").ToUpperInvariant())) return;
        if (pv.Vals.Any(v => v.Agg is not ("sum" or "count" or "avg" or "max" or "min"))) return;
        try
        {
            var src = wb.Worksheet(names[pv.SrcSi]).Range(pv.SrcRange);
            var heads = src.FirstRow().Cells().Select(c => c.GetString()).ToList();
            if (heads.Any(string.IsNullOrWhiteSpace) || heads.Distinct(StringComparer.OrdinalIgnoreCase).Count() != heads.Count) return;   // Excel needs a heading on every column
            var fields = pv.Rows.Concat(pv.Cols).Concat(pv.Filters).Concat(pv.Vals.Select(v => v.F));
            if (fields.Any(f => !heads.Contains(f))) return;
            // the pivot starts where our layout starts; Excel draws its own when it refreshes
            if (IsRange(pv.Out)) ws.Range(pv.Out).Clear(XLClearOptions.Contents);
            var name = Regex.Replace(pv.Name ?? "PivotTable", @"[^A-Za-z0-9_ ]", "").Trim();
            if (name.Length == 0) name = "PivotTable";
            for (var i = 2; ws.Workbook.Worksheets.Any(w => w.PivotTables.Any(t => t.Name.Equals(name, StringComparison.OrdinalIgnoreCase))); i++) name = (pv.Name ?? "PivotTable") + i;
            var pt = ws.PivotTables.Add(name, ws.Cell(pv.At.ToUpperInvariant()), src);
            foreach (var r in pv.Rows) pt.RowLabels.Add(r);
            foreach (var c in pv.Cols) pt.ColumnLabels.Add(c);
            foreach (var f in pv.Filters) pt.ReportFilters.Add(f);
            foreach (var v in pv.Vals)
            {
                var (sum, label) = v.Agg switch
                {
                    "count" => (XLPivotSummary.Count, "Count of "), "avg" => (XLPivotSummary.Average, "Average of "),
                    "max" => (XLPivotSummary.Maximum, "Max of "), "min" => (XLPivotSummary.Minimum, "Min of "), _ => (XLPivotSummary.Sum, "Sum of ")
                };
                pt.Values.Add(v.F, label + v.F).SetSummaryFormula(sum);
            }
            pt.ShowGrandTotalsRows = pv.Grand; pt.ShowGrandTotalsColumns = pv.Grand;
            pt.PivotCache.RefreshDataOnOpen = true;
        }
        catch (Exception) { /* the worked-out cells stay, as before */ }
    }

    private static string AvgTest(string range, string op)
    {
        var parts = range.Trim().ToUpperInvariant().Split(':');
        var abs = string.Join(":", parts.Select(a => Regex.Replace(a, @"^([A-Z]+)(\d+)$", "$$$1$$$2")));
        return parts[0] + op + "AVERAGE(" + abs + ")";
    }

    private static void AddValidation(IXLWorksheet ws, SheetValidationDto v)
    {
        if (!IsRange(v.Range)) return;
        try
        {
            var dv = ws.Range(v.Range).CreateDataValidation();
            double.TryParse(v.Value, NumberStyles.Float, CultureInfo.InvariantCulture, out var lo);
            var hasHi = double.TryParse(v.Value2, NumberStyles.Float, CultureInfo.InvariantCulture, out var hi);
            switch (v.Kind)
            {
                case "list" when (v.Value ?? "").TrimStart().StartsWith('='):
                    dv.List(v.Value!.Trim()[1..], true);
                    break;
                case "list":
                    var items = string.Join(",", (v.Value ?? "").Split(',').Select(s => s.Trim()).Where(s => s.Length > 0));
                    dv.List("\"" + items.Replace("\"", "") + "\"", true);
                    break;
                case "whole":
                    if (hasHi) dv.WholeNumber.Between((int)lo, (int)hi); else dv.WholeNumber.EqualOrGreaterThan((int)lo);
                    break;
                case "decimal":
                    if (hasHi) dv.Decimal.Between(lo, hi); else dv.Decimal.EqualOrGreaterThan(lo);
                    break;
                case "length":
                    if (hasHi) dv.TextLength.Between((int)lo, (int)hi); else dv.TextLength.EqualOrGreaterThan((int)lo);
                    break;
                case "date":
                    if (DateTime.TryParse(v.Value, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d1))
                    {
                        if (DateTime.TryParse(v.Value2, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d2)) dv.Date.Between(d1, d2);
                        else dv.Date.EqualOrGreaterThan(d1);
                    }
                    break;
            }
            if (!string.IsNullOrWhiteSpace(v.Message)) { dv.ErrorTitle = "Not allowed"; dv.ErrorMessage = v.Message; dv.ShowErrorMessage = true; }
        }
        catch (Exception) { }
    }

    private static void AddPicture(IXLWorksheet ws, string? dataUrl, double x, double y, double w, double h)
    {
        if (string.IsNullOrEmpty(dataUrl)) return;
        var comma = dataUrl.IndexOf(',');
        if (!dataUrl.StartsWith("data:image/") || comma < 0) return;
        try
        {
            var bytes = Convert.FromBase64String(dataUrl[(comma + 1)..]);
            if (bytes.Length > 8 * 1024 * 1024) return;
            var pic = ws.AddPicture(new MemoryStream(bytes)).MoveTo(Math.Max(0, (int)x), Math.Max(0, (int)y));
            if (w > 0 && h > 0) pic.WithSize((int)w, (int)h);
        }
        catch (Exception) { }
    }

    private static bool IsRange(string? r) => !string.IsNullOrWhiteSpace(r) && RangeRx().IsMatch(r.Trim().ToUpperInvariant());

    /// <summary>Excel sheet names: at most 31 characters, none of : \ / ? * [ ], and no two the same.</summary>
    private static string SheetName(string? name, HashSet<string> used)
    {
        var clean = new string((name ?? "").Where(c => ":\\/?*[]".IndexOf(c) < 0).ToArray()).Trim().Trim('\'');
        if (clean.Length == 0) clean = "Sheet";
        if (clean.Length > 31) clean = clean[..31];
        var candidate = clean;
        for (var i = 2; !used.Add(candidate); i++)
        {
            var suffix = $" ({i})";
            candidate = (clean.Length + suffix.Length > 31 ? clean[..(31 - suffix.Length)] : clean) + suffix;
        }
        return candidate;
    }

    private static XLColor? Color(string? css)
    {
        if (string.IsNullOrWhiteSpace(css)) return null;
        try { return XLColor.FromHtml(css.Trim().Length == 4 && css.Trim()[0] == '#' ? "#" + string.Concat(css.Trim()[1..].Select(c => $"{c}{c}")) : css.Trim()); }
        catch (Exception) { return null; }
    }

    /// <summary>Our "t:kind:colour" table looks map to the built-in Excel look in the same spot of its gallery.</summary>
    static XLTableTheme? TableTheme(string? style)
    {
        var m = Regex.Match(style ?? "", @"^t:([lmd])(\d):(\d)$");
        if (!m.Success) return null;
        int kind = m.Groups[2].Value[0] - '1', k = m.Groups[3].Value[0] - '0';
        var name = m.Groups[1].Value switch
        {
            "l" => "TableStyleLight" + (kind * 7 + k + 1),
            "m" => "TableStyleMedium" + (kind * 7 + k + 1),
            _ => kind == 0 ? "TableStyleDark" + (k + 1) : "TableStyleDark" + (8 + Math.Min(3, k))
        };
        try { return XLTableTheme.FromName(name); } catch { return null; }
    }
}
