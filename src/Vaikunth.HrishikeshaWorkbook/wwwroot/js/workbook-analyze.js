/* Hrishikesha Workbook · calculated fields and items for PivotTables, and Solver.
   Calculated field: p.calcF = [{ name, formula }] — the formula works on the totals of the source fields (=Sales-Cost).
   Calculated item:  p.calcI = [{ field, name, formula }] — a new item of a row or column field (=North+South).
   Solver: sheet.solver = { obj, goal: max|min|value, target, vars, cons: [{ ref, op, rhs }], nonneg, method: lp|nlp|evo, secs }.
   Simplex LP (two-phase simplex + branch and bound for whole numbers), GRG Nonlinear (augmented Lagrangian with BFGS),
   Evolutionary (differential evolution). Our own design, code and wording. ES5 only. */
(function () {
    "use strict";
    var E = window.WBE, WB = window.WB, on = VK.on;
    if (!E || !WB) return;
    function sh() { return WB.sh(); }
    function esc(s) { return WB.esc(s); }
    function q(id) { return document.getElementById(id); }

    // ================================================================ calculated fields and items
    function quoteName(n) { return /^[A-Za-z_][A-Za-z0-9_]*$/.test(n) ? n : "'" + String(n).replace(/'/g, "''") + "'"; }
    var lastBox = null;
    document.addEventListener("focusin", function (e) { var t = e.target; if (t && (t.id === "pcFormula" || t.id === "piFormula")) lastBox = t; });
    on("pivotCalcIns", function (name) {
        var box = lastBox && document.body.contains(lastBox) ? lastBox : (q("pcFormula") || q("piFormula")); if (!box) return;
        var v = box.value, a = box.selectionStart == null ? v.length : box.selectionStart, b = box.selectionEnd == null ? v.length : box.selectionEnd;
        if (!v) { v = "="; a = b = 1; }
        var ins = quoteName(name); box.value = v.slice(0, a) + ins + v.slice(b); box.focus(); box.selectionStart = box.selectionEnd = a + ins.length;
    });
    function chips(list) { return "<div class='wb-pcchips'>" + list.map(function (n) { return "<button type='button' data-cmd='pivotCalcIns' data-arg='" + esc(n) + "'>" + (n === "" ? "<i>(Empty)</i>" : esc(n)) + "</button>"; }).join("") + "</div>"; }
    function needPivot() { var p = WB.curPivot && WB.curPivot(); if (!p) VK.toast("Click inside a PivotTable first.", "info"); return p; }
    function tryFormula(formula, names) {
        var c = WB.pivotSwapNames(formula, names), vars = {};
        c.used.forEach(function (k) { vars["_PV" + k] = 1; });
        try { var r = E.run(c.expr, WB.si, { vars: vars, up: null }); if (E.isErr(r) && r.e === "#NAME?") return "A name in the formula isn't a field here. Pick names from the list."; return ""; }
        catch (ex) { return "The formula can't be read. Check brackets and signs."; }
    }

    on("pivotCalcField", function (edit) {
        var p = needPivot(); if (!p) return;
        var src = WB.pivotSource(p); if (!src) return;
        var list = p.calcF || [], cur = edit ? list.filter(function (c) { return c.name === edit; })[0] : null, n = list.length + 1;
        while (!cur && list.some(function (c) { return c.name === "Field" + n; })) n++;
        WB.panel("Calculated field", "calculator",
            "<p class='vk-muted'>A new field worked out from the totals of other fields, for example <b>=Sales-Cost</b> or <b>=Profit/Sales</b>. Click a field to put it in the formula.</p>" +
            "<div class='vk-two'><label class='vk-field'>Name<input id='pcName' value='" + esc(cur ? cur.name : "Field" + n) + "'" + (cur ? " data-old='" + esc(cur.name) + "'" : "") + "/></label>" +
            "<label class='vk-field'>Formula<input id='pcFormula' value='" + esc(cur ? cur.formula : "= 0") + "' spellcheck='false'/></label></div>" +
            "<h5 class='wb-pch'>Fields</h5>" + chips(src.head) +
            (list.length ? "<h5 class='wb-pch'>Calculated fields in this PivotTable</h5><div class='wb-pclist'>" + list.map(function (c) { return "<div><b>" + esc(c.name) + "</b><code>" + esc(c.formula) + "</code><span><button type='button' class='vk-btn vk-btn-light' data-cmd='pivotCalcField' data-arg='" + esc(c.name) + "' title='Change'><i class='fa fa-pencil'></i></button><button type='button' class='vk-btn vk-btn-light' data-cmd='pivotCalcDel' data-arg='f\u0001" + esc(c.name) + "' title='Delete'><i class='fa fa-trash-o'></i></button></span></div>"; }).join("") + "</div>" : ""),
            cur ? "Change" : "Add", function () {
                var name = String(WB.fval("pcName")).trim(), formula = String(WB.fval("pcFormula")).trim(), old = q("pcName").getAttribute("data-old");
                if (!name) { VK.toast("Give the field a name.", "info"); return false; }
                if (src.head.some(function (h) { return h.toLowerCase() === name.toLowerCase(); })) { VK.toast("A source field already has that name.", "info"); return false; }
                if ((p.calcF || []).some(function (c) { return c.name.toLowerCase() === name.toLowerCase() && c.name !== old; })) { VK.toast("There is already a calculated field with that name.", "info"); return false; }
                if (formula[0] !== "=") formula = "=" + formula;
                var bad = tryFormula(formula, src.head); if (bad) { VK.toast(bad, "error"); return false; }
                WB.pivotChange(function (x) {
                    x.calcF = x.calcF || [];
                    var hit = x.calcF.filter(function (c) { return c.name === (old || name); })[0];
                    if (hit) { x.vals.forEach(function (v) { if (v.f === hit.name) v.f = name; }); hit.name = name; hit.formula = formula; }
                    else { x.calcF.push({ name: name, formula: formula }); x.vals.push({ f: name, agg: "sum" }); }
                });
                VK.toast("Calculated field " + name + " is in the PivotTable.", "success");
            }, "620px");
    });

    on("pivotCalcItem", function (edit) {
        var p = needPivot(); if (!p) return;
        var src = WB.pivotSource(p); if (!src) return;
        var fields = p.rows.concat(p.cols); if (!fields.length) { VK.toast("Put a field in Rows or Columns first. Calculated items are new items of that field.", "info"); return; }
        var list = p.calcI || [], cur = edit ? list.filter(function (c) { return c.field + "\u0001" + c.name === edit; })[0] : null;
        var itemsOf = function (f) { var i = src.head.indexOf(f), seen = {}; if (i >= 0) src.rows.forEach(function (r) { seen[r[i].t] = 1; }); return Object.keys(seen).sort(function (a, b) { return String(a).localeCompare(String(b), undefined, { numeric: true }); }); };
        var first = cur ? cur.field : fields[0];
        var body = WB.panel("Calculated item", "calculator",
            "<p class='vk-muted'>A new item made from other items of the same field, for example <b>=North+South</b> or <b>=Q4-Q3</b>. It works for every value field.</p>" +
            "<div class='vk-two'><label class='vk-field'>Field<select id='piField'>" + fields.map(function (f) { return "<option" + (f === first ? " selected" : "") + ">" + esc(f) + "</option>"; }).join("") + "</select></label>" +
            "<label class='vk-field'>Name<input id='piName' value='" + esc(cur ? cur.name : "Item" + (list.length + 1)) + "'" + (cur ? " data-old='" + esc(cur.name) + "'" : "") + "/></label></div>" +
            "<label class='vk-field'>Formula<input id='piFormula' value='" + esc(cur ? cur.formula : "= 0") + "' spellcheck='false'/></label>" +
            "<h5 class='wb-pch'>Items</h5>" + fields.map(function (f) { return "<div data-pi-items='" + esc(f) + "'" + (f === first ? "" : " hidden") + ">" + chips(itemsOf(f).slice(0, 400)) + "</div>"; }).join("") +
            (list.length ? "<h5 class='wb-pch'>Calculated items in this PivotTable</h5><div class='wb-pclist'>" + list.map(function (c) { var k = c.field + "\u0001" + c.name; return "<div><b>" + esc(c.field) + " › " + esc(c.name) + "</b><code>" + esc(c.formula) + "</code><span><button type='button' class='vk-btn vk-btn-light' data-cmd='pivotCalcItem' data-arg='" + esc(k) + "' title='Change'><i class='fa fa-pencil'></i></button><button type='button' class='vk-btn vk-btn-light' data-cmd='pivotCalcDel' data-arg='i\u0001" + esc(k) + "' title='Delete'><i class='fa fa-trash-o'></i></button></span></div>"; }).join("") + "</div>" : ""),
            cur ? "Change" : "Add", function () {
                var field = WB.fval("piField"), name = String(WB.fval("piName")).trim(), formula = String(WB.fval("piFormula")).trim(), old = q("piName").getAttribute("data-old");
                if (!name) { VK.toast("Give the item a name.", "info"); return false; }
                var names = itemsOf(field);
                if (names.some(function (n) { return n.toLowerCase() === name.toLowerCase(); })) { VK.toast(field + " already has an item called " + name + ".", "info"); return false; }
                if (formula[0] !== "=") formula = "=" + formula;
                var bad = tryFormula(formula, names); if (bad) { VK.toast(bad.replace("isn't a field here", "isn't an item of " + field), "error"); return false; }
                WB.pivotChange(function (x) {
                    x.calcI = x.calcI || [];
                    var hit = x.calcI.filter(function (c) { return c.field === (cur ? cur.field : field) && c.name === (old || name); })[0];
                    if (hit) { hit.field = field; hit.name = name; hit.formula = formula; } else x.calcI.push({ field: field, name: name, formula: formula });
                });
                VK.toast("Calculated item " + name + " added to " + field + ".", "success");
            }, "620px");
        var sel = body && body.querySelector("#piField");
        if (sel) sel.addEventListener("change", function () { [].forEach.call(body.querySelectorAll("[data-pi-items]"), function (d) { d.hidden = d.getAttribute("data-pi-items") !== sel.value; }); });
    });

    on("pivotCalcDel", function (arg) {
        var p = needPivot(); if (!p) return;
        var parts = String(arg).split("\u0001");
        WB.pivotChange(function (x) {
            if (parts[0] === "f") { x.calcF = (x.calcF || []).filter(function (c) { return c.name !== parts[1]; }); x.vals = x.vals.filter(function (v) { return v.f !== parts[1]; }); }
            else x.calcI = (x.calcI || []).filter(function (c) { return !(c.field === parts[1] && c.name === parts[2]); });
        });
        WB.close("wbxDialog");
        VK.toast("Deleted.", "success");
    });

    on("pivotCalcList", function () {
        var p = needPivot(); if (!p) return;
        var f = p.calcF || [], it = p.calcI || [];
        WB.panel("Formulas in " + p.name, "list-ol",
            (f.length || it.length ? "" : "<p class='vk-muted'>This PivotTable has no calculated fields or items yet.</p>") +
            (f.length ? "<h5 class='wb-pch'>Calculated fields</h5><div class='wb-pclist'>" + f.map(function (c) { return "<div><b>" + esc(c.name) + "</b><code>" + esc(c.formula) + "</code><span><button type='button' class='vk-btn vk-btn-light' data-cmd='pivotCalcField' data-arg='" + esc(c.name) + "' title='Change'><i class='fa fa-pencil'></i></button></span></div>"; }).join("") + "</div>" : "") +
            (it.length ? "<h5 class='wb-pch'>Calculated items</h5><div class='wb-pclist'>" + it.map(function (c) { return "<div><b>" + esc(c.field) + " › " + esc(c.name) + "</b><code>" + esc(c.formula) + "</code><span><button type='button' class='vk-btn vk-btn-light' data-cmd='pivotCalcItem' data-arg='" + esc(c.field + "\u0001" + c.name) + "' title='Change'><i class='fa fa-pencil'></i></button></span></div>"; }).join("") + "</div>" : "") +
            "<p class='vk-muted wb-pcnote'>Calculated fields use the totals of the fields they name. Calculated items are left out of grand totals, so nothing is counted twice.</p>", null, null, "600px");
    });

    // ================================================================ Solver: the maths
    var EPS = 1e-9;
    /** Minimises c·x subject to rows {a, op: <=|>=|=, b} and x ≥ 0. Two-phase simplex with Bland's rule. */
    function simplex(c, rows, n) {
        var R = rows.map(function (r) {
            var a = r.a.slice(0, n), b = r.b, op = r.op;
            if (b < 0) { a = a.map(function (v) { return -v; }); b = -b; op = op === "<=" ? ">=" : op === ">=" ? "<=" : "="; }
            return { a: a, b: b, op: op };
        });
        var m = R.length, nS = 0, nA = 0, i, j;
        R.forEach(function (r) { if (r.op !== "=") nS++; if (r.op !== "<=") nA++; });
        var N = n + nS + nA, T = [], basis = [], isArt = [], si = n, ai = n + nS;
        for (j = 0; j < N; j++) isArt.push(j >= n + nS);
        R.forEach(function (r, k) {
            var row = []; for (j = 0; j <= N; j++) row.push(0);
            for (j = 0; j < n; j++) row[j] = r.a[j] || 0;
            row[N] = r.b;
            if (r.op === "<=") { row[si] = 1; basis[k] = si++; }
            else if (r.op === ">=") { row[si++] = -1; row[ai] = 1; basis[k] = ai++; }
            else { row[ai] = 1; basis[k] = ai++; }
            T.push(row);
        });
        function pivot(r, col) {
            var pr = T[r], pv = pr[col], k;
            for (k = 0; k <= N; k++) pr[k] /= pv;
            for (var i2 = 0; i2 < m; i2++) if (i2 !== r) { var f = T[i2][col]; if (Math.abs(f) > EPS) { var row = T[i2]; for (k = 0; k <= N; k++) row[k] -= f * pr[k]; } }
            basis[r] = col;
        }
        function run(cost, allowArt) {
            var d = cost.slice(); d.push(0);
            for (var i2 = 0; i2 < m; i2++) { var cb = cost[basis[i2]]; if (cb) for (var k = 0; k <= N; k++) d[k] -= cb * T[i2][k]; }
            for (var it = 0; it < 20000; it++) {
                var col = -1;
                for (var k2 = 0; k2 < N; k2++) if ((allowArt || !isArt[k2]) && d[k2] < -1e-9) { col = k2; break; }
                if (col < 0) return "ok";
                var r = -1, best = Infinity;
                for (var i3 = 0; i3 < m; i3++) { var a = T[i3][col]; if (a > 1e-9) { var ratio = T[i3][N] / a; if (ratio < best - 1e-12 || (Math.abs(ratio - best) <= 1e-12 && basis[i3] < basis[r])) { best = ratio; r = i3; } } }
                if (r < 0) return "unbounded";
                var f = d[col]; pivot(r, col); for (var k3 = 0; k3 <= N; k3++) d[k3] -= f * T[r][k3];
            }
            return "limit";
        }
        if (nA) {
            var c1 = []; for (j = 0; j < N; j++) c1.push(isArt[j] ? 1 : 0);
            run(c1, true);
            var art = 0; for (i = 0; i < m; i++) if (isArt[basis[i]]) art += T[i][N];
            if (art > 1e-7 * Math.max(1, R.reduce(function (s, r) { return s + Math.abs(r.b); }, 0))) return { status: "infeasible" };
            for (i = 0; i < m; i++) if (isArt[basis[i]]) { for (j = 0; j < n + nS; j++) if (Math.abs(T[i][j]) > 1e-9) { pivot(i, j); break; } }
        }
        var c2 = []; for (j = 0; j < N; j++) c2.push(j < n ? (c[j] || 0) : 0);
        var st = run(c2, false);
        if (st !== "ok") return { status: st };
        var x = []; for (j = 0; j < n; j++) x.push(0);
        for (i = 0; i < m; i++) if (basis[i] < n) x[basis[i]] = T[i][N];
        var z = 0; for (j = 0; j < n; j++) z += (c[j] || 0) * x[j];
        return { status: "ok", x: x, z: z };
    }
    /** Simplex with branch and bound for whole-number variables. */
    function milp(c, rows, n, ints, deadline) {
        var best = null, nodes = 0, stack = [[]], stop = "";
        while (stack.length) {
            if (++nodes > 20000 || Date.now() > deadline) { stop = "limit"; break; }
            var extra = stack.pop(), r = simplex(c, rows.concat(extra), n);
            if (r.status === "unbounded" && !best) return r;
            if (r.status !== "ok") continue;
            if (best && r.z >= best.z - 1e-9 * Math.max(1, Math.abs(best.z))) continue;
            var pick = -1, frac = 0;
            ints.forEach(function (j) { var f = Math.abs(r.x[j] - Math.round(r.x[j])); if (f > 1e-6 && f > frac) { frac = f; pick = j; } });
            if (pick < 0) { r.x = r.x.map(function (v, j) { return ints.indexOf(j) >= 0 ? Math.round(v) : v; }); best = r; continue; }
            var a = []; for (var k = 0; k < n; k++) a.push(k === pick ? 1 : 0);
            stack.push(extra.concat([{ a: a, op: ">=", b: Math.ceil(r.x[pick]) }]));
            stack.push(extra.concat([{ a: a, op: "<=", b: Math.floor(r.x[pick]) }]));
        }
        if (!best) return { status: stop || "infeasible" };
        best.stopped = stop; return best;
    }
    /** Augmented Lagrangian with projected BFGS. q(x) → { f, g: [≤ 0], h: [= 0] }. */
    function grg(q, x0, lo, hi, deadline) {
        var n = x0.length, x = clamp(x0.slice()), lg = null, lh = null, mu = 10, evals = 0;
        function clamp(v) { for (var j = 0; j < n; j++) { if (v[j] < lo[j]) v[j] = lo[j]; if (v[j] > hi[j]) v[j] = hi[j]; } return v; }
        function viol(o) { var s = 0; o.g.forEach(function (g) { if (g > 0) s = Math.max(s, g); }); o.h.forEach(function (h) { s = Math.max(s, Math.abs(h)); }); return s; }
        function L(v) {
            var o = q(v); evals++; if (!isFinite(o.f)) return Infinity;
            var s = o.f;
            o.h.forEach(function (h, i) { s += lh[i] * h + mu / 2 * h * h; });
            o.g.forEach(function (g, i) { var t = Math.max(0, lg[i] + mu * g); s += (t * t - lg[i] * lg[i]) / (2 * mu); });
            return s;
        }
        function grad(v, f0) {
            var gr = [];
            for (var j = 0; j < n; j++) {
                var h = 1e-6 * Math.max(1, Math.abs(v[j])), a = v.slice(), b = v.slice();
                a[j] += h; b[j] -= h;
                var up = a[j] <= hi[j], dn = b[j] >= lo[j];
                if (up && dn) gr.push((L(a) - L(b)) / (2 * h)); else if (up) gr.push((L(a) - f0) / h); else if (dn) gr.push((f0 - L(b)) / h); else gr.push(0);
            }
            return gr;
        }
        var o0 = q(x); lg = o0.g.map(function () { return 0; }); lh = o0.h.map(function () { return 0; });
        var lastV = viol(o0), timedOut = false;
        for (var outer = 0; outer < 40; outer++) {
            // inner: projected BFGS on L
            var H = null, f0 = L(x), g0 = grad(x, f0);
            for (var it = 0; it < 300; it++) {
                if (Date.now() > deadline) { timedOut = true; break; }
                if (!H) { H = []; for (var a = 0; a < n; a++) { H.push([]); for (var b = 0; b < n; b++) H[a].push(a === b ? 1 : 0); } }
                var p = [], j, k;
                for (j = 0; j < n; j++) { var s = 0; for (k = 0; k < n; k++) s -= H[j][k] * g0[k]; p.push(s); }
                // do not push into an active bound
                for (j = 0; j < n; j++) if ((x[j] <= lo[j] && p[j] < 0) || (x[j] >= hi[j] && p[j] > 0)) p[j] = 0;
                var slope = 0; for (j = 0; j < n; j++) slope += p[j] * g0[j];
                if (slope >= 0) { if (H.reset) break; H = null; H = []; for (a = 0; a < n; a++) { H.push([]); for (b = 0; b < n; b++) H[a].push(a === b ? 1 : 0); } H.reset = true; continue; }
                var t = 1, xn, fn, ok = false;
                for (var ls = 0; ls < 40; ls++) {
                    xn = clamp(x.map(function (v, i) { return v + t * p[i]; })); fn = L(xn);
                    if (fn <= f0 + 1e-4 * t * slope) { ok = true; break; }
                    t /= 2;
                }
                if (!ok) { if (H.reset) break; H = null; H = []; for (a = 0; a < n; a++) { H.push([]); for (b = 0; b < n; b++) H[a].push(a === b ? 1 : 0); } H.reset = true; continue; }
                var gn = grad(xn, fn), sv = [], yv = [], sy = 0, moved = 0;
                for (j = 0; j < n; j++) { sv.push(xn[j] - x[j]); yv.push(gn[j] - g0[j]); sy += sv[j] * yv[j]; moved = Math.max(moved, Math.abs(sv[j]) / Math.max(1, Math.abs(x[j]))); }
                var drop = Math.abs(f0 - fn) / Math.max(1, Math.abs(f0));
                x = xn; f0 = fn; g0 = gn;
                if (sy > 1e-12) {   // BFGS update of the inverse Hessian
                    var Hy = [], yHy = 0;
                    for (j = 0; j < n; j++) { var s2 = 0; for (k = 0; k < n; k++) s2 += H[j][k] * yv[k]; Hy.push(s2); yHy += yv[j] * s2; }
                    for (j = 0; j < n; j++) for (k = 0; k < n; k++) H[j][k] += ((sy + yHy) * sv[j] * sv[k]) / (sy * sy) - (Hy[j] * sv[k] + sv[j] * Hy[k]) / sy;
                }
                H.reset = false;
                if (moved < 1e-10 || drop < 1e-13) break;
            }
            var o = q(x), v = viol(o);
            o.h.forEach(function (h, i) { lh[i] += mu * h; });
            o.g.forEach(function (g, i) { lg[i] = Math.max(0, lg[i] + mu * g); });
            if (v > 0.25 * lastV) mu = Math.min(mu * 10, 1e10);
            var scale = 1e-7 * Math.max(1, Math.abs(o.f));
            if (v <= 1e-6 && outer > 0 && Math.abs(v - lastV) < scale + 1e-9 && it < 3) { lastV = v; break; }
            lastV = v;
            if (timedOut) break;
        }
        return { x: x, timedOut: timedOut, evals: evals };
    }
    /** Differential evolution with feasibility-first comparison. */
    function evo(q, x0, lo, hi, ints, deadline) {
        var n = x0.length, NP = Math.max(20, Math.min(90, 10 * n)), pop = [], fit = [];
        function fix(v) { for (var j = 0; j < n; j++) { if (ints[j]) v[j] = Math.round(v[j]); if (v[j] < lo[j]) v[j] = ints[j] ? Math.ceil(lo[j]) : lo[j]; if (v[j] > hi[j]) v[j] = ints[j] ? Math.floor(hi[j]) : hi[j]; } return v; }
        function score(v) { var o = q(v), s = 0; o.g.forEach(function (g) { if (g > 1e-7) s += g; }); o.h.forEach(function (h) { if (Math.abs(h) > 1e-7) s += Math.abs(h); }); return { f: isFinite(o.f) ? o.f : Infinity, v: s }; }
        function better(a, b) { if (a.v === 0 && b.v === 0) return a.f < b.f; if (a.v === 0) return true; if (b.v === 0) return false; return a.v < b.v; }
        for (var i = 0; i < NP; i++) { var v = i === 0 ? fix(x0.slice()) : fix(x0.map(function (_, j) { return lo[j] + Math.random() * (hi[j] - lo[j]); })); pop.push(v); fit.push(score(v)); }
        var bestI = 0; for (i = 1; i < NP; i++) if (better(fit[i], fit[bestI])) bestI = i;
        var still = 0, gen = 0, timedOut = false;
        for (gen = 0; gen < 3000 && still < 200; gen++) {
            if (Date.now() > deadline) { timedOut = true; break; }
            var before = fit[bestI];
            for (i = 0; i < NP; i++) {
                var a, b, c; do { a = Math.floor(Math.random() * NP); } while (a === i); do { b = Math.floor(Math.random() * NP); } while (b === i || b === a); do { c = Math.floor(Math.random() * NP); } while (c === i || c === a || c === b);
                var F = 0.5 + Math.random() * 0.4, jr = Math.floor(Math.random() * n), trial = pop[i].slice();
                for (var j = 0; j < n; j++) if (j === jr || Math.random() < 0.9) trial[j] = pop[a][j] + F * (pop[b][j] - pop[c][j]);
                fix(trial); var ft = score(trial);
                if (!better(fit[i], ft)) { pop[i] = trial; fit[i] = ft; if (better(ft, fit[bestI])) bestI = i; }
            }
            if (before === fit[bestI] || (fit[bestI].v === before.v && Math.abs(fit[bestI].f - before.f) < 1e-10 * Math.max(1, Math.abs(before.f)))) still++; else still = 0;
        }
        return { x: pop[bestI], timedOut: timedOut, gens: gen };
    }
    WB.solverMath = { simplex: simplex, milp: milp, grg: grg, evo: evo };

    // ================================================================ Solver: the sheet side
    function cellsOf(spec) {
        var out = [];
        String(spec || "").split(/[,;]/).forEach(function (part) {
            part = part.trim().replace(/\$/g, ""); if (!part) return;
            var bang = part.lastIndexOf("!"); if (bang >= 0) part = part.slice(bang + 1);
            var g = E.parseRange(part); if (!g) { out.bad = part; return; }
            for (var r = g.r1; r <= g.r2; r++) for (var c = g.c1; c <= g.c2; c++) out.push(E.addr(c, r));
        });
        return out;
    }
    function num(a) { var v = WB.val(a); return typeof v === "number" ? v : typeof v === "boolean" ? +v : v === "" || v == null ? 0 : NaN; }
    var OPS = { "<=": "≤", ">=": "≥", "=": "=", "int": "whole number", "bin": "0 or 1" };
    function model() { var m = sh().solver; return m ? JSON.parse(JSON.stringify(m)) : { obj: "", goal: "max", target: 0, vars: "", cons: [], nonneg: true, method: "lp", secs: 30 }; }
    function conRow(c) {
        c = c || { ref: "", op: "<=", rhs: "" };
        return "<div class='wb-svcon'><input data-sv='ref' value='" + esc(c.ref) + "' placeholder='Cell or range'/><select data-sv='op'>" + Object.keys(OPS).map(function (k) { return "<option value='" + k + "'" + (c.op === k ? " selected" : "") + ">" + OPS[k] + "</option>"; }).join("") + "</select><input data-sv='rhs' value='" + esc(c.rhs) + "' placeholder='Number or cell'" + (c.op === "int" || c.op === "bin" ? " disabled" : "") + "/><button type='button' class='vk-btn vk-btn-light' data-cmd='solverConDel' title='Remove'><i class='fa fa-times'></i></button></div>";
    }
    on("solver", function () {
        var m = model();
        if (!m.obj) { var a = WB.curAddr(), c = sh().cells[a]; if (c && String(c.input)[0] === "=") m.obj = a; }
        var body = WB.panel("Solver", "crosshairs",
            "<p class='vk-muted'>Find the values of some cells that make a formula as large or as small as it can be, or equal to a value, while keeping to your rules.</p>" +
            "<div class='vk-two'><label class='vk-field'>Objective cell (a formula)<input id='svObj' value='" + esc(m.obj) + "' placeholder='e.g. F10'/></label>" +
            "<label class='vk-field'>By changing these cells<input id='svVars' value='" + esc(m.vars) + "' placeholder='e.g. B2:B5'/></label></div>" +
            "<div class='wb-svgoal'><span>Make it</span>" + [["max", "As large as possible"], ["min", "As small as possible"], ["value", "Equal to"]].map(function (g) { return "<label><input type='radio' name='svGoal' value='" + g[0] + "'" + (m.goal === g[0] ? " checked" : "") + "/> " + g[1] + "</label>"; }).join("") + "<input id='svTarget' type='number' value='" + esc(m.target || 0) + "'/></div>" +
            "<h5 class='wb-pch'>Rules (constraints)</h5><div id='svCons' class='wb-svcons'>" + m.cons.map(conRow).join("") + "</div>" +
            "<div class='wb-btnrow'><button type='button' class='vk-btn vk-btn-light' data-cmd='solverConAdd'><i class='fa fa-plus'></i> Add a rule</button><button type='button' class='vk-btn vk-btn-light' data-cmd='solverReset'><i class='fa fa-eraser'></i> Clear everything</button></div>" +
            "<div class='vk-two'><label class='vk-field'>Method<select id='svMethod'><option value='lp'" + (m.method === "lp" ? " selected" : "") + ">Simplex LP (straight-line models)</option><option value='nlp'" + (m.method === "nlp" ? " selected" : "") + ">GRG Nonlinear (smooth curves)</option><option value='evo'" + (m.method === "evo" ? " selected" : "") + ">Evolutionary (anything, needs limits)</option></select></label>" +
            "<label class='vk-field'>Stop after (seconds)<input id='svSecs' type='number' min='1' max='600' value='" + (m.secs || 30) + "'/></label></div>" +
            "<label class='wb-svchk'><input type='checkbox' id='svNonneg'" + (m.nonneg !== false ? " checked" : "") + "/> Changing cells can't go below zero</label>",
            "Solve", function () {
                var mm = readForm(); if (!mm) return false;
                sh().solver = mm;
                setTimeout(function () { solve(mm); }, 40);
            }, "680px");
        if (body) body.addEventListener("change", function (e) { if (e.target.getAttribute("data-sv") === "op") { var r = e.target.parentNode.querySelector("[data-sv=rhs]"); r.disabled = e.target.value === "int" || e.target.value === "bin"; } });
    });
    on("solverConAdd", function () { var box = q("svCons"); if (!box) return; box.insertAdjacentHTML("beforeend", conRow()); var l = box.lastElementChild.querySelector("input"); if (l) l.focus(); });
    on("solverConDel", function () { });   // the row is removed by the click listener below, which knows which button was pressed
    document.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest(".wb-svcon [data-cmd=solverConDel]"); if (b) { var row = b.closest(".wb-svcon"); if (row && row.parentNode) row.parentNode.removeChild(row); } }, true);
    on("solverReset", function () { ["svObj", "svVars"].forEach(function (id) { if (q(id)) q(id).value = ""; }); if (q("svCons")) q("svCons").innerHTML = ""; if (q("svTarget")) q("svTarget").value = 0; });
    function readForm() {
        var goal = (document.querySelector("input[name=svGoal]:checked") || {}).value || "max";
        var m = { obj: String(WB.fval("svObj")).trim().toUpperCase().replace(/\$/g, ""), goal: goal, target: parseFloat(WB.fval("svTarget")) || 0, vars: String(WB.fval("svVars")).trim().toUpperCase(), cons: [], nonneg: !!WB.fval("svNonneg"), method: WB.fval("svMethod") || "lp", secs: Math.max(1, Math.min(600, parseInt(WB.fval("svSecs"), 10) || 30)) };
        [].forEach.call(document.querySelectorAll("#svCons .wb-svcon"), function (row) {
            var ref = row.querySelector("[data-sv=ref]").value.trim().toUpperCase(), op = row.querySelector("[data-sv=op]").value, rhs = row.querySelector("[data-sv=rhs]").value.trim();
            if (ref) m.cons.push({ ref: ref, op: op, rhs: op === "int" || op === "bin" ? "" : rhs.toUpperCase() });
        });
        if (!E.parseAddr(m.obj)) { VK.toast("Type the objective cell, for example F10.", "info"); return null; }
        var c = sh().cells[m.obj]; if (!c || String(c.input)[0] !== "=") { VK.toast(m.obj + " needs a formula that uses the changing cells.", "info"); return null; }
        var vs = cellsOf(m.vars); if (!vs.length || vs.bad) { VK.toast("Type the changing cells, for example B2:B5.", "info"); return null; }
        if (vs.length > 200) { VK.toast("Solver can change up to 200 cells.", "info"); return null; }
        var f = vs.filter(function (a) { var x = sh().cells[a]; return x && String(x.input)[0] === "="; })[0];
        if (f) { VK.toast(f + " holds a formula. Changing cells must hold plain numbers.", "info"); return null; }
        for (var i = 0; i < m.cons.length; i++) {
            var k = m.cons[i], L = cellsOf(k.ref); if (!L.length || L.bad) { VK.toast("Rule " + (i + 1) + ": " + k.ref + " isn't a cell or range.", "info"); return null; }
            if (k.op === "int" || k.op === "bin") { if (L.some(function (a) { return vs.indexOf(a) < 0; })) { VK.toast("Rule " + (i + 1) + ": whole-number and 0-or-1 rules only go on changing cells.", "info"); return null; } continue; }
            if (k.rhs === "" || (isNaN(+k.rhs) && !cellsOf(k.rhs).length)) { VK.toast("Rule " + (i + 1) + " needs a number or a cell on the right.", "info"); return null; }
            if (isNaN(+k.rhs)) { var Rr = cellsOf(k.rhs); if (Rr.bad || (Rr.length !== 1 && Rr.length !== L.length)) { VK.toast("Rule " + (i + 1) + ": the two sides must be the same size, or the right side one cell.", "info"); return null; } }
        }
        return m;
    }
    // turn the model into numbers the maths can use
    function build(m) {
        var vs = cellsOf(m.vars), n = vs.length, lo = [], hi = [], ints = [], scal = [];
        for (var j = 0; j < n; j++) { lo.push(m.nonneg ? 0 : -Infinity); hi.push(Infinity); ints.push(false); }
        m.cons.forEach(function (k, ki) {
            var L = cellsOf(k.ref);
            if (k.op === "int" || k.op === "bin") { L.forEach(function (a) { var j2 = vs.indexOf(a); ints[j2] = true; if (k.op === "bin") { lo[j2] = Math.max(lo[j2], 0); hi[j2] = Math.min(hi[j2], 1); } }); return; }
            var R = isNaN(+k.rhs) ? cellsOf(k.rhs) : null;
            L.forEach(function (a, i) { scal.push({ l: a, r: R ? (R.length === 1 ? R[0] : R[i]) : +k.rhs, op: k.op, k: ki, text: a + " " + OPS[k.op] + " " + (R ? (R.length === 1 ? R[0] : R[i]) : k.rhs) }); });
            // a plain bound on a changing cell also limits the search (used by Evolutionary)
            if (!R) L.forEach(function (a) { var j3 = vs.indexOf(a); if (j3 < 0) return; if (k.op === "<=" || k.op === "=") hi[j3] = Math.min(hi[j3], +k.rhs); if (k.op === ">=" || k.op === "=") lo[j3] = Math.max(lo[j3], +k.rhs); });
        });
        var cells = vs.map(function (a) { return WB.cell(a, true); }), orig = cells.map(function (c) { return c.input; });
        var x0 = vs.map(function (a) { var v = num(a); return isFinite(v) ? v : 0; });
        var sign = m.goal === "min" ? 1 : m.goal === "max" ? -1 : 0, evals = 0;
        function setX(x) { for (var i = 0; i < n; i++) cells[i].input = String(x[i]); E.clear(); }
        function qf(x) {
            setX(x); evals++;
            var f = num(m.obj), g = [], h = [];
            scal.forEach(function (s) { var d = num(s.l) - (typeof s.r === "number" ? s.r : num(s.r)); if (s.op === "<=") g.push(d); else if (s.op === ">=") g.push(-d); else h.push(d); });
            if (!sign) h.push(f - m.target);
            return { f: sign ? sign * f : 0, raw: f, g: g, h: h };
        }
        return { vs: vs, n: n, lo: lo, hi: hi, ints: ints, scal: scal, cells: cells, orig: orig, x0: x0, q: qf, setX: setX, evals: function () { return evals; } };
    }
    function feasible(o) { var tol = 1e-6; return o.g.every(function (g) { return g <= tol * 10; }) && o.h.every(function (h) { return Math.abs(h) <= tol * 10; }); }
    function solve(m) {
        if (!WB.mark()) return;
        var b = build(m), t0 = Date.now(), deadline = t0 + m.secs * 1000, res = { ok: false, msg: "", x: null }, i, j;
        var o0 = b.q(b.x0), startF = o0.raw;
        if (!isFinite(startF)) { restore(b); WB.commit(); VK.toast("The objective cell shows an error or text. Fix it first.", "error"); return; }
        try {
            if (m.method === "lp") {
                // read the straight-line coefficients by moving each cell by one, then check the model really is straight-line
                var base = b.x0.map(function (v) { return v; }), q0 = flat(o0), G = [];
                for (j = 0; j < b.n; j++) { var xj = base.slice(); xj[j] += 1; var qj = flat(b.q(xj)); G.push(qj.map(function (v, k) { return v - q0[k]; })); }
                var linear = true;
                for (var tr = 0; tr < 2 && linear; tr++) {
                    var xr = base.map(function (v) { return v + (Math.random() * 6 - 2); }), qr = flat(b.q(xr));
                    for (var k = 0; k < q0.length; k++) { var pred = q0[k]; for (j = 0; j < b.n; j++) pred += G[j][k] * (xr[j] - base[j]); if (!isFinite(qr[k]) || Math.abs(pred - qr[k]) > 1e-6 * Math.max(1, Math.abs(qr[k]))) { linear = false; break; } }
                }
                if (!linear) { res.msg = "This model isn't a straight-line (linear) one, so Simplex LP can't solve it. Choose GRG Nonlinear and solve again."; }
                else {
                    // variables: x = lo + y (y ≥ 0) when there is a lower bound, else x = y⁺ − y⁻
                    var map = [], nv = 0;
                    for (j = 0; j < b.n; j++) { if (isFinite(b.lo[j])) map.push({ p: nv++, off: b.lo[j] }); else { map.push({ p: nv, m: nv + 1, off: 0 }); nv += 2; } }
                    var coef = function (k) { var a = []; for (var z = 0; z < nv; z++) a.push(0); var cst = q0[k]; for (j = 0; j < b.n; j++) { var gk = G[j][k]; cst += gk * (map[j].off - base[j]); a[map[j].p] += gk; if (map[j].m != null) a[map[j].m] -= gk; } return { a: a, c: cst }; };
                    var obj = coef(0), rows = [], ng = o0.g.length;
                    for (k = 1; k < q0.length; k++) { var r = coef(k); rows.push({ a: r.a, op: k <= ng ? "<=" : "=", b: -r.c }); }
                    for (j = 0; j < b.n; j++) if (isFinite(b.hi[j])) { var a2 = []; for (var z = 0; z < nv; z++) a2.push(0); a2[map[j].p] = 1; if (map[j].m != null) a2[map[j].m] = -1; rows.push({ a: a2, op: "<=", b: b.hi[j] - map[j].off }); }
                    var intIdx = []; for (j = 0; j < b.n; j++) if (b.ints[j]) intIdx.push(map[j].p);   // whole numbers need a lower bound to stay exact
                    var sol = intIdx.length ? milp(obj.a, rows, nv, intIdx, deadline) : simplex(obj.a, rows, nv);
                    if (sol.status === "ok") { res.x = map.map(function (mp) { var v = sol.x[mp.p] + mp.off - (mp.m != null ? sol.x[mp.m] : 0); return Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v) : v; }); res.ok = true; res.stopped = sol.stopped; }
                    else res.msg = sol.status === "unbounded" ? "The objective can grow without limit. Add a rule that caps the changing cells." : sol.status === "infeasible" ? "No values meet all the rules together. Loosen a rule and try again." : "Solver stopped at the time limit before finishing.";
                }
            } else if (m.method === "nlp") {
                var r1 = grg(b.q, b.x0, b.lo, b.hi, deadline);
                if (b.ints.some(function (v) { return v; })) {   // whole numbers: round them, hold them, and polish the rest
                    var lo2 = b.lo.slice(), hi2 = b.hi.slice();
                    for (j = 0; j < b.n; j++) if (b.ints[j]) lo2[j] = hi2[j] = Math.round(r1.x[j]);
                    var r2 = grg(b.q, r1.x.map(function (v, jj) { return b.ints[jj] ? Math.round(v) : v; }), lo2, hi2, deadline);
                    r1 = { x: r2.x, timedOut: r1.timedOut || r2.timedOut };
                }
                res.x = r1.x; res.ok = true; res.stopped = r1.timedOut ? "limit" : ""; res.local = true;
            } else {
                var miss = []; for (j = 0; j < b.n; j++) if (!isFinite(b.lo[j]) || !isFinite(b.hi[j])) miss.push(b.vs[j]);
                if (miss.length) res.msg = "Evolutionary needs a lowest and highest value for every changing cell. Add rules like " + miss[0] + " ≥ 0 and " + miss[0] + " ≤ 100" + (miss.length > 1 ? " (also " + (miss.length - 1) + " more)." : ".");
                else { var r3 = evo(b.q, b.x0, b.lo, b.hi, b.ints, deadline); res.x = r3.x; res.ok = true; res.stopped = r3.timedOut ? "limit" : ""; res.evoMsg = true; }
            }
        } catch (ex) { res.msg = "Solver hit a problem: " + (ex && ex.message || ex); res.ok = false; }
        var secs = ((Date.now() - t0) / 1000).toFixed(1);
        if (!res.ok || !res.x) { restore(b); WB.commit(); report(m, b, null, startF, res.msg, secs); return; }
        var x = res.x.map(function (v) { var r6 = Math.round(v * 1e6) / 1e6; if (Math.abs(v - r6) < 1e-7 * Math.max(1, Math.abs(v))) v = r6; var r = Math.round(v * 1e9) / 1e9; return Math.abs(r) < 1e-12 ? 0 : r; });
        var of = b.q(x), good = feasible(of), msg;
        if (!good) msg = "Solver couldn't find values that meet every rule. The closest values it found are shown.";
        else if (res.stopped === "limit") msg = "Solver stopped at the time limit. The best values it found are shown, and every rule is met.";
        else if (res.evoMsg) msg = "Solver found a good answer that meets every rule. Evolutionary search can't prove it's the very best.";
        else if (res.local) msg = "Solver found an answer that meets every rule. It is the best nearby answer (a local optimum).";
        else msg = "Solver found an answer. Every rule is met and it is the best possible (optimal).";
        WB.commit();
        report(m, b, x, startF, msg, secs, good);
    }
    function flat(o) { return [o.f].concat(o.g, o.h); }
    function restore(b) { for (var i = 0; i < b.n; i++) b.cells[i].input = b.orig[i]; E.clear(); }
    var lastRun = null;
    function report(m, b, x, startF, msg, secs, good) {
        lastRun = { m: m, b: b, x: x, startF: startF, msg: msg, good: good, secs: secs };
        var endF = x ? num(m.obj) : startF;
        WB.panel("Solver results", x && good ? "check-circle" : "info-circle",
            "<div class='wb-svres " + (x && good ? "ok" : "bad") + "'><i class='fa fa-" + (x && good ? "check-circle" : "exclamation-circle") + "'></i><p>" + esc(msg) + "</p></div>" +
            (x ? "<div class='wb-svsum'><span>Objective " + esc(m.obj) + "</span><b>" + esc(fmt(startF)) + " → " + esc(fmt(endF)) + "</b><small>" + secs + " s · " + b.evals() + " tries</small></div>" +
                "<div class='wb-svgoal'><label><input type='radio' name='svKeep' value='keep' checked/> Keep Solver's values</label><label><input type='radio' name='svKeep' value='undo'/> Put the original values back</label></div>" +
                "<label class='wb-svchk'><input type='checkbox' id='svReport'/> Add an answer report on a new sheet</label>" : ""),
            "OK", function () {
                if (!x) return;
                var keep = (document.querySelector("input[name=svKeep]:checked") || {}).value !== "undo", rep = !!WB.fval("svReport");
                if (rep) answerSheet(lastRun);
                if (!keep) { if (!WB.mark()) return; restore(b); WB.commit(true); VK.toast("Original values put back.", "info"); }
                else if (rep) WB.commit(true);
            }, "560px");
    }
    function fmt(v) { return typeof v === "number" ? String(Math.round(v * 1e6) / 1e6) : String(v); }
    function answerSheet(run) {
        var m = run.m, b = run.b, ns = WB.norm({ name: WB.uniqueName("Answer Report") }), r = 1, cur = WB.si;
        function put(c, v, st) { var a = E.addr(c, r), cell = { input: v === "" || v == null ? "" : (typeof v === "number" ? String(v) : (/^[=+\-@]/.test(String(v)) ? "'" + v : String(v))) }; if (st) for (var k in st) cell[k] = st[k]; ns.cells[a] = cell; }
        var H = { bold: true, fill: "#1F6E43", color: "#FFFFFF" }, T = { bold: true, size: 14 };
        put(0, "Solver answer report", T); r++;
        put(0, "Sheet: " + WB.book.sheets[cur].name + " · Method: " + ({ lp: "Simplex LP", nlp: "GRG Nonlinear", evo: "Evolutionary" })[m.method] + " · " + run.secs + " s", { italic: true, color: "#6B6F8A" }); r++;
        put(0, run.msg, { italic: true }); r += 2;
        put(0, "Objective", H); put(1, "Goal", H); put(2, "Original value", H); put(3, "Final value", H); r++;
        put(0, m.obj); put(1, m.goal === "max" ? "Largest" : m.goal === "min" ? "Smallest" : "Equal to " + m.target); put(2, run.startF); put(3, num(m.obj)); r += 2;
        put(0, "Changing cell", H); put(1, "Label", H); put(2, "Original value", H); put(3, "Final value", H); put(4, "Whole number", H); r++;
        b.vs.forEach(function (a, i) { put(0, a); put(1, label(a)); put(2, b.orig[i] === "" ? 0 : (isNaN(+b.orig[i]) ? b.orig[i] : +b.orig[i])); put(3, run.x[i]); put(4, b.ints[i] ? "Yes" : ""); r++; });
        r++;
        put(0, "Rule", H); put(1, "Cell value", H); put(2, "Limit", H); put(3, "Status", H); put(4, "Slack", H); r++;
        b.scal.forEach(function (s) {
            var lv = num(s.l), rv = typeof s.r === "number" ? s.r : num(s.r), slack = Math.abs(lv - rv), bind = slack <= 1e-6 * Math.max(1, Math.abs(rv));
            put(0, s.text); put(1, Math.round(lv * 1e9) / 1e9); put(2, rv); put(3, bind ? "Binding" : "Not binding", bind ? { color: "#1F6E43", bold: true } : null); put(4, Math.round(slack * 1e9) / 1e9); r++;
        });
        ns.colW = { 0: 170, 1: 140, 2: 120, 3: 120, 4: 110 };
        WB.book.sheets.push(ns); WB.goSheet(WB.book.sheets.length - 1);
    }
    function label(a) {   // the nearest text to the left, then above, like a row or column heading
        var p = E.parseAddr(a); if (!p) return "";
        for (var c = p.c - 1; c >= 0 && c >= p.c - 6; c--) { var v = WB.val(E.addr(c, p.r)); if (typeof v === "string" && v) return v; }
        for (var r = p.r - 1; r >= 0 && r >= p.r - 20; r--) { var w = WB.val(E.addr(p.c, r)); if (typeof w === "string" && w) return w; }
        return "";
    }
})();
