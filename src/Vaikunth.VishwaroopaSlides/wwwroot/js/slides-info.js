/* Vishwaroopa Slides · File › Info: protect the presentation (password with AES-GCM in the browser, open read-only,
   mark as final), inspect it (hidden content, accessibility, compatibility), manage it (versions, unsaved changes)
   and its properties. The password never leaves the browser and is never saved; only the encrypted file is. */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc, deck = function () { return SL.deck; };
    var key = null, salt = null, ITER = 250000;

    // ------------------------------------------------------------ crypto helpers (WebCrypto)
    function b64(buf) { var s = "", a = new Uint8Array(buf); for (var i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(s); }
    function unb64(s) { var t = atob(s), a = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; }
    function derive(pw, sl, it) {
        return crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]).then(function (k) {
            return crypto.subtle.deriveKey({ name: "PBKDF2", salt: sl, iterations: it || ITER, hash: "SHA-256" }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
        });
    }
    function encrypt(text) {
        var iv = crypto.getRandomValues(new Uint8Array(12));
        return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, new TextEncoder().encode(text)).then(function (ct) {
            return JSON.stringify({ enc: { v: 1, alg: "AES-GCM-256/PBKDF2-SHA256", it: ITER, salt: b64(salt), iv: b64(iv), data: b64(ct) }, hint: SL.pwHint || "" });
        });
    }
    function decrypt(o, pw) {
        var sl = unb64(o.enc.salt);
        return derive(pw, sl, o.enc.it).then(function (k) {
            return crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(o.enc.iv) }, k, unb64(o.enc.data)).then(function (pt) {
                key = k; salt = sl; SL.pwHint = o.hint || ""; return new TextDecoder().decode(pt);
            });
        });
    }
    SL.isProtected = function () { return !!key; };

    // ------------------------------------------------------------ saving: encrypt, refuse while locked or read-only, keep a local copy until the server has it
    function backupKey() { return "vk-unsaved-slides-" + (VK.docId || "new"); }
    function track(p, content) {
        return Promise.resolve(p).then(function (res) {
            try {
                if (res && res.ok) localStorage.removeItem(backupKey());
                else localStorage.setItem(backupKey(), JSON.stringify({ at: new Date().toISOString(), content: content }));
            } catch (e) { }
            return res;
        });
    }
    var save0 = VK.save;
    VK.save = function (content) {
        if (SL.lockedData) return Promise.resolve({ ok: false, error: "Type the password to open the presentation first." });
        if (SL.readOnly) { var st = document.getElementById("saveState"); if (st) st.innerHTML = '<i class="fa fa-eye"></i> Read-only'; return Promise.resolve({ ok: false, error: "The presentation is open read-only. Press Edit anyway to make changes." }); }
        if (!key) return track(save0(content), content);
        return encrypt(content).then(function (c) { return track(save0(c), c); });
    };
    // a copy of a protected file stays protected
    var copy0 = VK.handlers.makeCopy;
    on("makeCopy", function () {
        if (!key) return copy0();
        var title = "Copy of " + (document.getElementById("docTitle").value || "Untitled"), o = JSON.parse(SL.content()); o.versions = [];
        var t = document.querySelector('input[name="__RequestVerificationToken"]');
        encrypt(JSON.stringify(o)).then(function (c) {
            return fetch("/slides/editor/save", { method: "POST", headers: { "Content-Type": "application/json", "RequestVerificationToken": t ? t.value : "" }, body: JSON.stringify({ documentId: null, title: title, content: c }) });
        }).then(function (r) { return r.json(); }).then(function (res) {
            if (!res.ok) { VK.toast(res.error || "The copy couldn't be made.", "error"); return; }
            SL.close("slFileDialog"); VK.toast(title + " is ready, with the same password. It opens in a new tab.", "success"); window.open("/slides/editor?id=" + res.id, "_blank");
        }).catch(function () { VK.toast("The copy couldn't be made. Check your connection.", "error"); });
    });

    // ------------------------------------------------------------ opening a protected file
    function applyDeck(o) {
        var d = deck();
        Object.keys(o).forEach(function (k) { d[k] = o[k]; });
        d.theme = SL.THEMES[o.theme] ? o.theme : "white"; d.variant = o.variant || 0; d.size = o.size === "4:3" ? "4:3" : "16:9";
        d.footer = o.footer || { slideNumber: false, date: false, text: "", notOnTitle: true }; d.design = o.design || {};
        d.slides = (o.slides || []).map(SL.norm1); if (!d.slides.length) d.slides.push(SL.makeSlide("title"));
        d.versions = o.versions || [];
        SL.cur = 0; SL.sel = []; SL.clearHistory();
        if (SL.applyDesign) SL.applyDesign();
        SL.draw(); if (SL.fit) SL.fit(); if (SL.refresh) SL.refresh();
    }
    function lockScreen() {
        var o = SL.lockedData, el = document.createElement("div");
        el.id = "slLock"; el.className = "sl-lock";
        el.innerHTML = "<form class='sl-lock-card' autocomplete='off'><div class='sl-lock-ico'><i class='fa fa-lock'></i></div><h3>This presentation is protected</h3>" +
            "<p>Type the password to open <b>" + esc(document.getElementById("docTitle").value || "it") + "</b>.</p>" +
            "<input type='password' id='slLockPw' class='sl-lock-in' placeholder='Password' autocomplete='current-password' />" +
            (o.hint ? "<p class='sl-lock-hint'><i class='fa fa-lightbulb-o'></i> Hint: " + esc(o.hint) + "</p>" : "") +
            "<p class='sl-lock-err' role='alert'></p><div class='sl-lock-btns'><a class='vk-btn vk-btn-light' href='/'>Back to files</a><button type='submit' class='vk-btn vk-btn-primary'><i class='fa fa-unlock'></i> Open</button></div></form>";
        document.body.appendChild(el); document.body.classList.add("sl-locked");
        var inp = el.querySelector("#slLockPw"), err = el.querySelector(".sl-lock-err"), btn = el.querySelector("button[type=submit]");
        setTimeout(function () { inp.focus(); }, 80);
        el.querySelector("form").addEventListener("submit", function (e) {
            e.preventDefault(); if (!inp.value) { err.textContent = "Type the password."; return; }
            btn.disabled = true; err.textContent = ""; btn.innerHTML = "<i class='fa fa-refresh fa-spin'></i> Opening…";
            decrypt(o, inp.value).then(function (text) {
                SL.lockedData = null; inp.value = "";
                applyDeck(JSON.parse(text));
                el.remove(); document.body.classList.remove("sl-locked");
                VK.toast("Opened. Changes are saved encrypted with the same password.", "success");
                askReadOnly();
            }).catch(function () {
                btn.disabled = false; btn.innerHTML = "<i class='fa fa-unlock'></i> Open"; err.textContent = "That password isn't right. Passwords are case-sensitive.";
                inp.select(); el.querySelector(".sl-lock-card").classList.remove("shake"); void el.offsetWidth; el.querySelector(".sl-lock-card").classList.add("shake");
            });
        });
    }

    // ------------------------------------------------------------ read-only and Mark as final
    function setReadOnly(v, why) {
        SL.readOnly = !!v; document.body.classList.toggle("sl-ro", !!v);
        var bar = document.getElementById("slRoBar"); if (bar) bar.remove();
        if (!v) { var st = document.getElementById("saveState"); if (st) st.innerHTML = '<i class="fa fa-cloud"></i> Ready'; return; }
        SL.stopEdit(true);
        bar = document.createElement("div"); bar.id = "slRoBar"; bar.className = "sl-robar" + (why === "final" ? " final" : "");
        bar.innerHTML = why === "final"
            ? "<i class='fa fa-certificate'></i><b>Marked as final.</b><span>An author has marked this presentation as final to discourage editing.</span><button type='button' class='vk-btn vk-btn-light' data-cmd='editAnyway' data-arg='final'>Edit anyway</button>"
            : "<i class='fa fa-eye'></i><b>Read-only.</b><span>The author would like you to open this presentation read-only, unless you need to change it.</span><button type='button' class='vk-btn vk-btn-light' data-cmd='editAnyway'>Edit anyway</button>";
        var host = document.getElementById("stageWrap") || document.body; host.insertBefore(bar, host.firstChild);
    }
    function askReadOnly() { var d = deck(); if (d.final) setReadOnly(true, "final"); else if (d.roAsk) setReadOnly(true, "ask"); }
    on("editAnyway", function (a) {
        setReadOnly(false);
        if (a === "final") { deck().final = false; SL.changed(); VK.toast("The final mark is taken off. You can edit again.", "success"); }
    });
    // block typing and editing while read-only
    var start0 = SL.startEdit;
    SL.startEdit = function () { if (SL.readOnly) return; return start0.apply(this, arguments); };
    document.addEventListener("keydown", function (e) {
        if (!SL.readOnly) return;
        var t = e.target; if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable) && !t.closest(".sl-stage,.sl-rail")) return;
        if (/^(Delete|Backspace)$/.test(e.key) || ((e.ctrlKey || e.metaKey) && /^[xvzydgb]$/i.test(e.key))) { e.preventDefault(); e.stopPropagation(); }
    }, true);

    // ------------------------------------------------------------ password dialog
    on("protectPw", function () { closeMenus(); ["pwNew", "pwAgain"].forEach(function (id) { SL.set(id, ""); }); SL.set("pwHint", SL.pwHint || ""); document.getElementById("pwErr").textContent = ""; SL.dlg("dlgPassword"); setTimeout(function () { document.getElementById("pwNew").focus(); }, 60); });
    on("pwOk", function () {
        var a = document.getElementById("pwNew").value, b = document.getElementById("pwAgain").value, err = document.getElementById("pwErr");
        if (a.length < 4) { err.textContent = "Use at least 4 characters. Longer is safer."; return; }
        if (a !== b) { err.textContent = "The two passwords are different."; return; }
        salt = crypto.getRandomValues(new Uint8Array(16)); SL.pwHint = SL.val("pwHint");
        derive(a, salt).then(function (k) {
            key = k; document.getElementById("pwNew").value = document.getElementById("pwAgain").value = "";
            SL.close("dlgPassword");
            var p = VK.save(SL.content());
            p.then(function (res) { VK.toast(res && res.ok ? "Protected. People need the password to open this presentation." : "The password is set. It's saved with the next save.", res && res.ok ? "success" : "info"); info(); });
        });
    });
    on("pwRemove", function () {
        closeMenus(); if (!key) { VK.toast("This presentation has no password."); return; }
        SL.close("slFileDialog");
        SL.confirm("Remove the password?", "Anyone who can open the file in Vaikunth Desk can then read it.", "Remove", function () {
            key = null; salt = null; SL.pwHint = "";
            VK.save(SL.content()).then(function (res) { VK.toast(res && res.ok ? "The password is removed." : "Saved without the password at the next save.", "success"); });
        }, true);
    });
    on("protectRo", function () { closeMenus(); var d = deck(); d.roAsk = !d.roAsk; SL.changed(); VK.toast(d.roAsk ? "From now on the presentation asks to open read-only." : "It opens for editing again.", "success"); info(); });
    on("protectFinal", function () {
        closeMenus(); SL.close("slFileDialog");
        SL.confirm("Mark as final?", "The presentation is saved and opens read-only, with a note that it's the final version. Anyone can still press Edit anyway.", "Mark as final", function () {
            deck().final = true; VK.save(SL.content()).then(function () { setReadOnly(true, "final"); VK.toast("Marked as final.", "success"); });
        });
    });

    // ------------------------------------------------------------ Inspect presentation
    function offSlide(b) { return b.x + b.w <= 0 || b.y + b.h <= 0 || b.x >= 100 || b.y >= 100; }
    var CHECKS = [
        ["comments", "comments-o", "Comments", function (d) { var n = 0; d.slides.forEach(function (s) { n += (s.comments || []).length; }); return n ? n + " comment" + (n > 1 ? "s" : "") + " (with the names of the people who wrote them)" : ""; },
            function (d) { d.slides.forEach(function (s) { s.comments = []; }); }],
        ["notes", "sticky-note-o", "Speaker notes", function (d) { var n = d.slides.filter(function (s) { return (s.notes || "").trim(); }).length; return n ? n + " slide" + (n > 1 ? "s have" : " has") + " notes" : ""; },
            function (d) { d.slides.forEach(function (s) { s.notes = ""; s.narration = null; }); }],
        ["hidden", "eye-slash", "Hidden slides", function (d) { var n = d.slides.filter(function (s) { return s.hidden; }).length; return n ? n + " hidden slide" + (n > 1 ? "s" : "") : ""; },
            function (d) { d.slides = d.slides.filter(function (s) { return !s.hidden; }); if (!d.slides.length) d.slides.push(SL.makeSlide("title")); SL.cur = 0; }],
        ["off", "arrows-alt", "Off-slide content", function (d) { var n = 0; d.slides.forEach(function (s) { s.boxes.forEach(function (b) { if (offSlide(b)) n++; }); }); return n ? n + " object" + (n > 1 ? "s" : "") + " outside the slide area" : ""; },
            function (d) { d.slides.forEach(function (s) { s.boxes = s.boxes.filter(function (b) { return !offSlide(b); }); }); }],
        ["invisible", "low-vision", "Invisible objects", function (d) { var n = 0; d.slides.forEach(function (s) { s.boxes.forEach(function (b) { if (b.hide || b.opacity === 0) n++; }); }); return n ? n + " object" + (n > 1 ? "s are" : " is") + " hidden in the Selection pane" : ""; },
            function (d) { d.slides.forEach(function (s) { s.boxes = s.boxes.filter(function (b) { return !(b.hide || b.opacity === 0); }); }); }],
        ["ink", "paint-brush", "Ink", function (d) { var n = d.slides.filter(function (s) { return (s.ink || []).length; }).length; return n ? "Ink on " + n + " slide" + (n > 1 ? "s" : "") : ""; },
            function (d) { d.slides.forEach(function (s) { s.ink = []; }); }],
        ["versions", "history", "Version history", function (d) { var n = (d.versions || []).length; return n ? n + " earlier version" + (n > 1 ? "s are" : " is") + " kept inside the file" : ""; },
            function (d) { d.versions = []; }],
        ["props", "id-card-o", "Document properties", function (d) { var p = d.props || {}, k = Object.keys(p).filter(function (x) { return p[x]; }); return k.length ? "Properties: " + k.join(", ") : ""; },
            function (d) { d.props = {}; }],
        ["macros", "play-circle-o", "Macros", function (d) { var n = (d.macros || []).length; return n ? n + " recorded macro" + (n > 1 ? "s" : "") : ""; },
            function (d) { d.macros = []; }]
    ];
    function inspect() {
        var d = deck(), list = document.getElementById("inspList");
        list.innerHTML = CHECKS.map(function (c) {
            var f = c[3](d);
            return "<div class='sl-insp-row" + (f ? " found" : "") + "'><i class='fa fa-" + (f ? "exclamation-circle" : "check-circle") + " sl-insp-st'></i><i class='fa fa-" + c[1] + " fa-fw'></i><span><b>" + c[2] + "</b><small>" + esc(f || "Nothing found.") + "</small></span>" +
                (f ? "<button type='button' class='vk-btn vk-btn-light' data-cmd='inspRemove' data-arg='" + c[0] + "'>Remove all</button>" : "") + "</div>";
        }).join("");
        return list;
    }
    on("inspectDoc", function () { closeMenus(); SL.close("slFileDialog"); inspect(); SL.dlg("dlgInspect"); });
    on("inspRemove", function (k) {
        var c = CHECKS.filter(function (x) { return x[0] === k; })[0]; if (!c) return;
        SL.mark(); c[4](deck()); SL.draw(); SL.changed(); inspect(); info(); VK.toast(c[2] + " removed. Undo brings them back.", "success");
    });
    on("checkA11y", function () { closeMenus(); SL.close("slFileDialog"); VK.handlers.a11y(); });
    var COMPAT = { zoom: "Zoom links become pictures that jump to their slide.", model3d: "3-D models become a still picture.", cameo: "The live camera is left out.", smart: "SmartArt becomes ordinary shapes.", video: "Videos play, but trims and fades are left out.", audio: "Sounds play, but trims and fades are left out." };
    on("checkCompat", function () {
        closeMenus(); var count = {}, morph = 0, fx = 0;
        deck().slides.forEach(function (s) { if (s.transition && /morph/i.test(s.transition.type || s.transition)) morph++; s.boxes.forEach(function (b) { if (COMPAT[b.kind]) count[b.kind] = (count[b.kind] || 0) + 1; if (b.fx && (b.fx.soft || b.fx.bevel || b.fx.rot)) fx++; }); });
        var out = Object.keys(count).map(function (k) { return [count[k] + " × " + k, COMPAT[k]]; });
        if (morph) out.push([morph + " Morph transition" + (morph > 1 ? "s" : ""), "Saved as real Morph; older viewers show a fade."]);
        if (fx) out.push([fx + " shape effect" + (fx > 1 ? "s" : ""), "Soft edges, bevels and 3-D rotation are drawn more simply."]);
        SL.close("slFileDialog");
        var dlg = document.getElementById("a11yDialog"); dlg.querySelector("h3").textContent = "Compatibility with PowerPoint (.pptx)";
        document.getElementById("a11yList").innerHTML = out.length ? out.map(function (o) { return "<div class='vk-a11y-row'><i class='fa fa-exchange'></i><span><b>" + esc(o[0]) + "</b> · " + esc(o[1]) + "</span></div>"; }).join("")
            : "<div class='vk-a11y-ok'><i class='fa fa-check-circle'></i>Everything in this presentation downloads to PowerPoint as it is.</div>";
        SL.dlg("a11yDialog");
    });

    // ------------------------------------------------------------ Manage presentation
    function backup() { try { return JSON.parse(localStorage.getItem(backupKey()) || "null"); } catch (e) { return null; } }
    on("manageVersions", function () { closeMenus(); var b = document.querySelector('#slFileDialog [data-bs="versions"]'); if (b) b.click(); });
    on("manageRecover", function () {
        closeMenus(); var bk = backup(); if (!bk) { VK.toast("There are no unsaved changes to bring back."); return; }
        SL.close("slFileDialog");
        SL.confirm("Bring back the unsaved changes?", "From " + when(bk.at) + ". The slides as they are now are kept in Versions first.", "Recover", function () {
            var go = function (text) { SL.snapshot(true); SL.mark(); var o = JSON.parse(text); deck().slides = (o.slides || []).map(SL.norm1); SL.cur = 0; SL.sel = []; SL.draw(); SL.changed(); VK.toast("Recovered.", "success"); };
            var o = JSON.parse(bk.content);
            if (o.enc) { if (!key) { VK.toast("The saved copy is encrypted. Open the file with its password first.", "error"); return; } crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(o.enc.iv) }, key, unb64(o.enc.data)).then(function (pt) { go(new TextDecoder().decode(pt)); }).catch(function () { VK.toast("That copy was saved with another password.", "error"); }); }
            else go(bk.content);
        });
    });
    on("manageDiscard", function () { closeMenus(); try { localStorage.removeItem(backupKey()); } catch (e) { } info(); VK.toast("The unsaved copy is deleted.", "success"); });

    // ------------------------------------------------------------ the Info panel
    function when(iso) { var d = new Date(String(iso || "").replace(/Z+$/, "Z")); return isNaN(d) ? "" : d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }); }
    function closeMenus() { document.querySelectorAll(".sl-info-menu").forEach(function (m) { m.hidden = true; }); }
    function props() { var d = deck(); d.props = d.props || {}; return d.props; }
    function info() {
        var box = document.getElementById("slInfo"); if (!box) return;
        var d = deck(), p = props(), el = document.getElementById("fileInfo"), size = new Blob([SL.content()]).size;
        var hid = d.slides.filter(function (s) { return s.hidden; }).length;
        var prot = [];
        if (key) prot.push("<li><i class='fa fa-lock'></i>A password is needed to open this presentation.</li>");
        if (d.final) prot.push("<li><i class='fa fa-certificate'></i>This presentation is marked as final.</li>");
        if (d.roAsk) prot.push("<li><i class='fa fa-eye'></i>It asks people to open it read-only.</li>");
        document.getElementById("infoProtect").innerHTML = prot.length ? "<ul class='sl-info-ul'>" + prot.join("") + "</ul>" : "<p>Control what types of changes people can make to this presentation.</p>";
        var found = CHECKS.map(function (c) { return c[3](d) ? c[2] : ""; }).filter(Boolean);
        document.getElementById("infoInspect").innerHTML = "<p>Before you share this file, be aware that it contains:</p>" +
            (found.length ? "<ul class='sl-info-ul sq'>" + found.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + "</ul>" : "<ul class='sl-info-ul sq'><li>Nothing hidden: no comments, notes or hidden content.</li></ul>");
        var bk = backup(), st = (document.getElementById("saveState") || {}).textContent || "";
        document.getElementById("infoManage").innerHTML = bk ? "<p><i class='fa fa-exclamation-triangle'></i> Changes from " + esc(when(bk.at)) + " haven't reached the server yet. Use Recover unsaved changes.</p>"
            : "<p><i class='fa fa-files-o'></i> " + (/Editing|Saving|Offline|Not saved/.test(st) ? "Changes are being saved." : "There are no unsaved changes.") + "</p>";
        var row = function (k, v, cls) { return "<dt>" + k + "</dt><dd" + (cls ? " class='" + cls + "'" : "") + ">" + v + "</dd>"; };
        var inp = function (k, ph) { return "<input class='sl-prop-in' data-prop='" + k + "' value='" + esc(p[k] || "") + "' placeholder='" + ph + "' />"; };
        el.innerHTML = row("Size", esc(size > 1048576 ? (size / 1048576).toFixed(1) + " MB" : Math.ceil(size / 1024) + " KB")) + row("Slides", d.slides.length) + row("Hidden slides", hid) +
            row("Title", inp("title", "Add a title")) + row("Tags", inp("tags", "Add a tag")) + row("Categories", inp("categories", "Add a category"));
        var more = document.getElementById("infoMore");
        more.innerHTML = "<h5>Related dates</h5><dl class='vk-info'>" + row("Last changed", esc(when(el.dataset.modified))) + row("Created", esc(when(el.dataset.created))) + row("Last printed", esc(p.printed ? when(p.printed) : "Never")) + "</dl>" +
            "<h5>Related people</h5><dl class='vk-info'>" + row("Owner", "<span class='sl-person'><i>" + esc(initials(el.dataset.owner)) + "</i>" + esc(el.dataset.owner || "") + "</span>") + row("Author", inp("author", "Add an author")) + row("Last changed by", esc(VK.me || "")) + "</dl>" +
            "<div class='sl-info-all'" + (box.classList.contains("all") ? "" : " hidden") + "><h5>More properties</h5><dl class='vk-info'>" + row("Subject", inp("subject", "Specify the subject")) + row("Company", inp("company", "Specify the company")) + row("Comments", inp("comments", "Add comments")) +
            row("Slide size", d.size === "4:3" ? "Standard (4:3)" : "Widescreen (16:9)") + row("Theme", esc(SL.theme().name)) + row("Versions kept", (d.versions || []).length) + "</dl></div>" +
            "<button type='button' class='sl-info-link' data-cmd='infoAll'>" + (box.classList.contains("all") ? "Show fewer properties" : "Show all properties") + "</button>";
    }
    function initials(n) { return String(n || "?").split(/\s+/).map(function (w) { return w.charAt(0); }).join("").slice(0, 2).toUpperCase(); }
    SL.fileInfo = info;
    on("infoAll", function () { document.getElementById("slInfo").classList.toggle("all"); info(); });
    document.getElementById("slFileDialog").addEventListener("change", function (e) {
        var t = e.target.closest("[data-prop]"); if (!t) return;
        props()[t.getAttribute("data-prop")] = t.value.trim(); SL.changed();
    });
    document.getElementById("slFileDialog").addEventListener("click", function (e) {
        var b = e.target.closest("[data-infomenu]");
        if (b) { var m = document.getElementById(b.getAttribute("data-infomenu")), was = !m.hidden; closeMenus(); m.hidden = was; e.stopPropagation(); return; }
        if (!e.target.closest(".sl-info-menu")) closeMenus();
        if (e.target.closest('[data-bs="info"]')) setTimeout(info, 0);
    });
    // printing is remembered as a property
    var pg = VK.handlers.printGo; if (pg) on("printGo", function () { props().printed = new Date().toISOString(); SL.changed(); return pg.apply(this, arguments); });

    // ------------------------------------------------------------ start
    if (SL.lockedData) lockScreen(); else setTimeout(askReadOnly, 0);
})();
