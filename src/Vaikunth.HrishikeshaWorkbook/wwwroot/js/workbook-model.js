/* Hrishikesha Workbook · a light data model: relationships between tables, a few measures
   (sum, count, average, min, max, distinct count, count rows), the MEASURE() function and a summary
   report that groups a measure by a column of any related table. Not full DAX. Our own wording. ES5 only. */
(function () {
    "use strict";
    if (!window.WB || !window.VK || !window.WBE) return;
    var E = window.WBE, on = VK.on;
    var FNS = [["SUM", "Sum"], ["COUNT", "Count of numbers"], ["COUNTROWS", "Count of rows"], ["AVERAGE", "Average"], ["MIN", "Smallest"], ["MAX", "Largest"], ["DISTINCTCOUNT", "Distinct count"]];
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>'"]/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
    function model() { var m = WB.book.meta || (WB.book.meta = {}); if (!m.model) m.model = { rels: [], measures: [] }; m.model.rels = m.model.rels || []; m.model.measures = m.model.measures || []; return m.model; }
    function peek() { var m = WB.book.meta && WB.book.meta.model; return m || { rels: [], measures: [] }; }
    function key(v) { return v == null ? "" : String(v).toLowerCase(); }

    // ---- tables of the whole workbook
    function tables() {
        var out = [];
        WB.book.sheets.forEach(function (s, si) {
            (s.tables || []).forEach(function (t) {
                var g = E.parseRange(t.range); if (!g) return;
                var cols = [];
                for (var c = g.c1; c <= g.c2; c++) { var h = WB.val(E.addr(c, g.r1), si); cols.push(h == null || h === "" ? "Column" + (c - g.c1 + 1) : String(h)); }
                out.push({ name: t.name, si: si, g: g, cols: cols });
            });
        });
        return out;
    }
    function table(name) { var l = tables(); for (var i = 0; i < l.length; i++) if (key(l[i].name) === key(name)) return l[i]; return null; }
    function colIdx(t, col) { for (var i = 0; i < t.cols.length; i++) if (key(t.cols[i]) === key(col)) return i; return -1; }
    /** Rows of a table as arrays of values (read through the engine, so formulas that use MEASURE update). */
    function rows(t) {
        var out = [];
        for (var r = t.g.r1 + 1; r <= t.g.r2; r++) {
            var row = [];
            for (var c = t.g.c1; c <= t.g.c2; c++) { var v = E.value(t.si, E.addr(c, r)); row.push(v && v.rows ? v.rows[0][0] : v); }
            out.push(row);
        }
        return out;
    }
    // ---- relationships: many side (from) → one side (to). A path is a list of hops.
    function path(from, to) {
        if (key(from) === key(to)) return [];
        var rels = peek().rels, seen = {}, q = [[from, []]]; seen[key(from)] = 1;
        while (q.length) {
            var cur = q.shift();
            for (var i = 0; i < rels.length; i++) {
                var r = rels[i]; if (key(r.ft) !== key(cur[0]) || seen[key(r.tt)]) continue;
                var p = cur[1].concat([r]); if (key(r.tt) === key(to)) return p;
                seen[key(r.tt)] = 1; q.push([r.tt, p]);
            }
        }
        return null;
    }
    /** A getter that gives, for a row of table `from`, the value of column `col` in table `to` (following the relationships). */
    function getter(from, to, col, cache) {
        var p = path(from.name, to.name); if (p == null) return null;
        var ci = colIdx(to, col); if (ci < 0) return null;
        if (!p.length) return function (row) { return row[ci]; };
        var hops = p.map(function (r) {
            var a = table(r.ft), b = table(r.tt), k = r.ft + ">" + r.tt + ">" + r.tc;
            if (!cache[k]) { var idx = {}, bi = colIdx(b, r.tc); rows(b).forEach(function (row) { var kk = key(row[bi]); if (!(kk in idx)) idx[kk] = row; }); cache[k] = idx; }
            return { fi: colIdx(a, r.fc), idx: cache[k] };
        });
        return function (row) {
            var cur = row;
            for (var i = 0; i < hops.length; i++) { if (!cur) return null; cur = hops[i].idx[key(cur[hops[i].fi])]; }
            return cur ? cur[ci] : null;
        };
    }
    /** "Table[Column]" or a bare column name (looked for in the measure's table first, then in tables it reaches). */
    function findCol(ref, base) {
        var m = /^\s*'?([^'\[]+)'?\s*\[\s*([^\]]+)\]\s*$/.exec(ref || "");
        if (m) { var t = table(m[1]); return t && colIdx(t, m[2]) >= 0 ? { t: t, col: m[2] } : null; }
        if (base && colIdx(base, ref) >= 0) return { t: base, col: ref };
        var l = tables();
        for (var i = 0; i < l.length; i++) if (colIdx(l[i], ref) >= 0 && (!base || path(base.name, l[i].name))) return { t: l[i], col: ref };
        return null;
    }
    function measureDef(name) { var l = peek().measures; for (var i = 0; i < l.length; i++) if (key(l[i].name) === key(name)) return l[i]; return null; }
    function aggregate(fn, vals) {
        if (fn === "COUNTROWS") return vals.length;
        if (fn === "DISTINCTCOUNT") { var s = {}, n = 0; vals.forEach(function (v) { if (v === "" || v == null) return; var k = typeof v + ":" + key(v); if (!s[k]) { s[k] = 1; n++; } }); return n; }
        var nums = vals.filter(function (v) { return typeof v === "number"; });
        if (fn === "COUNT") return nums.length;
        if (!nums.length) return fn === "AVERAGE" ? E.h.DIV0 : 0;
        if (fn === "SUM") return nums.reduce(function (a, b) { return a + b; }, 0);
        if (fn === "AVERAGE") return nums.reduce(function (a, b) { return a + b; }, 0) / nums.length;
        if (fn === "MIN") return Math.min.apply(null, nums);
        if (fn === "MAX") return Math.max.apply(null, nums);
        return 0;
    }
    /** Works out a measure. filters: [{ref, value}] — each keeps the rows whose column (in any related table) equals value. */
    function evalMeasure(m, filters, cache) {
        cache = cache || {};
        var t = table(m.table); if (!t) return E.h.REF;
        var ci = m.fn === "COUNTROWS" ? -1 : colIdx(t, m.col); if (ci < 0 && m.fn !== "COUNTROWS") return E.h.REF;
        var tests = [];
        for (var i = 0; i < (filters || []).length; i++) {
            var f = filters[i], fc = findCol(f.ref, t); if (!fc) return E.h.REF;
            var gt = getter(t, fc.t, fc.col, cache); if (!gt) return E.h.NA;
            tests.push({ g: gt, v: key(f.value) });
        }
        var vals = [];
        rows(t).forEach(function (row) {
            for (var j = 0; j < tests.length; j++) if (key(tests[j].g(row)) !== tests[j].v) return;
            vals.push(ci < 0 ? 1 : row[ci]);
        });
        return aggregate(m.fn, vals);
    }
    WB.model = { tables: tables, evalMeasure: evalMeasure, measure: measureDef, path: path };

    // ---- the MEASURE function
    E.categories.model = "Data model";
    E.h.def("model", "MEASURE", "MEASURE(name, [column1, value1], …)", "The answer of a measure from Data › Data model. Add a column (Table[Column], in this table or one it is related to) and a value to count only matching rows.", function (a) {
        var nm = E.h.s1(a[0]), m = measureDef(nm); if (!m) throw E.h.NA;
        var f = []; for (var i = 1; i + 1 < a.length; i += 2) f.push({ ref: E.h.s1(a[i]), value: E.h.scalar(a[i + 1]) });
        var v = evalMeasure(m, f); if (E.isErr(v)) throw v; return v;
    });

    // ---- the Data model window
    function tableOpts(sel) { return tables().map(function (t) { return "<option" + (key(t.name) === key(sel) ? " selected" : "") + ">" + esc(t.name) + "</option>"; }).join(""); }
    function colOpts(tn, sel) { var t = table(tn); return (t ? t.cols : []).map(function (c) { return "<option" + (key(c) === key(sel) ? " selected" : "") + ">" + esc(c) + "</option>"; }).join(""); }
    function draw() {
        var m = peek(), ts = tables();
        if (!ts.length) return "<p class='wb-dm-empty'><i class='fa fa-info-circle'></i> Make your lists into tables first (Home › Table style, or Ctrl+T). Each table can then be joined to others here.</p>";
        var h = "<div class='wb-dm'>";
        h += "<div class='wb-dm-sec'><b><i class='fa fa-table'></i> Tables</b><div class='wb-dm-tables'>" + ts.map(function (t) { return "<div class='wb-dm-card'><strong>" + esc(t.name) + "</strong><small>" + esc(WB.book.sheets[t.si].name) + " · " + (t.g.r2 - t.g.r1) + " rows</small><ul>" + t.cols.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul></div>"; }).join("") + "</div></div>";
        h += "<div class='wb-dm-sec'><b><i class='fa fa-link'></i> Relationships</b><small class='wb-dm-hint'>Join a column of a detail table (many rows) to the matching column of a lookup table (one row each).</small>";
        h += (m.rels.length ? m.rels.map(function (r, i) { return "<div class='wb-dm-rel'><span>" + esc(r.ft) + "[" + esc(r.fc) + "]</span><i class='fa fa-long-arrow-right'></i><span>" + esc(r.tt) + "[" + esc(r.tc) + "]</span><button type='button' class='wb-dm-x' data-cmd='dmDelRel' data-arg='" + i + "' title='Remove'><i class='fa fa-trash-o'></i></button></div>"; }).join("") : "<p class='wb-dm-none'>No relationships yet.</p>");
        var t0 = ts[0].name, t1 = (ts[1] || ts[0]).name;
        h += "<div class='wb-dm-add'><select id='dmFt' data-dm-cols='dmFc'>" + tableOpts(t0) + "</select><select id='dmFc'>" + colOpts(t0) + "</select><i class='fa fa-long-arrow-right'></i><select id='dmTt' data-dm-cols='dmTc'>" + tableOpts(t1) + "</select><select id='dmTc'>" + colOpts(t1) + "</select><button type='button' class='vk-btn vk-btn-sm' data-cmd='dmAddRel'><i class='fa fa-plus'></i> Join</button></div></div>";
        h += "<div class='wb-dm-sec'><b><i class='fa fa-calculator'></i> Measures</b><small class='wb-dm-hint'>Use one in any cell: =MEASURE(\"Total sales\") or =MEASURE(\"Total sales\", \"Regions[Zone]\", \"East\").</small>";
        h += (m.measures.length ? m.measures.map(function (x, i) { var v = evalMeasure(x, []); return "<div class='wb-dm-rel'><span><strong>" + esc(x.name) + "</strong> = " + esc(x.fn) + "(" + esc(x.table) + (x.fn === "COUNTROWS" ? "" : "[" + esc(x.col) + "]") + ")</span><em>" + esc(E.isErr(v) ? v.e : WB.show(v, null)) + "</em><button type='button' class='wb-dm-x' data-cmd='dmDelMeasure' data-arg='" + i + "' title='Remove'><i class='fa fa-trash-o'></i></button></div>"; }).join("") : "<p class='wb-dm-none'>No measures yet.</p>");
        h += "<div class='wb-dm-add'><input id='dmMn' placeholder='Name, e.g. Total sales' /><select id='dmFn'>" + FNS.map(function (f) { return "<option value='" + f[0] + "'>" + f[1] + "</option>"; }).join("") + "</select><select id='dmMt' data-dm-cols='dmMc'>" + tableOpts(t0) + "</select><select id='dmMc'>" + colOpts(t0) + "</select><button type='button' class='vk-btn vk-btn-sm' data-cmd='dmAddMeasure'><i class='fa fa-plus'></i> Add</button></div></div>";
        return h + "</div>";
    }
    function open() { WB.panel("Data model", "sitemap", draw(), "Done", null, "720px"); }
    function refresh() { var b = document.getElementById("wbxBody"); if (b && b.querySelector(".wb-dm,.wb-dm-empty")) b.innerHTML = draw(); }
    document.addEventListener("change", function (e) {
        var s = e.target; if (!s || !s.getAttribute || !s.getAttribute("data-dm-cols")) return;
        var c = document.getElementById(s.getAttribute("data-dm-cols")); if (c) c.innerHTML = colOpts(s.value);
    });
    function change(fn) { if (!WB.mark(true)) return; fn(model()); E.clear(); WB.commit(); refresh(); }
    on("dataModel", open);
    on("dmAddRel", function () {
        var r = { ft: WB.fval("dmFt"), fc: WB.fval("dmFc"), tt: WB.fval("dmTt"), tc: WB.fval("dmTc") };
        if (!r.ft || !r.tt || !r.fc || !r.tc) return;
        if (key(r.ft) === key(r.tt)) { VK.toast("Pick two different tables.", "info"); return; }
        if (path(r.tt, r.ft)) { VK.toast("Those tables are already joined the other way round.", "info"); return; }
        var b = table(r.tt), bi = colIdx(b, r.tc), seen = {}, dup = false;
        rows(b).forEach(function (row) { var k = key(row[bi]); if (k === "") return; if (seen[k]) dup = true; seen[k] = 1; });
        if (dup) { VK.toast(r.tt + "[" + r.tc + "] has the same value more than once. The lookup side needs one row per value.", "warning"); return; }
        change(function (m) { m.rels = m.rels.filter(function (x) { return !(key(x.ft) === key(r.ft) && key(x.tt) === key(r.tt)); }); m.rels.push(r); });
    });
    on("dmDelRel", function (i) { change(function (m) { m.rels.splice(+i, 1); }); });
    on("dmAddMeasure", function () {
        var x = { name: String(WB.fval("dmMn") || "").trim(), fn: WB.fval("dmFn"), table: WB.fval("dmMt"), col: WB.fval("dmMc") };
        if (!x.name) { VK.toast("Give the measure a name.", "info"); return; }
        change(function (m) { m.measures = m.measures.filter(function (y) { return key(y.name) !== key(x.name); }); m.measures.push(x); });
    });
    on("dmDelMeasure", function (i) { change(function (m) { m.measures.splice(+i, 1); }); });

    // ---- summary report: measures grouped by a column of any related table, on a new sheet
    on("dataModelReport", function () {
        var m = peek();
        if (!m.measures.length) { VK.toast("Add a measure first (Data › Data model).", "info"); open(); return; }
        var cols = []; tables().forEach(function (t) { t.cols.forEach(function (c) { cols.push(t.name + "[" + c + "]"); }); });
        var html = "<div class='wb-dm'><div class='wb-dm-sec'><b><i class='fa fa-calculator'></i> Measures</b>" + m.measures.map(function (x, i) { return "<label class='wb-dm-chk'><input type='checkbox' class='dmRm' value='" + i + "' checked /> " + esc(x.name) + "</label>"; }).join("") + "</div>" +
            "<div class='wb-dm-sec'><b><i class='fa fa-list'></i> Group by</b><select id='dmBy'>" + cols.map(function (c) { return "<option>" + esc(c) + "</option>"; }).join("") + "</select></div></div>";
        WB.panel("Summarise the data model", "bar-chart", html, "Make report", function (body) {
            var pick = [].map.call(body.querySelectorAll(".dmRm:checked"), function (x) { return m.measures[+x.value]; });
            if (!pick.length) { VK.toast("Tick at least one measure.", "info"); return false; }
            var by = WB.fval("dmBy"), mm = /^(.*)\[(.*)\]$/.exec(by), bt = mm && table(mm[1]); if (!bt) return false;
            var vals = [], seen = {}, bi = colIdx(bt, mm[2]);
            rows(bt).forEach(function (row) { var v = row[bi], k = key(v); if (k === "" || seen[k]) return; seen[k] = 1; vals.push(v); });
            vals.sort(function (a, b) { return typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b)); });
            if (!WB.mark(true)) return;
            var ns = WB.norm({ name: WB.uniqueName("Model report") }), cache = {};
            ns.cells.A1 = { input: "Summary by " + by, bold: true, size: 14 };
            ns.cells.A3 = { input: mm[2], bold: true };
            pick.forEach(function (x, j) { ns.cells[E.addr(j + 1, 3)] = { input: x.name, bold: true }; });
            vals.forEach(function (v, i) {
                ns.cells[E.addr(0, 4 + i)] = { input: String(v) };
                pick.forEach(function (x, j) { var r = evalMeasure(x, [{ ref: by, value: v }], cache); ns.cells[E.addr(j + 1, 4 + i)] = { input: E.isErr(r) ? r.e : String(r) }; });
            });
            var tr = 4 + vals.length;
            ns.cells[E.addr(0, tr)] = { input: "Total", bold: true };
            pick.forEach(function (x, j) { var r = evalMeasure(x, [], cache); ns.cells[E.addr(j + 1, tr)] = { input: E.isErr(r) ? r.e : String(r), bold: true }; });
            ns.tables = [{ name: "ModelReport" + (WB.book.sheets.length + 1), range: "A3:" + E.addr(pick.length, tr), style: "t:m1:1", banded: true, totalRow: true }];
            ns.colW = ns.colW || {}; ns.colW[0] = 150;
            WB.book.sheets.push(ns); WB.goSheet(WB.book.sheets.length - 1); WB.commit(true);
        }, "520px");
    });

    // MEASURE is ours, not Excel's: the xlsx gets the worked-out answer in those cells
    var x0 = VK.exportContent;
    if (x0) VK.exportContent = function () {
        return Promise.resolve(x0.apply(this, arguments)).then(function (json) {
            var o = JSON.parse(json);
            (o.sheets || []).forEach(function (s, si) {
                Object.keys(s.cells || {}).forEach(function (a) {
                    var c = s.cells[a]; if (!c || typeof c.input !== "string" || c.input[0] !== "=" || !/\bMEASURE\s*\(/i.test(c.input)) return;
                    var v = E.value(si, a); c.input = E.isErr(v) ? v.e : String(v && v.rows ? v.rows[0][0] : v);
                });
            });
            return JSON.stringify(o);
        });
    };
})();
