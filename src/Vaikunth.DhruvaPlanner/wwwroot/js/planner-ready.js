/* Dhruva Planner · ready plans: construction, software, events and audits.
   One line is one task: name | working days (0 = milestone) | who | waits for.
   Waits for: nothing written = the task above; "with" = the same as the task above (they run together);
   "all" = everything still open in this phase. The first task of a phase waits for the phase before it. */
(function () {
    "use strict";
    var PL = window.PL; if (!PL || !VK.splitWindow) return;
    var $ = function (id) { return document.getElementById(id); }, esc = PL.esc, plan = PL.plan;
    var GROUPS = [["build", "Construction", "building-o"], ["soft", "Software", "laptop"], ["event", "Events", "calendar-check-o"], ["audit", "Audits", "search"]];
    var READY = [
        { id: "house", g: "build", n: "House, ground and first floor", d: "From soil test to handing over the keys", t: [
            "# Drawings and permission", "Soil test|4|Site engineer", "Architect's drawings|12|Architect", "Structural drawings|8|Structural engineer", "Cost estimate and material list|5|Contractor|with", "Municipal plan approval|25|Owner|all", "Permission received|0",
            "# Foundation", "Clear and level the site|3|Contractor", "Mark the layout|2|Site engineer", "Dig the foundation|6|Contractor", "Anti-termite treatment|1|Contractor", "PCC and footing reinforcement|6|Contractor", "Cast the footings|3|Contractor", "Plinth beam and backfill|10|Contractor", "Foundation checked|0|Structural engineer",
            "# Structure", "Ground floor columns|6|Contractor", "Ground floor slab: shuttering and steel|10|Contractor", "Cast the ground floor slab|1|Contractor", "Slab curing|14|Site engineer", "First floor columns|6|Contractor", "Roof slab: shuttering and steel|10|Contractor", "Cast the roof slab|1|Contractor", "Roof slab curing|14|Site engineer", "Structure complete|0",
            "# Walls and services", "Brickwork, ground floor|12|Mason", "Brickwork, first floor|12|Mason", "Electrical pipes in the walls|8|Electrician|with", "Plumbing pipes in the walls|8|Plumber|with", "Inside plaster|14|Mason|all", "Outside plaster|12|Mason", "Waterproofing of roof and bathrooms|5|Contractor|with",
            "# Finishing", "Floor and wall tiles|18|Tile worker", "Doors and windows|10|Carpenter|with", "Kitchen platform and cupboards|12|Carpenter", "Electrical wiring and fittings|8|Electrician|with", "Bathroom fittings|6|Plumber|with", "Putty and first coat of paint|10|Painter|all", "Final paint|7|Painter",
            "# Handover", "Electricity and water connection|10|Owner", "Compound wall and gate|10|Contractor|with", "Snag list and repairs|6|Site engineer|all", "Completion certificate|10|Architect", "Keys handed over|0"] },
        { id: "fitout", g: "build", n: "Office interior fit-out", d: "An empty floor becomes a working office", t: [
            "# Design", "Measure the floor|2|Interior designer", "Seating plan and layout|5|Interior designer", "3D views and material samples|7|Interior designer", "Drawings for power, data and AC|6|MEP engineer|with", "Design signed off|0|Client",
            "# Buying", "Bill of quantities|4|Project manager", "Quotations from three vendors|7|Purchase", "Order the furniture|2|Purchase", "Order glass, lights and carpet|2|Purchase|with", "Building management permission|5|Project manager|with",
            "# Work on site", "Protect the floor and lifts|1|Contractor", "Partitions and glass frames|10|Contractor", "AC ducts|8|MEP engineer|with", "Power and data cables|8|Electrician|with", "Fire sprinklers and alarm|6|MEP engineer|with", "False ceiling|8|Contractor|all", "Paint|6|Painter", "Flooring and carpet|6|Contractor", "Lights and switches|4|Electrician|with",
            "# Moving in", "Furniture installed|6|Furniture vendor", "Internet, Wi-Fi and printers|4|IT team|with", "Access cards and cameras|3|IT team|with", "Deep cleaning|2|Housekeeping|all", "Snag list and repairs|4|Project manager", "Fire NOC check|3|Project manager|with", "Move-in day|0|all"] },
        { id: "road", g: "build", n: "Road work, 5 km", d: "Survey, earthwork, layers, bitumen and markings", t: [
            "# Getting started", "Survey and levels|10|Surveyor", "Utility lines marked and shifted|20|Contractor", "Traffic diversion plan|6|Site engineer|with", "Camp, plant and material yard|10|Contractor|with", "Site ready|0|all",
            "# Earthwork", "Clearing and grubbing|8|Contractor", "Digging and filling|25|Contractor", "Culverts and cross drains|25|Contractor|with", "Subgrade rolling and tests|10|Quality engineer|all",
            "# Layers", "Granular sub-base|15|Contractor", "Sub-base tests|3|Quality engineer", "Wet mix macadam|15|Contractor", "Prime coat|3|Contractor", "Bituminous base|10|Contractor", "Tack coat and top layer|10|Contractor", "Core and thickness tests|4|Quality engineer",
            "# Finishing", "Side drains and shoulders|15|Contractor", "Signs and crash barriers|8|Contractor|with", "Lane marking and studs|5|Contractor|with", "Joint inspection|3|Client|all", "Defects put right|6|Contractor", "Road open|0"] },
        { id: "website", g: "soft", n: "Website launch", d: "Plan, design, build, test and go live", t: [
            "# Plan", "Goals and who it is for|2|Product owner", "Pages and menu|3|Product owner", "Brand look and pictures collected|4|Designer|with", "Scope agreed|0|all",
            "# Design", "Home page design|5|Designer", "Inner pages design|6|Designer", "Phone design|4|Designer|with", "Design approved|0|all",
            "# Content", "Write the pages|8|Content writer|", "Photos and videos|6|Content writer|with", "Legal pages: privacy, terms, refunds|3|Content writer|with",
            "# Build", "Set up hosting and domain|2|Developer", "Build the home page|5|Developer", "Build the inner pages|8|Developer", "Contact form and email|2|Developer|with", "Search and analytics set up|2|Developer|with",
            "# Test and launch", "Test on phones and browsers|4|Tester", "Speed and security check|3|Developer|with", "Fix what was found|4|Developer|all", "Client review|3|Product owner", "Go live|0", "Watch the site for the first week|5|Developer"] },
        { id: "app", g: "soft", n: "Mobile app, first version", d: "From idea to the app stores", t: [
            "# Discover", "Talk to 10 users|6|Product owner", "Write the user stories|4|Product owner", "Pick what goes in version 1|2|Product owner", "Version 1 agreed|0",
            "# Design", "Screen flow|4|Designer", "Clickable prototype|6|Designer", "Try it with 5 users|3|Designer", "Final screens|5|Designer",
            "# Build", "Project set-up and build pipeline|3|Mobile developer", "Sign in and profile|6|Mobile developer", "Server and database|15|Backend developer|with", "Main screens|15|Mobile developer", "Notifications|4|Backend developer|with", "Payments|7|Backend developer|with", "Join app and server|5|Mobile developer|all",
            "# Test", "Test cases|4|Tester", "Full test on 6 phones|7|Tester", "Security test|4|Tester|with", "Fix bugs|8|Mobile developer|all", "Test with 50 users|8|Product owner",
            "# Release", "Store pages, pictures and privacy form|3|Designer", "Send to the app stores|2|Mobile developer", "Store review|5|Mobile developer", "App is live|0", "Help desk ready|3|Product owner|with"] },
        { id: "erp", g: "soft", n: "ERP or CRM roll-out", d: "Set up, move the data, train and switch over", t: [
            "# Prepare", "Project team and steering group|3|Project manager", "Study how each department works today|12|Consultant", "Gap list|5|Consultant", "Blueprint signed off|0|Client",
            "# Set up", "Company, tax and chart of accounts|6|Consultant", "Sales and purchase flows|10|Consultant", "Stock and production|10|Consultant|with", "Reports and print formats|8|Developer|with", "Links to other systems|12|Developer|with",
            "# Data", "Clean the masters: customers, vendors, items|10|Data team", "Trial data load|4|Data team", "Compare the totals|3|Accounts|", "Data ready|0",
            "# Test and train", "Test each flow with key users|10|Key users", "Fix the findings|7|Developer", "User guide and short videos|6|Consultant|with", "Train every department|8|Consultant|all", "Acceptance signed|0|Client",
            "# Switch over", "Freeze the old system|1|Project manager", "Final data load|2|Data team", "Opening balances checked|2|Accounts", "Go live|0", "Support on the floor|15|Consultant", "First month closed|3|Accounts"] },
        { id: "wedding", g: "event", n: "Wedding", d: "Venue, guests, food, functions and the day itself", t: [
            "# Fix the big things", "Fix the date with the family|3|Family", "Guest list and budget|5|Family", "Book the venue|7|Family", "Book the caterer|5|Family|with", "Book photographer and video|5|Family|with", "Book the pandit or registrar|2|Family|with", "Main bookings done|0|all",
            "# Invite", "Card design and printing|10|Family", "Send the cards|10|Family", "Messages to guests far away|2|Family|with", "Hotel rooms for guests|5|Family|with", "Collect replies|10|Family|all",
            "# Clothes, look and music", "Bride and groom's clothes|20|Family", "Jewellery|10|Family|with", "Mehendi and make-up artist|3|Family|with", "Music, band and dance practice|12|Family|with",
            "# Arrange", "Decoration theme and flowers|5|Decorator", "Menu tasting and final menu|3|Caterer|with", "Cars and pick-up list|3|Event manager|with", "Things for the rituals|3|Family|with", "Running plan, hour by hour|3|Event manager|all",
            "# Functions", "Stage, lights and seating set up|2|Decorator", "Mehendi and sangeet|1|Event manager", "Wedding day|0", "Reception|1|Event manager", "Pay the vendors, return rented things|3|Family", "Thank-you messages and photos|5|Family"] },
        { id: "conference", g: "event", n: "Conference or annual meet", d: "Speakers, sponsors, registration and the day", t: [
            "# Plan", "Aim, size and budget|4|Event manager", "Fix the date and book the venue|7|Event manager", "Theme, name and logo|5|Designer|with", "Plan approved|0|all",
            "# Speakers and sponsors", "List and invite speakers|10|Programme lead", "Sponsor offer and calls|15|Sponsorship lead|with", "Agenda version 1|4|Programme lead", "Collect talks and photos|10|Programme lead", "Agenda final|0|all",
            "# Registration", "Registration page and tickets|4|Web team", "Emails and social posts|15|Marketing", "Press and partners|10|Marketing|with", "Badges and kits|6|Event manager|with",
            "# Arrange", "Stage, sound, screen and recording|4|Technical team", "Food and seating plan|4|Event manager|with", "Travel and stay for speakers|5|Event manager|with", "Volunteers and duty list|3|Event manager|with", "Fire, police and local permissions|7|Event manager|with", "Full rehearsal|1|Technical team|all",
            "# The day and after", "Conference day|1|Event manager", "Feedback form and thank-you mail|2|Marketing", "Videos and photos shared|6|Marketing|with", "Accounts closed|7|Accounts|with", "What we learned|1|Event manager|all"] },
        { id: "launch", g: "event", n: "Product launch", d: "Message, press, stock and launch day", t: [
            "# Get ready", "Who buys it and why|4|Product manager", "Price and offers|4|Product manager", "Launch date fixed|0", "Message and story|5|Marketing",
            "# Make", "Photos, video and demo|12|Designer", "Website page|7|Web team|with", "Brochure and price list|6|Designer|with", "Packaging and stock ready|15|Operations|with",
            "# Tell", "Train the sales team|4|Sales lead", "Dealers and partners told|5|Sales lead|with", "Press note and media list|4|Marketing|with", "Teaser posts and mails|8|Marketing|with", "Help desk answers ready|3|Support|with", "Ready to launch?|0|Product manager|all",
            "# Launch", "Launch day|1|Marketing", "Answer every question within a day|10|Support", "Ads and follow-up mails|15|Marketing|with", "First month review|2|Product manager|all"] },
        { id: "statutory", g: "audit", n: "Statutory audit, year end", d: "For the finance team and the auditor", t: [
            "# Plan", "Engagement letter|2|Auditor", "Audit plan and materiality|4|Auditor", "List of papers needed|2|Auditor|with", "Kick-off meeting|0|Finance head|all",
            "# Close the books", "Bank reconciliation, all accounts|4|Accountant", "Debtors and creditors confirmation|10|Accountant|with", "Stock count|3|Stores|with", "Fixed asset register and depreciation|4|Accountant|with", "Provisions and accruals|3|Accountant|with", "Trial balance final|0|Finance head|all",
            "# Field work", "Revenue and receivables|6|Audit team", "Purchases, expenses and payables|6|Audit team|with", "Payroll, PF and ESI|4|Audit team|with", "GST and TDS match with the books|5|Audit team|with", "Internal controls tested|5|Audit team|with", "Loans, related parties and contracts|4|Audit team|with", "List of open points|2|Auditor|all", "Answers to open points|6|Finance head",
            "# Finish", "Draft financial statements|5|Accountant", "Notes to accounts|4|Accountant|with", "Partner review|3|Auditor|all", "Board approves the accounts|0|Board", "Audit report signed|1|Auditor", "Management letter|3|Auditor|with", "File with the registrar|5|Company secretary"] },
        { id: "iso", g: "audit", n: "ISO 9001 internal audit", d: "Plan, audit each department, close the findings", t: [
            "# Plan", "Audit scope and dates|2|Quality head", "Pick auditors who don't audit their own work|1|Quality head", "Checklist for each department|4|Internal auditor", "Tell the departments|1|Quality head|with", "Opening meeting|0|all",
            "# Audit", "Top management and planning|1|Internal auditor", "Sales and customer feedback|2|Internal auditor|with", "Purchase and vendor rating|2|Internal auditor|with", "Production and process control|3|Internal auditor|with", "Quality lab and instrument calibration|2|Internal auditor|with", "Stores and dispatch|2|Internal auditor|with", "HR and training records|1|Internal auditor|with", "Document control|1|Internal auditor|with", "Closing meeting|0|all",
            "# Report", "Write up the findings|3|Internal auditor", "Report sent|1|Quality head",
            "# Close the findings", "Root cause for each finding|5|Department heads", "Corrective action|15|Department heads", "Check that it works|5|Internal auditor", "All findings closed|0", "Management review meeting|1|Quality head", "Ready for the certification body|0"] },
        { id: "gst", g: "audit", n: "GST yearly review and return", d: "Match books with returns, then file GSTR-9", t: [
            "# Collect", "Download GSTR-1, 3B and 2B for the year|2|Accountant", "Sales and purchase registers from the books|2|Accountant|with", "E-way bills and e-invoices|2|Accountant|with", "Papers complete|0|all",
            "# Match", "Sales: books against GSTR-1|4|Accountant", "GSTR-1 against 3B, month by month|3|Accountant|with", "Input credit: books against 2B|5|Accountant|with", "Credit notes and advances|2|Accountant|with", "Reverse charge|2|Accountant|with", "Rates and HSN codes checked|3|Tax consultant|with", "List of differences|2|Tax consultant|all",
            "# Put right", "Ask vendors to file or correct|10|Accountant", "Reverse credit that isn't allowed|2|Tax consultant|with", "Work out tax and interest to pay|2|Tax consultant|all", "Pay by DRC-03|1|Accountant",
            "# File", "Prepare GSTR-9|4|Tax consultant", "Prepare GSTR-9C, if it applies|4|Tax consultant|with", "Finance head reviews|2|Finance head|all", "Return filed|0|Tax consultant", "Papers kept for the officer|1|Accountant"] }
    ];
    /** The lines of a plan as tasks: { title, level, dur, ms, who, after: [task numbers] } */
    function read(p) {
        var out = [], open = [], last = [], prev = null, start = [];   // open: tasks of this phase nobody waits for yet; last: those of the phase before
        p.t.forEach(function (l) {
            if (l.charAt(0) === "#") { if (open.length) last = open; open = []; prev = null; out.push({ title: l.slice(2), level: 1, phase: true, after: [] }); return; }
            var c = l.split("|"), rule = c[3] || "", t = { title: c[0], level: 2, dur: +c[1] || 0, ms: +c[1] === 0, who: c[2] || "", after: [] };
            if (t.ms && t.who === "all") { rule = "all"; t.who = ""; }
            if (!prev) t.after = last.slice(); else if (rule === "with") t.after = start.slice(); else if (rule === "all") t.after = open.slice(); else t.after = [prev.no];
            start = t.after; t.no = out.length; t.after.forEach(function (n) { var i = open.indexOf(n); if (i >= 0) open.splice(i, 1); }); open.push(t.no); out.push(t); prev = t;
        });
        return out;
    }
    PL.readyPlans = READY; PL.readReady = read;
    var group = "build", pick = null;
    function shut() { var w = $("plReady"); if (w && w.open) w.close(); }
    VK.on("readyPlans", function () {
        shut(); pick = null;
        VK.splitWindow({ id: "plReady", cls: "vks-win", icon: "folder-open", width: 940, title: "Ready plans", sub: "Pick one, set the start date, and change anything you like after.", tip: "The dates follow your own working days and holidays.",
            body: "<div class='plr-tabs' role='group' aria-label='Kind of project'>" + GROUPS.map(function (g) { return "<button type='button' data-plr-g='" + g[0] + "'><i class='fa fa-" + g[2] + "'></i> " + g[1] + "</button>"; }).join("") + "</div><div class='plr-cards' id='plrCards'></div><div id='plrSee' hidden></div>",
            foot: "<button type='button' class='vk-btn vk-btn-light' data-x>Close</button><button type='button' class='vk-btn vk-btn-primary' data-cmd='readyGo' id='plrGo' disabled><i class='fa fa-check'></i> Use this plan</button>" });
        $("plReady").addEventListener("click", function (e) {
            var b = e.target.closest("[data-plr-g]"); if (b) { group = b.getAttribute("data-plr-g"); pick = null; paint(); return; }
            b = e.target.closest("[data-plr]"); if (b) { pick = READY.filter(function (r) { return r.id === b.getAttribute("data-plr"); })[0]; paint(); }
        });
        paint();
    });
    function paint() {
        [].forEach.call($("plReady").querySelectorAll("[data-plr-g]"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-plr-g") === group ? "true" : "false"); });
        $("plrCards").innerHTML = READY.filter(function (r) { return r.g === group; }).map(function (r) {
            var t = read(r), n = t.filter(function (x) { return !x.phase; }).length;
            return "<button type='button' class='plr-card' data-plr='" + r.id + "' aria-pressed='" + (pick === r) + "'><b>" + esc(r.n) + "</b><span>" + esc(r.d) + "</span><small>" + n + " tasks · about " + Math.round(days(t) / 6) + " weeks</small></button>";
        }).join("");
        var see = $("plrSee"); $("plrGo").disabled = !pick; see.hidden = !pick; if (!pick) return;
        var old = $("plrStart") && $("plrStart").value, t = read(pick);
        see.innerHTML = "<div class='vks-cols'><label class='vk-field'>Project name<input type='text' id='plrName' maxlength='120' value='" + esc(pick.n) + "'></label><label class='vk-field'>Starts on<input type='date' id='plrStart' value='" + (old || PL.newStart()) + "'></label>" +
            "<label class='vk-field'>Where<select id='plrWhere'><option value='replace'>Instead of the tasks here now</option><option value='append'>Below the tasks here now</option></select></label></div>" +
            "<label class='vk-check'><input type='checkbox' id='plrWho' checked><span class='vk-check-box'></span><span class='vk-check-text'>Give tasks to roles, such as “" + esc(t.filter(function (x) { return x.who; })[0].who) + "”. Change them to real people later</span></label>" +
            "<div class='plr-list' tabindex='0' aria-label='Tasks in this plan'>" + t.map(function (x) { return x.phase ? "<b>" + esc(x.title) + "</b>" : "<div><span>" + (x.ms ? "<i class='fa fa-diamond'></i> " : "") + esc(x.title) + "</span><small>" + (x.ms ? "milestone" : x.dur + (x.dur === 1 ? " day" : " days")) + "</small></div>"; }).join("") + "</div>";
        $("plrWhere").value = plan.tasks.length > 6 || plan.tasks.some(function (x) { return x.progress === 100; }) ? "append" : "replace";
    }
    /** Working days from the first to the last task. */
    function days(t) { var end = {}, max = 0; t.forEach(function (x) { if (x.phase) return; var s = 0; x.after.forEach(function (n) { s = Math.max(s, end[n]); }); end[x.no] = s + x.dur; max = Math.max(max, end[x.no]); }); return max; }
    VK.on("readyGo", function () {
        if (!pick) return; var start = $("plrStart").value || PL.newStart(), who = $("plrWho").checked, name = $("plrName").value.trim() || pick.n, list = read(pick), made = [];
        PL.remember();
        if ($("plrWhere").value === "replace") { plan.tasks.length = 0; plan.sprints.length = 0; plan.start = start; plan.nextNum = 1; plan.baselineAt = null; var dt = $("docTitle"); if (dt && /^(untitled|$)/i.test(dt.value.trim())) { dt.value = name; dt.dispatchEvent(new Event("input", { bubbles: true })); dt.dispatchEvent(new Event("change", { bubbles: true })); } }
        if (!plan.tasks.length) plan.start = start;
        function mk(x) { var t = { id: PL.uid(), key: plan.key + "-" + plan.nextNum++, title: x.title, type: x.phase || x.level === 0 ? "epic" : "task", status: plan.columns[0].key, priority: "medium", owner: who && x.who || "", deps: [], comments: [], log: [], level: x.level, dur: x.ms ? 0 : x.dur || 1, milestone: !!x.ms, progress: 0, sched: "auto", notes: "", labels: "" }; PL.logOn(t, "came from the ready plan “" + pick.n + "”"); plan.tasks.push(t); return t; }
        var top = mk({ title: name, level: 0 });
        list.forEach(function (x, i) {
            made[i] = mk(x); if (x.phase) return; if (who && x.who && !PL.person(x.who)) plan.people.push({ name: x.who, kind: "work", maxUnits: 100, rate: 0 });
            x.after.forEach(function (n) { made[i].deps.push({ id: made[n].id, type: "FS", lag: 0 }); });
            if (!x.after.length && start !== plan.start) { made[i].cType = "snet"; made[i].cDate = start; }
        });
        PL.normalize(); PL.changed(); shut(); PL.setView("gantt"); PL.select([top.id]);
        VK.toast("The plan is in: " + list.filter(function (x) { return !x.phase; }).length + " tasks, finishing " + PL.nice(top.due, true) + ". Press Ctrl+Z to take it back.", "success");
    });
})();
