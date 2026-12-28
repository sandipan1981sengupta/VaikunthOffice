/* Hrishikesha Workbook · charts, pictures, the pen, comments, filter and list drop-downs, the right-click menu,
   File (backstage), printing and page layout, the View tab, Share and Help. Starts the workbook at the end. */
(function () {
    "use strict";
    var E = window.WBE, WB = window.WB, on = VK.on;
    var gridEl = document.getElementById("grid"), wrap = document.getElementById("sheetWrap"), layer = document.getElementById("layer"), work = document.getElementById("work");
    var pop = document.getElementById("cellPop"), tip = document.getElementById("cellTip");
    function sh() { return WB.sh(); }
    function esc(s) { return WB.esc(s); }
    function z() { return VK.zoom / 100; }
    function uid(p) { return p + Math.random().toString(36).slice(2, 9); }
    /** Puts a pop-up at client coordinates, kept inside the work area. */
    function popAt(x, y, html, kind) {
        pop.innerHTML = html; pop.dataset.kind = kind || ""; pop.hidden = false;
        var r = work.getBoundingClientRect();
        pop.style.left = Math.max(4, Math.min(x - r.left, r.width - pop.offsetWidth - 8)) + "px";
        pop.style.top = Math.max(4, Math.min(y - r.top, r.height - pop.offsetHeight - 8)) + "px";
    }
    function hidePop() { pop.hidden = true; pop.dataset.kind = ""; }
    WB.hidePop = hidePop;
    document.addEventListener("mousedown", function (e) { if (!pop.hidden && !e.target.closest("#cellPop") && !e.target.closest(".wb-fbtn-f") && !e.target.closest("#listBtn") && pop.dataset.kind !== "suggest") hidePop(); });
    pop.addEventListener("click", function (e) { if (e.target.closest("button[data-cmd]") && pop.dataset.kind === "menu") hidePop(); });

    // ------------------------------------------------------------ charts
    var PAL = ["#115C45", "#E8B04B", "#1F56B8", "#C24A1C", "#5B2A86", "#14A3A0", "#B0306E", "#7A7E99"];
    function chartData(ch, si) {
        if (String(ch.range || "").indexOf(",") > 0) return areasData(ch, si);
        var g = E.parseRange(ch.range); if (!g) return null;
        var v = function (c, r) { return E.value(si, E.addr(c, r)); };
        var headRow = false, labelCol = false;
        for (var c = g.c1 + (g.c2 > g.c1 ? 1 : 0); c <= g.c2; c++) if (typeof v(c, g.r1) === "string" && v(c, g.r1) !== "") headRow = true;
        if (g.c2 > g.c1) for (var r = g.r1 + (headRow ? 1 : 0); r <= g.r2; r++) if (typeof v(g.c1, r) === "string" || (sh().cells[E.addr(g.c1, r)] || {}).format === "date") labelCol = true;
        if (/^scatter/.test(ch.type)) labelCol = g.c2 > g.c1;
        var r0 = g.r1 + (headRow ? 1 : 0), labels = [], series = [];
        for (r = r0; r <= g.r2; r++) labels.push(labelCol ? WB.show(v(g.c1, r), sh().cells[E.addr(g.c1, r)]) : String(r - r0 + 1));
        for (c = g.c1 + (labelCol ? 1 : 0); c <= g.c2; c++) {
            var vals = []; for (r = r0; r <= g.r2; r++) { var x = v(c, r); vals.push(typeof x === "number" ? x : null); }
            series.push({ name: headRow ? String(v(c, g.r1)) : "Series " + (series.length + 1), values: vals });
        }
        var xs = labelCol ? labels.map(function (_, i) { var x = v(g.c1, r0 + i); return typeof x === "number" ? x : i + 1; }) : null;
        return { labels: labels, series: series, xs: xs };
    }
    function nice(min, max) {
        if (min === max) { max = min + 1; min = Math.min(0, min); }
        var span = max - min, step = Math.pow(10, Math.floor(Math.log10(span / 4))), err = span / 4 / step;
        step *= err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1;
        var lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, ticks = [];
        for (var t = lo; t <= hi + step / 2; t += step) ticks.push(Math.round(t * 1e9) / 1e9);
        return { lo: lo, hi: hi, ticks: ticks };
    }
    function short(v) { var a = Math.abs(v); return a >= 1e7 ? (v / 1e7).toFixed(1).replace(/\.0$/, "") + " Cr" : a >= 1e5 ? (v / 1e5).toFixed(1).replace(/\.0$/, "") + " L" : a >= 1e3 ? (v / 1e3).toFixed(1).replace(/\.0$/, "") + "k" : String(Math.round(v * 100) / 100); }
    function svgChart(ch, si, W, H) {
        var d = chartData(ch, si);
        if (!d || !d.series.length) return "<p class='wb-chart-empty'>Select a label column and number columns, then pick a chart.</p>";
        var s = "<svg viewBox='0 0 " + W + " " + H + "' width='" + W + "' height='" + H + "' class='wb-svg'>", legendH = ch.legend !== false && (d.series.length > 1 || ch.type === "pie" || ch.type === "doughnut") ? 24 : 0;
        if (ch.type === "pie" || ch.type === "doughnut") {
            var vals = d.series[0].values.map(function (x) { return Math.max(0, x || 0); }), tot = vals.reduce(function (a, b) { return a + b; }, 0) || 1;
            var cx = W / 2, cy = (H - legendH) / 2, R = Math.min(W, H - legendH) / 2 - 12, a0 = -Math.PI / 2;
            vals.forEach(function (x, i) {
                var a1 = a0 + x / tot * Math.PI * 2, large = a1 - a0 > Math.PI ? 1 : 0, col = PAL[i % PAL.length];
                if (x / tot > .9999) s += "<circle cx='" + cx + "' cy='" + cy + "' r='" + R + "' fill='" + col + "'/>";
                else if (x > 0) s += "<path d='M" + cx + "," + cy + " L" + (cx + R * Math.cos(a0)) + "," + (cy + R * Math.sin(a0)) + " A" + R + "," + R + " 0 " + large + " 1 " + (cx + R * Math.cos(a1)) + "," + (cy + R * Math.sin(a1)) + " Z' fill='" + col + "' stroke='var(--wb-chart-bg,#fff)' stroke-width='2'><title>" + esc(d.labels[i] + ": " + x) + "</title></path>";
                var mid = (a0 + a1) / 2, pct = Math.round(x / tot * 100);
                if (pct >= 5) s += "<text x='" + (cx + R * .68 * Math.cos(mid)) + "' y='" + (cy + R * .68 * Math.sin(mid) + 4) + "' text-anchor='middle' class='wb-pct'>" + pct + "%</text>";
                a0 = a1;
            });
            if (ch.type === "doughnut") s += "<circle cx='" + cx + "' cy='" + cy + "' r='" + R * .52 + "' fill='var(--wb-chart-bg,#fff)'/><text x='" + cx + "' y='" + (cy + 5) + "' text-anchor='middle' class='wb-total'>" + esc(short(tot)) + "</text>";
            if (legendH) s += legend(d.labels.map(function (l, i) { return { name: l, col: PAL[i % PAL.length] }; }), W, H);
            return s + "</svg>";
        }
        var all = []; d.series.forEach(function (x) { x.values.forEach(function (v) { if (v != null) all.push(v); }); });
        if (!all.length) return "<p class='wb-chart-empty'>No numbers in " + esc(ch.range) + " yet.</p>";
        var horiz = ch.type === "bar", scatter = ch.type === "scatter";
        var n = nice(Math.min(0, Math.min.apply(null, all)), Math.max(0, Math.max.apply(null, all)));
        var L = horiz ? Math.min(120, 12 + Math.max.apply(null, d.labels.map(function (l) { return l.length; })) * 6.5) : 46, T = 10, Rr = 12, B = (horiz ? 26 : 34) + legendH;
        var pw = W - L - Rr, ph = H - T - B, cat = d.labels.length;
        var pos = function (v) { return (v - n.lo) / (n.hi - n.lo); };
        // grid and value axis
        n.ticks.forEach(function (t) {
            if (horiz) { var x = L + pos(t) * pw; s += "<line x1='" + x + "' x2='" + x + "' y1='" + T + "' y2='" + (T + ph) + "' class='wb-gl'/><text x='" + x + "' y='" + (T + ph + 15) + "' text-anchor='middle'>" + short(t) + "</text>"; }
            else { var y = T + ph - pos(t) * ph; s += "<line x1='" + L + "' x2='" + (L + pw) + "' y1='" + y + "' y2='" + y + "' class='wb-gl'/><text x='" + (L - 6) + "' y='" + (y + 4) + "' text-anchor='end'>" + short(t) + "</text>"; }
        });
        var zero = horiz ? L + pos(0) * pw : T + ph - pos(0) * ph;
        if (scatter) {
            var xs = d.xs || d.labels.map(function (_, i) { return i + 1; }), xn = nice(Math.min.apply(null, xs), Math.max.apply(null, xs));
            xn.ticks.forEach(function (t) { var x = L + (t - xn.lo) / (xn.hi - xn.lo) * pw; s += "<text x='" + x + "' y='" + (T + ph + 15) + "' text-anchor='middle'>" + short(t) + "</text>"; });
            d.series.forEach(function (se, k) { se.values.forEach(function (v, i) { if (v == null) return; s += "<circle cx='" + (L + (xs[i] - xn.lo) / (xn.hi - xn.lo) * pw) + "' cy='" + (T + ph - pos(v) * ph) + "' r='4.5' fill='" + PAL[k % PAL.length] + "' opacity='.85'><title>" + esc(xs[i] + ", " + v) + "</title></circle>"; }); });
        } else if (ch.type === "line" || ch.type === "area") {
            var step = cat > 1 ? pw / (cat - 1) : pw;
            d.series.forEach(function (se, k) {
                var pts = se.values.map(function (v, i) { return v == null ? null : [L + (cat > 1 ? i * step : pw / 2), T + ph - pos(v) * ph]; }).filter(Boolean), col = PAL[k % PAL.length];
                if (!pts.length) return;
                if (ch.type === "area") s += "<path d='M" + pts[0][0] + "," + zero + " L" + pts.map(function (p) { return p.join(","); }).join(" L") + " L" + pts[pts.length - 1][0] + "," + zero + " Z' fill='" + col + "' opacity='.22'/>";
                s += "<polyline points='" + pts.map(function (p) { return p.join(","); }).join(" ") + "' fill='none' stroke='" + col + "' stroke-width='2.5' stroke-linejoin='round'/>";
                pts.forEach(function (p, i) { s += "<circle cx='" + p[0] + "' cy='" + p[1] + "' r='3.5' fill='var(--wb-chart-bg,#fff)' stroke='" + col + "' stroke-width='2'><title>" + esc(d.labels[i] + ": " + se.values[i]) + "</title></circle>"; });
            });
            d.labels.forEach(function (l, i) { if (cat > 14 && i % Math.ceil(cat / 14)) return; s += "<text x='" + (L + (cat > 1 ? i * step : pw / 2)) + "' y='" + (T + ph + 15) + "' text-anchor='middle'>" + esc(l.slice(0, 12)) + "</text>"; });
        } else {
            var band = (horiz ? ph : pw) / cat, bw = band * .72 / d.series.length;
            d.series.forEach(function (se, k) {
                se.values.forEach(function (v, i) {
                    if (v == null) return;
                    var p0 = pos(Math.min(0, v)), p1 = pos(Math.max(0, v)), col = PAL[k % PAL.length];
                    if (horiz) s += "<rect x='" + (L + p0 * pw) + "' y='" + (T + i * band + band * .14 + k * bw) + "' width='" + Math.max(1, (p1 - p0) * pw) + "' height='" + bw + "' rx='3' fill='" + col + "'><title>" + esc(d.labels[i] + ": " + v) + "</title></rect>";
                    else s += "<rect x='" + (L + i * band + band * .14 + k * bw) + "' y='" + (T + ph - p1 * ph) + "' width='" + bw + "' height='" + Math.max(1, (p1 - p0) * ph) + "' rx='3' fill='" + col + "'><title>" + esc(d.labels[i] + ": " + v) + "</title></rect>";
                });
            });
            d.labels.forEach(function (l, i) {
                if (horiz) s += "<text x='" + (L - 6) + "' y='" + (T + i * band + band / 2 + 4) + "' text-anchor='end'>" + esc(l.slice(0, 18)) + "</text>";
                else if (!(cat > 14 && i % Math.ceil(cat / 14))) s += "<text x='" + (L + i * band + band / 2) + "' y='" + (T + ph + 15) + "' text-anchor='middle'>" + esc(l.slice(0, 12)) + "</text>";
            });
        }
        s += horiz ? "<line x1='" + zero + "' x2='" + zero + "' y1='" + T + "' y2='" + (T + ph) + "' class='wb-ax'/>" : "<line x1='" + L + "' x2='" + (L + pw) + "' y1='" + zero + "' y2='" + zero + "' class='wb-ax'/>";
        if (legendH) s += legend(d.series.map(function (x, i) { return { name: x.name, col: PAL[i % PAL.length] }; }), W, H);
        return s + "</svg>";
    }
    function legend(items, W, H) {
        var x = 0, parts = items.slice(0, 8).map(function (it) { var w = 18 + Math.min(18, it.name.length) * 6.4 + 14, g = "<g transform='translate(" + x + ",0)'><rect width='10' height='10' rx='2' y='-9' fill='" + it.col + "'/><text x='15' y='0'>" + esc(it.name.slice(0, 18)) + "</text></g>"; x += w; return g; });
        return "<g transform='translate(" + Math.max(6, (W - x) / 2) + "," + (H - 7) + ")' class='wb-leg'>" + parts.join("") + "</g>";
    }
    /** A chart over separate areas, like A5:A17,C5:C17: the first area gives the labels, the others the series. */
    function areasData(ch, si) {
        var areas = String(ch.range).split(",").map(function (x) { return E.parseRange(x.trim()); });
        if (areas.some(function (g) { return !g; })) return null;
        var v = function (c, r) { return E.value(si, E.addr(c, r)); }, a0 = areas[0], labels = [], series = [];
        if (a0.r1 === a0.r2 && a0.c2 > a0.c1) {
            for (var c = a0.c1 + 1; c <= a0.c2; c++) labels.push(WB.show(v(c, a0.r1), sh().cells[E.addr(c, a0.r1)]));
            areas.slice(1).forEach(function (g) { for (var r = g.r1; r <= g.r2; r++) { var vals = []; for (var c2 = a0.c1 + 1; c2 <= a0.c2; c2++) { var x = v(c2, r); vals.push(typeof x === "number" ? x : null); } series.push({ name: String(v(g.c1, r)), values: vals }); } });
            return { labels: labels, series: series, xs: null };
        }
        var head = typeof v(areas[1].c1, a0.r1) === "string", r0 = a0.r1 + (head ? 1 : 0);
        for (var r = r0; r <= a0.r2; r++) labels.push(WB.show(v(a0.c1, r), sh().cells[E.addr(a0.c1, r)]));
        areas.slice(1).forEach(function (g) { for (var c3 = g.c1; c3 <= g.c2; c3++) { var vals = []; for (var r2 = r0; r2 <= a0.r2; r2++) { var x = v(c3, r2); vals.push(typeof x === "number" ? x : null); } series.push({ name: head ? String(v(c3, a0.r1)) : "Series " + (series.length + 1), values: vals }); } });
        return { labels: labels, series: series, xs: null };
    }
    WB.svgChart = svgChart; WB.chartData = chartData; WB.niceScale = nice; WB.shortNum = short; WB.chartLegend = legend; WB.CHART_PAL = PAL;
    WB.objHooks = WB.objHooks || [];
    var TYPES = { column: "bar-chart", bar: "align-left", line: "line-chart", area: "area-chart", pie: "pie-chart", doughnut: "circle-o-notch", scatter: "braille" };
    function drawObjects() {
        var s = sh(), selId = layer.getAttribute("data-sel");
        layer.innerHTML = s.charts.map(function (ch) {
            return "<div class='wb-obj wb-chart" + (ch.id === selId ? " sel" : "") + "' data-obj='" + ch.id + "' style='left:" + ch.x + "px;top:" + ch.y + "px;width:" + ch.w + "px;height:" + ch.h + "px'>" +
                "<header class='wb-obj-drag'><b title='Double-click to rename'>" + esc(ch.title || "Chart") + "</b><span class='wb-obj-tools'>" +
                Object.keys(TYPES).map(function (t) { return "<button type='button' data-ctype='" + t + "' class='" + (ch.type === t ? "on" : "") + "' title='" + t + "'><i class='fa fa-" + TYPES[t] + "'></i></button>"; }).join("") +
                "<button type='button' data-clegend title='Legend'><i class='fa fa-list'></i></button><button type='button' data-cdel title='Delete chart'><i class='fa fa-trash-o'></i></button></span></header>" +
                "<div class='wb-chart-body'>" + WB.svgChart(ch, WB.si, ch.w - 16, ch.h - 46) + "</div><i class='wb-obj-rs'></i></div>";
        }).join("") + s.images.map(function (im) {
            return "<div class='wb-obj wb-img" + (im.id === selId ? " sel" : "") + "' data-obj='" + im.id + "' style='left:" + im.x + "px;top:" + im.y + "px;width:" + im.w + "px;height:" + im.h + "px'><img src='" + esc(im.src) + "' alt='' draggable='false' class='wb-obj-drag' /><button type='button' class='wb-img-del' data-cdel title='Delete picture'><i class='fa fa-times'></i></button><i class='wb-obj-rs'></i></div>";
        }).join("") + WB.objHooks.map(function (fn) { return fn(s, selId) || ""; }).join("") + "<div id='pbLines'></div>";
        // layer order and hidden objects (Page Layout › Arrange and the Selection pane)
        WB.objLists.forEach(function (k) { (s[k] || []).forEach(function (o) { if (o.z == null && !o.hide) return; var el = layer.querySelector("[data-obj='" + o.id + "']"); if (!el) return; if (o.z != null) el.style.zIndex = 5 + o.z; if (o.hide) el.style.display = "none"; }); });
        pageBreaks();
    }
    WB.drawObjects = drawObjects;
    WB.objLists = WB.objLists || ["charts", "images"];
    function objById(id) { var s = sh(), o = null; WB.objLists.forEach(function (k) { if (!o && s[k]) o = s[k].filter(function (c) { return c.id === id; })[0]; }); return o; }
    WB.objById = objById;
    on("chart", function (type) {
        var g = WB.selOrRegion();
        if (g.c1 === g.c2 && g.r1 === g.r2) { VK.toast("Select the data first: a column of labels and one or more columns of numbers.", "info"); return; }
        if (!WB.mark()) return;
        var u = WB.used(), right = WB.boxOf({ c1: Math.max(u.c2, g.c2), r1: g.r1, c2: Math.max(u.c2, g.c2), r2: g.r1 }) || { x: 40, w: 0 }, b = WB.boxOf(g) || { y: 40 }, title = "";
        b = { x: right.x, w: right.w, y: b.y };
        var hdr = WB.looksLikeHeader(g); if (hdr && g.c2 > g.c1) title = String(WB.val(E.addr(g.c1 + 1, g.r1)));
        var ch = { id: uid("c"), type: type, range: E.rangeStr(g), title: title || "Chart", x: Math.round(b.x + b.w + 24), y: Math.max(30, Math.round(b.y)), w: 460, h: 300, legend: true };
        sh().charts.push(ch); layer.setAttribute("data-sel", ch.id);
        WB.commit(); VK.toast("Chart added. Drag its title bar to move it; drag the corner to resize.", "success");
    });
    layer.addEventListener("click", function (e) {
        var box = e.target.closest("[data-obj]"); if (!box) return;
        var o = objById(box.getAttribute("data-obj")); if (!o) return;
        var t = e.target.closest("[data-ctype]");
        if (t) { if (!WB.mark()) return; o.type = t.getAttribute("data-ctype"); WB.commit(); return; }
        if (e.target.closest("[data-clegend]")) { if (!WB.mark()) return; o.legend = o.legend === false; WB.commit(); return; }
        if (e.target.closest("[data-cdel]")) { delObj(o.id); return; }
    });
    layer.addEventListener("dblclick", function (e) {
        var b = e.target.closest(".wb-chart header b"); if (!b) return;
        var o = objById(b.closest("[data-obj]").getAttribute("data-obj"));
        WB.ask("Chart title", "Title", o.title, function (v) { if (!WB.mark()) return; o.title = v; WB.commit(); });
    });
    WB.delObj = function (id) { delObj(id); };
    function delObj(id) { if (!WB.mark()) return; var s = sh(); WB.objLists.forEach(function (k) { if (s[k]) s[k] = s[k].filter(function (c) { return c.id !== id; }); }); layer.removeAttribute("data-sel"); WB.commit(); }
    layer.addEventListener("mousedown", function (e) {
        var box = e.target.closest("[data-obj]"); if (!box || e.target.closest("button")) return;
        var id = box.getAttribute("data-obj"), o = objById(id); if (!o) return;
        layer.setAttribute("data-sel", id); layer.querySelectorAll(".wb-obj").forEach(function (el) { el.classList.toggle("sel", el === box); });
        var rs = e.target.closest(".wb-obj-rs"), mv = e.target.closest(".wb-obj-drag"); if (!rs && !mv) return;
        e.preventDefault();
        var sx = e.clientX, sy = e.clientY, start = { x: o.x, y: o.y, w: o.w, h: o.h }, marked = false, ratio = o.w / o.h;
        function move(ev) {
            var dx = (ev.clientX - sx) / z(), dy = (ev.clientY - sy) / z();
            if (!marked && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) { if (!WB.mark()) { up(); return; } marked = true; }
            if (!marked) return;
            if (rs) { o.w = Math.max(160, Math.round(start.w + dx)); o.h = box.classList.contains("wb-img") && !ev.shiftKey ? Math.round(o.w / ratio) : Math.max(120, Math.round(start.h + dy)); box.style.width = o.w + "px"; box.style.height = o.h + "px"; }
            else { o.x = Math.max(0, Math.round(start.x + dx)); o.y = Math.max(0, Math.round(start.y + dy)); box.style.left = o.x + "px"; box.style.top = o.y + "px"; }
        }
        function up() { document.removeEventListener("mousemove", move); document.removeEventListener("mouseup", up); if (marked) WB.commit(); }
        document.addEventListener("mousemove", move); document.addEventListener("mouseup", up);
    });
    gridEl.addEventListener("mousedown", function () { if (layer.getAttribute("data-sel")) { layer.removeAttribute("data-sel"); layer.querySelectorAll(".wb-obj.sel").forEach(function (el) { el.classList.remove("sel"); }); } });
    WB.objectKey = function (e) {
        var id = layer.getAttribute("data-sel"); if (!id) return false;
        if (e.key === "Delete" || e.key === "Backspace") { if (WB.objKeyHook && WB.objKeyHook(e, id)) return true; e.preventDefault(); delObj(id); return true; }
        if (e.key === "Escape") { layer.removeAttribute("data-sel"); drawObjects(); return true; }
        return false;
    };

    // pictures
    on("picture", function () { document.getElementById("picFile").click(); });
    document.getElementById("picFile").addEventListener("change", function () {
        var f = this.files[0]; this.value = ""; if (!f) return;
        if (!/^image\//.test(f.type)) { VK.toast("Pick a picture file.", "error"); return; }
        var rd = new FileReader();
        rd.onload = function () {
            var img = new Image();
            img.onload = function () {
                var max = 1400, sc = Math.min(1, max / Math.max(img.width, img.height)), cv = document.createElement("canvas");
                cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc); cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
                var src = f.type === "image/png" || f.type === "image/gif" ? cv.toDataURL("image/png") : cv.toDataURL("image/jpeg", .86);
                if (src.length > 2.8e6) src = cv.toDataURL("image/jpeg", .7);
                if (!WB.mark()) return;
                var b = WB.boxOf(WB.range()) || { x: 40, y: 40, h: 0 }, w = Math.min(360, cv.width);
                var im = { id: uid("i"), src: src, x: b.x, y: b.y + b.h + 8, w: w, h: Math.round(w * cv.height / cv.width) };
                sh().images.push(im); layer.setAttribute("data-sel", im.id); WB.commit();
            };
            img.src = rd.result;
        };
        rd.readAsDataURL(f);
    });

    // ------------------------------------------------------------ the pen (Draw tab)
    var ink = document.getElementById("ink"), ctx = ink.getContext("2d"), pen = null, penColor = "#1F2238", penWidth = 4, drawing = false, lastPt = null;
    function sizeInk() {
        // a canvas cannot be as big as a million-row sheet: the pen covers the first 6000 × 6000 pixels
        var w = Math.min(6000, gridEl.offsetWidth), h = Math.min(6000, gridEl.offsetHeight);
        ink.style.width = w + "px"; ink.style.height = h + "px";
        if (ink.width !== w || ink.height !== h) { ink.width = w; ink.height = h; }
        ctx.clearRect(0, 0, ink.width, ink.height);
        if (sh().ink) { var im = new Image(); im.onload = function () { ctx.drawImage(im, 0, 0); }; im.src = sh().ink; }
    }
    WB.penOn = function () { return !!pen; };
    function setPen(p) {
        pen = p === "off" ? null : p;
        ink.classList.toggle("on", !!pen); document.body.classList.toggle("wb-pen", !!pen);
        ["pen", "marker", "eraser"].forEach(function (x) { WB.setOn("pen", x, pen === x); });
        if (pen) VK.toast("Drawing. Press Esc or Select to go back to the cells.", "info");
    }
    on("pen", function (p) { if (sh().protected) { WB.mark(); return; } setPen(pen === p ? "off" : p); });
    on("penColor", function (c) { penColor = c; if (!pen || pen === "eraser") setPen("pen"); });
    on("penWidth", function (w) { penWidth = +w || 4; });
    on("inkClear", function () { if (!sh().ink) return; if (!WB.mark()) return; sh().ink = null; sizeInk(); WB.changed(); });
    function pt(e) { var r = ink.getBoundingClientRect(); return [(e.clientX - r.left) / (r.width / ink.width), (e.clientY - r.top) / (r.height / ink.height)]; }
    ink.addEventListener("pointerdown", function (e) {
        if (!pen) return; e.preventDefault(); ink.setPointerCapture(e.pointerId); drawing = true; lastPt = pt(e);
        ctx.globalCompositeOperation = pen === "eraser" ? "destination-out" : "source-over";
        ctx.globalAlpha = pen === "marker" ? .35 : 1; ctx.strokeStyle = penColor; ctx.lineCap = ctx.lineJoin = "round";
        ctx.lineWidth = pen === "marker" ? penWidth * 3.5 : pen === "eraser" ? penWidth * 4 : penWidth;
    });
    ink.addEventListener("pointermove", function (e) { if (!drawing) return; var p = pt(e); ctx.beginPath(); ctx.moveTo(lastPt[0], lastPt[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); lastPt = p; });
    ink.addEventListener("pointerup", function () {
        if (!drawing) return; drawing = false; ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
        if (!WB.mark()) return; sh().ink = ink.toDataURL("image/png"); WB.changed();
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && pen) setPen("off"); });

    // ------------------------------------------------------------ comments: tips and the side pane
    function when(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }); }
    WB.showTip = function (a, el) {
        var c = sh().comments[a]; el = el || WB.td(a); if (!c || !el) { tip.hidden = true; return; }
        tip.innerHTML = "<b>" + esc(c.by || "Comment") + "</b><small>" + esc(when(c.at)) + "</small><p>" + esc(c.text) + "</p>";
        var r = el.getBoundingClientRect(), w = work.getBoundingClientRect();
        tip.hidden = false; tip.style.left = Math.min(r.right - w.left + 6, w.width - 270) + "px"; tip.style.top = (r.top - w.top) + "px";
    };
    gridEl.addEventListener("mouseover", function (e) {
        var td = e.target.closest("td");
        if (td && td.classList.contains("has-cmt")) WB.showTip(td.getAttribute("data-addr"), td);
        else if (td && (sh().cells[td.getAttribute("data-addr")] || {}).link) { var r = td.getBoundingClientRect(), w = work.getBoundingClientRect(); tip.innerHTML = "<small>" + esc(sh().cells[td.getAttribute("data-addr")].link) + "</small><p>Ctrl+click to open the link.</p>"; tip.hidden = false; tip.style.left = (r.left - w.left) + "px"; tip.style.top = (r.bottom - w.top + 4) + "px"; }
        else tip.hidden = true;
    });
    gridEl.addEventListener("mouseleave", function () { tip.hidden = true; });
    WB.drawComments = function () {
        var pane = document.getElementById("commentsPane"); if (pane.hidden) return;
        var list = Object.keys(sh().comments).sort(function (x, y) { var a = E.parseAddr(x), b = E.parseAddr(y); return a.r - b.r || a.c - b.c; });
        document.getElementById("commentList").innerHTML = list.length ? list.map(function (a) {
            var c = sh().comments[a];
            return "<div class='wb-cmt" + (c.resolved ? " done" : "") + "' data-cmt='" + a + "'><header><span class='wb-cmt-at'>" + a + "</span><b>" + esc(c.by || "") + "</b><small>" + esc(when(c.at)) + "</small></header><p>" + esc(c.text) + "</p><footer>" +
                "<button type='button' data-cact='go'>Go to cell</button><button type='button' data-cact='edit'>Edit</button><button type='button' data-cact='resolve'>" + (c.resolved ? "Reopen" : "Resolve") + "</button><button type='button' data-cact='del'>Delete</button></footer></div>";
        }).join("") : "<p class='vk-muted' style='padding:12px'>No comments on this sheet. Select a cell and press New comment.</p>";
    };
    on("commentsPane", function () { var p = document.getElementById("commentsPane"); p.hidden = !p.hidden; WB.drawComments(); WB.toggles(); });
    document.getElementById("commentList").addEventListener("click", function (e) {
        var b = e.target.closest("[data-cact]"); if (!b) return;
        var a = b.closest("[data-cmt]").getAttribute("data-cmt"), p = E.parseAddr(a), act = b.getAttribute("data-cact");
        WB.select(p.c, p.r);
        if (act === "edit") VK.handlers.comment();
        else if (act === "del") VK.handlers.deleteComment();
        else if (act === "resolve") { if (!WB.mark()) return; sh().comments[a].resolved = !sh().comments[a].resolved; WB.commit(); WB.drawComments(); }
    });

    // ------------------------------------------------------------ filter buttons and list drop-downs
    var listBtn = document.createElement("button"); listBtn.type = "button"; listBtn.id = "listBtn"; listBtn.className = "wb-listbtn"; listBtn.hidden = true; listBtn.innerHTML = "<i class='fa fa-caret-down'></i>"; wrap.appendChild(listBtn);
    WB.onPaint = function () {
        var s = sh(), g = s.filter && E.parseRange(s.filter);
        if (g) for (var c = g.c1; c <= g.c2; c++) {
            var td = WB.td(E.addr(c, g.r1)); if (!td) continue;
            var active = (s.filterOut[c] || []).length > 0;
            td.insertAdjacentHTML("beforeend", "<button type='button' class='wb-fbtn-f" + (active ? " on" : "") + "' data-fcol='" + c + "' title='Filter and sort'><i class='fa fa-" + (active ? "filter" : "caret-down") + "'></i></button>");
        }
        drawObjects();
        if (!document.getElementById("commentsPane").hidden) WB.drawComments();
    };
    WB.onBuild = function () { sizeInk(); };
    /** The arrow button beside a cell with a list. */
    function placeListBtn() {
        var b = WB.frameBox({ c1: WB.cur().c, r1: WB.cur().r, c2: WB.cur().c, r2: WB.cur().r }); if (!b) return false;
        listBtn.hidden = false; WB.pinAt(listBtn, b.x + b.w, b.y - 1, b); listBtn.style.height = (b.h + 1) + "px"; return true;
    }
    WB.onReframe = function () { if (!listBtn.hidden) placeListBtn(); };
    WB.onSelect = function (a) {
        if (lCell && lCell !== a) closeList();
        var v = WB.ruleFor && WB.ruleFor(a);
        if (v && v.kind === "list" && !WB.isLocked(a)) {
            if (placeListBtn()) return;
        }
        listBtn.hidden = true;
    };
    listBtn.addEventListener("mousedown", function (e) { e.preventDefault(); e.stopPropagation(); });
    listBtn.addEventListener("click", function () { if (listPop.hidden) openList(); else closeList(); });

    // the drop-down itself: a search box, the choices, and edges that drag to make it bigger
    var LISTKEY = "vk-wb-list-size", LSTEP = 200, listPop = document.createElement("div"), lAll = [], lHits = [], lShown = 0, lAt = 0, lCell = null, lNow = "";
    listPop.id = "listPop"; listPop.className = "wb-list"; listPop.hidden = true;
    listPop.innerHTML = "<div class='wb-list-top'><i class='fa fa-search'></i><input type='text' placeholder='Search the list' aria-label='Search the list' autocomplete='off' spellcheck='false' /><small></small></div><div class='wb-list-items' role='listbox'></div>" +
        "<span class='wb-list-e' data-size='w'></span><span class='wb-list-s' data-size='h'></span><span class='wb-list-c' data-size='wh' title='Drag to make the list bigger'></span>";
    document.body.appendChild(listPop);
    var lIn = listPop.querySelector("input"), lBox = listPop.querySelector(".wb-list-items"), lNum = listPop.querySelector("small");
    function savedSize() { try { return JSON.parse(localStorage.getItem(LISTKEY)) || {}; } catch (x) { return {}; } }
    function closeList() { if (listPop.hidden) return; listPop.hidden = true; lIn.blur(); lCell = null; }
    function openList() {
        var a = WB.curAddr(), v = WB.ruleFor(a); if (!v || v.kind !== "list") return;
        hidePop();
        lAll = WB.choices(v, a); lCell = a; lNow = String((WB.cell(a) || {}).input || "").trim().toLowerCase();
        lIn.value = ""; listPop.hidden = false; listPop.style.height = "";
        filterList(true); placeList(); showAt();
        lIn.focus();
        if (lAll.loading) waitList(v, a, 0);
    }
    /** A large file is still bringing the list's cells: show them as soon as they come. */
    function waitList(v, a, n) {
        setTimeout(function () {
            if (listPop.hidden || lCell !== a) return;
            lAll = WB.choices(v, a);
            if (lAll.loading && n < 100) { waitList(v, a, n + 1); return; }
            filterList(!lIn.value); placeList(); showAt();
        }, 100);
    }
    function placeList() {
        var r = listBtn.getBoundingClientRect(), b = WB.boxOf({ c1: WB.cur().c, r1: WB.cur().r, c2: WB.cur().c, r2: WB.cur().r }), size = savedSize();
        var cw = b ? b.w : 100, left = Math.max(8, r.left - 1 - cw), below = innerHeight - r.bottom - 12, above = r.top - 12;
        var w = Math.min(size.w || Math.max(cw + 20, 260), innerWidth - 16);
        listPop.style.width = w + "px"; listPop.style.left = Math.max(8, Math.min(left, innerWidth - w - 8)) + "px";
        var need = Math.min(listPop.offsetHeight + lBox.scrollHeight - lBox.clientHeight, size.h || 320), up = below < Math.min(need, 220) && above > below;
        listPop.classList.toggle("up", up);
        listPop.style.top = up ? "auto" : (r.bottom + 2) + "px"; listPop.style.bottom = up ? (innerHeight - r.top + 2) + "px" : "auto";
        listPop.style.height = Math.max(110, Math.min(need, up ? above : below)) + "px";
    }
    function filterList(first) {
        var q = lIn.value.trim().toLowerCase(), starts = [], has = [];
        if (!q) lHits = lAll;
        else {
            lAll.forEach(function (x) { var i = x.text.toLowerCase().indexOf(q); if (i === 0) starts.push(x); else if (i > 0) has.push(x); });
            lHits = starts.concat(has);
        }
        lAt = 0;
        if (first && lNow) lHits.some(function (x, i) { if (isNow(x)) { lAt = i; return true; } return false; });
        lNum.textContent = q ? lHits.length + " of " + lAll.length : String(lAll.length);
        lShown = 0; lBox.innerHTML = lHits.length ? "" : "<p>" + (lAll.loading ? "Bringing in the list…" : lAll.length ? "Nothing in the list matches." : "This list is empty. If it depends on another cell, fill that one first.") + "</p>";
        moreList(lAt + LSTEP); lBox.scrollTop = 0; showAt();
    }
    function isNow(x) { return lNow !== "" && (x.text.toLowerCase() === lNow || x.input.trim().toLowerCase() === lNow); }
    function moreList(to) {
        var q = lIn.value.trim().toLowerCase(), html = "", end = Math.min(lHits.length, to);
        for (var i = lShown; i < end; i++) {
            var t = lHits[i].text, k = q ? t.toLowerCase().indexOf(q) : -1;
            html += "<button type='button' tabindex='-1' role='option' data-li='" + i + "' title='" + esc(t) + "'" + (isNow(lHits[i]) ? " class='on'" : "") + ">" + (k < 0 ? esc(t) : esc(t.slice(0, k)) + "<mark>" + esc(t.slice(k, k + q.length)) + "</mark>" + esc(t.slice(k + q.length))) + "</button>";
        }
        if (html) lBox.insertAdjacentHTML("beforeend", html);
        lShown = Math.max(lShown, end);
    }
    function showAt() {
        var old = lBox.querySelector(".at"); if (old) old.classList.remove("at");
        if (lAt >= lShown) moreList(lAt + LSTEP);
        var b = lBox.children[lAt]; if (!b || !lHits.length) return;
        b.classList.add("at");
        if (b.offsetTop < lBox.scrollTop) lBox.scrollTop = b.offsetTop; else if (b.offsetTop + b.offsetHeight > lBox.scrollTop + lBox.clientHeight) lBox.scrollTop = b.offsetTop + b.offsetHeight - lBox.clientHeight;
    }
    function pickList(i) {
        var x = lHits[i], a = lCell; if (!x || !a) return;
        closeList(); if (a !== WB.curAddr() || !WB.mark()) return;
        WB.setInput(a, x.input); WB.commit();
    }
    lIn.addEventListener("input", function () { filterList(false); });
    lIn.addEventListener("keydown", function (e) {
        var step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[e.key];
        if (e.altKey && e.key === "ArrowUp") { e.preventDefault(); closeList(); }
        else if (step) { e.preventDefault(); lAt = Math.max(0, Math.min(lHits.length - 1, lAt + step)); showAt(); }
        else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); pickList(lAt); }
        else if (e.key === "Tab") { e.preventDefault(); closeList(); }
        else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeList(); }
    });
    lBox.addEventListener("scroll", function () { if (lShown < lHits.length && lBox.scrollTop + lBox.clientHeight > lBox.scrollHeight - 300) moreList(lShown + LSTEP); });
    lBox.addEventListener("mousedown", function (e) { if (e.target !== lBox) e.preventDefault(); });
    lBox.addEventListener("click", function (e) { var b = e.target.closest("[data-li]"); if (b) pickList(+b.getAttribute("data-li")); });
    document.addEventListener("mousedown", function (e) { if (!listPop.hidden && !e.target.closest("#listPop") && !e.target.closest("#listBtn")) closeList(); });
    wrap.addEventListener("scroll", closeList);
    window.addEventListener("resize", closeList);
    listPop.addEventListener("pointerdown", function (e) {
        var how = e.target.getAttribute("data-size"); if (!how) return;
        e.preventDefault();
        var el = e.target, r = listPop.getBoundingClientRect(), up = listPop.classList.contains("up"), x0 = e.clientX, y0 = e.clientY, size = savedSize();
        el.setPointerCapture(e.pointerId); listPop.classList.add("sizing");
        function drag(m) {
            if (how.indexOf("w") >= 0) { size.w = Math.round(Math.max(180, Math.min(innerWidth - r.left - 8, r.width + m.clientX - x0))); listPop.style.width = size.w + "px"; }
            if (how.indexOf("h") >= 0) { size.h = Math.round(Math.max(110, Math.min(up ? r.bottom - 8 : innerHeight - r.top - 8, r.height + (up ? y0 - m.clientY : m.clientY - y0)))); listPop.style.height = size.h + "px"; }
            if (lBox.scrollHeight - lBox.clientHeight < 300) moreList(lShown + LSTEP);
        }
        function done() {
            el.removeEventListener("pointermove", drag); el.removeEventListener("pointerup", done); el.removeEventListener("pointercancel", done);
            listPop.classList.remove("sizing"); try { localStorage.setItem(LISTKEY, JSON.stringify(size)); } catch (x) { /* private window */ }
            lIn.focus();
        }
        el.addEventListener("pointermove", drag); el.addEventListener("pointerup", done); el.addEventListener("pointercancel", done);
    });
    // Alt+Down opens the list of the cell
    document.addEventListener("keydown", function (e) {
        if (!e.altKey || e.key !== "ArrowDown" || listBtn.hidden || !listPop.hidden || document.querySelector("dialog[open]") || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
        e.preventDefault(); openList();
    });
    gridEl.addEventListener("click", function (e) {
        var b = e.target.closest(".wb-fbtn-f"); if (!b) return;
        e.stopPropagation();
        openFilter(+b.getAttribute("data-fcol"), b.getBoundingClientRect());
    });
    var fcol = null;
    function openFilter(c, rect) {
        var s = sh(), g = E.parseRange(s.filter), out = s.filterOut[c] || [], seen = {}, vals = [];
        for (var r = g.r1 + 1; r <= g.r2; r++) { var a = E.addr(c, r), t = WB.show(WB.val(a), s.cells[a]); if (!(t in seen)) { seen[t] = 1; vals.push(t); } }
        vals.sort(function (x, y) { return x === "" ? 1 : y === "" ? -1 : x.localeCompare(y, undefined, { numeric: true }); });
        fcol = c;
        popAt(rect.left, rect.bottom + 2,
            "<button type='button' class='vk-rmi' data-fsort='1'><i class='fa fa-sort-alpha-asc'></i><span>Sort A to Z</span></button><button type='button' class='vk-rmi' data-fsort='-1'><i class='fa fa-sort-alpha-desc'></i><span>Sort Z to A</span></button><hr />" +
            "<input class='wb-fsearch' placeholder='Search' /><div class='wb-flist'><label class='wb-fall'><input type='checkbox' data-fall " + (out.length ? "" : "checked") + " /> (Select all)</label>" +
            vals.map(function (v) { return "<label><input type='checkbox' data-fval='" + esc(v) + "' " + (out.indexOf(v) >= 0 ? "" : "checked") + " /> " + (v === "" ? "<i>(Empty)</i>" : esc(v)) + "</label>"; }).join("") +
            "</div><div class='wb-fbtns'><button type='button' class='vk-btn vk-btn-light' data-fok>OK</button><button type='button' class='vk-btn vk-btn-light' data-fcancel>Cancel</button></div>", "filter");
        pop.querySelector(".wb-fsearch").addEventListener("input", function () { var q = this.value.toLowerCase(); pop.querySelectorAll("[data-fval]").forEach(function (i) { i.parentNode.hidden = q && i.getAttribute("data-fval").toLowerCase().indexOf(q) < 0; }); });
    }
    pop.addEventListener("change", function (e) { if (e.target.hasAttribute("data-fall")) pop.querySelectorAll("[data-fval]").forEach(function (i) { if (!i.parentNode.hidden) i.checked = e.target.checked; }); });
    pop.addEventListener("click", function (e) {
        if (pop.dataset.kind !== "filter") return;
        var s = sh(), g = E.parseRange(s.filter);
        if (e.target.closest("[data-fcancel]")) { hidePop(); return; }
        var so = e.target.closest("[data-fsort]");
        if (so) { hidePop(); if (!WB.may("sort") || !WB.openFor({ c1: g.c1, c2: g.c2, r1: g.r1 + 1, r2: WB.big ? g.r1 + 1 : g.r2 })) return; if (WB.bigSort) { WB.bigSort(g, fcol, so.getAttribute("data-fsort") === "-1"); return; } if (!WB.mark(sh().protected)) return; WB.sortRows(g, [{ c: fcol, dir: +so.getAttribute("data-fsort") }], true); WB.commit(true); return; }
        if (e.target.closest("[data-fok]")) {
            var out = []; pop.querySelectorAll("[data-fval]").forEach(function (i) { if (!i.checked) out.push(i.getAttribute("data-fval")); });
            hidePop(); if (!WB.may("autoFilter") || !WB.mark(sh().protected)) return;
            if (out.length) s.filterOut[fcol] = out; else delete s.filterOut[fcol];
            WB.commit(true);
            var hidden = Object.keys(WB._filtered).length; VK.toast(hidden ? hidden + " rows hidden by the filter." : "Showing every row.");
        }
    });

    // ------------------------------------------------------------ right-click menu
    function mi(cmd, icon, text, arg, hint) { return "<button type='button' class='vk-rmi' data-cmd='" + cmd + "'" + (arg != null ? " data-arg='" + arg + "'" : "") + "><i class='fa fa-" + icon + " fa-fw'></i><span>" + text + "</span>" + (hint ? "<small>" + hint + "</small>" : "") + "</button>"; }
    gridEl.addEventListener("contextmenu", function (e) {
        var td = e.target.closest("td"), th = e.target.closest("th");
        if (!td && !th) return;
        e.preventDefault();
        if (WB.editing()) WB.commitEdit(0, 0);
        var g = WB.range();
        if (td) { var p = E.parseAddr(td.getAttribute("data-addr")); if (!E.inRange(g, p.c, p.r)) WB.select(p.c, p.r); }
        var col = th && th.hasAttribute("data-col"), row = th && th.hasAttribute("data-row");
        if (col && !(g.r1 === 1 && g.r2 === sh().rows && E.inRange(g, +th.getAttribute("data-col"), 1))) { var c = +th.getAttribute("data-col"); WB.setRange({ c1: c, c2: c, r1: 1, r2: sh().rows }); }
        if (row && !(g.c1 === 0 && g.c2 === sh().cols - 1 && E.inRange(g, 0, +th.getAttribute("data-row")))) { var r = +th.getAttribute("data-row"); WB.setRange({ c1: 0, c2: sh().cols - 1, r1: r, r2: r }); }
        var html = mi("cut", "scissors", "Cut", null, "Ctrl+X") + mi("copy", "copy", "Copy", null, "Ctrl+C") + mi("paste", "clipboard", "Paste", null, "Ctrl+V") + mi("pasteValues", "hashtag", "Paste values only") + "<hr />";
        if (!row) html += mi("insertCols", "arrow-right", "Insert columns") + mi("deleteCols", "arrow-left", "Delete columns");
        if (!col) html += mi("insertRows", "arrow-down", "Insert rows") + mi("deleteRows", "arrow-up", "Delete rows");
        html += mi("clear", "eraser", "Clear contents", null, "Delete") + "<hr />";
        if (col) html += mi("colWidth", "arrows-h", "Column width…") + mi("autoCol", "arrows-h", "Fit column width") + mi("hideCols", "eye-slash", "Hide") + mi("unhideAll", "eye", "Show hidden");
        else if (row) html += mi("rowHeight", "arrows-v", "Row height…") + mi("hideRows", "eye-slash", "Hide") + mi("unhideAll", "eye", "Show hidden");
        else html += mi("sortAsc", "sort-alpha-asc", "Sort A to Z") + mi("sortDesc", "sort-alpha-desc", "Sort Z to A") + mi("filter", "filter", sh().filter ? "Remove filter" : "Filter") + "<hr />" +
            mi("comment", "comment-o", sh().comments[WB.curAddr()] ? "Edit comment" : "New comment") + mi("link", "link", "Link…", null, "Ctrl+K") + mi("validation", "check-circle-o", "Allowed values…") + mi("merge", "compress", "Merge and centre", "center");
        popAt(e.clientX, e.clientY, html, "menu");
    });

    // ------------------------------------------------------------ File (backstage)
    function bs(panel) {
        document.querySelectorAll("#wbFileDialog [data-bs]").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-bs") === panel); });
        document.querySelectorAll("#wbFileDialog [data-bs-panel]").forEach(function (p) { p.hidden = p.getAttribute("data-bs-panel") !== panel; });
        if (panel === "versions") versions();
        if (panel === "info") info();
    }
    document.querySelector("#wbFileDialog .vk-bs-nav").addEventListener("click", function (e) { var b = e.target.closest("[data-bs]"); if (b) bs(b.getAttribute("data-bs")); });
    on("fileMenu", function () { if (WB.editing()) WB.commitEdit(0, 0); document.getElementById("bsTitle").textContent = document.getElementById("docTitle").value || "Untitled"; bs("home"); WB.dlg("wbFileDialog"); });
    on("fileSave", function () {
        WB.snapshot(true);
        var p = VK.save(WB.content());
        if (p) p.then(function (res) { if (res && res.ok) { WB.close("wbFileDialog"); VK.toast("Saved on the server at " + res.savedAt + ".", "success"); } else VK.toast((res && res.error) || "Not saved. Check your connection and try again.", "error"); });
    });
    var fileExport = VK.handlers.fileExport;
    on("fileExport", function (a, b) { WB.close("wbFileDialog"); fileExport(a, b); });
    function token() { var t = document.querySelector('input[name="__RequestVerificationToken"]'); return t ? t.value : ""; }
    on("makeCopy", function () {
        var title = "Copy of " + (document.getElementById("docTitle").value || "Untitled"), o = JSON.parse(WB.content()); o.versions = [];
        fetch("/workbook/editor/save", { method: "POST", headers: { "Content-Type": "application/json", "RequestVerificationToken": token() }, body: JSON.stringify({ documentId: null, title: title, content: JSON.stringify(o) }) })
            .then(function (r) { return r.json(); })
            .then(function (res) { if (!res.ok) { VK.toast(res.error || "The copy couldn't be made.", "error"); return; } WB.close("wbFileDialog"); VK.toast(title + " is ready. It opens in a new tab.", "success"); window.open("/workbook/editor?id=" + res.id, "_blank"); })
            .catch(function () { VK.toast("The copy couldn't be made. Check your connection.", "error"); });
    });
    on("rename", function () { WB.close("wbFileDialog"); var t = document.getElementById("docTitle"); setTimeout(function () { t.focus(); t.select(); }, 120); });
    on("deleteFile", function () {
        var title = document.getElementById("docTitle").value || "this file";
        WB.close("wbFileDialog");
        WB.confirm("Delete " + title + "?", "It leaves your Recent files. Your admin can still bring it back.", "Delete", function () {
            var fd = new FormData(); fd.append("documentId", VK.docId); fd.append("title", title); fd.append("__RequestVerificationToken", token());
            fetch("/files/delete", { method: "POST", body: fd, headers: { "X-Requested-With": "XMLHttpRequest" }, credentials: "same-origin" })
                .then(function (r) { return r.json(); })
                .then(function (res) { VK.toast(res.message || (res.ok ? "Deleted." : "Not deleted."), res.ok ? "success" : "error"); if (res.ok) setTimeout(function () { location.href = "/"; }, 900); })
                .catch(function () { VK.toast("Not deleted. Check your connection.", "error"); });
        }, true);
    });
    function whenLong(iso) { var d = new Date(String(iso || "").replace(/Z+$/, "Z")); return isNaN(d) ? "" : d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }); }
    function versions() {
        var box = document.getElementById("versionList"), vs = WB.book.versions;
        if (!vs.length) { box.innerHTML = "<p class='vk-muted'>No earlier versions yet. Press Save now to keep one.</p>"; return; }
        box.innerHTML = vs.map(function (v, i) {
            var n = 0; try { JSON.parse(v.sheets).forEach(function (s) { n += Object.keys(s.cells || {}).length; }); } catch (e) { }
            return "<div class='vk-version'><i class='fa fa-clock-o'></i><span><b>" + esc(whenLong(v.at)) + "</b><small>" + esc(v.by || "") + " · " + n + " cells</small></span><button type='button' class='vk-btn vk-btn-light' data-restore='" + i + "'><i class='fa fa-undo'></i> Restore</button></div>";
        }).join("");
    }
    document.getElementById("versionList").addEventListener("click", function (e) {
        var b = e.target.closest("[data-restore]"); if (!b) return;
        var v = WB.book.versions[+b.getAttribute("data-restore")]; if (!v) return;
        WB.close("wbFileDialog");
        WB.confirm("Go back to this version?", "The workbook as it is now is kept in Versions first, so you can come back to it.", "Restore", function () {
            WB.snapshot(true); WB.mark(true);
            WB.book.sheets = JSON.parse(v.sheets).map(WB.norm); WB.si = 0; WB.build(); WB.changed();
            VK.toast("Restored the version from " + whenLong(v.at) + ".", "success");
        });
    });
    function info() {
        var el = document.getElementById("fileInfo"), size = new Blob([WB.content()]).size, b = WB.book, cells = 0, f = 0;
        b.sheets.forEach(function (s) { Object.keys(s.cells).forEach(function (a) { if (s.cells[a].input !== "") { cells++; if (String(s.cells[a].input)[0] === "=") f++; } }); });
        var row = function (k, v) { return "<dt>" + k + "</dt><dd>" + esc(v) + "</dd>"; };
        el.innerHTML = row("Owner", el.dataset.owner) + row("Created", whenLong(el.dataset.created)) + row("Last changed", whenLong(el.dataset.modified)) +
            row("Size", size > 1048576 ? (size / 1048576).toFixed(1) + " MB" : Math.ceil(size / 1024) + " KB") + row("Sheets", b.sheets.length) + row("Cells with data", cells) + row("Formulas", f) + row("Versions kept", b.versions.length);
    }
    function baseName() { return (document.getElementById("docTitle").value || "Untitled").replace(/[\\/:*?"<>|]+/g, " ").trim() || "Untitled"; }
    on("exportCsv", function () {
        var u = WB.used(), lines = [];
        for (var r = 1; r <= u.r2; r++) { var row = []; for (var c = 0; c <= u.c2; c++) { var a = E.addr(c, r), v = WB.val(a), t = typeof v === "number" && !(sh().cells[a] || {}).format ? String(v) : WB.show(v, sh().cells[a]); row.push(/[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t); } lines.push(row.join(",")); }
        VK.download(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }), baseName() + " - " + sh().name + ".csv");
        WB.close("wbFileDialog");
    });
    on("exportHtml", function () {
        var html = "<!DOCTYPE html><html><head><meta charset='utf-8'><title>" + esc(baseName()) + "</title><style>body{font:13px Inter,Arial,sans-serif;margin:24px;color:#1F2238}table{border-collapse:collapse}td{border:1px solid #DDE3E0;padding:3px 7px;white-space:nowrap}td.n{text-align:right}</style></head><body><h2>" + esc(baseName()) + " · " + esc(sh().name) + "</h2>" + tableHtml(WB.used(), { grid: true }) + "</body></html>";
        VK.download(new Blob([html], { type: "text/html" }), baseName() + ".html");
        WB.close("wbFileDialog");
    });

    // ------------------------------------------------------------ printing and page layout
    var PAPER = { A4: [21, 29.7], A3: [29.7, 42], A5: [14.8, 21], Letter: [21.59, 27.94], Legal: [21.59, 35.56] }, MARG = { normal: [1.9, 1.8], narrow: [1.3, 1.3], wide: [2.5, 2.5] }, CM = 37.8;
    function margOf(p) { var v = p.margins; if (v && typeof v === "object") return v; if (v === "last" && p.lastCustom) return p.lastCustom; var M = (WB.MARGINS && WB.MARGINS[v]) || null; if (M) return M; var o = MARG[v] || MARG.normal; return { t: o[0], b: o[0], l: o[1], r: o[1] }; }
    function printable() { var p = sh().page, sz = (WB.PAPERS && WB.PAPERS[p.size]) || PAPER[p.size] || PAPER.A4, m = margOf(p), w = sz[0], h = sz[1]; if (p.orientation === "landscape") { w = sz[1]; h = sz[0]; } var k = p.fit === "none" || !p.fit ? 100 / (p.scale || 100) : 1; return { w: (w - m.l - m.r) * CM * k, h: (h - m.t - m.b) * CM * k, pw: w, ph: h, m: m }; }
    WB.printable = printable;
    function tableHtml(g, o) {
        var s = sh(), ms = WB.merges(), covered = {}, span = {};
        ms.forEach(function (m) { span[E.addr(m.c1, m.r1)] = m; for (var r = m.r1; r <= m.r2; r++) for (var c = m.c1; c <= m.c2; c++) if (r !== m.r1 || c !== m.c1) covered[E.addr(c, r)] = 1; });
        var h = "<table class='wb-ptable" + (o.grid ? " grid" : "") + "'><colgroup>" + (o.heads ? "<col style='width:34px'>" : "");
        for (var c = g.c1; c <= g.c2; c++) if (!WB.colHidden(c)) h += "<col style='width:" + WB.colWidth(c) + "px'>";
        h += "</colgroup>";
        var ctx = WB.lookCtx();
        var rowHtml = function (r) {
            var brk = s.page && s.page.breaks && s.page.breaks.indexOf(r) >= 0;
            var x = "<tr" + (s.rowH[r] || brk ? " style='" + (s.rowH[r] ? "height:" + s.rowH[r] + "px;" : "") + (brk ? "break-before:page;page-break-before:always" : "") + "'" : "") + ">" + (o.heads ? "<th>" + r + "</th>" : "");
            for (var c2 = g.c1; c2 <= g.c2; c2++) {
                var a = E.addr(c2, r); if (covered[a] || WB.colHidden(c2)) continue;
                var m = span[a], lk = WB.look(a, ctx, !!m), st = WB.lookStyle(lk);
                x += "<td" + (m ? " colspan='" + (m.c2 - m.c1 + 1) + "' rowspan='" + (m.r2 - m.r1 + 1) + "'" : "") + (/\bnum\b/.test(lk.cls) ? " class='n'" : "") + " style=\"" + st.replace(/"/g, "'") + "\">" + (lk.html != null ? lk.html : esc(lk.text)) + "</td>";
            }
            return x + "</tr>";
        };
        var first = g.r1;
        if (o.heads) { h += "<thead><tr><th></th>"; for (c = g.c1; c <= g.c2; c++) if (!WB.colHidden(c)) h += "<th>" + E.colName(c) + "</th>"; h += "</tr>" + (o.repeat ? rowHtml(first) : "") + "</thead>"; }
        else if (o.repeat) h += "<thead>" + rowHtml(first) + "</thead>";
        h += "<tbody>";
        for (var r = o.repeat ? first + 1 : first; r <= g.r2; r++) if (!WB.rowHidden(r)) h += rowHtml(r);
        return h + "</tbody></table>";
    }
    on("print", function () {
        WB.close("wbFileDialog");
        if (WB.editing()) WB.commitEdit(0, 0);
        var s = sh(), p = s.page, g = (p.printArea && E.parseRange(p.printArea)) || WB.used();
        var area = document.getElementById("printArea"), pr = printable();
        area.innerHTML = "<div class='wb-pscale'>" + tableHtml(g, { grid: p.printGridlines, heads: p.printHeadings, repeat: p.repeatHeader }) + "</div>" +
            s.charts.map(function (ch) { return "<div class='wb-pchart'><h4>" + esc(ch.title || "") + "</h4>" + svgChart(ch, WB.si, ch.w, ch.h - 40) + "</div>"; }).join("");
        var tbl = area.querySelector("table"), scale = 1;
        area.hidden = false; document.body.classList.add("wb-printing");
        var tw = tbl.scrollWidth, th = tbl.scrollHeight;
        if (p.fit === "width" && tw > pr.w) scale = pr.w / tw;
        if (p.fit === "page") scale = Math.min(1, pr.w / tw, pr.h / th);
        if ((!p.fit || p.fit === "none") && p.scale && p.scale !== 100) scale = p.scale / 100;
        area.querySelector(".wb-pscale").style.zoom = scale;
        var st = document.getElementById("wbPageStyle") || document.head.appendChild(Object.assign(document.createElement("style"), { id: "wbPageStyle" }));
        st.textContent = "@page { size: " + pr.pw + "cm " + pr.ph + "cm; margin: " + pr.m.t + "cm " + pr.m.r + "cm " + pr.m.b + "cm " + pr.m.l + "cm; }";
        setTimeout(function () { window.print(); }, 200);
    });
    window.addEventListener("afterprint", function () { document.body.classList.remove("wb-printing"); document.getElementById("printArea").innerHTML = ""; });
    function page(key, v) { if (!WB.mark()) return; sh().page[key] = v; WB.changed(); WB.toggles(); pageBreaks(); }
    on("pageMargins", function (v) { page("margins", v); VK.toast("Margins: " + v + "."); });
    on("pageOrient", function (v) { page("orientation", v); VK.toast("Pages print " + v + "."); });
    on("pageSize", function (v) { page("size", v); VK.toast("Paper size: " + v + "."); });
    on("pageFit", function (v) { page("fit", v); });
    on("pageScale", function (v) { if (!WB.mark()) return; sh().page.scale = +v; sh().page.fit = "none"; WB.changed(); WB.toggles(); pageBreaks(); VK.toast("Prints at " + v + "%."); });
    on("pageBreak", function (how) {
        var p = sh().page, list = (p.breaks || []).slice(), r = WB.range().r1;
        if (how === "reset") { if (!list.length) { VK.toast("There are no page breaks you added.", "info"); return; } list = []; }
        else if (how === "remove") { if (list.indexOf(r) < 0) { VK.toast("Pick a cell in the row just below the break to remove it.", "info"); return; } list.splice(list.indexOf(r), 1); }
        else { if (r <= 1) { VK.toast("Pick a cell below row 1: the new page starts at that row.", "info"); return; } if (list.indexOf(r) < 0) list.push(r); list.sort(function (a, b) { return a - b; }); }
        if (!WB.mark()) return; p.breaks = list; WB.changed();
        if (!showBreaks) { showBreaks = true; WB.toggles(); }
        pageBreaks(); VK.toast(how === "insert" ? "A new printed page starts at row " + r + "." : how === "remove" ? "Page break removed." : "All page breaks you added are gone.", "success");
    });
    on("repeatHeader", function () { page("repeatHeader", !sh().page.repeatHeader); });
    on("printGrid", function () { page("printGridlines", !sh().page.printGridlines); });
    on("printHead", function () { page("printHeadings", !sh().page.printHeadings); });
    on("printArea", function (v) { if (v === "clear") { page("printArea", null); VK.toast("Print area cleared: the whole used part of the sheet prints."); return; } var g = WB.range(); page("printArea", E.rangeStr(g)); VK.toast("Only " + E.rangeStr(g) + " will print."); });
    // page-break lines (View › Page breaks)
    var showBreaks = false;
    function pageBreaks() {
        var box = document.getElementById("pbLines"); if (!box) return;
        if (!showBreaks) { box.innerHTML = ""; return; }
        var pr = printable(), u = (sh().page.printArea && E.parseRange(sh().page.printArea)) || WB.used(), x = 0, y = 0, h = "";
        var left = WB.boxOf({ c1: u.c1, r1: u.r1, c2: u.c1, r2: u.r1 }); if (!left) return;
        for (var c = u.c1; c <= u.c2 + 1; c++) { var w = WB.colWidth(c); if (x + w > pr.w && x > 0) { var b = WB.boxOf({ c1: c, r1: 1, c2: c, r2: 1 }); if (b) h += "<i class='wb-pb v' style='left:" + b.x + "px'></i>"; x = 0; } x += w; }
        var man = sh().page.breaks || [];
        man.forEach(function (r0) { h += "<i class='wb-pb h man' style='top:" + WB.rowTop(r0) + "px'></i>"; });
        for (var r = u.r1; r <= u.r2 + 1; r++) { if (WB.rowHidden(r)) continue; var rh = WB.rowHeight(r); if (man.indexOf(r) >= 0) { y = rh; continue; } if (y + rh > pr.h && y > 0) { h += "<i class='wb-pb h' style='top:" + WB.rowTop(r) + "px'></i>"; y = 0; } y += rh; }
        var end = WB.boxOf(u); if (end) h += "<i class='wb-pb area' style='left:" + end.x + "px;top:" + end.y + "px;width:" + end.w + "px;height:" + end.h + "px'></i>";
        box.innerHTML = h;
    }
    WB.pageBreaks = pageBreaks;
    on("viewMode", function (m) { showBreaks = m === "pages"; pageBreaks(); WB.toggles(); if (showBreaks) VK.toast("Dashed lines show where printed pages end (" + sh().page.size + ", " + sh().page.orientation + ")."); });

    // ------------------------------------------------------------ View tab
    on("gridlines", function () { if (!WB.mark(true)) return; sh().gridlines = !sh().gridlines; WB.commit(true); });
    on("headings", function () { if (!WB.mark(true)) return; sh().headings = !sh().headings; WB.commit(true); });
    var fbar = true; try { fbar = localStorage.getItem("vk-workbook-fbar") !== "0"; } catch (e) { }
    function applyFbar() { document.getElementById("formulaRow").hidden = !fbar; }
    on("formulaBar", function () { fbar = !fbar; try { localStorage.setItem("vk-workbook-fbar", fbar ? "1" : "0"); } catch (e) { } applyFbar(); WB.toggles(); });
    applyFbar();
    on("freeze", function (how) {
        if (!WB.mark(true)) return;
        var s = sh(), c = WB.cur();
        if (how === "none") { s.freezeRows = s.freezeCols = 0; }
        else if (how === "row") { s.freezeRows = 1; s.freezeCols = 0; }
        else if (how === "col") { s.freezeRows = 0; s.freezeCols = 1; }
        else { s.freezeRows = c.r - 1; s.freezeCols = c.c; if (!s.freezeRows && !s.freezeCols) { VK.toast("Pick a cell below and to the right of what should stay put (for example B2).", "info"); } }
        WB.commit(true);
        document.getElementById("scroll").scrollTop = 0;
    });
    on("zoomTo", function (v) { VK.setZoom(+v); });
    on("zoom100", function () { VK.setZoom(100); });
    on("zoomSel", function () {
        var b = WB.boxOf(WB.range()), sc = document.getElementById("scroll"); if (!b) return;
        var zz = Math.floor(Math.min((sc.clientWidth - 70) / b.w, (sc.clientHeight - 40) / b.h) * 10) * 10;
        VK.setZoom(Math.max(50, Math.min(200, zz)));
        setTimeout(function () { sc.scrollLeft = b.x * z() - 40; sc.scrollTop = b.y * z() - 30; }, 30);
    });
    on("focusMode", function () { document.body.classList.add("wb-focus"); VK.toast("Full screen. Press Esc to bring the ribbon back.", "info"); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && document.body.classList.contains("wb-focus") && !document.querySelector("dialog[open]")) document.body.classList.remove("wb-focus"); });
    var dark = false;
    try { var sv = localStorage.getItem("vk-workbook-dark"); dark = sv ? sv === "1" : localStorage.getItem("vk-theme") === "dark"; } catch (e) { }
    function applyDark() { document.body.classList.toggle("vk-dark", dark); document.documentElement.setAttribute("data-theme", dark ? "dark" : "light"); WB.setOn("darkMode", null, dark); if (WB.paint) WB.paint(); }
    on("darkMode", function () { dark = !dark; try { localStorage.setItem("vk-workbook-dark", dark ? "1" : "0"); } catch (e) { } applyDark(); WB.paint(); });
    applyDark();
    WB.moreToggles = function () {
        WB.setOn("viewMode", "normal", !showBreaks); WB.setOn("viewMode", "pages", showBreaks);
        WB.setOn("formulaBar", null, fbar); WB.setOn("darkMode", null, dark);
        WB.setOn("commentsPane", null, !document.getElementById("commentsPane").hidden);
    };

    // ------------------------------------------------------------ Share and Help
    function link() { return location.origin + "/workbook/editor?id=" + VK.docId; }
    on("copyLink", function () {
        var l = link();
        (navigator.clipboard ? navigator.clipboard.writeText(l) : Promise.reject()).then(function () { VK.toast("Link copied. People need access to open it.", "success"); })
            .catch(function () { WB.ask("Copy the link", "Link", l, function () { }); });
    });
    on("emailLink", function () { location.href = "mailto:?subject=" + encodeURIComponent(baseName()) + "&body=" + encodeURIComponent("Here is the workbook: " + link()); });
    on("shortcuts", function () { WB.dlg("shortcutDialog"); });
    on("about", function () { var d = document.getElementById("aboutDialog"); if (d && !d.open) d.showModal(); });

    // ------------------------------------------------------------ start
    window.addEventListener("resize", function () { WB.select(WB.cur().c, WB.cur().r, true, true); });
    WB.init();
    document.fonts && document.fonts.ready && document.fonts.ready.then(function () { WB.build(); });
})();

