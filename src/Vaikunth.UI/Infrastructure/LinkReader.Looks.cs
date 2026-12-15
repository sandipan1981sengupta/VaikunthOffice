using System.Globalization;
using System.Text.RegularExpressions;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Spreadsheet;
using A = DocumentFormat.OpenXml.Drawing;

namespace Vaikunth.UI.Infrastructure;

/// <summary>
/// How a linked sheet's cells look: fill and font colours, bold / italic / underline / strike, alignment, wrap and
/// borders, in the Workbook's own cell properties. Conditional formatting (Google's and Excel's colour rules) is worked
/// out here for the values the file has now, so a refresh brings the current colours too.
/// </summary>
public static partial class LinkReader
{
    public const int MaxStyled = 200000;

    /// <summary>The file's cell formats (cellXfs) as Workbook looks, worked out once per format.</summary>
    private sealed class LookMap
    {
        private readonly Dictionary<string, object>?[] _xf;
        private readonly List<Dictionary<string, object>?> _dxf;
        public readonly string[] Theme;

        public LookMap(WorkbookPart wb)
        {
            var ss = wb.WorkbookStylesPart?.Stylesheet;
            Theme = ThemeColors(wb);
            var xfs = ss?.CellFormats?.Elements<CellFormat>().ToList() ?? [];
            var fonts = ss?.Fonts?.Elements<Font>().ToList() ?? [];
            var fills = ss?.Fills?.Elements<Fill>().ToList() ?? [];
            var borders = ss?.Borders?.Elements<Border>().ToList() ?? [];
            _xf = new Dictionary<string, object>?[xfs.Count];
            for (var i = 0; i < xfs.Count; i++)
            {
                var xf = xfs[i]; var d = new Dictionary<string, object>();
                var fid = (int)(xf.FontId?.Value ?? 0);
                if (fid < fonts.Count) FontLook(fonts[fid].Bold, fonts[fid].Italic, fonts[fid].Underline, fonts[fid].Strike, fonts[fid].Color, d);
                var fl = (int)(xf.FillId?.Value ?? 0);
                if (fl >= 2 && fl < fills.Count && fills[fl].PatternFill is { } pf && pf.PatternType?.Value != PatternValues.None && Color(pf.ForegroundColor) is { } fc) d["fill"] = fc;
                var bd = (int)(xf.BorderId?.Value ?? 0);
                if (bd > 0 && bd < borders.Count && BorderCode(borders[bd]) is { } bc) d["border"] = bc;
                if (xf.Alignment is { } al)
                {
                    var h = al.Horizontal?.Value;
                    if (h == HorizontalAlignmentValues.Center || h == HorizontalAlignmentValues.CenterContinuous) d["align"] = "center";
                    else if (h == HorizontalAlignmentValues.Right) d["align"] = "right";
                    else if (h == HorizontalAlignmentValues.Left) d["align"] = "left";
                    var v = al.Vertical?.Value;
                    if (v == VerticalAlignmentValues.Top) d["valign"] = "top";
                    else if (v == VerticalAlignmentValues.Center) d["valign"] = "middle";
                    if (al.WrapText?.Value == true) d["wrap"] = true;
                }
                _xf[i] = d.Count > 0 ? d : null;
            }
            _dxf = (ss?.DifferentialFormats?.Elements<DifferentialFormat>() ?? []).Select(x =>
            {
                var d = new Dictionary<string, object>();
                if (x.Font is { } f)
                    FontLook(f.GetFirstChild<Bold>(), f.GetFirstChild<Italic>(), f.GetFirstChild<Underline>(), f.GetFirstChild<Strike>(), f.GetFirstChild<DocumentFormat.OpenXml.Spreadsheet.Color>(), d);
                // a rule's fill keeps its colour in bgColor (Excel) or fgColor (some exporters)
                if (x.Fill?.PatternFill is { } pf && pf.PatternType?.Value != PatternValues.None && (Color(pf.BackgroundColor) ?? Color(pf.ForegroundColor)) is { } c) d["fill"] = c;
                return d.Count > 0 ? d : null;
            }).ToList();
        }

