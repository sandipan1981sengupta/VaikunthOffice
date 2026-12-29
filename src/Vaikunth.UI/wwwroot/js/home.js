/* Vaikunth Desk · Home (/): the greeting, the apps and Recent files. Pick a file to open, download, rename, star or
   delete it (double-click opens it). Every file action talks to the server with fetch and then reloads only the list
   (GET /files/list), so the apps, the banner and the figures above never flash. A new file asks for its name first,
   shows up in the list, and opens in a new tab. The list also refreshes when you come back to this tab. */
window.VKHome = (function ($) {
    "use strict";
    var VK = window.VK;
    function el(id) { return document.getElementById(id); }
    function set(id, t) { var e = el(id); if (e) e.textContent = t == null ? "" : t; }
    function api() { return $("#recentGrid").data("mt-api"); }
    function current() { var a = api(); return a ? a.getSelected() : null; }
    function need() { var f = current(); if (!f) VK.toast("Pick a file in Recent files first."); return f; }
    function esc(t) { var d = document.createElement("div"); d.textContent = t == null ? "" : String(t); return d.innerHTML; }
    function token() { var t = document.querySelector('input[name="__RequestVerificationToken"]'); return t ? t.value : ""; }
    /** Posts a file action; answers the server's {ok, message} (or {ok, error}). */
    function send(action, fields) {
        var fd = new FormData(); fd.append("__RequestVerificationToken", token());
        Object.keys(fields || {}).forEach(function (k) { if (fields[k] != null) fd.append(k, fields[k]); });
        return fetch(action, { method: "POST", body: fd, credentials: "same-origin", headers: { "X-Requested-With": "XMLHttpRequest", "RequestVerificationToken": token() } })
            .then(function (r) { if (r.redirected && /\/account\/login/i.test(r.url)) { location.href = r.url; throw new Error("signed out"); } return r.json(); });
    }
    function post(action, fields, after) {
        return send(action, fields).then(function (res) {
            VK.toast(res.message || res.error || (res.ok ? "Done." : "That didn't go through."), res.ok ? "success" : "error");
            if (res.ok) return refresh(after);
        }).catch(function (e) { if (e.message !== "signed out") VK.toast("That didn't go through. Check your connection and try again.", "error"); });
    }

    // ---- the list: load it again without reloading the page ----
    var loading = null;
    function kpi(label, value, sub) {
        document.querySelectorAll(".vk-kpis .vk-kpi-body").forEach(function (k) {
            var l = k.querySelector(".vk-kpi-label"); if (!l || l.textContent.trim().toLowerCase() !== label) return;
            k.querySelector(".vk-kpi-val").textContent = value;
            if (sub != null) k.querySelector(".vk-kpi-sub").textContent = sub;
        });
    }
    /** "Pick up where you left off": the three newest files. */
    function continueList(rows) {
        var box = el("hubContinue"); if (!box) return;
        box.innerHTML = rows.length ? rows.slice(0, 3).map(function (r) {
            return '<a class="vk-hub-cont-item" href="' + esc(r.url) + '" target="_blank" style="--app:' + esc(r.color) + '"><img src="' + esc(r.Icon) + '" alt="" /><span><b>' + esc(r.title) +
                '</b><small>' + esc(r.App) + " · " + esc(r.Modified) + '</small></span><i class="fa fa-external-link" aria-hidden="true"></i></a>';
        }).join("") : '<p class="vk-hub-cont-empty">No files yet. Start one with <b>New</b> on any app, or press <kbd>Alt</kbd>+<kbd>Q</kbd> inside an app to find any command.</p>';
    }
    /** Reloads the rows; keeps the picked file picked (or picks selectId). */
    function refresh(selectId) {
        var a = api(); if (!a) return Promise.resolve();
        var keep = selectId || (current() && current().Id);
        var btn = document.querySelector('.vk-abtn[data-cmd="fileRefresh"]'); if (btn) btn.classList.add("spin");
        if (loading) return loading;
        loading = fetch("/files/list", { credentials: "same-origin", headers: { "X-Requested-With": "XMLHttpRequest" }, cache: "no-store" })
            .then(function (r) { return r.json(); })
            .then(function (d) {
                a.setData(d.rows || []);
                if (keep && (d.rows || []).some(function (r) { return r.Id === keep; })) a.selectById(keep); else { a.clearSelection(); fill(null); }
                fill(current());
                kpi("edited today", d.today, d.week + " this week"); kpi("recent files", d.count); kpi("starred", d.starred);
                continueList(d.rows || []);
            })
            .catch(function () { VK.toast("Couldn't load the list. Check your connection.", "error"); })
            .finally(function () { loading = null; if (btn) setTimeout(function () { btn.classList.remove("spin"); }, 250); });
        return loading;
    }

    function clock() {
        var now = new Date(), h = now.getHours();
        set("hubGreeting", h < 5 ? "Working late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening");
        set("hubDate", now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" }));
    }

    // ---- tick boxes: several files at once ----
    function ticked() { var a = api(); return a && a.getChecked ? a.getChecked() : []; }
    function showTicks(rows) {
        var n = rows.length;
        document.querySelectorAll('.vk-abtn[data-cmd="fileDelete"]').forEach(function (b) {
            var s = b.querySelector("span"); if (s) s.textContent = n ? "Delete " + n + " ticked" : "Delete";
            b.setAttribute("title", n ? "Delete the " + n + " ticked " + (n === 1 ? "file" : "files") + " together" : "Delete the file");
        });
        if (!n) { fill(current()); return; }
        var bar = el("fileBar"); if (!bar) return;
        bar.setAttribute("data-state", "selected");
        var ic = el("fbIcon");
        ic.innerHTML = '<i class="fa fa-check-square-o" aria-hidden="true"></i>';
        ic.style.removeProperty("--app");
        set("fbName", n + (n === 1 ? " file ticked" : " files ticked"));
        set("fbSub", "Delete removes all the ticked files together. Untick a file to leave it out, or use the box at the top of the list to tick or untick them all.");
    }
    function deleteMany(rows, title, lead) {
        var n = rows.length, word = n === 1 ? "file" : "files";
        var names = rows.slice(0, 5).map(function (r) { return "<li>" + esc(r.title) + " <small>(" + esc(r.AppName) + ")</small></li>"; }).join("") +
            (n > 5 ? "<li><small>and " + (n - 5) + " more</small></li>" : "");
        confirmMessageBox({
            title: title, type: "error", icon: "warning", danger: true,
            confirmText: "Delete " + n + " " + word, cancelText: "Cancel", asHtml: true,
            text: "<p class='vk-mb-lead'>" + lead + "</p>" +
                "<ul class='vk-mb-list'>" + names + "</ul>" +
                "<p class='vk-mb-sub'>Files someone else made are skipped. Download anything you may need first. Your admin can still bring them back.</p>",
            onConfirm: function () {
                var fd = {}; // ids go as documentIds[0..n]
                rows.forEach(function (r, i) { fd["documentIds[" + i + "]"] = r.Id; });
                post("/files/delete-all", fd);
            }
        });
    }

    function fill(f) {
        var bar = el("fileBar"); if (!bar) return;
        if (ticked().length) { showTicks(ticked()); return; }
        bar.setAttribute("data-state", f ? "selected" : "empty");
        var ic = el("fbIcon");
        if (!f) {
            set("fbName", "Your files in the cloud");
            set("fbSub", "Pick a file in the list below to open, download, rename, star or delete it. Double-click opens it.");
            ic.innerHTML = '<i class="fa fa-folder-open-o" aria-hidden="true"></i>';
            ic.style.removeProperty("--app");
            return;
        }
        ic.innerHTML = '<img src="' + esc(f.Icon) + '" alt="" />';
        ic.style.setProperty("--app", f.color);
        set("fbName", f.title);
        set("fbSub", f.AppName + " · " + f.Owner + " · changed " + f.Modified.toLowerCase() + " · downloads as " + f.ext);
        document.querySelectorAll('.vk-abtn[data-cmd="fileStar"]').forEach(function (b) {
            b.querySelector("span").textContent = f.starred ? "Unstar" : "Star";
            b.querySelector("i").className = "fa " + (f.starred ? "fa-star" : "fa-star-o");
        });
    }

    VK.on("fileOpen", function () { var f = need(); if (f) window.open(f.url, "_blank"); });
    VK.on("fileDownload", function () {
        var f = need(); if (!f) return;
        VK.toast("Preparing " + f.title + f.ext + "…", "info", { duration: 2500 });
        fetch(f.download, { credentials: "same-origin" }).then(function (r) {
            // Slides builds its file in the browser: the server sends us to the editor, which downloads it at once
            if (r.redirected && /\/editor\?/.test(r.url)) { window.open(r.url, "_blank"); return null; }
            if (!r.ok) return r.text().then(function (t) { throw new Error(t || ("The server said " + r.status)); });
            return r.blob().then(function (blob) {
                var cd = r.headers.get("content-disposition") || "", m = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(cd);
                var name = m ? decodeURIComponent(m[1] || m[2]) : f.title + f.ext;
                VK.download(blob, name);
                VK.toast("Downloaded " + name + ".", "success");
            });
        }).catch(function (e) { VK.toast("Couldn't download it: " + (e && e.message ? e.message : e), "error"); });
    });
    VK.on("fileRename", function () {
        var f = need(); if (!f) return;
        el("renameId").value = f.Id;
        setModernInputValue("#renameTitle", f.title);
        set("renameNote", f.AppName + " file · it keeps its place, its sharing and its history.");
        var d = el("renameDialog"); if (d && !d.open) d.showModal();
        setTimeout(function () { var i = el("renameTitle"); if (i) { i.focus(); i.select(); } }, 60);
    });
    VK.on("fileStar", function () {
        var f = need(); if (!f) return;
        post("/files/star", { documentId: f.Id, starred: f.starred ? "false" : "true", title: f.title }, f.Id);
    });
    VK.on("fileDelete", function () {
        var t = ticked();
        if (t.length) { deleteMany(t, "Delete the " + t.length + " ticked " + (t.length === 1 ? "file" : "files") + "?", "These ticked files go out of everyone's list:"); return; }
        var f = current(); if (!f) { VK.toast("Pick a file in Recent files, or tick the ones you want to delete.", "info"); return; }
        confirmMessageBox({
            title: "Delete " + f.title + "?", type: "error", icon: "warning", danger: true,
            confirmText: "Delete", cancelText: "Cancel", asHtml: true,
            text: "<p class='vk-mb-lead'><b>" + esc(f.title) + "</b> (" + esc(f.AppName) + ") goes out of everyone's list.</p>" +
                "<p class='vk-mb-sub'>Download it first if you may need it. Your admin can still bring it back.</p>",
            onConfirm: function () { post("/files/delete", { documentId: f.Id, title: f.title }); }   // only the list reloads
        });
    });

    VK.on("fileDeleteAll", function () {
        var a = api(); if (!a) return;
        var all = a.getAllRows(), rows = a.getViewRows ? a.getViewRows() : all;
        if (!rows.length) { VK.toast("There are no files in the list to delete.", "info"); return; }
        var narrowed = rows.length < all.length, n = rows.length, word = n === 1 ? "file" : "files";
        deleteMany(rows, narrowed ? "Delete the " + n + " " + word + " shown?" : "Delete all " + n + " " + word + "?",
            narrowed ? "Only the files your search or filter shows go." : "Every file in your Recent files list goes.");
    });

    VK.on("fileRefresh", function () { refresh(); });

    // ---------- Maximize: only the files, on the full screen ----------
    var MAX = "vk-files-max", ownFull = false, leftPage = false, shownRows = 10;
    function filesMax(on) {
        var b = document.body, root = document.documentElement;
        if (on === b.classList.contains(MAX)) return;
        b.classList.toggle(MAX, on); leftPage = false;
        var s = document.querySelector(".vk-hub-scroll"); if (s) s.scrollTop = 0;
        if (on) {
            if (!document.fullscreenElement && root.requestFullscreen) { ownFull = true; root.requestFullscreen().catch(function () { ownFull = false; }); }   // refused: it still fills the browser window
        } else {
            if (ownFull && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
            ownFull = false;
            var bar = document.getElementById("fileBar"); if (bar) bar.scrollIntoView({ block: "start" });
        }
        window.dispatchEvent(new Event("resize"));
        rowsFit(); setTimeout(rowsFit, 400);
    }
    /** As many rows on a page as the big list has room for. */
    function rowsFit() {
        var big = document.body.classList.contains(MAX), box = document.querySelector("#recentGrid .mt-scroll");
        if (!box) return;
        var n = big ? Math.max(10, Math.floor((box.clientHeight - 48) / 54)) : 10;
        if (n !== shownRows) { shownRows = n; $("#recentGrid").trigger("mt:pagesize", [n]); }
    }
    window.addEventListener("resize", function () { if (document.body.classList.contains(MAX)) setTimeout(rowsFit, 60); });
    VK.on("filesMax", function () { filesMax(!document.body.classList.contains(MAX)); });
    // a file that opens in a new tab ends the browser's full screen: the big list stays for when the person comes back
    window.addEventListener("blur", function () { leftPage = true; });
    window.addEventListener("focus", function () { setTimeout(function () { leftPage = false; }, 500); });
    document.addEventListener("fullscreenchange", function () { if (!document.fullscreenElement && ownFull) { ownFull = false; if (!leftPage && !document.hidden) filesMax(false); } });
    document.addEventListener("keydown", function (e) {
        if (e.key !== "Escape" || e.defaultPrevented || !document.body.classList.contains(MAX) || document.querySelector("dialog[open]")) return;
        if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.value) return;
        filesMax(false);
    });

    // ---- a new file: ask for the name, make it, put it in the list, open it ----
    var DEFAULT = { pages: "New document", workbook: "New workbook", slides: "New presentation", reader: "New PDF", planner: "New project", canvas: "New diagram" };
    function askNew(link) {
        var key = link.getAttribute("data-new-app");
        el("newFileApp").value = key;
        el("newFileAppRow").innerHTML = '<img src="' + esc(link.getAttribute("data-app-icon")) + '" alt="" /><span><b>' + esc(link.getAttribute("data-app-name")) +
            '</b><small>The file opens there in a new tab and shows up in your list.</small></span>';
        el("newFileAppRow").style.setProperty("--app", link.getAttribute("data-app-color"));
        set("newFileTitle", "New " + ({ pages: "document", workbook: "workbook", slides: "presentation", reader: "PDF", planner: "project", canvas: "diagram" }[key] || "file"));
        setModernInputValue("#newFileName", DEFAULT[key] || "New file");
        var d = el("newFileDialog");
        if (d) {   // the split window takes the colour, icon and name of the app the file is for
            d.style.setProperty("--app", link.getAttribute("data-app-color"));
            d.setAttribute("data-app-window", "");   // Kesari: this window keeps the app's colour, not saffron
            var si = d.querySelector(".vk-dlg-side-ic img"); if (si) si.src = link.getAttribute("data-app-icon");
            var sn = d.querySelector(".vk-dlg-side-name"); if (sn) sn.textContent = link.getAttribute("data-app-name");
            var se = d.querySelector(".vk-dlg-side-eb"); if (se) se.textContent = "New file";
        }
        var tb = el("newFileTab"), sb = el("newFileStar");
        if (tb) { var keep = "1"; try { keep = localStorage.getItem("vk-newfile-tab") || "1"; } catch (x) { } tb.checked = keep === "1"; }
        if (sb) sb.checked = false;
        if (d && !d.open) d.showModal();
        setTimeout(function () { var i = el("newFileName"); if (i) { i.focus(); i.select(); } }, 60);
    }
    function create() {
        var key = el("newFileApp").value, name = (getModernInputValue("#newFileName") || "").trim();
        if (!name) { VK.toast("Type a name for the file.", "warning"); el("newFileName").focus(); return; }
        // open the tab now, while the click still counts (browsers block tabs opened later), and send it to the file once it exists
        var inTab = !el("newFileTab") || el("newFileTab").checked, star = el("newFileStar") && el("newFileStar").checked;
        try { localStorage.setItem("vk-newfile-tab", inTab ? "1" : "0"); } catch (x) { }
        var win = inTab ? window.open("about:blank", "_blank") : null;
        if (win) { try { win.document.title = name; win.document.body.innerHTML = "<p style='font:15px Inter,system-ui,sans-serif;color:#5F6383;padding:40px'>Creating " + esc(name) + "…</p>"; } catch (x) { } }
        var ok = el("newFileOk"); if (ok) ok.disabled = true;
        send("/" + key + "/editor/create", { title: name }).then(function (res) {
            if (!res.ok) { if (win) win.close(); VK.toast(res.error || "The file couldn't be made.", "error"); return; }
            VK.closeDialog(el("newFileDialog"));
            var starred = star ? send("/files/star", { documentId: res.id, starred: "true", title: name }).catch(function () { }) : Promise.resolve();
            if (!inTab) { starred.then(function () { location.href = res.url; }); return; }
            if (win) win.location.href = res.url; else window.open(res.url, "_blank");
            VK.toast(name + " is ready" + (star ? " and starred." : "."), "success");
            return starred.then(function () { return refresh(String(res.id)); });
        }).catch(function (e) { if (win) win.close(); if (e.message !== "signed out") VK.toast("That didn't go through. Check your connection and try again.", "error"); })
          .finally(function () { if (ok) ok.disabled = false; });
    }
    VK.on("fileCreate", create);

    // ---- an app's Open: the file picked in the list when it belongs to that app, else the newest one of that app ----
    function openApp(link) {
        var key = link.getAttribute("data-open-app"), f = current(), a = api();
        if (f && f.appKey === key) { window.open(f.url, "_blank"); return; }
        var rows = a ? a.getAllRows() : [], mineRows = rows.filter(function (r) { return r.appKey === key; });
        if (mineRows.length) { window.open(mineRows[0].url, "_blank"); return; }
        // nothing of that app yet: make one, with a name
        var nl = key && document.querySelector('[data-new-app="' + key + '"]'); if (nl) askNew(nl); else window.open(link.href, "_blank");
    }

    var listening = false;
    function init() {
        clock();
        if (!listening) {
            listening = true;
            document.addEventListener("vk:panel", function () { if (document.getElementById("recentGrid")) init(); });
            // double-click a file: open it
            $(document).on("dblclick", "#recentGrid .mt-tbody tr", function () { var f = current(); if (f) window.open(f.url, "_blank"); });
            document.addEventListener("click", function (e) {
                if (!document.getElementById("recentGrid")) return;
                var nl = e.target.closest && e.target.closest('a[data-new-app]:not([data-new-app=""])');   // Calendar and Mail have no files: their links just go
                if (nl && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); askNew(nl); return; }
                var ol = e.target.closest && e.target.closest('a[data-open-app]:not([data-open-app=""])');
                if (ol && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); openApp(ol); }
            }, true);
            document.addEventListener("keydown", function (e) {
                if (e.key === "Enter" && e.target && e.target.closest && e.target.closest("#newFileDialog") && !e.isComposing) { e.preventDefault(); create(); }
            });
            // back on this tab after working in an app: show the latest list
            document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && document.getElementById("recentGrid")) refresh(); });
        }
        $("#recentGrid").on("table:select", function (e, row) { fill(row || null); });
        $("#recentGrid").on("table:check", function (e, rows) { showTicks(rows || []); });
        // rename: posted here (not by the page loader), then only the list reloads
        $("#renameDialog").off("submit.vkhome").on("submit.vkhome", "form", function (e) {
            if (e.originalEvent && e.originalEvent.submitter && e.originalEvent.submitter.getAttribute("formmethod") === "dialog") return;
            e.preventDefault();
            var name = (getModernInputValue("#renameTitle") || "").trim();
            if (!name) { VK.toast("Type a name for the file.", "warning"); return; }
            var id = el("renameId").value;
            VK.closeDialog(el("renameDialog"));
            post("/files/rename", { documentId: id, title: name }, id);
        });
        fill(current());
    }
    return { init: init };
})(window.jQuery);
