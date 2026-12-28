using System.Collections.Concurrent;
using System.Text;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.HrishikeshaWorkbook.Big;

/// <summary>An .xlsx / .csv file being read on the server after it was uploaded. The browser asks how far it has got.</summary>
public sealed class ImportJob
{
    public string Id { get; } = Guid.NewGuid().ToString("N");
    public Guid TenantId { get; init; }
    public Guid UserId { get; init; }
    public string State { get; set; } = "reading";   // reading | saving | done | failed
    public double Progress { get; set; }
    public string? Url { get; set; }
    public string? Error { get; set; }
    public bool Big { get; set; }
    public long Cells { get; set; }
    public DateTime Started { get; } = DateTime.UtcNow;
}

public static class ImportJobs
{
    /// <summary>Workbooks up to this many filled cells open the ordinary way (everything in the browser); bigger ones use tiles.</summary>
    public const long SmallCells = 250_000;
    private static readonly ConcurrentDictionary<string, ImportJob> Jobs = new();

    public static ImportJob? Get(string id, Guid userId) => Jobs.TryGetValue(id, out var j) && j.UserId == userId ? j : null;

    public static ImportJob Start(IServiceScopeFactory scopes, string uploaded, string fileName, Guid tenantId, Guid userId)
    {
        foreach (var old in Jobs.Values.Where(j => j.Started < DateTime.UtcNow.AddHours(-6)).ToList()) Jobs.TryRemove(old.Id, out _);
        var job = new ImportJob { TenantId = tenantId, UserId = userId };
        Jobs[job.Id] = job;
        _ = Task.Run(async () =>
        {
            using var scope = scopes.CreateScope();
            var log = scope.ServiceProvider.GetRequiredService<ILogger<ImportJob>>();
            var work = Path.Combine(Path.GetDirectoryName(uploaded)!, job.Id + ".tiles");
            try { await Run(scope.ServiceProvider, job, uploaded, fileName, work); }
            catch (ImportRefused ex) { job.State = "failed"; job.Error = ex.Message; }
            catch (Exception ex) when (ex is InvalidDataException or FileFormatException)
            {
                job.State = "failed"; job.Error = "This file couldn't be read as an Excel workbook. Save it as .xlsx in Excel and try again.";
                log.LogWarning(ex, "Import {File} failed", fileName);
            }
            catch (Exception ex)
            {
                job.State = "failed"; job.Error = ex is IOException ? "The server ran out of room while reading the file." : "The file couldn't be opened: " + ex.Message;
                log.LogError(ex, "Import {File} failed", fileName);
            }
            finally
            {
                try { File.Delete(uploaded); } catch { }
                try { if (Directory.Exists(work)) Directory.Delete(work, true); } catch { }
            }
        });
        return job;
    }

    private static async Task Run(IServiceProvider sp, ImportJob job, string uploaded, string fileName, string work)
    {
        var files = sp.GetRequiredService<IDocumentFileStore>();
        var docs = sp.GetRequiredService<IDocumentService>();
        var title = Path.GetFileNameWithoutExtension(fileName);
        if (string.IsNullOrWhiteSpace(title)) title = "Imported workbook";
        var tiles = new BigBook(work);
        Directory.CreateDirectory(work);
        var ext = Path.GetExtension(fileName).ToLowerInvariant();
        List<ImportedSheet> sheets;
        try
        {
            sheets = ext is ".csv" or ".txt" or ".tsv"
                ? XlsxImport.ReadCsv(uploaded, title, tiles, p => job.Progress = p * 0.9, CancellationToken.None)
                : XlsxImport.ReadXlsx(uploaded, tiles, p => job.Progress = p * 0.9, CancellationToken.None);
        }
        catch (DocumentFormat.OpenXml.Packaging.OpenXmlPackageException ex) { throw new InvalidDataException(ex.Message, ex); }
        job.Cells = sheets.Sum(s => s.Cells);
        job.State = "saving";

        // small enough: an ordinary workbook (cells in the file, everything in the browser)
        if (job.Cells <= SmallCells)
        {
            var content = StubJson(sheets, tiles, withCells: true, docId: null);
            if (files.SizeOf(content) <= sp.GetRequiredService<Microsoft.Extensions.Options.IOptions<StorageOptions>>().Value.MaxFileBytes)
            {
                var r = await docs.SaveAsync(job.TenantId, job.UserId, new DocumentSave { App = SuiteApp.Workbook, Title = title, Content = content });
                if (!r.Succeeded) throw new ImportRefused(r.Error ?? "The file couldn't be saved.");
                job.Url = CurrentApp.EditorUrl(SuiteApp.Workbook, r.Id); job.Progress = 1; job.State = "done";
                return;
            }
        }

        // large: settings in the file, cells in tiles beside it
        job.Big = true;
        var bytes = tiles.Bytes();
        var first = await docs.SaveAsync(job.TenantId, job.UserId, new DocumentSave { App = SuiteApp.Workbook, Title = title, Content = StubJson(sheets, tiles, false, null), ExtraBytes = bytes });
        if (!first.Succeeded || first.Id is not Guid id) throw new ImportRefused(first.Error ?? "The file couldn't be saved.");
        var book = new BigBook(files, job.TenantId, id);
        if (Directory.Exists(book.Dir)) Directory.Delete(book.Dir, true);
        Directory.CreateDirectory(Path.GetDirectoryName(book.Dir)!);
        Directory.Move(work, book.Dir);
        var second = await docs.SaveAsync(job.TenantId, job.UserId, new DocumentSave { DocumentId = id, App = SuiteApp.Workbook, Title = title, Content = StubJson(sheets, book, false, id), ExtraBytes = bytes });
        if (!second.Succeeded) throw new ImportRefused(second.Error ?? "The file couldn't be saved.");
        job.Url = CurrentApp.EditorUrl(SuiteApp.Workbook, id); job.Progress = 1; job.State = "done";
    }