        public Dictionary<string, object>? Xf(uint i) => i < _xf.Length ? _xf[i] : null;
        public Dictionary<string, object>? Dxf(uint i) => i < _dxf.Count ? _dxf[(int)i] : null;

        private void FontLook(BooleanPropertyType? b, BooleanPropertyType? it, Underline? u, BooleanPropertyType? st, ColorType? col, Dictionary<string, object> d)
        {
            if (b is not null && b.Val?.Value != false) d["bold"] = true;
            if (it is not null && it.Val?.Value != false) d["italic"] = true;
            if (u is not null && u.Val?.Value != UnderlineValues.None) d["underline"] = true;
            if (st is not null && st.Val?.Value != false) d["strike"] = true;
            if (Color(col) is { } c && c != "#000000") d["color"] = c;
        }

        private string? Color(ColorType? c)
        {
            if (c is null || c.Auto?.Value == true) return null;
            string? hex = null;
            if (c.Rgb?.Value is { } rgb) hex = "#" + (rgb.Length == 8 ? rgb[2..] : rgb).ToUpperInvariant();
            else if (c.Theme?.Value is uint t && t < Theme.Length) hex = Theme[t];
            else if (c.Indexed?.Value is uint ix) hex = ix switch { 2 or 10 => "#FF0000", 3 or 11 => "#00FF00", 4 or 12 => "#0000FF", 5 or 13 => "#FFFF00", 6 or 14 => "#FF00FF", 7 or 15 => "#00FFFF", 1 or 8 => "#000000", 0 or 9 => "#FFFFFF", 22 => "#C0C0C0", 23 => "#808080", _ => null };
            if (hex is null || hex.Length != 7) return null;
            if (c.Tint?.Value is double tint && Math.Abs(tint) > 0.001) hex = Tint(hex, tint);
            return hex;
        }

        private static string? BorderCode(Border b)
        {
            var sb = new System.Text.StringBuilder();
            void One(BorderPropertiesType? p, char thin)
            {
                var st = p?.Style?.Value; if (st is null || st == BorderStyleValues.None) return;
                sb.Append(st == BorderStyleValues.Medium || st == BorderStyleValues.Thick || st == BorderStyleValues.Double ? char.ToUpperInvariant(thin) : thin);
            }
            One(b.TopBorder, 't'); One(b.RightBorder, 'r'); One(b.BottomBorder, 'b'); One(b.LeftBorder, 'l');
            return sb.Length > 0 ? sb.ToString() : null;
        }

        private static string[] ThemeColors(WorkbookPart wb)
        {
            var cols = new[] { "#FFFFFF", "#000000", "#E7E6E6", "#44546A", "#4472C4", "#ED7D31", "#A5A5A5", "#FFC000", "#5B9BD5", "#70AD47", "#0563C1", "#954F72" };
            var cs = wb.ThemePart?.Theme?.ThemeElements?.ColorScheme;
            if (cs is null) return cols;
            static string? C(A.Color2Type? x) => x?.RgbColorModelHex?.Val?.Value is { } h ? "#" + h.ToUpperInvariant() : x?.SystemColor?.LastColor?.Value is { } l ? "#" + l.ToUpperInvariant() : null;
            // theme index order in cell colours: lt1, dk1, lt2, dk2, accent1..6, hlink, folHlink
            var list = new[] { C(cs.Light1Color), C(cs.Dark1Color), C(cs.Light2Color), C(cs.Dark2Color), C(cs.Accent1Color), C(cs.Accent2Color), C(cs.Accent3Color), C(cs.Accent4Color), C(cs.Accent5Color), C(cs.Accent6Color), C(cs.Hyperlink), C(cs.FollowedHyperlinkColor) };
            for (var i = 0; i < cols.Length; i++) if (list[i] is { } s) cols[i] = s;
            return cols;
        }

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
            static double Hue(double p, double q, double t) { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6.0 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3.0 ? p + (q - p) * (2 / 3.0 - t) * 6 : p; }
            double q2 = l < .5 ? l * (1 + s) : l + s - l * s, p2 = 2 * l - q2;
            var (r2, g2, b2) = s == 0 ? (l, l, l) : (Hue(p2, q2, h + 1 / 3.0), Hue(p2, q2, h), Hue(p2, q2, h - 1 / 3.0));
            return "#" + ((int)Math.Round(r2 * 255)).ToString("X2") + ((int)Math.Round(g2 * 255)).ToString("X2") + ((int)Math.Round(b2 * 255)).ToString("X2");
        }

