/* Hrishikesha Workbook · Data and Formulas tools: What-if (scenarios, data tables, forecast sheet), Flash fill,
   Consolidate, Group and outline, Get data (JSON, text, pasted web tables), the Transform data editor (steps that
   can be run again), and formula auditing (trace arrows, evaluate step by step, watch window, manual calculation,
   names from a selection). Our own design and wording. ES5 only. */
(function () {
    "use strict";
    var E = window.WBE, WB = window.WB, on = VK.on;
    function sh() { return WB.sh(); }
    function esc(s) { return WB.esc(s); }
    function meta() { return WB.book.meta || (WB.book.meta = {}); }
    function setIn(a, v) { var c = WB.cell(a, true); c.input = v == null ? "" : String(v); WB.tidy(a); }
    function region() { return WB.selOrRegion(); }

    // ------------------------------------------------------------ What-if: scenarios
    on("scenarios", function () {
        var s = sh(); s.scenarios = s.scenarios || [];
        var list = s.scenarios.map(function (sc, i) { return "<div class='wb-scn'><b>" + esc(sc.name) + "</b><small>" + esc(Object.keys(sc.cells).map(function (a) { return a + " = " + sc.cells[a]; }).join(", ")) + "</small><span><button type='button' class='vk-btn vk-btn-light' data-cmd='scenarioShow' data-arg='" + i + "'>Show</button><button type='button' class='vk-btn vk-btn-light' data-cmd='scenarioDel' data-arg='" + i + "'><i class='fa fa-trash-o'></i></button></span></div>"; }).join("");
        WB.panel("Scenario manager", "sitemap", "<p class='vk-muted'>A scenario is a set of values for some input cells. Save a few (best case, worst case…), then show any of them or compare them side by side.</p>" + (list || "<p class='vk-muted'><i>No scenarios yet.</i></p>") +
            "<h5 class='wb-h5'>Add a scenario</h5><div class='vk-two'><label class='vk-field'>Name<input id='scName' placeholder='Best case'/></label><label class='vk-field'>Changing cells<input id='scCells' value='" + esc(E.rangeStr(WB.range())) + "'/></label></div><p class='vk-muted'>Their current values are saved.</p>" +
            "<label class='vk-field'>Result cells for the summary (optional)<input id='scRes' placeholder='e.g. D10, D12'/></label><div class='wb-btnrow'><button type='button' class='vk-btn vk-btn-light' data-cmd='scenarioSummary'><i class='fa fa-table'></i> Summary on a new sheet</button></div>", "Add scenario", function () {
                var name = WB.fval("scName"), g = E.parseRange(WB.fval("scCells")); if (!name || !g) { VK.toast("Give the scenario a name and its cells.", "info"); return false; }
                if (!WB.mark()) return; var cells = {}; for (var r = g.r1; r <= g.r2; r++) for (var c = g.c1; c <= g.c2; c++) { var a = E.addr(c, r), x = WB.cell(a); cells[a] = x ? x.input : ""; }
                s.scenarios.push({ name: name, cells: cells, results: WB.fval("scRes") }); WB.commit(); VK.toast("Scenario saved.", "success");
            }, "600px");
    });
    on("scenarioShow", function (i) { var sc = sh().scenarios[+i]; if (!sc || !WB.mark()) return; Object.keys(sc.cells).forEach(function (a) { setIn(a, sc.cells[a]); }); WB.commit(); WB.close("wbxDialog"); VK.toast("Showing " + sc.name + ".", "success"); });
    on("scenarioDel", function (i) { if (!WB.mark()) return; sh().scenarios.splice(+i, 1); WB.commit(); VK.handlers.scenarios(); });
    on("scenarioSummary", function () {
        var s = sh(), list = s.scenarios || []; if (!list.length) { VK.toast("Add a scenario first.", "info"); return; }
        var res = (WB.fval("scRes") || list[list.length - 1].results || "").split(/[,\s]+/).filter(function (a) { return E.parseAddr(a); }).map(function (a) { return a.toUpperCase(); });
        if (!WB.mark()) return; var si = WB.si, keep = {}, all = {};
        list.forEach(function (sc) { Object.keys(sc.cells).forEach(function (a) { all[a] = 1; }); });
        Object.keys(all).forEach(function (a) { var x = s.cells[a]; keep[a] = x ? x.input : ""; });
        var out = [["Scenario summary", "Current"].concat(list.map(function (sc) { return sc.name; }))];
        Object.keys(all).forEach(function (a) { out.push([a, keep[a]].concat(list.map(function (sc) { return sc.cells[a] != null ? sc.cells[a] : keep[a]; }))); });
        res.forEach(function (a) {
            var row = [a + " (result)"]; E.clear(); row.push(WB.val(a, si));
            list.forEach(function (sc) { Object.keys(sc.cells).forEach(function (b) { s.cells[b] = s.cells[b] || { input: "" }; s.cells[b].input = String(sc.cells[b]); }); E.clear(); row.push(WB.val(a, si)); });
            Object.keys(keep).forEach(function (b) { if (s.cells[b]) s.cells[b].input = keep[b]; }); E.clear(); out.push(row);
        });
        var ns = WB.norm({ name: WB.uniqueName("Scenarios") });
        out.forEach(function (row, r) { row.forEach(function (v, c) { ns.cells[E.addr(c, r + 1)] = { input: v == null ? "" : String(v), bold: r === 0 || c === 0 || undefined, fill: r === 0 ? "#1F56B8" : undefined, color: r === 0 ? "#FFFFFF" : undefined }; }); });
        ns.colW = { 0: 170, 1: 110, 2: 110, 3: 110, 4: 110 };
        WB.book.sheets.push(ns); WB.close("wbxDialog"); WB.goSheet(WB.book.sheets.length - 1); WB.commit(true);
    });

    // ------------------------------------------------------------ What-if: data table (one or two inputs)
    on("dataTable", function () {
        var g = WB.range();
        WB.panel("Data table", "table", "<p class='vk-muted'>Select the whole table first: the formula in the top-left corner (two inputs) or in the top row next to the inputs (one input), the values to try down the first column and/or across the first row.</p><div class='vk-two'><label class='vk-field'>Row input cell<input id='dtRow' placeholder='e.g. B2'/></label><label class='vk-field'>Column input cell<input id='dtCol' placeholder='e.g. B3'/></label></div><p class='vk-muted'>Table: " + esc(E.rangeStr(g)) + "</p>", "Fill the table", function () {
            var ri = WB.fval("dtRow").toUpperCase(), ci = WB.fval("dtCol").toUpperCase(); if (!E.parseAddr(ri) && !E.parseAddr(ci)) { VK.toast("Give at least one input cell.", "info"); return false; }
            if (!WB.mark()) return; var s = sh(), keepR = ri && s.cells[ri] ? s.cells[ri].input : "", keepC = ci && s.cells[ci] ? s.cells[ci].input : "";
            function run(f, rv, cv) { if (ri) setIn(ri, rv); if (ci) setIn(ci, cv); E.clear(); var x = E.value(WB.si, f); return E.isErr(x) ? x.e : x; }
            var corner = E.addr(g.c1, g.r1);
            if (ri && ci) { for (var r = g.r1 + 1; r <= g.r2; r++) for (var c = g.c1 + 1; c <= g.c2; c++) { var v = run(corner, WB.val(E.addr(c, g.r1)), WB.val(E.addr(g.c1, r))); s.cells[E.addr(c, r)] = { input: String(v), fill: "#F1F5FF" }; } }
            else if (ci) { for (var c2 = g.c1 + 1; c2 <= g.c2; c2++) { var f = E.addr(c2, g.r1); for (var r2 = g.r1 + 1; r2 <= g.r2; r2++) { var v2 = run(f, null, WB.val(E.addr(g.c1, r2))); s.cells[E.addr(c2, r2)] = { input: String(v2), fill: "#F1F5FF" }; } } }
            else { for (var r3 = g.r1 + 1; r3 <= g.r2; r3++) { var f3 = E.addr(g.c1, r3); for (var c3 = g.c1 + 1; c3 <= g.c2; c3++) { var v3 = run(f3, WB.val(E.addr(c3, g.r1)), null); s.cells[E.addr(c3, r3)] = { input: String(v3), fill: "#F1F5FF" }; } } }
            if (ri) setIn(ri, keepR); if (ci) setIn(ci, keepC); E.clear(); WB.commit(); VK.toast("Data table filled. Run it again after changing the formula.", "success");
        }, "520px");
    });

    // ------------------------------------------------------------ What-if: forecast sheet
    on("forecast", function () {
        var g = region(); if (g.c2 - g.c1 < 1) { VK.toast("Select two columns: dates (or periods) and values.", "info"); return; }
        var hdr = WB.looksLikeHeader(g), r0 = g.r1 + (hdr ? 1 : 0), xs = [], ys = [];
        for (var r = r0; r <= g.r2; r++) { var x = WB.val(E.addr(g.c1, r)), y = WB.val(E.addr(g.c1 + 1, r)); if (typeof y === "number") { xs.push(typeof x === "number" ? x : xs.length + 1); ys.push(y); } }
        if (ys.length < 3) { VK.toast("Need at least three values to forecast.", "info"); return; }
        WB.panel("Forecast sheet", "line-chart", "<p class='vk-muted'>Makes a new sheet with your values, a forecast that follows their trend and a band of how sure it is, plus a chart.</p><div class='vk-two'><label class='vk-field'>Periods ahead<input id='fcN' type='number' value='" + Math.max(3, Math.round(ys.length / 2)) + "'/></label><label class='vk-field'>Confidence<select id='fcConf'><option value='1.645'>90%</option><option value='1.96' selected>95%</option><option value='2.576'>99%</option></select></label></div>", "Create", function () {
            var n = Math.max(1, +WB.fval("fcN") || 6), z = +WB.fval("fcConf"), N = xs.length, mx = xs.reduce(function (a, b) { return a + b; }, 0) / N, my = ys.reduce(function (a, b) { return a + b; }, 0) / N, sxy = 0, sxx = 0;
            xs.forEach(function (x, i) { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) * (x - mx); });
            var m = sxx ? sxy / sxx : 0, b = my - m * mx, se = 0; xs.forEach(function (x, i) { var e = ys[i] - (b + m * x); se += e * e; }); se = Math.sqrt(se / Math.max(1, N - 2));
            var step = N > 1 ? (xs[N - 1] - xs[0]) / (N - 1) : 1, isDate = (sh().cells[E.addr(g.c1, r0)] || {}).format === "date" || (xs[0] > 30000 && xs[0] < 80000);
            if (!WB.mark()) return; var ns = WB.norm({ name: WB.uniqueName("Forecast") }), put = function (a, v, extra) { var c = { input: v === "" ? "" : String(v) }; if (extra) for (var k in extra) c[k] = extra[k]; ns.cells[a] = c; };
            ["Period", "Values", "Forecast", "Lower bound", "Upper bound"].forEach(function (h, i) { put(E.addr(i, 1), h, { bold: true, fill: "#115C45", color: "#FFFFFF" }); });
            xs.forEach(function (x, i) { put("A" + (i + 2), x, isDate ? { format: "date" } : null); put("B" + (i + 2), ys[i]); if (i === N - 1) { put("C" + (i + 2), ys[i]); put("D" + (i + 2), ys[i]); put("E" + (i + 2), ys[i]); } });
            for (var k = 1; k <= n; k++) { var x2 = xs[N - 1] + step * k, f = b + m * x2, w = z * se * Math.sqrt(1 + 1 / N + (sxx ? (x2 - mx) * (x2 - mx) / sxx : 0)), row = N + 1 + k; put("A" + row, Math.round(x2 * 1e6) / 1e6, isDate ? { format: "date" } : null); put("C" + row, Math.round(f * 100) / 100, { fill: "#FFF4DC" }); put("D" + row, Math.round((f - w) * 100) / 100); put("E" + row, Math.round((f + w) * 100) / 100); }
            ns.colW = { 0: 110, 1: 100, 2: 100, 3: 110, 4: 110 };
            ns.charts.push({ id: "c" + Date.now().toString(36), type: "line", range: "A1:E" + (N + 1 + n), title: "Forecast", showTitle: true, x: 560, y: 30, w: 560, h: 330, legend: true, legendPos: "bottom", palette: "Peacock" });
            WB.book.sheets.push(ns); WB.goSheet(WB.book.sheets.length - 1); WB.commit(true);
        }, "460px");
    });

    // ------------------------------------------------------------ Flash fill: learns a pattern from the examples typed next to a column
    on("flashFill", function () {
        var c = WB.cur(), s = sh(), col = c.c, src = col - 1; if (src < 0) { VK.toast("Type an example in the column next to your data first.", "info"); return; }
        var top = c.r; while (top > 1 && (WB.val(E.addr(src, top - 1)) !== "")) top--;
        var bot = c.r; while (WB.val(E.addr(src, bot + 1)) !== "" && bot < c.r + 100000) bot++;
        var ex = []; for (var r = top; r <= bot; r++) { var t = WB.val(E.addr(col, r)); if (t !== "") ex.push([String(WB.val(E.addr(src, r))), String(t)]); }
        if (!ex.length) { VK.toast("Type one or two examples of what you want in this column, then press Flash fill.", "info"); return; }
        var fn = learn(ex); if (!fn && ex.length > 1) { fn = learn(ex.slice(1)); if (fn) top++; } if (!fn) { VK.toast("Couldn't spot the pattern. Type one more example.", "info"); return; }
        if (!WB.mark()) return; var n = 0;
        for (r = top; r <= bot; r++) { var a = E.addr(col, r); if (WB.val(a) !== "") continue; var out = fn(String(WB.val(E.addr(src, r)))); if (out != null) { setIn(a, out); n++; } }
        WB.commit(); VK.toast("Flash fill filled " + n + " cells.", "success");
    });
    function learn(ex) {
        var cands = [];
        var words = function (s) { return s.split(/[\s,;|\/_\-]+/).filter(Boolean); };
        var cases = [function (x) { return x; }, function (x) { return x.toUpperCase(); }, function (x) { return x.toLowerCase(); }, function (x) { return x.charAt(0).toUpperCase() + x.slice(1).toLowerCase(); }];
        // single word i (or last), in a case
        [0, 1, 2, 3, -1].forEach(function (i) { cases.forEach(function (cs) { cands.push(function (s) { var w = words(s); var x = i < 0 ? w[w.length - 1] : w[i]; return x == null ? null : cs(x); }); }); });
        // initials, email user/domain, digits only, letters only
        cands.push(function (s) { return words(s).map(function (w) { return w[0].toUpperCase(); }).join(""); });
        cands.push(function (s) { return words(s).map(function (w) { return w[0].toUpperCase(); }).join("."); });
        cands.push(function (s) { var m = /^([^@]+)@/.exec(s); return m ? m[1] : null; });
        cands.push(function (s) { var m = /@(.+)$/.exec(s); return m ? m[1] : null; });
        cands.push(function (s) { var d = s.replace(/\D/g, ""); return d || null; });
        cands.push(function (s) { return s.replace(/[^A-Za-z ]/g, "").trim() || null; });
        // two words joined with a separator, in either order, in a case
        [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(function (p) { [" ", ", ", ".", "_", "-", ""].forEach(function (sep) { cases.forEach(function (cs) { cands.push(function (s) { var w = words(s), a = p[0] < 0 ? w[w.length - 1] : w[p[0]], b = p[1] < 0 ? w[w.length - 1] : w[p[1]]; return a == null || b == null || w.length < 2 ? null : cs(a + sep + b); }); }); }); });
        // first letter + last word, e.g. "R. Sharma" / "rsharma"
        cases.forEach(function (cs) { [". ", "", " "].forEach(function (sep) { cands.push(function (s) { var w = words(s); return w.length < 2 ? null : cs(w[0][0] + sep + w[w.length - 1]); }); }); });
        for (var i = 0; i < cands.length; i++) { var f = cands[i], ok = ex.every(function (e) { return f(e[0]) === e[1]; }); if (ok) return f; }
        // fixed prefix/suffix around the whole value
        var e0 = ex[0], at = e0[1].indexOf(e0[0]);
        if (at >= 0) { var pre = e0[1].slice(0, at), suf = e0[1].slice(at + e0[0].length); if (ex.every(function (e) { return pre + e[0] + suf === e[1]; })) return function (s) { return pre + s + suf; }; }
        return null;
    }
    WB.flashLearn = learn;

    // ------------------------------------------------------------ Consolidate: add up the same labels from several ranges
    on("consolidate", function () {
        WB.panel("Consolidate", "object-group", "<p class='vk-muted'>Combines lists that have labels in their first column (like each branch's sales) into one list, adding up matching labels. Put one range per line; another sheet's range is written like <code>Delhi!A1:B20</code>.</p><label class='vk-field'>Ranges<textarea id='coR' rows='4' style='width:100%'>" + esc(E.rangeStr(WB.range())) + "</textarea></label><div class='vk-two'><label class='vk-field'>Work out<select id='coF'><option value='sum'>Sum</option><option value='avg'>Average</option><option value='count'>Count</option><option value='max'>Max</option><option value='min'>Min</option></select></label><label class='vk-field'>Put it at<input id='coAt' value='" + E.addr(WB.used().c2 + 2, 1) + "'/></label></div><div class='vk-checks'><label><input type='checkbox' id='coTop' checked/> First row has headings</label></div>", "Combine", function () {
            var lines = WB.fval("coR").split(/\n/).map(function (x) { return x.trim(); }).filter(Boolean), fn = WB.fval("coF"), top = WB.fval("coTop"), at = E.parseAddr(WB.fval("coAt"));
            if (!lines.length || !at) return false;
            var acc = {}, order = [], heads = null;
            lines.forEach(function (l) {
                var m = /^(?:'?([^'!]+)'?!)?(.+)$/.exec(l), si = m[1] ? E.host.sheetIndex(m[1]) : WB.si, g = E.parseRange(m[2]); if (si < 0 || !g) return;
                for (var r = g.r1; r <= g.r2; r++) {
                    if (top && r === g.r1) { if (!heads) { heads = []; for (var c = g.c1; c <= g.c2; c++) heads.push(WB.val(E.addr(c, r), si)); } continue; }
                    var k = String(WB.val(E.addr(g.c1, r), si)); if (k === "") continue;
                    if (!acc[k]) { acc[k] = []; order.push(k); }
                    for (c = g.c1 + 1; c <= g.c2; c++) { var v = WB.val(E.addr(c, r), si), i = c - g.c1 - 1, b = acc[k][i] || (acc[k][i] = { s: 0, n: 0, mx: -Infinity, mn: Infinity }); if (typeof v === "number") { b.s += v; b.n++; b.mx = Math.max(b.mx, v); b.mn = Math.min(b.mn, v); } }
                }
            });
            if (!WB.mark()) return; var row = at.r;
            if (heads) { heads.forEach(function (h, i) { var c0 = WB.cell(E.addr(at.c + i, row), true); c0.input = String(h); c0.bold = true; }); row++; }
            order.forEach(function (k) { setIn(E.addr(at.c, row), k); acc[k].forEach(function (b, i) { var v = !b ? "" : fn === "avg" ? (b.n ? b.s / b.n : "") : fn === "count" ? b.n : fn === "max" ? (b.n ? b.mx : "") : fn === "min" ? (b.n ? b.mn : "") : b.s; setIn(E.addr(at.c + 1 + i, row), v); }); row++; });
            WB.commit(); VK.toast("Combined " + order.length + " labels.", "success");
        }, "560px");
    });

    // ------------------------------------------------------------ Group and outline
    on("groupRows", function (kind) {
        var g = WB.range(); if (!WB.mark()) return; var s = sh(); s.groups = s.groups || [];
        if (kind === "cols") s.groups.push({ t: "c", a: g.c1, b: g.c2, hidden: false }); else s.groups.push({ t: "r", a: g.r1, b: g.r2, hidden: false });
        WB.commit(true); VK.toast("Grouped. Use Hide detail and Show detail to fold it.", "success");
    });
    function groupHere() { var s = sh(), c = WB.cur(); return (s.groups || []).filter(function (x) { return x.t === "r" ? c.r >= x.a - 1 && c.r <= x.b + 1 : c.c >= x.a - 1 && c.c <= x.b + 1; }).pop(); }
    function fold(x, hide) {
        var s = sh(), key = x.t === "r" ? "hiddenRows" : "hiddenCols", list = s[key];
        for (var i = x.a; i <= x.b; i++) { var at = list.indexOf(i); if (hide && at < 0) list.push(i); if (!hide && at >= 0) list.splice(at, 1); }
        x.hidden = hide;
    }
    on("ungroup", function () { var x = groupHere(); if (!x) { VK.toast("Click next to a group first.", "info"); return; } if (!WB.mark()) return; fold(x, false); sh().groups.splice(sh().groups.indexOf(x), 1); WB.commit(true); });
    on("groupFold", function (how) {
        var s = sh(); if (!s.groups || !s.groups.length) { VK.toast("There are no groups on this sheet.", "info"); return; }
        if (!WB.mark()) return;
        if (how === "all-hide" || how === "all-show") s.groups.forEach(function (x) { fold(x, how === "all-hide"); });
        else { var x = groupHere(); if (!x) { VK.toast("Click next to a group first.", "info"); return; } fold(x, how === "hide"); }
        WB.commit(true);
    });

    // ------------------------------------------------------------ Get data: JSON, text and web tables (pasted)
    on("getData", function (kind) {
        var html = "<p class='vk-muted'>" + (kind === "web" ? "Copy a table from a web page and paste it below. Its rows and columns land on a new sheet." : kind === "json" ? "Pick a .json file (a list of records), or paste JSON below." : "Pick a .txt or .tsv file, or paste text below; columns are split at tabs, commas, semicolons or bars.") + "</p>" +
            (kind !== "web" ? "<input type='file' id='gdFile' accept='" + (kind === "json" ? ".json,application/json" : ".txt,.tsv,.csv,text/plain") + "'/>" : "") +
            "<div id='gdPaste' contenteditable='true' class='wb-paste' data-ph='Paste here…'></div>";
        WB.panel(kind === "web" ? "From a web table" : kind === "json" ? "From JSON" : "From text", kind === "json" ? "code" : kind === "web" ? "globe" : "file-text-o", html, "Load", function (body) {
            var box = body.querySelector("#gdPaste"), tbl = box.querySelector("table"), rows = null, txt = box.innerText;
            if (tbl) rows = [].map.call(tbl.rows, function (tr) { return [].map.call(tr.cells, function (td) { return td.innerText.trim(); }); });
            else if (body._file) txt = body._file;
            if (!rows && txt) rows = kind === "json" ? fromJson(txt) : fromText(txt);
            if (!rows || !rows.length) { VK.toast("Nothing to load.", "info"); return false; }
            loadRows(rows, kind === "web" ? "Web data" : kind === "json" ? "JSON data" : "Text data");
        }, "560px");
        var f = document.getElementById("gdFile"); if (f) f.addEventListener("change", function () { var file = this.files[0]; if (!file) return; var rd = new FileReader(); rd.onload = function () { document.getElementById("wbxBody")._file = rd.result; document.getElementById("gdPaste").textContent = String(rd.result).slice(0, 3000); }; rd.readAsText(file); });
    });
    function fromText(t) { var lines = String(t).replace(/\r/g, "").split("\n").filter(function (l) { return l.trim(); }); if (!lines.length) return null; var d = [/\t/, /\|/, /;/, /,/].filter(function (re) { return re.test(lines[0]); })[0] || /\s{2,}/; return lines.map(function (l) { return l.split(d).map(function (x) { return x.trim().replace(/^"|"$/g, ""); }); }); }
    function fromJson(t) {
        var o; try { o = JSON.parse(t); } catch (x) { VK.toast("That isn't valid JSON.", "error"); return null; }
        if (!Array.isArray(o)) { var k = Object.keys(o).filter(function (x) { return Array.isArray(o[x]); })[0]; o = k ? o[k] : [o]; }
        var flat = function (r, p, out) { Object.keys(r || {}).forEach(function (k) { var v = r[k], n = p ? p + "." + k : k; if (v && typeof v === "object" && !Array.isArray(v)) flat(v, n, out); else out[n] = Array.isArray(v) ? v.join(", ") : v; }); return out; };
        var recs = o.map(function (r) { return typeof r === "object" ? flat(r, "", {}) : { value: r }; }), cols = [];
        recs.forEach(function (r) { Object.keys(r).forEach(function (k) { if (cols.indexOf(k) < 0) cols.push(k); }); });
        return [cols].concat(recs.map(function (r) { return cols.map(function (c) { return r[c] == null ? "" : r[c]; }); }));
    }
    function loadRows(rows, name) {
        if (!WB.mark()) return; var ns = WB.norm({ name: WB.uniqueName(name) });
        rows.forEach(function (row, r) { row.forEach(function (v, c) { if (v === "" || v == null) return; var s = String(v); if (/^[=+\-@]/.test(s) && isNaN(+s)) s = "'" + s; ns.cells[E.addr(c, r + 1)] = { input: s }; }); });
        var w = Math.max.apply(null, rows.map(function (r) { return r.length; }));
        if (rows.length > 1) { ns.tables.push({ name: "Table1", range: "A1:" + E.addr(w - 1, rows.length), style: "#1F56B8", banded: true }); ns.filter = "A1:" + E.addr(w - 1, rows.length); }
        WB.book.sheets.push(ns); WB.goSheet(WB.book.sheets.length - 1); WB.commit(true); VK.toast(rows.length - 1 + " rows loaded.", "success");
    }
    WB.loadRows = loadRows;

    // ------------------------------------------------------------ Transform data: a list of steps run on a source range, written to an output sheet
    var STEP = {
        keep: ["Keep columns", "Columns to keep, e.g. Name, City"], remove: ["Remove columns", "Columns to remove"], filter: ["Keep rows where", "e.g. City = Delhi, or Amount > 1000"],
        sort: ["Sort by", "Column, then asc or desc, e.g. Amount desc"], dedupe: ["Remove duplicate rows", ""], blank: ["Remove empty rows", ""], trim: ["Tidy spaces", ""],
        upper: ["UPPER CASE a column", "Column"], proper: ["Proper Case a column", "Column"], split: ["Split a column", "Column, then the mark, e.g. Name, space"],
        merge: ["Join columns", "New name = Col1 + Col2, e.g. Full = First + Last"], rename: ["Rename a column", "Old = New"], group: ["Group and total", "By column, then the number column, e.g. City, Amount"],
        fill: ["Fill down blanks", "Column"], top: ["Keep the first rows", "How many"], add: ["Add a column", "Name = text with {Column} parts, e.g. Code = {City}-{Id}"]
    };
    on("transformData", function () {
        var s = sh(), g = region(); if (g.r1 === g.r2) { VK.toast("Click inside a list with a heading row first.", "info"); return; }
        var q = { id: "q" + Date.now().toString(36), src: { si: WB.si, range: E.rangeStr(g) }, steps: [] };
        editQuery(q, true); void s;
    });
    on("queriesPane", function () {
        var qs = meta().queries || []; if (!qs.length) { VK.toast("No queries yet. Use Transform data to make one.", "info"); return; }
        WB.panel("Queries", "database", qs.map(function (q, i) { return "<div class='wb-scn'><b>" + esc(q.name) + "</b><small>" + esc(WB.book.sheets[q.src.si] ? WB.book.sheets[q.src.si].name + "!" + q.src.range : "source gone") + " · " + q.steps.length + " steps</small><span><button type='button' class='vk-btn vk-btn-light' data-cmd='queryRun' data-arg='" + i + "'><i class='fa fa-refresh'></i> Refresh</button><button type='button' class='vk-btn vk-btn-light' data-cmd='queryEdit' data-arg='" + i + "'><i class='fa fa-pencil'></i></button></span></div>"; }).join(""), null, null, "560px");
    });
    on("queryRun", function (i) { var q = (meta().queries || [])[+i]; if (!q || !WB.mark()) return; runQuery(q); WB.commit(true); VK.toast(q.name + " refreshed.", "success"); });
    on("queryEdit", function (i) { var q = (meta().queries || [])[+i]; if (q) editQuery(q, false); });
    on("queryRefreshAll", function () { var qs = meta().queries || []; if (!qs.length) { VK.toast("No queries yet.", "info"); return; } if (!WB.mark()) return; qs.forEach(runQuery); WB.commit(true); VK.toast(qs.length + " queries refreshed.", "success"); });
    function editQuery(q, isNew) {
        var draft = JSON.parse(JSON.stringify(q));
        function preview() { var r = applySteps(readSrc(draft), draft.steps); return r ? "<div class='wb-qprev'><table>" + r.slice(0, 9).map(function (row, i) { return "<tr>" + row.map(function (v) { return (i ? "<td>" : "<th>") + esc(v) + (i ? "</td>" : "</th>"); }).join("") + "</tr>"; }).join("") + "</table><small>" + (r.length - 1) + " rows</small></div>" : ""; }
        function paint(body) {
            body.innerHTML = "<p class='vk-muted'>Source: " + esc(WB.book.sheets[draft.src.si].name + "!" + draft.src.range) + ". Add steps; they run in order every time you refresh.</p><label class='vk-field'>Query name<input id='qName' value='" + esc(draft.name || "Query " + ((meta().queries || []).length + 1)) + "'/></label>" +
                "<ol class='wb-qsteps'>" + draft.steps.map(function (st, i) { return "<li><b>" + esc(STEP[st.k][0]) + "</b> " + esc(st.a || "") + " <button type='button' data-qdel='" + i + "' title='Remove step'><i class='fa fa-times'></i></button></li>"; }).join("") + "</ol>" +
                "<div class='wb-qadd'><select id='qK'>" + Object.keys(STEP).map(function (k) { return "<option value='" + k + "'>" + STEP[k][0] + "</option>"; }).join("") + "</select><input id='qA' placeholder='" + esc(STEP.keep[1]) + "'/><button type='button' class='vk-btn vk-btn-light' data-qadd><i class='fa fa-plus'></i> Add step</button></div>" + preview();
            body.querySelector("#qK").addEventListener("change", function () { body.querySelector("#qA").placeholder = STEP[this.value][1]; });
            body.querySelector("#qName").addEventListener("input", function () { draft.name = this.value; });
        }
        var body = WB.panel("Transform data", "magic", "", isNew ? "Load to a new sheet" : "Save and refresh", function () {
            draft.name = WB.fval("qName") || "Query"; if (!WB.mark()) return; var qs = meta().queries = meta().queries || [], at = qs.map(function (x) { return x.id; }).indexOf(draft.id);
            if (at >= 0) qs[at] = draft; else qs.push(draft); runQuery(draft); WB.commit(true);
        }, "720px");
        paint(body);
        body.onclick = function (e) {
            var d = e.target.closest("[data-qdel]"); if (d) { draft.steps.splice(+d.getAttribute("data-qdel"), 1); paint(body); return; }
            if (e.target.closest("[data-qadd]")) { draft.steps.push({ k: WB.fval("qK"), a: WB.fval("qA") }); paint(body); }
        };
    }
    function readSrc(q) {
        var g = E.parseRange(q.src.range), si = q.src.si, out = []; if (!g || !WB.book.sheets[si]) return [];
        for (var r = g.r1; r <= g.r2; r++) { var row = []; for (var c = g.c1; c <= g.c2; c++) { var a = E.addr(c, r), v = WB.val(a, si); row.push(r === g.r1 ? String(v) : v); } out.push(row); }
        return out;
    }
    function applySteps(t, steps) {
        if (!t.length) return t; t = t.map(function (r) { return r.slice(); });
        var ci = function (n) { n = String(n || "").trim().toLowerCase(); for (var i = 0; i < t[0].length; i++) if (String(t[0][i]).toLowerCase() === n) return i; return -1; };
        var list = function (a) { return String(a || "").split(",").map(function (x) { return x.trim(); }).filter(Boolean); };
        steps.forEach(function (st) {
            var a = st.a || "", i, body = t.slice(1);
            switch (st.k) {
                case "keep": case "remove": { var cols = list(a).map(ci).filter(function (x) { return x >= 0; }), keepIdx = t[0].map(function (_, j) { return st.k === "keep" ? cols.indexOf(j) >= 0 : cols.indexOf(j) < 0; }); if (st.k === "keep") t = t.map(function (r) { return cols.map(function (j) { return r[j]; }); }); else t = t.map(function (r) { return r.filter(function (_, j) { return keepIdx[j]; }); }); break; }
                case "filter": { var m = /^(.+?)\s*(>=|<=|<>|!=|=|>|<|contains)\s*(.+)$/i.exec(a); if (!m) break; i = ci(m[1]); if (i < 0) break; var op = m[2].toLowerCase(), rhs = m[3].trim(), num = parseFloat(rhs); t = [t[0]].concat(body.filter(function (r) { var v = r[i], x = typeof v === "number" ? v : parseFloat(v), sv = String(v).toLowerCase(), rv = rhs.toLowerCase(); switch (op) { case "=": return isNaN(num) ? sv === rv : x === num; case "<>": case "!=": return isNaN(num) ? sv !== rv : x !== num; case ">": return x > num; case "<": return x < num; case ">=": return x >= num; case "<=": return x <= num; case "contains": return sv.indexOf(rv) >= 0; } return true; })); break; }
                case "sort": { var p = a.split(/\s+/), dir = /desc/i.test(p[p.length - 1]) ? -1 : 1; i = ci(p.filter(function (x) { return !/^(asc|desc)$/i.test(x); }).join(" ")); if (i < 0) break; body.sort(function (x, y) { var u = x[i], v = y[i]; return (typeof u === "number" && typeof v === "number" ? u - v : String(u).localeCompare(String(v), undefined, { numeric: true })) * dir; }); t = [t[0]].concat(body); break; }
                case "dedupe": { var seen = {}; t = [t[0]].concat(body.filter(function (r) { var k = JSON.stringify(r); if (seen[k]) return false; seen[k] = 1; return true; })); break; }
                case "blank": t = [t[0]].concat(body.filter(function (r) { return r.some(function (v) { return v !== "" && v != null; }); })); break;
                case "trim": t = t.map(function (r) { return r.map(function (v) { return typeof v === "string" ? v.replace(/\s+/g, " ").trim() : v; }); }); break;
                case "upper": case "proper": i = ci(a); if (i < 0) break; body.forEach(function (r) { var v = String(r[i]); r[i] = st.k === "upper" ? v.toUpperCase() : v.toLowerCase().replace(/\b\w/g, function (c) { return c.toUpperCase(); }); }); break;
                case "split": { var q2 = list(a); i = ci(q2[0]); if (i < 0) break; var mk = /space/i.test(q2[1] || "space") ? " " : q2[1], n = 0; body.forEach(function (r) { n = Math.max(n, String(r[i]).split(mk).length); }); t = [t[0].slice(0, i).concat(Array.apply(null, Array(n)).map(function (_, k) { return t[0][i] + " " + (k + 1); })).concat(t[0].slice(i + 1))].concat(body.map(function (r) { var parts = String(r[i]).split(mk); while (parts.length < n) parts.push(""); return r.slice(0, i).concat(parts).concat(r.slice(i + 1)); })); break; }
                case "merge": { var mm = /^(.+?)=(.+)$/.exec(a); if (!mm) break; var parts2 = mm[2].split("+").map(function (x) { return ci(x); }); t[0].push(mm[1].trim()); body.forEach(function (r) { r.push(parts2.map(function (j) { return j >= 0 ? r[j] : ""; }).join(" ").replace(/\s+/g, " ").trim()); }); break; }
                case "rename": { var rr = /^(.+?)=(.+)$/.exec(a); if (!rr) break; i = ci(rr[1]); if (i >= 0) t[0][i] = rr[2].trim(); break; }
                case "group": { var gg = list(a), by = ci(gg[0]), what = ci(gg[1]); if (by < 0) break; var acc = {}, ord = []; body.forEach(function (r) { var k = String(r[by]); if (!(k in acc)) { acc[k] = { s: 0, n: 0 }; ord.push(k); } acc[k].n++; if (what >= 0 && typeof r[what] === "number") acc[k].s += r[what]; }); t = [[t[0][by], what >= 0 ? "Total " + t[0][what] : "", "Rows"]].concat(ord.map(function (k) { return [k, what >= 0 ? acc[k].s : "", acc[k].n]; })); break; }
                case "fill": i = ci(a); if (i < 0) break; var last = ""; body.forEach(function (r) { if (r[i] === "" || r[i] == null) r[i] = last; else last = r[i]; }); break;
                case "top": t = t.slice(0, 1 + Math.max(0, parseInt(a, 10) || 10)); break;
                case "add": { var ad = /^(.+?)=(.+)$/.exec(a); if (!ad) break; t[0].push(ad[1].trim()); body.forEach(function (r) { r.push(ad[2].trim().replace(/\{([^}]+)\}/g, function (_, n2) { var j = ci(n2); return j >= 0 ? r[j] : ""; })); }); break; }
            }
        });
        return t;
    }
    WB.applySteps = applySteps;
    function runQuery(q) {
        var rows = applySteps(readSrc(q), q.steps), si = q.out != null ? WB.book.sheets.map(function (s) { return s.queryId; }).indexOf(q.id) : -1;
        var s; if (si < 0) { s = WB.norm({ name: WB.uniqueName(q.name || "Query") }); s.queryId = q.id; WB.book.sheets.push(s); si = WB.book.sheets.length - 1; q.out = true; } else { s = WB.book.sheets[si]; s.cells = {}; s.tables = []; s.filter = null; s.filterOut = {}; }
        rows.forEach(function (row, r) { row.forEach(function (v, c) { if (v === "" || v == null) return; var t = typeof v === "number" ? String(v) : String(v); if (typeof v !== "number" && /^[=+\-@]/.test(t) && isNaN(+t)) t = "'" + t; s.cells[E.addr(c, r + 1)] = { input: t, bold: r === 0 || undefined }; }); });
        if (rows.length > 1 && rows[0].length) { var rg = "A1:" + E.addr(rows[0].length - 1, rows.length); s.tables.push({ name: (q.name || "Query").replace(/\W/g, ""), range: rg, style: "#0E6F6C", banded: true }); s.filter = rg; }
        WB.goSheet(si);
    }

    // ------------------------------------------------------------ formula auditing
    var arrows = document.createElementNS("http://www.w3.org/2000/svg", "svg"); arrows.setAttribute("class", "wb-arrows"); document.getElementById("sheetWrap").appendChild(arrows);
    var traced = [];
    function center(g) { var b = WB.boxOf(g); return b ? [b.x + Math.min(b.w, 60) / 2, b.y + b.h / 2, b] : null; }
    function drawArrows() {
        var W = 0, H = 0, html = "<defs><marker id='wbArr' viewBox='0 0 10 10' refX='9' refY='5' markerWidth='7' markerHeight='7' orient='auto'><path d='M0,0 L10,5 L0,10 z' fill='#1F56B8'/></marker><marker id='wbArr2' viewBox='0 0 10 10' refX='9' refY='5' markerWidth='7' markerHeight='7' orient='auto'><path d='M0,0 L10,5 L0,10 z' fill='#C24A1C'/></marker></defs>";
        traced.forEach(function (t) {
            var a = center(t.from), b = center(t.to); if (!a || !b) return; W = Math.max(W, a[0], b[0]) + 40; H = Math.max(H, a[1], b[1]) + 40;
            if (t.from.c1 !== t.from.c2 || t.from.r1 !== t.from.r2) html += "<rect x='" + a[2].x + "' y='" + a[2].y + "' width='" + a[2].w + "' height='" + a[2].h + "' fill='rgba(31,86,184,.06)' stroke='#1F56B8' stroke-width='1.5'/>";
            html += "<circle cx='" + a[0] + "' cy='" + a[1] + "' r='3.5' fill='" + (t.dep ? "#C24A1C" : "#1F56B8") + "'/><line x1='" + a[0] + "' y1='" + a[1] + "' x2='" + b[0] + "' y2='" + b[1] + "' stroke='" + (t.dep ? "#C24A1C" : "#1F56B8") + "' stroke-width='1.8' marker-end='url(#" + (t.dep ? "wbArr2" : "wbArr") + ")'/>";
        });
        arrows.setAttribute("width", W); arrows.setAttribute("height", H); arrows.innerHTML = traced.length ? html : "";
    }
    var win0 = WB.onWindow; WB.onWindow = function () { if (win0) win0(); if (traced.length) drawArrows(); };
    on("tracePrec", function () {
        var a = WB.curAddr(), c = WB.cell(a); if (!c || String(c.input)[0] !== "=") { VK.toast("Click a cell with a formula first.", "info"); return; }
        var p = E.parseAddr(a), refs = E.refsOf(c.input, WB.si).filter(function (r) { return r.si === WB.si && r.g; });
        if (!refs.length) { VK.toast("This formula doesn't use cells on this sheet."); return; }
        refs.forEach(function (r) { traced.push({ from: r.g, to: { c1: p.c, r1: p.r, c2: p.c, r2: p.r } }); }); drawArrows();
    });
    on("traceDep", function () {
        var a = WB.curAddr(), p = E.parseAddr(a), s = sh(), n = 0;
        Object.keys(s.cells).forEach(function (k) { var c = s.cells[k]; if (!c || String(c.input)[0] !== "=") return; if (E.refsOf(c.input, WB.si).some(function (r) { return r.si === WB.si && r.g && E.inRange(r.g, p.c, p.r); })) { var q = E.parseAddr(k); traced.push({ from: { c1: p.c, r1: p.r, c2: p.c, r2: p.r }, to: { c1: q.c, r1: q.r, c2: q.c, r2: q.r }, dep: true }); n++; } });
        if (!n) VK.toast("No formula on this sheet uses " + a + "."); drawArrows();
    });
    on("traceClear", function () { traced = []; drawArrows(); });
    on("evalFormula", function () {
        var a = WB.curAddr(), c = WB.cell(a); if (!c || String(c.input)[0] !== "=") { VK.toast("Click a cell with a formula first.", "info"); return; }
        var f = c.input, steps = [f], cur = f, guard = 0;
        // replace references with their values, then inner function calls with their answers, one at a time
        var refs = E.refsOf(f, WB.si);
        refs.forEach(function (r) { if (!r.g) return; var single = r.g.c1 === r.g.c2 && r.g.r1 === r.g.r2; if (!single) return; var ad = E.addr(r.g.c1, r.g.r1), v = WB.val(ad, r.si); var rep = typeof v === "string" ? '"' + v + '"' : E.isErr(v) ? v.e : String(v); var re = new RegExp("(^|[^A-Za-z0-9_$!])\\$?" + E.colName(r.g.c1) + "\\$?" + r.g.r1 + "(?![0-9A-Za-z(])"); var nx = cur.replace(re, "$1" + rep); if (nx !== cur) { cur = nx; steps.push(cur); } });
        while (guard++ < 30) {
            var m = /([A-Z][A-Z0-9.]*)\(([^()]*)\)/.exec(cur); if (!m) break;
            var v; try { v = E.run(m[0], WB.si); v = E.h.scalar(v); } catch (x) { v = x; }
            var rep = typeof v === "string" ? '"' + v + '"' : E.isErr(v) ? v.e : String(Math.round(v * 1e10) / 1e10);
            cur = cur.slice(0, m.index) + rep + cur.slice(m.index + m[0].length); steps.push(cur);
        }
        var fin = WB.val(a); steps.push("= " + WB.show(fin, c));
        WB.panel("Evaluate formula", "search-plus", "<p class='vk-muted'>" + esc(a) + ", one step at a time:</p><ol class='wb-evsteps'>" + steps.map(function (s) { return "<li><code>" + esc(s) + "</code></li>"; }).join("") + "</ol>", null, null, "620px");
    });
    // watch window: a small floating list of cells and their values
    var watchEl = document.createElement("aside"); watchEl.className = "wb-watch"; watchEl.hidden = true; document.body.appendChild(watchEl);
    function drawWatch() {
        var list = meta().watch || []; if (!list.length) { watchEl.hidden = true; return; }
        watchEl.hidden = false;
        watchEl.innerHTML = "<header><b><i class='fa fa-eye'></i> Watch window</b><button type='button' data-wclose title='Close'><i class='fa fa-times'></i></button></header><table><tr><th>Sheet</th><th>Cell</th><th>Value</th><th>Formula</th><th></th></tr>" + list.map(function (w, i) { var si = E.host.sheetIndex(w.s), v = si >= 0 ? WB.val(w.a, si) : "", c = si >= 0 ? WB.book.sheets[si].cells[w.a] : null; return "<tr><td>" + esc(w.s) + "</td><td>" + esc(w.a) + "</td><td><b>" + esc(WB.show(v, c)) + "</b></td><td><code>" + esc(c && String(c.input)[0] === "=" ? c.input : "") + "</code></td><td><button type='button' data-wdel='" + i + "'><i class='fa fa-times'></i></button></td></tr>"; }).join("") + "</table>";
    }
    on("watchAdd", function () { var m = meta(); m.watch = m.watch || []; WB.eachSel(function (a) { if (m.watch.length < 40) m.watch.push({ s: sh().name, a: a }); }); WB.changed(); drawWatch(); });
    on("watchWindow", function () { if (!(meta().watch || []).length) { VK.toast("Select cells and press Add watch to follow their values here.", "info"); return; } watchEl.hidden = !watchEl.hidden; if (!watchEl.hidden) drawWatch(); });
    watchEl.addEventListener("click", function (e) { var d = e.target.closest("[data-wdel]"); if (d) { meta().watch.splice(+d.getAttribute("data-wdel"), 1); WB.changed(); drawWatch(); } if (e.target.closest("[data-wclose]")) watchEl.hidden = true; });
    var ch0 = WB.onChange; WB.onChange = function () { if (ch0) ch0(); if (!watchEl.hidden) drawWatch(); };
    // manual calculation: formulas keep their last answers until Calculate now (F9)
    on("calcMode", function (m) { meta().calc = m === "manual" ? "manual" : "auto"; WB.changed(); WB.toggles(); VK.toast(m === "manual" ? "Manual: press F9 or Calculate now to work formulas out." : "Formulas work out as you type.", "info"); });
    var clear0 = E.clear, dirty0 = E.dirty, forced = false;
    E.clear = function () { if (meta().calc === "manual" && !forced) return; clear0(); };
    E.dirty = function (l) { if (meta().calc === "manual" && !forced) { E.forget(l); return; } dirty0(l); };
    on("calcFull", function () { forced = true; clear0(); WB.commit(); forced = false; VK.toast("Worked out every formula.", "success"); });
    document.addEventListener("keydown", function (e) { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === "e" || e.key === "E") && !WB.editing() && !e.target.closest("input,textarea,[contenteditable]")) { e.preventDefault(); VK.handlers.flashFill(); } });
    document.addEventListener("keydown", function (e) { if (e.key === "F9") { e.preventDefault(); VK.handlers.calcFull(); } });
    var tog0 = WB.moreToggles; WB.moreToggles = function () { if (tog0) tog0(); WB.setOn("calcMode", "auto", meta().calc !== "manual"); WB.setOn("calcMode", "manual", meta().calc === "manual"); };
    // names from the heading row / first column of the selection
    on("namesFromSel", function () {
        var g = WB.range(); if (g.c1 === g.c2 && g.r1 === g.r2) { VK.toast("Select a block with headings first.", "info"); return; }
        if (!WB.mark()) return; var n = 0, nm = function (t) { t = String(t).trim().replace(/[^\w.]+/g, "_"); if (/^\d/.test(t)) t = "_" + t; return t; };
        if (g.r2 > g.r1) for (var c = g.c1; c <= g.c2; c++) { var h = WB.val(E.addr(c, g.r1)); if (h !== "" && typeof h === "string") { WB.book.names[nm(h)] = "'" + sh().name + "'!$" + E.colName(c) + "$" + (g.r1 + 1) + ":$" + E.colName(c) + "$" + g.r2; n++; } }
        WB.commit(); VK.toast(n + " names made from the heading row. See Name manager.", "success");
    });
    on("useName", function () {
        var keys = Object.keys(WB.book.names); if (!keys.length) { VK.toast("No names yet. Add one in Name manager.", "info"); return; }
        WB.panel("Use in formula", "tags", "<div class='wb-menucols'>" + keys.map(function (k) { return "<button type='button' class='vk-rmi' data-cmd='useNamePick' data-arg='" + esc(k) + "'><b>" + esc(k) + "</b>&nbsp;<small>" + esc(WB.book.names[k]) + "</small></button>"; }).join("") + "</div>", null, null, "520px");
    });
    on("useNamePick", function (k) { WB.close("wbxDialog"); if (WB.editing()) { var ed = document.querySelector(".wb-editor"), p = ed.selectionStart; ed.value = ed.value.slice(0, p) + k + ed.value.slice(ed.selectionEnd); ed.focus(); ed.dispatchEvent(new Event("input")); } else WB.startEdit("=" + k, "edit"); });
    setTimeout(drawWatch, 300);
})();
