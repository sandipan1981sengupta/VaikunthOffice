/* Ananta Canvas · the drawing engine: the file, the shape registry, paths, text, joined lines and how a page becomes SVG.
   A page holds shapes and lines in px at 96 per inch. Nothing here touches the mouse; canvas.js does that.
   Every outline is kept as M, L, C and Z steps, so the same outline goes to the screen, to .vsdx, to .pptx and to print. ES5. */
(function () {
    "use strict";
    var CV = window.CV = { defs: {}, cats: [], rev: 0 };
    CV.A4 = { w: 1123, h: 794 };

    // ------------------------------------------------------------ small helpers
    CV.esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
    var esc = CV.esc;
    CV.copy = function (o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); };
    CV.r = function (n) { return Math.round(n * 100) / 100; };
    var R = CV.r;
    CV.uid = function (p) { return (p || "s") + Math.random().toString(36).slice(2, 7) + (Date.now() % 1679616).toString(36); };
    CV.by = function (list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; };

    // ------------------------------------------------------------ the file
    CV.blankPage = function (name, o) {
        var p = { id: CV.uid("p"), name: name || "Page 1", w: CV.A4.w, h: CV.A4.h, shapes: [], lines: [], comments: [] };
        for (var k in o || {}) p[k] = o[k];
        return p;
    };
    CV.fresh = function () { return { v: 1, kind: "", theme: "lotus", pages: [CV.blankPage()], fields: [], img: {}, set: {} }; };
    CV.tidy = function (d) {
        d = d && typeof d === "object" ? d : CV.fresh();
        if (!d.pages || !d.pages.length) d.pages = [CV.blankPage()];
        d.v = 1; d.kind = d.kind || ""; d.theme = d.theme || "lotus"; d.fields = d.fields || []; d.img = d.img || {}; d.set = d.set || {};
        d.pages.forEach(function (p, i) {
            p.id = p.id || CV.uid("p"); p.name = p.name || "Page " + (i + 1); p.w = +p.w || CV.A4.w; p.h = +p.h || CV.A4.h;
            p.shapes = (p.shapes || []).filter(function (s) { return s && s.id; }); p.lines = (p.lines || []).filter(function (l) { return l && l.id; }); p.comments = p.comments || [];
            p.shapes.forEach(function (s) { s.x = +s.x || 0; s.y = +s.y || 0; s.w = Math.max(1, +s.w || 100); s.h = Math.max(1, +s.h || 60); });
            p.lines.forEach(function (l) { l.a = l.a || { x: 0, y: 0 }; l.b = l.b || { x: 100, y: 0 }; });
        });
        delete d.svg;
        return d;
    };
    CV.doc = CV.fresh(); CV.pi = 0;
    CV.page = function () { return CV.doc.pages[CV.pi] || CV.doc.pages[0]; };
    CV.shape = function (id, pg) { return CV.by((pg || CV.page()).shapes, id); };
    CV.line = function (id, pg) { return CV.by((pg || CV.page()).lines, id); };

    // ------------------------------------------------------------ colours: a1..a6 follow the theme; +40 is 40% lighter, -20 is 20% darker
    CV.themes = {}; CV.themeList = [];
    CV.addTheme = function (key, t) { t.key = key; CV.themes[key] = t; CV.themeList.push(key); };
    CV.theme = function () {
        var t = CV.themes[CV.doc.theme] || CV.themes.lotus;
        if (CV.doc.own && CV.doc.theme === "own") t = CV.doc.own;
        return t;
    };
    function mix(a, b, t) {
        var o = "#", i, x;
        for (i = 1; i < 7; i += 2) { x = Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t); o += ("0" + Math.max(0, Math.min(255, x)).toString(16)).slice(-2); }
        return o.toUpperCase();
    }
    CV.mix = mix;
    CV.hex = function (c) { c = String(c || "").trim(); if (/^#[0-9a-f]{3}$/i.test(c)) c = "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]; return /^#[0-9a-f]{6}$/i.test(c) ? c.toUpperCase() : null; };
    CV.col = function (ref, th) {
        if (!ref || ref === "none") return "none";
        if (ref.charAt(0) === "#") return CV.hex(ref) || "#000000";
        th = th || CV.theme();
        var m = /^(a[1-6]|tx|bg|ln)([+-]\d+)?$/.exec(ref); if (!m) return "#000000";
        var c = m[1] === "tx" ? th.tx : m[1] === "bg" ? th.bg : m[1] === "ln" ? th.ln : th.a[+m[1].charAt(1) - 1];
        if (m[2]) { var n = +m[2] / 100; c = n > 0 ? mix(c, "#FFFFFF", n) : mix(c, "#000000", -n); }
        return c;
    };
    CV.lum = function (c) { c = CV.hex(c) || "#FFFFFF"; return (parseInt(c.substr(1, 2), 16) * .299 + parseInt(c.substr(3, 2), 16) * .587 + parseInt(c.substr(5, 2), 16) * .114) / 255; };

    // ------------------------------------------------------------ outlines
    var K = .5522847498;
    function ell(cx, cy, rx, ry) {
        return [["M", cx + rx, cy], ["C", cx + rx, cy + ry * K, cx + rx * K, cy + ry, cx, cy + ry], ["C", cx - rx * K, cy + ry, cx - rx, cy + ry * K, cx - rx, cy],
            ["C", cx - rx, cy - ry * K, cx - rx * K, cy - ry, cx, cy - ry], ["C", cx + rx * K, cy - ry, cx + rx, cy - ry * K, cx + rx, cy], ["Z"]];
    }
    function rrect(x, y, w, h, r) {
        r = Math.max(0, Math.min(r, w / 2, h / 2));
        if (r < .2) return [["M", x, y], ["L", x + w, y], ["L", x + w, y + h], ["L", x, y + h], ["Z"]];
        var k = r * (1 - K), o = [["M", x + r, y], ["L", x + w - r, y], ["C", x + w - k, y, x + w, y + k, x + w, y + r], ["L", x + w, y + h - r], ["C", x + w, y + h - k, x + w - k, y + h, x + w - r, y + h],
            ["L", x + r, y + h], ["C", x + k, y + h, x, y + h - k, x, y + h - r], ["L", x, y + r], ["C", x, y + k, x + k, y, x + r, y], ["Z"]];
        return o;
    }
    /** An arc of a circle as curves: centre, radii, from and to in degrees (0 = right, clockwise). go = "M" starts a new outline, "L" joins on. */
    function arc(cx, cy, rx, ry, a0, a1, go) {
        var n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 90)), st = (a1 - a0) / n * Math.PI / 180, k = 4 / 3 * Math.tan(st / 4), a = a0 * Math.PI / 180, o = [[go || "M", cx + rx * Math.cos(a), cy + ry * Math.sin(a)]];
        for (var i = 0; i < n; i++) {
            var b = a + st, c1 = Math.cos(a), s1 = Math.sin(a), c2 = Math.cos(b), s2 = Math.sin(b);
            o.push(["C", cx + rx * (c1 - k * s1), cy + ry * (s1 + k * c1), cx + rx * (c2 + k * s2), cy + ry * (s2 - k * c2), cx + rx * c2, cy + ry * s2]); a = b;
        }
        return o;
    }
    CV.geo = { ell: ell, rrect: rrect, arc: arc };
    /* The short way to write an outline. Numbers are 0 to 100 across and down the shape:
       M L Q C Z as in SVG, E cx cy rx ry (ellipse), R x y w h (box), K x y w h r (box with corners of r px), A cx cy rx ry from to (arc), a = arc joined on.
       "|" starts another part. A part may begin with a mark: * line only · ! filled with the line colour · ^ light tint · ~ white · = no line */
    var cache = {}, cacheN = 0;
    CV.parse = function (str, w, h) {
        var key = str + "~" + R(w) + "~" + R(h); if (cache[key]) return cache[key];
        var out = str.split("|").map(function (part) {
            part = part.trim(); var f = "1", s = 1, m = /^[*!^~=]+/.exec(part);
            if (m) { if (m[0].indexOf("*") >= 0) f = "0"; if (m[0].indexOf("!") >= 0) f = "s"; if (m[0].indexOf("^") >= 0) f = "t"; if (m[0].indexOf("~") >= 0) f = "w"; if (m[0].indexOf("=") >= 0) s = 0; part = part.slice(m[0].length); }
            var seg = [], cmd = /([MLQCZERKAa])([^MLQCZERKAa]*)/g, c, px = 0, py = 0;
            while ((c = cmd.exec(part))) {
                var n = (c[2].match(/-?\d*\.?\d+/g) || []).map(Number), X = function (v) { return v * w / 100; }, Y = function (v) { return v * h / 100; }, i;
                if (c[1] === "Z") seg.push(["Z"]);
                else if (c[1] === "M" || c[1] === "L") for (i = 0; i + 1 < n.length; i += 2) { px = X(n[i]); py = Y(n[i + 1]); seg.push([c[1] === "M" && !i ? "M" : "L", px, py]); }
                else if (c[1] === "C") for (i = 0; i + 5 < n.length; i += 6) { px = X(n[i + 4]); py = Y(n[i + 5]); seg.push(["C", X(n[i]), Y(n[i + 1]), X(n[i + 2]), Y(n[i + 3]), px, py]); }
                else if (c[1] === "Q") for (i = 0; i + 3 < n.length; i += 4) { var qx = X(n[i]), qy = Y(n[i + 1]), ex = X(n[i + 2]), ey = Y(n[i + 3]); seg.push(["C", px + (qx - px) * 2 / 3, py + (qy - py) * 2 / 3, ex + (qx - ex) * 2 / 3, ey + (qy - ey) * 2 / 3, ex, ey]); px = ex; py = ey; }
                else if (c[1] === "E") seg = seg.concat(ell(X(n[0]), Y(n[1]), X(n[2]), Y(n[3])));
                else if (c[1] === "R") seg = seg.concat(rrect(X(n[0]), Y(n[1]), X(n[2]), Y(n[3]), 0));
                else if (c[1] === "K") seg = seg.concat(rrect(X(n[0]), Y(n[1]), X(n[2]), Y(n[3]), n[4]));
                else { var ar = arc(X(n[0]), Y(n[1]), X(n[2]), Y(n[3]), n[4], n[5], c[1] === "A" ? "M" : "L"); seg = seg.concat(ar); px = ar[ar.length - 1][5]; py = ar[ar.length - 1][6]; }
            }
            return { d: seg, f: f, s: s };
        });
        if (++cacheN > 4000) { cache = {}; cacheN = 0; }
        return (cache[key] = out);
    };
    CV.dstr = function (seg) { var o = ""; for (var i = 0; i < seg.length; i++) { o += seg[i][0]; for (var j = 1; j < seg[i].length; j++) o += (j > 1 ? " " : "") + R(seg[i][j]); } return o; };
    /** Curves as short straight steps: a list of rings [[x, y], ...]. */
    CV.flat = function (seg, step) {
        var rings = [], cur = null, x = 0, y = 0; step = step || 8;
        seg.forEach(function (s) {
            if (s[0] === "M") { cur = [[s[1], s[2]]]; rings.push(cur); x = s[1]; y = s[2]; }
            else if (s[0] === "L") { if (!cur) { cur = []; rings.push(cur); } cur.push([s[1], s[2]]); x = s[1]; y = s[2]; }
            else if (s[0] === "C") for (var i = 1; i <= step; i++) { var t = i / step, u = 1 - t; cur.push([u * u * u * x + 3 * u * u * t * s[1] + 3 * u * t * t * s[3] + t * t * t * s[5], u * u * u * y + 3 * u * u * t * s[2] + 3 * u * t * t * s[4] + t * t * t * s[6]]); if (i === step) { x = s[5]; y = s[6]; } }
            else if (cur && cur.length) { cur.closed = true; x = cur[0][0]; y = cur[0][1]; }
        });
        return rings;
    };
    /** Lets the hand-drawn themes look drawn: each step wobbles a little, always the same way for the same shape. */
    function rough(seg, seed, amp) {
        var h = 7; for (var i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 233280;
        function rnd() { h = (h * 9301 + 49297) % 233280; return (h / 233280 - .5) * 2 * amp; }
        function once() {
            var o = "", x = 0, y = 0, sx = 0, sy = 0;
            function to(nx, ny) { var ln = Math.sqrt((nx - x) * (nx - x) + (ny - y) * (ny - y)), k = Math.min(1.4, ln / 90); o += "Q" + R((x + nx) / 2 + rnd() * k) + " " + R((y + ny) / 2 + rnd() * k) + " " + R(nx + rnd() * .5) + " " + R(ny + rnd() * .5); x = nx; y = ny; }
            seg.forEach(function (s) {
                if (s[0] === "M") { x = sx = s[1]; y = sy = s[2]; o += "M" + R(x + rnd() * .5) + " " + R(y + rnd() * .5); }
                else if (s[0] === "L") to(s[1], s[2]);
                else if (s[0] === "C") { o += "C" + [s[1] + rnd() * .7, s[2] + rnd() * .7, s[3] + rnd() * .7, s[4] + rnd() * .7, s[5] + rnd() * .4, s[6] + rnd() * .4].map(R).join(" "); x = s[5]; y = s[6]; }
                else if (Math.abs(x - sx) + Math.abs(y - sy) > 1) to(sx, sy);
            });
            return o;
        }
        return once() + once();
    }

    // ------------------------------------------------------------ the shape registry
    /** CV.add(category, [[type, name, w, h, outline, {role, box, tx:[x,y,w,h] in %, kw, ...}], ...]) */
    CV.add = function (cat, list) {
        var c = CV.by(CV.cats, cat.id); if (!c) { c = { id: cat.id, name: cat.name, types: [], group: cat.group }; CV.cats.push(c); }
        list.forEach(function (r) {
            var d = { t: r[0], name: r[1], w: r[2], h: r[3], p: r[4], cat: cat.id }; for (var k in r[5] || {}) d[k] = r[5][k];
            CV.defs[d.t] = d; c.types.push(d.t);
        });
    };
    CV.def = function (s) { return CV.defs[s.t] || CV.defs.step; };
    CV.make = function (t, x, y, o) {
        var d = CV.defs[t] || CV.defs.step, s = { id: CV.uid(), t: d.t, x: x || 0, y: y || 0, w: d.w, h: d.h };
        if (d.init) { var i = CV.copy(typeof d.init === "function" ? d.init() : d.init); for (var j in i) s[j] = i[j]; }
        for (var k in o || {}) s[k] = o[k];
        return s;
    };
    CV.join = function (a, b, text, o) {
        var l = { id: CV.uid("l"), k: CV.doc.set.lineKind || "elbow", a: typeof a === "string" ? { s: a } : a, b: typeof b === "string" ? { s: b } : b };
        if (text) l.text = text;
        for (var k in o || {}) l[k] = o[k];
        return l;
    };

    // ------------------------------------------------------------ the look of one shape, theme and own choices together
    /** The colour, thickness and pattern a layer gives to what lies on it. */
    function layerLook(o) { if (!o.ly) return null; var p = CV.drawing || CV.page(), l = p.layers && CV.layer(p, o.ly); return l && (l.c || l.w || l.d) ? l : null; }
    CV.look = function (s) {
        var d = CV.def(s), th = CV.theme(), st = s.st || {}, role = (th.roles && th.roles[d.role || "step"]) || th.roles.step, o = {};
        o.f = st.f != null ? st.f : role.f; o.s = st.s != null ? st.s : role.s; o.c = st.c != null ? st.c : (st.f != null ? null : role.c);
        o.w = st.w != null ? st.w : (role.w != null ? role.w : th.w); o.dash = st.d || role.d || ""; o.op = st.o != null ? st.o : 1;
        o.sh = st.sh != null ? st.sh : th.sh || 0; o.g = st.g != null ? st.g : (d.box ? 0 : th.g || 0); o.g2 = st.g2;
        o.ff = st.ff || th.font; o.fs = st.fs || d.fs || th.fs || 14; o.b = st.b != null ? st.b : (d.b != null ? d.b : th.bold ? 1 : 0); o.i = st.i || 0; o.u = st.u || 0; o.k = st.k || 0;
        o.al = st.al || d.al || "center"; o.va = st.va || d.va || "middle"; o.ls = st.ls || 1.3; o.li = st.li || ""; o.rd = st.rd != null ? st.rd : (d.rd != null ? d.rd : th.rd); o.pd = st.pd != null ? st.pd : 8;
        var ly = layerLook(s); if (ly) { if (ly.c && st.s == null && o.s !== "none") o.s = ly.c; if (ly.w && st.w == null) o.w = ly.w; if (ly.d && !st.d) o.dash = ly.d; }
        o.f = CV.col(o.f, th); o.s = CV.col(o.s, th);
        if (d.lineOnly && st.f == null) o.f = "none";
        if (s._f) o.f = CV.col(s._f, th);
        o.c = o.c ? CV.col(o.c, th) : (o.f === "none" ? th.tx : CV.lum(o.f) > .58 ? th.dark || "#171E3D" : "#FFFFFF");
        if (s._f) o.c = CV.lum(o.f) > .58 ? "#171E3D" : "#FFFFFF";
        if (d.textOnly) { if (st.f == null) o.f = "none"; if (st.s == null) o.s = "none"; if (st.c == null) o.c = CV.col("tx", th); }
        return o;
    };
    CV.parts = function (s) {
        var d = CV.def(s), lk;
        if (s.d) return CV.parse(s.d, s.w, s.h);
        if (d.draw) return d.draw(s, s.w, s.h);
        var p = d.p;
        if (p.indexOf("K%") >= 0) { lk = CV.look(s).rd || 0; p = p.replace(/K%/g, "K0 0 100 100 " + lk); }
        return CV.parse(p, s.w, s.h);
    };
    /** Where the words go, in px inside the shape. */
    CV.textBox = function (s) {
        var d = CV.def(s), t = d.tx, pd = (s.st && s.st.pd != null) ? s.st.pd : 8;
        if (s.tx) return { x: s.w * s.tx[0] / 100, y: s.h * s.tx[1] / 100, w: Math.max(8, s.w * s.tx[2] / 100), h: s.h * s.tx[3] / 100 };        // words that came with their own place
        if (typeof t === "function") return t(s);
        if (d.tb) return { x: -40, y: s.h + 3, w: s.w + 80, h: 200, va: "top" };          // words under a picture
        if (!t) return { x: pd, y: 4, w: Math.max(8, s.w - pd * 2), h: s.h - 8 };
        return { x: s.w * t[0] / 100 + 2, y: s.h * t[1] / 100, w: Math.max(8, s.w * t[2] / 100 - 4), h: s.h * t[3] / 100 };
    };

    // ------------------------------------------------------------ words: measured and wrapped here, so every reader breaks lines the same way
    var mctx = document.createElement("canvas").getContext("2d"), mcache = {}, mcN = 0;
    function measure(t, font) { var k = font + "|" + t, v = mcache[k]; if (v != null) return v; mctx.font = font; v = mctx.measureText(t).width; if (++mcN > 20000) { mcache = {}; mcN = 0; } return (mcache[k] = v); }
    CV.measure = measure; CV.clearMeasure = function () { mcache = {}; };
    CV.fam = function (f) { return "'" + String(f || "Inter").replace(/['"\\<>&]/g, "") + "', 'Noto Sans', 'Nirmala UI', 'Noto Sans Devanagari', sans-serif"; };
    function fontOf(r, lk, k) { return ((r.i != null ? r.i : lk.i) ? "italic " : "") + ((r.b != null ? r.b : lk.b) ? "600 " : "400 ") + R((r.z || lk.fs) * (k || 1)) + "px " + CV.fam(r.f || lk.ff); }
    CV.runs = function (s) { return s.rt && s.rt.length ? s.rt : [{ t: String(s.text == null ? "" : s.text) }]; };
    CV.plain = function (s) { return s.rt && s.rt.length ? s.rt.map(function (r) { return r.t; }).join("") : String(s.text == null ? "" : s.text); };
    /** Puts live values in the words: {{page}}, {{pages}}, {{date}}, {{title}}, {{field name}}. */
    CV.fillIn = function (t, s) {
        if (t.indexOf("{{") < 0) return t;
        return t.replace(/\{\{\s*([^}]+?)\s*\}\}/g, function (m, k) {
            var q = k.toLowerCase(), pg = CV.drawing || CV.page();
            if (q === "page") return String(CV.doc.pages.indexOf(pg) + 1);
            if (q === "pages") return String(CV.doc.pages.filter(function (p) { return !p.back; }).length);
            if (q === "page name") return pg.name;
            if (q === "date") { var d = new Date(); return ("0" + d.getDate()).slice(-2) + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + d.getFullYear(); }
            if (q === "title") { var e = document.getElementById("docTitle"); return (e && e.value) || "Untitled"; }
            if (q === "area" && s) return CV.areaText ? CV.areaText(s) : "";
            var v = s && s.data ? CV.field(s, k) : null; return v == null ? m : String(v);
        });
    };
    CV.field = function (s, name) { var q = String(name).toLowerCase(), k; for (k in s.data || {}) if (k.toLowerCase() === q) return s.data[k]; return null; };
    /** Breaks the words of a shape into lines that fit w: [{ w, h, r: [{ t, x, run }] }] */
    CV.wrap = function (s, w, lk, k) {
        var lines = [], cur = null, li = lk.li, num = 0, first = true; k = k || 1;
        function start() { cur = { w: 0, h: 0, r: [], ind: 0 }; lines.push(cur); if (li && first) { var mk = li === "num" ? (++num) + ". " : "• "; var f = fontOf({}, lk, k), mw = measure(li === "num" ? "00. " : "• ", f); cur.r.push({ t: mk, x: 0, run: {} }); cur.w = mw; cur.ind = mw; } else if (li) { cur.ind = cur.w = measure(li === "num" ? "00. " : "• ", fontOf({}, lk, k)); } first = false; }
        function put(t, run, f, tw) { var last = cur.r[cur.r.length - 1]; if (last && last.run === run && !last.mark) last.t += t; else cur.r.push({ t: t, x: cur.w, run: run }); cur.w += tw; cur.h = Math.max(cur.h, (run.z || lk.fs) * k * lk.ls); }
        first = true; start();
        CV.runs(s).forEach(function (run) {
            var f = fontOf(run, lk, k), t = CV.fillIn(String(run.t), s);
            t.split("\n").forEach(function (para, pi) {
                if (pi) { if (!cur.h) cur.h = lk.fs * k * lk.ls; first = true; start(); }
                (para.match(/\s+|[^\s]+/g) || []).forEach(function (word) {
                    var tw = measure(word, f), sp = /^\s/.test(word);
                    if (!sp && cur.w + tw > w + .5 && cur.w > cur.ind + .1) {
                        var lr = cur.r[cur.r.length - 1]; if (lr) { var tr = lr.t.replace(/\s+$/, ""); if (tr !== lr.t) { cur.w -= measure(lr.t, fontOf(lr.run, lk, k)) - measure(tr, fontOf(lr.run, lk, k)); lr.t = tr; } }
                        start();
                    }
                    if (sp && cur.w <= cur.ind + .1 && pi === 0 && lines.length > 1) return;
                    if (tw > w && !sp && word.length > 3) {              // one very long word: break it where it must
                        var piece = "";
                        for (var c = 0; c < word.length; c++) { if (cur.w + measure(piece + word[c], f) > w && piece) { put(piece, run, f, measure(piece, f)); start(); piece = ""; } piece += word[c]; }
                        if (piece) put(piece, run, f, measure(piece, f)); return;
                    }
                    put(word, run, f, tw);
                });
            });
        });
        lines.forEach(function (l) { if (!l.h) l.h = lk.fs * k * lk.ls; });
        return lines;
    };
    CV.textSize = function (s) { var lk = CV.look(s), b = CV.textBox(s), l = CV.wrap(s, b.w, lk); return { w: Math.max.apply(null, l.map(function (x) { return x.w; })), h: l.reduce(function (a, x) { return a + x.h; }, 0), box: b }; };
    function textSvg(s, lk) {
        if (!CV.plain(s)) return "";
        var b = CV.textBox(s), k = 1, L = CV.wrap(s, b.w, lk), H = L.reduce(function (a, l) { return a + l.h; }, 0);
        if (s.st && s.st.fit) while (H > b.h && k > .45) { k -= .06; L = CV.wrap(s, b.w, lk, k); H = L.reduce(function (a, l) { return a + l.h; }, 0); }
        var va = b.va || lk.va, y = va === "top" ? b.y : va === "bottom" ? b.y + b.h - H : b.y + (b.h - H) / 2, o = "", d = CV.def(s), tc = d.tb && !(s.st && s.st.c) ? CV.theme().tx : lk.c;
        L.forEach(function (l) {
            var x = lk.al === "left" ? b.x : lk.al === "right" ? b.x + b.w - l.w : b.x + (b.w - l.w) / 2, base = y + l.h * .5;
            l.r.forEach(function (r) {
                if (!r.t) return; var u = r.run, z = R((u.z || lk.fs) * k), dec = [(u.u != null ? u.u : lk.u) ? "underline" : "", (u.k != null ? u.k : lk.k) ? "line-through" : ""].join(" ").trim();
                o += "<text x='" + R(x + r.x) + "' y='" + R(base + z * .35 - (u.v === "sup" ? z * .35 : u.v === "sub" ? -z * .15 : 0)) + "' font-size='" + (u.v ? R(z * .7) : z) + "'" + (u.f ? " font-family=\"" + esc(CV.fam(u.f)) + "\"" : "") + ((u.b != null ? u.b : lk.b) ? " font-weight='600'" : "") + ((u.i != null ? u.i : lk.i) ? " font-style='italic'" : "") +
                    (dec ? " text-decoration='" + dec + "'" : "") + (u.c ? " fill='" + CV.col(u.c) + "'" : "") + " xml:space='preserve'>" + esc(r.t) + "</text>";
            });
            y += l.h;
        });
        var turn = s.r && s.st && s.st.up ? " transform='rotate(" + R(-s.r) + " " + R(s.w / 2) + " " + R(s.h / 2) + ")'" : "";
        return "<g class='cv-tx' fill='" + tc + "' font-family=\"" + esc(CV.fam(lk.ff)) + "\"" + turn + ">" + o + "</g>";
    }

    // ------------------------------------------------------------ one shape as SVG
    var DASH = CV.DASH = { dash: "8 5", dot: "2 4", dashdot: "9 4 2 4", longdash: "14 6" };
    function dashAttr(d, w) { return d && DASH[d] ? " stroke-dasharray='" + DASH[d].split(" ").map(function (n) { return R(n * Math.max(.8, w / 1.6)); }).join(" ") + "'" : ""; }
    CV.xform = function (s) {
        var t = "translate(" + R(s.x) + " " + R(s.y) + ")";
        if (s.r) t += " rotate(" + R(s.r) + " " + R(s.w / 2) + " " + R(s.h / 2) + ")";
        return t;
    };
    /** The fill and line of one part of a shape. Marks inside stay readable when the line has the colour of the fill. "1" = the shape's own fill. */
    CV.paint = function (p, i, lk) {
        var ink = lk.s === "none" ? lk.f : lk.s; if (i && (ink === lk.f || ink === "none")) ink = lk.c;
        return { f: p.f === "0" ? "none" : p.f === "s" ? ink : p.f === "t" ? (lk.f === "none" ? "none" : mix(lk.f, ink === "none" ? "#000000" : ink, .16)) : p.f === "w" ? "#FFFFFF" : p.f === "1" ? "1" : CV.col(p.f),
            s: !p.s ? "none" : p.sc ? CV.col(p.sc) : lk.s === "none" ? (p.f === "0" ? ink : "none") : i ? ink : lk.s, w: p.w || lk.w || 1.5 };
    };
    CV.shapeSvg = function (s, opt) {
        opt = opt || {};
        var d = CV.def(s), lk = CV.look(s), th = CV.theme(), o = "", gid = "g" + s.id, fill = lk.f, defs = "", fl = "";
        if (lk.g && lk.f !== "none") {
            var c2 = lk.g2 ? CV.col(lk.g2) : mix(lk.f, "#FFFFFF", .35), dir = { 1: "x1='0' y1='0' x2='0' y2='1'", 2: "x1='0' y1='0' x2='1' y2='0'", 3: "x1='0' y1='0' x2='1' y2='1'" }[lk.g];
            defs = "<defs>" + (dir ? "<linearGradient id='" + gid + "' " + dir + "><stop offset='0' stop-color='" + c2 + "'/><stop offset='1' stop-color='" + lk.f + "'/></linearGradient>" : "<radialGradient id='" + gid + "'><stop offset='0' stop-color='" + c2 + "'/><stop offset='1' stop-color='" + lk.f + "'/></radialGradient>") + "</defs>";
            fill = "url(#" + gid + ")";
        }
        if (s.fx || s.fy) fl = " transform='translate(" + (s.fx ? R(s.w) : 0) + " " + (s.fy ? R(s.h) : 0) + ") scale(" + (s.fx ? -1 : 1) + " " + (s.fy ? -1 : 1) + ")'";
        var parts = CV.parts(s), hand = th.hand && !d.straight;
        if (lk.sh && !d.textOnly && parts[0] && lk.f !== "none") {
            var sd = CV.dstr(parts[0].d);
            o += lk.sh === 2 ? "<path d='" + sd + "' transform='translate(4 5)' fill='" + (lk.s === "none" ? "#1A1F3C" : lk.s) + "' fill-opacity='.9'/>" : [[1, 2, .05, 6], [1, 3, .06, 3.5], [1, 3, .07, 1.5]].map(function (q) { return "<path d='" + sd + "' transform='translate(" + q[0] + " " + q[1] + ")' fill='#141A38' fill-opacity='" + q[2] + "' stroke='#141A38' stroke-opacity='" + q[2] + "' stroke-width='" + q[3] + "' stroke-linejoin='round'/>"; }).join("");
        }
        if (s.t === "picture" && s.img && CV.doc.img[s.img]) {
            var cr = s.crop || [0, 0, 0, 0], iw = s.w / Math.max(.02, 1 - cr[0] - cr[2]), ih = s.h / Math.max(.02, 1 - cr[1] - cr[3]);
            o += "<svg x='0' y='0' width='" + R(s.w) + "' height='" + R(s.h) + "' overflow='hidden'><image href='" + esc(CV.doc.img[s.img]) + "' x='" + R(-cr[0] * iw) + "' y='" + R(-cr[1] * ih) + "' width='" + R(iw) + "' height='" + R(ih) + "' preserveAspectRatio='none'/></svg>";
            if (lk.s !== "none" && s.st && s.st.s) o += "<rect width='" + R(s.w) + "' height='" + R(s.h) + "' fill='none' stroke='" + lk.s + "' stroke-width='" + lk.w + "'/>";
        } else parts.forEach(function (p, i) {
            var pt = CV.paint(p, i, lk), f = pt.f === "1" ? fill : pt.f, ds = CV.dstr(p.d), st = pt.s, w = pt.w;
            if (hand && st !== "none") {
                if (f !== "none") o += "<path d='" + ds + "' fill='" + f + "'/>";
                o += "<path d='" + rough(p.d, s.id + i, Math.min(5, Math.max(1.6, Math.min(s.w, s.h) / 22))) + "' fill='none' stroke='" + st + "' stroke-width='" + R(w * .75) + "' stroke-linecap='round'" + dashAttr(lk.dash, w) + "/>";
            } else o += "<path d='" + ds + "' fill='" + f + "'" + (st === "none" ? "" : " stroke='" + st + "' stroke-width='" + w + "' stroke-linejoin='round'" + (d.cap ? " stroke-linecap='" + d.cap + "'" : "") + dashAttr(lk.dash, w)) + "/>";
        });
        var body = fl ? "<g" + fl + ">" + o + "</g>" : o; if (lk.op < 1) body = "<g opacity='" + lk.op + "'>" + body + "</g>";      // the words stay easy to read
        if (d.extra) body += d.extra(s, lk);
        if (!opt.noText && CV.editing !== s.id && !d.ownText) body += textSvg(s, lk);
        if (opt.badges !== false && CV.badges) body += CV.badges(s, lk);
        if (opt.inner) return defs + body;
        return "<g data-id='" + esc(s.id) + "' class='cv-s'" + (s.alt ? " role='img' aria-label='" + esc(s.alt) + "'" : s.deco ? " aria-hidden='true'" : "") + " transform='" + CV.xform(s) + "'>" + defs + body + "</g>";
    };

    // ------------------------------------------------------------ points on a shape
    CV.center = function (s) { return { x: s.x + s.w / 2, y: s.y + s.h / 2 }; };
    /** From inside the shape (px) to the page, with its turn. */
    CV.toPage = function (s, x, y) {
        if (!s.r) return { x: s.x + x, y: s.y + y };
        var a = s.r * Math.PI / 180, cx = s.w / 2, cy = s.h / 2, dx = x - cx, dy = y - cy;
        return { x: s.x + cx + dx * Math.cos(a) - dy * Math.sin(a), y: s.y + cy + dx * Math.sin(a) + dy * Math.cos(a) };
    };
    CV.toShape = function (s, x, y) {
        if (!s.r) return { x: x - s.x, y: y - s.y };
        var a = -s.r * Math.PI / 180, c = CV.center(s), dx = x - c.x, dy = y - c.y;
        return { x: s.w / 2 + dx * Math.cos(a) - dy * Math.sin(a), y: s.h / 2 + dx * Math.sin(a) + dy * Math.cos(a) };
    };
    CV.box = function (s) {
        if (!s.r) return { x: s.x, y: s.y, w: s.w, h: s.h };
        var p = [[0, 0], [s.w, 0], [s.w, s.h], [0, s.h]].map(function (q) { return CV.toPage(s, q[0], q[1]); }), xs = p.map(function (q) { return q.x; }), ys = p.map(function (q) { return q.y; });
        var x = Math.min.apply(null, xs), y = Math.min.apply(null, ys); return { x: x, y: y, w: Math.max.apply(null, xs) - x, h: Math.max.apply(null, ys) - y };
    };
    CV.bounds = function (list, pg) {
        var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        list.forEach(function (o) {
            var b;
            if (o.a) { (o._p || CV.route(o, pg)).forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }); return; }
            b = CV.box(o); if (CV.def(o).tb && CV.plain(o)) b.h += 24; if (o.t === "r-rack" && CV.plain(o)) { b.y -= 24; b.h += 24; }
            x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
        });
        return x0 > x1 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    };
    var ringCache = {}, ringN = 0;
    CV.ring = function (s) {
        var key = [s.t, s.d || "", R(s.w), R(s.h), s.fx ? 1 : 0, s.fy ? 1 : 0, (s.st && s.st.rd) || "", CV.def(s).draw ? JSON.stringify([s.lanes, s.phases, s.v]) : ""].join("|");
        if (ringCache[key]) return ringCache[key];
        var p = CV.parts(s)[0], r = p ? CV.flat(p.d, 10)[0] : null; if (!r || r.length < 3 || CV.def(s).lineOnly || CV.def(s).tb) r = [[0, 0], [s.w, 0], [s.w, s.h], [0, s.h]];
        r = r.map(function (q) { return [s.fx ? s.w - q[0] : q[0], s.fy ? s.h - q[1] : q[1]]; });
        if (++ringN > 3000) { ringCache = {}; ringN = 0; }
        return (ringCache[key] = r);
    };
    /** Where a ray from (ox, oy) inside the shape towards (dx, dy) leaves its outline. */
    function hit(ring, ox, oy, dx, dy) {
        var best = null;
        for (var i = 0; i < ring.length; i++) {
            var a = ring[i], b = ring[(i + 1) % ring.length], ex = b[0] - a[0], ey = b[1] - a[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
            var t = ((a[0] - ox) * ey - (a[1] - oy) * ex) / den, u = ((a[0] - ox) * dy - (a[1] - oy) * dx) / den;
            if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6 && (best == null || t > best)) best = t;
        }
        return best == null ? null : [ox + dx * best, oy + dy * best];
    }
    var DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];      // 0 top, 1 right, 2 bottom, 3 left
    /** The joining points of a shape: four sides, then the points the person added. [{ x, y, d }] on the page. */
    CV.points = function (s) {
        var ring = CV.ring(s), cx = s.w / 2, cy = s.h / 2, d = CV.def(s), q = Math.round((s.r || 0) / 90), out = DIR.map(function (v, i) {
            var p = d.pts ? [d.pts[i][0] * s.w / 100, d.pts[i][1] * s.h / 100] : hit(ring, cx, cy, v[0], v[1]) || [cx + v[0] * cx, cy + v[1] * cy], g = CV.toPage(s, p[0], p[1]);
            g.d = ((i + q) % 4 + 4) % 4; return g;
        });
        (s.cp || []).forEach(function (c) { var g = CV.toPage(s, c[0] * s.w, c[1] * s.h), dx = c[0] - .5, dy = c[1] - .5; g.d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0); g.d = ((g.d + q) % 4 + 4) % 4; out.push(g); });
        return out;
    };
    /** The point on the edge in the direction of (px, py) on the page, for straight and curved lines. */
    CV.edge = function (s, px, py) {
        var l = CV.toShape(s, px, py), cx = s.w / 2, cy = s.h / 2, dx = l.x - cx, dy = l.y - cy; if (Math.abs(dx) + Math.abs(dy) < .01) dx = 1;
        var p = hit(CV.ring(s), cx, cy, dx, dy) || [cx, cy], g = CV.toPage(s, p[0], p[1]);
        return g;
    };

    // ------------------------------------------------------------ joined lines: the way from one shape to the other
    var STUB = 18, PAD = 12;
    function blockers(pg, a, b) {
        var x0 = Math.min(a.x, b.x) - 260, x1 = Math.max(a.x, b.x) + 260, y0 = Math.min(a.y, b.y) - 260, y1 = Math.max(a.y, b.y) + 260, o = [];
        (pg._bx || (pg._bx = pg.shapes.filter(function (s) { var d = CV.def(s); return !(d.box || d.textOnly || d.lineOnly || d.free) && !CV.hidden(s); }).map(function (s) { var x = CV.box(s); if (CV.def(s).tb && CV.plain(s)) x.h += 20; x.id = s.id; return x; }))).forEach(function (r) { if (!(r.x < x1 && r.x + r.w > x0 && r.y < y1 && r.y + r.h > y0)) return;
            var e = a.s && a.s.id === r.id ? a : b.s && b.s.id === r.id ? b : null, q = r;
            if (e) { q = { x: r.x, y: r.y, w: r.w, h: r.h, id: r.id }; (e.pts || [e]).forEach(function (t) { if (t.d === 0 && t.y > q.y && t.y < q.y + q.h * .5) { q.h -= t.y - q.y; q.y = t.y; } if (t.d === 2 && t.y < q.y + q.h && t.y > q.y + q.h * .5) q.h = t.y - q.y; if (t.d === 3 && t.x > q.x && t.x < q.x + q.w * .5) { q.w -= t.x - q.x; q.x = t.x; } if (t.d === 1 && t.x < q.x + q.w && t.x > q.x + q.w * .5) q.w = t.x - q.x; }); }
            o.push(q);
        });
        return o;
    }
    function crosses(p, q, r) {
        var x0 = Math.min(p[0], q[0]), x1 = Math.max(p[0], q[0]), y0 = Math.min(p[1], q[1]), y1 = Math.max(p[1], q[1]);
        return x1 > r.x + 1 && x0 < r.x + r.w - 1 && y1 > r.y + 1 && y0 < r.y + r.h - 1;
    }
    function clean(p) {
        var o = [p[0]];
        for (var i = 1; i < p.length; i++) {
            var a = o[o.length - 1], b = p[i], c = p[i + 1]; if (Math.abs(a[0] - b[0]) < .5 && Math.abs(a[1] - b[1]) < .5 && c) continue;
            if (c && ((Math.abs(a[0] - b[0]) < .5 && Math.abs(b[0] - c[0]) < .5) || (Math.abs(a[1] - b[1]) < .5 && Math.abs(b[1] - c[1]) < .5))) continue;
            o.push(b);
        }
        return o;
    }
    function cost(p, blk, ends) {
        var len = 0, hits = 0, i, j;
        for (i = 1; i < p.length; i++) {
            len += Math.abs(p[i][0] - p[i - 1][0]) + Math.abs(p[i][1] - p[i - 1][1]);
            if (i > 1) { var ax = p[i - 1][0] - p[i - 2][0], ay = p[i - 1][1] - p[i - 2][1], bx = p[i][0] - p[i - 1][0], by = p[i][1] - p[i - 1][1]; if (ax * bx + ay * by < -.01) hits += 3; }     // turning straight back
            for (j = 0; j < blk.length; j++) if (crosses(p[i - 1], p[i], blk[j])) hits++;
        }
        return len + clean(p).length * 42 + hits * 4000;
    }
    function tryAll(a, da, b, db, blk) {
        var A = [a.x, a.y], B = [b.x, b.y], sa = [a.x + DIR[da][0] * STUB, a.y + DIR[da][1] * STUB], sb = [b.x + DIR[db][0] * STUB, b.y + DIR[db][1] * STUB], mx = (sa[0] + sb[0]) / 2, my = (sa[1] + sb[1]) / 2, best = null, bc = 1e12;
        [[A, sa, [sb[0], sa[1]], sb, B], [A, sa, [sa[0], sb[1]], sb, B], [A, sa, [mx, sa[1]], [mx, sb[1]], sb, B], [A, sa, [sa[0], my], [sb[0], my], sb, B]].forEach(function (p) { var c = cost(p, blk); if (c < bc) { bc = c; best = p; } });
        return { p: best, c: bc };
    }
    /** The long way round: the shortest path with few turns through the lanes between shapes. */
    function find(a, da, b, db, blk) {
        var sa = [a.x + DIR[da][0] * STUB, a.y + DIR[da][1] * STUB], sb = [b.x + DIR[db][0] * STUB, b.y + DIR[db][1] * STUB], xs = {}, ys = {};
        [sa, sb].forEach(function (p) { xs[R(p[0])] = 1; ys[R(p[1])] = 1; }); xs[R((sa[0] + sb[0]) / 2)] = 1; ys[R((sa[1] + sb[1]) / 2)] = 1;
        blk.forEach(function (r) { xs[R(r.x - PAD)] = 1; xs[R(r.x + r.w + PAD)] = 1; ys[R(r.y - PAD)] = 1; ys[R(r.y + r.h + PAD)] = 1; });
        var X = Object.keys(xs).map(Number).sort(function (m, n) { return m - n; }), Y = Object.keys(ys).map(Number).sort(function (m, n) { return m - n; }), W = X.length, H = Y.length;
        if (W * H > 6400) return null;
        var i0 = X.indexOf(R(sa[0])), j0 = Y.indexOf(R(sa[1])), i1 = X.indexOf(R(sb[0])), j1 = Y.indexOf(R(sb[1])), N = W * H * 4, dist = new Float64Array(N), from = new Int32Array(N), done = new Uint8Array(N), k;
        for (k = 0; k < N; k++) { dist[k] = 1e15; from[k] = -1; }
        function free(p, q) { for (var n = 0; n < blk.length; n++) if (crosses(p, q, blk[n])) return false; return true; }
        var heap = [], s0 = (j0 * W + i0) * 4 + da; dist[s0] = 0;
        function push(n, f) { heap.push([f, n]); var c = heap.length - 1; while (c > 0) { var u = (c - 1) >> 1; if (heap[u][0] <= heap[c][0]) break; var t = heap[u]; heap[u] = heap[c]; heap[c] = t; c = u; } }
        function pop() { var top = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; var c = 0; for (;;) { var q = 2 * c + 1; if (q >= heap.length) break; if (q + 1 < heap.length && heap[q + 1][0] < heap[q][0]) q++; if (heap[q][0] >= heap[c][0]) break; var t = heap[q]; heap[q] = heap[c]; heap[c] = t; c = q; } } return top[1]; }
        push(s0, 0); var end = -1, back = (db + 2) % 4;
        while (heap.length) {
            var n = pop(); if (done[n]) continue; done[n] = 1;
            var d = n % 4, cell = (n - d) / 4, i = cell % W, j = (cell - i) / W;
            if (i === i1 && j === j1) { end = n; break; }
            for (var e = 0; e < 4; e++) {
                if (e === (d + 2) % 4) continue; var ni = i + DIR[e][0], nj = j + DIR[e][1]; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
                var m = (nj * W + ni) * 4 + e; if (done[m]) continue; if (!free([X[i], Y[j]], [X[ni], Y[nj]])) continue;
                var g = dist[n] + Math.abs(X[ni] - X[i]) + Math.abs(Y[nj] - Y[j]) + (e !== d ? 42 : 0) + (ni === i1 && nj === j1 && e !== back ? 42 : 0);
                if (g < dist[m]) { dist[m] = g; from[m] = n; push(m, g + Math.abs(X[ni] - sb[0]) + Math.abs(Y[nj] - sb[1])); }
            }
        }
        if (end < 0) return null;
        var path = [[b.x, b.y]]; while (end >= 0) { var c0 = (end - end % 4) / 4; path.push([X[c0 % W], Y[(c0 - c0 % W) / W]]); end = from[end]; }
        path.push([a.x, a.y]); return path.reverse();
    }
    /** An end of a line on the page: a fixed joining point, or the shape as a whole (the best side is picked). */
    function endOf(e, pg) {
        var s = e.s ? CV.by(pg.shapes, e.s) : null;
        if (!s) return { x: e.x || 0, y: e.y || 0, free: true };
        var pt = CV.points(s);
        if (e.p != null && pt[e.p]) return { s: s, x: pt[e.p].x, y: pt[e.p].y, d: pt[e.p].d, fixed: true };
        if (CV.def(s).tb && !s.r && pt[2].d === 2 && CV.plain(s)) pt[2].y += 21;                 // below the words that stand under a picture
        return { s: s, pts: pt.slice(0, 4), x: CV.center(s).x, y: CV.center(s).y };
    }
    CV.endOf = endOf;
    /** A straight line that comes from below stops under the words of a picture. */
    function under(e, p, to) {
        if (!e.s || e.fixed || e.s.r || !CV.def(e.s).tb || !CV.plain(e.s)) return p; var y = e.s.y + e.s.h, dy = to[1] - e.y; if (dy <= 0 || p.y < y - e.s.h * .3) return p;
        var x = e.x + (to[0] - e.x) * (y + 21 - e.y) / dy; return Math.abs(x - e.x) < e.s.w / 2 + 14 && to[1] > y + 30 ? { x: x, y: y + 21 } : p;
    }
    /** Lines between the same two shapes stand a little apart. */
    function apart(l, pg) {
        if (!l.a.s || !l.b.s) return 0;
        if (!pg._pair) { pg._pair = {}; pg.lines.forEach(function (q) { if (q.a.s && q.b.s) { var k = q.a.s < q.b.s ? q.a.s + q.b.s : q.b.s + q.a.s; (pg._pair[k] = pg._pair[k] || []).push(q.id); } }); }
        var g = pg._pair[l.a.s < l.b.s ? l.a.s + l.b.s : l.b.s + l.a.s] || [], i = g.indexOf(l.id); return g.length < 2 || i < 0 ? 0 : (i - (g.length - 1) / 2) * 18;
    }
    function shift(p, off) { return { x: p.x + (p.d % 2 ? 0 : off), y: p.y + (p.d % 2 ? off : 0), d: p.d }; }
    CV.stale = function (pg) { pg = pg || CV.page(); delete pg._bx; delete pg._pair; delete pg._at; pg.lines.forEach(function (l) { delete l._p; }); };
    function sideOf(p, q) { return Math.abs(p[0] - q[0]) > Math.abs(p[1] - q[1]) ? (q[0] > p[0] ? 1 : 3) : (q[1] > p[1] ? 2 : 0); }
    /** Arrows that arrive and arrows that leave take different sides, and the answers of a question each take their own. */
    function sidesUsed(l, pg, a, b) {
        var u = { a: {}, b: {} }, tail = !(l.st && l.st.h2 === "none"); if (!tail || !a.pts && !b.pts) return u;
        var ask = a.s && /decision|xor|gate/.test(a.s.t + CV.def(a.s).role);
        if (!pg._at) { pg._at = {}; pg.lines.forEach(function (q, i) { q._n = i; [q.a.s, q.b.s].forEach(function (z, k) { if (z && !(k && q.a.s === q.b.s)) (pg._at[z] = pg._at[z] || []).push(q); }); }); }
        (pg._at[l.a.s] || []).forEach(function (q) { if (q === l || !(q._n < l._n) || !q._p || q.st && q.st.h2 === "none") return; if (q.b.s === l.a.s) u.a[q._sb] = 110; else if (ask && q.a.s === l.a.s) u.a[q._sa] = Math.max(u.a[q._sa] || 0, 130); });
        (pg._at[l.b.s] || []).forEach(function (q) { if (q === l || !(q._n < l._n) || !q._p || q.st && q.st.h2 === "none") return; if (q.a.s === l.b.s) u.b[q._sa] = 110; });
        return u;
    }
    /** Takes out tiny steps, and moves the middle part aside when it would lie on another line. */
    function own(p, l, pg, a, b, blk) {
        function soft(e) { return e.pts && !/decision|xor|tri|diamond/.test(e.s.t + CV.def(e.s).role); }
        var n = p.length, hz;
        if (n === 4) {
            hz = Math.abs(p[1][1] - p[0][1]) < .5; var k = hz ? 1 : 0, j = p[2][k] - p[1][k], sa = soft(a), sb = soft(b);
            if (Math.abs(j) <= 20 && (sa || sb) && (p[1][1 - k] - p[0][1 - k]) * (p[3][1 - k] - p[2][1 - k]) > 0) { var at = sa && sb ? (p[0][k] + p[3][k]) / 2 : sa ? p[3][k] : p[0][k], u = p[0].slice(), v = p[3].slice(); u[k] = v[k] = at; return [u, v]; }
        }
        if (n < 4 || pg.lines.length > 1500) return p;
        if (l._n == null) pg.lines.forEach(function (q, i) { q._n = i; });
        function busy(A, B) {
            var up = Math.abs(A[0] - B[0]) < .5, k = up ? 0 : 1, lo = Math.min(A[1 - k], B[1 - k]) - 6, hi = Math.max(A[1 - k], B[1 - k]) + 6;
            for (var i = 0; i < pg.lines.length && i < l._n; i++) { var q = pg.lines[i], w = q._p; if (!w || q === l || q.k === "straight" || q.k === "curve" || q.a.s === l.a.s || q.b.s === l.b.s) continue; for (var m = 1; m < w.length; m++) if (Math.abs(w[m][k] - A[k]) < 5 && Math.abs(w[m - 1][k] - A[k]) < 5 && Math.min(w[m][1 - k], w[m - 1][1 - k]) < hi && Math.max(w[m][1 - k], w[m - 1][1 - k]) > lo) return true; }
            return false;
        }
        for (var i = 1; i < n - 2; i++) {
            var A = p[i], B = p[i + 1]; if (!busy(A, B)) continue; var kk = Math.abs(A[0] - B[0]) < .5 ? 0 : 1, done = false;
            [12, -12, 24, -24].forEach(function (o) {
                if (done) return; var c = p.map(function (z) { return z.slice(); }); c[i][kk] += o; c[i + 1][kk] += o;
                if ((c[i][kk] - p[i - 1][kk]) * (p[i][kk] - p[i - 1][kk]) <= 0 && i === 1 || (c[i + 1][kk] - p[i + 2][kk]) * (p[i + 1][kk] - p[i + 2][kk]) <= 0 && i === n - 3 || busy(c[i], c[i + 1])) return;
                if (i === n - 3 && Math.abs(c[i + 1][kk] - p[i + 2][kk]) < 12) return;
                if (cost(c, blk) - cost(p, blk) < 3000) { p = c; done = true; }
            });
        }
        return p;
    }
    /** The points a line passes through. Kept in l._p until something moves. */
    CV.route = function (l, pg) {
        pg = pg || CV.page();
        if (l._p) return l._p;
        var a = endOf(l.a, pg), b = endOf(l.b, pg), off = apart(l, pg), out, via = l.pts || [];
        if (a.s && b.s && a.s === b.s) {                                                     // back to itself
            var q = CV.points(a.s), t = q[0], r = q[1];
            out = [[r.x, r.y], [r.x + 26, r.y], [r.x + 26, t.y - 26], [t.x, t.y - 26], [t.x, t.y]]; return (l._p = out);
        }
        if (l.k === "straight" || l.k === "curve") {
            var first = via[0] || [b.x, b.y], last = via[via.length - 1] || [a.x, a.y], pa = a, pb = b;
            if (a.s && !a.fixed) pa = CV.edge(a.s, first[0], first[1]); if (b.s && !b.fixed) pb = CV.edge(b.s, last[0], last[1]);
            pa = under(a, pa, first); pb = under(b, pb, last);
            if (off && !via.length) { var dx = b.x - a.x, dy = b.y - a.y, ln = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / ln * off * (l.a.s < l.b.s ? 1 : -1), ny = dx / ln * off * (l.a.s < l.b.s ? 1 : -1); pa = { x: pa.x + nx, y: pa.y + ny }; pb = { x: pb.x + nx, y: pb.y + ny }; }
            return (l._p = [[pa.x, pa.y]].concat(via.map(function (v) { return [v[0], v[1]]; }), [[pb.x, pb.y]]));
        }
        if (via.length) {                                                                     // the person chose the way
            var side = function (e, to) { if (!e.s || e.fixed) return e; var best = null, bd = 1e12; e.pts.forEach(function (p) { var hx = (to[0] - p.x) * DIR[p.d][0] + (to[1] - p.y) * DIR[p.d][1], c = Math.abs(to[0] - p.x) + Math.abs(to[1] - p.y) + (hx < 0 ? 500 : 0); if (c < bd) { bd = c; best = p; } }); return best; };
            var s1 = side(a, via[0]), s2 = side(b, via[via.length - 1]), pts = [[s1.x, s1.y]], hz = s1.d != null ? s1.d % 2 === 1 : Math.abs(via[0][0] - s1.x) > Math.abs(via[0][1] - s1.y);
            via.concat([[s2.x, s2.y]]).forEach(function (v, i, all) {
                var p = pts[pts.length - 1], endHz = i === all.length - 1 && s2.d != null ? s2.d % 2 === 1 : null;
                if (Math.abs(p[0] - v[0]) > .5 && Math.abs(p[1] - v[1]) > .5) {
                    if (endHz === hz) { if (hz) { var m = (p[0] + v[0]) / 2; pts.push([m, p[1]], [m, v[1]]); } else { var m2 = (p[1] + v[1]) / 2; pts.push([p[0], m2], [v[0], m2]); } }
                    else { pts.push(hz ? [v[0], p[1]] : [p[0], v[1]]); hz = !hz; }
                } else hz = Math.abs(p[0] - v[0]) > .5;
                pts.push([v[0], v[1]]);
            });
            return (l._p = clean(pts));
        }
        var used = sidesUsed(l, pg, a, b), blk = blockers(pg, a, b), As = a.pts ? a.pts : [a], Bs = b.pts ? b.pts : [b], best = null, bi = null;
        As.forEach(function (p) {
            var pd = p.d != null ? [p.d] : [0, 1, 2, 3];
            pd.forEach(function (da) {
                Bs.forEach(function (u) {
                    (u.d != null ? [u.d] : [0, 1, 2, 3]).forEach(function (db) {
                        var p1 = shift({ x: p.x, y: p.y, d: da }, off), p2 = shift({ x: u.x, y: u.y, d: db }, off), t = tryAll(p1, da, p2, db, blk);
                        // reads best from left to right and top to bottom, and goes out of a decision by its corners
                        if (a.pts && b.pts) { var dx = b.x - a.x, dy = b.y - a.y; if (pg.dir === "tb" && Math.abs(dy) > 30 && (dy > 0 ? da === 2 && db === 0 : da === 0 && db === 2)) t.c -= l.st && l.st.h2 === "none" ? 260 : 60; else if (pg.dir !== "tb" && Math.abs(dx) > 30 && (dx > 0 ? da === 1 && db === 3 : da === 3 && db === 1)) t.c -= 24; }
                        if (a.pts) t.c += used.a[da] || 0; if (b.pts) t.c += used.b[db] || 0;
                        if (!best || t.c < best.c) { best = t; bi = [p1, da, p2, db]; }
                    });
                });
            });
        });
        if (best.c >= 4000) {
            var alt = null, ac = 1e12;
            (a.fixed || !a.pts ? [bi[1]] : [bi[1], (bi[1] + 1) % 4, (bi[1] + 3) % 4]).forEach(function (da) {
                (b.fixed || !b.pts ? [bi[3]] : [bi[3], (bi[3] + 1) % 4, (bi[3] + 3) % 4]).forEach(function (db) {
                    var p1 = a.pts ? a.pts.filter(function (z) { return z.d === da; })[0] || bi[0] : bi[0], p2 = b.pts ? b.pts.filter(function (z) { return z.d === db; })[0] || bi[2] : bi[2];
                    var w = find(p1, da, p2, db, blk); if (w) { var c = cost(w, blk); if (c < ac) { ac = c; alt = w; } }
                });
            });
            if (alt && ac < best.c) best = { p: alt, c: ac };
        }
        var out2 = own(clean(best.p), l, pg, a, b, blk); l._sa = sideOf(out2[0], out2[1]); l._sb = sideOf(out2[out2.length - 1], out2[out2.length - 2]);
        return (l._p = out2);
    };

    // ------------------------------------------------------------ one line as SVG
    CV.lineLook = function (l) {
        var th = CV.theme(), st = l.st || {}, o = { s: CV.col(l._f || st.s || th.line || "ln"), w: st.w || th.lw || 1.6, dash: st.d || (l.k0 === "note" ? "dash" : ""), op: st.o != null ? st.o : 1, h1: st.h1 || "none", h2: st.h2 || "arrow", hs: st.hs || 1, ff: st.ff || th.font, fs: st.fs || 13, c: st.c ? CV.col(st.c) : CV.col(th.lineText || "ln-10"), b: st.b != null ? st.b : 1, i: st.i || 0, rd: st.rd != null ? st.rd : (th.corner || 0), jump: st.j }, ly = layerLook(l);
        if (ly) { if (ly.c && !st.s && !l._f) o.s = CV.col(ly.c); if (ly.w && !st.w) o.w = ly.w; if (ly.d && !st.d) o.dash = ly.d; }
        return o;
    };
    /* Line ends: [back-off so the line stops at the shape, the drawing with its tip at 0,0 pointing right, filled?] */
    CV.HEADS = {
        none: null, arrow: [7, "M0 0L-9 -4.2L-9 4.2Z", 1], open: [0, "M-9 -5L0 0L-9 5", 0], big: [10, "M0 0L-13 -6.5L-13 6.5Z", 1], hollow: [12, "M0 0L-13 -6.5L-13 6.5Z", 2], diamond: [14, "M0 0L-8 -4.5L-16 0L-8 4.5Z", 1], diamond0: [14, "M0 0L-8 -4.5L-16 0L-8 4.5Z", 2],
        dot: [4, "M0 0A4 4 0 1 1 -8 0A4 4 0 1 1 0 0Z", 1], ring: [8, "M0 0A4 4 0 1 1 -8 0A4 4 0 1 1 0 0Z", 2], bar: [0, "M-5 -6L-5 6", 0], half: [0, "M-10 -6L0 0", 0], cross: [0, "M-12 -5L-4 5M-12 5L-4 -5", 0],
        one: [0, "M-6 -6L-6 6M-11 -6L-11 6", 0], many: [0, "M0 -7L-12 0L0 7", 0], oneMany: [0, "M0 -7L-12 0L0 7M-15 -7L-15 7", 0], zeroMany: [0, "M0 -7L-12 0L0 7M-12 0A4 4 0 1 1 -20 0A4 4 0 1 1 -12 0Z", 2], zeroOne: [0, "M-6 -6L-6 6M-9 0A4 4 0 1 1 -17 0A4 4 0 1 1 -9 0Z", 2]
    };
    CV.HEADNAMES = [["none", "None"], ["arrow", "Arrow"], ["open", "Open arrow"], ["big", "Large arrow"], ["hollow", "Hollow arrow"], ["half", "Half arrow"], ["dot", "Dot"], ["ring", "Ring"], ["diamond", "Diamond"], ["diamond0", "Hollow diamond"], ["bar", "Bar"], ["cross", "Cross"], ["one", "Exactly one"], ["many", "Many"], ["oneMany", "One or many"], ["zeroOne", "None or one"], ["zeroMany", "None or many"]];
    function head(kind, x, y, ang, lk) {
        var h = CV.HEADS[kind]; if (!h) return "";
        return "<path d='" + h[1] + "' transform='translate(" + R(x) + " " + R(y) + ") rotate(" + R(ang) + ") scale(" + R((.7 + lk.w * .19) * lk.hs) + ")' fill='" + (h[2] === 1 ? lk.s : h[2] === 2 ? "#FFFFFF" : "none") + "' stroke='" + lk.s + "' stroke-width='" + (h[2] === 1 ? .6 : 1.6) + "' stroke-linejoin='round' stroke-linecap='round'/>";
    }
    function back(p, q, by) { var dx = q[0] - p[0], dy = q[1] - p[1], n = Math.sqrt(dx * dx + dy * dy) || 1; by = Math.min(by, n * .8); return [q[0] - dx / n * by, q[1] - dy / n * by]; }
    /** Curved lines leave their shapes straight and bend smoothly through their points. */
    function curve(p, l, pg) {
        if (p.length === 2) {
            var a = endOf(l.a, pg), b = endOf(l.b, pg), A = p[0], B = p[1], dx = B[0] - A[0], dy = B[1] - A[1], hz = Math.abs(dx) >= Math.abs(dy), m = l.bow != null ? l.bow : .5, c1, c2;
            if (l.arc) { var ln = Math.sqrt(dx * dx + dy * dy) || 1, h = l.arc * ln, q = [(A[0] + B[0]) / 2 - dy / ln * h, (A[1] + B[1]) / 2 + dx / ln * h]; return [["M", A[0], A[1]], ["C", A[0] + (q[0] - A[0]) * 2 / 3, A[1] + (q[1] - A[1]) * 2 / 3, B[0] + (q[0] - B[0]) * 2 / 3, B[1] + (q[1] - B[1]) * 2 / 3, B[0], B[1]]]; }
            var da = a.d != null ? DIR[a.d] : hz ? [dx > 0 ? 1 : -1, 0] : [0, dy > 0 ? 1 : -1], db = b.d != null ? DIR[b.d] : hz ? [dx > 0 ? -1 : 1, 0] : [0, dy > 0 ? -1 : 1], k = Math.max(20, (Math.abs(dx) + Math.abs(dy)) * m * .7);
            c1 = [A[0] + da[0] * k, A[1] + da[1] * k]; c2 = [B[0] + db[0] * k, B[1] + db[1] * k];
            return [["M", A[0], A[1]], ["C", c1[0], c1[1], c2[0], c2[1], B[0], B[1]]];
        }
        var o = [["M", p[0][0], p[0][1]]];
        for (var i = 0; i < p.length - 1; i++) { var p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2; o.push(["C", p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]]); }
        return o;
    }
    /** The drawn way of a line: steps with rounded corners and small bridges where it passes over another line. */
    CV.linePath = function (l, pg, lk) {
        var p = CV.route(l, pg).map(function (q) { return q.slice(); }), n = p.length, h1 = CV.HEADS[lk.h1], h2 = CV.HEADS[lk.h2], sc = (.7 + lk.w * .19) * lk.hs;
        if (l.k === "curve") {
            var seg = curve(p, l, pg), f = seg[1], e = seg[seg.length - 1], a1 = Math.atan2(p[0][1] - f[2], p[0][0] - f[1]) * 180 / Math.PI, a2 = Math.atan2(e[6] - e[4], e[5] - e[3]) * 180 / Math.PI;
            if (h2) { var q2 = back([e[3], e[4]], [e[5], e[6]], h2[0] * sc); e[5] = q2[0]; e[6] = q2[1]; } if (h1) { var q1 = back([f[1], f[2]], [seg[0][1], seg[0][2]], h1[0] * sc); seg[0][1] = q1[0]; seg[0][2] = q1[1]; }
            return { d: seg, a1: a1, a2: a2, p: p };
        }
        var ang1 = Math.atan2(p[0][1] - p[1][1], p[0][0] - p[1][0]) * 180 / Math.PI, ang2 = Math.atan2(p[n - 1][1] - p[n - 2][1], p[n - 1][0] - p[n - 2][0]) * 180 / Math.PI, full = p.map(function (q) { return q.slice(); });
        if (h2) p[n - 1] = back(p[n - 2], p[n - 1], h2[0] * sc); if (h1) p[0] = back(p[1], p[0], h1[0] * sc);
        var o = [["M", p[0][0], p[0][1]]], jumps = (l._j || []);
        for (var i = 1; i < n; i++) {
            var A = p[i - 1], B = p[i], C = p[i + 1], from = o[o.length - 1], js = jumps.filter(function (j) { return j[0] === i; }).sort(function (m, k) { return Math.abs(m[1] - A[0]) - Math.abs(k[1] - A[0]); }), dir = B[0] > A[0] ? 1 : -1;
            js.forEach(function (j) { var x = j[1], y = A[1], r = 5; o.push(["L", x - dir * r, y], ["C", x - dir * r, y - r * 1.3, x + dir * r, y - r * 1.3, x + dir * r, y]); });
            if (C && lk.rd && l.k !== "straight") {
                var r1 = Math.min(lk.rd, Math.sqrt(Math.pow(B[0] - A[0], 2) + Math.pow(B[1] - A[1], 2)) / 2, Math.sqrt(Math.pow(C[0] - B[0], 2) + Math.pow(C[1] - B[1], 2)) / 2), u = back(A, B, r1), v = back(C, B, r1);
                o.push(["L", u[0], u[1]], ["C", u[0] + (B[0] - u[0]) * K, u[1] + (B[1] - u[1]) * K, v[0] + (B[0] - v[0]) * K, v[1] + (B[1] - v[1]) * K, v[0], v[1]]);
            } else o.push(["L", B[0], B[1]]);
        }
        return { d: o, a1: ang1, a2: ang2, p: full };
    };
    /** A point part of the way along a line: t from 0 to 1. Gives { x, y, hz }. */
    CV.along = function (l, pg, t) {
        var lk = CV.lineLook(l), pts = l.k === "curve" ? CV.flat(CV.linePath(l, pg, lk).d, 24)[0] : CV.route(l, pg), tot = 0, i, ds = [];
        for (i = 1; i < pts.length; i++) { var d = Math.sqrt(Math.pow(pts[i][0] - pts[i - 1][0], 2) + Math.pow(pts[i][1] - pts[i - 1][1], 2)); ds.push(d); tot += d; }
        var at = tot * t; for (i = 0; i < ds.length; i++) { if (at <= ds[i] || i === ds.length - 1) { var u = ds[i] ? Math.min(1, at / ds[i]) : 0, A = pts[i], B = pts[i + 1]; return { x: A[0] + (B[0] - A[0]) * u, y: A[1] + (B[1] - A[1]) * u, hz: Math.abs(B[0] - A[0]) >= Math.abs(B[1] - A[1]), len: tot }; } at -= ds[i]; }
        return { x: pts[0][0], y: pts[0][1], hz: true, len: 0 };
    };
    CV.nearT = function (l, pg, x, y) { var b = 0, bd = 1e12; for (var i = 0; i <= 60; i++) { var p = CV.along(l, pg, i / 60), d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y); if (d < bd) { bd = d; b = i / 60; } } return { t: b, d: Math.sqrt(bd) }; };
    /** Lines that leave a shape together: the words stand on the part that belongs to this line alone. */
    function ownSpot(l, pg, w, h) {
        if (l.k === "straight" || l.k === "curve" || !l.a.s) return null; var p = CV.route(l, pg), n = p.length, side = l._sa;
        if (!pg.lines.some(function (q) { return q !== l && q.a.s === l.a.s && (q._p || CV.route(q, pg)) && q._sa === side && !q.k0; })) return null;
        for (var i = n - 1; i > 0; i--) { var A = p[i - 1], B = p[i], z = Math.abs(A[0] - B[0]) > .5, len = Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]); if (len >= (z ? w + 34 : h + 26)) { var u = i === n - 1 ? .42 : i === 1 ? .6 : .55; return { x: A[0] + (B[0] - A[0]) * u, y: A[1] + (B[1] - A[1]) * u, hz: z }; } }
        return null;
    }
    CV.labelAt = function (l, pg) {
        var o = { h: 0, w: 0 }, lk = CV.lineLook(l), p = l.tp && l.tp.t != null ? CV.along(l, pg, l.tp.t) : null, f = ((lk.b ? "600 " : "400 ") + lk.fs + "px " + CV.fam(lk.ff)), rows = String(l.text || "").split("\n");
        o.rows = rows; o.w = Math.max.apply(null, rows.map(function (r) { return measure(r, f); })); o.h = rows.length * lk.fs * 1.3;
        p = p || ownSpot(l, pg, o.w, o.h) || CV.along(l, pg, .5);
        o.x = p.x + ((l.tp && l.tp.x) || 0); o.y = p.y + ((l.tp && l.tp.y) || 0); return o;
    };
    CV.lineSvg = function (l, pg) {
        var lk = CV.lineLook(l), P = CV.linePath(l, pg, lk), th = CV.theme(), d = th.hand ? rough(P.d, l.id, 2.2) : CV.dstr(P.d), n = P.p.length, o;
        o = "<path class='cv-hit' d='" + CV.dstr(P.d) + "' fill='none' stroke='transparent' stroke-width='14'/><path d='" + d + "' fill='none' stroke='" + lk.s + "' stroke-width='" + (th.hand ? R(lk.w * .75) : lk.w) + "' stroke-linejoin='round' stroke-linecap='" + (lk.dash === "dot" ? "round" : "butt") + "'" + dashAttr(lk.dash, lk.w) + "/>";
        if (l.dbl) o += "<path d='" + d + "' fill='none' stroke='#FFFFFF' stroke-width='" + R(lk.w * .5) + "'/>";
        o += head(lk.h1, P.p[0][0], P.p[0][1], P.a1, lk) + head(lk.h2, P.p[n - 1][0], P.p[n - 1][1], P.a2, lk);
        [["ta", .06], ["tb", .94]].forEach(function (q) { if (l[q[0]]) { var a = CV.along(l, pg, q[1]); o += "<text x='" + R(a.x + (a.hz ? 0 : 10)) + "' y='" + R(a.y - (a.hz ? 8 : 0)) + "' font-size='" + lk.fs + "' text-anchor='" + (a.hz ? "middle" : "start") + "' font-family=\"" + esc(CV.fam(lk.ff)) + "\" fill='" + lk.c + "'>" + esc(l[q[0]]) + "</text>"; } });
        if (l.text && CV.editing !== l.id) {
            var b = CV.labelAt(l, pg), y = b.y - b.h / 2;
            o += "<g class='cv-lt'><rect x='" + R(b.x - b.w / 2 - 5) + "' y='" + R(y - 1) + "' width='" + R(b.w + 10) + "' height='" + R(b.h + 2) + "' rx='4' fill='" + (pg.bg && pg.bg.c ? CV.col(pg.bg.c) : th.page || "#FFFFFF") + "' fill-opacity='.94'/>" +
                b.rows.map(function (r, i) { return "<text x='" + R(b.x) + "' y='" + R(y + lk.fs * 1.3 * (i + .5) + lk.fs * .35) + "' text-anchor='middle' font-size='" + lk.fs + "'" + (lk.b ? " font-weight='600'" : "") + (lk.i ? " font-style='italic'" : "") + " font-family=\"" + esc(CV.fam(lk.ff)) + "\" fill='" + lk.c + "'>" + esc(r) + "</text>"; }).join("") + "</g>";
        }
        return "<g data-id='" + esc(l.id) + "' class='cv-l'" + (lk.op < 1 ? " opacity='" + lk.op + "'" : "") + ">" + o + "</g>";
    };
    /** Finds where level parts of lines cross upright parts of others, for the little bridges. */
    CV.bridges = function (pg) {
        var up = [], on = CV.doc.set.bridges !== 0 && pg.lines.length < 700;
        pg.lines.forEach(function (l) { delete l._j; if (!on || l.k === "curve" || CV.hidden(l)) return; CV.route(l, pg).forEach(function (p, i, a) { if (i && Math.abs(a[i - 1][0] - p[0]) < .5) up.push([p[0], Math.min(p[1], a[i - 1][1]), Math.max(p[1], a[i - 1][1]), l]); }); });
        if (!on) return;
        up.sort(function (a, b) { return a[0] - b[0]; });
        pg.lines.forEach(function (l) {
            if (l.k === "curve" || CV.hidden(l) || (l.st && l.st.j === 0)) return;
            CV.route(l, pg).forEach(function (p, i, a) {
                if (!i || Math.abs(a[i - 1][1] - p[1]) > .5) return; var x0 = Math.min(p[0], a[i - 1][0]) + 9, x1 = Math.max(p[0], a[i - 1][0]) - 9;
                up.forEach(function (u) { if (u[0] > x0 && u[0] < x1 && p[1] > u[1] + 4 && p[1] < u[2] - 4 && u[3] !== l && !(l.a.s && (l.a.s === u[3].a.s)) && !(l.b.s && l.b.s === u[3].b.s)) (l._j = l._j || []).push([i, u[0]]); });
            });
        });
    };

    // ------------------------------------------------------------ layers
    CV.layer = function (pg, id) { return CV.by(pg.layers || [], id); };
    CV.hidden = function (o, pg) { if (o.hide) return true; if (!o.ly) return false; var l = CV.layer(pg || CV.drawing || CV.page(), o.ly); return !!(l && l.off); };
    CV.locked = function (o, pg) { if (o.lk) return true; if (!o.ly) return false; var l = CV.layer(pg || CV.page(), o.ly); return !!(l && l.lk); };

    // ------------------------------------------------------------ a whole page
    CV.pageBack = function (pg) {
        var th = CV.theme(), bg = pg.bg || {}, c = bg.c ? CV.col(bg.c) : th.page || "#FFFFFF", o = "<rect x='0' y='0' width='" + pg.w + "' height='" + pg.h + "' fill='" + c + "'/>", l = CV.col(bg.c2 || "a1+80"), i;
        if (bg.k === "fade") o = "<defs><linearGradient id='bgf' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='" + c + "'/><stop offset='1' stop-color='" + l + "'/></linearGradient></defs><rect width='" + pg.w + "' height='" + pg.h + "' fill='url(#bgf)'/>";
        else if (bg.k === "dots" || bg.k === "lines" || bg.k === "squares") {
            var pt = bg.k === "dots" ? "<circle cx='12' cy='12' r='1.3' fill='" + l + "'/>" : bg.k === "lines" ? "<path d='M0 23.5H24' stroke='" + l + "'/>" : "<path d='M0 23.5H24M23.5 0V24' stroke='" + l + "' stroke-width='.8'/>";
            o += "<defs><pattern id='bgp' width='24' height='24' patternUnits='userSpaceOnUse'>" + pt + "</pattern></defs><rect width='" + pg.w + "' height='" + pg.h + "' fill='url(#bgp)'/>";
        } else if (bg.k === "wave") o += "<path d='M0 " + R(pg.h * .82) + "C" + R(pg.w * .3) + " " + R(pg.h * .7) + " " + R(pg.w * .55) + " " + R(pg.h * .98) + " " + pg.w + " " + R(pg.h * .8) + "V" + pg.h + "H0Z' fill='" + l + "'/>";
        else if (bg.k === "petals") for (i = 0; i < 7; i++) o += "<path d='M" + pg.w + " " + pg.h + "q-60 -90 0 -210q60 120 0 210Z' fill='" + l + "' fill-opacity='.55' transform='rotate(" + (i * 15 - 90) + " " + pg.w + " " + pg.h + ")'/>";
        else if (bg.k === "corner") o += "<path d='M0 0H" + R(pg.w * .2) + "L0 " + R(pg.w * .2) + "Z M" + pg.w + " " + pg.h + "H" + R(pg.w * .8) + "L" + pg.w + " " + R(pg.h - pg.w * .2) + "Z' fill='" + l + "'/>";
        if (bg.img && CV.doc.img[bg.img]) o += "<image href='" + esc(CV.doc.img[bg.img]) + "' width='" + pg.w + "' height='" + pg.h + "' preserveAspectRatio='xMidYMid slice'" + (bg.io ? " opacity='" + bg.io + "'" : "") + "/>";
        return o + CV.border(pg);
    };
    CV.border = function (pg) {
        var b = pg.br; if (!b || !b.k) return "";
        var c = CV.col(b.c || "a1"), g = CV.col("a2"), w = pg.w, h = pg.h, o = "", t = CV.fillIn(b.t || "{{title}}", null), f = " font-family=\"" + esc(CV.fam(CV.theme().font)) + "\"", foot = CV.fillIn(b.ft != null ? b.ft : "Page {{page}} of {{pages}}", null);
        if (b.k === "line") o = "<rect x='14' y='14' width='" + (w - 28) + "' height='" + (h - 28) + "' fill='none' stroke='" + c + "' stroke-width='1.6'/><text x='30' y='46' font-size='20' font-weight='600' fill='" + c + "'" + f + ">" + esc(t) + "</text><text x='" + (w - 30) + "' y='" + (h - 26) + "' text-anchor='end' font-size='12' fill='" + c + "'" + f + ">" + esc(foot) + "</text>";
        else if (b.k === "band") o = "<rect width='" + w + "' height='48' fill='" + c + "'/><rect y='48' width='" + w + "' height='3' fill='" + g + "'/><text x='28' y='32' font-size='20' font-weight='600' fill='#FFFFFF'" + f + ">" + esc(t) + "</text><text x='" + (w - 28) + "' y='" + (h - 16) + "' text-anchor='end' font-size='12' fill='" + c + "'" + f + ">" + esc(foot) + "</text>";
        else if (b.k === "foot") o = "<rect y='" + (h - 40) + "' width='" + w + "' height='40' fill='" + c + "'/><text x='28' y='" + (h - 14) + "' font-size='15' font-weight='600' fill='#FFFFFF'" + f + ">" + esc(t) + "</text><text x='" + (w - 28) + "' y='" + (h - 15) + "' text-anchor='end' font-size='12' fill='#FFFFFF'" + f + ">" + esc(foot) + "</text>";
        else if (b.k === "side") o = "<rect width='16' height='" + h + "' fill='" + c + "'/><rect x='16' width='4' height='" + h + "' fill='" + g + "'/><text x='40' y='42' font-size='21' font-weight='600' fill='" + c + "'" + f + ">" + esc(t) + "</text><text x='" + (w - 24) + "' y='" + (h - 18) + "' text-anchor='end' font-size='12' fill='" + c + "'" + f + ">" + esc(foot) + "</text>";
        else if (b.k === "block") { var bw = 330, bh = 92, x = w - 14 - bw, y = h - 14 - bh; o = "<rect x='14' y='14' width='" + (w - 28) + "' height='" + (h - 28) + "' fill='none' stroke='" + c + "' stroke-width='1.8'/><path d='M" + x + " " + y + "H" + (w - 14) + "V" + (h - 14) + "H" + x + "ZM" + x + " " + (y + 40) + "H" + (w - 14) + "M" + x + " " + (y + 66) + "H" + (w - 14) + "M" + (x + 165) + " " + (y + 40) + "V" + (h - 14) + "' fill='" + (CV.theme().page || "#FFFFFF") + "' stroke='" + c + "' stroke-width='1.2'/><g fill='" + c + "'" + f + "><text x='" + (x + 12) + "' y='" + (y + 26) + "' font-size='16' font-weight='600'>" + esc(t) + "</text><text x='" + (x + 12) + "' y='" + (y + 57) + "' font-size='11.5'>" + esc("Drawn by: " + (b.by || "")) + "</text><text x='" + (x + 177) + "' y='" + (y + 57) + "' font-size='11.5'>" + esc("Date: " + CV.fillIn("{{date}}")) + "</text><text x='" + (x + 12) + "' y='" + (y + 83) + "' font-size='11.5'>" + esc("Version: " + (b.ver || "1")) + "</text><text x='" + (x + 177) + "' y='" + (y + 83) + "' font-size='11.5'>" + esc(foot) + "</text></g>"; }
        return "<g class='cv-br'>" + o + "</g>";
    };
    /** The items of a page in drawing order: areas (lanes, boxes, rooms), then lines, then shapes. */
    CV.items = function (pg) {
        var a = [], b = [], c = [];
        pg.shapes.forEach(function (s) { if (CV.hidden(s, pg)) return; (CV.def(s).box ? a : b).push(s); }); pg.lines.forEach(function (l) { if (!CV.hidden(l, pg)) (l.top ? c : b.pre || (b.pre = [])).push(l); });
        return a.concat(b.pre || [], b, c);
    };
    CV.each = function (pg, fn) {
        CV.drawing = pg; CV.stale(pg); if (CV.colourBy) CV.colourBy(pg); CV.bridges(pg);
        try { CV.items(pg).forEach(function (o) { fn(o, o.a ? CV.lineSvg(o, pg) : CV.shapeSvg(o)); }); } finally { CV.drawing = null; }
    };
    /** A page as a complete SVG picture. o: { area: {x,y,w,h}, only: [ids], clear: no page colour, pad } */
    CV.svg = function (pg, o) {
        o = o || {}; var a = o.area || { x: 0, y: 0, w: pg.w, h: pg.h }, h = "", ed = CV.editing, bk = pg.under ? CV.by(CV.doc.pages, pg.under) : null; CV.editing = null;
        if (!o.clear) { CV.drawing = pg; h += CV.pageBack(pg); CV.drawing = null; }
        if (bk && bk !== pg && !o.only) { if (!pg.bg && (bk.bg || bk.br)) { CV.drawing = pg; h += CV.pageBack({ w: pg.w, h: pg.h, bg: bk.bg, br: pg.br || bk.br }); CV.drawing = null; } CV.each(bk, function (it, s) { h += s; }); }
        CV.each(pg, function (it, s) { if (!o.only || o.only.indexOf(it.id) >= 0) h += s; }); CV.editing = ed;
        return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='" + [a.x, a.y, a.w, a.h].map(R).join(" ") + "' width='" + R(a.w) + "' height='" + R(a.h) + "'" + (pg.alt ? " role='img'" : "") + ">" + (pg.alt ? "<title>" + esc(pg.name || "") + "</title><desc>" + esc(pg.alt) + "</desc>" : "") + (o.css || "") + h.replace(/<path class='cv-hit'[^>]*\/>/g, "") + "</svg>";
    };

    // ------------------------------------------------------------ what changed: used by undo, and by people editing together
    function clean1(k, v) { return k.charAt(0) === "_" ? undefined : v; }
    CV.json = function (o) { return JSON.stringify(o, clean1); };
    function snap() {
        var m = {}, d = CV.doc, top = {}, k;
        for (k in d) if (k !== "pages" && k !== "img" && k !== "svg") top[k] = d[k];
        m["d"] = CV.json(top); m["o"] = JSON.stringify(d.pages.map(function (p) { return p.id; }));
        for (k in d.img) m["i/" + k] = d.img[k];
        d.pages.forEach(function (p) {
            var meta = {}; for (k in p) if (k !== "shapes" && k !== "lines" && k.charAt(0) !== "_") meta[k] = p[k];
            m["p/" + p.id] = CV.json(meta); m["z/" + p.id] = p.shapes.map(function (s) { return s.id; }).join(" ") + "|" + p.lines.map(function (s) { return s.id; }).join(" ");
            p.shapes.forEach(function (s) { m["s/" + p.id + "/" + s.id] = CV.json(s); }); p.lines.forEach(function (l) { m["l/" + p.id + "/" + l.id] = CV.json(l); });
        });
        return m;
    }
    var shadow = null, undo = [], redo = [];
    CV.resetHistory = function () { shadow = snap(); undo = []; redo = []; CV.rev++; };
    CV.reshadow = function () { shadow = snap(); }; CV.shadow = function () { return shadow || {}; };
    /** Notes what changed since last time as one step. Gives the change ({ key: [before, after] }) or null. */
    CV.commit = function (label, quiet) {
        var now = snap(), ch = {}, n = 0, k; if (!shadow) shadow = {};
        for (k in now) if (shadow[k] !== now[k]) { ch[k] = [shadow[k], now[k]]; n++; }
        for (k in shadow) if (!(k in now)) { ch[k] = [shadow[k], undefined]; n++; }
        if (!n) return null;
        shadow = now; undo.push({ l: label || "Change", c: ch }); if (undo.length > 200) undo.shift(); redo = []; CV.rev++;
        if (!quiet && CV.onCommit) CV.onCommit(ch, label);
        return ch;
    };
    CV.apply = function (ch, side) {
        var d = CV.doc, k, v, q, pg, i, list;
        function put(l, o) { for (i = 0; i < l.length; i++) if (l[i].id === o.id) { l[i] = o; return; } l.push(o); }
        if (ch.d && ch.d[side]) { var t = JSON.parse(ch.d[side]); for (k in d) if (k !== "pages" && k !== "img" && !(k in t)) delete d[k]; for (k in t) d[k] = t[k]; }
        for (k in ch) if (k.slice(0, 2) === "p/") { v = ch[k][side]; q = k.slice(2); pg = CV.by(d.pages, q); if (v == null) { if (pg) d.pages.splice(d.pages.indexOf(pg), 1); continue; } var m = JSON.parse(v); if (!pg) { pg = { shapes: [], lines: [] }; d.pages.push(pg); } for (var y in pg) if (y !== "shapes" && y !== "lines" && !(y in m)) delete pg[y]; for (y in m) pg[y] = m[y]; }
        for (k in ch) {
            v = ch[k][side]; q = k.split("/");
            if (q[0] === "i") { if (v == null) delete d.img[q[1]]; else d.img[q[1]] = v; }
            else if (q[0] === "s" || q[0] === "l") { pg = CV.by(d.pages, q[1]); if (!pg) continue; list = q[0] === "s" ? pg.shapes : pg.lines; if (v == null) { for (i = 0; i < list.length; i++) if (list[i].id === q[2]) { list.splice(i, 1); break; } } else put(list, JSON.parse(v)); }
        }
        for (k in ch) if (k.slice(0, 2) === "z/" && ch[k][side] != null) {
            pg = CV.by(d.pages, k.slice(2)); if (!pg) continue; var z = ch[k][side].split("|");
            [[pg.shapes, z[0]], [pg.lines, z[1]]].forEach(function (r) { var at = {}; r[1].split(" ").forEach(function (id, n) { at[id] = n; }); r[0].sort(function (a, b) { var m = at[a.id], n = at[b.id]; return (m == null ? 1e9 : m) - (n == null ? 1e9 : n); }); });
        }
        if (ch.o && ch.o[side]) { var ord = JSON.parse(ch.o[side]); d.pages.sort(function (a, b) { return ord.indexOf(a.id) - ord.indexOf(b.id); }); }
        if (!d.pages.length) d.pages.push(CV.blankPage()); CV.pi = Math.min(CV.pi, d.pages.length - 1);
    };
    CV.undo = function () { var s = undo.pop(); if (!s) return null; CV.apply(s.c, 0); redo.push(s); shadow = snap(); CV.rev++; if (CV.onCommit) { var b = {}; for (var k in s.c) b[k] = [s.c[k][1], s.c[k][0]]; CV.onCommit(b, "undo"); } return s.l; };
    CV.redo = function () { var s = redo.pop(); if (!s) return null; CV.apply(s.c, 1); undo.push(s); shadow = snap(); CV.rev++; if (CV.onCommit) CV.onCommit(s.c, "redo"); return s.l; };
    CV.canUndo = function () { return undo.length; }; CV.canRedo = function () { return redo.length; };
    CV.history = function () { return undo; };
})();
