namespace Vaikunth.DtoLibrary;

/// <summary>One file in any of the three apps (a page document, a workbook or a slide deck).</summary>
public sealed record DocumentDto(
    Guid DocumentId,
    SuiteApp App,
    string Title,
    /// <summary>The body as JSON or HTML, in the shape each app expects (see the three *Content classes).</summary>
    string Content,
    Guid OwnerId,
    string OwnerName,
    DateTime CreatedUtc,
    DateTime ModifiedUtc,
    bool IsStarred);

/// <summary>A row of the "Recent" list: no content, so it stays light.</summary>
public sealed record DocumentSummaryDto(Guid DocumentId, SuiteApp App, string Title, string OwnerName, DateTime ModifiedUtc, bool IsStarred);

public sealed class DocumentSave
{
    /// <summary>Empty for a new file.</summary>
    public Guid? DocumentId { get; set; }
    public SuiteApp App { get; set; }
    public string Title { get; set; } = "Untitled";
    public string Content { get; set; } = "";
    /// <summary>Bytes kept beside the file (a large workbook's row blocks), counted towards the client's storage.
    /// Set only by the server, never read from the browser.</summary>
    [System.Text.Json.Serialization.JsonIgnore]
    public long ExtraBytes { get; set; }
}

/// <summary>Akshara Pages: the page body is stored as sanitised HTML.</summary>
public sealed class PagesContent
{
    public string Html { get; set; } = "";
    public string PageSize { get; set; } = "A4";
    /// <summary>portrait or landscape.</summary>
    public string Orientation { get; set; } = "portrait";
    /// <summary>normal, narrow, moderate, wide or none.</summary>
    public string Margins { get; set; } = "normal";
    public int Columns { get; set; } = 1;
    public string Header { get; set; } = "";
    public string Footer { get; set; } = "";
    public bool ShowHeader { get; set; } = true;
    /// <summary>none, top-left/center/right, bottom-left/center/right, side-left/right, or bottom-ofn (Page X of Y).</summary>
    public string PageNumbers { get; set; } = "none";
    /// <summary>plain (null), circle, tab, bar, bracket, word ("Page 3") or ofn ("Page 3 of 9").</summary>
    public string? PnStyle { get; set; }
    /// <summary>Number format: 1 (null), -1-, a, A, i or I.</summary>
    public string? PnFmt { get; set; }
    /// <summary>The number of the first page (null = 1).</summary>
    public int? PnStart { get; set; }
    public string Watermark { get; set; } = "";
}

/// <summary>Hrishikesha Workbook: sheets of sparse cells. A cell holds what was typed (a value or a =formula).</summary>
public sealed class WorkbookContent
{
    public List<SheetDto> Sheets { get; set; } = new();
    /// <summary>Defined names, e.g. "Rate" → "Sheet1!$B$2" (Formulas › Name manager).</summary>
    public Dictionary<string, string> Names { get; set; } = new();
    /// <summary>Earlier versions kept with the file (File › Versions), newest first.</summary>
    public List<WorkbookVersionDto> Versions { get; set; } = new();
    /// <summary>Settings of the whole file (theme, properties, protection of the sheet list...).</summary>
    public System.Text.Json.JsonElement? Meta { get; set; }
}

public sealed class WorkbookVersionDto
{
    public DateTime At { get; set; }
    public string? By { get; set; }
    /// <summary>The sheets as they were, as JSON.</summary>
    public string Sheets { get; set; } = "[]";
}

