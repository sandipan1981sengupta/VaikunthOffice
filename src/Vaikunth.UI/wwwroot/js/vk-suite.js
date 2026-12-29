/* Vaikunth Desk · what every editor shares: Share with people, Send for approval (with a bar at the top of the file),
   and the company brand kit. Windows: Views/Shared/_SuiteWindows.cshtml. Server: SuiteToolsController, BrandController. ES5. */
(function () {
    "use strict";
    var VK = window.VK, S = VK.suite = {}, people = null, picked = {}, appr = null;
    function $(id) { return document.getElementById(id); }
    var esc = S.esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
    function token() { var t = document.querySelector('input[name="__RequestVerificationToken"]'); return t ? t.value : ""; }
    S.token = token;
    S.post = function (url, body) {
        return fetch(url, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "Accept": "application/json", "X-Requested-With": "XMLHttpRequest", "RequestVerificationToken": token() }, body: JSON.stringify(body || {}) })
            .then(function (r) { if (!r.ok) throw new Error(r.status === 403 ? "You aren't allowed to do that." : "The server said " + r.status + "."); return r.json(); });
    };
    S.get = function (url) { return fetch(url, { credentials: "same-origin", headers: { "Accept": "application/json", "X-Requested-With": "XMLHttpRequest" } }).then(function (r) { if (!r.ok) throw new Error("The server said " + r.status + "."); return r.json(); }); };
    S.fail = function (e) { VK.toast((e && e.message) || "That didn't work. Try again.", "error"); };
    S.day = function (d) { var x = new Date(d); return isNaN(x) ? "" : x.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); };
    S.when = function (d) { var x = new Date(d); return isNaN(x) ? "" : x.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); };
    /** The other person must get what is on the screen now, so the file is saved first. */
    S.saveFirst = function () {
        if (!VK.getContent) return Promise.resolve(true);
        return Promise.resolve(VK.save(VK.getContent())).then(function (r) {
            // a file you may only read can't be saved, and sharing it on is the server's decision
            if (r && !r.ok && !VK.docId) throw new Error(r.error || "The file couldn't be saved."); return true;
        });
    };
    function loadPeople() { return people ? Promise.resolve(people) : S.get("/suite/people").then(function (p) { people = p; return p; }); }
    S.people = loadPeople;

    // ------------------------------------------------------------ share
    function drawPeople() {
        var q = ($("shareTo").value || "").trim().toLowerCase(), box = $("sharePeople"); if (!people) return;
        var list = people.filter(function (p) { return !q || (p.name + " " + p.email + " " + p.job).toLowerCase().indexOf(q) >= 0; });
        box.innerHTML = list.map(function (p) {
            return "<label class='vks-person" + (picked[p.id] ? " on" : "") + "'><input type='checkbox' value='" + p.id + "'" + (picked[p.id] ? " checked" : "") + "><span class='vk-avatar tone-" + p.tone + (p.photo ? " has-photo" : "") + "'>" + (p.photo ? "<img src='" + esc(p.photo) + "' alt=''>" : esc(p.initials)) + "</span><span><b>" + esc(p.name) + "</b><small>" + esc(p.job || p.email) + "</small></span><i class='fa fa-check' aria-hidden='true'></i></label>";
        }).join("") || "<p class='vks-none'>" + (people.length ? "Nobody by that name in your company." : "You're the only person in your company here. An admin can add people under People.") + "</p>";
    }
    if ($("sharePeople")) {
        $("shareTo").setAttribute("autocomplete", "off"); $("shareTo").addEventListener("input", drawPeople);
        $("sharePeople").addEventListener("change", function (e) { if (e.target.checked) picked[e.target.value] = 1; else delete picked[e.target.value]; e.target.closest("label").classList.toggle("on", e.target.checked); });
        VK.on("share", function () {
            picked = {}; $("shareTo").value = ""; $("shareNote").value = ""; $("sharePeople").innerHTML = "<p class='vks-none'><i class='fa fa-refresh fa-spin'></i> Finding people…</p>";
            $("shareDialog").showModal(); loadPeople().then(drawPeople).catch(S.fail);
        });
        VK.on("shareSend", function () {
            var ids = Object.keys(picked); if (!ids.length) { VK.toast("Tick at least one person.", "warning"); return; }
            var r = document.querySelector('input[name="shareRight"]:checked');
            S.saveFirst().then(function () { return S.post("/suite/share", { documentId: VK.docId, people: ids, canEdit: !!r && r.value === "edit", note: $("shareNote").value }); }).then(function (x) {
                if (!x.ok) { VK.toast(x.error, "error"); return; }
                VK.closeDialog($("shareDialog"));
                VK.toast("Shared with " + x.shared + (x.shared === 1 ? " person." : " people.") + (x.told ? " They have a message in their Inbox." : " It's in their Recent files."), "success");
            }).catch(S.fail);
        });
    }

    // ------------------------------------------------------------ approval
    VK.on("approvalSend", function () {
        var sd = $("shareDialog"), fd = $("fileDialog"); if (sd && sd.open) sd.close(); if (fd && fd.open) fd.close();
        $("apprNote").value = ""; var now = new Date(); $("apprDue").min = now.getFullYear() + "-" + ("0" + (now.getMonth() + 1)).slice(-2) + "-" + ("0" + now.getDate()).slice(-2); $("apprDue").value = ""; $("apprDue").dispatchEvent(new Event("change", { bubbles: true }));
        loadPeople().then(function (list) {
            $("apprTo").innerHTML = list.map(function (p) { return "<option value='" + p.id + "'>" + esc(p.name + (p.job ? " · " + p.job : p.admin ? " · Admin" : "")) + "</option>"; }).join("");
            $("approvalDialog").showModal();
            if (!list.length) VK.toast("You're the only person in your company here. An admin can add people under People.", "warning");
        }).catch(S.fail);
    });
    VK.on("approvalSendGo", function () {
        var to = $("apprTo").value; if (!to) { VK.toast("Pick who should approve it.", "warning"); return; }
        S.saveFirst().then(function () { return S.post("/approvals/send", { documentId: VK.docId, to: to, note: $("apprNote").value, due: $("apprDue").value || null }); }).then(function (r) {
            if (!r.ok) { VK.toast(r.error, "error"); return; }
            VK.closeDialog($("approvalDialog")); VK.toast("Sent for approval. You'll get a message with the answer.", "success"); S.approval();
        }).catch(S.fail);
    });
    var yes = true;
    VK.on("approvalYes", function () { ask(true); });
    VK.on("approvalNo", function () { ask(false); });
    function ask(y) {
        yes = y; $("apprAnswer").value = ""; $("apprAnsTitle").textContent = y ? "Approve this file" : "Ask for changes";
        $("apprAnsOk").textContent = y ? "Approve" : "Send back"; $("approvalAnswerDialog").showModal();
    }
    VK.on("approvalAnswerGo", function () {
        var note = $("apprAnswer").value.trim();
        if (!yes && note.length < 3) { VK.toast("Write what must change first.", "warning"); return; }
        S.post("/approvals/answer", { id: appr.id, approve: yes, note: note }).then(function (r) {
            if (!r.ok) { VK.toast(r.error, "error"); return; }
            VK.closeDialog($("approvalAnswerDialog")); VK.toast(yes ? "Approved. They have a message in their Inbox." : "Sent back. They have a message in their Inbox.", "success"); S.approval();
        }).catch(S.fail);
    });
    VK.on("approvalCancel", function () { S.post("/approvals/cancel", { id: appr.id }).then(function (r) { VK.toast(r.ok ? "Taken back." : "It was already answered.", r.ok ? "success" : "warning"); S.approval(); }).catch(S.fail); });
    VK.on("approvalHide", function () { var b = $("vksBar"); if (b) b.remove(); });
    /** The bar under the ribbon: who asked, who answers, and whether the file changed after it was approved. */
    S.approval = function () {
        if (!VK.docId || !$("approvalDialog")) return Promise.resolve();
        return S.get("/approvals/file/" + VK.docId).then(function (a) {
            appr = a; var b = $("vksBar"); if (b) b.remove();
            if (a.none) return;
            var cls = a.state, ic = "hourglass-half", text = "", btn = "";
            if (a.forMe) { text = "<b>" + esc(a.from) + "</b> asks you to approve this file" + (a.due ? " by <b>" + S.day(a.due) + "</b>" : "") + "." + (a.note ? " <q>" + esc(a.note) + "</q>" : ""); btn = "<button type='button' class='vks-b yes' data-cmd='approvalYes'><i class='fa fa-check'></i> Approve</button><button type='button' class='vks-b' data-cmd='approvalNo'>Ask for changes</button>"; }
            else if (a.state === "waiting") { text = "Waiting for <b>" + esc(a.to) + "</b> to approve" + (a.due ? " by " + S.day(a.due) : "") + "."; if (a.mine) btn = "<button type='button' class='vks-b' data-cmd='approvalCancel'>Take back</button>"; }
            else if (a.state === "approved" && a.changed) { cls = "changed"; ic = "exclamation-triangle"; text = "Changed after <b>" + esc(a.to) + "</b> approved it on " + S.day(a.done) + "."; btn = "<button type='button' class='vks-b' data-cmd='approvalSend'>Send again</button>"; }
            else if (a.state === "approved") { ic = "check-circle"; text = "Approved by <b>" + esc(a.to) + "</b> on " + S.day(a.done) + "." + (a.answer ? " <q>" + esc(a.answer) + "</q>" : ""); }
            else { ic = "undo"; text = "<b>" + esc(a.to) + "</b> asked for changes." + (a.answer ? " <q>" + esc(a.answer) + "</q>" : ""); if (a.mine) btn = "<button type='button' class='vks-b' data-cmd='approvalSend'>Send again</button>"; }
            b = document.createElement("div"); b.id = "vksBar"; b.className = "vks-bar s-" + cls; b.setAttribute("role", "status");
            b.innerHTML = "<i class='fa fa-" + ic + "' aria-hidden='true'></i><span>" + text + "</span>" + btn + "<button type='button' class='vks-x' data-cmd='approvalHide' aria-label='Hide this bar' title='Hide this bar'><i class='fa fa-times'></i></button>";
            var rb = document.querySelector(".vk-ribbon"); if (rb) rb.parentNode.insertBefore(b, rb.nextSibling);
        }).catch(function () { });
    };
    setTimeout(S.approval, 900);

    // ------------------------------------------------------------ brand kit
    var kit = null;
    S.brand = function () { return kit ? Promise.resolve(kit) : S.get("/brand/kit").then(function (k) { kit = k; return k; }); };
    VK.on("brandInsert", function () {
        S.brand().then(function (k) {
            if (!k.ready) { VK.toast("Your admin hasn't set the brand kit yet. It's under Brand on the home page.", "warning"); return; }
            if (VK.brandInsert) VK.brandInsert(k); else VK.toast("This app uses the brand kit on new files.");
        }).catch(S.fail);
    });
})();
