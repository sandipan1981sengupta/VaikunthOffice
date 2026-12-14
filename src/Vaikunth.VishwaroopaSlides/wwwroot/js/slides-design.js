/* Vishwaroopa Slides · the Design tab: the theme gallery (all themes, with a live preview when you point at one),
   Variants, Colours, Fonts, Effects and Background styles on top of the theme, plus Layout and Slide size.
   The choices live in deck.design = { colors, custom: {acc, acc2}, fonts, effects, bg }; picking a theme clears them, as in PowerPoint. */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc;
    function deck() { return SL.deck; }
    function D() { return deck().design || (deck().design = {}); }
    function hex(c) { c = String(c || "").trim(); if (/^#[0-9a-f]{3}$/i.test(c)) c = "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]; return /^#[0-9a-f]{6}$/i.test(c) ? c : "#888888"; }
    function mix(a, b, t) { a = hex(a); b = hex(b); var o = "#"; for (var i = 1; i < 7; i += 2) { var x = Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t); o += (x < 16 ? "0" : "") + x.toString(16); } return o; }

    // ------------------------------------------------------------ colour schemes: name, accent, second accent, and six more for charts and SmartArt
    var COLORS = [
        ["vaikunth", "Vaikunth", "#C24A1C", "#E8B04B", ["#1F56B8", "#14A3A0", "#B0306E", "#2E9E5B", "#5B2A86", "#3B3F5C"]],
        ["grayscale", "Greyscale", "#3B3F4C", "#8A8F9C", ["#5C6170", "#A9ADB8", "#2A2D36", "#C9CCD4", "#71768A", "#1A1C22"]],
        ["monsoon", "Monsoon", "#1F56B8", "#14A3A0", ["#3F45B5", "#7FB2F0", "#0F4C5C", "#5FC9C4", "#2A3A7A", "#9CC9F5"]],
        ["blue", "Blue", "#0B5CAD", "#2E8BEA", ["#0A3D73", "#5BA7F0", "#7FB8E8", "#16365C", "#3D7CC2", "#A9CFF2"]],
        ["bluegreen", "Blue green", "#0E7C9C", "#2E9E5B", ["#14A3A0", "#7FD3E8", "#115C45", "#5FC98E", "#0B4E63", "#B5E3D2"]],
        ["green", "Green", "#2E9E5B", "#115C45", ["#7CC49A", "#5A8F29", "#B5E35B", "#1F6B45", "#94C973", "#2B4A1F"]],
        ["greenyellow", "Green yellow", "#5A8F29", "#E8B04B", ["#9BE15D", "#2E9E5B", "#D9C63F", "#3E6B1F", "#C3E08A", "#8C6A1F"]],
        ["marigold", "Marigold", "#E8A21F", "#C24A1C", ["#F2C14E", "#E8742B", "#8E5B1F", "#F7DC8A", "#B3661E", "#5A3E1B"]],
        ["orange", "Orange", "#E8742B", "#F2A65A", ["#C24A1C", "#FFC94A", "#8E3A12", "#F7C59F", "#B35A1F", "#5A2A10"]],
        ["orangered", "Orange red", "#D9412B", "#F2994A", ["#A12A1C", "#F2C14E", "#E8742B", "#7A1F0B", "#F7B39A", "#3D1A12"]],
        ["red", "Red", "#C0392B", "#E57368", ["#8E1B1B", "#F2A7A0", "#D9534F", "#5A1212", "#E8B04B", "#3A1F1F"]],
        ["rose", "Rose", "#B0306E", "#F28AB0", ["#7D1D4A", "#E0457B", "#F7C2D6", "#5B2A86", "#C9A7F0", "#3A1A2A"]],
        ["violet", "Violet", "#5B2A86", "#B0306E", ["#8E2A8F", "#C9A7F0", "#3F45B5", "#E0457B", "#7A5CB8", "#2A1440"]],
        ["indigo", "Indigo", "#3F45B5", "#7A5CB8", ["#1E2060", "#7FB2F0", "#B9A6F0", "#5B2A86", "#14A3A0", "#2A2D5C"]],
        ["teal", "Teal", "#14A3A0", "#0F4C5C", ["#5FC9C4", "#E8B04B", "#117A7A", "#B5E3DE", "#2E9E5B", "#0A2E36"]],
        ["earth", "Earth", "#8E5B1F", "#3E7C6B", ["#C77A35", "#A63D40", "#C9A55C", "#58507A", "#5A3E1B", "#7A9A7E"]],
        ["paper", "Paper", "#A67C52", "#6B8E8E", ["#D9B48F", "#8E6B4A", "#B7C9C9", "#5A4636", "#C9A55C", "#3D4A4A"]],
        ["neon", "Neon", "#FF2E88", "#00D1FF", ["#B6FF3B", "#FFB020", "#8B5CFF", "#00F0A8", "#FF6A2B", "#1A1A2E"]],
        ["pastel", "Pastel", "#7FB2F0", "#F2A7C3", ["#A7E0BC", "#FFD9A0", "#C9A7F0", "#FFF1A8", "#9FE6E0", "#F7C59F"]]
    ];
    var C_BY = {}; COLORS.forEach(function (c) { C_BY[c[0]] = c; });
    // ------------------------------------------------------------ font pairs: name, headings, body
    var FONTS = [
        ["inter", "Clean", "Inter", "Inter"], ["montserrat", "Modern", "Montserrat", "Inter"], ["poppins", "Friendly", "Poppins", "Poppins"],
        ["playfair", "Elegant", "Playfair Display", "Inter"], ["lora", "Book", "Lora", "Lora"], ["merriweather", "Editorial", "Merriweather", "Source Sans 3"],
        ["dmserif", "Magazine", "DM Serif Display", "DM Sans"], ["oswald", "Bold", "Oswald", "Roboto"], ["raleway", "Light", "Raleway", "Nunito"],
        ["calibri", "Office", "Calibri Light", "Calibri"], ["georgia", "Classic", "Georgia", "Verdana"], ["times", "Formal", "Times New Roman", "Arial"],
        ["trebuchet", "Rounded", "Trebuchet MS", "Trebuchet MS"], ["mono", "Code", "Consolas", "Segoe UI"]
    ];
    var F_BY = {}; FONTS.forEach(function (f) { F_BY[f[0]] = f; });
    // ------------------------------------------------------------ effects on shapes and pictures
    var EFFECTS = [["flat", "Flat", "No shadow"], ["soft", "Soft", "A light, wide shadow"], ["lifted", "Lifted", "Shapes float above the slide"], ["raised", "Raised", "A firm shadow and a lit top edge"],
        ["glow", "Glow", "A glow in the accent colour"], ["outline", "Outlined", "A thin dark edge"], ["vivid", "Vivid", "Richer colour and a crisp shadow"]];
    // ------------------------------------------------------------ background styles: 4 tones × solid, linear, radial
    function bgStyles() {
        var a = rawAcc(), l = [];
        var tones = [["#FFFFFF", false], [mix(a[0], "#FFFFFF", .9), false], [mix(a[0], "#000000", .1), true], [mix(a[0], "#0B0C18", .82), true]];
        tones.forEach(function (tn) {
            var c = tn[0], c2 = tn[1] ? mix(c, a[1], .35) : mix(c, a[1], .22);
            l.push({ css: c, dark: tn[1] });
            l.push({ css: "linear-gradient(160deg," + c + " 0%," + c2 + " 100%)", dark: tn[1] });
            l.push({ css: "radial-gradient(120% 120% at 30% 20%," + (tn[1] ? mix(c, "#FFFFFF", .12) : "#FFFFFF") + " 0%," + c + " 55%," + c2 + " 100%)", dark: tn[1] });
        });
        return l;
    }

    // ------------------------------------------------------------ the theme as it is used, with the overrides on top
    var baseTheme = SL.theme, baseAcc = SL.acc, basePal = SL.palette;
    function rawAcc() { var c = scheme(); if (c) return [c[2], c[3]]; var t = baseTheme(); return t.v[deck().variant] || t.v[0]; }
    function scheme() { var d = D(); if (d.custom && d.custom.acc) return ["custom", "Custom", d.custom.acc, d.custom.acc2 || mix(d.custom.acc, "#FFFFFF", .4), null]; return d.colors ? C_BY[d.colors] : null; }
    SL.acc = function () { return rawAcc(); };
    SL.palette = function () { var c = scheme(); if (!c) return basePal(); var p = c[4] || [mix(c[2], "#000", .25), mix(c[3], "#000", .25), mix(c[2], "#FFF", .4), mix(c[3], "#FFF", .4), "#3B3F5C", "#14A3A0"]; return [c[2], c[3]].concat(p); };
    SL.theme = function () {
        var t = baseTheme(), d = deck().design || {}, o = t;
        var f = d.fonts && F_BY[d.fonts], bg = d.bg != null ? bgStyles()[d.bg] : null;
        if (!f && !bg && !t.hfont) return t;
        o = {}; for (var k in t) o[k] = t[k];
        if (t.hfont) o.hfont = t.hfont;
        if (f) { o.font = f[3]; o.hfont = f[2]; }
        if (bg) {
            o.dark = bg.dark; o.hex = hex(bg.css.match(/#[0-9a-f]{6}/i) ? bg.css.match(/#[0-9a-f]{6}/i)[0] : "#FFFFFF").slice(1).toUpperCase();
            if (bg.dark && !t.dark) { o.text = "#EEF0F8"; o.title = "#FFFFFF"; }
            if (!bg.dark && t.dark) { o.text = "#1F2238"; o.title = "#141634"; }
        }
        return o;
    };
    SL.slideVarsExtra = function (s) {
        var t = SL.theme(), d = deck().design || {}, out = "";
        if (t.hfont) out += "--hfont:&quot;" + t.hfont + "&quot;,&quot;" + t.font + "&quot;,Inter,sans-serif;";
        if (d.bg != null && !s.background) { var b = bgStyles()[d.bg]; if (b) out += "background:" + b.css + ";"; }
        return out;
    };
    SL.slideClassExtra = function () { var d = deck().design || {}; return (d.effects && d.effects !== "flat" ? " fx-" + d.effects : "") + (d.bg != null ? " bgs" : ""); };

    // backgrounds of the newer themes come from their data (the older ones are in slides.css)
    (function () {
        var css = "", old = { white: 1, sunrise: 1, peacock: 1, night: 1, plain: 1, lotus: 1, forest: 1, saffron: 1, ocean: 1 };
        Object.keys(SL.THEMES).forEach(function (k) { if (!old[k] && !SL.THEMES[k].picture) css += ".sl-slide.th-" + k + "{background:" + SL.THEMES[k].bg + "}"; });
        var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    })();
    // web fonts for the font pairs and the newer themes (loaded once, when the editor opens)
    (function () {
        var l = document.createElement("link"); l.rel = "stylesheet";
        l.href = "https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;800&family=Poppins:wght@400;600;700&family=Playfair+Display:wght@600;800&family=Lora:wght@400;600;700&family=Merriweather:wght@400;700&family=Source+Sans+3:wght@400;600&family=DM+Serif+Display&family=DM+Sans:wght@400;600&family=Oswald:wght@400;600&family=Raleway:wght@400;600;800&family=Nunito:wght@400;700&display=swap";
        document.head.appendChild(l);
    })();

    // ------------------------------------------------------------ the gallery: a small slide drawn in each theme
    function vars(t, v) { return "--acc:" + v[0] + ";--acc2:" + v[1] + ";--title:" + t.title + ";--text:" + t.text + ";font-family:&quot;" + t.font + "&quot;,Inter,sans-serif;"; }
    function themeThumb(k, w, vIdx) {
        if (window.SL_ENSURE_THEME) window.SL_ENSURE_THEME(k);
        var t = SL.THEMES[k], v = t.v[vIdx || 0] || t.v[0], W = 960, H = 540, sc = w / W;
        var pal = [v[0], v[1]].concat([mix(v[0], "#000", .3), mix(v[1], "#000", .3), mix(v[0], "#fff", .45), mix(v[1], "#fff", .45)]);
        var hf = t.hfont ? "font-family:&quot;" + t.hfont + "&quot;,serif;" : "";
        return "<span class='sl-tthumb' style='width:" + w + "px;height:" + Math.round(H * sc) + "px'><span class='sl-tthumb-in' style='transform:scale(" + sc + ")'>" +
            "<div class='sl-slide th-" + k + " layout-title' style='" + vars(t, v) + "width:" + W + "px;height:" + H + "px'><div class='sl-deco'></div>" +
            "<div class='sl-tt-aa' style='" + hf + "'>Aa</div><div class='sl-tt-bars'>" + pal.map(function (c) { return "<i style='background:" + c + "'></i>"; }).join("") + "</div></div></span></span>";
    }
    function themeBtn(k, w) { return "<button type='button' class='sl-thb" + (k === deck().theme ? " on" : "") + "' data-cmd='theme' data-arg='" + k + "' title='" + esc(SL.THEMES[k].name) + "'>" + themeThumb(k, w) + "<small>" + esc(SL.THEMES[k].name) + "</small></button>"; }
    function drawGallery() {
        var g = document.getElementById("themeGal"); if (!g) return;
        var keys = Object.keys(SL.THEMES), cur = deck().theme, pics = keys.filter(function (k) { return SL.THEMES[k].picture; }), show = keys.filter(function (k) { return !SL.THEMES[k].picture; }).slice(0, 4).concat(pics.filter(function (k, i) { return i % 29 === 0; }).slice(0, 4));
        if (show.indexOf(cur) < 0) show = [cur].concat(show.slice(0, 7));
        g.innerHTML = show.map(function (k) { return themeBtn(k, 84); }).join("") + "<button type='button' class='sl-fxmore' data-cmd='themeMore' data-keep title='All themes'><i class='fa fa-caret-down'></i></button>";
    }
    on("themeMore", function () {
        var keys = Object.keys(SL.THEMES), pics = keys.filter(function (k) { return SL.THEMES[k].picture; }), flat = keys.filter(function (k) { return !SL.THEMES[k].picture; }), lights = flat.filter(function (k) { return !SL.THEMES[k].dark; }), darks = flat.filter(function (k) { return SL.THEMES[k].dark; });
        var html = "<div class='sl-fxg-h'>This presentation</div><div class='sl-fxg-row'>" + themeBtn(deck().theme, 120) + "</div>" +
            "<div class='sl-fxg-h'>Picture themes (" + pics.length + ")</div><div class='sl-fxg-row'>" + pics.map(function (k) { return themeBtn(k, 120); }).join("") + "</div>" +
            "<div class='sl-fxg-h'>Light themes</div><div class='sl-fxg-row'>" + lights.map(function (k) { return themeBtn(k, 120); }).join("") + "</div>" +
            "<div class='sl-fxg-h'>Dark themes</div><div class='sl-fxg-row'>" + darks.map(function (k) { return themeBtn(k, 120); }).join("") + "</div>" +
            "<p class='sl-pop-note'><button type='button' class='sl-info-link' data-cmd='newGallery'><i class='fa fa-th-large'></i> Search all themes and starter presentations…</button></p>" + "<p class='sl-pop-note'>Point at a theme to see it on your slide. Picking one also resets Colours, Fonts, Effects and Background styles to the theme's own.</p>";
        SL.popover(anchor("themeMore"), html, "sl-fxpop sl-themepop");
    });
    function anchor(cmd) { return document.querySelector('.vk-ribbon-tab.active [data-cmd="' + cmd + '"]') || document.querySelector('[data-cmd="' + cmd + '"]'); }

    // picking a theme or a variant resets the overrides, like PowerPoint
    var baseThemeCmd = VK.handlers.theme, baseVariantCmd = VK.handlers.variant;
    on("theme", function (k) { if (!SL.THEMES[k]) return; endPreview(); var d = D(); if (k !== deck().theme || d.colors || d.custom || d.fonts || d.bg != null || d.effects) { deck().design = {}; } SL.mark(); deck().theme = k; deck().variant = 0; SL.draw(); SL.changed(); SL.refresh(); });
    on("variant", function (v) { endPreview(); SL.stopEdit(); SL.mark(); var d = D(); delete d.colors; delete d.custom; deck().variant = +v; SL.draw(); SL.changed(); SL.refresh(); });
    void baseThemeCmd; void baseVariantCmd;

    // ---- Variants, Colours, Fonts, Effects, Background styles: popovers
    function setD(fn, msg) { endPreview(); SL.stopEdit(); SL.mark(); fn(D()); SL.draw(); SL.changed(); SL.refresh(); if (msg) VK.toast(msg, "success", { duration: 1600 }); }
    on("dsVariants", function () {
        var t = baseTheme(), html = "<div class='sl-pop-h'>Variants of " + esc(t.name) + "</div><div class='sl-fxg-row'>" + t.v.map(function (v, i) {
            return "<button type='button' class='sl-thb" + (i === deck().variant && !scheme() ? " on" : "") + "' data-cmd='variant' data-arg='" + i + "' title='Variant " + (i + 1) + "'>" + themeThumb(deck().theme, 120, i) + "<small>Variant " + (i + 1) + "</small></button>";
        }).join("") + "</div>";
        SL.popover(anchor("dsVariants"), html, "sl-fxpop sl-dspop");
    });
    on("dsColors", function () {
        var cur = D().custom ? "custom" : D().colors || "";
        var row = function (k, name, list) { return "<button type='button' class='sl-optrow" + (cur === k ? " on" : "") + "' data-cmd='dsColor' data-arg='" + k + "'><span class='sl-ds-sws'>" + list.map(function (c) { return "<i style='background:" + c + "'></i>"; }).join("") + "</span><span>" + esc(name) + "</span></button>"; };
        var t0 = baseTheme(), a = t0.v[deck().variant] || t0.v[0], html = "<div class='sl-pop-h'>Colours</div>" + row("", "Theme colours (" + esc(baseTheme().name) + ")", [a[0], a[1]].concat(basePal().slice(2, 8))) +
            "<div class='sl-pop-sep'></div><div class='sl-ds-scroll'>" + COLORS.map(function (c) { return row(c[0], c[1], [c[2], c[3]].concat(c[4])); }).join("") + "</div>" +
            "<div class='sl-pop-sep'></div><div class='sl-ds-custom'><span>Customise:</span><label>Accent <input type='color' id='dsAcc' value='" + hex(SL.acc()[0]) + "'></label><label>Second <input type='color' id='dsAcc2' value='" + hex(SL.acc()[1]) + "'></label><button type='button' class='vk-btn vk-btn-primary' data-cmd='dsCustom'>Apply</button></div>";
        SL.popover(anchor("dsColors"), html, "sl-optpop sl-dspop wide");
    });
    on("dsColor", function (k) { setD(function (d) { delete d.custom; if (k) d.colors = k; else delete d.colors; }); });
    on("dsCustom", function () { var a = document.getElementById("dsAcc").value, b = document.getElementById("dsAcc2").value; setD(function (d) { delete d.colors; d.custom = { acc: a, acc2: b }; }, "Your colours are on every slide."); });
    on("dsFonts", function () {
        var t = baseTheme(), cur = D().fonts || "";
        var row = function (k, name, h, b) { return "<button type='button' class='sl-fontrow" + (cur === k ? " on" : "") + "' data-cmd='dsFont' data-arg='" + k + "'><b style='font-family:&quot;" + h + "&quot;'>Aa</b><span><em>" + esc(name) + "</em><strong style='font-family:&quot;" + h + "&quot;'>" + esc(h) + "</strong><small style='font-family:&quot;" + b + "&quot;'>" + esc(b) + "</small></span></button>"; };
        var html = "<div class='sl-pop-h'>Fonts</div>" + row("", "Theme fonts", t.hfont || t.font, t.font) + "<div class='sl-pop-sep'></div><div class='sl-ds-scroll'>" + FONTS.map(function (f) { return row(f[0], f[1], f[2], f[3]); }).join("") + "</div>";
        SL.popover(anchor("dsFonts"), html, "sl-optpop sl-dspop");
    });
    on("dsFont", function (k) { setD(function (d) { if (k) d.fonts = k; else delete d.fonts; }); });
    on("dsEffects", function () {
        var cur = D().effects || "flat", a = SL.acc();
        var html = "<div class='sl-pop-h'>Effects on shapes and pictures</div><div class='sl-ds-fx'>" + EFFECTS.map(function (e) {
            return "<button type='button' class='sl-ds-fxb fx-" + e[0] + (cur === e[0] ? " on" : "") + "' data-cmd='dsEffect' data-arg='" + e[0] + "' title='" + esc(e[2]) + "'><span class='sl-ds-fxs'><i style='background:" + a[0] + "'></i><i class='c' style='background:" + a[1] + "'></i></span><small>" + esc(e[1]) + "</small></button>";
        }).join("") + "</div>";
        SL.popover(anchor("dsEffects"), html, "sl-optpop sl-dspop wide");
    });
    on("dsEffect", function (k) { setD(function (d) { if (k && k !== "flat") d.effects = k; else delete d.effects; }); });
    on("dsBgStyles", function () {
        var cur = D().bg, l = bgStyles(), t = SL.theme();
        var html = "<div class='sl-pop-h'>Background styles</div><div class='sl-ds-bgs'>" + l.map(function (b, i) {
            return "<button type='button' class='sl-ds-bg" + (cur === i ? " on" : "") + "' data-cmd='dsBg' data-arg='" + i + "' title='Style " + (i + 1) + "' style='background:" + b.css + ";color:" + (b.dark ? "#fff" : t.dark ? "#1F2238" : t.title) + "'>Aa</button>";
        }).join("") + "</div><div class='sl-pop-sep'></div>" +
            "<button type='button' class='sl-optrow' data-cmd='dsBg' data-arg=''><i class='fa fa-undo'></i><span>Theme's own background</span></button>" +
            "<button type='button' class='sl-optrow' data-cmd='bgDialog'><i class='fa fa-paint-brush'></i><span>Format background…</span></button>";
        SL.popover(anchor("dsBgStyles"), html, "sl-optpop sl-dspop");
    });
    on("dsBg", function (i) { setD(function (d) { if (i === "" || i == null) delete d.bg; else d.bg = +i; }); });
    on("dsReset", function () { setD(function (d) { delete d.colors; delete d.custom; delete d.fonts; delete d.effects; delete d.bg; }, "Back to the theme's own colours, fonts and background."); });

    // ---- live preview: point at a theme, colour, font, effect or background and the slide shows it
    var pv = null, PV = { theme: 1, variant: 1, dsColor: 1, dsFont: 1, dsEffect: 1, dsBg: 1 };
    function snap() { return { theme: deck().theme, variant: deck().variant, design: JSON.stringify(deck().design || {}) }; }
    function put(o) { deck().theme = o.theme; deck().variant = o.variant; deck().design = JSON.parse(o.design); }
    function preview(cmd, arg) {
        if (SL.editing && SL.editing() >= 0) return;
        if (!pv) pv = snap();
        put(pv); var d = D();
        if (cmd === "theme") { deck().theme = arg; deck().variant = 0; deck().design = {}; }
        else if (cmd === "variant") { deck().variant = +arg; delete d.colors; delete d.custom; }
        else if (cmd === "dsColor") { delete d.custom; if (arg) d.colors = arg; else delete d.colors; }
        else if (cmd === "dsFont") { if (arg) d.fonts = arg; else delete d.fonts; }
        else if (cmd === "dsEffect") { if (arg !== "flat") d.effects = arg; else delete d.effects; }
        else if (cmd === "dsBg") { if (arg === "") delete d.bg; else d.bg = +arg; }
        SL.drawStage(); put(pv);
    }
    function endPreview() { if (!pv) return; put(pv); pv = null; }
    function leave() { if (!pv) return; endPreview(); SL.drawStage(); }
    document.addEventListener("mouseover", function (e) {
        var b = e.target.closest && e.target.closest("button[data-cmd]"); if (!b || !PV[b.getAttribute("data-cmd")]) return;
        if (!b.closest(".sl-pop, #themeGal")) return;
        clearTimeout(leaveT); preview(b.getAttribute("data-cmd"), b.getAttribute("data-arg") || "");
    });
    var leaveT = 0;
    document.addEventListener("mouseout", function (e) {
        var b = e.target.closest && e.target.closest("button[data-cmd]"); if (!b || !PV[b.getAttribute("data-cmd")] || !b.closest(".sl-pop, #themeGal")) return;
        var to = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest("button[data-cmd]"); if (to && PV[to.getAttribute("data-cmd")]) return;
        clearTimeout(leaveT); leaveT = setTimeout(leave, 60);
    });
    var baseClose = SL.closePop; SL.closePop = function () { baseClose(); leave(); };

    // keep the gallery and the buttons in step
    var lastSig = "";
    SL.refreshers.push(function () {
        var sig = deck().theme + "|" + deck().variant + "|" + JSON.stringify(deck().design || {});
        if (sig !== lastSig || !document.querySelector("#themeGal .sl-thb")) { lastSig = sig; drawGallery(); }
        var d = deck().design || {};
        [["dsColors", d.colors || d.custom], ["dsFonts", d.fonts], ["dsEffects", d.effects], ["dsBgStyles", d.bg != null]].forEach(function (x) { document.querySelectorAll('[data-cmd="' + x[0] + '"]').forEach(function (b) { b.classList.toggle("sl-ds-set", !!x[1]); }); });
    });
    drawGallery();
    SL.DESIGN = { COLORS: COLORS, FONTS: FONTS, EFFECTS: EFFECTS, bgStyles: bgStyles };
})();
