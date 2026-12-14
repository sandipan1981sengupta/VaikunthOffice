using System.Data;
using System.Globalization;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;

namespace Vaikunth.HrishikeshaWorkbook.Data;

/// <summary>
/// Getting data for Workbook queries on the server: web files (CSV, JSON, HTML tables) and SQL Server.
/// Web: only http/https, and never an address inside a private network (checked when each connection is made,
/// so a name that later points somewhere private is refused too), at most 25 MB, 30 seconds.
/// SQL Server: one read-only SELECT (or WITH … SELECT), run inside a transaction that is always rolled back,
/// at most 100,000 rows. Our own code.
/// </summary>
public static partial class DataSources
{
    public const int MaxBytes = 25 * 1024 * 1024;
    public const int MaxRows = 100_000;
    public const int MaxCells = 2_000_000;

    // ------------------------------------------------------------------ web
    private static readonly HttpClient Web = new(new SocketsHttpHandler
    {
        AllowAutoRedirect = true,
        MaxAutomaticRedirections = 5,
        AutomaticDecompression = DecompressionMethods.All,
        ConnectTimeout = TimeSpan.FromSeconds(15),
        ConnectCallback = async (ctx, ct) =>
        {
            var addrs = await Dns.GetHostAddressesAsync(ctx.DnsEndPoint.Host, ct);
            var ok = addrs.Where(IsPublic).ToArray();
            if (ok.Length == 0) throw new HttpRequestException("That address is inside a private network, so it can't be used.");
            var socket = new Socket(SocketType.Stream, ProtocolType.Tcp) { NoDelay = true };
            try { await socket.ConnectAsync(ok, ctx.DnsEndPoint.Port, ct); return new NetworkStream(socket, ownsSocket: true); }
            catch { socket.Dispose(); throw; }
        }
    })
    { Timeout = TimeSpan.FromSeconds(30) };

    static DataSources() => Web.DefaultRequestHeaders.UserAgent.ParseAdd("VaikunthDesk-Workbook/1.0");

    /// <summary>True for an address on the public internet (not loopback, private, link-local, shared or multicast).</summary>
    public static bool IsPublic(IPAddress ip)
    {
        if (ip.IsIPv4MappedToIPv6) ip = ip.MapToIPv4();
        if (IPAddress.IsLoopback(ip) || ip.Equals(IPAddress.Any) || ip.Equals(IPAddress.IPv6Any) || ip.Equals(IPAddress.Broadcast)) return false;
        if (ip.AddressFamily == AddressFamily.InterNetwork)
        {
            var b = ip.GetAddressBytes();
            return !(b[0] == 0 || b[0] == 10 || b[0] == 127 || (b[0] == 169 && b[1] == 254) || (b[0] == 172 && b[1] >= 16 && b[1] <= 31) ||
                     (b[0] == 192 && b[1] == 168) || (b[0] == 100 && b[1] >= 64 && b[1] <= 127) || (b[0] == 192 && b[1] == 0 && b[2] == 0) ||
                     (b[0] == 198 && (b[1] == 18 || b[1] == 19)) || b[0] >= 224);
        }
        if (ip.AddressFamily == AddressFamily.InterNetworkV6)
        {
            if (ip.IsIPv6LinkLocal || ip.IsIPv6SiteLocal || ip.IsIPv6Multicast) return false;
            var b = ip.GetAddressBytes();
            if ((b[0] & 0xFE) == 0xFC) return false;                   // unique local fc00::/7
            if (b[0] == 0x20 && b[1] == 0x01 && b[2] == 0x0D && b[3] == 0xB8) return false;   // documentation
            return true;
        }
        return false;
    }

    public sealed record Fetched(List<List<object?>> Rows, List<string> Tables, string Format, int Total);

