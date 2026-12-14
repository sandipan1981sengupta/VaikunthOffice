using System.Collections.Concurrent;
using System.IO.Compression;
using System.Text;
using System.Text.Json;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;

namespace Vaikunth.HrishikeshaWorkbook.Big;

/// <summary>
/// Large-file mode of Hrishikesha Workbook. A big workbook keeps its sheet settings in the normal file ({doc}.json, a small
/// "stub" without cells) and its cells in a folder next to it, as compressed tiles of 200 rows × 50 columns:
///   {client}/Workbook/{doc}.big/{sheet id}/{R}_{C}.json.gz   (R = (row-1)/200, C = column/50)
/// Each tile is one JSON object { "A1": { "input": "...", ... }, ... }, the same cell shape the browser uses.
/// The browser fetches only the tiles on screen (and the ones its formulas read); the database never holds cells.
/// </summary>
public sealed class BigBook
{
    public const int TileRows = 200, TileCols = 50;
    private static readonly ConcurrentDictionary<string, SemaphoreSlim> Locks = new();
    private static readonly UTF8Encoding Utf8 = new(false);

    public string Dir { get; }

    public BigBook(IDocumentFileStore files, Guid tenantId, Guid documentId)
    {
        var json = files.PathFor(tenantId, SuiteApp.Workbook, documentId);
        Dir = files.FullPathOf(json[..^".json".Length] + ".big");
    }

    /// <summary>A folder (used while a file is being imported, before it has an id).</summary>
    public BigBook(string dir) { Dir = dir; }

    public bool Exists => Directory.Exists(Dir);

    /// <summary>One writer at a time per workbook.</summary>
    public SemaphoreSlim Lock => Locks.GetOrAdd(Dir, _ => new SemaphoreSlim(1, 1));

    public static bool ValidSheetId(string? id) => !string.IsNullOrEmpty(id) && id.Length <= 40 && id.All(ch => char.IsAsciiLetterOrDigit(ch) || ch == '-' || ch == '_');

    private string SheetDir(string sheet)
    {
        if (!ValidSheetId(sheet)) throw new ArgumentException("Bad sheet id.");
        return Path.Combine(Dir, sheet);
    }

    public string TilePath(string sheet, int R, int C) => Path.Combine(SheetDir(sheet), $"{R}_{C}.json.gz");
    public static (int R, int C) TileOf(int col, int row) => ((row - 1) / TileRows, col / TileCols);

    /// <summary>Bytes on disk (counted towards the client's storage).</summary>
    public long Bytes()
    {
        if (!Directory.Exists(Dir)) return 0;
        long n = 0;
        foreach (var f in Directory.EnumerateFiles(Dir, "*", SearchOption.AllDirectories)) { try { n += new FileInfo(f).Length; } catch { } }
        return n;
    }

    public IEnumerable<(int R, int C)> Tiles(string sheet)
    {
        var d = SheetDir(sheet);
        if (!Directory.Exists(d)) yield break;
        foreach (var f in Directory.EnumerateFiles(d, "*.json.gz"))
        {
            var n = Path.GetFileName(f)[..^".json.gz".Length].Split('_');
            if (n.Length == 2 && int.TryParse(n[0], out var R) && int.TryParse(n[1], out var C)) yield return (R, C);
        }
    }

    // ------------------------------------------------------------ reading and writing one tile

    /// <summary>The tile's cells: address → the cell's JSON text.</summary>
    public Dictionary<string, string> ReadTile(string sheet, int R, int C)
    {
        var path = TilePath(sheet, R, C);
        var map = new Dictionary<string, string>(StringComparer.Ordinal);
        if (!File.Exists(path)) return map;
        using var fs = File.OpenRead(path);
        using var gz = new GZipStream(fs, CompressionMode.Decompress);
        using var doc = JsonDocument.Parse(gz);
        foreach (var p in doc.RootElement.EnumerateObject()) map[p.Name] = p.Value.GetRawText();
        return map;
    }

