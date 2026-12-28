/* Dhruva Planner · the other views and the Project / Resource tabs: calendar, network diagram, resource sheet,
   team planner (hours per day) with leveling, the dashboard (forecast, burndown, speed, cost, risks), working time,
   baseline, move project, what-if and print. ES5 only. */
(function () {
    "use strict";
    var PL = window.PL, plan = PL.plan, $ = PL.$, esc = PL.esc, dn = PL.dn, ds = PL.ds, nice = PL.nice;
    function leaves() { return plan.tasks.filter(function (t) { return !t._sum; }); }

    // ================= calendar =================
    var calMonth = null;
    function drawCal() {
        if (PL.view !== "calendar") return;
        var host = $("calView");
        if (calMonth === null) { var t0 = new Date(PL.statusN() * PL.DAY); calMonth = Date.UTC(t0.getUTCFullYear(), t0.getUTCMonth(), 1) / PL.DAY; }
        var m = new Date(calMonth * PL.DAY), y = m.getUTCFullYear(), mo = m.getUTCMonth();
        var first = calMonth, lead = (m.getUTCDay() + 6) % 7, gridStart = first - lead;
        var dim = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate(), weeks = Math.ceil((lead + dim) / 7);
        var list = PL.visible({ leaves: true }).filter(function (t) { return t._s != null; });
        var rows = "";
        for (var w = 0; w < weeks; w++) {
            var ws = gridStart + w * 7, we = ws + 6, cells = "", lanes = [], bars = "";
            for (var d = ws; d <= we; d++) {
                var dt = new Date(d * PL.DAY), inM = dt.getUTCMonth() === mo, off = !PL.isWork(d);
                cells += "<div class='pl-cal-day" + (inM ? "" : " out") + (off ? " off" : "") + (d === PL.todayN() ? " today" : "") + "'><span>" + dt.getUTCDate() + "</span>" + (off && PL.whyOff(d).indexOf(" off") < 0 && PL.whyOff(d) !== "Off" ? "<small>" + esc(PL.whyOff(d)) + "</small>" : "") + "</div>";
            }
            list.filter(function (t) { return t._s <= we && t._f >= ws; }).sort(function (a, b) { return a._s - b._s || b._f - a._f; }).forEach(function (t) {
                var a = Math.max(ws, t._s), b = Math.min(we, t._f), lane = 0;
                while (lanes[lane] && lanes[lane] >= a) lane++;
                lanes[lane] = b;
                if (lane > 3) return;
                bars += "<button type='button' class='pl-cal-bar" + (t._crit ? " crit" : "") + (PL.isDone(t) ? " done" : "") + (t.milestone ? " mile" : "") + "' data-id='" + esc(t.id) + "' style='left:calc(" + (a - ws) + " * 100% / 7 + 3px);width:calc(" + (b - a + 1) + " * 100% / 7 - 6px);top:" + (26 + lane * 22) + "px' title='" + esc(t.key + " · " + t.title + " · " + nice(t.start) + " → " + nice(t.due)) + "'>" +
                    (t.milestone ? "<i class='fa fa-diamond'></i> " : "") + (t._s < ws ? "‹ " : "") + esc(t.title) + "</button>";
            });
            var more = lanes.length > 4 ? "<span class='pl-cal-more'>+" + (lanes.length - 4) + " more</span>" : "";
            rows += "<div class='pl-cal-week'>" + cells + bars + more + "</div>";
        }
        host.innerHTML = "<div class='pl-cal-top'><button type='button' class='vk-btn' data-cal='-1' aria-label='Previous month'><i class='fa fa-angle-left'></i></button><b>" + PL.MON[mo] + " " + y + "</b>" +
            "<button type='button' class='vk-btn' data-cal='1' aria-label='Next month'><i class='fa fa-angle-right'></i></button><button type='button' class='vk-btn' data-cal='0'>Today</button>" +
            "<span class='vk-fill'></span><span class='vk-muted'>Grey days are not working days. Click a bar to see the task.</span></div>" +
            "<div class='pl-cal-head'>" + ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(function (x) { return "<span>" + x + "</span>"; }).join("") + "</div>" + rows;
    }
    PL.onDraw(drawCal);
    $("calView").addEventListener("click", function (e) {
        var b = e.target.closest("[data-cal]");
        if (b) {
            var k = +b.getAttribute("data-cal"), m = new Date(calMonth * PL.DAY);
            if (k === 0) { calMonth = null; } else calMonth = Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + k, 1) / PL.DAY;
            drawCal(); return;
        }
        var bar = e.target.closest(".pl-cal-bar"); if (bar) PL.showDetails(bar.getAttribute("data-id"));
    });
    $("calView").addEventListener("dblclick", function (e) { var bar = e.target.closest(".pl-cal-bar"); if (bar) PL.openTask(bar.getAttribute("data-id")); });

    // ================= network diagram =================
    function drawNet() {
        if (PL.view !== "network") return;
        var host = $("netView"), list = PL.visible({ leaves: true });
        if (!list.length) { host.innerHTML = "<p class='vk-empty'>No tasks to show.</p>"; return; }
        var ids = {}; list.forEach(function (t) { ids[t.id] = 1; });
        var depth = {}, guard = 0;
        function dep(t) {
            if (depth[t.id] != null) return depth[t.id];
            if (guard++ > 5000) return 0;
            depth[t.id] = 0;
            var m = 0;
            t.deps.forEach(function (d) { var p = PL.byId(d.id); if (p && ids[p.id]) m = Math.max(m, dep(p) + 1); });
            return (depth[t.id] = m);
        }
        list.forEach(dep);
        var cols = {}, BW = 200, BH = 96, GX = 56, GY = 26, maxC = 0, maxR = 0, at = {};
        list.forEach(function (t) { var c = depth[t.id]; cols[c] = cols[c] || []; at[t.id] = { c: c, r: cols[c].length }; cols[c].push(t); maxC = Math.max(maxC, c); maxR = Math.max(maxR, cols[c].length); });
        var W = (maxC + 1) * (BW + GX), H = maxR * (BH + GY) + 20, boxes = "", lines = "";
        list.forEach(function (t) {
            var p = at[t.id], x = p.c * (BW + GX) + 10, y = p.r * (BH + GY) + 10;
            boxes += "<button type='button' class='pl-net-box" + (t._crit ? " crit" : "") + (PL.isDone(t) ? " done" : "") + (t.milestone ? " mile" : "") + (PL.sel.indexOf(t.id) >= 0 ? " sel" : "") + "' data-id='" + esc(t.id) + "' style='left:" + x + "px;top:" + y + "px;width:" + BW + "px;height:" + BH + "px'>" +
                "<b>" + (t.milestone ? "<i class='fa fa-diamond'></i> " : "") + esc(t.title) + "</b>" +
                "<span><i>Start</i> " + nice(t.start) + "</span><span><i>Key</i> " + esc(t.key) + "</span>" +
                "<span><i>Finish</i> " + nice(t.due) + "</span><span><i>Length</i> " + (t.milestone ? 0 : t.dur) + " d</span>" +
                "<span class='full'>" + (t.owner ? esc(t.owner) : "<em>Nobody yet</em>") + (PL.isDone(t) ? " · <i class='fa fa-check'></i> done" : t.progress ? " · " + t.progress + "%" : "") + "</span></button>";
            t.deps.forEach(function (d) {
                var pr = PL.byId(d.id); if (!pr || !ids[pr.id]) return;
                var a = at[pr.id], x1 = a.c * (BW + GX) + 10 + BW, y1 = a.r * (BH + GY) + 10 + BH / 2, x2 = x - 2, y2 = y + BH / 2, mx = x1 + GX / 2;
                lines += "<path d='M" + x1 + " " + y1 + " H" + mx + " V" + y2 + " H" + x2 + "' class='" + (pr._crit && t._crit ? "crit" : "") + "' marker-end='url(#plNetA" + (pr._crit && t._crit ? "C" : "") + ")'/>";
            });
        });
        host.innerHTML = "<p class='pl-net-tip'><i class='fa fa-info-circle'></i> Each box is a task; arrows show what waits for what. <b class='c-crit'>Red</b> boxes are the critical path. Click a box for details.</p>" +
            "<div class='pl-net-canvas' style='width:" + W + "px;height:" + H + "px'><svg width='" + W + "' height='" + H + "' aria-hidden='true'><defs>" +
            "<marker id='plNetA' viewBox='0 0 8 8' refX='7' refY='4' markerWidth='8' markerHeight='8' orient='auto'><path d='M0 0L8 4L0 8z' fill='#8A85A0'/></marker>" +
            "<marker id='plNetAC' viewBox='0 0 8 8' refX='7' refY='4' markerWidth='8' markerHeight='8' orient='auto'><path d='M0 0L8 4L0 8z' fill='#C0392B'/></marker></defs>" + lines + "</svg>" + boxes + "</div>";
    }
    PL.onDraw(drawNet);
    $("netView").addEventListener("click", function (e) { var b = e.target.closest(".pl-net-box"); if (b) PL.showDetails(b.getAttribute("data-id")); });
    $("netView").addEventListener("dblclick", function (e) { var b = e.target.closest(".pl-net-box"); if (b) PL.openTask(b.getAttribute("data-id")); });

    // ================= hours per person per day =================
    /** hours[name][day] for every working day each person's tasks cover. */
    function loads(from, to) {
        var out = {};
        leaves().forEach(function (t) {
            if (t.milestone || t._s == null || PL.isDone(t) || t.inactive) return;
            PL.team(t).forEach(function (m) {
                var p = PL.person(m.name); if (p && p.kind && p.kind !== "work") return;
                var row = (t._tp || {})[m.name] || {};
                Object.keys(row).forEach(function (k) {
                    var d = +k; if (d < from || d > to || !row[k]) return;
                    out[m.name] = out[m.name] || {};
                    out[m.name][d] = (out[m.name][d] || 0) + row[k];
                    (out[m.name]["t" + d] = out[m.name]["t" + d] || []).push(t.key);
                });
            });
        });
        return out;
    }
    /** Hours a person has on a day: none on leave (read from Vaijayanti Days), else the day's hours times their availability. */
    PL.leave = PL.leave || {};
    PL.onLeave = function (name, d) { var l = PL.leave[name]; return !!(l && d != null && l[ds(+d)]); };
    function cap(name, d) { if (PL.onLeave(name, d)) return 0; var p = PL.person(name); return plan.calendar.hours * ((p ? p.maxUnits || 100 : 100) / 100); }
    PL.loads = loads; PL.cap = cap;

    var usageFrom = null;
    function drawUsage() {
        if (PL.view !== "usage") return;
        var host = $("usageView");
        if (usageFrom === null) usageFrom = PL.statusN() - ((new Date(PL.statusN() * PL.DAY).getUTCDay() + 6) % 7);
        var days = []; for (var d = usageFrom; d < usageFrom + 21; d++) days.push(d);
        var L = loads(usageFrom, usageFrom + 20), names = PL.peopleNames().filter(function (n) { var p = PL.person(n); if (p && p.kind && p.kind !== "work") return false; return L[n] || leaves().some(function (t) { return t.owner === n && !PL.isDone(t); }); });
        var over = [];
        var head = "<tr><th class='pl-u-name'>Person</th>" + days.map(function (d) { var dt = new Date(d * PL.DAY); return "<th class='" + (PL.isWork(d) ? "" : "off") + "'>" + PL.WD[dt.getUTCDay()].charAt(0) + "<b>" + dt.getUTCDate() + "</b></th>"; }).join("") + "<th>Total</th></tr>";
        var body = names.map(function (n) {
            var tot = 0, c = cap(n);
            var cells = days.map(function (d) {
                if (!PL.isWork(d)) return "<td class='off' title='" + esc(PL.whyOff(d)) + "'>" + (PL.whyOff(d).indexOf("off") < 0 && PL.whyOff(d) !== "Off" ? "<small>Holiday</small>" : "") + "</td>";
                var h = (L[n] && L[n][d]) || 0; tot += h;
                if (PL.onLeave(n, d)) { if (h) over.push({ n: n, d: d, h: h, keys: L[n]["t" + d], leave: true }); return "<td class='leave" + (h ? " hi" : "") + "' title='" + esc(n + " is on leave " + nice(ds(d), true) + (h ? ", but has " + Math.round(h * 10) / 10 + " h of work (" + L[n]["t" + d].join(", ") + ")" : "")) + "'><small>Leave</small>" + (h ? "<b>" + Math.round(h * 10) / 10 + "h</b>" : "") + "</td>"; }
                var cls = !h ? "" : h > c + 0.01 ? "hi" : h > c * 0.8 ? "mid" : "ok";
                if (cls === "hi") over.push({ n: n, d: d, h: h, keys: L[n]["t" + d] });
                return "<td class='" + cls + "' title='" + esc(n + " · " + nice(ds(d), true) + ": " + (Math.round(h * 10) / 10) + " h" + (L[n] && L[n]["t" + d] ? " (" + L[n]["t" + d].join(", ") + ")" : "")) + "'>" + (h ? Math.round(h * 10) / 10 + "h" : "") + "</td>";
            }).join("");
            return "<tr><th class='pl-u-name'>" + PL.avatar(n, "sm") + " " + esc(n) + "<small>" + c + " h a day</small></th>" + cells + "<td class='tot'>" + Math.round(tot) + " h</td></tr>";
        }).join("");
        var seen = {}, overPeople = over.filter(function (o) { if (seen[o.n]) return false; seen[o.n] = 1; return true; });
        host.innerHTML = "<div class='pl-u-top'><button type='button' class='vk-btn' data-u='-7' aria-label='A week earlier'><i class='fa fa-angle-left'></i></button><b>" + nice(ds(usageFrom)) + " → " + nice(ds(usageFrom + 20), true) + "</b>" +
            "<button type='button' class='vk-btn' data-u='7' aria-label='A week later'><i class='fa fa-angle-right'></i></button><button type='button' class='vk-btn' data-u='0'>This week</button><span class='vk-fill'></span>" +
            "<span class='pl-legend'><i class='ok'></i>fine <i class='mid'></i>nearly full <i class='hi'></i>too much</span></div>" +
            (overPeople.length ? "<div class='pl-u-alert'><i class='fa fa-exclamation-triangle'></i><div><b>" + overPeople.map(function (o) { return esc(o.n); }).join(", ") + (overPeople.length === 1 ? " has" : " have") + " more work than hours on some days.</b> The first is " + nice(ds(over[0].d)) + " (" + Math.round(over[0].h * 10) / 10 + " h: " + esc(over[0].keys.join(", ")) + (over[0].leave ? ", on a day of leave" : "") + ").</div>" +
                "<button type='button' class='vk-btn vk-btn-primary' data-cmd='level' data-arg='all'>Fix by moving tasks later</button><button type='button' class='vk-btn' data-cmd='assign'>Give a task to someone else</button></div>" : names.length ? "<div class='pl-u-good'><i class='fa fa-check-circle'></i> Nobody has too much work in these three weeks.</div>" : "") +
            (names.length ? "<div class='pl-u-wrap'><table class='pl-u'>" + head + body + "</table></div>" : "<p class='vk-empty'>Nobody owns a task yet. Give tasks an owner and their hours show here.</p>") +
            "<p class='vk-muted pl-u-note'>Each task's hours are spread over its working days. Holidays and weekly days off come from Working time in the Project tab" + (Object.keys(PL.leave).length ? "; leave comes from people's Vaijayanti Days calendars (Connect › Leave from calendar)." : ". Connect › Leave from calendar adds people's leave.") + "</p>";
    }
    PL.onDraw(drawUsage);
    $("usageView").addEventListener("click", function (e) {
        var b = e.target.closest("[data-u]"); if (!b) return;
        var k = +b.getAttribute("data-u");
        usageFrom = k === 0 ? null : usageFrom + k; drawUsage();
    });

    // leveling: move a person's later, lower-priority tasks after the earlier ones, so nobody has two at once
    var PRI_N = { high: 3, medium: 2, low: 1 };
    VK.on("level", function (scope) {
        var pick = scope === "sel" ? PL.selTasks() : leaves();
        if (scope === "sel" && !pick.length) { VK.toast("Click the tasks to level first, or use Level all."); return; }
        PL.remember();
        var moved = 0, byOwner = {};
        pick.forEach(function (t) { if (t.owner && !t.milestone && !PL.isDone(t) && !t._sum && t.sched === "auto") (byOwner[t.owner] = byOwner[t.owner] || []).push(t); });
        Object.keys(byOwner).forEach(function (n) {
            var c = cap(n);
            for (var pass = 0; pass < 40; pass++) {
                PL.schedule();
                var mine = byOwner[n].slice().sort(function (a, b) { return a._s - b._s || (PRI_N[b.priority] - PRI_N[a.priority]) || (a._slack - b._slack); });
                var clash = null;
                for (var i = 0; i < mine.length && !clash; i++) for (var j = i + 1; j < mine.length; j++) {
                    var a = mine[i], b = mine[j];
                    if (b._s <= a._f && b._f >= a._s) {
                        var perA = (a._w || a.dur * plan.calendar.hours) / Math.max(1, a.dur), perB = (b._w || b.dur * plan.calendar.hours) / Math.max(1, b.dur);
                        if (perA + perB > c + 0.01) { clash = PRI_N[b.priority] > PRI_N[a.priority] && b._s === a._s ? [b, a] : [a, b]; break; }
                    }
                }
                if (!clash) {
                    // a task that hasn't started shouldn't begin while its owner is on leave
                    var onLv = mine.filter(function (t) { return !t.progress && t._s >= PL.statusN() && PL.onLeave(n, t._s); })[0];
                    if (!onLv) break;
                    var back = onLv._s; while (PL.onLeave(n, back) || !PL.isWork(back)) back++;
                    if (onLv.levelFrom == null) onLv.levelFrom = onLv.start || null;
                    onLv.start = ds(back); PL.logOn(onLv, "moved to " + nice(ds(back)) + ", after " + n + "'s leave"); moved++;
                    continue;
                }
                var keep = clash[0], push = clash[1];
                if (push.levelFrom == null) push.levelFrom = push.start || null;
                push.start = ds(PL.addWork(keep._f, 1));
                PL.logOn(push, "moved after " + keep.key + " so " + n + " isn't double-booked");
                moved++;
            }
        });
        PL.changed();
        if (moved) { VK.toast(moved + " move" + (moved === 1 ? "" : "s") + " made. Nobody has two tasks at once now. Clear leveling puts them back.", "success"); return; }
        var L = loads(PL.statusN(), PL.statusN() + 400), short = Object.keys(L).filter(function (n) { return Object.keys(L[n]).some(function (k) { return k.charAt(0) !== "t" && L[n][k] > cap(n, +k) + 0.01; }); });
        VK.toast(short.length ? "Nobody has two tasks at once, so nothing moved. " + short.join(", ") + (short.length === 1 ? " is" : " are") + " available for fewer hours than a task needs: give part of it to someone else, or raise their availability in the Resource sheet." : "Nobody is double-booked, so nothing moved.", short.length ? "warning" : "info");
    });
    VK.on("clearLevel", function () {
        PL.remember();
        var n = 0;
        plan.tasks.forEach(function (t) { if (t.levelFrom !== undefined) { t.start = t.levelFrom; delete t.levelFrom; n++; } });
        PL.changed();
        VK.toast(n ? n + " task" + (n === 1 ? "" : "s") + " put back where they were before leveling." : "Nothing was leveled.");
    });
    VK.on("nextOver", function () {
        var L = loads(PL.statusN(), PL.statusN() + 400), first = null;
        Object.keys(L).forEach(function (n) { Object.keys(L[n]).forEach(function (k) { if (k.charAt(0) === "t") return; if (L[n][k] > cap(n, +k) + 0.01 && (!first || +k < first.d)) first = { n: n, d: +k }; }); });
        if (!first) { VK.toast("Nobody has too much work from today on."); return; }
        usageFrom = first.d - ((new Date(first.d * PL.DAY).getUTCDay() + 6) % 7);
        PL.setView("usage");
        VK.toast(first.n + " has too much work on " + nice(ds(first.d), true) + ".");
    });

    // ================= resource sheet =================
    function drawRes() {
        if (PL.view !== "resources") return;
        var host = $("resView"), L = loads(PL.statusN(), PL.statusN() + 400);
        var known = plan.people.slice(), names = {};
        known.forEach(function (p) { names[p.name.toLowerCase()] = 1; });
        var loose = PL.peopleNames().filter(function (n) { return !names[n.toLowerCase()] && leaves().some(function (t) { return t.owner === n; }); });
        function stats(name) {
            var work = 0, cost = 0, n = 0;
            leaves().forEach(function (t) { if (t.owner === name) { work += t._w || 0; cost += PL.costOf(t); n++; } });
            var over = L[name] && Object.keys(L[name]).some(function (k) { return k.charAt(0) !== "t" && L[name][k] > cap(name) + 0.01; });
            return { work: work, cost: cost, n: n, over: over };
        }
        var rows = known.map(function (p, i) {
            var s = stats(p.name);
            return "<tr data-person='" + i + "'><td>" + (s.over ? "<i class='fa fa-exclamation-circle c-crit' title='Has too much work on some days'></i>" : "") + "</td><td><b>" + PL.avatar(p.name, "sm") + " " + esc(p.name) + "</b></td><td>" + ({ work: "Person", cost: "Cost", material: "Material" }[p.kind || "work"]) + "</td>" +
                "<td>" + esc(p.group || "") + "</td><td>" + (p.kind === "work" || !p.kind ? (p.maxUnits || 100) + "%" : "") + "</td><td class='num'>" + (p.rate ? PL.rupees(p.rate) + (p.kind === "work" || !p.kind ? " /h" : " /use") : "") + "</td>" +
                "<td class='num'>" + s.n + "</td><td class='num'>" + Math.round(s.work) + " h</td><td class='num'>" + (s.cost ? PL.rupees(s.cost) : "") + "</td>" +
                "<td><button type='button' class='pl-icon-btn' data-edit-person='" + i + "' title='Edit' aria-label='Edit " + esc(p.name) + "'><i class='fa fa-pencil'></i></button></td></tr>";
        }).join("") + loose.map(function (n) {
            var s = stats(n);
            return "<tr class='loose'><td>" + (s.over ? "<i class='fa fa-exclamation-circle c-crit'></i>" : "") + "</td><td><b>" + PL.avatar(n, "sm") + " " + esc(n) + "</b></td><td colspan='4' class='vk-muted'>Owns tasks but has no rate yet</td><td class='num'>" + s.n + "</td><td class='num'>" + Math.round(s.work) + " h</td><td></td>" +
                "<td><button type='button' class='vk-btn' data-add-person='" + esc(n) + "'>Add rate</button></td></tr>";
        }).join("");
        var total = PL.cost();
        host.innerHTML = "<div class='pl-res-top'><div><h2>Resource sheet</h2><p class='vk-muted'>The people, costs and materials in this project. Rates are in rupees; cost = hours × rate.</p></div><span class='vk-fill'></span>" +
            "<div class='pl-res-total'><span>Planned cost</span><b>" + PL.rupees(total) + "</b></div><button type='button' class='vk-btn vk-btn-primary' data-cmd='addPerson'><i class='fa fa-plus'></i> Add person or cost</button></div>" +
            "<div class='pl-u-wrap'><table class='pl-res-t'><thead><tr><th></th><th>Name</th><th>Kind</th><th>Group</th><th>Available</th><th class='num'>Rate</th><th class='num'>Tasks</th><th class='num'>Work</th><th class='num'>Cost</th><th></th></tr></thead><tbody>" +
            (rows || "<tr><td colspan='10' class='vk-empty'>No one yet. Add people to set their rates and see the project's cost.</td></tr>") + "</tbody></table></div>";
    }
    PL.onDraw(drawRes);
    var editingPerson = null;
    function openPerson(p, name) {
        editingPerson = p;
        setModernDropdownWithLabelData("#rName", [{ value: "", text: "Someone not in the list" }].concat(PL.peopleNames().map(function (n) { return { value: n, text: n }; })), p ? p.name : name || "");
        setModernInputValue("#rOther", "");
        PL.dd("#rKind", p ? p.kind || "work" : "work");
        setModernInputValue("#rRate", p && p.rate ? String(p.rate) : "");
        PL.dd("#rUnits", p ? String(p.maxUnits || 100) : "100");
        setModernInputValue("#rGroup", p ? p.group || "" : "");
        if (p && !PL.peopleNames().some(function (n) { return n === p.name; })) setModernInputValue("#rOther", p.name);
        $("rDelete").hidden = !p;
        (PL.personOpen || []).forEach(function (fn) { try { fn(p); } catch (e) { if (window.console) console.error(e); } });
        $("personDialog").showModal();
    }
    VK.on("addPerson", function () { openPerson(null); });
    $("resView").addEventListener("click", function (e) {
        var b = e.target.closest("[data-edit-person]"); if (b) { openPerson(plan.people[+b.getAttribute("data-edit-person")]); return; }
        b = e.target.closest("[data-add-person]"); if (b) openPerson(null, b.getAttribute("data-add-person"));
    });
    $("resView").addEventListener("dblclick", function (e) { var r = e.target.closest("tr[data-person]"); if (r) openPerson(plan.people[+r.getAttribute("data-person")]); });
    VK.on("savePerson", function () {
        var name = (getModernInputValue("#rOther") || "").trim() || PL.ddv("#rName");
        if (!name) { VK.toast("Pick someone or type a name.", "warning"); return; }
        PL.remember();
        var p = editingPerson || PL.person(name) || null, isNew = !p;
        if (!p) { p = {}; plan.people.push(p); }
        var old = p.name;
        p.name = name.slice(0, 80); p.kind = PL.ddv("#rKind") || "work";
        p.rate = parseFloat(String(getModernInputValue("#rRate") || "0").replace(/[^0-9.]/g, "")) || 0;
        p.maxUnits = +(PL.ddv("#rUnits") || 100); p.group = (getModernInputValue("#rGroup") || "").trim();
        var email = PL.company.filter(function (c) { return c.name === p.name; })[0]; if (email) p.email = email.email;
        if (old && old !== p.name) plan.tasks.forEach(function (t) { if (t.owner === old) t.owner = p.name; });
        (PL.personSave || []).forEach(function (fn) { try { fn(p); } catch (e) { if (window.console) console.error(e); } });
        VK.closeDialog($("personDialog"));
        PL.changed();
        VK.toast(isNew ? p.name + " added to this project." : p.name + " saved.", "success");
    });
    VK.on("deletePerson", function () {
        if (!editingPerson) return;
        PL.remember();
        plan.people.splice(plan.people.indexOf(editingPerson), 1);
        VK.closeDialog($("personDialog"));
        PL.changed();
        VK.toast(editingPerson.name + " removed from the sheet. Their tasks keep their owner.");
    });
    VK.on("assign", function () {
        var s = PL.selOrWarn("Assign people"); if (!s.length) return;
        $("aWhat").textContent = s.length === 1 ? s[0].key + " · " + s[0].title : s.length + " tasks selected";
        setModernDropdownWithLabelData("#aWho", [{ value: "", text: "Nobody (unassign)" }].concat(PL.peopleNames().map(function (n) { return { value: n, text: n }; })), s[0].owner || "");
        $("assignDialog").showModal();
    });
    VK.on("saveAssign", function () {
        var who = PL.ddv("#aWho"), s = PL.selTasks();
        PL.remember();
        s.forEach(function (t) { (t._sum ? PL.descendants(t).filter(function (d) { return !PL.isSummary(d); }) : [t]).forEach(function (x) { x.owner = who; PL.logOn(x, who ? "gave it to " + who : "took the owner off"); }); });
        VK.closeDialog($("assignDialog"));
        PL.changed();
        VK.toast(who ? s.length + " task" + (s.length === 1 ? "" : "s") + " given to " + who + "." : "Owner taken off.", "success");
    });

    // ================= dashboard =================
    function svgLine(points, w, h, max, cls) {
        if (!points.length) return "";
        var step = points.length > 1 ? w / (points.length - 1) : 0;
        return "<polyline class='" + cls + "' points='" + points.map(function (v, i) { return v == null ? null : (i * step).toFixed(1) + "," + (h - (v / Math.max(1, max)) * h).toFixed(1); }).filter(Boolean).join(" ") + "'/>";
    }
    function drawRep() {
        if (PL.view !== "reports") return;
        var host = $("repView"), L = leaves().filter(function (t) { return !t.milestone; });
        var sp = PL.activeSprint(), v = PL.speed();
        // forecast from sprint speed
        var leftPts = L.filter(function (t) { return !PL.isDone(t); }).reduce(function (s, t) { return s + (t.points || 0); }, 0);
        var sprintLen = sp ? PL.workBetween(dn(sp.start), dn(sp.end)) : 10;
        var fc = v && leftPts ? ds(PL.addWork(PL.statusN(), Math.ceil(leftPts / v) * sprintLen)) : null;
        var bEnd = null; plan.tasks.forEach(function (t) { if (t.bDue) bEnd = bEnd === null ? dn(t.bDue) : Math.max(bEnd, dn(t.bDue)); });
        var slip = bEnd !== null && plan.end ? (dn(plan.end) > bEnd ? PL.workBetween(bEnd + 1, dn(plan.end)) : -PL.workBetween(dn(plan.end) + 1, bEnd)) : null;
        var verdict = slip === null ? "Set a baseline (Project tab) to compare against the original plan." : slip > 0 ? "That's <b class='c-crit'>" + slip + " working day" + (slip === 1 ? "" : "s") + " after</b> the baseline (" + nice(ds(bEnd), true) + ")." : slip < 0 ? "That's <b class='c-good'>" + (-slip) + " days ahead</b> of the baseline." : "That's <b class='c-good'>exactly on</b> the baseline.";
        // burndown
        var burn = "";
        if (sp) {
            var days = [], dd = dn(sp.start); while (dd <= dn(sp.end)) { if (PL.isWork(dd)) days.push(dd); dd++; }
            var start = sp.plannedPoints || 0, actual = [], ideal = [], last = start;
            days.forEach(function (d, i) {
                var k = ds(d); if (sp.burn && sp.burn[k] != null) last = sp.burn[k];
                actual.push(d <= PL.todayN() ? last : null);
                ideal.push(start - start * i / Math.max(1, days.length - 1));
            });
            var max = Math.max(start, 1);
            burn = "<svg viewBox='0 0 400 160' class='pl-chart' role='img' aria-label='Burndown: points left each day of " + esc(sp.name) + "'>" +
                [0, 0.25, 0.5, 0.75, 1].map(function (f) { return "<line x1='0' x2='400' y1='" + (160 - f * 150 - 5) + "' y2='" + (160 - f * 150 - 5) + "' class='grid'/>"; }).join("") +
                "<g transform='translate(0,5)'>" + svgLine(ideal, 400, 150, max, "ideal") + svgLine(actual, 400, 150, max, "actual") + "</g></svg>" +
                "<p class='pl-chart-note'><span class='k ideal'></span>Ideal <span class='k actual'></span>Points left · " + esc(sp.name) + ": " + (actual.filter(function (x) { return x != null; }).slice(-1)[0] || 0) + " of " + start + " left</p>";
        } else burn = "<p class='vk-muted'>No sprint is running. Start one in the Agile tab to see its burndown.</p>";
        // speed
        var done = plan.sprints.filter(function (s) { return s.state === "done"; }).slice(-6), vmax = 1;
        done.forEach(function (s) { vmax = Math.max(vmax, s.plannedPoints || 0, s.donePoints || 0); });
        var vel = done.length ? "<div class='pl-vel'>" + done.map(function (s) {
            return "<div><span class='plan' style='height:" + ((s.plannedPoints || 0) / vmax * 120) + "px' title='Planned " + (s.plannedPoints || 0) + "'></span><span class='done' style='height:" + ((s.donePoints || 0) / vmax * 120) + "px' title='Done " + (s.donePoints || 0) + "'></span><b>" + (s.donePoints || 0) + "</b><small>" + esc(s.name) + "</small></div>";
        }).join("") + "</div><p class='pl-chart-note'><span class='k plan'></span>Planned <span class='k done'></span>Done · average " + v + " points a sprint</p>" : "<p class='vk-muted'>Finish a sprint to see how much the team gets done each time.</p>";
        // work per person
        var per = {}; L.forEach(function (t) { if (!t.owner) return; per[t.owner] = per[t.owner] || { d: 0, o: 0 }; per[t.owner][PL.isDone(t) ? "d" : "o"] += t._w || 0; });
        var pmax = 1; Object.keys(per).forEach(function (n) { pmax = Math.max(pmax, per[n].d + per[n].o); });
        var people = Object.keys(per).sort().map(function (n) {
            return "<div class='pl-pp'>" + PL.avatar(n, "sm") + "<span>" + esc(n) + "</span><i class='pl-pp-bar'><i class='d' style='width:" + (per[n].d / pmax * 100) + "%'></i><i class='o' style='width:" + (per[n].o / pmax * 100) + "%'></i></i><b>" + Math.round(per[n].d + per[n].o) + " h</b></div>";
        }).join("") || "<p class='vk-muted'>Give tasks an owner to see this.</p>";
        // risks
        var risks = [];
        var Lo = PL.loads(PL.statusN(), PL.statusN() + 60);
        L.forEach(function (t) {
            if (PL.isDone(t)) return;
            if (PL.isLate(t)) risks.push({ lvl: 3, t: t, why: "is past its finish date (" + nice(t.due) + ")." });
            else if (t._crit && t.owner && Lo[t.owner] && Object.keys(Lo[t.owner]).some(function (k) { return k.charAt(0) !== "t" && Lo[t.owner][k] > PL.cap(t.owner, +k) + 0.01; })) risks.push({ lvl: 3, t: t, why: "is critical and " + t.owner + " has too much work." });
            else if (t._crit && !t.owner) risks.push({ lvl: 2, t: t, why: "is critical but nobody owns it." });
            else if (t.deps.some(function (d) { var p = PL.byId(d.id); return p && PL.isLate(p); })) risks.push({ lvl: 2, t: t, why: "waits for a task that is late." });
            else if (t._crit && dn(t.start) <= PL.statusN() + 5 && !t.progress) risks.push({ lvl: 1, t: t, why: "is critical and starts within a week." });
        });
        risks.sort(function (a, b) { return b.lvl - a.lvl; });
        var LV = { 3: ["High", "hi"], 2: ["Medium", "mid"], 1: ["Watch", "lo"] };
        var riskHtml = risks.length ? "<ul class='pl-risk'>" + risks.slice(0, 8).map(function (r) {
            return "<li><span class='pl-rl " + LV[r.lvl][1] + "'>" + LV[r.lvl][0] + "</span><a href='#' data-goto='" + esc(r.t.id) + "'><b>" + esc(r.t.key) + "</b> " + esc(r.t.title) + "</a> <span>" + esc(r.why) + "</span></li>";
        }).join("") + "</ul>" : "<p class='c-good'><i class='fa fa-check-circle'></i> No risks found. Nothing is late, and every critical task has an owner with time.</p>";
        var miles = plan.tasks.filter(function (t) { return t.milestone; }).map(function (t) {
            return "<li class='" + (PL.isDone(t) ? "done" : PL.isLate(t) ? "late" : "") + "'><i class='fa fa-diamond'></i><b>" + esc(t.title) + "</b><span>" + nice(t.due, true) + (t.bDue && t.bDue !== t.due ? " <small>(baseline " + nice(t.bDue) + ")</small>" : "") + "</span></li>";
        }).join("");
        var doneN = L.filter(PL.isDone).length;
        host.innerHTML =
            "<div class='pl-rep-grid'>" +
            "<section class='pl-rcard big'><h3>Will we finish on time?</h3><div class='pl-rbig'>" + (plan.end ? nice(plan.end, true) : "-") + "</div><p>The plan's finish date from today's links and lengths. " + verdict + "</p>" +
            (fc ? "<p class='vk-muted'>By sprint speed (" + v + " points a sprint, " + leftPts + " points left) the team would finish around <b>" + nice(fc, true) + "</b>.</p>" : "") +
            "<div class='pl-rbtns'><button type='button' class='vk-btn vk-btn-primary' data-cmd='whatIf'><i class='fa fa-flask'></i> Try a fix in What-if</button><button type='button' class='vk-btn' data-cmd='filterTo' data-arg='critical'>See critical tasks</button></div></section>" +
            "<section class='pl-rcard'><h3>Progress</h3><div class='pl-kpis'><div><b>" + doneN + "</b><span>of " + L.length + " tasks done</span></div><div><b>" + L.filter(PL.isLate).length + "</b><span>late</span></div><div><b>" + L.filter(function (t) { return t._crit; }).length + "</b><span>critical</span></div><div><b>" + PL.rupees(PL.cost()) + "</b><span>planned cost</span></div></div>" +
            (miles ? "<h4>Milestones</h4><ul class='pl-miles'>" + miles + "</ul>" : "") + "</section>" +
            "<section class='pl-rcard'><h3>Risk radar</h3>" + riskHtml + "</section>" +
            "<section class='pl-rcard'><h3>Sprint burndown</h3>" + burn + "</section>" +
            "<section class='pl-rcard'><h3>Team speed</h3>" + vel + "</section>" +
            "<section class='pl-rcard'><h3>Work per person</h3>" + people + "<p class='pl-chart-note'><span class='k done'></span>Done <span class='k open'></span>Still to do</p></section>" +
            "</div>";
    }
    PL.onDraw(drawRep);
    $("repView").addEventListener("click", function (e) { var a = e.target.closest("[data-goto]"); if (a) { e.preventDefault(); PL.showDetails(a.getAttribute("data-goto")); } });
    VK.on("filterTo", (function (orig) { return function (v) { orig(v); if (PL.view === "reports" || PL.view === "resources" || PL.view === "usage") PL.setView("gantt"); }; })(PL.setFilter));

    // ================= working time =================
    var hols = [];
    function drawHols() {
        hols.sort(function (a, b) { return a.d < b.d ? -1 : 1; });
        $("holList").innerHTML = hols.length ? hols.map(function (h, i) {
            var dt = new Date(dn(h.d) * PL.DAY);
            return "<li><b>" + nice(h.d, true) + "</b><small>" + PL.WD[dt.getUTCDay()] + "</small><span>" + esc(h.name) + "</span><button type='button' class='pl-icon-btn' data-del-hol='" + i + "' aria-label='Remove " + esc(h.name) + "'><i class='fa fa-times'></i></button></li>";
        }).join("") : "<li class='vk-muted'>No holidays yet.</li>";
    }
    $("holList").addEventListener("click", function (e) { var b = e.target.closest("[data-del-hol]"); if (b) { hols.splice(+b.getAttribute("data-del-hol"), 1); drawHols(); } });
    VK.on("workTime", function () {
        var c = plan.calendar;
        for (var i = 0; i < 7; i++) setModernCheckboxValue("#w" + i, !!c.week[i]);
        setModernCheckboxValue("#wAltSat", !!c.altSat);
        PL.dd("#wHours", String(c.hours || 8));
        hols = c.holidays.map(function (h) { return { d: h.d, name: h.name }; });
        setModernDatePickerWithLabelValue("#hDate", ""); setModernInputValue("#hName", "");
        drawHols();
        $("workDialog").showModal();
    });
    VK.on("addHoliday", function () {
        var d = PL.fromDmy(getModernDatePickerWithLabelValue("#hDate")), name = (getModernInputValue("#hName") || "").trim();
        if (!d) { VK.toast("Pick the date first.", "warning"); return; }
        if (hols.some(function (h) { return h.d === d; })) { VK.toast("That day is already a holiday."); return; }
        hols.push({ d: d, name: name || "Holiday" });
        setModernDatePickerWithLabelValue("#hDate", ""); setModernInputValue("#hName", "");
        drawHols();
    });
    VK.on("addIndia", function () {
        var n = 0;
        PL.INDIA_2027.forEach(function (h) { if (!hols.some(function (x) { return x.d === h[0]; })) { hols.push({ d: h[0], name: h[1] }); n++; } });
        drawHols();
        VK.toast(n ? n + " holidays added from the central government list for 2027. Add your state's holidays too." : "They're all there already.");
    });
    VK.on("saveWork", function () {
        var week = []; for (var i = 0; i < 7; i++) week.push(!!getModernCheckboxValue("#w" + i));
        if (!week.some(Boolean)) { VK.toast("Pick at least one working day.", "warning"); return; }
        PL.remember();
        var before = plan.end;
        plan.calendar.week = week;
        plan.calendar.altSat = !!getModernCheckboxValue("#wAltSat");
        plan.calendar.hours = +(PL.ddv("#wHours") || 8);
        plan.calendar.holidays = hols.slice();
        VK.closeDialog($("workDialog"));
        PL.changed();
        VK.toast("Working time saved." + (before !== plan.end ? " The project now finishes " + nice(plan.end, true) + "." : ""), "success");
    });

    // ================= baseline, move, what-if, print =================
    VK.on("setBaseline", function () {
        var go = function () {
            PL.remember();
            plan.tasks.forEach(function (t) { t.bStart = t.start; t.bDue = t.due; });
            plan.baselineAt = new Date().toISOString();
            PL.prefs.fmt.baseline = true; PL.savePrefs();
            PL.changed();
            VK.toast("Baseline set. Grey bars now show this plan, so you'll see any slip.", "success");
        };
        if (plan.baselineAt && typeof confirmMessageBox === "function") confirmMessageBox({ title: "Replace the baseline?", icon: "warning", type: "warning", confirmText: "Replace it", cancelText: "Keep the old one", text: "A baseline was set on " + new Date(plan.baselineAt).toLocaleDateString("en-IN") + ". Replacing it means slips are measured from today's plan instead.", onConfirm: go });
        else go();
    });
    VK.on("clearBaseline", function () {
        PL.remember();
        plan.tasks.forEach(function (t) { delete t.bStart; delete t.bDue; t.bStart = null; t.bDue = null; });
        plan.baselineAt = null;
        PL.changed();
        VK.toast("Baseline cleared.");
    });
    VK.on("recalc", function () { PL.changed(); VK.toast("Every date worked out again. The project finishes " + nice(plan.end, true) + "."); });
    VK.on("moveProject", function () { setModernDatePickerWithLabelValue("#mvStart", plan.start ? PL.dmy(plan.start) : ""); $("moveDialog").showModal(); });
    VK.on("saveMove", function () {
        var to = PL.fromDmy(getModernDatePickerWithLabelValue("#mvStart"));
        if (!to) { VK.toast("Pick the new start date.", "warning"); return; }
        var shift = dn(to) - (dn(plan.start) || dn(to));
        PL.remember();
        plan.start = to;
        plan.tasks.forEach(function (t) {
            if (t._sum) return;
            if (t.start) t.start = ds(dn(t.start) + shift);
            if (t.sched === "manual" && t.due) t.due = ds(dn(t.due) + shift);
        });
        VK.closeDialog($("moveDialog"));
        PL.changed();
        VK.toast("Project moved. It now runs " + nice(plan.start, true) + " → " + nice(plan.end, true) + ".", "success");
    });

    VK.on("whatIf", function () {
        if (PL.sandbox) { VK.toast("You're already trying changes. Keep or discard them first."); return; }
        PL.sandbox = { json: PL.content(), end: plan.end, cost: PL.cost() };
        $("whatIfBar").hidden = false;
        document.body.classList.add("pl-trying");
        PL.draw();
        VK.toast("Change anything you like: dates, owners, links. Nothing is saved until you press Keep changes.");
    });
    PL.onDraw(function () {
        if (!PL.sandbox) return;
        var d = plan.end && PL.sandbox.end ? (dn(plan.end) > dn(PL.sandbox.end) ? PL.workBetween(dn(PL.sandbox.end) + 1, dn(plan.end)) : -PL.workBetween(dn(plan.end) + 1, dn(PL.sandbox.end))) : 0;
        var c = PL.cost() - PL.sandbox.cost;
        $("whatIfText").innerHTML = "<b>Trying changes on a copy.</b> Finish: " + nice(PL.sandbox.end, true) + " → <b>" + nice(plan.end, true) + "</b>" +
            (d ? " (<b class='" + (d > 0 ? "c-crit" : "c-good") + "'>" + (d > 0 ? d + " days later" : (-d) + " days sooner") + "</b>)" : " (same)") +
            (c ? " · cost " + (c > 0 ? "+" : "−") + PL.rupees(Math.abs(c)) : "") + ". Nothing is saved yet.";
    });
    VK.on("whatIfKeep", function () {
        PL.sandbox = null; $("whatIfBar").hidden = true; document.body.classList.remove("pl-trying");
        PL.changed();
        VK.toast("Changes kept and saved.", "success");
    });
    VK.on("whatIfDrop", function () {
        var json = PL.sandbox && PL.sandbox.json;
        PL.sandbox = null; $("whatIfBar").hidden = true; document.body.classList.remove("pl-trying");
        if (json) PL.restore(json);
        PL.schedule(); PL.draw();
        VK.toast("Changes thrown away. The plan is as it was.");
    });

    VK.on("printPlan", function () {
        document.body.classList.add("pl-printing"); PL.draw();
        setTimeout(function () { window.print(); setTimeout(function () { document.body.classList.remove("pl-printing"); PL.draw(); }, 400); }, 50);
    });
})();
