using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Vaikunth.DtoLibrary;

namespace Vaikunth.ServiceLibrary;

/// <summary>A file found by an eDiscovery search.</summary>
public sealed record CaseHit(Guid DocumentId, SuiteApp App, string Title, string OwnerName, Guid OwnerId, DateTime ModifiedUtc,
    long SizeBytes, string? LabelKey, int Hits, string Snippet, bool Held);

/// <summary>A file a retention rule says can go (review) or went (delete).</summary>
public sealed record RetentionDue(Guid DocumentId, SuiteApp App, string Title, string OwnerName, DateTime ModifiedUtc, string Rule, string Action, DateTime DueUtc, bool Held);

/// <summary>
/// The compliance rules: sensitivity labels, retention, legal holds, eDiscovery search and export, add-ins and the audit log.
/// Settings are kept per client through <see cref="IComplianceService"/>; contents are read straight from the file store.
/// </summary>
public sealed class ComplianceDesk(IComplianceService store, IDocumentFileStore files, IDocumentService documents)
{
    public const string LabelsKey = "labels", RetentionKey = "retention", CasesKey = "cases", AddinsKey = "addins";

    private async Task<T> Read<T>(Guid tenantId, string key, Func<T> fallback)
    {
        var json = await store.GetSettingAsync(tenantId, key);
        if (string.IsNullOrWhiteSpace(json)) return fallback();
        try { return JsonSerializer.Deserialize<T>(json, ComplianceJson.Options) ?? fallback(); }
        catch (JsonException) { return fallback(); }
    }

    private Task Write<T>(Guid tenantId, string key, T value, Guid userId) =>
        store.SaveSettingAsync(tenantId, key, JsonSerializer.Serialize(value, ComplianceJson.Options), userId);

    public Task<LabelPolicy> LabelsAsync(Guid t) => Read(t, LabelsKey, LabelPolicy.Defaults);
    public Task<RetentionPolicy> RetentionAsync(Guid t) => Read(t, RetentionKey, () => new RetentionPolicy());
    public Task<CaseBook> CasesAsync(Guid t) => Read(t, CasesKey, () => new CaseBook());
    public Task<AddinPolicy> AddinsAsync(Guid t) => Read(t, AddinsKey, () => new AddinPolicy());
    public Task<List<string>> MyAddinsAsync(Guid t, Guid userId) => Read(t, "u:" + userId.ToString("N"), () => new List<string>());
    public Task SaveMyAddinsAsync(Guid t, Guid userId, List<string> keys) => Write(t, "u:" + userId.ToString("N"), keys.Distinct().Take(60).ToList(), userId);

    // ------------------------------------------------------------------ labels
    public async Task<string?> SaveLabelsAsync(Guid t, LabelPolicy p, Guid userId)
    {
        p.Labels = p.Labels.Where(l => !string.IsNullOrWhiteSpace(l.Name)).Take(20).ToList();
        if (p.Labels.Count == 0) return "Keep at least one label.";
        foreach (var l in p.Labels)
        {
            l.Name = Clip(l.Name.Trim(), 40);
            l.Key = string.IsNullOrWhiteSpace(l.Key) ? Slug(l.Name) : Slug(l.Key);
            l.Description = Clip(l.Description ?? "", 300);
            l.Marking = Clip(l.Marking ?? "", 80);
            if (!Regex.IsMatch(l.Color ?? "", "^#[0-9A-Fa-f]{6}$")) l.Color = "#64748B";
        }
        if (p.Labels.Select(l => l.Key).Distinct().Count() != p.Labels.Count) return "Two labels have the same name.";
        if (p.DefaultKey is not null && p.Labels.All(l => l.Key != p.DefaultKey)) p.DefaultKey = null;
        await Write(t, LabelsKey, p, userId);
        await store.AuditAsync(t, userId, "policy-labels", null, $"{p.Labels.Count} labels, default {p.DefaultKey ?? "none"}, mandatory {(p.Mandatory ? "yes" : "no")}");
        return null;
    }

