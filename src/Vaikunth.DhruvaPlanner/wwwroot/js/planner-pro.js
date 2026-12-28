/* Dhruva Planner · round 2, the team side: workflow rules and WIP limits, custom fields, components, releases,
   related issues, time logging, watchers, attachments, saved searches, automation and Inbox alerts. ES5 only. */
(function () {
    "use strict";
    var PL = window.PL, plan = PL.plan, $ = PL.$, esc = PL.esc, dn = PL.dn, ds = PL.ds, nice = PL.nice;
    var LINK = { relates: "relates to", blocks: "blocks", blockedby: "is blocked by", duplicates: "duplicates", clones: "clones" };
    var BACK = { relates: "relates", blocks: "blockedby", blockedby: "blocks", duplicates: "duplicates", clones: "clones" };

    // ---------- the extra parts of the plan ----------
    function fill() {
        plan.releases = plan.releases || [];
        plan.components = plan.components || [];
        plan.fields = plan.fields || [];
        plan.rules = plan.rules || [];
        plan.filters = plan.filters || [];
        plan.portal = plan.portal || { on: false, token: "", clientName: "", showTasks: true, showCost: false, message: "" };
        plan.billing = plan.billing || { gstRate: 18, sac: "998314", nextInvoice: 1 };
        if (plan.alerts == null) plan.alerts = true;
        plan.tasks.forEach(function (t) {
            t.links = t.links || []; t.worklog = t.worklog || []; t.watchers = t.watchers || []; t.files = t.files || [];
            t.custom = t.custom || {}; t.component = t.component || "";
        });
    }
    fill();
    var norm0 = PL.normalize;
    PL.normalize = function () { norm0(); fill(); };
    var changed0 = PL.changed;
    PL.changed = function (noSnap) { fill(); changed0(noSnap); };   // undo and imports swap the plan's parts
    PL.on("created", function (t) { fill(); });
    PL.logged = function (t) { return (t.worklog || []).reduce(function (s, w) { return s + (+w.hours || 0); }, 0); };
    PL.dd2 = function (sel, items, value) { setModernDropdownWithLabelData(sel, items, value == null ? "" : String(value)); };

    // ================= workflow: allowed moves and WIP limits =================
    function col(key) { return plan.columns.filter(function (c) { return c.key === key; })[0]; }
    function boardScope() {
        var sp = PL.activeSprint && PL.activeSprint();
        return plan.tasks.filter(function (t) { return !t._sum && !t.milestone && (!(PL.prefs.board === "sprint" && sp) || t.sprint === sp.id); });
    }
    PL.canMove.push(function (t, to) {
        var from = col(t.status), dest = col(to);
        if (from && from.next && from.next.length && from.next.indexOf(to) < 0)
            return t.key + " can't go from " + from.name + " straight to " + (dest ? dest.name : to) + ". Allowed next: " + from.next.map(function (k) { var c = col(k); return c ? c.name : k; }).join(", ") + ". (Agile › Workflow)";
        if (dest && dest.wip) {
            var n = boardScope().filter(function (x) { return x.status === to && x !== t; }).length;
            if (n >= dest.wip) return dest.name + " already has " + n + " card" + (n === 1 ? "" : "s") + ", its limit. Finish one first, or raise the limit in Agile › Workflow.";
        }
        return null;
    });
    PL.onDraw(function () {
        if (PL.view !== "board") return;
        var scope = boardScope();
        document.querySelectorAll("#board .pl-col[data-col]").forEach(function (el) {
            var c = col(el.getAttribute("data-col")); if (!c) return;
            var cnt = el.querySelector(".pl-col-count");
            if (c.wip && cnt) {
                var n = scope.filter(function (x) { return x.status === c.key; }).length;
                cnt.textContent = n + " / " + c.wip;
                cnt.title = "Work-in-progress limit: " + c.wip;
                el.classList.toggle("pl-wip-full", n >= c.wip);
                el.classList.toggle("pl-wip-over", n > c.wip);
            }
            if (c.next && c.next.length) el.querySelector(".pl-col-head").setAttribute("title", "Cards here can move to: " + c.next.map(function (k) { var x = col(k); return x ? x.name : k; }).join(", "));
        });
    });
    var wfDraft = null;
    function wfDraw() {
        var key = PL.ddv("#wfCol"), c = wfDraft[key]; if (!c) return;
        $("wfNext").innerHTML = plan.columns.filter(function (x) { return x.key !== key; }).map(function (x) {
            var on = !c.next || c.next.indexOf(x.key) >= 0;
            return "<button type='button' class='pl-wf-chip" + (on ? " on" : "") + "' data-wf='" + esc(x.key) + "' aria-pressed='" + on + "'><i class='fa fa-" + (on ? "check-circle" : "circle-o") + "'></i> " + esc(x.name) + "</button>";
        }).join("");
        setModernInputValue("#wfWip", c.wip ? String(c.wip) : "");
    }
    var wfLast = null;
    function wfKeep() {
        if (!wfLast || !wfDraft[wfLast]) return;
        var v = parseInt(getModernInputValue("#wfWip"), 10);
        wfDraft[wfLast].wip = v > 0 ? Math.min(v, 999) : null;
    }
    VK.on("workflow", function () {
        wfDraft = {};
        plan.columns.forEach(function (c) { wfDraft[c.key] = { next: c.next ? c.next.slice() : null, wip: c.wip || null }; });
        PL.dd2("#wfCol", plan.columns.map(function (c) { return { value: c.key, text: c.name }; }), plan.columns[0].key);
        wfLast = plan.columns[0].key;
        wfDraw();
        $("workflowDialog").showModal();
    });
    document.addEventListener("change", function (e) {
        if (e.target && e.target.id === "wfCol_value") { wfKeep(); wfLast = PL.ddv("#wfCol"); wfDraw(); }
    });
    $("wfNext").addEventListener("click", function (e) {
        var b = e.target.closest("[data-wf]"); if (!b) return;
        var key = PL.ddv("#wfCol"), c = wfDraft[key], k = b.getAttribute("data-wf");
        var all = plan.columns.filter(function (x) { return x.key !== key; }).map(function (x) { return x.key; });
        var next = c.next ? c.next.slice() : all.slice();
        var i = next.indexOf(k); if (i >= 0) next.splice(i, 1); else next.push(k);
        c.next = next.length === all.length ? null : next;
        wfKeep(); wfDraw();
    });
    VK.on("saveWorkflow", function () {
        wfKeep();
        PL.remember();
        plan.columns.forEach(function (c) { var d = wfDraft[c.key]; if (!d) return; c.next = d.next && d.next.length ? d.next : (d.next ? [] : null); c.wip = d.wip; if (c.next && !c.next.length) c.next = null; });
        VK.closeDialog($("workflowDialog"));
        PL.changed();
        var rules = plan.columns.filter(function (c) { return c.next || c.wip; }).length;
        VK.toast(rules ? "Workflow saved: " + rules + " column" + (rules === 1 ? " has" : "s have") + " rules now." : "Workflow saved: cards can move freely.", "success");
    });

    // ================= custom fields =================
    function drawFields() {
        $("fieldList").innerHTML = plan.fields.length ? plan.fields.map(function (f, i) {
            return "<li><b>" + esc(f.name) + "</b><small>" + ({ text: "Text", number: "Number", choice: "List: " + esc((f.options || []).join(", ")) }[f.type]) + "</small><button type='button' class='pl-icon-btn' data-del-field='" + i + "' aria-label='Remove " + esc(f.name) + "'><i class='fa fa-times'></i></button></li>";
        }).join("") : "<li class='vk-muted'>No fields yet.</li>";
    }
    VK.on("customFields", function () { setModernInputValue("#fName", ""); setModernInputValue("#fOptions", ""); PL.dd("#fType", "text"); drawFields(); $("fieldsDialog").showModal(); });
    VK.on("addField", function () {
        var name = (getModernInputValue("#fName") || "").trim(), type = PL.ddv("#fType") || "text";
        if (!name) { VK.toast("Type the field's name.", "warning"); return; }
        if (plan.fields.some(function (f) { return f.name.toLowerCase() === name.toLowerCase(); })) { VK.toast("There's already a field called " + name + "."); return; }
        var n = plan.fields.filter(function (f) { return (f.type === "choice") === (type === "choice"); }).length;
        if (type === "choice" ? n >= 3 : n >= 6) { VK.toast(type === "choice" ? "You can have 3 pick-list fields." : "You can have 6 text or number fields.", "warning"); return; }
        var opts = (getModernInputValue("#fOptions") || "").split(",").map(function (x) { return x.trim(); }).filter(Boolean);
        if (type === "choice" && opts.length < 2) { VK.toast("Give at least two choices, separated by commas.", "warning"); return; }
        PL.remember();
        plan.fields.push({ id: PL.uid("f"), name: name.slice(0, 40), type: type, options: type === "choice" ? opts.slice(0, 30) : [] });
        setModernInputValue("#fName", ""); setModernInputValue("#fOptions", "");
        drawFields(); PL.changed();
        VK.toast(name + " added. It's in the task window now.", "success");
    });
    $("fieldList").addEventListener("click", function (e) {
        var b = e.target.closest("[data-del-field]"); if (!b) return;
        PL.remember(); var f = plan.fields.splice(+b.getAttribute("data-del-field"), 1)[0];
        plan.tasks.forEach(function (t) { if (t.custom) delete t.custom[f.id]; });
        drawFields(); PL.changed(); VK.toast(f.name + " removed.");
    });
    VK.on("closeFields", function () { VK.closeDialog($("fieldsDialog")); });

    // ================= components =================
    function drawComps() {
        $("compList").innerHTML = plan.components.length ? plan.components.map(function (c, i) {
            var n = plan.tasks.filter(function (t) { return t.component === c; }).length;
            return "<li><b>" + esc(c) + "</b><small>" + n + " issue" + (n === 1 ? "" : "s") + "</small><button type='button' class='pl-icon-btn' data-del-comp='" + i + "' aria-label='Remove " + esc(c) + "'><i class='fa fa-times'></i></button></li>";
        }).join("") : "<li class='vk-muted'>No components yet.</li>";
    }
    VK.on("components", function () { setModernInputValue("#compName", ""); drawComps(); $("componentsDialog").showModal(); });
    VK.on("addComponent", function () {
        var n = (getModernInputValue("#compName") || "").trim();
        if (!n) { VK.toast("Type the component's name.", "warning"); return; }
        if (plan.components.some(function (c) { return c.toLowerCase() === n.toLowerCase(); })) { VK.toast(n + " is already there."); return; }
        PL.remember(); plan.components.push(n.slice(0, 40)); setModernInputValue("#compName", ""); drawComps(); PL.changed();
    });
    $("compList").addEventListener("click", function (e) {
        var b = e.target.closest("[data-del-comp]"); if (!b) return;
        PL.remember(); var c = plan.components.splice(+b.getAttribute("data-del-comp"), 1)[0];
        plan.tasks.forEach(function (t) { if (t.component === c) t.component = ""; });
        drawComps(); PL.changed();
    });
    VK.on("closeComponents", function () { VK.closeDialog($("componentsDialog")); });

    // ================= the task window: release, component, estimate, billing, custom fields, related issues =================
    var links = [], editingT = null;
    function drawLinks() {
        $("tLinks").innerHTML = links.length ? links.map(function (l, i) {
            var x = PL.byId(l.id);
            return "<li><small>" + esc(LINK[l.type] || l.type) + "</small><span class='pl-key'>" + esc(x ? x.key : "?") + "</span><b>" + esc(x ? x.title : "(deleted)") + "</b><button type='button' class='pl-icon-btn' data-del-link='" + i + "' aria-label='Remove this link'><i class='fa fa-times'></i></button></li>";
        }).join("") : "<li class='vk-muted'>None.</li>";
    }
    $("tLinks").addEventListener("click", function (e) { var b = e.target.closest("[data-del-link]"); if (b) { links.splice(+b.getAttribute("data-del-link"), 1); drawLinks(); } });
    VK.on("addIssueLink", function () {
        var id = PL.ddv("#ilTask"), type = PL.ddv("#ilType") || "relates";
        if (!id) { VK.toast("Pick the issue first.", "warning"); return; }
        if (editingT && id === editingT.id) { VK.toast("An issue can't be linked to itself."); return; }
        if (links.some(function (l) { return l.id === id && l.type === type; })) return;
        links.push({ type: type, id: id }); drawLinks(); PL.dd("#ilTask", "");
    });
    PL.taskOpen.push(function (t, preset) {
        editingT = t;
        PL.dd2("#tRelease", [{ value: "", text: "No release" }].concat(plan.releases.map(function (r) { return { value: r.id, text: r.name + (r.state === "released" ? " (released)" : "") }; })), t ? t.release || "" : "");
        PL.dd2("#tComponent", [{ value: "", text: "None" }].concat(plan.components.map(function (c) { return { value: c, text: c }; })), t ? t.component || "" : "");
        setModernInputValue("#tEstimate", t && t.estimate ? String(t.estimate) : "");
        setModernCheckboxValue("#tBillable", !!(t && t.billable));
        setModernInputValue("#tFee", t && t.fee ? String(t.fee) : "");
        var logged = t ? PL.logged(t) : 0;
        $("tTime").textContent = t ? (logged ? "Logged " + Math.round(logged * 10) / 10 + " h" + (t.estimate ? " of " + t.estimate + " h (" + Math.max(0, Math.round((t.estimate - logged) * 10) / 10) + " h left)" : "") + "." : "No time logged yet. Smart › Log time.") : "";
        // custom fields into their slots
        var ti = 0, ci = 0;
        for (var i = 1; i <= 6; i++) $("cfw" + i).hidden = true;
        for (var j = 1; j <= 3; j++) $("cfcw" + j).hidden = true;
        plan.fields.forEach(function (f) {
            var v = t && t.custom ? t.custom[f.id] || "" : "";
            if (f.type === "choice") {
                if (++ci > 3) return;
                $("cfcw" + ci).hidden = false; $("cfcw" + ci).setAttribute("data-field", f.id);
                var lab = $("cfcw" + ci).querySelector("label"); if (lab) lab.textContent = f.name;
                PL.dd2("#cfc" + ci, [{ value: "", text: "-" }].concat(f.options.map(function (o) { return { value: o, text: o }; })), v);
            } else {
                if (++ti > 6) return;
                $("cfw" + ti).hidden = false; $("cfw" + ti).setAttribute("data-field", f.id);
                var lab2 = $("cfw" + ti).querySelector("label"); if (lab2) lab2.textContent = f.name + (f.type === "number" ? " (number)" : "");
                setModernInputValue("#cf" + ti, v);
            }
        });
        $("cfNone").hidden = plan.fields.length > 0;
        // related issues
        links = t ? (t.links || []).map(function (l) { return { type: l.type, id: l.id }; }) : [];
        PL.dd2("#ilTask", [{ value: "", text: "Pick an issue" }].concat(plan.tasks.filter(function (x) { return x !== t && !x._sum; }).map(function (x) { return { value: x.id, text: x.key + " · " + x.title }; })), "");
        drawLinks();
    });
    PL.taskSave.push(function (t, isNew) {
        var changed = [];
        function set(k, v, label) { if (String(t[k] == null ? "" : t[k]) !== String(v == null ? "" : v)) { if (!isNew) changed.push(label); t[k] = v; } }
        set("release", PL.ddv("#tRelease") || null, "the release");
        set("component", PL.ddv("#tComponent") || "", "the component");
        var est = parseFloat(getModernInputValue("#tEstimate")); set("estimate", est > 0 ? Math.round(est * 10) / 10 : null, "the estimate");
        set("billable", !!getModernCheckboxValue("#tBillable"), "billable");
        var fee = parseFloat(String(getModernInputValue("#tFee") || "").replace(/[^0-9.]/g, "")); set("fee", fee > 0 ? fee : null, "the fee");
        t.custom = t.custom || {};
        var bad = null;
        for (var i = 1; i <= 6; i++) {
            var w = $("cfw" + i); if (w.hidden) continue;
            var f = plan.fields.filter(function (x) { return x.id === w.getAttribute("data-field"); })[0]; if (!f) continue;
            var v = (getModernInputValue("#cf" + i) || "").trim();
            if (f.type === "number" && v && isNaN(+v)) { bad = f.name; continue; }
            if ((t.custom[f.id] || "") !== v) { if (!isNew) changed.push(f.name); if (v) t.custom[f.id] = v; else delete t.custom[f.id]; }
        }
        for (var j = 1; j <= 3; j++) {
            var w2 = $("cfcw" + j); if (w2.hidden) continue;
            var fid = w2.getAttribute("data-field"), v2 = PL.ddv("#cfc" + j) || "";
            if ((t.custom[fid] || "") !== v2) { if (!isNew) changed.push((plan.fields.filter(function (x) { return x.id === fid; })[0] || {}).name || "a field"); if (v2) t.custom[fid] = v2; else delete t.custom[fid]; }
        }
        if (bad) VK.toast(bad + " needs a number, so it wasn't changed.", "warning");
        // related issues, kept on both sides
        var before = JSON.stringify(t.links || []);
        (t.links || []).forEach(function (l) { var o = PL.byId(l.id); if (o && o.links) o.links = o.links.filter(function (x) { return x.id !== t.id; }); });
        t.links = links.slice();
        t.links.forEach(function (l) { var o = PL.byId(l.id); if (!o) return; o.links = o.links || []; if (!o.links.some(function (x) { return x.id === t.id && x.type === BACK[l.type]; })) o.links.push({ type: BACK[l.type], id: t.id }); });
        if (!isNew && before !== JSON.stringify(t.links)) changed.push("the related issues");
        return changed.length ? changed.join(", ") : null;
    });

    // ================= releases =================
    var editingRel = null;
    function openRelease(r) {
        editingRel = r;
        setModernInputValue("#relName", r ? r.name : "Version " + (plan.releases.length + 1) + ".0");
        setModernDatePickerWithLabelValue("#relDate", r && r.date ? PL.dmy(r.date) : PL.dmy(ds(PL.addWork(PL.statusN(), 20))));
        PL.dd("#relState", r ? r.state : "planned");
        setModernInputValue("#relNotes", r ? r.notes || "" : "");
        $("relDelete").hidden = !r;
        $("releaseDialog").querySelector(".vk-dialog-titles h3").textContent = r ? "Edit " + r.name : "New release";
        $("releaseDialog").showModal();
    }
    VK.on("newRelease", function () { openRelease(null); });
    VK.on("saveRelease", function () {
        var name = (getModernInputValue("#relName") || "").trim();
        if (!name) { VK.toast("Give the release a name.", "warning"); return; }
        PL.remember();
        var r = editingRel || { id: PL.uid("r") };
        var wasReleased = r.state === "released";
        r.name = name.slice(0, 40); r.date = PL.fromDmy(getModernDatePickerWithLabelValue("#relDate")) || null;
        r.state = PL.ddv("#relState") || "planned"; r.notes = (getModernInputValue("#relNotes") || "").trim();
        if (!editingRel) plan.releases.push(r);
        VK.closeDialog($("releaseDialog"));
        if (PL.view !== "releases") PL.setView("releases");
        PL.changed();
        VK.toast(r.state === "released" && !wasReleased ? r.name + " marked as released." : r.name + " saved. Pick it in a task's Release box.", "success");
    });
    VK.on("deleteRelease", function () {
        if (!editingRel) return;
        PL.remember();
        plan.tasks.forEach(function (t) { if (t.release === editingRel.id) t.release = null; });
        plan.releases.splice(plan.releases.indexOf(editingRel), 1);
        VK.closeDialog($("releaseDialog")); PL.changed();
        VK.toast(editingRel.name + " deleted. Its issues keep everything else.");
    });
    function drawReleases() {
        if (PL.view !== "releases") return;
        var host = $("relView");
        var rels = plan.releases.slice().sort(function (a, b) { return (a.date || "9999") < (b.date || "9999") ? -1 : 1; });
        var none = plan.tasks.filter(function (t) { return !t._sum && !t.milestone && !t.release && !PL.isDone(t); }).length;
        host.innerHTML = "<div class='pl-res-top'><div><h2>Releases</h2><p class='vk-muted'>Versions you ship. Each shows its issues, progress and whether the plan finishes them in time.</p></div><span class='vk-fill'></span>" +
            "<button type='button' class='vk-btn vk-btn-primary' data-cmd='newRelease'><i class='fa fa-plus'></i> New release</button></div>" +
            (rels.length ? "<div class='pl-rel-grid'>" + rels.map(function (r) {
                var list = plan.tasks.filter(function (t) { return t.release === r.id && !t._sum; });
                var done = list.filter(PL.isDone).length, pct = list.length ? Math.round(done / list.length * 100) : 0;
                var lastDue = null; list.forEach(function (t) { if (!PL.isDone(t) && t.due) lastDue = lastDue === null ? dn(t.due) : Math.max(lastDue, dn(t.due)); });
                var risk = r.state !== "released" && r.date && lastDue !== null && lastDue > dn(r.date);
                var past = r.state !== "released" && r.date && dn(r.date) < PL.todayN() && done < list.length;
                return "<section class='pl-rcard pl-rel" + (r.state === "released" ? " shipped" : "") + "'>" +
                    "<header><div><h3><i class='fa fa-rocket'></i> " + esc(r.name) + "</h3><small>" + (r.date ? nice(r.date, true) : "No date") + " · " + (r.state === "released" ? "Released" : "Planned") + "</small></div><span class='vk-fill'></span>" +
                    "<button type='button' class='pl-icon-btn' data-rel-edit='" + esc(r.id) + "' aria-label='Edit " + esc(r.name) + "'><i class='fa fa-pencil'></i></button></header>" +
                    (r.notes ? "<p class='vk-muted'>" + esc(r.notes) + "</p>" : "") +
                    "<div class='pl-rel-bar'><i class='pl-bar'><i style='width:" + pct + "%'></i></i><b>" + done + " of " + list.length + " done</b></div>" +
                    (risk ? "<p class='pl-rel-warn'><i class='fa fa-exclamation-triangle'></i> The plan finishes its last issue on " + nice(ds(lastDue), true) + ", after the release date.</p>" : "") +
                    (past ? "<p class='pl-rel-warn'><i class='fa fa-clock-o'></i> The release date has passed with work still open.</p>" : "") +
                    "<ul class='pl-rel-list'>" + list.slice(0, 12).map(function (t) {
                        return "<li data-id='" + esc(t.id) + "'>" + PL.typeIcon(t) + "<span class='pl-key'>" + esc(t.key) + "</span><span class='pl-bl-title'>" + esc(t.title) + "</span><span class='pl-status s-" + esc(t.status) + "'>" + esc(PL.colName(t.status)) + "</span></li>";
                    }).join("") + (list.length > 12 ? "<li class='vk-muted'>and " + (list.length - 12) + " more</li>" : "") + (list.length ? "" : "<li class='vk-muted'>No issues yet. Open a task and pick this release.</li>") + "</ul>" +
                    (r.state !== "released" && list.length && done === list.length ? "<button type='button' class='vk-btn vk-btn-primary' data-rel-ship='" + esc(r.id) + "'><i class='fa fa-check'></i> Mark as released</button>" : "") +
                    "</section>";
            }).join("") + "</div>" : "<div class='pl-tip'><i class='fa fa-lightbulb-o'></i><div><b>Group work into releases.</b> Make a release such as “Version 1.0”, then pick it in each task's Release box. You'll see its progress and an early warning if the plan finishes after the date.</div><button type='button' class='vk-btn vk-btn-primary' data-cmd='newRelease'><i class='fa fa-plus'></i> New release</button></div>") +
            (none ? "<p class='vk-muted pl-u-note'>" + none + " open issue" + (none === 1 ? " has" : "s have") + " no release yet.</p>" : "");
    }
    PL.addView("releases", "Releases");
    PL.onDraw(drawReleases);
    $("relView").addEventListener("click", function (e) {
        var b;
        if ((b = e.target.closest("[data-rel-edit]"))) { openRelease(plan.releases.filter(function (r) { return r.id === b.getAttribute("data-rel-edit"); })[0]); return; }
        if ((b = e.target.closest("[data-rel-ship]"))) { PL.remember(); var r = plan.releases.filter(function (x) { return x.id === b.getAttribute("data-rel-ship"); })[0]; r.state = "released"; if (!r.date) r.date = ds(PL.todayN()); PL.changed(); VK.toast(r.name + " released. Well done!", "success"); return; }
        if ((b = e.target.closest("li[data-id]"))) PL.showDetails(b.getAttribute("data-id"));
    });

    // ================= time logging =================
    var timeTask = null;
    function drawWorklog() {
        var t = timeTask; if (!t) return;
        $("lwList").innerHTML = t.worklog.length ? t.worklog.slice().reverse().slice(0, 8).map(function (w) {
            return "<li><b>" + nice(w.d, true) + "</b><small>" + esc(w.by) + "</small><span>" + (Math.round(w.hours * 10) / 10) + " h" + (w.note ? " · " + esc(w.note) : "") + "</span></li>";
        }).join("") : "<li class='vk-muted'>Nothing logged yet.</li>";
        var l = PL.logged(t);
        $("lwWhat").innerHTML = "<span class='pl-key'>" + esc(t.key) + "</span> " + esc(t.title) + " · logged <b>" + Math.round(l * 10) / 10 + " h</b>" + (t.estimate ? " of " + t.estimate + " h estimate" : "");
    }
    VK.on("logTime", function () {
        var t = PL.selTasks()[0];
        if (!t || t._sum) { VK.toast("Click a task first, then Log time.", "info"); return; }
        timeTask = t;
        setModernInputValue("#lwHours", ""); setModernInputValue("#lwNote", "");
        setModernDatePickerWithLabelValue("#lwDate", PL.dmy(ds(PL.todayN())));
        drawWorklog();
        $("timeDialog").showModal();
        setTimeout(function () { var i = document.getElementById("lwHours"); if (i) i.focus(); }, 60);
    });
    VK.on("saveTime", function () {
        var h = parseFloat(getModernInputValue("#lwHours")), d = PL.fromDmy(getModernDatePickerWithLabelValue("#lwDate"));
        if (!(h > 0) || h > 24) { VK.toast("Type the hours, between 0.25 and 24.", "warning"); return; }
        if (!d) { VK.toast("Pick the day.", "warning"); return; }
        if (dn(d) > PL.todayN()) { VK.toast("You can't log time for a day that hasn't come yet.", "warning"); return; }
        var t = timeTask; PL.remember();
        t.worklog.push({ by: VK.me || "Someone", d: d, hours: Math.round(h * 100) / 100, note: (getModernInputValue("#lwNote") || "").trim().slice(0, 200), at: new Date().toISOString() });
        if (!PL.isDone(t) && t.status === plan.columns[0].key && plan.columns[1]) { t.status = plan.columns[1].key; PL.syncStatus(t, "status"); }
        PL.logOn(t, "logged " + (Math.round(h * 10) / 10) + " h");
        VK.closeDialog($("timeDialog")); PL.changed();
        var l = PL.logged(t);
        VK.toast(h + " h logged on " + t.key + "." + (t.estimate ? (l > t.estimate ? " That's over the " + t.estimate + " h estimate." : " " + Math.round((t.estimate - l) * 10) / 10 + " h left.") : ""), l > (t.estimate || 1e9) ? "warning" : "success");
    });

    // ================= the details panel: watchers, time, files, related issues, custom fields =================
    function fmtSize(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
    PL.onDraw(function () {
        if (!PL.prefs.details) return;
        var t = PL.selTasks()[0], body = $("ipBody"); if (!t || !body || t._sum) return;
        var me = VK.me || "", watching = t.watchers.indexOf(me) >= 0, l = PL.logged(t);
        var rel = t.release ? plan.releases.filter(function (r) { return r.id === t.release; })[0] : null;
        var extra = "<div class='pl-ip-actions'>" +
            "<button type='button' class='vk-btn" + (watching ? " on" : "") + "' data-ip-watch><i class='fa fa-eye" + (watching ? "" : "-slash") + "'></i> " + (watching ? "Watching" : "Watch") + (t.watchers.length ? " · " + t.watchers.length : "") + "</button>" +
            "<button type='button' class='vk-btn' data-cmd='logTime'><i class='fa fa-clock-o'></i> Log time</button>" +
            "<label class='vk-btn'><i class='fa fa-paperclip'></i> Attach<input type='file' id='ipFile' hidden /></label></div>";
        var fields = [];
        if (rel) fields.push(["Release", esc(rel.name)]);
        if (t.component) fields.push(["Component", esc(t.component)]);
        if (t.estimate || l) fields.push(["Time", (Math.round(l * 10) / 10) + " h logged" + (t.estimate ? " of " + t.estimate + " h" : "")]);
        if (t.billable) fields.push(["Billing", "Billable" + (t.fee ? " · " + PL.rupees(t.fee) : "")]);
        plan.fields.forEach(function (f) { if (t.custom[f.id]) fields.push([esc(f.name), esc(t.custom[f.id])]); });
        if (t.signoff) fields.push(["Client", (t.signoff.state === "changes" ? "<span class='c-late'>Changes asked</span>" : "<span class='c-good'>Signed off</span>") + " by " + esc(t.signoff.by) +
            (t.signoff.emailVerified ? " <small class='vk-muted'>(" + esc(t.signoff.email) + ", email checked)</small>" : "") +
            (t.signoff.changed ? "<br><span class='c-late'><i class='fa fa-exclamation-triangle'></i> The plan has changed since</span>" : "") +
            (t.signoff.certId ? "<br><a href='/planner/certificate/" + esc(t.signoff.certId) + "' target='_blank' rel='noopener'>Certificate</a>" : "")]);
        var f2 = fields.map(function (f) { return "<div class='pl-ip-f'><span>" + f[0] + "</span><b>" + f[1] + "</b></div>"; }).join("");
        var linksHtml = t.links.length ? "<h3>Related issues</h3><ul class='pl-ip-kids'>" + t.links.map(function (x) {
            var o = PL.byId(x.id); if (!o) return "";
            return "<li><a href='#' data-goto='" + esc(o.id) + "'><small class='vk-muted'>" + esc(LINK[x.type] || x.type) + "</small> <span class='pl-key'>" + esc(o.key) + "</span>" + esc(o.title) + "</a></li>";
        }).join("") + "</ul>" : "";
        var filesHtml = t.files.length ? "<h3>Files · " + t.files.length + "</h3><ul class='pl-ip-files'>" + t.files.map(function (f, i) {
            return "<li>" + (/\.(jpe?g|png|webp)$/i.test(f.name) ? "<a class='pl-photo' target='_blank' rel='noopener' href='/planner/phone/photo/" + esc(VK.docId) + "/" + esc(f.id) + "'><img loading='lazy' alt='' src='/planner/phone/photo/" + esc(VK.docId) + "/" + esc(f.id) + "'></a>" : "<i class='fa fa-file-o'></i>") + "<a href='/planner/suite/files/" + esc(VK.docId) + "/" + esc(f.id) + "?name=" + encodeURIComponent(f.name) + "'>" + esc(f.name) + "</a><small>" + fmtSize(f.size) + " · " + esc(f.by) + "</small><button type='button' class='pl-icon-btn' data-del-file='" + i + "' aria-label='Remove " + esc(f.name) + "'><i class='fa fa-times'></i></button></li>";
        }).join("") + "</ul>" : "";
        var anchor = body.querySelector(".pl-ip-fields");
        var div = document.createElement("div");
        div.className = "pl-ip-more";
        div.innerHTML = (f2 ? "<div class='pl-ip-fields'>" + f2 + "</div>" : "") + linksHtml + filesHtml;
        if (anchor && anchor.nextSibling) anchor.parentNode.insertBefore(div, anchor.nextSibling); else body.appendChild(div);
        var title = body.querySelector(".pl-ip-title");
        if (title) title.insertAdjacentHTML("afterend", extra);
        var fi = document.getElementById("ipFile");
        if (fi) fi.addEventListener("change", function () { upload(t, this.files && this.files[0]); this.value = ""; });
    });
    $("ipBody").addEventListener("click", function (e) {
        var t = PL.selTasks()[0]; if (!t) return;
        var b;
        if ((b = e.target.closest("[data-ip-watch]"))) {
            var me = VK.me || "Someone", i = t.watchers.indexOf(me);
            PL.remember();
            if (i >= 0) t.watchers.splice(i, 1); else t.watchers.push(me);
            PL.changed();
            VK.toast(i >= 0 ? "You stopped watching " + t.key + "." : "You're watching " + t.key + ". You'll hear in your Inbox when it changes.");
            return;
        }
        if ((b = e.target.closest("[data-del-file]"))) {
            var f = t.files[+b.getAttribute("data-del-file")];
            PL.remember(); t.files.splice(t.files.indexOf(f), 1); PL.logOn(t, "removed the file " + f.name); PL.changed();
            VK.toast(f.name + " removed from " + t.key + ". Ctrl+Z brings it back.");
        }
    });
    function token() { var x = document.querySelector('input[name="__RequestVerificationToken"]'); return x ? x.value : ""; }
    PL.token = token;
    function upload(t, file) {
        if (!file) return;
        if (file.size > 25 * 1024 * 1024) { VK.toast("Files can be up to 25 MB.", "warning"); return; }
        VK.toast("Attaching " + file.name + "…");
        var fd = new FormData(); fd.append("file", file); fd.append("documentId", VK.docId);
        fetch("/planner/suite/files", { method: "POST", body: fd, headers: { "RequestVerificationToken": token() }, credentials: "same-origin" })
            .then(function (r) { return r.json(); })
            .then(function (r) {
                if (!r.ok) { VK.toast(r.error || "The file couldn't be attached.", "error"); return; }
                PL.remember();
                t.files.push({ id: r.id, name: r.name, size: r.size, by: VK.me || "Someone", at: new Date().toISOString() });
                PL.logOn(t, "attached " + r.name); PL.changed();
                VK.toast(r.name + " attached to " + t.key + ".", "success");
            })
            .catch(function () { VK.toast("The file couldn't be attached. Please try again.", "error"); });
    }
    PL.upload = upload;

    // ================= saved searches =================
    function fillFilters() {
        document.querySelectorAll('select[data-cmd="savedFilter"]').forEach(function (s) {
            var cur = s.value;
            s.innerHTML = "<option value=''>Saved searches</option>" + plan.filters.map(function (f, i) { return "<option value='" + i + "'>" + esc(f.name) + "</option>"; }).join("");
            s.value = cur && plan.filters[+cur] ? cur : "";
        });
    }
    PL.onDraw(fillFilters);
    VK.on("savedFilter", function (v) {
        var f = plan.filters[+v]; if (v === "" || !f) return;
        var box = $("askBox"); box.value = f.query;
        box.dispatchEvent(new Event("input"));
        VK.toast("Showing “" + f.name + "”.");
    });
    VK.on("saveFilter", function () {
        var q = ($("askBox").value || "").trim();
        if (!q) { VK.toast("Type a search first (in the box at the top), then save it.", "info"); $("askBox").focus(); return; }
        $("sfQuery").textContent = "Search: “" + q + "”";
        setModernInputValue("#sfName", q.charAt(0).toUpperCase() + q.slice(1, 40));
        $("filterDialog").showModal();
    });
    VK.on("saveFilterGo", function () {
        var name = (getModernInputValue("#sfName") || "").trim(), q = ($("askBox").value || "").trim();
        if (!name) { VK.toast("Give the search a name.", "warning"); return; }
        PL.remember();
        plan.filters = plan.filters.filter(function (f) { return f.name.toLowerCase() !== name.toLowerCase(); });
        plan.filters.push({ name: name.slice(0, 40), query: q, by: VK.me || "" });
        VK.closeDialog($("filterDialog")); PL.changed();
        VK.toast("Saved. Pick “" + name + "” from Agile › Saved searches any time; everyone in the project sees it.", "success");
    });
    VK.on("deleteFilter", function () {
        var s = document.querySelector('select[data-cmd="savedFilter"]'), i = s ? s.value : "";
        if (i === "" || !plan.filters[+i]) { VK.toast("Pick the saved search to delete first."); return; }
        PL.remember(); var f = plan.filters.splice(+i, 1)[0]; PL.changed();
        VK.toast("“" + f.name + "” deleted.");
    });

    // ================= Inbox alerts =================
    var queue = [], qTimer = null;
    function taskLink(t) { return location.origin + "/planner/editor?id=" + VK.docId + "#" + t.key; }
    PL.notify = function (to, subject, html) {
        if (PL.sandbox) return;
        to = (to || []).filter(function (n) { return n && n !== VK.me; });
        if (!to.length) return;
        queue.push({ to: to, subject: subject, html: html });
        clearTimeout(qTimer);
        qTimer = setTimeout(flush, 1500);
    };
    function flush() {
        if (!queue.length) return;
        var items = queue.splice(0, queue.length);
        fetch("/planner/suite/notify", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "RequestVerificationToken": token() }, body: JSON.stringify({ documentId: VK.docId, items: items }) })
            .then(function (r) { return r.json(); }).then(function (r) { if (r && r.sent) VK.toast(r.sent === 1 ? "1 person was told in their Inbox." : r.sent + " people were told in their Inbox."); })
            .catch(function () { queue = items.concat(queue); });
    }
    PL.flushAlerts = flush;
    function title() { return ($("docTitle") || {}).value || "the project"; }
    function card(t, line) {
        return "<p>" + line + "</p><p><b>" + esc(t.key) + " · " + esc(t.title) + "</b><br><small>" + esc(PL.colName(t.status)) + (t.due ? " · finish " + nice(t.due, true) : "") + (t.owner ? " · " + esc(t.owner) : "") + "</small></p><p><a href='" + taskLink(t) + "'>Open it in Dhruva Planner</a></p>";
    }
    PL.on("assigned", function (t) { if (plan.alerts && t.owner) PL.notify([t.owner], "You've been given " + t.key + ": " + t.title, card(t, esc(VK.me || "Someone") + " gave you a task in <b>" + esc(title()) + "</b>.")); });
    PL.on("status", function (t, from) {
        if (!plan.alerts) return;
        var to = t.watchers.concat(t.owner ? [t.owner] : []).filter(function (n, i, a) { return a.indexOf(n) === i; });
        PL.notify(to, t.key + " moved to " + PL.colName(t.status), card(t, esc(VK.me || "Someone") + " moved it from " + esc(PL.colName(from)) + " to <b>" + esc(PL.colName(t.status)) + "</b>."));
    });
    PL.on("saved", function (t, changes) { if (plan.alerts && t.watchers.length) PL.notify(t.watchers, t.key + " changed", card(t, esc(VK.me || "Someone") + " changed " + esc(changes.slice(0, 4).join(", ")) + ".")); });
    PL.on("comment", function (t, c) {
        if (!plan.alerts) return;
        var named = PL.peopleNames().filter(function (n) { return c.text.toLowerCase().indexOf("@" + n.toLowerCase().split(" ")[0]) >= 0; });
        if (named.length) PL.notify(named, (VK.me || "Someone") + " mentioned you on " + t.key, card(t, "<b>" + esc(VK.me || "Someone") + "</b> wrote: <blockquote>" + esc(c.text) + "</blockquote>"));
        var rest = t.watchers.concat(t.owner ? [t.owner] : []).filter(function (n, i, a) { return a.indexOf(n) === i && named.indexOf(n) < 0; });
        if (rest.length) PL.notify(rest, "New comment on " + t.key, card(t, "<b>" + esc(VK.me || "Someone") + "</b> wrote: <blockquote>" + esc(c.text) + "</blockquote>"));
    });
    // the agile file posts comments; tell the others about each one
    var addComment0 = VK.handlers.addComment;
    VK.on("addComment", function () {
        var t = PL.selTasks()[0], n = t ? t.comments.length : 0;
        addComment0();
        if (t && t.comments.length > n) PL.fire("comment", t, t.comments[t.comments.length - 1]);
    });
    VK.on("alerts", function () {
        PL.remember(); plan.alerts = !plan.alerts; PL.changed();
        VK.toast(plan.alerts ? "Inbox alerts are on: people hear when they get a task, are mentioned, or a watched issue changes." : "Inbox alerts are off for this project.");
    });
    PL.onDraw(function () { document.querySelectorAll(".pl-alerts-btn").forEach(function (b) { b.classList.toggle("on", !!plan.alerts); }); });
    window.addEventListener("beforeunload", function () { if (queue.length) flush(); });

    // ================= automation =================
    var WHEN = { status: "moves to", created: "is created", assigned: "is given to someone", overdue: "becomes late" };
    var THEN = { notifyOwner: "tell the owner", notifyWatchers: "tell the watchers", assign: "give it to", setStatus: "move it to", setPriority: "set priority to", addLabel: "add the label", toSprint: "put it in the running sprint" };
    function ruleText(r) {
        var c = col(r.whenValue);
        return "When " + (r.type ? PL.TYPES[r.type].toLowerCase() : "an issue") + " " + WHEN[r.when] + (r.when === "status" ? " " + (c ? c.name : "any column") : "") + ", " + THEN[r.then] +
            (r.then === "setStatus" ? " " + ((col(r.thenValue) || {}).name || r.thenValue) : r.then === "assign" || r.then === "addLabel" ? " " + r.thenValue : r.then === "setPriority" ? " " + (PL.PRI[r.thenValue] || r.thenValue) : "") + ".";
    }
    function valueChoices() {
        var then = PL.ddv("#ruThen");
        var items = then === "assign" ? PL.peopleNames().map(function (n) { return { value: n, text: n }; })
            : then === "setStatus" ? plan.columns.map(function (c) { return { value: c.key, text: c.name }; })
            : then === "setPriority" ? [{ value: "high", text: "High" }, { value: "medium", text: "Medium" }, { value: "low", text: "Low" }]
            : [{ value: "", text: "-" }];
        PL.dd2("#ruValue", items, items[0] ? items[0].value : "");
    }
    function drawRules() {
        $("ruleList").innerHTML = plan.rules.length ? plan.rules.map(function (r, i) {
            return "<li class='" + (r.on ? "" : "off") + "'><i class='fa fa-magic'></i><b>" + esc(ruleText(r)) + "</b><button type='button' class='vk-link-btn' data-rule-toggle='" + i + "'>" + (r.on ? "Pause" : "Turn on") + "</button><button type='button' class='pl-icon-btn' data-del-rule='" + i + "' aria-label='Delete this rule'><i class='fa fa-times'></i></button></li>";
        }).join("") : "<li class='vk-muted'>No rules yet. Try: When a bug moves to Done, tell the watchers.</li>";
    }
    VK.on("rules", function () {
        PL.dd2("#ruWhenValue", [{ value: "", text: "Any column" }].concat(plan.columns.map(function (c) { return { value: c.key, text: c.name }; })), "");
        PL.dd("#ruWhen", "status"); PL.dd("#ruType", ""); PL.dd("#ruThen", "notifyOwner"); setModernInputValue("#ruLabel", "");
        valueChoices(); drawRules();
        $("rulesDialog").showModal();
    });
    document.addEventListener("change", function (e) { if (e.target && e.target.id === "ruThen_value") valueChoices(); });
    VK.on("addRule", function () {
        var r = { id: PL.uid("u"), when: PL.ddv("#ruWhen") || "status", whenValue: PL.ddv("#ruWhenValue") || "", type: PL.ddv("#ruType") || "", then: PL.ddv("#ruThen") || "notifyOwner", thenValue: "", on: true };
        if (r.then === "addLabel") { r.thenValue = (getModernInputValue("#ruLabel") || "").trim(); if (!r.thenValue) { VK.toast("Type the label to add.", "warning"); return; } }
        else if (r.then === "assign" || r.then === "setStatus" || r.then === "setPriority") { r.thenValue = PL.ddv("#ruValue"); if (!r.thenValue) { VK.toast("Pick the value.", "warning"); return; } }
        if (r.when !== "status") r.whenValue = "";
        if (r.when === "status" && r.then === "setStatus" && r.whenValue === r.thenValue) { VK.toast("That rule would move cards to the same column they're in.", "warning"); return; }
        PL.remember(); plan.rules.push(r); drawRules(); PL.changed();
        VK.toast("Rule added: " + ruleText(r), "success");
    });
    $("ruleList").addEventListener("click", function (e) {
        var b;
        if ((b = e.target.closest("[data-del-rule]"))) { PL.remember(); plan.rules.splice(+b.getAttribute("data-del-rule"), 1); drawRules(); PL.changed(); return; }
        if ((b = e.target.closest("[data-rule-toggle]"))) { PL.remember(); var r = plan.rules[+b.getAttribute("data-rule-toggle")]; r.on = !r.on; drawRules(); PL.changed(); }
    });
    VK.on("closeRules", function () { VK.closeDialog($("rulesDialog")); });
    var depth = 0;
    function run(ev, t, extra) {
        if (depth > 3 || !t || t._sum) return;
        depth++;
        try {
            plan.rules.forEach(function (r) {
                if (!r.on || r.when !== ev || (r.type && r.type !== t.type)) return;
                if (ev === "status" && r.whenValue && r.whenValue !== t.status) return;
                var did = null;
                if (r.then === "notifyOwner" && t.owner) { PL.notify([t.owner], "Automation: " + t.key + " " + WHEN[ev] + (ev === "status" ? " " + PL.colName(t.status) : ""), card(t, "A project rule says you should know: " + esc(ruleText(r)))); did = "told " + t.owner; }
                else if (r.then === "notifyWatchers" && t.watchers.length) { PL.notify(t.watchers, "Automation: " + t.key + " " + WHEN[ev], card(t, esc(ruleText(r)))); did = "told the watchers"; }
                else if (r.then === "assign" && r.thenValue && t.owner !== r.thenValue) { t.owner = r.thenValue; did = "gave it to " + r.thenValue; PL.fire("assigned", t); }
                else if (r.then === "setStatus" && r.thenValue && t.status !== r.thenValue) { var from = t.status; t.status = r.thenValue; PL.syncStatus(t, "status"); did = "moved it to " + PL.colName(r.thenValue); PL.fire("status", t, from); }
                else if (r.then === "setPriority" && t.priority !== r.thenValue) { t.priority = r.thenValue; did = "set priority " + PL.PRI[r.thenValue]; }
                else if (r.then === "addLabel" && (", " + t.labels + ",").toLowerCase().indexOf(", " + r.thenValue.toLowerCase() + ",") < 0) { t.labels = t.labels ? t.labels + ", " + r.thenValue : r.thenValue; did = "added the label " + r.thenValue; }
                else if (r.then === "toSprint") { var sp = PL.activeSprint(); if (sp && t.sprint !== sp.id) { t.sprint = sp.id; did = "put it in " + sp.name; } }
                if (did) { PL.logOn(t, "automation " + did); autoNote = (autoNote ? autoNote + "; " : "") + t.key + ": " + did; }
            });
        } finally { depth--; }
    }
    var autoNote = "";
    ["created", "status", "assigned"].forEach(function (ev) {
        PL.on(ev, function (t, x) { if (!plan.rules.length) return; autoNote = ""; run(ev, t, x); var note = autoNote; if (note) { setTimeout(function () { PL.changed(); VK.toast("Automation: " + note + "."); }, 30); } });
    });
    // late issues fire once each, when the plan opens and once an hour
    function lateCheck() {
        if (!plan.rules.some(function (r) { return r.on && r.when === "overdue"; })) return;
        var n = 0; autoNote = "";
        plan.tasks.forEach(function (t) { if (!t._sum && PL.isLate(t) && !t.lateFired) { t.lateFired = t.due; run("overdue", t); n++; } });
        if (n) { PL.changed(); if (autoNote) VK.toast("Automation: " + autoNote + "."); }
    }
    setTimeout(lateCheck, 2500);
    setInterval(lateCheck, 3600 * 1000);
})();
