/* Vishwaroopa Slides · the editor core: the deck model, drawing slides (stage, thumbnails, show), selecting,
   moving, resizing and turning boxes, typing in them, undo, the clipboard and the keyboard.
   Box positions and sizes are in % of the slide, so a slide looks the same at any size.
   The ribbon commands live in slides-cmds.js, the show in slides-show.js, PowerPoint export in slides-export.js. */
(function () {
    "use strict";
    var SL = window.SL = {};
    var H = 540;
    SL.H = H;

    // ------------------------------------------------------------ themes and layouts
    // v: four colour variants [accent, second accent]
    SL.THEMES = {
        sunrise: { name: "Sunrise", bg: "linear-gradient(165deg,#FFFFFF 0%,#FFF7F0 58%,#FCE3D3 100%)", hex: "FFF4EA", text: "#3A1F12", title: "#A33A12", font: "Inter", v: [["#C24A1C", "#E8B04B"], ["#B0306E", "#F28AB0"], ["#1F56B8", "#7FB2F0"], ["#115C45", "#7CC49A"]] },
        peacock: { name: "Peacock", bg: "linear-gradient(150deg,#0F4C5C 0%,#117A7A 60%,#14A3A0 100%)", hex: "117A7A", text: "#F0FBFA", title: "#FFFFFF", font: "Inter", dark: true, v: [["#E8B04B", "#1E2060"], ["#F28AB0", "#0F4C5C"], ["#B5E35B", "#0F4C5C"], ["#FFFFFF", "#1E2060"]] },
        night: { name: "Night sky", bg: "radial-gradient(1000px 500px at 80% 0%,#2B2F86 0%,#141634 60%)", hex: "1B1E4B", text: "#EEF0FF", title: "#FFFFFF", font: "Inter", dark: true, v: [["#14A3A0", "#E08A2E"], ["#E8B04B", "#B0306E"], ["#7FB2F0", "#5B2A86"], ["#2E9E5B", "#E8B04B"]] },
        plain: { name: "Plain", bg: "#FFFFFF", hex: "FFFFFF", text: "#1F2238", title: "#1F2238", font: "Inter", v: [["#1F56B8", "#E8B04B"], ["#C24A1C", "#3B3F5C"], ["#115C45", "#B0306E"], ["#5B2A86", "#14A3A0"]] },
        lotus: { name: "Lotus", bg: "linear-gradient(160deg,#FFF7FA 0%,#FBE3EC 100%)", hex: "FDEEF3", text: "#4A1B30", title: "#B0306E", font: "Lora", v: [["#B0306E", "#F2A7C3"], ["#8E1B3A", "#E8B04B"], ["#5B2A86", "#C9A7F0"], ["#2E9E5B", "#F2A7C3"]] },
        forest: { name: "Forest", bg: "linear-gradient(160deg,#F4FAF6 0%,#DCEFE2 100%)", hex: "E8F5EC", text: "#16352A", title: "#115C45", font: "Inter", v: [["#115C45", "#7CC49A"], ["#2E9E5B", "#E8B04B"], ["#14A3A0", "#115C45"], ["#8E5B1F", "#C9A55C"]] },
        saffron: { name: "Saffron", bg: "linear-gradient(135deg,#E8742B 0%,#C24A1C 100%)", hex: "D65F22", text: "#FFF7EE", title: "#FFFFFF", font: "Montserrat", dark: true, v: [["#FFE08A", "#7A1F0B"], ["#FFFFFF", "#7A1F0B"], ["#1E2060", "#FFE08A"], ["#115C45", "#FFE08A"]] },
        ocean: { name: "Ocean", bg: "linear-gradient(170deg,#EEF6FF 0%,#CFE5FB 100%)", hex: "DDEDFD", text: "#0F2A4A", title: "#1F56B8", font: "Inter", v: [["#1F56B8", "#14A3A0"], ["#3F45B5", "#7FB2F0"], ["#0F4C5C", "#E8B04B"], ["#C24A1C", "#1F56B8"]] }
    };
    SL.LAYOUTS = [
        ["title", "Title slide"], ["content", "Title and content"], ["section", "Section header"], ["two", "Two columns"],
        ["compare", "Comparison"], ["titleOnly", "Title only"], ["picture", "Picture with caption"], ["blank", "Blank"]
    ];
    SL.PH = { title: "Click to add title", subtitle: "Click to add subtitle", body: "Click to add text", body2: "Click to add text", caption: "Click to add a heading", caption2: "Click to add a heading", picture: "Click to add a picture" };
    function ph(role, x, y, w, h, size, extra) { var b = { kind: role === "picture" ? "image" : "text", role: role, x: x, y: y, w: w, h: h, html: "", fontSize: size }; for (var k in extra || {}) b[k] = extra[k]; return b; }
    SL.layoutBoxes = function (layout) {
        switch (layout) {
            case "title": return [ph("title", 8, 28, 84, 22, 54), ph("subtitle", 8, 52, 84, 12, 24)];
            case "content": return [ph("title", 6, 6, 88, 14, 40), ph("body", 6, 24, 88, 66, 24)];
            case "section": return [ph("title", 8, 36, 84, 20, 48), ph("subtitle", 8, 58, 84, 10, 22)];
            case "two": return [ph("title", 6, 6, 88, 14, 40), ph("body", 6, 24, 43, 66, 22), ph("body2", 51, 24, 43, 66, 22)];
            case "compare": return [ph("title", 6, 6, 88, 14, 40), ph("caption", 6, 22, 43, 9, 24, { bold: true }), ph("body", 6, 32, 43, 58, 20), ph("caption2", 51, 22, 43, 9, 24, { bold: true }), ph("body2", 51, 32, 43, 58, 20)];
            case "titleOnly": return [ph("title", 6, 6, 88, 14, 40)];
            case "picture": return [ph("title", 6, 8, 40, 18, 32), ph("body", 6, 30, 40, 60, 18), ph("picture", 50, 8, 44, 84, 18)];
            default: return [];
        }
    };
    SL.makeSlide = function (layout) { return norm1({ layout: layout || "content", boxes: SL.layoutBoxes(layout || "content") }); };

    // ------------------------------------------------------------ shapes (SVG paths in a 100×100 box)
    SL.SHAPES = {
        rect: { name: "Rectangle" }, round: { name: "Rounded rectangle" }, ellipse: { name: "Oval" },
        triangle: { name: "Triangle", d: "M50 0L100 100H0Z" }, rtriangle: { name: "Right triangle", d: "M0 0L100 100H0Z" },
        diamond: { name: "Diamond", d: "M50 0L100 50L50 100L0 50Z" }, parallelogram: { name: "Slanted box", d: "M22 0H100L78 100H0Z" },
        trapezoid: { name: "Trapezium", d: "M20 0H80L100 100H0Z" }, pentagon: { name: "Pentagon", d: "M50 0L100 38L81 100H19L0 38Z" },
        hexagon: { name: "Hexagon", d: "M25 0H75L100 50L75 100H25L0 50Z" }, octagon: { name: "Octagon", d: "M30 0H70L100 30V70L70 100H30L0 70V30Z" },
        arrowR: { name: "Arrow right", d: "M0 28H62V4L100 50L62 96V72H0Z" }, arrowL: { name: "Arrow left", d: "M100 28H38V4L0 50L38 96V72H100Z" },
        arrowU: { name: "Arrow up", d: "M28 100V38H4L50 0L96 38H72V100Z" }, arrowD: { name: "Arrow down", d: "M28 0V62H4L50 100L96 62H72V0Z" },
        chevron: { name: "Chevron", d: "M0 0H72L100 50L72 100H0L28 50Z" }, star5: { name: "Star", d: "M50 0L61.2 35.4H98.1L68.4 57.3L79.4 92.6L50 70.8L20.6 92.6L31.6 57.3L1.9 35.4H38.8Z" },
        heart: { name: "Heart", d: "M50 96C22 74 0 54 0 30C0 13 12 2 27 2C38 2 46 8 50 18C54 8 62 2 73 2C88 2 100 13 100 30C100 54 78 74 50 96Z" },
        callout: { name: "Speech box", d: "M0 0H100V74H42L20 100L26 74H0Z" }, plus: { name: "Plus", d: "M36 0H64V36H100V64H64V100H36V64H0V36H36Z" },
        line: { name: "Line", line: true }, arrowLine: { name: "Line with arrow", line: true, arrow: true }
    };
    SL.shapeIcon = function (key) {
        var s = SL.SHAPES[key];
        if (key === "rect") return "<svg viewBox='0 0 100 100'><rect x='6' y='18' width='88' height='64'/></svg>";
        if (key === "round") return "<svg viewBox='0 0 100 100'><rect x='6' y='18' width='88' height='64' rx='16'/></svg>";
        if (key === "ellipse") return "<svg viewBox='0 0 100 100'><ellipse cx='50' cy='50' rx='44' ry='34'/></svg>";
        if (s.line) return "<svg viewBox='0 0 100 100'><path d='M10 85L90 15' class='ln'/>" + (s.arrow ? "<path d='M90 15L70 20L82 32Z'/>" : "") + "</svg>";
        return "<svg viewBox='-6 -6 112 112'><path d='" + s.d + "'/></svg>";
    };

    // ------------------------------------------------------------ the deck
    var data = {};
    try { data = JSON.parse(document.getElementById("docData").textContent || "{}"); } catch (e) { }
    var seq = 0;
    SL.uid = function () { return "b" + Date.now().toString(36) + (seq++).toString(36); };
    function norm1(s) {
        s.id = s.id || SL.uid();
        s.layout = s.layout || "blank"; s.notes = s.notes || ""; s.boxes = s.boxes || [];
        s.comments = s.comments || []; s.ink = s.ink || [];
        s.boxes.forEach(function (b) {
            b.id = b.id || SL.uid(); b.kind = b.kind || "text"; b.html = b.html == null ? "" : b.html;
            if (b.kind === "shape" && !b.shape) b.shape = "round";
            if (b.opacity == null || b.opacity === 0) b.opacity = 1;
            b.rot = b.rot || 0; b.fontSize = b.fontSize || 24;
            // placeholders that still hold the old "Click to add…" words are empty
            if (b.role && SL.PH[b.role] && /^Click to add/.test(String(b.html).replace(/<[^>]+>/g, ""))) b.html = "";
        });
        return s;
    }
    var deck = SL.deck = {
        theme: SL.THEMES[data.theme] ? data.theme : "sunrise", variant: data.variant || 0, size: data.size === "4:3" ? "4:3" : "16:9",
        footer: data.footer || { slideNumber: false, date: false, text: "", notOnTitle: true }, loop: !!data.loop,
        slides: (data.slides || []).map(norm1), versions: data.versions || []
    };
    if (!deck.slides.length) deck.slides.push(SL.makeSlide("title"));
    SL.norm1 = norm1;
    SL.W = function () { return deck.size === "4:3" ? 720 : 960; };
    SL.cur = 0;
    SL.sel = [];
    SL.slide = function () { return deck.slides[SL.cur]; };
    SL.box = function (i) { return SL.slide().boxes[i == null ? SL.sel[0] : i]; };
    SL.selBoxes = function () { var s = SL.slide(); return SL.sel.map(function (i) { return s.boxes[i]; }).filter(Boolean); };
    SL.theme = function () { return SL.THEMES[deck.theme] || SL.THEMES.sunrise; };
    SL.acc = function () { var t = SL.theme(); return t.v[deck.variant] || t.v[0]; };

    // ------------------------------------------------------------ drawing a slide
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    SL.esc = esc;
    SL.palette = function () { var a = SL.acc(); return [a[0], a[1], "#3F45B5", "#14A3A0", "#B0306E", "#2E9E5B", "#E08A2E", "#5B2A86"]; };
    function fillCss(f) {
        if (!f) return "var(--acc)";
        if (f === "none") return "transparent";
        if (f === "gradient") return "linear-gradient(135deg,var(--acc),var(--acc2))";
        return f;
    }
    SL.fillCss = fillCss;
    function slideVars(s) {
        var t = SL.theme(), a = SL.acc();
        return "--acc:" + a[0] + ";--acc2:" + a[1] + ";--title:" + t.title + ";--text:" + t.text + ";font-family:&quot;" + t.font + "&quot;,Inter,Segoe UI,sans-serif;" +
            (s.background ? "background:" + s.background + ";background-size:cover;background-position:center;" : "");
    }
    function shapeSvg(b, uidp) {
        var s = SL.SHAPES[b.shape] || SL.SHAPES.rect, lw = b.lineW || (s.line ? 3 : 0), line = b.line && b.line !== "none" ? b.line : (s.line ? "var(--acc)" : "none");
        if (s.line) {
            return "<svg class='sl-svg' viewBox='0 0 100 100' preserveAspectRatio='none'><line x1='0' y1='50' x2='" + (s.arrow ? 97 : 100) + "' y2='50' style='stroke:" + esc(line) + ";stroke-width:" + lw + "px' vector-effect='non-scaling-stroke' stroke-linecap='round'/></svg>" +
                (s.arrow ? "<i class='sl-arrowhead' style='--lc:" + esc(line) + ";--lw:" + lw + "px'></i>" : "");
        }
        var fill = b.fill === "gradient" ? "url(#g" + uidp + ")" : b.fill === "none" ? "none" : (b.fill || "var(--acc)");
        return "<svg class='sl-svg' viewBox='0 0 100 100' preserveAspectRatio='none'>" +
            (b.fill === "gradient" ? "<defs><linearGradient id='g" + uidp + "' x1='0' y1='0' x2='1' y2='1'><stop offset='0' style='stop-color:var(--acc)'/><stop offset='1' style='stop-color:var(--acc2)'/></linearGradient></defs>" : "") +
            "<path d='" + s.d + "' style='fill:" + esc(fill) + ";stroke:" + esc(line) + ";stroke-width:" + (line === "none" ? 0 : lw || 2) + "px' vector-effect='non-scaling-stroke' stroke-linejoin='round'/></svg>";
    }
    function ytId(u) { var m = String(u || "").match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : null; }
    SL.ytId = ytId;

    /** One box as HTML. mode: edit | thumb | show */
    SL.boxHtml = function (b, i, mode, s) {
        var W = SL.W(), cls = "sl-box k-" + b.kind + (b.role ? " r-" + b.role : "") + (b.art ? " art-" + b.art : "") + (b.shadow ? " shadow" : "") + (b.tshadow ? " tshadow" : "") + (b.flipH ? " flipH" : "") + (b.bullet ? " bl-" + b.bullet : "") + (b.numStyle ? " nl-" + b.numStyle : "");
        var st = "left:" + b.x + "%;top:" + b.y + "%;width:" + b.w + "%;height:" + b.h + "%;" + (b.rot ? "transform:rotate(" + b.rot + "deg);" : "") + (b.opacity < 1 ? "opacity:" + b.opacity + ";" : "");
        var inner = "", tst = "font-size:" + b.fontSize + "px;" + (b.color ? "color:" + b.color + ";" : "") + (b.font ? "font-family:&quot;" + esc(b.font) + "&quot;,Inter,sans-serif;" : "") +
            (b.align ? "text-align:" + b.align + ";" : "") + (b.valign ? "justify-content:" + ({ top: "flex-start", middle: "center", bottom: "flex-end" }[b.valign]) + ";" : "") +
            (b.lineSpacing ? "line-height:" + b.lineSpacing + ";" : "") + (b.bold ? "font-weight:700;" : "") +
            (b.charSp ? "letter-spacing:" + b.charSp + "px;" : "") + (b.cols > 1 ? "display:block;column-count:" + b.cols + ";column-gap:1.4em;" : "") +
            ({ rot90: "writing-mode:vertical-rl;", rot270: "writing-mode:vertical-rl;transform:rotate(180deg);", stacked: "writing-mode:vertical-rl;text-orientation:upright;" }[b.textDir] || "");
        var ph = b.role && SL.PH[b.role] && mode === "edit" ? " data-ph='" + esc(SL.PH[b.role]) + "'" : "";
        var uidp = (mode === "thumb" ? "t" : mode === "show" ? "s" : "e") + (s ? s.id : "") + b.id;
        if (b.kind === "shape") {
            var sh = SL.SHAPES[b.shape] || SL.SHAPES.rect;
            if (!sh.d && !sh.line) {
                var lw = b.line && b.line !== "none" ? (b.lineW || 2) : 0;
                inner += "<div class='sl-shp " + b.shape + "' style='background:" + esc(fillCss(b.fill)) + ";" + (lw ? "border:" + lw + "px solid " + esc(b.line) + ";" : "") + "'></div>";
            } else inner += shapeSvg(b, uidp);
            if (!sh.line) inner += "<div class='sl-txt' style='" + tst + (b.color ? "" : "color:" + (b.fill === "none" ? "var(--text)" : "#fff") + ";") + "'>" + b.html + "</div>";
        } else if (b.kind === "image") {
            if (b.src) inner += "<img src='" + esc(b.src) + "' alt='" + esc(b.alt || "") + "' draggable='false'" + (b.fill && b.fill !== "none" ? " style='background:" + esc(b.fill) + "'" : "") + ">";
            else inner += "<div class='sl-picph'><i class='fa fa-picture-o'></i><span>" + (mode === "edit" ? SL.PH.picture : "") + "</span></div>";
            if (b.line && b.line !== "none") inner += "<div class='sl-frame' style='border:" + (b.lineW || 2) + "px solid " + esc(b.line) + "'></div>";
        } else if (b.kind === "chart") {
            inner += "<div class='sl-chart' style='font-size:" + b.fontSize + "px;" + (b.color ? "color:" + b.color : "") + "'>" + SL.chartSvg(b.chart || {}, b.w / 100 * W, b.h / 100 * H, b.fontSize) + "</div>";
        } else if (b.kind === "icon") {
            inner += "<i class='fa fa-" + esc(b.src || "star") + " sl-icon' style='font-size:" + Math.round(Math.min(b.w / 100 * W, b.h / 100 * H) * .82) + "px;color:" + esc(b.color || "var(--acc)") + "'></i>";
        } else if (b.kind === "video") {
            var id = ytId(b.src);
            if (mode === "show" && id) inner += "<iframe src='https://www.youtube-nocookie.com/embed/" + id + "?rel=0' allow='autoplay; encrypted-media; picture-in-picture' allowfullscreen></iframe>";
            else if (mode === "show") inner += "<video src='" + esc(b.src) + "' controls playsinline></video>";
            else inner += "<div class='sl-media'>" + (id ? "<img src='https://img.youtube.com/vi/" + id + "/hqdefault.jpg' alt='' draggable='false'>" : "") + "<i class='fa fa-play-circle'></i><small>" + esc(b.alt || b.src || "") + "</small></div>";
        } else if (b.kind === "audio") {
            inner += mode === "show" ? "<div class='sl-audio'><i class='fa fa-volume-up'></i><audio src='" + esc(b.src) + "' controls></audio></div>" : "<div class='sl-audio'><i class='fa fa-volume-up'></i><small>" + esc(b.alt || "Sound") + "</small></div>";
        } else {
            // text and table
            var bg = b.fill && b.fill !== "none" ? "background:" + esc(fillCss(b.fill)) + ";" : "", bd = b.line && b.line !== "none" ? "box-shadow:inset 0 0 0 " + (b.lineW || 2) + "px " + esc(b.line) + ";" : "";
            if (bg || bd) inner += "<div class='sl-shp rect' style='" + bg + bd + "'></div>";
            inner += "<div class='sl-txt" + (b.kind === "table" ? " tbl ts-" + esc(b.tableStyle || "acc") : "") + "' style='" + tst + "'" + ph + ">" + b.html + "</div>";
        }
        if (b.link && mode !== "thumb") inner += "<span class='sl-linkmark' title='" + esc(b.link) + "'><i class='fa fa-link'></i></span>";
        return "<div class='" + cls + "' data-i='" + i + "' data-id='" + b.id + "' style='" + st + "'>" + inner + "</div>";
    };

    /** A whole slide as HTML. */
    SL.slideHtml = function (s, mode, no) {
        var W = SL.W(), html = "<div class='sl-slide th-" + deck.theme + " layout-" + s.layout + (s.background ? " custom-bg" : "") + "' style='" + slideVars(s) + "width:" + W + "px;height:" + H + "px'>";
        html += "<div class='sl-deco'></div>";
        s.boxes.forEach(function (b, i) { html += SL.boxHtml(b, i, mode, s); });
        // header and footer
        var f = deck.footer || {};
        if (!(f.notOnTitle && s.layout === "title")) {
            if (f.date) html += "<div class='sl-foot date'>" + new Date().toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) + "</div>";
            if (f.text) html += "<div class='sl-foot text'>" + esc(f.text) + "</div>";
            if (f.slideNumber) html += "<div class='sl-foot no'>" + (no || deck.slides.indexOf(s) + 1) + "</div>";
        }
        if (s.ink && s.ink.length) html += SL.inkSvg(s.ink);
        if (mode === "edit" && s.comments.length) html += "<button type='button' class='sl-cmark' data-cmd='commentsPane' title='" + s.comments.length + " comment(s)'><i class='fa fa-comment'></i>" + s.comments.length + "</button>";
        return html + "</div>";
    };
    SL.inkSvg = function (ink) {
        return "<svg class='sl-inksvg' viewBox='0 0 100 100' preserveAspectRatio='none'>" + ink.map(function (k) {
            var p = k.p, d = "";
            for (var j = 0; j < p.length; j += 2) d += (j ? "L" : "M") + (+p[j]).toFixed(2) + " " + (+p[j + 1]).toFixed(2);
            if (p.length === 2) d += "l0.01 0";
            return "<path d='" + d + "' stroke='" + esc(k.c) + "' stroke-width='" + (k.m === "marker" ? k.w * 3 : k.w) + "' " + (k.m === "marker" ? "stroke-opacity='.4' " : "") + "fill='none' stroke-linecap='round' stroke-linejoin='round' vector-effect='non-scaling-stroke'/>";
        }).join("") + "</svg>";
    };

    // ------------------------------------------------------------ charts (SVG)
    function nice(max) { if (max <= 0) return 1; var e = Math.pow(10, Math.floor(Math.log10(max))), m = max / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e; }
    SL.chartSvg = function (c, w, h, fs) {
        var pal = SL.palette(), labels = c.labels || [], series = (c.series || []).filter(function (s) { return s && s.values; });
        fs = Math.max(10, Math.min(22, (fs || 16) * .8));
        var out = "<svg viewBox='0 0 " + w.toFixed(0) + " " + h.toFixed(0) + "' width='100%' height='100%'>", top = 8, legH = c.legend !== false && (series.length > 1 || /pie|doughnut/.test(c.type)) ? fs * 1.8 : 0;
        if (c.title) { out += "<text x='" + w / 2 + "' y='" + (fs * 1.2) + "' text-anchor='middle' font-weight='700' font-size='" + fs * 1.2 + "' fill='currentColor'>" + esc(c.title) + "</text>"; top = fs * 2; }
        var legItems = /pie|doughnut/.test(c.type) ? labels : series.map(function (s) { return s.name; });
        if (legH) {
            var lx = 0, items = legItems.map(function (n, i) { var it = "<g transform='translate(" + lx + ",0)'><rect width='" + fs * .8 + "' height='" + fs * .8 + "' rx='2' fill='" + pal[i % pal.length] + "'/><text x='" + fs * 1.1 + "' y='" + fs * .75 + "' font-size='" + fs + "' fill='currentColor'>" + esc(n) + "</text></g>"; lx += fs * 1.6 + String(n).length * fs * .58 + 12; return it; });
            out += "<g transform='translate(" + Math.max(0, (w - lx) / 2) + "," + (h - legH + fs * .35) + ")'>" + items.join("") + "</g>";
        }
        var ph = h - top - legH - 4;
        if (/pie|doughnut/.test(c.type)) {
            var vals = (series[0] || { values: [] }).values.map(function (v) { return Math.max(0, +v || 0); }), tot = vals.reduce(function (a, b) { return a + b; }, 0) || 1;
            var r = Math.min(w, ph) / 2 - 6, cx = w / 2, cy = top + ph / 2, a0 = -Math.PI / 2;
            vals.forEach(function (v, i) {
                var a1 = a0 + v / tot * Math.PI * 2, big = a1 - a0 > Math.PI ? 1 : 0;
                if (v / tot >= .9999) out += "<circle cx='" + cx + "' cy='" + cy + "' r='" + r + "' fill='" + pal[i % pal.length] + "'/>";
                else out += "<path d='M" + cx + " " + cy + "L" + (cx + r * Math.cos(a0)) + " " + (cy + r * Math.sin(a0)) + "A" + r + " " + r + " 0 " + big + " 1 " + (cx + r * Math.cos(a1)) + " " + (cy + r * Math.sin(a1)) + "Z' fill='" + pal[i % pal.length] + "' stroke='rgba(255,255,255,.8)' stroke-width='1.5'/>";
                var am = (a0 + a1) / 2, pct = Math.round(v / tot * 100), rr = c.type === "doughnut" ? .76 : .64;
                if (pct >= 5) out += "<text x='" + (cx + r * rr * Math.cos(am)) + "' y='" + (cy + r * rr * Math.sin(am) + fs * .35) + "' text-anchor='middle' font-size='" + fs + "' font-weight='700' fill='#fff'>" + pct + "%</text>";
                a0 = a1;
            });
            if (c.type === "doughnut") out += "<circle cx='" + cx + "' cy='" + cy + "' r='" + r * .52 + "' class='sl-hole'/>";
            return out + "</svg>";
        }
        var all = []; series.forEach(function (s) { s.values.forEach(function (v) { all.push(+v || 0); }); });
        var mx = nice(Math.max.apply(null, all.concat([0]))), mn = Math.min.apply(null, all.concat([0])) < 0 ? -nice(-Math.min.apply(null, all)) : 0;
        var left = fs * 3, bottom = fs * 1.8, pw = w - left - 8, py = ph - bottom, n = Math.max(1, labels.length), horiz = c.type === "bar";
        var scale = function (v) { return (v - mn) / (mx - mn || 1); };
        for (var t = 0; t <= 4; t++) {
            var tv = mn + (mx - mn) * t / 4, lbl = Math.abs(tv) >= 1000 ? (tv / 1000).toFixed(tv % 1000 ? 1 : 0) + "k" : +tv.toFixed(2);
            if (horiz) { var gx = left + pw * t / 4; out += "<line x1='" + gx + "' y1='" + top + "' x2='" + gx + "' y2='" + (top + py) + "' stroke='currentColor' stroke-opacity='.15'/><text x='" + gx + "' y='" + (top + py + fs * 1.2) + "' text-anchor='middle' font-size='" + fs * .85 + "' fill='currentColor' fill-opacity='.75'>" + lbl + "</text>"; }
            else { var gy = top + py - py * t / 4; out += "<line x1='" + left + "' y1='" + gy + "' x2='" + (left + pw) + "' y2='" + gy + "' stroke='currentColor' stroke-opacity='.15'/><text x='" + (left - 6) + "' y='" + (gy + fs * .32) + "' text-anchor='end' font-size='" + fs * .85 + "' fill='currentColor' fill-opacity='.75'>" + lbl + "</text>"; }
        }
        var band = (horiz ? py : pw) / n;
        labels.forEach(function (l, i) {
            if (horiz) out += "<text x='" + (left - 6) + "' y='" + (top + band * (i + .5) + fs * .32) + "' text-anchor='end' font-size='" + fs * .85 + "' fill='currentColor'>" + esc(l) + "</text>";
            else out += "<text x='" + (left + band * (i + .5)) + "' y='" + (top + py + fs * 1.2) + "' text-anchor='middle' font-size='" + fs * .85 + "' fill='currentColor'>" + esc(l) + "</text>";
        });
        if (c.type === "line" || c.type === "area") {
            series.forEach(function (s, si) {
                var pts = s.values.map(function (v, i) { return [left + band * (i + .5), top + py - py * scale(+v || 0)]; });
                if (!pts.length) return;
                var d = pts.map(function (p, i) { return (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); }).join("");
                if (c.type === "area") out += "<path d='" + d + "L" + pts[pts.length - 1][0] + " " + (top + py - py * scale(0)) + "L" + pts[0][0] + " " + (top + py - py * scale(0)) + "Z' fill='" + pal[si % pal.length] + "' fill-opacity='.35'/>";
                out += "<path d='" + d + "' fill='none' stroke='" + pal[si % pal.length] + "' stroke-width='3' stroke-linejoin='round'/>";
                pts.forEach(function (p) { out += "<circle cx='" + p[0] + "' cy='" + p[1] + "' r='4' fill='" + pal[si % pal.length] + "'/>"; });
            });
        } else {
            var k = Math.max(1, series.length), bw = band * .72 / k;
            series.forEach(function (s, si) {
                s.values.forEach(function (v, i) {
                    v = +v || 0;
                    var lo = Math.min(scale(v), scale(0)), hi = Math.max(scale(v), scale(0));
                    if (horiz) out += "<rect x='" + (left + pw * lo) + "' y='" + (top + band * i + band * .14 + bw * si) + "' width='" + Math.max(1, pw * (hi - lo)) + "' height='" + bw * .92 + "' rx='3' fill='" + pal[si % pal.length] + "'/>";
                    else out += "<rect x='" + (left + band * i + band * .14 + bw * si) + "' y='" + (top + py - py * hi) + "' width='" + bw * .92 + "' height='" + Math.max(1, py * (hi - lo)) + "' rx='3' fill='" + pal[si % pal.length] + "'/>";
                });
            });
        }
        return out + "</svg>";
    };

    // ------------------------------------------------------------ stage and rail
    var stage = document.getElementById("stage"), rail = document.getElementById("rail"), area = document.getElementById("stageArea"), notes = document.getElementById("notes");
    SL.stage = stage; SL.rail = rail;
    SL.slideEl = function () { return stage.querySelector(".sl-slide"); };
    SL.boxEl = function (i) { return stage.querySelector('.sl-box[data-i="' + i + '"]'); };

    SL.drawStage = function () {
        var s = SL.slide();
        editing = -1;
        stage.innerHTML = SL.slideHtml(s, "edit", SL.cur + 1) + "<div class='sl-overlay' id='overlay'></div>";
        stage.style.width = SL.W() + "px";
        SL.sel = SL.sel.filter(function (i) { return i < s.boxes.length; });
        paintSel();
        if (document.activeElement !== notes) notes.innerText = s.notes || "";
        notes.classList.toggle("empty", !s.notes);
        document.getElementById("slideNo").textContent = SL.cur + 1;
        document.getElementById("slideCount").textContent = deck.slides.length;
        document.getElementById("themeName").textContent = SL.theme().name;
        if (SL.onStage) SL.onStage();
        fit();
    };
    function thumb(s, i) {
        var sec = s.section ? "<div class='sl-sec' data-sec='" + i + "'><i class='fa fa-caret-down'></i> " + esc(s.section) + "</div>" : "";
        var anim = s.boxes.some(function (b) { return b.anim; }) || (s.transition && s.transition.type && s.transition.type !== "none") ? "<i class='fa fa-star-o sl-thumb-fx' title='Has a transition or animation'></i>" : "";
        return sec + "<div class='sl-thumb" + (i === SL.cur ? " on" : "") + (s.hidden ? " hid" : "") + "' data-s='" + i + "' draggable='true'><span class='sl-thumb-no'>" + (i + 1) + anim +
            (s.comments.length ? "<i class='fa fa-comment sl-thumb-c'></i>" : "") + "</span><div class='sl-thumb-box' style='aspect-ratio:" + SL.W() + "/" + H + "'>" + SL.slideHtml(s, "thumb", i + 1) + "</div></div>";
    }
    function scaleThumbs(root) {
        root.querySelectorAll(".sl-thumb-box").forEach(function (b) { var sl = b.firstElementChild; if (sl) sl.style.transform = "scale(" + (b.clientWidth / SL.W()) + ")"; });
    }
    SL.scaleThumbs = scaleThumbs;
    SL.drawRail = function () {
        rail.innerHTML = deck.slides.map(thumb).join("");
        scaleThumbs(rail);
        var on = rail.querySelector(".sl-thumb.on"); if (on && on.scrollIntoViewIfNeeded) on.scrollIntoViewIfNeeded(false);
        if (SL.onRail) SL.onRail();
    };
    SL.drawThumb = function (i) {
        i = i == null ? SL.cur : i;
        var t = rail.querySelector('.sl-thumb[data-s="' + i + '"]'); if (!t) { SL.drawRail(); return; }
        var box = t.querySelector(".sl-thumb-box"); box.innerHTML = SL.slideHtml(deck.slides[i], "thumb", i + 1); scaleThumbs(t);
        if (SL.onRail) SL.onRail(true);
    };
    SL.draw = function () { SL.drawStage(); SL.drawRail(); };

    // the stage keeps its pixel size and is scaled to fit; zooming past "fit" scrolls
    SL.userZoom = 1;
    var scale = 1;
    function fit() {
        if (!area.clientWidth) return;
        var W = SL.W(), s = Math.min((area.clientWidth - 48) / W, (area.clientHeight - 40) / H);
        scale = Math.max(.15, s * SL.userZoom);
        stage.style.transform = "scale(" + scale + ")";
        stage.style.left = Math.max(24, (area.clientWidth - W * scale) / 2) + "px";
        stage.style.top = Math.max(20, (area.clientHeight - H * scale) / 2) + "px";
        var pad = document.getElementById("stagePad");
        if (!pad) { pad = document.createElement("div"); pad.id = "stagePad"; pad.className = "sl-pad"; area.appendChild(pad); }
        pad.style.width = (W * scale + 48) + "px"; pad.style.height = (H * scale + 40) + "px";
        if (SL.onFit) SL.onFit(scale);
    }
    SL.fit = fit;
    SL.scale = function () { return scale; };
    window.addEventListener("resize", function () { fit(); scaleThumbs(rail); if (SL.onResize) SL.onResize(); });
    VK.onZoom = function (z) { SL.userZoom = z / 100; fit(); };

    // ------------------------------------------------------------ undo, saving
    var undo = [], redo = [];
    function state() { return JSON.stringify({ theme: deck.theme, variant: deck.variant, size: deck.size, footer: deck.footer, loop: deck.loop, slides: deck.slides }); }
    function restore(json) {
        var o = JSON.parse(json);
        deck.theme = o.theme; deck.variant = o.variant; deck.size = o.size; deck.footer = o.footer; deck.loop = o.loop; deck.slides = o.slides;
        SL.cur = Math.min(SL.cur, deck.slides.length - 1); SL.sel = [];
    }
    /** Call before a change: keeps the deck as it was for Undo. */
    SL.mark = function (snap) { undo.push(snap || state()); if (undo.length > 80) undo.shift(); redo = []; };
    SL.state = state;
    SL.undo = function () { SL.stopEdit(true); if (!undo.length) { VK.toast("Nothing to undo."); return; } redo.push(state()); restore(undo.pop()); SL.draw(); SL.changed(); if (SL.onSelect) SL.onSelect(); };
    SL.redo = function () { SL.stopEdit(true); if (!redo.length) return; undo.push(state()); restore(redo.pop()); SL.draw(); SL.changed(); if (SL.onSelect) SL.onSelect(); };
    var lastSnap = 0;
    SL.snapshot = function (force) {
        var now = Date.now();
        if (!force && now - lastSnap < 600000) return;
        lastSnap = now;
        deck.versions.unshift({ at: new Date().toISOString(), by: VK.me || "", slides: JSON.stringify(deck.slides) });
        if (deck.versions.length > 15) deck.versions.length = 15;
    };
    SL.content = function () { SL.sync(); return JSON.stringify(deck); };
    SL.changed = function () { if (!lastSnap) lastSnap = Date.now(); SL.snapshot(false); VK.changed(SL.content); };
    /** After a change to the current slide: redraw it and its thumbnail, and save. */
    SL.commit = function () {
        var sel = SL.sel.slice();
        SL.drawStage(); SL.select(sel.filter(function (i) { return i < SL.slide().boxes.length; })); SL.drawThumb(); SL.changed();
    };
    VK.getContent = function () { return SL.content(); };

    // ------------------------------------------------------------ selection
    function paintSel() {
        stage.querySelectorAll(".sl-box").forEach(function (el) {
            var i = +el.getAttribute("data-i"), on = SL.sel.indexOf(i) >= 0;
            el.classList.toggle("on", on);
            var hs = el.querySelector(".sl-handles");
            if (on && !hs) { hs = document.createElement("div"); hs.className = "sl-handles"; hs.innerHTML = "<i class='sl-h nw'></i><i class='sl-h n'></i><i class='sl-h ne'></i><i class='sl-h e'></i><i class='sl-h se'></i><i class='sl-h s'></i><i class='sl-h sw'></i><i class='sl-h w'></i><i class='sl-rot' title='Turn'><i class='fa fa-repeat'></i></i>"; el.appendChild(hs); }
            if (!on && hs) hs.remove();
        });
    }
    SL.select = function (list) {
        SL.sel = (list || []).slice();
        paintSel();
        if (SL.onSelect) SL.onSelect();
    };

    // ------------------------------------------------------------ typing in a box
    var editing = -1, editSnap = null, editHtml = "";
    SL.editing = function () { return editing; };
    SL.editEl = function () { var el = SL.boxEl(editing); return el && el.querySelector(".sl-txt"); };
    function cleanHtml(t) {
        var html = t.innerHTML.replace(/​/g, "");
        if (!t.textContent.replace(/​/g, "").trim() && !t.querySelector("img,table,hr")) html = "";
        return html;
    }
    /** Copies what's typed on the stage back into the deck. */
    SL.sync = function () {
        if (editing < 0) return;
        var t = SL.editEl(), b = SL.slide().boxes[editing]; if (!t || !b) return;
        b.html = cleanHtml(t);
    };
    SL.startEdit = function (i, cx, cy, selectAll) {
        var b = SL.slide().boxes[i], el = SL.boxEl(i);
        if (!b || !el) return false;
        if (b.kind === "image" && !b.src) { SL.select([i]); VK.handlers.addImage("fill"); return false; }
        var t = el.querySelector(".sl-txt"); if (!t) return false;
        if (editing >= 0 && editing !== i) SL.stopEdit();
        SL.select([i]);
        editing = i; editSnap = state(); editHtml = b.html;
        el.classList.add("editing");
        t.contentEditable = "true"; t.spellcheck = !!SL.spell;
        if (!b.html && /^body/.test(b.role || "")) t.innerHTML = "<ul><li><br></li></ul>";
        t.focus();
        var sel = window.getSelection(), r = null;
        if (!selectAll && cx != null && document.caretRangeFromPoint) { r = document.caretRangeFromPoint(cx, cy); if (r && !t.contains(r.startContainer)) r = null; }
        if (!r) { r = document.createRange(); r.selectNodeContents(t.querySelector("li") || t); if (!selectAll) r.collapse(false); }
        sel.removeAllRanges(); sel.addRange(r);
        if (SL.onSelect) SL.onSelect();
        return true;
    };
    SL.stopEdit = function (quiet) {
        if (editing < 0) return;
        var i = editing, el = SL.boxEl(i), b = SL.slide().boxes[i];
        SL.sync();
        editing = -1;
        if (el) { el.classList.remove("editing"); var t = el.querySelector(".sl-txt"); if (t) { t.contentEditable = "false"; t.innerHTML = b ? b.html : t.innerHTML; } }
        var ws = window.getSelection(); if (ws.rangeCount && el && el.contains(ws.anchorNode)) ws.removeAllRanges();
        if (!b) return;
        if (b.html !== editHtml) {
            SL.mark(editSnap);
            // an empty plain text box goes away, as in other slide apps
            if (!b.html && b.kind === "text" && !b.role) { SL.slide().boxes.splice(i, 1); SL.sel = []; SL.drawStage(); }
            SL.drawThumb(); SL.changed();
        }
        if (!quiet && SL.onSelect) SL.onSelect();
    };
    stage.addEventListener("input", function (e) {
        if (editing < 0) return;
        var t = SL.editEl();
        if (t && t.contains(e.target)) { SL.sync(); thumbSoon(); VK.changed(SL.content); }
    });
    var thumbTimer;
    function thumbSoon() { clearTimeout(thumbTimer); thumbTimer = setTimeout(function () { SL.drawThumb(); }, 350); }
    // paste into a box as plain text, so other apps' styles don't come along
    stage.addEventListener("paste", function (e) {
        if (editing < 0) return;
        var cd = e.clipboardData; if (!cd) return;
        var img = Array.prototype.filter.call(cd.items || [], function (it) { return /^image\//.test(it.type); })[0];
        if (img) { e.preventDefault(); e.stopPropagation(); SL.stopEdit(); SL.addImageFile(img.getAsFile()); return; }
        var text = cd.getData("text/plain"); if (text == null) return;
        e.preventDefault(); e.stopPropagation(); document.execCommand("insertText", false, text);
    });

    // ------------------------------------------------------------ mouse on the stage: select, move, resize, turn
    var drag = null, guides = [];
    function pct(e) { var r = SL.slideEl().getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * 100, y: (e.clientY - r.top) / r.height * 100 }; }
    SL.pct = pct;
    function clearGuides() { guides.forEach(function (g) { g.remove(); }); guides = []; }
    function guide(axis, v) {
        var g = document.createElement("div"); g.className = "sl-guide " + axis; g.style[axis === "v" ? "left" : "top"] = v + "%";
        SL.slideEl().appendChild(g); guides.push(g);
    }
    function bounds(list) {
        var x1 = 1e9, y1 = 1e9, x2 = -1e9, y2 = -1e9;
        list.forEach(function (b) { x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y); x2 = Math.max(x2, b.x + b.w); y2 = Math.max(y2, b.y + b.h); });
        return { x1: x1, y1: y1, x2: x2, y2: y2 };
    }
    SL.bounds = bounds;
    stage.addEventListener("mousedown", function (e) {
        if (e.button !== 0 || (SL.penOn && SL.penOn())) return;
        if (e.target.closest(".sl-cmark")) return;
        var el = e.target.closest(".sl-box"), s = SL.slide();
        if (el && editing === +el.getAttribute("data-i") && e.target.closest(".sl-txt")) return;      // typing: the browser places the caret
        e.preventDefault();
        if (document.activeElement && document.activeElement !== document.body && !stage.contains(document.activeElement)) document.activeElement.blur();
        var p = pct(e);
        if (el && (e.target.classList.contains("sl-h") || e.target.closest(".sl-rot"))) {
            var bi = +el.getAttribute("data-i"), b = s.boxes[bi];
            SL.stopEdit(true);
            if (e.target.closest(".sl-rot")) { var r = el.getBoundingClientRect(); drag = { mode: "rot", b: b, cx: r.left + r.width / 2, cy: r.top + r.height / 2, snap: state() }; }
            else drag = { mode: "size", dir: e.target.className.replace("sl-h ", ""), b: b, start: p, o: { x: b.x, y: b.y, w: b.w, h: b.h }, snap: state(), keep: b.kind === "image" || b.kind === "icon" };
            return;
        }
        if (!el) {
            SL.stopEdit();
            if (!e.shiftKey) SL.select([]);
            drag = { mode: "band", start: p, base: e.shiftKey ? SL.sel.slice() : [] };
            return;
        }
        var i = +el.getAttribute("data-i"), was = SL.sel.indexOf(i) >= 0 && SL.sel.length === 1;
        if (editing >= 0 && editing !== i) SL.stopEdit();
        if (SL.painter && SL.painter(i)) return;
        if (e.shiftKey || e.ctrlKey || e.metaKey) {
            var l = SL.sel.slice(), k = l.indexOf(i);
            if (k >= 0) l.splice(k, 1); else l.push(i);
            SL.select(l); return;
        }
        if (SL.sel.indexOf(i) < 0) SL.select([i]);
        var list = SL.sel.map(function (j) { return s.boxes[j]; });
        drag = { mode: "move", list: list, o: list.map(function (b) { return { x: b.x, y: b.y }; }), start: p, was: was, i: i, cx: e.clientX, cy: e.clientY, snap: state() };
    });
    document.addEventListener("mousemove", function (e) {
        if (!drag) return;
        var p = pct(e), s = SL.slide(), W = SL.W(), th = 7 / scale;
        if (drag.mode === "move") {
            var dx = p.x - drag.start.x, dy = p.y - drag.start.y;
            if (!drag.moved && Math.abs(e.clientX - drag.cx) + Math.abs(e.clientY - drag.cy) < 4) return;
            if (!drag.moved) { SL.stopEdit(true); drag.moved = true; }
            if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
            drag.list.forEach(function (b, k) { b.x = drag.o[k].x + dx; b.y = drag.o[k].y + dy; });
            clearGuides();
            if (!e.altKey) {
                // smart guides: line up with the slide's middle and edges, and with the other boxes
                var bb = bounds(drag.list), xs = [0, 50, 100], ys = [0, 50, 100];
                s.boxes.forEach(function (o) { if (drag.list.indexOf(o) >= 0) return; xs.push(o.x, o.x + o.w / 2, o.x + o.w); ys.push(o.y, o.y + o.h / 2, o.y + o.h); });
                var tx = th / W * 100, ty = th / H * 100, best = null, bestY = null;
                [bb.x1, (bb.x1 + bb.x2) / 2, bb.x2].forEach(function (v) { xs.forEach(function (t) { var d = t - v; if (Math.abs(d) < tx && (!best || Math.abs(d) < Math.abs(best.d))) best = { d: d, t: t }; }); });
                [bb.y1, (bb.y1 + bb.y2) / 2, bb.y2].forEach(function (v) { ys.forEach(function (t) { var d = t - v; if (Math.abs(d) < ty && (!bestY || Math.abs(d) < Math.abs(bestY.d))) bestY = { d: d, t: t }; }); });
                if (best) { drag.list.forEach(function (b) { b.x += best.d; }); guide("v", best.t); }
                if (bestY) { drag.list.forEach(function (b) { b.y += bestY.d; }); guide("h", bestY.t); }
            }
            drag.list.forEach(function (b) { var el = stage.querySelector('.sl-box[data-id="' + b.id + '"]'); if (el) { el.style.left = b.x + "%"; el.style.top = b.y + "%"; } });
            info("x " + Math.round(drag.list[0].x) + "%, y " + Math.round(drag.list[0].y) + "%");
        } else if (drag.mode === "size") {
            var b = drag.b, o = drag.o, d = drag.dir, ddx = p.x - drag.start.x, ddy = p.y - drag.start.y;
            var x = o.x, y = o.y, w = o.w, h = o.h;
            if (d.indexOf("e") >= 0) w = o.w + ddx;
            if (d.indexOf("s") >= 0) h = o.h + ddy;
            if (d.indexOf("w") >= 0) { w = o.w - ddx; x = o.x + ddx; }
            if (d.indexOf("n") >= 0) { h = o.h - ddy; y = o.y + ddy; }
            if ((drag.keep || e.shiftKey) && d.length === 2) {
                var nh = w * (o.h / o.w);
                if (d.indexOf("n") >= 0) y = o.y + o.h - nh;
                h = nh;
            }
            var minW = 100 * 8 / W, minH = 100 * 6 / H;
            if (w < minW) { if (d.indexOf("w") >= 0) x -= minW - w; w = minW; }
            if (h < minH) { if (d.indexOf("n") >= 0) y -= minH - h; h = minH; }
            b.x = x; b.y = y; b.w = w; b.h = h;
            var el2 = stage.querySelector('.sl-box[data-id="' + b.id + '"]');
            if (el2) { el2.style.left = x + "%"; el2.style.top = y + "%"; el2.style.width = w + "%"; el2.style.height = h + "%"; }
            drag.moved = true;
            info("w " + Math.round(w) + "%, h " + Math.round(h) + "%");
        } else if (drag.mode === "rot") {
            var a = Math.atan2(e.clientY - drag.cy, e.clientX - drag.cx) * 180 / Math.PI + 90;
            if (e.shiftKey) a = Math.round(a / 15) * 15;
            a = Math.round(((a % 360) + 360) % 360); if (a > 180) a -= 360;
            if (Math.abs(a) < 3) a = 0;
            drag.b.rot = a; drag.moved = true;
            var el3 = stage.querySelector('.sl-box[data-id="' + drag.b.id + '"]'); if (el3) el3.style.transform = a ? "rotate(" + a + "deg)" : "";
            info(a + "°");
        } else if (drag.mode === "band") {
            var x1 = Math.min(p.x, drag.start.x), y1 = Math.min(p.y, drag.start.y), x2 = Math.max(p.x, drag.start.x), y2 = Math.max(p.y, drag.start.y);
            var band = document.getElementById("slBand");
            if (!band) { band = document.createElement("div"); band.id = "slBand"; band.className = "sl-band"; SL.slideEl().appendChild(band); }
            band.style.left = x1 + "%"; band.style.top = y1 + "%"; band.style.width = (x2 - x1) + "%"; band.style.height = (y2 - y1) + "%";
            var l = drag.base.slice();
            s.boxes.forEach(function (b, i) { if (b.x < x2 && b.x + b.w > x1 && b.y < y2 && b.y + b.h > y1 && l.indexOf(i) < 0) l.push(i); });
            SL.sel = l; paintSel();
        }
    });
    document.addEventListener("mouseup", function (e) {
        if (!drag) return;
        var d = drag; drag = null; clearGuides(); info();
        var band = document.getElementById("slBand"); if (band) { band.remove(); if (SL.onSelect) SL.onSelect(); }
        if (d.mode === "move" && !d.moved) {
            var b = SL.slide().boxes[d.i];
            // a second click on a selected box, or a click on an empty placeholder, starts typing
            if (b && (d.was || (b.role && !b.html && b.kind === "text"))) SL.startEdit(d.i, e.clientX, e.clientY);
            return;
        }
        if (d.moved) { SL.mark(d.snap); SL.commit(); }
    });
    stage.addEventListener("dblclick", function (e) {
        var el = e.target.closest(".sl-box"); if (!el) return;
        var i = +el.getAttribute("data-i"), b = SL.slide().boxes[i];
        if (b.kind === "chart") { SL.select([i]); VK.handlers.chartEdit(); return; }
        if (b.kind === "image") { SL.select([i]); VK.handlers.addImage("fill"); return; }
        if (b.kind === "video") { SL.select([i]); VK.handlers.addVideo("edit"); return; }
        if (editing !== i) SL.startEdit(i, e.clientX, e.clientY);
    });
    function info(t) { var el = document.getElementById("selInfo"); if (el) el.textContent = t || SL.selText(); }
    SL.info = info;
    SL.selText = function () {
        if (!SL.sel.length) return "";
        if (SL.sel.length > 1) return SL.sel.length + " boxes";
        var b = SL.box(); if (!b) return "";
        var n = b.role ? { title: "Title", subtitle: "Subtitle", body: "Text", body2: "Text", caption: "Heading", caption2: "Heading", picture: "Picture" }[b.role] :
            { text: "Text box", shape: (SL.SHAPES[b.shape] || {}).name || "Shape", image: "Picture", table: "Table", chart: "Chart", icon: "Icon", video: "Video", audio: "Sound" }[b.kind];
        return n || "Box";
    };

    // ------------------------------------------------------------ rail: pick, drag to reorder
    SL.go = function (i) {
        if (i < 0 || i >= deck.slides.length) return;
        SL.stopEdit(); SL.cur = i; SL.sel = [];
        SL.drawStage();
        rail.querySelectorAll(".sl-thumb").forEach(function (t) { t.classList.toggle("on", +t.getAttribute("data-s") === i); });
        var on = rail.querySelector(".sl-thumb.on"); if (on && on.scrollIntoViewIfNeeded) on.scrollIntoViewIfNeeded(false);
        if (SL.onSelect) SL.onSelect();
        if (SL.onGo) SL.onGo();
    };
    rail.addEventListener("click", function (e) { var t = e.target.closest("[data-s]"); if (t) { SL.go(+t.getAttribute("data-s")); rail.focus(); } });
    var dragFrom = -1;
    rail.addEventListener("dragstart", function (e) { var t = e.target.closest("[data-s]"); if (!t) return; dragFrom = +t.getAttribute("data-s"); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", "slide"); } catch (x) { } });
    rail.addEventListener("dragover", function (e) {
        if (dragFrom < 0) return; e.preventDefault();
        var t = e.target.closest("[data-s]"); rail.querySelectorAll(".drop-before,.drop-after").forEach(function (x) { x.classList.remove("drop-before", "drop-after"); });
        if (t) { var r = t.getBoundingClientRect(); t.classList.add(e.clientY < r.top + r.height / 2 ? "drop-before" : "drop-after"); }
    });
    rail.addEventListener("drop", function (e) {
        e.preventDefault();
        var t = rail.querySelector(".drop-before,.drop-after"); if (!t || dragFrom < 0) { dragFrom = -1; return; }
        var to = +t.getAttribute("data-s") + (t.classList.contains("drop-after") ? 1 : 0);
        SL.moveSlide(dragFrom, to); dragFrom = -1;
    });
    rail.addEventListener("dragend", function () { dragFrom = -1; rail.querySelectorAll(".drop-before,.drop-after").forEach(function (x) { x.classList.remove("drop-before", "drop-after"); }); });
    SL.moveSlide = function (from, to) {
        if (to > from) to--;
        if (to === from || to < 0 || to >= deck.slides.length) return;
        SL.mark(); var s = deck.slides.splice(from, 1)[0]; deck.slides.splice(to, 0, s); SL.cur = to; SL.draw(); SL.changed();
    };

    // notes under the slide
    var notesSnap = null;
    notes.addEventListener("focus", function () { SL.stopEdit(); notes.classList.remove("empty"); notesSnap = state(); });
    notes.addEventListener("input", function () { SL.slide().notes = notes.innerText.replace(/\n$/, ""); VK.changed(SL.content); });
    notes.addEventListener("blur", function () { notes.classList.toggle("empty", !SL.slide().notes); if (notesSnap && notesSnap !== state()) SL.mark(notesSnap); notesSnap = null; });
    notes.addEventListener("paste", function (e) { var t = e.clipboardData && e.clipboardData.getData("text/plain"); if (t != null) { e.preventDefault(); e.stopPropagation(); document.execCommand("insertText", false, t); } });
    var grip = document.getElementById("notesGrip"), nb = document.getElementById("notesBox");
    grip.addEventListener("mousedown", function (e) {
        e.preventDefault(); var y0 = e.clientY, h0 = nb.offsetHeight;
        function mv(ev) { nb.style.height = Math.max(44, Math.min(window.innerHeight * .6, h0 - (ev.clientY - y0))) + "px"; fit(); }
        function up() { document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up); }
        document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up);
    });

    // ------------------------------------------------------------ clipboard for boxes and slides
    var clip = null;
    function plain(html) { var d = document.createElement("div"); d.innerHTML = html; return d.innerText; }
    SL.copy = function (cut) {
        if (railFocused()) {
            clip = { kind: "slides", data: JSON.stringify([SL.slide()]) };
            if (cut) VK.handlers.deleteSlide(); else VK.toast("Slide copied. Paste with Ctrl+V.");
            return;
        }
        var list = SL.selBoxes(); if (!list.length) return;
        clip = { kind: "boxes", data: JSON.stringify(list), n: 0 };
        try { navigator.clipboard.writeText(list.map(function (b) { return plain(b.html); }).join("\n")); } catch (e) { }
        if (cut) SL.deleteBoxes();
    };
    SL.paste = function () {
        if (!clip) return false;
        if (clip.kind === "slides") {
            SL.mark(); var add = JSON.parse(clip.data).map(function (s) { s.id = null; s.boxes.forEach(function (b) { b.id = null; }); return norm1(s); });
            deck.slides.splice.apply(deck.slides, [SL.cur + 1, 0].concat(add)); SL.cur++; SL.draw(); SL.changed(); return true;
        }
        SL.mark(); clip.n++;
        var s = SL.slide(), start = s.boxes.length, list = JSON.parse(clip.data);
        list.forEach(function (b) { b.id = SL.uid(); b.x += 2 * clip.n; b.y += 2 * clip.n; delete b.anim; s.boxes.push(b); });
        SL.sel = list.map(function (b, k) { return start + k; });
        SL.commit(); return true;
    };
    SL.hasClip = function () { return !!clip; };
    SL.deleteBoxes = function () {
        if (!SL.sel.length) return;
        SL.mark(); var s = SL.slide(), del = SL.sel.slice().sort(function (a, b) { return b - a; });
        del.forEach(function (i) { s.boxes.splice(i, 1); });
        SL.sel = []; SL.commit();
    };
    function railFocused() { var a = document.activeElement; return a === rail || !!(a && a.closest && a.closest("#sorter")); }
    SL.railFocused = railFocused;
    document.addEventListener("paste", function (e) {
        if (editing >= 0 || isTyping()) return;
        var cd = e.clipboardData; if (!cd) return;
        var img = Array.prototype.filter.call(cd.items || [], function (it) { return /^image\//.test(it.type); })[0];
        if (img) { e.preventDefault(); SL.addImageFile(img.getAsFile()); return; }
        var text = cd.getData("text/plain");
        if (clip && clip.kind === "slides" && railFocused()) { e.preventDefault(); SL.paste(); return; }
        if (clip && clip.kind === "boxes") {
            var mine = JSON.parse(clip.data).map(function (b) { return plain(b.html); }).join("\n");
            if (!text || text.replace(/\s+/g, "") === mine.replace(/\s+/g, "")) { e.preventDefault(); SL.paste(); return; }
        }
        if (text) { e.preventDefault(); SL.addBox({ kind: "text", x: 20, y: 38, w: 60, h: 18, html: esc(text).replace(/\n/g, "<br>"), fontSize: 24 }); }
    });

    /** Adds a box to this slide and selects it. */
    SL.addBox = function (b, noSelect) {
        SL.stopEdit(); SL.mark();
        b.id = SL.uid(); b.kind = b.kind || "text"; b.html = b.html || ""; b.fontSize = b.fontSize || 24; b.rot = b.rot || 0; if (b.opacity == null) b.opacity = 1;
        SL.slide().boxes.push(b);
        var i = SL.slide().boxes.length - 1;
        SL.sel = noSelect ? [] : [i]; SL.commit();
        return i;
    };
    SL.readImage = function (file, done) {
        var r = new FileReader();
        r.onload = function () {
            var img = new Image();
            img.onload = function () {
                // big photos are made smaller so the file stays light
                var max = 1600, w = img.naturalWidth, h = img.naturalHeight, src = r.result;
                if ((w > max || h > max || file.size > 900000) && !/svg|gif/.test(file.type)) {
                    var k = Math.min(1, max / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
                    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); src = c.toDataURL(/png/.test(file.type) ? "image/png" : "image/jpeg", .85); w = c.width; h = c.height;
                }
                done(src, w, h);
            };
            img.src = r.result;
        };
        r.readAsDataURL(file);
    };
    SL.addImageFile = function (file, intoIndex) {
        if (!file || !/^image\//.test(file.type)) return;
        SL.readImage(file, function (src, w, h) {
            var s = SL.slide(), W = SL.W(), b = intoIndex != null ? s.boxes[intoIndex] : null, alt = file.name ? file.name.replace(/\.[a-z0-9]+$/i, "") : "Picture";
            if (b) {
                SL.mark(); b.src = src; b.alt = b.alt || alt;
                var k2 = Math.min(b.w / 100 * W / w, b.h / 100 * H / h), nw = w * k2 / W * 100, nh = h * k2 / H * 100;
                b.x += (b.w - nw) / 2; b.y += (b.h - nh) / 2; b.w = nw; b.h = nh; SL.sel = [intoIndex]; SL.commit(); return;
            }
            var bw = Math.min(60, w / W * 100), bh = bw * (h / w) * (W / H);
            if (bh > 76) { bh = 76; bw = bh * (w / h) * (H / W); }
            SL.addBox({ kind: "image", src: src, alt: alt, x: (100 - bw) / 2, y: (100 - bh) / 2, w: bw, h: bh });
        });
    };

    // ------------------------------------------------------------ keyboard
    function isTyping() { var a = document.activeElement; return !!(a && (a.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(a.tagName))) || !!document.querySelector("dialog[open]"); }
    SL.isTyping = isTyping;
    var nudging = 0;
    document.addEventListener("keydown", function (e) {
        if (SL.showing && SL.showing()) return;
        var k = e.key, ctrl = e.ctrlKey || e.metaKey, kk = (k || "").toLowerCase();
        if (ctrl && kk === "s") { e.preventDefault(); VK.handlers.fileSave(); return; }
        if (k === "F5") { e.preventDefault(); VK.handlers.present(e.shiftKey ? "current" : "start"); return; }
        if (document.querySelector("dialog[open]")) return;
        if (ctrl && kk === "m") { e.preventDefault(); VK.handlers.newSlide("content"); return; }
        if (editing >= 0) {
            if (k === "Escape") { e.preventDefault(); SL.stopEdit(); return; }
            if (ctrl && (k === "]" || k === "[")) { e.preventDefault(); VK.handlers[k === "]" ? "growFont" : "shrinkFont"](); return; }
            if (ctrl && /^[lerj]$/.test(kk) && !e.shiftKey) { e.preventDefault(); VK.handlers.align({ l: "left", e: "center", r: "right", j: "justify" }[kk]); return; }
            if (ctrl && kk === "k") { e.preventDefault(); VK.handlers.link(); return; }
            if (k === "Tab") {
                var an = window.getSelection().anchorNode, li = an && (an.nodeType === 1 ? an : an.parentElement).closest("li");
                if (li) { e.preventDefault(); document.execCommand(e.shiftKey ? "outdent" : "indent"); }
                else if (SL.box(editing) && SL.box(editing).kind === "table") { e.preventDefault(); if (SL.tableTab) SL.tableTab(e.shiftKey); }
            }
            return;
        }
        if (isTyping()) return;
        if (ctrl && kk === "z") { e.preventDefault(); if (e.shiftKey) SL.redo(); else SL.undo(); return; }
        if (ctrl && kk === "y") { e.preventDefault(); SL.redo(); return; }
        if (ctrl && kk === "c") { e.preventDefault(); SL.copy(false); return; }
        if (ctrl && kk === "x") { e.preventDefault(); SL.copy(true); return; }
        if (ctrl && kk === "d") { e.preventDefault(); VK.handlers[SL.sel.length && !railFocused() ? "duplicateBoxes" : "duplicate"](); return; }
        if (ctrl && kk === "a") { e.preventDefault(); VK.handlers.selectAll(); return; }
        if (ctrl && kk === "f") { e.preventDefault(); VK.handlers.find(); return; }
        if (ctrl && kk === "h") { e.preventDefault(); VK.handlers.replace(); return; }
        if (ctrl && kk === "k") { e.preventDefault(); VK.handlers.link(); return; }
        if (ctrl && kk === "b") { e.preventDefault(); VK.handlers.bold(); return; }
        if (ctrl && kk === "i") { e.preventDefault(); VK.handlers.italic(); return; }
        if (ctrl && kk === "u") { e.preventDefault(); VK.handlers.underline(); return; }
        if (ctrl && (k === "]" || k === "[")) { e.preventDefault(); VK.handlers[k === "]" ? "growFont" : "shrinkFont"](); return; }
        if (railFocused()) {
            if (k === "Delete" || k === "Backspace") { e.preventDefault(); VK.handlers.deleteSlide(); return; }
            if (k === "ArrowDown" || k === "ArrowRight") { e.preventDefault(); if (e.altKey || (ctrl && e.shiftKey)) VK.handlers.moveSlideBy(1); else SL.go(SL.cur + 1); return; }
            if (k === "ArrowUp" || k === "ArrowLeft") { e.preventDefault(); if (e.altKey || (ctrl && e.shiftKey)) VK.handlers.moveSlideBy(-1); else SL.go(SL.cur - 1); return; }
            if (k === "Enter") { e.preventDefault(); VK.handlers.newSlide("content"); return; }
        }
        if (k === "PageDown") { e.preventDefault(); SL.go(SL.cur + 1); return; }
        if (k === "PageUp") { e.preventDefault(); SL.go(SL.cur - 1); return; }
        if (k === "Escape") { if (SL.sel.length) SL.select([]); return; }
        if (!SL.sel.length) return;
        if (k === "Delete" || k === "Backspace") { e.preventDefault(); SL.deleteBoxes(); return; }
        if (k === "Enter" || k === "F2") { e.preventDefault(); SL.startEdit(SL.sel[0]); return; }
        if (k === "Tab") { e.preventDefault(); var n = SL.slide().boxes.length; if (n) SL.select([((SL.sel[0] + (e.shiftKey ? -1 : 1)) % n + n) % n]); return; }
        if (/^Arrow/.test(k)) {
            e.preventDefault();
            var step = e.shiftKey ? 2 : .5, dx = k === "ArrowLeft" ? -step : k === "ArrowRight" ? step : 0, dy = k === "ArrowUp" ? -step : k === "ArrowDown" ? step : 0;
            if (!nudging) SL.mark(); clearTimeout(nudging); nudging = setTimeout(function () { nudging = 0; }, 800);
            SL.selBoxes().forEach(function (b) { b.x += dx; b.y += dy; });
            SL.commit(); return;
        }
        // typing a letter on a selected box replaces its words, like other slide apps
        if (k.length === 1 && !ctrl && !e.altKey && SL.sel.length === 1) {
            var b = SL.box();
            if (b && /text|shape|table/.test(b.kind) && !(b.kind === "shape" && SL.SHAPES[b.shape] && SL.SHAPES[b.shape].line)) {
                e.preventDefault(); if (SL.startEdit(SL.sel[0], null, null, true)) document.execCommand("insertText", false, k);
            }
        }
    });

    // ------------------------------------------------------------ start
    SL.init = function () {
        SL.draw();
        document.querySelectorAll('.vk-appbar [data-cmd="present"]').forEach(function (b) { b.hidden = false; });
        if (SL.onInit) SL.onInit();
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fit(); scaleThumbs(rail); });
    };
})();
