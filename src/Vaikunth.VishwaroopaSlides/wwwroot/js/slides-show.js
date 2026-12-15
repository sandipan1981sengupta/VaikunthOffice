/* Vishwaroopa Slides · Transitions, Animations and the Slide Show: playing transitions and box animations
   (with the Web Animations API), the Animation pane, presenter view, reading view, rehearsed timings,
   custom shows, the show's pen, laser and slide grid, and live subtitles. */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc, deck = function () { return SL.deck; }, setOn = SL.setOn;
    var TR_NAMES = { none: "None", fade: "Fade", push: "Push", wipe: "Wipe", split: "Split", reveal: "Reveal", cover: "Cover", zoom: "Zoom", flip: "Flip" };
    var AN_NAMES = { appear: "Appear", fade: "Fade", fly: "Fly in", float: "Float in", zoom: "Zoom", wipe: "Wipe", grow: "Grow and turn", pulse: "Pulse", spin: "Spin", teeter: "Teeter", fadeOut: "Fade out", flyOut: "Fly out", zoomOut: "Zoom out" };
    var AN_KIND = { pulse: "em", spin: "em", teeter: "em", fadeOut: "out", flyOut: "out", zoomOut: "out" };
    SL.AN_NAMES = AN_NAMES; SL.TR_NAMES = TR_NAMES; SL.AN_KIND = AN_KIND;
    function kindOf(e) { return AN_KIND[e] || "in"; }
    SL.anKindOf = kindOf; SL.trPlay = function (a, b, t, d) { trPlay(a, b, t, d); }; SL.overlayLayer = function () { return overlayLayer(); }; SL.layer = function (h) { return layer(h); };

    // ------------------------------------------------------------ playing a transition between two slide layers
    function trPlay(oldEl, newEl, t, done) {
        var type = t && t.type || "none", ms = Math.max(100, (t && t.dur || .7) * 1000), dir = t && t.dir || "left";
        if (t && SL.trSound) SL.trSound(t);
        if (type === "none" || !oldEl) { if (oldEl) oldEl.remove(); if (done) done(); return; }
        if (SL.trFx && SL.trFx[type]) { SL.trFx[type](oldEl, newEl, t, ms, done); return; }
        var off = { left: ["100%", "0"], right: ["-100%", "0"], up: ["0", "100%"], down: ["0", "-100%"] }[dir] || ["100%", "0"];
        var neg = function (v) { return v === "0" ? "0" : v.charAt(0) === "-" ? v.slice(1) : "-" + v; };
        var o = { duration: ms, easing: "cubic-bezier(.4,0,.2,1)", fill: "both" }, anims = [];
        var a = function (el, k) { anims.push(el.animate(k, o)); };
        if (type === "fade") a(newEl, [{ opacity: 0 }, { opacity: 1 }]);
        else if (type === "push") { a(newEl, [{ translate: off[0] + " " + off[1] }, { translate: "0 0" }]); a(oldEl, [{ translate: "0 0" }, { translate: neg(off[0]) + " " + neg(off[1]) }]); }
        else if (type === "cover") a(newEl, [{ translate: off[0] + " " + off[1] }, { translate: "0 0" }]);
        else if (type === "reveal") { oldEl.style.zIndex = 2; a(oldEl, [{ translate: "0 0", opacity: 1 }, { translate: neg(off[0]) + " " + neg(off[1]), opacity: .4 }]); }
        else if (type === "wipe") { var c = { left: "inset(0 0 0 100%)", right: "inset(0 100% 0 0)", up: "inset(100% 0 0 0)", down: "inset(0 0 100% 0)" }[dir]; a(newEl, [{ clipPath: c }, { clipPath: "inset(0 0 0 0)" }]); }
        else if (type === "split") a(newEl, [{ clipPath: dir === "up" || dir === "down" ? "inset(50% 0 50% 0)" : "inset(0 50% 0 50%)" }, { clipPath: "inset(0 0 0 0)" }]);
        else if (type === "zoom") a(newEl, [{ scale: ".3", opacity: 0 }, { scale: "1", opacity: 1 }]);
        else if (type === "flip") { o.duration = ms / 2; a(oldEl, [{ transform: oldEl.style.transform + " perspective(1400px) rotateY(0deg)" }, { transform: oldEl.style.transform + " perspective(1400px) rotateY(-90deg)" }]); newEl.style.visibility = "hidden"; setTimeout(function () { newEl.style.visibility = ""; newEl.animate([{ transform: newEl.style.transform + " perspective(1400px) rotateY(90deg)" }, { transform: newEl.style.transform + " perspective(1400px) rotateY(0deg)" }], { duration: ms / 2, easing: "ease-out" }); }, ms / 2); }
        setTimeout(function () { anims.forEach(function (x) { try { x.cancel(); } catch (e) { } }); if (oldEl && oldEl.parentNode) oldEl.remove(); if (done) done(); }, ms + 20);
    }

    // ------------------------------------------------------------ box animations
    function frames(an) {
        if (SL.anFrames) { var fx = SL.anFrames(an); if (fx) return fx; }
        var d = an.dir || "up", fly = { up: "0 640px", down: "0 -640px", left: "1100px 0", right: "-1100px 0" }[d] || "0 640px";
        switch (an.effect) {
            case "appear": return [{ opacity: 0 }, { opacity: 1 }];
            case "fade": return [{ opacity: 0 }, { opacity: 1 }];
            case "fly": return [{ translate: fly }, { translate: "0 0" }];
            case "float": return [{ translate: d === "down" ? "0 -40px" : "0 40px", opacity: 0 }, { translate: "0 0", opacity: 1 }];
            case "zoom": return [{ scale: ".3", opacity: 0 }, { scale: "1", opacity: 1 }];
            case "wipe": return [{ clipPath: { up: "inset(100% 0 0 0)", down: "inset(0 0 100% 0)", left: "inset(0 0 0 100%)", right: "inset(0 100% 0 0)" }[d] || "inset(100% 0 0 0)" }, { clipPath: "inset(0 0 0 0)" }];
            case "grow": return [{ scale: "0", rotate: "-90deg", opacity: 0 }, { scale: "1", rotate: "0deg", opacity: 1 }];
            case "pulse": return [{ scale: "1" }, { scale: "1.14" }, { scale: "1" }];
            case "spin": return [{ rotate: "0deg" }, { rotate: "360deg" }];
            case "teeter": return [{ rotate: "0deg" }, { rotate: "6deg" }, { rotate: "-6deg" }, { rotate: "4deg" }, { rotate: "-4deg" }, { rotate: "0deg" }];
            case "fadeOut": return [{ opacity: 1 }, { opacity: 0 }];
            case "flyOut": return [{ translate: "0 0" }, { translate: fly }];
            case "zoomOut": return [{ scale: "1", opacity: 1 }, { scale: ".3", opacity: 0 }];
        }
        return [{ opacity: 0 }, { opacity: 1 }];
    }
    /** The slide's animations in click groups: [{auto, items:[{b, delay, dur}], end}] */
    function steps(s) {
        var list = s.boxes.filter(function (b) { return b.anim && b.anim.effect; }).sort(function (a, b) { return (a.anim.order || 0) - (b.anim.order || 0); });
        var out = [], cur = null;
        list.forEach(function (b) {
            var a = b.anim, iter = SL.anIter ? SL.anIter(a) : 1, dur = (a.effect === "appear" ? .01 : Math.max(.05, +a.dur || .5)) * iter, start = a.start || "click";
            if (!cur || start === "click") { cur = { auto: start !== "click", items: [], end: 0, last: 0 }; out.push(cur); }
            var at = start === "after" ? cur.end : start === "with" ? cur.last : 0;
            var delay = at + (+a.delay || 0);
            cur.items.push({ b: b, delay: delay, dur: dur, iter: iter });
            cur.last = at; cur.end = Math.max(cur.end, delay + dur);
        });
        return out;
    }
    SL.animSteps = steps;
    /** Sets each box to how it looks before (or after, when done) its animations. */
    function prepBoxes(root, s, done) {
        s.boxes.forEach(function (b) {
            if (!b.anim || !b.anim.effect) return;
            var el = root.querySelector('.sl-box[data-id="' + b.id + '"]'); if (!el) return;
            var k = kindOf(b.anim.effect);
            el.style.visibility = (k === "in" && !done) || (k === "out" && done) ? "hidden" : "";
        });
    }
    function runStep(root, step, running) {
        step.items.forEach(function (it) {
            var el = root.querySelector('.sl-box[data-id="' + it.b.id + '"]'); if (!el) return;
            var k = kindOf(it.b.anim.effect), iter = it.iter || 1;
            if (SL.anSound) SL.anSound(it.b.anim, it.delay);
            if (SL.anRun && SL.anRun(el, it, running, k)) return;
            var an = el.animate(frames(it.b.anim), { duration: it.dur * 1000 / iter, iterations: iter, delay: it.delay * 1000, fill: "both", easing: (SL.anEasing && SL.anEasing(it.b.anim, k)) || (it.b.anim.effect === "appear" ? "step-start" : k === "em" ? "ease-in-out" : "cubic-bezier(.2,.8,.2,1)") });
            el.style.visibility = "";
            running.push(an);
            an.onfinish = function () { if (k === "out") el.style.visibility = "hidden"; an.cancel(); if (SL.anAfter) SL.anAfter(el, it.b.anim, k); var i = running.indexOf(an); if (i >= 0) running.splice(i, 1); };
        });
        return step.end;
    }

    // ------------------------------------------------------------ Transitions tab
    function tr() { var s = SL.slide(); return s.transition || (s.transition = { type: "none", dir: "left", dur: .7 }); }
    on("transition", function (t) {
        SL.mark(); var x = tr(); x.type = t; if (!x.dur) x.dur = .7; if (!x.dir) x.dir = "left";
        SL.drawThumb(); SL.changed(); SL.refresh();
        if (t !== "none") VK.handlers.previewTransition();
    });
    on("transitionDir", function (d) { SL.mark(); tr().dir = d; SL.changed(); VK.closeRibbonMenus(); if (tr().type !== "none") VK.handlers.previewTransition(); });
    on("transitionDur", function (v) { v = parseFloat(v); if (!(v > 0)) return; SL.mark(); tr().dur = v; SL.changed(); });
    on("advanceToggle", function () { var c = document.getElementById("advAfterOn"); SL.mark(); SL.slide().advanceAfter = c.checked ? (parseFloat(document.getElementById("advAfter").value) || 5) : null; SL.changed(); });
    on("advanceAfter", function (v) { var c = document.getElementById("advAfterOn"); c.checked = true; SL.mark(); SL.slide().advanceAfter = parseFloat(v) || 0; SL.changed(); });
    on("transitionAll", function () {
        SL.mark(); var t = JSON.stringify(tr()), adv = SL.slide().advanceAfter;
        deck().slides.forEach(function (s) { s.transition = JSON.parse(t); s.advanceAfter = adv; });
        SL.drawRail(); SL.changed(); VK.toast("Every slide now uses " + TR_NAMES[tr().type].toLowerCase() + ".", "success");
    });
    // previews play over the stage, at the stage's size
    function overlayLayer() {
        var area = document.getElementById("stageArea"), st = SL.stage, ov = document.createElement("div");
        ov.className = "sl-preview"; ov.style.left = st.style.left; ov.style.top = st.style.top; ov.style.width = SL.W() + "px"; ov.style.height = SL.H + "px"; ov.style.transform = st.style.transform;
        area.appendChild(ov); return ov;
    }
    function layer(html) { var d = document.createElement("div"); d.className = "sl-layer"; d.innerHTML = html; return d; }
    on("previewTransition", function () {
        SL.stopEdit();
        var s = SL.slide(), ov = overlayLayer(), prev = SL.cur > 0 ? deck().slides[SL.cur - 1] : null;
        var oldL = layer(prev ? SL.slideHtml(prev, "show", SL.cur) : "<div class='sl-blackslide'></div>"), newL = layer(SL.slideHtml(s, "show", SL.cur + 1));
        ov.appendChild(newL); ov.appendChild(oldL); oldL.style.zIndex = 1; newL.style.zIndex = 2;
        prepBoxes(newL, s, true);
        var t = s.transition && s.transition.type !== "none" ? s.transition : { type: "fade", dur: .5 };
        if (t.type === "reveal") { oldL.style.zIndex = 3; }
        trPlay(oldL, newL, t, function () { setTimeout(function () { ov.remove(); }, 250); });
    });

    // ------------------------------------------------------------ Animations tab
    function maxOrder(s) { return s.boxes.reduce(function (m, b) { return b.anim ? Math.max(m, b.anim.order || 0) : m; }, 0); }
    function renumber(s) { s.boxes.filter(function (b) { return b.anim; }).sort(function (a, b) { return a.anim.order - b.anim.order; }).forEach(function (b, i) { b.anim.order = i + 1; }); }
    function needBox() { if (!SL.sel.length) { VK.toast("Select a box on the slide first, then pick an animation."); return false; } return true; }
    on("anim", function (eff) {
        if (!needBox()) return;
        SL.stopEdit(true); SL.mark(); var s = SL.slide();
        SL.selBoxes().forEach(function (b) {
            if (eff === "none") { delete b.anim; return; }
            var old = b.anim || {};
            b.anim = { effect: eff, start: old.start || "click", dir: old.dir || "up", dur: old.dur || (eff === "appear" ? .01 : /spin|teeter/.test(eff) ? 1 : .5), delay: old.delay || 0, order: old.order || maxOrder(s) + 1 };
        });
        renumber(s); SL.commit();
        if (eff !== "none") previewBoxes(SL.selBoxes());
    });
    function eachAnim(fn) { if (!needBox()) return; var l = SL.selBoxes().filter(function (b) { return b.anim; }); if (!l.length) { VK.toast("Give the box an animation first."); return; } SL.mark(); l.forEach(fn); SL.changed(); SL.refresh(); }
    on("animDir", function (d) { eachAnim(function (b) { b.anim.dir = d; }); VK.closeRibbonMenus(); previewBoxes(SL.selBoxes()); });
    on("animStart", function (v) { eachAnim(function (b) { b.anim.start = v; }); });
    on("animDur", function (v) { v = parseFloat(v); if (!(v > 0)) return; eachAnim(function (b) { b.anim.dur = v; }); });
    on("animDelay", function (v) { v = parseFloat(v) || 0; eachAnim(function (b) { b.anim.delay = Math.max(0, v); }); });
    on("animMove", function (d) {
        var b = SL.box(); if (!b || !b.anim) { VK.toast("Select an animated box first."); return; }
        var s = SL.slide(), list = s.boxes.filter(function (x) { return x.anim; }).sort(function (a, c) { return a.anim.order - c.anim.order; }), i = list.indexOf(b), j = i + (+d);
        if (j < 0 || j >= list.length) return;
        SL.mark(); var t = list[i].anim.order; list[i].anim.order = list[j].anim.order; list[j].anim.order = t; renumber(s); SL.changed(); SL.refresh();
    });
    var animClip = null;
    on("animCopy", function () {
        if (animClip) { animClip = null; setOn("animCopy", null, false); return; }
        var b = SL.box(); if (!b || !b.anim) { VK.toast("Select an animated box first."); return; }
        animClip = JSON.parse(JSON.stringify(b.anim)); setOn("animCopy", null, true); VK.toast("Now click the box that should move the same way.", "info");
    });
    var painter0 = SL.painter;
    SL.painter = function (i) {
        if (animClip) {
            SL.mark(); var s = SL.slide(), b = s.boxes[i]; b.anim = JSON.parse(JSON.stringify(animClip)); b.anim.order = maxOrder(s) + 1; renumber(s);
            animClip = null; setOn("animCopy", null, false); SL.sel = [i]; SL.commit(); previewBoxes([b]); return true;
        }
        return painter0 ? painter0(i) : false;
    };
    function previewBoxes(list) {
        var s = SL.slide(), ov = overlayLayer(), L = layer(SL.slideHtml(s, "show", SL.cur + 1)); ov.appendChild(L);
        SL.stage.style.visibility = "hidden";
        prepBoxes(L, s, false);
        // the other boxes show as they are after their own animations
        s.boxes.forEach(function (b) { if (b.anim && list.indexOf(b) < 0) { var el = L.querySelector('.sl-box[data-id="' + b.id + '"]'); if (el) el.style.visibility = kindOf(b.anim.effect) === "out" ? "hidden" : ""; } });
        var t = 0, running = [];
        list.forEach(function (b) { if (b.anim) { var it1 = SL.anIter ? SL.anIter(b.anim) : 1, d1 = (b.anim.effect === "appear" ? .01 : b.anim.dur || .5) * it1; t = Math.max(t, runStep(L, { items: [{ b: b, delay: 0, dur: d1, iter: it1 }], end: d1 }, running)); } });
        setTimeout(function () { ov.remove(); SL.stage.style.visibility = ""; }, t * 1000 + 400);
    }
    on("previewAnim", function () {
        SL.stopEdit();
        var s = SL.slide(), st = steps(s);
        if (!st.length) { VK.toast("This slide has no animations yet."); return; }
        var ov = overlayLayer(), L = layer(SL.slideHtml(s, "show", SL.cur + 1)); ov.appendChild(L);
        SL.stage.style.visibility = "hidden"; prepBoxes(L, s, false);
        var i = 0, running = [];
        (function next() {
            if (i >= st.length) { setTimeout(function () { ov.remove(); SL.stage.style.visibility = ""; }, 500); return; }
            var end = runStep(L, st[i++], running); setTimeout(next, end * 1000 + 350);
        })();
    });
    on("animPane", function () { if (SL.paneKind() === "animPane") SL.closePane(); else SL.openPane("animPane", "<i class='fa fa-list-ol'></i> Animation pane"); });
    function boxLabel(b) {
        var d = document.createElement("div"); d.innerHTML = (b.html || "").replace(/<\/(li|p|div)>|<br\s*\/?>/gi, " $&"); var t = (d.textContent || "").replace(/\s+/g, " ").trim();
        if (t) return t.length > 28 ? t.slice(0, 28) + "…" : t;
        return b.alt || { image: "Picture", chart: "Chart", icon: "Icon", video: "Video", audio: "Sound", table: "Table", shape: (SL.SHAPES[b.shape] || {}).name }[b.kind] || "Box";
    }
    SL.boxLabel = boxLabel;
    SL.panes.animPane = function (el) {
        var s = SL.slide(), st = steps(s);
        if (!st.length) { el.innerHTML = "<p class='vk-muted'>No animations on this slide. Select a box and pick one on the Animations tab.</p>"; return; }
        var h = "<div class='sl-fp-row'><button type='button' class='vk-btn' data-cmd='previewAnim'><i class='fa fa-play'></i> Play all</button></div><div class='sl-anlist'>", n = 0;
        st.forEach(function (stp) {
            stp.items.forEach(function (it, k) {
                var b = it.b, i = s.boxes.indexOf(b), on = SL.sel.indexOf(i) >= 0;
                h += "<div class='sl-anrow" + (on ? " on" : "") + "' data-anbox='" + i + "'><span class='sl-anno'>" + (stp.auto ? "<i class='fa fa-clock-o'></i>" : k === 0 ? ++n : "") + "</span><i class='sl-ank " + kindOf(b.anim.effect) + "'></i>" +
                    "<span class='sl-anname'><b>" + esc(boxLabel(b)) + "</b><small>" + AN_NAMES[b.anim.effect] + " · " + { click: "on click", with: "with previous", after: "after previous" }[b.anim.start || "click"] + " · " + (b.anim.dur || .5) + "s</small></span>" +
                    "<button type='button' title='Earlier' data-anmove='-1'><i class='fa fa-chevron-up'></i></button><button type='button' title='Later' data-anmove='1'><i class='fa fa-chevron-down'></i></button><button type='button' title='Remove' data-andel><i class='fa fa-times'></i></button></div>";
            });
        });
        el.innerHTML = h + "</div>";
    };
    document.getElementById("sideBody").addEventListener("click", function (e) {
        var row = e.target.closest("[data-anbox]"); if (!row) return;
        var i = +row.getAttribute("data-anbox");
        SL.select([i]);
        if (e.target.closest("[data-anmove]")) VK.handlers.animMove(e.target.closest("[data-anmove]").getAttribute("data-anmove"));
        else if (e.target.closest("[data-andel]")) VK.handlers.anim("none");
    });
    SL.refreshers.push(function () {
        var s = SL.slide(), t = s.transition || {}, b = SL.box();
        document.querySelectorAll('[data-cmd="transition"]').forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-arg") === (t.type || "none")); });
        var d = document.getElementById("trDur"); if (d && document.activeElement !== d) d.value = t.dur || .7;
        var ao = document.getElementById("advAfterOn"); if (ao) ao.checked = s.advanceAfter != null;
        var aa = document.getElementById("advAfter"); if (aa && s.advanceAfter != null && document.activeElement !== aa) aa.value = s.advanceAfter;
        var eff = b && b.anim ? b.anim.effect : "none";
        document.querySelectorAll('[data-cmd="anim"]').forEach(function (x) { x.classList.toggle("on", !!b && x.getAttribute("data-arg") === eff); });
        var as = document.querySelector('select[data-cmd="animStart"]'); if (as && b && b.anim) as.value = b.anim.start || "click";
        var ad = document.getElementById("anDur"); if (ad && b && b.anim && document.activeElement !== ad) ad.value = b.anim.dur || .5;
        var al = document.getElementById("anDelay"); if (al && b && b.anim && document.activeElement !== al) al.value = b.anim.delay || 0;
        var lp = document.getElementById("optLoop"); if (lp) lp.checked = !!deck().loop;
        // little numbers on animated boxes, like other slide apps, while the Animations tab is open
        var tabOpen = document.querySelector('.vk-ribbon-tab.active[data-tab="animations"]');
        SL.stage.querySelectorAll(".sl-anbadge").forEach(function (x) { x.remove(); });
        if (tabOpen) {
            var n = 0;
            steps(s).forEach(function (stp) { if (!stp.auto) n++; stp.items.forEach(function (it) { var el = SL.stage.querySelector('.sl-box[data-id="' + it.b.id + '"]'); if (el) el.insertAdjacentHTML("beforeend", "<span class='sl-anbadge'>" + (stp.auto ? "0" : n) + "</span>"); }); });
        }
    });
    var tabHook = VK.onRibbonTab;
    VK.onRibbonTab = function (t) { if (tabHook) tabHook(t); setTimeout(SL.refresh, 0); };

    // ------------------------------------------------------------ Slide Show
    var show = document.getElementById("show"), showStage = document.getElementById("showStage"), presenter = document.getElementById("presenter");
    var S = null;   // the running show
    SL.showing = function () { return !!S; };
    function visibleList(custom) {
        if (custom) return custom;
        var l = []; deck().slides.forEach(function (s, i) { if (!s.hidden) l.push(i); });
        return l.length ? l : [SL.cur];
    }
    function target() { return S.presenter ? document.getElementById("pvNow") : showStage; }
    function fitLayer(L) {
        var t = target(), W = SL.W(), H = SL.H, k = Math.min(t.clientWidth / W, t.clientHeight / H);
        L.style.width = W + "px"; L.style.height = H + "px";
        L.style.transform = "scale(" + k + ")"; L.style.left = (t.clientWidth - W * k) / 2 + "px"; L.style.top = (t.clientHeight - H * k) / 2 + "px";
    }
    function start(opts) {
        SL.stopEdit(); SL.select([]);
        var list = visibleList(opts.custom), at = 0;
        if (opts.from === "current") { at = list.indexOf(SL.cur); if (at < 0) at = 0; }
        S = { list: list, pos: at, step: 0, steps: [], running: [], presenter: !!opts.presenter, reading: !!opts.reading, rehearse: !!opts.rehearse, noTimers: !!opts.noTimers, mode: opts.mode || "", times: {}, t0: Date.now(), slideT0: Date.now(), timer: null, digits: "", custom: !!opts.custom };
        show.hidden = false; show.className = "sl-show" + (S.presenter ? " presenter" : "") + (S.reading ? " reading" : "");
        presenter.hidden = !S.presenter;
        if (S.presenter) document.getElementById("pvNow").appendChild(showStage); else if (showStage.parentElement !== show) show.insertBefore(showStage, show.firstChild);
        showStage.innerHTML = "";
        if (!S.reading && show.requestFullscreen) show.requestFullscreen().catch(function () { });
        clock(); S.clock = setInterval(clock, 1000);
        if (captions) startCaptions();
        setTimeout(function () { enter(at, false, true); }, S.reading ? 0 : 120);
    }
    function clock() {
        if (!S) return;
        var sec = Math.floor((Date.now() - (S.rehearse ? S.slideT0 : S.t0)) / 1000);
        var el = document.getElementById("pvTimer"); if (el) el.textContent = Math.floor(sec / 60) + ":" + ("0" + sec % 60).slice(-2);
        var c = document.getElementById("pvClock"); if (c) c.textContent = new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
        if (S.rehearse) document.getElementById("showNo").textContent = "Slide " + (S.pos + 1) + " · " + Math.floor(sec / 60) + ":" + ("0" + sec % 60).slice(-2);
    }
    function finishRunning() { if (!S) return false; var had = S.running.length; S.running.slice().forEach(function (a) { try { a.finish(); } catch (e) { } }); S.running = []; return had > 0; }
    function enter(pos, back, first) {
        if (!S) return;
        finishRunning(); clearTimeout(S.timer);
        if (S.rehearse && !first) S.times[S.list[S.pos]] = (S.times[S.list[S.pos]] || 0) + (Date.now() - S.slideT0) / 1000;
        S.slideT0 = Date.now();
        var idx = S.list[pos], s = deck().slides[idx], oldL = showStage.querySelector(".sl-layer:last-child");
        S.pos = pos; S.steps = steps(s); S.step = back ? S.steps.length : 0;
        var L = layer(SL.slideHtml(s, "show", idx + 1)); showStage.appendChild(L); fitLayer(L);
        prepBoxes(L, s, back);
        if (oldL) { oldL.style.zIndex = 1; L.style.zIndex = 2; }
        clearInk();
        var t = back || first ? null : s.transition;
        if (t && t.type === "reveal" && oldL) oldL.style.zIndex = 3;
        trPlay(oldL, L, t || null);
        var wait = t && t.type !== "none" ? (t.dur || .7) * 1000 : 0;
        document.getElementById("showNo").textContent = (pos + 1) + " / " + S.list.length;
        drawPresenter();
        if (SL.onShowEnter) SL.onShowEnter(idx, pos, S.mode);
        // animations that start by themselves, then the automatic move to the next slide
        setTimeout(function () {
            if (!S || S.pos !== pos) return;
            var autoEnd = 0;
            if (!back && S.steps[0] && S.steps[0].auto) { autoEnd = runStep(L, S.steps[0], S.running); S.step = 1; }
            var after = s.advanceAfter, useT = document.getElementById("optTimings").checked;
            if (after != null && useT && !S.rehearse && !S.noTimers) S.timer = setTimeout(function () { if (S && S.pos === pos) next(true); }, autoEnd * 1000 + after * 1000);
        }, wait);
    }
    function next(auto) {
        if (!S) return;
        if (S.ended) { end(); return; }
        if (finishRunning() && !auto) return;
        var L = showStage.querySelector(".sl-layer:last-child");
        if (S.step < S.steps.length) {
            var stp = S.steps[S.step++], endT = runStep(L, stp, S.running);
            var s = deck().slides[S.list[S.pos]];
            // after the last click, a timed slide moves on by itself
            if (S.step >= S.steps.length && s.advanceAfter != null && document.getElementById("optTimings").checked && !S.rehearse && !S.noTimers) { clearTimeout(S.timer); var p = S.pos; S.timer = setTimeout(function () { if (S && S.pos === p) next(true); }, endT * 1000 + s.advanceAfter * 1000); }
            return;
        }
        var zr = S.zoomRet && S.zoomRet[S.zoomRet.length - 1];
        if (zr && S.list[S.pos] === zr.end) { S.zoomRet.pop(); enter(zr.pos, false); return; }
        if (S.pos < S.list.length - 1) enter(S.pos + 1, false);
        else if (deck().loop && !S.rehearse) enter(0, false);
        else endScreen();
    }
    function prev() {
        if (!S) return;
        if (S.ended) { S.ended = false; document.getElementById("showBlank").hidden = true; return; }
        if (S.pos > 0) enter(S.pos - 1, true);
    }
    function endScreen() {
        if (S.rehearse) { end(); return; }
        S.ended = true; var b = document.getElementById("showBlank"); b.className = "sl-show-blank end"; b.innerHTML = "<span>End of slide show. Click to leave.</span>"; b.hidden = false;
    }
    function end() {
        if (!S) return;
        finishRunning(); clearTimeout(S.timer); clearInterval(S.clock);
        var reh = S.rehearse ? S.times : null;
        if (S.rehearse) reh[S.list[S.pos]] = (reh[S.list[S.pos]] || 0) + (Date.now() - S.slideT0) / 1000;
        var lastPos = S.list[S.pos], mode = S.mode;
        S = null; stopCaptions();
        if (SL.onShowEnd) SL.onShowEnd(mode);
        show.hidden = true; showStage.innerHTML = ""; document.getElementById("showGrid").hidden = true; var bl = document.getElementById("showBlank"); bl.hidden = true; bl.className = "sl-show-blank";
        document.getElementById("laser").hidden = true; pen = false; laser = false; show.classList.remove("pen", "laser");
        if (show.parentElement && showStage.parentElement !== show) show.insertBefore(showStage, show.firstChild);
        if (document.fullscreenElement) document.exitFullscreen().catch(function () { });
        if (lastPos != null && lastPos !== SL.cur && deck().slides[lastPos]) SL.go(lastPos);
        if (reh) {
            var total = Object.keys(reh).reduce(function (a, k) { return a + reh[k]; }, 0);
            SL.confirm("Keep the new slide timings?", "The show took " + Math.floor(total / 60) + " min " + Math.round(total % 60) + " s. Keep these timings so the slides move on by themselves?", "Keep", function () {
                SL.mark(); Object.keys(reh).forEach(function (k) { var s = deck().slides[+k]; if (s) s.advanceAfter = Math.max(1, Math.round(reh[k])); }); SL.changed(); SL.refresh(); VK.toast("Timings saved. Turn off Use timings to click through instead.", "success");
            });
        }
    }
    SL.endShow = end;
    SL.startShow = start;
    SL.showNext = function () { next(true); };
    /** jump to a slide during the show (deck index); ret = { end: deck index } comes back here after that slide */
    SL.showGoto = function (idx, ret) {
        if (!S) return; var pos = S.list.indexOf(idx);
        if (pos < 0) { S.list.splice(S.pos + 1, 0, idx); pos = S.pos + 1; }
        if (ret) { S.zoomRet = S.zoomRet || []; S.zoomRet.push({ pos: S.pos, end: ret.end }); }
        enter(pos, false);
    };
    SL.showInfo = function () { return S ? { pos: S.pos, count: S.list.length, step: S.step, steps: S.steps.length, ended: !!S.ended, running: S.running.length, idx: S.list[S.pos] } : null; };
    SL.showEl = function () { return show; };
    document.addEventListener("fullscreenchange", function () { if (!document.fullscreenElement && S && !S.reading && !S.presenter) end(); });
    window.addEventListener("resize", function () { if (S) showStage.querySelectorAll(".sl-layer").forEach(fitLayer); if (S && S.presenter) drawPresenter(); });
    function drawPresenter() {
        if (!S || !S.presenter) return;
        var nx = S.list[S.pos + 1], box = document.getElementById("pvNext");
        box.innerHTML = nx != null ? "<div class='sl-thumb-box' style='aspect-ratio:" + SL.W() + "/" + SL.H + "'>" + SL.slideHtml(deck().slides[nx], "thumb", nx + 1) + "</div>" : "<div class='sl-pv-end'>End of the show</div>";
        SL.scaleThumbs(box);
        var n = deck().slides[S.list[S.pos]].notes;
        document.getElementById("pvNotes").innerHTML = n ? esc(n).replace(/\n/g, "<br>") : "<span class='vk-muted'>No notes for this slide.</span>";
    }

    on("present", function (from) { start({ from: from === "current" ? "current" : "start" }); });
    on("presenter", function () { start({ from: "current", presenter: true }); });
    on("rehearse", function () { start({ from: "start", rehearse: true, presenter: false }); VK.toast("Rehearsing: move through the show as you would present it.", "info"); });
    on("customShow", function () {
        document.getElementById("customList").innerHTML = deck().slides.map(function (s, i) { return "<label><input type='checkbox' value='" + i + "'" + (s.hidden ? "" : " checked") + "> <b>" + (i + 1) + "</b> " + esc(slideTitle(s)) + "</label>"; }).join("");
        SL.dlg("customShowDialog");
    });
    on("customShowOk", function () {
        var l = Array.prototype.map.call(document.querySelectorAll("#customList input:checked"), function (x) { return +x.value; });
        SL.close("customShowDialog"); if (!l.length) { VK.toast("Tick at least one slide."); return; }
        start({ custom: l });
    });
    function slideTitle(s) { var t = s.boxes.filter(function (b) { return b.role === "title"; })[0]; var d = document.createElement("div"); d.innerHTML = t ? t.html : ""; return (d.textContent || "").trim() || "(no title)"; }
    SL.slideTitle = slideTitle;
    on("hideSlide", function () { SL.mark(); SL.slide().hidden = !SL.slide().hidden; SL.drawRail(); SL.changed(); SL.refresh(); });
    on("loopShow", function () { SL.mark(); deck().loop = document.getElementById("optLoop").checked; SL.changed(); });
    on("view", function (m) { if (m === "reading") { start({ from: "current", reading: true }); return; } if (SL.setView) SL.setView(m); });

    // the show's own controls
    show.addEventListener("click", function (e) {
        if (!S) return;
        var c = e.target.closest("[data-show]");
        if (c) { e.stopPropagation(); showCmd(c.getAttribute("data-show")); return; }
        if (e.target.closest("#showGrid")) { var g = e.target.closest("[data-pos]"); if (g) { document.getElementById("showGrid").hidden = true; enter(+g.getAttribute("data-pos"), false, true); } return; }
        if (pen || e.target.closest(".sl-pv-side") || e.target.closest("iframe,video,audio,a")) return;
        var bx = e.target.closest(".sl-box");
        if (bx) {
            var s = deck().slides[S.list[S.pos]], b = s.boxes.filter(function (x) { return x.id === bx.getAttribute("data-id"); })[0];
            if (b && b.link) {
                var m = /^#slide:(\d+)$/.exec(b.link);
                if (m) { var to = S.list.indexOf(+m[1] - 1); if (to < 0) { S.list.push(+m[1] - 1); to = S.list.length - 1; } enter(to, false); }
                else window.open(b.link, "_blank", "noopener");
                return;
            }
        }
        var bl = document.getElementById("showBlank"); if (!bl.hidden && !S.ended) { bl.hidden = true; return; }
        next();
    });
    show.addEventListener("contextmenu", function (e) { if (S) { e.preventDefault(); prev(); } });
    function showCmd(c) {
        if (c === "prev") prev(); else if (c === "next") next(); else if (c === "end") end();
        else if (c === "pen") togglePen(); else if (c === "laser") toggleLaser();
        else if (c === "grid") toggleGrid(); else if (c === "black") blank("black");
        else if (c === "timerReset") { S.t0 = Date.now(); clock(); }
    }
    function blank(color) { var b = document.getElementById("showBlank"); if (!b.hidden && b.classList.contains(color)) { b.hidden = true; return; } b.className = "sl-show-blank " + color; b.innerHTML = ""; b.hidden = false; }
    function toggleGrid() {
        var g = document.getElementById("showGrid");
        if (!g.hidden) { g.hidden = true; return; }
        g.innerHTML = S.list.map(function (idx, p) { return "<button type='button' data-pos='" + p + "' class='" + (p === S.pos ? "on" : "") + "'><div class='sl-thumb-box' style='aspect-ratio:" + SL.W() + "/" + SL.H + "'>" + SL.slideHtml(deck().slides[idx], "thumb", idx + 1) + "</div><span>" + (p + 1) + "</span></button>"; }).join("");
        g.hidden = false; SL.scaleThumbs(g);
    }
    document.addEventListener("keydown", function (e) {
        if (!S) return;
        var k = e.key;
        if (/^[0-9]$/.test(k)) { S.digits += k; return; }
        if (k === "Enter" && S.digits) { e.preventDefault(); var n = parseInt(S.digits, 10) - 1; S.digits = ""; var p = S.list.indexOf(n); if (p >= 0) enter(p, false, true); return; }
        S.digits = "";
        if (k === "Escape") { e.preventDefault(); var g = document.getElementById("showGrid"), bl = document.getElementById("showBlank"); if (!g.hidden) g.hidden = true; else if (pen) togglePen(); else if (laser) toggleLaser(); else if (!bl.hidden && !S.ended) bl.hidden = true; else end(); return; }
        if (["ArrowRight", "ArrowDown", " ", "PageDown", "Enter", "n", "N"].indexOf(k) >= 0) { e.preventDefault(); next(); }
        else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].indexOf(k) >= 0) { e.preventDefault(); prev(); }
        else if (k === "Home") enter(0, false, true);
        else if (k === "End") enter(S.list.length - 1, false, true);
        else if (k === "b" || k === "B" || k === ".") blank("black");
        else if (k === "w" || k === "W" || k === ",") blank("white");
        else if (k === "p" || k === "P") togglePen();
        else if (k === "l" || k === "L") toggleLaser();
        else if (k === "e" || k === "E") clearInk();
        else if (k === "g" || k === "G" || k === "-") toggleGrid();
    }, true);

    // the show's pen and laser pointer (marks on the screen only; they aren't saved)
    var pen = false, laser = false, canvas = document.getElementById("showInk"), ctx = canvas.getContext("2d"), drawing = false;
    function sizeInk() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#E8473B"; ctx.lineWidth = 4; }
    function clearInk() { ctx.clearRect(0, 0, canvas.width, canvas.height); }
    function togglePen() { pen = !pen; if (pen) { laser = false; document.getElementById("laser").hidden = true; sizeInk(); } show.classList.toggle("pen", pen); show.classList.remove("laser"); }
    function toggleLaser() { laser = !laser; if (laser) { pen = false; show.classList.remove("pen"); } show.classList.toggle("laser", laser); document.getElementById("laser").hidden = !laser; }
    canvas.addEventListener("mousedown", function (e) { if (!pen) return; drawing = true; ctx.beginPath(); ctx.moveTo(e.clientX, e.clientY); });
    canvas.addEventListener("mousemove", function (e) { if (drawing) { ctx.lineTo(e.clientX, e.clientY); ctx.stroke(); } });
    document.addEventListener("mouseup", function () { drawing = false; });
    show.addEventListener("mousemove", function (e) {
        if (laser) { var l = document.getElementById("laser"); l.style.left = e.clientX + "px"; l.style.top = e.clientY + "px"; }
        show.classList.add("moved"); clearTimeout(hideBar); hideBar = setTimeout(function () { show.classList.remove("moved"); }, 2200);
    });
    var hideBar;

    // live subtitles (speech recognition, where the browser has it)
    var captions = false, rec = null;
    on("captions", function () {
        var R = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!R) { VK.toast("This browser can't turn speech into text. Try Chrome or Edge.", "info"); return; }
        captions = !captions; setOn("captions", null, captions);
        VK.toast(captions ? "Subtitles will show during the slide show." : "Subtitles off.");
    });
    function startCaptions() {
        var R = window.SpeechRecognition || window.webkitSpeechRecognition; if (!R) return;
        var cap = document.getElementById("showCap");
        try {
            rec = new R(); rec.continuous = true; rec.interimResults = true; rec.lang = SL.capLang || document.documentElement.lang || "en-IN";
            rec.onresult = function (e) { var t = ""; for (var i = e.resultIndex; i < e.results.length; i++) t += e.results[i][0].transcript; cap.textContent = t; cap.hidden = !t; };
            rec.onend = function () { if (S && captions) try { rec.start(); } catch (x) { } };
            rec.start();
        } catch (x) { }
    }
    function stopCaptions() { if (rec) { try { rec.onend = null; rec.stop(); } catch (x) { } rec = null; } document.getElementById("showCap").hidden = true; }
})();
