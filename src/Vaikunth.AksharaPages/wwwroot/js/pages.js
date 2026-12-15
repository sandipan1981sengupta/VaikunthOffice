/* Akshara Pages · the word processor. This file: the document, saving, the File window, Home, Layout and View.
   pages-insert.js adds the Insert and References tabs, pages-review.js the Review tab (comments, tracked edits).
   They share window.PG. Every ribbon button is a data-cmd handled with VK.on (vaikunth.js). */
(function () {
    "use strict";
    var PG = window.PG = {};
    var page = PG.page = document.getElementById("page");
    var header = PG.header = document.getElementById("pgHeader");
    var footer = PG.footer = document.getElementById("pgFooter");
    var sheet = PG.sheet = document.getElementById("sheet");
    var scroller = PG.scroller = document.getElementById("scroller");
    var CM = PG.CM = 37.8;   // pixels in a centimetre at 100%

    // ---------------------------------------------------------------- the document
    var data = {};
    try { data = JSON.parse(document.getElementById("docData").textContent || "{}"); } catch (e) { }
    var doc = PG.doc = {
        pageSize: data.pageSize || "A4", orientation: data.orientation || "portrait", margins: data.margins || "normal",
        columns: +data.columns || 1, lineNumbers: !!data.lineNumbers, pageBorder: data.pageBorder || "none", pageColor: data.pageColor || "",
        watermark: data.watermark || "", pageNumbers: data.pageNumbers || "none", showHeader: data.showHeader !== false,
        comments: Array.isArray(data.comments) ? data.comments : [], sources: Array.isArray(data.sources) ? data.sources : [],
        citeStyle: data.citeStyle || "apa", versions: Array.isArray(data.versions) ? data.versions : []
    };
    // keys added by newer modules (theme, design, mail merge, protection…) are kept as they are
    Object.keys(data).forEach(function (k) { if (!(k in doc) && !/^(html|Html|header|footer|enc|hint)$/.test(k)) doc[k] = data[k]; });
    PG.rawData = data;

    /** Pasted or stored HTML without anything that can run (scripts, frames, on… handlers, javascript: links) or Word clutter. */
    PG.clean = function (html) {
        var d = new DOMParser().parseFromString("<body>" + (html || "") + "</body>", "text/html");
        d.querySelectorAll("script,iframe,object,embed,link,meta,style,title,base,form,input,button,textarea,select").forEach(function (n) { n.remove(); });
        d.body.querySelectorAll("*").forEach(function (el) {
            if (el.tagName.indexOf(":") > 0) { el.replaceWith.apply(el, el.childNodes); return; }   // <o:p> and friends from Word
            Array.prototype.slice.call(el.attributes).forEach(function (a) {
                var n = a.name.toLowerCase(), v = a.value || "";
                if (n.indexOf("on") === 0) el.removeAttribute(a.name);
                else if ((n === "href" || n === "src" || n === "xlink:href") && /^\s*(javascript|vbscript|data:text)/i.test(v)) el.removeAttribute(a.name);
                else if (n === "class" && /^Mso/.test(v)) el.removeAttribute(a.name);
                else if (n === "style" && /mso-/i.test(v)) el.setAttribute("style", v.split(";").filter(function (p) { return !/mso-/i.test(p); }).join(";"));
            });
            if (el.tagName === "A" && el.getAttribute("href") && !/^#/.test(el.getAttribute("href"))) { el.setAttribute("target", "_blank"); el.setAttribute("rel", "noopener"); }
        });
        var walker = d.createTreeWalker(d.body, NodeFilter.SHOW_COMMENT), dead = [];
        while (walker.nextNode()) dead.push(walker.currentNode);
        dead.forEach(function (c) { c.remove(); });
        return d.body.innerHTML;
    };
    page.innerHTML = PG.clean(data.html || data.Html || "<p><br></p>");
    header.innerHTML = PG.clean(data.header || "");
    footer.innerHTML = PG.clean(data.footer || "");
    document.execCommand("styleWithCSS", false, true);
    try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch (e) { }

    var lastSnap = doc.versions.length ? Date.parse(doc.versions[0].at) || 0 : 0;
    /** Keeps the current text as a version (newest first, at most 15). */
    PG.snapshot = function (force) {
        var now = Date.now();
        if (!force && now - lastSnap < 10 * 60 * 1000) return;
        if (doc.versions.length && doc.versions[0].html === page.innerHTML && doc.versions[0].header === header.innerHTML) return;
        lastSnap = now;
        doc.versions.unshift({ at: new Date(now).toISOString(), by: VK.me || "", html: page.innerHTML, header: header.innerHTML, footer: footer.innerHTML });
        if (doc.versions.length > 15) doc.versions.length = 15;
    };
    function content() {
        var o = {};
        for (var k in doc) o[k] = doc[k];
        o.html = page.innerHTML; o.header = header.innerHTML; o.footer = footer.innerHTML;
        return JSON.stringify(o);
    }
    PG.content = content;
    VK.getContent = content;
    var stampTimer;
    PG.changed = function () {
        clearTimeout(stampTimer);
        stampTimer = setTimeout(function () { counts(); PG.snapshot(false); if (PG.afterChange) PG.afterChange(); }, 400);
        VK.changed(function () { return PG.content(); });
    };
    var changed = PG.changed;

    // ---------------------------------------------------------------- selection helpers
    var saved = null;
    function inDoc(node) { return node && (page.contains(node) || header.contains(node) || footer.contains(node)); }
    PG.inDoc = inDoc;
    PG.keep = function () {
        var s = window.getSelection();
        if (s.rangeCount && inDoc(s.anchorNode)) saved = s.getRangeAt(0).cloneRange();
    };
    PG.restore = function () {
        var host = saved && (header.contains(saved.startContainer) ? header : footer.contains(saved.startContainer) ? footer : page);
        (host || page).focus({ preventScroll: true });
        if (saved && inDoc(saved.startContainer)) { var s = window.getSelection(); s.removeAllRanges(); s.addRange(saved); }
    };
    PG.setSaved = function (r) { saved = r; };
    /** The selection when it is in the document (or the last one that was). */
    PG.range = function () {
        var s = window.getSelection();
        if (s.rangeCount && inDoc(s.anchorNode)) return s.getRangeAt(0);
        // someone is typing in a box (a window, the Find bar): read the last place in the document, but don't move the caret there
        var ae = document.activeElement, typing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName);
        if (saved && inDoc(saved.startContainer)) { if (!typing) PG.restore(); return saved; }
        var r = document.createRange(); r.selectNodeContents(page); r.collapse(false);
        if (typing) return r;
        page.focus({ preventScroll: true });
        var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
        return r;
    };
    document.addEventListener("selectionchange", function () { var s = window.getSelection(); if (s.rangeCount && inDoc(s.anchorNode)) { saved = s.getRangeAt(0).cloneRange(); refreshSoon(); } });

    var BLOCKS = PG.BLOCKS = "p,h1,h2,h3,h4,h5,h6,li,blockquote,pre";
    function hostOf(node) { return header.contains(node) ? header : footer.contains(node) ? footer : page; }
    /** The paragraphs the selection touches (the innermost ones). */
    PG.blocks = function () {
        var r = PG.range(), host = hostOf(r.startContainer);
        var start = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
        var first = start && start.closest(BLOCKS);
        if (!first || !host.contains(first)) {
            document.execCommand("formatBlock", false, "<p>");
            r = PG.range();
            start = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
            first = start && start.closest(BLOCKS);
        }
        var list = Array.prototype.filter.call(host.querySelectorAll(BLOCKS), function (b) { return r.intersectsNode(b) && !b.querySelector(BLOCKS); });
        if (!list.length && first) list = [first];
        return list;
    };
    PG.eachBlock = function (fn) { PG.blocks().forEach(fn); changed(); refreshSoon(); };

    /** Gives the selected text a look (inline styles on a span), e.g. { fontSize: "14pt" }. */
    PG.inline = function (styles) {
        var r = PG.range();
        if (r.collapsed) {
            var span = document.createElement("span");
            for (var k in styles) span.style[k] = styles[k];
            span.textContent = "\u200b";
            r.insertNode(span);
            var s = window.getSelection(), nr = document.createRange();
            nr.setStart(span.firstChild, 1); nr.collapse(true); s.removeAllRanges(); s.addRange(nr);
            return;
        }
        document.execCommand("styleWithCSS", false, false);
        document.execCommand("fontSize", false, "7");
        document.execCommand("styleWithCSS", false, true);
        var made = [];
        [page, header, footer].forEach(function (h) {
            h.querySelectorAll('font[size="7"], span[style*="xxx-large"]').forEach(function (f) {
                var sp = document.createElement("span");
                if (f.tagName === "SPAN") { sp.setAttribute("style", f.getAttribute("style")); sp.style.fontSize = ""; }
                if (f.getAttribute("face")) sp.style.fontFamily = f.getAttribute("face");
                if (f.getAttribute("color")) sp.style.color = f.getAttribute("color");
                for (var k in styles) sp.style[k] = styles[k];
                while (f.firstChild) sp.appendChild(f.firstChild);
                f.replaceWith(sp);
                made.push(sp);
                sp.querySelectorAll("span").forEach(function (inner) { for (var k in styles) inner.style[k] = ""; if (!inner.getAttribute("style")) inner.replaceWith.apply(inner, inner.childNodes); });
            });
        });
        if (made.length) {   // keep the same text selected, so the next button works on it too
            var nr2 = document.createRange(); nr2.setStartBefore(made[0]); nr2.setEndAfter(made[made.length - 1]);
            var sel2 = window.getSelection(); sel2.removeAllRanges(); sel2.addRange(nr2); saved = nr2.cloneRange();
        }
        changed();
    };
    /** Runs a browser editing command on the selection. */
    PG.exec = function (cmd, arg) { PG.restore(); document.execCommand(cmd, false, arg == null ? null : arg); changed(); refreshSoon(); };
    PG.insertHTML = function (html) { PG.restore(); document.execCommand("insertHTML", false, html); changed(); };
    /** Puts HTML at the cursor without the browser's editing command (it moves locked pieces such as citations out of their paragraph). */
    PG.insertNodes = function (html) {
        PG.restore();
        var r = PG.range(), t = document.createElement("template");
        t.innerHTML = html;
        var last = t.content.lastChild;
        r.deleteContents();
        r.insertNode(t.content);
        if (last) { var nr = document.createRange(); nr.setStartAfter(last); nr.collapse(true); var s = window.getSelection(); s.removeAllRanges(); s.addRange(nr); saved = nr.cloneRange(); }
        changed();
    };
    PG.uid = function (p) { return (p || "x") + Math.random().toString(36).slice(2, 9); };
    PG.esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
    PG.dialog = function (id) { var d = document.getElementById(id); if (d && !d.open) d.showModal(); return d; };
    // closes at once (no slide-out): a modal window makes the page inert, so text can only go in after it is closed
    PG.close = function (id) { var d = document.getElementById(id); if (d && d.open) d.close(); };
    PG.val = function (id) { var e = document.getElementById(id); return e ? e.value.trim() : ""; };
    PG.set = function (id, v) { var e = document.getElementById(id); if (e) e.value = v == null ? "" : v; };
    var askFn = null;
    /** A small window with one box: PG.ask("Bookmark", "Name", "", function (text) { … }). */
    PG.ask = function (title, label, value, fn) {
        PG.keep();
        var d = document.getElementById("promptDialog");
        d.querySelector("h3").textContent = title;
        var lab = d.querySelector(".vk-dialog-body label"); if (lab) lab.textContent = label;
        var inp = document.getElementById("promptText"); inp.setAttribute("placeholder", label);
        PG.set("promptText", value || "");
        askFn = fn;
        d.showModal();
        setTimeout(function () { var s0 = window.getSelection(); if (s0) s0.removeAllRanges(); inp.focus(); inp.select(); }, 60);
    };
    VK.on("promptOk", function () { var v = PG.val("promptText"); PG.close("promptDialog"); var f = askFn; askFn = null; if (f) { PG.restore(); f(v); } });
    document.getElementById("promptText").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); VK.handlers.promptOk(); } });
    PG.confirm = function (title, text, yes, fn, danger) {
        if (typeof window.confirmMessageBox === "function")
            window.confirmMessageBox({ title: title, text: text, type: danger ? "warning" : "question", danger: !!danger, confirmText: yes, cancelText: "Cancel", onConfirm: fn });
        else if (window.confirm(text)) fn();
    };

    // ---------------------------------------------------------------- Home: clipboard
    var native = ["bold", "italic", "underline", "strikeThrough", "subscript", "superscript", "outdent", "indent",
        "justifyLeft", "justifyCenter", "justifyRight", "justifyFull", "undo", "redo", "removeFormat", "cut", "copy", "fontName"];
    VK.fallback = function (cmd, arg) { if (native.indexOf(cmd) >= 0) PG.exec(cmd, arg); };
    function paintMenu(id, c) { var m = document.getElementById(id); if (!m) return; var b = m.querySelector(".vk-rb-main"); if (b) { b.setAttribute("data-arg", c); b.style.setProperty("--swatch", c); b.classList.add("pg-has-swatch"); } }
    VK.on("foreColor", function (c) { PG.exec("foreColor", c); paintMenu("colorMenu", c); });
    VK.on("hiliteColor", function (c) { PG.exec("hiliteColor", c); if (c !== "transparent") paintMenu("hiliteMenu", c); });
    paintMenu("colorMenu", "#C24A1C"); paintMenu("hiliteMenu", "#FDE68A");

    function pasteText(t) { PG.restore(); document.execCommand("insertText", false, t); changed(); }
    VK.on("paste", function () {
        if (navigator.clipboard && navigator.clipboard.read) {
            navigator.clipboard.read().then(function (items) {
                var html = items.find(function (i) { return i.types.indexOf("text/html") >= 0; });
                if (html) return html.getType("text/html").then(function (b) { return b.text(); }).then(function (h) { PG.insertHTML(PG.clean(h)); });
                var txt = items.find(function (i) { return i.types.indexOf("text/plain") >= 0; });
                if (txt) return txt.getType("text/plain").then(function (b) { return b.text(); }).then(pasteText);
            }).catch(function () { VK.toast("Your browser asks for Ctrl+V to paste.", "info"); });
        } else VK.toast("Use Ctrl+V to paste.", "info");
    });
    VK.on("pastePlain", function () {
        if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(pasteText).catch(function () { VK.toast("Use Ctrl+Shift+V to paste plain text.", "info"); });
        else VK.toast("Use Ctrl+Shift+V to paste plain text.", "info");
    });
    var plainNext = false;
    [page, header, footer].forEach(function (host) {
        host.addEventListener("paste", function (e) {
            var cd = e.clipboardData; if (!cd) return;
            var html = cd.getData("text/html"), text = cd.getData("text/plain");
            if (cd.files && cd.files.length && /^image\//.test(cd.files[0].type)) {
                e.preventDefault();
                var rd = new FileReader();
                rd.onload = function () { document.execCommand("insertImage", false, rd.result); changed(); };
                rd.readAsDataURL(cd.files[0]);
                return;
            }
            e.preventDefault();
            if (plainNext || !html) document.execCommand("insertText", false, text);
            else document.execCommand("insertHTML", false, PG.clean(html));
            plainNext = false;
            changed();
        });
    });

    // copy style: take the look at the cursor, then give it to the next text selected
    var painting = null;
    function paintOff() { painting = null; document.body.classList.remove("pg-painting"); refreshSoon(); }
    VK.on("copyStyle", function () {
        if (painting) { paintOff(); return; }
        var r = PG.range(), el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
        var cs = getComputedStyle(el);
        painting = { fontFamily: cs.fontFamily, fontSize: cs.fontSize, fontWeight: cs.fontWeight, fontStyle: cs.fontStyle, textDecoration: cs.textDecorationLine, color: cs.color };
        var bg = el.closest("[style*='background']"); if (bg && page.contains(bg) && !bg.matches(BLOCKS)) painting.backgroundColor = getComputedStyle(bg).backgroundColor;
        document.body.classList.add("pg-painting");
        refreshSoon();
        VK.toast("Now select the text that should look the same.", "info");
    });
    page.addEventListener("mouseup", function () {
        if (!painting) return;
        setTimeout(function () {
            var s = window.getSelection();
            if (!s.rangeCount || s.isCollapsed) return;
            PG.keep();
            PG.inline(painting);
            paintOff();
        }, 10);
    });

    // ---------------------------------------------------------------- Home: font
    var SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72];
    VK.on("fontPt", function (v) { PG.restore(); PG.inline({ fontSize: v + "pt" }); });
    function currentPt() {
        var r = PG.range(), el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
        return Math.round(parseFloat(getComputedStyle(el).fontSize) * 0.75 * 2) / 2;
    }
    VK.on("growFont", function () { var p = currentPt(), n = SIZES.find(function (s) { return s > p; }) || p + 12; PG.restore(); PG.inline({ fontSize: n + "pt" }); });
    VK.on("shrinkFont", function () { var p = currentPt(), n = SIZES.slice().reverse().find(function (s) { return s < p; }) || Math.max(6, p - 1); PG.restore(); PG.inline({ fontSize: n + "pt" }); });

    /** Calls fn(textNode, start, end) for each piece of text inside the range. */
    PG.eachText = function (r, fn) {
        var root = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentNode;
        var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
        while (walker.nextNode()) if (r.intersectsNode(walker.currentNode)) nodes.push(walker.currentNode);
        if (!nodes.length && r.startContainer.nodeType === 3) nodes.push(r.startContainer);
        var sc = r.startContainer, so = r.startOffset, ec = r.endContainer, eo = r.endOffset;
        nodes.forEach(function (n) {
            var s = n === sc ? so : 0, e = n === ec ? eo : n.nodeValue.length;
            if (e > s) fn(n, s, e);
        });
    };
    VK.on("changeCase", function (mode) {
        var r = PG.range();
        if (r.collapsed) { VK.toast("Select the words first.", "info"); return; }
        var first = true, sc = r.startContainer, so = r.startOffset, ec = r.endContainer, eo = r.endOffset;
        PG.eachText(r, function (n, s, e) {
            var t = n.nodeValue.slice(s, e), out;
            if (mode === "upper") out = t.toUpperCase();
            else if (mode === "lower") out = t.toLowerCase();
            else if (mode === "title") out = t.toLowerCase().replace(/(^|[\s\-(“"'])(\p{L})/gu, function (m, a, b) { return a + b.toUpperCase(); });
            else if (mode === "toggle") out = t.replace(/./g, function (c) { var u = c.toUpperCase(); return c === u ? c.toLowerCase() : u; });
            else { out = t.toLowerCase().replace(/([.!?]\s+)(\p{L})/gu, function (m, a, b) { return a + b.toUpperCase(); }); if (first) out = out.replace(/^(\s*)(\p{L})/u, function (m, a, b) { return a + b.toUpperCase(); }); }
            first = false;
            n.nodeValue = n.nodeValue.slice(0, s) + out + n.nodeValue.slice(e);
        });
        try { var nr = document.createRange(); nr.setStart(sc, so); nr.setEnd(ec, eo); var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(nr); } catch (x) { }
        changed();
    });

    // ---------------------------------------------------------------- Home: paragraph
    function listOf() { var s = window.getSelection(); var n = s.rangeCount && inDoc(s.anchorNode) ? s.anchorNode : saved && saved.startContainer; var el = n && (n.nodeType === 1 ? n : n.parentElement); return el && inDoc(el) ? el.closest("ul,ol") : null; }
    /** Chrome sometimes puts a new list inside the paragraph it came from: take it out. */
    function fixLists() {
        page.querySelectorAll("p > ul, p > ol").forEach(function (l) {
            var p = l.parentElement;
            if (p.style.lineHeight) l.querySelectorAll("li").forEach(function (li) { li.style.lineHeight = p.style.lineHeight; });
            p.before(l);
            if (!p.textContent.trim() && !p.querySelector("img")) p.remove();
        });
    }
    PG.fixLists = fixLists;
    var BULLETS = { disc: "disc", circle: "circle", square: "square", check: "pg-b-check", arrow: "pg-b-arrow", lotus: "pg-b-star" };
    VK.on("bullets", function (kind, btn) {
        PG.restore();
        var l = listOf(), fromMain = btn && btn.classList.contains("vk-rb-main");
        if (!l || l.tagName !== "UL") { document.execCommand("insertUnorderedList"); fixLists(); l = listOf(); }
        else if (fromMain) { document.execCommand("insertUnorderedList"); changed(); refreshSoon(); return; }
        if (l) {
            l.classList.remove("pg-b-check", "pg-b-arrow", "pg-b-star", "pg-checklist");
            var k = BULLETS[kind] || "disc";
            if (k.indexOf("pg-") === 0) { l.classList.add(k); l.style.listStyleType = ""; } else l.style.listStyleType = k;
            if (!l.className) l.removeAttribute("class");
        }
        changed(); refreshSoon();
    });
    VK.on("numbering", function (kind, btn) {
        PG.restore();
        var l = listOf(), fromMain = btn && btn.classList.contains("vk-rb-main");
        if (!l || l.tagName !== "OL") { document.execCommand("insertOrderedList"); fixLists(); l = listOf(); }
        else if (fromMain) { document.execCommand("insertOrderedList"); changed(); refreshSoon(); return; }
        if (l) l.style.listStyleType = kind || "decimal";
        changed(); refreshSoon();
    });
    VK.on("checklist", function () {
        PG.restore();
        var l = listOf();
        if (!l || l.tagName !== "UL") { document.execCommand("insertUnorderedList"); fixLists(); l = listOf(); }
        if (l) { l.classList.remove("pg-b-check", "pg-b-arrow", "pg-b-star"); l.classList.add("pg-checklist"); l.style.listStyleType = ""; }
        changed();
    });
    page.addEventListener("click", function (e) {
        var li = e.target.closest(".pg-checklist > li");
        if (li && e.clientX < li.getBoundingClientRect().left + 2) { li.classList.toggle("done"); changed(); }
    });
    VK.on("dirLtr", function () { PG.eachBlock(function (b) { b.dir = "ltr"; }); });
    VK.on("dirRtl", function () { PG.eachBlock(function (b) { b.dir = "rtl"; }); });
    VK.on("marks", function () {
        var on = !page.classList.contains("pg-marks");
        [page, header, footer].forEach(function (h) { h.classList.toggle("pg-marks", on); });
        refreshSoon();
    });
    VK.on("lineHeight", function (v) { PG.eachBlock(function (b) { b.style.lineHeight = v; }); });
    VK.on("spaceBefore", function (v) { PG.eachBlock(function (b) { b.style.marginTop = (+v || 0) + "pt"; }); });
    VK.on("spaceAfter", function (v) { PG.eachBlock(function (b) { b.style.marginBottom = (+v || 0) + "pt"; }); });
    VK.on("spaceReset", function () { PG.eachBlock(function (b) { b.style.marginTop = b.style.marginBottom = ""; }); });
    VK.on("indentLeft", function (v) { PG.eachBlock(function (b) { b.style.marginLeft = (+v || 0) ? v + "cm" : ""; }); });
    VK.on("indentRight", function (v) { PG.eachBlock(function (b) { b.style.marginRight = (+v || 0) ? v + "cm" : ""; }); });
    VK.on("shading", function (c) {
        if (c !== "transparent") { var m = document.querySelector('.vk-rb-main[data-cmd="shading"]'); if (m) { m.setAttribute("data-arg", c); m.style.setProperty("--swatch", c); m.classList.add("pg-has-swatch"); } }
        PG.eachBlock(function (b) {
            if (c === "transparent") { b.style.backgroundColor = ""; b.style.color = ""; if (!b.style.borderStyle) b.style.padding = ""; }
            else { b.style.backgroundColor = c; b.style.padding = b.style.padding || "4px 8px"; b.style.color = /^#(1E2060|14A3A0|C24A1C|3B3F5C)$/i.test(c) ? "#fff" : ""; }
        });
    });
    VK.on("border", function (kind) {
        PG.eachBlock(function (b) {
            b.style.border = ""; b.style.borderRadius = "";
            b.style.padding = b.style.backgroundColor ? "4px 8px" : "";
            if (kind === "bottom") { b.style.borderBottom = "1.5px solid #3B3F5C"; b.style.paddingBottom = "3px"; }
            else if (kind === "top") { b.style.borderTop = "1.5px solid #3B3F5C"; b.style.paddingTop = "3px"; }
            else if (kind === "left") { b.style.borderLeft = "4px solid #3F45B5"; b.style.paddingLeft = "10px"; }
            else if (kind === "box") { b.style.border = "1px solid #3B3F5C"; b.style.padding = "6px 10px"; }
            else if (kind === "gold") { b.style.border = "2px solid #E8B04B"; b.style.padding = "8px 12px"; b.style.borderRadius = "10px"; }
        });
    });
    var STYLE = { p: ["P", ""], nospace: ["P", "pg-nospace"], title: ["H1", "pg-title"], subtitle: ["P", "pg-subtitle"], h1: ["H1", ""], h2: ["H2", ""], h3: ["H3", ""], h4: ["H4", ""], caption: ["P", "pg-caption"], quote: ["BLOCKQUOTE", ""], iquote: ["BLOCKQUOTE", "pg-iquote"], listpara: ["P", "pg-listpara"], note: ["P", "pg-note"], code: ["PRE", ""] };
    VK.on("blockStyle", function (key) {
        var st = STYLE[key] || STYLE.p;
        PG.restore();
        document.execCommand("formatBlock", false, "<" + st[0] + ">");
        PG.blocks().forEach(function (b) {
            b.classList.remove("pg-title", "pg-subtitle", "pg-note", "pg-nospace", "pg-iquote", "pg-listpara", "pg-caption");
            if (st[1]) b.classList.add(st[1]);
            if (!b.className) b.removeAttribute("class");
        });
        changed(); refreshSoon();
    });

    // ---------------------------------------------------------------- Home: find and replace
    function findRegex() {
        var t = PG.val("findText"); if (!t) return null;
        var src = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (document.getElementById("findWhole").checked) src = "\\b" + src + "\\b";
        return new RegExp(src, document.getElementById("findCase").checked ? "g" : "gi");
    }
    function matches() {
        var re = findRegex(), out = []; if (!re) return out;
        var walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            var n = walker.currentNode, m; re.lastIndex = 0;
            while ((m = re.exec(n.nodeValue))) { out.push({ node: n, start: m.index, end: m.index + m[0].length }); if (!m[0].length) break; }
        }
        return out;
    }
    function showCount() { var n = matches().length; document.getElementById("findCount").textContent = PG.val("findText") ? (n ? n + (n === 1 ? " match" : " matches") : "No matches") : ""; return n; }
    function openFind(replace) {
        PG.keep();
        var s = window.getSelection();
        if (s.rangeCount && !s.isCollapsed && inDoc(s.anchorNode) && s.toString().length < 80) PG.set("findText", s.toString());
        PG.dialog("findDialog");
        showCount();
        setTimeout(function () { document.getElementById(replace ? "replaceText" : "findText").focus(); }, 60);
    }
    PG.openFind = openFind;
    VK.on("find", function () { openFind(false); });
    VK.on("replace", function () { openFind(true); });
    ["findText", "findCase", "findWhole"].forEach(function (id) { var el = document.getElementById(id); el.addEventListener("input", showCount); el.addEventListener("change", showCount); });
    document.getElementById("findText").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); VK.handlers.findGo(e.shiftKey ? -1 : 1); } });
    PG.scrollTo = function (rect) {
        var sr = scroller.getBoundingClientRect();
        if (rect.top < sr.top + 60 || rect.bottom > sr.bottom - 60) scroller.scrollTop += rect.top - sr.top - sr.height / 3;
    };
    function selectMatch(m) {
        var r = document.createRange(); r.setStart(m.node, m.start); r.setEnd(m.node, m.end);
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
        saved = r.cloneRange();
        PG.scrollTo(r.getBoundingClientRect());
    }
    VK.on("findGo", function (dir) {
        var all = matches(); if (!all.length) { showCount(); return; }
        dir = +dir || 1;
        var cur = saved;
        var cmp = function (m) { var r = document.createRange(); r.setStart(m.node, m.start); r.collapse(true); return cur && page.contains(cur.startContainer) ? r.compareBoundaryPoints(Range.START_TO_START, cur) : 1; };
        var pick = dir > 0 ? (all.find(function (m) { return cmp(m) > 0; }) || all[0]) : (all.slice().reverse().find(function (m) { return cmp(m) < 0; }) || all[all.length - 1]);
        selectMatch(pick);
        document.getElementById("findCount").textContent = (all.indexOf(pick) + 1) + " of " + all.length;
    });
    VK.on("replaceOne", function () {
        var re = findRegex(); if (!re) return;
        var sel = saved ? saved.toString() : "";
        re.lastIndex = 0;
        var m = re.exec(sel);
        if (sel && m && m[0] === sel) { PG.restore(); document.execCommand("insertText", false, document.getElementById("replaceText").value); changed(); PG.keep(); }
        VK.handlers.findGo(1);
        showCount();
    });
    VK.on("replaceAll", function () {
        var re = findRegex(); if (!re) return;
        var rep = document.getElementById("replaceText").value, n = 0;
        var walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT), nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);
        nodes.forEach(function (t) { var c = (t.nodeValue.match(re) || []).length; if (c) { n += c; t.nodeValue = t.nodeValue.replace(re, function () { return rep; }); } });
        changed(); showCount();
        VK.toast(n ? "Replaced " + n + (n === 1 ? " time." : " times.") : "Nothing to replace.", n ? "success" : "info");
    });
    VK.on("selectAll", function () { page.focus(); var r = document.createRange(); r.selectNodeContents(page); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); });

    // dictate: the browser's speech recognition types what is said
    var rec = null;
    VK.on("dictate", function () {
        var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) { VK.toast("Dictation works in Chrome and Edge.", "warning"); return; }
        if (rec) { rec.stop(); return; }
        rec = new SR(); rec.lang = "en-IN"; rec.continuous = true; rec.interimResults = false;
        rec.onresult = function (e) {
            var t = ""; for (var i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) t += e.results[i][0].transcript;
            if (t) { PG.restore(); document.execCommand("insertText", false, t.trim() + " "); changed(); PG.keep(); }
        };
        rec.onend = function () { rec = null; refreshSoon(); };
        rec.onerror = function (e) { VK.toast(e.error === "not-allowed" ? "Allow the microphone for this site to dictate." : "Dictation stopped (" + e.error + ").", "warning"); };
        PG.keep();
        try { rec.start(); } catch (x) { rec = null; }
        refreshSoon();
        if (rec) VK.toast("Listening… speak now. Press Dictate again to stop.", "info");
    });

    // ---------------------------------------------------------------- Layout
    var MARGINS = PG.MARGINS = { normal: [2.54, 2.54, 2.54, 2.54], narrow: [1.27, 1.27, 1.27, 1.27], moderate: [2.54, 1.91, 2.54, 1.91], wide: [2.54, 5.08, 2.54, 5.08], none: [0.64, 0.64, 0.64, 0.64] };
    var PAPER = PG.PAPER = { A4: [21, 29.7], Letter: [21.59, 27.94], Legal: [21.59, 35.56], A5: [14.8, 21], A3: [29.7, 42], DL: [11, 22], B5: [17.6, 25], Executive: [18.42, 26.67] };
    PG.paper = function () { var p = PAPER[doc.pageSize] || PAPER.A4; return doc.orientation === "landscape" ? [p[1], p[0]] : p; };
    PG.pageHeightPx = function () { return PG.paper()[1] * CM; };
    function layout() {
        var p = PG.paper(), m = MARGINS[doc.margins] || MARGINS.normal;
        sheet.style.width = (p[0] * CM) + "px";
        sheet.style.minHeight = (p[1] * CM) + "px";
        sheet.style.setProperty("--mt", (m[0] * CM) + "px");
        sheet.style.setProperty("--mr", (m[1] * CM) + "px");
        sheet.style.setProperty("--mb", (m[2] * CM) + "px");
        sheet.style.setProperty("--ml", (m[3] * CM) + "px");
        page.style.columnCount = doc.columns > 1 ? doc.columns : "";
        page.classList.toggle("pg-linenos", !!doc.lineNumbers);
        sheet.className = "pg-sheet" + (doc.pageBorder !== "none" ? " pg-border-" + doc.pageBorder : "") + (doc.showHeader ? "" : " pg-hide-hf");
        sheet.style.backgroundColor = doc.pageColor || "";
        var wm = document.getElementById("watermark"); wm.textContent = doc.watermark || ""; wm.hidden = !doc.watermark;
        var ruler = document.getElementById("ruler");
        ruler.style.setProperty("--paper", (p[0] * CM) + "px");
        ruler.style.setProperty("--ml", (m[3] * CM) + "px");
        ruler.style.setProperty("--mr", (m[1] * CM) + "px");
        counts();
        pageNumbersShow();
        printStyle();
    }
    PG.layout = layout;
    function pageNumbersShow() {
        sheet.querySelectorAll(".pg-pnum").forEach(function (n) { n.remove(); });
        if (doc.pageNumbers === "none") return;
        var n = document.createElement("div");
        n.className = "pg-pnum pg-pnum-" + doc.pageNumbers;
        n.textContent = doc.pageNumbers === "bottom-ofn" ? "Page 1 of " + (document.getElementById("pageCount").textContent || 1) : "1";
        n.setAttribute("aria-hidden", "true");
        n.title = "Page numbers print on every page";
        sheet.appendChild(n);
    }
    /** What the printer (and Save as PDF) uses: paper, margins, header, footer and page numbers on every page. */
    function printStyle() {
        var p = PG.paper(), m = MARGINS[doc.margins] || MARGINS.normal;
        var q = function (h) { return '"' + (h.innerText || "").replace(/\s+/g, " ").trim().replace(/["\\]/g, "\\$&") + '"'; };
        var pn = doc.pageNumbers, num = pn === "bottom-ofn" ? '"Page " counter(page) " of " counter(pages)' : "counter(page)";
        var font = ";font:10pt Inter,Arial,sans-serif;color:#555}";
        var boxes = "";
        if (doc.showHeader && header.innerText.trim()) boxes += "@top-center{content:" + q(header) + font;
        if (doc.showHeader && footer.innerText.trim()) boxes += "@bottom-left{content:" + q(footer) + font;
        if (pn === "bottom-center" || pn === "bottom-ofn") boxes += "@bottom-center{content:" + num + font;
        if (pn === "bottom-right") boxes += "@bottom-right{content:" + num + font;
        if (pn === "top-right") boxes += "@top-right{content:" + num + font;
        var css = "@page{size:" + p[0] + "cm " + p[1] + "cm;margin:" + m[0] + "cm " + m[1] + "cm " + m[2] + "cm " + m[3] + "cm;" + boxes + "}";
        var tag = document.getElementById("pgPrintStyle");
        if (!tag) { tag = document.createElement("style"); tag.id = "pgPrintStyle"; document.head.appendChild(tag); }
        tag.textContent = css;
    }
    function setDoc(key, value) { doc[key] = value; layout(); changed(); refreshSoon(); }
    PG.setDoc = setDoc;
    VK.on("margins", function (v) { setDoc("margins", v); });
    VK.on("orientation", function (v) { setDoc("orientation", v); });
    VK.on("pageSize", function (v) { setDoc("pageSize", v); });
    VK.on("columns", function (v) { setDoc("columns", +v || 1); });
    VK.on("lineNumbers", function (v) { setDoc("lineNumbers", v === "on"); });
    VK.on("pageBorder", function (v) { setDoc("pageBorder", v); });
    VK.on("pageColor", function (v) { setDoc("pageColor", v); });
    VK.on("watermark", function (v) {
        if (v === "custom") PG.ask("Watermark", "Text across the page", doc.watermark, function (t) { setDoc("watermark", t.slice(0, 40).toUpperCase()); });
        else setDoc("watermark", v);
    });
    VK.on("pageBreak", function () { PG.insertHTML('<hr class="pg-pagebreak"><p><br></p>'); counts(); });
    VK.on("columnBreak", function () { if (doc.columns < 2) VK.toast("A column break needs two or three columns (Layout, Columns).", "info"); PG.insertHTML('<hr class="pg-colbreak"><p><br></p>'); });
    VK.on("pageNumbers", function (v) { setDoc("pageNumbers", v); if (v !== "none") VK.toast("Page numbers print on every page and go into the Word copy.", "info"); });
    VK.on("headerFooter", function () { doc.showHeader = true; layout(); refreshSoon(); header.focus(); });
    VK.on("showHeader", function () { setDoc("showHeader", !doc.showHeader); });
    [header, footer].forEach(function (h) { h.addEventListener("input", function () { printStyle(); changed(); }); });

    // ---------------------------------------------------------------- View
    var locked = false;
    function viewMode(m) {
        PG.view = m;
        document.body.classList.toggle("pg-view-web", m === "web");
        document.body.classList.toggle("pg-view-read", m === "read");
        [page, header, footer].forEach(function (h) { h.contentEditable = m === "read" || locked ? "false" : "true"; });
        if (m === "read") VK.toast("Reading view. Press Esc to go back to editing.", "info");
        counts(); refreshSoon();
    }
    PG.view = "print";
    PG.setLocked = function (on) { locked = on; [page, header, footer].forEach(function (h) { h.contentEditable = on || PG.view === "read" ? "false" : "true"; }); document.body.classList.toggle("pg-locked", on); refreshSoon(); };
    PG.locked = function () { return locked; };
    VK.on("viewMode", function (m) { viewMode(m); });
    VK.on("focusMode", function () { document.body.classList.add("pg-focus"); VK.toast("Focus view. Press Esc to bring the ribbon back.", "info"); });
    document.addEventListener("keydown", function (e) {
        if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
        if (document.body.classList.contains("pg-focus")) document.body.classList.remove("pg-focus");
        else if (PG.view === "read") viewMode("print");
    });
    VK.onZoom = function (z) { sheet.style.zoom = z; document.getElementById("ruler").style.setProperty("--z", z); var zs = document.querySelector('select[data-cmd="zoomTo"]'); if (zs) { var zv = String(Math.round(z * 100)); if (!Array.prototype.some.call(zs.options, function (o) { return o.value === zv; })) { zs.querySelectorAll("option[data-extra]").forEach(function (o) { o.remove(); }); var zo = document.createElement("option"); zo.value = zv; zo.textContent = zv + "%"; zo.dataset.extra = "1"; zs.insertBefore(zo, zs.firstChild); } zs.value = zv; } if (PG.flowSoon) PG.flowSoon(); };
    VK.on("zoom100", function () { VK.setZoom(100); });
    VK.on("zoomTo", function (v) {
        if (v === "width") VK.setZoom(Math.floor((scroller.clientWidth - 60) / (PG.paper()[0] * CM) * 100));
        else if (v === "page") VK.setZoom(Math.floor((scroller.clientHeight - 70) / PG.pageHeightPx() * 100));
        else VK.setZoom(+v);
    });
    VK.on("showRuler", function () { var r = document.getElementById("ruler"); r.hidden = !r.hidden; try { localStorage.setItem("vk-pages-ruler", r.hidden ? "0" : "1"); } catch (e) { } refreshSoon(); });
    try { if (localStorage.getItem("vk-pages-ruler") === "0") document.getElementById("ruler").hidden = true; } catch (e) { }

    // navigation pane: the headings, to jump around
    function navList() {
        var list = document.getElementById("navList"); if (document.getElementById("navPane").hidden) return;
        var q = PG.val("navFind").toLowerCase();
        var heads = Array.prototype.slice.call(page.querySelectorAll("h1,h2,h3"));
        var html = heads.filter(function (h) { return !q || h.textContent.toLowerCase().indexOf(q) >= 0; }).map(function (h) {
            if (!h.id) h.id = PG.uid("h-");
            return '<button type="button" class="pg-nav-item l' + h.tagName.charAt(1) + (h.classList.contains("pg-title") ? " t" : "") + '" data-goto="' + h.id + '">' + PG.esc(h.textContent || "(empty heading)") + "</button>";
        }).join("");
        if (q) {
            var text = page.innerText.toLowerCase(), n = 0, i = -1;
            while ((i = text.indexOf(q, i + 1)) >= 0) n++;
            html = '<div class="pg-nav-hits">' + n + (n === 1 ? " match" : " matches") + " in the text · Enter goes to the next</div>" + html;
        }
        list.innerHTML = html || '<p class="pg-bs-muted">Headings show here. Use Heading 1, 2 or 3 from Styles.</p>';
    }
    PG.navList = navList;
    document.getElementById("navList").addEventListener("click", function (e) {
        var b = e.target.closest("[data-goto]"); if (b) PG.goto(document.getElementById(b.getAttribute("data-goto")));
    });
    document.getElementById("navFind").addEventListener("input", navList);
    document.getElementById("navFind").addEventListener("keydown", function (e) { if (e.key === "Enter") { PG.set("findText", PG.val("navFind")); VK.handlers.findGo(1); } });
    /** Scrolls to an element in the page and puts the cursor at its start. */
    PG.goto = function (el) {
        if (!el) return;
        var top = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 80;
        scroller.scrollTo({ top: top, behavior: "smooth" });
        el.classList.add("pg-flash"); setTimeout(function () { el.classList.remove("pg-flash"); }, 1400);
        try { var r = document.createRange(); r.selectNodeContents(el); r.collapse(true); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); saved = r; } catch (x) { }
    };
    VK.on("navPane", function () { var p = document.getElementById("navPane"); p.hidden = !p.hidden; navList(); refreshSoon(); });

    // dark mode: the frame turns dark; "Switch page" makes the page dark too
    var dark = false, darkPage = false;
    try {
        var sv = localStorage.getItem("vk-pages-dark");
        dark = sv ? sv === "1" : localStorage.getItem("vk-theme") === "dark";
        darkPage = localStorage.getItem("vk-pages-darkpage") === "1";
    } catch (e) { }
    function applyDark() {
        document.body.classList.toggle("vk-dark", dark);
        document.body.classList.toggle("pg-darkpage", dark && darkPage);
        document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
        refreshSoon();
    }
    VK.on("darkMode", function () { dark = !dark; try { localStorage.setItem("vk-pages-dark", dark ? "1" : "0"); } catch (e) { } applyDark(); });
    VK.on("darkPage", function () { if (!dark) { dark = true; try { localStorage.setItem("vk-pages-dark", "1"); } catch (e) { } } darkPage = !darkPage; try { localStorage.setItem("vk-pages-darkpage", darkPage ? "1" : "0"); } catch (e) { } applyDark(); });
    applyDark();

    // ---------------------------------------------------------------- File
    function bs(panel) {
        document.querySelectorAll("#pgFileDialog [data-bs]").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-bs") === panel); });
        document.querySelectorAll("#pgFileDialog [data-bs-panel]").forEach(function (p) { p.hidden = p.getAttribute("data-bs-panel") !== panel; });
        if (panel === "versions") versions();
        if (panel === "info") info();
    }
    document.querySelector("#pgFileDialog .pg-bs-nav").addEventListener("click", function (e) { var b = e.target.closest("[data-bs]"); if (b) bs(b.getAttribute("data-bs")); });
    VK.on("fileMenu", function () { PG.keep(); document.getElementById("bsTitle").textContent = PG.val("docTitle") || "Untitled"; bs("home"); PG.dialog("pgFileDialog"); });
    VK.on("fileSave", function () {
        PG.snapshot(true);
        var p = VK.save(PG.content());
        if (p) p.then(function (res) {
            if (res && res.ok) { PG.close("pgFileDialog"); VK.toast("Saved on the server at " + res.savedAt + ".", "success"); }
            else VK.toast((res && res.error) || "Not saved. Check your connection and try again.", "error");
        });
    });
    function token() { var t = document.querySelector('input[name="__RequestVerificationToken"]'); return t ? t.value : ""; }
    VK.on("makeCopy", function () {
        var title = "Copy of " + (PG.val("docTitle") || "Untitled");
        var o = JSON.parse(PG.content()); o.versions = [];
        fetch("/pages/editor/save", { method: "POST", headers: { "Content-Type": "application/json", "RequestVerificationToken": token() }, body: JSON.stringify({ documentId: null, title: title, content: JSON.stringify(o) }) })
            .then(function (r) { return r.json(); })
            .then(function (res) {
                if (!res.ok) { VK.toast(res.error || "The copy couldn't be made.", "error"); return; }
                PG.close("pgFileDialog");
                VK.toast(title + " is ready. It opens in a new tab.", "success");
                window.open("/pages/editor?id=" + res.id, "_blank");
            }).catch(function () { VK.toast("The copy couldn't be made. Check your connection.", "error"); });
    });
    VK.on("print", function () { PG.close("pgFileDialog"); printStyle(); setTimeout(function () { window.print(); }, 250); });
    VK.on("rename", function () { PG.close("pgFileDialog"); var t = document.getElementById("docTitle"); setTimeout(function () { t.focus(); t.select(); }, 220); });
    VK.on("deleteFile", function () {
        var title = PG.val("docTitle") || "this file";
        PG.close("pgFileDialog");
        PG.confirm("Delete " + title + "?", "It leaves your Recent files. Your admin can still bring it back.", "Delete", function () {
            var fd = new FormData(); fd.append("documentId", VK.docId); fd.append("title", title); fd.append("__RequestVerificationToken", token());
            fetch("/files/delete", { method: "POST", body: fd, headers: { "X-Requested-With": "XMLHttpRequest" }, credentials: "same-origin" })
                .then(function (r) { return r.json(); })
                .then(function (res) {
                    VK.toast(res.message || (res.ok ? "Deleted." : "Not deleted."), res.ok ? "success" : "error");
                    if (res.ok) setTimeout(function () { location.href = "/"; }, 900);
                }).catch(function () { VK.toast("Not deleted. Check your connection.", "error"); });
        }, true);
    });
    function when(iso) { var d = new Date(String(iso || "").replace(/Z+$/, "Z")); return isNaN(d) ? "" : d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }); }
    PG.when = when;
    function versions() {
        var box = document.getElementById("versionList");
        if (!doc.versions.length) { box.innerHTML = '<p class="pg-bs-muted">No earlier versions yet. Press Save now to keep one.</p>'; return; }
        box.innerHTML = doc.versions.map(function (v, i) {
            var words = ((new DOMParser().parseFromString(v.html, "text/html").body.textContent || "").match(/\S+/g) || []).length;
            return '<div class="pg-version"><i class="fa fa-clock-o"></i><span><b>' + PG.esc(when(v.at)) + "</b><small>" + PG.esc(v.by || "") + " · " + words + ' words</small></span><button type="button" class="vk-btn vk-btn-light" data-restore="' + i + '"><i class="fa fa-undo"></i> Restore</button></div>';
        }).join("");
    }
    document.getElementById("versionList").addEventListener("click", function (e) {
        var b = e.target.closest("[data-restore]"); if (!b) return;
        var v = doc.versions[+b.getAttribute("data-restore")]; if (!v) return;
        PG.close("pgFileDialog");
        PG.confirm("Go back to this version?", "The page as it is now is kept in Versions first, so you can come back to it.", "Restore", function () {
            PG.snapshot(true);
            page.innerHTML = PG.clean(v.html); header.innerHTML = PG.clean(v.header || ""); footer.innerHTML = PG.clean(v.footer || "");
            layout(); changed();
            VK.toast("Restored the version from " + when(v.at) + ".", "success");
        });
    });
    function stats() {
        var text = page.innerText || "";
        return {
            words: (text.match(/\S+/g) || []).length, chars: text.replace(/\n/g, "").length, charsNoSpace: text.replace(/\s/g, "").length,
            paras: Array.prototype.filter.call(page.querySelectorAll(BLOCKS), function (b) { return b.textContent.trim(); }).length,
            pages: +document.getElementById("pageCount").textContent || 1,
            lines: Math.max(1, Math.round(page.scrollHeight / 24))
        };
    }
    PG.stats = stats;
    function info() {
        var el = document.getElementById("fileInfo"), s = stats(), p = PG.paper(), size = new Blob([content()]).size;
        var row = function (k, v) { return "<dt>" + k + "</dt><dd>" + PG.esc(v) + "</dd>"; };
        el.innerHTML = row("Owner", el.dataset.owner) + row("Created", when(el.dataset.created)) + row("Last changed", when(el.dataset.modified)) +
            row("Size", size > 1048576 ? (size / 1048576).toFixed(1) + " MB" : Math.ceil(size / 1024) + " KB") +
            row("Pages", s.pages) + row("Words", s.words) + row("Characters", s.chars) +
            row("Page", doc.pageSize + ", " + doc.orientation + " (" + p[0] + " × " + p[1] + " cm)") +
            row("Comments", doc.comments.length) + row("Versions kept", doc.versions.length);
    }
    function baseName() { return (PG.val("docTitle") || "Untitled").replace(/[\\/:*?"<>|]+/g, " ").trim() || "Untitled"; }
    VK.on("exportHtml", function () {
        var css = Array.prototype.map.call(document.styleSheets, function (ss) { try { return Array.prototype.map.call(ss.cssRules, function (r) { return r.cssText; }).filter(function (t) { return t.indexOf(".pg-page") === 0; }).join("\n"); } catch (e) { return ""; } }).join("\n");
        var html = "<!DOCTYPE html><html><head><meta charset='utf-8'><title>" + PG.esc(baseName()) + "</title><style>body{background:#F3F4F8;margin:0;padding:30px}.pg-page{max-width:" + Math.round(PG.paper()[0] * CM) + "px;margin:auto;background:#fff;padding:" + Math.round(2.54 * CM) + "px;box-sizing:border-box}" + css + "</style></head><body><article class='pg-page'>" + page.innerHTML + "</article></body></html>";
        VK.download(new Blob([html], { type: "text/html" }), baseName() + ".html");
        PG.close("pgFileDialog");
    });
    VK.on("exportText", function () { VK.download(new Blob([page.innerText], { type: "text/plain;charset=utf-8" }), baseName() + ".txt"); PG.close("pgFileDialog"); });

    // ---------------------------------------------------------------- the ribbon shows what is at the cursor
    var refreshTimer;
    function refreshSoon() { clearTimeout(refreshTimer); refreshTimer = setTimeout(refresh, 60); }
    PG.refresh = refreshSoon;
    function refresh() {
        document.querySelectorAll(".vk-rb-toggle[data-cmd]").forEach(function (b) {
            var cmd = b.getAttribute("data-cmd"), on = false;
            if (/^(bold|italic|underline|strikeThrough|subscript|superscript|justifyLeft|justifyCenter|justifyRight|justifyFull)$/.test(cmd)) { try { on = document.queryCommandState(cmd); } catch (e) { } }
            else if (cmd === "bullets") { var l = listOf(); on = !!l && l.tagName === "UL"; }
            else if (cmd === "numbering") { var o = listOf(); on = !!o && o.tagName === "OL"; }
            else if (cmd === "viewMode") on = b.getAttribute("data-arg") === PG.view;
            else if (cmd === "pageMove") on = b.getAttribute("data-arg") === (PG.multi ? "side" : "vertical");
            else if (cmd === "showRuler") on = !document.getElementById("ruler").hidden;
            else if (cmd === "navPane") on = !document.getElementById("navPane").hidden;
            else if (cmd === "commentsPane") on = !document.getElementById("commentsPane").hidden;
            else if (cmd === "showHeader") on = doc.showHeader;
            else if (cmd === "marks") on = page.classList.contains("pg-marks");
            else if (cmd === "darkMode") on = dark;
            else if (cmd === "darkPage") on = dark && darkPage;
            else if (cmd === "spell") on = page.spellcheck;
            else if (cmd === "lock") on = locked;
            else if (cmd === "track") on = !!PG.tracking;
            else if (cmd === "copyStyle") on = !!painting;
            else if (cmd === "dictate") on = !!rec;
            else if (cmd === "readAloud") on = !!PG.speaking;
            else return;
            b.classList.toggle("on", !!on);
        });
        var s = window.getSelection();
        if (!s.rangeCount || !inDoc(s.anchorNode)) return;
        var el = s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement, cs = getComputedStyle(el);
        var fsel = document.querySelector('select[data-cmd="fontName"]');
        if (fsel && document.activeElement !== fsel) { var fam = (cs.fontFamily.split(",")[0] || "").replace(/["']/g, "").trim(); if (Array.prototype.some.call(fsel.options, function (o) { return o.value === fam; })) fsel.value = fam; }
        var zsel = document.querySelector('select[data-cmd="fontPt"]');
        if (zsel && document.activeElement !== zsel) {
            var pt = String(Math.round(parseFloat(cs.fontSize) * 0.75 * 2) / 2);
            if (!Array.prototype.some.call(zsel.options, function (o) { return o.value === pt; })) { zsel.querySelectorAll("option[data-extra]").forEach(function (x) { x.remove(); }); var op = document.createElement("option"); op.value = op.textContent = pt; op.dataset.extra = "1"; zsel.appendChild(op); }
            zsel.value = pt;
        }
        var b = el.closest(BLOCKS);
        if (b) {
            var bs2 = getComputedStyle(b), num = function (id, v) { var i = document.getElementById(id); if (i && document.activeElement !== i) i.value = v; };
            num("numIndL", Math.round(parseFloat(b.style.marginLeft || 0) * 100) / 100 || 0);
            num("numIndR", Math.round(parseFloat(b.style.marginRight || 0) * 100) / 100 || 0);
            num("numSpB", Math.round(parseFloat(bs2.marginTop) * 0.75));
            num("numSpA", Math.round(parseFloat(bs2.marginBottom) * 0.75));
            var key = b.classList.contains("pg-title") ? "title" : b.classList.contains("pg-subtitle") ? "subtitle" : b.classList.contains("pg-nospace") ? "nospace" : b.classList.contains("pg-iquote") ? "iquote" :
                b.tagName === "BLOCKQUOTE" ? "quote" : b.tagName === "P" ? "p" : b.tagName.toLowerCase();
            document.querySelectorAll("#styleGallery .pg-style").forEach(function (g) { g.classList.toggle("on", g.getAttribute("data-arg") === key); });
        }
        if (PG.onCaret) PG.onCaret(el);
    }

    // ---------------------------------------------------------------- status bar, page edges
    function counts() {
        // block by block from textContent: innerText would lay out the whole document again on every key
        var parts = []; page.querySelectorAll("p,h1,h2,h3,h4,h5,h6,li,td,th,blockquote,pre,figcaption,div").forEach(function (b) { if (!b.querySelector("p,h1,h2,h3,h4,h5,h6,li,td,th,blockquote,pre,div")) parts.push(b.textContent); });
        var text = parts.length ? parts.join(" ") : (page.textContent || "");
        var words = (text.match(/\S+/g) || []).length;
        document.getElementById("wordCount").textContent = words + (words === 1 ? " word" : " words");
        document.getElementById("charCount").textContent = text.replace(/\s/g, "").length + " characters";
        var H = PG.pageHeightPx(), mt = (MARGINS[doc.margins] || MARGINS.normal)[0] * CM;
        // a page break fills the rest of its page, so what follows starts on the next one (as it prints)
        page.querySelectorAll("hr.pg-pagebreak").forEach(function (hr) { hr.style.removeProperty("--gap"); });
        var paged = PG.flow ? PG.flow() : 0;
        if (paged) {
            document.getElementById("pageCount").textContent = paged;
            document.getElementById("pageLines").innerHTML = "";
            return;
        }
        if (PG.view === "print" && doc.columns < 2) page.querySelectorAll("hr.pg-pagebreak").forEach(function (hr) {
            var y = page.offsetTop + hr.offsetTop + hr.offsetHeight;
            var target = Math.ceil((y + 1) / H) * H + mt;
            hr.style.setProperty("--gap", Math.max(0, target - y - 22) + "px");
        });
        var total = Math.max(1, Math.ceil(sheet.offsetHeight / H - 0.02));
        document.getElementById("pageCount").textContent = total;
        // dashed lines where one printed page ends and the next starts
        var lines = document.getElementById("pageLines"), html = "";
        if (PG.view === "print") for (var i = 1; i < total; i++) html += '<div class="pg-pageline" style="top:' + (i * H) + 'px"><span>Page ' + (i + 1) + "</span></div>";
        lines.innerHTML = html;
        var pn = sheet.querySelector(".pg-pnum-bottom-ofn"); if (pn) pn.textContent = "Page 1 of " + total;
    }
    PG.counts = counts;
    scroller.addEventListener("scroll", function () {
        document.getElementById("imgBar").hidden = true;
        if (document.body.classList.contains("pg-paged")) return;
        var z = VK.zoom / 100, H = PG.pageHeightPx() * z, y = scroller.scrollTop + scroller.clientHeight / 3 - sheet.offsetTop * z;
        document.getElementById("pageNo").textContent = Math.max(1, Math.min(+document.getElementById("pageCount").textContent, Math.floor(y / H) + 1));
        document.getElementById("imgBar").hidden = true;
    }, { passive: true });

    // ---------------------------------------------------------------- pictures: size, place, describe
    var curImg = null;
    page.addEventListener("click", function (e) {
        var img = e.target.closest("img");
        var bar = document.getElementById("imgBar");
        page.querySelectorAll("img.pg-img-on").forEach(function (i) { i.classList.remove("pg-img-on"); });
        if (!img || img.closest(".pg-video") || locked) { bar.hidden = true; curImg = null; return; }
        curImg = img; img.classList.add("pg-img-on");
        var r = img.getBoundingClientRect();
        bar.hidden = false;
        bar.style.left = Math.max(8, Math.min(r.left, window.innerWidth - bar.offsetWidth - 8)) + "px";
        bar.style.top = Math.max(8, r.top - bar.offsetHeight - 8) + "px";
    });
    function imgDone() { document.getElementById("imgBar").hidden = true; changed(); }
    VK.on("imgSize", function (p) { if (!curImg) return; curImg.style.width = p + "%"; curImg.style.height = "auto"; curImg.removeAttribute("width"); curImg.removeAttribute("height"); imgDone(); });
    VK.on("imgAlign", function (a) {
        if (!curImg) return;
        curImg.style.float = a === "center" ? "" : a; curImg.style.display = a === "center" ? "block" : "";
        curImg.style.margin = a === "center" ? "8px auto" : a === "left" ? "4px 14px 8px 0" : "4px 0 8px 14px";
        imgDone();
    });
    VK.on("imgAlt", function () { var img = curImg; if (!img) return; document.getElementById("imgBar").hidden = true; PG.ask("Alt text", "What the picture shows", img.alt, function (t) { img.alt = t; changed(); }); });
    VK.on("imgDelete", function () { if (curImg) { curImg.remove(); curImg = null; imgDone(); } });

    // ---------------------------------------------------------------- keys
    page.addEventListener("input", changed);
    document.getElementById("docTitle").addEventListener("change", function () { VK.save(PG.content()); });
    document.addEventListener("keydown", function (e) {
        var k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
        if (!c || document.querySelector("dialog[open]")) return;
        if (k === "s") { e.preventDefault(); VK.handlers.fileSave(); }
        else if (k === "p") { e.preventDefault(); VK.handlers.print(); }
        else if (k === "f" && !e.altKey) { e.preventDefault(); openFind(false); }
        else if (k === "h") { e.preventDefault(); openFind(true); }
        else if (k === "k") { e.preventDefault(); if (VK.handlers.insertLink) VK.handlers.insertLink(); }
        else if (k === "enter") { e.preventDefault(); VK.handlers.pageBreak(); }
        else if (k === "]") { e.preventDefault(); VK.handlers.growFont(); }
        else if (k === "[") { e.preventDefault(); VK.handlers.shrinkFont(); }
        else if (k === "l" && !e.shiftKey) { e.preventDefault(); PG.exec("justifyLeft"); }
        else if (k === "e") { e.preventDefault(); PG.exec("justifyCenter"); }
        else if (k === "r" && !e.shiftKey) { e.preventDefault(); PG.exec("justifyRight"); }
        else if (k === "j") { e.preventDefault(); PG.exec("justifyFull"); }
        else if (k === "=") { e.preventDefault(); PG.exec(e.shiftKey ? "superscript" : "subscript"); }
        else if (k === "+") { e.preventDefault(); PG.exec("superscript"); }
        else if (k === "*" || (e.shiftKey && k === "8")) { e.preventDefault(); VK.handlers.marks(); }
        else if (k === "v" && e.shiftKey) { plainNext = true; }
        else if (e.altKey && /^[0-3]$/.test(k)) { e.preventDefault(); VK.handlers.blockStyle(k === "0" ? "p" : "h" + k); }
        else if (e.altKey && k === "m") { e.preventDefault(); if (VK.handlers.commentNew) VK.handlers.commentNew(); }
        else if (e.altKey && k === "f") { e.preventDefault(); if (VK.handlers.footnote) VK.handlers.footnote(); }
    });
    VK.on("shortcuts", function () { PG.dialog("shortcutDialog"); });
    VK.on("tour", function () {
        VK.toast("Home: fonts, paragraphs, styles, find. Insert: tables, pictures, links, notes. Layout: page setup. References: contents, footnotes, sources. Review: comments and tracked edits. View: reading, zoom, dark mode.", "info", { duration: 12000, title: "What's in Akshara Pages" });
    });

    layout();
    refreshSoon();
    window.addEventListener("load", function () { counts(); if (PG.afterChange) PG.afterChange(); });
})();
