/* Dhruva Planner · files: open a Project XML or MPX file (preview first, then replace or add), and save as Project XML.
   The server reads and writes the files; this script shows the steps. ES5 only. */
(function () {
    "use strict";
    var PL = window.PL, plan = PL.plan, $ = PL.$, esc = PL.esc, nice = PL.nice;
    var picked = null;   // what the server read from the chosen file

    function token() { var t = document.querySelector('input[name="__RequestVerificationToken"]'); return t ? t.value : ""; }
    function reset() {
        picked = null;
        $("importFile").value = "";
        $("importInfo").hidden = true; $("importInfo").innerHTML = "";
        $("importOpts").hidden = true;
        $("importDrop").hidden = false;
        var b = $("importGoBtn"); if (b) b.disabled = true;
    }
    // "Open a project file" sits first in the File window, where people look for it
    (function () {
        var list = document.querySelector("#fileDialog .vk-file-actions"), b;
        if (!list) return;
        b = document.createElement("button");
        b.type = "button"; b.className = "vk-file-act"; b.setAttribute("data-cmd", "importPlan");
        b.innerHTML = "<i class='fa fa-folder-open-o'></i><span><b>Open a project file</b><small>Choose a Microsoft Project file (.xml, .mpx or .mpp) from this computer.</small></span>";
        list.insertBefore(b, list.firstChild);
    })();
    VK.on("importPlan", function () {
        if ($("fileDialog") && $("fileDialog").open) $("fileDialog").close();
        reset();
        PL.dd("#imMode", plan.tasks.length > 5 ? "append" : "replace");
        setModernCheckboxValue("#imIssues", true);
        $("importDialog").showModal();
    });

    function show(html, kind) {
        var box = $("importInfo");
        box.className = "pl-import-info" + (kind ? " " + kind : "");
        box.innerHTML = html; box.hidden = false;
    }
    function send(file) {
        if (!file) return;
        var ext = (file.name.split(".").pop() || "").toLowerCase();
        if (["xml", "mpx", "mpp"].indexOf(ext) < 0) { show("<i class='fa fa-exclamation-circle'></i><div><b>That kind of file can't be opened here.</b><p>Choose a Microsoft Project file (.mpp), Project XML (.xml) or MPX (.mpx).</p></div>", "bad"); return; }
        if (file.size > 50 * 1024 * 1024) { show("<i class='fa fa-exclamation-circle'></i><div><b>That file is bigger than 50 MB.</b></div>", "bad"); return; }
        show("<i class='fa fa-spinner fa-spin'></i><div><b>Reading " + esc(file.name) + "…</b></div>");
        var fd = new FormData(); fd.append("file", file);
        fetch("/planner/editor/importplan", { method: "POST", body: fd, headers: { "RequestVerificationToken": token() }, credentials: "same-origin" })
            .then(function (r) { if (!r.ok) throw new Error(r.status === 413 ? "That file is too big." : "The server couldn't read it (" + r.status + ")."); return r.json(); })
            .then(function (res) {
                if (!res.ok) {
                    show("<i class='fa " + (res.mpp ? "fa-info-circle" : "fa-exclamation-circle") + "'></i><div><b>" + (res.mpp ? "This .mpp file couldn't be opened" : "This file couldn't be opened") + "</b><p>" + esc(res.error) + "</p>" +
                        (res.mpp ? "<p>If it opens in Microsoft Project, another way in: File › Save As › <b>XML format (*.xml)</b>, then drop that .xml file here.</p>" : "") + "</div>", res.mpp ? "" : "bad");
                    return;
                }
                picked = res;
                $("importDrop").hidden = true;
                show("<i class='fa fa-check-circle'></i><div><b>" + esc(res.name) + "</b> <span class='vk-muted'>(" + esc(res.format) + ")</span>" +
                    "<ul class='pl-import-stats'><li><b>" + res.tasks + "</b> tasks</li><li><b>" + res.phases + "</b> phases</li><li><b>" + res.milestones + "</b> milestones</li><li><b>" + res.links + "</b> links</li><li><b>" + res.people + "</b> people</li><li><b>" + res.holidays + "</b> holidays</li></ul>" +
                    (res.start ? "<p>Runs " + nice(res.start, true) + " → " + nice(res.end, true) + ".</p>" : "") +
                    "<button type='button' class='vk-link-btn' id='importAgain'>Choose a different file</button></div>", "good");
                $("importOpts").hidden = false;
                var b = $("importGoBtn"); if (b) b.disabled = false;
            })
            .catch(function (e) { show("<i class='fa fa-exclamation-circle'></i><div><b>This file couldn't be opened.</b><p>" + esc(e.message || "Please try again.") + "</p></div>", "bad"); });
    }
    $("importFile").addEventListener("change", function () { send(this.files && this.files[0]); });
    var drop = $("importDrop");
    ["dragenter", "dragover"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
    ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); }); });
    drop.addEventListener("drop", function (e) { var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; send(f); });
    drop.style.cursor = "pointer";
    drop.addEventListener("click", function (e) { if (!e.target.closest("label")) $("importFile").click(); });
    drop.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("importFile").click(); } });
    $("importInfo").addEventListener("click", function (e) { if (e.target.id === "importAgain") reset(); });

    VK.on("importGo", function () {
        if (!picked) { VK.toast("Choose a file first.", "warning"); return; }
        var src = picked.plan, mode = PL.ddv("#imMode") || "replace", issues = !!getModernCheckboxValue("#imIssues");
        PL.remember();
        var tasks = src.tasks || [];
        // fresh ids, so added tasks never clash with the ones already here
        var map = {};
        tasks.forEach(function (t) { map[t.id] = PL.uid("t"); });
        tasks.forEach(function (t, i) {
            t.id = map[t.id];
            t.deps = (t.deps || []).filter(function (d) { return map[d.id]; }).map(function (d) { return { id: map[d.id], type: d.type || "FS", lag: d.lag || 0, lagUnit: d.lagUnit || null }; });
            if (issues && i + 1 < tasks.length && (tasks[i + 1].level || 0) > (t.level || 0) && t.type === "task") t.type = "epic";
            PL.logOn(t, "brought it in from " + picked.name);
        });
        if (mode === "replace") {
            var keyed = tasks.filter(function (t) { return /^[A-Z0-9]{1,6}-\d+$/.test(t.key || ""); })[0];
            if (keyed) plan.key = keyed.key.split("-")[0]; else tasks.forEach(function (t) { t.key = ""; });
            plan.tasks = tasks;
            plan.sprints = src.sprints || [];
            plan.people = src.people || [];
            plan.calendar = src.calendar || plan.calendar;
            plan.start = src.start || plan.start;
            plan.statusDate = src.statusDate || null;
            plan.baselineAt = src.baselineAt || null;
            if (src.description) plan.description = src.description;
            plan.nextNum = 1;
        } else {
            tasks.forEach(function (t) { t.key = ""; if (t.sprint) t.sprint = null; });
            plan.tasks = plan.tasks.concat(tasks);
            (src.people || []).forEach(function (p) { if (!PL.person(p.name)) plan.people.push(p); });
            ((src.calendar || {}).holidays || []).forEach(function (h) { if (!plan.calendar.holidays.some(function (x) { return x.d === h.d; })) plan.calendar.holidays.push(h); });
        }
        PL.normalize();
        VK.closeDialog($("importDialog"));
        PL.sel = [];
        PL.setView("gantt");
        PL.changed();
        setTimeout(function () { VK.exec ? VK.exec("fitAll") : (VK.handlers.fitAll && VK.handlers.fitAll()); }, 30);
        VK.toast(tasks.length + " tasks brought in from " + picked.name + ". The project finishes " + nice(plan.end, true) + ". Undo (Ctrl+Z) puts things back.", "success");
        picked = null;
    });

    VK.on("exportXml", function () {
        var title = (($("docTitle") || {}).value || "").trim() || "Project";
        VK.toast("Making the Project XML file…");
        fetch("/planner/editor/exportxml", {
            method: "POST", credentials: "same-origin",
            headers: { "Content-Type": "application/json", "RequestVerificationToken": token() },
            body: JSON.stringify({ title: title, content: PL.content() })
        }).then(function (r) { if (!r.ok) throw new Error(); return r.blob(); })
            .then(function (b) {
                var name = String(title).replace(/[\\\/:*?"<>|]+/g, " ").trim() || "Project";
                if (VK.download) VK.download(b, name + ".xml");
                else { var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name + ".xml"; document.body.appendChild(a); a.click(); a.remove(); }
                VK.toast("Saved " + name + ".xml. Microsoft Project opens it with File › Open.", "success");
            })
            .catch(function () { VK.toast("The XML file couldn't be made. Please try again.", "error"); });
    });
})();
