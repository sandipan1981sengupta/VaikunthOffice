/* Vishwaroopa Slides · Shape effects, as in PowerPoint: Preset, Shadow (outer, inner, perspective), Reflection, Glow,
   Soft edges, Bevel, 3-D rotation and Transparency. Stored on the box as b.fx = { shadow, sc, reflect, glow, gc, soft, bevel, rot };
   drawn with CSS filters and a few SVG filters (bevel, inner shadow, soft edges) that live once in the page. */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc;

    // ------------------------------------------------------------ the catalogue
    var DIRS = { tl: [-1, -1, "Top left"], t: [0, -1, "Top"], tr: [1, -1, "Top right"], l: [-1, 0, "Left"], c: [0, 0, "Centre"], r: [1, 0, "Right"], bl: [-1, 1, "Bottom left"], b: [0, 1, "Bottom"], br: [1, 1, "Bottom right"] };
    var DIR_KEYS = ["br", "b", "bl", "r", "c", "l", "tr", "t", "tl"];
    var PERSP = { pBelow: "Perspective: below", pUR: "Perspective: upper right", pUL: "Perspective: upper left", pLR: "Perspective: lower right", pLL: "Perspective: lower left" };
    var REFLECT = [["t0", "Tight, touching", 25, 0], ["h0", "Half, touching", 50, 0], ["f0", "Full, touching", 90, 0], ["t4", "Tight, 4 pt offset", 25, 5], ["h4", "Half, 4 pt offset", 50, 5], ["f4", "Full, 4 pt offset", 90, 5], ["t8", "Tight, 8 pt offset", 25, 11], ["h8", "Half, 8 pt offset", 50, 11], ["f8", "Full, 8 pt offset", 90, 11]];
    var GLOW = [5, 8, 11, 18];
    var SOFT = [1, 2.5, 5, 10, 25, 50];
    // bevel: blur, height, shine, sharpness, light angle, sunken
    var BEVEL = [["circle", "Circle", 4, 5, 1.1, 20, 225], ["relaxed", "Relaxed inset", 3, 3, .8, 16, 225], ["cross", "Cross", 2, 6, 1, 30, 225, true], ["coolSlant", "Cool slant", 2.5, 7, 1.2, 40, 200],
        ["angle", "Angle", 1.5, 8, 1.3, 50, 225], ["softRound", "Soft round", 6, 4, .9, 12, 225], ["convex", "Convex", 9, 5, 1, 14, 225], ["slope", "Slope", 3, 10, 1.1, 30, 250],
        ["divot", "Divot", 3, 5, 1, 24, 225, true], ["riblet", "Riblet", 1, 4, .9, 40, 225, true], ["hardEdge", "Hard edge", 1, 12, 1.4, 60, 225], ["artDeco", "Art deco", 2, 9, 1.2, 35, 135]];
    var B_BY = {}; BEVEL.forEach(function (x) { B_BY[x[0]] = x; });
    var ROT = [["isoTop", "Isometric: top up", "rotateX(55deg) rotateZ(-45deg)"], ["isoBottom", "Isometric: bottom down", "rotateX(-55deg) rotateZ(-45deg)"], ["isoLeft", "Isometric: left down", "rotateY(50deg) rotateX(15deg)"], ["isoRight", "Isometric: right up", "rotateY(-50deg) rotateX(-15deg)"],
        ["offAxis1", "Off axis 1: right", "rotateY(-25deg) rotateX(10deg)"], ["offAxis2", "Off axis 2: left", "rotateY(25deg) rotateX(10deg)"],
        ["pFront", "Perspective: front", "perspective(700px) rotateX(18deg)"], ["pLeft", "Perspective: left", "perspective(700px) rotateY(28deg)"], ["pRight", "Perspective: right", "perspective(700px) rotateY(-28deg)"],
        ["pBelow", "Perspective: below", "perspective(700px) rotateX(-28deg)"], ["pHeroic", "Perspective: heroic", "perspective(500px) rotateX(-20deg) rotateY(-22deg)"], ["pRelaxed", "Perspective: relaxed", "perspective(900px) rotateX(45deg)"]];
    var R_BY = {}; ROT.forEach(function (x) { R_BY[x[0]] = x; });
    var PRESETS = [
        ["p1", { bevel: "circle" }], ["p2", { bevel: "softRound", shadow: "o-br" }], ["p3", { bevel: "convex", shadow: "o-b" }], ["p4", { bevel: "relaxed", shadow: "o-c" }],
        ["p5", { bevel: "angle", shadow: "o-br", reflect: "t0" }], ["p6", { bevel: "slope", glow: 8 }], ["p7", { bevel: "coolSlant", shadow: "pBelow" }], ["p8", { soft: 5, shadow: "o-b" }],
        ["p9", { bevel: "circle", rot: "isoTop", shadow: "o-br" }], ["p10", { bevel: "softRound", rot: "pRelaxed", shadow: "pBelow" }], ["p11", { bevel: "hardEdge", rot: "offAxis1", shadow: "o-br" }], ["p12", { bevel: "convex", rot: "pRight", reflect: "h4" }]];

    // ------------------------------------------------------------ SVG filters, once per page
    (function () {
        var d = "";
        BEVEL.forEach(function (x) {
            var b = x[2], h = x[3], sc = x[4], ex = x[5], az = x[6], sunk = x[7] ? 180 : 0;
            d += "<filter id='slBev-" + x[0] + "' x='-5%' y='-5%' width='110%' height='110%' color-interpolation-filters='sRGB'>" +
                "<feGaussianBlur in='SourceAlpha' stdDeviation='" + b + "' result='bl'/>" +
                "<feSpecularLighting in='bl' surfaceScale='" + h + "' specularConstant='" + sc + "' specularExponent='" + ex + "' lighting-color='#fff' result='hi'><feDistantLight azimuth='" + (az + sunk) + "' elevation='42'/></feSpecularLighting>" +
                "<feComposite in='hi' in2='SourceAlpha' operator='in' result='hi2'/>" +
                "<feDiffuseLighting in='bl' surfaceScale='" + h + "' diffuseConstant='1' lighting-color='#fff' result='df'><feDistantLight azimuth='" + (az + sunk) + "' elevation='50'/></feDiffuseLighting>" +
                "<feComposite in='df' in2='SourceAlpha' operator='in' result='df2'/>" +
                "<feBlend in='SourceGraphic' in2='df2' mode='multiply' result='sh'/>" +
                "<feComposite in='sh' in2='hi2' operator='arithmetic' k1='0' k2='1' k3='.75' k4='0' result='o'/>" +
                "<feComposite in='o' in2='SourceAlpha' operator='in'/></filter>";
        });
        DIR_KEYS.forEach(function (k) {
            var o = DIRS[k];
            d += "<filter id='slIn-" + k + "' x='0' y='0' width='100%' height='100%'>" +
                "<feComponentTransfer in='SourceAlpha' result='inv'><feFuncA type='table' tableValues='1 0'/></feComponentTransfer>" +
                "<feOffset in='inv' dx='" + -o[0] * 4 + "' dy='" + -o[1] * 4 + "' result='off'/><feGaussianBlur in='off' stdDeviation='" + (k === "c" ? 7 : 4) + "' result='bl'/>" +
                "<feFlood flood-color='#000' flood-opacity='.75'/><feComposite in2='bl' operator='in' result='sh'/>" +
                "<feComposite in='sh' in2='SourceAlpha' operator='in' result='sh2'/>" +
                "<feMerge><feMergeNode in='SourceGraphic'/><feMergeNode in='sh2'/></feMerge></filter>";
        });
        SOFT.forEach(function (r) {
            var id = String(r).replace(".", "_");
            d += "<filter id='slSoft-" + id + "' x='0' y='0' width='100%' height='100%'>" +
                "<feMorphology in='SourceAlpha' operator='erode' radius='" + r / 2 + "' result='e'/><feGaussianBlur in='e' stdDeviation='" + r / 2 + "' result='m'/>" +
                "<feComposite in='SourceGraphic' in2='m' operator='in'/></filter>";
        });
        var s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        s.setAttribute("width", "0"); s.setAttribute("height", "0"); s.setAttribute("aria-hidden", "true"); s.style.position = "absolute";
        s.innerHTML = "<defs>" + d + "</defs>"; document.body.appendChild(s);
    })();

    // ------------------------------------------------------------ an effect as CSS
    function rgba(c, a) { c = String(c || "#000000"); var m = /^#([0-9a-f]{6})$/i.exec(c); if (!m) return c; var n = parseInt(m[1], 16); return "rgba(" + (n >> 16 & 255) + "," + (n >> 8 & 255) + "," + (n & 255) + "," + a + ")"; }
    function css(fx) {
        var f = [], t = "", refl = "";
        if (!fx) return { f: "", t: "", r: "" };
        if (fx.soft) f.push("url(#slSoft-" + String(fx.soft).replace(".", "_") + ")");
        if (fx.bevel && B_BY[fx.bevel]) f.push("url(#slBev-" + fx.bevel + ")");
        var sh = fx.shadow || "", sc = fx.sc || "#000000";
        if (/^i-/.test(sh)) f.push("url(#slIn-" + sh.slice(2) + ")");
        if (fx.glow) { var gc = fx.gc || SL.acc()[0]; f.push("drop-shadow(0 0 " + fx.glow * .55 + "px " + rgba(gc, .85) + ")", "drop-shadow(0 0 " + fx.glow + "px " + rgba(gc, .6) + ")"); }
        if (/^o-/.test(sh)) { var o = DIRS[sh.slice(2)] || DIRS.br; f.push("drop-shadow(" + o[0] * 5 + "px " + o[1] * 5 + "px " + (sh === "o-c" ? 10 : 6) + "px " + rgba(sc, .42) + ")"); }
        if (PERSP[sh]) {
            var p = { pBelow: [0, 22, 12], pUR: [14, -10, 12], pUL: [-14, -10, 12], pLR: [16, 14, 14], pLL: [-16, 14, 14] }[sh];
            f.push("drop-shadow(" + p[0] + "px " + p[1] + "px " + p[2] + "px " + rgba(sc, .3) + ")");
        }
        if (fx.rot && R_BY[fx.rot]) t = R_BY[fx.rot][2];
        if (fx.reflect) { var r = REFLECT.filter(function (x) { return x[0] === fx.reflect; })[0]; if (r) refl = "below " + r[3] + "px linear-gradient(transparent " + (100 - r[2]) + "%, rgba(255,255,255,.45))"; }
        return { f: f.join(" "), t: t, r: refl };
    }
    function empty(fx) { if (!fx) return true; for (var k in fx) if (fx[k] && k !== "sc" && k !== "gc") return false; return true; }
    SL.fxBox = function (b) {
        if (empty(b.fx)) return { cls: "", st: "" };
        var c = css(b.fx), st = "";
        if (c.f) st += "--fxf:" + c.f + ";";
        if (c.t) st += "--fx3d:" + c.t + (b.flipH ? " scaleX(-1)" : "") + ";";
        if (c.r) st += "-webkit-box-reflect:" + c.r + ";";
        return { cls: (c.f ? " fxon" : "") + (c.t ? " fx3d" : ""), st: st.replace(/'/g, "&#39;") };
    };
    SL.fxPptxShadow = function (b) {
        var s = b.fx && b.fx.shadow; if (!s) return null;
        var col = String(b.fx.sc || "#000000").replace("#", "");
        if (/^[oi]-/.test(s)) { var k = s.slice(2), ang = { r: 0, br: 45, b: 90, bl: 135, l: 180, tl: 225, t: 270, tr: 315, c: 90 }[k]; return { type: s[0] === "o" ? "outer" : "inner", angle: ang, offset: k === "c" ? 0 : 3, blur: k === "c" ? 8 : 5, color: col, opacity: .45 }; }
        return { type: "outer", angle: 90, offset: 8, blur: 9, color: col, opacity: .3 };
    };

    // ------------------------------------------------------------ the Effects menu: categories on the left, a gallery on the right
    var CATS = [["preset", "Preset", "magic"], ["shadow", "Shadow", "clone"], ["reflect", "Reflection", "tint"], ["glow", "Glow", "sun-o"], ["soft", "Soft edges", "circle-o"], ["bevel", "Bevel", "square"], ["rot", "3-D rotation", "cube"], ["opacity", "Transparency", "adjust"]];
    var cat = "preset";
    function thumb(fx, title, arg, on) {
        var c = css(fx), a = SL.acc()[0];
        return "<button type='button' class='sl-fxi" + (on ? " on" : "") + "' data-cmd='fxSet' data-arg='" + esc(arg) + "' title='" + esc(title) + "'><span class='sl-fxt-wrap'><i class='sl-fxt' style='background:" + a + ";" +
            (fx && /^i-/.test(fx.shadow || "") ? (function () { var o = DIRS[fx.shadow.slice(2)] || DIRS.c; return "box-shadow:inset " + -o[0] * 3 + "px " + -o[1] * 3 + "px 5px rgba(0,0,0,.55);"; })() : c.f ? "filter:" + c.f + ";" : "") + (c.t ? "transform:" + c.t + ";" : "") + (c.r ? "-webkit-box-reflect:" + c.r + ";" : "") + "'></i></span></button>";
    }
    function none(arg, text, on) { return "<button type='button' class='sl-optrow" + (on ? " on" : "") + "' data-cmd='fxSet' data-arg='" + arg + "'><i class='fa fa-ban'></i><span>" + text + "</span></button>"; }
    function cur() { var b = SL.box(); return (b && b.fx) || {}; }
    function pane() {
        var f = cur(), h = "", a = SL.acc();
        if (cat === "preset") {
            h = none("preset:", "No preset", empty(f)) + "<div class='sl-fx-h'>Presets</div><div class='sl-fx-grid'>" + PRESETS.map(function (p, i) { return thumb(p[1], "Preset " + (i + 1), "preset:" + p[0]); }).join("") + "</div>";
        } else if (cat === "shadow") {
            h = none("shadow:", "No shadow", !f.shadow) +
                "<div class='sl-fx-h'>Outer</div><div class='sl-fx-grid g3'>" + DIR_KEYS.map(function (k) { return thumb({ shadow: "o-" + k, sc: f.sc }, "Offset: " + DIRS[k][2], "shadow:o-" + k, f.shadow === "o-" + k); }).join("") + "</div>" +
                "<div class='sl-fx-h'>Inner</div><div class='sl-fx-grid g3'>" + DIR_KEYS.map(function (k) { return thumb({ shadow: "i-" + k }, "Inside: " + DIRS[k][2], "shadow:i-" + k, f.shadow === "i-" + k); }).join("") + "</div>" +
                "<div class='sl-fx-h'>Perspective</div><div class='sl-fx-grid'>" + Object.keys(PERSP).map(function (k) { return thumb({ shadow: k, sc: f.sc }, PERSP[k], "shadow:" + k, f.shadow === k); }).join("") + "</div>" +
                "<label class='sl-fx-col'><span>Shadow colour</span><input type='color' data-fxcol='sc' value='" + (f.sc || "#000000") + "'></label>";
        } else if (cat === "reflect") {
            h = none("reflect:", "No reflection", !f.reflect) + "<div class='sl-fx-h'>Reflection variations</div><div class='sl-fx-grid g3 tall'>" + REFLECT.map(function (r) { return thumb({ reflect: r[0] }, r[1], "reflect:" + r[0], f.reflect === r[0]); }).join("") + "</div>";
        } else if (cat === "glow") {
            var pal = SL.palette().slice(0, 6);
            h = none("glow:", "No glow", !f.glow) + "<div class='sl-fx-h'>Glow variations</div><div class='sl-fx-grid g6'>" +
                GLOW.map(function (g) { return pal.map(function (c) { return thumb({ glow: g, gc: c }, g + " pt glow", "glow:" + g + ":" + c, f.glow === g && f.gc === c); }).join(""); }).join("") + "</div>" +
                "<label class='sl-fx-col'><span>More glow colours</span><input type='color' data-fxcol='gc' value='" + (f.gc || a[0]) + "'></label>";
        } else if (cat === "soft") {
            h = none("soft:", "No soft edges", !f.soft) + "<div class='sl-fx-h'>Soft edge variations</div><div class='sl-fx-grid g3'>" + SOFT.map(function (r) { return thumb({ soft: r }, r + " pt", "soft:" + r, f.soft === r) ; }).join("") + "</div>";
        } else if (cat === "bevel") {
            h = none("bevel:", "No bevel", !f.bevel) + "<div class='sl-fx-h'>Bevel</div><div class='sl-fx-grid'>" + BEVEL.map(function (x) { return thumb({ bevel: x[0] }, x[1], "bevel:" + x[0], f.bevel === x[0]); }).join("") + "</div>";
        } else if (cat === "rot") {
            h = none("rot:", "No rotation", !f.rot) + "<div class='sl-fx-h'>Parallel</div><div class='sl-fx-grid'>" + ROT.slice(0, 6).map(function (x) { return thumb({ rot: x[0], bevel: "softRound" }, x[1], "rot:" + x[0], f.rot === x[0]); }).join("") + "</div>" +
                "<div class='sl-fx-h'>Perspective</div><div class='sl-fx-grid'>" + ROT.slice(6).map(function (x) { return thumb({ rot: x[0], bevel: "softRound" }, x[1], "rot:" + x[0], f.rot === x[0]); }).join("") + "</div>";
        } else if (cat === "opacity") {
            var b = SL.box(), op = b ? b.opacity : 1;
            h = "<div class='sl-fx-h'>Transparency</div>" + [[1, "Solid"], [.85, "15%"], [.75, "25%"], [.5, "50%"], [.25, "75%"]].map(function (o) { return "<button type='button' class='sl-optrow" + (Math.abs(op - o[0]) < .01 ? " on" : "") + "' data-cmd='opacity' data-arg='" + o[0] + "'><i class='fa fa-adjust' style='opacity:" + o[0] + "'></i><span>" + o[1] + "</span></button>"; }).join("");
        }
        return h;
    }
    function menuHtml() {
        return "<div class='sl-fxmenu'><nav>" + CATS.map(function (c) { return "<button type='button' class='sl-fxcat" + (c[0] === cat ? " on" : "") + "' data-fxcat='" + c[0] + "'><i class='fa fa-" + c[2] + "'></i><span>" + c[1] + "</span><i class='fa fa-angle-right'></i></button>"; }).join("") +
            "<div class='sl-pop-sep'></div><button type='button' class='sl-fxcat' data-cmd='fxClear'><i class='fa fa-eraser'></i><span>Clear all effects</span></button></nav><section class='sl-fxpane'>" + pane() + "</section></div>";
    }
    var popEl = null;
    on("fxMenu", function () {
        if (!SL.selBoxes().length) { VK.toast("Select a shape, picture or text box first."); return; }
        VK.closeRibbonMenus();
        var a = document.querySelector('.vk-ribbon-panel:not([hidden]) [data-cmd="fxMenu"]') || document.querySelector('[data-cmd="fxMenu"]');
        popEl = SL.popover(a, menuHtml(), "sl-optpop sl-fxpopm");
    });
    function redrawPane() { if (!popEl || !document.body.contains(popEl)) return; popEl.querySelectorAll("[data-fxcat]").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-fxcat") === cat); }); popEl.querySelector(".sl-fxpane").innerHTML = pane(); }
    document.addEventListener("mouseover", function (e) { var b = e.target.closest && e.target.closest("[data-fxcat]"); if (b && b.getAttribute("data-fxcat") !== cat) { cat = b.getAttribute("data-fxcat"); redrawPane(); } });
    document.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-fxcat]"); if (b) { cat = b.getAttribute("data-fxcat"); redrawPane(); } });

    function apply(arg, list) {
        var i = arg.indexOf(":"), k = arg.slice(0, i), v = arg.slice(i + 1);
        list.forEach(function (b) {
            var fx = b.fx || {};
            if (k === "preset") { var p = PRESETS.filter(function (x) { return x[0] === v; })[0]; fx = p ? JSON.parse(JSON.stringify(p[1])) : {}; }
            else if (k === "glow") { var g = v.split(":"); if (!v) delete fx.glow; else { fx.glow = +g[0]; fx.gc = g[1] || fx.gc; } }
            else if (k === "soft") { if (v) fx.soft = +v; else delete fx.soft; }
            else { if (v) fx[k] = v; else delete fx[k]; }
            if (fx.shadow) b.shadow = false;
            b.fx = empty(fx) ? undefined : fx; if (!b.fx) delete b.fx;
        });
    }
    on("fxSet", function (arg) { endPv(); var l = SL.selBoxes(); if (!l.length) return; SL.stopEdit(true); SL.mark(); apply(arg, l); SL.commit(); });
    on("fxClear", function () { endPv(); var l = SL.selBoxes(); if (!l.length) return; SL.mark(); l.forEach(function (b) { delete b.fx; b.shadow = false; }); SL.commit(); });
    document.addEventListener("change", function (e) {
        var i = e.target; if (!i.matches || !i.matches("[data-fxcol]")) return;
        var key = i.getAttribute("data-fxcol"), l = SL.selBoxes(); if (!l.length) return;
        SL.mark(); l.forEach(function (b) { var fx = b.fx || (b.fx = {}); fx[key] = i.value; if (key === "gc" && !fx.glow) fx.glow = 8; if (key === "sc" && !fx.shadow) fx.shadow = "o-br"; }); SL.commit(); redrawPane();
    });
    // the old Shadow on / off keeps working, as an outer shadow
    on("shadow", function () { var l = SL.selBoxes(); if (!l.length) return; var v = !(l[0].fx && l[0].fx.shadow) && !l[0].shadow; SL.mark(); l.forEach(function (b) { b.shadow = false; var fx = b.fx || {}; if (v) fx.shadow = "o-br"; else delete fx.shadow; b.fx = empty(fx) ? undefined : fx; if (!b.fx) delete b.fx; }); SL.commit(); });

    // live preview while pointing at an effect
    var pv = null;
    function endPv() { if (!pv) return; pv.forEach(function (x) { if (x.fx === undefined) delete x.b.fx; else x.b.fx = x.fx; x.b.shadow = x.sh; }); pv = null; }
    document.addEventListener("mouseover", function (e) {
        var b = e.target.closest && e.target.closest(".sl-fxpopm [data-cmd=fxSet]"); if (!b) return;
        var l = SL.selBoxes(); if (!l.length) return;
        endPv(); pv = l.map(function (x) { return { b: x, fx: x.fx ? JSON.parse(JSON.stringify(x.fx)) : undefined, sh: x.shadow }; });
        apply(b.getAttribute("data-arg"), l); var sel = SL.sel.slice(); SL.drawStage(); SL.sel = sel; endPv();
        pvOn = true;
    });
    var pvOn = false;
    document.addEventListener("mouseout", function (e) {
        var b = e.target.closest && e.target.closest(".sl-fxpopm [data-cmd=fxSet]"); if (!b || !pvOn) return;
        var to = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(".sl-fxpopm [data-cmd=fxSet]"); if (to) return;
        pvOn = false; var sel = SL.sel.slice(); SL.drawStage(); SL.select(sel);
    });
    SL.FX = { css: css, PRESETS: PRESETS, BEVEL: BEVEL, ROT: ROT };
})();
