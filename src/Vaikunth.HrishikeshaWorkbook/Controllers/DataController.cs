using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Vaikunth.DtoLibrary;
using Vaikunth.HrishikeshaWorkbook.Data;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.HrishikeshaWorkbook.Controllers;

/// <summary>
/// Data for Workbook queries (Data › Get data): web files, other workbooks, and SQL Server sources.
/// SQL Server sources belong to the client and are set up by its admins; the password is kept encrypted on the server
/// and never sent to the browser. Admins also write the saved SQL; everyone in the client can refresh it.
/// </summary>
[Area("workbook"), Authorize]
public sealed class DataController : Controller
{
    private readonly IDocumentService _documents;
    private readonly IDocumentFileStore _files;
    private readonly IDataProtector _protect;
    private static readonly SemaphoreSlim StoreLock = new(1, 1);

    public DataController(IDocumentService documents, IDocumentFileStore files, IDataProtectionProvider dp)
    {
        _documents = documents; _files = files; _protect = dp.CreateProtector("Vaikunth.Workbook.SqlSources.v1");
    }

    private bool IsAdmin => User.IsInRole(AppRoles.TenantAdmin) || User.IsSuperAdmin();
    private string StorePath => $"{User.TenantId():N}/Workbook/_sql-sources.json";

    // ------------------------------------------------------------------ web
    public sealed record WebRequest(string Url, string? Format, int Table);

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Web([FromBody] WebRequest req, CancellationToken ct)
    {
        try
        {
            var f = await DataSources.FetchAsync(req.Url, req.Format, req.Table, ct);
            return Json(new { ok = true, rows = f.Rows, tables = f.Tables, format = f.Format, total = f.Total });
        }
        catch (Exception e) when (e is InvalidDataException or HttpRequestException or TaskCanceledException or JsonException or System.Net.Sockets.SocketException)
        {
            return Json(new { ok = false, error = e is TaskCanceledException ? "The site took too long to answer." : e is JsonException ? "That isn't valid JSON." : e.Message });
        }
    }

    // ------------------------------------------------------------------ other workbooks (the browser works out their formulas)
    [HttpGet]
    public async Task<IActionResult> Books()
    {
        var list = await _documents.RecentAsync(User.TenantId(), User.UserId(), SuiteApp.Workbook, 200);
        return Json(list.Select(d => new { id = d.DocumentId, title = d.Title, modified = d.ModifiedUtc }));
    }

    [HttpGet]
    public async Task<IActionResult> Book(Guid id)
    {
        var doc = await _documents.GetAsync(User.TenantId(), User.UserId(), id);
        if (doc is null || doc.App != SuiteApp.Workbook) return Json(new { ok = false, error = "That workbook isn't available to you." });
        if (Big.BigBook.StubOf(doc.Content) is not null) return Json(new { ok = false, error = "Large-file workbooks can't be used as a source yet. Download it as .xlsx and use a range from it." });
        return Content("{\"ok\":true,\"title\":" + JsonSerializer.Serialize(doc.Title) + ",\"content\":" + JsonSerializer.Serialize(doc.Content) + "}", "application/json");
    }

    // ------------------------------------------------------------------ SQL Server sources
    public sealed class SqlSource
    {
        public string Id { get; set; } = Guid.NewGuid().ToString("N")[..10];
        public string Name { get; set; } = "";
        public string Server { get; set; } = "";
        public string Database { get; set; } = "";
        public string User { get; set; } = "";
        public string Secret { get; set; } = "";           // the password, encrypted with Data Protection
        public bool Encrypt { get; set; } = true;
        public bool TrustCert { get; set; }
        public List<SqlSaved> Queries { get; set; } = new();
    }
    public sealed class SqlSaved
    {
        public string Id { get; set; } = Guid.NewGuid().ToString("N")[..10];
        public string Name { get; set; } = "";
        public string Sql { get; set; } = "";
    }

    private async Task<List<SqlSource>> LoadAsync()
    {
        var text = await _files.ReadAsync(StorePath);
        if (string.IsNullOrWhiteSpace(text)) return new();
        try { return JsonSerializer.Deserialize<List<SqlSource>>(text, JsonSerializerOptions.Web) ?? new(); } catch (JsonException) { return new(); }
    }
    private async Task SaveAsync(List<SqlSource> list)
    {
        var staged = await _files.StageAsync(StorePath, JsonSerializer.Serialize(list, JsonSerializerOptions.Web));
        _files.Commit(staged, StorePath);
    }
    private string ConnString(SqlSource s)
    {
        var b = new SqlConnectionStringBuilder { DataSource = s.Server, InitialCatalog = s.Database, Encrypt = s.Encrypt, TrustServerCertificate = s.TrustCert };
        if (string.IsNullOrWhiteSpace(s.User)) b.IntegratedSecurity = true;
        else { b.UserID = s.User; b.Password = string.IsNullOrEmpty(s.Secret) ? "" : _protect.Unprotect(s.Secret); }
        return b.ConnectionString;
    }

    /// <summary>The sources and saved queries; SQL text only for admins, passwords never.</summary>
    [HttpGet]
    public async Task<IActionResult> SqlSources()
    {
        var list = await LoadAsync();
        return Json(new
        {
            admin = IsAdmin,
            sources = list.Select(s => new
            {
                s.Id, s.Name, server = IsAdmin ? s.Server : null, database = IsAdmin ? s.Database : null, user = IsAdmin ? s.User : null, s.Encrypt, s.TrustCert,
                queries = s.Queries.Select(q => new { q.Id, q.Name, sql = IsAdmin ? q.Sql : null })
            })
        });
    }

