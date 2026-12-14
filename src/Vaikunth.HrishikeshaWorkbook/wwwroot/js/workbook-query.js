/* Hrishikesha Workbook · Get data and the query editor (our own take on a step-by-step data shaper).
   A query = { id, name, source, steps, out } in book.meta.queries. Sources: a range in this workbook, a web file
   (CSV, JSON or a table on a page, fetched by our server), another workbook (its formulas worked out here), or a
   SQL Server source an admin set up. Steps run in order on a table [heading row, ...rows] every time it refreshes.
   Older queries ({ src, steps: [{ k, a }] }) keep working. Our own design, names and wording. ES5 only. */
(function () {
    "use strict";
    var E = window.WBE, WB = window.WB, on = VK.on;
    if (!E || !WB) return;
    function esc(s) { return WB.esc(s == null ? "" : String(s)); }
    function meta() { WB.book.meta = WB.book.meta || {}; return WB.book.meta; }
    function queries() { var m = meta(); m.queries = m.queries || []; return m.queries; }
    function token() { var t = document.querySelector('input[name="__RequestVerificationToken"]'); return t ? t.value : ""; }
    function post(url, body) {
        return fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "RequestVerificationToken": token() }, body: JSON.stringify(body || {}) })
            .then(function (r) { return r.json(); });
    }
    function get(url) { return fetch(url, { headers: { "Accept": "application/json" } }).then(function (r) { return r.json(); }); }
    function uid() { return "q" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }

    // ================================================================ sources
    function normalize(q) {   // older queries: { src: { si, range } }
        if (!q.source && q.src) q.source = { kind: "range", si: q.src.si, range: q.src.range };
        q.steps = q.steps || [];
        return q;
    }
    function sourceText(s) {
        if (!s) return "No source";
        if (s.kind === "range") return (WB.book.sheets[s.si] ? WB.book.sheets[s.si].name : "?") + "!" + s.range;
        if (s.kind === "web") return s.url + (s.tables && s.tables.length > 1 ? " · " + (s.tables[s.table || 0] || "") : "");
        if (s.kind === "book") return "Workbook “" + (s.title || "") + "” · " + (s.sheet || "first sheet") + (s.range ? "!" + s.range : "");
        if (s.kind === "sql") return "SQL Server · " + (s.label || "");
        if (s.kind === "query") { var q = queries().filter(function (x) { return x.id === s.id; })[0]; return "Query “" + (q ? q.name : "?") + "”"; }
        return s.kind;
    }
    function readRange(si, range) {
        var g = E.parseRange(range), out = []; if (!g || !WB.book.sheets[si]) return [];
        for (var r = g.r1; r <= g.r2; r++) { var row = []; for (var c = g.c1; c <= g.c2; c++) { var v = E.value(si, E.addr(c, r)); row.push(r === g.r1 ? String(v) : v); } out.push(row); }
        return out;
    }
    function usedRange(s) {
        var c2 = -1, r2 = 0; Object.keys(s.cells || {}).forEach(function (a) { var p = E.parseAddr(a); if (p && s.cells[a].input !== "") { c2 = Math.max(c2, p.c); r2 = Math.max(r2, p.r); } });
        return c2 < 0 ? null : "A1:" + E.addr(c2, r2);
    }
    /** Values of another workbook: its own cells, worked out by our engine with that book in place for a moment. */
    function otherBookRows(content, sheetName, range) {
        var o; try { o = JSON.parse(content); } catch (x) { throw new Error("That workbook can't be read."); }
        if (o && o.enc) throw new Error("That workbook has a password, so it can't be used as a source.");
        var sheets = (o.sheets || []).map(WB.norm), names = o.names || {};
        var si = 0; if (sheetName) { si = -1; sheets.forEach(function (s, i) { if (si < 0 && s.name.toLowerCase() === String(sheetName).toLowerCase()) si = i; }); if (si < 0) throw new Error("That workbook has no sheet called " + sheetName + "."); }
        var s = sheets[si]; if (!s) return [];
        var rg = range || usedRange(s); if (!rg) return [];
        var keep = E.host, host = {};
        for (var k in keep) host[k] = keep[k];
        host.cell = function (i, a) { var x = sheets[i]; return x && x.cells[a]; };
        host.sheetIndex = function (n) { n = String(n).toLowerCase(); for (var i = 0; i < sheets.length; i++) if (sheets[i].name.toLowerCase() === n) return i; return -1; };
        host.name = function (n) { var key = Object.keys(names).filter(function (x) { return x.toLowerCase() === String(n).toLowerCase(); })[0]; return key ? names[key] : null; };
        E.host = host; E.clear();
        try { var g = E.parseRange(rg), out = []; for (var r = g.r1; r <= g.r2; r++) { var row = []; for (var c = g.c1; c <= g.c2; c++) { var v = E.value(si, E.addr(c, r)); if (E.isErr(v)) v = v.e; row.push(r === g.r1 ? String(v) : v); } out.push(row); } return { rows: out, sheets: sheets.map(function (x) { return x.name; }) }; }
        finally { E.host = keep; E.clear(); }
    }
    /** A promise of the source table [heading row, ...rows]. */
    function load(q, seen) {
        var s = q.source; seen = seen || {};
        if (!s) return Promise.reject(new Error("This query has no source."));
        if (s.kind === "range") return Promise.resolve(readRange(s.si, s.range));
        if (s.kind === "web") return post("/workbook/data/web", { url: s.url, format: s.format || "auto", table: s.table || 0 }).then(function (r) { if (!r.ok) throw new Error(r.error); s.tables = r.tables || []; return r.rows; });
        if (s.kind === "book") return get("/workbook/data/book?id=" + encodeURIComponent(s.id)).then(function (r) { if (!r.ok) throw new Error(r.error); s.title = r.title; var b = otherBookRows(r.content, s.sheet, s.range); s.sheets = b.sheets; return b.rows; });
        if (s.kind === "sql") return post("/workbook/data/sql", { sourceId: s.sourceId, queryId: s.queryId || null, sql: s.queryId ? null : s.sql }).then(function (r) { if (!r.ok) throw new Error(r.error); return r.rows; });
        if (s.kind === "query") {
            var base = queries().filter(function (x) { return x.id === s.id; })[0]; if (!base || seen[base.id]) return Promise.reject(new Error("The query it starts from is missing."));
            seen[base.id] = 1; return result(base, seen);
        }
        return Promise.reject(new Error("Unknown source."));
    }
    function result(q, seen) { normalize(q); return load(q, seen).then(function (t) { return run(t, q.steps, q.steps.length, seen); }); }

    // ================================================================ steps
    var STEPS = {
        promote: "Use first row as headings", demote: "Use headings as first row", type: "Change type", remove: "Remove columns", choose: "Keep columns",
        rename: "Rename column", move: "Move column", filter: "Filter rows", sort: "Sort", dedupe: "Remove duplicates", blank: "Remove blank rows", top: "Keep top rows",
        skip: "Remove top rows", bottom: "Keep bottom rows", replace: "Replace values", trim: "Trim", upper: "UPPER CASE", lower: "lower case", proper: "Capitalise each word",
        split: "Split column", merge: "Merge columns", custom: "Custom column", index: "Index column", group: "Group by", unpivot: "Unpivot columns", transpose: "Transpose",
        fill: "Fill", append: "Append query", join: "Merge queries", round: "Round", prefix: "Add prefix", suffix: "Add suffix", errors: "Remove error rows"
    };
    function describe(st) {
        if (!STEPS[st.k]) return (st.a ? st.k + ": " + st.a : st.k);   // older step: shown with its own text
        var c = st.cols ? st.cols.join(", ") : st.col || "";
        switch (st.k) {
            case "type": return "Change type · " + c + " → " + st.to;
            case "rename": return "Rename · " + st.col + " → " + st.to;
            case "filter": return "Filter · " + st.col + " " + st.op + " " + (st.value == null ? "" : st.value);
            case "sort": return "Sort · " + st.col + (st.desc ? " (Z→A)" : " (A→Z)");
            case "top": case "skip": case "bottom": return STEPS[st.k] + " · " + st.n;
            case "replace": return "Replace · " + c + ": “" + st.find + "” → “" + st.with + "”";
            case "split": return "Split · " + st.col + " by “" + st.by + "”";
            case "merge": return "Merge · " + c + " → " + st.to;
            case "custom": return "Custom · " + st.name + " = " + String(st.expr).replace(/^=/, "");
            case "group": return "Group by · " + st.by.join(", ") + " · " + st.aggs.map(function (a) { return a.op + " " + (a.col || ""); }).join(", ");
            case "append": case "join": var q = queries().filter(function (x) { return x.id === st.query; })[0]; return STEPS[st.k] + " · " + (q ? q.name : "?") + (st.k === "join" ? " on " + st.key : "");
            case "fill": return "Fill " + (st.up ? "up" : "down") + " · " + c;
            case "round": return "Round · " + c + " to " + st.n;
            default: return STEPS[st.k] + (c ? " · " + c : "");
        }
    }
    function num(v) { if (typeof v === "number") return v; if (typeof v === "boolean") return v ? 1 : 0; var s = String(v == null ? "" : v).replace(/[₹$,\s]/g, ""); if (s === "") return null; var n = +s; return isNaN(n) ? null : n; }
    function isoDate(v) {
        if (typeof v === "number" && v > 0 && v < 2958466) { var d0 = new Date(Date.UTC(1899, 11, 30) + v * 864e5); return d0.toISOString().slice(0, 10); }
        var s = String(v || "").trim(), m;
        if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return m[1] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[3]).slice(-2);
        if ((m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(s))) return m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2);
        var d = new Date(s); return isNaN(d) ? s : d.toISOString().slice(0, 10);
    }
    function cmp(a, b) { var x = num(a), y = num(b); if (x != null && y != null) return x - y; return String(a == null ? "" : a).localeCompare(String(b == null ? "" : b), undefined, { numeric: true }); }
    function typeOf(t, i) {
        var n = 0, s = 0, d = 0, b = 0, k = 0;
        for (var r = 1; r < t.length && k < 200; r++) { var v = t[r][i]; if (v === "" || v == null) continue; k++; if (typeof v === "number") n++; else if (typeof v === "boolean") b++; else if (/^\d{4}-\d{2}-\d{2}/.test(v)) d++; else s++; }
        return !k ? "any" : n === k ? "number" : d === k ? "date" : b === k ? "bool" : s === k ? "text" : "any";
    }

    /** Runs the first `upto` steps on a copy of the table. Returns a promise (append and merge read other queries). */
    function run(t0, steps, upto, seen) {
        var t = (t0 || []).map(function (r) { return r.slice(); });
        var w = t.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
        t.forEach(function (r) { while (r.length < w) r.push(""); });
        if (t.length && t[0].some(function (h) { return h === "" || h == null; })) t[0] = t[0].map(function (h, i) { return h === "" || h == null ? "Column" + (i + 1) : String(h); });
        var chain = Promise.resolve(t);
        steps.slice(0, upto == null ? steps.length : upto).forEach(function (st) { chain = chain.then(function (tt) { return apply(tt, st, seen || {}); }); });
        return chain;
    }
    function apply(t, st, seen) {
        if (!t.length) return t;
        if (!STEPS[st.k]) return WB.applySteps ? WB.applySteps(t, [st]) : t;   // an older step
        var head = t[0], body = t.slice(1);
        var ci = function (n) { var i = head.indexOf(n); if (i < 0) { n = String(n || "").toLowerCase(); for (var j = 0; j < head.length; j++) if (String(head[j]).toLowerCase() === n) return j; } return i; };
        var idx = function (cols) { return (cols || []).map(ci).filter(function (i) { return i >= 0; }); };
        var cols = idx(st.cols || (st.col != null ? [st.col] : [])), i0 = cols[0];
        var each = function (fn) { body.forEach(function (r) { cols.forEach(function (i) { r[i] = fn(r[i]); }); }); return [head].concat(body); };
        switch (st.k) {
            case "promote": return t.length > 1 ? [t[1].map(function (h, i) { return h === "" || h == null ? "Column" + (i + 1) : String(h); })].concat(t.slice(2)) : t;
            case "demote": return [head.map(function (_, i) { return "Column" + (i + 1); }), head.slice()].concat(body);
            case "type": return each(function (v) {
                if (v === "" || v == null) return "";
                if (st.to === "number") { var n = num(v); return n == null ? "#VALUE!" : n; }
                if (st.to === "whole") { var n2 = num(v); return n2 == null ? "#VALUE!" : Math.round(n2); }
                if (st.to === "date") return isoDate(v);
                if (st.to === "bool") return /^(true|yes|y|1)$/i.test(String(v));
                return String(v);
            });
            case "remove": return t.map(function (r) { return r.filter(function (_, i) { return cols.indexOf(i) < 0; }); });
            case "choose": return t.map(function (r) { return cols.map(function (i) { return r[i]; }); });
            case "rename": if (i0 >= 0 && st.to) head[i0] = st.to; return [head].concat(body);
            case "move": { if (i0 < 0) return t; var to = Math.max(0, Math.min(head.length - 1, st.to === "first" ? 0 : st.to === "last" ? head.length - 1 : i0 + (st.to === "left" ? -1 : 1))); return t.map(function (r) { var x = r.splice(i0, 1)[0]; r.splice(to, 0, x); return r; }); }
            case "filter": {
                if (i0 < 0) return t; var val = st.value, vn = num(val), list = st.values;
                return [head].concat(body.filter(function (r) {
                    var v = r[i0], s = String(v == null ? "" : v).toLowerCase(), q = String(val == null ? "" : val).toLowerCase(), x = num(v);
                    switch (st.op) {
                        case "in": return (list || []).indexOf(String(v == null ? "" : v)) >= 0;
                        case "=": return vn != null && x != null ? x === vn : s === q;
                        case "<>": return vn != null && x != null ? x !== vn : s !== q;
                        case ">": return x != null && vn != null ? x > vn : s > q;
                        case ">=": return x != null && vn != null ? x >= vn : s >= q;
                        case "<": return x != null && vn != null ? x < vn : s < q;
                        case "<=": return x != null && vn != null ? x <= vn : s <= q;
                        case "contains": return s.indexOf(q) >= 0;
                        case "notcontains": return s.indexOf(q) < 0;
                        case "begins": return s.indexOf(q) === 0;
                        case "ends": return q.length <= s.length && s.slice(s.length - q.length) === q;
                        case "blank": return s === "";
                        case "notblank": return s !== "";
                    }
                    return true;
                }));
            }
            case "sort": if (i0 < 0) return t; body.sort(function (a, b) { return cmp(a[i0], b[i0]) * (st.desc ? -1 : 1); }); return [head].concat(body);
            case "dedupe": { var seenK = {}, ks = cols.length ? cols : head.map(function (_, i) { return i; }); return [head].concat(body.filter(function (r) { var k = JSON.stringify(ks.map(function (i) { return r[i]; })); if (seenK[k]) return false; seenK[k] = 1; return true; })); }
            case "blank": return [head].concat(body.filter(function (r) { return r.some(function (v) { return v !== "" && v != null; }); }));
            case "errors": return [head].concat(body.filter(function (r) { return !r.some(function (v) { return typeof v === "string" && /^#(N\/A|VALUE!|REF!|DIV\/0!|NUM!|NAME\?)$/.test(v); }); }));
            case "top": return [head].concat(body.slice(0, Math.max(0, +st.n || 0)));
            case "skip": return [head].concat(body.slice(Math.max(0, +st.n || 0)));
            case "bottom": return [head].concat(body.slice(Math.max(0, body.length - (+st.n || 0))));
            case "replace": return each(function (v) { if (st.whole) return String(v) === String(st.find) ? (num(st.with) != null && st.with !== "" ? num(st.with) : st.with) : v; if (st.find === "") return v; var s = String(v == null ? "" : v); if (s.indexOf(st.find) < 0) return v; var r = s.split(st.find).join(st.with || ""); return typeof v === "number" && num(r) != null ? num(r) : r; });
            case "trim": return each(function (v) { return typeof v === "string" ? v.replace(/\s+/g, " ").trim() : v; });
            case "upper": return each(function (v) { return typeof v === "string" ? v.toUpperCase() : v; });
            case "lower": return each(function (v) { return typeof v === "string" ? v.toLowerCase() : v; });
            case "proper": return each(function (v) { return typeof v === "string" ? v.toLowerCase().replace(/(^|[^a-z'])([a-z])/g, function (_, p, c) { return p + c.toUpperCase(); }) : v; });
            case "prefix": return each(function (v) { return (st.text || "") + (v == null ? "" : v); });
            case "suffix": return each(function (v) { return (v == null ? "" : v) + (st.text || ""); });
            case "round": return each(function (v) { var n = num(v); if (n == null) return v; var f = Math.pow(10, +st.n || 0); return Math.round(n * f) / f; });
            case "split": {
                if (i0 < 0) return t; var by = st.by === "space" ? " " : st.by === "tab" ? "\t" : st.by || ",", parts = body.map(function (r) { var s = String(r[i0] == null ? "" : r[i0]); if (st.mode === "first") { var p = s.indexOf(by); return p < 0 ? [s] : [s.slice(0, p), s.slice(p + by.length)]; } if (st.mode === "last") { var q = s.lastIndexOf(by); return q < 0 ? [s] : [s.slice(0, q), s.slice(q + by.length)]; } return s.split(by); });
                var n = parts.reduce(function (m, p) { return Math.max(m, p.length); }, 1), names = []; for (var k = 0; k < n; k++) names.push(head[i0] + "." + (k + 1));
                return [head.slice(0, i0).concat(names, head.slice(i0 + 1))].concat(body.map(function (r, j) { var p = parts[j].map(function (x) { x = x.trim(); return num(x) != null && /^-?[\d.]+$/.test(x) ? +x : x; }); while (p.length < n) p.push(""); return r.slice(0, i0).concat(p, r.slice(i0 + 1)); }));
            }
            case "merge": { if (cols.length < 2) return t; var sep = st.sep == null ? " " : st.sep, at = Math.min.apply(null, cols); var nh = head.filter(function (_, i) { return cols.indexOf(i) < 0; }); nh.splice(at, 0, st.to || "Merged"); return [nh].concat(body.map(function (r) { var v = cols.map(function (i) { return r[i] == null ? "" : r[i]; }).join(sep), nr = r.filter(function (_, i) { return cols.indexOf(i) < 0; }); nr.splice(at, 0, v); return nr; })); }
            case "index": return [head.concat([st.name || "Index"])].concat(body.map(function (r, j) { return r.concat([(+st.from || 0) + j]); }));
            case "custom": {
                var names2 = [], expr = String(st.expr || "").replace(/^\s*=/, "").replace(/\[([^\]]+)\]/g, function (_, n) { var j = ci(n.trim()); if (j < 0) throw new Error("There's no column called " + n + "."); var k = names2.indexOf(j); if (k < 0) { names2.push(j); k = names2.length - 1; } return " _QC" + k + " "; });
                return [head.concat([st.name || "Custom"])].concat(body.map(function (r) {
                    var vars = {}; names2.forEach(function (j, k) { var v = r[j]; vars["_QC" + k] = v === "" || v == null ? "" : v; });
                    var v2; try { v2 = E.run(expr, WB.si, { vars: vars, up: null }); if (v2 && v2.rows) v2 = v2.rows[0][0]; if (E.isErr(v2)) v2 = v2.e; } catch (x) { v2 = E.isErr(x) ? x.e : "#ERROR!"; }
                    return r.concat([v2 == null ? "" : v2]);
                }));
            }
            case "group": {
                var by2 = idx(st.by), groups = {}, order = [];
                body.forEach(function (r) { var k = JSON.stringify(by2.map(function (i) { return r[i]; })); if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(r); });
                var aggs = (st.aggs || []).map(function (a) { return { a: a, i: ci(a.col) }; });
                return [by2.map(function (i) { return head[i]; }).concat(aggs.map(function (x) { return x.a.name || (x.a.op === "count" ? "Count" : x.a.op + " of " + x.a.col); }))].concat(order.map(function (k) {
                    var rows = groups[k], first = rows[0];
                    return by2.map(function (i) { return first[i]; }).concat(aggs.map(function (x) {
                        var vals = rows.map(function (r) { return x.i >= 0 ? r[x.i] : null; }), ns = vals.map(num).filter(function (v) { return v != null; });
                        switch (x.a.op) {
                            case "count": return rows.length;
                            case "distinct": var d = {}; vals.forEach(function (v) { d[String(v)] = 1; }); return Object.keys(d).length;
                            case "sum": return ns.reduce(function (s, v) { return s + v; }, 0);
                            case "avg": return ns.length ? ns.reduce(function (s, v) { return s + v; }, 0) / ns.length : "";
                            case "min": return ns.length ? Math.min.apply(null, ns) : "";
                            case "max": return ns.length ? Math.max.apply(null, ns) : "";
                            case "median": if (!ns.length) return ""; ns.sort(function (a, b) { return a - b; }); var m = ns.length >> 1; return ns.length % 2 ? ns[m] : (ns[m - 1] + ns[m]) / 2;
                            case "first": return vals[0];
                            case "last": return vals[vals.length - 1];
                            case "list": return vals.join(", ");
                        }
                        return "";
                    }));
                }));
            }
            case "unpivot": {
                var keepI = head.map(function (_, i) { return i; }).filter(function (i) { return cols.indexOf(i) < 0; }), out = [keepI.map(function (i) { return head[i]; }).concat([st.attr || "Attribute", st.value || "Value"])];
                body.forEach(function (r) { cols.forEach(function (i) { if (r[i] === "" || r[i] == null) return; out.push(keepI.map(function (k) { return r[k]; }).concat([head[i], r[i]])); }); });
                return out;
            }
            case "transpose": { var tt = []; for (var c = 0; c < head.length; c++) tt.push(t.map(function (r) { return r[c]; })); tt[0] = tt[0].map(String); return tt; }
            case "fill": { cols.forEach(function (i) { var last = ""; var list2 = st.up ? body.slice().reverse() : body; list2.forEach(function (r) { if (r[i] === "" || r[i] == null) r[i] = last; else last = r[i]; }); }); return [head].concat(body); }
            case "append": case "join": {
                var other = queries().filter(function (x) { return x.id === st.query; })[0];
                if (!other || (seen && seen[other.id])) throw new Error("The query to " + (st.k === "append" ? "append" : "merge") + " is missing.");
                var s2 = {}; for (var k2 in seen) s2[k2] = 1; s2[other.id] = 1;
                return result(other, s2).then(function (o) {
                    if (!o.length) return t;
                    if (st.k === "append") {
                        var all = head.slice(); o[0].forEach(function (h) { if (all.indexOf(h) < 0) all.push(h); });
                        var map = function (hh, r) { return all.map(function (h) { var j = hh.indexOf(h); return j < 0 ? "" : r[j]; }); };
                        return [all].concat(body.map(function (r) { return map(head, r); }), o.slice(1).map(function (r) { return map(o[0], r); }));
                    }
                    var a = ci(st.key), b = o[0].indexOf(st.key2 || st.key); if (a < 0 || b < 0) throw new Error("Pick the matching column in both queries.");
                    var add = o[0].map(function (_, j) { return j; }).filter(function (j) { return j !== b && (!st.take || !st.take.length || st.take.indexOf(o[0][j]) >= 0); });
                    var byKey = {}; o.slice(1).forEach(function (r) { var k3 = String(r[b]).toLowerCase(); if (!(k3 in byKey)) byKey[k3] = r; });
                    var nh2 = head.concat(add.map(function (j) { return (head.indexOf(o[0][j]) >= 0 ? (other.name + ".") : "") + o[0][j]; }));
                    var rows2 = []; body.forEach(function (r) { var m2 = byKey[String(r[a]).toLowerCase()]; if (!m2 && st.kind === "inner") return; rows2.push(r.concat(add.map(function (j) { return m2 ? m2[j] : ""; }))); });
                    return [nh2].concat(rows2);
                });
            }
        }
        return t;
    }
    WB.queryRun = run;

    // ================================================================ loading a result onto a sheet
    function writeOut(q, rows) {
        var si = WB.book.sheets.map(function (s) { return s.queryId; }).indexOf(q.id), s;
        if (si < 0) { s = WB.norm({ name: WB.uniqueName(q.name || "Query") }); s.queryId = q.id; WB.book.sheets.push(s); si = WB.book.sheets.length - 1; }
        else { s = WB.book.sheets[si]; s.cells = {}; s.tables = []; s.filter = null; s.filterOut = {}; }
        q.out = true;
        rows.forEach(function (row, r) { row.forEach(function (v, c) {
            if (v === "" || v == null) return;
            var cell; if (typeof v === "number") cell = { input: String(v) }; else if (typeof v === "boolean") cell = { input: v ? "TRUE" : "FALSE" }; else { var tx = String(v); if (/^[=+\-@']/.test(tx) && isNaN(+tx)) tx = "'" + tx; cell = { input: tx }; if (r > 0 && /^\d{4}-\d{2}-\d{2}$/.test(v)) cell.format = "date"; }
            if (r === 0) cell.bold = true;
            s.cells[E.addr(c, r + 1)] = cell;
        }); });
        if (rows.length > 1 && rows[0].length) { var rg = "A1:" + E.addr(rows[0].length - 1, rows.length); s.tables.push({ name: String(q.name || "Query").replace(/\W/g, "") || "Query", range: rg, style: "#0E6F6C", banded: true }); s.filter = rg; }
        rows[0] && rows[0].forEach(function (h, c) { if (!s.colW[c]) s.colW[c] = Math.min(260, Math.max(90, String(h).length * 9 + 30)); });
        q.lastRefresh = new Date().toISOString(); q.rows = Math.max(0, rows.length - 1);
        return si;
    }
    function refresh(list, quiet) {
        var done = 0, fails = [];
        var busy = VK.toast("Refreshing " + list.length + (list.length === 1 ? " query" : " queries") + "…", "info");
        var chain = Promise.resolve();
        list.forEach(function (q) { chain = chain.then(function () { return result(q).then(function (rows) { if (!WB.mark()) return; writeOut(q, rows); WB.commit(true); done++; }, function (e) { fails.push(q.name + ": " + e.message); }); }); });
        return chain.then(function () { void busy; if (!quiet || fails.length) VK.toast(fails.length ? "Couldn't refresh " + fails.join("; ") : done + (done === 1 ? " query" : " queries") + " refreshed.", fails.length ? "error" : "success"); });
    }
    WB.queryRefresh = refresh;

    // ================================================================ the editor window
    var dlg = null, st = null;   // st = { q, isNew, data, at, sel, shown, form }
    function build() {
        dlg = document.createElement("dialog"); dlg.className = "wb-pq"; dlg.id = "wbPqDialog";
        dlg.innerHTML =
            "<div class='wb-pq-head'><i class='fa fa-filter'></i><b>Query editor</b><input id='pqName' placeholder='Query name'/><span class='wb-pq-src' id='pqSrc'></span>" +
            "<button type='button' class='vk-btn vk-btn-light' data-pq='source'><i class='fa fa-plug'></i> Source</button><button type='button' class='vk-btn vk-btn-light' data-pq='reload'><i class='fa fa-refresh'></i> Refresh preview</button>" +
            "<button type='button' class='vk-btn vk-btn-light' data-pq='cancel'>Close</button><button type='button' class='vk-btn vk-btn-primary' data-pq='load'><i class='fa fa-check'></i> Close and load</button></div>" +
            "<div class='wb-pq-tools'>" +
            grp("Columns", [["choose", "columns", "Keep columns"], ["remove", "times", "Remove columns"], ["rename", "pencil", "Rename"], ["move", "arrows-h", "Move"], ["type", "font", "Change type"], ["split", "scissors", "Split"], ["merge", "compress", "Merge columns"]]) +
            grp("Rows", [["filter", "filter", "Filter"], ["sort", "sort-amount-asc", "Sort"], ["top", "level-up", "Keep top"], ["skip", "level-down", "Remove top"], ["dedupe", "clone", "Remove duplicates"], ["blank", "square-o", "Remove blanks"], ["errors", "exclamation-triangle", "Remove errors"]]) +
            grp("Transform", [["promote", "header", "First row as headings"], ["replace", "exchange", "Replace values"], ["trim", "text-width", "Trim"], ["case", "text-height", "Change case"], ["fill", "arrow-down", "Fill down"], ["round", "dot-circle-o", "Round"], ["transpose", "retweet", "Transpose"], ["unpivot", "th-list", "Unpivot"], ["group", "object-group", "Group by"]]) +
            grp("Add column", [["custom", "calculator", "Custom column"], ["index", "list-ol", "Index column"]]) +
            grp("Combine", [["append", "plus-square-o", "Append"], ["join", "link", "Merge queries"]]) +
            "</div><div class='wb-pq-form' id='pqForm' hidden></div>" +
            "<div class='wb-pq-body'><aside class='wb-pq-list' id='pqList'></aside><div class='wb-pq-grid' id='pqGrid'></div><aside class='wb-pq-steps'><h5>Applied steps</h5><ol id='pqSteps'></ol><p class='wb-pq-tip'>Click a step to see the data at that point. New steps go after the one you're looking at.</p></aside></div>" +
            "<div class='wb-pq-status' id='pqStatus'></div>";
        document.body.appendChild(dlg);
        dlg.addEventListener("click", onClick);
        dlg.addEventListener("cancel", function (e) { e.preventDefault(); if (!q("pqForm").hidden) closeForm(); else dlg.close(); });
        q("pqName").addEventListener("input", function () { if (st) st.q.name = this.value; });
    }
    function grp(label, btns) { return "<div class='wb-pq-grp'><div>" + btns.map(function (b) { return "<button type='button' data-pqs='" + b[0] + "' title='" + b[2] + "'><i class='fa fa-" + b[1] + "'></i><span>" + b[2] + "</span></button>"; }).join("") + "</div><small>" + label + "</small></div>"; }
    function q(id) { return document.getElementById(id); }

    function open(query, isNew) {
        if (!dlg) build();
        st = { q: JSON.parse(JSON.stringify(normalize(query))), isNew: isNew, data: null, at: null, sel: [], shown: null };
        q("pqName").value = st.q.name || "";
        closeForm(); if (!dlg.open) dlg.showModal();
        fetchData();
    }
    function fetchData() {
        q("pqGrid").innerHTML = "<div class='wb-pq-wait'><i class='fa fa-circle-o-notch fa-spin'></i> Getting the data…</div>";
        q("pqSrc").textContent = sourceText(st.q.source);
        load(st.q, {}).then(function (t) { st.data = t; paint(); }, function (e) { st.data = null; q("pqGrid").innerHTML = "<div class='wb-pq-err'><i class='fa fa-exclamation-circle'></i> " + esc(e.message) + "</div>"; paintSide(); });
    }
    function upto() { return st.at == null ? st.q.steps.length : st.at; }
    function paint() {
        paintSide();
        if (!st.data) return;
        var at = upto();
        run(st.data, st.q.steps, at, {}).then(function (t) { st.shown = t; grid(t); }, function (e) { q("pqGrid").innerHTML = "<div class='wb-pq-err'><i class='fa fa-exclamation-circle'></i> Step " + at + ": " + esc(e.message) + "</div>"; st.shown = null; });
        q("pqSrc").textContent = sourceText(st.q.source);
    }
    function paintSide() {
        var list = queries();
        q("pqList").innerHTML = "<h5>Queries</h5>" + list.map(function (x) { return "<button type='button' class='" + (x.id === st.q.id ? "on" : "") + "' data-pqq='" + x.id + "'><i class='fa fa-table'></i> " + esc(x.name || "Query") + "</button>"; }).join("") + (st.isNew ? "<button type='button' class='on'><i class='fa fa-table'></i> " + esc(st.q.name || "New query") + "</button>" : "");
        var at = upto();
        q("pqSteps").innerHTML = "<li class='" + (at === 0 ? "on" : "") + "' data-pqat='0'><span>Source</span></li>" + st.q.steps.map(function (s, i) { return "<li class='" + (at === i + 1 ? "on" : at < i + 1 ? "later" : "") + "' data-pqat='" + (i + 1) + "'><span>" + esc(describe(s)) + "</span><button type='button' data-pqdel='" + i + "' title='Remove this step'><i class='fa fa-times'></i></button></li>"; }).join("");
    }
    var TYPEICON = { number: "1.2", date: "📅", bool: "✓✗", text: "ABC", any: "ABC·123" };
    function grid(t) {
        if (!t.length) { q("pqGrid").innerHTML = "<div class='wb-pq-wait'>No rows.</div>"; status(t); return; }
        st.sel = st.sel.filter(function (n) { return t[0].indexOf(n) >= 0; });
        var show = t.slice(1, 201);
        q("pqGrid").innerHTML = "<table><thead><tr><th class='wb-pq-rn'></th>" + t[0].map(function (h, i) { var ty = typeOf(t, i); return "<th data-pqcol='" + esc(h) + "' class='" + (st.sel.indexOf(h) >= 0 ? "sel" : "") + "'><span class='wb-pq-ty t-" + ty + "'>" + TYPEICON[ty] + "</span>" + esc(h) + "<i class='fa fa-caret-down' data-pqmenu='" + esc(h) + "'></i></th>"; }).join("") + "</tr></thead><tbody>" +
            show.map(function (r, j) { return "<tr><td class='wb-pq-rn'>" + (j + 1) + "</td>" + r.map(function (v, i) { var e = typeof v === "string" && /^#[A-Z\/0!?]+$/.test(v); return "<td class='" + (st.sel.indexOf(t[0][i]) >= 0 ? "sel " : "") + (typeof v === "number" ? "n" : "") + (e ? " err" : "") + (v === "" || v == null ? " nul" : "") + "'>" + (v === "" || v == null ? "null" : esc(typeof v === "number" ? Math.round(v * 1e10) / 1e10 : v)) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>";
        status(t);
    }
    function status(t) { q("pqStatus").textContent = (t.length ? (t.length - 1).toLocaleString() + " rows · " + t[0].length + " columns" : "Empty") + (t.length > 201 ? " · showing the first 200" : "") + (st.sel.length ? " · selected: " + st.sel.join(", ") : " · click a column heading to select it (Ctrl for more)"); }
    function heads() { return st.shown && st.shown.length ? st.shown[0] : []; }

    function addStep(s) {
        var at = upto();
        st.q.steps.splice(at, 0, s);
        st.at = at + 1 >= st.q.steps.length ? null : at + 1;
        closeForm(); paint();
    }
    function need(n) { if (st.sel.length >= (n || 1)) return true; VK.toast(n > 1 ? "Select " + n + " or more columns first (Ctrl+click headings)." : "Click a column heading first.", "info"); return false; }

    // a small form bar above the grid for a step's settings
    function form(title, html, ok) {
        var f = q("pqForm"); f.hidden = false;
        f.innerHTML = "<b>" + esc(title) + "</b><div class='wb-pq-fields'>" + html + "</div><button type='button' class='vk-btn vk-btn-primary' data-pqok><i class='fa fa-check'></i> OK</button><button type='button' class='vk-btn vk-btn-light' data-pqno>Cancel</button>";
        f._ok = ok; var first = f.querySelector("input,select,textarea"); if (first) first.focus();
        f.onkeydown = function (e) { if (e.key === "Enter" && e.target.tagName !== "TEXTAREA") { e.preventDefault(); var b = f.querySelector("[data-pqok]"); if (b) b.click(); } };
    }
    function closeForm() { var f = q("pqForm"); if (f) { f.hidden = true; f.innerHTML = ""; f._ok = null; } }
    function fv(id) { var e = q(id); return e ? (e.type === "checkbox" ? e.checked : e.value) : ""; }
    function colSel(id, val, any) { return "<select id='" + id + "'>" + (any ? "<option value=''>" + any + "</option>" : "") + heads().map(function (h) { return "<option" + (h === val ? " selected" : "") + ">" + esc(h) + "</option>"; }).join("") + "</select>"; }
    function querySel(id) { return "<select id='" + id + "'>" + queries().filter(function (x) { return x.id !== st.q.id; }).map(function (x) { return "<option value='" + x.id + "'>" + esc(x.name) + "</option>"; }).join("") + "</select>"; }

    function stepUi(k) {
        if (!st.shown && k !== "source") { VK.toast("Get the data first.", "info"); return; }
        var c = st.sel[0];
        switch (k) {
            case "choose": case "remove": if (need()) addStep({ k: k, cols: st.sel.slice() }); return;
            case "trim": case "upper": case "lower": case "proper": if (need()) addStep({ k: k, cols: st.sel.slice() }); return;
            case "promote": case "transpose": case "blank": case "errors": addStep({ k: k }); return;
            case "dedupe": addStep({ k: "dedupe", cols: st.sel.slice() }); return;
            case "case": if (!need()) return; form("Change case", "<select id='pqF1'><option value='upper'>UPPER CASE</option><option value='lower'>lower case</option><option value='proper'>Capitalise Each Word</option></select>", function () { addStep({ k: fv("pqF1"), cols: st.sel.slice() }); }); return;
            case "rename": if (!need()) return; form("Rename " + c, "<input id='pqF1' value='" + esc(c) + "'/>", function () { var v = fv("pqF1").trim(); if (!v) return false; if (heads().indexOf(v) >= 0 && v !== c) { VK.toast("There's already a column called " + v + ".", "info"); return false; } st.sel = [v]; addStep({ k: "rename", col: c, to: v }); }); return;
            case "move": if (!need()) return; form("Move " + c, "<select id='pqF1'><option value='left'>One to the left</option><option value='right'>One to the right</option><option value='first'>To the start</option><option value='last'>To the end</option></select>", function () { addStep({ k: "move", col: c, to: fv("pqF1") }); }); return;
            case "type": if (!need()) return; form("Change type of " + st.sel.join(", "), "<select id='pqF1'><option value='number'>Decimal number</option><option value='whole'>Whole number</option><option value='text'>Text</option><option value='date'>Date</option><option value='bool'>True/False</option></select>", function () { addStep({ k: "type", cols: st.sel.slice(), to: fv("pqF1") }); }); return;
            case "split": if (!need()) return; form("Split " + c, "<label>By<select id='pqF1'><option value=','>Comma</option><option value='space'>Space</option><option value=';'>Semicolon</option><option value='-'>Dash</option><option value='/'>Slash</option><option value='tab'>Tab</option><option value='custom'>Other…</option></select></label><input id='pqF2' placeholder='Other mark' size='6'/><label>At<select id='pqF3'><option value='each'>Each one</option><option value='first'>The first only</option><option value='last'>The last only</option></select></label>", function () { var by = fv("pqF1") === "custom" ? fv("pqF2") : fv("pqF1"); if (!by) return false; addStep({ k: "split", col: c, by: by, mode: fv("pqF3") }); }); return;
            case "merge": if (!need(2)) return; form("Merge " + st.sel.join(" + "), "<label>Between<select id='pqF1'><option value=' '>Space</option><option value=''>Nothing</option><option value=', '>Comma</option><option value='-'>Dash</option><option value=' / '>Slash</option></select></label><label>New name<input id='pqF2' value='Merged'/></label>", function () { addStep({ k: "merge", cols: st.sel.slice(), sep: fv("pqF1"), to: fv("pqF2") || "Merged" }); st.sel = [fv("pqF2") || "Merged"]; }); return;
            case "filter": {
                var col = c || heads()[0], vals = {}, t = st.shown, i = t[0].indexOf(col); t.slice(1).forEach(function (r) { vals[String(r[i] == null ? "" : r[i])] = 1; });
                var keys = Object.keys(vals).sort(cmp).slice(0, 300);
                form("Filter rows", colSel("pqF1", col) + "<select id='pqF2'><option value='in'>is one of (tick below)</option><option value='='>equals</option><option value='<>'>doesn't equal</option><option value='>'>is greater than</option><option value='>='>is at least</option><option value='<'>is less than</option><option value='<='>is at most</option><option value='contains'>contains</option><option value='notcontains'>doesn't contain</option><option value='begins'>begins with</option><option value='ends'>ends with</option><option value='notblank'>isn't blank</option><option value='blank'>is blank</option></select><input id='pqF3' placeholder='Value'/>" +
                    "<div class='wb-pq-vals' id='pqVals'>" + keys.map(function (v) { return "<label><input type='checkbox' checked value='" + esc(v) + "'/> " + (v === "" ? "<i>(blank)</i>" : esc(v)) + "</label>"; }).join("") + "</div>",
                    function () { var op = fv("pqF2"), col2 = fv("pqF1"); if (op === "in") { var picked = [].map.call(q("pqForm").querySelectorAll("#pqVals input:checked"), function (x) { return x.value; }); addStep({ k: "filter", col: col2, op: "in", values: picked, value: picked.length + " values" }); } else addStep({ k: "filter", col: col2, op: op, value: fv("pqF3") }); });
                q("pqF1").addEventListener("change", function () { st.sel = [this.value]; closeForm(); stepUi("filter"); });
                return;
            }
            case "sort": form("Sort", colSel("pqF1", c) + "<select id='pqF2'><option value=''>A → Z, smallest first</option><option value='1'>Z → A, largest first</option></select>", function () { addStep({ k: "sort", col: fv("pqF1"), desc: !!fv("pqF2") }); }); return;
            case "top": case "skip": form(k === "top" ? "Keep the top rows" : "Remove the top rows", "<input id='pqF1' type='number' min='0' value='10'/>", function () { addStep({ k: k, n: +fv("pqF1") || 0 }); }); return;
            case "replace": if (!need()) return; form("Replace values in " + st.sel.join(", "), "<input id='pqF1' placeholder='Find'/><input id='pqF2' placeholder='Replace with'/><label class='wb-pq-chk'><input type='checkbox' id='pqF3'/> Whole cell only</label>", function () { addStep({ k: "replace", cols: st.sel.slice(), find: fv("pqF1"), with: fv("pqF2"), whole: !!fv("pqF3") }); }); return;
            case "fill": if (!need()) return; form("Fill " + st.sel.join(", "), "<select id='pqF1'><option value=''>Down (copy the value above into blanks)</option><option value='1'>Up</option></select>", function () { addStep({ k: "fill", cols: st.sel.slice(), up: !!fv("pqF1") }); }); return;
            case "round": if (!need()) return; form("Round " + st.sel.join(", "), "<label>Decimals<input id='pqF1' type='number' min='0' max='10' value='2'/></label>", function () { addStep({ k: "round", cols: st.sel.slice(), n: +fv("pqF1") || 0 }); }); return;
            case "unpivot": if (!need()) return; form("Unpivot " + st.sel.join(", "), "<p>The selected columns turn into two columns: their heading and their value.</p><input id='pqF1' value='Attribute'/><input id='pqF2' value='Value'/>", function () { addStep({ k: "unpivot", cols: st.sel.slice(), attr: fv("pqF1") || "Attribute", value: fv("pqF2") || "Value" }); }); return;
            case "group": {
                var by = st.sel.length ? st.sel.slice() : [heads()[0]];
                form("Group by " + by.join(", "), "<select id='pqF1'><option value='sum'>Sum</option><option value='count'>Count rows</option><option value='avg'>Average</option><option value='min'>Min</option><option value='max'>Max</option><option value='median'>Median</option><option value='distinct'>Count distinct</option><option value='list'>List the values</option></select><label>of" + colSel("pqF2", heads().filter(function (h) { return by.indexOf(h) < 0; })[0]) + "</label><label>Named<input id='pqF3' placeholder='e.g. Total sales'/></label>",
                    function () { var op = fv("pqF1"); addStep({ k: "group", by: by, aggs: [{ op: op, col: op === "count" ? null : fv("pqF2"), name: fv("pqF3") || null }] }); st.sel = by; });
                return;
            }
            case "custom": form("Custom column", "<label>Name<input id='pqF1' value='Custom'/></label><label class='wb-pq-wide'>Formula<input id='pqF2' placeholder='e.g. =[Price]*[Qty]  or  =IF([Amount]>1000,\"Big\",\"Small\")' spellcheck='false'/></label><div class='wb-pq-chips'>" + heads().map(function (h) { return "<button type='button' data-pqins='" + esc(h) + "'>" + esc(h) + "</button>"; }).join("") + "</div>", function () { if (!fv("pqF2")) return false; addStep({ k: "custom", name: fv("pqF1") || "Custom", expr: fv("pqF2") }); }); return;
            case "index": form("Index column", "<label>Name<input id='pqF1' value='Index'/></label><label>Start at<select id='pqF2'><option value='1'>1</option><option value='0'>0</option></select></label>", function () { addStep({ k: "index", name: fv("pqF1") || "Index", from: +fv("pqF2") }); }); return;
            case "append": if (queries().filter(function (x) { return x.id !== st.q.id; }).length === 0) { VK.toast("Make another query first, then append it here.", "info"); return; } form("Append the rows of", querySel("pqF1"), function () { addStep({ k: "append", query: fv("pqF1") }); }); return;
            case "join": if (queries().filter(function (x) { return x.id !== st.q.id; }).length === 0) { VK.toast("Make another query first, then merge it here.", "info"); return; }
                form("Merge with another query (look up matching rows)", "<label>This query's column" + colSel("pqF1", c) + "</label><label>Other query" + querySel("pqF2") + "</label><label>Its matching column<input id='pqF3' placeholder='Same name if empty'/></label><label>Keep<select id='pqF4'><option value='left'>All rows here (blank when no match)</option><option value='inner'>Only rows with a match</option></select></label>",
                    function () { addStep({ k: "join", key: fv("pqF1"), query: fv("pqF2"), key2: fv("pqF3") || null, kind: fv("pqF4") }); }); return;
            case "source": sourceUi(); return;
        }
    }

    function onClick(e) {
        var t = e.target, b;
        if ((b = t.closest("[data-pqs]"))) { stepUi(b.getAttribute("data-pqs")); return; }
        if (t.closest("[data-pqok]")) { var f = q("pqForm"), fn = f._ok; if (fn && fn() === false) return; if (!f.hidden && f._ok === fn) closeForm(); return; }
        if (t.closest("[data-pqno]")) { closeForm(); return; }
        if ((b = t.closest("[data-pqins]"))) { var box = q("pqF2"); if (box) { var v = box.value || "="; if (v.trim() === "") v = "="; box.value = v + "[" + b.getAttribute("data-pqins") + "]"; box.focus(); } return; }
        if ((b = t.closest("[data-pqmenu]"))) { e.stopPropagation(); st.sel = [b.getAttribute("data-pqmenu")]; grid(st.shown); colMenu(b); return; }
        if ((b = t.closest("th[data-pqcol]"))) { var n = b.getAttribute("data-pqcol"); if (e.ctrlKey || e.metaKey || e.shiftKey) { var i = st.sel.indexOf(n); if (i >= 0) st.sel.splice(i, 1); else st.sel.push(n); } else st.sel = st.sel.length === 1 && st.sel[0] === n ? [] : [n]; grid(st.shown); return; }
        if ((b = t.closest("[data-pqdel]"))) { e.stopPropagation(); var k = +b.getAttribute("data-pqdel"); st.q.steps.splice(k, 1); if (st.at != null && st.at > k) st.at--; if (st.at != null && st.at >= st.q.steps.length) st.at = null; paint(); return; }
        if ((b = t.closest("[data-pqat]"))) { var at = +b.getAttribute("data-pqat"); st.at = at >= st.q.steps.length ? null : at; closeForm(); paint(); return; }
        if ((b = t.closest("[data-pqq]"))) { var other = queries().filter(function (x) { return x.id === b.getAttribute("data-pqq"); })[0]; if (other && other.id !== st.q.id) { if (st.isNew || changed()) { VK.toast("Close and load this query first, or close it, before opening another.", "info"); return; } open(other, false); } return; }
        if ((b = t.closest("[data-pq]"))) {
            var a = b.getAttribute("data-pq");
            if (a === "cancel") dlg.close();
            else if (a === "reload") fetchData();
            else if (a === "source") sourceUi();
            else if (a === "load") finish();
        }
        if (!t.closest(".wb-pq-cmenu")) hideColMenu();
    }
    function changed() { var old = queries().filter(function (x) { return x.id === st.q.id; })[0]; return !old || JSON.stringify(normalize(JSON.parse(JSON.stringify(old)))) !== JSON.stringify(st.q); }
    var cmenu = null;
    function colMenu(anchor) {
        hideColMenu();
        cmenu = document.createElement("div"); cmenu.className = "wb-pq-cmenu";
        cmenu.innerHTML = [["sort", "sort-amount-asc", "Sort…"], ["filter", "filter", "Filter…"], ["rename", "pencil", "Rename…"], ["type", "font", "Change type…"], ["replace", "exchange", "Replace values…"], ["split", "scissors", "Split…"], ["fill", "arrow-down", "Fill down"], ["group", "object-group", "Group by…"], ["dedupe", "clone", "Remove duplicates"], ["choose", "columns", "Keep only this column"], ["remove", "times", "Remove column"]]
            .map(function (x) { return "<button type='button' data-pqs='" + x[0] + "'><i class='fa fa-" + x[1] + " fa-fw'></i> " + x[2] + "</button>"; }).join("");
        dlg.appendChild(cmenu);
        var r = anchor.getBoundingClientRect(), d = dlg.getBoundingClientRect();
        cmenu.style.left = Math.min(r.left - d.left - 120, d.width - 220) + "px"; cmenu.style.top = (r.bottom - d.top + 6) + "px";
        cmenu.addEventListener("click", function (e) { var b2 = e.target.closest("[data-pqs]"); if (!b2) return; var k = b2.getAttribute("data-pqs"); hideColMenu(); if (k === "fill") addStep({ k: "fill", cols: st.sel.slice() }); else stepUi(k); e.stopPropagation(); });
    }
    function hideColMenu() { if (cmenu && cmenu.parentNode) cmenu.parentNode.removeChild(cmenu); cmenu = null; }

    function finish() {
        var name = (q("pqName").value || "").trim() || "Query"; st.q.name = name;
        var list = queries(), at = list.map(function (x) { return x.id; }).indexOf(st.q.id);
        var save = JSON.parse(JSON.stringify(st.q)); delete save.src;
        if (!WB.mark()) return;
        if (at >= 0) list[at] = save; else list.push(save);
        result(save).then(function (rows) { var si = writeOut(save, rows); WB.commit(true); WB.goSheet(si); dlg.close(); VK.toast(name + " loaded: " + (rows.length - 1) + " rows.", "success"); },
            function (e) { WB.commit(true); VK.toast("Saved, but it couldn't load: " + e.message, "error"); });
    }

    // the source of the query being edited
    function sourceUi() {
        var s = st.q.source || {};
        var html = "";
        if (s.kind === "web") html = "<label class='wb-pq-wide'>Web address<input id='pqF1' value='" + esc(s.url || "") + "' placeholder='https://…'/></label><label>Read it as<select id='pqF2'>" + ["auto", "csv", "json", "html"].map(function (k) { return "<option value='" + k + "'" + ((s.format || "auto") === k ? " selected" : "") + ">" + { auto: "Find out", csv: "CSV / text", json: "JSON", html: "Web page table" }[k] + "</option>"; }).join("") + "</select></label>" +
            (s.tables && s.tables.length > 1 ? "<label>Table<select id='pqF3'>" + s.tables.map(function (n, i) { return "<option value='" + i + "'" + ((s.table || 0) === i ? " selected" : "") + ">" + esc(n) + "</option>"; }).join("") + "</select></label>" : "");
        else if (s.kind === "range") html = "<label>Sheet<select id='pqF1'>" + WB.book.sheets.map(function (x, i) { return "<option value='" + i + "'" + (i === s.si ? " selected" : "") + ">" + esc(x.name) + "</option>"; }).join("") + "</select></label><label>Range<input id='pqF2' value='" + esc(s.range || "") + "'/></label>";
        else if (s.kind === "book") html = "<label>Sheet<select id='pqF1'>" + (s.sheets || [s.sheet || ""]).map(function (n) { return "<option" + (n === s.sheet ? " selected" : "") + ">" + esc(n) + "</option>"; }).join("") + "</select></label><label>Range (empty = all used cells)<input id='pqF2' value='" + esc(s.range || "") + "'/></label>";
        else if (s.kind === "sql") { VK.toast("Pick a different SQL Server query from Data › Get data › From SQL Server.", "info"); return; }
        else return;
        form("Source", html, function () {
            if (s.kind === "web") { s.url = fv("pqF1").trim(); s.format = fv("pqF2"); if (q("pqF3")) s.table = +fv("pqF3"); }
            else if (s.kind === "range") { if (!E.parseRange(fv("pqF2"))) { VK.toast("Type a range such as A1:D50.", "info"); return false; } s.si = +fv("pqF1"); s.range = fv("pqF2").toUpperCase(); }
            else if (s.kind === "book") { s.sheet = fv("pqF1"); s.range = fv("pqF2").trim().toUpperCase() || null; }
            closeForm(); fetchData();
        });
    }

    // ================================================================ Get data
    function newQuery(source, name) { return { id: uid(), name: WB.uniqueQueryName ? WB.uniqueQueryName(name) : uniqueName(name), source: source, steps: [] }; }
    function uniqueName(n) { var names = queries().map(function (x) { return String(x.name).toLowerCase(); }), b = n, i = 2; while (names.indexOf(n.toLowerCase()) >= 0) n = b + " " + i++; return n; }
    on("transformData", function () {
        var g = WB.range(), a = WB.cur();
        if (g.r1 === g.r2 && g.c1 === g.c2 && WB.tableAt && WB.tableAt(a.c, a.r)) { var tb = WB.tableAt(a.c, a.r); g = E.parseRange(tb.range); }
        else if (g.r1 === g.r2 && g.c1 === g.c2) { var s = WB.sh(), c1 = a.c, c2 = a.c, r1 = a.r, r2 = a.r, has = function (c, r) { var x = s.cells[E.addr(c, r)]; return x && x.input !== ""; };
            while (c1 > 0 && has(c1 - 1, r1)) c1--; while (has(c2 + 1, r1)) c2++; while (r1 > 1 && has(c1, r1 - 1)) r1--; while (has(c1, r2 + 1)) r2++; g = { c1: c1, r1: r1, c2: c2, r2: r2 }; }
        if (g.r1 === g.r2) { VK.toast("Click inside a list that has a heading row first.", "info"); return; }
        open(newQuery({ kind: "range", si: WB.si, range: E.rangeStr(g) }, "Query"), true);
    });
    on("getWeb", function () {
        WB.panel("From the web", "globe", "<p class='vk-muted'>A link to a CSV or JSON file, or to a web page with a table. Our server fetches it, and fetches it again whenever you refresh. Addresses inside your own network can't be used.</p><label class='vk-field'>Web address<input id='gwUrl' placeholder='https://example.com/data.csv'/></label>", "Next", function () {
            var u = String(WB.fval("gwUrl")).trim(); if (!/^https?:\/\/\S+$/i.test(u)) { VK.toast("Type a full address starting with https://", "info"); return false; }
            var name = (u.split("?")[0].split("/").pop() || "Web data").replace(/\.[a-z0-9]+$/i, "") || "Web data";
            setTimeout(function () { open(newQuery({ kind: "web", url: u, format: "auto", table: 0 }, name), true); }, 60);
        }, "560px");
    });
    on("getBook", function () {
        get("/workbook/data/books").then(function (list) {
            list = (list || []).filter(function (d) { return d.id !== (window.VK && VK.docId); });
            if (!list.length) { VK.toast("There are no other workbooks yet.", "info"); return; }
            WB.panel("From another workbook", "file-excel-o", "<p class='vk-muted'>Use a sheet of another workbook you can open. Its formulas are worked out here, and refresh reads it again.</p><div class='wb-pq-books'>" + list.map(function (d) { return "<label><input type='radio' name='gbId' value='" + d.id + "' data-title='" + esc(d.title) + "'/> <b>" + esc(d.title) + "</b> <small>" + new Date(d.modified).toLocaleDateString() + "</small></label>"; }).join("") + "</div>", "Next", function () {
                var r = document.querySelector("input[name=gbId]:checked"); if (!r) { VK.toast("Pick a workbook.", "info"); return false; }
                var title = r.getAttribute("data-title"), id = r.value;
                setTimeout(function () { open(newQuery({ kind: "book", id: id, title: title, sheet: null, range: null }, title), true); }, 60);
            }, "560px");
        });
    });

    // ---- SQL Server
    var sqlInfo = null;
    function loadSql() { return get("/workbook/data/sqlsources").then(function (r) { sqlInfo = r; return r; }); }
    on("getSql", function () { loadSql().then(sqlPanel, function () { VK.toast("Couldn't read the SQL Server sources.", "error"); }); });
    function sqlPanel() {
        var r = sqlInfo, admin = r.admin, src = r.sources || [];
        var html = "<p class='vk-muted'>" + (admin ? "Sources are kept for your whole company. Passwords stay encrypted on the server and are never shown again. Queries can only read data; use a database login that can only read, to be extra safe." : "Your admin sets up SQL Server sources and the queries you can use.") + "</p>";
        if (!src.length) html += "<p><b>No SQL Server sources yet.</b>" + (admin ? " Add one below." : " Ask your admin to add one.") + "</p>";
        html += src.map(function (s) {
            return "<div class='wb-sqlsrc'><div class='wb-sqlsrc-h'><i class='fa fa-database'></i><b>" + esc(s.name) + "</b>" + (admin ? "<small>" + esc(s.server) + " · " + esc(s.database) + "</small><span><button type='button' class='vk-btn vk-btn-light' data-cmd='sqlTest' data-arg='" + s.id + "'>Test</button><button type='button' class='vk-btn vk-btn-light' data-cmd='sqlEdit' data-arg='" + s.id + "'><i class='fa fa-pencil'></i></button><button type='button' class='vk-btn vk-btn-light' data-cmd='sqlDel' data-arg='" + s.id + "'><i class='fa fa-trash-o'></i></button></span>" : "") + "</div>" +
                (s.queries.length ? s.queries.map(function (x) { return "<div class='wb-sqlq'><span><i class='fa fa-file-code-o'></i> " + esc(x.name) + "</span>" + (admin ? "<code>" + esc((x.sql || "").slice(0, 90)) + "</code>" : "") + "<button type='button' class='vk-btn vk-btn-primary' data-cmd='sqlUse' data-arg='" + s.id + "|" + x.id + "'>Use</button>" + (admin ? "<button type='button' class='vk-btn vk-btn-light' data-cmd='sqlQEdit' data-arg='" + s.id + "|" + x.id + "'><i class='fa fa-pencil'></i></button>" : "") + "</div>"; }).join("") : "<p class='vk-muted'>No saved queries yet.</p>") +
                (admin ? "<button type='button' class='vk-btn vk-btn-light' data-cmd='sqlQEdit' data-arg='" + s.id + "|'><i class='fa fa-plus'></i> New query</button>" : "") + "</div>";
        }).join("");
        if (admin) html += "<div class='wb-btnrow'><button type='button' class='vk-btn vk-btn-light' data-cmd='sqlEdit' data-arg=''><i class='fa fa-plus'></i> Add a SQL Server source</button></div>";
        WB.panel("From SQL Server", "database", html, null, null, "720px");
    }
    function srcById(id) { return (sqlInfo.sources || []).filter(function (s) { return s.id === id; })[0]; }
    on("sqlEdit", function (id) {
        var s = id ? srcById(id) : { name: "", server: "", database: "", user: "", encrypt: true, trustCert: false };
        WB.panel(id ? "Change SQL Server source" : "Add a SQL Server source", "database",
            "<div class='vk-two'><label class='vk-field'>Name<input id='ssName' value='" + esc(s.name) + "' placeholder='e.g. Sales database'/></label><label class='vk-field'>Server<input id='ssServer' value='" + esc(s.server || "") + "' placeholder='myserver.database.windows.net'/></label></div>" +
            "<div class='vk-two'><label class='vk-field'>Database<input id='ssDb' value='" + esc(s.database || "") + "'/></label><label class='vk-field'>Login (empty = Windows login of the server)<input id='ssUser' value='" + esc(s.user || "") + "' autocomplete='off'/></label></div>" +
            "<label class='vk-field'>Password" + (id ? " (leave empty to keep the saved one)" : "") + "<input id='ssPw' type='password' autocomplete='new-password'/></label>" +
            "<label class='wb-svchk'><input type='checkbox' id='ssEnc'" + (s.encrypt !== false ? " checked" : "") + "/> Encrypt the connection</label><label class='wb-svchk'><input type='checkbox' id='ssTrust'" + (s.trustCert ? " checked" : "") + "/> Trust the server's certificate (test servers only)</label>",
            "Save", function () {
                var body = { id: id || null, name: WB.fval("ssName"), server: WB.fval("ssServer"), database: WB.fval("ssDb"), user: WB.fval("ssUser"), password: WB.fval("ssPw"), encrypt: !!WB.fval("ssEnc"), trustCert: !!WB.fval("ssTrust") };
                post("/workbook/data/sqlsourcesave", body).then(function (r) { if (!r.ok) { VK.toast(r.error, "error"); return; } VK.toast("Saved.", "success"); loadSql().then(sqlPanel); });
                return false;
            }, "620px");
    });
    on("sqlDel", function (id) { var s = srcById(id); WB.confirm("Remove SQL Server source", "Remove " + (s ? s.name : "this source") + " and its saved queries? Workbooks that use it won't refresh any more.", "Remove", function () { fetch("/workbook/data/sqlsourcedelete?id=" + encodeURIComponent(id), { method: "POST", headers: { "RequestVerificationToken": token() } }).then(function (r) { return r.json(); }).then(function () { loadSql().then(sqlPanel); }); }); });
    on("sqlTest", function (id) { fetch("/workbook/data/sqltest?id=" + encodeURIComponent(id), { method: "POST", headers: { "RequestVerificationToken": token() } }).then(function (r) { return r.json(); }).then(function (r) { VK.toast(r.ok ? "Connected. SQL Server " + r.version + "." : "Couldn't connect: " + r.error, r.ok ? "success" : "error"); }); });
    on("sqlQEdit", function (arg) {
        var p = String(arg).split("|"), s = srcById(p[0]), x = p[1] ? s.queries.filter(function (y) { return y.id === p[1]; })[0] : { name: "", sql: "SELECT TOP 100 *\nFROM " };
        var body = WB.panel((p[1] ? "Change query" : "New query") + " · " + s.name, "file-code-o", "<label class='vk-field'>Name<input id='sqName' value='" + esc(x.name) + "' placeholder='e.g. Orders this year'/></label><label class='vk-field'>SQL (one SELECT)<textarea id='sqSql' rows='8' spellcheck='false' class='wb-sqltext'>" + esc(x.sql) + "</textarea></label><div class='wb-btnrow'><button type='button' class='vk-btn vk-btn-light' data-cmd='sqlTry'><i class='fa fa-play'></i> Try it</button></div><div id='sqPrev' class='wb-qprev'></div>", "Save", function () {
            post("/workbook/data/sqlquerysave", { sourceId: s.id, id: p[1] || null, name: WB.fval("sqName"), sql: WB.fval("sqSql") }).then(function (r) { if (!r.ok) { VK.toast(r.error, "error"); return; } VK.toast("Query saved.", "success"); loadSql().then(sqlPanel); });
            return false;
        }, "720px");
        body._src = s.id;
    });
    on("sqlTry", function () {
        var body = document.getElementById("wbxBody"), out = document.getElementById("sqPrev"); if (!body || !out) return;
        out.innerHTML = "<small><i class='fa fa-circle-o-notch fa-spin'></i> Running…</small>";
        post("/workbook/data/sql", { sourceId: body._src, sql: WB.fval("sqSql") }).then(function (r) {
            if (!r.ok) { out.innerHTML = "<small class='wb-pq-errtxt'>" + esc(r.error) + "</small>"; return; }
            out.innerHTML = "<table>" + r.rows.slice(0, 8).map(function (row, i) { return "<tr>" + row.map(function (v) { return (i ? "<td>" : "<th>") + esc(v) + (i ? "</td>" : "</th>"); }).join("") + "</tr>"; }).join("") + "</table><small>" + (r.total - 1) + " rows</small>";
        });
    });
    on("sqlUse", function (arg) {
        var p = String(arg).split("|"), s = srcById(p[0]), x = s.queries.filter(function (y) { return y.id === p[1]; })[0];
        WB.close("wbxDialog");
        setTimeout(function () { open(newQuery({ kind: "sql", sourceId: s.id, queryId: x.id, label: s.name + " · " + x.name }, x.name), true); }, 60);
    });

    // ================================================================ the Queries list and refresh
    on("queriesPane", function () {
        var qs = queries(); if (!qs.length) { VK.toast("No queries yet. Use Get data or Transform data to make one.", "info"); return; }
        WB.panel("Queries and connections", "database", qs.map(function (x, i) { normalize(x); return "<div class='wb-scn'><b>" + esc(x.name) + "</b><small>" + esc(sourceText(x.source)) + " · " + x.steps.length + " steps" + (x.lastRefresh ? " · refreshed " + new Date(x.lastRefresh).toLocaleString() : "") + "</small><span><button type='button' class='vk-btn vk-btn-light' data-cmd='queryRun' data-arg='" + i + "' title='Refresh'><i class='fa fa-refresh'></i></button><button type='button' class='vk-btn vk-btn-light' data-cmd='queryEdit' data-arg='" + i + "' title='Edit'><i class='fa fa-pencil'></i></button><button type='button' class='vk-btn vk-btn-light' data-cmd='queryDup' data-arg='" + i + "' title='Duplicate'><i class='fa fa-clone'></i></button><button type='button' class='vk-btn vk-btn-light' data-cmd='queryDel' data-arg='" + i + "' title='Delete'><i class='fa fa-trash-o'></i></button></span></div>"; }).join(""), null, null, "640px");
    });
    on("queryRun", function (i) { var x = queries()[+i]; if (x) refresh([x]); });
    on("queryEdit", function (i) { var x = queries()[+i]; if (!x) return; WB.close("wbxDialog"); setTimeout(function () { open(x, false); }, 60); });
    on("queryDup", function (i) { var x = queries()[+i]; if (!x || !WB.mark()) return; var c = JSON.parse(JSON.stringify(x)); c.id = uid(); c.name = uniqueName(x.name + " copy"); c.out = null; queries().push(c); WB.commit(true); VK.handlers.queriesPane(); });
    on("queryDel", function (i) { var x = queries()[+i]; if (!x) return; WB.confirm("Delete query", "Delete " + x.name + "? Its sheet stays, but won't refresh any more.", "Delete", function () { if (!WB.mark()) return; queries().splice(+i, 1); WB.book.sheets.forEach(function (s) { if (s.queryId === x.id) delete s.queryId; }); WB.commit(true); }); });
    on("queryRefreshAll", function () { var qs = queries(); if (!qs.length) { VK.toast("No queries yet.", "info"); return; } refresh(qs); });
    on("queryNew", function (k) { ({ web: "getWeb", book: "getBook", sql: "getSql", range: "transformData" })[k] && VK.handlers[({ web: "getWeb", book: "getBook", sql: "getSql", range: "transformData" })[k]](); });
})();
