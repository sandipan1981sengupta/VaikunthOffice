using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Spreadsheet;
using Vaikunth.DtoLibrary;

namespace Vaikunth.HrishikeshaWorkbook;

/// <summary>Sheet and workbook protection as Excel files keep it. Only the password's hash is ever stored, never the password.
/// In a workbook it is a small JSON object: { algorithm, hash, salt, spin } (or { legacy } for the short hash of older files),
/// with "allow" (what people may still do on the sheet) and "deny" (extra locks such as drawings).</summary>
public static class ExcelLock
{
    // sheetProtection attributes that are "1" (not allowed) unless the file says otherwise
    private static readonly string[] Allowable = ["formatCells", "formatColumns", "formatRows", "insertColumns", "insertRows", "insertHyperlinks", "deleteColumns", "deleteRows", "sort", "autoFilter", "pivotTables"];
    private static readonly string[] Deniable = ["objects", "scenarios", "selectLockedCells", "selectUnlockedCells"];
    private const int MaxSpin = 10_000_000;

    public static string FromSheet(SheetProtection p)
    {
        var a = p.GetAttributes().ToDictionary(x => x.LocalName, x => x.Value ?? "", StringComparer.Ordinal);
        static bool Off(string v) => v is "0" or "false";
        var o = Password(a, "algorithmName", "hashValue", "saltValue", "spinCount", "password");
        o["allow"] = Allowable.Where(k => a.TryGetValue(k, out var v) && Off(v)).ToArray();
        o["deny"] = Deniable.Where(k => a.TryGetValue(k, out var v) && !Off(v)).ToArray();
        return JsonSerializer.Serialize(o);
    }

    public static string FromBook(WorkbookProtection p)
    {
        var a = p.GetAttributes().ToDictionary(x => x.LocalName, x => x.Value ?? "", StringComparer.Ordinal);
        return JsonSerializer.Serialize(Password(a, "workbookAlgorithmName", "workbookHashValue", "workbookSaltValue", "workbookSpinCount", "workbookPassword"));
    }

    private static Dictionary<string, object> Password(Dictionary<string, string> a, string alg, string hash, string salt, string spin, string legacy)
    {
        var o = new Dictionary<string, object>();
        if (a.TryGetValue(hash, out var h) && h.Length > 0)
        {
            o["algorithm"] = a.GetValueOrDefault(alg, "SHA-512"); o["hash"] = h; o["salt"] = a.GetValueOrDefault(salt, "");
            o["spin"] = int.TryParse(a.GetValueOrDefault(spin, "0"), NumberStyles.Integer, CultureInfo.InvariantCulture, out var n) ? n : 0;
        }
        else if (a.TryGetValue(legacy, out var p) && p.Length > 0 && !p.All(c => c == '0')) o["legacy"] = p.ToUpperInvariant();
        return o;
    }

