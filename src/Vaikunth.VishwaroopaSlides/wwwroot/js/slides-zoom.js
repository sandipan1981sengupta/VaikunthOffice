/* Vishwaroopa Slides · Zoom (summary, section and slide zoom) and a fuller Morph.
   A zoom is a box of kind "zoom": b.zoom = { to: slideId, kind: "slide"|"section"|"summary", ret: true, trans: true, dur, bg: true }.
   It shows a live picture of the slide it points to; in the show a click zooms into that slide and, with ret, comes back. */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc;
    function deck() { return SL.deck; }
    function idxOf(id) { var l = deck().slides; for (var i = 0; i < l.length; i++) if (l[i].id === id) return i; return -1; }
    function sections() {
        var out = [], cur = null; deck().slides.forEach(function (s, i) { if (s.section || i === 0) { cur = { name: s.section || "Default section", first: i, last: i }; out.push(cur); } else cur.last = i; });
        return out;
    }
    function sectionOf(i) { var r = null; sections().forEach(function (x) { if (i >= x.first && i <= x.last) r = x; }); return r; }
    function tmp() { var d = document.createElement("div"); return d; }
    function titleOf(s) { var t = s.boxes.filter(function (b) { return b.role === "title"; })[0]; if (!t) return ""; var d = tmp(); d.innerHTML = t.html; return d.textContent.trim(); }

    // ------------------------------------------------------------ drawing a zoom box
    var drawing = 0;
    SL.kinds.zoom = function (b, mode) {
        var z = b.zoom || {}, i = idxOf(z.to), s = deck().slides[i];
        if (!s || drawing > 1) return "<div class='sl-zoom-miss'><i class='fa fa-search-plus'></i><span>" + (s ? "" : "The slide this zoom pointed to is gone") + "</span></div>";
        var W = SL.W(), H = SL.H, bw = b.w / 100 * W, k = bw / W;
        drawing++; var inner = SL.slideHtml(s, "thumb", i + 1); drawing--;
        var lbl = z.kind === "section" ? (sectionOf(i) || {}).name : "";
        return "<div class='sl-zoom" + (z.bg === false ? " nobg" : "") + "'" + (mode === "show" ? " data-zoomto='" + esc(z.to) + "'" : "") + "><div class='sl-zoom-in' style='width:" + W + "px;height:" + H + "px;transform:scale(" + k + ")'>" + (b.img ? "<img src='" + esc(b.img) + "' alt=''>" : inner) + "</div>" +
            (lbl ? "<span class='sl-zoom-lbl'>" + esc(lbl) + "</span>" : "") + "</div>";
    };
    // keep the zoom's picture in its slide's proportions
    function addZoom(to, kind, x, y, w) {
        var h = w;   // x, w are % of the width and y, h % of the height, so equal numbers keep the slide's shape
        return { kind: "zoom", x: x, y: y, w: w, h: h, fontSize: 16, zoom: { to: to, kind: kind, ret: true, trans: true, dur: .8 }, alt: "Zoom to " + (titleOf(deck().slides[idxOf(to)]) || "slide") };
    }

    // ------------------------------------------------------------ inserting zooms: a window to pick slides
    var pickKind = "slide";
    on("zoomInsert", function (kind) {
        pickKind = kind; VK.closeRibbonMenus();
        var d = document.getElementById("dlgZoom"), list = d.querySelector(".sl-zp-list"), W = SL.W(), H = SL.H, k = 150 / W, secs = sections();
        var items = kind === "section" ? secs.map(function (x) { return { i: x.first, label: x.name }; }) : deck().slides.map(function (s, i) { return { i: i, label: (i + 1) + ". " + (titleOf(s) || "Slide " + (i + 1)) }; });
        if (kind === "section" && secs.length < 2) { VK.toast("Add sections first (right-click a slide in the rail, Add section), then make section zooms."); }
        list.innerHTML = items.map(function (x) {
            var s = deck().slides[x.i];
            return "<label class='sl-zp'><input type='checkbox' value='" + x.i + "'" + (kind === "summary" && (s.section || x.i === 0) ? " checked" : "") + "><span class='sl-zp-t' style='width:150px;height:" + (H * k) + "px'><span style='transform:scale(" + k + ");width:" + W + "px;height:" + H + "px'>" + SL.slideHtml(s, "thumb", x.i + 1) + "</span></span><small>" + esc(x.label) + "</small></label>";
        }).join("");
        d.querySelector(".sl-zp-note").textContent = kind === "summary" ? "Pick the slides that start each part. A new summary slide is added before the first one, with a zoom for each part." : kind === "section" ? "Pick sections. Each zoom plays its whole section and comes back." : "Pick slides. Each zoom jumps to its slide and comes back.";
        SL.dlg("dlgZoom");
    });
    on("zoomOk", function () {
        var picked = [].slice.call(document.querySelectorAll("#dlgZoom .sl-zp input:checked")).map(function (i) { return +i.value; });
        if (!picked.length) { VK.toast("Pick at least one slide."); return; }
        SL.close("dlgZoom"); SL.stopEdit(true); SL.mark();
        var slides = deck().slides, ids = picked.map(function (i) { return slides[i].id; });
        var n = ids.length, cols = n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4, rows = Math.ceil(n / cols), gap = 3;
        var top = pickKind === "summary" ? 24 : 18, areaH = 100 - top - 6, w = Math.min((90 - gap * (cols - 1)) / cols, (areaH - gap * (rows - 1)) / rows * (SL.H / SL.W()) * (SL.W() / SL.H));
        w = Math.min(w, (areaH - gap * (rows - 1)) / rows);
        var made = ids.map(function (id, k) { var r = Math.floor(k / cols), c = k % cols, rowN = Math.min(cols, n - r * cols), x0 = (100 - (rowN * w + (rowN - 1) * gap)) / 2; return addZoom(id, pickKind, x0 + c * (w + gap), top + r * (w + gap), w); });
        if (pickKind === "summary") {
            var first = Math.min.apply(null, picked), s = SL.makeSlide("titleOnly");
            s.boxes[0].html = "Summary"; s.zoomSummary = true;
            made.forEach(function (b) { b.zoom.kind = "section"; s.boxes.push(b); });
            made.forEach(function (b) { b.id = "z" + Math.random().toString(36).slice(2, 9); });
            deck().slides.splice(first, 0, s); SL.cur = first; SL.sel = []; SL.draw(); SL.changed();
            VK.toast("Summary zoom added: each picture plays its part of the deck and comes back.");
            return;
        }
        var cur = SL.slide(); made.forEach(function (b) { b.id = "z" + Math.random().toString(36).slice(2, 9); cur.boxes.push(b); });
        SL.sel = made.map(function (b) { return cur.boxes.indexOf(b); }); SL.commit();
    });

    // ------------------------------------------------------------ the Zoom tab
    SL.ctxTabs = SL.ctxTabs || {}; SL.ctxTabs.zoom = function (b) { return b.kind === "zoom"; };
    function zb() { var b = SL.box(); return b && b.kind === "zoom" ? b : null; }
    function setZ(fn) { var b = zb(); if (!b) { VK.toast("Select a zoom first."); return; } SL.mark(); b.zoom = b.zoom || {}; fn(b.zoom, b); SL.commit(); }
    on("zoomOpt", function (k) { setZ(function (z) { z[k] = z[k] === false; }); });
    on("zoomDur", function (v) { setZ(function (z) { z.dur = Math.max(.1, Math.min(5, +v || .8)); }); });
    on("zoomChangeImg", function () {
        var b = zb(); if (!b) return; var f = document.createElement("input"); f.type = "file"; f.accept = "image/*";
        f.onchange = function () { var file = f.files[0]; if (!file) return; var r = new FileReader(); r.onload = function () { SL.mark(); b.img = r.result; SL.commit(); }; r.readAsDataURL(file); }; f.click();
    });
    on("zoomResetImg", function () { setZ(function (z, b) { delete b.img; }); });
    on("zoomRetarget", function () {
        var b = zb(); if (!b) return;
        SL.ask("Point the zoom at another slide", "Slide number (1 to " + deck().slides.length + ")", String(idxOf(b.zoom.to) + 1), function (v) { var i = (+v || 0) - 1, s = deck().slides[i]; if (!s) { VK.toast("There's no slide " + v + "."); return; } setZ(function (z) { z.to = s.id; }); });
    });
    on("zoomGoTo", function () { var b = zb(); if (!b) return; var i = idxOf(b.zoom.to); if (i >= 0) { SL.cur = i; SL.sel = []; SL.draw(); } });
    SL.refreshers.push(function () {
        var b = zb(); if (!b) return; var z = b.zoom || {};
        [["ret", z.ret !== false], ["trans", z.trans !== false], ["bg", z.bg !== false]].forEach(function (x) { document.querySelectorAll('[data-cmd="zoomOpt"][data-arg="' + x[0] + '"]').forEach(function (e) { e.classList.toggle("on", x[1]); var i = e.querySelector("input"); if (i) i.checked = x[1]; }); });
        document.querySelectorAll('input[data-cmd="zoomDur"]').forEach(function (i) { if (document.activeElement !== i) i.value = z.dur || .8; });
    });

    // ------------------------------------------------------------ in the show: click a zoom
    document.addEventListener("click", function (e) {
        var z = e.target.closest && e.target.closest("#showStage [data-zoomto]"); if (!z || !SL.showGoto) return;
        e.stopPropagation(); e.preventDefault();
        var box = z.closest(".sl-box"), layer = z.closest(".sl-layer"), id = z.getAttribute("data-zoomto"), i = idxOf(id); if (i < 0) return;
        var b = null, cur = SL.showInfo(); if (cur) b = deck().slides[cur.idx].boxes.filter(function (x) { return x.id === box.getAttribute("data-id"); })[0];
        var zz = (b && b.zoom) || {}, ret = zz.ret !== false ? { end: zz.kind === "section" ? (sectionOf(i) || { last: i }).last : i } : null;
        if (zz.trans === false) { SL.showGoto(i, ret); return; }
        // grow the picture until it fills the slide, then switch
        var sl = layer.querySelector(".sl-slide"), r = box.getBoundingClientRect(), R = sl.getBoundingClientRect(), k = R.width / r.width;
        var dx = (R.left + R.width / 2) - (r.left + r.width / 2), dy = (R.top + R.height / 2) - (r.top + r.height / 2), ms = (zz.dur || .8) * 1000;
        box.style.zIndex = 50; box.style.transition = "transform " + ms + "ms cubic-bezier(.6,.05,.25,1)"; box.style.transformOrigin = "50% 50%";
        sl.querySelectorAll(".sl-box").forEach(function (x) { if (x !== box) { x.style.transition = "opacity " + ms * .6 + "ms"; x.style.opacity = 0; } });
        requestAnimationFrame(function () { box.style.transform = "translate(" + dx / (R.width / sl.offsetWidth) + "px," + dy / (R.width / sl.offsetWidth) + "px) scale(" + k + ")"; });
        setTimeout(function () { SL.showGoto(i, ret); }, ms);
    }, true);
    // the box keeps its own data-id so the show can read its settings: boxHtml already writes data-id

    // ------------------------------------------------------------ export: a picture of the slide with a link to it
    SL.exportPrep = SL.exportPrep || [];
    SL.exportPrep.push(function (d) {
        var l = []; d.slides.forEach(function (s) { s.boxes.forEach(function (b) { if (b.kind === "zoom") l.push(b); }); });
        return Promise.all(l.map(function (b) {
            if (b.img) { SL.baked["zoom:" + b.id] = b.img; return null; }
            var s = d.slides[idxOf(b.zoom.to)]; if (!s || !SL.slideCanvas) return null;
            return SL.slideCanvas(s, .6).then(function (c) { SL.baked["zoom:" + b.id] = c.toDataURL("image/png"); }).catch(function () { });
        }));
    });
    SL.exportKinds = SL.exportKinds || {};
    SL.exportKinds.zoom = function (o) {
        var b = o.b, src = SL.baked["zoom:" + b.id], i = idxOf(b.zoom && b.zoom.to); if (!src) return;
        var io = Object.assign({ data: src, altText: b.alt || "Zoom" }, o.common); if (i >= 0) io.hyperlink = { slide: i + 1, tooltip: "Go to slide " + (i + 1) };
        if (o.shadow) io.shadow = o.shadow; o.slide.addImage(io);
    };

    // ------------------------------------------------------------ Morph: words and characters, not only whole objects
    var FX = SL.trFx; if (!FX || !FX.morph) return;
    var baseMorph = FX.morph;
    function optOf(t) { return t && (t.dir || t.opt) || "objects"; }
    FX.morph = function (o, n, t, ms, done) {
        var mode = optOf(t);
        if (mode !== "words" && mode !== "chars") return baseMorph(o, n, t, ms, done);
        // pair text boxes by id or by the same role; their text flows piece by piece
        var oldBoxes = [].slice.call(o.querySelectorAll(".sl-box")), newBoxes = [].slice.call(n.querySelectorAll(".sl-box"));
        newBoxes.forEach(function (nb) {
            var ob = oldBoxes.filter(function (x) { return x.getAttribute("data-id") === nb.getAttribute("data-id"); })[0] || oldBoxes.filter(function (x) { return x.className === nb.className && (x.textContent || "").trim(); })[0];
            var nt = nb.querySelector(".sl-txt"); if (!ob || !nt) return;
            var ot = ob.querySelector(".sl-txt"); if (!ot) return;
            var oldParts = splitParts(ot.textContent, mode), newHtml = wrapText(nt, mode), pieces = nt.querySelectorAll(".sl-mp");
            pieces.forEach(function (p, k) {
                var same = oldParts.indexOf(p.textContent) >= 0;
                p.animate(same ? [{ opacity: .15, filter: "blur(1px)" }, { opacity: 1, filter: "blur(0)" }] : [{ opacity: 0, transform: "translateY(.4em)" }, { opacity: 1, transform: "none" }], { duration: ms * .7, delay: k * Math.min(40, ms * .4 / Math.max(1, pieces.length)), easing: "cubic-bezier(.3,.7,.3,1)", fill: "both" });
            });
            ob.style.visibility = "hidden";
        });
        return baseMorph(o, n, { type: "morph", dir: "objects" }, ms, done);
    };
    function splitParts(text, mode) { return mode === "chars" ? String(text).split("") : String(text).split(/\s+/); }
    function wrapText(el, mode) {
        var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), nodes = [], n;
        while ((n = walker.nextNode())) nodes.push(n);
        nodes.forEach(function (t) {
            var parts = mode === "chars" ? t.nodeValue.split("") : t.nodeValue.split(/(\s+)/), f = document.createDocumentFragment();
            parts.forEach(function (p) { if (!p) return; if (/^\s+$/.test(p)) { f.appendChild(document.createTextNode(p)); return; } var s = document.createElement("span"); s.className = "sl-mp"; s.textContent = p; f.appendChild(s); });
            t.parentNode.replaceChild(f, t);
        });
    }
})();