    /// <summary>The label on a file and its rules (null = no label).</summary>
    public async Task<(SensitivityLabel? Label, LabelPolicy Policy)> LabelOfAsync(Guid t, Guid documentId)
    {
        var policy = await LabelsAsync(t);
        var key = await store.GetLabelAsync(t, documentId);
        return (key is null ? null : policy.Labels.FirstOrDefault(l => l.Key == key), policy);
    }

    /// <summary>Puts a label on a file. Lowering it needs a reason when the policy says so. Returns an error or null.</summary>
    public async Task<string?> SetLabelAsync(Guid t, Guid documentId, string? key, string? reason, Guid userId)
    {
        var (old, policy) = await LabelOfAsync(t, documentId);
        var next = key is null ? null : policy.Labels.FirstOrDefault(l => l.Key == key);
        if (key is not null && next is null) return "That label isn't there any more.";
        if (next is null && policy.Mandatory) return "Every file needs a label in your company.";
        var down = old is not null && (next is null || next.Rank < old.Rank);
        if (down && policy.JustifyDowngrade && string.IsNullOrWhiteSpace(reason)) return "Say why you are lowering the label.";
        await store.SetLabelAsync(t, documentId, next?.Key, userId);
        await store.AuditAsync(t, userId, down ? "label-lowered" : "label", documentId,
            $"{old?.Name ?? "No label"} → {next?.Name ?? "No label"}" + (string.IsNullOrWhiteSpace(reason) ? "" : $" · Reason: {Clip(reason.Trim(), 300)}"));
        return null;
    }

    /// <summary>New files get the default label.</summary>
    public async Task ApplyDefaultLabelAsync(Guid t, Guid documentId, Guid userId)
    {
        var p = await LabelsAsync(t);
        if (p.DefaultKey is not null) await store.SetLabelAsync(t, documentId, p.DefaultKey, userId);
    }

    // ------------------------------------------------------------------ holds and retention
    /// <summary>Why a file can't be deleted now (a legal hold or a "keep" retention rule), or null when it can.</summary>
    public async Task<string?> DeleteBlockAsync(Guid t, Guid documentId, TenantDocumentDto? doc = null)
    {
        var cases = await CasesAsync(t);
        doc ??= (await store.AllDocumentsAsync(t)).FirstOrDefault(d => d.DocumentId == documentId);
        var hold = cases.Cases.FirstOrDefault(c => c.Status == "open" && (c.Held.Contains(documentId) || (doc is not null && c.Custodians.Contains(doc.OwnerId))));
        if (hold is not null) return $"This file is on legal hold (case “{hold.Name}”), so it can't be deleted.";
        if (doc is null) return null;
        var rules = (await RetentionAsync(t)).Rules;
        foreach (var r in rules.Where(r => r.Enabled && r.Action == "keep" && Applies(r, doc)))
        {
            var until = BasisOf(r, doc).AddDays(r.KeepDays);
            if (until > DateTime.UtcNow) return $"Your company keeps these files until {until.ToLocalTime():d MMM yyyy} (rule “{r.Name}”).";
        }
        return null;
    }

    private static bool Applies(RetentionRule r, TenantDocumentDto d) => (r.App is null || r.App == d.App) && (r.LabelKey is null || r.LabelKey == d.LabelKey);
    private static DateTime BasisOf(RetentionRule r, TenantDocumentDto d) => r.Basis == "created" ? d.CreatedUtc : d.ModifiedUtc;

