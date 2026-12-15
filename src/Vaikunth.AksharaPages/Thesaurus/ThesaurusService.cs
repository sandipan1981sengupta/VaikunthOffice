using System.IO.Compression;
using System.Reflection;

namespace Vaikunth.AksharaPages.Thesaurus;

/// <summary>
/// The Review › Thesaurus word list: meanings and synonyms from WordNet 3.1 (Princeton University, used under the WordNet
/// licence, see Data/WordNet-LICENSE.txt). The data ships inside this assembly as a gzipped text file and is read once,
/// on the first lookup (about 4 MB packed).
/// </summary>
public static class ThesaurusService
{
    sealed record Sense(char Pos, string[] Words, string Gloss, int[] Related, int[] Opposite);

    static readonly Lazy<(Sense[] Senses, Dictionary<string, int[]> Words)> Data = new(Load, LazyThreadSafetyMode.ExecutionAndPublication);

    static (Sense[], Dictionary<string, int[]>) Load()
    {
        var senses = new List<Sense>(118_000);
        var words = new Dictionary<string, int[]>(150_000, StringComparer.OrdinalIgnoreCase);
        using var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("Vaikunth.AksharaPages.Data.thesaurus.tsv.gz")
                      ?? throw new InvalidOperationException("Thesaurus data missing");
        using var gz = new GZipStream(s, CompressionMode.Decompress);
        using var r = new StreamReader(gz);
        static int[] Ids(string v) => v.Length == 0 ? [] : Array.ConvertAll(v.Split(','), int.Parse);
        string? line;
        while ((line = r.ReadLine()) is not null)
        {
            if (line.Length < 2 || line[0] == '#') continue;
            var t = line.Split('\t');
            if (t[0] == "S") senses.Add(new Sense(t[1][0], t[2].Split('|'), t[3], Ids(t[4]), Ids(t[5])));
            else if (t[0] == "W") words[t[1]] = Ids(t[2]);
        }
        return (senses.ToArray(), words);
    }

    static readonly Dictionary<char, string> PosName = new() { ['n'] = "noun", ['v'] = "verb", ['a'] = "adjective", ['r'] = "adverb" };

    /// <summary>Base forms to try for a typed word ("running" → "run", "cities" → "city").</summary>
    static IEnumerable<string> Forms(string w)
    {
        yield return w;
        (string end, string to)[] rules = [("ies", "y"), ("ves", "f"), ("es", ""), ("s", ""), ("ied", "y"), ("ed", ""), ("ed", "e"), ("ing", ""), ("ing", "e"), ("ier", "y"), ("iest", "y"), ("er", ""), ("est", ""), ("er", "e"), ("est", "e"), ("ly", "")];
        foreach (var (end, to) in rules)
            if (w.Length > end.Length + 2 && w.EndsWith(end, StringComparison.OrdinalIgnoreCase))
            {
                var b = w[..^end.Length] + to;
                yield return b;
                if (to == "" && b.Length > 3 && b[^1] == b[^2]) yield return b[..^1];   // "running" → "runn" → "run"
            }
    }

    public sealed record Meaning(string Pos, string Gloss, IReadOnlyList<string> Synonyms, IReadOnlyList<string> Related, IReadOnlyList<string> Opposites);
    public sealed record Result(string Word, string? Found, IReadOnlyList<Meaning> Meanings, IReadOnlyList<string> Suggestions);

    public static Result Lookup(string word)
    {
        word = (word ?? "").Trim().Trim('.', ',', ';', ':', '!', '?', '"', '\'', '(', ')').ToLowerInvariant();
        if (word.Length == 0 || word.Length > 60) return new Result(word, null, [], []);
        var (senses, words) = Data.Value;
        string? found = null; int[]? ids = null;
        foreach (var f in Forms(word)) if (words.TryGetValue(f, out ids)) { found = f; break; }
        if (ids is null || found is null)
        {
            // nothing: offer close spellings (same start, small edit distance)
            var sugg = words.Keys.Where(k => k.Length > 0 && char.ToLowerInvariant(k[0]) == word[0] && Math.Abs(k.Length - word.Length) <= 2 && !k.Contains(' '))
                .Select(k => (k, d: Distance(k, word))).Where(x => x.d <= 2).OrderBy(x => x.d).ThenBy(x => x.k.Length).Take(12).Select(x => x.k).ToList();
            return new Result(word, null, [], sugg);
        }
        var list = new List<Meaning>();
        foreach (var id in ids.Take(14))
        {
            var s = senses[id];
            List<string> Names(IEnumerable<int> rel) => rel.SelectMany(i => senses[i].Words).Where(w => !w.Equals(found, StringComparison.OrdinalIgnoreCase)).Distinct(StringComparer.OrdinalIgnoreCase).Take(16).ToList();
            var syn = s.Words.Where(w => !w.Equals(found, StringComparison.OrdinalIgnoreCase)).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            var rel = Names(s.Related).Where(w => !syn.Contains(w, StringComparer.OrdinalIgnoreCase)).ToList();
            var ant = Names(s.Opposite);
            // an adjective's opposite often sits on its head word: borrow it through the "similar" links
            if (ant.Count == 0 && s.Pos == 'a') ant = Names(s.Related.SelectMany(i => senses[i].Opposite));
            if (syn.Count == 0 && rel.Count == 0 && ant.Count == 0) continue;
            list.Add(new Meaning(PosName.GetValueOrDefault(s.Pos, "word"), s.Gloss, syn, rel, ant));
        }
        return new Result(word, found, list, []);
    }

    static int Distance(string a, string b)
    {
        var d = new int[b.Length + 1];
        for (var j = 0; j <= b.Length; j++) d[j] = j;
        for (var i = 1; i <= a.Length; i++)
        {
            int prev = d[0]; d[0] = i;
            for (var j = 1; j <= b.Length; j++)
            {
                var t = d[j];
                d[j] = Math.Min(Math.Min(d[j] + 1, d[j - 1] + 1), prev + (char.ToLowerInvariant(a[i - 1]) == b[j - 1] ? 0 : 1));
                prev = t;
            }
        }
        return d[b.Length];
    }
}