public sealed class SheetDto
{
    public string Name { get; set; } = "Sheet1";
    public int Rows { get; set; } = 100;
    public int Cols { get; set; } = 26;
    /// <summary>Key is the address, e.g. "B3".</summary>
    public Dictionary<string, CellDto> Cells { get; set; } = new();
    /// <summary>Column widths in pixels, by column index (0 = A).</summary>
    public Dictionary<string, double> ColW { get; set; } = new();
    /// <summary>Row heights in pixels, by row number (1-based).</summary>
    public Dictionary<string, double> RowH { get; set; } = new();
    public List<int> HiddenRows { get; set; } = new();
    public List<int> HiddenCols { get; set; } = new();
    /// <summary>Merged ranges, e.g. "A1:D1".</summary>
    public List<string> Merges { get; set; } = new();
    public int FreezeRows { get; set; }
    public int FreezeCols { get; set; }
    public string? TabColor { get; set; }
    public bool Gridlines { get; set; } = true;
    public bool Headings { get; set; } = true;
    public bool Protected { get; set; }
    /// <summary>With Protected: the password's hash and what people may still do.</summary>
    public System.Text.Json.JsonElement? Lock { get; set; }
    /// <summary>Columns whose empty cells are unlocked, as [first, last] pairs (0 = A).</summary>
    public List<int[]>? OpenCols { get; set; }
    public bool HiddenSheet { get; set; }
    public Dictionary<string, SheetCommentDto> Comments { get; set; } = new();
    public List<SheetTableDto> Tables { get; set; } = new();
    public List<SheetChartDto> Charts { get; set; } = new();
    public List<SheetImageDto> Images { get; set; } = new();
    /// <summary>Conditional formatting rules.</summary>
    public List<SheetRuleDto> Rules { get; set; } = new();
    public List<SheetValidationDto> Validations { get; set; } = new();
    /// <summary>The range with filter buttons on its first row, e.g. "A1:D20".</summary>
    public string? Filter { get; set; }
    /// <summary>Values hidden by the filter, by column index (0 = A).</summary>
    public Dictionary<string, List<string>> FilterOut { get; set; } = new();
    public SheetPageDto Page { get; set; } = new();
    /// <summary>Pen drawing over the sheet (Draw tab), a PNG data URL.</summary>
    public string? Ink { get; set; }
    /// <summary>Only in an export request: what the browser worked out for the Excel copy (never saved).</summary>
    public SheetXportDto? Xport { get; set; }
}

public sealed class CellDto
{
    public string Input { get; set; } = "";
    public bool Bold { get; set; }
    public bool Italic { get; set; }
    public bool Underline { get; set; }
    public bool Strike { get; set; }
    public string? Font { get; set; }
    /// <summary>Font size in points.</summary>
    public double? Size { get; set; }
    public string? Fill { get; set; }
    public string? Color { get; set; }
    /// <summary>left | center | right</summary>
    public string? Align { get; set; }
    /// <summary>top | middle | bottom</summary>
    public string? VAlign { get; set; }
    public bool Wrap { get; set; }
    public int Indent { get; set; }
    /// <summary>Text orientation: degrees counterclockwise (1 to 90), clockwise (-1 to -90), or 255 for stacked letters.</summary>
    public int Rot { get; set; }
    /// <summary>general | number | currency | accounting | date | longdate | time | percent | fraction | scientific | text | comma</summary>
    public string? Format { get; set; }
    /// <summary>Decimal places for number formats; null means the format's own.</summary>
    public int? Decimals { get; set; }
    /// <summary>The Excel number format code when Format is "custom" (e.g. "0.0%" or "dd-mmm-yyyy").</summary>
    public string? Code { get; set; }
    /// <summary>Borders: any of t, r, b, l (thin) or T, R, B, L (thick), e.g. "tblr".</summary>
    public string? Border { get; set; }
    public string? Link { get; set; }
    /// <summary>Can be changed while the sheet is protected.</summary>
    public bool? Unlocked { get; set; }
}

public sealed class SheetCommentDto
{
    public string Text { get; set; } = "";
    public string? By { get; set; }
    public DateTime? At { get; set; }
    public bool Resolved { get; set; }
}

public sealed class SheetTableDto
{
    public string Name { get; set; } = "Table1";
    public string Range { get; set; } = "A1:A1";
    /// <summary>green | blue | gold | grey | rose | plain</summary>
    public string Style { get; set; } = "green";
    public bool Banded { get; set; } = true;
    public bool TotalRow { get; set; }
}

public sealed class SheetChartDto
{
    public string Id { get; set; } = "";
    /// <summary>column | bar | line | area | pie | doughnut</summary>
    public string Type { get; set; } = "column";
    public string Range { get; set; } = "A1:B2";
    public string Title { get; set; } = "";
    public double X { get; set; } = 40;
    public double Y { get; set; } = 40;
    public double W { get; set; } = 440;
    public double H { get; set; } = 280;
    public bool Legend { get; set; } = true;
}

public sealed class SheetImageDto
{
    public string Id { get; set; } = "";
    public string Src { get; set; } = "";
    public double X { get; set; }
    public double Y { get; set; }
    public double W { get; set; } = 240;
    public double H { get; set; } = 160;
}

