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

    public static bool ValidSheetId(string? id) => !string.IsNullOrEmpty(id) && id != UndoDir && id.Length <= 40 && id.All(ch => char.IsAsciiLetterOrDigit(ch) || ch == '-' || ch == '_');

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
        var undo = Path.Combine(Dir, UndoDir) + Path.DirectorySeparatorChar;
        foreach (var f in Directory.EnumerateFiles(Dir, "*", SearchOption.AllDirectories)) { if (f.StartsWith(undo, StringComparison.Ordinal)) continue; try { n += new FileInfo(f).Length; } catch { } }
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
        using var fs = OpenPlain(path);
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
        using var fs = OpenPlain(path);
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
        var secret = IsProtected;
        if (secret && Key is null) throw new BigLockedException();
        using (var fs = secret ? (Stream)new MemoryStream() : File.Create(tmp))
        {
        using (var gz = new GZipStream(fs, CompressionLevel.Fastest, leaveOpen: true))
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
        if (secret && any) File.WriteAllBytes(tmp, Seal(((MemoryStream)fs).ToArray(), Key!));
        }
        Keep(path);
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
        foreach (var t in Tiles(sheet).ToList()) if (!groups.ContainsKey(t)) { Keep(TilePath(sheet, t.R, t.C)); File.Delete(TilePath(sheet, t.R, t.C)); }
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
        foreach (var f in Directory.EnumerateFiles(src, "*.json.gz")) { var to2 = Path.Combine(dst, Path.GetFileName(f)); Keep(to2); File.Copy(f, to2, overwrite: true); }
    }

    public void DeleteSheet(string sheet)
    {
        var d = SheetDir(sheet);
        if (!Directory.Exists(d)) return;
        if (_rec is not null) foreach (var f in Directory.EnumerateFiles(d, "*.json.gz")) Keep(f);
        Directory.Delete(d, recursive: true);
    }

    // ------------------------------------------------------------ password: tiles sealed with AES-GCM on the server
    // A protected book has {doc}.big/lock.json (salt, a check value, the hint). Each tile file is then
    //   "VKE1" + nonce (12) + tag (16) + the gzip bytes, encrypted with a key made from the password (PBKDF2-SHA256, 250,000 rounds).
    // The key is never written down: after someone types the password it is kept in memory for that person's browser session for a few hours.
    private const string LockFile = "lock.json";
    private static readonly byte[] Magic = "VKE1"u8.ToArray();
    private static readonly ConcurrentDictionary<(string who, string dir), (byte[] key, DateTime until)> Keys = new();
    /// <summary>The key for this request (set by the controller from the person's unlocked keys).</summary>
    public byte[]? Key { get; set; }
    public bool IsProtected => File.Exists(Path.Combine(Dir, LockFile));
    public bool Locked => IsProtected && Key is null;

    public sealed class LockInfo { public string Salt { get; set; } = ""; public string Check { get; set; } = ""; public string? Hint { get; set; } }
    public LockInfo? ReadLock() { var f = Path.Combine(Dir, LockFile); return File.Exists(f) ? JsonSerializer.Deserialize<LockInfo>(File.ReadAllText(f)) : null; }

    /// <summary>Puts the person's key on this request if they unlocked the book lately.</summary>
    public BigBook WithKeyOf(string who)
    {
        if (Keys.TryGetValue((who, Dir), out var k) && k.until > DateTime.UtcNow) { Key = k.key; Keys[(who, Dir)] = (k.key, DateTime.UtcNow.AddHours(8)); }
        return this;
    }

    private static byte[] Derive(string password, byte[] salt) => System.Security.Cryptography.Rfc2898DeriveBytes.Pbkdf2(password, salt, 250_000, System.Security.Cryptography.HashAlgorithmName.SHA256, 32);

    private static byte[] Seal(byte[] plain, byte[] key)
    {
        var nonce = System.Security.Cryptography.RandomNumberGenerator.GetBytes(12);
        var tag = new byte[16]; var cipher = new byte[plain.Length];
        using (var g = new System.Security.Cryptography.AesGcm(key, 16)) g.Encrypt(nonce, plain, cipher, tag);
        var o = new byte[4 + 12 + 16 + cipher.Length];
        Magic.CopyTo(o, 0); nonce.CopyTo(o, 4); tag.CopyTo(o, 16); cipher.CopyTo(o, 32);
        return o;
    }
    private static byte[] Open(byte[] sealedBytes, byte[] key)
    {
        var plain = new byte[sealedBytes.Length - 32];
        using var g = new System.Security.Cryptography.AesGcm(key, 16);
        g.Decrypt(sealedBytes.AsSpan(4, 12), sealedBytes.AsSpan(32), sealedBytes.AsSpan(16, 16), plain);
        return plain;
    }
    private static bool IsSealed(byte[] b) => b.Length >= 32 && b[0] == Magic[0] && b[1] == Magic[1] && b[2] == Magic[2] && b[3] == Magic[3];

    /// <summary>The tile file as plain gzip bytes (opened with the key when it is sealed).</summary>
    public Stream OpenPlain(string path)
    {
        var b = File.ReadAllBytes(path);
        if (!IsSealed(b)) return new MemoryStream(b, writable: false);
        if (Key is null) throw new BigLockedException();
        return new MemoryStream(Open(b, Key), writable: false);
    }

    private IEnumerable<string> AllTileFiles()
    {
        if (!Directory.Exists(Dir)) yield break;
        foreach (var d in Directory.EnumerateDirectories(Dir))
        {
            if (Path.GetFileName(d) == UndoDir) continue;
            foreach (var f in Directory.EnumerateFiles(d, "*.json.gz")) yield return f;
        }
    }
    private void DropUndo() { var u = Path.Combine(Dir, UndoDir); if (Directory.Exists(u)) try { Directory.Delete(u, true); } catch (IOException) { } }

    /// <summary>Seals every tile with a key made from the password. Undo steps are dropped (they hold open copies).</summary>
    public void Protect(string who, string password, string? hint)
    {
        if (IsProtected) throw new InvalidOperationException("This workbook already has a password.");
        var salt = System.Security.Cryptography.RandomNumberGenerator.GetBytes(16);
        var key = Derive(password, salt);
        foreach (var f in AllTileFiles())
        {
            var b = File.ReadAllBytes(f); if (IsSealed(b)) continue;
            var tmp = f + ".tmp"; File.WriteAllBytes(tmp, Seal(b, key)); File.Move(tmp, f, overwrite: true);
        }
        var info = new LockInfo { Salt = Convert.ToBase64String(salt), Check = Convert.ToBase64String(Seal("vaikunth-big-lock"u8.ToArray(), key)), Hint = string.IsNullOrWhiteSpace(hint) ? null : hint.Trim() };
        File.WriteAllText(Path.Combine(Dir, LockFile), JsonSerializer.Serialize(info));
        DropUndo();
        Key = key; Keys[(who, Dir)] = (key, DateTime.UtcNow.AddHours(8));
    }

    /// <summary>Checks the password; when right, remembers the key for this person.</summary>
    public bool Unlock(string who, string password)
    {
        var info = ReadLock(); if (info is null) return true;
        var key = Derive(password, Convert.FromBase64String(info.Salt));
        try { Open(Convert.FromBase64String(info.Check), key); }
        catch (System.Security.Cryptography.CryptographicException) { return false; }
        Key = key; Keys[(who, Dir)] = (key, DateTime.UtcNow.AddHours(8));
        return true;
    }

    /// <summary>Takes the password off: every tile is opened and written plain again.</summary>
    public bool Unprotect(string who, string password)
    {
        if (!Unlock(who, password)) return false;
        foreach (var f in AllTileFiles())
        {
            var b = File.ReadAllBytes(f); if (!IsSealed(b)) continue;
            var tmp = f + ".tmp"; File.WriteAllBytes(tmp, Open(b, Key!)); File.Move(tmp, f, overwrite: true);
        }
        File.Delete(Path.Combine(Dir, LockFile));
        DropUndo();
        foreach (var k in Keys.Keys.Where(k => k.dir == Dir).ToList()) Keys.TryRemove(k, out _);
        Key = null;
        return true;
    }

    // ------------------------------------------------------------ undo for work done on the server
    // While a step is being recorded, every tile is copied once, just before it is first changed or removed, into
    //   {doc}.big/_undo/{step}/u/{sheet}/{R}_{C}.json.gz      (a tile that didn't exist yet is listed in keys.json as absent)
    // Undo puts those back and first copies the tiles as they are now into .../r/, so redo can put them back again.
    // Only the last MaxSteps steps are kept, and the oldest go first when the copies grow past MaxUndoBytes.
    public const string UndoDir = "_undo";
    public const int MaxSteps = 100;
    public const long MaxUndoBytes = 3L * 1024 * 1024 * 1024;
    private sealed class Rec { public string Root = ""; public readonly Dictionary<string, bool> Keys = new(StringComparer.Ordinal); }
    private Rec? _rec;

    private void Keep(string path)
    {
        var rec = _rec; if (rec is null) return;
        var rel = Path.GetRelativePath(Dir, path);
        lock (rec)
        {
            if (rec.Keys.ContainsKey(rel)) return;
            var had = File.Exists(path);
            rec.Keys[rel] = had;
            if (had) { var to = Path.Combine(rec.Root, "u", rel); Directory.CreateDirectory(Path.GetDirectoryName(to)!); File.Copy(path, to, overwrite: true); }
        }
    }

    /// <summary>Starts recording an undo step and returns its id.</summary>
    public string BeginStep(string label)
    {
        var id = DateTime.UtcNow.ToString("yyyyMMddHHmmssfff") + "-" + Guid.NewGuid().ToString("N")[..6];
        var root = Path.Combine(Dir, UndoDir, id);
        Directory.CreateDirectory(root);
        File.WriteAllText(Path.Combine(root, "label.txt"), label);
        _rec = new Rec { Root = root };
        return id;
    }

    /// <summary>Stops recording, saves the list of tiles it touched, and drops the oldest steps past MaxSteps.</summary>
    public void EndStep()
    {
        var rec = _rec; _rec = null; if (rec is null) return;
        File.WriteAllText(Path.Combine(rec.Root, "keys.json"), JsonSerializer.Serialize(rec.Keys));
        var all = Directory.GetDirectories(Path.Combine(Dir, UndoDir)).OrderBy(d => Path.GetFileName(d), StringComparer.Ordinal).ToList();
        foreach (var old in all.Take(Math.Max(0, all.Count - MaxSteps))) { try { Directory.Delete(old, true); } catch (IOException) { } }
        all = all.Skip(Math.Max(0, all.Count - MaxSteps)).ToList();
        // big steps (a sort of a whole sheet copies every tile): keep the newest ones within the disk budget, at least one
        long total = 0; var sizes = all.Select(d => { long n = 0; try { n = new DirectoryInfo(d).EnumerateFiles("*", SearchOption.AllDirectories).Sum(f => f.Length); } catch (IOException) { } return (d, n); }).ToList();
        for (var i = sizes.Count - 1; i >= 0; i--) { total += sizes[i].n; if (total > MaxUndoBytes && i < sizes.Count - 1) { try { Directory.Delete(sizes[i].d, true); } catch (IOException) { } } }
    }

    /// <summary>Drops a step that was started but whose work failed.</summary>
    public void CancelStep() { var rec = _rec; _rec = null; if (rec is not null) try { Directory.Delete(rec.Root, true); } catch (IOException) { } }

    private static bool SafeStep(string? id) => !string.IsNullOrEmpty(id) && id.Length < 64 && id.All(ch => char.IsAsciiLetterOrDigit(ch) || ch == '-');

    /// <summary>Takes a step back (redo = false) or does it again (redo = true). False when the step is too old to be kept.</summary>
    public bool Restore(string step, bool redo)
    {
        if (!SafeStep(step)) return false;
        var root = Path.Combine(Dir, UndoDir, step);
        var keysFile = Path.Combine(root, "keys.json");
        if (!File.Exists(keysFile)) return false;
        var keys = JsonSerializer.Deserialize<Dictionary<string, bool>>(File.ReadAllText(keysFile)) ?? new();
        string from = Path.Combine(root, redo ? "r" : "u"), save = Path.Combine(root, redo ? "u" : "r");
        if (redo && !Directory.Exists(from) && keys.Count > 0 && !File.Exists(Path.Combine(root, "r.keys.json"))) return false;
        var nowKeys = new Dictionary<string, bool>(StringComparer.Ordinal);
        if (Directory.Exists(save)) Directory.Delete(save, true);
        foreach (var rel in keys.Keys)
        {
            if (rel.Contains("..")) continue;
            var cur = Path.Combine(Dir, rel);
            var had = File.Exists(cur); nowKeys[rel] = had;
            if (had) { var to = Path.Combine(save, rel); Directory.CreateDirectory(Path.GetDirectoryName(to)!); File.Copy(cur, to, overwrite: true); }
        }
        // the side we restore from says which tiles existed then
        var thenKeys = redo ? JsonSerializer.Deserialize<Dictionary<string, bool>>(File.ReadAllText(Path.Combine(root, "r.keys.json"))) ?? new() : keys;
        foreach (var (rel, existed) in thenKeys)
        {
            if (rel.Contains("..")) continue;
            var cur = Path.Combine(Dir, rel);
            if (existed) { var src = Path.Combine(from, rel); if (File.Exists(src)) { Directory.CreateDirectory(Path.GetDirectoryName(cur)!); File.Copy(src, cur, overwrite: true); } }
            else if (File.Exists(cur)) File.Delete(cur);
        }
        if (redo) File.WriteAllText(keysFile, JsonSerializer.Serialize(nowKeys)); else File.WriteAllText(Path.Combine(root, "r.keys.json"), JsonSerializer.Serialize(nowKeys));
        return true;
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

/// <summary>The workbook has a password and this person hasn't typed it yet.</summary>
public sealed class BigLockedException : Exception { public BigLockedException() : base("This workbook has a password. Type it to open the cells.") { } }
