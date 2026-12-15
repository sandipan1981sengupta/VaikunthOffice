using System.Security;
using System.Text;
using System.Text.RegularExpressions;

namespace Vaikunth.AksharaPages.Export;

/// <summary>
/// The Pages equation language (frac, sqrt, binom, sum/prod/int with limits, lim, bar, abs, vec, ^ and _, Greek names)
/// turned into Office Math Markup (m:oMath), so Word shows a real, editable equation. The same reading as
/// pages-objects.js / vk-eq.js; our own code.
/// </summary>
public static partial class EqOmml
{
    public const string Ns = "http://schemas.openxmlformats.org/officeDocument/2006/math";
    private static readonly Dictionary<string, string> Greek = new()
    {
        ["alpha"] = "α", ["beta"] = "β", ["gamma"] = "γ", ["delta"] = "δ", ["Delta"] = "Δ", ["theta"] = "θ", ["lambda"] = "λ", ["mu"] = "μ",
        ["pi"] = "π", ["sigma"] = "σ", ["Sigma"] = "Σ", ["omega"] = "ω", ["Omega"] = "Ω", ["phi"] = "φ", ["epsilon"] = "ε", ["rho"] = "ρ",
        ["tau"] = "τ", ["inf"] = "∞", ["infinity"] = "∞",
    };
    private static readonly HashSet<string> Fn = ["sin", "cos", "tan", "log", "ln", "exp", "max", "min"];
    private static readonly Dictionary<string, string> Big = new() { ["sum"] = "∑", ["prod"] = "∏", ["int"] = "∫" };
    private static readonly Dictionary<string, string> Sym = new() { ["+-"] = "±", ["<="] = "≤", [">="] = "≥", ["!="] = "≠", ["->"] = "→", ["..."] = "⋯" };

    /// <summary>A whole m:oMath element (with its namespace) for the source text.</summary>
    public static string Build(string src) => $"<m:oMath xmlns:m=\"{Ns}\">{string.Concat(Parse(src ?? ""))}</m:oMath>";

    private static string R(string t, bool upright = false) =>
        "<m:r>" + (upright ? "<m:rPr><m:sty m:val=\"p\"/></m:rPr>" : "") + "<m:t xml:space=\"preserve\">" + SecurityElement.Escape(t) + "</m:t></m:r>";
    private static string E(string tag, List<string> items) => $"<m:{tag}>{string.Concat(items)}</m:{tag}>";

    private static int Close(string s, int i)
    {
        var d = 0;
        for (var j = i; j < s.Length; j++) { if (s[j] == '(') d++; else if (s[j] == ')' && --d == 0) return j; }
        return s.Length;
    }
    private static List<string> Args(string t)
    {
        var o = new List<string>(); int d = 0, st = 0;
        for (var j = 0; j < t.Length; j++)
        {
            var c = t[j];
            if (c == '(') d++; else if (c == ')') d--; else if (c == ',' && d == 0) { o.Add(t[st..j].Trim()); st = j + 1; }
        }
        o.Add(t[st..].Trim());
        return o;
    }
    private static string Arg(List<string> a, int i) => i < a.Count ? a[i] : "";
    private static int TopLevelEquals(string s, int from)
    {
        var d = 0;
        for (var j = from; j < s.Length; j++) { if (s[j] == '(') d++; else if (s[j] == ')') d--; else if (s[j] == '=' && d == 0) return j; }
        return s.Length;
    }

