/* Vishwaroopa Slides · v53: a smarter Morph (shapes glide, turn and change colour; words or letters fly to their new
   places), Design ideas that read the slide (pictures, lists, big numbers, section slides), the presenter coach
   (pace, filler words, reading the slide aloud, a report at the end), subtitle language and position, and the
   accessibility checker's Slides rules. Own design and wording. ES5 only. */
(function () {
    "use strict";
    var SL = window.SL; if (!SL) return;
    var on = VK.on, esc = SL.esc, deck = function () { return SL.deck; };
    var EASE = "cubic-bezier(.4,0,.2,1)";

    // ================================================================== Morph, done properly
    function boxes(layer) { return [].slice.call(layer.querySelectorAll(".sl-box")); }
    function txt(b) { var t = b.querySelector(".sl-txt"); return t ? t.textContent.replace(/\s+/g, " ").trim() : ""; }
    function srcOf(b) { var i = b.querySelector("img"); return i ? i.getAttribute("src") || "" : ""; }
    function kindOf(b) { var m = /\bk-(\w+)/.exec(b.className); return m ? m[1] : ""; }
    function rotOf(b) { var m = /rotate\((-?[\d.]+)deg\)/.exec(b.style.transform || ""); return m ? +m[1] : 0; }
    function geo(b) { return { x: b.offsetLeft, y: b.offsetTop, w: Math.max(1, b.offsetWidth), h: Math.max(1, b.offsetHeight) }; }
    function splitText(el, chars) {
        var out = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), list = [], n;
        while ((n = w.nextNode())) if (n.data.trim()) list.push(n);
        list.forEach(function (t) {
            var parts = chars ? t.data.split("") : t.data.split(/(\s+)/), f = document.createDocumentFragment();
            parts.forEach(function (p) { if (!p) return; if (/^\s+$/.test(p)) { f.appendChild(document.createTextNode(p)); return; } var s = document.createElement("span"); s.className = "slp-w"; s.textContent = p; f.appendChild(s); out.push(s); });
            t.parentNode.replaceChild(f, t);
        });
        return out;
    }
    function morph(o, n, t, ms, done) {
        var mode = t && (t.dir === "words" || t.dir === "chars") ? t.dir : "objects", list = [], ob = boxes(o), used = [], hidden = [];
        var a = function (el, k, opt) { var x = el.animate(k, opt); list.push(x); return x; };
        var scale = (n.getBoundingClientRect().width / Math.max(1, n.offsetWidth)) || 1;
        function find(b) {
            var id = b.getAttribute("data-id"), tx = txt(b), sr = srcOf(b), k = kindOf(b), g = geo(b);
            function free(x) { return used.indexOf(x) < 0; }
            return ob.filter(function (x) { return free(x) && x.getAttribute("data-id") === id; })[0] ||
                (tx && ob.filter(function (x) { return free(x) && txt(x) === tx; })[0]) ||
                (sr && ob.filter(function (x) { return free(x) && srcOf(x) === sr; })[0]) ||
                ob.filter(function (x) { if (!free(x) || kindOf(x) !== k || k === "text") return false; var h = geo(x); return Math.abs(h.w / g.w - 1) < 1.5 && x.className.replace(/\s+(sel|is-\w+)/g, "") === b.className.replace(/\s+(sel|is-\w+)/g, ""); })[0] || null;
        }
        boxes(n).forEach(function (b) {
            var m = find(b);
            if (!m) { a(b, [{ opacity: 0, scale: ".94" }, { opacity: 0, scale: ".94", offset: .35 }, { opacity: 1, scale: "1" }], { duration: ms, easing: EASE, fill: "both" }); return; }
            used.push(m);
            var g0 = geo(m), g1 = geo(b), dx = (g0.x + g0.w / 2) - (g1.x + g1.w / 2), dy = (g0.y + g0.h / 2) - (g1.y + g1.h / 2), dr = rotOf(m) - rotOf(b);
            var same = m.innerHTML === b.innerHTML && m.getAttribute("style").replace(/left|top|width|height|transform/g, "") === b.getAttribute("style").replace(/left|top|width|height|transform/g, "");
            if (mode !== "objects" && txt(b) && txt(m) && txt(b) !== txt(m)) {
                // words (or letters) that appear on both slides fly from where they were; the rest fade in
                var nw = splitText(b.querySelector(".sl-txt") || b, mode === "chars"), ow = splitText(m.querySelector(".sl-txt") || m, mode === "chars"), taken = [];
                nw.forEach(function (s, i) {
                    var hit = null; for (var j = 0; j < ow.length; j++) if (taken.indexOf(j) < 0 && ow[j].textContent === s.textContent) { hit = j; break; }
                    if (hit == null) { a(s, [{ opacity: 0 }, { opacity: 0, offset: .45 }, { opacity: 1 }], { duration: ms, fill: "both" }); return; }
                    taken.push(hit); var r0 = ow[hit].getBoundingClientRect(), r1 = s.getBoundingClientRect();
                    ow[hit].style.visibility = "hidden";
                    s.style.display = "inline-block";
                    a(s, [{ translate: ((r0.left - r1.left) / scale) + "px " + ((r0.top - r1.top) / scale) + "px", scale: String(r0.height / Math.max(1, r1.height)) }, { translate: "0 0", scale: "1" }], { duration: ms, easing: EASE, fill: "both", delay: Math.min(120, i * 6) });
                });
                return;
            }
            m.style.visibility = "hidden"; hidden.push(m);
            var k0 = { translate: dx + "px " + dy + "px", scale: (g0.w / g1.w) + " " + (g0.h / g1.h), rotate: dr + "deg" }, k1 = { translate: "0 0", scale: "1 1", rotate: "0deg" };
            if (same) { a(b, [k0, k1], { duration: ms, easing: EASE, fill: "both" }); return; }
            // looks different (colour, shape, words): the old look melts into the new one while both glide
            var ghost = m.cloneNode(true); ghost.style.visibility = ""; ghost.classList.add("slp-ghost"); b.parentNode.insertBefore(ghost, b.nextSibling);
            var r1n = rotOf(b) - rotOf(m);
            a(ghost, [{ translate: "0 0", scale: "1 1", rotate: "0deg", opacity: 1 }, { translate: (-dx) + "px " + (-dy) + "px", scale: (g1.w / g0.w) + " " + (g1.h / g0.h), rotate: r1n + "deg", opacity: 0 }], { duration: ms, easing: EASE, fill: "both" });
            a(b, [Object.assign({ opacity: 0 }, k0), Object.assign({ opacity: 1 }, k1)], { duration: ms, easing: EASE, fill: "both" });
            hidden.push(ghost);
        });
        o.style.zIndex = 1; n.style.zIndex = 2;
        var sl = n.querySelector(".sl-slide"), os = o.querySelector(".sl-slide");
        if (sl && os) { var c0 = getComputedStyle(os).backgroundColor, c1 = getComputedStyle(sl).backgroundColor; if (c0 !== c1) a(sl, [{ backgroundColor: c0 }, { backgroundColor: c1 }], { duration: ms, fill: "both" }); }
        a(o, [{ opacity: 1 }, { opacity: 0 }], { duration: ms * .8, fill: "both" });
        setTimeout(function () {
            list.forEach(function (x) { try { x.cancel(); } catch (e) { } });
            hidden.forEach(function (x) { if (x.classList.contains("slp-ghost")) x.remove(); else x.style.visibility = ""; });
            if (o.parentNode) o.remove();
            n.style.visibility = ""; n.style.zIndex = "";
            if (done) done();
        }, ms + 40);
    }
    if (SL.trFx) SL.trFx.morph = morph;
    // pictures can fill their frame (used by Design ideas)
    SL.boxHooks.push(function (b, mode, o) { if (b.cover) o.cls += " slp-cover"; });

    // ================================================================== Design ideas that read the slide
    function plainOf(html) { var d = document.createElement("div"); d.innerHTML = html || ""; return d.textContent.replace(/\s+/g, " ").trim(); }
    function itemsOf(html) {
        var d = document.createElement("div"); d.innerHTML = html || "";
        var li = [].slice.call(d.querySelectorAll("li")).map(function (x) { return x.textContent.trim(); }).filter(Boolean);
        if (li.length) return li;
        return [].slice.call(d.querySelectorAll("p,div")).map(function (x) { return x.textContent.trim(); }).filter(Boolean);
    }
    var BIG = /(₹\s?[\d,.]+\s?(?:cr|crore|lakh|k|m|bn)?|[$€£]\s?[\d,.]+\s?[kmb]?n?|\b\d[\d,.]*\s?%|\b\d[\d,.]*\s?(?:x|×|crore|lakh|million|billion)\b)/i;
    function ideas(s) {
        var base = JSON.parse(JSON.stringify(s)), all = base.boxes.filter(function (b) { return !b.deco; });
        var title = all.filter(function (b) { return b.role === "title" || b.role === "ctitle"; })[0] || all.filter(function (b) { return b.kind === "text"; })[0];
        var bodies = all.filter(function (b) { return b !== title && (b.kind === "text") && plainOf(b.html); });
        var pic = all.filter(function (b) { return b.kind === "image" && b.src; })[0];
        var body = bodies[0], items = body ? itemsOf(body.html) : [], text = bodies.map(function (b) { return plainOf(b.html); }).join(" "), num = BIG.exec((title ? plainOf(title.html) : "") + " " + text);
        var out = [];
        function make(name, fn) {
            var c = JSON.parse(JSON.stringify(base)); c.background = null;
            var T = c.boxes.filter(function (b) { return title && b.id === title.id; })[0], B = c.boxes.filter(function (b) { return body && b.id === body.id; })[0], P = c.boxes.filter(function (b) { return pic && b.id === pic.id; })[0];
            var others = c.boxes.filter(function (b) { return b !== T && b !== B && b !== P && !b.deco; });
            c.boxes = c.boxes.filter(function (b) { return !b.deco; });
            [T, B].forEach(function (b) { if (b) { b.color = null; b.align = null; b.valign = null; b.fill = b.kind === "text" ? null : b.fill; b.cols = null; } });
            var deco = [], extra = [];
            var ctx = {
                put: function (b, x, y, w, h, more) { if (!b) return; b.x = x; b.y = y; b.w = w; b.h = h; b.rot = 0; for (var k in more || {}) b[k] = more[k]; },
                deco: function (shape, x, y, w, h, fill, more) { var b = { id: SL.uid(), deco: true, kind: "shape", shape: shape, x: x, y: y, w: w, h: h, fill: fill, html: "", fontSize: 18, rot: 0, opacity: 1 }; for (var k in more || {}) b[k] = more[k]; deco.push(b); return b; },
                text: function (html, x, y, w, h, more) { var b = { id: SL.uid(), kind: "text", x: x, y: y, w: w, h: h, html: html, fontSize: 20, rot: 0, opacity: 1 }; for (var k in more || {}) b[k] = more[k]; extra.push(b); return b; },
                drop: function (b) { c.boxes = c.boxes.filter(function (x) { return x !== b; }); }
            };
            if (fn(ctx, T, B, P, c) === false) return;
            // anything else on the slide keeps its place but goes on top
            others.forEach(function (b) { b.x = Math.min(b.x, 96); });
            c.boxes = deco.concat(c.boxes).concat(extra);
            out.push({ name: name, slide: c });
        }
        var hasBody = !!body, tSize = title ? title.fontSize : 40;
        if (pic) {
            make("Picture on the right", function (x, T, B, P) { x.put(P, 52, 0, 48, 100, { cover: true }); x.put(T, 5, 10, 42, 20, { valign: "bottom" }); x.put(B, 5, 34, 42, 56); x.deco("rect", 5, 31, 8, .9, "var(--acc)"); });
            make("Picture on the left", function (x, T, B, P) { x.put(P, 0, 0, 48, 100, { cover: true }); x.put(T, 53, 10, 42, 20, { valign: "bottom" }); x.put(B, 53, 34, 42, 56); x.deco("rect", 53, 31, 8, .9, "var(--acc)"); });
            make("Picture fills the slide", function (x, T, B, P) { x.put(P, 0, 0, 100, 100, { cover: true }); x.deco("rect", 0, 60, 100, 40, "rgba(12,14,30,.62)"); x.put(T, 6, 63, 88, 15, { color: "#FFFFFF" }); x.put(B, 6, 78, 88, 18, { color: "#E8EAF6" }); });
            make("Framed picture", function (x, T, B, P) { x.deco("round", 60, 17, 36, 70, "var(--acc2)", { opacity: .35 }); x.put(P, 56, 12, 36, 70, { cover: true, shadow: true }); x.put(T, 6, 12, 46, 20); x.put(B, 6, 36, 46, 52); });
            make("Picture band on top", function (x, T, B, P) { x.put(P, 0, 0, 100, 48, { cover: true }); x.put(T, 6, 52, 88, 16); x.put(B, 6, 68, 88, 28); });
        }
        if (num && hasBody) make("The big number", function (x, T, B) {
            x.text("<p>" + esc(num[0].trim()) + "</p>", 6, 18, 50, 48, { fontSize: 120, bold: true, color: "var(--acc)", valign: "middle" });
            x.put(T, 58, 18, 36, 20, { valign: "bottom" }); x.put(B, 58, 40, 36, 46, { fontSize: Math.min(B.fontSize || 22, 22) }); x.deco("rect", 58, 38, 8, .9, "var(--acc2)");
        });
        if (items.length >= 2 && items.length <= 6) {
            make("Cards", function (x, T, B) {
                x.put(T, 6, 8, 88, 16); x.drop(B);
                var n = items.length, cols = n <= 3 ? n : n === 4 ? 2 : 3, rows = Math.ceil(n / cols), gw = 88 / cols, gh = Math.min(30, 64 / rows);
                items.forEach(function (it, i) {
                    var c = i % cols, r = Math.floor(i / cols), X = 6 + c * gw, Y = 30 + r * (gh + 3);
                    x.deco("round", X, Y, gw - 2.5, gh, i % 2 ? "var(--acc2)" : "var(--acc)", { opacity: 1 });
                    x.text("<p>" + esc(it) + "</p>", X + 2, Y + 2, gw - 6.5, gh - 4, { color: "#FFFFFF", fontSize: n > 4 ? 16 : 19, valign: "middle" });
                });
            });
            make("Numbered steps", function (x, T, B) {
                x.put(T, 6, 8, 88, 16); x.drop(B);
                var n = items.length, gw = 88 / n;
                x.deco("rect", 6 + gw / 2, 41.5, 88 - gw, .6, "var(--acc)", { opacity: .5 });
                items.forEach(function (it, i) {
                    var X = 6 + i * gw;
                    x.deco("ellipse", X + gw / 2 - 4.5, 34, 9, 15, i % 2 ? "var(--acc2)" : "var(--acc)");
                    x.text("<p>" + (i + 1) + "</p>", X + gw / 2 - 4.5, 34, 9, 15, { color: "#FFFFFF", fontSize: 26, bold: true, align: "center", valign: "middle" });
                    x.text("<p>" + esc(it) + "</p>", X + 1, 54, gw - 2, 36, { fontSize: n > 4 ? 15 : 18, align: "center" });
                });
            });
        }
        if (hasBody) {
            make("Centred", function (x, T, B) { x.put(T, 8, 10, 84, 18, { align: "center" }); x.put(B, 12, 34, 76, 56, { align: "center" }); x.deco("rect", 44, 29, 12, 1, "var(--acc)"); });
            make("Band on top", function (x, T, B) { x.deco("rect", 0, 0, 100, 24, "var(--acc)"); x.put(T, 6, 4, 88, 16, { color: "#ffffff" }); x.put(B, 6, 30, 88, 62); });
            make("Panel on the left", function (x, T, B) { x.deco("rect", 0, 0, 34, 100, "var(--acc)"); x.put(T, 4, 12, 26, 56, { color: "#ffffff", valign: "top" }); x.put(B, 40, 12, 54, 78); });
            make("Panel on the right", function (x, T, B) { x.deco("rect", 66, 0, 34, 100, "gradient"); x.put(T, 6, 10, 56, 18); x.put(B, 6, 32, 56, 58); });
            make("Corner circle", function (x, T, B) { x.deco("ellipse", 68, -30, 52, 86, "var(--acc2)", { opacity: .22 }); x.deco("ellipse", 82, 62, 26, 46, "var(--acc)", { opacity: .14 }); x.put(T, 6, 10, 70, 18); x.put(B, 6, 32, 64, 58); });
            make("Rule on the left", function (x, T, B) { x.deco("rect", 5, 12, .8, 76, "var(--acc)"); x.put(T, 8, 10, 84, 18); x.put(B, 8, 32, 84, 58); });
            make("White card", function (x, T, B, P, c) { c.background = "linear-gradient(150deg,var(--acc) 0%,var(--acc2) 100%)"; x.deco("round", 5, 7, 90, 86, "#FFFFFF", { shadow: true }); x.put(T, 10, 12, 80, 16, { color: "#1F2238" }); x.put(B, 10, 30, 80, 58, { color: "#3B3F5C" }); });
            make("Night", function (x, T, B, P, c) { c.background = "linear-gradient(150deg,#141632 0%,#2B2F86 100%)"; x.put(T, 8, 10, 84, 18, { color: "#ffffff" }); x.put(B, 8, 32, 84, 58, { color: "#E3E5F2" }); x.deco("rect", 8, 29, 10, 1, "var(--acc2)"); });
            if (items.length >= 4) make("Two columns", function (x, T, B) { x.put(T, 6, 8, 88, 18); x.put(B, 6, 30, 88, 62, { cols: 2 }); x.deco("rect", 6, 27, 10, .9, "var(--acc)"); });
        } else if (title) {
            make("Big statement", function (x, T) { x.deco("ellipse", 62, -20, 56, 96, "var(--acc)", { opacity: .16 }); x.put(T, 8, 26, 76, 48, { fontSize: Math.max(tSize, 54), valign: "middle" }); x.deco("rect", 8, 76, 12, 1.2, "var(--acc2)"); });
            make("Section break", function (x, T, B, P, c) { c.background = "linear-gradient(135deg,var(--acc),var(--acc2))"; x.put(T, 8, 30, 84, 40, { color: "#FFFFFF", align: "center", valign: "middle", fontSize: Math.max(tSize, 50) }); });
            make("Left bar", function (x, T) { x.deco("rect", 0, 0, 3, 100, "var(--acc)"); x.put(T, 10, 30, 80, 40, { valign: "middle", fontSize: Math.max(tSize, 48) }); });
        }
        return out;
    }
    SL.designIdeas = ideas;
    var IDEAS = [];
    on("designIdeas", function () {
        SL.stopEdit();
        var s = SL.slide(), box = document.getElementById("ideasList"); if (!box) return;
        IDEAS = ideas(s);
        box.innerHTML = IDEAS.length ? IDEAS.map(function (x, n) { return "<button type='button' data-idea2='" + n + "' title='" + esc(x.name) + "'><div class='sl-thumb-box' style='aspect-ratio:" + SL.W() + "/" + SL.H + "'>" + SL.slideHtml(x.slide, "thumb") + "</div><small class='slp-iname'>" + esc(x.name) + "</small></button>"; }).join("")
            : "<p class='vk-muted'>Type a title (and some text, or add a picture) and ideas will show up here.</p>";
        box.classList.add("slp-ideas");
        SL.dlg("ideasDialog");
        requestAnimationFrame(function () { SL.scaleThumbs(box); });
    });
    var il = document.getElementById("ideasList");
    if (il) il.addEventListener("click", function (e) {
        var b = e.target.closest("[data-idea2]"); if (!b) return;
        var x = IDEAS[+b.getAttribute("data-idea2")]; if (!x) return;
        SL.mark(); deck().slides[SL.cur] = x.slide; x.slide.id = SL.slide().id || x.slide.id; SL.close("ideasDialog"); SL.sel = []; SL.draw(); SL.changed();
        IDEAS = [];
    });

    // ================================================================== subtitles: language, place and size
    var CAP_LANGS = [["en-IN", "English (India)"], ["en-US", "English (US)"], ["en-GB", "English (UK)"], ["hi-IN", "हिन्दी Hindi"], ["bn-IN", "বাংলা Bengali"], ["ta-IN", "தமிழ் Tamil"], ["te-IN", "తెలుగు Telugu"], ["mr-IN", "मराठी Marathi"], ["gu-IN", "ગુજરાતી Gujarati"], ["kn-IN", "ಕನ್ನಡ Kannada"], ["ml-IN", "മലയാളം Malayalam"], ["pa-IN", "ਪੰਜਾਬੀ Punjabi"], ["ur-IN", "اردو Urdu"]];
    function capSet() { try { return JSON.parse(localStorage.getItem("vk-sl-cap") || "{}"); } catch (e) { return {}; } }
    function capSave(o) { try { localStorage.setItem("vk-sl-cap", JSON.stringify(o)); } catch (e) { } applyCap(); }
    function applyCap() { var c = capSet(), el = document.getElementById("showCap"); SL.capLang = c.lang || "en-IN"; if (el) el.className = "sl-show-cap slp-cap-" + (c.pos || "bottom") + " slp-cap-" + (c.size || "m"); }
    applyCap();
    on("capLang", function (v) { var c = capSet(); c.lang = v; capSave(c); VK.toast("Subtitles: " + (CAP_LANGS.filter(function (x) { return x[0] === v; })[0] || [0, v])[1] + ".", "info"); });
    on("capPos", function (v) { var c = capSet(); c.pos = v; capSave(c); });
    on("capSize", function (v) { var c = capSet(); c.size = v; capSave(c); });
    var omo = VK.onMenuOpen;
    VK.onMenuOpen = function (wrap) {
        if (omo) omo.apply(this, arguments);
        var host = wrap && wrap.querySelector && wrap.querySelector("[data-slp-cap]"); if (!host) return;
        var c = capSet(), lang = c.lang || "en-IN", pos = c.pos || "bottom", size = c.size || "m";
        host.innerHTML = "<div class='vk-rmenu-head'>Spoken language</div><div class='slp-langs'>" + CAP_LANGS.map(function (l) { return "<button type='button' class='vk-rmi" + (l[0] === lang ? " on" : "") + "' data-cmd='capLang' data-arg='" + l[0] + "'><i class='fa fa-" + (l[0] === lang ? "check" : "language") + " fa-fw'></i><span>" + esc(l[1]) + "</span></button>"; }).join("") + "</div>" +
            "<div class='vk-rmenu-head'>Where</div><div class='slp-chips'>" + [["bottom", "Bottom"], ["top", "Top"], ["over", "Over the slide"]].map(function (p) { return "<button type='button' class='" + (p[0] === pos ? "on" : "") + "' data-cmd='capPos' data-arg='" + p[0] + "'>" + p[1] + "</button>"; }).join("") + "</div>" +
            "<div class='vk-rmenu-head'>Size</div><div class='slp-chips'>" + [["s", "Small"], ["m", "Medium"], ["l", "Large"]].map(function (p) { return "<button type='button' class='" + (p[0] === size ? "on" : "") + "' data-cmd='capSize' data-arg='" + p[0] + "'>" + p[1] + "</button>"; }).join("") + "</div>" +
            "<p class='slp-note'>Your browser turns speech into text; Chrome and Edge send the sound to their own speech service to do it.</p>";
    };

    // ================================================================== presenter coach
    var FILLERS = ["um", "umm", "uh", "uhh", "er", "erm", "ah", "hmm", "like", "basically", "actually", "literally", "you know", "i mean", "sort of", "kind of", "so yeah", "right so", "matlab", "achha", "toh", "na"];
    var C = null;
    function words(t) { return (String(t || "").toLowerCase().match(/[a-zऀ-෿']+/g) || []); }
    function coachUi() {
        var el = document.getElementById("slpCoach");
        if (!el) { el = document.createElement("div"); el.id = "slpCoach"; el.className = "slp-coach"; (document.getElementById("show") || document.body).appendChild(el); }
        return el;
    }
    function paintCoach() {
        if (!C) return;
        var now = Date.now(), recent = C.stamps.filter(function (x) { return now - x.t < 30000; }), span = Math.max(8, Math.min(30, (now - (recent[0] ? recent[0].t : now)) / 1000));
        var wpm = recent.length ? Math.round(recent.reduce(function (s, x) { return s + x.n; }, 0) / span * 60) : 0, hint = "", cls = "ok";
        if (wpm > 175) { hint = "A little fast. Breathe, and let the slide land."; cls = "warn"; }
        else if (wpm && wpm < 90 && (now - C.t0) > 20000) { hint = "A bit slow. Pick up the pace a touch."; cls = "warn"; }
        if (C.lastFill && now - C.lastFill.t < 4000) { hint = "Heard “" + C.lastFill.w + "”. A short pause works better."; cls = "warn"; }
        if (C.reading && now - C.reading < 6000) { hint = "Sounds like reading the slide. Say it in your own words."; cls = "warn"; }
        var fills = Object.keys(C.fill).reduce(function (s, k) { return s + C.fill[k]; }, 0);
        coachUi().innerHTML = "<div class='slp-c-h'><i class='fa fa-microphone'></i> Coach</div><div class='slp-c-row'><b class='" + (wpm > 175 || (wpm && wpm < 90) ? "warn" : "") + "'>" + (wpm || "–") + "</b><small>words / min</small></div><div class='slp-c-row'><b>" + fills + "</b><small>filler words</small></div>" + (hint ? "<p class='" + cls + "'>" + esc(hint) + "</p>" : "<p class='ok'>Sounding good.</p>");
    }
    function slideWords(idx) { var s = deck().slides[idx]; if (!s) return []; var d = document.createElement("div"); d.innerHTML = s.boxes.map(function (b) { return b.html || ""; }).join(" "); return words(d.textContent); }
    function heard(text, idx) {
        if (!C) return;
        var w = words(text); if (!w.length) return;
        C.stamps.push({ t: Date.now(), n: w.length });
        var per = C.slides[idx] = C.slides[idx] || { words: [], t: 0 };
        per.words = per.words.concat(w);
        var joined = " " + w.join(" ") + " ";
        FILLERS.forEach(function (f) { var re = new RegExp(" " + f + " ", "g"), m = joined.match(re); if (m) { C.fill[f] = (C.fill[f] || 0) + m.length; C.lastFill = { t: Date.now(), w: f }; } });
        // reading the slide: a run of six of the slide's own words in a row
        var sw = slideWords(idx).join(" ");
        for (var i = 0; i + 6 <= w.length; i++) if (sw.indexOf(w.slice(i, i + 6).join(" ")) >= 0) { C.reading = Date.now(); per.read = (per.read || 0) + 1; break; }
        paintCoach();
    }
    function startCoach() {
        var R = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!R) { VK.toast("The coach needs speech recognition, which this browser doesn't have. Try Chrome or Edge.", "info"); return; }
        C = { t0: Date.now(), stamps: [], fill: {}, slides: {}, cur: 0, enterT: Date.now(), times: {}, rec: null };
        SL.startShow({ from: "start", rehearse: true, presenter: false });
        var cap = document.getElementById("showCap");
        try {
            var rec = C.rec = new R(); rec.continuous = true; rec.interimResults = true; rec.lang = SL.capLang || "en-IN";
            rec.onresult = function (e) {
                var live = "";
                for (var i = e.resultIndex; i < e.results.length; i++) { if (e.results[i].isFinal) heard(e.results[i][0].transcript, C.cur); else live += e.results[i][0].transcript; }
                if (cap && C.captions) { cap.textContent = live || (e.results[e.results.length - 1][0].transcript); cap.hidden = false; }
            };
            rec.onerror = function (e) { if (e.error === "not-allowed" || e.error === "service-not-allowed") { VK.toast("The microphone is blocked, so the coach can't listen. Allow it in the browser's address bar.", "warning"); } };
            rec.onend = function () { if (C && C.rec === rec) try { rec.start(); } catch (x) { } };
            rec.start();
        } catch (x) { }
        C.tick = setInterval(paintCoach, 1000); paintCoach();
        VK.toast("Coach is listening. Present as you would, then press Esc for your report.", "info");
    }
    on("slCoach", function () { if (C) return; C = null; startCoach(); if (C) C.captions = document.querySelector("[data-cmd='captions'].on") != null; });
    SL.onShowEnter = (function (prev) { return function (idx) { if (prev) prev.apply(this, arguments); if (C) { var now = Date.now(); C.times[C.cur] = (C.times[C.cur] || 0) + (now - C.enterT) / 1000; C.cur = idx; C.enterT = now; } }; })(SL.onShowEnter);
    SL.onShowEnd = (function (prev) { return function () { if (prev) prev.apply(this, arguments); if (C) endCoach(); }; })(SL.onShowEnd);
    function endCoach() {
        var c = C; C = null; clearInterval(c.tick); if (c.rec) { try { c.rec.onend = null; c.rec.stop(); } catch (x) { } }
        var el = document.getElementById("slpCoach"); if (el) el.remove();
        var now = Date.now(); c.times[c.cur] = (c.times[c.cur] || 0) + (now - c.enterT) / 1000;
        var total = (now - c.t0) / 1000, spoken = c.stamps.reduce(function (s, x) { return s + x.n; }, 0), talkMin = Math.max(.25, total / 60), wpm = Math.round(spoken / talkMin);
        var fills = Object.keys(c.fill).sort(function (a, b) { return c.fill[b] - c.fill[a]; }), fillN = fills.reduce(function (s, k) { return s + c.fill[k]; }, 0);
        var read = Object.keys(c.slides).filter(function (k) { return c.slides[k].read; }).map(function (k) { return +k + 1; });
        var longS = Object.keys(c.times).filter(function (k) { return c.times[k] > 180; }).map(function (k) { return +k + 1; });
        // repeated phrases: the same three words said four times or more
        var tri = {}, allW = []; Object.keys(c.slides).forEach(function (k) { allW = allW.concat(c.slides[k].words); });
        for (var i = 0; i + 3 <= allW.length; i++) { var p = allW.slice(i, i + 3).join(" "); if (!/^(the|a|an|and|of|to|in) /.test(p)) tri[p] = (tri[p] || 0) + 1; }
        var reps = Object.keys(tri).filter(function (k) { return tri[k] >= 4; }).sort(function (a, b) { return tri[b] - tri[a]; }).slice(0, 4);
        function mmss(sec) { sec = Math.round(sec); return Math.floor(sec / 60) + ":" + ("0" + sec % 60).slice(-2); }
        var paceNote = !spoken ? "We didn't hear anything. Check the microphone and the subtitle language (Slide Show › Subtitle settings)." : wpm > 170 ? "On the fast side. Most listeners are comfortable at 100 to 160 words a minute." : wpm < 95 ? "On the slow side. Aim for 100 to 160 words a minute." : "Just right: easy to follow.";
        var rows = Object.keys(c.times).sort(function (a, b) { return a - b; }).map(function (k) { var sw = (c.slides[k] || { words: [] }).words.length; return "<tr><td>" + (+k + 1) + "</td><td>" + esc(SL.slideTitle ? SL.slideTitle(deck().slides[k]) : "") + "</td><td>" + mmss(c.times[k]) + "</td><td>" + sw + "</td></tr>"; }).join("");
        var back = document.createElement("div"); back.className = "slp-rep-back";
        back.innerHTML = "<div class='slp-rep' role='dialog' aria-label='Rehearsal report'><div class='slp-rep-h'><span><i class='fa fa-microphone'></i></span><b>Rehearsal report</b><button type='button' class='slp-x' title='Close'><i class='fa fa-times'></i></button></div>" +
            "<div class='slp-rep-kpis'><div><b>" + mmss(total) + "</b><small>Total time</small></div><div class='" + (wpm > 170 || (spoken && wpm < 95) ? "warn" : "good") + "'><b>" + (spoken ? wpm : "–") + "</b><small>Words a minute</small></div><div class='" + (fillN > 5 ? "warn" : "good") + "'><b>" + fillN + "</b><small>Filler words</small></div><div class='" + (read.length ? "warn" : "good") + "'><b>" + read.length + "</b><small>Slides read aloud</small></div></div>" +
            "<div class='slp-rep-sec'><h4><i class='fa fa-tachometer'></i> Pace</h4><p>" + esc(paceNote) + "</p></div>" +
            "<div class='slp-rep-sec'><h4><i class='fa fa-commenting-o'></i> Filler words</h4><p>" + (fillN ? fills.map(function (k) { return "<span class='slp-tag'>" + esc(k) + " ×" + c.fill[k] + "</span>"; }).join(" ") + "<br>A short silent pause sounds more confident than a filler." : "None heard. Well done.") + "</p></div>" +
            "<div class='slp-rep-sec'><h4><i class='fa fa-book'></i> Reading the slide</h4><p>" + (read.length ? "On slide" + (read.length > 1 ? "s " : " ") + read.join(", ") + " you read the words on the slide. People read faster than you speak: add to the slide, don't repeat it." : "You spoke in your own words. Good.") + "</p></div>" +
            (reps.length ? "<div class='slp-rep-sec'><h4><i class='fa fa-repeat'></i> Said often</h4><p>" + reps.map(function (k) { return "<span class='slp-tag'>“" + esc(k) + "” ×" + tri[k] + "</span>"; }).join(" ") + "</p></div>" : "") +
            (longS.length ? "<div class='slp-rep-sec'><h4><i class='fa fa-clock-o'></i> Long stops</h4><p>Slide " + longS.join(", ") + " took more than three minutes. Think about splitting it.</p></div>" : "") +
            "<table class='slp-rep-t'><thead><tr><th>#</th><th>Slide</th><th>Time</th><th>Words</th></tr></thead><tbody>" + rows + "</tbody></table>" +
            "<div class='slp-rep-btns'><button type='button' class='slp-again'><i class='fa fa-refresh'></i> Rehearse again</button><button type='button' class='slp-done'>Done</button></div></div>";
        document.body.appendChild(back);
        back.addEventListener("click", function (e) {
            if (e.target === back || e.target.closest(".slp-x,.slp-done")) back.remove();
            else if (e.target.closest(".slp-again")) { back.remove(); startCoach(); }
        });
    }
    SL.coachHeard = heard;

    // ================================================================== accessibility: the Slides rules
    if (window.VKA11y) VKA11y.register(function () {
        var out = [], A = VKA11y, titles = {}, bg = "#" + (SL.theme().hex || "FFFFFF").replace("#", "");
        deck().slides.forEach(function (s, si) {
            if (s.hidden) return;
            var where = "Slide " + (si + 1), t = SL.slideTitle ? SL.slideTitle(s) : "";
            if (!t || t === "(no title)") out.push({ level: "error", rule: "slidetitle", title: "Slide has no title", text: where + " has no title.", where: where, loc: { si: si }, fix: "title" });
            else { if (titles[t] != null) out.push({ level: "warn", rule: "dupetitle", title: "Same title twice", text: "Slides " + (titles[t] + 1) + " and " + (si + 1) + " are both “" + t.slice(0, 40) + "”.", where: where, loc: { si: si } }); else titles[t] = si; }
            var sbg = s.background && /^#[0-9a-f]{6}$/i.test(s.background) ? s.background : bg;
            s.boxes.forEach(function (b, bi) {
                if (b.deco || b.hide) return;
                if (/^(image|icon|chart|video|smart|cameo)$/.test(b.kind) && (b.kind !== "image" || b.src) && !(b.alt || "").trim() && !b.decorative)
                    out.push({ level: "error", rule: "alt", title: "Missing alt text", text: "A " + ({ image: "picture", icon: "icon", chart: "chart", video: "video", smart: "diagram", cameo: "camera box" }[b.kind]) + " has no description.", where: where, loc: { si: si, bi: bi }, b: b, fix: "alt" });
                var txt = (b.html || "").replace(/<[^>]+>/g, "").trim();
                if (txt && b.fontSize && b.fontSize < 14) out.push({ level: "tip", rule: "small", title: "Small text", text: b.fontSize + " px text is hard to read from the back of a room.", where: where, loc: { si: si, bi: bi } });
                var fg = b.color && /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : null, under = b.fill && /^#[0-9a-f]{6}$/i.test(b.fill) ? b.fill : sbg;
                if (txt && fg && under) { var r = A.contrast(fg, under), need = b.fontSize >= 24 ? 3 : 4.5; if (r < need) out.push({ level: r < 3 ? "error" : "warn", rule: "contrast", title: "Hard-to-read text colour", text: "Contrast " + r.toFixed(1) + ":1 on " + where.toLowerCase() + ".", where: where, loc: { si: si, bi: bi }, b: b, under: under, fix: "contrast" }); }
                if (b.kind === "table" && !/<th/i.test(b.html || "")) out.push({ level: "warn", rule: "thead", title: "Table has no header row", text: "A table has no header row.", where: where, loc: { si: si, bi: bi }, b: b, fix: "thead" });
                if (b.link && /^(click here|here|link)$/i.test(txt)) out.push({ level: "warn", rule: "link", title: "Unclear link text", text: "“" + txt + "”", where: where, loc: { si: si, bi: bi } });
            });
            // reading order: the title should be read first
            var firstText = s.boxes.filter(function (b) { return !b.deco && (b.html || "").replace(/<[^>]+>/g, "").trim(); })[0];
            if (firstText && firstText.role && firstText.role !== "title" && firstText.role !== "ctitle" && s.boxes.some(function (b) { return b.role === "title" || b.role === "ctitle"; }))
                out.push({ level: "tip", rule: "order", title: "Check reading order", text: "On " + where.toLowerCase() + " the title isn't read first.", where: where, loc: { si: si }, fix: "order", s: s });
        });
        return out;
    }, {
        app: "Slides",
        go: function (x) { var l = x.loc; if (!l) return; SL.setView && SL.setView("normal"); SL.go(l.si); if (l.bi != null && l.bi >= 0) SL.select([l.bi]); },
        fix: function (x, done) {
            var l = x.loc;
            if (x.fix === "alt") { VKA11y.askAlt(x.b.alt || "", function (t, deco) { SL.mark(); if (deco) { x.b.decorative = true; x.b.alt = ""; } else x.b.alt = t; SL.commit(); done(); }); return; }
            if (x.fix === "contrast") { SL.mark(); x.b.color = VKA11y.lum(x.under) > .35 ? "#1F2238" : "#FFFFFF"; SL.commit(); done(); return; }
            if (x.fix === "thead") { SL.mark(); var d = document.createElement("div"); d.innerHTML = x.b.html; var tr = d.querySelector("tr"); if (tr) [].slice.call(tr.children).forEach(function (td) { if (td.tagName === "TH") return; var th = document.createElement("th"); th.innerHTML = td.innerHTML; [].slice.call(td.attributes).forEach(function (a) { th.setAttribute(a.name, a.value); }); td.replaceWith(th); }); x.b.html = d.innerHTML; SL.commit(); done(); return; }
            if (x.fix === "order") { SL.mark(); var s = x.s, t = s.boxes.filter(function (b) { return b.role === "title" || b.role === "ctitle"; })[0], deco = s.boxes.filter(function (b) { return b.deco; }); s.boxes = deco.concat([t]).concat(s.boxes.filter(function (b) { return !b.deco && b !== t; })); SL.commit(); SL.draw && SL.draw(); done(); return; }
            if (x.fix === "title") { SL.go(l.si); var tb = SL.slide().boxes.filter(function (b) { return b.role === "title" || b.role === "ctitle"; })[0]; if (tb) { SL.select([SL.slide().boxes.indexOf(tb)]); } else { SL.mark(); SL.slide().boxes.push({ id: SL.uid(), kind: "text", role: "title", x: 6, y: 6, w: 88, h: 16, html: "<p>Title</p>", fontSize: 40, rot: 0, opacity: 1 }); SL.commit(); SL.draw && SL.draw(); } done(true); return; }
            done(true);
        },
        fixLabel: { alt: "Add alt text", contrast: "Use readable colour", thead: "Make first row headers", order: "Title first", title: "Add title" },
        watch: function (cb) { var c0 = SL.commit; if (c0) SL.commit = function () { var r = c0.apply(this, arguments); cb(); return r; }; }
    });
})();
