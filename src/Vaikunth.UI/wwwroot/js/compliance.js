/* Vaikunth Desk · Compliance (/compliance), the client admin's screen: sensitivity labels, retention rules and the
   removal review, eDiscovery cases (search, legal hold, export), the add-in store's settings and the audit log.
   Talks to ComplianceController. Own design and wording. ES5. */
window.VKComply = (function () {
    "use strict";
    var VK = window.VK, D = null, tab = "labels", hits = {}, auditItems = [], auditFilter = "";
    var APPS = { pages: ["Akshara Pages", "file-word-o", "#2B5797"], workbook: ["Hrishikesha Workbook", "file-excel-o", "#1E7145"], slides: ["Vishwaroopa Slides", "file-powerpoint-o", "#C2410C"],
        reader: ["Shashwat Reader", "file-pdf-o", "#B91C1C"], planner: ["Dhruva Planner", "tasks", "#6D28D9"], canvas: ["Ananta Canvas", "sitemap", "#171E3D"] };
    var APP_ENUM = { pages: "Pages", workbook: "Workbook", slides: "Slides", reader: "Reader", planner: "Planner", canvas: "Canvas" };
    var ACTIONS = {
        open: "Opened", download: "Downloaded", "download-blocked": "Download stopped", print: "Printed", "print-blocked": "Print stopped", "copy-blocked": "Copy stopped",
        "share-blocked": "Share stopped", label: "Label set", "label-lowered": "Label lowered", "delete": "Deleted", "delete-blocked": "Delete stopped",
        "retention-delete": "Removed by retention", hold: "Put on hold", "hold-release": "Hold lifted", "hold-people": "People on hold", search: "eDiscovery search",
        "case-new": "Case opened", "case-close": "Case closed", "case-open": "Case reopened", "case-delete": "Case deleted", "case-export": "Case exported",
        "policy-labels": "Labels changed", "policy-retention": "Retention changed", "policy-addins": "Add-ins changed", "addin-install": "Add-in installed", "addin-remove": "Add-in removed"
    };

    function el(id) { return document.getElementById(id); }
    function esc(t) { var d = document.createElement("div"); d.textContent = t == null ? "" : String(t); return d.innerHTML; }
    function token() { var t = document.querySelector('input[name="__RequestVerificationToken"]'); return t ? t.value : ""; }
    function api(url, body) {
        var o = body === undefined ? { headers: { Accept: "application/json" } }
            : { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", RequestVerificationToken: token() }, body: JSON.stringify(body) };
        return fetch(url, o).then(function (r) { return r.json().catch(function () { return { ok: false, error: "The server said " + r.status }; }); })
            .then(function (j) { if (j && j.ok === false) { VK.toast(j.error || "That didn't work.", "error"); throw new Error(j.error); } return j; });
    }
    function when(d) { if (!d) return ""; var x = new Date(d); return x.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); }
    function whenT(d) { var x = new Date(d); return x.toLocaleDateString(undefined, { day: "numeric", month: "short" }) + " " + x.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }); }
    function size(b) { return b < 1024 ? b + " B" : b < 1048576 ? (b / 1024).toFixed(1) + " KB" : (b / 1048576).toFixed(1) + " MB"; }
    function appKey(a) { return String(a).toLowerCase(); }
    function appIc(a) { var x = APPS[appKey(a)] || ["", "file-o", "#64748B"]; return "<i class='fa fa-" + x[1] + " vkc-appic' style='color:" + x[2] + "' title='" + esc(x[0]) + "'></i>"; }
    function labelOf(k) { return k && D ? D.labels.labels.filter(function (l) { return l.key === k; })[0] : null; }
    function chip(k) { var l = labelOf(k); return l ? "<span class='vkc-chip' style='--c:" + l.color + "'><i class='fa fa-tag'></i>" + esc(l.name) + "</span>" : "<span class='vkc-chip none'>No label</span>"; }
    function personName(id) { var p = (D.people || []).filter(function (x) { return x.id === id; })[0]; return p ? p.name : "Someone"; }

    // ---------------------------------------------------------------- loading and KPIs
    function load() {
        return api("/compliance/data").then(function (j) { D = j; if (!el("vkcBody")) return; kpis(); draw(); });   // the page may have been left meanwhile
    }
    function kpis() {
        var vals = el("vkcKpis") ? el("vkcKpis").querySelectorAll(".vk-kpi-val") : [];
        var subs = el("vkcKpis") ? el("vkcKpis").querySelectorAll(".vk-kpi-sub") : [];
        var labelled = D.files.filter(function (f) { return f.label; }).length;
        var store = D.catalog.filter(function (a) { return D.addins.blocked.indexOf(a.key) < 0; }).length + D.addins.custom.length;
        var v = [D.files.length, labelled, D.heldCount, D.due.length, store];
        for (var i = 0; i < vals.length; i++) vals[i].textContent = v[i];
        if (subs[1]) subs[1].textContent = D.files.length ? Math.round(labelled * 100 / D.files.length) + "% of files" : "no files yet";
        if (subs[3]) subs[3].textContent = D.due.filter(function (d) { return d.action === "review"; }).length + " waiting for your review";
    }
    function draw() {
        document.querySelectorAll("[data-vkc-tab]").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-vkc-tab") === tab); b.setAttribute("aria-selected", b.getAttribute("data-vkc-tab") === tab); });
        var body = el("vkcBody");
        body.innerHTML = ({ labels: labelsHtml, retention: retentionHtml, cases: casesHtml, addins: addinsHtml, audit: auditHtml })[tab]();
        if (tab === "audit") loadAudit();
    }

    // ---------------------------------------------------------------- labels
    function labelsHtml() {
        var p = D.labels, counts = {};
        D.files.forEach(function (f) { counts[f.label || ""] = (counts[f.label || ""] || 0) + 1; });
        var rows = p.labels.slice().sort(function (a, b) { return a.rank - b.rank; }).map(function (l, i) {
            var rules = [];
            if (l.marking) rules.push("<span><i class='fa fa-bookmark'></i>Marking “" + esc(l.marking) + "”</span>");
            if (l.watermark) rules.push("<span><i class='fa fa-tint'></i>Watermark</span>");
            if (l.blockDownload) rules.push("<span class='no'><i class='fa fa-download'></i>No download</span>");
            if (l.blockPrint) rules.push("<span class='no'><i class='fa fa-print'></i>No printing</span>");
            if (l.blockCopy) rules.push("<span class='no'><i class='fa fa-clone'></i>No copying</span>");
            if (l.blockShare) rules.push("<span class='no'><i class='fa fa-share-alt'></i>No sharing</span>");
            return "<div class='vkc-label' style='--c:" + l.color + "'><div class='vkc-label-h'><span class='vkc-rank'>" + (i + 1) + "</span><b>" + esc(l.name) + "</b>" +
                "<span class='vkc-fill'></span><small>" + (counts[l.key] || 0) + " file" + ((counts[l.key] || 0) === 1 ? "" : "s") + "</small>" +
                "<button type='button' class='vkc-ib' data-vkc='labelEdit' data-i='" + p.labels.indexOf(l) + "' title='Change'><i class='fa fa-pencil'></i></button>" +
                "<button type='button' class='vkc-ib' data-vkc='labelUp' data-i='" + p.labels.indexOf(l) + "' title='More sensitive'><i class='fa fa-arrow-down'></i></button>" +
                "<button type='button' class='vkc-ib danger' data-vkc='labelDel' data-i='" + p.labels.indexOf(l) + "' title='Remove'><i class='fa fa-trash-o'></i></button></div>" +
                "<p>" + esc(l.description) + "</p>" + (p.defaultKey === l.key ? "<div class='vkc-def'><span class='vkc-pill'><i class='fa fa-star'></i> Given to new files</span></div>" : "") + "<div class='vkc-rules'>" + (rules.join("") || "<span><i class='fa fa-check'></i>No limits</span>") + "</div></div>";
        }).join("");
        return "<div class='vkc-intro'><div><h3>Sensitivity labels</h3><p>People put a label on each file. The label shows on the file and its rules follow it: a marking strip, a watermark, and what can't be done with it. Labels are listed from least to most sensitive.</p></div>" +
            "<button type='button' class='vk-btn vk-btn-grad' data-vkc='labelAdd'><i class='fa fa-plus'></i> New label</button></div>" +
            "<div class='vkc-labels'>" + rows + "</div>" +
            "<div class='vkc-opts'><label><input type='checkbox' id='vkcMand'" + (p.mandatory ? " checked" : "") + "> Every file must have a label <small>People are asked to pick one when a file has none.</small></label>" +
            "<label><input type='checkbox' id='vkcJust'" + (p.justifyDowngrade ? " checked" : "") + "> Ask why when someone lowers a label <small>The reason goes in the audit log.</small></label>" +
            "<label class='vkc-sel'>Label for new files <select id='vkcDef'><option value=''>None</option>" + p.labels.map(function (l) { return "<option value='" + esc(l.key) + "'" + (p.defaultKey === l.key ? " selected" : "") + ">" + esc(l.name) + "</option>"; }).join("") + "</select></label></div>" +
            "<div class='vkc-foot'><span class='vkc-note'><i class='fa fa-info-circle'></i> " + (counts[""] || 0) + " file(s) have no label yet. Labels work inside Vaikunth Desk; they are not Microsoft Purview labels.</span><button type='button' class='vk-btn vk-btn-grad' data-vkc='labelsSave'><i class='fa fa-check'></i> Save labels</button></div>";
    }
    function labelForm(l) {
        var flags = [["watermark", "Watermark on the page", "tint"], ["blockDownload", "Stop downloads", "download"], ["blockPrint", "Stop printing", "print"], ["blockCopy", "Stop copying text out", "clone"], ["blockShare", "Stop sharing", "share-alt"]];
        return "<div class='vkc-form'><label>Name<input id='lfName' maxlength='40' value='" + esc(l.name) + "'></label>" +
            "<label>Colour<input id='lfColor' type='color' value='" + esc(l.color) + "'></label>" +
            "<label class='wide'>What it's for<textarea id='lfDesc' rows='2' maxlength='300'>" + esc(l.description) + "</textarea></label>" +
            "<label class='wide'>Marking strip text <small>(empty = no strip)</small><input id='lfMark' maxlength='80' value='" + esc(l.marking) + "' placeholder='CONFIDENTIAL'></label>" +
            "<div class='wide vkc-flags'>" + flags.map(function (f) { return "<label><input type='checkbox' data-flag='" + f[0] + "'" + (l[f[0]] ? " checked" : "") + "><i class='fa fa-" + f[2] + "'></i> " + f[1] + "</label>"; }).join("") + "</div></div>";
    }
    function editLabel(i) {
        var l = i == null ? { key: "", name: "", color: "#7C3AED", description: "", marking: "", rank: D.labels.labels.length } : JSON.parse(JSON.stringify(D.labels.labels[i]));
        modal(i == null ? "New label" : "Change label", "tag", labelForm(l), "Keep", function (box) {
            l.name = box.querySelector("#lfName").value.trim(); if (!l.name) { VK.toast("Type a name."); return false; }
            l.color = box.querySelector("#lfColor").value; l.description = box.querySelector("#lfDesc").value; l.marking = box.querySelector("#lfMark").value.trim();
            box.querySelectorAll("[data-flag]").forEach(function (c) { l[c.getAttribute("data-flag")] = c.checked; });
            if (i == null) D.labels.labels.push(l); else D.labels.labels[i] = l;
            draw(); VK.toast("Press Save labels to keep the change.");
        });
    }
    function saveLabels() {
        var p = D.labels;
        p.mandatory = el("vkcMand").checked; p.justifyDowngrade = el("vkcJust").checked; p.defaultKey = el("vkcDef").value || null;
        p.labels.sort(function (a, b) { return a.rank - b.rank; }).forEach(function (l, i) { l.rank = i; });
        api("/compliance/labels", p).then(function (j) { D.labels = j.labels; draw(); kpis(); VK.toast("Labels saved. They apply the next time a file is opened.", "success"); });
    }

    // ---------------------------------------------------------------- retention
    function ruleText(r) {
        var what = (r.app ? (APPS[appKey(r.app)] || [r.app])[0] : "All files") + (r.labelKey ? " labelled " + ((labelOf(r.labelKey) || {}).name || r.labelKey) : "");
        var yrs = r.keepDays % 365 === 0 ? (r.keepDays / 365) + " year" + (r.keepDays === 365 ? "" : "s") : r.keepDays + " days";
        var after = r.basis === "created" ? "made" : "last changed";
        return { what: what, how: r.action === "keep" ? "Kept for " + yrs + " after they were " + after + ". Nobody can delete them before." :
            r.action === "review" ? "After " + yrs + " from when they were " + after + ", listed below for you to remove." : "Removed by themselves " + yrs + " after they were " + after + "." };
    }
    function retentionHtml() {
        var rules = D.retention.rules.map(function (r, i) {
            var t = ruleText(r);
            return "<div class='vkc-rule" + (r.enabled ? "" : " off") + "'><span class='vkc-rule-ic " + r.action + "'><i class='fa fa-" + (r.action === "keep" ? "lock" : r.action === "review" ? "eye" : "trash-o") + "'></i></span>" +
                "<div><b>" + esc(r.name) + "</b><small>" + esc(t.what) + " · " + esc(t.how) + "</small></div><span class='vkc-fill'></span>" +
                "<label class='vkc-switch' title='On or off'><input type='checkbox' data-vkc='ruleOn' data-i='" + i + "'" + (r.enabled ? " checked" : "") + "><span></span></label>" +
                "<button type='button' class='vkc-ib' data-vkc='ruleEdit' data-i='" + i + "'><i class='fa fa-pencil'></i></button><button type='button' class='vkc-ib danger' data-vkc='ruleDel' data-i='" + i + "'><i class='fa fa-trash-o'></i></button></div>";
        }).join("") || "<div class='vkc-empty'><i class='fa fa-clock-o'></i><b>No retention rules yet</b><span>Files stay until people delete them. Add a rule to keep records for a set time, or to clear out old files.</span></div>";
        var due = D.due.map(function (d) {
            return "<tr><td><input type='checkbox' class='vkc-dueck' value='" + d.documentId + "'" + (d.held ? " disabled" : "") + "></td><td>" + appIc(d.app) + " " + esc(d.title) + "</td><td>" + esc(d.ownerName) + "</td><td>" + when(d.modifiedUtc) + "</td><td>" + esc(d.rule) + "</td><td>" +
                (d.held ? "<span class='vkc-pill warn'><i class='fa fa-lock'></i> On hold</span>" : d.action === "delete" ? "<span class='vkc-pill'>Goes within the hour</span>" : "<span class='vkc-pill'>Waiting for you</span>") + "</td></tr>";
        }).join("");
        return "<div class='vkc-intro'><div><h3>Retention</h3><p>Keep records for as long as the law or your company needs, and clear out old files. A file on legal hold is never removed. Removed files are kept on the server, out of everyone's lists.</p></div>" +
            "<button type='button' class='vk-btn vk-btn-grad' data-vkc='ruleAdd'><i class='fa fa-plus'></i> New rule</button></div>" +
            "<div class='vkc-presets'><span>Quick start:</span><button type='button' data-vkc='preset' data-p='gst'>Keep accounts 8 years (GST)</button><button type='button' data-vkc='preset' data-p='hr'>Keep HR files 3 years</button><button type='button' data-vkc='preset' data-p='old'>Review files untouched for 2 years</button></div>" +
            "<div class='vkc-rules-list'>" + rules + "</div>" +
            "<div class='vkc-foot'><span class='vkc-note'><i class='fa fa-info-circle'></i> Rules are checked every hour. “Keep” wins over removal.</span><button type='button' class='vk-btn vk-btn-grad' data-vkc='rulesSave'><i class='fa fa-check'></i> Save rules</button></div>" +
            "<h3 class='vkc-h'>Due for removal <small>" + D.due.length + "</small></h3>" +
            (due ? "<div class='vkc-tablewrap'><table class='vkc-table'><thead><tr><th><input type='checkbox' id='vkcDueAll'></th><th>File</th><th>Made by</th><th>Last changed</th><th>Rule</th><th></th></tr></thead><tbody>" + due + "</tbody></table></div>" +
                "<div class='vkc-foot'><span></span><button type='button' class='vk-btn vk-btn-light vkc-danger' data-vkc='dispose'><i class='fa fa-trash-o'></i> Remove the ones I picked</button></div>"
                : "<div class='vkc-empty small'><i class='fa fa-check-circle'></i><span>Nothing is due.</span></div>");
    }
    function ruleForm(r) {
        return "<div class='vkc-form'><label class='wide'>Name<input id='rfName' maxlength='80' value='" + esc(r.name) + "' placeholder='Keep invoices 8 years'></label>" +
            "<label>Which app<select id='rfApp'><option value=''>All apps</option>" + Object.keys(APPS).map(function (k) { return "<option value='" + APP_ENUM[k] + "'" + (r.app && appKey(r.app) === k ? " selected" : "") + ">" + APPS[k][0] + "</option>"; }).join("") + "</select></label>" +
            "<label>Which label<select id='rfLabel'><option value=''>Any label</option>" + D.labels.labels.map(function (l) { return "<option value='" + esc(l.key) + "'" + (r.labelKey === l.key ? " selected" : "") + ">" + esc(l.name) + "</option>"; }).join("") + "</select></label>" +
            "<label>What happens<select id='rfAction'><option value='keep'" + (r.action === "keep" ? " selected" : "") + ">Keep: nobody can delete it before</option><option value='review'" + (r.action === "review" ? " selected" : "") + ">Review: list it for me to remove after</option><option value='delete'" + (r.action === "delete" ? " selected" : "") + ">Remove by itself after</option></select></label>" +
            "<label>For<span class='vkc-days'><input id='rfNum' type='number' min='1' value='" + (r.keepDays % 365 === 0 ? r.keepDays / 365 : r.keepDays) + "'><select id='rfUnit'><option value='365'" + (r.keepDays % 365 === 0 ? " selected" : "") + ">years</option><option value='1'" + (r.keepDays % 365 ? " selected" : "") + ">days</option></select></span></label>" +
            "<label>Counted from<select id='rfBasis'><option value='modified'" + (r.basis !== "created" ? " selected" : "") + ">When it was last changed</option><option value='created'" + (r.basis === "created" ? " selected" : "") + ">When it was made</option></select></label></div>";
    }
    function editRule(i, preset) {
        var r = i == null ? (preset || { name: "", app: null, labelKey: null, keepDays: 365, action: "keep", basis: "modified", enabled: true }) : JSON.parse(JSON.stringify(D.retention.rules[i]));
        modal(i == null ? "New retention rule" : "Change rule", "clock-o", ruleForm(r), "Keep", function (box) {
            r.name = box.querySelector("#rfName").value.trim(); if (!r.name) { VK.toast("Type a name."); return false; }
            r.app = box.querySelector("#rfApp").value || null; r.labelKey = box.querySelector("#rfLabel").value || null; r.action = box.querySelector("#rfAction").value;
            r.keepDays = Math.max(1, Math.round(+box.querySelector("#rfNum").value || 1) * +box.querySelector("#rfUnit").value); r.basis = box.querySelector("#rfBasis").value;
            if (i == null) D.retention.rules.push(r); else D.retention.rules[i] = r;
            draw(); VK.toast("Press Save rules to keep the change.");
        });
    }
    function saveRules() {
        api("/compliance/retention", D.retention).then(function (j) { D.retention = j.retention; D.due = j.due; draw(); kpis(); VK.toast("Retention rules saved.", "success"); });
    }

    // ---------------------------------------------------------------- eDiscovery cases
    function casesHtml() {
        var list = D.cases.map(function (c) {
            var open = c.status === "open", h = hits[c.id];
            var q = c.query || {};
            var res = h ? (h.length ? "<div class='vkc-tablewrap'><table class='vkc-table'><thead><tr><th><input type='checkbox' class='vkc-hitall' data-c='" + c.id + "'></th><th>File</th><th>Made by</th><th>Changed</th><th>Label</th><th>Found</th></tr></thead><tbody>" +
                h.map(function (x) {
                    return "<tr><td><input type='checkbox' class='vkc-hit' data-c='" + c.id + "' value='" + x.documentId + "'></td><td>" + appIc(x.app) + " <b>" + esc(x.title) + "</b>" + (x.held ? " <span class='vkc-pill warn'><i class='fa fa-lock'></i> Held</span>" : "") +
                        (x.snippet ? "<div class='vkc-snip'>" + mark(x.snippet, q.words) + "</div>" : "") + "</td><td>" + esc(x.ownerName) + "</td><td>" + when(x.modifiedUtc) + "</td><td>" + chip(x.labelKey) + "</td><td>" + (x.hits || "–") + "</td></tr>";
                }).join("") + "</tbody></table></div>" : "<div class='vkc-empty small'><i class='fa fa-search'></i><span>Nothing matches.</span></div>") : "";
            var people = (c.custodians || []).map(personName);
            return "<div class='vkc-case" + (open ? "" : " closed") + "' data-case='" + c.id + "'><div class='vkc-case-h'><span class='vkc-case-ic'><i class='fa fa-briefcase'></i></span><div><b>" + esc(c.name) + "</b><small>" +
                (open ? "Open" : "Closed") + " · made " + when(c.createdUtc) + " by " + esc(c.createdBy) + (c.held.length ? " · " + c.held.length + " file(s) held" : "") + (people.length ? " · people on hold: " + esc(people.join(", ")) : "") + "</small></div><span class='vkc-fill'></span>" +
                (open ? "" : "<button type='button' class='vk-btn vk-btn-light' data-vkc='caseAct' data-a='reopen' data-c='" + c.id + "'>Reopen</button>") +
                "<a class='vk-btn vk-btn-light' href='/compliance/cases/" + c.id + "/export'><i class='fa fa-file-archive-o'></i> Export</a>" +
                "<button type='button' class='vkc-ib' data-vkc='caseMenu' data-c='" + c.id + "' title='More'><i class='fa fa-ellipsis-h'></i></button></div>" +
                (c.description ? "<p class='vkc-case-d'>" + esc(c.description) + "</p>" : "") +
                (open ? "<div class='vkc-search'><input class='vkc-q' data-c='" + c.id + "' value='" + esc(q.words || "") + "' placeholder='Words to find: \"exact phrase\", budget OR invoice, -draft'>" +
                    "<select class='vkc-qapp' data-c='" + c.id + "'><option value=''>All apps</option>" + Object.keys(APPS).map(function (k) { return "<option value='" + APP_ENUM[k] + "'" + ((q.apps || []).map(appKey).indexOf(k) >= 0 ? " selected" : "") + ">" + APPS[k][0] + "</option>"; }).join("") + "</select>" +
                    "<select class='vkc-qwho' data-c='" + c.id + "'><option value=''>Anyone</option>" + D.people.map(function (p) { return "<option value='" + p.id + "'" + ((q.people || []).indexOf(p.id) >= 0 ? " selected" : "") + ">" + esc(p.name) + "</option>"; }).join("") + "</select>" +
                    "<input type='date' class='vkc-qfrom' data-c='" + c.id + "' value='" + (q.from ? String(q.from).slice(0, 10) : "") + "' title='Changed from'><input type='date' class='vkc-qto' data-c='" + c.id + "' value='" + (q.to ? String(q.to).slice(0, 10) : "") + "' title='Changed until'>" +
                    "<button type='button' class='vk-btn vk-btn-grad' data-vkc='caseSearch' data-c='" + c.id + "'>Search</button></div>" +
                    (h && h.length ? "<div class='vkc-case-acts'><button type='button' class='vk-btn vk-btn-light' data-vkc='caseHold' data-c='" + c.id + "' data-sel='1'><i class='fa fa-lock'></i> Hold the ones I picked</button>" +
                        "<button type='button' class='vk-btn vk-btn-light' data-vkc='caseHold' data-c='" + c.id + "'><i class='fa fa-lock'></i> Hold all " + h.length + "</button>" +
                        "<button type='button' class='vk-btn vk-btn-light' data-vkc='caseRelease' data-c='" + c.id + "' data-sel='1'><i class='fa fa-unlock'></i> Release the ones I picked</button></div>" : "") : "") + res + "</div>";
        }).join("") || "<div class='vkc-empty'><i class='fa fa-briefcase'></i><b>No cases yet</b><span>A case finds files across everyone in the company, holds them so they can't be deleted, and exports them with a manifest and the audit trail.</span></div>";
        return "<div class='vkc-intro'><div><h3>eDiscovery and legal holds</h3><p>Search every file in the company by words, people, app and date. Put what you find, or everything a person has, on hold. Export a zip for lawyers or auditors with SHA-256 hashes and the audit trail.</p></div>" +
            "<button type='button' class='vk-btn vk-btn-grad' data-vkc='caseNew'><i class='fa fa-plus'></i> New case</button></div>" + list;
    }
    function mark(snip, words) {
        var out = esc(snip);
        (String(words || "").match(/"[^"]+"|\S+/g) || []).forEach(function (w) {
            if (w === "OR" || w.charAt(0) === "-") return; w = w.replace(/"/g, "");
            if (w.length < 2) return;
            out = out.replace(new RegExp("(" + esc(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "gi"), "<mark>$1</mark>");
        });
        return out;
    }
    function caseById(id) { return D.cases.filter(function (c) { return c.id === id; })[0]; }
    function queryOf(id) {
        var g = function (cls) { return document.querySelector("." + cls + "[data-c='" + id + "']"); };
        var q = { words: g("vkc-q").value, apps: g("vkc-qapp").value ? [g("vkc-qapp").value] : [], people: g("vkc-qwho").value ? [g("vkc-qwho").value] : [] };
        if (g("vkc-qfrom").value) q.from = g("vkc-qfrom").value; if (g("vkc-qto").value) q.to = g("vkc-qto").value;
        return q;
    }
    function search(id) {
        var c = caseById(id); c.query = queryOf(id);
        api("/compliance/cases", c).then(function () { return api("/compliance/cases/" + id + "/search", c.query); })
            .then(function (j) { hits[id] = j.hits; draw(); });
    }
    function picked(id) { return [].slice.call(document.querySelectorAll(".vkc-hit[data-c='" + id + "']:checked")).map(function (x) { return x.value; }); }
    function caseAct(id, action, ids) {
        return api("/compliance/cases/" + id + "/action", { action: action, ids: ids || null }).then(function (j) {
            D.cases = j.cases; return load();
        }).then(function () { if (hits[id]) search(id); });
    }
    function newCase() {
        modal("New eDiscovery case", "briefcase", "<div class='vkc-form'><label class='wide'>Case name<input id='cfName' maxlength='120' placeholder='Supplier dispute 2026'></label><label class='wide'>Notes<textarea id='cfDesc' rows='3' maxlength='1000' placeholder='Who asked, what it is about'></textarea></label></div>", "Open case", function (box) {
            var n = box.querySelector("#cfName").value.trim(); if (!n) { VK.toast("Type a name."); return false; }
            api("/compliance/cases", { name: n, description: box.querySelector("#cfDesc").value }).then(function (j) { tab = "cases"; return load(); });
        });
    }
    function caseMenu(id, btn) {
        var c = caseById(id), open = c.status === "open";
        menu(btn, [
            ["users", "People on hold…", function () { custodians(id); }],
            open ? ["unlock", "Close case (lift every hold)", function () { confirmBox("Close “" + c.name + "”?", "Its holds are lifted, so held files can be deleted again.", "Close case", function () { caseAct(id, "close"); }); }] : ["refresh", "Reopen", function () { caseAct(id, "reopen"); }],
            ["trash-o", "Delete case", function () { confirmBox("Delete “" + c.name + "”?", "The case and its search go. Files are not touched.", "Delete", function () { caseAct(id, "delete"); }); }]
        ]);
    }
    function custodians(id) {
        var c = caseById(id);
        modal("People on hold", "users", "<p class='vkc-note'>Every file these people made, now and later, is held while the case is open.</p><div class='vkc-people'>" +
            D.people.map(function (p) { return "<label><input type='checkbox' value='" + p.id + "'" + ((c.custodians || []).indexOf(p.id) >= 0 ? " checked" : "") + "><b>" + esc(p.name) + "</b><small>" + esc(p.email) + "</small></label>"; }).join("") + "</div>", "Save", function (box) {
            caseAct(id, "custodians", [].slice.call(box.querySelectorAll("input:checked")).map(function (x) { return x.value; }));
        });
    }

    // ---------------------------------------------------------------- add-ins
    function addinsHtml() {
        var p = D.addins;
        var card = function (a, custom, i) {
            var off = !custom && p.blocked.indexOf(a.key) >= 0, dep = p.deployed.indexOf(a.key) >= 0;
            return "<div class='vkc-addin" + (off ? " off" : "") + "'><span class='vkc-addin-ic' style='background:" + esc(a.color) + "'><i class='fa fa-" + esc(a.icon) + "'></i></span><div><b>" + esc(a.name) + "</b><small>" + esc(a.category) + " · " + esc(a.maker) + "</small><p>" + esc(a.description) + "</p>" +
                "<div class='vkc-addin-acts'>" + (custom ? "<button type='button' class='vkc-ib' data-vkc='addinEdit' data-i='" + i + "'><i class='fa fa-pencil'></i></button><button type='button' class='vkc-ib danger' data-vkc='addinDel' data-i='" + i + "'><i class='fa fa-trash-o'></i></button>"
                    : "<label><input type='checkbox' data-vkc='addinOn' data-k='" + a.key + "'" + (off ? "" : " checked") + "> In the store</label>") +
                "<label><input type='checkbox' data-vkc='addinDep' data-k='" + a.key + "'" + (dep ? " checked" : "") + (off ? " disabled" : "") + "> For everyone</label></div></div></div>";
        };
        return "<div class='vkc-intro'><div><h3>Add-ins</h3><p>Add-ins are small tools that open beside a file. They run in a locked box: they can read the words people pick and put text in, nothing else. Choose what's in your store, give some to everyone, and add your company's own.</p></div>" +
            "<button type='button' class='vk-btn vk-btn-grad' data-vkc='addinAdd'><i class='fa fa-plus'></i> Company add-in</button></div>" +
            "<div class='vkc-opts'><label><input type='checkbox' id='vkcAllow'" + (p.allowUserInstall ? " checked" : "") + "> People may install add-ins from the store themselves</label></div>" +
            "<h3 class='vkc-h'>Built in</h3><div class='vkc-addins'>" + D.catalog.map(function (a) { return card(a, false); }).join("") + "</div>" +
            "<h3 class='vkc-h'>Your company's own <small>" + p.custom.length + "</small></h3>" +
            (p.custom.length ? "<div class='vkc-addins'>" + p.custom.map(function (a, i) { return card(a, true, i); }).join("") + "</div>" : "<div class='vkc-empty small'><i class='fa fa-code'></i><span>Any https page can be an add-in. It talks to the file with window.parent.postMessage; see the built-in ones for the messages.</span></div>") +
            "<div class='vkc-foot'><span></span><button type='button' class='vk-btn vk-btn-grad' data-vkc='addinsSave'><i class='fa fa-check'></i> Save add-ins</button></div>";
    }
    function editAddin(i) {
        var a = i == null ? { key: "", name: "", description: "", icon: "puzzle-piece", color: "#4F46E5", url: "https://", apps: ["pages", "workbook", "slides"], category: "Productivity", maker: "" } : JSON.parse(JSON.stringify(D.addins.custom[i]));
        modal(i == null ? "Company add-in" : "Change add-in", "puzzle-piece", "<div class='vkc-form'><label>Name<input id='afName' maxlength='60' value='" + esc(a.name) + "'></label><label>Made by<input id='afMaker' maxlength='60' value='" + esc(a.maker) + "' placeholder='Your company'></label>" +
            "<label class='wide'>Address (https)<input id='afUrl' value='" + esc(a.url) + "'></label><label class='wide'>What it does<textarea id='afDesc' rows='2' maxlength='300'>" + esc(a.description) + "</textarea></label>" +
            "<label>Icon name <small>(Font Awesome 4)</small><input id='afIcon' value='" + esc(a.icon) + "'></label><label>Colour<input id='afColor' type='color' value='" + esc(a.color) + "'></label>" +
            "<div class='wide vkc-flags'>" + ["pages", "workbook", "slides"].map(function (k) { return "<label><input type='checkbox' data-app='" + k + "'" + (a.apps.indexOf(k) >= 0 ? " checked" : "") + "> " + APPS[k][0] + "</label>"; }).join("") + "</div></div>", "Keep", function (box) {
            a.name = box.querySelector("#afName").value.trim(); a.url = box.querySelector("#afUrl").value.trim();
            if (!a.name || !/^https:\/\/./.test(a.url)) { VK.toast("Type a name and an https address."); return false; }
            a.maker = box.querySelector("#afMaker").value; a.description = box.querySelector("#afDesc").value; a.icon = box.querySelector("#afIcon").value.trim(); a.color = box.querySelector("#afColor").value;
            a.apps = [].slice.call(box.querySelectorAll("[data-app]:checked")).map(function (x) { return x.getAttribute("data-app"); });
            if (i == null) D.addins.custom.push(a); else D.addins.custom[i] = a;
            draw(); VK.toast("Press Save add-ins to keep the change.");
        });
    }
    function saveAddins() {
        D.addins.allowUserInstall = el("vkcAllow").checked;
        api("/compliance/addins", D.addins).then(function (j) { D.addins = j.addins; draw(); kpis(); VK.toast("Add-in settings saved.", "success"); });
    }

    // ---------------------------------------------------------------- audit
    function auditHtml() {
        var opts = Object.keys(ACTIONS).map(function (k) { return "<option value='" + k + "'" + (k === auditFilter ? " selected" : "") + ">" + ACTIONS[k] + "</option>"; }).join("");
        return "<div class='vkc-intro'><div><h3>Audit log</h3><p>Who opened, downloaded, printed, labelled, held or deleted which file, and every change made on this screen. Newest first.</p></div>" +
            "<div class='vkc-auditbar'><select id='vkcAuditAct'><option value=''>Everything</option>" + opts + "</select><input id='vkcAuditFind' placeholder='Find a person or file'></div></div>" +
            "<div id='vkcAudit'><div class='vkc-loading'><i class='fa fa-refresh fa-spin'></i> Loading…</div></div>";
    }
    function loadAudit() {
        api("/compliance/audit?take=1000" + (auditFilter ? "&kind=" + encodeURIComponent(auditFilter) : "")).then(function (j) { auditItems = j.items; drawAudit(); });
    }
    function drawAudit() {
        var box = el("vkcAudit"); if (!box) return;
        var f = (el("vkcAuditFind") && el("vkcAuditFind").value || "").toLowerCase();
        var rows = auditItems.filter(function (a) { return !f || (a.userName + " " + a.docTitle + " " + a.detail).toLowerCase().indexOf(f) >= 0; });
        box.innerHTML = rows.length ? "<div class='vkc-tablewrap'><table class='vkc-table'><thead><tr><th>When</th><th>Who</th><th>What</th><th>File</th><th>Details</th></tr></thead><tbody>" + rows.slice(0, 600).map(function (a) {
            var bad = /blocked|lowered|delete/.test(a.action);
            return "<tr><td class='nowrap'>" + whenT(a.utc) + "</td><td>" + esc(a.userName) + "</td><td><span class='vkc-act" + (bad ? " bad" : "") + "'>" + esc(ACTIONS[a.action] || a.action) + "</span></td><td>" + esc(a.docTitle) + "</td><td class='vkc-det'>" + esc(a.detail) + "</td></tr>";
        }).join("") + "</tbody></table></div>" : "<div class='vkc-empty small'><i class='fa fa-list-alt'></i><span>Nothing logged yet.</span></div>";
    }
    function auditCsv() {
        api("/compliance/audit?take=5000").then(function (j) {
            var q = function (s) { return '"' + String(s == null ? "" : s).replace(/"/g, '""') + '"'; };
            var csv = "When,Who,What,File,Details\r\n" + j.items.map(function (a) { return [q(new Date(a.utc).toISOString()), q(a.userName), q(ACTIONS[a.action] || a.action), q(a.docTitle), q(a.detail)].join(","); }).join("\r\n");
            VK.download(new Blob(["﻿" + csv], { type: "text/csv" }), "Audit log " + new Date().toISOString().slice(0, 10) + ".csv");
        });
    }

    // ---------------------------------------------------------------- small windows
    // the same split glass window as every other window in the suite (vk-dialog vk-split)
    var SUBS = {
        "tag": "A label tells people how carefully to handle a file, and can turn off downloads, printing and copying.",
        "clock-o": "How long files are kept, and what happens when that time is up.",
        "briefcase": "Search files for a legal or HR matter, hold them, and export them with a record of who did what.",
        "users": "Files these people make stay on hold while the case is open.",
        "puzzle-piece": "A tool your company runs on its own https address. It opens beside the file in a safe frame.",
        "question-circle": "Please check before you go on."
    };
    function modal(title, icon, html, okText, onOk) {
        var d = document.createElement("dialog");
        d.className = "vk-dialog vk-split vkc-dialog";
        d.style.width = "min(calc(620px + 232px), calc(100vw - 32px))";
        d.innerHTML = "<span class='vk-dlg-orb vk-dlg-orb1' aria-hidden='true'></span><span class='vk-dlg-orb vk-dlg-orb2' aria-hidden='true'></span><span class='vk-dlg-orb vk-dlg-orb3' aria-hidden='true'></span>" +
            "<form method='dialog' class='vk-dialog-inner'>" +
            "<aside class='vk-dlg-side' aria-hidden='true'><span class='vk-dlg-side-ic'><img src='/_content/Vaikunth.UI/images/vaikunth-logo.svg' alt=''></span><small class='vk-dlg-side-eb'>Compliance</small><b class='vk-dlg-side-name'>Vaikunth Desk</b>" +
            "<i class='vk-dlg-side-mark fa fa-" + icon + "'></i><span class='vk-dlg-side-tip'><i class='fa fa-keyboard-o'></i> <kbd>Esc</kbd> closes. Drag the title to move the window.</span></aside>" +
            "<div class='vk-dlg-main'><div class='vk-dialog-head'><span class='vk-dialog-ic'><i class='fa fa-" + icon + "'></i></span>" +
            "<div class='vk-dialog-titles'><h3>" + esc(title) + "</h3>" + (SUBS[icon] ? "<p class='vk-dialog-sub'>" + esc(SUBS[icon]) + "</p>" : "") + "</div>" +
            "<button type='button' class='vk-dialog-x' data-x aria-label='Close' title='Close (Esc)'><i class='fa fa-times'></i></button></div>" +
            "<div class='vk-dialog-body vkc-modal-b'>" + html + "</div>" +
            "<div class='vk-dialog-foot'><span class='vk-dialog-hint'><kbd>Esc</kbd> closes</span><button type='button' class='vk-btn vk-btn-light' data-x>Cancel</button>" +
            "<button type='button' class='vk-btn vk-btn-primary' data-ok><i class='fa fa-check'></i> " + esc(okText) + "</button></div></div></form>";
        [].forEach.call(d.querySelectorAll(".vkc-form > label"), function (l) { if (!l.querySelector("input[type=checkbox]")) l.classList.add("vk-field"); });
        document.body.appendChild(d);
        var close = function () { if (d.open) d.close(); d.remove(); };
        d.addEventListener("close", function () { if (d.parentNode) d.remove(); });
        d.addEventListener("click", function (e) {
            if (e.target.closest("[data-x]")) { e.preventDefault(); close(); }
            else if (e.target.closest("[data-ok]")) { e.preventDefault(); if (onOk(d) !== false) close(); }
        });
        d.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); var ok = d.querySelector("[data-ok]"); if (ok) ok.click(); } });
        d.showModal();
        var f = d.querySelector(".vk-dialog-body input:not([type=hidden]),.vk-dialog-body select,.vk-dialog-body textarea"); if (f) f.focus();
        return d;
    }
    function confirmBox(title, text, okText, fn) { modal(title, "question-circle", "<p class='vkc-note'>" + esc(text) + "</p>", okText, function () { fn(); }); }
    function menu(btn, items) {
        var old = document.querySelector(".vkc-menu"); if (old) old.remove();
        var m = document.createElement("div"); m.className = "vkc-menu vk-glass-card";
        m.innerHTML = items.map(function (x, i) { return "<button type='button' data-i='" + i + "'><i class='fa fa-" + x[0] + " fa-fw'></i> " + esc(x[1]) + "</button>"; }).join("");
        document.body.appendChild(m);
        var r = btn.getBoundingClientRect(); m.style.top = (r.bottom + 6) + "px"; m.style.left = Math.max(8, r.right - m.offsetWidth) + "px";
        setTimeout(function () {
            var off = function (e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener("mousedown", off); } };
            document.addEventListener("mousedown", off);
        }, 0);
        m.addEventListener("click", function (e) { var b = e.target.closest("[data-i]"); if (!b) return; m.remove(); items[+b.getAttribute("data-i")][2](); });
    }

    // ---------------------------------------------------------------- events
    var PRESETS = {
        gst: { name: "Keep accounts 8 years (GST)", app: "Workbook", labelKey: null, keepDays: 8 * 365, action: "keep", basis: "modified", enabled: true },
        hr: { name: "Keep HR files 3 years", app: null, labelKey: "confidential", keepDays: 3 * 365, action: "keep", basis: "created", enabled: true },
        old: { name: "Review files untouched for 2 years", app: null, labelKey: null, keepDays: 2 * 365, action: "review", basis: "modified", enabled: true }
    };
    function onClick(e) {
        var t = e.target.closest("[data-vkc-tab]");
        if (t) { tab = t.getAttribute("data-vkc-tab"); draw(); return; }
        var b = e.target.closest("[data-vkc]"); if (!b || !D) return;
        var a = b.getAttribute("data-vkc"), i = b.hasAttribute("data-i") ? +b.getAttribute("data-i") : null, c = b.getAttribute("data-c");
        if (b.tagName === "INPUT" && b.type === "checkbox" && a !== "ruleOn" && a !== "addinOn" && a !== "addinDep") return;
        switch (a) {
            case "labelAdd": editLabel(null); break;
            case "labelEdit": editLabel(i); break;
            case "labelUp": var L = D.labels.labels.slice().sort(function (x, y) { return x.rank - y.rank; }), me = D.labels.labels[i], at = L.indexOf(me);
                if (at < L.length - 1) { var nx = L[at + 1], r = me.rank; me.rank = nx.rank; nx.rank = r; if (me.rank === nx.rank) me.rank++; } draw(); break;
            case "labelDel": var used = D.files.filter(function (f) { return f.label === D.labels.labels[i].key; }).length;
                confirmBox("Remove “" + D.labels.labels[i].name + "”?", used ? used + " file(s) have this label; they will show no label." : "No file has this label.", "Remove", function () { D.labels.labels.splice(i, 1); draw(); VK.toast("Press Save labels to keep the change."); }); break;
            case "labelsSave": saveLabels(); break;
            case "ruleAdd": editRule(null); break;
            case "preset": editRule(null, JSON.parse(JSON.stringify(PRESETS[b.getAttribute("data-p")]))); break;
            case "ruleEdit": editRule(i); break;
            case "ruleDel": D.retention.rules.splice(i, 1); draw(); VK.toast("Press Save rules to keep the change."); break;
            case "ruleOn": D.retention.rules[i].enabled = b.checked; draw(); VK.toast("Press Save rules to keep the change."); break;
            case "rulesSave": saveRules(); break;
            case "dispose": var ids = [].slice.call(document.querySelectorAll(".vkc-dueck:checked")).map(function (x) { return x.value; });
                if (!ids.length) { VK.toast("Tick the files to remove first."); break; }
                confirmBox("Remove " + ids.length + " file(s)?", "They leave everyone's lists. They stay on the server, so a database admin can still bring them back.", "Remove", function () {
                    api("/compliance/retention/dispose", ids).then(function (j) { D.due = j.due; VK.toast(j.removed + " file(s) removed.", "success"); load(); });
                }); break;
            case "caseNew": newCase(); break;
            case "caseSearch": search(c); break;
            case "caseHold": var hs = b.getAttribute("data-sel") ? picked(c) : (hits[c] || []).map(function (h) { return h.documentId; });
                if (!hs.length) { VK.toast("Tick the files to hold first."); break; } caseAct(c, "hold", hs).then(function () { VK.toast(hs.length + " file(s) on hold.", "success"); }); break;
            case "caseRelease": var rs = picked(c); if (!rs.length) { VK.toast("Tick the files to release first."); break; } caseAct(c, "release", rs); break;
            case "caseAct": caseAct(c, b.getAttribute("data-a")); break;
            case "caseMenu": caseMenu(c, b); break;
            case "addinAdd": editAddin(null); break;
            case "addinEdit": editAddin(i); break;
            case "addinDel": D.addins.custom.splice(i, 1); draw(); VK.toast("Press Save add-ins to keep the change."); break;
            case "addinOn": var k = b.getAttribute("data-k"), bl = D.addins.blocked;
                if (b.checked) bl.splice(bl.indexOf(k), 1); else if (bl.indexOf(k) < 0) bl.push(k); draw(); break;
            case "addinDep": var k2 = b.getAttribute("data-k"), dp = D.addins.deployed;
                if (b.checked) { if (dp.indexOf(k2) < 0) dp.push(k2); } else if (dp.indexOf(k2) >= 0) dp.splice(dp.indexOf(k2), 1); break;
            case "addinsSave": saveAddins(); break;
        }
    }

    var wired = false;
    return {
        /** Starts the screen. The side rail can open this page again without a reload: the listeners are added once,
            the data and the open tab start fresh each time. */
        init: function () {
            D = null; tab = "labels"; hits = {}; auditItems = []; auditFilter = "";
            var h = (location.hash || "").replace("#", ""); if (/^(labels|retention|cases|addins|audit)$/.test(h)) tab = h;
            if (wired) { load(); return; }
            wired = true;
            document.addEventListener("vk:leave", function () { var m = document.querySelector(".vkc-menu"); if (m) m.remove(); });
            document.addEventListener("click", onClick);
            document.addEventListener("change", function (e) {
                if (e.target.id === "vkcDueAll") document.querySelectorAll(".vkc-dueck:not([disabled])").forEach(function (x) { x.checked = e.target.checked; });
                if (e.target.classList.contains("vkc-hitall")) document.querySelectorAll(".vkc-hit[data-c='" + e.target.getAttribute("data-c") + "']").forEach(function (x) { x.checked = e.target.checked; });
                if (e.target.id === "vkcAuditAct") { auditFilter = e.target.value; loadAudit(); }
            });
            document.addEventListener("input", function (e) { if (e.target.id === "vkcAuditFind") drawAudit(); });
            document.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.classList && e.target.classList.contains("vkc-q")) search(e.target.getAttribute("data-c")); });
            VK.on("vkcRefresh", function () { load().then(function () { VK.toast("Up to date."); }); });
            VK.on("vkcNewCase", function () { tab = "cases"; if (D) draw(); newCase(); });
            VK.on("vkcAuditCsv", auditCsv);
            load();
        }
    };
})();