public sealed class SheetRuleDto
{
    public string Range { get; set; } = "A1";
    /// <summary>gt | lt | between | eq | text | dup | top | bottom | above | below | bars | scale | blank</summary>
    public string Kind { get; set; } = "gt";
    public string? Value { get; set; }
    public string? Value2 { get; set; }
    /// <summary>red | green | gold | blue (the highlight), or the bar / scale colour.</summary>
    public string Style { get; set; } = "red";
}

public sealed class SheetValidationDto
{
    public string Range { get; set; } = "A1";
    /// <summary>list | whole | decimal | date | length</summary>
    public string Kind { get; set; } = "list";
    /// <summary>For list: the choices separated by commas. Otherwise the lowest allowed.</summary>
    public string? Value { get; set; }
    public string? Value2 { get; set; }
    public string? Message { get; set; }
}

public sealed class SheetPageDto
{
    /// <summary>portrait | landscape</summary>
    public string Orientation { get; set; } = "portrait";
    /// <summary>A4 | A3 | A5 | Letter | Legal</summary>
    public string Size { get; set; } = "A4";
    /// <summary>normal | narrow | wide</summary>
    public string Margins { get; set; } = "normal";
    public string? PrintArea { get; set; }
    public bool PrintGridlines { get; set; }
    public bool PrintHeadings { get; set; }
    /// <summary>Repeat the first row on every printed page.</summary>
    public bool RepeatHeader { get; set; }
    /// <summary>none | width | page</summary>
    public string Fit { get; set; } = "none";
}

/// <summary>Vishwaroopa Slides: a deck of slides, each with positioned boxes.
/// The editor keeps the whole deck as JSON, so new fields travel with the file.</summary>
public sealed class SlidesContent
{
    public string Theme { get; set; } = "white";
    /// <summary>0..3: the theme's colour variant.</summary>
    public int Variant { get; set; }
    /// <summary>"16:9" or "4:3".</summary>
    public string Size { get; set; } = "16:9";
    public SlideFooterDto Footer { get; set; } = new();
    /// <summary>Slide show: start again after the last slide until Esc.</summary>
    public bool Loop { get; set; }
    public List<SlideDto> Slides { get; set; } = new();
    /// <summary>Earlier versions (JSON of Slides), newest first.</summary>
    public List<SlidesVersionDto> Versions { get; set; } = new();
}

public sealed class SlideFooterDto
{
    public bool SlideNumber { get; set; }
    public bool Date { get; set; }
    public string? Text { get; set; }
    public bool NotOnTitle { get; set; } = true;
}

public sealed class SlidesVersionDto
{
    public DateTime At { get; set; }
    public string By { get; set; } = "";
    public string Slides { get; set; } = "[]";
}

public sealed class SlideDto
{
    public string? Id { get; set; }
    /// <summary>title | content | section | two | compare | titleOnly | blank | picture</summary>
    public string Layout { get; set; } = "title";
    /// <summary>A CSS background (colour, gradient or url(...)) that replaces the theme's.</summary>
    public string? Background { get; set; }
    public string Notes { get; set; } = "";
    /// <summary>Skipped in the slide show.</summary>
    public bool Hidden { get; set; }
    public SlideTransitionDto? Transition { get; set; }
    /// <summary>Seconds before the show moves on by itself; null = on click.</summary>
    public double? AdvanceAfter { get; set; }
    public List<SlideCommentDto> Comments { get; set; } = new();
    /// <summary>Pen strokes: [{c: colour, w: width, m: "pen"|"marker", p: [x,y,...] in % of the slide}]</summary>
    public List<SlideInkDto> Ink { get; set; } = new();
    public List<SlideBoxDto> Boxes { get; set; } = new();
}

public sealed class SlideTransitionDto
{
    /// <summary>none | fade | push | wipe | split | reveal | cover | zoom | flip</summary>
    public string Type { get; set; } = "none";
    /// <summary>left | right | up | down</summary>
    public string Dir { get; set; } = "left";
    /// <summary>Seconds.</summary>
    public double Dur { get; set; } = 0.7;
}

public sealed class SlideCommentDto
{
    public string Text { get; set; } = "";
    public string By { get; set; } = "";
    public DateTime At { get; set; }
    public bool Resolved { get; set; }
}

