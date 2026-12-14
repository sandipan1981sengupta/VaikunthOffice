/* Vishwaroopa Slides · Merge Shapes (union, combine, fragment, intersect, subtract) and Edit Points.
   A shape can carry its own outline: b.d (path in a 0..100 box, even-odd) and b.pts ([[x,y],...] per ring, for editing).
   Merging uses polygon-clipping (MIT, vendored in lib/polygon-clipping, loaded only when needed). */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on;
    var LIB = "/_content/Vaikunth.VishwaroopaSlides/lib/polygon-clipping/polygon-clipping.umd.min.js";
    function lib() { return window.polygonClipping ? Promise.resolve(window.polygonClipping) : VK.loadScript(LIB).then(function () { return window.polygonClipping; }); }
    var NS = "http://www.w3.org/2000/svg", probe = null;
    function probeSvg() { if (!probe) { probe = document.createElementNS(NS, "svg"); probe.setAttribute("width", "0"); probe.setAttribute("height", "0"); probe.style.position = "absolute"; probe.style.left = "-9999px"; document.body.appendChild(probe); } return probe; }

    // ------------------------------------------------------------ a shape's outline as rings of points (0..100 box space)
    function subpaths(d) { return String(d).replace(/([Mm])/g, "|$1").split("|").filter(function (x) { return x.trim(); }); }
    function ringsOf(b) {
        if (b.pts) return b.pts.map(function (r) { return r.map(function (p) { return [p[0], p[1]]; }); });
        var sh = SL.SHAPES[b.shape] || SL.SHAPES.rect, d = b.d || sh.d;
        if (!d) { // CSS shapes: rect-like
            if (b.shape === "ellipse" || b.shape === "circle") { var r = []; for (var a = 0; a < 64; a++) r.push([50 + 50 * Math.cos(a / 64 * Math.PI * 2), 50 + 50 * Math.sin(a / 64 * Math.PI * 2)]); return [r]; }
            return [[[0, 0], [100, 0], [100, 100], [0, 100]]];
        }
        var svg = probeSvg(), out = [], rel = /^[a-z]/.test(String(d).trim()[0]);
        var parts = subpaths(d), pen = [0, 0];
        parts.forEach(function (part, k) {
            // a relative "m" continues from where the last part ended: let the browser work it out by drawing everything up to here
            var p = document.createElementNS(NS, "path"); svg.appendChild(p);
            var full = parts.slice(0, k + 1).join(" "), before = parts.slice(0, k).join(" ");
            p.setAttribute("d", full); var L = p.getTotalLength(), L0 = 0;
            if (before) { p.setAttribute("d", before); L0 = p.getTotalLength(); p.setAttribute("d", full); }
            var seg = L - L0, n = Math.max(8, Math.min(160, Math.round(seg / 2.2))), ring = [];
            for (var i = 0; i < n; i++) { var q = p.getPointAtLength(L0 + seg * i / n); ring.push([q.x, q.y]); }
            svg.removeChild(p);
            if (ring.length > 2) out.push(simplify(ring, .35));
        });
        return out;
    }
    // drop points that sit on a straight line between their neighbours
    function simplify(r, tol) {
        if (r.length < 5) return r; var out = [r[0]];
        for (var i = 1; i < r.length - 1; i++) { var a = out[out.length - 1], b = r[i], c = r[i + 1], cross = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1); if (cross > tol) out.push(b); }
        out.push(r[r.length - 1]); return out;
    }
    // box space → slide pixels (with turn and flips)
    function toSlide(b, rings) {
        var W = SL.W(), H = SL.H, x0 = b.x / 100 * W, y0 = b.y / 100 * H, w = b.w / 100 * W, h = b.h / 100 * H, cx = x0 + w / 2, cy = y0 + h / 2, a = (b.rot || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
        return rings.map(function (r) { return r.map(function (p) { var px = p[0], py = p[1]; if (b.flipH) px = 100 - px; if (b.flipV) py = 100 - py; var x = x0 + px / 100 * w - cx, y = y0 + py / 100 * h - cy; return [cx + x * ca - y * sa, cy + x * sa + y * ca]; }); });
    }
    function closeRing(r) { var a = r[0], z = r[r.length - 1]; return a[0] === z[0] && a[1] === z[1] ? r : r.concat([a]); }
    function asPoly(b) { return [toSlide(b, ringsOf(b)).map(closeRing)]; }   // one polygon whose rings are combined even-odd below
    function polyOf(b) {
        // rings of one shape: the first is the outline, the rest are holes (even-odd), merged with xor so any order works
        var rings = toSlide(b, ringsOf(b)).map(closeRing), pc = window.polygonClipping;
        return rings.slice(1).reduce(function (acc, r) { return pc.xor(acc, [[r]]); }, [[rings[0]]]);
    }

    // ------------------------------------------------------------ multipolygon (slide px) → a new box with its own path
    function boxFrom(mp, like) {
        var xs = [], ys = []; mp.forEach(function (poly) { poly.forEach(function (r) { r.forEach(function (p) { xs.push(p[0]); ys.push(p[1]); }); }); });
        if (!xs.length) return null;
        var W = SL.W(), H = SL.H, x1 = Math.min.apply(null, xs), x2 = Math.max.apply(null, xs), y1 = Math.min.apply(null, ys), y2 = Math.max.apply(null, ys), w = Math.max(1, x2 - x1), h = Math.max(1, y2 - y1);
        var pts = []; mp.forEach(function (poly) { poly.forEach(function (r) { pts.push(r.slice(0, -1).map(function (p) { return [+((p[0] - x1) / w * 100).toFixed(2), +((p[1] - y1) / h * 100).toFixed(2)]; })); }); });
        var b = { kind: "shape", shape: "custom", x: x1 / W * 100, y: y1 / H * 100, w: w / W * 100, h: h / H * 100, html: "", fontSize: like.fontSize || 20, pts: pts };
        ["fill", "line", "lineW", "color", "fx", "dash", "opacity"].forEach(function (k) { if (like[k] != null) b[k] = JSON.parse(JSON.stringify(like[k])); });
        b.d = pathOf(b); return b;
    }
    function pathOf(b) {
        return (b.pts || []).map(function (r) {
            if (!r.length) return "";
            if (b.smooth && r.length > 2) { // Catmull-Rom through the points, closed
                var n = r.length, d = "M" + r[0][0] + " " + r[0][1];
                for (var i = 0; i < n; i++) { var p0 = r[(i - 1 + n) % n], p1 = r[i], p2 = r[(i + 1) % n], p3 = r[(i + 2) % n]; d += "C" + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(2) + " " + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(2) + " " + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(2) + " " + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(2) + " " + p2[0] + " " + p2[1]; }
                return d + "Z";
            }
            return "M" + r.map(function (p) { return p[0] + " " + p[1]; }).join("L") + "Z";
        }).join("");
    }
    SL.customPath = pathOf;

    // ------------------------------------------------------------ Merge Shapes
    function shapesSel() { return SL.selBoxes().filter(function (b) { return b.kind === "shape" && !(SL.SHAPES[b.shape] && SL.SHAPES[b.shape].line); }); }
    on("mergeShapes", function (how) {
        VK.closeRibbonMenus();
        var list = shapesSel(); if (list.length < 2) { VK.toast("Select two or more shapes (Shift+click), then merge them."); return; }
        lib().then(function (pc) {
            var s = SL.slide(), order = list.slice().sort(function (a, b) { return s.boxes.indexOf(a) - s.boxes.indexOf(b); }), first = SL.selBoxes()[0], polys = order.map(polyOf), results = [];
            if (how === "union") results = [pc.union.apply(null, polys)];
            else if (how === "combine") results = [pc.xor.apply(null, polys)];
            else if (how === "intersect") results = [pc.intersection.apply(null, polys)];
            else if (how === "subtract") { var fi = order.indexOf(first), rest = polys.filter(function (p, i) { return i !== fi; }); results = [pc.difference.apply(null, [polys[fi]].concat(rest))]; }
            else if (how === "fragment") {
                var pieces = [polys[0]];
                for (var i = 1; i < polys.length; i++) {
                    var S = polys[i], next = [], covered = [];
                    pieces.forEach(function (p) { var a = pc.intersection(p, S), b = pc.difference(p, S); if (a.length) next.push(a); if (b.length) next.push(b); covered.push(p); });
                    var leftover = pc.difference.apply(null, [S].concat(covered)); if (leftover.length) next.push(leftover);
                    pieces = next;
                }
                // each separate area becomes its own shape
                pieces.forEach(function (mp) { mp.forEach(function (poly) { results.push([poly]); }); });
            }
            results = results.filter(function (mp) { return mp && mp.length; });
            if (!results.length) { VK.toast("Those shapes don't overlap, so there's nothing to keep.", "warning"); return; }
            SL.stopEdit(true); SL.mark();
            var at = Math.min.apply(null, order.map(function (b) { return s.boxes.indexOf(b); }));
            s.boxes = s.boxes.filter(function (b) { return order.indexOf(b) < 0; });
            var made = results.map(function (mp) { var nb = boxFrom(mp, first); nb.id = "m" + Math.random().toString(36).slice(2, 9); return nb; }).filter(Boolean);
            s.boxes.splice.apply(s.boxes, [at, 0].concat(made));
            SL.sel = made.map(function (b) { return s.boxes.indexOf(b); }); SL.commit();
        }).catch(function () { VK.toast("Merge Shapes couldn't load. Check the connection and try again.", "error"); });
    });
    // live preview while pointing at a merge choice: a dashed outline of the result
    var pvEl = null;
    document.addEventListener("mouseover", function (e) {
        var t = e.target.closest && e.target.closest('[data-cmd="mergeShapes"]'); if (!t || !window.polygonClipping) return;
        var list = shapesSel(); if (list.length < 2) return;
        var pc = window.polygonClipping, how = t.getAttribute("data-arg"), polys = list.map(polyOf), mp;
        try { mp = how === "union" ? pc.union.apply(null, polys) : how === "combine" ? pc.xor.apply(null, polys) : how === "intersect" ? pc.intersection.apply(null, polys) : how === "subtract" ? pc.difference.apply(null, polys) : pc.union.apply(null, polys); } catch (x) { return; }
        var d = ""; mp.forEach(function (poly) { poly.forEach(function (r) { d += "M" + r.map(function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join("L") + "Z"; }); });
        var sl = SL.stage.querySelector(".sl-slide"); if (!sl) return;
        if (!pvEl) { pvEl = document.createElementNS(NS, "svg"); pvEl.setAttribute("class", "sl-merge-pv"); }
        pvEl.setAttribute("viewBox", "0 0 " + SL.W() + " " + SL.H); pvEl.innerHTML = "<path d='" + d + "' fill-rule='evenodd'/>"; sl.appendChild(pvEl);
    });
    document.addEventListener("mouseout", function (e) { var t = e.target.closest && e.target.closest('[data-cmd="mergeShapes"]'); if (t && pvEl && pvEl.parentNode) pvEl.parentNode.removeChild(pvEl); });
    document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest('[data-cmd="mergeShapes"]') && pvEl && pvEl.parentNode) pvEl.parentNode.removeChild(pvEl); }, true);
    // load the library as soon as the menu is opened so the preview works on the first hover
    document.addEventListener("mousedown", function (e) { if (e.target.closest && e.target.closest(".vk-rmenu:has([data-cmd='mergeShapes'])")) lib().catch(function () { }); }, true);

    // ------------------------------------------------------------ Edit Points
    var ep = null;   // { i, b, el }
    on("editPoints", function () {
        var b = SL.box(); if (!b || b.kind !== "shape" || (SL.SHAPES[b.shape] && SL.SHAPES[b.shape].line)) { VK.toast("Select a shape first."); return; }
        VK.closeRibbonMenus(); SL.stopEdit(true);
        if (!b.pts) { SL.mark(); b.pts = ringsOf(b).map(function (r) { return r.map(function (p) { return [+p[0].toFixed(2), +p[1].toFixed(2)]; }); }); b.shape = "custom"; b.d = pathOf(b); SL.commit(); }
        ep = { i: SL.sel[0] }; draw(); VK.toast("Drag a point to move it. Double-click an edge to add a point; right-click a point to remove it. Esc when done.");
    });
    on("pointsSmooth", function () { var b = SL.box(); if (!b || !b.pts) { VK.toast("Use Edit points on the shape first."); return; } SL.mark(); b.smooth = !b.smooth; b.d = pathOf(b); SL.commit(); if (ep) draw(); });
    on("pointsDone", function () { stopEp(); });
    function stopEp() { ep = null; var o = document.querySelector(".sl-ep"); if (o) o.remove(); }
    function draw() {
        var old = document.querySelector(".sl-ep"); if (old) old.remove();
        if (!ep) return; var b = SL.slide().boxes[ep.i], el = SL.boxEl(ep.i); if (!b || !el || !b.pts) { stopEp(); return; }
        var o = document.createElement("div"); o.className = "sl-ep";
        var svg = "<svg viewBox='0 0 100 100' preserveAspectRatio='none'><path d='" + b.d + "' fill='none' class='sl-ep-path' vector-effect='non-scaling-stroke'/>";
        b.pts.forEach(function (r, ri) { r.forEach(function (p, pi) { var q = r[(pi + 1) % r.length]; svg += "<line class='sl-ep-edge' data-ri='" + ri + "' data-pi='" + pi + "' x1='" + p[0] + "' y1='" + p[1] + "' x2='" + q[0] + "' y2='" + q[1] + "' vector-effect='non-scaling-stroke'/>"; }); });
        svg += "</svg>";
        b.pts.forEach(function (r, ri) { r.forEach(function (p, pi) { svg += "<i class='sl-ep-pt' data-ri='" + ri + "' data-pi='" + pi + "' style='left:" + p[0] + "%;top:" + p[1] + "%'></i>"; }); });
        o.innerHTML = svg; el.appendChild(o);
    }
    var drag = null;
    document.addEventListener("mousedown", function (e) {
        var pt = e.target.closest && e.target.closest(".sl-ep-pt"); if (!pt || !ep) return;
        e.preventDefault(); e.stopPropagation();
        var b = SL.slide().boxes[ep.i]; if (e.button === 2) return;
        drag = { b: b, ri: +pt.getAttribute("data-ri"), pi: +pt.getAttribute("data-pi"), el: SL.boxEl(ep.i), snap: SL.state() };
    }, true);
    document.addEventListener("mousemove", function (e) {
        if (!drag) return; var r = drag.el.getBoundingClientRect(), b = drag.b, a = -(b.rot || 0) * Math.PI / 180;
        // undo the box's turn so the point follows the mouse
        var cx = r.left + r.width / 2, cy = r.top + r.height / 2, dx = e.clientX - cx, dy = e.clientY - cy, ux = dx * Math.cos(a) - dy * Math.sin(a), uy = dx * Math.sin(a) + dy * Math.cos(a);
        var el = drag.el, w = el.offsetWidth * (r.width / (el.getBoundingClientRect().width || 1)), sc = (SL.stage.querySelector(".sl-slide").getBoundingClientRect().width / SL.W());
        var px = 50 + ux / (b.w / 100 * SL.W() * sc) * 100, py = 50 + uy / (b.h / 100 * SL.H * sc) * 100;
        if (b.flipH) px = 100 - px; if (b.flipV) py = 100 - py;
        b.pts[drag.ri][drag.pi] = [+px.toFixed(2), +py.toFixed(2)]; b.d = pathOf(b);
        var svgP = drag.el.querySelector(".sl-svg path"); if (svgP) svgP.setAttribute("d", b.d);
        var h = drag.el.querySelector(".sl-ep-pt[data-ri='" + drag.ri + "'][data-pi='" + drag.pi + "']"); if (h) { h.style.left = px + "%"; h.style.top = py + "%"; }
        var pp = drag.el.querySelector(".sl-ep-path"); if (pp) pp.setAttribute("d", b.d);
    });
    document.addEventListener("mouseup", function () { if (!drag) return; var d = drag; drag = null; SL.mark(d.snap); normalise(d.b); SL.commit(); draw(); });
    // after editing, the box hugs the points again
    function normalise(b) {
        var xs = [], ys = []; b.pts.forEach(function (r) { r.forEach(function (p) { xs.push(p[0]); ys.push(p[1]); }); });
        var x1 = Math.min.apply(null, xs), x2 = Math.max.apply(null, xs), y1 = Math.min.apply(null, ys), y2 = Math.max.apply(null, ys);
        if (x1 >= -.01 && y1 >= -.01 && x2 <= 100.01 && y2 <= 100.01 && (x2 - x1) > 99 && (y2 - y1) > 99) return;
        var w = Math.max(1, x2 - x1), h = Math.max(1, y2 - y1), nx = b.x + x1 / 100 * b.w, ny = b.y + y1 / 100 * b.h, nw = b.w * w / 100, nh = b.h * h / 100;
        b.pts = b.pts.map(function (r) { return r.map(function (p) { return [+((p[0] - x1) / w * 100).toFixed(2), +((p[1] - y1) / h * 100).toFixed(2)]; }); });
        b.x = nx; b.y = ny; b.w = nw; b.h = nh; b.d = pathOf(b);
    }
    document.addEventListener("contextmenu", function (e) {
        var pt = e.target.closest && e.target.closest(".sl-ep-pt"); if (!pt || !ep) return;
        e.preventDefault(); e.stopPropagation(); var b = SL.slide().boxes[ep.i], r = b.pts[+pt.getAttribute("data-ri")];
        if (r.length <= 3) { VK.toast("A shape needs at least three points."); return; }
        SL.mark(); r.splice(+pt.getAttribute("data-pi"), 1); b.d = pathOf(b); SL.commit(); draw();
    }, true);
    document.addEventListener("dblclick", function (e) {
        var ed = e.target.closest && e.target.closest(".sl-ep-edge"); if (!ed || !ep) return;
        e.preventDefault(); e.stopPropagation();
        var b = SL.slide().boxes[ep.i], ri = +ed.getAttribute("data-ri"), pi = +ed.getAttribute("data-pi"), r = b.pts[ri], p = r[pi], q = r[(pi + 1) % r.length];
        SL.mark(); r.splice(pi + 1, 0, [+((p[0] + q[0]) / 2).toFixed(2), +((p[1] + q[1]) / 2).toFixed(2)]); b.d = pathOf(b); SL.commit(); draw();
    }, true);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && ep) { stopEp(); } });
    SL.refreshers.push(function () { if (ep) { if (SL.sel.length !== 1 || SL.sel[0] !== ep.i) stopEp(); else draw(); } });

    // ------------------------------------------------------------ export: our own outline as PowerPoint custom geometry
    SL.custGeom = function (b, wIn, hIn) {
        if (!b.pts || !b.pts.length) return null;
        var pts = [];
        b.pts.forEach(function (r) { r.forEach(function (p, i) { var o = { x: p[0] / 100 * wIn, y: p[1] / 100 * hIn }; if (i === 0) o.moveTo = true; pts.push(o); }); pts.push({ close: true }); });
        return pts;
    };
})();
