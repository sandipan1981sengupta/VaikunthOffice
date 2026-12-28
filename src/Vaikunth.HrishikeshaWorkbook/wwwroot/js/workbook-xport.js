/* Hrishikesha Workbook · what the browser adds when a workbook is downloaded as .xlsx, so Excel gets the real thing:
   charts as Excel charts linked to their cells (with the values as a cache), shapes and text boxes as Excel shapes,
   PivotTables as Excel PivotTables, page margins/scale/breaks, and pictures of what Excel has no native form for
   (icons, signature lines, WordArt looks, slicers, timelines, and chart kinds Excel 2007 charts can't draw).
   The saved file is not changed: this only goes into the export request (sheet.xport). Our own code. ES5 only. */
(function () {
    "use strict";
    var E = window.WBE, WB = window.WB;
    if (!E || !WB || !window.VK) return;

    var CHARTEX = { waterfall: 1, funnel: 1, histogram: 1, treemap: 1 };
    var NATIVE = { column: 1, colStack: 1, colPct: 1, bar: 1, barStack: 1, barPct: 1, line: 1, lineSmooth: 1, linePlain: 1, lineStack: 1, linePct: 1,
        area: 1, areaStack: 1, areaPct: 1, pie: 1, pie3d: 1, pieExplode: 1, doughnut: 1, scatter: 1, scatterLineMk: 1, scatterLine: 1, scatterSmoothMk: 1, scatterSmooth: 1,
        radar: 1, combo: 1, column3d: 1, colStack3d: 1, colPct3d: 1, bar3d: 1, barStack3d: 1, barPct3d: 1 };
    var PRESET = { rect: 1, round: 1, ellipse: 1, triangle: 1, rtri: 1, diamond: 1, parallel: 1, trapezoid: 1, pentagon: 1, hexagon: 1, octagon: 1, plus: 1, heart: 1, moon: 1, can: 1, frame: 1,
        arrowR: 1, arrowL: 1, arrowU: 1, arrowD: 1, arrowLR: 1, chevron: 1, pentArrow: 1, uturn: 1, star4: 1, star5: 1, star6: 1, star8: 1, burst: 1, seal: 1, ribbon: 1, speech: 1, thought: 1,
        callR: 1, note: 1, process: 1, decision: 1, terminal: 1, data: 1, doc: 1, store: 1, line: 1, arrowLine: 1, dblArrow: 1, elbow: 1, curve: 1, brace: 1, textbox: 1 };

    function val(si, a) { return E.value(si, a); }
    function rng(si, c1, r1, c2, r2) { return { si: si, range: E.rangeStr({ c1: c1, r1: r1, c2: c2, r2: r2 }) }; }
    function isLabel(si, c, r) { var v = val(si, E.addr(c, r)); return typeof v === "string" || ((WB.book.sheets[si].cells[E.addr(c, r)] || {}).format === "date"); }

    /** The cells behind each series, worked out the same way the chart on the sheet reads them. */
    function chartRefs(ch, si) {
        var out = { cats: null, xs: null, series: [] }, sh = WB.book.sheets[si];
        if (String(ch.range || "").indexOf(",") > 0) {
            var areas = String(ch.range).split(",").map(function (x) { return E.parseRange(x.trim()); });
            if (areas.some(function (g) { return !g; }) || areas.length < 2) return null;
            var a0 = areas[0];
            if (a0.r1 === a0.r2 && a0.c2 > a0.c1) {
                out.cats = rng(si, a0.c1 + 1, a0.r1, a0.c2, a0.r1);
                areas.slice(1).forEach(function (g) { for (var r = g.r1; r <= g.r2; r++) out.series.push({ name: rng(si, g.c1, r, g.c1, r), vals: rng(si, a0.c1 + 1, r, a0.c2, r) }); });
                return out;
            }
            var head = typeof val(si, E.addr(areas[1].c1, a0.r1)) === "string", r0 = a0.r1 + (head ? 1 : 0);
            out.cats = rng(si, a0.c1, r0, a0.c1, a0.r2);
            areas.slice(1).forEach(function (g) { for (var c = g.c1; c <= g.c2; c++) out.series.push({ name: head ? rng(si, c, a0.r1, c, a0.r1) : null, vals: rng(si, c, r0, c, a0.r2) }); });
            return out;
        }
        var g2 = E.parseRange(ch.range); if (!g2) return null;
        var headRow = false, labelCol = false, c2, r2;
        for (c2 = g2.c1 + (g2.c2 > g2.c1 ? 1 : 0); c2 <= g2.c2; c2++) if (typeof val(si, E.addr(c2, g2.r1)) === "string" && val(si, E.addr(c2, g2.r1)) !== "") headRow = true;
        if (g2.c2 > g2.c1) for (r2 = g2.r1 + (headRow ? 1 : 0); r2 <= g2.r2; r2++) if (isLabel(si, g2.c1, r2)) labelCol = true;
        var scatter = /^scatter/.test(ch.type); if (scatter) labelCol = g2.c2 > g2.c1;
        var rr0 = g2.r1 + (headRow ? 1 : 0), cS = g2.c1 + (labelCol ? 1 : 0);
        if (ch.byRow && !scatter) {
            if (headRow) out.cats = rng(si, cS, g2.r1, g2.c2, g2.r1);
            for (r2 = rr0; r2 <= g2.r2; r2++) out.series.push({ name: labelCol ? rng(si, g2.c1, r2, g2.c1, r2) : null, vals: rng(si, cS, r2, g2.c2, r2) });
            return out;
        }
        if (labelCol) { if (scatter) out.xs = rng(si, g2.c1, rr0, g2.c1, g2.r2); else out.cats = rng(si, g2.c1, rr0, g2.c1, g2.r2); }
        for (c2 = cS; c2 <= g2.c2; c2++) out.series.push({ name: headRow ? rng(si, c2, g2.r1, c2, g2.r1) : null, vals: rng(si, c2, rr0, c2, g2.r2) });
        void sh; return out;
    }

    function chartData(ch, si) {   // the values the chart shows now (cached in the file for viewers that don't calculate)
        var d = WB.chartData(ch, ch.srcSheet != null ? ch.srcSheet : si); if (!d) return null;
        if (ch.byRow && d.series.length && !/^scatter/.test(ch.type)) {
            var labels = d.series.map(function (s) { return s.name; });
            d = { labels: labels, series: d.labels.map(function (l, i) { return { name: l, values: d.series.map(function (s) { return s.values[i]; }) }; }), xs: null };
        }
        return d;
    }

    function svgPng(svg, w, h) {
        return new Promise(function (ok) {
            var img = new Image(), sc = 2;
            img.onload = function () { var c = document.createElement("canvas"); c.width = Math.round(w * sc); c.height = Math.round(h * sc); var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); try { ok(c.toDataURL("image/png")); } catch (e) { ok(null); } };
            img.onerror = function () { ok(null); };
            var s = svg.indexOf("xmlns=") < 0 ? svg.replace("<svg", "<svg xmlns='http://www.w3.org/2000/svg'") : svg;
            img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s);
        });
    }
    function snap(id) {   // a picture of an object drawn on the current sheet
        var el = document.querySelector("#layer [data-obj='" + id + "']"); if (!el) return Promise.resolve(null);
        var sel = el.classList.contains("sel"); el.classList.remove("sel");
        return VK.html2canvas(el, { backgroundColor: null, scale: 2 }).then(function (c) { if (sel) el.classList.add("sel"); return c.toDataURL("image/png"); }, function () { if (sel) el.classList.add("sel"); return null; });
    }

    function sheetXport(s, si, pics) {
        var x = { charts: [], shapes: [], pics: [], pivots: [], margins: null };
        // page: custom margins as numbers, scale, manual breaks
        var p = s.page || {};
        if (p.margins && typeof p.margins === "object") x.margins = p.margins;
        else { var M = { normal: [1.91, 1.91, 1.78, 1.78, .76, .76], wide: [2.54, 2.54, 2.54, 2.54, 1.27, 1.27], narrow: [1.91, 1.91, .64, .64, .76, .76], tight: [1, 1, 1, 1, .5, .5], binding: [1.91, 1.91, 3, 1.5, .76, .76] }[p.margins || "normal"]; if (M) x.margins = { t: M[0], b: M[1], l: M[2], r: M[3], h: M[4], f: M[5] }; }
        x.scale = p.scale || null; x.breaks = (p.breaks || []).slice(); x.paper = p.size || "A4";
        var order = 0;
        (s.charts || []).forEach(function (ch) {
            if (ch.hide) return;
            var csi = ch.srcSheet != null ? ch.srcSheet : si, base = { x: ch.x, y: ch.y, w: ch.w, h: ch.h, z: ch.z != null ? ch.z : order++ };
            var refs = NATIVE[ch.type] || CHARTEX[ch.type] ? chartRefs(ch, csi) : null, d = chartData(ch, csi);
            if (NATIVE[ch.type] && refs && d && refs.series.length) {
                var pal = WB.chartPalOf ? WB.chartPalOf(ch) : WB.CHART_PAL;
                x.charts.push({ x: base.x, y: base.y, w: base.w, h: base.h, z: base.z, type: ch.type, title: ch.showTitle ? (ch.title || "Chart") : "", legend: ch.legend === false ? "none" : (ch.legendPos || "bottom"),
                    labels: !!ch.labels, gridlines: ch.gridlines !== false, xTitle: ch.axisTitles ? (ch.xTitle || "") : "", yTitle: ch.axisTitles ? (ch.yTitle || "") : "", colors: pal.slice(0, 12), explode: !!(ch.explode || ch.type === "pieExplode"),
                    cats: refs.cats, xs: refs.xs, catVals: d.labels.map(String), xVals: d.xs,
                    series: refs.series.map(function (sr, i) { var ds = d.series[i] || { name: "Series " + (i + 1), values: [] }; return { name: sr.name, nameText: ds.name, vals: sr.vals, values: ds.values }; }) });
            } else if (CHARTEX[ch.type] && refs && d && refs.series.length && (refs.cats || ch.type === "histogram")) {
                // Excel 2016 chart kinds: the real chart, with our picture kept as the stand-in for older programs
                var pal2 = WB.chartPalOf ? WB.chartPalOf(ch) : WB.CHART_PAL, s0 = refs.series[0], d0 = d.series[0] || { name: "Series 1", values: [] };
                var cx = { x: base.x, y: base.y, w: base.w, h: base.h, z: base.z, type: ch.type, title: ch.showTitle ? (ch.title || "Chart") : "", legend: ch.legend === false ? "none" : (ch.legendPos || "bottom"),
                    labels: !!ch.labels, gridlines: ch.gridlines !== false, colors: pal2.slice(0, 12), cats: refs.cats, catVals: d.labels.map(String),
                    series: [{ name: s0.name, nameText: d0.name, vals: s0.vals, values: d0.values }], bins: ch.bins || null, png: null };
                x.charts.push(cx);
                pics.push({ x: x, si: si, o: base, svg: WB.svgChart(ch, si, ch.w, ch.h), name: ch.title || "Chart", cx: cx });
            } else pics.push({ x: x, si: si, o: base, svg: WB.svgChart(ch, si, ch.w, ch.h), name: ch.title || "Chart" });
        });
        (s.shapes || []).forEach(function (o) {
            if (o.hide) return;
            var z = o.z != null ? o.z : order++;
            if (PRESET[o.shape] && o.wa == null) {
                x.shapes.push({ shape: o.shape, x: o.x, y: o.y, w: o.w, h: o.h, z: z, rot: o.rot || 0, flipH: !!o.flipH, flipV: !!o.flipV, fill: o.fill || (o.shape === "textbox" ? "none" : "#127A4F"), line: o.line || (o.shape === "textbox" ? "none" : null), lineW: o.lineW, dash: o.dash || null, alpha: o.alpha,
                    text: o.text || "", color: o.color || null, size: o.size || 16, bold: !!o.bold, italic: !!o.italic, align: o.align || (o.shape === "textbox" ? "left" : "center"), valign: o.valign || "middle", font: o.font || null, name: o.name || null });
            } else pics.push({ x: x, si: si, o: { x: o.x, y: o.y, w: o.w, h: o.h, z: z }, id: o.id, name: o.name || o.shape });
        });
        var native = {};
        (s.pivots || []).forEach(function (pv) {
            if ((pv.calcF && pv.calcF.length) || (pv.calcI && pv.calcI.length) || !pv.vals || !pv.vals.length) return;
            if (pv.vals.some(function (v) { return v.show; })) return;
            native[pv.id] = pv.name;
        });
        x.slicers = [];
        (s.slicers || []).forEach(function (sl) {
            if (sl.hide) return;
            var o = { x: sl.x, y: sl.y, w: sl.w, h: sl.h, z: sl.z != null ? sl.z : order++ }, nm = (sl.kind === "timeline" ? "Timeline " : "Slicer ") + sl.field;
            var real = sl.kind !== "timeline" && (sl.pivot ? !!native[sl.pivot] : !!(sl.table && (s.tables || []).some(function (t) { return t.name === sl.table; })));
            if (!real) { pics.push({ x: x, si: si, o: o, id: sl.id, name: nm }); return; }
            var it = { x: o.x, y: o.y, w: o.w, h: o.h, z: o.z, field: sl.field, table: sl.pivot ? null : sl.table, pivot: sl.pivot ? native[sl.pivot] : null, caption: sl.field, sel: sl.sel ? sl.sel.slice() : null, color: sl.color || null, png: null };
            x.slicers.push(it);
            pics.push({ x: x, si: si, o: o, id: sl.id, name: nm, cx: it });
        });
        (s.pivots || []).forEach(function (pv) {
            if ((pv.calcF && pv.calcF.length) || (pv.calcI && pv.calcI.length) || !pv.vals || !pv.vals.length) return;   // those stay as the worked-out cells
            if (pv.vals.some(function (v) { return v.show; })) return;
            x.pivots.push({ name: pv.name, srcSi: pv.src.si, srcRange: pv.src.range, at: pv.at, out: pv.out, rows: pv.rows.slice(), cols: pv.cols.slice(), vals: pv.vals.map(function (v) { return { f: v.f, agg: v.agg || "sum" }; }), filters: Object.keys(pv.filters || {}), grand: pv.grand !== false });
        });
        return x;
    }

    /** The content for the export request: the saved JSON plus sheet.xport. Returns a promise of a JSON string. */
    VK.exportContent = function () {
        var o = JSON.parse(VK.getContent()), pics = [];
        (o.sheets || []).forEach(function (s, si) {
            var live = WB.book.sheets[si] || s;
            s.xport = sheetXport(live, si, pics);
            if (s.page && typeof s.page.margins === "object") s.page.margins = "custom";
        });
        delete o.versions;
        // pictures: charts come from their SVG; the rest are drawn from the sheet they're on
        var keepSi = WB.si, scrollEl = document.getElementById("scroll"), st = scrollEl ? [scrollEl.scrollLeft, scrollEl.scrollTop] : null, keepCur = WB.cur ? WB.cur() : null;
        var bySheet = {}; pics.forEach(function (p) { (bySheet[p.si] = bySheet[p.si] || []).push(p); });
        var chain = Promise.resolve();
        Object.keys(bySheet).forEach(function (k) {
            chain = chain.then(function () {
                var list = bySheet[k], needDom = list.some(function (p) { return !p.svg; });
                if (needDom && +k !== WB.si) { WB.showHidden = true; WB.goSheet(+k); WB.showHidden = false; }
                return list.reduce(function (pr, p) {
                    return pr.then(function () { return p.svg ? svgPng(p.svg, p.o.w, p.o.h) : snap(p.id); }).then(function (png) { if (png && p.cx) { p.cx.png = png; return; } if (png) p.x.pics.push({ x: p.o.x, y: p.o.y, w: p.o.w, h: p.o.h, z: p.o.z, src: png, name: p.name }); });
                }, new Promise(function (ok) { setTimeout(ok, needDom ? 120 : 0); }));
            });
        });
        return chain.then(function () {
            if (WB.si !== keepSi) { WB.goSheet(keepSi); if (keepCur) WB.select(keepCur.c, keepCur.r); if (st) { scrollEl.scrollLeft = st[0]; scrollEl.scrollTop = st[1]; } }
            return JSON.stringify(o);
        });
    };
})();
