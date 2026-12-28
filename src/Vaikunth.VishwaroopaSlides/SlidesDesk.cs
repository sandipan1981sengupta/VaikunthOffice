using System.Text.RegularExpressions;
using Microsoft.Extensions.DependencyInjection;
using Vaikunth.ServiceLibrary;

namespace Vaikunth.VishwaroopaSlides;

/// <summary>A question the audience answers on their phones. The bars on the slide are a normal chart that the show keeps up to date.</summary>
public sealed class SlidePoll
{
    public string Id { get; set; } = "";
    public string Token { get; set; } = "";
    public string Question { get; set; } = "";
    public List<string> Options { get; set; } = new();
    /// <summary>Whether one person may pick more than one answer.</summary>
    public bool Many { get; set; }
    public bool Open { get; set; } = true;
    public DateTime MadeUtc { get; set; }
}
public sealed class PollBook { public List<SlidePoll> Items { get; set; } = new(); }
/// <summary>Voter (a random number kept in the phone's browser) → the answers picked.</summary>
public sealed class PollVotes { public Dictionary<string, List<int>> By { get; set; } = new(); }

public sealed class SlideVisit
{
    public string Id { get; set; } = "";
    public DateTime AtUtc { get; set; }
    public DateTime LastUtc { get; set; }
    public string Name { get; set; } = "";
    public string Device { get; set; } = "";
    /// <summary>Slide number → seconds it was on the screen.</summary>
    public Dictionary<int, int> Seconds { get; set; } = new();
}
/// <summary>A link to a picture copy of the slides, made for one client or group, that tells which slides were opened.</summary>
public sealed class SlideLink
{
    public string Id { get; set; } = "";
    public string Token { get; set; } = "";
    public string For { get; set; } = "";
    public string Title { get; set; } = "";
    public Guid Owner { get; set; }
    public string OwnerName { get; set; } = "";
    public bool AskName { get; set; }
    public bool Tell { get; set; }
    public DateOnly? Until { get; set; }
    public bool Open { get; set; } = true;
    public int Slides { get; set; }
    public List<string> Titles { get; set; } = new();
    public DateTime MadeUtc { get; set; }
    public List<SlideVisit> Visits { get; set; } = new();
}
public sealed class SlideLinkBook { public List<SlideLink> Items { get; set; } = new(); }

/// <summary>Keeps polls and tracked links beside the client's other files. Everything is under the client's own folder.</summary>
public sealed class SlidesDesk(SuiteData data)
{
    public const int MaxSlides = 300;
    private static string PollsPath(Guid tenant, Guid doc) => SuiteData.ClientPath(tenant, $"Polls/{doc:N}.json");
    private static string VotesPath(Guid tenant, Guid doc, string id) => SuiteData.ClientPath(tenant, $"Polls/{doc:N}.{id}.json");
    private static string LinksPath(Guid tenant, Guid doc) => SuiteData.ClientPath(tenant, $"Views/{doc:N}.json");
    private static string Cut(string? s, int n) { s = Regex.Replace(s ?? "", @"\s+", " ").Trim(); return s.Length > n ? s[..n] : s; }

    // ---- polls ----
    public async Task<List<SlidePoll>> PollsAsync(Guid tenant, Guid doc) => (await data.ReadAsync<PollBook>(PollsPath(tenant, doc))).Items;

