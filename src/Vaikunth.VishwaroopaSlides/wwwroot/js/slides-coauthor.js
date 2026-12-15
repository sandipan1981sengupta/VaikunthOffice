/* Vishwaroopa Slides · live co-authoring. People with the same presentation open see each other in the app bar
   and on the slide rail, and get each other's changes a slide at a time (the last change to a slide wins).
   Uses the ASP.NET Core SignalR client (MIT), loaded on demand. Password-protected files are never shared live. */
(function () {
    "use strict";
    var SL = window.SL, esc = SL.esc, deck = function () { return SL.deck; };
    if (!VK.docId || !window.fetch) return;
    var conn = null, people = {}, sigs = {}, order = "", meta = "", applying = false, pending = [], timer = 0, lastWhere = "";
    var META = ["theme", "variant", "design", "size", "footer", "loop", "master"];

    function metaOf() { var d = deck(), o = {}; META.forEach(function (k) { o[k] = d[k]; }); return JSON.stringify(o); }
    function snapshot() { sigs = {}; deck().slides.forEach(function (s) { sigs[s.id] = JSON.stringify(s); }); order = deck().slides.map(function (s) { return s.id; }).join(","); meta = metaOf(); }

    // ------------------------------------------------------------ sending my changes
    function diff() {
        timer = 0; if (!conn || applying || SL.isProtected && SL.isProtected()) return;
        if (document.body.classList.contains("sl-master-on")) return;   // master view swaps the slides out for a while
        SL.sync();
        var d = deck(), ops = [];
        d.slides.forEach(function (s, i) { var j = JSON.stringify(s); if (sigs[s.id] !== j) { sigs[s.id] = j; ops.push({ t: "slide", s: s, at: i }); } });
        var o = d.slides.map(function (s) { return s.id; }).join(",");
        if (o !== order) { order = o; ops.push({ t: "order", ids: o.split(",") }); Object.keys(sigs).forEach(function (id) { if (o.indexOf(id) < 0) delete sigs[id]; }); }
        var m = metaOf(); if (m !== meta) { meta = m; ops.push({ t: "deck", d: JSON.parse(m) }); }
        ops.forEach(function (op) { conn.invoke("Op", JSON.stringify(op)).catch(function () { }); });
        // boxes I added get their shared text now, so two people starting to type in them never make two
        if (live && live.ready) { var m = texts(live.doc), add = []; ops.forEach(function (op) { if (op.t === "slide") op.s.boxes.forEach(function (b) { var k = op.s.id + "|" + b.id; if (typeof b.html === "string" && !m.has(k)) add.push([k, b.html]); }); }); if (add.length) live.change(function () { add.forEach(function (x) { var t = new Y.Text(); t.insert(0, x[1]); m.set(x[0], t); }); }); }
    }
    var changed0 = SL.changed;
    SL.changed = function () { var r = changed0.apply(this, arguments); if (conn && !applying && !timer) timer = setTimeout(diff, 250); return r; };

    // ------------------------------------------------------------ applying theirs
    function busyWith(id) { var i = SL.editing && SL.editing(); return i >= 0 && SL.slide() && SL.slide().id === id; }
    function apply(op, from) {
        var d = deck();
        if (op.t === "slide") {
            if (busyWith(op.s.id)) { pending.push([op, from]); return; }
            var s = SL.norm1(op.s), k = -1; liveText(s); d.slides.forEach(function (x, i) { if (x.id === s.id) k = i; });
            if (k >= 0) d.slides[k] = s; else d.slides.splice(Math.min(op.at, d.slides.length), 0, s);
            sigs[s.id] = JSON.stringify(s);
            if (k === SL.cur || (k < 0 && op.at === SL.cur)) { SL.sel = SL.sel.filter(function (i) { return i < s.boxes.length; }); SL.drawStage(); SL.select(SL.sel); }
            if (k >= 0) SL.drawThumb(k); else SL.drawRail();
            flash(from, s.id);
        } else if (op.t === "order") {
            var by = {}, curId = SL.slide() && SL.slide().id; d.slides.forEach(function (s) { by[s.id] = s; });
            var next = op.ids.map(function (id) { return by[id]; }).filter(Boolean);
            d.slides.forEach(function (s) { if (op.ids.indexOf(s.id) < 0 && !busyWith(s.id)) delete by[s.id]; });
            if (!next.length) return;
            d.slides = next; order = next.map(function (s) { return s.id; }).join(",");
            var ci = next.map(function (s) { return s.id; }).indexOf(curId); SL.cur = ci >= 0 ? ci : Math.min(SL.cur, next.length - 1); if (ci < 0) SL.sel = [];
            SL.draw();
        } else if (op.t === "deck") {
            META.forEach(function (k) { if (k in op.d) d[k] = op.d[k]; }); meta = metaOf();
            if (SL.applyDesign) SL.applyDesign(); SL.draw(); if (SL.fit) SL.fit();
        }
    }
    function receive(from, text) {
        var op; try { op = JSON.parse(text); } catch (e) { return; }
        if (live && live.receive(from, op)) return;
        applying = true; try { apply(op, from); } finally { applying = false; }
        if (SL.refresh) SL.refresh(); paint();
    }
    // apply what waited for my typing to finish
    SL.refreshers.push(function () {
        if (!pending.length) return;
        var still = []; pending.splice(0).forEach(function (p) { if (busyWith(p[0].s.id)) still.push(p); else { applying = true; try { apply(p[0], p[1]); } finally { applying = false; } } });
        pending = still;
    });

    // ------------------------------------------------------------ letter by letter: each text box's words are a shared text
    // (vk-live.js over Yjs). Typing goes out as you type and merges with theirs, even in the same box.
    var live = null, liveT = 0, thumbs = {};
    function texts(d) { return d.getMap("text"); }
    function textOf(k) { var t = live && texts(live.doc).get(k); return t && t.toString ? t.toString() : null; }
    function liveText(s) { if (!live || !live.ready) return; s.boxes.forEach(function (b) { var h = textOf(s.id + "|" + b.id); if (h != null) b.html = h; }); }
    function editKey() { var i = SL.editing ? SL.editing() : -1, s = SL.slide(); if (i < 0 || !s || !s.boxes[i]) return null; return s.id + "|" + s.boxes[i].id; }
    function flushEdit() {
        clearTimeout(liveT); liveT = 0;
        var k = editKey(), el = SL.editEl && SL.editEl(); if (!k || !el || !live || !live.ready) return;
        var html = el.innerHTML.replace(/\u200B/g, ""), m = texts(live.doc);
        live.change(function () { var t = m.get(k); if (!t || !t.insert) { t = new Y.Text(); t.insert(0, html); m.set(k, t); } else VKLive.setText(t, html); });
    }
    function thumbSoon(si) { if (thumbs[si]) return; thumbs[si] = setTimeout(function () { delete thumbs[si]; SL.drawThumb(si); }, 400); }
    function remoteText(d, events) {
        var m = texts(d), ks = {};
        events.forEach(function (ev) { if (ev.target === m) ev.keysChanged.forEach(function (k) { ks[k] = 1; }); else if (ev.path && ev.path.length) ks[ev.path[0]] = 1; });
        var mine = editKey();
        Object.keys(ks).forEach(function (k) {
            var html = textOf(k); if (html == null) return;
            var p = k.split("|"), si = -1, b = null;
            deck().slides.forEach(function (s, i) { if (s.id === p[0]) { si = i; s.boxes.forEach(function (x) { if (x.id === p[1]) b = x; }); } });
            if (!b) return;
            if (k === mine) { VKLive.morph(SL.editEl(), html, true); }
            else {
                b.html = html; sigs[p[0]] = JSON.stringify(deck().slides[si]);
                if (si === SL.cur) { var el = SL.stage.querySelector('.sl-box[data-id="' + p[1] + '"] .sl-txt'); if (el) el.innerHTML = html; }
            }
            thumbSoon(si);
        });
        carets();
    }
    function seedText(d) { var m = texts(d); deck().slides.forEach(function (s) { s.boxes.forEach(function (b) { if (typeof b.html === "string") { var t = new Y.Text(); t.insert(0, b.html); m.set(s.id + "|" + b.id, t); } }); }); }
    function adoptText(d) { deck().slides.forEach(function (s) { liveText(s); }); SL.draw(); }
    SL.stage.addEventListener("input", function () { if (!live || !live.ready || applying) return; clearTimeout(liveT); liveT = setTimeout(flushEdit, 90); });
    var start0 = SL.startEdit;
    SL.startEdit = function () {
        var r = start0.apply(this, arguments), k = editKey(), h = k && textOf(k), el = SL.editEl && SL.editEl();
        if (r && h != null && el && el.innerHTML !== h) VKLive.morph(el, h, true);
        return r;
    };
    function carets() {
        if (!window.VKLive) return;
        var s = SL.slide();
        VKLive.carets(Object.keys(people).map(function (id) {
            var p = people[id], w = String(p.where || "").split("|"); if (!s || w[0] !== s.id || w.length < 3 || w[2] === "") return {};
            var el = SL.stage.querySelector('.sl-box[data-id="' + w[1].replace(/[^\w-]/g, "") + '"] .sl-txt');
            return { color: p.color || "#B0306E", name: p.name, rect: el ? VKLive.rectAt(el, +w[2] || 0) : null };
        }));
    }
    var caretWhere = 0;
    document.addEventListener("selectionchange", function () {
        var k = editKey(); if (!conn || !k) return; clearTimeout(caretWhere);
        caretWhere = setTimeout(function () { var el = SL.editEl(); if (!el) return; var w = k + "|" + Math.max(0, VKLive.caretOffset(el)); if (w !== lastWhere) { lastWhere = w; conn.invoke("Where", w).catch(function () { }); } }, 150);
    });
    window.addEventListener("resize", function () { if (conn) requestAnimationFrame(carets); });

    // ------------------------------------------------------------ who is here
    function bar() {
        var b = document.getElementById("slCoauthors");
        if (!b) { b = document.createElement("div"); b.id = "slCoauthors"; b.className = "sl-coauthors"; var st = document.getElementById("saveState"); if (st && st.parentNode) st.parentNode.insertBefore(b, st.nextSibling); else return null; }
        return b;
    }
    function slideNo(where) { var id = String(where || "").split("|")[0], n = -1; deck().slides.forEach(function (s, i) { if (s.id === id) n = i; }); return n; }
    function paint() {
        var b = bar(); if (!b) return;
        var ids = Object.keys(people);
        b.innerHTML = ids.length ? ids.slice(0, 5).map(function (id) { var p = people[id], n = slideNo(p.where); return "<span class='sl-co-av' style='--c:" + esc(p.color) + "' title='" + esc(p.name) + (n >= 0 ? " · on slide " + (n + 1) : "") + " · editing with you'>" + esc(p.initials || "?") + "</span>"; }).join("") + (ids.length > 5 ? "<span class='sl-co-av more'>+" + (ids.length - 5) + "</span>" : "") : "";
        b.hidden = !ids.length;
        document.querySelectorAll(".sl-co-dot").forEach(function (x) { x.remove(); });
        ids.forEach(function (id) {
            var p = people[id], n = slideNo(p.where); if (n < 0) return;
            var t = document.querySelector('.sl-thumb[data-s="' + n + '"]'); if (!t) return;
            var dot = document.createElement("span"); dot.className = "sl-co-dot"; dot.style.setProperty("--c", p.color); dot.textContent = p.initials || "?"; dot.title = p.name + " is here";
            t.appendChild(dot);
        });
        // their pick on my current slide
        document.querySelectorAll(".sl-co-pick").forEach(function (x) { x.classList.remove("sl-co-pick"); x.style.removeProperty("--c"); x.removeAttribute("data-co"); });
        ids.forEach(function (id) {
            var p = people[id], w = String(p.where || "").split("|"); if (!w[1] || !SL.slide() || w[0] !== SL.slide().id) return;
            var el = SL.stage.querySelector('.sl-box[data-id="' + w[1] + '"]'); if (el) { el.classList.add("sl-co-pick"); el.style.setProperty("--c", p.color); el.setAttribute("data-co", p.name); }
        });
        carets();
    }
    function flash(from, sid) { var p = people[from]; if (!p) return; p.where = sid + "|" + (String(p.where || "").split("|")[1] || ""); }
    SL.refreshers.push(function () {
        if (!conn) return; var s = SL.slide(); if (!s) return;
        if (editKey()) { paint(); return; }   // while typing, the caret position goes out instead
        var b = SL.box(), w = s.id + "|" + (b ? b.id : "");
        if (w !== lastWhere) { lastWhere = w; conn.invoke("Where", w).catch(function () { }); }
        paint();
    });
    var rail0 = SL.drawRail; SL.drawRail = function () { var r = rail0.apply(this, arguments); if (conn) setTimeout(paint, 0); return r; };

    // ------------------------------------------------------------ connect
    function start() {
        if (SL.lockedData || (SL.isProtected && SL.isProtected())) { setTimeout(start, 4000); return; }
        VK.loadScript("/_content/Vaikunth.UI/lib/signalr/signalr.min.js").then(function () { return window.VKLive ? VKLive.load() : null; }).then(function () {
            if (window.VKLive && window.Y) live = VKLive.create({ seed: seedText, adopt: adoptText, flush: flushEdit, remote: remoteText, watch: function (d) { return [texts(d)]; } });
            var c = new signalR.HubConnectionBuilder().withUrl("/hubs/coedit").withAutomaticReconnect([0, 2000, 5000, 10000, 30000]).configureLogging(signalR.LogLevel.None).build();
            c.on("joined", function (p) { people[p.id] = p; paint(); VK.toast(p.name + " opened this presentation. You can edit together.", "info"); });
            c.on("left", function (id) { var p = people[id]; delete people[id]; paint(); if (p) VK.toast(p.name + " closed the presentation."); });
            c.on("where", function (id, w) { if (people[id]) { people[id].where = w; paint(); } });
            c.on("op", receive);
            c.onreconnected(function () { join(c); });
            return c.start().then(function () { conn = c; snapshot(); return join(c); });
        }).catch(function () { conn = null; });
    }
    function join(c) {
        return c.invoke("Join", VK.docId).then(function (list) { people = {}; (list || []).forEach(function (p) { people[p.id] = p; }); lastWhere = ""; paint(); if (live) live.connect(c, (list || []).length); if (list && list.length) VK.toast(list.map(function (p) { return p.name; }).join(", ") + (list.length > 1 ? " are" : " is") + " here too. Changes show up live.", "info"); })
            .catch(function () { });
    }
    SL.coauthors = function () { return people; };
    setTimeout(start, 1200);
})();
