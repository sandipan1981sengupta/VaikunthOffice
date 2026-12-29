/* Vaikunth Desk · sensitivity labels inside the editors (Pages, Workbook, Slides). A chip beside "Saved" shows the
   file's label and changes it; the label's rules then apply: a coloured line and a marking in the status bar,
   a watermark over the work area, and no download, printing, copying or sharing where the label says so.
   The server checks downloads too (ComplianceController, EditorControllerBase). Own design. ES5. */
(function () {
    "use strict";
    var VK = window.VK; if (!VK) return;
    var C = window.VKComplyDoc = { label: null, labels: [], rules: {} };
    var chip, line, mark, wm, styleEl;

    function esc(t) { var d = document.createElement("div"); d.textContent = t == null ? "" : String(t); return d.innerHTML; }
    function token() { var t = document.querySelector('input[name="__RequestVerificationToken"]'); return t ? t.value : ""; }
    function post(url, body) {
        return fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", RequestVerificationToken: token() }, body: body == null ? "{}" : JSON.stringify(body) })
            .then(function (r) { return r.json().catch(function () { return { ok: false, error: "The server said " + r.status }; }); });
    }
    function cur() { var k = C.label; return C.labels.filter(function (l) { return l.key === k; })[0] || null; }
    function event(kind) { if (VK.docId) fetch("/compliance/doc/" + VK.docId + "/event?kind=" + kind, { method: "POST", headers: { RequestVerificationToken: token() } }); }
    C.can = function (what) { var l = cur(); return !l || !l["block" + what]; };

    // ---------------------------------------------------------------- what the label shows
    function paint() {
        var l = cur();
        // a plan without Compliance: only a label that does something is shown, and it can't be changed
        if (C.fixed && !(l && (l.blockDownload || l.blockCopy || l.blockPrint || l.blockShare || l.watermark || l.marking))) return;
        if (!chip) {
            var after = document.getElementById("saveState"); if (!after) return;
            chip = document.createElement("button"); chip.type = "button"; chip.className = "vkl-chip"; chip.setAttribute("aria-haspopup", "menu");
            chip.addEventListener("click", function (e) { e.stopPropagation(); menu(); });
            after.parentNode.insertBefore(chip, after.nextSibling);
        }
        chip.style.setProperty("--c", l ? l.color : "#94A3B8");
        chip.innerHTML = "<i class='fa fa-" + (l && (l.blockDownload || l.blockCopy) ? "lock" : "tag") + "'></i><span>" + esc(l ? l.name : "No label") + "</span>" + (C.fixed ? "" : "<i class='fa fa-caret-down'></i>");
        chip.title = l ? "Sensitivity: " + l.name + (l.description ? " | " + l.description : "") : "Sensitivity: this file has no label. Click to pick one.";
        chip.classList.toggle("none", !l);

        if (!line) { line = document.createElement("div"); line.className = "vkl-line"; document.body.appendChild(line); }
        line.style.background = l ? l.color : "transparent"; line.hidden = !l || l.rank <= 0;

        var host = document.querySelector(".vk-status .vk-status-left") || document.querySelector(".vk-status");
        if (host && !mark) { mark = document.createElement("span"); mark.className = "vkl-mark"; host.appendChild(mark); }
        if (mark) { mark.hidden = !l || !l.marking; mark.style.setProperty("--c", l ? l.color : "#94A3B8"); mark.innerHTML = l && l.marking ? "<i class='fa fa-bookmark'></i> " + esc(l.marking) : ""; }

        if (!wm) { wm = document.createElement("div"); wm.className = "vkl-wm"; wm.setAttribute("aria-hidden", "true"); document.body.appendChild(wm); }
        wm.hidden = !(l && l.watermark);
        if (l && l.watermark) {
            var text = (l.marking || l.name).toUpperCase(), who = (VK.me || "") + " · " + new Date().toLocaleDateString();
            var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='420' height='260'><g transform='rotate(-24 210 130)' font-family='Segoe UI,Arial,sans-serif' text-anchor='middle' fill='" + l.color + "'>" +
                "<text x='210' y='128' font-size='26' font-weight='700' opacity='.11'>" + esc(text) + "</text><text x='210' y='156' font-size='13' opacity='.10'>" + esc(who) + "</text></g></svg>";
            wm.style.backgroundImage = "url(\"data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg) + "\")";
            placeWm();
        }

        // printing off: the page prints a notice instead of the file
        if (!styleEl) { styleEl = document.createElement("style"); document.head.appendChild(styleEl); }
        styleEl.textContent = l && l.blockPrint ? "@media print { body > * { display: none !important; } body::after { content: 'This file is labelled " + l.name.replace(/'/g, "") + ". Printing is turned off.'; display: block; font: 600 20px sans-serif; padding: 40px; } }" : "";
        document.body.classList.toggle("vkl-nocopy", !!(l && l.blockCopy));
        document.querySelectorAll('[data-cmd="fileExport"],[data-cmd="fileToReader"]').forEach(function (b) { b.classList.toggle("vkl-off", !!(l && l.blockDownload)); });
        document.querySelectorAll('[data-cmd="share"]').forEach(function (b) { b.classList.toggle("vkl-off", !!(l && l.blockShare)); });
        document.querySelectorAll('[data-cmd="print"]').forEach(function (b) { b.classList.toggle("vkl-off", !!(l && l.blockPrint)); });
    }

    /** The watermark covers the work area only, under the ribbon. */
    function placeWm() {
        if (!wm || wm.hidden) return;
        var rb = document.querySelector(".vk-ribbon:not([hidden])") || document.querySelector(".vk-appbar"), r = rb && rb.getBoundingClientRect();
        wm.style.top = (r ? Math.round(r.bottom) : 0) + "px";
    }
    window.addEventListener("resize", placeWm);
    document.addEventListener("click", function () { setTimeout(placeWm, 60); }, true);

    // ---------------------------------------------------------------- choosing a label
    function menu() {
        if (C.fixed) { VK.toast("This label was set by your company. Changing labels isn't in your plan now."); return; }
        var old = document.querySelector(".vkl-menu"); if (old) { old.remove(); return; }
        var m = document.createElement("div"); m.className = "vkl-menu"; m.setAttribute("role", "menu");
        var list = C.labels.slice().sort(function (a, b) { return a.rank - b.rank; });
        m.innerHTML = "<div class='vkl-mh'>Sensitivity</div>" + list.map(function (l) {
            var lim = [l.watermark ? "watermark" : "", l.blockDownload ? "no download" : "", l.blockPrint ? "no printing" : "", l.blockCopy ? "no copying" : "", l.blockShare ? "no sharing" : ""].filter(Boolean).join(" · ");
            return "<button type='button' role='menuitemradio' aria-checked='" + (l.key === C.label) + "' data-k='" + esc(l.key) + "' style='--c:" + l.color + "'><span class='vkl-dot'></span><span><b>" + esc(l.name) + "</b><small>" + esc(l.description) + (lim ? "<em>" + esc(lim) + "</em>" : "") + "</small></span>" + (l.key === C.label ? "<i class='fa fa-check'></i>" : "") + "</button>";
        }).join("") + (C.mandatory ? "" : "<button type='button' data-k='' class='vkl-clear'><span class='vkl-dot'></span><span><b>No label</b></span>" + (!C.label ? "<i class='fa fa-check'></i>" : "") + "</button>") +
            (C.kept ? "<div class='vkl-kept'><i class='fa fa-lock'></i> " + esc(C.kept) + "</div>" : "");
        document.body.appendChild(m);
        var r = chip.getBoundingClientRect(); m.style.top = (r.bottom + 6) + "px"; m.style.left = Math.min(innerWidth - m.offsetWidth - 10, Math.max(10, r.left)) + "px";
        m.addEventListener("click", function (e) { var b = e.target.closest("[data-k]"); if (!b) return; m.remove(); choose(b.getAttribute("data-k") || null); });
        setTimeout(function () { var off = function (e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener("mousedown", off); } }; document.addEventListener("mousedown", off); }, 0);
    }
    function choose(key, reason) {
        var old = cur(), next = C.labels.filter(function (l) { return l.key === key; })[0] || null;
        if (key === C.label) return;
        var down = old && (!next || next.rank < old.rank);
        if (down && C.justify && reason == null) { ask(old, next, function (why) { choose(key, why); }); return; }
        post("/compliance/doc/" + VK.docId + "/label", { key: key, reason: reason || null }).then(function (j) {
            if (!j.ok) { VK.toast(j.error || "The label couldn't be changed.", "error"); return; }
            C.label = key; paint();
            VK.toast(next ? "Labelled " + next.name + "." : "Label taken off.", "success");
        });
    }
    function ask(old, next, done) {
        // the app's standard window (VK.splitWindow in vaikunth.js), like every other window in the editors
        var back = VK.splitWindow({ id: "vklAskDialog", cls: "vkl-ask-dialog", icon: "level-down", width: 480, title: "Lower the label?",
            sub: "Your company asks why. The reason is kept in the audit log.", tip: "A lower label can turn downloads, printing and copying back on.",
            body: "<p>From <span style='color:" + old.color + "'>" + esc(old.name) + "</span> to " + (next ? "<span style='color:" + next.color + "'>" + esc(next.name) + "</span>" : "no label") + ".</p>" +
                "<div class='vkl-why'>" + ["The file no longer has sensitive data", "It was labelled too high by mistake", "It has been approved for sharing"].map(function (t) { return "<label><input type='radio' name='vklwhy' value='" + esc(t) + "'> " + esc(t) + "</label>"; }).join("") +
                "<label><input type='radio' name='vklwhy' value=''> Other: <input class='vkl-other' maxlength='200'></label></div>",
            foot: "<span class='vk-dialog-hint'><kbd>Esc</kbd> closes</span><button type='button' class='vk-btn vk-btn-light' data-x>Cancel</button><button type='button' class='vk-btn vk-btn-primary' data-ok><i class='fa fa-check'></i> Change label</button>" });
        back.addEventListener("click", function (e) {
            if (e.target.closest("[data-ok]")) {
                var r = back.querySelector("input[name=vklwhy]:checked"), why = r ? (r.value || back.querySelector(".vkl-other").value.trim()) : "";
                if (!why) { VK.toast("Pick or type a reason."); return; }
                back.closeWin(); done(why);
            }
        });
    }

    // ---------------------------------------------------------------- the rules
    function stop(what, kind) { VK.toast("This file is labelled " + cur().name + ", so " + what + " is turned off.", "error"); event(kind); }
    var exportFile = VK.exportFile;
    VK.exportFile = function (btn) { if (!C.can("Download")) { stop("downloading", "download-blocked"); return Promise.resolve(); } return exportFile.apply(VK, arguments); };
    function wrap(cmd, what, kind, flag, after) {
        var h = VK.handlers[cmd];
        VK.on(cmd, function () { if (!C.can(flag)) { stop(what, kind); return; } if (after) after(); if (h) return h.apply(this, arguments); });
    }
    var nativePrint = window.print;
    window.print = function () { if (!C.can("Print")) { stop("printing", "print-blocked"); return; } event("print"); return nativePrint.call(window); };
    document.addEventListener("keydown", function (e) {
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === "p" || e.key === "P") && !C.can("Print")) { e.preventDefault(); e.stopPropagation(); stop("printing", "print-blocked"); }
    }, true);
    function noCopy(e) {
        if (C.can("Copy")) return;
        var t = e.target; if (t && t.closest && t.closest(".vkl-menu,.vkl-ask,#docTitle,.vk-dialog input,.vk-dialog textarea")) return;
        e.preventDefault(); stop("copying text out", "copy-blocked");
    }
    document.addEventListener("copy", noCopy, true);
    document.addEventListener("cut", noCopy, true);
    document.addEventListener("dragstart", function (e) { if (!C.can("Copy") && e.target && e.target.nodeType === 3) e.preventDefault(); }, true);

    function load() {
        if (!VK.docId) return;
        fetch("/compliance/doc/" + VK.docId, { headers: { Accept: "application/json" } }).then(function (r) { return r.json(); }).then(function (j) {
            if (!j || !j.ok) return;
            C.label = j.label; C.labels = j.labels || []; C.mandatory = j.mandatory; C.fixed = !j.canPick; C.justify = j.justify; C.kept = j.kept;
            paint();
            if (!C.label && C.mandatory) setTimeout(function () { VK.toast("Your company asks for a label on every file. Pick one.", "info"); menu(); }, 900);
        }).catch(function () { });
    }
    function start() {
        wrap("share", "sharing", "share-blocked", "Share");
        wrap("fileToReader", "making a PDF copy", "download-blocked", "Download");
        load();
    }
    if (document.readyState === "complete") setTimeout(start, 0); else window.addEventListener("load", function () { setTimeout(start, 0); });
})();
