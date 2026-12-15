/* Vaikunth Desk · letter-by-letter live editing, shared by Pages and Slides.
   A Yjs document (MIT, loaded on demand from /lib/yjs) travels over the co-editing hub (/hubs/coedit) as small
   binary updates. Text merges character by character, so two people typing in the same paragraph both keep
   their letters. The first person in the room seeds it from the saved file; later arrivals take the room's copy.
     y1 {sv, back}  "here is what I have, send me the rest"      y2 {to, u}  the answer      yu {u}  a live change
   ES5 only. */
(function () {
    "use strict";
    function b64(u8) { var s = "", i, n = u8.length; for (i = 0; i < n; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, Math.min(n, i + 0x8000))); return btoa(s); }
    function unb64(t) { var s = atob(t), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }

    /** opts: seed(doc) fills an empty room from the open file; adopt(doc) replaces the open file with the room's;
        flush() sends my unsent typing before theirs is applied; remote(doc, events) after their change. */
    function Live(opts) {
        this.o = opts; this.doc = new Y.Doc(); this.ready = false; this.conn = null; this.q = []; this.qt = 0; this.wait = 0;
        var me = this;
        this.doc.on("update", function (u, origin) { if (origin === "remote" || !me.conn) return; me.q.push(u); if (!me.qt) me.qt = setTimeout(function () { me.push(); }, 40); });
    }
    Live.prototype.push = function () {
        this.qt = 0; if (!this.q.length || !this.conn) { this.q = []; return; }
        var u = this.q.length > 1 ? Y.mergeUpdates(this.q) : this.q[0]; this.q = [];
        this.send({ t: "yu", u: b64(u) });
    };
    Live.prototype.send = function (op) { if (this.conn) this.conn.invoke("Op", JSON.stringify(op)).catch(function () { }); };
    /** After Join: others is how many people were already in the room. */
    Live.prototype.connect = function (conn, others) {
        var me = this; this.conn = conn;
        if (this.ready) { this.send({ t: "y1", sv: b64(Y.encodeStateVector(this.doc)) }); return; }   // came back after a drop
        if (!others) { this.seed(); return; }
        var ask = function () { if (!me.ready) me.send({ t: "y1", sv: b64(Y.encodeStateVector(me.doc)) }); };
        ask(); setTimeout(ask, 1500); setTimeout(ask, 3200);
        clearTimeout(this.wait); this.wait = setTimeout(function () { if (!me.ready) me.seed(); }, 6000);
    };
    Live.prototype.seed = function () {
        var me = this; clearTimeout(this.wait);
        this.doc.transact(function () { me.o.seed(me.doc); }, "seed");
        this.ready = true; if (this.o.ready) this.o.ready(this.doc, true);
    };
    Live.prototype.change = function (fn) { if (!this.ready) return; this.doc.transact(fn, "local"); };
    Live.prototype.apply = function (u) {
        if (this.ready && this.o.flush) this.o.flush();
        var events = [], me = this, h = function (ev, tr) { if (tr.origin === "remote") events.push.apply(events, ev); };
        var root = this.o.watch ? this.o.watch(this.doc) : [];
        root.forEach(function (t) { t.observeDeep(h); });
        try { Y.applyUpdate(this.doc, u, "remote"); } finally { root.forEach(function (t) { t.unobserveDeep(h); }); }
        if (this.ready && events.length && this.o.remote) this.o.remote(this.doc, events);
        return events.length;
    };
    /** Returns true when the message was one of ours. */
    Live.prototype.receive = function (from, op) {
        if (!op || !/^y[12u]$/.test(op.t)) return false;
        if (op.t === "y1") {
            if (!this.ready) return true;
            this.send({ t: "y2", to: from, u: b64(Y.encodeStateAsUpdate(this.doc, unb64(op.sv))) });
            if (!op.back) this.send({ t: "y1", sv: b64(Y.encodeStateVector(this.doc)), back: 1 });
            return true;
        }
        if (op.t === "y2" && op.to && this.conn && op.to !== this.conn.connectionId) return true;
        var u = unb64(op.u);
        if (!this.ready && op.t === "y2") {
            clearTimeout(this.wait);
            Y.applyUpdate(this.doc, u, "remote");
            this.ready = true; this.o.adopt(this.doc); if (this.o.ready) this.o.ready(this.doc, false);
            return true;
        }
        this.apply(u);
        return true;
    };

    // ------------------------------------------------------------ helpers the editors share
    /** Smallest edit that turns a into b (common start and end kept). */
    function diff(a, b) {
        var p = 0, n = Math.min(a.length, b.length);
        while (p < n && a.charCodeAt(p) === b.charCodeAt(p)) p++;
        var s = 0; while (s < n - p && a.charCodeAt(a.length - 1 - s) === b.charCodeAt(b.length - 1 - s)) s++;
        return { at: p, del: a.length - p - s, ins: b.slice(p, b.length - s) };
    }
    function setText(yt, now) { var d = diff(yt.toString(), now); if (d.del) yt.delete(d.at, d.del); if (d.ins) yt.insert(d.at, d.ins); return d.del || d.ins.length; }
    /** The caret as characters of text from the start of el (and back). */
    function caretOffset(el) {
        var s = window.getSelection(); if (!s || !s.rangeCount) return -1;
        var r = s.getRangeAt(0); if (!el.contains(r.startContainer)) return -1;
        var pre = document.createRange(); pre.selectNodeContents(el); pre.setEnd(r.startContainer, r.startOffset);
        return pre.toString().length;
    }
    function setCaret(el, off) {
        var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null, false), n, left = off, last = null;
        while ((n = w.nextNode())) { last = n; if (left <= n.length) break; left -= n.length; }
        var r = document.createRange();
        if (n) r.setStart(n, Math.max(0, left)); else if (last) r.setStart(last, last.length); else r.setStart(el, 0);
        r.collapse(true); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    }
    /** Put new HTML into el and keep my caret where it was, moved along by text that arrived before it. */
    function morph(el, html, keepCaret) {
        var off = keepCaret ? caretOffset(el) : -1, before = off >= 0 ? el.textContent : "";
        el.innerHTML = html;
        if (off < 0) return;
        var after = el.textContent, d = diff(before, after);
        if (d.at < off) off = Math.max(d.at, off + after.length - before.length);
        setCaret(el, Math.min(off, after.length));
    }
    /** Coloured carets for the others: list of {color, name, rect}. */
    var layer = null;
    function carets(list) {
        if (!layer) { layer = document.createElement("div"); layer.className = "vk-live-carets"; document.body.appendChild(layer); }
        layer.innerHTML = list.map(function (c) {
            var r = c.rect; if (!r) return "";
            return "<span class='vk-live-caret' style='left:" + Math.round(r.left) + "px;top:" + Math.round(r.top) + "px;height:" + Math.max(14, Math.round(r.height)) + "px;--c:" + c.color + "'><b>" + String(c.name || "").replace(/[&<>]/g, "") + "</b></span>";
        }).join("");
    }
    /** Screen box of the place `off` characters into el. */
    function rectAt(el, off) {
        var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null, false), n, left = off;
        while ((n = w.nextNode())) { if (left <= n.length) break; left -= n.length; }
        var r = document.createRange();
        try { if (n) { r.setStart(n, Math.max(0, Math.min(left, n.length))); r.collapse(true); } else { r.selectNodeContents(el); r.collapse(true); } } catch (e) { return null; }
        var b = r.getClientRects()[0] || r.getBoundingClientRect();
        if ((!b || (!b.height && !b.left)) && el.getBoundingClientRect) { var e = el.getBoundingClientRect(); return { left: e.left, top: e.top, height: Math.min(e.height, 22) }; }
        return b;
    }

    window.VKLive = {
        load: function () { return window.Y ? Promise.resolve() : VK.loadScript("/_content/Vaikunth.UI/lib/yjs/yjs.min.js"); },
        create: function (opts) { return new Live(opts); },
        diff: diff, setText: setText, caretOffset: caretOffset, setCaret: setCaret, morph: morph, carets: carets, rectAt: rectAt
    };
})();
