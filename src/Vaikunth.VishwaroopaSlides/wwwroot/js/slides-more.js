/* Vishwaroopa Slides · View (normal, outline, slide sorter, notes page; ruler, gridlines, guides, colour modes,
   dark mode), Review (spelling, word count, accessibility, read aloud, translate, versions), File (save, download,
   print, copies, versions, info) and Help. Starts the editor at the end. */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc, deck = function () { return SL.deck; }, setOn = SL.setOn;
    function plain(html) { var d = document.createElement("div"); d.innerHTML = html || ""; return (d.innerText || d.textContent || "").trim(); }
    SL.plain = plain;

    // ------------------------------------------------------------ views
    var view = "normal", outline = document.getElementById("outline"), sorter = document.getElementById("sorter"), notesPage = document.getElementById("notesPage"), wrap = document.getElementById("stageWrap");
    SL.setView = function (m) {
        SL.stopEdit(); view = m;
        SL.rail.hidden = m !== "normal";
        outline.hidden = m !== "outline";
        wrap.hidden = !(m === "normal" || m === "outline");
        sorter.hidden = m !== "sorter";
        notesPage.hidden = m !== "notes";
        ["normal", "outline", "sorter", "notes", "reading"].forEach(function (v) { setOn("view", v, v === m); });
        document.querySelectorAll('.sl-sb[data-cmd="view"]').forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-arg") === m); });
        if (m === "outline") drawOutline();
        if (m === "sorter") drawSorter();
        if (m === "notes") drawNotesPage();
        if (m === "normal") { SL.drawRail(); }
        SL.fit();
    };
    SL.onRail = function (justOne) { if (view === "sorter" && !justOne) drawSorter(); if (view === "outline" && !outlineTyping) drawOutline(); };
    SL.onGo = function () { if (view === "sorter") sorter.querySelectorAll(".sl-thumb").forEach(function (t) { t.classList.toggle("on", +t.getAttribute("data-s") === SL.cur); }); if (view === "outline") outline.querySelectorAll(".sl-ol-slide").forEach(function (t) { t.classList.toggle("on", +t.getAttribute("data-s") === SL.cur); }); };

    // outline: every slide's title and bullet points, typed straight in
    var outlineTyping = false;
    function drawOutline() {
        outline.innerHTML = deck().slides.map(function (s, i) {
            var t = s.boxes.filter(function (b) { return b.role === "title"; })[0], body = s.boxes.filter(function (b) { return /^(body|subtitle)$/.test(b.role); })[0];
            var items = [];
            if (body) { var d = document.createElement("div"); d.innerHTML = body.html; var lis = d.querySelectorAll("li"); if (lis.length) lis.forEach(function (li) { items.push(li.textContent); }); else if (d.textContent.trim()) d.innerText.split("\n").forEach(function (l) { if (l.trim()) items.push(l); }); }
            return "<div class='sl-ol-slide" + (i === SL.cur ? " on" : "") + "' data-s='" + i + "'><span class='sl-ol-no'>" + (i + 1) + "<i class='fa fa-square-o'></i></span><div class='sl-ol-text'>" +
                "<div class='sl-ol-title' contenteditable='" + (t ? "true" : "false") + "' data-ol='title' data-ph='" + (t ? "Title" : "(no title placeholder)") + "'>" + esc(t ? plain(t.html) : "") + "</div>" +
                (body ? "<ul class='sl-ol-body' contenteditable='true' data-ol='body'>" + (items.length ? items.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") : "<li><br></li>") + "</ul>" : "") + "</div></div>";
        }).join("");
    }
    outline.addEventListener("focusin", function (e) { var r = e.target.closest("[data-s]"); if (r && +r.getAttribute("data-s") !== SL.cur) SL.go(+r.getAttribute("data-s")); outlineTyping = true; olSnap = SL.state(); });
    var olSnap = null;
    outline.addEventListener("focusout", function () { outlineTyping = false; if (olSnap && olSnap !== SL.state()) { SL.mark(olSnap); SL.changed(); } olSnap = null; });
    outline.addEventListener("input", function (e) {
        var ed = e.target.closest("[data-ol]"), r = e.target.closest("[data-s]"); if (!ed || !r) return;
        var s = deck().slides[+r.getAttribute("data-s")];
        if (ed.getAttribute("data-ol") === "title") { var t = s.boxes.filter(function (b) { return b.role === "title"; })[0]; if (t) t.html = esc(ed.innerText.replace(/\n+/g, " ").trim()); }
        else {
            var body = s.boxes.filter(function (b) { return /^(body|subtitle)$/.test(b.role); })[0];
            if (body) { var items = Array.prototype.map.call(ed.querySelectorAll("li"), function (li) { return li.textContent.trim(); }).filter(Boolean); body.html = !items.length ? "" : body.role === "subtitle" ? esc(items.join(" ")) : "<ul>" + items.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>"; }
        }
        SL.drawStage(); SL.drawThumb(+r.getAttribute("data-s")); VK.changed(SL.content);
    });
    outline.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.closest('[data-ol="title"]')) { e.preventDefault(); var b = e.target.closest(".sl-ol-slide").querySelector(".sl-ol-body"); if (b) b.focus(); } });

    // slide sorter: big thumbnails to put in order
    function drawSorter() {
        sorter.innerHTML = deck().slides.map(function (s, i) {
            return (s.section ? "<div class='sl-sec wide'><i class='fa fa-caret-down'></i> " + esc(s.section) + "</div>" : "") + "<div class='sl-thumb" + (i === SL.cur ? " on" : "") + (s.hidden ? " hid" : "") + "' data-s='" + i + "' draggable='true' tabindex='0'><div class='sl-thumb-box' style='aspect-ratio:" + SL.W() + "/" + SL.H + "'>" + SL.slideHtml(s, "thumb", i + 1) + "</div><span class='sl-thumb-no'>" + (i + 1) + (s.transition && s.transition.type !== "none" ? " <i class='fa fa-star-o'></i>" : "") + (s.advanceAfter != null ? " <small>" + s.advanceAfter + "s</small>" : "") + "</span></div>";
        }).join("");
        SL.scaleThumbs(sorter);
    }
    sorter.addEventListener("click", function (e) { var t = e.target.closest("[data-s]"); if (!t) return; SL.cur = +t.getAttribute("data-s"); SL.onGo(); t.focus(); });
    sorter.addEventListener("dblclick", function (e) { var t = e.target.closest("[data-s]"); if (!t) return; SL.setView("normal"); SL.go(+t.getAttribute("data-s")); });
    var sFrom = -1;
    sorter.addEventListener("dragstart", function (e) { var t = e.target.closest("[data-s]"); if (t) { sFrom = +t.getAttribute("data-s"); try { e.dataTransfer.setData("text/plain", "slide"); } catch (x) { } } });
    sorter.addEventListener("dragover", function (e) { if (sFrom < 0) return; e.preventDefault(); sorter.querySelectorAll(".drop-before,.drop-after").forEach(function (x) { x.classList.remove("drop-before", "drop-after"); }); var t = e.target.closest("[data-s]"); if (t) { var r = t.getBoundingClientRect(); t.classList.add(e.clientX < r.left + r.width / 2 ? "drop-before" : "drop-after"); } });
    sorter.addEventListener("drop", function (e) { e.preventDefault(); var t = sorter.querySelector(".drop-before,.drop-after"); if (t && sFrom >= 0) SL.moveSlide(sFrom, +t.getAttribute("data-s") + (t.classList.contains("drop-after") ? 1 : 0)); sFrom = -1; });
    sorter.addEventListener("dragend", function () { sFrom = -1; });

    // notes page: each slide with its notes under it
    function drawNotesPage() {
        notesPage.innerHTML = deck().slides.map(function (s, i) {
            return "<div class='sl-np' data-s='" + i + "'><div class='sl-thumb-box' style='aspect-ratio:" + SL.W() + "/" + SL.H + "'>" + SL.slideHtml(s, "thumb", i + 1) + "</div><textarea data-np='" + i + "' placeholder='Click to add notes'>" + esc(s.notes || "") + "</textarea><small>" + (i + 1) + "</small></div>";
        }).join("");
        SL.scaleThumbs(notesPage);
        var cur = notesPage.querySelector('[data-s="' + SL.cur + '"]'); if (cur) cur.scrollIntoView({ block: "start" });
    }
    var npSnap = null;
    notesPage.addEventListener("focusin", function () { npSnap = SL.state(); });
    notesPage.addEventListener("input", function (e) { var i = e.target.getAttribute("data-np"); if (i == null) return; deck().slides[+i].notes = e.target.value; VK.changed(SL.content); });
    notesPage.addEventListener("focusout", function () { if (npSnap && npSnap !== SL.state()) { SL.mark(npSnap); SL.changed(); } npSnap = null; });

    // show / hide helpers on the stage
    var showRuler = false, showGrid = false, showGuides = false, notesOn = true;
    function rulers() {
        var r = document.getElementById("rulerH"); r.hidden = !showRuler;
        if (showRuler) {
            var st = SL.stage, k = SL.scale(), W = SL.W(), left = parseFloat(st.style.left) || 0, html = "";
            var inches = W / 96;
            for (var i = 0; i <= inches * 4; i++) { var x = left + i * 24 * k; html += "<i style='left:" + x + "px' class='" + (i % 4 === 0 ? "big" : "") + "'>" + (i % 4 === 0 ? "<b>" + (i / 4 - inches / 2) + "</b>" : "") + "</i>"; }
            r.innerHTML = html;
        }
        SL.stage.classList.toggle("sl-grid-on", showGrid); SL.stage.classList.toggle("sl-guides-on", showGuides);
        setOn("ruler", null, showRuler); setOn("gridlines", null, showGrid); setOn("guides", null, showGuides); setOn("notesToggle", null, notesOn);
        document.querySelectorAll('.sl-sb[data-cmd="notesToggle"]').forEach(function (b) { b.classList.toggle("on", notesOn); });
    }
    SL.onFit = function () { if (showRuler) rulers(); };
    on("ruler", function () { showRuler = !showRuler; rulers(); SL.fit(); });
    on("gridlines", function () { showGrid = !showGrid; rulers(); });
    on("guides", function () { showGuides = !showGuides; rulers(); });
    on("notesToggle", function () { notesOn = !notesOn; document.getElementById("notesBox").hidden = !notesOn; rulers(); SL.fit(); });
    on("zoomFit", function () { VK.setZoom(100); });
    on("zoomTo", function (z) { VK.setZoom(+z); });
    var colorMode = "color";
    on("colorMode", function (m) {
        colorMode = m; document.getElementById("work").classList.toggle("sl-gray", m === "gray"); document.getElementById("work").classList.toggle("sl-bw", m === "bw");
        ["color", "gray", "bw"].forEach(function (x) { setOn("colorMode", x, x === m); });
    });
    var dark = false;
    try { var sv = localStorage.getItem("vk-slides-dark"); dark = sv ? sv === "1" : localStorage.getItem("vk-theme") === "dark"; } catch (e) { }
    function applyDark() { document.body.classList.toggle("vk-dark", dark); document.documentElement.setAttribute("data-theme", dark ? "dark" : "light"); setOn("darkMode", null, dark); }
    on("darkMode", function () { dark = !dark; try { localStorage.setItem("vk-slides-dark", dark ? "1" : "0"); } catch (e) { } applyDark(); });
    on("focusMode", function () { document.body.classList.add("sl-focus"); SL.fit(); VK.toast("Full screen. Press Esc to bring the ribbon back.", "info"); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && document.body.classList.contains("sl-focus") && !document.querySelector("dialog[open]") && SL.editing() < 0 && !SL.showing()) { document.body.classList.remove("sl-focus"); SL.fit(); } });

    // ------------------------------------------------------------ Review
    on("spelling", function () {
        SL.spell = !SL.spell; setOn("spelling", null, SL.spell);
        var t = SL.editEl(); if (t) { t.spellcheck = SL.spell; t.blur(); t.focus(); }
        document.getElementById("notes").spellcheck = SL.spell;
        VK.toast(SL.spell ? "Words the browser doesn't know get a red line while you type. Right-click one for suggestions." : "Spelling marks are off.");
    });
    function words(t) { return (t.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length; }
    on("stats", function () {
        var w = 0, ch = 0, nw = 0, pics = 0, charts = 0, tables = 0, anims = 0, trs = 0, cm = 0, hid = 0;
        deck().slides.forEach(function (s) {
            if (s.hidden) hid++; if (s.transition && s.transition.type !== "none") trs++; cm += s.comments.length; nw += words(s.notes || "");
            s.boxes.forEach(function (b) { var t = plain(b.html); w += words(t); ch += t.length; if (b.kind === "image" && b.src) pics++; if (b.kind === "chart") charts++; if (b.kind === "table") tables++; if (b.anim) anims++; });
        });
        var row = function (k, v) { return "<dt>" + k + "</dt><dd>" + v + "</dd>"; };
        document.getElementById("statsInfo").innerHTML = row("Slides", deck().slides.length + (hid ? " (" + hid + " hidden)" : "")) + row("Words on slides", w) + row("Characters", ch) + row("Words in notes", nw) +
            row("Pictures", pics) + row("Charts", charts) + row("Tables", tables) + row("Animations", anims) + row("Slides with a transition", trs) + row("Comments", cm);
        SL.dlg("statsDialog");
    });
    function lum(hex) { hex = String(hex || "").replace("#", ""); if (hex.length !== 6) return null; var c = [0, 2, 4].map(function (i) { var v = parseInt(hex.substr(i, 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
    function contrast(a, b) { var x = lum(a), y = lum(b); if (x == null || y == null) return 21; return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
    on("a11y", function () {
        SL.stopEdit();
        var out = [], titles = {}, bg = "#" + SL.theme().hex;
        deck().slides.forEach(function (s, si) {
            var t = SL.slideTitle(s);
            if (t === "(no title)") out.push([si, -1, "heading", "Slide " + (si + 1) + " has no title. Titles help people find their way.", "Go"]);
            else { if (titles[t]) out.push([si, -1, "clone", "Slides " + (titles[t]) + " and " + (si + 1) + " have the same title.", "Go"]); titles[t] = titles[t] || si + 1; }
            s.boxes.forEach(function (b, bi) {
                if (/image|icon|chart|video/.test(b.kind) && (b.kind !== "image" || b.src) && !(b.alt || "").trim()) out.push([si, bi, "picture-o", "A " + ({ image: "picture", icon: "icon", chart: "chart", video: "video" }[b.kind]) + " on slide " + (si + 1) + " has no alt text.", "Add alt text"]);
                if (plain(b.html) && b.fontSize < 14) out.push([si, bi, "text-height", "Small text (" + b.fontSize + " px) on slide " + (si + 1) + " is hard to read from the back of a room.", "Go"]);
                if (b.color && /^#[0-9a-f]{6}$/i.test(b.color) && (!b.fill || b.fill === "none") && b.kind === "text" && !s.background && contrast(b.color, bg) < 3) out.push([si, bi, "adjust", "Text on slide " + (si + 1) + " doesn't stand out from the background.", "Go"]);
                if (b.kind === "table" && !/<th/i.test(b.html)) out.push([si, bi, "table", "A table on slide " + (si + 1) + " has no heading row.", "Go"]);
            });
        });
        document.getElementById("a11yDialog").querySelector("h3").textContent = "Accessibility";
        document.getElementById("a11yList").innerHTML = out.length ? out.map(function (o) {
            return "<div class='vk-a11y-row'><i class='fa fa-" + o[2] + "'></i><span>" + esc(o[3]) + "</span><button type='button' class='vk-btn vk-btn-light' data-a11y='" + o[0] + "," + o[1] + "," + (o[4] === "Add alt text" ? "alt" : "go") + "'>" + o[4] + "</button></div>";
        }).join("") : "<div class='vk-a11y-ok'><i class='fa fa-check-circle'></i>No problems found. Everyone should be able to follow these slides.</div>";
        SL.dlg("a11yDialog");
    });
    document.getElementById("a11yList").addEventListener("click", function (e) {
        var b = e.target.closest("[data-a11y]"); if (!b) return;
        var p = b.getAttribute("data-a11y").split(","); SL.close("a11yDialog"); SL.setView("normal"); SL.go(+p[0]);
        if (+p[1] >= 0) SL.select([+p[1]]);
        if (p[2] === "alt") VK.handlers.altText();
    });
    var speaking = false;
    on("readAloud", function () {
        if (!window.speechSynthesis) { VK.toast("This browser can't read aloud."); return; }
        if (speaking) { speechSynthesis.cancel(); speaking = false; setOn("readAloud", null, false); return; }
        var b = SL.box(), text = b ? plain(b.html) : SL.slide().boxes.map(function (x) { return plain(x.html); }).filter(Boolean).join(". ");
        if (!text) { VK.toast("There are no words on this slide to read."); return; }
        var u = new SpeechSynthesisUtterance(text); u.onend = function () { speaking = false; setOn("readAloud", null, false); };
        speaking = true; setOn("readAloud", null, true); speechSynthesis.speak(u);
    });
    on("translate", function () {
        var t = SL.slide().boxes.map(function (b) { return plain(b.html); }).filter(Boolean).join("\n");
        if (!t) { VK.toast("There are no words on this slide to translate."); return; }
        window.open("https://translate.google.com/?sl=auto&tl=hi&op=translate&text=" + encodeURIComponent(t.slice(0, 4500)), "_blank", "noopener");
    });
    on("versionsOpen", function () { VK.handlers.fileMenu(); bs("versions"); });

    // ------------------------------------------------------------ File (backstage)
    function bs(panel) {
        document.querySelectorAll("#slFileDialog [data-bs]").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-bs") === panel); });
        document.querySelectorAll("#slFileDialog [data-bs-panel]").forEach(function (p) { p.hidden = p.getAttribute("data-bs-panel") !== panel; });
        if (panel === "versions") versions();
        if (panel === "info") info();
    }
    document.querySelector("#slFileDialog .vk-bs-nav").addEventListener("click", function (e) { var b = e.target.closest("[data-bs]"); if (b) bs(b.getAttribute("data-bs")); });
    on("fileMenu", function () { SL.stopEdit(); document.getElementById("bsTitle").textContent = document.getElementById("docTitle").value || "Untitled"; bs("home"); SL.dlg("slFileDialog"); });
    on("fileSave", function () {
        SL.stopEdit(); SL.snapshot(true);
        var p = VK.save(SL.content());
        if (p) p.then(function (res) { if (res && res.ok) { SL.close("slFileDialog"); VK.toast("Saved on the server at " + res.savedAt + ".", "success"); } else VK.toast((res && res.error) || "Not saved. Check your connection and try again.", "error"); });
    });
    VK.exportLocal = function (fileName, opts) {
        SL.stopEdit();
        // the PowerPoint writer (PptxGenJS, MIT) loads only when someone downloads
        return VK.loadScript("/_content/Vaikunth.VishwaroopaSlides/lib/pptxgenjs/pptxgen.bundle.js")
            .then(function () { return VK.loadScript("/_content/Vaikunth.VishwaroopaSlides/js/slides-export.js"); })
            .then(function () { return VKPptx.build(deck(), fileName, opts); });
    };
    var fileExport = VK.handlers.fileExport;
    on("fileExport", function (a, b) { SL.close("slFileDialog"); fileExport(a, b); });
    function token() { var t = document.querySelector('input[name="__RequestVerificationToken"]'); return t ? t.value : ""; }
    on("makeCopy", function () {
        var title = "Copy of " + (document.getElementById("docTitle").value || "Untitled"), o = JSON.parse(SL.content()); o.versions = [];
        fetch("/slides/editor/save", { method: "POST", headers: { "Content-Type": "application/json", "RequestVerificationToken": token() }, body: JSON.stringify({ documentId: null, title: title, content: JSON.stringify(o) }) })
            .then(function (r) { return r.json(); })
            .then(function (res) { if (!res.ok) { VK.toast(res.error || "The copy couldn't be made.", "error"); return; } SL.close("slFileDialog"); VK.toast(title + " is ready. It opens in a new tab.", "success"); window.open("/slides/editor?id=" + res.id, "_blank"); })
            .catch(function () { VK.toast("The copy couldn't be made. Check your connection.", "error"); });
    });
    on("rename", function () { SL.close("slFileDialog"); var t = document.getElementById("docTitle"); setTimeout(function () { t.focus(); t.select(); }, 120); });
    document.getElementById("docTitle").addEventListener("change", function () { VK.save(SL.content()); });
    on("deleteFile", function () {
        var title = document.getElementById("docTitle").value || "this file";
        SL.close("slFileDialog");
        SL.confirm("Delete " + title + "?", "It leaves your Recent files. Your admin can still bring it back.", "Delete", function () {
            var fd = new FormData(); fd.append("documentId", VK.docId); fd.append("title", title); fd.append("__RequestVerificationToken", token());
            fetch("/files/delete", { method: "POST", body: fd, headers: { "X-Requested-With": "XMLHttpRequest" }, credentials: "same-origin" })
                .then(function (r) { return r.json(); })
                .then(function (res) { VK.toast(res.message || (res.ok ? "Deleted." : "Not deleted."), res.ok ? "success" : "error"); if (res.ok) setTimeout(function () { location.href = "/"; }, 900); })
                .catch(function () { VK.toast("Not deleted. Check your connection.", "error"); });
        }, true);
    });
    function whenLong(iso) { var d = new Date(String(iso || "").replace(/Z+$/, "Z")); return isNaN(d) ? "" : d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }); }
    function versions() {
        var box = document.getElementById("versionList"), vs = deck().versions;
        if (!vs.length) { box.innerHTML = "<p class='vk-muted'>No earlier versions yet. Press Save now to keep one.</p>"; return; }
        box.innerHTML = vs.map(function (v, i) {
            var n = 0; try { n = JSON.parse(v.slides).length; } catch (e) { }
            return "<div class='vk-version'><i class='fa fa-clock-o'></i><span><b>" + esc(whenLong(v.at)) + "</b><small>" + esc(v.by || "") + " · " + n + " slides</small></span><button type='button' class='vk-btn vk-btn-light' data-restore='" + i + "'><i class='fa fa-undo'></i> Restore</button></div>";
        }).join("");
    }
    document.getElementById("versionList").addEventListener("click", function (e) {
        var b = e.target.closest("[data-restore]"); if (!b) return;
        var v = deck().versions[+b.getAttribute("data-restore")]; if (!v) return;
        SL.close("slFileDialog");
        SL.confirm("Go back to this version?", "The slides as they are now are kept in Versions first, so you can come back to them.", "Restore", function () {
            SL.snapshot(true); SL.mark();
            deck().slides = JSON.parse(v.slides).map(SL.norm1); SL.cur = 0; SL.sel = []; SL.draw(); SL.changed();
            VK.toast("Restored the version from " + whenLong(v.at) + ".", "success");
        });
    });
    function info() {
        var el = document.getElementById("fileInfo"), size = new Blob([SL.content()]).size;
        var row = function (k, v) { return "<dt>" + k + "</dt><dd>" + esc(v) + "</dd>"; };
        el.innerHTML = row("Owner", el.dataset.owner) + row("Created", whenLong(el.dataset.created)) + row("Last changed", whenLong(el.dataset.modified)) +
            row("Size", size > 1048576 ? (size / 1048576).toFixed(1) + " MB" : Math.ceil(size / 1024) + " KB") + row("Slides", deck().slides.length) + row("Slide size", deck().size === "4:3" ? "Standard (4:3)" : "Widescreen (16:9)") +
            row("Theme", SL.theme().name) + row("Versions kept", deck().versions.length);
    }
    function baseName() { return (document.getElementById("docTitle").value || "Untitled").replace(/[\\/:*?"<>|]+/g, " ").trim() || "Untitled"; }
    on("exportOutline", function () {
        var out = [];
        deck().slides.forEach(function (s, i) {
            out.push((i + 1) + ". " + SL.slideTitle(s));
            s.boxes.forEach(function (b) { if (b.role === "title") return; var t = plain(b.html); if (t) t.split("\n").forEach(function (l) { if (l.trim()) out.push("   • " + l.trim()); }); });
            if (s.notes) out.push("   Notes: " + s.notes.replace(/\n/g, " "));
            out.push("");
        });
        VK.download(new Blob(["﻿" + out.join("\r\n")], { type: "text/plain;charset=utf-8" }), baseName() + ".txt");
        SL.close("slFileDialog");
    });
    function cssText() {
        var parts = [];
        Array.prototype.forEach.call(document.styleSheets, function (sh) { try { Array.prototype.forEach.call(sh.cssRules, function (r) { if (/sl-|vk-dark|fa-|\.fa/.test(r.cssText) && !/@font-face/.test(r.cssText)) parts.push(r.cssText); }); } catch (e) { } });
        return parts.join("\n");
    }
    on("exportHtml", function () {
        var W = SL.W(), H = SL.H, slides = deck().slides.filter(function (s) { return !s.hidden; }).map(function (s) { return "<section class='pg'>" + SL.slideHtml(s, "show", deck().slides.indexOf(s) + 1) + "</section>"; }).join("");
        var html = "<!DOCTYPE html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>" + esc(baseName()) + "</title>" +
            "<link rel='stylesheet' href='https://cdnjs.cloudflare.com/ajax/libs/font-awesome/4.7.0/css/font-awesome.min.css'><style>" + cssText() +
            "html,body{margin:0;height:100%;background:#111;overflow:hidden;font-family:Inter,Segoe UI,sans-serif}.pg{position:fixed;inset:0;display:none;align-items:center;justify-content:center}.pg.on{display:flex}.pg>.sl-slide{flex:none;transform-origin:center}.nav{position:fixed;bottom:10px;left:50%;transform:translateX(-50%);color:#aaa;font:12px sans-serif}</style></head><body>" + slides +
            "<div class='nav'><span id='n'></span> · ← → or click</div><script>var p=document.querySelectorAll('.pg'),i=0;function fit(){var k=Math.min(innerWidth/" + W + ",innerHeight/" + H + ");p.forEach(function(x){x.firstChild.style.transform='scale('+k+')'})}function go(n){i=Math.max(0,Math.min(p.length-1,n));p.forEach(function(x,j){x.classList.toggle('on',j===i)});document.getElementById('n').textContent=(i+1)+' / '+p.length}addEventListener('resize',fit);addEventListener('keydown',function(e){if(/Right|Down| |PageDown|Enter/.test(e.key))go(i+1);if(/Left|Up|PageUp|Backspace/.test(e.key))go(i-1)});addEventListener('click',function(e){if(!e.target.closest('iframe,video,audio,a'))go(i+1)});fit();go(0)<\/script></body></html>";
        VK.download(new Blob([html], { type: "text/html" }), baseName() + ".html");
        SL.close("slFileDialog");
    });
    /** Draws a slide into a canvas (through an SVG picture of its HTML). */
    SL.slideCanvas = function (s, scale) {
        var W = SL.W(), H = SL.H, k = scale || 2, holder = document.createElement("div");
        holder.innerHTML = SL.slideHtml(s, "thumb", deck().slides.indexOf(s) + 1);
        var xhtml = new XMLSerializer().serializeToString(holder.firstChild);
        var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='" + W * k + "' height='" + H * k + "'><foreignObject x='0' y='0' width='" + W + "' height='" + H + "' transform='scale(" + k + ")'><div xmlns='http://www.w3.org/1999/xhtml'><style>" + cssText().replace(/<\//g, "<\\/") + "</style>" + xhtml + "</div></foreignObject></svg>";
        return new Promise(function (ok, fail) {
            var img = new Image();
            img.onload = function () { var c = document.createElement("canvas"); c.width = W * k; c.height = H * k; var g = c.getContext("2d"); g.drawImage(img, 0, 0); ok(c); };
            img.onerror = fail;
            img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
        });
    };
    on("exportPng", function () {
        SL.stopEdit();
        SL.slideCanvas(SL.slide(), 2).then(function (c) { c.toBlob(function (b) { VK.download(b, baseName() + " - slide " + (SL.cur + 1) + ".png"); SL.close("slFileDialog"); }, "image/png"); })
            .catch(function () { VK.toast("Couldn't make the picture in this browser.", "error"); });
    });
    on("print", function () {
        SL.stopEdit(); SL.close("slFileDialog");
        var W = SL.W(), H = SL.H, k = Math.min(1000 / W, 680 / H), pa = document.getElementById("printArea");
        pa.innerHTML = deck().slides.filter(function (s) { return !s.hidden; }).map(function (s) { return "<div class='sl-print-page'><div class='sl-print-slide' style='width:" + W * k + "px;height:" + H * k + "px'>" + SL.slideHtml(s, "thumb", deck().slides.indexOf(s) + 1) + "</div></div>"; }).join("");
        pa.querySelectorAll(".sl-print-slide > .sl-slide").forEach(function (sl) { sl.style.transform = "scale(" + k + ")"; });
        document.body.classList.add("sl-printing");
        setTimeout(function () { window.print(); }, 150);
    });
    window.addEventListener("afterprint", function () { document.body.classList.remove("sl-printing"); document.getElementById("printArea").innerHTML = ""; });

    // ------------------------------------------------------------ Help
    on("shortcuts", function () { SL.dlg("shortcutDialog"); });
    on("about", function () { var d = document.getElementById("aboutDialog"); if (d && !d.open) d.showModal(); });
    on("tips", function () {
        var tips = [["mouse-pointer", "Click a box to select it, click again to type. Drag to move; drag the corners to resize, the round handle to turn."],
            ["magnet", "Boxes snap to the slide's middle and to each other. Hold Alt while dragging to place freely."],
            ["keyboard-o", "Select a box and just start typing to replace its words."],
            ["magic", "Design ideas (Design tab) restyles a slide in one click."],
            ["star-o", "Animations play in the order shown in the Animation pane. 'With previous' and 'After previous' play without a click."],
            ["desktop", "Presenter view shows your notes, the next slide and a timer."],
            ["file-powerpoint-o", "File, Download gives a PowerPoint file with your transitions, animations, notes, charts and tables."]];
        document.getElementById("a11yDialog").querySelector("h3").textContent = "Tips";
        document.getElementById("a11yList").innerHTML = tips.map(function (t) { return "<div class='vk-a11y-row tip'><i class='fa fa-" + t[0] + "'></i><span>" + t[1] + "</span></div>"; }).join("");
        SL.dlg("a11yDialog");
    });

    // ------------------------------------------------------------ start
    applyDark();
    rulers();
    SL.init();
    SL.setView("normal");
    window.VKSlides = { deck: deck(), select: function (s, b) { SL.go(s); if (b != null) SL.select([b]); } };
})();