    public async Task<(string? Error, SlidePoll? Poll)> SavePollAsync(Guid tenant, Guid owner, Guid doc, SlidePoll p)
    {
        p.Question = Cut(p.Question, 300); p.Options = p.Options.Select(o => Cut(o, 100)).Where(o => o.Length > 0).Distinct().Take(10).ToList();
        if (p.Question.Length == 0) return ("Write the question.", null);
        if (p.Options.Count < 2) return ("Write at least two answers to pick from.", null);
        var made = new SlidePoll { Id = SuiteData.NewToken(9), Question = p.Question, Options = p.Options, Many = p.Many, MadeUtc = DateTime.UtcNow };
        made.Token = await data.MakeLinkAsync(new SuiteData.LinkTarget { Kind = "poll", Tenant = tenant, Owner = owner, Doc = doc, Id = made.Id });
        var full = await data.ChangeAsync<PollBook, bool>(PollsPath(tenant, doc), b => { if (b.Items.Count >= 100) return true; b.Items.Add(made); return false; });
        if (full) { data.CloseLink(made.Token); return ("A presentation can have 100 polls.", null); }
        return (null, made);
    }
    public async Task<(SuiteData.LinkTarget Link, SlidePoll Poll)?> OpenPollAsync(string? token)
    {
        if (await data.OpenLinkAsync(token, "poll") is not { } l) return null;
        var p = (await PollsAsync(l.Tenant, l.Doc)).FirstOrDefault(x => x.Id == l.Id && x.Token == token);
        return p is null ? null : (l, p);
    }
    public async Task<string?> VoteAsync(SuiteData.LinkTarget l, SlidePoll p, string voter, List<int> picks)
    {
        if (!p.Open) return "Voting is closed.";
        if (!Regex.IsMatch(voter, "^[A-Za-z0-9]{10,40}$")) return "Please open the page again.";
        picks = picks.Where(i => i >= 0 && i < p.Options.Count).Distinct().ToList();
        if (picks.Count == 0 || (!p.Many && picks.Count > 1)) return "Pick an answer.";
        return await data.ChangeAsync<PollVotes, string?>(VotesPath(l.Tenant, l.Doc, p.Id), v => { if (v.By.Count >= 20000 && !v.By.ContainsKey(voter)) return "This poll is full."; v.By[voter] = picks; return null; });
    }
    public async Task<(int People, int[] Votes)> CountAsync(Guid tenant, Guid doc, SlidePoll p)
    {
        var v = await data.ReadAsync<PollVotes>(VotesPath(tenant, doc, p.Id)); var n = new int[p.Options.Count];
        foreach (var x in v.By.Values) foreach (var i in x) if (i >= 0 && i < n.Length) n[i]++;
        return (v.By.Count, n);
    }
    public Task<bool> PollOpenAsync(Guid tenant, Guid doc, string id, bool open) => data.ChangeAsync<PollBook, bool>(PollsPath(tenant, doc), b => { var p = b.Items.FirstOrDefault(i => i.Id == id); if (p is null) return false; p.Open = open; return true; });
    public async Task<bool> ClearVotesAsync(Guid tenant, Guid doc, string id) { if ((await PollsAsync(tenant, doc)).All(p => p.Id != id)) return false; data.Delete(VotesPath(tenant, doc, id)); return true; }

    // ---- links that tell who looked ----
    public async Task<List<SlideLink>> LinksAsync(Guid tenant, Guid doc) => (await data.ReadAsync<SlideLinkBook>(LinksPath(tenant, doc))).Items;
    private string PicturePath(Guid tenant, Guid doc, string id, int n) => data.FullPath(SuiteData.ClientPath(tenant, $"Views/{doc:N}/{id}/{n}.jpg"));

