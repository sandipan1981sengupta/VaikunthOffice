using System.Globalization;
using System.Net;
using System.Net.Sockets;
using System.Security;
using System.Text;
using System.Text.RegularExpressions;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Spreadsheet;
using W = DocumentFormat.OpenXml.Wordprocessing;

namespace Vaikunth.UI.Infrastructure;

/// <summary>What a linked file gave: a table (with its sheet names) or a document as safe HTML.</summary>
public sealed class LinkedData
{
    public string Kind { get; set; } = "table";            // table | doc | deck
    public string Source { get; set; } = "";               // google-sheet, google-doc, google-slides, onedrive, sharepoint, web
    public string Name { get; set; } = "";
    public List<string> Sheets { get; set; } = [];
    public string? Sheet { get; set; }
    public List<List<string>> Rows { get; set; } = [];
    /// <summary>How the sheet's cells look (Workbook cell properties), and which look each styled cell (A1) has.</summary>
    public List<Dictionary<string, object>> Looks { get; set; } = [];
    public Dictionary<string, int> Styled { get; set; } = [];
    public string? Html { get; set; }
    /// <summary>A presentation's slides (Kind "deck"), and its shape: 16:9 or 4:3.</summary>
    public List<LinkedSlide> Slides { get; set; } = [];
    /// <summary>Every sheet of a spreadsheet, when all of them were asked for.</summary>
    public List<LinkedTab> Tabs { get; set; } = [];
    public string? AspectRatio { get; set; }
    public bool Cut { get; set; }
    public DateTime FetchedUtc { get; set; } = DateTime.UtcNow;
}

public sealed class LinkedTab
{
    public string Name { get; set; } = "";
    public List<List<string>> Rows { get; set; } = [];
    public List<Dictionary<string, object>> Looks { get; set; } = [];
    public Dictionary<string, int> Styled { get; set; } = [];
    public bool Cut { get; set; }
}

public sealed class LinkException(string message) : Exception(message);

/// <summary>
/// Reads a shared file by its link: Google Sheets and Docs ("anyone with the link" or published), OneDrive and
/// SharePoint share links, Google Slides and PowerPoint files, or any public https address of a .csv / .xlsx / .docx / .pptx file. The server only connects to
/// public internet addresses (never this machine or the office network), follows at most five redirects, stops at
/// 25 MB and 30 seconds, and never sends the user's own cookies or sign-in.
/// </summary>
public static partial class LinkReader
{
    public const int MaxBytes = 25 * 1024 * 1024;
    public const int MaxRows = 20000, MaxCols = 200, MaxAllRows = 100000;

    private static readonly HttpClient Http = new(new SocketsHttpHandler
    {
        AllowAutoRedirect = false,
        AutomaticDecompression = DecompressionMethods.All,
        ConnectTimeout = TimeSpan.FromSeconds(10),
        ConnectCallback = async (ctx, ct) =>
        {
            // resolve here and refuse private, loopback and link-local addresses, so a link can't reach inside
            var ips = await Dns.GetHostAddressesAsync(ctx.DnsEndPoint.Host, ct);
            var viaProxy = ProxyHosts.Contains(ctx.DnsEndPoint.Host);   // the server's own outgoing proxy, set by its admin
            var ip = (viaProxy ? ips.FirstOrDefault() : ips.FirstOrDefault(IsPublic)) ?? throw new LinkException("That address isn't on the public internet.");
            var s = new Socket(ip.AddressFamily, SocketType.Stream, ProtocolType.Tcp) { NoDelay = true };
            try { await s.ConnectAsync(new IPEndPoint(ip, ctx.DnsEndPoint.Port), ct); return new NetworkStream(s, true); }
            catch { s.Dispose(); throw; }
        },
    })
    { Timeout = TimeSpan.FromSeconds(30) };

    private static readonly HashSet<string> ProxyHosts = new(new[] { "HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy" }
        .Select(Environment.GetEnvironmentVariable).Where(v => !string.IsNullOrEmpty(v))
        .Select(v => Uri.TryCreate(v, UriKind.Absolute, out var u) ? u.Host : "").Where(h => h.Length > 0), StringComparer.OrdinalIgnoreCase);