    /// <summary>Downloads a web file and turns it into rows. format: auto | csv | json | html; table: which HTML table.</summary>
    public static async Task<Fetched> FetchAsync(string url, string? format, int table, CancellationToken ct)
    {
        if (!Uri.TryCreate(url?.Trim(), UriKind.Absolute, out var uri) || (uri.Scheme != Uri.UriSchemeHttps && uri.Scheme != Uri.UriSchemeHttp))
            throw new InvalidDataException("Type a full web address that starts with https://");
        using var resp = await Web.GetAsync(uri, HttpCompletionOption.ResponseHeadersRead, ct);
        if (!resp.IsSuccessStatusCode) throw new InvalidDataException($"The site answered {(int)resp.StatusCode} {resp.ReasonPhrase}.");
        if (resp.Content.Headers.ContentLength > MaxBytes) throw new InvalidDataException("The file is larger than 25 MB.");
        await using var s = await resp.Content.ReadAsStreamAsync(ct);
        using var ms = new MemoryStream();
        var buf = new byte[81920]; int n;
        while ((n = await s.ReadAsync(buf, ct)) > 0) { ms.Write(buf, 0, n); if (ms.Length > MaxBytes) throw new InvalidDataException("The file is larger than 25 MB."); }
        var text = Decode(ms.ToArray(), resp.Content.Headers.ContentType?.CharSet);
        var type = resp.Content.Headers.ContentType?.MediaType ?? "";
        var fmt = (format ?? "auto").ToLowerInvariant();
        if (fmt == "auto")
        {
            var t = text.TrimStart();
            fmt = type.Contains("json") || t.StartsWith('[') || t.StartsWith('{') ? "json"
                : type.Contains("html") || t.StartsWith('<') ? "html"
                : "csv";
        }
        return fmt switch
        {
            "json" => Rows(Json(text), [], "json"),
            "html" => Html(text, table),
            _ => Rows(Csv(text), [], "csv")
        };
    }

    private static Fetched Rows(List<List<object?>> rows, List<string> tables, string fmt)
    {
        var total = rows.Count;
        if (rows.Count > MaxRows + 1) rows = rows.Take(MaxRows + 1).ToList();
        var cells = 0; var keep = new List<List<object?>>();
        foreach (var r in rows) { cells += r.Count; if (cells > MaxCells) break; keep.Add(r); }
        return new Fetched(keep, tables, fmt, total);
    }

    private static string Decode(byte[] b, string? charset)
    {
        try { if (!string.IsNullOrWhiteSpace(charset)) return Encoding.GetEncoding(charset.Trim('"')).GetString(b); } catch (ArgumentException) { }
        return Encoding.UTF8.GetString(b).TrimStart('﻿');
    }

    /// <summary>CSV / TSV with quotes; the separator is the most common of , ; tab | in the first line.</summary>
    public static List<List<object?>> Csv(string text)
    {
        var first = text.Split('\n', 2)[0];
        var sep = new[] { ',', ';', '\t', '|' }.OrderByDescending(c => first.Count(x => x == c)).First();
        var rows = new List<List<object?>>(); var row = new List<object?>(); var cell = new StringBuilder(); var q = false;
        for (var i = 0; i < text.Length; i++)
        {
            var c = text[i];
            if (q) { if (c == '"') { if (i + 1 < text.Length && text[i + 1] == '"') { cell.Append('"'); i++; } else q = false; } else cell.Append(c); continue; }
            if (c == '"' && cell.Length == 0) { q = true; continue; }
            if (c == sep) { row.Add(Typed(cell.ToString())); cell.Clear(); continue; }
            if (c == '\r') continue;
            if (c == '\n') { row.Add(Typed(cell.ToString())); cell.Clear(); if (row.Count > 1 || (row.Count == 1 && row[0] is not null and not "")) rows.Add(row); row = new(); if (rows.Count > MaxRows + 1) break; continue; }
            cell.Append(c);
        }
        if (cell.Length > 0 || row.Count > 0) { row.Add(Typed(cell.ToString())); rows.Add(row); }
        if (rows.Count > 0) rows[0] = rows[0].Select(v => (object?)Convert.ToString(v, CultureInfo.InvariantCulture)).ToList();
        return rows;
    }

    private static object? Typed(string s)
    {
        var t = s.Trim();
        if (t.Length == 0) return "";
        if (double.TryParse(t, NumberStyles.Float, CultureInfo.InvariantCulture, out var d) && !(t.Length > 1 && t[0] == '0' && char.IsDigit(t[1]))) return d;
        if (t.Equals("true", StringComparison.OrdinalIgnoreCase)) return true;
        if (t.Equals("false", StringComparison.OrdinalIgnoreCase)) return false;
        return s;
    }

