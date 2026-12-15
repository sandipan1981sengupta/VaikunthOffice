namespace Vaikunth.DtoLibrary;

/// <summary>A sensitivity label a client admin sets up (Compliance › Labels). People put one on each file; the label's
/// rules then apply wherever the file is opened: a marking strip, a watermark, and what may not be done with it.</summary>
public sealed class SensitivityLabel
{
    /// <summary>Short id kept on the file, e.g. "confidential".</summary>
    public string Key { get; set; } = "";
    public string Name { get; set; } = "";
    /// <summary>Colour of the chip and the marking strip, e.g. "#C2410C".</summary>
    public string Color { get; set; } = "#64748B";
    public string Description { get; set; } = "";
    /// <summary>Higher = more sensitive. Moving a file to a lower rank is a "downgrade".</summary>
    public int Rank { get; set; }
    /// <summary>Text shown on the marking strip and in the header of downloads, e.g. "CONFIDENTIAL · Acme only". Empty = no strip.</summary>
    public string Marking { get; set; } = "";
    public bool Watermark { get; set; }
    public bool BlockDownload { get; set; }
    public bool BlockPrint { get; set; }
    public bool BlockCopy { get; set; }
    public bool BlockShare { get; set; }
}

/// <summary>The client's label set and how labels are used.</summary>
public sealed class LabelPolicy
{
    public List<SensitivityLabel> Labels { get; set; } = new();
    /// <summary>Label given to new files (null = none).</summary>
    public string? DefaultKey { get; set; }
    /// <summary>Every file must have a label: people are asked to pick one when a file has none.</summary>
    public bool Mandatory { get; set; }
    /// <summary>Lowering a file's label asks for a reason (kept in the audit log).</summary>
    public bool JustifyDowngrade { get; set; } = true;

    public static LabelPolicy Defaults() => new()
    {
        DefaultKey = "general",
        Labels =
        [
            new() { Key = "public", Name = "Public", Color = "#16A34A", Rank = 0, Description = "Fine to share with anyone, inside or outside the company." },
            new() { Key = "general", Name = "General", Color = "#2563EB", Rank = 1, Description = "Everyday work. Share inside the company." },
            new() { Key = "confidential", Name = "Confidential", Color = "#D97706", Rank = 2, Marking = "CONFIDENTIAL", Watermark = true,
                    Description = "Business data that would hurt the company if it got out. Marked and watermarked." },
            new() { Key = "restricted", Name = "Restricted", Color = "#DC2626", Rank = 3, Marking = "RESTRICTED · Do not forward", Watermark = true,
                    BlockDownload = true, BlockPrint = true, BlockCopy = true, BlockShare = true,
                    Description = "The most sensitive data. Can't be downloaded, printed, copied or shared." }
        ]
    };
}

/// <summary>A retention rule (Compliance › Retention): how long files are kept and what happens after.</summary>
public sealed class RetentionRule
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N")[..10];
    public string Name { get; set; } = "";
    /// <summary>Only files of this app (null = every app).</summary>
    public SuiteApp? App { get; set; }
    /// <summary>Only files with this label (null = any label).</summary>
    public string? LabelKey { get; set; }
    public int KeepDays { get; set; } = 365;
    /// <summary>keep = can't be deleted before the time is up; review = listed for an admin to remove after it;
    /// delete = removed by itself after it (a soft delete, the file stays on the server).</summary>
    public string Action { get; set; } = "keep";
    /// <summary>Count from "modified" or "created".</summary>
    public string Basis { get; set; } = "modified";
    public bool Enabled { get; set; } = true;
}

public sealed class RetentionPolicy
{
    public List<RetentionRule> Rules { get; set; } = new();
}

/// <summary>What an eDiscovery search looks for.</summary>
public sealed class CaseQuery
{
    /// <summary>Words to find. "quoted phrases", OR between words, -word to leave out.</summary>
    public string Words { get; set; } = "";
    /// <summary>Files made by these people (empty = anyone).</summary>
    public List<Guid> People { get; set; } = new();
    public List<SuiteApp> Apps { get; set; } = new();
    public DateTime? From { get; set; }
    public DateTime? To { get; set; }
    public string? LabelKey { get; set; }
}

/// <summary>An eDiscovery case: a search, a legal hold on what it finds, and exports.</summary>
public sealed class ComplianceCase
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N")[..10];
    public string Name { get; set; } = "";
    public string Description { get; set; } = "";
    /// <summary>open or closed. Closing a case lifts its hold.</summary>
    public string Status { get; set; } = "open";
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public string CreatedBy { get; set; } = "";
    public CaseQuery Query { get; set; } = new();
    /// <summary>Files held: they can't be deleted (by people, retention or anything else) while the case is open.</summary>
    public List<Guid> Held { get; set; } = new();
    /// <summary>People on hold: every file they made is held, including ones they make later.</summary>
    public List<Guid> Custodians { get; set; } = new();
    public DateTime? HoldSinceUtc { get; set; }
    public List<CaseExport> Exports { get; set; } = new();
}

public sealed class CaseExport
{
    public DateTime Utc { get; set; }
    public string By { get; set; } = "";
    public int Files { get; set; }
}

public sealed class CaseBook
{
    public List<ComplianceCase> Cases { get; set; } = new();
}

/// <summary>An add-in in the store: built in, or added by the client admin.</summary>
public sealed class AddinInfo
{
    public string Key { get; set; } = "";
    public string Name { get; set; } = "";
    public string Description { get; set; } = "";
    /// <summary>Font Awesome 4 icon name, e.g. "rupee".</summary>
    public string Icon { get; set; } = "puzzle-piece";
    public string Color { get; set; } = "#4F46E5";
    /// <summary>Address of the add-in's page. Built-in ones are under /_content/Vaikunth.UI/addins/.</summary>
    public string Url { get; set; } = "";
    /// <summary>Apps it works in: pages, workbook, slides.</summary>
    public List<string> Apps { get; set; } = new();
    public string Category { get; set; } = "Productivity";
    public string Maker { get; set; } = "Vaikunth Desk";
    public bool BuiltIn { get; set; }
}

/// <summary>The client's add-in settings (Compliance › Add-ins).</summary>
public sealed class AddinPolicy
{
    /// <summary>Built-in add-ins the admin turned off.</summary>
    public List<string> Blocked { get; set; } = new();
    /// <summary>Add-ins everyone gets without installing.</summary>
    public List<string> Deployed { get; set; } = new();
    /// <summary>People may install add-ins from the store themselves.</summary>
    public bool AllowUserInstall { get; set; } = true;
    /// <summary>The company's own add-ins (https pages).</summary>
    public List<AddinInfo> Custom { get; set; } = new();
}

/// <summary>One line of the audit log.</summary>
public sealed record AuditEntryDto(DateTime Utc, Guid? UserId, string UserName, string Action, Guid? DocumentId, string DocTitle, string Detail);

/// <summary>Every file of a client, for compliance (labels, retention, eDiscovery). Admins only.</summary>
public sealed record TenantDocumentDto(Guid DocumentId, SuiteApp App, string Title, Guid OwnerId, string OwnerName,
    DateTime CreatedUtc, DateTime ModifiedUtc, long SizeBytes, string StoragePath, string? LabelKey);
