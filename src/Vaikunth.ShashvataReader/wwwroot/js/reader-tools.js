/* Shashwat Reader · the tools on top of reading (reader.js gives them window.RD):
   - Marks: highlight, underline and strike through selected words; pen, marker, line, arrow, box, circle; text boxes,
     today's date and signatures (drawn, typed or uploaded). They live in the file as state.marks, in page units
     (pdf.js points at scale 1, top-left origin), so they stay put at any zoom and on any screen.
   - Download writes the marks, filled form fields and notes into the PDF itself (pdf-lib, loaded on demand).
   - Print, a contents panel from the PDF's own outline, password PDFs, PDF forms, organising pages
     (reorder, turn, delete, merge, split), two-page and one-page reading, full screen, sepia, read aloud,
     and replies on notes. */
(function () {
    "use strict";
    var RD = window.RD; if (!RD) return;
    var lib = window.pdfjsLib;
    var $ = function (id) { return document.getElementById(id); };
    var NS = "http://www.w3.org/2000/svg";
    var pagesEl = $("pages"), viewer = $("viewer");
    var TEXT_TOOLS = { hl: 1, ul: 1, st: 1 }, DRAW_TOOLS = { pen: 1, marker: 1, line: 1, arrow: 1, rect: 1, ellipse: 1, whiteout: 1, redact: 1, field: 1 };
    // pictures you place and move: signatures, stamps, seals and images; boxes you drag out: whiteout, redaction, form field
    var IMG = { sign: 1, stamp: 1, image: 1 }, BOX_TOOLS = { whiteout: 1, redact: 1, field: 1 };
    var SIZES = { thin: [1.2, 11], medium: [2.4, 14], thick: [5, 20] };
    var tool = "select", hlColor = "#F5C518", inkColor = "#1F2147", size = "medium";
    var selId = null, pendingSign = null, undoStack = [];
    try { size = localStorage.getItem("vk-reader-size") || "medium"; inkColor = localStorage.getItem("vk-reader-ink") || inkColor; hlColor = localStorage.getItem("vk-reader-hl") || hlColor; } catch (e) { }

    function st() { return RD.state(); }
    function marks() { var s = st(); if (!s.marks) s.marks = []; return s.marks; }
    function uid() { return "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
    function esc(s) { return RD.esc(s); }
    function num(v) { return Math.round(v * 100) / 100; }
    function typing(e) { var t = e.target; return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); }
    function needPdf() { if (!RD.pdf()) { VK.toast("Open a PDF first."); return false; } return true; }
    function byId(id) { var a = marks(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }

    function addMark(m) {
        m.id = m.id || uid(); m.by = VK.me || ""; m.at = new Date().toISOString();
        marks().push(m); undoStack.push({ add: m.id });
        paint(m.page); RD.changed(); countMarks();
        return m;
    }
    function removeMark(id, quiet) {
        var a = marks();
        for (var i = 0; i < a.length; i++) if (a[i].id === id) {
            var m = a.splice(i, 1)[0];
            if (!quiet) undoStack.push({ restore: [m] });
            if (selId === id) selId = null;
            paint(m.page); RD.changed(); countMarks();
            return m;
        }
        return null;
    }
    function countMarks() {
        var n = marks().length, el = $("statMarks");
        if (!el) { el = document.createElement("span"); el.id = "statMarks"; var after = $("statNotes"); if (after) after.parentNode.insertBefore(el, after.nextSibling); }
        el.innerHTML = n ? "<i class='fa fa-paint-brush'></i> " + n + (n === 1 ? " mark" : " marks") : "";
    }

    // ================= the overlay on each page =================
    function overlay(n) {
        var el = RD.pageEls()[n - 1]; if (!el) return null;
        var svg = el.querySelector("svg.rd-ink");
        if (!svg) { svg = document.createElementNS(NS, "svg"); svg.setAttribute("class", "rd-ink"); svg.setAttribute("data-page", n); el.appendChild(svg); }
        return svg;
    }
    /** The overlay's view box follows the on-screen turn; the marks inside stay in the page's own units. */
    function frame(svg, n) {
        var s = RD.sizes()[n - 1], r = RD.rotation(), W = s.w, H = s.h;
        svg.setAttribute("viewBox", "0 0 " + (r % 180 ? H : W) + " " + (r % 180 ? W : H));
        svg.setAttribute("preserveAspectRatio", "none");
        return r === 90 ? "translate(" + H + " 0) rotate(90)" : r === 180 ? "translate(" + W + " " + H + ") rotate(180)" : r === 270 ? "translate(0 " + W + ") rotate(270)" : "";
    }
    function arrowHead(x1, y1, x2, y2, w) {
        var a = Math.atan2(y2 - y1, x2 - x1), L = 6 + w * 3, s = 0.45;
        return " M" + num(x2 - L * Math.cos(a - s)) + " " + num(y2 - L * Math.sin(a - s)) + " L" + num(x2) + " " + num(y2) + " L" + num(x2 - L * Math.cos(a + s)) + " " + num(y2 - L * Math.sin(a + s));
    }
    /** The lines of a text mark. A paragraph (m.wrap = its width) breaks where the words reach the edge. */
    function textLines(m) {
        var raw = String(m.text || "").split("\n"); if (!m.wrap) return raw;
        measureCtx.font = fontCss(m, m.fs); var out = [];
        raw.forEach(function (l) {
            var line = ""; l.split(/ +/).forEach(function (w) { var t = line ? line + " " + w : w; if (line && measureCtx.measureText(t).width > m.wrap) { out.push(line); line = w; } else line = t; }); out.push(line);
        });
        return out;
    }
    /** The font a text box or an edited line is written in. */
    function fam(m) { return m.font === "serif" ? "Georgia, 'Times New Roman', serif" : m.font === "mono" ? "Consolas, 'Courier New', monospace" : "Inter, Segoe UI, Arial, sans-serif"; }
    function fontCss(m, px) { return (m.italic ? "italic " : "") + (m.bold ? "bold " : "") + px + "px " + fam(m); }
    function markSvg(m, forPrint) {
        var c = esc(m.color || "#1F2147"), id = esc(m.id || ""), w = m.size || 2.4, out = "";
        var cls = "rd-m rd-k-" + m.kind + (m.id && m.id === selId ? " rd-sel" : "");
        switch (m.kind) {
            case "hl":
                return "<g class='" + cls + "' data-id='" + id + "'>" + (m.rects || []).map(function (r) { return "<rect x='" + r[0] + "' y='" + r[1] + "' width='" + r[2] + "' height='" + r[3] + "' rx='" + num(r[3] * 0.12) + "' fill='" + c + "' fill-opacity='.42'/>"; }).join("") + "</g>";
            case "ul": case "st":
                return "<g class='" + cls + "' data-id='" + id + "'>" + (m.rects || []).map(function (r) {
                    var y = m.kind === "ul" ? r[1] + r[3] * 0.94 : r[1] + r[3] * 0.56;
                    return "<rect x='" + r[0] + "' y='" + r[1] + "' width='" + r[2] + "' height='" + r[3] + "' fill='transparent'/><line x1='" + r[0] + "' y1='" + num(y) + "' x2='" + num(r[0] + r[2]) + "' y2='" + num(y) + "' stroke='" + c + "' stroke-width='" + num(Math.max(0.9, r[3] * 0.08)) + "'/>";
                }).join("") + "</g>";
            case "pen": case "marker":
                var d = (m.pts || []).map(function (p, i) { return (i ? "L" : "M") + p[0] + " " + p[1]; }).join(" ");
                if ((m.pts || []).length === 1) d += " l0.01 0";
                return "<path class='" + cls + "' data-id='" + id + "' d='" + d + "' fill='none' stroke='" + c + "' stroke-width='" + (m.kind === "marker" ? w * 5 : w) + "' stroke-linecap='round' stroke-linejoin='round'" + (m.kind === "marker" ? " stroke-opacity='.42'" : "") + "/>";
            case "line": case "arrow":
                return "<path class='" + cls + "' data-id='" + id + "' d='M" + m.x1 + " " + m.y1 + " L" + m.x2 + " " + m.y2 + (m.kind === "arrow" ? arrowHead(m.x1, m.y1, m.x2, m.y2, w) : "") + "' fill='none' stroke='" + c + "' stroke-width='" + w + "' stroke-linecap='round' stroke-linejoin='round'/>";
            case "rect":
                return "<rect class='" + cls + "' data-id='" + id + "' x='" + Math.min(m.x1, m.x2) + "' y='" + Math.min(m.y1, m.y2) + "' width='" + Math.abs(m.x2 - m.x1) + "' height='" + Math.abs(m.y2 - m.y1) + "' rx='2' fill='none' stroke='" + c + "' stroke-width='" + w + "'/>";
            case "ellipse":
                return "<ellipse class='" + cls + "' data-id='" + id + "' cx='" + num((m.x1 + m.x2) / 2) + "' cy='" + num((m.y1 + m.y2) / 2) + "' rx='" + num(Math.abs(m.x2 - m.x1) / 2) + "' ry='" + num(Math.abs(m.y2 - m.y1) / 2) + "' fill='none' stroke='" + c + "' stroke-width='" + w + "'/>";
            case "text": case "date":
                out = "<g class='" + cls + " rd-mv' data-id='" + id + "'><rect class='rd-hit' x='" + num(m.x - 3) + "' y='" + num(m.y - 2) + "' width='" + num(m.w + 6) + "' height='" + num(m.h + 4) + "' rx='3' fill='transparent'/>" +
                    "<text x='" + m.x + "' y='" + m.y + "' font-size='" + m.fs + "' fill='" + c + "' font-family='Inter, Segoe UI, Arial, sans-serif' style='white-space:pre'>";
                textLines(m).forEach(function (l, i) { out += "<tspan x='" + m.x + "' dy='" + (i ? num(m.fs * 1.25) : num(m.fs * 0.9)) + "'>" + esc(l || " ") + "</tspan>"; });
                out += "</text>" + (!forPrint && m.id === selId ? handle(m) : "") + "</g>";
                return out;
            case "whiteout": case "redact": case "field":
                return "<rect class='" + cls + " rd-live-box rd-k-" + m.kind + "' x='" + Math.min(m.x1, m.x2) + "' y='" + Math.min(m.y1, m.y2) + "' width='" + Math.abs(m.x2 - m.x1) + "' height='" + Math.abs(m.y2 - m.y1) + "'/>";
            case "cover":
                out = "<g class='" + cls + " rd-mv' data-id='" + id + "'><rect x='" + m.x + "' y='" + m.y + "' width='" + m.w + "' height='" + m.h + "' fill='" + esc(m.fill || "#ffffff") + "'/>";
                if (m.text) {
                    out += "<text x='" + num(m.x + 1) + "' y='" + m.y + "' font-size='" + m.fs + "' fill='" + c + "' font-family=\"" + fam(m) + "\"" + (m.bold ? " font-weight='bold'" : "") + (m.italic ? " font-style='italic'" : "") + " style='white-space:pre'>";
                    textLines(m).forEach(function (l, i) { out += "<tspan x='" + num(m.x + 1) + "' dy='" + (i ? num(m.fs * (m.lead || 1.2)) : num(m.fs * 0.86)) + "'>" + esc(l || " ") + "</tspan>"; });
                    out += "</text>";
                }
                out += "<rect class='rd-hit' x='" + m.x + "' y='" + m.y + "' width='" + m.w + "' height='" + m.h + "' fill='transparent'/>" + (!forPrint && m.id === selId ? handle(m) : "") + "</g>";
                return out;
            case "redactbox":
                return forPrint ? "" : "<g class='" + cls + " rd-mv' data-id='" + id + "'><rect class='rd-redact' x='" + m.x + "' y='" + m.y + "' width='" + m.w + "' height='" + m.h + "'/>" + (!forPrint && m.id === selId ? handle(m) : "") + "</g>";
            case "fieldbox":
                return forPrint ? "" : "<g class='" + cls + " rd-mv' data-id='" + id + "'><rect class='rd-fieldbox' x='" + m.x + "' y='" + m.y + "' width='" + m.w + "' height='" + m.h + "' rx='2'/>" +
                    "<text class='rd-fieldlabel' x='" + num(m.x + 3) + "' y='" + num(m.y + Math.min(m.h - 2, 9)) + "' font-size='7'>" + esc({ text: "Text", check: "☑", date: "Date", list: "List ▾", sign: "Sign here" }[m.ftype] || "Field") + " · " + esc(m.name || "") + "</text>" + (!forPrint && m.id === selId ? handle(m) : "") + "</g>";
            case "sign": case "stamp": case "image":
                return "<g class='" + cls + " rd-mv' data-id='" + id + "'><image href='" + esc(m.src) + "' x='" + m.x + "' y='" + m.y + "' width='" + m.w + "' height='" + m.h + "' preserveAspectRatio='none'/>" +
                    "<rect class='rd-hit' x='" + m.x + "' y='" + m.y + "' width='" + m.w + "' height='" + m.h + "' fill='transparent'/>" + (!forPrint && m.id === selId ? handle(m) : "") + "</g>";
        }
        return "";
    }
    function handle(m) {
        return "<rect class='rd-selbox' x='" + num(m.x - 4) + "' y='" + num(m.y - 3) + "' width='" + num(m.w + 8) + "' height='" + num(m.h + 6) + "' rx='4' fill='none'/>" +
            "<circle class='rd-hd' data-hd='" + esc(m.id) + "' cx='" + num(m.x + m.w + 4) + "' cy='" + num(m.y + m.h + 3) + "' r='5.5'/>";
    }
    function paint(n) {
        var svg = overlay(n); if (!svg) return;
        var t = frame(svg, n), list = marks().filter(function (m) { return m.page === n; });
        var g = function (l) { return "<g class='rd-g'" + (t ? " transform='" + t + "'" : "") + ">" + l.map(function (m) { return markSvg(m); }).join("") + "</g>"; };
        svg.innerHTML = g(list.filter(function (m) { return m.kind !== "cover"; }));
        // whiteout and edited text sit in their own layer that isn't blended (the marks layer multiplies, which would let text show through white)
        var covers = list.filter(function (m) { return m.kind === "cover"; }), cl = svg.parentNode.querySelector("svg.rd-cover-layer");
        if (!cl && covers.length) { cl = document.createElementNS(NS, "svg"); cl.setAttribute("class", "rd-ink rd-cover-layer"); svg.parentNode.insertBefore(cl, svg); }
        if (cl) { frame(cl, n); cl.innerHTML = g(covers); }
    }
    function paintAll() { RD.pageEls().forEach(function (el, i) { paint(i + 1); }); }
    RD.on("page", function (el, n) { paint(n); });
    RD.on("loaded", function () { countMarks(); });

    /** Screen point → page units on page n. */
    function toPage(n, cx, cy) {
        var svg = overlay(n), g = svg && svg.querySelector(".rd-g"); if (!g) return null;
        var pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy;
        var p = pt.matrixTransform(g.getScreenCTM().inverse());
        return [num(p.x), num(p.y)];
    }
    function pageAt(cx, cy) {
        var els = RD.pageEls();
        for (var i = 0; i < els.length; i++) {
            var r = els[i].getBoundingClientRect();
            if (r.width && cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) return i + 1;
        }
        return 0;
    }

    // ================= picking a tool =================
    function setTool(t, quiet) {
        if (t !== "select" && !needPdf()) return;
        tool = t || "select";
        pagesEl.className = pagesEl.className.replace(/\brd-t-\w+/g, "").trim() + " rd-t-" + tool;
        document.querySelectorAll(".rd-tool").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-arg") === tool && tool !== "select" || (tool === "select" && b.getAttribute("data-arg") === "select")); });
        if (tool !== "select") { selId = null; paintAll(); }
        hideSelBar();
        syncSwatches();
        var hint = { hl: "Select words on the page to highlight them.", ul: "Select words to underline them.", st: "Select words to strike them through.", text: "Click on the page where the text goes.", date: "Click on the page to put today's date.", erase: "Click a mark to remove it.", sign: (pendingSign && pendingSign.hint) || "Click on the page where your signature goes.", edittext: "Click a line of the PDF's own text to change it. Enter keeps it, Esc leaves it as it was.", whiteout: "Drag a box over what you want to hide. Double-click the white box to type new words in it.", redact: "Drag a box over what must be blacked out. Nothing is removed until you press Apply redactions.", field: "Drag a box where the form field goes." }[tool];
        if (hint && !quiet) VK.toast(hint);
    }
    VK.on("tool", function (t) { setTool(tool === t && t !== "select" ? "select" : t); });
    function syncSwatches() {
        var c = TEXT_TOOLS[tool] ? hlColor : inkColor;
        document.querySelectorAll("#markSwatches button").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-arg").toLowerCase() === c.toLowerCase()); });
    }
    VK.on("markColor", function (c) {
        if (!/^#[0-9a-f]{6}$/i.test(c || "")) return;
        if (TEXT_TOOLS[tool]) hlColor = c; else inkColor = c;
        if (tool === "select" && selId) { var m = byId(selId); if (m && !IMG[m.kind]) { m.color = c; paint(m.page); RD.changed(); } }
        try { localStorage.setItem("vk-reader-ink", inkColor); localStorage.setItem("vk-reader-hl", hlColor); } catch (e) { }
        syncSwatches();
    });
    VK.on("markSize", function (v) { if (SIZES[v]) { size = v; try { localStorage.setItem("vk-reader-size", v); } catch (e) { } } });
    (function () { var s = document.querySelector('select[data-cmd="markSize"]'); if (s) s.value = size; })();
    syncSwatches();
    pagesEl.classList.add("rd-t-select");

    // ================= marking selected words =================
    var selBar = $("selBar");
    function selRects() {
        var sel = window.getSelection();
        if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
        var range = sel.getRangeAt(0);
        if (!pagesEl.contains(range.commonAncestorContainer)) return null;
        var byPage = {};
        Array.prototype.forEach.call(range.getClientRects(), function (r) {
            if (r.width < 1.5 || r.height < 2) return;
            var n = pageAt(r.left + r.width / 2, r.top + r.height / 2); if (!n) return;
            var a = toPage(n, r.left, r.top), b = toPage(n, r.right, r.bottom); if (!a || !b) return;
            var x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]);
            (byPage[n] = byPage[n] || []).push([num(x), num(y), num(Math.abs(b[0] - a[0])), num(Math.abs(b[1] - a[1]))]);
        });
        // join pieces on the same line
        Object.keys(byPage).forEach(function (n) {
            var list = byPage[n].sort(function (p, q) { return p[1] - q[1] || p[0] - q[0]; }), out = [];
            list.forEach(function (r) {
                var last = out[out.length - 1];
                if (last && Math.abs(last[1] - r[1]) < Math.max(last[3], r[3]) * 0.5 && r[0] <= last[0] + last[2] + 4) {
                    var x2 = Math.max(last[0] + last[2], r[0] + r[2]), y1 = Math.min(last[1], r[1]), y2 = Math.max(last[1] + last[3], r[1] + r[3]);
                    last[2] = num(x2 - last[0]); last[1] = y1; last[3] = num(y2 - y1);
                } else out.push(r.slice());
            });
            byPage[n] = out;
        });
        return { pages: byPage, text: sel.toString().replace(/\s+/g, " ").trim() };
    }
    function markSelection(kind, color) {
        var s = selRects(); if (!s) return false;
        Object.keys(s.pages).forEach(function (n) {
            addMark({ page: +n, kind: kind, color: color || (kind === "hl" ? hlColor : (kind === "st" ? "#C0392B" : inkColor === "#1F2147" ? "#2B6CD9" : inkColor)), rects: s.pages[n], text: s.text.slice(0, 500) });
        });
        window.getSelection().removeAllRanges();
        hideSelBar();
        return true;
    }
    function hideSelBar() { if (selBar) selBar.hidden = true; }
    document.addEventListener("mouseup", function (e) {
        if (!RD.pdf() || (selBar && selBar.contains(e.target))) return;
        setTimeout(function () {
            if (TEXT_TOOLS[tool]) { markSelection(tool); return; }
            var s = window.getSelection();
            if (tool !== "select" || !s || s.isCollapsed || !s.rangeCount || !pagesEl.contains(s.getRangeAt(0).commonAncestorContainer)) { hideSelBar(); return; }
            var rs = s.getRangeAt(0).getClientRects(), r = rs[rs.length - 1]; if (!r) return;
            selBar.hidden = false;
            var bw = selBar.offsetWidth, x = Math.max(8, Math.min(innerWidth - bw - 8, r.left + r.width / 2 - bw / 2)), y = r.bottom + 10;
            if (y + 50 > innerHeight) y = rs[0].top - 52;
            selBar.style.left = x + "px"; selBar.style.top = y + "px";
        }, 10);
    });
    viewer.addEventListener("scroll", hideSelBar);
    if (selBar) selBar.addEventListener("mousedown", function (e) { e.preventDefault(); });
    if (selBar) selBar.addEventListener("click", function (e) {
        var b = e.target.closest("button"); if (!b) return;
        var c = b.getAttribute("data-sel-color"), k = b.getAttribute("data-sel");
        if (c) { hlColor = c; markSelection("hl", c); syncSwatches(); return; }
        if (k === "hl" || k === "ul" || k === "st") { markSelection(k); return; }
        var text = window.getSelection().toString().replace(/\s+/g, " ").trim();
        if (k === "copy") { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { VK.toast("Copied."); }, function () { document.execCommand("copy"); }); hideSelBar(); return; }
        if (k === "note") {
            markSelection("hl");
            if (VK.handlers.addNote) VK.handlers.addNote();
            var t = $("noteText"); if (t) { t.value = "“" + text.slice(0, 300) + "”\n"; t.setSelectionRange(t.value.length, t.value.length); }
        }
    });

    // ================= drawing =================
    var drag = null;
    pagesEl.addEventListener("pointerdown", function (e) {
        if (e.button !== 0) return;
        var hd = e.target.closest && e.target.closest(".rd-hd");
        var mv = e.target.closest && e.target.closest(".rd-mv");
        var n = pageAt(e.clientX, e.clientY); if (!n) return;
        var p = toPage(n, e.clientX, e.clientY); if (!p) return;
        if (tool === "erase") {
            var hit = e.target.closest && e.target.closest(".rd-m");
            if (hit) { removeMark(hit.getAttribute("data-id")); }
            drag = { erase: true }; e.preventDefault(); return;
        }
        if (tool === "select") {
            if (hd || mv) {
                var m = byId((hd || mv).getAttribute(hd ? "data-hd" : "data-id")); if (!m) return;
                e.preventDefault(); window.getSelection().removeAllRanges();
                if (selId !== m.id) { selId = m.id; paintAll(); }
                drag = { mode: hd ? "size" : "move", m: m, n: n, p0: p, x: m.x, y: m.y, w: m.w, h: m.h, fs: m.fs, moved: false };
                overlay(n).setPointerCapture(e.pointerId);
            } else if (selId) { selId = null; paintAll(); }
            return;
        }
        if (DRAW_TOOLS[tool]) {
            e.preventDefault();
            var sz = SIZES[size][0];
            var m2 = tool === "pen" || tool === "marker" ? { page: n, kind: tool, color: inkColor, size: sz, pts: [p] } : { page: n, kind: tool, color: inkColor, size: sz, x1: p[0], y1: p[1], x2: p[0], y2: p[1] };
            drag = { draw: m2, n: n };
            var svg = overlay(n); svg.setPointerCapture(e.pointerId);
            var g = svg.querySelector(".rd-g"); var tmp = document.createElementNS(NS, "g"); tmp.setAttribute("class", "rd-live"); g.appendChild(tmp); drag.live = tmp;
            return;
        }
        if (tool === "text" || tool === "date") { e.preventDefault(); placeText(n, p, e); return; }
        if (tool === "sign" && pendingSign) {
            e.preventDefault();
            var ps = pendingSign, w = ps.w || 150, h = num(w / ps.ratio), maxH = ps.maxH || 80;
            if (h > maxH) { h = maxH; w = num(h * ps.ratio); }
            var sm = addMark({ page: n, kind: ps.kind || "sign", src: ps.src, label: ps.label, x: num(p[0] - w / 2), y: num(p[1] - h / 2), w: w, h: h });
            selId = sm.id; paint(n);
            if (!ps.again) { pendingSign = null; setTool("select"); }
            VK.toast(ps.done || "Signed. Drag it to move, pull the round corner to size it, Delete to remove.");
            if (ps.after) ps.after(sm);
        }
    });
    document.addEventListener("pointermove", function (e) {
        if (!drag) return;
        if (drag.erase) { if (e.buttons !== 1) { drag = null; return; } var el = document.elementFromPoint(e.clientX, e.clientY), hit = el && el.closest && el.closest(".rd-m"); if (hit) removeMark(hit.getAttribute("data-id")); return; }
        var p = toPage(drag.n, e.clientX, e.clientY); if (!p) return;
        if (drag.draw) {
            var m = drag.draw;
            if (m.pts) { var l = m.pts[m.pts.length - 1]; if (Math.abs(l[0] - p[0]) + Math.abs(l[1] - p[1]) > 0.8) m.pts.push(p); }
            else {
                m.x2 = p[0]; m.y2 = p[1];
                if (e.shiftKey && (m.kind === "line" || m.kind === "arrow")) { if (Math.abs(m.x2 - m.x1) > Math.abs(m.y2 - m.y1)) m.y2 = m.y1; else m.x2 = m.x1; }
                if (e.shiftKey && (m.kind === "rect" || m.kind === "ellipse")) { var d = Math.max(Math.abs(m.x2 - m.x1), Math.abs(m.y2 - m.y1)); m.x2 = m.x1 + d * Math.sign(m.x2 - m.x1 || 1); m.y2 = m.y1 + d * Math.sign(m.y2 - m.y1 || 1); }
            }
            drag.live.innerHTML = markSvg(m);
            return;
        }
        var dx = p[0] - drag.p0[0], dy = p[1] - drag.p0[1], mm = drag.m;
        if (Math.abs(dx) + Math.abs(dy) > 0.5) drag.moved = true;
        if (drag.mode === "move") { mm.x = num(drag.x + dx); mm.y = num(drag.y + dy); }
        else if (IMG[mm.kind]) { var nw = Math.max(16, drag.w + dx); mm.w = num(nw); mm.h = num(nw * drag.h / drag.w); }
        else if (mm.kind === "cover" || mm.kind === "redactbox" || mm.kind === "fieldbox") { mm.w = num(Math.max(4, drag.w + dx)); mm.h = num(Math.max(4, drag.h + dy)); }
        else { var k = Math.max(0.4, (drag.w + dx) / drag.w); mm.fs = num(Math.max(6, drag.fs * k)); measure(mm); }
        paint(drag.n);
    });
    document.addEventListener("pointerup", function () {
        if (!drag) return;
        var d = drag; drag = null;
        if (d.draw) {
            var m = d.draw; if (d.live) d.live.remove();
            var tiny = m.pts ? m.pts.length < 2 && tool !== "pen" : Math.abs(m.x2 - m.x1) + Math.abs(m.y2 - m.y1) < 3;
            if (!tiny && BOX_TOOLS[m.kind]) {
                var bx = { page: m.page, x: num(Math.min(m.x1, m.x2)), y: num(Math.min(m.y1, m.y2)), w: num(Math.abs(m.x2 - m.x1)), h: num(Math.abs(m.y2 - m.y1)) };
                var fin = RD.tools.finishBox[m.kind];
                if (fin) fin(bx);
                return;
            }
            if (!tiny) addMark(m);
            return;
        }
        if (d.m && d.moved) { undoStack.push({ move: d.m.id, from: { x: d.x, y: d.y, w: d.w, h: d.h, fs: d.fs } }); RD.changed(); }
    });
    pagesEl.addEventListener("dblclick", function (e) {
        var mv = e.target.closest && e.target.closest(".rd-mv"); if (!mv || tool !== "select") return;
        var m = byId(mv.getAttribute("data-id")); if (!m || (m.kind !== "text" && m.kind !== "cover")) return;
        var r = mv.getBoundingClientRect();
        editText(m.page, m, r.left, r.top);
    });

    // text boxes and the date
    var measureCtx = document.createElement("canvas").getContext("2d");
    function measure(m) {
        measureCtx.font = fontCss(m, m.fs);
        if (m.kind === "cover") {
            var tall = function () { return m.fs * (1.12 + (m.lead || 1.2) * (textLines(m).length - 1)); };
            if (m.wrap && m.room) { m.fs = m.fs0; while (tall() > m.room && m.fs > m.fs0 * 0.8) m.fs = num(m.fs - 0.2); m.over = tall() > m.room + 1; measureCtx.font = fontCss(m, m.fs); }   // a longer paragraph gets a little smaller before it runs into what is below
            var cw = 0; textLines(m).forEach(function (l) { cw = Math.max(cw, measureCtx.measureText(l).width); });
            m.w = num(Math.max(m.w0 || m.w || 8, cw + 3)); m.h = num(Math.max(m.h0 || m.h || 8, tall()));
            return m;
        }
        var w = 0; textLines(m).forEach(function (l) { w = Math.max(w, measureCtx.measureText(l).width); });
        m.w = num(Math.max(8, w)); m.h = num(m.fs * (0.9 + 1.25 * (textLines(m).length - 1) + 0.3));
        return m;
    }
    function placeText(n, p, e) {
        var fs = SIZES[size][1];
        if (tool === "date") {
            var m = addMark(measure({ page: n, kind: "date", color: inkColor, fs: fs, x: p[0], y: num(p[1] - fs / 2), text: new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) }));
            selId = m.id; paint(n); setTool("select");
            return;
        }
        editText(n, { page: n, kind: "text", color: inkColor, fs: fs, x: p[0], y: num(p[1] - fs / 2), text: "" }, e.clientX, e.clientY - fs * RD.scale() / 2);
    }
    function editText(n, m, cx, cy) {
        var el = RD.pageEls()[n - 1], pr = el.getBoundingClientRect();
        var ta = document.createElement("textarea");
        ta.className = "rd-text-edit"; ta.value = m.text || ""; ta.rows = Math.max(1, textLines(m).length);
        ta.style.left = (cx - pr.left) + "px"; ta.style.top = (cy - pr.top) + "px";
        ta.style.fontSize = (m.fs * RD.scale()) + "px"; ta.style.color = m.color; ta.style.fontFamily = fam(m); ta.style.fontWeight = m.bold ? "bold" : ""; ta.style.fontStyle = m.italic ? "italic" : "";
        if (m.kind === "cover") { ta.classList.add("rd-cover-edit"); ta.style.background = m.fill || "#fff"; ta.style.minWidth = (m.w * RD.scale()) + "px"; ta.style.lineHeight = String(m.lead || 1.2); }
        if (m.wrap) { ta.classList.add("rd-para-edit"); ta.style.width = (m.wrap * RD.scale() + 4) + "px"; }
        ta.placeholder = "Type here";
        el.appendChild(ta);
        var wasNew = !m.id; if (!wasNew) { m._hidden = true; var old = m.text; m.text = ""; paint(n); m.text = old; }
        var grow = function () { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + "px"; if (m.wrap) return; ta.style.width = "auto"; ta.style.width = Math.max(120, ta.scrollWidth + 4) + "px"; };
        ta.addEventListener("input", grow); grow();
        setTimeout(function () { ta.focus(); }, 20);
        var done = false;
        function finish(keep) {
            if (done) return; done = true;
            var v = ta.value.replace(/\s+$/, ""); ta.remove();
            if (wasNew) { if (keep && (v || m.kind === "cover") && !(m.kind === "cover" && v === m.orig)) { m.text = v; var nm = addMark(measure(m)); selId = nm.id; paint(n); } else if (m.kind === "cover") VK.toast("Nothing changed."); }
            else if (keep && v) { m.text = v; measure(m); paint(n); RD.changed(); }
            else if (keep && !v && m.kind === "cover") { m.text = ""; paint(n); RD.changed(); }
            else if (keep && !v) removeMark(m.id);
            else paint(n);
            if (m.wrap && m.over) VK.toast("The new text is longer than its place and runs into what is below. Make it shorter, or drag it to a free spot.", "warning");
            if (tool === "text") setTool("select");
        }
        if (m.kind === "cover") ta.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey && !m.wrap && textLines(m).length < 2 && !/\n/.test(ta.value)) { e.preventDefault(); finish(true); } });
        ta.addEventListener("blur", function () { finish(true); });
        ta.addEventListener("keydown", function (e) {
            e.stopPropagation();
            if (e.key === "Escape") { e.preventDefault(); finish(!wasNew); }
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); finish(true); }
        });
    }

    // undo, delete, clear
    function undo() {
        var u = undoStack.pop(); if (!u) { VK.toast("Nothing to undo."); return; }
        if (u.add) removeMark(u.add, true);
        else if (u.restore) { u.restore.forEach(function (m) { marks().push(m); }); var pg = {}; u.restore.forEach(function (m) { pg[m.page] = 1; }); Object.keys(pg).forEach(function (n) { paint(+n); }); RD.changed(); countMarks(); }
        else if (u.move) { var m = byId(u.move); if (m) { for (var k in u.from) if (u.from[k] != null) m[k] = u.from[k]; paint(m.page); RD.changed(); } }
        else if (u.pages) { st().marks = u.pages.marks; st().notes = u.pages.notes; st().bookmarks = u.pages.bookmarks; st().forms = u.pages.forms; (u.pages.bytes ? RD.replacePdf(u.pages.bytes) : RD.useVersion(u.pages.v, u.pages.size)).then(function () { VK.toast("Pages put back."); }, function (e) { VK.toast("Couldn't put the pages back: " + (e && e.message || e)); }); }
    }
    VK.on("markUndo", undo);
    VK.on("markClearPage", function () {
        if (!needPdf()) return;
        var n = RD.cur(), gone = marks().filter(function (m) { return m.page === n; });
        if (!gone.length) { VK.toast("There are no marks on page " + n + "."); return; }
        st().marks = marks().filter(function (m) { return m.page !== n; });
        undoStack.push({ restore: gone }); paint(n); RD.changed(); countMarks();
        VK.toast(gone.length + (gone.length === 1 ? " mark" : " marks") + " removed from page " + n + ". Undo (Ctrl+Z) brings them back.");
    });
    document.addEventListener("keydown", function (e) {
        if (typing(e) || !RD.pdf()) return;
        if (e.target.closest && e.target.closest(".annotationLayer, dialog")) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); return; }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") { e.preventDefault(); openPrint(); return; }
        if ((e.key === "Delete" || e.key === "Backspace") && selId) { e.preventDefault(); removeMark(selId); return; }
        if (e.key === "Escape") { if (tool !== "select") setTool("select"); else if (selId) { selId = null; paintAll(); } hideSelBar(); }
    });

    // ================= signature =================
    var signDlg = $("signDialog"), pad = $("signPad"), padCtx = pad && pad.getContext("2d"), padInk = false, signTab = "draw", typedFont = 0, upload = null, savedPick = null;
    var FONTS = ["'Segoe Script', 'Brush Script MT', 'Lucida Handwriting', cursive", "'Lucida Handwriting', 'Apple Chancery', cursive", "'Brush Script MT', 'Segoe Script', cursive", "Georgia, 'Times New Roman', serif"];
    function savedSigns() { try { return JSON.parse(localStorage.getItem("vk-signatures") || "[]"); } catch (e) { return []; } }
    function clearPad() { padCtx.clearRect(0, 0, pad.width, pad.height); padInk = false; }
    function signTabTo(t) {
        signTab = t;
        signDlg.querySelectorAll("[data-sign-tab]").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-sign-tab") === t); });
        signDlg.querySelectorAll("[data-sign-pane]").forEach(function (p) { p.hidden = p.getAttribute("data-sign-pane") !== t; });
        if (t === "type") drawFonts();
        if (t === "saved") drawSaved();
    }
    function drawFonts() {
        var name = $("signName").value.trim() || VK.me || "Your name";
        $("signFonts").innerHTML = FONTS.map(function (f, i) { return "<button type='button' class='" + (i === typedFont ? "on" : "") + "' data-font='" + i + "' style=\"font-family:" + f.replace(/"/g, "") + "\">" + esc(name) + "</button>"; }).join("");
    }
    function drawSaved() {
        var list = savedSigns();
        $("signSaved").innerHTML = list.length ? list.map(function (s, i) { return "<button type='button' class='" + (savedPick === i ? "on" : "") + "' data-saved='" + i + "'><img src='" + esc(s.src) + "' alt='Saved signature " + (i + 1) + "'/><span class='rd-x' data-saved-del='" + i + "' title='Forget this one'><i class='fa fa-times'></i></span></button>"; }).join("")
            : "<p class='rd-side-empty'><i class='fa fa-star-o'></i>No saved signatures on this computer yet. Draw, type or upload one, with Remember ticked.</p>";
    }
    if (signDlg) {
        signDlg.addEventListener("click", function (e) {
            var b = e.target.closest("[data-sign-tab]"); if (b) { signTabTo(b.getAttribute("data-sign-tab")); return; }
            var f = e.target.closest("[data-font]"); if (f) { typedFont = +f.getAttribute("data-font"); drawFonts(); return; }
            var del = e.target.closest("[data-saved-del]");
            if (del) { e.stopPropagation(); var l = savedSigns(); l.splice(+del.getAttribute("data-saved-del"), 1); try { localStorage.setItem("vk-signatures", JSON.stringify(l)); } catch (x) { } savedPick = null; drawSaved(); return; }
            var sv = e.target.closest("[data-saved]"); if (sv) { savedPick = +sv.getAttribute("data-saved"); drawSaved(); }
        });
        $("signName").addEventListener("input", drawFonts);
        $("signClear").addEventListener("click", clearPad);
        var last = null;
        var at = function (e) { var r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height]; };
        pad.addEventListener("pointerdown", function (e) { pad.setPointerCapture(e.pointerId); last = at(e); padCtx.beginPath(); padCtx.arc(last[0], last[1], 2.4, 0, 7); padCtx.fillStyle = "#16205E"; padCtx.fill(); padInk = true; });
        pad.addEventListener("pointermove", function (e) {
            if (!last) return; var p = at(e);
            padCtx.strokeStyle = "#16205E"; padCtx.lineWidth = 4.8 * (e.pressure && e.pointerType === "pen" ? 0.5 + e.pressure : 1); padCtx.lineCap = "round"; padCtx.lineJoin = "round";
            padCtx.beginPath(); padCtx.moveTo(last[0], last[1]); padCtx.lineTo(p[0], p[1]); padCtx.stroke(); last = p;
        });
        pad.addEventListener("pointerup", function () { last = null; });
        $("signFile").addEventListener("change", function () {
            var file = this.files[0]; if (!file) return;
            var img = new Image(); img.onload = function () {
                var c = document.createElement("canvas"), k = Math.min(1, 1200 / img.width); c.width = img.width * k; c.height = img.height * k;
                var x = c.getContext("2d"); x.drawImage(img, 0, 0, c.width, c.height);
                var d = x.getImageData(0, 0, c.width, c.height), a = d.data;
                for (var i = 0; i < a.length; i += 4) { var l = (a[i] + a[i + 1] + a[i + 2]) / 3; if (l > 215) a[i + 3] = 0; else if (l > 170) a[i + 3] = Math.round(a[i + 3] * (215 - l) / 45); }
                x.putImageData(d, 0, 0); upload = c;
                var pv = $("signUpPrev"); pv.src = c.toDataURL("image/png"); pv.hidden = false;
                URL.revokeObjectURL(img.src);
            };
            img.src = URL.createObjectURL(file);
        });
        signDlg.addEventListener("close", function () { $("signFile").value = ""; });
    }
    /** Cut a canvas down to its ink, with a little room. */
    function trim(c) {
        var x = c.getContext("2d"), d = x.getImageData(0, 0, c.width, c.height).data, x1 = c.width, y1 = c.height, x2 = -1, y2 = -1;
        for (var y = 0; y < c.height; y++) for (var i = 0; i < c.width; i++) if (d[(y * c.width + i) * 4 + 3] > 20) { if (i < x1) x1 = i; if (i > x2) x2 = i; if (y < y1) y1 = y; if (y > y2) y2 = y; }
        if (x2 < 0) return null;
        var pad2 = 8; x1 = Math.max(0, x1 - pad2); y1 = Math.max(0, y1 - pad2); x2 = Math.min(c.width - 1, x2 + pad2); y2 = Math.min(c.height - 1, y2 + pad2);
        var o = document.createElement("canvas"); o.width = x2 - x1 + 1; o.height = y2 - y1 + 1;
        o.getContext("2d").drawImage(c, x1, y1, o.width, o.height, 0, 0, o.width, o.height);
        return { src: o.toDataURL("image/png"), ratio: o.width / o.height };
    }
    VK.on("signature", function () {
        if (!needPdf()) return;
        clearPad(); savedPick = null; upload = null; $("signUpPrev").hidden = true;
        if (!$("signName").value) $("signName").value = VK.me || "";
        signTabTo(savedSigns().length ? "saved" : "draw");
        signDlg.showModal();
    });
    VK.on("signUse", function () {
        var out = null;
        if (signTab === "draw") { if (!padInk) { VK.toast("Sign in the box first."); return; } out = trim(pad); }
        else if (signTab === "type") {
            var name = $("signName").value.trim(); if (!name) { VK.toast("Type your name first."); return; }
            var c = document.createElement("canvas"); c.width = 1400; c.height = 300; var x = c.getContext("2d");
            x.fillStyle = "#16205E"; x.textBaseline = "middle"; x.font = "italic 130px " + FONTS[typedFont];
            var w = x.measureText(name).width; if (w > 1360) { x.font = "italic " + Math.floor(130 * 1360 / w) + "px " + FONTS[typedFont]; }
            x.fillText(name, 20, 150); out = trim(c);
        }
        else if (signTab === "upload") { if (!upload) { VK.toast("Pick a picture first."); return; } out = trim(upload); }
        else { var l = savedSigns(); if (savedPick == null || !l[savedPick]) { VK.toast("Pick one of your saved signatures."); return; } out = l[savedPick]; }
        if (!out) { VK.toast("That signature is empty."); return; }
        if ($("signKeep").checked && signTab !== "saved") {
            var list = savedSigns().filter(function (s) { return s.src !== out.src; }); list.unshift(out);
            try { localStorage.setItem("vk-signatures", JSON.stringify(list.slice(0, 4))); } catch (e) { }
        }
        pendingSign = out;
        VK.closeDialog(signDlg);
        setTool("sign");
    });

    // ================= forms and links (pdf.js annotation layer) =================
    var formTimer;
    var linkService = {
        externalLinkEnabled: true, externalLinkTarget: 2, externalLinkRel: "noopener noreferrer nofollow", isInPresentationMode: false,
        get pagesCount() { return RD.sizes().length; }, get page() { return RD.cur(); }, set page(v) { RD.goTo(v); },
        get rotation() { return 0; }, set rotation(v) { },
        addLinkAttributes: function (link, url) { link.href = url; link.target = "_blank"; link.rel = "noopener noreferrer nofollow"; link.title = url; },
        getDestinationHash: function () { return "#"; }, getAnchorUrl: function () { return "#"; },
        goToDestination: function (dest) { return goDest(dest); }, goToPage: function (n) { RD.goTo(n); },
        executeNamedAction: function (a) { if (a === "NextPage") RD.goTo(RD.cur() + 1); else if (a === "PrevPage") RD.goTo(RD.cur() - 1); else if (a === "FirstPage") RD.goTo(1); else if (a === "LastPage") RD.goTo(RD.sizes().length); },
        executeSetOCGState: function () { }, setHash: function () { }, cachePageRef: function () { }, isPageVisible: function () { return true; }, isPageCached: function () { return true; }
    };
    function goDest(dest) {
        var pdf = RD.pdf(); if (!pdf || !dest) return Promise.resolve();
        return Promise.resolve(typeof dest === "string" ? pdf.getDestination(dest) : dest).then(function (d) {
            if (!d || !d.length) return;
            var ref = d[0];
            return (ref && typeof ref === "object" ? pdf.getPageIndex(ref) : Promise.resolve(ref | 0)).then(function (i) { RD.goTo(i + 1); });
        }).catch(function () { });
    }
    var hasForm = false;
    RD.on("rendered", function (el, n, page, vp) {
        page.getAnnotations({ intent: "display" }).then(function (anns) {
            if (!anns || !anns.length) return;
            if (anns.some(function (a) { return a.annotationType === 20; })) { hasForm = true; $("formBtn") && $("formBtn").classList.add("rd-has-form"); }
            var div = el.querySelector(".annotationLayer");
            if (div) div.remove();
            div = document.createElement("div"); div.className = "annotationLayer";
            div.style.setProperty("--scale-factor", vp.scale);
            el.appendChild(div);
            var v = vp.clone({ dontFlip: true });
            var layer = new lib.AnnotationLayer({ div: div, accessibilityManager: null, annotationCanvasMap: null, page: page, viewport: v });
            return layer.render({ viewport: v, div: div, annotations: anns, page: page, linkService: linkService, downloadManager: null, renderForms: true, annotationStorage: RD.pdf().annotationStorage, enableScripting: false, hasJSActions: false, fieldObjects: null, imageResourcesPath: "" });
        }).catch(function (e) { console.warn("annotations", e); });
    });
    function formsChanged() {
        clearTimeout(formTimer);
        formTimer = setTimeout(function () {
            var pdf = RD.pdf(); if (!pdf) return;
            var all = pdf.annotationStorage.getAll() || {}, keep = {};
            Object.keys(all).forEach(function (k) { var v = all[k]; if (v && typeof v === "object" && !(v instanceof Uint8Array)) { var o = {}; ["value", "formattedValue", "radioValue"].forEach(function (p) { if (v[p] !== undefined) o[p] = v[p]; }); if (Object.keys(o).length) keep[k] = o; } });
            st().forms = keep; RD.changed();
        }, 450);
    }
    pagesEl.addEventListener("input", function (e) { if (e.target.closest(".annotationLayer")) formsChanged(); });
    pagesEl.addEventListener("change", function (e) { if (e.target.closest(".annotationLayer")) formsChanged(); });
    RD.on("loaded", function () {
        var pdf = RD.pdf(), f = st().forms;
        if (pdf && f) Object.keys(f).forEach(function (k) { try { pdf.annotationStorage.setValue(k, f[k]); } catch (e) { } });
    });
    function formsDirty() { var f = st().forms; return !!(f && Object.keys(f).length); }
    VK.on("formFields", function () {
        if (!needPdf()) return;
        var on = pagesEl.classList.toggle("rd-showfields");
        $("formBtn") && $("formBtn").classList.toggle("on", on);
        VK.toast(on ? (hasForm ? "Boxes you can fill are outlined. Click one and type." : "This PDF has no form boxes. Use Text box to type anywhere on a page.") : "Field outlines hidden.");
    });

    // ================= contents (the PDF's own outline) =================
    var tocDests = [];
    RD.on("loaded", function () {
        var pdf = RD.pdf(), box = $("tocList"); if (!box || !pdf) return;
        tocDests = [];
        pdf.getOutline().then(function (items) {
            if (!items || !items.length) { box.innerHTML = "<p class='rd-side-empty'><i class='fa fa-list-ul'></i>This PDF has no contents list. Bookmarks and notes you add show in the other tabs.</p>"; return; }
            var walk = function (list, depth) {
                return "<ul class='rd-toc" + (depth ? " sub" : "") + "'>" + list.map(function (it) {
                    var k = tocDests.push(it) - 1, kids = it.items && it.items.length;
                    return "<li class='" + (kids && depth > 0 ? "shut" : "") + "'>" + (kids ? "<button type='button' class='rd-toc-tw' data-tw aria-label='Show or hide'><i class='fa fa-caret-down'></i></button>" : "<span class='rd-toc-tw'></span>") +
                        "<button type='button' class='rd-toc-it" + (it.bold ? " b" : "") + "' data-toc='" + k + "'>" + esc(it.title || "Untitled") + "</button>" + (kids ? walk(it.items, depth + 1) : "") + "</li>";
                }).join("") + "</ul>";
            };
            box.innerHTML = walk(items, 0);
        }).catch(function () { box.innerHTML = ""; });
    });
    $("tocList") && $("tocList").addEventListener("click", function (e) {
        var tw = e.target.closest("[data-tw]"); if (tw) { tw.parentNode.classList.toggle("shut"); return; }
        var b = e.target.closest("[data-toc]"); if (!b) return;
        var it = tocDests[+b.getAttribute("data-toc")]; if (!it) return;
        this.querySelectorAll(".rd-toc-it.on").forEach(function (x) { x.classList.remove("on"); }); b.classList.add("on");
        if (it.dest) goDest(it.dest); else if (it.url) window.open(it.url, "_blank", "noopener");
    });

    // ================= password =================
    var pwResolve = null;
    RD.askPassword = function (wrong) {
        var dlg = $("pwDialog");
        return new Promise(function (ok) { setTimeout(ok, dlg.open ? 260 : 0); }).then(function () { return new Promise(function (ok) {
            pwResolve = ok;
            $("pwText").textContent = wrong ? "That password isn't right. Try again." : "Type the password the sender gave you.";
            $("pwText").classList.toggle("rd-bad", !!wrong);
            $("pwBox").value = "";
            $("pwDialog").showModal();
            setTimeout(function () { $("pwBox").focus(); }, 50);
        }); });
    };
    VK.on("pwOk", function () { var v = $("pwBox").value; if (!v) { VK.toast("Type the password."); return; } var r = pwResolve; pwResolve = null; VK.closeDialog($("pwDialog")); if (r) r(v); });
    $("pwBox") && $("pwBox").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); VK.handlers.pwOk(); } });
    $("pwDialog") && $("pwDialog").addEventListener("close", function () { if (pwResolve) { var r = pwResolve; pwResolve = null; r(null); } });

    // ================= drawing a page as a picture (print, locked PDFs) =================
    function marksImage(n, w, h) {
        var list = marks().filter(function (m) { return m.page === n; });
        if (!list.length) return Promise.resolve(null);
        var s = RD.sizes()[n - 1];
        var svg = "<svg xmlns='" + NS + "' width='" + w + "' height='" + h + "' viewBox='0 0 " + s.w + " " + s.h + "' preserveAspectRatio='none'>" + list.map(function (m) { return markSvg(m, true); }).join("") + "</svg>";
        return new Promise(function (ok) {
            var img = new Image(), url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
            img.onload = function () { URL.revokeObjectURL(url); ok(img); };
            img.onerror = function () { URL.revokeObjectURL(url); ok(null); };
            img.src = url;
        });
    }
    function pageImage(n, dpi, withMarks) {
        return RD.pdf().getPage(n).then(function (page) {
            var vp = page.getViewport({ scale: dpi / 72 });
            var c = document.createElement("canvas"); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
            var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
            return page.render({ canvasContext: x, viewport: vp, intent: "print", annotationMode: lib.AnnotationMode.ENABLE_STORAGE }).promise.then(function () {
                return withMarks ? marksImage(n, c.width, c.height) : null;
            }).then(function (img) {
                if (img) { x.globalCompositeOperation = "multiply"; x.drawImage(img, 0, 0, c.width, c.height); x.globalCompositeOperation = "source-over"; }
                page.cleanup();
                return { canvas: c, w: vp.width * 72 / dpi, h: vp.height * 72 / dpi };
            });
        });
    }

    // ================= print =================
    function parseRange(s, max) {
        var out = [];
        String(s || "").split(/[,;\s]+/).forEach(function (p) {
            var m = p.match(/^(\d+)(?:-(\d+))?$/); if (!m) return;
            var a = +m[1], b = m[2] ? +m[2] : a; if (a > b) { var t = a; a = b; b = t; }
            for (var i = Math.max(1, a); i <= Math.min(max, b); i++) if (out.indexOf(i) < 0) out.push(i);
        });
        return out;
    }
    function openPrint() {
        if (!needPdf()) return;
        var n = RD.sizes().length;
        $("printAllHint").textContent = n === 1 ? "1 page" : n + " pages";
        $("printCurHint").textContent = "Page " + RD.cur();
        $("printDialog").showModal();
    }
    VK.on("printPdf", openPrint);
    $("printRange") && $("printRange").addEventListener("input", function () { var r = document.querySelector('input[name="printWhich"][value="range"]'); if (r) r.checked = true; });
    var printing = false;
    VK.on("printGo", function () {
        if (printing) return;
        var which = (document.querySelector('input[name="printWhich"]:checked') || {}).value, max = RD.sizes().length, list;
        if (which === "cur") list = [RD.cur()];
        else if (which === "range") { list = parseRange($("printRange").value, max); if (!list.length) { VK.toast("Type the pages, for example 1-3, 7."); return; } }
        else { list = []; for (var i = 1; i <= max; i++) list.push(i); }
        var withMarks = $("printMarks").checked;
        VK.closeDialog($("printDialog"));
        printing = true;
        var urls = [], k = 0;
        var step = function () {
            if (k >= list.length) return Promise.resolve();
            var n = list[k++];
            VK.toast("Getting page " + k + " of " + list.length + " ready to print…");
            return pageImage(n, 150, withMarks).then(function (r) {
                return new Promise(function (ok) { r.canvas.toBlob(function (b) { urls.push({ url: URL.createObjectURL(b), land: r.w > r.h }); ok(); }, "image/jpeg", 0.92); });
            }).then(step);
        };
        step().then(function () {
            var f = document.createElement("iframe"); f.className = "rd-print-frame"; f.setAttribute("aria-hidden", "true");
            document.body.appendChild(f);
            var d = f.contentDocument;
            d.open();
            d.write("<!doctype html><html><head><title>" + esc(VK.fileName()) + "</title><style>@page{margin:0}html,body{margin:0;padding:0}img{display:block;width:100%;height:auto;break-after:page;page-break-after:always}img:last-child{break-after:auto;page-break-after:auto}</style></head><body>" +
                urls.map(function (u) { return "<img src='" + u.url + "'/>"; }).join("") + "</body></html>");
            d.close();
            var imgs = d.images, left = imgs.length;
            var go = function () {
                printing = false;
                setTimeout(function () { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(function () { urls.forEach(function (u) { URL.revokeObjectURL(u.url); }); f.remove(); }, 60000); }, 50);
            };
            if (!left) go(); else Array.prototype.forEach.call(imgs, function (im) { if (im.complete) { if (--left === 0) go(); } else im.onload = im.onerror = function () { if (--left === 0) go(); }; });
        }).catch(function (e) { printing = false; VK.toast("Couldn't get the pages ready: " + (e && e.message || e)); });
    });

    // ================= download with everything written in =================
    var PDFLIB = "/_content/Vaikunth.UI/lib/pdflib/pdf-lib.min.js";
    function pdfLib() { return window.PDFLib ? Promise.resolve(window.PDFLib) : VK.loadScript(PDFLIB).then(function () { return window.PDFLib; }); }
    function hexRgb(L, h) { h = /^#[0-9a-f]{6}$/i.test(h || "") ? h : "#1F2147"; return L.rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255); }
    /** The PDF as it was opened (a promise: a large file is fetched from the server first). */
    function originalBytes() { return RD.getBytes(); }
    function baseBytes() {
        var pdf = RD.pdf();
        return originalBytes().then(function (orig) {
            if (pdf && formsDirty()) return pdf.saveDocument().then(function (b) { return b; }, function () { return orig; });
            return orig;
        });
    }
    /** What Undo needs to put the pages back: the bytes, or in large-file mode the version on the server. */
    function snapPages() {
        var s = st();
        return { bytes: s.pdf ? RD.fromBase64(s.pdf) : null, v: s.file || null, size: s.sizeBytes, marks: JSON.parse(JSON.stringify(s.marks || [])), notes: JSON.parse(JSON.stringify(s.notes || [])), bookmarks: (s.bookmarks || []).slice(), forms: s.forms };
    }
    /** Large-file mode: pages changed on the server. Added PDFs are sent first; their src numbers follow the order sent. */
    function serverPages(items, extra) {
        var used = {}, keys, toks = [], map = { 0: 0 }, chain = Promise.resolve();
        items.forEach(function (it) { if (!it.blank && it.src > 0) used[it.src] = 1; });
        keys = Object.keys(used).map(Number).sort(function (a, b) { return a - b; });
        keys.forEach(function (k, j) {
            map[k] = j + 1;
            chain = chain.then(function () { var src = org.sources[k]; VK.toast("Sending " + (src.name || "the added PDF") + "…"); return RD.big.upload(src.file || new Blob([src.bytes])); }).then(function (t) { toks.push(t); });
        });
        return chain.then(function () {
            var req = { sources: toks, items: items.map(function (it) { return { src: it.blank ? 0 : map[it.src], i: it.i || 0, rot: it.rot || 0, blank: !!it.blank, w: it.w || 0, h: it.h || 0, pic: it.pic || 0 }; }) };
            for (var k in (extra || {})) req[k] = extra[k];
            VK.toast("Changing the pages on the server…");
            return RD.big.build(req);
        });
    }
    /** Large-file mode: page pictures (redacted or squeezed pages) sent to the server one at a time. Resolves to the picture upload's id. */
    function sendPictures(list, dpi, q, draw, progress, withMarks) {
        return RD.big.post("/reader/pdf/begin?pics=true").then(function (res) {
            var t = res.t, chain = Promise.resolve(), sizesOut = {};
            list.forEach(function (n, k) {
                chain = chain.then(function () {
                    if (progress) progress(k, list.length, n);
                    return pageImage(n, dpi, !!withMarks).then(function (img) {
                        if (draw) draw(n, img);
                        img.item = { pic: n, w: img.w, h: img.h };
                        return new Promise(function (ok) { img.canvas.toBlob(ok, "image/jpeg", q); }).then(function (blob) {
                            img.canvas.width = img.canvas.height = 0;
                            return fetch("/reader/pdf/pic?t=" + t + "&n=" + n, { method: "POST", headers: { "RequestVerificationToken": (document.querySelector('input[name="__RequestVerificationToken"]') || {}).value || "", "Content-Type": "image/jpeg" }, body: blob });
                        }).then(function (r) { return r.json(); }).then(function (r) { if (!r.ok) throw new Error(r.error || "a page picture didn't arrive"); sizesOut[n] = img.item; });
                    });
                });
            });
            return chain.then(function () { return { t: t, items: sizesOut }; });
        });
    }
    function viewports() {
        var pdf = RD.pdf(), all = [];
        for (var i = 1; i <= pdf.numPages; i++) all.push(pdf.getPage(i).then(function (p) { return p.getViewport({ scale: 1 }); }));
        return Promise.all(all);
    }
    function textImage(m) {
        var k = 4, c = document.createElement("canvas"); c.width = Math.ceil((m.w + 4) * k); c.height = Math.ceil((m.h + 4) * k);
        var x = c.getContext("2d"); x.scale(k, k); x.fillStyle = m.color || "#1F2147"; x.font = fontCss(m, m.fs); x.textBaseline = "alphabetic";
        var cov = m.kind === "cover";
        textLines(m).forEach(function (l, i) { x.fillText(l, cov ? 3 : 2, 2 + m.fs * (cov ? 0.86 : 0.9) + i * m.fs * (cov ? m.lead || 1.2 : 1.25)); });
        return { src: c.toDataURL("image/png"), x: m.x - 2, y: m.y - 2, w: m.w + 4, h: m.h + 4 };
    }
    function buildMarked(only) {
        return Promise.all([pdfLib(), baseBytes(), viewports()]).then(function (r) {
            var L = r[0], vps = r[2];
            return L.PDFDocument.load(r[1], { updateMetadata: false }).then(function (doc) {
                var pages = doc.getPages();
                var P = function (n, x, y) { return vps[n - 1].convertToPdfPoint(x, y); };
                var box = function (n, x1, y1, x2, y2) { var a = P(n, x1, y1), b = P(n, x2, y2); return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), width: Math.abs(b[0] - a[0]), height: Math.abs(b[1] - a[1]) }; };
                var path = function (n, pts) { return pts.map(function (p, i) { var q = P(n, p[0], p[1]); return (i ? "L" : "M") + num(q[0]) + "," + num(-q[1]); }).join(" "); };
                var placeImage = function (n, page, src, x, y, w, h) {
                    return (/^data:image\/jpe?g/i.test(src) ? doc.embedJpg(src) : doc.embedPng(src)).then(function (img) {
                        var bl = P(n, x, y + h), br = P(n, x + w, y + h);
                        var ang = Math.atan2(br[1] - bl[1], br[0] - bl[0]) * 180 / Math.PI;
                        page.drawImage(img, { x: bl[0], y: bl[1], width: w, height: h, rotate: L.degrees(Math.round(ang)) });
                    });
                };
                var chain = Promise.resolve();
                marks().forEach(function (m) {
                    var page = pages[m.page - 1]; if (!page || (only && !only(m))) return;
                    var n = m.page, col = hexRgb(L, m.color), w = m.size || 2.4;
                    chain = chain.then(function () {
                        if (m.kind === "hl") (m.rects || []).forEach(function (q) { var b = box(n, q[0], q[1], q[0] + q[2], q[1] + q[3]); b.color = col; b.opacity = 0.42; b.blendMode = L.BlendMode.Multiply; page.drawRectangle(b); });
                        else if (m.kind === "ul" || m.kind === "st") (m.rects || []).forEach(function (q) { var y = m.kind === "ul" ? q[1] + q[3] * 0.94 : q[1] + q[3] * 0.56, a = P(n, q[0], y), b = P(n, q[0] + q[2], y); page.drawLine({ start: { x: a[0], y: a[1] }, end: { x: b[0], y: b[1] }, thickness: Math.max(0.9, q[3] * 0.08), color: col }); });
                        else if (m.kind === "pen" || m.kind === "marker") page.drawSvgPath(path(n, m.pts.length === 1 ? [m.pts[0], [m.pts[0][0] + 0.01, m.pts[0][1]]] : m.pts), { x: 0, y: 0, borderColor: col, borderWidth: m.kind === "marker" ? w * 5 : w, borderOpacity: m.kind === "marker" ? 0.42 : 1, borderLineCap: L.LineCapStyle.Round });
                        else if (m.kind === "line" || m.kind === "arrow") {
                            page.drawSvgPath(path(n, [[m.x1, m.y1], [m.x2, m.y2]]), { x: 0, y: 0, borderColor: col, borderWidth: w, borderLineCap: L.LineCapStyle.Round });
                            if (m.kind === "arrow") { var a = Math.atan2(m.y2 - m.y1, m.x2 - m.x1), Ln = 6 + w * 3; page.drawSvgPath(path(n, [[m.x2 - Ln * Math.cos(a - 0.45), m.y2 - Ln * Math.sin(a - 0.45)], [m.x2, m.y2], [m.x2 - Ln * Math.cos(a + 0.45), m.y2 - Ln * Math.sin(a + 0.45)]]), { x: 0, y: 0, borderColor: col, borderWidth: w, borderLineCap: L.LineCapStyle.Round }); }
                        }
                        else if (m.kind === "rect") { var b = box(n, m.x1, m.y1, m.x2, m.y2); b.borderColor = col; b.borderWidth = w; page.drawRectangle(b); }
                        else if (m.kind === "ellipse") { var e = box(n, m.x1, m.y1, m.x2, m.y2); page.drawEllipse({ x: e.x + e.width / 2, y: e.y + e.height / 2, xScale: e.width / 2, yScale: e.height / 2, borderColor: col, borderWidth: w }); }
                        else if (m.kind === "text" || m.kind === "date") { var t = textImage(m); return placeImage(n, page, t.src, t.x, t.y, t.w, t.h); }
                        else if (IMG[m.kind]) return placeImage(n, page, m.src, m.x, m.y, m.w, m.h);
                        else if (m.kind === "cover") {
                            var cb = box(n, m.x, m.y, m.x + m.w, m.y + m.h); cb.color = hexRgb(L, m.fill || "#ffffff"); page.drawRectangle(cb);
                            if (m.text) { var ct = textImage(m); return placeImage(n, page, ct.src, ct.x, ct.y, ct.w, ct.h); }
                        }
                    });
                });
                return chain.then(function () { if (RD.tools.beforeSave) return RD.tools.beforeSave(doc, L, P); }).then(function () {
                    // notes become real PDF notes (the small speech-bubble icons other readers show)
                    var count = {};
                    (st().notes || []).forEach(function (note) {
                        var page = pages[note.page - 1]; if (!page) return;
                        var i = count[note.page] = (count[note.page] || 0) + 1;
                        var q = P(note.page, 10, 10 + (i - 1) * 24);
                        var body = note.text + (note.replies || []).map(function (rp) { return "\n\n" + (rp.by || "") + ": " + rp.text; }).join("");
                        var c = { gold: [0.96, 0.77, 0.09], green: [0.18, 0.62, 0.36], blue: [0.17, 0.42, 0.85], pink: [0.85, 0.23, 0.42] }[note.color] || [0.96, 0.77, 0.09];
                        var annot = doc.context.obj({ Type: "Annot", Subtype: "Text", Rect: [q[0], q[1] - 18, q[0] + 18, q[1]], Contents: L.PDFHexString.fromText(body), T: L.PDFHexString.fromText(note.by || ""), Name: "Comment", C: c, F: 4, Open: false });
                        page.node.addAnnot(doc.context.register(annot));
                    });
                    return doc.save();
                });
            });
        });
    }
    /** A locked PDF can't be changed in place, so its copy with marks is made of page pictures (and has no password). */
    function buildPictures() {
        return pdfLib().then(function (L) {
            return L.PDFDocument.create().then(function (doc) {
                var n = 0, max = RD.sizes().length;
                var step = function () {
                    if (++n > max) return doc.save();
                    VK.toast("Writing page " + n + " of " + max + "…");
                    return pageImage(n, 150, true).then(function (r) {
                        return doc.embedJpg(r.canvas.toDataURL("image/jpeg", 0.9)).then(function (img) { var p = doc.addPage([r.w, r.h]); p.drawImage(img, { x: 0, y: 0, width: r.w, height: r.h }); });
                    }).then(step);
                };
                return step();
            });
        });
    }
    function hasExtras() { return marks().length || (st().notes || []).length || formsDirty(); }
    VK.exportLocal = function (fileName) {
        if (!RD.hasPdf()) return Promise.reject(new Error("open a PDF first"));
        if (!hasExtras()) {
            if (RD.isFile()) { location.href = RD.big.fileUrl(true, fileName); return Promise.resolve(); }
            return originalBytes().then(function (b) { VK.download(new Blob([b], { type: "application/pdf" }), fileName); });
        }
        if (RD.tooBig()) {
            if (!marks().length) { location.href = RD.big.fileUrl(true, fileName); VK.toast("Downloading the PDF. Notes stay in Shashwat Reader for a PDF this big."); return Promise.resolve(); }
            return bigMarkedDownload(fileName);
        }
        var job = RD.locked ? buildPictures() : buildMarked();
        return job.then(function (bytes) {
            VK.download(new Blob([bytes], { type: "application/pdf" }), fileName);
            if (RD.locked) VK.toast("This PDF has a password, so the copy with your marks is made of page pictures and has no password.");
        });
    };
    VK.on("downloadOriginal", function () {
        if (!RD.hasPdf()) { VK.toast("Open a PDF first."); return; }
        if (RD.isFile()) { location.href = RD.big.fileUrl(true, VK.fileName()); return; }
        originalBytes().then(function (b) { VK.download(new Blob([b], { type: "application/pdf" }), VK.fileName()); VK.toast("Downloaded the original PDF."); });
    });
    /** A PDF too big for the browser: the pages with marks become pictures with the marks drawn in (made on the server);
        every other page stays as it is, text and all. */
    function bigMarkedDownload(fileName) {
        var pages = {}; marks().forEach(function (m) { pages[m.page] = 1; });
        var list = Object.keys(pages).map(Number).sort(function (a, b) { return a - b; });
        if (list.length > 300) return Promise.reject(new Error("marks are on " + list.length + " pages; the most for a PDF this big is 300"));
        VK.toast("Writing your marks into " + list.length + (list.length === 1 ? " page…" : " pages…"));
        return sendPicturesWithMarks(list).then(function (p) {
            var items = []; for (var i = 0; i < RD.sizes().length; i++) items.push(p.items[i + 1] || { src: 0, i: i });
            return RD.big.build({ sources: [], pics: p.t, items: items });
        }).then(function (r) {
            location.href = "/reader/pdf/temp?t=" + r.t + "&name=" + encodeURIComponent(fileName || VK.fileName());
            VK.toast("Downloading. The " + list.length + (list.length === 1 ? " page" : " pages") + " with marks are pictures; every other page is as it was.");
        });
    }
    function sendPicturesWithMarks(list) { return sendPictures(list, 150, 0.9, null, null, true); }

    // ================= organise pages =================
    var org = null;   // { sources: [{ doc (pdf.js), bytes }], items: [{ src, i, rot, sel }], changed }
    var thumbCache = {};
    function newSaveContent(obj, title) {
        if (obj.pdfBytes) {
            var b = obj.pdfBytes; delete obj.pdfBytes; obj.sizeBytes = b.length;
            if (b.length > RD.big.inlineMb * 1048576) return RD.big.upload(new Blob([b])).then(function (t) { return RD.big.newDocFrom(t, b.length, title, obj); });
            obj.pdf = RD.toBase64(b);
        }
        var token = document.querySelector('input[name="__RequestVerificationToken"]');
        var json = JSON.stringify({ documentId: null, title: title, content: JSON.stringify(obj) });
        var headers = { "Content-Type": "application/json", "RequestVerificationToken": token ? token.value : "" };
        var body = Promise.resolve(json);
        if (json.length > 65536 && window.CompressionStream) body = new Response(new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"))).blob().then(function (b) { headers["Content-Encoding"] = "gzip"; return b; }, function () { return json; });
        return body.then(function (b) { return fetch("/reader/editor/save", { method: "POST", headers: headers, body: b }); }).then(function (r) { return r.json(); });
    }
    RD.saveNew = newSaveContent;
    function canChangePages() {
        if (!needPdf()) return false;
        if (RD.locked) { VK.toast("This PDF is locked with a password, so its pages can't be changed. Download it with your marks to get a copy without the lock."); return false; }
        return true;
    }
    function openOrganise(then) {
        if (!canChangePages()) return;
        mainSource().then(function (bytes) {
            org = { sources: [{ doc: RD.pdf(), bytes: bytes, name: "" }], items: [], changed: false };
            for (var i = 0; i < RD.sizes().length; i++) org.items.push({ src: 0, i: i, rot: 0, sel: false });
            thumbCache = {};
            drawOrg();
            $("orgDialog").showModal();
            if (then) then();
        });
    }
    /** The PDF's bytes for building pages in the browser; none in large-file mode, where the server builds them. */
    function mainSource() { return RD.isFile() ? Promise.resolve(null) : baseBytes(); }
    function orgLabel(it) { return it.blank ? "new" : it.src ? String.fromCharCode(65 + it.src) + (it.i + 1) : String(it.i + 1); }
    function drawOrg() {
        var grid = $("orgGrid");
        grid.innerHTML = org.items.map(function (it, k) {
            return "<div class='rd-org-card" + (it.sel ? " sel" : "") + (it.src ? " src-b" : "") + "' draggable='true' data-k='" + k + "'>" +
                "<div class='rd-org-img'><div class='rd-org-turn" + (it.blank ? " rd-org-blank" : "") + "' style='transform:rotate(" + it.rot + "deg)" + (it.blank ? ";aspect-ratio:" + it.w + "/" + it.h : "") + "'" + (it.blank ? "" : " data-thumb='" + it.src + ":" + it.i + "'") + ">" + (it.blank ? "<span>Blank page</span>" : "") + "</div></div>" +
                "<label class='vk-check rd-org-tick' title='Tick this page'><input type='checkbox' data-tick='" + k + "'" + (it.sel ? " checked" : "") + "/><span class='vk-check-box' aria-hidden='true'></span></label>" +
                "<div class='rd-org-tools'><button type='button' data-turn='" + k + "' title='Turn right'><i class='fa fa-rotate-right'></i></button><button type='button' data-del='" + k + "' title='Delete this page'><i class='fa fa-trash-o'></i></button></div>" +
                "<span class='rd-org-no'>" + (k + 1) + (it.blank ? "<small>new</small>" : it.src || it.i !== k ? "<small>was " + orgLabel(it) + "</small>" : "") + "</span></div>";
        }).join("");
        var sel = org.items.filter(function (x) { return x.sel; }).length;
        $("orgCount").textContent = org.items.length + " pages" + (sel ? " · " + sel + " ticked" : "");
        if (!thumbObs && window.IntersectionObserver) thumbObs = new IntersectionObserver(function (list) {
            list.forEach(function (en) { if (en.isIntersecting) { thumbObs.unobserve(en.target); queueThumb(en.target); } });
        }, { root: grid, rootMargin: "300px 0px" });
        grid.querySelectorAll("[data-thumb]").forEach(function (slot) {
            var key = slot.getAttribute("data-thumb");
            if (thumbCache[key]) { slot.appendChild(thumbCache[key].c); if (!thumbCache[key].done) { if (thumbObs) thumbObs.observe(slot); else queueThumb(slot); } return; }
            var c = document.createElement("canvas"); thumbCache[key] = { c: c, done: false, queued: false }; slot.appendChild(c);
            if (thumbObs) thumbObs.observe(slot); else queueThumb(slot);
        });
    }
    // Thumbnails are drawn only when they scroll into view, two at a time, and all drawing stops when the window
    // closes. (Drawing every page of a big PDF at once kept pdf.js busy for a long time after the window closed,
    // so the PDF's own pages waited behind the thumbnails and the Reader looked frozen.)
    var thumbObs = null, thumbQueue = [], thumbBusy = 0, thumbTasks = [];
    function queueThumb(slot) {
        var key = slot.getAttribute("data-thumb"), t = thumbCache[key];
        if (!t || t.done || t.queued) return;
        t.queued = true; thumbQueue.push(key); pumpThumbs();
    }
    function pumpThumbs() {
        while (thumbBusy < 2 && thumbQueue.length && org && $("orgDialog").open) {
            (function (key) {
                var t = thumbCache[key], parts = key.split(":"), src = org.sources[+parts[0]];
                if (!t || !src || !src.doc) return;
                thumbBusy++;
                var finish = function () { thumbBusy--; pumpThumbs(); };
                src.doc.getPage(+parts[1] + 1).then(function (p) {
                    var v = p.getViewport({ scale: 1 }), k = 240 / Math.max(v.width, v.height), vp = p.getViewport({ scale: k });
                    t.c.width = vp.width; t.c.height = vp.height;
                    var task = p.render({ canvasContext: t.c.getContext("2d"), viewport: vp });
                    thumbTasks.push(task);
                    return task.promise.then(function () { t.done = true; thumbTasks.splice(thumbTasks.indexOf(task), 1); },
                        function () { t.queued = false; thumbTasks.splice(thumbTasks.indexOf(task), 1); });
                }).then(finish, function () { t.queued = false; finish(); });
            })(thumbQueue.shift());
        }
    }
    function stopThumbs() {
        thumbQueue = [];
        thumbTasks.forEach(function (task) { try { task.cancel(); } catch (x) { } });
        thumbTasks = [];
        if (thumbObs) { thumbObs.disconnect(); thumbObs = null; }
        Object.keys(thumbCache).forEach(function (k) { if (!thumbCache[k].done) thumbCache[k].queued = false; });
    }
    $("orgDialog") && $("orgDialog").addEventListener("close", function () {
        stopThumbs();
        thumbCache = {};
        // the PDFs added in the window were opened in pdf.js only for their thumbnails: let them go (Save changes
        // builds the new file from their bytes, not from these)
        if (org) org.sources.forEach(function (src, i) { if (i > 0 && src.doc) { try { src.doc.destroy(); } catch (x) { } src.doc = null; } });
    });
    var dragK = -1;
    var orgGrid = $("orgGrid");
    if (orgGrid) {
        orgGrid.addEventListener("click", function (e) {
            var t = e.target.closest("[data-turn]"), d = e.target.closest("[data-del]"), tick = e.target.closest("[data-tick]");
            if (t) { var it = org.items[+t.getAttribute("data-turn")]; it.rot = (it.rot + 90) % 360; org.changed = true; drawOrg(); return; }
            if (d) { if (org.items.length < 2) { VK.toast("A PDF needs at least one page."); return; } org.items.splice(+d.getAttribute("data-del"), 1); org.changed = true; drawOrg(); return; }
            if (tick) { org.items[+tick.getAttribute("data-tick")].sel = tick.checked; drawOrg(); return; }
            var card = e.target.closest(".rd-org-card"); if (card && !e.target.closest("button,label")) { var x = org.items[+card.getAttribute("data-k")]; x.sel = !x.sel; drawOrg(); }
        });
        orgGrid.addEventListener("dragstart", function (e) { var c = e.target.closest(".rd-org-card"); if (!c) return; dragK = +c.getAttribute("data-k"); c.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", String(dragK)); } catch (x) { } });
        orgGrid.addEventListener("dragend", function () { dragK = -1; orgGrid.querySelectorAll(".dragging,.drop-before,.drop-after").forEach(function (c) { c.classList.remove("dragging", "drop-before", "drop-after"); }); });
        orgGrid.addEventListener("dragover", function (e) {
            if (dragK < 0) return; e.preventDefault();
            var c = e.target.closest(".rd-org-card"); orgGrid.querySelectorAll(".drop-before,.drop-after").forEach(function (x) { x.classList.remove("drop-before", "drop-after"); });
            if (!c) return; var r = c.getBoundingClientRect(); c.classList.add(e.clientX < r.left + r.width / 2 ? "drop-before" : "drop-after");
        });
        orgGrid.addEventListener("drop", function (e) {
            if (dragK < 0) return; e.preventDefault();
            var c = e.target.closest(".rd-org-card"); if (!c) return;
            var to = +c.getAttribute("data-k"), r = c.getBoundingClientRect(); if (e.clientX >= r.left + r.width / 2) to++;
            var it = org.items.splice(dragK, 1)[0]; if (dragK < to) to--; org.items.splice(to, 0, it);
            dragK = -1; org.changed = true; drawOrg();
        });
    }
    function ticked() { return org.items.filter(function (x) { return x.sel; }); }
    $("orgDialog") && $("orgDialog").querySelector(".rd-org-bar").addEventListener("click", function (e) {
        var b = e.target.closest("[data-org]"); if (!b || !org) return;
        var a = b.getAttribute("data-org"), sel = ticked();
        if (a === "merge") { $("mergePick").value = ""; $("mergePick").click(); return; }
        if (a === "blank") {
            var at = org.items.length; if (sel.length) at = org.items.indexOf(sel[sel.length - 1]) + 1;
            var ref = org.items[Math.max(0, at - 1)], sz = ref && !ref.blank ? RD.sizes()[ref.src === 0 ? ref.i : 0] || RD.sizes()[0] : (ref || RD.sizes()[0]);
            org.items.splice(at, 0, { blank: true, src: -1, i: -1, w: sz.w, h: sz.h, rot: 0, sel: false }); org.changed = true; drawOrg();
            VK.toast("Blank page added as page " + (at + 1) + ". Drag it where you want it."); return;
        }
        if (a === "all") { var all = sel.length !== org.items.length; org.items.forEach(function (x) { x.sel = all; }); drawOrg(); return; }
        if (!sel.length) { VK.toast("Tick the pages first."); return; }
        if (a === "left" || a === "right") { sel.forEach(function (x) { x.rot = (x.rot + (a === "left" ? 270 : 90)) % 360; }); org.changed = true; drawOrg(); }
        if (a === "delete") { if (sel.length === org.items.length) { VK.toast("A PDF needs at least one page."); return; } org.items = org.items.filter(function (x) { return !x.sel; }); org.changed = true; drawOrg(); }
        if (a === "split") splitOut(sel);
    });
    $("mergePick") && $("mergePick").addEventListener("change", function () {
        var files = Array.prototype.slice.call(this.files || []); if (!files.length) return;
        var go = function () {
            var f = files.shift(); if (!f) { drawOrg(); return; }
            var asFile = RD.isFile() && f.size > RD.big.inlineMb * 1048576;
            (asFile ? Promise.resolve(null) : f.arrayBuffer()).then(function (buf) {
                var bytes = buf ? new Uint8Array(buf) : null;
                var src = bytes ? { data: bytes.slice() } : { url: URL.createObjectURL(f), disableAutoFetch: true, disableStream: true, rangeChunkSize: 1048576 };
                return lib.getDocument(src).promise.then(function (doc) {
                    var s = org.sources.push({ doc: doc, bytes: bytes, file: bytes ? null : f, name: f.name }) - 1;
                    var at = org.items.length, sel = ticked(); if (sel.length) at = org.items.indexOf(sel[sel.length - 1]) + 1;
                    var add = []; for (var i = 0; i < doc.numPages; i++) add.push({ src: s, i: i, rot: 0, sel: false });
                    Array.prototype.splice.apply(org.items, [at, 0].concat(add));
                    org.changed = true;
                    VK.toast(f.name + ": " + doc.numPages + (doc.numPages === 1 ? " page" : " pages") + " added. Drag them where you want them.");
                });
            }).catch(function (err) { VK.toast(f.name + " couldn't be added" + (err && err.name === "PasswordException" ? ": it has a password." : ".")); }).then(go);
        };
        go();
    });
    function buildFrom(items) {
        return pdfLib().then(function (L) {
            return Promise.all(org.sources.map(function (s) { return L.PDFDocument.load(s.bytes, { updateMetadata: false }); })).then(function (docs) {
                return L.PDFDocument.create().then(function (out) {
                    var chain = Promise.resolve();
                    items.forEach(function (it) {
                        chain = chain.then(function () {
                            if (it.blank) { var bp = out.addPage([it.w, it.h]); if (it.rot) bp.setRotation(L.degrees(it.rot)); return; }
                            return out.copyPages(docs[it.src], [it.i]).then(function (cp) {
                                var pg = cp[0];
                                if (it.rot) pg.setRotation(L.degrees((pg.getRotation().angle + it.rot) % 360));
                                out.addPage(pg);
                            });
                        });
                    });
                    return chain.then(function () { return out.save(); });
                });
            });
        });
    }
    function rotPt(x, y, W, H, k) { for (var i = 0; i < k; i++) { var nx = H - y, ny = x; x = nx; y = ny; var t = W; W = H; H = t; } return [num(x), num(y)]; }
    function turnMark(m, W, H, rot) {
        var k = (rot / 90) % 4; if (!k) return m;
        var bb = function (x1, y1, x2, y2) { var a = rotPt(x1, y1, W, H, k), b = rotPt(x2, y2, W, H, k); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])]; };
        if (m.rects) m.rects = m.rects.map(function (r) { return bb(r[0], r[1], r[0] + r[2], r[1] + r[3]).map(num); });
        if (m.pts) m.pts = m.pts.map(function (p) { return rotPt(p[0], p[1], W, H, k); });
        if (m.x1 != null) { var a = rotPt(m.x1, m.y1, W, H, k), b = rotPt(m.x2, m.y2, W, H, k); m.x1 = a[0]; m.y1 = a[1]; m.x2 = b[0]; m.y2 = b[1]; }
        if (m.x != null && m.w != null) { var c = rotPt(m.x + m.w / 2, m.y + m.h / 2, W, H, k); m.x = num(c[0] - m.w / 2); m.y = num(c[1] - m.h / 2); }
        return m;
    }
    /** Make the new PDF from the list, move every mark, note and bookmark to its page's new place, and open it. */
    function applyItems(items, message) {
        VK.toast("Saving the pages…");
        var s = st(), sizes = RD.sizes();
        var snap = snapPages();
        var job = RD.isFile() ? serverPages(items).then(function (r) { return RD.big.attach(r.t); }) : buildFrom(items);
        return job.then(function (bytes) {
            var map = {};
            items.forEach(function (it, k) { if (it.src === 0 && !it.blank && !map[it.i + 1]) map[it.i + 1] = { n: k + 1, rot: it.rot }; });
            s.marks = (s.marks || []).filter(function (m) { return map[m.page]; }).map(function (m) { var to = map[m.page], sz = sizes[m.page - 1]; turnMark(m, sz.w, sz.h, to.rot); m.page = to.n; return m; });
            s.notes = (s.notes || []).filter(function (x) { return map[x.page]; }).map(function (x) { x.page = map[x.page].n; return x; });
            s.bookmarks = (s.bookmarks || []).filter(function (p) { return map[p]; }).map(function (p) { return map[p].n; });
            s.forms = {};
            s.pages = items.length;
            undoStack.push({ pages: snap });
            return bytes.v ? RD.useVersion(bytes.v, bytes.size) : RD.replacePdf(bytes);
        }).then(function () { RD.refreshLists(); countMarks(); VK.toast(message || "Pages saved. Undo (Ctrl+Z) puts them back."); })
            .catch(function (e) { VK.toast("Couldn't change the pages: " + (e && e.message || e)); });
    }
    VK.on("orgApply", function () {
        if (!org) return;
        if (!org.changed) { VK.closeDialog($("orgDialog")); return; }
        var items = org.items.slice();
        VK.closeDialog($("orgDialog"));
        applyItems(items);
    });
    function splitOut(sel) {
        var title = (($("docTitle") || {}).value || "Untitled") + " (pages " + sel.map(function (x) { return orgLabel(x); }).join(", ").slice(0, 40) + ")";
        VK.toast("Making the new PDF…");
        (RD.isFile()
            ? serverPages(sel).then(function (r) { return RD.big.newDocFrom(r.t, r.size, title, { pages: sel.length }); })
            : buildFrom(sel).then(function (bytes) {
                return newSaveContent({ fileName: title + ".pdf", pdfBytes: bytes, pages: sel.length, lastPage: 1, zoom: 0, bookmarks: [], notes: [], marks: [] }, title);
            })).then(function (res) {
            if (res && res.ok) { VK.toast("New PDF made with " + sel.length + (sel.length === 1 ? " page" : " pages") + ". It opens in a new tab and is in Recent files."); window.open("/reader/editor?id=" + res.id, "_blank"); }
            else VK.toast((res && res.error) || "Couldn't save the new PDF.");
        }).catch(function (e) { VK.toast("Couldn't make the new PDF: " + (e && e.message || e)); });
    }
    VK.on("organise", function () { openOrganise(); });
    VK.on("mergePdf", function () { openOrganise(function () { $("mergePick").value = ""; $("mergePick").click(); }); });
    VK.on("extractPages", function () { openOrganise(function () { VK.toast("Tick the pages you want, then press Split out to a new PDF."); }); });
    VK.on("pageTurn", function (deg) {
        if (!canChangePages()) return;
        var n = RD.cur(), items = []; for (var i = 0; i < RD.sizes().length; i++) items.push({ src: 0, i: i, rot: i === n - 1 ? (360 + (+deg)) % 360 : 0 });
        mainSource().then(function (b) { org = { sources: [{ doc: RD.pdf(), bytes: b }], items: items }; return applyItems(items, "Page " + n + " turned. Undo (Ctrl+Z) turns it back."); }).then(function () { RD.goTo(n, true); });
    });
    VK.on("pageDelete", function () {
        if (!canChangePages()) return;
        if (RD.sizes().length < 2) { VK.toast("A PDF needs at least one page."); return; }
        var n = RD.cur(), items = []; for (var i = 0; i < RD.sizes().length; i++) if (i !== n - 1) items.push({ src: 0, i: i, rot: 0 });
        mainSource().then(function (b) { org = { sources: [{ doc: RD.pdf(), bytes: b }], items: items }; return applyItems(items, "Page " + n + " deleted. Undo (Ctrl+Z) brings it back."); }).then(function () { RD.goTo(Math.min(n, RD.sizes().length), true); });
    });

    // ================= reading: page display, full screen, sepia, read aloud =================
    function readView(m) {
        if (!/^(scroll|spread|single)$/.test(m)) m = "scroll";
        RD.setView(m);
        document.querySelectorAll('.rd-vm, .vk-view-btn[data-cmd="readView"]').forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-arg") === m); });
        try { localStorage.setItem("vk-reader-view", m); } catch (e) { }
    }
    VK.on("readView", function (m) { if (!RD.pdf()) { RD.setView(m); readView(m); return; } readView(m); });
    var firstLoad = true;
    RD.on("loaded", function () {
        if (!firstLoad) return; firstLoad = false;
        var m = "scroll"; try { m = localStorage.getItem("vk-reader-view") || "scroll"; } catch (e) { }
        if (m !== "scroll") readView(m); else readView("scroll");
        try { if (localStorage.getItem("vk-reader-sepia") === "1") sepia(true); } catch (e) { }
    });
    var lastWheel = 0;
    viewer.addEventListener("wheel", function (e) {
        if (RD.viewMode() !== "single" || e.ctrlKey) return;
        var atEnd = viewer.scrollTop + viewer.clientHeight >= viewer.scrollHeight - 2, atTop = viewer.scrollTop <= 0;
        if ((e.deltaY > 0 && atEnd) || (e.deltaY < 0 && atTop)) {
            e.preventDefault();
            if (Date.now() - lastWheel < 450) return; lastWheel = Date.now();
            RD.goTo(RD.cur() + (e.deltaY > 0 ? 1 : -1));
        }
    }, { passive: false });
    viewer.addEventListener("keydown", function (e) {
        if (RD.viewMode() === "scroll" || e.target !== viewer) return;
        if (e.key === "PageDown" || e.key === " " || (e.key === "ArrowDown" && RD.viewMode() === "single")) { e.preventDefault(); RD.goTo(RD.cur() + (RD.viewMode() === "spread" ? 2 : 1)); }
        if (e.key === "PageUp" || (e.key === "ArrowUp" && RD.viewMode() === "single")) { e.preventDefault(); RD.goTo(RD.cur() - (RD.viewMode() === "spread" ? 2 : 1)); }
    });
    VK.on("fullScreen", function () {
        if (!needPdf()) return;
        if (document.fullscreenElement) { document.exitFullscreen(); return; }
        (viewer.requestFullscreen ? viewer.requestFullscreen() : Promise.reject()).catch(function () { VK.toast("This browser won't go full screen here."); });
    });
    document.addEventListener("fullscreenchange", function () {
        var on = document.fullscreenElement === viewer;
        viewer.classList.toggle("rd-fs", on);
        if (on) { viewer.focus(); VK.toast("Full screen. Arrow keys turn pages, Esc comes back."); }
        setTimeout(function () { RD.fitWidth(); }, 160);
    });
    RD.on("cur", function (n) { var f = $("fsPage"); if (f) f.textContent = n + " / " + RD.sizes().length; });
    function sepia(on) {
        viewer.classList.toggle("rd-sepia", on);
        $("sepiaBtn") && $("sepiaBtn").classList.toggle("on", on);
        if (on && viewer.classList.contains("rd-night") && VK.handlers.night) VK.handlers.night();
        try { localStorage.setItem("vk-reader-sepia", on ? "1" : "0"); } catch (e) { }
    }
    VK.on("sepia", function () { sepia(!viewer.classList.contains("rd-sepia")); });
    var nightBase = VK.handlers.night;
    if (nightBase) VK.on("night", function () { nightBase(); if (viewer.classList.contains("rd-night") && viewer.classList.contains("rd-sepia")) sepia(false); });

    var speaking = false;
    function stopReading(msg) {
        speaking = false; try { speechSynthesis.cancel(); } catch (e) { }
        $("readBtn") && $("readBtn").classList.remove("on");
        if (msg) VK.toast(msg);
    }
    function speakPage(n, empty) {
        if (!speaking) return;
        if (n > RD.sizes().length) { stopReading("Finished reading."); return; }
        if (empty > 4) { stopReading("These pages have no text to read. They may be scanned pictures."); return; }
        RD.goTo(n);
        RD.pageText(n).then(function (t) {
            if (!speaking) return;
            if (!t) { speakPage(n + 1, (empty || 0) + 1); return; }
            var parts = [], cur = "";
            (t.match(/[^.!?।]+[.!?।]*\s*/g) || [t]).forEach(function (s) { if ((cur + s).length > 220 && cur) { parts.push(cur); cur = ""; } cur += s; });
            if (cur) parts.push(cur);
            var lang = /[ऀ-ॿ]/.test(t) ? "hi-IN" : "en-IN", i = 0;
            var next = function () {
                if (!speaking) return;
                if (i >= parts.length) { speakPage(n + 1, 0); return; }
                var u = new SpeechSynthesisUtterance(parts[i++]); u.lang = lang; u.rate = 1;
                u.onend = next; u.onerror = function (e) { if (speaking && e.error !== "interrupted" && e.error !== "canceled") next(); };
                speechSynthesis.speak(u);
            };
            next();
        });
    }
    VK.on("readAloud", function () {
        if (!needPdf()) return;
        if (!window.speechSynthesis) { VK.toast("This browser can't read aloud."); return; }
        if (speaking) { stopReading("Stopped reading."); return; }
        speaking = true; $("readBtn") && $("readBtn").classList.add("on");
        VK.toast("Reading from page " + RD.cur() + ". Press Read aloud again to stop.");
        speakPage(RD.cur(), 0);
    });
    window.addEventListener("beforeunload", function () { if (speaking) try { speechSynthesis.cancel(); } catch (e) { } });

    // ================= notes: replies and resolving; share and link =================
    var noteList = $("noteList");
    function noteById(id) { var a = st().notes || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
    noteList && noteList.addEventListener("click", function (e) {
        var b;
        if ((b = e.target.closest("[data-reply-note]"))) {
            var card = b.closest(".rd-note"); if (card.querySelector(".rd-reply-box")) { card.querySelector(".rd-reply-box textarea").focus(); return; }
            var box = document.createElement("div"); box.className = "rd-reply-box";
            box.innerHTML = "<textarea rows='2' class='vk-input' maxlength='1000' placeholder='Write a reply…'></textarea><div><button type='button' class='vk-btn vk-btn-light vk-btn-sm' data-reply-cancel>Cancel</button><button type='button' class='vk-btn vk-btn-primary vk-btn-sm' data-reply-send='" + esc(b.getAttribute("data-reply-note")) + "'>Reply</button></div>";
            card.appendChild(box); box.querySelector("textarea").focus();
            box.querySelector("textarea").addEventListener("keydown", function (k) { if (k.key === "Enter" && (k.ctrlKey || k.metaKey)) box.querySelector("[data-reply-send]").click(); });
            return;
        }
        if ((b = e.target.closest("[data-reply-cancel]"))) { b.closest(".rd-reply-box").remove(); return; }
        if ((b = e.target.closest("[data-reply-send]"))) {
            var n = noteById(b.getAttribute("data-reply-send")), text = b.closest(".rd-reply-box").querySelector("textarea").value.trim();
            if (!text) { VK.toast("Write the reply first."); return; }
            if (n) { (n.replies = n.replies || []).push({ by: VK.me || "", at: new Date().toISOString(), text: text }); n.done = false; RD.refreshLists(); RD.changed(); VK.toast("Reply added."); }
            return;
        }
        if ((b = e.target.closest("[data-done-note]"))) {
            var d = noteById(b.getAttribute("data-done-note")); if (d) { d.done = !d.done; RD.refreshLists(); RD.changed(); VK.toast(d.done ? "Note resolved." : "Note opened again."); }
        }
    });
    VK.on("copyLink", function () {
        if (!VK.docId) { VK.toast("Open a PDF first, so the file has a link."); return; }
        var url = location.origin + "/reader/editor?id=" + VK.docId;
        (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { VK.toast("Link copied. People in your team can open it after signing in."); }, function () { VK.toast(url); });
    });

    // ================= what reader-pro.js (edit, convert, protect, smart tools) uses =================
    /** Put changed PDF bytes in the file and keep marks, notes and bookmarks where they are (the pages stay the same). Undo brings the old PDF back. */
    function applyBytes(bytes, message, keepForms, remap) {
        var s = st();
        var snap = snapPages();
        if (!keepForms) s.forms = {};
        if (remap) remap(s);
        undoStack.push({ pages: snap });
        var n = RD.cur();
        return RD.replacePdf(bytes).then(function () { s.pages = RD.sizes().length; RD.refreshLists(); countMarks(); RD.goTo(Math.min(n, RD.sizes().length), true); if (message) VK.toast(message); });
    }
    RD.tools = {
        st: st, marks: marks, byId: byId, addMark: addMark, removeMark: removeMark, paint: paint, paintAll: paintAll, countMarks: countMarks,
        setTool: setTool, tool: function () { return tool; }, select: function (id) { selId = id; paintAll(); }, toPage: toPage, pageAt: pageAt, overlay: overlay,
        editText: editText, measure: measure, fontCss: fontCss, ink: function () { return inkColor; }, size: function () { return SIZES[size]; },
        place: function (p) { pendingSign = p; setTool("sign"); }, pending: function () { return pendingSign; },
        pdfLib: pdfLib, hexRgb: hexRgb, baseBytes: baseBytes, originalBytes: originalBytes, viewports: viewports, textImage: textImage,
        pageImage: pageImage, buildMarked: buildMarked, buildPictures: buildPictures, parseRange: parseRange, newSaveContent: newSaveContent,
        applyBytes: applyBytes, needPdf: needPdf, canChangePages: canChangePages, undoPush: function (u) { undoStack.push(u); },
        hasExtras: hasExtras, serverPages: serverPages, sendPictures: sendPictures, snapPages: snapPages, num: num, uid: uid, esc: esc, IMG: IMG, finishBox: {}, beforeSave: null
    };
    pagesEl.addEventListener("click", function (e) {
        if (tool !== "edittext" || !RD.tools.onEditClick) return;
        var n = pageAt(e.clientX, e.clientY); if (!n) return;
        var p = toPage(n, e.clientX, e.clientY); if (p) RD.tools.onEditClick(n, p, e);
    });

    // keep the overlays right after a turn of the view
    RD.on("built", function () { if (selId && !byId(selId)) selId = null; });
})();
