/* Dhruva Planner · agile: the backlog with sprints (drag issues between them), starting and completing sprints,
   and the details panel (fields, place in the plan, sub-tasks, comments with @mentions, history). ES5 only. */
(function () {
    "use strict";
    var PL = window.PL, plan = PL.plan, $ = PL.$, esc = PL.esc, dn = PL.dn, ds = PL.ds, nice = PL.nice;

    function sprintTasks(id) { return plan.tasks.filter(function (t) { return !t._sum && !t.milestone && (t.sprint || null) === (id || null); }); }
    function pts(list) { return list.reduce(function (s, t) { return s + (t.points || 0); }, 0); }
    PL.sprintTasks = sprintTasks;

    // ---------- backlog ----------
    var host = $("backlog");
    function issueRow(t) {
        return "<div class='pl-bl-row" + (PL.isDone(t) ? " is-done" : "") + (PL.sel.indexOf(t.id) >= 0 ? " is-sel" : "") + "' draggable='true' data-id='" + esc(t.id) + "' tabindex='0'>" +
            "<span class='pl-grab' aria-hidden='true'><i class='fa fa-ellipsis-v'></i><i class='fa fa-ellipsis-v'></i></span>" + PL.typeIcon(t) +
            "<span class='pl-key'>" + esc(t.key) + "</span><span class='pl-bl-title'>" + esc(t.title) + "</span>" +
            (t._crit && !PL.isDone(t) ? "<span class='pl-chip crit' title='On the critical path'>critical</span>" : "") +
            (PL.isLate(t) ? "<span class='pl-chip late'>late</span>" : "") +
            "<span class='pl-status s-" + esc(t.status) + "'>" + esc(PL.colName(t.status)) + "</span>" +
            "<span class='pl-pts" + (t.points ? "" : " none") + "' title='Story points'>" + (t.points || "-") + "</span>" + (PL.avatar(t.owner) || "<span class='pl-av-none' title='Nobody yet'></span>") + "</div>";
    }
    function speed() {
        var done = plan.sprints.filter(function (s) { return s.state === "done" && s.donePoints != null; }).slice(-3);
        return done.length ? Math.round(done.reduce(function (a, s) { return a + s.donePoints; }, 0) / done.length) : 0;
    }
    PL.speed = speed;
    function draw() {
        if (PL.view !== "backlog") return;
        var vis = {}; PL.visible({ leaves: true }).forEach(function (t) { vis[t.id] = 1; });
        var open = plan.sprints.filter(function (s) { return s.state !== "done"; });
        var v = speed();
        var sections = open.map(function (s) {
            var list = sprintTasks(s.id).filter(function (t) { return vis[t.id]; }), p = pts(sprintTasks(s.id)), dp = pts(sprintTasks(s.id).filter(PL.isDone));
            var over = v && p > v * 1.15;
            return "<section class='pl-bl-sec" + (s.state === "active" ? " active" : "") + "' data-sprint='" + esc(s.id) + "'>" +
                "<header><div><b>" + esc(s.name) + "</b>" + (s.state === "active" ? " <span class='pl-chip run'>running</span>" : "") +
                "<small>" + nice(s.start) + " → " + nice(s.end, true) + (s.goal ? " · " + esc(s.goal) : "") + "</small></div><span class='vk-fill'></span>" +
                "<span class='pl-bl-pts" + (over ? " over" : "") + "' title='" + (over ? "More than the team usually finishes (" + v + ")" : "Points done / planned") + "'>" + dp + " / " + p + " pts" + (v ? " · team speed " + v : "") + "</span>" +
                (s.state === "active" ? "<button type='button' class='vk-btn vk-btn-primary' data-sp-complete='" + esc(s.id) + "'>Complete sprint</button>"
                    : "<button type='button' class='vk-btn vk-btn-primary' data-sp-start='" + esc(s.id) + "'" + (plan.sprints.some(function (x) { return x.state === "active"; }) ? " disabled title='Finish the running sprint first'" : "") + ">Start sprint</button>") +
                "<button type='button' class='pl-icon-btn' data-sp-edit='" + esc(s.id) + "' title='Change the name, dates or goal' aria-label='Edit sprint'><i class='fa fa-pencil'></i></button></header>" +
                "<div class='pl-bl-list' data-drop-sprint='" + esc(s.id) + "'>" + (list.length ? list.map(issueRow).join("") : "<p class='pl-bl-empty'>Drag issues here from the backlog to plan this sprint.</p>") + "</div></section>";
        }).join("");
        var back = sprintTasks(null).filter(function (t) { return vis[t.id]; });
        var crit = back.filter(function (t) { return t._crit && !PL.isDone(t); });
        var epics = plan.tasks.filter(function (t) { return t._sum; }).slice(0, 12);
        host.innerHTML = "<div class='pl-bl-main'>" +
            (open.length ? "" : "<div class='pl-tip'><i class='fa fa-lightbulb-o'></i><div><b>Plan your work in sprints.</b> A sprint is a short stretch (usually 2 weeks) with a clear goal. Make one, drag issues into it, then press Start sprint. The sprint board then shows only that work.</div><button type='button' class='vk-btn vk-btn-primary' data-cmd='newSprint'><i class='fa fa-plus'></i> New sprint</button></div>") +
            sections +
            "<section class='pl-bl-sec backlog' data-sprint=''><header><div><b>Backlog</b><small>" + back.length + " issue" + (back.length === 1 ? "" : "s") + " not in a sprint · " + pts(back) + " points</small></div><span class='vk-fill'></span>" +
            "<button type='button' class='vk-btn' data-cmd='newSprint'><i class='fa fa-plus'></i> New sprint</button><button type='button' class='vk-btn' data-cmd='newIssue' data-arg='story'><i class='fa fa-plus'></i> Issue</button></header>" +
            "<div class='pl-bl-list' data-drop-sprint=''>" + (back.length ? back.map(issueRow).join("") : "<p class='pl-bl-empty'>Nothing waiting. New issues land here.</p>") + "</div>" +
            (crit.length ? "<p class='pl-bl-warn'><i class='fa fa-exclamation-triangle'></i> " + crit.slice(0, 3).map(function (t) { return "<b>" + esc(t.key) + "</b>"; }).join(", ") + (crit.length > 3 ? " and " + (crit.length - 3) + " more" : "") + " " + (crit.length === 1 ? "is" : "are") + " on the critical path but not in a sprint yet. Plan " + (crit.length === 1 ? "it" : "them") + " soon to keep the end date.</p>" : "") +
            "</section></div>" +
            "<aside class='pl-bl-side'><h3>Epics</h3><p class='vk-muted'>Each phase on the Gantt chart is an epic.</p>" +
            (epics.length ? epics.map(function (e) {
                return "<button type='button' class='pl-epic' data-epic='" + esc(e.id) + "'><span><b>" + esc(e.title) + "</b><small>" + PL.descendants(e).filter(function (d) { return !PL.isSummary(d); }).length + " issues · " + nice(e.start) + " → " + nice(e.due) + "</small></span>" +
                    "<i class='pl-bar" + (e._crit ? " crit" : "") + "'><i style='width:" + (e.progress || 0) + "%'></i></i><em>" + (e.progress || 0) + "%</em></button>";
            }).join("") : "<p class='vk-muted'>No phases yet. Use Phase in the Task tab to group tasks.</p>") + "</aside>";
    }
    PL.onDraw(draw);

    var dragId = null;
    host.addEventListener("dragstart", function (e) { var r = e.target.closest(".pl-bl-row"); if (!r) return; dragId = r.getAttribute("data-id"); r.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragId); });
    host.addEventListener("dragend", function () { dragId = null; host.querySelectorAll(".dragging,.over").forEach(function (x) { x.classList.remove("dragging", "over"); }); });
    host.addEventListener("dragover", function (e) { var l = e.target.closest("[data-drop-sprint]"); if (!l || !dragId) return; e.preventDefault(); host.querySelectorAll(".over").forEach(function (x) { if (x !== l) x.classList.remove("over"); }); l.classList.add("over"); });
    host.addEventListener("drop", function (e) {
        var l = e.target.closest("[data-drop-sprint]"); if (!l || !dragId) return;
        e.preventDefault();
        var t = PL.byId(dragId), sid = l.getAttribute("data-drop-sprint") || null; if (!t) return;
        if ((t.sprint || null) === sid) { draw(); return; }
        PL.remember();
        t.sprint = sid;
        var sp = sid ? plan.sprints.filter(function (s) { return s.id === sid; })[0] : null;
        PL.logOn(t, sp ? "put it in " + sp.name : "moved it back to the backlog");
        PL.changed();
        VK.toast(t.key + (sp ? " is now in " + sp.name + "." : " is back in the backlog."));
    });
    host.addEventListener("click", function (e) {
        var b;
        if ((b = e.target.closest("[data-sp-start]"))) { startSprint(b.getAttribute("data-sp-start")); return; }
        if ((b = e.target.closest("[data-sp-complete]"))) { completeSprint(b.getAttribute("data-sp-complete")); return; }
        if ((b = e.target.closest("[data-sp-edit]"))) { openSprint(b.getAttribute("data-sp-edit")); return; }
        if ((b = e.target.closest("[data-epic]"))) { PL.sel = [b.getAttribute("data-epic")]; PL.setView("gantt"); PL.ganttScrollTo(PL.byId(PL.sel[0])); return; }
        if ((b = e.target.closest(".pl-bl-row"))) PL.showDetails(b.getAttribute("data-id"));
    });
    host.addEventListener("dblclick", function (e) { var r = e.target.closest(".pl-bl-row"); if (r) PL.openTask(r.getAttribute("data-id")); });
    host.addEventListener("keydown", function (e) { var r = e.target.closest(".pl-bl-row"); if (r && e.key === "Enter") PL.openTask(r.getAttribute("data-id")); });

    // ---------- sprints ----------
    var editingSprint = null;
    function openSprint(id) {
        var s = id ? plan.sprints.filter(function (x) { return x.id === id; })[0] : null;
        editingSprint = s;
        var last = plan.sprints[plan.sprints.length - 1];
        var start = s ? s.start : ds(PL.onWork(last && last.end ? dn(last.end) + 1 : PL.todayN()));
        var end = s ? s.end : ds(PL.addWork(dn(start), 9));   // two working weeks
        setModernInputValue("#sName", s ? s.name : "Sprint " + (plan.sprints.length + 1));
        setModernDatePickerWithLabelValue("#sStart", PL.dmy(start));
        setModernDatePickerWithLabelValue("#sEnd", PL.dmy(end));
        setModernInputValue("#sGoal", s ? s.goal || "" : "");
        $("sDelete").hidden = !s;
        $("sprintDialog").querySelector(".vk-dialog-titles h3").textContent = s ? "Edit " + s.name : "New sprint";
        $("sprintDialog").showModal();
    }
    VK.on("newSprint", function () { openSprint(null); });
    VK.on("saveSprint", function () {
        var name = (getModernInputValue("#sName") || "").trim(), a = PL.fromDmy(getModernDatePickerWithLabelValue("#sStart")), b = PL.fromDmy(getModernDatePickerWithLabelValue("#sEnd"));
        if (!name) { VK.toast("Give the sprint a name.", "warning"); return; }
        if (!a || !b) { VK.toast("Pick when the sprint starts and ends.", "warning"); return; }
        if (dn(b) < dn(a)) { VK.toast("The sprint ends before it starts.", "warning"); return; }
        PL.remember();
        var s = editingSprint || { id: PL.uid("s"), state: "planned", burn: {} };
        s.name = name.slice(0, 60); s.start = a; s.end = b; s.goal = (getModernInputValue("#sGoal") || "").trim();
        if (!editingSprint) plan.sprints.push(s);
        VK.closeDialog($("sprintDialog"));
        if (PL.view !== "backlog") PL.setView("backlog");
        PL.changed();
        VK.toast(editingSprint ? s.name + " saved." : s.name + " made. Drag issues into it, then press Start sprint.", "success");
    });
    VK.on("deleteSprint", function () {
        if (!editingSprint) return;
        var s = editingSprint;
        PL.remember();
        plan.tasks.forEach(function (t) { if (t.sprint === s.id) t.sprint = null; });
        plan.sprints.splice(plan.sprints.indexOf(s), 1);
        VK.closeDialog($("sprintDialog"));
        PL.changed();
        VK.toast(s.name + " deleted. Its issues are back in the backlog.");
    });
    function startSprint(id) {
        var s = id ? plan.sprints.filter(function (x) { return x.id === id; })[0] : plan.sprints.filter(function (x) { return x.state === "planned"; })[0];
        if (!s) { VK.toast("Make a sprint first (New sprint)."); return; }
        if (plan.sprints.some(function (x) { return x.state === "active"; })) { VK.toast("A sprint is already running. Complete it first."); return; }
        var list = sprintTasks(s.id);
        if (!list.length) { VK.toast("Drag some issues into " + s.name + " first.", "warning"); PL.setView("backlog"); return; }
        PL.remember();
        s.state = "active"; s.plannedPoints = pts(list); s.burn = {};
        s.burn[s.start] = pts(list.filter(function (t) { return !PL.isDone(t); }));
        PL.changed();
        PL.prefs.board = "sprint"; PL.savePrefs();
        PL.setView("board");
        VK.toast(s.name + " started with " + list.length + " issues (" + s.plannedPoints + " points). Good luck!", "success");
    }
    function completeSprint(id) {
        var s = id ? plan.sprints.filter(function (x) { return x.id === id; })[0] : plan.sprints.filter(function (x) { return x.state === "active"; })[0];
        if (!s) { VK.toast("No sprint is running."); return; }
        var list = sprintTasks(s.id), done = list.filter(PL.isDone), left = list.filter(function (t) { return !PL.isDone(t); });
        var next = plan.sprints.filter(function (x) { return x.state === "planned" && x !== s; })[0];
        var go = function () {
            PL.remember();
            s.state = "done"; s.donePoints = pts(done);
            left.forEach(function (t) { t.sprint = next ? next.id : null; PL.logOn(t, "moved it on from " + s.name); });
            PL.changed();
            PL.setView("backlog");
            VK.toast(s.name + " complete: " + done.length + " done (" + s.donePoints + " points)." + (left.length ? " " + left.length + " unfinished went to " + (next ? next.name : "the backlog") + "." : ""), "success");
        };
        if (typeof confirmMessageBox === "function") confirmMessageBox({
            title: "Complete " + s.name + "?", icon: "check", type: "info", confirmText: "Complete sprint", cancelText: "Not yet", asHtml: true,
            text: "<p>" + done.length + " issue" + (done.length === 1 ? "" : "s") + " done (" + pts(done) + " points).</p>" + (left.length ? "<p>" + left.length + " not finished. They move to " + esc(next ? next.name : "the backlog") + ".</p>" : ""),
            onConfirm: go
        }); else go();
    }
    VK.on("startSprint", function () { startSprint(null); });
    VK.on("completeSprint", function () { completeSprint(null); });

    // ---------- details panel ----------
    var panel = $("issuePanel"), shell = document.querySelector(".pl-shell");
    function field(k, v) { return "<div class='pl-ip-f'><span>" + k + "</span><b>" + v + "</b></div>"; }
    function mentions(text) {
        return esc(text).replace(/@([A-Za-z][A-Za-z .'-]{1,40}?)(?=[\s,.!?:;]|$)/g, function (m, name) {
            var hit = PL.peopleNames().filter(function (n) { return n.toLowerCase().indexOf(name.toLowerCase().trim()) === 0; })[0];
            return hit ? "<span class='pl-mention'>@" + esc(hit) + "</span>" + esc(name.slice(hit.length)) : m;
        });
    }
    function when(at) {
        var d = new Date(at), now = new Date(), mins = Math.round((now - d) / 6e4);
        if (mins < 1) return "just now"; if (mins < 60) return mins + " min ago";
        if (mins < 60 * 24 && d.getDate() === now.getDate()) return "today " + d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
        return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) + " " + d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
    }
    function drawPanel() {
        var show = !!PL.prefs.details;
        panel.hidden = !show;
        shell.classList.toggle("with-panel", show);
        if (!show) return;
        var t = PL.selTasks()[0];
        if (!t) {
            $("ipKey").textContent = "Details";
            $("ipBody").innerHTML = "<p class='pl-ip-empty'><i class='fa fa-hand-pointer-o'></i>Click a task, card or issue to see its details, comments and history here.</p>";
            panel.querySelector(".pl-panel-comment").hidden = true;
            return;
        }
        panel.querySelector(".pl-panel-comment").hidden = false;
        $("ipKey").innerHTML = PL.typeIcon(t) + " " + esc(t.key);
        var waits = t.deps.map(function (d) { return PL.byId(d.id); }).filter(Boolean);
        var blocks = plan.tasks.filter(function (x) { return x.deps.some(function (d) { return d.id === t.id; }); });
        var sp = t.sprint ? plan.sprints.filter(function (s) { return s.id === t.sprint; })[0] : null;
        var kids = PL.children(t);
        var statusBtns = plan.columns.map(function (c) { return "<button type='button' class='pl-seg" + (t.status === c.key ? " on" : "") + "' data-ip-status='" + esc(c.key) + "'>" + esc(c.name) + "</button>"; }).join("");
        var planBox = t._crit && !PL.isDone(t)
            ? "<div class='pl-ip-plan crit'><b>On the critical path</b><p>A day late here makes the whole project a day late.</p>"
            : "<div class='pl-ip-plan'><b>" + (PL.isDone(t) ? "Done" : t._slack > 0 ? "Can slip " + t._slack + " working day" + (t._slack === 1 ? "" : "s") : "In the plan") + "</b>";
        planBox += (waits.length ? "<p>Waits for " + waits.map(function (w) { return "<a href='#' data-goto='" + esc(w.id) + "'>" + esc(w.key) + "</a>"; }).join(", ") + ".</p>" : "") +
            (blocks.length ? "<p>" + blocks.map(function (w) { return "<a href='#' data-goto='" + esc(w.id) + "'>" + esc(w.key) + "</a>"; }).join(", ") + " wait" + (blocks.length === 1 ? "s" : "") + " for it.</p>" : "") +
            "<button type='button' class='vk-link-btn' data-ip-gantt='" + esc(t.id) + "'><i class='fa fa-align-left'></i> Show on the Gantt chart</button></div>";
        $("ipBody").innerHTML =
            "<h2 class='pl-ip-title'>" + esc(t.title) + "</h2>" +
            (t._sum ? "" : "<div class='pl-ip-status' role='group' aria-label='Status'>" + statusBtns + "</div>") +
            planBox +
            "<div class='pl-ip-fields'>" +
            field("Type", PL.typeChip(t)) + field("Owner", t.owner ? PL.avatar(t.owner, "sm") + " " + esc(t.owner) : "<span class='vk-muted'>Nobody yet</span>") +
            field("Priority", "<span class='pl-pri pri-" + esc(t.priority) + "'>" + PL.PRI[t.priority] + "</span>") +
            field("Dates", nice(t.start) + " → " + nice(t.due, true) + (t.milestone ? "" : " · " + t.dur + " d")) +
            (t.bStart ? field("Baseline", nice(t.bStart) + " → " + nice(t.bDue)) : "") +
            field("% complete", (PL.isDone(t) ? 100 : t.progress || 0) + "%") +
            (t._sum ? "" : field("Sprint", sp ? esc(sp.name) : "<span class='vk-muted'>Backlog</span>")) +
            field("Story points", t._sum ? (t._pts || "-") : t.points || "<span class='vk-muted'>-</span>") +
            (PL.costOf && PL.costOf(t) ? field("Cost", PL.rupees(PL.costOf(t))) : "") +
            (t.labels ? field("Labels", t.labels.split(",").map(function (l) { return "<span class='pl-label'>" + esc(l.trim()) + "</span>"; }).join("")) : "") +
            "</div>" +
            (t.notes ? "<h3>Notes</h3><p class='pl-ip-notes'>" + esc(t.notes).replace(/\n/g, "<br>") + "</p>" : "") +
            (kids.length ? "<h3>Under this phase · " + kids.filter(PL.isDone).length + " of " + kids.length + " done</h3><ul class='pl-ip-kids'>" + kids.map(function (k) {
                return "<li><a href='#' data-goto='" + esc(k.id) + "'>" + (PL.isDone(k) ? "<i class='fa fa-check-circle'></i>" : "<i class='fa fa-circle-o'></i>") + "<span class='pl-key'>" + esc(k.key) + "</span>" + esc(k.title) + "</a></li>";
            }).join("") + "</ul>" : "") +
            "<h3>Comments · " + t.comments.length + "</h3>" +
            (t.comments.length ? "<ul class='pl-ip-comments'>" + t.comments.map(function (c) {
                return "<li>" + PL.avatar(c.by, "sm") + "<div><b>" + esc(c.by) + "</b> <small>" + when(c.at) + "</small><p>" + mentions(c.text) + "</p></div></li>";
            }).join("") + "</ul>" : "<p class='vk-muted'>No comments yet.</p>") +
            "<h3>History</h3><ul class='pl-ip-log'>" + t.log.slice(-12).reverse().map(function (l) {
                return "<li><b>" + esc(l.by) + "</b> " + esc(l.text) + " <small>" + when(l.at) + "</small></li>";
            }).join("") + (t.log.length ? "" : "<li class='vk-muted'>Nothing yet.</li>") + "</ul>";
    }
    PL.onDraw(drawPanel);
    $("ipBody").addEventListener("click", function (e) {
        var b;
        if ((b = e.target.closest("[data-ip-status]"))) { var t = PL.selTasks()[0]; if (t) PL.moveToColumn(t.id, b.getAttribute("data-ip-status")); return; }
        if ((b = e.target.closest("[data-goto]"))) { e.preventDefault(); PL.select([b.getAttribute("data-goto")]); return; }
        if ((b = e.target.closest("[data-ip-gantt]"))) { PL.setView("gantt"); PL.ganttScrollTo(PL.byId(b.getAttribute("data-ip-gantt"))); }
    });
    VK.on("addComment", function () {
        var t = PL.selTasks()[0]; if (!t) return;
        var text = (getModernInputValue("#ipComment") || "").trim();
        if (!text) { VK.toast("Type a comment first."); return; }
        PL.remember();
        t.comments.push({ by: VK.me || "Someone", at: new Date().toISOString(), text: text.slice(0, 2000) });
        var named = [];
        PL.peopleNames().forEach(function (n) { if (text.toLowerCase().indexOf("@" + n.toLowerCase().split(" ")[0]) >= 0 && named.indexOf(n) < 0) named.push(n); });
        PL.logOn(t, "commented" + (named.length ? " and mentioned " + named.join(", ") : ""));
        setModernInputValue("#ipComment", "");
        PL.changed();
        VK.toast(named.length ? "Comment posted. " + named.join(", ") + " will see it on " + t.key + "." : "Comment posted.");
    });
})();
