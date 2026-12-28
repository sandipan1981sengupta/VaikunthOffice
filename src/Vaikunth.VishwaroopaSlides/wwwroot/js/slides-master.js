/* Vishwaroopa Slides · Slide Master, Notes Master, Handout Master and printing handouts.
   deck.master = { boxes: [ ...on every slide ], styles: { title: {font,color,size}, body: {font,color,size} }, bg,
                   layouts: { <layout>: { boxes: [ ...on slides of that layout ], ph: { <role>: {x,y,w,h,fontSize} } } } }
   deck.notesMaster = { header, footer, date, pageNo }, deck.handoutMaster = { per, header, footer, date, pageNo, lines }.
   Master View swaps the slides for "master slides" while it is open, so the normal editor edits them. */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc;
    function deck() { return SL.deck; }
    function master() { var d = deck(); d.master = d.master || {}; var m = d.master; m.boxes = m.boxes || []; m.layouts = m.layouts || {}; m.styles = m.styles || {}; return m; }
    function clone(o) { return JSON.parse(JSON.stringify(o)); }

    // ------------------------------------------------------------ placeholders follow the master layout
    var baseLayoutBoxes = SL.layoutBoxes;
    SL.layoutBoxes = function (layout) {
        var l = baseLayoutBoxes(layout), m = deck().master, ml = m && m.layouts && m.layouts[layout];
        if (ml && ml.ph) l.forEach(function (b) { var p = ml.ph[b.role]; if (p) ["x", "y", "w", "h", "fontSize"].forEach(function (k) { if (p[k] != null) b[k] = p[k]; }); });
        return l;
    };

    // ------------------------------------------------------------ drawing: master pieces sit behind the slide's own boxes
    function decoHtml(s, mode) {
        var m = deck().master; if (!m || s.hideMaster || s._m === "master") return "";
        var list = (s._m ? (M ? M.pseudo[0].boxes : m.boxes) : m.boxes).slice();
        var lay = s._m ? null : m.layouts && m.layouts[s.layout]; if (lay && lay.boxes) list = list.concat(lay.boxes);
        if (!list.length) return "";
        return "<div class='sl-mlayer'>" + list.map(function (b, i) { return SL.boxHtml(b, i, mode === "edit" ? "thumb" : mode, s).replace("class='sl-box", "class='sl-box sl-mbox").replace(/ data-i='\d+'/, ""); }).join("") + "</div>";
    }
    var baseSlideHtml = SL.slideHtml;
    SL.slideHtml = function (s, mode, no) {
        var h = baseSlideHtml(s, mode, no), d = decoHtml(s, mode);
        if (d) h = h.replace("<div class='sl-deco'></div>", "<div class='sl-deco'></div>" + d);
        return h;
    };
    var baseVars = SL.slideVarsExtra;
    SL.slideVarsExtra = function (s) {
        var v = baseVars ? baseVars(s) : "", m = deck().master; if (!m) return v;
        var st = m.styles || {}, t = st.title || {}, bo = st.body || {};
        if (t.font) v += "--m-tf:&quot;" + esc(t.font) + "&quot;;"; if (t.color) v += "--m-tc:" + esc(t.color) + ";"; if (t.size) v += "--m-ts:" + (+t.size) + "px;";
        if (bo.font) v += "--m-bf:&quot;" + esc(bo.font) + "&quot;;"; if (bo.color) v += "--m-bc:" + esc(bo.color) + ";";
        if (m.bg && !s.background) v += "background:" + esc(m.bg) + ";background-size:cover;background-position:center;";
        return v;
    };
    var baseCls = SL.slideClassExtra;
    SL.slideClassExtra = function (s) {
        var c = baseCls ? baseCls(s) : "", m = deck().master; if (!m || !m.styles) return c;
        var st = m.styles; return c + (st.title && (st.title.font || st.title.color) ? " m-title" : "") + (st.body && (st.body.font || st.body.color) ? " m-body" : "") + (st.title && st.title.size ? " m-tsize" : "");
    };

    // ------------------------------------------------------------ Master View
    var M = null;   // { real: slides, cur, pseudo }
    SL.masterMode = function () { return !!M; };
    function lname(k) { var l = SL.LAYOUTS.filter(function (x) { return x[0] === k; })[0]; return l ? l[1] : k; }
    on("masterOpen", function () {
        if (M) return;
        SL.stopEdit(true); var d = deck(), m = master();
        var pseudo = [{ id: "m_master", layout: "blank", _m: "master", boxes: clone(m.boxes), notes: "" }];
        SL.LAYOUTS.forEach(function (l) {
            var ml = m.layouts[l[0]] || {}, phs = SL.layoutBoxes(l[0]).map(function (b) { b._ph = 1; b.html = ""; return b; });
            pseudo.push({ id: "m_" + l[0], layout: l[0], _m: l[0], boxes: phs.concat(clone(ml.boxes || [])), notes: "" });
        });
        pseudo.forEach(function (s) { s.boxes.forEach(function (b, i) { if (!b.id) b.id = s.id + "_" + i + Math.random().toString(36).slice(2, 6); }); if (!s.comments) s.comments = []; if (!s.ink) s.ink = []; });
        M = { real: d.slides, cur: SL.cur, pseudo: pseudo };
        d.slides = pseudo; SL.cur = 0; SL.sel = [];
        SL.clearHistory(); document.body.classList.add("sl-master-on");
        var t = document.querySelector('.vk-ribbon-tab[data-tab="slide-master"]'); if (t) { t.hidden = false; t.click(); }
        SL.draw(); banner(true); VK.toast("Slide Master: what you put on the top slide shows on every slide. The slides below it are the layouts.");
    });
    function collect() {
        var m = master(), p = M.pseudo;
        m.boxes = clone(p[0].boxes);
        p.slice(1).forEach(function (s) {
            var ml = m.layouts[s._m] = m.layouts[s._m] || {};
            ml.boxes = clone(s.boxes.filter(function (b) { return !b._ph; }));
            ml.ph = {}; s.boxes.filter(function (b) { return b._ph; }).forEach(function (b) { ml.ph[b.role] = { x: +b.x.toFixed(2), y: +b.y.toFixed(2), w: +b.w.toFixed(2), h: +b.h.toFixed(2), fontSize: b.fontSize }; });
            if (!ml.boxes.length) delete ml.boxes;
        });
    }
    on("masterClose", function () {
        if (!M) return;
        SL.stopEdit(true); collect();
        var d = deck(); d.slides = M.real; SL.cur = Math.min(M.cur, d.slides.length - 1); SL.sel = []; M = null;
        SL.clearHistory(); document.body.classList.remove("sl-master-on");
        var t = document.querySelector('.vk-ribbon-tab[data-tab="slide-master"]'); if (t) t.hidden = true;
        var h = document.querySelector('.vk-ribbon-tab[data-tab="view"]'); if (h) h.click();
        banner(false); SL.draw(); SL.changed();
    });
    // while the master is open, saving writes the real slides and the master as it stands
    var baseContent = SL.content;
    SL.content = function () {
        if (!M) return baseContent();
        SL.sync(); collect(); var d = deck(), keep = d.slides; d.slides = M.real; var json = JSON.stringify(d); d.slides = keep; return json;
    };
    var baseSnap = SL.snapshot; SL.snapshot = function (f) { if (M) return; baseSnap(f); };
    function banner(show) {
        var b = document.getElementById("slMasterBar");
        if (!show) { if (b) b.hidden = true; return; }
        if (!b) { b = document.createElement("div"); b.id = "slMasterBar"; b.className = "sl-master-bar"; var wrap = document.getElementById("stageWrap"); wrap.insertBefore(b, wrap.firstChild); }
        b.hidden = false;
        b.innerHTML = "<i class='fa fa-clone'></i><b>Slide Master view</b><span>Edit the top slide for every slide, or a layout below it. Placeholders set where text goes.</span><button type='button' class='sl-selp-b' data-cmd='masterClose'><i class='fa fa-times'></i> Close Master View</button>";
    }
    // the rail labels master slides
    var baseThumb = SL.drawThumb;
    SL.refreshers.push(function () {
        if (!M) return;
        document.querySelectorAll("#rail .sl-thumb").forEach(function (t, i) { var s = M.pseudo[i]; if (!s) return; t.classList.toggle("m-top", i === 0); t.classList.toggle("m-lay", i > 0); t.setAttribute("title", i === 0 ? "Slide Master" : lname(s._m) + " layout"); });
    });
    // things that don't make sense in master view
    ["newSlide", "deleteSlide", "present", "presenter"].forEach(function (c) {
        var h = VK.handlers[c]; if (!h) return;
        on(c, function (a) { if (M) { VK.toast("Close Master View first."); return; } h(a); });
    });

    // master tab commands
    function styleSet(part, k, v) { var m = master(); m.styles[part] = m.styles[part] || {}; if (v === "" || v == null) delete m.styles[part][k]; else m.styles[part][k] = v; SL.draw(); SL.changed(); }
    on("mTitleFont", function (v) { styleSet("title", "font", v); });
    on("mBodyFont", function (v) { styleSet("body", "font", v); });
    on("mTitleColor", function (v) { styleSet("title", "color", v === "auto" ? "" : v); });
    on("mBodyColor", function (v) { styleSet("body", "color", v === "auto" ? "" : v); });
    on("mTitleSize", function (v) { styleSet("title", "size", +v || ""); });
    on("mBg", function (v) { var m = master(); if (v === "none") delete m.bg; else m.bg = v; SL.draw(); SL.changed(); });
    on("mHideGraphics", function () { if (M) { VK.toast("Use this on a normal slide: it hides the master's pictures and shapes there."); return; } var s = SL.slide(); SL.mark(); s.hideMaster = !s.hideMaster; if (!s.hideMaster) delete s.hideMaster; SL.commit(); SL.draw(); });
    on("mInsertPh", function (role) {
        if (!M || SL.cur === 0) { VK.toast("Pick a layout (below the top slide) to add a placeholder."); return; }
        var b = { kind: /^picture/.test(role) ? "image" : "text", role: role, _ph: 1, x: 30, y: 35, w: 40, h: 30, html: "", fontSize: role === "title" ? 40 : 22 };
        SL.addBox(b);
    });
    on("mLogo", function () { if (!M) { VK.handlers.masterOpen(); } SL.cur = 0; SL.draw(); VK.handlers.addImage(); });
    on("mFooter", function () { VK.handlers.headerFooter ? VK.handlers.headerFooter() : VK.toast("Use Insert › Header and footer."); });
    on("mReset", function () {
        SL.confirm("Reset the master", "Take everything off the master and its layouts, and go back to the theme's own look?", "Reset", function () {
            var d = deck(); d.master = {}; if (M) { VK.handlers.masterClose(); } SL.draw(); SL.changed();
        }, true);
    });
    SL.refreshers.push(function () {
        var b = document.querySelector('.vk-ribbon-tab[data-tab="slide-master"]'); if (b && !M) b.hidden = true;
        var s = !M && SL.slide(); document.querySelectorAll('[data-cmd="mHideGraphics"]').forEach(function (x) { x.classList.toggle("on", !!(s && s.hideMaster)); });
    });

    // ------------------------------------------------------------ Notes Master and Handout Master (settings + preview)
    function nm() { var d = deck(); d.notesMaster = d.notesMaster || { header: "", footer: "", date: true, pageNo: true }; return d.notesMaster; }
    function hm() { var d = deck(); d.handoutMaster = d.handoutMaster || { per: 3, header: "", footer: "", date: true, pageNo: true, lines: true }; return d.handoutMaster; }
    on("notesMaster", function () { fillMaster("notes"); SL.dlg("dlgNotesMaster"); });
    on("handoutMaster", function () { fillMaster("handout"); SL.dlg("dlgHandoutMaster"); });
    function fillMaster(kind) {
        var o = kind === "notes" ? nm() : hm(), d = document.getElementById(kind === "notes" ? "dlgNotesMaster" : "dlgHandoutMaster");
        d.querySelectorAll("[data-mm]").forEach(function (i) { var k = i.getAttribute("data-mm"); if (i.type === "checkbox") i.checked = !!o[k]; else i.value = o[k] == null ? "" : o[k]; });
        preview(kind);
    }
    function readMaster(kind) {
        var o = kind === "notes" ? nm() : hm(), d = document.getElementById(kind === "notes" ? "dlgNotesMaster" : "dlgHandoutMaster");
        d.querySelectorAll("[data-mm]").forEach(function (i) { var k = i.getAttribute("data-mm"); o[k] = i.type === "checkbox" ? i.checked : i.type === "number" || i.tagName === "SELECT" && /^\d+$/.test(i.value) ? +i.value : i.value; });
    }
    document.addEventListener("input", function (e) { var i = e.target; if (!i.matches || !i.matches("[data-mm]")) return; var kind = i.closest("#dlgNotesMaster") ? "notes" : "handout"; readMaster(kind); preview(kind); });
    document.addEventListener("change", function (e) { var i = e.target; if (!i.matches || !i.matches("[data-mm]")) return; var kind = i.closest("#dlgNotesMaster") ? "notes" : "handout"; readMaster(kind); preview(kind); SL.changed(); });
    on("notesMasterOk", function () { readMaster("notes"); SL.changed(); SL.close("dlgNotesMaster"); });
    on("handoutMasterOk", function () { readMaster("handout"); SL.changed(); SL.close("dlgHandoutMaster"); });
    function preview(kind) {
        var host = document.querySelector(kind === "notes" ? "#dlgNotesMaster .sl-mm-prev" : "#dlgHandoutMaster .sl-mm-prev"); if (!host) return;
        var pages = kind === "notes" ? notesPages(true) : handoutPages(true);
        host.innerHTML = pages[0] || "";
        fitPreview(host);
    }
    function fitPreview(host) { var pg = host.querySelector(".sl-hp"); if (!pg) return; var k = Math.min(host.clientWidth / 794, 1) || .4; pg.style.transform = "scale(" + k + ")"; host.style.height = (1123 * k + 4) + "px"; host.querySelectorAll(".sl-hp-slide > .sl-slide").forEach(scaleSlide); }

    // ------------------------------------------------------------ printable pages (A4 portrait at 96 dpi: 794 × 1123)
    function slideBox(s, no, w) { var W = SL.W(), H = SL.H, h = w * H / W; return "<div class='sl-hp-slide' style='width:" + w + "px;height:" + h + "px' data-k='" + (w / W) + "'>" + SL.slideHtml(s, "thumb", no) + "</div>"; }
    function scaleSlide(sl) { var k = +sl.parentNode.getAttribute("data-k"); sl.style.transform = "scale(" + k + ")"; sl.style.transformOrigin = "0 0"; }
    function hf(o, page, total) {
        var date = o.date ? new Date().toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
        return "<div class='sl-hp-head'><span>" + esc(o.header || "") + "</span><span>" + esc(date) + "</span></div><div class='sl-hp-foot'><span>" + esc(o.footer || "") + "</span><span>" + (o.pageNo ? page + (total ? " / " + total : "") : "") + "</span></div>";
    }
    function visible() { var src = M ? M.real : deck().slides; return src.filter(function (s) { return !s.hidden; }).map(function (s) { return { s: s, no: src.indexOf(s) + 1 }; }); }
    function handoutPages(one) {
        var o = hm(), per = o.per || 3, list = visible(), pages = [], total = Math.ceil(list.length / per);
        for (var p = 0; p < list.length; p += per) {
            var part = list.slice(p, p + per), h = "<div class='sl-hp sl-hp-" + per + "'>" + hf(o, p / per + 1, total) + "<div class='sl-hp-body'>";
            part.forEach(function (x) {
                var w = per === 1 ? 640 : per === 2 ? 520 : per === 3 ? 300 : per === 4 ? 340 : per === 6 ? 330 : 220;
                h += "<div class='sl-hp-item'>" + slideBox(x.s, x.no, w) + (per === 3 && o.lines ? "<div class='sl-hp-lines'><i></i><i></i><i></i><i></i><i></i><i></i></div>" : "") + "</div>";
            });
            pages.push(h + "</div></div>"); if (one) break;
        }
        return pages;
    }
    function notesPages(one) {
        var o = nm(), list = visible(), pages = [];
        list.forEach(function (x, i) {
            if (one && i) return;
            pages.push("<div class='sl-hp sl-hp-notes'>" + hf(o, i + 1, list.length) + "<div class='sl-hp-body'>" + slideBox(x.s, x.no, 600) + "<div class='sl-hp-notes-t'>" + (esc(x.s.notes || "").replace(/\n/g, "<br>") || "<i>No notes for this slide.</i>") + "</div></div></div>");
        });
        return pages;
    }
    function printPages(pages) {
        SL.stopEdit(); SL.close("slFileDialog"); SL.close("dlgPrint");
        var pa = document.getElementById("printArea"); pa.innerHTML = "<div class='sl-hp-print'>" + pages.join("") + "</div>";
        pa.querySelectorAll(".sl-hp-slide > .sl-slide").forEach(scaleSlide);
        document.body.classList.add("sl-printing", "sl-printing-a4");
        setTimeout(function () { window.print(); }, 200);
    }
    window.addEventListener("afterprint", function () { document.body.classList.remove("sl-printing-a4"); });
    on("printHandouts", function (per) { if (per) hm().per = +per; printPages(handoutPages(false)); });
    on("printNotes", function () { printPages(notesPages(false)); });
    on("printOutline", function () {
        var o = hm(), list = visible(), h = "<div class='sl-hp sl-hp-outline'>" + hf(o, 1, 0) + "<div class='sl-hp-body'><ol>";
        list.forEach(function (x) {
            var t = x.s.boxes.filter(function (b) { return b.role === "title"; })[0], rest = x.s.boxes.filter(function (b) { return b.role && b.role !== "title"; });
            var tmp = document.createElement("div");
            h += "<li><b>" + esc((t && (tmp.innerHTML = t.html, tmp.textContent)) || "Slide " + x.no) + "</b>" + rest.map(function (b) { tmp.innerHTML = b.html; return "<div>" + esc(tmp.textContent) + "</div>"; }).join("") + "</li>";
        });
        printPages([h + "</ol></div></div>"]);
    });
    on("printDialog", function () { SL.dlg("dlgPrint"); });
    on("printGo", function () {
        var d = document.getElementById("dlgPrint"), what = d.querySelector("[name=prWhat]:checked"), v = what ? what.value : "slides";
        if (v === "slides") { SL.close("dlgPrint"); VK.handlers.print(); }
        else if (v === "notes") VK.handlers.printNotes();
        else if (v === "outline") VK.handlers.printOutline();
        else VK.handlers.printHandouts(v.split(":")[1]);
    });
    // slides.js has already drawn the deck once, before this file could add the master's pieces: draw it again when there are any
    (function () { var m = deck().master; if (m && ((m.boxes && m.boxes.length) || m.bg || m.styles || m.layouts)) SL.draw(); })();
})();
