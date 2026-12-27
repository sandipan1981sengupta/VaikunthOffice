/* Vaikunth Desk · the client admin's People page (/team): the people grid and its details pane, the toolbar and the
   Add / Edit windows. The list and the fields are the ShankhNaad controls (modern-table, modern-input,
   modern-dropdown-with-label, modern-datepicker-with-label). Saves go through js/ajax-panel.js, so the page never reloads. */
window.VKTeam = (function ($) {
    "use strict";
    var VK = window.VK;
    var cfg = { selected: null, company: "" };
    function el(id) { return document.getElementById(id); }
    function set(id, text) { var e = el(id); if (e) e.textContent = text == null ? "" : text; }
    function api() { return $("#peopleGrid").data("mt-api"); }
    function current() { var a = api(); return a ? a.getSelected() : null; }
    function need() { var p = current(); if (!p) VK.toast("Select a person in the list first."); return p; }
    function esc(t) { var d = document.createElement("div"); d.textContent = t == null ? "" : String(t); return d.innerHTML; }
    function open(id) { var d = el(id); if (d && !d.open) d.showModal(); }
    function post(action, fields) { if (window.VKPanel) window.VKPanel.post(action, fields); }
    function label(cmd, text, icon) {
        document.querySelectorAll('[data-cmd="' + cmd + '"]').forEach(function (b) {
            var s = b.querySelector("span"); if (s) s.textContent = text;
            var i = b.querySelector("i"); if (i && icon) i.className = "fa " + icon;
        });
    }

    // ---------- details pane ----------
    function fill(p) {
        var box = el("personInspector");
        if (!box) return;
        box.setAttribute("data-state", p ? "selected" : "empty");
        if (!p) return;
        var face = el("pFace");
        face.className = "vk-avatar vk-team-face tone-" + (p.tone || 0);
        face.textContent = "";
        if (p.photo) { var img = document.createElement("img"); img.src = p.photo; img.alt = ""; face.appendChild(img); }
        else face.textContent = p.initials;
        set("pName", p.name + (p.me ? " (you)" : ""));
        el("pEmail").querySelector("span").textContent = p.Email;
        var st = el("pStatus");
        st.textContent = !p.active ? "Switched off" : p.invitedState ? "Invited" : "Active";
        st.className = "vk-badge " + (!p.active ? "off" : p.invitedState ? "invited" : "ok");
        set("pRole", p.admin ? "Admin" : "Member");
        set("pRoleNote", p.admin ? "Uses the apps, and can add and manage people." : "Uses the apps given to the company.");
        set("pDept", p.Department || "Not set");
        set("pJob", p.JobTitle || "Not set");
        set("pJoined", p.joinedText);
        set("pLast", p.lastText);
        set("pAdded", p.addedText);

        label("sendLink", !p.active ? "Send link" : p.invitedState ? "Resend invite" : "Reset password", p.invitedState ? "fa-paper-plane" : "fa-key");
        label("toggleRole", p.admin ? "Make member" : "Make admin", "fa-id-badge");
        label("toggleActive", p.active ? "Switch off" : "Switch on", p.active ? "fa-ban" : "fa-check-circle");
        el("pLinkBtn").disabled = !p.active;
        el("pRoleBtn").disabled = !!p.me;
        el("pActiveBtn").disabled = !!p.me;
        el("pActiveBtn").classList.toggle("vk-danger-btn", !!p.active);
        el("pSelfNote").hidden = !p.me;
    }

    // ---------- Free up space: the company's files, biggest first ----------
    function storeApi() { return $("#storageGrid").data("mt-api"); }
    function sizeText(n) { var u = ["B", "KB", "MB", "GB", "TB"], i = 0; n = +n || 0; while (n >= 1024 && i < 4) { n /= 1024; i++; } return (i ? n.toFixed(n < 10 ? 1 : 0) : n) + " " + u[i]; }
    var storeChanged = false;
    function storeTicks(rows) {
        var b = el("storageDeleteBtn"); if (!b) return;
        var n = rows.length, bytes = rows.reduce(function (s, r) { return s + (+r.bytes || 0); }, 0);
        b.innerHTML = '<i class="fa fa-trash"></i> ' + (n ? "Delete " + n + " ticked · frees " + sizeText(bytes) : "Delete ticked");
        b.disabled = !n;
    }
    function loadStorage() {
        set("storeUsed", "…"); set("storeOf", ""); set("storeFree", "");
        return fetch("/team/storage", { credentials: "same-origin", headers: { "X-Requested-With": "XMLHttpRequest" } })
            .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
            .then(function (d) {
                set("storeUsed", d.usedText); set("storeOf", d.quotaText ? "used of " + d.quotaText : "used");
                var pct = d.quota > 0 ? Math.min(100, d.used * 100 / d.quota) : 0;
                el("storeBar").style.width = (d.used > 0 ? Math.max(pct, 1) : 0) + "%";
                el("storeBar").className = pct >= 90 ? "high" : pct >= 70 ? "mid" : "";
                set("storeFree", d.quotaText ? d.freeText + " free · " + (pct < 0.1 && d.used > 0 ? "less than 0.1%" : (Math.round(pct * 10) / 10) + "%") + " used" : "");
                el("storeApps").innerHTML = (d.byApp || []).map(function (a) {
                    return "<span class='vk-store-app' style='--app:" + esc(a.color) + "'><img src='" + esc(a.icon) + "' alt='' /><span><b>" + esc(a.size) + "</b><small>" + esc(a.name) + " · " + a.count + (a.count === 1 ? " file" : " files") + "</small></span></span>";
                }).join("") || "<small class='vk-muted'>No files yet.</small>";
                var api = storeApi(); if (api) { api.setData(d.rows || []); api.clearChecked(); }
                storeTicks([]);
            })
            .catch(function () { set("storeUsed", "-"); VK.toast("Couldn't load the files. Check your connection.", "error"); });
    }
    VK.on("freeSpace", function () {
        storeChanged = false;
        open("storageDialog");
        loadStorage();
        var d = el("storageDialog");
        if (d && !d.__vkStore) {
            d.__vkStore = true;
            // the figures at the top of the page catch up once the window closes
            d.addEventListener("close", function () { if (storeChanged && window.VKPanel) window.VKPanel.reload(); storeChanged = false; });
        }
    });
    // the Storage figure at the top opens the same window
    $(document).on("click", ".vk-kpi", function () {
        if (!document.getElementById("storageDialog") || !$(this).find(".fa-hdd-o").length) return;
        if (VK.handlers && VK.handlers.freeSpace) VK.handlers.freeSpace();
    });
    $(document).on("table:check", "#storageGrid", function (e, rows) { storeTicks(rows || []); });
    VK.on("storageDelete", function () {
        var api = storeApi(), rows = api ? api.getChecked() : [];
        if (!rows.length) { VK.toast("Tick the files you want to delete first.", "info"); return; }
        var n = rows.length, word = n === 1 ? "file" : "files", bytes = rows.reduce(function (s, r) { return s + (+r.bytes || 0); }, 0);
        var names = rows.slice(0, 6).map(function (r) { return "<li>" + esc(r.title) + " <small>(" + esc(r.Size) + " · " + esc(r.Owner) + ")</small></li>"; }).join("") +
            (n > 6 ? "<li><small>and " + (n - 6) + " more</small></li>" : "");
        confirmMessageBox({
            title: "Delete " + n + " " + word + " and free " + sizeText(bytes) + "?", type: "error", icon: "warning", danger: true,
            confirmText: "Delete " + n + " " + word, cancelText: "Cancel", asHtml: true,
            text: "<p class='vk-mb-lead'>These files leave everyone's list, including files other people made:</p><ul class='vk-mb-list'>" + names + "</ul>" +
                "<p class='vk-mb-sub'>Files on legal hold or kept by your company's rules are skipped. Each delete is written in the audit log.</p>",
            onConfirm: function () {
                var fd = new FormData(), t = document.querySelector('input[name="__RequestVerificationToken"]');
                rows.forEach(function (r, i) { fd.append("documentIds[" + i + "]", r.Id); });
                fetch("/team/storage/delete", { method: "POST", credentials: "same-origin", headers: { "RequestVerificationToken": t ? t.value : "", "X-Requested-With": "XMLHttpRequest" }, body: fd })
                    .then(function (r) { return r.json(); })
                    .then(function (res) { VK.toast(res.message || (res.ok ? "Done." : "That didn't go through."), res.ok ? "success" : "error"); if (res.ok) storeChanged = true; return loadStorage(); })
                    .catch(function () { VK.toast("That didn't go through. Check your connection and try again.", "error"); });
            }
        });
    });

    // ---------- the toolbar ----------
    VK.on("refresh", function () {
        if (window.VKPanel) window.VKPanel.reload().then(function () { VK.toast("Up to date.", "success", { duration: 1800 }); });
        else location.reload();
    });
    VK.on("addPerson", function () {
        open("inviteDialog");
        setTimeout(function () { var n = el("inviteName"); if (n) n.focus(); }, 40);
    });
    VK.on("editPerson", function () {
        var p = need(); if (!p) return;
        el("editPersonId").value = p.Id;
        set("editPersonEmail", "Signs in as " + p.Email);
        setModernInputValue("#editPersonName", p.name);
        setModernInputValue("#editPersonDept", p.Department || "");
        setModernInputValue("#editPersonJob", p.JobTitle || "");
        var d = el("editPersonJoined");
        if (d && d._flatpickr) { if (p.joined) d._flatpickr.setDate(p.joined, true, "d-m-Y"); else d._flatpickr.clear(); }
        else if (d) d.value = p.joined || "";
        open("personDialog");
    });
    VK.on("sendLink", function () {
        var p = need(); if (!p) return;
        if (!p.active) { VK.toast("Switch " + p.name + " on first, then send the link.", "warning"); return; }
        var invite = p.invitedState;
        confirmMessageBox({
            title: invite ? "Send the invite again?" : "Send a password reset link?", type: "info", icon: "arrow",
            confirmText: invite ? "Send invite" : "Send link", cancelText: "Cancel", asHtml: true,
            text: "<p class='vk-mb-lead'>" + (invite
                ? "A new invite goes to <b>" + esc(p.Email) + "</b>. The old link stops working."
                : "<b>" + esc(p.name) + "</b> gets an email at <b>" + esc(p.Email) + "</b> with a link to choose a new password.") + "</p>" +
                "<p class='vk-mb-sub'>The link works once and lasts " + (invite ? "7 days" : "2 hours") + ".</p>",
            onConfirm: function () { post("/team/resend", { userId: p.Id }); }
        });
    });
    VK.on("toggleRole", function () {
        var p = need(); if (!p) return;
        if (p.me) { VK.toast("Ask another admin to change your own role.", "warning"); return; }
        var toAdmin = !p.admin;
        confirmMessageBox({
            title: toAdmin ? "Make " + p.name + " an admin?" : "Make " + p.name + " a member?", type: "warning", icon: "arrow",
            confirmText: toAdmin ? "Make admin" : "Make member", cancelText: "Cancel", asHtml: true,
            text: "<p class='vk-mb-lead'>" + (toAdmin
                ? "Admins can add people, change roles and switch people off, like you."
                : esc(p.name) + " keeps using the apps but can no longer manage people.") + "</p>",
            onConfirm: function () { post("/team/role", { userId: p.Id, role: toAdmin ? "TenantAdmin" : "Member", name: p.name }); }
        });
    });
    VK.on("toggleActive", function () {
        var p = need(); if (!p) return;
        if (p.me) { VK.toast("You can't switch yourself off.", "warning"); return; }
        if (!p.active) { post("/team/active", { userId: p.Id, isActive: "true", name: p.name }); return; }
        confirmMessageBox({
            title: "Switch " + p.name + " off?", type: "error", icon: "warning", danger: true,
            confirmText: "Switch off", cancelText: "Cancel", asHtml: true,
            text: "<p class='vk-mb-lead'>They can't sign in until you switch them on again.</p>" +
                "<ul class='vk-mb-list'><li>Their files stay</li><li>If they are signed in now, they are signed out</li><li>Their license becomes free</li></ul>",
            onConfirm: function () { post("/team/active", { userId: p.Id, isActive: "false", name: p.name }); }
        });
    });

    // Export: the list as the person sees it (search, filters, visible columns)
    VK.on("exportGrid", function () {
        var a = api(); if (!a) return;
        var rows = a.getViewRows ? a.getViewRows() : a.getAllRows();
        var cols = [["name", "Name"], ["Email", "Email"], ["Department", "Department"], ["JobTitle", "Job title"], ["Role", "Role"],
            ["Status", "Status"], ["joinedText", "Joined"], ["lastText", "Last sign-in"]];
        function q(v) { v = v == null ? "" : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
        var lines = [cols.map(function (c) { return q(c[1]); }).join(",")].concat(rows.map(function (r) { return cols.map(function (c) { return q(r[c[0]]); }).join(","); }));
        var blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
        var link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "vaikunth-people.csv";
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(function () { URL.revokeObjectURL(link.href); }, 2000);
        VK.toast(rows.length + (rows.length === 1 ? " person" : " people") + " exported.");
    });
    VK.on("print", function () { window.print(); });

    // ---------- the windows: check before sending ----------
    function wireForms() {
        $("#inviteDialog").off("submit.vkteam").on("submit.vkteam", "form", check);
        $("#personDialog").off("submit.vkteam").on("submit.vkteam", "form", check);
    }
    function check(e) {
        var f = e.target;
        var name = f.querySelector('[name="displayName"]');
        var mail = f.querySelector('[name="email"]');
        if (name && !name.value.trim()) { e.preventDefault(); VK.toast("Type their name.", "warning"); name.focus(); return; }
        if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail.value.trim())) { e.preventDefault(); VK.toast("Check the work email address.", "warning"); mail.focus(); }
    }

    var listening = false;
    function init(options) {
        if (!options) {
            var json = el("teamCfg");
            try { options = json ? JSON.parse(json.textContent) : {}; } catch (e) { options = {}; }
        }
        for (var k in options) cfg[k] = options[k];
        if (!listening) {
            listening = true;
            document.addEventListener("vk:panel", function () { if (document.getElementById("teamCfg")) init(); });
        }
        $("#peopleGrid").on("table:select", function (e, row) { fill(row); });
        var g = api();
        if (g) g.setRowClassCallback(function (r) { return r.active ? (r.invitedState ? "vk-row-late" : "") : "vk-row-paused"; });
        var mailBtn = el("pEmail");
        if (mailBtn) mailBtn.addEventListener("click", function () {
            var p = current(); if (!p || !navigator.clipboard) return;
            navigator.clipboard.writeText(p.Email).then(function () { VK.toast("Copied " + p.Email + "."); }, function () { });
        });
        wireForms();
        if (g && cfg.selected && g.selectById(cfg.selected)) { /* the pane is filled by table:select */ }
        else fill(null);
    }

    return { init: init, fill: fill };
})(window.jQuery);
