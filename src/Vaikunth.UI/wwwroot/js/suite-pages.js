/* Vaikunth Desk · the Approvals (/approvals), Brand kit (/brand) and AI help (/ai) pages. ES5. */
window.VKSuitePages = window.VKSuitePages || (function () {
    "use strict";
    var VK = window.VK;
    function $(id) { return document.getElementById(id); }
    function esc(s) { var d = document.createElement("div"); d.textContent = s == null ? "" : String(s); return d.innerHTML; }
    function post(url, body) {
        var t = document.querySelector('input[name="__RequestVerificationToken"]');
        return fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json", "RequestVerificationToken": t ? t.value : "" }, body: JSON.stringify(body) }).then(function (r) { if (!r.ok) throw new Error("The server said " + r.status); return r.json(); });
    }
    function fail(e) { VK.toast((e && e.message) || "That didn't work. Try again.", "error"); }
    function reload() { if (window.VKPanel && VKPanel.nav) VKPanel.nav(location.pathname + "?t=" + Date.now(), false); else location.reload(); }

    function approvals() {
        function answer(id, yes) {
            var card = document.querySelector('[data-appr="' + id + '"]'), box = card && card.querySelector("textarea"), note = box ? box.value.trim() : "";
            if (!yes && note.length < 3) { VK.toast("Write what must change first.", "warning"); if (box) box.focus(); return; }
            post("/approvals/answer", { id: id, approve: yes, note: note }).then(function (r) {
                if (!r.ok) { VK.toast(r.error, "error"); return; }
                VK.toast(yes ? "Approved. They have a message in their Inbox." : "Sent back. They have a message in their Inbox.", "success"); reload();
            }).catch(fail);
        }
        VK.on("apprYes", function (id) { answer(id, true); });
        VK.on("apprNo", function (id) { answer(id, false); });
        VK.on("apprCancel", function (id) { post("/approvals/cancel", { id: id }).then(function (r) { VK.toast(r.ok ? "Taken back." : "It was already answered.", r.ok ? "success" : "warning"); reload(); }).catch(fail); });
    }

    function brand() {
        var d = JSON.parse($("bkLogoData").textContent || "{}"), logo = d.logo || "", ratio = d.ratio || 1, timer;
        function val(id) { var e = $(id); return e ? (e.type === "checkbox" ? e.checked : e.value) : ""; }
        function hidden(name) { var e = document.querySelector('#brandPage [name="' + name + '"]:not([type=checkbox])'); return e ? e.value : ""; }
        function radio(n) { var e = document.querySelector('#brandPage input[name="' + n + '"]:checked'); return e ? e.value : ""; }
        function kit() {
            return { on: val("bkOn"), company: hidden("Company"), tagline: hidden("Tagline"), phone: hidden("Phone"), email: hidden("Email"), web: hidden("Web"), gstin: hidden("Gstin"), address: hidden("Address"), footer: hidden("Footer"),
                logo: logo, logoRatio: ratio, primary: val("bkPrimary"), accent: val("bkAccent"), fonts: hidden("Fonts") || "modern", letterhead: radio("bkLetterhead") || "left",
                onPages: val("bkOnPages"), onSlides: val("bkOnSlides"), onWorkbook: val("bkOnWorkbook"), onPlanner: val("bkOnPlanner"), onCanvas: val("bkOnCanvas"), sheetTop: val("bkSheetTop") };
        }
        var FF = { modern: "Inter, 'Segoe UI', sans-serif", classic: "Georgia, serif", clean: "'Segoe UI', sans-serif", friendly: "'Trebuchet MS', sans-serif", book: "'Palatino Linotype', Palatino, serif", report: "Calibri, 'Segoe UI', sans-serif" };
        function draw() {
            var k = kit(); if (!$("bkPaper")) return;
            var ff = FF[k.fonts] || FF.modern;
            post("/brand/preview", k).then(function (r) {
                if (!$("bkPaper")) return;
                $("bkPaper").style.fontFamily = ff;
                $("bkPaper").innerHTML = r.ok ? r.html + "<h4 style='color:" + k.primary + "'>Quotation</h4><p>Dear customer, thank you for your enquiry. Here is our offer.</p><footer>" + esc(k.footer || "") + "</footer>" : "<p>" + esc(r.error) + "</p>";
            }).catch(function () { });
            $("bkSlide").style.fontFamily = ff;
            $("bkSlide").innerHTML = "<b style='color:" + k.primary + "'>Project review</b><i style='background:" + k.accent + "'></i><span>" + esc(k.company) + "</span>" + (logo ? "<img src='" + logo + "' alt=''>" : "");
            $("bkSheet").innerHTML = [60, 92, 74, 48, 84].map(function (h, i) { return "<span style='height:" + h + "%;background:" + (i % 2 ? k.accent : k.primary) + "'></span>"; }).join("");
        }
        function soon() { clearTimeout(timer); timer = setTimeout(draw, 250); }
        $("brandPage").addEventListener("input", soon); $("brandPage").addEventListener("change", soon);
        // the logo is made at most 480 pixels wide in the browser, so files stay small
        $("bkLogo").addEventListener("change", function () {
            var f = this.files && this.files[0]; if (!f) return;
            var img = new Image(), url = URL.createObjectURL(f);
            img.onload = function () {
                var k = Math.min(1, 480 / img.naturalWidth, 320 / img.naturalHeight), c = document.createElement("canvas");
                c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
                c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
                logo = c.toDataURL("image/png"); ratio = c.width / c.height; $("bkLogoOff").hidden = false; draw();
            };
            img.onerror = function () { VK.toast("That picture couldn't be read. Use a PNG or JPG.", "error"); };
            img.src = url;
        });
        VK.on("brandLogoOff", function () { logo = ""; ratio = 1; $("bkLogoOff").hidden = true; $("bkLogo").value = ""; if (VK.fileRefresh) VK.fileRefresh(); draw(); });
        VK.on("brandSave", function () { post("/brand", kit()).then(function (r) { VK.toast(r.ok ? "Saved. New files use your brand kit from now on." : r.error, r.ok ? "success" : "error"); }).catch(fail); });
        draw();
    }
    /** AI help (/ai): the switch saves by itself. */
    function aiHelp() {
        var box = $("aiOn"); if (!box) return;
        function best() { var r = document.querySelector("#aiPage input[name=aiModel]:checked"); return !!r && r.value === "best"; }
        [].forEach.call(document.querySelectorAll("#aiPage input[name=aiModel]"), function (r) {
            r.addEventListener("change", function () { post("/ai", { on: box.checked, best: best() }).then(function (a) { VK.toast(a.ok ? "Saved." : a.error, a.ok ? "success" : "error"); }).catch(fail); });
        });
        box.addEventListener("change", function () {
            var on = box.checked;
            post("/ai", { on: on, best: best() }).then(function (r) { if (!r.ok) box.checked = !on; VK.toast(r.ok ? on ? "AI help is on for your company." : "AI help is off for your company." : r.error, r.ok ? "success" : "error"); }).catch(function (e) { box.checked = !on; fail(e); });
        });
    }
    return { approvals: approvals, brand: brand, aiHelp: aiHelp };
})();