    /// <summary>Every address the name points to must be public (checked again at connect time when there is no proxy).</summary>
    private static async Task CheckHostAsync(Uri u, CancellationToken ct)
    {
        if (IPAddress.TryParse(u.Host, out var lit)) { if (!IsPublic(lit)) throw new LinkException("That address isn't on the public internet."); return; }
        var ips = await Dns.GetHostAddressesAsync(u.DnsSafeHost, ct);
        if (ips.Length == 0 || ips.Any(ip => !IsPublic(ip))) throw new LinkException("That address isn't on the public internet.");
    }

    static LinkReader() => Http.DefaultRequestHeaders.UserAgent.ParseAdd("VaikunthDesk-LinkedData/1.0");

    public static bool IsPublic(IPAddress ip)
    {
        if (ip.IsIPv4MappedToIPv6) ip = ip.MapToIPv4();
        if (IPAddress.IsLoopback(ip)) return false;
        if (ip.AddressFamily == AddressFamily.InterNetwork)
        {
            var b = ip.GetAddressBytes();
            return !(b[0] == 10 || b[0] == 0 || b[0] == 127 || (b[0] == 169 && b[1] == 254) || (b[0] == 172 && b[1] >= 16 && b[1] <= 31) ||
                     (b[0] == 192 && b[1] == 168) || (b[0] == 100 && b[1] >= 64 && b[1] <= 127) || b[0] >= 224);
        }
        if (ip.AddressFamily == AddressFamily.InterNetworkV6)
            return !(ip.IsIPv6LinkLocal || ip.IsIPv6SiteLocal || ip.IsIPv6Multicast || (ip.GetAddressBytes()[0] & 0xFE) == 0xFC || ip.Equals(IPAddress.IPv6None));
        return false;
    }

    /// <summary>Turns what the person pasted into the address that gives the file itself, and says what it is.</summary>
    public static (Uri Url, string Source, string Want) Resolve(string link)
    {
        var (urls, source, want) = Candidates(link);
        return (urls[0], source, want);
    }

    /// <summary>
    /// Every address that may give the file, best first. Microsoft has changed how personal OneDrive links download
    /// more than once, so a OneDrive link gets several tries before it fails.
    /// </summary>
    public static (List<Uri> Urls, string Source, string Want) Candidates(string link)
    {
        link = (link ?? "").Trim();
        if (!Uri.TryCreate(link, UriKind.Absolute, out var u) || u.Scheme != Uri.UriSchemeHttps)
            throw new LinkException("Paste a full link that starts with https://");
        var host = u.Host.ToLowerInvariant(); var path = u.AbsolutePath;
        if (host == "docs.google.com")
        {
            var m = GoogleFile().Match(path);
            if (m.Success)
            {
                var kind = m.Groups[1].Value; var published = m.Groups[2].Success; var id = m.Groups[3].Value;
                var baseUrl = $"https://docs.google.com/{kind}/d/{(published ? "e/" : "")}{id}";
                return kind switch
                {
                    "spreadsheets" => ([new Uri(baseUrl + (published ? "/pub?output=xlsx" : "/export?format=xlsx"))], "google-sheet", "table"),
                    "document" => ([new Uri(baseUrl + (published ? "/pub?output=docx" : "/export?format=docx"))], "google-doc", "doc"),
                    _ => published
                        ? throw new LinkException("A \"Publish to the web\" Google Slides link can't be read. Use the Share link (Share › Anyone with the link) instead.")
                        : ([new Uri(baseUrl + "/export/pptx")], "google-slides", "deck"),
                };
            }
        }
        if (host.EndsWith(".sharepoint.com"))
        {
            var list = new List<Uri>();
            var query = System.Web.HttpUtility.ParseQueryString(u.Query);
            // a link copied from the address bar of Excel / Word / PowerPoint for the web: …/_layouts/15/Doc.aspx?sourcedoc={id}
            var src = query["sourcedoc"] ?? query["UniqueId"];
            var layouts = path.IndexOf("/_layouts/", StringComparison.OrdinalIgnoreCase);
            if (src is not null && layouts >= 0)
                list.Add(new Uri(u.GetLeftPart(UriPartial.Authority) + path[..layouts] + "/_layouts/15/download.aspx?UniqueId=" + Uri.EscapeDataString(src.Trim('{', '}'))));
            var q = u.Query.Length > 1 ? u.Query + "&download=1" : "?download=1";
            list.Add(new Uri(u.GetLeftPart(UriPartial.Path) + q));
            return (list, "sharepoint", "auto");
        }
        if (host is "1drv.ms" or "onedrive.live.com" or "onedrive.com" or "www.onedrive.com")
        {
            var list = new List<Uri>();
            var enc = Convert.ToBase64String(Encoding.UTF8.GetBytes(link)).TrimEnd('=').Replace('/', '_').Replace('+', '-');
            list.Add(new Uri("https://api.onedrive.com/v1.0/shares/u!" + enc + "/root/content"));
            var query = System.Web.HttpUtility.ParseQueryString(u.Query);
            if (query["resid"] is { } resid)
                list.Add(new Uri("https://onedrive.live.com/download?resid=" + Uri.EscapeDataString(resid) + (query["authkey"] is { } ak ? "&authkey=" + Uri.EscapeDataString(ak) : "")));
            var q2 = string.Join("&", query.AllKeys.Where(k => k is not null && k != "e" && k != "download").Select(k => k + "=" + Uri.EscapeDataString(query[k] ?? "")));
            list.Add(new Uri(u.GetLeftPart(UriPartial.Path) + "?" + (q2.Length > 0 ? q2 + "&" : "") + "download=1"));
            return (list, "onedrive", "auto");
        }
        return ([u], "web", "auto");
    }

