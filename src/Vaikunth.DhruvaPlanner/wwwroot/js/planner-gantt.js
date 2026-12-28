/* Dhruva Planner · the Gantt chart: a task table (tree, outline numbers, columns you pick) on the left and the timeline
   on the right with bars, milestones, phases, baseline, slack, link lines, the critical path, today and non-working days.
   Drag a bar to move it, its right edge to change its length, or the dot at its end onto another bar to link them.
   ES5 only. */
(function () {
    "use strict";
    var PL = window.PL, plan = PL.plan, $ = PL.$, esc = PL.esc, dn = PL.dn, ds = PL.ds, nice = PL.nice;
    var host = $("gantt"), ROW = 32, HEAD = 48;
    var COLS = [
        { k: "key", label: "Key", w: 70 },
        { k: "dur", label: "Duration", w: 70 },
        { k: "start", label: "Start", w: 84 },
        { k: "due", label: "Finish", w: 84 },
        { k: "pred", label: "Predecessors", w: 104 },
        { k: "owner", label: "Resource", w: 118 },
        { k: "pct", label: "% done", w: 62 },
        { k: "points", label: "Points", w: 58 },
        { k: "cost", label: "Cost", w: 80 }
    ];
    var NAME_W = 280, IND_W = 48;
    PL.ganttCols = COLS;            // other files add columns: { k, label, w, fn: function (t) { return html; } }
    PL.barExtra = [];               // other files add bits to a bar: function (t, x, W, html) { return html; }
    PL.rowClass = [];               // function (t) { return "class names"; }
    var win = null;   // the rows drawn now, when the plan is too long to draw them all
    var geo = null;   // the last drawing's numbers: lo, W, rows, gridW

    function scaleW() { return { day: 30, week: 13, month: 4 }[PL.prefs.scale] || 13; }
    function range(rows) {
        if (PL.printRange) return { lo: PL.printRange.lo, hi: PL.printRange.hi };
        var lo = null, hi = null;
        function take(n) { if (n === null || isNaN(n)) return; lo = lo === null ? n : Math.min(lo, n); hi = hi === null ? n : Math.max(hi, n); }
        rows.forEach(function (t) { take(t._s); take(t._f); if (t.bStart) { take(dn(t.bStart)); take(dn(t.bDue)); } });
        take(dn(plan.start)); take(PL.statusN());
        if (lo === null) { lo = PL.todayN(); hi = lo + 30; }
        var pad = PL.prefs.scale === "month" ? 20 : PL.prefs.scale === "week" ? 7 : 3;
        lo -= pad; hi += pad * 3 + 10;
        lo -= (new Date(lo * PL.DAY).getUTCDay() + 6) % 7;   // start on a Monday
        return { lo: lo, hi: hi };
    }
    function costOf(t) {
        if (t._sum) { var c = 0; PL.descendants(t).forEach(function (d) { if (!PL.isSummary(d)) c += PL.costOf(d); }); return c; }
        var p = PL.person(t.owner);
        if (!p) return 0;
        if (p.kind === "cost" || p.kind === "material") return +p.rate || 0;
        return (t._w || 0) * (+p.rate || 0);
    }
    PL.costOf = costOf;
    PL.cost = function () { var c = 0; plan.tasks.forEach(function (t) { if (!t._sum) c += PL.costOf(t); }); return c; };
    PL.predText = predText;
    function predText(t) {
        return t.deps.map(function (d) {
            var p = PL.byId(d.id); if (!p) return "";
            var n = p.key.split("-")[1] || p.key;
            return n + (d.type && d.type !== "FS" ? d.type : "") + (d.lag ? (d.lag > 0 ? "+" : "") + d.lag + (d.lagUnit === "%" ? "%" : d.lagUnit === "ed" ? "ed" : "d") : "");
        }).filter(Boolean).join(", ");
    }
    function cell(c, t) {
        var v = "";
        if (c.fn) v = c.fn(t) || "";
        else if (c.k === "key") v = "<span class='pl-key'>" + esc(t.key) + "</span>";
        else if (c.k === "dur") v = t.milestone ? "0 d" : (t.dur || 1) + (t.elapsed ? " ed" : " d") + (t.est ? "?" : "");
        else if (c.k === "start") v = nice(t.start);
        else if (c.k === "due") v = "<span class='" + (PL.isLate(t) ? "pl-late" : "") + "'>" + nice(t.due) + "</span>";
        else if (c.k === "pred") v = esc(predText(t));
        else if (c.k === "owner") v = t.owner ? PL.avatar(t.owner, "sm") + "<span>" + esc(PL.teamText && t.assign && t.assign.length ? PL.teamText(t) : t.owner) + "</span>" : "";
        else if (c.k === "pct") v = (PL.isDone(t) ? 100 : t.progress || 0) + "%";
        else if (c.k === "points") v = t._sum ? (t._pts ? t._pts : "") : (t.points || "");
        else if (c.k === "cost") { var cc = PL.costOf(t); v = cc ? PL.rupees(cc) : ""; }
        return "<div class='pl-gc c-" + c.k + "' style='width:" + c.w + "px' title='" + esc(String(v).replace(/<[^>]+>/g, "")) + "'>" + v + "</div>";
    }

    function draw() {
        if (PL.view !== "gantt") return;
        var cw = PL.prefs.colW || {};
        NAME_W = cw.name || 280;
        var f = PL.prefs.fmt, cols = COLS.filter(function (c) { return PL.prefs.cols[c.k]; }).map(function (c) { return cw[c.k] ? { k: c.k, label: c.label, w: cw[c.k], fn: c.fn } : c; });
        var rows = PL.visible({ tree: true });
        var gridW = IND_W + NAME_W + cols.reduce(function (s, c) { return s + c.w; }, 0);
        var W = scaleW(), r = range(rows);
        // fill the page: the time scale reaches the right edge, like a sheet
        var room = host.clientWidth - gridW;
        if (!PL.printRange && room > 0) r.hi = Math.max(r.hi, r.lo + Math.ceil(room / W) + 1);
        var days = r.hi - r.lo + 1, chartW = days * W;
        var proj = f.projSum && plan.tasks.length ? { _proj: true, id: "__proj", title: $("docTitle").value || "Project", _s: dn(plan.start), _f: dn(plan.end), level: -1, _sum: true, progress: 0 } : null;
        if (proj) {
            var ws = 0, wd = 0;
            plan.tasks.forEach(function (t) { if (!t._sum) { var w = t.milestone ? 0 : t.dur || 1; ws += w; wd += w * (PL.isDone(t) ? 100 : t.progress || 0) / 100; } });
            proj.progress = ws ? Math.round(wd / ws * 100) : 0;
            rows = [proj].concat(rows);
        }
        geo = { lo: r.lo, W: W, rows: rows, gridW: gridW, chartW: chartW };
        var x = function (n) { return (n - r.lo) * W; };

        // ---- the time scale ----
        var top = "", bot = "", shade = "", d, dt;
        var n0 = r.lo;
        while (n0 <= r.hi) {
            dt = new Date(n0 * PL.DAY);
            var end = PL.prefs.scale === "month" ? Math.round(Date.UTC(dt.getUTCFullYear() + 1, 0, 1) / PL.DAY) - 1 : Math.round(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1) / PL.DAY) - 1;
            end = Math.min(end, r.hi);
            top += "<span style='left:" + x(n0) + "px;width:" + (end - n0 + 1) * W + "px'>" + (PL.prefs.scale === "month" ? dt.getUTCFullYear() : PL.MON[dt.getUTCMonth()] + " " + dt.getUTCFullYear()) + "</span>";
            n0 = end + 1;
        }
        var t0 = PL.todayN();
        for (d = r.lo; d <= r.hi; d++) {
            dt = new Date(d * PL.DAY);
            var wd2 = dt.getUTCDay(), off = !PL.isWork(d);
            if (PL.prefs.scale === "day") bot += "<span class='" + (off ? "off" : "") + (d === t0 ? " today" : "") + "' style='left:" + x(d) + "px;width:" + W + "px' title='" + esc(nice(ds(d), true) + (off ? " · " + PL.whyOff(d) : "")) + "'>" + PL.WD[wd2].charAt(0) + "<b>" + dt.getUTCDate() + "</b></span>";
            else if (PL.prefs.scale === "week" && wd2 === 1) bot += "<span style='left:" + x(d) + "px;width:" + 7 * W + "px'>" + dt.getUTCDate() + " " + PL.MON[dt.getUTCMonth()] + "</span>";
            else if (PL.prefs.scale === "month" && dt.getUTCDate() === 1) {
                var dim = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
                bot += "<span style='left:" + x(d) + "px;width:" + dim * W + "px'>" + PL.MON[dt.getUTCMonth()] + "</span>";
            }
            if (off && f.nonwork && PL.prefs.scale !== "month") shade += "<i class='pl-g-off" + (PL.whyOff(d).indexOf("off") < 0 ? " hol" : "") + "' style='left:" + x(d) + "px;width:" + W + "px'></i>";
        }

        // ---- rows ----
        var html = [], links = [], pos = {};
        rows.forEach(function (t, i) { pos[t.id] = i; });
        // big plans: only the rows on screen (and some above and below) are drawn; scrolling draws the next ones
        var full = rows.length <= 150 || PL.printRange || document.body.classList.contains("pl-printing");
        var topRow = Math.floor(host.scrollTop / ROW), onScreen = Math.ceil(host.clientHeight / ROW);
        topRow = Math.max(0, Math.min(topRow, rows.length - onScreen));
        var from = full ? 0 : Math.max(0, topRow - 25), to = full ? rows.length : Math.min(rows.length, topRow + onScreen + 25);
        win = full ? null : { from: from, to: to, n: rows.length };
        rows.forEach(function (t, i) {
            if (i < from || i >= to) {   // off screen: only its link lines, when they cross the part being drawn
                if (f.links && !t._proj) t.deps.forEach(function (dp) {
                    var q = PL.byId(dp.id); if (!q || pos[q.id] == null || q._s == null || t._s == null) return;
                    if (Math.max(i, pos[q.id]) >= from && Math.min(i, pos[q.id]) < to) links.push({ from: q, to: t, type: dp.type || "FS", crit: f.critical && q._crit && t._crit });
                });
                return;
            }
            var sel = PL.sel.indexOf(t.id) >= 0, isSum = t._sum, crit = f.critical && t._crit;
            var ind = (t._proj ? "" : "<b class='pl-rn'>" + (proj ? i : i + 1) + "</b>") + (t._proj ? "" : crit ? "<i class='fa fa-exclamation-triangle c-crit' title='On the critical path'></i>" : PL.isLate(t) ? "<i class='fa fa-clock-o c-late' title='Late'></i>" : PL.isDone(t) ? "<i class='fa fa-check c-done' title='Done'></i>" : t.sched === "manual" ? "<i class='fa fa-thumb-tack' title='Manual: stays where you put it'></i>" : "") +
                (t.comments && t.comments.length ? "<i class='fa fa-comment-o' title='" + t.comments.length + " comment(s)'></i>" : "");
            var name = "<div class='pl-gc c-name' style='width:" + NAME_W + "px;padding-left:" + (8 + Math.max(0, t.level) * 18) + "px'>" +
                (isSum && !t._proj ? "<button type='button' class='pl-fold' data-fold='" + esc(t.id) + "' aria-label='" + (t.collapsed ? "Open" : "Fold") + " this phase' aria-expanded='" + (!t.collapsed) + "'><i class='fa fa-caret-" + (t.collapsed ? "right" : "down") + "'></i></button>" : "<span class='pl-fold-sp'></span>") +
                (f.wbs && !t._proj ? "<small class='pl-wbs'>" + esc(t._wbs) + "</small>" : "") +
                (t._proj ? "" : t.milestone ? "<i class='fa fa-diamond pl-ti ti-mile' aria-hidden='true'></i>" : isSum ? "" : PL.typeIcon(t)) +
                "<span class='pl-gname" + (isSum ? " sum" : "") + "'>" + esc(t.title) + "</span></div>";
            var cells = t._proj ? cols.map(function (c) { return "<div class='pl-gc' style='width:" + c.w + "px'>" + (c.k === "start" ? nice(plan.start) : c.k === "due" ? nice(plan.end) : c.k === "dur" ? PL.workBetween(t._s, t._f) + " d" : c.k === "pct" ? t.progress + "%" : c.k === "cost" ? PL.rupees(PL.cost()) : "") + "</div>"; }).join("")
                : cols.map(function (c) { return cell(c, t); }).join("");
            // the bar
            var bar = "";
            if (t._s != null && !isNaN(t._s)) {
                var left = x(t._s), wpx = Math.max(W * 0.6, (t._f - t._s + 1) * W), p = PL.isDone(t) ? 100 : t.progress || 0;
                var bl = PL.baselineOf ? PL.baselineOf(t) : (t.bStart ? { s: t.bStart, f: t.bDue } : null);
                if (f.baseline && bl && bl.s && !t._proj) {
                    var bs = dn(bl.s), be = dn(bl.f);
                    bar += "<i class='pl-gb-base' style='left:" + x(bs) + "px;width:" + Math.max(4, (be - bs + 1) * W) + "px' title='Baseline: " + esc(nice(bl.s) + " → " + nice(bl.f)) + "'></i>";
                }
                if (t.milestone) {
                    bar += "<span class='pl-gm" + (crit ? " crit" : "") + (PL.isDone(t) ? " done" : "") + "' data-bar='" + esc(t.id) + "' style='left:" + (left + W / 2 - 8) + "px' title='" + esc(t.title + " · " + nice(t.start, true)) + "'></span>" +
                        (f.labels ? "<em class='pl-glabel' style='left:" + (left + W / 2 + 12) + "px'>" + esc(nice(t.start)) + "</em>" : "");
                } else if (isSum) {
                    bar += "<span class='pl-gs" + (t._proj ? " proj" : "") + (crit ? " crit" : "") + "' " + (t._proj ? "" : "data-bar='" + esc(t.id) + "'") + " style='left:" + left + "px;width:" + wpx + "px' title='" + esc(t.title + " · " + nice(t.start || ds(t._s)) + " → " + nice(t.due || ds(t._f)) + " · " + p + "%") + "'><i style='width:" + p + "%'></i></span>";
                } else {
                    bar += "<span class='pl-gb" + (crit ? " crit" : "") + (f.late && PL.isLate(t) ? " late" : "") + (PL.isDone(t) ? " done" : "") + (t.sched === "manual" ? " manual" : "") + (sel ? " sel" : "") + "' data-bar='" + esc(t.id) + "' style='left:" + left + "px;width:" + wpx + "px' title='" + esc(t.key + " · " + t.title + "\n" + nice(t.start) + " → " + nice(t.due) + " · " + t.dur + " working day" + (t.dur === 1 ? "" : "s") + " · " + p + "%" + (t._crit ? "\nOn the critical path" : t._slack > 0 ? "\nCan slip " + t._slack + " day(s)" : "")) + "'>" +
                        "<i class='pl-gb-done' style='width:" + p + "%'></i>" + (W * t.dur > 60 && f.labels ? "<em>" + p + "%</em>" : "") +
                        "<b class='pl-grip' data-grip='" + esc(t.id) + "' title='Drag to change the length'></b><b class='pl-gdot' data-dot='" + esc(t.id) + "' title='Drag onto another task to link them'></b></span>";
                    if (f.slack && t._slack > 0) bar += "<i class='pl-gb-slack' style='left:" + (left + wpx) + "px;width:" + Math.max(0, x(PL.addWork(t._f, t._slack)) + W - left - wpx) + "px' title='Free time: " + t._slack + " day(s)'></i>";
                }
                if (f.labels && !t.milestone && !t._proj && t.owner) bar += "<em class='pl-glabel' style='left:" + (left + wpx + 8 + (f.slack && t._slack > 0 ? Math.max(0, x(PL.addWork(t._f, t._slack)) + W - left - wpx) : 0)) + "px'>" + esc(t.owner) + "</em>";
            }
            if (!t._proj && t._s != null) PL.barExtra.forEach(function (fn) { try { bar = fn(t, x, W, bar, f) || bar; } catch (e) { if (window.console) console.error(e); } });
            var rc = t._proj ? "" : PL.rowClass.map(function (fn) { try { return fn(t) || ""; } catch (e) { return ""; } }).join(" ");
            html.push("<div class='pl-g-row " + rc + (sel ? " sel" : "") + (isSum ? " sum" : "") + (t._proj ? " proj" : "") + "' data-id='" + esc(t.id) + "' style='top:" + (i * ROW) + "px'>" +
                "<div class='pl-g-cells' style='width:" + gridW + "px'><div class='pl-gc c-ind' style='width:" + IND_W + "px'>" + ind + "</div>" + name + cells + "</div>" +
                "<div class='pl-g-lane' style='width:" + chartW + "px'>" + bar + "</div></div>");
            // link lines into this task
            if (f.links && !t._proj) t.deps.forEach(function (dp) {
                var p2 = PL.byId(dp.id); if (!p2 || pos[p2.id] == null || p2._s == null || t._s == null) return;
                links.push({ from: p2, to: t, type: dp.type || "FS", crit: f.critical && p2._crit && t._crit });
            });
        });
        // the add-a-task row
        // the next row to type in, then empty numbered rows down to the bottom of the page, like a spreadsheet
        var nRow = rows.length - (proj ? 1 : 0);
        function blankCells(first) {
            return "<div class='pl-g-cells' style='width:" + gridW + "px'><div class='pl-gc c-ind' style='width:" + IND_W + "px'><b class='pl-rn'>" + (nRow + 1 + first) + "</b></div>" +
                "<div class='pl-gc c-name' style='width:" + NAME_W + "px'>" + (first === 0 ? "<input class='pl-g-new' id='ganttNew' placeholder='Type a new task name' aria-label='New task name' maxlength='200' />" : "") + "</div>" +
                cols.map(function (c) { return "<div class='pl-gc c-" + c.k + "' style='width:" + c.w + "px'></div>"; }).join("") + "</div><div class='pl-g-lane' style='width:" + chartW + "px'></div>";
        }
        var blanks = PL.printRange || document.body.classList.contains("pl-printing") ? 0 : Math.max(4, Math.ceil((host.clientHeight - HEAD) / ROW) - rows.length);
        var addRow = "<div class='pl-g-row pl-g-addrow pl-g-blank' data-blank='0' style='top:" + (rows.length * ROW) + "px'>" + blankCells(0) + "</div>";
        for (var bi = 1; bi < blanks; bi++) addRow += "<div class='pl-g-row pl-g-blank' data-blank='" + bi + "' style='top:" + ((rows.length + bi) * ROW) + "px'>" + blankCells(bi) + "</div>";

        // ---- link lines ----
        var svg = "";
        links.forEach(function (L) {
            var a = L.from, b = L.to, ya = pos[a.id] * ROW + ROW / 2, yb = pos[b.id] * ROW + ROW / 2;
            var aStart = x(a._s) + (a.milestone ? W / 2 : 0), aEnd = a.milestone ? x(a._s) + W / 2 + 8 : x(a._f) + W;
            var bStart = x(b._s) + (b.milestone ? W / 2 - 9 : 0), bEnd = b.milestone ? x(b._s) + W / 2 + 8 : x(b._f) + W;
            var sx = (L.type === "SS" || L.type === "SF") ? aStart : aEnd, ex = (L.type === "FF" || L.type === "SF") ? bEnd : bStart;
            var toLeft = L.type === "FF" || L.type === "SF", path;
            var down = yb > ya ? 1 : -1;
            if (!toLeft && ex - sx >= 14) path = "M" + sx + " " + ya + " H" + (ex - 10 > sx + 6 ? sx + 6 : sx + 4) + " V" + yb + " H" + (ex - 2);
            else if (!toLeft) path = "M" + sx + " " + ya + " h8 V" + (yb - down * ROW / 2 + down * 2) + " H" + (ex - 10) + " V" + yb + " H" + (ex - 2);
            else path = "M" + sx + " " + ya + " H" + (Math.max(sx, ex) + 10) + " V" + yb + " H" + (ex + 2);
            svg += "<path d='" + path + "' class='" + (L.crit ? "crit" : "") + "' marker-end='url(#plArrow" + (L.crit ? "C" : "") + ")' " + (toLeft ? "data-left='1'" : "") + "/>";
        });
        var H = (rows.length + Math.max(1, blanks)) * ROW;
        var today = t0 >= r.lo && t0 <= r.hi ? "<i class='pl-g-today' style='left:" + (x(t0) + W / 2) + "px' title='Today'><b>Today</b></i>" : "";
        var status = plan.statusDate && dn(plan.statusDate) !== t0 ? "<i class='pl-g-status' style='left:" + (x(dn(plan.statusDate)) + W) + "px' title='Status date'><b>Status date</b></i>" : "";

        var keep = { l: host.scrollLeft, t: host.scrollTop, first: !host.firstChild };
        var typing = $("ganttNew"), typed = typing ? typing.value : "", inBox = typing && document.activeElement === typing;
        if (typing) typing.value = "";   // a redraw while typing carries the text over to the new row
        host.innerHTML = "<div class='pl-g' style='width:" + (gridW + chartW) + "px;--gw:" + gridW + "px'>" +
            "<div class='pl-g-head' style='height:" + HEAD + "px'>" +
            "<div class='pl-g-hcells' style='width:" + gridW + "px'><div class='pl-gc c-ind' style='width:" + IND_W + "px'><i class='fa fa-info' title='Signs: critical, late, done, manual, comments'></i></div><div class='pl-gc c-name' data-col='name' style='width:" + NAME_W + "px'>Task name<i class='pl-colsz' aria-hidden='true'></i></div>" +
            cols.map(function (c) { return "<div class='pl-gc' data-col='" + c.k + "' style='width:" + c.w + "px'>" + c.label + "<i class='pl-colsz' aria-hidden='true'></i></div>"; }).join("") + "</div>" +
            "<div class='pl-g-scale' style='width:" + chartW + "px'><div class='pl-g-top'>" + top + "</div><div class='pl-g-bot'>" + bot + "</div></div></div>" +
            "<div class='pl-g-body' style='height:" + H + "px'>" +
            "<div class='pl-g-bg' style='left:" + gridW + "px;width:" + chartW + "px'>" + shade + today + status + "</div>" +
            html.join("") + addRow +
            "<svg class='pl-g-links' style='left:" + gridW + "px' width='" + chartW + "' height='" + H + "' aria-hidden='true'><defs>" +
            "<marker id='plArrow' viewBox='0 0 8 8' refX='7' refY='4' markerWidth='7' markerHeight='7' orient='auto-start-reverse'><path d='M0 0 L8 4 L0 8 z' fill='#6F6A86'/></marker>" +
            "<marker id='plArrowC' viewBox='0 0 8 8' refX='7' refY='4' markerWidth='7' markerHeight='7' orient='auto-start-reverse'><path d='M0 0 L8 4 L0 8 z' fill='#C0392B'/></marker></defs>" + svg + "</svg>" +
            (rows.length ? "" : "<p class='pl-g-empty'>No tasks yet. Click row 1 and type a task name, or use Task in the ribbon.</p>") +
            "</div></div>";
        if (keep.first) { scrollToDay(PL.onWork(Math.min(PL.todayN(), dn(plan.start) || PL.todayN())) - 3); host.scrollTop = 0; }
        else { host.scrollLeft = keep.l; host.scrollTop = keep.t; }
        var fresh = $("ganttNew");
        if (fresh && typed) fresh.value = typed;
        if (fresh && inBox) fresh.focus({ preventScroll: true });
    }
    PL.onDraw(draw);
    PL.ganttDrawn = [];   // functions to run after scrolling has drawn new rows
    var scrollAsked = false;
    host.addEventListener("scroll", function () {
        if (!win || scrollAsked) return;
        scrollAsked = true;
        (window.requestAnimationFrame || setTimeout)(function () {
            scrollAsked = false;
            if (!win || PL.view !== "gantt" || drag) return;
            var a = Math.floor(host.scrollTop / ROW), b = a + Math.ceil(host.clientHeight / ROW);
            if ((a >= win.from + 5 || win.from === 0) && (b <= win.to - 5 || win.to === win.n)) return;
            draw();
            PL.ganttDrawn.forEach(function (fn) { fn(); });
        });
    });

    function scrollToDay(n) { if (!geo) return; host.scrollLeft = Math.max(0, (n - geo.lo) * geo.W); }
    PL.ganttScrollTo = function (t, vertOnly) {
        if (!geo) return;
        var i = geo.rows.indexOf(t);
        if (i < 0 && PL.hiddenByFold(t)) { var p = PL.parent(t); while (p) { p.collapsed = false; p = PL.parent(p); } draw(); i = geo.rows.indexOf(t); }
        if (i >= 0) {
            var y = i * ROW, vh = host.clientHeight - HEAD;
            if (y < host.scrollTop) host.scrollTop = y;
            else if (y + ROW > host.scrollTop + vh) host.scrollTop = y + ROW - vh;
        }
        if (!vertOnly && t._s != null) host.scrollLeft = Math.max(0, (t._s - geo.lo) * geo.W - 80);
    };
    VK.on("today", function () { if (PL.view !== "gantt") PL.setView("gantt"); scrollToDay(PL.todayN() - (PL.prefs.scale === "day" ? 5 : 14)); });
    VK.on("fitAll", function () {
        if (PL.view !== "gantt") PL.setView("gantt");
        var span = (dn(plan.end) || PL.todayN()) - (dn(plan.start) || PL.todayN()) + 30;
        var room = Math.max(300, host.clientWidth - (geo ? geo.gridW : 600));
        PL.prefs.scale = span * 13 <= room ? (span * 30 <= room ? "day" : "week") : "month";
        PL.savePrefs(); PL.draw();
        scrollToDay(dn(plan.start) - 7);
    });

    // ---------- clicks: select, fold, open ----------
    // A click redraws the rows (to show the selection), and the browser then drops the double-click because the
    // row under the pointer is a new element. So a second click on the same row soon after counts as a double-click.
    var lastC = { id: null, t: 0, x: 0, y: 0 }, synthAt = 0;
    host.addEventListener("click", function (e) {
        var row = e.target.closest(".pl-g-row[data-id]"), now = Date.now();
        var inCell = e.target.classList.contains("pl-cell-ed");   // the first click opened this box; the second lands in it
        if (!row || (!inCell && e.target.closest("input, [data-fold], .pl-colsz"))) { lastC.id = null; return; }
        var id = row.getAttribute("data-id");
        if (lastC.id === id && now - lastC.t < 450 && Math.abs(e.clientX - lastC.x) < 6 && Math.abs(e.clientY - lastC.y) < 6) {
            lastC.id = null; synthAt = now;
            e.target.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY }));
        } else lastC = { id: inCell || e.ctrlKey || e.metaKey || e.shiftKey ? null : id, t: now, x: e.clientX, y: e.clientY };
    }, true);
    host.addEventListener("dblclick", function (e) { if (e.isTrusted && (now() - synthAt < 600 || e.target.classList.contains("pl-cell-ed"))) e.stopImmediatePropagation(); }, true);
    function now() { return Date.now(); }
    var lastClick = null;
    host.addEventListener("click", function (e) {
        var fold = e.target.closest("[data-fold]");
        if (fold) { var ft = PL.byId(fold.getAttribute("data-fold")); if (ft) { ft.collapsed = !ft.collapsed; PL.draw(); if (!PL.sandbox) VK.changed(PL.content); } return; }
        if (e.target.closest(".pl-g-addrow, .pl-g-blank, .pl-cell-ed")) return;
        var row = e.target.closest(".pl-g-row"); if (!row || dragging) return;
        var id = row.getAttribute("data-id");
        if (id === "__proj") { VK.handlers.projectInfo(); return; }
        if (e.shiftKey && lastClick) {
            var ids = geo.rows.map(function (t) { return t.id; }), a = ids.indexOf(lastClick), b = ids.indexOf(id);
            if (a >= 0 && b >= 0) { PL.select(ids.slice(Math.min(a, b), Math.max(a, b) + 1).filter(function (x) { return x !== "__proj"; })); return; }
        }
        if (e.ctrlKey || e.metaKey) {
            var at = PL.sel.indexOf(id);
            if (at >= 0) { PL.sel.splice(at, 1); PL.draw(); } else PL.select([id], true);
        } else PL.select([id]);
        lastClick = id;
    });
    host.addEventListener("dblclick", function (e) {
        if (e.target.closest(".pl-g-addrow, .pl-g-blank, [data-fold]")) return;
        var row = e.target.closest(".pl-g-row"); if (!row) return;
        var id = row.getAttribute("data-id");
        if (id === "__proj") VK.handlers.projectInfo(); else PL.openTask(id);
    });
    host.addEventListener("keydown", function (e) {
        if (!e.target.matches("#ganttNew") || e.key !== "Enter") return;
        var name = e.target.value.trim(); if (!name) return;
        e.preventDefault();
        e.target.value = "";   // taken: leaving the box must not add it twice
        var t = PL.addTaskAtEnd(name);
        var box = $("ganttNew"); if (box) box.focus();
        VK.toast(t.key + " added. Double-click it to set dates, owner and links.");
    });
    PL.addTaskAtEnd = function (name) {
        PL.remember();
        // the add row sits at the bottom, so the task goes at the end, in the same phase as the last task
        var last = plan.tasks[plan.tasks.length - 1];
        var t = { id: PL.uid(), key: plan.key + "-" + plan.nextNum++, title: name.slice(0, 200), type: "task", status: plan.columns[0].key, priority: "medium", owner: "", deps: [], comments: [], log: [], level: last ? (PL.isSummary(last) ? last.level + 1 : last.level) : 0, dur: 1, progress: 0, sched: "auto", notes: "", labels: "", start: PL.newStart() };
        plan.tasks.push(t);
        PL.logOn(t, "created it");
        PL.sel = [t.id];
        PL.changed();
        return t;
    };
    var resizeT = null;
    window.addEventListener("resize", function () { clearTimeout(resizeT); resizeT = setTimeout(function () { if (PL.view === "gantt") draw(); }, 150); });

    // ---------- drag: move a bar, change its length, or link two tasks ----------
    var drag = null, dragging = false;
    host.addEventListener("pointerdown", function (e) {
        if (e.button !== 0 || !geo) return;
        var dot = e.target.closest("[data-dot]"), grip = e.target.closest("[data-grip]"), bar = e.target.closest("[data-bar]");
        if (!dot && !bar) return;
        var t = PL.byId((dot || grip || bar).getAttribute(dot ? "data-dot" : grip ? "data-grip" : "data-bar")); if (!t) return;
        drag = { t: t, x: e.clientX, y: e.clientY, mode: dot ? "link" : grip ? "len" : "move", el: bar, left: bar ? bar.offsetLeft : 0, width: bar ? bar.offsetWidth : 0, moved: 0 };
        if (drag.mode === "link") {
            var r = host.getBoundingClientRect();
            drag.line = document.createElementNS("http://www.w3.org/2000/svg", "line");
            var svg = host.querySelector(".pl-g-links");
            drag.svg = svg; drag.origin = { x: (bar ? bar.offsetLeft + bar.offsetWidth : 0), y: geo.rows.indexOf(t) * ROW + ROW / 2 };
            drag.line.setAttribute("x1", drag.origin.x); drag.line.setAttribute("y1", drag.origin.y);
            drag.line.setAttribute("x2", drag.origin.x); drag.line.setAttribute("y2", drag.origin.y);
            drag.line.setAttribute("class", "pl-g-linking");
            svg.appendChild(drag.line);
        }
        try { host.setPointerCapture(e.pointerId); } catch (x) { }
        e.preventDefault();
    });
    host.addEventListener("pointermove", function (e) {
        if (!drag) return;
        var dx = e.clientX - drag.x, dd = Math.round(dx / geo.W);
        if (Math.abs(dx) > 3 || Math.abs(e.clientY - drag.y) > 3) dragging = true;
        if (drag.mode === "link") {
            var svgR = drag.svg.getBoundingClientRect();
            drag.line.setAttribute("x2", e.clientX - svgR.left); drag.line.setAttribute("y2", e.clientY - svgR.top);
            return;
        }
        drag.moved = dd;
        if (!drag.el) return;
        if (drag.mode === "len") drag.el.style.width = Math.max(geo.W, drag.width + dd * geo.W) + "px";
        else drag.el.style.left = (drag.left + dd * geo.W) + "px";
        drag.el.classList.add("dragging");
    });
    host.addEventListener("pointerup", function (e) {
        if (!drag) return;
        var d = drag; drag = null;
        setTimeout(function () { dragging = false; }, 0);
        if (d.mode === "link") {
            if (d.line && d.line.parentNode) d.line.parentNode.removeChild(d.line);
            var under = document.elementFromPoint(e.clientX, e.clientY), row = under && under.closest(".pl-g-row");
            var target = row && PL.byId(row.getAttribute("data-id"));
            if (!target || target === d.t) return;
            if (target.deps.some(function (x) { return x.id === d.t.id; })) { VK.toast("Those two are already linked."); return; }
            if (PL.wouldLoop(target, d.t)) { VK.toast("That link would make a circle, so it wasn't added.", "warning"); return; }
            PL.remember();
            target.deps.push({ id: d.t.id, type: "FS", lag: 0 });
            PL.logOn(target, "linked it to wait for " + d.t.key);
            PL.changed();
            VK.toast("Linked: " + target.key + " starts after " + d.t.key + " finishes.");
            return;
        }
        if (!d.moved) return;
        var t = d.t;
        PL.remember();
        if (d.mode === "len" && !t._sum && !t.milestone) {
            var newF = Math.max(t._s, t._f + d.moved);
            t.dur = Math.max(1, PL.workBetween(t._s, newF));
            if (t.sched === "manual") t.due = ds(PL.addWork(t._s, t.dur - 1));
            PL.logOn(t, "changed the length to " + t.dur + " days");
            PL.changed();
            VK.toast(t.key + " is now " + t.dur + " working day" + (t.dur === 1 ? "" : "s") + ", finishing " + nice(t.due) + ".");
            return;
        }
        var list = t._sum ? PL.descendants(t).filter(function (x) { return !PL.isSummary(x); }) : [t];
        list.forEach(function (x) {
            var want = PL.onWork((x._s || PL.todayN()) + d.moved);
            x.start = ds(want);
            if (x.sched === "manual") x.due = ds(x.milestone ? want : PL.addWork(want, x.dur - 1));
        });
        var asked = ds(PL.onWork((t._s || PL.todayN()) + d.moved));
        PL.logOn(t, "moved it to start " + nice(asked));
        PL.changed();
        if (!t._sum && t.start !== asked && t.sched === "auto") VK.toast(t.key + " can't start before " + nice(t.start) + " because of what it waits for. Use Manual in the Task tab to place it anyway.", "warning", { duration: 8000 });
        else VK.toast(t.key + " now starts " + nice(t.start) + " and finishes " + nice(t.due) + ".");
    });
})();