    /// <summary>A JSON list of records (or an object holding one) → a heading row plus one row per record; nested objects become a.b columns.</summary>
    public static List<List<object?>> Json(string text)
    {
        using var doc = JsonDocument.Parse(text, new JsonDocumentOptions { AllowTrailingCommas = true, CommentHandling = JsonCommentHandling.Skip, MaxDepth = 64 });
        var root = doc.RootElement;
        if (root.ValueKind == JsonValueKind.Object)
        {
            var arr = root.EnumerateObject().FirstOrDefault(p => p.Value.ValueKind == JsonValueKind.Array);
            if (arr.Value.ValueKind == JsonValueKind.Array) root = arr.Value;
        }
        var items = root.ValueKind == JsonValueKind.Array ? root.EnumerateArray().Take(MaxRows).ToList() : [root];
        var cols = new List<string>(); var recs = new List<Dictionary<string, object?>>();
        foreach (var it in items)
        {
            var rec = new Dictionary<string, object?>();
            if (it.ValueKind == JsonValueKind.Object) Flatten(it, "", rec); else rec["value"] = Scalar(it);
            foreach (var k in rec.Keys) if (!cols.Contains(k)) cols.Add(k);
            recs.Add(rec);
        }
        var rows = new List<List<object?>> { cols.Select(c => (object?)c).ToList() };
        rows.AddRange(recs.Select(r => cols.Select(c => r.TryGetValue(c, out var v) ? v : "").ToList()));
        return rows;
    }

    private static void Flatten(JsonElement e, string prefix, Dictionary<string, object?> into)
    {
        foreach (var p in e.EnumerateObject())
        {
            var name = prefix.Length == 0 ? p.Name : prefix + "." + p.Name;
            if (p.Value.ValueKind == JsonValueKind.Object && prefix.Count(c => c == '.') < 4) Flatten(p.Value, name, into);
            else if (p.Value.ValueKind == JsonValueKind.Array) into[name] = string.Join(", ", p.Value.EnumerateArray().Select(x => Convert.ToString(Scalar(x), CultureInfo.InvariantCulture)));
            else into[name] = Scalar(p.Value);
        }
    }

    private static object? Scalar(JsonElement e) => e.ValueKind switch
    {
        JsonValueKind.Number => e.TryGetDouble(out var d) ? d : e.GetRawText(),
        JsonValueKind.True => true,
        JsonValueKind.False => false,
        JsonValueKind.String => e.GetString(),
        JsonValueKind.Null or JsonValueKind.Undefined => "",
        _ => e.GetRawText()
    };

