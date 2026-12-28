/* Shashwat Reader · pro tools on top of reader.js and reader-tools.js (they give window.RD and RD.tools).
   Edit:     change the PDF's own text, whiteout, stamps, a company seal, pictures, header and footer, page numbers,
             watermark, blank pages.
   Convert:  to Akshara Pages, Hrishikesha Workbook (tables) and Vishwaroopa Slides; pictures to PDF; make smaller.
   Protect:  password and permissions, digital signature with a .pfx (server, PDFsharp), redaction with auto-find of
             Aadhaar, PAN, phone, email and bank numbers, remove hidden data.
   Smart:    make searchable (OCR, English and Hindi, tesseract.js on this computer), compare two versions, translate,
             summary and questions (a server you set up; a quick summary on this computer otherwise), make a form.
   Review:   download with real PDF comments, send for signature with an audit trail, live review together.
   All page work happens in the browser with pdf-lib, loaded on demand; ES5 only (the bundle is minified by NUglify). */
(function () {
    "use strict";
    var RD = window.RD; if (!RD || !RD.tools) return;
    var T = RD.tools, lib = window.pdfjsLib;
    var $ = function (id) { return document.getElementById(id); };
    var esc = T.esc, num = T.num;
    function st() { return RD.state(); }
    function need() { return T.needPdf(); }
    function canChange() { return T.canChangePages(); }
    function open(id) { var d = $(id); if (d && !d.open) d.showModal(); return d; }
    function shut(id) { var d = $(id); if (d && d.open) VK.closeDialog(d); }
    function title() { return (($("docTitle") || {}).value || "Untitled").trim() || "Untitled"; }
    function token() { var t = document.querySelector('input[name="__RequestVerificationToken"]'); return t ? t.value : ""; }
    function postJson(url, obj) {
        return fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "RequestVerificationToken": token() }, body: JSON.stringify(obj) })
            .then(function (r) { return r.json(); });
    }
    /** Posts a form; answers { bytes } for a PDF, or the JSON the server sent. */
    function postForm(url, fd) {
        return fetch(url, { method: "POST", headers: { "RequestVerificationToken": token() }, body: fd }).then(function (r) {
            var ct = r.headers.get("Content-Type") || "";
            if (r.ok && ct.indexOf("application/pdf") >= 0) return r.arrayBuffer().then(function (b) { return { ok: true, bytes: new Uint8Array(b) }; });
            return r.json().catch(function () { return { ok: false, error: "The server answered " + r.status + "." }; });
        });
    }
    function ask(head, text, yes, then) {
        if (window.confirmMessageBox) confirmMessageBox({ title: head, text: text, confirmText: yes, onConfirm: then });
        else if (window.confirm(text)) then();
    }
    function pdfBlob(bytes) { return new Blob([bytes], { type: "application/pdf" }); }
    function pickFiles(accept, multiple) {
        return new Promise(function (ok) {
            var i = document.createElement("input"); i.type = "file"; i.accept = accept; i.multiple = !!multiple; i.hidden = true;
            i.addEventListener("change", function () { ok(Array.prototype.slice.call(i.files || [])); i.remove(); });
            document.body.appendChild(i); i.click();
        });
    }
    function readBytes(file) { return file.arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
    function readDataUrl(file) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsDataURL(file); }); }
    function loadImage(src) { return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = no; im.src = src; }); }
    function today() { return new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); }
    function pageCount() { return RD.sizes().length; }
    function err(e) { return (e && e.message) || String(e || "unknown problem"); }
    function radio(name) { var r = document.querySelector('input[name="' + name + '"]:checked'); return r ? r.value : ""; }
    // the suite's modern drop-down (modern-dropdown-with-label): its value is in the hidden "<id>_value" box
    function ddVal(id) { var h = $(id + "_value"); return h ? h.value : ""; }
    function ddText(id) { var el = $(id), s = el && el.querySelector(".ddwl-option.selected"); return s ? s.textContent : ""; }
    function ddFill(id, items, selected) { if (window.setModernDropdownWithLabelData && $(id)) window.setModernDropdownWithLabelData("#" + id, items, selected); }
    function ddOn(id, fn) { if (window.jQuery && $(id)) window.jQuery("#" + id).on("dropdown:change", function (e, value) { fn(String(value)); }); }
    // typing in a "which pages" box picks its "Some pages" choice (on typing, not on focus: a window gives
    // its first box the focus when it opens, and that must not change the choice); typing the watermark words picks "Words"
    [["printRange", "printWhich", "range"], ["hfRange", "hfWhich", "range"], ["wmRange", "wmWhich", "range"], ["cvRange", "cvWhich", "range"], ["ocrRange", "ocrWhich", "range"], ["wmText", "wmKind", "text"], ["trSel", "trWhich", "sel"]].forEach(function (x) {
        var box = $(x[0]); if (!box) return;
        box.addEventListener("input", function () { var r = document.querySelector('input[name="' + x[1] + '"][value="' + x[2] + '"]'); if (r) r.checked = true; });
    });
    if ($("dscReason")) $("dscReason").setAttribute("list", "dscReasons");
    /** The pages a dialog's "which pages" picker names: all, cur, or a range typed in its box. */
    function whichPages(name, rangeId) {
        var w = radio(name), max = pageCount(), out = [], i;
        if (w === "cur") return [RD.cur()];
        if (w === "range") return T.parseRange($(rangeId).value, max);
        for (i = 1; i <= max; i++) out.push(i);
        return out;
    }
    function progress(id, done, total, text) {
        var el = $(id); if (!el) return;
        el.hidden = false;
        el.querySelector("i").style.width = (total ? Math.round(done * 100 / total) : 0) + "%";
        el.querySelector("span").textContent = text || "";
    }

    var cfg = { ai: false, translate: false, companyCert: false };
    fetch("/reader/tools/config", { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (c) { if (c && c.ok) cfg = c; paintSetupNotes(); }).catch(function () { });

    // ---------------------------------------------------------------- the PDF's own text, with where it is
    var textCache = {};
    RD.on("loaded", function () { textCache = {}; });
    /** Text pieces of page n in page units (top-left origin): { str, x, y, w, h, fs, base, font, bold, italic, flat }. */
    function textItems(n) {
        return textCache[n] || (textCache[n] = itemsOf(RD.pdf(), n));
    }
    /** The same for a page of any PDF that pdf.js has open. */
    function itemsOf(pdf, n) {
        return pdf.getPage(n).then(function (page) {
            var vp = page.getViewport({ scale: 1 });
            return page.getTextContent().then(function (tc) {
                return tc.items.filter(function (it) { return it.str && /\S/.test(it.str); }).map(function (it) {
                    var tx = lib.Util.transform(vp.transform, it.transform);
                    var fh = Math.sqrt(tx[2] * tx[2] + tx[3] * tx[3]) || 10;
                    var flat = Math.abs(tx[1]) < 0.01 * fh && tx[0] > 0;
                    var style = tc.styles[it.fontName] || {}, real = "";
                    try { var fo = page.commonObjs.has(it.fontName) && page.commonObjs.get(it.fontName); real = (fo && (fo.name || "")) || ""; } catch (e) { }
                    var fam = String(style.fontFamily || "") + " " + real;
                    return {
                        str: it.str, x: tx[4], base: tx[5], y: tx[5] - fh * 0.86, w: flat ? it.width * vp.scale : fh * it.str.length * 0.5, h: fh * 1.12, fs: fh, flat: flat,
                        font: /mono|courier|consol/i.test(fam) ? "mono" : /serif|times|georgia|garamond|cambria|book/i.test(fam) && !/sans/i.test(fam) ? "serif" : "sans",
                        bold: /bold|black|heavy|semibold|demi/i.test(real), italic: /italic|oblique/i.test(real)
                    };
                });
            });
        });
    }
    /** Lines of page n: pieces on the same baseline joined, left to right. */
    function textLines(n) {
        return textItems(n).then(function (items) { return joinLines(items, n); });
    }
    function joinLines(items, n) {
            var list = items.filter(function (i) { return i.flat; }).slice().sort(function (a, b) { return a.base - b.base || a.x - b.x; }), lines = [];
            list.forEach(function (it) {
                var l = lines[lines.length - 1];
                if (l && Math.abs(l.base - it.base) < Math.max(l.fs, it.fs) * 0.45) { l.items.push(it); l.fs = Math.max(l.fs, it.fs); }
                else lines.push({ base: it.base, fs: it.fs, items: [it] });
            });
            lines.forEach(function (l) {
                l.items.sort(function (a, b) { return a.x - b.x; });
                var text = "", last = null;
                l.items.forEach(function (it) {
                    if (last) { var gap = it.x - (last.x + last.w); if (gap > it.fs * 0.18 && !/\s$/.test(text) && !/^\s/.test(it.str)) text += gap > it.fs * 2.5 ? "\t" : " "; }
                    it.at = text.length; text += it.str; last = it;
                });
                l.text = text; l.x = l.items[0].x; l.right = last.x + last.w; l.y = l.base - l.fs * 0.86; l.page = n;
                l.bold = l.items.every(function (i) { return i.bold; });
            });
            return lines;
    }
    /** All the text of some pages, with [Page N] markers. */
    function allText(list) {
        var out = [], k = 0;
        var step = function () {
            if (k >= list.length) return Promise.resolve(out.join("\n\n"));
            var n = list[k++];
            return textLines(n).then(function (lines) { out.push("[Page " + n + "]\n" + lines.map(function (l) { return l.text.replace(/\t/g, "  "); }).join("\n")); }).then(step);
        };
        return step();
    }
    function pagesAll() { var a = []; for (var i = 1; i <= pageCount(); i++) a.push(i); return a; }
    /** Where some letters of a piece are: [x, y, w, h] in page units (letters are taken as equal width). */
    var mctx = document.createElement("canvas").getContext("2d");
    function subRect(it, from, to) {
        mctx.font = (it.bold ? "bold " : "") + "100px " + (it.font === "serif" ? "Georgia, 'Times New Roman', serif" : it.font === "mono" ? "Consolas, 'Courier New', monospace" : "Arial, Helvetica, sans-serif");
        var full = mctx.measureText(it.str).width || 1, k = it.w / full;
        var a = mctx.measureText(it.str.slice(0, from)).width * k, b = mctx.measureText(it.str.slice(0, to)).width * k;
        return [num(it.x + a - 1), num(it.y - 0.5), num(b - a + 2), num(it.h + 1)];
    }

    /** The colour of the paper around a box (so whiteout and edited text match coloured pages). */
    function paperColour(n, x, y, w, h) {
        var el = RD.pageEls()[n - 1], c = el && el.querySelector("canvas");
        if (!c || RD.rotation()) return "#ffffff";
        var k = c.width / RD.sizes()[n - 1].w, x2 = c.getContext("2d"), seen = {}, best = "#ffffff", bestN = 0;
        var pts = [[x - 2, y + h / 2], [x + w + 2, y + h / 2], [x + w / 2, y - 1.5], [x + w / 2, y + h + 1.5], [x - 2, y - 1.5], [x + w + 2, y + h + 1.5], [x + w * 0.25, y - 1.5], [x + w * 0.75, y + h + 1.5]];
        pts.forEach(function (p) {
            var px = Math.round(p[0] * k), py = Math.round(p[1] * k);
            if (px < 0 || py < 0 || px >= c.width || py >= c.height) return;
            try {
                var d = x2.getImageData(px, py, 1, 1).data;
                var hex = "#" + [d[0], d[1], d[2]].map(function (v) { v = Math.min(255, Math.round(v / 8) * 8); return (v < 16 ? "0" : "") + v.toString(16); }).join("");
                seen[hex] = (seen[hex] || 0) + 1; if (seen[hex] > bestN) { bestN = seen[hex]; best = hex; }
            } catch (e) { }
        });
        return best;
    }

    // ================================================================ EDIT
    // ---- edit the PDF's own text: click a line, it is covered and written again with your words
    VK.on("editText", function () { if (!need()) return; RD.paraMode = false; T.setTool(T.tool() === "edittext" ? "select" : "edittext"); });
    /** The colour the letters in a box are drawn in: what differs most from the paper. */
    function inkColour(n, x, y, w, h) {
        var el = RD.pageEls()[n - 1], c = el && el.querySelector("canvas"); if (!c || RD.rotation()) return "#000000";
        try {
            var k = c.width / RD.sizes()[n - 1].w, d = c.getContext("2d").getImageData(Math.max(0, Math.round(x * k)), Math.max(0, Math.round(y * k)), Math.max(1, Math.round(Math.min(w, 260) * k)), Math.max(1, Math.round(h * k))).data, paper = T.hexParts(paperColour(n, x, y, w, h)), far = 60, best = null;
            for (var i = 0; i < d.length; i += 4) { var f = Math.abs(d[i] - paper[0]) + Math.abs(d[i + 1] - paper[1]) + Math.abs(d[i + 2] - paper[2]); if (f > far) { far = f; best = [d[i], d[i + 1], d[i + 2]]; } }
            return best ? "#" + best.map(function (v) { return (v < 16 ? "0" : "") + v.toString(16); }).join("") : "#000000";
        } catch (e) { return "#000000"; }
    }
    T.hexParts = function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16) || 0; }); };
    T.onEditClick = function (n, p) {
        if (RD.paraMode && T.onParaClick) { T.onParaClick(n, p); return; }
        textItems(n).then(function (items) {
            var hit = null, d = 1e9;
            items.forEach(function (it) {
                if (!it.flat) return;
                if (p[0] >= it.x - 1.5 && p[0] <= it.x + it.w + 1.5 && p[1] >= it.y - 1 && p[1] <= it.y + it.h + 1) {
                    var dd = Math.abs(p[1] - (it.y + it.h / 2)); if (dd < d) { d = dd; hit = it; }
                }
            });
            if (!hit) { VK.toast("There's no PDF text just there. Click on a line of text, or use Whiteout to cover a picture and type over it."); return; }
            if (T.marks().some(function (m) { return m.kind === "cover" && m.page === n && m.src0 === hit.x + ":" + hit.base; })) { VK.toast("You changed this line already. Double-click your new text to change it again (switch to Select)."); return; }
            var x = num(hit.x - 0.8), y = num(hit.y), w = num(hit.w + 1.6), h = num(hit.h);
            var m = { page: n, kind: "cover", x: x, y: y, w: w, h: h, w0: w, h0: h, fill: paperColour(n, x, y, w, h), text: hit.str, orig: hit.str, fs: num(hit.fs), font: hit.font, bold: hit.bold, italic: hit.italic, color: inkColour(n, hit.x, hit.y, hit.w, hit.h), src0: hit.x + ":" + hit.base };
            var el = RD.pageEls()[n - 1], r = el.getBoundingClientRect(), k = RD.scale();
            T.editText(n, m, r.left + x * k, r.top + y * k);
        });
    };

    // ---- whiteout: drag a box; double-click it to type in it
    VK.on("whiteout", function () { if (!need()) return; T.setTool(T.tool() === "whiteout" ? "select" : "whiteout"); });
    T.finishBox.whiteout = function (b) {
        b.kind = "cover"; b.fill = paperColour(b.page, b.x, b.y, b.w, b.h); b.w0 = b.w; b.h0 = b.h;
        b.fs = num(Math.max(6, Math.min(24, b.h * 0.62))); b.color = "#000000"; b.text = "";
        var m = T.addMark(b); T.setTool("select"); T.select(m.id);
        VK.toast("Covered. Double-click the box to type new words in it, drag the corner to size it.");
    };

    // ---- stamps, seal and pictures
    var STAMPS = [
        { t: "APPROVED", c: "#1E8E4E" }, { t: "PAID", c: "#1E8E4E" }, { t: "RECEIVED", c: "#2B6CD9" }, { t: "VERIFIED", c: "#2B6CD9" },
        { t: "REJECTED", c: "#C0392B" }, { t: "CONFIDENTIAL", c: "#C0392B" }, { t: "DRAFT", c: "#6B6F8F" }, { t: "COPY", c: "#6B6F8F" },
        { t: "FOR REVIEW", c: "#B26A00" }, { t: "URGENT", c: "#C0392B" }, { t: "SIGN HERE", c: "#B0306E" }, { t: "ORIGINAL", c: "#16205E" }
    ];
    function roundRect(x, X, Y, W, H, R) { x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath(); }
    /** A rubber-stamp picture: word in capitals in a double border, with the date and name under it when asked. */
    function stampPng(text, colour, sub) {
        var c = document.createElement("canvas"), x = c.getContext("2d"), F = 120;
        x.font = "800 " + F + "px Inter, Segoe UI, Arial, sans-serif";
        var tw = x.measureText(text).width, sw = 0, SF = 44;
        if (sub) { x.font = "600 " + SF + "px Inter, Segoe UI, Arial, sans-serif"; sw = x.measureText(sub).width; }
        var W = Math.ceil(Math.max(tw, sw) + 120), H = sub ? 250 : 190;
        c.width = W; c.height = H;
        x.strokeStyle = colour; x.fillStyle = colour; x.globalAlpha = 0.92;
        x.lineWidth = 12; roundRect(x, 8, 8, W - 16, H - 16, 26); x.stroke();
        x.lineWidth = 4; roundRect(x, 26, 26, W - 52, H - 52, 16); x.stroke();
        x.textAlign = "center"; x.textBaseline = "middle";
        x.font = "800 " + F + "px Inter, Segoe UI, Arial, sans-serif"; x.fillText(text, W / 2, sub ? 104 : H / 2 + 4);
        if (sub) { x.font = "600 " + SF + "px Inter, Segoe UI, Arial, sans-serif"; x.fillText(sub, W / 2, 186); }
        return { src: c.toDataURL("image/png"), ratio: W / H };
    }
    /** A round company seal: the name round the top, a star at the bottom, a word in the middle. */
    function sealPng(name, middle, colour) {
        var S = 600, c = document.createElement("canvas"), x = c.getContext("2d"), cx = S / 2, cy = S / 2;
        c.width = S; c.height = S;
        x.strokeStyle = colour; x.fillStyle = colour; x.globalAlpha = 0.9;
        x.lineWidth = 14; x.beginPath(); x.arc(cx, cy, 284, 0, 7); x.stroke();
        x.lineWidth = 5; x.beginPath(); x.arc(cx, cy, 262, 0, 7); x.stroke();
        x.lineWidth = 5; x.beginPath(); x.arc(cx, cy, 168, 0, 7); x.stroke();
        var t = String(name || "").toUpperCase().slice(0, 48), fs = t.length > 30 ? 40 : t.length > 20 ? 50 : 58;
        x.font = "800 " + fs + "px Inter, Segoe UI, Arial, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
        var R = 215, total = 0, ws = [];
        for (var i = 0; i < t.length; i++) { ws.push(x.measureText(t[i]).width + 3); total += ws[i]; }
        var span = Math.min(Math.PI * 1.45, total / R), a = -Math.PI / 2 - span / 2;
        for (i = 0; i < t.length; i++) {
            var mid = a + ws[i] / R / 2 * (span / (total / R));
            x.save(); x.translate(cx + R * Math.cos(mid), cy + R * Math.sin(mid)); x.rotate(mid + Math.PI / 2); x.fillText(t[i], 0, 0); x.restore();
            a += ws[i] / R * (span / (total / R));
        }
        // star at the bottom
        x.save(); x.translate(cx, cy + 215); x.beginPath();
        for (i = 0; i < 10; i++) { var rr = i % 2 ? 14 : 34, aa = -Math.PI / 2 + i * Math.PI / 5; x.lineTo(rr * Math.cos(aa), rr * Math.sin(aa)); }
        x.closePath(); x.fill(); x.restore();
        var m = String(middle || "").slice(0, 40), lines = m.split(/\s*\n\s*|\s*\|\s*/).slice(0, 3);
        x.font = "700 44px Inter, Segoe UI, Arial, sans-serif";
        lines.forEach(function (l, j) {
            var size = 44; x.font = "700 " + size + "px Inter, Segoe UI, Arial, sans-serif";
            while (x.measureText(l).width > 300 && size > 18) { size -= 2; x.font = "700 " + size + "px Inter, Segoe UI, Arial, sans-serif"; }
            x.fillText(l, cx, cy + (j - (lines.length - 1) / 2) * 52);
        });
        return { src: c.toDataURL("image/png"), ratio: 1 };
    }
    function savedStamps() { try { return JSON.parse(localStorage.getItem("vk-stamps") || "[]"); } catch (e) { return []; } }
    var stampTab = "stamp", stampPick = 0, picture = null;
    function stampTabTo(t) {
        stampTab = t;
        document.querySelectorAll("#stampDialog [data-stamp-tab]").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-stamp-tab") === t); });
        document.querySelectorAll("#stampDialog [data-stamp-pane]").forEach(function (p) { p.hidden = p.getAttribute("data-stamp-pane") !== t; });
        if (t === "seal") drawSeal();
    }
    function stampSub() {
        var parts = []; if ($("stDate").checked) parts.push(today()); if ($("stName").checked && VK.me) parts.push(VK.me);
        return parts.join(" · ");
    }
    function drawStamps() {
        var list = STAMPS.concat(savedStamps()), sub = stampSub();
        $("stGrid").innerHTML = list.map(function (s, i) {
            var p = stampPng(s.t, s.c, sub);
            return "<button type='button' class='" + (i === stampPick ? "on" : "") + "' data-stamp='" + i + "' title='" + esc(s.t) + "'><img src='" + p.src + "' alt='" + esc(s.t) + "'/>" + (i >= STAMPS.length ? "<span class='rd-x' data-stamp-del='" + (i - STAMPS.length) + "' title='Forget this stamp'><i class='fa fa-times'></i></span>" : "") + "</button>";
        }).join("");
    }
    function drawSeal() {
        var p = sealPng($("sealName").value || "Your Company Name", $("sealMid").value || "Authorised Signatory", radio("sealColor") || "#1D3C9E");
        $("sealPrev").src = p.src;
    }
    VK.on("stamp", function (tab) {
        if (!need()) return;
        open("stampDialog");
        if (!$("sealName").value) $("sealName").value = (VK.company || "");
        stampTabTo(tab || "stamp"); drawStamps();
    });
    if ($("stampDialog")) {
        $("stampDialog").addEventListener("click", function (e) {
            var b = e.target.closest("[data-stamp-tab]"); if (b) { stampTabTo(b.getAttribute("data-stamp-tab")); return; }
            var del = e.target.closest("[data-stamp-del]");
            if (del) { e.stopPropagation(); var l = savedStamps(); l.splice(+del.getAttribute("data-stamp-del"), 1); try { localStorage.setItem("vk-stamps", JSON.stringify(l)); } catch (x) { } stampPick = 0; drawStamps(); return; }
            var s = e.target.closest("[data-stamp]"); if (s) { stampPick = +s.getAttribute("data-stamp"); drawStamps(); }
        });
        ["stDate", "stName"].forEach(function (id) { $(id).addEventListener("change", drawStamps); });
        $("stAdd").addEventListener("click", function () {
            var t = $("stText").value.trim().toUpperCase(); if (!t) { VK.toast("Type the words for your stamp."); return; }
            var l = savedStamps().filter(function (s) { return s.t !== t; }); l.push({ t: t.slice(0, 30), c: radio("stColor") || "#C0392B" });
            try { localStorage.setItem("vk-stamps", JSON.stringify(l.slice(-8))); } catch (x) { }
            stampPick = STAMPS.length + Math.min(l.length, 8) - 1; $("stText").value = ""; drawStamps();
        });
        ["sealName", "sealMid"].forEach(function (id) { $(id).addEventListener("input", drawSeal); });
        document.querySelectorAll('input[name="sealColor"]').forEach(function (r) { r.addEventListener("change", drawSeal); });
        $("picFile").addEventListener("change", function () {
            var f = this.files[0]; if (!f) return;
            readDataUrl(f).then(loadImage).then(function (im) {
                var k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement("canvas");
                c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
                var x = c.getContext("2d"); x.drawImage(im, 0, 0, c.width, c.height);
                var clear = $("picClear").checked, png = /png|gif|webp|svg/i.test(f.type) || clear;
                if (clear) {
                    var d = x.getImageData(0, 0, c.width, c.height), a = d.data;
                    for (var i = 0; i < a.length; i += 4) { var l = (a[i] + a[i + 1] + a[i + 2]) / 3; if (l > 225) a[i + 3] = 0; else if (l > 185) a[i + 3] = Math.round(a[i + 3] * (225 - l) / 40); }
                    x.putImageData(d, 0, 0);
                }
                picture = { src: png ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.9), ratio: c.width / c.height };
                $("picPrev").src = picture.src; $("picPrev").hidden = false;
            }).catch(function () { VK.toast("That picture couldn't be read."); });
        });
    }
    VK.on("stampUse", function () {
        var p, kind = "stamp", w = 150, label, done;
        if (stampTab === "stamp") { var s = STAMPS.concat(savedStamps())[stampPick] || STAMPS[0]; p = stampPng(s.t, s.c, stampSub()); label = s.t; done = "Stamp placed. Drag it to move, pull the corner to size it."; }
        else if (stampTab === "seal") { p = sealPng($("sealName").value || "Your Company Name", $("sealMid").value || "Authorised Signatory", radio("sealColor") || "#1D3C9E"); w = 100; label = "Seal"; done = "Seal placed. Drag it to move, pull the corner to size it."; }
        else { if (!picture) { VK.toast("Pick a picture first."); return; } p = picture; kind = "image"; w = 200; label = "Picture"; done = "Picture placed. Drag it to move, pull the corner to size it."; }
        shut("stampDialog");
        T.place({ kind: kind, src: p.src, ratio: p.ratio, w: w, maxH: kind === "image" ? 400 : 130, label: label, done: done, hint: "Click on the page where it goes." });
    });

    // ---- header, footer and page numbers; watermark (written into the pages)
    /** Text as a picture (so Hindi, ₹ and any font work): { src, w, h } in points. */
    function textPng(text, size, colour, font, bold) {
        var k = 4, c = document.createElement("canvas"), x = c.getContext("2d");
        var css = (bold ? "bold " : "") + (size * k) + "px " + (font === "serif" ? "Georgia, 'Times New Roman', serif" : "Inter, Segoe UI, Arial, sans-serif");
        x.font = css; var w = Math.ceil(x.measureText(text).width) + 4 * k, h = Math.ceil(size * 1.35 * k);
        c.width = Math.max(1, w); c.height = h; x.font = css; x.fillStyle = colour; x.textBaseline = "middle"; x.fillText(text, 2 * k, h / 2);
        return { src: c.toDataURL("image/png"), w: c.width / k, h: c.height / k };
    }
    /** Draws a picture on page n at x, y, w, h (page units, top-left origin), whatever way the page is turned. */
    function drawOn(L, page, vp, img, x, y, w, h, opacity) {
        var bl = vp.convertToPdfPoint(x, y + h), br = vp.convertToPdfPoint(x + w, y + h);
        var ang = Math.round(Math.atan2(br[1] - bl[1], br[0] - bl[0]) * 180 / Math.PI);
        page.drawImage(img, { x: bl[0], y: bl[1], width: w, height: h, rotate: L.degrees(ang), opacity: opacity == null ? 1 : opacity });
    }
    function withDoc(work) {
        return Promise.all([T.pdfLib(), T.baseBytes(), T.viewports()]).then(function (r) {
            var L = r[0], vps = r[2];
            return L.PDFDocument.load(r[1], { updateMetadata: false }).then(function (doc) {
                return Promise.resolve(work(L, doc, vps)).then(function () { return doc.save({ useObjectStreams: true }); });
            });
        });
    }
    function fill(t, n, max) {
        return String(t || "").replace(/\{page\}/gi, n).replace(/\{pages\}/gi, max).replace(/\{date\}/gi, today()).replace(/\{file\}/gi, title());
    }
    VK.on("headerFooter", function (preset) {
        if (!canChange()) return;
        if (preset === "numbers") { $("hfBL").value = ""; $("hfBC").value = "Page {page} of {pages}"; $("hfBR").value = ""; }
        open("hfDialog");
    });
    document.querySelectorAll("#hfDialog [data-hf-preset]").forEach(function (b) {
        b.addEventListener("click", function () {
            var p = b.getAttribute("data-hf-preset");
            if (p === "n") { $("hfBC").value = "{page}"; }
            if (p === "nofn") { $("hfBC").value = "Page {page} of {pages}"; }
            if (p === "right") { $("hfBR").value = "{page}"; $("hfBC").value = ""; }
            if (p === "file") { $("hfTL").value = "{file}"; $("hfTR").value = "{date}"; }
        });
    });
    VK.on("hfApply", function () {
        var boxes = ["hfTL", "hfTC", "hfTR", "hfBL", "hfBC", "hfBR"].map(function (id) { return $(id).value.trim(); });
        if (!boxes.some(Boolean)) { VK.toast("Type something in at least one box."); return; }
        var list = whichPages("hfWhich", "hfRange"); if (!list.length) { VK.toast("Type the pages, for example 2-10."); return; }
        var size = +ddVal("hfSize") || 10, colour = ddVal("hfColor") || "#333333", font = ddVal("hfFont") || "sans", margin = +ddVal("hfMargin") || 24;
        var start = Math.max(0, (+$("hfStart").value || 1) - 1), max = pageCount(), skip = $("hfSkip").checked;
        shut("hfDialog"); VK.toast("Adding header and footer…");
        withDoc(function (L, doc, vps) {
            var pages = doc.getPages(), chain = Promise.resolve(), count = list.length + start - (skip && list[0] === 1 ? 1 : 0);
            list.forEach(function (n, idx) {
                if (skip && n === 1) return;
                var no = idx + 1 + start - (skip && list[0] === 1 ? 1 : 0), vp = vps[n - 1], W = vp.width, H = vp.height;
                boxes.forEach(function (t, k) {
                    if (!t) return;
                    chain = chain.then(function () {
                        var im = textPng(fill(t, no, count || max), size, colour, font, false);
                        return doc.embedPng(im.src).then(function (img) {
                            var x = k % 3 === 0 ? margin : k % 3 === 1 ? (W - im.w) / 2 : W - margin - im.w;
                            var y = k < 3 ? margin * 0.6 : H - margin * 0.6 - im.h;
                            drawOn(L, pages[n - 1], vp, img, x, y, im.w, im.h);
                        });
                    });
                });
            });
            return chain;
        }).then(function (bytes) { return T.applyBytes(bytes, "Header and footer added to " + list.length + (list.length === 1 ? " page" : " pages") + ". Undo (Ctrl+Z) takes them off."); })
            .catch(function (e) { VK.toast("Couldn't add them: " + err(e)); });
    });

    var wmPicture = null;
    VK.on("watermark", function () { if (!canChange()) return; open("wmDialog"); });
    $("wmFile") && $("wmFile").addEventListener("change", function () {
        var f = this.files[0]; if (!f) return;
        readDataUrl(f).then(loadImage).then(function (im) {
            var k = Math.min(1, 1400 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = im.width * k; c.height = im.height * k;
            c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); wmPicture = { src: c.toDataURL("image/png"), ratio: c.width / c.height };
            var r = document.querySelector('input[name="wmKind"][value="pic"]'); if (r) r.checked = true;
        });
    });
    /** The watermark drawn already turned, so it lies on the page straight. */
    function wmPng(text, colour, angle) {
        var c = document.createElement("canvas"), x = c.getContext("2d"), F = 200;
        x.font = "800 " + F + "px Inter, Segoe UI, Arial, sans-serif";
        var w = x.measureText(text).width + 40, h = F * 1.25, a = angle * Math.PI / 180;
        var W = Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a)), H = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a));
        c.width = Math.ceil(W); c.height = Math.ceil(H);
        x.translate(W / 2, H / 2); x.rotate(-a); x.font = "800 " + F + "px Inter, Segoe UI, Arial, sans-serif"; x.fillStyle = colour; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 0, 0);
        return { src: c.toDataURL("image/png"), ratio: W / H, textW: w, W: W };
    }
    VK.on("wmApply", function () {
        var kind = radio("wmKind") || "text", text = $("wmText").value.trim();
        if (kind === "text" && !text) { VK.toast("Type the watermark words."); return; }
        if (kind === "pic" && !wmPicture) { VK.toast("Pick a picture for the watermark."); return; }
        var list = whichPages("wmWhich", "wmRange"); if (!list.length) { VK.toast("Type the pages, for example 1-5."); return; }
        var opacity = (+ddVal("wmOpacity") || 20) / 100, angle = radio("wmAngle") === "flat" ? 0 : 40, tile = $("wmTile").checked, scale = +ddVal("wmSize") || 0.6;
        var pic = kind === "pic" ? wmPicture : wmPng(text, ddVal("wmColor") || "#9AA0B4", angle);
        shut("wmDialog"); VK.toast("Adding the watermark…");
        withDoc(function (L, doc, vps) {
            var pages = doc.getPages();
            return doc.embedPng(pic.src).then(function (img) {
                list.forEach(function (n) {
                    var vp = vps[n - 1], W = vp.width, H = vp.height;
                    var w = tile ? W * 0.42 : W * scale, h = w / pic.ratio;
                    if (h > H * 0.9) { h = H * 0.9; w = h * pic.ratio; }
                    if (!tile) { drawOn(L, pages[n - 1], vp, img, (W - w) / 2, (H - h) / 2, w, h, opacity); return; }
                    for (var yy = H * 0.04; yy < H; yy += h * 1.25) for (var xx = (Math.round(yy / h) % 2 ? -w / 2 : 0) + W * 0.04; xx < W; xx += w * 1.15) drawOn(L, pages[n - 1], vp, img, xx, yy, w, h, opacity);
                });
            });
        }).then(function (bytes) { return T.applyBytes(bytes, "Watermark added. Undo (Ctrl+Z) takes it off."); })
            .catch(function (e) { VK.toast("Couldn't add the watermark: " + err(e)); });
    });

    // ---- blank page after this one
    function shiftFrom(s, after, by) {
        (s.marks || []).forEach(function (m) { if (m.page > after) m.page += by; });
        (s.notes || []).forEach(function (x) { if (x.page > after) x.page += by; });
        s.bookmarks = (s.bookmarks || []).map(function (p) { return p > after ? p + by : p; });
    }
    VK.on("insertBlank", function () {
        if (!canChange()) return;
        var n = RD.cur(), sz = RD.sizes()[n - 1];
        withDoc(function (L, doc) { doc.insertPage(n, [sz.w, sz.h]); })
            .then(function (bytes) { return T.applyBytes(bytes, null, false, function (s) { shiftFrom(s, n, 1); }); })
            .then(function () { RD.goTo(n + 1, true); VK.toast("Blank page added after page " + n + ". Undo (Ctrl+Z) takes it out."); })
            .catch(function (e) { VK.toast("Couldn't add the page: " + err(e)); });
    });

    // ================================================================ CONVERT
    function saveAs(app, obj, name) {
        return fetch("/" + app + "/editor/save", { method: "POST", headers: { "Content-Type": "application/json", "RequestVerificationToken": token() }, body: JSON.stringify({ documentId: null, title: name, content: JSON.stringify(obj) }) })
            .then(function (r) { return r.json(); });
    }
    function opened(app, res, what) {
        if (res && res.ok) { window.open("/" + app + "/editor?id=" + res.id, "_blank"); VK.toast(what + " It opens in a new tab and is in Recent files."); }
        else VK.toast((res && res.error) || "Couldn't save the new file.");
    }
    var convTo = "pages";
    VK.on("convert", function (to) {
        if (!need()) return;
        if (RD.locked) { VK.toast("This PDF is locked with a password. Take the lock off first (Protect, Remove password)."); }
        convTo = to || "pages";
        document.querySelectorAll('input[name="cvTo"]').forEach(function (r) { r.checked = r.value === convTo; });
        $("cvName").value = title();
        var r = document.querySelector('input[name="cvWhich"][value="' + (to === "table" ? "cur" : "all") + '"]'); if (r) r.checked = true;
        if (to === "table") { document.querySelector('input[name="cvTo"][value="workbook"]').checked = true; }
        syncConv(); open("convDialog");
    });
    function syncConv() { var t = radio("cvTo"); document.querySelectorAll("#convDialog [data-cv-only]").forEach(function (e) { e.hidden = e.getAttribute("data-cv-only") !== t; }); }
    document.querySelectorAll('input[name="cvTo"]').forEach(function (r) { r.addEventListener("change", syncConv); });
    VK.on("convGo", function () {
        var to = radio("cvTo"), list = whichPages("cvWhich", "cvRange"), name = $("cvName").value.trim() || title();
        if (!list.length) { VK.toast("Type the pages, for example 1-3."); return; }
        shut("convDialog");
        VK.toast("Reading " + list.length + (list.length === 1 ? " page" : " pages") + "…");
        var job = to === "workbook" ? toWorkbook(list, name, $("cvSheets").checked) : to === "slides" ? toSlides(list, name, $("cvNotes").checked) : toPages(list, name);
        job.catch(function (e) { VK.toast("Couldn't convert it: " + err(e)); });
    });

    // ---- to Akshara Pages: headings, paragraphs and lists from the text and its sizes
    function toPages(list, name) {
        var out = [], all = [];
        return Promise.all(list.map(textLines)).then(function (pages) {
            pages.forEach(function (lines) { lines.forEach(function (l) { all.push(l.fs); }); });
            all.sort(function (a, b) { return a - b; });
            var body = all.length ? all[Math.floor(all.length / 2)] : 11, empty = 0;
            pages.forEach(function (lines, pi) {
                if (!lines.length) { empty++; return; }
                if (out.length) out.push('<hr class="pg-pagebreak">');
                var para = null, listOpen = false, lastLine = null, table = null;
                var flush = function () { if (para) { out.push(para.tag === "li" ? "<li>" + para.html + "</li>" : "<" + para.tag + ">" + para.html + "</" + para.tag + ">"); para = null; } };
                var endTable = function () { if (table) { out.push("<table class='pg-table' style='width:100%;border-collapse:collapse'><tbody>" + table.join("") + "</tbody></table>"); table = null; } };
                lines.forEach(function (l) {
                    // a line with wide gaps is a table row: its pieces become cells
                    if (/\t/.test(l.text) && l.text.split("\t").filter(function (c) { return c.trim(); }).length >= 2) {
                        flush(); if (listOpen) { out.push("</" + listOpen + ">"); listOpen = false; }
                        var cells = l.text.split("\t").map(function (c) { return c.trim(); });
                        (table = table || []).push("<tr>" + cells.map(function (c) { return (l.bold ? "<th style='border:1px solid #c9ccdc;padding:4px 6px;text-align:left'>" : "<td style='border:1px solid #c9ccdc;padding:4px 6px'>") + esc(c) + (l.bold ? "</th>" : "</td>"); }).join("") + "</tr>");
                        lastLine = l; return;
                    }
                    endTable();
                    var t = l.text.replace(/\t/g, "    ").replace(/\s+$/, ""); if (!t.trim()) return;
                    var tag = l.fs >= body * 1.6 ? "h1" : l.fs >= body * 1.25 ? "h2" : (l.bold && t.length < 90 && l.fs >= body * 0.95) ? "h3" : "p";
                    var bullet = /^\s*([•●▪◦‣\-–]|\(?\d{1,2}[.)]|\(?[a-z][.)])\s+/.exec(t);
                    var gap = lastLine ? (l.base - lastLine.base) : 0;
                    var newPara = !para || para.tag !== tag || tag !== "p" || gap > l.fs * 1.75 || gap < 0 || bullet || (lastLine && /[.:?!]$/.test(lastLine.text.trim()) && l.x > lastLine.x + l.fs * 1.5);
                    if (bullet) {
                        flush(); if (!listOpen) { out.push(/\d/.test(bullet[1]) ? "<ol>" : "<ul>"); listOpen = /\d/.test(bullet[1]) ? "ol" : "ul"; }
                        para = { tag: "li", html: esc(t.slice(bullet[0].length)) };
                    } else if (para && para.tag === "li" && !newPara) para.html += " " + esc(t.trim());
                    else if (para && para.tag === "li" && gap < l.fs * 1.5 && l.x > lastLine.x + 2) para.html += " " + esc(t.trim());
                    else {
                        if (listOpen) { flush(); out.push("</" + listOpen + ">"); listOpen = false; }
                        if (newPara) { flush(); para = { tag: tag, html: (l.bold && tag === "p" ? "<b>" + esc(t.trim()) + "</b>" : esc(t.trim())) }; }
                        else para.html = para.html.replace(/-$/, "") + (/-$/.test(para.html) ? "" : " ") + esc(t.trim());
                    }
                    lastLine = l;
                });
                flush(); endTable(); if (listOpen) out.push("</" + listOpen + ">");
            });
            if (!out.length) throw new Error(empty ? "these pages have no text. They may be scanned: run Make searchable (OCR) first." : "no text found");
            var obj = { html: out.join("\n"), pageSize: "A4", orientation: "portrait", margins: "normal", columns: 1, header: "", footer: "", showHeader: true, pageNumbers: "none", watermark: "" };
            return saveAs("pages", obj, name).then(function (res) { opened("pages", res, "Akshara Pages document made from " + list.length + (list.length === 1 ? " page." : " pages.")); });
        });
    }

    // ---- to Hrishikesha Workbook: rows and columns from where the words sit
    function colName(i) { var s = ""; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
    function cellValue(t) {
        var v = t.trim();
        if (/^[₹$€£]?\s?\(?-?[\d,]+(\.\d+)?\)?$/.test(v) && /\d/.test(v)) {
            var neg = /^\(.*\)$/.test(v.replace(/[₹$€£\s]/g, "")) || /-/.test(v);
            var n = v.replace(/[₹$€£,()\s-]/g, "");
            if (n && !isNaN(+n) && !(n.length > 1 && n[0] === "0" && n.indexOf(".") < 0) && n.length < 16) return (neg ? "-" : "") + n;
        }
        return /^[=+@]/.test(v) ? "'" + v : v;
    }
    /** Rows and columns of one page: cells are words close together; columns are cells that line up. */
    function pageTable(lines) {
        var rows = lines.map(function (l) {
            var cells = [], cur = null, prev = null;
            l.items.forEach(function (it) {
                if (cur && it.x - (prev.x + prev.w) < it.fs * 0.9) { cur.text += (/\s$/.test(cur.text) || it.x - (prev.x + prev.w) < it.fs * 0.15 ? "" : " ") + it.str; cur.x2 = it.x + it.w; cur.bold = cur.bold && it.bold; }
                else { cur = { text: it.str, x1: it.x, x2: it.x + it.w, bold: it.bold }; cells.push(cur); }
                prev = it;
            });
            return { cells: cells, base: l.base, fs: l.fs };
        });
        var W = 0; rows.forEach(function (r) { r.cells.forEach(function (c) { W = Math.max(W, c.x2); }); });
        // columns: spans of x that cells of many-cell rows cover, joined when they overlap
        var spans = [];
        rows.forEach(function (r) { if (r.cells.length < 2) return; r.cells.forEach(function (c) { spans.push([c.x1, c.x2]); }); });
        spans.sort(function (a, b) { return a[0] - b[0]; });
        var cols = [];
        spans.forEach(function (s) { var l = cols[cols.length - 1]; if (l && s[0] <= l[1] + 2) l[1] = Math.max(l[1], s[1]); else cols.push([s[0], s[1]]); });
        if (!cols.length) cols = [[0, W]];
        return rows.map(function (r) {
            var out = {};
            r.cells.forEach(function (c) {
                var best = 0, bestD = 1e9, mid = (c.x1 + c.x2) / 2;
                cols.forEach(function (col, i) { var d = mid < col[0] ? col[0] - mid : mid > col[1] ? mid - col[1] : 0; if (d < bestD) { bestD = d; best = i; } });
                if (r.cells.length === 1 && c.x2 - c.x1 > W * 0.5) best = 0;
                while (out[best] && best < cols.length + 20) best++;
                out[best] = c;
            });
            return out;
        });
    }
    function sheetFrom(name, tables) {
        var cells = {}, r = 0, maxC = 0, widths = {};
        tables.forEach(function (rows, ti) {
            if (ti && rows.length) r++;
            rows.forEach(function (row, ri) {
                r++;
                Object.keys(row).forEach(function (k) {
                    var c = row[k], ci = +k, addr = colName(ci) + r, cell = { input: cellValue(c.text) };
                    if (c.bold || ri === 0 && Object.keys(row).length > 1) cell.bold = true;
                    cells[addr] = cell; maxC = Math.max(maxC, ci + 1);
                    widths[ci] = Math.max(widths[ci] || 64, Math.min(360, c.text.length * 7.5 + 16));
                });
            });
        });
        var colW = {}; Object.keys(widths).forEach(function (k) { colW[k] = Math.round(widths[k]); });
        return { name: name.slice(0, 31), rows: Math.max(100, r + 20), cols: Math.max(26, maxC + 2), cells: cells, colW: colW, rowH: {}, hiddenRows: [], hiddenCols: [], merges: [], freezeRows: 0, freezeCols: 0, gridlines: true, headings: true, comments: {}, tables: [], charts: [], images: [], rules: [], validations: [], filterOut: {} };
    }
    function toWorkbook(list, name, perPage) {
        return Promise.all(list.map(textLines)).then(function (pages) {
            var tables = pages.map(pageTable);
            if (!tables.some(function (t) { return t.length; })) throw new Error("these pages have no text. They may be scanned: run Make searchable (OCR) first.");
            var sheets = perPage ? tables.map(function (t, i) { return sheetFrom("Page " + list[i], [t]); }) : [sheetFrom("Sheet1", tables)];
            return saveAs("workbook", { sheets: sheets, names: {}, versions: [] }, name).then(function (res) { opened("workbook", res, "Workbook made from " + list.length + (list.length === 1 ? " page." : " pages.")); });
        });
    }

    // ---- to Vishwaroopa Slides: each page a slide, its text in the speaker notes
    function toSlides(list, name, notes) {
        var slides = [], k = 0;
        var step = function () {
            if (k >= list.length) return Promise.resolve();
            var n = list[k++];
            VK.toast("Making slide " + k + " of " + list.length + "…");
            return T.pageImage(n, 110, true).then(function (r) {
                var src = r.canvas.toDataURL("image/jpeg", 0.82), a = r.w / r.h, S = 16 / 9, W = 100, H = 100;
                if (a < S) W = a / S * 100; else H = S / a * 100;
                return (notes ? RD.pageText(n) : Promise.resolve("")).then(function (t) {
                    slides.push({ id: "s" + T.uid(), layout: "blank", notes: String(t || "").slice(0, 4000), hidden: false, comments: [], ink: [],
                        boxes: [{ id: "b" + T.uid(), kind: "image", x: num((100 - W) / 2), y: num((100 - H) / 2), w: num(W), h: num(H), rot: 0, html: "", fontSize: 24, opacity: 1, src: src, alt: "Page " + n, line: "#D5D8E6", lineW: 1, shadow: true }] });
                });
            }).then(step);
        };
        return step().then(function () {
            var obj = { theme: "white", variant: 0, size: "16:9", footer: { slideNumber: false, date: false, text: null, notOnTitle: true }, loop: false, slides: slides, versions: [] };
            return saveAs("slides", obj, name).then(function (res) { opened("slides", res, "Slides made: " + slides.length + (slides.length === 1 ? " slide." : " slides.")); });
        });
    }

    // ---- pictures (and text files) to a new PDF
    VK.on("imagesToPdf", function () {
        pickFiles("image/*,.txt,text/plain", true).then(function (files) {
            if (!files.length) return;
            var pagesz = radio("imgSize") || "a4";
            VK.toast("Making a PDF from " + files.length + (files.length === 1 ? " file…" : " files…"));
            T.pdfLib().then(function (L) {
                return L.PDFDocument.create().then(function (doc) {
                    var chain = Promise.resolve();
                    files.forEach(function (f) {
                        chain = chain.then(function () {
                            if (/^text\/|\.txt$/i.test(f.type || f.name)) return f.text().then(function (t) { return textPages(L, doc, t); });
                            return readDataUrl(f).then(loadImage).then(function (im) {
                                var c = document.createElement("canvas"), k = Math.min(1, 3000 / Math.max(im.width, im.height)); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
                                var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
                                return doc.embedJpg(c.toDataURL("image/jpeg", 0.9)).then(function (img) {
                                    var land = c.width > c.height, A4 = land ? [841.89, 595.28] : [595.28, 841.89];
                                    var pw = pagesz === "fit" ? c.width * 0.75 / k : A4[0], ph = pagesz === "fit" ? c.height * 0.75 / k : A4[1], m = pagesz === "fit" ? 0 : 24;
                                    var s = Math.min((pw - 2 * m) / c.width, (ph - 2 * m) / c.height), w = c.width * s, h = c.height * s;
                                    doc.addPage([pw, ph]).drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
                                });
                            }).catch(function () { VK.toast(f.name + " couldn't be read, so it was left out."); });
                        });
                    });
                    return chain.then(function () { if (!doc.getPageCount()) throw new Error("none of the files could be read"); return doc.save(); });
                });
            }).then(function (bytes) {
                var name = files.length === 1 ? files[0].name.replace(/\.[^.]+$/, "") : "Pictures " + today();
                return T.newSaveContent({ fileName: name + ".pdf", pdfBytes: bytes, pages: 0, lastPage: 1, zoom: 0, bookmarks: [], notes: [], marks: [] }, name)
                    .then(function (res) { if (res && res.ok) { window.open("/reader/editor?id=" + res.id, "_blank"); VK.toast("PDF made. It opens in a new tab and is in Recent files."); } else VK.toast((res && res.error) || "Couldn't save the PDF."); });
            }).catch(function (e) { VK.toast("Couldn't make the PDF: " + err(e)); });
        });
    });
    /** Plain text on A4 pages (drawn as pictures of the text, so every script works). */
    function textPages(L, doc, text) {
        var W = 595.28, H = 841.89, M = 56, size = 11, lh = size * 1.45, k = 3;
        var c = document.createElement("canvas"), x = c.getContext("2d"); x.font = (size * k) + "px Inter, Segoe UI, Arial, sans-serif";
        var lines = [];
        String(text).replace(/\r/g, "").split("\n").forEach(function (para) {
            var words = para.split(/(\s+)/), line = "";
            words.forEach(function (w) { if (x.measureText(line + w).width / k > W - 2 * M && line) { lines.push(line); line = w.replace(/^\s+/, ""); } else line += w; });
            lines.push(line);
        });
        var per = Math.floor((H - 2 * M) / lh), chain = Promise.resolve();
        for (var p = 0; p < lines.length; p += per) (function (chunk) {
            chain = chain.then(function () {
                c.width = (W - 2 * M) * k; c.height = (H - 2 * M) * k; x.font = (size * k) + "px Inter, Segoe UI, Arial, sans-serif"; x.fillStyle = "#1d1f3a"; x.textBaseline = "top";
                chunk.forEach(function (l, i) { x.fillText(l, 0, i * lh * k); });
                return doc.embedPng(c.toDataURL("image/png")).then(function (img) { doc.addPage([W, H]).drawImage(img, { x: M, y: M, width: W - 2 * M, height: H - 2 * M }); });
            });
        })(lines.slice(p, p + per));
        return chain;
    }
    VK.on("officeToPdf", function () { open("officeDialog"); });

    // ---- make smaller
    var squeezed = null;
    VK.on("compress", function () {
        if (!need()) return; if (RD.locked) { VK.toast("This PDF is locked with a password. Take the lock off first."); return; }
        squeezed = null; $("cmpResult").hidden = true; $("cmpNow").textContent = RD.bytesText(st().sizeBytes); open("compressDialog");
    });
    VK.on("compressGo", function () {
        var how = radio("cmpHow") || "light", before = st().sizeBytes, job;
        $("cmpResult").hidden = true;
        if (RD.isFile()) {
            // large-file mode: the server re-saves it (light), or builds it from page pictures this page makes one at a time
            var all = []; for (var p = 1; p <= pageCount(); p++) all.push(p);
            if (how === "light") job = T.serverPages(all.map(function (n) { return { src: 0, i: n - 1 }; }), { compress: true });
            else job = T.sendPictures(all, how === "strong" ? 130 : 96, how === "strong" ? 0.72 : 0.55, null, function (k, max, n) { progress("cmpProg", k, max, "Page " + n + " of " + max); })
                .then(function (r) { return RD.big.build({ sources: [], pics: r.t, items: all.map(function (n) { return r.items[n]; }) }); });
            job = job.then(function (r) { return { t: r.t, length: r.size }; });
        }
        else if (how === "light") job = T.pdfLib().then(function (L) { return T.originalBytes().then(function (b) { return L.PDFDocument.load(b, { updateMetadata: false }); }); }).then(function (doc) { return doc.save({ useObjectStreams: true, addDefaultPage: false }); });
        else {
            var dpi = how === "strong" ? 130 : 96, q = how === "strong" ? 0.72 : 0.55, max = pageCount(), n = 0;
            job = T.pdfLib().then(function (L) {
                return L.PDFDocument.create().then(function (doc) {
                    var step = function () {
                        if (++n > max) return doc.save({ useObjectStreams: true });
                        progress("cmpProg", n - 1, max, "Page " + n + " of " + max);
                        return T.pageImage(n, dpi, false).then(function (r) {
                            return doc.embedJpg(r.canvas.toDataURL("image/jpeg", q)).then(function (img) { doc.addPage([r.w, r.h]).drawImage(img, { x: 0, y: 0, width: r.w, height: r.h }); });
                        }).then(step);
                    };
                    return step();
                });
            });
        }
        job.then(function (bytes) {
            $("cmpProg").hidden = true;
            squeezed = bytes;
            var pc = Math.round((1 - bytes.length / before) * 100);
            $("cmpResult").hidden = false;
            $("cmpText").innerHTML = bytes.length >= before
                ? "This PDF is already as small as this way makes it (" + RD.bytesText(bytes.length) + "). Try <b>Strong</b>."
                : "<b>" + RD.bytesText(before) + "</b> → <b>" + RD.bytesText(bytes.length) + "</b>, " + pc + "% smaller." + (how === "light" ? "" : " Pages are now pictures, so their text can't be selected until you run Make searchable.");
            $("cmpUse").disabled = bytes.length >= before;
        }).catch(function (e) { $("cmpProg").hidden = true; VK.toast("Couldn't make it smaller: " + err(e)); });
    });
    $("cmpUse") && $("cmpUse").addEventListener("click", function () {
        if (!squeezed) return; var b = squeezed; shut("compressDialog");
        var msg = "This file now has the smaller PDF. Undo (Ctrl+Z) brings the old one back.";
        if (b.t) {
            var snap = T.snapPages();
            RD.big.attach(b.t).then(function (a) { T.undoPush({ pages: snap }); return RD.useVersion(a.v, a.size); }).then(function () { VK.toast(msg); }, function (e) { VK.toast("Couldn't use it: " + err(e)); });
            squeezed = null; return;
        }
        T.applyBytes(b, msg);
    });
    $("cmpDown") && $("cmpDown").addEventListener("click", function () {
        if (!squeezed) return;
        if (squeezed.t) { location.href = "/reader/pdf/temp?t=" + squeezed.t + "&name=" + encodeURIComponent(title() + " (smaller)"); return; }
        VK.download(pdfBlob(squeezed), title() + " (smaller).pdf");
    });

    // ================================================================ PROTECT
    /** The PDF with everything written in (marks, filled forms, notes), as bytes. */
    function finalBytes() { return T.hasExtras() ? (RD.locked ? T.buildPictures() : T.buildMarked()) : T.originalBytes(); }

    // ---- password and permissions
    VK.on("protect", function () { if (!need()) return; ["prUser", "prUser2", "prOwner"].forEach(function (id) { $(id).value = ""; }); open("protectDialog"); setTimeout(function () { $("prUser").focus(); }, 60); });
    VK.on("protectGo", function () {
        var u = $("prUser").value, u2 = $("prUser2").value, o = $("prOwner").value;
        if (u.length < 4) { VK.toast("Use a password of at least 4 characters."); return; }
        if (u !== u2) { VK.toast("The two passwords aren't the same."); return; }
        VK.toast("Locking a copy…");
        finalBytes().then(function (bytes) {
            var fd = new FormData();
            fd.append("pdf", pdfBlob(bytes), "file.pdf"); fd.append("userPassword", u); fd.append("ownerPassword", o);
            fd.append("print", $("prPrint").checked); fd.append("copy", $("prCopy").checked); fd.append("edit", $("prEdit").checked); fd.append("comment", $("prComment").checked);
            return postForm("/reader/tools/protect", fd);
        }).then(function (res) {
            if (!res.ok) { VK.toast(res.error || "Couldn't lock it."); return; }
            shut("protectDialog");
            VK.download(pdfBlob(res.bytes), title() + " (locked).pdf");
            VK.toast("Locked copy downloaded (AES-256). This file here stays unlocked so you can keep working on it.");
        }).catch(function (e) { VK.toast("Couldn't lock it: " + err(e)); });
    });
    VK.on("unlock", function () {
        if (!need()) return;
        if (!RD.locked) { VK.toast("This PDF has no password."); return; }
        $("ulPw").value = RD.password || ""; open("unlockDialog");
    });
    VK.on("unlockGo", function () {
        T.originalBytes().then(function (b) {
            var fd = new FormData(); fd.append("pdf", pdfBlob(b), "file.pdf"); fd.append("password", $("ulPw").value);
            return postForm("/reader/tools/unlock", fd);
        }, function (e) { return { ok: false, error: "Couldn't take the lock off: " + err(e) }; }).then(function (res) {
            if (!res.ok) { VK.toast(res.error || "Couldn't take the lock off."); return; }
            shut("unlockDialog");
            RD.locked = false; RD.password = null;
            T.applyBytes(res.bytes, "Password taken off. This file now opens without it.", true);
        }).catch(function (e) { VK.toast("Couldn't take the lock off: " + err(e)); });
    });

    // ---- digital signature with a certificate (.pfx / .p12)
    var dscCert = null;
    VK.on("dsc", function () {
        if (!need()) return;
        dscCert = null; $("dscInfo").hidden = true; $("dscPw").value = ""; $("dscFile").value = "";
        $("dscCompanyRow").hidden = !cfg.companyCert; if (cfg.companyCert) $("dscCompanyName").textContent = cfg.companyCertName || "the company certificate";
        $("dscCompany").checked = false; syncDsc(); open("dscDialog");
    });
    function syncDsc() { var co = $("dscCompany").checked; $("dscOwn").hidden = co; if (co) checkCert(); }
    $("dscCompany") && $("dscCompany").addEventListener("change", syncDsc);
    function checkCert() {
        var fd = new FormData(), co = $("dscCompany").checked;
        if (co) fd.append("company", "true");
        else { var f = $("dscFile").files[0]; if (!f) return Promise.resolve(null); fd.append("pfx", f); fd.append("password", $("dscPw").value); }
        return postForm("/reader/tools/certinfo", fd).then(function (res) {
            var box = $("dscInfo"); box.hidden = false;
            if (!res.ok) { dscCert = null; box.className = "rd-dsc-info bad"; box.textContent = res.error; return null; }
            var c = res.cert; dscCert = c;
            box.className = "rd-dsc-info" + (c.expired ? " bad" : "");
            box.innerHTML = "<i class='fa fa-certificate'></i> <b>" + esc(c.name) + "</b><br><small>Issued by " + esc(c.issuer) + " · valid " + esc(c.validFrom) + " to " + esc(c.validTo) + (c.expired ? " · <b>expired</b>" : "") + "</small>";
            return c;
        });
    }
    $("dscCheck") && $("dscCheck").addEventListener("click", function () { if (!$("dscFile").files[0]) { VK.toast("Pick your certificate file first."); return; } checkCert(); });
    function dscStampPng(c, reason, place) {
        var lines = ["Digitally signed by", c.name, "Date: " + new Date().toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }), reason ? "Reason: " + reason : "", place ? "Location: " + place : ""].filter(Boolean);
        var k = 4, c2 = document.createElement("canvas"), x = c2.getContext("2d"), W = 230 * k, LH = 13 * k, H = (lines.length * 13 + 16) * k;
        c2.width = W; c2.height = H;
        x.fillStyle = "rgba(235,245,255,.92)"; x.fillRect(0, 0, W, H); x.strokeStyle = "#2B6CD9"; x.lineWidth = 2 * k; x.strokeRect(k, k, W - 2 * k, H - 2 * k);
        x.fillStyle = "#16205E"; x.textBaseline = "top";
        lines.forEach(function (l, i) { x.font = (i === 1 ? "bold " : "") + (i === 1 ? 11 : 9) * k + "px Inter, Segoe UI, Arial, sans-serif"; x.fillText(l, 8 * k, (8 + i * 13) * k, W - 16 * k); });
        x.fillStyle = "#1E8E4E"; x.font = "bold " + 22 * k + "px Arial"; x.textAlign = "right"; x.fillText("✓", W - 8 * k, 6 * k);
        return { src: c2.toDataURL("image/png"), ratio: W / H };
    }
    VK.on("dscGo", function () {
        var co = $("dscCompany").checked, f = $("dscFile").files[0];
        if (!co && !f) { VK.toast("Pick your .pfx or .p12 certificate file."); return; }
        (dscCert ? Promise.resolve(dscCert) : checkCert()).then(function (c) {
            if (!c) return;
            if (c.expired) { VK.toast("This certificate has run out. Use a valid one."); return; }
            var reason = $("dscReason").value.trim(), place = $("dscPlace").value.trim(), pfx = f, pw = $("dscPw").value;
            shut("dscDialog");
            var go = function () {
                VK.toast("Signing…");
                finalBytes().then(function (bytes) {
                    var fd = new FormData(); fd.append("pdf", pdfBlob(bytes), "file.pdf");
                    if (co) fd.append("company", "true"); else { fd.append("pfx", pfx); fd.append("password", pw); }
                    fd.append("reason", reason); fd.append("location", place); if (VK.docId) fd.append("documentId", VK.docId);
                    return postForm("/reader/tools/dsc", fd);
                }).then(function (res) {
                    if (!res || !res.ok) { VK.toast((res && res.error) || "Couldn't sign it."); return; }
                    VK.download(pdfBlob(res.bytes), title() + " (signed).pdf");
                    var name = title() + " (digitally signed)";
                    return T.newSaveContent({ fileName: name + ".pdf", pdfBytes: res.bytes, pages: 0, lastPage: 1, zoom: 0, bookmarks: [], notes: [], marks: [], dsc: { by: c.name, at: new Date().toISOString() } }, name).then(function (r) {
                        VK.toast("Signed with " + c.name + " and downloaded. A copy is in Recent files as “" + name + "”. Any change to a signed PDF breaks the signature, so keep working in this file and sign again at the end.");
                        if (r && r.ok) setTimeout(function () { window.open("/reader/editor?id=" + r.id, "_blank"); }, 400);
                    });
                }).catch(function (e) { VK.toast("Couldn't sign it: " + err(e)); });
            };
            if ($("dscShow").checked) {
                var p = dscStampPng(c, reason, place);
                T.place({ kind: "stamp", src: p.src, ratio: p.ratio, w: 180, maxH: 120, label: "Digital signature", hint: "Click where the signature box goes. Signing starts right after.", done: "Signature box placed. Signing now…", after: function () { setTimeout(go, 100); } });
            } else go();
        });
    });

    // ---- redaction: boxes you drag, or words found for you; nothing is removed until Apply
    VK.on("redactTool", function () { if (!need()) return; T.setTool(T.tool() === "redact" ? "select" : "redact"); });
    T.finishBox.redact = function (b) { b.kind = "redactbox"; T.addMark(b); countRedactions(); };
    function redactions() { return T.marks().filter(function (m) { return m.kind === "redactbox"; }); }
    function countRedactions() { var n = redactions().length, b = $("redactApplyBtn"); if (b) b.classList.toggle("rd-has-form", n > 0); }
    RD.on("loaded", countRedactions);
    var FINDERS = {
        aadhaar: { re: /\b[2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4}\b/g, label: "Aadhaar numbers" },
        pan: { re: /\b[A-Z]{5}\d{4}[A-Z]\b/g, label: "PAN numbers" },
        phone: { re: /(\+91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/g, label: "Mobile numbers" },
        email: { re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, label: "Email addresses" },
        account: { re: /\b\d{9,18}\b/g, label: "Bank account numbers" },
        ifsc: { re: /\b[A-Z]{4}0[A-Z0-9]{6}\b/g, label: "IFSC codes" },
        card: { re: /\b(?:\d{4}[\s-]?){3}\d{4}\b/g, label: "Card numbers" }
    };
    var found = [];
    VK.on("redactFind", function () { if (!need()) return; found = []; $("rfResult").textContent = ""; $("rfMark").disabled = true; open("redactDialog"); });
    VK.on("rfSearch", function () {
        var kinds = Object.keys(FINDERS).filter(function (k) { var c = $("rf_" + k); return c && c.checked; });
        var words = $("rfWords").value.split(/[,\n]/).map(function (w) { return w.trim(); }).filter(Boolean);
        if (!kinds.length && !words.length) { VK.toast("Tick what to look for, or type words."); return; }
        found = []; var counts = {};
        $("rfResult").textContent = "Looking…";
        var max = pageCount(), n = 0;
        var step = function () {
            if (++n > max) return Promise.resolve();
            return textLines(n).then(function (lines) {
                lines.forEach(function (l) {
                    var tests = kinds.map(function (k) { return { k: k, re: new RegExp(FINDERS[k].re.source, "g") }; });
                    words.forEach(function (w) { tests.push({ k: "word", re: new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi") }); });
                    var seen = {};
                    tests.forEach(function (t) {
                        var m;
                        while ((m = t.re.exec(l.text))) {
                            if (!m[0].length) { t.re.lastIndex++; continue; }
                            var from = m.index, to = from + m[0].length, key = from + ":" + to;
                            if (seen[key]) continue; seen[key] = 1;
                            if (t.k === "account" && /^[6-9]\d{9}$/.test(m[0]) && kinds.indexOf("phone") >= 0) continue;
                            var rects = [];
                            l.items.forEach(function (it) {
                                var a = Math.max(from, it.at), b = Math.min(to, it.at + it.str.length);
                                if (b > a) rects.push(subRect(it, a - it.at, b - it.at));
                            });
                            if (rects.length) { found.push({ page: n, rects: rects, text: m[0], kind: t.k }); counts[t.k] = (counts[t.k] || 0) + 1; }
                        }
                    });
                });
            }).then(step);
        };
        step().then(function () {
            $("rfResult").innerHTML = found.length ? "Found <b>" + found.length + "</b>: " + Object.keys(counts).map(function (k) { return counts[k] + " " + (k === "word" ? "of your words" : FINDERS[k].label.toLowerCase()); }).join(", ") + "." : "Nothing found.";
            $("rfMark").disabled = !found.length;
        });
    });
    VK.on("rfMarkAll", function () {
        found.forEach(function (f) { f.rects.forEach(function (r) { T.addMark({ page: f.page, kind: "redactbox", x: r[0], y: r[1], w: r[2], h: r[3], text: f.text }); }); });
        shut("redactDialog"); countRedactions();
        VK.toast(found.length + " found and marked for redaction. Check them, then press Apply redactions to black them out for good.");
    });
    VK.on("redactApply", function () {
        if (!need()) return;
        var list = redactions();
        if (!list.length) { VK.toast("There's nothing marked. Use Redact (drag a box) or Find and redact first."); return; }
        if (RD.locked) { VK.toast("This PDF is locked with a password. Take the lock off first."); return; }
        var byPage = {}; list.forEach(function (m) { (byPage[m.page] = byPage[m.page] || []).push(m); });
        var pages = Object.keys(byPage).map(Number);
        ask("Apply redactions", "Black out " + list.length + (list.length === 1 ? " place" : " places") + " on " + pages.length + (pages.length === 1 ? " page" : " pages") + " for good? Those pages become pictures, so the hidden words can't be found or copied any more.", "Black out", doRedact);
        function blackOut(n, img) {
            var c = img.canvas, x = c.getContext("2d"), k = c.width / img.w;
            x.fillStyle = "#000";
            byPage[n].forEach(function (m) { x.fillRect(Math.floor(m.x * k), Math.floor(m.y * k), Math.ceil(m.w * k) + 1, Math.ceil(m.h * k) + 1); });
        }
        function doRedact() {
            VK.toast("Blacking out…");
            pages.sort(function (a, b) { return a - b; });
            if (RD.isFile()) {
                // large-file mode: only the redacted pages are drawn here and sent; the server puts them in place of the old ones
                var snap = T.snapPages();
                T.sendPictures(pages, 200, 0.88, blackOut).then(function (p) {
                    var items = []; for (var i = 0; i < pageCount(); i++) items.push(p.items[i + 1] || { src: 0, i: i });
                    return RD.big.build({ sources: [], pics: p.t, items: items, clearInfo: true });
                }).then(function (r) { return RD.big.attach(r.t); }).then(function (a) {
                    T.undoPush({ pages: snap });
                    st().marks = (st().marks || []).filter(function (m) { return m.kind !== "redactbox"; });
                    return RD.useVersion(a.v, a.size);
                }).then(function () { T.paintAll(); countRedactions(); VK.toast("Redacted: " + list.length + " places blacked out for good on " + pages.length + (pages.length === 1 ? " page." : " pages.")); })
                    .catch(function (e) { VK.toast("Couldn't redact: " + err(e)); });
                return;
            }
            Promise.all([T.pdfLib(), T.baseBytes()]).then(function (r) {
                var L = r[0];
                return L.PDFDocument.load(r[1], { updateMetadata: false }).then(function (doc) {
                    var chain = Promise.resolve();
                    pages.sort(function (a, b) { return a - b; }).forEach(function (n) {
                        chain = chain.then(function () {
                            return T.pageImage(n, 200, false).then(function (img) {
                                var c = img.canvas, x = c.getContext("2d"), k = c.width / img.w;
                                x.fillStyle = "#000";
                                byPage[n].forEach(function (m) { x.fillRect(Math.floor(m.x * k), Math.floor(m.y * k), Math.ceil(m.w * k) + 1, Math.ceil(m.h * k) + 1); });
                                return doc.embedJpg(c.toDataURL("image/jpeg", 0.88)).then(function (pic) {
                                    var np = doc.insertPage(n - 1, [img.w, img.h]); np.drawImage(pic, { x: 0, y: 0, width: img.w, height: img.h });
                                    doc.removePage(n);
                                });
                            });
                        });
                    });
                    return chain.then(function () { doc.setTitle(""); doc.setSubject(""); doc.setKeywords([]); return doc.save({ useObjectStreams: true }); });
                });
            }).then(function (bytes) {
                return T.applyBytes(bytes, null, false, function (s) { s.marks = (s.marks || []).filter(function (m) { return m.kind !== "redactbox"; }); });
            }).then(function () { countRedactions(); VK.toast("Redacted: " + list.length + " places blacked out for good on " + pages.length + (pages.length === 1 ? " page." : " pages.")); })
                .catch(function (e) { VK.toast("Couldn't redact: " + err(e)); });
        }
    });

    // ---- remove hidden data
    var cleanInfo = null;
    VK.on("cleanPdf", function () {
        if (!need()) return; if (RD.locked) { VK.toast("This PDF is locked with a password. Take the lock off first."); return; }
        $("clList").innerHTML = "<p class='vk-muted'>Looking inside the PDF…</p>"; open("cleanDialog");
        T.pdfLib().then(function (L) { return T.originalBytes().then(function (b) { return L.PDFDocument.load(b, { updateMetadata: false }); }).then(function (doc) { return { L: L, doc: doc }; }); }).then(function (o) {
            var L = o.L, doc = o.doc, N = L.PDFName, cat = doc.catalog, info = {};
            var meta = []; [["Title", doc.getTitle()], ["Author", doc.getAuthor()], ["Subject", doc.getSubject()], ["Keywords", doc.getKeywords()], ["Made with", doc.getCreator()], ["Producer", doc.getProducer()]].forEach(function (p) { if (p[1]) meta.push(p[0] + ": " + p[1]); });
            if (doc.getCreationDate()) meta.push("Created " + doc.getCreationDate().toLocaleDateString("en-IN"));
            info.meta = meta;
            info.xmp = !!cat.get(N.of("Metadata"));
            var names = cat.lookupMaybe(N.of("Names"), L.PDFDict);
            info.js = !!(names && names.get(N.of("JavaScript"))) || !!cat.get(N.of("AA")) || /JavaScript/.test(String(cat.get(N.of("OpenAction")) && doc.context.lookup(cat.get(N.of("OpenAction")))));
            info.files = !!(names && names.get(N.of("EmbeddedFiles")));
            var ann = 0; doc.getPages().forEach(function (p) { var a = p.node.Annots(); if (!a) return; for (var i = 0; i < a.size(); i++) { var d = a.lookup(i, L.PDFDict), t = d && d.get(N.of("Subtype")); if (t && t !== N.of("Link") && t !== N.of("Widget") && t !== N.of("Popup")) ann++; } });
            info.annots = ann;
            try { info.fields = doc.getForm().getFields().length; } catch (e) { info.fields = 0; }
            cleanInfo = info;
            var row = function (id, on, title2, detail) { return "<label class='vk-check rd-clean-row'><input type='checkbox' id='" + id + "'" + (on ? " checked" : " disabled") + "/><span class='vk-check-box' aria-hidden='true'></span><span class='vk-check-text'><b>" + title2 + "</b><small>" + detail + "</small></span></label>"; };
            $("clList").innerHTML =
                row("clMeta", meta.length, "Document details", meta.length ? esc(meta.join(" · ")) : "None found") +
                row("clXmp", info.xmp, "Hidden XMP details", info.xmp ? "Found: a block of details some programs add (author, history, software)" : "None found") +
                row("clJs", info.js, "Scripts (JavaScript)", info.js ? "Found: code that can run when the PDF opens" : "None found") +
                row("clFiles", info.files, "Attached files", info.files ? "Found: files tucked inside the PDF" : "None found") +
                row("clAnn", info.annots, "Comments and marks from other programs", info.annots ? info.annots + " found (your own marks here aren't touched)" : "None found") +
                row("clForm", info.fields, "Flatten form fields", info.fields ? info.fields + " fields: their answers become plain text that can't be changed" : "No form fields");
            if ($("clForm") && info.fields) $("clForm").checked = false;
        }).catch(function (e) { $("clList").innerHTML = "<p class='rd-bad'>This PDF couldn't be read: " + esc(err(e)) + "</p>"; });
    });
    VK.on("cleanGo", function () {
        if (!cleanInfo) return;
        var on = function (id) { var c = $(id); return c && c.checked && !c.disabled; };
        var what = [];
        Promise.all([T.pdfLib(), T.baseBytes()]).then(function (r) {
            var L = r[0], N = L.PDFName;
            return L.PDFDocument.load(r[1], { updateMetadata: false }).then(function (doc) {
                var cat = doc.catalog, names = cat.lookupMaybe(N.of("Names"), L.PDFDict);
                if (on("clMeta")) { doc.setTitle(""); doc.setAuthor(""); doc.setSubject(""); doc.setKeywords([]); doc.setCreator(""); doc.setProducer(""); try { var inf = doc.getInfoDict(); inf.delete(N.of("CreationDate")); inf.delete(N.of("ModDate")); } catch (e) { } what.push("details"); }
                if (on("clXmp")) { cat.delete(N.of("Metadata")); what.push("XMP"); }
                if (on("clJs")) { if (names) names.delete(N.of("JavaScript")); cat.delete(N.of("AA")); cat.delete(N.of("OpenAction")); doc.getPages().forEach(function (p) { p.node.delete(N.of("AA")); }); what.push("scripts"); }
                if (on("clFiles")) { if (names) names.delete(N.of("EmbeddedFiles")); what.push("attached files"); }
                if (on("clAnn")) {
                    doc.getPages().forEach(function (p) {
                        var a = p.node.Annots(); if (!a) return; var keep = doc.context.obj([]);
                        for (var i = 0; i < a.size(); i++) { var d = a.lookup(i, L.PDFDict), t = d && d.get(N.of("Subtype")); if (t === N.of("Link") || t === N.of("Widget")) keep.push(a.get(i)); }
                        p.node.set(N.of("Annots"), keep);
                    });
                    what.push("comments");
                }
                if (on("clForm")) { try { doc.getForm().flatten(); what.push("form fields flattened"); } catch (e) { } }
                return doc.save({ useObjectStreams: true });
            });
        }).then(function (bytes) {
            shut("cleanDialog");
            if (!what.length) { VK.toast("Nothing was ticked."); return; }
            return T.applyBytes(bytes, "Removed: " + what.join(", ") + ". Undo (Ctrl+Z) puts it back.", !on("clForm"));
        }).catch(function (e) { VK.toast("Couldn't clean it: " + err(e)); });
    });

    // ================================================================ SMART
    // ---- make searchable (OCR) with tesseract.js, on this computer
    var TESS = "/_content/Vaikunth.ShashvataReader/lib/tesseract/";
    var ocrText = "", ocrBusy = false;
    VK.on("ocr", function () {
        if (!need()) return;
        if (RD.locked) { VK.toast("This PDF is locked with a password. Take the lock off first."); return; }
        $("ocrOut").hidden = true; $("ocrProg").hidden = true; open("ocrDialog");
    });
    function tess() { return window.Tesseract ? Promise.resolve(window.Tesseract) : VK.loadScript(TESS + "tesseract.min.js").then(function () { return window.Tesseract; }); }
    VK.on("ocrGo", function () {
        if (ocrBusy) return;
        var langs = radio("ocrLang") || "eng", only = radio("ocrWhich") || "empty", searchable = $("ocrLayer").checked;
        var list = only === "range" ? T.parseRange($("ocrRange").value, pageCount()) : pagesAll();
        if (!list.length) { VK.toast("Type the pages, for example 1-3."); return; }
        ocrBusy = true; ocrText = ""; var words = {}, done = 0, worker = null, texts = [];
        progress("ocrProg", 0, list.length, "Getting the reader ready (the first time takes a little while)…");
        (only === "empty" ? Promise.all(list.map(function (n) { return textItems(n).then(function (it) { return it.length < 3 ? n : 0; }); })).then(function (a) { return a.filter(Boolean); }) : Promise.resolve(list)).then(function (todo) {
            if (!todo.length) { throw new Error("every page already has text you can select. Pick All pages to read them again"); }
            list = todo;
            return tess().then(function (Ts) {
                return Ts.createWorker(langs, 1, {
                    workerPath: location.origin + TESS + "worker.min.js", corePath: location.origin + TESS, langPath: location.origin + TESS + "lang", gzip: true,
                    logger: function (m) { if (m && m.status === "recognizing text") progress("ocrProg", done + (m.progress || 0), list.length, "Reading page " + (done + 1) + " of " + list.length + "…"); }
                });
            });
        }).then(function (w) {
            worker = w; var k = 0;
            var step = function () {
                if (k >= list.length) return Promise.resolve();
                var n = list[k++];
                return T.pageImage(n, 220, false).then(function (img) {
                    return worker.recognize(img.canvas, {}, { text: true, blocks: true }).then(function (res) {
                        var d = res.data, scale = img.w / img.canvas.width, ws = [];
                        (d.blocks || []).forEach(function (b) { (b.paragraphs || []).forEach(function (p) { (p.lines || []).forEach(function (l) { (l.words || []).forEach(function (wd) { if (wd.text && wd.confidence > 30) ws.push({ t: wd.text, x: wd.bbox.x0 * scale, y: wd.bbox.y0 * scale, w: (wd.bbox.x1 - wd.bbox.x0) * scale, h: (wd.bbox.y1 - wd.bbox.y0) * scale, base: (l.baseline ? l.baseline.y0 : wd.bbox.y1) * scale }); }); }); }); });
                        words[n] = ws; texts.push("[Page " + n + "]\n" + (d.text || "").trim()); done++;
                    });
                }).then(step);
            };
            return step();
        }).then(function () {
            ocrText = texts.join("\n\n");
            if (worker) worker.terminate();
            if (!searchable) return null;
            progress("ocrProg", list.length, list.length, "Writing the text into the PDF…");
            return Promise.all([T.pdfLib(), T.baseBytes(), T.viewports()]).then(function (r) {
                var L = r[0], vps = r[2];
                return L.PDFDocument.load(r[1], { updateMetadata: false }).then(function (doc) {
                    return doc.embedFont(L.StandardFonts.Helvetica).then(function (font) {
                        var pages = doc.getPages(), skipped = 0;
                        Object.keys(words).forEach(function (n) {
                            var page = pages[n - 1], vp = vps[n - 1];
                            words[n].forEach(function (wd) {
                                var t = wd.t.replace(/[^\x20-\x7E\u00A0-\u00FF‘’“”–—•€]/g, "");
                                if (!t) { skipped++; return; }
                                var unit = font.widthOfTextAtSize(t, 1) || 1, size = Math.max(2, Math.min(wd.h * 1.1, wd.w / unit));
                                var p = vp.convertToPdfPoint(wd.x, wd.base);
                                try { page.drawText(t, { x: p[0], y: p[1], size: size, font: font, opacity: 0 }); } catch (e) { skipped++; }
                            });
                        });
                        return doc.save({ useObjectStreams: true }).then(function (b) { return { bytes: b, skipped: skipped }; });
                    });
                });
            });
        }).then(function (out) {
            ocrBusy = false; $("ocrProg").hidden = true;
            $("ocrOut").hidden = false; $("ocrTextBox").value = ocrText;
            if (out) return T.applyBytes(out.bytes, "Read " + list.length + (list.length === 1 ? " page" : " pages") + ". You can now find, select and copy their words." + (out.skipped && /hin/.test(langs) ? " Hindi words are in the text box below (search inside the PDF works for English letters)." : ""), true);
            VK.toast("Read " + list.length + (list.length === 1 ? " page." : " pages."));
        }).catch(function (e) { ocrBusy = false; $("ocrProg").hidden = true; if (worker) try { worker.terminate(); } catch (x) { } VK.toast("Couldn't read the pages: " + err(e)); });
    });
    $("ocrCopy") && $("ocrCopy").addEventListener("click", function () { var t = $("ocrTextBox"); t.select(); (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).then(function () { VK.toast("Copied."); }, function () { document.execCommand("copy"); }); });
    $("ocrToPages") && $("ocrToPages").addEventListener("click", function () { textToPages($("ocrTextBox").value, title() + " (text)"); });
    function textToPages(text, name) {
        var html = String(text || "").split(/\n{2,}/).map(function (p) { var t = p.trim(); if (!t) return ""; var pm = /^\[Page (\d+)\]\s*/.exec(t); return pm ? '<h3>Page ' + pm[1] + '</h3>' + (t.slice(pm[0].length) ? "<p>" + esc(t.slice(pm[0].length)).replace(/\n/g, "<br>") + "</p>" : "") : "<p>" + esc(t).replace(/\n/g, "<br>") + "</p>"; }).join("\n");
        saveAs("pages", { html: html, pageSize: "A4", orientation: "portrait", margins: "normal", columns: 1, header: "", footer: "", showHeader: true, pageNumbers: "none", watermark: "" }, name).then(function (r) { opened("pages", r, "Akshara Pages document made."); });
    }

    // ---- compare two versions
    VK.on("compare", function () { if (!need()) return; $("cmpFile").value = ""; $("cmpOut").hidden = true; open("compareDialog"); });
    /** Myers' diff of two lists: answers [["=", a, b], ["-", a], ["+", b]] (a, b are list positions). */
    function diff(A, B, eq, limit) {
        var N = A.length, M = B.length, MAX = N + M, off = MAX + 1, V = new Int32Array(2 * MAX + 3), trace = [], d, k, x, y;
        for (d = 0; d <= MAX; d++) {
            if (d > limit) return null;
            trace.push(V.slice(off - d - 1, off + d + 2));
            for (k = -d; k <= d; k += 2) {
                if (k === -d || (k !== d && V[off + k - 1] < V[off + k + 1])) x = V[off + k + 1]; else x = V[off + k - 1] + 1;
                y = x - k;
                while (x < N && y < M && eq(A[x], B[y])) { x++; y++; }
                V[off + k] = x;
                if (x >= N && y >= M) { trace.push(null); return back(trace, d, N, M); }
            }
        }
        return [];
        function back(tr, D, x0, y0) {
            var out = [], xx = x0, yy = y0;
            for (var dd = D; dd > 0; dd--) {
                var v = tr[dd], kk = xx - yy, get = function (q) { return v[q + dd + 1]; };   // v holds V[-dd-1 .. dd+1] of round dd (before it ran)
                var prevK = (kk === -dd || (kk !== dd && get(kk - 1) < get(kk + 1))) ? kk + 1 : kk - 1;
                var px = get(prevK), py = px - prevK;
                while (xx > px && yy > py) { out.push(["=", --xx, --yy]); }
                if (xx === px) out.push(["+", --yy]); else out.push(["-", --xx]);
            }
            while (xx > 0 && yy > 0) out.push(["=", --xx, --yy]);
            return out.reverse();
        }
    }
    function wordsOf(lines) {
        var out = [];
        lines.forEach(function (l) {
            var re = /\S+/g, m;
            while ((m = re.exec(l.text))) {
                var from = m.index, to = from + m[0].length, rects = [];
                l.items.forEach(function (it) { var a = Math.max(from, it.at), b = Math.min(to, it.at + it.str.length); if (b > a) rects.push(subRect(it, a - it.at, b - it.at)); });
                out.push({ w: m[0], k: m[0].toLowerCase().replace(/[“”"‘’'.,;:!?()]/g, ""), page: l.page, rects: rects });
            }
        });
        return out;
    }
    function docWords(pdf) {
        var out = [], n = 0;
        var step = function () {
            if (++n > pdf.numPages) return Promise.resolve(out);
            return pdf.getPage(n).then(function (page) {
                var vp = page.getViewport({ scale: 1 });
                return page.getTextContent().then(function (tc) {
                    var pn = n;
                    tc.items.forEach(function (it) { if (!it.str || !/\S/.test(it.str)) return; var tx = lib.Util.transform(vp.transform, it.transform); it.str.split(/\s+/).forEach(function (w) { if (w) out.push({ w: w, k: w.toLowerCase().replace(/[“”"‘’'.,;:!?()]/g, ""), page: pn, y: tx[5] }); }); });
                });
            }).then(step);
        };
        return step();
    }
    VK.on("compareGo", function () {
        var f = $("cmpFile").files[0]; if (!f) { VK.toast("Pick the other version of the PDF."); return; }
        var thisIsNew = radio("cmpThis") !== "old";
        $("cmpOut").hidden = false; $("cmpSum").textContent = "Comparing…"; $("cmpList").innerHTML = "";
        readBytes(f).then(function (bytes) { return lib.getDocument({ data: bytes }).promise; }).then(function (other) {
            return Promise.all([Promise.all(pagesAll().map(textLines)).then(function (pp) { var a = []; pp.forEach(function (l) { a = a.concat(wordsOf(l)); }); return a; }), docWords(other)]);
        }).then(function (r) {
            var mine = r[0], theirs = r[1];
            var A = thisIsNew ? theirs : mine, B = thisIsNew ? mine : theirs;
            var ops = diff(A, B, function (a, b) { return a.k === b.k; }, 6000);
            if (!ops) { $("cmpSum").textContent = "These two PDFs are too different to compare word by word."; return; }
            // group runs of changes
            var groups = [], g = null;
            ops.forEach(function (o) {
                if (o[0] === "=") { g = null; return; }
                if (!g) { g = { del: [], add: [] }; groups.push(g); }
                if (o[0] === "-") g.del.push(A[o[1]]); else g.add.push(B[o[1]]);
            });
            var mark = $("cmpMark").checked, marked = 0, html = [];
            groups.forEach(function (gr, i) {
                var pageMine = thisIsNew ? (gr.add[0] || {}).page : (gr.del[0] || {}).page;
                var pageOther = thisIsNew ? (gr.del[0] || {}).page : (gr.add[0] || {}).page;
                var removed = gr.del.map(function (w) { return w.w; }).join(" "), added = gr.add.map(function (w) { return w.w; }).join(" ");
                var kind = removed && added ? "Changed" : added ? "Added" : "Removed";
                html.push("<li class='rd-cmp-" + kind.toLowerCase() + "'" + (pageMine ? " data-go='" + pageMine + "'" : "") + "><b>" + kind + "</b>" + (pageMine ? " · page " + pageMine : pageOther ? " · page " + pageOther + " of the other" : "") +
                    (removed ? "<del>" + esc(removed.slice(0, 300)) + "</del>" : "") + (added ? "<ins>" + esc(added.slice(0, 300)) + "</ins>" : "") + "</li>");
                if (mark) {
                    var ws = (thisIsNew ? gr.add : gr.del).filter(function (w) { return w.rects; }), byPage = {};
                    ws.forEach(function (w) { (byPage[w.page] = byPage[w.page] || []).push.apply(byPage[w.page], w.rects); });
                    Object.keys(byPage).forEach(function (pn) { T.addMark({ page: +pn, kind: "hl", color: thisIsNew ? "#2E9E5B" : "#D93A6B", rects: byPage[pn], text: "Compare: " + kind }); marked++; });
                }
            });
            $("cmpSum").innerHTML = groups.length ? "<b>" + groups.length + "</b> " + (groups.length === 1 ? "difference" : "differences") + " between this PDF and " + esc(f.name) + "." + (marked ? " They are highlighted in " + (thisIsNew ? "green" : "pink") + " on this PDF (Ctrl+Z takes them off)." : "") : "No differences in the words. The two PDFs say the same thing.";
            $("cmpList").innerHTML = html.slice(0, 500).join("") + (html.length > 500 ? "<li>… and " + (html.length - 500) + " more</li>" : "");
        }).catch(function (e) { $("cmpSum").textContent = "Couldn't compare: " + err(e); });
    });
    $("cmpList") && $("cmpList").addEventListener("click", function (e) { var li = e.target.closest("[data-go]"); if (li) RD.goTo(+li.getAttribute("data-go")); });

    // ---- translate
    var LANGS = [["hi", "Hindi"], ["en", "English"], ["bn", "Bengali"], ["ta", "Tamil"], ["te", "Telugu"], ["mr", "Marathi"], ["gu", "Gujarati"], ["kn", "Kannada"], ["ml", "Malayalam"], ["pa", "Punjabi"], ["ur", "Urdu"], ["ar", "Arabic"], ["fr", "French"], ["de", "German"], ["es", "Spanish"], ["zh", "Chinese"], ["ja", "Japanese"]];
    (window.jQuery || function (f) { f(); })(function () { ddFill("trTo", LANGS.map(function (l) { return { value: l[0], text: l[1] }; }), "hi"); });
    function paintSetupNotes() {
        var a = $("trSetup"); if (a) a.hidden = !!cfg.translate;
        var b = $("aiSetup"); if (b) b.hidden = !!cfg.ai;
    }
    VK.on("translate", function () {
        if (!need()) return;
        var sel = window.getSelection && String(window.getSelection()).trim();
        if (sel) { var r = document.querySelector('input[name="trWhich"][value="sel"]'); if (r) r.checked = true; $("trSel").value = sel.slice(0, 5000); }
        $("trOut").hidden = true; paintSetupNotes(); open("trDialog");
    });
    VK.on("trGo", function () {
        var which = radio("trWhich") || "cur";
        (which === "sel" ? Promise.resolve($("trSel").value) : allText(which === "all" ? pagesAll().slice(0, 30) : [RD.cur()])).then(function (text) {
            text = String(text || "").replace(/\[Page (\d+)\]/g, "— Page $1 —");
            if (!text.trim()) { VK.toast("There's no text to translate. If the page is scanned, run Make searchable first."); return; }
            VK.toast("Translating…");
            return postJson("/reader/tools/translate", { text: text, from: ddVal("trFrom") || "auto", to: ddVal("trTo") || "hi" }).then(function (res) {
                if (!res.ok) { VK.toast(res.error); if (res.setup) { $("trSetup").hidden = false; } return; }
                $("trOut").hidden = false; $("trText").value = res.text;
            });
        }).catch(function (e) { VK.toast("Couldn't translate: " + err(e)); });
    });
    $("trCopy") && $("trCopy").addEventListener("click", function () { navigator.clipboard && navigator.clipboard.writeText($("trText").value).then(function () { VK.toast("Copied."); }); });
    $("trToPages") && $("trToPages").addEventListener("click", function () { textToPages($("trText").value, title() + " (" + (ddText("trTo") || ddVal("trTo")) + ")"); });

    // ---- summary and questions
    var aiTab = "sum";
    VK.on("ai", function (tab) {
        if (!need()) return; aiTab = tab || "sum";
        document.querySelectorAll("#aiDialog [data-ai-tab]").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-ai-tab") === aiTab); });
        document.querySelectorAll("#aiDialog [data-ai-pane]").forEach(function (p) { p.hidden = p.getAttribute("data-ai-pane") !== aiTab; });
        $("aiOut").hidden = true; paintSetupNotes(); open("aiDialog");
        if (aiTab === "ask") setTimeout(function () { $("aiQ").focus(); }, 60);
    });
    $("aiDialog") && $("aiDialog").addEventListener("click", function (e) { var b = e.target.closest("[data-ai-tab]"); if (b) VK.handlers.ai(b.getAttribute("data-ai-tab")); });
    $("aiQ") && $("aiQ").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); VK.handlers.aiGo(); } });
    function sentences(text) {
        var out = [];
        text.split(/\[Page (\d+)\]/).forEach(function (part, i, arr) {
            if (i % 2 === 0) return;
            var page = +part, body = (arr[i + 1] || "").replace(/-\n/g, "").replace(/\s+/g, " ");
            (body.match(/[^.!?।]+[.!?।]+/g) || []).forEach(function (s) { s = s.trim(); if (s.length > 25 && s.length < 400) out.push({ s: s, page: page }); });
        });
        return out;
    }
    var STOP = " the a an and or of to in on for is are was were be by with as at from that this it its into than then there their they them which who whom whose will shall would should can could may might not no yes do does did have has had been being also such any all each other more most some our your you we us he she his her i me my ke ki ka hai aur se ko mein par bhi ";
    function keywords(t) { return (t.toLowerCase().match(/[a-z\u0900-\u097F]{3,}/g) || []).filter(function (w) { return STOP.indexOf(" " + w + " ") < 0; }); }
    /** A summary made on this computer: the sentences whose words come up most in the whole PDF. */
    function localSummary(text, size) {
        var ss = sentences(text); if (!ss.length) return "";
        var freq = {}; ss.forEach(function (x) { keywords(x.s).forEach(function (w) { freq[w] = (freq[w] || 0) + 1; }); });
        ss.forEach(function (x, i) { var ws = keywords(x.s); x.score = ws.reduce(function (a, w) { return a + freq[w]; }, 0) / Math.sqrt(ws.length + 1) + (i < 3 ? 2 : 0); x.i = i; });
        var n = size === "long" ? 10 : size === "points" ? 8 : 5;
        var top = ss.slice().sort(function (a, b) { return b.score - a.score; }).slice(0, n).sort(function (a, b) { return a.i - b.i; });
        return size === "points" ? top.map(function (x) { return "• " + x.s + " (page " + x.page + ")"; }).join("\n") : top.map(function (x) { return x.s; }).join(" ");
    }
    function localAnswer(text, q) {
        var ss = sentences(text), qw = keywords(q); if (!qw.length || !ss.length) return "";
        ss.forEach(function (x) { var lw = x.s.toLowerCase(); x.score = qw.reduce(function (a, w) { return a + (lw.indexOf(w) >= 0 ? 1 : 0); }, 0); });
        var top = ss.filter(function (x) { return x.score > 0; }).sort(function (a, b) { return b.score - a.score; }).slice(0, 4);
        return top.length ? "These parts of the PDF match your question best:\n\n" + top.map(function (x) { return "• “" + x.s + "” (page " + x.page + ")"; }).join("\n") : "No part of the PDF matches those words.";
    }
    VK.on("aiGo", function () {
        var q = $("aiQ").value.trim(), size = radio("aiLen") || "short";
        if (aiTab === "ask" && !q) { VK.toast("Type your question."); return; }
        $("aiOut").hidden = false; $("aiText").textContent = cfg.ai ? "Thinking…" : "Reading…"; $("aiNote").textContent = "";
        allText(pagesAll().slice(0, 300)).then(function (text) {
            if (!text.replace(/\[Page \d+\]/g, "").trim()) { $("aiText").textContent = "This PDF has no text to read. If it is scanned, run Make searchable (OCR) first."; return; }
            if (!cfg.ai) {
                $("aiText").textContent = aiTab === "ask" ? localAnswer(text, q) : localSummary(text, size);
                $("aiNote").textContent = aiTab === "ask" ? "Found by matching words on this computer. With an AI service set up, you get a written answer." : "Picked from the PDF's own sentences on this computer. With an AI service set up, you get a written summary.";
                return;
            }
            return postJson("/reader/tools/ai", { mode: aiTab === "ask" ? "ask" : "summary", text: text, question: q, length: size }).then(function (res) {
                if (!res.ok) { $("aiText").textContent = res.error; return; }
                $("aiText").innerHTML = esc(res.text).replace(/\(page (\d+)\)/gi, "<a href='#' data-go='$1'>(page $1)</a>").replace(/\n/g, "<br>");
                $("aiNote").textContent = "Written by the AI service. Check what matters against the PDF.";
            });
        }).catch(function (e) { $("aiText").textContent = "Couldn't read the PDF: " + err(e); });
    });
    $("aiText") && $("aiText").addEventListener("click", function (e) { var a = e.target.closest("[data-go]"); if (a) { e.preventDefault(); RD.goTo(+a.getAttribute("data-go")); } });

    // ---- make a fillable form: drag boxes, then save them into the PDF as real fields
    var fieldType = "text", pendingBox = null;
    VK.on("formField", function (t) { if (!canChange()) return; fieldType = t || "text"; T.setTool("field"); });
    function fieldNames() { var n = {}; T.marks().forEach(function (m) { if (m.kind === "fieldbox") n[m.name] = 1; }); return n; }
    T.finishBox.field = function (b) {
        pendingBox = b; var names = fieldNames(), base = { text: "Text", check: "Tick", date: "Date", list: "Choice", sign: "Signature" }[fieldType], i = 1;
        while (names[base + " " + i]) i++;
        $("fdName").value = base + " " + i; $("fdOpts").value = ""; $("fdOptsRow").hidden = fieldType !== "list"; $("fdReq").checked = false;
        open("fieldDialog"); setTimeout(function () { $("fdName").select(); }, 50);
    };
    VK.on("fieldOk", function () {
        var name = $("fdName").value.trim().replace(/[.\[\]]/g, " ");
        if (!name) { VK.toast("Give the field a name."); return; }
        if (fieldNames()[name]) { VK.toast("There is already a field called " + name + "."); return; }
        var opts = $("fdOpts").value.split(/[,\n]/).map(function (s) { return s.trim(); }).filter(Boolean);
        if (fieldType === "list" && opts.length < 2) { VK.toast("Type at least two choices, with commas between them."); return; }
        var b = pendingBox; pendingBox = null; shut("fieldDialog");
        if (fieldType === "check") { var s = Math.min(b.w, b.h, 18); b.w = Math.max(s, 9); b.h = Math.max(s, 9); }
        b.kind = "fieldbox"; b.ftype = fieldType; b.name = name; b.options = opts; b.required = $("fdReq").checked;
        T.addMark(b); VK.toast("Field added. Add more, then press Save fields into the PDF.");
    });
    VK.on("formSave", function () {
        if (!canChange()) return;
        var list = T.marks().filter(function (m) { return m.kind === "fieldbox"; });
        if (!list.length) { VK.toast("Add some fields first: pick a field type and drag a box on the page."); return; }
        withDoc(function (L, doc, vps) {
            var form = doc.getForm(), pages = doc.getPages(), taken = {};
            try { form.getFields().forEach(function (f) { taken[f.getName()] = 1; }); } catch (e) { }
            var helv = null;
            return doc.embedFont(L.StandardFonts.Helvetica).then(function (f) { helv = f; }).then(function () {
                list.forEach(function (m) {
                    var vp = vps[m.page - 1], a = vp.convertToPdfPoint(m.x, m.y + m.h), b2 = vp.convertToPdfPoint(m.x + m.w, m.y);
                    var r = { x: Math.min(a[0], b2[0]), y: Math.min(a[1], b2[1]), width: Math.abs(b2[0] - a[0]), height: Math.abs(b2[1] - a[1]), borderWidth: 0.8, borderColor: L.rgb(0.55, 0.58, 0.7), backgroundColor: L.rgb(0.95, 0.97, 1) };
                    var name = m.name, k = 2; while (taken[name]) name = m.name + " " + k++; taken[name] = 1;
                    var f;
                    if (m.ftype === "check") { f = form.createCheckBox(name); f.addToPage(pages[m.page - 1], r); }
                    else if (m.ftype === "list") { f = form.createDropdown(name); f.addOptions(m.options); f.addToPage(pages[m.page - 1], r); }
                    else { f = form.createTextField(name); if (m.ftype === "text" && m.h > 30) f.enableMultiline(); f.addToPage(pages[m.page - 1], r); f.setFontSize(m.ftype === "text" && m.h > 30 ? 10 : 0); }
                    if (m.required) try { f.enableRequired(); } catch (e) { }
                });
                try { form.updateFieldAppearances(helv); } catch (e) { }
            });
        }).then(function (bytes) {
            return T.applyBytes(bytes, null, true, function (s) { s.marks = (s.marks || []).filter(function (m) { return m.kind !== "fieldbox"; }); });
        }).then(function () { VK.toast(list.length + (list.length === 1 ? " field is" : " fields are") + " now part of the PDF. Anyone can fill them in here or in any PDF reader. Undo (Ctrl+Z) takes them out."); })
            .catch(function (e) { VK.toast("Couldn't save the fields: " + err(e)); });
    });

    // ================================================================ REVIEW
    // ---- download with real PDF comments (other readers can move, change and reply to them)
    var ANNOT = { hl: 1, ul: 1, st: 1, pen: 1, marker: 1, line: 1, arrow: 1, rect: 1, ellipse: 1, text: 1, date: 1 };
    function rgbOf(h) { h = /^#[0-9a-f]{6}$/i.test(h || "") ? h : "#1F2147"; return [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255]; }
    function f2(v) { return Math.round(v * 100) / 100; }
    VK.on("downloadAnnotated", function () {
        if (!need()) return;
        if (RD.locked) { VK.toast("This PDF is locked with a password, so comments can't be added to it. Use Download instead."); return; }
        if (redactions().length) { VK.toast("Apply or remove the redactions first."); return; }
        VK.toast("Making the PDF with comments…");
        Promise.all([T.buildMarked(function (m) { return !ANNOT[m.kind]; }), T.pdfLib(), T.viewports()]).then(function (r) {
            var L = r[1], vps = r[2], N = L.PDFName;
            return L.PDFDocument.load(r[0], { updateMetadata: false }).then(function (doc) {
                var pages = doc.getPages(), ctx = doc.context, chain = Promise.resolve();
                var P = function (n, x, y) { return vps[n - 1].convertToPdfPoint(x, y); };
                var gsCache = {};
                var gs = function (alpha, multiply) { var k = alpha + (multiply ? "m" : ""); if (!gsCache[k]) gsCache[k] = ctx.register(ctx.obj({ Type: "ExtGState", ca: alpha, CA: alpha, BM: multiply ? "Multiply" : "Normal" })); return gsCache[k]; };
                var ap = function (rect, ops, alpha, multiply, xobj) {
                    var res = { ExtGState: { G0: gs(alpha, multiply) } }; if (xobj) res.XObject = { Im0: xobj };
                    var s = ctx.flateStream ? ctx.flateStream("/G0 gs " + ops, { Type: "XObject", Subtype: "Form", BBox: rect, Resources: res }) : ctx.stream("/G0 gs " + ops, { Type: "XObject", Subtype: "Form", BBox: rect, Resources: res });
                    return ctx.obj({ N: ctx.register(s) });
                };
                var add = function (page, dict) { page.node.addAnnot(ctx.register(ctx.obj(dict))); };
                var base = function (m, sub, rect, col) {
                    return { Type: "Annot", Subtype: sub, Rect: rect, C: col, F: 4, T: L.PDFHexString.fromText(m.by || VK.me || ""), Contents: L.PDFHexString.fromText(m.text || ""), M: L.PDFString.fromDate(new Date(m.at || Date.now())), NM: L.PDFString.of(m.id || T.uid()) };
                };
                T.marks().forEach(function (m) {
                    if (!ANNOT[m.kind]) return;
                    var page = pages[m.page - 1]; if (!page) return;
                    var n = m.page, col = rgbOf(m.color), cs = col.map(f2).join(" "), w = m.size || 2.4;
                    chain = chain.then(function () {
                        var pts, xs, ys, rect;
                        if (m.kind === "hl" || m.kind === "ul" || m.kind === "st") {
                            var quads = [], ops = "", allX = [], allY = [];
                            (m.rects || []).forEach(function (q) {
                                var a = P(n, q[0], q[1]), b = P(n, q[0] + q[2], q[1] + q[3]);
                                var x1 = Math.min(a[0], b[0]), x2 = Math.max(a[0], b[0]), y1 = Math.min(a[1], b[1]), y2 = Math.max(a[1], b[1]);
                                quads.push(x1, y2, x2, y2, x1, y1, x2, y1); allX.push(x1, x2); allY.push(y1, y2);
                                if (m.kind === "hl") ops += cs + " rg " + f2(x1) + " " + f2(y1) + " " + f2(x2 - x1) + " " + f2(y2 - y1) + " re f ";
                                else { var yy = m.kind === "ul" ? y1 + (y2 - y1) * 0.06 : y1 + (y2 - y1) * 0.44, lw = Math.max(0.9, (y2 - y1) * 0.08); ops += cs + " RG " + f2(lw) + " w " + f2(x1) + " " + f2(yy) + " m " + f2(x2) + " " + f2(yy) + " l S "; }
                            });
                            if (!quads.length) return;
                            rect = [Math.min.apply(null, allX), Math.min.apply(null, allY), Math.max.apply(null, allX), Math.max.apply(null, allY)].map(f2);
                            var d = base(m, m.kind === "hl" ? "Highlight" : m.kind === "ul" ? "Underline" : "StrikeOut", rect, col);
                            d.QuadPoints = quads.map(f2); if (m.kind === "hl") d.CA = 0.42;
                            d.AP = ap(rect, ops, m.kind === "hl" ? 0.42 : 1, m.kind === "hl");
                            add(page, d); return;
                        }
                        if (m.kind === "pen" || m.kind === "marker") {
                            pts = (m.pts || []).map(function (p) { return P(n, p[0], p[1]); }); if (!pts.length) return;
                            var lw2 = m.kind === "marker" ? w * 5 : w;
                            xs = pts.map(function (p) { return p[0]; }); ys = pts.map(function (p) { return p[1]; });
                            rect = [Math.min.apply(null, xs) - lw2, Math.min.apply(null, ys) - lw2, Math.max.apply(null, xs) + lw2, Math.max.apply(null, ys) + lw2].map(f2);
                            var path = pts.map(function (p, i) { return f2(p[0]) + " " + f2(p[1]) + (i ? " l" : " m"); }).join(" ") + (pts.length === 1 ? " " + f2(pts[0][0] + 0.01) + " " + f2(pts[0][1]) + " l" : "");
                            var di = base(m, "Ink", rect, col);
                            di.InkList = [pts.reduce(function (a, p) { a.push(f2(p[0]), f2(p[1])); return a; }, [])];
                            di.BS = { W: lw2 }; if (m.kind === "marker") di.CA = 0.42;
                            di.AP = ap(rect, cs + " RG " + f2(lw2) + " w 1 J 1 j " + path + " S", m.kind === "marker" ? 0.42 : 1, m.kind === "marker");
                            add(page, di); return;
                        }
                        if (m.kind === "line" || m.kind === "arrow") {
                            var a1 = P(n, m.x1, m.y1), a2 = P(n, m.x2, m.y2);
                            rect = [Math.min(a1[0], a2[0]) - 8, Math.min(a1[1], a2[1]) - 8, Math.max(a1[0], a2[0]) + 8, Math.max(a1[1], a2[1]) + 8].map(f2);
                            var dl = base(m, "Line", rect, col); dl.L = [a1[0], a1[1], a2[0], a2[1]].map(f2); dl.BS = { W: w };
                            var lops = cs + " RG " + f2(w) + " w 1 J " + f2(a1[0]) + " " + f2(a1[1]) + " m " + f2(a2[0]) + " " + f2(a2[1]) + " l S";
                            if (m.kind === "arrow") {
                                dl.LE = [N.of("None"), N.of("OpenArrow")];
                                var an = Math.atan2(a2[1] - a1[1], a2[0] - a1[0]), Ln = 6 + w * 3;
                                lops += " " + f2(a2[0] - Ln * Math.cos(an - 0.45)) + " " + f2(a2[1] - Ln * Math.sin(an - 0.45)) + " m " + f2(a2[0]) + " " + f2(a2[1]) + " l " + f2(a2[0] - Ln * Math.cos(an + 0.45)) + " " + f2(a2[1] - Ln * Math.sin(an + 0.45)) + " l S";
                            }
                            dl.AP = ap(rect, lops, 1, false); add(page, dl); return;
                        }
                        if (m.kind === "rect" || m.kind === "ellipse") {
                            var b1 = P(n, m.x1, m.y1), b2 = P(n, m.x2, m.y2);
                            var X1 = Math.min(b1[0], b2[0]), Y1 = Math.min(b1[1], b2[1]), X2 = Math.max(b1[0], b2[0]), Y2 = Math.max(b1[1], b2[1]);
                            rect = [X1 - w, Y1 - w, X2 + w, Y2 + w].map(f2);
                            var ds = base(m, m.kind === "rect" ? "Square" : "Circle", rect, col); ds.BS = { W: w };
                            var sops;
                            if (m.kind === "rect") sops = cs + " RG " + f2(w) + " w " + f2(X1) + " " + f2(Y1) + " " + f2(X2 - X1) + " " + f2(Y2 - Y1) + " re S";
                            else { var cx = (X1 + X2) / 2, cy = (Y1 + Y2) / 2, rx = (X2 - X1) / 2, ry = (Y2 - Y1) / 2, kk = 0.5523; sops = cs + " RG " + f2(w) + " w " + [f2(cx + rx), f2(cy), "m", f2(cx + rx), f2(cy + ry * kk), f2(cx + rx * kk), f2(cy + ry), f2(cx), f2(cy + ry), "c", f2(cx - rx * kk), f2(cy + ry), f2(cx - rx), f2(cy + ry * kk), f2(cx - rx), f2(cy), "c", f2(cx - rx), f2(cy - ry * kk), f2(cx - rx * kk), f2(cy - ry), f2(cx), f2(cy - ry), "c", f2(cx + rx * kk), f2(cy - ry), f2(cx + rx), f2(cy - ry * kk), f2(cx + rx), f2(cy), "c S"].join(" "); }
                            ds.AP = ap(rect, sops, 1, false); add(page, ds); return;
                        }
                        if (m.kind === "text" || m.kind === "date") {
                            var ti = T.textImage(m), c1 = P(n, ti.x, ti.y + ti.h), c2 = P(n, ti.x + ti.w, ti.y);
                            var R = [Math.min(c1[0], c2[0]), Math.min(c1[1], c2[1]), Math.max(c1[0], c2[0]), Math.max(c1[1], c2[1])].map(f2);
                            return doc.embedPng(ti.src).then(function (img) {
                                var df = base(m, "FreeText", R, col);
                                df.DA = L.PDFString.of("/Helv " + f2(m.fs) + " Tf " + cs + " rg"); df.BS = { W: 0 };
                                df.AP = ap(R, "q " + f2(R[2] - R[0]) + " 0 0 " + f2(R[3] - R[1]) + " " + R[0] + " " + R[1] + " cm /Im0 Do Q", 1, false, img.ref);
                                add(page, df);
                            });
                        }
                    });
                });
                return chain.then(function () { return doc.save(); });
            });
        }).then(function (bytes) {
            VK.download(pdfBlob(bytes), title() + " (with comments).pdf");
            VK.toast("Downloaded. Highlights, drawings, shapes and text boxes are real PDF comments, so Acrobat, Edge or Chrome can move, change and reply to them.");
        }).catch(function (e) { VK.toast("Couldn't make it: " + err(e)); });
    });

    // ---- Download: no unapplied redactions; a completed signing round adds its audit trail page
    var baseExport = VK.exportLocal;
    VK.exportLocal = function (fileName) {
        if (redactions().length) { VK.toast("Some places are marked for redaction but not blacked out yet. Press Apply redactions first (Protect tab), or remove those marks."); return Promise.reject(new Error("redactions not applied")); }
        var sf = st().signflow;
        if (!sf || sf.status !== "done") return baseExport(fileName);
        return finalBytes().then(function (bytes) { return auditPage(bytes, sf); }).then(function (bytes) { VK.download(pdfBlob(bytes), fileName); });
    };
    function auditPage(bytes, sf) {
        return T.pdfLib().then(function (L) {
            return L.PDFDocument.load(bytes, { updateMetadata: false }).then(function (doc) {
                var W = 595.28, H = 841.89, k = 3, c = document.createElement("canvas"); c.width = W * k; c.height = H * k;
                var x = c.getContext("2d"); x.scale(k, k); x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
                var y = 60, line = function (t, size, bold, colour) { x.font = (bold ? "bold " : "") + size + "px Inter, Segoe UI, Arial, sans-serif"; x.fillStyle = colour || "#1d1f3a"; x.fillText(t, 50, y, W - 100); y += size * 1.5; };
                var dt = function (s) { return s ? new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : ""; };
                line("Certificate of completion", 20, true, "#16205E"); y += 4;
                line(title(), 12, true); line("Round " + sf.id + " · sent by " + (sf.by && sf.by.name) + " on " + dt(sf.at) + " · completed " + dt(sf.doneAt), 9, false, "#6b6f8f"); y += 8;
                line("Signers", 13, true);
                (sf.signers || []).forEach(function (s, i) { line((i + 1) + ". " + s.name + " <" + s.email + ">  ·  signed " + dt(s.at) + (s.ip ? "  ·  IP " + s.ip : ""), 10); });
                y += 8; line("Audit trail", 13, true);
                (sf.audit || []).forEach(function (a) { if (y > H - 50) return; line(dt(a.at) + "  ·  " + a.who + ": " + a.what + (a.ip ? "  (IP " + a.ip + ")" : ""), 8.5, false, "#3a3d5c"); });
                y = H - 40; line("Made by Vaikunth Desk · Shashwat Reader. Times are in this computer's time zone. The server keeps the same record in the company's audit log.", 7.5, false, "#8a8db0");
                return doc.embedPng(c.toDataURL("image/png")).then(function (img) { doc.addPage([W, H]).drawImage(img, { x: 0, y: 0, width: W, height: H }); return doc.save(); });
            });
        });
    }

    // ---- send for signature
    var people = null, signers = [];
    VK.on("sendSign", function () {
        if (!need()) return;
        var sf = st().signflow;
        if (sf && sf.status === "out") { VK.handlers.signStatus(); return; }
        signers = []; $("ssMsg").value = ""; if (window.clearModernDatePickerWithLabel) window.clearModernDatePickerWithLabel("#ssDue"); else $("ssDue").value = ""; paintSigners();
        open("sendSignDialog");
        (people ? Promise.resolve(people) : fetch("/reader/tools/people").then(function (r) { return r.json(); }).then(function (r) { people = r.people || []; return people; })).then(function (list) {
            ddFill("ssPick", list.map(function (p) { return { value: p.id, text: p.name + (p.me ? " (you)" : "") + " · " + p.email }; }));
        });
    });
    function paintSigners() {
        $("ssList").innerHTML = signers.length ? signers.map(function (p, i) { return "<li><span class='rd-ss-no'>" + (i + 1) + "</span><b>" + esc(p.name) + "</b><small>" + esc(p.email) + "</small><button type='button' data-ss-up='" + i + "' title='Move up'" + (i ? "" : " disabled") + "><i class='fa fa-arrow-up'></i></button><button type='button' data-ss-del='" + i + "' title='Take off'><i class='fa fa-times'></i></button></li>"; }).join("")
            : "<li class='vk-muted'>Nobody yet. Pick people from your company above.</li>";
    }
    ddOn("ssPick", function (id) {
        setTimeout(function () { if (window.clearModernDropdownWithLabel) window.clearModernDropdownWithLabel("#ssPick"); }, 0);
        if (!id || signers.some(function (s) { return s.id === id; })) return;
        var p = (people || []).filter(function (x) { return x.id === id; })[0]; if (p) { signers.push(p); paintSigners(); }
    });
    $("ssList") && $("ssList").addEventListener("click", function (e) {
        var u = e.target.closest("[data-ss-up]"), d = e.target.closest("[data-ss-del]");
        if (u) { var i = +u.getAttribute("data-ss-up"), t = signers[i - 1]; signers[i - 1] = signers[i]; signers[i] = t; paintSigners(); }
        if (d) { signers.splice(+d.getAttribute("data-ss-del"), 1); paintSigners(); }
    });
    function flowCall(body) {
        body.documentId = VK.docId;
        return Promise.resolve(VK.save(JSON.stringify(st()))).then(function () { return postJson("/reader/tools/signflow", body); }).then(function (res) {
            if (!res.ok) { VK.toast(res.error || "That didn't work."); return null; }
            st().signflow = res.signflow; RD.changed(); paintFlow(); live && live.send({ t: "sf", sf: res.signflow });
            VK.toast(res.message);
            return res;
        });
    }
    VK.on("sendSignGo", function () {
        if (!signers.length) { VK.toast("Add at least one person to sign."); return; }
        flowCall({ action: "start", signers: signers.map(function (s) { return { userId: s.id }; }), ordered: radio("ssOrder") !== "any", message: $("ssMsg").value, due: $("ssDue").value || null })
            .then(function (r) { if (r) shut("sendSignDialog"); });
    });
    function mySlot(sf) { return sf && (sf.signers || []).filter(function (s) { return s.userId === VK.meId; })[0]; }
    VK.on("signStatus", function () {
        var sf = st().signflow;
        if (!sf) { VK.toast("This PDF hasn't been sent for signature."); return; }
        var dt = function (s) { return s ? new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""; };
        var label = { waiting: "Waiting", sent: "Asked to sign", signed: "Signed", declined: "Declined" };
        $("sgHead").innerHTML = "<b>" + esc({ out: "Out for signature", done: "Completed", declined: "Declined", cancelled: "Cancelled" }[sf.status] || sf.status) + "</b> · sent by " + esc(sf.by && sf.by.name) + " on " + dt(sf.at) + (sf.ordered ? " · in order" : " · any order") + (sf.due ? " · sign by " + esc(sf.due) : "");
        $("sgList").innerHTML = (sf.signers || []).map(function (s, i) { return "<li class='rd-sg-" + s.status + "'><span class='rd-ss-no'>" + (i + 1) + "</span><b>" + esc(s.name) + "</b><small>" + esc(label[s.status] || s.status) + (s.at ? " · " + dt(s.at) : s.sentAt ? " · " + dt(s.sentAt) : "") + (s.reason ? " · “" + esc(s.reason) + "”" : "") + "</small></li>"; }).join("");
        $("sgAudit").innerHTML = (sf.audit || []).slice().reverse().map(function (a) { return "<tr><td>" + dt(a.at) + "</td><td>" + esc(a.who) + "</td><td>" + esc(a.what) + "</td><td>" + esc(a.ip || "") + "</td></tr>"; }).join("");
        var mine = sf.by && sf.by.userId === VK.meId;
        $("sgRemind").hidden = !(mine && sf.status === "out"); $("sgCancel").hidden = !(mine && sf.status === "out");
        open("signStatusDialog");
    });
    $("sgRemind") && $("sgRemind").addEventListener("click", function () { flowCall({ action: "remind" }); });
    $("sgCancel") && $("sgCancel").addEventListener("click", function () { ask("Cancel signing", "Stop this signing round? Signers who haven't signed won't be able to.", "Stop it", function () { flowCall({ action: "cancel" }).then(function (r) { if (r) shut("signStatusDialog"); }); }); });
    /** The strip under the ribbon: whose turn it is, and the buttons for the signer. */
    function paintFlow() {
        var bar = $("signBar"), sf = st().signflow; if (!bar) return;
        if (!sf || sf.status === "cancelled") { bar.hidden = true; return; }
        var slot = mySlot(sf), signedN = (sf.signers || []).filter(function (s) { return s.status === "signed"; }).length, total = (sf.signers || []).length;
        var html;
        if (sf.status === "done") html = "<i class='fa fa-check-circle'></i> Signed by everyone (" + total + "). Download gives the PDF with the audit trail page. <button type='button' class='vk-btn vk-btn-light vk-btn-sm' data-cmd='signStatus'>Details</button>";
        else if (sf.status === "declined") html = "<i class='fa fa-times-circle'></i> A signer declined. <button type='button' class='vk-btn vk-btn-light vk-btn-sm' data-cmd='signStatus'>Details</button>";
        else if (slot && slot.status === "sent") {
            var signedHere = T.marks().some(function (m) { return (m.kind === "sign") && m.by === VK.me && m.at > (slot.sentAt || ""); });
            html = "<i class='fa fa-pencil-square-o'></i> <b>" + esc(sf.by && sf.by.name) + "</b> asked you to sign this PDF" + (sf.message ? ": “" + esc(sf.message) + "”" : ".") +
                (signedHere ? " <button type='button' class='vk-btn vk-btn-primary vk-btn-sm' data-cmd='signFinish'><i class='fa fa-check'></i> Finish signing</button>" : " <button type='button' class='vk-btn vk-btn-primary vk-btn-sm' data-cmd='signature'><i class='fa fa-pencil'></i> Sign now</button>") +
                " <button type='button' class='vk-btn vk-btn-light vk-btn-sm' data-cmd='signDecline'>Decline</button>";
        }
        else html = "<i class='fa fa-clock-o'></i> Out for signature: " + signedN + " of " + total + " signed. <button type='button' class='vk-btn vk-btn-light vk-btn-sm' data-cmd='signStatus'>Details</button>";
        bar.innerHTML = html; bar.hidden = false; bar.className = "rd-signbar rd-sb-" + sf.status + (slot && slot.status === "sent" ? " rd-sb-me" : "");
    }
    RD.on("loaded", paintFlow);
    var changed0 = RD.changed, flowT = 0;
    RD.changed = function () { changed0(); if (st().signflow) { clearTimeout(flowT); flowT = setTimeout(paintFlow, 50); } };
    VK.on("signFinish", function () {
        var sf = st().signflow, slot = mySlot(sf); if (!slot) return;
        if (!T.marks().some(function (m) { return m.kind === "sign" && m.by === VK.me && m.at > (slot.sentAt || ""); })) { VK.toast("Put your signature on the PDF first (Sign now)."); return; }
        flowCall({ action: "signed" });
    });
    VK.on("signDecline", function () { $("sdWhy").value = ""; open("declineDialog"); });
    VK.on("signDeclineGo", function () { flowCall({ action: "decline", reason: $("sdWhy").value }).then(function (r) { if (r) shut("declineDialog"); }); });

    // ---- live review together: marks, notes and bookmarks reach everyone who has this PDF open
    var live = null, liveSeen = {}, livePeople = {}, livePdfSig = "", liveTimer = null;
    function sigOf() { if (st().file) return "file:" + st().file; var p = st().pdf || ""; return p.length + ":" + p.slice(0, 40) + p.slice(-40); }
    function snapshot() {
        var out = {};
        T.marks().forEach(function (m) { out["m" + m.id] = JSON.stringify(m); });
        (st().notes || []).forEach(function (n) { out["n" + n.id] = JSON.stringify(n); });
        out.bm = JSON.stringify((st().bookmarks || []).slice().sort());
        return out;
    }
    function paintLive() {
        var box = $("rdPeople"); if (!box) return;
        if (!box.closest(".vk-appbar")) { var at = document.querySelector(".vk-appbar .vk-appbar-about, .vk-appbar-about"); if (at) at.insertAdjacentElement("beforebegin", box); }
        var list = Object.keys(livePeople).map(function (k) { return livePeople[k]; });
        box.innerHTML = list.map(function (p) { return "<span class='rd-person' style='background:" + esc(p.color) + "' title='" + esc(p.name + (p.where ? " · on page " + p.where : "") + " · reviewing live") + "'>" + esc(p.initials || "?") + "</span>"; }).join("");
        box.hidden = !list.length;
    }
    function liveTick() {
        if (!live || !Object.keys(livePeople).length) return;
        var now = snapshot(), ops = [];
        Object.keys(now).forEach(function (k) { if (liveSeen[k] !== now[k]) ops.push(k === "bm" ? { t: "b", list: JSON.parse(now.bm) } : { t: k[0], id: k.slice(1), v: JSON.parse(now[k]) }); });
        Object.keys(liveSeen).forEach(function (k) { if (!(k in now)) ops.push({ t: k[0], id: k.slice(1), v: null }); });
        liveSeen = now;
        if (ops.length) live.send({ t: "ops", ops: ops.slice(0, 400) });
        var sg = sigOf(); if (livePdfSig && sg !== livePdfSig) live.send({ t: "pdf" }); livePdfSig = sg;
    }
    function liveReceive(from, raw) {
        var op; try { op = JSON.parse(raw); } catch (e) { return; }
        var who = livePeople[from] ? livePeople[from].name : "Someone", s = st();
        if (op.t === "ops") {
            var pages = {}, lists = false;
            op.ops.forEach(function (o) {
                if (o.t === "m") {
                    s.marks = (s.marks || []).filter(function (m) { if (m.id === o.id) { pages[m.page] = 1; return false; } return true; });
                    if (o.v) { s.marks.push(o.v); pages[o.v.page] = 1; }
                } else if (o.t === "n") {
                    s.notes = (s.notes || []).filter(function (n) { return n.id !== o.id; }); if (o.v) s.notes.push(o.v); lists = true;
                } else if (o.t === "b") { s.bookmarks = o.list || []; lists = true; }
            });
            Object.keys(pages).forEach(function (n) { T.paint(+n); }); T.countMarks();
            if (lists) RD.refreshLists();
            liveSeen = snapshot();
        } else if (op.t === "pdf") {
            var bar = $("liveBar"); if (bar) { bar.innerHTML = "<i class='fa fa-refresh'></i> " + esc(who) + " changed the pages of this PDF. <button type='button' class='vk-btn vk-btn-primary vk-btn-sm' onclick='location.reload()'>Show the new pages</button>"; bar.hidden = false; }
        } else if (op.t === "sf") { s.signflow = op.sf; paintFlow(); }
        else if (op.t === "hi" && live) { live.send({ t: "state", marks: s.marks || [], notes: s.notes || [], bookmarks: s.bookmarks || [] }); }
        else if (op.t === "state" && !live.synced) {
            live.synced = true;
            var mine = {}; (s.marks || []).forEach(function (m) { mine[m.id] = 1; });
            (op.marks || []).forEach(function (m) { if (!mine[m.id]) s.marks.push(m); });
            var nm = {}; (s.notes || []).forEach(function (n) { nm[n.id] = 1; }); (op.notes || []).forEach(function (n) { if (!nm[n.id]) s.notes.push(n); });
            T.paintAll(); T.countMarks(); RD.refreshLists(); liveSeen = snapshot();
        }
    }
    function liveStart() {
        if (!VK.docId || !VK.loadScript || live) return;
        VK.loadScript("/_content/Vaikunth.UI/lib/signalr/signalr.min.js").then(function () {
            var c = new signalR.HubConnectionBuilder().withUrl("/hubs/coedit").withAutomaticReconnect([0, 2000, 5000, 10000, 30000]).configureLogging(signalR.LogLevel.None).build();
            live = { conn: c, synced: false, send: function (o) { c.invoke("Op", JSON.stringify(o)).catch(function () { }); } };
            c.on("joined", function (p) { livePeople[p.id] = p; paintLive(); VK.toast(p.name + " opened this PDF. Your marks and notes now reach each other as you make them.", "info"); });
            c.on("left", function (id) { var p = livePeople[id]; delete livePeople[id]; paintLive(); if (p) VK.toast(p.name + " closed the PDF."); });
            c.on("where", function (id, w) { if (livePeople[id]) { livePeople[id].where = w; paintLive(); } });
            c.on("op", liveReceive);
            var join = function () {
                return c.invoke("Join", VK.docId).then(function (list) {
                    livePeople = {}; (list || []).forEach(function (p) { livePeople[p.id] = p; }); paintLive();
                    liveSeen = snapshot(); livePdfSig = sigOf();
                    if ((list || []).length) live.send({ t: "hi" });
                    c.invoke("Where", String(RD.cur())).catch(function () { });
                });
            };
            c.onreconnected(join);
            return c.start().then(join);
        }).catch(function () { live = null; });
        liveTimer = setInterval(liveTick, 1200);
    }
    RD.on("cur", function (n) { if (live && live.conn) live.conn.invoke("Where", String(n)).catch(function () { }); });
    RD.on("loaded", function () { if (!live) setTimeout(liveStart, 1200); });

    // ---- keep the ribbon buttons that switch a tool on in step
    var setTool0 = T.setTool;
    T.setTool = function (t) {
        setTool0(t);
        var cur = T.tool();
        document.querySelectorAll(".rd-ftool").forEach(function (b) { b.classList.toggle("on", cur === "field" && b.getAttribute("data-arg") === fieldType); });
    };

    // what reader-suite.js builds on
    RD.pro = { textItems: textItems, textLines: textLines, itemsOf: itemsOf, joinLines: joinLines, paperColour: paperColour, inkColour: inkColour, postForm: postForm, tess: tess, tessPath: TESS, saveAs: saveAs, opened: opened, finalBytes: finalBytes, title: title, pdfBlob: pdfBlob, stampPng: dscStampPng, config: function () { return cfg; }, need: need, err: err, ask: ask };
})();
