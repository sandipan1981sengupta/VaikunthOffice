/* Vishwaroopa Slides · drawing a shape or text box by dragging, as in PowerPoint: pick it, the pointer becomes a cross,
   drag on the slide (Shift keeps it in proportion, or lines at 15° steps), or click once for the usual size. Esc cancels. */
(function () {
    "use strict";
    var SL = window.SL, pending = null, drag = null, ghost = null;
    SL.placeShape = function (k) {
        pending = k; SL.stopEdit(true); SL.select([]);
        SL.stage.classList.add("sl-placing");
        var nm = k === "__text" ? "a text box" : "the " + ((SL.SHAPES[k] || {}).name || "shape").toLowerCase();
        VK.toast("Drag on the slide to draw " + nm + ". Hold Shift to keep its proportions. Esc cancels.", "info", { duration: 3500 });
    };
    function cancel() { pending = null; drag = null; if (ghost) ghost.remove(); ghost = null; SL.stage.classList.remove("sl-placing"); }
    SL.cancelPlace = cancel;
    function px(p) { return { x: p.x / 100 * SL.W(), y: p.y / 100 * SL.H }; }
    function rect(a, b, shift, k) {
        var sh = SL.SHAPES[k] || {}, dx = b.x - a.x, dy = b.y - a.y;
        if (shift && !sh.line) { var r = sh.r || 1, w = Math.max(Math.abs(dx), Math.abs(dy) * r); dx = (dx < 0 ? -1 : 1) * w; dy = (dy < 0 ? -1 : 1) * w / r; }
        if (shift && sh.line) { var ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12), L = Math.hypot(dx, dy); dx = Math.cos(ang) * L; dy = Math.sin(ang) * L; }
        return { x1: a.x, y1: a.y, x2: a.x + dx, y2: a.y + dy };
    }
    function showGhost(r, line) {
        var sl = SL.slideEl(); if (!sl) return;
        if (!ghost) { ghost = document.createElement("div"); ghost.className = "sl-placeghost"; sl.appendChild(ghost); }
        if (line) {
            var L = Math.hypot(r.x2 - r.x1, r.y2 - r.y1), a = Math.atan2(r.y2 - r.y1, r.x2 - r.x1) * 180 / Math.PI;
            ghost.className = "sl-placeghost line"; ghost.style.cssText = "left:" + r.x1 + "px;top:" + (r.y1 - 1) + "px;width:" + L + "px;height:2px;transform-origin:0 50%;transform:rotate(" + a + "deg)";
        } else ghost.style.cssText = "left:" + Math.min(r.x1, r.x2) + "px;top:" + Math.min(r.y1, r.y2) + "px;width:" + Math.abs(r.x2 - r.x1) + "px;height:" + Math.abs(r.y2 - r.y1) + "px";
    }
    SL.stage.addEventListener("mousedown", function (e) {
        if (!pending || e.button !== 0) return;
        e.preventDefault(); e.stopPropagation();
        drag = { a: px(SL.pct(e)), k: pending };
    }, true);
    document.addEventListener("mousemove", function (e) {
        if (!drag) return;
        var r = rect(drag.a, px(SL.pct(e)), e.shiftKey, drag.k); drag.r = r;
        if (Math.hypot(r.x2 - r.x1, r.y2 - r.y1) > 3) showGhost(r, drag.k !== "__text" && (SL.SHAPES[drag.k] || {}).line);
    });
    document.addEventListener("mouseup", function () {
        if (!drag) return;
        var d = drag, r = d.r, k = d.k, W = SL.W(), H = SL.H; cancel();
        var moved = r && Math.hypot(r.x2 - r.x1, r.y2 - r.y1) > 6;
        if (k === "__text") {
            var tb = moved ? { x: Math.min(r.x1, r.x2), y: Math.min(r.y1, r.y2), w: Math.max(40, Math.abs(r.x2 - r.x1)), h: Math.max(30, Math.abs(r.y2 - r.y1)) } : { x: d.a.x, y: d.a.y, w: 300, h: 50 };
            var i = SL.addBox({ kind: "text", x: tb.x / W * 100, y: tb.y / H * 100, w: tb.w / W * 100, h: tb.h / H * 100, html: "", fontSize: 24 }); SL.startEdit(i); return;
        }
        var sh = SL.SHAPES[k] || SL.SHAPES.rect, box;
        if (sh.line) {
            if (!moved) r = { x1: d.a.x, y1: d.a.y, x2: d.a.x + 260, y2: d.a.y };
            var L = Math.hypot(r.x2 - r.x1, r.y2 - r.y1), cx = (r.x1 + r.x2) / 2, cy = (r.y1 + r.y2) / 2, ang = Math.atan2(r.y2 - r.y1, r.x2 - r.x1) * 180 / Math.PI;
            box = { kind: "shape", shape: k, x: (cx - L / 2) / W * 100, y: cy / H * 100 - 1, w: L / W * 100, h: 2, rot: Math.round(ang * 10) / 10, lineW: 3, fontSize: 20 };
        } else {
            var x, y, w, h;
            if (moved) { x = Math.min(r.x1, r.x2); y = Math.min(r.y1, r.y2); w = Math.max(8, Math.abs(r.x2 - r.x1)); h = Math.max(8, Math.abs(r.y2 - r.y1)); }
            else { var rr = sh.r || 1; w = 180; h = w / rr; if (h > 220) { h = 220; w = h * rr; } x = d.a.x; y = d.a.y; }
            box = { kind: "shape", shape: k, x: x / W * 100, y: y / H * 100, w: w / W * 100, h: h / H * 100, fontSize: Math.max(12, Math.min(28, Math.round(Math.min(w, h) / 6))) };
            if (sh.o) { box.fill = "none"; box.line = "var(--acc)"; box.lineW = 3; }
        }
        SL.addBox(box);
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && (pending || drag)) { e.preventDefault(); e.stopPropagation(); cancel(); } }, true);
    // starting another tool or a slide change ends placing
    var baseGo = SL.go; SL.go = function () { cancel(); return baseGo.apply(this, arguments); };
})();
