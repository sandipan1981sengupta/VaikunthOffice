using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Vaikunth.HrishikeshaWorkbook.Big;

/// <summary>Work on a whole large sheet, done on the server so the browser never has to hold it: totals of a selection,
/// sorting, finding and replacing, clearing, inserting and deleting rows or columns, renaming a sheet.</summary>
public static class BigOps
{
    /// <summary>A cell's value for maths and sorting: the saved answer of a formula, else the typed value.</summary>
    public static object? ValueOf(string json)
    {
        using var d = JsonDocument.Parse(json);
        var root = d.RootElement;
        var input = root.TryGetProperty("input", out var i) && i.ValueKind == JsonValueKind.String ? i.GetString() ?? "" : "";
        if (input.StartsWith('='))
        {
            if (!root.TryGetProperty("cv", out var cv)) return null;
            return cv.ValueKind switch { JsonValueKind.Number => cv.GetDouble(), JsonValueKind.True => true, JsonValueKind.False => false, JsonValueKind.String => cv.GetString(), _ => null };
        }
        if (input.Length == 0) return null;
        if (input[0] == '\'') return input[1..];
        if (root.TryGetProperty("format", out var f) && f.ValueKind == JsonValueKind.String && f.GetString() == "text") return input;
        if (double.TryParse(input.Replace(",", ""), NumberStyles.Float, CultureInfo.InvariantCulture, out var n)) return n;
        if (input.EndsWith('%') && double.TryParse(input[..^1], NumberStyles.Float, CultureInfo.InvariantCulture, out var p)) return p / 100;
        if (input.Equals("TRUE", StringComparison.OrdinalIgnoreCase)) return true;
        if (input.Equals("FALSE", StringComparison.OrdinalIgnoreCase)) return false;
        return input;
    }

    private static string InputOf(string json)
    {
        using var d = JsonDocument.Parse(json);
        return d.RootElement.TryGetProperty("input", out var i) && i.ValueKind == JsonValueKind.String ? i.GetString() ?? "" : "";
    }

    private static IEnumerable<(int R, int C)> TilesIn(BigBook book, string sheet, int c1, int r1, int c2, int r2)
    {
        int R1 = (r1 - 1) / BigBook.TileRows, R2 = (r2 - 1) / BigBook.TileRows, C1 = c1 / BigBook.TileCols, C2 = c2 / BigBook.TileCols;
        return book.Tiles(sheet).Where(t => t.R >= R1 && t.R <= R2 && t.C >= C1 && t.C <= C2).ToList();
    }

    // ------------------------------------------------------------ totals (status bar)

    public static object Stats(BigBook book, string sheet, int c1, int r1, int c2, int r2)
    {
        double sum = 0, min = double.MaxValue, max = double.MinValue; long nums = 0, count = 0;
        foreach (var (R, C) in TilesIn(book, sheet, c1, r1, c2, r2))
            foreach (var kv in book.ReadTile(sheet, R, C))
            {
                if (!Addr.TryParse(kv.Key, out var c, out var r) || c < c1 || c > c2 || r < r1 || r > r2) continue;
                var v = ValueOf(kv.Value);
                if (v is null || (v is string s && s.Length == 0)) continue;
                count++;
                if (v is double d) { nums++; sum += d; if (d < min) min = d; if (d > max) max = d; }
            }
        return new { ok = true, count, nums, sum, avg = nums > 0 ? sum / nums : 0, min = nums > 0 ? min : 0, max = nums > 0 ? max : 0 };
    }

    // ------------------------------------------------------------ find and replace

    public static object Find(BigBook book, IEnumerable<(string id, string name)> sheets, string text, bool matchCase, bool whole, bool inFormulas, int limit = 500)
    {
        var cmp = matchCase ? StringComparison.Ordinal : StringComparison.OrdinalIgnoreCase;
        var plain = text.IndexOfAny(new[] { '"', '\\', '<', '>', '&', '\'' }) < 0 && text.All(ch => ch >= ' ' && ch < 127);   // stored JSON may escape other characters
        var list = sheets.ToList();
        var per = new List<object>[list.Count]; var full = new bool[list.Count];
        // sheets are searched side by side; each tile is first checked as plain text, and only tiles that can match are parsed
        Parallel.For(0, list.Count, new ParallelOptions { MaxDegreeOfParallelism = Math.Max(2, Environment.ProcessorCount) }, k =>
        {
            var (id, name) = list[k]; var hits = new List<object>();
            foreach (var (R, C) in book.Tiles(id).OrderBy(t => t.R).ThenBy(t => t.C))
            {
                if (plain && book.ReadTileText(id, R, C).IndexOf(text, cmp) < 0) continue;
                foreach (var kv in book.ReadTile(id, R, C))
                {
                    if (plain && kv.Value.IndexOf(text, cmp) < 0) continue;
                    var input = InputOf(kv.Value);
                    var shown = input.StartsWith('=') && !inFormulas ? ValueOf(kv.Value)?.ToString() ?? "" : input.StartsWith('\'') ? input[1..] : input;
                    var ok = whole ? string.Equals(shown, text, cmp) : shown.Contains(text, cmp);
                    if (!ok) continue;
                    if (hits.Count >= limit) { full[k] = true; break; }
                    hits.Add(new { sheet = id, name, a = kv.Key, text = shown.Length > 80 ? shown[..80] : shown });
                }
                if (full[k]) break;
            }
            per[k] = hits;
        });
        var all = per.SelectMany(h => h).ToList();
        var more = full.Any(f => f) || all.Count > limit;
        if (all.Count > limit) all = all.Take(limit).ToList();
        return new { ok = true, hits = all, more };
    }

