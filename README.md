# Dhruva Planner: the full package (rounds 1 to 5)

One download with everything: Project-style scheduling, the Agile team side (all the Jira-type features), and the 20 ideas (meetings left out, ShankhNaad will handle those).

## How to install

1. Copy the `src` folder over your solution's `src` folder. Every file goes back to the same path. Outside the planner, only these shared files change: `DocumentDtos.cs`, `Bundles.cs`, the mock sample, `MockCalendarMail.cs` (two sample mails and one leave day) and one line of `vaikunth.css` (see "Windows on short screens").
2. Build: `dotnet build src/Vaikunth.Office.Web`. **The first build needs internet**: the planner now uses the free MPXJ.Net package to open .mpp files, and on its first build it downloads its Java parts from Maven Central (about 50–100 MB, once). If your office network uses a proxy that inspects HTTPS, see "If the first build fails" below.
3. Mock mode: delete `App_Data/files/<tenant>/Planner/e5000000000000000000000000000005.json` to see the new sample (with releases, time logs, billing details).
4. SQL mode: no new tables. Everything new lives inside the plan's JSON. Attachments and client sign-offs are files under the document store (`{tenant}/PlannerFiles/…`, `{tenant}/PlannerPortal/…`, `portal/{token}.json`).

All JavaScript is ES5 (checked with acorn), so the NUglify bundles still work. All dialogs use the modern tag-helper controls (modern-input, modern-dropdown-with-label, modern-datepicker-with-label, modern-checkbox).

## Files

| File | New / changed | What it is |
|---|---|---|
| `Vaikunth.DtoLibrary/DocumentDtos.cs` | changed | Plan shape: releases, components, custom fields, automation rules, saved searches, client page, billing; per task: release, component, custom values, related issues, estimate, time log, watchers, files, sign-off, billable, fee; per column: WIP limit and allowed next columns |
| `Vaikunth.UI/Infrastructure/Bundles.cs` | changed | planner.js bundle now also has planner-pro.js, planner-smart.js, planner-suite.js |
| `Vaikunth.ServiceLibrary/Mock/MockDocumentService.cs` | changed | Sample "Vaikunth Desk launch" with releases, components, time logs, billable milestones, GST details |
| `Controllers/PlannerSuiteController.cs` | **new** | Leave from Vaijayanti Days, Inbox list/open, Inbox alerts, status report → Slides, budget → Workbook, GST invoice → Workbook, attachments, client page on/off, sign-offs, portfolio |
| `Areas/Planner/Views/PlannerSuite/Portal.cshtml`, `PortalGone.cshtml` | **new** | The client's page (no sign-in) |
| `wwwroot/css/planner-portal.css` | **new** | Client page styles |
| `wwwroot/js/planner-pro.js` | **new** | Workflow rules, WIP limits, custom fields, components, releases, related issues, time logging, watchers, attachments, saved searches, Inbox alerts, automation |
| `wwwroot/js/planner-smart.js` | **new** | Fix the delay, finish odds, plan from a sentence, My work, change log, timesheet, offline |
| `wwwroot/js/planner-suite.js` | **new** | Leave, mail to issue, stand-up, status report, budget, GST invoice, client page, portfolio |
| `wwwroot/js/planner-views.js` | changed | Team planner and leveling respect leave |
| `Areas/Planner/Views/Editor/Index.cshtml` | changed | New ribbon groups and tabs, 5 new views, 14 new dialogs |
| `wwwroot/css/planner.css` | changed | Styles for all of the above, Hindi fonts, short-screen windows |
| `Vaikunth.DhruvaPlanner.csproj` | changed | Adds the MPXJ.Net 16.12.2 package (free, open source, LGPL) |
| `Export/MppFile.cs` | **new** | Opens .mpp files with MPXJ and turns them into Project XML for the importer |
| `Export/ProjectXml.cs`, `Controllers/EditorController.cs`, `wwwroot/js/planner-io.js` | changed | .mpp accepted on import |
| `Areas/Planner/Views/PlannerSuite/Certificate.cshtml` | **new** | The sign-off certificate page (no sign-in), printable to PDF |
| `wwwroot/js/planner-hi.js` | **new** | Hindi screens and the language switch |
| `Vaikunth.ServiceLibrary/Mock/MockCalendarMail.cs` | changed | Two sample client mails in Priya's Inbox and a leave day for Arjun, so Mail to issue and leave can be tried in mock mode |
| `wwwroot/js/planner-mpp.js` | **new (round 4)** | Insert above, right-click menu, cut/copy/paste, fill down, inactive and split tasks, date limits and deadlines, task types, calendars, repeating tasks, update tasks/project, 11 baselines, earned value, materials/fixed cost/overtime, team pool, other projects, your own tables with formulas, timeline strip, print setup |
| `wwwroot/js/planner-core.js`, `planner.js`, `planner-gantt.js`, `planner-views.js` | changed (round 4) | The scheduler now knows date limits, deadlines, calendars, calendar days, pauses, actual dates and inactive tasks; hooks for the new parts |
| `Export/ProjectXml.cs` | changed (round 4) | Date limits, deadlines, inactive tasks and actual dates go to and come from Project XML |
| `wwwroot/js/planner-grid.js` | **new (round 5)** | Spreadsheet editing in the Gantt table, several people on a task, hours by day, rate changes, bar styles, editing a project shown inside |
| `planner-core.js`, `planner.js`, `planner-gantt.js`, `planner-views.js`, `planner-mpp.js`, `planner.css`, `Index.cshtml`, `planner-hi.js` | changed (round 5) | Team, contours and % / calendar-day gaps in the scheduler; row numbers, column widths and grid lines; new windows, view and buttons; Hindi words |
| `DocumentDtos.cs`, `Export/ProjectXml.cs`, `Controllers/PlannerSuiteController.cs`, `Bundles.cs` | changed (round 5) | Team and gap units in the plan shape and in Project XML; the team pool counts everyone on a task; change a task of another plan; planner-grid.js in the bundle |
| `Vaikunth.UI/wwwroot/css/vaikunth.css` | changed (1 line) | Shared window style: Save and Cancel stay visible on short screens in every app |
| All other files | from round 1 | Gantt, board, backlog, list, calendar, network, resources, team planner, dashboard, Project XML / MPX import-export, Excel export |

