/* Vishwaroopa Slides · Dictate (speech to text in the browser), Cameo (your camera live on a slide),
   stock images (our own illustrations, drawn here, free to use anywhere) and macros (record ribbon steps, play them back).
   Macros only replay ribbon commands; they never run code from a file. */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc, deck = function () { return SL.deck; };

    // ============================================================ Dictate
    var Rec = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null, dictLang = localStorage.getItem("vk-dictate-lang") || "en-IN", pill = null;
    var LANGS = [["en-IN", "English (India)"], ["en-US", "English (US)"], ["en-GB", "English (UK)"], ["hi-IN", "हिन्दी"], ["bn-IN", "বাংলা"], ["ta-IN", "தமிழ்"], ["te-IN", "తెలుగు"], ["mr-IN", "मराठी"], ["gu-IN", "ગુજરાતી"], ["kn-IN", "ಕನ್ನಡ"], ["ml-IN", "മലയാളം"], ["fr-FR", "Français"], ["de-DE", "Deutsch"], ["es-ES", "Español"]];
    SL.dictateLangs = LANGS;
    function target() {
        var i = SL.editing(); if (i >= 0) return true;
        var b = SL.box(); if (b && (b.kind === "text" || b.kind === "shape")) { SL.startEdit(SL.sel[0]); return true; }
        var k = SL.addBox({ kind: "text", x: 10, y: 30, w: 80, h: 30, html: "", fontSize: 28 }); SL.startEdit(k); return true;
    }
    function put(text) {
        if (SL.editing() < 0) target();
        var el = SL.boxEl(SL.editing()); if (!el) return;
        var t = el.querySelector("[contenteditable=true]") || el; t.focus();
        document.execCommand("insertText", false, text);
    }
    function stopDictate() { if (rec) { var r = rec; rec = null; try { r.stop(); } catch (e) { } } if (pill) { pill.remove(); pill = null; } SL.setOn("dictate", null, false); }
    on("dictate", function (lang) {
        VK.closeRibbonMenus();
        if (lang && lang !== "toggle") { dictLang = lang; localStorage.setItem("vk-dictate-lang", lang); if (!rec) return VK.handlers.dictate(); stopDictate(); return VK.handlers.dictate(); }
        if (rec) { stopDictate(); return; }
        Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!Rec) { VK.toast("Dictate needs Chrome or Edge (the browser turns speech into text).", "error"); return; }
        target();
        rec = new Rec(); rec.lang = dictLang; rec.continuous = true; rec.interimResults = true;
        var interim = null;
        rec.onresult = function (e) {
            var fin = "", tmp = "";
            for (var i = e.resultIndex; i < e.results.length; i++) { if (e.results[i].isFinal) fin += e.results[i][0].transcript; else tmp += e.results[i][0].transcript; }
            if (pill) pill.querySelector("small").textContent = tmp || "Listening…";
            if (fin) { fin = fin.replace(/\s+(full stop|period)\b/gi, ".").replace(/\s+comma\b/gi, ",").replace(/\s+question mark\b/gi, "?").replace(/\s*new line\b/gi, "\n"); put(fin.replace(/^\s*/, " ").replace(/^ /, SL.editing() >= 0 ? " " : "")); }
        };
        rec.onerror = function (e) { if (e.error === "not-allowed" || e.error === "service-not-allowed") VK.toast("Allow the microphone for this site to dictate.", "error"); else if (e.error !== "no-speech" && e.error !== "aborted") VK.toast("Dictate stopped: " + e.error, "error"); };
        rec.onend = function () { if (rec) { try { rec.start(); } catch (x) { stopDictate(); } } };
        try { rec.start(); } catch (x) { rec = null; VK.toast("The microphone couldn't start.", "error"); return; }
        SL.setOn("dictate", null, true);
        pill = document.createElement("div"); pill.className = "sl-dict-pill";
        pill.innerHTML = "<span class='sl-dict-dot'></span><b>Dictating · " + esc((LANGS.filter(function (l) { return l[0] === dictLang; })[0] || [0, dictLang])[1]) + "</b><small>Listening…</small><button type='button' data-cmd='dictate' title='Stop dictating'><i class='fa fa-stop'></i></button>";
        document.body.appendChild(pill);
        VK.toast("Speak now. Say \"full stop\", \"comma\" or \"new line\" for punctuation.");
    });

    // ============================================================ Cameo: the presenter's camera inside a slide
    var stream = null, streamUsers = 0, watch = 0;
    function cam() {
        if (stream) return Promise.resolve(stream);
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error("no camera"));
        return navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }).then(function (s) { stream = s; watchStop(); return s; });
    }
    function watchStop() {
        clearInterval(watch);
        watch = setInterval(function () { if (!document.querySelector(".sl-cameo video") && stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; clearInterval(watch); SL.setOn("cameoPreview", null, false); } }, 1500);
    }
    function attach(root) {
        var vids = root.querySelectorAll(".sl-cameo"); if (!vids.length) return;
        cam().then(function (s) {
            vids.forEach(function (c) { var v = c.querySelector("video"); if (!v) { v = document.createElement("video"); v.muted = true; v.playsInline = true; v.autoplay = true; c.insertBefore(v, c.firstChild); } v.srcObject = s; var p = v.play(); if (p && p.catch) p.catch(function () { }); c.classList.add("live"); });
        }).catch(function () { vids.forEach(function (c) { c.classList.add("nocam"); }); });
    }
    var SHAPES = { circle: "circle(50% at 50% 50%)", rounded: "inset(0 round 12%)", square: "none", hexagon: "polygon(25% 3%,75% 3%,100% 50%,75% 97%,25% 97%,0 50%)", diamond: "polygon(50% 0,100% 50%,50% 100%,0 50%)", blob: "polygon(30% 4%,70% 2%,96% 30%,98% 70%,72% 97%,28% 98%,3% 70%,4% 30%)" };
    SL.kinds.cameo = function (b, mode) {
        var c = b.cam || {}, clip = SHAPES[c.shape || "circle"] || "none";
        return "<div class='sl-cameo" + (c.mirror === false ? "" : " mirror") + (mode === "thumb" ? " thumb" : "") + "' style='clip-path:" + clip + ";-webkit-clip-path:" + clip + (c.border ? ";box-shadow:inset 0 0 0 " + (c.bw || 6) + "px " + esc(c.border) : "") + "'>" +
            "<span class='sl-cameo-ph'><i class='fa fa-video-camera'></i><small>" + (mode === "show" ? "Camera" : "Your camera shows here") + "</small></span></div>";
    };
    SL.ctxTabs = SL.ctxTabs || {}; SL.ctxTabs["camera-format"] = function (b) { return b.kind === "cameo"; };
    on("cameoAdd", function () { VK.closeRibbonMenus(); var h = 30 * SL.W() / SL.H; SL.addBox({ kind: "cameo", x: 66, y: 100 - h - 6, w: 30, h: h, fontSize: 16, cam: { shape: "circle", mirror: true, border: "#FFFFFF", bw: 6 }, alt: "Presenter camera" }); VK.toast("Your camera appears in this circle during the slide show. Use Camera Format › Preview to see it now."); });
    function eachCam(fn) { var l = SL.selBoxes().filter(function (b) { return b.kind === "cameo"; }); if (!l.length) { VK.toast("Select a camera box first."); return; } SL.mark(); l.forEach(function (b) { b.cam = b.cam || {}; fn(b.cam); }); SL.commit(); if (stream) attach(SL.stage); }
    on("cameoShape", function (k) { eachCam(function (c) { c.shape = k; }); });
    on("cameoMirror", function () { eachCam(function (c) { c.mirror = c.mirror === false; }); });
    on("cameoBorder", function (v) { eachCam(function (c) { c.border = v === "none" ? "" : v; }); });
    on("cameoBorderW", function (v) { eachCam(function (c) { c.bw = +v || 6; }); });
    on("cameoPreview", function () {
        if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; SL.stage.querySelectorAll(".sl-cameo video").forEach(function (v) { v.remove(); }); SL.stage.querySelectorAll(".sl-cameo").forEach(function (c) { c.classList.remove("live"); }); SL.setOn("cameoPreview", null, false); return; }
        attach(SL.stage); SL.setOn("cameoPreview", null, true);
    });
    // keep the preview after the stage redraws
    var draw0 = SL.drawStage; SL.drawStage = function () { var r = draw0.apply(this, arguments); if (stream && SL.stage) attach(SL.stage); return r; };
    SL.onShowEnter = (function (prev) {
        return function (idx, pos, mode) { if (prev) prev(idx, pos, mode); setTimeout(function () { var L = document.querySelector("#showStage .sl-layer:last-child"); if (L) attach(L); }, 200); };
    })(SL.onShowEnter);
    SL.exportKinds = SL.exportKinds || {};
    SL.exportKinds.cameo = function () { /* a live camera has no place in a .pptx file */ };

    // ============================================================ Stock images: our own illustrations
    function rng(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
    var PAL = [
        ["Dawn", "#FFB88C", "#DE6262", "#FFE29F", "#5B2A86"], ["Ocean", "#0EA5E9", "#1E3A8A", "#A5F3FC", "#082F49"], ["Forest", "#22C55E", "#14532D", "#BBF7D0", "#052E16"],
        ["Dusk", "#7C5CFF", "#C2410C", "#FDE68A", "#1E1B4B"], ["Mist", "#CBD5E1", "#64748B", "#F8FAFC", "#1E293B"], ["Saffron", "#F59E0B", "#B45309", "#FEF3C7", "#451A03"]
    ];
    var W = 1600, H = 900;
    function svg(body, defs) { return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 " + W + " " + H + "' preserveAspectRatio='xMidYMid slice'><defs>" + (defs || "") + "</defs>" + body + "</svg>"; }
    function lg(id, a, b, v) { return "<linearGradient id='" + id + "' x1='0' y1='0' x2='" + (v ? 0 : 1) + "' y2='" + (v ? 1 : 0) + "'><stop offset='0' stop-color='" + a + "'/><stop offset='1' stop-color='" + b + "'/></linearGradient>"; }
    function mix(a, b, t) { var p = function (c) { c = c.replace("#", ""); return [parseInt(c.substr(0, 2), 16), parseInt(c.substr(2, 2), 16), parseInt(c.substr(4, 2), 16)]; }, x = p(a), y = p(b); return "#" + x.map(function (v, i) { var n = Math.round(v + (y[i] - v) * t).toString(16); return n.length < 2 ? "0" + n : n; }).join(""); }
    var TPL = {
        waves: ["Abstract", "Flowing waves", "waves abstract lines background flow", function (p, r) {
            var b = ""; for (var k = 0; k < 6; k++) { var y = 380 + k * 90, a = 60 + r() * 60, f = .003 + r() * .002, ph = r() * 6, d = "M0 " + H; for (var x = 0; x <= W; x += 40) d += " L" + x + " " + (y + Math.sin(x * f + ph) * a).toFixed(1); d += " L" + W + " " + H + "Z"; b += "<path d='" + d + "' fill='" + mix(p[1], p[2], k / 6) + "' opacity='" + (.55 + k * .07).toFixed(2) + "'/>"; }
            return svg("<rect width='100%' height='100%' fill='url(#g)'/>" + b, lg("g", p[3], p[0], 1)); }],
        mountains: ["Nature", "Mountain range", "mountains nature landscape hills travel", function (p, r) {
            var b = "<circle cx='" + (300 + r() * 1000) + "' cy='260' r='110' fill='" + p[2] + "'/>"; for (var k = 0; k < 4; k++) { var d = "M0 " + H + " L0 " + (520 + k * 70); for (var x = 0; x <= W; x += 160) d += " L" + (x + r() * 80) + " " + (360 + k * 90 + r() * 160); d += " L" + W + " " + H + "Z"; b += "<path d='" + d + "' fill='" + mix(p[1], p[3], k / 4) + "'/>"; }
            return svg("<rect width='100%' height='100%' fill='url(#g)'/>" + b, lg("g", p[0], p[2], 1)); }],
        sea: ["Nature", "Sun over the sea", "sea ocean sunset sunrise water horizon calm", function (p, r) {
            var b = "<rect width='100%' height='560' fill='url(#g)'/><circle cx='800' cy='520' r='150' fill='" + p[2] + "'/><rect y='540' width='100%' height='360' fill='" + p[3] + "'/>";
            for (var k = 0; k < 26; k++) { var y = 570 + k * 13, w = 120 + r() * 340; b += "<rect x='" + (800 - w / 2 + (r() - .5) * 200) + "' y='" + y + "' width='" + w + "' height='4' rx='2' fill='" + p[2] + "' opacity='" + (.8 - k * .028).toFixed(2) + "'/>"; }
            return svg(b, lg("g", p[1], p[0], 1)); }],
        city: ["City", "City skyline", "city skyline buildings urban business night", function (p, r) {
            var b = "<rect width='100%' height='100%' fill='url(#g)'/>"; for (var l = 0; l < 2; l++) for (var x = -20; x < W; x += 70 + r() * 60) { var w = 60 + r() * 70, h = 180 + r() * (l ? 420 : 280), y = H - h; b += "<rect x='" + x + "' y='" + y + "' width='" + w + "' height='" + h + "' fill='" + (l ? p[3] : mix(p[3], p[1], .45)) + "'/>"; if (l) for (var wy = y + 18; wy < H - 20; wy += 28) for (var wx = x + 10; wx < x + w - 14; wx += 18) if (r() > .55) b += "<rect x='" + wx + "' y='" + wy + "' width='8' height='12' fill='" + p[2] + "' opacity='.85'/>"; }
            return svg(b, lg("g", p[1], p[0], 1)); }],
        space: ["Space", "Planet and stars", "space planet stars galaxy science night sky", function (p, r) {
            var b = "<rect width='100%' height='100%' fill='url(#g)'/>"; for (var k = 0; k < 180; k++) b += "<circle cx='" + (r() * W).toFixed(0) + "' cy='" + (r() * H).toFixed(0) + "' r='" + (r() * 2.4 + .4).toFixed(1) + "' fill='#fff' opacity='" + (r() * .8 + .2).toFixed(2) + "'/>";
            b += "<circle cx='1100' cy='420' r='210' fill='url(#pl)'/><ellipse cx='1100' cy='420' rx='360' ry='70' fill='none' stroke='" + p[2] + "' stroke-width='14' opacity='.8' transform='rotate(-18 1100 420)'/>";
            return svg(b, lg("g", "#05061A", p[3], 1) + lg("pl", p[0], p[1])); }],
        blobs: ["Backgrounds", "Soft colour blend", "gradient soft blur background mesh colour", function (p, r) {
            var b = "<rect width='100%' height='100%' fill='" + p[2] + "'/>"; [p[0], p[1], p[3], p[0]].forEach(function (c, k) { b += "<circle cx='" + (r() * W).toFixed(0) + "' cy='" + (r() * H).toFixed(0) + "' r='" + (260 + r() * 260).toFixed(0) + "' fill='" + c + "' opacity='" + (k === 2 ? .35 : .75) + "'/>"; });
            return svg("<g filter='url(#bl)'>" + b + "</g>", "<filter id='bl' x='-20%' y='-20%' width='140%' height='140%'><feGaussianBlur stdDeviation='120'/></filter>"); }],
        poly: ["Abstract", "Low-poly facets", "geometric triangles polygon abstract tech", function (p, r) {
            var b = "", cols = 12, rows = 7, pts = []; for (var y = 0; y <= rows; y++) { pts.push([]); for (var x = 0; x <= cols; x++) pts[y].push([x * W / cols + (x && x < cols ? (r() - .5) * 90 : 0), y * H / rows + (y && y < rows ? (r() - .5) * 90 : 0)]); }
            for (y = 0; y < rows; y++) for (x = 0; x < cols; x++) { var a = pts[y][x], c = pts[y][x + 1], d = pts[y + 1][x], e = pts[y + 1][x + 1], t = (x / cols + y / rows) / 2;
                b += "<path d='M" + a + "L" + c + "L" + d + "Z' fill='" + mix(p[0], p[3], Math.min(1, t + r() * .15)) + "'/><path d='M" + c + "L" + e + "L" + d + "Z' fill='" + mix(p[1], p[3], Math.min(1, t + r() * .15)) + "'/>"; }
            return svg(b); }],
        forest: ["Nature", "Pine forest", "forest trees pine nature green woods", function (p, r) {
            var b = "<rect width='100%' height='100%' fill='url(#g)'/>"; for (var l = 0; l < 3; l++) for (var x = -40; x < W + 40; x += 50 + r() * 50) { var h = 220 + r() * 220 + l * 60, y = H - 60 + l * 20 - h; b += "<path d='M" + x + " " + (y + h) + " L" + (x + h * .22) + " " + y + " L" + (x + h * .44) + " " + (y + h) + "Z' fill='" + mix(p[1], p[3], l / 2.2) + "'/>"; }
            return svg(b + "<rect y='" + (H - 40) + "' width='100%' height='40' fill='" + p[3] + "'/>", lg("g", p[2], p[0], 1)); }],
        bokeh: ["Backgrounds", "Bokeh lights", "bokeh lights celebration festive party glow", function (p, r) {
            var b = "<rect width='100%' height='100%' fill='url(#g)'/>"; for (var k = 0; k < 46; k++) { var rr = 20 + r() * 90; b += "<circle cx='" + (r() * W).toFixed(0) + "' cy='" + (r() * H).toFixed(0) + "' r='" + rr.toFixed(0) + "' fill='" + [p[0], p[2], p[1]][k % 3] + "' opacity='" + (.15 + r() * .35).toFixed(2) + "'/>"; }
            return svg(b, lg("g", p[3], mix(p[3], p[1], .5), 1)); }],
        dots: ["Patterns", "Dot grid", "pattern dots grid minimal texture", function (p) {
            var b = "<rect width='100%' height='100%' fill='" + p[2] + "'/>"; for (var y = 40; y < H; y += 60) for (var x = 40; x < W; x += 60) b += "<circle cx='" + x + "' cy='" + y + "' r='" + (4 + 6 * Math.abs(Math.sin(x * .004 + y * .006))).toFixed(1) + "' fill='" + mix(p[0], p[1], x / W) + "'/>";
            return svg(b); }],
        growth: ["Business", "Growth chart", "business growth chart bars finance success report", function (p, r) {
            var b = "<rect width='100%' height='100%' fill='" + p[2] + "'/>"; for (var k = 0; k < 8; k++) { var h = 120 + k * 75 + r() * 40, x = 230 + k * 150; b += "<rect x='" + x + "' y='" + (780 - h) + "' width='96' height='" + h + "' rx='14' fill='" + mix(p[0], p[1], k / 8) + "'/>"; }
            b += "<path d='M240 640 C520 600 760 420 1380 140' stroke='" + p[3] + "' stroke-width='14' fill='none' stroke-linecap='round'/><path d='M1380 140 l-70 10 l40 55z' fill='" + p[3] + "'/><rect x='180' y='780' width='1240' height='10' rx='5' fill='" + p[3] + "' opacity='.6'/>";
            return svg(b); }],
        books: ["Education", "Books and pencil", "education books study school learning pencil", function (p) {
            var b = "<rect width='100%' height='100%' fill='" + p[2] + "'/>", y = 760; [[520, p[0]], [480, p[1]], [560, p[3]], [440, p[0]], [500, mix(p[1], p[2], .3)]].forEach(function (k, i) { b += "<rect x='" + (800 - k[0] / 2 + (i % 2 ? 20 : -16)) + "' y='" + (y - 70) + "' width='" + k[0] + "' height='64' rx='10' fill='" + k[1] + "'/><rect x='" + (800 - k[0] / 2 + 30 + (i % 2 ? 20 : -16)) + "' y='" + (y - 52) + "' width='" + (k[0] - 60) + "' height='8' rx='4' fill='#fff' opacity='.55'/>"; y -= 70; });
            b += "<g transform='rotate(-35 1180 420)'><rect x='1080' y='400' width='300' height='40' fill='" + p[1] + "'/><path d='M1380 400 l60 20 l-60 20z' fill='#F3D9B1'/><rect x='1050' y='400' width='30' height='40' fill='" + p[3] + "'/></g>";
            return svg(b); }],
        bulb: ["Business", "Bright idea", "idea light bulb creativity innovation think", function (p) {
            var b = "<rect width='100%' height='100%' fill='url(#g)'/>"; for (var k = 0; k < 12; k++) { var a = k * Math.PI / 6; b += "<rect x='-6' y='-300' width='12' height='70' rx='6' fill='" + p[2] + "' transform='translate(800 400) rotate(" + (a * 180 / Math.PI) + ")'/>"; }
            b += "<circle cx='800' cy='400' r='170' fill='" + p[2] + "'/><rect x='730' y='560' width='140' height='70' rx='12' fill='" + p[3] + "'/><rect x='745' y='640' width='110' height='30' rx='10' fill='" + p[3] + "' opacity='.8'/><path d='M760 440 q40 -90 80 0' stroke='" + p[0] + "' stroke-width='12' fill='none'/>";
            return svg(b, lg("g", p[1], p[0])); }],
        stripes: ["Patterns", "Diagonal bands", "stripes diagonal bands pattern bold modern", function (p) {
            var b = ""; for (var k = -8; k < 16; k++) b += "<rect x='" + (k * 140) + "' y='-400' width='140' height='1800' fill='" + [p[0], p[1], p[2], p[3]][(k + 8) % 4] + "' transform='rotate(30 800 450)'/>";
            return svg(b); }],
        arcs: ["Abstract", "Rainbow arcs", "arcs circles rainbow retro abstract", function (p) {
            var b = "<rect width='100%' height='100%' fill='" + p[2] + "'/>"; [p[0], p[1], p[3], p[0], p[1]].forEach(function (c, k) { b += "<circle cx='800' cy='900' r='" + (620 - k * 110) + "' fill='" + c + "'/>"; });
            return svg(b + "<circle cx='800' cy='900' r='70' fill='" + p[2] + "'/>"); }],
        desk: ["Business", "Desk and laptop", "office desk laptop work technology workspace", function (p) {
            var b = "<rect width='100%' height='100%' fill='" + p[2] + "'/><rect y='640' width='100%' height='260' fill='" + mix(p[1], p[3], .5) + "'/>" +
                "<rect x='520' y='300' width='560' height='340' rx='20' fill='" + p[3] + "'/><rect x='545' y='325' width='510' height='290' rx='8' fill='url(#g)'/><path d='M440 640 h720 l-60 40 h-600z' fill='" + mix(p[3], "#ffffff", .3) + "'/>" +
                "<rect x='1220' y='520' width='90' height='120' rx='14' fill='" + p[0] + "'/><path d='M1310 545 q50 10 0 60' stroke='" + p[0] + "' stroke-width='14' fill='none'/><rect x='240' y='420' width='26' height='220' fill='" + p[3] + "'/><circle cx='253' cy='380' r='80' fill='" + p[1] + "'/>";
            return svg(b, lg("g", p[0], p[1])); }]
    };
    var STOCK = [];
    Object.keys(TPL).forEach(function (k, ti) { PAL.forEach(function (p, pi) { STOCK.push({ id: k + "-" + pi, cat: TPL[k][0], name: TPL[k][1] + " · " + p[0], tags: (TPL[k][2] + " " + p[0]).toLowerCase(), make: function () { return TPL[k][3](p.slice(1), rng(ti * 97 + pi * 13 + 7)); } }); }); });
    SL.stockImages = STOCK;
    var stockCat = "All", cacheSvg = {};
    function svgUrl(it) { if (!cacheSvg[it.id]) cacheSvg[it.id] = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(it.make()); return cacheSvg[it.id]; }
    function drawStock() {
        var q = (document.getElementById("stockQ").value || "").trim().toLowerCase(), cats = ["All"].concat(Object.keys(TPL).map(function (k) { return TPL[k][0]; }).filter(function (c, i, a) { return a.indexOf(c) === i; }));
        document.getElementById("stockCats").innerHTML = cats.map(function (c) { return "<button type='button' class='sl-chip" + (c === stockCat ? " on" : "") + "' data-stockcat='" + c + "'>" + c + "</button>"; }).join("");
        var list = STOCK.filter(function (it) { return (stockCat === "All" || it.cat === stockCat) && (!q || q.split(/\s+/).every(function (w) { return it.tags.indexOf(w) >= 0 || it.name.toLowerCase().indexOf(w) >= 0; })); });
        document.getElementById("stockGrid").innerHTML = list.length ? list.map(function (it) { return "<button type='button' class='sl-stock' data-cmd='stockAdd' data-arg='" + it.id + "' title='" + esc(it.name) + "'><img alt='' loading='lazy' src=\"" + svgUrl(it) + "\"><span>" + esc(it.name) + "</span></button>"; }).join("")
            : "<p class='vk-muted'>Nothing matches. Try waves, city, space, forest, business or education.</p>";
        document.getElementById("stockCount").textContent = list.length + " pictures · ours to use anywhere, no attribution needed";
    }
    on("stockImages", function () { VK.closeRibbonMenus(); stockCat = "All"; document.getElementById("stockQ").value = ""; drawStock(); SL.dlg("dlgStock"); setTimeout(function () { document.getElementById("stockQ").focus(); }, 60); });
    document.getElementById("stockQ").addEventListener("input", drawStock);
    document.getElementById("stockCats").addEventListener("click", function (e) { var b = e.target.closest("[data-stockcat]"); if (b) { stockCat = b.getAttribute("data-stockcat"); drawStock(); } });
    on("stockAdd", function (id) {
        var it = STOCK.filter(function (x) { return x.id === id; })[0]; if (!it) return;
        var im = new Image();
        im.onload = function () {
            var c = document.createElement("canvas"); c.width = W; c.height = H; c.getContext("2d").drawImage(im, 0, 0, W, H);
            var png = c.toDataURL("image/jpeg", .9); SL.close("dlgStock");
            var b = SL.box(), fill = b && b.kind === "image" && !b.src;
            if (fill) { SL.mark(); b.src = png; b.alt = it.name; SL.commit(); }
            else SL.addBox({ kind: "image", src: png, x: 10, y: 10, w: 80, h: 80 * SL.W() / SL.H * H / W, fontSize: 16, alt: it.name });
        };
        im.src = svgUrl(it);
    });

    // ============================================================ Macros: record ribbon steps and play them back
    var recording = null, recPill = null;
    var SKIP = /^(macro|file|present|presenter|print|deleteFile|makeCopy|share|rename|stock|model3d(Gallery|File)|dictate|cameoPreview|protect|pw|inspect|check|manage|info|editAnyway|versions|undo|redo|promptOk|zoomInsert|chartDialog|smartDialog|addImage|album|addAudio|addVideo|screenshot)/;
    function macros() { var d = deck(); d.macros = d.macros || []; return d.macros; }
    function capture(cmd, arg) { if (!recording || !cmd || SKIP.test(cmd)) return; recording.steps.push({ c: cmd, a: arg == null ? null : String(arg) }); if (recPill) recPill.querySelector("small").textContent = recording.steps.length + " step" + (recording.steps.length === 1 ? "" : "s"); }
    document.addEventListener("click", function (e) { if (!recording) return; var b = e.target.closest && e.target.closest("button[data-cmd]"); if (b && !b.closest(".sl-macro-pill")) capture(b.getAttribute("data-cmd"), b.getAttribute("data-arg")); }, true);
    document.addEventListener("change", function (e) { if (!recording) return; var el = e.target; if (el.matches && el.matches("select[data-cmd],input[data-cmd]")) capture(el.getAttribute("data-cmd"), el.value); }, true);
    on("macroRecord", function () {
        VK.closeRibbonMenus(); if (recording) { VK.toast("A macro is already recording."); return; }
        SL.ask("Record a macro", "Name of the macro", "Macro " + (macros().length + 1), function (name) {
            if (!name) return; recording = { name: name.slice(0, 60), steps: [], at: new Date().toISOString(), by: VK.me || "" };
            recPill = document.createElement("div"); recPill.className = "sl-dict-pill sl-macro-pill";
            recPill.innerHTML = "<span class='sl-dict-dot'></span><b>Recording " + esc(recording.name) + "</b><small>0 steps</small><button type='button' data-cmd='macroStop' title='Stop recording'><i class='fa fa-stop'></i></button>";
            document.body.appendChild(recPill); SL.setOn("macroRecord", null, true);
            VK.toast("Use the ribbon as usual. Each command is recorded. Press the stop button when you're done.");
        });
    });
    on("macroStop", function () {
        VK.closeRibbonMenus(); if (!recording) { VK.toast("Nothing is recording."); return; }
        var r = recording; recording = null; if (recPill) { recPill.remove(); recPill = null; } SL.setOn("macroRecord", null, false);
        if (!r.steps.length) { VK.toast("No steps were recorded, so no macro was kept."); return; }
        macros().push(r); SL.changed(); VK.toast("Saved the macro " + r.name + " with " + r.steps.length + " steps. Find it in View › Macros.", "success");
    });
    function drawMacros() {
        var l = macros(), box = document.getElementById("macroList");
        box.innerHTML = l.length ? l.map(function (m, i) {
            return "<div class='sl-macro'><i class='fa fa-play-circle-o'></i><span><b>" + esc(m.name) + "</b><small>" + m.steps.length + " steps · " + esc(m.steps.slice(0, 6).map(function (s) { return s.c; }).join(" → ")) + (m.steps.length > 6 ? " …" : "") + "</small></span>" +
                "<button type='button' class='vk-btn vk-btn-primary' data-cmd='macroRun' data-arg='" + i + "'><i class='fa fa-play'></i> Run</button><button type='button' class='vk-btn vk-btn-light' data-cmd='macroRename' data-arg='" + i + "' title='Rename'><i class='fa fa-i-cursor'></i></button><button type='button' class='vk-btn vk-btn-light' data-cmd='macroDelete' data-arg='" + i + "' title='Delete'><i class='fa fa-trash-o'></i></button></div>";
        }).join("") : "<p class='vk-muted'>No macros yet. Press Record macro, use the ribbon, then press stop. The steps can be played back on any slide or selection.</p>";
    }
    on("macros", function () { VK.closeRibbonMenus(); drawMacros(); SL.dlg("dlgMacros"); });
    on("macroRun", function (i) {
        var m = macros()[+i]; if (!m) return; SL.close("dlgMacros");
        var k = 0, missing = 0;
        (function next() {
            if (k >= m.steps.length) { VK.toast("Ran " + m.name + (missing ? " (" + missing + " steps aren't available here)" : "") + ".", "success"); return; }
            var s = m.steps[k++], fn = VK.handlers[s.c];
            if (fn) { try { fn(s.a); } catch (x) { missing++; } } else missing++;
            setTimeout(next, 90);
        })();
    });
    on("macroRename", function (i) { var m = macros()[+i]; if (!m) return; SL.close("dlgMacros"); SL.ask("Rename the macro", "Name", m.name, function (v) { if (v) { m.name = v.slice(0, 60); SL.changed(); } VK.handlers.macros(); }); });
    on("macroDelete", function (i) { var l = macros(); if (!l[+i]) return; l.splice(+i, 1); SL.changed(); drawMacros(); });
    document.addEventListener("keydown", function (e) { if (e.altKey && e.key === "F8") { e.preventDefault(); VK.handlers.macros(); } });
})();
