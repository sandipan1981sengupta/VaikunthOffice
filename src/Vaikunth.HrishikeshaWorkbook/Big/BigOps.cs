using System.Text;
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

    /// <summary>Sorts rows r1..r2 of columns c1..c2 by column `by` (header row stays when header = true). Cells outside the columns don't move.
    /// Works a tile at a time, so memory stays small however big the sheet is: it reads the sort column, sorts the row numbers,
    /// then sends every moved cell to the tile it lands in (through small files on disk) and rewrites each tile once.</summary>
    public static int Sort(BigBook book, string sheet, int c1, int r1, int c2, int r2, int by, bool desc, bool header)
    {
        var tiles = book.Tiles(sheet).ToList();
        if (tiles.Count == 0) return 0;
        int C1 = c1 / BigBook.TileCols, C2 = c2 / BigBook.TileCols;
        // the last row that holds anything in the columns being sorted
        var maxRow = 0;
        foreach (var R in tiles.Where(t => t.C >= C1 && t.C <= C2).Select(t => t.R).Distinct().OrderByDescending(x => x))
        {
            foreach (var C in Enumerable.Range(C1, C2 - C1 + 1))
                foreach (var key in book.ReadTile(sheet, R, C).Keys)
                    if (Addr.TryParse(key, out var c, out var r) && c >= c1 && c <= c2 && r > maxRow) maxRow = r;
            if (maxRow > 0) break;
        }
        r2 = Math.Min(r2, maxRow);
        if (header) r1++;
        if (r2 <= r1) return 0;
        var count = r2 - r1 + 1;

        // 1. the sort keys (one column only)
        var keys = new object?[count];
        var KC = by / BigBook.TileCols;
        foreach (var (R, C) in tiles.Where(t => t.C == KC && t.R >= (r1 - 1) / BigBook.TileRows && t.R <= (r2 - 1) / BigBook.TileRows))
            foreach (var kv in book.ReadTile(sheet, R, C))
                if (Addr.TryParse(kv.Key, out var c, out var r) && c == by && r >= r1 && r <= r2) keys[r - r1] = ValueOf(kv.Value);
        static int Rank(object? v) => v is double ? 0 : v is string s && s.Length > 0 ? 1 : v is bool ? 2 : 3;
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
        var order = new int[count];
        for (var i = 0; i < count; i++) order[i] = i;
        Array.Sort(order, Cmp);
        var dest = new int[count];   // dest[source row offset] = new row
        for (var i = 0; i < count; i++) dest[order[i]] = r1 + i;
        keys = null!;

        // 2. every moved cell goes to the tile it lands in; buffers spill to small files so memory stays bounded
        var spill = Path.Combine(Path.GetTempPath(), "vk-sort-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(spill);
        // a workbook with a password never has its cells written to disk unencrypted: it sorts in memory
        var canSpill = !book.IsProtected;
        var buf = new Dictionary<(int R, int C), StringBuilder>(); long buffered = 0;
        string SpillPath((int R, int C) t) => Path.Combine(spill, t.R + "_" + t.C + ".txt");
        void Flush((int R, int C) t, StringBuilder sb) { File.AppendAllText(SpillPath(t), sb.ToString()); buffered -= sb.Length; sb.Clear(); }
        int RT1 = (r1 - 1) / BigBook.TileRows, RT2 = (r2 - 1) / BigBook.TileRows;
        var touched = new HashSet<(int R, int C)>();
        try
        {
            foreach (var (R, C) in tiles.Where(t => t.C >= C1 && t.C <= C2 && t.R >= RT1 && t.R <= RT2).ToList())
            {
                touched.Add((R, C));
                foreach (var kv in book.ReadTile(sheet, R, C))
                {
                    if (!Addr.TryParse(kv.Key, out var c, out var r) || c < c1 || c > c2 || r < r1 || r > r2) continue;
                    var to = dest[r - r1]; var j = kv.Value;
                    if (to != r && j.Contains("\"input\":\"=", StringComparison.Ordinal))
                    {
                        var input = InputOf(j);
                        if (input.StartsWith('=')) { var node = JsonNode.Parse(j)!.AsObject(); node["input"] = FormulaRefs.Shift(input, 0, to - r); j = node.ToJsonString(XlsxImport.Json); }
                    }
                    var t = BigBook.TileOf(c, to); touched.Add(t);
                    if (!buf.TryGetValue(t, out var sb)) buf[t] = sb = new StringBuilder();
                    // one cell per line: address TAB json (cell JSON never holds a raw newline)
                    sb.Append(Addr.Name(c, to)).Append('\t').Append(j).Append('\n');
                    buffered += Addr.Name(c, to).Length + j.Length + 2;
                    if (canSpill && sb.Length > 1 << 16) Flush(t, sb);
                }
                if (canSpill && buffered > 128L << 20) foreach (var kv in buf) if (kv.Value.Length > 0) Flush(kv.Key, kv.Value);
            }
            if (canSpill) { foreach (var kv in buf) if (kv.Value.Length > 0) Flush(kv.Key, kv.Value); buf.Clear(); }

            // 3. each touched tile: drop the cells of the sorted block, put in what lands there
            foreach (var (R, C) in touched)
            {
                var map = book.ReadTile(sheet, R, C);
                foreach (var key in map.Keys.ToList())
                    if (Addr.TryParse(key, out var c, out var r) && c >= c1 && c <= c2 && r >= r1 && r <= r2) map.Remove(key);
                var path = SpillPath((R, C));
                IEnumerable<string> lines = File.Exists(path) ? File.ReadLines(path) : Enumerable.Empty<string>();
                if (!canSpill && buf.TryGetValue((R, C), out var mem)) lines = mem.ToString().Split('\n');
                foreach (var line in lines)
                    {
                        var tab = line.IndexOf('\t'); if (tab <= 0) continue;
                        map[line[..tab]] = line[(tab + 1)..];
                    }
                book.WriteTile(sheet, R, C, map);
            }
        }
        finally { try { Directory.Delete(spill, true); } catch { } }
        return count;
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
