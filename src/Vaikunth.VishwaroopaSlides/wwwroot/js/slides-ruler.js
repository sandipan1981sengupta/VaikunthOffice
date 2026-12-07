/* Vishwaroopa Slides · Draw › Ruler: a straight edge on the slide. Drag it to move it, turn it with the mouse wheel
   (5° a notch, 1° with Alt) or the ± buttons, and pen strokes that start near an edge follow the edge exactly. */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on;
    var R = { on: false, cx: 50, cy: 52, ang: 0 }, el = null, lock = null;
    var LEN = .82, TH = 64; // length as a share of the slide width; thickness in slide pixels

    function W() { return SL.W(); }
    function len() { return W() * LEN; }
    function ticks() {
        var L = len(), px = 96 / 2.54 * .75, out = "", n = Math.floor(L / px); // a centimetre at this slide size
        for (var i = 0; i <= n * 10; i++) {
            var x = i * px / 10; if (x > L - 2) break;
            var h = i % 10 === 0 ? 20 : i % 5 === 0 ? 13 : 7;
            out += "<line x1='" + x.toFixed(1) + "' y1='0' x2='" + x.toFixed(1) + "' y2='" + h + "'/>";
            if (i % 10 === 0 && i) out += "<text x='" + x.toFixed(1) + "' y='33'>" + (i / 10) + "</text>";
        }
        return "<svg class='sl-rl-ticks' width='" + L + "' height='" + TH + "'>" + out + "</svg>";
    }
    function place() {
        var old = SL.stage.querySelector(".sl-rulerbar"); if (old) old.remove(); el = null;
        if (!R.on) return;
        var L = len(), H = SL.H;
        el = document.createElement("div"); el.className = "sl-rulerbar";
        el.style.width = L + "px"; el.style.height = TH + "px";
        el.innerHTML = ticks() + "<span class='sl-rl-ang'></span><span class='sl-rl-btns'><button type='button' data-rot='-15' title='Turn left 15°'>−</button><button type='button' data-rot='0' title='Straight'>0°</button><button type='button' data-rot='15' title='Turn right 15°'>+</button></span>";
        SL.stage.appendChild(el);
        pos();
    }
    function pos() {
        if (!el) return;
        var L = len(), H = SL.H;
        el.style.left = (R.cx / 100 * W() - L / 2) + "px"; el.style.top = (R.cy / 100 * H - TH / 2) + "px";
        el.style.transform = "rotate(" + R.ang + "deg)";
        var a = ((R.ang % 360) + 360) % 360; a = a > 180 ? a - 360 : a;
        el.querySelector(".sl-rl-ang").textContent = Math.abs(Math.round(a)) + "°";
    }
    function turn(d, abs) { R.ang = abs ? d : Math.round((R.ang + d) * 10) / 10; R.ang = ((R.ang % 360) + 360) % 360; pos(); }
    var baseDraw = SL.drawStage;
    SL.drawStage = function () { var r = baseDraw.apply(this, arguments); place(); return r; };
    on("ruler", function () {
        R.on = !R.on; place();
        document.querySelectorAll('[data-cmd="ruler"]').forEach(function (b) { b.classList.toggle("on", R.on); });
        if (R.on) VK.toast("Drag the ruler to move it. Turn it with the mouse wheel (Alt for 1°). Pen strokes that start near an edge follow it.", "info", { duration: 5000 });
    });
    // drag, wheel, buttons
    document.addEventListener("mousedown", function (e) {
        var bar = e.target.closest && e.target.closest(".sl-rulerbar"); if (!bar || e.button !== 0) return;
        e.preventDefault(); e.stopPropagation();
        var rb = e.target.closest("[data-rot]");
        if (rb) { var v = +rb.getAttribute("data-rot"); if (v) turn(v); else turn(0, true); return; }
        var p0 = SL.pct(e), c0 = { x: R.cx, y: R.cy };
        bar.classList.add("drag");
        function mv(ev) { var p = SL.pct(ev); R.cx = Math.max(-20, Math.min(120, c0.x + p.x - p0.x)); R.cy = Math.max(-20, Math.min(120, c0.y + p.y - p0.y)); pos(); }
        function up() { bar.classList.remove("drag"); document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up); }
        document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up);
    }, true);
    document.addEventListener("wheel", function (e) {
        if (!R.on || !e.target.closest || !e.target.closest(".sl-rulerbar")) return;
        e.preventDefault(); turn((e.deltaY > 0 ? 1 : -1) * (e.altKey ? 1 : 5));
    }, { passive: false });
    /** Pen points (in % of the slide) snap to the ruler edge the stroke started near. first = the stroke's first point. */
    SL.rulerSnap = function (p, first) {
        if (!R.on) return p;
        var w = W(), H = SL.H, cx = R.cx / 100 * w, cy = R.cy / 100 * H, t = R.ang * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
        var x = p.x / 100 * w - cx, y = p.y / 100 * H - cy, u = x * c + y * s, v = -x * s + y * c, L = len();
        if (first) {
            lock = null;
            if (Math.abs(u) <= L / 2 + 10) { if (Math.abs(v + TH / 2) < 22) lock = -1; else if (Math.abs(v - TH / 2) < 22) lock = 1; }
        }
        if (!lock) return p;
        v = lock * (TH / 2 + 1); u = Math.max(-L / 2, Math.min(L / 2, u));
        return { x: (cx + u * c - v * s) / w * 100, y: (cy + u * s + v * c) / H * 100 };
    };
    SL.rulerState = R;
})();
