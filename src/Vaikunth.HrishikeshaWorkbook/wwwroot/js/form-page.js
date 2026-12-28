/* The form people fill in on a phone (Views/WorkbookSuite/Form.cshtml). Answers go to POST /form/{token}. ES5. */
(function () {
    "use strict";
    var f = document.getElementById("f"), done = document.getElementById("done"), send = document.getElementById("send"), err = document.getElementById("err"); if (!f) return;
    function value(box) {
        var t = box.getAttribute("data-type"), picks = box.querySelectorAll("input:checked");
        if (t === "many") return [].map.call(picks, function (p) { return p.value; }).join("|");
        if (box.querySelector("input[type=radio]")) return picks[0] ? picks[0].value : "";
        var el = box.querySelector("input,select,textarea"); return el ? el.value.trim() : "";
    }
    function check(box) {
        var v = value(box), t = box.getAttribute("data-type"), e = "", el = box.querySelector("input,select,textarea");
        if (!v && el && el.validity && el.validity.badInput) e = "Please check this.";
        else if (!v && box.getAttribute("data-req")) e = "Please answer this.";
        else if (v && t === "number" && !/^[-+]?[\d,]*\.?\d+$/.test(v)) e = "Please write a number.";
        else if (v && t === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v)) e = "Please check the email address.";
        else if (v && t === "phone" && !/^\+?[\d\s()-]{6,20}$/.test(v)) e = "Please check the phone number.";
        box.querySelector(".vkp-err").textContent = e; return !e;
    }
    f.addEventListener("change", function (e) { var b = e.target.closest("[data-q]"); if (b && b.querySelector(".vkp-err").textContent) check(b); });
    f.addEventListener("submit", function (e) {
        e.preventDefault(); err.textContent = ""; var boxes = f.querySelectorAll("[data-q]"), first = null, out = { website: f.elements.website.value };
        [].forEach.call(boxes, function (b) { if (!check(b) && !first) first = b; out[b.getAttribute("data-q")] = value(b); });
        if (first) { first.scrollIntoView({ block: "center", behavior: "smooth" }); var el = first.querySelector("input,select,textarea"); if (el) el.focus({ preventScroll: true }); return; }
        send.disabled = true; send.textContent = "Sending…";
        fetch(location.pathname, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "RequestVerificationToken": f.elements.__RequestVerificationToken.value }, body: JSON.stringify(out) })
            .then(function (r) { if (!r.ok) throw 0; return r.json(); })
            .then(function (r) { if (!r.ok) { err.textContent = r.error; return; } f.hidden = true; done.hidden = false; done.querySelector("h2").focus(); window.scrollTo(0, 0); })
            .catch(function () { err.textContent = "It wasn't sent. Check your connection and press Send again."; })
            .then(function () { send.disabled = false; send.textContent = "Send"; });
    });
    document.getElementById("again").addEventListener("click", function () { f.reset(); done.hidden = true; f.hidden = false; window.scrollTo(0, 0); });
})();