public sealed class SlideInkDto
{
    public string C { get; set; } = "#1F2238";
    public double W { get; set; } = 4;
    public string M { get; set; } = "pen";
    public List<double> P { get; set; } = new();
}

public sealed class SlideBoxDto
{
    public string? Id { get; set; }
    /// <summary>text | shape | image | table | chart | icon | video</summary>
    public string Kind { get; set; } = "text";
    /// <summary>For shapes: rect, round, ellipse, triangle, diamond, arrowR, star5, heart, callout, line ...</summary>
    public string? Shape { get; set; }
    /// <summary>Position and size in percent of the slide, so it scales to any screen.</summary>
    public double X { get; set; }
    public double Y { get; set; }
    public double W { get; set; }
    public double H { get; set; }
    /// <summary>Rotation in degrees.</summary>
    public double Rot { get; set; }
    public string Html { get; set; } = "";
    public double FontSize { get; set; } = 24;
    public string? Font { get; set; }
    public string? Color { get; set; }
    public string? Fill { get; set; }
    /// <summary>Outline colour and width (px).</summary>
    public string? Line { get; set; }
    public double LineW { get; set; }
    public bool Shadow { get; set; }
    /// <summary>0..1</summary>
    public double Opacity { get; set; } = 1;
    /// <summary>left | center | right | justify</summary>
    public string? Align { get; set; }
    /// <summary>top | middle | bottom</summary>
    public string? VAlign { get; set; }
    public double LineSpacing { get; set; }
    /// <summary>title | subtitle | body | body2 | caption | picture: a layout placeholder.</summary>
    public string? Role { get; set; }
    /// <summary>Image data (data: URL), icon name, or video address.</summary>
    public string? Src { get; set; }
    public string? Alt { get; set; }
    public string? Link { get; set; }
    /// <summary>WordArt look: fire | gold | outline | shadow | glow</summary>
    public string? Art { get; set; }
    public SlideAnimDto? Anim { get; set; }
    public SlideChartDto? Chart { get; set; }
    /// <summary>Table style: green | blue | gold | rose | grey | plain</summary>
    public string? TableStyle { get; set; }
}

public sealed class SlideAnimDto
{
    /// <summary>appear | fade | fly | float | zoom | wipe | grow | spin | pulse | fadeOut | flyOut | zoomOut</summary>
    public string Effect { get; set; } = "fade";
    /// <summary>click | with | after</summary>
    public string Start { get; set; } = "click";
    public string Dir { get; set; } = "up";
    public double Dur { get; set; } = 0.5;
    public double Delay { get; set; }
    public int Order { get; set; }
}

public sealed class SlideChartDto
{
    /// <summary>column | bar | line | pie | doughnut | area</summary>
    public string Type { get; set; } = "column";
    public string? Title { get; set; }
    public List<string> Labels { get; set; } = new();
    public List<SlideSeriesDto> Series { get; set; } = new();
    public bool Legend { get; set; } = true;
}

public sealed class SlideSeriesDto
{
    public string Name { get; set; } = "";
    public List<double> Values { get; set; } = new();
}

/// <summary>Shashwat Reader: one PDF (kept as base64 inside the file on the server) with the reader's notes and bookmarks.</summary>
public sealed class ReaderContent
{
    /// <summary>The original file name, e.g. "Annual report.pdf".</summary>
    public string? FileName { get; set; }
    /// <summary>The PDF itself, base64. Null until a PDF is opened into this file.</summary>
    public string? Pdf { get; set; }
    /// <summary>Large-file mode: the PDF is kept as its own file on the server ({client}/Reader/{file id}.{File}.pdf) and the
    /// browser reads it page by page. Holds that file's version; Pdf is then empty.</summary>
    public string? File { get; set; }
    public long SizeBytes { get; set; }
    public int Pages { get; set; }
    /// <summary>Where the reader left off.</summary>
    public int LastPage { get; set; } = 1;
    public int Zoom { get; set; } = 100;
    public List<int> Bookmarks { get; set; } = new();
    public List<ReaderNoteDto> Notes { get; set; } = new();
}

public sealed class ReaderNoteDto
{
    public string Id { get; set; } = "";
    public int Page { get; set; } = 1;
    public string Text { get; set; } = "";
    /// <summary>gold | green | blue | pink</summary>
    public string Color { get; set; } = "gold";
    public string? By { get; set; }
    public DateTime? At { get; set; }
}

