/* Akshara Pages · things that sit in the text: shapes, text boxes, WordArt, icons, illustrations, charts, diagrams,
   signature lines, drop caps and quick parts; and the Shape Format, Picture Format, Table Design and Table Layout
   tabs. Shapes are inline SVG with editable words; on export they turn into pictures. Our own designs. ES5 only. */
(function () {
    "use strict";
    var PG = window.PG, K = window.VKShapes; if (!PG || !K) return;
    var on = VK.on, page = PG.page, esc = PG.esc, doc = PG.doc;
    var SH = K.SH, STYLES = K.STYLES, WA = K.WA, FRAMES = K.FRAMES, FILTERS = K.FILTERS, CROPS = K.CROPS;
    function changed() { PG.changed(); }
    function theme() { return doc.theme ? doc.theme.pal : ["#3F45B5", "#1E2060", "#E8E9F7", "#1E2060"]; }

    // ------------------------------------------------------------ shapes: <span class="pg-shape" data-shape='{…}'> svg + editable words
    function dataOf(el) { try { return JSON.parse(el.getAttribute("data-shape") || "{}"); } catch (e) { return {}; } }
    function render(el, o) {
        el.setAttribute("data-shape", JSON.stringify(o));
        el.contentEditable = "false";
        var tr = []; if (o.rot) tr.push("rotate(" + o.rot + "deg)"); if (o.flipH) tr.push("scaleX(-1)"); if (o.flipV) tr.push("scaleY(-1)");
        el.style.width = o.w + "px"; el.style.height = o.h + "px"; el.style.transform = tr.join(" ");
        var wrap = o.wrap || "inline";
        el.style.float = wrap === "left" || wrap === "right" ? wrap : ""; el.style.display = wrap === "center" ? "block" : "inline-block";
        el.style.margin = wrap === "center" ? "8px auto" : wrap === "left" ? "4px 14px 8px 0" : wrap === "right" ? "4px 0 8px 14px" : "0 4px";
        var free = wrap === "front" || wrap === "behind";
        el.style.position = free ? "absolute" : ""; el.style.left = free ? (o.x || 0) + "px" : ""; el.style.top = free ? (o.y || 0) + "px" : "";
        el.style.zIndex = wrap === "front" ? "6" : wrap === "behind" ? "-1" : ""; if (free) el.style.margin = "0";
        el.classList.toggle("pg-behind", wrap === "behind");
        el.classList.toggle("shadow", !!o.shadow);
        var inner = "";
        if (o.shape === "textbox") {
            el.style.background = o.fill && o.fill !== "none" ? (/^grad:/.test(o.fill) ? "linear-gradient(135deg," + o.fill.slice(5).replace(":", ",") + ")" : o.fill) : "";
            el.style.border = o.line && o.line !== "none" ? (o.lineW || 1) + "px solid " + o.line : "";
            el.style.borderRadius = o.radius ? o.radius + "px" : "";
            if (o.dash && o.line && o.line !== "none") el.style.borderStyle = "dashed";
            if (o.edges && o.line && o.line !== "none") { el.style.border = ""; ["Top", "Right", "Bottom", "Left"].forEach(function (k, i) { var w = o.edges[i]; el.style["border" + k] = w ? w + "px solid " + o.line : ""; }); }
        } else { el.style.background = ""; el.style.border = ""; var svg = K.shapeSvg(o, false); inner = svg.replace("<svg ", "<svg class='pg-shape-svg' style='left:" + (-(o.lineW == null ? 1.5 : o.lineW)) + "px;top:" + (-(o.lineW == null ? 1.5 : o.lineW)) + "px' "); }
        var old = el.querySelector(".pg-shape-text"), txt = old ? old.innerHTML : esc(o.text || "");
        var tcss = "color:" + (o.color || "#1F2238") + ";font-size:" + (o.size || 14) + "pt;text-align:" + (o.align || "center") + ";justify-content:" + ({ top: "flex-start", bottom: "flex-end" }[o.valign] || "center") + ";" + (o.bold ? "font-weight:700;" : "") + (o.italic ? "font-style:italic;" : "") + (o.font ? "font-family:" + o.font + ";" : "");
        var waCss = o.wa != null && WA[o.wa] ? WA[o.wa].css : "";
        el.innerHTML = inner + (K.isLine(o.shape) ? "" : "<span class='pg-shape-text' contenteditable='true' style='" + tcss + "'><span style='" + waCss + "'>" + txt.replace(/^<span[^>]*>|<\/span>$/g, "") + "</span></span>") + "<i class='pg-shape-rs pg-shape-h' data-h='se' title='Drag to resize'></i>" + ["nw", "n", "ne", "e", "s", "sw", "w"].map(function (h) { return "<i class='pg-shape-h' data-h='" + h + "'></i>"; }).join("") +
            "<i class='pg-shape-rot' title='Drag to turn (hold Shift for steps of 15°)'></i>" + ["t", "r", "b", "l"].map(function (k) { return "<b class='pg-shape-mv " + k + "' title='Drag to move'></b>"; }).join("");
        if (o.pre || o.italic) { var tt = el.querySelector(".pg-shape-text"); if (tt) { if (o.pre) tt.style.whiteSpace = "pre-wrap"; if (o.italic) tt.style.fontStyle = "italic"; } }
    }
    function newShape(o) {
        o.id = PG.uid("s"); var el = document.createElement("span"); el.className = "pg-shape"; render(el, o);
        PG.restore();
        var r = PG.range(), host = r && r.startContainer && (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode).closest(".pg-shape");
        if (host) { while (host.parentNode && host.parentNode.closest && host.parentNode.closest(".pg-shape")) host = host.parentNode.closest(".pg-shape"); host.parentNode.insertBefore(el, host.nextSibling); }
        else if (r && PG.inDoc(r.startContainer)) { r.collapse(false); r.insertNode(el); } else page.appendChild(el);
        select(el); changed(); return el;
    }
    PG.newShape = newShape;
    var cur = null;
    function select(el) {
        page.querySelectorAll(".pg-shape.on").forEach(function (x) { if (x !== el) x.classList.remove("on"); });
        cur = el; if (el) el.classList.add("on"); PG.refreshTabs();
    }
    PG.selShape = function () { return cur && page.contains(cur) ? cur : null; };
    page.addEventListener("mousedown", function (e) {
        var s = e.target.closest(".pg-shape");
        if (!s) { if (cur) { cur.classList.remove("on"); cur = null; PG.refreshTabs(); } return; }
        select(s);
        if (e.target.closest(".pg-shape-rot")) { e.preventDefault(); turnDrag(s, e); return; }
        if (e.target.closest(".pg-shape-mv")) { e.preventDefault(); moveDrag(s, e); return; }
        var rs = e.target.closest(".pg-shape-h"); if (!rs) return;
        e.preventDefault(); var hd = rs.getAttribute("data-h"), o = dataOf(s), sx = e.clientX, sy = e.clientY, w0 = o.w, h0 = o.h, x0 = o.x || 0, y0 = o.y || 0, z = (VK.zoom || 100) / 100, ratio = o.w / o.h;
        function mv(ev) {
            var dx = (ev.clientX - sx) / z, dy = (ev.clientY - sy) / z, minH = K.isLine(o.shape) ? 6 : 16;
            if (/e/.test(hd)) o.w = Math.max(16, Math.round(w0 + dx)); if (/w/.test(hd)) { o.w = Math.max(16, Math.round(w0 - dx)); o.x = Math.round(x0 + w0 - o.w); }
            if (/s/.test(hd)) o.h = Math.max(minH, Math.round(h0 + dy)); if (/^n/.test(hd)) { o.h = Math.max(minH, Math.round(h0 - dy)); o.y = Math.round(y0 + h0 - o.h); }
            if ((ev.shiftKey || o.shape === "icon") && hd.length === 2) o.h = Math.round(o.w / ratio);
            s.style.width = o.w + "px"; s.style.height = o.h + "px"; if (s.style.position === "absolute") { s.style.left = (o.x || 0) + "px"; s.style.top = (o.y || 0) + "px"; }
            placeBar();
        }
        function up() { document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up); render(s, o); changed(); placeBar(); }
        document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up);
    });
    page.addEventListener("input", function (e) { var s = e.target.closest && e.target.closest(".pg-shape"); if (!s) return; var o = dataOf(s), t = s.querySelector(".pg-shape-text"); if (t) { o.text = t.innerText; s.setAttribute("data-shape", JSON.stringify(o)); } });
    document.addEventListener("keydown", function (e) {
        var s = PG.selShape(); if (!s || (!s.classList.contains("picked") && e.target.closest && e.target.closest(".pg-shape-text"))) return;
        if (e.key === "Delete" || e.key === "Backspace") { if ((document.activeElement === page || s.classList.contains("picked")) && window.getSelection().isCollapsed) { e.preventDefault(); removeShape(s); } }
    });
    // Esc inside the words picks the whole box, so Delete removes it (like Word)
    page.addEventListener("keydown", function (e) {
        var t = e.target.closest && e.target.closest(".pg-shape-text"); if (!t || e.key !== "Escape") return;
        var s = t.closest(".pg-shape"); e.preventDefault(); e.stopPropagation(); t.blur(); page.focus(); window.getSelection().removeAllRanges(); select(s); s.classList.add("picked"); placeBar();
    }, true);
    var gone = [];   // things removed by Delete / menus, newest last: Ctrl+Z puts them back
    PG.rememberRemoved = function (el) { gone.push({ el: el, parent: el.parentNode, next: el.nextSibling }); if (gone.length > 20) gone.shift(); };
    function removeShape(s) {
        if (!s) return; var tb = dataOf(s).shape === "textbox";
        PG.rememberRemoved(s); s.classList.remove("on", "picked"); s.remove();
        cur = null; hideMenu(); PG.refreshTabs(); placeBar(); changed(); VK.toast((tb ? "Text box" : "Shape") + " removed. Ctrl+Z brings it back.", "info");
    }
    document.addEventListener("keydown", function (e) {
        if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== "z" || !gone.length) return;
        var g = gone[gone.length - 1]; if (page.contains(g.el)) { gone.pop(); return; }
        e.preventDefault(); e.stopPropagation(); gone.pop();
        var par = g.parent && page.contains(g.parent) ? g.parent : page;
        if (g.next && g.next.parentNode === par) par.insertBefore(g.el, g.next); else par.appendChild(g.el);
        changed(); VK.toast("Brought back.", "success");
    }, true);
    page.addEventListener("input", function (e) { if (e.inputType && e.inputType.indexOf("insert") === 0) gone.length = 0; });
    PG.removeShape = removeShape;

    // a small bar on the picked box: pick the whole box, delete it; and a right-click menu
    var bar = document.createElement("div"); bar.className = "pg-shbar vk-no-pdf"; bar.hidden = true;
    bar.innerHTML = "<button type='button' data-a='pick' title='Pick the whole box (or press Esc in its text), then press Delete'><i class='fa fa-arrows'></i></button>" +
        "<button type='button' data-a='lay' title='Layout options | How the box sits with the words'><svg viewBox='0 0 36 32' width='18' height='16'><rect x='21' y='6' width='13' height='16' rx='2.5' fill='currentColor'/><rect x='2' y='4' width='16' height='2.4' rx='1.2' fill='currentColor' opacity='.55'/><rect x='2' y='11' width='16' height='2.4' rx='1.2' fill='currentColor' opacity='.55'/><rect x='2' y='18' width='16' height='2.4' rx='1.2' fill='currentColor' opacity='.55'/><rect x='2' y='25' width='32' height='2.4' rx='1.2' fill='currentColor' opacity='.55'/></svg></button>" +
        "<button type='button' data-a='del' class='danger' title='Delete this box'><i class='fa fa-trash-o'></i></button>";
    document.body.appendChild(bar);
    var menu = document.createElement("div"); menu.className = "pg-shctx vk-no-pdf"; menu.hidden = true;
    menu.innerHTML = "<button type='button' data-a='pick'><i class='fa fa-arrows'></i> Pick the whole box</button>" +
        "<button type='button' data-a='lay'><i class='fa fa-align-right'></i> Layout options…</button>" +
        "<button type='button' data-a='size'><i class='fa fa-expand'></i> Size and position…</button>" +
        "<hr/><button type='button' data-a='del' class='danger'><i class='fa fa-trash-o'></i> <span>Delete</span></button>";
    document.body.appendChild(menu);
    function hideMenu() { menu.hidden = true; }
    function placeBar() {
        var s = PG.selShape(); if (!s) { bar.hidden = true; if (typeof lay !== "undefined") lay.hidden = true; return; }
        var b = s.getBoundingClientRect(); if (!b.width) { bar.hidden = true; return; }
        bar.hidden = false; var bl = b.right + 12; if (bl + bar.offsetWidth > innerWidth - 8) bl = b.left - bar.offsetWidth - 12; bar.style.left = Math.round(bl) + "px"; bar.style.top = Math.round(Math.max(56, b.top)) + "px";
    }
    function act(a) {
        var s = PG.selShape(); hideMenu(); if (!s) return;
        if (a === "lay") { if (lay.hidden) showLay(); else lay.hidden = true; return; }
        if (a === "del") { lay.hidden = true; removeShape(s); }
        else if (a === "pick") { var t = s.querySelector(".pg-shape-text"); if (t) t.blur(); page.focus(); window.getSelection().removeAllRanges(); s.classList.add("picked"); placeBar(); }
        else if (a === "front") { var o = dataOf(s); o.wrap = "inline"; render(s, o); changed(); placeBar(); }
        else if (a === "size" && VK.handlers.pgShSize) VK.handlers.pgShSize();
    }
    [bar, menu].forEach(function (m) {
        m.addEventListener("mousedown", function (e) { e.preventDefault(); });
        m.addEventListener("click", function (e) { var b = e.target.closest("[data-a]"); if (b) act(b.getAttribute("data-a")); });
    });
    page.addEventListener("contextmenu", function (e) {
        var s = e.target.closest(".pg-shape"); if (!s) return; e.preventDefault(); select(s);
        menu.querySelector(".danger span").textContent = dataOf(s).shape === "textbox" ? "Delete text box" : "Delete shape";
        menu.hidden = false; var w = menu.offsetWidth, h = menu.offsetHeight;
        menu.style.left = Math.min(e.clientX, innerWidth - w - 8) + "px"; menu.style.top = Math.min(e.clientY, innerHeight - h - 8) + "px";
    });
    document.addEventListener("mousedown", function (e) {
        if (!menu.hidden && !menu.contains(e.target)) hideMenu();
        var s = PG.selShape(); if (s && !s.contains(e.target)) s.classList.remove("picked");
        if (e.target.closest && e.target.closest(".pg-shape-text")) { var p = e.target.closest(".pg-shape"); if (p) p.classList.remove("picked"); }
        setTimeout(placeBar, 0);
    }, true);
    document.addEventListener("scroll", placeBar, true); window.addEventListener("resize", placeBar);
    page.addEventListener("input", function () { setTimeout(placeBar, 0); }); document.addEventListener("mouseup", function () { setTimeout(placeBar, 0); });

    function turnDrag(s, e) {
        var o = dataOf(s), b = s.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
        function mv(ev) { var a = Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180 / Math.PI + 90; if (ev.shiftKey) a = Math.round(a / 15) * 15; o.rot = Math.round((a + 360) % 360); var tr = ["rotate(" + o.rot + "deg)"]; if (o.flipH) tr.push("scaleX(-1)"); if (o.flipV) tr.push("scaleY(-1)"); s.style.transform = tr.join(" "); }
        function up() { document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up); render(s, o); changed(); placeBar(); }
        document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up);
    }
    function pagePos(s) { var z = (VK.zoom || 100) / 100, pb = page.getBoundingClientRect(), b = s.getBoundingClientRect(); return { x: Math.round((b.left - pb.left) / z), y: Math.round((b.top - pb.top) / z) }; }
    function moveDrag(s, e) {
        var o = dataOf(s), z = (VK.zoom || 100) / 100, sx = e.clientX, sy = e.clientY, free = o.wrap === "front" || o.wrap === "behind", x0 = o.x || 0, y0 = o.y || 0, moved = false;
        var ghost = null;
        function mv(ev) {
            var dx = (ev.clientX - sx) / z, dy = (ev.clientY - sy) / z; if (Math.abs(dx) + Math.abs(dy) > 3) moved = true; if (!moved) return;
            if (free) { o.x = Math.round(x0 + dx); o.y = Math.round(y0 + dy); s.style.left = o.x + "px"; s.style.top = o.y + "px"; placeBar(); }
            else { s.style.opacity = ".55"; if (!ghost) { ghost = document.createElement("i"); ghost.className = "pg-shape-caret vk-no-pdf"; document.body.appendChild(ghost); } var r = document.caretRangeFromPoint ? document.caretRangeFromPoint(ev.clientX, ev.clientY) : null; if (r && page.contains(r.startContainer) && !s.contains(r.startContainer)) { var rb = r.getBoundingClientRect(); ghost.style.left = rb.left + "px"; ghost.style.top = rb.top + "px"; ghost.style.height = Math.max(16, rb.height) + "px"; ghost.hidden = false; } else ghost.hidden = true; }
        }
        function up(ev) {
            document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up); if (ghost) ghost.remove(); s.style.opacity = "";
            if (!moved) return;
            if (!free) { var r = document.caretRangeFromPoint ? document.caretRangeFromPoint(ev.clientX, ev.clientY) : null; if (r && page.contains(r.startContainer) && !s.contains(r.startContainer) && !(r.startContainer.parentNode && r.startContainer.parentNode.closest && r.startContainer.parentNode.closest(".pg-shape"))) r.insertNode(s); }
            render(s, o); changed(); select(s); placeBar();
        }
        document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up);
    }
    // ---- layout options: how the box sits with the words (own icons)
    var WRAPS = [["inline", "In line with text", "Sits in the line like a big letter"], ["right", "Square, box on the right", "Words flow down its left side"], ["left", "Square, box on the left", "Words flow down its right side"], ["center", "Top and bottom", "Words stop above it and carry on below"], ["behind", "Behind the words", "The words run over it; drag its edge to place it"], ["front", "In front of the words", "Floats over the page; drag its edge to place it"]];
    function wrapIcon(k) {
        var L = function (y, x1, x2) { return "<rect x='" + x1 + "' y='" + y + "' width='" + (x2 - x1) + "' height='2' rx='1' fill='#8C92C9'/>"; }, g = "", y;
        var box = { inline: [14, 13, 10, 8], right: [21, 6, 13, 16], left: [4, 6, 13, 16], center: [10, 9, 16, 10], behind: [9, 6, 18, 18], front: [9, 6, 18, 18] }[k];
        var bx = "<rect x='" + box[0] + "' y='" + box[1] + "' width='" + box[2] + "' height='" + box[3] + "' rx='2.5' fill='#5B62D6' opacity='" + (k === "behind" ? .35 : .9) + "'/>";
        for (y = 4; y <= 28; y += 4) {
            if (k === "inline") g += y === 16 ? L(y, 3, 13) + L(y, 25, 33) : L(y, 3, 33);
            else if (k === "right") g += (y >= 6 && y <= 22) ? L(y, 3, 19) : L(y, 3, 33);
            else if (k === "left") g += (y >= 6 && y <= 22) ? L(y, 19, 33) : L(y, 3, 33);
            else if (k === "center") g += (y >= 8 && y <= 20) ? "" : L(y, 3, 33);
            else g += L(y, 3, 33);
        }
        return "<svg viewBox='0 0 36 32' width='36' height='32'>" + (k === "front" ? g + bx : bx + g) + "</svg>";
    }
    var lay = document.createElement("div"); lay.className = "pg-laypop vk-no-pdf"; lay.hidden = true;
    lay.innerHTML = "<div class='pg-laypop-h'><b>Layout options</b><button type='button' data-x title='Close'>×</button></div>" +
        "<div class='pg-laypop-sec'>In line with text</div><div class='pg-laypop-row'>" + WRAPS.slice(0, 1).map(function (w) { return "<button type='button' data-wrap='" + w[0] + "' title='" + w[1] + " | " + w[2] + "'>" + wrapIcon(w[0]) + "</button>"; }).join("") + "</div>" +
        "<div class='pg-laypop-sec'>With text wrapping</div><div class='pg-laypop-row'>" + WRAPS.slice(1).map(function (w) { return "<button type='button' data-wrap='" + w[0] + "' title='" + w[1] + " | " + w[2] + "'>" + wrapIcon(w[0]) + "</button>"; }).join("") + "</div>" +
        "<p class='pg-laypop-tip' data-laytip></p><div class='pg-laypop-foot'><button type='button' data-size><i class='fa fa-arrows-alt'></i> Size and position…</button></div>";
    document.body.appendChild(lay);
    function showLay() {
        var s = PG.selShape(); if (!s) return; var o = dataOf(s), cw = o.wrap || "inline";
        [].forEach.call(lay.querySelectorAll("[data-wrap]"), function (b) { b.classList.toggle("on", b.getAttribute("data-wrap") === cw); });
        var w = WRAPS.filter(function (x) { return x[0] === cw; })[0]; lay.querySelector("[data-laytip]").textContent = w ? w[1] + ": " + w[2] + "." : "";
        lay.hidden = false; var b = s.getBoundingClientRect(), L = Math.min(b.right + 62, innerWidth - lay.offsetWidth - 10);
        lay.style.left = L + "px"; lay.style.top = Math.max(60, Math.min(b.top, innerHeight - lay.offsetHeight - 10)) + "px";
    }
    lay.addEventListener("mousedown", function (e) { e.preventDefault(); });
    lay.addEventListener("mouseover", function (e) {
        var b = e.target.closest && e.target.closest("[data-wrap]"), s = PG.selShape(), k = b ? b.getAttribute("data-wrap") : (s ? dataOf(s).wrap || "inline" : "inline");
        var w = WRAPS.filter(function (x) { return x[0] === k; })[0]; lay.querySelector("[data-laytip]").textContent = w ? w[1] + ": " + w[2] + "." : "";
    });
    lay.addEventListener("click", function (e) {
        if (e.target.closest("[data-x]")) { lay.hidden = true; return; }
        if (e.target.closest("[data-size]")) { lay.hidden = true; if (VK.handlers.pgShSize) VK.handlers.pgShSize(); return; }
        var b = e.target.closest("[data-wrap]"), s = PG.selShape(); if (!b || !s) return;
        var o = dataOf(s), k = b.getAttribute("data-wrap");
        if ((k === "front" || k === "behind") && o.wrap !== "front" && o.wrap !== "behind") { var p = pagePos(s); o.x = p.x; o.y = p.y; }
        o.wrap = k; render(s, o); changed(); select(s); placeBar(); showLay();
    });
    document.addEventListener("mousedown", function (e) { if (!lay.hidden && !lay.contains(e.target) && !(e.target.closest && e.target.closest(".pg-shbar"))) lay.hidden = true; }, true);
    PG.shapeLayout = showLay;

    var tall = { arrowR: 70, arrowL: 70, arrowLR: 70, chevron: 70, pentArrow: 70, ribbon: 90 };
    on("pgShape", function (k) {
        if (!SH[k]) return; var t = theme(), line = K.isLine(k);
        newShape({ shape: k, w: line ? 220 : 150, h: line ? (k === "elbow" || k === "curve" ? 80 : 20) : (tall[k] || 110), fill: t[0], line: line ? t[0] : t[1], color: "#ffffff", size: 13, text: "", wrap: line ? "inline" : "right" });
        remember(k);
    });
    on("pgTextBox", function () { var el = newShape({ shape: "textbox", w: 240, h: 90, fill: "#ffffff", line: theme()[0], lineW: 1.5, color: "#1F2238", size: 11, align: "left", text: "Type here", wrap: "right" }); focusText(el); });
    on("pgWordArt", function (i) { i = Math.max(0, Math.min(WA.length - 1, +i || 0)); var el = newShape({ shape: "textbox", w: 520, h: 90, fill: "none", line: "none", size: 36, align: "center", wa: i, text: "Your words here", wrap: "center" }); focusText(el); });
    function focusText(el) { var t = el.querySelector(".pg-shape-text span"); if (!t) return; setTimeout(function () { t.parentNode.focus(); var r = document.createRange(); r.selectNodeContents(t); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); }, 30); }

    var RECENT = "vk-pg-recent-shapes";
    function remember(k) { try { var l = JSON.parse(localStorage.getItem(RECENT) || "[]").filter(function (x) { return x !== k; }); l.unshift(k); localStorage.setItem(RECENT, JSON.stringify(l.slice(0, 8))); } catch (x) { } fillMenus(); }
    function gallery(cmd) {
        var rec = []; try { rec = JSON.parse(localStorage.getItem(RECENT) || "[]").filter(function (k) { return SH[k]; }); } catch (x) { }
        var b = function (k) { return "<button type='button' data-cmd='" + cmd + "' data-arg='" + k + "' title='" + SH[k][0] + "'>" + K.shapeIcon(k) + "</button>"; };
        return (rec.length ? "<div class='vk-rmenu-head'>Recently used</div><div class='pg-shgal'>" + rec.map(b).join("") + "</div>" : "") +
            K.GROUPS.map(function (g) { return "<div class='vk-rmenu-head'>" + g[1] + "</div><div class='pg-shgal'>" + Object.keys(SH).filter(function (k) { return SH[k][1] === g[0]; }).map(b).join("") + "</div>"; }).join("");
    }
    function fillMenus() {
        [].forEach.call(document.querySelectorAll("[data-pg-shapes]"), function (el) { el.innerHTML = gallery(el.getAttribute("data-pg-shapes")); });
        [].forEach.call(document.querySelectorAll("[data-pg-wordart]"), function (el) { el.innerHTML = WA.map(function (w, i) { return "<button type='button' data-cmd='" + el.getAttribute("data-pg-wordart") + "' data-arg='" + i + "' title='" + esc(w.n) + "'><span style='" + w.css.replace(/var\(--wb-shape-ink,#1F2238\)/g, "#1F2238") + "'>A</span></button>"; }).join(""); });
        [].forEach.call(document.querySelectorAll("[data-pg-shstyles]"), function (el) { el.innerHTML = STYLES.map(function (st, i) { var f = /^grad:/.test(st.fill) ? "linear-gradient(135deg," + st.fill.slice(5).replace(":", ",") + ")" : (st.fill === "none" ? "transparent" : st.fill); return "<button type='button' data-cmd='pgShStyle' data-arg='" + i + "' title='" + esc(st.n) + "' style='background:" + f + ";border-color:" + (st.line === "none" ? "transparent" : st.line) + ";color:" + st.color + "'>Abc</button>"; }).join(""); });
        [].forEach.call(document.querySelectorAll("[data-pg-frames]"), function (el) { el.innerHTML = FRAMES.map(function (f, i) { return "<button type='button' data-cmd='pgPicStyle' data-arg='" + i + "' title='" + esc(f.n) + "'><span style='" + f.css + "'></span></button>"; }).join(""); });
        [].forEach.call(document.querySelectorAll("[data-pg-filters]"), function (el) { el.innerHTML = Object.keys(FILTERS).map(function (k) { return "<button type='button' data-cmd='pgPicFilter' data-arg='" + k + "' title='" + FILTERS[k][0] + "'><span style='filter:" + (FILTERS[k][1] || "none") + "'></span><small>" + FILTERS[k][0] + "</small></button>"; }).join(""); });
        [].forEach.call(document.querySelectorAll("[data-pg-tstyles]"), function (el) { el.innerHTML = TSTYLES.map(function (c, i) { return "<button type='button' data-cmd='pgTableStyle' data-arg='" + i + "' title='Table style " + (i + 1) + "'><i style='background:" + c[0] + "'></i><i style='background:" + c[1] + "'></i><i></i><i style='background:" + c[1] + "'></i></button>"; }).join(""); });
    }

    function withShape(fn) { var s = PG.selShape(); if (!s) { VK.toast("Click a shape first.", "info"); return; } var o = dataOf(s); fn(o); render(s, o); changed(); }
    on("pgShStyle", function (i) { var st = STYLES[+i]; if (!st) return; withShape(function (o) { o.fill = st.fill; o.line = st.line; o.color = st.color; o.shadow = !!st.shadow; }); });
    on("pgShFill", function (c) { withShape(function (o) { o.fill = c || "none"; }); });
    on("pgShLine", function (c) { withShape(function (o) { o.line = c || "none"; }); });
    on("pgShLineW", function (w) { withShape(function (o) { o.lineW = +w; }); });
    on("pgShDash", function (d) { withShape(function (o) { o.dash = d || null; }); });
    on("pgShShadow", function () { withShape(function (o) { o.shadow = !o.shadow; }); });
    on("pgShAlpha", function (v) { withShape(function (o) { o.alpha = +v; }); });
    on("pgShTextColor", function (c) { withShape(function (o) { o.color = c; }); });
    on("pgShFont", function (d) { withShape(function (o) { o.size = Math.max(6, Math.min(96, (o.size || 14) + (+d))); }); });
    on("pgShAlign", function (a) { withShape(function (o) { if (/top|middle|bottom/.test(a)) o.valign = a; else o.align = a; }); });
    on("pgShWrap", function (w) { withShape(function (o) { o.wrap = w; }); });
    on("pgShRotate", function (d) { withShape(function (o) { if (d === "h") o.flipH = !o.flipH; else if (d === "v") o.flipV = !o.flipV; else o.rot = ((o.rot || 0) + (+d) + 360) % 360; }); });
    on("pgShChange", function (k) { if (!SH[k]) return; withShape(function (o) { o.shape = k; }); });
    on("pgShWordArt", function (i) { withShape(function (o) { o.wa = +i; if ((o.size || 14) < 24) o.size = 32; }); });
    on("pgShDelete", function () { removeShape(PG.selShape()); });
    on("pgShSize", function () {
        var s = PG.selShape(); if (!s) return; var o = dataOf(s);
        PG.panel("Size and position", "arrows-alt", "<div class='pg-two'><label class='vk-field'>Width (px)<input id='shW' type='number' value='" + o.w + "'/></label><label class='vk-field'>Height (px)<input id='shH' type='number' value='" + o.h + "'/></label><label class='vk-field'>Turn (degrees)<input id='shR' type='number' value='" + (o.rot || 0) + "'/></label><label class='vk-field'>Alt text<input id='shAlt' value='" + esc(o.alt || "") + "'/></label></div>", "Apply", function () {
            o.w = Math.max(8, +PG.fval("shW") || o.w); o.h = Math.max(4, +PG.fval("shH") || o.h); o.rot = (+PG.fval("shR") || 0) % 360; o.alt = PG.fval("shAlt"); render(s, o); changed();
        }, "420px");
    });

    // ------------------------------------------------------------ icons: Font Awesome 4 glyphs (SIL OFL), drawn into pictures so they export
    on("pgIcons", function () {
        var body = PG.panel("Insert icons", "star-o", "<div class='pg-icbar'><input class='vk-input' id='icQ' placeholder='Search icons' autocomplete='off'/><input type='color' id='icCol' value='" + theme()[0] + "' title='Colour'/></div><div class='pg-icons'>" + Object.keys(K.ICONS).map(function (g) { return "<h5>" + g + "</h5><div class='pg-icgrid'>" + K.ICONS[g].split(" ").map(function (n) { return "<button type='button' data-ic='" + n + "' title='" + n.replace(/-o$/, "").replace(/-/g, " ") + "'><i class='fa fa-" + n + "'></i></button>"; }).join("") + "</div>"; }).join("") + "</div>", "Insert", function (b) {
            var picked = [].map.call(b.querySelectorAll("[data-ic].on"), function (x) { return x.getAttribute("data-ic"); }); if (!picked.length) { VK.toast("Pick one or more icons.", "info"); return false; }
            var col = PG.fval("icCol") || theme()[0];
            PG.restore(); PG.insertHTML(picked.map(function (n) { return "<img class='pg-icon' alt='" + esc(n.replace(/-/g, " ")) + "' data-icon='" + n + "' src='" + iconPng(n, col) + "' style='width:56px;height:56px;vertical-align:middle;margin:0 4px'/>"; }).join("") + "&nbsp;");
        }, "640px");
        body.addEventListener("click", function (e) { var b = e.target.closest("[data-ic]"); if (b) b.classList.toggle("on"); });
        var q = document.getElementById("icQ"); q.addEventListener("input", function () { var v = q.value.trim().toLowerCase(); [].forEach.call(body.querySelectorAll("[data-ic]"), function (b) { b.hidden = v && b.getAttribute("data-ic").indexOf(v) < 0; }); });
    });
    function iconPng(name, color) {
        var i = document.createElement("i"); i.className = "fa fa-" + name; i.style.cssText = "position:absolute;left:-999px"; document.body.appendChild(i);
        var ch = getComputedStyle(i, "::before").content.replace(/["']/g, ""); i.remove();
        var c = document.createElement("canvas"); c.width = c.height = 192; var g = c.getContext("2d");
        g.fillStyle = color; g.font = "160px FontAwesome"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(ch, 96, 100);
        return c.toDataURL("image/png");
    }

    // ------------------------------------------------------------ illustrations from our VKArt scenes
    on("pgIllustration", function () {
        PG.artPicker("Illustrations", "Insert", false, function (id, pal) {
            var V = window.VKArt; V.raster(V.svg(id, V.palettes[pal][1], { mode: "full", w: 1280, h: 720 }), 1280, 720, "image/jpeg").then(function (src) {
                PG.restore(); PG.insertHTML("<img src='" + src + "' alt='" + esc(id) + " illustration' style='width:100%;height:auto' data-art='" + id + "|" + pal + "'/><p><br></p>");
            });
        });
    });

    // ------------------------------------------------------------ signature line, drop cap, quick parts
    on("pgSignature", function () {
        PG.panel("Signature line", "pencil-square-o", "<label class='vk-field'>Name of the person signing<input id='sgN' value='" + esc(VK.me || "") + "'/></label><label class='vk-field'>Their title<input id='sgT'/></label><label class='vk-field'>Note for the signer (optional)<input id='sgI' placeholder='Please sign and date'/></label>", "Insert", function () {
            PG.restore(); PG.insertHTML("<div class='pg-sig' contenteditable='false'><div class='pg-sig-x'>✕</div><div class='pg-sig-line'></div><b>" + esc(PG.fval("sgN")) + "</b><small>" + esc(PG.fval("sgT")) + "</small>" + (PG.fval("sgI") ? "<em>" + esc(PG.fval("sgI")) + "</em>" : "") + "</div><p><br></p>");
        }, "420px");
    });
    on("pgDropCap", function (kind) {
        var b = PG.blocks()[0]; if (!b) { VK.toast("Click in a paragraph first.", "info"); return; }
        var old = b.querySelector(".pg-dropcap"); if (old) { old.replaceWith(document.createTextNode(old.textContent)); b.normalize(); }
        if (kind === "none") { changed(); return; }
        var w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT), n; while ((n = w.nextNode()) && !n.nodeValue.trim()) { }
        if (!n) return; var i = n.nodeValue.search(/\S/), r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1);
        var sp = document.createElement("span"); sp.className = "pg-dropcap" + (kind === "margin" ? " margin" : ""); r.surroundContents(sp); changed();
    });
    function fieldValue(f) {
        var st = PG.stats ? PG.stats() : {};
        return { title: PG.val("docTitle") || "Untitled", author: (doc.props && doc.props.author) || VK.me || "", date: new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }), time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), pages: document.getElementById("pageCount").textContent || "1", words: String(st.words || (page.innerText.match(/\S+/g) || []).length), subject: (doc.props && doc.props.subject) || "", company: (doc.props && doc.props.company) || "" }[f] || "";
    }
    on("pgField", function (f) { PG.restore(); PG.insertHTML("<span class='pg-fieldv' data-fieldv='" + f + "' contenteditable='false'>" + esc(fieldValue(f)) + "</span>&nbsp;"); });
    on("pgFieldsUpdate", function () { var n = 0; page.querySelectorAll("[data-fieldv]").forEach(function (s) { s.textContent = fieldValue(s.getAttribute("data-fieldv")); n++; }); changed(); VK.toast(n ? n + " field" + (n === 1 ? "" : "s") + " brought up to date." : "There are no fields in this document.", "info"); });
    var QP = "vk-pg-quickparts";
    on("pgQuickSave", function () { var r = PG.range(); if (!r || r.collapsed) { VK.toast("Select the words or table to keep first.", "info"); return; } var box = document.createElement("div"); box.appendChild(r.cloneContents()); PG.ask("Save to Quick parts", "Name", "", function (n) { if (!n) return; var l = []; try { l = JSON.parse(localStorage.getItem(QP) || "[]"); } catch (e) { } l.push({ n: n, html: box.innerHTML }); localStorage.setItem(QP, JSON.stringify(l.slice(-30))); fillQuick(); VK.toast("Saved. Find it under Insert › Quick parts.", "success"); }); });
    on("pgQuickUse", function (i) { var l = []; try { l = JSON.parse(localStorage.getItem(QP) || "[]"); } catch (e) { } var q = l[+i]; if (q) { PG.restore(); PG.insertHTML(PG.clean(q.html)); } });
    function fillQuick() { var l = []; try { l = JSON.parse(localStorage.getItem(QP) || "[]"); } catch (e) { } [].forEach.call(document.querySelectorAll("[data-pg-quick]"), function (el) { el.innerHTML = l.length ? l.map(function (q, i) { return "<button type='button' class='vk-rmi' data-cmd='pgQuickUse' data-arg='" + i + "'><i class='fa fa-puzzle-piece'></i> " + esc(q.n) + "</button>"; }).join("") : "<p class='pg-bs-muted' style='padding:6px 10px'>Nothing saved yet.</p>"; }); }

    // ------------------------------------------------------------ charts and diagrams: drawn as pictures, data kept for editing
    var CTYPES = [["column", "Column"], ["bar", "Bar"], ["line", "Line"], ["area", "Area"], ["pie", "Pie"], ["doughnut", "Doughnut"]];
    function chartSvg(c) {
        var W = 640, H = 380, P = theme().concat(["#E8B04B", "#14A3A0", "#C24A1C", "#7C3AED", "#2E9E5B", "#DB2777"]), rows = c.rows.filter(function (r) { return r[0] !== "" || r[1] !== ""; });
        var vals = rows.map(function (r) { return +r[1] || 0; }), max = Math.max.apply(null, vals.concat([1])), out = "<svg xmlns='http://www.w3.org/2000/svg' width='" + W + "' height='" + H + "' viewBox='0 0 " + W + " " + H + "' font-family='Inter, Arial, sans-serif'><rect width='" + W + "' height='" + H + "' rx='14' fill='#ffffff'/>";
        out += "<text x='24' y='36' font-size='19' font-weight='700' fill='" + theme()[3] + "'>" + esc(c.title || "") + "</text>";
        var t = c.type, x0 = 70, y0 = 60, w = W - 100, h = H - 120, n = rows.length || 1;
        if (t === "pie" || t === "doughnut") {
            var sum = vals.reduce(function (a, b) { return a + b; }, 0) || 1, a0 = -Math.PI / 2, cx = 210, cy = 215, R = 130;
            rows.forEach(function (r, i) { var a1 = a0 + vals[i] / sum * Math.PI * 2, big = a1 - a0 > Math.PI ? 1 : 0; out += "<path d='M" + cx + " " + cy + " L" + (cx + R * Math.cos(a0)) + " " + (cy + R * Math.sin(a0)) + " A" + R + " " + R + " 0 " + big + " 1 " + (cx + R * Math.cos(a1)) + " " + (cy + R * Math.sin(a1)) + " Z' fill='" + P[i % P.length] + "' stroke='#fff' stroke-width='2'/>"; a0 = a1; });
            if (t === "doughnut") out += "<circle cx='" + cx + "' cy='" + cy + "' r='" + R * .55 + "' fill='#fff'/><text x='" + cx + "' y='" + (cy + 7) + "' text-anchor='middle' font-size='20' font-weight='700' fill='" + theme()[3] + "'>" + sum + "</text>";
            rows.forEach(function (r, i) { out += "<rect x='390' y='" + (90 + i * 28) + "' width='14' height='14' rx='3' fill='" + P[i % P.length] + "'/><text x='412' y='" + (102 + i * 28) + "' font-size='14' fill='#3B3F5C'>" + esc(r[0]) + " · " + Math.round(vals[i] / sum * 100) + "%</text>"; });
            return out + "</svg>";
        }
        for (var g = 0; g <= 4; g++) { var gy = y0 + h - h * g / 4; out += "<line x1='" + x0 + "' x2='" + (x0 + w) + "' y1='" + gy + "' y2='" + gy + "' stroke='#E6E8F0'/><text x='" + (x0 - 8) + "' y='" + (gy + 4) + "' font-size='11' text-anchor='end' fill='#7A7E99'>" + Math.round(max * g / 4) + "</text>"; }
        if (t === "bar") { var bh = h / n * .64; rows.forEach(function (r, i) { var y = y0 + i * h / n + (h / n - bh) / 2, bw = vals[i] / max * w; out += "<rect x='" + x0 + "' y='" + y + "' width='" + bw + "' height='" + bh + "' rx='4' fill='" + P[0] + "'/><text x='" + (x0 + bw + 6) + "' y='" + (y + bh / 2 + 4) + "' font-size='12' fill='#3B3F5C'>" + vals[i] + " · " + esc(r[0]) + "</text>"; }); return out + "</svg>"; }
        var pts = rows.map(function (r, i) { return [x0 + (i + .5) * w / n, y0 + h - vals[i] / max * h]; });
        if (t === "column") rows.forEach(function (r, i) { var bw = w / n * .6, x = x0 + i * w / n + (w / n - bw) / 2, bh2 = vals[i] / max * h; out += "<rect x='" + x + "' y='" + (y0 + h - bh2) + "' width='" + bw + "' height='" + bh2 + "' rx='5' fill='" + P[i % 2 ? 1 : 0] + "'/>"; });
        if (t === "area") out += "<path d='M" + pts[0][0] + " " + (y0 + h) + " L" + pts.map(function (p) { return p.join(" "); }).join(" L") + " L" + pts[pts.length - 1][0] + " " + (y0 + h) + " Z' fill='" + P[0] + "' fill-opacity='.25'/>";
        if (t === "line" || t === "area") out += "<polyline points='" + pts.map(function (p) { return p.join(","); }).join(" ") + "' fill='none' stroke='" + P[0] + "' stroke-width='3.5' stroke-linejoin='round'/>" + pts.map(function (p) { return "<circle cx='" + p[0] + "' cy='" + p[1] + "' r='5' fill='#fff' stroke='" + P[0] + "' stroke-width='2.5'/>"; }).join("");
        rows.forEach(function (r, i) { out += "<text x='" + (x0 + (i + .5) * w / n) + "' y='" + (y0 + h + 20) + "' font-size='12' text-anchor='middle' fill='#5B6170'>" + esc(String(r[0]).slice(0, 14)) + "</text>"; });
        return out + "</svg>";
    }
    function svgToPng(svg, w, h) { return new Promise(function (ok) { var im = new Image(); im.onload = function () { var c = document.createElement("canvas"); c.width = w * 2; c.height = h * 2; var g = c.getContext("2d"); g.scale(2, 2); g.drawImage(im, 0, 0, w, h); ok(c.toDataURL("image/png")); }; im.onerror = function () { ok(""); }; im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); }); }
    PG.svgToPng = svgToPng;
    function chartDialog(c, img) {
        c = c || { type: "column", title: "Sales by quarter", rows: [["Q1", 120], ["Q2", 150], ["Q3", 170], ["Q4", 210]] };
        PG.panel(img ? "Edit chart" : "Insert a chart", "bar-chart", "<div class='pg-two'><label class='vk-field'>Title<input id='chT' value='" + esc(c.title) + "'/></label><label class='vk-field'>Type<select id='chK' class='vk-rsel'>" + CTYPES.map(function (t) { return "<option value='" + t[0] + "'" + (t[0] === c.type ? " selected" : "") + ">" + t[1] + "</option>"; }).join("") + "</select></label></div><label class='vk-field'>Data: one row per line, a label then a number<textarea id='chD' rows='8' class='pg-chdata'>" + esc(c.rows.map(function (r) { return r[0] + ", " + r[1]; }).join("\n")) + "</textarea></label><div class='pg-chprev' id='chPrev'></div>", img ? "Save" : "Insert", function () {
            var d = read(); svgToPng(chartSvg(d), 640, 380).then(function (src) {
                if (img) { img.src = src; img.setAttribute("data-chart", JSON.stringify(d)); changed(); }
                else { PG.restore(); PG.insertHTML("<img class='pg-chart' src='" + src + "' alt='" + esc(d.title) + " chart' data-chart='" + esc(JSON.stringify(d)) + "' style='width:100%;max-width:640px;height:auto'/><p><br></p>"); }
            });
        }, "560px");
        function read() { return { title: PG.fval("chT"), type: PG.fval("chK"), rows: PG.fval("chD").split(/\n/).map(function (l) { var p = l.split(/[,\t]/); return [String(p[0] || "").trim(), +String(p[1] || "").replace(/[^\d.\-]/g, "") || 0]; }).filter(function (r) { return r[0]; }) }; }
        function prev() { document.getElementById("chPrev").innerHTML = chartSvg(read()).replace("<svg ", "<svg style='width:100%;height:auto' "); }
        ["chT", "chK", "chD"].forEach(function (id) { document.getElementById(id).addEventListener("input", prev); }); prev();
    }
    on("pgChart", function () { (PG.chartDialog || chartDialog)(null, null); });
    // diagrams from a list
    var DTYPES = [["process", "Steps in a row"], ["cycle", "Cycle"], ["pyramid", "Pyramid"], ["tree", "Team chart"], ["list", "Stacked list"], ["target", "Target rings"]];
    function diagramSvg(d) {
        var items = d.items.filter(Boolean).slice(0, 8), n = items.length || 1, P = theme(), W = 640, H = 340, out = "<svg xmlns='http://www.w3.org/2000/svg' width='" + W + "' height='" + H + "' viewBox='0 0 " + W + " " + H + "' font-family='Inter, Arial, sans-serif'>";
        var col = function (i) { return [P[0], P[1], mix(P[0], "#ffffff", .3), mix(P[1], "#ffffff", .3)][i % 4]; }, txt = function (x, y, s, c, size) { return "<text x='" + x + "' y='" + y + "' text-anchor='middle' dominant-baseline='middle' font-size='" + (size || 14) + "' font-weight='600' fill='" + (c || "#fff") + "'>" + esc(String(s).slice(0, 22)) + "</text>"; };
        if (d.type === "process") items.forEach(function (s, i) { var w = (W - 20) / n, x = 10 + i * w; out += "<path d='" + K.SH.chevron[2](w - 6, 90) + "' transform='translate(" + x + " 125)' fill='" + col(i) + "'/>" + txt(x + w / 2, 170, s); });
        else if (d.type === "cycle") items.forEach(function (s, i) { var a = -Math.PI / 2 + i * 2 * Math.PI / n, x = 320 + Math.cos(a) * 125, y = 170 + Math.sin(a) * 120; out += "<circle cx='" + x + "' cy='" + y + "' r='46' fill='" + col(i) + "'/>" + txt(x, y, s, "#fff", 12); var b = a + Math.PI / n; out += "<text x='" + (320 + Math.cos(b) * 112) + "' y='" + (170 + Math.sin(b) * 108) + "' font-size='22' fill='" + P[3] + "' text-anchor='middle' dominant-baseline='middle' transform='rotate(" + (b * 180 / Math.PI + 90) + " " + (320 + Math.cos(b) * 112) + " " + (170 + Math.sin(b) * 108) + ")'>➜</text>"; });
        else if (d.type === "pyramid") items.forEach(function (s, i) { var lh = 300 / n, y = 20 + i * lh, t = (i) / n, b2 = (i + 1) / n; out += "<path d='M" + (320 - 260 * t) + " " + y + " L" + (320 + 260 * t) + " " + y + " L" + (320 + 260 * b2) + " " + (y + lh - 4) + " L" + (320 - 260 * b2) + " " + (y + lh - 4) + " Z' fill='" + col(i) + "'/>" + txt(320, y + lh / 2, s); });
        else if (d.type === "tree") { out += "<rect x='230' y='20' width='180' height='60' rx='12' fill='" + P[0] + "'/>" + txt(320, 50, items[0]); var kids = items.slice(1), m = kids.length || 1; kids.forEach(function (s, i) { var w = (W - 40) / m, x = 20 + i * w + w / 2; out += "<path d='M320 80 V120 H" + x + " V150' fill='none' stroke='" + P[1] + "' stroke-width='2'/><rect x='" + (x - Math.min(80, w / 2 - 6)) + "' y='150' width='" + Math.min(160, w - 12) + "' height='56' rx='10' fill='" + col(i + 1) + "'/>" + txt(x, 178, s, "#fff", 12); }); }
        else if (d.type === "target") items.slice(0, 5).forEach(function (s, i, a) { var r = 150 - i * (140 / a.length); out += "<circle cx='200' cy='170' r='" + r + "' fill='" + col(i) + "' stroke='#fff' stroke-width='3'/><line x1='" + (200 + r * .7) + "' y1='" + (170 - r * .7) + "' x2='420' y2='" + (40 + i * 56) + "' stroke='" + P[3] + "'/><text x='428' y='" + (44 + i * 56) + "' font-size='15' fill='" + P[3] + "' font-weight='600'>" + esc(s) + "</text>"; });
        else items.forEach(function (s, i) { var lh = 300 / n; out += "<rect x='60' y='" + (20 + i * lh) + "' width='520' height='" + (lh - 8) + "' rx='12' fill='" + col(i) + "'/><circle cx='100' cy='" + (20 + i * lh + (lh - 8) / 2) + "' r='" + Math.min(18, lh / 3) + "' fill='#fff' fill-opacity='.9'/>" + txt(100, 20 + i * lh + (lh - 8) / 2, i + 1, P[3]) + "<text x='140' y='" + (20 + i * lh + (lh - 8) / 2) + "' dominant-baseline='middle' font-size='16' font-weight='600' fill='#fff'>" + esc(s) + "</text>"; });
        return out + "</svg>";
    }
    function diagramDialog(d, img) {
        d = d || { type: "process", items: ["Plan", "Build", "Test", "Launch"] };
        PG.panel(img ? "Edit diagram" : "Insert a diagram", "sitemap", "<div class='pg-dtypes'>" + DTYPES.map(function (t) { return "<button type='button' class='pg-chip" + (t[0] === d.type ? " on" : "") + "' data-dt='" + t[0] + "'>" + t[1] + "</button>"; }).join("") + "</div><label class='vk-field'>One item per line<textarea id='dgI' rows='6' class='pg-chdata'>" + esc(d.items.join("\n")) + "</textarea></label><div class='pg-chprev' id='dgPrev'></div>", img ? "Save" : "Insert", function () {
            var v = read(); svgToPng(diagramSvg(v), 640, 340).then(function (src) {
                if (img) { img.src = src; img.setAttribute("data-diagram", JSON.stringify(v)); changed(); }
                else { PG.restore(); PG.insertHTML("<img class='pg-diagram' src='" + src + "' alt='Diagram: " + esc(v.items.join(", ")) + "' data-diagram='" + esc(JSON.stringify(v)) + "' style='width:100%;max-width:640px;height:auto'/><p><br></p>"); }
            });
        }, "560px");
        var type = d.type, body = document.getElementById("pgxBody");
        function read() { return { type: type, items: PG.fval("dgI").split(/\n/).map(function (s) { return s.trim(); }).filter(Boolean) }; }
        function prev() { document.getElementById("dgPrev").innerHTML = diagramSvg(read()).replace("<svg ", "<svg style='width:100%;height:auto' "); }
        body.addEventListener("click", function (e) { var b = e.target.closest("[data-dt]"); if (!b) return; type = b.getAttribute("data-dt"); [].forEach.call(body.querySelectorAll("[data-dt]"), function (x) { x.classList.toggle("on", x === b); }); prev(); });
        document.getElementById("dgI").addEventListener("input", prev); prev();
    }
    on("pgDiagram", function () { diagramDialog(null, null); });
    page.addEventListener("dblclick", function (e) {
        var img = e.target.closest("img[data-chart]"), dg = e.target.closest("img[data-diagram]");
        try { if (img) (PG.chartDialog || chartDialog)(JSON.parse(img.getAttribute("data-chart")), img); else if (dg) diagramDialog(JSON.parse(dg.getAttribute("data-diagram")), dg); } catch (x) { }
    });
    function mix(a, b, t) { return PG.mix(a, b, t); }

    // ------------------------------------------------------------ Picture Format
    function selImg() { return page.querySelector("img.pg-img-on") || null; }
    PG.selImg = selImg;
    function withPic(fn) { var i = selImg(); if (!i) { VK.toast("Click a picture first.", "info"); return; } fn(i); paintPic(i); changed(); }
    function picData(i) { try { return JSON.parse(i.getAttribute("data-fx") || "{}"); } catch (e) { return {}; } }
    function paintPic(i) {
        var o = picData(i), f = [];
        if (o.filter && FILTERS[o.filter]) f.push(FILTERS[o.filter][1]); if (o.adj) f.push("brightness(" + o.adj.b / 100 + ") contrast(" + o.adj.c / 100 + ") saturate(" + o.adj.s / 100 + ")");
        i.style.filter = f.join(" "); i.style.opacity = o.alpha != null ? o.alpha : "";
        i.style.clipPath = o.crop && CROPS[o.crop] ? CROPS[o.crop] : ""; if (o.crop) i.style.objectFit = "cover";
        var tr = []; if (o.rot) tr.push("rotate(" + o.rot + "deg)"); if (o.flipH) tr.push("scaleX(-1)"); if (o.flipV) tr.push("scaleY(-1)");
        var fr = o.frame != null && FRAMES[o.frame] ? FRAMES[o.frame].css : "";
        ["border", "borderRadius", "boxShadow", "maskImage", "webkitMaskImage", "transform"].forEach(function (k) { i.style[k] = ""; });
        if (fr) fr.split(";").forEach(function (d) { var p = d.split(":"); if (p.length < 2) return; var k = p[0].trim().replace(/-([a-z])/g, function (m, c) { return c.toUpperCase(); }).replace(/^Webkit/, "webkit"); i.style[k] = p.slice(1).join(":").trim(); });
        if (tr.length) i.style.transform = (i.style.transform ? i.style.transform + " " : "") + tr.join(" ");
    }
    function setFx(fn) { withPic(function (i) { var o = picData(i); fn(o, i); i.setAttribute("data-fx", JSON.stringify(o)); }); }
    on("pgPicStyle", function (n) { setFx(function (o) { o.frame = +n; }); });
    on("pgPicFilter", function (k) { setFx(function (o) { o.filter = k === "none" ? null : k; }); });
    on("pgPicAdjust", function (k) { setFx(function (o) { var a = o.adj || { b: 100, c: 100, s: 100 }; if (k === "reset") a = { b: 100, c: 100, s: 100 }; else { var m = /^([bcs])([+-]\d+)$/.exec(k); if (m) a[m[1]] = Math.max(20, Math.min(220, a[m[1]] + (+m[2]))); } o.adj = a; }); });
    on("pgPicAlpha", function (v) { setFx(function (o) { o.alpha = +v; }); });
    on("pgPicCrop", function (k) { setFx(function (o) { o.crop = k === "none" ? null : k; }); });
    on("pgPicRotate", function (d) { setFx(function (o) { if (d === "h") o.flipH = !o.flipH; else if (d === "v") o.flipV = !o.flipV; else o.rot = ((o.rot || 0) + (+d) + 360) % 360; }); });
    on("pgPicReset", function () { withPic(function (i) { i.removeAttribute("data-fx"); }); });
    on("pgPicChange", function () { var i = selImg(); if (!i) return; PG.artPicker("Change picture", "Use this", false, function (id, pal) { var V = window.VKArt; V.raster(V.svg(id, V.palettes[pal][1], { mode: "full", w: 1280, h: 720 }), 1280, 720, "image/jpeg").then(function (src) { i.src = src; changed(); }); }); });
    on("pgPicWidth", function (v) { withPic(function (i) { i.style.width = v + "%"; i.style.height = "auto"; }); });
    on("pgPicCaption", function () { var i = selImg(); if (!i) return; if (VK.handlers.caption) { var r = document.createRange(); r.setStartAfter(i); r.collapse(true); PG.setSaved(r); VK.handlers.caption(); } });

    // ------------------------------------------------------------ tables: Table Design and Table Layout
    var TSTYLES = [["#3F45B5", "#E8E9F7"], ["#1E2060", "#ECEDF8"], ["#14A3A0", "#E1F5F4"], ["#2E9E5B", "#E3F4EA"], ["#E8B04B", "#FCF3E1"], ["#C24A1C", "#FBE9E2"], ["#B0306E", "#F8E5EE"], ["#7C3AED", "#EFE8FD"], ["#0F766E", "#DDF0EE"], ["#334155", "#EEF1F5"], ["#DB2777", "#FCE7F1"], ["#2F7FD8", "#E2EEFB"]];
    TSTYLES = TSTYLES.concat(TSTYLES.map(function (c) { return [c[0], "#ffffff", "lines"]; }));
    function curTable() { var r = PG.range(), n = r && r.startContainer; var el = n && (n.nodeType === 1 ? n : n.parentNode); var t = el && el.closest && el.closest("table"); return t && page.contains(t) ? t : null; }
    function curCell() { var r = PG.range(), n = r && r.startContainer; var el = n && (n.nodeType === 1 ? n : n.parentNode); return el && el.closest ? el.closest("td,th") : null; }
    PG.curTable = curTable;
    function tOpts(t) { try { return JSON.parse(t.getAttribute("data-topt") || "{}"); } catch (e) { return {}; } }
    function paintTable(t) {
        var o = tOpts(t), st = TSTYLES[o.style == null ? -1 : o.style], rows = [].slice.call(t.rows);
        rows.forEach(function (tr, ri) {
            [].forEach.call(tr.cells, function (c, ci) {
                c.style.backgroundColor = ""; c.style.color = ""; c.style.fontWeight = ""; c.style.borderColor = ""; c.style.borderTop = "";
                if (!st) return;
                var head = o.header !== false && ri === 0, total = o.total && ri === rows.length - 1, first = o.firstCol && ci === 0, last = o.lastCol && ci === tr.cells.length - 1;
                c.style.borderColor = st[2] === "lines" ? st[0] : mix(st[0], "#ffffff", .7);
                if (head) { c.style.backgroundColor = st[2] === "lines" ? "#ffffff" : st[0]; c.style.color = st[2] === "lines" ? st[0] : "#ffffff"; c.style.fontWeight = "700"; if (st[2] === "lines") c.style.borderBottom = "2px solid " + st[0]; }
                else if (total) { c.style.fontWeight = "700"; c.style.borderTop = "2px solid " + st[0]; }
                else if (o.banded !== false && (ri - (o.header !== false ? 1 : 0)) % 2 === 1) c.style.backgroundColor = st[1];
                if ((first || last) && !head) c.style.fontWeight = "700";
            });
        });
        t.classList.remove("pg-banded");
    }
    function withTable(fn) { var t = curTable(); if (!t) { VK.toast("Click inside a table first.", "info"); return; } var o = tOpts(t); fn(o, t); t.setAttribute("data-topt", JSON.stringify(o)); paintTable(t); changed(); }
    on("pgTableStyle", function (i) { withTable(function (o) { o.style = +i; }); });
    on("pgTableOpt", function (k) { withTable(function (o) { var d = { header: true, banded: true }; o[k] = !(o[k] == null ? !!d[k] : o[k]); }); syncTableOpts(); });
    on("pgTableBorders", function (k) {
        withTable(function (o, t) {
            [].forEach.call(t.querySelectorAll("td,th"), function (c) { c.style.border = k === "none" ? "0" : k === "all" ? "1px solid #9DA2C8" : ""; });
            if (k === "outside") { t.style.border = "2px solid #3B3F5C"; [].forEach.call(t.querySelectorAll("td,th"), function (c) { c.style.border = "0"; }); } else t.style.border = "";
            if (k === "inside") { [].forEach.call(t.querySelectorAll("td,th"), function (c) { c.style.border = "1px solid #C9CCDA"; }); t.style.border = "0"; }
        });
    });
    on("pgCellShade", function (c) { var td = curCell(); if (!td) return; td.style.backgroundColor = c || ""; changed(); });
    on("pgCellAlign", function (a) { var td = curCell(); if (!td) return; var p = a.split("-"); td.style.verticalAlign = p[0]; td.style.textAlign = p[1]; changed(); });
    on("pgMergeRight", function () { var td = curCell(); if (!td) return; var nx = td.nextElementSibling; if (!nx) { VK.toast("There's no cell to the right.", "info"); return; } td.innerHTML += (td.innerText.trim() && nx.innerText.trim() ? " " : "") + nx.innerHTML; td.colSpan = (td.colSpan || 1) + (nx.colSpan || 1); nx.remove(); changed(); });
    on("pgMergeDown", function () {
        var td = curCell(); if (!td) return; var tr = td.parentNode, nxr = tr.nextElementSibling; if (!nxr) { VK.toast("There's no row below.", "info"); return; }
        var idx = [].indexOf.call(tr.cells, td), below = nxr.cells[idx]; if (!below) return; td.innerHTML += (below.innerText.trim() ? "<br>" + below.innerHTML : ""); td.rowSpan = (td.rowSpan || 1) + 1; below.remove(); changed();
    });
    on("pgSplitCell", function () { var td = curCell(); if (!td || (td.colSpan || 1) < 2) { VK.toast("Split works on a merged cell.", "info"); return; } var n = td.colSpan; td.colSpan = 1; for (var i = 1; i < n; i++) td.insertAdjacentHTML("afterend", "<" + td.tagName.toLowerCase() + "><br></" + td.tagName.toLowerCase() + ">"); changed(); });
    on("pgAutofit", function (k) { withTable(function (o, t) { t.style.width = k === "window" ? "100%" : k === "contents" ? "auto" : t.style.width; t.style.tableLayout = k === "fixed" ? "fixed" : ""; if (k === "even") { var n = t.rows[0] ? t.rows[0].cells.length : 1; [].forEach.call(t.rows, function (r) { [].forEach.call(r.cells, function (c) { c.style.width = (100 / n).toFixed(2) + "%"; }); }); } }); });
    on("pgTableSort", function (dir) {
        var t = curTable(), td = curCell(); if (!t || !td) return; var col = [].indexOf.call(td.parentNode.cells, td), o = tOpts(t), body = t.tBodies[0] || t;
        var rows = [].slice.call(t.rows), head = o.header !== false ? rows.shift() : null, tail = o.total ? rows.pop() : null;
        rows.sort(function (a, b) { var x = (a.cells[col] || {}).innerText || "", y = (b.cells[col] || {}).innerText || "", nx = parseFloat(x.replace(/[^\d.\-]/g, "")), ny = parseFloat(y.replace(/[^\d.\-]/g, "")); var r = !isNaN(nx) && !isNaN(ny) ? nx - ny : x.localeCompare(y); return dir === "desc" ? -r : r; });
        rows.forEach(function (r) { (r.parentNode || body).appendChild(r); }); if (tail) tail.parentNode.appendChild(tail);
        paintTable(t); changed(); VK.toast("Sorted by column " + (col + 1) + (dir === "desc" ? ", largest first." : ", smallest first."), "info");
    });
    on("pgRepeatHeader", function () { withTable(function (o, t) { var first = t.rows[0]; if (!first) return; if (t.tHead) { var b = t.tBodies[0] || t.createTBody(); while (t.tHead.rows.length) b.insertBefore(t.tHead.rows[0], b.firstChild); t.deleteTHead(); o.repeat = false; } else { var h = t.createTHead(); h.appendChild(first); o.repeat = true; } }); VK.toast("The first row repeats on every printed page when it's on.", "info"); });
    on("pgTableToText", function () { var t = curTable(); if (!t) return; var html = [].map.call(t.rows, function (r) { return "<p>" + [].map.call(r.cells, function (c) { return esc(c.innerText.trim()); }).join("\t") + "</p>"; }).join(""); t.insertAdjacentHTML("afterend", html); t.remove(); changed(); });
    on("pgTextToTable", function () {
        var r = PG.range(); if (!r || r.collapsed) { VK.toast("Select lines of text with tabs or commas between the parts.", "info"); return; }
        var lines = r.toString().split(/\n+/).filter(function (l) { return l.trim(); }), sep = /\t/.test(lines[0]) ? "\t" : ",";
        var html = "<table class='pg-banded'><tbody>" + lines.map(function (l, i) { return "<tr>" + l.split(sep).map(function (c) { return (i ? "<td>" : "<th>") + esc(c.trim()) + (i ? "</td>" : "</th>"); }).join("") + "</tr>"; }).join("") + "</tbody></table><p><br></p>";
        PG.restore(); document.execCommand("delete"); PG.insertHTML(html);
    });
    on("pgCellMargins", function (k) { withTable(function (o, t) { [].forEach.call(t.querySelectorAll("td,th"), function (c) { c.style.padding = { narrow: "2px 4px", normal: "", wide: "10px 14px" }[k]; }); }); });
    function syncTableOpts() {
        var t = curTable(); if (!t) return; var o = tOpts(t), d = { header: true, banded: true };
        [].forEach.call(document.querySelectorAll('[data-cmd="pgTableOpt"]'), function (b) { var k = b.getAttribute("data-arg"); b.classList.toggle("on", o[k] == null ? !!d[k] : !!o[k]); });
    }

    PG.ctxTabs["shape-format"] = function () { return !!PG.selShape(); };
    PG.ctxTabs["picture-format"] = function () { return !!page.querySelector("img.pg-img-on"); };
    PG.ctxTabs["table-design"] = function () { return !PG.selShape() && !!curTable(); };
    PG.ctxTabs["table-layout"] = function () { return !PG.selShape() && !!curTable(); };
    var ctx0 = PG.onCtx; PG.onCtx = function () { if (ctx0) ctx0(); syncTableOpts(); };

    // ------------------------------------------------------------ export: shapes and icons become pictures in the .docx
    PG.exportPrep = function () {
        var box = document.createElement("div"); box.innerHTML = page.innerHTML;
        var shapes = [].slice.call(box.querySelectorAll(".pg-shape")), jobs = shapes.map(function (s) {
            var o = dataOf(s), t = s.querySelector(".pg-shape-text"); o.text = t ? t.innerText : o.text; var pad = (o.lineW == null ? 1.5 : o.lineW) * 2;
            var svg = o.shape === "textbox" ? "<svg xmlns='http://www.w3.org/2000/svg' width='" + o.w + "' height='" + o.h + "'><rect width='" + o.w + "' height='" + o.h + "' fill='" + (o.fill && o.fill !== "none" && !/^grad/.test(o.fill) ? o.fill : "none") + "' stroke='" + (o.line && o.line !== "none" ? o.line : "none") + "'/>" + K.shapeSvg({ shape: "rect", w: o.w, h: o.h, fill: "none", line: "none", text: o.text, size: (o.size || 14) * 1.33, color: o.color || "#1F2238", bold: o.bold }, true).replace(/^<svg[^>]*>|<\/svg>$/g, "") + "</svg>" : K.shapeSvg(Object.assign({}, o, { size: (o.size || 14) * 1.33 }), true);
            return svgToPng(svg, o.w + pad, o.h + pad).then(function (src) { if (!src) return; var img = document.createElement("img"); img.src = src; img.alt = o.alt || o.text || "Shape"; img.style.width = (o.w + pad) + "px"; if (o.wrap === "left" || o.wrap === "right") img.style.cssFloat = o.wrap; s.replaceWith(img); });
        });
        box.querySelectorAll(".pg-sig").forEach(function (s) { s.outerHTML = "<p>&nbsp;</p><p>X ______________________________</p><p><b>" + esc((s.querySelector("b") || {}).textContent || "") + "</b><br>" + esc((s.querySelector("small") || {}).textContent || "") + "</p>"; });
        return Promise.all(jobs).then(function () { return box.innerHTML; });
    };


    // ------------------------------------------------------------ text box gallery: our own looks, drawn from the document's theme colours
    var TBX = [
        { n: "Plain box", d: "A simple framed box", k: "box" },
        { n: "Ruled quote", d: "A quote between two lines", k: "ruled" },
        { n: "Accent quote", d: "A quote with a coloured bar on the left", k: "accent" },
        { n: "Colour quote", d: "Bold quote on a theme colour", k: "block" },
        { n: "Soft card", d: "A rounded tinted card", k: "card" },
        { n: "Tab card", d: "A card with a thick coloured top", k: "tab" },
        { n: "Dashed note", d: "A note in a dashed outline", k: "dash" },
        { n: "Sticky note", d: "A warm yellow note", k: "sticky" },
        { n: "Side panel, right", d: "A tall panel beside the text", k: "sideR" },
        { n: "Side panel, left", d: "A tall panel on the left", k: "sideL" },
        { n: "Night panel", d: "A dark panel with light text", k: "night" },
        { n: "Bottom band", d: "A wide band across the page", k: "band" }
    ];
    function tbProps(k) {
        var t = theme(), q = "\u201CPut a striking line from your text here to catch the reader's eye.\u201D", side = "Side note\n\nAdd a short list, a fact or a tip that sits beside the main text.";
        var base = { shape: "textbox", w: 260, h: 110, fill: "#ffffff", line: t[0], lineW: 1.5, color: "#1F2238", size: 11, align: "left", wrap: "right", text: "Type here" };
        var m = {
            box: {},
            ruled: { fill: "none", edges: [3, 0, 3, 0], color: t[1], size: 13, align: "center", italic: 1, text: q, w: 300 },
            accent: { fill: t[2], edges: [0, 0, 0, 5], color: t[1], size: 12, italic: 1, text: q, w: 300 },
            block: { fill: t[0], line: "none", color: "#ffffff", size: 13, radius: 10, bold: 1, align: "center", text: q, w: 300 },
            card: { fill: t[2], line: "none", radius: 14, shadow: 1, text: "Card title\nA few words that stand out from the page." , pre: 1 },
            tab: { edges: [8, 1, 1, 1], radius: 4, text: "Heading\nA short note under a coloured tab.", pre: 1 },
            dash: { dash: 1, radius: 8, fill: "#ffffff", text: "Note: type a reminder or tip here." },
            sticky: { fill: "#FFF1A8", line: "none", color: "#4A3B00", shadow: 1, w: 200, h: 170, text: "Don't forget\n\nWrite yourself a reminder.", pre: 1 },
            sideR: { fill: t[2], edges: [0, 0, 0, 4], w: 200, h: 520, text: side, pre: 1, valign: "top" },
            sideL: { fill: t[2], edges: [0, 4, 0, 0], w: 200, h: 520, wrap: "left", text: side, pre: 1, valign: "top" },
            night: { fill: t[1], line: "none", color: "#ffffff", radius: 10, w: 210, h: 520, text: side, pre: 1, valign: "top" },
            band: { fill: t[2], edges: [3, 0, 0, 0], w: 600, h: 90, wrap: "center", align: "center", text: "Add a closing note, a contact line or a call to action here." }
        }[k] || {};
        for (var x in m) base[x] = m[x]; return base;
    }
    function tbPreview(k) {
        var o = tbProps(k), t = theme(), W = 92, H = 118, g = [], i;
        var lines = function (x0, x1, y0, y1) { for (var y = y0; y <= y1; y += 7) g.push("<rect x='" + x0 + "' y='" + y + "' width='" + (x1 - x0) + "' height='2.4' rx='1.2' fill='#C9CCDD'/>"); };
        var r = { box: [40, 16, 42, 26], ruled: [16, 44, 60, 24], accent: [16, 44, 60, 24], block: [16, 44, 60, 24], card: [40, 16, 42, 28], tab: [40, 16, 42, 28], dash: [40, 16, 42, 24], sticky: [48, 14, 36, 34], sideR: [58, 8, 28, 102], sideL: [6, 8, 28, 102], night: [58, 8, 28, 102], band: [8, 92, 76, 18] }[k];
        lines(8, 84, 8, 112);
        var fill = o.fill === "none" ? "#ffffff" : o.fill, stroke = o.line === "none" ? "none" : o.line;
        g.push("<rect x='" + (r[0] - 2) + "' y='" + (r[1] - 2) + "' width='" + (r[2] + 4) + "' height='" + (r[3] + 4) + "' fill='#fff'/>");
        g.push("<rect x='" + r[0] + "' y='" + r[1] + "' width='" + r[2] + "' height='" + r[3] + "' rx='" + (o.radius ? 3 : 0) + "' fill='" + fill + "'" + (o.edges ? "" : " stroke='" + stroke + "' stroke-width='1'" + (o.dash ? " stroke-dasharray='3 2'" : "")) + "/>");
        if (o.edges) { var e = o.edges; if (e[0]) g.push("<rect x='" + r[0] + "' y='" + r[1] + "' width='" + r[2] + "' height='" + Math.min(3, e[0] / 2) + "' fill='" + o.line + "'/>"); if (e[2]) g.push("<rect x='" + r[0] + "' y='" + (r[1] + r[3] - 1.5) + "' width='" + r[2] + "' height='1.5' fill='" + o.line + "'/>"); if (e[3]) g.push("<rect x='" + r[0] + "' y='" + r[1] + "' width='2.5' height='" + r[3] + "' fill='" + o.line + "'/>"); if (e[1]) g.push("<rect x='" + (r[0] + r[2] - 2.5) + "' y='" + r[1] + "' width='2.5' height='" + r[3] + "' fill='" + o.line + "'/>"); if (e[1] === 1) g.push("<rect x='" + r[0] + "' y='" + r[1] + "' width='" + r[2] + "' height='" + r[3] + "' fill='none' stroke='" + o.line + "' stroke-width='.6'/>"); }
        var tc = o.color === "#ffffff" ? "rgba(255,255,255,.85)" : (o.color || "#1F2238");
        for (i = 0; i < (r[3] > 60 ? 9 : 2); i++) g.push("<rect x='" + (r[0] + 4) + "' y='" + (r[1] + 6 + i * 6) + "' width='" + (r[2] - 8 - (i === 0 && r[3] > 60 ? 8 : 0)) + "' height='" + (i === 0 && r[3] > 60 ? 2.8 : 1.8) + "' rx='1' fill='" + tc + "' opacity='" + (i === 0 ? .9 : .55) + "'/>");
        return "<svg viewBox='0 0 " + W + " " + H + "' width='" + W + "' height='" + H + "'><rect width='" + W + "' height='" + H + "' rx='4' fill='#fff' stroke='#DADCE8'/>" + g.join("") + "</svg>";
    }
    function fillTb() { [].forEach.call(document.querySelectorAll("[data-pg-tbgal]"), function (el) { el.innerHTML = TBX.map(function (x) { return "<button type='button' data-cmd='pgTextBoxLook' data-arg='" + x.k + "' title='" + esc(x.n) + " | " + esc(x.d) + "'>" + tbPreview(x.k) + "<span>" + esc(x.n) + "</span></button>"; }).join(""); }); }
    on("pgTextBoxLook", function (k) { var el = newShape(tbProps(k)); focusText(el); });
    on("pgTbRemoveAll", function () {
        var all = page.querySelectorAll(".pg-shape"), tbs = [].filter.call(all, function (s) { return dataOf(s).shape === "textbox"; });
        if (!tbs.length) { VK.toast("There are no text boxes in this document.", "info"); return; }
        PG.confirm("Remove all text boxes", "Remove all " + tbs.length + " text box" + (tbs.length > 1 ? "es" : "") + " and their words? Ctrl+Z brings them back one by one.", "Remove", function () {
            tbs.forEach(function (s) { PG.rememberRemoved(s); s.remove(); }); cur = null; PG.refreshTabs(); placeBar(); changed();
        });
    });
    (function () { var prevOpen = VK.onMenuOpen; VK.onMenuOpen = function (w, p) { if (p && p.querySelector("[data-pg-tbgal]")) fillTb(); if (prevOpen) return prevOpen.apply(this, arguments); }; })();
    fillTb();
    PG.shapeApi = { dataOf: dataOf, render: render, pagePos: pagePos, select: select, place: function () { placeBar(); }, wrapIcon: wrapIcon, WRAPS: WRAPS };
    on("pgShWrap", function (w) { var s = PG.selShape(); if (!s) { VK.toast("Click a text box, shape or picture first.", "info"); return; } var o = dataOf(s); if ((w === "front" || w === "behind") && o.wrap !== "front" && o.wrap !== "behind") { var p = pagePos(s); o.x = p.x; o.y = p.y; } o.wrap = w; render(s, o); changed(); placeBar(); });
    fillMenus(); fillQuick();
    page.querySelectorAll("table[data-topt]").forEach(paintTable);
})();