    public async Task<string?> SaveRetentionAsync(Guid t, RetentionPolicy p, Guid userId)
    {
        p.Rules = p.Rules.Where(r => !string.IsNullOrWhiteSpace(r.Name)).Take(50).ToList();
        foreach (var r in p.Rules)
        {
            r.Name = Clip(r.Name.Trim(), 80);
            if (r.KeepDays is < 1 or > 36500) return $"“{r.Name}”: keep between 1 day and 100 years.";
            if (r.Action is not ("keep" or "review" or "delete")) r.Action = "keep";
            if (r.Basis is not ("modified" or "created")) r.Basis = "modified";
            if (string.IsNullOrWhiteSpace(r.Id)) r.Id = Guid.NewGuid().ToString("N")[..10];
        }
        await Write(t, RetentionKey, p, userId);
        await store.AuditAsync(t, userId, "policy-retention", null, string.Join("; ", p.Rules.Select(r => $"{r.Name}: {r.Action} after {r.KeepDays} days")));
        return null;
    }

    /// <summary>Files past a "review" or "delete" rule's time.</summary>
    public async Task<List<RetentionDue>> DueAsync(Guid t)
    {
        var rules = (await RetentionAsync(t)).Rules.Where(r => r.Enabled && r.Action is "review" or "delete").ToList();
        if (rules.Count == 0) return new();
        var cases = (await CasesAsync(t)).Cases.Where(c => c.Status == "open").ToList();
        var docs = await store.AllDocumentsAsync(t);
        var keep = (await RetentionAsync(t)).Rules.Where(r => r.Enabled && r.Action == "keep").ToList();
        var now = DateTime.UtcNow;
        var list = new List<RetentionDue>();
        foreach (var d in docs)
            foreach (var r in rules.Where(r => Applies(r, d)))
            {
                var due = BasisOf(r, d).AddDays(r.KeepDays);
                if (due > now) continue;
                // a "keep" rule that still runs wins over removal
                if (keep.Any(k => Applies(k, d) && BasisOf(k, d).AddDays(k.KeepDays) > now)) continue;
                var held = cases.Any(c => c.Held.Contains(d.DocumentId) || c.Custodians.Contains(d.OwnerId));
                list.Add(new RetentionDue(d.DocumentId, d.App, d.Title, d.OwnerName, d.ModifiedUtc, r.Name, r.Action, due, held));
                break;
            }
        return list;
    }

    /// <summary>Removes files whose time is up: all "delete" ones (sweep), or the picked "review" ones (admin).</summary>
    public async Task<int> DisposeAsync(Guid t, IEnumerable<Guid>? picked, Guid? userId)
    {
        var due = await DueAsync(t);
        var set = picked?.ToHashSet();
        var n = 0;
        foreach (var d in due.Where(d => !d.Held && (set is null ? d.Action == "delete" : set.Contains(d.DocumentId))))
            if (await store.AdminDeleteAsync(t, d.DocumentId, userId))
            {
                n++;
                await store.AuditAsync(t, userId, "retention-delete", d.DocumentId, $"{d.Title} · rule “{d.Rule}”");
            }
        return n;
    }

    /// <summary>A person deleting a file: checked against holds and "keep" rules first.</summary>
    public async Task<string?> UserDeleteAsync(Guid t, Guid documentId, Guid userId)
    {
        var why = await DeleteBlockAsync(t, documentId);
        if (why is not null)
        {
            await store.AuditAsync(t, userId, "delete-blocked", documentId, why);
            return why;
        }
        if (!await documents.DeleteAsync(t, userId, documentId)) return "Only the person who made a file can delete it.";
        await store.AuditAsync(t, userId, "delete", documentId, "");
        return null;
    }

    // ------------------------------------------------------------------ eDiscovery
    public async Task<ComplianceCase?> SaveCaseAsync(Guid t, ComplianceCase c, Guid userId, string userName)
    {
        var book = await CasesAsync(t);
        var old = book.Cases.FirstOrDefault(x => x.Id == c.Id);
        c.Name = Clip((c.Name ?? "").Trim(), 120);
        if (c.Name.Length == 0) return null;
        c.Description = Clip(c.Description ?? "", 1000);
        if (old is null)
        {
            c.Id = Guid.NewGuid().ToString("N")[..10];
            c.CreatedUtc = DateTime.UtcNow; c.CreatedBy = userName; c.Held = new(); c.Custodians = new(); c.Exports = new(); c.Status = "open";
            book.Cases.Insert(0, c);
            await store.AuditAsync(t, userId, "case-new", null, c.Name);
        }
        else
        {
            old.Name = c.Name; old.Description = c.Description; old.Query = c.Query ?? new();
            c = old;
        }
        await Write(t, CasesKey, book, userId);
        return c;
    }