/// <summary>Dhruva Planner: one project with its tasks (board, list and timeline are views of the same tasks).</summary>
public sealed class PlannerContent
{
    public string Description { get; set; } = "";
    public DateOnly? Start { get; set; }
    public DateOnly? End { get; set; }
    /// <summary>"As of" date for progress and reports (null = today).</summary>
    public DateOnly? StatusDate { get; set; }
    /// <summary>Short code for issue keys, e.g. "VK" gives VK-1, VK-2...</summary>
    public string Key { get; set; } = "PRJ";
    public int NextNum { get; set; } = 1;
    /// <summary>When the baseline (the original plan) was last set.</summary>
    public DateTime? BaselineAt { get; set; }
    /// <summary>The board's columns, in order. Each task's Status is one of their keys.</summary>
    public List<PlannerColumnDto> Columns { get; set; } = PlannerColumnDto.Defaults();
    public List<PlannerTaskDto> Tasks { get; set; } = new();
    public List<PlannerSprintDto> Sprints { get; set; } = new();
    public List<PlannerPersonDto> People { get; set; } = new();
    public PlannerCalendarDto Calendar { get; set; } = new();
    /// <summary>Releases (versions) that issues are planned into.</summary>
    public List<PlannerReleaseDto> Releases { get; set; } = new();
    /// <summary>Parts of the product an issue belongs to, e.g. "Billing", "Mobile app".</summary>
    public List<string> Components { get; set; } = new();
    /// <summary>The project's own extra fields, shown in the task window.</summary>
    public List<PlannerFieldDto> Fields { get; set; } = new();
    /// <summary>Automation: when something happens, do something.</summary>
    public List<PlannerRuleDto> Rules { get; set; } = new();
    /// <summary>Saved plain-English searches everyone in the project can use.</summary>
    public List<PlannerFilterDto> Filters { get; set; } = new();
    /// <summary>The client's read-only page.</summary>
    public PlannerPortalDto Portal { get; set; } = new();
    /// <summary>Who to bill and how, for the GST invoice.</summary>
    public PlannerBillingDto Billing { get; set; } = new();
    /// <summary>Send Inbox messages for assignments, mentions and changes to watched issues.</summary>
    public bool Alerts { get; set; } = true;
    /// <summary>The last update from someone's phone that is already in this plan.</summary>
    public int PhoneSeq { get; set; }
}

public sealed class PlannerReleaseDto
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public DateOnly? Date { get; set; }
    public string Notes { get; set; } = "";
    /// <summary>planned | released</summary>
    public string State { get; set; } = "planned";
}

public sealed class PlannerFieldDto
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    /// <summary>text | number | choice</summary>
    public string Type { get; set; } = "text";
    public List<string> Options { get; set; } = new();
}

public sealed class PlannerRuleDto
{
    public string Id { get; set; } = "";
    /// <summary>created | status | assigned | overdue</summary>
    public string When { get; set; } = "status";
    /// <summary>For "status": the column moved into; empty = any.</summary>
    public string WhenValue { get; set; } = "";
    /// <summary>Only for this issue type; empty = any.</summary>
    public string Type { get; set; } = "";
    /// <summary>notifyOwner | notifyWatchers | assign | setStatus | addLabel | setPriority | toSprint</summary>
    public string Then { get; set; } = "notifyOwner";
    public string ThenValue { get; set; } = "";
    public bool On { get; set; } = true;
}

public sealed class PlannerFilterDto
{
    public string Name { get; set; } = "";
    public string Query { get; set; } = "";
    public string By { get; set; } = "";
}

public sealed class PlannerPortalDto
{
    public bool On { get; set; }
    /// <summary>The secret part of the client's link.</summary>
    public string Token { get; set; } = "";
    public string ClientName { get; set; } = "";
    public bool ShowTasks { get; set; } = true;
    public bool ShowCost { get; set; }
    public string Message { get; set; } = "";
}

public sealed class PlannerBillingDto
{
    public string SellerName { get; set; } = "";
    public string SellerGstin { get; set; } = "";
    public string SellerAddress { get; set; } = "";
    public string ClientName { get; set; } = "";
    public string ClientGstin { get; set; } = "";
    public string ClientAddress { get; set; } = "";
    /// <summary>Two-digit GST state code of the place of supply; same as the seller's = CGST+SGST, else IGST.</summary>
    public string PlaceOfSupply { get; set; } = "";
    public decimal GstRate { get; set; } = 18;
    /// <summary>SAC code for the service (998314 = IT design and development).</summary>
    public string Sac { get; set; } = "998314";
    public int NextInvoice { get; set; } = 1;
}

