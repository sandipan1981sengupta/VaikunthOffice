/* Dhruva Planner · core: the plan's data, working-day calendar, the scheduler (links, summary roll-up, critical path),
   issue keys, undo and saving. Every other planner file uses window.PL.
   The file on the server is JSON (PlannerContent): { description, start, end, statusDate, key, nextNum, baselineAt,
   columns, tasks, sprints, people, calendar }. Dates are "yyyy-mm-dd". ES5 only (the bundle is minified by NUglify). */
(function () {
    "use strict";
    var PL = window.PL = window.PL || {};
    var $ = PL.$ = function (id) { return document.getElementById(id); };

    // ---------- small helpers ----------
    var DAY = PL.DAY = 864e5;
    var MON = PL.MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    var WD = PL.WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    function dn(s) { return s ? Math.round(Date.parse(String(s).slice(0, 10) + "T00:00:00Z") / DAY) : null; }
    function ds(n) { return new Date(n * DAY).toISOString().slice(0, 10); }
    function todayN() { var d = new Date(); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); }
    function nice(s, year) { if (!s) return ""; var d = new Date(dn(s) * DAY); return d.getUTCDate() + " " + MON[d.getUTCMonth()] + (year ? " " + d.getUTCFullYear() : ""); }
    function dmy(s) { if (!s) return ""; var p = String(s).slice(0, 10).split("-"); return p[2] + "-" + p[1] + "-" + p[0]; }
    function fromDmy(s) { var m = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(String(s || "").trim()); if (!m) return null; return m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2); }
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function initials(n) { var p = String(n || "").trim().split(/\s+/); return (((p[0] || "")[0] || "") + ((p.length > 1 ? p[p.length - 1][0] : "") || "")).toUpperCase(); }
    function tone(n) { var h = 0; String(n || "").split("").forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) | 0; }); return Math.abs(h) % 6; }
    var uidN = 0;   // a running number: a big import makes thousands of ids in the same millisecond
    function uid(p) { return (p || "t") + Date.now().toString(36) + (uidN++).toString(36) + "x" + Math.floor(Math.random() * 46656).toString(36); }
    function rupees(n) {
        n = Math.round(n || 0);
        if (n >= 1e7) return "₹" + (n / 1e7).toFixed(2).replace(/\.?0+$/, "") + " Cr";
        if (n >= 1e5) return "₹" + (n / 1e5).toFixed(2).replace(/\.?0+$/, "") + " L";
        return "₹" + n.toLocaleString("en-IN");
    }
    PL.dn = dn; PL.ds = ds; PL.todayN = todayN; PL.nice = nice; PL.dmy = dmy; PL.fromDmy = fromDmy; PL.esc = esc;
    PL.initials = initials; PL.tone = tone; PL.uid = uid; PL.rupees = rupees;

    // ---------- the plan ----------
    var plan = {};
    try { plan = JSON.parse($("docData").textContent || "{}"); } catch (e) { plan = {}; }
    PL.plan = plan;

    PL.TYPES = { epic: "Epic", story: "Story", task: "Task", bug: "Bug", subtask: "Sub-task" };
    PL.PRI = { high: "High", medium: "Medium", low: "Low" };
    PL.DEPS = { FS: "Finish → start", SS: "Start → start", FF: "Finish → finish", SF: "Start → finish" };

    /** Fills in anything an older file (or an import) leaves out, so every task has the same shape. */
    function normalize() {
        plan.columns = plan.columns && plan.columns.length ? plan.columns : [{ key: "todo", name: "To do" }, { key: "doing", name: "In progress" }, { key: "review", name: "Review" }, { key: "done", name: "Done" }];
        plan.tasks = plan.tasks || [];
        plan.sprints = plan.sprints || [];
        plan.people = plan.people || [];
        plan.description = plan.description || "";
        plan.key = (plan.key || "PRJ").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) || "PRJ";
        var cal = plan.calendar = plan.calendar || {};
        if (!cal.week || cal.week.length !== 7) cal.week = [false, true, true, true, true, true, true];
        if (cal.altSat == null) cal.altSat = true;
        cal.hours = cal.hours || 8;
        cal.holidays = cal.holidays || [];
        plan.calendars = plan.calendars || [];
        plan.calendars.forEach(function (c) { if (!c.week || c.week.length !== 7) c.week = cal.week.slice(); c.holidays = c.holidays || []; c.hours = c.hours || cal.hours; });
        var maxNum = 0;
        plan.tasks.forEach(function (t) {
            var m = /-(\d+)$/.exec(t.key || ""); if (m) maxNum = Math.max(maxNum, +m[1]);
        });
        plan.nextNum = Math.max(plan.nextNum || 1, maxNum + 1);
        var ids = {};
        plan.tasks.forEach(function (t) { if (t.id && ids[t.id]) t.id = uid(); ids[t.id] = 1; });   // two tasks must never share an id
        plan.tasks.forEach(function (t) {
            if (!t.id) t.id = uid();
            ["start", "due", "bStart", "bDue", "cDate", "deadline", "aStart", "aFinish"].forEach(function (k) { if (t[k] && isNaN(dn(t[k]))) t[k] = null; });
            if (!t.key) t.key = plan.key + "-" + plan.nextNum++;
            t.title = t.title || "Untitled task";
            t.type = PL.TYPES[t.type] ? t.type : "task";
            t.status = t.status || plan.columns[0].key;
            t.priority = t.priority || "medium";
            t.owner = t.owner || "";
            t.level = Math.max(0, t.level | 0);
            t.deps = t.deps || [];
            t.comments = t.comments || [];
            t.log = t.log || [];
            t.labels = t.labels || "";
            t.notes = t.notes || "";
            t.progress = Math.max(0, Math.min(100, t.progress | 0));
            if (t.sched !== "manual") t.sched = "auto";
            if (t.milestone) t.dur = 0;
            else if (t.dur == null || t.dur < 1) t.dur = t.start && t.due ? Math.max(1, PL.workBetween(dn(t.start), dn(t.due))) : 1;
        });
        // the first task can't be deeper than level 0, and each task at most one deeper than the one above
        var prev = -1;
        plan.tasks.forEach(function (t) { if (t.level > prev + 1) t.level = prev + 1; prev = t.level; });
    }

    // ---------- working days ----------
    var holi = {};
    function buildHolidays() { (plan.calendars || []).forEach(function (c) { delete c._h; }); holi = {}; plan.calendar.holidays.forEach(function (h) { holi[dn(h.d)] = h.name || "Holiday"; }); }
    /** Is day number n a working day? */
    function isWork(n) {
        var c = plan.calendar, wd = ((n + 4) % 7 + 7) % 7;   // day 0 (1 Jan 1970) was a Thursday
        if (!c.week[wd]) return false;
        if (holi[n]) return false;
        if (wd === 6 && c.altSat) { var k = Math.ceil(new Date(n * DAY).getUTCDate() / 7); if (k === 2 || k === 4) return false; }
        return true;
    }
    function whyOff(n) {
        if (holi[n]) return holi[n];
        var d = new Date(n * DAY), wd = d.getUTCDay();
        if (!plan.calendar.week[wd]) return WD[wd] + " off";
        return wd === 6 ? "Alternate Saturday off" : "Off";
    }
    /** The first working day on or after n. */
    function onWork(n) { var g = 0; while (!isWork(n) && g++ < 400) n++; return n; }
    function onWorkBack(n) { var g = 0; while (!isWork(n) && g++ < 400) n--; return n; }
    /** Move k working days from working day n (k may be negative). */
    function addWork(n, k) {
        n = k >= 0 ? onWork(n) : onWorkBack(n);
        var step = k >= 0 ? 1 : -1, g = 0;
        while (k !== 0 && g++ < 20000) { n += step; if (isWork(n)) k -= step; }
        return n;
    }
    /** Working days from a to b, both counted (a ≤ b). */
    function workBetween(a, b) {
        if (a == null || b == null) return 0;
        if (b < a) return 0;
        var c = 0, g = 0;
        for (var n = a; n <= b && g++ < 20000; n++) if (isWork(n)) c++;
        return c;
    }
    /** Another calendar (for one person or one task): its own week, alternate Saturdays and days off. */
    function calById(id) { if (!id) return null; for (var i = 0; i < (plan.calendars || []).length; i++) if (plan.calendars[i].id === id) return plan.calendars[i]; return null; }
    function isWorkCal(c, n) {
        if (!c) return isWork(n);
        if (!c._h) { c._h = {}; c.holidays.forEach(function (h) { c._h[dn(h.d)] = h.name || "Day off"; }); }
        var d = new Date(n * DAY), wd = d.getUTCDay();
        if (!c.week[wd] || c._h[n]) return false;
        if (c.useProjectHolidays !== false && holi[n]) return false;
        if (wd === 6 && c.altSat) { var k = Math.ceil(d.getUTCDate() / 7); if (k === 2 || k === 4) return false; }
        return true;
    }
    /** The calendar a task follows: its own, else its owner's, else the project's. */
    function calOf(t) {
        var c = calById(t.cal); if (c) return c;
        var p = t.owner && PL.person ? PL.person(t.owner) : null;
        return p ? calById(p.cal) : null;
    }
    /** Working-day maths for one task: its calendar, elapsed days (every day counts) and pauses (split tasks). */
    function dayRules(t) {
        var cal = calOf(t), P = (t.pauses || []).map(function (p) { return [dn(p.s), dn(p.e)]; });
        function w(n) {
            for (var i = 0; i < P.length; i++) if (n >= P[i][0] && n <= P[i][1]) return false;
            return t.elapsed ? true : isWorkCal(cal, n);
        }
        function on(n) { var g = 0; while (!w(n) && g++ < 800) n++; return n; }
        function back(n) { var g = 0; while (!w(n) && g++ < 800) n--; return n; }
        function add(n, k) { n = k >= 0 ? on(n) : back(n); var st = k >= 0 ? 1 : -1, g = 0; while (k !== 0 && g++ < 20000) { n += st; if (w(n)) k -= st; } return n; }
        function between(a, b) { if (a == null || b == null || b < a) return 0; var c = 0, g = 0; for (var n = a; n <= b && g++ < 20000; n++) if (w(n)) c++; return c; }
        return { w: w, on: on, add: add, between: between, cal: cal };
    }
    /** Everyone on a task: the assign list, or the owner at the task's time given. */
    function team(t) {
        if (t.assign && t.assign.length) return t.assign;
        return t.owner ? [{ name: t.owner, units: t.units > 0 ? t.units : 100 }] : [];
    }
    PL.team = team;
    /** How work spreads over a task's days: weight for position p (0 = first day, 1 = last). */
    PL.CONTOURS = { flat: "Even", back: "More at the end", front: "More at the start", bell: "Most in the middle", turtle: "Gently in the middle", early: "Peak early", late: "Peak late" };
    function shape(c, p) {
        if (c === "back") return 0.2 + p; if (c === "front") return 1.2 - p;
        if (c === "bell") return 0.35 + 0.65 * Math.sin(Math.PI * p);
        if (c === "turtle") return 0.6 + 0.4 * Math.sin(Math.PI * p);
        if (c === "early") return 0.2 + Math.max(0, 1 - Math.abs(p - 0.25) * 2.2);
        if (c === "late") return 0.2 + Math.max(0, 1 - Math.abs(p - 0.75) * 2.2);
        return 1;
    }
    /** "2", "2d", "-1", "3ed", "50%" → { lag, unit }; null when it can't be read. */
    PL.parseLag = function (v) {
        var m = /^\s*([+\-−]?\s*\d{1,4})\s*(d|days?|ed|edays?|%|w|wk|weeks?)?\s*$/i.exec(String(v == null ? "" : v));
        if (String(v == null ? "" : v).trim() === "") return { lag: 0, unit: "d" };
        if (!m) return null;
        var n = parseInt(m[1].replace(/[\s−]/g, function (c) { return c === "−" ? "-" : ""; }), 10), u = (m[2] || "d").toLowerCase();
        if (u.charAt(0) === "w") return { lag: n * 5, unit: "d" };
        return { lag: n, unit: u === "%" ? "%" : u.indexOf("ed") === 0 ? "ed" : "d" };
    };
    PL.lagText = function (n, unit) { return unit === "%" ? n + "%" : unit === "ed" ? n + " calendar day" + (n === 1 ? "" : "s") : n + " day" + (n === 1 ? "" : "s"); };
    PL.calById = calById; PL.isWorkCal = isWorkCal; PL.calOf = calOf; PL.dayRules = dayRules;
    PL.CONSTRAINTS = { "": "As soon as possible", alap: "As late as possible", snet: "Start no earlier than", snlt: "Start no later than", fnet: "Finish no earlier than", fnlt: "Finish no later than", mso: "Must start on", mfo: "Must finish on" };
    PL.isWork = isWork; PL.whyOff = whyOff; PL.onWork = onWork; PL.addWork = addWork; PL.workBetween = workBetween; PL.buildHolidays = buildHolidays;

    // India's central government gazetted holidays (DoPT list for 2027)
    PL.INDIA_2027 = [
        ["2027-01-26", "Republic Day"], ["2027-03-10", "Id-ul-Fitr"], ["2027-03-23", "Holi"], ["2027-03-26", "Good Friday"],
        ["2027-04-15", "Ram Navami"], ["2027-04-19", "Mahavir Jayanti"], ["2027-05-17", "Id-ul-Zuha (Bakrid)"], ["2027-05-20", "Buddha Purnima"],
        ["2027-06-16", "Muharram"], ["2027-08-15", "Independence Day / Milad-un-Nabi"], ["2027-08-25", "Janmashtami"],
        ["2027-10-02", "Gandhi Jayanti"], ["2027-10-09", "Dussehra"], ["2027-10-29", "Diwali"], ["2027-11-14", "Guru Nanak Jayanti"], ["2027-12-25", "Christmas"]
    ];

    // ---------- the task tree ----------
    // Where each task sits, remembered so big plans don't search the whole list each time. A remembered place is
    // always checked against the list, so adding, moving or deleting tasks needs no extra step.
    var spot = {};
    function reindex() { spot = {}; for (var i = plan.tasks.length - 1; i >= 0; i--) { spot[plan.tasks[i].id] = i; plan.tasks[i]._i = i; } }
    function byId(id) {
        var x = plan.tasks[spot[id]]; if (x && x.id === id) return x;
        for (var i = 0; i < plan.tasks.length; i++) if (plan.tasks[i].id === id) { reindex(); return plan.tasks[spot[id]]; }
        return null;
    }
    function indexOf(t) {
        if (t && plan.tasks[t._i] === t) return t._i;
        var i = plan.tasks.indexOf(t); if (i >= 0) reindex();
        return i;
    }
    /** A task followed by a deeper one is a summary (a phase): its dates come from the tasks under it. */
    function isSummary(t) { var i = indexOf(t), n = plan.tasks[i + 1]; return !!n && n.level > t.level; }
    function children(t) {
        var i = indexOf(t), out = [];
        for (var j = i + 1; j < plan.tasks.length && plan.tasks[j].level > t.level; j++) if (plan.tasks[j].level === t.level + 1) out.push(plan.tasks[j]);
        return out;
    }
    /** Every task under t (any depth), in order. */
    function descendants(t) {
        var i = indexOf(t), out = [];
        for (var j = i + 1; j < plan.tasks.length && plan.tasks[j].level > t.level; j++) out.push(plan.tasks[j]);
        return out;
    }
    function parent(t) {
        for (var j = indexOf(t) - 1; j >= 0; j--) if (plan.tasks[j].level < t.level) return plan.tasks[j];
        return null;
    }
    /** Outline numbers: 1, 1.1, 1.2, 2 ... */
    function wbs() {
        var stack = [];
        plan.tasks.forEach(function (t) {
            stack.length = t.level + 1;
            stack[t.level] = (stack[t.level] || 0) + 1;
            for (var k = 0; k < t.level; k++) if (!stack[k]) stack[k] = 1;
            t._wbs = stack.slice(0, t.level + 1).join(".");
        });
    }
    /** Is the task hidden because a summary above it is folded? */
    function hiddenByFold(t) {
        var lvl = t.level;
        for (var j = indexOf(t) - 1; j >= 0 && lvl > 0; j--) {
            var p = plan.tasks[j];
            if (p.level < lvl) { if (p.collapsed) return true; lvl = p.level; }
        }
        return false;
    }
    PL.byId = byId; PL.isSummary = isSummary; PL.children = children; PL.descendants = descendants; PL.parent = parent; PL.wbs = wbs; PL.hiddenByFold = hiddenByFold;

    function isDone(t) { return t.status === "done" || t.progress >= 100; }
    function statusN() { return plan.statusDate ? dn(plan.statusDate) : todayN(); }
    function isLate(t) { return !!t.due && dn(t.due) < statusN() && !isDone(t) && !t._sum; }
    function colName(key) { for (var i = 0; i < plan.columns.length; i++) if (plan.columns[i].key === key) return plan.columns[i].name; return key; }
    function doneKey() { var d = plan.columns.filter(function (c) { return c.key === "done"; })[0]; return d ? d.key : plan.columns[plan.columns.length - 1].key; }
    PL.isDone = isDone; PL.isLate = isLate; PL.colName = colName; PL.statusN = statusN; PL.doneKey = doneKey;

    /** Keeps status and % complete in step: 100% is Done; Done is 100%; any progress moves To do to In progress. */
    function syncStatus(t, from) {
        var dk = doneKey();
        if (from === "status") {
            if (t.status === dk) t.progress = 100;
            else if (t.progress >= 100) t.progress = 90;
        } else {
            if (t.progress >= 100) t.status = dk;
            else if (t.status === dk) t.status = plan.columns.length > 1 ? plan.columns[1].key : plan.columns[0].key;
            else if (t.progress > 0 && t.status === plan.columns[0].key && plan.columns.length > 2) t.status = plan.columns[1].key;
        }
    }
    PL.syncStatus = syncStatus;

    // ---------- the scheduler ----------
    /** Puts every task where its links, length and calendar say, rolls dates up into summaries and finds the critical path. */
    function schedule() {
        buildHolidays();
        wbs();
        var tasks = plan.tasks, projStart = onWork(dn(plan.start) || todayN());
        tasks.forEach(function (t) { t._sum = isSummary(t); t._r = dayRules(t); });
        var leaves = tasks.filter(function (t) { return !t._sum; });
        // order the leaves so each comes after the tasks it waits for (links to a summary count for every task under it)
        var preds = {}, succs = {}, indeg = {};
        function leafIds(id) {
            var x = byId(id); if (!x) return [];
            if (!x._sum) return [x.id];
            return descendants(x).filter(function (d) { return !isSummary(d); }).map(function (d) { return d.id; });
        }
        leaves.forEach(function (t) { preds[t.id] = []; succs[t.id] = []; indeg[t.id] = 0; });
        function linkOf(t) {
            // a task inherits the links of the summaries above it
            var all = t.deps.slice(), p = parent(t);
            while (p) { all = all.concat(p.deps || []); p = parent(p); }
            return all;
        }
        leaves.forEach(function (t) {
            if (t.inactive) return;
            linkOf(t).forEach(function (d) {
                leafIds(d.id).forEach(function (pid) {
                    if (pid === t.id || !preds[pid] || byId(pid).inactive) return;
                    preds[t.id].push({ id: pid, type: d.type || "FS", lag: d.lag | 0, unit: d.lagUnit || "d" });
                    succs[pid].push({ id: t.id, type: d.type || "FS", lag: d.lag | 0, unit: d.lagUnit || "d" });
                    indeg[t.id]++;
                });
            });
        });
        var order = [], queue = leaves.filter(function (t) { return indeg[t.id] === 0; }), seen = {};
        while (queue.length) {
            var t = queue.shift(); order.push(t); seen[t.id] = 1;
            succs[t.id].forEach(function (s) { if (--indeg[s.id] === 0) queue.push(byId(s.id)); });
        }
        leaves.forEach(function (t) { if (!seen[t.id]) order.push(t); });   // a loop: keep them, unlinked
        PL.loop = order.length && leaves.some(function (t) { return indeg[t.id] > 0; });
        // backward: latest dates, slack and the critical path
        function backward(finish) {
        for (var j = order.length - 1; j >= 0; j--) {
            var u = order[j], dur2 = u.milestone ? 0 : Math.max(1, u.dur | 0), lf = finish;
            succs[u.id].forEach(function (sc) {
                var x = byId(sc.id); if (!x || x._lf == null) return;
                var xd = x.milestone ? 0 : Math.max(1, x.dur | 0), xls = x._r.add(x._lf, -(Math.max(xd, 1) - 1)), need;
                sc = { type: sc.type, lag: sc.unit === "%" ? Math.round(dur2 * sc.lag / 100) : sc.unit === "ed" ? Math.round(sc.lag * 5 / 7) : sc.lag };
                if (sc.type === "SS") need = u._r.add(addWork(xls, -sc.lag), Math.max(dur2, 1) - 1);
                else if (sc.type === "FF") need = addWork(x._lf, -sc.lag);
                else if (sc.type === "SF") need = u._r.add(addWork(x._lf, -sc.lag + 1), Math.max(dur2, 1) - 1);
                else need = addWork(xls, -((u.milestone ? 0 : 1) + sc.lag));
                if (need < lf) lf = need;
            });
            var uc = u.cType, ucd = dn(u.cDate), ud = Math.max(dur2, 1) - 1;
            if (ucd !== null) {
                if (uc === "fnlt" || uc === "mfo") lf = Math.min(lf, ucd);
                else if (uc === "snlt" || uc === "mso") lf = Math.min(lf, u._r.add(ucd, ud));
            }
            if (u.deadline) lf = Math.min(lf, dn(u.deadline));
            u._lf = lf;
            u._slack = u._f != null && lf != null ? (lf >= u._f ? u._r.between(u._f, lf) - 1 : -u._r.between(lf, u._f) + 1) : 0;
            u._crit = u._slack <= 0 && !isDone(u) && !u.inactive;
        }
        }


        // forward: earliest dates
        order.forEach(function (t) {
            var dur = t.milestone ? 0 : Math.max(1, t.dur | 0), R = t._r;
            var own = dn(t.start);
            t._cBad = false; t._ext = null;
            if (t.aStart && !t._sum) {   // it has really started: the actual dates win
                t._s = dn(t.aStart);
                t._f = t.aFinish ? Math.max(t._s, dn(t.aFinish)) : (t.milestone ? t._s : R.add(R.on(t._s), dur - 1));
                if (t.aFinish && !t.milestone) t.dur = Math.max(1, R.between(t._s, t._f));
                return;
            }
            if (t.sched === "manual" && own !== null) {
                var s0 = own, f0 = t.milestone ? own : (dn(t.due) !== null && dn(t.due) >= own ? dn(t.due) : R.add(R.on(own), dur - 1));
                if (!t.milestone) t.dur = Math.max(1, R.between(s0, f0));
                t._s = s0; t._f = f0;
                return;
            }
            var ct = t.cType || "", cd = dn(t.cDate);
            var es = own !== null && !ct ? R.on(own) : projStart;   // a date you set is "start no earlier than"
            if (own === null && plan.start) es = projStart;
            if (ct && cd === null) ct = "";
            if (t.ext && t.ext.due) { var xe = addWork(dn(t.ext.due), 1); if (xe > es) { es = xe; t._ext = t.ext; } }   // waits for a task in another project
            preds[t.id].forEach(function (p) {
                var x = byId(p.id); if (!x || x._s == null) return;
                var need, lag = p.lag;
                if (p.unit === "%") lag = Math.round((x.milestone ? 0 : Math.max(1, x.dur | 0)) * lag / 100);   // a share of the task it waits for
                if (p.unit === "ed") {   // calendar days: weekends and holidays count
                    if (p.type === "SS") need = onWork(x._s + lag);
                    else if (p.type === "FF") need = R.add(R.on(x._f + lag), -(Math.max(dur, 1) - 1));
                    else if (p.type === "SF") need = R.add(R.on(x._s + lag - 1), -(Math.max(dur, 1) - 1));
                    else need = onWork(x._f + (x.milestone ? 0 : 1) + lag);
                }
                else if (p.type === "SS") need = addWork(x._s, lag);
                else if (p.type === "FF") need = addWork(addWork(x._f, lag), -(Math.max(dur, 1) - 1));
                else if (p.type === "SF") need = addWork(addWork(x._s, lag - 1), -(Math.max(dur, 1) - 1));
                else need = addWork(x._f, (x.milestone ? 0 : 1) + lag);
                if (need > es) es = need;
            });
            var linked = es;
            if (ct === "snet") es = Math.max(es, cd);
            else if (ct === "fnet") es = Math.max(es, R.add(cd, -(Math.max(dur, 1) - 1)));
            else if (ct === "mso") es = cd;
            else if (ct === "mfo") es = t.milestone ? cd : R.add(cd, -(dur - 1));
            es = t.milestone && (ct === "mso" || ct === "mfo") ? es : R.on(es);
            t._s = es;
            t._f = t.milestone ? es : R.add(es, dur - 1);
            if ((ct === "mso" || ct === "mfo") && linked > es) t._cBad = "The links want it later than the date it must keep.";
            if (ct === "snlt" && t._s > cd) t._cBad = "It can't start by " + nice(ds(cd)) + ": the tasks it waits for finish too late.";
            if (ct === "fnlt" && t._f > cd) t._cBad = "It can't finish by " + nice(ds(cd)) + ": the tasks it waits for finish too late.";
        });
        function hoursOf(t) { return (t._r.cal && t._r.cal.hours) || plan.calendar.hours; }
        /** Hours per person per day (t._tp[name][day]), shaped by the contour, with typed hours (t.hours) winning. */
        function spread(t) {
            t._tp = {};
            var tm = team(t), H = hoursOf(t);
            if (t.milestone || t.inactive) { t._w = t.work != null && !t.milestone ? +t.work : 0; return; }
            if (!tm.length) { t._w = t.work != null ? +t.work : t.dur * H * (t.units > 0 ? t.units : 100) / 100; return; }
            var usum = tm.reduce(function (a, m) { return a + (m.units > 0 ? m.units : 100); }, 0) || 100;
            var total = t.work != null ? +t.work : t.dur * H * usum / 100;
            var days = [], g = 0;
            for (var n = t._s; n <= t._f && g++ < 3000; n++) if (t._r.w(n)) days.push(n);
            if (!days.length) days.push(t._s);
            var wts = days.map(function (n, i) { return shape(t.contour, days.length === 1 ? 0.5 : i / (days.length - 1)); }), ws = wts.reduce(function (a, b) { return a + b; }, 0) || 1;
            var sum = 0;
            tm.forEach(function (m) {
                var share = total * (m.units > 0 ? m.units : 100) / usum, row = t._tp[m.name] = {}, typed = (t.hours || {})[m.name] || {};
                days.forEach(function (n, i) { var k = ds(n), h = typed[k] != null ? +typed[k] : share * wts[i] / ws; row[n] = Math.round(h * 100) / 100; sum += row[n]; });
                Object.keys(typed).forEach(function (k) { var n = dn(k); if (row[n] == null && n >= t._s - 400) { row[n] = +typed[k]; sum += row[n]; } });
            });
            t._w = Math.round(sum * 100) / 100;
        }
        function setLeafDates() {
            leaves.forEach(function (t) {
                t.start = ds(t._s); t.due = ds(t._f);
                spread(t);
                t._dlMiss = !!(t.deadline && t._f > dn(t.deadline) && !isDone(t));
            });
        }
        setLeafDates();
        // backward pass first (summaries come after, so "as late as possible" can move tasks)
        var finish0 = null;
        leaves.forEach(function (t) { if (t._f != null && !t.inactive) finish0 = finish0 === null ? t._f : Math.max(finish0, t._f); });
        backward(finish0);
        leaves.forEach(function (t) {
            if (t.cType !== "alap" || t.aStart || t.sched === "manual" || t._lf == null || t._lf <= t._f) return;
            var d0 = t.milestone ? 0 : Math.max(1, t.dur | 0);
            t._f = t._lf; t._s = t.milestone ? t._lf : t._r.add(t._lf, -(d0 - 1)); t._slack = 0; t._crit = !isDone(t);
        });
        setLeafDates();
        // summaries: from the tasks under them (deepest first)
        for (var i = tasks.length - 1; i >= 0; i--) {
            var sm = tasks[i]; if (!sm._sum) continue;
            var kids = children(sm), lo = null, hi = null, wsum = 0, wdone = 0, work = 0, pts = 0;
            kids.forEach(function (k) {
                if (k._s == null || k.inactive) return;
                lo = lo === null ? k._s : Math.min(lo, k._s); hi = hi === null ? k._f : Math.max(hi, k._f);
                var w = Math.max(k.milestone ? 0 : (k.dur || 1), 0);
                wsum += w; wdone += w * (isDone(k) ? 100 : k.progress || 0) / 100; work += k._w || 0; pts += k.points || 0;
            });
            if (lo === null) { lo = projStart; hi = projStart; }
            sm._s = lo; sm._f = hi; sm.start = ds(lo); sm.due = ds(hi);
            sm.dur = Math.max(1, workBetween(lo, hi)); sm.milestone = false;
            sm.progress = wsum ? Math.round(wdone / wsum * 100) : (kids.every(isDone) && kids.length ? 100 : 0);
            sm._w = work; sm._pts = pts;
            if (sm.progress >= 100) sm.status = doneKey();
        }
        var finish = finish0;
        PL.finishN = finish;
        for (var k = tasks.length - 1; k >= 0; k--) {
            var s = tasks[k]; if (!s._sum) continue;
            s._crit = descendants(s).some(function (d) { return !d._sum && d._crit; });
            s._slack = 0;
        }
        tasks.forEach(function (t) { delete t._lf; });
        if (finish !== null) plan.end = ds(finish); else plan.end = plan.start || null;   // no tasks: nothing finishes later than the start
        if (!plan.start && tasks.length) plan.start = ds(projStart);
    }
    PL.schedule = schedule;

    /** Would linking t to wait for p make a loop? */
    PL.wouldLoop = function (t, p) {
        var seen = {}, stack = [t.id];
        while (stack.length) {
            var id = stack.pop(); if (id === p.id) return true;
            if (seen[id]) continue; seen[id] = 1;
            plan.tasks.forEach(function (x) { if (x.deps.some(function (d) { return d.id === id; })) stack.push(x.id); });
        }
        return false;
    };

    // ---------- people ----------
    PL.company = [];
    try { PL.company = JSON.parse(($("plPeople") || {}).textContent || "[]"); } catch (e) { PL.company = []; }
    /** Everyone who can own a task: the plan's people, the company, and any owner already in the plan. */
    PL.peopleNames = function () {
        var seen = {}, out = [];
        function add(n) { n = String(n || "").trim(); if (n && !seen[n.toLowerCase()]) { seen[n.toLowerCase()] = 1; out.push(n); } }
        plan.people.forEach(function (p) { if ((p.kind || "work") === "work") add(p.name); });
        if (VK.me) add(VK.me);
        PL.company.forEach(function (p) { add(p.name); });
        plan.tasks.forEach(function (t) { add(t.owner); });
        return out.sort(function (a, b) { return a.localeCompare(b); });
    };
    PL.person = function (name) {
        var n = String(name || "").toLowerCase();
        for (var i = 0; i < plan.people.length; i++) if (plan.people[i].name.toLowerCase() === n) return plan.people[i];
        return null;
    };

    // ---------- history, activity and saving ----------
    var undo = [], redo = [], lastSnap = null;
    function snap() { return JSON.stringify(plan); }
    PL.content = function () {
        return JSON.stringify(plan, function (k, v) { return k.charAt(0) === "_" ? undefined : v; });
    };
    /** Call before a change you want Undo to reverse. */
    PL.remember = function () {
        undo.push(PL.content()); if (undo.length > 60) undo.shift();
        // big plans: keep fewer steps, so the browser doesn't run out of memory
        var size = 0; for (var i = undo.length - 1; i >= 0; i--) { size += undo[i].length; if (size > 4e7 && i < undo.length - 5) { undo.splice(0, i + 1); break; } }
        redo.length = 0;
    };
    function restore(json) {
        var fresh = JSON.parse(json);
        Object.keys(plan).forEach(function (k) { delete plan[k]; });
        Object.keys(fresh).forEach(function (k) { plan[k] = fresh[k]; });
        normalize();
    }
    PL.undo = function () { if (!undo.length) { VK.toast("Nothing to undo."); return; } redo.push(PL.content()); restore(undo.pop()); PL.changed(true); VK.toast("Undone."); };
    PL.redo = function () { if (!redo.length) { VK.toast("Nothing to redo."); return; } undo.push(PL.content()); restore(redo.pop()); PL.changed(true); VK.toast("Redone."); };
    PL.restore = restore;

    PL.logOn = function (t, text) {
        t.log = t.log || [];
        t.log.push({ by: VK.me || "Someone", at: new Date().toISOString(), text: text });
        if (t.log.length > 80) t.log.splice(0, t.log.length - 80);
    };

    /** Points left in a sprint today: kept day by day for the burndown. */
    PL.trackBurn = function () {
        var today = ds(todayN());
        plan.sprints.forEach(function (sp) {
            if (sp.state !== "active") return;
            var left = 0;
            plan.tasks.forEach(function (t) { if (t.sprint === sp.id && !isDone(t) && !isSummary(t)) left += t.points || 0; });
            sp.burn = sp.burn || {};
            sp.burn[today] = left;
        });
    };

    var drawers = [];
    PL.onDraw = function (fn) { drawers.push(fn); };
    PL.draw = function () { drawers.forEach(function (fn) { try { fn(); } catch (e) { if (window.console) console.error(e); } }); };
    PL.sandbox = null;   // a what-if copy: changes are not saved until you keep them
    /** After any change: reschedule, redraw and save (unless trying a what-if copy). */
    PL.changed = function (noSnap) {
        schedule();
        PL.trackBurn();
        PL.draw();
        if (!PL.sandbox) VK.changed(PL.content);
    };
    VK.getContent = PL.content;

    normalize();
    schedule();
    PL.normalize = normalize;
    /** Where a new task starts: today, or the project start when that is later (and never on a day off). */
    PL.newStart = function () { return ds(PL.onWork(Math.max(dn(plan.start) || todayN(), todayN()))); };
})();
