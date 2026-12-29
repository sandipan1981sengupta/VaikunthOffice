/* Vaikunth Desk · Smart tools: opens files of the six apps and turns them into lines with the place where each line stands,
   so a value can be shown and also put right in the same place. Also reads PDFs (pdf.js) and scans (Tesseract). ES5. */
(function () {
    "use strict";
    var S = window.VKSmart, VK = window.VK || {};
    var APPS = S.apps = { pages: "Akshara Pages", slides: "Vishwaroopa Slides", workbook: "Hrishikesha Workbook", reader: "Shashwat Reader", planner: "Dhruva Planner", canvas: "Ananta Canvas" };

    // ================================================================ HTML → lines, each letter knowing where it came from
    var ENT = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: "\u00A0", rupee: "₹", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", middot: "·", bull: "•", copy: "©", reg: "®" };
    var BLOCK = /^(p|div|h[1-6]|li|ul|ol|table|thead|tbody|tfoot|tr|td|th|blockquote|section|article|header|footer|figure|figcaption|pre|br|hr|dl|dt|dd)$/i;
    /** [{ text, map (letter → place in the html), head }]; table cells get their row's first cell and column's title as head. */
    S.htmlLines = function (html) {
        html = String(html || ""); var out = [], cur = null, i = 0, n = html.length, table = null, skip = 0;
        function open() { cur = { text: "", map: [], tag: "" }; if (table && table.cell) { cur.t = table; cur.row = table.r; cur.col = table.c; } }
        function close() { if (cur && /\S/.test(cur.text)) out.push(cur); cur = null; }
        function put(ch, at, len) { if (skip) return; if (!cur) open(); for (var k = 0; k < ch.length; k++) { cur.text += ch.charAt(k); cur.map.push([at, at + len]); } }
        while (i < n) {
            var c = html.charAt(i);
            if (c === "<") {
                if (html.substr(i, 4) === "<!--") { var e = html.indexOf("-->", i); i = e < 0 ? n : e + 3; continue; }
                var m = /^<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/.exec(html.slice(i, i + 200000)); if (!m) { put(c, i, 1); i++; continue; }
                var tag = m[2].toLowerCase(), end = m[1] === "/";
                if (/^(script|style|svg|math)$/.test(tag) && !/\/$/.test(m[3])) skip = Math.max(0, skip + (end ? -1 : 1));
                if (tag === "del" || tag === "ins" && /data-gone/.test(m[3])) skip = Math.max(0, skip + (end ? -1 : 1));
                if (BLOCK.test(tag)) {
                    close();
                    if (tag === "table") { if (!end) table = { up: table, r: -1, c: -1, cell: false, cells: [], letterhead: /pg-letterhead/.test(m[3]) }; else if (table) table = table.up; }
                    else if (tag === "tr" && !end && table) { table.r++; table.c = -1; table.cells[table.r] = []; }
                    else if ((tag === "td" || tag === "th") && table) { table.cell = !end; if (!end) { table.c++; var sp = /colspan=["']?(\d+)/i.exec(m[3]); table.span = sp ? +sp[1] : 1; } else table.c += (table.span || 1) - 1; }
                }
                i += m[0].length; continue;
            }
            if (c === "&") { var x = /^&(#x[\da-f]+|#\d+|\w+);/i.exec(html.slice(i, i + 12)); if (x) { var s = x[1].charAt(0) === "#" ? String.fromCharCode(x[1].charAt(1).toLowerCase() === "x" ? parseInt(x[1].slice(2), 16) : +x[1].slice(1)) : ENT[x[1]] || " "; put(s, i, x[0].length); i += x[0].length; continue; } }
            put(/[\n\r\t]/.test(c) ? " " : c, i, 1); i++;
        }
        close();
        out.forEach(function (l) { if (l.t && l.t.cells[l.row]) { var cs = l.t.cells[l.row]; cs[l.col] = (cs[l.col] ? cs[l.col] + " " : "") + l.text.trim(); } });
        out.forEach(function (l) {
            if (!l.t) return; if (l.t.letterhead) { l.skip = true; return; }
            var own = (l.t.cells[l.row] || [])[0] || "", top = (l.t.cells[0] || [])[l.col] || "", h = [];
            if (l.row > 0 && top && !S.values(top).length) h.push(top); if (l.col > 0 && own && !S.values(own).some(function (v) { return v.kind !== "num" && v.kind !== "year"; })) h.push(own); l.head = h.join(" · "); l.cell = true;
        });
        return out;
    };

    // ================================================================ each app's file → { lines: [{ text, head, place, path, map, html }] }
    function plain(path, text, place, head, more) { var l = { text: String(text), path: path, place: place, head: head || "" }, k; for (k in more || {}) l[k] = more[k]; return l; }
    function fromHtml(list, html, path, place, head) { S.htmlLines(html).forEach(function (l, i) { if (l.skip) return; list.push({ text: l.text, map: l.map, html: true, path: path, place: typeof place === "function" ? place(l, i) : place, head: l.head || head || "" }); }); }
    S.readPages = function (d) {
        var out = [], h = "", n = 0; S.htmlLines(d.html).forEach(function (l) { if (l.skip) return; n++; if (/^\s*\S.{0,70}$/.test(l.text) && !S.values(l.text).length && !l.cell) h = l.text.trim(); out.push({ text: l.text, map: l.map, html: true, path: ["html"], place: h && h !== l.text.trim() ? "Under “" + h.slice(0, 50) + "”" : "Paragraph " + n, head: l.head || "" }); });
        if (d.header) fromHtml(out, d.header, ["header"], "Header"); if (d.footer) fromHtml(out, d.footer, ["footer"], "Footer"); return out;
    };
    S.readSlides = function (d) {
        var out = []; (d.slides || []).forEach(function (s, i) {
            var t = ""; (s.boxes || []).forEach(function (b) { if (!t && /title/.test(b.role || "") && b.html) t = S.htmlLines(b.html).map(function (l) { return l.text; }).join(" ").trim(); });
            (s.boxes || []).forEach(function (b, k) {
                if (b.html) fromHtml(out, b.html, ["slides", i, "boxes", k, "html"], "Slide " + (i + 1));
                if (b.chart && b.chart.series) b.chart.series.forEach(function (r, q) { (r.values || []).forEach(function (v, z) { out.push(plain(["slides", i, "boxes", k, "chart", "series", q, "values", z], String(v), "Slide " + (i + 1) + ", chart", [b.chart.title || t, r.name, (b.chart.labels || [])[z]].filter(Boolean).join(" · "), { whole: "number" })); }); });
            });
            if (s.notes) fromHtml(out, s.notes, ["slides", i, "notes"], "Slide " + (i + 1) + ", notes");
        }); return out;
    };
    S.readPlanner = function (d, title) {
        var out = [], LOOK = "Dates come from the plan, so change this one in Dhruva Planner.";
        function date(v, place, head) { if (v) out.push(plain(null, String(v).slice(0, 10), place, head, { why: LOOK })); }
        date(d.start, "The project", title + " start"); date(d.end, "The project", title + " end");
        if (d.description) out.push(plain(["description"], d.description, "The project"));
        (d.tasks || []).forEach(function (t, i) { var p = "Task " + (t.key || i + 1); if (t.milestone) date(t.due || t.start, p, t.title); else { date(t.start, p, t.title + " start"); date(t.due, p, t.title + " end"); } out.push(plain(["tasks", i, "title"], t.title, p, "", { name: true })); if (t.fee != null) out.push(plain(["tasks", i, "fee"], String(t.fee), p, t.title + " fee", { whole: "number", money: true })); if (t.notes) out.push(plain(["tasks", i, "notes"], t.notes, p)); });
        return out;
    };
    S.readCanvas = function (d) {
        var out = []; (d.pages || []).forEach(function (p, i) { (p.shapes || []).forEach(function (s, k) { if (typeof s.text === "string" && s.text) out.push(plain(["pages", i, "shapes", k, "text"], s.text, p.name || "Page " + (i + 1))); }); (p.lines || []).forEach(function (s, k) { if (typeof s.text === "string" && s.text) out.push(plain(["pages", i, "lines", k, "text"], s.text, p.name || "Page " + (i + 1))); }); }); return out;
    };
    var MONEYF = /^(currency|accounting)$/, MONEYH = /\b(amount|cost|price|value|total|fee|charges?|budget|salary|rent|tax|gst|paid|balance|revenue|sales|profit|expense|rupees|rs|inr)\b|₹/i;
    /** Every figure of a workbook with the words it belongs to: the text to its left and the title above it. Formulas are worked out. */
    S.readWorkbook = function (d, note) {
        var E = window.WBE, out = [], names = d.names || {}, sheets = d.sheets || [], left = 9000;
        if (!E) return out;
        var old = E.host; E.host = { cell: function (si, a) { var s = sheets[si]; return s && s.cells ? s.cells[a] : undefined; }, sheetIndex: function (n) { for (var i = 0; i < sheets.length; i++) if (String(sheets[i].name).toLowerCase() === String(n).toLowerCase()) return i; return -1; }, name: function (n) { for (var k in names) if (k.toLowerCase() === String(n).toLowerCase()) return names[k]; return null; }, sheetCount: function () { return sheets.length; } }; E.clear();
        try {
            sheets.forEach(function (s, si) {
                if (s.bigId && note) note("“" + s.name + "” is a very big sheet and was not read.");
                var rows = {}, addrs = Object.keys(s.cells || {});
                addrs.forEach(function (a) { var c = s.cells[a], p = E.parseAddr(a); if (!c || c.input == null || c.input === "" || !p) return; (rows[p.r] || (rows[p.r] = [])).push({ c: p.c, r: p.r, a: a, cell: c }); });
                var above = {}, rn = Object.keys(rows).map(Number).sort(function (x, y) { return x - y; }), last = -9;
                rn.forEach(function (r) {
                    var row = rows[r].sort(function (x, y) { return x.c - y.c; }), text = "", title = {}, nums = 0;
                    if (r - last > 1) above = {}; last = r;     // an empty row ends a table
                    row.forEach(function (x) {
                        var f = String(x.cell.input), v; try { v = E.value(si, x.a); } catch (e) { v = null; } x.v = v; x.f = f.charAt(0) === "="; if (v && v.rows) x.v = v = v.rows[0][0];
                        x.lit = !x.f && E.literal ? E.literal(f) : null; x.isDate = typeof v === "number" && (/^(date|longdate)$/.test(x.cell.format || "") || x.lit && /date/.test(x.lit.kind || "") || x.cell.code && /[dy]/i.test(x.cell.code) && !/[#0]/.test(x.cell.code));
                    });
                    row.forEach(function (x) {
                        var v = x.v, words = typeof v === "string" && /[A-Za-z\u0900-\u0DFF]/.test(v);
                        if (words) { if (!text) text = v; title[x.c] = v; if (left > 0) out.push(plain(x.f ? null : ["sheets", si, "cells", x.a, "input"], v, s.name + "!" + x.a, S.values(v).length && text !== v ? text : "", x.f ? { why: "This cell is a formula." } : { name: true })); return; }
                        if (typeof v !== "number" || !isFinite(v) || left-- <= 0) return; nums++;
                        var top = above[x.c] || "", h = [top, text].filter(Boolean).join(" · "), pct = x.cell.format === "percent" || x.lit && x.lit.kind === "percent"; if (!h) return;
                        var kind = x.isDate ? "date" : pct ? "pct" : MONEYF.test(x.cell.format || "") || x.lit && /currency|money/.test(x.lit.kind || "") || MONEYH.test(top || text) ? "money" : "num", locked = s.protected && x.cell.unlocked !== true;
                        out.push({ text: "", head: h, place: s.name + "!" + x.a, path: x.f || locked ? null : ["sheets", si, "cells", x.a, "input"], why: x.f ? "This is a formula, so it is worked out by the sheet." : locked ? "This sheet is protected." : "", value: { kind: kind, val: kind === "date" ? Math.floor(v) - 25569 : kind === "pct" ? Math.round(v * 1e8) / 1e6 : v, prec: 0, formula: x.f, input: String(x.cell.input) }, list: false });
                    });
                    if (!nums) row.forEach(function (x) { if (title[x.c]) above[x.c] = title[x.c]; });
                });
            });
        } finally { E.clear(); E.host = old; }
        if (left <= 0 && note) note("Only the first 9,000 figures of this workbook were read."); return out;
    };

    /** file: { id, app, title, content } → facts with their place, and the names in it. */
    S.factsOfFile = function (file, n, note) {
        var d, lines = [], facts = [], names = []; try { d = typeof file.content === "string" ? JSON.parse(file.content || "{}") : file.content; } catch (e) { d = {}; }
        if (file.app === "pages") lines = S.readPages(d); else if (file.app === "slides") lines = S.readSlides(d); else if (file.app === "planner") lines = S.readPlanner(d, file.title); else if (file.app === "canvas") lines = S.readCanvas(d); else if (file.app === "workbook") lines = S.readWorkbook(d, note); else lines = file.lines || [];
        lines.forEach(function (l) {
            var ctx = { file: file.id, app: file.app, title: file.title, place: l.place, n: n, path: l.path, map: l.map, html: l.html, why: l.why || (l.path ? "" : file.app === "reader" ? "A PDF can't be changed here. Correct the file it was made from." : ""), whole: l.whole };
            if (l.value) { var v = l.value, f = { kind: v.kind, val: v.val, prec: v.prec, raw: v.kind === "date" ? S.dmy(v.val) : v.kind === "money" ? S.rs(v.val) : v.kind === "pct" ? S.inr(v.val) + "%" : S.inr(v.val), keys: S.uniq(S.words(l.head)), unit: "", label: l.head, formula: v.formula, input: v.input, cell: true, line: l.head }, k; for (k in ctx) f[k] = ctx[k]; facts.push(f); return; }
            ctx.head = l.head; var got = S.factsOf(l.text, ctx); if (l.whole === "number") got.forEach(function (f) { if (l.money) f.kind = "money"; f.keys = S.uniq(S.words(l.head)); f.label = l.head; }); facts = facts.concat(got);
            S.namesOf(l.text).forEach(function (m) { var f = { kind: "name", val: m.raw, raw: m.raw, s: m.s, e: m.e, line: l.text, label: m.raw }, k; for (k in ctx) if (k !== "head") f[k] = ctx[k]; names.push(f); });
        });
        return { facts: facts, names: names, lines: lines };
    };

    // ================================================================ putting a value right
    function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
    /** What a fact would say with the value of another one. */
    S.textFor = function (f, right) {
        if (f.kind === "name" || typeof right.val === "string") return right.raw;
        if (f.cell) { if (f.kind === "date") return S.writeLike({ kind: "date", raw: f.input && S.values(f.input).length ? f.input : S.dmy(right.val) }, right.val); if (f.kind === "pct" && /%/.test(f.input)) return right.val + "%"; if (f.kind === "pct") return String(Math.round(right.val * 1e6) / 1e8); return String(right.val); }
        if (f.whole === "number") return String(right.val);
        if (right.kind === "month" || f.kind === "month") return right.raw;
        return S.writeLike(f.v, right.val);
    };
    /** Puts the changes into a file's content (an object). list: [{ f, text }]. Answers how many were put in. A place that has changed is left alone. */
    S.applyFixes = function (content, list) {
        var done = 0, by = {};
        list.forEach(function (x) { if (!x.f.path) return; var k = JSON.stringify(x.f.path); (by[k] || (by[k] = [])).push(x); });
        Object.keys(by).forEach(function (k) {
            var path = JSON.parse(k), o = content, i; for (i = 0; i < path.length - 1; i++) { o = o && o[path[i]]; } var key = path[path.length - 1]; if (o == null || o[key] == null) return;
            if (by[k][0].f.cell) { if (String(o[key]) === by[k][0].f.input) { o[key] = by[k][0].text; done++; } return; }
            if (by[k][0].f.whole === "number") { o[key] = parseFloat(by[k][0].text); done++; return; }
            var s = String(o[key]), jobs = by[k].map(function (x) { var f = x.f, a = f.html ? f.map[f.s][0] : f.s, b = f.html ? f.map[f.e - 1][1] : f.e; return { a: a, b: b, f: f, text: f.html ? esc(x.text) : x.text }; }).sort(function (x, y) { return y.a - x.a; });
            jobs.forEach(function (j) {
                var was = s.slice(j.a, j.b); if (j.f.html) { if (S.htmlLines(was).map(function (l) { return l.text; }).join("").replace(/\s/g, "") !== j.f.raw.replace(/\s/g, "")) return; }
                else if (was !== j.f.raw) return;
                // a value written over several tags ("<b>₹11</b>.8 lakh") keeps its first tags
                if (j.f.html && /</.test(was)) { var tags = (was.match(/<[^>]+>/g) || []).join(""); s = s.slice(0, j.a) + j.text + tags + s.slice(j.b); } else s = s.slice(0, j.a) + j.text + s.slice(j.b); done++;
            }); o[key] = s;
        });
        return done;
    };

    /** Tables in a document whose last row says Total: does the column really add up? */
    S.sums = function (file) {
        var d, out = []; if (file.app !== "pages" && file.app !== "slides") return out; try { d = JSON.parse(file.content || "{}"); } catch (e) { return out; }
        function check(html, path, place) {
            var ts = [], ls = S.htmlLines(html); ls.forEach(function (l) { if (l.t && !l.t.letterhead && ts.indexOf(l.t) < 0) ts.push(l.t); });
            ts.forEach(function (t) {
                var last = -1, i; for (i = 2; i < t.cells.length; i++) if (/^\s*(grand\s+)?total\s*:?\s*$|^\s*(कुल|एकूण|মোট|மொத்தம்|మొత్తం|ಒಟ್ಟು|ആകെ|કુલ)\s*:?\s*$/i.test((t.cells[i] || [])[0] || "")) { last = i; break; } if (last < 0) return;
                for (var c = 1; c < (t.cells[last] || []).length; c++) {
                    var v = S.values(t.cells[last][c] || "")[0]; if (!v || typeof v.val !== "number" || !/^(money|num)$/.test(v.kind)) continue; var sum = 0, n = 0, bad = false, prec = v.prec;
                    for (i = 1; i < last; i++) { var x = S.values((t.cells[i] || [])[c] || ""); if (!x.length) continue; if (/sub\s*-?\s*total/i.test(t.cells[i][0] || "") || x.length > 1 || !/^(money|num)$/.test(x[0].kind)) { bad = true; break; } sum += x[0].val; n++; prec += x[0].prec; }
                    if (bad || n < 2 || Math.abs(sum - v.val) <= prec + 1) continue;
                    var line = ls.filter(function (l) { return l.t === t && l.row === last && l.col === c; })[0]; if (!line) continue; var lv = S.values(line.text)[0]; if (!lv) continue;
                    out.push({ title: file.title, app: file.app, file: file.id, place: place, col: (t.cells[0] || [])[c] || "Total", says: v.raw, val: sum, f: { kind: lv.kind, raw: lv.raw, v: lv, s: lv.s, e: lv.e, map: line.map, html: true, path: path, val: lv.val, file: file.id, place: place } });
                }
            });
        }
        if (file.app === "pages") check(d.html, ["html"], "Table"); else (d.slides || []).forEach(function (s, i) { (s.boxes || []).forEach(function (b, k) { if (b.html && /<table/i.test(b.html)) check(b.html, ["slides", i, "boxes", k, "html"], "Slide " + (i + 1)); }); });
        return out;
    };

    // ================================================================ PDFs and pictures → lines
    var LIB = "/_content/Vaikunth.ShashvataReader/lib/", worker = null, idle = 0;
    function pdfjs() { return window.pdfjsLib ? Promise.resolve(window.pdfjsLib) : VK.loadScript(LIB + "pdfjs/pdf.min.js").then(function () { window.pdfjsLib.GlobalWorkerOptions.workerSrc = LIB + "pdfjs/pdf.worker.min.js"; return window.pdfjsLib; }); }
    function tess(lang) {
        clearTimeout(idle); lang = lang || "eng"; if (worker && worker.lang === lang) return worker.p; if (worker) worker.p.then(function (w) { w.terminate(); });
        var p = (window.Tesseract ? Promise.resolve() : VK.loadScript(LIB + "tesseract/tesseract.min.js")).then(function () { var B = location.origin + LIB + "tesseract/"; return window.Tesseract.createWorker(lang, 1, { workerPath: B + "worker.min.js", corePath: B, langPath: B + "lang", gzip: true }); });
        worker = { lang: lang, p: p }; p.then(null, function () { worker = null; }); return p;
    }
    S.freeOcr = function () { clearTimeout(idle); idle = setTimeout(function () { if (worker) { worker.p.then(function (w) { w.terminate(); }); worker = null; } }, 20000); };
    /** Words with their places → lines in reading order: [{ text, fs, items: [{ str, x, w }], y }] */
    S.join = function (items) {
        var lines = []; items.slice().sort(function (a, b) { return a.y - b.y || a.x - b.x; }).forEach(function (it) { var l = lines[lines.length - 1]; if (l && Math.abs(l.y - it.y) < Math.max(l.fs, it.fs) * 0.45) { l.items.push(it); l.fs = Math.max(l.fs, it.fs); } else lines.push({ y: it.y, fs: it.fs, items: [it] }); });
        lines.forEach(function (l) { var t = "", end = null; l.items.sort(function (a, b) { return a.x - b.x; }); l.items.forEach(function (it) { if (end != null) { var gap = it.x - end; t += gap > l.fs * 1.6 ? "   " : gap > l.fs * 0.12 && !/\s$/.test(t) ? " " : ""; } t += it.str; end = it.x + it.w; }); l.text = t.replace(/\s+$/, ""); }); return lines;
    };
    S.ocr = function (canvas, scale, lang) {
        return tess(lang).then(function (w) { return w.recognize(canvas, {}, { text: true, blocks: true }); }).then(function (r) {
            var it = []; (r.data.blocks || []).forEach(function (b) { b.paragraphs.forEach(function (p) { p.lines.forEach(function (l) { l.words.forEach(function (x) { if (x.confidence > 25 && x.text) it.push({ str: x.text, x: x.bbox.x0 / scale, w: (x.bbox.x1 - x.bbox.x0) / scale, y: l.bbox.y1 / scale, fs: (l.bbox.y1 - l.bbox.y0) / scale }); }); }); }); }); S.freeOcr(); return it;
        });
    };
    function shrink(src, w, h, max) { var k = Math.min(1, max / Math.max(w, h)), up = Math.max(w, h) < 1500 ? 1500 / Math.max(w, h) : k, c = document.createElement("canvas"); c.width = Math.round(w * up); c.height = Math.round(h * up); var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height); return c; }
    /** source: File, bytes or { url }. o: { max pages, lang, onPage(n, of), stop() } → { pages: [{ n, lines, scan }], count } */
    S.readPdf = function (source, o) {
        o = o || {};
        return Promise.all([pdfjs(), source.url ? null : source.arrayBuffer ? source.arrayBuffer() : source]).then(function (r) {
            var task = r[0].getDocument(source.url ? { url: source.url, disableAutoFetch: true } : { data: new Uint8Array(r[1]) });
            return task.promise.then(function (pdf) {
                var pages = [], last = Math.min(pdf.numPages, o.max || 400), scans = 0;
                function step(n) {
                    if (n > last || o.stop && o.stop()) { pdf.destroy(); return { pages: pages, count: pdf.numPages, scans: scans }; } if (o.onPage) o.onPage(n, last);
                    return pdf.getPage(n).then(function (page) {
                        var vp = page.getViewport({ scale: 1 });
                        return page.getTextContent().then(function (tc) {
                            var it = []; tc.items.forEach(function (x) { if (!x.str || !/\S/.test(x.str)) return; var t = r[0].Util.transform(vp.transform, x.transform), h = Math.sqrt(t[2] * t[2] + t[3] * t[3]) || 10; if (Math.abs(t[1]) < 0.02 * h && t[0] > 0) it.push({ str: x.str, x: t[4], y: t[5], w: x.width, fs: h }); });
                            if (it.length > 4 || o.noScan) return it; scans++; if (scans > (o.maxScans || 60)) return it;
                            var c = document.createElement("canvas"), v = page.getViewport({ scale: 2.6 }); c.width = v.width; c.height = v.height; return page.render({ canvasContext: c.getContext("2d"), viewport: v }).promise.then(function () { return S.ocr(c, 2.6, o.lang); });
                        }).then(function (it) { pages.push({ n: n, lines: S.join(it) }); page.cleanup(); });
                    }).then(function () { return step(n + 1); });
                }
                return step(1);
            });
        });
    };
    S.readPicture = function (file, o) {
        return new Promise(function (ok, no) { var u = URL.createObjectURL(file), im = new Image(); im.onload = function () { URL.revokeObjectURL(u); ok(im); }; im.onerror = function () { URL.revokeObjectURL(u); no(new Error("This picture can't be opened.")); }; im.src = u; }).then(function (im) { var c = shrink(im, im.naturalWidth, im.naturalHeight, 2600); return S.ocr(c, 1, o && o.lang); }).then(function (it) { return { pages: [{ n: 1, lines: S.join(it), scan: true }], count: 1, scans: 1 }; });
    };

    // ================================================================ the person's files on the server
    function token() { var t = document.querySelector('input[name="__RequestVerificationToken"]'); return t ? t.value : ""; }
    S.post = function (url, body) { return fetch(url, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "Accept": "application/json", "RequestVerificationToken": token() }, body: JSON.stringify(body) }).then(function (r) { if (!r.ok) throw new Error("The server said " + r.status + "."); return r.json(); }); };
    S.get = function (url) { return fetch(url, { credentials: "same-origin", headers: { "Accept": "application/json" } }).then(function (r) { if (r.status === 404) throw new Error("This file isn't there any more, or it isn't shared with you."); if (!r.ok) throw new Error("The server said " + r.status + "."); return r.json(); }); };
    S.openFile = function (id) { return S.get("/suite/content/" + id).then(function (d) { d.app = d.app.toLowerCase(); return d; }); };
    /** A new file of an app, with the company's brand kit on it. change(content) puts the work in and gives it back. */
    S.makeFile = function (app, title, change) {
        var body = new FormData(); body.append("title", String(title).slice(0, 190)); body.append("__RequestVerificationToken", token());
        return fetch("/" + app + "/editor/create", { method: "POST", body: body, credentials: "same-origin" }).then(function (r) { if (r.redirected) throw new Error((APPS[app] || "This app") + " isn't in your company's plan."); if (!r.ok) throw new Error("The server said " + r.status + "."); return r.json(); }).then(function (m) {
            if (!m.ok) throw new Error(m.error); return S.openFile(m.id).then(function (d) { var c = change(JSON.parse(d.content || "{}")); return S.post("/" + app + "/editor/save", { documentId: m.id, title: title, content: JSON.stringify(c) }); }).then(function (s) { if (!s.ok) throw new Error(s.error); return { id: m.id, url: m.url, title: title, app: app }; });
        });
    };
    /** Text of a Reader file's PDF. */
    S.readerLines = function (d, o) {
        var c = JSON.parse(d.content || "{}"), src; if (c.pdf) { var b = atob(c.pdf.replace(/^data:[^,]*,/, "")), a = new Uint8Array(b.length), i; for (i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); src = a; } else if (c.file) src = { url: "/reader/pdf/file?id=" + d.id + "&v=" + encodeURIComponent(c.file) }; else return Promise.reject(new Error("This Reader file has no PDF in it."));
        return S.readPdf(src, o);
    };
    S.pdfLines = function (r) { var out = []; r.pages.forEach(function (p) { p.lines.forEach(function (l) { out.push(plain(null, l.text, "Page " + p.n)); }); }); return out; };

    // ================================================================ small helpers to make sheets
    S.sheet = function (name, heads, rows, o) {
        o = o || {}; var cells = {}, L = function (i) { var s = "", n = i + 1; while (n > 0) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; }, w = {}, top = o.top || 1, tall = heads.some(function (h) { return h.wrap; });
        heads.forEach(function (h, i) { cells[L(i) + top] = { input: h.t, bold: true, fill: "#1E2060", color: "#FFFFFF", format: "text", wrap: true, valign: "middle" }; w[i] = h.w || 130; });
        rows.forEach(function (r, i) { r.forEach(function (v, k) { if (v == null || v === "") return; var c = typeof v === "object" ? v : { input: v }; var q = { input: String(c.input) }, f = c.format || heads[k].f; if (f) q.format = f; if (heads[k].wrap) q.wrap = true; if (tall) q.valign = "top"; if (f === "number" || f === "currency") q.decimals = heads[k].dec == null ? 2 : heads[k].dec; ["bold", "fill", "color", "align", "link", "wrap"].forEach(function (x) { if (c[x]) q[x] = c[x]; }); cells[L(k) + (top + 1 + i)] = q; }); });
        return { name: name, rows: Math.max(100, rows.length + top + 40), cols: Math.max(26, heads.length + 4), cells: cells, colW: w, rowH: {}, hiddenRows: [], hiddenCols: [], merges: [], freezeRows: top, freezeCols: 0, gridlines: true, headings: true, comments: {}, tables: [], charts: [], images: [], rules: o.rules || [], validations: o.validations || [], filter: rows.length ? "A" + top + ":" + L(heads.length - 1) + (top + rows.length) : null, filterOut: {} };
    };
    S.col = function (i) { return String.fromCharCode(65 + i); };
})();
