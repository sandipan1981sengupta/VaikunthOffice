/* Vishwaroopa Slides · contextual tabs and the Picture Format tab.
   Pictures keep their original file; everything else is a setting on the box and is drawn with CSS and SVG filters:
   b.pic = { br, ct, sat, temp, sharp, recolor, art }, b.picStyle, b.crop = { l, t, r, b } (fractions), b.cropShape.
   For export the picture is baked into a PNG with the same filters (SL.bakePicture). Our own designs throughout. */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc;
    function each(fn) { SL.each(fn); }
    function pics() { return SL.selBoxes().filter(function (b) { return b.kind === "image" && b.src; }); }
    function eachPic(fn) { if (!pics().length) { VK.toast("Select a picture first."); return; } SL.stopEdit(true); SL.mark(); pics().forEach(fn); SL.commit(); }

    // ------------------------------------------------------------ contextual tabs: show only while something of their kind is selected
    var CTX = {
        "picture-format": function (b) { return b.kind === "image"; },
        "table-design": function (b) { return b.kind === "table"; }, "table-layout": function (b) { return b.kind === "table"; },
        "chart-design": function (b) { return b.kind === "chart"; }, "chart-format": function (b) { return b.kind === "chart"; },
        "playback": function (b) { return b.kind === "video" || b.kind === "audio"; }
    };
    SL.ctxTabs = CTX;
    SL.refreshers.push(function () {
        var b = SL.box(SL.editing() >= 0 ? SL.editing() : null);
        Object.keys(CTX).forEach(function (k) {
            var t = document.querySelector('.vk-ribbon-tab[data-tab="' + k + '"]'); if (!t) return;
            var show = !!(b && CTX[k](b)); t.hidden = !show; t.classList.add("vk-ctx-tab");
            if (!show && t.classList.contains("active")) { var h = document.querySelector('.vk-ribbon-tab[data-tab="home"]'); if (h) h.click(); }
        });
    });

    // ------------------------------------------------------------ the filter catalogue (one hidden SVG with every filter)
    var TEMPS = [4700, 5300, 5900, 6500, 7200, 7800, 8800, 10000, 11200];
    function tempRB(k) { var d = (k - 6500) / 6500; return [1 - d * .55, 1 + d * .55]; }
    var RECOLOR = [["", "No recolour"], ["gray", "Greyscale"], ["sepia", "Sepia"], ["wash", "Washout"], ["bw25", "Black and white: 25%"], ["bw50", "Black and white: 50%"], ["bw75", "Black and white: 75%"]];
    var ARTS = [["", "None"], ["pencil", "Pencil sketch"], ["lines", "Line drawing"], ["chalk", "Chalk sketch"], ["paint", "Paint strokes"], ["water", "Watercolour"], ["blur", "Blur"],
        ["glowEdges", "Glowing edges"], ["poster", "Cut-out"], ["grain", "Film grain"], ["glass", "Frosted glass"], ["cement", "Cement"], ["plastic", "Plastic wrap"], ["copy", "Photocopy"], ["mosaic", "Mosaic bubbles"], ["crisscross", "Criss-cross etching"], ["marker", "Marker"], ["soften", "Soft glow"]];
    var DUO = null; // filled per theme: [["d0", colour], ...]
    function duoList() { var p = SL.palette(); var l = []; p.slice(0, 7).forEach(function (c, i) { c = SL.resolve(c); l.push(["dk" + i, c, "dark"]); l.push(["lt" + i, c, "light"]); }); return l; }
    function rgb(c) { c = String(c || "#000").replace("#", ""); if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2]; var n = parseInt(c, 16) || 0; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
    var defsEl = null, duoSig = "";
    function buildDefs() {
        var d = "";
        TEMPS.forEach(function (k) { var m = tempRB(k); d += "<filter id='slPT-" + k + "' color-interpolation-filters='sRGB'><feColorMatrix type='matrix' values='" + m[0] + " 0 0 0 0  0 1 0 0 0  0 0 " + m[1] + " 0 0  0 0 0 1 0'/></filter>"; });
        [["sharp1", "0 -0.5 0 -0.5 3 -0.5 0 -0.5 0"], ["sharp2", "0 -1 0 -1 5 -1 0 -1 0"], ["sharp3", "-1 -1 -1 -1 9 -1 -1 -1 -1"]].forEach(function (s) { d += "<filter id='slPS-" + s[0] + "' color-interpolation-filters='sRGB'><feConvolveMatrix order='3' kernelMatrix='" + s[1] + "' preserveAlpha='true'/></filter>"; });
        [["soft1", 1], ["soft2", 2]].forEach(function (s) { d += "<filter id='slPS-" + s[0] + "'><feGaussianBlur stdDeviation='" + s[1] * .6 + "'/></filter>"; });
        [["bw25", .25], ["bw50", .5], ["bw75", .75]].forEach(function (x) {
            d += "<filter id='slPR-" + x[0] + "' color-interpolation-filters='sRGB'><feColorMatrix type='saturate' values='0'/><feComponentTransfer><feFuncR type='discrete' tableValues='" + thr(x[1]) + "'/><feFuncG type='discrete' tableValues='" + thr(x[1]) + "'/><feFuncB type='discrete' tableValues='" + thr(x[1]) + "'/></feComponentTransfer></filter>";
        });
        function thr(t) { var a = [], n = 20; for (var i = 0; i < n; i++) a.push(i / n < t ? 0 : 1); return a.join(" "); }
        var edge = "<feColorMatrix type='saturate' values='0' result='g'/><feConvolveMatrix in='g' order='3' kernelMatrix='-1 -1 -1 -1 8 -1 -1 -1 -1' preserveAlpha='true' result='e'/>";
        var A = {
            pencil: edge + "<feComponentTransfer in='e'><feFuncR type='linear' slope='-3' intercept='1'/><feFuncG type='linear' slope='-3' intercept='1'/><feFuncB type='linear' slope='-3' intercept='1'/></feComponentTransfer>",
            lines: edge + "<feComponentTransfer in='e'><feFuncR type='discrete' tableValues='1 0 0 0'/><feFuncG type='discrete' tableValues='1 0 0 0'/><feFuncB type='discrete' tableValues='1 0 0 0'/></feComponentTransfer>",
            chalk: edge + "<feComponentTransfer in='e' result='c'><feFuncR type='linear' slope='3'/><feFuncG type='linear' slope='3'/><feFuncB type='linear' slope='3'/></feComponentTransfer><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='1' result='n'/><feDisplacementMap in='c' in2='n' scale='3'/>",
            paint: "<feTurbulence type='turbulence' baseFrequency='.04' numOctaves='2' result='n'/><feDisplacementMap in='SourceGraphic' in2='n' scale='9' result='d'/><feComponentTransfer in='d'><feFuncR type='discrete' tableValues='0 .25 .5 .75 1'/><feFuncG type='discrete' tableValues='0 .25 .5 .75 1'/><feFuncB type='discrete' tableValues='0 .25 .5 .75 1'/></feComponentTransfer>",
            water: "<feTurbulence type='fractalNoise' baseFrequency='.02' numOctaves='3' result='n'/><feDisplacementMap in='SourceGraphic' in2='n' scale='12' result='d'/><feGaussianBlur in='d' stdDeviation='1.2' result='b'/><feColorMatrix in='b' type='saturate' values='1.25'/>",
            blur: "<feGaussianBlur stdDeviation='3'/>",
            glowEdges: edge + "<feComponentTransfer in='e' result='c'><feFuncR type='linear' slope='4'/><feFuncG type='linear' slope='4'/><feFuncB type='linear' slope='4'/></feComponentTransfer><feColorMatrix in='c' type='matrix' values='0 0 0 0 .3  1.2 0 0 0 .1  0 0 1.6 0 .3  0 0 0 1 0' result='k'/><feMorphology in='k' operator='dilate' radius='.6'/>",
            poster: "<feComponentTransfer><feFuncR type='discrete' tableValues='0 .33 .66 1'/><feFuncG type='discrete' tableValues='0 .33 .66 1'/><feFuncB type='discrete' tableValues='0 .33 .66 1'/></feComponentTransfer>",
            grain: "<feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' result='n'/><feColorMatrix in='n' type='saturate' values='0' result='g'/><feBlend in='SourceGraphic' in2='g' mode='multiply' result='m'/><feComposite in='m' in2='SourceGraphic' operator='arithmetic' k2='.6' k3='.45'/>",
            glass: "<feTurbulence type='fractalNoise' baseFrequency='.25' numOctaves='2' result='n'/><feDisplacementMap in='SourceGraphic' in2='n' scale='10' result='d'/><feGaussianBlur in='d' stdDeviation='.8'/>",
            cement: "<feTurbulence type='fractalNoise' baseFrequency='.6' numOctaves='3' result='n'/><feDiffuseLighting in='n' surfaceScale='2' lighting-color='#fff' result='l'><feDistantLight azimuth='45' elevation='55'/></feDiffuseLighting><feBlend in='SourceGraphic' in2='l' mode='multiply'/>",
            plastic: "<feGaussianBlur in='SourceAlpha' stdDeviation='2' result='b'/><feColorMatrix in='SourceGraphic' type='saturate' values='0' result='g'/><feSpecularLighting in='g' surfaceScale='4' specularConstant='1.1' specularExponent='22' lighting-color='#fff' result='s'><feDistantLight azimuth='225' elevation='40'/></feSpecularLighting><feComposite in='s' in2='SourceAlpha' operator='in' result='s2'/><feComposite in='SourceGraphic' in2='s2' operator='arithmetic' k2='1' k3='.7'/>",
            copy: "<feColorMatrix type='saturate' values='0'/><feComponentTransfer><feFuncR type='discrete' tableValues='0 0 1 1 1'/><feFuncG type='discrete' tableValues='0 0 1 1 1'/><feFuncB type='discrete' tableValues='0 0 1 1 1'/></feComponentTransfer>",
            mosaic: "<feTurbulence type='turbulence' baseFrequency='.12' numOctaves='1' result='n'/><feDisplacementMap in='SourceGraphic' in2='n' scale='14' result='d'/><feComponentTransfer in='d'><feFuncR type='discrete' tableValues='0 .2 .4 .6 .8 1'/><feFuncG type='discrete' tableValues='0 .2 .4 .6 .8 1'/><feFuncB type='discrete' tableValues='0 .2 .4 .6 .8 1'/></feComponentTransfer>",
            crisscross: edge + "<feComponentTransfer in='e' result='c'><feFuncR type='linear' slope='-2.5' intercept='1'/><feFuncG type='linear' slope='-2.5' intercept='1'/><feFuncB type='linear' slope='-2.5' intercept='1'/></feComponentTransfer><feTurbulence type='turbulence' baseFrequency='.5 .02' numOctaves='1' result='n'/><feColorMatrix in='n' type='saturate' values='0' result='h'/><feBlend in='c' in2='h' mode='multiply'/>",
            marker: "<feMorphology operator='erode' radius='1.4' result='m'/><feComponentTransfer in='m'><feFuncR type='discrete' tableValues='0 .5 1'/><feFuncG type='discrete' tableValues='0 .5 1'/><feFuncB type='discrete' tableValues='0 .5 1'/></feComponentTransfer>",
            soften: "<feGaussianBlur stdDeviation='4' result='b'/><feComposite in='SourceGraphic' in2='b' operator='arithmetic' k2='.6' k3='.6'/>"
        };
        Object.keys(A).forEach(function (k) { d += "<filter id='slPA-" + k + "' x='0' y='0' width='100%' height='100%' color-interpolation-filters='sRGB'>" + A[k] + "</filter>"; });
        d += duoDefs();
        // shapes to crop to, in a 0..1 box
        Object.keys(SL.SHAPES).forEach(function (k) { var s = SL.SHAPES[k]; if (!s.d) return; d += "<clipPath id='slPC-" + k + "' clipPathUnits='objectBoundingBox'><path transform='scale(.01)' d='" + s.d + "'" + (s.e ? " clip-rule='evenodd'" : "") + "/></clipPath>"; });
        if (!defsEl) { defsEl = document.createElementNS("http://www.w3.org/2000/svg", "svg"); defsEl.setAttribute("width", "0"); defsEl.setAttribute("height", "0"); defsEl.setAttribute("aria-hidden", "true"); defsEl.style.position = "absolute"; document.body.appendChild(defsEl); }
        defsEl.innerHTML = "<defs>" + d + "</defs>";
    }
    function duoDefs() {
        var d = ""; DUO = duoList(); duoSig = DUO.map(function (x) { return x[1]; }).join();
        DUO.forEach(function (x) {
            var c = rgb(x[1]), lo = x[2] === "dark" ? c : [c[0] * .25 + .75, c[1] * .25 + .75, c[2] * .25 + .75], hi = x[2] === "dark" ? [1, 1, 1] : [1, 1, 1], dk = x[2] === "dark" ? [c[0] * .3, c[1] * .3, c[2] * .3] : c;
            // luminance mapped from a dark tone to a light tone of the colour
            d += "<filter id='slPD-" + x[0] + "' color-interpolation-filters='sRGB'><feColorMatrix type='saturate' values='0'/><feComponentTransfer>" +
                "<feFuncR type='table' tableValues='" + dk[0] + " " + (x[2] === "dark" ? c[0] : lo[0]) + " " + hi[0] + "'/><feFuncG type='table' tableValues='" + dk[1] + " " + (x[2] === "dark" ? c[1] : lo[1]) + " " + hi[1] + "'/><feFuncB type='table' tableValues='" + dk[2] + " " + (x[2] === "dark" ? c[2] : lo[2]) + " " + hi[2] + "'/></feComponentTransfer></filter>";
        });
        return d;
    }
    buildDefs();
    SL.refreshers.push(function () { var s = duoList().map(function (x) { return x[1]; }).join(); if (s !== duoSig) buildDefs(); });

    /** the img filter for b.pic */
    function picFilter(p) {
        if (!p) return "";
        var f = [];
        if (p.art) f.push("url(#slPA-" + p.art + ")");
        if (p.br || p.ct) f.push("brightness(" + (1 + (p.br || 0) / 100) + ")", "contrast(" + (1 + (p.ct || 0) / 100) + ")");
        if (p.sat != null && p.sat !== 100) f.push("saturate(" + p.sat / 100 + ")");
        if (p.temp && p.temp !== 6500) f.push("url(#slPT-" + p.temp + ")");
        if (p.sharp) f.push("url(#slPS-" + p.sharp + ")");
        if (p.recolor === "gray") f.push("grayscale(1)"); else if (p.recolor === "sepia") f.push("sepia(.85)"); else if (p.recolor === "wash") f.push("grayscale(.15) brightness(1.55) contrast(.42)");
        else if (/^bw/.test(p.recolor || "")) f.push("url(#slPR-" + p.recolor + ")"); else if (/^(dk|lt)\d$/.test(p.recolor || "")) f.push("url(#slPD-" + p.recolor + ")");
        return f.join(" ");
    }
    SL.picFilter = picFilter;

    // ------------------------------------------------------------ picture styles (frames) — our own set
    var STYLES = [["", "No style"], ["white", "White frame"], ["whiteShadow", "White frame, shadow"], ["thick", "Thick dark frame"], ["rounded", "Rounded corners"], ["roundShadow", "Rounded, soft shadow"], ["soft", "Soft edge rectangle"], ["oval", "Soft oval"],
        ["drop", "Drop shadow"], ["reflect", "Rounded, reflected"], ["tiltL", "Tilted, white border"], ["tiltR", "Tilted the other way"], ["polaroid", "Snapshot"], ["metal", "Metal frame"], ["bevel", "Bevelled matte"], ["persp", "Perspective, shadow"],
        ["center", "Centre shadow"], ["double", "Double frame"], ["accent", "Accent frame"], ["circle", "Circle, ring"], ["glowFr", "Glowing edge"], ["paper", "Paper card"], ["film", "Film strip"], ["stamp", "Stamp edge"]];
    SL.picStyles = STYLES;

    // ------------------------------------------------------------ drawing a picture
    function cropCss(c) {
        if (!c) return "";
        var w = 1 - c.l - c.r, h = 1 - c.t - c.b; if (w <= 0 || h <= 0) return "";
        return "left:" + (-c.l / w * 100) + "%;top:" + (-c.t / h * 100) + "%;width:" + (100 / w) + "%;height:" + (100 / h) + "%;object-fit:fill;right:auto;bottom:auto;";
    }
    SL.boxHooks.push(function (b, mode, o) {
        if (b.kind !== "image" || !b.src) return;
        var f = picFilter(b.pic), cc = cropCss(b.crop), fit = b.fit ? "object-fit:" + b.fit + ";" : "";
        if (!f && !cc && !b.picStyle && !b.cropShape && !fit) return;
        var img = "<img src='" + esc(b.src) + "' alt='" + esc(b.alt || "") + "' draggable='false' style='" + (f ? "filter:" + f + ";" : "") + cc + fit + (b.fill && b.fill !== "none" ? "background:" + esc(b.fill) + ";" : "") + "'>";
        var clip = b.cropShape && SL.SHAPES[b.cropShape] && SL.SHAPES[b.cropShape].d ? "clip-path:url(#slPC-" + b.cropShape + ");" : "";
        o.inner = o.inner.replace(/<img [^>]*>/, "<div class='sl-pic" + (b.picStyle ? " ps-" + b.picStyle : "") + "'><div class='sl-pic-in' style='" + clip + "'>" + img + "</div></div>");
        o.cls += " has-pic";
    });

    // ------------------------------------------------------------ the ribbon: galleries that need the picture itself
    function thumbSrc() { var b = pics()[0]; return b ? b.src : ""; }
    function galPop(anchorSel, html, cls) { var a = document.querySelector('.vk-ribbon-panel:not([hidden]) ' + anchorSel) || document.querySelector(anchorSel); return SL.popover(a, html, "sl-optpop sl-picpop " + (cls || "")); }
    function pt(arg, cmd, title, style, on2) { var s = thumbSrc(); return "<button type='button' class='sl-pt" + (on2 ? " on" : "") + "' data-cmd='" + cmd + "' data-arg='" + esc(arg) + "' title='" + esc(title) + "'><img src='" + esc(s) + "' alt='' style='" + style + "'><small>" + esc(title) + "</small></button>"; }
    function cur() { var b = pics()[0]; return b || {}; }
    on("picCorrections", function () {
        if (!pics().length) { VK.toast("Select a picture first."); return; }
        var p = cur().pic || {}, h = "<div class='sl-pop-h'>Sharpen or soften</div><div class='sl-pt-grid g5'>";
        [["soft2", "Soften 50%"], ["soft1", "Soften 25%"], ["", "Normal"], ["sharp1", "Sharpen 25%"], ["sharp2", "Sharpen 50%"]].forEach(function (s) { h += pt("sharp:" + s[0], "picSet", s[1], s[0] ? "filter:url(#slPS-" + s[0] + ")" : "", (p.sharp || "") === s[0]); });
        h += "</div><div class='sl-pop-h'>Brightness and contrast</div><div class='sl-pt-grid g5'>";
        [-40, -20, 0, 20, 40].forEach(function (ct) { [-40, -20, 0, 20, 40].forEach(function (br) { h += pt("bc:" + br + ":" + ct, "picSet", "Brightness " + (br > 0 ? "+" : "") + br + "%, contrast " + (ct > 0 ? "+" : "") + ct + "%", "filter:brightness(" + (1 + br / 100) + ") contrast(" + (1 + ct / 100) + ")", (p.br || 0) === br && (p.ct || 0) === ct); }); });
        h += "</div><div class='sl-picsl'>" + slider("br", "Brightness", p.br || 0, -100, 100) + slider("ct", "Contrast", p.ct || 0, -100, 100) + "</div>";
        galPop('[data-cmd="picCorrections"]', h, "wide");
    });
    function slider(k, label, v, mn, mx) { return "<label><span>" + label + "</span><input type='range' min='" + mn + "' max='" + mx + "' value='" + v + "' data-picsl='" + k + "'><b>" + v + "</b></label>"; }
    on("picColor", function () {
        if (!pics().length) { VK.toast("Select a picture first."); return; }
        var p = cur().pic || {}, h = "<div class='sl-pop-h'>Colour saturation</div><div class='sl-pt-grid g7'>";
        [0, 33, 66, 100, 200, 300, 400].forEach(function (s) { h += pt("sat:" + s, "picSet", "Saturation " + s + "%", "filter:saturate(" + s / 100 + ")", (p.sat == null ? 100 : p.sat) === s); });
        h += "</div><div class='sl-pop-h'>Colour tone</div><div class='sl-pt-grid g7'>";
        TEMPS.slice(0, 7).concat(TEMPS.slice(7)).forEach(function (k) { h += pt("temp:" + k, "picSet", "Temperature " + k + " K", "filter:url(#slPT-" + k + ")", (p.temp || 6500) === k); });
        h += "</div><div class='sl-pop-h'>Recolour</div><div class='sl-pt-grid g7'>";
        RECOLOR.forEach(function (r) { h += pt("recolor:" + r[0], "picSet", r[1], r[0] ? "filter:" + picFilter({ recolor: r[0] }) : "", (p.recolor || "") === r[0]); });
        DUO.forEach(function (x) { h += pt("recolor:" + x[0], "picSet", (x[2] === "dark" ? "Dark " : "Light ") + "tint " + x[1], "filter:url(#slPD-" + x[0] + ")", p.recolor === x[0]); });
        h += "</div><div class='sl-picsl'>" + slider("sat", "Saturation", p.sat == null ? 100 : p.sat, 0, 400) + "</div>";
        galPop('[data-cmd="picColor"]', h, "wide");
    });
    on("picArt", function () {
        if (!pics().length) { VK.toast("Select a picture first."); return; }
        var p = cur().pic || {}, h = "<div class='sl-pop-h'>Artistic effects</div><div class='sl-pt-grid g6'>";
        ARTS.forEach(function (a) { h += pt("art:" + a[0], "picSet", a[1], a[0] ? "filter:url(#slPA-" + a[0] + ")" : "", (p.art || "") === a[0]); });
        galPop('[data-cmd="picArt"]', h + "</div>", "wide");
    });
    on("picStyles", function () {
        if (!pics().length) { VK.toast("Select a picture first."); return; }
        var s = thumbSrc(), st = cur().picStyle || "", h = "<div class='sl-pop-h'>Picture styles</div><div class='sl-ps-grid'>";
        STYLES.forEach(function (x) { h += "<button type='button' class='sl-psb" + (st === x[0] ? " on" : "") + "' data-cmd='picStyle' data-arg='" + x[0] + "' title='" + esc(x[1]) + "'><span class='sl-pic" + (x[0] ? " ps-" + x[0] : "") + "'><span class='sl-pic-in'><img src='" + esc(s) + "' alt=''></span></span></button>"; });
        galPop('[data-cmd="picStyles"]', h + "</div>", "wide");
    });
    function drawStrip() {
        var el = document.getElementById("picStyleStrip"); if (!el) return;
        var s = thumbSrc() || "data:image/svg+xml," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 4 3'><rect width='4' height='3' fill='#9AA3C7'/><circle cx='1' cy='1' r='.45' fill='#F6D365'/><path d='M0 3 1.6 1.4 2.6 2.4 3.2 1.8 4 2.6V3Z' fill='#4E6A55'/></svg>");
        el.innerHTML = "<div class='sl-strip-tiles'>" + STYLES.slice(1, 7).map(function (x) { return "<button type='button' class='sl-psb' data-cmd='picStyle' data-arg='" + x[0] + "' title='" + esc(x[1]) + "'><span class='sl-pic ps-" + x[0] + "'><span class='sl-pic-in'><img src='" + esc(s) + "' alt=''></span></span></button>"; }).join("") +
            "</div><div class='sl-strip-nav'><button type='button' data-cmd='picStyles' title='All picture styles'><i class='fa fa-caret-down'></i><i class='fa fa-minus sl-more-bar'></i></button></div>";
    }
    var lastSrc = null;
    SL.refreshers.push(function () { var s = thumbSrc(); if (s !== lastSrc) { lastSrc = s; drawStrip(); } });
    drawStrip();

    function setPic(b, arg) {
        var i = arg.indexOf(":"), k = arg.slice(0, i), v = arg.slice(i + 1), p = b.pic || {};
        if (k === "bc") { var q = v.split(":"); p.br = +q[0]; p.ct = +q[1]; }
        else if (k === "sat" || k === "temp" || k === "br" || k === "ct") p[k] = +v;
        else if (k === "sharp" || k === "recolor" || k === "art") { if (v) p[k] = v; else delete p[k]; }
        Object.keys(p).forEach(function (x) { if (p[x] === 0 && (x === "br" || x === "ct")) delete p[x]; if (x === "sat" && p[x] === 100) delete p[x]; if (x === "temp" && p[x] === 6500) delete p[x]; });
        if (Object.keys(p).length) b.pic = p; else delete b.pic;
    }
    on("picSet", function (arg) { endPv(); eachPic(function (b) { setPic(b, arg); }); });
    on("picStyle", function (st) { endPv(); eachPic(function (b) { if (st) b.picStyle = st; else delete b.picStyle; }); });
    document.addEventListener("input", function (e) {
        var r = e.target; if (!r.matches || !r.matches("[data-picsl]")) return;
        r.nextElementSibling.textContent = r.value;
        var l = pics(); if (!l.length) return;
        l.forEach(function (b) { setPic(b, r.getAttribute("data-picsl") + ":" + r.value); }); var s = SL.sel.slice(); SL.drawStage(); SL.select(s);
    });
    document.addEventListener("change", function (e) { var r = e.target; if (!r.matches || !r.matches("[data-picsl]")) return; SL.mark(); SL.commit(); });
    // live preview
    var pv = null;
    function endPv() { if (!pv) return; pv.forEach(function (x) { if (x.p) x.b.pic = x.p; else delete x.b.pic; if (x.s) x.b.picStyle = x.s; else delete x.b.picStyle; }); pv = null; }
    document.addEventListener("mouseover", function (e) {
        var t = e.target.closest && e.target.closest("[data-cmd=picSet],[data-cmd=picStyle]"); if (!t) return;
        var l = pics(); if (!l.length) return;
        endPv(); pv = l.map(function (b) { return { b: b, p: b.pic ? JSON.parse(JSON.stringify(b.pic)) : null, s: b.picStyle }; });
        l.forEach(function (b) { if (t.getAttribute("data-cmd") === "picSet") setPic(b, t.getAttribute("data-arg")); else { var a = t.getAttribute("data-arg"); if (a) b.picStyle = a; else delete b.picStyle; } });
        var s = SL.sel.slice(); SL.drawStage(); SL.select(s); endPv();
    });
    document.addEventListener("mouseout", function (e) {
        var t = e.target.closest && e.target.closest("[data-cmd=picSet],[data-cmd=picStyle]"); if (!t) return;
        var to = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest("[data-cmd=picSet],[data-cmd=picStyle]"); if (to) return;
        var s = SL.sel.slice(); SL.drawStage(); SL.select(s);
    });

    on("picReset", function (how) { eachPic(function (b) { delete b.pic; delete b.picStyle; if (how === "all") { delete b.crop; delete b.cropShape; delete b.fit; delete b.fx; if (b.srcOrig) { b.src = b.srcOrig; delete b.srcOrig; } } }); });
    on("picTransp", function (v) { eachPic(function (b) { b.opacity = 1 - (+v) / 100; if (b.opacity >= 1) delete b.opacity; }); });

    // ------------------------------------------------------------ loading a picture into a canvas
    function loadImg(src) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = src; }); }
    SL.loadImg = loadImg;

    // ------------------------------------------------------------ Compress
    on("picCompress", function () {
        var l = pics(); if (!l.length) { VK.toast("Select a picture first."); return; }
        SL.mark(); var before = 0, after = 0;
        Promise.all(l.map(function (b) {
            return loadImg(b.src).then(function (im) {
                var mx = 1600, k = Math.min(1, mx / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
                c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
                var g = c.getContext("2d"); g.drawImage(im, 0, 0, c.width, c.height);
                var hasAlpha = false, d = g.getImageData(0, 0, c.width, c.height).data; for (var i = 3; i < d.length; i += 400) if (d[i] < 250) { hasAlpha = true; break; }
                var out = hasAlpha ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", .82);
                before += b.src.length; if (out.length < b.src.length) { b.src = out; delete b.srcOrig; } after += b.src.length;
            });
        })).then(function () { SL.commit(); VK.toast("Pictures compressed: " + Math.round(before / 1365) + " KB to " + Math.round(after / 1365) + " KB."); });
    });

    // ------------------------------------------------------------ Remove background (our own flood-fill with a tolerance)
    var rb = null;
    on("picRemoveBg", function () {
        var b = pics()[0]; if (!b) { VK.toast("Select a picture first."); return; }
        loadImg(b.srcOrig || b.src).then(function (im) {
            var mx = 1400, k = Math.min(1, mx / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
            c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
            var g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0, c.width, c.height);
            rb = { b: b, c: c, g: g, src: g.getImageData(0, 0, c.width, c.height), tol: 34, mode: "remove", mask: null, seeds: [] };
            rb.mask = autoMask(rb);
            var d = document.getElementById("dlgRemoveBg"); d.querySelector("[data-rbtol]").value = rb.tol;
            var host = d.querySelector(".sl-rb-host"); host.innerHTML = ""; var view = document.createElement("canvas"); view.className = "sl-rb-view"; view.width = c.width; view.height = c.height; host.appendChild(view); rb.view = view;
            paintRb(); setRbMode("remove"); SL.dlg("dlgRemoveBg");
            view.addEventListener("click", function (e) {
                var r = view.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * view.width), y = Math.floor((e.clientY - r.top) / r.height * view.height);
                fill(rb, x, y, rb.mode === "remove" ? 0 : 1); paintRb();
            });
        });
    });
    function dist(d, i, j) { var a = d[i] - d[j], b = d[i + 1] - d[j + 1], c = d[i + 2] - d[j + 2]; return Math.sqrt(a * a + b * b + c * c); }
    function autoMask(r) {
        var w = r.c.width, h = r.c.height, m = new Uint8Array(w * h); for (var i = 0; i < m.length; i++) m[i] = 1;
        var d = r.src.data, tol = r.tol * 2.2, q = [], seen = new Uint8Array(w * h);
        function push(x, y, ref) { var p = y * w + x; if (seen[p]) return; seen[p] = 1; q.push(p, ref); }
        for (var x = 0; x < w; x += 2) { push(x, 0, x * 4); push(x, h - 1, ((h - 1) * w + x) * 4); }
        for (var y = 0; y < h; y += 2) { push(0, y, y * w * 4); push(w - 1, y, (y * w + w - 1) * 4); }
        while (q.length) {
            var ref = q.pop(), p = q.pop(), i4 = p * 4;
            if (dist(d, i4, ref) > tol && d[i4 + 3] > 10) continue;
            m[p] = 0; var px = p % w, py = (p - px) / w;
            if (px > 0) push(px - 1, py, ref); if (px < w - 1) push(px + 1, py, ref); if (py > 0) push(px, py - 1, ref); if (py < h - 1) push(px, py + 1, ref);
        }
        return m;
    }
    function fill(r, sx, sy, val) {
        var w = r.c.width, h = r.c.height, d = r.src.data, tol = r.tol * 2.2, ref = (sy * w + sx) * 4, q = [sy * w + sx], seen = new Uint8Array(w * h); seen[q[0]] = 1;
        while (q.length) {
            var p = q.pop(); if (dist(d, p * 4, ref) > tol) continue; r.mask[p] = val;
            var px = p % w, py = (p - px) / w;
            [[px - 1, py], [px + 1, py], [px, py - 1], [px, py + 1]].forEach(function (n) { if (n[0] < 0 || n[1] < 0 || n[0] >= w || n[1] >= h) return; var k = n[1] * w + n[0]; if (!seen[k]) { seen[k] = 1; q.push(k); } });
        }
    }
    function result(r, preview) {
        var w = r.c.width, h = r.c.height, out = new ImageData(w, h), s = r.src.data, o = out.data;
        for (var p = 0; p < w * h; p++) {
            var i = p * 4, keep = r.mask[p];
            // soft edge: a pixel next to removed ones gets half alpha
            if (keep) { var px = p % w; if ((px > 0 && !r.mask[p - 1]) || (px < w - 1 && !r.mask[p + 1]) || (p >= w && !r.mask[p - w]) || (p < w * (h - 1) && !r.mask[p + w])) keep = .5; }
            o[i] = s[i]; o[i + 1] = s[i + 1]; o[i + 2] = s[i + 2];
            o[i + 3] = keep ? s[i + 3] * keep : (preview ? 0 : 0);
            if (!keep && preview) { o[i] = 194; o[i + 1] = 74; o[i + 2] = 28; o[i + 3] = 150; }
        }
        return out;
    }
    function paintRb() { rb.view.getContext("2d").putImageData(result(rb, true), 0, 0); }
    function setRbMode(m) { rb.mode = m; document.querySelectorAll("#dlgRemoveBg [data-rbmode]").forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-rbmode") === m); }); }
    document.addEventListener("click", function (e) {
        var t = e.target.closest && e.target.closest("[data-rbmode]"); if (t && rb) setRbMode(t.getAttribute("data-rbmode"));
        var a = e.target.closest && e.target.closest("[data-rbauto]"); if (a && rb) { rb.mask = autoMask(rb); paintRb(); }
    });
    document.addEventListener("input", function (e) { if (e.target.matches && e.target.matches("[data-rbtol]") && rb) { rb.tol = +e.target.value; } });
    document.addEventListener("change", function (e) { if (e.target.matches && e.target.matches("[data-rbtol]") && rb) { rb.mask = autoMask(rb); paintRb(); } });
    on("rbKeep", function () {
        if (!rb) return; var c = document.createElement("canvas"); c.width = rb.c.width; c.height = rb.c.height; c.getContext("2d").putImageData(result(rb, false), 0, 0);
        SL.mark(); if (!rb.b.srcOrig) rb.b.srcOrig = rb.b.src; rb.b.src = c.toDataURL("image/png"); SL.commit(); SL.close("dlgRemoveBg"); rb = null; VK.toast("Background removed. Reset picture brings it back.");
    });
    on("rbCancel", function () { SL.close("dlgRemoveBg"); rb = null; });

    // ------------------------------------------------------------ Crop: a window with a draggable frame, crop to shape, aspect ratio, fill and fit
    var cr = null;
    on("picCrop", function () {
        var b = pics()[0]; if (!b) { VK.toast("Select a picture first."); return; }
        var d = document.getElementById("dlgCrop"), img = d.querySelector(".sl-crop-img"), fr = d.querySelector(".sl-crop-frame");
        img.src = b.src; cr = { b: b, c: b.crop ? JSON.parse(JSON.stringify(b.crop)) : { l: 0, t: 0, r: 0, b: 0 } };
        img.onload = function () { drawCrop(); }; SL.dlg("dlgCrop"); drawCrop();
        var drag = null;
        fr.onmousedown = function (e) { e.preventDefault(); var h = e.target.getAttribute("data-ch") || "move", R = img.getBoundingClientRect(); drag = { h: h, x: e.clientX, y: e.clientY, c: JSON.parse(JSON.stringify(cr.c)), W: R.width, H: R.height }; };
        document.onmousemove = function (e) {
            if (!drag) return; var dx = (e.clientX - drag.x) / drag.W, dy = (e.clientY - drag.y) / drag.H, c = drag.c, n = { l: c.l, t: c.t, r: c.r, b: c.b }, mn = .04;
            if (drag.h === "move") { var w = 1 - c.l - c.r, h = 1 - c.t - c.b; n.l = Math.max(0, Math.min(1 - w, c.l + dx)); n.r = 1 - w - n.l; n.t = Math.max(0, Math.min(1 - h, c.t + dy)); n.b = 1 - h - n.t; }
            else { if (/w/.test(drag.h)) n.l = Math.max(0, Math.min(1 - c.r - mn, c.l + dx)); if (/e/.test(drag.h)) n.r = Math.max(0, Math.min(1 - c.l - mn, c.r - dx)); if (/n/.test(drag.h)) n.t = Math.max(0, Math.min(1 - c.b - mn, c.t + dy)); if (/s/.test(drag.h)) n.b = Math.max(0, Math.min(1 - c.t - mn, c.b - dy)); }
            cr.c = n; drawCrop();
        };
        document.onmouseup = function () { drag = null; };
    });
    function drawCrop() {
        if (!cr) return; var d = document.getElementById("dlgCrop"), fr = d.querySelector(".sl-crop-frame"), c = cr.c;
        fr.style.left = c.l * 100 + "%"; fr.style.top = c.t * 100 + "%"; fr.style.right = c.r * 100 + "%"; fr.style.bottom = c.b * 100 + "%";
    }
    on("cropAspect", function (a) {
        if (!cr) return; var img = document.querySelector("#dlgCrop .sl-crop-img"), iw = img.naturalWidth || 4, ih = img.naturalHeight || 3, p = a.split(":"), want = (+p[0]) / (+p[1]), have = iw / ih;
        if (want > have) { var h = have / want; cr.c = { l: 0, r: 0, t: (1 - h) / 2, b: (1 - h) / 2 }; } else { var w = want / have; cr.c = { t: 0, b: 0, l: (1 - w) / 2, r: (1 - w) / 2 }; }
        drawCrop();
    });
    on("cropReset", function () { if (cr) { cr.c = { l: 0, t: 0, r: 0, b: 0 }; drawCrop(); } });
    on("cropOk", function () {
        if (!cr) return; var b = cr.b, c = cr.c, img = document.querySelector("#dlgCrop .sl-crop-img");
        SL.mark();
        if (c.l + c.r + c.t + c.b < .001) delete b.crop; else b.crop = c;
        // the box takes the cropped picture's shape, keeping its width
        var iw = img.naturalWidth || 4, ih = img.naturalHeight || 3, ar = iw * (1 - c.l - c.r) / (ih * (1 - c.t - c.b));
        b.h = Math.min(100, b.w * SL.W() / ar / SL.H); SL.commit(); SL.close("dlgCrop"); cr = null;
    });
    on("cropCancel", function () { SL.close("dlgCrop"); cr = null; });
    on("cropShape", function (k) { VK.closeRibbonMenus(); eachPic(function (b) { if (k && k !== "rect") b.cropShape = k; else delete b.cropShape; }); });
    on("picFit", function (how) { eachPic(function (b) { delete b.crop; if (how === "fill") b.fit = "cover"; else delete b.fit; }); });

    // ------------------------------------------------------------ Picture layout: picture with a caption, as a group
    on("picLayout", function (k) {
        var b = pics()[0]; if (!b) { VK.toast("Select a picture first."); return; }
        SL.mark(); var s = SL.slide(), g = "g" + Date.now().toString(36), cap = { id: "c" + Date.now().toString(36), kind: "text", html: "Caption", fontSize: 20, grp: g, align: "center" };
        b.grp = g;
        if (k === "below") { cap.x = b.x; cap.y = Math.min(92, b.y + b.h + 1); cap.w = b.w; cap.h = 8; }
        else if (k === "banner") { cap.x = b.x; cap.y = b.y + b.h - 12; cap.w = b.w; cap.h = 12; cap.fill = "rgba(20,22,52,.62)"; cap.color = "#FFFFFF"; }
        else if (k === "side") { cap.x = Math.min(92, b.x + b.w + 2); cap.y = b.y; cap.w = Math.max(10, 96 - cap.x); cap.h = b.h; cap.align = "left"; }
        else if (k === "circle") { b.cropShape = "ellipse"; cap.x = b.x; cap.y = Math.min(92, b.y + b.h + 1); cap.w = b.w; cap.h = 8; }
        else { cap.x = b.x + 3; cap.y = b.y + 3; cap.w = b.w * .6; cap.h = 10; cap.fill = "var(--acc)"; cap.color = "#FFFFFF"; cap.align = "left"; }
        s.boxes.push(cap); SL.commit(); VK.toast("Caption added: type in it to change it.");
    });

    // ------------------------------------------------------------ export: bake a picture's look into a PNG
    SL.bakePicture = function (b) {
        if (!b.pic && !b.crop && !b.cropShape && !b.picStyle) return Promise.resolve(null);
        return loadImg(b.src).then(function (im) {
            var c = b.crop || { l: 0, t: 0, r: 0, b: 0 }, sw = im.naturalWidth * (1 - c.l - c.r), sh = im.naturalHeight * (1 - c.t - c.b);
            var k = Math.min(1, 1600 / Math.max(sw, sh)), cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(sw * k)); cv.height = Math.max(1, Math.round(sh * k));
            var g = cv.getContext("2d"), f = picFilter(b.pic); if (f) g.filter = f;
            if (b.cropShape && SL.SHAPES[b.cropShape] && SL.SHAPES[b.cropShape].d && window.Path2D) { g.save(); g.scale(cv.width / 100, cv.height / 100); g.clip(new Path2D(SL.SHAPES[b.cropShape].d)); g.setTransform(1, 0, 0, 1, 0, 0); }
            g.drawImage(im, im.naturalWidth * c.l, im.naturalHeight * c.t, sw, sh, 0, 0, cv.width, cv.height);
            return cv.toDataURL("image/png");
        }).catch(function () { return null; });
    };
    SL.exportPrep = SL.exportPrep || [];
    SL.exportPrep.push(function (deck) {
        var l = []; deck.slides.forEach(function (s) { s.boxes.forEach(function (b) { if (b.kind === "image" && b.src) l.push(b); }); });
        return Promise.all(l.map(function (b) { return SL.bakePicture(b).then(function (u) { if (u) SL.baked[b.id] = u; }); }));
    });
})();
