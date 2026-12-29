using System.Collections.Concurrent;
using System.Text.Json;
using Vaikunth.DtoLibrary;

namespace Vaikunth.ServiceLibrary.Mock;

/// <summary>
/// Sample documents without SQL Server: the list (name, owner, dates) is in memory and lost on restart,
/// but the content is written to real files in the storage folder, the same as with SQL Server.
/// </summary>
public sealed class MockDocumentService : IDocumentService
{
    /// <summary>The list of files. Content is always "" here; it lives on disk.</summary>
    private static readonly ConcurrentDictionary<Guid, DocumentDto> Store = new();
    /// <summary>Which client each file belongs to (Vaikunth_Documents.TenantId).</summary>
    private static readonly ConcurrentDictionary<Guid, Guid> TenantOf = new();
    /// <summary>Size on disk of each file (Vaikunth_Documents.SizeBytes).</summary>
    private static readonly ConcurrentDictionary<Guid, long> SizeOf = new();
    /// <summary>Content of the sample files, written to disk the first time each one is opened.</summary>
    private static readonly ConcurrentDictionary<Guid, string> SeedContent = new();
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static readonly Guid SamplePages = Guid.Parse("a1000000-0000-0000-0000-000000000001");
    public static readonly Guid SampleWorkbook = Guid.Parse("b2000000-0000-0000-0000-000000000002");
    public static readonly Guid SampleSlides = Guid.Parse("c3000000-0000-0000-0000-000000000003");
    public static readonly Guid SampleReader = Guid.Parse("d4000000-0000-0000-0000-000000000004");
    public static readonly Guid SampleDiagram = Guid.Parse("e8000000-0000-0000-0000-000000000008");
    public static readonly Guid SamplePlanner = Guid.Parse("e5000000-0000-0000-0000-000000000005");

    private readonly IDocumentFileStore _files;
    private readonly StorageOptions _storage;

    static MockDocumentService() => Seed();

    /// <summary>A deleted client's files leave the in-memory list.</summary>
    public static void ForgetTenant(Guid tenantId)
    {
        foreach (var id in TenantOf.Where(x => x.Value == tenantId).Select(x => x.Key).ToList())
        {
            Store.TryRemove(id, out _); TenantOf.TryRemove(id, out _); SizeOf.TryRemove(id, out _); SeedContent.TryRemove(id, out _);
        }
    }

    public MockDocumentService(IDocumentFileStore files, Microsoft.Extensions.Options.IOptions<StorageOptions> storage)
    {
        _files = files; _storage = storage.Value;
    }

    /// <summary>File counts and size for one client (the Clients page).</summary>
    internal static (int Pages, int Workbooks, int Decks, int Pdfs, int Projects, int Diagrams, long Bytes) CountsFor(Guid tenantId)
    {
        var mine = Store.Values.Where(d => TenantOf.TryGetValue(d.DocumentId, out var t) && t == tenantId).ToList();
        return (mine.Count(d => d.App == SuiteApp.Pages), mine.Count(d => d.App == SuiteApp.Workbook), mine.Count(d => d.App == SuiteApp.Slides),
            mine.Count(d => d.App == SuiteApp.Reader), mine.Count(d => d.App == SuiteApp.Planner), mine.Count(d => d.App == SuiteApp.Canvas),
            mine.Sum(d => SizeOf.GetValueOrDefault(d.DocumentId)));
    }

    /// <summary>Every file of a client with its size and path (compliance).</summary>
    internal static List<(DocumentDto Doc, long Size, string Path)> AllOf(Guid tenantId) =>
        Store.Values.Where(d => InTenant(d.DocumentId, tenantId))
            .Select(d => (d, SizeOf.GetValueOrDefault(d.DocumentId), $"{tenantId:N}/{d.App}/{d.DocumentId:N}.json")).ToList();

    /// <summary>Removes a file from the list whoever made it (admin or retention delete).</summary>
    internal static bool Remove(Guid tenantId, Guid documentId) => InTenant(documentId, tenantId) && Store.TryRemove(documentId, out _);

    /// <summary>Makes sure a sample file has its content on disk (eDiscovery reads files straight from the store).</summary>
    public async Task EnsureOnDiskAsync(Guid tenantId, Guid documentId) => await GetAsync(tenantId, Guid.Empty, documentId);

    private static bool InTenant(Guid documentId, Guid tenantId) => TenantOf.TryGetValue(documentId, out var t) && t == tenantId;

