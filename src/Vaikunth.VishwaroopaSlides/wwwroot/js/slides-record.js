/* Vishwaroopa Slides · the Record tab: record the slide show with your voice (and camera) slide by slide,
   screen recording, record audio, Save as Show (.ppsx) and Export to Video (the show recorded as a video file).
   Recordings stay in the deck as data: s.narration = { src, dur, cam } on each slide; a slide's timing becomes its narration length. */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc;
    var MAX_MB = 40;

    function mime(video) {
        var l = video ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"] : ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
        if (!window.MediaRecorder) return "";
        for (var i = 0; i < l.length; i++) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(l[i])) return l[i];
        return "";
    }
    function toData(blob, done) { var r = new FileReader(); r.onload = function () { done(r.result); }; r.readAsDataURL(blob); }
    function stopTracks(st) { if (st) st.getTracks().forEach(function (t) { t.stop(); }); }
    function fmt(sec) { sec = Math.max(0, Math.floor(sec)); return Math.floor(sec / 60) + ":" + ("0" + sec % 60).slice(-2); }
    function noMedia() { VK.toast("This browser can't record here. Use Chrome, Edge or Firefox on a secure (https) address.", "error"); }
    function tooBig(blob) { if (blob.size > MAX_MB * 1048576) { VK.toast("That recording is over " + MAX_MB + " MB, too big to keep in the presentation. Try a shorter one.", "error"); return true; } return false; }
    var camOn = false, micOn = true;
    try { camOn = localStorage.getItem("vk-sl-rec-cam") === "1"; } catch (e) { }

    // ================================================================ Record the slide show (narration per slide)
    var R = null; // { stream, rec, chunks, idx, t0, paused, pausedMs, bar }
    function bar() {
        var show = SL.showEl(), el = document.createElement("div");
        el.className = "sl-recbar";
        el.innerHTML = "<span class='sl-rec-dot'></span><b class='sl-rec-t'>0:00</b><span class='sl-rec-s'></span>" +
            "<button type='button' data-rec='pause' title='Pause'><i class='fa fa-pause'></i></button>" +
            "<button type='button' data-rec='redo' title='Record this slide again'><i class='fa fa-repeat'></i></button>" +
            "<button type='button' data-rec='stop' title='Stop recording'><i class='fa fa-stop'></i> Stop</button>";
        show.appendChild(el);
        el.addEventListener("click", function (e) {
            e.stopPropagation(); var b = e.target.closest("[data-rec]"); if (!b || !R) return;
            var k = b.getAttribute("data-rec");
            if (k === "stop") SL.endShow();
            else if (k === "pause") {
                if (!R.rec) return;
                if (R.paused) { R.rec.resume(); R.pausedMs += Date.now() - R.paused; R.paused = 0; } else { R.rec.pause(); R.paused = Date.now(); }
                el.classList.toggle("paused", !!R.paused); b.innerHTML = R.paused ? "<i class='fa fa-circle'></i>" : "<i class='fa fa-pause'></i>"; b.title = R.paused ? "Carry on" : "Pause";
            } else if (k === "redo") { segment(R.idx, true); VK.toast("Recording this slide again.", "info", { duration: 1800 }); }
        });
        el.addEventListener("mousedown", function (e) { e.stopPropagation(); });
        if (R.stream.getVideoTracks().length) {
            var v = document.createElement("video"); v.className = "sl-rec-cam live"; v.muted = true; v.autoplay = true; v.playsInline = true; v.srcObject = R.stream; show.appendChild(v); R.camEl = v;
        }
        R.tick = setInterval(function () { if (!R) return; var ms = Date.now() - R.t0 - R.pausedMs - (R.paused ? Date.now() - R.paused : 0); el.querySelector(".sl-rec-t").textContent = fmt(ms / 1000); }, 250);
        return el;
    }
    /** close the running piece (saving it on its slide) and start a new one for slide idx */
    function segment(idx, redo) {
        if (!R) return;
        var old = R.rec, oldIdx = R.idx;
        if (old && old.state !== "inactive") { old._keep = !redo; old.stop(); }
        R.idx = idx; R.t0 = Date.now(); R.pausedMs = 0; R.paused = 0;
        if (idx == null) return;
        var chunks = [], rec;
        try { rec = new MediaRecorder(R.stream, R.type ? { mimeType: R.type } : undefined); } catch (e) { noMedia(); return; }
        rec._keep = true;
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = function () {
            if (!rec._keep || !chunks.length) return;
            var dur = (Date.now() - rec._t0 - rec._paused) / 1000, blob = new Blob(chunks, { type: chunks[0].type || R0type });
            if (dur < .6 || tooBig(blob)) return;
            var s = SL.deck.slides[rec._idx]; if (!s) return;
            toData(blob, function (src) {
                SL.mark(); s.narration = { src: src, dur: Math.round(dur * 10) / 10, cam: !!rec._cam };
                s.advanceAfter = Math.max(1, Math.round(dur)); SL.changed(); SL.drawThumb && SL.drawThumb(); markStage();
            });
        };
        var R0type = R.type;
        rec._idx = idx; rec._t0 = Date.now(); rec._paused = 0; rec._cam = R.stream.getVideoTracks().length > 0;
        var pr = rec.pause, rs = rec.resume, pAt = 0;
        rec.pause = function () { pAt = Date.now(); pr.call(rec); };
        rec.resume = function () { rec._paused += Date.now() - pAt; rs.call(rec); };
        rec.start(500); R.rec = rec;
        var b = document.querySelector(".sl-recbar .sl-rec-s"); if (b) b.textContent = "Slide " + (idx + 1);
        void oldIdx;
    }
    function startRecording(from) {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { noMedia(); return; }
        VK.closeRibbonMenus();
        navigator.mediaDevices.getUserMedia({ audio: micOn ? { echoCancellation: true, noiseSuppression: true } : false, video: camOn ? { width: 320, height: 320, facingMode: "user" } : false }).then(function (stream) {
            R = { stream: stream, type: mime(camOn), idx: null, t0: Date.now(), pausedMs: 0, paused: 0 };
            document.getElementById("optTimings").checked = true;
            SL.startShow({ from: from === "current" ? "current" : "start", noTimers: true, mode: "record" });
            R.bar = bar();
            VK.toast("Recording. Speak, and move through the slides as you present. Stop, or Esc, ends it.", "info", { duration: 4000 });
        }).catch(function (e) { VK.toast(e && e.name === "NotAllowedError" ? "The microphone (or camera) wasn't allowed. Allow it in the browser's address bar and try again." : "No microphone or camera found.", "error"); });
    }
    function stopRecording() {
        if (!R) return;
        segment(null); clearInterval(R.tick);
        var st = R.stream; setTimeout(function () { stopTracks(st); }, 400);
        if (R.bar) R.bar.remove(); if (R.camEl) R.camEl.remove();
        R = null;
        setTimeout(function () { VK.toast("Recording saved on each slide. Its timing now follows your narration.", "success"); SL.refresh(); }, 700);
    }
    on("recordShow", function (from) { startRecording(from); });
    on("recCam", function () { camOn = !camOn; try { localStorage.setItem("vk-sl-rec-cam", camOn ? "1" : "0"); } catch (e) { } VK.toast(camOn ? "The camera will be recorded too, shown in a round bubble." : "Voice only: the camera stays off.", "info"); SL.refresh(); });
    on("recClear", function (which) {
        VK.closeRibbonMenus();
        var list = which === "all" ? SL.deck.slides : [SL.slide()], has = list.filter(function (s) { return s.narration; });
        if (!has.length) { VK.toast(which === "all" ? "No slide has a recording." : "This slide has no recording."); return; }
        SL.mark(); has.forEach(function (s) { delete s.narration; s.advanceAfter = null; }); SL.changed(); SL.drawThumb(); markStage(); SL.refresh();
        VK.toast("Recording cleared from " + has.length + " slide" + (has.length > 1 ? "s" : "") + ".", "success");
    });

    // ---- playing narration in the show
    var player = null;
    function stopPlayer() { if (player) { try { player.pause(); } catch (e) { } player.remove(); player = null; } }
    SL.onShowEnter = (function (prev) {
        return function (idx, pos, mode) {
            if (prev) prev(idx, pos, mode);
            if (mode === "record") { segment(idx); return; }
            stopPlayer();
            var s = SL.deck.slides[idx]; if (!s || !s.narration) return;
            var n = s.narration, el = document.createElement(n.cam ? "video" : "audio");
            el.src = n.src; el.autoplay = true; el.playsInline = true; el.className = n.cam ? "sl-rec-cam" : "sl-rec-audio";
            SL.showEl().appendChild(el); player = el;
            var p = el.play(); if (p && p.catch) p.catch(function () { });
        };
    })(SL.onShowEnter);
    SL.onShowEnd = (function (prev) {
        return function (mode) { if (prev) prev(mode); stopPlayer(); if (mode === "record") stopRecording(); if (mode === "video") stopVideo(); };
    })(SL.onShowEnd);

    // ---- a small speaker on slides that have a recording (click plays it)
    var edPlayer = null;
    function markStage() {
        var sl = SL.slideEl(); if (!sl) return;
        var old = SL.stage.querySelector(".sl-narr"); if (old) old.remove();
        var s = SL.slide(); if (!s || !s.narration) return;
        var b = document.createElement("button"); b.type = "button"; b.className = "sl-narr"; b.setAttribute("data-cmd", "recPlay");
        b.title = "Recorded narration · " + fmt(s.narration.dur) + (s.narration.cam ? " with camera" : "") + ". Click to play.";
        b.innerHTML = "<i class='fa fa-" + (s.narration.cam ? "video-camera" : "volume-up") + "'></i>";
        SL.stage.appendChild(b);
    }
    var baseDraw = SL.drawStage;
    SL.drawStage = function () { var r = baseDraw.apply(this, arguments); markStage(); return r; };
    on("recPlay", function () {
        var s = SL.slide(); if (!s.narration) return;
        if (edPlayer) { edPlayer.pause(); edPlayer.remove(); edPlayer = null; return; }
        edPlayer = document.createElement(s.narration.cam ? "video" : "audio"); edPlayer.src = s.narration.src; edPlayer.className = s.narration.cam ? "sl-rec-cam edit" : "";
        if (s.narration.cam) document.body.appendChild(edPlayer);
        edPlayer.onended = function () { if (edPlayer) { edPlayer.remove(); edPlayer = null; } };
        edPlayer.play();
    });
    SL.stage.addEventListener("mousedown", function (e) { if (e.target.closest && e.target.closest(".sl-narr")) e.stopPropagation(); }, true);

    // ================================================================ Record audio (a sound box) and screen recording (a video box)
    var M = null; // a running mic or screen recording: { kind, stream, rec, chunks, t0, el }
    function miniBar(label, onStop) {
        var el = document.createElement("div"); el.className = "sl-recbar float";
        el.innerHTML = "<span class='sl-rec-dot'></span><b class='sl-rec-t'>0:00</b><span class='sl-rec-s'>" + esc(label) + "</span><button type='button' data-rec='cancel' title='Throw away'><i class='fa fa-times'></i></button><button type='button' data-rec='stop'><i class='fa fa-stop'></i> Stop</button>";
        document.body.appendChild(el);
        var t0 = Date.now(), tick = setInterval(function () { el.querySelector(".sl-rec-t").textContent = fmt((Date.now() - t0) / 1000); }, 250);
        el.addEventListener("click", function (e) { var b = e.target.closest("[data-rec]"); if (!b) return; onStop(b.getAttribute("data-rec") === "stop"); });
        return { el: el, done: function () { clearInterval(tick); el.remove(); } };
    }
    function record(stream, kind, label, insert) {
        var type = mime(kind === "video"), chunks = [], rec;
        try { rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined); } catch (e) { stopTracks(stream); noMedia(); return; }
        var keep = true, ui = miniBar(label, function (k) { keep = k; if (rec.state !== "inactive") rec.stop(); });
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = function () {
            ui.done(); stopTracks(stream); M = null;
            if (!keep || !chunks.length) { VK.toast("Recording thrown away."); return; }
            var blob = new Blob(chunks, { type: chunks[0].type || type }); if (tooBig(blob)) return;
            toData(blob, insert);
        };
        stream.getTracks().forEach(function (t) { t.addEventListener("ended", function () { if (rec.state !== "inactive") rec.stop(); }); });
        rec.start(500); M = { rec: rec };
    }
    on("recAudio", function () {
        VK.closeRibbonMenus();
        if (M) { VK.toast("A recording is already running."); return; }
        if (!navigator.mediaDevices || !window.MediaRecorder) { noMedia(); return; }
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function (st) {
            record(st, "audio", "Recording audio", function (src) {
                var n = SL.slide().boxes.filter(function (b) { return b.kind === "audio"; }).length + 1;
                SL.addBox({ kind: "audio", src: src, alt: "Recorded sound " + n, x: 44, y: 42, w: 12, h: 16 });
                VK.toast("Sound added to the slide. It plays in the show.", "success");
            });
        }).catch(function () { VK.toast("The microphone wasn't allowed. Allow it in the browser's address bar and try again.", "error"); });
    });
    on("screenRec", function () {
        VK.closeRibbonMenus();
        if (M) { VK.toast("A recording is already running."); return; }
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia || !window.MediaRecorder) { noMedia(); return; }
        navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true }).then(function (scr) {
            var go = function (mic) {
                var st = scr;
                if (mic && mic.getAudioTracks().length) {   // your voice and the screen's sound together
                    try {
                        var C = window.AudioContext || window.webkitAudioContext, ac = new C(), dst = ac.createMediaStreamDestination();
                        [scr, mic].forEach(function (x) { if (x.getAudioTracks().length) ac.createMediaStreamSource(x).connect(dst); });
                        st = new MediaStream(scr.getVideoTracks().concat(dst.stream.getAudioTracks()));
                        scr.getVideoTracks()[0].addEventListener("ended", function () { stopTracks(mic); ac.close(); });
                    } catch (e) { st = scr; }
                }
                record(st, "video", "Recording the screen", function (src) {
                    var w = 60, h = w * SL.W() / SL.H * 9 / 16;
                    SL.addBox({ kind: "video", src: src, alt: "Screen recording", x: (100 - w) / 2, y: (100 - h) / 2, w: w, h: h });
                    VK.toast("Screen recording added to the slide. It plays in the show.", "success");
                });
            };
            if (micOn && navigator.mediaDevices.getUserMedia) navigator.mediaDevices.getUserMedia({ audio: true }).then(go).catch(function () { go(null); }); else go(null);
        }).catch(function () { VK.toast("Screen recording cancelled."); });
    });

    // ================================================================ Save as Show (.ppsx)
    on("saveShow", function () {
        VK.closeRibbonMenus();
        var name = VK.fileName().replace(/\.pptx$/i, "") + ".ppsx";
        VK.toast("Preparing " + name + "…");
        Promise.resolve(VK.exportLocal(name, { show: true })).then(function () { VK.toast("Downloaded " + name + ". It opens straight into the slide show in PowerPoint.", "success"); })
            .catch(function (e) { VK.toast("Not saved: " + (e && e.message || e), "error"); });
    });

    // ================================================================ Export to Video: the show plays by itself while this tab is recorded
    var V = null;
    on("videoExport", function (q) {
        VK.closeRibbonMenus();
        var d = document.getElementById("slVideoDialog"); if (!d) return;
        if (q) { var s = document.getElementById("vidQuality"); if (s) s.value = q; }
        d.showModal();
    });
    on("videoExportOk", function () {
        var d = document.getElementById("slVideoDialog"); VK.closeDialog(d);
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia || !window.MediaRecorder) { noMedia(); return; }
        var q = document.getElementById("vidQuality").value, secs = Math.max(1, parseFloat(document.getElementById("vidSecs").value) || 5), useRec = document.getElementById("vidUseRec").checked;
        var size = { "1080": [1920, 1080], "720": [1280, 720], "480": [854, 480] }[q] || [1920, 1080];
        VK.toast("Pick this tab (\"This tab\") in the window that opens. The show then plays by itself and is saved as a video.", "info", { duration: 6000 });
        navigator.mediaDevices.getDisplayMedia({ video: { width: { ideal: size[0] }, height: { ideal: size[1] }, frameRate: 30, displaySurface: "browser" }, audio: true, preferCurrentTab: true, selfBrowserSurface: "include" }).then(function (st) {
            var type = mime(true), chunks = [], rec;
            try { rec = new MediaRecorder(st, { mimeType: type || undefined, videoBitsPerSecond: q === "1080" ? 8000000 : q === "720" ? 5000000 : 2500000 }); } catch (e) { stopTracks(st); noMedia(); return; }
            rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
            rec.onstop = function () {
                stopTracks(st); var keep = V && V.keep; V = null;
                if (!keep || !chunks.length) { VK.toast("Video export stopped."); return; }
                var ext = /mp4/.test(chunks[0].type || type) ? ".mp4" : ".webm";
                VK.download(new Blob(chunks, { type: chunks[0].type || type }), VK.fileName().replace(/\.pptx$/i, "") + ext);
                VK.toast("Video saved. It plays in any browser, VLC, YouTube and most players.", "success");
            };
            st.getVideoTracks()[0].addEventListener("ended", function () { if (V) { V.keep = true; SL.endShow(); } });
            V = { rec: rec, secs: secs, useRec: useRec, keep: false, last: 0, timer: null };
            SL.startShow({ from: "start", noTimers: true, mode: "video" });
            setTimeout(function () { if (!V) return; rec.start(1000); V.last = Date.now(); V.timer = setInterval(drive, 200); }, 900);
        }).catch(function () { VK.toast("Video export cancelled."); });
    });
    /** moves the show on: each animation after 1.2 s, each slide after its timing (narration, rehearsed time or the default) */
    function drive() {
        var i = SL.showInfo(); if (!V || !i) return;
        if (i.ended) { V.keep = true; clearInterval(V.timer); setTimeout(function () { SL.endShow(); }, 600); return; }
        var s = SL.deck.slides[i.idx], wait = i.step < i.steps ? 1.2 : (V.useRec && s.narration ? s.narration.dur + .5 : V.useRec && s.advanceAfter != null ? s.advanceAfter : V.secs);
        if (i.step === 0 && V.lastIdx !== i.idx) { V.lastIdx = i.idx; V.last = Date.now(); var t = s.transition; if (t && t.type !== "none") V.last += (t.dur || .7) * 1000; }
        if (Date.now() - V.last >= wait * 1000) { V.last = Date.now(); SL.showNext(); }
    }
    function stopVideo() { if (!V) return; clearInterval(V.timer); if (V.rec.state !== "inactive") V.rec.stop(); }

    // keep the camera toggle lit
    SL.refreshers.push(function () { document.querySelectorAll('[data-cmd="recCam"]').forEach(function (b) { b.classList.toggle("on", camOn); }); });
})();
