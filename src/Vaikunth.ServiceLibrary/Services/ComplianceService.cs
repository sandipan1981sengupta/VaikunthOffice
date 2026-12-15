using System.Text.Json;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary.Data;

namespace Vaikunth.ServiceLibrary;

/// <summary>
/// Storage for the client admin's compliance settings (labels, retention, eDiscovery cases, add-ins), the label on
/// each file, a tenant-wide file list for admins, and the audit log. The rules themselves live in Vaikunth.UI's ComplianceDesk.
/// </summary>
public interface IComplianceService
{
    /// <summary>A settings block ("labels", "retention", "cases", "addins") as JSON, or null when never saved.</summary>
    Task<string?> GetSettingAsync(Guid tenantId, string key);
    Task SaveSettingAsync(Guid tenantId, string key, string json, Guid userId);

    /// <summary>Every file of the client that isn't deleted (admins only).</summary>
    Task<List<TenantDocumentDto>> AllDocumentsAsync(Guid tenantId);
    Task<string?> GetLabelAsync(Guid tenantId, Guid documentId);
    Task<bool> SetLabelAsync(Guid tenantId, Guid documentId, string? labelKey, Guid userId);
    /// <summary>Soft delete by an admin or by a retention rule, whoever made the file.</summary>
    Task<bool> AdminDeleteAsync(Guid tenantId, Guid documentId, Guid? userId);

    Task AuditAsync(Guid tenantId, Guid? userId, string action, Guid? documentId, string detail);
    Task<List<AuditEntryDto>> AuditListAsync(Guid tenantId, int take, string? action, Guid? documentId);
}

public static class ComplianceJson
{
    public static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web)
    {
        Converters = { new System.Text.Json.Serialization.JsonStringEnumConverter() }
    };
}

public sealed class ComplianceService(SqlDb db) : IComplianceService
{
    public async Task<string?> GetSettingAsync(Guid tenantId, string key) =>
        (await db.QueryAsync("dbo.Vaikunth_Compliance_Get", p => p.With("@TenantId", tenantId).AddText("@SettingKey", key, 40), r => r.S("Json"))).FirstOrDefault();

    public Task SaveSettingAsync(Guid tenantId, string key, string json, Guid userId) =>
        db.ExecAsync("dbo.Vaikunth_Compliance_Set", p => p.With("@TenantId", tenantId).AddText("@SettingKey", key, 40)
            .With("@Json", json).With("@UserId", userId));

    public Task<List<TenantDocumentDto>> AllDocumentsAsync(Guid tenantId) =>
        db.QueryAsync("dbo.Vaikunth_Document_TenantList", p => p.With("@TenantId", tenantId), r => new TenantDocumentDto(
            r.G("DocumentId"), (SuiteApp)Convert.ToByte(r["AppKind"]), r.S("FileName"), r.G("CreatedBy"), r.S("CreatedByName"),
            r.Utc("CreatedUtc"), r.Utc("UpdatedUtc"), r.L("SizeBytes"), r.S("StoragePath"), r.SN("LabelKey")));

    public async Task<string?> GetLabelAsync(Guid tenantId, Guid documentId) =>
        (await db.QueryAsync("dbo.Vaikunth_Document_GetLabel", p => p.With("@TenantId", tenantId).With("@DocumentId", documentId), r => r.SN("LabelKey"))).FirstOrDefault();

    public async Task<bool> SetLabelAsync(Guid tenantId, Guid documentId, string? labelKey, Guid userId) =>
        await db.ExecAsync("dbo.Vaikunth_Document_SetLabel", p => p.With("@TenantId", tenantId).With("@DocumentId", documentId)
            .AddText("@LabelKey", labelKey, 40).With("@UserId", userId)) > 0;

    public async Task<bool> AdminDeleteAsync(Guid tenantId, Guid documentId, Guid? userId) =>
        await db.ExecAsync("dbo.Vaikunth_Document_AdminDelete", p => p.With("@TenantId", tenantId).With("@DocumentId", documentId).With("@UserId", userId)) > 0;

    public Task AuditAsync(Guid tenantId, Guid? userId, string action, Guid? documentId, string detail) =>
        db.ExecAsync("dbo.Vaikunth_Audit_Add", p => p.With("@TenantId", tenantId).With("@UserId", userId).AddText("@Action", action, 40)
            .With("@DocumentId", documentId).AddText("@Detail", detail.Length > 1000 ? detail[..1000] : detail, 1000));

    public Task<List<AuditEntryDto>> AuditListAsync(Guid tenantId, int take, string? action, Guid? documentId) =>
        db.QueryAsync("dbo.Vaikunth_Audit_List", p => p.With("@TenantId", tenantId).With("@Take", take).AddText("@Action", action, 40).With("@DocumentId", documentId),
            r => new AuditEntryDto(r.Utc("AtUtc"), r.GN("UserId"), r.S("UserName"), r.S("Action"), r.GN("DocumentId"), r.S("FileName"), r.S("Detail")));
}
