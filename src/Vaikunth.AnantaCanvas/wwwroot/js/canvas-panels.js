/* Ananta Canvas · the shapes shelf, the properties panel, layers, comments, pages and every command that changes a look. ES5. */
(function () {
    "use strict";
    var CV = window.CV, VK = window.VK, $ = CV.$, esc = CV.esc, jq = window.jQuery;
    function on(cmd, fn, label, full) { VK.on(cmd, function (a, el) { if (CV.guard()) return; if (CV.editing) CV.endEdit(); var r = fn(a, el); if (label && r !== false) CV.done(label, full); }); }
    CV.on = on;
    CV.say = function (t) { VK.toast(t); };
    CV.win = function (o) { o.foot = o.foot || "<span class='vk-dialog-hint'></span><button type='button' class='vk-btn vk-btn-light' data-x>Close</button>"; var d = VK.splitWindow(o); d.addEventListener("keydown", function (e) { if (e.key !== "Escape") e.stopPropagation(); }); return d; };
    CV.open = function (id) { var d = $(id); if (d && !d.open) d.showModal(); return d; };
    CV.shut = function (id) { VK.closeDialog($(id)); };
    CV.val = function (id) { var e = $(id + "_value"); if (e) return e.value; return String(window.getModernInputValue("#" + id) || "").trim(); };
    var quiet = false;
    CV.setVal = function (id, v) { quiet = true; try { if ($(id + "_value")) window.setModernDropdownWithLabelValue("#" + id, String(v == null ? "" : v)); else window.setModernInputValue("#" + id, v == null ? "" : String(v)); } finally { quiet = false; } };
    CV.fill = function (id, list, v) { quiet = true; try { window.setModernDropdownWithLabelData("#" + id, list.map(function (o) { return typeof o === "string" ? { value: o, text: o } : o.value != null ? o : { value: o[0], text: o[1] }; }), v == null ? "" : String(v)); } finally { quiet = false; } };
    CV.whenPicked = function (id, fn) { jq(document).on("change", "#" + id + "_value", function () { if (!quiet) fn(this.value); }); };
    CV.isQuiet = function () { return quiet; };
    VK.themePalette = function () { var t = CV.theme(); return [t.tx].concat(t.a); };

    // ============================================================ looks: words, fills, lines
    function sty(o) { return (o.st = o.st || {}); }
    /** Changes the look of what is chosen; with nothing chosen, the look of the next shapes. */
    function look(fn, lineFn) {
        var s = CV.selected().filter(function (o) { return !CV.locked(o); });
        if (!s.length) { if (CV.sel.length) { VK.toast("This is locked. Unlock it first.", "warning"); return false; } CV.preset = CV.preset || {}; fn({ st: CV.preset }); VK.toast("New shapes will look like this. Press Esc, then Look > Back to the theme, to stop."); return false; }
        s.forEach(function (o) { if (o.a) { if (lineFn) lineFn(o); } else fn(o); if (o.st) { for (var k in o.st) if (o.st[k] == null) delete o.st[k]; if (!Object.keys(o.st).length) delete o.st; } });
    }
    function inRuns(o, k) { if (o.rt) o.rt.forEach(function (r) { delete r[k]; }); }
    var EX = { b: "bold", i: "italic", u: "underline", k: "strikeThrough", sup: "superscript", sub: "subscript" };
    VK.on("fmt", function (a) {
        if (CV.guard()) return; var p = a.split(":"), k = p[0], v = p[1];
        if (CV.editing && EX[k]) { document.execCommand(EX[k]); return; } if (CV.editing) CV.endEdit();
        if (k === "sup" || k === "sub") { VK.toast("Double-click the shape and choose the letters first."); return; }
        var one = CV.selected()[0]; if (!one) { VK.toast("Choose a shape first."); return; }
        if (k === "clear") { look(function (o) { var q = o.st || {}; ["ff", "fs", "b", "i", "u", "k", "c", "al", "va", "ls", "li", "fit", "up"].forEach(function (n) { delete q[n]; }); if (o.rt) { o.text = CV.plain(o); delete o.rt; } }, function (o) { var q = o.st || {}; ["ff", "fs", "b", "i", "c"].forEach(function (n) { delete q[n]; }); }); CV.done("Plain words"); return; }
        var lk = one.a ? CV.lineLook(one) : CV.look(one);
        function set(key, val, same) { return function (o) { sty(o)[key] = val; if (same) inRuns(o, same); if (!o.a) CV.grow(o); }; }
        if (/^[biuk]$/.test(k)) { var f = set(k, lk[k] ? 0 : 1, k); look(f, f); }
        else if (k === "grow" || k === "shrink") { var g = function (o) { var z = (o.a ? CV.lineLook(o) : CV.look(o)).fs, S = [8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 40, 48, 60, 72, 96], n = k === "grow" ? S.filter(function (q) { return q > z; })[0] || 120 : S.filter(function (q) { return q < z; }).pop() || 7; set("fs", n, "z")(o); }; look(g, g); }
        else if (k === "al" || k === "va") look(set(k, v)); else if (k === "li") look(set("li", (one.st || {}).li === v ? null : v));
        else if (k === "ls") look(set("ls", { 1: 1.3, 1.3: 1.6, 1.6: 2, 2: 1 }[lk.ls] || 1.3)); else if (k === "fit" || k === "up") look(set(k, (one.st || {})[k] ? null : 1));
        CV.done("Words");
    });
    function words(key, run, css) { return function (v) { if (CV.guard()) return; if (CV.editing) { document.execCommand("styleWithCSS", false, true); if (css === "color") document.execCommand("foreColor", false, v); else { document.execCommand("fontSize", false, 7); [].forEach.call($("cvEdit").querySelectorAll("[style*='xxx-large'],font[size='7']"), function (n) { n.removeAttribute("size"); n.style[css] = css === "fontSize" ? v + "px" : v; }); } CV.placeEdit(); return; } var f = function (o) { sty(o)[key] = key === "fs" ? +v : v; inRuns(o, run); if (!o.a) CV.grow(o); }; if (look(f, f) !== false) CV.done("Words"); }; }
    VK.on("fontName", words("ff", "f", "fontFamily")); VK.on("fontSize", words("fs", "z", "fontSize")); VK.on("shTextColor", words("c", "c", "color"));
    on("shFill", function (v) { return look(function (o) { sty(o).f = v; delete o.st.g2; }, function (o) { sty(o).s = v; }); }, "Fill colour");
    on("shLine", function (v) { return look(function (o) { sty(o).s = v; }, function (o) { sty(o).s = v; }); }, "Line colour");
    on("noFill", function () { return look(function (o) { sty(o).f = "none"; }); }, "No fill");
    on("lineW", function (v) { return look(function (o) { if (+v) { sty(o).w = +v; if (o.st.s === "none") delete o.st.s; } else sty(o).s = "none"; }, function (o) { sty(o).w = +v || 1; }); }, "Line");
    on("lineDash", function (v) { var f = function (o) { sty(o).d = v === "solid" ? null : v; }; return look(f, f); }, "Line pattern");
    on("effect", function (v) { var p = v.split(":"); return look(function (o) { sty(o)[p[0]] = +p[1] === 1 && p[0] === "o" ? null : +p[1]; }, function (o) { if (p[0] === "o") sty(o).o = +p[1]; }); }, "Effect");
    on("plainLook", function () { CV.preset = null; CV.linePreset = null; if (!CV.sel.length) { VK.toast("New shapes follow the theme again."); return false; } CV.selected().forEach(function (o) { delete o.st; if (o.rt) { o.text = CV.plain(o); delete o.rt; } }); }, "Back to the theme");
    on("lineKind", function (k) { var l = CV.selLines(); if (!l.length) { l = CV.page().lines; CV.doc.set.lineKind = k; } l.forEach(function (o) { o.k = k; delete o.pts; delete o.arc; }); }, "Line kind");
    on("bridges", function () { CV.doc.set.bridges = CV.doc.set.bridges === 0 ? 1 : 0; }, "Bridges", true);
    VK.on("glueToggle", function () { CV.show.glue = CV.show.glue ? 0 : 1; CV.keepShow(); marks(); VK.toast(CV.show.glue ? "Lines stick to shapes." : "Lines stay where you put them."); });

    // ------------------------------------------------------------ themes and ready styles
    function themeThumb(k) {
        var was = CV.doc.theme; CV.doc.theme = k; var t = CV.theme(), a = CV.make("start", 6, 10, { w: 44, h: 20, id: "t1" + k }), b = CV.make("step", 62, 8, { w: 44, h: 24, id: "t2" + k }), c = CV.make("decision", 34, 38, { w: 44, h: 26, id: "t3" + k }), h = "";
        [a, b, c].forEach(function (s) { s.st = { w: Math.min(t.w, 2) }; h += CV.shapeSvg(s, { noText: 1, badges: false }).replace(/data-id='[^']*'/, ""); }); CV.doc.theme = was;
        return "<svg viewBox='0 0 112 70' width='112' height='70' aria-hidden='true'><rect width='112' height='70' fill='" + (t.page || "#FFFFFF") + "'/>" + h + "</svg>";
    }
    function themes() { var h = CV.themeList.map(function (k) { return "<button type='button' data-cmd='theme' data-arg='" + k + "' class='" + (CV.doc.theme === k ? "on" : "") + "'>" + themeThumb(k) + "<span>" + esc(CV.themes[k].name) + "</span></button>"; }).join(""); if (CV.doc.own) h = "<button type='button' data-cmd='theme' data-arg='own' class='" + (CV.doc.theme === "own" ? "on" : "") + "'>" + themeThumb("own") + "<span>Our colours</span></button>" + h; $("cvThemes").innerHTML = h; }
    var STY = []; [1, 2, 3, 4, 5, 6].forEach(function (n) { STY.push(["Light " + n, { f: "a" + n + "+82", s: "a" + n }]); }); [1, 2, 3, 4, 5, 6].forEach(function (n) { STY.push(["Middle " + n, { f: "a" + n + "+55", s: "a" + n + "-15" }]); }); [1, 2, 3, 4, 5, 6].forEach(function (n) { STY.push(["Solid " + n, { f: "a" + n, s: "none" }]); }); [1, 2, 3, 4, 5, 6].forEach(function (n) { STY.push(["Outline " + n, { f: "none", s: "a" + n, w: 2.25 }]); }); [1, 2, 3, 4, 5, 6].forEach(function (n) { STY.push(["Raised " + n, { f: "a" + n + "+20", s: "none", g: 1, sh: 1 }]); }); [1, 2, 3, 4, 5, 6].forEach(function (n) { STY.push(["Sketch " + n, { f: "a" + n + "+88", s: "a" + n + "-25", d: "dash" }]); });
    function styles() { $("cvStyles").innerHTML = STY.map(function (q, i) { return "<button type='button' data-cmd='style' data-arg='" + i + "' title='" + q[0] + "'>" + CV.thumb("step", 58, 38, CV.make("step", 0, 0, { w: 78, h: 46, text: "Aa", st: CV.copy(q[1]) })).replace("</svg>", "<text x='39' y='29' text-anchor='middle' font-size='16' font-weight='600' fill='" + CV.look(CV.make("step", 0, 0, { st: q[1] })).c + "'>Aa</text></svg>") + "</button>"; }).join(""); }
    on("style", function (i) { return look(function (o) { var st = sty(o); ["f", "s", "w", "d", "g", "g2", "sh", "c"].forEach(function (k) { delete st[k]; }); CV.mergeStyle(st, CV.copy(STY[+i][1])); }, function (o) { sty(o).s = "a" + (+i % 6 + 1); }); }, "Style");
    CV.setTheme = function (k) { CV.doc.theme = k; CV.clearMeasure(); CV.done("Theme", true); themes(); styles(); shelf(); if (CV.pagesBar) CV.pagesBar(); };
    on("theme", function (k) { CV.setTheme(k); });
    on("handDrawn", function () { var t = CV.theme(); if (t.hand) CV.setTheme(CV.doc.set.before || "lotus"); else { CV.doc.set.before = CV.doc.theme; CV.setTheme("hand"); } });
    on("ownTheme", function () {
        var t = CV.doc.own || CV.theme(), names = ["Main", "Second", "Good", "Warning", "Cool", "Accent"]; $("cvOwn").innerHTML = t.a.map(function (c, i) { return "<label class='vk-field'>" + names[i] + "<input type='color' data-i='" + i + "' value='" + c.toLowerCase() + "'></label>"; }).join(""); CV.setVal("hFont", t.font || "Inter"); CV.setVal("hRd", String(t.rd || 0)); CV.open("themeDialog");
    });
    on("themeSave", function () { var t = CV.copy(CV.themes[CV.doc.theme] || CV.themes.lotus); [].forEach.call($("cvOwn").querySelectorAll("input"), function (i) { t.a[+i.getAttribute("data-i")] = i.value.toUpperCase(); }); t.name = "Our colours"; t.key = "own"; t.font = CV.val("hFont"); t.rd = +CV.val("hRd"); t.ln = CV.mix(t.a[0], "#000000", .1); t.line = "a1"; CV.doc.own = t; CV.shut("themeDialog"); CV.setTheme("own"); });

    // ------------------------------------------------------------ pages
    var PAPER = { A5: [21, 14.8], A4: [29.7, 21], A3: [42, 29.7], A2: [59.4, 42], A1: [84.1, 59.4], A0: [118.9, 84.1], Letter: [27.94, 21.59], Legal: [35.56, 21.59], Wide: [33.87, 19.05] }, CM = 96 / 2.54;
    CV.PAPER = PAPER;
    CV.printPage = function () { var p = PAPER[CV.doc.set.paper] || PAPER.A4, pg = CV.page(), wide = pg.w >= pg.h; return { w: Math.round((wide ? p[0] : p[1]) * CM), h: Math.round((wide ? p[1] : p[0]) * CM) }; };
    on("pageBg", function (k) { var pg = CV.page(), b = pg.bg || {}; if (k === "none") delete pg.bg; else { pg.bg = { k: k }; if (b.c) pg.bg.c = b.c; } }, "Background", true);
    on("pageBr", function (k) { var pg = CV.page(), b = pg.br || {}; if (k === "none") delete pg.br; else pg.br = CV.mergeStyle(CV.copy(b), { k: k, by: b.by || VK.me || "" }); }, "Heading and frame", true);
    on("pageBgPic", function () { CV.pickPicture(function (key) { var pg = CV.page(); pg.bg = { img: key, io: .35 }; CV.done("Background picture", true); }); });
    on("pageSetup", function () {
        var pg = CV.page(), cm = function (n) { return (n / CM).toFixed(1).replace(/\.0$/, ""); }, size = "Own"; for (var k in PAPER) { var p = PAPER[k]; if (Math.abs(Math.max(pg.w, pg.h) - p[0] * CM) < 4 && Math.abs(Math.min(pg.w, pg.h) - p[1] * CM) < 4) size = k; }
        CV.setVal("sName", pg.name); CV.setVal("sSize", size); CV.setVal("sDir", pg.w >= pg.h ? "l" : "p"); CV.setVal("sWd", cm(pg.w)); CV.setVal("sHt", cm(pg.h)); CV.setVal("sScale", pg.scale ? pg.scale.n || "" : ""); CV.setVal("sUnit", pg.scale ? pg.scale.u : "m"); CV.setVal("sGrid", String(pg.grid || 24));
        CV.setVal("sHead", pg.br ? pg.br.k : ""); CV.setVal("sTitle", pg.br && pg.br.t && pg.br.t !== "{{title}}" ? pg.br.t : ""); CV.setVal("sFoot", pg.br && pg.br.ft != null ? pg.br.ft : ""); CV.fill("sUnder", [["", "None"]].concat(CV.doc.pages.filter(function (q) { return q !== pg && q.back; }).map(function (q) { return [q.id, q.name]; })), pg.under || "");
        window.setModernCheckboxValue("#sGrow", !pg.fixed); window.setModernCheckboxValue("#sAll", false); CV.open("pageDialog");
    });
    CV.whenPicked("sSize", function (v) { var p = PAPER[v]; if (!p) return; var l = CV.val("sDir") !== "p"; CV.setVal("sWd", l ? p[0] : p[1]); CV.setVal("sHt", l ? p[1] : p[0]); });
    CV.whenPicked("sDir", function () { var a = parseFloat(CV.val("sWd")), b = parseFloat(CV.val("sHt")), l = CV.val("sDir") === "l"; if (l !== a >= b) { CV.setVal("sWd", b); CV.setVal("sHt", a); } });
    on("pageApply", function () {
        var one = CV.page(), all = window.getModernCheckboxValue("#sAll"), w = parseFloat(CV.val("sWd")), h = parseFloat(CV.val("sHt")), sc = CV.val("sScale"), u = CV.val("sUnit"), head = CV.val("sHead"), t = CV.val("sTitle"), ft = CV.val("sFoot"); if (!(w > 2) || !(h > 2) || w > 500 || h > 500) { VK.toast("Type a width and height between 2 and 500 cm.", "warning"); return; }
        one.name = CV.val("sName") || one.name; if (CV.PAPER[CV.val("sSize")]) CV.doc.set.paper = CV.val("sSize");
        (all ? CV.doc.pages : [one]).forEach(function (pg) {
            pg.w = Math.round(w * CM); pg.h = Math.round(h * CM); pg.grid = +CV.val("sGrid"); if (window.getModernCheckboxValue("#sGrow")) delete pg.fixed; else pg.fixed = 1; if (sc) pg.scale = { px: 100 * +sc.split(":")[0] / +sc.split(":")[1] * CM, u: u, n: sc }; else delete pg.scale;
            if (head) { pg.br = CV.mergeStyle(CV.copy(pg.br || {}), { k: head, by: (pg.br || {}).by || VK.me || "" }); if (t) pg.br.t = t; else delete pg.br.t; if (ft) pg.br.ft = ft; else delete pg.br.ft; } else delete pg.br; var un = CV.val("sUnder"); if (un && pg.id !== un) pg.under = un; else delete pg.under;
        });
        CV.shut("pageDialog"); CV.done("Page setup", true); CV.pagesBar(); CV.fit();
    });
    CV.goPage = function (i, keep) { if (CV.editing) CV.endEdit(); if (i < 0 || i >= CV.doc.pages.length) return; CV.pi = i; CV.sel = []; CV.inside = null; CV.render(true); CV.pagesBar(); if (CV.onSelect) CV.onSelect(); if (!keep) CV.fit(); if (CV.onPage) CV.onPage(); };
    CV.addPage = function (o, at) { var n = 1; while (CV.doc.pages.some(function (p) { return p.name === "Page " + n; })) n++; var was = CV.page(), pg = CV.blankPage("Page " + n, o); if (!o || !o.w) { pg.w = PAPER.A4 && was.w >= was.h ? CV.A4.w : CV.A4.h; pg.h = was.w >= was.h ? CV.A4.h : CV.A4.w; } ["grid", "scale", "under", "bg"].forEach(function (k) { if (was[k] && pg[k] == null) pg[k] = CV.copy(was[k]); }); CV.doc.pages.splice(at == null ? CV.pi + 1 : at, 0, pg); return pg; };
    on("pageAdd", function () { var pg = CV.addPage(); CV.goPage(CV.doc.pages.indexOf(pg)); CV.done("New page", true); });
    CV.copyPage = function (p) { var c = CV.copy(JSON.parse(CV.json(p))), map = {}; c.id = CV.uid("p"); c.name = p.name + " copy"; c.shapes.forEach(function (s) { map[s.id] = CV.uid(); s.id = map[s.id]; }); c.lines.forEach(function (l) { l.id = CV.uid("l"); if (l.a.s) l.a.s = map[l.a.s]; if (l.b.s) l.b.s = map[l.b.s]; }); c.comments = []; return c; };
    on("pageCopy", function () { var c = CV.copyPage(CV.page()); CV.doc.pages.splice(CV.pi + 1, 0, c); CV.goPage(CV.pi + 1); CV.done("Copy page", true); });
    on("pageBack", function () { var pg = CV.page(), b = CV.addPage({ name: "Background", back: 1, w: pg.w, h: pg.h }, CV.doc.pages.length); delete b.under; CV.doc.pages.forEach(function (q) { if (!q.back && !q.under) q.under = b.id; }); CV.goPage(CV.doc.pages.length - 1); CV.done("Background page", true); VK.toast("What you draw here shows behind every page: a logo, a frame or a stamp."); });
    on("subPage", function () {
        var pg = CV.page(), s = CV.selShapes().filter(function (o) { return !CV.def(o).box; }); if (!s.length) { VK.toast("Choose the steps that should move to a page of their own."); return; }
        var ids = {}, b = CV.bounds(s), n = CV.addPage({ name: (CV.plain(s[0]) || "Details").split("\n")[0].slice(0, 30) + " details" }), box = CV.make("subflow", Math.round(b.x + b.w / 2 - 80), Math.round(b.y + b.h / 2 - 32), { w: 160, h: 64, text: n.name, link: { k: "page", v: n.id } }); s.forEach(function (o) { ids[o.id] = 1; });
        n.shapes = pg.shapes.filter(function (o) { return ids[o.id]; }); pg.shapes = pg.shapes.filter(function (o) { return !ids[o.id]; }); n.lines = []; var keep = [];
        pg.lines.forEach(function (l) { var A = ids[l.a.s], B = ids[l.b.s]; if (A && B) n.lines.push(l); else { if (A) { l.a = { s: box.id }; delete l.pts; } if (B) { l.b = { s: box.id }; delete l.pts; } keep.push(l); } }); pg.lines = keep; pg.shapes.push(box); n.shapes.forEach(function (o) { o.x -= b.x - 60; o.y -= b.y - 60; delete o.ly; }); n.lines.forEach(function (l) { delete l.pts; delete l.ly; });
        CV.sel = [box.id]; CV.done("Details page", true); CV.pagesBar(); VK.toast("The steps are on the page “" + n.name + "”. Ctrl+click the box to go there.");
    });
    CV.pagesBar = function () {
        var t = $("cvTabs"); t.innerHTML = CV.doc.pages.map(function (p, i) { return "<button type='button' role='tab' draggable='true' aria-selected='" + (i === CV.pi) + "' class='cv-tab" + (i === CV.pi ? " on" : "") + (p.back ? " back" : "") + "' data-i='" + i + "' title='" + esc(p.name) + "'><span translate='no'>" + esc(p.name) + "</span>" + (i === CV.pi && !CV.readOnly ? "<i class='fa fa-caret-down' data-m='1' title='Rename, move, delete'></i>" : "") + "</button>"; }).join("") + (CV.readOnly ? "" : "<button type='button' class='cv-tab-add' data-cmd='pageAdd' title='New page' aria-label='New page'><i class='fa fa-plus'></i></button>"); status();
    };
    $("cvTabs").addEventListener("click", function (e) { var b = e.target.closest(".cv-tab"); if (!b) return; var i = +b.getAttribute("data-i"); if (e.target.getAttribute("data-m")) { e.stopPropagation(); pageMenu(e, i); return; } if (i !== CV.pi) CV.goPage(i); });
    $("cvTabs").addEventListener("dblclick", function (e) { var b = e.target.closest(".cv-tab"); if (b && !CV.readOnly) rename(+b.getAttribute("data-i")); });
    $("cvTabs").addEventListener("contextmenu", function (e) { var b = e.target.closest(".cv-tab"); if (b) { e.preventDefault(); pageMenu(e, +b.getAttribute("data-i")); } });
    $("cvTabs").addEventListener("wheel", function (e) { this.scrollLeft += e.deltaY || e.deltaX; e.preventDefault(); }, { passive: false });
    var dragTab = null; $("cvTabs").addEventListener("dragstart", function (e) { var b = e.target.closest(".cv-tab"); dragTab = b ? +b.getAttribute("data-i") : null; }); $("cvTabs").addEventListener("dragover", function (e) { if (dragTab != null) e.preventDefault(); });
    $("cvTabs").addEventListener("drop", function (e) { var b = e.target.closest(".cv-tab"); if (dragTab == null || !b || CV.guard()) return; e.preventDefault(); movePage(dragTab, +b.getAttribute("data-i")); dragTab = null; });
    function movePage(a, b) { if (a === b || b < 0 || b >= CV.doc.pages.length) return; var cur = CV.page(), p = CV.doc.pages.splice(a, 1)[0]; CV.doc.pages.splice(b, 0, p); CV.pi = CV.doc.pages.indexOf(cur); CV.done("Move page", true); CV.pagesBar(); }
    function rename(i) { var b = $("cvTabs").querySelector("[data-i='" + i + "']"), p = CV.doc.pages[i], n = document.createElement("input"); n.className = "cv-tabname"; n.maxLength = 60; n.value = p.name; b.innerHTML = ""; b.appendChild(n); n.focus(); n.select(); function ok() { var v = n.value.trim(); n.onblur = null; if (v && v !== p.name) { p.name = v; CV.done("Rename page", true); } CV.pagesBar(); } n.onblur = ok; n.onkeydown = function (e) { e.stopPropagation(); if (e.key === "Enter") ok(); if (e.key === "Escape") { n.onblur = null; CV.pagesBar(); } }; }
    function pageMenu(e, i) {
        if (CV.readOnly) return; if (i !== CV.pi) CV.goPage(i, true); var p = CV.doc.pages[i];
        CV.menu(e.clientX, e.clientY, [["pencil", "Rename", function () { rename(i); }], ["files-o", "Make a copy", "pageCopy"], ["file-text-o", "Page setup", "pageSetup"], ["arrow-left", "Move left", function () { movePage(i, i - 1); }, i === 0], ["arrow-right", "Move right", function () { movePage(i, i + 1); }, i === CV.doc.pages.length - 1], ["clone", p.back ? "Use as a normal page" : "Use as a background", function () { if (p.back) { delete p.back; CV.doc.pages.forEach(function (q) { if (q.under === p.id) delete q.under; }); } else p.back = 1; CV.done("Background page", true); CV.pagesBar(); }], 0, ["trash-o", "Delete page", function () { CV.dropPage(i); }, CV.doc.pages.length < 2]]);
    }
    CV.dropPage = function (i) { if (CV.doc.pages.length < 2) return; var p = CV.doc.pages[i]; CV.doc.pages.splice(i, 1); CV.doc.pages.forEach(function (q) { if (q.under === p.id) delete q.under; }); CV.pi = Math.min(CV.pi, CV.doc.pages.length - 1); CV.sel = []; CV.done("Delete page", true); CV.pagesBar(); CV.fit(); VK.toast("“" + p.name + "” is deleted. Undo brings it back."); };

    // ============================================================ menus at the pointer
    CV.menu = function (x, y, items) {
        var old = $("cvMenu"); if (old) old.remove(); var m = document.createElement("div"); m.id = "cvMenu"; m.className = "cv-menu"; m.setAttribute("role", "menu");
        m.innerHTML = items.map(function (q, i) { return !q ? "<hr>" : "<button type='button' role='menuitem' data-i='" + i + "'" + (q[3] ? " disabled" : "") + "><i class='fa fa-" + q[0] + "'></i><span>" + esc(q[1]) + "</span>" + (q[4] ? "<kbd>" + esc(q[4]) + "</kbd>" : "") + "</button>"; }).join(""); document.body.appendChild(m);
        m.style.left = Math.max(6, Math.min(innerWidth - m.offsetWidth - 6, x)) + "px"; m.style.top = Math.max(6, Math.min(innerHeight - m.offsetHeight - 6, y)) + "px";
        function shut(e) { if (e && m.contains(e.target)) return; m.remove(); document.removeEventListener("pointerdown", shut, true); document.removeEventListener("keydown", key, true); } function key(e) { var b = [].slice.call(m.querySelectorAll("button:not([disabled])")), i = b.indexOf(document.activeElement); if (e.key === "Escape") { shut(); e.stopPropagation(); } else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); b[(i + (e.key === "ArrowDown" ? 1 : -1) + b.length) % b.length].focus(); } }
        document.addEventListener("pointerdown", shut, true); document.addEventListener("keydown", key, true);
        m.addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; shut(); var q = items[+b.getAttribute("data-i")]; if (typeof q[2] === "function") q[2](); else { var p = q[2].split("|"); VK.handlers[p[0]](p[1]); } }); return m;
    };
    $("cvView").addEventListener("contextmenu", function (e) {
        if (e.target.closest("#cvEdit")) return; e.preventDefault(); if (CV.readOnly) return; var it = e.target.closest("[data-id]"), id = it && it.getAttribute("data-id"), o = id && CV.get(id), h = e.target.closest("[data-h='guide']");
        if (h) { CV.menu(e.clientX, e.clientY, [["trash-o", "Remove this guide", function () { var pg = CV.page(); pg.guides.splice(+h.getAttribute("data-i"), 1); CV.done("Guide"); }], ["trash-o", "Remove all guides", function () { delete CV.page().guides; CV.done("Guides"); }]]); return; }
        if (o && CV.sel.indexOf(id) < 0) CV.select(CV.withGroup(o)); var many = CV.sel.length > 1;
        if (!o) { CV.menu(e.clientX, e.clientY, [["clipboard", "Paste", "cv-paste", 0, "Ctrl+V"], ["check-square-o", "Choose everything", "cv-selAll", 0, "Ctrl+A"], ["magic", "Tidy the page", "autoArrange"], ["commenting-o", "Comment on this page", "comment"], 0, ["file-text-o", "Page setup", "pageSetup"], ["arrows-alt", "Fit the page", "fit"]]); return; }
        if (o.a) { CV.menu(e.clientX, e.clientY, [["font", "Words on the line", function () { CV.edit(o); }], ["level-up", "With corners", "lineKind|elbow"], ["minus", "Straight", "lineKind|straight"], ["circle-o-notch", "Curved", "lineKind|curve"], ["exchange", "Turn round", "cv-turnround"], ["random", "Find the way again", "cv-reroute"], 0, ["plus-square-o", "Put a step in the middle", function () { var m = CV.along(o, CV.page(), .5), s = CV.insert("step", m.x, m.y); CV.dropOnLine(s); CV.done("Add shape", true); CV.select(s.id); CV.edit(s); }], ["trash-o", "Delete", "cv-del", 0, "Del"]]); return; }
        var d = CV.def(o); CV.menu(e.clientX, e.clientY, [["font", "Change the words", function () { CV.edit(o); }, many, "F2"], d.rows ? ["list", "Edit rows", "rowsEdit"] : o.lanes ? ["columns", "Lanes and phases", "lanesEdit"] : ["exchange", "Change shape", "changeShape"], ["files-o", "Copy", "cv-copy", 0, "Ctrl+C"], ["clone", "Duplicate", "cv-dup", 0, "Ctrl+D"], 0, many ? ["object-group", "Group", "cv-group", 0, "Ctrl+G"] : ["object-ungroup", "Ungroup", "cv-ungroup", !o.g], ["step-forward", "To the front", "cv-order|front"], ["step-backward", "To the back", "cv-order|back"], [o.lk ? "unlock" : "lock", o.lk ? "Unlock" : "Lock", "cv-lock", 0, "Ctrl+L"], 0, ["id-card-o", "Details", "panel|data"], ["link", "Open on click", "linkOpen"], ["commenting-o", "Comment", "comment"], ["star-o", "Keep as my shape", "saveMine"], 0, ["trash-o", "Delete", "cv-del", 0, "Del"]]);
    });

    // ============================================================ the shapes shelf
    var PACKS = { "": ["flow", "basic", "arrows", "callout", "areas"], flow: ["flow", "basic", "arrows", "callout"], lanes: ["areas", "flow", "callout", "basic"], org: ["people", "callout", "basic"], network: ["network", "cloudtech", "rack", "rack2", "areas", "callout"], floor: ["rooms", "openings", "furniture", "homeplan", "seats", "kitchen", "wiring", "plumb", "safety", "callout"], project: ["project", "flow", "callout", "business"], mind: ["business", "marks", "callout", "basic"], bpmn: ["bpm", "bpm2", "areas", "callout"], uml: ["uml", "callout", "areas"], er: ["er", "callout", "areas"], fault: ["fault", "callout"], screens: ["screens", "callout", "basic"], value: ["value", "arrows", "callout"], electric: ["electric", "elec2", "logic", "basic"], plant: ["plant", "instr", "plumb", "arrows", "callout"], dataflow: ["dataflow", "basic", "callout"], business: ["business", "method", "arrows", "basic", "callout"], site: ["site", "callout"], society: ["society", "flow", "callout", "marks"], land: ["garden", "roads", "vehicles", "sports", "callout"], machine: ["steel", "fasten", "machine", "callout"], board: ["marks", "callout", "people", "basic"] }, open = {}, recent = [];
    try { recent = JSON.parse(localStorage.getItem("vk-cv-recent") || "[]"); } catch (x) { }
    CV.mine = []; try { CV.mine = JSON.parse(localStorage.getItem("vk-cv-mine") || "[]"); } catch (x) { }
    CV.used = function (t) { recent = [t].concat(recent.filter(function (q) { return q !== t; })).slice(0, 9); try { localStorage.setItem("vk-cv-recent", JSON.stringify(recent)); } catch (x) { } var g = $("cvPacks").querySelector("[data-pack='recent'] .cv-pg"); if (g) g.innerHTML = recent.map(tile).join(""); };
    function tile(t) { var d = CV.defs[t]; return d ? "<button type='button' class='cv-tile' draggable='true' data-t='" + t + "' title='" + esc(d.name) + "'>" + CV.thumb(t, 56, 38) + "<span>" + esc(d.name) + "</span></button>" : ""; }
    CV.packs = function () { var p = CV.doc.set.packs || PACKS[CV.doc.kind] || PACKS[""]; return p; };
    function pack(id, name, body, on) { return "<section class='cv-pack" + (on ? " on" : "") + "' data-pack='" + id + "'><button type='button' class='cv-ph' aria-expanded='" + !!on + "'><i class='fa fa-chevron-right'></i>" + esc(name) + "</button><div class='cv-pg'>" + (on ? body() : "") + "</div></section>"; }
    function bodyOf(id) { if (id === "recent") return recent.map(tile).join(""); if (id === "mine") return CV.mine.map(function (m, i) { return "<button type='button' class='cv-tile' draggable='true' data-mine='" + i + "' title='" + esc(m.name) + "'>" + m.pic + "<span translate='no'>" + esc(m.name) + "</span><i class='fa fa-times' data-drop='" + i + "' title='Remove'></i></button>"; }).join(""); return CV.by(CV.cats, id).types.map(tile).join(""); }
    function shelf() {
        var q = String((window.getModernInputValue("#cvFind") || "")).trim().toLowerCase(), h = "";
        if (q) { var ws = q.split(/\s+/), hit = []; CV.cats.forEach(function (c) { if (c.group === "Hidden") return; c.types.forEach(function (t) { var d = CV.defs[t], hay = (d.name + " " + (d.kw || "") + " " + c.name).toLowerCase(); if (ws.every(function (w) { return hay.indexOf(w) >= 0; })) hit.push([d.name.toLowerCase().indexOf(q) === 0 ? 0 : 1, t]); }); }); hit.sort(function (a, b) { return a[0] - b[0]; }); h = hit.length ? "<div class='cv-pg on'>" + hit.slice(0, 90).map(function (x) { return tile(x[1]); }).join("") + "</div>" : "<p class='cv-none'>No shape has that name. Try another word.</p>"; }
        else { var p = CV.packs(); if (recent.length) h += pack("recent", "Used lately", function () { return bodyOf("recent"); }, open.recent !== false && recent.length > 2 && open.recent); if (CV.mine.length) h += pack("mine", "My shapes", function () { return bodyOf("mine"); }, open.mine); h += p.map(function (id, i) { var c = CV.by(CV.cats, id); return c ? pack(id, c.name, function () { return bodyOf(id); }, open[id] == null ? i === 0 : open[id]) : ""; }).join("") + "<button type='button' class='cv-more' data-cmd='morePacks'><i class='fa fa-plus'></i> More shapes</button>"; }
        $("cvPacks").innerHTML = h;
    }
    CV.shelf = shelf;
    $("cvPacks").addEventListener("click", function (e) {
        var hd = e.target.closest(".cv-ph"), dr = e.target.getAttribute("data-drop"), t = e.target.closest(".cv-tile"); if (dr != null) { CV.mine.splice(+dr, 1); keepMine(); shelf(); return; }
        if (hd) { var s = hd.parentNode, id = s.getAttribute("data-pack"), on = !s.classList.contains("on"); open[id] = on; s.classList.toggle("on", on); hd.setAttribute("aria-expanded", on); if (on) s.querySelector(".cv-pg").innerHTML = bodyOf(id); return; }
        if (t) { if (t.hasAttribute("data-mine")) putMine(+t.getAttribute("data-mine")); else CV.addShape(t.getAttribute("data-t")); $("cvView").focus({ preventScroll: true }); }
    });
    jq(document).on("input", "#cvFind", function () { shelf(); }); jq(document).on("keydown", "#cvFind", function (e) { if (e.key === "Enter") { var f = $("cvPacks").querySelector(".cv-tile"); if (f) f.click(); } e.stopPropagation(); });
    $("cvPacks").addEventListener("dragstart", function (e) { var t = e.target.closest(".cv-tile"); if (!t) return; CV.dragShape = t.hasAttribute("data-mine") ? { mine: +t.getAttribute("data-mine") } : { t: t.getAttribute("data-t") }; e.dataTransfer.setData("text/plain", t.title); e.dataTransfer.effectAllowed = "copy"; });
    $("cvPacks").addEventListener("dragend", function () { CV.dragShape = null; });
    $("cvView").addEventListener("dragover", function (e) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; });
    $("cvView").addEventListener("drop", function (e) {
        e.preventDefault(); if (CV.guard()) return; var p = CV.at(e), d = CV.dragShape, f = e.dataTransfer.files; CV.dragShape = null; if (f && f.length) { [].forEach.call(f, function (x) { if (/^image\//.test(x.type) && !/svg/.test(x.type)) CV.addPicture(x, p); else if (CV.importFile) CV.importFile(x); }); return; } if (!d) return;
        if (d.mine != null) { putMine(d.mine, p); return; } var s = CV.insert(d.t, p.x, p.y), into = CV.shapeAt(p.x, p.y, s.id, true); CV.toWall(s); CV.dropOnLine(s); if (into && CV.def(into).list) { s.x = into.x + 10; CV.stackList(into); } CV.done("Add " + CV.defs[d.t].name, true); CV.select(s.id); CV.used(d.t); $("cvView").focus({ preventScroll: true });
    });
    function keepMine() { try { localStorage.setItem("vk-cv-mine", JSON.stringify(CV.mine)); } catch (x) { VK.toast("My shapes is full. Remove one first.", "warning"); } }
    function putMine(i, p) { if (CV.guard()) return; var m = CV.mine[i]; if (!m) return; var b = CV.bounds(m.c.shapes), r = $("cvView").getBoundingClientRect(); p = p || CV.at({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }); var ids = CV.putClip(m.c, Math.round(p.x - b.x - b.w / 2), Math.round(p.y - b.y - b.h / 2)); CV.done("Add " + m.name, true); CV.select(ids); }
    on("saveMine", function () {
        if (!CV.need(1)) return; var c = CV.clip(CV.selected()), b = CV.bounds(CV.selected()), pic = CV.svg(CV.page(), { only: CV.sel, clear: 1, area: { x: b.x - 6, y: b.y - 6, w: b.w + 12, h: b.h + 12 } }).replace("<svg ", "<svg class='cv-th' ").replace(/ width='[^']*' height='[^']*'>/, " width='56' height='38'>").replace(/ data-id='[^']*'/g, ""), d = CV.win({ id: "cvMineWin", title: "Keep as my shape", icon: "star-o", width: 420, sub: "It stays on the shelf under My shapes, for every diagram on this computer", body: "<label class='vk-field'>Name<input type='text' maxlength='40' value='" + esc((CV.plain(CV.selShapes()[0] || {}) || "My shape").split("\n")[0].slice(0, 40)) + "'></label>", foot: "<button type='button' class='vk-btn vk-btn-light' data-x>Cancel</button><button type='button' class='vk-btn vk-btn-grad' data-ok>Keep</button>" });
        d.querySelector("[data-ok]").onclick = function () { CV.mine.push({ name: d.querySelector("input").value.trim() || "My shape", c: c, pic: pic }); keepMine(); open.mine = true; shelf(); d.closeWin(); };
    });
    VK.on("morePacks", function () {
        var p = CV.packs(), G = {}; CV.cats.forEach(function (c) { if (c.group !== "Hidden") (G[c.group] = G[c.group] || []).push(c); });
        function sets(q) {
            return Object.keys(G).map(function (g) {
                var l = G[g].filter(function (c) { return !q || (c.name + " " + g).toLowerCase().indexOf(q) >= 0 || c.types.some(function (t) { return (CV.defs[t].name + " " + (CV.defs[t].kw || "")).toLowerCase().indexOf(q) >= 0; }); }); if (!l.length) return "";
                return "<h4 class='cv-h4'>" + esc(g) + "</h4><div class='cv-sets'>" + l.map(function (c) {
                    var t = c.types; if (q) { var hit = t.filter(function (k) { return (CV.defs[k].name + " " + (CV.defs[k].kw || "")).toLowerCase().indexOf(q) >= 0; }); if (hit.length) t = hit; }
                    return "<label class='vk-check cv-set'><input type='checkbox' value='" + c.id + "'" + (want[c.id] ? " checked" : "") + "><span class='vk-check-box'></span><span class='vk-check-text'>" + esc(c.name) + " <small>" + c.types.length + "</small></span><span class='cv-peek'>" + [0, .3, .6, .9].map(function (k) { return t[Math.floor(k * t.length)]; }).filter(function (k, i, a) { return k && a.indexOf(k) === i; }).map(function (k) { return CV.thumb(k, 34, 26); }).join("") + "</span></label>";
                }).join("") + "</div>";
            }).join("") || "<p class='cv-none'>No shape has that name. Try another word.</p>";
        }
        var want = {}, all = 0; p.forEach(function (i) { want[i] = 1; }); CV.cats.forEach(function (c) { if (c.group !== "Hidden") all += c.types.length; });
        var d = CV.win({ id: "cvPacksWin", title: "More shapes", icon: "th-large", width: 860, sub: all.toLocaleString("en-IN") + " shapes in " + CV.cats.filter(function (c) { return c.group !== "Hidden"; }).length + " sets. Tick the sets that should be on the shelf.", body: "<label class='vk-field'>Find a set or a shape<input type='text' maxlength='40' data-q placeholder='bearing, tap, temple, no parking'></label><div class='cv-setlist'>" + sets("") + "</div>", foot: "<button type='button' class='vk-btn vk-btn-light' data-x>Cancel</button><button type='button' class='vk-btn vk-btn-grad' data-ok>Show these</button>" });
        d.querySelector("[data-ok]").onclick = function () { var l = Object.keys(want).filter(function (i) { return want[i]; }); l.sort(function (a, b) { var x = p.indexOf(a), y = p.indexOf(b); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y); }); CV.doc.set.packs = l.length ? l : null; if (!l.length) delete CV.doc.set.packs; l.forEach(function (i) { if (p.indexOf(i) < 0) open[i] = true; }); d.closeWin(); shelf(); if (!CV.readOnly) CV.done("Shapes on the shelf"); };
        d.addEventListener("change", function (e) { if (e.target.type === "checkbox") want[e.target.value] = e.target.checked ? 1 : 0; });
        var wait; d.querySelector("[data-q]").addEventListener("input", function () { var v = this.value.trim().toLowerCase(); clearTimeout(wait); wait = setTimeout(function () { d.querySelector(".cv-setlist").innerHTML = sets(v); }, 160); });
    });
    // on a phone the shapes and the settings lie over the drawing: a tap on another button or on the drawing puts them away
    document.addEventListener("click", function (e) {
        if (!(VK.isPhone && VK.isPhone()) || !e.target.closest) return; var w = document.querySelector(".cv-work"); if (!w) return;
        var other = e.target.closest("[data-ph],.cv-view"), adds = e.target.closest("[data-ph='shapesPanel']"); if (!other) return;
        if (!adds) w.classList.remove("ph-shelf"); w.classList.remove("ph-panel");
    }, true);
    VK.on("shapesPanel", function () { document.querySelector(".cv-work").classList.toggle("no-shelf"); if (VK.isPhone && VK.isPhone()) document.querySelector(".cv-work").classList.toggle("ph-shelf"); marks(); setTimeout(CV.rulers, 220); });
    VK.on("addShape", function (t) { CV.addShape(t); });

    // ============================================================ the properties panel
    var pane = "look"; CV.pane = function () { return $("cvPanel").classList.contains("off") ? "" : pane; };
    VK.on("panel", function (k) {
        var p = $("cvPanel"), w = document.querySelector(".cv-work"); if (k === "close" || (k === pane && !w.classList.contains("no-panel") && !(VK.isPhone && VK.isPhone()) && document.activeElement && document.activeElement.closest(".vk-ribbon"))) { w.classList.add("no-panel"); w.classList.remove("ph-panel"); p.classList.add("off"); marks(); setTimeout(CV.rulers, 220); return; }
        w.classList.remove("no-panel"); if (VK.isPhone && VK.isPhone()) w.classList.add("ph-panel"); p.classList.remove("off"); pane = k; panel(); marks(); setTimeout(CV.rulers, 220);
    });
    function show(k) { [].forEach.call(document.querySelectorAll("#cvPanel [data-for]"), function (e) { e.hidden = e.getAttribute("data-for") !== k; }); }
    var SW = ["none", "bg", "a1+80", "a2+75", "a3+75", "a4+80", "a5+80", "a6+80", "a1", "a2", "a3", "a4", "a5", "a6", "#FFFFFF", "#171E3D"];
    function swatches() { [].forEach.call(document.querySelectorAll("#cvPanel .cv-sw"), function (e) { var k = e.getAttribute("data-sw"), o = CV.selected()[0], cur = o && o.st ? o.st[k === "ls" ? "s" : k] : null, seen = {}, list = (k === "f" ? SW : ["none", "a1", "a2", "a3", "a4", "a5", "a6", "ln", "#171E3D", "#FFFFFF"]).filter(function (c) { var h = CV.col(c); if (seen[h]) return false; seen[h] = 1; return !(k === "ls" && c === "none"); }); if (cur && list.indexOf(cur) < 0) list.push(cur); e.innerHTML = list.map(function (c) { return "<button type='button' data-c='" + c + "' class='" + (c === cur ? "on " : "") + (c === "none" ? "none" : "") + "' style='background:" + (c === "none" ? "" : CV.col(c)) + "' title='" + (c === "none" ? "None" : CV.col(c)) + "'></button>"; }).join("") + "<label class='cv-swmore' title='Any colour'><i class='fa fa-eyedropper'></i><input type='color' value='" + (cur && cur !== "none" ? CV.col(cur).toLowerCase() : "#3b7dd8") + "'></label>"; }); }
    $("cvPanel").addEventListener("click", function (e) { var b = e.target.closest(".cv-sw [data-c]"); if (!b) return; VK.handlers[b.parentNode.getAttribute("data-sw") === "f" ? "shFill" : "shLine"](b.getAttribute("data-c")); });
    $("cvPanel").addEventListener("change", function (e) { if (e.target.type === "color") VK.handlers[e.target.closest(".cv-sw").getAttribute("data-sw") === "f" ? "shFill" : "shLine"](e.target.value.toUpperCase()); });
    var heads = false;
    function panel() {
        [].forEach.call(document.querySelectorAll("#cvPanel [data-pane]"), function (e) { e.hidden = e.getAttribute("data-pane") !== pane; }); [].forEach.call(document.querySelectorAll("#cvPanel .cv-ptabs button"), function (b) { b.classList.toggle("on", b.getAttribute("data-arg") === pane); });
        var s = CV.selShapes(), l = CV.selLines(), k = s.length ? "shape" : l.length ? "line" : "page", o = s[0] || l[0], pg = CV.page(); show(k); $("cvPTitle").textContent = k === "page" ? "Page" : k === "line" ? (l.length > 1 ? l.length + " lines" : "Line") : s.length > 1 ? s.length + " shapes" : CV.def(o).name; if (CV.dragging && CV.dragging()) return;
        if (pane === "look") {
            swatches();
            if (k === "shape") {
                var one = s.length === 1, d = CV.def(o), lk = CV.look(o); $("pText").closest("[data-for]").classList.toggle("many", !one); if (document.activeElement !== $("pText")) CV.setVal("pText", one ? CV.plain(o) : ""); $("cvPanel").querySelector("[data-only='one']").hidden = !one || !!d.rows || !!o.lanes || /^(picture|path|pen|legend)$/.test(o.t);
                if (one) { var c = CV.by(CV.cats, d.cat) || CV.cats.filter(function (q) { return q.types.indexOf(o.t) >= 0; })[0] || CV.cats[0]; CV.fill("pType", c.types.filter(function (t) { return !CV.defs[t].rows && t.indexOf("lanes") < 0; }).map(function (t) { return [t, CV.defs[t].name]; }), o.t); }
                CV.setVal("pW", lk.s === "none" ? "0" : String([.75, 1.5, 2.25, 3, 4.5].reduce(function (a, b) { return Math.abs(b - lk.w) < Math.abs(a - lk.w) ? b : a; }))); CV.setVal("pDash", lk.dash || "solid"); CV.setVal("pWd", CV.lenText(o.w)); CV.setVal("pHt", CV.lenText(o.h)); CV.setVal("pX", CV.lenText(o.x)); CV.setVal("pY", CV.lenText(o.y)); CV.setVal("pR", o.r || 0); CV.setVal("pOp", String([1, .85, .7, .5, .3, .15].reduce(function (a, b) { return Math.abs(b - lk.op) < Math.abs(a - lk.op) ? b : a; })));
                quiet = true; window.setModernCheckboxValue("#pLock", !!o.lk); quiet = false; [["rows", d.rows], ["lanes", o.lanes], ["photo", o.t === "personcard"], ["picture", o.t === "picture"]].forEach(function (q) { $("cvPanel").querySelector("[data-only='" + q[0] + "']").hidden = !(one && q[1]); });
            } else if (k === "line") {
                var L = CV.lineLook(o); if (!heads) { heads = true; CV.fill("lH1", CV.HEADNAMES, "none"); CV.fill("lH2", CV.HEADNAMES, "arrow"); } if (document.activeElement !== $("lText")) CV.setVal("lText", o.text || ""); CV.setVal("lKind", o.k || "elbow"); CV.setVal("lH1", L.h1); CV.setVal("lH2", L.h2); CV.setVal("lW", String([1, 1.6, 2.4, 3.2, 5].reduce(function (a, b) { return Math.abs(b - L.w) < Math.abs(a - L.w) ? b : a; }))); CV.setVal("lDash", L.dash || "solid"); CV.setVal("lTa", o.ta || ""); CV.setVal("lTb", o.tb || ""); CV.setVal("lRd", String([0, 8, 18].reduce(function (a, b) { return Math.abs(b - L.rd) < Math.abs(a - L.rd) ? b : a; }))); CV.setVal("lPc", o.pc != null ? o.pc : ""); quiet = true; window.setModernCheckboxValue("#lDbl", !!o.dbl); quiet = false;
            } else {
                CV.setVal("gName", pg.name); CV.fill("gTheme", (CV.doc.own ? [["own", "Our colours"]] : []).concat(CV.themeList.map(function (t) { return [t, CV.themes[t].name]; })), CV.doc.theme); CV.setVal("gLine", CV.doc.set.lineKind || "elbow");
                $("cvFacts").innerHTML = "<p>" + esc(pg.shapes.length + " shapes and " + pg.lines.length + " lines") + "</p><p>" + esc(CV.lenText(pg.w) + " × " + CV.lenText(pg.h)) + (pg.scale ? " · " + esc(pg.scale.n || "") : "") + "</p>";
            }
        }
        if (pane === "data" && CV.dataPane) CV.dataPane(s); if (pane === "layers") layers(); if (pane === "comments") comments();
    }
    CV.panel = panel;
    // typing in the panel
    jq(document).on("input", "#pText", function () { var o = CV.selShapes()[0]; if (quiet || !o || CV.sel.length !== 1 || CV.readOnly) return; o.text = this.value; delete o.rt; CV.grow(o); CV.renderSome([o.id]); }); jq(document).on("change", "#pText", function () { if (!quiet && CV.selShapes().length === 1) CV.done("Words"); });
    jq(document).on("change", "#lText,#lTa,#lTb,#lPc", function () { if (quiet || CV.guard()) return; var k = { lText: "text", lTa: "ta", lTb: "tb", lPc: "pc" }[this.id], v = this.value.trim(); CV.selLines().forEach(function (o) { if (!v) delete o[k]; else o[k] = k === "pc" ? Math.max(0, Math.min(100, parseFloat(v) || 0)) : v; }); CV.done("Line"); });
    jq(document).on("change", "#gName", function () { if (quiet || CV.guard()) return; var v = this.value.trim(); if (v) { CV.page().name = v; CV.done("Rename page", true); CV.pagesBar(); } });
    jq(document).on("change", "#pWd,#pHt,#pX,#pY,#pR", function () {
        if (quiet || CV.guard()) return; var k = { pWd: "w", pHt: "h", pX: "x", pY: "y", pR: "r" }[this.id], v = k === "r" ? parseFloat(this.value) : CV.lenPx(this.value); if (v == null || isNaN(v)) { panel(); return; } var s = CV.selShapes().filter(function (o) { return !CV.locked(o); }); if (!s.length) return; if (k === "x" || k === "y") { var d = v - s[0][k]; CV.carried(s).forEach(function (o) { o[k] = Math.round((o[k] + d) * 100) / 100; }); } else s.forEach(function (o) { if (k === "r") { o.r = (Math.round(v) % 360 + 360) % 360; if (!o.r) delete o.r; } else { var q = CV.def(o).ratio || o.t === "picture" ? o.w / o.h : 0; o[k] = Math.max(2, v); if (q) { if (k === "w") o.h = o.w / q; else o.w = o.h * q; } } }); CV.done("Size and place");
    });
    CV.whenPicked("pType", function (t) { CV.changeTo(t); }); CV.whenPicked("pW", function (v) { VK.handlers.lineW(v); }); CV.whenPicked("pDash", function (v) { VK.handlers.lineDash(v); }); CV.whenPicked("pOp", function (v) { VK.handlers.effect("o:" + v); });
    CV.whenPicked("lKind", function (v) { VK.handlers.lineKind(v); }); CV.whenPicked("lW", function (v) { VK.handlers.lineW(v); }); CV.whenPicked("lDash", function (v) { VK.handlers.lineDash(v); }); [["lH1", "h1"], ["lH2", "h2"], ["lRd", "rd"]].forEach(function (q) { CV.whenPicked(q[0], function (v) { if (CV.guard()) return; CV.selLines().forEach(function (o) { sty(o)[q[1]] = q[1] === "rd" ? +v : v; }); CV.done("Line"); }); });
    CV.whenPicked("gTheme", function (v) { if (!CV.guard()) CV.setTheme(v); }); CV.whenPicked("gLine", function (v) { if (CV.guard()) return; CV.doc.set.lineKind = v; CV.done("New lines"); });
    jq(document).on("change", "#pLock", function () { if (quiet || CV.guard()) return; var v = window.getModernCheckboxValue("#pLock"); CV.selected().forEach(function (o) { if (v) o.lk = 1; else delete o.lk; }); CV.done(v ? "Lock" : "Unlock"); });
    jq(document).on("change", "#lDbl", function () { if (quiet || CV.guard()) return; var v = window.getModernCheckboxValue("#lDbl"); CV.selLines().forEach(function (o) { if (v) { o.dbl = 1; if (CV.lineLook(o).w < 4) sty(o).w = 5; } else { delete o.dbl; if (o.st) delete o.st.w; } }); CV.done("Double line"); });
    /** Turns shapes into another kind. Words, details and joined lines stay. */
    CV.changeTo = function (t) { if (CV.guard()) return; var d = CV.defs[t]; if (!d) return; CV.selShapes().forEach(function (o) { if (CV.locked(o)) return; var was = CV.def(o), c = CV.center(o); o.t = t; delete o.d; ["rows", "ops", "lanes", "phases", "v"].forEach(function (k) { if (!d.rows && !/^lanes/.test(t)) delete o[k]; }); if (d.init) { var i = CV.copy(typeof d.init === "function" ? d.init() : d.init); for (var k in i) if (o[k] == null) o[k] = i[k]; } if (!!was.tb !== !!d.tb || d.ratio || Math.abs(was.w / was.h - d.w / d.h) > .8) { o.w = d.w; o.h = d.h; o.x = c.x - d.w / 2; o.y = c.y - d.h / 2; } CV.grow(o); }); CV.done("Change shape", true); };

    // ------------------------------------------------------------ layers
    function layers() {
        var pg = CV.page(), L = pg.layers || [], cnt = {}; pg.shapes.concat(pg.lines).forEach(function (o) { cnt[o.ly || ""] = (cnt[o.ly || ""] || 0) + 1; });
        function row(l) { var id = l ? l.id : ""; return "<div class='cv-layer" + ((pg.on || "") === id ? " on" : "") + "' data-l='" + id + "'><button type='button' data-k='pick' title='New shapes go here'><i class='fa fa-" + ((pg.on || "") === id ? "dot-circle-o" : "circle-o") + "'></i></button><span class='nm' translate='no'>" + esc(l ? l.name : "Main") + "</span><small>" + (cnt[id] || 0) + "</small>" + (l ? "<button type='button' data-k='off' title='" + (l.off ? "Show" : "Hide") + "'><i class='fa fa-eye" + (l.off ? "-slash" : "") + "'></i></button><button type='button' data-k='lk' title='" + (l.lk ? "Unlock" : "Lock") + "'><i class='fa fa-" + (l.lk ? "lock" : "unlock-alt") + "'></i></button><button type='button' data-k='np' title='" + (l.np ? "Doesn't print" : "Prints") + "' class='" + (l.np ? "no" : "") + "'><i class='fa fa-print'></i></button><button type='button' data-k='look' title='Colour, thickness and pattern of the layer'" + (l.c || l.w || l.d ? " style='color:" + (l.c ? CV.col(l.c) : "inherit") + "'" : "") + "><i class='fa fa-tint'></i></button><button type='button' data-k='del' title='Remove the layer; its shapes go to Main'><i class='fa fa-times'></i></button>" : "") + "</div>"; }
        $("cvLayers").innerHTML = "<p class='cv-none'>Put power, furniture or notes on their own layer, then show, hide or lock them together.</p>" + row(null) + L.map(row).join("") + "<div class='cv-frow'><button type='button' class='vk-btn vk-btn-light' data-k='add'><i class='fa fa-plus'></i> New layer</button><button type='button' class='vk-btn vk-btn-light' data-k='move'" + (CV.sel.length ? "" : " disabled") + "><i class='fa fa-share'></i> Move chosen here</button></div>";
    }
    $("cvLayers").addEventListener("click", function (e) {
        var b = e.target.closest("[data-k]"); if (!b || CV.guard()) return; var k = b.getAttribute("data-k"), pg = CV.page(), r = b.closest(".cv-layer"), id = r ? r.getAttribute("data-l") : null, l = id ? CV.layer(pg, id) : null; if (k === "look") { CV.layerWindow(l, layers); return; }
        if (k === "add") { pg.layers = pg.layers || []; var n = { id: CV.uid("y"), name: "Layer " + (pg.layers.length + 1) }; pg.layers.push(n); pg.on = n.id; } else if (k === "pick") { if (id) pg.on = id; else delete pg.on; } else if (k === "move") { CV.selected().forEach(function (o) { if (pg.on) o.ly = pg.on; else delete o.ly; }); } else if (k === "del") { pg.shapes.concat(pg.lines).forEach(function (o) { if (o.ly === id) delete o.ly; }); pg.layers.splice(pg.layers.indexOf(l), 1); if (!pg.layers.length) delete pg.layers; if (pg.on === id) delete pg.on; } else { if (l[k]) delete l[k]; else l[k] = 1; if (k === "off") CV.sel = CV.sel.filter(function (i) { return !CV.hidden(CV.get(i)); }); }
        CV.done("Layers", true); layers();
    });
    $("cvLayers").addEventListener("dblclick", function (e) { var n = e.target.closest(".nm"), r = n && n.closest(".cv-layer"), l = r && CV.layer(CV.page(), r.getAttribute("data-l")); if (!l || CV.guard()) return; n.innerHTML = "<input type='text' maxlength='40' value='" + esc(l.name) + "'>"; var i = n.firstChild; i.focus(); i.select(); i.onkeydown = function (ev) { ev.stopPropagation(); if (ev.key === "Enter") i.blur(); }; i.onblur = function () { if (i.value.trim()) l.name = i.value.trim(); CV.done("Layers"); layers(); }; });

    // ------------------------------------------------------------ comments
    function when(t) { var d = new Date(t); return isNaN(d) ? "" : d.getDate() + " " + "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[d.getMonth()] + ", " + ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
    CV.when = when;
    function comments(focus) {
        var pg = CV.page(), sel = CV.selShapes()[0] || CV.selLines()[0], C = pg.comments || [], on = sel && CV.sel.length === 1 ? sel.id : null, list = C.slice().sort(function (a, b) { return (a.done ? 1 : 0) - (b.done ? 1 : 0) || (b.s === on) - (a.s === on) || b.at - a.at; });
        $("cvComments").innerHTML = (CV.readOnly ? "" : "<div class='cv-cnew'><textarea rows='3' maxlength='2000' placeholder='" + (on ? "Comment on the chosen shape" : "Comment on this page") + "'></textarea><button type='button' class='vk-btn vk-btn-grad' data-k='add'>Add comment</button></div>") + (list.length ? list.map(function (c) { var o = c.s && CV.get(c.s); return "<article class='cv-com" + (c.done ? " done" : "") + (c.s && c.s === on ? " on" : "") + "' data-c='" + c.id + "'><header><span class='cv-face'>" + esc(CV.initials(c.by)) + "</span><b translate='no'>" + esc(c.by) + "</b><small>" + when(c.at) + "</small></header>" + (c.s ? "<button type='button' class='cv-linkbtn' data-k='go'>" + esc(o ? (o.a ? o.text || "Line" : CV.plain(o).split("\n")[0] || CV.def(o).name) : "Shape was deleted") + "</button>" : "") + "<p>" + esc(c.t) + "</p>" + (c.re || []).map(function (r) { return "<p class='re'><b translate='no'>" + esc(r.by) + "</b> " + esc(r.t) + "</p>"; }).join("") + (CV.readOnly ? "" : "<footer><input type='text' maxlength='1000' placeholder='Answer'><button type='button' data-k='done' title='" + (c.done ? "Open again" : "Finished") + "'><i class='fa fa-" + (c.done ? "undo" : "check") + "'></i></button><button type='button' data-k='del' title='Delete'><i class='fa fa-trash-o'></i></button></footer>") + "</article>"; }).join("") : "<p class='cv-none'>No comments on this page yet.</p>"); if (focus) { var t = $("cvComments").querySelector("textarea"); if (t) t.focus(); }
    }
    CV.comments = comments;
    $("cvComments").addEventListener("click", function (e) {
        var b = e.target.closest("[data-k]"); if (!b) return; var k = b.getAttribute("data-k"), pg = CV.page(), a = b.closest("[data-c]"), c = a && CV.by(pg.comments, a.getAttribute("data-c")); if (k === "go") { if (CV.get(c.s)) { CV.select(c.s); CV.reveal(c.s); } return; } if (CV.guard()) return;
        if (k === "add") { var t = $("cvComments").querySelector("textarea").value.trim(), o = CV.sel.length === 1 ? CV.sel[0] : null; if (!t) return; c = { id: CV.uid("c"), by: VK.me || "Me", at: Date.now(), t: t }; if (o) c.s = o; pg.comments = pg.comments || []; pg.comments.push(c); CV.done("Comment"); if (CV.tellMentions) CV.tellMentions(t); } else if (k === "done") { if (c.done) delete c.done; else c.done = 1; CV.done("Comment"); } else if (k === "del") { pg.comments.splice(pg.comments.indexOf(c), 1); CV.done("Delete comment"); } comments();
    });
    $("cvComments").addEventListener("keydown", function (e) { e.stopPropagation(); if (e.key !== "Enter") return; if (e.target.tagName === "TEXTAREA") { if (e.ctrlKey || e.metaKey) $("cvComments").querySelector("[data-k='add']").click(); return; } var t = e.target.value.trim(), c = CV.by(CV.page().comments, e.target.closest("[data-c]").getAttribute("data-c")); if (t && c) { (c.re = c.re || []).push({ by: VK.me || "Me", at: Date.now(), t: t }); CV.done("Answer"); comments(); } });
    VK.on("comment", function () { VK.handlers.panel("comments"); comments(true); });
    CV.over = function () { var pg = CV.page(), n = {}, o = ""; (pg.comments || []).forEach(function (c) { if (!c.done && c.s) n[c.s] = (n[c.s] || 0) + 1; }); for (var id in n) { var s = CV.get(id); if (!s || CV.hidden(s)) continue; var b = CV.bounds([s], pg), p = s.a ? CV.along(s, pg, .3) : { x: b.x + b.w, y: b.y }, q = CV.scr(p.x, p.y); o += "<g class='cv-cmark' transform='translate(" + CV.r(q.x + 6) + " " + CV.r(q.y - 8) + ")'><path d='M-9 -9H9V5H-1L-6 10V5H-9Z'/><text y='2' text-anchor='middle'>" + n[id] + "</text></g>"; } if (CV.over2) o += CV.over2(); return o; };

    // ============================================================ view
    function marks() {
        [].forEach.call(document.querySelectorAll(".cv-tog"), function (b) { b.classList.toggle("on", !!CV.show[b.getAttribute("data-arg")]); }); var w = document.querySelector(".cv-work"); [].forEach.call(document.querySelectorAll(".cv-shelf-btn"), function (b) { b.classList.toggle("on", !w.classList.contains("no-shelf")); }); [].forEach.call(document.querySelectorAll(".cv-panel-btn"), function (b) { b.classList.toggle("on", !w.classList.contains("no-panel") && b.getAttribute("data-arg") === pane); });
        [].forEach.call(document.querySelectorAll(".cv-bridge-btn"), function (b) { b.classList.toggle("on", CV.doc.set.bridges !== 0); }); [].forEach.call(document.querySelectorAll(".cv-glue-btn"), function (b) { b.classList.toggle("on", !!CV.show.glue); }); [].forEach.call(document.querySelectorAll(".cv-hand-btn"), function (b) { b.classList.toggle("on", !!CV.theme().hand); });
    }
    CV.marks = marks;
    VK.on("showTog", function (k) { CV.show[k] = CV.show[k] ? 0 : 1; CV.keepShow(); marks(); CV.render(true); CV.rulers(); CV.mini(); });
    VK.on("fit", function (w) { if (w === "100") VK.setZoom(100); else CV.fit(w === "page" ? "" : w); });
    VK.on("autoArrange", function (k) { if (CV.guard()) return; var ids = CV.selShapes().length > 1 ? CV.selShapes().map(function (s) { return s.id; }) : null, pg = CV.page(); if (!pg.shapes.length) { VK.toast("Draw a few shapes first."); return; } CV.arrange(k || "", pg, ids); if (k && !ids) pg.lay = k; CV.done("Auto arrange", true); if (!ids) CV.fit(CV.bounds(pg.shapes).w > 1400 ? "" : ""); });
    var dark = false; try { dark = localStorage.getItem("vk-canvas-dark") === "1"; } catch (x) { }
    function applyDark() {
        document.documentElement.setAttribute("data-theme", dark ? "dark" : "light"); document.body.classList.toggle("vk-dark", dark);
        [].forEach.call(document.querySelectorAll('[data-cmd="darkMode"]'), function (b) { b.classList.toggle("on", dark); b.setAttribute("aria-pressed", String(dark)); });
    }
    applyDark();
    VK.on("darkMode", function () { dark = !dark; try { localStorage.setItem("vk-canvas-dark", dark ? "1" : "0"); } catch (x) { } applyDark(); setTimeout(CV.rulers, 60); });
    VK.on("fullScreen", function () { document.body.classList.toggle("cv-full"); if (document.body.classList.contains("cv-full")) { VK.toast("Press Esc to bring the ribbon back."); } setTimeout(function () { CV.fit(); }, 60); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && document.body.classList.contains("cv-full") && !CV.playing) { document.body.classList.remove("cv-full"); setTimeout(function () { CV.fit(); }, 60); } });
    CV.mini = function () {
        var m = $("cvMini"); m.hidden = !CV.show.mini || CV.page().shapes.length < 1; if (m.hidden) return; var pg = CV.page(), k = Math.min(190 / pg.w, 130 / pg.h), v = $("cvView"), p = CV.pad(), r = [(v.scrollLeft - p[0]) / CV.zoom * k, (v.scrollTop - p[1]) / CV.zoom * k, v.clientWidth / CV.zoom * k, v.clientHeight / CV.zoom * k], th = CV.theme();
        var key = CV.rev + "/" + CV.pi + CV.doc.theme; if (m._k !== key) { m._k = key; m.innerHTML = "<svg width='" + pg.w * k + "' height='" + pg.h * k + "' viewBox='0 0 " + pg.w + " " + pg.h + "'><rect width='" + pg.w + "' height='" + pg.h + "' fill='" + (th.page || "#fff") + "'/>" + pg.shapes.map(function (s) { if (CV.hidden(s)) return ""; var l = CV.look(s); return "<rect x='" + s.x + "' y='" + s.y + "' width='" + s.w + "' height='" + s.h + "' fill='" + (l.f === "none" ? "#C9CFE6" : l.f) + "' stroke='" + (l.s === "none" ? l.f : l.s) + "' stroke-width='4'/>"; }).join("") + "</svg><i></i>"; }
        var f = m.lastChild; f.style.left = r[0] + "px"; f.style.top = r[1] + "px"; f.style.width = r[2] + "px"; f.style.height = r[3] + "px";
    };
    (function () { var m = $("cvMini"), d = false; function go(e) { var r = m.getBoundingClientRect(), pg = CV.page(), k = Math.min(190 / pg.w, 130 / pg.h), v = $("cvView"), p = CV.pad(); v.scrollLeft = (e.clientX - r.left) / k * CV.zoom + p[0] - v.clientWidth / 2; v.scrollTop = (e.clientY - r.top) / k * CV.zoom + p[1] - v.clientHeight / 2; } m.addEventListener("pointerdown", function (e) { d = true; m.setPointerCapture(e.pointerId); go(e); }); m.addEventListener("pointermove", function (e) { if (d) go(e); }); m.addEventListener("pointerup", function () { d = false; }); })();
    function status() { var pg = CV.page(), n = pg.shapes.length, l = pg.lines.length, s = CV.sel.length, o = CV.selShapes()[0]; $("stShapes").textContent = n + (n === 1 ? " shape" : " shapes"); $("stLines").textContent = l + (l === 1 ? " line" : " lines"); $("stSel").textContent = s ? s + " selected" : ""; $("stPlace").textContent = o && s === 1 ? CV.lenText(o.w) + " × " + CV.lenText(o.h) : ""; $("stPage").textContent = "Page " + (CV.pi + 1) + " of " + CV.doc.pages.length; }
    /** The ribbon follows what is chosen. */
    function ribbon() {
        var o = CV.selected()[0], lk = o ? (o.a ? CV.lineLook(o) : CV.look(o)) : null; [].forEach.call(document.querySelectorAll("[data-cmd='fmt']"), function (b) { var a = b.getAttribute("data-arg"); if (/^[biu]$/.test(a)) b.classList.toggle("on", !!(lk && lk[a])); });
        if (lk) { [["fontName", lk.ff], ["fontSize", String(lk.fs)], ["lineDash", lk.dash || "solid"], ["lineW", o.a || lk.s !== "none" ? String(lk.w) : "0"]].forEach(function (q) { [].forEach.call(document.querySelectorAll("select[data-cmd='" + q[0] + "']"), function (s) { if (s.value !== q[1] && [].some.call(s.options, function (x) { return x.value === q[1]; })) { s.value = q[1]; if (VK.syncSelect) VK.syncSelect(s); } }); }); } marks();
    }
    var pend = null; CV.onSelect = function () { status(); if (pend) return; pend = requestAnimationFrame(function () { pend = null; ribbon(); panel(); if (CV.onChosen) CV.onChosen(); }); };
    CV.afterRender = function () { status(); if (CV.show.mini) CV.mini(); };
    VK.on("keys", function () {
        var K = [["Add the same shape after", "Tab"], ["Type in the chosen shape", "Just type, or F2"], ["Nothing chosen: step, decision, start, oval, note", "R, D, S, O, N"], ["Nothing chosen: select, connect, text, pencil, hand", "V, C, T, P, H"], ["Move by a dot, by ten, by one", "Arrows, Shift+arrows, Alt+arrows"], ["Copy while moving", "Ctrl+drag"], ["Move only straight", "Shift+drag"], ["Move without lining up", "Alt+drag"], ["Duplicate", "Ctrl+D"], ["Group, ungroup", "Ctrl+G, Ctrl+Shift+G"], ["Lock", "Ctrl+L"], ["Forward, back", "Ctrl+], Ctrl+["], ["Find", "Ctrl+F"], ["Zoom", "Ctrl+wheel, Ctrl++, Ctrl+-"], ["Move the page", "Space+drag"], ["Real size", "Ctrl+0"], ["Undo, redo", "Ctrl+Z, Ctrl+Y"], ["Save, print", "Ctrl+S, Ctrl+P"]];
        CV.win({ id: "cvKeys", title: "Keyboard shortcuts", icon: "keyboard-o", width: 560, body: "<table class='cv-table'>" + K.map(function (k) { return "<tr><td>" + k[0] + "</td><td><kbd>" + esc(k[1]) + "</kbd></td></tr>"; }).join("") + "</table>" });
    });
    // the words shown when the mouse rests on a shape
    var tip = null, tipT = null; CV.onHover = function (id, e) { var o = id && CV.get(id), t = o && (o.note || ""); clearTimeout(tipT); if (tip && tip._id !== id) { tip.remove(); tip = null; } if (!t || tip) return; var x = e.clientX, y = e.clientY; tipT = setTimeout(function () { tip = document.createElement("div"); tip.className = "cv-tip"; tip._id = id; tip.textContent = t; document.body.appendChild(tip); tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, x + 12) + "px"; tip.style.top = Math.min(innerHeight - tip.offsetHeight - 8, y + 16) + "px"; }, 350); };
    /** First drawing of the shelf, the panel and the galleries. */
    CV.readyPanels = function () { shelf(); themes(); styles(); CV.pagesBar(); panel(); marks(); };
})();
