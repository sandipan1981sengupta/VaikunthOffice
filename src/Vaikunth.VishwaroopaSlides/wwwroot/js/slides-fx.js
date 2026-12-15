/* Vishwaroopa Slides · the full set of transitions (Subtle, Exciting, Dynamic content) with their effect options,
   transition and animation sounds (made in the browser with Web Audio, or your own file), and the full set of
   animations: entrance, emphasis, exit and motion paths, each with its options, plus the Effect Options window.
   It plugs into slides-show.js through SL.trFx, SL.anFrames, SL.anRun, SL.anAfter, SL.anEasing, SL.anIter, SL.anSound. */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc, deck = function () { return SL.deck; };
    var EASE = "cubic-bezier(.4,0,.2,1)";

    // ------------------------------------------------------------ a small popover under a ribbon button
    var popEl = null, popFor = null;
    function closePop() {
        if (!popEl) return;
        popEl.remove(); popEl = null; popFor = null;
        document.removeEventListener("mousedown", outPop, true); document.removeEventListener("keydown", escPop, true);
    }
    function outPop(e) { if (popEl && !popEl.contains(e.target) && !(popFor && popFor.contains(e.target))) closePop(); }
    function escPop(e) { if (e.key === "Escape") { e.stopPropagation(); closePop(); } }
    /** Opens html in a floating panel under anchor; a click on a [data-cmd] inside closes it. */
    SL.popover = function (anchor, html, cls) {
        if (popEl && popFor === anchor) { closePop(); return null; }
        closePop();
        popEl = document.createElement("div"); popEl.className = "sl-pop " + (cls || ""); popEl.innerHTML = html; popFor = anchor;
        document.body.appendChild(popEl);
        if (VK.tightenMenu) VK.tightenMenu(popEl);
        var r = anchor.getBoundingClientRect(), w = popEl.offsetWidth;
        popEl.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 12)) + "px"; popEl.style.top = (r.bottom + 6) + "px";
        popEl.style.maxHeight = Math.max(200, innerHeight - r.bottom - 24) + "px";
        popEl.addEventListener("click", function (e) { var c = e.target.closest("[data-cmd]"); if (c && !c.hasAttribute("data-keep")) setTimeout(closePop, 0); });
        setTimeout(function () { document.addEventListener("mousedown", outPop, true); document.addEventListener("keydown", escPop, true); }, 0);
        return popEl;
    };
    SL.closePop = closePop;
    function anchorOf(cmd) { return document.querySelector('.vk-ribbon-tab.active [data-cmd="' + cmd + '"]') || document.querySelector('[data-cmd="' + cmd + '"]'); }

    // ================================================================ SOUNDS (Web Audio, made on the fly: no sound files to ship)
    var ac = null, loopTimer = null, customAudio = null;
    function ctx() { if (!ac) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ac = new C(); } if (ac.state === "suspended") ac.resume(); return ac; }
    function noiseBuf(c, sec) { var n = Math.max(1, Math.floor(c.sampleRate * sec)), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; }
    /** noise burst: t0 start, dur, filter type/frequency (or [from,to] sweep), peak gain */
    function noise(c, t0, dur, type, f, peak, attack) {
        var s = c.createBufferSource(); s.buffer = noiseBuf(c, dur + .05);
        var fl = c.createBiquadFilter(); fl.type = type || "bandpass";
        if (f && f.length) { fl.frequency.setValueAtTime(f[0], t0); fl.frequency.exponentialRampToValueAtTime(f[1], t0 + dur); } else fl.frequency.value = f || 1000;
        var g = c.createGain(); g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(peak || .5, t0 + (attack || .005)); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
        s.connect(fl); fl.connect(g); g.connect(c.destination); s.start(t0); s.stop(t0 + dur + .05);
    }
    /** a tone: freq (or [from,to] slide), oscillator type, peak gain */
    function tone(c, t0, dur, f, type, peak, attack) {
        var o = c.createOscillator(); o.type = type || "sine";
        if (f && f.length) { o.frequency.setValueAtTime(f[0], t0); o.frequency.exponentialRampToValueAtTime(f[1], t0 + dur); } else o.frequency.value = f;
        var g = c.createGain(); g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(peak || .3, t0 + (attack || .01)); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
        o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + dur + .05);
    }
    var SOUNDS = {
        applause: { name: "Applause", len: 2.6, play: function (c, t) { for (var i = 0; i < 90; i++) noise(c, t + Math.random() * 2.3, .05 + Math.random() * .05, "bandpass", 1500 + Math.random() * 2500, .12 + Math.random() * .2); } },
        arrow: { name: "Arrow", len: .5, play: function (c, t) { noise(c, t, .28, "bandpass", [500, 4000], .35, .05); noise(c, t + .28, .12, "lowpass", 400, .7); tone(c, t + .28, .15, [160, 60], "sine", .6); } },
        bomb: { name: "Bomb", len: 2.2, play: function (c, t) { tone(c, t, 1, [1800, 380], "sine", .18, .05); noise(c, t + 1, 1.2, "lowpass", [1200, 120], .9); tone(c, t + 1, .8, [90, 30], "sine", .8); } },
        breeze: { name: "Breeze", len: 1.8, play: function (c, t) { noise(c, t, 1.8, "bandpass", [500, 900], .25, .6); } },
        camera: { name: "Camera", len: .35, play: function (c, t) { noise(c, t, .03, "highpass", 2500, .7); noise(c, t + .12, .05, "highpass", 1800, .6); } },
        cashRegister: { name: "Cash register", len: 1.4, play: function (c, t) { noise(c, t, .05, "highpass", 3000, .5); noise(c, t + .1, .08, "bandpass", 1200, .4); tone(c, t + .22, 1.1, 2093, "sine", .35); tone(c, t + .22, 1.1, 2637, "sine", .2); } },
        chime: { name: "Chime", len: 1.6, play: function (c, t) { [1046, 1318, 1568, 2093].forEach(function (f, i) { tone(c, t + i * .12, 1.2, f, "sine", .22); tone(c, t + i * .12, .6, f * 2.01, "sine", .05); }); } },
        click: { name: "Click", len: .1, play: function (c, t) { noise(c, t, .025, "highpass", 3000, .8); } },
        coin: { name: "Coin", len: .6, play: function (c, t) { tone(c, t, .09, 1500, "triangle", .3); tone(c, t + .08, .5, 2250, "triangle", .3); } },
        drumRoll: { name: "Drum roll", len: 1.9, play: function (c, t) { for (var i = 0; i < 46; i++) noise(c, t + i * .033, .05, "bandpass", 1800, .08 + i * .006); noise(c, t + 1.55, .3, "lowpass", 900, .9); tone(c, t + 1.55, .3, [150, 70], "sine", .6); } },
        explosion: { name: "Explosion", len: 2, play: function (c, t) { noise(c, t, 1.9, "lowpass", [2000, 90], 1, .01); tone(c, t, 1.4, [70, 28], "sine", .9); } },
        hammer: { name: "Hammer", len: .9, play: function (c, t) { for (var i = 0; i < 3; i++) { noise(c, t + i * .28, .08, "bandpass", 2200, .6); tone(c, t + i * .28, .12, [420, 180], "triangle", .4); } } },
        laser: { name: "Laser", len: .4, play: function (c, t) { tone(c, t, .35, [1800, 160], "square", .14); tone(c, t, .35, [2400, 220], "sawtooth", .06); } },
        push: { name: "Push", len: .5, play: function (c, t) { noise(c, t, .45, "lowpass", [300, 1600], .5, .2); } },
        suction: { name: "Suction", len: .7, play: function (c, t) { noise(c, t, .65, "bandpass", [3200, 250], .5, .08); } },
        typewriter: { name: "Typewriter", len: 1.6, play: function (c, t) { for (var i = 0; i < 12; i++) noise(c, t + i * .1 + Math.random() * .03, .03, "bandpass", 2600 + Math.random() * 800, .5); tone(c, t + 1.3, .3, 2600, "sine", .25); } },
        voltage: { name: "Voltage", len: 1.1, play: function (c, t) { tone(c, t, 1, 60, "sawtooth", .2, .05); tone(c, t, 1, 120, "square", .06, .05); for (var i = 0; i < 8; i++) noise(c, t + Math.random() * .9, .04, "highpass", 4000, .3); } },
        whoosh: { name: "Whoosh", len: .7, play: function (c, t) { noise(c, t, .3, "bandpass", [300, 2400], .5, .25); noise(c, t + .3, .35, "bandpass", [2400, 300], .5, .02); } },
        wind: { name: "Wind", len: 2.6, play: function (c, t) { noise(c, t, 2.5, "lowpass", [400, 1100], .35, 1); noise(c, t + .8, 1.6, "bandpass", [700, 350], .2, .6); } }
    };
    SL.SOUNDS = SOUNDS;
    function stopLoop() { clearInterval(loopTimer); loopTimer = null; if (customAudio) { try { customAudio.pause(); } catch (e) { } customAudio = null; } }
    /** key: a sound name, "custom" with src, or "stop". loop: repeat until the next sound. */
    function playSound(key, src, loop, delaySec) {
        if (!key || key === "none") return;
        if (key === "stop") { stopLoop(); return; }
        var go = function () {
            stopLoop();
            if (key === "custom") {
                if (!src) return;
                customAudio = new Audio(src); customAudio.loop = !!loop; customAudio.play().catch(function () { });
                return;
            }
            var s = SOUNDS[key], c = ctx(); if (!s || !c) return;
            s.play(c, c.currentTime + .02);
            if (loop) loopTimer = setInterval(function () { var c2 = ctx(); if (c2) s.play(c2, c2.currentTime + .02); }, s.len * 1000 + 150);
        };
        if (delaySec > 0) setTimeout(go, delaySec * 1000); else go();
    }
    SL.playSound = playSound; SL.stopSound = stopLoop;
    SL.trSound = function (t) { if (t.sound) playSound(t.sound, t.soundSrc, t.soundLoop); };
    var hideNext = [];
    SL.anSound = function (an, delay) {
        if (hideNext.length) { hideNext.forEach(function (el) { el.style.visibility = "hidden"; }); hideNext = []; }
        if (an.sound) playSound(an.sound, an.soundSrc, false, delay);
    };
    function soundOptions(withStop) {
        return "<option value=''>[No sound]</option>" + (withStop ? "<option value='stop'>[Stop previous sound]</option>" : "") +
            Object.keys(SOUNDS).map(function (k) { return "<option value='" + k + "'>" + SOUNDS[k].name + "</option>"; }).join("") + "<option value='custom'>Other sound…</option>";
    }
    SL.soundOptions = soundOptions;
    function pickSound(done) {
        var i = document.createElement("input"); i.type = "file"; i.accept = "audio/*";
        i.onchange = function () {
            var f = i.files && i.files[0]; if (!f) return;
            if (f.size > 2 * 1024 * 1024) { VK.toast("Pick a sound under 2 MB: it is kept inside the presentation.", "warning"); return; }
            var r = new FileReader(); r.onload = function () { done(r.result, f.name); }; r.readAsDataURL(f);
        };
        i.click();
    }

    // ================================================================ TRANSITIONS
    var D4 = [["left", "From right", "arrow-left"], ["right", "From left", "arrow-right"], ["up", "From bottom", "arrow-up"], ["down", "From top", "arrow-down"]];
    var D8 = D4.concat([["lu", "From bottom-right", "long-arrow-left fa-rotate-45"], ["ld", "From top-right", "long-arrow-down fa-rotate-45"], ["ru", "From bottom-left", "long-arrow-up fa-rotate-45"], ["rd", "From top-left", "long-arrow-right fa-rotate-45"]]);
    var LR = [["left", "From right", "arrow-left"], ["right", "From left", "arrow-right"]];
    var VH = [["v", "Vertical", "arrows-v"], ["h", "Horizontal", "arrows-h"]];
    var OPT = {
        fade: [["smooth", "Smoothly", "adjust"], ["black", "Through black", "circle"]],
        d4: D4, d8: D8, lr: LR, vh: VH,
        split: [["vout", "Vertical out", "arrows-h"], ["vin", "Vertical in", "compress"], ["hout", "Horizontal out", "arrows-v"], ["hin", "Horizontal in", "compress fa-rotate-90"]],
        reveal: [["smoothL", "Smoothly from right", "arrow-left"], ["smoothR", "Smoothly from left", "arrow-right"], ["blackL", "Through black from right", "chevron-left"], ["blackR", "Through black from left", "chevron-right"]],
        cut: [["plain", "None", "scissors"], ["black", "Through black", "circle"]],
        shape: [["circle", "Circle", "circle-o"], ["diamond", "Diamond", "diamond"], ["plus", "Plus", "plus"], ["in", "In", "compress"], ["out", "Out", "expand"]],
        clock: [["cw", "Clockwise", "repeat"], ["ccw", "Counterclockwise", "undo"], ["wedge", "Wedge", "pie-chart"]],
        ripple: [["center", "Center", "dot-circle-o"], ["tl", "From top-left", "arrow-down fa-rotate-315"], ["tr", "From top-right", "arrow-down fa-rotate-45"], ["bl", "From bottom-left", "arrow-up fa-rotate-45"], ["br", "From bottom-right", "arrow-up fa-rotate-315"]],
        zoom: [["in", "In", "search-plus"], ["out", "Out", "search-minus"], ["rot", "Zoom and rotate", "refresh"]],
        checker: [["across", "From left", "th"], ["down", "From top", "th-large"]],
        shred: [["strips", "Strips in", "bars fa-rotate-90"], ["stripsOut", "Strips out", "bars"], ["parts", "Particles in", "th"], ["partsOut", "Particles out", "th-large"]],
        glitter: [["hexL", "Hexagons from left", "cubes"], ["hexR", "Hexagons from right", "cubes"], ["diaL", "Diamonds from left", "diamond"], ["diaR", "Diamonds from right", "diamond"]],
        inout: [["in", "In", "sign-in"], ["out", "Out", "sign-out"]],
        fly: [["in", "In", "sign-in"], ["inBounce", "In with bounce", "level-down"], ["out", "Out", "sign-out"], ["outBounce", "Out with bounce", "level-up"]],
        curl: [["dblL", "Double left", "book"], ["dblR", "Double right", "book"], ["sglL", "Single left", "file-o"], ["sglR", "Single right", "file-o"]],
        morph: [["objects", "Objects", "clone"], ["words", "Words", "font"], ["chars", "Characters", "text-width"]],
        comb: [["h", "Horizontal", "bars"], ["v", "Vertical", "bars fa-rotate-90"]]
    };
    // key, name, group, icon, option set
    var TRS = [
        ["none", "None", "subtle", "ban"], ["morph", "Morph", "subtle", "magic", "morph"], ["fade", "Fade", "subtle", "adjust", "fade"], ["push", "Push", "subtle", "arrow-left", "d4"],
        ["wipe", "Wipe", "subtle", "paint-brush", "d8"], ["split", "Split", "subtle", "columns", "split"], ["reveal", "Reveal", "subtle", "eye", "reveal"], ["cut", "Cut", "subtle", "scissors", "cut"],
        ["randomBars", "Random bars", "subtle", "barcode", "vh"], ["shape", "Shape", "subtle", "circle-o", "shape"], ["uncover", "Uncover", "subtle", "share-square-o", "d8"], ["cover", "Cover", "subtle", "clone", "d8"],
        ["flash", "Flash", "subtle", "bolt"],
        ["fallOver", "Fall over", "exciting", "level-down", "lr"], ["drape", "Drape", "exciting", "flag-o", "lr"], ["curtains", "Curtains", "exciting", "pause"], ["wind", "Wind", "exciting", "leaf", "lr"],
        ["prestige", "Prestige", "exciting", "trophy"], ["fracture", "Fracture", "exciting", "chain-broken"], ["crush", "Crush", "exciting", "compress"], ["peelOff", "Peel off", "exciting", "sticky-note-o", "lr"],
        ["pageCurl", "Page curl", "exciting", "book", "curl"], ["airplane", "Airplane", "exciting", "paper-plane", "lr"], ["origami", "Origami", "exciting", "paper-plane-o", "lr"], ["dissolve", "Dissolve", "exciting", "braille"],
        ["checkerboard", "Checkerboard", "exciting", "th", "checker"], ["blinds", "Blinds", "exciting", "align-justify", "vh"], ["clock", "Clock", "exciting", "clock-o", "clock"], ["ripple", "Ripple", "exciting", "bullseye", "ripple"],
        ["honeycomb", "Honeycomb", "exciting", "cubes"], ["glitter", "Glitter", "exciting", "star-half-o", "glitter"], ["vortex", "Vortex", "exciting", "spinner", "d4"], ["shred", "Shred", "exciting", "align-center", "shred"],
        ["switch", "Switch", "exciting", "exchange", "lr"], ["flip", "Flip", "exciting", "refresh", "lr"], ["gallery", "Gallery", "exciting", "picture-o", "lr"], ["cube", "Cube", "exciting", "cube", "d4"],
        ["doors", "Doors", "exciting", "columns", "vh"], ["box", "Box", "exciting", "square-o", "d4"], ["comb", "Comb", "exciting", "bars", "comb"], ["zoom", "Zoom", "exciting", "search-plus", "zoom"],
        ["random", "Random", "exciting", "question"],
        ["pan", "Pan", "dynamic", "arrows", "d4"], ["ferris", "Ferris wheel", "dynamic", "life-ring", "lr"], ["conveyor", "Conveyor", "dynamic", "truck", "lr"], ["rotate", "Rotate", "dynamic", "rotate-right", "d4"],
        ["window", "Window", "dynamic", "window-maximize", "vh"], ["orbit", "Orbit", "dynamic", "globe", "d4"], ["flyThrough", "Fly through", "dynamic", "fighter-jet", "fly"]
    ];
    var TR_BY = {}; TRS.forEach(function (t) { TR_BY[t[0]] = t; SL.TR_NAMES[t[0]] = t[1]; });
    SL.TRS = TRS;
    var TR_GROUPS = [["subtle", "Subtle"], ["exciting", "Exciting"], ["dynamic", "Dynamic content"]];
    function optsFor(type) { var t = TR_BY[type]; return t && t[4] ? OPT[t[4]] : null; }
    function defOpt(type) { var o = optsFor(type); return o ? o[0][0] : ""; }
    // old decks stored "left/right/up/down" for every type; keep reading them
    function optOf(t) { var o = optsFor(t.type); if (!o) return ""; var d = t.dir; return o.some(function (x) { return x[0] === d; }) ? d : o[0][0]; }

    // ---- playback helpers
    function W() { return SL.W(); } function Hh() { return SL.H; }
    function anim(list, el, k, o) { var a = el.animate(k, o); list.push(a); return a; }
    function finish(list, oldEl, newEl, ms, done, extra) {
        setTimeout(function () {
            list.forEach(function (x) { try { x.cancel(); } catch (e) { } });
            if (extra) extra();
            if (oldEl && oldEl.parentNode) oldEl.remove();
            if (newEl) { newEl.style.visibility = ""; newEl.style.zIndex = ""; }
            if (done) done();
        }, ms + 40);
    }
    function vec(d) { return { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1], lu: [-1, -1], ld: [-1, 1], ru: [1, -1], rd: [1, 1] }[d] || [-1, 0]; }
    /** Cuts src into cols×rows clipped copies laid over it; fn(cell) gives {k, delay, dur, origin}. The source hides while the copies play. */
    function tiles(src, cols, rows, fn, list, ms, shape) {
        var host = src.parentNode, w = W(), h = Hh(), made = [];
        for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
            var x1 = c / cols * 100, y1 = r / rows * 100, x2 = (c + 1) / cols * 100, y2 = (r + 1) / rows * 100;
            var el = src.cloneNode(true); el.classList.add("sl-tile"); el.style.zIndex = src.style.zIndex || 3;
            el.style.clipPath = shape === "hex" ? "polygon(" + [[x1 + (x2 - x1) * .25, y1 - 2], [x2 - (x2 - x1) * .25 + 2, y1 - 2], [x2 + 2, (y1 + y2) / 2], [x2 - (x2 - x1) * .25 + 2, y2 + 2], [x1 + (x2 - x1) * .25, y2 + 2], [x1 - 2, (y1 + y2) / 2]].map(function (p) { return p[0] + "% " + p[1] + "%"; }).join(",") + ")"
                : "inset(" + y1 + "% " + (100 - x2) + "% " + (100 - y2) + "% " + x1 + "%)";
            var cell = { el: el, c: c, r: r, cols: cols, rows: rows, cx: (c + .5) / cols * w, cy: (r + .5) / rows * h, fx: (c + .5) / cols, fy: (r + .5) / rows };
            var spec = fn(cell); if (!spec) continue;
            el.style.transformOrigin = spec.origin || (cell.cx + "px " + cell.cy + "px");
            host.appendChild(el); made.push(el);
            anim(list, el, spec.k, { duration: spec.dur || ms, delay: spec.delay || 0, easing: spec.easing || EASE, fill: "both" });
        }
        src.style.visibility = "hidden";
        return function () { made.forEach(function (e) { e.remove(); }); };
    }
    function rnd(n) { return Math.random() * n; }
    function polyStr(pts) { return "polygon(" + pts.map(function (p) { return p[0].toFixed(2) + "% " + p[1].toFixed(2) + "%"; }).join(",") + ")"; }
    function sector(a0, a1, n) {   // a pie slice from the centre, angles in degrees from 12 o'clock, n points on the rim
        var pts = [[50, 50]];
        for (var i = 0; i <= n; i++) { var a = (a0 + (a1 - a0) * i / n - 90) * Math.PI / 180; pts.push([50 + 150 * Math.cos(a), 50 + 150 * Math.sin(a)]); }
        return pts;
    }
    function boxesOf(layer) { return [].slice.call(layer.querySelectorAll(".sl-box")); }
    /** Dynamic content: the background stays, only the boxes move. */
    function dynamic(oldEl, newEl, ms, done, outK, inK) {
        var list = [], sl = newEl.querySelector(".sl-slide"), bg = getComputedStyle(sl).background;
        var clone = document.createElement("div"); clone.className = "sl-bgclone"; clone.style.background = bg; sl.insertBefore(clone, sl.firstChild);
        var keepBg = sl.style.background; sl.style.background = "transparent";
        anim(list, clone, [{ opacity: 0 }, { opacity: 1 }], { duration: ms, fill: "both" });
        boxesOf(oldEl).forEach(function (b, i) { anim(list, b, outK(b, i), { duration: ms, easing: EASE, fill: "both" }); });
        boxesOf(newEl).forEach(function (b, i) { anim(list, b, inK(b, i), { duration: ms, easing: EASE, fill: "both" }); });
        finish(list, oldEl, newEl, ms, done, function () { clone.remove(); sl.style.background = keepBg; });
    }
    function boxOrigin(b, ox, oy) { b.style.transformOrigin = (ox - b.offsetLeft) + "px " + (oy - b.offsetTop) + "px"; }

    var FX = {
        fade: function (o, n, t, ms, done) {
            var l = [];
            if (optOf(t) === "black") {
                anim(l, o, [{ filter: "brightness(1)" }, { filter: "brightness(0)", offset: .5 }, { filter: "brightness(0)" }], { duration: ms, fill: "both" });
                anim(l, n, [{ opacity: 0, filter: "brightness(0)" }, { opacity: 0, filter: "brightness(0)", offset: .5 }, { opacity: 1, filter: "brightness(0)", offset: .501 }, { opacity: 1, filter: "brightness(1)" }], { duration: ms, fill: "both" });
            } else anim(l, n, [{ opacity: 0 }, { opacity: 1 }], { duration: ms, fill: "both" });
            finish(l, o, n, ms, done);
        },
        push: function (o, n, t, ms, done) {
            var v = vec(optOf(t)), l = [];
            anim(l, n, [{ translate: (-v[0] * 100) + "% " + (-v[1] * 100) + "%" }, { translate: "0 0" }], { duration: ms, easing: EASE, fill: "both" });
            anim(l, o, [{ translate: "0 0" }, { translate: (v[0] * 100) + "% " + (v[1] * 100) + "%" }], { duration: ms, easing: EASE, fill: "both" });
            finish(l, o, n, ms, done);
        },
        cover: function (o, n, t, ms, done) { var v = vec(optOf(t)), l = []; anim(l, n, [{ translate: (-v[0] * 100) + "% " + (-v[1] * 100) + "%" }, { translate: "0 0" }], { duration: ms, easing: EASE, fill: "both" }); finish(l, o, n, ms, done); },
        uncover: function (o, n, t, ms, done) { var v = vec(optOf(t)), l = []; o.style.zIndex = 3; anim(l, o, [{ translate: "0 0" }, { translate: (v[0] * 100) + "% " + (v[1] * 100) + "%" }], { duration: ms, easing: EASE, fill: "both" }); finish(l, o, n, ms, done); },
        wipe: function (o, n, t, ms, done) {
            var d = optOf(t), l = [], k;
            var straight = { left: "inset(0 0 0 100%)", right: "inset(0 100% 0 0)", up: "inset(100% 0 0 0)", down: "inset(0 0 100% 0)" }[d];
            if (straight) k = [{ clipPath: straight }, { clipPath: "inset(0 0 0 0)" }];
            else {
                var fx = d === "ru" || d === "rd", fy = d === "ld" || d === "rd";
                var mk = function (c) { return polyStr([[c, 0], [300, 0], [300, 300], [0, 300], [0, c]].map(function (p) { return [fx ? 100 - p[0] : p[0], fy ? 100 - p[1] : p[1]]; })); };
                k = [{ clipPath: mk(200) }, { clipPath: mk(0) }];
            }
            anim(l, n, k, { duration: ms, easing: "linear", fill: "both" }); finish(l, o, n, ms, done);
        },
        split: function (o, n, t, ms, done) {
            var d = optOf(t), l = [], line = d.charAt(0) === "v" ? "inset(0 50% 0 50%)" : "inset(50% 0 50% 0)";
            if (/in$/.test(d)) { o.style.zIndex = 3; anim(l, o, [{ clipPath: "inset(0 0 0 0)" }, { clipPath: line }], { duration: ms, easing: EASE, fill: "both" }); }
            else anim(l, n, [{ clipPath: line }, { clipPath: "inset(0 0 0 0)" }], { duration: ms, easing: EASE, fill: "both" });
            finish(l, o, n, ms, done);
        },
        reveal: function (o, n, t, ms, done) {
            var d = optOf(t), l = [], s = /R$/.test(d) ? 1 : -1; o.style.zIndex = 3;
            if (/^black/.test(d)) {
                anim(l, o, [{ translate: "0 0", filter: "brightness(1)" }, { translate: (s * 30) + "% 0", filter: "brightness(0)", opacity: 1, offset: .5 }, { translate: (s * 30) + "% 0", opacity: 0 }], { duration: ms, easing: EASE, fill: "both" });
                anim(l, n, [{ filter: "brightness(0)", translate: (-s * 10) + "% 0" }, { filter: "brightness(0)", offset: .5 }, { filter: "brightness(1)", translate: "0 0" }], { duration: ms, easing: EASE, fill: "both" });
            } else {
                anim(l, o, [{ translate: "0 0", opacity: 1 }, { translate: (s * 100) + "% 0", opacity: .3 }], { duration: ms, easing: EASE, fill: "both" });
                anim(l, n, [{ translate: (-s * 8) + "% 0" }, { translate: "0 0" }], { duration: ms, easing: EASE, fill: "both" });
            }
            finish(l, o, n, ms, done);
        },
        cut: function (o, n, t, ms, done) {
            var l = [];
            if (optOf(t) === "black") { anim(l, o, [{ filter: "brightness(0)" }, { filter: "brightness(0)" }], { duration: ms / 2, fill: "both" }); anim(l, n, [{ opacity: 0 }, { opacity: 0, offset: .5 }, { opacity: 1, offset: .5001 }, { opacity: 1 }], { duration: ms, fill: "both" }); finish(l, o, n, ms, done); }
            else finish(l, o, n, 0, done);
        },
        randomBars: function (o, n, t, ms, done) {
            var l = [], v = optOf(t) === "v", N = 28, order = []; for (var i = 0; i < N; i++) order.push(i); order.sort(function () { return Math.random() - .5; });
            var clean = tiles(n, v ? N : 1, v ? 1 : N, function (c) { var i = v ? c.c : c.r; return { k: [{ opacity: 0 }, { opacity: 1 }], delay: order.indexOf(i) / N * ms * .85, dur: ms * .12, easing: "step-end" }; }, l, ms);
            finish(l, o, n, ms, done, clean);
        },
        shape: function (o, n, t, ms, done) {
            var d = optOf(t), l = [], k;
            if (d === "diamond") k = [{ clipPath: polyStr([[50, 50], [50, 50], [50, 50], [50, 50]]) }, { clipPath: polyStr([[50, -60], [160, 50], [50, 160], [-60, 50]]) }];
            else if (d === "plus") { var p = function (a) { return polyStr([[50 - a, 50 - 3 * a], [50 + a, 50 - 3 * a], [50 + a, 50 - a], [50 + 3 * a, 50 - a], [50 + 3 * a, 50 + a], [50 + a, 50 + a], [50 + a, 50 + 3 * a], [50 - a, 50 + 3 * a], [50 - a, 50 + a], [50 - 3 * a, 50 + a], [50 - 3 * a, 50 - a], [50 - a, 50 - a]]); }; k = [{ clipPath: p(0) }, { clipPath: p(60) }]; }
            else k = [{ clipPath: "circle(0% at 50% 50%)" }, { clipPath: "circle(75% at 50% 50%)" }];
            if (d === "in") { o.style.zIndex = 3; anim(l, o, [{ clipPath: "circle(75% at 50% 50%)" }, { clipPath: "circle(0% at 50% 50%)" }], { duration: ms, easing: EASE, fill: "both" }); }
            else anim(l, n, k, { duration: ms, easing: EASE, fill: "both" });
            finish(l, o, n, ms, done);
        },
        flash: function (o, n, t, ms, done) {
            var l = [];
            anim(l, o, [{ filter: "brightness(1)" }, { filter: "brightness(4) saturate(0)" }], { duration: ms / 2, fill: "both" });
            anim(l, n, [{ opacity: 0, filter: "brightness(4) saturate(0)" }, { opacity: 0, offset: .45, filter: "brightness(4) saturate(0)" }, { opacity: 1, offset: .5, filter: "brightness(4) saturate(0)" }, { opacity: 1, filter: "brightness(1)" }], { duration: ms, fill: "both" });
            finish(l, o, n, ms, done);
        },
        fallOver: function (o, n, t, ms, done) {
            var l = [], s = optOf(t) === "right" ? 1 : -1; o.style.zIndex = 3; o.style.transformOrigin = "50% 100%";
            anim(l, o, [{ transform: "perspective(1400px) rotateX(0) rotateZ(0)" }, { transform: "perspective(1400px) rotateX(-88deg) rotateZ(" + (s * 8) + "deg)", opacity: .6 }], { duration: ms, easing: "cubic-bezier(.55,0,.9,.4)", fill: "both" });
            finish(l, o, n, ms, done, function () { o.style.transformOrigin = ""; });
        },
        drape: function (o, n, t, ms, done) {
            var l = [], s = optOf(t) === "right" ? 1 : -1; o.style.zIndex = 3; o.style.transformOrigin = (s > 0 ? "0%" : "100%") + " 0%";
            anim(l, o, [{ transform: "none", clipPath: "inset(0 0 0 0)" }, { transform: "skewY(" + (s * 8) + "deg) scaleY(1.05)", clipPath: "inset(0 0 0 0)", offset: .4 }, { transform: "skewY(" + (s * 18) + "deg) translateY(110%)", clipPath: "inset(0 0 0 0 round 0 0 40% 40%)" }], { duration: ms, easing: "ease-in", fill: "both" });
            finish(l, o, n, ms, done, function () { o.style.transformOrigin = ""; });
        },
        curtains: function (o, n, t, ms, done) {
            var l = []; o.style.zIndex = 3;
            var clean = tiles(o, 2, 1, function (c) { var s = c.c ? 1 : -1; return { origin: (c.c ? "100%" : "0%") + " 0%", k: [{ transform: "none" }, { transform: "scaleX(.25) skewY(" + (-s * 4) + "deg)", offset: .5 }, { transform: "scaleX(0) translateY(-4%)" }], dur: ms }; }, l, ms);
            anim(l, n, [{ scale: "1.08" }, { scale: "1" }], { duration: ms, easing: EASE, fill: "both" });
            finish(l, o, n, ms, done, clean);
        },
        wind: function (o, n, t, ms, done) {
            var l = [], s = optOf(t) === "right" ? 1 : -1; o.style.zIndex = 3;
            var clean = tiles(o, 14, 6, function (c) { var x = s < 0 ? 1 - c.fx : c.fx; return { k: [{ transform: "none", opacity: 1 }, { transform: "translate(" + (s * (500 + rnd(400))) + "px," + (-80 - rnd(160)) + "px) rotate(" + (s * (90 + rnd(180))) + "deg) scale(.4)", opacity: 0 }], delay: x * ms * .5 + rnd(ms * .1), dur: ms * .5, easing: "ease-in" }; }, l, ms);
            finish(l, o, n, ms, done, clean);
        },
        prestige: function (o, n, t, ms, done) {
            var l = []; o.style.zIndex = 3; o.style.transformOrigin = "50% 100%";
            anim(l, o, [{ transform: "perspective(1600px) rotateX(0) translateZ(0)", opacity: 1 }, { transform: "perspective(1600px) rotateX(70deg) translateZ(-600px)", opacity: 0 }], { duration: ms * .6, easing: "ease-in", fill: "both" });
            anim(l, n, [{ transform: "perspective(1600px) rotateX(-40deg) translateY(40%)", opacity: 0 }, { transform: "perspective(1600px) rotateX(-40deg) translateY(40%)", opacity: 0, offset: .35 }, { transform: "perspective(1600px) rotateX(0) translateY(0)", opacity: 1 }], { duration: ms, easing: EASE, fill: "both" });
            finish(l, o, n, ms, done, function () { o.style.transformOrigin = ""; });
        },
        fracture: function (o, n, t, ms, done) {
            var l = []; o.style.zIndex = 3;
            var clean = tiles(o, 8, 5, function (c) { return { k: [{ transform: "none", opacity: 1 }, { transform: "translate(" + (rnd(160) - 80) + "px," + (-30 - rnd(40)) + "px) rotate(" + (rnd(60) - 30) + "deg)", opacity: 1, offset: .25 }, { transform: "translate(" + (rnd(300) - 150) + "px," + (700 + rnd(300)) + "px) rotate(" + (rnd(360) - 180) + "deg)", opacity: .8 }], delay: rnd(ms * .25), dur: ms * .75, easing: "cubic-bezier(.4,0,.9,.6)" }; }, l, ms);
            finish(l, o, n, ms, done, clean);
        },
        crush: function (o, n, t, ms, done) {
            var l = [], w = W(), h = Hh(); o.style.zIndex = 3;
            var clean = tiles(o, 7, 4, function (c) { return { k: [{ transform: "none" }, { transform: "translate(" + ((w / 2 - c.cx) * .6) + "px," + ((h / 2 - c.cy) * .6) + "px) rotate(" + (rnd(90) - 45) + "deg) scale(.5)", offset: .55 }, { transform: "translate(" + (w / 2 - c.cx) + "px," + (h * .9 - c.cy) + "px) rotate(" + (rnd(180) - 90) + "deg) scale(0)" }], dur: ms, easing: "ease-in" }; }, l, ms);
            finish(l, o, n, ms, done, clean);
        },
        peelOff: function (o, n, t, ms, done) {
            var l = [], s = optOf(t) === "right" ? 1 : -1; o.style.zIndex = 3; o.style.transformOrigin = (s < 0 ? "0%" : "100%") + " 100%";
            anim(l, o, [{ transform: "none", filter: "drop-shadow(0 0 0 rgba(0,0,0,0))" }, { transform: "perspective(1400px) rotateY(" + (s * 25) + "deg) rotate(" + (-s * 6) + "deg)", filter: "drop-shadow(0 20px 30px rgba(0,0,0,.45))", offset: .35 }, { transform: "perspective(1400px) translate(" + (-s * 120) + "%,-30%) rotateY(" + (s * 60) + "deg) rotate(" + (-s * 25) + "deg)", filter: "drop-shadow(0 30px 40px rgba(0,0,0,.4))" }], { duration: ms, easing: "ease-in", fill: "both" });
            finish(l, o, n, ms, done, function () { o.style.transformOrigin = ""; });
        },
        pageCurl: function (o, n, t, ms, done) {
            var d = optOf(t), l = [], s = /R$/.test(d) ? 1 : -1; o.style.zIndex = 3;
            if (/^dbl/.test(d)) {
                var clean = tiles(o, 2, 1, function (c) { var right = c.c === 1; return { origin: (right ? "0%" : "100%") + " 50%", k: [{ transform: "perspective(1600px) rotateY(0)" }, { transform: "perspective(1600px) rotateY(" + (right ? -1 : 1) * 95 + "deg)" }], delay: (right === (s < 0)) ? 0 : ms * .3, dur: ms * .7, easing: "ease-in" }; }, l, ms);
                finish(l, o, n, ms, done, clean);
            } else {
                o.style.transformOrigin = (s < 0 ? "0%" : "100%") + " 50%";
                anim(l, o, [{ transform: "perspective(1600px) rotateY(0)", filter: "brightness(1)" }, { transform: "perspective(1600px) rotateY(" + (-s * 100) + "deg)", filter: "brightness(.7)" }], { duration: ms, easing: "ease-in", fill: "both" });
                finish(l, o, n, ms, done, function () { o.style.transformOrigin = ""; });
            }
        },
        airplane: function (o, n, t, ms, done) {
            var l = [], s = optOf(t) === "right" ? 1 : -1; o.style.zIndex = 3;
            anim(l, o, [{ transform: "none" }, { transform: "perspective(1400px) scale(.45) rotateX(35deg) rotateZ(" + (-s * 8) + "deg)", offset: .35 }, { transform: "perspective(1400px) scale(.3) rotateX(55deg) rotateY(" + (s * 30) + "deg) rotateZ(" + (-s * 20) + "deg)", offset: .55 }, { transform: "perspective(1400px) translate(" + (-s * 180) + "%,-160%) scale(.08) rotateZ(" + (-s * 40) + "deg)" }], { duration: ms, easing: "ease-in", fill: "both" });
            finish(l, o, n, ms, done);
        },
        origami: function (o, n, t, ms, done) {
            var l = [], s = optOf(t) === "right" ? 1 : -1; o.style.zIndex = 3;
            anim(l, o, [{ transform: "none" }, { transform: "perspective(1400px) rotateX(70deg) scale(.7)", offset: .3 }, { transform: "perspective(1400px) rotateX(70deg) rotateY(" + (s * 70) + "deg) scale(.4)", offset: .6 }, { transform: "perspective(1400px) translate(" + (-s * 160) + "%,-90%) rotateZ(" + (s * 60) + "deg) scale(.08)" }], { duration: ms, easing: "ease-in", fill: "both" });
            finish(l, o, n, ms, done);
        },
        dissolve: function (o, n, t, ms, done) { var l = [], clean = tiles(n, 24, 14, function () { return { k: [{ opacity: 0 }, { opacity: 1 }], delay: rnd(ms * .9), dur: ms * .08, easing: "step-end" }; }, l, ms); finish(l, o, n, ms, done, clean); },
        checkerboard: function (o, n, t, ms, done) {
            var l = [], down = optOf(t) === "down";
            var clean = tiles(n, 10, 6, function (c) { var p = down ? c.r / 6 : c.c / 10, odd = (c.c + c.r) % 2; return { k: [{ clipPath: down ? "inset(0 0 100% 0)" : "inset(0 100% 0 0)", opacity: 1 }, { clipPath: "inset(0 0 0 0)", opacity: 1 }], delay: p * ms * .55 + odd * ms * .2, dur: ms * .25 }; }, l, ms);
            finish(l, o, n, ms, done, clean);
        },
        blinds: function (o, n, t, ms, done) {
            var l = [], v = optOf(t) === "v";
            var clean = tiles(n, v ? 8 : 1, v ? 1 : 6, function () { return { k: [{ transform: v ? "perspective(900px) rotateY(90deg)" : "perspective(900px) rotateX(90deg)" }, { transform: "perspective(900px) rotate(0)" }], dur: ms }; }, l, ms);
            finish(l, o, n, ms, done, clean);
        },
        clock: function (o, n, t, ms, done) {
            var d = optOf(t), l = [], k = [], N = 24;
            for (var i = 0; i <= N; i++) {
                var a = 360 * i / N, pts = d === "wedge" ? sector(-a / 2, a / 2, 26) : d === "ccw" ? sector(-a, 0, 26) : sector(0, a, 26);
                k.push({ clipPath: polyStr(pts) });
            }
            anim(l, n, k, { duration: ms, easing: "linear", fill: "both" });
            finish(l, o, n, ms, done);
        },
        ripple: function (o, n, t, ms, done) {
            var at = { center: "50% 50%", tl: "0% 0%", tr: "100% 0%", bl: "0% 100%", br: "100% 100%" }[optOf(t)] || "50% 50%", l = [];
            anim(l, n, [{ clipPath: "circle(0% at " + at + ")", scale: "1.06" }, { clipPath: "circle(150% at " + at + ")", scale: "1" }], { duration: ms, easing: "ease-out", fill: "both" });
            anim(l, o, [{ scale: "1" }, { scale: ".97" }, { scale: "1.02" }, { scale: "1" }], { duration: ms, fill: "both" });
            finish(l, o, n, ms, done);
        },
        honeycomb: function (o, n, t, ms, done) {
            var l = []; o.style.zIndex = 3;
            var clean = tiles(o, 10, 6, function () { return { k: [{ transform: "none", opacity: 1 }, { transform: "scale(1.25) rotate(" + (rnd(60) - 30) + "deg)", opacity: 1, offset: .4 }, { transform: "scale(0) rotate(" + (rnd(120) - 60) + "deg)", opacity: 0 }], delay: rnd(ms * .5), dur: ms * .5, easing: "ease-in" }; }, l, ms, "hex");
            finish(l, o, n, ms, done, clean);
        },
        glitter: function (o, n, t, ms, done) {
            var d = optOf(t), l = [], fromR = /R$/.test(d); o.style.zIndex = 3;
            var clean = tiles(o, 12, 7, function (c) { var x = fromR ? 1 - c.fx : c.fx; return { k: [{ transform: "perspective(700px) rotateY(0)", opacity: 1, filter: "brightness(1)" }, { transform: "perspective(700px) rotateY(90deg)", opacity: 1, filter: "brightness(2.2)" }, { transform: "perspective(700px) rotateY(90deg)", opacity: 0 }], delay: x * ms * .55 + rnd(ms * .12), dur: ms * .32 }; }, l, ms, /^hex/.test(d) ? "hex" : null);
            if (/^dia/.test(d)) l.forEach(function () { });
            finish(l, o, n, ms, done, clean);
        },
        vortex: function (o, n, t, ms, done) {
            var v = vec(optOf(t)), l = []; o.style.zIndex = 3;
            var clean = tiles(o, 12, 7, function () { return { k: [{ transform: "none", opacity: 1 }, { transform: "translate(" + (v[0] * (400 + rnd(500)) + rnd(120) - 60) + "px," + (v[1] * (300 + rnd(400)) + rnd(160) - 80) + "px) rotate(" + (360 + rnd(540)) + "deg) scale(.2)", opacity: 0 }], delay: rnd(ms * .45), dur: ms * .55, easing: "ease-in" }; }, l, ms);
            finish(l, o, n, ms, done, clean);
        },
        shred: function (o, n, t, ms, done) {
            var d = optOf(t), l = [], out = /Out$/.test(d), parts = /^parts/.test(d), src = out ? n : o;
            if (!out) o.style.zIndex = 3;
            var clean = tiles(src, parts ? 14 : 20, parts ? 8 : 1, function (c) {
                var away = { transform: "translate(" + (parts ? rnd(200) - 100 : 0) + "px," + ((c.c % 2 ? 1 : -1) * (600 + rnd(200))) + "px) rotate(" + (parts ? rnd(180) - 90 : 0) + "deg)", opacity: parts ? 0 : 1 };
                return { k: out ? [away, { transform: "none", opacity: 1 }] : [{ transform: "none", opacity: 1 }, away], delay: rnd(ms * .3), dur: ms * .7, easing: out ? "ease-out" : "ease-in" };
            }, l, ms);
            finish(l, o, n, ms, done, clean);
        },
        "switch": function (o, n, t, ms, done) {
            var s = optOf(t) === "right" ? 1 : -1, l = [];
            anim(l, o, [{ transform: "perspective(1600px) translateX(0) rotateY(0)", zIndex: 3 }, { transform: "perspective(1600px) translateX(" + (s * 55) + "%) rotateY(" + (-s * 35) + "deg) scale(.75)", zIndex: 3, offset: .5 }, { transform: "perspective(1600px) translateX(0) rotateY(0) scale(.6)", zIndex: 1, opacity: 0 }], { duration: ms, easing: EASE, fill: "both" });
            anim(l, n, [{ transform: "perspective(1600px) translateX(0) scale(.6)", zIndex: 1, opacity: 0 }, { transform: "perspective(1600px) translateX(" + (-s * 55) + "%) rotateY(" + (s * 35) + "deg) scale(.75)", zIndex: 1, opacity: 1, offset: .5 }, { transform: "perspective(1600px) translateX(0) rotateY(0) scale(1)", zIndex: 4, opacity: 1 }], { duration: ms, easing: EASE, fill: "both" });
            finish(l, o, n, ms, done);
        },
        flip: function (o, n, t, ms, done) {
            var s = optOf(t) === "right" ? 1 : -1, l = [];
            anim(l, o, [{ transform: "perspective(1400px) rotateY(0)", opacity: 1 }, { transform: "perspective(1400px) rotateY(" + (-s * 90) + "deg)", opacity: 1, offset: .5 }, { transform: "perspective(1400px) rotateY(" + (-s * 90) + "deg)", opacity: 0 }], { duration: ms, easing: "ease-in-out", fill: "both" });
            anim(l, n, [{ transform: "perspective(1400px) rotateY(" + (s * 90) + "deg)", opacity: 0 }, { transform: "perspective(1400px) rotateY(" + (s * 90) + "deg)", opacity: 0, offset: .5 }, { transform: "perspective(1400px) rotateY(" + (s * 90) + "deg)", opacity: 1, offset: .501 }, { transform: "perspective(1400px) rotateY(0)", opacity: 1 }], { duration: ms, easing: "ease-in-out", fill: "both" });
            finish(l, o, n, ms, done);
        },
        gallery: function (o, n, t, ms, done) {
            var s = optOf(t) === "right" ? 1 : -1, l = [];
            anim(l, o, [{ transform: "perspective(1800px) translateX(0) rotateY(0) scale(1)" }, { transform: "perspective(1800px) translateX(" + (s * 110) + "%) rotateY(" + (-s * 40) + "deg) scale(.7)" }], { duration: ms, easing: EASE, fill: "both" });
            anim(l, n, [{ transform: "perspective(1800px) translateX(" + (-s * 110) + "%) rotateY(" + (s * 40) + "deg) scale(.7)" }, { transform: "perspective(1800px) translateX(0) rotateY(0) scale(1)" }], { duration: ms, easing: EASE, fill: "both" });
            finish(l, o, n, ms, done);
        },
        cube: function (o, n, t, ms, done) { cubeBox(o, n, t, ms, done, false); },
        box: function (o, n, t, ms, done) { cubeBox(o, n, t, ms, done, true); },
        doors: function (o, n, t, ms, done) {
            var l = [], v = optOf(t) === "v"; o.style.zIndex = 3;
            var clean = tiles(o, v ? 2 : 1, v ? 1 : 2, function (c) { var first = v ? c.c === 0 : c.r === 0; return { origin: v ? (first ? "0% 50%" : "100% 50%") : (first ? "50% 0%" : "50% 100%"), k: [{ transform: "perspective(1400px) rotate(0)" }, { transform: "perspective(1400px) " + (v ? "rotateY(" + (first ? -100 : 100) + "deg)" : "rotateX(" + (first ? 100 : -100) + "deg)") }], dur: ms, easing: "ease-in" }; }, l, ms);
            anim(l, n, [{ scale: ".7", opacity: .4 }, { scale: "1", opacity: 1 }], { duration: ms, easing: EASE, fill: "both" });
            finish(l, o, n, ms, done, clean);
        },
        comb: function (o, n, t, ms, done) {
            var l = [], h = optOf(t) !== "v";
            var clean = tiles(n, h ? 1 : 10, h ? 8 : 1, function (c) { var odd = (h ? c.r : c.c) % 2 ? 1 : -1; return { k: [{ translate: h ? (odd * 100) + "% 0" : "0 " + (odd * 100) + "%" }, { translate: "0 0" }], dur: ms }; }, l, ms);
            finish(l, o, n, ms, done, clean);
        },
        zoom: function (o, n, t, ms, done) {
            var d = optOf(t), l = [];
            if (d === "out") { o.style.zIndex = 3; anim(l, o, [{ scale: "1", opacity: 1 }, { scale: "2.6", opacity: 0 }], { duration: ms, easing: "ease-in", fill: "both" }); anim(l, n, [{ scale: "1.2" }, { scale: "1" }], { duration: ms, easing: EASE, fill: "both" }); }
            else if (d === "rot") anim(l, n, [{ scale: "0", rotate: "-360deg", opacity: 0 }, { scale: "1", rotate: "0deg", opacity: 1 }], { duration: ms, easing: EASE, fill: "both" });
            else anim(l, n, [{ scale: ".3", opacity: 0 }, { scale: "1", opacity: 1 }], { duration: ms, easing: EASE, fill: "both" });
            finish(l, o, n, ms, done);
        },
        random: function (o, n, t, ms, done) {
            var pool = TRS.filter(function (x) { return !/none|random|morph/.test(x[0]); }), p = pool[Math.floor(rnd(pool.length))];
            FX[p[0]](o, n, { type: p[0], dir: defOpt(p[0]), dur: t.dur }, ms, done);
        },
        // dynamic content: the background stays, the content moves
        pan: function (o, n, t, ms, done) {
            var v = vec(optOf(t)), w = W(), h = Hh();
            dynamic(o, n, ms, done, function () { return [{ translate: "0 0" }, { translate: (v[0] * w) + "px " + (v[1] * h) + "px" }]; }, function () { return [{ translate: (-v[0] * w) + "px " + (-v[1] * h) + "px" }, { translate: "0 0" }]; });
        },
        ferris: function (o, n, t, ms, done) {
            var s = optOf(t) === "right" ? 1 : -1, w = W(), h = Hh();
            boxesOf(o).concat(boxesOf(n)).forEach(function (b) { boxOrigin(b, w / 2, h * 2.2); });
            dynamic(o, n, ms, done, function () { return [{ rotate: "0deg", opacity: 1 }, { rotate: (s * 40) + "deg", opacity: 0 }]; }, function () { return [{ rotate: (-s * 40) + "deg", opacity: 0 }, { rotate: "0deg", opacity: 1 }]; });
        },
        conveyor: function (o, n, t, ms, done) {
            var s = optOf(t) === "right" ? 1 : -1, w = W();
            dynamic(o, n, ms, done, function () { return [{ transform: "perspective(1400px) translateX(0) rotateY(0)" }, { transform: "perspective(1400px) translateX(" + (s * w) + "px) rotateY(" + (-s * 30) + "deg)" }]; }, function () { return [{ transform: "perspective(1400px) translateX(" + (-s * w) + "px) rotateY(" + (s * 30) + "deg)" }, { transform: "perspective(1400px) translateX(0) rotateY(0)" }]; });
        },
        rotate: function (o, n, t, ms, done) {
            var d = optOf(t), ax = d === "up" || d === "down" ? "X" : "Y", s = d === "right" || d === "down" ? 1 : -1;
            dynamic(o, n, ms, done, function () { return [{ transform: "perspective(1200px) rotate" + ax + "(0)", opacity: 1 }, { transform: "perspective(1200px) rotate" + ax + "(" + (s * 90) + "deg)", opacity: 0 }]; }, function () { return [{ transform: "perspective(1200px) rotate" + ax + "(" + (-s * 90) + "deg)", opacity: 0 }, { transform: "perspective(1200px) rotate" + ax + "(0)", opacity: 1 }]; });
        },
        window: function (o, n, t, ms, done) {
            var v = optOf(t) !== "h", w = W(), h = Hh();
            dynamic(o, n, ms, done, function (b) { var first = v ? b.offsetLeft + b.offsetWidth / 2 < w / 2 : b.offsetTop + b.offsetHeight / 2 < h / 2; return [{ transform: "perspective(1400px) translate(0,0)", opacity: 1 }, { transform: "perspective(1400px) " + (v ? "translateX(" + (first ? -w : w) + "px) rotateY(" + (first ? 60 : -60) + "deg)" : "translateY(" + (first ? -h : h) + "px) rotateX(" + (first ? -60 : 60) + "deg)"), opacity: 0 }]; },
                function () { return [{ transform: "perspective(1400px) translateZ(-500px)", opacity: 0 }, { transform: "perspective(1400px) translateZ(0)", opacity: 1 }]; });
        },
        orbit: function (o, n, t, ms, done) {
            var v = vec(optOf(t)), w = W(), h = Hh();
            dynamic(o, n, ms, done, function () { return [{ transform: "translate(0,0) scale(1)", opacity: 1 }, { transform: "translate(" + (v[0] * w * .5) + "px," + (v[1] * h * .5 - 60) + "px) scale(.4)", opacity: 0 }]; }, function () { return [{ transform: "translate(" + (-v[0] * w * .5) + "px," + (-v[1] * h * .5 + 60) + "px) scale(.4)", opacity: 0 }, { transform: "translate(0,0) scale(1)", opacity: 1 }]; });
        },
        flyThrough: function (o, n, t, ms, done) {
            var d = optOf(t), out = /^out/.test(d), bounce = /Bounce$/.test(d);
            var big = out ? ".2" : "3", small = out ? "3" : ".2";
            dynamic(o, n, ms, done, function () { return [{ scale: "1", opacity: 1 }, { scale: small, opacity: 0 }]; }, function () { return bounce ? [{ scale: big, opacity: 0 }, { scale: out ? "1.12" : ".9", opacity: 1, offset: .7 }, { scale: "1", opacity: 1 }] : [{ scale: big, opacity: 0 }, { scale: "1", opacity: 1 }]; });
        },
        morph: function (o, n, t, ms, done) {
            // boxes with the same id, or the same words, glide from where they were; the rest fade
            var l = [], ob = boxesOf(o), used = [];
            function key(b) { return (b.textContent || "").replace(/\s+/g, " ").trim(); }
            boxesOf(n).forEach(function (b) {
                var m = ob.filter(function (x) { return used.indexOf(x) < 0 && x.getAttribute("data-id") === b.getAttribute("data-id"); })[0] ||
                    ob.filter(function (x) { return used.indexOf(x) < 0 && key(x) && key(x) === key(b); })[0];
                if (m) {
                    used.push(m); m.style.visibility = "hidden";
                    var dx = m.offsetLeft - b.offsetLeft, dy = m.offsetTop - b.offsetTop, sx = m.offsetWidth / Math.max(1, b.offsetWidth), sy = m.offsetHeight / Math.max(1, b.offsetHeight);
                    b.style.transformOrigin = "0 0";
                    anim(l, b, [{ translate: dx + "px " + dy + "px", scale: sx + " " + sy }, { translate: "0 0", scale: "1 1" }], { duration: ms, easing: EASE, fill: "both" });
                } else anim(l, b, [{ opacity: 0 }, { opacity: 0, offset: .3 }, { opacity: 1 }], { duration: ms, fill: "both" });
            });
            o.style.zIndex = 1; n.style.zIndex = 2;
            var sl = n.querySelector(".sl-slide"); anim(l, sl, [{ backgroundColor: "transparent" }, { backgroundColor: getComputedStyle(sl).backgroundColor }], { duration: ms, fill: "both" });
            anim(l, o, [{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: "both" });
            finish(l, o, n, ms, done, function () { ob.forEach(function (x) { x.style.visibility = ""; }); });
        }
    };
    function cubeBox(o, n, t, ms, done, inside) {
        var d = optOf(t), l = [], ax = d === "up" || d === "down" ? "X" : "Y", s = d === "left" || d === "up" ? -1 : 1;
        var tr = ax === "Y" ? "translateX" : "translateY", deg = ax === "Y" ? 90 : -90, P = "perspective(" + (inside ? 1100 : 2200) + "px) ";
        o.style.transformOrigin = ax === "Y" ? (s < 0 ? "100% 50%" : "0% 50%") : (s < 0 ? "50% 100%" : "50% 0%");
        n.style.transformOrigin = ax === "Y" ? (s < 0 ? "0% 50%" : "100% 50%") : (s < 0 ? "50% 0%" : "50% 100%");
        if (inside) { var t1 = o.style.transformOrigin; o.style.transformOrigin = n.style.transformOrigin; n.style.transformOrigin = t1; }
        anim(l, o, [{ transform: P + tr + "(0) rotate" + ax + "(0)", filter: "brightness(1)" }, { transform: P + tr + "(" + (s * 100) + "%) rotate" + ax + "(" + (s * deg * (inside ? -1 : 1)) + "deg)", filter: "brightness(.6)" }], { duration: ms, easing: EASE, fill: "both" });
        anim(l, n, [{ transform: P + tr + "(" + (-s * 100) + "%) rotate" + ax + "(" + (-s * deg * (inside ? -1 : 1)) + "deg)", filter: "brightness(.6)" }, { transform: P + tr + "(0) rotate" + ax + "(0)", filter: "brightness(1)" }], { duration: ms, easing: EASE, fill: "both" });
        finish(l, o, n, ms, done, function () { o.style.transformOrigin = ""; n.style.transformOrigin = ""; });
    }
    SL.trFx = FX;

    // ---- Transitions tab: the gallery, ▾ for all of them, effect options, sound
    function curTr() { var s = SL.slide(); return s.transition || (s.transition = { type: "none", dir: "left", dur: .7 }); }
    function trBtn(t) { return "<button type='button' class='sl-fxb vk-rb-toggle' data-cmd='transition' data-arg='" + t[0] + "' title='" + t[1] + "'><i class='fa fa-" + t[3] + "'></i><span>" + t[1] + "</span></button>"; }
    function trGallery() {
        return TR_GROUPS.map(function (g) {
            return "<div class='sl-fxg-h'>" + g[1] + "</div><div class='sl-fxg-row'>" + TRS.filter(function (t) { return t[2] === g[0]; }).map(trBtn).join("") + "</div>";
        }).join("");
    }
    function drawTrStrip() {
        var g = document.getElementById("trGal"); if (!g) return;
        var keys = ["none", "morph", "fade", "push", "wipe", "split", "reveal", "randomBars", "shape", "cover", "curtains", "vortex"];
        g.innerHTML = keys.map(function (k) { return trBtn(TR_BY[k]); }).join("") + "<button type='button' class='sl-fxmore' data-cmd='trMore' data-keep title='All transitions'><i class='fa fa-caret-down'></i></button>";
    }
    on("trMore", function () { var p = SL.popover(anchorOf("trMore"), trGallery(), "sl-fxpop"); if (p) markOn(p); });
    // picking a transition: keep its own default option
    var baseTransition = VK.handlers.transition;
    on("transition", function (k) {
        var x = curTr(); if (x.type !== k) { var o = optsFor(k); if (o && !o.some(function (q) { return q[0] === x.dir; })) { x.dir = defOpt(k); } }
        baseTransition(k);
    });
    on("trOptions", function () {
        var t = curTr(), o = optsFor(t.type);
        var html = o ? o.map(function (q) { return "<button type='button' class='sl-optrow" + (optOf(t) === q[0] ? " on" : "") + "' data-cmd='transitionDir' data-arg='" + q[0] + "'><i class='fa fa-" + q[2] + "'></i><span>" + q[1] + "</span></button>"; }).join("")
            : "<p class='sl-pop-note'>" + (t.type === "none" ? "Pick a transition first." : esc(SL.TR_NAMES[t.type] || "This transition") + " has no options.") + "</p>";
        SL.popover(anchorOf("trOptions"), "<div class='sl-pop-h'>Effect options · " + esc(SL.TR_NAMES[t.type] || "None") + "</div>" + html, "sl-optpop");
    });
    on("trSound", function (v) {
        var t = curTr();
        var apply = function (src, name) { SL.mark(); t.sound = v || ""; if (src) { t.soundSrc = src; t.soundName = name; } if (v !== "custom") { delete t.soundSrc; delete t.soundName; } SL.changed(); SL.refresh(); if (v && v !== "stop") playSound(v, t.soundSrc, false); };
        if (v === "custom") { pickSound(function (src, name) { apply(src, name); VK.toast("The sound " + name + " plays with this slide's transition.", "success"); }); SL.refresh(); return; }
        apply();
    });
    on("trSoundLoop", function () { var c = document.getElementById("trSoundLoop"), t = curTr(); SL.mark(); t.soundLoop = !!(c && c.checked); SL.changed(); });
    function markOn(root) {
        var s = SL.slide(), t = s.transition || {}, b = SL.box();
        (root || document).querySelectorAll('[data-cmd="transition"]').forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-arg") === (t.type || "none")); });
        (root || document).querySelectorAll('[data-cmd="anim"]').forEach(function (x) { x.classList.toggle("on", !!b && !!b.anim && x.getAttribute("data-arg") === b.anim.effect); });
    }

    // ================================================================ ANIMATIONS
    // key, name, kind (in | em | out | path), icon, option set, "more" (only in the More effects window), more-window group
    var DIR8 = [["up", "From bottom", "arrow-up"], ["down", "From top", "arrow-down"], ["left", "From right", "arrow-left"], ["right", "From left", "arrow-right"], ["lu", "From bottom-right", "long-arrow-up fa-rotate-315"], ["ru", "From bottom-left", "long-arrow-up fa-rotate-45"], ["ld", "From top-right", "long-arrow-down fa-rotate-45"], ["rd", "From top-left", "long-arrow-down fa-rotate-315"]];
    var DIR4 = DIR8.slice(0, 4);
    var AOPT = {
        dir8: DIR8, dir4: DIR4, updown: [["up", "Float up", "arrow-up"], ["down", "Float down", "arrow-down"]],
        split: [["vout", "Vertical out", "arrows-h"], ["vin", "Vertical in", "compress"], ["hout", "Horizontal out", "arrows-v"], ["hin", "Horizontal in", "compress fa-rotate-90"]],
        shape: [["circle", "Circle", "circle-o"], ["box", "Box", "square-o"], ["diamond", "Diamond", "diamond"], ["plus", "Plus", "plus"]],
        wheel: [["1", "1 spoke", "pie-chart"], ["2", "2 spokes", "pie-chart"], ["3", "3 spokes", "pie-chart"], ["4", "4 spokes", "pie-chart"], ["8", "8 spokes", "pie-chart"]],
        hv: [["h", "Horizontal", "arrows-h"], ["v", "Vertical", "arrows-v"]],
        zoom: [["object", "Object centre", "dot-circle-o"], ["slide", "Slide centre", "television"]],
        spin: [["cw", "Clockwise", "repeat"], ["ccw", "Counterclockwise", "undo"], ["quarter", "Quarter spin", "rotate-right"], ["half", "Half spin", "rotate-right"], ["full", "Full spin", "refresh"], ["two", "Two spins", "refresh"]],
        grow: [["larger", "Larger (150%)", "expand"], ["smaller", "Smaller (50%)", "compress"], ["huge", "Huge (200%)", "arrows-alt"], ["tiny", "Tiny (25%)", "compress"], ["wide", "Wider only", "arrows-h"], ["tall", "Taller only", "arrows-v"]],
        color: [["#C24A1C", "Saffron", "square"], ["#1F56B8", "Blue", "square"], ["#115C45", "Green", "square"], ["#B0306E", "Pink", "square"], ["#E8B04B", "Gold", "square"], ["#5B2A86", "Purple", "square"], ["#1F2238", "Ink", "square"], ["#FFFFFF", "White", "square-o"]],
        trans: [["25", "25%", "adjust"], ["50", "50%", "adjust"], ["75", "75%", "adjust"], ["100", "100%", "circle-thin"]],
        lines: [["down", "Down", "arrow-down"], ["up", "Up", "arrow-up"], ["left", "Left", "arrow-left"], ["right", "Right", "arrow-right"], ["dr", "Diagonal down right", "long-arrow-down fa-rotate-315"], ["ur", "Diagonal up right", "long-arrow-up fa-rotate-45"]],
        arcs: [["down", "Down", "rotate-left fa-rotate-270"], ["up", "Up", "rotate-right fa-rotate-90"], ["left", "Left", "undo"], ["right", "Right", "repeat"]],
        turns: [["down", "Turn down", "level-down"], ["downRight", "Turn down right", "level-down fa-flip-horizontal"], ["up", "Turn up", "level-up"], ["upRight", "Turn up right", "level-up fa-flip-horizontal"]],
        pshapes: [["circle", "Circle", "circle-o"], ["diamond", "Diamond", "diamond"], ["square", "Square", "square-o"], ["triangle", "Triangle", "play fa-rotate-270"], ["hexagon", "Hexagon", "cube"], ["octagon", "Octagon", "stop-circle-o"], ["star", "5-point star", "star-o"], ["heart", "Heart", "heart-o"]],
        loops: [["loop", "Loop", "repeat"], ["eight", "Figure 8", "infinity"], ["spiral", "Spiral", "spinner"], ["wave", "Wave", "random"], ["zigzag", "Zigzag", "bolt"], ["bounce", "Bounce", "basketball-ball"]],
        peek: DIR4, strips: [["lu", "Left up", "long-arrow-up fa-rotate-315"], ["ld", "Left down", "long-arrow-down fa-rotate-45"], ["ru", "Right up", "long-arrow-up fa-rotate-45"], ["rd", "Right down", "long-arrow-down fa-rotate-315"]],
        inout: [["in", "In", "compress"], ["out", "Out", "expand"]]
    };
    var ANS = [
        // entrance (shown in the gallery)
        ["appear", "Appear", "in", "star"], ["fade", "Fade", "in", "adjust"], ["fly", "Fly in", "in", "paper-plane", "dir8"], ["float", "Float in", "in", "arrow-up", "updown"],
        ["splitIn", "Split", "in", "columns", "split"], ["wipe", "Wipe", "in", "paint-brush", "dir4"], ["shapeIn", "Shape", "in", "circle-o", "shape"], ["wheelIn", "Wheel", "in", "pie-chart", "wheel"],
        ["barsIn", "Random bars", "in", "barcode", "hv"], ["grow", "Grow and turn", "in", "expand"], ["zoom", "Zoom", "in", "search-plus", "zoom"], ["swivel", "Swivel", "in", "refresh", "hv"], ["bounceIn", "Bounce", "in", "level-down"],
        // more entrance
        ["blindsIn", "Blinds", "in", "align-justify", "hv", 1, "Basic"], ["boxIn", "Box", "in", "square-o", "inout", 1, "Basic"], ["checkerIn", "Checkerboard", "in", "th", "hv", 1, "Basic"], ["circleIn", "Circle", "in", "circle-o", "inout", 1, "Basic"],
        ["diamondIn", "Diamond", "in", "diamond", "inout", 1, "Basic"], ["dissolveIn", "Dissolve in", "in", "braille", null, 1, "Basic"], ["peekIn", "Peek in", "in", "eye", "peek", 1, "Basic"], ["plusIn", "Plus", "in", "plus", "inout", 1, "Basic"],
        ["stripsIn", "Strips", "in", "align-left", "strips", 1, "Basic"], ["wedgeIn", "Wedge", "in", "pie-chart", null, 1, "Basic"], ["expand", "Expand", "in", "arrows-alt", null, 1, "Subtle"], ["fadedZoom", "Faded zoom", "in", "search-plus", null, 1, "Subtle"],
        ["riseUp", "Rise up", "in", "arrow-circle-up", null, 1, "Moderate"], ["spinner", "Spinner", "in", "spinner", null, 1, "Moderate"], ["stretch", "Stretch", "in", "arrows-h", "hv", 1, "Moderate"], ["centerRevolve", "Center revolve", "in", "rotate-right", null, 1, "Moderate"],
        ["boomerang", "Boomerang", "in", "reply", null, 1, "Exciting"], ["credits", "Credits", "in", "film", null, 1, "Exciting"], ["curveUp", "Curve up", "in", "share", null, 1, "Exciting"], ["drop", "Drop", "in", "tint", null, 1, "Exciting"],
        ["flipIn", "Flip", "in", "exchange", null, 1, "Exciting"], ["pinwheel", "Pinwheel", "in", "asterisk", null, 1, "Exciting"], ["spiralIn", "Spiral in", "in", "spinner", null, 1, "Exciting"], ["whip", "Whip", "in", "magic", null, 1, "Exciting"],
        // emphasis
        ["pulse", "Pulse", "em", "heartbeat"], ["colorPulse", "Color pulse", "em", "tint", "color"], ["teeter", "Teeter", "em", "exchange"], ["spin", "Spin", "em", "refresh", "spin"], ["growShrink", "Grow/Shrink", "em", "expand", "grow"],
        ["desaturate", "Desaturate", "em", "low-vision"], ["darken", "Darken", "em", "moon-o"], ["lighten", "Lighten", "em", "sun-o"], ["transparency", "Transparency", "em", "adjust", "trans"], ["objectColor", "Object color", "em", "square", "color"],
        ["complementary", "Complementary color", "em", "random"], ["lineColor", "Line color", "em", "pencil-square-o", "color"], ["fillColor", "Fill color", "em", "paint-brush", "color"], ["brushColor", "Brush color", "em", "paint-brush", "color"],
        ["fontColor", "Font color", "em", "font", "color"], ["underlineEm", "Underline", "em", "underline"], ["boldFlash", "Bold flash", "em", "bold"], ["boldReveal", "Bold reveal", "em", "bold"], ["wave", "Wave", "em", "random"],
        ["blink", "Blink", "em", "eye-slash", null, 1, "Exciting"], ["flicker", "Flicker", "em", "bolt", null, 1, "Exciting"], ["shimmer", "Shimmer", "em", "star-half-o", null, 1, "Moderate"], ["vHighlight", "Vertical highlight", "em", "arrows-v", null, 1, "Moderate"], ["growColor", "Grow with color", "em", "expand", "color", 1, "Subtle"],
        // exit
        ["disappear", "Disappear", "out", "eye-slash"], ["fadeOut", "Fade", "out", "adjust"], ["flyOut", "Fly out", "out", "paper-plane", "dir8"], ["floatOut", "Float out", "out", "arrow-down", "updown"],
        ["splitOut", "Split", "out", "columns", "split"], ["wipeOut", "Wipe", "out", "paint-brush", "dir4"], ["shapeOut", "Shape", "out", "circle-o", "shape"], ["wheelOut", "Wheel", "out", "pie-chart", "wheel"],
        ["barsOut", "Random bars", "out", "barcode", "hv"], ["shrinkTurn", "Shrink and turn", "out", "compress"], ["zoomOut", "Zoom", "out", "search-minus", "zoom"], ["swivelOut", "Swivel", "out", "refresh", "hv"], ["bounceOut", "Bounce", "out", "level-up"],
        ["blindsOut", "Blinds", "out", "align-justify", "hv", 1, "Basic"], ["boxOut", "Box", "out", "square-o", "inout", 1, "Basic"], ["checkerOut", "Checkerboard", "out", "th", "hv", 1, "Basic"], ["dissolveOut", "Dissolve out", "out", "braille", null, 1, "Basic"],
        ["peekOut", "Peek out", "out", "eye", "peek", 1, "Basic"], ["stripsOut", "Strips", "out", "align-left", "strips", 1, "Basic"], ["wedgeOut", "Wedge", "out", "pie-chart", null, 1, "Basic"], ["contract", "Contract", "out", "compress", null, 1, "Subtle"],
        ["fadedZoomOut", "Faded zoom", "out", "search-minus", null, 1, "Subtle"], ["sinkDown", "Sink down", "out", "arrow-circle-down", null, 1, "Moderate"], ["spinnerOut", "Spinner", "out", "spinner", null, 1, "Moderate"], ["collapse", "Collapse", "out", "compress", "hv", 1, "Moderate"],
        ["boomerangOut", "Boomerang", "out", "share", null, 1, "Exciting"], ["creditsOut", "Credits", "out", "film", null, 1, "Exciting"], ["dropOut", "Drop", "out", "tint", null, 1, "Exciting"], ["pinwheelOut", "Pinwheel", "out", "asterisk", null, 1, "Exciting"], ["spiralOut", "Spiral out", "out", "spinner", null, 1, "Exciting"],
        // motion paths
        ["pLines", "Lines", "path", "long-arrow-down", "lines"], ["pArcs", "Arcs", "path", "rotate-right", "arcs"], ["pTurns", "Turns", "path", "level-down", "turns"], ["pShapes", "Shapes", "path", "circle-o", "pshapes"],
        ["pLoops", "Loops", "path", "repeat", "loops"], ["pCustom", "Custom path", "path", "pencil"]
    ];
    var AN_BY = {}; ANS.forEach(function (a) { AN_BY[a[0]] = a; SL.AN_NAMES[a[0]] = a[1]; if (a[2] !== "in") SL.AN_KIND[a[0]] = a[2] === "path" ? "em" : a[2]; });
    SL.ANS = ANS;
    var KIND_NAMES = { in: "Entrance", em: "Emphasis", out: "Exit", path: "Motion paths" };
    function aOpts(eff) { var a = AN_BY[eff]; return a && a[4] ? AOPT[a[4]] : null; }
    function aOpt(an) { var o = aOpts(an.effect); if (!o) return ""; var v = an.opt != null ? an.opt : an.dir; return o.some(function (x) { return x[0] === v; }) ? v : o[0][0]; }
    SL.aOpt = aOpt;

    // ---- motion paths: points in px of the slide, relative to where the box starts
    function pathPts(an, b) {
        var o = aOpt(an), w = W(), h = Hh(), R = Math.min(w, h) * .22, pts = [], i, N = 48, ang;
        var push = function (x, y) { pts.push([x, y]); };
        switch (an.effect) {
            case "pLines": var L = { down: [0, h * .3], up: [0, -h * .3], left: [-w * .3, 0], right: [w * .3, 0], dr: [w * .25, h * .25], ur: [w * .25, -h * .25] }[o] || [0, h * .3]; push(0, 0); push(L[0], L[1]); break;
            case "pArcs":
                for (i = 0; i <= N; i++) { ang = Math.PI * i / N; var ax = -Math.cos(ang) * R + R, ay = -Math.sin(ang) * R * .7; if (o === "down") push(ax, -ay); else if (o === "up") push(ax, ay); else if (o === "left") push(-(-ay), -ax); else push(-ay, ax); }
                if (o === "left") pts = pts.map(function (p) { return [-Math.abs(p[0]), p[1]]; });
                break;
            case "pTurns": var tw = w * .22, th = h * .3;
                for (i = 0; i <= N; i++) { ang = Math.PI / 2 * i / N; var tx = Math.sin(ang) * tw, ty = (1 - Math.cos(ang)) * th; if (o === "down") push(tx, ty); else if (o === "downRight") push(tx, ty); else if (o === "up") push(tx, -ty); else push(tx, -ty); }
                if (o === "down" || o === "up") pts = pts.map(function (p) { return [p[0], p[1]]; });
                if (o === "downRight") pts = pts.map(function (p) { return [p[1] * tw / th, p[0] * th / tw]; });
                if (o === "upRight") pts = pts.map(function (p) { return [-p[1] * tw / th, -p[0] * th / tw]; });
                break;
            case "pShapes":
                var poly = function (n, rot, inner) { var out = []; var m = inner ? n * 2 : n; for (var k = 0; k <= m; k++) { var a2 = -Math.PI / 2 + rot + 2 * Math.PI * k / m, rr = inner && k % 2 ? R * inner : R; out.push([Math.cos(a2) * rr, Math.sin(a2) * rr]); } return out; };
                var sh = o === "circle" ? (function () { var c = []; for (var k = 0; k <= N; k++) { var a3 = -Math.PI / 2 + 2 * Math.PI * k / N; c.push([Math.cos(a3) * R, Math.sin(a3) * R]); } return c; })()
                    : o === "diamond" ? poly(4, 0) : o === "square" ? poly(4, Math.PI / 4) : o === "triangle" ? poly(3, 0) : o === "hexagon" ? poly(6, 0) : o === "octagon" ? poly(8, Math.PI / 8) : o === "star" ? poly(5, 0, .45)
                    : (function () { var c = []; for (var k = 0; k <= N; k++) { var t2 = Math.PI * 2 * k / N; c.push([R * .06 * 16 * Math.pow(Math.sin(t2), 3), -R * .06 * (13 * Math.cos(t2) - 5 * Math.cos(2 * t2) - 2 * Math.cos(3 * t2) - Math.cos(4 * t2))]); } return c; })();
                var s0 = sh[0]; pts = sh.map(function (p) { return [p[0] - s0[0], p[1] - s0[1]]; }); break;
            case "pLoops":
                for (i = 0; i <= N * 2; i++) {
                    var u = i / (N * 2);
                    if (o === "eight") push(Math.sin(u * Math.PI * 2) * R, Math.sin(u * Math.PI * 4) * R * .5);
                    else if (o === "spiral") { var rr2 = R * (1 - u * .85); push(Math.cos(u * Math.PI * 6) * rr2 - R, Math.sin(u * Math.PI * 6) * rr2); }
                    else if (o === "wave") push(u * w * .45, Math.sin(u * Math.PI * 4) * R * .45);
                    else if (o === "zigzag") push(u * w * .45, (Math.abs(((u * 6) % 2) - 1) - .5) * R * .9 + R * .45);
                    else if (o === "bounce") push(u * w * .45, -Math.abs(Math.sin(u * Math.PI * 3)) * R * (1 - u * .6));
                    else push(u * w * .35 + Math.sin(u * Math.PI * 2) * R * .55, -Math.sin(u * Math.PI) * R * .3 - (1 - Math.cos(u * Math.PI * 2)) * R * .5);
                }
                var f0 = pts[0]; pts = pts.map(function (p) { return [p[0] - f0[0], p[1] - f0[1]]; }); break;
            case "pCustom": pts = (an.path || [[0, 0], [w * .2, h * .15]]).map(function (p) { return [p[0] / 100 * w, p[1] / 100 * h]; }); break;
        }
        if (an.reverse) pts = pts.slice().reverse().map(function (p, k, arr) { return [p[0] - arr[0][0], p[1] - arr[0][1]]; });
        return pts;
    }
    SL.pathPts = pathPts;

    // ---- keyframes for each effect
    function hexHue(c) { var m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(c || ""); if (!m) return 0; var r = parseInt(m[1], 16) / 255, g = parseInt(m[2], 16) / 255, b = parseInt(m[3], 16) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0; if (!d) return 0; if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; return Math.round(h * 60 + 360) % 360; }
    function inv(k) { return k.slice().reverse().map(function (f) { var c = {}; for (var p in f) if (p !== "offset") c[p] = f[p]; if (f.offset != null) c.offset = 1 - f.offset; return c; }); }
    var flyV = { up: "0 640px", down: "0 -640px", left: "1100px 0", right: "-1100px 0", lu: "1100px 640px", ru: "-1100px 640px", ld: "1100px -640px", rd: "-1100px -640px" };
    function clipShape(kind, open) {
        if (kind === "box") return open ? "inset(0 0 0 0)" : "inset(50% 50% 50% 50%)";
        if (kind === "diamond") return open ? polyStr([[50, -50], [150, 50], [50, 150], [-50, 50]]) : polyStr([[50, 50], [50, 50], [50, 50], [50, 50]]);
        if (kind === "plus") { var a = open ? 60 : 0; return polyStr([[50 - a, 50 - 3 * a], [50 + a, 50 - 3 * a], [50 + a, 50 - a], [50 + 3 * a, 50 - a], [50 + 3 * a, 50 + a], [50 + a, 50 + a], [50 + a, 50 + 3 * a], [50 - a, 50 + 3 * a], [50 - a, 50 + a], [50 - 3 * a, 50 + a], [50 - 3 * a, 50 - a], [50 - a, 50 - a]]); }
        return open ? "circle(75% at 50% 50%)" : "circle(0% at 50% 50%)";
    }
    function wheelK(spokes) {
        var k = [], N = 20, n = +spokes || 1;
        for (var i = 0; i <= N; i++) {
            var a = 360 / n * i / N, pts = [[50, 50]];
            for (var s = 0; s < n; s++) { var base = 360 / n * s; var sec = sector(base, base + a, Math.max(2, Math.round(24 / n))); pts = pts.concat(sec.slice(1)).concat([[50, 50]]); }
            k.push({ clipPath: polyStr(pts) });
        }
        return k;
    }
    function barsK(v, out) {   // bars that fill in random order, as clip-path keyframes
        var N = 14, order = []; for (var i = 0; i < N; i++) order.push(i); order.sort(function () { return Math.random() - .5; });
        var k = [];
        for (var s = 0; s <= N; s++) {
            var pts = [];
            order.slice(0, s).sort(function (a, b) { return a - b; }).forEach(function (i) { var a = i / N * 100, b = (i + 1) / N * 100; pts = pts.concat(v ? [[a, -1], [b, -1], [b, 101], [a, 101], [a, -1]] : [[-1, a], [101, a], [101, b], [-1, b], [-1, a]]); });
            while (pts.length < N * 5) pts.push(pts.length ? pts[pts.length - 1] : [0, 0]);
            k.push({ clipPath: polyStr(pts) });
        }
        return out ? k.reverse() : k;
    }
    function inFrames(an, o) {
        var d = o || an.dir || "up";
        switch (an.effect) {
            case "appear": return [{ opacity: 0 }, { opacity: 1 }];
            case "fade": return [{ opacity: 0 }, { opacity: 1 }];
            case "fly": return [{ translate: flyV[d] || flyV.up }, { translate: "0 0" }];
            case "float": return [{ translate: d === "down" ? "0 -40px" : "0 40px", opacity: 0 }, { translate: "0 0", opacity: 1 }];
            case "splitIn": return [{ clipPath: { vout: "inset(0 50% 0 50%)", vin: "inset(0 0 0 0)", hout: "inset(50% 0 50% 0)", hin: "inset(0 0 0 0)" }[o] }, { clipPath: { vout: "inset(0 0 0 0)", vin: "inset(0 0 0 0)", hout: "inset(0 0 0 0)", hin: "inset(0 0 0 0)" }[o] }].map(function (f, i) { if (/in$/.test(o) && !i) f.clipPath = o === "vin" ? "polygon(0 0,0 0,0 100%,0 100%,100% 0,100% 0,100% 100%,100% 100%)" : "polygon(0 0,100% 0,100% 0,0 0,0 100%,100% 100%,100% 100%,0 100%)"; if (/in$/.test(o) && i) f.clipPath = o === "vin" ? "polygon(0 0,50% 0,50% 100%,0 100%,100% 0,50% 0,50% 100%,100% 100%)" : "polygon(0 0,100% 0,100% 50%,0 50%,0 100%,100% 100%,100% 50%,0 50%)"; return f; });
            case "wipe": return [{ clipPath: { up: "inset(100% 0 0 0)", down: "inset(0 0 100% 0)", left: "inset(0 0 0 100%)", right: "inset(0 100% 0 0)" }[d] || "inset(100% 0 0 0)" }, { clipPath: "inset(0 0 0 0)" }];
            case "shapeIn": return [{ clipPath: clipShape(o, false) }, { clipPath: clipShape(o, true) }];
            case "wheelIn": return wheelK(o);
            case "barsIn": return barsK(o === "v");
            case "grow": return [{ scale: "0", rotate: "-90deg", opacity: 0 }, { scale: "1", rotate: "0deg", opacity: 1 }];
            case "zoom": return [{ scale: ".3", opacity: 0 }, { scale: "1", opacity: 1 }];
            case "swivel": return [{ rotate: (o === "v" ? "x" : "y") + " 720deg", opacity: 0 }, { rotate: (o === "v" ? "x" : "y") + " 0deg", opacity: 1 }];
            case "bounceIn": return [{ translate: "0 -500px", opacity: 0 }, { translate: "0 0", opacity: 1, offset: .45, easing: "ease-out" }, { translate: "0 -90px", offset: .62, easing: "ease-in" }, { translate: "0 0", offset: .78, easing: "ease-out" }, { translate: "0 -28px", offset: .88, easing: "ease-in" }, { translate: "0 0" }];
            case "blindsIn": return o === "v" ? [{ clipPath: "inset(0 50% 0 50%)", scale: "1 1" }, { clipPath: "inset(0 0 0 0)" }] : [{ rotate: "x 90deg" }, { rotate: "x 0deg" }];
            case "boxIn": return o === "out" ? [{ clipPath: "inset(0 0 0 0)", opacity: 0 }, { clipPath: "inset(0 0 0 0)", opacity: 1 }] : [{ clipPath: "inset(50% 50% 50% 50%)" }, { clipPath: "inset(0 0 0 0)" }];
            case "checkerIn": return [{ clipPath: o === "v" ? "inset(0 0 100% 0)" : "inset(0 100% 0 0)", opacity: .2 }, { clipPath: "inset(0 0 0 0)", opacity: 1 }];
            case "circleIn": return [{ clipPath: o === "out" ? "circle(75% at 50% 50%)" : "circle(0% at 50% 50%)", opacity: o === "out" ? 0 : 1 }, { clipPath: "circle(75% at 50% 50%)", opacity: 1 }];
            case "diamondIn": return [{ clipPath: clipShape("diamond", false) }, { clipPath: clipShape("diamond", true) }];
            case "plusIn": return [{ clipPath: clipShape("plus", false) }, { clipPath: clipShape("plus", true) }];
            case "dissolveIn": var k1 = []; for (var i = 0; i <= 10; i++) k1.push({ opacity: i % 2 ? i / 10 : i / 14, filter: "blur(" + (10 - i) * .4 + "px)" }); k1[10] = { opacity: 1, filter: "blur(0)" }; return k1;
            case "peekIn": return [{ clipPath: { up: "inset(100% 0 0 0)", down: "inset(0 0 100% 0)", left: "inset(0 0 0 100%)", right: "inset(0 100% 0 0)" }[d] || "inset(100% 0 0 0)", translate: { up: "0 100%", down: "0 -100%", left: "100% 0", right: "-100% 0" }[d] || "0 100%" }, { clipPath: "inset(0 0 0 0)", translate: "0 0" }];
            case "stripsIn": var fx = /^r/.test(o), fy = /d$/.test(o); var mk = function (c) { return polyStr([[c, 0], [300, 0], [300, 300], [0, 300], [0, c]].map(function (p) { return [fx ? 100 - p[0] : p[0], fy ? 100 - p[1] : p[1]]; })); }; return [{ clipPath: mk(200) }, { clipPath: mk(0) }];
            case "wedgeIn": return (function () { var k = []; for (var j = 0; j <= 16; j++) k.push({ clipPath: polyStr(sector(-180 * j / 16, 180 * j / 16, 24)) }); return k; })();
            case "expand": return [{ scale: ".7 1", opacity: 0 }, { scale: "1 1", opacity: 1 }];
            case "fadedZoom": return [{ scale: ".5", opacity: 0 }, { scale: "1", opacity: 1 }];
            case "riseUp": return [{ translate: "0 120px", opacity: 0 }, { translate: "0 -10px", opacity: 1, offset: .8 }, { translate: "0 0" }];
            case "spinner": return [{ rotate: "-360deg", scale: ".3", opacity: 0 }, { rotate: "0deg", scale: "1", opacity: 1 }];
            case "stretch": return [{ scale: o === "v" ? "1 0" : "0 1" }, { scale: "1 1" }];
            case "centerRevolve": return [{ translate: "0 200px", rotate: "-180deg", scale: ".4", opacity: 0 }, { translate: "0 0", rotate: "0deg", scale: "1", opacity: 1 }];
            case "boomerang": return [{ translate: "500px -200px", rotate: "y 90deg", opacity: 0 }, { translate: "-40px 20px", rotate: "y -20deg", opacity: 1, offset: .7 }, { translate: "0 0", rotate: "y 0deg" }];
            case "credits": return [{ translate: "0 700px" }, { translate: "0 0" }];
            case "curveUp": return [{ translate: "-400px 300px", opacity: 0 }, { translate: "-100px -40px", opacity: 1, offset: .7 }, { translate: "0 0" }];
            case "drop": return [{ translate: "0 -400px", scale: "1.3", opacity: 0 }, { translate: "0 0", scale: "1", opacity: 1 }];
            case "flipIn": return [{ rotate: "x -90deg", opacity: 0 }, { rotate: "x 0deg", opacity: 1 }];
            case "pinwheel": return [{ rotate: "720deg", scale: "0", opacity: 0 }, { rotate: "0deg", scale: "1", opacity: 1 }];
            case "spiralIn": var k2 = []; for (var j2 = 0; j2 <= 12; j2++) { var u2 = 1 - j2 / 12, a2 = j2 / 12 * Math.PI * 3; k2.push({ translate: (Math.cos(a2) * 500 * u2) + "px " + (Math.sin(a2) * 300 * u2) + "px", scale: String(.2 + .8 * j2 / 12), opacity: j2 ? 1 : 0 }); } return k2;
            case "whip": return [{ translate: "-600px 0", scale: ".3 1", opacity: 0 }, { translate: "30px 0", scale: "1.1 1", opacity: 1, offset: .7 }, { translate: "0 0", scale: "1 1" }];
        }
        return null;
    }
    var OUT_OF = { fadeOut: "fade", flyOut: "fly", floatOut: "float", splitOut: "splitIn", wipeOut: "wipe", shapeOut: "shapeIn", wheelOut: "wheelIn", barsOut: "barsIn", zoomOut: "zoom", swivelOut: "swivel", bounceOut: "bounceIn",
        blindsOut: "blindsIn", boxOut: "boxIn", checkerOut: "checkerIn", dissolveOut: "dissolveIn", peekOut: "peekIn", stripsOut: "stripsIn", wedgeOut: "wedgeIn", contract: "expand", fadedZoomOut: "fadedZoom", spinnerOut: "spinner",
        boomerangOut: "boomerang", creditsOut: "credits", pinwheelOut: "pinwheel", spiralOut: "spiralIn" };
    SL.anFrames = function (an) {
        var e = an.effect, o = aOpt(an), a = AN_BY[e]; if (!a) return null;
        var k = a[2] === "in" ? inFrames(an, o) : null;
        if (k) return k;
        if (OUT_OF[e]) { var src = inFrames({ effect: OUT_OF[e], dir: an.dir }, o); if (e === "flyOut") src = [{ translate: flyV[o] || flyV.up }, { translate: "0 0" }]; if (e === "floatOut") src = [{ translate: o === "up" ? "0 -40px" : "0 40px", opacity: 0 }, { translate: "0 0", opacity: 1 }]; return src ? inv(src) : null; }
        var hue = hexHue(o);
        switch (e) {
            case "disappear": return [{ opacity: 1 }, { opacity: 0 }];
            case "shrinkTurn": return [{ scale: "1", rotate: "0deg", opacity: 1 }, { scale: "0", rotate: "90deg", opacity: 0 }];
            case "sinkDown": return [{ translate: "0 0", opacity: 1 }, { translate: "0 -14px", offset: .2 }, { translate: "0 160px", opacity: 0 }];
            case "collapse": return [{ scale: "1 1" }, { scale: o === "v" ? "1 0" : "0 1" }];
            case "dropOut": return [{ translate: "0 0", opacity: 1 }, { translate: "0 500px", rotate: "20deg", opacity: 0 }];
            case "pulse": return [{ scale: "1" }, { scale: "1.14" }, { scale: "1" }];
            case "teeter": return [{ rotate: "0deg" }, { rotate: "6deg" }, { rotate: "-6deg" }, { rotate: "4deg" }, { rotate: "-4deg" }, { rotate: "0deg" }];
            case "spin": var deg = { quarter: 90, half: 180, two: 720 }[o] || 360; if (o === "ccw") deg = -360; return [{ rotate: "0deg" }, { rotate: deg + "deg" }];
            case "growShrink": var sc = { larger: "1.5", smaller: ".5", huge: "2", tiny: ".25", wide: "1.5 1", tall: "1 1.5" }[o] || "1.5"; return [{ scale: "1" }, { scale: sc }];
            case "desaturate": return [{ filter: "grayscale(0)" }, { filter: "grayscale(1)" }];
            case "darken": return [{ filter: "brightness(1)" }, { filter: "brightness(.55)" }];
            case "lighten": return [{ filter: "brightness(1)" }, { filter: "brightness(1.45) saturate(.8)" }];
            case "transparency": return [{ opacity: 1 }, { opacity: String(1 - (+o || 50) / 100) }];
            case "complementary": return [{ filter: "hue-rotate(0deg)" }, { filter: "hue-rotate(180deg)" }];
            case "underlineEm": return [{ textDecoration: "none" }, { textDecoration: "underline" }];
            case "boldFlash": return [{ fontWeight: "inherit" }, { fontWeight: "800" }, { fontWeight: "inherit" }];
            case "boldReveal": return [{ fontWeight: "inherit" }, { fontWeight: "800" }];
            case "wave": return [{ translate: "0 0" }, { translate: "0 -14px", rotate: "-2deg" }, { translate: "0 10px", rotate: "2deg" }, { translate: "0 -6px" }, { translate: "0 0", rotate: "0deg" }];
            case "blink": return [{ opacity: 1 }, { opacity: 0, offset: .25 }, { opacity: 1, offset: .5 }, { opacity: 0, offset: .75 }, { opacity: 1 }];
            case "flicker": return [{ opacity: 1 }, { opacity: .2 }, { opacity: 1 }, { opacity: .4 }, { opacity: 1 }, { opacity: .1 }, { opacity: 1 }];
            case "shimmer": return [{ filter: "brightness(1)", scale: "1" }, { filter: "brightness(1.6)", scale: "1.04 .98" }, { filter: "brightness(1)", scale: "1" }];
            case "vHighlight": return [{ filter: "brightness(1)", translate: "0 0" }, { filter: "brightness(1.4)", translate: "0 -10px" }, { filter: "brightness(1)", translate: "0 0" }];
            case "growColor": return [{ scale: "1", filter: "none" }, { scale: "1.1", filter: "sepia(1) saturate(4) hue-rotate(" + (hue - 40) + "deg)" }];
            case "colorPulse": return [{ filter: "none" }, { filter: "sepia(1) saturate(5) hue-rotate(" + (hue - 40) + "deg) brightness(1.1)" }, { filter: "none" }];
            case "objectColor": case "brushColor": return [{ filter: "none" }, { filter: "sepia(1) saturate(4) hue-rotate(" + (hue - 40) + "deg)" }];
        }
        if (a[2] === "path") { var p = pathPts(an), n = Math.max(1, p.length - 1); return p.map(function (q, i) { return { translate: q[0].toFixed(1) + "px " + q[1].toFixed(1) + "px", offset: i / n }; }); }
        return null;
    };
    SL.anIter = function (an) { var r = an.repeat; return r && +r > 1 ? +r : 1; };
    SL.anEasing = function (an, k) {
        if (an.effect === "appear" || an.effect === "disappear") return "step-start";
        if (/^(bounceIn|bounceOut|blink|flicker|wave|teeter|pulse|barsIn|barsOut|wheelIn|wheelOut|wedgeIn|wedgeOut)$/.test(an.effect) || AN_BY[an.effect] && AN_BY[an.effect][2] === "path" && !an.smoothStart && !an.smoothEnd) return an.effect.charAt(0) === "p" ? "ease-in-out" : "linear";
        if (an.bounceEnd && k === "in") return "cubic-bezier(.34,1.56,.64,1)";
        if (an.smoothStart && an.smoothEnd) return "ease-in-out";
        if (an.smoothStart) return "ease-in";
        if (an.smoothEnd) return "ease-out";
        return null;
    };
    // colour effects on the shape or the words; text by word or letter; repeat until the next click
    function splitText(el, by) {
        var t = el.querySelector(".sl-txt"); if (!t || !t.textContent.trim()) return null;
        var spans = [], walk = function (node) {
            [].slice.call(node.childNodes).forEach(function (c) {
                if (c.nodeType === 3) {
                    var parts = by === "letter" ? c.textContent.split("") : c.textContent.split(/(\s+)/), frag = document.createDocumentFragment();
                    parts.forEach(function (p) { if (!p) return; if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; } var s = document.createElement("span"); s.className = "sl-piece"; s.textContent = p; frag.appendChild(s); spans.push(s); });
                    c.parentNode.replaceChild(frag, c);
                } else if (c.nodeType === 1) walk(c);
            });
        };
        walk(t); return spans;
    }
    SL.anRun = function (el, it, running, k) {
        var an = it.b.anim, e = an.effect, o = aOpt(an), dur = it.dur * 1000 / (it.iter || 1), opts = { duration: dur, delay: it.delay * 1000, fill: "both", iterations: it.iter || 1, easing: SL.anEasing(an, k) || "ease-in-out" };
        // colour on the shape itself
        if (/^(fillColor|lineColor|fontColor|colorPulse)$/.test(e) && e !== "colorPulse" || (e === "colorPulse" && el.querySelector(".sl-svg path,.sl-shp"))) {
            var targets = [], prop;
            if (e === "fontColor") { targets = [].slice.call(el.querySelectorAll(".sl-txt")); prop = "color"; }
            else if (e === "lineColor") { targets = [].slice.call(el.querySelectorAll(".sl-svg path,.sl-svg line")); prop = "stroke"; [].slice.call(el.querySelectorAll(".sl-shp,.sl-frame")).forEach(function (x) { targets.push(x); }); }
            else { targets = [].slice.call(el.querySelectorAll(".sl-svg path")); prop = "fill"; [].slice.call(el.querySelectorAll(".sl-shp")).forEach(function (x) { targets.push(x); }); }
            if (!targets.length) return false;
            el.style.visibility = "";
            targets.forEach(function (x) {
                var p = x.classList && (x.classList.contains("sl-shp") || x.classList.contains("sl-frame")) ? (prop === "stroke" ? "borderColor" : "backgroundColor") : prop;
                var from = getComputedStyle(x)[p === "backgroundColor" ? "backgroundColor" : p], f1 = {}, f2 = {}; f1[p] = from; f2[p] = o;
                var a = x.animate(e === "colorPulse" ? [f1, f2, f1] : [f1, f2], opts); running.push(a);
                a.onfinish = function () { a.cancel(); if (e !== "colorPulse" && !an.rewind) x.style[p] = o; var i = running.indexOf(a); if (i >= 0) running.splice(i, 1); };
            });
            return true;
        }
        // repeat until the next click / end of slide
        if (an.repeat === "next" || an.repeat === "end") {
            el.style.visibility = "";
            var inf = el.animate(SL.anFrames(an) || [{ opacity: 1 }, { opacity: 1 }], { duration: Math.max(300, (+an.dur || .5) * 1000), delay: it.delay * 1000, iterations: Infinity, easing: opts.easing });
            if (an.repeat === "next") running.push({ finish: function () { inf.cancel(); }, cancel: function () { inf.cancel(); } });
            return true;
        }
        // words or letters one after another
        if ((an.textBy === "word" || an.textBy === "letter") && (k === "in" || k === "out")) {
            var spans = splitText(el, an.textBy); if (!spans || !spans.length) return false;
            var fr = SL.anFrames(an) || [{ opacity: 0 }, { opacity: 1 }];
            if (fr.some(function (f) { return f.clipPath; })) fr = k === "out" ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }];
            var gap = it.dur * 1000 * .5 / spans.length, one = it.dur * 1000 * .5;
            el.style.visibility = "";
            spans.forEach(function (s, i) {
                var a = s.animate(fr, { duration: one, delay: it.delay * 1000 + i * gap, fill: "both", easing: opts.easing }); running.push(a);
                a.onfinish = function () { if (i === spans.length - 1 && k === "out") el.style.visibility = "hidden"; a.cancel(); if (k === "out") s.style.opacity = "0"; var j = running.indexOf(a); if (j >= 0) running.splice(j, 1); };
            });
            return true;
        }
        return false;
    };
    // after the animation: keep the new look (emphasis, motion), hide, or dim
    var KEEP = ["filter", "opacity", "scale", "rotate", "translate", "fontWeight", "textDecoration"];
    SL.anAfter = function (el, an, k) {
        if ((k === "em") && !an.rewind && !/^(pulse|teeter|wave|blink|flicker|shimmer|vHighlight|colorPulse|boldFlash)$/.test(an.effect)) {
            var f = SL.anFrames(an); if (f && f.length) { var last = f[f.length - 1]; KEEP.forEach(function (p) { if (last[p] != null) el.style[p] = last[p]; }); }
        }
        var after = an.after || "";
        if (after === "hide") el.style.visibility = "hidden";
        else if (after === "hideNext") hideNext.push(el);
        else if (/^#/.test(after)) [].slice.call(el.querySelectorAll(".sl-txt")).forEach(function (t) { t.style.color = after; });
    };

    // ---- Animations tab: gallery strip, ▾ for all, More effects window, effect options, Effect Options window
    function anBtn(a) { return "<button type='button' class='sl-fxb vk-rb-toggle k-" + a[2] + "' data-cmd='anim' data-arg='" + a[0] + "' title='" + esc(a[1]) + "'><i class='fa fa-" + a[3] + "'></i><span>" + esc(a[1]) + "</span></button>"; }
    function anGallery() {
        var html = "<div class='sl-fxg-h'>None</div><div class='sl-fxg-row'><button type='button' class='sl-fxb vk-rb-toggle' data-cmd='anim' data-arg='none'><i class='fa fa-ban'></i><span>None</span></button></div>";
        ["in", "em", "out", "path"].forEach(function (k) { html += "<div class='sl-fxg-h k-" + k + "'>" + KIND_NAMES[k] + "</div><div class='sl-fxg-row'>" + ANS.filter(function (a) { return a[2] === k && !a[5]; }).map(anBtn).join("") + "</div>"; });
        html += "<div class='sl-fxg-links'>" + [["in", "More entrance effects…"], ["em", "More emphasis effects…"], ["out", "More exit effects…"], ["path", "More motion paths…"]].map(function (x) { return "<button type='button' data-cmd='anMoreDlg' data-arg='" + x[0] + "'><i class='fa fa-star k-" + x[0] + "'></i> " + x[1] + "</button>"; }).join("") + "</div>";
        return html;
    }
    function drawAnStrip() {
        var g = document.getElementById("anGal"); if (!g) return;
        var keys = ["appear", "fade", "fly", "wipe", "zoom", "bounceIn", "pulse", "spin", "teeter", "fadeOut", "flyOut", "pLines"];
        g.innerHTML = "<button type='button' class='sl-fxb vk-rb-toggle' data-cmd='anim' data-arg='none'><i class='fa fa-ban'></i><span>None</span></button>" + keys.map(function (k) { return anBtn(AN_BY[k]); }).join("") +
            "<button type='button' class='sl-fxmore' data-cmd='anMore' data-keep title='All animations'><i class='fa fa-caret-down'></i></button>";
    }
    on("anMore", function () { var p = SL.popover(anchorOf("anMore"), anGallery(), "sl-fxpop"); if (p) markOn(p); });
    on("anMoreDlg", function (kind) {
        var d = document.getElementById("slAnMoreDialog"); if (!d) return;
        var list = ANS.filter(function (a) { return (a[2] === kind) || (kind === "path" && a[2] === "path"); }), groups = {};
        list.forEach(function (a) { var g = a[6] || (a[2] === "path" ? "Motion paths" : "Basic"); (groups[g] = groups[g] || []).push(a); });
        var order = ["Basic", "Subtle", "Moderate", "Exciting", "Motion paths"];
        d.querySelector(".vk-dialog-titles h3").textContent = { in: "Change entrance effect", em: "Change emphasis effect", out: "Change exit effect", path: "Change motion path" }[kind];
        document.getElementById("anMoreBody").innerHTML = order.filter(function (g) { return groups[g]; }).map(function (g) {
            return "<div class='sl-more-h'>" + g + "</div><div class='sl-more-grid'>" + groups[g].map(function (a) { return "<button type='button' class='sl-more-it k-" + a[2] + "' data-pick-an='" + a[0] + "'><i class='fa fa-" + a[3] + "'></i>" + esc(a[1]) + "</button>"; }).join("") + "</div>";
        }).join("");
        if (!d.open) d.showModal();
    });
    document.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest("[data-pick-an]"); if (!b) return;
        document.querySelectorAll("[data-pick-an].on").forEach(function (x) { x.classList.remove("on"); }); b.classList.add("on");
        var pv = document.getElementById("anMorePreview");
        if (pv && pv.checked) VK.handlers.anim(b.getAttribute("data-pick-an"));
        else picked = b.getAttribute("data-pick-an");
    });
    var picked = null;
    on("anMoreOk", function () { var b = document.querySelector("[data-pick-an].on"); if (b && (!SL.box() || !SL.box().anim || SL.box().anim.effect !== b.getAttribute("data-pick-an"))) VK.handlers.anim(b.getAttribute("data-pick-an")); VK.closeDialog(document.getElementById("slAnMoreDialog")); });
    // picking an animation keeps the box's options where they still fit; Custom path asks for points
    var baseAnim = VK.handlers.anim;
    on("anim", function (eff) {
        if (eff === "pCustom") { startCustomPath(); return; }
        baseAnim(eff);
        SL.selBoxes().forEach(function (b) { if (b.anim && b.anim.effect === eff) { var o = aOpts(eff); if (o && !o.some(function (q) { return q[0] === (b.anim.opt || b.anim.dir); })) b.anim.opt = o[0][0]; if (AN_BY[eff] && AN_BY[eff][2] === "path" && !b.anim.dur) b.anim.dur = 2; } });
        drawPathOverlay();
    });
    on("animDir", function (v) {
        var l = SL.selBoxes().filter(function (b) { return b.anim; }); if (!l.length) { VK.toast("Give the box an animation first."); return; }
        SL.mark(); l.forEach(function (b) { b.anim.opt = v; b.anim.dir = v; }); SL.changed(); SL.refresh(); drawPathOverlay();
        if (VK.handlers.previewAnimSel) VK.handlers.previewAnimSel();
    });
    on("anOptions", function () {
        var b = SL.box(), an = b && b.anim;
        if (!an) { SL.popover(anchorOf("anOptions"), "<p class='sl-pop-note'>Select a box with an animation first.</p>", "sl-optpop"); return; }
        var o = aOpts(an.effect), cur = aOpt(an);
        var html = "<div class='sl-pop-h'>" + esc(SL.AN_NAMES[an.effect] || "") + "</div>" + (o ? o.map(function (q) {
            var sw = /^#/.test(q[0]) ? "<i class='sl-sw' style='background:" + q[0] + "'></i>" : "<i class='fa fa-" + q[2] + "'></i>";
            return "<button type='button' class='sl-optrow" + (cur === q[0] ? " on" : "") + "' data-cmd='animDir' data-arg='" + esc(q[0]) + "'>" + sw + "<span>" + q[1] + "</span></button>";
        }).join("") : "<p class='sl-pop-note'>This effect has no direction or shape to pick.</p>");
        if (AN_BY[an.effect] && AN_BY[an.effect][2] === "path") html += "<button type='button' class='sl-optrow' data-cmd='anReverse'><i class='fa fa-exchange'></i><span>Reverse path direction</span></button>";
        html += "<div class='sl-pop-sep'></div><button type='button' class='sl-optrow' data-cmd='anDialog'><i class='fa fa-sliders'></i><span>More options… (sound, after, text, repeat)</span></button>";
        SL.popover(anchorOf("anOptions"), html, "sl-optpop");
    });
    on("anReverse", function () { var l = SL.selBoxes().filter(function (b) { return b.anim; }); if (!l.length) return; SL.mark(); l.forEach(function (b) { b.anim.reverse = !b.anim.reverse; }); SL.changed(); drawPathOverlay(); });
    on("anSound", function (v) {
        var l = SL.selBoxes().filter(function (b) { return b.anim; }); if (!l.length) { VK.toast("Give the box an animation first."); SL.refresh(); return; }
        var apply = function (src, name) { SL.mark(); l.forEach(function (b) { b.anim.sound = v || ""; if (src) { b.anim.soundSrc = src; b.anim.soundName = name; } else if (v !== "custom") { delete b.anim.soundSrc; } }); SL.changed(); if (v) playSound(v, src || (l[0].anim.soundSrc), false); };
        if (v === "custom") { pickSound(apply); return; } apply();
    });
    // the Effect Options window
    on("anDialog", function () {
        var b = SL.box(), an = b && b.anim; if (!an) { VK.toast("Select a box with an animation first."); return; }
        var d = document.getElementById("slAnFxDialog"); if (!d) return;
        var o = aOpts(an.effect), set = function (id, v) { var el = document.getElementById(id); if (!el) return; if (el.type === "checkbox") el.checked = !!v; else el.value = v == null ? "" : v; };
        var opt = document.getElementById("afxOpt"); opt.innerHTML = o ? o.map(function (q) { return "<option value='" + esc(q[0]) + "'>" + esc(q[1]) + "</option>"; }).join("") : "<option value=''>(none)</option>"; opt.disabled = !o;
        document.getElementById("afxName").textContent = (SL.AN_NAMES[an.effect] || "") + " · " + KIND_NAMES[AN_BY[an.effect] ? AN_BY[an.effect][2] : "in"];
        document.getElementById("afxSound").innerHTML = soundOptions(true);
        set("afxOpt", aOpt(an)); set("afxSmoothS", an.smoothStart); set("afxSmoothE", an.smoothEnd); set("afxBounce", an.bounceEnd); set("afxSound", an.sound || "");
        set("afxAfter", /^#/.test(an.after || "") ? "dim" : an.after || ""); set("afxDim", /^#/.test(an.after || "") ? an.after : "#9AA0B5");
        set("afxText", an.textBy || "all"); set("afxStart", an.start || "click"); set("afxDelay", an.delay || 0); set("afxDur", an.dur || .5); set("afxRepeat", an.repeat || ""); set("afxRewind", an.rewind);
        if (!d.open) d.showModal();
    });
    on("anDialogOk", function () {
        var l = SL.selBoxes().filter(function (b) { return b.anim; }); if (!l.length) return;
        var g = function (id) { var el = document.getElementById(id); return el ? (el.type === "checkbox" ? el.checked : el.value) : null; };
        var snd = g("afxSound"), fin = function (src, name) {
            SL.mark();
            l.forEach(function (b) {
                var a = b.anim; if (g("afxOpt")) { a.opt = g("afxOpt"); a.dir = a.opt; }
                a.smoothStart = g("afxSmoothS"); a.smoothEnd = g("afxSmoothE"); a.bounceEnd = g("afxBounce");
                a.sound = snd; if (src) { a.soundSrc = src; a.soundName = name; } else if (snd !== "custom") delete a.soundSrc;
                var af = g("afxAfter"); a.after = af === "dim" ? g("afxDim") : af;
                a.textBy = g("afxText") === "all" ? "" : g("afxText"); a.start = g("afxStart"); a.delay = Math.max(0, parseFloat(g("afxDelay")) || 0); a.dur = Math.max(.05, parseFloat(g("afxDur")) || .5);
                a.repeat = g("afxRepeat"); a.rewind = g("afxRewind");
            });
            SL.changed(); SL.refresh(); VK.closeDialog(document.getElementById("slAnFxDialog")); drawPathOverlay();
        };
        if (snd === "custom" && !l[0].anim.soundSrc) pickSound(fin); else fin();
    });
    on("anSoundTry", function () { var v = document.getElementById("afxSound").value, b = SL.box(); playSound(v, b && b.anim && b.anim.soundSrc, false); });

    // ---- custom motion path: click points on the slide, double-click (or Enter) to finish
    var drawing = null;
    function startCustomPath() {
        var b = SL.box(); if (!b) { VK.toast("Select a box on the slide first, then pick an animation."); return; }
        VK.closeRibbonMenus(); closePop(); SL.stopEdit(true);
        drawing = { b: b, pts: [[0, 0]], ox: b.x + b.w / 2, oy: b.y + b.h / 2 };
        SL.stage.classList.add("sl-pathdraw");
        VK.toast("Click to add points to the path, then double-click (or press Enter) to finish. Esc cancels.", "info", { duration: 6000 });
        drawPathOverlay();
    }
    function endCustomPath(ok) {
        var d = drawing; drawing = null; SL.stage.classList.remove("sl-pathdraw");
        if (ok && d && d.pts.length > 1) {
            SL.mark(); var s = SL.slide(), old = d.b.anim || {};
            d.b.anim = { effect: "pCustom", path: d.pts, start: old.start || "click", dur: old.dur && old.effect && old.effect.charAt(0) === "p" ? old.dur : 2, delay: old.delay || 0, order: old.order || (s.boxes.reduce(function (m, x) { return x.anim ? Math.max(m, x.anim.order || 0) : m; }, 0) + 1) };
            SL.commit();
        }
        drawPathOverlay();
    }
    SL.stage.addEventListener("mousedown", function (e) {
        if (!drawing) return; e.preventDefault(); e.stopPropagation();
        var p = SL.pct(e); drawing.pts.push([+(p.x - drawing.ox).toFixed(2), +(p.y - drawing.oy).toFixed(2)]); drawPathOverlay();
    }, true);
    SL.stage.addEventListener("dblclick", function (e) { if (!drawing && !SL.stage.classList.contains("sl-pathdraw")) return; e.preventDefault(); e.stopPropagation(); if (drawing) { drawing.pts.pop(); endCustomPath(true); } }, true);
    document.addEventListener("keydown", function (e) { if (!drawing) return; if (e.key === "Enter") { e.preventDefault(); endCustomPath(true); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); endCustomPath(false); } }, true);
    // the path drawn on the slide for the selected box, while Animations is open (green start, red end)
    function drawPathOverlay() {
        var sl = SL.slideEl(); if (!sl) return;
        var old = sl.querySelector(".sl-pathsvg"); if (old) old.remove();
        var tabOpen = document.querySelector('.vk-ribbon-tab.active[data-tab="animations"]');
        var w = W(), h = Hh(), list = [];
        if (drawing) list.push({ b: drawing.b, pts: drawing.pts.map(function (p) { return [p[0] / 100 * w, p[1] / 100 * h]; }) });
        else if (tabOpen) SL.slide().boxes.forEach(function (b, i) { if (b.anim && AN_BY[b.anim.effect] && AN_BY[b.anim.effect][2] === "path" && SL.sel.indexOf(i) >= 0) list.push({ b: b, pts: pathPts(b.anim, b) }); });
        if (!list.length) return;
        var svg = "<svg class='sl-pathsvg' viewBox='0 0 " + w + " " + h + "'>";
        list.forEach(function (x) {
            var cx = (x.b.x + x.b.w / 2) / 100 * w, cy = (x.b.y + x.b.h / 2) / 100 * h, d = x.pts.map(function (p, i) { return (i ? "L" : "M") + (cx + p[0]).toFixed(1) + " " + (cy + p[1]).toFixed(1); }).join("");
            var e = x.pts[x.pts.length - 1];
            svg += "<path d='" + d + "' class='pl'/><circle cx='" + cx + "' cy='" + cy + "' r='6' class='ps'/><circle cx='" + (cx + e[0]) + "' cy='" + (cy + e[1]) + "' r='6' class='pe'/>";
        });
        sl.insertAdjacentHTML("beforeend", svg + "</svg>");
    }
    SL.drawPathOverlay = drawPathOverlay;

    // ---- keep the ribbon in step
    SL.refreshers.push(function () {
        markOn();
        var t = SL.slide().transition || {}, ts = document.getElementById("trSound"), tl = document.getElementById("trSoundLoop");
        if (ts && document.activeElement !== ts) ts.value = t.sound || "";
        if (tl) tl.checked = !!t.soundLoop;
        var b = SL.box(), as = document.getElementById("anSound"); if (as && document.activeElement !== as) as.value = b && b.anim ? b.anim.sound || "" : "";
        drawPathOverlay();
    });
    var baseOnStage = SL.onStage; SL.onStage = function () { if (baseOnStage) baseOnStage(); setTimeout(drawPathOverlay, 0); };
    document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest(".vk-ribbon-tabs, [role=tablist]")) setTimeout(drawPathOverlay, 30); });

    drawTrStrip(); drawAnStrip();
    ["trSound", "anSound"].forEach(function (id) { var s = document.getElementById(id); if (s) s.innerHTML = soundOptions(id === "trSound"); });
})();
