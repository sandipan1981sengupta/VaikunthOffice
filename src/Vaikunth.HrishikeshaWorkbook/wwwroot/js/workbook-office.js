/* Hrishikesha Workbook · Office pack 1: contextual tabs (Chart Design, Chart Format, Table Design, Picture Format),
   a richer chart drawer (stacked, 100%, combo, radar, waterfall, funnel, histogram, treemap, bubble; titles, labels,
   trendlines, legends, styles and colour sets), Table Design options, more highlight rules (icon sets, coloured bars,
   colour scales, formula and date rules, unique values), custom number formats and the Format cells window (Ctrl+1).
   All designs and wording are our own. ES5 only. */
(function () {
    "use strict";
    var E = window.WBE, WB = window.WB, on = VK.on, H = E.h;
    var layer = document.getElementById("layer");
    function sh() { return WB.sh(); }
    function esc(s) { return WB.esc(s); }
    function uid(p) { return p + Math.random().toString(36).slice(2, 9); }
    function mix(a, b, t) { return WB.mixColor(a, b, t); }
    function hex(c) { var m = /rgb\((\d+),(\d+),(\d+)\)/.exec(c); return m ? "#" + [m[1], m[2], m[3]].map(function (x) { return ("0" + (+x).toString(16)).slice(-2); }).join("") : c; }

    // ------------------------------------------------------------ one general window for this pack (title, body and OK change per use)
    var xOk = null;
    WB.panel = function (title, icon, html, okText, fn, width) {
        var d = document.getElementById("wbxDialog"); if (!d) return;
        document.getElementById("wbxTitle").textContent = title;
        var ic = d.querySelector(".vk-dialog-ic i"); if (ic) ic.className = "fa fa-" + (icon || "cog");
        var sm = d.querySelector(".vk-dlg-side-mark"); if (sm) sm.className = "vk-dlg-side-mark fa fa-" + (icon || "cog");
        document.getElementById("wbxBody").innerHTML = html;
        var ok = d.querySelector('[data-cmd="wbxOk"]'); if (ok) { ok.hidden = !okText; ok.textContent = okText || "OK"; }
        d.style.width = "min(calc(" + (width || "560px") + " + 232px), calc(100vw - 32px))";
        xOk = fn; if (!d.open) d.showModal();
        return document.getElementById("wbxBody");
    };
    on("wbxOk", function () { var f = xOk; if (f && f(document.getElementById("wbxBody")) === false) return; WB.close("wbxDialog"); });
    WB.fval = function (id) { var e = document.getElementById(id); return e ? (e.type === "checkbox" ? e.checked : e.value) : ""; };

    // ------------------------------------------------------------ contextual tabs
    WB.ctxTabs = {
        "chart-design": function () { var o = selObj(); return o && o.kind === "chart"; },
        "chart-format": function () { var o = selObj(); return o && o.kind === "chart"; },
        "picture-format": function () { var o = selObj(); return o && o.kind === "image"; },
        "table-design": function () { if (selObj()) return false; var c = WB.cur(); return !!WB.tableAt(c.c, c.r); }
    };
    function selObj() {
        var id = layer.getAttribute("data-sel"); if (!id) return null; var s = sh(), o;
        if ((o = s.charts.filter(function (x) { return x.id === id; })[0])) return { kind: "chart", o: o };
        if ((o = s.images.filter(function (x) { return x.id === id; })[0])) return { kind: "image", o: o };
        o = WB.objById(id); return o ? { kind: o.kind || "shape", o: o } : null;
    }
    WB.selObj = selObj;
    function refreshTabs() {
        Object.keys(WB.ctxTabs).forEach(function (k) {
            var t = document.querySelector('.vk-ribbon-tab[data-tab="' + k + '"]'); if (!t) return;
            var show = !!WB.ctxTabs[k](); t.hidden = !show; t.classList.add("vk-ctx-tab");
            if (!show && t.classList.contains("active")) { var h = document.querySelector('.vk-ribbon-tab[data-tab="home"]'); if (h) h.click(); }
        });
        var o = selObj(); if (o && o.kind === "chart") syncChartTab(o.o);
        var c = WB.cur(), t2 = !o && WB.tableAt(c.c, c.r); if (t2) syncTableTab(t2);
    }
    WB.refreshTabs = refreshTabs;
    new MutationObserver(refreshTabs).observe(layer, { attributes: true, attributeFilter: ["data-sel"] });
    var sel0 = WB.onSelect; WB.onSelect = function (a, g) { if (sel0) sel0(a, g); refreshTabs(); spillBox(); };
    setTimeout(refreshTabs, 0);

    // ------------------------------------------------------------ spill outline: a dashed box round a formula's spilled answer
    var spillEl = document.createElement("div"); spillEl.className = "wb-spillbox"; spillEl.hidden = true; document.getElementById("sheetWrap").appendChild(spillEl);
    function spillBox() {
        var c = WB.cur(), sp = E.spillAnchor && E.spillAnchor(WB.si, E.addr(c.c, c.r));
        if (!sp) { spillEl.hidden = true; return; }
        var b = WB.boxOf({ c1: sp.c, r1: sp.r, c2: sp.c + sp.cols - 1, r2: sp.r + sp.rows - 1 });
        if (!b) { spillEl.hidden = true; return; }
        spillEl.hidden = false; spillEl.style.left = b.x + "px"; spillEl.style.top = b.y + "px"; spillEl.style.width = b.w + "px"; spillEl.style.height = b.h + "px";
    }

    // ------------------------------------------------------------ charts: palettes and styles
    var PALS = {
        "Vaikunth": ["#115C45", "#E8B04B", "#1F56B8", "#C24A1C", "#5B2A86", "#14A3A0", "#B0306E", "#7A7E99"],
        "Monsoon": ["#1F56B8", "#14A3A0", "#5B8DEF", "#7FD1C7", "#264C8C", "#9FB8E8", "#0E6F6C", "#BFD9FF"],
        "Marigold": ["#E8B04B", "#C24A1C", "#F28C28", "#8E1B3A", "#F6CF7A", "#B85C00", "#FFE2A6", "#6E2B12"],
        "Lotus": ["#B0306E", "#E46FA3", "#5B2A86", "#F6A6C8", "#8E1B3A", "#C79BE8", "#FFD3E5", "#3E1B5E"],
        "Forest": ["#115C45", "#2E9E5B", "#7CC47F", "#0B3D2E", "#A8D5A2", "#4F7942", "#D2EBC9", "#1D6E4A"],
        "Peacock": ["#0E6F6C", "#1F56B8", "#5B2A86", "#14A3A0", "#2E9E5B", "#E8B04B", "#86E3D9", "#283593"],
        "Sunset": ["#F94144", "#F3722C", "#F8961E", "#F9C74F", "#90BE6D", "#43AA8B", "#577590", "#277DA1"],
        "Slate": ["#1F2238", "#3B3F5C", "#5F6380", "#7A7E99", "#9EA2BA", "#BFC2D4", "#DADCE8", "#11131F"],
        "Ocean mono": ["#0B3C7A", "#1F56B8", "#3A73D4", "#5B8DEF", "#86AEF5", "#B3CCF9", "#D7E4FC", "#06264F"],
        "Leaf mono": ["#0B3D2E", "#115C45", "#1D7A5C", "#2E9E5B", "#5DB77E", "#91D1A6", "#C6E9D1", "#06261C"],
        "Saffron mono": ["#7A3A06", "#B85C00", "#D9771F", "#F28C28", "#F6AE63", "#F9CB9A", "#FCE5CD", "#4D2404"],
        "Rose mono": ["#5E0F2E", "#8E1B3A", "#B0306E", "#CF5A8E", "#E58DB3", "#F2BCD3", "#FAE0EB", "#3A0820"]
    };
    WB.CHART_PALS = PALS;
    var STYLES = [
        { n: "Clean", bg: "", r: 0 }, { n: "Soft card", bg: "#F7F8FC", r: 14 }, { n: "Night", bg: "#1B1E2E", dark: 1, r: 10 }, { n: "Tinted", tint: .92, r: 12 },
        { n: "Glass", glass: 1, r: 16 }, { n: "Bold bars", thick: 1, r: 6 }, { n: "Outline", outline: 1, r: 8 }, { n: "Gradient", grad: 1, r: 14 },
        { n: "Paper", bg: "#FFFDF6", r: 4, serif: 1 }, { n: "Ink", bg: "#0F172A", dark: 1, r: 14, grad: 1 }, { n: "Minimal", bg: "", r: 0, nogrid: 1 }, { n: "Ribbon", tint: .85, r: 18, thick: 1 }
    ];
    WB.CHART_STYLES = STYLES;
    function palOf(ch) { var p = (PALS[ch.palette] || PALS.Vaikunth).slice(); if (ch.colors) Object.keys(ch.colors).forEach(function (k) { p[+k] = ch.colors[k]; }); return p; }

    // ------------------------------------------------------------ chart data with row/column switch
    function data(ch, si) {
        var d = WB.chartData(ch, ch.srcSheet != null ? ch.srcSheet : si); if (!d) return null;
        if (ch.byRow && d.series.length) {
            var labels = d.series.map(function (s) { return s.name; }), series = d.labels.map(function (l, i) { return { name: l, values: d.series.map(function (s) { return s.values[i]; }) }; });
            d = { labels: labels, series: series, xs: null };
        }
        return d;
    }
    var nice = function (a, b) { return WB.niceScale(a, b); }, short = function (v) { return WB.shortNum(v); };
    var BASIC = { column: 1, bar: 1, line: 1, area: 1, pie: 1, doughnut: 1, scatter: 1 };
    WB.CHART_TYPES = [
        ["column", "Clustered column", "bar-chart"], ["colStack", "Stacked column", "bar-chart"], ["colPct", "100% stacked column", "bar-chart"],
        ["bar", "Clustered bar", "align-left"], ["barStack", "Stacked bar", "align-left"], ["barPct", "100% stacked bar", "align-left"],
        ["line", "Line with markers", "line-chart"], ["lineSmooth", "Smooth line", "line-chart"], ["area", "Area", "area-chart"], ["areaStack", "Stacked area", "area-chart"],
        ["pie", "Pie", "pie-chart"], ["doughnut", "Doughnut", "circle-o-notch"], ["scatter", "Scatter", "braille"], ["bubble", "Bubble", "circle-thin"],
        ["combo", "Column and line", "signal"], ["radar", "Radar", "asterisk"], ["waterfall", "Waterfall", "sort-amount-desc"], ["funnel", "Funnel", "filter"],
        ["histogram", "Histogram", "bar-chart"], ["treemap", "Tree map", "th-large"],
        ["column3d", "3-D clustered column", "bar-chart"], ["colStack3d", "3-D stacked column", "bar-chart"], ["colPct3d", "3-D 100% stacked column", "bar-chart"],
        ["bar3d", "3-D clustered bar", "align-left"], ["barStack3d", "3-D stacked bar", "align-left"], ["barPct3d", "3-D 100% stacked bar", "align-left"],
        ["linePlain", "Line", "line-chart"], ["lineStack", "Stacked line", "line-chart"], ["linePct", "100% stacked line", "line-chart"], ["areaPct", "100% stacked area", "area-chart"],
        ["pie3d", "3-D pie", "pie-chart"], ["pieExplode", "Exploded pie", "pie-chart"],
        ["scatterLineMk", "Scatter with straight lines and markers", "braille"], ["scatterLine", "Scatter with straight lines", "braille"], ["scatterSmoothMk", "Scatter with smooth lines and markers", "braille"], ["scatterSmooth", "Scatter with smooth lines", "braille"]
    ];

    function svg2(ch, si, W, H) {
        var d = data(ch, si), st = STYLES[(ch.style || 1) - 1] || STYLES[0], pal = palOf(ch), t = ch.type;
        // subtypes from the Insert galleries: 3-D bars and pies, plain or stacked lines, exploded pie, scatter with lines
        var d3 = /3d$/.test(t); if (d3) t = t.slice(0, -2);
        var explodeAll = t === "pieExplode", noMark = t === "linePlain" || t === "scatterLine" || t === "scatterSmooth", joinPts = /^scatter(Line|Smooth|LineMk|SmoothMk)$/.test(t), smoothPts = /^scatterSmooth/.test(t);
        if (t === "pieExplode") t = "pie"; if (/^scatter./.test(t)) t = "scatter";
        var lineKind = /^(line|area)/.test(t), stackLine = t === "areaStack" || t === "lineStack" || t === "linePct" || t === "areaPct";
        if (!d || !d.series.length) return "<p class='wb-chart-empty'>Select a label column and number columns, then pick a chart.</p>";
        var dark = st.dark || (!st.bg && !st.tint && !st.glass && document.documentElement.getAttribute("data-theme") === "dark");
        var ink = dark ? "#E6E8F5" : "#3B3F5C", grid0 = dark ? "rgba(255,255,255,.12)" : "rgba(31,34,56,.10)", bgc = ch.bgFill || st.bg || (st.tint ? mix(pal[0], "#FFFFFF", st.tint) : "");
        var fs = ch.fontSize || 11, ff = st.serif ? "Georgia, serif" : "Inter, sans-serif";
        var s = "<svg viewBox='0 0 " + W + " " + H + "' width='" + W + "' height='" + H + "' class='wb-svg wb-svg2' style='font:" + fs + "px " + ff + ";fill:" + ink + "'>";
        var defs = "<defs>" + pal.map(function (c, i) { return "<linearGradient id='g" + ch.id + i + "' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='" + hex(mix(c, "#FFFFFF", .25)) + "'/><stop offset='1' stop-color='" + c + "'/></linearGradient>"; }).join("") + "</defs>";
        s += defs;
        if (bgc || st.glass) s += "<rect width='" + W + "' height='" + H + "' rx='" + (st.r || 0) + "' fill='" + (st.glass ? "rgba(255,255,255,.55)" : bgc) + "'" + (st.outline ? " stroke='" + pal[0] + "' stroke-width='1.5'" : "") + "/>";
        else if (st.outline) s += "<rect x='1' y='1' width='" + (W - 2) + "' height='" + (H - 2) + "' rx='" + st.r + "' fill='none' stroke='" + pal[0] + "' stroke-width='1.5'/>";
        function fillOf(i) { return st.grad ? "url(#g" + ch.id + (i % pal.length) + ")" : pal[i % pal.length]; }
        var legendPos = ch.legend === false ? "none" : (ch.legendPos || "bottom");
        var pieLike = t === "pie" || t === "doughnut" || t === "funnel" || t === "treemap";
        var items = pieLike || t === "waterfall" ? d.labels.map(function (l, i) { return { name: l, col: pal[i % pal.length] }; }) : d.series.map(function (x, i) { return { name: x.name, col: pal[i % pal.length] }; });
        if (t === "waterfall" || t === "histogram" || (!pieLike && d.series.length < 2)) legendPos = ch.legendPos && ch.legend !== false && t !== "waterfall" && t !== "histogram" ? legendPos : "none";
        var top = 10, bottom = 10, left = 10, right = 10;
        if (ch.showTitle) top += fs + 14;
        if (legendPos === "bottom") bottom += 22; if (legendPos === "top") top += 22; if (legendPos === "right") right += 120; if (legendPos === "left") left += 120;
        if (ch.showTitle) s += "<text x='" + W / 2 + "' y='" + (fs + 10) + "' text-anchor='middle' style='font-size:" + (fs + 5) + "px;font-weight:700'>" + esc(ch.title || "Chart") + "</text>";
        s += legendSvg(items, legendPos, W, H, top, fs);
        var X = left, Y = top, PW = W - left - right, PH = H - top - bottom;
        var lbl = function (x, y, v, anchor) { return ch.labels ? "<text x='" + x + "' y='" + y + "' text-anchor='" + (anchor || "middle") + "' style='font-size:" + (fs - 1) + "px;font-weight:600'>" + esc(short(v)) + "</text>" : ""; };

        if (t === "pie" || t === "doughnut") {
            var vals = d.series[0].values.map(function (x) { return Math.max(0, x || 0); }), tot = vals.reduce(function (a, b) { return a + b; }, 0) || 1;
            var cx = X + PW / 2, cy = Y + PH / 2, R = Math.max(10, Math.min(PW, PH) / 2 - 6), a0 = -Math.PI / 2;
            if (d3) {   // a tilted pie with a rim
                var sy = .55, depth = Math.max(8, R * .16), Rx = Math.min(PW / 2 - 8, R * 1.25), Ry = Rx * sy; cy = Y + (PH - depth) / 2; var b0 = -Math.PI / 2, rim = "", top3 = "";
                vals.forEach(function (x, i) {
                    var b1 = b0 + x / tot * Math.PI * 2, lg = b1 - b0 > Math.PI ? 1 : 0, col = pal[i % pal.length], dk = hex(mix(col, "#000000", .28));
                    var p0x = cx + Rx * Math.cos(b0), p0y = cy + Ry * Math.sin(b0), p1x = cx + Rx * Math.cos(b1), p1y = cy + Ry * Math.sin(b1);
                    // the front rim: only the part of the slice facing us (angles 0..π)
                    var f0 = Math.max(b0, 0), f1 = Math.min(b1, Math.PI); if (b1 > 2 * Math.PI) { f0 = Math.max(b0, 2 * Math.PI); f1 = Math.min(b1, 3 * Math.PI); }
                    if (f1 > f0) { var q0x = cx + Rx * Math.cos(f0), q0y = cy + Ry * Math.sin(f0), q1x = cx + Rx * Math.cos(f1), q1y = cy + Ry * Math.sin(f1); rim += "<path d='M" + q0x + "," + q0y + " A" + Rx + "," + Ry + " 0 0 1 " + q1x + "," + q1y + " L" + q1x + "," + (q1y + depth) + " A" + Rx + "," + Ry + " 0 0 0 " + q0x + "," + (q0y + depth) + " Z' fill='" + dk + "'/>"; }
                    if (x > 0) top3 += x / tot > .9999 ? "<ellipse cx='" + cx + "' cy='" + cy + "' rx='" + Rx + "' ry='" + Ry + "' fill='" + col + "'/>" : "<path d='M" + cx + "," + cy + " L" + p0x + "," + p0y + " A" + Rx + "," + Ry + " 0 " + lg + " 1 " + p1x + "," + p1y + " Z' fill='" + col + "' stroke='" + (bgc || "#fff") + "' stroke-width='1.5'><title>" + esc(d.labels[i] + ": " + x) + "</title></path>";
                    var md = (b0 + b1) / 2, pc = Math.round(x / tot * 100);
                    if (pc >= 4 || ch.labels) top3 += "<text x='" + (cx + Rx * .62 * Math.cos(md)) + "' y='" + (cy + Ry * .62 * Math.sin(md) + 4) + "' text-anchor='middle' style='fill:#fff;font-weight:700'>" + (ch.labels ? esc(short(x)) + " · " : "") + pc + "%</text>";
                    b0 = b1;
                });
                return s + rim + top3 + "</svg>";
            }
            vals.forEach(function (x, i) {
                var a1 = a0 + x / tot * Math.PI * 2, large = a1 - a0 > Math.PI ? 1 : 0, mid = (a0 + a1) / 2, ex = (ch.explode && i === 0) || explodeAll ? 10 : 0, ox = Math.cos(mid) * ex, oy = Math.sin(mid) * ex;
                if (x / tot > .9999) s += "<circle cx='" + cx + "' cy='" + cy + "' r='" + R + "' fill='" + fillOf(i) + "'/>";
                else if (x > 0) s += "<path d='M" + (cx + ox) + "," + (cy + oy) + " L" + (cx + ox + R * Math.cos(a0)) + "," + (cy + oy + R * Math.sin(a0)) + " A" + R + "," + R + " 0 " + large + " 1 " + (cx + ox + R * Math.cos(a1)) + "," + (cy + oy + R * Math.sin(a1)) + " Z' fill='" + fillOf(i) + "' stroke='" + (bgc || "#fff") + "' stroke-width='2'><title>" + esc(d.labels[i] + ": " + x) + "</title></path>";
                var pct = Math.round(x / tot * 100);
                if (pct >= 4 || ch.labels) s += "<text x='" + (cx + ox + R * .7 * Math.cos(mid)) + "' y='" + (cy + oy + R * .7 * Math.sin(mid) + 4) + "' text-anchor='middle' style='fill:#fff;font-weight:700'>" + (ch.labels ? esc(short(x)) + " · " : "") + pct + "%</text>";
                a0 = a1;
            });
            if (t === "doughnut") s += "<circle cx='" + cx + "' cy='" + cy + "' r='" + R * .55 + "' fill='" + (bgc || "var(--wb-chart-bg,#fff)") + "'/><text x='" + cx + "' y='" + (cy + 6) + "' text-anchor='middle' style='font-size:" + (fs + 6) + "px;font-weight:800'>" + esc(short(tot)) + "</text>";
            return s + "</svg>";
        }
        if (t === "funnel") {
            var fv = d.series[0].values.map(function (x) { return Math.max(0, x || 0); }), mx = Math.max.apply(null, fv) || 1, bh = PH / fv.length;
            fv.forEach(function (v, i) { var w = v / mx * PW * .9, x0 = X + (PW - w) / 2; s += "<rect x='" + x0 + "' y='" + (Y + i * bh + 2) + "' width='" + w + "' height='" + (bh - 4) + "' rx='4' fill='" + fillOf(i) + "'><title>" + esc(d.labels[i] + ": " + v) + "</title></rect><text x='" + (X + PW / 2) + "' y='" + (Y + i * bh + bh / 2 + 4) + "' text-anchor='middle' style='fill:#fff;font-weight:700'>" + esc(d.labels[i].slice(0, 16)) + " · " + esc(short(v)) + "</text>"; });
            return s + "</svg>";
        }
        if (t === "treemap") {
            var tv = d.series[0].values.map(function (x, i) { return { v: Math.max(0, x || 0), i: i }; }).filter(function (o) { return o.v > 0; }).sort(function (a, b) { return b.v - a.v; });
            (function lay(list, x, y, w, h) {
                if (!list.length) return;
                if (list.length === 1) { var o = list[0]; s += "<rect x='" + (x + 1) + "' y='" + (y + 1) + "' width='" + Math.max(0, w - 2) + "' height='" + Math.max(0, h - 2) + "' rx='4' fill='" + fillOf(o.i) + "'><title>" + esc(d.labels[o.i] + ": " + o.v) + "</title></rect>" + (w > 50 && h > 26 ? "<text x='" + (x + 7) + "' y='" + (y + 17) + "' style='fill:#fff;font-weight:700'>" + esc(d.labels[o.i].slice(0, Math.floor(w / 7))) + "</text><text x='" + (x + 7) + "' y='" + (y + 32) + "' style='fill:#fff'>" + esc(short(o.v)) + "</text>" : ""); return; }
                var tot2 = list.reduce(function (a, o) { return a + o.v; }, 0), acc = 0, k = 0;
                while (k < list.length - 1 && acc + list[k].v < tot2 / 2) acc += list[k++].v; if (!k) { acc = list[0].v; k = 1; }
                var f = acc / tot2;
                if (w >= h) { lay(list.slice(0, k), x, y, w * f, h); lay(list.slice(k), x + w * f, y, w * (1 - f), h); }
                else { lay(list.slice(0, k), x, y, w, h * f); lay(list.slice(k), x, y + h * f, w, h * (1 - f)); }
            })(tv, X, Y, PW, PH);
            return s + "</svg>";
        }
        if (t === "radar") {
            var all = []; d.series.forEach(function (x) { x.values.forEach(function (v) { if (v != null) all.push(v); }); });
            var rmax = Math.max.apply(null, all.concat([1])), n = d.labels.length, rcx = X + PW / 2, rcy = Y + PH / 2, RR = Math.min(PW, PH) / 2 - 18;
            for (var ring = 1; ring <= 4; ring++) { var pts0 = []; for (var k2 = 0; k2 < n; k2++) { var an = -Math.PI / 2 + k2 * 2 * Math.PI / n; pts0.push((rcx + RR * ring / 4 * Math.cos(an)) + "," + (rcy + RR * ring / 4 * Math.sin(an))); } s += "<polygon points='" + pts0.join(" ") + "' fill='none' stroke='" + grid0 + "'/>"; }
            d.labels.forEach(function (l, k3) { var an = -Math.PI / 2 + k3 * 2 * Math.PI / n; s += "<line x1='" + rcx + "' y1='" + rcy + "' x2='" + (rcx + RR * Math.cos(an)) + "' y2='" + (rcy + RR * Math.sin(an)) + "' stroke='" + grid0 + "'/><text x='" + (rcx + (RR + 10) * Math.cos(an)) + "' y='" + (rcy + (RR + 10) * Math.sin(an) + 4) + "' text-anchor='middle'>" + esc(l.slice(0, 12)) + "</text>"; });
            d.series.forEach(function (se, k4) { var pts = se.values.map(function (v, k5) { var an = -Math.PI / 2 + k5 * 2 * Math.PI / n, rr = (v || 0) / rmax * RR; return (rcx + rr * Math.cos(an)) + "," + (rcy + rr * Math.sin(an)); }); s += "<polygon points='" + pts.join(" ") + "' fill='" + pal[k4 % pal.length] + "' fill-opacity='.2' stroke='" + pal[k4 % pal.length] + "' stroke-width='2'/>"; });
            return s + "</svg>";
        }
        // ---- axis charts
        var series = d.series, labels = d.labels, cat = labels.length;
        if (t === "histogram") {
            var raw = []; series.forEach(function (x) { x.values.forEach(function (v) { if (v != null) raw.push(v); }); });
            var lo = Math.min.apply(null, raw), hi = Math.max.apply(null, raw), bins = ch.bins || Math.max(3, Math.min(12, Math.ceil(Math.sqrt(raw.length)))), bw0 = (hi - lo) / bins || 1, cnt = [];
            for (var b = 0; b < bins; b++) cnt.push(0); raw.forEach(function (v) { cnt[Math.min(bins - 1, Math.floor((v - lo) / bw0))]++; });
            labels = cnt.map(function (_, i) { return short(lo + i * bw0) + "–" + short(lo + (i + 1) * bw0); }); series = [{ name: "Count", values: cnt }]; cat = bins;
        }
        var horiz = /^bar/.test(t), stack = /Stack$|Pct$/.test(t), pct = /Pct$/.test(t);
        var vals2 = series.map(function (x) { return x.values.map(function (v) { return v == null ? 0 : v; }); });
        if (pct) { for (var i = 0; i < cat; i++) { var tt = 0; vals2.forEach(function (v) { tt += Math.abs(v[i]); }); vals2.forEach(function (v) { v[i] = tt ? v[i] / tt : 0; }); } }
        var mn = 0, mxv = 0, wfCum = [];
        if (t === "waterfall") { var run = 0; vals2[0].forEach(function (v, i) { wfCum.push([run, run + v]); run += v; mn = Math.min(mn, run, run - v); mxv = Math.max(mxv, run, run - v); }); }
        else if (stack) { for (i = 0; i < cat; i++) { var pos = 0, neg = 0; vals2.forEach(function (v) { if (v[i] >= 0) pos += v[i]; else neg += v[i]; }); mxv = Math.max(mxv, pos); mn = Math.min(mn, neg); } }
        else vals2.forEach(function (v) { v.forEach(function (x) { mn = Math.min(mn, x); mxv = Math.max(mxv, x); }); });
        if (t === "scatter" || t === "bubble") { mn = Math.min.apply(null, vals2[0].concat([0])); mxv = Math.max.apply(null, vals2[0]); }
        var n2 = nice(mn, mxv); if (pct) n2 = { lo: 0, hi: 1, ticks: [0, .25, .5, .75, 1] };
        var L = (horiz ? Math.min(110, 14 + Math.max.apply(null, labels.map(function (l) { return String(l).length; })) * 6.2) : 46) + (ch.axisTitles ? 16 : 0), B2 = (horiz ? 22 : 26) + (ch.axisTitles ? 16 : 0);
        var px = X + L, py = Y + 4, pw = PW - L - 6, ph = PH - B2 - 4;
        var P = function (v) { return (v - n2.lo) / (n2.hi - n2.lo); };
        if (!st.nogrid && ch.gridlines !== false) n2.ticks.forEach(function (tk) { if (horiz) { var gx = px + P(tk) * pw; s += "<line x1='" + gx + "' x2='" + gx + "' y1='" + py + "' y2='" + (py + ph) + "' stroke='" + grid0 + "'/>"; } else { var gy = py + ph - P(tk) * ph; s += "<line x1='" + px + "' x2='" + (px + pw) + "' y1='" + gy + "' y2='" + gy + "' stroke='" + grid0 + "'/>"; } });
        n2.ticks.forEach(function (tk) { var txt = pct ? Math.round(tk * 100) + "%" : short(tk); if (horiz) s += "<text x='" + (px + P(tk) * pw) + "' y='" + (py + ph + 14) + "' text-anchor='middle'>" + txt + "</text>"; else s += "<text x='" + (px - 6) + "' y='" + (py + ph - P(tk) * ph + 4) + "' text-anchor='end'>" + txt + "</text>"; });
        if (ch.axisTitles) {
            s += "<text x='" + (px + pw / 2) + "' y='" + (H - bottom - 2) + "' text-anchor='middle' style='font-weight:600'>" + esc(ch.xTitle || (horiz ? "Value" : "Category")) + "</text>";
            s += "<text transform='translate(" + (X + 10) + "," + (py + ph / 2) + ") rotate(-90)' text-anchor='middle' style='font-weight:600'>" + esc(ch.yTitle || (horiz ? "Category" : "Value")) + "</text>";
        }
        var zero = horiz ? px + P(0) * pw : py + ph - P(0) * ph, band = (horiz ? ph : pw) / Math.max(1, cat);
        var thick = (st.thick ? .86 : .7) * (d3 ? .82 : 1);
        function catX(i) { return px + i * band + band / 2; }
        if (t === "scatter" || t === "bubble") {
            var xs = d.xs || labels.map(function (_, i) { return i + 1; }), xn = nice(Math.min.apply(null, xs), Math.max.apply(null, xs)), sz = vals2[1] || null, smax = sz ? Math.max.apply(null, sz.map(Math.abs)) || 1 : 1;
            xn.ticks.forEach(function (tk) { s += "<text x='" + (px + (tk - xn.lo) / (xn.hi - xn.lo) * pw) + "' y='" + (py + ph + 14) + "' text-anchor='middle'>" + short(tk) + "</text>"; });
            if (joinPts) { var spts = vals2[0].map(function (v, i) { return [px + (xs[i] - xn.lo) / (xn.hi - xn.lo) * pw, py + ph - P(v) * ph]; }).sort(function (a, b) { return a[0] - b[0]; }); s += "<path d='" + (smoothPts ? smooth(spts) : "M" + spts.map(function (q) { return q[0] + "," + q[1]; }).join(" L")) + "' fill='none' stroke='" + pal[0] + "' stroke-width='2.5'/>"; }
            if (!noMark) vals2[0].forEach(function (v, i) { var cx2 = px + (xs[i] - xn.lo) / (xn.hi - xn.lo) * pw, cy2 = py + ph - P(v) * ph, r = t === "bubble" && sz ? 4 + Math.sqrt(Math.abs(sz[i]) / smax) * Math.min(22, W / 14) : 4.5; s += "<circle cx='" + cx2 + "' cy='" + cy2 + "' r='" + r + "' fill='" + pal[0] + "' fill-opacity='" + (t === "bubble" ? .55 : .85) + "' stroke='" + pal[0] + "'><title>" + esc(xs[i] + ", " + v) + "</title></circle>" + lbl(cx2, cy2 - r - 3, v); });
            if (ch.trend) s += trend(vals2[0].map(function (v, i) { return [px + (xs[i] - xn.lo) / (xn.hi - xn.lo) * pw, py + ph - P(v) * ph]; }), pal[1]);
        } else if (t === "waterfall") {
            vals2[0].forEach(function (v, i) { var a = wfCum[i], y1 = py + ph - P(Math.max(a[0], a[1])) * ph, y2 = py + ph - P(Math.min(a[0], a[1])) * ph, col = v >= 0 ? (ch.upColor || "#2E9E5B") : (ch.downColor || "#C24A1C"); s += "<rect x='" + (catX(i) - band * thick / 2) + "' y='" + y1 + "' width='" + band * thick + "' height='" + Math.max(1, y2 - y1) + "' rx='" + (st.r ? 3 : 0) + "' fill='" + col + "'><title>" + esc(labels[i] + ": " + v) + "</title></rect>" + (i < cat - 1 ? "<line x1='" + (catX(i) + band * thick / 2) + "' x2='" + (catX(i + 1) - band * thick / 2) + "' y1='" + (py + ph - P(a[1]) * ph) + "' y2='" + (py + ph - P(a[1]) * ph) + "' stroke='" + grid0 + "' stroke-dasharray='3 3'/>" : "") + lbl(catX(i), y1 - 4, v); });
        } else {
            var lineSeries = [], barSeries = [];
            series.forEach(function (_, k) { if (lineKind || (t === "combo" && k === series.length - 1 && series.length > 1)) lineSeries.push(k); else barSeries.push(k); });
            var bw = band * thick / (stack ? 1 : Math.max(1, barSeries.length)), base = [], baseN = [];
            for (i = 0; i < cat; i++) { base.push(0); baseN.push(0); }
            barSeries.forEach(function (k, bi) {
                vals2[k].forEach(function (v, i2) {
                    var a0v, a1v; if (stack) { if (v >= 0) { a0v = base[i2]; a1v = base[i2] += v; } else { a0v = baseN[i2]; a1v = baseN[i2] += v; } } else { a0v = 0; a1v = v; }
                    var p0 = P(Math.min(a0v, a1v)), p1 = P(Math.max(a0v, a1v)), off = stack ? 0 : bi * bw, x0 = (horiz ? py : px) + i2 * band + band * (1 - thick) / 2 + off, rr = st.r ? 3 : 0;
                    if (d3) {
                        var dp = Math.max(3, Math.min(10, bw * .35)), cTop = hex(mix(pal[k % pal.length], "#FFFFFF", .3)), cSide = hex(mix(pal[k % pal.length], "#000000", .25));
                        if (horiz) { var hx0 = px + p0 * pw, hx1 = px + p1 * pw; s += "<polygon points='" + hx0 + "," + x0 + " " + (hx0 + dp) + "," + (x0 - dp) + " " + (hx1 + dp) + "," + (x0 - dp) + " " + hx1 + "," + x0 + "' fill='" + cTop + "'/><polygon points='" + hx1 + "," + x0 + " " + (hx1 + dp) + "," + (x0 - dp) + " " + (hx1 + dp) + "," + (x0 + bw - dp) + " " + hx1 + "," + (x0 + bw) + "' fill='" + cSide + "'/>"; }
                        else { var vy1 = py + ph - p1 * ph, vy0 = py + ph - p0 * ph; s += "<polygon points='" + x0 + "," + vy1 + " " + (x0 + dp) + "," + (vy1 - dp) + " " + (x0 + bw + dp) + "," + (vy1 - dp) + " " + (x0 + bw) + "," + vy1 + "' fill='" + cTop + "'/><polygon points='" + (x0 + bw) + "," + vy1 + " " + (x0 + bw + dp) + "," + (vy1 - dp) + " " + (x0 + bw + dp) + "," + (vy0 - dp) + " " + (x0 + bw) + "," + vy0 + "' fill='" + cSide + "'/>"; }
                    }
                    if (horiz) s += "<rect x='" + (px + p0 * pw) + "' y='" + x0 + "' width='" + Math.max(1, (p1 - p0) * pw) + "' height='" + bw + "' rx='" + rr + "' fill='" + fillOf(k) + "'><title>" + esc(labels[i2] + " · " + series[k].name + ": " + series[k].values[i2]) + "</title></rect>" + lbl(px + p1 * pw + 4, x0 + bw / 2 + 4, series[k].values[i2] || 0, "start");
                    else s += "<rect x='" + x0 + "' y='" + (py + ph - p1 * ph) + "' width='" + bw + "' height='" + Math.max(1, (p1 - p0) * ph) + "' rx='" + rr + "' fill='" + fillOf(k) + "'><title>" + esc(labels[i2] + " · " + series[k].name + ": " + series[k].values[i2]) + "</title></rect>" + lbl(x0 + bw / 2, py + ph - p1 * ph - 4, series[k].values[i2] || 0);
                });
                if (ch.trend && !stack && !horiz) s += trend(vals2[k].map(function (v, i3) { return [catX(i3), py + ph - P(v) * ph]; }), pal[(k + 1) % pal.length]);
            });
            var accA = []; for (i = 0; i < cat; i++) accA.push(0);
            lineSeries.forEach(function (k) {
                var col = pal[k % pal.length], pts = vals2[k].map(function (v, i4) { var y = stackLine ? (accA[i4] += v) : v; return [cat > 1 ? px + i4 * pw / (cat - 1) : px + pw / 2, py + ph - P(y) * ph, y, i4]; });
                if (t === "combo") pts = vals2[k].map(function (v, i5) { return [catX(i5), py + ph - P(v) * ph, v, i5]; });
                var path = t === "lineSmooth" ? smooth(pts) : "M" + pts.map(function (p) { return p[0] + "," + p[1]; }).join(" L");
                if (/^area/.test(t)) s += "<path d='" + path + " L" + pts[pts.length - 1][0] + "," + zero + " L" + pts[0][0] + "," + zero + " Z' fill='" + col + "' fill-opacity='" + (st.grad ? .45 : .28) + "'/>";
                s += "<path d='" + path + "' fill='none' stroke='" + col + "' stroke-width='" + (st.thick ? 3.5 : 2.5) + "' stroke-linejoin='round'/>";
                if (!/^area/.test(t) && !noMark) pts.forEach(function (p) { s += "<circle cx='" + p[0] + "' cy='" + p[1] + "' r='3.5' fill='" + (bgc || "#fff") + "' stroke='" + col + "' stroke-width='2'><title>" + esc(labels[p[3]] + ": " + series[k].values[p[3]]) + "</title></circle>"; });
                pts.forEach(function (p) { s += lbl(p[0], p[1] - 7, series[k].values[p[3]] || 0); });
                if (ch.trend) s += trend(pts, mix(col, "#000000", .25));
            });
        }
        // category labels
        if (t !== "scatter" && t !== "bubble") labels.forEach(function (l, i6) {
            if (cat > 14 && i6 % Math.ceil(cat / 14)) return;
            var lineX = lineKind ? (cat > 1 ? px + i6 * pw / (cat - 1) : px + pw / 2) : catX(i6);
            if (horiz) s += "<text x='" + (px - 6) + "' y='" + (py + i6 * band + band / 2 + 4) + "' text-anchor='end'>" + esc(String(l).slice(0, 18)) + "</text>";
            else s += "<text x='" + lineX + "' y='" + (py + ph + 14) + "' text-anchor='middle'>" + esc(String(l).slice(0, 12)) + "</text>";
        });
        s += horiz ? "<line x1='" + zero + "' x2='" + zero + "' y1='" + py + "' y2='" + (py + ph) + "' stroke='" + ink + "' stroke-opacity='.5'/>" : "<line x1='" + px + "' x2='" + (px + pw) + "' y1='" + zero + "' y2='" + zero + "' stroke='" + ink + "' stroke-opacity='.5'/>";
        return s + "</svg>";
    }
    function smooth(p) { if (p.length < 3) return "M" + p.map(function (q) { return q[0] + "," + q[1]; }).join(" L"); var d = "M" + p[0][0] + "," + p[0][1]; for (var i = 0; i < p.length - 1; i++) { var p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2; d += " C" + (p1[0] + (p2[0] - p0[0]) / 6) + "," + (p1[1] + (p2[1] - p0[1]) / 6) + " " + (p2[0] - (p3[0] - p1[0]) / 6) + "," + (p2[1] - (p3[1] - p1[1]) / 6) + " " + p2[0] + "," + p2[1]; } return d; }
    function trend(pts, col) {
        var n = pts.length; if (n < 2) return ""; var sx = 0, sy = 0, sxy = 0, sxx = 0; pts.forEach(function (p) { sx += p[0]; sy += p[1]; sxy += p[0] * p[1]; sxx += p[0] * p[0]; });
        var m = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), b = (sy - m * sx) / n, x1 = pts[0][0], x2 = pts[n - 1][0];
        return "<line x1='" + x1 + "' y1='" + (m * x1 + b) + "' x2='" + x2 + "' y2='" + (m * x2 + b) + "' stroke='" + col + "' stroke-width='2' stroke-dasharray='6 4'/>";
    }
    function legendSvg(items, pos, W, H, top, fs) {
        if (pos === "none" || !items.length) return "";
        var out = "";
        if (pos === "right" || pos === "left") {
            var x = pos === "right" ? W - 120 : 10;
            items.slice(0, 14).forEach(function (it, i) { out += "<g transform='translate(" + x + "," + (top + 8 + i * 18) + ")'><rect width='10' height='10' rx='2' y='-9' fill='" + it.col + "'/><text x='15' y='0'>" + esc(String(it.name).slice(0, 15)) + "</text></g>"; });
            return out;
        }
        var xx = 0, parts = items.slice(0, 10).map(function (it) { var w = 18 + Math.min(16, String(it.name).length) * (fs * .58) + 12, g = "<g transform='translate(" + xx + ",0)'><rect width='10' height='10' rx='2' y='-9' fill='" + it.col + "'/><text x='15' y='0'>" + esc(String(it.name).slice(0, 16)) + "</text></g>"; xx += w; return g; });
        return "<g transform='translate(" + Math.max(6, (W - xx) / 2) + "," + (pos === "top" ? top - 8 : H - 8) + ")'>" + parts.join("") + "</g>";
    }
    WB.svgChart = svg2; WB.chartPalOf = palOf;

    // ------------------------------------------------------------ Chart Design and Chart Format commands
    function chart() { var o = selObj(); return o && o.kind === "chart" ? o.o : null; }
    function chg(fn) { var c = chart(); if (!c) { VK.toast("Click a chart first.", "info"); return; } if (!WB.mark()) return; fn(c); WB.commit(); }
    WB.chartChange = chg;
    on("chElement", function (k) {
        chg(function (c) {
            switch (k) {
                case "title": c.showTitle = !c.showTitle; break;
                case "axisTitles": c.axisTitles = !c.axisTitles; break;
                case "labels": c.labels = !c.labels; break;
                case "gridlines": c.gridlines = c.gridlines === false; break;
                case "trend": c.trend = !c.trend; break;
                case "legendNone": c.legend = false; break;
                default: if (/^legend/.test(k)) { c.legend = true; c.legendPos = k.slice(6).toLowerCase(); }
            }
        });
    });
    var LAYOUTS = [{ showTitle: 1, legend: true, legendPos: "bottom" }, { showTitle: 1, legend: true, legendPos: "right", labels: 1 }, { showTitle: 0, legend: true, legendPos: "top", gridlines: false, labels: 1 },
        { showTitle: 1, axisTitles: 1, legend: true, legendPos: "bottom" }, { showTitle: 1, legend: false, labels: 1, gridlines: false }, { showTitle: 1, legend: true, legendPos: "left", trend: 1 }];
    on("chLayout", function (i) { chg(function (c) { var l = LAYOUTS[+i] || LAYOUTS[0]; ["showTitle", "axisTitles", "labels", "trend"].forEach(function (k) { c[k] = !!l[k]; }); c.legend = l.legend; c.legendPos = l.legendPos; c.gridlines = l.gridlines !== false; }); });
    on("chPalette", function (p) { chg(function (c) { c.palette = p; c.colors = null; }); });
    on("chStyle", function (i) { chg(function (c) { c.style = +i; }); });
    on("chSwitch", function () { chg(function (c) { c.byRow = !c.byRow; }); });
    on("chData", function () { var c = chart(); if (!c) return; WB.ask("Chart data", "Range (for example A1:D12)", c.range, function (v) { var g = E.parseRange(v); if (!g) { VK.toast("That isn't a range.", "error"); return; } chg(function (x) { x.range = E.rangeStr(g); }); }); });
    on("chTitleEdit", function () { var c = chart(); if (!c) return; WB.ask("Chart title", "Title", c.title, function (v) { chg(function (x) { x.title = v; x.showTitle = true; }); }); });
    on("chAxisEdit", function () {
        var c = chart(); if (!c) return;
        WB.panel("Axis titles", "arrows", "<label class='vk-field'>Horizontal axis<input id='chXT' value='" + esc(c.xTitle || "") + "'/></label><label class='vk-field'>Vertical axis<input id='chYT' value='" + esc(c.yTitle || "") + "'/></label>", "Apply", function () { chg(function (x) { x.xTitle = WB.fval("chXT"); x.yTitle = WB.fval("chYT"); x.axisTitles = true; }); });
    });
    on("chType", function (t) { if (t) { chg(function (c) { c.type = t; }); return; } typeGallery(); });
    function typeGallery() {
        var c = chart(); if (!c) { VK.toast("Click a chart first.", "info"); return; }
        WB.panel("Change chart type", "bar-chart", "<div class='wb-chtypes'>" + WB.CHART_TYPES.map(function (x) { var mini = { id: "m" + x[0], type: x[0], range: c.range, legend: false, style: c.style, palette: c.palette, byRow: c.byRow, fontSize: 7, gridlines: false }; return "<button type='button' class='wb-chtype" + (c.type === x[0] ? " on" : "") + "' data-cmd='chTypePick' data-arg='" + x[0] + "'>" + svg2(mini, WB.si, 150, 92) + "<small>" + esc(x[1]) + "</small></button>"; }).join("") + "</div>", null, null, "760px");
    }
    on("chTypePick", function (t) { WB.close("wbxDialog"); chg(function (c) { c.type = t; }); });
    on("chMove", function () {
        var c = chart(); if (!c) return;
        WB.confirm("Move chart", "Put this chart on its own new sheet, as large as the window?", "Move", function () {
            if (!WB.mark()) return; var s = sh(); s.charts = s.charts.filter(function (x) { return x !== c; });
            c.srcSheet = WB.si;
            var ns = WB.norm({ name: WB.uniqueName("Chart") }); c.x = 20; c.y = 20; c.w = 900; c.h = 520; ns.charts.push(c); ns.gridlines = false;
            WB.book.sheets.push(ns); WB.goSheet(WB.book.sheets.length - 1); WB.commit(true);
        });
    });
    // Chart Format
    on("chFill", function (v) { chg(function (c) { c.bgFill = v || null; }); });
    on("chFont", function (d) { chg(function (c) { c.fontSize = Math.max(8, Math.min(20, (c.fontSize || 11) + (+d))); }); });
    on("chSeriesColor", function (v) { var c = chart(); if (!c) return; WB.ask("Series colour", "Series number (1, 2, 3 …)", "1", function (n) { chg(function (x) { x.colors = x.colors || {}; x.colors[Math.max(0, (+n || 1) - 1)] = v; }); }); });
    on("chSize", function () {
        var c = chart(); if (!c) return;
        WB.panel("Chart size", "arrows-alt", "<div class='vk-two'><label class='vk-field'>Width (px)<input id='chW' type='number' value='" + c.w + "'/></label><label class='vk-field'>Height (px)<input id='chH' type='number' value='" + c.h + "'/></label></div><label class='vk-field'>Alt text (read by screen readers)<input id='chAlt' value='" + esc(c.alt || "") + "'/></label>", "Apply", function () { chg(function (x) { x.w = Math.max(160, +WB.fval("chW") || x.w); x.h = Math.max(120, +WB.fval("chH") || x.h); x.alt = WB.fval("chAlt"); }); });
    });
    on("objOrder", function (dir) {
        var o = selObj(); if (!o) { VK.toast("Click a chart, picture or shape first.", "info"); return; }
        if (!WB.mark()) return; var s = sh();
        WB.objLists.forEach(function (k) { var l = s[k]; if (!l) return; var i = l.indexOf(o.o); if (i < 0) return; l.splice(i, 1); if (dir === "front") l.push(o.o); else if (dir === "back") l.unshift(o.o); else if (dir === "fwd") l.splice(Math.min(l.length, i + 1), 0, o.o); else l.splice(Math.max(0, i - 1), 0, o.o); });
        WB.commit();
    });
    on("objAlign", function (how) {
        var o = selObj(); if (!o) { VK.toast("Click a chart, picture or shape first.", "info"); return; } if (!WB.mark()) return; var x = o.o, u = WB.boxOf(WB.used()) || { x: 0, y: 0, w: 800, h: 600 };
        // line up with the visible part of the sheet (or the selected cell)
        var vw = WB.viewBox ? WB.viewBox() : null, area = vw || { x: 0, y: 0, w: Math.max(u.x + u.w, 900), h: Math.max(u.y + u.h, 600) };
        if (how === "left") x.x = Math.round(area.x); else if (how === "top") x.y = Math.round(area.y);
        else if (how === "center") x.x = Math.max(0, Math.round(area.x + area.w / 2 - x.w / 2)); else if (how === "right") x.x = Math.max(0, Math.round(area.x + area.w - x.w - 8));
        else if (how === "middle") x.y = Math.max(0, Math.round(area.y + area.h / 2 - x.h / 2)); else if (how === "bottom") x.y = Math.max(0, Math.round(area.y + area.h - x.h - 8));
        else if (how === "cell") { var b = WB.boxOf(WB.range()); if (b) { x.x = Math.round(b.x); x.y = Math.round(b.y); } }
        WB.commit();
    });
    function syncChartTab(c) {
        document.querySelectorAll('[data-cmd="chPalette"]').forEach(function (b) { b.classList.toggle("on", (c.palette || "Vaikunth") === b.getAttribute("data-arg")); });
        document.querySelectorAll('[data-cmd="chStyle"]').forEach(function (b) { b.classList.toggle("on", String(c.style || 1) === b.getAttribute("data-arg")); });
    }
    // galleries filled from code so they stay in step with the lists above
    function fillGalleries() {
        var pg = document.getElementById("chPalGal");
        if (pg) pg.innerHTML = Object.keys(PALS).map(function (k) { return "<button type='button' class='vk-rmi wb-palrow' data-cmd='chPalette' data-arg='" + k + "'><span>" + PALS[k].slice(0, 6).map(function (c) { return "<i style='background:" + c + "'></i>"; }).join("") + "</span>" + esc(k) + "</button>"; }).join("");
        var sg = document.getElementById("chStyleGal");
        if (sg) sg.innerHTML = STYLES.map(function (s, i) { var mini = { id: "s" + i, type: "column", range: "A1:C4", legend: false, style: i + 1 }; void mini; var bg = s.bg || (s.tint ? "#EEF3FF" : s.glass ? "rgba(255,255,255,.6)" : "#fff"); return "<button type='button' class='wb-chsty' data-cmd='chStyle' data-arg='" + (i + 1) + "' title='" + esc(s.n) + "' style='background:" + bg + ";border-radius:" + Math.min(10, s.r) + "px" + (s.outline ? ";outline:1.5px solid #115C45" : "") + "'><i style='height:40%'></i><i style='height:70%'></i><i style='height:55%'></i><i style='height:90%'></i><small style='color:" + (s.dark ? "#fff" : "#3B3F5C") + "'>" + esc(s.n) + "</small></button>"; }).join("");
        var tg = document.getElementById("chTypeMenu");
        if (tg) tg.innerHTML = WB.CHART_TYPES.map(function (x) { return "<button type='button' class='vk-rmi' data-cmd='chartAdd' data-arg='" + x[0] + "'><i class='fa fa-" + x[2] + " fa-fw'></i> " + esc(x[1]) + "</button>"; }).join("");
        var ts = document.getElementById("tdStyleGal");
        if (ts) ts.innerHTML = TSTYLES.map(function (c) { return "<button type='button' class='wb-tds' data-cmd='tableStyle' data-arg='" + c + "' title='" + c + "' style='--c:" + c + ";--l:" + hex(mix(c, "#FFFFFF", .86)) + "'><i></i><i></i><i></i><i></i></button>"; }).join("");
    }
    // Insert › any chart type (the base handler draws it, then the type is set)
    on("chartAdd", function (t) { VK.handlers.chart(BASIC[t] ? t : "column"); var c = chart(); if (c && c.type !== t) { c.type = t; WB.commit(); } });

    // ------------------------------------------------------------ Table Design
    var TSTYLES = ["#115C45", "#1F56B8", "#B7791F", "#B0306E", "#4B5563", "#14A3A0", "#5B2A86", "#C24A1C", "#0E6F6C", "#8E1B3A", "#2E9E5B", "#264C8C", "#F28C28", "#3F45B5", "#6E2B12", "#0F172A",
        "#7C3AED", "#DB2777", "#059669", "#0284C7", "#CA8A04", "#DC2626", "#475569", "#65A30D"];
    function table() { var c = WB.cur(); return WB.tableAt(c.c, c.r); }
    function tchg(fn) { var t = table(); if (!t) { VK.toast("Click inside a table first.", "info"); return; } if (!WB.mark()) return; fn(t); WB.commit(); }
    on("tdOpt", function (k) {
        if (k === "totalRow") { VK.handlers.tableTotal(); return; }
        if (k === "filterBtn") { tchg(function (t) { var s = sh(); if (s.filter === t.range) { s.filter = null; s.filterOut = {}; } else { s.filter = t.range; s.filterOut = {}; } }); return; }
        tchg(function (t) { if (k === "banded") t.banded = t.banded === false; else if (k === "header") t.noHeader = !t.noHeader; else t[k] = !t[k]; });
    });
    on("tdName", function () { var t = table(); if (!t) return; WB.ask("Table name", "Name (no spaces)", t.name, function (v) { v = v.replace(/[^\w.]/g, ""); if (!v) return; tchg(function (x) { x.name = v; }); }); });
    on("tdResize", function () { var t = table(); if (!t) return; WB.ask("Resize table", "New range, with the heading row", t.range, function (v) { var g = E.parseRange(v); if (!g) return; tchg(function (x) { if (sh().filter === x.range) sh().filter = E.rangeStr(g); x.range = E.rangeStr(g); }); }); });
    on("tdToRange", function () { VK.handlers.tableRemove(); });
    function syncTableTab(t) {
        var s = sh(), map = { banded: t.banded !== false, header: !t.noHeader, totalRow: !!t.totalRow, firstCol: !!t.firstCol, lastCol: !!t.lastCol, bandedCols: !!t.bandedCols, filterBtn: s.filter === t.range };
        document.querySelectorAll('[data-cmd="tdOpt"]').forEach(function (b) { b.classList.toggle("on", !!map[b.getAttribute("data-arg")]); var cb = b.querySelector("input"); if (cb) cb.checked = !!map[b.getAttribute("data-arg")]; });
        var nm = document.getElementById("tdNameShow"); if (nm) nm.textContent = t.name;
    }
    // first/last column, banded columns and no heading row
    WB.lookHooks.push(function (k, ctx) {
        for (var i = 0; i < ctx.tables.length; i++) {
            var tg = ctx.tables[i].g, t = ctx.tables[i].t; if (!E.inRange(tg, k.p.c, k.p.r)) continue;
            if (WB.isTableStyle && WB.isTableStyle(t.style)) continue;
            var base = t.style && t.style.charAt(0) === "#" ? t.style : (WB.TS[t.style] || WB.TS.green)[0] || "#1F2238", cell = k.cell || {};
            if (t.noHeader && k.p.r === tg.r1) { if (!cell.fill) k.fill = ""; if (!cell.color) k.color = ""; k.weight = cell.bold ? "700" : ""; }
            if (k.p.r > tg.r1 || t.noHeader) {
                if ((t.firstCol && k.p.c === tg.c1) || (t.lastCol && k.p.c === tg.c2)) k.weight = "700";
                if (t.bandedCols && (k.p.c - tg.c1) % 2 === 1 && !cell.fill) k.fill = hex(mix(base, "#FFFFFF", document.documentElement.getAttribute("data-theme") === "dark" ? .55 : .8));
            }
        }
    });

    // ------------------------------------------------------------ more highlight rules
    var ICONS = {
        arrows: [["arrow-down", "#C24A1C"], ["arrow-right", "#E8B04B"], ["arrow-up", "#2E9E5B"]], traffic: [["circle", "#DC2626"], ["circle", "#F59E0B"], ["circle", "#16A34A"]],
        signs: [["times-circle", "#DC2626"], ["exclamation-circle", "#F59E0B"], ["check-circle", "#16A34A"]], stars: [["star-o", "#E8B04B"], ["star-half-o", "#E8B04B"], ["star", "#E8B04B"]],
        flags: [["flag", "#DC2626"], ["flag", "#F59E0B"], ["flag", "#16A34A"]], ratings: [["signal", "#BFC2D4"], ["signal", "#7A7E99"], ["signal", "#1F56B8"]],
        hearts: [["heart-o", "#B0306E"], ["heart", "#E46FA3"], ["heart", "#B0306E"]], thumbs: [["thumbs-down", "#C24A1C"], ["hand-o-right", "#7A7E99"], ["thumbs-up", "#2E9E5B"]]
    };
    var BARC = { green: "#2E9E5B", blue: "#1F56B8", red: "#DC2626", orange: "#F28C28", purple: "#7C3AED", teal: "#14A3A0", gold: "#E8B04B", pink: "#DB2777" };
    var SCALES = { gyr: ["#63BE7B", "#FFEB84", "#F8696B"], ryg: ["#F8696B", "#FFEB84", "#63BE7B"], wb: ["#FFFFFF", null, "#5B8DEF"], wg: ["#FFFFFF", null, "#63BE7B"], wr: ["#FFFFFF", null, "#F8696B"], bwr: ["#5B8DEF", "#FFFFFF", "#F8696B"], purple: ["#F3E8FF", null, "#7C3AED"], heat: ["#FFF7BC", "#FEC44F", "#D95F0E"] };
    function scaleCol(sc, t) { if (!sc[1]) return hex(mix(sc[0], sc[2], t)); return t < .5 ? hex(mix(sc[0], sc[1], t * 2)) : hex(mix(sc[1], sc[2], (t - .5) * 2)); }
    function dateHit(kind, v) {
        if (typeof v !== "number") return false; var today = E.today(), d = Math.floor(v), td = E.fromSerial(today), dd = E.fromSerial(d), wk = today - td.wd;
        switch (kind) {
            case "yesterday": return d === today - 1; case "today": return d === today; case "tomorrow": return d === today + 1; case "last7": return d > today - 7 && d <= today;
            case "lastweek": return d >= wk - 7 && d < wk; case "thisweek": return d >= wk && d < wk + 7; case "nextweek": return d >= wk + 7 && d < wk + 14;
            case "thismonth": return dd.y === td.y && dd.m === td.m; case "lastmonth": return (dd.y * 12 + dd.m) === (td.y * 12 + td.m - 1); case "nextmonth": return (dd.y * 12 + dd.m) === (td.y * 12 + td.m + 1);
            case "past": return d < today; case "future": return d > today;
        }
        return false;
    }
    var CFC = { red: ["#FDE2E1", "#9B1C1C"], gold: ["#FEF3C7", "#92400E"], green: ["#DCFCE7", "#166534"], blue: ["#DBEAFE", "#1E40AF"] };
    WB.lookHooks.push(function (k, ctx) {
        ctx.infos.forEach(function (info) {
            var r = info.rule, kind = r.kind, v = k.v; if (!E.inRange(info.g, k.p.c, k.p.r)) return;
            if (kind === "icons") {
                if (typeof v !== "number" || info.max === info.min) return; var t = (v - info.min) / (info.max - info.min), set = ICONS[r.value] || ICONS.arrows, ic = set[t >= 2 / 3 ? 2 : t >= 1 / 3 ? 1 : 0];
                k.html = "<span class='wb-cficon'><i class='fa fa-" + ic[0] + "' style='color:" + ic[1] + "'></i>" + (r.iconOnly ? "" : "<span>" + esc(k.text) + "</span>") + "</span>"; k.cls += " has-icon";
            } else if (kind === "bars2") {
                if (typeof v !== "number") return; var lo = Math.min(0, info.min), hi = Math.max(0, info.max), span = hi - lo || 1, z = (0 - lo) / span * 100, p = (v - lo) / span * 100, col = BARC[r.value] || (/^#/.test(r.value || "") ? r.value : BARC.blue), a = Math.min(z, p), b2 = Math.max(z, p);
                k.bg = r.value2 === "solid" ? "linear-gradient(90deg, transparent " + a + "%, " + col + "99 " + a + "%, " + col + "99 " + b2 + "%, transparent " + b2 + "%)" : "linear-gradient(90deg, transparent " + a + "%, " + col + "cc " + a + "%, " + col + "22 " + b2 + "%, transparent " + b2 + "%)";
            } else if (kind === "scale2") {
                if (typeof v !== "number" || info.max === info.min) return; k.fill = scaleCol(SCALES[r.value] || SCALES.gyr, (v - info.min) / (info.max - info.min)); k.color = "";
            } else if (kind === "formula" || kind === "date" || kind === "unique") {
                var hit = false;
                if (kind === "date") hit = dateHit(r.value, v);
                else if (kind === "unique") hit = v !== "" && info.seen[String(v).toLowerCase()] === 1;
                else { try { var f = E.shift(String(r.value).charAt(0) === "=" ? r.value : "=" + r.value, k.p.c - info.g.c1, k.p.r - info.g.r1), res = E.run(f.slice(1), WB.si); res = H.scalar(res); hit = res === true || (typeof res === "number" && res !== 0); } catch (x) { hit = false; } }
                if (!hit) return; if (r.style === "bold") { k.weight = "700"; return; } var c2 = CFC[r.style] || CFC.red; k.fill = c2[0]; k.color = c2[1];
            }
        });
    });
    function addRule(kind, value, value2, style) { if (!WB.mark()) return; sh().rules.push({ range: E.rangeStr(WB.selOrRegion()), kind: kind, value: value, value2: value2 || null, style: style || "red" }); WB.commit(); VK.toast("Rule added. Manage rules lists every rule on this sheet.", "success"); }
    on("cfIcons", function (set) { addRule("icons", set || "arrows"); });
    on("cfBars2", function (c) { var p = String(c || "blue-grad").split("-"); addRule("bars2", p[0], p[1] === "solid" ? "solid" : "grad"); });
    on("cfScale2", function (k) { addRule("scale2", k || "gyr"); });
    on("cfUnique", function () { addRule("unique", null, null, "green"); });
    on("cfDate", function (k) { addRule("date", k || "today", null, "gold"); });
    on("cfFormula", function () {
        var g = WB.selOrRegion();
        WB.panel("New rule with a formula", "code", "<p class='vk-muted'>Write a test for the top-left cell of " + esc(E.rangeStr(g)) + " (" + E.addr(g.c1, g.r1) + "). It moves along for the other cells, like a copied formula. Use $ to keep a part fixed.</p><label class='vk-field'>Formula<input id='cfF' placeholder='=" + E.addr(g.c1, g.r1) + ">100' value='=" + E.addr(g.c1, g.r1) + ">100'/></label><label class='vk-field'>Look<select id='cfFS'><option value='red'>Light red, dark red text</option><option value='gold'>Yellow, dark yellow text</option><option value='green'>Green, dark green text</option><option value='blue'>Light blue, dark blue text</option><option value='bold'>Bold text only</option></select></label>", "Add rule", function () { var f = WB.fval("cfF"); if (!f) return false; addRule("formula", f, null, WB.fval("cfFS")); });
    });

    // ------------------------------------------------------------ custom number formats and the Format cells window
    var show0 = WB.show;
    WB.show = function (v, cell) {
        if (cell && cell.format === "custom" && cell.code && typeof v === "number") return customFmt(v, cell.code);
        return show0(v, cell);
    };
    function customFmt(v, code) {
        var parts = String(code).split(";"), f = parts[0];
        if (v < 0 && parts[1] != null) { f = parts[1]; v = -v; } else if (v === 0 && parts[2] != null) f = parts[2];
        f = f.replace(/\[[A-Za-z]+\]/g, "");
        var lits = []; f = f.replace(/"([^"]*)"/g, function (_, t) { lits.push(t); return "\u0001"; });
        var out;
        if (/[dmyhs]/i.test(f) && !/[0#]/.test(f)) out = H.fmtText(v, f);
        else {
            var num = f.replace(/[^0#.,%]/g, ""), dec = (num.split(".")[1] || "").replace(/[^0#]/g, "").length, pct = /%/.test(f), x = pct ? v * 100 : v, comma = /,/.test(num.split(".")[0]);
            var scale = /,+$/.exec(num.split(".")[0] || ""); if (scale && !/[0#],[0#]/.test(num)) { x = x / Math.pow(1000, scale[0].length); comma = /[0#],[0#]/.test(num); }
            var str = comma ? Math.abs(x).toLocaleString("en-IN", { minimumFractionDigits: dec, maximumFractionDigits: dec }) : Math.abs(x).toFixed(dec);
            var lead = (/^0+/.exec(num.split(".")[0].replace(/,/g, "")) || [""])[0].length; var ip = str.split(".")[0]; while (ip.replace(/,/g, "").length < lead) ip = "0" + ip; str = ip + (str.indexOf(".") >= 0 ? "." + str.split(".")[1] : "");
            if (x < 0 && parts[1] == null) str = "-" + str;
            var at = f.search(/[0#]/), endAt = f.length - f.split("").reverse().join("").search(/[0#%]/);
            out = f.slice(0, at < 0 ? 0 : at).replace(/[0#.,%]/g, "") + str + (pct ? "%" : "") + f.slice(endAt).replace(/[0#.,%]/g, "");
        }
        var li = 0; return out.replace(/\u0001/g, function () { return lits[li++] || ""; });
    }
    WB.customFormat = customFmt;
    var red0 = null;
    WB.lookHooks.push(function (k) { if (k.cell && k.cell.format === "custom" && /\[Red\]/i.test(k.cell.code || "") && typeof k.v === "number" && k.v < 0) k.color = "#DC2626"; void red0; });
    var CODES = ["0", "0.00", "#,##0", "#,##0.00", "₹#,##0", "₹#,##0.00;[Red]-₹#,##0.00", "0%", "0.00%", "#,##0,\"k\"", "0.0,,\" M\"", "dd-mm-yyyy", "dd mmm yyyy", "mmmm yyyy", "dddd", "mmm-yy", "0\" pcs\"", "00000", "+0;-0;0"];
    on("formatCells", function () {
        var a = WB.curAddr(), c = WB.cell(a) || {}, kind = WB.kindOf(c) || "general";
        var cats = [["general", "General"], ["number", "Number"], ["currency", "Currency (₹)"], ["accounting", "Accounting"], ["date", "Short date"], ["longdate", "Long date"], ["time", "Time"], ["percent", "Percentage"], ["fraction", "Fraction"], ["scientific", "Scientific"], ["text", "Text"], ["custom", "Custom"]];
        var html = "<div class='wb-fc'><nav class='wb-fc-tabs'>" + ["Number", "Alignment", "Font", "Border", "Fill", "Protection"].map(function (t, i) { return "<button type='button' data-fctab='" + i + "' class='" + (i ? "" : "on") + "'>" + t + "</button>"; }).join("") + "</nav>" +
            "<section data-fcp='0'><div class='vk-two'><label class='vk-field'>Category<select id='fcCat'>" + cats.map(function (x) { return "<option value='" + x[0] + "'" + (x[0] === kind ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select></label><label class='vk-field'>Decimal places<input id='fcDec' type='number' min='0' max='10' value='" + (c.decimals != null ? c.decimals : "") + "'/></label></div>" +
            "<label class='vk-field'>Custom code<input id='fcCode' list='fcCodes' value='" + esc(c.code || "") + "' placeholder='e.g. ₹#,##0.00 or dd mmm yyyy'/></label><datalist id='fcCodes'>" + CODES.map(function (x) { return "<option value='" + esc(x) + "'>"; }).join("") + "</datalist><p class='vk-muted'>Sample: <b id='fcSample'></b></p></section>" +
            "<section data-fcp='1' hidden><div class='vk-two'><label class='vk-field'>Across<select id='fcAl'><option value=''>General</option><option value='left'>Left</option><option value='center'>Centre</option><option value='right'>Right</option></select></label><label class='vk-field'>Up and down<select id='fcVa'><option value=''>Bottom</option><option value='top'>Top</option><option value='middle'>Middle</option></select></label></div><div class='vk-two'><label class='vk-field'>Indent<input id='fcInd' type='number' min='0' max='10' value='" + (c.indent || 0) + "'/></label><label class='vk-field'>Turn text (degrees)<input id='fcRot' type='number' min='-90' max='90' value='" + (c.rot && c.rot !== 255 ? c.rot : 0) + "'/></label></div><div class='vk-checks'><label><input type='checkbox' id='fcWrap'" + (c.wrap ? " checked" : "") + "/> Wrap text</label></div></section>" +
            "<section data-fcp='2' hidden><div class='vk-two'><label class='vk-field'>Font<select id='fcFont'>" + "Inter,Arial,Calibri,Cambria,Consolas,Georgia,Segoe UI,Tahoma,Times New Roman,Trebuchet MS,Verdana".split(",").map(function (f) { return "<option" + ((c.font || "Inter") === f ? " selected" : "") + ">" + f + "</option>"; }).join("") + "</select></label><label class='vk-field'>Size<input id='fcSize' type='number' min='6' max='72' value='" + (c.size || 11) + "'/></label></div><div class='vk-checks'><label><input type='checkbox' id='fcB'" + (c.bold ? " checked" : "") + "/> Bold</label><label><input type='checkbox' id='fcI'" + (c.italic ? " checked" : "") + "/> Italic</label><label><input type='checkbox' id='fcU'" + (c.underline ? " checked" : "") + "/> Underline</label><label><input type='checkbox' id='fcS'" + (c.strike ? " checked" : "") + "/> Strikethrough</label></div><label class='vk-field'>Colour<input id='fcColor' type='color' value='" + (c.color || "#1F2238") + "'/></label></section>" +
            "<section data-fcp='3' hidden><label class='vk-field'>Border<select id='fcBorder'><option value=''>No border</option><option value='tblr'>All sides</option><option value='TBLR'>Thick box</option><option value='b'>Bottom</option><option value='B'>Thick bottom</option><option value='t'>Top</option><option value='tb'>Top and bottom</option><option value='tB'>Top and thick bottom</option><option value='l'>Left</option><option value='r'>Right</option></select></label></section>" +
            "<section data-fcp='4' hidden><label class='vk-field'>Fill colour<input id='fcFill' type='color' value='" + (c.fill && c.fill.charAt(0) === "#" ? c.fill : "#FFFFFF") + "'/></label><div class='vk-checks'><label><input type='checkbox' id='fcNoFill'" + (c.fill ? "" : " checked") + "/> No fill</label></div></section>" +
            "<section data-fcp='5' hidden><div class='vk-checks'><label><input type='checkbox' id='fcLock'" + (c.unlocked ? "" : " checked") + "/> Locked (can't be changed while the sheet is protected)</label><label><input type='checkbox' id='fcHide'" + (c.hideFormula ? " checked" : "") + "/> Hide the formula while the sheet is protected</label></div></section></div>";
        var body = WB.panel("Format cells", "sliders", html, "Apply", function () {
            var cat = WB.fval("fcCat"), dec = WB.fval("fcDec"), code = WB.fval("fcCode");
            WB.each(function (x) {
                if (cat === "custom" || (code && code !== (c.code || ""))) { x.format = "custom"; x.code = code || "0"; } else { x.format = cat === "general" ? null : cat; delete x.code; }
                x.decimals = dec === "" ? null : +dec;
                x.align = WB.fval("fcAl") || null; x.valign = WB.fval("fcVa") || null; x.indent = +WB.fval("fcInd") || null; var rot = +WB.fval("fcRot"); x.rot = rot || null; x.wrap = WB.fval("fcWrap") || null;
                x.font = WB.fval("fcFont") === "Inter" ? null : WB.fval("fcFont"); x.size = +WB.fval("fcSize") === 11 ? null : +WB.fval("fcSize"); x.bold = WB.fval("fcB") || null; x.italic = WB.fval("fcI") || null; x.underline = WB.fval("fcU") || null; x.strike = WB.fval("fcS") || null;
                var col = WB.fval("fcColor"); x.color = col.toLowerCase() === "#1f2238" ? null : col;
                var bd = WB.fval("fcBorder"); if (bd || x.border) x.border = bd || null;
                x.fill = WB.fval("fcNoFill") ? null : WB.fval("fcFill");
                x.unlocked = WB.fval("fcLock") ? null : true; x.hideFormula = WB.fval("fcHide") || null;
            });
        }, "620px");
        if (!body) return;
        document.getElementById("fcAl").value = c.align || ""; document.getElementById("fcVa").value = c.valign || ""; document.getElementById("fcBorder").value = c.border || "";
        body.querySelector(".wb-fc-tabs").addEventListener("click", function (e) { var b = e.target.closest("[data-fctab]"); if (!b) return; body.querySelectorAll("[data-fctab]").forEach(function (x) { x.classList.toggle("on", x === b); }); body.querySelectorAll("[data-fcp]").forEach(function (p) { p.hidden = p.getAttribute("data-fcp") !== b.getAttribute("data-fctab"); }); });
        function sample() { var v = WB.val(a); if (typeof v !== "number") v = 1234.5; var cat = WB.fval("fcCat"), code = WB.fval("fcCode"), dec = WB.fval("fcDec"); document.getElementById("fcSample").textContent = cat === "custom" || code ? customFmt(v, code || "0") : WB.show(v, { format: cat === "general" ? null : cat, decimals: dec === "" ? null : +dec }); }
        ["fcCat", "fcCode", "fcDec"].forEach(function (id) { document.getElementById(id).addEventListener("input", sample); });
        sample();
    });
    document.addEventListener("keydown", function (e) { if ((e.ctrlKey || e.metaKey) && e.key === "1" && !WB.editing()) { e.preventDefault(); VK.handlers.formatCells(); } });
    // protected sheets: cells marked "not locked" can still be typed into
    var mark0 = WB.mark, markCells0 = WB.markCells;
    function allUnlocked() { var ok = true; WB.eachSel(function (a) { var c = sh().cells[a]; if (!c || !c.unlocked) ok = false; }); return ok; }
    WB.mark = function (force) { if (sh().protected && !force && allUnlocked() && !WB.selObj()) return mark0(true); return mark0(force); };
    WB.markCells = function () { if (sh().protected && allUnlocked()) { var p = sh().protected; sh().protected = false; var r = markCells0(); sh().protected = p; return r; } return markCells0(); };

    fillGalleries();
    if (WB.drawObjects) WB.drawObjects();
})();