    public async Task<string?> CaseActionAsync(Guid t, string id, string action, List<Guid>? ids, Guid userId)
    {
        var book = await CasesAsync(t);
        var c = book.Cases.FirstOrDefault(x => x.Id == id);
        if (c is null) return "That case isn't there any more.";
        switch (action)
        {
            case "hold":
                var add = ids ?? (await SearchAsync(t, c.Query, c)).Select(h => h.DocumentId).ToList();
                c.Held = c.Held.Union(add).ToList(); c.HoldSinceUtc ??= DateTime.UtcNow; c.Status = "open";
                await store.AuditAsync(t, userId, "hold", null, $"{c.Name}: {add.Count} file(s) held");
                break;
            case "release":
                var take = ids ?? c.Held.ToList();
                c.Held = c.Held.Except(take).ToList();
                await store.AuditAsync(t, userId, "hold-release", null, $"{c.Name}: {take.Count} file(s) released");
                break;
            case "custodians":
                c.Custodians = (ids ?? new()).Distinct().ToList(); if (c.Custodians.Count > 0) c.HoldSinceUtc ??= DateTime.UtcNow;
                await store.AuditAsync(t, userId, "hold-people", null, $"{c.Name}: {c.Custodians.Count} people on hold");
                break;
            case "close":
                c.Status = "closed";
                await store.AuditAsync(t, userId, "case-close", null, $"{c.Name}: closed, holds lifted");
                break;
            case "reopen":
                c.Status = "open";
                await store.AuditAsync(t, userId, "case-open", null, c.Name);
                break;
            case "delete":
                if (c.Status == "open" && (c.Held.Count > 0 || c.Custodians.Count > 0)) return "Close the case (lift its hold) before deleting it.";
                book.Cases.Remove(c);
                await store.AuditAsync(t, userId, "case-delete", null, c.Name);
                break;
            default: return "Unknown action.";
        }
        await Write(t, CasesKey, book, userId);
        return null;
    }

    public async Task<List<CaseHit>> SearchAsync(Guid t, CaseQuery q, ComplianceCase? c = null)
    {
        q ??= new();
        var docs = await store.AllDocumentsAsync(t);
        var terms = Parse(q.Words);
        var held = c is null ? new HashSet<Guid>() : c.Held.ToHashSet();
        var hits = new List<CaseHit>();
        foreach (var d in docs)
        {
            if (q.People.Count > 0 && !q.People.Contains(d.OwnerId)) continue;
            if (q.Apps.Count > 0 && !q.Apps.Contains(d.App)) continue;
            if (q.From is DateTime f && d.ModifiedUtc < f.ToUniversalTime()) continue;
            if (q.To is DateTime to && d.ModifiedUtc > to.ToUniversalTime().AddDays(1)) continue;
            if (!string.IsNullOrEmpty(q.LabelKey) && d.LabelKey != q.LabelKey) continue;
            var text = terms.Count == 0 ? "" : d.Title + "\n" + await TextOfAsync(t, d);
            var (ok, count, at) = Match(text, terms);
            if (!ok) continue;
            hits.Add(new CaseHit(d.DocumentId, d.App, d.Title, d.OwnerName, d.OwnerId, d.ModifiedUtc, d.SizeBytes, d.LabelKey, count,
                terms.Count == 0 ? "" : Snip(text, at), held.Contains(d.DocumentId) || (c?.Custodians.Contains(d.OwnerId) ?? false)));
        }
        return hits.OrderByDescending(h => h.Hits).ThenByDescending(h => h.ModifiedUtc).ToList();
    }

