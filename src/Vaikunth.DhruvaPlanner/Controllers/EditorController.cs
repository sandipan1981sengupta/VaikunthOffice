using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Controllers;
using Vaikunth.UI.Infrastructure;
using Vaikunth.DhruvaPlanner.Export;

namespace Vaikunth.DhruvaPlanner.Controllers;

/// <summary>Body of /planner/editor/exportxml.</summary>
public sealed class PlanXmlRequest
{
    public string Title { get; set; } = "";
    public string Content { get; set; } = "";
}

/// <summary>Dhruva Planner: open, create and save projects. Open/New/Save live in EditorControllerBase; Download makes an Excel file;
/// Project XML and MPX files come in through ImportPlan and go out through ExportXml.</summary>
[Area("planner")]
public sealed class EditorController : EditorControllerBase
{
    private const long MaxImport = 50L * 1024 * 1024;
    private readonly IUserService _users;

    public EditorController(IDocumentService documents, CurrentApp current, IUserService users) : base(documents, current) => _users = users;

    /// <summary>The people of the company, so the owner lists can offer them.</summary>
    public override async Task<IActionResult> Index(Guid? id)
    {
        List<(string Name, string Email)> people;
        try
        {
            people = (await _users.ListForTenantAsync(User.TenantId())).Where(p => p.IsActive)
                .OrderBy(p => p.DisplayName).Select(p => (p.DisplayName, p.Email)).ToList();
        }
        catch (Exception) { people = new(); }
        ViewData["People"] = people;
        return await base.Index(id);
    }

    /// <summary>A new project: one phase with three tasks linked one after the other and a milestone, so the
    /// Gantt chart, the board and the backlog all show something from the first minute.</summary>
    protected override string BlankContent()
    {
        var today = DateOnly.FromDateTime(DateTime.Today);
        while (today.DayOfWeek == DayOfWeek.Sunday) today = today.AddDays(1);
        var me = User.DisplayName();
        return JsonSerializer.Serialize(new PlannerContent
        {
            Start = today,
            Key = "PRJ",
            NextNum = 6,
            Tasks =
            [
                new PlannerTaskDto { Id = "t1", Key = "PRJ-1", Title = "Getting started", Type = "epic", Level = 0, Start = today },
                new PlannerTaskDto { Id = "t2", Key = "PRJ-2", Title = "Agree the goal and the team", Type = "story", Level = 1, Status = "doing", Priority = "high", Owner = me, Start = today, Dur = 3, Progress = 30, Points = 3 },
                new PlannerTaskDto { Id = "t3", Key = "PRJ-3", Title = "Break the work into tasks", Type = "story", Level = 1, Owner = me, Dur = 3, Points = 2, Deps = [new PlannerDepDto { Id = "t2" }] },
                new PlannerTaskDto { Id = "t4", Key = "PRJ-4", Title = "Set the baseline and share the plan", Type = "task", Level = 1, Owner = me, Dur = 1, Points = 1, Deps = [new PlannerDepDto { Id = "t3" }] },
                new PlannerTaskDto { Id = "t5", Key = "PRJ-5", Title = "Kick-off", Level = 1, Milestone = true, Dur = 0, Deps = [new PlannerDepDto { Id = "t4" }] }
            ]
        }, JsonSerializerOptions.Web);
    }

    protected override Task<ExportedFile?> ExportAsync(string content, string title, CancellationToken ct)
    {
        var plan = JsonSerializer.Deserialize<PlannerContent>(content, JsonSerializerOptions.Web) ?? new PlannerContent();
        return Task.FromResult<ExportedFile?>(new ExportedFile(PlannerXlsx.Build(plan, title),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".xlsx"));
    }

    /// <summary>Reads a Project XML or MPX file and answers the plan it holds (the page shows a preview, then applies it).
    /// .mpp files (Project 98 to 2021+) are read with MPXJ.</summary>
    [HttpPost, ValidateAntiForgeryToken, RequestSizeLimit(MaxImport + 1_000_000), RequestFormLimits(MultipartBodyLengthLimit = MaxImport + 1_000_000)]
    public IActionResult ImportPlan(IFormFile? file)
    {
        if (file is null || file.Length == 0) return Json(new { ok = false, error = "Choose a file first." });
        if (file.Length > MaxImport) return Json(new { ok = false, error = "That file is bigger than 50 MB." });
        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        try
        {
            using var s = file.OpenReadStream();
            var r = ProjectXml.Read(s, file.FileName);
            return Json(new
            {
                ok = true, name = r.Name, format = r.Format, tasks = r.Tasks, phases = r.Phases, milestones = r.Milestones, links = r.Links,
                people = r.People, holidays = r.Holidays, start = r.Plan.Start, end = r.Plan.End, plan = r.Plan
            }, JsonSerializerOptions.Web);
        }
        catch (FormatException ex)
        {
            return Json(new { ok = false, mpp = ext == ".mpp", error = ex.Message });
        }
    }

    /// <summary>The plan as a Project XML file that Microsoft Project 2010 and later (and most other planners) open.</summary>
    [HttpPost, ValidateAntiForgeryToken]
    public IActionResult ExportXml([FromBody] PlanXmlRequest body)
    {
        PlannerContent plan;
        try { plan = JsonSerializer.Deserialize<PlannerContent>(body.Content, JsonSerializerOptions.Web) ?? new PlannerContent(); }
        catch (JsonException) { return BadRequest("The plan couldn't be read."); }
        var name = string.Concat((string.IsNullOrWhiteSpace(body.Title) ? "Project" : body.Title.Trim()).Split(Path.GetInvalidFileNameChars()));
        return File(ProjectXml.Write(plan, name), "application/xml", name + ".xml");
    }
}
