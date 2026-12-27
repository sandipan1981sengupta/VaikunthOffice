/* Dhruva Planner · the main screen: views, selection, filters and plain-English search, the summary strip,
   the task list and sprint board, the task window (modern controls) and the Task-tab commands.
   Uses window.PL from planner-core.js. ES5 only. */
(function () {
    "use strict";
    var PL = window.PL, plan = PL.plan, $ = PL.$, esc = PL.esc, dn = PL.dn, ds = PL.ds, nice = PL.nice;

    // ---------- view settings (kept on this computer) ----------
    var prefs = { view: "gantt", scale: "week", fmt: { critical: true, slack: false, late: true, baseline: true, links: true, labels: true, wbs: true, projSum: false, nonwork: true },
        cols: { key: true, dur: true, start: true, due: true, pred: true, owner: true, pct: false, points: false, cost: false }, color: "#5B2A86", details: false, board: "sprint" };
    try { var saved = JSON.parse(localStorage.getItem("vk-planner-prefs") || "null"); if (saved) { for (var k in saved) if (typeof saved[k] === "object" && prefs[k]) { for (var j in saved[k]) prefs[k][j] = saved[k][j]; } else prefs[k] = saved[k]; } } catch (e) { }
    PL.prefs = prefs;
    PL.savePrefs = function () { try { localStorage.setItem("vk-planner-prefs", JSON.stringify(prefs)); } catch (e) { } };
    document.documentElement.style.setProperty("--pl-bar", prefs.color);

    // ---------- selection ----------
    PL.sel = [];
    PL.select = function (ids, add) {
        if (!add) PL.sel = [];
        (ids || []).forEach(function (id) { if (PL.sel.indexOf(id) < 0) PL.sel.push(id); });
        PL.draw();
    };
    PL.selTasks = function () { return PL.sel.map(PL.byId).filter(Boolean); };
    PL.selOrWarn = function (what) {
        var s = PL.selTasks();
        if (!s.length) VK.toast("Click a task first" + (what ? ", then " + what : "") + ".");
        return s;
    };

    // ---------- which tasks show: the filter, one person, the outline level and the search ----------
    var filter = "all", ownerOnly = "", outline = "all", ask = null;
    function rx(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
    function askParse(q) {
        q = String(q || "").trim().toLowerCase();
        if (!q) return null;
        var r = { text: [], types: {} }, me = (VK.me || "").toLowerCase();
        q = q.replace(/this sprint|current sprint|active sprint/g, function () { r.sprint = true; return " "; });
        q = q.replace(/critical path/g, function () { r.critical = true; return " "; });
        q = q.replace(/next (\d+) days|due (?:in|within) (\d+) days/g, function (m, a, b) { r.soon = +(a || b); return " "; });
        q = q.replace(/this week/g, function () { r.soon = 7; return " "; });
        q = q.replace(/no owner|unassigned/g, function () { r.noOwner = true; return " "; });
        PL.peopleNames().forEach(function (full) {
            var n = full.toLowerCase(), first = n.split(" ")[0];
            if (first.length < 3) return;
            var re = new RegExp("\\b(" + rx(n) + "|" + rx(first) + ")(?:'s|’s)?\\b");
            if (re.test(q)) { r.owner = n; q = q.replace(re, " "); }
        });
        q.split(/\s+/).forEach(function (w) {
            if (!w) return;
            if (/^(my|mine|me|i)$/.test(w)) { r.owner = me; return; }
            if (/^bugs?$/.test(w)) { r.types.bug = 1; return; }
            if (/^stor(y|ies)$/.test(w)) { r.types.story = 1; return; }
            if (/^epics?$/.test(w)) { r.types.epic = 1; return; }
            if (/^(tasks?|show|all|the|and|in|for|with|of|that|are|is|to|on|which|what|me)$/.test(w)) return;
            if (/^(overdue|late|delayed|behind)$/.test(w)) { r.late = true; return; }
            if (/^(done|finished|completed|closed)$/.test(w)) { r.done = true; return; }
            if (/^(open|pending|remaining|unfinished|incomplete)$/.test(w)) { r.open = true; return; }
            if (/^(critical|risky)$/.test(w)) { r.critical = true; return; }
            if (/^(high|urgent)$/.test(w)) { r.pri = "high"; return; }
            if (/^low$/.test(w)) { r.pri = "low"; return; }
            if (/^milestones?$/.test(w)) { r.milestone = true; return; }
            if (/^backlog$/.test(w)) { r.backlog = true; return; }
            if (/^[a-z0-9]{1,6}-\d+$/.test(w)) { r.key = w.toUpperCase(); return; }
            r.text.push(w);
        });
        return r;
    }
    function activeSprint() { return plan.sprints.filter(function (s) { return s.state === "active"; })[0] || null; }
    PL.activeSprint = activeSprint;
    function askMatch(t, r) {
        var own = String(t.owner || "").toLowerCase();
        if (r.owner && own !== r.owner && own.split(" ")[0] !== r.owner.split(" ")[0]) return false;
        if (Object.keys(r.types).length && !r.types[t.type]) return false;
        if (r.late && !PL.isLate(t)) return false;
        if (r.done && !PL.isDone(t)) return false;
        if (r.open && PL.isDone(t)) return false;
        if (r.critical && !t._crit) return false;
        if (r.pri && t.priority !== r.pri) return false;
        if (r.milestone && !t.milestone) return false;
        if (r.noOwner && t.owner) return false;
        if (r.backlog && t.sprint) return false;
        if (r.key && t.key !== r.key) return false;
        if (r.sprint) { var sp = activeSprint(); if (!sp || t.sprint !== sp.id) return false; }
        if (r.soon) { var d = dn(t.due), s = PL.statusN(); if (d === null || d < s || d > s + r.soon || PL.isDone(t)) return false; }
        var hay = (t.title + " " + t.key + " " + t.notes + " " + t.labels + " " + t.owner).toLowerCase();
        for (var i = 0; i < r.text.length; i++) if (hay.indexOf(r.text[i]) < 0) return false;
        return true;
    }
    function passes(t) {
        if (outline !== "all" && t.level >= +outline) return false;
        if (ownerOnly && t.owner !== ownerOnly) return false;
        if (filter === "incomplete" && PL.isDone(t)) return false;
        if (filter === "critical" && !t._crit) return false;
        if (filter === "late" && !PL.isLate(t)) return false;
        if (filter === "milestones" && !t.milestone) return false;
        if (filter === "mine" && t.owner !== VK.me) return false;
        if (ask && !askMatch(t, ask)) return false;
        return true;
    }
    /** The tasks that show: filter, owner, search and outline level. A phase stays when anything under it shows. */
    PL.visible = function (opts) {
        opts = opts || {};
        var narrowed = filter !== "all" || ownerOnly || ask;
        var show = {};
        plan.tasks.forEach(function (t) { if (!t._sum && passes(t)) show[t.id] = 1; });
        plan.tasks.forEach(function (t) {
            if (t._sum && (!narrowed ? passes(t) : PL.descendants(t).some(function (d) { return show[d.id]; }))) show[t.id] = 1;
        });
        return plan.tasks.filter(function (t) {
            if (!show[t.id]) return false;
            if (opts.leaves && t._sum) return false;
            if (opts.tree && PL.hiddenByFold(t)) return false;
            return true;
        });
    };
    function filterLabel() {
        var bits = [], F = { incomplete: "not finished", critical: "critical tasks", late: "late tasks", milestones: "milestones", mine: "my tasks" };
        if (filter !== "all") bits.push(F[filter]);
        if (ownerOnly) bits.push(ownerOnly + "'s tasks");
        if (ask) bits.push("“" + $("askBox").value.trim() + "”");
        return bits.join(" · ");
    }
    PL.setFilter = function (v) { filter = v || "all"; document.querySelectorAll('select[data-cmd="filterTo"]').forEach(function (s) { s.value = filter; }); PL.draw(); };
    VK.on("filterTo", PL.setFilter);
    VK.on("ownerTo", function (v) { ownerOnly = v || ""; PL.draw(); });
    VK.on("outline", function (v) { outline = v || "all"; PL.draw(); });
    VK.on("filterClear", function () {
        filter = "all"; ownerOnly = ""; ask = null; $("askBox").value = ""; $("askClear").hidden = true;
        document.querySelectorAll('select[data-cmd="filterTo"]').forEach(function (s) { s.value = "all"; });
        document.querySelectorAll('select[data-cmd="ownerTo"]').forEach(function (s) { s.value = ""; });
        PL.draw();
    });
    var askTimer = null;
    $("askBox").addEventListener("input", function () {
        clearTimeout(askTimer);
        var box = this;
        askTimer = setTimeout(function () { ask = askParse(box.value); $("askClear").hidden = !box.value; PL.draw(); }, 180);
    });
    $("askBox").addEventListener("keydown", function (e) { if (e.key === "Escape") { this.value = ""; ask = null; $("askClear").hidden = true; PL.draw(); } });
    $("askClear").addEventListener("click", function () { $("askBox").value = ""; ask = null; this.hidden = true; PL.draw(); $("askBox").focus(); });

    function fillOwners() {
        var names = PL.peopleNames();
        document.querySelectorAll('select[data-cmd="ownerTo"]').forEach(function (sel) {
            var keep = sel.value;
            sel.innerHTML = "<option value=''>Everyone</option>" + names.map(function (o) { return "<option>" + esc(o) + "</option>"; }).join("");
            sel.value = keep;
        });
    }

    // ---------- summary strip ----------
    function summary() {
        var leaves = plan.tasks.filter(function (t) { return !t._sum; });
        var wsum = 0, wdone = 0;
        leaves.forEach(function (t) { var w = t.milestone ? 0 : (t.dur || 1); wsum += w; wdone += w * (PL.isDone(t) ? 100 : t.progress || 0) / 100; });
        var avg = wsum ? Math.round(wdone / wsum * 100) : 0;
        $("projName").textContent = $("docTitle").value || "Project";
        var none = !leaves.some(function (t) { return !t.inactive; });
        $("projDates").textContent = (plan.start ? (none ? "Starts " + nice(plan.start, true) + " · no tasks yet" : nice(plan.start, true) + " → " + nice(plan.end, true)) : "Set the start date in Project information") +
            (plan.statusDate ? " · status date " + nice(plan.statusDate, true) : "");
        $("kFinish").textContent = plan.end && !none ? nice(plan.end, true) : "-";
        var slip = $("kSlip"), bEnd = null;
        plan.tasks.forEach(function (t) { if (t.bDue) { var b = dn(t.bDue); bEnd = bEnd === null ? b : Math.max(bEnd, b); } });
        if (bEnd !== null && plan.end) {
            var diff = dn(plan.end) > bEnd ? PL.workBetween(bEnd + 1, dn(plan.end)) : -PL.workBetween(dn(plan.end) + 1, bEnd);
            slip.textContent = diff > 0 ? diff + " day" + (diff === 1 ? "" : "s") + " late vs baseline" : diff < 0 ? (-diff) + " days early" : "on the baseline";
            slip.className = diff > 0 ? "bad" : "good";
        } else { slip.textContent = "no baseline yet"; slip.className = ""; }
        $("kDone").textContent = avg + "%";
        $("kDoneBar").style.width = avg + "%";
        var late = leaves.filter(PL.isLate).length;
        $("kLate").textContent = late;
        $("kLate").parentNode.classList.toggle("on", late > 0);
        $("kCrit").textContent = leaves.filter(function (t) { return t._crit; }).length;
        var sp = activeSprint();
        $("kSprint").textContent = sp ? sp.name + " · " + Math.max(0, PL.workBetween(PL.todayN(), dn(sp.end))) + " days left" : "None running";
        $("statTasks").innerHTML = "<i class='fa fa-tasks' style='color:#5B2A86'></i> " + leaves.length + (leaves.length === 1 ? " task" : " tasks") + " · " + leaves.filter(PL.isDone).length + " done";
        $("statSel").textContent = PL.sel.length ? PL.sel.length + " selected" : "";
        $("statLoop").hidden = !PL.loop;
        var fl = filterLabel();
        $("filterBar").hidden = !fl;
        $("filterText").textContent = fl ? "Showing " + fl + "." : "";
    }

    // ---------- views ----------
    var VIEWS = { gantt: "Gantt chart", board: "Sprint board", backlog: "Backlog", list: "Task list", calendar: "Calendar", network: "Network diagram", resources: "Resource sheet", usage: "Team planner", reports: "Dashboard" };
    PL.view = VIEWS[prefs.view] ? prefs.view : "gantt";
    PL.VIEWS = VIEWS;
    /** Other files add their views here (the pane is <section class="pl-pane" data-view="key">). */
    PL.addView = function (key, name) { VIEWS[key] = name; if (prefs.view === key && PL.view !== key) PL.view = key; };
    // hooks for the other files: events (created, status, assigned, saved, deleted) and the task window
    var listeners = {};
    PL.on = function (ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); };
    PL.fire = function (ev, t, extra) { (listeners[ev] || []).forEach(function (fn) { try { fn(t, extra); } catch (e) { if (window.console) console.error(e); } }); };
    PL.taskOpen = []; PL.taskSave = []; PL.canMove = [];
    function markButtons() {
        document.querySelectorAll(".pl-view-btn").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-arg") === PL.view); });
        document.querySelectorAll(".pl-scale-btn").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-arg") === prefs.scale); });
        document.querySelectorAll(".pl-fmt-btn").forEach(function (b) { b.classList.toggle("on", !!prefs.fmt[b.getAttribute("data-arg")]); });
        document.querySelectorAll(".pl-col-btn").forEach(function (b) { b.classList.toggle("on", !!prefs.cols[b.getAttribute("data-arg")]); });
        document.querySelectorAll(".pl-details-btn").forEach(function (b) { b.classList.toggle("on", !!prefs.details); });
        document.querySelectorAll(".pl-sw").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-arg") === prefs.color); });
        var s = PL.selTasks();
        document.querySelectorAll(".pl-sched-btn").forEach(function (b) { b.classList.toggle("on", s.length > 0 && s.every(function (t) { return t.sched === b.getAttribute("data-arg"); })); });
    }
    PL.setView = function (v) {
        if (!VIEWS[v]) return;
        PL.view = v; prefs.view = v; PL.savePrefs();
        document.querySelectorAll(".pl-pane").forEach(function (p) { p.hidden = p.getAttribute("data-view") !== v; });
        $("statView").textContent = VIEWS[v];
        PL.draw();
    };
    VK.on("view", PL.setView);
    VK.on("scale", function (s) { prefs.scale = s; PL.savePrefs(); if (PL.view !== "gantt") PL.setView("gantt"); else PL.draw(); });
    VK.on("fmt", function (k) { prefs.fmt[k] = !prefs.fmt[k]; PL.savePrefs(); PL.draw(); });
    VK.on("col", function (k) { prefs.cols[k] = !prefs.cols[k]; PL.savePrefs(); PL.draw(); });
    VK.on("barColor", function (c) { prefs.color = c; PL.savePrefs(); document.documentElement.style.setProperty("--pl-bar", c); PL.draw(); });
    VK.on("details", function () { prefs.details = !prefs.details; PL.savePrefs(); PL.draw(); });

    PL.onDraw(function () { fillOwners(); summary(); markButtons(); });
    PL.onDraw(function () {
        if (PL.view === "list") drawList();
        if (PL.view === "board") drawBoard();
    });

    // ---------- shared bits of markup ----------
    PL.avatar = function (name, cls) { return name ? "<span class='vk-avatar tone-" + PL.tone(name) + " pl-av " + (cls || "") + "' title='" + esc(name) + "'>" + esc(PL.initials(name)) + "</span>" : ""; };
    var TYPE_ICON = { epic: "flash", story: "bookmark", task: "check-square", bug: "bug", subtask: "level-down" };
    PL.typeIcon = function (t) { return "<i class='fa fa-" + (TYPE_ICON[t.type] || "check-square") + " pl-ti ti-" + esc(t.type) + "' title='" + esc(PL.TYPES[t.type]) + "' aria-hidden='true'></i>"; };
    PL.typeChip = function (t) { return "<span class='pl-type ty-" + esc(t.type) + "'>" + PL.typeIcon(t) + esc(PL.TYPES[t.type]) + "</span>"; };

    // ---------- task list ----------
    var sortKey = null, sortDir = 1, PRI_N = { high: 3, medium: 2, low: 1 };
    function colIndex(k) { for (var i = 0; i < plan.columns.length; i++) if (plan.columns[i].key === k) return i; return 99; }
    function drawList() {
        var list = PL.visible({ leaves: true }).slice();
        if (sortKey) list.sort(function (a, b) {
            var x, y;
            if (sortKey === "priority") { x = PRI_N[a.priority] || 0; y = PRI_N[b.priority] || 0; }
            else if (sortKey === "progress" || sortKey === "points") { x = a[sortKey] || 0; y = b[sortKey] || 0; }
            else if (sortKey === "status") { x = colIndex(a.status); y = colIndex(b.status); }
            else if (sortKey === "start" || sortKey === "due") { x = dn(a[sortKey]) || 1e9; y = dn(b[sortKey]) || 1e9; }
            else if (sortKey === "key") { x = +(a.key.split("-")[1] || 0); y = +(b.key.split("-")[1] || 0); }
            else { x = String(a[sortKey] || "").toLowerCase(); y = String(b[sortKey] || "").toLowerCase(); return x.localeCompare(y) * sortDir; }
            return (x - y) * sortDir;
        });
        document.querySelectorAll(".pl-list th").forEach(function (th) { th.setAttribute("aria-sort", th.getAttribute("data-sort") === sortKey ? (sortDir > 0 ? "ascending" : "descending") : "none"); });
        $("listBody").innerHTML = list.length ? list.map(function (t) {
            var late = PL.isLate(t), p = PL.isDone(t) ? 100 : t.progress || 0;
            return "<tr data-id='" + esc(t.id) + "' class='" + (PL.isDone(t) ? "is-done" : "") + (PL.sel.indexOf(t.id) >= 0 ? " is-sel" : "") + "'>" +
                "<td><span class='pl-key'>" + esc(t.key) + "</span></td>" +
                "<td><label class='pl-tick' title='Done'><input type='checkbox' data-done='" + esc(t.id) + "'" + (PL.isDone(t) ? " checked" : "") + " /><span></span></label>" +
                (t.milestone ? "<i class='fa fa-diamond pl-mile'></i> " : "") + "<b>" + esc(t.title) + "</b>" + (t._crit ? " <span class='pl-chip crit'>critical</span>" : "") + "</td>" +
                "<td>" + PL.typeChip(t) + "</td>" +
                "<td><span class='pl-status s-" + esc(t.status) + "'>" + esc(PL.colName(t.status)) + "</span></td>" +
                "<td><span class='pl-pri pri-" + esc(t.priority) + "'>" + PL.PRI[t.priority || "medium"] + "</span></td>" +
                "<td>" + (t.owner ? "<span class='pl-owner'>" + PL.avatar(t.owner) + esc(t.owner) + "</span>" : "<span class='vk-muted'>-</span>") + "</td>" +
                "<td>" + nice(t.start) + "</td><td class='" + (late ? "pl-late" : "") + "'>" + nice(t.due) + (late ? " <i class='fa fa-exclamation-circle' title='Late'></i>" : "") + "</td>" +
                "<td>" + (t.points ? "<span class='pl-pts'>" + t.points + "</span>" : "") + "</td>" +
                "<td><span class='pl-prog'><i class='pl-bar'><i style='width:" + p + "%'></i></i>" + p + "%</span></td></tr>";
        }).join("") : "<tr><td colspan='10' class='vk-empty'>No tasks to show. Use Task in the ribbon to add one.</td></tr>";
    }
    document.querySelector(".pl-list thead").addEventListener("click", function (e) {
        var th = e.target.closest("th[data-sort]"); if (!th) return;
        var k = th.getAttribute("data-sort");
        sortDir = sortKey === k ? -sortDir : 1; sortKey = k; drawList();
    });
    $("listBody").addEventListener("change", function (e) {
        var box = e.target.closest("[data-done]"); if (!box) return;
        var t = PL.byId(box.getAttribute("data-done")); if (!t) return;
        PL.remember();
        if (box.checked) { t.status = PL.doneKey(); t.progress = 100; PL.logOn(t, "marked it done"); }
        else { t.status = plan.columns[0].key; t.progress = Math.min(t.progress, 90); PL.logOn(t, "opened it again"); }
        PL.changed();
    });
    $("listBody").addEventListener("click", function (e) {
        if (e.target.closest(".pl-tick")) return;
        var tr = e.target.closest("tr[data-id]"); if (!tr) return;
        PL.select([tr.getAttribute("data-id")], e.ctrlKey || e.metaKey);
    });
    $("listBody").addEventListener("dblclick", function (e) { var tr = e.target.closest("tr[data-id]"); if (tr) PL.openTask(tr.getAttribute("data-id")); });

    // ---------- sprint board ----------
    var board = $("board");
    function boardTasks() {
        var sp = activeSprint(), list = PL.visible({ leaves: true }).filter(function (t) { return !t.milestone; });
        if (prefs.board === "sprint" && sp) list = list.filter(function (t) { return t.sprint === sp.id; });
        else if (prefs.board === "mine") list = list.filter(function (t) { return t.owner === VK.me; });
        return list;
    }
    function card(t) {
        var late = PL.isLate(t);
        return "<article class='pl-card pri-" + esc(t.priority) + (PL.isDone(t) ? " is-done" : "") + (late ? " is-late" : "") + (PL.sel.indexOf(t.id) >= 0 ? " is-sel" : "") + "' draggable='true' data-id='" + esc(t.id) + "' tabindex='0'>" +
            "<div class='pl-card-top'><b>" + esc(t.title) + "</b></div>" +
            (t._crit && !PL.isDone(t) ? "<span class='pl-chip crit'><i class='fa fa-exclamation-triangle'></i> On the critical path</span>" : "") +
            (late ? "<span class='pl-chip late'>Plan said " + nice(t.due) + "</span>" : "") +
            (t.progress && !PL.isDone(t) ? "<i class='pl-bar'><i style='width:" + t.progress + "%'></i></i>" : "") +
            "<div class='pl-card-foot'>" + PL.typeIcon(t) + "<span class='pl-key'>" + esc(t.key) + "</span>" +
            (t.due ? "<span class='pl-due" + (late ? " late" : "") + "'><i class='fa fa-calendar-o'></i> " + nice(t.due) + "</span>" : "") +
            "<span class='vk-fill'></span>" + (t.points ? "<span class='pl-pts'>" + t.points + "</span>" : "") + PL.avatar(t.owner) +
            "</div></article>";
    }
    function drawBoard() {
        var sp = activeSprint(), list = boardTasks();
        $("boardTitle").textContent = prefs.board === "sprint" && sp ? sp.name : prefs.board === "mine" ? "My tasks" : "All tasks";
        var done = 0, all = 0;
        list.forEach(function (t) { all += t.points || 0; if (PL.isDone(t)) done += t.points || 0; });
        $("boardSub").textContent = prefs.board === "sprint" && sp ? (sp.goal ? sp.goal + " · " : "") + nice(sp.start) + " → " + nice(sp.end) + " · " + done + " of " + all + " points done"
            : prefs.board === "sprint" ? "No sprint is running, so every task shows. Start one in the Agile tab." : list.length + " tasks";
        $("boardPick").innerHTML = [["sprint", "Current sprint"], ["all", "All tasks"], ["mine", "Mine"]].map(function (o) {
            return "<button type='button' class='pl-seg" + (prefs.board === o[0] ? " on" : "") + "' data-board='" + o[0] + "'>" + o[1] + "</button>";
        }).join("");
        board.innerHTML = plan.columns.map(function (c) {
            var mine = list.filter(function (t) { return t.status === c.key; });
            var empty = !plan.tasks.some(function (t) { return t.status === c.key; });
            return "<div class='pl-col' data-col='" + esc(c.key) + "'>" +
                "<header class='pl-col-head'><span class='pl-col-name' contenteditable='true' spellcheck='false' data-col-name='" + esc(c.key) + "'>" + esc(c.name) + "</span>" +
                "<b class='pl-col-count'>" + mine.length + "</b>" +
                (empty && plan.columns.length > 1 ? "<button type='button' class='pl-col-x' data-del-col='" + esc(c.key) + "' title='Remove this empty column' aria-label='Remove this empty column'><i class='fa fa-times'></i></button>" : "") +
                "</header><div class='pl-col-body' data-drop='" + esc(c.key) + "'>" + mine.map(card).join("") +
                (mine.length ? "" : "<p class='pl-col-empty'>Drop a card here</p>") + "</div>" +
                "<button type='button' class='pl-add' data-add='" + esc(c.key) + "'><i class='fa fa-plus'></i> Add a card</button></div>";
        }).join("");
    }
    $("boardPick").addEventListener("click", function (e) { var b = e.target.closest("[data-board]"); if (b) { prefs.board = b.getAttribute("data-board"); PL.savePrefs(); drawBoard(); } });
    var dragId = null;
    board.addEventListener("dragstart", function (e) {
        var c = e.target.closest(".pl-card"); if (!c) return;
        dragId = c.getAttribute("data-id"); c.classList.add("dragging");
        e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragId);
    });
    board.addEventListener("dragend", function () { dragId = null; board.querySelectorAll(".dragging,.over").forEach(function (x) { x.classList.remove("dragging", "over"); }); });
    board.addEventListener("dragover", function (e) {
        var col = e.target.closest("[data-drop]"); if (!col || !dragId) return;
        e.preventDefault();
        board.querySelectorAll(".over").forEach(function (x) { if (x !== col) x.classList.remove("over"); });
        col.classList.add("over");
    });
    board.addEventListener("drop", function (e) {
        var col = e.target.closest("[data-drop]"); if (!col || !dragId) return;
        e.preventDefault();
        PL.moveToColumn(dragId, col.getAttribute("data-drop"));
    });
    /** Moves a card to a board column; the Gantt's % complete follows. */
    PL.moveToColumn = function (id, key) {
        var t = PL.byId(id); if (!t) return;
        if (t.status === key) { drawBoard(); return; }
        for (var ci = 0; ci < PL.canMove.length; ci++) { var why = PL.canMove[ci](t, key); if (why) { VK.toast(why, "warning"); PL.draw(); return; } }
        PL.remember();
        var from = PL.colName(t.status), fromKey = t.status;
        t.status = key; PL.syncStatus(t, "status");
        PL.logOn(t, "moved it from " + from + " to " + PL.colName(key));
        PL.fire("status", t, fromKey);
        PL.changed();
        VK.toast(t.key + " moved to " + PL.colName(key) + ". The Gantt chart is up to date.");
    };
    board.addEventListener("click", function (e) {
        var x;
        if ((x = e.target.closest("[data-add]"))) { PL.openTask(null, { status: x.getAttribute("data-add"), sprint: prefs.board === "sprint" && activeSprint() ? activeSprint().id : "", type: "story" }); return; }
        if ((x = e.target.closest("[data-del-col]"))) {
            var k = x.getAttribute("data-del-col");
            PL.remember();
            plan.columns = plan.columns.filter(function (c) { return c.key !== k; });
            PL.changed(); return;
        }
        if ((x = e.target.closest(".pl-card"))) { PL.showDetails(x.getAttribute("data-id")); }
    });
    board.addEventListener("dblclick", function (e) { var c = e.target.closest(".pl-card"); if (c) PL.openTask(c.getAttribute("data-id")); });
    board.addEventListener("keydown", function (e) {
        var c = e.target.closest(".pl-card"); if (c && e.key === "Enter") PL.openTask(c.getAttribute("data-id"));
        if (e.target.matches("[data-col-name]") && e.key === "Enter") { e.preventDefault(); e.target.blur(); }
    });
    board.addEventListener("focusout", function (e) {
        if (!e.target.matches("[data-col-name]")) return;
        var c = plan.columns.filter(function (c) { return c.key === e.target.getAttribute("data-col-name"); })[0];
        var name = e.target.textContent.trim().slice(0, 40);
        if (c && name && name !== c.name) { PL.remember(); c.name = name; PL.changed(); } else if (c) e.target.textContent = c.name;
    });
    VK.on("addColumn", function () {
        PL.remember();
        var key = "c" + Date.now().toString(36);
        plan.columns.splice(Math.max(0, plan.columns.length - 1), 0, { key: key, name: "New column" });
        PL.setView("board"); PL.changed();
        var el = board.querySelector('[data-col-name="' + key + '"]');
        if (el) { el.focus(); if (document.execCommand) document.execCommand("selectAll", false, null); }
    });
    VK.on("renameColumns", function () {
        PL.setView("board");
        var el = board.querySelector("[data-col-name]");
        if (el) { el.focus(); if (document.execCommand) document.execCommand("selectAll", false, null); }
        VK.toast("Type a new name on any column, then press Enter.");
    });
    /** Selects a task and opens the details panel. */
    PL.showDetails = function (id) {
        PL.sel = [id];
        if (!prefs.details) { prefs.details = true; PL.savePrefs(); }
        PL.draw();
    };

    // ---------- the task window ----------
    var editing = null, preset = {}, preds = [], firstDue = "";
    function ddv(sel) { var h = document.getElementById(sel.slice(1) + "_value"); return h ? h.value : ""; }
    function dd(sel, v) { if (!setModernDropdownWithLabelValue(sel, v == null ? "" : String(v))) setModernDropdownWithLabelValue(sel, ""); }
    PL.ddv = ddv; PL.dd = dd;
    function fillTaskLists(t) {
        setModernDropdownWithLabelData("#tStatus", plan.columns.map(function (c) { return { value: c.key, text: c.name }; }), t ? t.status : plan.columns[0].key);
        setModernDropdownWithLabelData("#tOwner", [{ value: "", text: "Nobody yet" }].concat(PL.peopleNames().map(function (n) { return { value: n, text: n }; })), t ? t.owner : "");
        setModernDropdownWithLabelData("#tSprint", [{ value: "", text: "Backlog (no sprint)" }].concat(plan.sprints.filter(function (s) { return s.state !== "done" || (t && t.sprint === s.id); }).map(function (s) {
            return { value: s.id, text: s.name + (s.state === "active" ? " (running)" : s.state === "done" ? " (finished)" : "") };
        })), t ? t.sprint || "" : "");
        setModernDropdownWithLabelData("#pdTask", [{ value: "", text: "Pick a task" }].concat(plan.tasks.filter(function (x) { return x !== t; }).map(function (x) {
            return { value: x.id, text: (x._wbs ? x._wbs + "  " : "") + x.key + " · " + x.title };
        })), "");
    }
    function drawPreds() {
        $("tPreds").innerHTML = preds.length ? preds.map(function (d, i) {
            var x = PL.byId(d.id);
            return "<li><span class='pl-key'>" + esc(x ? x.key : "?") + "</span><b>" + esc(x ? x.title : "(deleted task)") + "</b><small>" + PL.DEPS[d.type || "FS"] + (d.lag ? (d.lag > 0 ? " + " : " − ") + PL.lagText(Math.abs(d.lag), d.lagUnit) : "") + "</small>" +
                "<button type='button' class='pl-icon-btn' data-del-pred='" + i + "' title='Remove this link' aria-label='Remove this link'><i class='fa fa-times'></i></button></li>";
        }).join("") : "<li class='vk-muted'>No links yet. This task can start any time.</li>";
    }
    $("tPreds").addEventListener("click", function (e) { var b = e.target.closest("[data-del-pred]"); if (b) { preds.splice(+b.getAttribute("data-del-pred"), 1); drawPreds(); } });
    VK.on("addPred", function () {
        var id = ddv("#pdTask"); if (!id) { VK.toast("Pick the task this one waits for.", "warning"); return; }
        var p = PL.byId(id); if (!p) return;
        if (editing && PL.wouldLoop(editing, p)) { VK.toast("That would make a circle: " + p.key + " already waits for this task.", "warning"); return; }
        if (preds.some(function (d) { return d.id === id; })) { VK.toast("That link is already there."); return; }
        var lg = PL.parseLag(getModernInputValue("#pdLag"));
        if (lg === null) { VK.toast("Type the gap as days (2), calendar days (3ed) or a share of that task (50%).", "warning"); return; }
        preds.push({ id: id, type: ddv("#pdType") || "FS", lag: lg.lag, lagUnit: lg.unit === "d" ? null : lg.unit });
        setModernDropdownWithLabelValue("#pdTask", ""); setModernInputValue("#pdLag", "");
        drawPreds();
    });
    function whenHint() {
        var t = editing;
        if (!t) { $("tWhen").textContent = "Leave the start empty and the task begins as soon as the tasks it waits for are finished."; return; }
        var bits = [];
        if (t._sum) bits.push("This is a phase: its dates come from the tasks under it.");
        else if (t.sched === "auto" && t.deps.length) bits.push("It starts when its links allow; a start you pick is the earliest it may begin.");
        if (t._crit) bits.push("It's on the critical path: a day late here makes the project a day late.");
        else if (t._slack > 0) bits.push("It can slip " + t._slack + " working day" + (t._slack === 1 ? "" : "s") + " before the project end moves.");
        if (t.bStart) bits.push("Baseline: " + nice(t.bStart) + " → " + nice(t.bDue) + ".");
        $("tWhen").textContent = bits.join(" ");
    }
    PL.openTask = function (id, pre) {
        var t = id ? PL.byId(id) : null;
        editing = t; preset = pre || {};
        fillTaskLists(t);
        setModernInputValue("#tTitle", t ? t.title : "");
        dd("#tType", t ? t.type : preset.type || "task");
        dd("#tPriority", t ? t.priority : "medium");
        dd("#tProgress", t ? Math.round((t.progress || 0) / 10) * 10 : 0);
        dd("#tPoints", t && t.points ? t.points : "");
        dd("#tSched", t ? t.sched : "auto");
        if (!t && preset.status) dd("#tStatus", preset.status);
        if (!t && preset.sprint) dd("#tSprint", preset.sprint);
        setModernDatePickerWithLabelValue("#tStart", t && t.start ? PL.dmy(t.start) : (preset.start ? PL.dmy(preset.start) : (t ? "" : PL.dmy(PL.newStart()))));
        setModernDatePickerWithLabelValue("#tDue", t && t.due ? PL.dmy(t.due) : "");
        firstDue = t && t.due ? PL.dmy(t.due) : "";
        setModernInputValue("#tDur", t ? String(t.milestone ? 0 : t.dur) : (preset.milestone ? "0" : "1"));
        setModernCheckboxValue("#tMilestone", t ? !!t.milestone : !!preset.milestone);
        setModernInputValue("#tLabels", t ? t.labels : "");
        setModernInputValue("#tNotes", t ? t.notes : "");
        preds = t ? t.deps.map(function (d) { return { id: d.id, type: d.type, lag: d.lag, lagUnit: d.lagUnit || null }; }) : [];
        drawPreds(); whenHint();
        $("tDelete").hidden = !t;
        PL.taskOpen.forEach(function (fn) { try { fn(t, preset); } catch (e) { if (window.console) console.error(e); } });
        var isSum = !!(t && t._sum);
        ["#tStart", "#tDue"].forEach(function (s) { (isSum ? disableModernDatePickerWithLabel : enableModernDatePickerWithLabel)(s); });
        var dlg = $("taskDialog");
        dlg.querySelector(".vk-dialog-titles h3").textContent = t ? t.key + " · Edit" : (preset.milestone ? "New milestone" : preset.type && preset.type !== "task" ? "New " + PL.TYPES[preset.type].toLowerCase() : "New task");
        dlg.showModal();
        setTimeout(function () { var i = document.getElementById("tTitle"); if (i) i.focus(); }, 60);
    };
    VK.on("saveTask", function () {
        var title = (getModernInputValue("#tTitle") || "").trim();
        if (!title) { VK.toast("Give the task a name.", "warning"); document.getElementById("tTitle").focus(); return; }
        var start = PL.fromDmy(getModernDatePickerWithLabelValue("#tStart")), dueText = getModernDatePickerWithLabelValue("#tDue"), due = PL.fromDmy(dueText);
        var dur = parseInt(getModernInputValue("#tDur"), 10);
        var mile = !!getModernCheckboxValue("#tMilestone");
        if (start && due && dn(due) < dn(start)) { VK.toast("The finish is before the start. Pick a later finish date.", "warning"); return; }
        var newSt = ddv("#tStatus");
        if (editing && newSt && newSt !== editing.status) for (var ci = 0; ci < PL.canMove.length; ci++) { var why = PL.canMove[ci](editing, newSt); if (why) { VK.toast(why, "warning"); return; } }
        PL.remember();
        var oldOwner = editing ? editing.owner : "", oldStat = editing ? editing.status : null;
        var isNew = !editing, t = editing || { id: PL.uid(), key: plan.key + "-" + plan.nextNum++, deps: [], comments: [], log: [], level: 0, progress: 0 };
        var changes = [];
        function set(k, v, label) { if (!isNew && String(t[k] == null ? "" : t[k]) !== String(v == null ? "" : v)) changes.push(label); t[k] = v; }
        set("title", title.slice(0, 200), "the name");
        set("type", ddv("#tType") || "task", "the type");
        var st = ddv("#tStatus") || plan.columns[0].key, oldStatus = t.status;
        set("priority", ddv("#tPriority") || "medium", "the priority");
        set("owner", ddv("#tOwner"), "the owner");
        var pts = ddv("#tPoints"); set("points", pts ? +pts : null, "the story points");
        set("sprint", ddv("#tSprint") || null, "the sprint");
        set("sched", ddv("#tSched") || "auto", "the scheduling");
        set("milestone", mile, "milestone");
        set("labels", (getModernInputValue("#tLabels") || "").trim(), "the labels");
        set("notes", (getModernInputValue("#tNotes") || "").trim(), "the notes");
        var prog = +(ddv("#tProgress") || 0);
        if (isNew || Math.round((t.progress || 0) / 10) * 10 !== prog) { set("progress", prog, "% complete"); t.status = st; PL.syncStatus(t, "progress"); }
        if (st !== oldStatus && (isNew || st !== t.status)) { if (!isNew) changes.push("the status"); t.status = st; PL.syncStatus(t, "status"); }
        if (!t.status) t.status = st;
        if (!t._sum) {
            if (mile) { t.dur = 0; t.start = start || due || t.start || null; t.due = t.start; }
            else {
                if (dueText && dueText !== firstDue) {
                    var from = start || t.start;
                    if (from) dur = Math.max(1, PL.workBetween(dn(from), dn(due)));
                }
                if (!(dur >= 1)) dur = 1;
                if (!isNew && (t.dur !== dur || String(t.start || "") !== String(start || ""))) changes.push("the dates");
                t.dur = dur;
                t.start = start || null;
                if (t.sched === "manual") { if (!t.start) t.start = ds(PL.onWork(PL.statusN())); t.due = ds(PL.addWork(dn(t.start), dur - 1)); }
            }
        }
        t.deps = preds.slice();
        PL.taskSave.forEach(function (fn) { try { var c = fn(t, isNew); if (c) changes.push(c); } catch (e) { if (window.console) console.error(e); } });
        if (isNew) {
            // a new task goes below the selected one, at the same level
            var above = preset.above ? PL.byId(preset.above) : null;
            var after = above ? null : PL.selTasks().slice(-1)[0], at = above ? plan.tasks.indexOf(above) : after ? plan.tasks.indexOf(after) + 1 + PL.descendants(after).length : plan.tasks.length;
            if (above) t.level = above.level; else if (after) t.level = after.level;
            plan.tasks.splice(at, 0, t);
            PL.logOn(t, "created it");
        } else if (changes.length) PL.logOn(t, "changed " + changes.slice(0, 4).join(", "));
        VK.closeDialog($("taskDialog"));
        PL.sel = [t.id];
        if (isNew) PL.fire("created", t);
        if (t.owner && t.owner !== oldOwner) PL.fire("assigned", t, oldOwner);
        if (!isNew && oldStat !== t.status) PL.fire("status", t, oldStat);
        if (!isNew && changes.length) PL.fire("saved", t, changes);
        PL.changed();
        VK.toast(isNew ? t.key + " added: “" + t.title + "”." : t.key + " saved.", "success");
    });
    VK.on("deleteTask", function () {
        if (!editing) return;
        var t = editing;
        VK.closeDialog($("taskDialog"));
        PL.deleteTasks([t]);
    });
    PL.deleteTasks = function (list) {
        if (!list.length) return;
        var all = [];
        list.forEach(function (t) { if (all.indexOf(t) < 0) all.push(t); PL.descendants(t).forEach(function (d) { if (all.indexOf(d) < 0) all.push(d); }); });
        var go = function () {
            PL.remember();
            var gone = {};
            all.forEach(function (t) { gone[t.id] = 1; });
            for (var i = plan.tasks.length - 1; i >= 0; i--) if (gone[plan.tasks[i].id]) plan.tasks.splice(i, 1);
            plan.tasks.forEach(function (t) { t.deps = t.deps.filter(function (d) { return !gone[d.id]; }); });
            PL.sel = [];
            PL.changed();
            VK.toast(all.length === 1 ? all[0].key + " deleted. Ctrl+Z brings it back." : all.length + " tasks deleted. Ctrl+Z brings them back.");
        };
        if (all.length > 1 && typeof confirmMessageBox === "function") {
            confirmMessageBox({ title: "Delete " + all.length + " tasks?", type: "error", icon: "warning", danger: true, confirmText: "Delete " + all.length, cancelText: "Cancel",
                text: all.length > list.length ? "The tasks under the phases you picked go too. Ctrl+Z brings them back." : "Their links go too. Ctrl+Z brings them back.", onConfirm: go });
        } else go();
    };

    // ---------- Task tab commands ----------
    VK.on("newTask", function () { PL.openTask(null, {}); });
    VK.on("newMilestone", function () { PL.openTask(null, { milestone: true }); });
    VK.on("newIssue", function (type) {
        if (type === "epic") { VK.handlers.newSummary(); return; }
        PL.openTask(null, { type: type || "story", sprint: PL.view === "board" && activeSprint() ? activeSprint().id : "" });
    });
    VK.on("newSummary", function () {
        var s = PL.selTasks().sort(function (a, b) { return plan.tasks.indexOf(a) - plan.tasks.indexOf(b); });
        PL.remember();
        var t = { id: PL.uid(), key: plan.key + "-" + plan.nextNum++, title: "New phase", type: "epic", status: plan.columns[0].key, priority: "medium", owner: "", deps: [], comments: [], log: [], level: 0, dur: 1, progress: 0, sched: "auto", notes: "", labels: "" };
        if (s.length) {
            var first = plan.tasks.indexOf(s[0]), lvl = s[0].level, block = [];
            s.forEach(function (x) { if (block.indexOf(x) < 0) block.push(x); PL.descendants(x).forEach(function (d) { if (block.indexOf(d) < 0) block.push(d); }); });
            block.sort(function (a, b) { return plan.tasks.indexOf(a) - plan.tasks.indexOf(b); });
            block.forEach(function (x) { plan.tasks.splice(plan.tasks.indexOf(x), 1); });
            t.level = lvl;
            var base = Math.min.apply(null, block.map(function (x) { return x.level; }));
            block.forEach(function (x) { x.level = x.level - base + lvl + 1; });
            plan.tasks.splice.apply(plan.tasks, [Math.min(first, plan.tasks.length), 0, t].concat(block));
        } else {
            // an empty phase gets one task under it, so it has dates
            var child = { id: PL.uid(), key: plan.key + "-" + plan.nextNum++, title: "First task", type: "task", status: plan.columns[0].key, priority: "medium", owner: "", deps: [], comments: [], log: [], level: 1, dur: 1, progress: 0, sched: "auto", notes: "", labels: "" };
            plan.tasks.push(t, child);
        }
        PL.logOn(t, "created it");
        PL.sel = [t.id];
        PL.changed();
        PL.openTask(t.id);
        VK.toast("Phase added. Its dates come from the tasks under it. Give it a name, then Save.");
    });
    VK.on("openTask", function () { var s = PL.selOrWarn("Information"); if (s.length) PL.openTask(s[0].id); });
    VK.on("deleteSel", function () { var s = PL.selOrWarn("Delete"); if (s.length) PL.deleteTasks(s); });
    VK.on("plUndo", PL.undo);
    VK.on("plRedo", PL.redo);
    VK.on("pct", function (v) {
        var s = PL.selOrWarn("a % button"); if (!s.length) return;
        PL.remember();
        s.forEach(function (t) {
            (t._sum ? PL.descendants(t).filter(function (d) { return !PL.isSummary(d); }) : [t]).forEach(function (x) { x.progress = +v; PL.syncStatus(x, "progress"); PL.logOn(x, "set it to " + v + "% complete"); });
        });
        PL.changed();
    });
    VK.on("indent", function () {
        var s = PL.selOrWarn("Indent"); if (!s.length) return;
        PL.remember();
        var moved = 0, done = {};
        s.sort(function (a, b) { return plan.tasks.indexOf(a) - plan.tasks.indexOf(b); }).forEach(function (t) {
            if (done[t.id]) return;
            var i = plan.tasks.indexOf(t), above = plan.tasks[i - 1];
            if (!above || above.level < t.level) return;
            [t].concat(PL.descendants(t)).forEach(function (x) { x.level++; done[x.id] = 1; }); moved++;
        });
        if (!moved) { VK.toast("There's no task above at the same level to go under."); return; }
        PL.changed();
    });
    VK.on("outdent", function () {
        var s = PL.selOrWarn("Outdent"); if (!s.length) return;
        PL.remember();
        var done = {};
        s.forEach(function (t) { if (t.level > 0 && !done[t.id]) [t].concat(PL.descendants(t)).forEach(function (x) { x.level--; done[x.id] = 1; }); });
        PL.changed();
    });
    VK.on("link", function () {
        var s = PL.selTasks().sort(function (a, b) { return plan.tasks.indexOf(a) - plan.tasks.indexOf(b); });
        if (s.length < 2) { VK.toast("Select two or more tasks (Ctrl+click), then Link. Each will wait for the one before it."); return; }
        PL.remember();
        var made = 0;
        for (var i = 1; i < s.length; i++) {
            var t = s[i], p = s[i - 1];
            if (t.deps.some(function (d) { return d.id === p.id; })) continue;
            if (PL.wouldLoop(t, p)) { VK.toast("Skipped " + p.key + " → " + t.key + ": it would make a circle."); continue; }
            t.deps.push({ id: p.id, type: "FS", lag: 0 }); made++;
            PL.logOn(t, "linked it to wait for " + p.key);
        }
        PL.changed();
        if (made) VK.toast(made === 1 ? "Linked. " + s[1].key + " now starts after " + s[0].key + " finishes." : made + " links made.");
    });
    VK.on("unlink", function () {
        var s = PL.selOrWarn("Unlink"); if (!s.length) return;
        PL.remember();
        var ids = {}; s.forEach(function (t) { ids[t.id] = 1; });
        var n = 0;
        plan.tasks.forEach(function (t) {
            var before = t.deps.length;
            if (s.length === 1) { if (ids[t.id]) t.deps = []; else t.deps = t.deps.filter(function (d) { return !ids[d.id]; }); }
            else t.deps = t.deps.filter(function (d) { return !(ids[t.id] && ids[d.id]); });
            n += before - t.deps.length;
        });
        PL.changed();
        VK.toast(n ? n + " link" + (n === 1 ? "" : "s") + " removed." : "No links to remove.");
    });
    VK.on("sched", function (mode) {
        var s = PL.selOrWarn("pick Auto or Manual"); if (!s.length) return;
        PL.remember();
        s.forEach(function (t) { if (!t._sum) t.sched = mode; });
        PL.changed();
        VK.toast(mode === "auto" ? "Auto: these dates now follow the links and the calendar." : "Manual: these tasks stay where you put them.");
    });
    VK.on("move", function (n) {
        var s = PL.selOrWarn("Move"); if (!s.length) return;
        PL.remember(); n = +n;
        s.forEach(function (t) {
            (t._sum ? PL.descendants(t).filter(function (d) { return !PL.isSummary(d); }) : [t]).forEach(function (x) {
                x.start = ds(PL.addWork(dn(x.start) || PL.todayN(), n));
                if (x.sched === "manual") x.due = ds(PL.addWork(dn(x.start), Math.max(0, (x.milestone ? 0 : x.dur) - 1)));
            });
        });
        PL.changed();
        VK.toast("Moved " + Math.abs(n) + " working day" + (Math.abs(n) === 1 ? "" : "s") + (n > 0 ? " later." : " earlier."));
    });
    VK.on("onTrack", function () {
        var s = PL.selTasks(); if (!s.length) s = plan.tasks.filter(function (t) { return !t._sum; });
        PL.remember();
        var st = PL.statusN(), n = 0;
        s.forEach(function (t) {
            if (t._sum) return;
            var a = dn(t.start), b = dn(t.due); if (a === null) return;
            var want = st >= b ? 100 : st < a ? 0 : Math.round(PL.workBetween(a, st) / Math.max(1, PL.workBetween(a, b)) * 100);
            if (want > (t.progress || 0)) { t.progress = want; PL.syncStatus(t, "progress"); n++; }
        });
        PL.changed();
        VK.toast(n ? n + " task" + (n === 1 ? "" : "s") + " brought up to date as of " + nice(ds(st), true) + "." : "Everything is already up to date.");
    });
    VK.on("updateProject", VK.handlers.onTrack);
    VK.on("inspect", function () {
        var s = PL.selOrWarn("Why this date?"); if (!s.length) return;
        var t = s[0], why;
        if (t._sum) why = "It's a phase: it starts with its first task (" + nice(t.start) + ") and ends with its last (" + nice(t.due) + ").";
        else if (t.sched === "manual") why = "It's manual, so it stays on the dates you typed.";
        else {
            var lim = null;
            t.deps.forEach(function (d) { var p = PL.byId(d.id); if (p && (!lim || dn(p.due) > dn(lim.due))) lim = p; });
            why = lim ? "It waits for " + lim.key + " “" + lim.title + "”, which finishes " + nice(lim.due) + "." : "It starts on the earliest date it's allowed: " + nice(t.start, true) + ".";
            if (!PL.isWork(dn(t.start) - 1)) why += " The day before is not a working day (" + PL.whyOff(dn(t.start) - 1) + ").";
        }
        VK.toast(t.key + ": " + why, "info", { duration: 8000 });
    });
    VK.on("scrollTo", function () { var s = PL.selOrWarn("Scroll to task"); if (s.length && PL.ganttScrollTo) { PL.setView("gantt"); PL.ganttScrollTo(s[0]); } });

    // ---------- the project window ----------
    VK.on("projectInfo", function () {
        setModernInputValue("#pName", $("docTitle").value);
        setModernDatePickerWithLabelValue("#pStart", plan.start ? PL.dmy(plan.start) : "");
        setModernDatePickerWithLabelValue("#pStatus", plan.statusDate ? PL.dmy(plan.statusDate) : "");
        setModernInputValue("#pKey", plan.key);
        setModernInputValue("#pDesc", plan.description || "");
        var work = 0, cost = PL.cost ? PL.cost() : 0;
        plan.tasks.forEach(function (t) { if (!t._sum) work += t._w || 0; });
        var bs = null, be = null;
        plan.tasks.forEach(function (t) { if (t.bDue) { be = be === null ? dn(t.bDue) : Math.max(be, dn(t.bDue)); bs = bs === null ? dn(t.bStart) : Math.min(bs, dn(t.bStart)); } });
        $("pStats").innerHTML = "<table class='pl-mini'><thead><tr><th></th><th>Start</th><th>Finish</th><th>Working days</th><th>Work</th><th>Cost</th></tr></thead><tbody>" +
            "<tr><th>Current</th><td>" + nice(plan.start, true) + "</td><td>" + nice(plan.end, true) + "</td><td>" + (plan.start && plan.end ? PL.workBetween(dn(plan.start), dn(plan.end)) : "-") + "</td><td>" + Math.round(work) + " h</td><td>" + PL.rupees(cost) + "</td></tr>" +
            (be !== null ? "<tr><th>Baseline</th><td>" + nice(ds(bs), true) + "</td><td>" + nice(ds(be), true) + "</td><td>" + PL.workBetween(bs, be) + "</td><td colspan='2'>set " + (plan.baselineAt ? new Date(plan.baselineAt).toLocaleDateString("en-IN") : "") + "</td></tr>" : "") +
            "</tbody></table>";
        $("projectDialog").showModal();
    });
    VK.on("saveProject", function () {
        var name = (getModernInputValue("#pName") || "").trim();
        if (!name) { VK.toast("Give the project a name.", "warning"); return; }
        var s = PL.fromDmy(getModernDatePickerWithLabelValue("#pStart"));
        if (!s) { VK.toast("Pick the date the project starts.", "warning"); return; }
        PL.remember();
        var key = (getModernInputValue("#pKey") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
        if (key && key !== plan.key) {
            var re = new RegExp("^" + plan.key + "-");
            plan.tasks.forEach(function (t) { t.key = t.key.replace(re, key + "-"); });
            plan.key = key;
        }
        $("docTitle").value = name;
        plan.start = s;
        plan.statusDate = PL.fromDmy(getModernDatePickerWithLabelValue("#pStatus")) || null;
        plan.description = (getModernInputValue("#pDesc") || "").trim();
        VK.closeDialog($("projectDialog"));
        PL.changed();
        VK.toast("Project information saved.", "success");
    });
    $("projName").title = "Click to rename";
    $("projName").addEventListener("click", function () { $("docTitle").focus(); $("docTitle").select(); });
    $("docTitle").addEventListener("change", function () { summary(); if (!PL.sandbox) VK.save(PL.content()); });

    // ---------- keyboard ----------
    document.addEventListener("keydown", function (e) {
        if (e.target.closest("input, textarea, select, [contenteditable], dialog")) return;
        var k = e.key || "";
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && k.toLowerCase() === "z") { e.preventDefault(); PL.undo(); return; }
        if ((e.ctrlKey || e.metaKey) && (k.toLowerCase() === "y" || (e.shiftKey && k.toLowerCase() === "z"))) { e.preventDefault(); PL.redo(); return; }
        if (e.ctrlKey && k === "F2") { e.preventDefault(); VK.handlers.link(); return; }
        if (e.altKey && e.shiftKey && k === "ArrowRight") { e.preventDefault(); VK.handlers.indent(); return; }
        if (e.altKey && e.shiftKey && k === "ArrowLeft") { e.preventDefault(); VK.handlers.outdent(); return; }
        if (k === "F9") { e.preventDefault(); PL.changed(); VK.toast("Dates worked out again."); return; }
        if (e.shiftKey && k === "F2") { e.preventDefault(); VK.handlers.openTask(); return; }
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (k === "Insert" || k.toLowerCase() === "n") { e.preventDefault(); PL.openTask(null, {}); return; }
        if (k === "Delete" && PL.sel.length) { e.preventDefault(); PL.deleteTasks(PL.selTasks()); return; }
        if (k === "Enter" && PL.sel.length === 1) { e.preventDefault(); PL.openTask(PL.sel[0]); return; }
        if ((k === "ArrowDown" || k === "ArrowUp") && (PL.view === "gantt" || PL.view === "list")) {
            var vis = PL.visible({ tree: PL.view === "gantt", leaves: PL.view === "list" }); if (!vis.length) return;
            var ids = vis.map(function (t) { return t.id; });
            var cur = PL.sel.length ? ids.indexOf(PL.sel[PL.sel.length - 1]) : -1;
            var nx = Math.max(0, Math.min(vis.length - 1, cur + (k === "ArrowDown" ? 1 : -1)));
            e.preventDefault(); PL.select([vis[nx].id]);
            if (PL.ganttScrollTo && PL.view === "gantt") PL.ganttScrollTo(vis[nx], true);
        }
    });

    // first paint (after the other planner files have added their drawers)
    document.querySelectorAll(".pl-pane").forEach(function (p) { p.hidden = p.getAttribute("data-view") !== PL.view; });
    $("statView").textContent = VIEWS[PL.view];
    setTimeout(function () { PL.setView(VIEWS[prefs.view] ? prefs.view : PL.view); }, 0);
})();