    /// <summary>The tile's JSON text as stored, without parsing it (fast pre-checks).</summary>
    public string ReadTileText(string sheet, int R, int C)
    {
        var path = TilePath(sheet, R, C);
        if (!File.Exists(path)) return "";
        using var fs = File.OpenRead(path);
        using var gz = new GZipStream(fs, CompressionMode.Decompress);
        using var rd = new StreamReader(gz, System.Text.Encoding.UTF8);
        return rd.ReadToEnd();
    }

    /// <summary>Writes a tile (or removes it when it has no cells). Atomic: a temporary file is moved over the old one.</summary>
    public void WriteTile(string sheet, int R, int C, IEnumerable<KeyValuePair<string, string>> cells)
    {
        var path = TilePath(sheet, R, C);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var tmp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        var any = false;
        using (var fs = File.Create(tmp))
        using (var gz = new GZipStream(fs, CompressionLevel.Fastest))
        using (var w = new StreamWriter(gz, Utf8, 1 << 16))
        {
            w.Write('{');
            foreach (var kv in cells)
            {
                if (any) w.Write(',');
                w.Write('"'); w.Write(kv.Key); w.Write("\":"); w.Write(kv.Value);
                any = true;
            }
            w.Write('}');
        }
        if (!any) { File.Delete(tmp); if (File.Exists(path)) File.Delete(path); return; }
        File.Move(tmp, path, overwrite: true);
    }

    // ------------------------------------------------------------ edits from the browser

    /// <summary>Puts cells in (JSON text) or takes them out (null). Grouped by tile, so each tile is read and written once.</summary>
    public int ApplyEdits(string sheet, IDictionary<string, string?> cells)
    {
        var byTile = new Dictionary<(int, int), List<KeyValuePair<string, string?>>>();
        foreach (var kv in cells)
        {
            if (!Addr.TryParse(kv.Key, out var c, out var r)) continue;
            var t = TileOf(c, r);
            if (!byTile.TryGetValue(t, out var list)) byTile[t] = list = new();
            list.Add(new(Addr.Name(c, r), kv.Value));
        }
        foreach (var (t, list) in byTile)
        {
            var map = ReadTile(sheet, t.Item1, t.Item2);
            foreach (var kv in list) { if (kv.Value is null) map.Remove(kv.Key); else map[kv.Key] = kv.Value; }
            WriteTile(sheet, t.Item1, t.Item2, map);
        }
        return cells.Count;
    }

    // ------------------------------------------------------------ whole sheets (sorting, inserting rows, copying)

    /// <summary>Every cell of a sheet, keyed by (column, row). Used by operations that move rows about.</summary>
    public Dictionary<(int c, int r), string> LoadSheet(string sheet)
    {
        var all = new Dictionary<(int, int), string>();
        foreach (var (R, C) in Tiles(sheet).ToList())
            foreach (var kv in ReadTile(sheet, R, C))
                if (Addr.TryParse(kv.Key, out var c, out var r)) all[(c, r)] = kv.Value;
        return all;
    }

    /// <summary>Replaces a sheet's cells with these.</summary>
    public void WriteSheet(string sheet, Dictionary<(int c, int r), string> cells)
    {
        var groups = new Dictionary<(int, int), List<KeyValuePair<string, string>>>();
        foreach (var kv in cells)
        {
            var t = TileOf(kv.Key.c, kv.Key.r);
            if (!groups.TryGetValue(t, out var l)) groups[t] = l = new();
            l.Add(new(Addr.Name(kv.Key.c, kv.Key.r), kv.Value));
        }
        foreach (var t in Tiles(sheet).ToList()) if (!groups.ContainsKey(t)) File.Delete(TilePath(sheet, t.R, t.C));
        foreach (var (t, l) in groups) WriteTile(sheet, t.Item1, t.Item2, l);
    }

