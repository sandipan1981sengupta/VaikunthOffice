/* Vishwaroopa Slides · SmartArt: a box of kind "smart" holds a list of items (text and level) and a layout; the
   shapes are drawn from the layout each time, so changing the words, the layout, the colours or the style redraws it.
   Insert › SmartArt opens the picker; the text pane types the items; the SmartArt Design tab changes everything else.
   Export and Convert › To shapes turn it into ordinary shapes (SL.smartToBoxes). */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc;

    // ------------------------------------------------------------ colours and styles
    function hex(c) { c = String(c || "#888888").trim(); if (/^#[0-9a-f]{3}$/i.test(c)) c = "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]; return /^#[0-9a-f]{6}$/i.test(c) ? c : "#6B7090"; }
    function mix(a, b, t) {
        a = hex(a); b = hex(b); var o = "#";
        for (var i = 1; i < 7; i += 2) { var x = Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t); o += (x < 16 ? "0" : "") + x.toString(16); }
        return o;
    }
    var COLORS = [
        ["accent", "Accent 1"], ["shades", "Accent 1 shades"], ["accent2", "Accent 2"], ["shades2", "Accent 2 shades"],
        ["colorful", "Colourful"], ["colorful2", "Colourful range 2"], ["colorful3", "Colourful range 3"], ["dark", "Dark"], ["grey", "Grey"]
    ];
    var STYLES = [["flat", "Simple fill"], ["subtle", "Subtle effect"], ["intense", "Intense effect"], ["soft", "Soft fill"], ["outline", "Outline"], ["gloss", "Glossy"]];
    function colorOf(sm, i, n) {
        var pal = SL.palette(), a = SL.acc(), k = sm.color || "accent";
        if (k === "colorful") return hex(pal[i % pal.length]);
        if (k === "colorful2") return hex(pal[(i + 2) % pal.length]);
        if (k === "colorful3") return hex(pal[(i + 4) % pal.length]);
        if (k === "accent2") return hex(a[1]);
        if (k === "shades") return mix(a[0], "#FFFFFF", n > 1 ? i / n * .55 : 0);
        if (k === "shades2") return mix(a[1], "#FFFFFF", n > 1 ? i / n * .55 : 0);
        if (k === "dark") return "#2A2E45";
        if (k === "grey") return mix("#7A7F99", "#FFFFFF", n > 1 ? i / n * .35 : 0);
        return hex(a[0]);
    }
    function look(sm, c, o) {
        var st = o.soft ? "soft" : o.outline ? "outline" : sm.style || "flat", r = { fill: c, color: "#FFFFFF", line: "none" };
        if (st === "subtle") r.shadow = true;
        else if (st === "intense") { r.shadow = true; r.line = "#FFFFFF"; r.lineW = 3; }
        else if (st === "soft") { r.fill = mix(c, "#FFFFFF", .8); r.color = mix(c, "#000000", .45); }
        else if (st === "outline") { r.fill = "#FFFFFF"; r.line = c; r.lineW = 2; r.color = mix(c, "#000000", .3); }
        else if (st === "gloss") { r.shadow = true; r.tshadow = true; r.fill = mix(c, "#FFFFFF", .08); r.line = mix(c, "#000000", .25); r.lineW = 1; }
        return r;
    }

    // dynamic shapes the pyramids and funnel need (not in the shape galleries: their group is "sa")
    function trap(inset, down) {
        var p = Math.round(inset * 1000) / 10, k = "saTrap" + (down ? "D" : "U") + Math.round(p * 10);
        if (!SL.SHAPES[k]) SL.SHAPES[k] = { name: "Trapezium", g: "sa", p: "trapezoid", d: down ? "M0 0H100L" + (100 - p) + " 100H" + p + "Z" : "M" + p + " 0H" + (100 - p) + "L100 100H0Z" };
        return k;
    }
    if (!SL.SHAPES.saTriDown) SL.SHAPES.saTriDown = { name: "Triangle", g: "sa", p: "triangle", d: "M0 0H100L50 100Z" };

    // ------------------------------------------------------------ items as a tree
    function tree(items) {
        var root = { kids: [] }, stack = [root];
        items.forEach(function (it, idx) {
            var l = Math.max(0, Math.min(it.l || 0, stack.length - 1)), n = { t: it.t || "", kids: [], idx: idx, l: l };
            stack[l].kids.push(n); stack.length = l + 1; stack.push(n);
        });
        return root.kids;
    }
    function leaves(n) { return n.kids.length ? n.kids.reduce(function (s, k) { return s + leaves(k); }, 0) : 1; }
    function depth(list) { return list.reduce(function (m, n) { return Math.max(m, 1 + depth(n.kids)); }, 0); }

    // ------------------------------------------------------------ the parts of one SmartArt box
    function Ctx(b, mode) {
        var sw = SL.W(), sh = SL.H, sm = b.smart;
        this.b = b; this.sm = sm; this.mode = mode; this.sw = sw; this.sh = sh;
        this.W = b.w / 100 * sw; this.H = b.h / 100 * sh; this.parts = [];
        this.top = tree(sm.items || []); this.n = Math.max(1, this.top.length);
        this.g = Math.min(this.W, this.H) * .04;
    }
    Ctx.prototype.text = function (n) { return n && n.t ? esc(n.t) : this.mode === "edit" ? "<span class='sl-saph'>[Text]</span>" : ""; };
    Ctx.prototype.kidsHtml = function (n, bullet) {
        var self = this; if (!n || !n.kids.length) return "";
        return n.kids.map(function (k) { return (bullet === false ? "" : "• ") + self.text(k) + (k.kids.length ? "<br>" + k.kids.map(function (g) { return "&nbsp;&nbsp;– " + self.text(g); }).join("<br>") : ""); }).join("<br>");
    };
    Ctx.prototype.both = function (n) { var k = this.kidsHtml(n); return this.text(n) + (k ? "<div class='sl-sakids'>" + k + "</div>" : ""); };
    /** shape: a SL.SHAPES key or "text"; x, y, w, h in pixels of the box; ci: colour index; o: options */
    Ctx.prototype.add = function (shape, x, y, w, h, html, ci, o) {
        o = o || {}; var sm = this.sm, c = o.c || colorOf(sm, ci || 0, o.n || this.n), b = this.b;
        if (sm.rtl) x = this.W - x - w;
        var p = { kind: shape === "text" ? "text" : "shape", shape: shape === "text" ? undefined : shape, id: b.id + "_" + this.parts.length,
            x: b.x + x / this.sw * 100, y: b.y + y / this.sh * 100, w: w / this.sw * 100, h: h / this.sh * 100, rot: o.rot || 0, opacity: o.opacity || 1, html: html || "",
            align: o.align || "center", valign: o.valign || "middle" };
        if (shape === "text") { if (o.tc) p.color = o.tc; }
        else if (o.conn) { p.fill = o.cc || mix(c, "#FFFFFF", .35); p.line = "none"; }
        else { var l = look(sm, o.depth ? mix(c, "#FFFFFF", .3 * o.depth) : c, o); for (var k in l) p[k] = l[k]; if (o.fill) p.fill = o.fill; }
        if (sm.rtl && /^(arrowR|arrowL|chevron|pentArrow)$/.test(shape)) p.flipH = true;
        p._fit = o.fit === false ? null : { w: w, h: h, main: !!o.main, max: o.max };
        var tw = w;
        if (html && /^(chevron|pentArrow)$/.test(shape)) {   // keep the words off the arrow's points
            var l = shape === "chevron" ? .27 : .05, r = .24; if (p.flipH) { var t0 = l; l = r; r = t0; }
            p.html = "<div style='padding:0 " + Math.round(w * r) + "px 0 " + Math.round(w * l) + "px'>" + html + "</div>"; tw = w * (1 - l - r);
        }
        if (html) p.fontSize = fitFont(html, tw, h, o.max);
        this.parts.push(p); return p;
    };
    Ctx.prototype.line = function (x1, y1, x2, y2, ci, o) {
        o = o || {}; var t = o.t || Math.max(2, Math.min(this.W, this.H) * .008);
        if (this.sm.rtl) { x1 = this.W - x1; x2 = this.W - x2; }
        var len = Math.hypot(x2 - x1, y2 - y1), cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, a = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
        var keep = this.sm.rtl; this.sm.rtl = false;
        this.add(o.shape || "rect", cx - len / 2, cy - t / 2, len, t, "", ci, { conn: true, rot: Math.round(a * 10) / 10, cc: o.cc, fit: false });
        this.sm.rtl = keep;
    };
    function plain(html) { var d = document.createElement("div"); d.innerHTML = String(html).replace(/<br\s*\/?>/gi, "\n").replace(/<div/gi, "\n<div"); return d.textContent; }
    function fitFont(html, w, h, max) {
        var t = plain(html), ls = t.split("\n").filter(function (x) { return x.trim(); }), n = Math.max(1, ls.length), chars = Math.max(6, t.replace(/\s+/g, " ").length);
        var word = Math.max(4, t.split(/\s+/).reduce(function (m, x) { return Math.max(m, x.length); }, 0));
        var fs = Math.min(Math.sqrt(w * h * .42 / (chars + 2)), h / (n * 1.45 + .5), w * .9 / (word * .6 + .5));
        return Math.max(8, Math.min(max || 40, Math.round(fs)));
    }

    // ------------------------------------------------------------ layouts: [name, category, description, default items, draw(c)]
    function it(t, l) { return { t: t || "", l: l || 0 }; }
    function flat(n) { var a = []; for (var i = 0; i < n; i++) a.push(it()); return a; }
    function withKids(n, k) { var a = []; for (var i = 0; i < n; i++) { a.push(it()); for (var j = 0; j < k; j++) a.push(it("", 1)); } return a; }
    var LAYOUTS = {};
    var CATS = [["list", "List"], ["process", "Process"], ["cycle", "Cycle"], ["hierarchy", "Hierarchy"], ["relationship", "Relationship"], ["matrix", "Matrix"], ["pyramid", "Pyramid"]];
    function lay(key, name, cat, desc, def, fn, icon) { LAYOUTS[key] = { key: key, name: name, cat: cat, desc: desc, def: def, draw: fn, icon: icon }; }

    // ---- List
    lay("basicBlock", "Basic block list", "list", "Shows blocks of ideas that don't follow an order. Fits the most text in the space.", flat(5), function (c) {
        var n = c.n, cols = Math.min(n, Math.max(1, Math.round(Math.sqrt(n * c.W / c.H / 1.5)))), rows = Math.ceil(n / cols), g = c.g;
        var bw = (c.W - g * (cols - 1)) / cols, bh = Math.min((c.H - g * (rows - 1)) / rows, bw * .66), y0 = (c.H - (bh * rows + g * (rows - 1))) / 2;
        c.top.forEach(function (nd, i) {
            var r = Math.floor(i / cols), inRow = r === rows - 1 ? n - r * cols : cols, x0 = (c.W - (bw * inRow + g * (inRow - 1))) / 2;
            c.add("rect", x0 + (i % cols) * (bw + g), y0 + r * (bh + g), bw, bh, c.both(nd), i, { main: true });
        });
    });
    lay("verticalBullet", "Vertical bullet list", "list", "Groups of text, each with a heading bar and bullet points under it.", withKids(2, 2), function (c) {
        var g = c.g * .7, tot = c.top.reduce(function (s, n) { return s + 1 + .62 * n.kids.length; }, 0), u = (c.H - g * (c.n - 1)) / Math.max(1, tot), y = 0;
        u = Math.min(u, c.H * .3);
        c.top.forEach(function (nd, i) {
            c.add("round", 0, y, c.W, u, c.text(nd), i, { main: true, align: "left" }); y += u;
            if (nd.kids.length) { var kh = u * .62 * nd.kids.length; c.add("text", c.W * .04, y, c.W * .94, kh, c.kidsHtml(nd), i, { align: "left", valign: "top", max: 24 }); y += kh; }
            y += g;
        });
    });
    lay("horizontalBullet", "Horizontal bullet list", "list", "Side-by-side columns, each with a heading and bullet points.", withKids(3, 2), function (c) {
        var g = c.g, cw = (c.W - g * (c.n - 1)) / c.n, hh = c.H * .24;
        c.top.forEach(function (nd, i) {
            var x = i * (cw + g);
            c.add("rect", x, hh, cw, c.H - hh, c.kidsHtml(nd), i, { soft: true, align: "left", valign: "top", max: 22 });
            c.add("rect", x, 0, cw, hh, c.text(nd), i, { main: true });
        });
    });
    lay("lined", "Lined list", "list", "Headings on the left, their points on the right, each set under a coloured line.", withKids(3, 2), function (c) {
        var rh = c.H / c.n;
        c.top.forEach(function (nd, i) {
            var y = i * rh;
            c.line(0, y + 1, c.W, y + 1, i, { t: 3, cc: colorOf(c.sm, i, c.n) });
            c.add("text", 0, y + 6, c.W * .32, rh - 10, c.text(nd), i, { align: "left", valign: "top", main: true, max: 30 });
            c.add("text", c.W * .35, y + 6, c.W * .65, rh - 10, c.kidsHtml(nd), i, { align: "left", valign: "top", max: 22 });
        });
    });
    lay("verticalBox", "Vertical box list", "list", "Labelled boxes stacked down the slide, each with room for detail.", withKids(3, 1), function (c) {
        var g = c.g * .8, rh = (c.H - g * (c.n - 1)) / c.n;
        c.top.forEach(function (nd, i) {
            var y = i * (rh + g);
            c.add("rect", c.W * .04, y + rh * .3, c.W * .96, rh * .7, c.kidsHtml(nd), i, { outline: true, align: "left", valign: "middle", max: 20 }).html = "<div style='padding-left:" + Math.round(c.W * .3) + "px'>" + c.kidsHtml(nd) + "</div>";
            c.add("round", 0, y, c.W * .3, rh * .55, c.text(nd), i, { main: true });
        });
    });
    lay("tableList", "Table list", "list", "A heading across the top with the parts below it in columns.", [it(), it("", 1), it("", 1), it("", 1)], function (c) {
        var head = c.top[0], cols = head && head.kids.length ? head.kids : c.top.slice(1), g = c.g * .6, n = Math.max(1, cols.length), cw = (c.W - g * (n - 1)) / n;
        c.add("rect", 0, 0, c.W, c.H * .28, c.text(head), 0, { max: 36 });
        cols.forEach(function (nd, i) { c.add("rect", i * (cw + g), c.H * .28 + g, cw, c.H * .62 - g, c.both(nd), i + 1, { main: true, soft: true, valign: "top" }); });
        c.line(0, c.H * .96, c.W, c.H * .96, 0, { t: c.H * .05, cc: "#2A2E45" });
    });

    // ---- Process
    lay("basicProcess", "Basic process", "process", "Steps in order, from left to right, with arrows between.", flat(3), function (c) {
        var n = c.n, bw = c.W / (n + .4 * (n - 1)), bh = Math.min(c.H, bw * .66), y = (c.H - bh) / 2;
        c.top.forEach(function (nd, i) {
            c.add("rect", i * bw * 1.4, y, bw, bh, c.both(nd), i, { main: true });
            if (i < n - 1) c.add("arrowR", i * bw * 1.4 + bw * 1.08, c.H / 2 - bw * .12, bw * .24, bw * .24, "", i, { conn: true, fit: false });
        });
    });
    lay("chevronProcess", "Basic chevron process", "process", "Steps or stages as linked chevrons; points go under them.", flat(3), function (c) {
        var n = c.n, cw = c.W / (n * .84 + .16), ch = Math.min(c.H * (c.top.some(function (x) { return x.kids.length; }) ? .45 : .8), cw * .55), y = c.top.some(function (x) { return x.kids.length; }) ? c.H * .05 : (c.H - ch) / 2;
        c.top.forEach(function (nd, i) {
            c.add(i ? "chevron" : "pentArrow", i * cw * .84, y, cw, ch, c.text(nd), i, { main: true });
            if (nd.kids.length) c.add("text", i * cw * .84 + cw * .08, y + ch + 6, cw * .7, c.H - ch - y - 6, c.kidsHtml(nd), i, { align: "left", valign: "top", max: 20 });
        });
    });
    lay("stepUp", "Step up process", "process", "Steps rising like a staircase: good for growth or progress.", flat(4), function (c) {
        var n = c.n, sw = c.W / n, g = c.g * .5;
        c.top.forEach(function (nd, i) { var h = c.H * (.3 + .7 * (i + 1) / n); c.add("rect", i * sw, c.H - h, sw - g, h, c.both(nd), i, { main: true, valign: "top" }); });
    });
    lay("verticalProcess", "Vertical process", "process", "Steps from top to bottom with arrows between.", flat(3), function (c) {
        var n = c.n, bh = c.H / (n + .5 * (n - 1)), bw = Math.min(c.W, bh * 4.5), x = (c.W - bw) / 2;
        c.top.forEach(function (nd, i) {
            c.add("round", x, i * bh * 1.5, bw, bh, c.both(nd), i, { main: true });
            if (i < n - 1) c.add("arrowD", c.W / 2 - bh * .2, i * bh * 1.5 + bh * 1.06, bh * .4, bh * .38, "", i, { conn: true, fit: false });
        });
    });
    lay("continuousArrow", "Continuous arrow process", "process", "Stages along one long arrow: a timeline or steps toward a goal.", flat(3), function (c) {
        c.add("arrowR", 0, c.H * .1, c.W, c.H * .8, "", 0, { soft: true, fit: false });
        var n = c.n, bw = c.W * .8 / n, g = bw * .08;
        c.top.forEach(function (nd, i) { c.add("round", c.W * .03 + i * bw + g / 2, c.H * .32, bw - g, c.H * .36, c.both(nd), i, { main: true }); });
    });
    lay("timeline", "Basic timeline", "process", "Events along a line, labels above and below in turn.", flat(4), function (c) {
        var n = c.n, d = Math.min(c.H * .1, c.W / n * .2), y = c.H / 2;
        c.line(0, y, c.W * .97, y, 0, { t: Math.max(3, c.H * .02), cc: colorOf(c.sm, 0, n) });
        c.add("arrowR", c.W * .95, y - c.H * .04, c.W * .05, c.H * .08, "", 0, { conn: true, cc: colorOf(c.sm, 0, n), fit: false });
        c.top.forEach(function (nd, i) {
            var x = c.W * (i + .5) / n * .95; c.add("ellipse", x - d / 2, y - d / 2, d, d, "", i, { fit: false });
            var up = i % 2 === 0, lw = c.W / n * .95, lh = c.H * .4;
            c.add("text", x - lw / 2, up ? y - d / 2 - lh - 4 : y + d / 2 + 4, lw, lh, c.both(nd), i, { valign: up ? "bottom" : "top", main: true, max: 26 });
        });
    });
    lay("circleProcess", "Circle process", "process", "Steps as circles in a row, joined by a line; points under each.", withKids(3, 1), function (c) {
        var n = c.n, d = Math.min(c.H * .5, c.W / n * .62), y = c.H * .08, step = c.W / n;
        c.line(step / 2, y + d / 2, c.W - step / 2, y + d / 2, 0, { cc: "#A7ABC0" });
        c.top.forEach(function (nd, i) {
            var cx = step * (i + .5); c.add("ellipse", cx - d / 2, y, d, d, c.text(nd), i, { main: true });
            if (nd.kids.length) c.add("text", cx - step * .45, y + d + 6, step * .9, c.H - y - d - 6, c.kidsHtml(nd, false), i, { valign: "top", max: 20 });
        });
    });

    // ---- Cycle
    function ring(c, shape, wk, hk, plainText) {
        var n = c.n, m = Math.min(c.W, c.H), d = m * (n <= 3 ? .34 : n <= 5 ? .3 : n <= 7 ? .24 : .2), bw = d * wk, bh = d * hk;
        var rx = c.W / 2 - bw / 2 - 2, ry = c.H / 2 - bh / 2 - 2, r = Math.min(rx, ry * 1.25); rx = Math.min(rx, r * 1.25); ry = Math.min(ry, r);
        c.top.forEach(function (nd, i) {
            var a = -Math.PI / 2 + i * 2 * Math.PI / n, cx = c.W / 2 + rx * Math.cos(a), cy = c.H / 2 + ry * Math.sin(a);
            c.add(plainText ? "text" : shape, cx - bw / 2, cy - bh / 2, bw, bh, c.both(nd), i, { main: true, max: 28 });
            var m2 = a + Math.PI / n, ax = c.W / 2 + rx * Math.cos(m2), ay = c.H / 2 + ry * Math.sin(m2), s = d * (plainText ? .42 : .32);
            if (n > 1) c.add("arrowR", ax - s / 2, ay - s * .35, s, s * .7, "", i, { conn: true, rot: Math.round(m2 * 180 / Math.PI + 90), fit: false });
        });
    }
    lay("basicCycle", "Basic cycle", "cycle", "Stages that repeat in a loop. Best for the words of each stage alone.", flat(5), function (c) { ring(c, "ellipse", 1, 1); });
    lay("textCycle", "Text cycle", "cycle", "A loop of stages as words, with arrows going round.", flat(5), function (c) { ring(c, "text", 1.3, .7, true); });
    lay("blockCycle", "Block cycle", "cycle", "A loop of stages in blocks, with arrows going round.", flat(5), function (c) { ring(c, "round", 1.35, .78); });
    function radial(c, cycle) {
        var center = c.top[0], sats = center && center.kids.length ? center.kids : c.top.slice(1), n = Math.max(1, sats.length), m = Math.min(c.W, c.H);
        var d0 = m * .34, d = m * (n <= 4 ? .26 : n <= 6 ? .22 : .18), rx = c.W / 2 - d / 2 - 2, ry = c.H / 2 - d / 2 - 2, r = Math.min(rx, ry * 1.3); rx = Math.min(rx, r * 1.3); ry = Math.min(ry, r);
        if (cycle) c.add("ellipse", c.W / 2 - rx, c.H / 2 - ry, rx * 2, ry * 2, "", 0, { outline: true, fit: false });
        sats.forEach(function (nd, i) {
            var a = -Math.PI / 2 + i * 2 * Math.PI / n, cx = c.W / 2 + rx * Math.cos(a), cy = c.H / 2 + ry * Math.sin(a);
            if (!cycle) c.line(c.W / 2, c.H / 2, cx, cy, i + 1, { cc: "#A7ABC0" });
            c.add("ellipse", cx - d / 2, cy - d / 2, d, d, c.both(nd), i + 1, { main: true, n: n + 1 });
        });
        c.add("ellipse", c.W / 2 - d0 / 2, c.H / 2 - d0 / 2, d0, d0, c.text(center), 0, { max: 36, n: n + 1 });
    }
    var radialDef = [it(), it("", 1), it("", 1), it("", 1), it("", 1)];
    lay("radialCycle", "Radial cycle", "cycle", "A central idea with the parts that go round it in a loop.", radialDef, function (c) { radial(c, true); });

    // ---- Hierarchy
    function org(c, horiz) {
        var roots = c.top.length ? c.top : [{ t: "", kids: [], idx: 0 }], D = Math.max(1, depth(roots)), L = roots.reduce(function (s, n) { return s + leaves(n); }, 0);
        var along = horiz ? c.H : c.W, across = horiz ? c.W : c.H, lev = across / (D * 1.45 - .45), slot = along / L, k = 0;
        var cw = Math.min(slot * .86, horiz ? lev * .5 * 3 : lev * 2.4), ch = lev;
        if (horiz) { ch = Math.min(slot * .8, lev * .55); cw = lev; }
        function place(n, dep, from) {
            var nl = leaves(n), mid = (from + nl / 2) * slot, a = dep * lev * 1.45, ci = n.idx;
            var box = horiz ? [a, mid - ch / 2, cw, ch] : [mid - cw / 2, a, cw, ch];
            var f = from;
            n.kids.forEach(function (kd) {
                var kl = leaves(kd), km = (f + kl / 2) * slot, bus = a + lev * 1.22;
                if (horiz) { c.line(a + cw, mid, bus, mid, 0, { cc: "#A7ABC0" }); c.line(bus, mid, bus, km, 0, { cc: "#A7ABC0" }); c.line(bus, km, a + lev * 1.45, km, 0, { cc: "#A7ABC0" }); }
                else { c.line(mid, a + ch, mid, bus, 0, { cc: "#A7ABC0" }); c.line(mid, bus, km, bus, 0, { cc: "#A7ABC0" }); c.line(km, bus, km, a + lev * 1.45, 0, { cc: "#A7ABC0" }); }
                place(kd, dep + 1, f); f += kl;
            });
            c.add("round", box[0], box[1], box[2], box[3], c.text(n), ci, { main: true, depth: Math.min(dep, 2) * (c.sm.color === "accent" || c.sm.color === "accent2" ? 1 : 0), n: c.sm.items.length });
        }
        roots.forEach(function (r) { place(r, 0, k); k += leaves(r); });
    }
    var orgDef = [it(), it("", 1), it("", 1), it("", 1)];
    lay("orgChart", "Organisation chart", "hierarchy", "Who reports to whom: each level under the one above.", orgDef, function (c) { org(c, false); });
    lay("horizontalHierarchy", "Horizontal hierarchy", "hierarchy", "A hierarchy that grows from left to right, like a decision tree.", [it(), it("", 1), it("", 2), it("", 2), it("", 1), it("", 2), it("", 2)], function (c) { org(c, true); });
    lay("hierarchyList", "Hierarchy list", "hierarchy", "Groups side by side, with their members listed under each.", withKids(3, 2), function (c) {
        var g = c.g, cw = (c.W - g * (c.n - 1)) / c.n, hh = c.H * .2;
        c.top.forEach(function (nd, i) {
            var x = i * (cw + g), k = Math.max(1, nd.kids.length), kh = Math.min(hh, (c.H - hh - g * k) / k);
            c.add("round", x, 0, cw, hh, c.text(nd), i, { main: true });
            nd.kids.forEach(function (kd, j) { c.line(x + cw * .08, hh, x + cw * .08, hh + g + j * (kh + g) + kh / 2, i, { cc: "#A7ABC0" }); c.add("round", x + cw * .16, hh + g + j * (kh + g), cw * .84, kh, c.both(kd), i, { soft: true, max: 22 }); });
        });
    });

    // ---- Relationship
    lay("basicVenn", "Basic Venn", "relationship", "Ideas that overlap: what they share sits in the middle.", flat(3), function (c) {
        var n = Math.min(7, c.n), m = Math.min(c.W, c.H), d = m * (n === 1 ? .9 : n === 2 ? .6 : n === 3 ? .58 : .5), R = n === 1 ? 0 : d * (n === 2 ? .36 : n === 3 ? .34 : .42);
        c.top.slice(0, 7).forEach(function (nd, i) {
            var a = n === 2 ? (i ? 0 : Math.PI) : -Math.PI / 2 + i * 2 * Math.PI / n, cx = c.W / 2 + R * Math.cos(a), cy = c.H / 2 + R * Math.sin(a) * (n === 2 ? 0 : 1);
            var p = c.add("ellipse", cx - d / 2, cy - d / 2, d, d, c.text(nd), i, { main: true, opacity: .62, max: 30 });
            p.html = "<div style='transform:translate(" + Math.round(Math.cos(a) * d * .18) + "px," + Math.round(Math.sin(a) * d * .18 * (n === 2 ? 0 : 1)) + "px)'>" + p.html + "</div>";
        });
    });
    lay("linearVenn", "Linear Venn", "relationship", "Overlapping circles in a row: stages that blend into each other.", flat(4), function (c) {
        var n = c.n, d = Math.min(c.H * .9, c.W / (n * .75 + .25)), x0 = (c.W - d * (n * .75 + .25)) / 2;
        c.top.forEach(function (nd, i) { c.add("ellipse", x0 + i * d * .75, (c.H - d) / 2, d, d, c.both(nd), i, { main: true, opacity: .7 }); });
    });
    lay("equation", "Equation", "relationship", "Parts that add up to a result: A + B = C.", flat(3), function (c) {
        var n = Math.max(2, c.n), d = Math.min(c.H * .85, c.W / (n + (n - 1) * .45)), op = d * .38, x = (c.W - (n * d + (n - 1) * d * .45)) / 2, y = (c.H - d) / 2;
        c.top.forEach(function (nd, i) {
            c.add("ellipse", x, y, d, d, c.both(nd), i, { main: true }); x += d;
            if (i < c.top.length - 1) { c.add(i === c.top.length - 2 ? "mathEqual" : "mathPlus", x + d * .035, c.H / 2 - op / 2, op, op, "", i, { conn: true, cc: "#8A8FA8", fit: false }); x += d * .45; }
        });
    });
    lay("funnel", "Funnel", "relationship", "Many ideas narrowing down to one: filtering or a sales funnel.", flat(4), function (c) {
        var n = c.n, fw = Math.min(c.W, c.H * 1.5), x0 = (c.W - fw) / 2, lh = c.H / n, wb = fw * .22;
        c.top.forEach(function (nd, i) {
            var wt = fw - (fw - wb) * i / n, wbt = fw - (fw - wb) * (i + 1) / n, inset = (wt - wbt) / 2 / wt;
            c.add(trap(inset, true), x0 + (fw - wt) / 2, i * lh, wt, lh - 2, c.both(nd), i, { main: true });
        });
    });
    lay("target", "Basic target", "relationship", "Rings around a centre: steps toward a goal, or what sits inside what.", flat(4), function (c) {
        var n = c.n, d0 = Math.min(c.W * .5, c.H), cy = c.H / 2, cx = d0 / 2;
        var single = !/^colorful/.test(c.sm.color || "");
        c.top.forEach(function (nd, i) { var d = d0 * (n - i) / n; c.add("ellipse", cx - d / 2, cy - d / 2, d, d, "", i, { fit: false, c: single ? mix(colorOf(c.sm, 0, n), "#FFFFFF", i / n * .6) : null }); });
        var rh = c.H / n;
        c.top.forEach(function (nd, i) {
            var d = d0 * (n - i) / n, ry = cy - d / 2 + d0 / n * .25, ty = i * rh + rh / 2;
            c.line(cx, ry, d0 + c.W * .04, ty, i, { cc: "#A7ABC0" });
            c.add("text", d0 + c.W * .05, i * rh, c.W - d0 - c.W * .05, rh, c.both(nd), i, { align: "left", main: true, max: 26 });
        });
    });
    lay("basicRadial", "Basic radial", "relationship", "A central idea and the parts tied to it.", radialDef, function (c) { radial(c, false); });

    // ---- Matrix
    lay("basicMatrix", "Basic matrix", "matrix", "Four quarters of a whole, side by side.", flat(4), function (c) {
        var s = Math.min(c.W, c.H), w = Math.min(c.W, s * 1.5), x0 = (c.W - w) / 2, g = c.g, bw = (w - g) / 2, bh = (c.H - g) / 2;
        for (var i = 0; i < 4; i++) c.add("round", x0 + (i % 2) * (bw + g), Math.floor(i / 2) * (bh + g), bw, bh, c.both(c.top[i]), i, { main: true });
    });
    lay("titledMatrix", "Titled matrix", "matrix", "Four quarters with the whole named in the middle.", [it(), it("", 1), it("", 1), it("", 1), it("", 1)], function (c) {
        var head = c.top[0], q = head && head.kids.length ? head.kids : c.top.slice(1), w = Math.min(c.W, c.H * 1.5), x0 = (c.W - w) / 2, g = c.g * .5, bw = (w - g) / 2, bh = (c.H - g) / 2;
        for (var i = 0; i < 4; i++) c.add("rect", x0 + (i % 2) * (bw + g), Math.floor(i / 2) * (bh + g), bw, bh, c.both(q[i]), i + 1, { soft: true, valign: i < 2 ? "top" : "bottom", main: true });
        c.add("round", c.W / 2 - w * .2, c.H / 2 - c.H * .14, w * .4, c.H * .28, c.text(head), 0, { max: 34 });
    });
    lay("gridMatrix", "Grid matrix", "matrix", "Four quarters on two axes, like a two-by-two chart.", flat(4), function (c) {
        var w = Math.min(c.W, c.H * 1.5), x0 = (c.W - w) / 2, g = 4, bw = (w - g) / 2, bh = (c.H - g) / 2;
        for (var i = 0; i < 4; i++) c.add("rect", x0 + (i % 2) * (bw + g), Math.floor(i / 2) * (bh + g), bw, bh, c.both(c.top[i]), i, { main: true, align: i % 2 ? "right" : "left", valign: i < 2 ? "top" : "bottom" });
        c.add("arrowLR", x0 - 4, c.H / 2 - c.H * .04, w + 8, c.H * .08, "", 0, { conn: true, cc: "#5B6080", fit: false });
        c.add("arrowUD", c.W / 2 - c.H * .04, -4, c.H * .08, c.H + 8, "", 0, { conn: true, cc: "#5B6080", fit: false });
    });

    // ---- Pyramid
    lay("basicPyramid", "Basic pyramid", "pyramid", "Layers that build on each other, largest at the bottom.", flat(3), function (c) {
        var n = c.n, pw = Math.min(c.W, c.H * 1.2), x0 = (c.W - pw) / 2, lh = c.H / n;
        c.top.forEach(function (nd, i) {
            var wt = pw * i / n, wb = pw * (i + 1) / n, x = x0 + (pw - wb) / 2;
            c.add(i ? trap((wb - wt) / 2 / wb) : "triangle", x, i * lh, wb, lh - 2, c.both(nd), i, { main: true, valign: i ? "middle" : "bottom" });
        });
    });
    lay("invertedPyramid", "Inverted pyramid", "pyramid", "Layers narrowing from the top: from the most to the fewest.", flat(3), function (c) {
        var n = c.n, pw = Math.min(c.W, c.H * 1.2), x0 = (c.W - pw) / 2, lh = c.H / n;
        c.top.forEach(function (nd, i) {
            var wt = pw * (n - i) / n, wb = pw * (n - i - 1) / n, x = x0 + (pw - wt) / 2;
            c.add(i < n - 1 ? trap((wt - wb) / 2 / wt, true) : "saTriDown", x, i * lh, wt, lh - 2, c.both(nd), i, { main: true, valign: i < n - 1 ? "middle" : "top" });
        });
    });
    lay("pyramidList", "Pyramid list", "pyramid", "A pyramid behind a list of points: things that build on each other.", flat(3), function (c) {
        var tw = Math.min(c.W * .7, c.H * 1.15), tx = (c.W - tw) / 2, n = c.n, g = c.g * .6, bh = (c.H * .82 - g * (n - 1)) / n;
        c.add("triangle", tx, 0, tw, c.H, "", 0, { soft: true, fit: false });
        c.top.forEach(function (nd, i) { c.add("round", c.W / 2 - tw * .3, c.H * .15 + i * (bh + g), tw * .6, bh, c.both(nd), i, { main: true, outline: true }); });
    });

    SL.SMART_LAYOUTS = LAYOUTS;

    /** The parts of a SmartArt box, as boxes in % of the slide. */
    function parts(b, mode) {
        var sm = b.smart || (b.smart = { layout: "basicBlock", items: flat(3) }), L = LAYOUTS[sm.layout] || LAYOUTS.basicBlock, c = new Ctx(b, mode);
        try { L.draw(c); } catch (e) { if (window.console) console.warn("SmartArt", e); }
        // one font size for the main shapes, like PowerPoint
        var m = c.parts.filter(function (p) { return p._fit && p._fit.main && p.html; }), fs = m.reduce(function (a, p) { return Math.min(a, p.fontSize || 99); }, 99);
        if (sm.fontSize) fs = sm.fontSize;
        c.parts.forEach(function (p) { if (p._fit && p._fit.main && p.html && fs < 99) p.fontSize = fs; else if (sm.fontSize && p.html) p.fontSize = Math.min(p.fontSize || sm.fontSize, sm.fontSize); delete p._fit; });
        if (b.font) c.parts.forEach(function (p) { p.font = b.font; });
        return c.parts;
    }
    SL.smartParts = parts;
    SL.smartHtml = function (b, mode, s) {
        var ps = parts(b, mode === "edit" ? "edit" : mode), pm = mode === "edit" ? "thumb" : mode;
        var lay = "left:" + (-b.x / b.w * 100) + "%;top:" + (-b.y / b.h * 100) + "%;width:" + (100 / b.w * 100) + "%;height:" + (100 / b.h * 100) + "%";
        return "<div class='sl-sa' style='" + lay + "'>" + ps.map(function (p) {
            return SL.boxHtml(p, -1, pm, s).replace("class='sl-box ", "class='sl-box sl-sapart ");
        }).join("") + "</div>";
    };
    /** Ordinary shapes for export and Convert › To shapes. */
    SL.smartToBoxes = function (b) {
        return parts(b, "show").map(function (p) {
            p.id = SL.uid(); if (b.rot) p.rot = (p.rot || 0) + b.rot; if (b.opacity < 1) p.opacity = (p.opacity || 1) * b.opacity;
            if (p.kind === "text" && !p.color) p.color = undefined;
            p.fontSize = p.fontSize || 18; return p;
        });
    };

    // ------------------------------------------------------------ the SmartArt box
    function cur() { var b = SL.box(); return b && b.kind === "smart" ? b : null; }
    function curIndex() { var b = cur(); return b ? SL.slide().boxes.indexOf(b) : -1; }
    function newSmart(key, items, at) {
        var L = LAYOUTS[key] || LAYOUTS.basicBlock;
        var b = { kind: "smart", x: at ? at.x : 12, y: at ? at.y : 18, w: at ? at.w : 76, h: at ? at.h : 68, fontSize: 18, smart: { layout: L.key, items: items || JSON.parse(JSON.stringify(L.def)), color: "accent", style: "flat" } };
        return b;
    }

    // ---- the picker window (Insert › SmartArt, and More layouts)
    var pick = { cat: "all", key: "basicBlock", mode: "insert" };
    function thumb(key, w, items) {
        var L = LAYOUTS[key], sw = SL.W(), sh = SL.H, b = { id: "th" + key, kind: "smart", x: 4, y: 6, w: 92, h: 88, fontSize: 18, rot: 0, opacity: 1, html: "", smart: { layout: key, items: items || sampleItems(L), color: (cur() && cur().smart.color) || "accent", style: (cur() && cur().smart.style) || "flat" } };
        var fake = { id: "th", layout: "blank", boxes: [b], ink: [], comments: [] }, k = w / sw;
        var html = SL.slideHtml(fake, "thumb", 1).replace(/<div class='sl-foot[^]*?<\/div>/g, "");
        return "<span class='sl-sa-th' style='width:" + w + "px;height:" + Math.round(w * sh / sw) + "px'><span class='sl-sa-th-in' style='transform:scale(" + k + ")'>" + html + "</span></span>";
    }
    var thumbCache = {};
    function thumbC(key, w) { var ck = key + w + SL.deck.theme + SL.deck.variant + ((cur() && cur().smart.color) || "") + ((cur() && cur().smart.style) || ""); return thumbCache[ck] || (thumbCache[ck] = thumb(key, w)); }
    function drawPicker() {
        var d = document.getElementById("slSmartDialog"); if (!d) return;
        document.getElementById("saCats").innerHTML = [["all", "All"]].concat(CATS).map(function (c) {
            return "<button type='button' class='sl-sa-cat" + (pick.cat === c[0] ? " on" : "") + "' data-sa-cat='" + c[0] + "'><i class='fa fa-" + catIcon(c[0]) + "'></i>" + c[1] + "</button>";
        }).join("");
        document.getElementById("saGrid").innerHTML = Object.keys(LAYOUTS).filter(function (k) { return pick.cat === "all" || LAYOUTS[k].cat === pick.cat; }).map(function (k) {
            return "<button type='button' class='sl-sa-it" + (pick.key === k ? " on" : "") + "' data-sa-key='" + k + "' title='" + esc(LAYOUTS[k].name) + "'>" + thumbC(k, 96) + "</button>";
        }).join("");
        var L = LAYOUTS[pick.key];
        document.getElementById("saPreview").innerHTML = thumb(pick.key, 236, sampleItems(L)) + "<b>" + esc(L.name) + "</b><p>" + esc(L.desc) + "</p>";
    }
    function sampleItems(L) { var n = 0; return L.def.map(function (x) { return { t: x.l ? "Detail" : "Text " + (++n), l: x.l }; }); }
    function catIcon(c) { return { all: "th", list: "list-ul", process: "long-arrow-right", cycle: "refresh", hierarchy: "sitemap", relationship: "circle-o", matrix: "th-large", pyramid: "caret-up" }[c]; }
    document.addEventListener("click", function (e) {
        var t = e.target.closest && e.target.closest("[data-sa-cat],[data-sa-key]"); if (!t) return;
        if (t.hasAttribute("data-sa-cat")) pick.cat = t.getAttribute("data-sa-cat"); else pick.key = t.getAttribute("data-sa-key");
        drawPicker();
    });
    document.addEventListener("dblclick", function (e) { var t = e.target.closest && e.target.closest("[data-sa-key]"); if (t) { pick.key = t.getAttribute("data-sa-key"); VK.handlers.smartOk(); } });
    on("smartDialog", function (mode) {
        VK.closeRibbonMenus(); if (SL.closePop) SL.closePop();
        pick.mode = mode || "insert"; var b = cur();
        if (pick.mode === "change" && b) { pick.key = b.smart.layout; pick.cat = LAYOUTS[pick.key].cat; } else if (pick.mode === "insert") pick.cat = pick.cat || "all";
        var d = document.getElementById("slSmartDialog"); if (!d) return;
        var t = d.querySelector(".vk-dialog-titles h3"); if (t) t.textContent = pick.mode === "change" ? "Change SmartArt layout" : pick.mode === "convert" ? "Convert to SmartArt" : "Choose a SmartArt graphic";
        drawPicker(); if (!d.open) d.showModal();
    });
    on("smartOk", function () {
        var d = document.getElementById("slSmartDialog"); if (d && d.open) VK.closeDialog(d);
        if (pick.mode === "change") { VK.handlers.saLayout(pick.key); return; }
        if (pick.mode === "convert") { convert(pick.key); return; }
        var i = SL.addBox(newSmart(pick.key)); SL.select([i]); pane(true);
    });

    // ---- Home › Convert to SmartArt: a text box's lines (and list levels) become items
    function itemsFromHtml(html) {
        var d = document.createElement("div"); d.innerHTML = html || ""; var out = [];
        if (d.querySelector("li")) {
            d.querySelectorAll("li").forEach(function (li) {
                var l = 0, p = li.parentElement; while (p && p !== d) { if (/^(UL|OL)$/.test(p.tagName)) l++; p = p.parentElement; }
                var c = li.cloneNode(true); [].slice.call(c.querySelectorAll("ul,ol")).forEach(function (x) { x.remove(); });
                var t = c.textContent.replace(/\s+/g, " ").trim(); if (t) out.push({ t: t, l: Math.max(0, l - 1) });
            });
        }
        if (!out.length) (SL.textLines ? SL.textLines(html) : plain(html).split("\n")).forEach(function (t) { t = String(t).trim(); if (t) out.push({ t: t.replace(/^[-–•*]\s*/, ""), l: /^\s*[-–•*]/.test(t) ? 1 : 0 }); });
        return out;
    }
    function convert(key) {
        var cur0 = SL.editing(); SL.stopEdit(true); if (cur0 >= 0) SL.sel = [cur0];
        var b = SL.selBoxes().filter(function (x) { return x.kind === "text" || x.kind === "shape"; })[0];
        if (!b) { VK.toast("Select a text box with a list first. Each line becomes one shape.", "info"); return; }
        var items = itemsFromHtml(b.html); if (!items.length) { VK.toast("Put some lines in the box first. Each line becomes one shape.", "info"); return; }
        SL.mark(); var s = SL.slide(), at = s.boxes.indexOf(b), nb = newSmart(key, items, b);
        nb.id = SL.uid(); nb.rot = 0; nb.opacity = 1; nb.html = ""; if (b.anim) nb.anim = b.anim; if (b.role) nb.role = undefined;
        s.boxes.splice(at, 1, nb); SL.sel = [at]; SL.commit();
        VK.toast("Converted to SmartArt. Type in the text pane or pick another layout on the SmartArt Design tab.", "success");
    }
    var OLD = { process: "chevronProcess", blocks: "basicBlock", list: "verticalBullet", steps: "stepUp", cycle: "basicCycle" };
    on("smartArt", function (k) { VK.closeRibbonMenus(); convert(OLD[k] || k); });

    // ---- the text pane
    var paneEl = null, paneFor = null, paneSig = "", focusAt = 0, editSnap = null, redrawT = 0;
    function pane(open) {
        if (open === false || (open === undefined && paneEl)) { if (paneEl) paneEl.remove(); paneEl = null; paneFor = null; setPaneBtn(); return; }
        var b = cur(); if (!b) return;
        if (!paneEl) {
            paneEl = document.createElement("div"); paneEl.className = "sl-sapane";
            paneEl.innerHTML = "<header><b>Type your text here</b><button type='button' data-cmd='saPane' title='Close'><i class='fa fa-times'></i></button></header><div class='sl-sapane-list'></div><footer></footer>";
            document.body.appendChild(paneEl);
            paneEl.addEventListener("input", onInput); paneEl.addEventListener("keydown", onKey);
            paneEl.addEventListener("focusin", function (e) { var r = e.target.closest("[data-k]"); if (r) focusAt = +r.getAttribute("data-k"); });
            paneEl.addEventListener("focusout", function () { setTimeout(function () { if (paneEl && !paneEl.contains(document.activeElement)) editSnap = null; }, 0); });
            paneEl.querySelector("header").addEventListener("mousedown", dragPane);
        }
        fillPane(b); placePane(); setPaneBtn();
        var f = paneEl.querySelector("input"); if (f && open === true) setTimeout(function () { var ins = paneEl && paneEl.querySelectorAll("input"); if (ins && ins.length) ins[Math.min(focusAt, ins.length - 1)].focus(); }, 160);
    }
    SL.smartPane = pane;
    function setPaneBtn() { document.querySelectorAll('[data-cmd="saPane"].vk-rb-toggle, .vk-rb[data-cmd="saPane"]').forEach(function (x) { x.classList.toggle("on", !!paneEl); }); }
    function fillPane(b) {
        if (paneFor !== b.id) focusAt = 0;
        paneFor = b.id; paneSig = JSON.stringify(b.smart.items);
        var list = paneEl.querySelector(".sl-sapane-list"), items = b.smart.items;
        if (!items.length) items.push(it());
        list.innerHTML = items.map(function (x, k) {
            return "<div class='sl-sapane-row' data-k='" + k + "' style='padding-left:" + (8 + x.l * 18) + "px'><i class='" + (x.l ? "l2" : "") + "'></i><input type='text' value='" + esc(x.t) + "' placeholder='[Text]' spellcheck='true' /></div>";
        }).join("");
        paneEl.querySelector("footer").innerHTML = "<i class='fa fa-sitemap'></i> " + esc((LAYOUTS[b.smart.layout] || {}).name || "") + "<small>Enter adds · Tab and Shift+Tab move in and out</small>";
    }
    function placePane() {
        if (!paneEl) return; var b = cur(), el = b && SL.boxEl(SL.slide().boxes.indexOf(b)); if (!el) return;
        if (paneEl.getAttribute("data-moved")) return;
        var r = el.getBoundingClientRect(), w = paneEl.offsetWidth || 260;
        var x = r.left - w - 14; if (x < 8) x = Math.min(innerWidth - w - 8, r.right + 14);
        paneEl.style.left = Math.max(8, x) + "px"; paneEl.style.top = Math.max(120, Math.min(innerHeight - paneEl.offsetHeight - 40, r.top)) + "px";
    }
    function dragPane(e) {
        if (e.target.closest("button")) return; e.preventDefault();
        var r = paneEl.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        function mv(ev) { paneEl.style.left = (ev.clientX - dx) + "px"; paneEl.style.top = (ev.clientY - dy) + "px"; paneEl.setAttribute("data-moved", "1"); }
        function up() { document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up); }
        document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up);
    }
    function touch() { if (!editSnap) { editSnap = SL.state(); SL.mark(editSnap); } }
    function redraw(full) {
        var b = cur(); if (!b) return; paneSig = JSON.stringify(b.smart.items);
        clearTimeout(redrawT);
        if (full && paneEl) { fillPane(b); var ins = paneEl.querySelectorAll("input"), f = ins[focusAt]; if (f) { f.focus(); f.setSelectionRange(0, 0); } }
        redrawT = setTimeout(function () {
            var i = SL.slide().boxes.indexOf(b); if (i < 0) return;
            var a = document.activeElement;
            SL.drawStage(); SL.select([i]); SL.drawThumb(); SL.changed();
            if (a && paneEl && paneEl.contains(a) && document.activeElement !== a) a.focus();
        }, full ? 30 : 140);
    }
    function onInput(e) {
        var r = e.target.closest("[data-k]"), b = cur(); if (!r || !b) return;
        touch(); b.smart.items[+r.getAttribute("data-k")].t = e.target.value; redraw(false);
    }
    function onKey(e) {
        var r = e.target.closest("[data-k]"), b = cur(); if (!r || !b) return;
        var k = +r.getAttribute("data-k"), items = b.smart.items, x = items[k];
        if (e.key === "Enter") { e.preventDefault(); touch(); var pos = e.target.selectionStart, rest = x.t.slice(pos); x.t = x.t.slice(0, pos); items.splice(k + 1, 0, it(rest, x.l)); focusAt = k + 1; redraw(true); }
        else if (e.key === "Tab") { e.preventDefault(); focusAt = k; if (e.shiftKey) VK.handlers.saPromote(); else VK.handlers.saDemote(); }
        else if (e.key === "Backspace" && !e.target.value && items.length > 1 && e.target.selectionStart === 0) { e.preventDefault(); touch(); items.splice(k, 1); focusAt = Math.max(0, k - 1); redraw(true); }
        else if (e.key === "ArrowUp" && k > 0) { e.preventDefault(); paneEl.querySelectorAll("input")[k - 1].focus(); }
        else if (e.key === "ArrowDown" && k < items.length - 1) { e.preventDefault(); paneEl.querySelectorAll("input")[k + 1].focus(); }
        else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); pane(false); }
        e.stopPropagation();
    }
    on("saPane", function () { pane(paneEl ? false : true); });

    // ---- SmartArt Design: create graphic
    function change(fn) {
        var b = cur(); if (!b) { VK.toast("Select a SmartArt graphic first."); return; }
        var had = paneEl && paneEl.contains(document.activeElement);
        SL.stopEdit(true); SL.mark(); fn(b, b.smart); editSnap = null; SL.commit();
        if (paneEl) { fillPane(b); if (had) { var f = paneEl.querySelectorAll("input")[focusAt]; if (f) { f.focus(); var v = f.value.length; f.setSelectionRange(v, v); } } }
    }
    function at(sm) { return Math.max(0, Math.min(focusAt, sm.items.length - 1)); }
    function subEnd(items, k) { var e = k + 1; while (e < items.length && items[e].l > items[k].l) e++; return e; }
    on("saAdd", function (where) {
        change(function (b, sm) {
            if (!sm.items.length) { sm.items.push(it()); focusAt = 0; return; }
            var k = at(sm), x = sm.items[k];
            if (where === "before") { sm.items.splice(k, 0, it("", x.l)); focusAt = k; }
            else if (where === "below") { sm.items.splice(k + 1, 0, it("", Math.min(x.l + 1, 3))); focusAt = k + 1; }
            else if (where === "above") { sm.items.splice(k, 0, it("", Math.max(0, x.l - 1))); for (var j = k + 1; j < subEnd(sm.items, k + 1) && x.l === 0; j++) sm.items[j].l++; focusAt = k; }
            else { var e = subEnd(sm.items, k); sm.items.splice(e, 0, it("", x.l)); focusAt = e; }
        });
    });
    on("saBullet", function () { VK.handlers.saAdd("below"); });
    on("saPromote", function () { change(function (b, sm) { var k = at(sm), e = subEnd(sm.items, k); if (!sm.items[k] || !sm.items[k].l) return; for (var j = k; j < e; j++) sm.items[j].l--; }); });
    on("saDemote", function () { change(function (b, sm) { var k = at(sm), e = subEnd(sm.items, k); if (k === 0 || sm.items[k].l > sm.items[k - 1].l || sm.items[k].l >= 3) return; for (var j = k; j < e; j++) sm.items[j].l++; }); });
    function move(dir) {
        change(function (b, sm) {
            var k = at(sm), items = sm.items, l = items[k].l, e = subEnd(items, k), blk = items.slice(k, e);
            if (dir < 0) { var p = k - 1; while (p >= 0 && items[p].l > l) p--; if (p < 0 || items[p].l < l) return; items.splice(k, blk.length); [].splice.apply(items, [p, 0].concat(blk)); focusAt = p; }
            else { if (e >= items.length || items[e].l < l) return; var ne = subEnd(items, e), nb = ne - e; items.splice(k, blk.length); [].splice.apply(items, [k + nb, 0].concat(blk)); focusAt = k + nb; }
        });
    }
    on("saUp", function () { move(-1); }); on("saDown", function () { move(1); });
    on("saRtl", function () { change(function (b, sm) { sm.rtl = !sm.rtl; }); });
    on("saLayout", function (k) { if (!LAYOUTS[k]) return; change(function (b, sm) { sm.layout = k; }); });
    on("saColor", function (k) { change(function (b, sm) { sm.color = k; }); });
    on("saStyle", function (k) { change(function (b, sm) { sm.style = k; }); });
    on("saReset", function () { change(function (b, sm) { sm.color = "accent"; sm.style = "flat"; sm.rtl = false; delete sm.fontSize; delete b.font; }); });
    on("saBigger", function (d) { change(function (b, sm) { var p = parts(b, "show").filter(function (x) { return x.html; }), f = sm.fontSize || (p.length ? p[0].fontSize : 18); sm.fontSize = Math.max(8, Math.min(72, f + (+d || 2))); }); });
    on("saToText", function () {
        var b = cur(); if (!b) return; SL.mark(); var s = SL.slide(), i = s.boxes.indexOf(b), html = "<ul>", lvl = 0;
        b.smart.items.forEach(function (x) { while (lvl < x.l) { html += "<ul>"; lvl++; } while (lvl > x.l) { html += "</ul>"; lvl--; } html += "<li>" + esc(x.t || "") + "</li>"; });
        while (lvl-- > 0) html += "</ul>"; html += "</ul>";
        s.boxes[i] = { id: b.id, kind: "text", x: b.x, y: b.y, w: b.w, h: b.h, rot: 0, opacity: 1, fontSize: 24, html: html, anim: b.anim }; pane(false); SL.sel = [i]; SL.commit();
    });
    on("saToShapes", function () {
        var b = cur(); if (!b) return; SL.mark(); var s = SL.slide(), i = s.boxes.indexOf(b), list = SL.smartToBoxes(b);
        [].splice.apply(s.boxes, [i, 1].concat(list)); pane(false); SL.sel = list.map(function (x, k) { return i + k; }); SL.commit();
        VK.toast("Now " + list.length + " ordinary shapes you can move one by one.", "success");
    });

    // ---- galleries on the SmartArt Design tab
    function layBtn(k) { return "<button type='button' class='sl-sa-lay' data-cmd='saLayout' data-arg='" + k + "' title='" + esc(LAYOUTS[k].name) + "'>" + thumbC(k, 64) + "</button>"; }
    function drawStrips() {
        var b = cur(), g = document.getElementById("saLayGal"), sg = document.getElementById("saStyleGal"); if (!b) return;
        if (g) {
            var cat = LAYOUTS[b.smart.layout].cat, ks = Object.keys(LAYOUTS).filter(function (k) { return LAYOUTS[k].cat === cat; });
            if (ks.length > 5) { var ci = ks.indexOf(b.smart.layout), st = Math.max(0, Math.min(ks.length - 5, ci - 2)); ks = ks.slice(st, st + 5); }
            g.innerHTML = ks.map(layBtn).join("") + "<button type='button' class='sl-fxmore' data-cmd='saLayMore' data-keep title='All layouts'><i class='fa fa-caret-down'></i></button>";
            g.querySelectorAll("[data-cmd=saLayout]").forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-arg") === b.smart.layout); });
        }
        if (sg) {
            var c = colorOf(b.smart, 0, 3), c2 = colorOf(b.smart, 1, 3);
            sg.innerHTML = STYLES.map(function (s) {
                var l1 = look({ style: s[0] }, c, {}), l2 = look({ style: s[0] }, c2, {});
                var sw = function (l) { return "<i style='background:" + l.fill + ";" + (l.line !== "none" ? "border:" + Math.min(2, l.lineW || 1) + "px solid " + l.line + ";" : "") + (l.shadow ? "box-shadow:0 3px 6px rgba(0,0,0,.3);" : "") + "'></i>"; };
                return "<button type='button' class='sl-sa-style" + ((b.smart.style || "flat") === s[0] ? " on" : "") + "' data-cmd='saStyle' data-arg='" + s[0] + "' title='" + s[1] + "'>" + sw(l1) + sw(l2) + "<span>" + s[1] + "</span></button>";
            }).join("");
        }
    }
    on("saLayMore", function () {
        var html = CATS.map(function (c) { return "<div class='sl-fxg-h'>" + c[1] + "</div><div class='sl-fxg-row'>" + Object.keys(LAYOUTS).filter(function (k) { return LAYOUTS[k].cat === c[0]; }).map(layBtn).join("") + "</div>"; }).join("") +
            "<div class='sl-fxg-links'><button type='button' data-cmd='smartDialog' data-arg='change'><i class='fa fa-th'></i> More layouts…</button></div>";
        var a = document.querySelector('.vk-ribbon-tab.active [data-cmd="saLayMore"]') || document.querySelector('[data-cmd="saLayMore"]');
        var p = SL.popover(a, html, "sl-fxpop"); var b = cur();
        if (p && b) p.querySelectorAll("[data-cmd=saLayout]").forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-arg") === b.smart.layout); });
    });
    on("saColors", function () {
        var b = cur(); if (!b) { VK.toast("Select a SmartArt graphic first."); return; }
        var html = "<div class='sl-pop-h'>Change colours</div>" + COLORS.map(function (c) {
            var sm = { color: c[0] }, sw = [0, 1, 2, 3].map(function (i) { return "<i class='sl-sw' style='background:" + colorOf(sm, i, 4) + "'></i>"; }).join("");
            return "<button type='button' class='sl-optrow" + ((b.smart.color || "accent") === c[0] ? " on" : "") + "' data-cmd='saColor' data-arg='" + c[0] + "'><span class='sl-sa-sws'>" + sw + "</span><span>" + c[1] + "</span></button>";
        }).join("");
        SL.popover(document.querySelector('.vk-ribbon-tab.active [data-cmd="saColors"]') || document.querySelector('[data-cmd="saColors"]'), html, "sl-optpop");
    });

    // ---- keep the tab, the pane and the galleries in step with the selection
    var saTab = document.querySelector('.vk-ribbon-tab[data-tab="smartart-design"]');
    SL.refreshers.push(function () {
        var b = cur();
        if (saTab) {
            saTab.hidden = !b;
            if (!b && saTab.classList.contains("active")) { var home = document.querySelector('.vk-ribbon-tab[data-tab="home"]'); if (home) home.click(); }
        }
        if (b) {
            drawStrips();
            if (paneEl && (paneFor !== b.id || paneSig !== JSON.stringify(b.smart.items))) fillPane(b);
            if (paneEl) placePane();
        } else if (paneEl && !(document.activeElement && paneEl.contains(document.activeElement))) pane(false);
        if (!b) thumbCache = {};
    });
    var baseFit = SL.onFit; SL.onFit = function (s) { if (baseFit) baseFit(s); placePane(); };
    window.addEventListener("resize", placePane);
})();
