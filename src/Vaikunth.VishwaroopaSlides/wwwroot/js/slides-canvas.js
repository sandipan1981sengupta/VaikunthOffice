/* Vishwaroopa Slides · drawings from Ananta Canvas: put a page of a diagram on the slide, open it with a double click,
   and bring the picture up to date after the diagram has changed. ES5. */
(function () {
    "use strict";
    var VK = window.VK, SL = window.SL; if (!VK || !SL || !SL.stage) return;
    var opened = {}, ID = /^[0-9a-f-]{32,36}$/i;
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]; }); }
    function painter() { return window.CVPaint ? Promise.resolve() : VK.loadScript("/_content/Vaikunth.AnantaCanvas/js/canvas-paint.js"); }
    function ask(id, pg) { return VK.suite.get("/canvas/suite/picture?id=" + encodeURIComponent(id) + (pg ? "&page=" + encodeURIComponent(pg) : "")); }
    /** The diagram is painted here, so nothing but a plain picture goes into the slides. clear: no page colour behind it. */
    function png(svg, clear) {
        return painter().then(function () { var m = /viewBox=['"][-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)/.exec(svg), w = m ? +m[1] : 800, h = m ? +m[2] : 600; return window.CVPaint.paint(svg, { scale: Math.min(2, 2200 / Math.max(w, h)), back: clear ? null : "#FFFFFF" }).then(function (c) { return { src: c.toDataURL("image/png"), w: w, h: h }; }); });
    }
    function boxes() { var L = []; SL.deck.slides.forEach(function (s, n) { (s.boxes || []).forEach(function (b) { if (b.canvas && b.canvas.id) L.push({ b: b, n: n }); }); }); return L; }
    function fit(b, c) { var W = SL.W(), k = Math.min(b.w / 100 * W / c.w, b.h / 100 * H() / c.h), w = c.w * k / W * 100, h = c.h * k / H() * 100; b.x += (b.w - w) / 2; b.y += (b.h - h) / 2; b.w = w; b.h = h; } function H() { return SL.H || 540; }

    VK.on("slCanvas", function (how) {
        if (VK.readOnly) { VK.toast("These slides can only be read."); return; } SL.stopEdit(); var old = how === "change" ? SL.slide().boxes[SL.sel[0]] : null; if (old && !old.canvas) old = null;
        VK.suite.get("/canvas/suite/files?app=Canvas").then(function (r) {
            var files = (r && r.files) || [], cur = null, no = 0, d = VK.splitWindow({ id: "slCvDialog", icon: "object-group", width: 720, title: old ? "Change the drawing" : "Drawing from Ananta Canvas", body: (files.length ? "<div class='sl-cvrow'><label class='vk-field'>Diagram<select data-n='doc'>" + files.map(function (f) { return "<option value='" + esc(f.id) + "'" + (old && old.canvas.id === f.id ? " selected" : "") + ">" + esc(f.title) + "</option>"; }).join("") + "</select></label><label class='vk-field'>Page<select data-n='page'></select></label></div><div class='sl-cvsee'></div><label class='vk-check'><input type='checkbox' data-n='clear'" + (old && old.canvas.clear ? " checked" : "") + "> <span>See-through, so the slide shows behind it</span></label>" : "<p>You have no diagrams yet.</p>") + "<p><a href='/canvas/editor/new' target='_blank' rel='noopener'><i class='fa fa-plus'></i> Draw a new one</a></p>", foot: "<button type='button' class='vk-btn vk-btn-light' data-x>Close</button>" + (files.length ? "<button type='button' class='vk-btn vk-btn-grad' data-ok>" + (old ? "Change" : "Insert") + "</button>" : "") });
            if (!files.length) return; var D = d.querySelector("[data-n=doc]"), P = d.querySelector("[data-n=page]"), C = d.querySelector("[data-n=clear]"), see = d.querySelector(".sl-cvsee"), first = old && old.canvas.page;
            function show(fresh) {
                var my = ++no, id = D.value; cur = null; see.innerHTML = "<small>Loading…</small>";
                ask(id, fresh ? first || "" : P.value).then(function (q) {
                    if (my !== no) return; if (!q || !q.ok) { see.innerHTML = "<small>" + esc((q && q.error) || "The diagram can't be read.") + "</small>"; return; }
                    if (fresh) { P.innerHTML = q.pages.map(function (x) { return "<option value='" + esc(x.id) + "'" + (x.id === q.page ? " selected" : "") + ">" + esc(x.name) + "</option>"; }).join(""); first = null; if (window.VKFields) window.VKFields.sync(P); }
                    if (!q.svg) { see.innerHTML = "<small>This page is empty, or the diagram has to be opened and saved once.</small>"; return; }
                    return png(q.svg, C.checked).then(function (c) { if (my !== no) return; var o = P.options[P.selectedIndex]; cur = { c: c, link: { id: id, page: q.page, at: q.at, clear: C.checked ? 1 : 0 }, alt: q.title + (o ? ", " + o.text : "") }; see.innerHTML = ""; var i = new Image(); i.src = c.src; i.alt = ""; see.appendChild(i); });
                }).catch(function () { if (my === no) see.innerHTML = "<small>The diagram can't be read just now.</small>"; });
            }
            D.addEventListener("change", function () { first = null; show(true); }); P.addEventListener("change", function () { show(false); }); C.addEventListener("change", function () { show(false); });
            d.querySelector("[data-ok]").addEventListener("click", function () {
                if (!cur) { VK.toast("Pick a diagram first.", "warning"); return; } var W = SL.W();
                if (old) { SL.mark(); old.src = cur.c.src; old.alt = cur.alt; old.canvas = cur.link; fit(old, cur.c); SL.commit(); }
                else { var bw = 80, bh = bw * (cur.c.h / cur.c.w) * (W / H()); if (bh > 76) { bh = 76; bw = bh * (cur.c.w / cur.c.h) * (H() / W); } SL.addBox({ kind: "image", src: cur.c.src, alt: cur.alt, canvas: cur.link, x: (100 - bw) / 2, y: 18 + (76 - bh) / 2, w: bw, h: bh }); }
                d.querySelector("[data-x]").click();
            }); show(true);
        }).catch(function () { VK.toast("Ananta Canvas isn't part of this installation.", "warning"); });
    });
    /** Reads the drawings again. only: ids of the diagrams to look at. Answers how many changed. */
    function refresh(only) {
        var L = boxes().filter(function (x) { return !only || only[x.b.canvas.id]; }), n = 0, marked = false;
        return L.reduce(function (job, x) { return job.then(function () { var k = x.b.canvas; return ask(k.id, k.page).then(function (q) { if (!q || !q.ok || !q.svg || q.at === k.at || q.page !== k.page) return; return png(q.svg, k.clear).then(function (c) { if (!marked) { SL.mark(); marked = true; } x.b.src = c.src; k.at = q.at; fit(x.b, c); n++; }); }).catch(function () { }); }); }, Promise.resolve()).then(function () { if (n) SL.commit(); return n; });
    }
    SL.canvasOpen = function (b) { if (!b || !b.canvas || !ID.test(b.canvas.id)) return false; opened[b.canvas.id] = 1; window.open("/canvas/editor?id=" + b.canvas.id + "&page=" + encodeURIComponent(b.canvas.page || ""), "_blank", "noopener"); return true; };
    VK.on("slCanvasOpen", function () { SL.canvasOpen(SL.slide().boxes[SL.sel[0]]); });
    VK.on("slCanvasNew", function () { if (VK.readOnly) return; if (!boxes().length) { VK.toast("There is no drawing from Ananta Canvas in these slides."); return; } refresh().then(function (n) { VK.toast(n ? n + (n === 1 ? " drawing was" : " drawings were") + " brought up to date." : "Every drawing is up to date."); }); });
    window.addEventListener("focus", function () { if (VK.readOnly || SL.showing && SL.showing()) return; for (var k in opened) { refresh(opened).then(function (n) { if (n) VK.toast(n === 1 ? "The drawing shows your changes." : n + " drawings show your changes."); }); return void k; } });
})();
