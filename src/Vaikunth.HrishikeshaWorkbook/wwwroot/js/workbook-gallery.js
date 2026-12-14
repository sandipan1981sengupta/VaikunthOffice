/* Hrishikesha Workbook · picture galleries for Insert › Charts and Page Layout › Margins, Orientation and Size.
   Every picture is drawn here in our own style (rounded, coloured shapes), nothing is copied. ES5 only. */
(function () {
    "use strict";
    var WB = window.WB, E = window.WBE; if (!WB || !E) return;
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    var C1 = "#1A8A64", C2 = "#F2A93B", C3 = "#4C7BD9", INK = "#7A809E";
    function svg(body) { return "<svg viewBox='0 0 56 42' width='56' height='42' aria-hidden='true'><line x1='5' y1='37.5' x2='51' y2='37.5' stroke='" + INK + "' stroke-width='1' opacity='.55'/>" + body + "</svg>"; }
    function rect(x, y, w, h, c, r) { return "<rect x='" + x + "' y='" + y + "' width='" + w + "' height='" + h + "' rx='" + (r == null ? 1.6 : r) + "' fill='" + c + "'/>"; }
    function mix(c, w, f) { var a = parseInt(c.slice(1), 16), b = parseInt(w.slice(1), 16); function ch(sh) { var x = (a >> sh) & 255, y = (b >> sh) & 255; return Math.round(x + (y - x) * f); } return "#" + ((1 << 24) + (ch(16) << 16) + (ch(8) << 8) + ch(0)).toString(16).slice(1); }
    function box3(x, y, w, h, c) { var d = 3; return "<polygon points='" + x + "," + y + " " + (x + d) + "," + (y - d) + " " + (x + w + d) + "," + (y - d) + " " + (x + w) + "," + y + "' fill='" + mix(c, "#ffffff", .35) + "'/><polygon points='" + (x + w) + "," + y + " " + (x + w + d) + "," + (y - d) + " " + (x + w + d) + "," + (y + h - d) + " " + (x + w) + "," + (y + h) + "' fill='" + mix(c, "#000000", .25) + "'/>" + rect(x, y, w, h, c, 0); }
    function hbox3(x, y, w, h, c) { var d = 3; return "<polygon points='" + x + "," + y + " " + (x + d) + "," + (y - d) + " " + (x + w + d) + "," + (y - d) + " " + (x + w) + "," + y + "' fill='" + mix(c, "#ffffff", .35) + "'/><polygon points='" + (x + w) + "," + y + " " + (x + w + d) + "," + (y - d) + " " + (x + w + d) + "," + (y + h - d) + " " + (x + w) + "," + (y + h) + "' fill='" + mix(c, "#000000", .25) + "'/>" + rect(x, y, w, h, c, 0); }
    var COLS = [[14, 22], [24, 12], [18, 28]];   // two series × three groups, heights
    var ICON = {
        column: function () { var s = ""; for (var g = 0; g < 3; g++) { s += rect(8 + g * 15, 37 - COLS[g][0], 5.5, COLS[g][0], C1) + rect(14 + g * 15, 37 - COLS[g][1], 5.5, COLS[g][1], C2); } return svg(s); },
        colStack: function () { var s = ""; for (var g = 0; g < 3; g++) { var a = COLS[g][0] * .7, b = COLS[g][1] * .5; s += rect(10 + g * 14, 37 - a, 8, a, C1, 0) + rect(10 + g * 14, 37 - a - b, 8, b, C2, 0); } return svg(s); },
        colPct: function () { var s = ""; for (var g = 0; g < 3; g++) { var a = 30 * COLS[g][0] / (COLS[g][0] + COLS[g][1]); s += rect(10 + g * 14, 37 - a, 8, a, C1, 0) + rect(10 + g * 14, 7, 8, 30 - a, C2, 0); } return svg(s); },
        column3d: function () { var s = ""; for (var g = 0; g < 3; g++) { s += box3(7 + g * 15, 37 - COLS[g][0], 5, COLS[g][0], C1) + box3(13 + g * 15, 37 - COLS[g][1], 5, COLS[g][1], C2); } return svg(s); },
        colStack3d: function () { var s = ""; for (var g = 0; g < 3; g++) { var a = COLS[g][0] * .7, b = COLS[g][1] * .5; s += box3(10 + g * 14, 37 - a, 7, a, C1) + box3(10 + g * 14, 37 - a - b, 7, b, C2); } return svg(s); },
        colPct3d: function () { var s = ""; for (var g = 0; g < 3; g++) { var a = 28 * COLS[g][0] / (COLS[g][0] + COLS[g][1]); s += box3(10 + g * 14, 37 - a, 7, a, C1) + box3(10 + g * 14, 9, 7, 28 - a, C2); } return svg(s); },
        bar: function () { var s = ""; for (var g = 0; g < 3; g++) { s += rect(6, 5 + g * 11, COLS[g][0] * 1.4, 4.5, C1) + rect(6, 10 + g * 11, COLS[g][1] * 1.4, 4.5, C2); } return svg(s); },
        barStack: function () { var s = ""; for (var g = 0; g < 3; g++) { var a = COLS[g][0], b = COLS[g][1] * .7; s += rect(6, 6 + g * 10.5, a, 7, C1, 0) + rect(6 + a, 6 + g * 10.5, b, 7, C2, 0); } return svg(s); },
        barPct: function () { var s = ""; for (var g = 0; g < 3; g++) { var a = 42 * COLS[g][0] / (COLS[g][0] + COLS[g][1]); s += rect(6, 6 + g * 10.5, a, 7, C1, 0) + rect(6 + a, 6 + g * 10.5, 42 - a, 7, C2, 0); } return svg(s); },
        bar3d: function () { var s = ""; for (var g = 0; g < 3; g++) { s += hbox3(6, 7 + g * 11, COLS[g][0] * 1.3, 4, C1) + hbox3(6, 11.5 + g * 11, COLS[g][1] * 1.3, 4, C2); } return svg(s); },
        barStack3d: function () { var s = ""; for (var g = 0; g < 3; g++) { var a = COLS[g][0], b = COLS[g][1] * .65; s += hbox3(6 + a, 8 + g * 10.5, b, 6.5, C2) + hbox3(6, 8 + g * 10.5, a, 6.5, C1); } return svg(s); },
        barPct3d: function () { var s = ""; for (var g = 0; g < 3; g++) { var a = 40 * COLS[g][0] / (COLS[g][0] + COLS[g][1]); s += hbox3(6 + a, 8 + g * 10.5, 40 - a, 6.5, C2) + hbox3(6, 8 + g * 10.5, a, 6.5, C1); } return svg(s); },
        linePlain: function () { return svg(path([30, 22, 26, 12, 16], C1) + path([34, 30, 32, 24, 26], C2)); },
        line: function () { return svg(path([30, 22, 26, 12, 16], C1, true) + path([34, 30, 32, 24, 26], C2, true)); },
        lineSmooth: function () { return svg(curve([30, 20, 26, 10, 16], C1) + curve([34, 29, 32, 23, 27], C2)); },
        lineStack: function () { return svg(path([32, 28, 30, 24, 26], C1) + path([22, 16, 18, 10, 12], C2)); },
        linePct: function () { return svg(path([30, 26, 28, 22, 24], C1) + path([8, 8, 8, 8, 8], C2)); },
        area: function () { return svg(areaP([30, 20, 24, 12, 18], C1, .55) + areaP([34, 28, 32, 26, 30], C2, .8)); },
        areaStack: function () { return svg(areaP([22, 14, 18, 8, 12], C2, .8) + areaP([30, 26, 28, 22, 26], C1, .9)); },
        areaPct: function () { return svg(areaP([7, 7, 7, 7, 7], C2, .8) + areaP([26, 20, 24, 16, 22], C1, .9)); },
        pie: function () { return "<svg viewBox='0 0 56 42' width='56' height='42'>" + slices(28, 21, 16, 0) + "</svg>"; },
        pieExplode: function () { return "<svg viewBox='0 0 56 42' width='56' height='42'>" + slices(28, 21, 14, 2.5) + "</svg>"; },
        pie3d: function () { return "<svg viewBox='0 0 56 42' width='56' height='42'><ellipse cx='28' cy='25' rx='20' ry='10' fill='" + mix(C1, "#000000", .3) + "'/><rect x='8' y='19' width='40' height='6' fill='" + mix(C1, "#000000", .3) + "'/><ellipse cx='28' cy='19' rx='20' ry='10' fill='" + C1 + "'/><path d='M28,19 L28,9 A20,10 0 0 1 46,23.5 Z' fill='" + C2 + "'/><path d='M28,19 L46,23.5 A20,10 0 0 1 30,29 Z' fill='" + C3 + "'/></svg>"; },
        doughnut: function () { return "<svg viewBox='0 0 56 42' width='56' height='42'>" + slices(28, 21, 16, 0) + "<circle cx='28' cy='21' r='8' fill='var(--wb-gal-bg,#fff)'/></svg>"; },
        scatter: function () { return svg(dots([[10, 30], [16, 22], [22, 26], [28, 16], [36, 18], [44, 9]], true)); },
        scatterSmoothMk: function () { return svg(curveXY([[8, 32], [18, 20], [28, 24], [38, 12], [48, 14]], C1) + dots([[8, 32], [18, 20], [28, 24], [38, 12], [48, 14]], true)); },
        scatterSmooth: function () { return svg(curveXY([[8, 32], [18, 20], [28, 24], [38, 12], [48, 14]], C1)); },
        scatterLineMk: function () { return svg(pathXY([[8, 32], [18, 20], [28, 24], [38, 12], [48, 14]], C1) + dots([[8, 32], [18, 20], [28, 24], [38, 12], [48, 14]], true)); },
        scatterLine: function () { return svg(pathXY([[8, 32], [18, 20], [28, 24], [38, 12], [48, 14]], C1)); },
        bubble: function () { return svg("<circle cx='16' cy='26' r='7' fill='" + C1 + "' opacity='.75'/><circle cx='32' cy='15' r='10' fill='" + C2 + "' opacity='.75'/><circle cx='45' cy='28' r='5' fill='" + C3 + "' opacity='.8'/>"); },
        waterfall: function () { return svg(rect(7, 22, 7, 15, C1) + rect(16, 14, 7, 8, C1) + rect(25, 14, 7, 10, "#D2553B") + rect(34, 8, 7, 16, C1) + rect(43, 8, 7, 29, C3)); },
        funnel: function () { return "<svg viewBox='0 0 56 42' width='56' height='42'>" + rect(6, 5, 44, 7, C1) + rect(12, 14, 32, 7, C2) + rect(18, 23, 20, 7, C3) + rect(23, 32, 10, 6, C1) + "</svg>"; },
        radar: function () { return "<svg viewBox='0 0 56 42' width='56' height='42'><polygon points='28,4 45,16 39,37 17,37 11,16' fill='none' stroke='" + INK + "' opacity='.5'/><polygon points='28,10 41,17 35,31 21,33 16,18' fill='" + C1 + "' opacity='.55' stroke='" + C1 + "'/></svg>"; },
        histogram: function () { var h = [8, 16, 26, 30, 20, 11], s = ""; h.forEach(function (v, i) { s += rect(6 + i * 7.5, 37 - v, 7.3, v, C3, 0); }); return svg(s); },
        treemap: function () { return "<svg viewBox='0 0 56 42' width='56' height='42'>" + rect(4, 4, 26, 34, C1, 2) + rect(31, 4, 21, 18, C2, 2) + rect(31, 23, 10, 15, C3, 2) + rect(42, 23, 10, 15, mix(C1, "#ffffff", .35), 2) + "</svg>"; },
        combo: function () { var s = ""; for (var g = 0; g < 3; g++) s += rect(9 + g * 15, 37 - COLS[g][0], 8, COLS[g][0], C1); return svg(s + path([26, 14, 20, 8, 12], C2, true)); }
    };
    function xs(n) { var out = []; for (var i = 0; i < n; i++) out.push(7 + i * 42 / (n - 1)); return out; }
    function path(ys, c, mk) { var x = xs(ys.length), d = "M" + ys.map(function (y, i) { return x[i] + "," + y; }).join(" L"); return "<path d='" + d + "' fill='none' stroke='" + c + "' stroke-width='2.4' stroke-linejoin='round'/>" + (mk ? ys.map(function (y, i) { return "<circle cx='" + x[i] + "' cy='" + y + "' r='2.2' fill='#fff' stroke='" + c + "' stroke-width='1.5'/>"; }).join("") : ""); }
    function sm(p) { var d = "M" + p[0][0] + "," + p[0][1]; for (var i = 0; i < p.length - 1; i++) { var a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c; d += " C" + (b[0] + (c[0] - a[0]) / 6) + "," + (b[1] + (c[1] - a[1]) / 6) + " " + (c[0] - (e[0] - b[0]) / 6) + "," + (c[1] - (e[1] - b[1]) / 6) + " " + c[0] + "," + c[1]; } return d; }
    function curve(ys, c) { var x = xs(ys.length); return "<path d='" + sm(ys.map(function (y, i) { return [x[i], y]; })) + "' fill='none' stroke='" + c + "' stroke-width='2.4'/>"; }
    function curveXY(p, c) { return "<path d='" + sm(p) + "' fill='none' stroke='" + c + "' stroke-width='2.4'/>"; }
    function pathXY(p, c) { return "<path d='M" + p.map(function (q) { return q.join(","); }).join(" L") + "' fill='none' stroke='" + c + "' stroke-width='2.4'/>"; }
    function areaP(ys, c, op) { var x = xs(ys.length); return "<path d='M" + x[0] + ",37 L" + ys.map(function (y, i) { return x[i] + "," + y; }).join(" L") + " L" + x[x.length - 1] + ",37 Z' fill='" + c + "' opacity='" + op + "'/>"; }
    function dots(p, big) { return p.map(function (q, i) { return "<circle cx='" + q[0] + "' cy='" + q[1] + "' r='" + (big ? 2.6 : 2) + "' fill='" + (i % 2 ? C2 : C1) + "'/>"; }).join(""); }
    function slices(cx, cy, r, ex) {
        var parts = [[.45, C1], [.3, C2], [.25, C3]], a0 = -Math.PI / 2, s = "";
        parts.forEach(function (p) { var a1 = a0 + p[0] * Math.PI * 2, m = (a0 + a1) / 2, ox = Math.cos(m) * ex, oy = Math.sin(m) * ex; s += "<path d='M" + (cx + ox) + "," + (cy + oy) + " L" + (cx + ox + r * Math.cos(a0)) + "," + (cy + oy + r * Math.sin(a0)) + " A" + r + "," + r + " 0 " + (a1 - a0 > Math.PI ? 1 : 0) + " 1 " + (cx + ox + r * Math.cos(a1)) + "," + (cy + oy + r * Math.sin(a1)) + " Z' fill='" + p[1] + "' stroke='#fff' stroke-width='1.2'/>"; a0 = a1; });
        return s;
    }
    var NAMES = {}; (WB.CHART_TYPES || []).forEach(function (x) { NAMES[x[0]] = x[1]; });
    NAMES.line = "Line with markers"; NAMES.lineSmooth = "Smooth line"; NAMES.scatter = "Scatter (points only)";
    var FAMILIES = {
        column: { more: "More column and bar charts…", sec: [["2-D column", ["column", "colStack", "colPct"]], ["3-D column", ["column3d", "colStack3d", "colPct3d"]], ["2-D bar", ["bar", "barStack", "barPct"]], ["3-D bar", ["bar3d", "barStack3d", "barPct3d"]]] },
        line: { more: "More line and area charts…", sec: [["2-D line", ["linePlain", "lineStack", "linePct", "line", "lineSmooth"]], ["2-D area", ["area", "areaStack", "areaPct"]]] },
        pie: { more: "More pie charts…", sec: [["2-D pie", ["pie", "pieExplode"]], ["3-D pie", ["pie3d"]], ["Doughnut", ["doughnut"]]] },
        hier: { more: "More statistic charts…", sec: [["Hierarchy", ["treemap"]], ["Statistic", ["histogram"]]] },
        scatter: { more: "More scatter charts…", sec: [["Scatter", ["scatter", "scatterSmoothMk", "scatterSmooth", "scatterLineMk", "scatterLine"]], ["Bubble", ["bubble"]]] },
        flow: { more: "More charts…", sec: [["Waterfall", ["waterfall"]], ["Funnel", ["funnel"]], ["Radar", ["radar"]]] },
        combo: { more: "More combo charts…", sec: [["Combo", ["combo"]]] }
    };
    function family(k) {
        var f = FAMILIES[k]; if (!f) return "";
        return f.sec.map(function (sec) { return "<div class='wb-gal-head'>" + esc(sec[0]) + "</div><div class='wb-gal-row'>" + sec[1].map(function (t) { return "<button type='button' class='wb-gal-tile' data-cmd='chartAdd' data-arg='" + t + "' title='" + esc(NAMES[t] || t) + "' aria-label='" + esc(NAMES[t] || t) + "'>" + (ICON[t] ? ICON[t]() : "") + "</button>"; }).join("") + "</div>"; }).join("") +
            "<button type='button' class='vk-rmi wb-gal-more' data-cmd='chAllTypes'><i class='fa fa-th fa-fw'></i> " + esc(f.more) + "</button>";
    }
    WB.chartIcon = function (t) { return ICON[t] ? ICON[t]() : ""; };

    // Recommended charts: real previews of the selected data
    function recommend() {
        var g = WB.selOrRegion ? WB.selOrRegion() : WB.range(), el = document.getElementById("wbRecGal"); if (!el) return;
        if (g.c1 === g.c2 && g.r1 === g.r2) { el.innerHTML = "<p class='wb-gal-note'>Select a table first: a column of labels and one or more columns of numbers. Then the best charts for it appear here.</p>"; return; }
        var cols = g.c2 - g.c1, rows = g.r2 - g.r1, firstNum = true;
        for (var r = g.r1 + 1; r <= Math.min(g.r2, g.r1 + 6); r++) { if (typeof WB.val(E.addr(g.c1, r)) !== "number") firstNum = false; }
        var list = firstNum && cols >= 1 ? ["scatter", "scatterSmoothMk", "column", "linePlain", "bar", "area"] : cols >= 2 ? ["column", "line", "bar", "colStack", "combo", "area"] : rows <= 7 ? ["pie", "doughnut", "column", "bar", "funnel", "treemap"] : ["column", "line", "bar", "area", "waterfall", "histogram"];
        el.innerHTML = list.map(function (t) { var mini = { id: "rec" + t, type: t, range: E.rangeStr(g), legend: false, fontSize: 7, gridlines: false }; var pic = ""; try { pic = WB.svgChart(mini, WB.si, 170, 104); } catch (x) { pic = ICON[t] ? ICON[t]() : ""; } return "<button type='button' class='wb-rec-tile' data-cmd='chartAdd' data-arg='" + t + "'>" + pic + "<small>" + esc(NAMES[t] || t) + "</small></button>"; }).join("");
    }
    document.addEventListener("pointerdown", function (e) { var b = e.target.closest && e.target.closest("#wbRecMenu [data-rmenu]"); if (b) recommend(); }, true);
    VK.on("chAllTypes", function () { if (VK.handlers.chType && WB.selObj && WB.selObj() && WB.selObj().kind === "chart") { VK.handlers.chType(); return; } allTypes(); });
    function allTypes() {
        var g = WB.selOrRegion ? WB.selOrRegion() : WB.range(), rng = E.rangeStr(g);
        WB.panel("Insert a chart", "bar-chart", "<div class='wb-chtypes'>" + WB.CHART_TYPES.map(function (x) { var mini = { id: "all" + x[0], type: x[0], range: rng, legend: false, fontSize: 7, gridlines: false }, pic; try { pic = g.c1 === g.c2 && g.r1 === g.r2 ? ICON[x[0]] ? ICON[x[0]]() : "" : WB.svgChart(mini, WB.si, 150, 92); } catch (er) { pic = ""; } return "<button type='button' class='wb-chtype' data-cmd='chAllPick' data-arg='" + x[0] + "'>" + pic + "<small>" + esc(x[1]) + "</small></button>"; }).join("") + "</div>", null, null, "760px");
    }
    VK.on("chAllPick", function (t) { WB.close("wbxDialog"); VK.handlers.chartAdd(t); });

    // ------------------------------------------------------------ Page Layout galleries
    var PAPERS = [
        ["A4", 21, 29.7], ["A3", 29.7, 42], ["A5", 14.8, 21], ["A6", 10.5, 14.8], ["Letter", 21.59, 27.94], ["Legal", 21.59, 35.56], ["Tabloid", 27.94, 43.18],
        ["Executive", 18.41, 26.67], ["Statement", 13.97, 21.59], ["Folio", 21.59, 33.02], ["B4 (JIS)", 25.7, 36.4], ["B5 (JIS)", 18.2, 25.7],
        ["Envelope DL", 11, 22], ["Envelope C5", 16.2, 22.9], ["Envelope #10", 10.47, 24.13], ["Index card", 10.16, 15.24]
    ];
    var MARGINS = [
        ["normal", "Normal", { t: 1.91, b: 1.91, l: 1.78, r: 1.78, h: .76, f: .76 }],
        ["wide", "Wide", { t: 2.54, b: 2.54, l: 2.54, r: 2.54, h: 1.27, f: 1.27 }],
        ["narrow", "Narrow", { t: 1.91, b: 1.91, l: .64, r: .64, h: .76, f: .76 }],
        ["tight", "Tight", { t: 1, b: 1, l: 1, r: 1, h: .5, f: .5 }],
        ["binding", "Room for binding", { t: 1.91, b: 1.91, l: 3, r: 1.5, h: .76, f: .76 }]
    ];
    WB.PAPERS = {}; PAPERS.forEach(function (p) { WB.PAPERS[p[0]] = [p[1], p[2]]; });
    WB.MARGINS = {}; MARGINS.forEach(function (m) { WB.MARGINS[m[0]] = m[2]; });
    function cm(v) { return (Math.round(v * 100) / 100) + " cm"; }
    function pagePic(w, h, m, sel) {
        // a page drawn to scale, with dashed margin lines and a few text lines
        var k = 44 / Math.max(w, h), W = w * k, H = h * k, x = (48 - W) / 2, y = (48 - H) / 2, s = "<svg viewBox='0 0 48 48' width='48' height='48' aria-hidden='true'><rect x='" + (x + 1.5) + "' y='" + (y + 1.5) + "' width='" + W + "' height='" + H + "' rx='1.5' fill='rgba(17,92,69,.14)'/><rect x='" + x + "' y='" + y + "' width='" + W + "' height='" + H + "' rx='1.5' fill='#fff' stroke='" + (sel ? "#115C45" : "#9AA0BD") + "' stroke-width='" + (sel ? 1.6 : 1) + "'/>";
        if (m) {
            var mx = x + m.l * k, my = y + m.t * k, mw = W - (m.l + m.r) * k, mh = H - (m.t + m.b) * k;
            s += "<rect x='" + mx + "' y='" + my + "' width='" + mw + "' height='" + mh + "' fill='rgba(26,138,100,.07)' stroke='#1A8A64' stroke-dasharray='2 1.5' stroke-width='.8'/>";
            for (var i = 0; i < 5; i++) { var ly = my + 3 + i * (mh - 4) / 5; s += "<line x1='" + (mx + 2) + "' x2='" + (mx + mw - 2 - (i === 4 ? mw / 3 : 0)) + "' y1='" + ly + "' y2='" + ly + "' stroke='#B8BDD6' stroke-width='1'/>"; }
        } else {
            for (var j = 0; j < 4; j++) { var yy = y + 5 + j * (H - 8) / 4; s += "<line x1='" + (x + 4) + "' x2='" + (x + W - 4 - (j === 3 ? W / 3 : 0)) + "' y1='" + yy + "' y2='" + yy + "' stroke='#B8BDD6' stroke-width='1'/>"; }
        }
        return s + "</svg>";
    }
    function fillPage() {
        var p = (WB.sh().page) || {}, size = WB.PAPERS[p.size] || WB.PAPERS.A4, land = p.orientation === "landscape", pw = land ? size[1] : size[0], ph = land ? size[0] : size[1];
        var cur = typeof p.margins === "object" && p.margins ? "custom" : (p.margins || "normal");
        var el = document.querySelector("[data-wb-pg='margins']");
        if (el) el.innerHTML = MARGINS.concat(p.lastCustom ? [["last", "Last custom setting", p.lastCustom]] : []).map(function (m) {
            var v = m[2], on = m[0] === cur || (m[0] === "last" && cur === "custom");
            return "<button type='button' class='wb-pg-opt" + (on ? " on" : "") + "' data-cmd='pageMargins' data-arg='" + m[0] + "'>" + pagePic(pw, ph, v, on) + "<span class='wb-pg-txt'><b>" + esc(m[1]) + "</b><span class='wb-pg-grid'><i>Top</i><em>" + cm(v.t) + "</em><i>Bottom</i><em>" + cm(v.b) + "</em><i>Left</i><em>" + cm(v.l) + "</em><i>Right</i><em>" + cm(v.r) + "</em><i>Header</i><em>" + cm(v.h) + "</em><i>Footer</i><em>" + cm(v.f) + "</em></span></span></button>";
        }).join("") + "<button type='button' class='vk-rmi wb-gal-more' data-cmd='pageMarginsCustom'><i class='fa fa-sliders fa-fw'></i> Custom margins…</button>";
        el = document.querySelector("[data-wb-pg='orient']");
        if (el) el.innerHTML = [["portrait", "Portrait", "Tall pages", size[0], size[1]], ["landscape", "Landscape", "Wide pages", size[1], size[0]]].map(function (o) {
            var on = (p.orientation || "portrait") === o[0];
            return "<button type='button' class='wb-pg-opt wb-pg-or" + (on ? " on" : "") + "' data-cmd='pageOrient' data-arg='" + o[0] + "'>" + pagePic(o[3], o[4], null, on) + "<span class='wb-pg-txt'><b>" + o[1] + "</b><small>" + o[2] + " · " + cm(o[3]).replace(" cm", "") + " × " + cm(o[4]) + "</small></span></button>";
        }).join("");
        el = document.querySelector("[data-wb-pg='size']");
        if (el) el.innerHTML = PAPERS.map(function (q) {
            var on = (p.size || "A4") === q[0];
            return "<button type='button' class='wb-pg-opt wb-pg-sz" + (on ? " on" : "") + "' data-cmd='pageSize' data-arg='" + esc(q[0]) + "'>" + pagePic(q[1], q[2], null, on) + "<span class='wb-pg-txt'><b>" + esc(q[0]) + "</b><small>" + cm(q[1]).replace(" cm", "") + " × " + cm(q[2]) + "</small></span></button>";
        }).join("");
    }
    document.addEventListener("pointerdown", function (e) { var b = e.target.closest && e.target.closest("[data-rmenu]"); if (b && b.parentNode && b.parentNode.querySelector("[data-wb-pg]")) fillPage(); }, true);
    VK.on("pageMarginsCustom", function () {
        var p = WB.sh().page, m = typeof p.margins === "object" && p.margins ? p.margins : (WB.MARGINS[p.margins] || WB.MARGINS.normal);
        function f(k, label) { return "<label class='wb-mfield'><span>" + label + "</span><input type='number' step='0.1' min='0' max='10' id='wbm_" + k + "' value='" + m[k] + "'> cm</label>"; }
        WB.panel("Custom margins", "columns", "<div class='wb-mgrid'>" + f("t", "Top") + f("b", "Bottom") + f("l", "Left") + f("r", "Right") + f("h", "Header") + f("f", "Footer") + "</div><p class='vk-muted'>Measured from the edge of the paper. Header and footer sit inside the top and bottom margins.</p>", "Apply", function () {
            var v = {}; ["t", "b", "l", "r", "h", "f"].forEach(function (k) { v[k] = Math.max(0, Math.min(10, +document.getElementById("wbm_" + k).value || 0)); });
            if (!WB.mark()) return; WB.sh().page.margins = v; WB.sh().page.lastCustom = v; WB.changed(); VK.toast("Custom margins set.", "success"); if (WB.pageBreaks) WB.pageBreaks();
        }, "460px");
    });


    // ------------------------------------------------------------ Page Layout › Arrange
    var KIND = { charts: "Chart", images: "Picture", shapes: "Shape" };
    function allObjs() {
        var s = WB.sh(), list = [], i = 0;
        WB.objLists.forEach(function (k) { (s[k] || []).forEach(function (o) { list.push({ o: o, k: k, at: i++ }); }); });
        list.sort(function (a, b) { var za = a.o.z == null ? a.at : a.o.z, zb = b.o.z == null ? b.at : b.o.z; return za - zb || a.at - b.at; });
        return list;
    }
    WB.viewBox = function () { var sc = document.getElementById("scroll"), z = (+VK.zoom || 100) / 100; if (!sc) return null; return { x: sc.scrollLeft / z, y: sc.scrollTop / z, w: sc.clientWidth / z, h: sc.clientHeight / z }; };
    VK.on("objOrder", function (dir) {
        var sel = WB.selObj && WB.selObj(); if (!sel) { VK.toast("Click a chart, picture or shape first.", "info"); return; }
        var list = allObjs(), i = -1; list.forEach(function (x, j) { if (x.o === sel.o) i = j; }); if (i < 0) return;
        var it = list.splice(i, 1)[0];
        if (dir === "front") list.push(it); else if (dir === "back") list.unshift(it); else if (dir === "fwd") list.splice(Math.min(list.length, i + 1), 0, it); else list.splice(Math.max(0, i - 1), 0, it);
        if (!WB.mark()) return; list.forEach(function (x, j) { x.o.z = j; }); WB.commit();
    });
    VK.on("objRotate", function (d) {
        var sel = WB.selObj && WB.selObj(); if (!sel) { VK.toast("Click a shape or picture first.", "info"); return; }
        if (sel.kind === "chart") { VK.toast("Charts stay upright. Turning works for shapes and pictures.", "info"); return; }
        if (!WB.mark()) return; var o = sel.o; if (d === "h") o.flipH = !o.flipH; else if (d === "v") o.flipV = !o.flipV; else o.rot = ((o.rot || 0) + (+d) + 360) % 360; WB.commit();
    });
    function paneHtml() {
        var list = allObjs().reverse(), selId = (WB.selObj && WB.selObj()) ? WB.selObj().o.id : "";
        if (!list.length) return "<p class='vk-muted'>There are no charts, pictures or shapes on this sheet yet.</p>";
        return "<p class='vk-muted'>Top of the list is the top layer. Click a name to pick it; the eye shows or hides it.</p><div class='wb-selpane'>" + list.map(function (x) {
            var name = x.o.name || x.o.title || (KIND[x.k] || "Object") + " " + x.o.id.replace(/^\D+/, "");
            return "<div class='wb-selrow" + (x.o.id === selId ? " on" : "") + (x.o.hide ? " off" : "") + "'><button type='button' class='wb-selname' data-cmd='selPanePick' data-arg='" + esc(x.o.id) + "'><i class='fa fa-" + (x.k === "charts" ? "bar-chart" : x.k === "images" ? "picture-o" : "square-o") + " fa-fw'></i> " + esc(String(name).slice(0, 40)) + "</button><button type='button' class='wb-seleye' data-cmd='selPaneEye' data-arg='" + esc(x.o.id) + "' title='" + (x.o.hide ? "Show" : "Hide") + "'><i class='fa fa-" + (x.o.hide ? "eye-slash" : "eye") + "'></i></button></div>";
        }).join("") + "</div><div class='wb-selbar'><button type='button' class='vk-btn vk-btn-ghost' data-cmd='selPaneAll' data-arg='show'>Show all</button><button type='button' class='vk-btn vk-btn-ghost' data-cmd='selPaneAll' data-arg='hide'>Hide all</button></div>";
    }
    function paneRefresh() { var b = document.getElementById("wbxBody"); if (b && document.getElementById("wbxDialog").open) b.innerHTML = paneHtml(); }
    VK.on("selPane", function () { WB.panel("Selection pane", "list-ul", paneHtml(), null, null, "420px"); });
    VK.on("selPanePick", function (id) { var o = WB.objById(id); if (!o) return; if (o.hide) { if (!WB.mark()) return; delete o.hide; WB.changed(); } var layer = document.querySelector("[data-obj='" + id + "']"); if (layer && layer.parentNode) layer.parentNode.setAttribute("data-sel", id); if (WB.drawObjects) WB.drawObjects(); if (WB.syncCtx) WB.syncCtx(); paneRefresh(); });
    VK.on("selPaneEye", function (id) { var o = WB.objById(id); if (!o || !WB.mark()) return; if (o.hide) delete o.hide; else o.hide = true; WB.commit(); paneRefresh(); });
    VK.on("selPaneAll", function (how) { if (!WB.mark()) return; allObjs().forEach(function (x) { if (how === "hide") x.o.hide = true; else delete x.o.hide; }); WB.commit(); paneRefresh(); });
    // the Scale menu shows the current scale
    var oldMore = WB.moreToggles;
    WB.moreToggles = function () { if (oldMore) oldMore(); var el = document.getElementById("wbScaleNow"), p = WB.sh().page || {}; if (el) el.textContent = (!p.fit || p.fit === "none") ? (p.scale || 100) + "%" : p.fit === "page" ? "Fit page" : "Fit width"; };

    // fill the chart galleries once the ribbon is there
    function fillCharts() { [].forEach.call(document.querySelectorAll("[data-wb-chfam]"), function (el) { el.innerHTML = family(el.getAttribute("data-wb-chfam")); }); }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fillCharts); else fillCharts();
})();