    /// <summary>The workbook file: sheet settings, and either the cells themselves (small) or the tile ids (big).</summary>
    public static string StubJson(List<ImportedSheet> sheets, BigBook tiles, bool withCells, Guid? docId)
    {
        var sb = new StringBuilder();
        sb.Append("{\"sheets\":[");
        for (var i = 0; i < sheets.Count; i++)
        {
            var s = sheets[i];
            if (i > 0) sb.Append(',');
            sb.Append("{\"name\":").Append(XlsxImport.Q(s.Name)).Append(",\"rows\":").Append(s.Rows).Append(",\"cols\":").Append(s.Cols);
            if (!withCells) sb.Append(",\"bigId\":").Append(XlsxImport.Q(s.Id));
            sb.Append(",\"cells\":{");
            if (withCells)
            {
                var any = false;
                foreach (var (R, C) in tiles.Tiles(s.Id).OrderBy(t => t.R).ThenBy(t => t.C).ToList())
                    foreach (var kv in tiles.ReadTile(s.Id, R, C))
                    {
                        if (any) sb.Append(','); any = true;
                        var json = kv.Value;
                        // a web link goes into its cell
                        if (s.Links.TryGetValue(kv.Key, out var link) && json.StartsWith('{'))
                            json = "{\"link\":" + XlsxImport.Q(link) + (json.Length > 2 ? "," : "") + json[1..];
                        sb.Append('"').Append(kv.Key).Append("\":").Append(json);
                    }
            }
            sb.Append('}');
            sb.Append(",\"colW\":").Append(System.Text.Json.JsonSerializer.Serialize(s.ColW));
            sb.Append(",\"rowH\":").Append(System.Text.Json.JsonSerializer.Serialize(s.RowH));
            sb.Append(",\"hiddenRows\":").Append(System.Text.Json.JsonSerializer.Serialize(s.HiddenRows));
            sb.Append(",\"hiddenCols\":").Append(System.Text.Json.JsonSerializer.Serialize(s.HiddenCols));
            sb.Append(",\"merges\":").Append(System.Text.Json.JsonSerializer.Serialize(s.Merges));
            sb.Append(",\"freezeRows\":").Append(s.FreezeRows).Append(",\"freezeCols\":").Append(s.FreezeCols);
            if (s.TabColor is not null) sb.Append(",\"tabColor\":").Append(XlsxImport.Q(s.TabColor));
            if (s.Hidden) sb.Append(",\"hiddenSheet\":true");
            if (s.Lock is not null) sb.Append(",\"protected\":true,\"lock\":").Append(s.Lock);
            if (s.OpenCols.Count > 0) sb.Append(",\"openCols\":").Append(System.Text.Json.JsonSerializer.Serialize(s.OpenCols));
            if (!s.Gridlines) sb.Append(",\"gridlines\":false");
            if (s.Filter is not null) sb.Append(",\"filter\":").Append(XlsxImport.Q(s.Filter));
            if (s.Comments.Count > 0) sb.Append(",\"comments\":{").Append(string.Join(",", s.Comments.Select(kv => XlsxImport.Q(kv.Key) + ":" + kv.Value))).Append('}');
            if (s.Rules.Count > 0) sb.Append(",\"rules\":[").Append(string.Join(",", s.Rules)).Append(']');
            if (s.Validations.Count > 0) sb.Append(",\"validations\":[").Append(string.Join(",", s.Validations)).Append(']');
            sb.Append('}');
        }
        var names = sheets.Count > 0 ? sheets[0].BookNames : new();
        sb.Append("],\"names\":{").Append(string.Join(",", names.Select(kv => XlsxImport.Q(kv.Key) + ":" + XlsxImport.Q(kv.Value)))).Append("},\"versions\":[],\"meta\":{\"xl\":1").Append(sheets.Count > 0 && sheets[0].BookLock is string bl ? ",\"structure\":true,\"structLock\":" + bl : "").Append('}');
        if (!withCells)
            sb.Append(",\"big\":{\"v\":1,\"tileRows\":").Append(BigBook.TileRows).Append(",\"tileCols\":").Append(BigBook.TileCols)
              .Append(docId is Guid d ? ",\"doc\":\"" + d.ToString("D") + "\"" : "").Append('}');
        sb.Append('}');
        return sb.ToString();
    }
}

public sealed class ImportRefused : Exception { public ImportRefused(string m) : base(m) { } }
