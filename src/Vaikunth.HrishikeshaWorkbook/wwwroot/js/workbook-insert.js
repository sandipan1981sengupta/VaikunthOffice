/* Hrishikesha Workbook: shapes, text boxes, WordArt, icons, illustrations, equations, signature lines,
   header and footer, Shape Format and Picture Format tabs, workbook themes and sheet backgrounds.
   Every shape, style, theme and equation list here is our own. ES5 only (NUglify). */
(function () {
    "use strict";
    if (!window.WB || !window.VK) return;
    var E = window.WBE, layer = document.getElementById("layer"), scroll = document.getElementById("scroll");
    function on(c, f) { VK.on(c, f); }
    function sh() { return WB.sh(); }
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
    function meta() { WB.book.meta = WB.book.meta || {}; return WB.book.meta; }
    if (WB.objLists.indexOf("shapes") < 0) WB.objLists.push("shapes");


    var K = window.VKShapes, SH = K.SH, GROUPS = K.GROUPS, isLine = K.isLine, STYLES = K.STYLES, WA = K.WA, FRAMES = K.FRAMES, FILTERS = K.FILTERS, ICONS = K.ICONS, CROPS = K.CROPS, fillOf = K.fillOf;
    WB.SHAPES = SH; WB.SHAPE_STYLES = STYLES; WB.WORDART = WA;



    // ------------------------------------------------------------ drawing shapes on the object layer

    function shapeHtml(o, selId) {
        var k = o.shape, w = o.w, h = o.h, inner = "", tr = [];
        if (o.rot) tr.push("rotate(" + o.rot + "deg)"); if (o.flipH) tr.push("scaleX(-1)"); if (o.flipV) tr.push("scaleY(-1)");
        var txtCss = "color:" + (o.color || "var(--wb-shape-ink,#1F2238)") + ";font-size:" + (o.size || 16) + "px;text-align:" + (o.align || "center") + ";justify-content:" + ({ top: "flex-start", bottom: "flex-end" }[o.valign] || "center") + ";" + (o.bold ? "font-weight:700;" : "") + (o.italic ? "font-style:italic;" : "") + (o.font ? "font-family:" + o.font + ";" : "");
        if (k === "icon") inner = "<div class='wb-shape-icon' style='color:" + (o.fill && o.fill !== "none" && !/^grad/.test(o.fill) ? o.fill : "#127A4F") + ";font-size:" + Math.round(Math.min(w, h) * .82) + "px'><i class='fa fa-" + esc(o.icon) + "'></i></div>";
        else if (k === "sig") inner = "<div class='wb-sig'><span class='wb-sig-x'>✕</span><div class='wb-sig-line'></div><b>" + esc(o.signer || "") + "</b><small>" + esc(o.signerTitle || "") + "</small></div>";
        else if (k !== "textbox" && SH[k]) {
            var fl = fillOf(isLine(k) ? "none" : o.fill, o.id), lw = o.lineW == null ? (isLine(k) ? 3 : 1.5) : o.lineW, pad = lw;
            inner = "<svg class='wb-shape-svg' viewBox='" + (-pad) + " " + (-pad) + " " + (w + pad * 2) + " " + (h + pad * 2) + "' width='" + (w + pad * 2) + "' height='" + (h + pad * 2) + "' style='left:" + (-pad) + "px;top:" + (-pad) + "px'>" + fl[1] +
                "<path d='" + SH[k][2](w, h) + "' fill='" + fl[0] + "' fill-rule='evenodd' stroke='" + (o.line || "none") + "' stroke-width='" + lw + "'" + (o.dash ? " stroke-dasharray='" + (o.dash === "dot" ? "2 4" : "8 5") + "'" : "") + " stroke-linejoin='round' stroke-linecap='round' opacity='" + (o.alpha == null ? 1 : o.alpha) + "'/></svg>";
        }
        var text = k === "icon" || k === "sig" || isLine(k) ? "" : "<div class='wb-shape-text" + (o.wa != null ? " wa" : "") + "' style='" + txtCss + "'><span" + (o.wa != null && WA[o.wa] ? " style='" + WA[o.wa].css + "'" : "") + ">" + (o.eq && window.VKEq ? "<span class='vk-eq'>" + VKEq.html(o.eq) + "</span>" : esc(o.text || "").replace(/\n/g, "<br>")) + "</span></div>";
        return "<div class='wb-obj wb-shape" + (k === "textbox" ? " wb-textbox" : "") + (o.shadow ? " shadow" : "") + (o.id === selId ? " sel" : "") + "' data-obj='" + o.id + "' style='left:" + o.x + "px;top:" + o.y + "px;width:" + w + "px;height:" + h + "px;" + (tr.length ? "transform:" + tr.join(" ") + ";" : "") + (k === "textbox" && o.fill && o.fill !== "none" ? "background:" + (/^grad:/.test(o.fill) ? "linear-gradient(135deg," + o.fill.slice(5).replace(":", ",") + ")" : o.fill) + ";" : "") + (k === "textbox" && o.line && o.line !== "none" ? "border:" + (o.lineW || 1) + "px solid " + o.line + ";" : "") + "'>" +
            "<div class='wb-obj-drag wb-shape-hit'>" + inner + text + "</div><i class='wb-obj-rs'></i></div>";
    }
    WB.objHooks.push(function (s, selId) { return (s.shapes || []).map(function (o) { return shapeHtml(o, selId); }).join(""); });

    function spot(w, h) {
        var g = WB.range ? WB.range() : null, b = g && WB.boxOf(g);
        var x = b ? b.x + b.w + 20 : 60, y = b ? b.y : 60;
        if (scroll) { var z = VK.zoom / 100, vx = scroll.scrollLeft / z, vy = scroll.scrollTop / z, vw = scroll.clientWidth / z, vh = scroll.clientHeight / z; if (x + w > vx + vw - 20) x = Math.max(vx + 40, vx + vw - w - 40); if (y + h > vy + vh - 20 || y < vy) y = vy + 60; }
        return { x: Math.round(x), y: Math.round(y) };
    }
    function addShape(o) {
        if (!WB.mark()) return null; var s = sh(); s.shapes = s.shapes || [];
        o.id = uid("s"); var p = spot(o.w, o.h); if (o.x == null) { o.x = p.x; o.y = p.y; }
        s.shapes.push(o); layer.setAttribute("data-sel", o.id); WB.commit(); return o;
    }
    WB.addShape = addShape;
    var theme = function () { return (meta().theme && meta().theme.pal) || ["#127A4F", "#0B5A39"]; };
    on("shapeAdd", function (k) {
        k = SH[k] ? k : "rect"; var line = isLine(k), t = theme();
        addShape({ kind: "shape", shape: k, w: line ? 220 : 180, h: line ? (k === "elbow" || k === "curve" ? 90 : 24) : (k === "arrowR" || k === "arrowL" || k === "arrowLR" || k === "chevron" || k === "pentArrow" ? 90 : 130), fill: t[0], line: line ? t[0] : t[1], color: "#fff", text: "" });
        rememberShape(k);
    });
    on("textBox", function () { addShape({ kind: "shape", shape: "textbox", w: 240, h: 70, fill: "none", line: "none", size: 15, align: "left", text: "Type your text" }); startEdit(); });
    on("wordArt", function (i) { i = Math.max(0, Math.min(WA.length - 1, +i || 0)); addShape({ kind: "shape", shape: "textbox", w: 420, h: 96, fill: "none", line: "none", size: 48, align: "center", wa: i, text: "Your words here" }); startEdit(); });

    // recently used shapes in the menu
    var RECENT = "vk-wb-recent-shapes";
    function rememberShape(k) { try { var l = JSON.parse(localStorage.getItem(RECENT) || "[]").filter(function (x) { return x !== k; }); l.unshift(k); localStorage.setItem(RECENT, JSON.stringify(l.slice(0, 8))); } catch (x) { } fillShapeMenus(); }
    function shapeIcon(k) { var b = isLine(k); return "<svg viewBox='-2 -2 36 " + (b ? 28 : 28) + "' width='30' height='24'><path d='" + SH[k][2](32, 24) + "' fill='" + (b ? "none" : "currentColor") + "' fill-opacity='.18' fill-rule='evenodd' stroke='currentColor' stroke-width='1.6' stroke-linejoin='round'/></svg>"; }
    function shapeGallery(cmd) {
        var rec = []; try { rec = JSON.parse(localStorage.getItem(RECENT) || "[]").filter(function (k) { return SH[k]; }); } catch (x) { }
        var html = rec.length ? "<div class='vk-rmenu-head'>Recently used</div><div class='wb-shgal'>" + rec.map(function (k) { return "<button type='button' data-cmd='" + cmd + "' data-arg='" + k + "' title='" + SH[k][0] + "'>" + shapeIcon(k) + "</button>"; }).join("") + "</div>" : "";
        GROUPS.forEach(function (g) {
            html += "<div class='vk-rmenu-head'>" + g[1] + "</div><div class='wb-shgal'>" + Object.keys(SH).filter(function (k) { return SH[k][1] === g[0]; }).map(function (k) { return "<button type='button' data-cmd='" + cmd + "' data-arg='" + k + "' title='" + SH[k][0] + "'>" + shapeIcon(k) + "</button>"; }).join("") + "</div>";
        });
        return html;
    }
    function fillShapeMenus() {
        [].forEach.call(document.querySelectorAll("[data-wb-shapes]"), function (el) { el.innerHTML = shapeGallery(el.getAttribute("data-wb-shapes")); });
        [].forEach.call(document.querySelectorAll("[data-wb-wordart]"), function (el) { el.innerHTML = WA.map(function (w, i) { return "<button type='button' data-cmd='" + el.getAttribute("data-wb-wordart") + "' data-arg='" + i + "' title='" + esc(w.n) + "'><span style='" + w.css + "'>A</span></button>"; }).join(""); });
        [].forEach.call(document.querySelectorAll("[data-wb-shstyles]"), function (el) { el.innerHTML = STYLES.map(function (st, i) { var f = /^grad:/.test(st.fill) ? "linear-gradient(135deg," + st.fill.slice(5).replace(":", ",") + ")" : (st.fill === "none" ? "transparent" : st.fill); return "<button type='button' data-cmd='shStyle' data-arg='" + i + "' title='" + esc(st.n) + "' style='background:" + f + ";border-color:" + (st.line === "none" ? "transparent" : st.line) + ";color:" + st.color + "'>Abc</button>"; }).join(""); });
        [].forEach.call(document.querySelectorAll("[data-wb-frames]"), function (el) { el.innerHTML = FRAMES.map(function (f, i) { return "<button type='button' data-cmd='picStyle' data-arg='" + i + "' title='" + esc(f.n) + "'><span style='" + f.css + "'></span></button>"; }).join(""); });
        [].forEach.call(document.querySelectorAll("[data-wb-filters]"), function (el) { el.innerHTML = Object.keys(FILTERS).map(function (k) { return "<button type='button' data-cmd='picFilter' data-arg='" + k + "' title='" + FILTERS[k][0] + "'><span style='filter:" + (FILTERS[k][1] || "none") + "'></span><small>" + FILTERS[k][0] + "</small></button>"; }).join(""); });
    }

    // ------------------------------------------------------------ editing text inside a shape
    var editing = null;
    function selShape() { var o = WB.selObj && WB.selObj(); return o && o.kind === "shape" && o.o.shape ? o.o : null; }
    WB.selShape = selShape;
    function startEdit() {
        var o = selShape(); if (!o || o.shape === "icon" || o.shape === "sig" || isLine(o.shape)) return;
        var el = layer.querySelector('[data-obj="' + o.id + '"] .wb-shape-text span'); if (!el) return;
        editing = { o: o, el: el, start: o.text || "" }; el.setAttribute("contenteditable", "true"); el.focus();
        var r = document.createRange(); r.selectNodeContents(el); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
        el.addEventListener("blur", endEdit); el.addEventListener("keydown", function (e) { e.stopPropagation(); if (e.key === "Escape") { el.blur(); } });
    }
    function endEdit() {
        if (!editing) return; var ed = editing; editing = null;
        if (!document.body.contains(ed.el) || (ed.o.text || "") !== ed.start) return;
        var t = ed.el.innerText.replace(/\n$/, "");
        if (t !== (ed.o.text || "")) { if (WB.mark()) { ed.o.text = t; WB.commit(); } } else if (WB.drawObjects) WB.drawObjects();
    }
    layer.addEventListener("mousedown", function (e) { if (e.target.closest("[contenteditable=true]")) e.stopPropagation(); }, true);
    document.addEventListener("mousedown", function (e) { if (editing && !editing.el.contains(e.target)) endEdit(); }, true);
    layer.addEventListener("dblclick", function (e) { var b = e.target.closest(".wb-shape"); if (!b) return; layer.setAttribute("data-sel", b.getAttribute("data-obj")); var o = selShape(); if (o && o.shape === "sig") VK.handlers.sigLine(o.id); else if (o && o.eq) VK.handlers.wbEqEdit(); else startEdit(); });
    var key0 = WB.objKeyHook; WB.objKeyHook = function (e, id) { if (editing) return true; return key0 ? key0(e, id) : false; };
    document.addEventListener("keydown", function (e) {
        var o = selShape(); if (!o || editing || e.ctrlKey || e.metaKey || e.altKey) return;
        if (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
        if (e.key === "F2" || e.key === "Enter") { e.preventDefault(); startEdit(); return; }
        var step = e.shiftKey ? 10 : 1, d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        if (d) { e.preventDefault(); e.stopPropagation(); if (!WB.mark()) return; o.x = Math.max(0, o.x + d[0]); o.y = Math.max(0, o.y + d[1]); WB.commit(); }
    }, true);

    // ------------------------------------------------------------ Shape Format commands
    function withShape(fn) { var o = selShape(); if (!o) { VK.toast("Select a shape first.", "info"); return; } if (!WB.mark()) return; fn(o); WB.commit(); }
    on("shStyle", function (i) { var st = STYLES[+i]; if (!st) return; withShape(function (o) { o.fill = st.fill; o.line = st.line; o.color = st.color; o.shadow = !!st.shadow; }); });
    on("shFill", function (c) { withShape(function (o) { o.fill = c || "none"; }); });
    on("shLine", function (c) { withShape(function (o) { o.line = c || "none"; }); });
    on("shLineW", function (w) { withShape(function (o) { o.lineW = +w; }); });
    on("shDash", function (d) { withShape(function (o) { o.dash = d || null; }); });
    on("shTextColor", function (c) { withShape(function (o) { o.color = c; }); });
    on("shFontSize", function (d) { withShape(function (o) { o.size = Math.max(6, Math.min(160, (o.size || 16) + (+d))); }); });
    on("shBold", function () { withShape(function (o) { o.bold = !o.bold; }); });
    on("shItalic", function () { withShape(function (o) { o.italic = !o.italic; }); });
    on("shAlign", function (a) { withShape(function (o) { if (/top|middle|bottom/.test(a)) o.valign = a; else o.align = a; }); });
    on("shShadow", function () { withShape(function (o) { o.shadow = !o.shadow; }); });
    on("shAlpha", function (v) { withShape(function (o) { o.alpha = +v; }); });
    on("shRotate", function (d) { withShape(function (o) { if (d === "h") o.flipH = !o.flipH; else if (d === "v") o.flipV = !o.flipV; else o.rot = ((o.rot || 0) + (+d) + 360) % 360; }); });
    on("shChange", function (k) { if (!SH[k]) return; withShape(function (o) { o.shape = k; }); });
    on("shWordArt", function (i) { withShape(function (o) { o.wa = +i; if ((o.size || 16) < 28) o.size = 40; }); });
    on("shDup", function () { var o = selShape(); if (!o) return; var c = JSON.parse(JSON.stringify(o)); c.x += 24; c.y += 24; c.id = null; delete c.id; if (!WB.mark()) return; c.id = uid("s"); sh().shapes.push(c); layer.setAttribute("data-sel", c.id); WB.commit(); });
    on("shSize", function () {
        var o = selShape(); if (!o) return;
        WB.panel("Size and position", "arrows-alt", "<div class='wb-grid2'><label class='vk-field'>Width (px)<input id='shW' type='number' value='" + o.w + "'/></label><label class='vk-field'>Height (px)<input id='shH' type='number' value='" + o.h + "'/></label><label class='vk-field'>Left (px)<input id='shX' type='number' value='" + o.x + "'/></label><label class='vk-field'>Top (px)<input id='shY' type='number' value='" + o.y + "'/></label><label class='vk-field'>Turn (degrees)<input id='shR' type='number' value='" + (o.rot || 0) + "'/></label><label class='vk-field'>Alt text<input id='shAlt' value='" + esc(o.alt || "") + "'/></label></div>", "Apply", function () {
            if (!WB.mark()) return; o.w = Math.max(8, +WB.fval("shW") || o.w); o.h = Math.max(4, +WB.fval("shH") || o.h); o.x = Math.max(0, +WB.fval("shX") || 0); o.y = Math.max(0, +WB.fval("shY") || 0); o.rot = (+WB.fval("shR") || 0) % 360; o.alt = WB.fval("shAlt"); WB.commit();
        }, "440px");
    });

    // ------------------------------------------------------------ icons (Font Awesome 4, SIL OFL / MIT) in our own groups

    on("iconPick", function () {
        var body = WB.panel("Insert an icon", "star-o", "<input class='vk-input wb-icsearch' id='icQ' placeholder='Search icons' autocomplete='off'/><div class='wb-icons' id='icList'>" + Object.keys(ICONS).map(function (g) { return "<h5>" + g + "</h5><div class='wb-icgrid'>" + ICONS[g].split(" ").map(function (n) { return "<button type='button' data-ic='" + n + "' title='" + n.replace(/-o$/, "").replace(/-/g, " ") + "'><i class='fa fa-" + n + "'></i></button>"; }).join("") + "</div>"; }).join("") + "</div>", "Insert", function (b) {
            var picked = [].map.call(b.querySelectorAll("[data-ic].on"), function (x) { return x.getAttribute("data-ic"); }); if (!picked.length) { VK.toast("Pick one or more icons.", "info"); return false; }
            if (!WB.mark()) return; var s = sh(); s.shapes = s.shapes || []; var p = spot(80, 80), t = theme();
            picked.forEach(function (n, i) { var o = { id: uid("s"), kind: "shape", shape: "icon", icon: n, w: 80, h: 80, x: p.x + i * 92, y: p.y, fill: t[0] }; s.shapes.push(o); layer.setAttribute("data-sel", o.id); });
            WB.commit();
        }, "620px");
        body.addEventListener("click", function (e) { var b = e.target.closest("[data-ic]"); if (b) b.classList.toggle("on"); });
        var q = document.getElementById("icQ"); q.addEventListener("input", function () { var v = q.value.trim().toLowerCase(); [].forEach.call(body.querySelectorAll("[data-ic]"), function (b) { b.hidden = v && b.getAttribute("data-ic").indexOf(v) < 0; }); });
    });
    on("iconColor", function (c) { withShape(function (o) { o.fill = c; }); });

    // ------------------------------------------------------------ illustrations: our own VKArt scenes as pictures
    function addPicture(src, w, h, extra) {
        if (!WB.mark()) return; var p = spot(w, h), im = { id: uid("i"), src: src, x: p.x, y: p.y, w: w, h: h };
        if (extra) Object.keys(extra).forEach(function (k) { im[k] = extra[k]; });
        sh().images.push(im); layer.setAttribute("data-sel", im.id); WB.commit();
    }
    WB.addPicture = addPicture;
    function artPicker(title, okText, done) {
        if (!window.VKArt) { VK.toast("The picture library didn't load.", "error"); return; }
        var A = window.VKArt, pal = 0;
        function tiles() { return A.scenes.map(function (s) { return "<button type='button' class='wb-art' data-art='" + s.id + "' title='" + esc(s.name) + "'><img alt='' src='" + A.url(A.svg(s.id, A.palettes[pal][1], { mode: "full", w: 320, h: 180 })) + "'/><small>" + esc(s.name) + "</small></button>"; }).join(""); }
        var body = WB.panel(title, "picture-o", "<div class='wb-artpals'>" + A.palettes.map(function (p, i) { return "<button type='button' data-pal='" + i + "' class='" + (i ? "" : "on") + "' title='" + p[0] + "' style='background:linear-gradient(135deg," + p[1][0] + "," + p[1][1] + ")'></button>"; }).join("") + "</div><div class='wb-arts' id='artList'>" + tiles() + "</div>", okText, function (b) {
            var sel = b.querySelector(".wb-art.on"); if (!sel) { VK.toast("Pick a picture.", "info"); return false; }
            done(sel.getAttribute("data-art"), pal);
        }, "760px");
        body.addEventListener("click", function (e) {
            var p = e.target.closest("[data-pal]"); if (p) { pal = +p.getAttribute("data-pal"); [].forEach.call(body.querySelectorAll("[data-pal]"), function (x) { x.classList.toggle("on", x === p); }); document.getElementById("artList").innerHTML = tiles(); return; }
            var t = e.target.closest(".wb-art"); if (t) [].forEach.call(body.querySelectorAll(".wb-art"), function (x) { x.classList.toggle("on", x === t); });
        });
        body.addEventListener("dblclick", function (e) { if (e.target.closest(".wb-art")) VK.handlers.wbxOk(); });
    }
    on("artPick", function () {
        artPicker("Illustrations", "Insert", function (id, pal) {
            var A = window.VKArt; A.raster(A.svg(id, A.palettes[pal][1], { mode: "full", w: 1280, h: 720 }), 1280, 720, "image/jpeg").then(function (src) { addPicture(src, 480, 270, { art: id + "|" + pal }); });
        });
    });

    // ------------------------------------------------------------ equations (written from scratch; formulas themselves are common knowledge)
    var EQ = [["Area of a circle", "A = πr²"], ["Pythagoras", "a² + b² = c²"], ["Quadratic roots", "x = (−b ± √(b² − 4ac)) / 2a"], ["Simple interest", "SI = (P × R × T) / 100"],
        ["Compound amount", "A = P(1 + r/n)ⁿᵗ"], ["Loan instalment (EMI)", "EMI = P·r·(1 + r)ⁿ / ((1 + r)ⁿ − 1)"], ["Percentage change", "Δ% = (New − Old) / Old × 100"], ["Mean", "x̄ = (Σ xᵢ) / n"],
        ["Standard deviation", "σ = √( Σ (xᵢ − x̄)² / n )"], ["Straight line", "y = mx + c"], ["Speed", "v = d / t"], ["Profit margin", "Margin = (Revenue − Cost) / Revenue"], ["Growth rate (CAGR)", "CAGR = (End / Start)^(1/years) − 1"], ["Break-even units", "Units = Fixed cost / (Price − Variable cost)"]];
    // drawn equations (vk-eq.js): o.eq is the formula, o.text a plain copy for the file and exports
    function eqSize(src) { var t = window.VKEq ? VKEq.text(src) : src, tall = /frac|sum|int|prod|binom|lim/.test(src); return { w: Math.min(900, Math.max(160, t.length * 15 + 40)), h: tall ? 84 : 54 }; }
    function addDrawnEq(src) { var z = eqSize(src); addShape({ kind: "shape", shape: "textbox", w: z.w, h: z.h, fill: "none", line: "none", size: 22, align: "center", eq: src, text: window.VKEq ? VKEq.text(src) : src }); }
    on("equation", function (i) {
        if (!window.VKEq) return;
        if (i === "new" || i == null) { VKEq.open("", addDrawnEq); return; }
        var q = VKEq.list[+i]; if (q) addDrawnEq(q[1]);
    });
    function pickedEq() { var o = selShape(); return o && o.eq ? o : null; }
    on("wbEqEdit", function () {
        var o = pickedEq(); if (!o) { VK.toast("Click an equation on the sheet first.", "info"); return; }
        VKEq.open(o.eq, function (src) { if (!WB.mark()) return; var z = eqSize(src); o.eq = src; o.text = VKEq.text(src); if (o.w < z.w) o.w = z.w; WB.commit(); }, true);
    });
    on("wbEqDelete", function () {
        var o = pickedEq(); if (!o) { VK.toast("Click an equation on the sheet first.", "info"); return; }
        if (!WB.mark()) return; var s = sh(); s.shapes = (s.shapes || []).filter(function (x) { return x !== o; }); layer.removeAttribute("data-sel"); WB.commit();
        VK.toast("Equation removed. Ctrl+Z brings it back.", "info");
    });
    (function () { var prev = VK.onMenuOpen; VK.onMenuOpen = function (w, p) { var g = p && p.querySelector("[data-vk-eqgal]"); if (g && window.VKEq && !g.firstChild) g.innerHTML = VKEq.gallery("equation", true); if (prev) return prev.apply(this, arguments); }; })();
    WB.EQUATIONS = EQ;

    // ------------------------------------------------------------ signature line
    on("sigLine", function (id) {
        var o = typeof id === "string" && id.charAt(0) === "s" ? (sh().shapes || []).filter(function (x) { return x.id === id; })[0] : null;
        WB.panel("Signature line", "pencil-square-o", "<label class='vk-field'>Name of the person signing<input id='sgN' value='" + esc(o ? o.signer : (VK.me || "")) + "'/></label><label class='vk-field'>Their title<input id='sgT' value='" + esc(o ? o.signerTitle : "") + "'/></label>", o ? "Save" : "Insert", function () {
            if (o) { if (!WB.mark()) return; o.signer = WB.fval("sgN"); o.signerTitle = WB.fval("sgT"); WB.commit(); return; }
            addShape({ kind: "shape", shape: "sig", w: 300, h: 110, signer: WB.fval("sgN"), signerTitle: WB.fval("sgT") });
        }, "420px");
    });

    // ------------------------------------------------------------ header and footer (printed through CSS page margin boxes)
    on("headerFooter", function () {
        var p = sh().page, h = p.header || {}, f = p.footer || {};
        function row(id, o) { return "<div class='wb-hf'>" + ["l", "c", "r"].map(function (k) { return "<input class='vk-input' id='" + id + k + "' placeholder='" + { l: "Left", c: "Centre", r: "Right" }[k] + "' value='" + esc(o[k] || "") + "'/>"; }).join("") + "</div>"; }
        WB.panel("Header and footer", "header", "<p class='vk-muted'>Printed at the top and bottom of every page. Codes: <code>&amp;[Page]</code>, <code>&amp;[Pages]</code>, <code>&amp;[Date]</code>, <code>&amp;[File]</code>, <code>&amp;[Sheet]</code>.</p><b>Header</b>" + row("hh", h) + "<b>Footer</b>" + row("ff", f) +
            "<div class='wb-hfquick'><button type='button' class='vk-btn vk-btn-light' data-hf='page'>Page 1 of ?</button><button type='button' class='vk-btn vk-btn-light' data-hf='file'>File and sheet</button><button type='button' class='vk-btn vk-btn-light' data-hf='date'>Date</button></div>", "Save", function () {
            if (!WB.mark()) return; var s = sh();
            s.page.header = { l: WB.fval("hhl"), c: WB.fval("hhc"), r: WB.fval("hhr") }; s.page.footer = { l: WB.fval("ffl"), c: WB.fval("ffc"), r: WB.fval("ffr") }; WB.commit(); VK.toast("Header and footer saved. You'll see them in Print preview.", "success");
        }, "560px");
        document.getElementById("wbxBody").addEventListener("click", function (e) { var b = e.target.closest("[data-hf]"); if (!b) return; var k = b.getAttribute("data-hf"); if (k === "page") document.getElementById("ffc").value = "Page &[Page] of &[Pages]"; if (k === "file") { document.getElementById("hhl").value = "&[File]"; document.getElementById("hhr").value = "&[Sheet]"; } if (k === "date") document.getElementById("ffr").value = "&[Date]"; });
    });
    function hfCss(t) {
        if (!t) return null; var parts = String(t).split(/(&\[Page\]|&\[Pages\])/), out = [];
        parts.forEach(function (p) {
            if (p === "&[Page]") out.push("counter(page)"); else if (p === "&[Pages]") out.push("counter(pages)");
            else if (p) out.push('"' + p.replace(/&\[Date\]/g, new Date().toLocaleDateString()).replace(/&\[File\]/g, (document.getElementById("docTitle") || {}).value || "").replace(/&\[Sheet\]/g, sh().name).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"');
        });
        return out.join(" ");
    }
    var print0 = VK.handlers.print;
    if (print0) VK.handlers.print = function () {
        print0.apply(this, arguments);
        var p = sh().page, st = document.getElementById("wbPageStyle"); if (!st || (!p.header && !p.footer)) return;
        var box = { l: "left", c: "center", r: "right" }, css = "";
        [["top", p.header || {}], ["bottom", p.footer || {}]].forEach(function (x) { ["l", "c", "r"].forEach(function (k) { var c = hfCss(x[1][k]); if (c) css += "@" + x[0] + "-" + box[k] + "{content:" + c + ";font:11px Inter,Segoe UI,sans-serif;color:#555}"; }); });
        st.textContent = st.textContent.replace(/\}\s*$/, css + "}");
    };

    // ------------------------------------------------------------ Picture Format
    function selPic() { var o = WB.selObj && WB.selObj(); return o && o.kind === "image" ? o.o : null; }
    function withPic(fn) { var o = selPic(); if (!o) { VK.toast("Select a picture first.", "info"); return; } if (!WB.mark()) return; fn(o); WB.commit(); }
    on("picStyle", function (i) { withPic(function (o) { o.frame = +i; }); });
    on("picFilter", function (k) { withPic(function (o) { o.filter = k === "none" ? null : k; }); });
    on("picAdjust", function (k) { withPic(function (o) { var a = o.adj || { b: 100, c: 100, s: 100 }; if (k === "reset") a = { b: 100, c: 100, s: 100 }; else { var m = /^([bcs])([+-]\d+)$/.exec(k); if (m) a[m[1]] = Math.max(20, Math.min(220, a[m[1]] + (+m[2]))); } o.adj = a; }); });
    on("picAlpha", function (v) { withPic(function (o) { o.alpha = +v; }); });
    on("picRotate", function (d) { withPic(function (o) { if (d === "h") o.flipH = !o.flipH; else if (d === "v") o.flipV = !o.flipV; else o.rot = ((o.rot || 0) + (+d) + 360) % 360; }); });
    on("picCrop", function (k) { withPic(function (o) { o.crop = k === "none" ? null : k; }); });
    on("picReset", function () { withPic(function (o) { delete o.frame; delete o.filter; delete o.adj; delete o.alpha; delete o.rot; delete o.flipH; delete o.flipV; delete o.crop; }); });
    on("picAlt", function () { var o = selPic(); if (!o) return; WB.ask("Alt text", "Describe the picture for people who can't see it", o.alt || "", function (v) { if (!WB.mark()) return; o.alt = v; WB.commit(); }); });
    on("picChange", function () {
        var o = selPic(); if (!o) return;
        artPicker("Change picture", "Use this", function (id, pal) { var A = window.VKArt; A.raster(A.svg(id, A.palettes[pal][1], { mode: "full", w: 1280, h: 720 }), 1280, 720, "image/jpeg").then(function (src) { if (!WB.mark()) return; o.src = src; o.art = id + "|" + pal; WB.commit(); }); });
    });
    on("picSize", function () {
        var o = selPic(); if (!o) return;
        WB.panel("Picture size", "arrows-alt", "<div class='wb-grid2'><label class='vk-field'>Width (px)<input id='pW' type='number' value='" + o.w + "'/></label><label class='vk-field'>Height (px)<input id='pH' type='number' value='" + o.h + "'/></label></div><label class='vk-check'><input type='checkbox' id='pLock' checked/> Keep the shape</label>", "Apply", function () {
            if (!WB.mark()) return; var w = Math.max(16, +WB.fval("pW") || o.w), h = WB.fval("pLock") ? Math.round(w * o.h / o.w) : Math.max(16, +WB.fval("pH") || o.h); o.w = w; o.h = h; WB.commit();
        }, "400px");
    });

    function stylePictures() {
        var s = sh();
        (s.images || []).forEach(function (im) {
            var box = layer.querySelector('.wb-img[data-obj="' + im.id + '"]'); if (!box) return; var img = box.querySelector("img"); if (!img) return;
            var f = [], a = im.adj; if (im.filter && FILTERS[im.filter]) f.push(FILTERS[im.filter][1]); if (a) f.push("brightness(" + a.b / 100 + ") contrast(" + a.c / 100 + ") saturate(" + a.s / 100 + ")");
            img.style.cssText = (f.length ? "filter:" + f.join(" ") + ";" : "") + (im.alpha != null ? "opacity:" + im.alpha + ";" : "") + (im.crop && CROPS[im.crop] ? "clip-path:" + CROPS[im.crop] + ";object-fit:cover;" : "") + (im.frame != null && FRAMES[im.frame] ? FRAMES[im.frame].css + ";object-fit:cover;box-sizing:border-box;" : "");
            var tr = []; if (im.rot) tr.push("rotate(" + im.rot + "deg)"); if (im.flipH) tr.push("scaleX(-1)"); if (im.flipV) tr.push("scaleY(-1)"); box.style.transform = tr.join(" ");
            box.classList.toggle("framed", im.frame != null && im.frame > 0); box.classList.toggle("wb-banner", !!im.banner); if (im.banner) img.style.objectFit = "cover"; if (im.alt) img.alt = im.alt;
        });
    }
    new MutationObserver(function (m) { for (var i = 0; i < m.length; i++) if (m[i].addedNodes.length) { stylePictures(); return; } }).observe(layer, { childList: true });

    // shapes keep small sizes: the generic resize keeps charts at 160 × 120 or more, so give shapes their own handle
    layer.addEventListener("mousedown", function (e) {
        var rs = e.target.closest(".wb-shape .wb-obj-rs"); if (!rs) return;
        e.stopPropagation(); e.preventDefault();
        var box = rs.closest(".wb-shape"), id = box.getAttribute("data-obj"), o = (sh().shapes || []).filter(function (x) { return x.id === id; })[0]; if (!o) return;
        layer.setAttribute("data-sel", id);
        var sx = e.clientX, sy = e.clientY, st = { w: o.w, h: o.h }, marked = false, ratio = o.w / o.h, z = VK.zoom / 100;
        function move(ev) {
            var dx = (ev.clientX - sx) / z, dy = (ev.clientY - sy) / z;
            if (!marked && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) { if (!WB.mark()) { up(); return; } marked = true; }
            if (!marked) return;
            o.w = Math.max(12, Math.round(st.w + dx)); o.h = ev.shiftKey || o.shape === "icon" ? Math.max(8, Math.round(o.w / ratio)) : Math.max(isLine(o.shape) ? 4 : 12, Math.round(st.h + dy));
            box.style.width = o.w + "px"; box.style.height = o.h + "px";
        }
        function up() { document.removeEventListener("mousemove", move); document.removeEventListener("mouseup", up); if (marked) WB.commit(); }
        document.addEventListener("mousemove", move); document.addEventListener("mouseup", up);
    }, true);

    // ------------------------------------------------------------ contextual tabs
    WB.ctxTabs["shape-format"] = function () { return !!selShape(); };
    WB.ctxTabs["picture-format"] = function () { return !!selPic(); };

    // ------------------------------------------------------------ workbook themes: colours + fonts (our own pairings), and sheet backgrounds
    var FONTS = [
        ["Modern", "Inter, 'Segoe UI', system-ui, sans-serif", "Inter, 'Segoe UI', sans-serif"], ["Classic", "Georgia, 'Times New Roman', serif", "Georgia, serif"], ["Clean", "'Segoe UI', Tahoma, sans-serif", "'Segoe UI', sans-serif"],
        ["Friendly", "'Trebuchet MS', 'Segoe UI', sans-serif", "Verdana, sans-serif"], ["Book", "'Palatino Linotype', Palatino, 'Book Antiqua', serif", "'Palatino Linotype', serif"], ["Ledger", "Consolas, 'JetBrains Mono', monospace", "'Segoe UI', sans-serif"]
    ];
    WB.THEME_FONTS = FONTS;
    VK.themePalette = function () { var t = (WB.book.meta || {}).theme, pal = (t && t.pal) || WB.CHART_PAL || []; return ["#1F2238"].concat(pal.slice(0, 6)); };
    VK.themeFonts = function () { var t = (WB.book.meta || {}).theme, f = FONTS[(t && t.font) || 0] || FONTS[0]; return [f[2], f[1]]; };
    function themes() {
        var out = [], P = window.VKArt ? window.VKArt.palettes : [["Green", ["#127A4F", "#0B5A39", "#DDF3E6", "#0B3D27"]]], mix = window.VKArt ? window.VKArt.mix : function (a) { return a; };
        out.push({ id: "default", name: "Vaikunth", pal: ["#127A4F", "#0B5A39", "#2F7FD8", "#F08A24", "#E8517A", "#6D4AFF"], font: 0 });
        P.forEach(function (p, i) {
            FONTS.forEach(function (f, j) {
                if ((i + j) % 2) return;
                var c = p[1], nx = P[(i + 3) % P.length][1], nx2 = P[(i + 7) % P.length][1];
                out.push({ id: "t" + i + "-" + j, name: p[0] + " " + f[0].toLowerCase(), pal: [c[0], c[1], nx[0], nx2[0], c[3], mix ? mix(c[0], "#ffffff", .45) : c[2]], font: j });
            });
        });
        return out;
    }
    WB.themes = themes;
    var PAL0 = WB.CHART_PAL ? WB.CHART_PAL.slice() : null, VP = WB.CHART_PALS && WB.CHART_PALS.Vaikunth, VP0 = VP ? VP.slice() : null;
    function setArr(a, list) { if (!a) return; a.length = 0; list.forEach(function (c) { a.push(c); }); }
    function applyTheme() {
        var t = meta().theme, st = document.getElementById("wbThemeStyle") || document.head.appendChild(Object.assign(document.createElement("style"), { id: "wbThemeStyle" }));
        if (!t) { st.textContent = ""; if (PAL0) setArr(WB.CHART_PAL, PAL0); if (VP0) setArr(VP, VP0); return; }
        var f = FONTS[t.font || 0] || FONTS[0];
        st.textContent = ".vk-grid td{font-family:" + f[1] + "}.wb-shape-text{font-family:" + f[2] + "}#sheetTabs [data-sheet].on{box-shadow:inset 0 -3px 0 " + t.pal[0] + "}";
        if (WB.CHART_PAL) setArr(WB.CHART_PAL, t.pal.concat(PAL0 || []));
        if (VP) setArr(VP, t.pal.concat(VP0 || []).slice(0, Math.max(8, VP0.length)));
    }
    function themeTile(t, cur) { return "<button type='button' class='wb-theme" + (cur ? " on" : "") + "' data-cmd='bookTheme' data-arg='" + t.id + "' title='" + esc(t.name) + "'><span class='wb-theme-aa' style='font-family:" + FONTS[t.font || 0][1].replace(/'/g, "") + ";color:" + t.pal[4 % t.pal.length] + "'>Aa</span><span class='wb-theme-bars'>" + t.pal.slice(0, 6).map(function (c) { return "<i style='background:" + c + "'></i>"; }).join("") + "</span><small>" + esc(t.name) + "</small></button>"; }
    function fillThemeMenus() {
        var cur = (meta().theme || {}).id || "default", list = themes();
        [].forEach.call(document.querySelectorAll("[data-wb-themes]"), function (el) { el.innerHTML = list.map(function (t) { return themeTile(t, t.id === cur); }).join(""); });
        [].forEach.call(document.querySelectorAll("[data-wb-themecolors]"), function (el) { el.innerHTML = list.filter(function (t, i) { return i === 0 || t.font === list[i].font && /^t\d+-[0-9]$/.test(t.id); }).slice(0, 14).map(function (t) { return "<button type='button' class='vk-rmi' data-cmd='themeColors' data-arg='" + t.id + "'><span class='wb-theme-bars sm'>" + t.pal.slice(0, 6).map(function (c) { return "<i style='background:" + c + "'></i>"; }).join("") + "</span>" + esc(t.name.split(" ")[0]) + "</button>"; }).join(""); });
        [].forEach.call(document.querySelectorAll("[data-wb-themefonts]"), function (el) { el.innerHTML = FONTS.map(function (f, i) { return "<button type='button' class='vk-rmi' data-cmd='themeFonts' data-arg='" + i + "'><b style='font-family:" + f[1].replace(/'/g, "") + "'>Aa</b> " + f[0] + "</button>"; }).join(""); });
    }
    function findTheme(id) { return themes().filter(function (t) { return t.id === id; })[0]; }
    on("bookTheme", function (id) { var t = findTheme(id); if (!t) return; if (!WB.mark(true)) return; meta().theme = id === "default" ? null : { id: t.id, name: t.name, pal: t.pal, font: t.font }; applyTheme(); fillThemeMenus(); WB.commit(true); if (WB.drawObjects) WB.drawObjects(); VK.toast("Theme: " + t.name + ".", "success"); });
    on("themeColors", function (id) { var t = findTheme(id); if (!t) return; if (!WB.mark(true)) return; var m = meta(), cur = m.theme || { id: "custom", name: "Custom", font: 0 }; m.theme = { id: "custom", name: "Custom", pal: t.pal, font: cur.font || 0 }; applyTheme(); fillThemeMenus(); WB.commit(true); });
    on("themeFonts", function (i) { if (!WB.mark(true)) return; var m = meta(), cur = m.theme || { pal: themes()[0].pal }; m.theme = { id: "custom", name: "Custom", pal: cur.pal, font: +i }; applyTheme(); fillThemeMenus(); WB.commit(true); });
    on("themeGallery", function () { WB.panel("Workbook themes", "paint-brush", "<p class='vk-muted'>A theme sets the colours of new charts, shapes and icons, and the font of the sheet.</p><div class='wb-themes big' data-wb-themes></div>", "", function () { }, "980px"); fillThemeMenus(); });

    // sheet background picture
    function applyBg() {
        var s = sh(), bg = s.bgImg, wrapEl = document.getElementById("sheetWrap") || scroll;
        document.body.classList.toggle("wb-has-bg", !!bg);
        if (!scroll) return;
        if (!bg) { scroll.style.backgroundImage = ""; return; }
        var src = bg.src; if (!src && bg.art && window.VKArt) { var A = window.VKArt, p = bg.art.split("|"); src = A.url(A.svg(p[0], A.palettes[+p[1] || 0][1], { mode: "full", w: 1600, h: 900 })); }
        var veil = document.body.classList.contains("vk-dark") || document.documentElement.classList.contains("vk-dark") ? "rgba(21,22,31,.72)" : "rgba(255,255,255,.7)";
        scroll.style.backgroundImage = "linear-gradient(" + veil + "," + veil + "),url(\"" + src.replace(/"/g, "%22") + "\")";
    }
    on("sheetBg", function () {
        artPicker("Sheet background", "Use as background", function (id, pal) { if (!WB.mark(true)) return; sh().bgImg = { art: id + "|" + pal }; WB.commit(true); applyBg(); });
        var foot = document.getElementById("wbxBody"); foot.insertAdjacentHTML("afterbegin", "<div class='wb-bgfrom'><button type='button' class='vk-btn vk-btn-light' id='bgUpload'><i class='fa fa-upload'></i> Use a picture from this computer</button></div>");
        document.getElementById("bgUpload").addEventListener("click", function () {
            var inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
            inp.onchange = function () { var f = inp.files[0]; if (!f) return; var rd = new FileReader(); rd.onload = function () { var img = new Image(); img.onload = function () { var sc = Math.min(1, 1600 / img.width), c = document.createElement("canvas"); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); if (!WB.mark(true)) return; sh().bgImg = { src: c.toDataURL("image/jpeg", .8) }; WB.commit(true); applyBg(); WB.close("wbxDialog"); }; img.src = rd.result; }; rd.readAsDataURL(f); };
            inp.click();
        });
    });
    on("sheetBgClear", function () { if (!sh().bgImg) return; if (!WB.mark(true)) return; delete sh().bgImg; WB.commit(true); applyBg(); });

    // keep everything in step with the sheet and the file
    var sel0 = WB.onSelect; WB.onSelect = function (a, g) { if (sel0) sel0(a, g); };
    var paint0 = WB.onPaint; WB.onPaint = function () { if (paint0) paint0(); applyBg(); };
    var win0 = WB.onWindow; WB.onWindow = function () { if (win0) win0.apply(this, arguments); applyTheme(); applyBg(); };
    new MutationObserver(function () { applyBg(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    fillShapeMenus(); fillThemeMenus(); applyTheme(); applyBg();
    if (WB.refreshTabs) setTimeout(WB.refreshTabs, 0);
})();
