/* Hrishikesha Workbook · runs on the server only (Reports.cs, through Jint): works the sheet out with workbook-engine.js and
   returns it as an HTML table for an email. An answer that starts with "!" is a reason why it couldn't. ES5. */
function printSheet(content, formsJson, sheetName, range) {
    "use strict";
    var E = window.WBE, d = JSON.parse(content), MAXR = 500, MAXC = 30, i;
    var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    function norm(s) { ["cells", "colW", "filterOut"].forEach(function (k) { s[k] = s[k] || {}; }); ["merges", "hiddenRows", "hiddenCols"].forEach(function (k) { s[k] = s[k] || []; }); s.rows = s.rows || 100; s.cols = s.cols || 26; return s; }
    var book = { sheets: (d.sheets || []).map(norm), names: d.names || {}, meta: d.meta || {} };
    JSON.parse(formsJson).forEach(function (f) { window.WBForms.merge(book, f.form, f.answers, function (n) { return norm({ name: n }); }); });
    E.host = {
        sheetCount: function () { return book.sheets.length; },
        cell: function (si, a) { var s = book.sheets[si]; return s && s.cells[a]; },
        sheetIndex: function (n) { n = String(n).toLowerCase(); for (var i = 0; i < book.sheets.length; i++) if (book.sheets[i].name.toLowerCase() === n) return i; return -1; },
        name: function (n) { for (var k in book.names) if (k.toLowerCase() === String(n).toLowerCase()) return book.names[k]; return null; }
    };
    E.clear();
    var si = E.host.sheetIndex(sheetName); if (si < 0) return "!The sheet “" + sheetName + "” isn't in the workbook any more.";
    var s = book.sheets[si], g = range ? E.parseRange(range.toUpperCase()) : null;
    if (!g) {
        g = { c1: 1e9, r1: 1e9, c2: -1, r2: -1 };
        for (var k in s.cells) { var c0 = s.cells[k]; if (!c0 || c0.input === "" || c0.input == null) continue; var p = E.parseAddr(k); if (!p) continue; if (p.c < g.c1) g.c1 = p.c; if (p.c > g.c2) g.c2 = p.c; if (p.r < g.r1) g.r1 = p.r; if (p.r > g.r2) g.r2 = p.r; }
        if (g.c2 < 0) return "!The sheet is empty.";
    }
    var cut = g.r2 - g.r1 + 1 > MAXR || g.c2 - g.c1 + 1 > MAXC; g.r2 = Math.min(g.r2, g.r1 + MAXR - 1); g.c2 = Math.min(g.c2, g.c1 + MAXC - 1);
    function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    function inr(v, d) { var x = Math.abs(v).toFixed(d).split("."), a = x[0], tail = a.slice(-3), h = a.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ","); return (v < 0 ? "-" : "") + (h ? h + "," : "") + tail + (x[1] ? "." + x[1] : ""); }
    function kind(c) { if (!c) return null; if (c.format) return c.format; return c.input && c.input.charAt(0) !== "=" ? E.literal(c.input).kind || null : null; }
    function show(v, c) {
        if (E.isErr(v)) return v.e; if (typeof v === "boolean") return v ? "TRUE" : "FALSE"; if (v && typeof v === "object") return ""; if (typeof v !== "number") return v == null ? "" : String(v);
        var f = kind(c), d = c && c.decimals != null ? c.decimals : null, x, t;
        if (f === "number" || f === "comma") return inr(v, d == null ? 2 : d);
        if (f === "currency") return (v < 0 ? "-₹" : "₹") + inr(Math.abs(v), d == null ? 0 : d); if (f === "accounting") return v < 0 ? "₹ (" + inr(-v, d == null ? 2 : d) + ")" : "₹ " + inr(v, d == null ? 2 : d);
        if (f === "percent") return (v * 100).toFixed(d == null ? 1 : d) + "%";
        if (f === "date" || f === "longdate" || f === "datetime") { x = E.fromSerial(v); t = Math.round((v % 1) * 86400); return x.d + " " + MON[x.m - 1] + " " + x.y + (f === "datetime" ? " " + pad(Math.floor(t / 3600)) + ":" + pad(Math.floor(t / 60) % 60) : ""); }
        if (f === "time") { t = Math.round((v % 1) * 86400); x = Math.floor(t / 3600); return (x % 12 || 12) + ":" + pad(Math.floor(t / 60) % 60) + (x < 12 ? " AM" : " PM"); }
        if (d != null) return v.toFixed(d); return String(Math.round(v * 1e9) / 1e9);
    }
    var spans = {}, skip = {};
    s.merges.forEach(function (m) { var q = E.parseRange(m); if (!q) return; spans[E.addr(q.c1, q.r1)] = q; for (var y = q.r1; y <= q.r2; y++) for (var x = q.c1; x <= q.c2; x++) if (y !== q.r1 || x !== q.c1) skip[E.addr(x, y)] = 1; });
    var fr = s.filter && E.parseRange(s.filter), html = "<table style=\"border-collapse:collapse;font:14px Arial,sans-serif;color:#222\">";
    function color(c) { return /^#[0-9a-fA-F]{3,8}$/.test(c || "") ? c : ""; }
    for (var r = g.r1; r <= g.r2; r++) {
        if (s.hiddenRows.indexOf(r) >= 0) continue;
        if (fr && r > fr.r1 && r <= fr.r2) { var out = false; for (var fc in s.filterOut) { var fa = E.addr(+fc, r); if (s.filterOut[fc].indexOf(show(E.value(si, fa), s.cells[fa])) >= 0) out = true; } if (out) continue; }
        html += "<tr>";
        for (var c = g.c1; c <= g.c2; c++) {
            var a = E.addr(c, r); if (skip[a] || s.hiddenCols.indexOf(c) >= 0) continue;
            var cl = s.cells[a], v = E.value(si, a), sp = spans[a], num = typeof v === "number" && !(cl && cl.format === "text"), st = "border:1px solid #D5D9E4;padding:6px 10px;text-align:" + (cl && /^(left|center|right)$/.test(cl.align) ? cl.align : num ? "right" : "left");
            if (cl && cl.bold) st += ";font-weight:bold"; if (cl && color(cl.fill)) st += ";background:" + cl.fill; if (cl && color(cl.color)) st += ";color:" + cl.color;
            html += "<td style=\"" + st + "\"" + (sp ? (sp.c2 > sp.c1 ? " colspan=\"" + (Math.min(sp.c2, g.c2) - sp.c1 + 1) + "\"" : "") + (sp.r2 > sp.r1 ? " rowspan=\"" + (Math.min(sp.r2, g.r2) - sp.r1 + 1) + "\"" : "") : "") + ">" + esc(show(v, cl)).replace(/\n/g, "<br>") + "</td>";
        }
        html += "</tr>";
    }
    return html + "</table>" + (cut ? "<p>Only the first " + MAXR + " rows and " + MAXC + " columns are shown. Open the workbook for the rest.</p>" : "");
}