    /// <summary>Calls fn for each band of 200 rows, with that band's cells in row then column order (for downloads).</summary>
    public void EachBand(string sheet, Action<int, List<(int c, int r, string json)>> fn)
    {
        var tiles = Tiles(sheet).GroupBy(t => t.R).OrderBy(g => g.Key);
        foreach (var band in tiles)
        {
            var list = new List<(int, int, string)>();
            foreach (var t in band)
                foreach (var kv in ReadTile(sheet, t.R, t.C))
                    if (Addr.TryParse(kv.Key, out var c, out var r)) list.Add((c, r, kv.Value));
            list.Sort((a, b) => a.Item2 != b.Item2 ? a.Item2.CompareTo(b.Item2) : a.Item1.CompareTo(b.Item1));
            fn(band.Key, list);
        }
    }

    public void CopySheet(string from, string to)
    {
        var src = SheetDir(from); var dst = SheetDir(to);
        if (!Directory.Exists(src)) return;
        Directory.CreateDirectory(dst);
        foreach (var f in Directory.EnumerateFiles(src, "*.json.gz")) File.Copy(f, Path.Combine(dst, Path.GetFileName(f)), overwrite: true);
    }

    public void DeleteSheet(string sheet)
    {
        var d = SheetDir(sheet);
        if (Directory.Exists(d)) Directory.Delete(d, recursive: true);
    }

    /// <summary>Reads the "big" part of a stub: { v, sheets: [...] } and the sheet ids in order. Null when the content isn't a big workbook.</summary>
    public static BigStub? StubOf(string? content)
    {
        if (string.IsNullOrEmpty(content) || content.IndexOf("\"big\"", StringComparison.Ordinal) < 0) return null;
        try
        {
            using var doc = JsonDocument.Parse(content);
            if (!doc.RootElement.TryGetProperty("big", out var big) || big.ValueKind != JsonValueKind.Object) return null;
            var stub = new BigStub();
            if (big.TryGetProperty("doc", out var d) && Guid.TryParse(d.GetString(), out var g)) stub.Doc = g;
            if (doc.RootElement.TryGetProperty("sheets", out var sheets))
                foreach (var s in sheets.EnumerateArray())
                    stub.Sheets.Add(new BigSheetInfo(
                        s.TryGetProperty("bigId", out var id) ? id.GetString() ?? "" : "",
                        s.TryGetProperty("name", out var n) ? n.GetString() ?? "Sheet" : "Sheet",
                        s.TryGetProperty("rows", out var rr) && rr.TryGetInt32(out var ri) ? ri : 100,
                        s.TryGetProperty("cols", out var cc) && cc.TryGetInt32(out var ci) ? ci : 26));
            return stub;
        }
        catch (JsonException) { return null; }
    }
}

public sealed class BigStub
{
    public Guid? Doc { get; set; }
    public List<BigSheetInfo> Sheets { get; } = new();
}

public sealed record BigSheetInfo(string Id, string Name, int Rows, int Cols);

/// <summary>A1 addresses: column index from 0, row number from 1.</summary>
public static class Addr
{
    public static bool TryParse(string a, out int col, out int row)
    {
        col = -1; row = 0;
        int i = 0, c = 0;
        while (i < a.Length && a[i] is >= 'A' and <= 'Z') { c = c * 26 + (a[i] - 'A' + 1); i++; }
        if (i == 0 || i > 3 || i == a.Length) return false;
        if (!int.TryParse(a.AsSpan(i), System.Globalization.NumberStyles.None, null, out row) || row < 1 || row > 1048576) return false;
        col = c - 1;
        return col < 16384;
    }

    public static string Col(int c)
    {
        var s = ""; c++;
        while (c > 0) { var m = (c - 1) % 26; s = (char)('A' + m) + s; c = (c - 1) / 26; }
        return s;
    }

    public static string Name(int c, int r) => Col(c) + r.ToString(System.Globalization.CultureInfo.InvariantCulture);

    public static int ColIndex(string letters)
    {
        int c = 0;
        foreach (var ch in letters.ToUpperInvariant()) c = c * 26 + (ch - 'A' + 1);
        return c - 1;
    }
}