    public static async Task<LinkedData> ReadAsync(string link, string? sheet, CancellationToken ct) => await ReadAsync(link, sheet, false, ct);

    public static async Task<LinkedData> ReadAsync(string link, string? sheet, bool allSheets, CancellationToken ct)
    {
        var (urls, source, want) = Candidates(link);
        byte[]? bytes = null; string type = "", kind = ""; string? name = null; LinkException? first = null;
        foreach (var url in urls)
        {
            try
            {
                (bytes, type, name) = await DownloadAsync(url, ct);
                kind = Sniff(bytes, type, name);
                if (kind != "html") break;
            }
            catch (LinkException x) { first ??= x; bytes = null; }
            catch (HttpRequestException) when (url != urls[^1]) { bytes = null; }
        }
        if (bytes is null && first is not null)
            throw source == "onedrive" ? new LinkException(first.Message + " Personal OneDrive links sometimes won't open without a sign-in; if this one keeps failing, put the file in SharePoint or Google Drive, or download it and open it here.") : first;
        if (bytes is null) throw new LinkException("Couldn't read that link.");
        if (kind == "html") throw new LinkException(source.StartsWith("google")
            ? "Google asked for a sign-in. In the file press Share › General access › Anyone with the link, then try again."
            : source == "onedrive"
                ? "OneDrive answered with a sign-in page. Share the file as \"Anyone with the link can view\". Personal OneDrive links sometimes need a sign-in anyway; then put the file in SharePoint or Google Drive."
                : "That link opens a web page, not a file. Share it as \"Anyone with the link\", or link the file itself.");
        var data = kind switch
        {
            "xlsx" => ReadXlsx(bytes, sheet, allSheets),
            "docx" => new LinkedData { Kind = "doc", Html = DocxToHtml(bytes) },
            "pptx" => ReadPptx(bytes),
            "csv" => new LinkedData { Rows = ReadCsv(DecodeText(bytes)) },
            _ => throw new LinkException("That file type can't be linked. Link a spreadsheet (.xlsx, .csv, Google Sheet), a document (.docx, Google Doc) or a presentation (.pptx, Google Slides)."),
        };
        if (want == "table" && data.Kind != "table") throw new LinkException("That link isn't a spreadsheet.");
        data.Source = source;
        data.Name = name ?? (source == "google-sheet" ? "Google Sheet" : source == "google-doc" ? "Google Doc" : source == "google-slides" ? "Google Slides" : "Linked file");
        return data;
    }