/* Save as PDF in Shashwat Reader: every sheet with data, as a printed table on A4 landscape pages. */
(function () {
    "use strict";
    var WB = window.WB, E = window.WBE; if (!WB || !E || !window.VK) return;
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    VK.pdfPages = function () {
        var PW = 842, PH = 595, M = 28, out = [];   // A4 landscape, points
        var host = document.createElement("div");
        host.style.cssText = "position:fixed;left:-40000px;top:0;background:#fff;padding:0;font:12px Inter,Arial,sans-serif;color:#1F2238;";
        document.body.appendChild(host);
        var chain = Promise.resolve();
        WB.book.sheets.forEach(function (s, si) {
            var u = WB.used(s); if (!u.any) return;
            chain = chain.then(function () {
                var html = "<div style='padding:14px 16px'><div style='font-weight:800;font-size:15px;margin:0 0 10px'>" + esc(s.name) + "</div><table style='border-collapse:collapse;table-layout:fixed'>";
                for (var r = u.r1; r <= u.r2; r++) {
                    if ((s.hiddenRows || []).indexOf(r) >= 0) continue;
                    html += "<tr>";
                    for (var c = u.c1; c <= u.c2; c++) {
                        if ((s.hiddenCols || []).indexOf(c) >= 0) continue;
                        var a = E.addr(c, r), cell = s.cells[a], v = cell ? WB.show(WB.val(a, si), cell) : "";
                        var st = "border:1px solid #D9DCE6;padding:4px 7px;height:20px;white-space:nowrap;overflow:hidden;max-width:" + ((s.colW && s.colW[c]) || 96) + "px;width:" + ((s.colW && s.colW[c]) || 96) + "px;";
                        if (cell) {
                            if (cell.bold) st += "font-weight:700;"; if (cell.italic) st += "font-style:italic;";
                            if (cell.fill) st += "background:" + esc(cell.fill) + ";"; if (cell.color) st += "color:" + esc(cell.color) + ";";
                            st += "text-align:" + (cell.align || (typeof WB.val(a, si) === "number" ? "right" : "left")) + ";";
                        }
                        html += "<td style='" + st + "'>" + esc(v) + "</td>";
                    }
                    html += "</tr>";
                }
                host.innerHTML = html + "</table></div>";
                return VK.html2canvas(host, { width: host.scrollWidth, height: host.scrollHeight }).then(function (big) {
                    // fit the table's width to the page (never larger than real size), then cut it into page-tall pieces
                    var k = Math.min(1, (PW - 2 * M) / (big.width / 2)), pxPerPt = big.width / (big.width / 2 * k);
                    var sliceH = (PH - 2 * M) * pxPerPt;
                    for (var y = 0; y < big.height - 4; y += sliceH) {
                        var c2 = document.createElement("canvas"); c2.width = Math.round(PW * 2); c2.height = Math.round(PH * 2);
                        var g = c2.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c2.width, c2.height);
                        var h = Math.min(sliceH, big.height - y), scale = 2 / pxPerPt;
                        g.drawImage(big, 0, Math.round(y), big.width, Math.round(h), M * 2, M * 2, big.width * scale, h * scale);
                        out.push({ canvas: c2, w: PW, h: PH });
                    }
                });
            });
        });
        return chain.then(function () { host.remove(); return out; }, function (e) { host.remove(); throw e; });
    };
})();