/* Akshara Pages · equations: a small formula language drawn as real maths (fractions, roots, sums with limits),
   a gallery of well-known formulas, and pick / edit / delete. Our own drawing and names. ES5 only. */
(function () {
    "use strict";
    var PG = window.PG; if (!PG) return;
    var page = PG.page, esc = PG.esc, on = VK.on;
    var GREEK = { alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", theta: "θ", lambda: "λ", mu: "μ", pi: "π", sigma: "σ", Sigma: "Σ", omega: "ω", Omega: "Ω", phi: "φ", epsilon: "ε", inf: "∞", infinity: "∞" };
    var FN = { sin: 1, cos: 1, tan: 1, log: 1, ln: 1, exp: 1, max: 1, min: 1 };
    var BIG = { sum: "∑", prod: "∏", int: "∫" };
    function close(s, i) { var d = 0; for (var j = i; j < s.length; j++) { if (s[j] === "(") d++; else if (s[j] === ")") { d--; if (!d) return j; } } return s.length; }
    function args(t) { var out = [], d = 0, st = 0; for (var j = 0; j < t.length; j++) { var c = t[j]; if (c === "(") d++; else if (c === ")") d--; else if (c === "," && !d) { out.push(t.slice(st, j)); st = j + 1; } } out.push(t.slice(st)); return out.map(function (x) { return x.trim(); }); }
    function sym(t) { return t.replace(/\+-/g, "±").replace(/<=/g, "≤").replace(/>=/g, "≥").replace(/!=/g, "≠").replace(/->/g, "→").replace(/\.\.\./g, "⋯").replace(/\*/g, "·").replace(/-/g, "−").replace(/=/g, " = ").replace(/±/g, " ± ").replace(/(\S)\+(\S)/g, "$1 + $2").replace(/(\w|\))\s?−\s?(\w|\()/g, "$1 − $2"); }
    function group(s, i) { // the part after ^ or _: (…) or one run of letters/digits
        if (s[i] === "(") { var c = close(s, i); return { h: parse(s.slice(i + 1, c)), n: c + 1 }; }
        var m = /^([A-Za-z0-9Ͱ-Ͽ′']+|.)/.exec(s.slice(i)); var w = m ? m[1] : ""; return { h: word(w), n: i + w.length };
    }
    function word(w) { if (GREEK[w]) return GREEK[w]; if (FN[w]) return "<span class='eq-fn'>" + w + "</span>"; return esc(w).replace(/(\d+)/g, "<span class='eq-n'>$1</span>"); }
    function parse(s) {
        var out = "", i = 0, m;
        while (i < s.length) {
            var rest = s.slice(i);
            if ((m = /^(frac|sqrt|binom|sum|prod|int|lim|bar|abs|vec)\(/.exec(rest))) {
                var c = close(s, i + m[1].length), a = args(s.slice(i + m[1].length + 1, c)), k = m[1]; i = c + 1;
                if (k === "frac") out += "<span class='eq-frac'><span class='eq-num'>" + parse(a[0] || "") + "</span><span class='eq-den'>" + parse(a[1] || "") + "</span></span>";
                else if (k === "binom") out += "<span class='eq-par'>(</span><span class='eq-frac eq-binom'><span class='eq-num'>" + parse(a[0] || "") + "</span><span class='eq-den'>" + parse(a[1] || "") + "</span></span><span class='eq-par'>)</span>";
                else if (k === "sqrt") out += "<span class='eq-sqrt'><span class='eq-rad'>√</span><span class='eq-under'>" + parse(a[0] || "") + "</span></span>";
                else if (k === "lim") out += "<span class='eq-op'><span class='eq-fn'>lim</span><span class='eq-dn'>" + parse(a[0] || "") + "</span></span>";
                else if (k === "bar") out += "<span class='eq-bar'>" + parse(a[0] || "") + "</span>";
                else if (k === "abs") out += "|" + parse(a[0] || "") + "|";
                else if (k === "vec") out += "<span class='eq-vec'>" + parse(a[0] || "") + "</span>";
                else out += "<span class='eq-op'>" + (a[1] ? "<span class='eq-up'>" + parse(a[1]) + "</span>" : "") + "<span class='eq-sym'>" + BIG[k] + "</span>" + (a[0] ? "<span class='eq-dn'>" + parse(a[0]) + "</span>" : "") + "</span>";
                continue;
            }
            var ch = s[i];
            if (ch === "^" || ch === "_") { var g = group(s, i + 1); out += ch === "^" ? "<sup>" + g.h + "</sup>" : "<sub>" + g.h + "</sub>"; i = g.n; continue; }
            if ((m = /^[A-Za-z]+/.exec(rest))) { var w = m[0];
                if (GREEK[w] || FN[w]) { out += word(w); i += w.length; continue; }
                out += esc(ch); i++; continue; }
            if ((m = /^\d+(\.\d+)?/.exec(rest))) { out += "<span class='eq-n'>" + m[0] + "</span>"; i += m[0].length; continue; }
            if ((m = /^(\+-|<=|>=|!=|->|\.\.\.)/.exec(rest))) { out += "<span class='eq-o'>" + sym(m[0]).trim() + "</span>"; i += m[0].length; continue; }
            if (/[=+\-<>±×÷→]/.test(ch)) { var un = (ch === "-" || ch === "+") && /^\s*$|[(=±,]\s*$|eq-o'>[^<]*<\/span>(<span class='eq-sp'> <\/span>)*$/.test(out.replace(/<span class='eq-sp'> <\/span>$/, "")) ; out += "<span class='" + (un ? "eq-u" : "eq-o") + "'>" + sym(ch).trim() + "</span>"; i++; continue; }
            if (ch === "*") { out += "·"; i++; continue; }
            if (ch === " ") { out += "<span class='eq-sp'> </span>"; i++; continue; }
            out += esc(ch); i++;
        }
        return out;
    }
    PG.eqHtml = function (src) { return parse(src || ""); };
    function putEq(src) { // inline at the caret (also inside a text box's words), then the caret after it
        var live = window.getSelection(); if (!(live.rangeCount && PG.inDoc(live.anchorNode))) PG.restore(); var r = PG.range();
        var tmp = document.createElement("span"); tmp.innerHTML = eqEl(src); var el = tmp.firstChild, sp = document.createTextNode("\u00A0");
        if (r && PG.inDoc(r.startContainer)) {
            var n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
            if (n === page) { var p = document.createElement("p"); p.appendChild(el); p.appendChild(sp); r.insertNode(p); }
            else { r.deleteContents(); r.insertNode(sp); r.insertNode(el); }
        } else { var p2 = document.createElement("p"); p2.appendChild(el); p2.appendChild(sp); page.appendChild(p2); }
        try { var c = document.createRange(); c.setStartAfter(sp); c.collapse(true); var sl = window.getSelection(); sl.removeAllRanges(); sl.addRange(c); PG.setSaved(c.cloneRange()); } catch (x) { }
        PG.changed(); return el;
    }
    function eqEl(src) { return "<span class='pg-eq' contenteditable='false' data-eq='" + esc(src).replace(/'/g, "&#39;") + "'>" + parse(src) + "</span>"; }

    // well-known formulas (public maths), our own names
    var EQS = [
        ["Area of a circle", "A = pi r^2"],
        ["Right triangle sides", "a^2 + b^2 = c^2"],
        ["Roots of a quadratic", "x = frac(-b +- sqrt(b^2 - 4ac), 2a)"],
        ["Binomial expansion", "(x + a)^n = sum(k=0, n) binom(n, k) x^k a^(n-k)"],
        ["Power series of e", "e^x = 1 + frac(x, 1!) + frac(x^2, 2!) + frac(x^3, 3!) + ..."],
        ["Sum of 1 to n", "sum(i=1, n) i = frac(n(n + 1), 2)"],
        ["Euler's identity", "e^(i pi) + 1 = 0"],
        ["Distance between points", "d = sqrt((x_2 - x_1)^2 + (y_2 - y_1)^2)"],
        ["Slope of a line", "m = frac(y_2 - y_1, x_2 - x_1)"],
        ["Compound interest", "A = P(1 + frac(r, n))^(nt)"],
        ["Sine and cosine", "sin^2 theta + cos^2 theta = 1"],
        ["Average", "bar(x) = frac(1, n) sum(i=1, n) x_i"],
        ["Standard deviation", "sigma = sqrt(frac(1, N) sum(i=1, N) (x_i - mu)^2)"],
        ["Rate of change", "f′(x) = lim(h->0) frac(f(x + h) - f(x), h)"],
        ["Area under a curve", "int(a, b) f(x) dx = F(b) - F(a)"],
        ["Mass and energy", "E = mc^2"],
        ["Wave series", "f(x) = a_0 + sum(n=1, inf) (a_n cos frac(n pi x, L) + b_n sin frac(n pi x, L))"]
    ];
    function fillEq() { [].forEach.call(document.querySelectorAll("[data-pg-eqgal]"), function (el) { el.innerHTML = EQS.map(function (q, i) { return "<button type='button' data-cmd='pgEqInsert' data-arg='" + i + "' title='" + esc(q[0]) + "'><b>" + esc(q[0]) + "</b><span class='pg-eq'>" + parse(q[1]) + "</span></button>"; }).join(""); }); }
    fillEq();

    var editing = null, picked = null;
    function pick(el) { if (picked && picked !== el) picked.classList.remove("on"); picked = el; if (el) el.classList.add("on"); }
    on("pgEqInsert", function (i) { var q = EQS[+i]; if (!q) return; putEq(q[1]); });
    // the dialog: new or edit; live preview with the new drawing
    var box = document.getElementById("eqText"), prev = document.getElementById("eqPreview");
    function preview() { if (prev && box) prev.innerHTML = "<span class='pg-eq'>" + (parse(box.value) || "&nbsp;") + "</span>"; }
    if (box) box.addEventListener("input", function () { setTimeout(preview, 0); });
    var eqb = document.querySelector(".pg-glyphs.eq"); if (eqb) eqb.addEventListener("click", function () { setTimeout(preview, 0); });
    function openDlg(src, el) { editing = el || null; PG.keep(); PG.set("eqText", src || ""); preview(); PG.dialog("eqDialog"); setTimeout(function () { box.focus(); }, 60); }
    on("equation", function () { openDlg("", null); });
    on("equationOk", function () {
        var t = PG.val("eqText"); PG.close("eqDialog"); if (!t) return;
        if (editing && page.contains(editing)) { editing.setAttribute("data-eq", t); editing.innerHTML = parse(t); editing = null; PG.changed(); return; }
        putEq(t);
    });
    function delEq(el) { if (!el) return; if (PG.rememberRemoved) PG.rememberRemoved(el); el.remove(); picked = null; hide(); PG.changed(); VK.toast("Equation removed. Ctrl+Z brings it back.", "info"); }
    on("pgEqEdit", function () { if (!picked || !page.contains(picked)) { VK.toast("Click an equation first.", "info"); return; } openDlg(picked.getAttribute("data-eq") || picked.textContent, picked); });
    on("pgEqDelete", function () { if (!picked || !page.contains(picked)) { VK.toast("Click an equation first.", "info"); return; } delEq(picked); });

    // click picks it, double-click edits, Delete removes, right-click shows a menu
    var menu = document.createElement("div"); menu.className = "pg-shctx vk-no-pdf"; menu.hidden = true;
    menu.innerHTML = "<button type='button' data-a='edit'><i class='fa fa-pencil'></i> Edit equation…</button><button type='button' data-a='copy'><i class='fa fa-files-o'></i> Copy as text</button><hr/><button type='button' data-a='del' class='danger'><i class='fa fa-trash-o'></i> Delete equation</button>";
    document.body.appendChild(menu);
    function hide() { menu.hidden = true; }
    menu.addEventListener("mousedown", function (e) { e.preventDefault(); });
    menu.addEventListener("click", function (e) {
        var b = e.target.closest("[data-a]"); if (!b || !picked) return; var a = b.getAttribute("data-a"); hide();
        if (a === "edit") VK.handlers.pgEqEdit(); else if (a === "del") delEq(picked);
        else if (a === "copy") { try { navigator.clipboard.writeText(picked.getAttribute("data-eq") || picked.textContent); VK.toast("Copied.", "success"); } catch (x) { } }
    });
    page.addEventListener("mousedown", function (e) { var q = e.target.closest && e.target.closest(".pg-eq"); pick(q || null); });
    page.addEventListener("dblclick", function (e) { var q = e.target.closest && e.target.closest(".pg-eq"); if (q) { e.preventDefault(); pick(q); VK.handlers.pgEqEdit(); } });
    page.addEventListener("contextmenu", function (e) {
        var q = e.target.closest && e.target.closest(".pg-eq"); if (!q) return; e.preventDefault(); pick(q);
        menu.hidden = false; menu.style.left = Math.min(e.clientX, innerWidth - menu.offsetWidth - 8) + "px"; menu.style.top = Math.min(e.clientY, innerHeight - menu.offsetHeight - 8) + "px";
    });
    document.addEventListener("mousedown", function (e) { if (!menu.hidden && !menu.contains(e.target)) hide(); }, true);
    document.addEventListener("keydown", function (e) {
        if (!picked || !page.contains(picked) || (e.key !== "Delete" && e.key !== "Backspace")) return;
        if (document.activeElement !== page && !page.contains(document.activeElement)) return;
        var sel = window.getSelection(); if (sel.rangeCount && !sel.isCollapsed) return;
        e.preventDefault(); delEq(picked);
    });
    // older equations (plain spans) become pickable too
    [].forEach.call(page.querySelectorAll(".pg-eq:not([contenteditable])"), function (q) { q.setAttribute("contenteditable", "false"); if (!q.getAttribute("data-eq")) q.setAttribute("data-eq", q.textContent); });
})();

/* Akshara Pages · Borders menu: paragraph and table-cell borders with our own line icons, a pen (style, width,
   colour) and a Borders and shading window. ES5 only. */
(function () {
    "use strict";
    var PG = window.PG; if (!PG) return;
    var page = PG.page, on = VK.on, esc = PG.esc;
    var pen = { style: "solid", w: 1.5, color: "#3B3F5C" };
    try { var sv = JSON.parse(localStorage.getItem("vk-pg-pen") || "null"); if (sv && sv.style) pen = sv; } catch (x) { }
    function line() { return pen.w + "px " + pen.style + " " + pen.color; }
    // own icons: a 3×3 grid, dotted lines for "no line", solid for the ones the item draws
    function icon(k) {
        var on = { bottom: "B", top: "T", left: "L", right: "R", none: "", all: "TBLRHV", outside: "TBLR", inside: "HV", insideH: "H", insideV: "V", diagDown: "D", diagUp: "U" }[k] || "";
        var g = "", dot = "stroke='#9AA0C8' stroke-width='1' stroke-dasharray='1.2 1.6'", sol = "stroke='currentColor' stroke-width='2' stroke-linecap='square'";
        var L = function (x1, y1, x2, y2, c) { return "<line x1='" + x1 + "' y1='" + y1 + "' x2='" + x2 + "' y2='" + y2 + "' " + (on.indexOf(c) >= 0 ? sol : dot) + "/>"; };
        g += L(2, 2, 18, 2, "T") + L(2, 18, 18, 18, "B") + L(2, 2, 2, 18, "L") + L(18, 2, 18, 18, "R") + L(2, 10, 18, 10, "H") + L(10, 2, 10, 18, "V");
        if (on === "D") g += "<line x1='2' y1='2' x2='18' y2='18' " + sol + "/>"; if (on === "U") g += "<line x1='2' y1='18' x2='18' y2='2' " + sol + "/>";
        return "<svg viewBox='0 0 20 20' width='18' height='18' aria-hidden='true'>" + g + "</svg>";
    }
    var ITEMS = [["bottom", "Bottom border"], ["top", "Top border"], ["left", "Left border"], ["right", "Right border"], "-",
        ["none", "No border"], ["all", "All borders"], ["outside", "Outside borders"], ["inside", "Inside borders"], "-",
        ["insideH", "Inside horizontal border"], ["insideV", "Inside vertical border", 1], ["diagDown", "Diagonal down line", 1], ["diagUp", "Diagonal up line", 1]];
    function fill() {
        var inTable = !!cells().length;
        [].forEach.call(document.querySelectorAll("[data-pg-borders]"), function (el) {
            el.innerHTML = "<div class='vk-rmenu-head'>Borders</div>" + ITEMS.map(function (it) {
                if (it === "-") return "<hr/>";
                var off = it[2] && !inTable;
                return "<button type='button' class='vk-rmi pg-bdi' role='menuitem' data-cmd='pgBorder' data-arg='" + it[0] + "'" + (off ? " disabled title='For table cells: click in a table first'" : "") + ">" + icon(it[0]) + "<span>" + it[1] + "</span></button>";
            }).join("") + "<hr/>" +
                "<button type='button' class='vk-rmi pg-bdi' data-cmd='insertHr'><svg viewBox='0 0 20 20' width='18' height='18'><rect x='2' y='3' width='9' height='2' rx='1' fill='#9AA0C8'/><rect x='2' y='9' width='16' height='2.4' rx='1' fill='currentColor'/><rect x='2' y='15' width='12' height='2' rx='1' fill='#9AA0C8'/></svg><span>Horizontal line</span></button>" +
                "<button type='button' class='vk-rmi pg-bdi' data-cmd='pgBorder' data-arg='gold'><svg viewBox='0 0 20 20' width='18' height='18'><rect x='2.5' y='2.5' width='15' height='15' rx='4' fill='none' stroke='#E0A84A' stroke-width='2'/></svg><span>Gold frame</span></button>" +
                "<button type='button' class='vk-rmi pg-bdi' data-cmd='pgGridlines'" + (inTable ? "" : " disabled title='Click in a table first'") + "><svg viewBox='0 0 20 20' width='18' height='18'><path d='M2 2h16v16H2zM2 10h16M10 2v16' fill='none' stroke='#5B9BD5' stroke-width='1' stroke-dasharray='2 1.5'/></svg><span>Show table gridlines</span></button>" +
                "<button type='button' class='vk-rmi pg-bdi' data-cmd='pgBorderDlg'><svg viewBox='0 0 20 20' width='18' height='18'><rect x='2' y='2' width='16' height='16' rx='2' fill='rgba(91,98,214,.18)' stroke='currentColor' stroke-width='1.6'/><path d='M5 14l5-8 5 8' fill='none' stroke='currentColor' stroke-width='1.4'/></svg><span>Borders and shading…</span></button>";
        });
    }
    (function () { var prev = VK.onMenuOpen; VK.onMenuOpen = function (w, p) { if (p && p.querySelector("[data-pg-borders]")) fill(); if (prev) return prev.apply(this, arguments); }; })();
    fill();

    function cells() {
        var r = PG.range(); if (!r || !PG.inDoc(r.startContainer)) return [];
        var n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode, td = n && n.closest && n.closest("td,th");
        if (!td || !page.contains(td)) return [];
        var t = td.closest("table"), list = [].filter.call(t.querySelectorAll("td,th"), function (c) { return c.closest("table") === t && (c.classList.contains("pg-cell-sel") || r.intersectsNode(c)); });
        return list.length ? list : [td];
    }
    function grid(list) { // row/col of each cell, and the bounds
        var t = list[0].closest("table"), pos = [], rb = 1e9, re = -1, cb = 1e9, ce = -1;
        [].forEach.call(t.rows, function (tr, ri) { var ci = 0; [].forEach.call(tr.cells, function (c) { if (list.indexOf(c) >= 0) { var cs = c.colSpan || 1; pos.push({ c: c, r: ri, c0: ci, c1: ci + cs - 1 }); rb = Math.min(rb, ri); re = Math.max(re, ri); cb = Math.min(cb, ci); ce = Math.max(ce, ci + cs - 1); } ci += c.colSpan || 1; }); });
        return { pos: pos, rb: rb, re: re, cb: cb, ce: ce, t: t };
    }
    function side(el, k, val) { var S = { T: "borderTop", B: "borderBottom", L: "borderLeft", R: "borderRight" }[k]; el.style[S] = val; }
    function doCells(kind) {
        var g = grid(cells()), L = line(), none = "none";
        if (kind === "none") g.t.style.borderCollapse = "collapse";
        g.pos.forEach(function (p) {
            var c = p.c, top = p.r === g.rb, bot = p.r === g.re, lef = p.c0 === g.cb, rig = p.c1 === g.ce;
            if (kind === "diagDown" || kind === "diagUp") { var on = c.getAttribute("data-diag") === kind; c.style.backgroundImage = on ? "" : "linear-gradient(" + (kind === "diagDown" ? "to top right" : "to bottom right") + ", transparent calc(50% - " + (pen.w / 2) + "px), " + pen.color + " 50%, transparent calc(50% + " + (pen.w / 2) + "px))"; if (on) c.removeAttribute("data-diag"); else c.setAttribute("data-diag", kind); return; }
            if (kind === "none") { ["T", "B", "L", "R"].forEach(function (k) { side(c, k, none); }); c.style.backgroundImage = ""; c.removeAttribute("data-diag"); return; }
            if (kind === "all") { ["T", "B", "L", "R"].forEach(function (k) { side(c, k, L); }); return; }
            if (kind === "outside" || kind === "top" && top || kind === "bottom" && bot || kind === "left" && lef || kind === "right" && rig) {
                if (kind === "outside") { if (top) side(c, "T", L); if (bot) side(c, "B", L); if (lef) side(c, "L", L); if (rig) side(c, "R", L); }
                else side(c, kind.charAt(0).toUpperCase(), L);
            }
            if (kind === "inside" || kind === "insideH") { if (!bot) side(c, "B", L); if (!top) side(c, "T", L); }
            if (kind === "inside" || kind === "insideV") { if (!rig) side(c, "R", L); if (!lef) side(c, "L", L); }
        });
        PG.changed();
    }
    function doBlocks(kind) {
        var bl = PG.blocks(), L = line(); if (!bl.length) return;
        var has = function (b, S) { return b.style[S] && b.style[S].indexOf("none") < 0 && b.style[S] !== ""; };
        bl.forEach(function (b, i) {
            var first = i === 0, last = i === bl.length - 1;
            if (kind === "none") { b.style.border = ""; b.style.borderRadius = ""; b.style.padding = b.style.backgroundColor ? "4px 8px" : ""; b.style.marginTop = b.style.marginBottom = ""; return; }
            if (kind === "gold") { b.style.border = "2px solid #E8B04B"; b.style.padding = "8px 12px"; b.style.borderRadius = "10px"; return; }
            var pad = function () { b.style.paddingLeft = has(b, "borderLeft") ? "8px" : ""; b.style.paddingRight = has(b, "borderRight") ? "8px" : ""; b.style.paddingTop = has(b, "borderTop") ? "4px" : ""; b.style.paddingBottom = has(b, "borderBottom") ? "4px" : ""; };
            if (kind === "top") { if (first) b.style.borderTop = has(b, "borderTop") ? "" : L; }
            else if (kind === "bottom") { if (last) b.style.borderBottom = has(b, "borderBottom") ? "" : L; }
            else if (kind === "left") b.style.borderLeft = has(bl[0], "borderLeft") && i > 0 || has(b, "borderLeft") && bl.length === 1 ? "" : L;
            else if (kind === "right") b.style.borderRight = has(bl[0], "borderRight") && i > 0 || has(b, "borderRight") && bl.length === 1 ? "" : L;
            else if (kind === "outside" || kind === "all") { b.style.borderLeft = b.style.borderRight = L; b.style.borderTop = first ? L : (kind === "all" ? L : ""); b.style.borderBottom = last ? L : ""; if (bl.length > 1) { b.style.marginTop = first ? "" : "0"; b.style.marginBottom = last ? "" : "0"; } }
            else if (kind === "inside" || kind === "insideH") { if (!last) b.style.borderBottom = L; }
            pad();
        });
        PG.changed();
    }
    on("pgBorder", function (kind) {
        kind = kind || "bottom"; var lv = window.getSelection(); if (!(lv.rangeCount && PG.inDoc(lv.anchorNode))) PG.restore();
        var m = document.querySelector('.vk-rb-main[data-cmd="pgBorder"]'); if (m && kind !== "gold") { m.setAttribute("data-arg", kind); var i = m.querySelector("i,svg"); if (i) { var t = document.createElement("span"); t.innerHTML = icon(kind); i.parentNode.replaceChild(t.firstChild, i); } }
        if (cells().length) doCells(kind); else doBlocks(kind);
    });
    VK.on("border", function (k) { VK.handlers.pgBorder(k === "box" ? "outside" : k); });   // older menus / macros
    on("pgGridlines", function () { var c = cells(); if (!c.length) return; var t = c[0].closest("table"); t.classList.toggle("pg-gridlines"); VK.toast(t.classList.contains("pg-gridlines") ? "Gridlines shown (only on screen)." : "Gridlines hidden.", "info"); });
    on("pgBorderDlg", function () {
        PG.keep();
        var shade = (PG.blocks()[0] || {}).style ? PG.blocks()[0].style.backgroundColor : "";
        var html = "<div class='pg-bdlg'><div class='pg-bdlg-l'>" +
            "<label class='vk-field'>Line style<select id='bdS' class='vk-rsel'>" + [["solid", "Solid"], ["dashed", "Dashed"], ["dotted", "Dotted"], ["double", "Double"]].map(function (o) { return "<option value='" + o[0] + "'" + (pen.style === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label>" +
            "<label class='vk-field'>Width<select id='bdW' class='vk-rsel'>" + [0.75, 1, 1.5, 2.25, 3, 4.5, 6].map(function (w) { return "<option value='" + w + "'" + (pen.w == w ? " selected" : "") + ">" + w + " px</option>"; }).join("") + "</select></label>" +
            "<label class='vk-field'>Colour<input type='color' id='bdC' value='" + pen.color + "'/></label>" +
            "<label class='vk-field'>Shading<input type='color' id='bdF' value='#ffffff'/></label><label class='pg-bdlg-ck'><input type='checkbox' id='bdFon'" + (shade && shade !== "transparent" ? " checked" : "") + "/> Use shading</label></div>" +
            "<div class='pg-bdlg-r'><div class='pg-bdlg-prev' id='bdPrev'><p>Your words look like this inside the border.</p></div>" +
            "<div class='pg-bdlg-set'>" + ["none", "outside", "all", "bottom", "top", "left", "right", "insideH"].map(function (k) { return "<button type='button' data-bd='" + k + "' title='" + k + "'>" + icon(k) + "</button>"; }).join("") + "</div>" +
            "<p class='pg-bs-muted'>Pick a line, then click a setting to put it on the paragraph or the picked table cells.</p></div></div>";
        var body = PG.panel("Borders and shading", "square-o", html, "Done", function () {
            pen = { style: PG.fval("bdS"), w: +PG.fval("bdW"), color: PG.fval("bdC") }; try { localStorage.setItem("vk-pg-pen", JSON.stringify(pen)); } catch (x) { }
            if (PG.fval("bdFon")) { PG.restore(); VK.handlers.shading && VK.handlers.shading(PG.fval("bdF")); }
        }, "640px");
        if (!body) return;
        function prev() { var pv = document.getElementById("bdPrev"); pv.style.border = PG.fval("bdW") + "px " + PG.fval("bdS") + " " + PG.fval("bdC"); pv.style.background = PG.fval("bdFon") ? PG.fval("bdF") : ""; }
        body.addEventListener("input", prev); body.addEventListener("change", prev); prev();
        body.addEventListener("click", function (e) { var b = e.target.closest("[data-bd]"); if (!b) return; pen = { style: PG.fval("bdS"), w: +PG.fval("bdW"), color: PG.fval("bdC") }; try { localStorage.setItem("vk-pg-pen", JSON.stringify(pen)); } catch (x) { } VK.handlers.pgBorder(b.getAttribute("data-bd")); });
    });
})();

/* Akshara Pages · Layout tab picture menus: margins, orientation, size, columns, breaks, line numbers, hyphenation,
   and Arrange (position, wrap, forward/backward, selection pane, align, rotate). Our own drawings. ES5 only. */
(function () {
    "use strict";
    var PG = window.PG; if (!PG || !PG.MARGINS) return;
    var doc = PG.doc, page = PG.page, on = VK.on, esc = PG.esc, A = function () { return PG.shapeApi; };
    var M = PG.MARGINS;
    M.mirrored = [2.54, 2.54, 2.54, 3.18]; M.classic = [2.54, 3.18, 2.54, 3.18];
    if (doc.marginsCustom && doc.marginsCustom.length === 4) M.custom = doc.marginsCustom;
    var P = PG.PAPER;
    var MORE = { Tabloid: [27.94, 43.18], Statement: [13.97, 21.59], B4: [25, 35.3], "B4 (JIS)": [25.7, 36.4], "B5 (JIS)": [18.2, 25.7], "Envelope 10": [10.48, 24.13], "Envelope C5": [16.2, 22.9], "Envelope C4": [22.9, 32.4], "Envelope B5": [17.6, 25], "Index card": [12.7, 20.32], "Photo 10 × 15": [10.16, 15.24] };
    for (var k in MORE) P[k] = MORE[k];
    if (doc.pageCustom && doc.pageCustom.length === 2) P.Custom = doc.pageCustom;
    var blue = "#4A7FD8", ink = "#5B5F86", soft = "#C7CAE0";
    function sheetSvg(w, h, m, extra) { // a page drawing with margin guides
        var W = 34, H = 42, s = Math.min(W / w, H / h) * .92, pw = w * s, ph = h * s, x = (W - pw) / 2, y = (H - ph) / 2, g = "";
        g += "<rect x='" + x + "' y='" + y + "' width='" + pw + "' height='" + ph + "' fill='#fff' stroke='" + ink + "' stroke-width='1'/>";
        if (m) { var t = y + m[0] * s, r = x + pw - m[1] * s, b = y + ph - m[2] * s, l = x + m[3] * s;
            g += "<path d='M" + x + " " + t + "H" + (x + pw) + "M" + x + " " + b + "H" + (x + pw) + "M" + l + " " + y + "V" + (y + ph) + "M" + r + " " + y + "V" + (y + ph) + "' stroke='" + blue + "' stroke-width='.8'/>"; }
        return "<svg viewBox='0 0 34 42' width='34' height='42'>" + g + (extra || "") + "</svg>";
    }
    function lines(x0, x1, y0, y1, step, col) { var g = ""; for (var y = y0; y <= y1; y += step) g += "<rect x='" + x0 + "' y='" + y + "' width='" + (x1 - x0) + "' height='1.4' rx='.7' fill='" + (col || blue) + "'/>"; return g; }
    function colSvg(k) {
        var g = "<rect x='4' y='3' width='26' height='36' fill='#fff' stroke='" + ink + "'/>";
        var sets = { 1: [[7, 27]], 2: [[7, 16], [18, 27]], 3: [[7, 13], [14.5, 20.5], [22, 27]], 4: [[7, 11.5], [12.5, 16.5], [17.5, 21.5], [22.5, 27]], line: [[7, 15.5], [18.5, 27]] }[k];
        sets.forEach(function (c) { g += lines(c[0], c[1], 7, 34, 3.4); });
        if (k === "line") g += "<rect x='16.6' y='7' width='.9' height='28' fill='" + ink + "'/>";
        return "<svg viewBox='0 0 34 42' width='34' height='42'>" + g + "</svg>";
    }
    function item(cmd, arg, svg, title, sub, on, attr) { return "<button type='button' class='vk-rmi pg-psi" + (on ? " on" : "") + "' data-cmd='" + cmd + "'" + (arg != null ? " data-arg='" + esc(String(arg)) + "'" : "") + (attr || "") + "><span class='pg-psi-ic'>" + svg + "</span><span class='pg-psi-t'><b>" + esc(title) + "</b>" + (sub ? "<small>" + sub + "</small>" : "") + "</span></button>"; }
    function cm(v) { return (Math.round(v * 100) / 100) + " cm"; }
    function mtext(m, mir) { return "<i>Top</i> " + cm(m[0]) + " <i>Bottom</i> " + cm(m[2]) + "<br><i>" + (mir ? "Inside" : "Left") + "</i> " + cm(m[3]) + " <i>" + (mir ? "Outside" : "Right") + "</i> " + cm(m[1]); }
    var MNAMES = [["normal", "Normal"], ["narrow", "Narrow"], ["moderate", "Moderate"], ["wide", "Wide"], ["mirrored", "Mirrored"], ["classic", "Classic"], ["none", "Very narrow"]];
    var SIZES = ["Letter", "Tabloid", "Legal", "Statement", "Executive", "A3", "A4", "A5", "B4 (JIS)", "B5 (JIS)", "Envelope 10", "DL", "Envelope C5", "Envelope C4", "Envelope B5", "Index card", "Photo 10 × 15"];
    function svgLines(paths) { return "<svg viewBox='0 0 34 42' width='34' height='42'>" + paths + "</svg>"; }
    var BREAK = {
        page: svgLines("<path d='M6 3h22v14H6z' fill='#fff' stroke='" + ink + "'/><path d='M6 25h22v14H6z' fill='#fff' stroke='" + ink + "'/>" + lines(9, 25, 7, 14, 3.4) + "<path d='M2 21l4-2v4z' fill='" + blue + "'/><path d='M8 21h20' stroke='" + blue + "' stroke-dasharray='2 1.5'/>"),
        column: svgLines("<rect x='5' y='3' width='24' height='36' fill='#fff' stroke='" + ink + "'/>" + lines(8, 15, 7, 34, 3.4) + lines(19, 26, 7, 14, 3.4) + "<rect x='8' y='24' width='7' height='1.8' fill='#E07B39'/><path d='M23 20l3-2v4z' fill='#E07B39'/>"),
        wrap: svgLines("<rect x='5' y='3' width='24' height='36' fill='#fff' stroke='" + ink + "'/><rect x='8' y='13' width='9' height='8' fill='none' stroke='" + ink + "'/>" + lines(8, 26, 7, 10, 3.4) + lines(19, 26, 13, 20, 3.4) + "<path d='M26 22l-3 2 3 2z' fill='#E07B39'/>" + lines(8, 26, 27, 35, 3.4)),
        next: svgLines("<path d='M6 3h22v14H6z' fill='#fff' stroke='" + ink + "'/><path d='M6 25h22v14H6z' fill='#fff' stroke='" + ink + "'/>" + lines(9, 25, 28, 36, 3.4, "#E07B39") + "<path d='M2 21l4-2v4z' fill='" + blue + "'/>"),
        cont: svgLines("<rect x='5' y='3' width='24' height='36' fill='#fff' stroke='" + ink + "'/>" + lines(8, 26, 7, 17, 3.4) + "<path d='M8 21h18' stroke='#E07B39' stroke-dasharray='2 1.5'/>" + lines(8, 26, 25, 35, 3.4, "#E07B39")),
        even: svgLines("<path d='M6 3h22v14H6z' fill='#fff' stroke='" + ink + "'/><path d='M6 25h22v14H6z' fill='#fff' stroke='" + ink + "'/><text x='17' y='13' font-size='8' text-anchor='middle' fill='" + ink + "' font-family='Inter,sans-serif'>2</text><text x='17' y='35' font-size='8' text-anchor='middle' fill='#E07B39' font-family='Inter,sans-serif'>4</text>"),
        odd: svgLines("<path d='M6 3h22v14H6z' fill='#fff' stroke='" + ink + "'/><path d='M6 25h22v14H6z' fill='#fff' stroke='" + ink + "'/><text x='17' y='13' font-size='8' text-anchor='middle' fill='" + ink + "' font-family='Inter,sans-serif'>1</text><text x='17' y='35' font-size='8' text-anchor='middle' fill='#E07B39' font-family='Inter,sans-serif'>3</text>")
    };
    function lnSvg(k) { var g = "<rect x='9' y='3' width='21' height='36' fill='#fff' stroke='" + ink + "'/>" + lines(12, 27, 8, 34, 4.6); if (k !== "none") for (var i = 0; i < 6; i++) g += "<text x='6.5' y='" + (10 + i * 4.6) + "' font-size='4' text-anchor='end' fill='" + (k === "page" && i === 3 ? "#E07B39" : ink) + "' font-family='Inter,sans-serif'>" + (k === "page" && i >= 3 ? i - 2 : i + 1) + "</text>"; if (k === "skip") g += "<rect x='1' y='16' width='7' height='6' fill='#fff'/>"; return svgLines(g); }
    function posSvg(i) { var c = i % 3, r = Math.floor(i / 3), g = "<rect x='5' y='3' width='24' height='36' fill='#fff' stroke='" + ink + "'/>" + lines(8, 26, 6, 36, 3); g += "<rect x='" + (7 + c * 7) + "' y='" + (6 + r * 10.5) + "' width='6' height='8' fill='#5B62D6'/>"; return svgLines(g); }
    function rotSvg(k) { var b = "<rect x='9' y='12' width='16' height='18' rx='2' fill='rgba(91,98,214,.18)' stroke='#5B62D6'/>", a = { r90: "<path d='M27 8a12 12 0 0 1 4 10' fill='none' stroke='#E07B39' stroke-width='1.5'/><path d='M31 18l-2.5-2h5z' fill='#E07B39'/>", l90: "<path d='M7 8a12 12 0 0 0-4 10' fill='none' stroke='#E07B39' stroke-width='1.5'/><path d='M3 18l-2.5-2h5z' fill='#E07B39'/>", h: "<path d='M17 4v34' stroke='#E07B39' stroke-dasharray='2 1.5'/><path d='M6 38h22' stroke='#E07B39'/>", v: "<path d='M3 21h28' stroke='#E07B39' stroke-dasharray='2 1.5'/>" }[k]; return svgLines(b + a); }
    function alSvg(k) { var g = "", s = "#5B62D6"; var L = { left: "<path d='M5 4v34' stroke='" + ink + "'/><rect x='6' y='9' width='18' height='8' fill='" + s + "'/><rect x='6' y='22' width='12' height='8' fill='" + s + "' opacity='.6'/>", center: "<path d='M17 4v34' stroke='" + ink + "'/><rect x='8' y='9' width='18' height='8' fill='" + s + "'/><rect x='11' y='22' width='12' height='8' fill='" + s + "' opacity='.6'/>", right: "<path d='M29 4v34' stroke='" + ink + "'/><rect x='10' y='9' width='18' height='8' fill='" + s + "'/><rect x='16' y='22' width='12' height='8' fill='" + s + "' opacity='.6'/>", top: "<path d='M3 6h28' stroke='" + ink + "'/><rect x='7' y='7' width='8' height='18' fill='" + s + "'/><rect x='19' y='7' width='8' height='12' fill='" + s + "' opacity='.6'/>", middle: "<path d='M3 21h28' stroke='" + ink + "'/><rect x='7' y='12' width='8' height='18' fill='" + s + "'/><rect x='19' y='15' width='8' height='12' fill='" + s + "' opacity='.6'/>", bottom: "<path d='M3 36h28' stroke='" + ink + "'/><rect x='7' y='17' width='8' height='18' fill='" + s + "'/><rect x='19' y='23' width='8' height='12' fill='" + s + "' opacity='.6'/>" }[k]; return svgLines(L); }
    function build(kind) {
        var curM = doc.margins || "normal", h = "";
        if (kind === "margins") {
            var mlist = MNAMES.slice(); if (M.custom) mlist.push(["custom", "Last custom setting"]);
            h = mlist.map(function (x) { var m = M[x[0]]; return item("margins", x[0], sheetSvg(21, 29.7, m), x[1], mtext(m, x[0] === "mirrored"), curM === x[0]); }).join("") + "<hr/>" + item("pgMarginsDlg", null, sheetSvg(21, 29.7, [4, 4, 4, 4], "<path d='M22 30l6-6 2 2-6 6h-2z' fill='#E07B39'/>"), "Custom margins…", "Type your own top, bottom, left and right");
        } else if (kind === "orientation") {
            h = item("orientation", "portrait", sheetSvg(21, 29.7, null, lines(11, 23, 9, 32, 3.4, soft)), "Portrait", "Tall pages", doc.orientation !== "landscape") + item("orientation", "landscape", sheetSvg(29.7, 21, null, lines(6, 28, 13, 28, 3.4, soft)), "Landscape", "Wide pages", doc.orientation === "landscape");
        } else if (kind === "size") {
            var sl = SIZES.slice(); if (P.Custom) sl.push("Custom");
            h = "<div class='pg-psscroll'>" + sl.map(function (n) { var p = P[n]; return item("pageSize", n, sheetSvg(p[0], p[1], null), n === "Custom" ? "Last custom size" : n, cm(p[0]) + " × " + cm(p[1]), (doc.pageSize || "A4") === n); }).join("") + "</div><hr/>" + item("pgSizeDlg", null, sheetSvg(21, 29.7, null, "<path d='M3 40h28M31 2v38' stroke='#E07B39'/>"), "More paper sizes…", "Type a width and height");
        } else if (kind === "columns") {
            var cc = +doc.columns || 1;
            h = [[1, "One"], [2, "Two"], [3, "Three"], [4, "Four"]].map(function (c) { return item("columns", c[0], colSvg(c[0]), c[1], "", cc === c[0] && !doc.colRule); }).join("") + item("pgColsLine", null, colSvg("line"), "Two with a line", "A thin rule between them", cc === 2 && !!doc.colRule) + "<hr/>" + item("pgColsDlg", null, colSvg(3), "More columns…", "Number, gap and line between");
        } else if (kind === "breaks") {
            h = "<div class='vk-rmenu-head'>Page breaks</div>" + item("pageBreak", null, BREAK.page, "Page", "End this page here; the words after it start on the next page") + item("columnBreak", null, BREAK.column, "Column", "The words after it start at the top of the next column") + item("pgBreak", "wrap", BREAK.wrap, "Text wrapping", "Carry on below pictures and boxes, not beside them") +
                "<div class='vk-rmenu-head'>Section breaks</div>" + item("pgBreak", "next", BREAK.next, "Next page", "Start a new part of the document on the next page") + item("pgBreak", "cont", BREAK.cont, "Continuous", "Start a new part on the same page (a marked line)") + item("pgBreak", "even", BREAK.even, "Even page", "Start the new part on the next even-numbered page") + item("pgBreak", "odd", BREAK.odd, "Odd page", "Start the new part on the next odd-numbered page");
        } else if (kind === "lines") {
            var lm = doc.lineNumbers ? (doc.lineNoMode || "cont") : "none";
            h = item("pgLineNo", "none", lnSvg("none"), "None", "", lm === "none") + item("pgLineNo", "cont", lnSvg("cont"), "Continuous", "Count every line of the document", lm === "cont") + item("pgLineNo", "page", lnSvg("page"), "Restart each page", "Start again at 1 after every page break", lm === "page") + "<hr/>" + item("pgLineNo", "skip", lnSvg("skip"), "Skip this paragraph", "Leave the picked paragraphs out of the count") + item("pgLineNoDlg", null, lnSvg("cont"), "Line number options…", "Start at a number of your choice");
        } else if (kind === "hyphen") {
            var hy = doc.hyphen === "auto";
            h = item("pgHyphen", "none", svgLines("<rect x='5' y='3' width='24' height='36' fill='#fff' stroke='" + ink + "'/>" + lines(8, 26, 7, 34, 3.4)), "None", "Words are never split at the line end", !hy) + item("pgHyphen", "auto", svgLines("<rect x='5' y='3' width='24' height='36' fill='#fff' stroke='" + ink + "'/>" + lines(8, 23, 7, 34, 3.4) + "<rect x='24' y='14' width='3' height='1.6' fill='#E07B39'/><rect x='24' y='24' width='3' height='1.6' fill='#E07B39'/>"), "Automatic", "Long words split with a hyphen to keep lines even", hy);
        } else if (kind === "position") {
            var names = ["Top left", "Top centre", "Top right", "Middle left", "Middle centre", "Middle right", "Bottom left", "Bottom centre", "Bottom right"];
            h = "<div class='vk-rmenu-head'>In line with text</div>" + item("pgShWrap", "inline", A() ? A().wrapIcon("inline") : "", "In line", "Moves with the words") + "<div class='vk-rmenu-head'>Fixed on the page, words wrap round it</div><div class='pg-posgrid'>" + names.map(function (n, i) { return "<button type='button' class='vk-rmi' data-cmd='pgPos' data-arg='" + i + "' title='" + n + "'>" + posSvg(i) + "</button>"; }).join("") + "</div>";
        } else if (kind === "wrap") {
            var w = PG.selShape() && A() ? (A().dataOf(PG.selShape()).wrap || "inline") : "";
            h = (A() ? A().WRAPS : []).map(function (x) { return item("pgShWrap", x[0], A().wrapIcon(x[0]), x[1], x[2], w === x[0]); }).join("") + "<hr/>" + item("pgShSize", null, svgLines("<rect x='6' y='8' width='22' height='26' fill='none' stroke='" + ink + "' stroke-dasharray='2 1.5'/><path d='M22 28l6 6M28 28v6h-6' stroke='#E07B39' fill='none'/>"), "Size and position…", "Exact width, height and turn");
        } else if (kind === "align") {
            h = [["left", "Align left"], ["center", "Align centre"], ["right", "Align right"]].map(function (x) { return item("pgAlign", x[0], alSvg(x[0]), x[1], "To the page margins"); }).join("") + "<hr/>" + [["top", "Align top"], ["middle", "Align middle"], ["bottom", "Align bottom"]].map(function (x) { return item("pgAlign", x[0], alSvg(x[0]), x[1], "To the page margins"); }).join("");
        } else if (kind === "rotate") {
            h = item("pgShRotate", "90", rotSvg("r90"), "Turn right 90°", "") + item("pgShRotate", "-90", rotSvg("l90"), "Turn left 90°", "") + item("pgShRotate", "h", rotSvg("h"), "Flip side to side", "") + item("pgShRotate", "v", rotSvg("v"), "Flip upside down", "") + "<hr/>" + item("pgShSize", null, rotSvg("r90"), "More turning options…", "Type an exact angle");
        }
        return h;
    }
    function fill(root) { [].forEach.call((root || document).querySelectorAll("[data-pg-ps]"), function (el) { el.innerHTML = build(el.getAttribute("data-pg-ps")); }); }
    (function () { var prev = VK.onMenuOpen; VK.onMenuOpen = function (w, p) { if (p && p.querySelector("[data-pg-ps]")) fill(p); if (prev) return prev.apply(this, arguments); }; })();
    fill();

    // ---- actions
    function need() { var s = PG.selShape(); if (!s || !A()) { VK.toast("Click a text box, shape or picture first.", "info"); return null; } return s; }
    on("pgMarginsDlg", function () {
        var m = M[doc.margins] || M.normal, f = function (id, l, v) { return "<label class='vk-field'>" + l + " (cm)<input type='number' id='" + id + "' step='0.1' min='0' max='12' value='" + v + "'/></label>"; };
        PG.panel("Custom margins", "columns", "<div class='pg-two'>" + f("mgT", "Top", m[0]) + f("mgB", "Bottom", m[2]) + f("mgL", "Left", m[3]) + f("mgR", "Right", m[1]) + "</div>", "Apply", function () {
            var v = [+PG.fval("mgT"), +PG.fval("mgR"), +PG.fval("mgB"), +PG.fval("mgL")].map(function (x) { return Math.max(0, Math.min(12, isNaN(x) ? 2.54 : x)); });
            M.custom = v; doc.marginsCustom = v; PG.setDoc("margins", "custom");
        }, "460px");
    });
    on("pgSizeDlg", function () {
        var p = P[doc.pageSize] || P.A4;
        PG.panel("Paper size", "file-text-o", "<div class='pg-two'><label class='vk-field'>Width (cm)<input type='number' id='psW' step='0.1' min='5' max='120' value='" + p[0] + "'/></label><label class='vk-field'>Height (cm)<input type='number' id='psH' step='0.1' min='5' max='120' value='" + p[1] + "'/></label></div>", "Apply", function () {
            var v = [Math.max(5, Math.min(120, +PG.fval("psW") || 21)), Math.max(5, Math.min(120, +PG.fval("psH") || 29.7))]; P.Custom = v; doc.pageCustom = v; PG.setDoc("pageSize", "Custom");
        }, "420px");
    });
    function cols() { page.style.columnGap = doc.colGap ? doc.colGap + "cm" : ""; page.style.columnRule = doc.colRule && doc.columns > 1 ? "1px solid #B9BCD6" : ""; page.style.hyphens = doc.hyphen === "auto" ? "auto" : ""; page.style.webkitHyphens = page.style.hyphens; page.classList.toggle("pg-ln-page", doc.lineNoMode === "page"); page.style.counterReset = doc.lineNumbers && doc.lineStart > 1 ? "ln " + (doc.lineStart - 1) : ""; }
    var baseLayout = PG.layout; PG.layout = function () { baseLayout.apply(this, arguments); cols(); };
    var _set = PG.setDoc; PG.setDoc = function (k, v) { _set(k, v); cols(); };
    on("columns", function (v) { doc.colRule = false; PG.setDoc("columns", +v || 1); });
    on("pgColsLine", function () { doc.colRule = true; PG.setDoc("columns", 2); });
    on("pgColsDlg", function () {
        PG.panel("Columns", "th-large", "<div class='pg-two'><label class='vk-field'>Number of columns<input type='number' id='coN' min='1' max='6' value='" + (doc.columns || 1) + "'/></label><label class='vk-field'>Gap between (cm)<input type='number' id='coG' min='0' max='5' step='0.1' value='" + (doc.colGap || 1.27) + "'/></label></div><label class='pg-bdlg-ck'><input type='checkbox' id='coL'" + (doc.colRule ? " checked" : "") + "/> A line between the columns</label>", "Apply", function () {
            doc.colGap = Math.max(0, Math.min(5, +PG.fval("coG") || 0)); doc.colRule = !!PG.fval("coL"); PG.setDoc("columns", Math.max(1, Math.min(6, +PG.fval("coN") || 1)));
        }, "460px");
    });
    on("pgBreak", function (k) {
        if (k === "wrap") { PG.insertHTML("<div class='pg-clear' contenteditable='false' title='Text wrapping break'></div><p><br></p>"); return; }
        var lab = { next: "Section break (next page)", cont: "Section break (same page)", even: "Section break (even page)", odd: "Section break (odd page)" }[k];
        if (k === "cont") PG.insertHTML("<hr class='pg-section' data-sec='cont' title='" + lab + "'><p><br></p>");
        else PG.insertHTML("<hr class='pg-pagebreak pg-section' data-sec='" + k + "' title='" + lab + "'><p><br></p>");
        VK.toast(lab + " added." + (k === "even" || k === "odd" ? " A blank page is added when printing if one is needed." : ""), "info");
    });
    on("pgLineNo", function (k) {
        if (k === "skip") { PG.eachBlock(function (b) { b.classList.toggle("pg-noln"); }); return; }
        if (k === "none") { doc.lineNoMode = ""; PG.setDoc("lineNumbers", false); return; }
        doc.lineNoMode = k; PG.setDoc("lineNumbers", true);
    });
    on("pgLineNoDlg", function () {
        PG.panel("Line numbers", "list-ol", "<label class='vk-field'>Start at<input type='number' id='lnS' min='1' max='9999' value='" + (doc.lineStart || 1) + "'/></label>", "Apply", function () { doc.lineStart = Math.max(1, +PG.fval("lnS") || 1); doc.lineNoMode = doc.lineNoMode || "cont"; PG.setDoc("lineNumbers", true); }, "380px");
    });
    on("pgHyphen", function (k) { PG.setDoc("hyphen", k === "auto" ? "auto" : "none"); });
    on("pgPos", function (i) {
        var s = need(); if (!s) return; var o = A().dataOf(s), m = M[doc.margins] || M.normal, CMp = 96 / 2.54, pw = page.clientWidth, ph = Math.min(page.scrollHeight, PG.pageHeightPx ? PG.pageHeightPx() - (m[0] + m[2]) * CMp : page.scrollHeight);
        var c = i % 3, r = Math.floor(i / 3); o.wrap = "front"; o.x = Math.round(c === 0 ? 0 : c === 1 ? (pw - o.w) / 2 : pw - o.w); o.y = Math.round(r === 0 ? 0 : r === 1 ? (ph - o.h) / 2 : ph - o.h);
        A().render(s, o); PG.changed(); A().place();
    });
    on("pgAlign", function (k) {
        var s = need(); if (!s) return; var o = A().dataOf(s), pw = page.clientWidth, m = M[doc.margins] || M.normal, ph = PG.pageHeightPx ? PG.pageHeightPx() - (m[0] + m[2]) * 96 / 2.54 : page.scrollHeight;
        if (o.wrap !== "front" && o.wrap !== "behind") { var p = A().pagePos(s); o.x = p.x; o.y = p.y; o.wrap = "front"; }
        if (k === "left") o.x = 0; else if (k === "center") o.x = Math.round((pw - o.w) / 2); else if (k === "right") o.x = pw - o.w;
        else if (k === "top") o.y = 0; else if (k === "middle") o.y = Math.round((ph - o.h) / 2); else if (k === "bottom") o.y = Math.round(ph - o.h);
        A().render(s, o); PG.changed(); A().place();
    });
    function zs() { return [].map.call(page.querySelectorAll(".pg-shape"), function (x) { return +(A().dataOf(x).z || 0); }); }
    on("pgArrFwd", function () { var s = need(); if (!s) return; var o = A().dataOf(s); if (o.wrap !== "front" && o.wrap !== "behind") { var p = A().pagePos(s); o.x = p.x; o.y = p.y; o.wrap = "front"; } else if (o.wrap === "behind") o.wrap = "front"; o.z = Math.max.apply(null, zs().concat([0])) + 1; A().render(s, o); s.style.zIndex = 6 + o.z; PG.changed(); A().place(); });
    on("pgArrBack", function () { var s = need(); if (!s) return; var o = A().dataOf(s); if (o.wrap !== "front" && o.wrap !== "behind") { var p = A().pagePos(s); o.x = p.x; o.y = p.y; } o.wrap = o.wrap === "front" && (o.z || 0) > 0 ? "front" : "behind"; o.z = o.wrap === "front" ? 0 : 0; A().render(s, o); PG.changed(); A().place(); });
    // selection pane: every box, shape, picture and equation in the document
    on("pgSelPane", function () {
        function list() {
            var items = [].map.call(page.querySelectorAll(".pg-shape, .pg-page img, .pg-eq"), function (el, i) {
                var o = el.classList.contains("pg-shape") ? A().dataOf(el) : null;
                var name = o ? (o.shape === "textbox" ? (o.wa != null ? "WordArt" : "Text box") : "Shape") + " " + (i + 1) : el.tagName === "IMG" ? "Picture " + (i + 1) : "Equation " + (i + 1);
                var txt = o ? (o.text || "").slice(0, 28) : el.tagName === "IMG" ? (el.alt || "") : (el.getAttribute("data-eq") || "").slice(0, 28);
                return "<div class='pg-selrow' data-i='" + i + "'><button type='button' data-pick='" + i + "'><b>" + esc(name) + "</b><small>" + esc(txt) + "</small></button><button type='button' data-eye='" + i + "' title='Hide or show'><i class='fa fa-" + (el.style.visibility === "hidden" ? "eye-slash" : "eye") + "'></i></button></div>";
            });
            return items.length ? items.join("") : "<p class='pg-bs-muted'>No boxes, shapes, pictures or equations in this document yet.</p>";
        }
        var body = PG.panel("Selection pane", "list-ul", "<div class='pg-selpane' id='selPane'>" + list() + "</div><p class='pg-bs-muted'>Click a name to pick it in the page. The eye hides it on screen and when printing.</p>", "", null, "460px");
        if (!body) return;
        body.addEventListener("click", function (e) {
            var all = page.querySelectorAll(".pg-shape, .pg-page img, .pg-eq"), b = e.target.closest("[data-pick],[data-eye]"); if (!b) return;
            var el = all[+(b.getAttribute("data-pick") || b.getAttribute("data-eye"))]; if (!el) return;
            if (b.hasAttribute("data-eye")) { el.style.visibility = el.style.visibility === "hidden" ? "" : "hidden"; PG.changed(); document.getElementById("selPane").innerHTML = list(); return; }
            el.scrollIntoView({ block: "center", behavior: "smooth" }); if (el.classList.contains("pg-shape")) { A().select(el); A().place(); } else { el.classList.add("pg-flash"); setTimeout(function () { el.classList.remove("pg-flash"); }, 1200); }
        });
    });
    cols();
})();
