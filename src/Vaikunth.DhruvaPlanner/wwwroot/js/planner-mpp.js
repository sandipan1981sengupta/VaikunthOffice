/* Dhruva Planner · round 4, the rest of the desktop-planner toolkit:
   row editing (insert above, right-click menu, cut/copy/paste, fill down, inactive, split), date limits, deadlines,
   task types and effort, calendars, repeating tasks, actuals (update tasks / update project), 11 baselines, earned value,
   materials, fixed cost and overtime, a shared team pool, links to other projects, projects inside projects,
   your own tables with grouping and formula columns, a timeline strip and page setup for printing.
   Our own names and look throughout. ES5 only. */
(function () {
    "use strict";
    var PL = window.PL, plan = PL.plan, $ = PL.$, esc = PL.esc, dn = PL.dn, ds = PL.ds, nice = PL.nice;
    function num(v) { var n = parseFloat(String(v == null ? "" : v).replace(/[^0-9.\-]/g, "")); return isNaN(n) ? null : n; }
    function dpv(sel) { return PL.fromDmy(getModernDatePickerWithLabelValue(sel)); }
    function dps(sel, iso) { setModernDatePickerWithLabelValue(sel, iso ? PL.dmy(iso) : ""); }
    function hoursOf(t) { var c = PL.calOf(t); return (c && c.hours) || plan.calendar.hours || 8; }
    function leafs() { return plan.tasks.filter(function (t) { return !t._sum; }); }
    function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
    /** Runs fn when the modern dropdown #id changes (it signals through jQuery). */
    function onDd(id, fn) {
        if (window.jQuery) window.jQuery(document).on("change", "#" + id + "_value", function () { fn(); });
        else document.addEventListener("change", function (e) { if (e.target && e.target.id === id + "_value") fn(); });
    }

    plan.calendars = plan.calendars || [];
    plan.baselines = plan.baselines || {};

    // =====================================================================================
    // cost: work + overtime + materials and per-use costs + fixed cost (inactive tasks cost nothing)
    // =====================================================================================
    PL.costOf = function (t) {
        if (t.inactive) return 0;
        if (t._sum) { var c = 0; PL.descendants(t).forEach(function (d) { if (!PL.isSummary(d)) c += PL.costOf(d); }); return c + (+t.fixedCost || 0); }
        var total = +t.fixedCost || 0, p = PL.person(t.owner);
        if (p) {
            if (p.kind === "cost" || p.kind === "material") total += +p.rate || 0;
            else {
                var ot = Math.max(0, +t.ot || 0), reg = Math.max(0, (t._w || 0) - ot);
                total += reg * (+p.rate || 0) + ot * (+(p.otRate || p.rate) || 0);
            }
        }
        (t.mats || []).forEach(function (m) { var r = PL.person(m.name); if (r) total += (+m.qty || 1) * (+r.rate || 0); });   // material: quantity × price; cost: uses × amount
        return total;
    };

    // =====================================================================================
    // the Gantt chart: pauses, deadlines, limits, inactive rows, links to other projects, projects inside
    // =====================================================================================
    PL.barExtra.push(function (t, x, W, bar) {
        var out = bar;
        if (!t._sum && t.pauses && t.pauses.length) t.pauses.forEach(function (p) {
            var a = Math.max(dn(p.s), t._s), b = Math.min(dn(p.e), t._f);
            if (b >= a) out += "<i class='pl-gb-gap' style='left:" + x(a) + "px;width:" + (b - a + 1) * W + "px' title='Paused " + esc(nice(p.s) + " → " + nice(p.e)) + "'></i>";
        });
        if (t.deadline) out += "<i class='pl-g-deadline" + (t._dlMiss ? " miss" : "") + "' style='left:" + (x(dn(t.deadline)) + W - 6) + "px' title='Deadline " + esc(nice(t.deadline, true)) + (t._dlMiss ? " · it finishes after this" : "") + "'></i>";
        if (t.cType && t.cType !== "alap" && t.cDate) out += "<i class='fa fa-thumb-tack pl-g-limit" + (t._cBad ? " bad" : "") + "' style='left:" + (x(t._s) - 14) + "px' title='" + esc(PL.CONSTRAINTS[t.cType] + " " + nice(t.cDate, true) + (t._cBad ? "\n" + t._cBad : "")) + "'></i>";
        if (t.ext) out += "<i class='fa fa-external-link pl-g-ext' style='left:" + (x(t._s) - (t.cType ? 28 : 14)) + "px' title='" + esc("Waits for " + t.ext.key + " “" + t.ext.title + "” in " + t.ext.docTitle + (t.ext.due ? ", finishing " + nice(t.ext.due, true) : "")) + "'></i>";
        return out;
    });
    PL.rowClass.push(function (t) { return (t.inactive ? "inactive" : "") + (t.sub ? " pl-subproj" : "") + (t._cBad ? " limit-bad" : ""); });
    PL.ganttCols.push(
        { k: "work", label: "Work", w: 70, fn: function (t) { return t._w ? Math.round(t._w * 10) / 10 + " h" : ""; } },
        { k: "deadline", label: "Deadline", w: 84, fn: function (t) { return t.deadline ? "<span class='" + (t._dlMiss ? "pl-late" : "") + "'>" + nice(t.deadline) + "</span>" : ""; } },
        { k: "limit", label: "Date limit", w: 140, fn: function (t) { return t.cType ? esc(PL.CONSTRAINTS[t.cType] + (t.cDate ? " " + nice(t.cDate) : "")) : ""; } }
    );

    // =====================================================================================
    // insert above, repeating tasks
    // =====================================================================================
    VK.on("insertAbove", function () {
        var s = PL.selTasks()[0];
        if (!s) { PL.openTask(null, {}); return; }
        PL.openTask(null, { above: s.id });
    });
    VK.on("recurTask", function () {
        setModernInputValue("#rcName", "Weekly review"); PL.dd("#rcEvery", "week"); PL.dd("#rcDay", "1"); setModernInputValue("#rcDur", "1");
        dps("#rcFrom", PL.newStart()); dps("#rcTo", plan.end || "");
        setModernDropdownWithLabelData("#rcOwner", [{ value: "", text: "Nobody yet" }].concat(PL.peopleNames().map(function (n) { return { value: n, text: n }; })), "");
        $("recurDialog").showModal();
    });
    VK.on("recurGo", function () {
        var name = (getModernInputValue("#rcName") || "").trim();
        if (!name) { VK.toast("Give the task a name.", "warning"); return; }
        var every = PL.ddv("#rcEvery") || "week", wd = +(PL.ddv("#rcDay") || 1), dur = Math.max(1, parseInt(getModernInputValue("#rcDur"), 10) || 1);
        var from = dn(dpv("#rcFrom") || PL.newStart()), to = dn(dpv("#rcTo") || plan.end || ds(from + 90));
        if (to < from) { VK.toast("The finish is before the start. Pick a later finish date.", "warning"); return; }
        var days = [], n = from, g = 0;
        if (every === "day") { for (n = PL.onWork(from); n <= to && days.length < 100 && g++ < 2000; n = PL.addWork(n, 1)) days.push(n); }
        else if (every === "month") {
            var d0 = new Date(from * PL.DAY);
            for (var m = 0; m < 100; m++) {
                var first = Math.round(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + m, 1) / PL.DAY);
                var k = first + ((wd - new Date(first * PL.DAY).getUTCDay() + 7) % 7);   // first such weekday of the month
                if (k > to) break; if (k >= from) days.push(PL.onWork(k));
            }
        } else {
            var step = every === "2week" ? 14 : 7;
            n = from + ((wd - new Date(from * PL.DAY).getUTCDay() + 7) % 7);
            for (; n <= to && days.length < 100; n += step) days.push(PL.onWork(n));
        }
        if (!days.length) { VK.toast("No dates fall between From and Until.", "warning"); return; }
        PL.remember();
        var owner = PL.ddv("#rcOwner"), after = PL.selTasks().slice(-1)[0];
        var at = after ? plan.tasks.indexOf(after) + 1 + PL.descendants(after).length : plan.tasks.length, lvl = after ? after.level : 0;
        var head = { id: PL.uid(), key: plan.key + "-" + plan.nextNum++, title: name + " (repeats)", type: "task", deps: [], comments: [], log: [], level: lvl, progress: 0,
            recur: { every: every, day: wd, from: ds(from), to: ds(to), dur: dur } };
        var rows = [head];
        days.forEach(function (d, i) {
            rows.push({ id: PL.uid(), key: plan.key + "-" + plan.nextNum++, title: name + " " + (i + 1), type: "task", deps: [], comments: [], log: [], level: lvl + 1, progress: 0,
                owner: owner, dur: dur, start: ds(d), cType: "snet", cDate: ds(d) });
        });
        plan.tasks.splice.apply(plan.tasks, [at, 0].concat(rows));
        PL.logOn(head, "added a repeating task, " + days.length + " times");
        PL.normalize(); VK.closeDialog($("recurDialog")); PL.sel = [head.id]; PL.changed();
        VK.toast("“" + name + "” added " + plural(days.length, "time") + ", from " + nice(ds(days[0])) + " to " + nice(ds(days[days.length - 1]), true) + ".", "success");
    });

    // =====================================================================================
    // cut, copy, paste, fill down, inactive
    // =====================================================================================
    var clip = null;   // { rows: [copies], cut: [ids] }
    function withKids(list) {
        var out = [], seen = {};
        plan.tasks.forEach(function (t) {
            if (seen[t.id]) return;
            if (list.indexOf(t) >= 0) { [t].concat(PL.descendants(t)).forEach(function (x) { if (!seen[x.id]) { seen[x.id] = 1; out.push(x); } }); }
        });
        return out;
    }
    function copySel(cut) {
        var s = PL.selOrWarn(cut ? "Cut" : "Copy"); if (!s.length) return;
        var rows = withKids(s);
        clip = { rows: JSON.parse(JSON.stringify(rows, function (k, v) { return k.charAt(0) === "_" ? undefined : v; })), cut: cut ? rows.map(function (t) { return t.id; }) : null };
        try { if (navigator.clipboard) navigator.clipboard.writeText(rows.map(function (t) { return new Array(t.level + 1).join("\t") + t.title + "\t" + (t.dur || 0) + "d\t" + (t.start || "") + "\t" + (t.due || "") + "\t" + (t.owner || ""); }).join("\n")).catch(function () { }); } catch (e) { }
        VK.toast(plural(rows.length, "task") + (cut ? " cut. Click where they go, then Paste." : " copied. Click where they go, then Paste."));
    }
    VK.on("copyTasks", function () { copySel(false); });
    VK.on("cutTasks", function () { copySel(true); });
    VK.on("pasteTasks", function () {
        if (!clip || !clip.rows.length) { VK.toast("Copy or cut some tasks first.", "warning"); return; }
        var target = PL.selTasks().slice(-1)[0];
        if (target && clip.cut && clip.cut.indexOf(target.id) >= 0) { VK.toast("Pick a row outside the tasks you cut.", "warning"); return; }
        PL.remember();
        var minL = Math.min.apply(null, clip.rows.map(function (t) { return t.level; }));
        var base = target ? target.level : 0, rows;
        if (clip.cut) {
            rows = clip.cut.map(PL.byId).filter(Boolean);
            rows.forEach(function (t) { plan.tasks.splice(plan.tasks.indexOf(t), 1); });
            var cl = {}; clip.rows.forEach(function (c) { cl[c.id] = c.level; });
            rows.forEach(function (t) { t.level = base + (cl[t.id] - minL); });
        } else {
            var map = {};
            rows = clip.rows.map(function (c) { var t = JSON.parse(JSON.stringify(c)); map[c.id] = t.id = PL.uid(); t.key = plan.key + "-" + plan.nextNum++; t.level = base + (c.level - minL); t.comments = []; t.log = []; t.worklog = []; t.signoff = null; t.files = []; return t; });
            rows.forEach(function (t) { t.deps = (t.deps || []).filter(function (d) { return map[d.id]; }).map(function (d) { return { id: map[d.id], type: d.type, lag: d.lag }; }); t.links = []; });
        }
        var at = target ? plan.tasks.indexOf(target) + 1 + PL.descendants(target).length : plan.tasks.length;
        plan.tasks.splice.apply(plan.tasks, [at, 0].concat(rows));
        rows.forEach(function (t) { PL.logOn(t, clip.cut ? "moved it" : "pasted it"); });
        if (clip.cut) clip = null;
        PL.normalize(); PL.sel = rows.map(function (t) { return t.id; }); PL.changed();
        VK.toast(plural(rows.length, "task") + " pasted.", "success");
    });
    VK.on("fillDown", function () {
        var s = PL.selTasks().filter(function (t) { return !t._sum; });
        if (s.length < 2) { VK.toast("Select two or more tasks: the first one is copied to the rest.", "warning"); return; }
        PL.remember();
        var src = s[0];
        s.slice(1).forEach(function (t) {
            ["owner", "dur", "progress", "sched", "type", "priority", "cal", "units", "elapsed", "est", "sprint"].forEach(function (k) { if (src[k] !== undefined) t[k] = src[k]; });
            PL.syncStatus(t, "progress"); PL.logOn(t, "filled it from " + src.key);
        });
        PL.changed();
        VK.toast("Owner, length and % complete of " + src.key + " copied to " + plural(s.length - 1, "task") + ".", "success");
    });
    VK.on("toggleInactive", function () {
        var s = PL.selOrWarn("Inactive"); if (!s.length) return;
        PL.remember();
        var on = !s[0].inactive;
        s.forEach(function (t) { [t].concat(PL.descendants(t)).forEach(function (x) { x.inactive = on; }); PL.logOn(t, on ? "made it inactive" : "made it active again"); });
        PL.changed();
        VK.toast(on ? plural(s.length, "task") + " made inactive: kept in the plan, but no dates move and nothing is costed." : plural(s.length, "task") + " active again.");
    });
    document.addEventListener("keydown", function (e) {
        if (e.target.closest("input, textarea, select, [contenteditable], dialog")) return;
        if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
        if (["gantt", "list", "sheet"].indexOf(PL.view) < 0) return;
        var k = (e.key || "").toLowerCase(), h = { c: "copyTasks", x: "cutTasks", v: "pasteTasks", d: "fillDown" }[k];
        if (!h) return;
        if ((k === "c" || k === "x") && !PL.sel.length) return;
        if (k === "c" && window.getSelection && String(window.getSelection())) return;   // copying page text
        e.preventDefault(); VK.handlers[h]();
    });

    // =====================================================================================
    // split (pauses)
    // =====================================================================================
    var splitting = null;
    function drawPauses() {
        var t = splitting;
        $("spList").innerHTML = (t.pauses || []).length ? t.pauses.map(function (p, i) {
            return "<li><i class='fa fa-pause'></i> " + esc(nice(p.s, true) + " → " + nice(p.e, true)) + " <button type='button' class='vk-link-btn' data-unpause='" + i + "'>Remove</button></li>";
        }).join("") : "<li class='vk-muted'>No pauses yet.</li>";
    }
    VK.on("splitTask", function () {
        var t = PL.selOrWarn("Split task")[0]; if (!t) return;
        if (t._sum || t.milestone) { VK.toast("Phases and milestones can't be split. Pick a task.", "warning"); return; }
        splitting = t;
        $("spWhich").textContent = t.key + " · " + t.title + " · " + nice(t.start) + " → " + nice(t.due, true);
        dps("#spFrom", ds(PL.addWork(dn(t.start), Math.max(1, Math.floor((t.dur || 1) / 2)))));
        setModernInputValue("#spDays", "5");
        drawPauses();
        $("splitDialog").showModal();
    });
    VK.on("splitGo", function () {
        var t = splitting; if (!t) return;
        var from = dpv("#spFrom"), days = parseInt(getModernInputValue("#spDays"), 10);
        if (!from) { VK.toast("Pick the date first.", "warning"); return; }
        if (!(days >= 1)) { VK.toast("Type how many days the pause lasts.", "warning"); return; }
        PL.remember();
        t.pauses = (t.pauses || []).concat([{ s: from, e: ds(dn(from) + days - 1) }]);
        PL.logOn(t, "paused it from " + nice(from) + " for " + plural(days, "day"));
        PL.changed(); drawPauses();
        VK.toast(t.key + " now pauses " + nice(from) + " and finishes " + nice(t.due, true) + ".", "success");
    });
    $("spList").addEventListener("click", function (e) {
        var b = e.target.closest("[data-unpause]"); if (!b || !splitting) return;
        PL.remember(); splitting.pauses.splice(+b.getAttribute("data-unpause"), 1); PL.changed(); drawPauses();
    });

    // =====================================================================================
    // the task window: date limit, deadline, what stays fixed, calendar, overtime, costs, materials
    // =====================================================================================
    var mats = [], openWork = null, openUnits = null;
    function calOptions(first) { return [{ value: "", text: first }].concat(plan.calendars.map(function (c) { return { value: c.id, text: c.name }; })); }
    function drawMats() {
        $("tMats").innerHTML = mats.map(function (m, i) {
            var r = PL.person(m.name);
            return "<li><i class='fa fa-cube'></i> " + esc(m.name) + " · " + esc(m.qty) + (r && r.kind === "material" ? " × " + PL.rupees(+r.rate || 0) : r ? " use(s) × " + PL.rupees(+r.rate || 0) : "") +
                " <button type='button' class='vk-link-btn' data-unmat='" + i + "'>Remove</button></li>";
        }).join("");
    }
    function limitHint(t) {
        var bits = [];
        if (t && t._cBad) bits.push("<span class='c-late'><i class='fa fa-exclamation-triangle'></i> " + esc(t._cBad) + "</span>");
        if (t && t._dlMiss) bits.push("<span class='c-late'><i class='fa fa-flag'></i> It finishes after its deadline.</span>");
        if (t && t.ext) bits.push("<i class='fa fa-external-link'></i> Waits for " + esc(t.ext.key + " “" + t.ext.title + "” in " + t.ext.docTitle) + ".");
        if (t && t._w) bits.push("Work now: " + Math.round(t._w * 10) / 10 + " h at " + (t.units || 100) + "% of a " + hoursOf(t) + "-hour day.");
        $("tLimitHint").innerHTML = bits.join("<br>");
    }
    PL.taskOpen.push(function (t) {
        PL.dd("#tCType", t ? t.cType || "" : "");
        dps("#tCDate", t ? t.cDate : ""); dps("#tDeadline", t ? t.deadline : "");
        PL.dd("#tTType", t ? t.ttype || "units" : "units");
        setModernInputValue("#tUnits", t && t.units ? String(t.units) : "");
        setModernInputValue("#tWork", t && t.work != null ? String(t.work) : "");
        setModernDropdownWithLabelData("#tCal", calOptions("Owner's or project's"), t ? t.cal || "" : "");
        setModernInputValue("#tOt", t && t.ot ? String(t.ot) : "");
        setModernInputValue("#tFixed", t && t.fixedCost ? String(t.fixedCost) : "");
        setModernCheckboxValue("#tEffort", !!(t && t.effort));
        setModernCheckboxValue("#tElapsed", !!(t && t.elapsed));
        setModernCheckboxValue("#tEst", !!(t && t.est));
        setModernCheckboxValue("#tInactive", !!(t && t.inactive));
        setModernCheckboxValue("#tTimeline", !!(t && t.timeline));
        setModernDropdownWithLabelData("#tMat", [{ value: "", text: "Pick one" }].concat(plan.people.filter(function (p) { return p.kind === "material" || p.kind === "cost"; }).map(function (p) { return { value: p.name, text: p.name + (p.kind === "material" ? " (material)" : " (cost)") }; })), "");
        setModernInputValue("#tMatQty", "");
        mats = t && t.mats ? t.mats.map(function (m) { return { name: m.name, qty: m.qty }; }) : [];
        openWork = t ? t._w : null; openUnits = t ? t.units || 100 : 100;
        drawMats(); limitHint(t);
    });
    VK.on("addMat", function () {
        var n = PL.ddv("#tMat"), q = num(getModernInputValue("#tMatQty"));
        if (!n) { VK.toast("Pick a material or cost first. Add them in the Resource sheet.", "warning"); return; }
        mats.push({ name: n, qty: q > 0 ? q : 1 }); setModernInputValue("#tMatQty", ""); drawMats();
    });
    $("tMats").addEventListener("click", function (e) { var b = e.target.closest("[data-unmat]"); if (b) { mats.splice(+b.getAttribute("data-unmat"), 1); drawMats(); } });
    PL.taskSave.push(function (t) {
        var ch = [];
        function set(k, v, label) { var a = t[k] == null || t[k] === false ? "" : String(t[k]), b = v == null || v === false ? "" : String(v); if (a !== b) { ch.push(label); t[k] = v; } }
        var ct = PL.ddv("#tCType") || "", cd = dpv("#tCDate");
        if (ct && ct !== "alap" && !cd) { cd = ct === "fnet" || ct === "fnlt" || ct === "mfo" ? t.due || t.start : t.start; }
        set("cType", ct || null, "the date limit"); set("cDate", ct && ct !== "alap" ? cd || null : null, "the limit date");
        set("deadline", dpv("#tDeadline") || null, "the deadline");
        set("cal", PL.ddv("#tCal") || null, "the calendar");
        set("effort", !!getModernCheckboxValue("#tEffort"), "effort-driven");
        set("elapsed", !!getModernCheckboxValue("#tElapsed"), "calendar days");
        set("est", !!getModernCheckboxValue("#tEst"), "rough guess");
        set("inactive", !!getModernCheckboxValue("#tInactive"), "inactive");
        set("timeline", !!getModernCheckboxValue("#tTimeline"), "the timeline");
        var ot = num(getModernInputValue("#tOt")); set("ot", ot > 0 ? ot : null, "overtime");
        var fx = num(getModernInputValue("#tFixed")); set("fixedCost", fx > 0 ? fx : null, "the fixed cost");
        var before = JSON.stringify(t.mats || []); t.mats = mats.length ? mats.slice() : null; if (JSON.stringify(t.mats || []) !== before) ch.push("the materials");
        // what stays fixed: time given, length or work
        var tt = PL.ddv("#tTType") || "units"; set("ttype", tt === "units" ? null : tt, "what stays fixed");
        var units = num(getModernInputValue("#tUnits")); units = units > 0 ? Math.min(300, Math.round(units)) : 100;
        var workTyped = num(getModernInputValue("#tWork")), H = hoursOf(t), dur = Math.max(1, t.dur || 1);
        if (!t._sum && !t.milestone) {
            var unitsChanged = units !== openUnits, workChanged = workTyped != null && workTyped !== (t.work != null ? +t.work : null) && Math.abs(workTyped - (openWork || 0)) > 0.01;
            var otH = t.ot || 0;
            if (tt === "work") {
                var w = workTyped != null ? workTyped : (openWork || dur * H * units / 100);
                t.work = w; t.dur = Math.max(1, Math.ceil((w - otH) / (H * units / 100) - 1e-9));
            } else if (tt === "dur") {
                if (workChanged) { units = Math.max(1, Math.round(workTyped / (dur * H) * 100)); t.work = workTyped; }
                else if (unitsChanged) t.work = null;
            } else {
                if (workChanged) { t.work = workTyped; t.dur = Math.max(1, Math.ceil((workTyped - otH) / (H * units / 100) - 1e-9)); }
                else if (unitsChanged && t.effort && openWork) { t.work = openWork; t.dur = Math.max(1, Math.ceil((openWork - otH) / (H * units / 100) - 1e-9)); }
                else if (workTyped == null) t.work = null;
            }
            if (otH && tt !== "work" && t.work != null) t.dur = Math.max(1, Math.ceil((t.work - otH) / (H * units / 100) - 1e-9));
        }
        set("units", units === 100 ? null : units, "the time given");
        return ch.length ? ch.join(", ") : null;
    });

    // =====================================================================================
    // update tasks (actuals) and update project
    // =====================================================================================
    var updList = [];
    VK.on("updateTasks", function () {
        updList = PL.selOrWarn("Update tasks").filter(function (t) { return !t._sum; }); if (!updList.length) return;
        var t = updList[0];
        $("updWhich").textContent = updList.length === 1 ? t.key + " · " + t.title + " · planned " + nice(t.start) + " → " + nice(t.due, true) : plural(updList.length, "task") + " selected. What you fill in goes to all of them.";
        PL.dd("#updPct", Math.round((PL.isDone(t) ? 100 : t.progress || 0) / 10) * 10);
        dps("#updStart", t.aStart || (t.progress > 0 ? t.start : "")); dps("#updFinish", t.aFinish || "");
        setModernInputValue("#updLeft", ""); setModernInputValue("#updNote", "");
        $("updDialog").showModal();
    });
    VK.on("updGo", function () {
        var pct = +(PL.ddv("#updPct") || 0), a = dpv("#updStart"), f = dpv("#updFinish"), left = parseInt(getModernInputValue("#updLeft"), 10), note = (getModernInputValue("#updNote") || "").trim();
        if (a && f && dn(f) < dn(a)) { VK.toast("The finish is before the start. Pick a later finish date.", "warning"); return; }
        if (f && dn(f) > PL.todayN()) { VK.toast("An actual finish can't be in the future.", "warning"); return; }
        PL.remember();
        updList.forEach(function (t) {
            if (f) { t.aFinish = f; pct = 100; if (!a && !t.aStart) t.aStart = t.start; }
            if (a) t.aStart = a;
            if (pct > 0 && !t.aStart) t.aStart = t.start;
            if (pct === 0 && !a && !f) { t.aStart = null; t.aFinish = null; }
            if (left >= 0 && !f) {
                var R = PL.dayRules(t), st = dn(t.aStart || t.start), done = t.aStart ? Math.max(0, R.between(st, Math.min(PL.statusN(), dn(t.due)))) : 0;
                t.dur = Math.max(1, done + left);
                if (left === 0) { pct = 100; t.aFinish = ds(PL.statusN()); }
                else if (done) pct = Math.min(99, Math.round(done / t.dur * 100));
            }
            t.progress = pct; PL.syncStatus(t, "progress");
            PL.logOn(t, "updated progress: " + pct + "%" + (t.aStart ? ", started " + nice(t.aStart) : "") + (t.aFinish ? ", finished " + nice(t.aFinish) : "") + (note ? " · " + note : ""));
        });
        VK.closeDialog($("updDialog")); PL.changed();
        VK.toast(plural(updList.length, "task") + " updated. The project now finishes " + nice(plan.end, true) + ".", "success");
    });
    VK.on("updateProject", function () { dps("#upDate", ds(PL.statusN())); PL.dd("#upMode", "done"); $("updProjDialog").showModal(); });
    VK.on("updProjGo", function () {
        var d = dpv("#upDate"); if (!d) { VK.toast("Pick the date first.", "warning"); return; }
        var n0 = dn(d), mode = PL.ddv("#upMode") || "done", marked = 0, moved = 0;
        PL.remember();
        leafs().forEach(function (t) {
            if (t.inactive || t.sub) return;
            var a = dn(t.start), b = dn(t.due); if (a === null) return;
            if (mode !== "move" && !t.aFinish) {
                var want = n0 >= b ? 100 : n0 < a ? 0 : Math.round(PL.workBetween(a, n0) / Math.max(1, PL.workBetween(a, b)) * 100);
                if (want > (t.progress || 0)) { t.progress = want; if (want > 0 && !t.aStart) t.aStart = t.start; if (want >= 100) t.aFinish = t.due; PL.syncStatus(t, "progress"); marked++; }
            }
            if (mode !== "done" && !PL.isDone(t) && a <= n0 && t.sched !== "manual") {
                var R = PL.dayRules(t), doneDays = Math.round((t.dur || 1) * (t.progress || 0) / 100);
                if (doneDays > 0) {   // split: what's done stays, the rest starts after the date
                    var restStart = R.on(n0 + 1), stop = R.add(a, doneDays - 1);
                    if (restStart - stop > 1) { t.pauses = (t.pauses || []).filter(function (p) { return dn(p.e) < a; }).concat([{ s: ds(stop + 1), e: ds(restStart - 1) }]); if (!t.aStart) t.aStart = t.start; moved++; }
                } else if (a <= n0) { t.cType = "snet"; t.cDate = ds(R.on(n0 + 1)); moved++; }
            }
        });
        VK.closeDialog($("updProjDialog")); PL.changed();
        VK.toast((mode !== "move" ? plural(marked, "task") + " marked as done up to " + nice(d) + ". " : "") + (mode !== "done" ? plural(moved, "task") + " moved to carry on after " + nice(d) + ". " : "") + "The project finishes " + nice(plan.end, true) + ".", "success");
    });

    // =====================================================================================
    // 11 baselines
    // =====================================================================================
    function blName(i) { return +i === 0 ? "Baseline" : "Baseline " + i; }
    PL.baselineOf = function (t, which) {
        var i = which != null ? +which : +(PL.prefs.blShow || 0);
        if (i === 0) return t.bStart ? { s: t.bStart, f: t.bDue, w: t.bWork, c: t.bCost } : null;
        var b = t.bl && t.bl[i]; return b ? { s: b.s, f: b.f, w: b.w, c: b.c } : null;
    };
    function drawBaselines() {
        var rows = [];
        for (var i = 0; i <= 10; i++) {
            var at = plan.baselines[i] || (i === 0 && plan.baselineAt);
            var cnt = plan.tasks.filter(function (t) { return PL.baselineOf(t, i); }).length;
            if (!at && !cnt) continue;
            var fin = null; plan.tasks.forEach(function (t) { var b = PL.baselineOf(t, i); if (b && b.f) fin = fin === null ? dn(b.f) : Math.max(fin, dn(b.f)); });
            rows.push("<tr><td><b>" + blName(i) + "</b></td><td>" + (at ? esc(nice(at.slice(0, 10), true)) : "") + "</td><td>" + plural(cnt, "task") + "</td><td>" + (fin !== null ? nice(ds(fin), true) : "") + "</td>" +
                "<td><button type='button' class='vk-link-btn' data-bl-clear='" + i + "'>Clear</button></td></tr>");
        }
        $("bList").innerHTML = rows.length ? "<table class='pl-mini'><thead><tr><th>Saved</th><th>On</th><th>Tasks</th><th>Finish then</th><th></th></tr></thead><tbody>" + rows.join("") + "</tbody></table>" : "<p class='vk-muted'>No baselines saved yet.</p>";
    }
    VK.on("setBaseline", function () {
        var free = 0; for (var i = 0; i <= 10; i++) if (!plan.baselines[i] && !(i === 0 && plan.baselineAt)) { free = i; break; }
        PL.dd("#bWhich", String(free)); PL.dd("#bScope", PL.sel.length ? "sel" : "all"); PL.dd("#bShow", String(PL.prefs.blShow || 0));
        drawBaselines(); $("baseDialog").showModal();
    });
    VK.on("baseGo", function () {
        var i = +(PL.ddv("#bWhich") || 0), scope = PL.ddv("#bScope") || "all";
        var list = scope === "sel" ? withKids(PL.selTasks()) : plan.tasks.slice();
        if (!list.length) { VK.toast("Click a task first", "warning"); return; }
        PL.remember();
        list.forEach(function (t) {
            var v = { s: t.start, f: t.due, w: t._w || 0, c: PL.costOf(t) };
            if (i === 0) { t.bStart = v.s; t.bDue = v.f; t.bWork = v.w; t.bCost = v.c; }
            else { t.bl = t.bl || {}; t.bl[i] = v; }
        });
        plan.baselines[i] = new Date().toISOString(); if (i === 0) plan.baselineAt = plan.baselines[0];
        PL.prefs.blShow = +(PL.ddv("#bShow") || 0); PL.prefs.fmt.baseline = true; PL.savePrefs();
        PL.changed(); drawBaselines();
        VK.toast(blName(i) + " saved for " + plural(list.length, "task") + ".", "success");
    });
    $("bList").addEventListener("click", function (e) {
        var b = e.target.closest("[data-bl-clear]"); if (!b) return;
        var i = +b.getAttribute("data-bl-clear");
        PL.remember();
        plan.tasks.forEach(function (t) { if (i === 0) { t.bStart = null; t.bDue = null; t.bWork = null; t.bCost = null; } else if (t.bl) delete t.bl[i]; });
        delete plan.baselines[i]; if (i === 0) plan.baselineAt = null;
        PL.changed(); drawBaselines(); VK.toast(blName(i) + " cleared.");
    });
    onDd("bShow", function () { PL.prefs.blShow = +(PL.ddv("#bShow") || 0); PL.savePrefs(); PL.draw(); });
    VK.on("clearBaseline", function () { VK.handlers.setBaseline(); });

    // =====================================================================================
    // other calendars
    // =====================================================================================
    var calEdit = null, calOffs = [], calWeek = [];
    var WDN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    function drawCal() {
        $("clWeek").innerHTML = WDN.map(function (d, i) { return "<button type='button' class='pl-tog' data-wk='" + i + "' aria-pressed='" + (!!calWeek[i]) + "'>" + d + "</button>"; }).join("");
        $("clOffs").innerHTML = calOffs.map(function (h, i) { return "<li><i class='fa fa-calendar-times-o'></i> " + esc(nice(h.d, true) + (h.name ? " · " + h.name : "")) + " <button type='button' class='vk-link-btn' data-unoff='" + i + "'>Remove</button></li>"; }).join("");
        $("clDelete").hidden = !calEdit;
    }
    function loadCal(c) {
        calEdit = c;
        setModernInputValue("#clName", c ? c.name : "");
        calWeek = (c ? c.week : plan.calendar.week).slice();
        setModernCheckboxValue("#clAlt", c ? !!c.altSat : false);
        setModernCheckboxValue("#clProj", c ? c.useProjectHolidays !== false : true);
        PL.dd("#clHours", String(c ? c.hours || 8 : plan.calendar.hours || 8));
        calOffs = c ? c.holidays.slice() : [];
        drawCal();
    }
    VK.on("calendars", function () {
        setModernDropdownWithLabelData("#clPick", calOptions("New calendar"), plan.calendars[0] ? plan.calendars[0].id : "");
        loadCal(plan.calendars[0] || null);
        $("calsDialog").showModal();
    });
    onDd("clPick", function () { loadCal(PL.calById(PL.ddv("#clPick"))); });
    $("clWeek").addEventListener("click", function (e) { var b = e.target.closest("[data-wk]"); if (b) { var i = +b.getAttribute("data-wk"); calWeek[i] = !calWeek[i]; drawCal(); } });
    $("clOffs").addEventListener("click", function (e) { var b = e.target.closest("[data-unoff]"); if (b) { calOffs.splice(+b.getAttribute("data-unoff"), 1); drawCal(); } });
    VK.on("calsAddOff", function () {
        var d = dpv("#clOffD"); if (!d) { VK.toast("Pick the day.", "warning"); return; }
        if (calOffs.some(function (h) { return h.d === d; })) { VK.toast("That day is already a holiday.", "warning"); return; }
        calOffs.push({ d: d, name: (getModernInputValue("#clOffN") || "").trim() }); calOffs.sort(function (a, b) { return a.d < b.d ? -1 : 1; });
        dps("#clOffD", ""); setModernInputValue("#clOffN", ""); drawCal();
    });
    VK.on("calsSave", function () {
        var name = (getModernInputValue("#clName") || "").trim();
        if (!name) { VK.toast("Give the calendar a name.", "warning"); return; }
        if (!calWeek.some(Boolean)) { VK.toast("Pick at least one working day.", "warning"); return; }
        PL.remember();
        var c = calEdit || { id: PL.uid("c") };
        c.name = name.slice(0, 60); c.week = calWeek.slice(); c.altSat = !!getModernCheckboxValue("#clAlt"); c.useProjectHolidays = !!getModernCheckboxValue("#clProj");
        c.hours = +(PL.ddv("#clHours") || 8); c.holidays = calOffs.slice();
        if (!calEdit) plan.calendars.push(c);
        VK.closeDialog($("calsDialog")); PL.changed();
        var users = plan.people.filter(function (p) { return p.cal === c.id; }).length + plan.tasks.filter(function (t) { return t.cal === c.id; }).length;
        VK.toast("Calendar “" + c.name + "” saved." + (users ? "" : " Pick it for a person (Resource sheet) or a task (task window › Limits)."), "success");
    });
    VK.on("calsDelete", function () {
        if (!calEdit) return;
        PL.remember();
        plan.calendars.splice(plan.calendars.indexOf(calEdit), 1);
        plan.people.forEach(function (p) { if (p.cal === calEdit.id) p.cal = null; });
        plan.tasks.forEach(function (t) { if (t.cal === calEdit.id) t.cal = null; });
        VK.closeDialog($("calsDialog")); PL.changed(); VK.toast("Calendar deleted. Its people and tasks follow the project's calendar again.");
    });
    PL.personOpen = PL.personOpen || []; PL.personSave = PL.personSave || [];
    PL.personOpen.push(function (p) {
        setModernDropdownWithLabelData("#rCal", calOptions("The project's"), p ? p.cal || "" : "");
        setModernInputValue("#rOtRate", p && p.otRate ? String(p.otRate) : "");
    });
    PL.personSave.push(function (p) {
        p.cal = PL.ddv("#rCal") || null;
        var r = num(getModernInputValue("#rOtRate")); p.otRate = r > 0 ? r : null;
    });

    // =====================================================================================
    // right-click menu on rows (Gantt, task list, table)
    // =====================================================================================
    var menu = document.createElement("div");
    menu.className = "pl-ctx"; menu.hidden = true; menu.setAttribute("role", "menu");
    document.body.appendChild(menu);
    var MENU = [
        ["insertAbove", "level-up", "Insert task above"], ["newTask", "plus-square", "Insert task below"], ["newMilestone", "diamond", "Insert milestone"], "-",
        ["openTask", "info-circle", "Information"], ["updateTasks", "pencil-square-o", "Update tasks"], "-",
        ["cutTasks", "scissors", "Cut", "Ctrl+X"], ["copyTasks", "files-o", "Copy", "Ctrl+C"], ["pasteTasks", "clipboard", "Paste", "Ctrl+V"], ["fillDown", "arrow-down", "Fill down", "Ctrl+D"], "-",
        ["indent", "indent", "Indent"], ["outdent", "outdent", "Outdent"], ["link", "link", "Link tasks"], ["unlink", "chain-broken", "Unlink"], "-",
        ["splitTask", "pause", "Split task"], ["toggleInactive", "ban", "Inactive on / off"], ["toggleTimeline", "minus", "Show on the timeline"], ["extLink", "external-link", "Wait for another project"], ["subEdit", "sitemap", "Edit the project inside"], "-",
        ["deleteSel", "trash-o", "Delete", "Del"]
    ];
    function openMenu(x, y) {
        menu.innerHTML = MENU.map(function (m) {
            if (m === "-") return "<hr>";
            var dis = m[0] === "pasteTasks" && !clip;
            return "<button type='button' role='menuitem' data-ctx='" + m[0] + "'" + (dis ? " disabled" : "") + "><i class='fa fa-" + m[1] + "'></i><span>" + m[2] + "</span>" + (m[3] ? "<kbd>" + m[3] + "</kbd>" : "") + "</button>";
        }).join("");
        menu.hidden = false;
        var r = menu.getBoundingClientRect();
        menu.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 6)) + "px";
        menu.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 6)) + "px";
        var first = menu.querySelector("button:not([disabled])"); if (first) first.focus();
    }
    function closeMenu() { menu.hidden = true; }
    document.addEventListener("contextmenu", function (e) {
        var row = e.target.closest("#gantt .pl-g-row[data-id], #listBody tr[data-id], #sheetView tr[data-id]");
        if (!row || e.target.closest("input, textarea")) { closeMenu(); return; }
        var id = row.getAttribute("data-id"); if (!id || id === "__proj") return;
        e.preventDefault();
        if (PL.sel.indexOf(id) < 0) PL.select([id]);
        openMenu(e.clientX, e.clientY);
    });
    menu.addEventListener("click", function (e) {
        var b = e.target.closest("[data-ctx]"); if (!b || b.disabled) return;
        closeMenu();
        var h = VK.handlers[b.getAttribute("data-ctx")]; if (h) h();
    });
    menu.addEventListener("keydown", function (e) {
        var items = [].slice.call(menu.querySelectorAll("button:not([disabled])")), i = items.indexOf(document.activeElement);
        if (e.key === "Escape") { closeMenu(); e.preventDefault(); }
        else if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
        else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    });
    document.addEventListener("mousedown", function (e) { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); }, true);
    window.addEventListener("blur", closeMenu);
    document.addEventListener("scroll", closeMenu, true);
    VK.on("toggleTimeline", function () {
        var s = PL.selOrWarn("Show on the timeline"); if (!s.length) return;
        PL.remember(); var on = !s[0].timeline; s.forEach(function (t) { t.timeline = on; });
        PL.prefs.timeline = true; PL.savePrefs(); PL.changed();
        VK.toast(on ? plural(s.length, "task") + " added to the timeline." : plural(s.length, "task") + " taken off the timeline.");
    });

    // =====================================================================================
    // other projects: wait for a task there, or show a whole project as one row
    // =====================================================================================
    var projects = null;
    function getJson(url) { return fetch(url, { credentials: "same-origin" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
    function postJson(url, body) {
        return fetch(url, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "RequestVerificationToken": PL.token() }, body: JSON.stringify(body) })
            .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
    }
    function loadProjects() {
        if (projects) return Promise.resolve(projects);
        return getJson("/planner/suite/portfolio").then(function (list) { projects = list.filter(function (p) { return String(p.id).replace(/-/g, "") !== String(VK.docId).replace(/-/g, ""); }); return projects; });
    }
    var extFor = null, extTasks = [];
    VK.on("extLink", function () {
        var t = PL.selOrWarn("Wait for another project")[0]; if (!t) return;
        if (t._sum) { VK.toast("Pick a task, not a phase.", "warning"); return; }
        extFor = t;
        $("exNow").textContent = t.ext ? "Now waits for " + t.ext.key + " “" + t.ext.title + "” in " + t.ext.docTitle + "." : "";
        $("exRemove").hidden = !t.ext;
        setModernDropdownWithLabelData("#exTask", [{ value: "", text: "Pick a task" }], "");
        loadProjects().then(function (list) {
            setModernDropdownWithLabelData("#exProj", [{ value: "", text: list.length ? "Pick a project" : "No other projects yet" }].concat(list.map(function (p) { return { value: p.id, text: p.title }; })), t.ext ? t.ext.doc : "");
            if (t.ext) loadExtTasks(t.ext.doc, t.ext.task);
        }).catch(function () { VK.toast("Couldn't load your projects.", "error"); });
        $("extDialog").showModal();
    });
    function loadExtTasks(doc, pick) {
        if (!doc) return;
        getJson("/planner/suite/plan/" + doc + "/tasks").then(function (r) {
            extTasks = r.tasks;
            setModernDropdownWithLabelData("#exTask", [{ value: "", text: "Pick a task" }].concat(r.tasks.map(function (x) { return { value: x.id, text: x.key + " · " + x.title + (x.due ? " (" + nice(x.due) + ")" : "") }; })), pick || "");
        }).catch(function () { VK.toast("Couldn't open that project.", "error"); });
    }
    onDd("exProj", function () { loadExtTasks(PL.ddv("#exProj")); });
    VK.on("extGo", function () {
        var doc = PL.ddv("#exProj"), tid = PL.ddv("#exTask"), x = extTasks.filter(function (k) { return k.id === tid; })[0];
        if (!doc || !x) { VK.toast("Pick the project and the task.", "warning"); return; }
        var p = (projects || []).filter(function (q) { return q.id === doc; })[0];
        PL.remember();
        extFor.ext = { doc: doc, docTitle: p ? p.title : "another project", task: x.id, key: x.key, title: x.title, due: x.due };
        PL.logOn(extFor, "made it wait for " + x.key + " in " + extFor.ext.docTitle);
        VK.closeDialog($("extDialog")); PL.changed();
        VK.toast(extFor.key + " now waits for " + x.key + " in " + extFor.ext.docTitle + " and starts " + nice(extFor.start, true) + ".", "success");
    });
    VK.on("extRemove", function () {
        if (!extFor || !extFor.ext) return;
        PL.remember(); extFor.ext = null; VK.closeDialog($("extDialog")); PL.changed(); VK.toast("Link to the other project removed.");
    });
    VK.on("subProject", function () {
        loadProjects().then(function (list) {
            setModernDropdownWithLabelData("#sbProj", [{ value: "", text: list.length ? "Pick a project" : "No other projects yet" }].concat(list.map(function (p) { return { value: p.id, text: p.title }; })), "");
            $("subDialog").showModal();
        }).catch(function () { VK.toast("Couldn't load your projects.", "error"); });
    });
    PL.applySub = applySub;
    function applySub(t, r) {
        t.title = "Project: " + r.title; t.sub.title = r.title;
        if (r.start) t.start = r.start; if (r.end) t.due = r.end;
        t.sched = "manual"; t.progress = r.pct || 0; t.milestone = false;
        if (t.start && t.due) t.dur = Math.max(1, PL.workBetween(dn(t.start), dn(t.due)));
    }
    VK.on("subGo", function () {
        var doc = PL.ddv("#sbProj"); if (!doc) { VK.toast("Pick a project first.", "warning"); return; }
        getJson("/planner/suite/plan/" + doc + "/tasks").then(function (r) {
            PL.remember();
            var after = PL.selTasks().slice(-1)[0], at = after ? plan.tasks.indexOf(after) + 1 + PL.descendants(after).length : plan.tasks.length;
            var t = { id: PL.uid(), key: plan.key + "-" + plan.nextNum++, type: "task", deps: [], comments: [], log: [], level: after ? after.level : 0, progress: 0, sub: { doc: doc, url: "/planner/editor?id=" + doc } };
            applySub(t, r);
            plan.tasks.splice(at, 0, t); PL.logOn(t, "inserted the project " + r.title);
            PL.normalize(); VK.closeDialog($("subDialog")); PL.sel = [t.id]; PL.changed();
            VK.toast("“" + r.title + "” shows here as one row: " + nice(t.start) + " → " + nice(t.due, true) + ", " + t.progress + "% done.", "success");
        }).catch(function () { VK.toast("Couldn't open that project.", "error"); });
    });
    // read the other projects' dates again when the plan opens
    function refreshOthers() {
        var jobs = [], changed = false;
        plan.tasks.forEach(function (t) {
            if (t.ext && t.ext.doc) jobs.push(getJson("/planner/suite/plan/" + t.ext.doc + "/tasks").then(function (r) {
                var x = r.tasks.filter(function (k) { return k.id === t.ext.task; })[0];
                if (x && (x.due !== t.ext.due || x.title !== t.ext.title)) { t.ext.due = x.due; t.ext.title = x.title; t.ext.docTitle = r.title; changed = true; }
            }).catch(function () { }));
            if (t.sub && t.sub.doc) jobs.push(getJson("/planner/suite/plan/" + t.sub.doc + "/tasks").then(function (r) {
                var before = [t.start, t.due, t.progress, t.title].join("|"); applySub(t, r);
                if (before !== [t.start, t.due, t.progress, t.title].join("|")) changed = true;
            }).catch(function () { }));
        });
        if (jobs.length) Promise.all(jobs).then(function () { if (changed) { PL.changed(); VK.toast("Dates from your other projects brought up to date."); } });
    }
    setTimeout(refreshOthers, 1500);
    $("gantt").addEventListener("dblclick", function (e) {
        var row = e.target.closest(".pl-g-row[data-id]"), t = row && PL.byId(row.getAttribute("data-id"));
        if (t && t.sub) { e.stopImmediatePropagation(); if (PL.openSub) PL.openSub(t); else window.open(t.sub.url, "_blank", "noopener"); }
    }, true);

    // =====================================================================================
    // the team pool
    // =====================================================================================
    var pool = [];
    function drawPool(load) {
        var rows = pool.map(function (p) { return "<tr><td>" + esc(p.name) + "</td><td>" + esc(p.kind === "work" ? "Person" : p.kind === "material" ? "Material" : "Cost") + "</td><td>" + (p.rate ? PL.rupees(+p.rate) : "") + "</td><td>" + (p.kind === "work" ? (p.maxUnits || 100) + "%" : "") + "</td><td>" + esc(p.group || "") + "</td><td>" + (PL.person(p.name) ? "<i class='fa fa-check c-good' title='In this project'></i>" : "") + "</td></tr>"; }).join("");
        var html = "<h4 class='pl-sub'>In the pool · " + pool.length + "</h4>" + (pool.length ? "<div class='pl-pool-scroll'><table class='pl-mini'><thead><tr><th>Name</th><th>Kind</th><th>Rate</th><th>Available</th><th>Team</th><th>Here</th></tr></thead><tbody>" + rows + "</tbody></table></div>" : "<p class='vk-muted'>The pool is empty. Use “Add this project's people to the pool” to start it.</p>");
        if (load) {
            html += "<h4 class='pl-sub'>Hours a week across all your projects</h4>";
            if (!load.people.length) html += "<p class='vk-muted'>Nobody has open work in any project.</p>";
            else html += "<div class='pl-pool-scroll'><table class='pl-mini pl-load'><thead><tr><th>Person</th>" + load.weeks.map(function (w) { return "<th>" + nice(w) + "</th>"; }).join("") + "<th>Projects</th></tr></thead><tbody>" +
                load.people.map(function (p) {
                    return "<tr><td>" + esc(p.name) + "</td>" + p.hours.map(function (h) { var over = h > p.capacity + 0.05; return "<td class='" + (over ? "over" : h > 0 ? "busy" : "") + "' title='" + h + " h of " + p.capacity + " h'>" + (h ? Math.round(h) : "") + "</td>"; }).join("") + "<td><small>" + esc(p.projects.join(", ")) + "</small></td></tr>";
                }).join("") + "</tbody></table></div><p class='pl-hint'>Red: more hours than the person has that week, counting every project.</p>";
        }
        $("poolBody").innerHTML = html;
    }
    function loadPool() {
        $("poolBody").innerHTML = "<p class='vk-muted'><i class='fa fa-spinner fa-spin'></i> Gathering your projects…</p>";
        return Promise.all([getJson("/planner/suite/pool"), getJson("/planner/suite/pool/load").catch(function () { return null; })]).then(function (r) { pool = r[0] || []; drawPool(r[1]); })
            .catch(function () { $("poolBody").innerHTML = "<p class='c-late'>Couldn't open the team pool just now.</p>"; });
    }
    VK.on("pool", function () { $("poolDialog").showModal(); loadPool(); });
    VK.on("poolClose", function () { VK.closeDialog($("poolDialog")); });
    VK.on("poolPull", function () {
        if (!pool.length) { VK.toast("The pool is empty.", "warning"); return; }
        PL.remember(); var added = 0, upd = 0;
        pool.forEach(function (p) {
            var me = PL.person(p.name);
            if (!me) { plan.people.push({ name: p.name, email: p.email || "", kind: p.kind || "work", group: p.group || "", rate: +p.rate || 0, maxUnits: p.maxUnits || 100, pool: true }); added++; }
            else { me.rate = +p.rate || 0; me.maxUnits = p.maxUnits || 100; me.kind = p.kind || me.kind; me.pool = true; upd++; }
        });
        PL.changed(); drawPool(null); loadPool();
        VK.toast(plural(added, "person") .replace("persons", "people") + " added and " + upd + " brought up to date from the pool.", "success");
    });
    VK.on("poolPush", function () {
        var mine = plan.people.filter(function (p) { return p.name; });
        if (!mine.length) { VK.toast("This project has no people yet.", "warning"); return; }
        var byName = {}; pool.forEach(function (p) { byName[p.name.toLowerCase()] = p; });
        mine.forEach(function (p) { byName[p.name.toLowerCase()] = { name: p.name, email: p.email || "", kind: p.kind || "work", group: p.group || "", rate: +p.rate || 0, maxUnits: p.maxUnits || 100 }; });
        var list = Object.keys(byName).map(function (k) { return byName[k]; });
        postJson("/planner/suite/pool", { people: list }).then(function (r) { VK.toast("The pool now has " + plural(r.count, "entry").replace("entrys", "entries") + ".", "success"); loadPool(); })
            .catch(function () { VK.toast("Couldn't save the pool just now.", "error"); });
    });

    // =====================================================================================
    // earned value
    // =====================================================================================
    function plannedShare(bs, be, n) {
        if (bs === null || be === null) return 0;
        if (n < bs) return 0; if (n >= be) return 1;
        return PL.workBetween(bs, n) / Math.max(1, PL.workBetween(bs, be));
    }
    function actualCost(t) {
        var p = PL.person(t.owner), logged = (t.worklog || []).reduce(function (s, w) { return s + (+w.hours || 0); }, 0);
        var share = (PL.isDone(t) ? 100 : t.progress || 0) / 100;
        if (logged && p && p.kind !== "cost" && p.kind !== "material") {
            var other = PL.costOf(t) - (t._w || 0) * (+p.rate || 0);
            return logged * (+p.rate || 0) + Math.max(0, other) * share;
        }
        return PL.costOf(t) * share;
    }
    PL.earned = function (n) {
        n = n == null ? PL.statusN() : n;
        var rows = [], T = { bac: 0, pv: 0, ev: 0, ac: 0 };
        leafs().forEach(function (t) {
            if (t.inactive || t.bCost == null && !t.bStart) return;
            var bac = t.bCost != null ? +t.bCost : PL.costOf(t), bs = dn(t.bStart), be = dn(t.bDue);
            var r = { t: t, bac: bac, pv: bac * plannedShare(bs, be, n), ev: bac * (PL.isDone(t) ? 100 : t.progress || 0) / 100, ac: actualCost(t) };
            rows.push(r); T.bac += r.bac; T.pv += r.pv; T.ev += r.ev; T.ac += r.ac;
        });
        function idx(o) {
            o.sv = o.ev - o.pv; o.cv = o.ev - o.ac; o.spi = o.pv ? o.ev / o.pv : null; o.cpi = o.ac ? o.ev / o.ac : null;
            o.eac = o.cpi ? o.bac / o.cpi : o.bac; o.vac = o.bac - o.eac; o.tcpi = o.bac - o.ac ? (o.bac - o.ev) / (o.bac - o.ac) : null; return o;
        }
        rows.forEach(idx); idx(T);
        return { rows: rows, total: T, n: n };
    };
    function rs(v) { return v == null || isNaN(v) ? "-" : (v < 0 ? "−" : "") + PL.rupees(Math.abs(Math.round(v))); }
    function ix(v) { return v == null ? "-" : "<b class='" + (v >= 1 ? "c-good" : v >= 0.9 ? "c-warn" : "c-late") + "'>" + v.toFixed(2) + "</b>"; }
    function drawEvm() {
        if (PL.view !== "evm") return;
        var host = $("evmView");
        if (!plan.tasks.some(function (t) { return t.bStart; })) {
            host.innerHTML = "<div class='pl-empty-big'><i class='fa fa-line-chart'></i><h2>Earned value needs a baseline</h2><p>It compares what you planned to spend by today with the work actually done and what it cost. Save the plan as it is now first.</p><button type='button' class='vk-btn vk-btn-primary' data-cmd='setBaseline'><i class='fa fa-flag-checkered'></i> Set baseline</button></div>";
            return;
        }
        var E = PL.earned(), T = E.total;
        // S-curve: planned value week by week, with today's earned value and actual cost
        var lo = null, hi = null;
        plan.tasks.forEach(function (t) { if (t.bStart) { lo = lo === null ? dn(t.bStart) : Math.min(lo, dn(t.bStart)); hi = hi === null ? dn(t.bDue) : Math.max(hi, dn(t.bDue)); } });
        hi = Math.max(hi, dn(plan.end) || hi, E.n);
        var pts = [], W = 640, H = 220, P = 36, maxV = Math.max(T.bac, T.ac, T.eac || 0, 1);
        for (var n = lo; n <= hi + 6; n += 7) { var v = 0; E.rows.forEach(function (r) { v += r.bac * plannedShare(dn(r.t.bStart), dn(r.t.bDue), n); }); pts.push([n, v]); }
        function X(n) { return P + (n - lo) / Math.max(1, hi - lo) * (W - P - 10); } function Y(v) { return H - P + 6 - v / maxV * (H - P - 10); }
        var pv = pts.map(function (p, i) { return (i ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1); }).join(" ");
        var sx = X(Math.min(E.n, hi));
        var svg = "<svg viewBox='0 0 " + W + " " + H + "' class='pl-evm-chart' role='img' aria-label='Planned value against earned value and actual cost'>" +
            "<line x1='" + P + "' y1='" + Y(0) + "' x2='" + (W - 10) + "' y2='" + Y(0) + "' class='ax'/><line x1='" + P + "' y1='" + Y(T.bac) + "' x2='" + (W - 10) + "' y2='" + Y(T.bac) + "' class='bac'/>" +
            "<text x='" + (W - 12) + "' y='" + (Y(T.bac) - 4) + "' text-anchor='end' class='lbl'>Budget " + esc(rs(T.bac)) + "</text>" +
            "<path d='" + pv + "' class='pv'/>" +
            "<line x1='" + sx + "' y1='" + Y(0) + "' x2='" + sx + "' y2='10' class='now'/><text x='" + (sx + 4) + "' y='18' class='lbl'>" + esc(nice(ds(E.n))) + "</text>" +
            "<path d='M" + X(lo) + " " + Y(0) + " L" + sx + " " + Y(T.ev) + "' class='ev'/><circle cx='" + sx + "' cy='" + Y(T.ev) + "' r='5' class='evd'/>" +
            "<path d='M" + X(lo) + " " + Y(0) + " L" + sx + " " + Y(T.ac) + "' class='ac'/><circle cx='" + sx + "' cy='" + Y(T.ac) + "' r='5' class='acd'/>" +
            "<text x='" + P + "' y='" + (H - 6) + "' class='lbl'>" + esc(nice(ds(lo), true)) + "</text><text x='" + (W - 10) + "' y='" + (H - 6) + "' text-anchor='end' class='lbl'>" + esc(nice(ds(hi), true)) + "</text></svg>" +
            "<div class='pl-evm-legend'><span><i class='pv'></i>Planned value</span><span><i class='ev'></i>Earned value</span><span><i class='ac'></i>Actual cost</span></div>";
        var say = T.spi == null ? "" : (T.spi >= 1 ? "Ahead of plan" : "Behind plan") + " (" + Math.round(Math.abs(1 - T.spi) * 100) + "%) and " + (T.cpi == null ? "nothing spent yet" : T.cpi >= 1 ? "under budget (" + Math.round((T.cpi - 1) * 100) + "%)" : "over budget (" + Math.round((1 - T.cpi) * 100) + "%)") + ".";
        var kpi = [["Budget at completion", rs(T.bac), "BAC"], ["Planned value", rs(T.pv), "PV: work planned by " + nice(ds(E.n))], ["Earned value", rs(T.ev), "EV: budget of the work done"], ["Actual cost", rs(T.ac), "AC: logged hours, else cost × % done"],
            ["Schedule index", ix(T.spi), "SPI = EV ÷ PV"], ["Cost index", ix(T.cpi), "CPI = EV ÷ AC"], ["Expected total", rs(T.eac), "EAC = BAC ÷ CPI"], ["Left over at the end", rs(T.vac), "VAC = BAC − EAC"]];
        var rows = E.rows.map(function (r) {
            return "<tr data-id='" + esc(r.t.id) + "'><td><span class='pl-key'>" + esc(r.t.key) + "</span> " + esc(r.t.title) + "</td><td>" + rs(r.bac) + "</td><td>" + rs(r.pv) + "</td><td>" + rs(r.ev) + "</td><td>" + rs(r.ac) + "</td><td class='" + (r.sv < -0.5 ? "c-late" : "") + "'>" + rs(r.sv) + "</td><td class='" + (r.cv < -0.5 ? "c-late" : "") + "'>" + rs(r.cv) + "</td><td>" + ix(r.spi) + "</td><td>" + ix(r.cpi) + "</td><td>" + rs(r.eac) + "</td></tr>";
        }).join("");
        host.innerHTML = "<div class='pl-res-top'><div><h2>Earned value</h2><p class='vk-muted'>As of the status date, " + esc(nice(ds(E.n), true)) + ". Compared with the baseline saved " + esc(plan.baselineAt ? nice(plan.baselineAt.slice(0, 10), true) : "") + ". " + esc(say) + "</p></div>" +
            "<button type='button' class='vk-btn' data-evm-csv><i class='fa fa-download'></i> Download (CSV)</button></div>" +
            "<div class='pl-evm-kpis'>" + kpi.map(function (k) { return "<div class='pl-kpi'><span>" + k[0] + "</span><b>" + k[1] + "</b><small>" + esc(k[2]) + "</small></div>"; }).join("") + "</div>" +
            "<div class='pl-evm-card'>" + svg + "</div>" +
            "<div class='pl-list-wrap'><table class='pl-list pl-evm-table'><thead><tr><th>Task</th><th>BAC</th><th>PV</th><th>EV</th><th>AC</th><th>SV</th><th>CV</th><th>SPI</th><th>CPI</th><th>EAC</th></tr></thead><tbody>" + rows +
            "<tr class='tot'><td><b>Whole project</b></td><td>" + rs(T.bac) + "</td><td>" + rs(T.pv) + "</td><td>" + rs(T.ev) + "</td><td>" + rs(T.ac) + "</td><td>" + rs(T.sv) + "</td><td>" + rs(T.cv) + "</td><td>" + ix(T.spi) + "</td><td>" + ix(T.cpi) + "</td><td>" + rs(T.eac) + "</td></tr></tbody></table></div>";
    }
    PL.addView("evm", "Earned value");
    PL.onDraw(drawEvm);
    function csv(name, head, rows) {
        var q = function (v) { v = String(v == null ? "" : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
        var blob = new Blob(["\ufeff" + [head].concat(rows).map(function (r) { return r.map(q).join(","); }).join("\r\n")], { type: "text/csv" });
        var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }
    $("evmView").addEventListener("click", function (e) {
        if (e.target.closest("[data-evm-csv]")) {
            var E = PL.earned(), f = function (v) { return v == null ? "" : Math.round(v * 100) / 100; };
            csv(($("docTitle").value || "Project") + " earned value.csv", ["Key", "Task", "BAC", "PV", "EV", "AC", "SV", "CV", "SPI", "CPI", "EAC"],
                E.rows.map(function (r) { return [r.t.key, r.t.title, f(r.bac), f(r.pv), f(r.ev), f(r.ac), f(r.sv), f(r.cv), f(r.spi), f(r.cpi), f(r.eac)]; }));
            return;
        }
        var tr = e.target.closest("tr[data-id]"); if (tr) PL.select([tr.getAttribute("data-id")]);
    });
    $("evmView").addEventListener("dblclick", function (e) { var tr = e.target.closest("tr[data-id]"); if (tr) PL.openTask(tr.getAttribute("data-id")); });

    // =====================================================================================
    // your own table: columns, grouping, formula columns with traffic lights
    // =====================================================================================
    function parentTop(t) { var p = PL.parent(t), last = null; while (p) { last = p; p = PL.parent(p); } return last; }
    var FIELDS = [
        { k: "key", label: "Key", kind: "text", get: function (t) { return t.key; } },
        { k: "title", label: "Name", kind: "text", get: function (t) { return t.title; } },
        { k: "type", label: "Type", kind: "text", get: function (t) { return PL.TYPES[t.type] || t.type; } },
        { k: "status", label: "Status", kind: "text", get: function (t) { return PL.colName(t.status); } },
        { k: "priority", label: "Priority", kind: "text", get: function (t) { return { high: "High", medium: "Medium", low: "Low" }[t.priority] || t.priority; } },
        { k: "owner", label: "Owner", kind: "text", get: function (t) { return t.owner || ""; } },
        { k: "phase", label: "Phase", kind: "text", get: function (t) { var p = parentTop(t); return p ? p.title : ""; } },
        { k: "start", label: "Start", kind: "date", get: function (t) { return dn(t.start); } },
        { k: "due", label: "Finish", kind: "date", get: function (t) { return dn(t.due); } },
        { k: "dur", label: "Duration", kind: "num", unit: "d", get: function (t) { return t.milestone ? 0 : t.dur || 1; } },
        { k: "work", label: "Work", kind: "num", unit: "h", sum: true, get: function (t) { return Math.round((t._w || 0) * 10) / 10; } },
        { k: "pct", label: "% complete", kind: "num", unit: "%", get: function (t) { return PL.isDone(t) ? 100 : t.progress || 0; } },
        { k: "cost", label: "Cost", kind: "money", sum: true, get: function (t) { return Math.round(PL.costOf(t)); } },
        { k: "bcost", label: "Baseline cost", kind: "money", sum: true, get: function (t) { return t.bCost != null ? Math.round(t.bCost) : null; } },
        { k: "points", label: "Points", kind: "num", sum: true, get: function (t) { return t._sum ? t._pts || 0 : t.points || 0; } },
        { k: "slack", label: "Slack", kind: "num", unit: "d", get: function (t) { return t._slack || 0; } },
        { k: "crit", label: "Critical", kind: "text", get: function (t) { return t._crit ? "Yes" : "No"; } },
        { k: "bstart", label: "Baseline start", kind: "date", get: function (t) { var b = PL.baselineOf(t); return b ? dn(b.s) : null; } },
        { k: "bdue", label: "Baseline finish", kind: "date", get: function (t) { var b = PL.baselineOf(t); return b ? dn(b.f) : null; } },
        { k: "slip", label: "Slip", kind: "num", unit: "d", get: function (t) { var b = PL.baselineOf(t); if (!b || !b.f || !t.due) return null; var a = dn(b.f), f = dn(t.due); return f > a ? PL.workBetween(a + 1, f) : f < a ? -PL.workBetween(f + 1, a) : 0; } },
        { k: "astart", label: "Actual start", kind: "date", get: function (t) { return dn(t.aStart); } },
        { k: "afinish", label: "Actual finish", kind: "date", get: function (t) { return dn(t.aFinish); } },
        { k: "deadline", label: "Deadline", kind: "date", get: function (t) { return dn(t.deadline); } },
        { k: "limit", label: "Date limit", kind: "text", get: function (t) { return t.cType ? PL.CONSTRAINTS[t.cType] + (t.cDate ? " " + nice(t.cDate) : "") : ""; } },
        { k: "logged", label: "Hours logged", kind: "num", unit: "h", sum: true, get: function (t) { return (t.worklog || []).reduce(function (s, w) { return s + (+w.hours || 0); }, 0); } },
        { k: "sprint", label: "Sprint", kind: "text", get: function (t) { var s = plan.sprints.filter(function (x) { return x.id === t.sprint; })[0]; return s ? s.name : ""; } },
        { k: "release", label: "Release", kind: "text", get: function (t) { var r = (plan.releases || []).filter(function (x) { return x.id === t.release; })[0]; return r ? r.name : ""; } },
        { k: "component", label: "Component", kind: "text", get: function (t) { return t.component || ""; } },
        { k: "labels", label: "Labels", kind: "text", get: function (t) { return t.labels || ""; } },
        { k: "cal", label: "Calendar", kind: "text", get: function (t) { var c = PL.calOf(t); return c ? c.name : "Project"; } },
        { k: "units", label: "Time given", kind: "num", unit: "%", get: function (t) { return t.units || 100; } }
    ];
    function fieldList() {
        return FIELDS.concat((plan.fields || []).map(function (f) { return { k: "cf:" + f.id, label: f.name, kind: f.kind === "number" ? "num" : "text", get: function (t) { var v = (t.custom || {})[f.id]; return f.kind === "number" ? num(v) : v || ""; } }; }));
    }
    function field(k) { var L = fieldList(); for (var i = 0; i < L.length; i++) if (L[i].k === k) return L[i]; return null; }
    plan.sheet = plan.sheet || { cols: ["key", "title", "owner", "dur", "start", "due", "pct", "cost"], group: "", filter: "all", fx: [] };

    // formula: numbers, [Field name], + - * / ( ), min() max() abs() round(); dates count as day numbers, so [Finish] - [Baseline finish] is days
    function compile(src) {
        var toks = [], m, re = /\s*(?:(\d+(?:\.\d+)?)|\[([^\]]+)\]|([A-Za-z]+)|(.))/g;
        while ((m = re.exec(src)) && m[0].length) toks.push(m[1] ? { n: +m[1] } : m[2] ? { f: m[2] } : m[3] ? { w: m[3].toLowerCase() } : { o: m[4] });
        var i = 0;
        function peek() { return toks[i]; }
        function eat(o) { var t = toks[i]; if (!t || t.o !== o) throw new Error("Expected " + o); i++; }
        function prim() {
            var t = toks[i++];
            if (!t) throw new Error("The formula ends too early.");
            if (t.n != null) return function () { return t.n; };
            if (t.f) {
                var name = t.f.trim().toLowerCase(), F = null;
                fieldList().forEach(function (x) { if (x.label.toLowerCase() === name || x.k === name) F = x; });
                if (!F) throw new Error("No field called [" + t.f + "].");
                return function (row) { var v = F.get(row); return v == null || v === "" ? null : typeof v === "number" ? v : num(v); };
            }
            if (t.o === "(") { var e = expr(); eat(")"); return e; }
            if (t.o === "-") { var p = prim(); return function (r) { var v = p(r); return v == null ? null : -v; }; }
            if (t.w && { min: 1, max: 1, abs: 1, round: 1 }[t.w]) {
                eat("("); var args = [expr()]; while (peek() && peek().o === ",") { i++; args.push(expr()); } eat(")");
                return function (r) {
                    var v = args.map(function (a) { return a(r); }); if (v.some(function (x) { return x == null; })) return null;
                    return t.w === "abs" ? Math.abs(v[0]) : t.w === "round" ? Math.round(v[0]) : Math[t.w].apply(null, v);
                };
            }
            throw new Error("I don't understand “" + (t.o || t.w) + "”.");
        }
        function term() { var a = prim(); while (peek() && (peek().o === "*" || peek().o === "/")) { var o = toks[i++].o, b = prim(); a = (function (a, b, o) { return function (r) { var x = a(r), y = b(r); if (x == null || y == null) return null; return o === "*" ? x * y : y === 0 ? null : x / y; }; })(a, b, o); } return a; }
        function expr() { var a = term(); while (peek() && (peek().o === "+" || peek().o === "-")) { var o = toks[i++].o, b = term(); a = (function (a, b, o) { return function (r) { var x = a(r), y = b(r); if (x == null || y == null) return null; return o === "+" ? x + y : x - y; }; })(a, b, o); } return a; }
        var fn = expr(); if (i < toks.length) throw new Error("Something extra at the end of the formula.");
        return fn;
    }
    function fxField(f) {
        var fn; try { fn = compile(f.expr); } catch (e) { fn = function () { return null; }; }
        return { k: "fx:" + f.id, label: f.name, kind: "fx", fx: f, get: function (t) { var v = fn(t); return v == null || isNaN(v) ? null : Math.round(v * 100) / 100; } };
    }
    function fmt(F, v) {
        if (v == null || v === "") return "";
        if (F.kind === "date") return nice(ds(v), true);
        if (F.kind === "money") return PL.rupees(v);
        if (F.kind === "fx") {
            var g = F.fx.green, a = F.fx.amber, light = g == null && a == null ? "" : v <= (g == null ? -Infinity : g) ? "green" : v <= (a == null ? -Infinity : a) ? "amber" : "red";
            return (light ? "<i class='pl-light " + light + "' title='" + { green: "Green", amber: "Amber", red: "Red" }[light] + "'></i>" : "") + esc(v);
        }
        if (F.kind === "num") return esc(v) + (F.unit ? " " + F.unit : "");
        return esc(v);
    }
    function drawSheet() {
        if (PL.view !== "sheet") return;
        var S = plan.sheet, cols = S.cols.map(field).filter(Boolean).concat((S.fx || []).map(fxField));
        var rows = PL.visible({ tree: true }).filter(function (t) {
            if (S.filter === "leaf") return !t._sum; if (S.filter === "open") return !PL.isDone(t); if (S.filter === "crit") return t._crit; return true;
        });
        var G = S.group ? field(S.group) : null, groups = [];
        if (G) {
            var by = {};
            rows.filter(function (t) { return !t._sum; }).forEach(function (t) { var v = G.get(t); v = v == null || v === "" ? "(none)" : G.kind === "date" ? nice(ds(v), true) : String(v); (by[v] = by[v] || []).push(t); });
            groups = Object.keys(by).sort().map(function (k) { return { name: k, rows: by[k] }; });
        } else groups = [{ name: null, rows: rows }];
        var head = "<tr>" + cols.map(function (c) { return "<th>" + esc(c.label) + "</th>"; }).join("") + "</tr>";
        var body = groups.map(function (g) {
            var gh = g.name === null ? "" : "<tr class='pl-grp'><td colspan='" + cols.length + "'><b>" + esc(G.label) + ": " + esc(g.name) + "</b> <small>" + plural(g.rows.length, "task") +
                cols.filter(function (c) { return c.sum; }).map(function (c) { var s = 0; g.rows.forEach(function (t) { s += +c.get(t) || 0; }); return " · " + esc(c.label) + " " + fmt(c, Math.round(s * 10) / 10); }).join("") + "</small></td></tr>";
            return gh + g.rows.map(function (t) {
                return "<tr data-id='" + esc(t.id) + "' class='" + (PL.sel.indexOf(t.id) >= 0 ? "sel" : "") + (t._sum ? " sum" : "") + (t.inactive ? " inactive" : "") + "'>" + cols.map(function (c) {
                    var v = c.get(t), h = fmt(c, v);
                    if (c.k === "title" && !G) h = "<span style='padding-left:" + t.level * 16 + "px'>" + h + "</span>";
                    if (c.k === "key") h = "<span class='pl-key'>" + h + "</span>";
                    return "<td class='k-" + esc(c.kind) + "'>" + h + "</td>";
                }).join("") + "</tr>";
            }).join("");
        }).join("");
        $("sheetView").innerHTML = "<div class='pl-res-top'><div><h2>Table" + (G ? " · grouped by " + esc(G.label.toLowerCase()) : "") + "</h2><p class='vk-muted'>" + plural(rows.length, "row") + ". Right-click a row for the task menu.</p></div>" +
            "<div><button type='button' class='vk-btn' data-cmd='tableSetup'><i class='fa fa-sliders'></i> Set up the table</button> <button type='button' class='vk-btn' data-sheet-csv><i class='fa fa-download'></i> Download (CSV)</button></div></div>" +
            "<div class='pl-list-wrap'><table class='pl-list pl-sheet-table'><thead>" + head + "</thead><tbody>" + (body || "<tr><td colspan='" + cols.length + "' class='vk-muted'>No tasks to show.</td></tr>") + "</tbody></table></div>";
        $("sheetView")._cols = cols; $("sheetView")._rows = groups;
    }
    PL.addView("sheet", "Table and groups");
    PL.onDraw(drawSheet);
    $("sheetView").addEventListener("click", function (e) {
        if (e.target.closest("[data-sheet-csv]")) {
            var cols = $("sheetView")._cols, rows = [];
            $("sheetView")._rows.forEach(function (g) { g.rows.forEach(function (t) { rows.push((g.name !== null ? [g.name] : []).concat(cols.map(function (c) { var v = c.get(t); return c.kind === "date" && v != null ? ds(v) : v; }))); }); });
            csv(($("docTitle").value || "Project") + " table.csv", (plan.sheet.group ? [field(plan.sheet.group).label] : []).concat(cols.map(function (c) { return c.label; })), rows);
            return;
        }
        var tr = e.target.closest("tr[data-id]"); if (tr) PL.select([tr.getAttribute("data-id")], e.ctrlKey || e.metaKey);
    });
    $("sheetView").addEventListener("dblclick", function (e) { var tr = e.target.closest("tr[data-id]"); if (tr) PL.openTask(tr.getAttribute("data-id")); });
    var draft = null;
    function drawTable() {
        $("tbCols").innerHTML = fieldList().map(function (f) { return "<button type='button' class='pl-tog' data-col='" + esc(f.k) + "' aria-pressed='" + (draft.cols.indexOf(f.k) >= 0) + "'>" + esc(f.label) + "</button>"; }).join("");
        $("fxList").innerHTML = draft.fx.map(function (f, i) {
            return "<li><i class='fa fa-calculator'></i> <b>" + esc(f.name) + "</b> = <code>" + esc(f.expr) + "</code>" + (f.green != null || f.amber != null ? " <small>· <i class='pl-light green'></i> up to " + esc(f.green) + " <i class='pl-light amber'></i> up to " + esc(f.amber) + " <i class='pl-light red'></i> above</small>" : "") +
                " <button type='button' class='vk-link-btn' data-unfx='" + i + "'>Remove</button></li>";
        }).join("");
    }
    VK.on("tableSetup", function () {
        draft = JSON.parse(JSON.stringify(plan.sheet)); draft.fx = draft.fx || [];
        var groupable = fieldList().filter(function (f) { return f.kind === "text" || f.kind === "date" || f.k === "dur" || f.k === "pct"; }).filter(function (f) { return ["title", "key", "labels"].indexOf(f.k) < 0; });
        setModernDropdownWithLabelData("#tbGroup", [{ value: "", text: "No grouping" }].concat(groupable.map(function (f) { return { value: f.k, text: f.label }; })), draft.group || "");
        PL.dd("#tbFilter", draft.filter || "all");
        ["#fxName", "#fxExpr", "#fxGreen", "#fxAmber"].forEach(function (s) { setModernInputValue(s, ""); });
        $("fxHelp").innerHTML = "Use field names in square brackets and + − × ÷. Dates count in days. Examples: <code>[Finish] - [Baseline finish]</code> (slip in days), <code>[Cost] / [Baseline cost] * 100</code> (% of budget), <code>[Hours logged] - [Work]</code>.";
        drawTable(); $("tableDialog").showModal();
    });
    $("tbCols").addEventListener("click", function (e) {
        var b = e.target.closest("[data-col]"); if (!b) return;
        var k = b.getAttribute("data-col"), i = draft.cols.indexOf(k);
        if (i >= 0) draft.cols.splice(i, 1); else draft.cols.push(k);
        drawTable();
    });
    $("fxList").addEventListener("click", function (e) { var b = e.target.closest("[data-unfx]"); if (b) { draft.fx.splice(+b.getAttribute("data-unfx"), 1); drawTable(); } });
    VK.on("fxAdd", function () {
        var name = (getModernInputValue("#fxName") || "").trim(), expr = (getModernInputValue("#fxExpr") || "").trim();
        if (!name || !expr) { VK.toast("Give the formula a name and the formula itself.", "warning"); return; }
        try { compile(expr); } catch (err) { VK.toast("That formula doesn't work: " + err.message, "warning"); return; }
        draft.fx.push({ id: PL.uid("f"), name: name.slice(0, 40), expr: expr.slice(0, 200), green: num(getModernInputValue("#fxGreen")), amber: num(getModernInputValue("#fxAmber")) });
        ["#fxName", "#fxExpr", "#fxGreen", "#fxAmber"].forEach(function (s) { setModernInputValue(s, ""); });
        drawTable();
    });
    VK.on("tableGo", function () {
        if (!draft.cols.length && !draft.fx.length) { VK.toast("Pick at least one column.", "warning"); return; }
        PL.remember();
        draft.group = PL.ddv("#tbGroup") || ""; draft.filter = PL.ddv("#tbFilter") || "all";
        plan.sheet = draft; VK.closeDialog($("tableDialog"));
        PL.setView("sheet"); PL.changed();
    });

    // =====================================================================================
    // timeline strip above the Gantt chart
    // =====================================================================================
    function timelineHtml(width) {
        var picked = plan.tasks.filter(function (t) { return t.timeline && !t.inactive && t.start; });
        if (!picked.length) picked = plan.tasks.filter(function (t) { return !t.inactive && t.start && (t.milestone || (t._sum && t.level === 0)); });
        var a = dn(plan.start), b = dn(plan.end);
        if (a === null || b === null || b <= a) return "";
        var W = width || Math.max(600, ($("gantt").clientWidth || 900) - 150), X = function (n) { return Math.max(0, Math.min(W, (n - a) / (b - a) * W)); };
        var bars = picked.filter(function (t) { return !t.milestone; }), lanes = [];
        var bh = bars.map(function (t) {
            var x1 = X(dn(t.start)), x2 = X(dn(t.due) + 1), lane = 0;
            while (lanes[lane] != null && lanes[lane] > x1 - 2) lane++;
            lanes[lane] = x2;
            return "<span class='pl-tl-bar" + (t._crit ? " crit" : "") + "' style='left:" + x1 + "px;width:" + Math.max(6, x2 - x1) + "px;top:" + (8 + lane * 24) + "px' title='" + esc(t.title + " · " + nice(t.start) + " → " + nice(t.due)) + "' data-id='" + esc(t.id) + "'><b>" + esc(t.title) + "</b><small>" + esc(nice(t.start) + " – " + nice(t.due)) + "</small></span>";
        }).join("");
        var top = 8 + Math.max(1, lanes.length) * 24 + 6;
        var mh = picked.filter(function (t) { return t.milestone; }).map(function (t, i) {
            return "<span class='pl-tl-mile" + (PL.isDone(t) ? " done" : "") + "' style='left:" + X(dn(t.start)) + "px;top:" + top + "px' data-id='" + esc(t.id) + "' title='" + esc(t.title + " · " + nice(t.start, true)) + "'><i></i><b class='" + (i % 2 ? "lo" : "") + "'>" + esc(t.title) + "<small>" + esc(nice(t.start)) + "</small></b></span>";
        }).join("");
        var today = PL.todayN(), th = today >= a && today <= b ? "<i class='pl-tl-today' style='left:" + X(today) + "px'><b>Today</b></i>" : "";
        var ticks = "", d = new Date(a * PL.DAY), n = Math.round(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / PL.DAY);
        for (var g = 0; n < b && g < 60; g++) { var dd = new Date(n * PL.DAY); ticks += "<em style='left:" + X(n) + "px'>" + PL.MON[dd.getUTCMonth()] + (dd.getUTCMonth() === 0 ? " " + dd.getUTCFullYear() : "") + "</em>"; n = Math.round(Date.UTC(dd.getUTCFullYear(), dd.getUTCMonth() + 1, 1) / PL.DAY); }
        return "<div class='pl-tl' style='width:" + W + "px;height:" + (top + 44) + "px'><span class='pl-tl-ends'><b>" + esc(nice(plan.start, true)) + "</b><b>" + esc(nice(plan.end, true)) + "</b></span>" + ticks + th + bh + mh + "</div>";
    }
    function drawTimeline() {
        var host = $("timelineStrip"), on = !!PL.prefs.timeline && PL.view === "gantt";
        host.hidden = !on;
        document.querySelectorAll(".pl-timeline-btn").forEach(function (b) { b.classList.toggle("active", !!PL.prefs.timeline); b.setAttribute("aria-pressed", PL.prefs.timeline ? "true" : "false"); });
        if (on) host.innerHTML = timelineHtml() || "<p class='vk-muted'>Set the project's start date to see the timeline.</p>";
    }
    PL.onDraw(drawTimeline);
    VK.on("timeline", function () { PL.prefs.timeline = !PL.prefs.timeline; PL.savePrefs(); if (PL.view !== "gantt") PL.setView("gantt"); else PL.draw(); });
    $("timelineStrip").addEventListener("click", function (e) { var b = e.target.closest("[data-id]"); if (b) { PL.select([b.getAttribute("data-id")]); if (PL.ganttScrollTo) PL.ganttScrollTo(PL.byId(b.getAttribute("data-id"))); } });

    // =====================================================================================
    // print / PDF with page setup: paper, turn, dates, fit to pages, header, footer and page numbers, legend
    // =====================================================================================
    var PAPER = { A4: [210, 297], A3: [297, 420], Letter: [216, 279], Legal: [216, 356] };
    VK.on("printPlan", function () {
        PL.dd("#prWhat", PL.view === "gantt" ? "gantt" : "view"); PL.dd("#prPaper", "A4"); PL.dd("#prOrient", "landscape"); PL.dd("#prFit", "1");
        dps("#prFrom", plan.start); dps("#prTo", plan.end);
        setModernInputValue("#prHead", ($("docTitle").value || "Project") + " · " + nice(ds(PL.todayN()), true)); setModernInputValue("#prFoot", "");
        setModernCheckboxValue("#prLegend", true); setModernCheckboxValue("#prTimeline", !!PL.prefs.timeline);
        $("printDialog").showModal();
    });
    function cssText(s) { return String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\r\n]+/g, " "); }
    VK.on("printGo", function () {
        var what = PL.ddv("#prWhat") || "gantt";
        VK.closeDialog($("printDialog"));
        if (what === "view") {
            document.body.classList.add("pl-printing"); PL.draw();
            setTimeout(function () { window.print(); setTimeout(function () { document.body.classList.remove("pl-printing"); PL.draw(); }, 400); }, 50);
            return;
        }
        var paper = PAPER[PL.ddv("#prPaper") || "A4"], land = (PL.ddv("#prOrient") || "landscape") === "landscape";
        var mmW = land ? paper[1] : paper[0], mmH = land ? paper[0] : paper[1], PX = 96 / 25.4;
        var pageW = Math.floor((mmW - 20) * PX), pageH = Math.floor((mmH - 32) * PX);
        var from = dn(dpv("#prFrom") || plan.start), to = dn(dpv("#prTo") || plan.end);
        if (from === null || to === null || to < from) { VK.toast("Pick the dates to print, with the end after the start.", "warning"); return; }
        var fit = +(PL.ddv("#prFit") || 1), head = (getModernInputValue("#prHead") || "").trim(), foot = (getModernInputValue("#prFoot") || "").trim();
        var legend = !!getModernCheckboxValue("#prLegend"), withTl = !!getModernCheckboxValue("#prTimeline");
        // draw the chart for just those dates, take a copy, then put the screen back
        var keepCols = JSON.stringify(PL.prefs.cols), keepView = PL.view;
        if (what === "chart") Object.keys(PL.prefs.cols).forEach(function (k) { PL.prefs.cols[k] = false; });
        PL.printRange = { lo: from - 2, hi: to + 3 };
        if (PL.view !== "gantt") PL.view = "gantt";
        PL.draw();
        var g = $("gantt").querySelector(".pl-g"), html = g ? g.outerHTML : "", fullW = g ? g.scrollWidth || parseInt(g.style.width, 10) : 1000;
        var bodyEl = g && g.querySelector(".pl-g-body"), headH = g && g.querySelector(".pl-g-head") ? g.querySelector(".pl-g-head").offsetHeight : 48, bodyH = bodyEl ? bodyEl.offsetHeight : 400;
        PL.printRange = null; PL.prefs.cols = JSON.parse(keepCols); PL.view = keepView; PL.draw();
        var tl = withTl ? timelineHtml(Math.min(fullW, pageW * Math.max(1, fit)) - 20) : "";
        var scale = fit ? Math.min(1, pageW * fit / fullW) : 1, cols = Math.max(1, Math.ceil(fullW * scale / pageW - 0.001));
        var tlH = tl ? 130 : 0, firstBody = Math.max(60, Math.floor((pageH - tlH) / scale) - headH - 4), nextBody = Math.max(60, Math.floor(pageH / scale) - headH - 4);
        var rowsPages = [], y = 0; while (y < bodyH) { var hgt = rowsPages.length ? nextBody : firstBody; hgt -= hgt % 32; rowsPages.push([y, hgt]); y += hgt; }
        if (!rowsPages.length) rowsPages.push([0, nextBody]);
        var pages = [];
        rowsPages.forEach(function (rp, ri) {
            for (var c = 0; c < cols; c++) {
                var off = c * pageW / scale;
                pages.push("<section class='pp'>" + (ri === 0 && c === 0 && tl ? "<div class='pp-tl'>" + tl + "</div>" : "") +
                    "<div class='pp-win' style='width:" + pageW + "px;height:" + Math.ceil((headH + rp[1]) * scale) + "px'><div class='pp-in' style='transform:scale(" + scale + ");width:" + (pageW / scale) + "px'>" +
                    "<div class='pp-head' style='height:" + headH + "px'><div style='margin-left:-" + off + "px'>" + html + "</div></div>" +
                    "<div class='pp-body' style='height:" + rp[1] + "px'><div style='margin-left:-" + off + "px;margin-top:-" + (headH + rp[0]) + "px'>" + html + "</div></div></div></div>" +
                    (legend && ri === rowsPages.length - 1 && c === cols - 1 ? "<div class='pp-legend'><span><i class='b'></i>Task</span><span><i class='b crit'></i>Critical</span><span><i class='b done'></i>Done</span><span><i class='s'></i>Phase</span><span><i class='m'></i>Milestone</span><span><i class='base'></i>Baseline</span><span><i class='dl'></i>Deadline</span></div>" : "") +
                    "</section>");
            }
        });
        var styles = [].slice.call(document.querySelectorAll("link[rel=stylesheet], style")).map(function (n) { return n.outerHTML; }).join("");
        var page = "@page { size: " + mmW + "mm " + mmH + "mm; margin: 16mm 10mm 16mm 10mm;" +
            (head ? " @top-left { content: \"" + cssText(head) + "\"; font: 600 10px system-ui, sans-serif; color: #444; }" : "") +
            (foot ? " @bottom-left { content: \"" + cssText(foot) + "\"; font: 10px system-ui, sans-serif; color: #666; }" : "") +
            " @bottom-right { content: \"Page \" counter(page) \" of \" counter(pages); font: 10px system-ui, sans-serif; color: #666; } }";
        var doc = "<!DOCTYPE html><html lang='" + (document.documentElement.lang || "en") + "' class='" + document.documentElement.className + "'><head><meta charset='utf-8'><title>" + esc(head || "Plan") + "</title>" + styles +
            "<style>" + page + " html,body{background:#fff!important;margin:0} body{-webkit-print-color-adjust:exact;print-color-adjust:exact}" +
            ".pp{break-after:page;page-break-after:always} .pp:last-child{break-after:auto;page-break-after:auto} .pp-win{overflow:hidden;position:relative} .pp-in{transform-origin:0 0}" +
            ".pp-head,.pp-body{overflow:hidden;position:relative} .pp .pl-g{position:relative!important} .pp .pl-g-head{position:relative!important;top:0!important} .pp .pl-g-addrow,.pp .pl-grip,.pp .pl-gdot{display:none!important}" +
            ".pp .pl-g-cells{position:relative!important;left:auto!important} .pp-tl{margin-bottom:10px} .pp-legend{display:flex;gap:16px;flex-wrap:wrap;font:11px system-ui,sans-serif;color:#333;margin-top:10px}" +
            ".pp-legend i{display:inline-block;width:22px;height:9px;border-radius:3px;margin-right:5px;vertical-align:middle;background:var(--pl-bar,#5B2A86)} .pp-legend i.crit{background:#C0392B} .pp-legend i.done{background:#2E8B57}" +
            ".pp-legend i.s{height:5px;background:#1E2060} .pp-legend i.m{width:9px;height:9px;transform:rotate(45deg);background:#1E2060} .pp-legend i.base{height:5px;background:#BDBACB} .pp-legend i.dl{width:0;height:0;border:6px solid transparent;border-top-color:#2E8B57;background:none;border-radius:0}</style></head><body>" + pages.join("") + "</body></html>";
        var fr = document.createElement("iframe");
        fr.setAttribute("aria-hidden", "true"); fr.style.cssText = "position:fixed;left:-10000px;top:0;width:" + (pageW + 40) + "px;height:800px;border:0";
        document.body.appendChild(fr);
        var w = fr.contentWindow; w.document.open(); w.document.write(doc); w.document.close();
        var printed = false;
        function go() { if (printed) return; printed = true; try { w.focus(); w.print(); } catch (e) { } setTimeout(function () { fr.remove(); }, 1500); }
        fr.onload = function () { setTimeout(go, 300); };
        setTimeout(go, 2500);
        VK.toast(plural(pages.length, "page") + " ready. Pick “Save as PDF” in the print window for a file.");
    });
})();
