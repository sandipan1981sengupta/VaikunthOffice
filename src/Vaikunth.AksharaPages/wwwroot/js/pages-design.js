/* Akshara Pages · the Design tab (document themes, style sets, colours, fonts, paragraph spacing, picture page
   backgrounds, page colour, borders and watermark), cover pages, a general window (PG.panel) and contextual tabs
   (PG.ctxTabs). Every theme, style set, cover and picture is our own (VKArt scenes). ES5 only. */
(function () {
    "use strict";
    var PG = window.PG; if (!PG) return;
    var on = VK.on, doc = PG.doc, page = PG.page, sheet = PG.sheet, esc = PG.esc;

    // ------------------------------------------------------------ one general window (title, body and OK change per use)
    var xOk = null;
    PG.panel = function (title, icon, html, okText, fn, width) {
        var d = document.getElementById("pgxDialog"); if (!d) return null;
        document.getElementById("pgxTitle").textContent = title;
        var ic = d.querySelector(".vk-dialog-ic i"); if (ic) ic.className = "fa fa-" + (icon || "cog");
        var sm = d.querySelector(".vk-dlg-side-mark"); if (sm) sm.className = "vk-dlg-side-mark fa fa-" + (icon || "cog");
        document.getElementById("pgxBody").innerHTML = html;
        var ok = d.querySelector('[data-cmd="pgxOk"]'); if (ok) { ok.hidden = !okText; ok.textContent = okText || "OK"; }
        d.style.width = "min(calc(" + (width || "560px") + " + 232px), calc(100vw - 32px))";
        xOk = fn; if (!d.open) d.showModal();
        return document.getElementById("pgxBody");
    };
    on("pgxOk", function () { var f = xOk; if (f && f(document.getElementById("pgxBody")) === false) return; PG.close("pgxDialog"); });
    PG.fval = function (id) { var e = document.getElementById(id); return e ? (e.type === "checkbox" ? e.checked : e.value) : ""; };
    function mix(a, b, t) { return window.VKArt ? window.VKArt.mix(a, b, t) : a; }
    PG.mix = mix;

    // ------------------------------------------------------------ contextual tabs (shown only while their object is selected)
    PG.ctxTabs = PG.ctxTabs || {};
    function refreshTabs() {
        Object.keys(PG.ctxTabs).forEach(function (k) {
            var t = document.querySelector('.vk-ribbon-tab[data-tab="' + k + '"]'); if (!t) return;
            var show = false; try { show = !!PG.ctxTabs[k](); } catch (e) { }
            t.hidden = !show; t.classList.add("vk-ctx-tab");
            if (!show && t.classList.contains("active")) { var h = document.querySelector('.vk-ribbon-tab[data-tab="home"]'); if (h) h.click(); }
        });
        if (PG.onCtx) PG.onCtx();
    }
    PG.refreshTabs = refreshTabs;
    var rt = null; function soon() { clearTimeout(rt); rt = setTimeout(refreshTabs, 60); }
    document.addEventListener("selectionchange", soon);
    page.addEventListener("click", soon);
    setTimeout(refreshTabs, 0);

    // ------------------------------------------------------------ themes: colours + fonts (our own pairings)
    var FONTS = [
        ["Modern", "Inter, 'Segoe UI', system-ui, sans-serif", "Inter, 'Segoe UI', sans-serif"], ["Classic", "Georgia, 'Times New Roman', serif", "Georgia, serif"],
        ["Clean", "'Segoe UI', Tahoma, sans-serif", "'Segoe UI Semibold', 'Segoe UI', sans-serif"], ["Friendly", "Verdana, 'Segoe UI', sans-serif", "'Trebuchet MS', sans-serif"],
        ["Book", "'Palatino Linotype', Palatino, 'Book Antiqua', serif", "'Palatino Linotype', Palatino, serif"], ["Report", "Calibri, Carlito, 'Segoe UI', sans-serif", "Cambria, Caladea, Georgia, serif"],
        ["Elegant", "Garamond, 'EB Garamond', Georgia, serif", "Didot, 'Bodoni MT', Georgia, serif"], ["Typewriter", "'Courier New', Courier, monospace", "'Courier New', monospace"]
    ];
    PG.FONTS = FONTS;
    VK.themePalette = function () { var t = doc.theme, p = (t && t.pal) || ["#3F45B5", "#14A3A0", "#E8B04B", "#1E2060"]; return [p[3] || "#1F2238", p[0], p[1], "#E8B04B", "#C24A1C", "#5B2A86", "#2E9E5B"]; };
    VK.themeFonts = function () { var t = doc.theme, f = FONTS[(t && t.font) || 0] || FONTS[0]; return [f[2], f[1]]; };
    function themes() {
        var P = window.VKArt ? window.VKArt.palettes : [], out = [{ id: "default", name: "Akshara", pal: ["#3F45B5", "#14A3A0", "#E8E9F7", "#1E2060"], font: 0 }];
        P.forEach(function (p, i) { FONTS.forEach(function (f, j) { if ((i + j) % 3) return; out.push({ id: "t" + i + "-" + j, name: p[0] + " " + f[0].toLowerCase(), pal: p[1].slice(0, 4), font: j }); }); });
        return out;
    }
    PG.themes = themes;
    function findTheme(id) { return themes().filter(function (t) { return t.id === id; })[0]; }
    // style sets: how headings and quotes look
    var SETS = [
        ["default", "Akshara"], ["lines", "Clean lines"], ["band", "Banded headings"], ["boxed", "Boxed"], ["caps", "Small caps"], ["serif", "Elegant serif"],
        ["bold", "Bold modern"], ["center", "Centred"], ["side", "Side bar"], ["minimal", "Minimal"], ["ribbon", "Ribbon"], ["underline", "Double rule"],
        ["shaded", "Soft shade"], ["overline", "Top rule"], ["tab", "Folder tab"], ["wide", "Wide letters"], ["gradient", "Fading band"], ["dotted", "Dotted rule"],
        ["pill", "Pill headings"], ["classic", "Classic book"], ["editorial", "Magazine"], ["corner", "Corner mark"]
    ];
    PG.STYLESETS = SETS;
    var SPACE = { compact: [1.25, 4], normal: [1.6, 8], open: [1.8, 12], relaxed: [2, 14], double: [2.2, 18] };
    /** The CSS of one style set, for the page (".pg-page") or a preview tile (any scope). */
    function setCss(set, scope, c1, c2, c3) {
        var S = {
            lines: ".pg-page h1{border-bottom:1.5px solid " + c1 + ";padding-bottom:4px}.pg-page h2{border-bottom:1px solid " + mix(c1, "#ffffff", .6) + ";padding-bottom:2px}",
            band: ".pg-page h1{background:" + c1 + ";color:#fff;padding:6px 12px;border-radius:6px}.pg-page h2{background:" + c2 + ";padding:3px 10px;border-radius:5px}",
            boxed: ".pg-page h1{border:2px solid " + c1 + ";padding:6px 12px;border-radius:10px}.pg-page h2{border:1px solid " + mix(c1, "#ffffff", .5) + ";padding:3px 10px;border-radius:8px}",
            caps: ".pg-page h1,.pg-page h2{text-transform:uppercase;letter-spacing:.08em;font-size:15pt}.pg-page h1{font-size:19pt}",
            serif: ".pg-page h1,.pg-page h2,.pg-page h3{font-family:Georgia,'Times New Roman',serif;font-weight:400;font-style:italic}",
            bold: ".pg-page h1{font-size:28pt;font-weight:900;letter-spacing:-.02em}.pg-page h2{font-size:17pt;font-weight:800}",
            center: ".pg-page h1,.pg-page h2{text-align:center}.pg-page h1::after{content:'';display:block;width:60px;height:3px;margin:6px auto 0;background:" + c1 + ";border-radius:2px}",
            side: ".pg-page h1,.pg-page h2{border-left:5px solid " + c1 + ";padding-left:10px}",
            minimal: ".pg-page h1,.pg-page h2,.pg-page h3{color:#3B3F5C;font-weight:600}.pg-page h1{font-size:20pt}",
            ribbon: ".pg-page h2{display:inline-block;background:" + c1 + ";color:#fff;padding:3px 16px 3px 10px;clip-path:polygon(0 0,100% 0,94% 50%,100% 100%,0 100%)}",
            underline: ".pg-page h1{border-bottom:4px double " + c3 + ";padding-bottom:6px}.pg-page h2{text-decoration:underline;text-decoration-color:" + c1 + ";text-underline-offset:5px}",
            shaded: ".pg-page h1{background:" + mix(c1, "#ffffff", .88) + ";color:" + c3 + ";padding:8px 14px;border-radius:8px}.pg-page h2{color:" + c1 + "}",
            overline: ".pg-page h1{border-top:4px solid " + c1 + ";padding-top:8px}.pg-page h2{border-top:1px solid " + mix(c1, "#ffffff", .5) + ";padding-top:4px}",
            tab: ".pg-page h1{border-bottom:3px solid " + c1 + "}.pg-page h2{display:inline-block;background:" + c2 + ";border-bottom:2px solid " + c1 + ";padding:3px 14px;border-radius:8px 8px 0 0}",
            wide: ".pg-page h1,.pg-page h2{text-transform:uppercase;letter-spacing:.22em;font-weight:300}.pg-page h1{font-size:22pt}.pg-page h2{font-size:12pt}",
            gradient: ".pg-page h1{background:linear-gradient(90deg," + c1 + "," + mix(c1, "#ffffff", .85) + ");color:#fff;padding:6px 14px;border-radius:6px}.pg-page h2{background:linear-gradient(90deg," + c2 + ",transparent);padding:3px 10px}",
            dotted: ".pg-page h1{border-bottom:3px dotted " + c1 + ";padding-bottom:4px}.pg-page h2{border-bottom:2px dotted " + mix(c1, "#ffffff", .5) + "}",
            pill: ".pg-page h1{color:" + c1 + "}.pg-page h2{display:inline-block;background:" + c1 + ";color:#fff;padding:3px 16px;border-radius:999px}",
            classic: ".pg-page h1,.pg-page h2,.pg-page h3{font-family:Georgia,'Palatino Linotype',serif;font-weight:400}.pg-page h1{text-align:center;font-size:26pt}.pg-page h2{font-variant:small-caps;letter-spacing:.06em}",
            editorial: ".pg-page h1{font-size:32pt;font-weight:300;letter-spacing:-.02em;border-bottom:1px solid #222;padding-bottom:6px}.pg-page h2{font-family:Georgia,serif;font-style:italic;font-weight:400;color:" + c1 + "}",
            corner: ".pg-page h1,.pg-page h2{border-left:4px solid " + c1 + ";border-top:4px solid " + c1 + ";padding:6px 0 0 10px;border-top-left-radius:6px}.pg-page h2{border-width:2px}"
        };
        return (S[set] || "").split(".pg-page").join(scope);
    }
    PG.setCss = function (set, scope) { var t = doc.theme; return setCss(set, scope, t ? t.pal[0] : "#3F45B5", t ? t.pal[2] : "#E8E9F7", t ? t.pal[3] : "#1E2060"); };
    function themeCss() {
        var t = doc.theme, set = doc.styleSet || "default", sp = doc.paraSpace === "custom" && doc.paraSpaceC ? doc.paraSpaceC : SPACE[doc.paraSpace] || null, css = "";
        if (t) {
            var f = FONTS[t.font || 0] || FONTS[0], c = t.pal;
            css += ".pg-page{font-family:" + f[1] + "}.pg-page h1,.pg-page h2,.pg-page h3,.pg-page h4{font-family:" + f[2] + "}" +
                ".pg-page h1,.pg-page h2{color:" + c[3] + "}.pg-page h3{color:" + c[0] + "}.pg-page h1.pg-title{border-bottom-color:" + c[0] + "}" +
                ".pg-page th{background:" + c[2] + ";color:" + c[3] + "}.pg-page a{color:" + c[0] + "}.pg-page blockquote{border-left-color:" + c[1] + ";background:" + mix(c[1], "#ffffff", .9) + ";color:" + c[3] + "}" +
                ".pg-page .pg-note{background:" + mix(c[0], "#ffffff", .9) + ";border-left-color:" + c[0] + "}.pg-cover-title{color:" + c[3] + "}.pg-cover-line{background:" + c[0] + "}";
        }
        var c1 = t ? t.pal[0] : "#3F45B5", c3 = t ? t.pal[3] : "#1E2060", c2 = t ? t.pal[2] : "#E8E9F7";
        css += setCss(set, ".pg-page", c1, c2, c3);
        if (sp) css += ".pg-page{line-height:" + sp[0] + "}.pg-page p{margin-bottom:" + sp[1] + "pt" + (sp[2] != null ? ";margin-top:" + sp[2] + "pt" : "") + "}";
        return css;
    }
    function applyDesign() {
        var st = document.getElementById("pgThemeStyle") || document.head.appendChild(Object.assign(document.createElement("style"), { id: "pgThemeStyle" }));
        st.textContent = themeCss();
        applyArt(); fillMenus();
    }
    PG.applyDesign = applyDesign;
    function setD(k, v) { doc[k] = v; applyDesign(); PG.changed(); }
    on("docTheme", function (id) { var t = findTheme(id); if (!t) return; setD("theme", id === "default" ? null : { id: t.id, name: t.name, pal: t.pal, font: t.font }); VK.toast("Theme: " + t.name + ".", "success"); });
    on("docColors", function (id) { var t = findTheme(id); if (!t) return; var cur = doc.theme || { font: 0 }; setD("theme", { id: "custom", name: "Custom", pal: t.pal, font: cur.font || 0 }); });
    on("docFonts", function (i) { var cur = doc.theme || { pal: themes()[0].pal }; setD("theme", { id: "custom", name: "Custom", pal: cur.pal, font: +i }); });
    on("styleSet", function (k) { setD("styleSet", k === "default" ? null : k); });
    on("paraSpace", function (k) { if (k !== "custom") doc.paraSpaceC = null; setD("paraSpace", k === "default" || !k ? null : k); });
    PG.SPACE = SPACE;
    on("designDefault", function () { try { localStorage.setItem("vk-pages-default-design", JSON.stringify({ theme: doc.theme || null, styleSet: doc.styleSet || null, paraSpace: doc.paraSpace || null })); } catch (e) { } VK.toast("New documents will start with this design.", "success"); });
    on("designReset", function () { doc.theme = null; doc.styleSet = null; doc.paraSpace = null; applyDesign(); PG.changed(); VK.toast("Back to the plain Akshara look.", "info"); });
    on("themeGallery", function () { PG.panel("Document themes", "paint-brush", "<p class='pg-bs-muted'>A theme sets the colours and fonts of headings, tables, quotes and links.</p><div class='pg-themes big' data-pg-themes></div>", "", function () { }, "980px"); fillMenus(); });

    function themeTile(t, cur) { var f = FONTS[t.font || 0]; return "<button type='button' class='pg-theme" + (cur ? " on" : "") + "' data-cmd='docTheme' data-arg='" + t.id + "' title='" + esc(t.name) + "'><span class='pg-theme-aa' style='font-family:" + f[2].replace(/'/g, "") + ";color:" + t.pal[3] + "'>Aa</span><span class='pg-theme-bars'>" + t.pal.map(function (c) { return "<i style='background:" + c + "'></i>"; }).join("") + "</span><small>" + esc(t.name) + "</small></button>"; }
    function fillMenus() {
        var cur = (doc.theme || {}).id || "default", list = themes();
        [].forEach.call(document.querySelectorAll("[data-pg-themes]"), function (el) { el.innerHTML = list.map(function (t) { return themeTile(t, t.id === cur); }).join(""); });
        [].forEach.call(document.querySelectorAll("[data-pg-colors]"), function (el) { var seen = {}; el.innerHTML = list.filter(function (t) { var k = t.pal.join(); if (seen[k]) return false; seen[k] = 1; return true; }).map(function (t) { return "<button type='button' class='vk-rmi' data-cmd='docColors' data-arg='" + t.id + "'><span class='pg-theme-bars sm'>" + t.pal.map(function (c) { return "<i style='background:" + c + "'></i>"; }).join("") + "</span>" + esc(t.name.split(" ")[0]) + "</button>"; }).join(""); });
        [].forEach.call(document.querySelectorAll("[data-pg-fonts]"), function (el) { el.innerHTML = FONTS.map(function (f, i) { return "<button type='button' class='vk-rmi' data-cmd='docFonts' data-arg='" + i + "'><b style='font-family:" + f[2].replace(/'/g, "") + "'>Aa</b> " + f[0] + "<small style='font-family:" + f[1].replace(/'/g, "") + "'> · body text</small></button>"; }).join(""); });
        miniCss();
        [].forEach.call(document.querySelectorAll("[data-pg-sets]"), function (el) { var c = doc.styleSet || "default"; el.innerHTML = SETS.map(function (s) { return setTile(s, s[0] === c); }).join(""); });
        [].forEach.call(document.querySelectorAll("[data-pg-sets-all]"), function (el) { var c = doc.styleSet || "default"; el.innerHTML = SETS.map(function (s) { return setTile(s, s[0] === c, true); }).join(""); });
    }
    PG.fillDesignMenus = fillMenus;
    // a style set preview is a tiny page: the set's own CSS, scoped to the tile
    function setTile(s, on, big) {
        return "<button type='button' class='pg-set pgg-set" + (big ? " big" : "") + (on ? " on" : "") + "' data-cmd='styleSet' data-arg='" + s[0] + "' title='" + s[1] + " | Headings and titles in the " + s[1].toLowerCase() + " look'><span class='pgg-mini pgg-mini-" + s[0] + "'><h1>Title</h1><h2>Heading 1</h2><p>On the Insert tab, the galleries hold items that go with the look of your document.</p><h2>Heading 2</h2><p>Use them to add tables, headers, lists and cover pages.</p></span><small>" + s[1] + "</small></button>";
    }
    function miniCss() {
        var st = document.getElementById("pgSetMiniStyle") || document.head.appendChild(Object.assign(document.createElement("style"), { id: "pgSetMiniStyle" }));
        var t = doc.theme, f = t ? FONTS[t.font || 0] : null, base = "";
        if (t) base = ".pgg-mini{font-family:" + f[1] + "}.pgg-mini h1,.pgg-mini h2{font-family:" + f[2] + ";color:" + t.pal[3] + "}";
        st.textContent = base + SETS.map(function (x) { return PG.setCss(x[0], ".pgg-mini.pgg-mini-" + x[0]); }).join("");
    }

    // ------------------------------------------------------------ picture page backgrounds (VKArt scenes, on every page)
    var ARTMODES = [["top", "Band at the top"], ["band", "Band at the bottom"], ["side", "Strip down the side"], ["corner", "Soft wash"], ["full", "Whole page, faded"]];
    function artUrl(a, w, h) {
        var V = window.VKArt; if (!V || !a) return "";
        var pal = V.palettes[+a.pal || 0][1], mode = a.mode || "top";
        var s = mode === "corner" || mode === "full" ? V.svg(a.scene, pal, { mode: "content", w: w, h: h }) : V.svg(a.scene, pal, { mode: mode === "band" ? "band" : mode === "side" ? "side" : "top", w: w, h: h });
        return V.url(s);
    }
    function applyArt() {
        var a = doc.pageArt;
        if (!a) { sheet.style.backgroundImage = ""; sheet.classList.remove("pg-has-art"); return; }
        var p = PG.paper(), w = Math.round(p[0] * PG.CM), h = Math.round(p[1] * PG.CM);
        sheet.style.backgroundImage = "url(\"" + artUrl(a, w, h) + "\")";
        sheet.style.backgroundSize = "100% " + h + "px"; sheet.style.backgroundRepeat = "repeat-y";
        sheet.classList.add("pg-has-art");
    }
    PG.applyArt = applyArt;
    var layout0 = PG.layout; PG.layout = function () { layout0.apply(this, arguments); applyArt(); };
    function artPicker(title, ok, withModes, done) {
        var V = window.VKArt; if (!V) { VK.toast("The picture library didn't load.", "error"); return; }
        var pal = 0, mode = (doc.pageArt && doc.pageArt.mode) || "top";
        function tiles() { return V.scenes.map(function (s) { return "<button type='button' class='pg-art' data-art='" + s.id + "' title='" + esc(s.name) + "'><img alt='' loading='lazy' src='" + V.url(V.svg(s.id, V.palettes[pal][1], withModes ? { mode: mode === "corner" || mode === "full" ? "content" : mode === "band" ? "band" : mode === "side" ? "side" : "top", w: 210, h: 297 } : { mode: "full", w: 320, h: 180 })) + "'/><small>" + esc(s.name) + "</small></button>"; }).join(""); }
        var body = PG.panel(title, "picture-o", (withModes ? "<div class='pg-artmodes'>" + ARTMODES.map(function (m) { return "<button type='button' class='pg-chip" + (m[0] === mode ? " on" : "") + "' data-mode='" + m[0] + "'>" + m[1] + "</button>"; }).join("") + "</div>" : "") +
            "<div class='pg-artpals'>" + V.palettes.map(function (p, i) { return "<button type='button' data-pal='" + i + "' class='" + (i ? "" : "on") + "' title='" + p[0] + "' style='background:linear-gradient(135deg," + p[1][0] + "," + p[1][1] + ")'></button>"; }).join("") + "</div><div class='pg-arts" + (withModes ? " tall" : "") + "' id='pgArtList'>" + tiles() + "</div>", ok, function (b) {
                var sel = b.querySelector(".pg-art.on"); if (!sel) { VK.toast("Pick a picture.", "info"); return false; }
                done(sel.getAttribute("data-art"), pal, mode);
            }, "780px");
        body.addEventListener("click", function (e) {
            var p = e.target.closest("[data-pal]"), m = e.target.closest("[data-mode]"), t = e.target.closest(".pg-art");
            if (p) { pal = +p.getAttribute("data-pal"); [].forEach.call(body.querySelectorAll("[data-pal]"), function (x) { x.classList.toggle("on", x === p); }); document.getElementById("pgArtList").innerHTML = tiles(); }
            else if (m) { mode = m.getAttribute("data-mode"); [].forEach.call(body.querySelectorAll("[data-mode]"), function (x) { x.classList.toggle("on", x === m); }); document.getElementById("pgArtList").innerHTML = tiles(); }
            else if (t) [].forEach.call(body.querySelectorAll(".pg-art"), function (x) { x.classList.toggle("on", x === t); });
        });
        body.addEventListener("dblclick", function (e) { if (e.target.closest(".pg-art")) VK.handlers.pgxOk(); });
    }
    PG.artPicker = artPicker;
    on("pageArt", function () { artPicker("Picture page background", "Use on every page", true, function (id, pal, mode) { setD("pageArt", { scene: id, pal: pal, mode: mode }); VK.toast("Every page has the picture now. It prints too.", "success"); }); });
    on("pageArtClear", function () { setD("pageArt", null); });

    // ------------------------------------------------------------ cover pages: our own layouts with a painted picture
    var COVERS = [
        ["sunrise", "Sunrise", "waves", 0, "top"], ["harbour", "Harbour", "mountains", 5, "top"], ["garden", "Garden", "forest", 4, "top"], ["royal", "Royal", "mandala", 2, "full"],
        ["coral", "Coral", "blobs", 9, "band"], ["slate", "Slate", "lowpoly", 10, "side"], ["mint", "Mint", "hills", 11, "top"], ["plum", "Plum", "watercolor", 7, "full"],
        ["amber", "Amber", "desert", 6, "band"], ["lagoon", "Lagoon", "sea", 1, "top"], ["rose", "Rose", "blossom", 3, "side"], ["lotus", "Lotus", "lotus", 8, "full"],
        ["marble", "Marble", "marble", 10, "top"], ["paper", "Paper cut", "papercut", 0, "band"], ["autumn", "Autumn", "autumn", 6, "side"], ["rays", "Rays", "rays", 5, "full"]
    ];
    function sceneOk(id) { var V = window.VKArt; return V && V.scenes.some(function (s) { return s.id === id; }) ? id : (V ? V.scenes[0].id : id); }
    function coverHtml(c, src, title) {
        var t = title || PG.val("docTitle") || "Document title", me = VK.me || "Author", d = new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
        var img = "<img class='pg-cover-art' alt='' data-art='" + sceneOk(c[2]) + "|" + c[3] + "' src='" + src + "'/>", text = "<h1 class='pg-cover-title'>" + esc(t) + "</h1><p class='pg-cover-sub'>A short line about what this document is for</p><div class='pg-cover-line'></div><p class='pg-cover-meta'>" + esc(me) + " · " + esc(d) + "</p>";
        var lay = c[4];
        return "<div class='pg-cover pg-cover-" + lay + "' data-cover='" + c[0] + "'>" + (lay === "band" ? text + img : img + text) + "</div><hr class='pg-pagebreak'>";
    }
    on("coverPage", function (k) {
        var c = COVERS.filter(function (x) { return x[0] === k; })[0] || COVERS[0], V = window.VKArt; if (!V) return;
        var lay = c[4], w = lay === "side" ? 600 : 1400, h = lay === "full" ? 1000 : lay === "side" ? 900 : 620;
        V.raster(V.svg(sceneOk(c[2]), V.palettes[c[3]][1], { mode: "full", w: w, h: h }), w, h, "image/jpeg").then(function (src) {
            var old = page.querySelector(".pg-cover");
            if (old) { var nx = old.nextElementSibling; if (nx && nx.matches("hr.pg-pagebreak")) nx.remove(); old.remove(); }
            page.insertAdjacentHTML("afterbegin", coverHtml(c, src));
            PG.changed(); if (PG.refresh) PG.refresh(); PG.scroller.scrollTop = 0;
            VK.toast("Cover page added. Click its words to change them.", "success");
        });
    });
    on("coverRemove", function () { var old = page.querySelector(".pg-cover"); if (!old) { VK.toast("There's no cover page.", "info"); return; } var nx = old.nextElementSibling; if (nx && nx.matches("hr.pg-pagebreak")) nx.remove(); old.remove(); PG.changed(); });
    function fillCovers() {
        var V = window.VKArt; if (!V) return;
        [].forEach.call(document.querySelectorAll("[data-pg-covers]"), function (el) {
            el.innerHTML = COVERS.map(function (c) { return "<button type='button' class='pg-covertile pg-cover-" + c[4] + "' data-cmd='coverPage' data-arg='" + c[0] + "' title='" + c[1] + "'><img alt='' loading='lazy' src='" + V.url(V.svg(sceneOk(c[2]), V.palettes[c[3]][1], { mode: "full", w: 240, h: 160 })) + "'/><b style='color:" + V.palettes[c[3]][1][3] + "'>Title</b><i style='background:" + V.palettes[c[3]][1][0] + "'></i><small>" + c[1] + "</small></button>"; }).join("");
        });
    }
    PG.COVERS = COVERS;

    // ------------------------------------------------------------ new documents can start with the saved default design
    if (!PG.rawData || (!PG.rawData.theme && !PG.rawData.html)) { try { var dd = JSON.parse(localStorage.getItem("vk-pages-default-design") || "null"); if (dd) { doc.theme = dd.theme; doc.styleSet = dd.styleSet; doc.paraSpace = dd.paraSpace; } } catch (e) { } }

    // ------------------------------------------------------------ export and print: themed headings and tables go out with their colours inlined
    PG.inlineTheme = function (root) {
        var t = doc.theme; if (!t) return;
        var f = FONTS[t.font || 0];
        [].forEach.call(root.querySelectorAll("h1,h2,h3"), function (h) { if (!h.style.color) h.style.color = h.tagName === "H3" ? t.pal[0] : t.pal[3]; if (!h.style.fontFamily) h.style.fontFamily = f[2]; });
        [].forEach.call(root.querySelectorAll("th"), function (h) { if (!h.style.backgroundColor) h.style.backgroundColor = t.pal[2]; });
    };
    var exp0 = VK.exportFile;
    if (exp0) VK.exportFile = function (btn) {
        var prep = PG.exportPrep ? PG.exportPrep() : Promise.resolve(null);
        return Promise.resolve(prep).then(function (html) {
            var g0 = VK.getContent;
            VK.getContent = function () {
                var o = JSON.parse(g0()), box = document.createElement("div"); box.innerHTML = html || o.html;
                PG.inlineTheme(box); o.html = box.innerHTML; return JSON.stringify(o);
            };
            var r = exp0.call(VK, btn); VK.getContent = g0; return r;
        });
    };

    applyDesign(); fillCovers();
})();
