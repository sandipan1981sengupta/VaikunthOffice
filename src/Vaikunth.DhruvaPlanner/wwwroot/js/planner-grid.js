/* Dhruva Planner · spreadsheet editing in the Gantt table, several people on one task, how work spreads (contours),
   hours by day you can type in, rate changes over time, bar styles and editing a project shown inside this one.
   ES5 only (the bundle is minified by NUglify). */
(function () {
    "use strict";
    var PL = window.PL; if (!PL || !PL.plan) return;
    var plan = PL.plan, $ = PL.$, esc = PL.esc, dn = PL.dn, ds = PL.ds, nice = PL.nice;
    function num(v) { var n = parseFloat(String(v == null ? "" : v).replace(/[^0-9.\-]/g, "")); return isNaN(n) ? null : n; }
    function hoursOf(t) { var c = PL.calOf ? PL.calOf(t) : null; return (c && c.hours) || plan.calendar.hours || 8; }
    function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
    function onDd(id, fn) {
        if (window.jQuery) window.jQuery(document).on("change", "#" + id + "_value", function () { fn(); });
        else document.addEventListener("change", function (e) { if (e.target && e.target.id === id + "_value") fn(); });
    }
    function getJson(url) { return fetch(url, { credentials: "same-origin" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
    function postJson(url, body) {
        return fetch(url, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "RequestVerificationToken": PL.token() }, body: JSON.stringify(body) })
            .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || ("Error " + r.status)); return j; }); });
    }
    /** Reads a date typed as 12-01-2027, 12/01/2027, 2027-01-12, "12 Jan" or "12 Jan 2027". */
    function readDate(v) {
        v = String(v == null ? "" : v).trim(); if (!v) return "";
        var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v);
        if (m) return ok(+m[1], +m[2], +m[3]);
        m = /^(\d{1,2})[\-\/.](\d{1,2})(?:[\-\/.](\d{2,4}))?$/.exec(v);
        if (m) return ok(m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : yearNow(), +m[2], +m[1]);
        m = /^(\d{1,2})\s*([a-z]{3})[a-z]*\.?\s*(\d{4})?$/i.exec(v);
        if (m) { var mi = PL.MON.map(function (x) { return x.toLowerCase(); }).indexOf(m[2].toLowerCase()); if (mi >= 0) return ok(m[3] ? +m[3] : yearNow(), mi + 1, +m[1]); }
        return null;
        function ok(y, mo, d) { var dt = new Date(Date.UTC(y, mo - 1, d)); return dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? ds(Math.round(dt.getTime() / PL.DAY)) : null; }
        function yearNow() { return new Date(PL.statusN() * PL.DAY).getUTCFullYear(); }
    }
    /** "Sandy, Priya[50%]" → [{ name, units }]; names are matched to the people in the plan when they can be. */
    function readTeam(v) {
        var out = [], bad = null;
        String(v || "").split(/[,;]/).forEach(function (bit) {
            bit = bit.trim(); if (!bit) return;
            var m = /^(.*?)\s*(?:\[\s*(\d{1,3})\s*%?\s*\])?$/.exec(bit), name = m[1].trim(), u = m[2] ? +m[2] : 100;
            if (!name) { bad = bit; return; }
            var p = PL.person(name); if (p) name = p.name;
            if (!out.some(function (x) { return x.name.toLowerCase() === name.toLowerCase(); })) out.push({ name: name, units: Math.max(1, Math.min(300, u)) });
        });
        return bad ? null : out;
    }
    function teamText(t) { return PL.team(t).map(function (m) { return m.name + (m.units && m.units !== 100 ? "[" + m.units + "%]" : ""); }).join(", "); }
    /** Puts a team on a task: one person at full time stays a plain owner. */
    function setTeam(t, list) {
        if (!list.length) { t.owner = ""; t.assign = null; t.units = null; return; }
        t.owner = list[0].name;
        if (list.length === 1) { t.assign = null; t.units = list[0].units === 100 ? null : list[0].units; }
        else { t.assign = list.map(function (m) { var o = { name: m.name, units: m.units || 100 }; if (m.rate) o.rate = m.rate; return o; }); t.units = null; }
    }
    function usum(list) { return list.reduce(function (a, m) { return a + (m.units > 0 ? m.units : 100); }, 0) || 100; }
    /** Effort-driven: keep the work, change the length when the team changes. */
    function reflow(t, oldSum, newSum, oldWork) {
        if (!t.effort || t.milestone || t._sum || t.ttype === "dur" || oldSum === newSum) return;
        var w = t.work != null ? +t.work : oldWork; if (!(w > 0)) return;
        t.work = w;
        t.dur = Math.max(1, Math.ceil((w - (+t.ot || 0)) / (hoursOf(t) * newSum / 100) - 1e-9));
        if (t.sched === "manual" && t.start) t.due = ds(PL.addWork(dn(t.start), t.dur - 1));
    }
    PL.readTeam = readTeam; PL.teamText = teamText; PL.setTeam = setTeam; PL.readDate = readDate;

    // =====================================================================================
    // cost: every person on the task, each day at the rate that applies that day
    // =====================================================================================
    function rateOn(p, m, n) {
        if (m && m.rate > 0) return +m.rate;
        var r = +p.rate || 0;
        (p.rates || []).forEach(function (x) { if (x.from && dn(x.from) <= n && x.rate >= 0) r = +x.rate; });
        return r;
    }
    PL.rateOn = rateOn;
    PL.costOf = function (t) {
        if (t.inactive) return 0;
        if (t._sum) { var c = 0; PL.descendants(t).forEach(function (d) { if (!PL.isSummary(d)) c += PL.costOf(d); }); return c + (+t.fixedCost || 0); }
        var total = +t.fixedCost || 0, tm = PL.team(t);
        tm.forEach(function (m, i) {
            var p = PL.person(m.name); if (!p) return;
            if (p.kind === "cost" || p.kind === "material") { total += +p.rate || 0; return; }
            var row = t._tp && t._tp[m.name], hrs = 0, last = t._f != null ? t._f : dn(t.start);
            if (row && Object.keys(row).length) Object.keys(row).forEach(function (k) { var h = +row[k] || 0; hrs += h; total += h * rateOn(p, m, +k); });
            else { hrs = tm.length === 1 ? (t._w || 0) : 0; total += hrs * rateOn(p, m, last); }
            if (i === 0 && t.ot > 0) { var ot = Math.min(hrs, +t.ot); total += ot * ((+(p.otRate || 0) || rateOn(p, m, last)) - rateOn(p, m, last)); }
        });
        (t.mats || []).forEach(function (m) { var r = PL.person(m.name); if (r) total += (+m.qty || 1) * (+r.rate || 0); });
        return total;
    };

    // =====================================================================================
    // the Gantt table works like a spreadsheet
    // =====================================================================================
    var EDIT = { name: 1, dur: 1, start: 1, due: 1, pred: 1, owner: 1, pct: 1, points: 1, work: 1, deadline: 1 };
    var host = $("gantt"), cur = null, ed = null;   // cur = { id, k }; ed = the open editor
    function fieldOf(cell) {
        if (!cell || !cell.classList.contains("pl-gc") || cell.classList.contains("c-ind")) return null;
        for (var i = 0; i < cell.classList.length; i++) { var c = cell.classList[i]; if (c.indexOf("c-") === 0) return c.slice(2); }
        return null;
    }
    function rowsNow() { return [].slice.call(host.querySelectorAll(".pl-g-row[data-id], .pl-g-row[data-blank]")).filter(function (r) { return r.getAttribute("data-id") !== "__proj"; }); }
    function rowKey(r) { return r.getAttribute("data-id") || "__b" + r.getAttribute("data-blank"); }
    function isBlank(id) { return String(id || "").indexOf("__b") === 0; }
    function cellsOf(row) { return [].slice.call(row.querySelectorAll(".pl-g-cells > .pl-gc")).filter(function (c) { return fieldOf(c); }); }
    function cellEl(at) {
        if (!at) return null;
        var row = isBlank(at.id) ? host.querySelector(".pl-g-row[data-blank='" + at.id.slice(3) + "']") : host.querySelector(".pl-g-row[data-id='" + String(at.id).replace(/'/g, "") + "']"); if (!row) return null;
        return row.querySelector(".pl-g-cells > .pl-gc.c-" + at.k);
    }
    function mark() {
        [].forEach.call(host.querySelectorAll(".pl-cell-on"), function (c) { c.classList.remove("pl-cell-on"); });
        var c = cellEl(cur); if (c) c.classList.add("pl-cell-on");
        return c;
    }
    PL.onDraw(redrawn); PL.ganttDrawn.push(redrawn);
    function redrawn() {
        if (PL.view !== "gantt") { ed = null; return; }
        var c = mark();
        if (!ed || ed.box.isConnected) return;
        // the table was redrawn while typing: put the box back where it was
        if (!c) {   // scrolled out of sight: keep what was typed
            var e = ed; ed = null;
            if (e.box.value !== e.start && (e.t._blank || PL.byId(e.t.id))) setTimeout(function () { var r = commit(e.t._blank ? e.t : PL.byId(e.t.id), e.k, e.box.value.trim()); if (r && r.warn) VK.toast(r.warn, "warning"); }, 0);
            return;
        }
        var a = ed.box.selectionStart, b = ed.box.selectionEnd;
        c.classList.add("pl-cell-editing"); c.appendChild(ed.box); ed.box.focus({ preventScroll: true }); ed.box.setSelectionRange(a, b);
    }
    function show(c) { if (c && c.scrollIntoView) c.scrollIntoView({ block: "nearest", inline: "nearest" }); }
    function go(dr, dc) {
        if (cur && !isBlank(cur.id) && !cellEl(cur) && PL.byId(cur.id)) { PL.ganttScrollTo(PL.byId(cur.id), true); PL.draw(); }   // long plan: bring its row back first
        var rows = rowsNow(); if (!rows.length) return;
        var ri = 0, ci = 0;
        rows.forEach(function (r, i) { if (rowKey(r) === (cur && cur.id)) ri = i; });
        var cells = cellsOf(rows[ri]); cells.forEach(function (c, i) { if (fieldOf(c) === (cur && cur.k)) ci = i; });
        ri = Math.max(0, Math.min(rows.length - 1, ri + dr));
        var cells2 = cellsOf(rows[ri]);
        ci = Math.max(0, Math.min(cells2.length - 1, ci + dc));
        // Tab and the side arrows step over columns that are worked out for you (key, cost, date limit)
        while (dc && !EDIT[fieldOf(cells2[ci])] && ci + dc >= 0 && ci + dc < cells2.length) ci += dc;
        if (dc && ci === cells.length - 1 && dc > 0 && ri < rows.length - 1 && cur && fieldOf(cells[ci]) === cur.k) { ri++; cells2 = cellsOf(rows[ri]); ci = 0; }
        var id = rowKey(rows[ri]);
        cur = { id: id, k: fieldOf(cells2[ci]) };
        if (!isBlank(id) && (PL.sel.length !== 1 || PL.sel[0] !== id)) PL.select([id]); else mark();
        show(mark());
    }
    function canEdit(t, k) {
        if (!t || !EDIT[k]) return "That column is worked out for you.";
        if (t.sub && k !== "name") return "This row is another project. Double-click it to change that project's tasks.";
        if (t._sum && k !== "name" && k !== "deadline") return "A phase takes this from the tasks under it.";
        if (t.milestone && (k === "work" || k === "due")) return "A milestone has no length.";
        return null;
    }
    function valueFor(t, k) {
        if (k === "name") return t.title || "";
        if (k === "dur") return t.milestone ? "0" : (t.dur || 1) + (t.elapsed ? "ed" : "d") + (t.est ? "?" : "");
        if (k === "start") return PL.dmy(t.start);
        if (k === "due") return PL.dmy(t.due);
        if (k === "pred") return PL.predText ? PL.predText(t) : "";
        if (k === "owner") return teamText(t);
        if (k === "pct") return String(PL.isDone(t) ? 100 : t.progress || 0);
        if (k === "points") return t.points == null ? "" : String(t.points);
        if (k === "work") return t._w ? String(Math.round(t._w * 10) / 10) + "h" : "";
        if (k === "deadline") return PL.dmy(t.deadline);
        return "";
    }
    function begin(text) {
        if (cur && isBlank(cur.id)) {
            if (cur.k !== "name") { VK.toast("Type the task name first, in the Task name column."); return; }
        }
        var t = cur && (isBlank(cur.id) ? { _blank: true } : PL.byId(cur.id)); if (!t) return;
        var why = t._blank ? null : canEdit(t, cur.k); if (why) { VK.toast(why); return; }
        var c = cellEl(cur); if (!c) return;
        show(c);
        var box = document.createElement("input");
        box.className = "pl-cell-ed"; box.type = "text"; box.setAttribute("aria-label", "Edit " + cur.k);
        box.value = text == null ? (t._blank ? "" : valueFor(t, cur.k)) : text;
        if (cur.k === "owner") box.setAttribute("list", "plPeopleList");
        c.classList.add("pl-cell-editing"); c.appendChild(box);
        ed = { box: box, t: t, k: cur.k, start: box.value };
        box.focus();
        if (text == null) box.select(); else box.setSelectionRange(box.value.length, box.value.length);
    }
    function people() {
        var dl = $("plPeopleList");
        if (!dl) { dl = document.createElement("datalist"); dl.id = "plPeopleList"; document.body.appendChild(dl); }
        dl.innerHTML = PL.peopleNames().map(function (n) { return "<option value='" + esc(n) + "'></option>"; }).join("");
    }
    function finish(save) {
        if (!ed) return true;
        var e = ed; ed = null;
        if (!save || e.box.value === e.start) { PL.draw(); return true; }
        var msg = commit(e.t, e.k, e.box.value.trim());
        if (msg && msg.warn) { VK.toast(msg.warn, "warning"); ed = e; e.box.focus(); e.box.select(); return false; }
        return true;
    }
    /** Applies one typed cell. Returns { warn } when the text can't be used. */
    function commit(t, k, v) {
        var undo = function () { PL.remember(); };
        if (t._blank) {
            if (!v) return null;
            var nt = PL.addTaskAtEnd(v);
            cur = { id: nt.id, k: "name" };
            return null;
        }
        if (k === "name") {
            if (!v) return { warn: "A task needs a name." };
            undo(); t.title = v.slice(0, 200); if (t.sub) t.sub.title = t.sub.title || v;
            PL.logOn(t, "renamed it"); PL.changed(); return null;
        }
        if (k === "dur") {
            var m = /^(\d+(?:\.\d+)?)\s*(d|day|days|ed|edays?|w|wk|wks|weeks?|h|hr|hrs|hours?|m|mo|mons?|months?)?\s*(\?)?$/i.exec(v);
            if (!m) return { warn: "Type a length like 5d, 2w, 16h, 3ed (calendar days) or 5d? for a rough guess." };
            var n = +m[1], u = (m[2] || "d").toLowerCase(), H = hoursOf(t), d;
            if (u.charAt(0) === "w") d = n * 5; else if (u.charAt(0) === "h") d = n / H; else if (u.charAt(0) === "m") d = n * 20; else d = n;
            undo();
            t.elapsed = u.indexOf("ed") === 0 ? true : null;
            t.est = m[3] ? true : null;
            if (n === 0) { t.milestone = true; t.dur = 0; t.due = t.start; }
            else {
                if (t.milestone) t.milestone = false;
                t.dur = Math.max(1, Math.ceil(d - 1e-9)); t.work = t.ttype === "work" ? t.work : (t.work != null && t.ttype !== "dur" ? null : t.work);
                if (t.sched === "manual" && t.start) t.due = ds(t.elapsed ? dn(t.start) + t.dur - 1 : PL.addWork(dn(t.start), t.dur - 1));
            }
            PL.logOn(t, "changed the length to " + (t.milestone ? "0 (milestone)" : t.dur + (t.elapsed ? " calendar" : " working") + " days")); PL.changed(); return null;
        }
        if (k === "start" || k === "due" || k === "deadline") {
            var iso = readDate(v);
            if (iso === null) return { warn: "Type the date as dd-mm-yyyy, like 15-01-2027, or as 15 Jan." };
            if (k === "deadline") { undo(); t.deadline = iso || null; PL.logOn(t, iso ? "set the deadline to " + nice(iso, true) : "removed the deadline"); PL.changed(); return null; }
            if (k === "start") {
                undo();
                t.start = iso || null;
                if (t.milestone) t.due = t.start;
                else if (t.sched === "manual") { if (!t.start) t.start = ds(PL.onWork(PL.statusN())); t.due = ds(PL.addWork(dn(t.start), Math.max(1, t.dur || 1) - 1)); }
                PL.logOn(t, iso ? "moved the start to " + nice(iso, true) : "let the links set the start"); PL.changed(); return null;
            }
            if (!iso) return { warn: "A finish date is needed. Change the length instead to make it shorter." };
            var from = t._s != null ? t._s : dn(t.start);
            if (from != null && dn(iso) < from) return { warn: "The finish is before the start (" + nice(ds(from), true) + ")." };
            undo();
            t.dur = from != null ? Math.max(1, t.elapsed ? dn(iso) - from + 1 : PL.workBetween(from, dn(iso))) : t.dur;
            if (t.sched === "manual") t.due = iso;
            PL.logOn(t, "moved the finish to " + nice(iso, true)); PL.changed(); return null;
        }
        if (k === "pred") {
            var list = [], err = null;
            v.split(/[,;]/).forEach(function (bit) {
                bit = bit.trim(); if (!bit || err) return;
                var mm = /^([A-Za-z0-9]+-)?(\d+)\s*(FS|SS|FF|SF)?\s*(?:([+\-−])\s*(.+))?$/i.exec(bit);
                if (!mm) { err = "“" + bit + "” isn't a link. Type task numbers like 2, 3SS+1d or 4FS-50%."; return; }
                var key = (mm[1] ? mm[1].toUpperCase() : "") + mm[2], p = null;
                plan.tasks.forEach(function (x) { if (!p && (mm[1] ? x.key.toUpperCase() === key : (x.key.split("-")[1] || x.key) === mm[2])) p = x; });
                if (!p) { err = "There's no task " + key + "."; return; }
                if (p === t) { err = "A task can't wait for itself."; return; }
                if (PL.isSummary(p) && PL.descendants(p).indexOf(t) >= 0) { err = p.key + " is the phase this task sits in."; return; }
                if (PL.wouldLoop(t, p)) { err = "That would make a circle: " + p.key + " already waits for this task."; return; }
                var lg = mm[5] ? PL.parseLag(mm[5]) : { lag: 0, unit: "d" };
                if (!lg) { err = "“" + mm[5] + "” isn't a gap. Use 2d, 3ed or 50%."; return; }
                if (mm[4] && mm[4] !== "+") lg.lag = -lg.lag;
                if (!list.some(function (d) { return d.id === p.id; })) list.push({ id: p.id, type: (mm[3] || "FS").toUpperCase(), lag: lg.lag, lagUnit: lg.unit === "d" ? null : lg.unit });
            });
            if (err) return { warn: err };
            undo(); t.deps = list;
            PL.logOn(t, list.length ? "changed what it waits for" : "removed its links"); PL.changed(); return null;
        }
        if (k === "owner") {
            var team = readTeam(v); if (!team) return { warn: "Type names with commas between them, like Sandy, Priya[50%]." };
            var o = usum(PL.team(t)), ow = t._w;
            undo(); setTeam(t, team); reflow(t, o, usum(team), ow);
            var unknown = team.filter(function (m) { return !PL.person(m.name); }).map(function (m) { return m.name; });
            PL.logOn(t, team.length ? "gave it to " + team.map(function (m) { return m.name; }).join(", ") : "took the owner off");
            PL.fire("assigned", t); PL.changed();
            if (unknown.length) VK.toast(unknown.join(", ") + (unknown.length === 1 ? " isn't" : " aren't") + " in the Resource sheet yet, so no rate is used.", "warning");
            return null;
        }
        if (k === "pct") {
            var p2 = num(v); if (p2 === null || p2 < 0 || p2 > 100) return { warn: "Type a number from 0 to 100." };
            undo(); t.progress = Math.round(p2); PL.syncStatus(t, "progress");
            PL.logOn(t, "set it to " + t.progress + "% done"); PL.changed(); return null;
        }
        if (k === "points") {
            var pt = v === "" ? null : num(v); if (v !== "" && (pt === null || pt < 0)) return { warn: "Type a number of story points, or leave it empty." };
            undo(); t.points = pt; PL.changed(); return null;
        }
        if (k === "work") {
            var mw = /^(\d+(?:\.\d+)?)\s*(h|hr|hrs|hours?|d|days?)?$/i.exec(v);
            if (v === "") { undo(); t.work = null; PL.changed(); return null; }
            if (!mw) return { warn: "Type hours like 40h, or days like 5d." };
            var w = +mw[1] * (mw[2] && mw[2].charAt(0).toLowerCase() === "d" ? hoursOf(t) : 1);
            undo(); t.work = w;
            if (t.ttype !== "dur") t.dur = Math.max(1, Math.ceil((w - (+t.ot || 0)) / (hoursOf(t) * usum(PL.team(t).length ? PL.team(t) : [{ units: t.units || 100 }]) / 100) - 1e-9));
            if (t.sched === "manual" && t.start) t.due = ds(PL.addWork(dn(t.start), t.dur - 1));
            PL.logOn(t, "set the work to " + w + " h"); PL.changed(); return null;
        }
        return null;
    }
    // clicks: pick a cell; the number at the left picks the whole row
    host.addEventListener("click", function (e) {
        if (ed && e.target === ed.box) return;
        var c = e.target.closest(".pl-g-cells > .pl-gc"), row = e.target.closest(".pl-g-row[data-id], .pl-g-row[data-blank]");
        if (ed && !finish(true)) return;
        if (!c || !row || e.target.closest("[data-fold], #ganttNew") || row.getAttribute("data-id") === "__proj") { if (!c) return; cur = null; mark(); return; }
        var k = fieldOf(c);
        cur = k ? { id: rowKey(row), k: k } : null;
        mark();
        // one click is enough to type in the cell; a double-click opens the task window
        if (!k || e.ctrlKey || e.metaKey || e.shiftKey || document.querySelector("dialog[open]")) return;
        if (isBlank(cur.id) ? k !== "name" : canEdit(PL.byId(cur.id), k)) return;
        people(); begin(null);
    });
    host.addEventListener("dblclick", function () { if (ed) finish(false); }, true);
    document.addEventListener("mousedown", function (e) {
        if (!cur || PL.view !== "gantt") return;
        if (e.target.closest("#gantt .pl-g-cells, .pl-ctx, dialog, .vk-toast, [role=listbox]")) return;
        if (ed) finish(true);
        if (!e.target.closest("#gantt")) { cur = null; mark(); }
    }, true);
    host.addEventListener("keydown", function (e) {
        if (!ed || e.target !== ed.box) return;
        var k = e.key;
        if (k === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false); return; }
        if (k === "Enter" || k === "Tab") {
            e.preventDefault(); e.stopPropagation();
            if (finish(true)) setTimeout(function () { go(k === "Enter" ? (e.shiftKey ? -1 : 1) : 0, k === "Tab" ? (e.shiftKey ? -1 : 1) : 0); }, 0);
            return;
        }
        if ((k === "ArrowUp" || k === "ArrowDown") && !e.altKey) { e.preventDefault(); e.stopPropagation(); if (finish(true)) setTimeout(function () { go(k === "ArrowDown" ? 1 : -1, 0); }, 0); }
    }, true);
    document.addEventListener("keydown", function (e) {
        if (!cur || ed || PL.view !== "gantt") return;
        if (e.target.closest("input, textarea, select, [contenteditable], dialog")) return;
        if (!isBlank(cur.id) && !PL.byId(cur.id)) { cur = null; return; }
        var k = e.key || "";
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        var moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Enter: [e.shiftKey ? -1 : 1, 0], Tab: [0, e.shiftKey ? -1 : 1] };
        if (moves[k]) { e.preventDefault(); e.stopImmediatePropagation(); go(moves[k][0], moves[k][1]); return; }
        if (k === "F2") { e.preventDefault(); e.stopImmediatePropagation(); people(); begin(null); return; }
        if (k === "Escape") { cur = null; mark(); return; }
        if (k === "Delete" || k === "Backspace") {
            e.preventDefault(); e.stopImmediatePropagation();
            if (isBlank(cur.id)) return;
            var t = PL.byId(cur.id), why = canEdit(t, cur.k);
            if (why) { VK.toast(why); return; }
            if (k === "Backspace") { people(); begin(""); return; }
            if (["pred", "owner", "deadline", "points", "work", "start"].indexOf(cur.k) < 0) { VK.toast("This cell can't be empty. Click the row number on the left and press Delete to remove the whole task."); return; }
            var r = commit(t, cur.k, ""); if (r && r.warn) VK.toast(r.warn, "warning");
            return;
        }
        if (k.length === 1 && k !== " " || (k === " " && cur.k === "name")) { e.preventDefault(); e.stopImmediatePropagation(); people(); begin(k); }
    }, true);
    // the typing row at the bottom: arrows and Tab leave it like any other cell
    host.addEventListener("keydown", function (e) {
        if (!e.target.matches || !e.target.matches("#ganttNew")) return;
        var k = e.key;
        if (k !== "ArrowUp" && k !== "ArrowDown" && k !== "Escape" && k !== "Tab") return;
        e.preventDefault(); e.stopPropagation();
        var v = e.target.value.trim();
        e.target.value = "";
        e.target.blur(); cur = { id: "__b0", k: "name" };
        if (v && k !== "Escape") { var nt = PL.addTaskAtEnd(v); cur = { id: nt.id, k: "name" }; }
        if (k === "Escape") { mark(); return; }
        go(k === "ArrowUp" ? -1 : k === "ArrowDown" ? 1 : 0, k === "Tab" ? (e.shiftKey ? -1 : 1) : 0);
    }, true);
    // clicking somewhere else keeps what was typed, like a spreadsheet. A click in the table finishes first,
    // because adding the task redraws the rows under the pointer.
    var downInGantt = false;
    document.addEventListener("pointerdown", function (e) {
        downInGantt = host.contains(e.target);
        if (!downInGantt) keepTyped();   // ribbon buttons don't take the focus, so add the task first: Indent then works on it
    }, true);
    document.addEventListener("keydown", function () { downInGantt = false; }, true);
    host.addEventListener("focusout", function (e) {
        var box = e.target; if (!box || box.id !== "ganttNew" || !box.isConnected || !document.hasFocus()) return;
        var v = box.value.trim(); if (!v) return;
        if (downInGantt) document.addEventListener("pointerup", function () { setTimeout(keepTyped, 0); }, { once: true });
        else keepTyped();
    });
    function keepTyped() {
        var box = $("ganttNew"), v = box ? box.value.trim() : ""; if (!v) return;
        box.value = ""; box.blur();
        PL.addTaskAtEnd(v);
        if (cur && isBlank(cur.id)) { var n = +cur.id.slice(3); if (n > 0) cur.id = "__b" + (n - 1); }   // same place on screen
        mark();
    }
    // the row number picks the row only, so Delete removes the task like before
    host.addEventListener("click", function (e) { if (e.target.closest(".c-ind")) { cur = null; mark(); } });

    // column widths: drag the edge of a heading
    var sz = null;
    host.addEventListener("pointerdown", function (e) {
        var g = e.target.closest(".pl-colsz"); if (!g) return;
        var h = g.parentNode; e.preventDefault(); e.stopPropagation();
        sz = { k: h.getAttribute("data-col"), x: e.clientX, w: h.getBoundingClientRect().width, el: h };
        g.setPointerCapture && g.setPointerCapture(e.pointerId);
        document.body.classList.add("pl-col-resizing");
    }, true);
    document.addEventListener("pointermove", function (e) {
        if (!sz) return;
        var w = Math.max(40, Math.min(600, Math.round(sz.w + e.clientX - sz.x)));
        sz.el.style.width = w + "px"; sz.nw = w;
    });
    document.addEventListener("pointerup", function () {
        if (!sz) return;
        var s = sz; sz = null; document.body.classList.remove("pl-col-resizing");
        if (!s.nw) return;
        PL.prefs.colW = PL.prefs.colW || {}; PL.prefs.colW[s.k] = s.nw; PL.savePrefs(); PL.draw();
    });
    host.addEventListener("dblclick", function (e) {
        var g = e.target.closest(".pl-colsz"); if (!g) return;
        e.stopImmediatePropagation();
        var k = g.parentNode.getAttribute("data-col");
        if (PL.prefs.colW) { delete PL.prefs.colW[k]; PL.savePrefs(); PL.draw(); }
    }, true);

    // =====================================================================================
    // windows grow to show an open list in full, instead of cutting it off behind a scrollbar
    // =====================================================================================
    function fitOpenList(dd) {
        var body = dd.closest(".vk-dialog-body"); if (!body) return;
        var menu = dd.querySelector(".ddwl-menu"); if (!menu) return;
        if (!dd.classList.contains("open")) return;
        var need = menu.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom + 50;   // room for the list and its soft shadow
        if (need <= 0) return;
        var room = window.innerHeight - body.closest("dialog").getBoundingClientRect().bottom - 8;   // what the screen still has below the window
        if (!body.getAttribute("data-h0")) body.setAttribute("data-h0", "1");
        body.style.minHeight = (body.clientHeight + Math.max(0, Math.min(need, room > 0 ? room + need : need))) + "px";
        menu.scrollIntoView({ block: "nearest" });
    }
    if (window.MutationObserver) new MutationObserver(function (list) {
        list.forEach(function (m) {
            var el = m.target;
            if (el.classList && el.classList.contains("modern-dropdown-with-label") && el.classList.contains("open") && el.closest(".vk-dialog")) setTimeout(function () { fitOpenList(el); }, 0);
        });
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class"] });
    document.addEventListener("close", function (e) {
        var d = e.target; if (!d || !d.querySelectorAll) return;
        [].forEach.call(d.querySelectorAll(".vk-dialog-body[data-h0]"), function (b) { b.style.minHeight = ""; b.removeAttribute("data-h0"); });
    }, true);

    // =====================================================================================
    // the task window: people on the task and how the work spreads
    // =====================================================================================
    var team = [], openOwner = "", openSum = 100, openW = 0, touched = false;
    function drawTeam() {
        $("tTeam").innerHTML = team.length ? team.map(function (m, i) {
            var p = PL.person(m.name);
            return "<li>" + PL.avatar(m.name, "sm") + "<b>" + esc(m.name) + (i === 0 ? " <small class='pl-tag'>owner</small>" : "") + "</b><small>" + m.units + "% of their day" +
                (m.rate ? " · ₹" + m.rate + "/h on this task" : p && p.rate ? " · ₹" + p.rate + "/h" : "") + "</small>" +
                (i > 0 ? "<button type='button' class='pl-icon-btn' data-team-up='" + i + "' title='Make owner' aria-label='Make " + esc(m.name) + " the owner'><i class='fa fa-arrow-up'></i></button>" : "") +
                "<button type='button' class='pl-icon-btn' data-team-del='" + i + "' title='Take off this task' aria-label='Take " + esc(m.name) + " off this task'><i class='fa fa-times'></i></button></li>";
        }).join("") : "<li class='vk-muted'>Nobody yet. Pick people above, or set the owner at the top.</li>";
    }
    PL.taskOpen.push(function (t) {
        team = t ? PL.team(t).map(function (m) { return { name: m.name, units: m.units || 100, rate: m.rate || null }; }) : [];
        openOwner = t ? t.owner || "" : ""; openSum = usum(team); openW = t ? t._w || 0 : 0; touched = false;
        setModernDropdownWithLabelData("#asName", [{ value: "", text: "Pick someone" }].concat(PL.peopleNames().map(function (n) { return { value: n, text: n }; })), "");
        setModernInputValue("#asUnits", ""); setModernInputValue("#asRate", "");
        PL.dd("#tContour", t && t.contour ? t.contour : "flat");
        drawTeam();
    });
    VK.on("addAssign", function () {
        var n = PL.ddv("#asName"); if (!n) { VK.toast("Pick a person first.", "warning"); return; }
        var u = num(getModernInputValue("#asUnits")), r = num(getModernInputValue("#asRate"));
        var have = team.filter(function (m) { return m.name === n; })[0];
        if (have) { have.units = u > 0 ? Math.min(300, Math.round(u)) : have.units; if (r > 0) have.rate = r; }
        else team.push({ name: n, units: u > 0 ? Math.min(300, Math.round(u)) : 100, rate: r > 0 ? r : null });
        touched = true;
        setModernDropdownWithLabelValue("#asName", ""); setModernInputValue("#asUnits", ""); setModernInputValue("#asRate", "");
        drawTeam();
    });
    $("tTeam").addEventListener("click", function (e) {
        var d = e.target.closest("[data-team-del]"), u = e.target.closest("[data-team-up]");
        if (d) { team.splice(+d.getAttribute("data-team-del"), 1); touched = true; drawTeam(); }
        if (u) { var i = +u.getAttribute("data-team-up"), m = team.splice(i, 1)[0]; team.unshift(m); touched = true; drawTeam(); }
    });
    PL.taskSave.push(function (t) {
        var ch = [];
        var c = PL.ddv("#tContour") || "flat"; if ((t.contour || "flat") !== c) { t.contour = c === "flat" ? null : c; ch.push("how the work spreads"); }
        var own = t.owner || "";
        if (own !== openOwner) {   // the owner box at the top changed
            team = team.filter(function (m) { return m.name !== own; });
            if (team.length && team[0].name === openOwner) team.shift();
            if (own) team.unshift({ name: own, units: t.units || 100 });
            touched = touched || team.length > 1;
        }
        if (touched) {
            var before = JSON.stringify(PL.team(t));
            setTeam(t, team);
            reflow(t, openSum, usum(team), openW);
            if (JSON.stringify(PL.team(t)) !== before) ch.push("the people on it");
        }
        return ch.length ? ch.join(", ") : null;
    });

    // =====================================================================================
    // the person window: rate changes over time
    // =====================================================================================
    var rates = [];
    function drawRates() {
        $("rRates").innerHTML = rates.length ? rates.map(function (r, i) {
            return "<li><b>From " + esc(nice(r.from, true)) + "</b><small>₹" + r.rate + "</small><button type='button' class='pl-icon-btn' data-rate-del='" + i + "' aria-label='Remove this rate'><i class='fa fa-times'></i></button></li>";
        }).join("") : "<li class='vk-muted'>Same rate the whole time. Add a date to change it from then on.</li>";
    }
    PL.personOpen.push(function (p) {
        rates = p && p.rates ? p.rates.map(function (r) { return { from: r.from, rate: r.rate }; }) : [];
        setModernDatePickerWithLabelValue("#rtFrom", ""); setModernInputValue("#rtRate", "");
        drawRates();
    });
    VK.on("addRate", function () {
        var f = PL.fromDmy(getModernDatePickerWithLabelValue("#rtFrom")), r = num(getModernInputValue("#rtRate"));
        if (!f || r === null || r < 0) { VK.toast("Pick the date and type the new rate.", "warning"); return; }
        rates = rates.filter(function (x) { return x.from !== f; }); rates.push({ from: f, rate: r });
        rates.sort(function (a, b) { return a.from < b.from ? -1 : 1; });
        setModernDatePickerWithLabelValue("#rtFrom", ""); setModernInputValue("#rtRate", "");
        drawRates();
    });
    $("rRates").addEventListener("click", function (e) { var b = e.target.closest("[data-rate-del]"); if (b) { rates.splice(+b.getAttribute("data-rate-del"), 1); drawRates(); } });
    PL.personSave.push(function (p) { p.rates = rates.length ? rates.slice() : null; });

    // =====================================================================================
    // hours by day: by task or by person, type to change a day
    // =====================================================================================
    var hFrom = null, hBy = "task", hCut = 0;
    PL.addView("hours", "Hours by day");
    function hoursRows() {
        var leaves = plan.tasks.filter(function (t) { return !t._sum && !t.milestone && !t.inactive && !t.sub && PL.team(t).length && PL.team(t).every(function (m) { var p = PL.person(m.name); return !p || !p.kind || p.kind === "work"; }); });
        var out = [];
        // big plans: only the tasks with work in the two weeks on show
        hCut = 0;
        if (leaves.length > 150) {
            var all = leaves.length;
            leaves = leaves.filter(function (t) { return (t._s <= hFrom + 13 && t._f >= hFrom) || Object.keys(t.hours || {}).some(function (n) { return Object.keys(t.hours[n]).some(function (k) { return dn(k) >= hFrom && dn(k) <= hFrom + 13; }); }); });
            hCut = all - leaves.length;
        }
        if (hBy === "task") leaves.forEach(function (t) {
            out.push({ head: true, label: "<span class='pl-key'>" + esc(t.key) + "</span> " + esc(t.title), sub: nice(t.start) + " → " + nice(t.due), t: t, names: PL.team(t).map(function (m) { return m.name; }) });
            PL.team(t).forEach(function (m) { out.push({ t: t, n: m.name, label: PL.avatar(m.name, "sm") + " " + esc(m.name) + (m.units !== 100 ? " <small>" + m.units + "%</small>" : "") }); });
        });
        else {
            var by = {};
            leaves.forEach(function (t) { PL.team(t).forEach(function (m) { (by[m.name] = by[m.name] || []).push(t); }); });
            Object.keys(by).sort().forEach(function (n) {
                out.push({ head: true, label: PL.avatar(n, "sm") + " " + esc(n), person: n, list: by[n] });
                by[n].forEach(function (t) { out.push({ t: t, n: n, label: "<span class='pl-key'>" + esc(t.key) + "</span> " + esc(t.title) }); });
            });
        }
        return out;
    }
    function drawHours() {
        if (PL.view !== "hours") return;
        var h = $("hoursView"); if (!h) return;
        if (hFrom === null) {
            var first = null; plan.tasks.forEach(function (t) { if (!t._sum && t._s != null && !PL.isDone(t)) first = first === null ? t._s : Math.min(first, t._s); });
            var base = Math.max(first === null ? PL.statusN() : first, Math.min(PL.statusN(), first === null ? PL.statusN() : PL.statusN()));
            if (first !== null && first > PL.statusN()) base = first;
            hFrom = base - ((new Date(base * PL.DAY).getUTCDay() + 6) % 7);
        }
        var days = []; for (var d = hFrom; d < hFrom + 14; d++) days.push(d);
        var rows = hoursRows();
        var head = "<tr><th class='pl-h-name'>" + (hBy === "task" ? "Task and people" : "Person and tasks") + "</th>" + days.map(function (d) { var dt = new Date(d * PL.DAY); return "<th class='" + (PL.isWork(d) ? "" : "off") + "'>" + PL.WD[dt.getUTCDay()].charAt(0) + "<b>" + dt.getUTCDate() + "</b><small>" + PL.MON[dt.getUTCMonth()] + "</small></th>"; }).join("") + "<th>Total</th></tr>";
        var body = rows.map(function (r, ri) {
            if (r.head) {
                var tot = 0;
                var cells = days.map(function (d) {
                    var s = 0;
                    if (r.t) r.names.forEach(function (n) { s += (r.t._tp && r.t._tp[n] && r.t._tp[n][d]) || 0; });
                    else r.list.forEach(function (t) { s += (t._tp && t._tp[r.person] && t._tp[r.person][d]) || 0; });
                    tot += s;
                    var over = r.person && s > (PL.person(r.person) && PL.person(r.person).hours || plan.calendar.hours) + 0.01;
                    return "<td class='" + (PL.isWork(d) ? "" : "off") + (over ? " hi" : "") + "'>" + (s ? Math.round(s * 10) / 10 : "") + "</td>";
                }).join("");
                var all = 0;
                if (r.t) r.names.forEach(function (n) { all += sumRow(r.t, n); }); else r.list.forEach(function (t) { all += sumRow(t, r.person); });
                return "<tr class='pl-h-head'><th class='pl-h-name'>" + r.label + (r.sub ? "<small>" + esc(r.sub) + "</small>" : "") + "</th>" + cells + "<td class='tot'>" + Math.round(all * 10) / 10 + " h</td></tr>";
            }
            var typed = (r.t.hours || {})[r.n] || {};
            return "<tr><th class='pl-h-name pl-h-who'>" + r.label + "</th>" + days.map(function (d, ci) {
                var v = r.t._tp && r.t._tp[r.n] && r.t._tp[r.n][d], k = ds(d), mine = typed[k] != null, inSpan = d >= r.t._s && d <= r.t._f;
                return "<td class='" + (PL.isWork(d) ? "" : "off") + (mine ? " typed" : "") + (inSpan ? " span" : "") + "'><input class='pl-h-in' data-r='" + ri + "' data-c='" + ci + "' data-t='" + esc(r.t.id) + "' data-n='" + esc(r.n) + "' data-d='" + k + "' value='" + (v ? Math.round(v * 100) / 100 : "") + "' inputmode='decimal' maxlength='5' aria-label='" + esc(r.n + ", " + r.t.key + ", " + nice(k, true)) + "' title='" + (mine ? "Typed by you. Clear it to go back to the worked-out hours." : "Worked out from the task. Type to change it.") + "'></td>";
            }).join("") + "<td class='tot'>" + Math.round(sumRow(r.t, r.n) * 10) / 10 + " h</td></tr>";
        }).join("");
        h.innerHTML = "<div class='pl-u-top'><button type='button' class='vk-btn' data-hw='-7' aria-label='A week earlier'><i class='fa fa-angle-left'></i></button><b>" + nice(ds(hFrom)) + " → " + nice(ds(hFrom + 13), true) + "</b>" +
            "<button type='button' class='vk-btn' data-hw='7' aria-label='A week later'><i class='fa fa-angle-right'></i></button><button type='button' class='vk-btn' data-hw='0'>This week</button><span class='vk-fill'></span>" +
            "<span class='pl-h-by' role='group' aria-label='Group by'><button type='button' class='pl-seg" + (hBy === "task" ? " on" : "") + "' data-hby='task' aria-pressed='" + (hBy === "task") + "'>By task</button><button type='button' class='pl-seg" + (hBy === "person" ? " on" : "") + "' data-hby='person' aria-pressed='" + (hBy === "person") + "'>By person</button></span></div>" +
            (rows.length ? "<div class='pl-u-wrap'><table class='pl-u pl-h'>" + head + body + "</table></div>" : "<p class='vk-empty'>" + (hCut ? "No work in these two weeks. Use the arrows to move to other weeks." : "Give tasks people and their hours show here, day by day.") + "</p>") +
            (hCut ? "<p class='vk-muted pl-u-note'>Showing the tasks with work in these two weeks. " + hCut + " more are in other weeks.</p>" : "") +
            "<p class='vk-muted pl-u-note'>Type hours in a day to change it, like a timesheet. A blue cell is one you typed; clear it to go back to the worked-out hours. Enter goes down, Tab goes right.</p>";
    }
    function sumRow(t, n) { var r = t._tp && t._tp[n], s = 0; if (r) Object.keys(r).forEach(function (k) { s += +r[k] || 0; }); return s; }
    PL.onDraw(drawHours);
    var hv = $("hoursView");
    if (hv) {
        hv.addEventListener("click", function (e) {
            var b = e.target.closest("[data-hw]"); if (b) { var n = +b.getAttribute("data-hw"); if (n) hFrom += n; else { hFrom = null; var s = PL.statusN(); hFrom = s - ((new Date(s * PL.DAY).getUTCDay() + 6) % 7); } drawHours(); return; }
            var g = e.target.closest("[data-hby]"); if (g) { hBy = g.getAttribute("data-hby"); drawHours(); }
        });
        hv.addEventListener("focusin", function (e) { if (e.target.classList.contains("pl-h-in")) e.target.select(); });
        hv.addEventListener("change", function (e) {
            var i = e.target; if (!i.classList.contains("pl-h-in")) return;
            var t = PL.byId(i.getAttribute("data-t")), n = i.getAttribute("data-n"), k = i.getAttribute("data-d"), v = i.value.trim();
            if (!t) return;
            var h2 = v === "" ? null : num(v);
            if (v !== "" && (h2 === null || h2 < 0 || h2 > 24)) { VK.toast("Type hours from 0 to 24, or clear the cell.", "warning"); i.value = ""; return; }
            var focus = { r: i.getAttribute("data-r"), c: i.getAttribute("data-c") };
            PL.remember();
            t.hours = t.hours || {}; t.hours[n] = t.hours[n] || {};
            if (h2 === null) delete t.hours[n][k]; else t.hours[n][k] = h2;
            if (!Object.keys(t.hours[n]).length) delete t.hours[n];
            if (!Object.keys(t.hours).length) t.hours = null;
            PL.logOn(t, "changed " + n + "'s hours on " + nice(k, true));
            PL.changed();
            var again = hv.querySelector(".pl-h-in[data-r='" + focus.r + "'][data-c='" + focus.c + "']"); if (again && hv.contains(document.activeElement) === false && pendingMove === null) again.focus();
        });
        var pendingMove = null;
        hv.addEventListener("keydown", function (e) {
            var i = e.target; if (!i.classList || !i.classList.contains("pl-h-in")) return;
            var r = +i.getAttribute("data-r"), c = +i.getAttribute("data-c"), dr = 0, dc = 0;
            if (e.key === "Enter" || e.key === "ArrowDown") dr = e.shiftKey && e.key === "Enter" ? -1 : 1;
            else if (e.key === "ArrowUp") dr = -1;
            else if (e.key === "Tab") dc = e.shiftKey ? -1 : 1;
            else if (e.key === "Escape") { i.blur(); return; }
            else return;
            e.preventDefault();
            pendingMove = { r: r, c: c, dr: dr, dc: dc };
            i.blur();   // fires change, which redraws
            setTimeout(function () {
                var p = pendingMove; pendingMove = null; if (!p) return;
                var all = [].slice.call(hv.querySelectorAll(".pl-h-in")), rowsN = [];
                all.forEach(function (x) { var rr = +x.getAttribute("data-r"); if (rowsN.indexOf(rr) < 0) rowsN.push(rr); });
                var ri = rowsN.indexOf(p.r) + p.dr, cc = p.c + p.dc;
                if (cc > 13) { cc = 0; ri++; } if (cc < 0) { cc = 13; ri--; }
                ri = Math.max(0, Math.min(rowsN.length - 1, ri));
                var to = hv.querySelector(".pl-h-in[data-r='" + rowsN[ri] + "'][data-c='" + cc + "']"); if (to) to.focus();
            }, 0);
        });
    }

    // =====================================================================================
    // bar styles: colour bars by what they are, and choose the text beside them
    // =====================================================================================
    var COLORS = ["#7B4FD6", "#2F80ED", "#14A37F", "#E0A100", "#E8590C", "#D6336C", "#5C677D", "#0B7285"];
    var bs = { f: "type", c: COLORS[1] };
    function styles() { plan.barStyles = plan.barStyles || { rules: [], text: "owner" }; return plan.barStyles; }
    var FIELDS = { type: "Type is", priority: "Priority is", status: "Status is", owner: "Owner is", sprint: "Sprint is", release: "Release is", component: "Component is", label: "Has the label", critical: "Critical", late: "Late", manual: "Manual" };
    function valuesOf(f) {
        var seen = {}, out = [];
        function add(v, text) { if (v == null || v === "" || seen[v]) return; seen[v] = 1; out.push({ value: String(v), text: text || String(v) }); }
        if (f === "status") plan.columns.forEach(function (c) { add(c.key, c.name); });
        else if (f === "owner") PL.peopleNames().forEach(function (n) { add(n); });
        else if (f === "sprint") plan.sprints.forEach(function (s) { add(s.id, s.name); });
        else if (f === "priority") ["highest", "high", "medium", "low"].forEach(function (p) { if (plan.tasks.some(function (t) { return t.priority === p; }) || p !== "highest") add(p, p.charAt(0).toUpperCase() + p.slice(1)); });
        else if (f === "label") plan.tasks.forEach(function (t) { String(t.labels || "").split(/[,\s]+/).forEach(function (l) { add(l); }); });
        else plan.tasks.forEach(function (t) { add(t[f], f === "type" && t[f] ? t[f].charAt(0).toUpperCase() + t[f].slice(1) : null); });
        if (f === "type") ["task", "story", "bug", "epic"].forEach(function (v) { add(v, v.charAt(0).toUpperCase() + v.slice(1)); });
        return out;
    }
    function fillValues() {
        var f = PL.ddv("#bsField") || "type", list = valuesOf(f), flag = f === "critical" || f === "late" || f === "manual";
        setModernDropdownWithLabelData("#bsValue", flag ? [{ value: "", text: "(no value needed)" }] : list.length ? list : [{ value: "", text: "Nothing to pick yet" }], flag ? "" : list.length ? list[0].value : "");
    }
    function drawBs() {
        var s = styles();
        $("bsColors").innerHTML = COLORS.map(function (c) { return "<button type='button' class='pl-sw" + (c === bs.c ? " on" : "") + "' data-bsc='" + c + "' style='background:" + c + "' aria-label='Colour " + c + "' aria-pressed='" + (c === bs.c) + "'></button>"; }).join("");
        $("bsList").innerHTML = s.rules.length ? s.rules.map(function (r, i) {
            var vt = (valuesOf(r.f).filter(function (x) { return x.value === r.v; })[0] || { text: r.v }).text;
            return "<li><i class='pl-sw sm' style='background:" + esc(r.c) + "'></i><b>" + esc(FIELDS[r.f] || r.f) + (r.v ? " " + esc(vt) : "") + "</b><small>" + (i === 0 ? "checked first" : "then") + "</small>" +
                (i > 0 ? "<button type='button' class='pl-icon-btn' data-bs-up='" + i + "' aria-label='Check this one first'><i class='fa fa-arrow-up'></i></button>" : "") +
                "<button type='button' class='pl-icon-btn' data-bs-del='" + i + "' aria-label='Remove this rule'><i class='fa fa-times'></i></button></li>";
        }).join("") : "<li class='vk-muted'>No rules yet. Bars use the colour from Format › Bar colour.</li>";
    }
    VK.on("barStyles", function () {
        var s = styles();
        PL.dd("#bsField", bs.f); fillValues(); PL.dd("#bsText", s.text || "owner");
        drawBs(); $("barDialog").showModal();
    });
    onDd("bsField", function () { bs.f = PL.ddv("#bsField") || "type"; fillValues(); });
    onDd("bsText", function () { var s = styles(), v = PL.ddv("#bsText") || "owner"; if (s.text !== v) { PL.remember(); s.text = v; PL.changed(); } });
    $("bsColors").addEventListener("click", function (e) { var b = e.target.closest("[data-bsc]"); if (b) { bs.c = b.getAttribute("data-bsc"); drawBs(); } });
    VK.on("barAdd", function () {
        var f = PL.ddv("#bsField") || "type", v = PL.ddv("#bsValue") || "", flag = f === "critical" || f === "late" || f === "manual";
        if (!flag && !v) { VK.toast("Pick a value first.", "warning"); return; }
        var s = styles();
        PL.remember();
        s.rules = s.rules.filter(function (r) { return !(r.f === f && r.v === (flag ? "" : v)); });
        s.rules.push({ f: f, v: flag ? "" : v, c: bs.c });
        PL.changed(); drawBs();
    });
    $("bsList").addEventListener("click", function (e) {
        var d = e.target.closest("[data-bs-del]"), u = e.target.closest("[data-bs-up]"), s = styles();
        if (d) { PL.remember(); s.rules.splice(+d.getAttribute("data-bs-del"), 1); PL.changed(); drawBs(); }
        if (u) { PL.remember(); var i = +u.getAttribute("data-bs-up"), r = s.rules.splice(i, 1)[0]; s.rules.splice(i - 1, 0, r); PL.changed(); drawBs(); }
    });
    VK.on("barClose", function () { VK.closeDialog($("barDialog")); });
    function ruleFor(t) {
        var s = plan.barStyles; if (!s || !s.rules || !s.rules.length) return null;
        for (var i = 0; i < s.rules.length; i++) {
            var r = s.rules[i], hit;
            if (r.f === "critical") hit = !!t._crit; else if (r.f === "late") hit = PL.isLate(t); else if (r.f === "manual") hit = t.sched === "manual";
            else if (r.f === "label") hit = String(t.labels || "").split(/[,\s]+/).indexOf(r.v) >= 0;
            else if (r.f === "owner") hit = PL.team(t).some(function (m) { return m.name === r.v; });
            else hit = String(t[r.f] == null ? "" : t[r.f]) === r.v;
            if (hit) return r;
        }
        return null;
    }
    PL.barExtra.push(function (t, x, W, bar, f) {
        var out = bar, r = t._sum || t.milestone ? null : ruleFor(t);
        if (r) out = out.replace("class='pl-gb", "class='pl-gb pl-styled").replace("data-bar='" + esc(t.id) + "' style='", "data-bar='" + esc(t.id) + "' style='--pl-bar:" + r.c + ";");
        var s = plan.barStyles, mode = s && s.text ? s.text : "owner";
        if (!f || !f.labels || t.milestone || t._sum) return out;
        var at = null;
        out = out.replace(/<em class='pl-glabel' style='left:([\d.]+)px'>[^<]*<\/em>/, function (m0, l) { at = +l; return ""; });
        if (at === null) at = x(t._f) + W + 8;
        var txt = mode === "none" ? "" : mode === "name" ? t.title : mode === "pct" ? (PL.isDone(t) ? 100 : t.progress || 0) + "%" : mode === "dates" ? nice(t.start) + " → " + nice(t.due) : mode === "dur" ? (t.dur || 1) + (t.elapsed ? " ed" : " d") : teamText(t);
        if (txt) out += "<em class='pl-glabel' style='left:" + at + "px'>" + esc(txt) + "</em>";
        return out;
    });

    // =====================================================================================
    // a project shown inside this one: change its tasks from here
    // =====================================================================================
    var se = null;   // { t, doc, data, dirty: { taskId: { field: value } } }
    VK.on("subEdit", function () {
        var t = PL.selTasks().filter(function (x) { return x.sub; })[0];
        if (!t) { VK.toast("Pick a row that shows another project first (Project tab › Insert project).", "warning"); return; }
        openSub(t);
    });
    PL.openSub = openSub;
    function openSub(t) {
        $("seTitle").textContent = t.sub.title || t.title;
        $("seOpen").href = t.sub.url;
        $("seBody").innerHTML = "<p class='vk-muted'>Loading…</p>";
        $("subEditDialog").showModal();
        getJson("/planner/suite/plan/" + t.sub.doc + "/tasks").then(function (r) {
            se = { t: t, doc: t.sub.doc, data: r, dirty: {} };
            drawSub();
        }).catch(function () { $("seBody").innerHTML = "<p class='vk-empty'>Couldn't open that project. It may have been deleted or you can't see it.</p>"; });
    }
    function drawSub() {
        var r = se.data, dl = "<datalist id='seWho'>" + (r.people || []).map(function (n) { return "<option value='" + esc(n) + "'></option>"; }).join("") + "</datalist>";
        $("seBody").innerHTML = dl + "<table class='pl-sheet pl-se-t'><thead><tr><th>Key</th><th>Task</th><th>Start</th><th>Finish</th><th>% done</th><th>Owner</th></tr></thead><tbody>" +
            r.tasks.map(function (x, i) {
                var d = se.dirty[x.id] || {}, ro = x.summary;
                function val(k, v) { return d[k] != null ? d[k] : v; }
                function inp(k, v, w, extra) { return ro && k !== "title" ? "<span class='vk-muted'>" + esc(v) + "</span>" : "<input class='pl-se-in" + (d[k] != null ? " dirty" : "") + "' data-i='" + i + "' data-k='" + k + "' value='" + esc(v) + "' style='width:" + w + "px' aria-label='" + esc(x.key + " " + k) + "'" + (extra || "") + ">"; }
                return "<tr class='" + (ro ? "sum" : "") + "'><td><span class='pl-key'>" + esc(x.key) + "</span></td>" +
                    "<td style='padding-left:" + (6 + (x.level || 0) * 14) + "px'>" + inp("title", val("title", x.title), 240) + "</td>" +
                    "<td>" + inp("start", val("start", PL.dmy(x.start)), 96) + "</td><td>" + inp("due", val("due", PL.dmy(x.due)), 96) + "</td>" +
                    "<td>" + inp("progress", val("progress", String(x.progress || 0)), 52) + "</td><td>" + inp("owner", val("owner", x.owner || ""), 120, " list='seWho'") + "</td></tr>";
            }).join("") + "</tbody></table>";
    }
    $("seBody").addEventListener("change", function (e) {
        var i = e.target; if (!i.classList.contains("pl-se-in") || !se) return;
        var x = se.data.tasks[+i.getAttribute("data-i")], k = i.getAttribute("data-k"), v = i.value.trim();
        var orig = k === "start" || k === "due" ? PL.dmy(x[k]) : k === "progress" ? String(x.progress || 0) : x[k] || "";
        var d = se.dirty[x.id] = se.dirty[x.id] || {};
        if (v === orig) delete d[k]; else d[k] = v;
        if (!Object.keys(d).length) delete se.dirty[x.id];
        i.classList.toggle("dirty", d[k] != null);
    });
    $("seBody").addEventListener("keydown", function (e) {
        var i = e.target; if (!i.classList || !i.classList.contains("pl-se-in") || e.key !== "Enter") return;
        e.preventDefault();
        var all = [].slice.call($("seBody").querySelectorAll(".pl-se-in[data-k='" + i.getAttribute("data-k") + "']")), n = all[all.indexOf(i) + 1];
        i.blur(); if (n) n.focus();
    });
    VK.on("subEditSave", function () {
        if (!se) return;
        if (document.activeElement && document.activeElement.classList.contains("pl-se-in")) document.activeElement.blur();
        var ids = Object.keys(se.dirty);
        if (!ids.length) { VK.closeDialog($("subEditDialog")); return; }
        var jobs = [], bad = null;
        ids.forEach(function (id) {
            var d = se.dirty[id], body = {};
            if (d.title != null) { if (!d.title) bad = "A task needs a name."; body.title = d.title; }
            ["start", "due"].forEach(function (k) { if (d[k] != null) { var iso = readDate(d[k]); if (!iso) bad = "Type dates as dd-mm-yyyy."; body[k] = iso; } });
            if (d.progress != null) { var p = num(d.progress); if (p === null || p < 0 || p > 100) bad = "% done is a number from 0 to 100."; body.progress = Math.round(p); }
            if (d.owner != null) body.owner = d.owner;
            if (body.start && body.due && dn(body.due) < dn(body.start)) bad = "A finish is before its start.";
            jobs.push({ id: id, body: body });
        });
        if (bad) { VK.toast(bad, "warning"); return; }
        var doc = se.doc, t = se.t;
        // one after another, so the other plan is saved in order
        var chain = Promise.resolve(), done = 0, fail = null;
        jobs.forEach(function (j) {
            chain = chain.then(function () { return postJson("/planner/suite/plan/" + doc + "/tasks/" + encodeURIComponent(j.id), j.body).then(function () { done++; }); }).catch(function (er) { if (!fail) fail = er; });
        });
        chain.then(function () { return getJson("/planner/suite/plan/" + doc + "/tasks"); }).then(function (r) {
            if (PL.applySub) { PL.remember(); PL.applySub(t, r); PL.logOn(t, "changed " + plural(done, "task") + " in " + r.title); PL.changed(); }
            se.data = r; se.dirty = {};
            if (fail) { drawSub(); VK.toast(plural(done, "change") + " saved, but some weren't: " + fail.message, "warning"); return; }
            VK.closeDialog($("subEditDialog"));
            VK.toast(plural(done, "task") + " changed in “" + r.title + "”.", "success");
        }).catch(function () { VK.toast("Couldn't save to that project.", "error"); });
    });
})();
