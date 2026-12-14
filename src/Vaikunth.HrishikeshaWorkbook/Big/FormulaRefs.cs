using System.Text;
using System.Text.RegularExpressions;

namespace Vaikunth.HrishikeshaWorkbook.Big;

/// <summary>
/// Moves cell references inside formulas, the same way the browser does (workbook-engine.js E.shift / E.adjust),
/// for work done on the server: shared formulas from .xlsx files, inserting or deleting rows and columns, renaming sheets.
/// </summary>
public static partial class FormulaRefs
{
    [GeneratedRegex(@"(('(?:[^']|'')+'|[A-Za-z_][A-Za-z0-9_.]*)!)?(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?![A-Za-z0-9_(])")]
    private static partial Regex RefRe();

    private delegate string RefFn(string m, string pre, string ca, string col, string ra, int row, string? sheet);

    private static string EachRef(string f, RefFn fn)
    {
        var parts = f.Split('"');
        var sb = new StringBuilder(f.Length + 8);
        for (var i = 0; i < parts.Length; i++)
        {
            if (i > 0) sb.Append('"');
            if (i % 2 == 1) { sb.Append(parts[i]); continue; }
            var part = parts[i];
            sb.Append(RefRe().Replace(part, m =>
            {
                if (m.Index > 0) { var b = part[m.Index - 1]; if (char.IsAsciiLetterOrDigit(b) || b is '_' or '.') return m.Value; }
                if (!int.TryParse(m.Groups[6].Value, out var row)) return m.Value;
                var sh = m.Groups[2].Success ? m.Groups[2].Value.Trim('\'').Replace("''", "'") : null;
                return fn(m.Value, m.Groups[1].Value, m.Groups[3].Value, m.Groups[4].Value.ToUpperInvariant(), m.Groups[5].Value, row, sh);
            }));
        }
        return sb.ToString();
    }

    /// <summary>The formula as it reads when copied dc columns right and dr rows down ($ parts stay put).</summary>
    public static string Shift(string f, int dc, int dr)
    {
        if (f.Length == 0 || f[0] != '=' || (dc == 0 && dr == 0)) return f;
        return EachRef(f, (m, pre, ca, col, ra, row, _) =>
        {
            var c = ca.Length > 0 ? Addr.ColIndex(col) : Addr.ColIndex(col) + dc;
            var r = ra.Length > 0 ? row : row + dr;
            if (c < 0 || r < 1 || c > 16383 || r > 1048576) return pre + "#REF!";
            return pre + ca + Addr.Col(c) + ra + r;
        });
    }

    /// <summary>Rows or columns were inserted (delta &gt; 0) or deleted (delta &lt; 0) at index `at` on sheet `refSheet`.</summary>
    public static string Adjust(string f, string onSheet, string refSheet, bool rows, int at, int delta)
    {
        if (f.Length == 0 || f[0] != '=') return f;
        return EachRef(f, (m, pre, ca, col, ra, row, sh) =>
        {
            var target = sh ?? onSheet;
            if (!string.Equals(target, refSheet, StringComparison.OrdinalIgnoreCase)) return m;
            int c = Addr.ColIndex(col), r = row;
            if (rows) { if (r >= at) { if (delta < 0 && r < at - delta) return pre + "#REF!"; r += delta; } }
            else { if (c >= at) { if (delta < 0 && c < at - delta) return pre + "#REF!"; c += delta; } }
            return pre + ca + Addr.Col(c) + ra + r;
        });
    }

    /// <summary>References written as 'Old name'!A1 now say 'New name'!A1.</summary>
    public static string RenameSheet(string f, string oldName, string newName)
    {
        if (f.Length == 0 || f[0] != '=') return f;
        var quoted = Regex.IsMatch(newName, "^[A-Za-z_][A-Za-z0-9_.]*$") ? newName : "'" + newName.Replace("'", "''") + "'";
        return EachRef(f, (m, pre, ca, col, ra, row, sh) =>
            sh is not null && string.Equals(sh, oldName, StringComparison.OrdinalIgnoreCase) ? quoted + "!" + m[pre.Length..] : m);
    }
}
