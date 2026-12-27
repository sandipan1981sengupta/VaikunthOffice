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
    function uid(p) { return (p || "t") + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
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
        var maxNum = 0;
        plan.tasks.forEach(function (t) {
            var m = /-(\d+)$/.exec(t.key || ""); if (m) maxNum = Math.max(maxNum, +m[1]);
        });
        plan.nextNum = Math.max(plan.nextNum || 1, maxNum + 1);
        plan.tasks.forEach(function (t) {
            if (!t.id) t.id = uid();
            ["start", "due", "bStart", "bDue"].forEach(function (k) { if (t[k] && isNaN(dn(t[k]))) t[k] = null; });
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
    function buildHolidays() { holi = {}; plan.calendar.holidays.forEach(function (h) { holi[dn(h.d)] = h.name || "Holiday"; }); }
    /** Is day number n a working day? */
    function isWork(n) {
        var c = plan.calendar, d = new Date(n * DAY), wd = d.getUTCDay();
        if (!c.week[wd]) return false;
        if (holi[n]) return false;
        if (wd === 6 && c.altSat) { var k = Math.ceil(d.getUTCDate() / 7); if (k === 2 || k === 4) return false; }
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
    PL.isWork = isWork; PL.whyOff = whyOff; PL.onWork = onWork; PL.addWork = addWork; PL.workBetween = workBetween; PL.buildHolidays = buildHolidays;

    // India's central government gazetted holidays (DoPT list for 2027)
    PL.INDIA_2027 = [
        ["2027-01-26", "Republic Day"], ["2027-03-10", "Id-ul-Fitr"], ["2027-03-23", "Holi"], ["2027-03-26", "Good Friday"],
        ["2027-04-15", "Ram Navami"], ["2027-04-19", "Mahavir Jayanti"], ["2027-05-17", "Id-ul-Zuha (Bakrid)"], ["2027-05-20", "Buddha Purnima"],
        ["2027-06-16", "Muharram"], ["2027-08-15", "Independence Day / Milad-un-Nabi"], ["2027-08-25", "Janmashtami"],
        ["2027-10-02", "Gandhi Jayanti"], ["2027-10-09", "Dussehra"], ["2027-10-29", "Diwali"], ["2027-11-14", "Guru Nanak Jayanti"], ["2027-12-25", "Christmas"]
    ];

    // ---------- the task tree ----------
    function byId(id) { for (var i = 0; i < plan.tasks.length; i++) if (plan.tasks[i].id === id) return plan.tasks[i]; return null; }
    function indexOf(t) { return plan.tasks.indexOf(t); }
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
        tasks.forEach(function (t) { t._sum = isSummary(t); });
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
            linkOf(t).forEach(function (d) {
                leafIds(d.id).forEach(function (pid) {
                    if (pid === t.id || !preds[pid]) return;
                    preds[t.id].push({ id: pid, type: d.type || "FS", lag: d.lag | 0 });
                    succs[pid].push({ id: t.id, type: d.type || "FS", lag: d.lag | 0 });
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

        // forward: earliest dates
        order.forEach(function (t) {
            var dur = t.milestone ? 0 : Math.max(1, t.dur | 0);
            var own = dn(t.start);
            if (t.sched === "manual" && own !== null) {
                var s0 = own, f0 = t.milestone ? own : (dn(t.due) !== null && dn(t.due) >= own ? dn(t.due) : addWork(onWork(own), dur - 1));
                if (!t.milestone) t.dur = Math.max(1, workBetween(s0, f0));
                t._s = s0; t._f = f0;
                return;
            }
            var es = own !== null ? onWork(own) : projStart;   // a date you set is "start no earlier than"
            if (own === null && plan.start) es = projStart;
            preds[t.id].forEach(function (p) {
                var x = byId(p.id); if (!x || x._s == null) return;
                var need;
                if (p.type === "SS") need = addWork(x._s, p.lag);
                else if (p.type === "FF") need = addWork(addWork(x._f, p.lag), -(Math.max(dur, 1) - 1));
                else if (p.type === "SF") need = addWork(addWork(x._s, p.lag - 1), -(Math.max(dur, 1) - 1));
                else need = addWork(x._f, (x.milestone ? 0 : 1) + p.lag);
                if (need > es) es = need;
            });
            es = onWork(es);
            t._s = es;
            t._f = t.milestone ? es : addWork(es, dur - 1);
        });
        leaves.forEach(function (t) {
            t.start = ds(t._s); t.due = ds(t._f);
            t._w = t.work != null ? +t.work : (t.milestone ? 0 : t.dur * plan.calendar.hours);
        });
        // summaries: from the tasks under them (deepest first)
        for (var i = tasks.length - 1; i >= 0; i--) {
            var sm = tasks[i]; if (!sm._sum) continue;
            var kids = children(sm), lo = null, hi = null, wsum = 0, wdone = 0, work = 0, pts = 0;
            kids.forEach(function (k) {
                if (k._s == null) return;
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
        // backward: latest dates, slack and the critical path
        var finish = null;
        leaves.forEach(function (t) { if (t._f != null) finish = finish === null ? t._f : Math.max(finish, t._f); });
        PL.finishN = finish;
        for (var j = order.length - 1; j >= 0; j--) {
            var u = order[j], dur2 = u.milestone ? 0 : Math.max(1, u.dur | 0), lf = finish;
            succs[u.id].forEach(function (sc) {
                var x = byId(sc.id); if (!x || x._lf == null) return;
                var xd = x.milestone ? 0 : Math.max(1, x.dur | 0), xls = addWork(x._lf, -(Math.max(xd, 1) - 1)), need;
                if (sc.type === "SS") need = addWork(addWork(xls, -sc.lag), Math.max(dur2, 1) - 1);
                else if (sc.type === "FF") need = addWork(x._lf, -sc.lag);
                else if (sc.type === "SF") need = addWork(addWork(x._lf, -sc.lag + 1), Math.max(dur2, 1) - 1);
                else need = addWork(xls, -((u.milestone ? 0 : 1) + sc.lag));
                if (need < lf) lf = need;
            });
            u._lf = lf;
            u._slack = u._f != null && lf != null ? (lf >= u._f ? workBetween(u._f, lf) - 1 : -workBetween(lf, u._f) + 1) : 0;
            u._crit = u._slack <= 0 && !isDone(u);
        }
        for (var k = tasks.length - 1; k >= 0; k--) {
            var s = tasks[k]; if (!s._sum) continue;
            s._crit = descendants(s).some(function (d) { return !d._sum && d._crit; });
            s._slack = 0;
        }
        tasks.forEach(function (t) { delete t._lf; });
        if (finish !== null) plan.end = ds(finish);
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