    private static async Task<(byte[] Bytes, string Type, string? Name)> DownloadAsync(Uri url, CancellationToken ct)
    {
        for (var hop = 0; hop < 6; hop++)
        {
            if (!url.IsDefaultPort) throw new LinkException("Links must use the normal https port.");
            await CheckHostAsync(url, ct);
            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            using var res = await Http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, ct);
            if ((int)res.StatusCode is >= 300 and < 400 && res.Headers.Location is { } loc)
            {
                url = loc.IsAbsoluteUri ? loc : new Uri(url, loc);
                if (url.Scheme != Uri.UriSchemeHttps) throw new LinkException("The link moved to an address that isn't secure (https).");
                continue;
            }
            if (res.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden or HttpStatusCode.NotFound)
                throw new LinkException("The file isn't shared publicly. Set it to \"Anyone with the link can view\" and try again.");
            if (!res.IsSuccessStatusCode) throw new LinkException($"The other site answered {(int)res.StatusCode}. Try again in a minute.");
            if (res.Content.Headers.ContentLength > MaxBytes) throw new LinkException("That file is over 25 MB.");
            await using var s = await res.Content.ReadAsStreamAsync(ct);
            using var ms = new MemoryStream();
            var buf = new byte[81920]; int n;
            while ((n = await s.ReadAsync(buf, ct)) > 0)
            {
                ms.Write(buf, 0, n);
                if (ms.Length > MaxBytes) throw new LinkException("That file is over 25 MB.");
            }
            var name = res.Content.Headers.ContentDisposition?.FileNameStar ?? res.Content.Headers.ContentDisposition?.FileName?.Trim('"');
            if (string.IsNullOrEmpty(name)) { var last = Uri.UnescapeDataString(url.AbsolutePath.Split('/').Last()); name = last.Contains('.') ? last : null; }
            return (ms.ToArray(), res.Content.Headers.ContentType?.MediaType ?? "", name);
        }
        throw new LinkException("The link redirected too many times.");
    }

    private static string Sniff(byte[] b, string type, string? name)
    {
        if (b.Length > 4 && b[0] == 'P' && b[1] == 'K')
        {
            try
            {
                using var zip = new System.IO.Compression.ZipArchive(new MemoryStream(b));
                if (zip.GetEntry("xl/workbook.xml") is not null) return "xlsx";
                if (zip.GetEntry("word/document.xml") is not null) return "docx";
                if (zip.GetEntry("ppt/presentation.xml") is not null) return "pptx";
            }
            catch (InvalidDataException) { }
            return "other";
        }
        var head = Encoding.UTF8.GetString(b, 0, Math.Min(b.Length, 512)).TrimStart('﻿', ' ', '\r', '\n', '\t').ToLowerInvariant();
        if (head.StartsWith("<!doctype html") || head.StartsWith("<html") || type.Contains("html")) return "html";
        if (type.Contains("csv") || type.StartsWith("text/") || (name ?? "").EndsWith(".csv", StringComparison.OrdinalIgnoreCase) || (name ?? "").EndsWith(".tsv", StringComparison.OrdinalIgnoreCase)) return "csv";
        return Array.IndexOf(b, (byte)0, 0, Math.Min(b.Length, 4096)) < 0 ? "csv" : "other";
    }

    private static string DecodeText(byte[] b) => Encoding.UTF8.GetString(b).TrimStart('﻿');

    public static List<List<string>> ReadCsv(string text)
    {
        var first = text.Split('\n')[0];
        var delim = first.Count(c => c == '\t') > first.Count(c => c == ',') ? '\t' : first.Count(c => c == ';') > first.Count(c => c == ',') ? ';' : ',';
        var rows = new List<List<string>>(); var row = new List<string>(); var f = new StringBuilder(); var q = false;
        for (var i = 0; i < text.Length && rows.Count < MaxRows; i++)
        {
            var ch = text[i];
            if (q) { if (ch == '"') { if (i + 1 < text.Length && text[i + 1] == '"') { f.Append('"'); i++; } else q = false; } else f.Append(ch); continue; }
            if (ch == '"') q = true;
            else if (ch == delim) { row.Add(f.ToString()); f.Clear(); }
            else if (ch is '\n' or '\r') { if (ch == '\r' && i + 1 < text.Length && text[i + 1] == '\n') i++; row.Add(f.ToString()); f.Clear(); rows.Add(row.Take(MaxCols).ToList()); row = []; }
            else f.Append(ch);
        }
        if (f.Length > 0 || row.Count > 0) { row.Add(f.ToString()); rows.Add(row.Take(MaxCols).ToList()); }
        return rows;
    }

    /// <summary>The values of one sheet (the first, or the one asked for), as the file last calculated them.</summary>
    public static LinkedData ReadXlsx(byte[] bytes, string? want) => ReadXlsx(bytes, want, false);

    /// <summary>
    /// With all set, every visible sheet comes back in Tabs (at most MaxAllRows rows in all), so a workbook can link
    /// every tab of a file with one download.
    /// </summary>
    public static LinkedData ReadXlsx(byte[] bytes, string? want, bool all)
    {
        using var doc = SpreadsheetDocument.Open(new MemoryStream(bytes), false);
        var wbp = doc.WorkbookPart ?? throw new LinkException("That spreadsheet is empty.");
        var sheets = wbp.Workbook.Sheets?.Elements<Sheet>().Where(s => s.State is null || s.State.Value == SheetStateValues.Visible).ToList() ?? [];
        if (sheets.Count == 0) throw new LinkException("That spreadsheet has no sheets.");
        var pick = sheets.FirstOrDefault(s => string.Equals(s.Name?.Value, want, StringComparison.OrdinalIgnoreCase)) ?? sheets[0];
        var shared = wbp.SharedStringTablePart?.SharedStringTable?.Elements<SharedStringItem>().Select(x => x.InnerText).ToList() ?? [];
        var styles = wbp.WorkbookStylesPart?.Stylesheet;
        var map = new LookMap(wbp);
        var data = new LinkedData { Sheets = sheets.Select(s => s.Name?.Value ?? "").ToList(), Sheet = pick.Name?.Value };
        if (!all)
        {
            var (rows, cut, lk) = ReadSheet((WorksheetPart)wbp.GetPartById(pick.Id!), shared, styles, map);
            data.Rows = rows; data.Cut = cut; data.Looks = lk.Looks; data.Styled = lk.Styled;
            return data;
        }
        var total = 0;
        foreach (var sh in sheets)
        {
            if (sh.Id?.Value is not { } id || wbp.GetPartById(id) is not WorksheetPart wp) continue;
            if (total >= MaxAllRows) { data.Cut = true; break; }
            var (rows, cut, lk) = ReadSheet(wp, shared, styles, map);
            if (total + rows.Count > MaxAllRows) { rows = rows.Take(MaxAllRows - total).ToList(); cut = true; }
            total += rows.Count;
            data.Tabs.Add(new LinkedTab { Name = sh.Name?.Value ?? "", Rows = rows, Cut = cut, Looks = lk.Looks, Styled = lk.Styled });
            data.Cut |= cut;
        }
        data.Sheet = null;
        return data;
    }

    private static (List<List<string>> Rows, bool Cut, SheetLooks Looks) ReadSheet(WorksheetPart part, List<string> shared, Stylesheet? styles, LookMap map)
    {
        var rows = new List<List<string>>(); var cut = false; var looks = new SheetLooks(); var rowLooks = new Dictionary<int, Dictionary<string, object>>();
        var grid = new SortedDictionary<int, SortedDictionary<int, string>>(); int maxC = 0;
        using (var reader = DocumentFormat.OpenXml.OpenXmlReader.Create(part))
        {
            while (reader.Read())
            {
                if (reader.ElementType == typeof(Row) && reader.IsStartElement)
                {
                    // a row formatted as a whole (Format › the row's colour): its empty cells take that look
                    var ra = reader.Attributes;
                    var rIdx = ra.FirstOrDefault(x => x.LocalName == "r").Value; var rS = ra.FirstOrDefault(x => x.LocalName == "s").Value; var rC = ra.FirstOrDefault(x => x.LocalName == "customFormat").Value;
                    if ((rC == "1" || rC == "true") && uint.TryParse(rS, out var rsi) && int.TryParse(rIdx, out var rn) && rn <= MaxRows && map.Xf(rsi) is { } rl) rowLooks[rn] = rl;
                    continue;
                }
                if (reader.ElementType != typeof(Cell) || !reader.IsStartElement) continue;
                var c = (Cell)reader.LoadCurrentElement()!;
                var (col, row) = Ref(c.CellReference?.Value);
                if (row < 1 || row > MaxRows) { if (row > MaxRows) cut = true; continue; }
                if (col >= MaxCols) { cut = true; continue; }
                // a cell's look counts even when it's empty (a coloured row, a box drawn round a table)
                if (c.StyleIndex?.Value is uint si && map.Xf(si) is { } look) looks.Set(col, row, look);
                var v = Value(c, shared, styles);
                if (v.Length == 0) continue;
                if (!grid.TryGetValue(row, out var r)) grid[row] = r = new SortedDictionary<int, string>();
                r[col] = v; if (col + 1 > maxC) maxC = col + 1;
            }
        }
        if (grid.Count > 0)
        {
            var top = grid.Keys.Last();
            for (var r = 1; r <= top; r++)
            {
                var line = new List<string>(new string[maxC].Select(_ => ""));
                if (grid.TryGetValue(r, out var cells)) foreach (var kv in cells) line[kv.Key] = kv.Value;
                rows.Add(line);
            }
        }
        var width = Math.Max(maxC, looks.Cells.Count > 0 ? looks.Cells.Keys.Max(k => k.Col) + 1 : 0);
        foreach (var (rn, rl) in rowLooks)
            for (var col = 0; col < width; col++) if (!looks.Cells.ContainsKey((col, rn))) looks.Set(col, rn, rl);
        ApplyRules(part, map, grid, looks);
        looks.Finish();
        return (rows, cut || looks.Cut, looks);
    }

    private static (int Col, int Row) Ref(string? r)
    {
        if (string.IsNullOrEmpty(r)) return (-1, -1);
        int c = 0, i = 0;
        while (i < r.Length && char.IsLetter(r[i])) { c = c * 26 + (char.ToUpperInvariant(r[i]) - 'A' + 1); i++; }
        return (c - 1, int.TryParse(r.AsSpan(i), out var row) ? row : -1);
    }

    private static string Value(Cell c, List<string> shared, Stylesheet? styles)
    {
        var raw = c.CellValue?.Text ?? c.InlineString?.InnerText ?? "";
        var t = c.DataType?.Value;
        if (t == CellValues.SharedString) return int.TryParse(raw, out var i) && i < shared.Count ? shared[i] : "";
        if (t == CellValues.Boolean) return raw == "1" ? "TRUE" : "FALSE";
        if (t == CellValues.String || t == CellValues.InlineString || t == CellValues.Error) return raw;
        if (raw.Length == 0) return "";
        // a date stored as a number: write it the way a person reads it
        if (c.StyleIndex is { } si && styles?.CellFormats is { } cf && si.Value < cf.Count?.Value &&
            double.TryParse(raw, NumberStyles.Float, CultureInfo.InvariantCulture, out var serial))
        {
            var fmt = cf.Elements<CellFormat>().ElementAtOrDefault((int)si.Value)?.NumberFormatId?.Value ?? 0;
            var code = styles.NumberingFormats?.Elements<NumberingFormat>().FirstOrDefault(n => n.NumberFormatId?.Value == fmt)?.FormatCode?.Value ?? "";
            var isDate = fmt is >= 14 and <= 22 or >= 45 and <= 47 || (code.Length > 0 && DateCode().IsMatch(code.Replace("\"", "")));
            if (isDate && serial > 0 && serial < 2958466)
            {
                var d = DateTime.FromOADate(serial);
                return d.TimeOfDay == TimeSpan.Zero ? d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) : d.ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture);
            }
        }
        return double.TryParse(raw, NumberStyles.Float, CultureInfo.InvariantCulture, out var num) ? num.ToString(CultureInfo.InvariantCulture) : raw;
    }

    /// <summary>A Word file as simple, safe HTML: headings, paragraphs, bold/italic/underline, lists and tables.</summary>
    public static string DocxToHtml(byte[] bytes)
    {
        using var doc = WordprocessingDocument.Open(new MemoryStream(bytes), false);
        var body = doc.MainDocumentPart?.Document?.Body ?? throw new LinkException("That document is empty.");
        var styles = doc.MainDocumentPart!.StyleDefinitionsPart?.Styles;
        var sb = new StringBuilder(); var inList = "";
        foreach (var el in body.Elements())
        {
            if (el is W.Paragraph p)
            {
                var list = p.ParagraphProperties?.NumberingProperties is not null ? "ul" : "";
                if (list != inList) { if (inList.Length > 0) sb.Append("</").Append(inList).Append('>'); if (list.Length > 0) sb.Append('<').Append(list).Append('>'); inList = list; }
                var tag = Tag(p, styles); var inner = Runs(p);
                if (list.Length > 0) sb.Append("<li>").Append(inner).Append("</li>");
                else sb.Append('<').Append(tag).Append(Align(p)).Append('>').Append(inner.Length > 0 ? inner : "<br>").Append("</").Append(tag).Append('>');
            }
            else if (el is W.Table t)
            {
                if (inList.Length > 0) { sb.Append("</").Append(inList).Append('>'); inList = ""; }
                sb.Append("<table><tbody>");
                var first = true;
                foreach (var tr in t.Elements<W.TableRow>())
                {
                    sb.Append("<tr>");
                    foreach (var tc in tr.Elements<W.TableCell>())
                    {
                        var cellTag = first ? "th" : "td";
                        sb.Append('<').Append(cellTag).Append('>').Append(string.Join("<br>", tc.Elements<W.Paragraph>().Select(Runs))).Append("</").Append(cellTag).Append('>');
                    }
                    sb.Append("</tr>"); first = false;
                }
                sb.Append("</tbody></table>");
            }
        }
        if (inList.Length > 0) sb.Append("</").Append(inList).Append('>');
        return sb.ToString();
    }

    private static string Tag(W.Paragraph p, W.Styles? styles)
    {
        var id = p.ParagraphProperties?.ParagraphStyleId?.Val?.Value ?? "";
        var name = styles?.Elements<W.Style>().FirstOrDefault(s => s.StyleId?.Value == id)?.StyleName?.Val?.Value ?? id;
        var m = Heading().Match(name.Replace(" ", ""));
        if (m.Success && int.TryParse(m.Groups[1].Value, out var lv) && lv is >= 1 and <= 4) return "h" + lv;
        if (name.Equals("Title", StringComparison.OrdinalIgnoreCase)) return "h1";
        return "p";
    }

    private static string Align(W.Paragraph p)
    {
        var j = p.ParagraphProperties?.Justification?.Val?.Value;
        if (j == W.JustificationValues.Center) return " style=\"text-align:center\"";
        if (j == W.JustificationValues.Right || j == W.JustificationValues.End) return " style=\"text-align:right\"";
        if (j == W.JustificationValues.Both) return " style=\"text-align:justify\"";
        return "";
    }

    private static string Runs(W.Paragraph p)
    {
        var sb = new StringBuilder();
        foreach (var r in p.Descendants<W.Run>())
        {
            var t = new StringBuilder();
            foreach (var x in r.ChildElements)
            {
                if (x is W.Text tx) t.Append(SecurityElement.Escape(tx.Text));
                else if (x is W.TabChar) t.Append("&emsp;");
                else if (x is W.Break) t.Append("<br>");
            }
            if (t.Length == 0) continue;
            var rp = r.RunProperties; var s = t.ToString();
            if (rp?.Bold is { } b && (b.Val is null || b.Val.Value)) s = "<b>" + s + "</b>";
            if (rp?.Italic is { } i && (i.Val is null || i.Val.Value)) s = "<i>" + s + "</i>";
            if (rp?.Underline?.Val is { } u && u.Value != W.UnderlineValues.None) s = "<u>" + s + "</u>";
            sb.Append(s);
        }
        return sb.ToString();
    }

    [GeneratedRegex(@"^/(spreadsheets|document|presentation)/d/(e/)?([A-Za-z0-9_-]{10,})")] private static partial Regex GoogleFile();
    [GeneratedRegex(@"(?i)^heading(\d)$")] private static partial Regex Heading();
    [GeneratedRegex(@"(?i)(^|[^a-z])(d{1,4}|m{1,4}|y{2,4})([^a-z]|$)")] private static partial Regex DateCode();
}
