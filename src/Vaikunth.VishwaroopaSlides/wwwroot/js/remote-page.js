/* The phone remote (Views/SlidesSuite/Remote.cshtml): talks to the show through /hubs/remote. ES5. */
(function () {
    "use strict";
    function $(id) { return document.getElementById(id); }
    var token = document.body.getAttribute("data-token"), t0 = Date.now(), size = 19, live = false, cur = {};
    var c = new signalR.HubConnectionBuilder().withUrl("/hubs/remote").withAutomaticReconnect([0, 1000, 2000, 5000, 5000, 10000, 10000, 30000]).configureLogging(signalR.LogLevel.None).build();
    function say(t) { $("say").textContent = t || ""; $("say").hidden = !t; }
    function draw(json) {
        try { cur = JSON.parse(json); } catch (e) { cur = {}; } $("deck").textContent = cur.deck || ""; if (cur.t0) t0 = Date.now() - cur.t0;
        $("no").textContent = cur.on ? (cur.ended ? "End of the show" : "Slide " + cur.no + " of " + cur.of) : "The show hasn't started";
        $("title").textContent = cur.on ? cur.title || "" : "Press Next to start the show"; $("notes").textContent = cur.on ? cur.notes || "No notes for this slide." : ""; $("notes").classList.toggle("none", !cur.notes); $("notes").scrollTop = 0; $("next").textContent = cur.on && cur.next ? "Next: " + cur.next : "";
    }
    c.on("state", draw); c.on("host", function (on) { say(on ? "" : "The computer lost its connection. It will come back by itself."); }); c.on("closed", function () { say("The remote was closed on the computer."); live = false; });
    function join() { return c.invoke("Join", token).then(function (s) { if (s == null) { say("This remote has ended. Scan the new code on the computer."); return; } live = true; say(""); draw(s); }); }
    c.onreconnecting(function () { live = false; say("Connecting again…"); }); c.onreconnected(join); c.onclose(function () { live = false; say("The connection ended. Open the page again."); });
    c.start().then(join).catch(function () { say("It couldn't connect. Check that the phone is online and open the page again."); });
    function cmd(x) { if (live) c.invoke("Cmd", x).catch(function () { }); }
    document.addEventListener("click", function (e) { var b = e.target.closest("[data-c]"); if (!b) return; cmd(b.getAttribute("data-c")); if (navigator.vibrate) navigator.vibrate(15); });
    $("time").addEventListener("click", function () { t0 = Date.now(); tick(); });
    function tick() { var s = cur.on ? Math.floor((Date.now() - t0) / 1000) : 0; $("time").textContent = Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2); } setInterval(tick, 500);
    function text(d) { size = Math.max(14, Math.min(40, size + d)); $("notes").style.fontSize = size + "px"; } $("bigger").addEventListener("click", function () { text(3); }); $("smaller").addEventListener("click", function () { text(-3); });
    var pad = $("pad"), last = 0;
    $("point").addEventListener("click", function () { pad.hidden = !pad.hidden; this.setAttribute("aria-pressed", String(!pad.hidden)); if (pad.hidden) cmd("pointerOff"); });
    function at(e) { var n = Date.now(); if (n - last < 45) return; last = n; var r = pad.getBoundingClientRect(), x = Math.max(0, Math.min(100, (e.clientX - r.left) / r.width * 100)), y = Math.max(0, Math.min(100, (e.clientY - r.top) / r.height * 100)); cmd("pointer:" + x.toFixed(1) + "," + y.toFixed(1)); }
    pad.addEventListener("pointerdown", function (e) { pad.setPointerCapture(e.pointerId); at(e); }); pad.addEventListener("pointermove", function (e) { if (e.buttons || e.pointerType === "touch") at(e); }); pad.addEventListener("pointerup", function () { cmd("pointerOff"); }); pad.addEventListener("pointercancel", function () { cmd("pointerOff"); });
    // the phone's screen stays on while it is the remote
    var lock = null; function awake() { if (navigator.wakeLock && !document.hidden) navigator.wakeLock.request("screen").then(function (l) { lock = l; }).catch(function () { }); } document.addEventListener("visibilitychange", awake); document.addEventListener("click", function () { if (!lock || lock.released) awake(); });
})();
