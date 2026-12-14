/* Vishwaroopa Slides · Playback tab for video and sound.
   b.play = { s, e (trim, seconds), fi, fo (fade seconds), vol (0..1), auto, full, hide, loop, rewind, marks: [seconds], poster }.
   During the show the settings are applied to the <video>/<audio> element; bookmarks become small jump buttons. */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc;
    function med() { var b = SL.box(); return b && (b.kind === "video" || b.kind === "audio") ? b : null; }
    function setP(fn) { var b = med(); if (!b) { VK.toast("Select a video or sound first."); return; } SL.mark(); b.play = b.play || {}; fn(b.play, b); SL.commit(); }
    function isYt(b) { return !!SL.ytId(b.src); }

    on("pbToggle", function (k) { setP(function (p) { p[k] = !p[k]; if (!p[k]) delete p[k]; }); });
    on("pbStart", function (v) { setP(function (p) { if (v === "auto") p.auto = true; else delete p.auto; }); });
    on("pbVolume", function (v) { setP(function (p) { p.vol = +v; if (p.vol === 1) delete p.vol; }); });
    on("pbFadeIn", function (v) { setP(function (p) { p.fi = Math.max(0, +v || 0); if (!p.fi) delete p.fi; }); });
    on("pbFadeOut", function (v) { setP(function (p) { p.fo = Math.max(0, +v || 0); if (!p.fo) delete p.fo; }); });
    SL.refreshers.push(function () {
        var b = med(); if (!b) return; var p = b.play || {};
        ["full", "hide", "loop", "rewind"].forEach(function (k) { document.querySelectorAll('[data-cmd="pbToggle"][data-arg="' + k + '"]').forEach(function (x) { x.classList.toggle("on", !!p[k]); var i = x.querySelector("input"); if (i) i.checked = !!p[k]; }); });
        document.querySelectorAll('select[data-cmd="pbStart"]').forEach(function (s) { s.value = p.auto ? "auto" : "click"; });
        ["pbFadeIn", "pbFadeOut"].forEach(function (c) { document.querySelectorAll('input[data-cmd="' + c + '"]').forEach(function (i) { if (document.activeElement !== i) i.value = (c === "pbFadeIn" ? p.fi : p.fo) || 0; }); });
        document.querySelectorAll('[data-cmd="pbVolume"]').forEach(function (x) { if (x.tagName === "BUTTON") x.classList.toggle("on", +x.getAttribute("data-arg") === (p.vol == null ? 1 : p.vol)); });
    });

    // ------------------------------------------------------------ Trim, bookmarks and poster frame in one window
    var tw = null;
    function fmtT(t) { t = Math.max(0, +t || 0); var m = Math.floor(t / 60), s = (t - m * 60).toFixed(2); return m + ":" + (s < 10 ? "0" : "") + s; }
    function parseT(v) { var p = String(v || "0").split(":"); return p.length > 1 ? (+p[0]) * 60 + (+p[1] || 0) : +p[0] || 0; }
    on("pbTrim", function () {
        var b = med(); if (!b) { VK.toast("Select a video or sound first."); return; }
        if (isYt(b)) { VK.toast("Trim and bookmarks work on video and sound files you inserted, not on online videos.", "warning"); return; }
        var d = document.getElementById("dlgTrim"), host = d.querySelector(".sl-trim-host"), p = b.play || {};
        host.innerHTML = b.kind === "video" ? "<video src='" + esc(b.src) + "' controls preload='metadata'></video>" : "<audio src='" + esc(b.src) + "' controls preload='metadata'></audio>";
        var m = host.firstChild; tw = { b: b, m: m, s: p.s || 0, e: p.e || 0, marks: (p.marks || []).slice() };
        m.addEventListener("loadedmetadata", function () { if (!tw.e) tw.e = m.duration; drawTrim(); m.currentTime = tw.s; });
        m.addEventListener("timeupdate", function () { if (tw && tw.e && m.currentTime > tw.e) { m.pause(); m.currentTime = tw.e; } var c = d.querySelector("[data-trim-now]"); if (c) c.textContent = fmtT(m.currentTime); });
        drawTrim(); SL.dlg("dlgTrim");
    });
    function drawTrim() {
        if (!tw) return; var d = document.getElementById("dlgTrim"), dur = tw.m.duration || 0;
        d.querySelector("[data-trim='s']").value = fmtT(tw.s); d.querySelector("[data-trim='e']").value = fmtT(tw.e || dur);
        var bar = d.querySelector(".sl-trim-bar");
        if (dur) { bar.querySelector(".sl-trim-sel").style.left = tw.s / dur * 100 + "%"; bar.querySelector(".sl-trim-sel").style.right = (1 - (tw.e || dur) / dur) * 100 + "%"; }
        bar.querySelectorAll(".sl-trim-mk").forEach(function (x) { x.remove(); });
        tw.marks.forEach(function (t, i) { var k = document.createElement("i"); k.className = "sl-trim-mk"; k.style.left = (dur ? t / dur * 100 : 0) + "%"; k.title = "Bookmark " + (i + 1) + " at " + fmtT(t); bar.appendChild(k); });
        d.querySelector(".sl-trim-marks").innerHTML = tw.marks.length ? tw.marks.map(function (t, i) { return "<span class='sl-trim-chip'>" + (i + 1) + " · " + fmtT(t) + " <button type='button' data-cmd='pbMarkDel' data-arg='" + i + "' data-keep title='Remove bookmark'>×</button></span>"; }).join("") : "<small>No bookmarks yet.</small>";
    }
    document.addEventListener("change", function (e) { var i = e.target; if (!tw || !i.matches || !i.matches("[data-trim]")) return; var v = parseT(i.value), dur = tw.m.duration || 1e9; if (i.getAttribute("data-trim") === "s") tw.s = Math.max(0, Math.min(v, (tw.e || dur) - .1)); else tw.e = Math.max(tw.s + .1, Math.min(v, dur)); drawTrim(); });
    on("pbSetStart", function () { if (!tw) return; tw.s = Math.min(tw.m.currentTime, (tw.e || tw.m.duration) - .1); drawTrim(); });
    on("pbSetEnd", function () { if (!tw) return; tw.e = Math.max(tw.m.currentTime, tw.s + .1); drawTrim(); });
    on("pbMarkAdd", function () { if (!tw) return; var t = +tw.m.currentTime.toFixed(2); if (tw.marks.indexOf(t) < 0) tw.marks.push(t); tw.marks.sort(function (a, b) { return a - b; }); drawTrim(); });
    on("pbMarkDel", function (i) { if (!tw) return; tw.marks.splice(+i, 1); drawTrim(); });
    on("pbPoster", function () {
        if (!tw || tw.b.kind !== "video") { VK.toast("A poster frame is for video."); return; }
        var m = tw.m, c = document.createElement("canvas"); c.width = Math.min(960, m.videoWidth || 640); c.height = Math.round(c.width * (m.videoHeight || 360) / (m.videoWidth || 640));
        try { c.getContext("2d").drawImage(m, 0, 0, c.width, c.height); tw.poster = c.toDataURL("image/jpeg", .8); VK.toast("Poster frame set to " + fmtT(m.currentTime) + "."); } catch (e) { VK.toast("This video can't be captured.", "warning"); }
    });
    on("pbTrimOk", function () {
        if (!tw) return; var b = tw.b, dur = tw.m.duration || 0;
        SL.mark(); var p = b.play = b.play || {};
        if (tw.s > .05) p.s = +tw.s.toFixed(2); else delete p.s;
        if (tw.e && dur && tw.e < dur - .05) p.e = +tw.e.toFixed(2); else delete p.e;
        if (tw.marks.length) p.marks = tw.marks; else delete p.marks;
        if (tw.poster) p.poster = tw.poster;
        SL.commit(); SL.close("dlgTrim"); try { tw.m.pause(); } catch (e) { } tw = null;
    });
    on("pbTrimCancel", function () { if (tw) try { tw.m.pause(); } catch (e) { } SL.close("dlgTrim"); tw = null; });
    on("pbPosterReset", function () { setP(function (p) { delete p.poster; }); });

    // ------------------------------------------------------------ drawing: the settings travel on the element as data
    SL.boxHooks.push(function (b, mode, o) {
        if ((b.kind !== "video" && b.kind !== "audio") || !b.play) return;
        var p = b.play;
        if (mode === "show") {
            var attrs = " data-play='" + esc(JSON.stringify({ s: p.s || 0, e: p.e || 0, fi: p.fi || 0, fo: p.fo || 0, vol: p.vol == null ? 1 : p.vol, auto: !!p.auto, full: !!p.full, loop: !!p.loop, rewind: !!p.rewind })) + "'" + (p.poster ? " poster='" + esc(p.poster) + "'" : "");
            o.inner = o.inner.replace(/<(video|audio) /, "<$1" + attrs + " ");
            if (p.marks && p.marks.length) o.inner += "<div class='sl-pb-marks'>" + p.marks.map(function (t, i) { return "<button type='button' data-pbjump='" + t + "' title='Jump to bookmark " + (i + 1) + "'>" + (i + 1) + "</button>"; }).join("") + "</div>";
            if (p.hide && !p.auto) o.cls += " pb-hide";
        } else {
            if (p.poster && b.kind === "video") o.inner = o.inner.replace("<div class='sl-media'>", "<div class='sl-media' style='background:#000 url(" + esc(p.poster).replace(/'/g, "") + ") center/cover'>");
            var tags = []; if (p.s || p.e) tags.push("<i class='fa fa-scissors'></i>"); if (p.auto) tags.push("<i class='fa fa-bolt'></i>"); if (p.loop) tags.push("<i class='fa fa-repeat'></i>"); if (p.marks && p.marks.length) tags.push("<i class='fa fa-bookmark'></i>" + p.marks.length);
            if (tags.length && mode === "edit") o.inner += "<span class='sl-pb-tags'>" + tags.join(" ") + "</span>";
        }
    });
    function cfg(m) { try { return JSON.parse(m.getAttribute("data-play") || "null"); } catch (e) { return null; } }
    var fades = [];
    function tick(m) {
        var c = cfg(m); if (!c) return;
        var t = m.currentTime, end = c.e || m.duration || 0, v = c.vol;
        if (c.fi && t - c.s < c.fi) v *= Math.max(0, (t - c.s) / c.fi);
        if (c.fo && end && end - t < c.fo) v *= Math.max(0, (end - t) / c.fo);
        try { m.volume = Math.max(0, Math.min(1, v)); } catch (e) { }
        if (c.e && t >= c.e) { if (c.loop) m.currentTime = c.s; else { m.pause(); if (c.rewind) m.currentTime = c.s; if (c.full && document.fullscreenElement === m) document.exitFullscreen(); } }
    }
    document.addEventListener("loadedmetadata", function (e) { var m = e.target, c = cfg(m); if (!c) return; if (c.s) m.currentTime = c.s; m.loop = c.loop && !c.e; }, true);
    document.addEventListener("timeupdate", function (e) { if (e.target.getAttribute && e.target.getAttribute("data-play")) tick(e.target); }, true);
    document.addEventListener("play", function (e) { var m = e.target, c = cfg(m); if (!c) return; if (c.s && m.currentTime < c.s) m.currentTime = c.s; tick(m); if (c.full && m.requestFullscreen && m.tagName === "VIDEO") m.requestFullscreen().catch(function () { }); var box = m.closest(".sl-box"); if (box) box.classList.add("pb-on"); }, true);
    document.addEventListener("ended", function (e) { var m = e.target, c = cfg(m); if (!c) return; if (c.rewind) m.currentTime = c.s; }, true);
    document.addEventListener("click", function (e) { var j = e.target.closest && e.target.closest("[data-pbjump]"); if (!j) return; e.stopPropagation(); var m = j.closest(".sl-box").querySelector("video,audio"); if (m) { m.currentTime = +j.getAttribute("data-pbjump"); m.play(); } }, true);
    // start by themselves when the slide comes up
    SL.onShowEnter = (function (prev) {
        return function (idx, pos, mode) {
            if (prev) prev(idx, pos, mode);
            setTimeout(function () {
                var L = document.querySelector("#showStage .sl-layer:last-child"); if (!L) return;
                L.querySelectorAll("video[data-play],audio[data-play]").forEach(function (m) { var c = cfg(m); if (c && c.auto) { var p = m.play(); if (p && p.catch) p.catch(function () { }); } });
            }, 350);
        };
    })(SL.onShowEnter);

    // ------------------------------------------------------------ Video format: a few frames that reuse the picture styles
    on("pbStyle", function (st) { setP(function (p, b) { if (st) b.picStyle = st; else delete b.picStyle; }); });
    SL.boxHooks.push(function (b, mode, o) { if (b.kind === "video" && b.picStyle) o.cls += " vs-" + b.picStyle; });
})();
