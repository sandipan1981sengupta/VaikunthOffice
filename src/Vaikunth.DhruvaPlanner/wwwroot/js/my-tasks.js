/* Dhruva Planner · my tasks on the phone: % done, a note, a photo from the site. */
(function () {
    "use strict";
    var token = document.querySelector("#tok input[name=__RequestVerificationToken]").value;
    function one(el, s) { return el.querySelector(s); }
    /** Phone photos are 4 to 12 MB: made smaller here, so they go through on a slow network. */
    function smaller(file) {
        return new Promise(function (ok) {
            var url = URL.createObjectURL(file), im = new Image();
            im.onload = function () {
                var k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
                c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob(function (b) { ok(b && (b.size < file.size || !/jpe?g|png|webp/.test(file.type)) ? b : file); }, "image/jpeg", 0.82);
            };
            im.onerror = function () { URL.revokeObjectURL(url); ok(null); }; im.src = url;
        });
    }
    function said(text) { var d = document.createElement("div"); d.className = "mt-ok"; d.setAttribute("role", "status"); d.textContent = text; document.body.appendChild(d); setTimeout(function () { d.parentNode.removeChild(d); }, 3500); }
    [].forEach.call(document.querySelectorAll(".mt-task"), function (box) {
        var pct = null, photo = null, err = one(box, ".vkp-err"), btn = one(box, ".mt-send"), pic = one(box, ".mt-pic");
        [].forEach.call(box.querySelectorAll(".mt-pct button"), function (b) { b.addEventListener("click", function () { pct = +b.getAttribute("data-n"); [].forEach.call(box.querySelectorAll(".mt-pct button"), function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); }); });
        [].forEach.call(box.querySelectorAll("input[type=file]"), function (f) { f.addEventListener("change", function () { var file = f.files[0]; f.value = ""; if (!file) return; err.textContent = ""; smaller(file).then(function (b) { if (!b) { err.textContent = "This phone can't read that picture. Try another."; return; } photo = b; one(pic, "img").src = URL.createObjectURL(b); pic.hidden = false; }); }); });
        one(pic, "button").addEventListener("click", function () { photo = null; pic.hidden = true; });
        btn.addEventListener("click", function () {
            var fd = new FormData(), note = one(box, "textarea").value.trim(), stuck = one(box, ".mt-stuck input").checked;
            if (pct === null && !note && !photo && !stuck) { err.textContent = "Pick how far it is, write a note or add a photo."; return; }
            fd.append("__RequestVerificationToken", token); fd.append("doc", box.getAttribute("data-doc")); fd.append("task", box.getAttribute("data-task")); if (pct !== null) fd.append("progress", pct); fd.append("note", note); fd.append("stuck", stuck ? "true" : "false"); if (photo) fd.append("photo", photo, "photo.jpg");
            err.textContent = ""; btn.disabled = true; btn.textContent = "Sending…";
            fetch(location.pathname, { method: "POST", body: fd, credentials: "same-origin" }).then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (r) {
                if (!r.ok) { err.textContent = r.error; return; }
                said("Sent. Thank you."); setTimeout(function () { location.reload(); }, 900);
            }).catch(function () { err.textContent = "Not sent. Check your network and press Send again. Nothing you typed is lost."; }).then(function () { btn.disabled = false; btn.textContent = "Send update"; });
        });
    });
})();
