/* Slides opened from a link: shows them, and tells the sender how long each slide was on the screen. ES5. */
(function () {
    "use strict";
    var vw = document.getElementById("vw"), token = vw.getAttribute("data-token"), of = +vw.getAttribute("data-slides"), key = vw.querySelector("[name=__RequestVerificationToken]").value, cur = 1, since = Date.now(), name = "", on = false, visit = "";
    function $(id) { return document.getElementById(id); }
    var b = new Uint8Array(20), i; crypto.getRandomValues(b); for (i = 0; i < 20; i++) visit += "abcdefghijkmnpqrstuvwxyz23456789".charAt(b[i] % 32);
    function tell(first) {
        if (!on) return; var s = document.hidden && !first ? 0 : Math.round((Date.now() - since) / 1000); since = Date.now(); if (!s && !first) return;
        fetch("/view/" + token + "/seen", { method: "POST", keepalive: true, credentials: "same-origin", headers: { "Content-Type": "application/json", "RequestVerificationToken": key }, body: JSON.stringify({ visit: visit, slide: cur, seconds: Math.min(60, s), name: name }) }).catch(function () { });
    }
    function go(n) {
        if (n < 1 || n > of) return; if (on) tell(); cur = n; $("pic").src = "/view/" + token + "/" + n + ".jpg"; var t = document.querySelector("[data-n='" + n + "']"); $("pic").alt = t.querySelector("img").alt || "Slide " + n; $("no").textContent = n + " of " + of; $("prev").disabled = n === 1; $("next").disabled = n === of;
        [].forEach.call(document.querySelectorAll("[data-n]"), function (x) { if (x === t) x.setAttribute("aria-current", "true"); else x.removeAttribute("aria-current"); }); var st = $("strip"); st.scrollLeft = t.parentNode.offsetLeft - st.clientWidth / 2; since = Date.now(); if (n < of) new Image().src = "/view/" + token + "/" + (n + 1) + ".jpg"; tell(true);
    }
    function start() { on = true; $("show").hidden = false; go(1); }
    $("prev").addEventListener("click", function () { go(cur - 1); }); $("next").addEventListener("click", function () { go(cur + 1); }); $("strip").addEventListener("click", function (e) { var x = e.target.closest("[data-n]"); if (x) go(+x.getAttribute("data-n")); });
    var stage = document.querySelector(".vw-stage"); $("full").hidden = !stage.requestFullscreen; $("full").addEventListener("click", function () { stage.requestFullscreen(); }); stage.addEventListener("click", function (e) { var r = stage.getBoundingClientRect(); go(cur + (e.clientX < r.left + r.width / 3 ? -1 : 1)); });
    document.addEventListener("keydown", function (e) { if (!on || /INPUT/.test(e.target.tagName)) return; if (e.key === "ArrowRight" || e.key === "PageDown" || (e.key === " " && e.target.tagName !== "BUTTON")) { e.preventDefault(); go(cur + 1); } else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go(cur - 1); } });
    var x0 = null; stage.addEventListener("touchstart", function (e) { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true }); stage.addEventListener("touchend", function (e) { if (x0 == null) return; var d = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(d) > 45) { e.preventDefault(); go(cur + (d < 0 ? 1 : -1)); } });
    setInterval(function () { if (!document.hidden) tell(); }, 10000); document.addEventListener("visibilitychange", function () { if (document.hidden) { var s = Math.round((Date.now() - since) / 1000); if (s && on) { fetchHidden(s); } } else since = Date.now(); });
    function fetchHidden(s) { since = Date.now(); fetch("/view/" + token + "/seen", { method: "POST", keepalive: true, credentials: "same-origin", headers: { "Content-Type": "application/json", "RequestVerificationToken": key }, body: JSON.stringify({ visit: visit, slide: cur, seconds: Math.min(60, s), name: name }) }).catch(function () { }); }
    var who = $("who"); if (who) who.addEventListener("submit", function (e) { e.preventDefault(); name = $("name").value.trim(); if (name.length < 2) { $("err").textContent = "Please write your name."; return; } who.remove(); start(); }); else start();
})();
