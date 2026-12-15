/* Akshara Pages · File › Info (password with AES-GCM in the browser, open read-only, mark as final, restrict editing,
   inspect, properties, unsaved copies), macros (replay ribbon commands only, never code), a new window, and
   co-authoring over the suite's SignalR hub (paragraph by paragraph, last writer wins). The password never leaves
   the browser and is never saved. Our own design and wording. ES5 only. */
(function () {
    "use strict";
    var PG = window.PG; if (!PG) return;
    var on = VK.on, page = PG.page, doc = PG.doc, esc = PG.esc;
    var key = null, salt = null, hint = "", ITER = 250000, locked = PG.rawData && PG.rawData.enc ? PG.rawData : null;

    // ------------------------------------------------------------ crypto
    function b64(buf) { var s = "", a = new Uint8Array(buf); for (var i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(s); }
    function unb64(s) { var t = atob(s), a = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; }
    function derive(pw, sl, it) { return crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]).then(function (k) { return crypto.subtle.deriveKey({ name: "PBKDF2", salt: sl, iterations: it || ITER, hash: "SHA-256" }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); }); }
    function encrypt(text) { var iv = crypto.getRandomValues(new Uint8Array(12)); return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, new TextEncoder().encode(text)).then(function (ct) { return JSON.stringify({ enc: { v: 1, alg: "AES-GCM-256/PBKDF2-SHA256", it: ITER, salt: b64(salt), iv: b64(iv), data: b64(ct) }, hint: hint }); }); }
    function decrypt(o, pw) { var sl = unb64(o.enc.salt); return derive(pw, sl, o.enc.it).then(function (k) { return crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(o.enc.iv) }, k, unb64(o.enc.data)).then(function (pt) { key = k; salt = sl; hint = o.hint || ""; return new TextDecoder().decode(pt); }); }); }
    PG.isProtected = function () { return !!key; };

    // ------------------------------------------------------------ saving: encrypted when protected, nothing while locked or read-only, a local copy until the server has it
    var readOnly = false;
    function backupKey() { return "vk-unsaved-pages-" + (VK.docId || "new"); }
    function track(p, content) { return Promise.resolve(p).then(function (res) { try { if (res && res.ok) localStorage.removeItem(backupKey()); else localStorage.setItem(backupKey(), JSON.stringify({ at: new Date().toISOString(), content: content })); } catch (e) { } return res; }); }
    var save0 = VK.save;
    VK.save = function (content) {
        if (locked) return Promise.resolve({ ok: false, error: "Type the password to open the document first." });
        if (readOnly) { var st = document.getElementById("saveState"); if (st) st.innerHTML = '<i class="fa fa-eye"></i> Read-only'; return Promise.resolve({ ok: false, error: "The document is open read-only. Press Edit anyway to make changes." }); }
        if (!key) return track(save0(content), content);
        return encrypt(content).then(function (c) { return track(save0(c), c); });
    };
    function applyDoc(o) {
        Object.keys(o).forEach(function (k) { if (!/^(html|header|footer)$/.test(k)) doc[k] = o[k]; });
        page.innerHTML = PG.clean(o.html || "<p><br></p>"); PG.header.innerHTML = PG.clean(o.header || ""); PG.footer.innerHTML = PG.clean(o.footer || "");
        PG.layout(); if (PG.applyDesign) PG.applyDesign(); if (PG.refresh) PG.refresh(); if (PG.counts) PG.counts();
    }
    PG.applyDoc = applyDoc;
    function lockScreen() {
        var el = document.createElement("div"); el.className = "pg-lock";
        el.innerHTML = "<form class='pg-lock-card' autocomplete='off'><div class='pg-lock-ico'><i class='fa fa-lock'></i></div><h3>This document is protected</h3><p>Type the password to open <b>" + esc(PG.val("docTitle") || "it") + "</b>.</p>" +
            "<input type='password' class='pg-lock-in' placeholder='Password' autocomplete='current-password' />" + (locked.hint ? "<p class='pg-lock-hint'><i class='fa fa-lightbulb-o'></i> Hint: " + esc(locked.hint) + "</p>" : "") +
            "<p class='pg-lock-err' role='alert'></p><div class='pg-lock-btns'><a class='vk-btn vk-btn-light' href='/'>Back to files</a><button type='submit' class='vk-btn vk-btn-primary'><i class='fa fa-unlock'></i> Open</button></div></form>";
        document.body.appendChild(el); page.contentEditable = "false";
        var inp = el.querySelector("input"), err = el.querySelector(".pg-lock-err"), btn = el.querySelector("button[type=submit]");
        setTimeout(function () { inp.focus(); }, 80);
        el.querySelector("form").addEventListener("submit", function (e) {
            e.preventDefault(); if (!inp.value) { err.textContent = "Type the password."; return; }
            btn.disabled = true; err.textContent = "";
            decrypt(locked, inp.value).then(function (text) { locked = null; inp.value = ""; page.contentEditable = "true"; applyDoc(JSON.parse(text)); el.remove(); VK.toast("Opened. Changes are saved encrypted with the same password.", "success"); askReadOnly(); })
                .catch(function () { btn.disabled = false; err.textContent = "That password isn't right. Passwords are case-sensitive."; inp.select(); });
        });
    }
    function setReadOnly(v, why) {
        readOnly = v; var bar = document.getElementById("pgRoBar");
        PG.setLocked(!!v); document.body.classList.toggle("pg-ro", !!v);
        if (!v) { if (bar) bar.remove(); return; }
        if (!bar) { bar = document.createElement("div"); bar.id = "pgRoBar"; document.getElementById("work").insertAdjacentElement("beforebegin", bar); }
        bar.className = "pg-robar" + (why === "final" ? " final" : "");
        var msg = { final: "<b>Marked as final.</b> The author marked this document as finished, so it opens read-only.", ask: "<b>Read-only.</b> The author asks you to open this document read-only unless you need to change it.", restrict: "<b>Restricted.</b> " + (doc.restrict === "comments" ? "Only comments can be added." : "No changes can be made.") + " The author can stop the restriction." }[why];
        bar.innerHTML = "<i class='fa fa-" + (why === "final" ? "certificate" : why === "restrict" ? "shield" : "eye") + "'></i><span>" + msg + "</span><button type='button' class='vk-btn vk-btn-light' data-cmd='" + (why === "restrict" ? "restrictStop" : "editAnyway") + "'>" + (why === "restrict" ? "Stop protection" : "Edit anyway") + "</button>";
    }
    on("editAnyway", function () { setReadOnly(false); VK.toast("You can edit now.", "info"); });
    function askReadOnly() { if (doc.final) setReadOnly(true, "final"); else if (doc.restrict) setReadOnly(true, "restrict"); else if (doc.roAsk) setReadOnly(true, "ask"); }

    // ------------------------------------------------------------ File › Info
    var infoSec = document.querySelector('#pgFileDialog [data-bs-panel="info"]');
    if (infoSec) infoSec.insertAdjacentHTML("afterbegin", "<div class='pg-infocards'>" +
        card("lock", "Protect document", "<small id='pgInfoProt'></small>", [["protectPw", "key", "Password"], ["roAsk", "eye", "Always open read-only"], ["markFinal", "certificate", "Mark as final"], ["restrict", "shield", "Restrict editing"]]) +
        card("search", "Inspect document", "<small>Look for comments, tracked changes, hidden words, merge fields and people's names before you share it.</small>", [["inspectDoc", "search", "Check for issues"], ["a11y", "universal-access", "Accessibility"]]) +
        card("history", "Manage document", "<small id='pgInfoUnsaved'>Earlier versions are under Versions.</small>", [["recoverUnsaved", "life-ring", "Recover unsaved changes"]]) +
        card("tags", "Properties", "<small id='pgInfoProps'></small>", [["docProps", "pencil", "Edit properties"]]) + "</div>");
    function card(ic, t, sm, btns) { return "<div class='pg-infocard'><i class='fa fa-" + ic + "'></i><div><b>" + t + "</b>" + sm + "<div class='pg-infobtns'>" + btns.map(function (b) { return "<button type='button' class='vk-btn vk-btn-light' data-cmd='" + b[0] + "'><i class='fa fa-" + b[1] + "'></i> " + b[2] + "</button>"; }).join("") + "</div></div></div>"; }
    function paintInfo() {
        var p = doc.props || {}, el = document.getElementById("pgInfoProt");
        if (el) el.textContent = (key ? "A password is needed to open this document. " : "Anyone with access can open it. ") + (doc.final ? "Marked as final. " : "") + (doc.roAsk ? "Opens read-only. " : "") + (doc.restrict ? "Editing is restricted (" + (doc.restrict === "comments" ? "comments only" : "no changes") + ")." : "");
        var pr = document.getElementById("pgInfoProps"); if (pr) pr.textContent = [p.subject && "Subject: " + p.subject, p.author && "Author: " + p.author, p.tags && "Tags: " + p.tags, p.category && "Category: " + p.category].filter(Boolean).join(" · ") || "No properties yet.";
        var un = document.getElementById("pgInfoUnsaved"); try { var b = JSON.parse(localStorage.getItem(backupKey()) || "null"); if (un) un.textContent = b ? "There is an unsaved copy from " + new Date(b.at).toLocaleString() + "." : "Earlier versions are under Versions. No unsaved changes are waiting."; } catch (e) { }
    }
    document.querySelectorAll('#pgFileDialog [data-bs="info"]').forEach(function (b) { b.addEventListener("click", function () { setTimeout(paintInfo, 0); }); });
    on("protectPw", function () {
        PG.panel(key ? "Change or remove the password" : "Encrypt with a password", "key", "<p class='pg-bs-muted'>The document is encrypted in your browser (AES-256). The password is never sent or saved, so if it's lost the document can't be opened. Leave both boxes empty to remove the password.</p><label class='vk-field'>Password<input type='password' id='pw1' autocomplete='new-password'/></label><label class='vk-field'>Type it again<input type='password' id='pw2' autocomplete='new-password'/></label><label class='vk-field'>Hint (optional, not secret)<input id='pwHint' value='" + esc(hint) + "'/></label>", "Save", function () {
            var a = PG.fval("pw1"), b = PG.fval("pw2"); if (a !== b) { VK.toast("The two passwords don't match.", "error"); return false; }
            if (!a) { key = null; hint = ""; PG.changed(); paintInfo(); VK.toast("Password removed.", "success"); return; }
            if (a.length < 4) { VK.toast("Use at least 4 characters.", "info"); return false; }
            salt = crypto.getRandomValues(new Uint8Array(16)); hint = PG.fval("pwHint");
            derive(a, salt).then(function (k) { key = k; VK.save(PG.content()); paintInfo(); VK.toast("Encrypted. The password is needed to open it from now on.", "success"); });
        }, "460px");
    });
    on("roAsk", function () { doc.roAsk = !doc.roAsk; PG.changed(); paintInfo(); VK.toast(doc.roAsk ? "It will open read-only for everyone." : "It opens normally again.", "success"); });
    on("markFinal", function () { doc.final = !doc.final; VK.save(PG.content()); paintInfo(); if (doc.final) setReadOnly(true, "final"); else setReadOnly(false); });
    on("restrict", function () {
        PG.panel("Restrict editing", "shield", "<p class='pg-bs-muted'>Choose what others may do. You can stop the restriction at any time.</p><label class='vk-radio'><input type='radio' name='rsK' value='none'" + (doc.restrict === "none" ? " checked" : "") + "/> No changes (read only)</label><label class='vk-radio'><input type='radio' name='rsK' value='comments'" + (doc.restrict !== "none" ? " checked" : "") + "/> Comments only</label><label class='vk-radio'><input type='radio' name='rsK' value='track'/> Tracked changes only (turns Track edits on)</label>", "Start protection", function (b) {
            var v = (b.querySelector("input[name=rsK]:checked") || {}).value;
            if (v === "track") { doc.restrict = null; if (VK.handlers.track && !document.body.classList.contains("pg-tracking")) VK.handlers.track(); doc.forceTrack = true; PG.changed(); VK.toast("Every change will be tracked.", "success"); return; }
            doc.restrict = v; VK.save(PG.content()); setReadOnly(true, "restrict"); paintInfo();
        }, "460px");
    });
    on("restrictStop", function () { doc.restrict = null; doc.forceTrack = false; setReadOnly(false); PG.changed(); paintInfo(); VK.toast("Protection stopped. You can edit.", "info"); });
    // comments still work while restricted to comments
    var cm0 = VK.handlers.commentNew;
    if (cm0) VK.handlers.commentNew = function () { if (doc.restrict === "comments" && readOnly) { PG.setLocked(false); var r = cm0.apply(this, arguments); setTimeout(function () { if (doc.restrict) PG.setLocked(true); }, 0); return r; } return cm0.apply(this, arguments); };
    on("inspectDoc", function () {
        var c = (doc.comments || []).length, ch = page.querySelectorAll(".pg-ins,.pg-del").length, hid = [].filter.call(page.querySelectorAll("*"), function (e) { return e.style && (e.style.display === "none" || e.style.visibility === "hidden" || e.style.color === "rgb(255, 255, 255)" || e.style.color === "#ffffff"); }).length, mf = page.querySelectorAll("[data-merge]").length;
        var who = {}; (doc.comments || []).forEach(function (x) { if (x.by) who[x.by] = 1; (x.replies || []).forEach(function (r) { if (r.by) who[r.by] = 1; }); }); page.querySelectorAll("[data-by]").forEach(function (e) { if (e.getAttribute("data-by")) who[e.getAttribute("data-by")] = 1; });
        var names = Object.keys(who).concat(doc.props && doc.props.author ? [doc.props.author] : []);
        var row = function (n, t, cmd) { return "<div class='pg-insp'><b>" + (n ? n + " " + t + (n === 1 ? "" : "s") : "No " + t + "s") + "</b><small>" + (n ? "Check these before you share the file." : "Nothing found.") + "</small>" + (n && cmd ? "<button type='button' class='vk-btn vk-btn-light' data-cmd='" + cmd + "'>Remove all</button>" : "") + "</div>"; };
        PG.panel("Inspect document", "search", row(c, "comment", "inspectComments") + row(ch, "tracked change", "changeAcceptAll") + row(hid, "hidden or white-text bit", "inspectHidden") + row(mf, "merge field", null) +
            "<div class='pg-insp'><b>People's names</b><small>" + (names.length ? esc(names.join(", ")) : "None found.") + "</small>" + (names.length ? "<button type='button' class='vk-btn vk-btn-light' data-cmd='inspectNames'>Remove</button>" : "") + "</div>", null, null, "560px");
    });
    on("inspectComments", function () { doc.comments = []; page.querySelectorAll(".pg-cmt-mark,[data-cmt]").forEach(function (m) { m.replaceWith.apply(m, m.childNodes); }); PG.changed(); VK.handlers.inspectDoc(); });
    on("inspectHidden", function () { [].forEach.call(page.querySelectorAll("*"), function (e) { if (e.style && (e.style.display === "none" || e.style.visibility === "hidden")) e.remove(); else if (e.style && /^(rgb\(255, 255, 255\)|#ffffff)$/i.test(e.style.color)) e.style.color = ""; }); PG.changed(); VK.handlers.inspectDoc(); });
    on("inspectNames", function () { (doc.comments || []).forEach(function (x) { x.by = "Author"; (x.replies || []).forEach(function (r) { r.by = "Author"; }); }); page.querySelectorAll("[data-by]").forEach(function (e) { e.setAttribute("data-by", "Author"); }); if (doc.props) doc.props.author = ""; PG.changed(); VK.handlers.inspectDoc(); });
    on("docProps", function () {
        var p = doc.props || {};
        PG.panel("Properties", "tags", ["subject|Subject", "author|Author", "company|Company", "category|Category", "tags|Tags", "status|Status", "comments|Comments"].map(function (x) { var q = x.split("|"); return "<label class='vk-field'>" + q[1] + "<input id='pp_" + q[0] + "' value='" + esc(p[q[0]] || "") + "'/></label>"; }).join(""), "Save", function () {
            doc.props = {}; ["subject", "author", "company", "category", "tags", "status", "comments"].forEach(function (k) { var v = PG.fval("pp_" + k); if (v) doc.props[k] = v; }); PG.changed(); paintInfo();
        }, "480px");
    });
    on("recoverUnsaved", function () {
        var b = null; try { b = JSON.parse(localStorage.getItem(backupKey()) || "null"); } catch (e) { }
        if (!b) { VK.toast("No unsaved changes are waiting. Everything reached the server.", "success"); return; }
        PG.confirm("Recover unsaved changes", "Bring back the copy from " + new Date(b.at).toLocaleString() + "? It replaces what is open now (Versions keeps the old one).", "Recover", function () {
            var o; try { o = JSON.parse(b.content); } catch (e) { return; }
            if (o.enc) { VK.toast("That copy is encrypted; open it from the server instead.", "info"); return; }
            PG.snapshot(true); applyDoc(o); PG.changed(); VK.toast("Recovered.", "success");
        });
    });

    // ------------------------------------------------------------ macros: a named list of ribbon commands to replay
    var rec = null, SKIP = /^(macro|pgx|fileMenu|promptOk|undo|redo)/;
    function wrap(name) { var f = VK.handlers[name]; if (!f || f.__rec || SKIP.test(name)) return; var g = function () { if (rec) rec.steps.push({ c: name, a: [].slice.call(arguments, 0, 1).map(function (x) { return typeof x === "string" || typeof x === "number" ? x : null; }) }); return f.apply(this, arguments); }; g.__rec = true; VK.handlers[name] = g; }
    on("macroRecord", function () { PG.ask("Record macro", "Macro name", "Macro" + ((doc.macros || []).length + 1), function (n) { rec = { name: n || "Macro", steps: [] }; Object.keys(VK.handlers).forEach(wrap); document.body.classList.add("pg-recording"); VK.toast("Recording. Use the ribbon as usual, then press Stop recording.", "info"); }); });
    on("macroStop", function () { if (!rec) { VK.toast("Nothing is being recorded.", "info"); return; } doc.macros = doc.macros || []; doc.macros.push(rec); var n = rec.steps.length; rec = null; document.body.classList.remove("pg-recording"); PG.changed(); VK.toast("Macro saved with " + n + " step" + (n === 1 ? "" : "s") + ".", "success"); });
    on("macros", function () {
        var l = doc.macros || [];
        PG.panel("Macros", "play-circle", l.length ? l.map(function (m, i) { return "<div class='pg-insp'><b>" + esc(m.name) + "</b><small>" + m.steps.length + " steps: " + esc(m.steps.slice(0, 5).map(function (s) { return s.c; }).join(", ")) + (m.steps.length > 5 ? "…" : "") + "</small><button type='button' class='vk-btn vk-btn-primary' data-cmd='macroPlay' data-arg='" + i + "'>Run</button><button type='button' class='vk-btn vk-btn-light' data-cmd='macroDel' data-arg='" + i + "'>Delete</button></div>"; }).join("") : "<p class='pg-bs-muted'>No macros yet. Use Record macro, do the steps, then Stop recording.</p>", null, null, "560px");
    });
    on("macroPlay", function (i) { var m = (doc.macros || [])[+i]; if (!m) return; PG.close("pgxDialog"); PG.restore(); m.steps.forEach(function (s) { var f = VK.handlers[s.c]; if (f) try { f.apply(null, s.a || []); } catch (e) { } }); VK.toast("Ran " + m.name + ".", "success"); });
    on("macroDel", function (i) { (doc.macros || []).splice(+i, 1); PG.changed(); VK.handlers.macros(); });
    on("newWindow", function () { window.open(location.href, "_blank"); });

    // ------------------------------------------------------------ co-authoring: letter by letter. Each top-level paragraph is a
    // shared text (vk-live.js over Yjs), so two people typing in the same paragraph both keep their letters.
    var conn = null, people = {}, applying = false, last = {}, live = null, sendTimer = null, seen = {};
    function ids() { [].forEach.call(page.children, function (el) { if (!el.getAttribute("data-b") || seen[el.getAttribute("data-b")] > 1) el.setAttribute("data-b", PG.uid("b")); }); }
    function snap() { seen = {}; [].forEach.call(page.children, function (el) { var k = el.getAttribute("data-b"); if (k) seen[k] = (seen[k] || 0) + 1; }); ids(); var m = {}, order = []; [].forEach.call(page.children, function (el) { var k = el.getAttribute("data-b"); order.push(k); m[k] = el.outerHTML; }); return { m: m, order: order }; }
    function caretBlock() { var r = PG.range(), n = r && r.startContainer, el = n && (n.nodeType === 1 ? n : n.parentNode); while (el && el.parentNode !== page) el = el.parentNode; return el; }
    function blocksOf(d) { return d.getMap("blocks"); }
    function orderOf(d) { return d.getArray("order"); }
    function htmlOf(d, k) { var t = blocksOf(d).get(k); return t && t.toString ? t.toString() : null; }
    function after() { if (PG.counts) PG.counts(); VK.changed(function () { return PG.content(); }); paintCarets(); }
    function seed(d) {
        var s = snap(), bl = blocksOf(d);
        s.order.forEach(function (k) { var t = new Y.Text(); t.insert(0, s.m[k]); bl.set(k, t); });
        orderOf(d).insert(0, s.order); last = s;
    }
    function adopt(d) {
        applying = true;
        page.innerHTML = orderOf(d).toArray().map(function (k) { return PG.clean(htmlOf(d, k) || ""); }).join("");
        last = snap(); applying = false; after();
        VK.toast("You are editing live with the others. Their typing shows as it happens.", "info");
    }
    function queue() { if (!conn || applying || key || !live || !live.ready) return; clearTimeout(sendTimer); sendTimer = setTimeout(flush, 110); }
    function flush() {
        clearTimeout(sendTimer); if (!live || !live.ready || applying) return;
        var s = snap(), d = live.doc;
        var changed = s.order.filter(function (k) { return !last.m || last.m[k] !== s.m[k]; });
        var orderChanged = !last.order || last.order.join() !== s.order.join();
        last = s; if (!changed.length && !orderChanged) return;
        live.change(function () {
            var bl = blocksOf(d), or = orderOf(d);
            if (orderChanged) {
                var cur = or.toArray(), want = s.order, p = 0, e = 0;
                while (p < cur.length && p < want.length && cur[p] === want[p]) p++;
                while (e < cur.length - p && e < want.length - p && cur[cur.length - 1 - e] === want[want.length - 1 - e]) e++;
                if (cur.length - p - e > 0) or.delete(p, cur.length - p - e);
                var mid = want.slice(p, want.length - e); if (mid.length) or.insert(p, mid);
                cur.forEach(function (k) { if (want.indexOf(k) < 0) bl.delete(k); });
            }
            changed.forEach(function (k) { var t = bl.get(k); if (!t || !t.insert) { t = new Y.Text(); t.insert(0, s.m[k]); bl.set(k, t); } else VKLive.setText(t, s.m[k]); });
        });
    }
    function remote(d) {
        applying = true;
        var mine = caretBlock(), myKey = mine && mine.getAttribute("data-b"), byKey = {}, prev = null, order = orderOf(d).toArray();
        [].forEach.call(page.children, function (el) { byKey[el.getAttribute("data-b")] = el; });
        order.forEach(function (k) {
            var html = htmlOf(d, k); if (html == null) return;
            var el = byKey[k];
            if (!el || el.outerHTML !== html) {
                var t = document.createElement("div"); t.innerHTML = PG.clean(html); var nw = t.firstElementChild; if (!nw) return;
                if (el && k === myKey && el.tagName === nw.tagName) {
                    // the paragraph I am typing in: keep the element and my caret, take their letters
                    [].slice.call(el.attributes).forEach(function (a) { if (!nw.hasAttribute(a.name)) el.removeAttribute(a.name); });
                    [].slice.call(nw.attributes).forEach(function (a) { if (el.getAttribute(a.name) !== a.value) el.setAttribute(a.name, a.value); });
                    VKLive.morph(el, nw.innerHTML, true);
                } else { if (el) el.replaceWith(nw); el = nw; }
            }
            if (prev ? prev.nextElementSibling !== el : page.firstElementChild !== el) { if (prev) prev.insertAdjacentElement("afterend", el); else page.insertAdjacentElement("afterbegin", el); }
            prev = el;
        });
        Object.keys(byKey).forEach(function (k) { if (order.indexOf(k) < 0 && byKey[k] && byKey[k].parentNode === page) byKey[k].remove(); });
        last = snap(); applying = false; after();
    }
    function receive(id, raw) {
        var op; try { op = JSON.parse(raw); } catch (e) { return; }
        if (live) live.receive(id, op);
    }
    // where the others are: a coloured caret with their name
    function paintCarets() {
        if (!window.VKLive) return;
        VKLive.carets(Object.keys(people).map(function (id) {
            var p = people[id], w = String(p.where || "").split("|"); if (w.length < 2) return {};
            var el = page.querySelector('[data-b="' + w[0].replace(/[^\w-]/g, "") + '"]');
            return { color: p.color || "#B0306E", name: p.name, rect: el && el.parentNode === page ? VKLive.rectAt(el, +w[1] || 0) : null };
        }));
    }
    function paintPeople() {
        var box = document.getElementById("pgPeople"); if (!box) { box = document.createElement("div"); box.id = "pgPeople"; box.className = "pg-people"; var at = document.querySelector(".vk-appbar .vk-appbar-about, .vk-appbar-about"); if (at) at.insertAdjacentElement("beforebegin", box); else { var ab = document.querySelector(".vk-appbar"); if (ab) ab.appendChild(box); else return; } }
        var list = Object.keys(people).map(function (k) { return people[k]; });
        box.innerHTML = list.map(function (p) { var w = String(p.where || "").split("|"); return "<span class='pg-person' title='" + esc(p.name + (w[2] ? " · at “" + w[2] + "”" : "") + " · editing live") + "' style='background:" + (p.color || p.tone || "#B0306E") + "'>" + esc((p.name || "?").split(/\s+/).map(function (x) { return x[0]; }).join("").slice(0, 2).toUpperCase()) + "</span>"; }).join("");
        box.hidden = !list.length;
        paintCarets();
    }
    function start() {
        if (locked || key || !VK.docId || !VK.loadScript || !window.VKLive) { setTimeout(start, 5000); return; }
        VK.loadScript("/_content/Vaikunth.UI/lib/signalr/signalr.min.js").then(function () { return VKLive.load(); }).then(function () {
            live = VKLive.create({ seed: seed, adopt: adopt, flush: flush, remote: remote, watch: function (d) { return [blocksOf(d), orderOf(d)]; } });
            var c = new signalR.HubConnectionBuilder().withUrl("/hubs/coedit").withAutomaticReconnect([0, 2000, 5000, 10000, 30000]).configureLogging(signalR.LogLevel.None).build();
            c.on("joined", function (p) { people[p.id] = p; paintPeople(); VK.toast(p.name + " opened this document. You can write together, letter by letter.", "info"); });
            c.on("left", function (id) { var p = people[id]; delete people[id]; paintPeople(); if (p) VK.toast(p.name + " closed the document."); });
            c.on("where", function (id, w) { if (people[id]) { people[id].where = w; paintPeople(); } });
            c.on("op", receive);
            c.onreconnected(function () { join(c); });
            return c.start().then(function () { conn = c; return join(c); });
        }).catch(function () { conn = null; });
    }
    function join(c) { return c.invoke("Join", VK.docId).then(function (list) { people = {}; (list || []).forEach(function (p) { people[p.id] = p; }); paintPeople(); live.connect(c, (list || []).length); }).catch(function () { }); }
    page.addEventListener("input", queue);
    var ac0 = PG.afterChange; PG.afterChange = function () { if (ac0) ac0(); queue(); };
    var whereT = null, lastW = "";
    document.addEventListener("selectionchange", function () {
        if (!conn) return; clearTimeout(whereT);
        whereT = setTimeout(function () {
            var b = caretBlock(); if (!b) return;
            var w = b.getAttribute("data-b") + "|" + Math.max(0, VKLive.caretOffset(b)) + "|" + (b.innerText || "").trim().slice(0, 30).replace(/\|/g, " ");
            if (w !== lastW) { lastW = w; conn.invoke("Where", w).catch(function () { }); }
        }, 150);
    });
    var careT = 0; function careSoon() { if (!Object.keys(people).length) return; cancelAnimationFrame(careT); careT = requestAnimationFrame(paintCarets); }
    window.addEventListener("scroll", careSoon, true); window.addEventListener("resize", careSoon);
    setTimeout(start, 1500);

    // ------------------------------------------------------------ start: locked files ask for the password first
    if (locked) lockScreen(); else setTimeout(askReadOnly, 0);
})();