## What's in it now

### Project side (round 1)
Gantt with drag/resize/link, auto and manual scheduling, 4 link types with lag, critical path, slack, baselines, what-if copy, working time with Indian holidays and 2nd/4th Saturdays, resources with rates and availability, team planner, leveling, network diagram, calendar, cost, Project XML and MPX import/export, Excel export.

### Agile side (round 1 + round 2)
| Feature | Where |
|---|---|
| Backlog, sprints, sprint board, story points, burndown, speed | Agile tab (round 1) |
| **Workflow rules**: which column a card may move to next | Agile › Workflow |
| **WIP limits** per column (count turns amber/red, extra moves refused with a reason) | Agile › Workflow |
| **Custom fields**: 6 text/number + 3 pick-list | Agile › Custom fields, then the task window |
| **Components** | Agile › Components |
| **Releases** with progress and "finishes after the release date" warning | Agile › Releases |
| **Related issues** (relates, blocks, is blocked by, duplicates, clones; both sides kept) | Task window |
| **Time logging** with estimate and hours left | Smart › Log time, details panel |
| **Watchers** | Details panel › Watch |
| **Attachments** (up to 25 MB each) | Details panel › Attach |
| **Saved searches**, shared with the project | Agile › Searches |
| **Automation**: when created / moved / assigned / late → tell owner, tell watchers, assign, move, set priority, add label, put in running sprint | Agile › Automation |
| **Inbox alerts**: assigned, @mentioned, watched issue changed | Connect › Inbox alerts |