    /// <summary>A zip of the case's files: the files as stored, their text, a manifest with SHA-256 hashes and the audit log.</summary>
    public async Task<(byte[] Zip, int Files)> ExportAsync(Guid t, string id, Guid userId, string userName)
    {
        var book = await CasesAsync(t);
        var c = book.Cases.FirstOrDefault(x => x.Id == id) ?? throw new InvalidOperationException("That case isn't there any more.");
        var docs = await store.AllDocumentsAsync(t);
        var ids = c.Held.Count > 0 || c.Custodians.Count > 0
            ? docs.Where(d => c.Held.Contains(d.DocumentId) || c.Custodians.Contains(d.OwnerId)).Select(d => d.DocumentId).ToHashSet()
            : (await SearchAsync(t, c.Query, c)).Select(h => h.DocumentId).ToHashSet();
        using var ms = new MemoryStream();
        var manifest = new StringBuilder("DocumentId,App,Title,Owner,Created (UTC),Modified (UTC),Label,Bytes,SHA-256,Path in zip\r\n");
        var n = 0;
        using (var zip = new ZipArchive(ms, ZipArchiveMode.Create, true))
        {
            foreach (var d in docs.Where(d => ids.Contains(d.DocumentId)))
            {
                var raw = await ContentOfAsync(t, d) ?? "";
                var name = $"{d.App}/{SafeName(d.Title)} [{d.DocumentId.ToString("N")[..8]}]";
                var bytes = Encoding.UTF8.GetBytes(raw);
                await AddAsync(zip, "Files/" + name + ".json", bytes);
                await AddAsync(zip, "Text/" + name + ".txt", Encoding.UTF8.GetBytes(Extract(raw)));
                manifest.Append(Csv(d.DocumentId.ToString())).Append(',').Append(d.App).Append(',').Append(Csv(d.Title)).Append(',').Append(Csv(d.OwnerName)).Append(',')
                    .Append(d.CreatedUtc.ToString("u")).Append(',').Append(d.ModifiedUtc.ToString("u")).Append(',').Append(Csv(d.LabelKey ?? "")).Append(',')
                    .Append(bytes.Length).Append(',').Append(Convert.ToHexString(SHA256.HashData(bytes))).Append(',').Append(Csv("Files/" + name + ".json")).Append("\r\n");
                n++;
            }
            await AddAsync(zip, "manifest.csv", Encoding.UTF8.GetBytes(manifest.ToString()));
            var audit = new StringBuilder("When (UTC),Who,Action,File,Detail\r\n");
            foreach (var a in (await store.AuditListAsync(t, 5000, null, null)).Where(a => a.DocumentId is Guid g && ids.Contains(g)))
                audit.Append(a.Utc.ToString("u")).Append(',').Append(Csv(a.UserName)).Append(',').Append(a.Action).Append(',').Append(Csv(a.DocTitle)).Append(',').Append(Csv(a.Detail)).Append("\r\n");
            await AddAsync(zip, "audit.csv", Encoding.UTF8.GetBytes(audit.ToString()));
            await AddAsync(zip, "case.json", JsonSerializer.SerializeToUtf8Bytes(new { c.Name, c.Description, c.Status, c.Query, held = c.Held.Count, people = c.Custodians.Count, exportedBy = userName, exportedUtc = DateTime.UtcNow, files = n }, ComplianceJson.Options));
            await AddAsync(zip, "README.txt", Encoding.UTF8.GetBytes(
                $"eDiscovery export from Vaikunth Desk\r\nCase: {c.Name}\r\nExported by {userName} on {DateTime.UtcNow:u}\r\n\r\n" +
                "Files/  each file exactly as stored on the server (JSON or HTML inside JSON).\r\nText/   the words in each file, for review tools.\r\n" +
                "manifest.csv  one row per file with its SHA-256 hash, so anyone can check a file wasn't changed.\r\naudit.csv     what was done with these files.\r\n"));
        }
        c.Exports.Insert(0, new CaseExport { Utc = DateTime.UtcNow, By = userName, Files = n });
        await Write(t, CasesKey, book, userId);
        await store.AuditAsync(t, userId, "case-export", null, $"{c.Name}: {n} file(s) exported");
        return (ms.ToArray(), n);
    }

