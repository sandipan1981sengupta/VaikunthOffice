using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml;
using System.Xml.Linq;
using Vaikunth.DtoLibrary;

namespace Vaikunth.DhruvaPlanner.Export;

/// <summary>What an opened file held, for the "Bring it in" preview.</summary>
public sealed record PlanImport(PlannerContent Plan, string Name, string Format, int Tasks, int Phases, int Milestones, int Links, int People, int Holidays);

/// <summary>
/// Reads and writes the published Project XML interchange format (the XML schema that Microsoft Project 2003 and later
/// open and save) and reads the older MPX text format. Our own code: no Microsoft code or library is used.
/// Agile details that Project has no field for (issue key, type, story points, sprint, status) travel in one
/// custom text field named "Dhruva agile", so a file that goes to Project and back keeps them.
/// </summary>
public static class ProjectXml
{
    /// <summary>Microsoft Project's constraint numbers: 0 as soon as possible, 1 as late as possible, 2 must start on, 3 must finish on,
    /// 4 start no earlier than, 5 start no later than, 6 finish no earlier than, 7 finish no later than.</summary>
    private static int CTypeCode(PlannerTaskDto t) => t.CType switch
    {
        "alap" => 1, "mso" => 2, "mfo" => 3, "snet" => 4, "snlt" => 5, "fnet" => 6, "fnlt" => 7,
        _ => t.Start is null ? 0 : 4
    };

    private static readonly XNamespace Ns = "http://schemas.microsoft.com/project";
    private const string AgileFieldId = "188743731";   // Text1
    private static readonly CultureInfo Inv = CultureInfo.InvariantCulture;

    // ======================= write =======================

