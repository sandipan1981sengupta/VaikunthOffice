using System.Globalization;
using System.Text.RegularExpressions;
using Vaikunth.ServiceLibrary;

namespace Vaikunth.HrishikeshaWorkbook;

public sealed class FormField
{
    public string Id { get; set; } = "";
    public string Label { get; set; } = "";
    /// <summary>text | long | number | date | time | phone | email | choice | many | yesno | stars</summary>
    public string Type { get; set; } = "text";
    public bool Required { get; set; }
    public List<string> Options { get; set; } = new();
}
public sealed class WorkbookForm
{
    public string Id { get; set; } = "";
    public string Title { get; set; } = "";
    public string Intro { get; set; } = "";
    public string Thanks { get; set; } = "";
    /// <summary>The sheet that collects the answers.</summary>
    public string Sheet { get; set; } = "";
    public List<FormField> Fields { get; set; } = new();
    public bool Open { get; set; } = true;
    public DateOnly? Closes { get; set; }
    public string Token { get; set; } = "";
    public DateTime MadeUtc { get; set; }
    public int Count { get; set; }
    /// <summary>Minutes between this form's place and UTC, for the time written beside each answer.</summary>
    public int Offset { get; set; } = 330;
}
public sealed class FormBook { public List<WorkbookForm> Items { get; set; } = new(); }
public sealed class FormAnswer { public int N { get; set; } public DateTime At { get; set; } public List<string> V { get; set; } = new(); }
public sealed class FormAnswers { public List<FormAnswer> Items { get; set; } = new(); }

/// <summary>Forms of a workbook: people fill them in on a phone from a link or a QR code, and each answer becomes a row.
/// The answers are kept beside the workbook; the open workbook (or the scheduled report) puts them in the sheet.</summary>
public sealed class FormDesk(SuiteData data)
{
    public const int MaxAnswers = 20000;
    private static readonly string[] Types = ["text", "long", "number", "date", "time", "phone", "email", "choice", "many", "yesno", "stars"];
    private static string BookPath(Guid tenant, Guid doc) => SuiteData.ClientPath(tenant, $"forms/{doc:N}.json");
    private static string AnswersPath(Guid tenant, Guid doc, string id) => SuiteData.ClientPath(tenant, $"forms/{doc:N}-{id}.json");

    public async Task<List<WorkbookForm>> ListAsync(Guid tenant, Guid doc) => (await data.ReadAsync<FormBook>(BookPath(tenant, doc))).Items;
    public async Task<List<FormAnswer>> AnswersAsync(Guid tenant, Guid doc, string id, int after) =>
        Regex.IsMatch(id, "^[A-Za-z0-9_-]{6,40}$") ? (await data.ReadAsync<FormAnswers>(AnswersPath(tenant, doc, id))).Items.Where(a => a.N > after).ToList() : [];

    private static string Cut(string? s, int n) { s = (s ?? "").Trim(); return s.Length > n ? s[..n] : s; }

    public async Task<(string? Error, WorkbookForm? Form)> SaveAsync(Guid tenant, Guid owner, Guid doc, WorkbookForm f)
    {
        f.Title = Cut(f.Title, 120); f.Intro = Cut(f.Intro, 1000); f.Thanks = Cut(f.Thanks, 500); f.Sheet = Cut(f.Sheet, 31);
        if (f.Title.Length < 2) return ("Give the form a name.", null);
        f.Fields = f.Fields.Where(x => !string.IsNullOrWhiteSpace(x.Label)).Take(40).ToList();
        if (f.Fields.Count == 0) return ("Add at least one question.", null);
        foreach (var x in f.Fields)
        {
            x.Label = Cut(x.Label, 200); if (!Types.Contains(x.Type)) x.Type = "text";
            x.Options = x.Type is "choice" or "many" ? x.Options.Select(o => Cut(o, 120)).Where(o => o.Length > 0).Distinct().Take(60).ToList() : new();
            if (x.Type is "choice" or "many" && x.Options.Count < 2) return ($"Write at least two choices for “{x.Label}”.", null);
        }
        var known = (await ListAsync(tenant, doc)).FirstOrDefault(i => i.Id == f.Id);
        if (known is not null && known.Count > 0 && known.Fields.Count > f.Fields.Count) return ("This form already has answers, so questions can be added or renamed but not taken away. Make a new form instead.", null);
        var made = known is null ? new WorkbookForm { Id = SuiteData.NewToken(9), MadeUtc = DateTime.UtcNow } : known;
        if (known is null) made.Token = await data.MakeLinkAsync(new SuiteData.LinkTarget { Kind = "form", Tenant = tenant, Owner = owner, Doc = doc, Id = made.Id });
        var why = await data.ChangeAsync<FormBook, string?>(BookPath(tenant, doc), b =>
        {
            var it = b.Items.FirstOrDefault(i => i.Id == made.Id);
            if (it is null) { if (b.Items.Count >= 30) return "A workbook can have 30 forms."; b.Items.Add(it = made); }
            it.Title = f.Title; it.Intro = f.Intro; it.Thanks = f.Thanks; it.Fields = f.Fields; it.Closes = f.Closes; it.Open = f.Open; it.Offset = Math.Clamp(f.Offset, -840, 840);
            if (f.Sheet.Length > 0) it.Sheet = f.Sheet;
            made = it; return null;
        });
        return (why, made);
    }

