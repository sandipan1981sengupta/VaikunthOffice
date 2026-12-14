/* Vishwaroopa Slides · File › New: a gallery of every theme and of our own starter presentations (business,
   education, charts, diagrams, infographics), with search and filters. Create opens a new presentation in a new tab;
   Use here puts the theme (or the starter's slides) into this presentation. All names, art and wording are ours. */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc, deck = function () { return SL.deck; };

    // ------------------------------------------------------------ building blocks for starter slides
    function T(role, x, y, w, h, size, html, extra) { var b = { kind: "text", role: role, x: x, y: y, w: w, h: h, fontSize: size, html: html || "" }; for (var k in extra || {}) b[k] = extra[k]; return b; }
    function S(shape, x, y, w, h, html, fill, extra) { var b = { kind: "shape", shape: shape, x: x, y: y, w: w, h: h, fontSize: 18, html: html || "", fill: fill || "var(--acc)" }; for (var k in extra || {}) b[k] = extra[k]; return b; }
    function C(type, title, labels, series, x, y, w, h) { return { kind: "chart", x: x || 8, y: y || 22, w: w || 84, h: h || 70, fontSize: 16, chart: { type: type, title: title, labels: labels, series: series, legend: series.length > 1 } }; }
    function TB(rows, x, y, w, h) { return { kind: "table", x: x || 8, y: y || 24, w: w || 84, h: h || 60, fontSize: 18, tableStyle: "g1", html: "<table><tbody>" + rows.map(function (r, i) { return "<tr>" + r.map(function (c) { return i ? "<td>" + c + "</td>" : "<th>" + c + "</th>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>" }; }
    function slide(layout, boxes, notes) { return { layout: layout, boxes: boxes, notes: notes || "" }; }
    function title(t, sub) { return slide("title", [T("title", 8, 28, 84, 22, 54, t), T("subtitle", 8, 52, 84, 12, 24, sub)]); }
    function head(t) { return T("title", 6, 6, 88, 14, 40, t); }
    function bullets(t, list, notes) { return slide("content", [head(t), T("body", 6, 24, 88, 66, 24, "<ul>" + list.map(function (l) { return "<li>" + l + "</li>"; }).join("") + "</ul>")], notes); }
    function section(t, sub) { return slide("section", [T("title", 8, 36, 84, 20, 48, t), T("subtitle", 8, 58, 84, 10, 22, sub || "")]); }
    function steps(t, list) { var n = list.length, w = 84 / n - 2; return slide("titleOnly", [head(t)].concat(list.map(function (l, i) { return S("chevron", 8 + i * (w + 2), 38, w, 22, "<b>" + l + "</b>", i % 2 ? "var(--acc2)" : "var(--acc)"); }))); }
    function cycle(t, list) {
        var out = [head(t)], n = list.length, cx = 50, cy = 58, r = 26;
        list.forEach(function (l, i) { var a = -Math.PI / 2 + i * 2 * Math.PI / n, x = cx + Math.cos(a) * r * .6, y = cy + Math.sin(a) * r; out.push(S("ellipse", x - 9, y - 12, 18, 24 * 960 / 540 * .56, l, i % 2 ? "var(--acc2)" : "var(--acc)")); });
        out.push(S("ellipse", cx - 6, cy - 8, 12, 16 * 960 / 540 * .56, "<b>↻</b>", "none", { line: "var(--acc)", lineW: 3, color: "var(--acc)" }));
        return slide("titleOnly", out);
    }
    function org(t) {
        return slide("titleOnly", [head(t), S("round", 40, 24, 20, 13, "<b>Director</b><br>Name"), S("round", 12, 50, 20, 13, "<b>Lead</b><br>Name", "var(--acc2)"), S("round", 40, 50, 20, 13, "<b>Lead</b><br>Name", "var(--acc2)"), S("round", 68, 50, 20, 13, "<b>Lead</b><br>Name", "var(--acc2)"),
            S("line", 50, 37, .4, 13, "", "none", { line: "var(--acc)", lineW: 3 }), S("line", 22, 44, 56, .4, "", "none", { line: "var(--acc)", lineW: 3 }),
            S("round", 12, 74, 20, 11, "Team", "none", { line: "var(--acc)", lineW: 2, color: "var(--text)" }), S("round", 40, 74, 20, 11, "Team", "none", { line: "var(--acc)", lineW: 2, color: "var(--text)" }), S("round", 68, 74, 20, 11, "Team", "none", { line: "var(--acc)", lineW: 2, color: "var(--text)" })]);
    }
    function timeline(t, items) {
        var out = [head(t), S("rect", 6, 54, 88, 1.2, "", "var(--acc)")], n = items.length;
        items.forEach(function (it, i) { var x = 6 + i * 88 / n + 88 / n / 2; out.push(S("ellipse", x - 2, 51, 4, 7, "", i % 2 ? "var(--acc2)" : "var(--acc)")); out.push(T("body", x - 10, i % 2 ? 62 : 28, 20, 20, 18, "<b>" + it[0] + "</b><br>" + it[1], { align: "center" })); });
        return slide("titleOnly", out);
    }
    function bigNumbers(t, nums) {
        var out = [head(t)], n = nums.length, w = 84 / n - 3;
        nums.forEach(function (x, i) { out.push(S("round", 8 + i * (w + 3), 30, w, 40, "<span style='font-size:52px'><b>" + x[0] + "</b></span><br>" + x[1], i % 2 ? "var(--acc2)" : "var(--acc)")); });
        return slide("titleOnly", out);
    }
    function compare(t, a, b) { return slide("compare", [head(t), T("caption", 6, 22, 43, 9, 24, a[0], { bold: true }), T("body", 6, 32, 43, 58, 20, "<ul>" + a[1].map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul>"), T("caption2", 51, 22, 43, 9, 24, b[0], { bold: true }), T("body2", 51, 32, 43, 58, 20, "<ul>" + b[1].map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul>")]); }
    function pyramid(t, list) { var out = [head(t)]; list.forEach(function (l, i) { var w = 30 + i * 18; out.push(S("trapezoid", 50 - w / 2, 24 + i * 22, w, 20, "<b>" + l + "</b>", i % 2 ? "var(--acc2)" : "var(--acc)")); }); return slide("titleOnly", out); }
    function thanks(t, sub) { return slide("section", [T("title", 8, 36, 84, 20, 52, t || "Thank you"), T("subtitle", 8, 58, 84, 10, 22, sub || "Questions and ideas are welcome")]); }

    // ------------------------------------------------------------ starter presentations
    var STARTERS = [
        { id: "pitch", name: "Startup pitch", cat: "Business", theme: "studio", tags: "pitch investor startup funding", make: function () { return [title("Your company name", "One line on what you do and for whom"), bullets("The problem", ["Who has the problem", "How they handle it today", "Why that falls short"]), bullets("Our solution", ["What we make", "How it works in one sentence", "Why now"]), bigNumbers("Traction", [["12k", "users"], ["38%", "monthly growth"], ["4.8★", "rating"]]), slide("titleOnly", [head("Market size"), C("doughnut", "", ["Reachable", "Serviceable", "Total"], [{ name: "₹ crore", values: [120, 480, 2400] }], 20, 22, 60, 70)]), timeline("Road ahead", [["Q1", "Launch"], ["Q2", "Partners"], ["Q3", "New city"], ["Q4", "Break-even"]]), bullets("The ask", ["Amount we are raising", "What it pays for", "Milestones it reaches"]), thanks()]; } },
        { id: "qbr", name: "Quarterly business review", cat: "Business", theme: "indigoink", tags: "quarter review results report kpi", make: function () { return [title("Quarterly business review", "Quarter and year · Team name"), bigNumbers("Headlines", [["₹4.2 cr", "revenue"], ["+18%", "on last quarter"], ["92%", "customers kept"]]), slide("titleOnly", [head("Revenue by month"), C("column", "Revenue (₹ lakh)", ["Jan", "Feb", "Mar"], [{ name: "Plan", values: [120, 130, 140] }, { name: "Actual", values: [118, 141, 156] }])]), slide("titleOnly", [head("By region"), TB([["Region", "Revenue", "Growth", "Note"], ["North", "₹1.4 cr", "+22%", "New dealers"], ["South", "₹1.2 cr", "+15%", "Steady"], ["West", "₹1.1 cr", "+19%", "Online up"], ["East", "₹0.5 cr", "+8%", "Hiring"]])]), compare("What went well · what to fix", ["Went well", ["Online sales", "Faster delivery"]], ["To fix", ["Stock-outs in East", "Support wait time"]]), bullets("Next quarter", ["Goal one", "Goal two", "Goal three"]), thanks()]; } },
        { id: "kickoff", name: "Project kick-off", cat: "Business", theme: "metro", tags: "project plan kickoff team", make: function () { return [title("Project kick-off", "Project name · start date"), bullets("Why this project", ["The goal", "Who it helps", "How we'll know it worked"]), org("Who does what"), timeline("Milestones", [["Week 1", "Plan"], ["Week 3", "Design"], ["Week 6", "Build"], ["Week 9", "Launch"]]), bullets("Risks", ["Risk and how we lower it", "Risk and how we lower it"]), thanks("Let's begin")]; } },
        { id: "marketing", name: "Marketing plan", cat: "Business", theme: "prism", tags: "marketing campaign brand plan", make: function () { return [title("Marketing plan", "Season · Brand"), bullets("Who we want to reach", ["Main audience", "Second audience", "What they care about"]), pyramid("The funnel", ["Buy", "Consider", "Notice"]), slide("titleOnly", [head("Budget split"), C("pie", "", ["Social", "Search", "Events", "Print"], [{ name: "Budget", values: [40, 30, 20, 10] }], 20, 22, 60, 70)]), steps("Campaign steps", ["Tease", "Launch", "Grow", "Review"]), thanks()]; } },
        { id: "lesson", name: "Lesson plan", cat: "Education", theme: "notebook", tags: "lesson teacher class school plan", make: function () { return [title("Today's lesson", "Subject · Class · Date"), bullets("By the end you can", ["Explain …", "Use …", "Solve …"]), section("Let's begin", "Warm-up question"), bullets("Key ideas", ["Idea one with an example", "Idea two with an example", "Idea three with an example"]), compare("Try it", ["Together", ["Worked example"]], ["On your own", ["Practice question"]]), bullets("Homework", ["Task one", "Task two"]), thanks("Well done!", "See you next class")]; } },
        { id: "quiz", name: "Class quiz", cat: "Education", theme: "kite", tags: "quiz test game class kids", make: function () { return [title("Quiz time!", "Topic"), slide("titleOnly", [head("Question 1"), T("body", 8, 24, 84, 14, 28, "Type the question here?"), S("round", 8, 44, 40, 16, "A. First answer"), S("round", 52, 44, 40, 16, "B. Second answer", "var(--acc2)"), S("round", 8, 66, 40, 16, "C. Third answer", "var(--acc2)"), S("round", 52, 66, 40, 16, "D. Fourth answer")]), slide("titleOnly", [head("Question 2"), T("body", 8, 24, 84, 14, 28, "Type the question here?"), S("round", 8, 44, 40, 16, "True"), S("round", 52, 44, 40, 16, "False", "var(--acc2)")]), section("Answers", "How did you do?"), thanks("Great work!")]; } },
        { id: "science", name: "Science project", cat: "Education", theme: "blueprint", tags: "science experiment fair project school", make: function () { return [title("Science project", "Your name · Class"), bullets("Question", ["What I wanted to find out"]), bullets("Hypothesis", ["What I thought would happen, and why"]), steps("Method", ["Gather", "Set up", "Test", "Record"]), slide("titleOnly", [head("Results"), C("line", "Measurements", ["Day 1", "Day 2", "Day 3", "Day 4", "Day 5"], [{ name: "Test", values: [2, 4, 7, 9, 12] }, { name: "Control", values: [2, 3, 3, 4, 4] }])]), bullets("What I learned", ["Conclusion", "What I would change next time"]), thanks()]; } },
        { id: "bookreport", name: "Book report", cat: "Education", theme: "quill", tags: "book report reading literature story", make: function () { return [title("Book title", "by Author · report by Your name"), bullets("The story in short", ["Where and when", "Main characters", "What happens"]), compare("Characters", ["Hero", ["What they want", "How they change"]], ["Challenge", ["Who or what stands in the way"]]), bullets("Favourite part", ["A moment I liked and why"]), bullets("My rating", ["★★★★☆", "Who should read it"]), thanks()]; } },
        { id: "sales", name: "Sales dashboard", cat: "Charts", theme: "carbon", tags: "sales chart dashboard numbers data", make: function () { return [title("Sales dashboard", "Month · Team"), slide("titleOnly", [head("Monthly sales"), C("column", "Sales (₹ lakh)", ["Apr", "May", "Jun", "Jul", "Aug", "Sep"], [{ name: "This year", values: [42, 48, 51, 57, 61, 66] }, { name: "Last year", values: [38, 40, 44, 45, 49, 52] }])]), slide("titleOnly", [head("Share by product"), C("doughnut", "", ["Product A", "Product B", "Product C", "Others"], [{ name: "Share", values: [42, 28, 18, 12] }], 20, 22, 60, 70)]), slide("titleOnly", [head("Trend"), C("area", "Orders per week", ["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8"], [{ name: "Orders", values: [120, 132, 128, 150, 161, 158, 175, 190] }])]), thanks()]; } },
        { id: "survey", name: "Survey results", cat: "Charts", theme: "pearl", tags: "survey poll feedback results chart", make: function () { return [title("Survey results", "Who we asked · when"), slide("titleOnly", [head("How happy are people?"), C("bar", "Answers (%)", ["Very happy", "Happy", "Neutral", "Unhappy"], [{ name: "Share", values: [34, 41, 17, 8] }])]), slide("titleOnly", [head("What matters most"), C("pie", "", ["Price", "Quality", "Speed", "Support"], [{ name: "Votes", values: [30, 35, 20, 15] }], 20, 22, 60, 70)]), bullets("What we'll do", ["Action from the results", "Action from the results"]), thanks()]; } },
        { id: "budget", name: "Budget overview", cat: "Charts", theme: "banyan", tags: "budget money finance expenses plan", make: function () { return [title("Budget overview", "Year"), slide("titleOnly", [head("Where the money goes"), C("pie", "", ["People", "Rent", "Tools", "Travel", "Other"], [{ name: "Spend", values: [52, 18, 12, 8, 10] }], 20, 22, 60, 70)]), slide("titleOnly", [head("Plan and actual"), TB([["Item", "Plan", "Actual", "Difference"], ["People", "₹52 L", "₹50 L", "−₹2 L"], ["Rent", "₹18 L", "₹18 L", "—"], ["Tools", "₹12 L", "₹14 L", "+₹2 L"], ["Travel", "₹8 L", "₹6 L", "−₹2 L"]])]), slide("titleOnly", [head("Spend by quarter"), C("stacked", "₹ lakh", ["Q1", "Q2", "Q3", "Q4"], [{ name: "People", values: [13, 13, 13, 13] }, { name: "Other", values: [10, 11, 12, 9] }])]), thanks()]; } },
        { id: "process", name: "Process flow", cat: "Diagrams", theme: "glacier", tags: "process steps flow diagram workflow", make: function () { return [title("How it works", "A step-by-step guide"), steps("The process", ["Ask", "Plan", "Do", "Check", "Improve"]), cycle("The cycle", ["Plan", "Do", "Check", "Act"]), pyramid("Priorities", ["Must", "Should", "Could"]), thanks()]; } },
        { id: "orgchart", name: "Team chart", cat: "Diagrams", theme: "sapphire", tags: "org chart team structure people diagram", make: function () { return [title("Our team", "Company or department"), org("How we're organised"), bullets("Who to ask", ["Topic: name", "Topic: name", "Topic: name"]), thanks()]; } },
        { id: "roadmap", name: "Roadmap", cat: "Diagrams", theme: "summit", tags: "roadmap timeline plan milestones diagram", make: function () { return [title("Roadmap", "Year"), timeline("This year", [["Jan", "Research"], ["Apr", "First version"], ["Jul", "Beta"], ["Oct", "Launch"]]), timeline("Next year", [["Q1", "Grow"], ["Q2", "New markets"], ["Q3", "Partners"], ["Q4", "Review"]]), thanks()]; } },
        { id: "numbers", name: "Key numbers", cat: "Infographics", theme: "nova", tags: "infographic numbers facts stats highlights", make: function () { return [title("By the numbers", "Year in review"), bigNumbers("Highlights", [["1.2M", "visitors"], ["86", "cities"], ["24×7", "support"]]), bigNumbers("People", [["340", "team"], ["52%", "women"], ["18", "languages"]]), slide("titleOnly", [head("Growth"), C("line", "", ["2021", "2022", "2023", "2024", "2025"], [{ name: "Users (lakh)", values: [1, 2.6, 4.8, 8.1, 12] }])]), thanks()]; } },
        { id: "versus", name: "This or that", cat: "Infographics", theme: "ruby", tags: "comparison versus infographic choice options", make: function () { return [title("This or that?", "Comparing two choices"), compare("At a glance", ["Option A", ["Cost", "Speed", "Effort"]], ["Option B", ["Cost", "Speed", "Effort"]]), slide("titleOnly", [head("Scores"), C("radar", "", ["Cost", "Speed", "Quality", "Ease", "Support"], [{ name: "Option A", values: [4, 3, 5, 3, 4] }, { name: "Option B", values: [3, 5, 3, 4, 3] }])]), bullets("Our pick", ["The choice and the main reason"]), thanks()]; } },
        { id: "facts", name: "Fun facts", cat: "Infographics", theme: "rangoli", tags: "fun facts infographic kids trivia", make: function () { return [title("Fun facts", "About a topic"), bigNumbers("Did you know?", [["8", "planets"], ["206", "bones"], ["71%", "Earth is water"]]), pyramid("From small to big", ["Atom", "Cell", "Body"]), thanks("Keep exploring!")]; } }
    ];
    SL.starters = STARTERS;

    // ------------------------------------------------------------ drawing a tile: a real slide in its theme
    function withTheme(k, fn) { var d = deck(), keep = [d.theme, d.variant, d.design]; d.theme = k; d.variant = 0; d.design = {}; try { return fn(); } finally { d.theme = keep[0]; d.variant = keep[1]; d.design = keep[2]; } }
    function tile(s, theme, w) {
        var W = SL.W(), H = SL.H, k = w / W;
        return withTheme(theme, function () { var x = SL.norm1(JSON.parse(JSON.stringify(s))); return "<span class='sl-new-th' style='width:" + w + "px;height:" + Math.round(H * k) + "px'><span style='transform:scale(" + k + ");width:" + W + "px;height:" + H + "px'>" + SL.slideHtml(x, "thumb", 1) + "</span></span>"; });
    }
    var cat = "All";
    function items() {
        var out = [{ id: "blank", kind: "blank", name: "Blank presentation", cat: "Themes", tags: "blank empty white new", theme: "white" }];
        STARTERS.forEach(function (s) { out.push({ id: s.id, kind: "starter", name: s.name, cat: s.cat, tags: s.tags + " " + s.cat.toLowerCase(), theme: s.theme }); });
        Object.keys(SL.THEMES).forEach(function (k) { var t = SL.THEMES[k]; out.push({ id: k, kind: "theme", name: t.name, cat: "Themes", tags: (t.tags || "") + " theme " + (t.dark ? "dark" : "light"), theme: k, dark: !!t.dark }); });
        return out;
    }
    function draw() {
        var q = (document.getElementById("newQ").value || "").trim().toLowerCase(), cats = ["All", "Pictures", "Themes", "Business", "Education", "Charts", "Diagrams", "Infographics", "Light", "Dark"];
        document.getElementById("newCats").innerHTML = cats.map(function (c) { return "<button type='button' class='sl-chip" + (c === cat ? " on" : "") + "' data-newcat='" + c + "'>" + c + "</button>"; }).join("");
        var list = items().filter(function (it) {
            if (cat === "Pictures") { if (!(it.kind === "theme" && SL.THEMES[it.id].picture)) return false; return !q || q.split(/\s+/).every(function (w) { return (it.name + " " + it.tags).toLowerCase().indexOf(w) >= 0; }); }
            if (cat === "Light" && (it.kind !== "theme" || it.dark)) return false;
            if (cat === "Dark" && (it.kind !== "theme" || !it.dark)) return false;
            if (cat !== "All" && cat !== "Light" && cat !== "Dark" && it.cat !== cat) return false;
            return !q || q.split(/\s+/).every(function (w) { return (it.name + " " + it.tags + " " + it.cat).toLowerCase().indexOf(w) >= 0; });
        });
        var grid = document.getElementById("newGrid");
        grid.innerHTML = list.length ? list.map(function (it) {
            var first = it.kind === "starter" ? STARTERS.filter(function (s) { return s.id === it.id; })[0].make()[0] : { layout: "title", boxes: [T("title", 8, 28, 84, 22, 54, it.kind === "blank" ? "" : esc(it.name)), T("subtitle", 8, 52, 84, 12, 24, it.kind === "blank" ? "" : "Aa · " + (SL.THEMES[it.theme].hfont || SL.THEMES[it.theme].font))] };
            return "<div class='sl-new-tile' data-kind='" + it.kind + "' data-id='" + it.id + "'>" + tile(first, it.theme, 196) +
                "<div class='sl-new-meta'><b>" + esc(it.name) + "</b><small>" + (it.kind === "starter" ? esc(it.cat) + " · " + SL.THEMES[it.theme].name : it.kind === "blank" ? "Start from nothing" : (it.dark ? "Dark theme" : "Light theme")) + "</small></div>" +
                "<div class='sl-new-acts'><button type='button' class='vk-btn vk-btn-primary' data-cmd='newCreate' data-arg='" + it.kind + ":" + it.id + "' title='Opens in a new tab'><i class='fa fa-plus'></i> Create</button>" +
                (it.kind !== "blank" ? "<button type='button' class='vk-btn vk-btn-light' data-cmd='newUseHere' data-arg='" + it.kind + ":" + it.id + "' title='" + (it.kind === "theme" ? "Give this presentation this theme" : "Add these slides to this presentation") + "'><i class='fa fa-magic'></i> Use here</button>" : "") + "</div></div>";
        }).join("") : "<p class='vk-muted'>Nothing matches. Try business, school, chart, timeline, dark or a colour like blue.</p>";
        document.getElementById("newCount").textContent = list.length + " of " + items().length;
    }
    function build(kind, id) {
        if (kind === "starter") { var s = STARTERS.filter(function (x) { return x.id === id; })[0]; return s ? { theme: s.theme, name: s.name, slides: s.make() } : null; }
        if (kind === "theme") return SL.THEMES[id] ? { theme: id, name: "Untitled", slides: [{ layout: "title", boxes: SL.layoutBoxes("title") }] } : null;
        return { theme: "white", name: "Untitled", slides: [{ layout: "title", boxes: SL.layoutBoxes("title") }] };
    }
    on("newCreate", function (arg) {
        var p = String(arg).split(":"), x = build(p[0], p[1]); if (!x) return;
        var content = { theme: x.theme, variant: 0, size: deck().size, design: {}, footer: { slideNumber: false, date: false, text: "", notOnTitle: true }, slides: x.slides.map(function (s) { return SL.norm1(JSON.parse(JSON.stringify(s))); }), versions: [] };
        var t = document.querySelector('input[name="__RequestVerificationToken"]');
        fetch("/slides/editor/save", { method: "POST", headers: { "Content-Type": "application/json", "RequestVerificationToken": t ? t.value : "" }, body: JSON.stringify({ documentId: null, title: x.name, content: JSON.stringify(content) }) })
            .then(function (r) { return r.json(); })
            .then(function (res) { if (!res.ok) { VK.toast(res.error || "The presentation couldn't be made.", "error"); return; } SL.close("slFileDialog"); VK.toast(x.name + " is ready. It opens in a new tab.", "success"); window.open("/slides/editor?id=" + res.id, "_blank"); })
            .catch(function () { VK.toast("The presentation couldn't be made. Check your connection.", "error"); });
    });
    on("newUseHere", function (arg) {
        var p = String(arg).split(":"), x = build(p[0], p[1]); if (!x) return;
        SL.close("slFileDialog"); SL.stopEdit(true);
        if (p[0] === "theme") { VK.handlers.theme(x.theme); VK.toast("The theme " + SL.THEMES[x.theme].name + " is on every slide.", "success"); return; }
        var d = deck(), empty = d.slides.length === 1 && !d.slides[0].boxes.some(function (b) { return String(b.html || "").replace(/<[^>]+>/g, "").trim() || (b.kind !== "text"); });
        SL.mark(); d.theme = x.theme; d.variant = 0; d.design = {};
        var add = x.slides.map(function (s) { return SL.norm1(JSON.parse(JSON.stringify(s))); });
        if (empty) { d.slides = add; SL.cur = 0; } else { d.slides = d.slides.concat(add); SL.cur = d.slides.length - add.length; }
        SL.sel = []; SL.draw(); SL.changed(); if (SL.refresh) SL.refresh();
        VK.toast(empty ? x.name + " is ready to fill in." : add.length + " slides from " + x.name + " were added at the end.", "success");
    });
    function open() { cat = "All"; document.getElementById("newQ").value = ""; draw(); setTimeout(function () { document.getElementById("newQ").focus(); }, 60); }
    document.getElementById("newQ").addEventListener("input", draw);
    document.getElementById("newCats").addEventListener("click", function (e) { var b = e.target.closest("[data-newcat]"); if (b) { cat = b.getAttribute("data-newcat"); draw(); } });
    document.getElementById("slFileDialog").addEventListener("click", function (e) { if (e.target.closest('[data-bs="new"]')) setTimeout(open, 0); });
    on("newGallery", function () { VK.closeRibbonMenus(); SL.closePop && SL.closePop(); VK.handlers.fileMenu(); var b = document.querySelector('#slFileDialog [data-bs="new"]'); if (b) b.click(); });
})();
