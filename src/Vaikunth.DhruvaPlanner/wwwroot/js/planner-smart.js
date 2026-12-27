/* Dhruva Planner · round 2, the smart side: fix the delay (tried on a copy first), finish odds (Monte Carlo),
   plan from a sentence, My work, the project change log, the timesheet and working offline. ES5 only. */
(function () {
    "use strict";
    var PL = window.PL, plan = PL.plan, $ = PL.$, esc = PL.esc, dn = PL.dn, ds = PL.ds, nice = PL.nice;
    function leaves() { return plan.tasks.filter(function (t) { return !t._sum; }); }
    function open(t) { return !PL.isDone(t) && !t._sum; }
    function wd(a, b) { return a > b ? PL.workBetween(b + 1, a) : -PL.workBetween(a + 1, b); }   // working days a is after b
    function baseEnd() { var e = null; plan.tasks.forEach(function (t) { if (t.bDue) e = e === null ? dn(t.bDue) : Math.max(e, dn(t.bDue)); }); return e; }

    // ================= fix the delay =================
    /** Runs fn on a copy of the plan and gives back the finish it leads to; the real plan is left as it was. */
    function trial(fn) {
        var keep = PL.content(), out = null;
        PL.sandbox = PL.sandbox || "trial";
        try { pullForward(); fn(); PL.schedule(); out = { end: PL.finishN, cost: PL.cost() }; }
        catch (e) { if (window.console) console.error(e); }
        PL.restore(keep); PL.schedule();
        if (PL.sandbox === "trial") PL.sandbox = null;
        return out;
    }
    /** A task that hasn't started and waits for others may start as soon as they let it (but not before today). */
    function pullForward() {
        var today = PL.newStart();
        plan.tasks.forEach(function (t) { if (!t._sum && t.sched === "auto" && !t.progress && !PL.isDone(t) && t.deps.length && dn(t.start) > dn(today)) t.start = today; });
    }
    function crit() { return leaves().filter(function (t) { return t._crit && open(t); }); }
    function ideas() {
        var list = [];
        // 0. close the gaps: tasks still sitting where an earlier, longer plan put them
        list.push({ key: "pull", icon: "compress", name: "Close the gaps", what: "Tasks that haven't started move up to start as soon as the work they wait for is done.", run: function () { } });
        // 1. fast-track: let the longest critical hand-offs overlap by half
        var fast = [];
        crit().forEach(function (t) {
            if (t.progress) return;
            t.deps.forEach(function (d) {
                var p = PL.byId(d.id); if (!p || p._sum || (d.type || "FS") !== "FS" || !p._crit || p.milestone || t.milestone) return;
                fast.push({ t: t, d: d, p: p, gain: Math.floor(Math.max(1, p.dur) / 2) });
            });
        });
        fast.sort(function (a, b) { return b.gain - a.gain; });
        fast = fast.filter(function (x) { return x.gain > 0; }).slice(0, 3);
        if (fast.length) list.push({ key: "fast", icon: "fast-forward", name: "Overlap hand-offs", what: fast.map(function (x) { return x.t.key + " starts when " + x.p.key + " is half done"; }).join("; ") + ". Some rework risk.", run: function () {
            fast.forEach(function (x) { var t = PL.byId(x.t.id); t.deps.forEach(function (d) { if (d.id === x.p.id) { d.type = "SS"; d.lag = x.gain; } }); PL.logOn(t, "now starts when " + x.p.key + " is half done (Fix the delay)"); });
        } });
        // 2. a helper on the longest critical task, from whoever has the most free hours
        var longest = crit().filter(function (t) { return !t.milestone && t.dur >= 3; }).sort(function (a, b) { return b.dur - a.dur; })[0];
        if (longest) {
            var L = PL.loads(longest._s, longest._f), best = null;
            PL.peopleNames().forEach(function (n) {
                if (n === longest.owner) return;
                var p = PL.person(n); if (p && p.kind && p.kind !== "work") return;
                var h = 0; if (L[n]) Object.keys(L[n]).forEach(function (k) { if (k.charAt(0) !== "t") h += L[n][k]; });
                if (!best || h < best.h) best = { n: n, h: h };
            });
            if (best) {
                var newDur = Math.max(1, Math.ceil(longest.dur * 0.6));
                list.push({ key: "help", icon: "user-plus", name: "Add a helper", what: best.n + " helps on " + longest.key + " (" + esc(longest.title) + "), so it takes " + newDur + " days instead of " + longest.dur + ". " + best.n + " has the most free time then.", run: function () {
                    var t = PL.byId(longest.id); t.dur = newDur; t.work = t.work != null ? t.work : null;
                    t.labels = t.labels ? t.labels + ", helper " + best.n : "helper " + best.n;
                    if (t.watchers && t.watchers.indexOf(best.n) < 0) t.watchers.push(best.n);
                    PL.logOn(t, best.n + " helps, so it takes " + newDur + " days (Fix the delay)");
                } });
            }
        }
        // 3. don't wait for low-priority work
        var low = crit().filter(function (t) { return t.priority === "low" && !t.milestone; });
        if (low.length) list.push({ key: "scope", icon: "scissors", name: "Don't wait for low-priority work", what: low.map(function (t) { return t.key; }).join(", ") + " still get done, but nothing waits for them any more.", run: function () {
            var ids = low.map(function (t) { return t.id; });
            plan.tasks.forEach(function (t) { var before = t.deps.length; t.deps = t.deps.filter(function (d) { return ids.indexOf(d.id) < 0; }); if (t.deps.length < before) PL.logOn(t, "no longer waits for low-priority work (Fix the delay)"); });
        } });
        // 4. work Saturdays
        if (!plan.calendar.week[6]) list.push({ key: "sat", icon: "calendar-plus-o", name: "Work on Saturdays", what: "Every Saturday becomes a working day for the whole project. Costs more and tires the team; use for a short push.", run: function () { plan.calendar.week[6] = true; } });
        else if (plan.calendar.altSat) list.push({ key: "sat2", icon: "calendar-plus-o", name: "Work the 2nd and 4th Saturdays", what: "The Saturdays that are off now become working days.", run: function () { plan.calendar.altSat = false; } });
        return list;
    }
    var lastIdeas = [];
    VK.on("replan", function () {
        if (PL.sandbox) { VK.toast("Keep or drop the What-if first, then try Fix the delay.", "warning"); return; }
        PL.schedule();
        var now = PL.finishN, target = baseEnd(), cost0 = PL.cost();
        lastIdeas = ideas().map(function (x) { var r = trial(x.run); x.end = r ? r.end : now; x.cost = r ? r.cost : cost0; x.gain = wd(now, x.end); return x; });
        var all = trial(function () { lastIdeas.forEach(function (x) { if (x.key !== "sat" && x.key !== "sat2") x.run(); }); });
        var late = target !== null ? wd(now, target) : null;
        var head = "<div class='pl-rp-head'><div><small>Finish now</small><b>" + nice(ds(now), true) + "</b></div>" +
            (target !== null ? "<div><small>Baseline finish</small><b>" + nice(ds(target), true) + "</b></div><div class='" + (late > 0 ? "c-crit" : "c-good") + "'><small>" + (late > 0 ? "Late by" : "On time") + "</small><b>" + (late > 0 ? late + " working day" + (late === 1 ? "" : "s") : "✓") + "</b></div>" : "<div class='vk-muted'><small>No baseline</small><b>Set one in the Project tab to see how late you are</b></div>") + "</div>";
        var rows = lastIdeas.map(function (x, i) {
            var good = x.gain > 0;
            return "<li class='pl-rp" + (good ? "" : " nogain") + "'><i class='fa fa-" + x.icon + "'></i><div><b>" + esc(x.name) + "</b><p>" + x.what + "</p></div>" +
                "<div class='pl-rp-num'><b class='" + (good ? "c-good" : "vk-muted") + "'>" + (good ? "−" + x.gain + " day" + (x.gain === 1 ? "" : "s") : "no change") + "</b><small>" + nice(ds(x.end), true) + (x.cost !== cost0 ? " · " + (x.cost > cost0 ? "+" : "−") + PL.rupees(Math.abs(x.cost - cost0)) : "") + "</small></div>" +
                "<button type='button' class='vk-btn" + (good ? " vk-btn-primary" : "") + "' data-rp='" + i + "'" + (good ? "" : " disabled") + ">Apply</button></li>";
        }).join("");
        var allGain = all ? wd(now, all.end) : 0;
        $("replanBody").innerHTML = head + "<ul class='pl-rp-list'>" + rows + "</ul>" +
            (allGain > 0 ? "<div class='pl-rp-all'><span>All of them except Saturdays: <b>" + nice(ds(all.end), true) + "</b> (−" + allGain + " days)" + (target !== null ? (all.end <= target ? ", <b class='c-good'>back on the baseline</b>." : ", still " + wd(all.end, target) + " days after the baseline.") : ".") + "</span><button type='button' class='vk-btn vk-btn-primary' data-rp='all'>Apply all</button></div>" : "") +
            "<p class='vk-muted pl-u-note'>Nothing changes until you press Apply. Ctrl+Z undoes it.</p>";
        $("replanDialog").showModal();
    });
    $("replanBody").addEventListener("click", function (e) {
        var b = e.target.closest("[data-rp]"); if (!b) return;
        var k = b.getAttribute("data-rp"), before = PL.finishN;
        PL.remember();
        pullForward();
        if (k === "all") lastIdeas.forEach(function (x) { if (x.key !== "sat" && x.key !== "sat2") x.run(); });
        else lastIdeas[+k].run();
        PL.changed();
        VK.closeDialog($("replanDialog"));
        var g = wd(before, PL.finishN);
        VK.toast(g > 0 ? "Done. The plan now finishes " + nice(ds(PL.finishN), true) + ", " + g + " working day" + (g === 1 ? "" : "s") + " sooner. Ctrl+Z undoes it." : "Applied. The finish didn't move.", g > 0 ? "success" : "info");
    });
    VK.on("closeReplan", function () { VK.closeDialog($("replanDialog")); });

    // ================= finish odds =================
    /** A task's length in one run: mostly a little over, sometimes much more; bugs and big unknowns spread wider. */
    function draw(t) {
        var lo = 0.85, mode = 1.05, hi = t.type === "bug" ? 1.9 : t.dur > 15 ? 1.8 : 1.5;
        if (t.progress) { hi = 1 + (hi - 1) * (1 - t.progress / 100); lo = 0.95; }
        var u = Math.random(), c = (mode - lo) / (hi - lo);
        return u < c ? lo + Math.sqrt(u * (hi - lo) * (mode - lo)) : hi - Math.sqrt((1 - u) * (hi - lo) * (hi - mode));
    }
    PL.odds = function (runs) {
        PL.schedule();
        var keep = PL.content(), ends = [];
        var base = {}; plan.tasks.forEach(function (t) { base[t.id] = { dur: t.dur, start: t.start, due: t.due }; });
        var lv = leaves().filter(function (t) { return open(t) && !t.milestone && t.sched === "auto"; });
        runs = runs || (lv.length > 400 ? 200 : lv.length > 150 ? 500 : 1000);
        try {
            for (var r = 0; r < runs; r++) {
                lv.forEach(function (t) { t.dur = Math.max(1, Math.round(base[t.id].dur * draw(t))); });
                PL.schedule();
                ends.push(PL.finishN);
                plan.tasks.forEach(function (t) { var b = base[t.id]; t.dur = b.dur; t.start = b.start; t.due = b.due; });
            }
        } finally { PL.restore(keep); PL.schedule(); }
        ends.sort(function (a, b) { return a - b; });
        function pct(p) { return ends[Math.min(ends.length - 1, Math.floor(ends.length * p))]; }
        return { ends: ends, p50: pct(0.5), p80: pct(0.8), p95: pct(0.95), runs: runs, chance: function (d) { var n = 0; ends.forEach(function (e) { if (e <= d) n++; }); return Math.round(n / ends.length * 100); } };
    };
    VK.on("odds", function () {
        if (!leaves().some(function (t) { return open(t) && !t.milestone; })) { VK.toast("Everything is done, so there's nothing to forecast."); return; }
        var o = PL.odds(), planned = PL.finishN, target = baseEnd();
        var lo = o.ends[0], hi = o.ends[o.ends.length - 1], span = Math.max(1, hi - lo), buckets = Math.min(30, span + 1), w = span / buckets, bins = [];
        for (var i = 0; i < buckets; i++) bins.push(0);
        o.ends.forEach(function (e) { bins[Math.min(buckets - 1, Math.floor((e - lo) / Math.max(w, 1e-9)))]++; });
        var max = Math.max.apply(null, bins), W = 640, H = 150, bw = W / buckets;
        function x(d) { return ((d - lo) / span) * W; }
        var svg = "<svg viewBox='0 0 " + W + " " + (H + 30) + "' class='pl-chart pl-odds-chart' role='img' aria-label='How often each finish date came up in " + o.runs + " runs'>" +
            bins.map(function (b, i) { var hh = b / max * H; return "<rect x='" + (i * bw + 1).toFixed(1) + "' y='" + (H - hh).toFixed(1) + "' width='" + Math.max(1, bw - 2).toFixed(1) + "' height='" + hh.toFixed(1) + "' class='" + (lo + (i + 1) * w <= o.p80 ? "in" : "out") + "'/>"; }).join("") +
            [["p50", o.p50, "50%"], ["p80", o.p80, "80%"], ["plan", planned, "Plan"]].concat(target !== null ? [["base", target, "Baseline"]] : []).map(function (m) {
                var xx = Math.max(0, Math.min(W, x(m[1])));
                return "<line x1='" + xx + "' x2='" + xx + "' y1='0' y2='" + H + "' class='m " + m[0] + "'/><text x='" + Math.min(W - 40, xx + 3) + "' y='" + (H + 14) + "' class='m " + m[0] + "'>" + m[2] + "</text>";
            }).join("") + "</svg>";
        function row(label, d, note) { return "<div><small>" + label + "</small><b>" + nice(ds(d), true) + "</b>" + (note ? "<span>" + note + "</span>" : "") + "</div>"; }
        $("oddsBody").innerHTML = "<div class='pl-odds-kpi'>" +
            row("The plan says", planned, o.chance(planned) + "% chance") +
            row("Even odds (P50)", o.p50, "") +
            row("Safe to promise (P80)", o.p80, "8 in 10 runs finish by then") +
            row("Worst case (P95)", o.p95, "") + "</div>" + svg +
            "<p class='pl-odds-say'>" + (o.chance(planned) < 40 ? "<i class='fa fa-exclamation-triangle c-crit'></i> The plan's date is optimistic: only " + o.chance(planned) + "% of runs make it. Promise <b>" + nice(ds(o.p80), true) + "</b>, or use <a href='#' data-cmd='replan'>Fix the delay</a>." : "<i class='fa fa-check-circle c-good'></i> The plan's date is reasonable (" + o.chance(planned) + "% of runs make it).") +
            (target !== null ? " The baseline date (" + nice(ds(target), true) + ") is met in " + o.chance(target) + "% of runs." : "") + "</p>" +
            "<p class='vk-muted pl-u-note'>Each of " + o.runs + " runs stretches every unfinished task by a random amount (bugs and long tasks more), then reschedules with your links and calendar. Your plan is not changed.</p>";
        PL.lastOdds = o;
        $("oddsDialog").showModal();
    });
    $("oddsBody").addEventListener("click", function (e) { var a = e.target.closest("[data-cmd='replan']"); if (a) { e.preventDefault(); VK.closeDialog($("oddsDialog")); VK.handlers.replan(); } });
    VK.on("closeOdds", function () { VK.closeDialog($("oddsDialog")); });

    // ================= plan from a sentence =================
    var KITS = [
        { re: /web|site|app|software|portal|crm|erp|system|platform|वेबसाइट|ऐप|सॉफ्टवेयर/i, name: "software", phases: [
            ["Discover", [["Talk to users and gather needs", 3], ["Write the scope and success measures", 2]]],
            ["Design", [["Sketch screens and flows", 4], ["Review designs with users", 2, "ms"]]],
            ["Build", [["Set up the project and environments", 2], ["Build the main features", 12], ["Build sign-in and settings", 5], ["Connect payments and mail", 4]]],
            ["Test", [["Test everything and fix bugs", 6], ["User acceptance testing", 3, "ms"]]],
            ["Launch", [["Prepare go-live and training", 2], ["Go live", 0]]]] },
        { re: /event|conference|wedding|summit|meet|launch party|seminar|कार्यक्रम|शादी|सम्मेलन/i, name: "event", phases: [
            ["Plan", [["Fix budget, date and guest count", 2], ["Book the venue", 3, "ms"]]],
            ["Arrange", [["Book caterers and decor", 4], ["Speakers or performers", 5], ["Send invitations", 2], ["Travel and stay for guests", 4]]],
            ["Promote", [["Posters, social media and mailers", 6]]],
            ["Run", [["Final walk-through", 1], ["Event day", 0]]],
            ["Close", [["Pay vendors and send thank-yous", 2]]]] },
        { re: /office|build|construct|fit.?out|interior|renovat|factory|shop|निर्माण|ऑफिस/i, name: "construction", phases: [
            ["Approvals", [["Survey and drawings", 5], ["Permits and approvals", 10, "ms"]]],
            ["Civil", [["Demolition and site prep", 4], ["Civil and masonry work", 12]]],
            ["Services", [["Electrical", 7], ["Plumbing and HVAC", 7], ["Network and security", 4]]],
            ["Finish", [["Flooring, paint and furniture", 10], ["Snag list and fixes", 4]]],
            ["Handover", [["Handover", 0]]]] },
        { re: /market|campaign|brand|promot|ad|sales|मार्केटिंग|प्रचार/i, name: "marketing", phases: [
            ["Plan", [["Goals, audience and budget", 2], ["Message and creative brief", 2, "ms"]]],
            ["Create", [["Design creatives", 6], ["Write copy and video scripts", 5], ["Landing page", 4]]],
            ["Run", [["Launch ads and posts", 1], ["Run the campaign", 15]]],
            ["Learn", [["Measure results and report", 3, "ms"]]]] },
        { re: /hire|recruit|hiring|भर्ती/i, name: "hiring", phases: [
            ["Prepare", [["Write the job description", 2], ["Post the job", 1]]],
            ["Screen", [["Screen applications", 5], ["First interviews", 5]]],
            ["Decide", [["Final interviews", 4], ["Offer accepted", 0]]],
            ["Join", [["Onboarding", 5]]]] }
    ];
    var GENERIC = { name: "general", phases: [["Start", [["Agree goals and scope", 3], ["Plan and assign the work", 2, "ms"]]], ["Do", [["First part of the work", 8], ["Second part of the work", 8], ["Review progress", 1, "ms"]]], ["Finish", [["Final checks", 3], ["Hand over", 0]]]] };
    var HI_NUM = { "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5, "छह": 6, "सात": 7, "आठ": 8, "नौ": 9, "दस": 10, "बारह": 12 };
    var EN_NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
    function num(s) { s = String(s || ""); if (/^\d+$/.test(s)) return +s; return EN_NUM[s.toLowerCase()] || HI_NUM[s] || null; }
    function parseSentence(text) {
        text = String(text || "").replace(/[०-९]/g, function (c) { return String(c.charCodeAt(0) - 0x966); });
        var NUMRX = "(\\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|दस|बारह)";
        var mDur = new RegExp(NUMRX + "\\s*(days?|weeks?|wks?|months?|mo|दिन|हफ्ते|हफ़्ते|सप्ताह|महीने|महीना)", "i").exec(text);
        var mPeople = new RegExp(NUMRX + "\\s*(people|persons?|members?|devs?|developers?|engineers?|folks|लोग|लोगों|सदस्य)", "i").exec(text);
        var days = null;
        if (mDur) {
            var n = num(mDur[1]), u = mDur[2].toLowerCase();
            days = /^d|दिन/.test(u) ? n : /^w|हफ|सप्ताह/.test(u) ? n * 5 : n * 21;
        }
        var kit = GENERIC;
        for (var i = 0; i < KITS.length; i++) if (KITS[i].re.test(text)) { kit = KITS[i]; break; }
        var name = text;
        if (mDur) name = name.replace(mDur[0], " ");
        if (mPeople) name = name.replace(mPeople[0], " ");
        name = name.replace(/\s(in|within|over|by|with|में|के|और)(?=\s|,|$)/gi, " ").split(/[,.;]/)[0].replace(/\s+/g, " ").trim();
        return { name: name ? name.charAt(0).toUpperCase() + name.slice(1, 80) : "New project", days: days ? Math.max(5, Math.min(days, 750)) : null, people: mPeople ? Math.max(1, Math.min(num(mPeople[1]) || 3, 30)) : null, kit: kit };
    }
    function buildFrom(p) {
        var base = 0; p.kit.phases.forEach(function (ph) { ph[1].forEach(function (x) { base += x[1]; }); });
        // phases follow each other; inside a phase the tasks split between the people
        var people = PL.peopleNames().filter(function (n) { var x = PL.person(n); return !x || !x.kind || x.kind === "work"; });
        var size = p.people || Math.max(1, Math.min(people.length, 4)) || 1;
        var team = people.slice(0, size); while (team.length < size) team.push("Team member " + (team.length + 1));
        var crunch = 0; p.kit.phases.forEach(function (ph) { var lens = ph[1].map(function (x) { return x[1]; }); crunch += size > 1 ? Math.max.apply(null, lens.concat([0])) + lens.reduce(function (a, b) { return a + b; }, 0) / size / 2 : lens.reduce(function (a, b) { return a + b; }, 0); });
        var scale = p.days ? p.days / Math.max(1, crunch) : 1;
        return { team: team, scale: scale, total: base };
    }
    function preview() {
        var p = parseSentence(getModernInputValue("#snText")), b = buildFrom(p), n = 0;
        p.kit.phases.forEach(function (ph) { n += ph[1].length; });
        $("snPreview").hidden = !getModernInputValue("#snText");
        $("snPreview").innerHTML = "<i class='fa fa-magic'></i><div><b>" + esc(p.name) + "</b>: " + (/^[aeiou]/.test(p.kit.name) ? "an " : "a ") + p.kit.name + " plan with " + p.kit.phases.length + " phases and " + n + " tasks" +
            (p.days ? ", fitted to about " + Math.round(p.days / 5) + " weeks" : "") + ", shared between " + b.team.length + " " + (b.team.length === 1 ? "person" : "people") + " (" + esc(b.team.join(", ")) + ")." +
            (!p.days ? " <span class='vk-muted'>Add how long, like “in 8 weeks”, to fit the dates.</span>" : "") + "</div>";
    }
    VK.on("sentencePlan", function () {
        setModernInputValue("#snText", "");
        setModernDatePickerWithLabelValue("#snStart", PL.dmy(PL.newStart()));
        PL.dd("#snMode", plan.tasks.length ? "append" : "replace");
        setModernCheckboxValue("#snSprints", true);
        $("snIdeas").innerHTML = ["Website launch in 8 weeks, 4 people", "Annual conference in 3 months, 5 people", "New office fit-out in 10 weeks, 6 people", "Diwali marketing campaign in 6 weeks, 3 people", "मोबाइल ऐप 12 हफ्ते में, 5 लोग"].map(function (s) { return "<button type='button' class='pl-chip' data-sn='" + esc(s) + "'>" + esc(s) + "</button>"; }).join("");
        $("snPreview").hidden = true;
        $("sentenceDialog").showModal();
    });
    $("snIdeas").addEventListener("click", function (e) { var b = e.target.closest("[data-sn]"); if (!b) return; setModernInputValue("#snText", b.getAttribute("data-sn")); preview(); });
    document.addEventListener("input", function (e) { if (e.target && e.target.id === "snText") preview(); });
    VK.on("sentenceGo", function () {
        var text = (getModernInputValue("#snText") || "").trim();
        if (text.length < 4) { VK.toast("Describe the project in a few words, for example: Website launch in 8 weeks, 4 people.", "warning"); return; }
        var p = parseSentence(text), b = buildFrom(p), start = PL.fromDmy(getModernDatePickerWithLabelValue("#snStart")) || PL.newStart();
        PL.remember();
        if (PL.ddv("#snMode") === "replace") { plan.tasks.length = 0; plan.sprints.length = 0; plan.start = start; plan.nextNum = 1; }
        if (!plan.tasks.length) plan.start = start;
        b.team.forEach(function (n) { if (!PL.person(n)) plan.people.push({ name: n, kind: "work", maxUnits: 100, rate: 0 }); });
        function mk(title, extra) {
            var t = { id: PL.uid(), key: plan.key + "-" + plan.nextNum++, title: title, type: "task", status: plan.columns[0].key, priority: "medium", owner: "", deps: [], comments: [], log: [], level: 0, dur: 1, progress: 0, sched: "auto", notes: "", labels: "", start: start };
            for (var k in extra) t[k] = extra[k];
            PL.logOn(t, "made by Plan from a sentence");
            plan.tasks.push(t); return t;
        }
        var top = mk(p.name, { type: "epic" }), prevEnd = [], who = 0, count = 0;
        p.kit.phases.forEach(function (ph) {
            var phase = mk(ph[0], { type: "epic", level: 1 }), ends = [];
            ph[1].forEach(function (x, i) {
                var ms = x[1] === 0, dur = ms ? 0 : Math.max(1, Math.round(x[1] * b.scale));
                var t = mk(x[0], { level: 2, type: ms ? "task" : (i === 0 ? "story" : "task"), milestone: ms, dur: dur, owner: ms ? "" : b.team[who++ % b.team.length], priority: i === 0 ? "high" : "medium" });
                // the first task of a phase waits for the last phase; with a team, the rest run alongside, else one after another
                var waits = i === 0 || b.team.length === 1 || ms ? (i === 0 ? prevEnd : [ends[ends.length - 1]]) : prevEnd;
                if (ms && ends.length) waits = ends.slice();
                (waits || []).forEach(function (w) { if (w) t.deps.push({ id: w.id, type: "FS", lag: 0 }); });
                if (x[2] === "ms") { var m = mk("Signed off: " + x[0].charAt(0).toLowerCase() + x[0].slice(1), { level: 2, milestone: true, dur: 0, billable: true }); m.deps.push({ id: t.id, type: "FS", lag: 0 }); ends.push(m); }
                else ends.push(t);
                count++;
            });
            prevEnd = ends;
        });
        PL.changed();
        var finish = PL.byId(top.id)._f;
        if (getModernCheckboxValue("#snSprints")) {
            var s = dn(start), n = plan.sprints.length;
            while (s <= finish && n < 40) {
                var e = PL.addWork(PL.onWork(s), 9);
                plan.sprints.push({ id: PL.uid("s"), name: "Sprint " + (++n), start: ds(PL.onWork(s)), end: ds(e), state: "planned", goal: "", burn: {} });
                s = e + 1;
            }
            leaves().forEach(function (t) { if (t.milestone || t.sprint) return; var sp = plan.sprints.filter(function (x) { return dn(x.start) <= t._s && dn(x.end) >= t._s; })[0]; if (sp) t.sprint = sp.id; });
            PL.changed();
        }
        VK.closeDialog($("sentenceDialog"));
        PL.setView("gantt");
        PL.select([top.id]);
        VK.toast("Your plan is ready: " + count + " tasks in " + p.kit.phases.length + " phases, finishing " + nice(ds(finish), true) + (p.days ? " (asked: about " + Math.round(p.days / 5) + " weeks)" : "") + ". Rename, move or delete anything; Ctrl+Z takes it all back.", "success");
    });

    // ================= My work =================
    function drawMine() {
        if (PL.view !== "mywork") return;
        var me = VK.me || "", today = PL.todayN(), wEnd = today + 7 - ((new Date(today * PL.DAY).getUTCDay() + 6) % 7) - 1;
        var mine = leaves().filter(function (t) { return t.owner === me && !t.milestone; });
        var late = mine.filter(function (t) { return open(t) && PL.isLate(t); });
        var now = mine.filter(function (t) { return open(t) && !PL.isLate(t) && t._s <= today; });
        var week = mine.filter(function (t) { return open(t) && t._s > today && t._s <= wEnd; });
        var blocked = mine.filter(function (t) { return open(t) && t.deps.some(function (d) { var p = PL.byId(d.id); return p && !PL.isDone(p); }) && t._s <= wEnd + 7; });
        var waitingOnMe = leaves().filter(function (t) { return open(t) && t.owner !== me && t.deps.some(function (d) { var p = PL.byId(d.id); return p && p.owner === me && !PL.isDone(p); }); });
        var watching = leaves().filter(function (t) { return open(t) && (t.watchers || []).indexOf(me) >= 0; });
        var doneWeek = mine.filter(function (t) { return PL.isDone(t) && (t.log || []).some(function (l) { return Date.parse(l.at) > Date.now() - 7 * 864e5; }); });
        var hours = 0; leaves().forEach(function (t) { (t.worklog || []).forEach(function (w) { if (w.by === me && dn(w.d) > today - 7) hours += +w.hours || 0; }); });
        function card(t, why) {
            return "<li data-id='" + esc(t.id) + "'>" + PL.typeIcon(t) + "<span class='pl-key'>" + esc(t.key) + "</span><span class='pl-bl-title'>" + esc(t.title) + "</span>" +
                (why ? "<small class='pl-mw-why'>" + why + "</small>" : "") + "<span class='pl-status s-" + esc(t.status) + "'>" + esc(PL.colName(t.status)) + "</span>" +
                "<span class='pl-mw-btns'><button type='button' class='pl-icon-btn' data-mw-time='" + esc(t.id) + "' title='Log time' aria-label='Log time on " + esc(t.key) + "'><i class='fa fa-clock-o'></i></button>" +
                (PL.isDone(t) ? "" : "<button type='button' class='pl-icon-btn' data-mw-done='" + esc(t.id) + "' title='Mark done' aria-label='Mark " + esc(t.key) + " done'><i class='fa fa-check'></i></button>") + "</span></li>";
        }
        function box(icon, title, list, why, empty, cls) {
            return "<section class='pl-rcard pl-mw " + (cls || "") + "'><h3><i class='fa fa-" + icon + "'></i> " + title + " <small>" + list.length + "</small></h3>" +
                (list.length ? "<ul class='pl-rel-list'>" + list.slice(0, 15).map(function (t) { return card(t, why(t)); }).join("") + "</ul>" : "<p class='vk-muted'>" + empty + "</p>") + "</section>";
        }
        var hello = new Date().getHours() < 12 ? "Good morning" : new Date().getHours() < 17 ? "Good afternoon" : "Good evening";
        $("myView").innerHTML = "<div class='pl-res-top'><div><h2>" + hello + (me ? ", " + esc(me.split(" ")[0]) : "") + "</h2><p class='vk-muted'>" +
            (late.length ? "<b class='c-crit'>" + late.length + " of your tasks " + (late.length === 1 ? "is" : "are") + " late.</b> " : "Nothing of yours is late. ") +
            now.length + " to work on now, " + week.length + " starting this week · " + Math.round(hours * 10) / 10 + " h logged in the last 7 days.</p></div></div>" +
            "<div class='pl-mw-grid'>" +
            box("exclamation-circle", "Late", late, function (t) { return "was due " + nice(t.due); }, "None. Well done.", "late") +
            box("play-circle", "Work on now", now, function (t) { return "finish by " + nice(t.due) + (t._crit ? " · critical" : ""); }, "Nothing running today.") +
            box("calendar", "Coming this week", week, function (t) { return "starts " + nice(t.start); }, "Nothing new this week.") +
            box("hourglass-half", "People waiting on you", waitingOnMe, function (t) { return (t.owner || "Someone") + " can't start until you finish"; }, "Nobody is waiting on you.") +
            box("pause-circle", "You're waiting on", blocked, function (t) { var p = t.deps.map(function (d) { return PL.byId(d.id); }).filter(function (p) { return p && !PL.isDone(p); })[0]; return p ? "waits for " + p.key + (p.owner ? " (" + p.owner + ")" : "") : ""; }, "Nothing is holding you up.") +
            box("eye", "Watching", watching, function (t) { return t.owner ? t.owner : "no owner"; }, "Press Watch on an issue to follow it here.") +
            box("check-circle", "Done this week", doneWeek, function () { return ""; }, "Finish something and it shows here.", "done") +
            "</div>";
    }
    PL.addView("mywork", "My work");
    PL.onDraw(drawMine);
    $("myView").addEventListener("click", function (e) {
        var b;
        if ((b = e.target.closest("[data-mw-done]"))) {
            var t = PL.byId(b.getAttribute("data-mw-done")), from = t.status;
            if (PL.canMove.some(function (fn) { var m = fn(t, PL.doneKey()); if (m) VK.toast(m, "warning"); return m; })) return;
            PL.remember(); t.status = PL.doneKey(); PL.syncStatus(t, "status"); PL.logOn(t, "marked done from My work"); PL.fire("status", t, from); PL.changed();
            VK.toast(t.key + " done. Nice work!", "success"); return;
        }
        if ((b = e.target.closest("[data-mw-time]"))) { PL.select([b.getAttribute("data-mw-time")]); VK.handlers.logTime(); return; }
        if ((b = e.target.closest("li[data-id]"))) PL.showDetails(b.getAttribute("data-id"));
    });

    // ================= the change log =================
    var chgWho = "";
    function allChanges() {
        var out = [];
        plan.tasks.forEach(function (t) { (t.log || []).forEach(function (l) { out.push({ at: l.at, by: l.by, text: l.text, t: t }); }); (t.comments || []).forEach(function (c) { out.push({ at: c.at, by: c.by, text: "commented: " + c.text, t: t }); }); });
        return out.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    }
    function drawChanges() {
        if (PL.view !== "changes") return;
        var all = allChanges(), who = {};
        all.forEach(function (c) { who[c.by] = (who[c.by] || 0) + 1; });
        var list = chgWho ? all.filter(function (c) { return c.by === chgWho; }) : all, day = "";
        $("chgView").innerHTML = "<div class='pl-res-top'><div><h2>Change log</h2><p class='vk-muted'>Every change to every task: who did what, and when. It can't be edited, only read.</p></div><span class='vk-fill'></span>" +
            "<button type='button' class='vk-btn' data-chg-csv><i class='fa fa-download'></i> Download (CSV)</button></div>" +
            "<div class='pl-chg-who'><button type='button' class='pl-chip" + (chgWho ? "" : " on") + "' data-chg-who=''>Everyone · " + all.length + "</button>" +
            Object.keys(who).sort().map(function (n) { return "<button type='button' class='pl-chip" + (chgWho === n ? " on" : "") + "' data-chg-who='" + esc(n) + "'>" + esc(n) + " · " + who[n] + "</button>"; }).join("") + "</div>" +
            (list.length ? "<ol class='pl-chg'>" + list.slice(0, 400).map(function (c) {
                var d = new Date(c.at), k = d.toDateString(), head = "";
                if (k !== day) { day = k; head = "<li class='pl-chg-day'>" + d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + "</li>"; }
                return head + "<li data-id='" + esc(c.t.id) + "'><time>" + d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) + "</time>" + PL.avatar(c.by, "sm") + "<span><b>" + esc(c.by) + "</b> " + esc(c.text) + " <a href='#'><span class='pl-key'>" + esc(c.t.key) + "</span>" + esc(c.t.title) + "</a></span></li>";
            }).join("") + "</ol>" + (list.length > 400 ? "<p class='vk-muted'>Showing the newest 400. Download the CSV for all " + list.length + ".</p>" : "") : "<p class='vk-empty'>No changes yet.</p>");
    }
    PL.addView("changes", "Change log");
    PL.onDraw(drawChanges);
    function csv(rows) { return "\ufeff" + rows.map(function (r) { return r.map(function (v) { v = String(v == null ? "" : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(","); }).join("\r\n"); }
    function title() { return (($("docTitle") || {}).value || "Plan").replace(/[\\/:*?"<>|]/g, "").trim() || "Plan"; }
    $("chgView").addEventListener("click", function (e) {
        var b;
        if ((b = e.target.closest("[data-chg-who]"))) { chgWho = b.getAttribute("data-chg-who"); drawChanges(); return; }
        if (e.target.closest("[data-chg-csv]")) {
            var rows = [["When", "Who", "Task", "Title", "What"]].concat(allChanges().map(function (c) { return [c.at, c.by, c.t.key, c.t.title, c.text]; }));
            VK.download(new Blob([csv(rows)], { type: "text/csv" }), title() + " - change log.csv"); return;
        }
        if ((b = e.target.closest("li[data-id]"))) { e.preventDefault(); PL.showDetails(b.getAttribute("data-id")); }
    });

    // ================= timesheet =================
    var tsFrom = null;
    function drawSheet() {
        if (PL.view !== "timesheet") return;
        if (tsFrom === null) tsFrom = PL.todayN() - ((new Date(PL.todayN() * PL.DAY).getUTCDay() + 6) % 7);
        var days = []; for (var d = tsFrom; d < tsFrom + 7; d++) days.push(d);
        var H = {}, tasksBy = {}, est = 0, logged = 0;
        leaves().forEach(function (t) {
            if (t.estimate) est += t.estimate;
            (t.worklog || []).forEach(function (w) {
                logged += +w.hours || 0;
                var k = dn(w.d); if (k < tsFrom || k >= tsFrom + 7) return;
                H[w.by] = H[w.by] || {}; H[w.by][k] = (H[w.by][k] || 0) + (+w.hours || 0);
                (tasksBy[w.by + k] = tasksBy[w.by + k] || []).push(t.key + " " + w.hours + "h");
            });
        });
        var names = Object.keys(H).sort(), colTot = {};
        var body = names.map(function (n) {
            var tot = 0;
            return "<tr><th class='pl-u-name'>" + PL.avatar(n, "sm") + " " + esc(n) + "</th>" + days.map(function (d) {
                var h = H[n][d] || 0; tot += h; colTot[d] = (colTot[d] || 0) + h;
                return "<td class='" + (h > plan.calendar.hours + 0.01 ? "hi" : h ? "ok" : "") + (PL.isWork(d) ? "" : " off") + "' title='" + esc((tasksBy[n + d] || []).join(", ")) + "'>" + (h ? Math.round(h * 10) / 10 : "") + "</td>";
            }).join("") + "<td class='tot'>" + Math.round(tot * 10) / 10 + " h</td></tr>";
        }).join("");
        var foot = "<tr class='pl-ts-foot'><th>Total</th>" + days.map(function (d) { return "<td>" + (colTot[d] ? Math.round(colTot[d] * 10) / 10 : "") + "</td>"; }).join("") + "<td class='tot'>" + Math.round(days.reduce(function (s, d) { return s + (colTot[d] || 0); }, 0) * 10) / 10 + " h</td></tr>";
        $("tsView").innerHTML = "<div class='pl-u-top'><button type='button' class='vk-btn' data-ts='-7' aria-label='A week earlier'><i class='fa fa-angle-left'></i></button><b>" + nice(ds(tsFrom)) + " → " + nice(ds(tsFrom + 6), true) + "</b>" +
            "<button type='button' class='vk-btn' data-ts='7' aria-label='A week later'><i class='fa fa-angle-right'></i></button><button type='button' class='vk-btn' data-ts='0'>This week</button><span class='vk-fill'></span>" +
            "<button type='button' class='vk-btn vk-btn-primary' data-cmd='logTime'><i class='fa fa-clock-o'></i> Log time</button><button type='button' class='vk-btn' data-ts-csv><i class='fa fa-download'></i> Download (CSV)</button></div>" +
            "<div class='pl-kpis pl-ts-kpis'><div><b>" + Math.round(logged) + " h</b><span>logged on the project</span></div><div><b>" + Math.round(est) + " h</b><span>estimated</span></div><div><b>" + (est ? Math.round(logged / est * 100) + "%" : "-") + "</b><span>of the estimate used</span></div></div>" +
            (names.length ? "<div class='pl-u-wrap'><table class='pl-u pl-ts'><tr><th class='pl-u-name'>Person</th>" + days.map(function (d) { var dt = new Date(d * PL.DAY); return "<th class='" + (PL.isWork(d) ? "" : "off") + "'>" + PL.WD[dt.getUTCDay()] + "<b>" + dt.getUTCDate() + "</b></th>"; }).join("") + "<th>Total</th></tr>" + body + foot + "</table></div>"
                : "<p class='vk-empty'>No time logged this week. Click a task and press Log time (Smart tab).</p>");
    }
    PL.addView("timesheet", "Timesheet");
    PL.onDraw(drawSheet);
    $("tsView").addEventListener("click", function (e) {
        var b;
        if ((b = e.target.closest("[data-ts]"))) { var k = +b.getAttribute("data-ts"); tsFrom = k === 0 ? null : tsFrom + k; drawSheet(); return; }
        if (e.target.closest("[data-ts-csv]")) {
            var rows = [["Date", "Person", "Task", "Title", "Hours", "Note"]];
            leaves().forEach(function (t) { (t.worklog || []).forEach(function (w) { rows.push([w.d, w.by, t.key, t.title, w.hours, w.note || ""]); }); });
            rows = [rows[0]].concat(rows.slice(1).sort(function (a, b) { return a[0] < b[0] ? -1 : 1; }));
            VK.download(new Blob([csv(rows)], { type: "text/csv" }), title() + " - timesheet.csv");
        }
    });

    // ================= working offline =================
    var KEY = "vk-planner-offline-" + (VK.docId || "new");
    function keepLocal() {
        if (PL.sandbox) return;
        try { localStorage.setItem(KEY, JSON.stringify({ at: new Date().toISOString(), content: PL.content() })); } catch (e) { }
    }
    var changed1 = PL.changed;
    PL.changed = function (noSnap) { changed1(noSnap); keepLocal(); };
    var save0 = VK.save;
    VK.save = function (content) {
        var p = save0(content);
        return p && p.then ? p.then(function (res) { if (res && res.ok) { try { localStorage.removeItem(KEY); if (res.id) KEY = "vk-planner-offline-" + res.id; } catch (e) { } } return res; }) : p;
    };
    function bar() {
        var off = navigator.onLine === false;
        $("offlineBar").hidden = !off && !pending;
        if (off) $("offlineText").innerHTML = "You're offline. Keep working: changes are kept on this computer and saved when you're back.";
    }
    var pending = null;
    try { pending = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { pending = null; }
    if (pending && pending.content && pending.content !== PL.content() && (!VK.docModified || pending.at > VK.docModified)) {
        $("offlineText").innerHTML = "Changes from " + esc(new Date(pending.at).toLocaleString()) + " weren't saved (you were offline or the page closed). " +
            "<button type='button' class='vk-btn vk-btn-primary' data-off='restore'>Bring them back</button><button type='button' class='vk-btn' data-off='drop'>Throw them away</button>";
        bar();
    } else { pending = null; try { localStorage.removeItem(KEY); } catch (e) { } }
    $("offlineBar").addEventListener("click", function (e) {
        var b = e.target.closest("[data-off]"); if (!b) return;
        if (b.getAttribute("data-off") === "restore") { PL.remember(); PL.restore(pending.content); PL.changed(); VK.toast("Your unsaved changes are back and being saved.", "success"); }
        else { try { localStorage.removeItem(KEY); } catch (x) { } VK.toast("Thrown away."); }
        pending = null; bar();
    });
    window.addEventListener("offline", function () { bar(); VK.toast("You're offline. Keep working; Dhruva saves when you're back.", "warning"); });
    window.addEventListener("online", function () {
        bar();
        var s = null; try { s = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { }
        if (s) { VK.save(PL.content()); VK.toast("You're back online. Your changes are being saved.", "success"); }
        if (PL.flushAlerts) PL.flushAlerts();
    });
    bar();
})();