    public sealed record SourceEdit(string? Id, string Name, string Server, string Database, string? User, string? Password, bool Encrypt, bool TrustCert);

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> SqlSourceSave([FromBody] SourceEdit e)
    {
        if (!IsAdmin) return Json(new { ok = false, error = "Only an admin can set up SQL Server sources." });
        if (string.IsNullOrWhiteSpace(e.Name) || string.IsNullOrWhiteSpace(e.Server) || string.IsNullOrWhiteSpace(e.Database)) return Json(new { ok = false, error = "Fill in the name, server and database." });
        await StoreLock.WaitAsync();
        try
        {
            var list = await LoadAsync();
            var s = list.FirstOrDefault(x => x.Id == e.Id);
            if (s is null) { s = new SqlSource(); list.Add(s); }
            s.Name = e.Name.Trim(); s.Server = e.Server.Trim(); s.Database = e.Database.Trim(); s.User = (e.User ?? "").Trim(); s.Encrypt = e.Encrypt; s.TrustCert = e.TrustCert;
            if (!string.IsNullOrEmpty(e.Password)) s.Secret = _protect.Protect(e.Password);   // empty = keep the one saved before
            await SaveAsync(list);
            return Json(new { ok = true, id = s.Id });
        }
        finally { StoreLock.Release(); }
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> SqlSourceDelete(string id)
    {
        if (!IsAdmin) return Json(new { ok = false, error = "Only an admin can remove SQL Server sources." });
        await StoreLock.WaitAsync();
        try { var list = await LoadAsync(); list.RemoveAll(x => x.Id == id); await SaveAsync(list); return Json(new { ok = true }); }
        finally { StoreLock.Release(); }
    }

    public sealed record QueryEdit(string SourceId, string? Id, string Name, string Sql);

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> SqlQuerySave([FromBody] QueryEdit e)
    {
        if (!IsAdmin) return Json(new { ok = false, error = "Only an admin can write SQL queries." });
        var why = DataSources.CheckSelect(e.Sql); if (why is not null) return Json(new { ok = false, error = why });
        await StoreLock.WaitAsync();
        try
        {
            var list = await LoadAsync();
            var s = list.FirstOrDefault(x => x.Id == e.SourceId); if (s is null) return Json(new { ok = false, error = "That source is gone." });
            var q = s.Queries.FirstOrDefault(x => x.Id == e.Id);
            if (q is null) { q = new SqlSaved(); s.Queries.Add(q); }
            q.Name = string.IsNullOrWhiteSpace(e.Name) ? "Query " + s.Queries.Count : e.Name.Trim(); q.Sql = e.Sql.Trim();
            await SaveAsync(list);
            return Json(new { ok = true, id = q.Id });
        }
        finally { StoreLock.Release(); }
    }

    public sealed record SqlRun(string SourceId, string? QueryId, string? Sql);

    /// <summary>Runs a saved query (anyone in the client), or new SQL text (admins only, to try it out).</summary>
    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Sql([FromBody] SqlRun run, CancellationToken ct)
    {
        var list = await LoadAsync();
        var s = list.FirstOrDefault(x => x.Id == run.SourceId);
        if (s is null) return Json(new { ok = false, error = "That SQL Server source isn't set up here." });
        string sql;
        if (!string.IsNullOrWhiteSpace(run.QueryId)) { var q = s.Queries.FirstOrDefault(x => x.Id == run.QueryId); if (q is null) return Json(new { ok = false, error = "That saved query is gone." }); sql = q.Sql; }
        else if (IsAdmin && !string.IsNullOrWhiteSpace(run.Sql)) sql = run.Sql;
        else return Json(new { ok = false, error = "Pick a saved query. Only an admin can write new SQL." });
        try
        {
            var f = await DataSources.SqlAsync(ConnString(s), sql, ct);
            return Json(new { ok = true, rows = f.Rows, total = f.Total });
        }
        catch (Exception e) when (e is SqlException or InvalidDataException or InvalidOperationException or System.Security.Cryptography.CryptographicException or ArgumentException)
        {
            return Json(new { ok = false, error = e is System.Security.Cryptography.CryptographicException ? "The saved password can't be read on this server. An admin needs to type it again." : e.Message });
        }
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> SqlTest(string id, CancellationToken ct)
    {
        if (!IsAdmin) return Json(new { ok = false, error = "Only an admin can test sources." });
        var s = (await LoadAsync()).FirstOrDefault(x => x.Id == id);
        if (s is null) return Json(new { ok = false, error = "That source is gone." });
        try
        {
            var csb = new SqlConnectionStringBuilder(ConnString(s)) { ConnectTimeout = 10 };
            await using var cn = new SqlConnection(csb.ConnectionString); await cn.OpenAsync(ct);
            return Json(new { ok = true, version = cn.ServerVersion });
        }
        catch (Exception e) when (e is SqlException or InvalidOperationException or System.Security.Cryptography.CryptographicException or ArgumentException) { return Json(new { ok = false, error = e.Message }); }
    }
}