    private static async Task AddAsync(ZipArchive zip, string path, byte[] bytes)
    {
        var e = zip.CreateEntry(path, CompressionLevel.Optimal);
        await using var s = e.Open();
        await s.WriteAsync(bytes);
    }

    private async Task<string?> ContentOfAsync(Guid t, TenantDocumentDto d)
    {
        string? raw = null;
        if (!string.IsNullOrEmpty(d.StoragePath))
            try { raw = await files.ReadAsync(d.StoragePath); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        if (raw is null && documents is Mock.MockDocumentService mock)
        {
            await mock.EnsureOnDiskAsync(t, d.DocumentId);
            try { raw = await files.ReadAsync(d.StoragePath); } catch (IOException) { }
        }
        return raw;
    }

    private async Task<string> TextOfAsync(Guid t, TenantDocumentDto d) => Extract(await ContentOfAsync(t, d) ?? "");

    /// <summary>The words in a stored file: every text value in its JSON, with HTML tags taken out; pictures and other blobs skipped.</summary>
    public static string Extract(string raw)
    {
        if (string.IsNullOrEmpty(raw)) return "";
        var sb = new StringBuilder();
        try
        {
            using var doc = JsonDocument.Parse(raw);
            Walk(doc.RootElement, sb, 0);
        }
        catch (JsonException) { sb.Append(Strip(raw)); }
        return sb.Length > 2_000_000 ? sb.ToString(0, 2_000_000) : sb.ToString();
    }

    private static void Walk(JsonElement e, StringBuilder sb, int depth)
    {
        if (depth > 64 || sb.Length > 2_000_000) return;
        switch (e.ValueKind)
        {
            case JsonValueKind.Object:
                foreach (var p in e.EnumerateObject())
                {
                    if (p.Name is "versions" or "Versions" or "src" or "img" or "dataUrl" or "pdf" or "data" or "font" or "thumb") continue;
                    Walk(p.Value, sb, depth + 1);
                }
                break;
            case JsonValueKind.Array:
                foreach (var x in e.EnumerateArray()) Walk(x, sb, depth + 1);
                break;
            case JsonValueKind.String:
                var s = e.GetString() ?? "";
                if (s.Length == 0 || s.StartsWith("data:", StringComparison.Ordinal) || (s.Length > 400 && !s.Contains(' '))) return;
                if (s.Length < 40 && Regex.IsMatch(s, "^(#[0-9a-fA-F]{3,8}|[a-z-]+|-?[0-9.]+(px|pt|cm|%)?|[0-9a-f-]{32,36})$")) return;   // colours, keywords, sizes, ids
                sb.Append(s.Contains('<') ? Strip(s) : s).Append('\n');
                break;
            case JsonValueKind.Number:
                sb.Append(e.GetRawText()).Append(' ');
                break;
        }
    }

    private static string Strip(string html) =>
        System.Net.WebUtility.HtmlDecode(Regex.Replace(Regex.Replace(html, "<(script|style)[^>]*>.*?</\\1>", " ", RegexOptions.Singleline | RegexOptions.IgnoreCase), "<[^>]+>", " "))
            .Replace(' ', ' ');

    private sealed record Term(string[] Any, bool Not);

    /// <summary>"exact phrase" word -left_out, and a OR b.</summary>
    private static List<Term> Parse(string? words)
    {
        var tokens = Regex.Matches(words ?? "", "-?\"[^\"]+\"|\\S+").Select(m => m.Value).ToList();
        var list = new List<Term>();
        for (var i = 0; i < tokens.Count; i++)
        {
            var tok = tokens[i];
            if (tok == "OR" || tok == "AND") continue;
            var not = tok.StartsWith('-') && tok.Length > 1;
            var w = (not ? tok[1..] : tok).Trim('"').ToLowerInvariant();
            if (w.Length == 0) continue;
            if (!not && list.Count > 0 && i > 0 && tokens[i - 1] == "OR" && !list[^1].Not) list[^1] = list[^1] with { Any = list[^1].Any.Append(w).ToArray() };
            else list.Add(new Term([w], not));
        }
        return list;
    }

    private static (bool Ok, int Count, int At) Match(string text, List<Term> terms)
    {
        if (terms.Count == 0) return (true, 0, 0);
        var low = text.ToLowerInvariant();
        int count = 0, first = -1;
        foreach (var t in terms)
        {
            var found = false;
            foreach (var w in t.Any)
            {
                var i = low.IndexOf(w, StringComparison.Ordinal);
                if (i < 0) continue;
                found = true;
                if (!t.Not)
                {
                    if (first < 0 || i < first) first = i;
                    for (var j = i; j >= 0 && count < 9999; j = low.IndexOf(w, j + w.Length, StringComparison.Ordinal)) count++;
                }
            }
            if (t.Not == found) return (false, 0, 0);
        }
        return (true, count, Math.Max(0, first));
    }

    private static string Snip(string text, int at)
    {
        var s = Math.Max(0, at - 70);
        var e = Math.Min(text.Length, at + 130);
        var part = Regex.Replace(text[s..e], "\\s+", " ").Trim();
        return (s > 0 ? "… " : "") + part + (e < text.Length ? " …" : "");
    }

    // ------------------------------------------------------------------ add-ins
    public static readonly List<AddinInfo> Catalog =
    [
        A("rupee-words", "Amount in words", "Writes ₹ amounts in words the Indian way (lakh, crore) or the international way. Insert into your file.", "inr", "#0E7C66", "Finance", "pages", "workbook", "slides"),
        A("gst", "GST calculator", "Adds or takes out GST at 0.25% to 28%, splits CGST/SGST or IGST and inserts a breakdown.", "calculator", "#B45309", "Finance", "pages", "workbook", "slides"),
        A("units", "Unit converter", "Length, area (incl. bigha, guntha, sq ft), weight (tola), volume, temperature, speed and data.", "exchange", "#2563EB", "Productivity", "pages", "workbook", "slides"),
        A("qr", "QR code maker", "Turns a link or text into a QR code picture and puts it in your file.", "qrcode", "#111827", "Productivity", "pages", "workbook", "slides"),
        A("readability", "Readability check", "Reading ease, grade level, long sentences, passive voice and reading time for your text.", "book", "#7C3AED", "Writing", "pages", "slides"),
        A("tidy", "Text tidy", "Change case, remove extra spaces and blank lines, sort or number lines, then insert the result.", "magic", "#DB2777", "Writing", "pages", "workbook", "slides"),
        A("dates", "Date calculator", "Days between dates, add working days (skips weekends and the holidays you list), age and notice periods.", "calendar", "#0891B2", "Productivity", "pages", "workbook", "slides"),
        A("palette", "Colour palette", "Makes matching colours from one colour: shades, tints and pairs, with contrast scores. Inserts hex codes.", "paint-brush", "#EA580C", "Design", "pages", "workbook", "slides")
    ];

    private static AddinInfo A(string key, string name, string desc, string icon, string color, string cat, params string[] apps) => new()
    {
        Key = key, Name = name, Description = desc, Icon = icon, Color = color, Category = cat, Apps = apps.ToList(), BuiltIn = true,
        Url = $"/_content/Vaikunth.UI/addins/{key}.html"
    };

    public async Task<string?> SaveAddinsAsync(Guid t, AddinPolicy p, Guid userId)
    {
        p.Custom = p.Custom.Where(a => !string.IsNullOrWhiteSpace(a.Name)).Take(30).ToList();
        foreach (var a in p.Custom)
        {
            if (!Uri.TryCreate(a.Url, UriKind.Absolute, out var u) || u.Scheme != "https") return $"“{a.Name}”: the address must start with https://";
            a.Name = Clip(a.Name.Trim(), 60); a.Description = Clip(a.Description ?? "", 300); a.BuiltIn = false;
            a.Key = "c-" + Slug(string.IsNullOrWhiteSpace(a.Key) || a.Key.StartsWith("c-") == false ? a.Name : a.Key[2..]);
            if (a.Apps.Count == 0) a.Apps = ["pages", "workbook", "slides"];
            if (!Regex.IsMatch(a.Icon ?? "", "^[a-z0-9-]{2,40}$")) a.Icon = "puzzle-piece";
            if (!Regex.IsMatch(a.Color ?? "", "^#[0-9A-Fa-f]{6}$")) a.Color = "#4F46E5";
            a.Maker = Clip(string.IsNullOrWhiteSpace(a.Maker) || a.Maker == "Vaikunth Desk" ? "Your company" : a.Maker, 60);
        }
        await Write(t, AddinsKey, p, userId);
        await store.AuditAsync(t, userId, "policy-addins", null, $"{p.Custom.Count} company add-ins, {p.Blocked.Count} turned off, {p.Deployed.Count} for everyone");
        return null;
    }

    /// <summary>The store as one person sees it: what the company allows, with installed / for-everyone flags.</summary>
    public async Task<object> StoreForAsync(Guid t, Guid userId, string? app)
    {
        var p = await AddinsAsync(t);
        var mine = await MyAddinsAsync(t, userId);
        var all = Catalog.Where(a => !p.Blocked.Contains(a.Key)).Concat(p.Custom).Where(a => app is null || a.Apps.Contains(app)).ToList();
        return new
        {
            allowInstall = p.AllowUserInstall,
            addins = all.Select(a => new { a.Key, a.Name, a.Description, a.Icon, a.Color, a.Url, a.Category, a.Maker, a.BuiltIn, a.Apps,
                deployed = p.Deployed.Contains(a.Key), installed = mine.Contains(a.Key) || p.Deployed.Contains(a.Key) })
        };
    }

    // ------------------------------------------------------------------ helpers
    private static string Clip(string s, int n) => s.Length > n ? s[..n] : s;
    private static string Slug(string s)
    {
        var k = Regex.Replace(s.ToLowerInvariant(), "[^a-z0-9]+", "-").Trim('-');
        return k.Length == 0 ? "label" : Clip(k, 36);
    }
    private static string SafeName(string s)
    {
        var n = string.Concat(s.Select(ch => Path.GetInvalidFileNameChars().Contains(ch) || ch is '/' or '\\' or ':' or '*' or '?' or '"' or '<' or '>' or '|' ? ' ' : ch)).Trim();
        return n.Length == 0 ? "Untitled" : Clip(n, 80);
    }
    private static string Csv(string s) => "\"" + (s ?? "").Replace("\"", "\"\"") + "\"";
}

/// <summary>Once an hour: removes files whose "delete" retention rule has run out (never ones on hold).</summary>
public sealed class RetentionSweepService(IServiceScopeFactory scopes, ILogger<RetentionSweepService> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try { await Task.Delay(TimeSpan.FromMinutes(2), stoppingToken); } catch (OperationCanceledException) { return; }
        using var timer = new PeriodicTimer(TimeSpan.FromHours(1));
        do
        {
            try
            {
                using var scope = scopes.CreateScope();
                var tenants = await scope.ServiceProvider.GetRequiredService<ITenantService>().ListAsync();
                var desk = scope.ServiceProvider.GetRequiredService<ComplianceDesk>();
                foreach (var t in tenants.Where(t => t.IsActive))
                {
                    var n = await desk.DisposeAsync(t.TenantId, null, null);
                    if (n > 0) log.LogInformation("Retention: {Count} file(s) of {Client} removed by their rules.", n, t.Name);
                }
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                log.LogWarning(ex, "Retention check failed. It runs again in an hour.");
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