    [GeneratedRegex(@"<table\b[^>]*>(.*?)</table>", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex TableRx();
    [GeneratedRegex(@"<tr\b[^>]*>(.*?)(?=<tr\b|</tbody|</thead|</tfoot|$)", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex RowRx();
    [GeneratedRegex(@"<t([dh])\b([^>]*)>(.*?)(?=<t[dh]\b|</tr|$)", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex CellRx();
    [GeneratedRegex(@"<caption\b[^>]*>(.*?)</caption>", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex CaptionRx();
    [GeneratedRegex(@"<(script|style)\b.*?</\1>", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex ScriptRx();
    [GeneratedRegex(@"<[^>]+>")]
    private static partial Regex TagRx();
    [GeneratedRegex(@"colspan\s*=\s*[""']?(\d+)", RegexOptions.IgnoreCase)]
    private static partial Regex ColspanRx();

    /// <summary>The tables of a web page; rows of the chosen one (0 = the first, or the largest when the first is tiny).</summary>
    public static Fetched Html(string html, int index)
    {
        html = ScriptRx().Replace(html, "");
        var tables = TableRx().Matches(html).Select(m => m.Groups[1].Value).ToList();
        if (tables.Count == 0) throw new InvalidDataException("The page has no tables.");
        var parsed = tables.Select(ParseTable).ToList();
        var names = parsed.Select((t, i) =>
        {
            var cap = CaptionRx().Match(tables[i]);
            var label = cap.Success ? Clean(cap.Groups[1].Value) : t.Count > 0 ? string.Join(", ", t[0].Take(3).Select(x => Convert.ToString(x, CultureInfo.InvariantCulture))) : "";
            return $"Table {i + 1}" + (label.Length > 0 ? " · " + (label.Length > 60 ? label[..60] + "…" : label) : "") + $" ({Math.Max(0, t.Count - 1)} rows)";
        }).ToList();
        if (index < 0 || index >= parsed.Count) index = 0;
        return Rows(parsed[index], names, "html");
    }

    private static List<List<object?>> ParseTable(string inner)
    {
        var rows = new List<List<object?>>();
        foreach (Match r in RowRx().Matches(inner))
        {
            var row = new List<object?>();
            foreach (Match c in CellRx().Matches(r.Groups[1].Value))
            {
                var v = Clean(c.Groups[3].Value);
                row.Add(rows.Count == 0 ? v : Typed(v.Replace(",", "").Length > 0 && Regex.IsMatch(v, @"^-?[\d,]+(\.\d+)?$") ? v.Replace(",", "") : v));
                var span = ColspanRx().Match(c.Groups[2].Value);
                if (span.Success && int.TryParse(span.Groups[1].Value, out var k)) for (var j = 1; j < Math.Min(k, 50); j++) row.Add("");
            }
            if (row.Count > 0) rows.Add(row);
            if (rows.Count > MaxRows) break;
        }
        return rows;
    }

    private static string Clean(string s) => Regex.Replace(WebUtility.HtmlDecode(TagRx().Replace(s.Replace("<br", " <br"), "")), @"\s+", " ").Trim();

    // ------------------------------------------------------------------ SQL Server
    [GeneratedRegex(@"\b(INSERT|UPDATE|DELETE|MERGE|DROP|ALTER|CREATE|EXEC|EXECUTE|TRUNCATE|GRANT|REVOKE|DENY|BACKUP|RESTORE|SHUTDOWN|DBCC|INTO|OPENROWSET|OPENQUERY|OPENDATASOURCE|OPENXML|BULK|WAITFOR|KILL|RECONFIGURE|USE|SETUSER|DECLARE|SET)\b|\bxp_|\bsp_", RegexOptions.IgnoreCase)]
    private static partial Regex Forbidden();

    /// <summary>Why the SQL can't run, or null when it is one plain SELECT.</summary>
    public static string? CheckSelect(string sql)
    {
        if (string.IsNullOrWhiteSpace(sql)) return "Type a SELECT query.";
        if (sql.Length > 20000) return "The query is too long.";
        // look at the text with strings, quoted names and comments taken out
        var bare = Regex.Replace(sql, @"'([^']|'')*'|\[[^\]]*\]|""[^""]*""", " x ");
        bare = Regex.Replace(bare, @"--[^\n]*|/\*.*?\*/", " ", RegexOptions.Singleline).Trim().TrimEnd(';').Trim();
        if (!Regex.IsMatch(bare, @"^(SELECT|WITH)\b", RegexOptions.IgnoreCase)) return "Only SELECT queries can be used (they start with SELECT or WITH).";
        if (bare.Contains(';')) return "Use one query only.";
        var bad = Forbidden().Match(bare);
        if (bad.Success) return $"\"{bad.Value.Trim()}\" isn't allowed: queries here can only read data.";
        return null;
    }

    public static async Task<Fetched> SqlAsync(string connectionString, string sql, CancellationToken ct)
    {
        var why = CheckSelect(sql); if (why is not null) throw new InvalidDataException(why);
        var csb = new SqlConnectionStringBuilder(connectionString) { ApplicationName = "VaikunthDesk-Workbook", ConnectTimeout = 15, ApplicationIntent = ApplicationIntent.ReadOnly };
        await using var cn = new SqlConnection(csb.ConnectionString);
        await cn.OpenAsync(ct);
        await using var tx = (SqlTransaction)await cn.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        try
        {
            await using var cmd = new SqlCommand(sql, cn, tx) { CommandTimeout = 30, CommandType = CommandType.Text };
            await using var rd = await cmd.ExecuteReaderAsync(CommandBehavior.SingleResult, ct);
            var rows = new List<List<object?>> { Enumerable.Range(0, rd.FieldCount).Select(i => (object?)(string.IsNullOrEmpty(rd.GetName(i)) ? "Column" + (i + 1) : rd.GetName(i))).ToList() };
            var total = 0;
            while (await rd.ReadAsync(ct))
            {
                total++;
                if (rows.Count > MaxRows || (rows.Count * rd.FieldCount) > MaxCells) continue;
                var row = new List<object?>(rd.FieldCount);
                for (var i = 0; i < rd.FieldCount; i++)
                {
                    var v = rd.IsDBNull(i) ? null : rd.GetValue(i);
                    row.Add(v switch
                    {
                        null => "",
                        bool b => b,
                        byte or short or int or long or float or double or decimal => Convert.ToDouble(v, CultureInfo.InvariantCulture),
                        DateTime dt => dt.TimeOfDay == TimeSpan.Zero ? dt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) : dt.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture),
                        DateTimeOffset dto => dto.ToString("yyyy-MM-dd HH:mm:ss zzz", CultureInfo.InvariantCulture),
                        byte[] => "(binary)",
                        _ => Convert.ToString(v, CultureInfo.InvariantCulture)
                    });
                }
                rows.Add(row);
            }
            return new Fetched(rows, [], "sql", total + 1);
        }
        finally { try { await tx.RollbackAsync(CancellationToken.None); } catch (Exception) { } }
    }
}
