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
        el.classList.toggle("shadow", !!o.shadow);
        var inner = "";
        if (o.shape === "textbox") {
            el.style.background = o.fill && o.fill !== "none" ? (/^grad:/.test(o.fill) ? "linear-gradient(135deg," + o.fill.slice(5).replace(":", ",") + ")" : o.fill) : "";
            el.style.border = o.line && o.line !== "none" ? (o.lineW || 1) + "px solid " + o.line : "";
        } else { el.style.background = ""; el.style.border = ""; var svg = K.shapeSvg(o, false); inner = svg.replace("<svg ", "<svg class='pg-shape-svg' style='left:" + (-(o.lineW == null ? 1.5 : o.lineW)) + "px;top:" + (-(o.lineW == null ? 1.5 : o.lineW)) + "px' "); }
        var old = el.querySelector(".pg-shape-text"), txt = old ? old.innerHTML : esc(o.text || "");
        var tcss = "color:" + (o.color || "#1F2238") + ";font-size:" + (o.size || 14) + "pt;text-align:" + (o.align || "center") + ";justify-content:" + ({ top: "flex-start", bottom: "flex-end" }[o.valign] || "center") + ";" + (o.bold ? "font-weight:700;" : "") + (o.italic ? "font-style:italic;" : "") + (o.font ? "font-family:" + o.font + ";" : "");
        var waCss = o.wa != null && WA[o.wa] ? WA[o.wa].css : "";
        el.innerHTML = inner + (K.isLine(o.shape) ? "" : "<span class='pg-shape-text' contenteditable='true' style='" + tcss + "'><span style='" + waCss + "'>" + txt.replace(/^<span[^>]*>|<\/span>$/g, "") + "</span></span>") + "<i class='pg-shape-rs' title='Drag to resize'></i>";
    }
    function newShape(o) {
        o.id = PG.uid("s"); var el = document.createElement("span"); el.className = "pg-shape"; render(el, o);
        PG.restore();
        var r = PG.range(); if (r && PG.inDoc(r.startContainer)) { r.collapse(false); r.insertNode(el); } else page.appendChild(el);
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
        var rs = e.target.closest(".pg-shape-rs"); if (!rs) return;
        e.preventDefault(); var o = dataOf(s), sx = e.clientX, sy = e.clientY, w0 = o.w, h0 = o.h, z = (VK.zoom || 100) / 100, ratio = o.w / o.h;
        function mv(ev) { o.w = Math.max(16, Math.round(w0 + (ev.clientX - sx) / z)); o.h = ev.shiftKey || o.shape === "icon" ? Math.round(o.w / ratio) : Math.max(K.isLine(o.shape) ? 6 : 16, Math.round(h0 + (ev.clientY - sy) / z)); s.style.width = o.w + "px"; s.style.height = o.h + "px"; }
        function up() { document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up); render(s, o); changed(); }
        document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up);
    });
    page.addEventListener("input", function (e) { var s = e.target.closest && e.target.closest(".pg-shape"); if (!s) return; var o = dataOf(s), t = s.querySelector(".pg-shape-text"); if (t) { o.text = t.innerText; s.setAttribute("data-shape", JSON.stringify(o)); } });
    document.addEventListener("keydown", function (e) {
        var s = PG.selShape(); if (!s || e.target.closest && e.target.closest(".pg-shape-text")) return;
        if (e.key === "Delete" || e.key === "Backspace") { if (document.activeElement === page && window.getSelection().isCollapsed) { e.preventDefault(); s.remove(); cur = null; PG.refreshTabs(); changed(); } }
    });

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
    on("pgShDelete", function () { var s = PG.selShape(); if (!s) return; s.remove(); cur = null; PG.refreshTabs(); changed(); });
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
    on("pgChart", function () { chartDialog(null, null); });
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
        try { if (img) chartDialog(JSON.parse(img.getAttribute("data-chart")), img); else if (dg) diagramDialog(JSON.parse(dg.getAttribute("data-diagram")), dg); } catch (x) { }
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

    fillMenus(); fillQuick();
    page.querySelectorAll("table[data-topt]").forEach(paintTable);
})();
