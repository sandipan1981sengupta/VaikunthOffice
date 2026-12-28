/* The page the audience votes on (Views/SlidesSuite/Poll.cshtml). ES5. */
(function () {
    "use strict";
    var f = document.getElementById("f"), done = document.getElementById("done"), err = document.getElementById("err"), send = document.getElementById("send"), me = "";
    try { me = localStorage.getItem("vk-voter") || ""; } catch (e) { }
    if (!/^[A-Za-z0-9]{10,40}$/.test(me)) { me = ""; var b = new Uint8Array(20); crypto.getRandomValues(b); for (var i = 0; i < 20; i++) me += "abcdefghijkmnpqrstuvwxyz23456789".charAt(b[i] % 32); try { localStorage.setItem("vk-voter", me); } catch (e) { } }
    f.addEventListener("submit", function (e) {
        e.preventDefault(); err.textContent = ""; var picks = [].map.call(f.querySelectorAll("input[name=o]:checked"), function (x) { return +x.value; });
        if (!picks.length) { err.textContent = "Pick an answer first."; return; }
        send.disabled = true;
        fetch(location.pathname, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "RequestVerificationToken": f.elements.__RequestVerificationToken.value }, body: JSON.stringify({ voter: me, picks: picks }) })
            .then(function (r) { if (!r.ok) throw 0; return r.json(); })
            .then(function (r) {
                if (!r.ok) { err.textContent = r.error; return; } var most = Math.max.apply(null, r.votes.concat([1]));
                r.votes.forEach(function (n, i) { done.querySelector("[data-n='" + i + "']").textContent = n; done.querySelector("[data-b='" + i + "']").style.width = n / most * 100 + "%"; });
                document.getElementById("people").textContent = r.people + (r.people === 1 ? " person has voted." : " people have voted."); var hint = document.querySelector(".vkp-top p"); if (hint) hint.hidden = true; f.hidden = true; done.hidden = false; done.querySelector("h2").focus();
            }).catch(function () { err.textContent = "The vote wasn't sent. Check your connection and try again."; }).then(function () { send.disabled = false; });
    });
    document.getElementById("again").addEventListener("click", function () { var hint = document.querySelector(".vkp-top p"); if (hint) hint.hidden = false; done.hidden = true; f.hidden = false; });
})();