    public Task<List<DocumentSummaryDto>> RecentAsync(Guid tenantId, Guid userId, SuiteApp? app, int take = 20) =>
        Task.FromResult(Store.Values
            .Where(d => InTenant(d.DocumentId, tenantId) && (app is null || d.App == app))
            .OrderByDescending(d => d.ModifiedUtc).Take(take)
            .Select(d => new DocumentSummaryDto(d.DocumentId, d.App, d.Title, d.OwnerName, d.ModifiedUtc, d.IsStarred))
            .ToList());

    /// <summary>Mock mode: everyone in a client can already open its files.</summary>
    public Task<bool> ShareAsync(Guid tenantId, Guid sharerId, Guid documentId, Guid withUserId, bool canEdit) =>
        Task.FromResult(InTenant(documentId, tenantId));

    public async Task<DocumentDto?> GetAsync(Guid tenantId, Guid userId, Guid documentId)
    {
        if (!InTenant(documentId, tenantId) || !Store.TryGetValue(documentId, out var d)) return null;
        var path = _files.PathFor(tenantId, d.App, documentId);
        if (!_files.Exists(path) && SeedContent.TryGetValue(documentId, out var seed))
            _files.Commit(await _files.StageAsync(path, seed), path);   // first time a sample is opened
        return d with { Content = await _files.ReadAsync(path) ?? "" };
    }

    public async Task<OperationResult> SaveAsync(Guid tenantId, Guid userId, DocumentSave save)
    {
        var now = DateTime.UtcNow;
        var id = save.DocumentId ?? Guid.NewGuid();
        if (save.DocumentId is not null && !InTenant(id, tenantId)) return OperationResult.Fail("You can't change this file.");
        var content = save.Content ?? "";
        var size = _files.SizeOf(content);
        if (size > _storage.MaxFileBytes)
            return OperationResult.Fail($"This file is {Sizes.Bytes(size)}, more than the {_storage.MaxFileMb} MB limit. Make the pictures smaller or split the file.");

        var path = _files.PathFor(tenantId, save.App, id);
        size += Math.Max(0, save.ExtraBytes);   // a large workbook's row blocks count towards the storage quota too
        _files.Commit(await _files.StageAsync(path, content), path);
        TenantOf[id] = tenantId;
        SizeOf[id] = size;
        SeedContent.TryRemove(id, out _);
        Store.AddOrUpdate(id,
            _ => new DocumentDto(id, save.App, save.Title, "", userId, "You", now, now, false),
            (_, old) => old with { Title = save.Title, ModifiedUtc = now });
        return OperationResult.Ok(id);
    }

    public Task<bool> SetStarredAsync(Guid userId, Guid documentId, bool starred)
    {
        if (!Store.TryGetValue(documentId, out var d)) return Task.FromResult(false);
        Store[documentId] = d with { IsStarred = starred };
        return Task.FromResult(true);
    }

    /// <summary>Like SQL mode, deleting hides the file from the lists and keeps it on disk.</summary>
    public Task<bool> DeleteAsync(Guid tenantId, Guid userId, Guid documentId) =>
        Task.FromResult(InTenant(documentId, tenantId) && Store.TryRemove(documentId, out _));

    private static void Add(Guid id, SuiteApp app, string title, object content, int hoursAgo, bool starred = false)
    {
        var when = DateTime.UtcNow.AddHours(-hoursAgo);
        var body = content as string ?? JsonSerializer.Serialize(content, Json);
        Store[id] = new DocumentDto(id, app, title, "", MockUserService.DemoUserId, "Demo User", when.AddDays(-3), when, starred);
        SeedContent[id] = body;
        SizeOf[id] = System.Text.Encoding.UTF8.GetByteCount(body);
        TenantOf[id] = MockData.AcmeId;   // the samples belong to the sample client "Acme Corp"
    }