        public string? ScaleColor(ColorScale cs, double v, double min, double mid, double max, bool three)
        {
            var cols = cs.Elements<DocumentFormat.OpenXml.Spreadsheet.Color>().Select(x => Color(x)).ToList();
            if (cols.Count < 2 || cols.Any(x => x is null)) return null;
            if (max <= min) return cols[0];
            if (three && cols.Count >= 3)
                return v <= mid ? Mix(cols[0]!, cols[1]!, mid > min ? (v - min) / (mid - min) : 0) : Mix(cols[1]!, cols[2]!, max > mid ? (v - mid) / (max - mid) : 1);
            return Mix(cols[0]!, cols[^1]!, (v - min) / (max - min));
        }

        private static string Mix(string a, string b, double t)
        {
            t = Math.Clamp(t, 0, 1);
            int P(string h, int i) => Convert.ToInt32(h.Substring(i, 2), 16);
            string X(int i) => ((int)Math.Round(P(a, i) + (P(b, i) - P(a, i)) * t)).ToString("X2");
            return "#" + X(1) + X(3) + X(5);
        }
    }

    /// <summary>A sheet's looks: the distinct looks, and for each styled cell (A1 address) the look it has.</summary>
    private sealed class SheetLooks
    {
        public readonly List<Dictionary<string, object>> Looks = [];
        public readonly Dictionary<string, int> Styled = new(StringComparer.Ordinal);
        private readonly Dictionary<string, int> _seen = new(StringComparer.Ordinal);
        public readonly Dictionary<(int Col, int Row), Dictionary<string, object>> Cells = [];
        public bool Cut;

        public void Set(int col, int row, Dictionary<string, object> look)
        {
            if (!Cells.ContainsKey((col, row)) && Cells.Count >= MaxStyled) { Cut = true; return; }
            Cells[(col, row)] = look;
        }

        public void Finish()
        {
            foreach (var ((col, row), look) in Cells)
            {
                if (look.Count == 0) continue;
                var key = string.Join(";", look.OrderBy(k => k.Key, StringComparer.Ordinal).Select(k => k.Key + "=" + k.Value));
                if (!_seen.TryGetValue(key, out var id)) { id = Looks.Count; Looks.Add(look); _seen[key] = id; }
                Styled[Addr(col, row)] = id;
            }
        }
    }

    private static string Addr(int col, int row)
    {
        var s = ""; var c = col + 1;
        while (c > 0) { var m = (c - 1) % 26; s = (char)('A' + m) + s; c = (c - 1) / 26; }
        return s + row.ToString(CultureInfo.InvariantCulture);
    }

    /// <summary>Works out which cells each conditional format colours, for the values the sheet has now.</summary>
    private static void ApplyRules(WorksheetPart part, LookMap map, SortedDictionary<int, SortedDictionary<int, string>> grid, SheetLooks looks)
    {
        var ws = part.Worksheet; if (ws is null) return;
        var rules = new List<(int Priority, List<(int C1, int R1, int C2, int R2)> Ranges, ConditionalFormattingRule Rule)>();
        foreach (var cf in ws.Elements<ConditionalFormatting>())
        {
            var ranges = (cf.SequenceOfReferences?.Items ?? []).Select(x => ParseRange(x.Value ?? "")).Where(x => x.C1 >= 0).ToList();
            if (ranges.Count == 0) continue;
            foreach (var r in cf.Elements<ConditionalFormattingRule>()) rules.Add((r.Priority?.Value ?? int.MaxValue, ranges, r));
        }
        if (rules.Count == 0) return;
        string Val(int col, int row) => grid.TryGetValue(row, out var r) && r.TryGetValue(col, out var v) ? v : "";
        static double? Num(string v) => double.TryParse(v, NumberStyles.Float, CultureInfo.InvariantCulture, out var d) ? d : null;
        IEnumerable<(int Col, int Row)> Cells(List<(int C1, int R1, int C2, int R2)> ranges)
        {
            foreach (var (c1, r1, c2, r2) in ranges)
            {
                // whole columns or rows reach only as far as the data does
                var lastRow = Math.Min(r2, grid.Count > 0 ? grid.Keys.Last() : 0);
                for (var row = r1; row <= lastRow; row++) for (var col = c1; col <= Math.Min(c2, MaxCols - 1); col++) yield return (col, row);
            }
        }
        // the highest-priority rule (smallest number) is applied last, so it wins
        foreach (var (_, ranges, rule) in rules.OrderByDescending(x => x.Priority))
        {
            var type = rule.Type?.Value;
            if (type == ConditionalFormatValues.ColorScale && rule.GetFirstChild<ColorScale>() is { } scale)
            {
                var nums = Cells(ranges).Select(p => Num(Val(p.Col, p.Row))).Where(x => x is not null).Select(x => x!.Value).ToList();
                if (nums.Count == 0) continue;
                nums.Sort();
                var three = scale.Elements<ConditionalFormatValueObject>().Count() >= 3;
                double min = nums[0], max = nums[^1], mid = nums.Count % 2 == 1 ? nums[nums.Count / 2] : (nums[nums.Count / 2 - 1] + nums[nums.Count / 2]) / 2;
                var cfvo = scale.Elements<ConditionalFormatValueObject>().ToList();
                if (three && cfvo.Count >= 3 && cfvo[1].Type?.Value == ConditionalFormatValueObjectValues.Number && Num(cfvo[1].Val?.Value ?? "") is { } fixedMid) mid = fixedMid;
                foreach (var (col, row) in Cells(ranges))
                    if (Num(Val(col, row)) is { } v && map.ScaleColor(scale, v, min, mid, max, three) is { } fill) Paint(looks, col, row, new() { ["fill"] = fill });
                continue;
            }
            if (rule.FormatId?.Value is not uint dxfId || map.Dxf(dxfId) is not { } dxf) continue;
            var (tc, tr) = (ranges[0].C1, ranges[0].R1);
            var f1 = rule.Elements<Formula>().FirstOrDefault()?.Text ?? "";
            var f2 = rule.Elements<Formula>().Skip(1).FirstOrDefault()?.Text ?? "";
            var text = rule.Text?.Value ?? "";
            foreach (var (col, row) in Cells(ranges))
            {
                var v = Val(col, row);
                bool hit;
                if (type == ConditionalFormatValues.CellIs)
                {
                    var a = Literal(f1, col - tc, row - tr, Val); var b = Literal(f2, col - tc, row - tr, Val);
                    hit = a is not null && Compare(v, rule.Operator?.Value ?? ConditionalFormattingOperatorValues.Equal, a, b);
                }
                else if (type == ConditionalFormatValues.ContainsText) hit = text.Length > 0 && v.Contains(text, StringComparison.OrdinalIgnoreCase);
                else if (type == ConditionalFormatValues.NotContainsText) hit = text.Length > 0 && !v.Contains(text, StringComparison.OrdinalIgnoreCase);
                else if (type == ConditionalFormatValues.BeginsWith) hit = text.Length > 0 && v.StartsWith(text, StringComparison.OrdinalIgnoreCase);
                else if (type == ConditionalFormatValues.EndsWith) hit = text.Length > 0 && v.EndsWith(text, StringComparison.OrdinalIgnoreCase);
                else if (type == ConditionalFormatValues.ContainsBlanks) hit = v.Trim().Length == 0;
                else if (type == ConditionalFormatValues.NotContainsBlanks) hit = v.Trim().Length > 0;
                else if (type == ConditionalFormatValues.Expression) hit = Expression(f1, col - tc, row - tr, Val) == true;
                else continue;   // top 10, above average, duplicates, data bars and icon sets are not worked out
                if (hit) Paint(looks, col, row, dxf);
            }
        }
    }

    private static void Paint(SheetLooks looks, int col, int row, Dictionary<string, object> add)
    {
        var cur = looks.Cells.TryGetValue((col, row), out var l) ? new Dictionary<string, object>(l) : [];
        foreach (var kv in add) cur[kv.Key] = kv.Value;
        if (add.ContainsKey("fill") && !add.ContainsKey("color")) cur.Remove("color");   // the text colour is picked again for the new fill
        looks.Set(col, row, cur);
    }

    private static bool Compare(string v, ConditionalFormattingOperatorValues op, string a, string? b)
    {
        var nv = double.TryParse(v, NumberStyles.Float, CultureInfo.InvariantCulture, out var x);
        var na = double.TryParse(a, NumberStyles.Float, CultureInfo.InvariantCulture, out var y);
        var nb = double.TryParse(b, NumberStyles.Float, CultureInfo.InvariantCulture, out var z);
        int Cmp() => nv && na ? x.CompareTo(y) : string.Compare(v, a, StringComparison.OrdinalIgnoreCase);
        if (op == ConditionalFormattingOperatorValues.Equal) return Cmp() == 0;
        if (op == ConditionalFormattingOperatorValues.NotEqual) return Cmp() != 0;
        if (v.Length == 0) return false;
        if (op == ConditionalFormattingOperatorValues.GreaterThan) return Cmp() > 0;
        if (op == ConditionalFormattingOperatorValues.GreaterThanOrEqual) return Cmp() >= 0;
        if (op == ConditionalFormattingOperatorValues.LessThan) return Cmp() < 0;
        if (op == ConditionalFormattingOperatorValues.LessThanOrEqual) return Cmp() <= 0;
        if (op == ConditionalFormattingOperatorValues.Between || op == ConditionalFormattingOperatorValues.NotBetween)
        {
            if (!(nv && na && nb)) return false;
            var inside = x >= Math.Min(y, z) && x <= Math.Max(y, z);
            return op == ConditionalFormattingOperatorValues.Between ? inside : !inside;
        }
        return false;
    }

    /// <summary>A rule's value: a number, "text", TRUE/FALSE, or a reference to another cell (moved with the cell).</summary>
    private static string? Literal(string f, int dc, int dr, Func<int, int, string> val)
    {
        f = f.Trim().TrimStart('=').Trim();
        if (f.Length == 0) return null;
        if (f.Length >= 2 && f[0] == '"' && f[^1] == '"') return f[1..^1].Replace("\"\"", "\"");
        if (double.TryParse(f, NumberStyles.Float, CultureInfo.InvariantCulture, out var d)) return d.ToString(CultureInfo.InvariantCulture);
        if (f.Equals("TRUE", StringComparison.OrdinalIgnoreCase) || f.Equals("FALSE", StringComparison.OrdinalIgnoreCase)) return f.ToUpperInvariant();
        var m = CellRef().Match(f);
        if (m.Success && m.Length == f.Length)
        {
            var (col, row) = Moved(m, dc, dr);
            return val(col, row);
        }
        return null;
    }

    private static (int Col, int Row) Moved(Match m, int dc, int dr)
    {
        var col = 0; foreach (var ch in m.Groups[2].Value.ToUpperInvariant()) col = col * 26 + (ch - 'A' + 1);
        col -= 1; var row = int.Parse(m.Groups[4].Value, CultureInfo.InvariantCulture);
        if (m.Groups[1].Value.Length == 0) col += dc;
        if (m.Groups[3].Value.Length == 0) row += dr;
        return (col, row);
    }

    /// <summary>
    /// The custom-formula rules people use most: a comparison of one cell with a value or another cell
    /// (=$D2="Done", =$C2>100, =C2&lt;&gt;""), joined by AND( … ) or OR( … ). Anything else is left uncoloured.
    /// </summary>
    private static bool? Expression(string f, int dc, int dr, Func<int, int, string> val)
    {
        f = f.Trim().TrimStart('=').Trim();
        var join = AndOr().Match(f);
        if (join.Success)
        {
            var parts = SplitArgs(join.Groups[2].Value);
            var results = parts.Select(p => Expression(p, dc, dr, val)).ToList();
            if (results.Any(r => r is null)) return null;
            return join.Groups[1].Value.Equals("AND", StringComparison.OrdinalIgnoreCase) ? results.All(r => r == true) : results.Any(r => r == true);
        }
        var m = Comparison().Match(f);
        if (!m.Success) return null;
        var left = Literal(m.Groups[1].Value, dc, dr, val); var right = Literal(m.Groups[3].Value, dc, dr, val);
        if (left is null || right is null) return null;
        var op = m.Groups[2].Value switch
        {
            "=" => ConditionalFormattingOperatorValues.Equal, "<>" => ConditionalFormattingOperatorValues.NotEqual,
            ">" => ConditionalFormattingOperatorValues.GreaterThan, ">=" => ConditionalFormattingOperatorValues.GreaterThanOrEqual,
            "<" => ConditionalFormattingOperatorValues.LessThan, _ => ConditionalFormattingOperatorValues.LessThanOrEqual,
        };
        return Compare(left, op, right, null);
    }

    private static List<string> SplitArgs(string s)
    {
        var list = new List<string>(); var depth = 0; var q = false; var start = 0;
        for (var i = 0; i < s.Length; i++)
        {
            var c = s[i];
            if (c == '"') q = !q;
            else if (!q && c == '(') depth++;
            else if (!q && c == ')') depth--;
            else if (!q && depth == 0 && c == ',') { list.Add(s[start..i]); start = i + 1; }
        }
        list.Add(s[start..]);
        return list;
    }

    private static (int C1, int R1, int C2, int R2) ParseRange(string r)
    {
        var parts = r.Replace("$", "").Split(':');
        var a = Ref(parts[0]); var b = parts.Length > 1 ? Ref(parts[1]) : a;
        // a whole column (A:A) has no row numbers
        if (a.Row < 0 && a.Col >= 0) a.Row = 1;
        if (b.Row < 0 && b.Col >= 0) b.Row = MaxRows;
        if (a.Col < 0 || a.Row < 0 || b.Col < 0 || b.Row < 0) return (-1, -1, -1, -1);
        return (Math.Min(a.Col, b.Col), Math.Min(a.Row, b.Row), Math.Max(a.Col, b.Col), Math.Max(a.Row, b.Row));
    }

    [GeneratedRegex(@"^(\$?)([A-Za-z]{1,3})(\$?)(\d+)")] private static partial Regex CellRef();
    [GeneratedRegex(@"^\s*(.+?)\s*(<>|>=|<=|=|>|<)\s*(.+?)\s*$")] private static partial Regex Comparison();
    [GeneratedRegex(@"^(AND|OR)\((.*)\)$", RegexOptions.IgnoreCase)] private static partial Regex AndOr();
}
