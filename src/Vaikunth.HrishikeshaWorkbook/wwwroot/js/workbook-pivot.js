/* Hrishikesha Workbook · PivotTables, the PivotTable Analyze tab, the field list, PivotCharts, slicers and timelines.
   A pivot lives on the sheet that shows it: sheet.pivots = [{ id, name, src: { si, range }, at, rows, cols, vals: [{ f, agg, show }],
   filters: { field: [hidden values] }, grand, color, out }]. Its cells are written as plain values, so they print, copy
   and download to Excel like any other cells; Refresh works them out again from the source. Slicers and timelines are
   objects on the sheet (sheet.slicers) that filter a table or a pivot. Our own design and wording. ES5 only. */
(function () {
    "use strict";
    var E = window.WBE, WB = window.WB, on = VK.on, layer = document.getElementById("layer");
    function sh() { return WB.sh(); }
    function esc(s) { return WB.esc(s); }
    function uid(p) { return p + Math.random().toString(36).slice(2, 9); }
    function hex(c) { var m = /rgb\((\d+),(\d+),(\d+)\)/.exec(c); return m ? "#" + [m[1], m[2], m[3]].map(function (x) { return ("0" + (+x).toString(16)).slice(-2); }).join("") : c; }
    function light(c, t) { return hex(WB.mixColor(c, "#FFFFFF", t)); }
    if (WB.objLists.indexOf("slicers") < 0) WB.objLists.push("slicers");
    var AGG = { sum: "Sum", count: "Count", avg: "Average", max: "Max", min: "Min", distinct: "Distinct count" };

    // ------------------------------------------------------------ reading the source
    function source(p) {
        var s = WB.book.sheets[p.src.si]; if (!s) return null;
        var g = E.parseRange(p.src.range); if (!g) return null;
        var head = [], rows = [];
        for (var c = g.c1; c <= g.c2; c++) { var h = String(WB.val(E.addr(c, g.r1), p.src.si) || ""); head.push(h || "Column " + E.colName(c)); }
        for (var r = g.r1 + 1; r <= g.r2; r++) {
            var row = [], any = false;
            for (c = g.c1; c <= g.c2; c++) { var a = E.addr(c, r), v = WB.val(a, p.src.si); if (v !== "") any = true; row.push({ v: v, t: WB.show(v, s.cells[a]) }); }
            if (any) rows.push(row);
        }
        return { head: head, rows: rows, g: g };
    }
    WB.pivotSource = source;
    function idx(src, f) { return src.head.indexOf(f); }
    function cmpKey(a, b) { var x = +a, y = +b; if (!isNaN(x) && !isNaN(y) && a !== "" && b !== "") return x - y; return String(a).localeCompare(String(b), undefined, { numeric: true }); }

    // ------------------------------------------------------------ working out a pivot
    // calculated fields and items: a formula over field names (or item names), worked out with the sheet's own engine.
    // Names may be written bare or in single quotes ('Unit price'); the longest name wins.
    function swapNames(formula, names) {
        var src = String(formula || "").replace(/^\s*=/, ""), out = "", i = 0, used = [];
        var sorted = names.map(function (n, k) { return { n: String(n), k: k }; }).filter(function (x) { return x.n !== ""; }).sort(function (a, b) { return b.n.length - a.n.length; });
        function word(ch) { return !!ch && /[A-Za-z0-9_.]/.test(ch); }
        while (i < src.length) {
            var ch = src[i];
            if (ch === '"') { var j = src.indexOf('"', i + 1); while (j > 0 && src[j + 1] === '"') j = src.indexOf('"', j + 2); if (j < 0) j = src.length - 1; out += src.slice(i, j + 1); i = j + 1; continue; }
            if (ch === "'") { var e = i + 1, nm = ""; while (e < src.length) { if (src[e] === "'") { if (src[e + 1] === "'") { nm += "'"; e += 2; continue; } break; } nm += src[e++]; }
                var hit = sorted.filter(function (x) { return x.n.toLowerCase() === nm.toLowerCase(); })[0];
                if (hit && src[e + 1] !== "!") { out += " _PV" + hit.k + " "; used.push(hit.k); i = e + 1; continue; } }
            if (!word(src[i - 1])) {
                var low = src.slice(i).toLowerCase(), got = null;
                for (var q = 0; q < sorted.length; q++) { var n = sorted[q].n.toLowerCase(); if (low.indexOf(n) === 0 && !word(src[i + n.length]) && src.slice(i + n.length).replace(/^\s+/, "")[0] !== "(") { got = sorted[q]; break; } }
                if (got) { out += " _PV" + got.k + " "; used.push(got.k); i += got.n.length; continue; }
            }
            out += ch; i++;
        }
        return { expr: out, used: used };
    }
    WB.pivotSwapNames = swapNames;
    function runCalc(compiled, values, si) {
        var vars = {}; compiled.used.forEach(function (k) { var v = values(k); vars["_PV" + k] = v === "" || v == null ? 0 : v; });
        try { var r = E.run(compiled.expr, si, { vars: vars, up: null }); if (r && r.rows) r = r.rows[0][0]; return E.isErr(r) ? r.e : r; } catch (ex) { return E.isErr(ex) ? ex.e : "#NAME?"; }
    }
    function calcField(p, f) { return (p.calcF || []).filter(function (c) { return c.name === f; })[0] || null; }
    WB.pivotCalcField = calcField;
    function compute(p) {
        var src = source(p); if (!src) return null;
        var fi = {}; src.head.forEach(function (h, i) { fi[h] = i; });
        var si = p.src.si, nc = src.head.length;
        var cf = p.vals.map(function (vf) { var c = calcField(p, vf.f); return c ? swapNames(c.formula, src.head) : null; });
        var rows = src.rows.filter(function (row) { return Object.keys(p.filters || {}).every(function (f) { var hide = p.filters[f] || [], i = fi[f]; return i == null || hide.indexOf(row[i].t) < 0; }); });
        var rKey = function (row) { return p.rows.map(function (f) { return fi[f] != null ? row[fi[f]].t : ""; }).join("\u0001"); };
        var cKey = function (row) { return p.cols.map(function (f) { return fi[f] != null ? row[fi[f]].t : ""; }).join("\u0001"); };
        var rk = {}, ck = {}, cells = {}, needSums = cf.some(function (x) { return !!x; });
        rows.forEach(function (row) {
            var r = rKey(row), c = cKey(row); rk[r] = 1; ck[c] = 1;
            [[r, c], [r, "\u0002"], ["\u0002", c], ["\u0002", "\u0002"]].forEach(function (k) {
                var key = k[0] + "\u0003" + k[1], b = cells[key];
                if (!b) { b = cells[key] = p.vals.map(function () { return { s: 0, n: 0, mx: -Infinity, mn: Infinity, d: {} }; }); if (needSums) { b.cs = []; for (var z = 0; z < nc; z++) b.cs.push(0); b.rows = 0; } }
                if (needSums) { b.rows++; for (var q = 0; q < nc; q++) if (typeof row[q].v === "number") b.cs[q] += row[q].v; }
                p.vals.forEach(function (vf, i) { if (cf[i]) return; var x = fi[vf.f] != null ? row[fi[vf.f]].v : ""; var acc = b[i]; if (x !== "") { acc.n++; acc.d[String(x)] = 1; } if (typeof x === "number") { acc.s += x; acc.mx = Math.max(acc.mx, x); acc.mn = Math.min(acc.mn, x); acc.nn = (acc.nn || 0) + 1; } });
            });
        });
        // calculated items: new items of a row or column field, made from the other items of that field
        var items = (p.calcI || []).map(function (ci) {
            var inR = p.rows.indexOf(ci.field), inC = p.cols.indexOf(ci.field); if (inR < 0 && inC < 0) return null;
            var col = fi[ci.field], seen = {}; if (col == null) return null;
            src.rows.forEach(function (row) { seen[row[col].t] = 1; });
            var names = Object.keys(seen); return { ci: ci, axis: inR >= 0 ? "r" : "c", pos: inR >= 0 ? inR : inC, names: names, comp: swapNames(ci.formula, names) };
        }).filter(function (x) { return !!x; });
        var calcKeys = {};
        items.forEach(function (it) {
            var keys = it.axis === "r" ? rk : ck, add = {};
            Object.keys(keys).forEach(function (k) { var parts = k.split("\u0001"); parts[it.pos] = it.ci.name; add[parts.join("\u0001")] = 1; });
            Object.keys(add).forEach(function (k) { keys[k] = 1; calcKeys[it.axis + k] = 1; });
        });
        function itemOf(key, axis) { if (key === "\u0002") return null; var parts = key.split("\u0001"); for (var q = 0; q < items.length; q++) if (items[q].axis === axis && parts[items[q].pos] === items[q].ci.name) return { it: items[q], parts: parts }; return null; }
        function raw(r, c, i, depth) {
            depth = depth || 0;
            var hr = depth < 8 && itemOf(r, "r"), hc = !hr && depth < 8 && itemOf(c, "c");
            if (hr || hc) {
                var h = hr || hc;
                return runCalc(h.it.comp, function (k) { var parts = h.parts.slice(); parts[h.it.pos] = h.it.names[k]; var key = parts.join("\u0001"); var v = hr ? raw(key, c, i, depth + 1) : raw(r, key, i, depth + 1); return typeof v === "number" ? v : 0; }, si);
            }
            var b = cells[r + "\u0003" + c]; if (!b) return "";
            if (cf[i]) return runCalc(cf[i], function (k) { return b.cs[k]; }, si);
            var a = b[i], agg = p.vals[i].agg;
            return agg === "count" ? a.n : agg === "distinct" ? Object.keys(a.d).length : agg === "avg" ? (a.nn ? a.s / a.nn : "") : agg === "max" ? (a.nn ? a.mx : "") : agg === "min" ? (a.nn ? a.mn : "") : a.s;
        }
        function val(r, c, i) {
            var v = raw(r, c, i);
            if (typeof v !== "number") return v;
            if (p.vals[i].show === "pctGrand") { var g = raw("\u0002", "\u0002", i); v = g ? v / g : 0; }
            if (p.vals[i].show === "pctRow") { var gr = raw(r, "\u0002", i); v = gr ? v / gr : 0; }
            if (p.vals[i].show === "pctCol") { var gc = raw("\u0002", c, i); v = gc ? v / gc : 0; }
            return v;
        }
        var late = function (axis) { return function (a, b) { return (calcKeys[axis + a] ? 1 : 0) - (calcKeys[axis + b] ? 1 : 0); }; };
        var rlist = Object.keys(rk).sort(function (a, b) { return p.sortDesc ? -cmpKey(a, b) : cmpKey(a, b); }), clist = Object.keys(ck).sort(cmpKey);
        if (p.sortByValue && p.vals.length) rlist.sort(function (a, b) { return (val(b, "\u0002", 0) || 0) - (val(a, "\u0002", 0) || 0); });
        rlist = stable(rlist, late("r")); clist = stable(clist, late("c"));
        return { src: src, rlist: rlist, clist: clist, val: val };
    }
    function stable(list, cmp) { return list.map(function (x, i) { return { x: x, i: i }; }).sort(function (a, b) { return cmp(a.x, b.x) || a.i - b.i; }).map(function (o) { return o.x; }); }
    WB.pivotCompute = compute;
    // the grid of the pivot: an array of rows of { v, kind } where kind = head | label | value | total
    function layout(p, res) {
        var out = [], nv = p.vals.length || 1, multiC = p.cols.length > 0, cols = multiC ? res.clist : ["\u0002"];
        var head = [{ v: p.rows.length ? p.rows.join(" / ") : "", kind: "head" }];
        cols.forEach(function (c) { p.vals.forEach(function (vf) { head.push({ v: (multiC ? c.split("\u0001").join(" / ") + (nv > 1 ? " · " : "") : "") + (nv > 1 || !multiC ? (AGG[vf.agg] || "Sum") + " of " + vf.f : ""), kind: "head" }); }); });
        if (multiC && p.grand !== false) p.vals.forEach(function (vf) { head.push({ v: "Grand total" + (nv > 1 ? " · " + vf.f : ""), kind: "head" }); });
        if (!p.vals.length) head.push({ v: "Pick a field for Values", kind: "head" });
        out.push(head);
        var rows = p.rows.length ? res.rlist : ["\u0002"];
        rows.forEach(function (r) {
            var line = [{ v: r === "\u0002" ? "Total" : r.split("\u0001").join(" / "), kind: "label" }];
            cols.forEach(function (c) { p.vals.forEach(function (vf, i) { line.push({ v: res.val(r, c, i), kind: "value", pct: !!vf.show }); }); });
            if (multiC && p.grand !== false) p.vals.forEach(function (vf, i) { line.push({ v: res.val(r, "\u0002", i), kind: "total", pct: !!vf.show }); });
            out.push(line);
        });
        if (p.rows.length && p.grand !== false) {
            var g = [{ v: "Grand total", kind: "grand" }];
            cols.forEach(function (c) { p.vals.forEach(function (vf, i) { g.push({ v: res.val("\u0002", c, i), kind: "grand", pct: !!vf.show }); }); });
            if (multiC) p.vals.forEach(function (vf, i) { g.push({ v: res.val("\u0002", "\u0002", i), kind: "grand", pct: !!vf.show }); });
            out.push(g);
        }
        return out;
    }
    function sheetOf(p) { for (var i = 0; i < WB.book.sheets.length; i++) if ((WB.book.sheets[i].pivots || []).indexOf(p) >= 0) return i; return -1; }
    function draw(p, si) {
        var s = WB.book.sheets[si], res = compute(p); if (!res) { VK.toast("The source of " + p.name + " is gone.", "error"); return; }
        var at = E.parseAddr(p.at), grid = layout(p, res), col = p.color || "#115C45";
        if (p.out) { var old = E.parseRange(p.out); if (old) for (var r = old.r1; r <= old.r2; r++) for (var c = old.c1; c <= old.c2; c++) delete s.cells[E.addr(c, r)]; }
        var w = 0;
        grid.forEach(function (line, i) {
            w = Math.max(w, line.length);
            line.forEach(function (x, j) {
                var a = E.addr(at.c + j, at.r + i), cell = { input: x.v === "" || x.v == null ? "" : String(x.v) };
                if (typeof x.v === "number") { cell.input = String(Math.round(x.v * 1e10) / 1e10); if (x.pct) cell.format = "percent"; else if (!Number.isInteger(x.v)) { cell.format = "number"; cell.decimals = 2; } }
                else if (x.v !== "" && x.v != null && /^[=+\-@]/.test(String(x.v))) cell.input = "'" + x.v;
                if (x.kind === "head") { cell.bold = true; cell.fill = col; cell.color = "#FFFFFF"; }
                if (x.kind === "label") { cell.bold = true; cell.fill = light(col, .9); }
                if (x.kind === "total") { cell.bold = true; cell.fill = light(col, .82); }
                if (x.kind === "grand") { cell.bold = true; cell.fill = light(col, .72); cell.border = "t"; }
                if (cell.input === "" && !cell.fill) return;
                s.cells[a] = cell;
            });
        });
        p.out = E.rangeStr({ c1: at.c, r1: at.r, c2: at.c + w - 1, r2: at.r + grid.length - 1 });
        for (var k = 0; k < w; k++) if (!s.colW[at.c + k]) s.colW[at.c + k] = k === 0 ? 150 : 120;
    }
    WB.pivotDraw = draw;

    // ------------------------------------------------------------ making one
    function pivotAt(si, c, r) { var s = WB.book.sheets[si]; return (s.pivots || []).filter(function (p) { var g = E.parseRange(p.out || p.at); return g && E.inRange(g, c, r); })[0] || null; }
    WB.pivotAt = pivotAt;
    function curPivot() { var c = WB.cur(); return pivotAt(WB.si, c.c, c.r); }
    WB.curPivot = curPivot;
    on("pivotNew", function () {
        var c = WB.cur(), t = WB.tableAt(c.c, c.r), g = t ? E.parseRange(t.range) : WB.selOrRegion();
        if (!g || g.r1 === g.r2) { VK.toast("Click inside a list with a heading row first.", "info"); return; }
        if (t && t.totalRow) g.r2--;
        var srcStr = E.rangeStr(g), heads = []; for (var x = g.c1; x <= g.c2; x++) heads.push(String(WB.val(E.addr(x, g.r1)) || "Column " + E.colName(x)));
        var numCol = null; for (x = g.c1; x <= g.c2 && numCol == null; x++) if (typeof WB.val(E.addr(x, g.r1 + 1)) === "number") numCol = heads[x - g.c1];
        WB.panel("Create a PivotTable", "cubes", "<p class='vk-muted'>Summarise " + esc(srcStr) + " on " + esc(sh().name) + ": group it by one field and total another. You can change the fields any time in the field list.</p>" +
            "<div class='vk-two'><label class='vk-field'>Rows<select id='pvR'>" + heads.map(function (h, i) { return "<option" + (i === 0 ? " selected" : "") + ">" + esc(h) + "</option>"; }).join("") + "</select></label><label class='vk-field'>Columns (optional)<select id='pvC'><option value=''>None</option>" + heads.map(function (h) { return "<option>" + esc(h) + "</option>"; }).join("") + "</select></label></div>" +
            "<div class='vk-two'><label class='vk-field'>Values<select id='pvV'>" + heads.map(function (h) { return "<option" + (h === numCol ? " selected" : "") + ">" + esc(h) + "</option>"; }).join("") + "</select></label><label class='vk-field'>Work out<select id='pvA'>" + Object.keys(AGG).map(function (k) { return "<option value='" + k + "'>" + AGG[k] + "</option>"; }).join("") + "</select></label></div>" +
            "<label class='vk-field'>Put it on<select id='pvWhere'><option value='new'>A new sheet</option><option value='here'>This sheet, to the right of the data</option></select></label>", "Create", function () {
                if (!WB.mark()) return;
                var p = { id: uid("p"), name: "PivotTable" + (Date.now() % 1000), src: { si: WB.si, range: srcStr }, rows: [WB.fval("pvR")], cols: WB.fval("pvC") ? [WB.fval("pvC")] : [], vals: [{ f: WB.fval("pvV"), agg: WB.fval("pvA") }], filters: {}, grand: true, color: "#115C45" };
                var si = WB.si;
                if (WB.fval("pvWhere") === "new") { var ns = WB.norm({ name: WB.uniqueName("Pivot") }); WB.book.sheets.push(ns); si = WB.book.sheets.length - 1; p.at = "A3"; ns.cells.A1 = { input: "PivotTable from " + WB.book.sheets[p.src.si].name + "!" + srcStr, italic: true, color: "#7A7E99" }; }
                else { var u = WB.used(); p.at = E.addr(u.c2 + 2, g.r1); }
                var t2 = WB.book.sheets[si]; t2.pivots = t2.pivots || []; t2.pivots.push(p);
                draw(p, si);
                if (si !== WB.si) WB.goSheet(si);
                var at = E.parseAddr(p.at); WB.commit(true); WB.select(at.c, at.r + 1); showPane(true);
                VK.toast("PivotTable ready. Use the field list on the right to change it.", "success");
            }, "560px");
    });
    function change(fn) { var p = curPivot(); if (!p) { VK.toast("Click inside a PivotTable first.", "info"); return; } if (!WB.mark()) return; fn(p); draw(p, WB.si); E.clear(); WB.commit(true); drawPane(); }
    WB.pivotChange = change;
    on("pivotRefresh", function () { change(function () { }); VK.toast("PivotTable worked out again from its source.", "success"); });
    on("pivotRefreshAll", function () { if (!WB.mark()) return; var n = 0; WB.book.sheets.forEach(function (s, si) { (s.pivots || []).forEach(function (p) { draw(p, si); n++; }); }); WB.commit(true); VK.toast(n + " PivotTable" + (n === 1 ? "" : "s") + " refreshed.", "success"); });
    on("pivotSource", function () { var p = curPivot(); if (!p) return; WB.ask("Change data source", "Range on " + WB.book.sheets[p.src.si].name, p.src.range, function (v) { var g = E.parseRange(v); if (!g) return; change(function (x) { x.src.range = E.rangeStr(g); }); }); });
    on("pivotGrand", function () { change(function (p) { p.grand = p.grand === false; }); });
    on("pivotSort", function (k) { change(function (p) { p.sortByValue = k === "value"; p.sortDesc = k === "za"; }); });
    on("pivotShow", function (k) { change(function (p) { p.vals.forEach(function (v) { v.show = k || null; }); }); });
    on("pivotColor", function (c) { change(function (p) { p.color = c; }); });
    on("pivotName", function () { var p = curPivot(); if (!p) return; WB.ask("PivotTable name", "Name", p.name, function (v) { if (v) change(function (x) { x.name = v; }); }); });
    on("pivotDelete", function () {
        var p = curPivot(); if (!p) return;
        WB.confirm("Delete PivotTable", "Remove " + p.name + " and its cells? The source data stays as it is.", "Delete", function () {
            if (!WB.mark()) return; var s = sh(), g = E.parseRange(p.out); if (g) for (var r = g.r1; r <= g.r2; r++) for (var c = g.c1; c <= g.c2; c++) delete s.cells[E.addr(c, r)];
            s.pivots = s.pivots.filter(function (x) { return x !== p; }); s.slicers = (s.slicers || []).filter(function (x) { return x.pivot !== p.id; }); WB.commit(true); showPane(false);
        }, true);
    });
    on("pivotChart", function (type) {
        var p = curPivot(); if (!p) { VK.toast("Click inside a PivotTable first.", "info"); return; }
        var g = E.parseRange(p.out); if (!g) return;
        if (p.rows.length && p.grand !== false) g.r2--; if (p.cols.length && p.grand !== false) g.c2 -= p.vals.length;
        WB.setRange(g); VK.handlers.chartAdd(type || "column");
        var o = WB.selObj(); if (o && o.kind === "chart") { o.o.title = p.name; o.o.pivot = p.id; o.o.showTitle = true; WB.commit(); }
    });
    on("pivotRecommend", function () {
        var c = WB.cur(), t = WB.tableAt(c.c, c.r), g = t ? E.parseRange(t.range) : WB.selOrRegion(); if (!g || g.r1 === g.r2) { VK.toast("Click inside a list with a heading row first.", "info"); return; }
        var heads = [], texts = [], numsC = []; for (var x = g.c1; x <= g.c2; x++) { var h = String(WB.val(E.addr(x, g.r1)) || ""), v = WB.val(E.addr(x, g.r1 + 1)); heads.push(h); (typeof v === "number" ? numsC : texts).push(h); }
        var ideas = []; texts.slice(0, 3).forEach(function (tf) { numsC.slice(0, 3).forEach(function (nf) { ideas.push({ r: tf, v: nf, a: "sum" }); }); ideas.push({ r: tf, v: tf, a: "count" }); });
        if (!ideas.length) { VK.toast("No text and number columns to pair up.", "info"); return; }
        WB.panel("Recommended PivotTables", "magic", "<div class='wb-pvideas'>" + ideas.slice(0, 9).map(function (d, i) { return "<button type='button' class='wb-pvidea' data-cmd='pivotIdea' data-arg='" + i + "'><b>" + esc((AGG[d.a] || "Sum") + " of " + d.v) + "</b><small>by " + esc(d.r) + "</small></button>"; }).join("") + "</div>", null, null, "620px");
        WB._ideas = { list: ideas, src: E.rangeStr(g), si: WB.si };
    });
    on("pivotIdea", function (i) {
        var I = WB._ideas, d = I && I.list[+i]; if (!d) return; WB.close("wbxDialog"); if (!WB.mark()) return;
        var ns = WB.norm({ name: WB.uniqueName("Pivot") }); WB.book.sheets.push(ns); var si = WB.book.sheets.length - 1;
        var p = { id: uid("p"), name: "PivotTable" + (Date.now() % 1000), src: { si: I.si, range: I.src }, at: "A3", rows: [d.r], cols: [], vals: [{ f: d.v, agg: d.a }], filters: {}, grand: true, color: "#1F56B8" };
        ns.pivots = [p]; draw(p, si); WB.goSheet(si); WB.commit(true); WB.select(0, 4); showPane(true);
    });

    // ------------------------------------------------------------ the field list
    var pane = document.createElement("aside"); pane.className = "wb-pivpane"; pane.hidden = true; document.body.appendChild(pane);
    var paneWanted = true;
    function showPane(v) { paneWanted = v; drawPane(); }
    on("pivotFields", function () { showPane(!paneWanted || pane.hidden); });
    function drawPane() {
        var p = curPivot(); if (!p || !paneWanted) { pane.hidden = true; return; }
        var src = source(p); if (!src) { pane.hidden = true; return; }
        var area = function (f) { return p.rows.indexOf(f) >= 0 ? "rows" : p.cols.indexOf(f) >= 0 ? "cols" : p.vals.some(function (v) { return v.f === f; }) ? "vals" : p.filters && p.filters[f] ? "filter" : ""; };
        pane.hidden = false;
        pane.innerHTML = "<header><b><i class='fa fa-cubes'></i> " + esc(p.name) + "</b><button type='button' data-pv-close title='Close'><i class='fa fa-times'></i></button></header><p class='vk-muted'>Choose where each field goes.</p><div class='wb-pvfields'>" +
            src.head.map(function (f) {
                var a = area(f);
                return "<div class='wb-pvf" + (a ? " on" : "") + "'><span title='" + esc(f) + "'>" + esc(f) + "</span><select data-pv-field='" + esc(f) + "'><option value=''>—</option><option value='rows'" + (a === "rows" ? " selected" : "") + ">Rows</option><option value='cols'" + (a === "cols" ? " selected" : "") + ">Columns</option><option value='vals'" + (a === "vals" ? " selected" : "") + ">Values</option><option value='filter'" + (a === "filter" ? " selected" : "") + ">Filter</option></select></div>";
            }).join("") + (p.calcF || []).map(function (c) {
                var a = area(c.name);
                return "<div class='wb-pvf wb-pvcalc" + (a ? " on" : "") + "'><span title='" + esc(c.name + " = " + c.formula) + "'><i class='fa fa-calculator'></i> " + esc(c.name) + "</span><select data-pv-field='" + esc(c.name) + "'><option value=''>—</option><option value='vals'" + (a === "vals" ? " selected" : "") + ">Values</option></select></div>";
            }).join("") + "</div>" +
            "<h5>Values</h5>" + (p.vals.length ? p.vals.map(function (v, i) { return "<div class='wb-pvv'><span>" + esc(v.f) + "</span><select data-pv-agg='" + i + "'>" + Object.keys(AGG).map(function (k) { return "<option value='" + k + "'" + (v.agg === k ? " selected" : "") + ">" + AGG[k] + "</option>"; }).join("") + "</select></div>"; }).join("") : "<p class='vk-muted'>None yet.</p>") +
            "<h5>Filters</h5>" + (Object.keys(p.filters || {}).length ? Object.keys(p.filters).map(function (f) {
                var i = idx(src, f), seen = {}; src.rows.forEach(function (r) { if (i >= 0) seen[r[i].t] = 1; });
                return "<details class='wb-pvflt'><summary>" + esc(f) + " <small>(" + ((p.filters[f] || []).length ? (Object.keys(seen).length - p.filters[f].length) + " of " + Object.keys(seen).length : "all") + ")</small></summary>" + Object.keys(seen).sort(cmpKey).map(function (v) { return "<label><input type='checkbox' data-pv-flt='" + esc(f) + "' value='" + esc(v) + "'" + ((p.filters[f] || []).indexOf(v) >= 0 ? "" : " checked") + "/> " + (v === "" ? "<i>(Empty)</i>" : esc(v)) + "</label>"; }).join("") + "</details>";
            }).join("") : "<p class='vk-muted'>Pick Filter for a field to filter by it.</p>") +
            "<footer><button type='button' class='vk-btn vk-btn-light' data-cmd='pivotRefresh'><i class='fa fa-refresh'></i> Refresh</button></footer>";
    }
    WB.drawPivotPane = drawPane;
    pane.addEventListener("change", function (e) {
        var t = e.target, f;
        if ((f = t.getAttribute("data-pv-field")) != null) change(function (p) {
            p.rows = p.rows.filter(function (x) { return x !== f; }); p.cols = p.cols.filter(function (x) { return x !== f; }); p.vals = p.vals.filter(function (x) { return x.f !== f; });
            if (t.value !== "filter" && p.filters) delete p.filters[f];
            if (t.value === "rows") p.rows.push(f); else if (t.value === "cols") p.cols.push(f); else if (t.value === "filter") { p.filters = p.filters || {}; p.filters[f] = p.filters[f] || []; }
            else if (t.value === "vals") { var src = source(p), i = idx(src, f), num = calcField(p, f) || (i >= 0 && src.rows.some(function (r) { return typeof r[i].v === "number"; })); p.vals.push({ f: f, agg: num ? "sum" : "count" }); }
        });
        else if (t.hasAttribute("data-pv-agg")) change(function (p) { p.vals[+t.getAttribute("data-pv-agg")].agg = t.value; });
        else if ((f = t.getAttribute("data-pv-flt")) != null) change(function (p) { var l = p.filters[f] || (p.filters[f] = []), i = l.indexOf(t.value); if (t.checked && i >= 0) l.splice(i, 1); else if (!t.checked && i < 0) l.push(t.value); });
    });
    pane.addEventListener("click", function (e) { if (e.target.closest("[data-pv-close]")) showPane(false); });
    WB.ctxTabs["pivottable-analyze"] = function () { return !WB.selObj() && !!curPivot(); };
    var sel0 = WB.onSelect; WB.onSelect = function (a, g) { if (sel0) sel0(a, g); drawPane(); };

    // ------------------------------------------------------------ slicers and timelines
    on("slicerNew", function (kind) {
        var p = curPivot(), c = WB.cur(), t = WB.tableAt(c.c, c.r), heads = [];
        if (!p && !t) { VK.toast("Click inside a table or a PivotTable first.", "info"); return; }
        if (p) heads = source(p).head; else { var g = E.parseRange(t.range); for (var x = g.c1; x <= g.c2; x++) heads.push(String(WB.val(E.addr(x, g.r1)) || "Column " + E.colName(x))); }
        WB.panel(kind === "timeline" ? "Insert timeline" : "Insert slicer", kind === "timeline" ? "calendar" : "filter", "<p class='vk-muted'>" + (kind === "timeline" ? "Pick a date field. The timeline filters by month." : "Pick the fields to filter by. Each gets its own box of buttons.") + "</p><div class='vk-checks wb-col2'>" + heads.map(function (h, i) { return "<label><input type='" + (kind === "timeline" ? "radio' name='slF" : "checkbox") + "' value='" + esc(h) + "'" + (i === 0 ? " checked" : "") + "/> " + esc(h) + "</label>"; }).join("") + "</div>", "Insert", function (body) {
            var picks = [].map.call(body.querySelectorAll("input:checked"), function (i) { return i.value; }); if (!picks.length) return false;
            if (!WB.mark()) return; var s = sh(), u = WB.boxOf(p ? E.parseRange(p.out) : E.parseRange(t.range)) || { x: 40, y: 40, w: 300 };
            picks.forEach(function (f, i) { s.slicers = s.slicers || []; s.slicers.push({ id: uid("s"), kind: kind === "timeline" ? "timeline" : "slicer", field: f, pivot: p ? p.id : null, table: p ? null : t.name, x: Math.round(u.x + u.w + 24 + i * 200), y: Math.round(u.y), w: kind === "timeline" ? 420 : 180, h: kind === "timeline" ? 120 : 230, sel: null, color: p ? p.color : "#1F56B8" }); });
            WB.commit();
        }, "460px");
    });
    function slicerTarget(sl) {
        var s = sh();
        if (sl.pivot) { var p = (s.pivots || []).filter(function (x) { return x.id === sl.pivot; })[0]; if (!p) return null; var src = source(p), i = idx(src, sl.field); return { p: p, values: src.rows.map(function (r) { return i >= 0 ? r[i] : { v: "", t: "" }; }) }; }
        var t = s.tables.filter(function (x) { return x.name === sl.table; })[0]; if (!t) return null;
        var g = E.parseRange(t.range), col = -1; for (var c = g.c1; c <= g.c2; c++) if (String(WB.val(E.addr(c, g.r1))) === sl.field) col = c; if (col < 0) return null;
        var vals = []; for (var r = g.r1 + 1; r <= g.r2 - (t.totalRow ? 1 : 0); r++) { var a = E.addr(col, r), v = WB.val(a); vals.push({ v: v, t: WB.show(v, s.cells[a]) }); }
        return { t: t, col: col, g: g, values: vals };
    }
    function monthKey(v) { if (typeof v !== "number") return null; var d = E.fromSerial(v); return d.y + "-" + ("0" + d.m).slice(-2); }
    function itemsOf(sl, tg) {
        var seen = {}, list = [];
        tg.values.forEach(function (x) { var k = sl.kind === "timeline" ? monthKey(x.v) : x.t; if (k == null || seen[k]) return; seen[k] = 1; list.push(k); });
        return list.sort(cmpKey);
    }
    function applySlicer(sl) {
        var tg = slicerTarget(sl); if (!tg) return;
        var items = itemsOf(sl, tg), sel = sl.sel, hideKeys = sel ? items.filter(function (k) { return sel.indexOf(k) < 0; }) : [];
        var hideTexts = {}; tg.values.forEach(function (x) { var k = sl.kind === "timeline" ? monthKey(x.v) : x.t; if (k != null && hideKeys.indexOf(k) >= 0) hideTexts[x.t] = 1; });
        if (tg.p) { tg.p.filters = tg.p.filters || {}; if (Object.keys(hideTexts).length) tg.p.filters[sl.field] = Object.keys(hideTexts); else delete tg.p.filters[sl.field]; draw(tg.p, WB.si); }
        else { var s = sh(); s.filter = tg.t.range; if (Object.keys(hideTexts).length) s.filterOut[tg.col] = Object.keys(hideTexts); else delete s.filterOut[tg.col]; }
    }
    var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    WB.objHooks.push(function (s, selId) {
        return (s.slicers || []).map(function (sl) {
            var tg = slicerTarget(sl), items = tg ? itemsOf(sl, tg) : [], col = sl.color || "#1F56B8";
            var btns = items.map(function (k) { var on = !sl.sel || sl.sel.indexOf(k) >= 0, label = sl.kind === "timeline" ? MON[+k.slice(5) - 1] + "<small>" + k.slice(0, 4) + "</small>" : (k === "" ? "<i>(Empty)</i>" : esc(k)); return "<button type='button' class='wb-slb" + (on ? " on" : "") + "' data-slv='" + esc(k) + "'>" + label + "</button>"; }).join("");
            return "<div class='wb-obj wb-slicer" + (sl.kind === "timeline" ? " wb-timeline" : "") + (sl.id === selId ? " sel" : "") + "' data-obj='" + sl.id + "' style='--c:" + col + ";--l:" + light(col, .86) + ";left:" + sl.x + "px;top:" + sl.y + "px;width:" + sl.w + "px;height:" + sl.h + "px'>" +
                "<header class='wb-obj-drag'><b>" + (sl.kind === "timeline" ? "<i class='fa fa-calendar'></i> " : "<i class='fa fa-filter'></i> ") + esc(sl.field) + "</b><span class='wb-obj-tools'><button type='button' data-slall title='Clear filter'><i class='fa fa-eraser'></i></button><button type='button' data-cdel title='Delete'><i class='fa fa-trash-o'></i></button></span></header>" +
                "<div class='wb-slbody'>" + (tg ? btns : "<p class='vk-muted'>Its table or PivotTable is gone.</p>") + "</div><i class='wb-obj-rs'></i></div>";
        }).join("");
    });
    layer.addEventListener("click", function (e) {
        var box = e.target.closest(".wb-slicer"); if (!box) return;
        var sl = (sh().slicers || []).filter(function (x) { return x.id === box.getAttribute("data-obj"); })[0]; if (!sl) return;
        var b = e.target.closest("[data-slv]"), all = e.target.closest("[data-slall]"); if (!b && !all) return;
        e.stopPropagation(); if (!WB.mark(true)) return;
        if (all) sl.sel = null;
        else {
            var k = b.getAttribute("data-slv"), items = itemsOf(sl, slicerTarget(sl));
            if (e.ctrlKey || e.metaKey) { var cur = sl.sel ? sl.sel.slice() : items.slice(), i = cur.indexOf(k); if (i >= 0) cur.splice(i, 1); else cur.push(k); sl.sel = cur.length === items.length ? null : cur; }
            else sl.sel = sl.sel && sl.sel.length === 1 && sl.sel[0] === k ? null : [k];
        }
        applySlicer(sl); WB.commit(true);
    }, true);
})();