    public static int Replace(BigBook book, string sheet, string find, string with, bool matchCase)
    {
        var cmp = matchCase ? StringComparison.Ordinal : StringComparison.OrdinalIgnoreCase;
        var n = 0;
        foreach (var (R, C) in book.Tiles(sheet).ToList())
        {
            var map = book.ReadTile(sheet, R, C); var changed = false;
            foreach (var key in map.Keys.ToList())
            {
                var node = JsonNode.Parse(map[key])!.AsObject();
                var input = node["input"]?.GetValue<string>() ?? "";
                if (!input.Contains(find, cmp)) continue;
                node["input"] = input.Replace(find, with, cmp);
                node.Remove("cv");
                map[key] = node.ToJsonString(XlsxImport.Json); changed = true; n++;
            }
            if (changed) book.WriteTile(sheet, R, C, map);
        }
        return n;
    }

    // ------------------------------------------------------------ clearing

    /// <summary>what: "all" (cells go), "contents" (keep the looks), "formats" (keep the values).</summary>
    public static int Clear(BigBook book, string sheet, int c1, int r1, int c2, int r2, string what)
    {
        var n = 0;
        foreach (var (R, C) in TilesIn(book, sheet, c1, r1, c2, r2))
        {
            var map = book.ReadTile(sheet, R, C); var changed = false;
            foreach (var key in map.Keys.ToList())
            {
                if (!Addr.TryParse(key, out var c, out var r) || c < c1 || c > c2 || r < r1 || r > r2) continue;
                changed = true; n++;
                if (what == "all") { map.Remove(key); continue; }
                var node = JsonNode.Parse(map[key])!.AsObject();
                if (what == "contents") { node["input"] = ""; node.Remove("cv"); if (node.Count <= 1) { map.Remove(key); continue; } }
                else { var keep = new JsonObject { ["input"] = node["input"]?.DeepClone() }; if (node["cv"] is JsonNode cv) keep["cv"] = cv.DeepClone(); node = keep; if ((node["input"]?.GetValue<string>() ?? "") == "") { map.Remove(key); continue; } }
                map[key] = node.ToJsonString(XlsxImport.Json);
            }
            if (changed) book.WriteTile(sheet, R, C, map);
        }
        return n;
    }

    // ------------------------------------------------------------ sorting

    /// <summary>Sorts rows r1..r2 of columns c1..c2 by column `by` (header row stays when header = true). Cells outside the columns don't move.</summary>
    public static int Sort(BigBook book, string sheet, int c1, int r1, int c2, int r2, int by, bool desc, bool header)
    {
        var all = book.LoadSheet(sheet);
        var maxRow = all.Count == 0 ? 0 : all.Keys.Max(k => k.r);
        r2 = Math.Min(r2, maxRow);
        if (header) r1++;
        if (r2 <= r1) return 0;
        var rows = Enumerable.Range(r1, r2 - r1 + 1).ToList();
        var keys = rows.ToDictionary(r => r, r => all.TryGetValue((by, r), out var j) ? ValueOf(j) : null);
        int Rank(object? v) => v is double ? 0 : v is string s && s.Length > 0 ? 1 : v is bool ? 2 : 3;
        int Cmp(int a, int b)
        {
            object? x = keys[a], y = keys[b];
            int ra = Rank(x), rb = Rank(y);
            if (ra == 3 || rb == 3) return ra != rb ? ra.CompareTo(rb) : a.CompareTo(b);   // empty cells always last
            int res = ra != rb ? ra.CompareTo(rb)
                : x is double dx ? dx.CompareTo((double)y!)
                : x is string sx ? string.Compare(sx, (string)y!, StringComparison.CurrentCultureIgnoreCase)
                : ((bool)x!).CompareTo((bool)y!);
            if (desc) res = -res;
            return res != 0 ? res : a.CompareTo(b);
        }
        var order = rows.ToList(); order.Sort(Cmp);
        var moved = new Dictionary<(int, int), string>();
        for (var i = 0; i < order.Count; i++)
        {
            int from = order[i], to = rows[i];
            for (var c = c1; c <= c2; c++)
            {
                if (!all.TryGetValue((c, from), out var j)) continue;
                var input = InputOf(j);
                if (input.StartsWith('=') && from != to)
                {
                    var node = JsonNode.Parse(j)!.AsObject(); node["input"] = FormulaRefs.Shift(input, 0, to - from); j = node.ToJsonString(XlsxImport.Json);
                }
                moved[(c, to)] = j;
            }
        }
        foreach (var r in rows) for (var c = c1; c <= c2; c++) all.Remove((c, r));
        foreach (var kv in moved) all[kv.Key] = kv.Value;
        book.WriteSheet(sheet, all);
        return order.Count;
    }

