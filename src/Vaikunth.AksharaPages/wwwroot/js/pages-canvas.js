/* Akshara Pages · drawings from Ananta Canvas: put a page of a diagram in the text, open it with a double click,
   and bring the picture up to date after the diagram has changed. ES5. */
(function () {
    "use strict";
    var VK = window.VK, PG = window.PG; if (!VK || !PG || !PG.panel) return;
    var page = PG.page, esc = PG.esc, opened = {};
    if (!page) return;

    function painter() { return window.CVPaint ? Promise.resolve() : VK.loadScript("/_content/Vaikunth.AnantaCanvas/js/canvas-paint.js"); }
    function ask(id, pg) { return VK.suite.get("/canvas/suite/picture?id=" + encodeURIComponent(id) + (pg ? "&page=" + encodeURIComponent(pg) : "")); }
    /** The diagram is painted here, so nothing but a plain picture goes into the document. */
    function png(svg, most) {
        return painter().then(function () {
            var m = /viewBox=['"][-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)/.exec(svg), w = m ? +m[1] : 800, h = m ? +m[2] : 600;
            return window.CVPaint.paint(svg, { scale: Math.min(2, most / Math.max(w, h)), back: "#FFFFFF" }).then(function (c) { return { src: c.toDataURL("image/png"), w: w, h: h }; });
        });
    }
    function readOnly() { return !!(VK.readOnly || page.getAttribute("contenteditable") === "false"); }

    function dialog(img) {
        if (readOnly()) { VK.toast("This document can only be read."); return; }
        if (!img) PG.keep();
        VK.suite.get("/canvas/suite/files?app=Canvas").then(function (r) {
            var files = (r && r.files) || [], cur = null;
            PG.panel(img ? "Change the drawing" : "Drawing from Ananta Canvas", "object-group",
                "<div class='pg-cvpick'>" + (files.length ? "<label class='vk-field'>Diagram<select id='pcDoc'>" + files.map(function (f) { return "<option value='" + esc(f.id) + "'>" + esc(f.title) + "</option>"; }).join("") + "</select></label><label class='vk-field'>Page<select id='pcPage'></select></label>" : "<p>You have no diagrams yet.</p>") +
                "<p><a class='pg-cvnew' href='/canvas/editor/new' target='_blank' rel='noopener'><i class='fa fa-plus'></i> Draw a new one</a></p><div id='pcSee' class='pg-cvsee'></div></div>", img ? "Change" : "Insert",
                function () {
                    if (!cur) { VK.toast("Pick a diagram first.", "warning"); return false; }
                    if (img) { set(img, cur); PG.changed(); return; }
                    var put = cur; setTimeout(function () { PG.insertHTML("<p style='text-align:center'><img class='pg-canvas' src='" + put.src + "' alt='" + esc(put.alt) + "' data-canvas='" + esc(put.id) + "' data-page='" + esc(put.page) + "' data-at='" + esc(put.at) + "' style='width:" + Math.round(Math.min(640, put.w, put.w * 760 / put.h)) + "px;max-width:100%;height:auto'></p><p><br></p>"); }, 30);
                }, "620px");
            var d = document.getElementById("pcDoc"), p = document.getElementById("pcPage"), see = document.getElementById("pcSee"); if (!d) return;
            function show(fresh) {
                var id = d.value; cur = null; see.innerHTML = "<small>Loading…</small>";
                ask(id, fresh ? "" : p.value).then(function (q) {
                    if (d.value !== id) return; if (!q || !q.ok) { see.innerHTML = "<small>" + esc((q && q.error) || "The diagram can't be read.") + "</small>"; return; }
                    if (fresh) { p.innerHTML = q.pages.map(function (x) { return "<option value='" + esc(x.id) + "'" + (x.id === q.page ? " selected" : "") + ">" + esc(x.name) + "</option>"; }).join(""); if (window.VKFields) window.VKFields.sync(p); }
                    if (!q.svg) { see.innerHTML = "<small>This page is empty, or the diagram has to be opened and saved once.</small>"; return; }
                    return png(q.svg, 2200).then(function (c) { var o = p.options[p.selectedIndex]; cur = { id: id, page: q.page, at: q.at, src: c.src, w: c.w, h: c.h, alt: q.title + (o ? ", " + o.text : "") }; see.innerHTML = ""; var i = new Image(); i.src = c.src; i.alt = ""; see.appendChild(i); });
                }).catch(function () { see.innerHTML = "<small>The diagram can't be read just now.</small>"; });
            }
            d.addEventListener("change", function () { show(true); }); p.addEventListener("change", function () { show(false); });
            if (window.jQuery) { window.jQuery(d).on("change.pc", function (e) { if (!e.originalEvent) show(true); }); window.jQuery(p).on("change.pc", function (e) { if (!e.originalEvent) show(false); }); }
            show(true);
        }).catch(function () { VK.toast("Ananta Canvas isn't part of this installation.", "warning"); });
    }
    function set(img, c) { img.src = c.src; img.alt = c.alt; img.setAttribute("data-canvas", c.id); img.setAttribute("data-page", c.page); img.setAttribute("data-at", c.at); }

    /** Reads the drawings again. only: ids of the diagrams to look at. Answers how many changed. */
    function refresh(only) {
        var list = [].filter.call(page.querySelectorAll("img[data-canvas]"), function (i) { return i.getAttribute("data-canvas") && (!only || only[i.getAttribute("data-canvas")]); }), n = 0;
        return list.reduce(function (job, img) {
            return job.then(function () {
                return ask(img.getAttribute("data-canvas"), img.getAttribute("data-page")).then(function (q) {
                    if (!q || !q.ok || !q.svg || q.at === img.getAttribute("data-at")) return; return png(q.svg, 2200).then(function (c) { set(img, { src: c.src, alt: img.alt, id: img.getAttribute("data-canvas"), page: q.page, at: q.at }); n++; });
                }).catch(function () { });
            });
        }, Promise.resolve()).then(function () { if (n) PG.changed(); return n; });
    }
    VK.on("pgCanvas", function () { dialog(null); });
    VK.on("pgCanvasNew", function () {
        if (readOnly()) return; if (!page.querySelector("img[data-canvas]")) { VK.toast("There is no drawing from Ananta Canvas in this document."); return; }
        refresh().then(function (n) { VK.toast(n ? n + (n === 1 ? " drawing was" : " drawings were") + " brought up to date." : "Every drawing is up to date."); });
    });
    page.addEventListener("dblclick", function (e) {
        var i = e.target.closest && e.target.closest("img[data-canvas]"); if (!i) return; e.preventDefault(); var id = i.getAttribute("data-canvas"); if (!/^[0-9a-f-]{32,36}$/i.test(id)) return;
        opened[id] = 1; window.open("/canvas/editor?id=" + id + "&page=" + encodeURIComponent(i.getAttribute("data-page") || ""), "_blank", "noopener");
    });
    // back from the diagram: the picture follows by itself
    window.addEventListener("focus", function () { for (var k in opened) { if (!readOnly()) refresh(opened).then(function (n) { if (n) VK.toast(n === 1 ? "The drawing shows your changes." : n + " drawings show your changes."); }); return; } });
})();
