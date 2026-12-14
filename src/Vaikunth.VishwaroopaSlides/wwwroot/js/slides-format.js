/* Vishwaroopa Slides · the Shape Format tab, laid out like PowerPoint's:
   Shape styles gallery (theme styles, presets, other theme fills), outline weight and dashes, WordArt styles,
   Text fill / outline / effects, Selection pane, Group, Align to slide, Flip, and size in centimetres. */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc, CP = SL.colorPickers || {};
    var mix = CP.mix || function (a) { return a; }, hex = CP.hex || function (c) { return c; };
    function each(fn) { if (SL.each) SL.each(fn); }
    function sel() { return SL.selBoxes(); }

    // ------------------------------------------------------------ gradient fills of two colours: "grad:#top:#bottom"
    // (drawn by SL.fillCss and the shape SVG in slides.js; exported as the lower colour)

    // ------------------------------------------------------------ shape styles
    function cols() {
        var t = SL.theme(), p = SL.palette();
        return [hex(t.dark ? "#E3E5F2" : (SL.resolve(t.text) || "#1F2238")) || "#1F2238"].concat(p.slice(0, 6).map(function (c) { return hex(SL.resolve(c)) || "#3F45B5"; }));
    }
    var ROWS = ["Coloured outline", "Coloured fill", "Light outline, coloured fill", "Subtle effect", "Moderate effect", "Intense effect"];
    function themeStyle(r, c) {
        var dark = "#1F2238";
        switch (r) {
            case 0: return { fill: "#FFFFFF", line: c, lineW: 2, color: dark };
            case 1: return { fill: c, line: mix(c, "#000000", .3), lineW: 1, color: "#FFFFFF" };
            case 2: return { fill: c, line: "#FFFFFF", lineW: 3, color: "#FFFFFF", fx: { shadow: "o-b" } };
            case 3: return { fill: mix(c, "#FFFFFF", .8), line: c, lineW: 1, color: mix(c, "#000000", .45) };
            case 4: return { fill: "grad:" + mix(c, "#FFFFFF", .3) + ":" + c, line: "none", color: "#FFFFFF", fx: { shadow: "o-b" } };
            default: return { fill: "grad:" + c + ":" + mix(c, "#000000", .35), line: "none", color: "#FFFFFF", fx: { bevel: "softRound", shadow: "o-b" } };
        }
    }
    function presetStyle(c) { return { fill: "none", line: c, lineW: 2, color: c }; }
    function otherFills() {
        var a = SL.acc();
        return [
            { fill: "gradient", line: "none", color: "#FFFFFF", name: "Theme gradient" },
            { fill: "grad:#FFFFFF:#D9DBE6", line: "#BFC2D4", lineW: 1, color: "#1F2238", name: "Light gradient" },
            { fill: "grad:#4A4E6A:#14162A", line: "none", color: "#FFFFFF", name: "Dark gradient" },
            { fill: "grad:" + (hex(SL.resolve(a[1])) || "#E8B04B") + ":" + (hex(SL.resolve(a[0])) || "#C24A1C"), line: "none", color: "#FFFFFF", name: "Accent blend" }
        ];
    }
    function styleOf(arg) {
        var p = arg.split(":"), cs = cols();
        if (p[0] === "t") return themeStyle(+p[1], cs[+p[2]]);
        if (p[0] === "p") return presetStyle(cs[+p[1]]);
        if (p[0] === "o") return otherFills()[+p[1]];
        return null;
    }
    function tile(arg, st, title) {
        var bg = SL.fillCss(st.fill === "none" ? "transparent" : st.fill);
        if (st.fill === "gradient") bg = "linear-gradient(135deg," + SL.resolve("var(--acc)") + "," + SL.resolve("var(--acc2)") + ")";
        bg = String(bg).replace(/var\(--acc2\)/g, SL.acc()[1]).replace(/var\(--acc\)/g, SL.acc()[0]);
        var fxc = st.fx && SL.FX ? SL.FX.css(st.fx) : { f: "" };
        return "<button type='button' class='sl-sty' data-cmd='fmtStyle' data-arg='" + arg + "' title='" + esc(title) + "' style='background:" + bg + ";color:" + st.color + ";" +
            (st.line && st.line !== "none" ? "border:" + Math.min(3, st.lineW || 1) + "px solid " + st.line + ";" : "border-color:transparent;") + (fxc.f ? "filter:" + fxc.f + ";" : "") + "'>Abc</button>";
    }
    var stripRow = 1;
    function drawStrip() {
        var el = document.getElementById("fmtStyleStrip"); if (!el) return;
        var cs = cols();
        el.innerHTML = "<div class='sl-strip-tiles'>" + cs.map(function (c, i) { return tile("t:" + stripRow + ":" + i, themeStyle(stripRow, c), ROWS[stripRow]); }).join("") + "</div>" +
            "<div class='sl-strip-nav'><button type='button' data-cmd='fmtStripRow' data-arg='-1' data-keep title='Previous row'><i class='fa fa-caret-up'></i></button>" +
            "<button type='button' data-cmd='fmtStripRow' data-arg='1' data-keep title='Next row'><i class='fa fa-caret-down'></i></button>" +
            "<button type='button' data-cmd='fmtStyles' title='All shape styles'><i class='fa fa-caret-down'></i><i class='fa fa-minus sl-more-bar'></i></button></div>";
    }
    on("fmtStripRow", function (d) { stripRow = (stripRow + (+d) + ROWS.length) % ROWS.length; drawStrip(); });
    on("fmtStyles", function () {
        var a = document.querySelector('.vk-ribbon-panel:not([hidden]) #fmtStyleStrip') || document.getElementById("fmtStyleStrip");
        var cs = cols(), h = "<div class='sl-stygal'><div class='sl-pop-h'>Theme styles</div><div class='sl-sty-grid'>";
        for (var r = 0; r < ROWS.length; r++) h += cs.map(function (c, i) { return tile("t:" + r + ":" + i, themeStyle(r, c), ROWS[r]); }).join("");
        h += "</div><div class='sl-pop-h'>Presets</div><div class='sl-sty-grid'>" + cs.map(function (c, i) { return tile("p:" + i, presetStyle(c), "Transparent, coloured outline"); }).join("") + "</div>";
        h += "<div class='sl-pop-h'>Other theme fills</div><div class='sl-sty-grid'>" + otherFills().map(function (o, i) { return tile("o:" + i, o, o.name); }).join("") + "</div></div>";
        SL.popover(a, h, "sl-optpop sl-stypop");
    });
    function applyStyle(b, st) {
        b.fill = st.fill; b.line = st.line; b.lineW = st.line === "none" ? 0 : (st.lineW || 1); b.color = st.color; b.shadow = false; delete b.dash;
        if (st.fx) b.fx = JSON.parse(JSON.stringify(st.fx)); else delete b.fx;
    }
    on("fmtStyle", function (arg) { var st = styleOf(arg); if (!st) return; if (pv) endPv(); each(function (b) { if (b.kind === "shape" || b.kind === "text") applyStyle(b, st); }); });
    on("fmtGradient", function () {
        each(function (b) { var c = hex(SL.resolve(SL.solidFill(b.fill) || "var(--acc)")) || hex(SL.resolve("var(--acc)")) || "#C24A1C"; b.fill = "grad:" + mix(c, "#FFFFFF", .35) + ":" + mix(c, "#000000", .15); });
    });

    // live preview while pointing at a style
    var pv = null;
    function endPv() { if (!pv) return; pv.forEach(function (x) { var b = x.b; for (var k in b) if (!(k in x.o)) delete b[k]; for (var k2 in x.o) b[k2] = x.o[k2]; }); pv = null; }
    document.addEventListener("mouseover", function (e) {
        var t = e.target.closest && e.target.closest("[data-cmd=fmtStyle]"); if (!t) return;
        var st = styleOf(t.getAttribute("data-arg")), l = sel().filter(function (b) { return b.kind === "shape" || b.kind === "text"; }); if (!st || !l.length) return;
        endPv(); pv = l.map(function (b) { return { b: b, o: JSON.parse(JSON.stringify(b)) }; });
        l.forEach(function (b) { applyStyle(b, st); }); var s = SL.sel.slice(); SL.drawStage(); SL.select(s); endPv();
    });
    document.addEventListener("mouseout", function (e) {
        var t = e.target.closest && e.target.closest("[data-cmd=fmtStyle]"); if (!t) return;
        var to = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest("[data-cmd=fmtStyle]"); if (to) return;
        var s = SL.sel.slice(); SL.drawStage(); SL.select(s);
    });

    // ------------------------------------------------------------ outline weight and dashes, drawn as lines
    var WEIGHTS = [.75, 1, 1.5, 2.25, 3, 4.5, 6];
    var DASH_NAMES = [["", "Solid"], ["sysDot", "Round dot"], ["sysDash", "Square dot"], ["dash", "Dash"], ["dashDot", "Dash dot"], ["lgDash", "Long dash"], ["lgDashDot", "Long dash dot"], ["lgDashDotDot", "Long dash dot dot"]];
    function lnSvg(w, dash) { var d = dash && SL.DASHES[dash]; return "<svg viewBox='0 0 120 10' preserveAspectRatio='none'><line x1='2' y1='5' x2='118' y2='5' stroke='currentColor' stroke-width='" + w + "'" + (d ? " stroke-dasharray='" + d.map(function (n) { return n * Math.max(1.5, w); }).join(" ") + "'" : "") + "/></svg>"; }
    function drawLnLists() {
        document.querySelectorAll("[data-lnlist]").forEach(function (el) {
            var k = el.getAttribute("data-lnlist");
            if (k === "w" || k === "tw") el.innerHTML = WEIGHTS.map(function (w) { var px = Math.round(w * 4 / 3 * 100) / 100; return "<button type='button' class='sl-ln' data-cmd='" + (k === "w" ? "lineWidth" : "textLineW") + "' data-arg='" + px + "'><span>" + w + " pt</span>" + lnSvg(Math.max(1, px), "") + "</button>"; }).join("");
            else el.innerHTML = DASH_NAMES.map(function (d) { return "<button type='button' class='sl-ln' data-cmd='lineDash' data-arg='" + d[0] + "' title='" + d[1] + "'><span>" + d[1] + "</span>" + lnSvg(2, d[0]) + "</button>"; }).join("");
        });
    }
    on("lineDash", function (d) { each(function (b) { if (d) b.dash = d; else delete b.dash; if (!b.line || b.line === "none") { b.line = SL.resolve("var(--acc)"); b.lineW = b.lineW || 2; } }); });

    // ------------------------------------------------------------ WordArt styles and text fill / outline / effects
    var ARTS = [["", "Plain text"], ["ink", "Fill: dark; simple"], ["accfill", "Fill: accent colour"], ["whiteout", "Fill: white; outline: accent"], ["outline", "Outline only"], ["shadow", "Accent with offset shadow"],
        ["grad", "Gradient fill: accent"], ["gold", "Gold"], ["fire", "Fire"], ["chrome", "Chrome"], ["glow", "Glow"], ["neon", "Neon"], ["retro", "Retro, layered"], ["emboss", "Embossed"], ["ice", "Ice"], ["design", "Designer"]];
    function artTile(a) { return "<button type='button' class='sl-art art-" + (a[0] || "plain") + "' data-cmd='fmtArt' data-arg='" + a[0] + "' title='" + esc(a[1]) + "'><span class='sl-txt'>A</span></button>"; }
    function drawArtStrip() {
        var el = document.getElementById("fmtArtStrip"); if (!el) return;
        var v = SL.acc();
        el.style.setProperty("--acc", v[0]); el.style.setProperty("--acc2", v[1]);
        el.innerHTML = "<div class='sl-strip-tiles'>" + ARTS.slice(1, 6).map(artTile).join("") + "</div><div class='sl-strip-nav'><button type='button' data-cmd='fmtArts' title='All WordArt styles'><i class='fa fa-caret-down'></i><i class='fa fa-minus sl-more-bar'></i></button></div>";
    }
    on("fmtArts", function () {
        var a = document.querySelector('.vk-ribbon-panel:not([hidden]) #fmtArtStrip') || document.getElementById("fmtArtStrip"), v = SL.acc();
        var p = SL.popover(a, "<div class='sl-pop-h'>WordArt styles</div><div class='sl-art-grid' style='--acc:" + v[0] + ";--acc2:" + v[1] + "'>" + ARTS.map(artTile).join("") + "</div>", "sl-optpop sl-artpop");
    });
    on("fmtArt", function (art) {
        if (!sel().length) { if (art) VK.handlers.wordArt(art); return; }
        each(function (b) { if (b.kind === "image" || b.kind === "chart" || b.kind === "icon") return; if (art) b.art = art; else delete b.art; });
    });
    function stripColor(html) { return String(html || "").replace(/(<font[^>]*?)\scolor=("[^"]*"|'[^']*'|\S+)/gi, "$1").replace(/(style=(["']))([^"']*)\2/gi, function (m, a, q, st) { return a + st.replace(/(^|;)\s*color\s*:[^;]*/gi, "$1") + q; }); }
    on("textFill", function (c) {
        each(function (b) { if (b.kind === "image") return; if (c === "auto") delete b.color; else b.color = c; b.html = stripColor(b.html); if (/^(fire|gold|outline|grad|chrome|ice)$/.test(b.art || "")) delete b.art; });
    });
    on("textLine", function (c) { each(function (b) { if (c === "none") { delete b.tline; delete b.tlineW; } else b.tline = c; }); });
    on("textLineW", function (w) { each(function (b) { b.tlineW = +w; if (!b.tline) b.tline = SL.resolve("var(--acc)"); }); });
    on("textFx", function (arg) {
        var p = arg.split(":"), k = p[0], v = p.slice(1).join(":");
        each(function (b) {
            if (k === "shadow") b.tshadow = v === "1";
            if (k === "refl") { if (+v) b.trefl = +v; else delete b.trefl; }
            if (k === "glow") { if (v === "0") { delete b.tglow; delete b.tglowS; } else if (/^\d+$/.test(v)) { b.tglowS = +v; if (!b.tglow) b.tglow = SL.resolve("var(--acc)"); } else b.tglow = v; }
        });
    });
    function drawGlow() {
        var el = document.getElementById("fmtGlow"); if (!el) return;
        var cs = cols().slice(1).concat(["#FFD700", "#00B0F0"]);
        el.innerHTML = "<div class='sl-tglow-sw'>" + cs.map(function (c) { return "<button type='button' class='sl-csw' data-cmd='textFx' data-arg='glow:" + c + "' title='Glow " + c + "' style='background:" + c + "'></button>"; }).join("") + "</div>" +
            "<div class='sl-tglow-sz'>" + [["0", "No glow"], ["4", "Small"], ["8", "Medium"], ["14", "Large"]].map(function (s) { return "<button type='button' class='vk-rmi' data-cmd='textFx' data-arg='glow:" + s[0] + "'><span>" + s[1] + "</span></button>"; }).join("") + "</div>";
    }

    // ------------------------------------------------------------ groups: boxes that share b.grp are picked and moved together
    var lastUngrouped = [];
    function gid() { return "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
    var _select = SL.select;
    SL.select = function (list) {
        var s = SL.slide(), l = (list || []).slice();
        if (s && l.length) {
            var gs = {}; l.forEach(function (i) { var b = s.boxes[i]; if (b && b.grp) gs[b.grp] = 1; });
            s.boxes.forEach(function (b, i) { if (b.grp && gs[b.grp] && l.indexOf(i) < 0) l.push(i); });
        }
        _select(l);
        if (s) SL.stage.querySelectorAll(".sl-box[data-i]").forEach(function (el) { var b = s.boxes[+el.getAttribute("data-i")]; el.classList.toggle("in-grp", !!(b && b.grp)); });
    };
    on("fmtGroup", function (how) {
        var l = sel();
        if (how === "group") { if (l.length < 2) { VK.toast("Select two or more boxes to group them."); return; } var g = gid(); each(function (b) { b.grp = g; }); VK.toast("Grouped " + l.length + " boxes."); }
        else if (how === "ungroup") { if (!l.some(function (b) { return b.grp; })) { VK.toast("Nothing grouped is selected."); return; } lastUngrouped = l.map(function (b) { return b.id; }); each(function (b) { delete b.grp; }); }
        else if (how === "regroup") {
            var s = SL.slide(), ids = lastUngrouped, idx = []; s.boxes.forEach(function (b, i) { if (ids.indexOf(b.id) >= 0) idx.push(i); });
            if (idx.length < 2) { VK.toast("There's no group to put back."); return; }
            SL.mark(); var g2 = gid(); idx.forEach(function (i) { s.boxes[i].grp = g2; }); SL.commit(); SL.select(idx);
        }
    });
    document.addEventListener("keydown", function (e) {
        if (!(e.ctrlKey || e.metaKey) || (e.key !== "g" && e.key !== "G") || SL.editing() >= 0) return;
        if (e.target.closest && e.target.closest("input,textarea,select,[contenteditable=true]")) return;
        e.preventDefault(); VK.handlers.fmtGroup(e.shiftKey ? "ungroup" : "group");
    });

    // ------------------------------------------------------------ align to the slide or to the selection, and flips
    var alignTo = "auto";
    on("fmtAlignTo", function (v) { alignTo = v; VK.toast(v === "slide" ? "Align now lines boxes up with the slide." : "Align now lines boxes up with each other."); markAlignTo(); });
    function markAlignTo() { document.querySelectorAll('[data-cmd="fmtAlignTo"]').forEach(function (b) { var a = b.getAttribute("data-arg"); b.classList.toggle("on", a === (alignTo === "slide" ? "slide" : "sel")); }); }
    on("alignBoxes", function (how) {
        var list = sel(); if (!list.length) { VK.toast("Select a box on the slide first."); return; }
        var toSlide = alignTo === "slide" || list.length === 1, bb = toSlide ? { x1: 0, y1: 0, x2: 100, y2: 100 } : SL.bounds(list);
        each(function (b) {
            if (how === "left") b.x = bb.x1; if (how === "right") b.x = bb.x2 - b.w; if (how === "center") b.x = (bb.x1 + bb.x2) / 2 - b.w / 2;
            if (how === "top") b.y = bb.y1; if (how === "bottom") b.y = bb.y2 - b.h; if (how === "middle") b.y = (bb.y1 + bb.y2) / 2 - b.h / 2;
        });
        if (list.length === 1) VK.toast("Lined up with the slide.");
    });
    on("fmtFlip", function (d) { each(function (b) { if (d === "v") b.flipV = !b.flipV; else b.flipH = !b.flipH; }); });

    // ------------------------------------------------------------ size in centimetres (a 16:9 slide is 33.867 × 19.05 cm)
    function cmW() { return SL.W() === 960 ? 33.867 : 25.4; }
    var CMH = 19.05, lockRatio = false;
    on("fmtLockRatio", function () { lockRatio = !lockRatio; SL.setOn("fmtLockRatio", null, lockRatio); });
    on("boxWcm", function (v) { v = +v; if (!(v > 0)) return; each(function (b) { var nw = v / cmW() * 100; if (lockRatio && b.w) b.h = b.h * nw / b.w; b.w = nw; }); });
    on("boxHcm", function (v) { v = +v; if (!(v > 0)) return; each(function (b) { var nh = v / CMH * 100; if (lockRatio && b.h) b.w = b.w * nh / b.h; b.h = nh; }); });
    function setNum(id, v) { var cmd = id === "numWcm" ? "boxWcm" : id === "numHcm" ? "boxHcm" : null; document.querySelectorAll(cmd ? 'input[data-cmd="' + cmd + '"]' : "#" + id).forEach(function (e) { if (document.activeElement !== e) e.value = v; }); }

    // ------------------------------------------------------------ Selection pane: everything on the slide, top first
    var KIND = { text: "Text box", shape: "Shape", image: "Picture", chart: "Chart", table: "Table", icon: "Icon", video: "Video", audio: "Sound", smart: "SmartArt", ink: "Ink" };
    function boxName(b, i) {
        if (b.name) return b.name;
        if (b.role === "title") return "Title " + (i + 1);
        if (b.role) return "Content placeholder " + (i + 1);
        if (b.kind === "shape" && SL.SHAPES[b.shape]) return SL.SHAPES[b.shape].name + " " + (i + 1);
        return (KIND[b.kind] || "Object") + " " + (i + 1);
    }
    on("selPane", function () { if (SL.paneKind() === "selPane") SL.closePane(); else SL.openPane("selPane", "<i class='fa fa-list-ul'></i> Selection"); });
    SL.panes.selPane = function (el) {
        var s = SL.slide(), h = "<div class='sl-selp-bar'><button type='button' class='sl-selp-b' data-selp='show'>Show all</button><button type='button' class='sl-selp-b' data-selp='hide'>Hide all</button>" +
            "<span class='sl-selp-sp'></span><button type='button' class='sl-selp-b icon' data-cmd='order' data-arg='forward' title='Bring forward'><i class='fa fa-caret-up'></i></button><button type='button' class='sl-selp-b icon' data-cmd='order' data-arg='backward' title='Send backward'><i class='fa fa-caret-down'></i></button></div><ul class='sl-selp'>";
        var done = {};
        for (var i = s.boxes.length - 1; i >= 0; i--) {
            var b = s.boxes[i], on2 = SL.sel.indexOf(i) >= 0;
            if (b.grp && !done[b.grp]) { done[b.grp] = 1; h += "<li class='sl-selp-g'><i class='fa fa-object-group'></i> Group</li>"; }
            h += "<li class='" + (on2 ? "on " : "") + (b.hide ? "hid " : "") + (b.grp ? "ing" : "") + "' data-selp-i='" + i + "'><span class='sl-selp-n' title='Double-click to rename'>" + esc(boxName(b, i)) + "</span>" +
                "<button type='button' data-selp='eye' data-i='" + i + "' title='" + (b.hide ? "Show" : "Hide") + "'><i class='fa fa-" + (b.hide ? "eye-slash" : "eye") + "'></i></button></li>";
        }
        if (!s.boxes.length) h += "<li class='sl-selp-empty'>Nothing on this slide yet.</li>";
        el.innerHTML = h + "</ul><p class='sl-selp-tip'>Click to select (Ctrl+click for more). Double-click a name to rename it. The eye hides a box while you work and in the show.</p>";
    };
    document.addEventListener("click", function (e) {
        var t = e.target.closest && e.target.closest("[data-selp], [data-selp-i]"); if (!t || !t.closest("#sidePane")) return;
        var s = SL.slide(), a = t.getAttribute("data-selp");
        if (a === "eye") { var i = +t.getAttribute("data-i"); SL.mark(); s.boxes[i].hide = !s.boxes[i].hide; if (!s.boxes[i].hide) delete s.boxes[i].hide; SL.commit(); return; }
        if (a === "show" || a === "hide") { SL.mark(); s.boxes.forEach(function (b) { if (a === "hide") b.hide = true; else delete b.hide; }); SL.commit(); return; }
        var k = t.getAttribute("data-selp-i"); if (k == null) return;
        k = +k; if (e.ctrlKey || e.metaKey || e.shiftKey) { var l = SL.sel.slice(), j = l.indexOf(k); if (j >= 0) l.splice(j, 1); else l.push(k); SL.select(l); } else SL.select([k]);
        SL.refresh();
    });
    document.addEventListener("dblclick", function (e) {
        var n = e.target.closest && e.target.closest(".sl-selp-n"); if (!n || !n.closest("#sidePane")) return;
        var li = n.closest("[data-selp-i]"), i = +li.getAttribute("data-selp-i"), b = SL.slide().boxes[i];
        var inp = document.createElement("input"); inp.className = "sl-selp-in"; inp.value = boxName(b, i); n.replaceWith(inp); inp.focus(); inp.select();
        var done = false;
        function fin(save) { if (done) return; done = true; if (save && inp.value.trim()) { SL.mark(); b.name = inp.value.trim(); SL.commit(); } else SL.drawPane(); }
        inp.addEventListener("keydown", function (ev) { ev.stopPropagation(); if (ev.key === "Enter") fin(true); if (ev.key === "Escape") fin(false); });
        inp.addEventListener("blur", function () { fin(true); });
    });

    // ------------------------------------------------------------ keep it all in step
    var sig = "";
    function redrawGalleries(force) {
        var s = SL.deck.theme + SL.deck.variant + JSON.stringify(SL.deck.design || {});
        if (s === sig && !force) return; sig = s;
        drawStrip(); drawArtStrip(); drawGlow();
    }
    SL.refreshers.push(function () {
        redrawGalleries();
        var b = SL.box(SL.editing() >= 0 ? SL.editing() : null);
        if (b) { setNum("numWcm", Math.round(b.w / 100 * cmW() * 100) / 100); setNum("numHcm", Math.round(b.h / 100 * CMH * 100) / 100); }
        SL.setOn("selPane", null, SL.paneKind() === "selPane");
        if (SL.paneKind() === "selPane") SL.drawPane();
    });
    drawLnLists(); redrawGalleries(true); markAlignTo();
})();