### The 20 ideas
| # | Idea | Status |
|---|---|---|
| 1 | One task, three views | Done (Gantt, board, backlog are the same task) |
| 2 | Live finish forecast | Done |
| 3 | What-if | Done |
| 4 | **Auto-replan** after a delay: close the gaps, overlap hand-offs, add a helper, stop waiting for low-priority work, work Saturdays. Each is tried on a copy first and shows days saved and cost | Smart › Fix the delay |
| 5 | **Workload with real leave** from Vaijayanti Days (shows "Leave" in the team planner; leveling moves tasks that haven't started off leave days) | Connect › Leave from calendar (also read on open) |
| 6 | Meetings | Left for ShankhNaad |
| 7 | **Mail → issue** from Sudarshana Inbox (guesses bug/story and priority from the words) | Connect › Mail to issue |
| 8 | **One-click status report** in Vishwaroopa Slides (title, status, milestones, burndown chart, people chart, risks and next up); PDF from Slides | Connect › Status report |
| 9 | **Budget sheet** in Hrishikesha Workbook (planned against actual, with formulas) | Connect › Budget sheet |
| 10 | **Milestone sign-off** by the client: a code is emailed to them, the plan is fingerprinted and the sign-off is sealed; anyone can check the certificate | Client page |
| 11 | **GST invoice**: billable milestones and logged hours, CGST+SGST or IGST by place of supply, GSTIN check, SAC code, invoice numbers, nothing billed twice | Connect › GST invoice |
| 12 | Indian calendars | Done |
| 13 | **Hindi screens**: View › हिन्दी / English switches the ribbon, windows, views, messages and toasts; Plan from a sentence understands Hindi too | View › Language |
| 14 | Plain-English search | Done |
| 15 | Risk radar | Done |
| 16 | **Daily stand-up** in each person's Inbox (yesterday, today, blocked) | Connect › Send stand-up |
| 17 | **Plan from a sentence** (software, event, construction, marketing, hiring, or general), fitted to the weeks and people you say, with sprints | Smart › Plan from a sentence |
| 18 | **Client page**: live, read-only, no sign-in; optional task list and cost; turning it off kills the link | Connect › Client page |
| 19 | **Full audit trail**: change log of every change and comment, filter by person, CSV | Smart › Change log |
| 20 | **Works offline**: keeps changes on the computer, saves when back online, offers to restore unsaved changes | Automatic |

### Extra, not found in Jira or Project
- **Finish odds**: 1,000 simulated runs give P50 / P80 / P95 finish dates and the chance of making your date (Smart › Finish odds).
- **My work**: one page with what's late, what to do now, who is waiting on you and what you're waiting on.
- **Timesheet** per person per day, with CSV.
- **Portfolio** of all your projects with health, slip against baseline and shared people.

## Round 4: the rest of the desktop-planner toolkit
Everything a scheduler expects from a desktop planner, in our own words and look.

| # | Feature | Where |
|---|---|---|
| 1 | **Right-click menu on rows**: insert above or below, milestone, information, update, cut, copy, paste, fill down, indent, outdent, link, unlink, split, inactive, timeline, wait for another project, delete. Arrow keys and Esc work in it | Right-click a row in the Gantt chart, task list or table |
| 2 | **Insert above**, **cut / copy / paste** whole tasks with their sub-tasks and the links between them (Ctrl+X, C, V), **fill down** (Ctrl+D) | Task › Insert and Editing |
| 3 | **Inactive tasks**: kept and shown struck through, but they move no dates and cost nothing | Task › Editing › Inactive |
| 4 | **Date limits**: as soon / as late as possible, start or finish no earlier / no later than, must start / finish on. A clash with the links is flagged in red with the reason | Task window › Date limits, effort and cost |
| 5 | **Deadline**: a green marker on the bar that turns red when the task finishes after it; it also tightens the critical path | Same |
| 6 | **Repeating tasks**: every working day, week, 2 weeks or month, until a date (up to 100), as one phase | Task › Insert › Repeating task |
| 7 | **Split a task**: pause it and carry on later; the bar shows the gap | Task › Editing › Split task |
| 8 | **Other calendars** for a person or a task: own week, alternate Saturdays, hours a day, own days off, with or without the project's holidays | Project › Other calendars; pick in the Resource sheet or the task window |
| 9 | **What stays fixed**: time given, length or work; time given in %; effort-driven | Task window |
| 10 | **Calendar days** (weekends count, like curing concrete) and **rough guesses** ("5 d?") | Task window |
| 11 | **Update tasks**: actual start, actual finish, % complete, days still to go, a note for the history. **Update project**: mark work done up to a date, move unfinished work after it, or both | Task › Update tasks; Project › Update project |
| 12 | **11 baselines** (Baseline and Baseline 1 to 10), for the whole project or selected tasks; pick which one the grey bars show | Project › Set baseline |
| 13 | **Earned value**: BAC, PV, EV, AC, SV, CV, SPI, CPI, EAC, VAC per task and for the project, a planned-value curve, CSV | Report › Earned value (needs a baseline) |
| 14 | **Materials and costs on tasks** (quantity × price), **fixed cost**, **overtime** hours with an overtime rate | Task window; Resource sheet |
| 15 | **Team pool**: one list of people and rates for the company, bring it into a project or add a project's people to it, and **hours a week for everyone across all your projects** with overloads in red. **Wait for another project** (a task starts after a task elsewhere) and **Insert project** (another project as one row with its dates and %; double-click opens it). Their dates are read again each time the plan opens | Resource › Team pool; Project › Other projects |
| 16 | **Your own table**: pick from 30+ columns (and your custom fields), group by owner, phase, status, sprint, release, calendar and more with counts and sums, filter rows, and **formula columns** like `[Finish] - [Baseline finish]` with green / amber / red lights; CSV | View › Table and groups |
| 17 | **Timeline strip** above the Gantt chart: phases, milestones and any task you mark | View › Timeline; right-click › Show on the timeline |
| 18 | **Print / PDF with page setup**: A4, A3, Letter, Legal; landscape or portrait; date range; fit to 1 or 2 pages wide; header, footer and "Page x of y"; legend; timeline | Report › PDF / print |

The Hindi switch covers the new buttons and windows too (about 975 phrases now).

### Tested (round 4)
In Chrome, mock mode: insert above lands above the selected row; the right-click menu opens with 18 actions; copy/paste and cut/paste; fill down; inactive; start-no-earlier-than, must-start-on, as-late-as-possible and finish-no-later-than (with its clash warning); deadline flag; calendar days; a split task finishing later by the pause; repeating weekly task (6 times); actual start moving a task; update project (mark done and move unfinished work); Baseline and Baseline 1 saved; earned value (SPI 1.08, CPI 1.33 on the sample); a 6-day site calendar; the table grouped by owner with a slip formula and lights; timeline; print to an A4 PDF with header and page numbers; waiting for a task in a second project and inserting that project; team pool saved, read back and load across projects. Every round 1 to 3 test still passes; no script errors.

### Good to know
- A typed start on an auto task still acts as "start no earlier than", as before. Pick "As soon as possible" and clear Start to let it move earlier.
- Fit to 2 pages wide splits the chart across pages side by side; tape or view them together.
- The team pool and the load view read every project you can open (up to the last 60), so they are as complete as your access.

## Round 5: spreadsheet table and the last Project features

- **The Gantt table works like a spreadsheet.** Click a cell once and type; double-click opens the task window. Enter goes down, Tab goes right, the arrows move, Esc cancels, Ctrl+Z undoes. You can type the name, duration (`5d`, `2w`, `16h`, `3ed` for calendar days, `5d?` for a rough guess, `0` for a milestone), start, finish, predecessors (`2, 3SS+1d, 4FS-50%`), resources (`Sandy, Priya[50%]`), % complete, work, points and deadline. Grid lines and row numbers; drag a heading's edge to widen a column (double-click the edge to reset). Click the row number and press Delete to remove the task.
- **Several people on one task.** Task window › People on this task: person, share of their day, and an own rate for this task. The first person is the owner. With Effort-driven on, adding people makes the task shorter. Cost, the team planner, leveling and the team pool count everyone.
- **How the work spreads** (contours): even, more at the start or end, most in the middle, gently in the middle, peak early, peak late.
- **Hours by day** (View tab and Resource tab): every task and person, day by day, by task or by person. Type hours like a timesheet; a blue cell is one you typed, clear it to go back.
- **Rates that change from a date**: person window › New rate from. Cost uses the rate that applies on each day.
- **Gaps in % and calendar days**: type `2`, `3ed` or `50%` as the gap; Project XML keeps them.
- **Bar styles** (Format tab › Colour by rule): colour bars by type, priority, status, owner, sprint, release, component, label, critical, late or manual, and pick the text beside each bar.
- **Edit a project shown inside this one**: double-click its row (or right-click › Edit the project inside) to change that plan's task names, dates, % done and owners from here.
- The sheet runs to the bottom of the page: empty numbered rows you can click and type a task name into, and the timeline reaches the right edge.
- Windows: more space under full-width boxes, no stray scrollbar in small windows, and a window grows to show an open list in full.
- Fixed: double-clicking a Gantt row sometimes did nothing, because the row was redrawn after the first click.

## The four limits, now fixed

### 1. Open .mpp files directly
Drop a Microsoft Project .mpp file on File › Import, the same as .xml or .mpx. The server reads it with MPXJ (a free, open-source library used by many planning tools) and brings in tasks, phases, milestones, links, people and holidays. Password-protected or damaged files get a plain message, with the Save-as-XML route as a fallback.
- Tested with real .mpp files from Project 2000 to 2019 (MPXJ's public test files): tasks, links and people came through.
- Export stays **Project XML**, which Microsoft Project opens. Writing .mpp itself needs the paid Aspose.Tasks library; we left that out on purpose.

### 2. Sign-off you can prove
The client types their name and email, gets a 6-digit code by email (10 minutes, 5 tries), then signs off. The server then:
- takes a **fingerprint** (SHA-256) of the milestone and every task leading to it: names, dates and lengths;
- **seals** the sign-off with the company's own ECDSA P-256 key, together with the email, time, IP address and note;
- emails the client a **certificate link**, and puts it in the project owner's Inbox.

The certificate page (no sign-in) checks the seal every time it is opened and says one of three things: "Genuine and unchanged", "Genuine, but the plan has changed since", or "This certificate doesn't check out". The planner shows the same warning on the milestone. It prints to PDF.
- **Back up** `App_Data/files/keys/planner-signoff-key.pem` (made on first use). Without it, old certificates can't be checked.
- Mail must be set up (Smtp settings) for the code to reach the client. With no SMTP host, mails go to the local outbox folder, which is only good for testing.
- It is a strong electronic record, not an Aadhaar eSign or DSC signature. Those need an account with a licensed provider (eMudhra, NSDL and similar); the certificate page can be extended for that later.

### 3. Hindi screens
View tab › **हिन्दी / English**. The ribbon, windows, views, messages and toasts switch to Hindi at once, with no reload; the choice is kept in the browser. About 870 phrases are translated, with Devanagari fonts (Nirmala UI, Mangal, Noto Sans Devanagari).
- Names, dates and anything you typed stay as they are.
- A few long messages that are built from pieces may stay partly English.
- The client page and certificate stay in English.
- The translation is ours: please have a native speaker read it before customers see it. Fix or add phrases at the top of `planner-hi.js` ("English": "हिन्दी").

### 4. Mail to issue, tested
In mock mode, Priya Sharma's Inbox now has two client mails (sign in as priya.sharma@acme.com). Connect › Mail to issue listed them, guessed the urgent one as a high-priority bug, made the issue with the mail in its notes, gave it to Arjun and told him in his Inbox. Leave from calendar read Arjun's 2 leave days.

### Windows on short screens
On laptops with short screens, long windows such as New task cut off their Save button. The shared window style now keeps the bottom bar fixed and scrolls the middle. One line in `vaikunth.css`, so every app gets it:
`.vk-dialog.vk-split > .vk-dialog-inner { … grid-template-rows: minmax(0, 1fr); … }`
If you've changed `vaikunth.css` yourself since, add just that one property instead of copying the file. Checked in Planner, Workbook, Pages and Slides at 1280×520 to 1366×640, and on a phone size.

### If the first build fails
The MPXJ download fails with "PKIX path building failed" when an office proxy inspects HTTPS. Either build once on an open network, or add your proxy's certificate to the Java certificate store that IKVM uses (`keytool -importcert` into the `cacerts` under `~/.nuget/packages/ikvm*`).

## Tested
In a real browser (Chrome, mock mode): every new view and dialog opens with no script errors; workflow and WIP refusals; custom field, release, related issue (both sides), estimate saved; time log; watch; attachment upload and download; saved search; automation; Fix the delay applied and undone; finish odds; Slides report, budget and invoice made (IGST, Karnataka → Maharashtra); stand-up sent; client page on and off; offline copy kept and saved on reconnect; plan from a sentence in Hindi and English. New this round: real .mpp imports; email code (wrong code refused), sealed sign-off, certificate genuine, then "changed since" after a task was renamed, and a tampered certificate refused; mail to issue; Hindi switch on and off and kept after reload; short-screen windows. Round 5: spreadsheet typing in every editable column (with wrong dates, phase links and circles refused), Tab/Enter/arrows, column width, row delete and undo; a team of two with effort-driven shortening and per-person cost; hours typed by day; a rate change raising cost; a 3-calendar-day gap; bar colour rules and label text; editing a task of another plan from inside, checked on the other plan. All earlier tests still pass, and earned value and costs give the same numbers as round 4. JavaScript checked as ES5.

## Limits that remain
- Saving as .mpp needs the paid Aspose.Tasks; export is Project XML.
- Contours keep the task's length (Microsoft Project stretches it instead), and hours typed by day aren't written to Project XML.
- Editing a project inside changes its names, dates, % done and owners; its links and dates are worked out again when that plan opens.
- Sign-off is not Aadhaar eSign/DSC (needs a licensed provider account).
- Hindi: a few built-up messages, the client page and the certificate stay English; get a native speaker review.
- **Status report** goes to Slides; make the PDF from Slides. **Invoice** goes to Workbook; check it with your accountant before you send it.
- Mail to issue reads your own Inbox; forwarding to a special address isn't there yet.
- The new Agile fields aren't written into Project XML (Microsoft Project has no place for them).

## Trademarks
Our own names and look throughout. The UI says "Agile", never another product's name. Microsoft Project is named only in the import note, as a trademark of Microsoft Corporation. MPXJ is open source (LGPL) and used unchanged as a NuGet package.