    public static byte[] Write(PlannerContent plan, string title)
    {
        var cal = plan.Calendar ?? new PlannerCalendarDto();
        var hours = Math.Clamp(cal.Hours, 1, 12);
        var tasks = plan.Tasks;
        bool IsSummary(int i) => i + 1 < tasks.Count && tasks[i + 1].Level > tasks[i].Level;
        var uidOf = new Dictionary<string, int>();
        for (var i = 0; i < tasks.Count; i++) uidOf[tasks[i].Id] = i + 1;

        // the working day: 09:00 to 13:00, then 14:00 for the rest of the hours
        var morning = Math.Min(4, hours);
        TimeOnly dayStart = new(9, 0), dayEnd = morning < hours ? new TimeOnly(14 + hours - morning, 0) : new TimeOnly(9 + hours, 0);
        string At(DateOnly d, TimeOnly t) => d.ToDateTime(t).ToString("yyyy-MM-dd'T'HH:mm:ss", Inv);
        string Dur(double h) => $"PT{(int)Math.Floor(h)}H{(int)Math.Round((h - Math.Floor(h)) * 60)}M0S";

        var start = plan.Start ?? tasks.Where(t => t.Start != null).Select(t => t.Start!.Value).DefaultIfEmpty(DateOnly.FromDateTime(DateTime.Today)).Min();
        var end = plan.End ?? tasks.Where(t => t.Due != null).Select(t => t.Due!.Value).DefaultIfEmpty(start).Max();

        var project = new XElement(Ns + "Project",
            new XElement(Ns + "SaveVersion", 14),
            new XElement(Ns + "Name", title + ".xml"),
            new XElement(Ns + "Title", title),
            new XElement(Ns + "Subject", plan.Description ?? ""),
            new XElement(Ns + "Author", "Dhruva Planner"),
            new XElement(Ns + "CreationDate", DateTime.Now.ToString("yyyy-MM-dd'T'HH:mm:ss", Inv)),
            new XElement(Ns + "ScheduleFromStart", 1),
            new XElement(Ns + "StartDate", At(start, dayStart)),
            new XElement(Ns + "FinishDate", At(end, dayEnd)),
            new XElement(Ns + "CalendarUID", 1),
            new XElement(Ns + "DefaultStartTime", dayStart.ToString("HH:mm:ss", Inv)),
            new XElement(Ns + "DefaultFinishTime", dayEnd.ToString("HH:mm:ss", Inv)),
            new XElement(Ns + "MinutesPerDay", hours * 60),
            new XElement(Ns + "MinutesPerWeek", hours * 60 * Math.Max(1, cal.Week.Count(w => w))),
            new XElement(Ns + "DaysPerMonth", 20),
            new XElement(Ns + "DurationFormat", 7),
            new XElement(Ns + "WorkFormat", 2),
            new XElement(Ns + "CurrencySymbol", "₹"),
            new XElement(Ns + "CurrencyCode", "INR"),
            plan.StatusDate is DateOnly sd ? new XElement(Ns + "StatusDate", At(sd, dayEnd)) : null,
            new XElement(Ns + "ExtendedAttributes",
                new XElement(Ns + "ExtendedAttribute",
                    new XElement(Ns + "FieldID", AgileFieldId), new XElement(Ns + "FieldName", "Text1"), new XElement(Ns + "Alias", "Dhruva agile"))));

        // ---- calendar ----
        var weekDays = new XElement(Ns + "WeekDays");
        for (var d = 0; d < 7; d++)
        {
            var working = d < cal.Week.Count && cal.Week[d];
            var wd = new XElement(Ns + "WeekDay", new XElement(Ns + "DayType", d + 1), new XElement(Ns + "DayWorking", working ? 1 : 0));
            if (working)
            {
                var times = new XElement(Ns + "WorkingTimes",
                    new XElement(Ns + "WorkingTime", new XElement(Ns + "FromTime", "09:00:00"), new XElement(Ns + "ToTime", new TimeOnly(9 + morning, 0).ToString("HH:mm:ss", Inv))));
                if (morning < hours)
                    times.Add(new XElement(Ns + "WorkingTime", new XElement(Ns + "FromTime", "14:00:00"), new XElement(Ns + "ToTime", dayEnd.ToString("HH:mm:ss", Inv))));
                wd.Add(times);
            }
            weekDays.Add(wd);
        }
        var offDays = new SortedDictionary<DateOnly, string>();
        foreach (var h in cal.Holidays) offDays[h.D] = string.IsNullOrWhiteSpace(h.Name) ? "Holiday" : h.Name;
        if (cal.AltSat && cal.Week.Count == 7 && cal.Week[6])
        {
            // 2nd and 4th Saturdays off: Project has no rule for that, so each one is written as a day off
            for (var m = new DateOnly(start.Year, start.Month, 1); m <= end.AddMonths(3); m = m.AddMonths(1))
            {
                var firstSat = m.AddDays(((int)DayOfWeek.Saturday - (int)m.DayOfWeek + 7) % 7);
                offDays.TryAdd(firstSat.AddDays(7), "2nd Saturday");
                offDays.TryAdd(firstSat.AddDays(21), "4th Saturday");
            }
        }
        var exceptions = new XElement(Ns + "Exceptions");
        foreach (var (d, name) in offDays)
        {
            weekDays.Add(new XElement(Ns + "WeekDay", new XElement(Ns + "DayType", 0), new XElement(Ns + "DayWorking", 0),
                new XElement(Ns + "TimePeriod", new XElement(Ns + "FromDate", At(d, TimeOnly.MinValue)), new XElement(Ns + "ToDate", At(d, new TimeOnly(23, 59))))));
            exceptions.Add(new XElement(Ns + "Exception",
                new XElement(Ns + "EnteredByOccurrences", 0),
                new XElement(Ns + "TimePeriod", new XElement(Ns + "FromDate", At(d, TimeOnly.MinValue)), new XElement(Ns + "ToDate", At(d, new TimeOnly(23, 59)))),
                new XElement(Ns + "Occurrences", 1), new XElement(Ns + "Name", name), new XElement(Ns + "Type", 1), new XElement(Ns + "DayWorking", 0)));
        }
        project.Add(new XElement(Ns + "Calendars", new XElement(Ns + "Calendar",
            new XElement(Ns + "UID", 1), new XElement(Ns + "Name", "Standard"), new XElement(Ns + "IsBaseCalendar", 1), new XElement(Ns + "BaseCalendarUID", -1),
            weekDays, exceptions)));

        // ---- tasks (UID 0 is the project summary row) ----
        var xTasks = new XElement(Ns + "Tasks", new XElement(Ns + "Task",
            new XElement(Ns + "UID", 0), new XElement(Ns + "ID", 0), new XElement(Ns + "Name", title), new XElement(Ns + "Type", 1), new XElement(Ns + "IsNull", 0),
            new XElement(Ns + "OutlineNumber", 0), new XElement(Ns + "OutlineLevel", 0),
            new XElement(Ns + "Start", At(start, dayStart)), new XElement(Ns + "Finish", At(end, dayEnd)), new XElement(Ns + "Summary", 1)));
        var outline = new List<int>();
        var people = plan.People.ToDictionary(p => p.Name, StringComparer.OrdinalIgnoreCase);
        var owners = tasks.SelectMany(t => (t.Assign is { Count: > 0 } ? t.Assign.Select(x => x.Name) : new[] { t.Owner }))
            .Where(n => !string.IsNullOrWhiteSpace(n)).Select(n => n.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        foreach (var p in plan.People) if (!owners.Contains(p.Name, StringComparer.OrdinalIgnoreCase)) owners.Add(p.Name);
        var resUid = owners.Select((n, i) => (n, i)).ToDictionary(x => x.n, x => x.i + 1, StringComparer.OrdinalIgnoreCase);
        var assignments = new XElement(Ns + "Assignments");
        var aUid = 1;

        for (var i = 0; i < tasks.Count; i++)
        {
            var t = tasks[i];
            var level = Math.Max(0, t.Level) + 1;
            while (outline.Count > level) outline.RemoveAt(outline.Count - 1);
            while (outline.Count < level) outline.Add(0);
            outline[level - 1]++;
            var wbs = string.Join(".", outline);
            var summary = IsSummary(i);
            var s = t.Start ?? t.Due ?? start;
            var f = t.Due ?? s;
            var days = t.Milestone ? 0 : Math.Max(1, t.Dur);
            var x = new XElement(Ns + "Task",
                new XElement(Ns + "UID", i + 1), new XElement(Ns + "ID", i + 1),
                new XElement(Ns + "Name", t.Title), new XElement(Ns + "Type", 1), new XElement(Ns + "IsNull", 0),
                new XElement(Ns + "WBS", wbs), new XElement(Ns + "OutlineNumber", wbs), new XElement(Ns + "OutlineLevel", level),
                new XElement(Ns + "Priority", t.Priority switch { "high" => 700, "low" => 300, _ => 500 }),
                new XElement(Ns + "Start", At(s, t.Milestone ? dayEnd : dayStart)), new XElement(Ns + "Finish", At(f, dayEnd)),
                new XElement(Ns + "Duration", Dur(days * hours)), new XElement(Ns + "DurationFormat", 7),
                new XElement(Ns + "Milestone", t.Milestone ? 1 : 0), new XElement(Ns + "Summary", summary ? 1 : 0),
                new XElement(Ns + "Manual", t.Sched == "manual" && !summary ? 1 : 0),
                new XElement(Ns + "PercentComplete", t.Status == "done" ? 100 : Math.Clamp(t.Progress, 0, 100)),
                new XElement(Ns + "ConstraintType", summary ? 0 : CTypeCode(t)));
            if (!summary && (t.CType is { Length: > 0 } && t.CType != "alap" ? t.CDate : t.CType == "alap" ? null : t.Start) is DateOnly cs)
                x.Add(new XElement(Ns + "ConstraintDate", At(cs, t.CType is "fnet" or "fnlt" or "mfo" ? dayEnd : dayStart)));
            if (t.Deadline is DateOnly dl) x.Add(new XElement(Ns + "Deadline", At(dl, dayEnd)));
            if (t.Inactive) x.Add(new XElement(Ns + "Active", 0));
            if (!summary && t.AStart is DateOnly ast) x.Add(new XElement(Ns + "ActualStart", At(ast, dayStart)));
            if (!summary && t.AFinish is DateOnly afi) x.Add(new XElement(Ns + "ActualFinish", At(afi, dayEnd)));
            if (!string.IsNullOrWhiteSpace(t.Notes)) x.Add(new XElement(Ns + "Notes", t.Notes));
            foreach (var dep in t.Deps)
            {
                if (!uidOf.TryGetValue(dep.Id, out var pu)) continue;
                x.Add(new XElement(Ns + "PredecessorLink",
                    new XElement(Ns + "PredecessorUID", pu),
                    new XElement(Ns + "Type", dep.Type switch { "FF" => 0, "SF" => 2, "SS" => 3, _ => 1 }),
                    new XElement(Ns + "CrossProject", 0),
                    // tenths of a minute; % lags are stored as tenths of a percent, calendar days in 24-hour days
                    new XElement(Ns + "LinkLag", dep.LagUnit == "%" ? dep.Lag * 10 : dep.LagUnit == "ed" ? dep.Lag * 24 * 60 * 10 : dep.Lag * hours * 60 * 10),
                    new XElement(Ns + "LagFormat", dep.LagUnit == "%" ? 19 : dep.LagUnit == "ed" ? 8 : 7)));
            }
            var agile = new List<string>();
            if (!string.IsNullOrEmpty(t.Key)) agile.Add("key=" + t.Key);
            if (t.Type != "task") agile.Add("type=" + t.Type);
            if (t.Status != "todo") agile.Add("status=" + t.Status);
            if (t.Points is int pts) agile.Add("pts=" + pts);
            if (!string.IsNullOrEmpty(t.Sprint) && plan.Sprints.FirstOrDefault(sp => sp.Id == t.Sprint) is { } spr)
                agile.Add("sprint=" + spr.Name.Replace(";", ",").Replace("|", "/") + "|" + spr.Start?.ToString("yyyy-MM-dd", Inv) + "|" + spr.End?.ToString("yyyy-MM-dd", Inv) + "|" + spr.State + "|" + spr.PlannedPoints + "|" + spr.DonePoints);
            if (!string.IsNullOrWhiteSpace(t.Labels)) agile.Add("labels=" + t.Labels.Replace(";", ","));
            if (agile.Count > 0) x.Add(new XElement(Ns + "ExtendedAttribute", new XElement(Ns + "FieldID", AgileFieldId), new XElement(Ns + "Value", string.Join(";", agile))));
            if (t.BStart is DateOnly bs && t.BDue is DateOnly bf)
                x.Add(new XElement(Ns + "Baseline", new XElement(Ns + "Number", 0), new XElement(Ns + "Start", At(bs, dayStart)), new XElement(Ns + "Finish", At(bf, dayEnd)),
                    new XElement(Ns + "Duration", Dur(days * hours)), new XElement(Ns + "DurationFormat", 7)));
            xTasks.Add(x);

            var team = t.Assign is { Count: > 0 } ? t.Assign : (string.IsNullOrWhiteSpace(t.Owner) ? new List<PlannerAssignDto>() : [new PlannerAssignDto { Name = t.Owner, Units = t.Units ?? 100 }]);
            var unitSum = Math.Max(1, team.Sum(m => Math.Max(1, m.Units)));
            foreach (var m in team)
            {
                if (summary || t.Milestone || !resUid.TryGetValue(m.Name.Trim(), out var ru)) continue;
                var work = t.Work is double tw ? tw * Math.Max(1, m.Units) / unitSum : days * hours * Math.Max(1, m.Units) / 100.0;
                assignments.Add(new XElement(Ns + "Assignment",
                    new XElement(Ns + "UID", aUid++), new XElement(Ns + "TaskUID", i + 1), new XElement(Ns + "ResourceUID", ru),
                    new XElement(Ns + "PercentWorkComplete", t.Status == "done" ? 100 : Math.Clamp(t.Progress, 0, 100)),
                    new XElement(Ns + "Units", (Math.Max(1, m.Units) / 100.0).ToString(Inv)), new XElement(Ns + "Work", Dur(work)),
                    new XElement(Ns + "Start", At(s, dayStart)), new XElement(Ns + "Finish", At(f, dayEnd))));
            }
        }
        project.Add(xTasks);

        var xRes = new XElement(Ns + "Resources");
        foreach (var name in owners)
        {
            people.TryGetValue(name, out var p);
            var kind = p?.Kind ?? "work";
            var r = new XElement(Ns + "Resource",
                new XElement(Ns + "UID", resUid[name]), new XElement(Ns + "ID", resUid[name]), new XElement(Ns + "Name", name),
                new XElement(Ns + "Type", kind switch { "material" => 0, "cost" => 2, _ => 1 }), new XElement(Ns + "IsNull", 0),
                new XElement(Ns + "Initials", string.Concat(name.Split(' ', StringSplitOptions.RemoveEmptyEntries).Take(2).Select(w => w[0]))));
            if (!string.IsNullOrWhiteSpace(p?.Group)) r.Add(new XElement(Ns + "Group", p!.Group));
            if (!string.IsNullOrWhiteSpace(p?.Email)) r.Add(new XElement(Ns + "EmailAddress", p!.Email));
            if (kind == "work") r.Add(new XElement(Ns + "MaxUnits", ((p?.MaxUnits ?? 100) / 100.0).ToString("0.00", Inv)));
            if (p is not null && p.Rate > 0)
            {
                if (kind == "work") r.Add(new XElement(Ns + "StandardRate", p.Rate.ToString("0.##", Inv)), new XElement(Ns + "StandardRateFormat", 2));
                else r.Add(new XElement(Ns + "CostPerUse", p.Rate.ToString("0.##", Inv)));
            }
            r.Add(new XElement(Ns + "CalendarUID", -1));
            xRes.Add(r);
        }
        project.Add(xRes, assignments);

        var doc = new XDocument(new XDeclaration("1.0", "UTF-8", "yes"), project);
        using var ms = new MemoryStream();
        using (var w = XmlWriter.Create(ms, new XmlWriterSettings { Indent = true, Encoding = new UTF8Encoding(false) })) doc.Save(w);
        return ms.ToArray();
    }

    // ======================= read =======================

    /// <summary>Reads Project XML or MPX. Throws <see cref="FormatException"/> with a message for the person when it can't.</summary>
    public static PlanImport Read(Stream input, string fileName)
    {
        using var buffered = new MemoryStream();
        input.CopyTo(buffered);
        var bytes = buffered.ToArray();
        if (bytes.Length >= 8 && bytes[0] == 0xD0 && bytes[1] == 0xCF && bytes[2] == 0x11 && bytes[3] == 0xE0)
        {
            // Microsoft Project's own file: MPXJ (free, LGPL) turns it into Project XML, which we read as usual
            var xml = MppFile.ToProjectXml(bytes);
            return ReadXml(xml, fileName) with { Format = "Microsoft Project (.mpp)" };
        }
        var head = Encoding.UTF8.GetString(bytes, 0, Math.Min(bytes.Length, 400)).TrimStart('\uFEFF', ' ', '\r', '\n', '\t');
        if (head.StartsWith("MPX", StringComparison.Ordinal)) return ReadMpx(bytes, fileName);
        if (head.StartsWith("<", StringComparison.Ordinal)) return ReadXml(bytes, fileName);
        throw new FormatException("This doesn't look like a Project XML or MPX file.");
    }

    private static string? V(XElement e, string name) => e.Elements().FirstOrDefault(x => x.Name.LocalName == name)?.Value;
    private static IEnumerable<XElement> All(XElement e, string name) => e.Elements().Where(x => x.Name.LocalName == name);
    private static XElement? One(XElement e, string name) => e.Elements().FirstOrDefault(x => x.Name.LocalName == name);
    private static int I(string? s, int d = 0) => int.TryParse(s, NumberStyles.Integer, Inv, out var v) ? v : d;
    private static double Dbl(string? s, double d = 0) => double.TryParse(s, NumberStyles.Float, Inv, out var v) ? v : d;
    private static DateOnly? Date(string? s) => DateTime.TryParse(s, Inv, DateTimeStyles.None, out var v) ? DateOnly.FromDateTime(v) : null;

    /// <summary>"PT40H0M0S" → hours.</summary>
    private static double Hours(string? s)
    {
        if (string.IsNullOrEmpty(s)) return 0;
        var m = Regex.Match(s, @"^-?P(?:(\d+(?:\.\d+)?)Y)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$");
        if (!m.Success) return 0;
        double G(int i) => m.Groups[i].Success ? Dbl(m.Groups[i].Value) : 0;
        return G(3) * 24 + G(4) + G(5) / 60 + G(6) / 3600;
    }

    private static PlanImport ReadXml(byte[] bytes, string fileName)
    {
        XDocument doc;
        try
        {
            using var ms = new MemoryStream(bytes);
            using var reader = XmlReader.Create(ms, new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null, IgnoreComments = true });
            doc = XDocument.Load(reader);
        }
        catch (XmlException) { throw new FormatException("The XML in this file is broken, so it can't be read."); }
        var root = doc.Root;
        if (root is null || root.Name.LocalName != "Project" || One(root, "Tasks") is null)
            throw new FormatException("This XML file isn't a project. In Microsoft Project use File › Save As and pick “XML format (*.xml)”.");

        var minutesPerDay = I(V(root, "MinutesPerDay"), 480);
        var hpd = Math.Clamp(minutesPerDay / 60.0, 1, 24);
        var plan = new PlannerContent
        {
            Description = V(root, "Subject") ?? "",
            Start = Date(V(root, "StartDate")),
            StatusDate = Date(V(root, "StatusDate")),
            Calendar = new PlannerCalendarDto { Hours = (int)Math.Round(hpd), AltSat = false, Week = [false, true, true, true, true, true, false] }
        };
        var name = V(root, "Title") is { Length: > 0 } tt ? tt : Path.GetFileNameWithoutExtension(V(root, "Name") ?? fileName);

        // ---- calendar ----
        var calUid = V(root, "CalendarUID") ?? "1";
        var calendars = One(root, "Calendars") is { } cs ? All(cs, "Calendar").ToList() : new List<XElement>();
        var cal = calendars.FirstOrDefault(c => V(c, "UID") == calUid) ?? calendars.FirstOrDefault(c => V(c, "IsBaseCalendar") == "1");
        if (cal is not null)
        {
            void Off(string? from, string? to, string label)
            {
                if (Date(from) is not DateOnly a) return;
                var b = Date(to) ?? a;
                for (var d = a; d <= b && plan.Calendar.Holidays.Count < 400; d = d.AddDays(1))
                    if (plan.Calendar.Holidays.All(h => h.D != d)) plan.Calendar.Holidays.Add(new PlannerHolidayDto { D = d, Name = label });
            }
            if (One(cal, "WeekDays") is { } wds)
                foreach (var wd in All(wds, "WeekDay"))
                {
                    var type = I(V(wd, "DayType"), -1);
                    var working = V(wd, "DayWorking") == "1";
                    if (type is >= 1 and <= 7) plan.Calendar.Week[type - 1] = working;
                    else if (type == 0 && !working && One(wd, "TimePeriod") is { } tp) Off(V(tp, "FromDate"), V(tp, "ToDate"), "Holiday");
                }
            if (One(cal, "Exceptions") is { } exs)
                foreach (var ex in All(exs, "Exception"))
                    if (V(ex, "DayWorking") != "1" && One(ex, "TimePeriod") is { } tp && I(V(ex, "Type"), 1) == 1)
                        Off(V(tp, "FromDate"), V(tp, "ToDate"), V(ex, "Name") is { Length: > 0 } exName ? exName : "Holiday");
            plan.Calendar.Holidays.Sort((a, b) => a.D.CompareTo(b.D));
        }

        // ---- resources ----
        var resNames = new Dictionary<string, string>();
        if (One(root, "Resources") is { } rs)
            foreach (var r in All(rs, "Resource"))
            {
                var rn = (V(r, "Name") ?? "").Trim();
                if (rn.Length == 0 || V(r, "IsNull") == "1") continue;
                resNames[V(r, "UID") ?? ""] = rn;
                var type = I(V(r, "Type"), 1);
                var kind = type == 0 ? "material" : type == 2 ? "cost" : "work";
                var rate = kind == "work" ? (decimal)Dbl(V(r, "StandardRate")) : (decimal)Dbl(V(r, "CostPerUse"));
                plan.People.Add(new PlannerPersonDto
                {
                    Name = rn, Kind = kind, Email = V(r, "EmailAddress") ?? "", Group = V(r, "Group") ?? "", Rate = Math.Round(rate, 2),
                    MaxUnits = (int)Math.Round(Dbl(V(r, "MaxUnits"), 1) * 100)
                });
            }
        var ownerOf = new Dictionary<string, string>();
        var workOf = new Dictionary<string, double>();
        var teamOf = new Dictionary<string, List<PlannerAssignDto>>();
        if (One(root, "Assignments") is { } asg)
            foreach (var a in All(asg, "Assignment"))
            {
                var tu = V(a, "TaskUID") ?? "";
                if (!resNames.TryGetValue(V(a, "ResourceUID") ?? "", out var rn)) continue;
                var kind = plan.People.FirstOrDefault(p => p.Name == rn)?.Kind;
                if (kind == "work" && !ownerOf.ContainsKey(tu)) ownerOf[tu] = rn;
                if (kind == "work")
                {
                    var u = (int)Math.Round(Dbl(V(a, "Units") ?? "1") * 100);
                    (teamOf.TryGetValue(tu, out var tl) ? tl : teamOf[tu] = new()).Add(new PlannerAssignDto { Name = rn, Units = u <= 0 ? 100 : Math.Min(300, u) });
                }
                workOf[tu] = workOf.GetValueOrDefault(tu) + Hours(V(a, "Work"));
            }

        // ---- tasks ----
        var idOf = new Dictionary<string, string>();
        var raw = new List<(XElement X, PlannerTaskDto T)>();
        var n = 0;
        var sprintIds = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var x in All(One(root, "Tasks")!, "Task"))
        {
            var uid = V(x, "UID") ?? "";
            var lvl = I(V(x, "OutlineLevel"), 1);
            if (uid == "0" || lvl == 0 || V(x, "IsNull") == "1") continue;
            if (++n > 20000) throw new FormatException("This project has more than 20,000 tasks, which is more than Dhruva Planner opens at once.");
            var pct = Math.Clamp(I(V(x, "PercentComplete")), 0, 100);
            var milestone = V(x, "Milestone") == "1";
            var durH = Hours(V(x, "Duration"));
            var pri = I(V(x, "Priority"), 500);
            var t = new PlannerTaskDto
            {
                Id = "t" + n,
                Title = (V(x, "Name") ?? "").Trim() is { Length: > 0 } nm ? nm : "(no name)",
                Level = Math.Clamp(lvl - 1, 0, 12),
                Start = Date(V(x, "Start")),
                Due = Date(V(x, "Finish")),
                Dur = milestone ? 0 : Math.Max(1, (int)Math.Round(durH / hpd)),
                Milestone = milestone,
                Progress = pct,
                Status = pct >= 100 ? "done" : pct > 0 ? "doing" : "todo",
                Priority = pri >= 700 ? "high" : pri <= 300 ? "low" : "medium",
                Sched = V(x, "Manual") == "1" ? "manual" : "auto",
                Notes = (V(x, "Notes") ?? "").Trim(),
                Owner = ownerOf.GetValueOrDefault(uid, ""),
                Work = workOf.TryGetValue(uid, out var w) && w > 0 ? Math.Round(w, 1) : null
            };
            if (teamOf.TryGetValue(uid, out var team) && (team.Count > 1 || team[0].Units != 100)) t.Assign = team;
            foreach (var b in All(x, "Baseline"))
                if (I(V(b, "Number"), 0) == 0) { t.BStart = Date(V(b, "Start")); t.BDue = Date(V(b, "Finish")); }
            var ctc = I(V(x, "ConstraintType"), 0);
            if (ctc is >= 1 and <= 7 && !(ctc == 4 && t.Sched == "auto" && Date(V(x, "ConstraintDate")) == t.Start))
            { t.CType = ctc switch { 1 => "alap", 2 => "mso", 3 => "mfo", 4 => "snet", 5 => "snlt", 6 => "fnet", _ => "fnlt" }; t.CDate = ctc == 1 ? null : Date(V(x, "ConstraintDate")); }
            t.Deadline = Date(V(x, "Deadline"));
            t.Inactive = V(x, "Active") == "0";
            if (pct > 0) t.AStart = Date(V(x, "ActualStart"));
            if (pct >= 100) t.AFinish = Date(V(x, "ActualFinish"));
            foreach (var ea in All(x, "ExtendedAttribute"))
                if (V(ea, "FieldID") == AgileFieldId && V(ea, "Value") is { } val) ApplyAgile(t, val, plan, sprintIds);
            idOf[uid] = t.Id;
            raw.Add((x, t));
        }
        var links = 0;
        foreach (var (x, t) in raw)
            foreach (var pl in All(x, "PredecessorLink"))
            {
                if (!idOf.TryGetValue(V(pl, "PredecessorUID") ?? "", out var pid) || pid == t.Id) continue;
                var lagFmt = I(V(pl, "LagFormat"), 7);
                var lagRaw = Dbl(V(pl, "LinkLag"));
                var pctLag = lagFmt is 19 or 20;
                var edLag = lagFmt is 4 or 6 or 8 or 10 or 12;   // elapsed minutes, hours, days, weeks, months
                var lagDays = pctLag ? (int)Math.Round(lagRaw / 10.0) : edLag ? (int)Math.Round(lagRaw / 10.0 / 60.0 / 24.0) : (int)Math.Round(lagRaw / 10.0 / 60.0 / hpd);
                t.Deps.Add(new PlannerDepDto { Id = pid, Type = I(V(pl, "Type"), 1) switch { 0 => "FF", 2 => "SF", 3 => "SS", _ => "FS" }, Lag = lagDays, LagUnit = pctLag ? "%" : edLag ? "ed" : null });
                links++;
            }
        plan.Tasks = raw.Select(r => r.T).ToList();
        return Finish(plan, name, "Project XML", links);
    }

    // ---- MPX (the old text format: one record per line, the record number first) ----
    private static readonly Dictionary<int, string> MpxTaskFields = new()
    {
        [1] = "Name", [2] = "WBS", [3] = "Outline Level", [4] = "Text1", [40] = "Duration", [44] = "% Complete", [50] = "Start", [51] = "Finish",
        [56] = "Baseline Start", [57] = "Baseline Finish", [70] = "Predecessors", [81] = "Milestone", [90] = "ID", [95] = "Priority", [98] = "Unique ID", [120] = "Summary"
    };

    private static List<string> MpxSplit(string line, char sep)
    {
        var parts = new List<string>();
        var sb = new StringBuilder();
        var quoted = false;
        for (var i = 0; i < line.Length; i++)
        {
            var c = line[i];
            if (c == '"') { if (quoted && i + 1 < line.Length && line[i + 1] == '"') { sb.Append('"'); i++; } else quoted = !quoted; }
            else if (c == sep && !quoted) { parts.Add(sb.ToString()); sb.Clear(); }
            else sb.Append(c);
        }
        parts.Add(sb.ToString());
        return parts;
    }

    private static PlanImport ReadMpx(byte[] bytes, string fileName)
    {
        var text = Encoding.Latin1.GetString(bytes);
        var lines = text.Split('\n').Select(l => l.TrimEnd('\r')).ToList();
        var sep = lines[0].Length > 3 ? lines[0][3] : ',';
        int dateOrder = 1; char dateSep = '/';
        double hpd = 8;
        string[]? taskFields = null;
        string[]? textFields = null;
        var plan = new PlannerContent { Calendar = new PlannerCalendarDto { AltSat = false, Week = [false, true, true, true, true, true, false] } };
        var name = Path.GetFileNameWithoutExtension(fileName);
        var rows = new List<(PlannerTaskDto T, string Preds, string Id)>();
        var sprintIds = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        PlannerTaskDto? last = null;
        string[]? resFields = null;
        var resById = new Dictionary<string, string>();

        DateOnly? MpxDate(string s)
        {
            s = s.Trim();
            if (s.Length == 0 || s.Equals("NA", StringComparison.OrdinalIgnoreCase)) return null;
            var tok = s.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault(p => p.Contains(dateSep)) ?? s;
            var bits = tok.Split(dateSep);
            if (bits.Length != 3) return Date(s);
            int a = I(bits[0]), b = I(bits[1]), c = I(bits[2]);
            int y, m, d;
            switch (dateOrder) { case 0: m = a; d = b; y = c; break; case 2: y = a; m = b; d = c; break; default: d = a; m = b; y = c; break; }
            if (y < 100) y += 2000;
            try { return new DateOnly(y, m, d); } catch (ArgumentOutOfRangeException) { return null; }
        }
        double MpxDays(string s)
        {
            var m = Regex.Match(s.Trim(), @"^(-?[\d.]+)\s*(e?)(m|h|d|w|mo|y)?", RegexOptions.IgnoreCase);
            if (!m.Success) return 0;
            var v = Dbl(m.Groups[1].Value);
            return m.Groups[3].Value.ToLowerInvariant() switch { "m" => v / 60 / hpd, "h" => v / hpd, "w" => v * 5, "mo" => v * 20, "y" => v * 260, _ => v };
        }

        foreach (var line in lines.Skip(1))
        {
            if (line.Length == 0) continue;
            var f = MpxSplit(line, sep);
            var rec = I(f[0], -1);
            string F(int i) => i < f.Count ? f[i] : "";
            switch (rec)
            {
                case 11: if (Dbl(F(4)) > 0) hpd = Dbl(F(4)); break;
                case 12: dateOrder = I(F(1), 1); if (F(4).Length == 1) dateSep = F(4)[0]; break;
                case 20:
                    for (var d = 0; d < 7; d++) if (F(2 + d).Length > 0) plan.Calendar.Week[d] = F(2 + d) == "1";
                    break;
                case 26:   // a calendar exception: from, to, working (0 = a day off)
                    if (F(3).Trim() != "1" && MpxDate(F(1)) is DateOnly hd)
                        for (var d = hd; d <= (MpxDate(F(2)) ?? hd) && plan.Calendar.Holidays.Count < 400; d = d.AddDays(1))
                            plan.Calendar.Holidays.Add(new PlannerHolidayDto { D = d, Name = "Holiday" });
                    break;
                case 30: if (F(1).Length > 0) name = F(1).Trim(); plan.Start = MpxDate(F(5)); break;
                case 40: resFields = f.Skip(1).Select(x => x.Trim()).ToArray(); break;
                case 41: resFields ??= f.Skip(1).Select(x => I(x) switch { 1 => "Name", 3 => "Group", 40 => "ID", 41 => "Max Units", 42 => "Standard Rate", 44 => "Cost Per Use", _ => "" }).ToArray(); break;
                case 50:
                {
                    string RG(string field) { var i = resFields is null ? -1 : Array.FindIndex(resFields, x => x.Equals(field, StringComparison.OrdinalIgnoreCase)); return i >= 0 ? F(i + 1).Trim() : ""; }
                    var rn = (resFields is null ? F(1) : RG("Name")).Trim();
                    if (rn.Length == 0) break;
                    decimal Money(string v) => decimal.TryParse(Regex.Replace(v.Split('/')[0], @"[^\d.]", ""), NumberStyles.Number, Inv, out var m) ? m : 0;
                    var rate = Money(RG("Standard Rate")); var perUse = Money(RG("Cost Per Use"));
                    var person = plan.People.FirstOrDefault(p => p.Name == rn);
                    if (person is null)
                    {
                        person = new PlannerPersonDto { Name = rn, Group = RG("Group"), Kind = rate == 0 && perUse > 0 ? "cost" : "work", Rate = rate > 0 ? rate : perUse };
                        var mu = RG("Max Units");
                        if (mu.Length > 0) person.MaxUnits = (int)Math.Round(Dbl(mu.TrimEnd('%')) * (mu.EndsWith('%') ? 1 : 100));
                        plan.People.Add(person);
                    }
                    resById[RG("ID") is { Length: > 0 } rid ? rid : plan.People.Count.ToString(Inv)] = rn;
                    break;
                }
                case 75:
                    if (last is not null && resById.TryGetValue(F(1).Trim(), out var who))
                    {
                        if (string.IsNullOrEmpty(last.Owner) && plan.People.FirstOrDefault(p => p.Name == who)?.Kind != "material") last.Owner = who;
                        var wh = MpxDays(F(3)) * hpd;
                        if (wh > 0) last.Work = Math.Round((last.Work ?? 0) + wh, 1);
                    }
                    break;
                case 60: textFields = f.Skip(1).Select(s => s.Trim()).ToArray(); break;
                case 61: taskFields = f.Skip(1).Select(s => MpxTaskFields.GetValueOrDefault(I(s), "")).ToArray(); break;
                case 70:
                {
                    var names = textFields ?? taskFields;
                    if (names is null) break;
                    string G(string field) { var i = Array.FindIndex(names, x => x.Equals(field, StringComparison.OrdinalIgnoreCase)); return i >= 0 ? F(i + 1).Trim() : ""; }
                    if (G("Outline Level") == "0" || G("ID") == "0") break;   // the project's own summary row
                    var days = MpxDays(G("Duration"));
                    var pct = (int)Math.Clamp(Dbl(G("% Complete").TrimEnd('%')), 0, 100);
                    var pri = G("Priority").ToLowerInvariant();
                    var t = new PlannerTaskDto
                    {
                        Id = "t" + (rows.Count + 1),
                        Title = G("Name") is { Length: > 0 } nm ? nm : "(no name)",
                        Level = Math.Clamp(I(G("Outline Level"), 1) - 1, 0, 12),
                        Start = MpxDate(G("Start")), Due = MpxDate(G("Finish")),
                        Milestone = G("Milestone").Equals("Yes", StringComparison.OrdinalIgnoreCase) || (days == 0 && G("Duration").Length > 0),
                        BStart = MpxDate(G("Baseline Start")), BDue = MpxDate(G("Baseline Finish")),
                        Dur = Math.Max(1, (int)Math.Round(days)),
                        Progress = pct, Status = pct >= 100 ? "done" : pct > 0 ? "doing" : "todo",
                        Priority = pri.Contains("high") || pri.Contains("urgent") ? "high" : pri.Contains("low") ? "low" : "medium",
                        Owner = G("Resource Names").Split(sep == ',' ? ';' : ',')[0].Trim().Trim('"'),
                        Notes = G("Notes")
                    };
                    if (t.Milestone) t.Dur = 0;
                    ApplyAgile(t, G("Text1"), plan, sprintIds);
                    if (rows.Count >= 20000) throw new FormatException("This project has more than 20,000 tasks, which is more than Dhruva Planner opens at once.");
                    rows.Add((t, G("Predecessors"), G("ID") is { Length: > 0 } id ? id : (rows.Count + 1).ToString(Inv)));
                    last = t;
                    break;
                }
                case 71: if (last is not null) last.Notes = (last.Notes + "\n" + F(1)).Trim(); break;
            }
        }
        if (rows.Count == 0) throw new FormatException("No tasks were found in this MPX file.");
        var byId = rows.ToDictionary(r => r.Id, r => r.T.Id);
        var links = 0;
        foreach (var (t, preds, _) in rows)
            foreach (var p in preds.Split(new[] { ',', ';' }, StringSplitOptions.RemoveEmptyEntries))
            {
                var m = Regex.Match(p.Trim(), @"^(\d+)\s*(FS|SS|FF|SF)?\s*([+-]\s*[\d.]+\s*\w*)?", RegexOptions.IgnoreCase);
                if (!m.Success || !byId.TryGetValue(m.Groups[1].Value, out var pid) || pid == t.Id) continue;
                t.Deps.Add(new PlannerDepDto { Id = pid, Type = m.Groups[2].Success ? m.Groups[2].Value.ToUpperInvariant() : "FS", Lag = m.Groups[3].Success ? (int)Math.Round(MpxDays(m.Groups[3].Value.Replace(" ", ""))) : 0 });
                links++;
            }
        plan.Calendar.Hours = (int)Math.Round(Math.Clamp(hpd, 1, 24));
        plan.Tasks = rows.Select(r => r.T).ToList();
        return Finish(plan, name, "MPX", links);
    }

    /// <summary>Reads the "Dhruva agile" text (key=…;type=…;status=…;pts=…;sprint=name|start|end|state|planned|done;labels=…).</summary>
    private static void ApplyAgile(PlannerTaskDto t, string? val, PlannerContent plan, Dictionary<string, string> sprintIds)
    {
        if (string.IsNullOrWhiteSpace(val) || !val.Contains('=')) return;
        foreach (var part in val.Split(';', StringSplitOptions.RemoveEmptyEntries))
        {
            var kv = part.Split('=', 2);
            if (kv.Length < 2) continue;
            switch (kv[0].Trim())
            {
                case "key": t.Key = kv[1].Trim(); break;
                case "type" when kv[1] is "story" or "bug" or "epic" or "subtask" or "task": t.Type = kv[1]; break;
                case "status" when kv[1].Trim().Length is > 0 and < 40: t.Status = kv[1].Trim(); break;
                case "pts": t.Points = I(kv[1]); break;
                case "labels": t.Labels = kv[1]; break;
                case "sprint":
                {
                    // name|start|end|state|planned|done (older files: just the name)
                    var sp = kv[1].Split('|');
                    var spName = sp[0].Trim();
                    if (spName.Length == 0) break;
                    if (!sprintIds.TryGetValue(spName, out var sid))
                    {
                        sid = "s" + (sprintIds.Count + 1);
                        sprintIds[spName] = sid;
                        var state = sp.Length > 3 && sp[3] is "planned" or "active" or "done" ? sp[3] : "planned";
                        plan.Sprints.Add(new PlannerSprintDto
                        {
                            Id = sid, Name = spName, State = state,
                            Start = sp.Length > 1 ? Date(sp[1]) : null, End = sp.Length > 2 ? Date(sp[2]) : null,
                            PlannedPoints = sp.Length > 4 && int.TryParse(sp[4], out var pp) ? pp : null,
                            DonePoints = sp.Length > 5 && int.TryParse(sp[5], out var dp) ? dp : null
                        });
                    }
                    t.Sprint = sid;
                    break;
                }
            }
        }
    }

    private static void SettleSprints(PlannerContent plan)
    {
        plan.Sprints = plan.Sprints.OrderBy(s => s.Start ?? DateOnly.MaxValue).ToList();
        var next = plan.Start ?? DateOnly.FromDateTime(DateTime.Today);
        var seenActive = false;
        foreach (var sp in plan.Sprints)
        {
            sp.Start ??= next;
            sp.End ??= sp.Start.Value.AddDays(13);
            next = sp.End.Value.AddDays(1);
            if (sp.State == "active") { if (seenActive) sp.State = "planned"; seenActive = true; }
        }
    }

    private static PlanImport Finish(PlannerContent plan, string name, string format, int links)
    {
        SettleSprints(plan);
        var tasks = plan.Tasks;
        // a row can only be one level deeper than the row above it
        for (var i = 0; i < tasks.Count; i++) tasks[i].Level = i == 0 ? 0 : Math.Min(tasks[i].Level, tasks[i - 1].Level + 1);
        var phases = tasks.Where((t, i) => i + 1 < tasks.Count && tasks[i + 1].Level > t.Level).Count();
        plan.Start ??= tasks.Where(t => t.Start != null).Select(t => t.Start).Min();
        plan.End = tasks.Where(t => t.Due != null).Select(t => t.Due).Max();
        if (tasks.Any(t => t.BStart != null)) plan.BaselineAt = DateTime.UtcNow;
        foreach (var p in plan.People) p.MaxUnits = Math.Clamp(p.MaxUnits <= 0 ? 100 : p.MaxUnits, 10, 1000);
        return new PlanImport(plan, name, format, tasks.Count, phases, tasks.Count(t => t.Milestone), links, plan.People.Count, plan.Calendar.Holidays.Count);
    }
}