public sealed class PlannerColumnDto
{
    public string Key { get; set; } = "";
    public string Name { get; set; } = "";
    /// <summary>Most cards allowed in the column at once (work-in-progress limit); null = no limit.</summary>
    public int? Wip { get; set; }
    /// <summary>Columns a card may move to from here; null = any.</summary>
    public List<string>? Next { get; set; }
    public static List<PlannerColumnDto> Defaults() =>
    [
        new() { Key = "todo", Name = "To do" }, new() { Key = "doing", Name = "In progress" },
        new() { Key = "review", Name = "Review" }, new() { Key = "done", Name = "Done" }
    ];
}

public sealed class PlannerTaskDto
{
    public string Id { get; set; } = "";
    /// <summary>Issue key, e.g. VK-12.</summary>
    public string Key { get; set; } = "";
    public string Title { get; set; } = "";
    /// <summary>task | story | bug | epic | subtask</summary>
    public string Type { get; set; } = "task";
    public string Status { get; set; } = "todo";
    /// <summary>low | medium | high</summary>
    public string Priority { get; set; } = "medium";
    public string Owner { get; set; } = "";
    public DateOnly? Start { get; set; }
    public DateOnly? Due { get; set; }
    /// <summary>Length in working days (0 for a milestone).</summary>
    public int Dur { get; set; } = 1;
    /// <summary>0 to 100.</summary>
    public int Progress { get; set; }
    public bool Milestone { get; set; }
    public string Notes { get; set; } = "";
    /// <summary>Outline level in the task tree: 0 = top. A task followed by deeper tasks is a summary (phase).</summary>
    public int Level { get; set; }
    /// <summary>auto (dates follow the links) | manual (dates stay where you put them)</summary>
    public string Sched { get; set; } = "auto";
    public List<PlannerDepDto> Deps { get; set; } = new();
    public int? Points { get; set; }
    public string? Sprint { get; set; }
    public DateOnly? BStart { get; set; }
    public DateOnly? BDue { get; set; }
    /// <summary>Planned work in hours (null = length × hours per day).</summary>
    public double? Work { get; set; }
    public string Labels { get; set; } = "";
    public List<PlannerCommentDto> Comments { get; set; } = new();
    public List<PlannerCommentDto> Log { get; set; } = new();
    public string? Release { get; set; }
    public string Component { get; set; } = "";
    /// <summary>Values of the project's own fields, by field id.</summary>
    public Dictionary<string, string> Custom { get; set; } = new();
    /// <summary>Links that don't move dates: relates, duplicates, blocks, clones.</summary>
    public List<PlannerIssueLinkDto> Links { get; set; } = new();
    /// <summary>Original estimate in hours.</summary>
    public double? Estimate { get; set; }
    public List<PlannerWorklogDto> Worklog { get; set; } = new();
    public List<string> Watchers { get; set; } = new();
    public List<PlannerFileDto> Files { get; set; } = new();
    /// <summary>A milestone's client sign-off.</summary>
    public PlannerSignoffDto? Signoff { get; set; }
    /// <summary>Counts towards the GST invoice (milestones: their fee; tasks: hours × rate).</summary>
    public bool Billable { get; set; }
    /// <summary>A milestone's fee in rupees, for billing by milestone.</summary>
    public decimal? Fee { get; set; }
    // ---- Project-style scheduling (round 4) ----
    /// <summary>"" (as soon as possible) | alap | snet | snlt | fnet | fnlt | mso | mfo</summary>
    public string? CType { get; set; }
    public DateOnly? CDate { get; set; }
    public DateOnly? Deadline { get; set; }
    /// <summary>Inactive tasks stay in the plan but move no dates and cost nothing.</summary>
    public bool Inactive { get; set; }
    public DateOnly? AStart { get; set; }
    public DateOnly? AFinish { get; set; }
    /// <summary>Share of the owner's day spent on the task, in % (100 = full time).</summary>
    public int? Units { get; set; }
    /// <summary>Elapsed duration: every calendar day counts.</summary>
    public bool Elapsed { get; set; }
    /// <summary>Everyone on the task (the first is the owner). Empty = only Owner, full time.</summary>
    public List<PlannerAssignDto>? Assign { get; set; }
    /// <summary>How work spreads over the days: flat | back | front | bell | turtle | early | late</summary>
    public string? Contour { get; set; }
}

