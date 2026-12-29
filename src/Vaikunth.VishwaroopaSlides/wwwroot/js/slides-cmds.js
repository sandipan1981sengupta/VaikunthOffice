/* Vishwaroopa Slides · ribbon commands: Home, Insert, Draw, Design and Shape Format, plus the right-click menu,
   the Format pane and comments. */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc, deck = function () { return SL.deck; };

    // ------------------------------------------------------------ small helpers shared by the other files
    function val(id) { var e = document.getElementById(id); return e ? e.value.trim() : ""; }
    function set(id, v) { var e = document.getElementById(id); if (e) e.value = v == null ? "" : v; }
    function dlg(id) { var d = document.getElementById(id); if (d && !d.open) d.showModal(); return d; }
    function close(id) { var d = document.getElementById(id); if (d && d.open) d.close(); }
    SL.dlg = dlg; SL.close = close; SL.val = val; SL.set = set;
    SL.confirm = function (title, text, yes, fn, danger) {
        if (typeof window.confirmMessageBox === "function") window.confirmMessageBox({ title: title, text: text, type: danger ? "warning" : "question", danger: !!danger, confirmText: yes, cancelText: "Cancel", onConfirm: fn });
        else if (window.confirm(text)) fn();
    };
    var askFn = null;
    SL.ask = function (title, label, value, fn) {
        var d = document.getElementById("promptDialog");
        d.querySelector("h3").textContent = title;
        var lab = d.querySelector(".vk-dialog-body label"); if (lab) lab.textContent = label;
        set("promptText", value); askFn = fn; d.showModal();
        setTimeout(function () { var i = document.getElementById("promptText"); i.focus(); i.select(); }, 60);
    };
    on("promptOk", function () { var v = val("promptText"); close("promptDialog"); var f = askFn; askFn = null; if (f) f(v); });
    document.getElementById("promptText").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); VK.handlers.promptOk(); } });
    function setOn(cmd, arg, v) {
        document.querySelectorAll('.vk-rb-toggle[data-cmd="' + cmd + '"]' + (arg != null ? '[data-arg="' + arg + '"]' : "")).forEach(function (b) { b.classList.toggle("on", !!v); });
    }
    SL.setOn = setOn;
    function need() { if (!SL.sel.length && SL.editing() < 0) { VK.toast("Select a box on the slide first."); return false; } return true; }
    SL.need = need;
    SL.refreshers = [];
    SL.refresh = function () { SL.refreshers.forEach(function (f) { try { f(); } catch (e) { console.error(e); } }); };
    SL.onSelect = SL.refresh;
    SL.onStage = function () { setTimeout(SL.refresh, 0); };
    /** Changes the selected boxes (with undo) and redraws. */
    function each(fn) {
        if (!need()) return;
        SL.stopEdit(true); SL.mark();
        SL.selBoxes().forEach(fn);
        SL.commit();
    }
    SL.each = each;
    var textKinds = /^(text|shape|table)$/;
    // the theme's colours as real hex values (for exports and pickers)
    SL.resolve = function (c) {
        if (!c) return c;
        var a = SL.acc(), t = SL.theme();
        return String(c).replace(/var\(--acc2\)/g, a[1]).replace(/var\(--acc\)/g, a[0]).replace(/var\(--text\)/g, t.text).replace(/var\(--title\)/g, t.title);
    };

    // ------------------------------------------------------------ galleries made in script (layouts, shapes, quick styles, table grid)
    // layout pictures: title bars, text lines, heading bars and picture frames, drawn in the deck's own theme colours
    function miniBox(b) {
        var r = b.role || "", base = r.replace(/\d$/, ""), v = !!b.textDir, c = b.align === "center";
        var st = "left:" + b.x + "%;top:" + b.y + "%;width:" + b.w + "%;height:" + b.h + "%";
        var cls = "lm-" + base + (v ? " v" : "") + (c ? " c" : "") + (b.valign ? " va-" + b.valign : "");
        var inner = "";
        if (base === "body") {
            var n = Math.max(1, Math.min(5, Math.round((v ? b.w : b.h) / 13))), num = !!b.numStyle;
            for (var k = 0; k < n; k++) inner += "<b class='" + (b.plain ? "p" : num ? "n" : "") + "' style='--w:" + (92 - (k * 23) % 40) + "%'></b>";
        } else if (base === "picture") inner = "<svg viewBox='0 0 24 16' preserveAspectRatio='xMidYMid meet'><circle cx='17' cy='5' r='2.2'/><path d='M2 14l6-7 4 4.5 3-3 7 5.5z'/></svg>";
        else inner = "<b></b>";
        return "<i class='" + cls + "' style='" + st + "'>" + inner + "</i>";
    }
    function layoutMini(key) { return "<span class='sl-lmini'>" + SL.layoutBoxes(key).map(miniBox).join("") + "</span>"; }
    function drawLayouts(box) {
        var cmd = box.getAttribute("data-layouts"), cur = SL.slide && SL.slide() ? SL.slide().layout : "", html = "", g = 0;
        SL.LAYOUTS.forEach(function (l) {
            if (l[2] && l[2] !== g) { g = l[2]; html += "<div class='sl-lgrp'>" + SL.LAYOUT_GROUPS[g] + "</div>"; }
            html += "<button type='button' class='" + (cmd === "layout" && l[0] === cur ? "on" : "") + "' data-cmd='" + cmd + "' data-arg='" + l[0] + "' title='" + l[1] + "'>" + layoutMini(l[0]) + "<small>" + l[1] + "</small></button>";
        });
        box.innerHTML = html;
        try {
            var t = SL.theme(), a = SL.acc();
            box.style.setProperty("--lm-bg", t.bg || "#fff"); box.style.setProperty("--lm-title", t.title || "#333");
            box.style.setProperty("--lm-text", t.text || "#555"); box.style.setProperty("--lm-acc", a[0] || "#C24A1C");
        } catch (x) { }
    }
    document.querySelectorAll("[data-layouts]").forEach(drawLayouts);
    (function () {
        var prev = VK.onMenuOpen;
        VK.onMenuOpen = function (w, p) { if (p) p.querySelectorAll("[data-layouts]").forEach(drawLayouts); if (prev) return prev.apply(this, arguments); };
    })();
    // shapes: a small row on Home (with ▾ for all of them) and the full gallery in groups, like PowerPoint's
    var RECENT_KEY = "vk-sl-recent-shapes";
    function recentShapes() { try { return (JSON.parse(localStorage.getItem(RECENT_KEY) || "[]") || []).filter(function (k) { return SL.SHAPES[k]; }); } catch (x) { return []; } }
    function noteShape(k) { var r = recentShapes().filter(function (x) { return x !== k; }); r.unshift(k); try { localStorage.setItem(RECENT_KEY, JSON.stringify(r.slice(0, 16))); } catch (x) { } }
    function shapeBtn(k, cmd) { return "<button type='button' data-cmd='" + cmd + "' data-arg='" + k + "' title='" + SL.SHAPES[k].name + "'>" + SL.shapeIcon(k) + "</button>"; }
    function galleryHtml(cmd, noLines) {
        var keys = Object.keys(SL.SHAPES), html = "", rec = recentShapes().filter(function (k) { return !(noLines && SL.SHAPES[k].g === "lines"); });
        if (rec.length && cmd === "addShape") html += "<div class='sl-shg-h'>Recently used shapes</div><div class='sl-shg-row'>" + rec.map(function (k) { return shapeBtn(k, cmd); }).join("") + "</div>";
        SL.SHAPE_GROUPS.forEach(function (g) {
            if (noLines && g[0] === "lines") return;
            var ks = keys.filter(function (k) { return (SL.SHAPES[k].g || "basic") === g[0]; });
            if (!ks.length) return;
            html += "<div class='sl-shg-h'>" + g[1] + "</div><div class='sl-shg-row'>" + (g[0] === "basic" && cmd === "addShape" ? "<button type='button' data-cmd='addText' title='Text box'><b>A</b></button>" : "") + ks.map(function (k) { return shapeBtn(k, cmd); }).join("") + "</div>";
        });
        return html;
    }
    function drawGalleries() {
        document.querySelectorAll("[data-shapes]").forEach(function (box) {
            var kind = box.getAttribute("data-shapes");
            if (kind === "mini") {
                var keys = ["rect", "round", "ellipse", "triangle", "arrowR", "star5", "line", "arrowLine", "diamond", "chevron", "callout", "heart"];
                box.innerHTML = "<button type='button' data-cmd='addText' title='Text box'><b>A</b></button>" + keys.map(function (k) { return shapeBtn(k, "addShape"); }).join("") +
                    "<button type='button' class='sl-shg-more' data-cmd='shapesMore' title='All shapes: lines, arrows, flowchart, stars, callouts and more'><i class='fa fa-caret-down'></i></button>";
            } else {
                box.classList.add("grouped");
                box.innerHTML = galleryHtml(kind === "change" ? "changeShape" : "addShape", kind === "change");
            }
        });
    }
    drawGalleries();
    var pop = null;
    function closePop() { if (pop) { pop.remove(); pop = null; document.removeEventListener("mousedown", outPop, true); document.removeEventListener("keydown", escPop, true); } }
    function outPop(e) { if (pop && !pop.contains(e.target) && !e.target.closest(".sl-shg-more")) closePop(); }
    function escPop(e) { if (e.key === "Escape") { e.stopPropagation(); closePop(); } }
    on("shapesMore", function () {
        if (pop) { closePop(); return; }
        var anchor = document.querySelector(".sl-shapegal[data-shapes='mini']"); if (!anchor) return;
        pop = document.createElement("div"); pop.className = "sl-shapepop sl-shapegal big grouped"; pop.innerHTML = galleryHtml("addShape", false);
        document.body.appendChild(pop);
        var r = anchor.getBoundingClientRect(), w = pop.offsetWidth;
        pop.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 12)) + "px"; pop.style.top = (r.bottom + 6) + "px";
        pop.style.maxHeight = (innerHeight - r.bottom - 24) + "px";
        pop.addEventListener("click", function (e) { if (e.target.closest("[data-cmd]")) setTimeout(closePop, 0); });
        setTimeout(function () { document.addEventListener("mousedown", outPop, true); document.addEventListener("keydown", escPop, true); }, 0);
    });
    var QUICK = [
        { fill: "", line: "none", color: "", shadow: false, name: "Accent" },
        { fill: "var(--acc2)", line: "none", color: "#ffffff", shadow: false, name: "Second accent" },
        { fill: "gradient", line: "none", color: "#ffffff", shadow: true, name: "Gradient" },
        { fill: "none", line: "var(--acc)", lineW: 3, color: "var(--text)", shadow: false, name: "Outline" },
        { fill: "#1F2238", line: "none", color: "#ffffff", shadow: true, name: "Dark" },
        { fill: "#FFFFFF", line: "#E3E5EE", lineW: 1, color: "#1F2238", shadow: true, name: "Card" },
        { fill: "#FEF3C7", line: "#E8B04B", lineW: 2, color: "#5B3A06", shadow: false, name: "Note" },
        { fill: "#E6F4EE", line: "none", color: "#115C45", shadow: false, name: "Soft green" }
    ];
    function drawQuick() {
        var a = SL.acc();
        var html = QUICK.map(function (q, i) {
            var f = SL.resolve(q.fill === "gradient" ? "linear-gradient(135deg,var(--acc),var(--acc2))" : q.fill === "none" ? "transparent" : (q.fill || a[0]));
            return "<button type='button' data-cmd='quickStyle' data-arg='" + i + "' title='" + q.name + "' style='background:" + f + ";color:" + (SL.resolve(q.color) || "#fff") + ";" + (q.line !== "none" ? "border:" + (q.lineW || 2) + "px solid " + SL.resolve(q.line) + ";" : "") + (q.shadow ? "box-shadow:0 6px 12px -6px rgba(0,0,0,.5);" : "") + "'>Abc</button>";
        }).join("");
        ["quickStyles", "quickStyles2"].forEach(function (id) { var el = document.getElementById(id); if (el) el.innerHTML = html; });
    }
    SL.drawQuick = drawQuick;
    on("quickStyle", function (i) {
        var q = QUICK[+i]; if (!q) return;
        each(function (b) { b.fill = q.fill; b.line = q.line; b.lineW = q.lineW || 0; b.color = q.color; b.shadow = q.shadow; });
    });
    (function tableGrid() {
        var g = document.getElementById("tableGrid"), lab = document.getElementById("tableGridLab"), html = "";
        for (var r = 1; r <= 8; r++) for (var c = 1; c <= 10; c++) html += "<button type='button' data-cmd='insertTable' data-arg='" + r + "," + c + "' data-r='" + r + "' data-c='" + c + "'></button>";
        g.innerHTML = html;
        g.addEventListener("mouseover", function (e) {
            var t = e.target.closest("[data-r]"); if (!t) return;
            var R = +t.getAttribute("data-r"), C = +t.getAttribute("data-c");
            g.querySelectorAll("[data-r]").forEach(function (x) { x.classList.toggle("on", +x.getAttribute("data-r") <= R && +x.getAttribute("data-c") <= C); });
            lab.textContent = C + " × " + R + " table";
        });
    })();

    // ------------------------------------------------------------ undo, clipboard, copy style
    on("undo", function () { SL.undo(); });
    on("redo", function () { SL.redo(); });
    on("copy", function () { if (SL.editing() >= 0) { document.execCommand("copy"); return; } SL.copy(false); if (SL.sel.length) VK.toast("Copied. Paste with Ctrl+V."); });
    on("cut", function () { if (SL.editing() >= 0) { document.execCommand("cut"); return; } SL.copy(true); });
    function pasteSystem(asText) {
        if (!navigator.clipboard || !navigator.clipboard.readText) { VK.toast("Press Ctrl+V to paste from another app.", "info"); return; }
        navigator.clipboard.readText().then(function (t) {
            if (SL.editing() >= 0) { SL.editEl().focus(); document.execCommand("insertText", false, t); return; }
            if (t) SL.addBox({ kind: "text", x: 20, y: 38, w: 60, h: 18, html: esc(t).replace(/\n/g, "<br>"), fontSize: 24 });
        }).catch(function () { VK.toast("Press Ctrl+V to paste from another app.", "info"); });
    }
    on("paste", function () { if (SL.editing() < 0 && SL.hasClip() && SL.paste()) return; pasteSystem(false); });
    on("pasteText", function () { pasteSystem(true); });
    var painter = null;
    on("copyStyle", function () {
        if (painter) { painter = null; setOn("copyStyle", null, false); document.body.classList.remove("sl-painting"); return; }
        var b = SL.box(); if (!b) { VK.toast("Select the box whose look you want to copy."); return; }
        painter = {}; ["font", "fontSize", "color", "fill", "line", "lineW", "shadow", "tshadow", "opacity", "align", "valign", "lineSpacing", "art", "bold"].forEach(function (k) { painter[k] = b[k]; });
        setOn("copyStyle", null, true); document.body.classList.add("sl-painting");
        VK.toast("Now click the box that should look the same.", "info");
    });
    SL.painter = function (i) {
        if (!painter) return false;
        SL.mark(); var b = SL.slide().boxes[i]; for (var k in painter) b[k] = painter[k];
        painter = null; setOn("copyStyle", null, false); document.body.classList.remove("sl-painting");
        SL.sel = [i]; SL.commit(); return true;
    };

    // ------------------------------------------------------------ slides
    on("newSlide", function (layout) {
        SL.stopEdit(); SL.mark();
        var s = SL.makeSlide(layout || "content");
        deck().slides.splice(SL.cur + 1, 0, s); SL.cur++; SL.sel = []; SL.draw(); SL.changed(); VK.closeRibbonMenus();
    });
    on("duplicate", function () {
        SL.stopEdit(); SL.mark();
        var c = JSON.parse(JSON.stringify(SL.slide())); c.id = null; c.boxes.forEach(function (b) { b.id = null; });
        deck().slides.splice(SL.cur + 1, 0, SL.norm1(c)); SL.cur++; SL.draw(); SL.changed();
    });
    on("duplicateBoxes", function () { if (!SL.sel.length) return; SL.copy(false); SL.paste(); });
    on("deleteSlide", function () {
        if (deck().slides.length === 1) { VK.toast("A deck needs at least one slide."); return; }
        SL.stopEdit(); SL.mark(); deck().slides.splice(SL.cur, 1); SL.cur = Math.min(SL.cur, deck().slides.length - 1); SL.sel = []; SL.draw(); SL.changed();
    });
    on("moveSlideBy", function (d) { var to = SL.cur + (+d); if (to < 0 || to >= deck().slides.length) return; SL.moveSlide(SL.cur, d > 0 ? to + 1 : to); });
    on("layout", function (v) {
        var s = SL.slide(); SL.stopEdit(); SL.mark();
        var fresh = SL.layoutBoxes(v), old = {};
        s.boxes.forEach(function (b) { if (b.role) old[b.role] = b; });
        // words already typed move into the new layout's matching places
        fresh.forEach(function (b) { var o = old[b.role] || (b.role === "body" && (old.subtitle || old.body2)) || (b.role === "subtitle" && old.body) || (b.role === "title" && !old.title && old.subtitle); if (o) { b.html = o.html; if (o.src) b.src = o.src; o.used = true; } b.id = SL.uid(); b.rot = 0; b.opacity = 1; });
        var keep = s.boxes.filter(function (b) { return !b.role || (!b.used && (b.html || b.src)); });
        keep.forEach(function (b) { if (b.role && !b.used) b.role = null; delete b.used; });
        s.layout = v; s.boxes = fresh.concat(keep);
        SL.sel = []; SL.commit(); VK.closeRibbonMenus();
    });
    on("resetSlide", function () {
        var s = SL.slide(), lay = SL.layoutBoxes(s.layout), byRole = {};
        lay.forEach(function (b) { byRole[b.role] = b; });
        SL.stopEdit(); SL.mark();
        var have = {};
        s.boxes.forEach(function (b) { var l = b.role && byRole[b.role]; if (l) { have[b.role] = 1; b.x = l.x; b.y = l.y; b.w = l.w; b.h = l.h; b.rot = 0; b.fontSize = l.fontSize; b.color = null; b.font = null; b.align = null; b.valign = null; b.fill = null; b.line = null; b.shadow = false; } });
        // placeholders that were deleted come back too, empty and ready to type in
        var added = 0; lay.forEach(function (l) { if (l.role && !have[l.role]) { s.boxes.push(JSON.parse(JSON.stringify(l))); added++; } });
        SL.commit(); VK.toast(added ? "The slide's title and text boxes are back. Click one and type." : "Placeholders are back where the layout has them.");
    });
    on("addSection", function () { SL.ask("Add section", "Section name", "Untitled section", function (n) { if (!n) return; SL.mark(); SL.slide().section = n; SL.drawRail(); SL.changed(); }); });
    on("renameSection", function () {
        for (var i = SL.cur; i >= 0; i--) if (deck().slides[i].section) break;
        if (i < 0) { VK.toast("This slide isn't in a section. Use Add section first."); return; }
        var s = deck().slides[i];
        SL.ask("Rename section", "Section name", s.section, function (n) { if (!n) return; SL.mark(); s.section = n; SL.drawRail(); SL.changed(); });
    });
    on("removeSection", function () {
        for (var i = SL.cur; i >= 0; i--) if (deck().slides[i].section) break;
        if (i < 0) { VK.toast("This slide isn't in a section."); return; }
        SL.mark(); delete deck().slides[i].section; SL.drawRail(); SL.changed();
    });
    on("outlineImport", function () { set("outlineText", ""); dlg("outlineDialog"); setTimeout(function () { document.getElementById("outlineText").focus(); }, 60); });
    on("outlineOk", function () {
        var lines = document.getElementById("outlineText").value.split(/\r?\n/), made = [], curS = null;
        lines.forEach(function (l) {
            if (!l.trim()) return;
            if (/^(\s|-|\*|•)/.test(l)) { if (!curS) return; curS.items.push(l.replace(/^[\s\-*•]+/, "")); }
            else { curS = { title: l.trim(), items: [] }; made.push(curS); }
        });
        close("outlineDialog");
        if (!made.length) return;
        SL.mark();
        var add = made.map(function (m) {
            var s = SL.makeSlide(m.items.length ? "content" : "section");
            s.boxes[0].html = esc(m.title);
            if (m.items.length) s.boxes[1].html = "<ul>" + m.items.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
            return s;
        });
        deck().slides.splice.apply(deck().slides, [SL.cur + 1, 0].concat(add)); SL.cur++; SL.draw(); SL.changed();
        VK.toast(add.length + " slide(s) made from the outline.", "success");
    });

    // ------------------------------------------------------------ text formatting
    document.execCommand("styleWithCSS", false, true);
    /** Runs a browser text command: on the selected words while typing, otherwise on every selected box's text. */
    function textCmd(cmd, arg) {
        var t = SL.editEl(), s = window.getSelection();
        if (t) {
            t.focus();
            if (s.rangeCount && t.contains(s.anchorNode) && s.isCollapsed && !/List|indent|outdent/i.test(cmd)) { var r = document.createRange(); r.selectNodeContents(t); s.removeAllRanges(); s.addRange(r); }
            document.execCommand("styleWithCSS", false, true);
            document.execCommand(cmd, false, arg == null ? null : arg);
            SL.sync(); SL.drawThumb(); VK.changed(SL.content); SL.refresh();
            return;
        }
        if (!need()) return;
        SL.mark();
        SL.sel.forEach(function (i) {
            var b = SL.slide().boxes[i], el = SL.boxEl(i), tx = el && el.querySelector(".sl-txt");
            if (!tx || !textKinds.test(b.kind)) return;
            tx.contentEditable = "true"; tx.focus();
            var r = document.createRange(); r.selectNodeContents(tx); s.removeAllRanges(); s.addRange(r);
            document.execCommand("styleWithCSS", false, true);
            document.execCommand(cmd, false, arg == null ? null : arg);
            b.html = tx.innerHTML; tx.contentEditable = "false";
        });
        s.removeAllRanges();
        SL.commit();
    }
    SL.textCmd = textCmd;
    ["bold", "italic", "underline", "strikeThrough", "insertUnorderedList", "insertOrderedList", "indent", "outdent", "removeFormat"].forEach(function (c) {
        on(c, function () { textCmd(c); });
    });
    on("clearFormat", function () {
        if (SL.editing() >= 0) { textCmd("removeFormat"); return; }
        each(function (b) { if (!textKinds.test(b.kind)) return; var d = document.createElement("div"); d.innerHTML = b.html; d.querySelectorAll("[style]").forEach(function (x) { x.removeAttribute("style"); }); d.querySelectorAll("b,i,u,s,strong,em,font").forEach(function (x) { x.replaceWith.apply(x, Array.prototype.slice.call(x.childNodes)); }); b.html = d.innerHTML; b.color = null; b.font = null; b.tshadow = false; b.art = null; });
    });
    function partial() { var t = SL.editEl(), s = window.getSelection(); return t && s.rangeCount && !s.isCollapsed && t.contains(s.anchorNode); }
    function stripStyle(html, prop) { return html.replace(new RegExp(prop + "\\s*:[^;\"']+;?", "gi"), ""); }
    on("foreColor", function (c) {
        if (partial()) { textCmd("foreColor", c); return; }
        var cur = SL.editing(); SL.stopEdit(true);
        if (cur >= 0) SL.sel = [cur];
        each(function (b) { if (b.kind === "icon" || textKinds.test(b.kind) || b.kind === "chart") { b.color = c; b.html = stripStyle(b.html, "color").replace(/<font color="[^"]*">/gi, "<font>"); } });
        var m = document.querySelector('#colorMenu .vk-rb-main'); if (m) m.setAttribute("data-arg", c);
    });
    on("hiliteColor", function (c) { textCmd("hiliteColor", c); });
    on("font", function (f) {
        if (partial()) { textCmd("fontName", f); return; }
        var cur = SL.editing(); SL.stopEdit(true); if (cur >= 0) SL.sel = [cur];
        each(function (b) { b.font = f === SL.theme().font ? null : f; b.html = stripStyle(b.html, "font-family"); });
    });
    function sizeSel(px) {
        textCmd("fontSize", 7);
        var t = SL.editEl(); if (!t) return;
        t.querySelectorAll('font[size="7"]').forEach(function (f) { var sp = document.createElement("span"); sp.style.fontSize = px + "px"; while (f.firstChild) sp.appendChild(f.firstChild); f.replaceWith(sp); });
        t.querySelectorAll("span").forEach(function (sp) { if (sp.style.fontSize === "xxx-large" || sp.style.fontSize === "-webkit-xxx-large") sp.style.fontSize = px + "px"; });
        SL.sync(); SL.drawThumb();
    }
    on("fontSize", function (v) {
        v = +v; if (!v) return;
        if (partial()) { sizeSel(v); return; }
        var cur = SL.editing(); SL.stopEdit(true); if (cur >= 0) SL.sel = [cur];
        each(function (b) { b.fontSize = v; b.html = stripStyle(b.html, "font-size"); });
    });
    var SIZES = [10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 54, 60, 66, 72, 80, 96, 120];
    function step(d) {
        var cur = SL.editing(); SL.stopEdit(true); if (cur >= 0) SL.sel = [cur];
        each(function (b) {
            var i = 0; while (i < SIZES.length && SIZES[i] < b.fontSize) i++;
            b.fontSize = d > 0 ? SIZES[Math.min(SIZES.length - 1, SIZES[i] === b.fontSize ? i + 1 : i)] : SIZES[Math.max(0, i - 1)];
        });
        if (cur >= 0) SL.startEdit(cur);
    }
    on("growFont", function () { step(1); });
    on("shrinkFont", function () { step(-1); });
    on("textShadow", function () { var cur = SL.editing(); SL.stopEdit(true); if (cur >= 0) SL.sel = [cur]; var v = !(SL.box() && SL.box().tshadow); each(function (b) { b.tshadow = v; }); });
    on("changeCase", function (how) {
        function conv(t) {
            if (how === "upper") return t.toUpperCase();
            if (how === "lower") return t.toLowerCase();
            if (how === "title") return t.toLowerCase().replace(/(^|[\s\-(])(\p{L})/gu, function (m, a, c) { return a + c.toUpperCase(); });
            return t.toLowerCase().replace(/(^\s*\p{L}|[.!?]\s+\p{L})/gu, function (m) { return m.toUpperCase(); });
        }
        if (partial()) {
            var s = window.getSelection(), r = s.getRangeAt(0), txt = r.toString();
            document.execCommand("insertText", false, conv(txt)); SL.sync(); SL.drawThumb(); return;
        }
        var cur = SL.editing(); SL.stopEdit(true); if (cur >= 0) SL.sel = [cur];
        each(function (b) {
            var d = document.createElement("div"); d.innerHTML = b.html;
            var w = document.createTreeWalker(d, NodeFilter.SHOW_TEXT), n, first = true;
            while ((n = w.nextNode())) { n.nodeValue = how === "sentence" && !first ? n.nodeValue.toLowerCase() : conv(n.nodeValue); first = false; }
            b.html = d.innerHTML;
        });
    });
    on("lineSpacing", function (v) { var cur = SL.editing(); SL.stopEdit(true); if (cur >= 0) SL.sel = [cur]; each(function (b) { b.lineSpacing = +v; }); });
    on("align", function (a) {
        var cur = SL.editing();
        if (cur >= 0) { SL.sync(); var b = SL.box(cur); SL.mark(); b.align = a; var t = SL.editEl(); t.style.textAlign = a; SL.drawThumb(); SL.changed(); SL.refresh(); return; }
        each(function (b) { b.align = a; });
    });
    on("valign", function (a) { var cur = SL.editing(); SL.stopEdit(true); if (cur >= 0) SL.sel = [cur]; each(function (b) { b.valign = a; }); });

    // ------------------------------------------------------------ drawing: shapes, arrange, fill, outline, effects
    on("addShape", function (k) {
        var sh = SL.SHAPES[k] || SL.SHAPES.rect, W = SL.W(), H = SL.H;
        VK.closeRibbonMenus(); noteShape(k); setTimeout(drawGalleries, 0);
        // like PowerPoint: pick a shape, then drag on the slide to draw it (a plain click drops it at its usual size)
        if (SL.placeShape && !SL.placingNow) { SL.placeShape(k); return; }
        if (sh.line) { SL.addBox({ kind: "shape", shape: k, x: 30, y: 49, w: 40, h: 2, lineW: 3, fontSize: 20 }); return; }
        // size in px so the shape keeps its own proportions: r = width / height
        var r = sh.r || 1, wpx = 230, hpx = wpx / r;
        if (hpx > 300) { hpx = 300; wpx = hpx * r; }
        var w = wpx / W * 100, h = hpx / H * 100, box = { kind: "shape", shape: k, x: (100 - w) / 2, y: (100 - h) / 2, w: w, h: h, fontSize: 22 };
        if (sh.o) { box.fill = "none"; box.line = "var(--acc)"; box.lineW = 3; }
        SL.addBox(box);
    });
    on("changeShape", function (k) { each(function (b) { if (b.kind === "shape" || b.kind === "text") { b.kind = "shape"; b.shape = k; } }); VK.closeRibbonMenus(); });
    on("addText", function () { if (SL.placeShape && !SL.placingNow) { VK.closeRibbonMenus(); SL.placeShape("__text"); return; } var i = SL.addBox({ kind: "text", x: 30, y: 40, w: 40, h: 12, html: "", fontSize: 24 }); SL.startEdit(i); });
    on("order", function (how) {
        if (!need()) return;
        SL.stopEdit(true); SL.mark();
        var s = SL.slide(), ids = SL.selBoxes().map(function (b) { return b.id; }), list = s.boxes;
        if (how === "front" || how === "back") {
            var picked = list.filter(function (b) { return ids.indexOf(b.id) >= 0; }), rest = list.filter(function (b) { return ids.indexOf(b.id) < 0; });
            s.boxes = how === "front" ? rest.concat(picked) : picked.concat(rest);
        } else {
            var idx = SL.sel.slice().sort(function (a, b) { return how === "forward" ? b - a : a - b; });
            idx.forEach(function (i) { var j = how === "forward" ? i + 1 : i - 1; if (j < 0 || j >= list.length || ids.indexOf(list[j].id) >= 0) return; var t = list[i]; list[i] = list[j]; list[j] = t; });
        }
        SL.sel = s.boxes.map(function (b, i) { return ids.indexOf(b.id) >= 0 ? i : -1; }).filter(function (i) { return i >= 0; });
        SL.commit();
    });
    on("alignBoxes", function (how) {
        if (!need()) return;
        var list = SL.selBoxes(), one = list.length === 1, bb = one ? { x1: 0, y1: 0, x2: 100, y2: 100 } : SL.bounds(list);
        each(function (b) {
            if (how === "left") b.x = bb.x1; if (how === "right") b.x = bb.x2 - b.w; if (how === "center") b.x = (bb.x1 + bb.x2) / 2 - b.w / 2;
            if (how === "top") b.y = bb.y1; if (how === "bottom") b.y = bb.y2 - b.h; if (how === "middle") b.y = (bb.y1 + bb.y2) / 2 - b.h / 2;
        });
        if (one) VK.toast("Lined up with the slide.");
    });
    on("distribute", function (axis) {
        var list = SL.selBoxes(); if (list.length < 3) { VK.toast("Select three or more boxes to spread them out."); return; }
        SL.mark(); var k = axis === "h" ? "x" : "y", sz = axis === "h" ? "w" : "h";
        list.sort(function (a, b) { return a[k] - b[k]; });
        var first = list[0], last = list[list.length - 1], total = list.reduce(function (a, b) { return a + b[sz]; }, 0), gap = (last[k] + last[sz] - first[k] - total) / (list.length - 1), p = first[k];
        list.forEach(function (b) { b[k] = p; p += b[sz] + gap; });
        SL.commit();
    });
    on("rotate", function (d) { each(function (b) { b.rot = (((b.rot || 0) + (+d)) % 360 + 540) % 360 - 180; }); });
    on("flip", function () { each(function (b) { b.flipH = !b.flipH; }); });
    on("shapeFill", function (c) { each(function (b) { if (b.kind === "image" && c === "gradient") return; b.fill = c; }); var m = document.querySelector('[data-cmd="shapeFill"].vk-rb-main'); if (m && /^#/.test(c)) m.setAttribute("data-arg", c); });
    on("shapeLine", function (c) { each(function (b) { b.line = c; if (c !== "none" && !b.lineW) b.lineW = 2; }); var m = document.querySelector('[data-cmd="shapeLine"].vk-rb-main'); if (m && /^#/.test(c)) m.setAttribute("data-arg", c); });
    on("lineWidth", function (w) { each(function (b) { b.lineW = +w; if (!b.line || b.line === "none") b.line = SL.resolve("var(--acc)"); }); });
    on("shadow", function () { var v = !(SL.box() && SL.box().shadow); each(function (b) { b.shadow = v; }); });
    on("opacity", function (v) { each(function (b) { b.opacity = +v; }); });

    // ------------------------------------------------------------ select all, find and replace
    on("selectAll", function () {
        if (SL.editing() >= 0) { document.execCommand("selectAll"); return; }
        SL.select(SL.slide().boxes.map(function (b, i) { return i; }));
    });
    var hits = [], hitAt = -1;
    function findAll() {
        var q = val("findText"), mc = document.getElementById("findCase").checked; hits = [];
        if (!q) return hits;
        var rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), mc ? "g" : "gi");
        deck().slides.forEach(function (s, si) {
            s.boxes.forEach(function (b, bi) { var d = document.createElement("div"); d.innerHTML = b.html; var m = (d.textContent || "").match(rx); if (m) hits.push({ s: si, b: bi, n: m.length }); });
            if (s.notes && rx.test(s.notes)) hits.push({ s: si, b: -1, n: 1 });
            rx.lastIndex = 0;
        });
        return hits;
    }
    on("find", function () { SL.stopEdit(); var t = window.getSelection().toString(); if (t && t.length < 60) set("findText", t); dlg("findDialog"); setTimeout(function () { document.getElementById("findText").focus(); }, 60); hitAt = -1; });
    on("replace", function () { VK.handlers.find(); setTimeout(function () { document.getElementById("replaceText").focus(); }, 80); });
    on("findNext", function () {
        findAll(); var info = document.getElementById("findInfo");
        if (!hits.length) { info.textContent = "Not found."; return; }
        hitAt = (hitAt + 1) % hits.length; var h = hits[hitAt];
        info.textContent = (hitAt + 1) + " of " + hits.length + (h.b < 0 ? " (in the notes)" : "");
        SL.go(h.s); if (h.b >= 0) SL.select([h.b]);
    });
    function replaceIn(b, all) {
        var q = val("findText"), r = val("replaceText"), mc = document.getElementById("findCase").checked, rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), mc ? "g" : "gi"), n = 0;
        var d = document.createElement("div"); d.innerHTML = b.html;
        var w = document.createTreeWalker(d, NodeFilter.SHOW_TEXT), t;
        while ((t = w.nextNode())) { t.nodeValue = t.nodeValue.replace(rx, function () { n++; return all || n === 1 ? r : arguments[0]; }); if (!all && n) break; }
        b.html = d.innerHTML; return n;
    }
    on("replaceOne", function () {
        if (!val("findText")) return;
        var h = hits[hitAt]; if (!h || h.b < 0) { VK.handlers.findNext(); return; }
        SL.mark(); replaceIn(deck().slides[h.s].boxes[h.b], false); SL.commit(); hitAt--; VK.handlers.findNext();
    });
    on("replaceAll", function () {
        if (!val("findText")) return;
        SL.stopEdit(); SL.mark(); var n = 0;
        deck().slides.forEach(function (s) { s.boxes.forEach(function (b) { if (textKinds.test(b.kind)) n += replaceIn(b, true); }); });
        SL.draw(); SL.changed(); document.getElementById("findInfo").textContent = n + " replaced.";
    });

    // ------------------------------------------------------------ Insert
    on("insertTable", function (rc) {
        VK.closeRibbonMenus();
        var p = String(rc).split(","), R = +p[0] || 3, C = +p[1] || 3, html = "<table><tbody>";
        for (var r = 0; r < R; r++) { html += "<tr>"; for (var c = 0; c < C; c++) html += r === 0 ? "<th>Heading " + (c + 1) + "</th>" : "<td><br></td>"; html += "</tr>"; }
        html += "</tbody></table>";
        var h = Math.min(80, 9 * R + 4);
        SL.addBox({ kind: "table", x: 8, y: Math.max(20, (100 - h) / 2 + 6), w: 84, h: h, html: html, fontSize: 18, tableStyle: "acc" });
    });
    function cellAt() { var s = window.getSelection(), n = s.anchorNode; n = n && (n.nodeType === 1 ? n : n.parentElement); return n && n.closest ? n.closest("td,th") : null; }
    SL.tableTab = function (back) {
        var c = cellAt(); if (!c) return;
        var cells = Array.prototype.slice.call(c.closest("table").querySelectorAll("td,th")), i = cells.indexOf(c) + (back ? -1 : 1);
        if (i >= cells.length) { VK.handlers.tableRow("below"); cells = Array.prototype.slice.call(c.closest("table") ? c.closest("table").querySelectorAll("td,th") : []); }
        var t = cells[Math.max(0, i)]; if (!t) return;
        var r = document.createRange(); r.selectNodeContents(t); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    };
    function tableEdit(fn) {
        var bi = SL.editing() >= 0 ? SL.editing() : SL.sel[0], b = SL.box(bi);
        if (!b || b.kind !== "table") { VK.toast("Click in a table first."); return; }
        var c = SL.editing() >= 0 ? cellAt() : null;
        SL.stopEdit(true); SL.mark();
        var d = document.createElement("div"); d.innerHTML = b.html;
        var tbl = d.querySelector("table"), rows = tbl.rows, ri = rows.length - 1, ci = rows[0].cells.length - 1;
        if (c) { ri = c.parentElement.rowIndex; ci = c.cellIndex; }
        fn(tbl, ri, ci);
        b.html = d.innerHTML; b.h = Math.min(95, Math.max(b.h, tbl.rows.length * 9 + 4));
        SL.sel = [bi]; SL.commit();
    }
    on("tableRow", function (where) { tableEdit(function (t, ri) { var src = t.rows[ri], tr = src.cloneNode(true); Array.prototype.forEach.call(tr.cells, function (x) { var td = document.createElement("td"); td.innerHTML = "<br>"; x.replaceWith(td); }); src.parentNode.insertBefore(tr, where === "above" ? src : src.nextSibling); }); });
    on("tableCol", function (where) { tableEdit(function (t, ri, ci) { Array.prototype.forEach.call(t.rows, function (r, k) { var x = document.createElement(k === 0 && r.cells[0].tagName === "TH" ? "th" : "td"); x.innerHTML = "<br>"; var ref = r.cells[ci]; r.insertBefore(x, where === "left" ? ref : ref.nextSibling); }); }); });
    on("tableDelRow", function () { tableEdit(function (t, ri) { if (t.rows.length > 1) t.deleteRow(ri); }); });
    on("tableDelCol", function () { tableEdit(function (t, ri, ci) { if (t.rows[0].cells.length > 1) Array.prototype.forEach.call(t.rows, function (r) { r.deleteCell(ci); }); }); });
    on("tableStyle", function (st) { each(function (b) { if (b.kind === "table") b.tableStyle = st; }); });

    var picTarget = null;
    on("addImage", function (how) {
        picTarget = null;
        if (how === "fill") { var b = SL.box(); if (b && b.kind === "image") picTarget = SL.sel[0]; }
        var f = document.getElementById("picFile"); f.value = ""; f.click();
    });
    document.getElementById("picFile").addEventListener("change", function () { var f = this.files[0]; if (f) SL.addImageFile(f, picTarget); picTarget = null; });
    on("album", function () { var f = document.getElementById("albumFile"); f.value = ""; f.click(); });
    document.getElementById("albumFile").addEventListener("change", function () {
        var files = Array.prototype.slice.call(this.files).filter(function (f) { return /^image\//.test(f.type); });
        if (!files.length) return;
        SL.stopEdit(); SL.mark();
        var at = SL.cur, left = files.length;
        files.forEach(function (f, k) {
            var s = SL.makeSlide("picture"); s.boxes[0].html = esc(f.name.replace(/\.[a-z0-9]+$/i, "")); deck().slides.splice(at + 1 + k, 0, s);
            SL.readImage(f, function (src, w, h) {
                var p = s.boxes[2], W = SL.W(), k2 = Math.min(p.w / 100 * W / w, p.h / 100 * SL.H / h), nw = w * k2 / W * 100, nh = h * k2 / SL.H * 100;
                p.src = src; p.alt = f.name.replace(/\.[a-z0-9]+$/i, ""); p.x += (p.w - nw) / 2; p.y += (p.h - nh) / 2; p.w = nw; p.h = nh;
                if (--left === 0) { SL.cur = at + 1; SL.draw(); SL.changed(); VK.toast(files.length + " picture slide(s) added.", "success"); }
            });
        });
    });
    on("screenshot", function () {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) { VK.toast("This browser can't take screenshots. Paste one with Ctrl+V instead.", "info"); return; }
        navigator.mediaDevices.getDisplayMedia({ video: true }).then(function (stream) {
            var v = document.createElement("video"); v.srcObject = stream; v.muted = true;
            v.onloadedmetadata = function () {
                v.play(); setTimeout(function () {
                    var c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d").drawImage(v, 0, 0);
                    stream.getTracks().forEach(function (t) { t.stop(); });
                    c.toBlob(function (blob) { blob.name = "Screenshot"; SL.addImageFile(new File([blob], "Screenshot.png", { type: "image/png" })); }, "image/png");
                }, 300);
            };
        }).catch(function () { VK.toast("No screenshot taken."); });
    });
    on("addIcon", function (name) { VK.closeRibbonMenus(); var w = 12, h = w * SL.W() / SL.H; SL.addBox({ kind: "icon", src: name, alt: name.replace(/-/g, " "), x: (100 - w) / 2, y: (100 - h) / 2, w: w, h: h }); });
    function sbox(shape, x, y, w, h, html, extra) { var b = { kind: "shape", shape: shape, x: x, y: y, w: w, h: h, html: html || "", fontSize: 18, id: SL.uid(), rot: 0, opacity: 1 }; for (var k in extra || {}) b[k] = extra[k]; return b; }
    function vline(cx, y1, y2) { var len = (y2 - y1) / 100 * SL.H, w = len / SL.W() * 100; return sbox("line", cx - w / 2, (y1 + y2) / 2 - 1, w, 2, "", { rot: 90, lineW: 2 }); }
    on("addDiagram", function (kind) {
        VK.closeRibbonMenus();
        var add = [];
        if (kind === "process") ["Plan", "Build", "Test", "Launch"].forEach(function (t, i) { add.push(sbox("chevron", 6 + i * 22, 40, 24, 22, "<b>" + t + "</b>", { fill: i % 2 ? "var(--acc2)" : "" })); });
        if (kind === "cycle") {
            var c = [[50, 26], [72, 52], [50, 78], [28, 52]], wcy = 18, hcy = wcy * SL.W() / SL.H * .62;
            ["Listen", "Plan", "Act", "Review"].forEach(function (t, i) { add.push(sbox("ellipse", c[i][0] - wcy / 2, c[i][1] - hcy / 2, wcy, hcy, "<b>" + t + "</b>", { fill: i % 2 ? "var(--acc2)" : "" })); });
            [[62, 36, 40], [62, 68, 140], [38, 68, -140], [38, 36, -40]].forEach(function (a) { add.push(sbox("arrowLine", a[0] - 4, a[1] - 1, 8, 2, "", { rot: a[2], lineW: 3 })); });
        }
        if (kind === "list") ["First idea", "Second idea", "Third idea"].forEach(function (t, i) { add.push(sbox("round", 6 + i * 30.5, 30, 27, 50, "<b>" + t + "</b><br><span style='font-size:15px'>A line about it</span>", { fill: i === 1 ? "var(--acc2)" : "", fontSize: 22 })); });
        if (kind === "pyramid") {
            add.push(sbox("triangle", 39.2, 22, 21.6, 22, "", {}));
            add.push(sbox("trapezoid", 32, 45, 36, 22, "<b>Middle</b>", { fill: "var(--acc2)" }));
            add.push(sbox("trapezoid", 20, 68, 60, 22, "<b>Base</b>", {}));
            add.push({ kind: "text", x: 66, y: 26, w: 28, h: 12, html: "Top", fontSize: 22, id: SL.uid(), rot: 0, opacity: 1 });
        }
        if (kind === "org") {
            add.push(sbox("round", 40, 20, 20, 13, "<b>Leader</b>"));
            add.push(vline(50, 33, 44));
            add.push(sbox("line", 20, 43, 60, 2, "", { lineW: 2 }));
            [20, 50, 80].forEach(function (cx, i) { add.push(vline(cx, 44, 55)); add.push(sbox("round", cx - 10, 55, 20, 13, "<b>Team " + (i + 1) + "</b>", { fill: "var(--acc2)" })); });
        }
        if (!add.length) return;
        SL.stopEdit(); SL.mark();
        var s = SL.slide(), start = s.boxes.length;
        add.forEach(function (b) { s.boxes.push(b); });
        SL.sel = add.map(function (b, k) { return start + k; }); SL.commit();
        VK.toast("Diagram added. Double-click a part to change its words.");
    });
    var chartTarget = null;
    on("chartDialog", function (type) {
        chartTarget = null; VK.closeRibbonMenus();
        set("chartType", type || "column"); set("chartTitle", "");
        set("chartData", ",2025,2026\nQ1,41,48\nQ2,44,53\nQ3,47,57\nQ4,52,66");
        document.getElementById("chartLegend").checked = true;
        dlg("chartDialogBox");
    });
    on("chartEdit", function () {
        var b = SL.box(); if (!b || b.kind !== "chart") { VK.toast("Select a chart first."); return; }
        chartTarget = b.id; var c = b.chart || {};
        set("chartType", c.type || "column"); set("chartTitle", c.title || "");
        var lines = ["," + (c.series || []).map(function (s) { return s.name; }).join(",")];
        (c.labels || []).forEach(function (l, i) { lines.push(l + "," + (c.series || []).map(function (s) { return s.values[i] == null ? "" : s.values[i]; }).join(",")); });
        set("chartData", lines.join("\n")); document.getElementById("chartLegend").checked = c.legend !== false;
        dlg("chartDialogBox");
    });
    on("chartOk", function () {
        var rows = document.getElementById("chartData").value.split(/\r?\n/).filter(function (l) { return l.trim(); }).map(function (l) { return l.split(/\t|,/).map(function (x) { return x.trim(); }); });
        if (rows.length < 2) { VK.toast("Type at least a heading row and one row of numbers."); return; }
        var head = rows[0], series = head.slice(1).map(function (n, k) { return { name: n || "Series " + (k + 1), values: [] }; });
        if (!series.length) series = [{ name: "Values", values: [] }];
        var labels = [];
        rows.slice(1).forEach(function (r) { labels.push(r[0]); series.forEach(function (s, k) { s.values.push(parseFloat(String(r[k + 1] || "").replace(/[₹$,%\s]/g, "")) || 0); }); });
        var chart = { type: val("chartType"), title: val("chartTitle"), labels: labels, series: series, legend: document.getElementById("chartLegend").checked };
        close("chartDialogBox");
        if (chartTarget) {
            var b = SL.slide().boxes.filter(function (x) { return x.id === chartTarget; })[0];
            if (b) { SL.mark(); if (b.chart && b.chart.opt) chart.opt = b.chart.opt; b.chart = chart; SL.commit(); return; }
        }
        SL.addBox({ kind: "chart", x: 12, y: 24, w: 76, h: 66, chart: chart, fontSize: 16, alt: chart.title || "Chart" });
    });
    on("link", function () {
        var b = SL.box(SL.editing() >= 0 ? SL.editing() : null);
        if (!b && !SL.sel.length) { VK.toast("Select a box or some words first."); return; }
        set("linkText", SL.editing() >= 0 ? window.getSelection().toString() : ""); set("linkUrl", (b && b.link) || "https://");
        linkRange = SL.editing() >= 0 && window.getSelection().rangeCount ? window.getSelection().getRangeAt(0).cloneRange() : null;
        document.getElementById("linkText").closest(".modern-input-wrapper").hidden = SL.editing() < 0;
        dlg("linkDialog"); setTimeout(function () { var u = document.getElementById("linkUrl"); u.focus(); u.select(); }, 60);
    });
    var linkRange = null;
    on("linkOk", function () {
        var u = val("linkUrl"), t = val("linkText"); close("linkDialog");
        if (u && !/^(https?:|mailto:|tel:|#)/i.test(u)) u = "https://" + u;
        if (linkRange && SL.editing() >= 0) {
            var s = window.getSelection(); SL.editEl().focus(); s.removeAllRanges(); s.addRange(linkRange);
            if (t && t !== s.toString()) document.execCommand("insertHTML", false, "<a href='" + esc(u) + "' target='_blank'>" + esc(t) + "</a>");
            else if (!s.isCollapsed) document.execCommand("createLink", false, u);
            else document.execCommand("insertHTML", false, "<a href='" + esc(u) + "' target='_blank'>" + esc(t || u) + "</a>");
            SL.sync(); SL.drawThumb(); VK.changed(SL.content); return;
        }
        each(function (b) { b.link = u === "https://" ? null : u; });
    });
    on("slideLink", function () {
        if (!need()) return;
        SL.ask("Go to slide", "When this box is clicked in the show, go to slide number", String(Math.min(deck().slides.length, SL.cur + 2)), function (v) {
            var n = parseInt(v, 10); if (!n || n < 1 || n > deck().slides.length) { VK.toast("Pick a slide between 1 and " + deck().slides.length + "."); return; }
            each(function (b) { b.link = "#slide:" + n; });
        });
    });
    on("headerFooter", function () {
        var f = deck().footer || {};
        document.getElementById("hfDate").checked = !!f.date; document.getElementById("hfNo").checked = !!f.slideNumber;
        document.getElementById("hfTextOn").checked = !!f.text; set("hfText", f.text || ""); document.getElementById("hfNotTitle").checked = f.notOnTitle !== false;
        dlg("hfDialog");
    });
    on("hfOk", function () {
        SL.mark();
        deck().footer = { date: document.getElementById("hfDate").checked, slideNumber: document.getElementById("hfNo").checked, text: document.getElementById("hfTextOn").checked ? val("hfText") : "", notOnTitle: document.getElementById("hfNotTitle").checked };
        close("hfDialog"); SL.draw(); SL.changed();
    });
    on("wordArt", function (art) { VK.closeRibbonMenus(); var i = SL.addBox({ kind: "text", art: art, x: 15, y: 36, w: 70, h: 24, html: "Your words here", fontSize: 66, align: "center", bold: true }); SL.startEdit(i, null, null, true); });
    function insertText(t) {
        if (SL.editing() >= 0) { SL.editEl().focus(); document.execCommand("insertText", false, t); return; }
        var b = SL.box();
        if (b && textKinds.test(b.kind)) { SL.startEdit(SL.sel[0]); document.execCommand("insertText", false, t); return; }
        SL.addBox({ kind: "text", x: 35, y: 44, w: 30, h: 12, html: esc(t), fontSize: 24 });
    }
    on("insertDate", function () { insertText(new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })); });
    on("insertTime", function () { insertText(new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })); });
    on("insertSlideNo", function () { insertText(String(SL.cur + 1)); });
    on("symbol", function (s) { VK.closeRibbonMenus(); insertText(s); });
    on("equation", function () {
        SL.ask("Equation", "Type it, e.g. a^2 + b^2 = c^2, x_1, sqrt(2), pi", "a^2 + b^2 = c^2", function (t) {
            if (!t) return;
            var h = esc(t).replace(/sqrt\(([^)]*)\)/g, "√<span style='text-decoration:overline'>$1</span>").replace(/\bpi\b/g, "π").replace(/\*/g, "×").replace(/&lt;=/g, "≤").replace(/&gt;=/g, "≥").replace(/!=/g, "≠")
                .replace(/\^\(([^)]*)\)/g, "<sup>$1</sup>").replace(/\^([\w.]+)/g, "<sup>$1</sup>").replace(/_\(([^)]*)\)/g, "<sub>$1</sub>").replace(/_([\w.]+)/g, "<sub>$1</sub>");
            SL.addBox({ kind: "text", x: 20, y: 40, w: 60, h: 16, html: "<i>" + h + "</i>", fontSize: 36, font: "Cambria", align: "center" });
        });
    });
    on("addVideo", function (how) {
        var b = how === "edit" ? SL.box() : null;
        SL.ask("Online video", "Paste a YouTube link or a link to an .mp4 file", b ? b.src : "https://www.youtube.com/watch?v=", function (u) {
            if (!u || /v=$/.test(u)) return;
            if (b) { SL.mark(); b.src = u; SL.commit(); return; }
            var w = 56, h = w * .5625 * SL.W() / SL.H;
            SL.addBox({ kind: "video", src: u, alt: "Video", x: (100 - w) / 2, y: (100 - h) / 2, w: w, h: h });
        });
    });
    on("addAudio", function () { var f = document.getElementById("audioFile"); f.value = ""; f.click(); });
    document.getElementById("audioFile").addEventListener("change", function () {
        var f = this.files[0]; if (!f) return;
        if (f.size > 8 * 1048576) { VK.toast("That sound file is over 8 MB. Pick a shorter one."); return; }
        var r = new FileReader(); r.onload = function () { SL.addBox({ kind: "audio", src: r.result, alt: f.name, x: 44, y: 42, w: 12, h: 16 }); }; r.readAsDataURL(f);
    });

    // ------------------------------------------------------------ Draw (ink on the slide)
    var pen = "off", penColor = "#C24A1C", penW = 4, inkDrag = null;
    SL.penOn = function () { return pen !== "off"; };
    function penUi() {
        ["pen", "marker", "eraser"].forEach(function (m) { setOn("pen", m, pen === m); });
        document.querySelectorAll('.vk-rb-toggle[data-cmd="penColor"]').forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-arg") === penColor); });
        SL.stage.classList.toggle("sl-inking", pen !== "off"); SL.stage.classList.toggle("sl-erasing", pen === "eraser");
    }
    on("pen", function (m) { SL.stopEdit(); pen = pen === m || m === "off" ? "off" : m; if (pen !== "off") SL.select([]); penUi(); });
    on("penColor", function (c) { penColor = c; if (pen === "off" || pen === "eraser") pen = "pen"; penUi(); });
    on("penWidth", function (w) { penW = +w || 4; });
    function redrawInk() {
        var sl = SL.slideEl(), old = sl.querySelector(".sl-inksvg"), s = SL.slide();
        if (old) old.remove();
        if (s.ink.length) sl.insertAdjacentHTML("beforeend", SL.inkSvg(s.ink));
    }
    function erase(p) {
        var s = SL.slide(), before = s.ink.length;
        s.ink = s.ink.filter(function (k) { for (var j = 0; j < k.p.length; j += 2) if (Math.abs(k.p[j] - p.x) < 1.6 && Math.abs(k.p[j + 1] - p.y) < 2.6) return false; return true; });
        if (s.ink.length !== before) redrawInk();
    }
    SL.stage.addEventListener("mousedown", function (e) {
        if (pen === "off" || e.button !== 0 || (e.target.closest && e.target.closest(".sl-rulerbar"))) return;
        e.preventDefault(); e.stopPropagation();
        var p = SL.pct(e); inkDrag = { snap: SL.state() };
        if (SL.rulerSnap && pen !== "eraser") p = SL.rulerSnap(p, true);
        if (pen === "eraser") { erase(p); return; }
        inkDrag.k = { c: penColor, w: pen === "marker" ? Math.max(penW, 6) : penW, m: pen, p: [+p.x.toFixed(2), +p.y.toFixed(2)] };
        SL.slide().ink.push(inkDrag.k); redrawInk();
    }, true);
    document.addEventListener("mousemove", function (e) {
        if (!inkDrag) return;
        var p = SL.pct(e);
        if (pen === "eraser") { erase(p); return; }
        if (SL.rulerSnap) p = SL.rulerSnap(p);
        inkDrag.k.p.push(+p.x.toFixed(2), +p.y.toFixed(2)); redrawInk();
    });
    document.addEventListener("mouseup", function () {
        if (!inkDrag) return;
        var d = inkDrag; inkDrag = null;
        if (d.snap !== SL.state()) { SL.mark(d.snap); SL.drawThumb(); SL.changed(); }
    });
    on("inkUndo", function () { var s = SL.slide(); if (!s.ink.length) return; SL.mark(); s.ink.pop(); SL.commit(); });
    on("inkClear", function () { var s = SL.slide(); if (!s.ink.length) { VK.toast("No drawing on this slide."); return; } SL.mark(); s.ink = []; SL.commit(); });
    on("inkToShape", function () {
        var s = SL.slide(), k = s.ink[s.ink.length - 1];
        if (!k || k.p.length < 6) { VK.toast("Draw a shape with the pen first, then press this."); return; }
        var W = SL.W(), H = SL.H, pts = []; for (var j = 0; j < k.p.length; j += 2) pts.push([k.p[j] / 100 * W, k.p[j + 1] / 100 * H]);
        var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; }),
            x1 = Math.min.apply(null, xs), x2 = Math.max.apply(null, xs), y1 = Math.min.apply(null, ys), y2 = Math.max.apply(null, ys),
            f = pts[0], l = pts[pts.length - 1], span = Math.hypot(x2 - x1, y2 - y1), closed = Math.hypot(f[0] - l[0], f[1] - l[1]) < span * .25;
        SL.mark(); s.ink.pop();
        var color = k.c, lw = Math.max(2, k.w);
        if (!closed) {
            var len = Math.hypot(l[0] - f[0], l[1] - f[1]), ang = Math.atan2(l[1] - f[1], l[0] - f[0]) * 180 / Math.PI, cx = (f[0] + l[0]) / 2, cy = (f[1] + l[1]) / 2, w = len / W * 100;
            s.boxes.push({ id: SL.uid(), kind: "shape", shape: "line", x: cx / W * 100 - w / 2, y: cy / H * 100 - 1, w: w, h: 2, rot: Math.round(ang), line: color, lineW: lw, html: "", fontSize: 18, opacity: 1 });
        } else {
            var area = 0; for (var i = 0; i < pts.length; i++) { var a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
            var fillRatio = Math.abs(area / 2) / ((x2 - x1) * (y2 - y1) || 1), shape = fillRatio > .88 ? "rect" : fillRatio > .66 ? "ellipse" : "triangle";
            s.boxes.push({ id: SL.uid(), kind: "shape", shape: shape, x: x1 / W * 100, y: y1 / H * 100, w: (x2 - x1) / W * 100, h: (y2 - y1) / H * 100, rot: 0, fill: "none", line: color, lineW: lw, html: "", fontSize: 22, opacity: 1 });
        }
        SL.sel = [s.boxes.length - 1]; pen = "off"; penUi(); SL.commit();
    });

    // ------------------------------------------------------------ Design
    on("theme", function (t) { if (!SL.THEMES[t]) return; SL.stopEdit(); SL.mark(); deck().theme = t; SL.draw(); SL.changed(); });
    on("variant", function (v) { SL.stopEdit(); SL.mark(); deck().variant = +v; SL.draw(); SL.changed(); });
    function drawVariants() {
        var t = SL.theme(), el = document.getElementById("variants"); if (!el) return;
        el.innerHTML = t.v.map(function (v, i) { return "<button type='button' class='sl-var" + (i === deck().variant ? " on" : "") + "' data-cmd='variant' data-arg='" + i + "' title='Colour variant " + (i + 1) + "' style='background:" + t.bg + "'><i style='background:" + v[0] + "'></i><i style='background:" + v[1] + "'></i></button>"; }).join("");
        document.querySelectorAll(".sl-theme").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-arg") === deck().theme); });
    }
    on("slideSize", function (sz) { if (deck().size === sz) return; SL.stopEdit(); SL.mark(); deck().size = sz; SL.draw(); SL.changed(); VK.toast(sz === "4:3" ? "Standard 4:3 slides." : "Widescreen 16:9 slides."); });
    var bgPic = null;
    on("bgDialog", function () {
        var s = SL.slide(), b = s.background || "", kind = !b ? "theme" : /^url/.test(b) ? "picture" : /gradient/.test(b) ? "gradient" : "solid";
        document.querySelector('input[name="bgKind"][value="' + kind + '"]').checked = true;
        var cols = b.match(/#[0-9a-f]{6}/gi) || [];
        if (cols[0]) set("bgC1", cols[0]); if (cols[1]) set("bgC2", cols[1]);
        bgPic = kind === "picture" ? b : null; document.getElementById("bgPicName").textContent = bgPic ? "Picture chosen" : "";
        document.getElementById("bgAll").checked = false; dlg("bgDialog");
    });
    on("bgPicture", function () { var f = document.getElementById("bgFile"); f.value = ""; f.click(); });
    document.getElementById("bgFile").addEventListener("change", function () {
        var f = this.files[0]; if (!f) return;
        SL.readImage(f, function (src) { bgPic = "url(" + src + ")"; document.getElementById("bgPicName").textContent = f.name; document.querySelector('input[name="bgKind"][value="picture"]').checked = true; });
    });
    on("bgOk", function () {
        var kind = (document.querySelector('input[name="bgKind"]:checked') || {}).value, c1 = val("bgC1"), c2 = val("bgC2"), bg = null;
        if (kind === "solid") bg = c1; else if (kind === "gradient") bg = "linear-gradient(160deg," + c1 + " 0%," + c2 + " 100%)"; else if (kind === "picture") bg = bgPic;
        if (kind === "picture" && !bgPic) { VK.toast("Pick a picture first."); return; }
        close("bgDialog"); SL.mark();
        (document.getElementById("bgAll").checked ? deck().slides : [SL.slide()]).forEach(function (s) { s.background = bg; });
        SL.draw(); SL.changed();
    });
    // design ideas: the same words, arranged and dressed differently
    function idea(s, n) {
        var c = JSON.parse(JSON.stringify(s));
        c.boxes = c.boxes.filter(function (b) { return !b.deco; });
        var title = c.boxes.filter(function (b) { return b.role === "title"; })[0], rest = c.boxes.filter(function (b) { return b.role && b.role !== "title"; }), deco = [];
        function put(b, x, y, w, h, extra) { if (!b) return; b.x = x; b.y = y; b.w = w; b.h = h; b.rot = 0; for (var k in extra || {}) b[k] = extra[k]; }
        function sub(x, y, w, h, extra) { rest.forEach(function (b, i) { put(b, x + (rest.length > 1 ? i * w / rest.length : 0), y, rest.length > 1 ? w / rest.length - 2 : w, h, extra); }); }
        function d(shape, x, y, w, h, fill, extra) { var b = { id: SL.uid(), deco: true, kind: "shape", shape: shape, x: x, y: y, w: w, h: h, fill: fill, html: "", fontSize: 18, rot: 0, opacity: 1 }; for (var k in extra || {}) b[k] = extra[k]; deco.push(b); }
        c.background = null;
        [title].concat(rest).forEach(function (b) { if (b) { b.color = null; b.align = null; b.valign = null; } });
        if (n === 0) { put(title, 8, 10, 84, 18, { align: "center" }); sub(12, 34, 76, 56, { align: "center" }); d("rect", 44, 29, 12, 1, ""); }
        if (n === 1) { d("rect", 0, 0, 100, 24, ""); put(title, 6, 4, 88, 16, { color: "#ffffff" }); sub(6, 30, 88, 62); }
        if (n === 2) { d("rect", 0, 0, 34, 100, ""); put(title, 4, 12, 26, 56, { color: "#ffffff", valign: "top" }); sub(40, 12, 54, 78); }
        if (n === 3) { d("rect", 6, 48, 14, 1.4, "var(--acc2)"); put(title, 6, 18, 88, 28, { valign: "bottom", fontSize: Math.max(title ? title.fontSize : 40, 52) }); sub(6, 54, 88, 38); }
        if (n === 4) { d("round", 5, 7, 90, 86, "#FFFFFF", { shadow: true }); put(title, 10, 12, 80, 16, { color: "#1F2238" }); sub(10, 30, 80, 58, { color: "#3B3F5C" }); }
        if (n === 5) { c.background = "linear-gradient(150deg,#1F2238 0%,#2B2F86 100%)"; put(title, 8, 10, 84, 18, { color: "#ffffff" }); sub(8, 32, 84, 58, { color: "#E3E5F2" }); d("rect", 8, 29, 10, 1, "var(--acc2)"); }
        c.boxes = deco.concat(c.boxes);
        return c;
    }
    on("designIdeas", function () {
        SL.stopEdit();
        var s = SL.slide(), box = document.getElementById("ideasList"), html = "";
        for (var n = 0; n < 6; n++) html += "<button type='button' data-idea='" + n + "'><div class='sl-thumb-box' style='aspect-ratio:" + SL.W() + "/" + SL.H + "'>" + SL.slideHtml(idea(s, n), "thumb") + "</div></button>";
        box.innerHTML = html; dlg("ideasDialog");
        requestAnimationFrame(function () { SL.scaleThumbs(box); });
    });
    document.getElementById("ideasList").addEventListener("click", function (e) {
        var b = e.target.closest("[data-idea]"); if (!b) return;
        SL.mark(); var c = idea(SL.slide(), +b.getAttribute("data-idea")); deck().slides[SL.cur] = c; close("ideasDialog"); SL.sel = []; SL.draw(); SL.changed();
    });

    // ------------------------------------------------------------ Shape Format: numbers, alt text
    on("boxW", function (v) { each(function (b) { b.w = Math.max(1, +v || b.w); }); });
    on("boxH", function (v) { each(function (b) { b.h = Math.max(1, +v || b.h); }); });
    on("boxRot", function (v) { each(function (b) { b.rot = (+v || 0) % 360; }); });
    on("altText", function () {
        var b = SL.box(); if (!b) { VK.toast("Select a picture, icon, chart or video first."); return; }
        SL.ask("Alt text", "Describe it for people who can't see it", b.alt || "", function (v) { SL.mark(); b.alt = v; SL.commit(); VK.toast("Alt text saved."); });
    });

    // ------------------------------------------------------------ side pane: Format and Comments (the Animation pane is in slides-show.js)
    var pane = document.getElementById("sidePane"), paneBody = document.getElementById("sideBody"), paneKind = null;
    SL.openPane = function (kind, title) {
        paneKind = kind; pane.hidden = false; document.getElementById("sideTitle").innerHTML = title;
        ["formatPane", "commentsPane", "animPane"].forEach(function (c) { setOn(c, null, c === kind); });
        SL.drawPane(); SL.fit();
    };
    SL.closePane = function () { paneKind = null; pane.hidden = true; ["formatPane", "commentsPane", "animPane"].forEach(function (c) { setOn(c, null, false); }); SL.fit(); };
    SL.paneKind = function () { return paneKind; };
    on("sideClose", SL.closePane);
    SL.panes = {};
    SL.drawPane = function () { if (paneKind && SL.panes[paneKind]) SL.panes[paneKind](paneBody); };
    SL.refreshers.push(function () { if (paneKind === "formatPane" || paneKind === "animPane") SL.drawPane(); });
    on("formatPane", function () { if (paneKind === "formatPane") SL.closePane(); else SL.openPane("formatPane", "<i class='fa fa-sliders'></i> Format"); });
    on("commentsPane", function () { if (paneKind === "commentsPane") SL.closePane(); else SL.openPane("commentsPane", "<i class='fa fa-comments-o'></i> Comments"); });
    function hexOf(c, dflt) { c = SL.resolve(c || ""); return /^#[0-9a-f]{6}$/i.test(c) ? c : dflt; }
    SL.panes.formatPane = function (el) {
        var b = SL.box();
        if (!b) { el.innerHTML = "<p class='vk-muted'>Select a box on the slide to change its size, colours and more.</p><div class='sl-fp-sec'><b>Slide</b>" + "<button type='button' class='vk-btn vk-btn-light' data-cmd='bgDialog'><i class='fa fa-paint-brush'></i> Format background</button></div>"; return; }
        var r = function (n) { return Math.round(n * 10) / 10; };
        var h = "<div class='sl-fp-sec'><b>Size and position</b><div class='sl-fp-grid'>" +
            "<label>Left<input type='number' step='0.5' data-f='x' value='" + r(b.x) + "'><em>%</em></label><label>Top<input type='number' step='0.5' data-f='y' value='" + r(b.y) + "'><em>%</em></label>" +
            "<label>Width<input type='number' step='0.5' data-f='w' value='" + r(b.w) + "'><em>%</em></label><label>Height<input type='number' step='0.5' data-f='h' value='" + r(b.h) + "'><em>%</em></label>" +
            "<label>Turn<input type='number' step='1' data-f='rot' value='" + (b.rot || 0) + "'><em>°</em></label><label>See-through<input type='range' min='0.1' max='1' step='0.05' data-f='opacity' value='" + (b.opacity || 1) + "'></label></div></div>";
        if (b.kind !== "audio" && b.kind !== "video") {
            h += "<div class='sl-fp-sec'><b>Fill and outline</b><div class='sl-fp-grid'>" +
                "<label>Fill<input type='color' data-f='fill' value='" + hexOf(b.fill || (b.kind === "shape" ? "var(--acc)" : ""), "#FFFFFF") + "'></label><label class='chk'><input type='checkbox' data-f='nofill'" + (!b.fill || b.fill === "none" ? (b.kind === "shape" && !b.fill ? "" : " checked") : "") + "> No fill</label>" +
                "<label>Outline<input type='color' data-f='line' value='" + hexOf(b.line, "#1F2238") + "'></label><label>Weight<input type='number' min='0' max='20' data-f='lineW' value='" + (b.line && b.line !== "none" ? (b.lineW || 2) : 0) + "'><em>px</em></label>" +
                "<label class='chk'><input type='checkbox' data-f='shadow'" + (b.shadow ? " checked" : "") + "> Shadow</label></div></div>";
        }
        if (textKinds.test(b.kind) || b.kind === "chart" || b.kind === "icon") {
            h += "<div class='sl-fp-sec'><b>Text</b><div class='sl-fp-grid'>" +
                "<label>Size<input type='number' min='6' max='200' data-f='fontSize' value='" + b.fontSize + "'><em>px</em></label><label>Colour<input type='color' data-f='color' value='" + hexOf(b.color, SL.theme().text) + "'></label>" +
                "<label>Spacing<input type='number' min='0.8' max='3' step='0.05' data-f='lineSpacing' value='" + (b.lineSpacing || 1.25) + "'></label></div></div>";
        }
        if (b.kind === "table") {
            h += "<div class='sl-fp-sec'><b>Table</b><div class='sl-fp-row'>" + ["acc", "dark", "light", "lines", "plain"].map(function (s) { return "<button type='button' class='vk-btn vk-btn-light" + ((b.tableStyle || "acc") === s ? " on" : "") + "' data-cmd='tableStyle' data-arg='" + s + "'>" + { acc: "Accent", dark: "Dark", light: "Light", lines: "Lines", plain: "Plain" }[s] + "</button>"; }).join("") + "</div>" +
                "<div class='sl-fp-row'><button type='button' class='vk-btn vk-btn-light' data-cmd='tableRow' data-arg='below'>+ Row</button><button type='button' class='vk-btn vk-btn-light' data-cmd='tableCol' data-arg='right'>+ Column</button><button type='button' class='vk-btn vk-btn-light' data-cmd='tableDelRow'>− Row</button><button type='button' class='vk-btn vk-btn-light' data-cmd='tableDelCol'>− Column</button></div></div>";
        }
        if (b.kind === "chart") h += "<div class='sl-fp-sec'><b>Chart</b><button type='button' class='vk-btn vk-btn-light' data-cmd='chartEdit'><i class='fa fa-table'></i> Edit data</button></div>";
        if (/image|icon|chart|video|audio|shape/.test(b.kind)) h += "<div class='sl-fp-sec'><b>Alt text</b><textarea data-f='alt' rows='2' placeholder='Describe it for people who can't see it'>" + esc(b.alt || "") + "</textarea></div>";
        h += "<div class='sl-fp-sec'><b>Link</b><input data-f='link' placeholder='https://… or #slide:3' value='" + esc(b.link || "") + "'></div>";
        el.innerHTML = h;
    };
    var fpSnap = null;
    paneBody.addEventListener("focusin", function (e) { if (e.target.hasAttribute("data-f")) fpSnap = SL.state(); });
    function fpApply(e, done) {
        var f = e.target.getAttribute("data-f"); if (!f || paneKind !== "formatPane") return;
        var b = SL.box(); if (!b) return;
        var v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
        if (!fpSnap) fpSnap = SL.state();
        if (/^(x|y|w|h|rot|opacity|fontSize|lineSpacing|lineW)$/.test(f)) { v = parseFloat(v); if (isNaN(v)) return; b[f] = v; if (f === "lineW" && v && (!b.line || b.line === "none")) b.line = "#1F2238"; if (f === "lineW" && !v) b.line = "none"; }
        else if (f === "nofill") b.fill = v ? "none" : (b.kind === "shape" ? "" : "#FFFFFF");
        else if (f === "fill") { b.fill = v; var nf = paneBody.querySelector('[data-f="nofill"]'); if (nf) nf.checked = false; }
        else if (f === "line") { b.line = v; if (!b.lineW) b.lineW = 2; }
        else b[f] = v;
        // redraw just this box, keeping the pane's focus
        var el = SL.boxEl(SL.sel[0]);
        if (el) { var tmp = document.createElement("div"); tmp.innerHTML = SL.boxHtml(b, SL.sel[0], "edit", SL.slide()); var n = tmp.firstChild; n.classList.add("on"); var hs = el.querySelector(".sl-handles"); if (hs) n.appendChild(hs); el.replaceWith(n); }
        if (done) { if (fpSnap && fpSnap !== SL.state()) SL.mark(fpSnap); fpSnap = null; SL.drawThumb(); SL.changed(); }
    }
    paneBody.addEventListener("input", function (e) { fpApply(e, false); });
    paneBody.addEventListener("change", function (e) { fpApply(e, true); });

    function when(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }); }
    SL.when = when;
    SL.panes.commentsPane = function (el) {
        var h = "<div class='sl-cnew'><textarea id='cNew' rows='2' placeholder='Add a comment on slide " + (SL.cur + 1) + "…'></textarea><button type='button' class='vk-btn' data-cmd='commentAdd'><i class='fa fa-paper-plane'></i> Post</button></div>";
        var any = false;
        deck().slides.forEach(function (s, si) {
            if (!s.comments.length) return; any = true;
            h += "<div class='sl-cgroup" + (si === SL.cur ? " cur" : "") + "'><a href='#' data-goslide='" + si + "'>Slide " + (si + 1) + "</a>" + s.comments.map(function (c, ci) {
                return "<div class='sl-comment" + (c.resolved ? " done" : "") + "'><header><b>" + esc(c.by || "Someone") + "</b><small>" + when(c.at) + "</small></header><p>" + esc(c.text) + "</p>" +
                    "<footer><button type='button' data-cres='" + si + "," + ci + "'>" + (c.resolved ? "Reopen" : "Resolve") + "</button><button type='button' data-cdel='" + si + "," + ci + "'>Delete</button></footer></div>";
            }).join("") + "</div>";
        });
        if (!any) h += "<p class='vk-muted'>No comments yet.</p>";
        el.innerHTML = h;
    };
    paneBody.addEventListener("click", function (e) {
        var g = e.target.closest("[data-goslide]"); if (g) { e.preventDefault(); SL.go(+g.getAttribute("data-goslide")); SL.drawPane(); return; }
        var r = e.target.closest("[data-cres]"), d = e.target.closest("[data-cdel]"), t = r || d; if (!t) return;
        var p = t.getAttribute(r ? "data-cres" : "data-cdel").split(","), s = deck().slides[+p[0]];
        SL.mark();
        if (r) s.comments[+p[1]].resolved = !s.comments[+p[1]].resolved; else s.comments.splice(+p[1], 1);
        SL.drawRail(); if (+p[0] === SL.cur) SL.drawStage(); SL.drawPane(); SL.changed();
    });
    on("comment", function () { SL.stopEdit(); SL.openPane("commentsPane", "<i class='fa fa-comments-o'></i> Comments"); setTimeout(function () { var t = document.getElementById("cNew"); if (t) t.focus(); }, 60); });
    on("commentAdd", function () {
        var t = document.getElementById("cNew"), v = t && t.value.trim(); if (!v) return;
        SL.mark(); SL.slide().comments.push({ text: v, by: VK.me || "", at: new Date().toISOString(), resolved: false });
        SL.drawStage(); SL.drawThumb(); SL.drawPane(); SL.changed();
    });
    on("commentNav", function (d) {
        var n = deck().slides.length, i = SL.cur;
        for (var k = 1; k <= n; k++) { var j = ((i + k * (+d)) % n + n) % n; if (deck().slides[j].comments.length) { SL.go(j); SL.openPane("commentsPane", "<i class='fa fa-comments-o'></i> Comments"); return; } }
        VK.toast("No comments in this deck.");
    });
    on("commentsDelete", function () { var s = SL.slide(); if (!s.comments.length) { VK.toast("No comments on this slide."); return; } SL.mark(); s.comments = []; SL.drawStage(); SL.drawThumb(); SL.drawPane(); SL.changed(); });

    // ------------------------------------------------------------ right-click menu
    var ctx = document.getElementById("ctxMenu");
    function mi(cmd, icon, text, arg, hint) { return "<button type='button' class='vk-rmi' data-cmd='" + cmd + "'" + (arg != null ? " data-arg='" + arg + "'" : "") + "><i class='fa fa-" + icon + " fa-fw'></i><span>" + text + "</span>" + (hint ? "<small>" + hint + "</small>" : "") + "</button>"; }
    function popAt(x, y, html) {
        ctx.innerHTML = html; ctx.hidden = false;
        var r = ctx.getBoundingClientRect();
        ctx.style.left = Math.min(x, window.innerWidth - r.width - 8) + "px"; ctx.style.top = Math.min(y, window.innerHeight - r.height - 8) + "px";
    }
    document.addEventListener("mousedown", function (e) { if (!ctx.hidden && !ctx.contains(e.target)) ctx.hidden = true; });
    ctx.addEventListener("click", function (e) { if (e.target.closest("[data-cmd]")) setTimeout(function () { ctx.hidden = true; }, 0); });
    SL.stage.addEventListener("contextmenu", function (e) {
        if (SL.editing() >= 0 && e.target.closest(".sl-txt") && (SL.box(SL.editing()) || {}).kind !== "table") return;
        e.preventDefault();
        var el = e.target.closest(".sl-box"), html = "";
        if (el) {
            var i = +el.getAttribute("data-i"); if (SL.sel.indexOf(i) < 0 && SL.editing() !== i) SL.select([i]);
            var b = SL.slide().boxes[i];
            html += mi("cut", "scissors", "Cut", null, "Ctrl+X") + mi("copy", "copy", "Copy", null, "Ctrl+C") + mi("paste", "clipboard", "Paste", null, "Ctrl+V") + mi("duplicateBoxes", "clone", "Duplicate", null, "Ctrl+D") + "<hr>";
            if (b.kind === "table") html += mi("tableRow", "plus", "Insert row below", "below") + mi("tableCol", "plus", "Insert column right", "right") + mi("tableDelRow", "minus", "Delete row") + mi("tableDelCol", "minus", "Delete column") + "<hr>";
            if (b.kind === "chart") html += mi("chartEdit", "table", "Edit chart data") + "<hr>";
            if (b.kind === "image" && b.canvas) html += mi("slCanvasOpen", "object-group", "Open in Ananta Canvas") + mi("slCanvas", "exchange", "Change the drawing…", "change") + "<hr>";
            else if (b.kind === "image") html += mi("addImage", "picture-o", "Change picture", "fill") + "<hr>";
            html += mi("order", "angle-double-up", "Bring to front", "front") + mi("order", "angle-double-down", "Send to back", "back") + "<hr>" +
                mi("link", "link", "Link…", null, "Ctrl+K") + mi("altText", "picture-o", "Alt text…") + mi("formatPane", "sliders", "Format…") + mi("comment", "comment-o", "New comment") + "<hr>" +
                mi("deleteBoxes", "trash-o", "Delete", null, "Del");
        } else {
            SL.stopEdit(); SL.select([]);
            html += mi("paste", "clipboard", "Paste", null, "Ctrl+V") + "<hr>" + mi("newSlide", "plus-square", "New slide", "content", "Ctrl+M") + mi("duplicate", "clone", "Duplicate slide") + mi("hideSlide", "eye-slash", SL.slide().hidden ? "Show slide" : "Hide slide") +
                "<hr>" + mi("bgDialog", "paint-brush", "Format background…") + mi("designIdeas", "magic", "Design ideas…") + mi("resetSlide", "refresh", "Reset slide") + mi("comment", "comment-o", "New comment");
        }
        popAt(e.clientX, e.clientY, html);
    });
    on("deleteBoxes", function () { SL.deleteBoxes(); });
    SL.rail.addEventListener("contextmenu", function (e) {
        var t = e.target.closest("[data-s]"); if (!t) return;
        e.preventDefault(); SL.go(+t.getAttribute("data-s")); SL.rail.focus();
        popAt(e.clientX, e.clientY, mi("newSlide", "plus-square", "New slide", "content", "Ctrl+M") + mi("duplicate", "clone", "Duplicate slide", null, "Ctrl+D") + mi("deleteSlide", "trash-o", "Delete slide", null, "Del") + "<hr>" +
            mi("moveSlideBy", "arrow-up", "Move up", -1) + mi("moveSlideBy", "arrow-down", "Move down", 1) + mi("hideSlide", "eye-slash", SL.slide().hidden ? "Show slide" : "Hide slide") + "<hr>" +
            mi("addSection", "bookmark-o", "Add section") + mi("present", "play", "Show from this slide", "current"));
    });
    SL.popAt = popAt; SL.mi = mi;

    // ------------------------------------------------------------ keeping the ribbon in step with the selection
    var fmtTab = document.querySelector('.vk-ribbon-tab[data-tab="shape-format"]');
    SL.refreshers.push(function () {
        var b = SL.box(SL.editing() >= 0 ? SL.editing() : null), editingNow = SL.editing() >= 0;
        // the Shape Format tab shows only while something is selected, like a contextual tab
        if (fmtTab) {
            var show = !!b;
            fmtTab.hidden = !show;
            if (!show && fmtTab.classList.contains("active")) { var home = document.querySelector('.vk-ribbon-tab[data-tab="home"]'); if (home) home.click(); }
        }
        var fs = document.querySelector('select[data-cmd="fontSize"]'), ff = document.querySelector('select[data-cmd="font"]');
        if (b) {
            if (fs) { if (![].some.call(fs.options, function (o) { return +o.value === b.fontSize; })) fs.add(new Option(b.fontSize, b.fontSize)); fs.value = String(b.fontSize); }
            if (ff) ff.value = b.font || SL.theme().font;
            set("numW", Math.round(b.w * 10) / 10); set("numH", Math.round(b.h * 10) / 10); set("numRot", b.rot || 0);
        }
        ["left", "center", "right", "justify"].forEach(function (a) { setOn("align", a, b && (b.align || "left") === a && textKinds.test(b.kind)); });
        var st = function (c) { try { return editingNow && document.queryCommandState(c); } catch (e) { return false; } };
        setOn("bold", null, st("bold")); setOn("italic", null, st("italic")); setOn("underline", null, st("underline")); setOn("strikeThrough", null, st("strikeThrough"));
        setOn("insertUnorderedList", null, st("insertUnorderedList")); setOn("insertOrderedList", null, st("insertOrderedList"));
        setOn("textShadow", null, b && b.tshadow);
        setOn("hideSlide", null, SL.slide().hidden);
        drawVariants();
        SL.info();
    });
    document.addEventListener("selectionchange", function () { if (SL.editing() >= 0) { clearTimeout(selT); selT = setTimeout(SL.refresh, 80); } });
    var selT;
    SL.onInit = function () { drawQuick(); SL.refresh(); };
    var _draw = SL.draw; SL.draw = function () { _draw(); drawQuick(); };
})();
