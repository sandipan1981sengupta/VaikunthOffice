/* Shashwat Reader · the thinking part of Summary, on this computer. It runs as a worker (started by reader-gist.js), so the page
   never waits for it, also with thousands of pages. Nothing leaves the computer from here.
   In:  { do: "page", n, w, h, items: [[text, x, baseline, width, size, font], ...] } for every page, then { do: "finish", outline }
        { do: "deeper", from, to, max }, { do: "ask", q }, { do: "parts", size }, { do: "text", from, to, max }, { do: "reset" }
   Out: { done: <the same word>, id, ... }
   How: lines are put in reading order (columns too), running headers and page numbers are dropped, chapters come from the PDF's
   own contents or from its headings, and sentences are weighed by the words that matter most in their part. ES5. */
(function (root) {
    "use strict";

    // ================================================================ words
    var STOP = {};
    ("a an the and or but nor of to in on at by for from with without into onto upon over under between among through during before after above below up down out off as is are was were be been being am do does did done has have had having will would shall should can could may might must not no yes if then than that this these those there here it its itself he him his she her hers they them their theirs we us our ours you your yours i me my mine who whom whose which what when where why how all any both each few more most other others some such only own same so too very just also again further once ever never about against because until while per via etc eg ie vs one two three first second said within however therefore thus hence whether either neither every another much many since still yet even like using used use based given made make " +
        "hereinafter hereby herein hereof hereto thereof therein thereto thereunder aforesaid called said namely " +
        "new page pages chapter section figure table fig " +
        "का की के को से में पर और है हैं था थे थी हो होता होती होते कि यह वह ये वे इस उस इन उन एक जो तो ही भी ने तक लिए साथ कर करने किया किए गया गई गए या नहीं अपने जा रहा रही रहे द्वारा तथा एवं इसके उसके जब अब कुछ बहुत ka ki ke ko se mein hai hain aur par bhi").split(/\s+/).forEach(function (w) { STOP[w] = 1; });
    // letters of English, European, Greek, Cyrillic, Arabic script and all Indian scripts, with their vowel signs
    var L = "A-Za-z\\u00C0-\\u024F\\u0370-\\u03FF\\u0400-\\u052F\\u0600-\\u06FF\\u0900-\\u0963\\u0970-\\u0DFF";
    var WORD = new RegExp("[" + L + "][" + L + "\\u200c\\u200d'’]*", "g"), LETTER = new RegExp("[" + L + "]", "g"), INDIC = /[\u0600-\u06FF\u0900-\u0DFF]/;
    function stem(w) {
        if (w.length < 4 || INDIC.test(w)) return w;
        w = w.replace(/['’]s?$/, "");
        if (/ies$/.test(w) && w.length > 4) return w.slice(0, -3) + "y";
        if (/(ss|sh|ch|x|z)es$/.test(w)) return w.slice(0, -2);
        if (/[^su]s$/.test(w)) w = w.slice(0, -1);
        if (/[aeiouy].*(ing|ed)$/.test(w) && w.length > 4 && !/eed$/.test(w)) { w = w.replace(/(ing|ed)$/, ""); if (/([bdgmnprt])\1$/.test(w)) w = w.slice(0, -1); }
        return w.length > 4 ? w.replace(/e$/, "") : w;
    }
    function words(t) { var m = t.toLowerCase().match(WORD) || [], o = [], i; for (i = 0; i < m.length; i++) if (m[i].length > 1 && !has(STOP, m[i])) o.push(stem(m[i])); return o; }
    function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
    function letters(t) { return (t.match(LETTER) || []).length; }
    function squash(s) { return s.replace(/\s+/g, " ").trim(); }
    function norm(s) { return s.toLowerCase().replace(/\d+/g, "#").replace(/[^a-z#\u0370-\u0DFF]+/g, " ").trim(); }

    // ================================================================ one page: lines in reading order
    /** A line: { t, x, r (right), y (baseline), s (size), f (font), tab (a table row) } */
    function pageLines(items, w) {
        // letters of symbol fonts (icons, bullets) have no meaning as text
        items.forEach(function (i) { if (/[\uE000-\uF8FF\u0000-\u0008\uFFFD]/.test(i[0])) i[0] = i[0].replace(/[\uE000-\uF8FF\u0000-\u0008\uFFFD]/g, ""); });
        var list = items.filter(function (i) { return i[0] && /\S/.test(i[0]); }).sort(function (a, b) { return a[2] - b[2] || a[1] - b[1]; }), rows = [], segs = [];
        list.forEach(function (it) {
            var r = rows[rows.length - 1];
            if (r && Math.abs(r.y - it[2]) < Math.max(r.s, it[4]) * 0.45) { r.items.push(it); r.s = Math.max(r.s, it[4]); } else rows.push({ y: it[2], s: it[4], items: [it] });
        });
        rows.forEach(function (r, ri) {
            r.items.sort(function (a, b) { return a[1] - b[1]; });
            var cur = null;
            r.items.forEach(function (it) {
                var gap = cur ? it[1] - cur.r : 0;
                if (cur && gap < Math.max(cur.s, it[4]) * 1.7) {
                    // Indian letters: a sign without a width of its own, or a half letter, is never the end of a word
                    if (gap > it[4] * 0.16 && !(cur.w0 && gap < it[4] * 1.2) && !/[\u094D\u09CD\u0A4D\u0ACD\u0B4D\u0C4D\u0CCD]$/.test(cur.t) && !/\s$/.test(cur.t) && !/^\s/.test(it[0])) cur.t += " ";
                    cur.t += it[0]; cur.w0 = !it[3] && INDIC.test(it[0]); cur.r = Math.max(cur.r, it[1] + it[3]); cur.n[it[5]] = (cur.n[it[5]] || 0) + it[0].length; cur.s2[Math.round(it[4] * 2) / 2] = (cur.s2[Math.round(it[4] * 2) / 2] || 0) + it[0].length;
                } else { cur = { t: it[0], x: it[1], r: it[1] + it[3], y: r.y, s: it[4], row: ri, w0: !it[3] && INDIC.test(it[0]), n: {}, s2: {} }; cur.n[it[5]] = it[0].length; cur.s2[Math.round(it[4] * 2) / 2] = it[0].length; segs.push(cur); }
            });
        });
        segs.forEach(function (s) { s.t = squash(s.t); s.f = most(s.n); s.s = +most(s.s2); });
        var cut = gutter(segs, w), out = [];
        if (cut) {
            // two columns: what crosses the middle keeps its place, between it the left column comes before the right one
            var left = [], right = [], flush = function () { out = out.concat(rowJoin(left), rowJoin(right)); left = []; right = []; };
            segs.forEach(function (s) { if (s.x < cut - 4 && s.r > cut + 4) { flush(); out.push(line(s)); } else (s.x + s.r < cut * 2 ? left : right).push(s); });
            flush();
        } else out = rowJoin(segs);
        return out;
    }
    function most(o) { var b = "", n = -1, k; for (k in o) if (o[k] > n) { n = o[k]; b = k; } return b; }
    function line(s) { return { t: s.t, x: s.x, r: s.r, y: s.y, s: s.s, f: s.f, tab: false }; }
    function rowJoin(segs) {
        var out = [], i = 0, per = {};
        segs.forEach(function (s) { per[s.row] = (per[s.row] || 0) + 1; });
        while (i < segs.length) {
            var j = i + 1; while (j < segs.length && segs[j].row === segs[i].row) j++;
            var g = segs.slice(i, j), l = line(g[0]);
            if (g.length > 1) {
                // "1.   Payment terms" is a number and its words, not a table
                var mark = g.length === 2 && /^\(?[\divxlcIVXLC•▪●◦\-–*a-zA-Z]{1,5}[.)]?$/.test(g[0].t);
                // wide gaps in one line only (a button drawn in a sentence, stretched words) are not a table either
                var wide = 0, k; for (k = 1; k < g.length; k++) wide = Math.max(wide, g[k].x - g[k - 1].r);
                var lone = !mark && wide < g[0].s * 3.6 && !(per[g[0].row - 1] > 1) && !(per[g[0].row + 1] > 1);
                if (lone) mark = true;
                l.t = g.map(function (s) { return s.t; }).join(mark ? " " : " | "); l.r = g[g.length - 1].r; l.tab = !mark; l.s = Math.max.apply(null, g.map(function (s) { return s.s; })); if (mark && !lone) l.f = g[1].f;
            }
            out.push(l); i = j;
        }
        return out;
    }
    /** Where the empty strip between two columns is, or 0. */
    function gutter(segs, w) {
        if (segs.length < 16) return 0;
        var best = 0, bestCross = 1e9, c;
        for (c = w * 0.38; c <= w * 0.62; c += w * 0.01) {
            var cross = 0, l = 0, r = 0;
            segs.forEach(function (s) { if (s.x < c && s.r > c) cross++; else if (s.r <= c) l += s.t.length; else r += s.t.length; });
            var all = l + r || 1;
            if (l / all > 0.22 && r / all > 0.22 && cross < bestCross - 0.5 && cross <= segs.length * 0.16) { bestCross = cross; best = c; }
        }
        if (!best) return 0;
        // columns of prose have long lines on both sides; a table has short pieces
        var long = [0, 0], cnt = [0, 0];
        segs.forEach(function (s) { if (s.x < best && s.r > best) return; var k = s.r <= best ? 0 : 1; cnt[k] += s.t.length; if (s.r - s.x > w * 0.24) long[k] += s.t.length; });
        return long[0] > cnt[0] * 0.55 && long[1] > cnt[1] * 0.55 ? best : 0;
    }

    /** Some PDFs don't say which letters their shapes are: the page looks right but its text is signs like #$%. */
    function garbled(items) {
        var t = items.map(function (i) { return i[0]; }).join("").replace(/\s+/g, ""), odd = (t.match(/[\u0000-\u001F!"#$%&'()*+,\-./:;<=>?@\[\\\]^_`{|}~\u007F-\u00BF\uE000-\uF8FF\uFFFD]/g) || []).length;
        return t.length > 60 && odd > t.length * 0.42 && letters(t) < t.length * 0.45;
    }

    /** Indian language PDFs often lose some vowel signs: the PDF doesn't say what those shapes are. */
    function holes(items) {
        var t = items.map(function (i) { return i[0]; }).join(""), n = (t.match(/[\u0000-\u0008\uE000-\uF8FF\uFFFD]/g) || []).length;
        return n > 3 && INDIC.test(t) && n > letters(t) * 0.015;
    }

    // ================================================================ the whole PDF
    var P, D, HOLES;
    function reset() { HOLES = 0; P = []; D = null; }
    reset();

    function finish(outline) {
        P.sort(function (a, b) { return a.n - b.n; });
        dropRunning(); var body = bodyStyle();
        var lines = [], pageAt = {};
        P.forEach(function (p) { pageAt[p.n] = lines.length; p.lines.forEach(function (l) { l.p = p.n; l.w = p.w; lines.push(l); }); });
        var chars = 0, empty = 0, bad = 0;
        P.forEach(function (p) { var n = 0; p.lines.forEach(function (l) { n += letters(l.t); }); chars += n; if (p.bad) bad++; else if (n < 12) empty++; });
        D = { lines: lines, body: body, pages: P.length, empty: empty, bad: bad, letters: chars, paras: [], sents: [], df: {}, chapters: [], pageAt: pageAt, last: P.length ? P[P.length - 1].n : 0 };
        findHeads(); makeChapters(outline || []); makeText(); weigh();
        P = [];
        return overview();
    }
    /** Running headers, footers and page numbers: the same words (numbers aside) at the top or bottom of many pages. */
    function dropRunning() {
        var seen = {}, need = P.length < 4 ? 99 : Math.max(3, Math.min(8, Math.round(P.length * 0.2)));
        function edge(p, l) { return l.y < p.h * 0.11 || l.y > p.h * 0.9; }
        P.forEach(function (p) { var here = {}; p.lines.forEach(function (l) { if (edge(p, l)) { var k = norm(l.t); if (!has(here, k)) { here[k] = 1; seen[k] = (seen[k] || 0) + 1; } } }); });
        P.forEach(function (p) { p.lines = p.lines.filter(function (l) { return !edge(p, l) || !(/^[\s\-–|]*(page\s*)?[\divxlc]+(\s*(of|\/)\s*\d+)?[\s\-–|]*$/i.test(l.t) || seen[norm(l.t)] >= need); }); });
    }
    function bodyStyle() {
        var s = {}, f = {};
        P.forEach(function (p) { p.lines.forEach(function (l) { if (l.tab) return; s[l.s] = (s[l.s] || 0) + l.t.length; f[l.f] = (f[l.f] || 0) + l.t.length; }); });
        return { s: +most(s) || 10, f: most(f) };
    }

    var KEYHEAD = /^(chapter|part|unit|lesson|module|book|article|section|schedule|annexure|annex|appendix|clause|title|volume|अध्याय|भाग|खंड|खण्ड|अनुसूची|परिशिष्ट|धारा)\s*[-–:.]?\s*(\d{1,3}|[ivxlc]{1,7}|[a-h]|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|[०-९]{1,3})\b/i;
    var NUMHEAD = /^(\d{1,2}(?:\.\d{1,2}){0,3})[.):]?\s+(\S.*)$/;
    var LIST = /^\s*([•▪●◦‣■□➢✓\-–*]|\(?\d{1,3}[.)]|\(?[a-zA-Z][.)]|\(?[ivx]{1,4}[.)])\s+/;
    /** Headings: h.k = how strong (1 the strongest), h.kind = key | size | num | font. */
    function findHeads() {
        var a = D.lines, b = D.body, sizes = {}, i;
        var toc = {}, tail = {}, cnt = {};
        a.forEach(function (l) { cnt[l.p] = (cnt[l.p] || 0) + 1; if (/(\.{3,}|\s|\|)\s*\d{1,4}$/.test(l.t) && !/[.]\s*\d{4}$/.test(l.t)) tail[l.p] = (tail[l.p] || 0) + 1; });
        for (i in tail) if (tail[i] >= 5 && tail[i] > cnt[i] * 0.45) toc[i] = 1;
        D.toc = toc;
        for (i = 0; i < a.length; i++) {
            var l = a[i], t = l.t, prev = a[i - 1], next = a[i + 1];
            if (l.tab || toc[l.p] || t.length < 3 || t.length > 120 || letters(t) < 3 || /^[a-z]/.test(t) || /^(fig(ure)?|table)\b\.?\s*\d/i.test(t) || /[,;]$/.test(t) || /@|[∗*†‡#+$]{1,2}(,|$)/.test(t) || t.split(",").length > 4) continue;
            var big = l.s >= b.s * 1.16, key = KEYHEAD.test(t) && t.length < 100, num = NUMHEAD.exec(t), other = l.f !== b.f;
            var above = !prev || prev.p !== l.p ? 99 : (l.y - prev.y) / l.s, below = !next || next.p !== l.p ? 99 : (next.y - l.y) / l.s;
            var alone = above > 1.45 || above < 0, ends = /[.!?।]$/.test(t) && !num;
            // a line of the text that only starts like a heading ("Section 5 of the Act says") goes on in the next line
            var runsOn = next && next.p === l.p && next.s === l.s && next.f === l.f && below > 0 && below < 1.45 && l.r > l.w * 0.72;
            if (big && !(t.length > 90 && ends)) l.h = { kind: "size", s: l.s };
            else if (key && !ends && !runsOn && (alone || other)) l.h = { kind: "key", s: l.s };
            else if (num && num[2].length < 90 && !/[.;]$/.test(num[2]) && /^[A-Z\u0900-\u0DFF]/.test(num[2]) && !runsOn && (other || alone && t.length < 60 && !(next && NUMHEAD.test(next.t) && below < 1.6) && !(prev && NUMHEAD.test(prev.t) && above < 1.6))) l.h = { kind: "num", s: l.s, d: num[1].split(".").length };
            else if (other && alone && !ends && t.length < 80 && !LIST.test(t) && !runsOn && !/:$/.test(t) && below < 6) l.h = { kind: "font", s: l.s };
            if (l.h) { if (key) l.h.key = 1; if (num) l.h.d = l.h.d || num[1].split(".").length; if (big) sizes[l.s] = (sizes[l.s] || 0) + 1; }
        }
        // a heading over two or three lines, and "CHAPTER 3" with its name below, are one heading
        for (i = 0; i < a.length; i++) {
            var h = a[i]; if (!h.h || h.gone) continue; h.title = h.t;
            for (var j = i + 1; j < Math.min(a.length, i + 4); j++) {
                var m = a[j]; if (m.p !== h.p || !m.h || m.title || NUMHEAD.test(m.t) || KEYHEAD.test(m.t)) break;
                var bare = KEYHEAD.test(h.title) && h.title.length < 20;
                if (!(bare && m.y - h.y < Math.max(m.s, h.s) * 5) && !(m.s === h.s && m.f === h.f && m.y - a[j - 1].y < h.s * 1.7)) break;
                h.title = (bare ? h.title.replace(/[\s:.–-]+$/, "") + ": " : h.title + " ") + m.t; m.gone = true; h.h.s = Math.max(h.h.s, m.h.s); h.h.kind = h.h.kind === "font" && m.h.kind === "size" ? "size" : h.h.kind;
            }
        }
        D.sizes = Object.keys(sizes).map(Number).sort(function (x, y) { return y - x; });
    }
    function tidyTitle(t) {
        // some programs write a title twice over itself ("99ConvertConvert"), or its number without a space
        t = squash(t.replace(/\.{3,}\s*\d*$/, "")); t = t.replace(/^(\d{1,3})\1(.{3,})\2$/, "$1 $2").replace(/^(.{4,})\1$/, "$1").replace(/^(\d{1,3})([A-Z][a-z])/, "$1 $2");
        if (t.length > 12 && t === t.toUpperCase() && !INDIC.test(t)) t = t.toLowerCase().replace(/(^|[\s(\-:“"])([a-z])/g, function (x, a, b) { return a + b.toUpperCase(); }).replace(/\b(Of|And|The|In|To|For|On|By|With|A|An)\b(?!$)/g, function (x, a, at) { return at ? x.toLowerCase() : x; }).replace(/\b(I{2,3}|I?V|V?I{1,3}|I?X)\b/gi, function (x) { return x.toUpperCase(); }); return t.length > 110 ? t.slice(0, 107) + "…" : t; }

    function makeChapters(outline) {
        var a = D.lines, heads = [], n = a.length, i, src = "headings", marks = null;
        if (!n) return;
        var out = outline.filter(function (o) { return o.page && o.title && /\S/.test(o.title); });
        if (out.length) {
            for (var depth = 0; depth < 4 && !marks; depth++) {
                var lv = out.filter(function (o) { return o.depth <= depth; });
                if (lv.length >= 3 && (lv.length <= 80 || depth === 0)) marks = lv.map(function (o) { return { at: find(o), title: o.title, depth: o.depth }; });
            }
            if (marks) { marks = tidyMarks(marks); src = "contents"; if (marks.length < 3) marks = null; }
        }
        for (i = 0; i < n; i++) if (a[i].h && !a[i].gone) heads.push({ at: i, title: a[i].title, h: a[i].h });
        if (!marks) {
            var tries = [heads.filter(function (x) { return x.h.key && /^(chapter|part|unit|lesson|module|अध्याय|भाग)/i.test(x.title); })];
            D.sizes.slice(0, 5).forEach(function (s) { tries.push(heads.filter(function (x) { return x.h.s >= s - 0.01; })); });
            tries.push(heads.filter(function (x) { return x.h.key; }), heads.filter(function (x) { return x.h.d === 1; }), heads.filter(function (x) { return x.h.kind === "font" || x.h.kind === "size"; }));
            var best = 0;
            tries.forEach(function (g) {
                g = tidyMarks(g.map(function (x) { return { at: x.at, title: x.title }; }));
                if (g.length < 2 || g.length > Math.max(12, Math.min(70, D.pages * 1.5))) return;
                // good chapters: enough of them, and none that holds nearly everything
                var top = 0; g.forEach(function (m, k) { top = Math.max(top, (k + 1 < g.length ? g[k + 1].at : n) - m.at); }); top = Math.max(top, g[0].at) / n;
                var score = (g.length >= 3 ? 1 : 0.6) * (1 - Math.max(0, top - 0.34)) * (g.length > 40 ? 0.8 : 1);
                if (score > best + 0.12) { best = score; marks = g; }
            });
            if (best < 0.45) marks = null;
        }
        if (!marks) {
            // no headings: even parts
            src = "pages"; marks = [];
            var step = D.pages <= 4 ? D.pages : D.pages <= 20 ? 4 : D.pages <= 80 ? 8 : D.pages <= 300 ? 20 : Math.ceil(D.pages / 24), last = -99;
            for (i = 0; i < n; i++) if (a[i].p - last >= step) { last = a[i].p; marks.push({ at: i, title: "", page: a[i].p }); }
            if (marks.length > 1 && D.last - marks[marks.length - 1].page + 1 < step / 2) marks.pop();
        }
        if (marks[0].at > 0) { var pre = 0; for (i = 0; i < marks[0].at; i++) if (!D.toc[a[i].p]) pre += a[i].t.length; if (pre > 700) marks.unshift({ at: 0, title: "Beginning", own: 1 }); }
        D.chapters = marks.map(function (m, k) {
            var to = k + 1 < marks.length ? marks[k + 1].at : n, c = { id: k, from: m.at, to: to, title: m.own ? m.title : tidyTitle(m.title), own: m.own, subs: [] };
            c.p1 = a[m.at].p; c.p2 = a[Math.max(m.at, to - 1)].p;
            var inside = tidyMarks(heads.filter(function (x) { return x.at > m.at && x.at < to; }).map(function (x) { return { at: x.at, title: x.title, h: x.h }; }));
            // too many small headings: keep the bigger ones
            if (inside.length > 24) { var top = inside.map(function (x) { return x.h.s; }).sort(function (x, y) { return y - x; })[12]; var kept = inside.filter(function (x) { return x.h.s >= top; }); inside = kept.length >= 2 && kept.length <= 40 ? kept : inside.filter(function (x, q) { return q % Math.ceil(inside.length / 24) === 0; }); }
            inside.forEach(function (x, q) { var e = q + 1 < inside.length ? inside[q + 1].at : to; c.subs.push({ from: x.at, to: e, title: tidyTitle(x.title), p1: a[x.at].p, p2: a[e - 1].p }); });
            return c;
        });
        D.how = src;
        function find(o) {
            var at = has(D.pageAt, o.page) ? D.pageAt[o.page] : -1, want = norm(o.title), k;
            if (at < 0) { for (k = 0; k < n; k++) if (a[k].p >= o.page) return k; return n - 1; }
            for (k = at; k < n && a[k].p === o.page; k++) { var g = norm(a[k].title || a[k].t); if (g.length > 2 && (want.indexOf(g) >= 0 && g.length > want.length * 0.5 || g.indexOf(want) >= 0)) return k; }
            return Math.min(at, n - 1);
        }
    }
    function tidyMarks(m) {
        m = m.slice().sort(function (x, y) { return x.at - y.at || (x.depth || 0) - (y.depth || 0); }); var o = [];
        m.forEach(function (x) { var l = o[o.length - 1]; if (l && (x.at === l.at || norm(x.title) === norm(l.title))) return; o.push(x); });
        return o;
    }

    // ================================================================ paragraphs and sentences
    var ABBR = /(?:^|[\s("“])(?:mr|mrs|ms|dr|prof|shri|smt|sri|km|st|rs|re|no|nos|vs|v|etc|e\.g|i\.e|viz|cf|al|fig|figs|sec|secs|art|arts|cl|ch|para|paras|pg|pp|p|vol|vols|ed|eds|co|corp|inc|ltd|pvt|m\/s|dept|govt|approx|addl|asst|jr|sr|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec|u\.s|u\.k|a\.m|p\.m|ph\.d|hon|gen|col|capt|lt|rev|est|max|min|tel|ext|[a-z])\.$/i;
    function split(t) {
        var out = [], re = /([.!?।॥]+["”’)\]]*)(\s+|$)/g, m, from = 0;
        while ((m = re.exec(t))) {
            var end = m.index + m[1].length, s = t.slice(from, end), next = t.slice(re.lastIndex, re.lastIndex + 2);
            if (/^\./.test(m[1]) && (ABBR.test(s) || /^[a-z,;]/.test(next) || /^\s*\(?[\divx]{1,4}\.$/i.test(s))) continue;
            out.push(squash(s)); from = re.lastIndex;
        }
        if (from < t.length) out.push(squash(t.slice(from)));
        return out.filter(Boolean);
    }
    function makeText() {
        var a = D.lines, par = null, ci = 0, c = D.chapters, i;
        function close() { if (par && letters(par.t) > 2) { D.paras.push(par); } par = null; }
        for (i = 0; i < a.length; i++) {
            while (ci + 1 < c.length && i >= c[ci + 1].from) { close(); ci++; }
            var l = a[i], prev = a[i - 1];
            if (l.h) { close(); continue; }
            if (D.toc[l.p]) { close(); continue; }
            if (l.tab) { if (!par || !par.tab) { close(); par = { t: l.t, p: l.p, at: i, c: ci, tab: true }; } else { par.t += "\n" + l.t; if (par.t.length > 1500) close(); } continue; }
            var same = par && !par.tab && prev && !LIST.test(l.t) && Math.abs(prev.s - l.s) < 1.3;
            if (same) {
                var done = /[.!?।:]["”’)]?$/.test(par.t), gap = (l.y - prev.y) / l.s;
                if (prev.p === l.p && gap > 0) { if (gap > 1.9 || done && (gap > (par.lead || 9) * 1.25 || prev.r < l.w * 0.62 && prev.r < l.r - l.s * 4 || l.x - prev.x > l.s * 0.9)) same = false; else par.lead = Math.min(par.lead || 9, gap); }
                else if (done) same = false;
            }
            if (same) { par.t = /[a-z\u00DF-\u00FF][-\u00AD]$/.test(par.t) && /^[a-z]/.test(l.t) ? par.t.slice(0, -1) + l.t : par.t + " " + l.t; par.e = l.p; if (par.t.length > 6000) close(); }
            else { close(); par = { t: l.t, p: l.p, at: i, c: ci, li: LIST.test(l.t), small: l.s < D.body.s * 0.9 || /^(fig(ure)?|table|source|note)s?\b[\s.:]*\d/i.test(l.t) }; }
        }
        close();
        D.paras.forEach(function (p, pi) {
            if (p.tab) return;
            var ss = split(p.t.replace(LIST, "")), off = 0, len = p.t.length || 1;
            ss.forEach(function (s, si) {
                // a paragraph that runs onto the next page: a sentence past its middle is taken to be on the later page only when that is likely
                var pg = p.e && p.e !== p.p ? where(s, p, off / len) : p.p; off += s.length + 1;
                D.sents.push({ t: s, p: pg, at: p.at, c: p.c, pi: pi, si: si, li: p.li, small: p.small, w: words(s) });
            });
        });
        function where(s, p, frac) {
            var head = s.slice(0, 26), k;
            for (k = p.at; k < D.lines.length && D.lines[k].p <= p.e; k++) if (D.lines[k].t.indexOf(head) >= 0) return D.lines[k].p;
            return frac > 0.5 ? p.e : p.p;
        }
    }

    // ================================================================ what matters
    var DANGLE = /^(this|these|those|that|it|he|she|they|his|her|their|its|however|but|and|or|also|such|thus|so|then|therefore|hence|moreover|furthermore|similarly|likewise|otherwise|here|there|for example|for instance|in addition|on the other hand|as such|next|now|finally|first|second|third|again|as you|you can see|let['’]s|here['’]s|in this case|if so|to do this|once|the (?:first|second|third|next|following|previous|other|last)|the above|the same|the latter|the former|यह|ये|वह|वे|इस|इन|उस|लेकिन|और|परंतु|किन्तु)\b/i;
    var CUE = /\b(in summary|to sum up|in conclusion|conclude[sd]?|in short|overall|key|main|important|significant|essential|critical|major|primary|purpose|objective|aim|goal|result|results|found that|finding|findings|shows? that|recommend(ed|s|ation)?|must|shall|required|mandatory|decided|agreed|approved|responsible|liable|because|therefore|means|defined as|refers to)\b|निष्कर्ष|उद्देश्य|महत्वपूर्ण|मुख्य|आवश्यक|परिणाम/i;
    var DUTY = /\b(shall|must|required to|is responsible|are responsible|liable|not later than|no later than|on or before|within \w+ (?:\(\w+\) )?(?:working |business |calendar )?(?:days?|weeks?|months?|years?|hours?)|deadline|due (?:date|on|by)|last date|failing which|penalty)\b|करना होगा|अनिवार्य/i;
    var LEAD = /summary|abstract|conclusion|introduction|overview|objective|purpose|highlights|background|findings|recommendation|सारांश|निष्कर्ष|प्रस्तावना|परिचय|उद्देश्य/i;
    var BACK = /reference|bibliograph|index|acknowledge|glossary|about the author|copyright|further reading|works cited|footnote|endnote/i;
    function weigh() {
        var df = {}, n = 0, s;
        D.paras.forEach(function (p) { if (p.tab) return; n++; var seen = {}; words(p.t).forEach(function (w) { if (!has(seen, w)) { seen[w] = 1; df[w] = (df[w] || 0) + 1; } }); });
        D.df = df; D.np = n || 1; D.vocab = df;
        for (var i = 0; i < D.sents.length; i++) {
            s = D.sents[i]; var len = s.t.length, let1 = letters(s.t);
            var c = D.chapters[s.c], sub = null; if (c) for (var k = 0; k < c.subs.length; k++) if (c.subs[k].from <= s.at) sub = c.subs[k];
            s.sec = sub ? sub.title : c ? c.title : "";
            var q = 1;
            if (len < 34 || s.w.length < 4) q = 0;
            else if (let1 / len < 0.62) q = 0;
            else if (!/[.!?।:;]["”’)\]]*$/.test(s.t) && !s.li) q = 0.25;
            if (/https?:|www\.|\bISBN\b|©|all rights reserved|\bet al\b|\bdoi\b/i.test(s.t)) q *= 0.15;
            if (BACK.test(s.sec)) q *= 0.1;
            if (/\?["”]?$/.test(s.t)) q *= 0.45;
            var caps = (s.t.match(/(^|[\s(])[A-Z]/g) || []).length; if (caps > 5 && caps > s.t.split(" ").length * 0.6) q *= 0.12;
            if (/^[a-z]/.test(s.t)) q *= 0.5;
            if (len > 420) q *= 0.55;
            if (DANGLE.test(s.t)) q *= 0.62;
            if (/:["”]?$/.test(s.t)) q *= 0.4;
            if (s.t === s.t.toUpperCase() && !INDIC.test(s.t)) q *= 0.4;
            if (CUE.test(s.t)) q *= 1.22;
            if (s.si === 0) q *= 1.1;
            if (s.small) q *= 0.35;
            if (LEAD.test(s.sec)) q *= 1.55;
            s.q = q;
        }
    }
    function idf(w) { return Math.log(1 + D.np / (has(D.df, w) ? D.df[w] : 0.5)); }
    var SAYS = /^(?:this|the present)\s+(?:[\w-]+\s+){0,4}?(?:agreement|contract|deed|report|document|paper|study|book|manual|guide|handbook|policy|act|thesis|article|plan|proposal|notice|order|letter|circular|licen[cs]e|chapter)\b|^(?:in this (?:paper|report|study|book|article|work),? )|^we (?:present|propose|introduce|describe|report)\b|^(?:यह|इस) .{0,30}(?:समझौता|अनुबंध|रिपोर्ट|दस्तावेज|पुस्तक|नीति|लेख)/i;
    /** The best sentences of a list, not saying the same thing twice. o: { max, spread, skip: {sentence index: 1} } */
    function best(list, o) {
        var tf = {}, tot = 0, top, i;
        list.forEach(function (s) { s.w.forEach(function (w) { tf[w] = (tf[w] || 0) + 1; tot++; }); });
        // a word counts when it comes back in this part; words that are in nearly every paragraph say little
        var wt = {}, keys = Object.keys(tf);
        keys.forEach(function (w) { wt[w] = Math.log(1 + tf[w]) * Math.min(idf(w), 5) * (tf[w] > 1 ? 1 : 0.35) * (o.over ? o.over[w] || 0.35 : 1); });
        top = keys.sort(function (x, y) { return wt[y] - wt[x]; }).slice(0, 70); var core = {}, mx = wt[top[0]] || 1; top.forEach(function (w) { core[w] = wt[w] / mx; });
        var pool = [];
        for (i = 0; i < list.length; i++) {
            var s = list[i]; if (!s.q) continue; var seen = {}, sum = 0, cnt = 0;
            s.w.forEach(function (w) { if (has(seen, w)) return; seen[w] = 1; cnt++; if (has(core, w)) sum += core[w]; });
            var sc = sum / Math.pow(cnt + 4, 0.62) * s.q * (i < 3 ? 1.15 : 1);
            if (o.spread && i < 40 && SAYS.test(s.t)) sc = sc * 1.4 + 1;
            if (sc > 0) pool.push({ s: s, sc: sc, seen: seen, n: cnt });
        }
        pool.sort(function (x, y) { return y.sc - x.sc; }); pool = pool.slice(0, 400);
        var got = [], usedC = {};
        while (got.length < o.max && pool.length) {
            var bi = -1, bs = 0;
            for (i = 0; i < pool.length; i++) {
                var p = pool[i], v = p.sc * (o.spread ? Math.pow(0.55, usedC[p.s.c] || 0) : 1);
                if (v <= bs) continue;
                if (o.skip && o.skip[p.s.t]) continue;
                var close = 0; got.forEach(function (g) { var same = 0, w; for (w in p.seen) if (has(g.seen, w)) same++; close = Math.max(close, same / Math.min(p.n, g.n)); });
                if (close > 0.58) continue; v *= 1 - close * 0.6; if (v > bs) { bs = v; bi = i; }
            }
            if (bi < 0) break;
            var g = pool.splice(bi, 1)[0]; got.push(g); usedC[g.s.c] = (usedC[g.s.c] || 0) + 1;
        }
        return got.map(function (g) { return g.s; }).sort(function (x, y) { return x.at - y.at || x.si - y.si || x.pi - y.pi; });
    }
    function shown(s) {
        var t = s.t;
        if (t.length > 340) { var cut = t.slice(0, 330), at = Math.max(cut.lastIndexOf("; "), cut.lastIndexOf(", ")); t = cut.slice(0, at > 170 ? at : cut.lastIndexOf(" ")) + " …"; }
        return { t: t, p: s.p };
    }
    function range(from, to) { return D.sents.filter(function (s) { return s.at >= from && s.at < to; }); }

    var PLAIN = {}; "day days week weeks month months year years date time paid pay page number total last next new other shall may due per amount within place part name thing way example use used using good different first second".split(" ").forEach(function (w) { PLAIN[stem(w)] = 1; });
    function phrases(list, max) {
        // pairs of words that keep coming back, then single words
        var pair = {}, one = {}, show = {};
        list.forEach(function (s) {
            var raw = s.t.replace(/https?:\S+|www\.\S+/g, " ").match(WORD) || [], prev = null;
            raw.forEach(function (r) {
                var low = r.toLowerCase(), ok = low.length > 2 && !has(STOP, low), st = ok ? stem(low) : null;
                if (ok) { one[st] = (one[st] || 0) + 1; if (!has(show, st) || low.length < show[st].length) show[st] = low; if (prev) { var k = prev.st + " " + st; pair[k] = (pair[k] || 0) + 1; if (!has(show, k)) show[k] = prev.low + " " + low; } }
                prev = ok ? { st: st, low: low } : null;
            });
        });
        var all = [];
        Object.keys(pair).forEach(function (k) { var x = k.split(" "); if (pair[k] > 1 && x[0] !== x[1] && !(has(PLAIN, x[0]) && has(PLAIN, x[1]))) all.push([k, pair[k] * 2.1 * Math.min(idf(x[0]), idf(x[1]))]); });
        Object.keys(one).forEach(function (k) { if (one[k] > 1 && !has(PLAIN, k)) all.push([k, one[k] * idf(k) * 0.8]); });
        all.sort(function (a, b) { return b[1] - a[1]; });
        var out = [], used = {};
        for (var i = 0; i < all.length && out.length < max; i++) { var ws = all[i][0].split(" "); if (ws.some(function (w) { return has(used, w); })) continue; ws.forEach(function (w) { used[w] = 1; }); out.push(show[all[i][0]]); }
        return out;
    }

    // ---------------------------------------------------------------- dates, amounts, names, things to do
    var MON = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
    var DATE = new RegExp("\\b(\\d{1,2}(?:st|nd|rd|th)?(?:\\s+day)?(?:\\s+of)?[\\s\\-]+" + MON + ",?[\\s\\-]+\\d{4}|" + MON + "\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\d{1,2}[\\/.\\-]\\d{1,2}[\\/.\\-](?:19|20)\\d{2}|(?:19|20)\\d{2}-\\d{2}-\\d{2})\\b|[\\d०-९]{1,2}\\s+(?:जनवरी|फरवरी|फ़रवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|सितम्बर|अक्टूबर|अक्तूबर|नवंबर|नवम्बर|दिसंबर|दिसम्बर),?\\s+[\\d०-९]{4}", "gi");
    var MONEY = /(?:₹|\bRs\.?|\bINR|\bUSD|\bEUR|\bGBP|US\$|\$|€|£)\s?\d[\d,]*(?:\.\d+)?(?:\s?\/-)?(?:\s?(?:lakhs?|lacs?|crores?|cr|thousand|million|billion|mn|bn|k)\b)?|\b\d[\d,]*(?:\.\d+)?\s?(?:lakhs?|lacs?|crores?|million|billion|thousand)?\s?(?:rupees|dollars|euros)\b|[\d०-९][\d०-९,]*\s?(?:लाख|करोड़|हज़ार|हजार)?\s?(?:रुपये|रुपए|रुपया)/gi;
    var CAP = "[A-Z][A-Za-z&'’.\\-]*", ORG = new RegExp("\\b((?:" + CAP + "\\s+(?:(?:and|of|for|the|&)\\s+){0,2}){1,7}(?:(?:Pvt|Private|Public)\\.?\\s+)?(?:Limited|Ltd|LLP|Inc|Corporation|Corp|Company|Bank|University|College|School|Hospital|Ministry|Department|Authority|Commission|Council|Court|Trust|Society|Association|Institute|Foundation|Board|Government|(?:Act|Rules|Code)(?:,?\\s+(?:of\\s+)?(?:18|19|20)\\d\\d)?)\\b\\.?)", "g");
    var PERSON = /\b((?:Mr|Mrs|Ms|Dr|Prof|Shri|Smt|Sri|Justice|Adv|CA)\.?\s+(?:[A-Z][A-Za-z.]*\s?){1,4})/g, PROPER = /(?:[a-z,;)]\s+)((?:[A-Z][a-z]+(?:\s+|$)){2,4})/g;
    var NOTNAME = /^(the|this|section|chapter|table|figure|article|clause|schedule|annexure|part|page|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december)\b/i;
    function facts(paras, max) {
        var got = { dates: {}, amounts: {}, names: {} }, titles = {};
        D.lines.forEach(function (l) { if (l.title) titles[norm(l.title.replace(/^[\d.\s]+/, ""))] = 1; });
        function put(box, text, para, at, w) {
            text = squash(text).replace(/[,;:]+$/, ""); if (text.length < 3 || text.length > 90) return;
            var k = text.toLowerCase().replace(/[\s,.]+/g, " ").trim(), b = got[box];
            if (has(b, k)) { b[k].n++; b[k].w += w || 1; return; }
            b[k] = { t: text, p: pageOf(para, at), a: around(para.t, at, text.length), n: 1, w: w || 1, o: para.at };
        }
        function pageOf(para, at) { return para.e && para.e !== para.p && at > para.t.length * 0.5 ? para.e : para.p; }
        paras.forEach(function (p) {
            var c = D.chapters[p.c]; if (c && BACK.test(c.title) || /©|\bcopyright\b|permission to make digital/i.test(p.t)) return; var m, t = p.t, duty = DUTY.test(t) ? 1.6 : 1;
            DATE.lastIndex = MONEY.lastIndex = ORG.lastIndex = PERSON.lastIndex = PROPER.lastIndex = 0;
            while ((m = DATE.exec(t))) put("dates", m[0], p, m.index, duty);
            while ((m = MONEY.exec(t))) if (/[\d०-९]{2}/.test(m[0])) put("amounts", m[0], p, m.index, duty * (p.tab ? 0.5 : 1) * (/total|grand|payable|fee|rent|deposit|penalty|price|salary|loan/i.test(t.slice(Math.max(0, m.index - 60), m.index + 60)) ? 1.8 : 1));
            if (p.tab) return;
            while ((m = ORG.exec(t))) { var o = m[1].replace(/^(The|This|Any|Such|Every|In|Under|By|And|Of|For|A|An|Our|Your|If|When)\s+/, ""); if (o.split(" ").length > 1 && !NOTNAME.test(o)) put("names", o, p, m.index, 1.5); }
            while ((m = PERSON.exec(t))) put("names", m[1], p, m.index, 2);
            while ((m = PROPER.exec(t))) if (!NOTNAME.test(m[1])) if (!has(titles, norm(m[1]))) put("names", m[1], p, m.index + 2, 0.45);
        });
        function list(b, least) {
            var a = Object.keys(b).map(function (k) { return b[k]; }).filter(function (x) { return x.w >= least; }), keep = [];
            a.sort(function (x, y) { return y.w - x.w; });
            a.forEach(function (x) { if (keep.length < max && !keep.some(function (y) { return y.t.toLowerCase().indexOf(x.t.toLowerCase()) >= 0; })) keep.push(x); });
            return keep.sort(function (x, y) { return x.o - y.o; }).map(function (x) { return { t: x.t, p: x.p, a: x.a, n: x.n }; });
        }
        return { dates: list(got.dates, 0), amounts: list(got.amounts, 0), names: list(got.names, 1.4) };
    }
    /** A few words before and after, so a date or an amount says what it is for. */
    function around(t, at, len) {
        var a = Math.max(0, at - 70), b = Math.min(t.length, at + len + 60);
        var s = t.slice(a, b).replace(/\n/g, " · ");
        if (a > 0) s = "…" + s.slice(s.indexOf(" ") + 1); if (b < t.length) s = s.slice(0, s.lastIndexOf(" ")) + "…";
        return squash(s);
    }

    function overview() {
        var good = D.sents.filter(function (s) { return s.q > 0; }), res = { pages: D.pages, empty: D.empty, bad: D.bad, holes: HOLES, letters: D.letters, how: D.how, chapters: [] };
        if (!good.length) return res;
        // for a huge PDF the whole is judged on the strongest sentences of every chapter
        var pool = good;
        if (good.length > 4000) { pool = []; D.chapters.forEach(function (c) { pool = pool.concat(best(good.filter(function (s) { return s.c === c.id; }), { max: Math.max(12, Math.round(1500 / D.chapters.length)) })); }); }
        // the whole PDF in a few lines: words that run through many chapters, how a chapter opens, and no program code or paths
        var inCh = {}, nth = {};
        D.sents.forEach(function (s) { s.w.forEach(function (w) { var b = inCh[w] || (inCh[w] = { n: 0, c: -1 }); if (b.c !== s.c) { b.c = s.c; b.n++; } }); s.o = nth[s.c] = (nth[s.c] || 0) + 1; });
        var over = {}, nc = D.chapters.length; if (nc > 3) Object.keys(inCh).forEach(function (w) { over[w] = 0.35 + inCh[w].n / nc; });
        pool.forEach(function (s) { s.q0 = s.q; if (nc > 3 && s.o <= 8) s.q *= 1.7; if (/[~{}<>\\=]|\s--?[a-z]|\w\/\w+\/|['"`][\w.\- ]+['"`]/.test(s.t)) s.q *= 0.5; });
        var gist = best(pool, { over: nc > 3 ? over : null, max: D.pages < 3 ? 4 : 6, spread: true }), skip = {}; gist.forEach(function (s) { skip[s.t] = 1; });
        pool.forEach(function (s) { s.q = s.q0 || s.q; });
        res.gist = gist.map(shown);
        res.points = best(pool, { max: Math.max(6, Math.min(14, 6 + Math.round(D.chapters.length / 2))), spread: true, skip: skip }).map(shown);
        res.about = phrases(pool, 7);
        var duty = good.filter(function (s) { return DUTY.test(s.t) && s.t.length < 420 && /\d+\)?\s*(?:working |business |calendar )?(?:day|week|month|year|hour|%|per ?cent)|\bwithin\b|on or before|penalt|deadline|due date|last date|₹|\bRs\b|दिन/i.test(s.t); });
        res.duties = (duty.length ? best(duty, { max: 8, spread: true }) : []).map(shown);
        var f = facts(D.paras, 14); res.dates = f.dates; res.amounts = f.amounts; res.names = f.names;
        res.chapters = D.chapters.map(function (c) {
            var ss = good.filter(function (s) { return s.c === c.id; });
            var many = ss.length > 60 ? 4 : ss.length > 14 ? 3 : 2;
            return { id: c.id, title: c.title, own: c.own ? 1 : 0, p1: c.p1, p2: c.p2, from: c.from, to: c.to, n: ss.length, about: phrases(ss, 5), short: best(ss, { max: many }).map(shown),
                subs: (c.subs.length > 1 ? c.subs : []).map(function (x) { return { title: x.title, p1: x.p1, p2: x.p2, from: x.from, to: x.to }; }) };
        }).filter(function (c) { return c.n > 0 || c.subs.length; });
        return res;
    }
    /** A closer look at one part: more sentences, and its own dates, amounts and names. */
    function deeper(from, to, max) {
        var ss = range(from, to), f = facts(D.paras.filter(function (p) { return p.at >= from && p.at < to; }), 8);
        return { points: best(ss, { max: max }).map(shown), all: ss.filter(function (s) { return s.q > 0; }).length, dates: f.dates, amounts: f.amounts, names: f.names };
    }

    // ================================================================ questions
    var SAME = [["pay", "payment", "paid", "payable"], ["fee", "charge", "cost", "price", "rate"], ["end", "terminate", "termination", "cancel", "cancellation", "expire", "expiry"], ["start", "begin", "commence", "commencement", "effective"], ["rent", "lease", "tenancy", "fee", "rental"], ["lease", "licence", "license", "agreement", "contract", "tenancy"], ["create", "develop", "invent", "write", "author", "found"], ["salary", "wage", "remuneration", "compensation"], ["leave", "holiday", "vacation"], ["buyer", "purchaser", "customer"], ["seller", "vendor", "supplier"], ["fine", "penalty"], ["delay", "late", "overdue"], ["deadline", "due", "last"], ["law", "act", "statute"], ["guarantee", "warranty"], ["result", "outcome", "finding", "conclusion"], ["purpose", "objective", "aim", "goal"], ["benefit", "advantage"], ["risk", "danger", "hazard"], ["own", "owner", "ownership"], ["responsible", "responsibility", "liable", "liability", "duty"], ["refund", "return", "reimburse"], ["maximum", "limit", "most"], ["minimum", "least"]].map(function (g) { return g.map(stem); });
    function near(w) {
        // a small typing mistake: the nearest word the PDF has
        if (w.length < 6 || INDIC.test(w)) return null; var k, b = null, n = 0;
        for (k in D.vocab) if (Math.abs(k.length - w.length) < 2 && k.charAt(0) === w.charAt(0) && one(k, w) && D.vocab[k] > n) { n = D.vocab[k]; b = k; }
        return b;
    }
    function one(a, b) { var i = 0, x = a.length, y = b.length; while (i < x && i < y && a.charAt(i) === b.charAt(i)) i++; var p = a.slice(i), q = b.slice(i); return p.slice(1) === q.slice(1) || p === q.slice(1) || p.slice(1) === q || p.length > 1 && p.charAt(0) === q.charAt(1) && p.charAt(1) === q.charAt(0) && p.slice(2) === q.slice(2); }
    function ask(q, max) {
        var base = words(q.replace(/\bhow long\b/i, " period ")), terms = [], tot = 0, i;
        if (!base.length) return { hits: [], words: [] };
        base = base.filter(function (w, k) { return base.indexOf(w) === k; });
        base.forEach(function (w) {
            var alt = {}; alt[w] = 1; SAME.forEach(function (g) { if (g.indexOf(w) >= 0) g.forEach(function (x) { if (!has(alt, x)) alt[x] = 0.7; }); });
            var known = Object.keys(alt).some(function (x) { return has(D.vocab, x); }); if (!known) { var nr = near(w); if (nr) alt[nr] = 0.9; }
            var least = 9; Object.keys(alt).forEach(function (x) { if (has(D.vocab, x)) least = Math.min(least, idf(x)); }); if (least === 9) least = Math.log(1 + D.np / 0.5) * 1.3;
            terms.push({ alt: alt, idf: least }); tot += least;
        });
        var wantDate = /\b(when|date|day|deadline|till|until|how long|period|duration)\b|कब|तारीख|कितने दिन/i.test(q), wantMoney = /\b(how much|amount|price|cost|fee|rent|salary|pay|charge|total)\b|कितना|कितनी|कितने|रुपये/i.test(q), wantWho = /\b(who|whom|name)\b|कौन|किस/i.test(q), wantDef = /^\s*(what|define|meaning|क्या)\b/i.test(q);
        var S = D.sents, hits = [], secCache = {};
        for (i = 0; i < S.length; i++) {
            var s = S[i]; if (s.t.length < 12) continue; var got = 0, main = 0, full = 0;
            for (var k = 0; k < terms.length; k++) {
                var t = terms[k], b1 = m(s, t), b2 = b1 ? 0 : 0.45 * Math.max(i ? same(S[i - 1], s) * m(S[i - 1], t) : 0, i + 1 < S.length ? same(S[i + 1], s) * m(S[i + 1], t) : 0), b3 = b1 ? 0 : 0.5 * (secHas(s, t) ? 1 : 0), v = Math.max(b1, b2, b3);
                if (b1) main++; if (v) full++; got += v * t.idf;
            }
            if (!main) continue;
            var sc = got / tot; if (full === terms.length && terms.length > 1) sc *= 1.15;
            if (wantDate && (DATE.lastIndex = 0, DATE.test(s.t))) sc *= /\bperiod\b|\bhow long\b|\bduration\b/i.test(q) ? 1.2 : 1.75;
            else if (wantDate && (/\b\w+ (days?|weeks?|months?|years?)\b/i.test(s.t))) sc *= 1.35;
            if (wantMoney && (MONEY.lastIndex = 0, MONEY.test(s.t) || /\d\s?%|per ?cent/.test(s.t))) sc *= 1.35;
            if (wantWho && (PERSON.lastIndex = 0, ORG.lastIndex = 0, PERSON.test(s.t) || ORG.test(s.t))) sc *= 1.2;
            if (wantDef && /\b(means|refers? to|defined as|is an?|are the|is the)\b/i.test(s.t)) sc *= 1.2;
            sc *= s.t.length > 500 ? 0.8 : s.t.length < 40 ? 0.85 : 1; if (BACK.test(s.sec)) sc *= 0.5;
            hits.push({ i: i, s: s, sc: sc, cov: got / tot });
        }
        function m(s, t) { var v = 0; for (var x in t.alt) if (s.w.indexOf(x) >= 0) v = Math.max(v, t.alt[x]); return v; }
        function same(a, b) { return a.pi === b.pi ? 1 : a.c === b.c && Math.abs(a.pi - b.pi) === 1 ? 0.6 : 0; }
        function secHas(s, t) { var w = has(secCache, "~" + s.sec) ? secCache["~" + s.sec] : (secCache["~" + s.sec] = words(s.sec)); for (var x in t.alt) if (w.indexOf(x) >= 0) return true; return false; }
        // table rows and forms answer many questions ("Total | 45,000")
        D.paras.forEach(function (p) { if (!p.tab) return; p.t.split("\n").forEach(function (r) { var w = words(r), got = 0; terms.forEach(function (t) { got += m({ w: w }, t) * t.idf; }); if (got / tot > 0.6 && /[\d०-९]/.test(r)) hits.push({ i: -1, s: { t: r, p: p.p, pi: -p.at, w: w }, sc: got / tot * (wantMoney || wantDate ? 1.1 : 0.85), cov: got / tot }); }); });
        hits.sort(function (a, b) { return b.sc - a.sc; });
        var out = [], used = {};
        for (i = 0; i < hits.length && out.length < (max || 5); i++) {
            var h = hits[i]; if (h.cov < 0.42 || out.length && h.sc < out[0].sc * 0.55) break; if (has(used, h.s.t) || out.some(function (x) { return x.pi === h.s.pi && Math.abs(x.i - h.i) < 2; })) continue; used[h.s.t] = 1;
            var text = h.s.t, nx = S[h.i + 1]; if (h.i >= 0 && nx && nx.pi === h.s.pi && nx.t.length < 300 && (/:["”]?$/.test(text) || DANGLE.test(nx.t) && text.length < 260)) text += " " + nx.t;
            out.push({ t: text.length > 620 ? shown({ t: text, p: 0 }).t : text, p: h.s.p, sc: h.sc, i: h.i, pi: h.s.pi });
        }
        var mark = {}; terms.forEach(function (t) { for (var x in t.alt) mark[x] = 1; });
        return { hits: out.map(function (h) { return { t: h.t, p: h.p }; }), words: Object.keys(mark) };
    }
    /** Passages for the AI to answer from: the best places and what stands around them, up to a number of letters. */
    function passages(q, size) {
        var a = ask(q, 40), seen = {}, list = [], n = 0;
        function add(pi) { var p = D.paras[pi]; if (!p || has(seen, pi) || n > size) return; seen[pi] = 1; list.push(pi); n += p.t.length; }
        a.hits.forEach(function (h) { var k; for (k = 0; k < D.paras.length; k++) if (D.paras[k].t.indexOf(h.t.slice(0, 40).replace(/ …$/, "")) >= 0) { add(k); add(k - 1); add(k + 1); break; } });
        // "what is this about" has no words to look for: give the strongest sentences
        if (list.length < 3) best(D.sents.filter(function (s) { return s.q > 0; }).slice(0, 20000), { max: 40, spread: true }).forEach(function (s) { add(s.pi); });
        return list.sort(function (x, y) { return x - y; }).map(function (k) { return "[Page " + D.paras[k].p + "] " + D.paras[k].t; }).join("\n");
    }

    // ================================================================ text for the AI
    function textOf(from, to) {
        var out = [], pg = 0, i, a = D.lines, pi = 0, ps = D.paras;
        while (pi < ps.length && ps[pi].at < from) pi++;
        for (i = from; i < Math.min(to, a.length); i++) {
            if (a[i].h && !a[i].gone) { mark(a[i].p); out.push("## " + a[i].title); }
            while (pi < ps.length && ps[pi].at === i) { mark(ps[pi].p); out.push(ps[pi].t); pi++; }
        }
        function mark(p) { if (p !== pg) { pg = p; out.push("[Page " + p + "]"); } }
        return out.join("\n");
    }
    /** The whole PDF in pieces of up to `size` letters, cut at chapters and paragraphs. A piece never holds two half chapters. */
    function parts(size) {
        var out = [], cur = null;
        D.chapters.forEach(function (c) {
            var t = textOf(c.from, c.to); if (!letters(t)) return;
            var tag = '<chapter id="' + c.id + '" title="' + c.title.replace(/["<>]/g, " ") + '">\n';
            if (t.length <= size) {
                if (cur && cur.text.length + t.length + 2 <= size) { cur.text += "\n\n" + tag + t; cur.chapters.push(c.id); cur.p2 = c.p2; } else { cur = { chapters: [c.id], text: tag + t, p1: c.p1, p2: c.p2 }; out.push(cur); }
                return;
            }
            cur = null; var piece = "", pg = c.p1, start = c.p1;
            t.split("\n").forEach(function (l) {
                var m = /^\[Page (\d+)\]$/.exec(l);
                if (piece.length + l.length > size && piece) { out.push({ chapters: [c.id], text: tag + piece, p1: start, p2: pg, some: true }); piece = m ? "" : "[Page " + pg + "]\n"; start = m ? +m[1] : pg; }
                if (m) pg = +m[1]; piece += l.slice(0, size) + "\n";
            });
            if (letters(piece)) out.push({ chapters: [c.id], text: tag + piece, p1: start, p2: c.p2, some: true });
        });
        return out;
    }

    var API = {
        page: function (m) { if (holes(m.items)) HOLES++; if (garbled(m.items)) { P.push({ n: m.n, w: m.w, h: m.h, lines: [], bad: 1 }); return null; } P.push({ n: m.n, w: m.w, h: m.h, lines: pageLines(m.items, m.w) }); return null; },
        finish: function (m) { return { result: finish(m.outline) }; },
        deeper: function (m) { return { result: deeper(m.from, m.to, m.max) }; },
        ask: function (m) { return { result: ask(m.q) }; },
        passages: function (m) { return { result: passages(m.q, m.size) }; },
        parts: function (m) { return { result: parts(m.size) }; },
        text: function (m) { return { result: textOf(m.from, m.to) }; },
        reset: function () { reset(); return { result: true }; }
    };
    if (typeof module !== "undefined" && module.exports) { module.exports = API; return; }
    root.onmessage = function (e) {
        var m = e.data, r;
        try { r = API[m["do"]](m); } catch (x) { r = { error: String(x && x.message || x) }; }
        if (r) { r.id = m.id; root.postMessage(r); }
    };
})(typeof self !== "undefined" ? self : this);