public sealed class PlannerIssueLinkDto
{
    public string Type { get; set; } = "relates";
    public string Id { get; set; } = "";
}

public sealed class PlannerWorklogDto
{
    public string By { get; set; } = "";
    public DateOnly D { get; set; }
    public double Hours { get; set; }
    public string Note { get; set; } = "";
    public DateTime At { get; set; }
}

public sealed class PlannerFileDto
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public long Size { get; set; }
    public string By { get; set; } = "";
    public DateTime At { get; set; }
}

public sealed class PlannerSignoffDto
{
    /// <summary>approved | changes</summary>
    public string State { get; set; } = "approved";
    public string By { get; set; } = "";
    public string Note { get; set; } = "";
    public DateTime At { get; set; }
    /// <summary>The address the one-time code went to; set only when the code was entered correctly.</summary>
    public string Email { get; set; } = "";
    public bool EmailVerified { get; set; }
    /// <summary>SHA-256 of what was signed off: the milestone and every task it waits for (names and dates).</summary>
    public string Fingerprint { get; set; } = "";
    /// <summary>The certificate's id and the server's ECDSA seal over the sign-off, so the record can't be changed unnoticed.</summary>
    public string CertId { get; set; } = "";
    public string Seal { get; set; } = "";
    public string Ip { get; set; } = "";
    /// <summary>Filled in when read back: the plan has changed since the sign-off (not stored).</summary>
    public bool? Changed { get; set; }
}

/// <summary>A link: this task waits for task Id. Type FS (finish→start), SS, FF or SF; Lag in working days (may be negative).</summary>
public sealed class PlannerDepDto
{
    public string Id { get; set; } = "";
    public string Type { get; set; } = "FS";
    public int Lag { get; set; }
    /// <summary>d (working days, the default) | ed (calendar days) | % (share of the task it waits for)</summary>
    public string? LagUnit { get; set; }
}

/// <summary>One person on a task, with their share of the day (100 = full time) and an optional own rate.</summary>
public sealed class PlannerAssignDto
{
    public string Name { get; set; } = "";
    public int Units { get; set; } = 100;
    public decimal? Rate { get; set; }
}

public sealed class PlannerSprintDto
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public DateOnly? Start { get; set; }
    public DateOnly? End { get; set; }
    public string Goal { get; set; } = "";
    /// <summary>planned | active | done</summary>
    public string State { get; set; } = "planned";
    /// <summary>Points finished when the sprint was completed.</summary>
    public int? DonePoints { get; set; }
    public int? PlannedPoints { get; set; }
    /// <summary>Points left at the end of each day: "yyyy-mm-dd" → points.</summary>
    public Dictionary<string, int> Burn { get; set; } = new();
}

public sealed class PlannerPersonDto
{
    public string Name { get; set; } = "";
    public string Email { get; set; } = "";
    /// <summary>work | cost | material</summary>
    public string Kind { get; set; } = "work";
    public string Group { get; set; } = "";
    /// <summary>Rupees per hour (work) or per use (cost).</summary>
    public decimal Rate { get; set; }
    /// <summary>100 = full time.</summary>
    public int MaxUnits { get; set; } = 100;
    /// <summary>Phone number for WhatsApp reminders.</summary>
    public string Phone { get; set; } = "";
}

public sealed class PlannerCalendarDto
{
    /// <summary>Working days, Sunday first: Mon–Sat working by default.</summary>
    public List<bool> Week { get; set; } = [false, true, true, true, true, true, true];
    /// <summary>When Saturday is working: the 2nd and 4th Saturdays are off.</summary>
    public bool AltSat { get; set; } = true;
    public int Hours { get; set; } = 8;
    public List<PlannerHolidayDto> Holidays { get; set; } = new();
}

public sealed class PlannerHolidayDto
{
    public DateOnly D { get; set; }
    public string Name { get; set; } = "";
}

public sealed class PlannerCommentDto
{
    public string By { get; set; } = "";
    public DateTime At { get; set; }
    public string Text { get; set; } = "";
}