    private static string S(JsonElement e, string k) => e.TryGetProperty(k, out var v) ? v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : v.ValueKind == JsonValueKind.Number ? v.GetRawText() : "" : "";
    private static HashSet<string> List(JsonElement? e, string k) => e is { ValueKind: JsonValueKind.Object } o && o.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.Array
        ? v.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.String).Select(x => x.GetString()!).ToHashSet() : new();

    public static List<(string name, string value)> SheetAttributes(JsonElement? l)
    {
        var r = PasswordAttributes(l, "algorithmName", "hashValue", "saltValue", "spinCount", "password");
        r.Add(("sheet", "1"));
        var allow = List(l, "allow"); var deny = List(l, "deny");
        foreach (var k in Allowable) if (allow.Contains(k)) r.Add((k, "0"));
        foreach (var k in Deniable) if (deny.Contains(k)) r.Add((k, "1"));
        return r;
    }

    public static List<(string name, string value)> BookAttributes(JsonElement? l)
    {
        var r = PasswordAttributes(l, "workbookAlgorithmName", "workbookHashValue", "workbookSaltValue", "workbookSpinCount", "workbookPassword");
        r.Add(("lockStructure", "1"));
        return r;
    }

    private static List<(string, string)> PasswordAttributes(JsonElement? l, string alg, string hash, string salt, string spin, string legacy)
    {
        var r = new List<(string, string)>();
        if (l is not { ValueKind: JsonValueKind.Object } e) return r;
        if (S(e, "hash").Length > 0) { r.Add((alg, S(e, "algorithm"))); r.Add((hash, S(e, "hash"))); r.Add((salt, S(e, "salt"))); r.Add((spin, S(e, "spin"))); }
        else if (S(e, "legacy") is { Length: > 0 and <= 4 } p && p.All(Uri.IsHexDigit)) r.Add((legacy, p));
        return r;
    }

    // ------------------------------------------------------------ passwords

    public static object Make(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        return new { algorithm = "SHA-512", hash = Convert.ToBase64String(Hash(HashAlgorithmName.SHA512, salt, password, 100_000)), salt = Convert.ToBase64String(salt), spin = 100_000 };
    }

    /// <summary>Is this the password? A lock without a password opens with anything.</summary>
    public static bool Check(JsonElement l, string password)
    {
        if (l.ValueKind != JsonValueKind.Object) return true;
        if (S(l, "hash") is { Length: > 0 } h)
        {
            HashAlgorithmName? alg = S(l, "algorithm").Replace("-", "").ToUpperInvariant() switch { "SHA512" => HashAlgorithmName.SHA512, "SHA384" => HashAlgorithmName.SHA384, "SHA256" => HashAlgorithmName.SHA256, "SHA1" => HashAlgorithmName.SHA1, "MD5" => HashAlgorithmName.MD5, _ => null };
            if (alg is null || !int.TryParse(S(l, "spin"), out var spin) || spin is < 0 or > MaxSpin) return false;
            try { return CryptographicOperations.FixedTimeEquals(Hash(alg.Value, Convert.FromBase64String(S(l, "salt")), password, spin), Convert.FromBase64String(h)); }
            catch (FormatException) { return false; }
        }
        return S(l, "legacy") is not { Length: > 0 } old || (int.TryParse(old, NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var want) && Legacy(password) == want);
    }

    private static byte[] Hash(HashAlgorithmName alg, byte[] salt, string password, int spin)
    {
        using var ih = IncrementalHash.CreateHash(alg);
        ih.AppendData(salt); ih.AppendData(Encoding.Unicode.GetBytes(password));
        var h = ih.GetHashAndReset(); var n = new byte[4];
        for (var i = 0; i < spin; i++) { System.Buffers.Binary.BinaryPrimitives.WriteInt32LittleEndian(n, i); ih.AppendData(h); ih.AppendData(n); h = ih.GetHashAndReset(); }
        return h;
    }

    /// <summary>The 16-bit hash of older Excel files.</summary>
    private static int Legacy(string password)
    {
        var h = 0;
        for (var i = password.Length - 1; i >= 0; i--) { h ^= password[i] & 0xFF; h = ((h >> 14) & 1) | ((h << 1) & 0x7FFF); }
        return h ^ password.Length ^ 0xCE4B;
    }

    // ------------------------------------------------------------ the ordinary Excel copy

    /// <summary>Writes the protection of the sheets and the sheet list into a finished .xlsx.</summary>
    public static void Apply(MemoryStream xlsx, List<SheetDto> sheets, List<string> names, WorkbookContent book)
    {
        xlsx.Position = 0;
        using var doc = SpreadsheetDocument.Open(xlsx, true);
        var wb = doc.WorkbookPart!;
        for (var i = 0; i < sheets.Count; i++)
        {
            if (!sheets[i].Protected) continue;
            var id = wb.Workbook.Sheets!.Elements<Sheet>().First(s => s.Name?.Value == names[i]).Id!.Value!;
            var ws = ((WorksheetPart)wb.GetPartById(id)).Worksheet;
            foreach (var old in ws.Elements<SheetProtection>().ToList()) old.Remove();
            var p = new SheetProtection();
            foreach (var (n, v) in SheetAttributes(sheets[i].Lock)) p.SetAttribute(new OpenXmlAttribute(n, "", v));
            ws.InsertAfter(p, ws.GetFirstChild<SheetCalculationProperties>() ?? (OpenXmlElement)ws.GetFirstChild<SheetData>()!);
            ws.Save();
        }
        if (book.Meta is { ValueKind: JsonValueKind.Object } m && m.TryGetProperty("structure", out var on) && on.ValueKind == JsonValueKind.True)
        {
            foreach (var old in wb.Workbook.Elements<WorkbookProtection>().ToList()) old.Remove();
            var p = new WorkbookProtection();
            foreach (var (n, v) in BookAttributes(m.TryGetProperty("structLock", out var sl) ? sl : null)) p.SetAttribute(new OpenXmlAttribute(n, "", v));
            wb.Workbook.InsertBefore(p, wb.Workbook.GetFirstChild<BookViews>() ?? (OpenXmlElement)wb.Workbook.Sheets!);
            wb.Workbook.Save();
        }
    }
}