    private static void Seed()
    {
        Add(SamplePages, SuiteApp.Pages, "Project charter", new PagesContent
        {
            Html = """
                <h1>Project charter: Vaikunth Desk</h1>
                <p><em>Prepared by the product team · Draft 0.3</em></p>
                <h2>Purpose</h2>
                <p>Vaikunth Desk brings documents, workbooks and slides together in one place, so a team can
                <b>write, calculate and present</b> without leaving the browser.</p>
                <h2>Goals for this quarter</h2>
                <ul>
                  <li>Ship the three apps with the everyday editing features people expect.</li>
                  <li>Sign in once and move between apps from the launcher.</li>
                  <li>Keep every file on our own server; the database keeps only the details.</li>
                </ul>
                <blockquote>Yogah karmasu kaushalam: Excellence in every action.</blockquote>
                <h2>Milestones</h2>
                <table><tr><th>Milestone</th><th>Owner</th><th>Due</th></tr>
                <tr><td>Mock screens</td><td>Design</td><td>December</td></tr>
                <tr><td>Database and services</td><td>Platform</td><td>January</td></tr>
                <tr><td>First release</td><td>Everyone</td><td>March</td></tr></table>
                """
        }, 1, starred: true);

        var sheet = new SheetDto { Name = "Sales 2026" };
        void C(string a, string v, bool bold = false, string? fill = null, string? fmt = null, string? align = null) =>
            sheet.Cells[a] = new CellDto { Input = v, Bold = bold, Fill = fill, Format = fmt, Align = align };
        string[] head = ["Region", "Q1", "Q2", "Q3", "Q4", "Total", "Growth"];
        for (var i = 0; i < head.Length; i++) C($"{(char)('A' + i)}1", head[i], true, "#D1FAE5", align: i == 0 ? null : "center");
        (string Region, int[] Q)[] rows =
        [
            ("North", [42000, 45500, 51000, 58250]),
            ("South", [38500, 40100, 39800, 44700]),
            ("East", [27300, 31900, 36400, 40200]),
            ("West", [33100, 35600, 37800, 43900]),
            ("Central", [21800, 24300, 26900, 30100]),
        ];
        for (var r = 0; r < rows.Length; r++)
        {
            var n = r + 2;
            C($"A{n}", rows[r].Region, true);
            for (var q = 0; q < 4; q++) C($"{(char)('B' + q)}{n}", rows[r].Q[q].ToString(), fmt: "currency");
            C($"F{n}", $"=SUM(B{n}:E{n})", true, fmt: "currency");
            C($"G{n}", $"=(E{n}-B{n})/B{n}", fmt: "percent");
        }
        C("A7", "Total", true, "#ECFDF5");
        foreach (var col in "BCDEF") C($"{col}7", $"=SUM({col}2:{col}6)", true, "#ECFDF5", "currency");
        C("G7", "=(E7-B7)/B7", true, "#ECFDF5", "percent");
        C("A9", "Average per region", true);
        C("F9", "=AVERAGE(F2:F6)", fmt: "currency");
        C("A10", "Best quarter", true);
        C("F10", "=MAX(B7:E7)", fmt: "currency");
        sheet.ColW["0"] = 150;
        sheet.FreezeRows = 1;
        sheet.Charts.Add(new SheetChartDto { Id = "c1", Type = "column", Range = "A1:E6", Title = "Sales by quarter", X = 820, Y = 34, W = 460, H = 300 });
        sheet.Rules.Add(new SheetRuleDto { Range = "G2:G6", Kind = "gt", Value = "0.35", Style = "green" });
        Add(SampleWorkbook, SuiteApp.Workbook, "Sales by region 2026", new WorkbookContent { Sheets = [sheet, new SheetDto { Name = "Notes" }] }, 3, starred: true);

        Add(SampleSlides, SuiteApp.Slides, "Quarterly review", new SlidesContent
        {
            Theme = "sunrise",
            Footer = new SlideFooterDto { SlideNumber = true, Text = "Vaikunth Desk · Q4 2026" },
            Slides =
            [
                new SlideDto { Layout = "title", Notes = "Welcome everyone. Keep this short.", Transition = new SlideTransitionDto { Type = "fade" }, Boxes =
                [
                    new SlideBoxDto { X = 8, Y = 30, W = 84, H = 20, Html = "Quarterly review", FontSize = 54, Role = "title" },
                    new SlideBoxDto { X = 8, Y = 52, W = 84, H = 12, Html = "Excellence in every action · Q4 2026", FontSize = 24, Role = "subtitle",
                        Anim = new SlideAnimDto { Effect = "fade", Start = "after", Order = 1 } },
                ]},
                new SlideDto { Layout = "content", Notes = "Numbers come from the Sales by region workbook.", Transition = new SlideTransitionDto { Type = "push", Dir = "left" }, Boxes =
                [
                    new SlideBoxDto { X = 6, Y = 6, W = 88, H = 14, Html = "What went well", FontSize = 40, Role = "title" },
                    new SlideBoxDto { X = 6, Y = 24, W = 56, H = 66, FontSize = 24, Role = "body",
                        Html = "<ul><li>Sales up 26% across all regions</li><li>North passed 58,000 in Q4</li><li>East grew fastest: 47%</li><li>Two new teams on board</li></ul>" },
                    new SlideBoxDto { Kind = "shape", Shape = "round", X = 66, Y = 28, W = 28, H = 50, Fill = "#E8A84A", Html = "<b>+26%</b><br>year on year", FontSize = 30, Color = "#ffffff", Shadow = true,
                        Anim = new SlideAnimDto { Effect = "zoom", Start = "click", Order = 1 } },
                ]},
                new SlideDto { Layout = "titleOnly", Notes = "Q4 is the best quarter of the year.", Transition = new SlideTransitionDto { Type = "wipe", Dir = "up" }, Boxes =
                [
                    new SlideBoxDto { X = 6, Y = 6, W = 88, H = 14, Html = "Sales by quarter", FontSize = 40, Role = "title" },
                    new SlideBoxDto { Kind = "chart", X = 10, Y = 24, W = 80, H = 66, FontSize = 16,
                        Chart = new SlideChartDto { Type = "column", Labels = ["Q1", "Q2", "Q3", "Q4"],
                            Series = [ new SlideSeriesDto { Name = "2025", Values = [ 41, 44, 47, 52 ] }, new SlideSeriesDto { Name = "2026", Values = [ 48, 53, 57, 66 ] } ] },
                        Anim = new SlideAnimDto { Effect = "wipe", Start = "click", Order = 1 } },
                ]},
                new SlideDto { Layout = "content", Notes = "", Boxes =
                [
                    new SlideBoxDto { X = 6, Y = 6, W = 88, H = 14, Html = "Next quarter", FontSize = 40, Role = "title" },
                    new SlideBoxDto { X = 6, Y = 24, W = 88, H = 66, FontSize = 24, Role = "body",
                        Html = "<ol><li>Launch Vaikunth Desk to the first customers</li><li>Open the Central region office</li><li>Hire two more engineers</li></ol>" },
                ]},
            ]
        }, 6);

        // Shashwat Reader: a team handbook with a bookmark and two notes
        using (var pdf = typeof(MockDocumentService).Assembly.GetManifestResourceStream("Vaikunth.Samples.team-handbook.pdf"))
        {
            if (pdf is not null)
            {
                using var ms = new MemoryStream();
                pdf.CopyTo(ms);
                Add(SampleReader, SuiteApp.Reader, "Team handbook", new ReaderContent
                {
                    FileName = "Team handbook.pdf", Pdf = Convert.ToBase64String(ms.ToArray()), SizeBytes = ms.Length, Pages = 4,
                    Bookmarks = [3],
                    Notes =
                    [
                        new ReaderNoteDto { Id = "n1", Page = 1, Text = "Share this with every new joiner in their first week.", Color = "gold", By = "Priya Sharma", At = DateTime.UtcNow.AddDays(-2) },
                        new ReaderNoteDto { Id = "n2", Page = 3, Text = "Planner steps: let's follow these for the launch project.", Color = "blue", By = "Rohan Das", At = DateTime.UtcNow.AddDays(-1) }
                    ]
                }, 2, starred: true);
            }
        }

        // Dhruva Planner: the launch project, as phases with links (Gantt chart) and as issues in sprints (backlog and board)
        var d0 = DateOnly.FromDateTime(DateTime.Today).AddDays(-17);
        while (d0.DayOfWeek != DayOfWeek.Monday) d0 = d0.AddDays(-1);
        PlannerDepDto After(string id, int lag = 0) => new() { Id = id, Lag = lag };
        var spDone = new PlannerSprintDto { Id = "s1", Name = "Sprint 1", Start = d0, End = d0.AddDays(11), Goal = "Admin screens ready", State = "done", PlannedPoints = 21, DonePoints = 18 };
        var spNow = new PlannerSprintDto { Id = "s2", Name = "Sprint 2", Start = d0.AddDays(14), End = d0.AddDays(25), Goal = "Reader and planner ready to show", State = "active", PlannedPoints = 26 };
        spNow.Burn[d0.AddDays(14).ToString("yyyy-MM-dd")] = 26;
        spNow.Burn[d0.AddDays(17).ToString("yyyy-MM-dd")] = 21;
        spNow.Burn[d0.AddDays(21).ToString("yyyy-MM-dd")] = 14;
        var spNext = new PlannerSprintDto { Id = "s3", Name = "Sprint 3", Start = d0.AddDays(28), End = d0.AddDays(39), Goal = "Ready for the first clients", State = "planned" };
        Add(SamplePlanner, SuiteApp.Planner, "Vaikunth Desk launch", new PlannerContent
        {
            Description = "Take Vaikunth Desk to the first three client companies.",
            Start = d0, Key = "VKD", NextNum = 18,
            Sprints = [spDone, spNow, spNext],
            Releases =
            [
                new PlannerReleaseDto { Id = "r1", Name = "Version 1.0", Date = d0.AddDays(32), Notes = "Reader, planner and admin for the first clients", State = "planned" },
                new PlannerReleaseDto { Id = "r2", Name = "Version 1.1", Date = d0.AddDays(60), Notes = "Dark themes and help pages", State = "planned" }
            ],
            Components = ["Admin", "Reader", "Planner", "Inbox"],
            Fields = [new PlannerFieldDto { Id = "f1", Name = "Client", Type = "choice", Options = ["All clients", "Acme", "Bharat Steel", "Kaveri Foods"] }],
            Rules = [new PlannerRuleDto { Id = "u1", When = "status", WhenValue = "review", Type = "", Then = "notifyOwner", On = true }],
            Billing = new PlannerBillingDto { SellerName = "Acme Software Pvt Ltd", SellerGstin = "29ABCDE1234F1Z5", SellerAddress = "Indiranagar, Bengaluru, Karnataka", ClientName = "Bharat Steel Ltd", ClientGstin = "27AAACB1234C1Z2", ClientAddress = "Andheri East, Mumbai, Maharashtra" },
            People =
            [
                new PlannerPersonDto { Name = "Priya Sharma", Group = "Product", Rate = 1800 },
                new PlannerPersonDto { Name = "Arjun Nair", Group = "Engineering", Rate = 1500 },
                new PlannerPersonDto { Name = "Rohan Das", Group = "Engineering", Rate = 1400 },
                new PlannerPersonDto { Name = "Fatima Khan", Group = "Engineering", Rate = 1400, MaxUnits = 80 },
                new PlannerPersonDto { Name = "Meera Iyer", Group = "Customer success", Rate = 1100 },
                new PlannerPersonDto { Name = "Cloud servers", Kind = "cost", Rate = 45000 }
            ],
            Tasks =
            [
                new PlannerTaskDto { Id = "t1", Key = "VKD-1", Title = "Plan the launch", Type = "epic", Level = 0 },
                new PlannerTaskDto { Id = "t2", Key = "VKD-2", Title = "Agree launch goals", Type = "story", Level = 1, Status = "done", Priority = "high", Owner = "Priya Sharma", Start = d0, Dur = 3, Progress = 100, Points = 3, Sprint = "s1" },
                new PlannerTaskDto { Id = "t3", Key = "VKD-3", Title = "Price list for the three plans", Type = "story", Level = 1, Status = "done", Owner = "Fatima Khan", Dur = 2, Progress = 100, Points = 2, Sprint = "s1", Deps = [After("t2")], Notes = "Starter free, Business ₹149, Enterprise ₹299 per user a month." },
                new PlannerTaskDto { Id = "t4", Key = "VKD-4", Title = "Plan agreed", Level = 1, Milestone = true, Dur = 0, Status = "done", Deps = [After("t3")], Billable = true, Fee = 150000 },
                new PlannerTaskDto { Id = "t5", Key = "VKD-5", Title = "Build the suite", Type = "epic", Level = 0 },
                new PlannerTaskDto { Id = "t6", Key = "VKD-6", Title = "Finish the app icons", Type = "story", Level = 1, Status = "done", Owner = "Arjun Nair", Start = d0, Dur = 5, Progress = 100, Points = 5, Sprint = "s1" },
                new PlannerTaskDto { Id = "t7", Key = "VKD-7", Title = "Super admin screen", Type = "story", Level = 1, Status = "done", Priority = "high", Owner = "Rohan Das", Dur = 6, Progress = 100, Points = 8, Sprint = "s1", Deps = [After("t4")] },
                new PlannerTaskDto { Id = "t8", Key = "VKD-8", Title = "Shashwat Reader: notes and bookmarks", Type = "story", Level = 1, Status = "review", Owner = "Rohan Das", Dur = 6, Progress = 90, Points = 8, Sprint = "s2", Deps = [After("t7")], Release = "r1", Component = "Reader", Estimate = 40, Billable = true, Watchers = ["Priya Sharma"],
                    Worklog = [ new PlannerWorklogDto { By = "Rohan Das", D = d0.AddDays(14), Hours = 7, Note = "Notes panel", At = DateTime.UtcNow.AddDays(-3) }, new PlannerWorklogDto { By = "Rohan Das", D = d0.AddDays(15), Hours = 6.5, Note = "Bookmarks", At = DateTime.UtcNow.AddDays(-2) } ] },
                new PlannerTaskDto { Id = "t9", Key = "VKD-9", Title = "Dhruva Planner: Gantt chart and sprints", Type = "story", Level = 1, Status = "doing", Priority = "high", Owner = "Fatima Khan", Dur = 10, Progress = 45, Points = 13, Sprint = "s2", Deps = [After("t7", -2)], Labels = "planner", Release = "r1", Component = "Planner", Estimate = 80, Billable = true,
                    Worklog = [ new PlannerWorklogDto { By = "Fatima Khan", D = d0.AddDays(14), Hours = 6, Note = "Gantt bars", At = DateTime.UtcNow.AddDays(-3) }, new PlannerWorklogDto { By = "Fatima Khan", D = d0.AddDays(15), Hours = 6, Note = "Links", At = DateTime.UtcNow.AddDays(-2) } ] },
                new PlannerTaskDto { Id = "t10", Key = "VKD-10", Title = "Login fails after password reset", Type = "bug", Level = 1, Status = "todo", Priority = "high", Owner = "Arjun Nair", Dur = 1, Points = 2, Sprint = "s2", Deps = [After("t6")], Release = "r1", Component = "Admin", Links = [ new PlannerIssueLinkDto { Type = "relates", Id = "t7" } ] },
                new PlannerTaskDto { Id = "t11", Key = "VKD-11", Title = "Dark theme for the Inbox", Type = "story", Level = 1, Owner = "Arjun Nair", Dur = 3, Points = 3, Sprint = "s2", Deps = [After("t10")], Release = "r2", Component = "Inbox" },
                new PlannerTaskDto { Id = "t12", Key = "VKD-12", Title = "Get ready for clients", Type = "epic", Level = 0 },
                new PlannerTaskDto { Id = "t13", Key = "VKD-13", Title = "Test on SQL Server", Type = "task", Level = 1, Owner = "Arjun Nair", Dur = 6, Points = 5, Sprint = "s3", Deps = [After("t8"), After("t9")] },
                new PlannerTaskDto { Id = "t14", Key = "VKD-14", Title = "Set up the cloud servers", Type = "task", Level = 1, Owner = "Cloud servers", Dur = 2, Deps = [After("t13")] },
                new PlannerTaskDto { Id = "t15", Key = "VKD-15", Title = "Train the client admins", Type = "story", Level = 1, Priority = "low", Owner = "Meera Iyer", Dur = 5, Points = 3, Deps = [After("t13")] },
                new PlannerTaskDto { Id = "t16", Key = "VKD-16", Title = "Help pages for every app", Type = "story", Level = 1, Owner = "Meera Iyer", Dur = 4, Points = 5 },
                new PlannerTaskDto { Id = "t17", Key = "VKD-17", Title = "Go live", Level = 1, Milestone = true, Dur = 0, Priority = "high", Owner = "Priya Sharma", Deps = [After("t14"), After("t15")], Billable = true, Fee = 350000 }
            ]
        }, 1, starred: true);

        Add(SampleDiagram, SuiteApp.Canvas, "How we hire", MockDiagram.Hiring, 4, starred: true);
        Add(Guid.NewGuid(), SuiteApp.Pages, "Meeting notes, 24 November", new PagesContent { Html = "<h1>Meeting notes</h1><p>Agreed the launcher design and the three app colours.</p>" }, 26);
        Add(Guid.NewGuid(), SuiteApp.Workbook, "Team budget", new WorkbookContent { Sheets = [new SheetDto()] }, 50);
        Add(Guid.NewGuid(), SuiteApp.Slides, "Product launch pitch", new SlidesContent { Slides = [new SlideDto { Boxes = [new SlideBoxDto { X = 8, Y = 34, W = 84, H = 20, Html = "Product launch", FontSize = 54, Role = "title" }] }] }, 75);
    }
}