/// <summary>Export-only details for one sheet, made by the browser (workbook-xport.js) when the workbook is downloaded.</summary>
public sealed class SheetXportDto
{
    public List<XportChartDto> Charts { get; set; } = new();
    public List<XportShapeDto> Shapes { get; set; } = new();
    public List<XportPictureDto> Pics { get; set; } = new();
    public List<XportPivotDto> Pivots { get; set; } = new();
    public List<XportSlicerDto> Slicers { get; set; } = new();
    /// <summary>Margins in centimetres: t, b, l, r, h (header), f (footer).</summary>
    public Dictionary<string, double>? Margins { get; set; }
    public int? Scale { get; set; }
    public List<int> Breaks { get; set; } = new();
    public string? Paper { get; set; }
}

public sealed class XportRefDto
{
    public int Si { get; set; }
    public string Range { get; set; } = "A1";
}

public sealed class XportChartDto
{
    public double X { get; set; }
    public double Y { get; set; }
    public double W { get; set; } = 440;
    public double H { get; set; } = 280;
    public double Z { get; set; }
    public string Type { get; set; } = "column";
    public string? Title { get; set; }
    public string Legend { get; set; } = "bottom";
    public bool Labels { get; set; }
    public bool Gridlines { get; set; } = true;
    public string? XTitle { get; set; }
    public string? YTitle { get; set; }
    public List<string> Colors { get; set; } = new();
    public bool Explode { get; set; }
    public XportRefDto? Cats { get; set; }
    public XportRefDto? Xs { get; set; }
    public List<string> CatVals { get; set; } = new();
    public List<double?>? XVals { get; set; }
    public List<XportSeriesDto> Series { get; set; } = new();
    /// <summary>Histogram bin count (null = automatic).</summary>
    public int? Bins { get; set; }
    /// <summary>For Excel 2016 chart kinds: a picture shown by programs that can't draw them.</summary>
    public string? Png { get; set; }
}

/// <summary>A slicer that becomes a real Excel slicer over a table or a PivotTable.</summary>
public sealed class XportSlicerDto
{
    public double X { get; set; }
    public double Y { get; set; }
    public double W { get; set; } = 180;
    public double H { get; set; } = 230;
    public double Z { get; set; }
    public string Field { get; set; } = "";
    public string? Table { get; set; }
    public string? Pivot { get; set; }
    public string? Caption { get; set; }
    public List<string>? Sel { get; set; }
    public string? Color { get; set; }
    public string? Png { get; set; }
}

public sealed class XportSeriesDto
{
    public XportRefDto? Name { get; set; }
    public string? NameText { get; set; }
    public XportRefDto? Vals { get; set; }
    public List<double?> Values { get; set; } = new();
}

public sealed class XportShapeDto
{
    public string Shape { get; set; } = "rect";
    public double X { get; set; }
    public double Y { get; set; }
    public double W { get; set; } = 120;
    public double H { get; set; } = 80;
    public double Z { get; set; }
    public double Rot { get; set; }
    public bool FlipH { get; set; }
    public bool FlipV { get; set; }
    public string? Fill { get; set; }
    public string? Line { get; set; }
    public double? LineW { get; set; }
    public string? Dash { get; set; }
    public double? Alpha { get; set; }
    public string? Text { get; set; }
    public string? Color { get; set; }
    public double Size { get; set; } = 16;
    public bool Bold { get; set; }
    public bool Italic { get; set; }
    public string? Align { get; set; }
    public string? VAlign { get; set; }
    public string? Font { get; set; }
    public string? Name { get; set; }
}

public sealed class XportPictureDto
{
    public double X { get; set; }
    public double Y { get; set; }
    public double W { get; set; }
    public double H { get; set; }
    public double Z { get; set; }
    public string Src { get; set; } = "";
    public string? Name { get; set; }
}

public sealed class XportPivotDto
{
    public string Name { get; set; } = "PivotTable1";
    public int SrcSi { get; set; }
    public string SrcRange { get; set; } = "A1";
    public string At { get; set; } = "A1";
    public string? Out { get; set; }
    public List<string> Rows { get; set; } = new();
    public List<string> Cols { get; set; } = new();
    public List<XportPivotValueDto> Vals { get; set; } = new();
    public List<string> Filters { get; set; } = new();
    public bool Grand { get; set; } = true;
}

public sealed class XportPivotValueDto
{
    public string F { get; set; } = "";
    public string Agg { get; set; } = "sum";
}
