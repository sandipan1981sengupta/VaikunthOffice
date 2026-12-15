/* Vishwaroopa Slides · turns a deck into a PowerPoint file (.pptx) in the browser with PptxGenJS (MIT).
   Text, shapes, pictures, tables, charts, icons, video links, ink, notes, sections, footers and hidden slides go
   through PptxGenJS; transitions and animations are then written into each slide's XML (JSZip comes with PptxGenJS).
   A 16:9 slide is 10 × 5.625 in (960 px → 96 px an inch); a 4:3 slide is 10 × 7.5 in (720 px → 72 px an inch). */
(function () {
    "use strict";
    var SL = window.SL;
    var ctx = document.createElement("canvas").getContext("2d");
    // any CSS colour → "RRGGBB" (the browser does the parsing)
    function hex(css, fallback) {
        if (!css || css === "none" || css === "transparent") return fallback;
        css = SL.resolve(css);
        if (/gradient/.test(css)) { var m0 = css.match(/#[0-9a-f]{6}/i); return m0 ? m0[0].slice(1).toUpperCase() : fallback; }
        ctx.fillStyle = "#000"; ctx.fillStyle = css;
        var v = ctx.fillStyle;
        if (v[0] === "#") return v.slice(1).toUpperCase();
        var m = v.match(/\d+(\.\d+)?/g);
        if (!m || m.length < 3) return fallback;
        return m.slice(0, 3).map(function (n) { return ("0" + (+n).toString(16)).slice(-2); }).join("").toUpperCase();
    }

    // a box's HTML → PptxGenJS text runs (paragraphs, bullets, numbers, bold / italic / underline / strike, colours, sizes, links)
    var NUMSTY = { decimal: "arabicPeriod", "lower-alpha": "alphaLcPeriod", "upper-alpha": "alphaUcPeriod", "lower-roman": "romanLcPeriod", "upper-roman": "romanUcPeriod", "sl-paren-dec": "arabicParenR", "sl-paren-la": "alphaLcParenR", "sl-circled": "circleNumDbPlain" };
    function runs(html, base) {
        var root = document.createElement("div");
        root.innerHTML = html;
        root.querySelectorAll("img").forEach(function (n) { n.remove(); });
        var out = [];
        function para() { if (out.length) out[out.length - 1].options.breakLine = true; }
        var BLOCK = /^(P|DIV|LI|H[1-6]|UL|OL|BLOCKQUOTE)$/;
        function isBlock(n) { return n && n.nodeType === 1 && BLOCK.test(n.tagName); }
        function walk(node, st) {
            if (node.nodeType === 3) {
                var t = node.nodeValue.replace(/\s+/g, " ");
                if (!t.length) return;
                if (!t.trim() && (/^(UL|OL)$/.test(node.parentNode.tagName) || isBlock(node.previousSibling) || isBlock(node.nextSibling))) return;
                var o = { bold: st.b, italic: st.i, underline: st.u ? { style: "sng" } : undefined, strike: st.s ? "sngStrike" : undefined, color: st.color || base.color, fontSize: st.size || base.size };
                if (st.font) o.fontFace = st.font;
                if (st.hl) o.highlight = st.hl;
                if (st.href) o.hyperlink = { url: st.href };
                if (st.sup) o.superscript = true; if (st.sub) o.subscript = true;
                if (st.li && st.li.pending) { o.bullet = st.li.bullet; o.indentLevel = st.level; st.li.pending = false; }
                out.push({ text: t, options: o });
                return;
            }
            if (node.nodeType !== 1) return;
            var tag = node.tagName, s = Object.assign({}, st), css = node.style || {};
            if (tag === "BR") { out.push({ text: "", options: { breakLine: true, fontSize: base.size } }); return; }
            if (tag === "B" || tag === "STRONG" || tag === "TH") s.b = true;
            if (tag === "I" || tag === "EM") s.i = true;
            if (tag === "U") s.u = true;
            if (tag === "S" || tag === "STRIKE" || tag === "DEL") s.s = true;
            if (tag === "SUP") s.sup = true; if (tag === "SUB") s.sub = true;
            if (tag === "A" && node.getAttribute("href")) s.href = node.getAttribute("href");
            if (css.color) s.color = hex(css.color, s.color);
            if (css.backgroundColor) s.hl = hex(css.backgroundColor, null);
            if (/bold|[6-9]00/.test(css.fontWeight)) s.b = true;
            if (css.fontStyle === "italic") s.i = true;
            if (/underline/.test(css.textDecoration || css.textDecorationLine || "")) s.u = true;
            if (/line-through/.test(css.textDecoration || css.textDecorationLine || "")) s.s = true;
            if (css.fontSize && /px$/.test(css.fontSize)) s.size = Math.round(parseFloat(css.fontSize) * base.ppx);
            if (css.fontFamily) s.font = css.fontFamily.split(",")[0].replace(/["']/g, "").trim();
            if (tag === "FONT" && node.getAttribute("color")) s.color = hex(node.getAttribute("color"), s.color);
            if (tag === "FONT" && node.getAttribute("face")) s.font = node.getAttribute("face");
            if (tag === "UL" || tag === "OL") { s.list = tag; s.level = (st.level || 0) + (st.list ? 1 : 0); }
            var block = BLOCK.test(tag);
            if (block && tag !== "UL" && tag !== "OL") para();
            if (tag === "LI") s.li = { pending: true, bullet: s.list === "OL" ? { type: "number", style: NUMSTY[base.num] || undefined } : base.bul ? { code: base.bul.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0"), color: base.bulColor ? hex(base.bulColor, undefined) : undefined } : true };
            for (var c = node.firstChild; c; c = c.nextSibling) walk(c, s);
            if (block) para();
        }
        walk(root, { b: base.bold, i: false, u: false, level: 0 });
        while (out.length && !out[out.length - 1].text.trim() && !out[out.length - 1].options.bullet) out.pop();
        while (out.length && !out[0].text.trim() && !out[0].options.bullet) out.shift();
        if (out.length) out[out.length - 1].options.breakLine = false;
        return out.length ? out : [{ text: "", options: { fontSize: base.size } }];
    }

    var PRESET = { rect: "rect", round: "roundRect", ellipse: "ellipse", triangle: "triangle", rtriangle: "rtTriangle", diamond: "diamond", parallelogram: "parallelogram", trapezoid: "trapezoid",
        pentagon: "pentagon", hexagon: "hexagon", octagon: "octagon", arrowR: "rightArrow", arrowL: "leftArrow", arrowU: "upArrow", arrowD: "downArrow", chevron: "chevron", star5: "star5", heart: "heart", callout: "wedgeRectCallout", plus: "plus" };
    var TSTYLE = { acc: null, dark: "1F2238", light: "F1F2F4", lines: null, plain: null };

    function glyphPng(name, color, px) {
        var i = document.createElement("i"); i.className = "fa fa-" + name; i.style.position = "absolute"; i.style.left = "-9999px"; document.body.appendChild(i);
        var ch = getComputedStyle(i, "::before").content.replace(/["']/g, ""); i.remove();
        if (!ch || ch === "none") return null;
        var c = document.createElement("canvas"); c.width = c.height = px; var g = c.getContext("2d");
        g.font = px * .86 + "px FontAwesome"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#" + color; g.fillText(ch, px / 2, px / 2 + px * .04);
        return c.toDataURL("image/png");
    }
    function inkPng(ink, W, H) {
        var k = 2, c = document.createElement("canvas"); c.width = W * k; c.height = H * k; var g = c.getContext("2d"); g.lineCap = "round"; g.lineJoin = "round";
        ink.forEach(function (s) {
            g.strokeStyle = s.c; g.globalAlpha = s.m === "marker" ? .4 : 1; g.lineWidth = (s.m === "marker" ? s.w * 3 : s.w) * k; g.beginPath();
            for (var j = 0; j < s.p.length; j += 2) { var x = s.p[j] / 100 * W * k, y = s.p[j + 1] / 100 * H * k; if (j) g.lineTo(x, y); else g.moveTo(x, y); }
            g.stroke();
        });
        return c.toDataURL("image/png");
    }
    // the theme's background art (gradients, sun, bars) as a picture, drawn by the browser
    var bgCache = {};
    function background(deck, s) {
        var key = deck.theme + deck.variant + JSON.stringify(deck.design || {}) + s.layout + (s.background || "") + deck.size;
        if (bgCache[key]) return bgCache[key];
        var f = deck.footer; deck.footer = {};
        var p = SL.slideCanvas({ layout: s.layout, background: s.background, boxes: [], ink: [], comments: [], id: "bg" }, 1.5)
            .then(function (c) { return c.toDataURL("image/png"); }).catch(function () { return null; });
        deck.footer = f;
        bgCache[key] = p; return p;
    }

    function addBox(pptx, slide, b, th, ppi, ppx, W, H, deck) {
        var x = b.x / 100 * W / ppi, y = b.y / 100 * H / ppi, w = b.w / 100 * W / ppi, h = b.h / 100 * H / ppi;
        var role = b.role || "", size = Math.max(6, Math.round((b.fontSize || 24) * ppx));
        var isShape = b.kind === "shape";
        var dfltColor = isShape ? (b.fill === "none" ? hex(th.text) : "FFFFFF") : role === "title" ? hex(th.title) : hex(th.text);
        var color = hex(b.color, dfltColor);
        var common = { x: x, y: y, w: w, h: h, objectName: (SL.morphIds && SL.morphIds[b.id] ? "!!" : "") + b.id };
        if (b.rot) common.rotate = b.rot;
        if (b.flipH) common.flipH = true;
        if (b.flipV) common.flipV = true;
        if (b.hide) return;
        var link = b.link ? (/^#slide:(\d+)$/.test(b.link) ? { slide: +b.link.split(":")[1] } : { url: b.link }) : null;
        var shadow = b.shadow ? { type: "outer", blur: 8, offset: 4, angle: 45, color: "000000", opacity: .35 } : undefined;
        if (b.fx && SL.fxPptxShadow) { var fxs = SL.fxPptxShadow(b); if (fxs) shadow = fxs; }
        var trans = b.opacity < 1 ? Math.round((1 - b.opacity) * 100) : 0;
        if (SL.exportKinds && SL.exportKinds[b.kind]) { SL.exportKinds[b.kind]({ pptx: pptx, slide: slide, b: b, common: common, x: x, y: y, w: w, h: h, th: th, ppx: ppx, hex: hex, shadow: shadow, link: link, trans: trans }); return; }
        if (b.kind === "image") {
            if (!b.src) return;
            var io = Object.assign({ data: (SL.baked && SL.baked[b.id]) || b.src, altText: b.alt || "", sizing: { type: "contain", w: w, h: h } }, common);
            if (link) io.hyperlink = link; if (trans) io.transparency = trans;
            slide.addImage(io); return;
        }
        if (b.kind === "icon") {
            var png = glyphPng(b.src || "star", hex(b.color, hex("var(--acc)")), 256);
            if (png) { var s2 = Math.min(w, h), o2 = Object.assign({}, common, { data: png, x: x + (w - s2) / 2, y: y + (h - s2) / 2, w: s2, h: s2, altText: b.alt || b.src }); if (link) o2.hyperlink = link; slide.addImage(o2); }
            return;
        }
        if (b.kind === "chart") {
            var c = b.chart || {}, T = pptx.ChartType, type = { column: T.bar, bar: T.bar, line: T.line, area: T.area, pie: T.pie, doughnut: T.doughnut }[c.type] || T.bar;
            var data = (c.series || []).map(function (s) { return { name: s.name, labels: c.labels || [], values: (s.values || []).map(function (v) { return +v || 0; }) }; });
            if (/pie|doughnut/.test(c.type)) data = data.slice(0, 1);
            var tc = hex(b.color, hex(th.text)), cs = Math.max(8, Math.round(size * .75));
            var co = Object.assign({}, common, {
                barDir: c.type === "bar" ? "bar" : "col", barGapWidthPct: 60, chartColors: SL.palette().map(function (p) { return hex(p); }),
                showLegend: c.legend !== false && (data.length > 1 || /pie|doughnut/.test(c.type)), legendPos: "b", legendFontSize: cs, legendColor: tc,
                showTitle: !!c.title, title: c.title || "", titleFontSize: Math.round(cs * 1.2), titleColor: tc,
                catAxisLabelColor: tc, valAxisLabelColor: tc, catAxisLabelFontSize: cs, valAxisLabelFontSize: cs, valGridLine: { color: "D0D3DE", style: "solid", size: .5 },
                showPercent: /pie|doughnut/.test(c.type), dataLabelColor: "FFFFFF", dataLabelFontSize: cs, holeSize: 52
            });
            delete co.rotate;
            slide.addChart(type, data, co); return;
        }
        if (b.kind === "table") {
            var d = document.createElement("div"); d.innerHTML = b.html; var tbl = d.querySelector("table"); if (!tbl) return;
            var head = b.tableStyle === "dark" ? "1F2238" : b.tableStyle === "light" ? "E5E7EB" : b.tableStyle === "plain" || b.tableStyle === "lines" ? null : hex("var(--acc)"), band = b.tableStyle === "plain" ? null : "F4F5F8";
            var rows = Array.prototype.map.call(tbl.rows, function (r, ri) {
                return Array.prototype.map.call(r.cells, function (cell) {
                    var th0 = cell.tagName === "TH" || ri === 0;
                    var o = { bold: th0, color: th0 && head && b.tableStyle !== "light" ? "FFFFFF" : hex(b.color, "1F2238"), fontSize: size, valign: "middle", margin: 4 };
                    if (th0 && head) o.fill = { color: head }; else if (ri % 2 === 0 && band) o.fill = { color: band }; else o.fill = { color: "FFFFFF" };
                    if (cell.colSpan > 1) o.colspan = cell.colSpan;
                    return { text: (cell.innerText || "").trim(), options: o };
                });
            });
            slide.addTable(rows, { x: x, y: y, w: w, fontFace: b.font || th.font, border: { type: "solid", pt: .75, color: b.tableStyle === "lines" ? "1F2238" : "D5D8E2" }, autoPage: false, objectName: (SL.morphIds && SL.morphIds[b.id] ? "!!" : "") + b.id });
            return;
        }
        if (b.kind === "video") {
            var yt = SL.ytId(b.src);
            try {
                if (yt) { slide.addMedia(Object.assign({ type: "online", link: "https://www.youtube.com/embed/" + yt }, common)); return; }
            } catch (e) { }
            slide.addText([{ text: "▶ " + (b.alt || "Video"), options: { hyperlink: { url: b.src }, color: "FFFFFF", fontSize: 18 } }], Object.assign({ fill: { color: "1F2238" }, align: "center", valign: "middle" }, common));
            return;
        }
        if (b.kind === "audio") {
            try { var mm = /^data:([^;]+);base64,/.exec(b.src || ""); if (mm) { slide.addMedia(Object.assign({ type: "audio", data: b.src.replace(/^data:/, ""), extn: (mm[1].split("/")[1] || "mp3").replace("mpeg", "mp3") }, common)); return; } } catch (e) { }
            slide.addText("🔊 " + (b.alt || "Sound"), Object.assign({ fontSize: 14, color: hex(th.text) }, common));
            return;
        }
        if (isShape && SL.SHAPES[b.shape] && SL.SHAPES[b.shape].line) {
            var lc = hex(b.line, hex("var(--acc)")), lo = Object.assign({}, common, { y: y + h / 2, h: 0, line: { color: lc, width: Math.max(.75, (b.lineW || 3) * ppx), endArrowType: SL.SHAPES[b.shape].arrow ? "triangle" : undefined, beginArrowType: SL.SHAPES[b.shape].arrow2 ? "triangle" : undefined } });
            slide.addShape("line", lo); return;
        }
        var opts = Object.assign({
            margin: [4, 8, 4, 8], fontFace: b.font || (/^(title|caption\d?)$/.test(role) && th.hfont ? th.hfont : th.font), color: color, fontSize: size,
            valign: b.valign || (/^body/.test(role) ? "top" : "middle"), align: b.align || (isShape ? "center" : "left"), fit: "shrink",
            bold: role === "title" || !!b.bold, lineSpacingMultiple: b.lineSpacing || undefined, shadow: shadow,
            charSpacing: b.charSp ? Math.round(b.charSp * ppx * 10) / 10 : undefined,
            vert: { rot90: "vert", rot270: "vert270", stacked: "wordArtVert" }[b.textDir] || undefined
        }, common);
        if (link) opts.hyperlink = link;
        if (isShape) {
            opts.shape = PRESET[b.shape] || (SL.SHAPES[b.shape] && SL.SHAPES[b.shape].p) || "rect";
            if (b.pts && SL.custGeom) { var cg = SL.custGeom(b, w, h); if (cg) { opts.shape = pptx.ShapeType.custGeom; opts.points = cg; } }
            if (b.shape === "round") opts.rectRadius = .12;
            opts.fill = b.fill === "none" ? { type: "none" } : { color: hex(SL.solidFill(b.fill) || "var(--acc)", hex("var(--acc)")), transparency: trans };
        } else if (b.fill && b.fill !== "none") opts.fill = { color: hex(SL.solidFill(b.fill), "FFFFFF"), transparency: trans };
        if (b.line && b.line !== "none") opts.line = { color: hex(b.line, "1F2238"), width: Math.max(.5, (b.lineW || 2) * ppx), dashType: b.dash || undefined };
        else if (isShape) opts.line = { type: "none" };
        if (b.tline) opts.outline = { color: hex(b.tline, "1F2238"), size: Math.max(.5, (b.tlineW || 1.5) * ppx) };
        if (b.tglow) opts.glow = { color: hex(b.tglow, "FFD700"), size: Math.max(2, (b.tglowS || 6) * ppx), opacity: .6 };
        var bhtml = b.eq && window.VKEq ? String(VKEq.text(b.eq)).replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }) : (b.html || "");
        var r = runs(bhtml, { color: color, size: size, bold: role === "title" || !!b.bold, ppx: ppx, bul: SL.bulletChar ? SL.bulletChar(b) : null, num: b.numStyle, bulColor: b.bulletColor });
        if (!b.html && !b.eq && role) return;   // empty placeholders don't go into the file
        if (b.eq) (SL.eqOut = SL.eqOut || {})[b.id] = { src: b.eq, size: size * 100, color: color };
        slide.addText(r, opts);
    }

    // ------------------------------------------------------------ transitions and animations as slide XML
    function trXml(s) {
        var t = s.transition || {}, type = t.type || "none", dir = { left: "l", right: "r", up: "u", down: "d" }[t.dir || "left"] || "l";
        var dur = t.dur || .7, spd = dur <= .5 ? "fast" : dur <= 1 ? "med" : "slow";
        var adv = s.advanceAfter != null ? ' advTm="' + Math.round(s.advanceAfter * 1000) + '"' : "";
        if (type === "none" && !adv) return "";
        if (type === "morph") {
            // real Morph where the viewer knows it, a fade elsewhere; shapes kept across slides carry "!!" names
            var opt = { words: "byWord", chars: "byChar" }[t.dir] || "byObject";
            return '<mc:AlternateContent><mc:Choice Requires="p159"><p:transition spd="slow"' + adv + '><p159:morph option="' + opt + '"/></p:transition></mc:Choice>' +
                '<mc:Fallback><p:transition spd="slow"' + adv + '><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>';
        }
        var inner = { fade: "<p:fade/>", push: '<p:push dir="' + dir + '"/>', wipe: '<p:wipe dir="' + dir + '"/>', split: '<p:split orient="' + (dir === "u" || dir === "d" ? "horz" : "vert") + '" dir="out"/>',
            reveal: '<p:pull dir="' + dir + '"/>', cover: '<p:cover dir="' + dir + '"/>', zoom: "<p:zoom/>", flip: "<p:fade/>" }[type] || "";
        return '<p:transition spd="' + spd + '"' + adv + ">" + inner + "</p:transition>";
    }
    function animXml(s, ids) {
        var st = SL.animSteps(s); if (!st.length) return "";
        var n = 2, bld = {};
        function id() { return ++n; }
        function tgt(sp) { return '<p:tgtEl><p:spTgt spid="' + sp + '"/></p:tgtEl>'; }
        function vis(sp, v, delay) { return '<p:set><p:cBhvr><p:cTn id="' + id() + '" dur="1" fill="hold"><p:stCondLst><p:cond delay="' + (delay || 0) + '"/></p:stCondLst></p:cTn>' + tgt(sp) + '<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="' + v + '"/></p:to></p:set>'; }
        function anim(sp, attr, from, to, ms) { return '<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base"><p:cTn id="' + id() + '" dur="' + ms + '" fill="hold"/>' + tgt(sp) + '<p:attrNameLst><p:attrName>' + attr + '</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst><p:tav tm="0"><p:val><p:strVal val="' + from + '"/></p:val></p:tav><p:tav tm="100000"><p:val><p:strVal val="' + to + '"/></p:val></p:tav></p:tavLst></p:anim>'; }
        function fx(sp, how, filter, ms) { return '<p:animEffect transition="' + how + '" filter="' + filter + '"><p:cBhvr><p:cTn id="' + id() + '" dur="' + ms + '"/>' + tgt(sp) + "</p:cBhvr></p:animEffect>"; }
        var groups = "";
        st.forEach(function (stp, si) {
            var effects = "";
            stp.items.forEach(function (it, k) {
                var b = it.b, a = b.anim, sp = ids[b.id]; if (!sp) return;
                var ms = Math.max(1, Math.round(it.dur * 1000)), e = a.effect, d = a.dir || "up";
                var node = (a.start || "click") === "click" && k === 0 ? "clickEffect" : (a.start === "after" ? "afterEffect" : "withEffect");
                var cls = /pulse|spin|teeter/.test(e) ? "emph" : /Out$/.test(e) ? "exit" : "entr";
                var preset = { appear: 1, fade: 10, fly: 2, float: 42, zoom: 53, wipe: 22, grow: 31, pulse: 6, spin: 8, teeter: 32, fadeOut: 10, flyOut: 2, zoomOut: 53 }[e] || 10;
                var sub = /fly|wipe/i.test(e) ? { up: 4, down: 1, left: 2, right: 8 }[d] : 0;
                var body = "";
                var fly = { up: ["#ppt_x", "1+#ppt_h/2"], down: ["#ppt_x", "0-#ppt_h/2"], left: ["1+#ppt_w/2", "#ppt_y"], right: ["0-#ppt_w/2", "#ppt_y"] }[d] || ["#ppt_x", "1+#ppt_h/2"];
                if (cls === "entr") {
                    body += vis(sp, "visible");
                    if (e === "fade") body += fx(sp, "in", "fade", ms);
                    if (e === "fly") body += anim(sp, "ppt_x", fly[0], "#ppt_x", ms) + anim(sp, "ppt_y", fly[1], "#ppt_y", ms);
                    if (e === "float") body += fx(sp, "in", "fade", ms) + anim(sp, "ppt_y", d === "down" ? "#ppt_y-.1" : "#ppt_y+.1", "#ppt_y", ms);
                    if (e === "zoom" || e === "grow") body += fx(sp, "in", "fade", ms) + anim(sp, "ppt_w", "0", "#ppt_w", ms) + anim(sp, "ppt_h", "0", "#ppt_h", ms);
                    if (e === "wipe") body += fx(sp, "in", "wipe(" + ({ up: "up", down: "down", left: "left", right: "right" }[d] || "up") + ")", ms);
                } else if (cls === "exit") {
                    if (e === "fadeOut") body += fx(sp, "out", "fade", ms);
                    if (e === "flyOut") body += anim(sp, "ppt_x", "#ppt_x", fly[0], ms) + anim(sp, "ppt_y", "#ppt_y", fly[1], ms);
                    if (e === "zoomOut") body += fx(sp, "out", "fade", ms) + anim(sp, "ppt_w", "#ppt_w", "0", ms) + anim(sp, "ppt_h", "#ppt_h", "0", ms);
                    body += vis(sp, "hidden", ms - 1);
                } else {
                    if (e === "pulse") body += '<p:animScale><p:cBhvr><p:cTn id="' + id() + '" dur="' + Math.round(ms / 2) + '" autoRev="1" fill="hold"/>' + tgt(sp) + '</p:cBhvr><p:by x="114000" y="114000"/></p:animScale>';
                    if (e === "spin") body += '<p:animRot by="21600000"><p:cBhvr><p:cTn id="' + id() + '" dur="' + ms + '" fill="hold"/>' + tgt(sp) + '<p:attrNameLst><p:attrName>r</p:attrName></p:attrNameLst></p:cBhvr></p:animRot>';
                    if (e === "teeter") body += '<p:animRot by="360000"><p:cBhvr><p:cTn id="' + id() + '" dur="' + Math.round(ms / 4) + '" autoRev="1" repeatCount="2000" fill="hold"/>' + tgt(sp) + '<p:attrNameLst><p:attrName>r</p:attrName></p:attrNameLst></p:cBhvr></p:animRot>';
                }
                if (/text|shape/.test(b.kind)) bld[sp] = true;
                effects += '<p:par><p:cTn id="' + id() + '" presetID="' + preset + '" presetClass="' + cls + '" presetSubtype="' + sub + '" fill="hold" grpId="0" nodeType="' + node + '"><p:stCondLst><p:cond delay="' + Math.round(it.delay * 1000) + '"/></p:stCondLst><p:childTnLst>' + body + "</p:childTnLst></p:cTn></p:par>";
            });
            if (!effects) return;
            var start = '<p:cond delay="indefinite"/>' + (stp.auto && si === 0 ? '<p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond>' : "");
            groups += '<p:par><p:cTn id="' + id() + '" fill="hold"><p:stCondLst>' + start + '</p:stCondLst><p:childTnLst><p:par><p:cTn id="' + id() + '" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>' + effects + "</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>";
        });
        if (!groups) return "";
        return '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>' + groups +
            '</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst>' +
            (Object.keys(bld).length ? "<p:bldLst>" + Object.keys(bld).map(function (sp) { return '<p:bldP spid="' + sp + '" grpId="0" animBg="1"/>'; }).join("") + "</p:bldLst>" : "") + "</p:timing>";
    }
    // equations: the text box's first paragraph becomes Office Math, its plain text kept as the fallback
    function eqXml(xml, s) {
        if (!window.VKEq || !VKEq.omml || !SL.eqOut) return xml;
        s.boxes.forEach(function (b) {
            var q = SL.eqOut[b.id]; if (!q) return;
            var at = xml.search(new RegExp('<p:cNvPr\\b[^>]*name="(!!)?' + String(b.id).replace(/[^\w-]/g, "") + '"')); if (at < 0) return;
            var p0 = xml.indexOf("<a:p>", at), p1 = xml.indexOf("</a:p>", at), sp = xml.indexOf("</p:sp>", at);
            if (p0 < 0 || p1 < 0 || p1 > sp) { p0 = xml.indexOf("<a:p", at); if (p0 < 0 || p0 > sp) return; }
            var r0 = xml.indexOf("<a:r>", p0), r1 = xml.lastIndexOf("</a:r>", p1);
            if (r0 < 0 || r1 < 0 || r0 > p1) return;
            r1 += 6;
            var rpr = '<a:rPr lang="en-IN" i="1" sz="' + q.size + '"><a:solidFill><a:srgbClr val="' + q.color + '"/></a:solidFill><a:latin typeface="Cambria Math"/></a:rPr>';
            var mathXml = '<mc:AlternateContent><mc:Choice Requires="a14"><a14:m><m:oMathPara><m:oMathParaPr><m:jc m:val="left"/></m:oMathParaPr>' + VKEq.omml(q.src, rpr) +
                '</m:oMathPara></a14:m></mc:Choice><mc:Fallback>' + xml.slice(r0, r1) + '</mc:Fallback></mc:AlternateContent>';
            xml = xml.slice(0, r0) + mathXml + xml.slice(r1);
        });
        return xml;
    }
    function patchXml(xml, s) {
        var ids = {};
        var re = /<p:cNvPr\b([^>]*)>/g, m;
        while ((m = re.exec(xml))) { var a = m[1], idm = /\bid="(\d+)"/.exec(a), nm = /\bname="([^"]*)"/.exec(a); if (idm && nm) ids[nm[1].replace(/^!!/, "")] = idm[1]; }
        xml = eqXml(xml, s);
        var extra = trXml(s) + animXml(s, ids);
        if (/mc:AlternateContent/.test(extra + xml)) xml = xml.replace(/<p:sld\b/, function (t) {
            var add = "";
            if (xml.indexOf('xmlns:mc=') < 0) add += ' xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"';
            if (xml.indexOf('xmlns:p159=') < 0) add += ' xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main"';
            if (xml.indexOf('xmlns:a14=') < 0) add += ' xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main"';
            if (xml.indexOf('xmlns:m=') < 0) add += ' xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
            return t + add;
        });
        if (s.hidden) xml = xml.replace(/<p:sld\b/, '<p:sld show="0"');
        if (!extra) return xml;
        var at = xml.indexOf("<p:extLst"); if (at < 0 || at < xml.indexOf("</p:clrMapOvr>")) at = xml.lastIndexOf("</p:sld>");
        return xml.slice(0, at) + extra + xml.slice(at);
    }

    function build(deck, fileName, opts) {
        opts = opts || {};
        var pptx = new PptxGenJS(), W = SL.W(), H = SL.H, four = deck.size === "4:3";
        pptx.layout = four ? "LAYOUT_4x3" : "LAYOUT_16x9";
        var ppi = four ? 72 : 96, ppx = 72 / ppi;
        pptx.title = fileName.replace(/\.pptx$/i, "");
        pptx.company = "Vaikunth Desk";
        pptx.author = VK.me || "";
        var pr = deck.props || {};
        if (pr.title) pptx.title = pr.title; if (pr.subject) pptx.subject = pr.subject; if (pr.company) pptx.company = pr.company; if (pr.author) pptx.author = pr.author;
        var th = Object.assign({}, SL.theme()), f = deck.footer || {};
        var sections = {};
        SL.baked = {}; SL.eqOut = {}; SL.morphIds = null;
        if (deck.slides.some(function (s) { return s.transition && s.transition.type === "morph"; })) {
            var seen = {}; SL.morphIds = {};
            deck.slides.forEach(function (s) { s.boxes.forEach(function (b) { if (seen[b.id]) SL.morphIds[b.id] = 1; seen[b.id] = 1; }); });
        }
        return Promise.all((SL.exportPrep || []).map(function (fn) { return fn(deck); })).then(function () { return Promise.all(deck.slides.map(function (s) { return background(deck, s); })); }).then(function (bgs) {
            deck.slides.forEach(function (s, i) {
                var opts = {};
                if (s.section && !sections[s.section]) { pptx.addSection({ title: s.section }); sections[s.section] = 1; }
                var cur = Object.keys(sections).pop(); if (cur) opts.sectionTitle = cur;
                var slide = pptx.addSlide(opts);
                if (bgs[i]) slide.background = { data: bgs[i] };
                else slide.background = { color: hex(s.background, th.hex) };
                s.boxes.forEach(function (b0) { (b0.kind === "smart" && SL.smartToBoxes ? SL.smartToBoxes(b0) : [b0]).forEach(function (b) { try { addBox(pptx, slide, b, th, ppi, ppx, W, H, deck); } catch (e) { console.warn("Box not exported", b, e); } }); });
                if (s.ink && s.ink.length) slide.addImage({ data: inkPng(s.ink, W, H), x: 0, y: 0, w: W / ppi, h: H / ppi });
                if (!(f.notOnTitle && s.layout === "title")) {
                    var fc = hex(th.text), fy = H / ppi - .45;
                    if (f.date) slide.addText(new Date().toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }), { x: .3, y: fy, w: 2.5, h: .3, fontSize: 10, color: fc, transparency: 30 });
                    if (f.text) slide.addText(f.text, { x: W / ppi / 2 - 3, y: fy, w: 6, h: .3, fontSize: 10, color: fc, align: "center", transparency: 30 });
                    if (f.slideNumber) slide.slideNumber = { x: W / ppi - 1.1, y: fy, w: .8, h: .3, fontSize: 10, color: fc, align: "right" };
                }
                if (s.notes) slide.addNotes(s.notes);
            });
            return pptx.write({ outputType: "arraybuffer", compression: true });
        }).then(function (buf) {
            return JSZip.loadAsync(buf).then(function (zip) {
                return Promise.all(deck.slides.map(function (s, i) {
                    var path = "ppt/slides/slide" + (i + 1) + ".xml", file = zip.file(path);
                    if (!file) return null;
                    return file.async("string").then(function (xml) { zip.file(path, patchXml(xml, s)); });
                })).then(function () {
                    // Save as Show (.ppsx): the same package, marked to open straight into the slide show
                    if (!opts.show) return null;
                    var ct = zip.file("[Content_Types].xml");
                    return ct && ct.async("string").then(function (x) { zip.file("[Content_Types].xml", x.replace("presentationml.presentation.main+xml", "presentationml.slideshow.main+xml")); });
                }).then(function () { return zip.generateAsync({ type: "blob", mimeType: opts.show ? "application/vnd.openxmlformats-officedocument.presentationml.slideshow" : "application/vnd.openxmlformats-officedocument.presentationml.presentation", compression: "DEFLATE" }); });
            });
        }).then(function (blob) { VK.download(blob, fileName); });
    }

    window.VKPptx = { build: build, runs: runs };
})();
