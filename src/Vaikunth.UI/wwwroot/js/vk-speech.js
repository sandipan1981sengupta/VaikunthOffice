/* Vaikunth Desk · speech to text in every browser.
   Where the browser has no speech recognition (Firefox, Safari on some systems), or the admin asks for it
   (Speech:PreferServer, so audio stays on the company's server), this stands in for the browser's own
   SpeechRecognition: it records the microphone, cuts the sound at pauses, and the server's Whisper model
   (POST /speech/transcribe) writes the words. Dictation, live subtitles and the presenter coach use it unchanged.
   ES5 only. */
(function () {
    "use strict";
    var native = window.SpeechRecognition || window.webkitSpeechRecognition || null, status = null;
    var RATE = 16000, MAX_SEC = 12, PAUSE_MS = 650, LEVEL = 0.012;

    function getStatus() {
        if (status) return status;
        status = fetch("/speech/status", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : { server: false }; }).catch(function () { return { server: false }; });
        return status;
    }
    function resultList(items) {
        var list = items.map(function (t) { var r = [{ transcript: t, confidence: 0.9 }]; r.isFinal = true; return r; });
        list.item = function (i) { return list[i]; };
        return list;
    }
    function pcm16(chunks, rate) {
        var n = 0; chunks.forEach(function (c) { n += c.length; });
        var all = new Float32Array(n), o = 0; chunks.forEach(function (c) { all.set(c, o); o += c.length; });
        var ratio = rate / RATE, len = Math.floor(n / ratio), out = new DataView(new ArrayBuffer(len * 2));
        for (var i = 0; i < len; i++) {
            // average the samples that fall into this one (a simple low-pass before thinning out)
            var a = Math.floor(i * ratio), b = Math.min(n, Math.floor((i + 1) * ratio)), s = 0, k = 0;
            for (var j = a; j < b; j++) { s += all[j]; k++; }
            var v = Math.max(-1, Math.min(1, k ? s / k : 0));
            out.setInt16(i * 2, v < 0 ? v * 0x8000 : v * 0x7FFF, true);
        }
        return out.buffer;
    }

    /** Works like the browser's SpeechRecognition (start, stop, abort, onresult, onend, onerror, lang, continuous). */
    function ServerRecognition() {
        this.lang = document.documentElement.lang || "en-IN"; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1;
        this.onresult = null; this.onend = null; this.onerror = null; this.onstart = null; this.onspeechend = null;
        this._texts = []; this._busy = 0; this._on = false;
    }
    ServerRecognition.prototype._fire = function (name, ev) { var f = this["on" + name]; if (typeof f === "function") try { f.call(this, ev || {}); } catch (e) { if (window.console) console.error(e); } };
    ServerRecognition.prototype.start = function () {
        if (this._on) return; this._on = true; var me = this;
        getStatus().then(function (s) {
            if (!me._on) return;
            if (!s.server) { me._on = false; me._fire("error", { error: "service-not-allowed", message: "Speech isn't available in this browser. Ask your admin to turn on server speech, or use Chrome or Edge." }); me._fire("end"); return; }
            return navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }).then(function (stream) {
                if (!me._on) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
                var Ctx = window.AudioContext || window.webkitAudioContext, ctx = new Ctx(), src = ctx.createMediaStreamSource(stream), node = ctx.createScriptProcessor(4096, 1, 1);
                me._stream = stream; me._ctx = ctx; me._node = node; me._chunks = []; me._voiced = false; me._quietSince = 0; me._len = 0;
                node.onaudioprocess = function (e) {
                    if (!me._on) return;
                    var d = e.inputBuffer.getChannelData(0), sum = 0; for (var i = 0; i < d.length; i += 8) sum += d[i] * d[i];
                    var rms = Math.sqrt(sum / (d.length / 8)), now = Date.now();
                    if (rms > LEVEL) { me._voiced = true; me._quietSince = 0; } else if (!me._quietSince) me._quietSince = now;
                    if (me._voiced || me._chunks.length < 3) { me._chunks.push(new Float32Array(d)); me._len += d.length; }
                    if (!me._voiced && me._chunks.length > 3) { me._len -= me._chunks.shift().length; }      // keep a little lead-in only
                    if (me._voiced && ((me._quietSince && now - me._quietSince > PAUSE_MS) || me._len / ctx.sampleRate > MAX_SEC)) me._send();
                };
                src.connect(node); node.connect(ctx.destination);
                me._fire("start"); me._fire("audiostart");
            });
        }).catch(function (e) { me._on = false; me._fire("error", { error: e && e.name === "NotAllowedError" ? "not-allowed" : "audio-capture", message: e && e.message }); me._fire("end"); });
    };
    ServerRecognition.prototype._send = function () {
        var me = this, chunks = this._chunks, rate = this._ctx.sampleRate;
        this._chunks = []; this._len = 0; this._voiced = false; this._quietSince = 0;
        if (!chunks.length) return;
        this._busy++;
        fetch("/speech/transcribe?lang=" + encodeURIComponent(this.lang || ""), { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/octet-stream", "RequestVerificationToken": (document.querySelector('input[name="__RequestVerificationToken"]') || {}).value || "" }, body: pcm16(chunks, rate) })
            .then(function (r) { return r.json(); })
            .then(function (j) {
                if (!j.ok) { me._fire("error", { error: "network", message: j.error }); return; }
                var t = String(j.text || "").trim(); if (!t) return;
                me._texts.push(t);
                me._fire("result", { resultIndex: me._texts.length - 1, results: resultList(me._texts) });
                if (!me.continuous) me.stop();
            })
            .catch(function () { me._fire("error", { error: "network", message: "The server didn't answer." }); })
            .then(function () { me._busy--; if (!me._on && !me._busy) me._end(); });
    };
    ServerRecognition.prototype._close = function () {
        try { if (this._node) { this._node.disconnect(); this._node.onaudioprocess = null; } } catch (e) { }
        try { if (this._stream) this._stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { }
        try { if (this._ctx) this._ctx.close(); } catch (e) { }
        this._node = this._stream = null;
    };
    ServerRecognition.prototype._end = function () { if (this._ended) return; this._ended = true; this._fire("end"); };
    ServerRecognition.prototype.stop = function () {
        if (!this._on) return; var last = this._voiced && this._chunks && this._chunks.length;
        if (last) this._send();
        this._on = false; this._close(); this._fire("speechend");
        if (!this._busy) this._end();
    };
    ServerRecognition.prototype.abort = function () { this._on = false; this._close(); this._end(); };
    ServerRecognition.prototype.addEventListener = function (n, f) { this["on" + n] = f; };

    window.VKServerRecognition = ServerRecognition;
    window.VKSpeech = { status: getStatus, native: native, Server: ServerRecognition };
    // no speech in this browser: the server takes over (it says so if the admin hasn't set it up)
    if (!native && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) window.SpeechRecognition = ServerRecognition;
    // the admin wants audio kept on the company's server: use it even where the browser has its own
    if (native && window.fetch && document.body && /^(pages|workbook|slides)$/.test(document.body.dataset.app || "")) {
        getStatus().then(function (s) { if (s.prefer) { window.SpeechRecognition = ServerRecognition; window.webkitSpeechRecognition = ServerRecognition; } });
    }
})();
