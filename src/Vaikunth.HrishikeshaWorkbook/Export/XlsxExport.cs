using System.Globalization;
using System.Text.RegularExpressions;
using ClosedXML.Excel;
using Vaikunth.DtoLibrary;

namespace Vaikunth.HrishikeshaWorkbook.Export;

/// <summary>
/// Hrishikesha Workbook → Microsoft Excel (.xlsx). Every sheet with its values and live formulas, fonts, fills, borders,
/// alignment, number formats, merged cells, column widths and row heights, hidden rows and columns, frozen panes,
/// comments, links, tables, filters, highlight rules, allowed values, pictures, page setup and defined names.
/// Charts are drawn by the browser and are not part of the Excel copy.
/// </summary>
public static partial class XlsxExport
{
    [GeneratedRegex(@"^[A-Z]{1,3}[1-9][0-9]{0,6}$")]
    private static partial Regex Address();

    [GeneratedRegex(@"^[A-Z]{1,3}[1-9][0-9]{0,6}(:[A-Z]{1,3}[1-9][0-9]{0,6})?$")]
    private static partial Regex RangeRx();

    /// <summary>Functions Excel stores with the _xlfn. prefix (newer than Excel 2007).</summary>
    [GeneratedRegex(@"(?<![A-Za-z0-9_.])(CONCAT|TEXTJOIN|IFS|SWITCH|XLOOKUP|MAXIFS|MINIFS|IFNA)\(", RegexOptions.IgnoreCase)]
    private static partial Regex NewFunctions();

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

        foreach (var sheet in book.Sheets.Count == 0 ? [new SheetDto()] : book.Sheets)
        {
            var ws = wb.Worksheets.Add(SheetName(sheet.Name, used));
            ws.Style.Font.FontName = "Calibri";
            ws.Style.Font.FontSize = 11;
            WriteSheet(ws, sheet);
        }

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
        return ms.ToArray();
    }

    private static void WriteSheet(IXLWorksheet ws, SheetDto sheet)
    {
        // sizes (pixels → Excel units: width ≈ px / 7, height in points = px × 0.75)
        ws.Columns(1, Math.Clamp(Math.Max(sheet.Cols, 26), 1, 16384)).Width = 13.7;
        foreach (var (k, px) in sheet.ColW ?? new())
            if (int.TryParse(k, out var c) && c >= 0 && c < 16384 && px > 0) ws.Column(c + 1).Width = Math.Round(Math.Max(1, (px - 5) / 7.0), 2);
        foreach (var (k, px) in sheet.RowH ?? new())
            if (int.TryParse(k, out var r) && r >= 1 && r <= 1048576 && px > 0) ws.Row(r).Height = Math.Round(px * 0.75, 2);
        foreach (var r in sheet.HiddenRows ?? new()) if (r >= 1 && r <= 1048576) ws.Row(r).Hide();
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
                table.Theme = t.Style switch
                {
                    "blue" => XLTableTheme.TableStyleMedium2,
                    "gold" => XLTableTheme.TableStyleMedium5,
                    "grey" => XLTableTheme.TableStyleMedium4,
                    "rose" => XLTableTheme.TableStyleMedium3,
                    "plain" => XLTableTheme.TableStyleLight1,
                    _ => XLTableTheme.TableStyleMedium7
                };
                table.ShowRowStripes = t.Banded;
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
        ws.PageSetup.PaperSize = p.Size switch
        {
            "A3" => XLPaperSize.A3Paper, "A5" => XLPaperSize.A5Paper, "Letter" => XLPaperSize.LetterPaper, "Legal" => XLPaperSize.LegalPaper, _ => XLPaperSize.A4Paper
        };
        var (tb, lr) = p.Margins switch { "narrow" => (1.3, 1.3), "wide" => (2.5, 2.5), _ => (1.9, 1.8) };
        ws.PageSetup.Margins.Top = ws.PageSetup.Margins.Bottom = tb / 2.54;
        ws.PageSetup.Margins.Left = ws.PageSetup.Margins.Right = lr / 2.54;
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

        if (input.StartsWith('=') && input.Length > 1 && fmt != "text")
        {
            var f = input[1..];
            if (f.TrimStart().StartsWith("SPARKLINE(", StringComparison.OrdinalIgnoreCase)) { }    // a browser-only chart: the cell stays empty
            else x.FormulaA1 = NewFunctions().Replace(f, m => "_xlfn." + m.Groups[1].Value.ToUpperInvariant() + "(");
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
        var nf = NumberFormat(fmt, cell.Decimals);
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
                _ => null
            };
            if (rule.Kind == "bars") { cf.DataBar(XLColor.FromHtml("#63BE7B")).LowestValue().HighestValue(); return; }
            if (rule.Kind == "scale") { cf.ColorScale().LowestValue(XLColor.FromHtml("#F8696B")).Midpoint(XLCFContentType.Percentile, 50, XLColor.FromHtml("#FFEB84")).HighestValue(XLColor.FromHtml("#63BE7B")); return; }
            if (style is null) return;
            if (rule.Style == "bold") style.Font.Bold = true;
            else { style.Fill.BackgroundColor = XLColor.FromHtml(bg); style.Font.FontColor = XLColor.FromHtml(fg); }
        }
        catch (Exception) { /* a rule Excel can't express is left out */ }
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
}
