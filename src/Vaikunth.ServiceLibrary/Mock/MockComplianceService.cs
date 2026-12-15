using System.Collections.Concurrent;
using Vaikunth.DtoLibrary;

namespace Vaikunth.ServiceLibrary.Mock;

/// <summary>Compliance without SQL Server: kept in memory, lost on restart.</summary>
public sealed class MockComplianceService : IComplianceService
{
    private static readonly ConcurrentDictionary<(Guid, string), string> Settings = new();
    private static readonly ConcurrentDictionary<Guid, string> Labels = new();
    private static readonly List<(Guid Tenant, AuditEntryDto Entry)> Audit = new();
    private static readonly object AuditLock = new();

    public Task<string?> GetSettingAsync(Guid tenantId, string key) => Task.FromResult(Settings.TryGetValue((tenantId, key), out var j) ? j : null);

    public Task SaveSettingAsync(Guid tenantId, string key, string json, Guid userId) { Settings[(tenantId, key)] = json; return Task.CompletedTask; }

    public Task<List<TenantDocumentDto>> AllDocumentsAsync(Guid tenantId) =>
        Task.FromResult(MockDocumentService.AllOf(tenantId).Select(x => new TenantDocumentDto(x.Doc.DocumentId, x.Doc.App, x.Doc.Title, x.Doc.OwnerId,
            OwnerName(x.Doc), x.Doc.CreatedUtc, x.Doc.ModifiedUtc, x.Size, x.Path, Labels.TryGetValue(x.Doc.DocumentId, out var l) ? l : null)).ToList());

    private static string OwnerName(DocumentDto d) =>
        MockData.People.Values.FirstOrDefault(p => p.UserId == d.OwnerId)?.DisplayName ?? (d.OwnerName is "You" or "" ? "Priya Sharma" : d.OwnerName);

    public Task<string?> GetLabelAsync(Guid tenantId, Guid documentId) => Task.FromResult(Labels.TryGetValue(documentId, out var l) ? l : null);

    public Task<bool> SetLabelAsync(Guid tenantId, Guid documentId, string? labelKey, Guid userId)
    {
        if (labelKey is null) Labels.TryRemove(documentId, out _); else Labels[documentId] = labelKey;
        return Task.FromResult(true);
    }

    public Task<bool> AdminDeleteAsync(Guid tenantId, Guid documentId, Guid? userId) => Task.FromResult(MockDocumentService.Remove(tenantId, documentId));

    public Task AuditAsync(Guid tenantId, Guid? userId, string action, Guid? documentId, string detail)
    {
        var title = documentId is Guid id ? MockDocumentService.AllOf(tenantId).FirstOrDefault(x => x.Doc.DocumentId == id).Doc?.Title ?? "" : "";
        var who = userId is Guid u ? MockData.People.Values.FirstOrDefault(p => p.UserId == u)?.DisplayName ?? (u == MockUserService.DemoUserId ? "Priya Sharma" : "") : "System";
        lock (AuditLock)
        {
            Audit.Add((tenantId, new AuditEntryDto(DateTime.UtcNow, userId, who, action, documentId, title, detail)));
            if (Audit.Count > 5000) Audit.RemoveRange(0, 1000);
        }
        return Task.CompletedTask;
    }

    public Task<List<AuditEntryDto>> AuditListAsync(Guid tenantId, int take, string? action, Guid? documentId)
    {
        lock (AuditLock)
            return Task.FromResult(Audit.AsEnumerable().Reverse()
                .Where(x => x.Tenant == tenantId).Select(x => x.Entry)
                .Where(a => (action is null || a.Action == action) && (documentId is null || a.DocumentId == documentId))
                .Take(take).ToList());
    }
}
