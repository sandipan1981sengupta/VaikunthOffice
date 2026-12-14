/* Hrishikesha Workbook · the formula engine (no eval).
   Values are numbers, strings, booleans, WBE.Err errors, or ranges ({ rows: [[…]] }) while a formula runs.
   Operators: + - * / ^ & % = <> < > <= >=, cross-sheet refs (Sheet2!A1, 'My sheet'!A1:B4), $absolute refs and defined names.
   Dates are day numbers counted from 30 Dec 1899, the same as Excel, so files go back and forth. */
(function () {
    "use strict";
    var E = {};

    // ------------------------------------------------------------ addresses
    E.colName = function (i) { var n = i + 1, s = ""; while (n > 0) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; };
    E.colIndex = function (s) { var n = 0; s = s.toUpperCase(); for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64); return n - 1; };
    E.addr = function (c, r) { return E.colName(c) + r; };
    E.parseAddr = function (a) { var m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(String(a).trim()); return m ? { c: E.colIndex(m[1]), r: +m[2] } : null; };
    E.parseRange = function (s) {
        s = String(s || "").trim().replace(/^.*!/, "");
        var p = s.split(":"), a = E.parseAddr(p[0]), b = E.parseAddr(p[1] || p[0]);
        if (!a || !b) return null;
        return { c1: Math.min(a.c, b.c), r1: Math.min(a.r, b.r), c2: Math.max(a.c, b.c), r2: Math.max(a.r, b.r) };
    };
    E.rangeStr = function (g) { var a = E.addr(g.c1, g.r1), b = E.addr(g.c2, g.r2); return a === b ? a : a + ":" + b; };
    E.inRange = function (g, c, r) { return c >= g.c1 && c <= g.c2 && r >= g.r1 && r <= g.r2; };

    // ------------------------------------------------------------ values
    function Err(code) { this.e = code; }
    Err.prototype.toString = function () { return this.e; };
    E.Err = Err;
    E.isErr = function (v) { return v instanceof Err; };
    var DIV0 = new Err("#DIV/0!"), VALUE = new Err("#VALUE!"), REF = new Err("#REF!"), NAME = new Err("#NAME?"), NA = new Err("#N/A"), NUM = new Err("#NUM!"), CYCLE = new Err("#CYCLE!");
    E.errors = { DIV0: DIV0, VALUE: VALUE, REF: REF, NAME: NAME, NA: NA, NUM: NUM };

    // day numbers
    var DAY = 86400000, EPOCH = Date.UTC(1899, 11, 30);
    E.toSerial = function (y, m, d) { return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / DAY); };
    E.fromSerial = function (n) { var d = new Date(EPOCH + Math.floor(n) * DAY); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), wd: d.getUTCDay() }; };
    E.today = function () { var t = new Date(); return E.toSerial(t.getFullYear(), t.getMonth() + 1, t.getDate()); };
    E.now = function () { var t = new Date(); return E.today() + (t.getHours() * 3600 + t.getMinutes() * 60 + t.getSeconds()) / 86400; };
    var MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

    /** What a typed value means: a number, a date (day number), a percent, TRUE/FALSE, or text. kind tells the display. */
    E.literal = function (s) {
        s = String(s);
        var t = s.trim();
        if (t === "") return { v: "" };
        if (/^(true|false)$/i.test(t)) return { v: t.toUpperCase() === "TRUE" };
        var n = t.replace(/^₹\s?|^\$|,/g, "");
        if (/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(n)) return { v: Number(n), kind: /^₹/.test(t) ? "currency" : /,/.test(t) ? "comma" : null };
        if (/^[-+]?(\d+\.?\d*|\.\d+)%$/.test(n)) return { v: Number(n.slice(0, -1)) / 100, kind: "percent" };
        var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
        if (m) return { v: E.toSerial(+m[1], +m[2], +m[3]), kind: "date" };
        m = /^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})$/.exec(t);      // day/month/year
        if (m && +m[2] <= 12) return { v: E.toSerial(+m[3], +m[2], +m[1]), kind: "date" };
        m = /^(\d{1,2})[ -]([A-Za-z]{3})[a-z]*[ -,]*(\d{4})$/.exec(t);
        if (m && MONTHS.indexOf(m[2].toLowerCase()) >= 0) return { v: E.toSerial(+m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]), kind: "date" };
        m = /^(\d{1,2}):(\d{2})(:(\d{2}))?\s*(am|pm)?$/i.exec(t);
        if (m) { var h = +m[1] % (m[5] ? 12 : 24) + (m[5] && /pm/i.test(m[5]) ? 12 : 0); return { v: (h * 3600 + +m[2] * 60 + +(m[4] || 0)) / 86400, kind: "time" }; }
        return { v: s };
    };

    // ------------------------------------------------------------ tokens
    var OPS = ["<=", ">=", "<>", "+", "-", "*", "/", "^", "&", "=", "<", ">", "%", "(", ")", ",", ":", ";"];
    function tokenize(src) {
        var out = [], i = 0, m;
        while (i < src.length) {
            var ch = src[i], rest = src.slice(i);
            if (/\s/.test(ch)) { i++; continue; }
            if (ch === '"') {
                var j = i + 1, s = "";
                while (j < src.length) { if (src[j] === '"') { if (src[j + 1] === '"') { s += '"'; j += 2; continue; } break; } s += src[j++]; }
                if (j >= src.length) throw NAME;
                out.push({ t: "str", v: s }); i = j + 1; continue;
            }
            if ((m = /^(('([^']|'')+')|([A-Za-z_][A-Za-z0-9_.]*))!/.exec(rest))) {
                var sheet = m[3] ? m[2].slice(1, -1).replace(/''/g, "'") : m[4];
                out.push({ t: "sheet", v: sheet }); i += m[0].length; continue;
            }
            if ((m = /^\$?[A-Za-z]{1,3}\$?\d+(?![A-Za-z0-9_(])/.exec(rest))) { out.push({ t: "ref", v: m[0].replace(/\$/g, "").toUpperCase() }); i += m[0].length; continue; }
            if ((m = /^(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(rest))) { out.push({ t: "num", v: Number(m[0]) }); i += m[0].length; continue; }
            if ((m = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(rest))) {
                var w = m[0], after = src.slice(i + w.length).replace(/^\s+/, "");
                if (after[0] === "(") out.push({ t: "fn", v: w.toUpperCase() });
                else if (/^(TRUE|FALSE)$/i.test(w)) out.push({ t: "bool", v: w.toUpperCase() === "TRUE" });
                else out.push({ t: "name", v: w });
                i += w.length; continue;
            }
            if (ch === "{") {   // array constant: {1,2,3;4,5,6} — commas between columns, semicolons between rows
                var end = i + 1, inQ = false;
                for (; end < src.length; end++) { if (src[end] === '"') inQ = !inQ; else if (!inQ && src[end] === "}") break; }
                if (end >= src.length) throw NAME;
                var body = src.slice(i + 1, end), rowsA = [], rowA = [], cur = "", q = false;
                function cellA(t) {
                    t = t.trim(); if (/^".*"$/.test(t)) return t.slice(1, -1).replace(/""/g, '"');
                    if (/^(true|false)$/i.test(t)) return t.toUpperCase() === "TRUE";
                    if (/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?%?$/.test(t)) return /%$/.test(t) ? Number(t.slice(0, -1)) / 100 : Number(t);
                    if (/^#/.test(t)) return new Err(t);
                    throw VALUE;
                }
                for (var bi = 0; bi <= body.length; bi++) {
                    var bc = body[bi];
                    if (bi < body.length && bc === '"') { q = !q; cur += bc; continue; }
                    if (bi === body.length || (!q && (bc === "," || bc === ";"))) { rowA.push(cellA(cur)); cur = ""; if (bi === body.length || bc === ";") { rowsA.push(rowA); rowA = []; } continue; }
                    cur += bc;
                }
                if (rowsA.some(function (r) { return r.length !== rowsA[0].length; })) throw VALUE;
                out.push({ t: "arr", v: { rows: rowsA, arr: true } }); i = end + 1; continue;
            }
            if (ch === "#") { m = /^#(REF!|N\/A|DIV\/0!|VALUE!|NAME\?|NUM!)/.exec(rest); if (m) { out.push({ t: "err", v: new Err(m[0]) }); i += m[0].length; continue; } }
            var op = null;
            for (var k = 0; k < OPS.length; k++) if (rest.indexOf(OPS[k]) === 0) { op = OPS[k]; break; }
            if (!op) throw NAME;
            out.push({ t: "op", v: op === ";" ? "," : op }); i += op.length;
        }
        return out;
    }

    // ------------------------------------------------------------ the workbook the engine reads (set by workbook.js)
    // E.host = { cell(si, addr) → cell object or undefined, sheetIndex(name) → index or -1, name(n) → "Sheet1!$A$1" text or null, sheetCount() }
    E.host = null;
    var cache = {}, busy = {};
    // What each formula read the last time it was worked out, so a change only throws away the answers that used it.
    // reads[key] = { cell key: 1 } (cells it read one by one), spans[key] = [{ si, c1, r1, c2, r2 }] (ranges it read),
    // users[cell key] = { formula key: 1 }, vol = formulas that use RAND, NOW or TODAY (worked out again after any change).
    var reads = {}, spans = {}, users = {}, vol = {}, frames = [];
    E.clear = function () { cache = {}; busy = {}; reads = {}; spans = {}; users = {}; vol = {}; arrays = {}; };
    // dynamic arrays: a formula whose answer is several cells "spills" into the empty cells below and to its right.
    // arrays[key] = { rows, r, c, blocked }, anchors[key] = 1 for every formula that has spilled (so it is worked out before its spill is read)
    var arrays = {}, anchors = {}, SPILL = new Err("#SPILL!"), SPILL_MAX = 200000;
    E.spills = function () { return arrays; };
    E.forget = function (list) { (list || []).forEach(function (x) { delete cache[x.si + "!" + x.a]; }); };
    function spillValue(si, a) {
        var p = null;
        for (var k in anchors) {
            var bang = k.indexOf("!"); if (+k.slice(0, bang) !== si) continue;
            if (!(k in cache)) get(si, k.slice(bang + 1), k);
            var ar = arrays[k]; if (!ar || ar.blocked) continue;
            if (!p) p = E.parseAddr(a);
            var dr = p.r - ar.r, dc = p.c - ar.c;
            if (dr >= 0 && dc >= 0 && dr < ar.rows.length && dc < ar.rows[0].length && (dr || dc)) { note(k); var x = ar.rows[dr][dc]; return x == null ? "" : x; }
        }
        return "";
    }
    E.spillAnchor = function (si, a) {
        var p = E.parseAddr(a);
        for (var k in arrays) { var bang = k.indexOf("!"); if (+k.slice(0, bang) !== si) continue; var ar = arrays[k]; if (ar.blocked) continue; var dr = p.r - ar.r, dc = p.c - ar.c; if (dr >= 0 && dc >= 0 && dr < ar.rows.length && dc < ar.rows[0].length) return { key: k, a: k.slice(bang + 1), rows: ar.rows.length, cols: ar.rows[0].length, r: ar.r, c: ar.c }; }
        return null;
    };
    function note(key) {
        var f = frames[frames.length - 1]; if (!f || f.cells[key]) return;
        f.cells[key] = 1; (users[key] || (users[key] = {}))[f.key] = 1;
    }
    E.volatile = function () { var f = frames[frames.length - 1]; if (f) vol[f.key] = 1; };
    /** Forgets the answers that depend on these cells ([{ si, a }]). Many cells at once: forgets everything (faster than tracing). */
    E.dirty = function (list) {
        if (!list || list.length > 4000) { E.clear(); return; }
        var todo = [], seen = {};
        list.forEach(function (x) {
            todo.push(x.si + "!" + x.a);
            // typing into (or clearing) a spill area changes the formula that spills there
            var at0 = E.parseAddr(x.a);
            if (at0) for (var ak in arrays) { var ar = arrays[ak], b0 = ak.indexOf("!"); if (+ak.slice(0, b0) === x.si && at0.r >= ar.r && at0.c >= ar.c && at0.r < ar.r + ar.rows.length && at0.c < ar.c + (ar.rows[0] || []).length) todo.push(ak); }
        });
        Object.keys(vol).forEach(function (k) { todo.push(k); });
        var spanKeys = Object.keys(spans);
        while (todo.length) {
            var key = todo.pop(); if (seen[key]) continue; seen[key] = 1;
            delete cache[key]; delete arrays[key];
            if (reads[key]) { delete reads[key]; delete spans[key]; delete vol[key]; }
            var u = users[key]; if (u) { delete users[key]; for (var k in u) if (!seen[k]) todo.push(k); }
            var bang = key.indexOf("!"), si = +key.slice(0, bang), at = E.parseAddr(key.slice(bang + 1));
            if (!at) continue;
            for (var i = 0; i < spanKeys.length; i++) {
                var fk = spanKeys[i], list2 = spans[fk]; if (!list2 || seen[fk]) continue;
                for (var j = 0; j < list2.length; j++) { var g = list2[j]; if (g.si === si && at.c >= g.c1 && at.c <= g.c2 && at.r >= g.r1 && at.r <= g.r2) { todo.push(fk); break; } }
            }
        }
    };
    E.stats = function () { return { cached: Object.keys(cache).length, formulas: Object.keys(reads).length, ranges: Object.keys(spans).length, volatile: Object.keys(vol).length }; };

    E.bigMiss = 0; E.bigTooBig = 0;
    function cvValue(x) { if (typeof x === "string" && /^#(N\/A|DIV\/0!|VALUE!|REF!|NAME\?|NUM!|NULL!|SPILL!|CALC!)$/.test(x)) return new Err(x); return x; }
    /** The value of one cell (si = sheet index). Formulas are worked out once and remembered until a cell they use changes. */
    E.value = function (si, a) { var key = si + "!" + a; note(key); return get(si, a, key); };
    function get(si, a, key) {
        if (key in cache) return cache[key];
        var cell = E.host.cell(si, a);
        if (!cell || cell.input == null || cell.input === "") return spillValue(si, a);
        var input = String(cell.input), v;
        if (input[0] === "=" && input.length > 1 && cell.format !== "text") {
            if (busy[key]) return CYCLE;
            busy[key] = true;
            var f = { key: key, cells: {}, spans: [] }, miss0 = E.bigMiss, big0 = E.bigTooBig;
            frames.push(f);
            try { v = E.run(input.slice(1), si); }
            catch (x) { v = x instanceof Err ? x : new Err("#ERROR!"); }
            finally { frames.pop(); }
            delete busy[key];
            // large-file mode: a cell it reads is still on its way from the server. Show the file's last answer (or …) and work it out again when it arrives.
            if (E.bigMiss !== miss0) return cell.cv !== undefined ? cvValue(cell.cv) : "…";
            // the range was too big to bring into the browser: keep the file's last answer
            if (E.bigTooBig !== big0 && cell.cv !== undefined) v = cvValue(cell.cv);
            // a function this sheet doesn't know yet: show the answer Excel saved in the file
            if (v instanceof Err && v.e === "#NAME?" && cell.cv !== undefined) v = cvValue(cell.cv);
            reads[key] = f.cells; if (f.spans.length) spans[key] = f.spans; else delete spans[key];
            if (v && v.rows) {
                var rr = v.rows, nR = rr.length, nC = nR ? rr[0].length : 0;
                if (nR * nC > 1 && nR * nC <= SPILL_MAX) {
                    var pa = E.parseAddr(a), blocked = false;
                    for (var r0 = 0; r0 < nR && !blocked; r0++) for (var c0 = 0; c0 < nC; c0++) { if (!r0 && !c0) continue; var oc = E.host.cell(si, E.addr(pa.c + c0, pa.r + r0)); if (oc && oc.input != null && oc.input !== "") { blocked = true; break; } }
                    anchors[key] = 1;
                    arrays[key] = { rows: rr.map(function (row) { return row.map(function (x) { return x && x.rows ? scalar(x) : x; }); }), r: pa.r, c: pa.c, blocked: blocked };
                    v = blocked ? SPILL : rr[0][0];
                } else v = nC ? rr[0][0] : "";   // one cell (or too big to spill): its first cell
            } else if (anchors[key]) { delete anchors[key]; delete arrays[key]; }
            if (typeof v === "number" && !isFinite(v)) v = DIV0;
            if (v && (v.lambda || v === OMIT)) v = CALC;
        } else if (cell.format === "text" || input[0] === "'") v = input[0] === "'" ? input.slice(1) : input;
        else v = E.literal(input).v;
        cache[key] = v;
        return v;
    }

    /** Works out a formula's text (without the "=") on sheet si. */
    E.run = function (src, si, env) { return parse(tokenize(String(src).replace(/^\s*=/, "")), si, env || null); };

    // ------------------------------------------------------------ LAMBDA and LET
    // A lambda is a value { lambda: true, params: [NAMES], toks, si, env }. env is a chain of { vars: {NAME: value}, up: env }.
    var lambdaDepth = 0, CALC = new Err("#CALC!");
    function lookupVar(env, n) { n = String(n).toUpperCase(); for (var e = env; e; e = e.up) if (Object.prototype.hasOwnProperty.call(e.vars, n)) return { v: e.vars[n] }; return null; }
    E.isLambda = function (v) { return !!(v && v.lambda); };
    /** Calls a lambda with already worked-out argument values. */
    E.callLambda = function (lam, args) {
        if (!lam || !lam.lambda) return VALUE;
        if (args.length > lam.params.length) return VALUE;
        if (lambdaDepth > 1000) return NUM;
        var vars = {};
        lam.params.forEach(function (n, i) { vars[n] = i < args.length ? args[i] : OMIT; });
        lambdaDepth++;
        try { return parse(lam.toks, lam.si, { vars: vars, up: lam.env }); }
        catch (x) { if (x instanceof Err) return x; throw x; }
        finally { lambdaDepth--; }
    };
    var OMIT = { omitted: true };
    E.OMIT = OMIT;
    // functions that get their arguments unworked: each is { toks, run(env) }
    var LAZY = {
        LAMBDA: function (a, si, env) {
            if (!a.length) return VALUE;
            var params = [];
            for (var i = 0; i < a.length - 1; i++) {
                var t = a[i].toks; if (t.length !== 1 || t[0].t !== "name") return VALUE;
                var n = t[0].v.toUpperCase(); if (params.indexOf(n) >= 0) return VALUE; params.push(n);
            }
            return { lambda: true, params: params, toks: a[a.length - 1].toks, si: si, env: env };
        },
        LET: function (a, si, env) {
            if (a.length < 3 || a.length % 2 === 0) return VALUE;
            var scope = { vars: {}, up: env };
            for (var i = 0; i + 1 < a.length; i += 2) {
                var t = a[i].toks; if (t.length !== 1 || t[0].t !== "name") return VALUE;
                scope.vars[t[0].v.toUpperCase()] = a[i + 1].run(scope);
            }
            return a[a.length - 1].run(scope);
        },
        ISOMITTED: function (a, si, env) {
            var t = a[0] && a[0].toks; if (!t || t.length !== 1 || t[0].t !== "name") return false;
            var hit = lookupVar(env, t[0].v); return !!(hit && hit.v === OMIT);
        }
    };
    E.lazy = LAZY;

    function parse(toks, si, env) {
        var p = 0;
        function peek() { return toks[p]; }
        function isOp(v) { var t = toks[p]; return t && t.t === "op" && t.v === v; }
        function take(v) { if (!isOp(v)) throw new Err("#ERROR!"); p++; }

        function compare() {
            var a = concat();
            while (peek() && peek().t === "op" && /^(=|<>|<|>|<=|>=)$/.test(peek().v)) {
                var op = toks[p++].v, b = concat();
                a = cmp(op, scalar(a), scalar(b));
            }
            return a;
        }
        function concat() { var a = add(); while (isOp("&")) { p++; var b = add(); a = errOf(a, b) || (str(scalar(a)) + str(scalar(b))); } return a; }
        function add() { var a = mul(); while (isOp("+") || isOp("-")) { var op = toks[p++].v, b = mul(); a = arith(op, a, b); } return a; }
        function mul() { var a = pow(); while (isOp("*") || isOp("/")) { var op = toks[p++].v, b = pow(); a = arith(op, a, b); } return a; }
        function pow() { var a = unary(); while (isOp("^")) { p++; var b = unary(); a = arith("^", a, b); } return a; }
        function unary() {
            if (isOp("-")) { p++; var v = unary(); return arith("-", 0, v); }
            if (isOp("+")) { p++; return unary(); }
            return percent();
        }
        function percent() { var v = postfix(); while (isOp("%")) { p++; v = arith("/", v, 100); } return v; }
        function primary() {
            var t = toks[p++];
            if (!t) throw new Err("#ERROR!");
            if (t.t === "num" || t.t === "str" || t.t === "bool") return t.v;
            if (t.t === "err") return t.v;
            if (t.t === "arr") return t.v;
            if (t.t === "op" && t.v === "(") { var v = compare(); take(")"); return v; }
            var target = si;
            if (t.t === "sheet") { target = E.host.sheetIndex(t.v); t = toks[p++]; if (!t || t.t !== "ref") throw REF; if (target < 0) return REF; }
            if (t.t === "ref") {
                if (isOp(":") && toks[p + 1] && toks[p + 1].t === "ref") { p++; var b = toks[p++].v; return range(target, t.v, b); }
                return E.value(target, t.v);
            }
            if (t.t === "fn") {
                if (LAZY[t.v] && !lookupVar(env, t.v)) return LAZY[t.v](lazyArgs(), si, env);
                var args = callArgs();
                var own = lookupVar(env, t.v);
                if (own) return own.v && own.v.lambda ? E.callLambda(own.v, args) : VALUE;
                var f = E.fns[t.v];
                if (f) return f.fn(args, si);
                // a defined name that holds a LAMBDA, used like a function: =GST(B2)
                var nd = E.host.name(t.v);
                if (nd == null) return NAME;
                var lam = E.run(nd, si);
                return lam && lam.lambda ? E.callLambda(lam, args) : VALUE;
            }
            if (t.t === "name") {
                var mine = lookupVar(env, t.v);
                if (mine) return mine.v === OMIT ? "" : mine.v;
                var def = E.host.name(t.v);
                if (def == null) return NAME;
                return E.run(def, si);
            }
            throw new Err("#ERROR!");
        }
        function callArgs() {
            take("(");
            var args = [];
            if (!isOp(")")) { do { args.push(isOp(",") || isOp(")") ? "" : compare()); } while (isOp(",") && ++p); }
            take(")");
            return args;
        }
        // the argument token lists of a lazy function, without working them out
        function lazyArgs() {
            take("(");
            var out = [], depth = 0, start = p;
            function push(end) { var sl = toks.slice(start, end); out.push({ toks: sl, run: function (e2) { return sl.length ? parse(sl, si, e2) : ""; } }); }
            if (isOp(")")) { p++; return out; }
            for (; p < toks.length; p++) {
                var x = toks[p];
                if (x.t !== "op") continue;
                if (x.v === "(") depth++;
                else if (x.v === ")") { if (!depth) { push(p); p++; return out; } depth--; }
                else if (x.v === "," && !depth) { push(p); start = p + 1; }
            }
            throw new Err("#ERROR!");
        }
        // =LAMBDA(x, x+1)(5) and =LET(f, LAMBDA(…), f)(2): a lambda followed by ( … ) is called
        function postfix() {
            var v = primary();
            while (v && v.lambda && isOp("(")) v = E.callLambda(v, callArgs());
            return v;
        }
        var v = compare();
        if (p < toks.length) throw new Err("#ERROR!");
        return v;
    }
    function range(si, a, b) {
        var g = E.parseRange(a + ":" + b), rows = [];
        if (!g) return REF;
        // whole-sheet-sized ranges stay within what has data
        var f = frames[frames.length - 1];
        if (f) f.spans.push({ si: si, c1: g.c1, r1: g.r1, c2: g.c2, r2: g.r2 });
        for (var r = g.r1; r <= g.r2; r++) { var row = []; for (var c = g.c1; c <= g.c2; c++) { var a2 = E.addr(c, r); row.push(get(si, a2, si + "!" + a2)); } rows.push(row); }
        return { rows: rows, si: si, g: g };
    }
    E.range = range;

    // ------------------------------------------------------------ helpers
    function scalar(v) { return v && v.rows ? (v.rows[0] && v.rows[0].length ? v.rows[0][0] : "") : v; }
    function errOf() { for (var i = 0; i < arguments.length; i++) { var v = scalar(arguments[i]); if (v instanceof Err) return v; } return null; }
    function num(v) {
        v = scalar(v);
        if (v instanceof Err) return v;
        if (typeof v === "number") return v;
        if (typeof v === "boolean") return v ? 1 : 0;
        if (v === "" || v == null) return 0;
        var l = E.literal(v);
        return typeof l.v === "number" ? l.v : VALUE;
    }
    function str(v) {
        v = scalar(v);
        if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
        if (typeof v === "number") return String(Math.round(v * 1e10) / 1e10);
        return v == null ? "" : String(v);
    }
    function arith(op, a, b) {
        var x = num(a), y = num(b);
        if (x instanceof Err) return x;
        if (y instanceof Err) return y;
        switch (op) {
            case "+": return x + y;
            case "-": return x - y;
            case "*": return x * y;
            case "/": return y === 0 ? DIV0 : x / y;
            case "^": return Math.pow(x, y);
        }
    }
    function cmp(op, a, b) {
        var e = errOf(a, b); if (e) return e;
        if (a === "" && typeof b === "number") a = 0;
        if (b === "" && typeof a === "number") b = 0;
        var x = a, y = b;
        if (typeof x === "string" && typeof y === "string") { x = x.toLowerCase(); y = y.toLowerCase(); }
        else if (typeof x !== typeof y) { var rank = function (v) { return typeof v === "number" ? 0 : typeof v === "string" ? 1 : 2; }; x = rank(a); y = rank(b); }
        switch (op) {
            case "=": return x === y;
            case "<>": return x !== y;
            case "<": return x < y;
            case ">": return x > y;
            case "<=": return x <= y;
            case ">=": return x >= y;
        }
    }
    E.cmp = cmp;
    function flat(args) {
        var out = [];
        args.forEach(function (a) { if (a && a.rows) a.rows.forEach(function (r) { r.forEach(function (v) { out.push(v); }); }); else out.push(a); });
        return out;
    }
    /** The numbers among the arguments: numbers inside ranges, and typed values that read as numbers. */
    function nums(args) {
        var out = [];
        for (var i = 0; i < args.length; i++) {
            var a = args[i];
            if (a && a.rows) a.rows.forEach(function (r) { r.forEach(function (v) { if (v instanceof Err) throw v; if (typeof v === "number") out.push(v); }); });
            else if (a instanceof Err) throw a;
            else if (a !== "") { var n = num(a); if (n instanceof Err) throw n; out.push(n); }
        }
        return out;
    }
    function sum(list) { var s = 0; for (var i = 0; i < list.length; i++) s += list[i]; return s; }
    function grid(v) { return v && v.rows ? v.rows : [[scalar(v)]]; }
    /** COUNTIF-style tests: ">=10", "<>done", "a*", 5. */
    function crit(c) {
        c = scalar(c);
        if (typeof c === "number" || typeof c === "boolean") return function (v) { return v === c || (typeof v === "string" && E.literal(v).v === c); };
        var m = /^(<=|>=|<>|<|>|=)?(.*)$/.exec(String(c)), op = m[1] || "=", rhs = m[2], lit = E.literal(rhs).v;
        if (typeof lit === "number" && rhs !== "") return function (v) { return typeof v === "number" && cmp(op, v, lit) === true; };
        if (op === "=" || op === "<>") {
            var re = new RegExp("^" + rhs.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".").replace(/~\.\*/g, "\\*") + "$", "i");
            return function (v) { var hit = rhs === "" ? v === "" : re.test(str(v)); return op === "=" ? hit : !hit; };
        }
        return function (v) { return typeof v === "string" && cmp(op, v, rhs) === true; };
    }
    function pairs(args, from) {
        // (range1, crit1, range2, crit2, …) → list of [rows, test]
        var out = [];
        for (var i = from; i + 1 < args.length; i += 2) out.push([grid(args[i]), crit(args[i + 1])]);
        return out;
    }
    function matchAll(list, r, c) { for (var k = 0; k < list.length; k++) { var row = list[k][0][r]; if (!row || !list[k][1](row[c])) return false; } return true; }
    function int(v) { var n = num(v); if (n instanceof Err) throw n; return Math.trunc(n); }
    function n1(v) { var n = num(v); if (n instanceof Err) throw n; return n; }
    function s1(v) { var e = errOf(v); if (e) throw e; return str(v); }
    function lookupIn(list, key, exact) {
        // exact: first equal (wildcards allowed for text); else last value ≤ key in a sorted list
        if (exact) { var t = typeof key === "string" ? crit(key) : null; for (var i = 0; i < list.length; i++) if (t ? t(list[i]) : cmp("=", list[i], key) === true) return i; return -1; }
        var best = -1; for (var j = 0; j < list.length; j++) { if (list[j] === "") continue; if (cmp("<=", list[j], key) === true) best = j; else break; } return best;
    }
    function fmtText(v, f) {
        if (typeof v !== "number") return str(v);
        f = String(f);
        if (/[dmy]/i.test(f) && !/0/.test(f)) {
            var d = E.fromSerial(v), mn = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], dn = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
            return f.replace(/yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d/gi, function (t) {
                switch (t.toLowerCase()) {
                    case "yyyy": return d.y; case "yy": return String(d.y).slice(2);
                    case "mmmm": return mn[d.m - 1]; case "mmm": return mn[d.m - 1].slice(0, 3); case "mm": return ("0" + d.m).slice(-2); case "m": return d.m;
                    case "dddd": return dn[d.wd]; case "ddd": return dn[d.wd].slice(0, 3); case "dd": return ("0" + d.d).slice(-2); case "d": return d.d;
                }
            });
        }
        var pct = /%$/.test(f), dec = (/\.(0+)/.exec(f) || [, ""])[1].length, comma = /,/.test(f);
        var x = pct ? v * 100 : v, s = comma ? x.toLocaleString("en-IN", { minimumFractionDigits: dec, maximumFractionDigits: dec }) : x.toFixed(dec);
        return (/^₹/.test(f) ? "₹" : "") + s + (pct ? "%" : "");
    }

    // ------------------------------------------------------------ functions: name → { cat, sig, desc, fn(args, si) }
    var F = E.fns = {};
    function def(cat, name, sig, desc, fn) { F[name] = { cat: cat, sig: sig, desc: desc, fn: function (a, si) { try { return fn(a, si); } catch (x) { if (x instanceof Err) return x; throw x; } } }; }

    // maths
    def("math", "SUM", "SUM(number1, [number2], …)", "Adds up numbers and ranges.", function (a) { return sum(nums(a)); });
    def("math", "SUMIF", "SUMIF(range, criteria, [sum_range])", "Adds the cells that match a test, like \">100\" or \"Delhi\".", function (a) {
        var g = grid(a[0]), s = a[2] !== undefined && a[2] !== "" ? grid(a[2]) : g, t = crit(a[1]), tot = 0;
        g.forEach(function (row, r) { row.forEach(function (v, c) { if (t(v)) { var x = s[r] && s[r][c]; if (typeof x === "number") tot += x; } }); }); return tot;
    });
    def("math", "SUMIFS", "SUMIFS(sum_range, range1, criteria1, …)", "Adds the cells where every test matches.", function (a) {
        var s = grid(a[0]), list = pairs(a, 1), tot = 0;
        s.forEach(function (row, r) { row.forEach(function (v, c) { if (typeof v === "number" && matchAll(list, r, c)) tot += v; }); }); return tot;
    });
    def("math", "SUMPRODUCT", "SUMPRODUCT(range1, range2, …)", "Multiplies matching cells of the ranges and adds the results.", function (a) {
        var gs = a.map(grid), tot = 0;
        gs[0].forEach(function (row, r) { row.forEach(function (_, c) { var p = 1; gs.forEach(function (g) { var v = g[r] && g[r][c]; p *= typeof v === "number" ? v : 0; }); tot += p; }); }); return tot;
    });
    def("math", "PRODUCT", "PRODUCT(number1, …)", "Multiplies the numbers.", function (a) { return nums(a).reduce(function (p, v) { return p * v; }, 1); });
    def("math", "ROUND", "ROUND(number, digits)", "Rounds to a number of decimal places.", function (a) { var f = Math.pow(10, int(a[1] || 0)); return Math.round(n1(a[0]) * f) / f; });
    def("math", "ROUNDUP", "ROUNDUP(number, digits)", "Rounds away from zero.", function (a) { var f = Math.pow(10, int(a[1] || 0)), x = n1(a[0]); return (x < 0 ? -Math.ceil(-x * f) : Math.ceil(x * f)) / f; });
    def("math", "ROUNDDOWN", "ROUNDDOWN(number, digits)", "Rounds towards zero.", function (a) { var f = Math.pow(10, int(a[1] || 0)); return Math.trunc(n1(a[0]) * f) / f; });
    def("math", "INT", "INT(number)", "Rounds down to a whole number.", function (a) { return Math.floor(n1(a[0])); });
    def("math", "ABS", "ABS(number)", "The number without its sign.", function (a) { return Math.abs(n1(a[0])); });
    def("math", "SQRT", "SQRT(number)", "Square root.", function (a) { var x = n1(a[0]); return x < 0 ? NUM : Math.sqrt(x); });
    def("math", "POWER", "POWER(number, power)", "A number raised to a power.", function (a) { return Math.pow(n1(a[0]), n1(a[1])); });
    def("math", "MOD", "MOD(number, divisor)", "The remainder after dividing.", function (a) { var d = n1(a[1]), x = n1(a[0]); return d === 0 ? DIV0 : x - d * Math.floor(x / d); });
    def("math", "CEILING", "CEILING(number, significance)", "Rounds up to the nearest multiple.", function (a) { var s = a[1] === undefined ? 1 : n1(a[1]); return s === 0 ? 0 : Math.ceil(n1(a[0]) / s) * s; });
    def("math", "FLOOR", "FLOOR(number, significance)", "Rounds down to the nearest multiple.", function (a) { var s = a[1] === undefined ? 1 : n1(a[1]); return s === 0 ? 0 : Math.floor(n1(a[0]) / s) * s; });
    def("math", "RAND", "RAND()", "A random number from 0 to 1.", function () { E.volatile(); return Math.random(); });
    def("math", "RANDBETWEEN", "RANDBETWEEN(bottom, top)", "A random whole number between two numbers.", function (a) { E.volatile(); var lo = Math.ceil(n1(a[0])), hi = Math.floor(n1(a[1])); return lo + Math.floor(Math.random() * (hi - lo + 1)); });
    def("math", "PI", "PI()", "The number π.", function () { return Math.PI; });

    // statistics
    def("stats", "AVERAGE", "AVERAGE(number1, …)", "The average of the numbers.", function (a) { var l = nums(a); return l.length ? sum(l) / l.length : DIV0; });
    def("stats", "AVERAGEIF", "AVERAGEIF(range, criteria, [average_range])", "The average of the cells that match a test.", function (a) {
        var g = grid(a[0]), s = a[2] !== undefined && a[2] !== "" ? grid(a[2]) : g, t = crit(a[1]), l = [];
        g.forEach(function (row, r) { row.forEach(function (v, c) { if (t(v)) { var x = s[r] && s[r][c]; if (typeof x === "number") l.push(x); } }); }); return l.length ? sum(l) / l.length : DIV0;
    });
    def("stats", "COUNT", "COUNT(value1, …)", "How many cells hold numbers.", function (a) { return flat(a).filter(function (v) { return typeof v === "number"; }).length; });
    def("stats", "COUNTA", "COUNTA(value1, …)", "How many cells are not empty.", function (a) { return flat(a).filter(function (v) { return v !== ""; }).length; });
    def("stats", "COUNTBLANK", "COUNTBLANK(range)", "How many cells are empty.", function (a) { return flat(a).filter(function (v) { return v === ""; }).length; });
    def("stats", "COUNTIF", "COUNTIF(range, criteria)", "How many cells match a test.", function (a) { var t = crit(a[1]); return flat([a[0]]).filter(t).length; });
    def("stats", "COUNTIFS", "COUNTIFS(range1, criteria1, …)", "How many rows match every test.", function (a) {
        var list = pairs(a, 0), n = 0; if (!list.length) return 0;
        list[0][0].forEach(function (row, r) { row.forEach(function (_, c) { if (matchAll(list, r, c)) n++; }); }); return n;
    });
    def("stats", "MAX", "MAX(number1, …)", "The largest number.", function (a) { var l = nums(a); return l.length ? Math.max.apply(null, l) : 0; });
    def("stats", "MIN", "MIN(number1, …)", "The smallest number.", function (a) { var l = nums(a); return l.length ? Math.min.apply(null, l) : 0; });
    def("stats", "MAXIFS", "MAXIFS(max_range, range1, criteria1, …)", "The largest number where every test matches.", function (a) {
        var s = grid(a[0]), list = pairs(a, 1), l = []; s.forEach(function (row, r) { row.forEach(function (v, c) { if (typeof v === "number" && matchAll(list, r, c)) l.push(v); }); }); return l.length ? Math.max.apply(null, l) : 0;
    });
    def("stats", "MINIFS", "MINIFS(min_range, range1, criteria1, …)", "The smallest number where every test matches.", function (a) {
        var s = grid(a[0]), list = pairs(a, 1), l = []; s.forEach(function (row, r) { row.forEach(function (v, c) { if (typeof v === "number" && matchAll(list, r, c)) l.push(v); }); }); return l.length ? Math.min.apply(null, l) : 0;
    });
    def("stats", "MEDIAN", "MEDIAN(number1, …)", "The middle number.", function (a) { var l = nums(a).sort(function (x, y) { return x - y; }); if (!l.length) return NUM; var m = l.length >> 1; return l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2; });
    def("stats", "MODE", "MODE(number1, …)", "The number that comes up most often.", function (a) { var l = nums(a), seen = {}, best = NA, n = 1; l.forEach(function (v) { seen[v] = (seen[v] || 0) + 1; if (seen[v] > n) { n = seen[v]; best = v; } }); return best; });
    def("stats", "STDEV", "STDEV(number1, …)", "Standard deviation of a sample.", function (a) { var l = nums(a); if (l.length < 2) return DIV0; var m = sum(l) / l.length; return Math.sqrt(sum(l.map(function (v) { return (v - m) * (v - m); })) / (l.length - 1)); });
    def("stats", "VAR", "VAR(number1, …)", "Variance of a sample.", function (a) { var l = nums(a); if (l.length < 2) return DIV0; var m = sum(l) / l.length; return sum(l.map(function (v) { return (v - m) * (v - m); })) / (l.length - 1); });
    def("stats", "LARGE", "LARGE(range, k)", "The k-th largest number.", function (a) { var l = nums([a[0]]).sort(function (x, y) { return y - x; }), k = int(a[1]); return k < 1 || k > l.length ? NUM : l[k - 1]; });
    def("stats", "SMALL", "SMALL(range, k)", "The k-th smallest number.", function (a) { var l = nums([a[0]]).sort(function (x, y) { return x - y; }), k = int(a[1]); return k < 1 || k > l.length ? NUM : l[k - 1]; });
    def("stats", "RANK", "RANK(number, range, [order])", "Where a number comes in a list (1 = largest, or smallest with order 1).", function (a) {
        var x = n1(a[0]), l = nums([a[1]]), asc = a[2] && n1(a[2]) !== 0; if (l.indexOf(x) < 0) return NA;
        return 1 + l.filter(function (v) { return asc ? v < x : v > x; }).length;
    });

    // logic
    def("logic", "IF", "IF(test, value_if_true, [value_if_false])", "One value when the test is true, another when it is false.", function (a) {
        var t = scalar(a[0]); if (t instanceof Err) return t; var yes = typeof t === "string" ? t !== "" && E.literal(t).v !== false : !!t;
        return yes ? (a[1] === undefined ? true : a[1]) : (a[2] === undefined ? false : a[2]);
    });
    def("logic", "IFS", "IFS(test1, value1, test2, value2, …)", "The value for the first test that is true.", function (a) { for (var i = 0; i + 1 < a.length; i += 2) { var t = scalar(a[i]); if (t instanceof Err) return t; if (t && t !== "") return a[i + 1]; } return NA; });
    def("logic", "AND", "AND(test1, …)", "TRUE when every test is true.", function (a) { var l = flat(a); for (var i = 0; i < l.length; i++) { if (l[i] instanceof Err) return l[i]; if (l[i] !== "" && !l[i]) return false; } return true; });
    def("logic", "OR", "OR(test1, …)", "TRUE when any test is true.", function (a) { var l = flat(a); for (var i = 0; i < l.length; i++) { if (l[i] instanceof Err) return l[i]; if (l[i] !== "" && l[i]) return true; } return false; });
    def("logic", "NOT", "NOT(test)", "Turns TRUE into FALSE and FALSE into TRUE.", function (a) { var t = scalar(a[0]); return t instanceof Err ? t : !t; });
    def("logic", "IFERROR", "IFERROR(value, value_if_error)", "The value, or another value when it is an error.", function (a) { return scalar(a[0]) instanceof Err ? (a[1] === undefined ? "" : a[1]) : a[0]; });
    def("logic", "IFNA", "IFNA(value, value_if_na)", "The value, or another value when it is #N/A.", function (a) { var v = scalar(a[0]); return v instanceof Err && v.e === "#N/A" ? a[1] : a[0]; });
    def("logic", "SWITCH", "SWITCH(value, match1, result1, …, [default])", "Compares a value with a list and gives the matching result.", function (a) {
        var v = scalar(a[0]); for (var i = 1; i + 1 < a.length; i += 2) if (cmp("=", v, scalar(a[i])) === true) return a[i + 1]; return a.length % 2 === 0 ? a[a.length - 1] : NA;
    });
    def("logic", "ISBLANK", "ISBLANK(value)", "TRUE when the cell is empty.", function (a) { return scalar(a[0]) === ""; });
    def("logic", "ISNUMBER", "ISNUMBER(value)", "TRUE when the value is a number.", function (a) { return typeof scalar(a[0]) === "number"; });
    def("logic", "ISTEXT", "ISTEXT(value)", "TRUE when the value is text.", function (a) { var v = scalar(a[0]); return typeof v === "string" && v !== ""; });
    def("logic", "ISERROR", "ISERROR(value)", "TRUE when the value is an error.", function (a) { return scalar(a[0]) instanceof Err; });

    // text
    def("text", "CONCAT", "CONCAT(text1, …)", "Joins text together.", function (a) { var l = flat(a), e = errOf.apply(null, l); return e || l.map(str).join(""); });
    F.CONCATENATE = F.CONCAT;
    def("text", "TEXTJOIN", "TEXTJOIN(between, skip_empty, text1, …)", "Joins text with a mark between each piece.", function (a) {
        var sep = s1(a[0]), skip = !!scalar(a[1]), l = flat(a.slice(2)), e = errOf.apply(null, l); if (e) return e;
        return l.filter(function (v) { return !skip || v !== ""; }).map(str).join(sep);
    });
    def("text", "LEFT", "LEFT(text, [count])", "The first characters.", function (a) { return s1(a[0]).slice(0, a[1] === undefined ? 1 : int(a[1])); });
    def("text", "RIGHT", "RIGHT(text, [count])", "The last characters.", function (a) { var s = s1(a[0]), n = a[1] === undefined ? 1 : int(a[1]); return n <= 0 ? "" : s.slice(-n); });
    def("text", "MID", "MID(text, start, count)", "Characters from the middle.", function (a) { return s1(a[0]).substr(int(a[1]) - 1, int(a[2])); });
    def("text", "LEN", "LEN(text)", "How many characters.", function (a) { return s1(a[0]).length; });
    def("text", "UPPER", "UPPER(text)", "CAPITAL LETTERS.", function (a) { return s1(a[0]).toUpperCase(); });
    def("text", "LOWER", "LOWER(text)", "small letters.", function (a) { return s1(a[0]).toLowerCase(); });
    def("text", "PROPER", "PROPER(text)", "Capitalises Each Word.", function (a) { return s1(a[0]).toLowerCase().replace(/(^|[^a-z'])([a-z])/g, function (m, p, c) { return p + c.toUpperCase(); }); });
    def("text", "TRIM", "TRIM(text)", "Removes extra spaces.", function (a) { return s1(a[0]).replace(/\s+/g, " ").trim(); });
    def("text", "SUBSTITUTE", "SUBSTITUTE(text, old, new)", "Swaps one piece of text for another.", function (a) { var o = s1(a[1]); return o ? s1(a[0]).split(o).join(s1(a[2])) : s1(a[0]); });
    def("text", "FIND", "FIND(find, within, [start])", "Where some text starts (matching case).", function (a) { var i = s1(a[1]).indexOf(s1(a[0]), (a[2] ? int(a[2]) : 1) - 1); return i < 0 ? VALUE : i + 1; });
    def("text", "SEARCH", "SEARCH(find, within, [start])", "Where some text starts (any case).", function (a) { var i = s1(a[1]).toLowerCase().indexOf(s1(a[0]).toLowerCase(), (a[2] ? int(a[2]) : 1) - 1); return i < 0 ? VALUE : i + 1; });
    def("text", "TEXT", "TEXT(value, format)", "A number as text in a format, e.g. \"0.00\", \"dd mmm yyyy\".", function (a) { var e = errOf(a[0]); return e || fmtText(scalar(a[0]), s1(a[1])); });
    def("text", "VALUE", "VALUE(text)", "Text that looks like a number, as a number.", function (a) { return num(a[0]); });
    def("text", "REPT", "REPT(text, times)", "Repeats text.", function (a) { return s1(a[0]).repeat(Math.max(0, Math.min(1000, int(a[1])))); });
    def("text", "EXACT", "EXACT(text1, text2)", "TRUE when two texts are exactly the same.", function (a) { return s1(a[0]) === s1(a[1]); });

    // date and time
    def("date", "TODAY", "TODAY()", "Today's date.", function () { E.volatile(); return E.today(); });
    def("date", "NOW", "NOW()", "The date and time now.", function () { E.volatile(); return E.now(); });
    def("date", "DATE", "DATE(year, month, day)", "A date from its parts.", function (a) { return E.toSerial(int(a[0]), int(a[1]), int(a[2])); });
    def("date", "YEAR", "YEAR(date)", "The year of a date.", function (a) { return E.fromSerial(n1(a[0])).y; });
    def("date", "MONTH", "MONTH(date)", "The month of a date, 1 to 12.", function (a) { return E.fromSerial(n1(a[0])).m; });
    def("date", "DAY", "DAY(date)", "The day of the month.", function (a) { return E.fromSerial(n1(a[0])).d; });
    def("date", "WEEKDAY", "WEEKDAY(date)", "Day of the week, 1 (Sunday) to 7 (Saturday).", function (a) { return E.fromSerial(n1(a[0])).wd + 1; });
    def("date", "HOUR", "HOUR(time)", "The hour, 0 to 23.", function (a) { return Math.floor((n1(a[0]) % 1) * 24 + 1e-9); });
    def("date", "MINUTE", "MINUTE(time)", "The minute, 0 to 59.", function (a) { return Math.floor(((n1(a[0]) % 1) * 1440 + 1e-9) % 60); });
    def("date", "EDATE", "EDATE(date, months)", "The same day some months later (or earlier).", function (a) { var d = E.fromSerial(n1(a[0])), m = d.m - 1 + int(a[1]), y = d.y + Math.floor(m / 12); m = ((m % 12) + 12) % 12; var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return E.toSerial(y, m + 1, Math.min(d.d, last)); });
    def("date", "EOMONTH", "EOMONTH(date, months)", "The last day of the month, some months later.", function (a) { var d = E.fromSerial(n1(a[0])), m = d.m - 1 + int(a[1]), y = d.y + Math.floor(m / 12); m = ((m % 12) + 12) % 12; return E.toSerial(y, m + 1, new Date(Date.UTC(y, m + 1, 0)).getUTCDate()); });
    def("date", "DATEDIF", "DATEDIF(start, end, unit)", "Whole years (\"Y\"), months (\"M\") or days (\"D\") between two dates.", function (a) {
        var s = n1(a[0]), e = n1(a[1]), u = s1(a[2]).toUpperCase(); if (e < s) return NUM;
        var x = E.fromSerial(s), y = E.fromSerial(e), months = (y.y - x.y) * 12 + (y.m - x.m) - (y.d < x.d ? 1 : 0);
        return u === "Y" ? Math.floor(months / 12) : u === "M" ? months : u === "D" ? Math.floor(e) - Math.floor(s) : NUM;
    });
    def("date", "NETWORKDAYS", "NETWORKDAYS(start, end)", "Working days (Monday to Friday) between two dates.", function (a) {
        var s = Math.floor(n1(a[0])), e = Math.floor(n1(a[1])), n = 0, step = s <= e ? 1 : -1;
        for (var d = s; step > 0 ? d <= e : d >= e; d += step) { var w = E.fromSerial(d).wd; if (w !== 0 && w !== 6) n++; } return n * step;
    });

    // lookup
    def("lookup", "VLOOKUP", "VLOOKUP(value, table, column, [approximate])", "Finds a value in the first column of a table and gives a cell from the same row.", function (a) {
        var g = grid(a[1]), col = int(a[2]), key = scalar(a[0]), exact = a[3] === undefined ? false : !scalar(a[3]);
        if (a[3] === undefined) exact = false;
        var i = lookupIn(g.map(function (r) { return r[0]; }), key, exact);
        return i < 0 ? NA : (col < 1 || col > g[0].length ? REF : g[i][col - 1]);
    });
    def("lookup", "HLOOKUP", "HLOOKUP(value, table, row, [approximate])", "Finds a value in the first row of a table and gives a cell from the same column.", function (a) {
        var g = grid(a[1]), row = int(a[2]), exact = a[3] === undefined ? false : !scalar(a[3]);
        var i = lookupIn(g[0], scalar(a[0]), exact);
        return i < 0 ? NA : (row < 1 || row > g.length ? REF : g[row - 1][i]);
    });
    def("lookup", "XLOOKUP", "XLOOKUP(value, look_in, give_back, [if_not_found])", "Finds a value in one range and gives the matching cell from another.", function (a) {
        var look = flat([a[0] === undefined ? "" : a[1]]), back = grid(a[2]), i = lookupIn(look, scalar(a[0]), true);
        if (i < 0) return a[3] === undefined ? NA : a[3];
        return back.length === 1 ? back[0][i] : (back[i] ? back[i][0] : NA);
    });
    def("lookup", "INDEX", "INDEX(range, row, [column])", "The cell at a row and column of a range.", function (a) { var g = grid(a[0]), r = int(a[1] || 1), c = int(a[2] || 1); if (g.length === 1 && a[2] === undefined) { c = r; r = 1; } return g[r - 1] && g[r - 1][c - 1] !== undefined ? g[r - 1][c - 1] : REF; });
    def("lookup", "MATCH", "MATCH(value, range, [type])", "Where a value comes in a range (0 = exact match).", function (a) { var t = a[2] === undefined ? 1 : n1(a[2]), i = lookupIn(flat([a[1]]), scalar(a[0]), t === 0); return i < 0 ? NA : i + 1; });
    def("lookup", "CHOOSE", "CHOOSE(index, value1, value2, …)", "Picks a value from a list by its number.", function (a) { var i = int(a[0]); return i >= 1 && i < a.length ? a[i] : VALUE; });
    def("lookup", "ROWS", "ROWS(range)", "How many rows.", function (a) { return grid(a[0]).length; });
    def("lookup", "COLUMNS", "COLUMNS(range)", "How many columns.", function (a) { return grid(a[0])[0].length; });

    // money
    def("money", "PMT", "PMT(rate, periods, loan, [future], [type])", "The payment each period for a loan (EMI). Rate is per period, e.g. 9%/12.", function (a) {
        var r = n1(a[0]), n = n1(a[1]), pv = n1(a[2]), fv = a[3] ? n1(a[3]) : 0, t = a[4] ? n1(a[4]) : 0;
        if (r === 0) return -(pv + fv) / n;
        var f = Math.pow(1 + r, n); return -(r * (pv * f + fv)) / ((1 + r * t) * (f - 1));
    });
    def("money", "FV", "FV(rate, periods, payment, [present], [type])", "What regular savings grow to.", function (a) {
        var r = n1(a[0]), n = n1(a[1]), pmt = n1(a[2]), pv = a[3] ? n1(a[3]) : 0, t = a[4] ? n1(a[4]) : 0;
        if (r === 0) return -(pv + pmt * n); var f = Math.pow(1 + r, n); return -(pv * f + pmt * (1 + r * t) * (f - 1) / r);
    });
    def("money", "PV", "PV(rate, periods, payment, [future], [type])", "What future payments are worth today.", function (a) {
        var r = n1(a[0]), n = n1(a[1]), pmt = n1(a[2]), fv = a[3] ? n1(a[3]) : 0, t = a[4] ? n1(a[4]) : 0;
        if (r === 0) return -(fv + pmt * n); var f = Math.pow(1 + r, n); return -(fv + pmt * (1 + r * t) * (f - 1) / r) / f;
    });
    def("money", "NPV", "NPV(rate, value1, …)", "Today's value of a list of future cash flows.", function (a) { var r = n1(a[0]); return nums(a.slice(1)).reduce(function (s, v, i) { return s + v / Math.pow(1 + r, i + 1); }, 0); });
    def("money", "NPER", "NPER(rate, payment, present, [future])", "How many periods a loan or saving takes.", function (a) {
        var r = n1(a[0]), pmt = n1(a[1]), pv = n1(a[2]), fv = a[3] ? n1(a[3]) : 0;
        if (r === 0) return -(pv + fv) / pmt; return Math.log((pmt - fv * r) / (pmt + pv * r)) / Math.log(1 + r);
    });

    // a small chart inside a cell (not an Excel function: the Excel copy leaves the cell empty)
    def("text", "SPARKLINE", "SPARKLINE(range, [\"line\" or \"bar\"])", "A small chart of the numbers, inside the cell.", function (a) { return { spark: nums([a[0]]), type: a[1] ? s1(a[1]).toLowerCase() : "line" }; });

    E.categories = { money: "Money", logic: "Logic", text: "Text", date: "Date and time", lookup: "Lookup", math: "Maths", stats: "Statistics" };
    // the helpers, for the function packs in other files (workbook-fns.js)
    E.h = { def: def, num: num, str: str, nums: nums, flat: flat, grid: grid, crit: crit, pairs: pairs, matchAll: matchAll, int: int, n1: n1, s1: s1, errOf: errOf, scalar: scalar, lookupIn: lookupIn, fmtText: fmtText, sum: sum, cmp: cmp,
        DIV0: DIV0, VALUE: VALUE, REF: REF, NAME: NAME, NA: NA, NUM: NUM, SPILL: SPILL, CALC: CALC };

    // ------------------------------------------------------------ moving formulas
    var REF_RE = /(('(?:[^']|'')+'|[A-Za-z_][A-Za-z0-9_.]*)!)?(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?![A-Za-z0-9_(])/g;
    /** Calls fn(match, sheetPrefix, colAbs, col, rowAbs, row) for each cell reference outside quotes, and puts back what it returns. */
    function eachRef(f, fn) {
        var out = "", parts = String(f).split('"');
        for (var i = 0; i < parts.length; i++) {
            if (i % 2) { out += '"' + parts[i] + '"'; continue; }
            out += parts[i].replace(REF_RE, function (m, pre, sh, ca, col, ra, row, off, whole) {
                var before = whole[off - 1];
                if (before && /[A-Za-z0-9_.]/.test(before)) return m;
                return fn(m, pre || "", ca, col.toUpperCase(), ra, +row, sh ? sh.replace(/^'|'$/g, "").replace(/''/g, "'") : null);
            });
        }
        return out;
    }
    E.eachRef = eachRef;
    /** The formula as it reads when copied dc columns right and dr rows down ($ parts stay put). */
    E.shift = function (f, dc, dr) {
        if (String(f)[0] !== "=") return f;
        return eachRef(f, function (m, pre, ca, col, ra, row) {
            var c = ca ? E.colIndex(col) : E.colIndex(col) + dc, r = ra ? row : row + dr;
            if (c < 0 || r < 1) return pre + "#REF!";
            return pre + ca + E.colName(c) + ra + r;
        });
    };
    /** Rows or columns were inserted (delta > 0) or deleted (delta < 0) at index `at` on sheet `name`: fix references that point there. */
    E.adjust = function (f, onSheet, refSheetName, axis, at, delta) {
        if (String(f)[0] !== "=") return f;
        return eachRef(f, function (m, pre, ca, col, ra, row, sh) {
            var target = sh == null ? onSheet : sh;
            if (target !== refSheetName) return m;
            var c = E.colIndex(col), r = row;
            if (axis === "row") { if (r >= at) { if (delta < 0 && r < at - delta) return pre + "#REF!"; r += delta; } }
            else { if (c >= at) { if (delta < 0 && c < at - delta) return pre + "#REF!"; c += delta; } }
            return pre + ca + E.colName(c) + ra + r;
        });
    };
    /** The cells a formula reads, as { si, g } ranges (for "Show what it uses"). */
    E.refsOf = function (f, si) {
        var out = [], src = String(f);
        var re = /(('(?:[^']|'')+'|[A-Za-z_][A-Za-z0-9_.]*)!)?\$?([A-Za-z]{1,3})\$?(\d+)(:\$?([A-Za-z]{1,3})\$?(\d+))?(?![A-Za-z0-9_(])/g, m;
        var plain = src.split('"').filter(function (_, i) { return i % 2 === 0; }).join(" ");
        while ((m = re.exec(plain))) {
            var b = plain[m.index - 1]; if (b && /[A-Za-z0-9_.]/.test(b)) continue;
            var sh = m[2] ? E.host.sheetIndex(m[2].replace(/^'|'$/g, "")) : si;
            out.push({ si: sh, g: E.parseRange(m[3] + m[4] + (m[5] ? ":" + m[6] + m[7] : "")) });
        }
        return out;
    };

    window.WBE = E;
})();