    public async Task<(string? Error, SlideLink? Link)> SaveLinkAsync(Guid tenant, Guid doc, SlideLink x)
    {
        var made = new SlideLink { Id = SuiteData.NewToken(9).Replace('-', 'x').Replace('_', 'y'), For = Cut(x.For, 120), Title = Cut(x.Title, 200), Owner = x.Owner, OwnerName = x.OwnerName, AskName = x.AskName, Tell = x.Tell, Until = x.Until, MadeUtc = DateTime.UtcNow, Slides = Math.Clamp(x.Slides, 0, MaxSlides), Titles = x.Titles.Take(MaxSlides).Select(t => Cut(t, 160)).ToList() };
        if (made.For.Length == 0) return ("Write who the link is for, so you know whose visit it is.", null);
        if (made.Slides == 0) return ("There are no slides to show.", null);
        made.Token = await data.MakeLinkAsync(new SuiteData.LinkTarget { Kind = "slides", Tenant = tenant, Owner = x.Owner, Doc = doc, Id = made.Id });
        var full = await data.ChangeAsync<SlideLinkBook, bool>(LinksPath(tenant, doc), b => { if (b.Items.Count >= 200) return true; b.Items.Add(made); return false; });
        if (full) { data.CloseLink(made.Token); return ("A presentation can have 200 links.", null); }
        return (null, made);
    }
    public async Task<bool> PictureAsync(Guid tenant, Guid doc, string id, int n, Stream from)
    {
        if ((await LinksAsync(tenant, doc)).FirstOrDefault(l => l.Id == id) is not { } l || n < 1 || n > l.Slides) return false;
        using var ms = new MemoryStream(); await from.CopyToAsync(ms); var b = ms.ToArray();
        if (b.Length < 100 || b[0] != 0xFF || b[1] != 0xD8) return false;   // only JPEG pictures
        var path = PicturePath(tenant, doc, l.Id, n); Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        await File.WriteAllBytesAsync(path, b); return true;
    }
    public string? PictureFile(SuiteData.LinkTarget l, SlideLink s, int n) { if (n < 1 || n > s.Slides) return null; var p = PicturePath(l.Tenant, l.Doc, s.Id, n); return File.Exists(p) ? p : null; }
    public async Task<(SuiteData.LinkTarget Link, SlideLink Slides)?> OpenSlidesAsync(string? token)
    {
        if (await data.OpenLinkAsync(token, "slides") is not { } l) return null;
        var s = (await LinksAsync(l.Tenant, l.Doc)).FirstOrDefault(x => x.Id == l.Id && x.Token == token);
        return s is null ? null : (l, s);
    }
    public static bool IsOpen(SlideLink s) => s.Open && (s.Until is null || s.Until >= DateOnly.FromDateTime(DateTime.UtcNow.AddMinutes(330)));

    /// <summary>Adds time on one slide to a visit. True when this is the first sign of a new visit.</summary>
    public Task<bool> SeenAsync(SuiteData.LinkTarget l, string visit, int slide, int seconds, string name, string device) => data.ChangeAsync<SlideLinkBook, bool>(LinksPath(l.Tenant, l.Doc), b =>
    {
        if (b.Items.FirstOrDefault(i => i.Id == l.Id) is not { } s || slide < 1 || slide > s.Slides) return false;
        var v = s.Visits.FirstOrDefault(x => x.Id == visit); var first = v is null;
        if (v is null) { if (s.Visits.Count >= 2000) return false; s.Visits.Add(v = new SlideVisit { Id = visit, AtUtc = DateTime.UtcNow, Device = device }); }
        if (name.Length > 0) v.Name = Cut(name, 120);
        v.LastUtc = DateTime.UtcNow; v.Seconds[slide] = Math.Min(86400, v.Seconds.GetValueOrDefault(slide) + Math.Clamp(seconds, 0, 60));
        return first;
    });
    public Task<bool> LinkOpenAsync(Guid tenant, Guid doc, string id, bool open) => data.ChangeAsync<SlideLinkBook, bool>(LinksPath(tenant, doc), b => { var s = b.Items.FirstOrDefault(i => i.Id == id); if (s is null) return false; s.Open = open; return true; });
    public async Task<bool> DeleteLinkAsync(Guid tenant, Guid doc, string id)
    {
        var gone = await data.ChangeAsync<SlideLinkBook, SlideLink?>(LinksPath(tenant, doc), b => { var s = b.Items.FirstOrDefault(i => i.Id == id); if (s is not null) b.Items.Remove(s); return s; });
        if (gone is null) return false;
        data.CloseLink(gone.Token);
        var dir = Path.GetDirectoryName(PicturePath(tenant, doc, gone.Id, 1)); if (dir is not null && Directory.Exists(dir)) Directory.Delete(dir, true);
        return true;
    }
}

public static class SlidesSuite { public static IServiceCollection AddSlidesSuite(this IServiceCollection s) { s.AddScoped<SlidesDesk>(); return s; } }
