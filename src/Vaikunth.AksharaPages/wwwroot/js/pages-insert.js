/* Akshara Pages · Insert and References: tables, pictures, drawings, shapes, links, contents, bookmarks, video,
   equations, symbols, dates, footnotes, endnotes, sources, citations, bibliography and captions. Uses window.PG. */
(function () {
    "use strict";
    var PG = window.PG, page = PG.page, doc = PG.doc, changed = PG.changed;

    // ---------------------------------------------------------------- tables
    var grid = document.getElementById("tableGrid"), gridLabel = document.getElementById("tableGridLabel");
    (function () {
        var h = "";
        for (var r = 1; r <= 8; r++) for (var c = 1; c <= 10; c++) h += '<button type="button" data-cmd="tableGrid" data-arg="' + r + "x" + c + '" data-r="' + r + '" data-c="' + c + '"></button>';
        grid.innerHTML = h;
    })();
    grid.addEventListener("mouseover", function (e) {
        var b = e.target.closest("[data-r]"); if (!b) return;
        var R = +b.dataset.r, C = +b.dataset.c;
        grid.querySelectorAll("[data-r]").forEach(function (x) { x.classList.toggle("on", +x.dataset.r <= R && +x.dataset.c <= C); });
        gridLabel.textContent = C + " × " + R + " table";
    });
    function tableHtml(rows, cols) {
        var html = '<table class="pg-table"><thead><tr>';
        for (var c = 0; c < cols; c++) html += "<th>Heading " + (c + 1) + "</th>";
        html += "</tr></thead><tbody>";
        for (var r = 1; r < rows; r++) { html += "<tr>"; for (c = 0; c < cols; c++) html += "<td><br></td>"; html += "</tr>"; }
        return html + "</tbody></table><p><br></p>";
    }
    VK.on("tableGrid", function (rc) { var p = rc.split("x"); PG.insertHTML(tableHtml(Math.max(2, +p[0]), +p[1])); });
    VK.on("insertTable", function () { PG.keep(); PG.dialog("tableDialog"); });
    VK.on("insertTableOk", function () {
        var rows = Math.max(1, Math.min(60, +PG.val("tblRows") || 3)), cols = Math.max(1, Math.min(12, +PG.val("tblCols") || 3));
        PG.close("tableDialog");
        PG.insertHTML(tableHtml(rows, cols));
    });
    function cell() { var r = PG.range(), el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement; return el && el.closest("td,th"); }
    function needCell() { var c = cell(); if (!c) VK.toast("Put the cursor in a table first.", "info"); return c; }
    VK.on("tableRow", function (where) {
        var c = needCell(); if (!c) return;
        var tr = c.parentElement, n = tr.cloneNode(true);
        n.querySelectorAll("th,td").forEach(function (x) { var td = document.createElement("td"); td.innerHTML = "<br>"; x.replaceWith(td); });
        if (where === "above" && tr.parentElement.tagName !== "THEAD") tr.before(n); else if (tr.parentElement.tagName === "THEAD") { var tb = tr.closest("table").tBodies[0]; tb.insertBefore(n, tb.firstChild); } else tr.after(n);
        changed();
    });
    VK.on("tableCol", function (where) {
        var c = needCell(); if (!c) return;
        var idx = c.cellIndex, table = c.closest("table");
        Array.prototype.forEach.call(table.rows, function (row) {
            var ref = row.cells[idx]; if (!ref) return;
            var n = document.createElement(ref.tagName); n.innerHTML = ref.tagName === "TH" ? "Heading" : "<br>";
            if (where === "left") ref.before(n); else ref.after(n);
        });
        changed();
    });
    VK.on("tableDelete", function (what) {
        var c = needCell(); if (!c) return;
        var table = c.closest("table");
        if (what === "table") table.remove();
        else if (what === "row") { var tr = c.parentElement; if (table.rows.length > 1) tr.remove(); else table.remove(); }
        else { var idx = c.cellIndex; Array.prototype.forEach.call(table.rows, function (row) { if (row.cells[idx]) row.cells[idx].remove(); }); if (!table.rows[0].cells.length) table.remove(); }
        changed();
    });
    VK.on("tableStyle", function (s) { var c = needCell(); if (!c) return; var t = c.closest("table"); t.classList.toggle("pg-banded", s === "banded"); changed(); });

    // ---------------------------------------------------------------- pictures, drawings, shapes
    VK.on("insertImage", function () {
        var input = document.createElement("input");
        input.type = "file"; input.accept = "image/*";
        PG.keep();
        input.onchange = function () {
            var f = input.files[0]; if (!f) return;
            if (f.size > 8 * 1024 * 1024) { VK.toast("Pick a picture under 8 MB.", "warning"); return; }
            var reader = new FileReader();
            reader.onload = function () { PG.insertHTML('<img src="' + reader.result + '" alt="' + PG.esc(f.name.replace(/\.[^.]+$/, "")) + '" style="width:60%">'); };
            reader.readAsDataURL(f);
        };
        input.click();
    });
    var canvas = document.getElementById("drawCanvas"), ctx = canvas.getContext("2d"), pen = "#1F2238", erasing = false, drawn = false;
    function clearCanvas() { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); drawn = false; }
    clearCanvas();
    document.querySelectorAll("[data-pen]").forEach(function (b) { b.addEventListener("click", function () { pen = b.getAttribute("data-pen"); erasing = false; document.querySelectorAll("[data-pen]").forEach(function (x) { x.classList.toggle("on", x === b); }); document.getElementById("penEraser").classList.remove("on"); }); });
    document.getElementById("penEraser").addEventListener("click", function () { erasing = !erasing; this.classList.toggle("on", erasing); });
    document.getElementById("penClear").addEventListener("click", clearCanvas);
    var last = null;
    function pt(e) { var r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height }; }
    canvas.addEventListener("pointerdown", function (e) { canvas.setPointerCapture(e.pointerId); last = pt(e); });
    canvas.addEventListener("pointermove", function (e) {
        if (!last) return;
        var p = pt(e), w = +document.getElementById("penSize").value * (e.pressure && e.pointerType === "pen" ? 0.5 + e.pressure : 1);
        ctx.strokeStyle = erasing ? "#fff" : pen; ctx.lineWidth = erasing ? w * 3 : w; ctx.lineCap = ctx.lineJoin = "round";
        ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
        last = p; drawn = true;
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) { canvas.addEventListener(t, function () { last = null; }); });
    VK.on("drawing", function () { PG.keep(); clearCanvas(); PG.dialog("drawDialog"); });
    VK.on("drawingOk", function () {
        PG.close("drawDialog");
        if (!drawn) return;
        PG.insertHTML('<img src="' + canvas.toDataURL("image/png") + '" alt="Drawing" style="width:70%">');
    });
    /** A shape is drawn on a canvas and put in as a picture, so it prints and goes to Word as it looks. */
    VK.on("shape", function (kind) {
        var c = document.createElement("canvas"); c.width = 360; c.height = 220;
        var g = c.getContext("2d"), grad = g.createLinearGradient(0, 0, 360, 220);
        grad.addColorStop(0, "#3F45B5"); grad.addColorStop(1, "#14A3A0");
        g.fillStyle = grad; g.strokeStyle = "#1E2060"; g.lineWidth = 4;
        g.beginPath();
        if (kind === "rect") g.rect(20, 30, 320, 160);
        else if (kind === "round") { if (g.roundRect) g.roundRect(20, 30, 320, 160, 34); else g.rect(20, 30, 320, 160); }
        else if (kind === "circle") g.ellipse(180, 110, 150, 90, 0, 0, Math.PI * 2);
        else if (kind === "arrow") { g.moveTo(20, 80); g.lineTo(220, 80); g.lineTo(220, 30); g.lineTo(340, 110); g.lineTo(220, 190); g.lineTo(220, 140); g.lineTo(20, 140); g.closePath(); }
        else if (kind === "star") { for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 42 : 100; g.lineTo(180 + r * Math.cos(a), 112 + r * Math.sin(a)); } g.closePath(); }
        else { if (g.roundRect) g.roundRect(20, 20, 320, 140, 24); else g.rect(20, 20, 320, 140); g.moveTo(90, 160); g.lineTo(70, 205); g.lineTo(140, 160); }
        g.fill(); g.stroke();
        PG.keep();
        PG.insertHTML('<img src="' + c.toDataURL("image/png") + '" alt="' + kind + ' shape" style="width:30%">');
    });

    // ---------------------------------------------------------------- links and bookmarks
    function bookmarks() { return Array.prototype.map.call(page.querySelectorAll(".pg-bm[id]"), function (b) { return { id: b.id, name: b.getAttribute("data-bm") || b.id }; }); }
    VK.on("insertLink", function () {
        PG.keep();
        var r = PG.range(), el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement, a = el && el.closest("a");
        PG.set("linkText", a ? a.textContent : "");
        PG.set("linkUrl", a ? a.getAttribute("href") : "");
        document.getElementById("linkBookmarks").innerHTML = bookmarks().concat(Array.prototype.map.call(page.querySelectorAll("h1[id],h2[id],h3[id]"), function (h) { return { id: h.id, name: h.textContent }; }))
            .map(function (b) { return '<button type="button" data-href="#' + PG.esc(b.id) + '"><i class="fa fa-bookmark-o"></i> ' + PG.esc(b.name.slice(0, 40)) + "</button>"; }).join("");
        PG.dialog("linkDialog");
        setTimeout(function () { document.getElementById("linkUrl").focus(); }, 60);
    });
    document.getElementById("linkBookmarks").addEventListener("click", function (e) { var b = e.target.closest("[data-href]"); if (b) PG.set("linkUrl", b.getAttribute("data-href")); });
    VK.on("insertLinkOk", function () {
        var url = PG.val("linkUrl"), text = PG.val("linkText");
        if (!/^(https?:\/\/|mailto:|tel:|#)/i.test(url)) { if (/^[\w.-]+\.[a-z]{2,}/i.test(url)) url = "https://" + url; else { VK.toast("Links start with https://, mailto: or # (a bookmark).", "warning"); return; } }
        PG.close("linkDialog");
        PG.restore();
        var r = PG.range(), ext = /^#/.test(url) ? "" : ' target="_blank" rel="noopener"';
        if (r.collapsed || text) document.execCommand("insertHTML", false, '<a href="' + PG.esc(url) + '"' + ext + ">" + PG.esc(text || url) + "</a>");
        else { document.execCommand("createLink", false, url); if (ext) page.querySelectorAll('a[href="' + CSS.escape(url) + '"]').forEach(function (a) { a.target = "_blank"; a.rel = "noopener"; }); }
        changed();
    });
    VK.on("removeLink", function () { PG.exec("unlink"); });
    page.addEventListener("click", function (e) {
        var a = e.target.closest("a[href]");
        if (!a || !(e.ctrlKey || e.metaKey || PG.view === "read" || PG.locked())) return;
        e.preventDefault();
        var h = a.getAttribute("href");
        if (h.charAt(0) === "#") PG.goto(document.getElementById(h.slice(1)));
        else window.open(h, "_blank", "noopener");
    });
    VK.on("bookmarkAdd", function () {
        PG.ask("Bookmark", "Name (letters and numbers)", "", function (name) {
            name = name.replace(/[^\p{L}\p{N}_-]+/gu, "_").slice(0, 40);
            if (!name) return;
            var id = "bm-" + name;
            if (document.getElementById(id)) { VK.toast("There is already a bookmark called " + name + ".", "warning"); return; }
            PG.insertNodes('<span class="pg-bm" id="' + id + '" data-bm="' + PG.esc(name) + '" contenteditable="false">​</span>');
            changed();
            VK.toast("Bookmark " + name + " added. Link to it with Insert, Link.", "success");
        });
    });
    VK.onMenuOpen = function (wrap) {
        if (wrap.id === "bookmarkMenu") {
            var bm = bookmarks();
            document.getElementById("bookmarkList").innerHTML = bm.length ? bm.map(function (b) { return '<button type="button" class="vk-rmi" data-cmd="bookmarkGo" data-arg="' + PG.esc(b.id) + '"><i class="fa fa-bookmark fa-fw"></i><span>' + PG.esc(b.name) + "</span></button>"; }).join("") : '<p class="pg-menu-empty">No bookmarks yet.</p>';
        }
        if (wrap.id === "citeMenu") sourceMenu();
        if (wrap.id === "dateMenu") wrap.querySelectorAll("[data-cmd=insertDate]").forEach(function (b) { b.querySelector("span").textContent = dateText(b.getAttribute("data-arg")); });
    };
    VK.on("bookmarkGo", function (id) { PG.goto(document.getElementById(id)); });

    // ---------------------------------------------------------------- contents
    function tocHtml() {
        var heads = Array.prototype.filter.call(page.querySelectorAll("h1,h2,h3"), function (h) { return !h.closest(".pg-toc,.pg-notes,.pg-biblio") && h.textContent.trim(); });
        var items = heads.map(function (h) {
            if (!h.id) h.id = PG.uid("h-");
            var lvl = h.classList.contains("pg-title") ? 0 : +h.tagName.charAt(1);
            return '<li class="pg-toc-' + lvl + '"><a href="#' + h.id + '">' + PG.esc(h.textContent.trim()) + "</a></li>";
        }).join("");
        return '<div class="pg-toc-head">Contents</div><ol>' + (items || '<li class="pg-toc-1">Add headings (Home, Styles), then Update contents.</li>') + "</ol>";
    }
    VK.on("tocInsert", function () {
        if (page.querySelector(".pg-toc")) { VK.handlers.tocUpdate(); return; }
        PG.insertHTML('<nav class="pg-toc" contenteditable="false">' + tocHtml() + "</nav><p><br></p>");
    });
    VK.on("tocUpdate", function () {
        var t = page.querySelectorAll(".pg-toc");
        if (!t.length) { VK.toast("There are no contents yet. Use Insert contents.", "info"); return; }
        t.forEach(function (n) { n.innerHTML = tocHtml(); });
        changed(); VK.toast("Contents updated.", "success");
    });
    VK.on("tocRemove", function () { page.querySelectorAll(".pg-toc").forEach(function (n) { n.remove(); }); changed(); });
    page.addEventListener("click", function (e) {
        var a = e.target.closest(".pg-toc a, .pg-fn a, .pg-en a, .pg-notes .pg-back");
        if (!a) return;
        e.preventDefault();
        PG.goto(document.getElementById(a.getAttribute("href").slice(1)));
    });

    // ---------------------------------------------------------------- video
    VK.on("video", function () {
        PG.ask("Online video", "YouTube or Vimeo address", "", function (url) {
            var yt = url.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/), vm = url.match(/vimeo\.com\/(\d+)/);
            if (!yt && !vm) { VK.toast("Paste a YouTube or Vimeo address.", "warning"); return; }
            var href = yt ? "https://www.youtube.com/watch?v=" + yt[1] : "https://vimeo.com/" + vm[1];
            var img = yt ? '<img src="https://img.youtube.com/vi/' + yt[1] + '/hqdefault.jpg" alt="Video">' : '<span class="pg-video-blank"><i class="fa fa-vimeo"></i></span>';
            document.execCommand("insertHTML", false, '<a class="pg-video" href="' + href + '" target="_blank" rel="noopener" contenteditable="false">' + img + '<span class="pg-video-play">▶ Play the video</span></a><p><br></p>');
            changed();
        });
    });
    page.addEventListener("click", function (e) { var v = e.target.closest(".pg-video"); if (v) { e.preventDefault(); window.open(v.href, "_blank", "noopener"); } });

    // ---------------------------------------------------------------- header, symbols, equations, dates
    VK.on("insertText", function (t) { PG.restore(); document.execCommand("insertText", false, t); changed(); });
    function eqHtml(src) {
        var s = PG.esc(src);
        s = s.replace(/sqrt\(([^()]*)\)/g, '√<span class="pg-eq-root">$1</span>');
        s = s.replace(/\^\(([^()]*)\)/g, "<sup>$1</sup>").replace(/_\(([^()]*)\)/g, "<sub>$1</sub>");
        s = s.replace(/\^([\wͰ-Ͽ+\-−]+)/g, "<sup>$1</sup>").replace(/_([\wͰ-Ͽ]+)/g, "<sub>$1</sub>");
        s = s.replace(/\*/g, "·").replace(/-/g, "−");
        return s;
    }
    function eqPreview() { document.getElementById("eqPreview").innerHTML = '<span class="pg-eq">' + (eqHtml(PG.val("eqText")) || "&nbsp;") + "</span>"; }
    document.getElementById("eqText").addEventListener("input", eqPreview);
    document.querySelector(".pg-glyphs.eq").addEventListener("click", function (e) {
        var b = e.target.closest("[data-eq]"); if (!b) return;
        var i = document.getElementById("eqText"), p = i.selectionStart || i.value.length;
        i.value = i.value.slice(0, p) + b.getAttribute("data-eq") + i.value.slice(i.selectionEnd || p);
        i.focus(); i.selectionStart = i.selectionEnd = p + b.getAttribute("data-eq").length; eqPreview();
    });
    VK.on("equation", function () { PG.keep(); PG.set("eqText", ""); eqPreview(); PG.dialog("eqDialog"); setTimeout(function () { document.getElementById("eqText").focus(); }, 60); });
    VK.on("equationOk", function () { var t = PG.val("eqText"); PG.close("eqDialog"); if (t) PG.insertHTML('<span class="pg-eq">' + eqHtml(t) + "</span>&nbsp;"); });
    function dateText(kind) {
        var d = new Date();
        if (kind === "short") return ("0" + d.getDate()).slice(-2) + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + d.getFullYear();
        if (kind === "day") return d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
        if (kind === "time") return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
        return d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
    }
    VK.on("insertDate", function (kind) { PG.restore(); document.execCommand("insertText", false, dateText(kind)); changed(); });
    VK.on("insertHr", function () { PG.insertHTML("<hr><p><br></p>"); });
    VK.on("insertVerse", function () { PG.insertHTML("<blockquote>Yogah karmasu kaushalam: Excellence in every action. (Bhagavad Gita 2.50)</blockquote><p><br></p>"); });

    // ---------------------------------------------------------------- footnotes and endnotes
    var ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii", "xiii", "xiv", "xv", "xvi", "xvii", "xviii", "xix", "xx"];
    function noteBox(kind) {
        var cls = kind === "fn" ? "pg-fnotes" : "pg-enotes", box = page.querySelector("." + cls);
        if (!box) {
            box = document.createElement("section");
            box.className = "pg-notes " + cls;
            box.innerHTML = '<div class="pg-notes-head" contenteditable="false">' + (kind === "fn" ? "Footnotes" : "Endnotes") + "</div><ol></ol>";
            var en = page.querySelector(".pg-enotes"), bib = page.querySelector(".pg-biblio");
            if (kind === "fn" && en) en.before(box); else if (bib) bib.before(box); else page.appendChild(box);
        }
        return box;
    }
    /** Numbers the notes in the order their marks appear and drops notes whose mark was deleted. */
    function renumber() {
        ["fn", "en"].forEach(function (kind) {
            var marks = page.querySelectorAll("sup.pg-" + kind), box = page.querySelector(kind === "fn" ? ".pg-fnotes" : ".pg-enotes");
            if (!box) return;
            var ol = box.querySelector("ol"), seen = {};
            marks.forEach(function (m, i) {
                var id = m.getAttribute("data-note"), label = kind === "fn" ? String(i + 1) : (ROMAN[i] || String(i + 1));
                var a = m.querySelector("a"); if (a && a.textContent !== label) a.textContent = label;
                var li = document.getElementById("note-" + id);
                if (li) { if (ol.children[i] !== li) ol.insertBefore(li, ol.children[i] || null); if (li.getAttribute("data-label") !== label) li.setAttribute("data-label", label); }
                seen["note-" + id] = 1;
            });
            ol.querySelectorAll("li").forEach(function (li) { if (!seen[li.id]) li.remove(); });
            if (!ol.children.length) box.remove();
        });
    }
    PG.renumberNotes = renumber;
    function addNote(kind) {
        if (!page.contains(PG.range().startContainer)) { VK.toast("Put the cursor in the text first.", "info"); return; }
        if (PG.range().startContainer.parentElement && PG.range().startContainer.parentElement.closest(".pg-notes")) { VK.toast("Notes can't go inside other notes.", "info"); return; }
        var id = PG.uid("");
        PG.restore();
        PG.insertNodes('<sup class="pg-' + kind + '" data-note="' + id + '" contenteditable="false"><a href="#note-' + id + '">?</a></sup>');
        var box = noteBox(kind), li = document.createElement("li");
        li.id = "note-" + id;
        li.innerHTML = "<br>";
        box.querySelector("ol").appendChild(li);
        renumber(); changed();
        var r = document.createRange(); r.selectNodeContents(li); r.collapse(true);
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); PG.setSaved(r);
        PG.goto(li);
    }
    VK.on("footnote", function () { addNote("fn"); });
    VK.on("endnote", function () { addNote("en"); });
    VK.on("showNotes", function (kind) {
        var box = page.querySelector(kind === "fn" ? ".pg-fnotes" : ".pg-enotes");
        if (box) PG.goto(box); else VK.toast(kind === "fn" ? "There are no footnotes yet." : "There are no endnotes yet.", "info");
    });

    // ---------------------------------------------------------------- sources, citations, bibliography
    function authors(s) { return (s.author || "").split(";").map(function (a) { return a.trim(); }).filter(Boolean); }
    function lastName(a) { return a.split(",")[0].trim(); }
    function citeText(s) {
        var a = authors(s), names = a.length > 2 ? lastName(a[0]) + " et al." : a.map(lastName).join(a.length === 2 ? (doc.citeStyle === "apa" ? " & " : " and ") : "");
        names = names || s.title || "Anonymous";
        if (doc.citeStyle === "mla") return "(" + names + ")";
        if (doc.citeStyle === "chicago") return "(" + names + (s.year ? " " + s.year : "") + ")";
        return "(" + names + ", " + (s.year || "n.d.") + ")";
    }
    function bibEntry(s) {
        var a = authors(s).join(doc.citeStyle === "apa" ? ", & " : ", and "), t = PG.esc(s.title || "Untitled"), pub = PG.esc(s.publisher || ""), y = PG.esc(s.year || "n.d."), url = s.url ? ' <a href="' + PG.esc(s.url) + '" target="_blank" rel="noopener">' + PG.esc(s.url) + "</a>" : "";
        a = PG.esc(a || "Anonymous");
        if (doc.citeStyle === "mla") return a + ". <i>" + t + "</i>." + (pub ? " " + pub + "," : "") + " " + y + "." + url;
        if (doc.citeStyle === "chicago") return a + ". " + y + ". <i>" + t + "</i>." + (pub ? " " + pub + "." : "") + url;
        return a + " (" + y + "). <i>" + t + "</i>." + (pub ? " " + pub + "." : "") + url;
    }
    function sourceMenu() {
        document.getElementById("sourceList").innerHTML = doc.sources.length ? doc.sources.map(function (s) {
            return '<button type="button" class="vk-rmi" data-cmd="cite" data-arg="' + s.id + '"><i class="fa fa-book fa-fw"></i><span>' + PG.esc(citeText(s)) + "<small> " + PG.esc((s.title || "").slice(0, 40)) + "</small></span></button>";
        }).join("") : '<p class="pg-menu-empty">No sources yet. Add one first.</p>';
    }
    VK.on("sourceAdd", function () { PG.keep(); ["srcAuthor", "srcTitle", "srcYear", "srcPublisher", "srcUrl"].forEach(function (i) { PG.set(i, ""); }); PG.dialog("sourceDialog"); });
    VK.on("sourceOk", function () {
        var s = { id: PG.uid("s"), type: document.getElementById("srcType").value, author: PG.val("srcAuthor"), title: PG.val("srcTitle"), year: PG.val("srcYear"), publisher: PG.val("srcPublisher"), url: PG.val("srcUrl") };
        if (!s.title && !s.author) { VK.toast("Type at least the author or the title.", "warning"); return; }
        if (s.url && !/^https?:\/\//i.test(s.url)) s.url = "https://" + s.url;
        doc.sources.push(s);
        PG.close("sourceDialog");
        if (page.contains(PG.range().startContainer)) VK.handlers.cite(s.id);
        changed();
    });
    VK.on("cite", function (id) {
        var s = doc.sources.find(function (x) { return x.id === id; }); if (!s) return;
        PG.insertNodes('<span class="pg-cite" data-src="' + s.id + '" contenteditable="false">' + PG.esc(citeText(s)) + "</span>\u00a0");
        refreshBiblio();
    });
    function refreshCites() { page.querySelectorAll(".pg-cite").forEach(function (c) { var s = doc.sources.find(function (x) { return x.id === c.getAttribute("data-src"); }); c.textContent = s ? citeText(s) : "(source removed)"; }); }
    function biblioHtml() {
        var used = {}; page.querySelectorAll(".pg-cite").forEach(function (c) { used[c.getAttribute("data-src")] = 1; });
        var list = doc.sources.filter(function (s) { return used[s.id] || !page.querySelector(".pg-cite"); }).sort(function (a, b) { return (a.author || a.title || "").localeCompare(b.author || b.title || ""); });
        return '<div class="pg-biblio-head">' + (doc.citeStyle === "mla" ? "Works cited" : doc.citeStyle === "chicago" ? "Bibliography" : "References") + "</div>" +
            (list.length ? list.map(function (s) { return '<p class="pg-biblio-item">' + bibEntry(s) + "</p>"; }).join("") : "<p>No sources yet. Add them with Citation, Add a new source.</p>");
    }
    function refreshBiblio() { page.querySelectorAll(".pg-biblio").forEach(function (b) { b.innerHTML = biblioHtml(); }); }
    VK.on("bibliography", function () {
        var b = page.querySelector(".pg-biblio");
        if (b) { refreshBiblio(); PG.goto(b); changed(); VK.toast("Bibliography updated.", "success"); return; }
        var sec = document.createElement("section"); sec.className = "pg-biblio"; sec.contentEditable = "false"; sec.innerHTML = biblioHtml();
        page.appendChild(sec); changed(); PG.goto(sec);
    });
    VK.on("citeStyle", function (v) { doc.citeStyle = v; refreshCites(); refreshBiblio(); changed(); });
    var cs = document.querySelector('select[data-cmd="citeStyle"]'); if (cs) cs.value = doc.citeStyle;
    VK.on("sourceManage", function () { drawSources(); PG.dialog("sourcesDialog"); });
    function drawSources() {
        document.getElementById("sourcesManage").innerHTML = doc.sources.length ? doc.sources.map(function (s) {
            return '<div class="pg-source"><span>' + bibEntry(s) + '</span><button type="button" class="vk-btn vk-btn-light" data-del-src="' + s.id + '"><i class="fa fa-trash-o"></i></button></div>';
        }).join("") : '<p class="pg-bs-muted">No sources yet.</p>';
    }
    document.getElementById("sourcesManage").addEventListener("click", function (e) {
        var b = e.target.closest("[data-del-src]"); if (!b) return;
        doc.sources = PG.doc.sources = doc.sources.filter(function (s) { return s.id !== b.getAttribute("data-del-src"); });
        refreshCites(); refreshBiblio(); drawSources(); changed();
    });
    VK.on("caption", function () {
        var r = PG.range(), el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
        var isTable = !!(el && el.closest("table")), kind = isTable ? "Table" : "Figure";
        var n = page.querySelectorAll(".pg-caption[data-kind='" + kind + "']").length + 1;
        PG.ask("Caption", kind + " " + n + ":", "", function (t) {
            var html = '<p class="pg-caption" data-kind="' + kind + '"><b>' + kind + " " + n + ".</b> " + PG.esc(t) + "</p>";
            if (isTable) { el.closest("table").insertAdjacentHTML("afterend", html); changed(); } else PG.insertHTML(html);
        });
    });

    // keep numbers, contents and the navigation pane fresh after edits
    var prev = PG.afterChange;
    PG.afterChange = function () { if (prev) prev(); renumber(); PG.navList(); };
})();