    public async Task<bool> OpenCloseAsync(Guid tenant, Guid doc, string id, bool open) =>
        await data.ChangeAsync<FormBook, bool>(BookPath(tenant, doc), b => { var it = b.Items.FirstOrDefault(i => i.Id == id); if (it is null) return false; it.Open = open; return true; });

    /// <summary>Takes the form and its link away. The rows already in the sheet stay.</summary>
    public async Task<bool> DeleteAsync(Guid tenant, Guid doc, string id)
    {
        var gone = await data.ChangeAsync<FormBook, WorkbookForm?>(BookPath(tenant, doc), b => { var it = b.Items.FirstOrDefault(i => i.Id == id); if (it is not null) b.Items.Remove(it); return it; });
        if (gone is null) return false;
        data.CloseLink(gone.Token); data.Delete(AnswersPath(tenant, doc, gone.Id));
        return true;
    }

    public async Task<(SuiteData.LinkTarget Link, WorkbookForm Form)?> OpenAsync(string? token)
    {
        if (await data.OpenLinkAsync(token, "form") is not { } link) return null;
        var f = (await ListAsync(link.Tenant, link.Doc)).FirstOrDefault(i => i.Id == link.Id && i.Token == token);
        return f is null ? null : (link, f);
    }
    public static bool IsOpen(WorkbookForm f) => f.Open && (f.Closes is null || f.Closes >= DateOnly.FromDateTime(DateTime.UtcNow.AddMinutes(f.Offset)));

    /// <summary>Checks one answer and keeps it. Returns what is wrong, or null.</summary>
    public async Task<string?> AnswerAsync(SuiteData.LinkTarget link, WorkbookForm f, Dictionary<string, string> got)
    {
        if (!IsOpen(f)) return "This form is closed.";
        var row = new List<string>();
        foreach (var x in f.Fields)
        {
            var v = Cut(got.GetValueOrDefault(x.Id), x.Type == "long" ? 4000 : 500);
            if (v.Length == 0) { if (x.Required) return $"Please answer “{x.Label}”."; row.Add(""); continue; }
            var bad = x.Type switch
            {
                "number" => double.TryParse(v.Replace(",", ""), NumberStyles.Float, CultureInfo.InvariantCulture, out var d) && double.IsFinite(d) ? null : "a number",
                "date" => DateOnly.TryParseExact(v, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _) ? null : "a date",
                "time" => Regex.IsMatch(v, @"^([01]\d|2[0-3]):[0-5]\d$") ? null : "a time",
                "email" => Regex.IsMatch(v, @"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$") ? null : "an email address",
                "phone" => Regex.IsMatch(v, @"^\+?[\d\s()-]{6,20}$") ? null : "a phone number",
                "stars" => Regex.IsMatch(v, "^[1-5]$") ? null : "a number from 1 to 5",
                "yesno" => v is "Yes" or "No" ? null : "Yes or No",
                "choice" => x.Options.Contains(v) ? null : "one of the choices",
                "many" => v.Split('|').All(x.Options.Contains) ? null : "from the choices",
                _ => null
            };
            if (bad is not null) return $"“{x.Label}” should be {bad}.";
            row.Add(x.Type == "number" ? v.Replace(",", "") : x.Type == "many" ? v.Replace("|", ", ") : v);
        }
        var n = await data.ChangeAsync<FormAnswers, int>(AnswersPath(link.Tenant, link.Doc, f.Id), a =>
        {
            if (a.Items.Count >= MaxAnswers) return 0;
            var next = a.Items.Count == 0 ? 1 : a.Items[^1].N + 1;
            a.Items.Add(new FormAnswer { N = next, At = DateTime.UtcNow, V = row });
            return next;
        });
        if (n == 0) return "This form is full.";
        await data.ChangeAsync<FormBook>(BookPath(link.Tenant, link.Doc), b => { if (b.Items.FirstOrDefault(i => i.Id == f.Id) is { } it) it.Count = Math.Max(it.Count, n); });
        return null;
    }
}
