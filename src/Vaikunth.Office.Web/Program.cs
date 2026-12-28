using Vaikunth.HrishikeshaWorkbook;
using Vaikunth.DhruvaPlanner;
using Vaikunth.VishwaroopaSlides;
using Vaikunth.UI.Infrastructure;

// Vaikunth Desk: one website. After sign-in the landing page shows Word, Excel and PowerPoint;
// each opens in its own tab at /pages, /workbook or /slides. Everything is set up in Vaikunth.UI (WebRegistration).
var builder = WebApplication.CreateBuilder(args);
builder.AddVaikunthOffice();
builder.Services.AddWorkbookSuite();   // phone forms and scheduled reports of Hrishikesha Workbook
builder.Services.AddPlannerSuite(builder.Configuration);   // the phone page and late-task reminders of Dhruva Planner
builder.Services.AddSlidesSuite();     // polls, the phone remote and tracked links of Vishwaroopa Slides

var app = builder.Build();
app.UseVaikunthOffice();
app.Run();
