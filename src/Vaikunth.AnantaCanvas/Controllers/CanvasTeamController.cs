using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.AnantaCanvas.Controllers;

/// <summary>
/// Ananta Canvas for a whole company: writing back to a linked workbook, people for a team chart, reading the tables of a
/// database, shared shapes and ready diagrams, links that open without signing in, and dates in the calendar.
/// What the company shares is kept as JSON beside its other settings (IComplianceService), so the database needs no change.
/// </summary>
[Area("canvas"), Authorize, Route("canvas/team")]
public sealed class CanvasTeamController(IDocumentService documents, IUserService users, IComplianceService store, ICalendarService calendar,
    LinkAccounts accounts, IConfiguration config) : Controller
{
    private const string LibraryKey = "canvas.library", LinksKey = "canvas.links", BossKey = "canvas.boss";
    private const int MaxItem = 3 * 1024 * 1024, MaxLibrary = 12 * 1024 * 1024;
    private static readonly SemaphoreSlim Gate = new(1, 1);
    private static readonly JsonSerializerOptions Web = JsonSerializerOptions.Web;
    private IActionResult No(string error) => Json(new { ok = false, error });
    private Guid Tenant => User.TenantId();
    private Guid Me => User.UserId();

    // ============================================================ writing back to a workbook
    public sealed record CellChange(string A, string? Was, string? Now);
    public sealed class CellsRequest { public Guid Id { get; set; } public string Sheet { get; set; } = ""; public List<CellChange> Changes { get; set; } = new(); }

    /// <summary>Puts new values in cells of a workbook the person may change. A cell that holds a formula, or that somebody
    /// changed since it was read, is left alone and named in the answer.</summary>
    [HttpPost("cells"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Cells([FromBody] CellsRequest q)
    {
        if (User.IsSuperAdmin()) return No("Sign in as somebody of a company first.");
        if (q.Changes.Count is 0 or > 5000) return No("There is nothing to write.");
        await Gate.WaitAsync();
        try
        {
            var d = await documents.GetAsync(Tenant, Me, q.Id);
            if (d is null || d.App != SuiteApp.Workbook) return No("This workbook was deleted, or you may not open it.");
            JsonNode? root; try { root = JsonNode.Parse(d.Content); } catch (JsonException) { return No("This workbook can't be read."); }
            var sheet = (root?["sheets"] as JsonArray)?.FirstOrDefault(s => string.Equals((string?)s?["name"], q.Sheet, StringComparison.OrdinalIgnoreCase)) as JsonObject;
            if (sheet is null) return No($"The sheet “{q.Sheet}” is no longer in the workbook.");
            if (sheet["protected"] is JsonValue pv && pv.TryGetValue<bool>(out var locked) && locked) return No($"The sheet “{q.Sheet}” is protected, so nothing was written.");
            if (sheet["cells"] is not JsonObject cells) sheet["cells"] = cells = new JsonObject();
            var left = new List<string>(); var done = 0;
            foreach (var c in q.Changes)
            {
                if (!System.Text.RegularExpressions.Regex.IsMatch(c.A, "^[A-Z]{1,3}[1-9][0-9]{0,6}$")) continue;
                var cell = cells[c.A] as JsonObject; var was = (string?)cell?["input"] ?? "";
                if (was.StartsWith('=') || was != (c.Was ?? "")) { left.Add(c.A); continue; }
                var now = c.Now ?? ""; if (now.Length > 32000) now = now[..32000]; if (now.StartsWith('=')) now = "'" + now;      // words from a shape never become a formula
                if (cell is null) { if (now.Length == 0) continue; cells[c.A] = cell = new JsonObject(); }
                cell["input"] = now; done++;
                if (int.TryParse(c.A.AsSpan(c.A.IndexOfAny("0123456789".ToCharArray())), out var row) && (int?)sheet["rows"] is int rows && row > rows) sheet["rows"] = row + 20;
            }
            if (done > 0)
            {
                var r = await documents.SaveAsync(Tenant, Me, new DocumentSave { DocumentId = d.DocumentId, App = SuiteApp.Workbook, Title = d.Title, Content = root!.ToJsonString(Web) });
                if (!r.Succeeded) return No(r.Error ?? "You may read this workbook, but not change it.");
            }
            return Json(new { ok = true, done, left });
        }
        finally { Gate.Release(); }
    }

    // ============================================================ people for a team chart
    /// <summary>Everybody in the company with their title and department, and who they report to as it was last drawn.</summary>
    [HttpGet("people")]
    public async Task<IActionResult> People()
    {
        if (User.IsSuperAdmin()) return Json(new { ok = true, people = Array.Empty<object>() });
        var list = (await users.ListForTenantAsync(Tenant)).Where(p => p.IsActive).OrderBy(p => p.DisplayName).ToList();
        var boss = await ReadAsync<Dictionary<string, string>>(BossKey);
        return Json(new { ok = true, microsoft = accounts.Get("microsoft") is not null, people = list.Select(p => new { id = p.UserId, name = p.DisplayName, title = p.JobTitle ?? "", team = p.Department ?? "", boss = boss.GetValueOrDefault(p.UserId.ToString("N"), "") }) });
    }

    /// <summary>Remembers who reports to whom for the next chart (admins).</summary>
    [HttpPost("boss"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Boss([FromBody] Dictionary<string, string> map)
    {
        if (!User.IsInRole(AppRoles.TenantAdmin)) return Json(new { ok = false });
        var clean = map.Where(m => Guid.TryParse(m.Key, out _) && (m.Value == "" || Guid.TryParse(m.Value, out _))).Take(5000).ToDictionary(m => Guid.Parse(m.Key).ToString("N"), m => m.Value == "" ? "" : Guid.Parse(m.Value).ToString("N"));
        await SaveAsync(BossKey, clean); return Json(new { ok = true });
    }

    /// <summary>People and managers from the Microsoft directory of the person's own connected account.</summary>
    [HttpGet("directory")]
    public async Task<IActionResult> Directory(CancellationToken ct)
    {
        if (User.IsSuperAdmin()) return No("Sign in as somebody of a company first.");
        if (accounts.Get("microsoft") is null) return No("Your admin hasn't set up Microsoft sign-in yet (LinkedData:Microsoft in the settings).");
        var token = await accounts.AccessTokenAsync("microsoft", Tenant, Me, ct);
        if (token is null) return Json(new { ok = false, connect = "/links/signin/microsoft", error = "Connect your Microsoft account first." });
        var people = new List<object>(); var url = "https://graph.microsoft.com/v1.0/users?$select=id,displayName,jobTitle,department,accountEnabled&$expand=manager($select=id)&$top=200";
        for (var n = 0; n < 25 && url is not null; n++)
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, url); req.Headers.Authorization = new("Bearer", token);
            HttpResponseMessage res; try { res = await LinkAccounts.Http.SendAsync(req, ct); } catch (HttpRequestException) { return No("Microsoft can't be reached from this server just now."); }
            using (res)
            {
                if ((int)res.StatusCode is 401 or 403) return No("Your Microsoft admin has to allow reading the directory first (User.Read.All). Until then, use a list exported from Microsoft with Sheet to diagram.");
                if (!res.IsSuccessStatusCode) return No($"Microsoft answered {(int)res.StatusCode}. Try again in a while.");
                using var j = JsonDocument.Parse(await res.Content.ReadAsStringAsync(ct));
                foreach (var u in j.RootElement.GetProperty("value").EnumerateArray())
                {
                    if (u.TryGetProperty("accountEnabled", out var en) && en.ValueKind == JsonValueKind.False) continue;
                    people.Add(new { id = S(u, "id"), name = S(u, "displayName"), title = S(u, "jobTitle"), team = S(u, "department"), boss = u.TryGetProperty("manager", out var m) && m.ValueKind == JsonValueKind.Object ? S(m, "id") : "" });
                }
                var next = S(j.RootElement, "@odata.nextLink"); url = next.StartsWith("https://graph.microsoft.com/", StringComparison.Ordinal) ? next : null;
            }
        }
        return Json(new { ok = true, people });
    }
    private static string S(JsonElement e, string n) => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(n, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : "";

    // ============================================================ tables of a SQL Server database
    /// <summary>Servers an admin may read, from the settings: "Canvas": { "DatabaseServers": ["server1", "server2,1433"] }. None means switched off.</summary>
    private string[] Servers => config.GetSection("Canvas:DatabaseServers").Get<string[]>() ?? [];

    [HttpGet("servers")]
    public IActionResult ServerList() => Json(new { ok = true, admin = User.IsInRole(AppRoles.TenantAdmin), servers = User.IsInRole(AppRoles.TenantAdmin) ? Servers : [] });

    public sealed class DbRequest { public string Server { get; set; } = ""; public string Database { get; set; } = ""; public string? User { get; set; } public string? Password { get; set; } public bool Trust { get; set; } }

    /// <summary>Reads names of tables, columns and keys only, never the rows. The password is used once and kept nowhere.</summary>
    [HttpPost("tables"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Tables([FromBody] DbRequest q, CancellationToken ct)
    {
        if (!User.IsInRole(AppRoles.TenantAdmin)) return No("Only an admin of your company can connect to a database.");
        var server = Servers.FirstOrDefault(s => s == q.Server);
        if (server is null) return No("This server isn't in the list your company allows (Canvas:DatabaseServers).");
        if (string.IsNullOrWhiteSpace(q.Database)) return No("Write the name of the database.");
        var cs = new SqlConnectionStringBuilder { DataSource = server, InitialCatalog = q.Database.Trim(), ConnectTimeout = 10, ApplicationIntent = ApplicationIntent.ReadOnly, ApplicationName = "Ananta Canvas", TrustServerCertificate = q.Trust, Pooling = false };
        if (string.IsNullOrWhiteSpace(q.User)) cs.IntegratedSecurity = true; else { cs.UserID = q.User; cs.Password = q.Password ?? ""; }
        const string sql = """
            SELECT s.name AS sch, t.name AS tab, c.name AS col, ty.name AS typ, c.max_length AS len, c.precision AS prec, c.scale AS sca, c.is_nullable AS nul, c.is_identity AS idn,
              CASE WHEN EXISTS (SELECT 1 FROM sys.index_columns ic JOIN sys.indexes i ON i.object_id = ic.object_id AND i.index_id = ic.index_id WHERE i.is_primary_key = 1 AND ic.object_id = t.object_id AND ic.column_id = c.column_id) THEN 1 ELSE 0 END AS pk,
              fk.rsch, fk.rtab, fk.rcol
            FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id JOIN sys.columns c ON c.object_id = t.object_id JOIN sys.types ty ON ty.user_type_id = c.user_type_id
            OUTER APPLY (SELECT TOP 1 rs.name AS rsch, rt.name AS rtab, rc.name AS rcol FROM sys.foreign_key_columns f JOIN sys.tables rt ON rt.object_id = f.referenced_object_id JOIN sys.schemas rs ON rs.schema_id = rt.schema_id
              JOIN sys.columns rc ON rc.object_id = f.referenced_object_id AND rc.column_id = f.referenced_column_id WHERE f.parent_object_id = t.object_id AND f.parent_column_id = c.column_id) fk
            WHERE t.is_ms_shipped = 0 ORDER BY s.name, t.name, c.column_id
            """;
        try
        {
            await using var con = new SqlConnection(cs.ConnectionString); await con.OpenAsync(ct);
            await using var cmd = new SqlCommand(sql, con) { CommandTimeout = 30 }; await using var r = await cmd.ExecuteReaderAsync(ct);
            var tables = new List<object>(); List<object>? cols = null; string? cur = null; var n = 0;
            while (await r.ReadAsync(ct) && n++ < 40000)
            {
                var sch = r.GetString(0); var name = sch == "dbo" ? r.GetString(1) : sch + "." + r.GetString(1);
                if (name != cur) { cur = name; cols = new(); tables.Add(new { name, cols }); if (tables.Count > 600) break; }
                cols!.Add(new { n = r.GetString(2), t = TypeText(r.GetString(3), Convert.ToInt32(r["len"]), Convert.ToInt32(r["prec"]), Convert.ToInt32(r["sca"])), nn = !(bool)r["nul"], ai = (bool)r["idn"], pk = Convert.ToInt32(r["pk"]) == 1, fk = r["rtab"] is string rt ? new { t = (string)r["rsch"] == "dbo" ? rt : r["rsch"] + "." + rt, c = (string)r["rcol"] } : null });
            }
            return Json(new { ok = true, tables });
        }
        catch (SqlException e) { return No(e.Number is 18456 or 4060 ? "The database didn't accept this name and password." : "The database can't be reached, or it refused the connection."); }
        catch (Exception e) when (e is InvalidOperationException or PlatformNotSupportedException or System.ComponentModel.Win32Exception) { return No("The server couldn't sign in to the database. Give a user name and password."); }
    }
    private static string TypeText(string t, int len, int p, int s) => t switch
    {
        "nvarchar" or "nchar" => $"{t}({(len < 0 ? "max" : (len / 2).ToString())})", "varchar" or "char" or "varbinary" or "binary" => $"{t}({(len < 0 ? "max" : len.ToString())})", "decimal" or "numeric" => $"{t}({p},{s})", _ => t
    };

    // ============================================================ shapes and ready diagrams of the company
    public sealed class LibItem
    {
        public string Id { get; set; } = ""; public string Kind { get; set; } = "shape"; public string Name { get; set; } = ""; public string Group { get; set; } = ""; public string By { get; set; } = ""; public Guid ById { get; set; } public DateTime At { get; set; }
        /// <summary>Shapes and lines, or the pages of a ready diagram, as the editor wrote them.</summary>
        public JsonElement Data { get; set; }
        /// <summary>Its small picture (SVG).</summary>
        public string Pic { get; set; } = "";
    }

    [HttpGet("library")]
    public async Task<IActionResult> Library(string? kind)
    {
        if (User.IsSuperAdmin()) return Json(new { ok = true, items = Array.Empty<object>() });
        var admin = User.IsInRole(AppRoles.TenantAdmin); var all = await ReadAsync<List<LibItem>>(LibraryKey);
        return Json(new { ok = true, items = all.Where(i => kind is null || i.Kind == kind).OrderBy(i => i.Group).ThenBy(i => i.Name).Select(i => new { i.Id, i.Kind, i.Name, i.Group, i.By, i.At, i.Data, i.Pic, mine = admin || i.ById == Me }) });
    }

    [HttpPost("library"), ValidateAntiForgeryToken, RequestSizeLimit(MaxItem * 2)]
    public async Task<IActionResult> LibraryAdd([FromBody] LibItem item)
    {
        if (User.IsSuperAdmin()) return No("Sign in as somebody of a company first.");
        if (string.IsNullOrWhiteSpace(item.Name)) return No("Give it a name.");
        if (item.Data.ValueKind is not (JsonValueKind.Object or JsonValueKind.Array) || item.Data.GetRawText().Length > MaxItem) return No("This is too big to share. Leave out large pictures.");
        await Gate.WaitAsync();
        try
        {
            var all = await ReadAsync<List<LibItem>>(LibraryKey); var kind = item.Kind is "page" or "script" ? item.Kind : "shape"; var name = item.Name.Trim(); if (name.Length > 80) name = name[..80];
            var old = all.FirstOrDefault(i => i.Kind == kind && string.Equals(i.Name, name, StringComparison.OrdinalIgnoreCase));
            if (old is not null && old.ById != Me && !User.IsInRole(AppRoles.TenantAdmin)) return No($"{old.By} already shares “{old.Name}”. Pick another name.");
            if (old is not null) all.Remove(old);
            if (all.Count >= 1000 || all.Sum(i => (long)i.Data.GetRawText().Length + i.Pic.Length) + item.Data.GetRawText().Length > MaxLibrary) return No("The company's shared shapes are full. Remove some first.");
            var group = (item.Group ?? "").Trim(); if (group.Length > 40) group = group[..40];
            all.Add(new LibItem { Id = old?.Id ?? Guid.NewGuid().ToString("N"), Kind = kind, Name = name, Group = group, By = User.DisplayName(), ById = Me, At = DateTime.UtcNow, Data = item.Data, Pic = item.Pic.Length < 400_000 ? item.Pic : "" });
            await SaveAsync(LibraryKey, all); return Json(new { ok = true });
        }
        finally { Gate.Release(); }
    }

    [HttpPost("library/remove"), ValidateAntiForgeryToken]
    public async Task<IActionResult> LibraryRemove(string id)
    {
        await Gate.WaitAsync();
        try { var all = await ReadAsync<List<LibItem>>(LibraryKey); var i = all.FirstOrDefault(x => x.Id == id); if (i is null) return Json(new { ok = true }); if (i.ById != Me && !User.IsInRole(AppRoles.TenantAdmin)) return No("Only " + i.By + " or an admin can remove this."); all.Remove(i); await SaveAsync(LibraryKey, all); return Json(new { ok = true }); }
        finally { Gate.Release(); }
    }

    // ============================================================ links that open without signing in
    public sealed class LinkBook { public bool Off { get; set; } public List<PublicLink> Links { get; set; } = new(); }
    public sealed class PublicLink
    {
        public string Token { get; set; } = ""; public Guid Doc { get; set; } public Guid ById { get; set; } public string By { get; set; } = ""; public DateTime At { get; set; } public DateTime? Until { get; set; }
        /// <summary>Only a hash of the code word, when the link asks for one.</summary>
        public string? Code { get; set; } public bool Embed { get; set; } = true;
    }
    public sealed class LinkRequest { public Guid Id { get; set; } public int Days { get; set; } public string? Code { get; set; } public bool Embed { get; set; } }

    [HttpGet("links")]
    public async Task<IActionResult> Links(Guid id)
    {
        if (User.IsSuperAdmin() || await documents.GetAsync(Tenant, Me, id) is null) return No("Save the diagram first.");
        var b = await ReadAsync<LinkBook>(LinksKey); var admin = User.IsInRole(AppRoles.TenantAdmin);
        return Json(new { ok = true, off = b.Off, admin, links = b.Links.Where(l => l.Doc == id).OrderByDescending(l => l.At).Select(l => new { l.Token, l.By, l.At, l.Until, code = l.Code is not null, l.Embed, mine = admin || l.ById == Me, url = UrlOf(l) }) });
    }
    private string UrlOf(PublicLink l) => $"{Request.Scheme}://{Request.Host}{Request.PathBase}/canvas/view/{Tenant:N}{l.Token}";

    [HttpPost("links"), ValidateAntiForgeryToken]
    public async Task<IActionResult> LinkAdd([FromBody] LinkRequest q)
    {
        if (User.IsSuperAdmin()) return No("Sign in as somebody of a company first.");
        var d = await documents.GetAsync(Tenant, Me, q.Id); if (d is null || d.App != SuiteApp.Canvas) return No("Save the diagram first.");
        if (d.OwnerId != Me && !User.IsInRole(AppRoles.TenantAdmin)) return No($"Only {d.OwnerName} or an admin can make a link that opens without signing in.");
        await Gate.WaitAsync();
        try
        {
            var b = await ReadAsync<LinkBook>(LinksKey); if (b.Off) return No("Your admin has switched off links that open without signing in.");
            b.Links.RemoveAll(x => x.Until < DateTime.UtcNow.AddDays(-30)); if (b.Links.Count(x => x.Doc == q.Id) >= 20) return No("This diagram has 20 links already. Stop some of them first.");
            var l = new PublicLink { Token = Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(16)), Doc = q.Id, ById = Me, By = User.DisplayName(), At = DateTime.UtcNow, Until = q.Days is > 0 and < 4000 ? DateTime.UtcNow.AddDays(q.Days) : null, Embed = q.Embed };
            if (!string.IsNullOrWhiteSpace(q.Code)) l.Code = CanvasViewController.HashCode(l.Token, q.Code);
            b.Links.Add(l); await SaveAsync(LinksKey, b); return Json(new { ok = true, url = UrlOf(l) });
        }
        finally { Gate.Release(); }
    }

    [HttpPost("links/stop"), ValidateAntiForgeryToken]
    public async Task<IActionResult> LinkStop(string token)
    {
        await Gate.WaitAsync();
        try { var b = await ReadAsync<LinkBook>(LinksKey); var l = b.Links.FirstOrDefault(x => x.Token == token); if (l is not null) { if (l.ById != Me && !User.IsInRole(AppRoles.TenantAdmin)) return No("Only " + l.By + " or an admin can stop this link."); b.Links.Remove(l); await SaveAsync(LinksKey, b); } return Json(new { ok = true }); }
        finally { Gate.Release(); }
    }

    /// <summary>Admins can switch these links off for the whole company. Links made earlier stop working at once.</summary>
    [HttpPost("links/allow"), ValidateAntiForgeryToken]
    public async Task<IActionResult> LinkAllow(bool on)
    {
        if (!User.IsInRole(AppRoles.TenantAdmin)) return No("Only an admin can change this.");
        await Gate.WaitAsync(); try { var b = await ReadAsync<LinkBook>(LinksKey); b.Off = !on; await SaveAsync(LinksKey, b); return Json(new { ok = true }); } finally { Gate.Release(); }
    }

    // ============================================================ dates in the calendar
    public sealed class DateItem { public string Title { get; set; } = ""; public string Date { get; set; } = ""; public string? Owner { get; set; } public string? Notes { get; set; } }
    public sealed class DatesRequest { public Guid Id { get; set; } public List<DateItem> Items { get; set; } = new(); }

    /// <summary>Puts due dates in Vaijayanti Calendar as all-day entries; the owner of a step is invited when they are in the company.</summary>
    [HttpPost("dates"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Dates([FromBody] DatesRequest q)
    {
        if (User.IsSuperAdmin()) return No("Sign in as somebody of a company first.");
        var people = (await users.ListForTenantAsync(Tenant)).Where(p => p.IsActive).ToList(); var n = 0;
        foreach (var i in q.Items.Take(200))
        {
            if (!DateOnly.TryParseExact(i.Date, "yyyy-MM-dd", out var day) || string.IsNullOrWhiteSpace(i.Title)) continue;
            var start = new DateTime(day.Year, day.Month, day.Day, 0, 0, 0, DateTimeKind.Utc); var who = people.FirstOrDefault(p => string.Equals(p.DisplayName, i.Owner, StringComparison.OrdinalIgnoreCase));
            var e = new EventSave { Title = "Due: " + (i.Title.Length > 150 ? i.Title[..150] : i.Title), StartUtc = start, EndUtc = start.AddDays(1), AllDay = true, Color = "saffron", Notes = $"{i.Notes}\n{Request.Scheme}://{Request.Host}/canvas/editor?id={q.Id}".Trim() };
            if (who is not null && who.UserId != Me) e.People.Add(who.UserId);
            if ((await calendar.SaveAsync(Tenant, Me, e)).Succeeded) n++;
        }
        return Json(new { ok = n > 0, n, error = n > 0 ? null : "The calendar didn't take these dates." });
    }

    // ============================================================ kept as JSON
    private async Task<T> ReadAsync<T>(string key) where T : new()
    {
        var j = await store.GetSettingAsync(Tenant, key); if (string.IsNullOrEmpty(j)) return new T();
        try { return JsonSerializer.Deserialize<T>(j, Web) ?? new T(); } catch (JsonException) { return new T(); }
    }
    private Task SaveAsync<T>(string key, T value) => store.SaveSettingAsync(Tenant, key, JsonSerializer.Serialize(value, Web), Me);
}