    private static List<string> Parse(string s)
    {
        var o = new List<string>(); var i = 0;
        while (i < s.Length)
        {
            var rest = s[i..];
            var m = Cmd().Match(rest);
            if (m.Success)
            {
                var k = m.Groups[1].Value; var c = Close(s, i + k.Length); var a = Args(s[Math.Min(s.Length, i + k.Length + 1)..Math.Min(s.Length, c)]);
                i = c + 1;
                switch (k)
                {
                    case "frac": o.Add($"<m:f>{E("num", Parse(Arg(a, 0)))}{E("den", Parse(Arg(a, 1)))}</m:f>"); break;
                    case "binom": o.Add($"<m:d><m:e><m:f><m:fPr><m:type m:val=\"noBar\"/></m:fPr>{E("num", Parse(Arg(a, 0)))}{E("den", Parse(Arg(a, 1)))}</m:f></m:e></m:d>"); break;
                    case "sqrt": o.Add($"<m:rad><m:radPr><m:degHide m:val=\"1\"/></m:radPr><m:deg/>{E("e", Parse(Arg(a, 0)))}</m:rad>"); break;
                    case "lim": o.Add($"<m:func><m:fName><m:limLow><m:e>{R("lim", true)}</m:e>{E("lim", Parse(Arg(a, 0)))}</m:limLow></m:fName><m:e/></m:func>"); break;
                    case "bar": o.Add($"<m:bar><m:barPr><m:pos m:val=\"top\"/></m:barPr>{E("e", Parse(Arg(a, 0)))}</m:bar>"); break;
                    case "abs": o.Add($"<m:d><m:dPr><m:begChr m:val=\"|\"/><m:endChr m:val=\"|\"/></m:dPr>{E("e", Parse(Arg(a, 0)))}</m:d>"); break;
                    case "vec": o.Add($"<m:acc><m:accPr><m:chr m:val=\"⃗\"/></m:accPr>{E("e", Parse(Arg(a, 0)))}</m:acc>"); break;
                    default:
                        {
                            // the big operator takes what follows it, up to the next "=" at the same level
                            var end = TopLevelEquals(s, i); var body = s[Math.Min(i, s.Length)..end]; i = end;
                            var lo = Arg(a, 0); var hi = Arg(a, 1);
                            o.Add("<m:nary><m:naryPr><m:chr m:val=\"" + Big[k] + "\"/><m:limLoc m:val=\"" + (k == "int" ? "subSup" : "undOvr") + "\"/>" +
                                  (lo.Length == 0 ? "<m:subHide m:val=\"1\"/>" : "") + (hi.Length == 0 ? "<m:supHide m:val=\"1\"/>" : "") + "</m:naryPr>" +
                                  E("sub", Parse(lo)) + E("sup", Parse(hi)) + E("e", Parse(body.TrimStart())) + "</m:nary>");
                            break;
                        }
                }
                continue;
            }
            var ch = s[i];
            if (ch is '^' or '_')
            {
                var g = Group(s, i + 1); i = g.Next;
                var b = Base(o);
                o.Add(ch == '^' ? $"<m:sSup>{E("e", b)}{E("sup", g.Items)}</m:sSup>" : $"<m:sSub>{E("e", b)}{E("sub", g.Items)}</m:sSub>");
                continue;
            }
            if ((m = Letters().Match(rest)).Success)
            {
                var w = m.Value;
                if (Greek.TryGetValue(w, out var gk)) { o.Add(R(gk)); i += w.Length; continue; }
                if (Fn.Contains(w)) { o.Add(R(w, true)); i += w.Length; continue; }
                o.Add(R(ch.ToString())); i++; continue;
            }
            if (ch == ' ')
            {
                // Word spaces maths by itself; keep a space only between two words ("Fixed cost")
                if (i > 0 && i + 1 < s.Length && char.IsLetter(s[i - 1]) && char.IsLetter(s[i + 1]) && !Fn.Contains(LastWord(s, i))) o.Add(R(" "));
                i++; continue;
            }
            if ((m = Number().Match(rest)).Success) { o.Add(R(m.Value)); i += m.Length; continue; }
            if ((m = Symbol().Match(rest)).Success) { o.Add(R(Sym[m.Value])); i += m.Length; continue; }
            o.Add(R(ch switch { '-' => "−", '*' => "·", _ => ch.ToString() }));
            i++;
        }
        return o;
    }

    private static string LastWord(string s, int i) { var j = i; while (j > 0 && char.IsLetter(s[j - 1])) j--; return s[j..i]; }

    /// <summary>The thing a ^ or _ sits on: the last item, or a whole ( … ) group drawn with brackets.</summary>
    private static List<string> Base(List<string> o)
    {
        if (o.Count == 0) return [R(" ")];
        var last = o[^1];
        if (last == R(")"))
        {
            var d = 0;
            for (var j = o.Count - 1; j >= 0; j--)
            {
                if (o[j] == R(")")) d++; else if (o[j] == R("(") && --d == 0)
                {
                    var inner = o.GetRange(j + 1, o.Count - j - 2); o.RemoveRange(j, o.Count - j);
                    return [$"<m:d><m:e>{string.Concat(inner)}</m:e></m:d>"];
                }
            }
        }
        o.RemoveAt(o.Count - 1);
        return [last];
    }

    private static (List<string> Items, int Next) Group(string s, int i)
    {
        if (i >= s.Length) return ([], i);
        if (s[i] == '(') { var c = Close(s, i); return (Parse(s[(i + 1)..Math.Min(c, s.Length)]), c + 1); }
        var m = Word().Match(s[i..]); var w = m.Success ? m.Value : s[i].ToString();
        return ([Greek.TryGetValue(w, out var g) ? R(g) : Fn.Contains(w) ? R(w, true) : R(w)], i + w.Length);
    }

    [GeneratedRegex(@"^(frac|sqrt|binom|sum|prod|int|lim|bar|abs|vec)\(")] private static partial Regex Cmd();
    [GeneratedRegex(@"^[A-Za-z]+")] private static partial Regex Letters();
    [GeneratedRegex(@"^\d+(\.\d+)?")] private static partial Regex Number();
    [GeneratedRegex(@"^(\+-|<=|>=|!=|->|\.\.\.)")] private static partial Regex Symbol();
    [GeneratedRegex(@"^([A-Za-z0-9Ͱ-Ͽ′']+|.)")] private static partial Regex Word();
}