    // ------------------------------------------------------------ inserting and deleting rows / columns

    /// <summary>Moves the cells of `sheet` and fixes formulas in every sheet that point at it.</summary>
    public static void Shift(BigBook book, IReadOnlyList<(string id, string name)> sheets, string sheet, bool rows, int at, int delta)
    {
        // Works tile by tile and rewrites only the tiles that change: tiles before the insert point
        // on this sheet, and every tile on other sheets whose formulas don't point here, stay as they are.
        var name = sheets.First(s => s.id == sheet).name;
        var nameCheck = name.All(ch => ch >= ' ' && ch < 127 && ch != '\'' && ch != '"' && ch != '\\');
        Parallel.ForEach(sheets, new ParallelOptions { MaxDegreeOfParallelism = Math.Max(2, Environment.ProcessorCount) }, sh =>
        {
            var (id, onName) = sh;
            var target = id == sheet;
            var result = new Dictionary<(int R, int C), Dictionary<string, string>>();
            var moved = new List<(int c, int r, string j)>();
            foreach (var (R, C) in book.Tiles(id).ToList())
            {
                var reach = target && (rows ? R * BigBook.TileRows + BigBook.TileRows >= at : C * BigBook.TileCols + BigBook.TileCols - 1 >= at);
                if (!reach)
                {
                    // a tile that doesn't move only changes if it has formulas that can point at the shifted sheet
                    var text = book.ReadTileText(id, R, C);
                    if (!text.Contains("\"input\":\"=", StringComparison.Ordinal)) continue;
                    if (!target && nameCheck && !text.Contains(name, StringComparison.OrdinalIgnoreCase)) continue;
                }
                var cells = book.ReadTile(id, R, C);
                var changed = false; var keep = new Dictionary<string, string>(cells.Count);
                foreach (var kv in cells)
                {
                    if (!Addr.TryParse(kv.Key, out var c, out var r)) continue;
                    var j = kv.Value; var move = false;
                    if (reach)
                    {
                        var i = rows ? r : c;
                        if (i >= at)
                        {
                            changed = true;
                            if (delta < 0 && i < at - delta) continue;   // deleted
                            i += delta; if (rows) r = i; else c = i;
                            if (r < 1 || r > 1048576 || c < 0 || c > 16383) continue;
                            move = true;
                        }
                    }
                    if (j.Contains("\"input\":\"=", StringComparison.Ordinal))
                    {
                        var node = JsonNode.Parse(j)!.AsObject(); var f = node["input"]!.GetValue<string>();
                        var f2 = FormulaRefs.Adjust(f, onName, name, rows, at, delta);
                        if (f2 != f) { node["input"] = f2; j = node.ToJsonString(XlsxImport.Json); changed = true; }
                    }
                    if (move) moved.Add((c, r, j)); else keep[kv.Key] = j;
                }
                if (changed) result[(R, C)] = keep;
            }
            foreach (var (c, r, j) in moved)
            {
                var t = BigBook.TileOf(c, r);
                if (!result.TryGetValue(t, out var dst)) { dst = book.ReadTile(id, t.R, t.C); result[t] = dst; }
                dst[Addr.Name(c, r)] = j;
            }
            foreach (var kv in result) book.WriteTile(id, kv.Key.R, kv.Key.C, kv.Value);
        });
    }

    public static void RenameRefs(BigBook book, IEnumerable<string> sheetIds, string oldName, string newName)
    {
        foreach (var id in sheetIds)
            foreach (var (R, C) in book.Tiles(id).ToList())
            {
                var map = book.ReadTile(id, R, C); var changed = false;
                foreach (var key in map.Keys.ToList())
                {
                    if (!map[key].Contains("\"input\":\"=", StringComparison.Ordinal)) continue;
                    var node = JsonNode.Parse(map[key])!.AsObject(); var f = node["input"]!.GetValue<string>();
                    var f2 = FormulaRefs.RenameSheet(f, oldName, newName);
                    if (f2 == f) continue;
                    node["input"] = f2; map[key] = node.ToJsonString(XlsxImport.Json); changed = true;
                }
                if (changed) book.WriteTile(id, R, C, map);
            }
    }
}
