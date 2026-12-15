/* Vaikunth Desk · the add-in store and add-in pane (Pages, Workbook, Slides). "Get add-ins" opens the store your
   admin set up (Compliance › Add-ins); an add-in opens in a pane beside the file, inside a sandboxed frame with no
   access to your sign-in, and talks to the file only through these messages (window.parent.postMessage):
     { vk: "hello" }                          → { vk: "ready", app, dark, title }
     { vk: "getSelection", id }               → { vk: "reply", id, value: "the words you picked" }
     { vk: "getText", id }                    → { vk: "reply", id, value: "all the words in the file" }
     { vk: "insertText", id, text }           → puts text at the caret (Workbook: in the picked cell, one cell per line/tab)
     { vk: "insertHtml", id, html }           → Pages: formatted text; elsewhere plain text
     { vk: "insertImage", id, src, w, h }     → a picture (data: URL)
     { vk: "toast", text }
   Own design. ES5. */
(function () {
    "use strict";
    var VK = window.VK; if (!VK) return;
    var app = document.body.getAttribute("data-app") || "pages";
    var store = null, pane, frame, current = null, lastSel = "";

    function esc(t) { var d = document.createElement("div"); d.textContent = t == null ? "" : String(t); return d.innerHTML; }
    function token() { var t = document.querySelector('input[name="__RequestVerificationToken"]'); return t ? t.value : ""; }
    function dark() { return document.documentElement.getAttribute("data-theme") === "dark" || document.body.classList.contains("vk-dark"); }

    // ---------------------------------------------------------------- what an add-in can read and write
    function selText() {
        if (app === "workbook" && window.WB && WB.range) {
            var g = WB.range(), E = window.WBE || null, rows = [];
            if (!g) return "";
            for (var r = g.r1; r <= Math.min(g.r2, g.r1 + 2000); r++) {
                var cells = [];
                for (var c = g.c1; c <= Math.min(g.c2, g.c1 + 100); c++) { var v = WB.val(WB.addr ? WB.addr(c, r) : (E && E.addr ? E.addr(c, r) : "")); cells.push(v == null ? "" : String(v)); }
                rows.push(cells.join("\t"));
            }
            return rows.join("\n");
        }
        var s = window.getSelection(), t = s && s.rangeCount ? s.toString() : "";
        return t || lastSel;
    }
    function allText() {
        if (app === "pages") { var pg = document.querySelector("#page, .pg-page[contenteditable]"); return pg ? pg.innerText : ""; }
        if (app === "slides" && window.SL && SL.deck) {
            var d = document.createElement("div");
            return SL.deck.slides.map(function (s, i) { return "Slide " + (i + 1) + "\n" + s.boxes.map(function (b) { d.innerHTML = b.html || ""; return d.textContent; }).filter(Boolean).join("\n"); }).join("\n\n");
        }
        if (app === "workbook" && window.WB && WB.sh) {
            var cells = WB.sh().cells || {}, out = [];
            Object.keys(cells).slice(0, 20000).forEach(function (a) { var v = WB.val(a); if (v !== "" && v != null) out.push(a + ": " + v); });
            return out.join("\n");
        }
        return "";
    }
    function insertText(text, html) {
        text = String(text == null ? "" : text);
        if (app === "pages" && window.PG) {
            PG.restore();
            if (html) PG.insertHTML(html); else { document.execCommand("insertText", false, text); if (PG.changed) PG.changed(); }
            return true;
        }
        if (app === "slides" && window.SL) {
            var ed = SL.editing && SL.editing() >= 0 ? SL.editEl() : null;
            if (ed) { ed.focus(); document.execCommand("insertText", false, text); return true; }
            SL.addBox({ kind: "text", x: 10, y: 30, w: 80, h: 30, html: esc(text).replace(/\n/g, "<br>"), fontSize: 20 });
            return true;
        }
        if (app === "workbook" && window.WB && WB.setInput) {
            if (WB.mark && !WB.mark()) return false;
            var cur = WB.cur(), A = window.WBE && WBE.addr ? WBE.addr : WB.addr;
            text.replace(/\r/g, "").split("\n").forEach(function (line, ri) {
                line.split("\t").forEach(function (v, ci) { WB.setInput(A(cur.c + ci, cur.r + ri), v); });
            });
            WB.commit(true);
            return true;
        }
        return false;
    }
    function insertImage(src, w, h) {
        if (!/^data:image\/(png|jpeg|gif|svg\+xml|webp);/.test(src || "")) return false;
        w = Math.max(16, Math.min(800, +w || 200)); h = Math.max(16, Math.min(800, +h || 200));
        if (app === "pages" && window.PG) { PG.insertHTML("<img src='" + src + "' alt='' style='width:" + w + "px;height:" + h + "px'>"); return true; }
        if (app === "slides" && window.SL) { var W = SL.W ? SL.W() : 1280; SL.addBox({ kind: "image", src: src, x: 40, y: 25, w: Math.min(50, w / W * 100 * 1.6), h: Math.min(60, h / 720 * 100 * 1.6) }); return true; }
        if (app === "workbook" && WB.addPicture) { WB.addPicture(src, w, h); return true; }
        return false;
    }

    // ---------------------------------------------------------------- messages from the add-in frame
    window.addEventListener("message", function (e) {
        if (!frame || e.source !== frame.contentWindow) return;
        var m = e.data || {}; if (typeof m !== "object" || !m.vk) return;
        var reply = function (value, error) { frame.contentWindow.postMessage({ vk: "reply", id: m.id, value: value, error: error || null }, "*"); };
        var block = window.VKComplyDoc && !window.VKComplyDoc.can("Copy");
        switch (m.vk) {
            case "hello": frame.contentWindow.postMessage({ vk: "ready", app: app, dark: dark(), title: (document.getElementById("docTitle") || {}).value || "" }, "*"); break;
            case "getSelection": block ? reply("", "This file's label stops copying text out.") : reply(selText()); break;
            case "getText": block ? reply("", "This file's label stops copying text out.") : reply(allText().slice(0, 500000)); break;
            case "insertText": reply(insertText(String(m.text || "").slice(0, 100000))); break;
            case "insertHtml": reply(insertText(String(m.text || ""), app === "pages" ? clean(String(m.html || "")) : null) ); break;
            case "insertImage": reply(insertImage(m.src, m.w, m.h)); break;
            case "toast": VK.toast(String(m.text || "").slice(0, 200)); break;
        }
    });
    /** Only plain formatting comes in from an add-in: no scripts, frames, styles sheets or event attributes. */
    function clean(html) {
        var t = document.createElement("template"); t.innerHTML = html;
        [].forEach.call(t.content.querySelectorAll("script,iframe,object,embed,style,link,meta,form,input,button"), function (n) { n.remove(); });
        [].forEach.call(t.content.querySelectorAll("*"), function (n) { [].slice.call(n.attributes).forEach(function (a) { if (/^on/i.test(a.name) || (/^(href|src)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) n.removeAttribute(a.name); }); });
        return t.innerHTML;
    }
    document.addEventListener("selectionchange", function () { var s = window.getSelection(); var t = s && s.rangeCount ? s.toString() : ""; if (t) lastSel = t; });

    // ---------------------------------------------------------------- the pane
    function openAddin(a) {
        if (!pane) {
            pane = document.createElement("aside"); pane.className = "vka-pane vkad-pane"; pane.setAttribute("aria-label", "Add-in");
            pane.innerHTML = "<div class='vka-h vkad-h'><span class='vkad-ic'></span><b></b><button type='button' class='vkad-x' title='Close'><i class='fa fa-times'></i></button></div><iframe class='vkad-frame' sandbox='allow-scripts allow-forms allow-popups allow-downloads' referrerpolicy='no-referrer'></iframe>";
            document.body.appendChild(pane); frame = pane.querySelector("iframe");
            pane.querySelector(".vkad-x").addEventListener("click", function () { pane.hidden = true; document.body.classList.remove("vka-open"); frame.src = "about:blank"; current = null; });
        }
        if (window.PG && PG.keep) PG.keep();
        current = a;
        var ic = pane.querySelector(".vkad-ic"); ic.style.background = a.color; ic.innerHTML = "<i class='fa fa-" + esc(a.icon) + "'></i>";
        pane.querySelector("b").textContent = a.name;
        var rb = document.querySelector(".vk-ribbon:not([hidden])"), rr = rb && rb.getBoundingClientRect();
        pane.style.top = (rr && rr.bottom > 60 && rr.bottom < innerHeight / 2 ? rr.bottom + 10 : 120) + "px";
        frame.src = a.url + (a.url.indexOf("?") < 0 ? "?" : "&") + "app=" + app + (dark() ? "&dark=1" : "");
        pane.hidden = false; document.body.classList.add("vka-open");
        try { var r = JSON.parse(localStorage.getItem("vk-addin-recent") || "[]").filter(function (k) { return k !== a.key; }); r.unshift(a.key); localStorage.setItem("vk-addin-recent", JSON.stringify(r.slice(0, 6))); } catch (e) { }
    }

    // ---------------------------------------------------------------- the store
    function load() {
        return fetch("/compliance/store?app=" + app, { headers: { Accept: "application/json" } }).then(function (r) { return r.json(); }).then(function (j) { store = j; return j; });
    }
    /** The app's coloured side panel, as the other windows of this page draw it (same icon, name and colour). */
    function sidePanel() {
        var mine = document.querySelector("dialog.vk-split .vk-dlg-side");
        var side;
        if (mine) side = mine.cloneNode(true);
        else {
            side = document.createElement("aside"); side.className = "vk-dlg-side"; side.setAttribute("aria-hidden", "true");
            side.innerHTML = "<span class='vk-dlg-side-ic'><img src='/_content/Vaikunth.UI/images/vaikunth-logo.svg' alt=''></span><small class='vk-dlg-side-eb'>Vaikunth Desk</small><b class='vk-dlg-side-name'>Add-ins</b><span class='vk-dlg-side-tip'></span>";
        }
        var mark = side.querySelector(".vk-dlg-side-mark");
        if (!mark) { mark = document.createElement("i"); side.insertBefore(mark, side.querySelector(".vk-dlg-side-tip")); }
        mark.className = "vk-dlg-side-mark fa fa-puzzle-piece";
        var tip = side.querySelector(".vk-dlg-side-tip");
        if (tip) tip.innerHTML = "<i class='fa fa-lightbulb-o'></i> An add-in opens beside your file. It can only read what you pick and put text in.";
        return side.outerHTML;
    }
    function storeWin(mineOnly) {
        load().then(function (j) {
            var old = document.getElementById("vkadDialog"); if (old) { if (old.open) old.close(); old.remove(); }
            var cats = ["All"]; j.addins.forEach(function (a) { if (cats.indexOf(a.category) < 0) cats.push(a.category); });
            // the same window as the rest of the app (vk-dialog vk-split): coloured side panel, glass, title band you can drag, Esc closes
            var back = document.createElement("dialog");
            back.id = "vkadDialog";
            back.className = "vk-dialog vk-split vkad-dialog";
            back.setAttribute("aria-labelledby", "vkadTitle");
            back.style.width = "min(calc(860px + 210px), calc(100vw - 32px))";
            var anyDlg = document.querySelector("dialog.vk-dialog[style*='--app']");
            if (anyDlg) { back.style.setProperty("--app", anyDlg.style.getPropertyValue("--app")); back.style.setProperty("--app-tint", anyDlg.style.getPropertyValue("--app-tint")); }
            back.innerHTML = "<span class='vk-dlg-orb vk-dlg-orb1' aria-hidden='true'></span><span class='vk-dlg-orb vk-dlg-orb2' aria-hidden='true'></span><span class='vk-dlg-orb vk-dlg-orb3' aria-hidden='true'></span>" +
                "<form method='dialog' class='vk-dialog-inner'>" + sidePanel() + "<div class='vk-dlg-main'>" +
                "<div class='vk-dialog-head'><span class='vk-dialog-ic'><i class='fa fa-puzzle-piece'></i></span><div class='vk-dialog-titles'><h3 id='vkadTitle'>Add-ins</h3><p class='vk-dialog-sub'>Small tools that open beside your file. They can only read what you pick and put text in.</p></div>" +
                "<button type='button' class='vk-dialog-x' data-x aria-label='Close' title='Close (Esc)'><i class='fa fa-times'></i></button></div>" +
                "<div class='vkad-bar'><div class='vkad-tabs'><button type='button' data-t='store' class='" + (mineOnly ? "" : "on") + "'>Store</button><button type='button' data-t='mine' class='" + (mineOnly ? "on" : "") + "'>My add-ins</button></div>" +
                "<div class='vkad-cats'>" + cats.map(function (c, i) { return "<button type='button' data-cat='" + esc(c) + "' class='" + (i ? "" : "on") + "'>" + esc(c) + "</button>"; }).join("") + "</div>" +
                "<label class='vkad-find'><i class='fa fa-search' aria-hidden='true'></i><input class='vkad-q' placeholder='Search add-ins' aria-label='Search add-ins'></label></div>" +
                "<div class='vk-dialog-body vkad-body'><div class='vkad-grid'></div>" + (j.allowInstall ? "" : "<p class='vkad-note'><i class='fa fa-info-circle'></i> Your admin chooses add-ins for everyone; you can open the ones you have.</p>") + "</div>" +
                "<div class='vk-dialog-foot'><span class='vk-dialog-hint'><kbd>Esc</kbd> closes</span><button type='button' class='vk-btn vk-btn-light' data-x>Close</button></div>" +
                "</div></form>";
            document.body.appendChild(back);
            var tab = mineOnly ? "mine" : "store", cat = "All";
            function draw() {
                var q = back.querySelector(".vkad-q").value.toLowerCase();
                var list = j.addins.filter(function (a) { return (tab === "store" || a.installed) && (cat === "All" || a.category === cat) && (!q || (a.name + " " + a.description).toLowerCase().indexOf(q) >= 0); });
                back.querySelector(".vkad-grid").innerHTML = list.length ? list.map(function (a) {
                    return "<div class='vkad-card'><span class='vkad-aic' style='background:" + esc(a.color) + "'><i class='fa fa-" + esc(a.icon) + "'></i></span><div class='vkad-cb'><b>" + esc(a.name) + "</b><small>" + esc(a.maker) + (a.deployed ? " · <em>From your admin</em>" : "") + "</small><p>" + esc(a.description) + "</p></div><div class='vkad-ca'>" +
                        (a.installed ? "<button type='button' class='vk-btn vk-btn-grad' data-open='" + esc(a.key) + "'>Open</button>" + (a.deployed ? "" : "<button type='button' class='vkad-rm' data-rm='" + esc(a.key) + "' title='Remove from my add-ins'><i class='fa fa-trash-o'></i></button>")
                            : j.allowInstall ? "<button type='button' class='vk-btn vk-btn-light' data-add='" + esc(a.key) + "'><i class='fa fa-plus'></i> Add</button>" : "<span class='vkad-na'>Ask your admin</span>") + "</div></div>";
                }).join("") : "<div class='vkad-empty'><i class='fa fa-puzzle-piece'></i><span>" + (tab === "mine" ? "You haven't added any add-ins yet. Look in the Store." : "Nothing matches.") + "</span></div>";
            }
            draw();
            // closes like every other window (slides down; Esc is handled by vaikunth.js), then goes away
            var close = function () { if (VK.closeDialog) VK.closeDialog(back); else back.close(); };
            back.addEventListener("close", function () { if (back.parentNode) back.remove(); });
            back.querySelector(".vkad-q").addEventListener("input", draw);
            back.querySelector(".vkad-q").addEventListener("keydown", function (e) { if (e.key === "Enter") e.preventDefault(); });   // Enter must not submit the window
            back.showModal();
            back.querySelector(".vkad-q").focus({ preventScroll: true });
            back.addEventListener("click", function (e) {
                var t = e.target;
                if (t === back || t.closest("[data-x]")) { e.preventDefault(); close(); return; }
                var b;
                if ((b = t.closest("[data-t]"))) { tab = b.getAttribute("data-t"); back.querySelectorAll("[data-t]").forEach(function (x) { x.classList.toggle("on", x === b); }); draw(); }
                else if ((b = t.closest("[data-cat]"))) { cat = b.getAttribute("data-cat"); back.querySelectorAll("[data-cat]").forEach(function (x) { x.classList.toggle("on", x === b); }); draw(); }
                else if ((b = t.closest("[data-open]"))) { var a = j.addins.filter(function (x) { return x.key === b.getAttribute("data-open"); })[0]; e.preventDefault(); close(); openAddin(a); }
                else if ((b = t.closest("[data-add]")) || (b = t.closest("[data-rm]"))) {
                    var k = b.getAttribute("data-add") || b.getAttribute("data-rm"), on = b.hasAttribute("data-add");
                    fetch("/compliance/store/install?key=" + encodeURIComponent(k) + "&on=" + on, { method: "POST", headers: { RequestVerificationToken: token(), Accept: "application/json" } })
                        .then(function (r) { return r.json(); }).then(function (res) {
                            if (!res.ok) { VK.toast(res.error, "error"); return; }
                            j.addins.forEach(function (a) { if (a.key === k) a.installed = on; }); draw(); drawRibbon();
                            VK.toast(on ? "Added. Open it any time from My add-ins." : "Removed from My add-ins.", "success");
                        });
                }
            });
        });
    }

    // the ribbon: "Get add-ins" and the person's own add-ins, in a menu
    function drawRibbon() {
        document.querySelectorAll("[data-vkad-mine]").forEach(function (host) {
            var mine = store ? store.addins.filter(function (a) { return a.installed; }) : [];
            host.innerHTML = (mine.length ? mine.map(function (a) { return "<button type='button' class='vk-rmi' data-cmd='vkAddinOpen' data-arg='" + esc(a.key) + "'><i class='fa fa-" + esc(a.icon) + " fa-fw' style='color:" + esc(a.color) + "'></i><span>" + esc(a.name) + "</span></button>"; }).join("")
                : "<div class='vkad-mempty'>No add-ins yet.</div>") + "<div class='vk-rmenu-sep'></div><button type='button' class='vk-rmi' data-cmd='vkStore'><i class='fa fa-shopping-bag fa-fw'></i><span>Get add-ins…</span></button>";
        });
    }
    VK.on("vkStore", function () { storeWin(false); });
    VK.on("vkMyAddins", function () { storeWin(true); });
    VK.on("vkAddinOpen", function (key) {
        var go = function () { var a = store.addins.filter(function (x) { return x.key === key; })[0]; if (a) openAddin(a); };
        if (store) go(); else load().then(go);
    });
    var omo = VK.onMenuOpen;
    VK.onMenuOpen = function (wrap) { if (omo) omo.apply(this, arguments); if (wrap && wrap.querySelector && wrap.querySelector("[data-vkad-mine]")) { if (store) drawRibbon(); else load().then(drawRibbon); } };
    window.VKAddins = { open: openAddin, store: storeWin, insertText: insertText, selText: selText };
})();
