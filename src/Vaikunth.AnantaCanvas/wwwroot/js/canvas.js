/* Ananta Canvas · the drawing screen: showing the page, choosing, moving, sizing, turning, joining and typing.
   Works with a mouse, a pen and fingers. Commands come from the ribbon (data-cmd) through VK.on. ES5. */
(function () {
    "use strict";
    var CV = window.CV, VK = window.VK, R = CV.r, esc = CV.esc;
    var $ = function (id) { return document.getElementById(id); }, view = $("cvView"), stage = $("cvStage"), svg = $("cvSvg"), over = $("cvOver"), NS = "http://www.w3.org/2000/svg";
    CV.$ = $; CV.sel = []; CV.tool = "select"; CV.zoom = 1; CV.editing = null;
    var PADX = 420, PADY = 320;                                              // grey room round the page, px on the screen
    CV.show = { grid: 1, rulers: 1, snap: 1, guides: 1, glue: 1, points: 0, mini: 0, breaks: 0 };
    try { var sv = JSON.parse(localStorage.getItem("vk-cv-show") || "{}"); for (var sk in sv) CV.show[sk] = sv[sk]; } catch (x) { }
    CV.keepShow = function () { try { localStorage.setItem("vk-cv-show", JSON.stringify(CV.show)); } catch (x) { } };
    CV.readOnly = false;

    // ============================================================ showing the page
    var cache = {}, order = "", box = document.createElementNS(NS, "g");
    function node(html) { box.innerHTML = html; return box.firstChild; }
    CV.pad = function () { return VK.isPhone && VK.isPhone() ? [60, 80] : [PADX, PADY]; };
    function sizeStage() {
        var pg = CV.page(), z = CV.zoom, p = CV.pad(), w = pg.w * z + p[0] * 2, h = pg.h * z + p[1] * 2;
        stage.style.width = w + "px"; stage.style.height = h + "px";
        [svg, over].forEach(function (s) { s.setAttribute("width", w); s.setAttribute("height", h); });
        svg.setAttribute("viewBox", [-p[0] / z, -p[1] / z, w / z, h / z].map(R).join(" "));
    }
    function backHtml(pg) {
        var g = pg.grid || 24, z = CV.zoom, o = "<g id='cvBack'><rect x='" + 3 / z + "' y='" + 4 / z + "' width='" + pg.w + "' height='" + pg.h + "' fill='#1A2040' fill-opacity='.13'/>", bk = pg.under ? CV.by(CV.doc.pages, pg.under) : null;
        CV.drawing = pg; o += CV.pageBack(bk && !pg.bg ? { w: pg.w, h: pg.h, bg: bk.bg, br: pg.br || bk.br } : pg); CV.drawing = null;
        if (CV.show.grid && z > .3) { var dark = CV.lum(CV.theme().page || "#FFFFFF") < .4; o += "<defs><pattern id='cvGrid' width='" + g + "' height='" + g + "' patternUnits='userSpaceOnUse'><circle cx='" + 0 + "' cy='" + 0 + "' r='" + R(1.1 / Math.min(1.4, Math.max(.6, z))) + "' fill='" + (dark ? "#FFFFFF" : "#8C95BF") + "' fill-opacity='.55'/><circle cx='" + g + "' cy='0' r='1.1' fill='#8C95BF' fill-opacity='.55'/><circle cx='0' cy='" + g + "' r='1.1' fill='#8C95BF' fill-opacity='.55'/><circle cx='" + g + "' cy='" + g + "' r='1.1' fill='#8C95BF' fill-opacity='.55'/></pattern></defs><rect width='" + pg.w + "' height='" + pg.h + "' fill='url(#cvGrid)'/>"; }
        if (CV.show.breaks) { var pw = CV.printPage ? CV.printPage() : CV.A4; for (var x = pw.w; x < pg.w; x += pw.w) o += "<path d='M" + x + " 0V" + pg.h + "' stroke='#8C95BF' stroke-dasharray='8 6'/>"; for (var y = pw.h; y < pg.h; y += pw.h) o += "<path d='M0 " + y + "H" + pg.w + "' stroke='#8C95BF' stroke-dasharray='8 6'/>"; }
        o += "</g>";
        if (bk && bk !== pg) { o += "<g id='cvUnder' opacity='1' pointer-events='none'>"; CV.each(bk, function (it, s) { o += s.replace(/data-id=/g, "data-bk="); }); o += "</g>"; }
        return o;
    }
    var backKey = "";
    CV.render = function (full) {
        var pg = CV.page(), list = [], ids = [], next = {}, bk = pg.under ? CV.by(CV.doc.pages, pg.under) : null;
        sizeStage();
        CV.each(pg, function (o, html) { list.push([o.id, html]); ids.push(o.id); });
        var key = ids.join(), bh = CV.json([pg.id, pg.w, pg.h, pg.bg, pg.br, pg.grid, CV.doc.theme, CV.doc.own, CV.zoom > .3, CV.show.grid, CV.show.breaks, CV.pi, CV.doc.pages.length, bk ? bk : 0, ($("docTitle") || {}).value, CV.doc.print]) + CV.zoom.toFixed(1);
        if (full || key !== order || backKey !== bh) {
            svg.innerHTML = backHtml(pg) + "<g id='cvItems'>" + list.map(function (q) { next[q[0]] = q[1]; return q[1]; }).join("") + "</g>";
        } else {
            var g = $("cvItems"), i;
            for (i = 0; i < list.length; i++) { next[list[i][0]] = list[i][1]; if (cache[list[i][0]] !== list[i][1]) g.replaceChild(node(list[i][1]), g.childNodes[i]); }
        }
        cache = next; order = key; backKey = bh; CV.overlay(); if (CV.afterRender) CV.afterRender();
    };
    /** While things move: only the moved shapes and their lines are drawn again. */
    CV.renderSome = function (ids) {
        var pg = CV.page(), g = $("cvItems"), set = {}; ids.forEach(function (i) { set[i] = 1; }); if (!g) return;
        delete pg._bx; delete pg._at; CV.drawing = pg; pg.lines.forEach(function (l) { if (set[l.id] || set[l.a.s] || set[l.b.s]) { delete l._p; delete l._j; set[l.id] = 1; } });
        var items = CV.items(pg); if (items.length !== g.childNodes.length) { CV.drawing = null; CV.render(true); return; }
        items.forEach(function (o, i) { if (!set[o.id]) return; var h = o.a ? CV.lineSvg(o, pg) : CV.shapeSvg(o); if (cache[o.id] !== h) { cache[o.id] = h; g.replaceChild(node(h), g.childNodes[i]); } });
        CV.drawing = null; CV.overlay();
    };
    CV.scr = function (x, y) { var p = CV.pad(); return { x: x * CV.zoom + p[0], y: y * CV.zoom + p[1] }; };
    CV.at = function (e) { var r = stage.getBoundingClientRect(), p = CV.pad(); return { x: (e.clientX - r.left - p[0]) / CV.zoom, y: (e.clientY - r.top - p[1]) / CV.zoom }; };

    // ============================================================ what is chosen
    CV.get = function (id) { var pg = CV.page(); return CV.by(pg.shapes, id) || CV.by(pg.lines, id); };
    CV.selected = function () { return CV.sel.map(CV.get).filter(Boolean); };
    CV.selShapes = function () { return CV.selected().filter(function (o) { return !o.a; }); };
    CV.selLines = function () { return CV.selected().filter(function (o) { return o.a; }); };
    CV.select = function (ids, add) {
        ids = ids == null ? [] : [].concat(ids); if (add) { ids = CV.sel.filter(function (i) { return ids.indexOf(i) < 0; }).concat(ids.filter(function (i) { return CV.sel.indexOf(i) < 0; })); }
        CV.sel = ids.filter(function (i) { return CV.get(i); }); CV.overlay(); if (CV.onSelect) CV.onSelect();
    };
    function groupOf(o, deep) { if (!o.g) return null; var p = o.g.split("/"); return p.slice(0, (deep || 0) + 1).join("/"); }
    function members(g) { var pg = CV.page(); return pg.shapes.concat(pg.lines).filter(function (o) { return o.g && (o.g === g || o.g.indexOf(g + "/") === 0); }).map(function (o) { return o.id; }); }
    CV.withGroup = function (o) { return o.g && CV.inside !== groupOf(o) ? members(groupOf(o)) : [o.id]; };

    /** Everything that travels along: what sits in chosen areas and lanes. */
    CV.carried = function (list) {
        var pg = CV.page(), set = {}, out = []; list.forEach(function (s) { set[s.id] = 1; out.push(s); });
        list.forEach(function (s) { if (!CV.def(s).box || s.a) return; var b = CV.box(s), room = CV.def(s).role === "room"; pg.shapes.forEach(function (o) { if (set[o.id] || CV.locked(o)) return; var c = CV.center(o); if (c.x > b.x && c.x < b.x + b.w && c.y > b.y && c.y < b.y + b.h && o.w * o.h < s.w * s.h || (room && Math.abs(c.x - b.x) < 8 && c.y > b.y && c.y < b.y + b.h)) { set[o.id] = 1; out.push(o); } }); });
        return out;
    };

    // ------------------------------------------------------------ the frame, handles and guides on top
    var guides = [], ghost = "", hoverPts = null;
    CV.setGhost = function (h) { ghost = h || ""; CV.overlay(); };
    function T(x, y) { var p = CV.scr(x, y); return R(p.x) + " " + R(p.y); }
    CV.overlay = function () {
        var pg = CV.page(), o = "", sel = CV.selected(), z = CV.zoom, one = sel.length === 1 ? sel[0] : null, touch = VK.isPhone && VK.isPhone(), hs = touch ? 8 : 4.5;
        if (CV.show.guides) (pg.guides || []).forEach(function (g, i) { var p = CV.scr(g.p, g.p); o += "<path class='cv-guide' data-h='guide' data-i='" + i + "' d='" + (g.o === "v" ? "M" + p.x + " 0V" + over.getAttribute("height") : "M0 " + p.y + "H" + over.getAttribute("width")) + "'/>"; });
        if (CV.under) o += CV.under();
        sel.forEach(function (s) {
            if (s.a) { if (s !== one) o += "<path class='cv-selline' d='" + CV.route(s, pg).map(function (p, i) { return (i ? "L" : "M") + T(p[0], p[1]); }).join("") + "'/>"; return; }
            var p = CV.scr(s.x, s.y), w = s.w * z, h = s.h * z; o += "<g transform='translate(" + R(p.x) + " " + R(p.y) + ") rotate(" + (s.r || 0) + " " + R(w / 2) + " " + R(h / 2) + ")'><rect class='cv-ring" + (sel.length > 1 ? " cv-ring2" : "") + (CV.locked(s) ? " cv-lock" : "") + "' x='-4' y='-4' width='" + R(w + 8) + "' height='" + R(h + 8) + "' rx='5'/></g>";
        });
        if (!CV.editing && !CV.readOnly) {
            if (one && one.a) {
                var pts = CV.route(one, pg);
                o += "<path class='cv-selline' d='" + (one.k === "curve" ? "" : pts.map(function (p, i) { return (i ? "L" : "M") + T(p[0], p[1]); }).join("")) + "'/>";
                if (!CV.locked(one)) {
                    if (one.k === "elbow" || !one.k) { for (var i = 1; i < pts.length; i++) { var a = pts[i - 1], b = pts[i], len = (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])) * z; if (len < 26) continue; var hz = Math.abs(a[1] - b[1]) < .5; o += "<rect data-h='seg' data-i='" + i + "' class='cv-seg' x='-" + (hz ? 7 : 3.5) + "' y='-" + (hz ? 3.5 : 7) + "' width='" + (hz ? 14 : 7) + "' height='" + (hz ? 7 : 14) + "' rx='3.5' transform='translate(" + T((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) + ")' style='cursor:" + (hz ? "ns" : "ew") + "-resize'/>"; } }
                    else { for (i = 1; i < pts.length; i++) o += "<circle data-h='mid' data-i='" + i + "' class='cv-seg' r='4.5' transform='translate(" + (one.k === "curve" && pts.length === 2 ? (function () { var m = CV.along(one, pg, .5); return T(m.x, m.y); })() : T((pts[i - 1][0] + pts[i][0]) / 2, (pts[i - 1][1] + pts[i][1]) / 2)) + ")'/>"; for (i = 1; i < pts.length - 1; i++) o += "<rect data-h='pt' data-i='" + i + "' class='cv-hd' x='-5' y='-5' width='10' height='10' rx='2' transform='translate(" + T(pts[i][0], pts[i][1]) + ")'/>"; }
                    [["a", pts[0]], ["b", pts[pts.length - 1]]].forEach(function (q) { o += "<circle data-h='end' data-e='" + q[0] + "' class='cv-end" + (one[q[0]].s ? " on" : "") + "' r='" + (touch ? 10 : 6.5) + "' transform='translate(" + T(q[1][0], q[1][1]) + ")'/>"; });
                }
            } else if (sel.length && CV.selShapes().length && !CV.selShapes().every(function (s) { return CV.locked(s); })) {
                var shapes = CV.selShapes(), f = shapes.length === 1 && sel.length === 1 ? shapes[0] : null, b2 = f ? { x: f.x, y: f.y, w: f.w, h: f.h } : CV.bounds(sel, pg), q = CV.scr(b2.x, b2.y), W = b2.w * z, H = b2.h * z;
                o += "<g transform='translate(" + R(q.x) + " " + R(q.y) + ") rotate(" + ((f && f.r) || 0) + " " + R(W / 2) + " " + R(H / 2) + ")'>" + (f ? "" : "<rect class='cv-many' x='-8' y='-8' width='" + R(W + 16) + "' height='" + R(H + 16) + "'/>");
                [["nw", 0, 0], ["n", .5, 0], ["ne", 1, 0], ["e", 1, .5], ["se", 1, 1], ["s", .5, 1], ["sw", 0, 1], ["w", 0, .5]].forEach(function (k) { if ((k[1] === .5 && W < 44) || (k[2] === .5 && H < 44)) return; var m = f ? 4 : 8, x = k[1] * W + (k[1] === 0 ? -m : k[1] === 1 ? m : 0), y = k[2] * H + (k[2] === 0 ? -m : k[2] === 1 ? m : 0); o += "<rect data-h='size' data-k='" + k[0] + "' class='cv-hd' x='" + R(x - hs) + "' y='" + R(y - hs) + "' width='" + hs * 2 + "' height='" + hs * 2 + "' rx='2.5' style='cursor:" + k[0] + "-resize'/>"; });
                o += "<path class='cv-stem' d='M" + R(W / 2) + " -" + (f ? 5 : 9) + "V-26'/><circle data-h='turn' class='cv-turn' cx='" + R(W / 2) + "' cy='-32' r='" + (touch ? 10 : 7) + "'/>";
                if (f && f.lanes && f.lanes.length) CV.laneRects(f).forEach(function (r, i) { if (i) o += "<rect data-h='lane' data-i='" + i + "' x='" + R(r.x * z - (f.v ? 4 : 0)) + "' y='" + R(r.y * z - (f.v ? 0 : 4)) + "' width='" + R(f.v ? 8 : r.w * z) + "' height='" + R(f.v ? r.h * z : 8) + "' fill='transparent' style='cursor:" + (f.v ? "ew" : "ns") + "-resize'/>"; });
                o += "</g>";
                if (f && CV.tool === "select" && !CV.def(f).box && !CV.def(f).free && !CV.def(f).lineOnly && !drag) {
                    var pt = CV.points(f).slice(0, 4), D = [[0, -1], [1, 0], [0, 1], [-1, 0]];
                    pt.forEach(function (p, i) { var s = CV.scr(p.x, p.y), d = D[p.d], far = p.d === 0 ? 54 : p.d === 2 && CV.def(f).tb && CV.plain(f) ? 44 : 24; o += "<g class='cv-add' data-h='add' data-d='" + p.d + "' data-i='" + i + "' transform='translate(" + R(s.x + d[0] * far) + " " + R(s.y + d[1] * far) + ") rotate(" + (p.d * 90 - 90) + ")'><circle r='" + (touch ? 14 : 10) + "'/><path d='M-3.5 -4L3 0L-3.5 4'/></g>"; });
                }
            }
        }
        if (hoverPts) hoverPts.p.forEach(function (p, i) { o += "<circle class='cv-cp" + (hoverPts.on === i ? " on" : "") + "' r='" + (hoverPts.on === i ? 6 : 4) + "' transform='translate(" + T(p.x, p.y) + ")'/>"; });
        else if (CV.show.points) pg.shapes.forEach(function (s) { if (CV.hidden(s) || CV.def(s).box) return; CV.points(s).forEach(function (p) { o += "<circle class='cv-cp' r='3' transform='translate(" + T(p.x, p.y) + ")'/>"; }); });
        if (hoverPts && hoverPts.s) { var hb = CV.box(hoverPts.s), h0 = CV.scr(hb.x, hb.y); o += "<rect class='cv-target' x='" + R(h0.x - 5) + "' y='" + R(h0.y - 5) + "' width='" + R(hb.w * z + 10) + "' height='" + R(hb.h * z + 10) + "' rx='6'/>"; }
        guides.forEach(function (g) { var a = CV.scr(g[0], g[1]), b = CV.scr(g[2], g[3]); o += "<path class='cv-snap' d='M" + R(a.x) + " " + R(a.y) + "L" + R(b.x) + " " + R(b.y) + "'/>"; if (g[4]) o += "<text class='cv-snaptx' x='" + R((a.x + b.x) / 2) + "' y='" + R((a.y + b.y) / 2 - 5) + "'>" + esc(g[4]) + "</text>"; });
        if (CV.over) o += CV.over();
        over.innerHTML = o + ghost;
    };

    // ============================================================ zoom, scroll, fit
    VK.setZoom = function (z, at) {
        z = Math.max(10, Math.min(400, Math.round(z))); var r = view.getBoundingClientRect(), old = CV.zoom, p = CV.pad(), mx = at ? at.x - r.left : r.width / 2, my = at ? at.y - r.top : r.height / 2, px = (view.scrollLeft + mx - p[0]) / old, py = (view.scrollTop + my - p[1]) / old;
        VK.zoom = z; CV.zoom = z / 100; var s = document.querySelector("input[type=range][data-cmd=zoom]"); if (s) s.value = Math.min(200, z); var v = $("zoomVal"); if (v) v.textContent = z + "%";
        CV.render(); view.scrollLeft = px * CV.zoom + p[0] - mx; view.scrollTop = py * CV.zoom + p[1] - my; CV.rulers(); if (CV.placeEdit) CV.placeEdit();
    };
    VK.onZoom = function (z) { if (Math.abs(z - CV.zoom) > .001) { CV.zoom = z; CV.render(); CV.rulers(); } };
    VK.on("zoomIn", function () { VK.setZoom(VK.zoom * 1.2); }); VK.on("zoomOut", function () { VK.setZoom(VK.zoom / 1.2); });
    CV.fit = function (what) {
        var pg = CV.page(), b = what === "sel" && CV.sel.length ? CV.bounds(CV.selected(), pg) : what === "all" && pg.shapes.length ? CV.bounds(pg.shapes, pg) : { x: 0, y: 0, w: pg.w, h: pg.h }, r = view.getBoundingClientRect(), m = VK.isPhone && VK.isPhone() ? 12 : 30, p = CV.pad();
        if (!r.width) return; var z = Math.max(10, Math.min(what ? 200 : 125, Math.floor(Math.min((r.width - m * 2) / b.w, (r.height - m * 2) / b.h) * 100))); if (what === "width") z = Math.min(200, Math.floor((r.width - m * 2) / pg.w * 100));
        VK.setZoom(z); view.scrollLeft = (b.x + b.w / 2) * CV.zoom + p[0] - r.width / 2; view.scrollTop = b.h * CV.zoom > r.height ? b.y * CV.zoom + p[1] - m : (b.y + b.h / 2) * CV.zoom + p[1] - r.height / 2; CV.rulers();
    };
    CV.reveal = function (id) { var o = CV.get(id); if (!o) return; var b = CV.bounds([o]), r = view.getBoundingClientRect(), c = CV.scr(b.x + b.w / 2, b.y + b.h / 2), x = c.x - view.scrollLeft, y = c.y - view.scrollTop; if (x < 60 || y < 60 || x > r.width - 60 || y > r.height - 60) { view.scrollLeft = c.x - r.width / 2; view.scrollTop = c.y - r.height / 2; } };
    CV.rulers = function () {
        var on = CV.show.rulers && !(VK.isPhone && VK.isPhone()), rx = $("cvRulerX"), ry = $("cvRulerY"); document.querySelector(".cv-mid").classList.toggle("cv-noruler", !on); if (!on) return;
        var sc = CV.unitOf(CV.page()), unit = sc ? sc.px * ({ ft: .3048, mm: .001, cm: .01, "in": .0254 }[sc.u] || 1) : 96 / 2.54, z = CV.zoom, step = (function () { for (var e = 1; e < 1e9; e *= 10) for (var k = 0; k < 3; k++) { var n = [1, 2, 5][k] * e; if (n * unit * z >= 34 + String(n).length * 4) return n; } return 1e9; })(), dpr = window.devicePixelRatio || 1, p = CV.pad(), dark = document.documentElement.getAttribute("data-theme") === "dark", sb = CV.sel.length ? CV.bounds(CV.selected()) : null;
        [[rx, 0], [ry, 1]].forEach(function (q) {
            var c = q[0], v = q[1], L = v ? c.clientHeight : c.clientWidth, W = v ? c.clientWidth : c.clientHeight; c.width = Math.round(c.clientWidth * dpr); c.height = Math.round(c.clientHeight * dpr); var g = c.getContext("2d"); g.scale(dpr, dpr); g.font = "10px Inter, sans-serif"; g.fillStyle = dark ? "#1A1F3A" : "#F4F6FC"; g.fillRect(0, 0, c.clientWidth, c.clientHeight);
            var o = (v ? p[1] - view.scrollTop : p[0] - view.scrollLeft); if (sb) { g.fillStyle = "rgba(232,176,75,.35)"; var a = o + (v ? sb.y : sb.x) * z, l = (v ? sb.h : sb.w) * z; if (v) g.fillRect(0, a, W, l); else g.fillRect(a, 0, l, W); }
            g.strokeStyle = dark ? "#5A6594" : "#A9B1D0"; g.fillStyle = dark ? "#C6CDEB" : "#5A6185"; var n = Math.floor(-o / (unit * z * step)) * step;
            for (; o + n * unit * z < L; n += step) { var at = Math.round(o + n * unit * z) + .5; g.beginPath(); if (v) { g.moveTo(W, at); g.lineTo(W - 9, at); } else { g.moveTo(at, W); g.lineTo(at, W - 9); } g.stroke(); for (var k = 1; k < 5; k++) { var s = at + k * unit * z * step / 5; g.beginPath(); if (v) { g.moveTo(W, s); g.lineTo(W - 4, s); } else { g.moveTo(s, W); g.lineTo(s, W - 4); } g.stroke(); } if (v) { g.save(); g.translate(9, at + 3); g.rotate(-Math.PI / 2); g.fillText(String(n), -2 - String(n).length * 6, 0); g.restore(); } else g.fillText(String(n), at + 3, 9); }
        });
        if (CV.mini) CV.mini();
    };
    view.addEventListener("scroll", function () { CV.rulers(); if (CV.onScroll) CV.onScroll(); });
    window.addEventListener("resize", function () { CV.rulers(); });
    view.addEventListener("wheel", function (e) { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); VK.setZoom(VK.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), { x: e.clientX, y: e.clientY }); }, { passive: false });

    // ============================================================ changes
    CV.done = function (label, full) { CV.stale(CV.page()); if (!CV.page().fixed) CV.fitPage(CV.page()); CV.commit(label); CV.render(full); if (CV.onSelect) CV.onSelect(); CV.rulers(); VK.changed(VK.getContent); };
    CV.refresh = function () { CV.sel = CV.sel.filter(function (i) { return CV.get(i); }); CV.stale(CV.page()); CV.render(true); if (CV.onSelect) CV.onSelect(); if (CV.pagesBar) CV.pagesBar(); CV.rulers(); };
    VK.on("cvUndo", function () { if (CV.editing) { document.execCommand("undo"); return; } var l = CV.undo(); if (l) { CV.refresh(); VK.changed(VK.getContent); } else VK.toast("There is nothing to undo."); });
    VK.on("cvRedo", function () { if (CV.editing) { document.execCommand("redo"); return; } var l = CV.redo(); if (l) { CV.refresh(); VK.changed(VK.getContent); } else VK.toast("There is nothing to redo."); });
    CV.guard = function () { if (CV.readOnly) { VK.toast("This diagram is open for reading only.", "warning"); return true; } return false; };

    /** Puts a new shape on the page. In plans drawn to scale, furniture comes in its true size. */
    CV.insert = function (t, x, y, o) {
        var d = CV.defs[t], pg = CV.page(), s = CV.make(t, 0, 0, o);
        if (d.role === "room" && !pg.scale) pg.scale = { px: 37.795, u: "m", n: "1:100" };   // the first room: from here on the page is drawn to scale
        if (d.real && pg.scale) { s.w = Math.max(4, d.real[0] * pg.scale.px); s.h = Math.max(4, d.real[1] * pg.scale.px); if (t === "f-dim") s.h = 26; }
        s.x = Math.round(x - s.w / 2); s.y = Math.round(y - s.h / 2); if (pg.on) s.ly = pg.on; if (CV.preset && !d.textOnly) s.st = CV.mergeStyle(CV.copy(CV.preset), s.st); if (!s.st) delete s.st; pg.shapes.push(s); return s;
    };
    CV.mergeStyle = function (a, b) { a = a || {}; for (var k in b || {}) a[k] = b[k]; return a; };
    CV.free = function (x, y, w, h) { var pg = CV.page(), n = 0; while (n++ < 40 && pg.shapes.some(function (s) { var b = CV.box(s); return !CV.def(s).box && x < b.x + b.w + 10 && x + w > b.x - 10 && y < b.y + b.h + 10 && y + h > b.y - 10; })) { y += 24; if (n % 12 === 0) { y -= 24 * 12; x += w + 40; } } return { x: x, y: y }; };
    /** Adds a shape next to another and joins them: the way flows are drawn quickest. */
    CV.addNext = function (from, dir, type) {
        var pg = CV.page(), D = [[0, -1], [1, 0], [0, 1], [-1, 0]][dir], d = CV.defs[type || nextType(from)], gx = 70, gy = 60, w = d.w, h = d.h; if (d.t === from.t) { w = from.w; h = from.h; }
        var c = CV.center(from), x = c.x + D[0] * (from.w / 2 + gx + w / 2), y = c.y + D[1] * (from.h / 2 + gy + h / 2), p = { x: x, y: y }, n = 0, side = D[0] ? [0, 1] : [1, 0];
        function hit(q) { return pg.shapes.some(function (s) { if (CV.def(s).box) return false; var b = CV.box(s); return q.x - w / 2 < b.x + b.w + 8 && q.x + w / 2 > b.x - 8 && q.y - h / 2 < b.y + b.h + 8 && q.y + h / 2 > b.y - 8; }); }
        while (hit(p) && n < 24) { n++; var k = Math.ceil(n / 2) * (n % 2 ? 1 : -1); p = { x: x + side[0] * k * (w + 30), y: y + side[1] * k * (h + 30) }; }
        if (p.x - w / 2 < 10 || p.y - h / 2 < 10) { var mx = Math.max(0, 30 - (p.x - w / 2)), my = Math.max(0, 30 - (p.y - h / 2)); pg.shapes.forEach(function (s) { s.x += mx; s.y += my; }); pg.lines.forEach(function (l) { ["a", "b"].forEach(function (e) { if (!l[e].s) { l[e].x += mx; l[e].y += my; } }); (l.pts || []).forEach(function (q) { q[0] += mx; q[1] += my; }); }); p.x += mx; p.y += my; }
        var s = CV.insert(d.t, p.x, p.y, { w: w, h: h }); if (from.st && d.t === from.t) { s.st = CV.copy(from.st); } if (from.ly) s.ly = from.ly;
        var outs = pg.lines.filter(function (l) { return l.a.s === from.id && l.text; }).map(function (l) { return l.text; }), txt = CV.def(from).role === "decision" && from.t === "decision" ? (outs.indexOf("Yes") < 0 ? "Yes" : outs.indexOf("No") < 0 ? "No" : "") : "";
        var l = CV.join(from.id, s.id, txt, CV.lineStyle()); pg.lines.push(l); return s;
    };
    CV.lineStyle = function () { var o = {}, k = CV.doc.kind; if (k === "org") o.st = { h2: "none" }; else if (k === "mind") { o.k = "curve"; o.st = { h2: "none" }; } else if (k === "network") o.st = { h2: "none" }; if (CV.linePreset) o.st = CV.mergeStyle(o.st, CV.linePreset); return o; };
    function nextType(s) { return { start: "step", decision: "step", "b-main": "b-idea", boss: "person", "m-start": "m-task", "m-xor": "m-task", "m-and": "m-task", "m-timer": "m-task", "n-cloud": "n-router", "n-router": "n-switch", "n-switch": "n-pc", "s-home": "s-page", "t-top": "t-or", "t-or": "t-basic", "t-and": "t-basic" }[s.t] || (s.t === "picture" || s.t === "path" ? "step" : s.t); }

    // ============================================================ snapping
    function snapMove(b, skip) {
        guides = []; if (!CV.show.snap) return { x: 0, y: 0 };
        var pg = CV.page(), th = 6 / CV.zoom, bx = null, by = null, X = [b.x, b.x + b.w / 2, b.x + b.w], Y = [b.y, b.y + b.h / 2, b.y + b.h], near = [];
        function tx(v, from, g) { X.forEach(function (x) { var d = v - x; if (Math.abs(d) < th && (!bx || Math.abs(d) < Math.abs(bx.d) - .01)) bx = { d: d, v: v, b: from, g: g }; }); }
        function ty(v, from, g) { Y.forEach(function (y) { var d = v - y; if (Math.abs(d) < th && (!by || Math.abs(d) < Math.abs(by.d) - .01)) by = { d: d, v: v, b: from, g: g }; }); }
        (pg.guides || []).forEach(function (g) { if (g.o === "v") tx(g.p, null, 1); else ty(g.p, null, 1); }); tx(pg.w / 2, { x: 0, y: 0, w: pg.w, h: pg.h }); ty(pg.h / 2, { x: 0, y: 0, w: pg.w, h: pg.h });
        pg.shapes.forEach(function (s) { if (skip[s.id] || CV.hidden(s) || near.length > 500) return; var q = CV.box(s); if (Math.abs(q.x - b.x) > 1500 || Math.abs(q.y - b.y) > 1200) return; near.push(q); if (!CV.def(s).box || CV.def(s).role === "room") { tx(q.x, q); tx(q.x + q.w / 2, q); tx(q.x + q.w, q); ty(q.y, q); ty(q.y + q.h / 2, q); ty(q.y + q.h, q); } if (s.lanes) CV.laneRects(s).forEach(function (r) { if (s.v) tx(s.x + r.x + r.w / 2, null); else ty(s.y + r.y + r.h / 2, null); }); });
        if (!bx) {                                                          // the same gap as between the two before it
            var row = near.filter(function (q) { return q.y < b.y + b.h && q.y + q.h > b.y; }).sort(function (m, n) { return m.x - n.x; });
            for (var i = 0; i < row.length - 1; i++) { var gp = row[i + 1].x - row[i].x - row[i].w; if (gp < 8 || gp > 400) continue; var t = row[i + 1].x + row[i + 1].w + gp, u = row[i].x - gp - b.w; if (Math.abs(t - b.x) < th) { bx = { d: t - b.x, eq: [row[i], row[i + 1], gp, 1] }; break; } if (Math.abs(u - b.x) < th) { bx = { d: u - b.x, eq: [row[i], row[i + 1], gp, -1] }; break; } }
        }
        if (!by) { var col = near.filter(function (q) { return q.x < b.x + b.w && q.x + q.w > b.x; }).sort(function (m, n) { return m.y - n.y; }); for (i = 0; i < col.length - 1; i++) { var g2 = col[i + 1].y - col[i].y - col[i].h; if (g2 < 8 || g2 > 400) continue; var t2 = col[i + 1].y + col[i + 1].h + g2, u2 = col[i].y - g2 - b.h; if (Math.abs(t2 - b.y) < th) { by = { d: t2 - b.y, eq: [col[i], col[i + 1], g2, 1] }; break; } if (Math.abs(u2 - b.y) < th) { by = { d: u2 - b.y, eq: [col[i], col[i + 1], g2, -1] }; break; } } }
        var gd = pg.grid || 24, half = gd / 2, dx = bx ? bx.d : Math.round(b.x / half) * half - b.x, dy = by ? by.d : Math.round(b.y / half) * half - b.y, nx = b.x + dx, ny = b.y + dy;
        if (bx && bx.b) guides.push([bx.v, Math.min(ny, bx.b.y) - 8, bx.v, Math.max(ny + b.h, bx.b.y + bx.b.h) + 8]); if (by && by.b) guides.push([Math.min(nx, by.b.x) - 8, by.v, Math.max(nx + b.w, by.b.x + by.b.w) + 8, by.v]);
        if (bx && bx.eq) { var e = bx.eq, yy = ny + b.h / 2; guides.push([e[0].x + e[0].w, yy, e[1].x, yy, CV.lenText(e[2])]); guides.push(e[3] > 0 ? [e[1].x + e[1].w, yy, nx, yy, CV.lenText(e[2])] : [nx + b.w, yy, e[0].x, yy, CV.lenText(e[2])]); } if (by && by.eq) { var v = by.eq, xx = nx + b.w / 2; guides.push([xx, v[0].y + v[0].h, xx, v[1].y, CV.lenText(v[2])]); guides.push(v[3] > 0 ? [xx, v[1].y + v[1].h, xx, ny, CV.lenText(v[2])] : [xx, ny + b.h, xx, v[0].y, CV.lenText(v[2])]); }
        return { x: dx, y: dy };
    }

    // ============================================================ mouse, pen and fingers
    var drag = null, touches = {}, pinch = null, lastTap = 0;
    CV.dragging = function () { return !!drag; };
    function under(e) { var el = e.target.closest ? e.target : null, h = el && el.closest("[data-h]"), it = el && el.closest("[data-id]"); if (e.type === "dblclick" || e.pointerType === "touch" && e.type !== "pointerdown") { el = document.elementFromPoint(e.clientX, e.clientY); h = el && el.closest("[data-h]"); it = el && el.closest("[data-id]"); } return { h: h && over.contains(h) ? h : null, id: it && svg.contains(it) ? it.getAttribute("data-id") : null, label: el && el.closest && el.closest(".cv-lt") }; }
    CV.shapeAt = function (x, y, skip, boxes) { var pg = CV.page(), i, best = null; for (i = pg.shapes.length - 1; i >= 0; i--) { var s = pg.shapes[i]; if (s.id === skip || CV.hidden(s) || (CV.def(s).box && !boxes) || CV.def(s).lineOnly && !CV.def(s).tb) continue; var p = CV.toShape(s, x, y), m = 8 / CV.zoom; if (p.x > -m && p.y > -m && p.x < s.w + m && p.y < s.h + m) { best = s; break; } } if (!best && !boxes) return CV.shapeAt(x, y, skip, true); return best; };
    /** The best place to join on a shape: a marked point when near one, otherwise the shape as a whole. */
    function glueAt(x, y, skip) {
        if (!CV.show.glue) return null; var s = CV.shapeAt(x, y, skip); if (!s) return null; var pts = CV.points(s), on = -1, bd = 13 / CV.zoom; pts.forEach(function (p, i) { var d = Math.sqrt((p.x - x) * (p.x - x) + (p.y - y) * (p.y - y)); if (d < bd) { bd = d; on = i; } });
        if (CV.def(s).box && on < 0) { var q = CV.toShape(s, x, y), m = 12 / CV.zoom; if (q.x > m && q.y > m && q.x < s.w - m && q.y < s.h - m) return null; }
        hoverPts = { s: s, p: pts, on: on }; return on >= 0 ? { s: s.id, p: on } : { s: s.id };
    }
    function down(e) {
        if (e.button === 2) return;
        if (e.pointerType === "touch") { touches[e.pointerId] = [e.clientX, e.clientY]; var k = Object.keys(touches); if (k.length === 2) { cancel(); var a = touches[k[0]], b = touches[k[1]]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: VK.zoom, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; return; } }
        if (CV.editing) CV.endEdit(); view.focus({ preventScroll: true });
        var u = under(e), p = CV.at(e), pg = CV.page(), o = u.id ? CV.get(u.id) : null, phone = e.pointerType === "touch";
        if (e.button === 1 || CV.tool === "pan" || CV.space) { drag = { k: "pan", x: e.clientX, y: e.clientY, l: view.scrollLeft, t: view.scrollTop }; view.setPointerCapture(e.pointerId); e.preventDefault(); return; }
        if (CV.toolDown && CV.toolDown(e, p, o)) return;
        if (CV.readOnly || CV.playing) { if (o) { if (CV.onRead) CV.onRead(o); } else drag = { k: "pan", x: e.clientX, y: e.clientY, l: view.scrollLeft, t: view.scrollTop }; if (drag) view.setPointerCapture(e.pointerId); return; }
        if (CV.brush && o) { CV.paintOn(o, e); return; }
        if (CV.tool === "connect") { var g = glueAt(p.x, p.y); drag = { k: "join", a: g || { x: snapv(p.x), y: snapv(p.y) }, p: p, moved: false }; view.setPointerCapture(e.pointerId); return; }
        if (CV.tool === "stamp") { drag = { k: "stamp", p: p, t: CV.stamp }; view.setPointerCapture(e.pointerId); return; }
        if (CV.tool === "text") { if (o && !o.a && !CV.def(o).box) { CV.setTool("select"); CV.select(o.id); CV.edit(o); return; } var s = CV.insert("words", p.x, p.y, { w: 160, h: 32, x: p.x }); s.x = p.x; s.y = p.y - 14; s.st = CV.mergeStyle({ al: "left" }, s.st); CV.setTool("select"); CV.commit("Text", true); CV.render(true); CV.select(s.id); CV.edit(s); e.preventDefault(); return; }
        if (u.h) { startHandle(e, u.h, p); return; }
        if (o) {
            var ids = e.altKey || (CV.inside && groupOf(o) === CV.inside) ? [o.id] : CV.withGroup(o), all = ids.every(function (i) { return CV.sel.indexOf(i) >= 0; });
            if (CV.inside && groupOf(o) !== CV.inside) CV.inside = null;
            if (e.shiftKey || (e.ctrlKey || e.metaKey) && !all) { CV.select(ids, true); if (!e.ctrlKey && !e.metaKey) return; }
            else if (!all) { if (phone) { drag = { k: "tap", ids: ids, x: e.clientX, y: e.clientY, l: view.scrollLeft, t: view.scrollTop }; view.setPointerCapture(e.pointerId); return; } CV.select(ids); }
            if (o.a && u.label && CV.sel.length === 1 && !CV.locked(o)) { drag = { k: "label", l: o, p: p, was: CV.labelAt(o, pg) }; view.setPointerCapture(e.pointerId); return; }
            startMove(e, p, o, all); return;
        }
        if (phone) { drag = { k: "tap", ids: [], x: e.clientX, y: e.clientY, l: view.scrollLeft, t: view.scrollTop }; view.setPointerCapture(e.pointerId); return; }
        drag = { k: "band", p: p, add: e.shiftKey ? CV.sel.slice() : [], lasso: CV.lasso ? [[p.x, p.y]] : null }; CV.inside = null; if (!e.shiftKey) CV.select([]); view.setPointerCapture(e.pointerId);
    }
    function snapv(v) { var g = (CV.page().grid || 24) / 2; return CV.show.snap ? Math.round(v / g) * g : Math.round(v); }
    function startMove(e, p, o, was) {
        var list = CV.selected().filter(function (s) { return !CV.locked(s) && !(s.pr && s.pr.indexOf("m") >= 0); }); if (!list.length) { drag = { k: "none" }; return; }
        var all = CV.carried(list.filter(function (s) { return !s.a; })), ids = {}; all.forEach(function (s) { ids[s.id] = 1; }); list.forEach(function (l) { if (l.a) ids[l.id] = 1; });
        var pg = CV.page(), ls = pg.lines.filter(function (l) { return ids[l.id] || (ids[l.a.s] && ids[l.b.s]) || (ids[l.a.s] && !l.b.s && ids[l.id]); }), b = all.length ? CV.bounds(all) : CV.bounds(list);
        drag = { k: "move", p: p, o: o, was: was, s: all.map(function (s) { return [s, s.x, s.y]; }), l: ls.map(function (l) { return [l, CV.copy(l.a), CV.copy(l.b), CV.copy(l.pts)]; }), b: b, skip: ids, ids: Object.keys(ids), alt: e.ctrlKey || e.metaKey, cx: e.clientX, cy: e.clientY }; view.setPointerCapture(e.pointerId);
    }
    function startHandle(e, h, p) {
        var k = h.getAttribute("data-h"), pg = CV.page(), one = CV.selected()[0];
        if (k === "add") { drag = { k: "add", d: +h.getAttribute("data-d"), i: +h.getAttribute("data-i"), s: CV.selShapes()[0], p: p, a: { s: CV.selShapes()[0].id } }; }
        else if (k === "guide") drag = { k: "guide", g: pg.guides[+h.getAttribute("data-i")] };
        else if (k === "end") drag = { k: "end", l: one, e: h.getAttribute("data-e"), was: CV.copy(one[h.getAttribute("data-e")]), pts: CV.copy(one.pts) };
        else if (k === "seg") { var r = CV.route(one, pg).map(function (q) { return q.slice(); }), i = +h.getAttribute("data-i"); if (i === 1) { r.splice(1, 0, r[0].slice()); i++; } if (i === r.length - 1) r.splice(r.length - 1, 0, r[r.length - 1].slice()); drag = { k: "seg", l: one, r: r, i: i, hz: Math.abs(r[i - 1][1] - r[i][1]) < .5, p: p }; }
        else if (k === "mid" || k === "pt") { var j = +h.getAttribute("data-i"), q = one.pts = (one.pts || []).slice(); if (k === "mid" && !(one.k === "curve" && !q.length && one.b.s === one.a.s)) { q.splice(j - 1, 0, [p.x, p.y]); } drag = { k: "pt", l: one, i: j - 1 }; }
        else if (k === "lane") { var s = CV.selShapes()[0], li = +h.getAttribute("data-i"), rr = CV.laneRects(s); drag = { k: "lane", s: s, i: li, p: p, z: rr.map(function (r) { return s.v ? r.w : r.h; }) }; s.lanes.forEach(function (l, n) { l.z = drag.z[n]; }); }
        else if (k === "turn") { var b = one && CV.sel.length === 1 ? { x: one.x, y: one.y, w: one.w, h: one.h } : CV.bounds(CV.selected()); drag = { k: "turn", c: { x: b.x + b.w / 2, y: b.y + b.h / 2 }, s: CV.selShapes().filter(function (s) { return !CV.locked(s); }).map(function (s) { return [s, s.r || 0, CV.center(s)]; }), a0: null }; }
        else if (k === "size") { var ss = CV.selShapes().filter(function (s) { return !CV.locked(s) && !(s.pr && s.pr.indexOf("s") >= 0); }), f = ss.length === 1 && CV.sel.length === 1 ? ss[0] : null; drag = { k: "size", h: h.getAttribute("data-k"), f: f, b: f ? { x: f.x, y: f.y, w: f.w, h: f.h, r: f.r || 0 } : CV.bounds(ss), s: ss.map(function (s) { return [s, s.x, s.y, s.w, s.h, CV.copy(s.lanes), CV.copy(s.phases)]; }), p: p, inn: f && f.lanes ? null : null }; }
        view.setPointerCapture(e.pointerId); e.preventDefault();
    }
    var frame = null, lastE = null;
    function move(e) {
        if (e.pointerType === "touch" && touches[e.pointerId]) { touches[e.pointerId] = [e.clientX, e.clientY]; if (pinch) { var k = Object.keys(touches); if (k.length < 2) return; var a = touches[k[0]], b = touches[k[1]], cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2; VK.setZoom(pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d, { x: cx, y: cy }); view.scrollLeft -= cx - pinch.x; view.scrollTop -= cy - pinch.y; pinch.x = cx; pinch.y = cy; return; } }
        if (CV.toolMove && CV.toolMove(e)) return;
        if (!drag) { hover(e); return; }
        lastE = e; if (!frame) frame = requestAnimationFrame(function () { frame = null; if (drag && lastE) step(lastE); });
    }
    function hover(e) {
        if (CV.tool === "connect") { var p = CV.at(e), had = !!hoverPts; hoverPts = null; glueAt(p.x, p.y); if (hoverPts || had) CV.overlay(); return; }
        if (hoverPts) { hoverPts = null; CV.overlay(); }
        if (CV.onHover) CV.onHover(under(e).id, e);
    }
    function step(e) {
        var d = drag, p = CV.at(e), pg = CV.page(), dx, dy, near = Math.abs(e.clientX - (d.cx || 0)) + Math.abs(e.clientY - (d.cy || 0));
        if (d.k === "pan" || d.k === "tap") { if (d.k === "tap" && !d.moved && Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) < 8) return; d.moved = true; view.scrollLeft = d.l - (e.clientX - d.x); view.scrollTop = d.t - (e.clientY - d.y); return; }
        edgeScroll(e);
        if (d.k === "move") {
            if (!d.moved && near < 4) return; if (!d.moved) { d.moved = true; if (d.alt) { copyDrag(d); d = drag; } }
            dx = p.x - d.p.x; dy = p.y - d.p.y; if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
            var s = e.altKey ? (guides = [], { x: 0, y: 0 }) : snapMove({ x: d.b.x + dx, y: d.b.y + dy, w: d.b.w, h: d.b.h }, d.skip); if (e.shiftKey) { if (!dy) s.y = 0; if (!dx) s.x = 0; } dx = Math.round(dx + s.x); dy = Math.round(dy + s.y);
            d.s.forEach(function (q) { q[0].x = q[1] + dx; q[0].y = q[2] + dy; });
            d.l.forEach(function (q) { var l = q[0]; ["a", "b"].forEach(function (k, i) { if (!q[i + 1].s) { l[k].x = q[i + 1].x + dx; l[k].y = q[i + 1].y + dy; } }); if (q[3]) l.pts = q[3].map(function (v) { return [v[0] + dx, v[1] + dy]; }); });
            if (d.s.length === 1 && !CV.def(d.o).box && !d.o.a) { var bx = CV.shapeAt(p.x, p.y, d.o.id, true); d.into = bx && CV.def(bx).list ? bx : null; hoverPts = d.into ? { s: d.into, p: [], on: -1 } : null; }
            CV.renderSome(d.ids); return;
        }
        if (d.k === "band") { d.q = p; if (d.lasso) d.lasso.push([p.x, p.y]); var a = CV.scr(Math.min(p.x, d.p.x), Math.min(p.y, d.p.y)); ghost = d.lasso ? "<path class='cv-band' d='" + d.lasso.map(function (q, i) { return (i ? "L" : "M") + T(q[0], q[1]); }).join("") + "Z'/>" : "<rect class='cv-band' x='" + R(a.x) + "' y='" + R(a.y) + "' width='" + R(Math.abs(p.x - d.p.x) * CV.zoom) + "' height='" + R(Math.abs(p.y - d.p.y) * CV.zoom) + "'/>"; CV.overlay(); return; }
        if (d.k === "join" || d.k === "add") {
            if (!d.moved && Math.hypot(p.x - d.p.x, p.y - d.p.y) * CV.zoom < 6) return; d.moved = true; hoverPts = null; d.b = glueAt(p.x, p.y, d.a.s) || { x: p.x, y: p.y }; if (d.b.x == null && d.b.s === d.a.s) d.b = { x: p.x, y: p.y };
            var l = CV.join(d.a, d.b, "", CV.lineStyle()); l.k = l.k || "elbow"; ghost = "<g transform='translate(" + CV.pad()[0] + " " + CV.pad()[1] + ") scale(" + CV.zoom + ")' opacity='.75' pointer-events='none'>" + CV.lineSvg(l, pg) + "</g>"; CV.overlay(); return;
        }
        if (d.k === "end") { hoverPts = null; d.l[d.e] = (e.altKey ? null : glueAt(p.x, p.y)) || { x: snapv(p.x), y: snapv(p.y) }; delete d.l.pts; d.moved = true; CV.renderSome([d.l.id]); return; }
        if (d.k === "seg") { var r = d.r, i = d.i; if (d.hz) r[i - 1][1] = r[i][1] = snapv(p.y); else r[i - 1][0] = r[i][0] = snapv(p.x); d.l.pts = r.slice(1, -1).map(function (q) { return q.slice(); }); d.moved = true; CV.renderSome([d.l.id]); return; }
        if (d.k === "pt") { d.l.pts[d.i] = [snapv(p.x), snapv(p.y)]; d.moved = true; CV.renderSome([d.l.id]); return; }
        if (d.k === "label") { d.l.tp = d.l.tp || {}; var n = CV.nearT(d.l, pg, p.x, p.y), at = CV.along(d.l, pg, n.t); d.l.tp = { t: Math.round(n.t * 100) / 100 }; if (n.d > 12) { d.l.tp.x = Math.round(p.x - at.x); d.l.tp.y = Math.round(p.y - at.y); } d.moved = true; CV.renderSome([d.l.id]); return; }
        if (d.k === "guide") { d.moved = true; d.g.p = Math.round(d.g.o === "v" ? p.x : p.y); d.out = d.g.p < 0 || d.g.p > (d.g.o === "v" ? pg.w : pg.h); CV.overlay(); return; }
        if (d.k === "lane") { var sh = d.s, del = sh.v ? p.x - d.p.x : p.y - d.p.y, z0 = Math.max(50, d.z[d.i - 1] + del), ch = z0 - d.z[d.i - 1]; sh.lanes[d.i - 1].z = z0; if (sh.v) sh.w = d.z.reduce(function (m, n) { return m + n; }, 0) + ch; else sh.h = d.z.reduce(function (m, n) { return m + n; }, 0) + ch + (sh.title === 0 ? 0 : 30); d.moved = true; CV.renderSome([sh.id]); return; }
        if (d.k === "turn") { var ang = Math.atan2(p.y - d.c.y, p.x - d.c.x) * 180 / Math.PI + 90; if (!e.altKey) ang = Math.round(ang / 15) * 15; if (d.a0 == null) d.a0 = d.s.length === 1 ? 0 : 0; d.s.forEach(function (q) { if (d.s.length === 1) { q[0].r = Math.round(ang + 360) % 360; if (!q[0].r) delete q[0].r; } else { var t = ang * Math.PI / 180, x = q[2].x - d.c.x, y = q[2].y - d.c.y; q[0].x = d.c.x + x * Math.cos(t) - y * Math.sin(t) - q[0].w / 2; q[0].y = d.c.y + x * Math.sin(t) + y * Math.cos(t) - q[0].h / 2; q[0].r = Math.round(q[1] + ang + 720) % 360; } }); d.moved = true; ghost = "<g class='cv-tipbox' transform='translate(" + T(d.c.x, d.c.y) + ")'><text text-anchor='middle'>" + Math.round((ang + 360) % 360) + "°</text></g>"; CV.renderSome(d.s.map(function (q) { return q[0].id; })); return; }
        if (d.k === "size") { sizeTo(d, p, e); return; }
        if (d.k === "stamp") { var w = Math.abs(p.x - d.p.x), h = Math.abs(p.y - d.p.y); if (w * CV.zoom < 8 && h * CV.zoom < 8) return; d.moved = true; d.q = p; var q0 = CV.scr(Math.min(p.x, d.p.x), Math.min(p.y, d.p.y)); ghost = "<rect class='cv-band' x='" + q0.x + "' y='" + q0.y + "' width='" + w * CV.zoom + "' height='" + h * CV.zoom + "'/>"; CV.overlay(); }
    }
    function sizeTo(d, p, e) {
        var b = d.b, k = d.h, r = (b.r || 0) * Math.PI / 180, cx = b.x + b.w / 2, cy = b.y + b.h / 2, c = Math.cos(-r), s = Math.sin(-r), lx = cx + (p.x - cx) * c - (p.y - cy) * s, ly = cy + (p.x - cx) * s + (p.y - cy) * c, x0 = b.x, y0 = b.y, x1 = b.x + b.w, y1 = b.y + b.h, keep = e.shiftKey !== !!(d.f && (CV.def(d.f).ratio || d.f.t === "picture"));
        function sn(v, hz) { if (e.altKey || b.r) return v; if (!CV.show.snap) return Math.round(v); var best = snapv(v), bd = 6 / CV.zoom; CV.page().shapes.forEach(function (o) { if (d.s.some(function (q) { return q[0] === o; })) return; var q = CV.box(o); (hz ? [q.x, q.x + q.w] : [q.y, q.y + q.h]).forEach(function (t) { if (Math.abs(t - v) < bd) { bd = Math.abs(t - v); best = t; } }); }); return best; }
        var min = d.f && d.f.h < 20 ? 3 : 10;
        if (/w/.test(k)) x0 = Math.min(x1 - min, sn(lx, 1)); if (/e/.test(k)) x1 = Math.max(x0 + min, sn(lx, 1)); if (/n/.test(k)) y0 = Math.min(y1 - min, sn(ly, 0)); if (/s/.test(k)) y1 = Math.max(y0 + min, sn(ly, 0));
        if (e.ctrlKey) { if (/[we]/.test(k)) { var hw = Math.max(cx - x0, x1 - cx); if (/w/.test(k)) hw = cx - x0; else hw = x1 - cx; x0 = cx - Math.max(5, hw); x1 = cx + Math.max(5, hw); } if (/[ns]/.test(k)) { var hh = /n/.test(k) ? cy - y0 : y1 - cy; y0 = cy - Math.max(5, hh); y1 = cy + Math.max(5, hh); } }
        var w = x1 - x0, h = y1 - y0; if (keep) { var q = b.w / b.h; if (k.length === 2) { if (w / h > q) w = h * q; else h = w / q; } else if (/[we]/.test(k)) h = w / q; else w = h * q; if (/w/.test(k)) x0 = x1 - w; if (/n/.test(k)) y0 = y1 - h; if (k === "e" || k === "w") y0 = cy - h / 2; if (k === "n" || k === "s") x0 = cx - w / 2; }
        if (b.r) { var nx = x0 + w / 2 - cx, ny = y0 + h / 2 - cy, C = Math.cos(r), S = Math.sin(r), mx = cx + nx * C - ny * S, my = cy + nx * S + ny * C; x0 = mx - w / 2; y0 = my - h / 2; }
        d.s.forEach(function (q) { var o = q[0]; o.w = R(Math.max(2, q[3] * w / b.w)); o.h = R(Math.max(2, q[4] * h / b.h)); o.x = R(x0 + (q[1] - b.x) * w / b.w); o.y = R(y0 + (q[2] - b.y) * h / b.h); if (o.st) delete o.st.ng; });
        d.moved = true; ghost = "<g class='cv-tipbox' transform='translate(" + T(x0 + w / 2, y0 + h) + ")'><text y='24' text-anchor='middle'>" + esc(CV.lenText(w) + " × " + CV.lenText(h)) + "</text></g>"; CV.renderSome(d.s.map(function (q) { return q[0].id; }));
    }
    function edgeScroll(e) { if (e.pointerType === "touch") return; var r = view.getBoundingClientRect(), m = 26; if (e.clientX < r.left + m) view.scrollLeft -= 12; else if (e.clientX > r.right - m) view.scrollLeft += 12; if (e.clientY < r.top + m) view.scrollTop -= 12; else if (e.clientY > r.bottom - m) view.scrollTop += 12; }
    function copyDrag(d) { var c = CV.clip(CV.selected()), put = CV.putClip(c, 0, 0); CV.sel = put; var p = d.p; startMove({ pointerId: 0, clientX: d.cx, clientY: d.cy, setPointerCapture: 1 }, p, CV.get(put[0]), true); drag.moved = true; CV.render(true); }
    function cancel() { if (drag) { ghost = ""; guides = []; hoverPts = null; drag = null; } }
    function up(e) {
        delete touches[e.pointerId]; if (pinch) { if (Object.keys(touches).length < 2) pinch = null; drag = null; return; }
        if (CV.toolUp && CV.toolUp(e)) return;
        if (frame) { cancelAnimationFrame(frame); frame = null; if (drag) step(e); }
        var d = drag, pg = CV.page(), p = CV.at(e); drag = null; ghost = ""; guides = []; var hp = hoverPts; hoverPts = null; if (!d) return;
        if (d.k === "tap") { if (!d.moved) { CV.select(d.ids); var now = Date.now(); if (now - lastTap < 350 && d.ids.length) CV.edit(CV.get(d.ids[0])); lastTap = now; } return; }
        if (d.k === "move") {
            if (!d.moved) { if (d.was && !e.shiftKey && CV.sel.length > 1 && !d.o.g) CV.select(d.o.id); return; }
            if (d.into) intoList(d.into, d.o); else if (d.s.length === 1 && !d.o.a) { if (!e.altKey) toWall(d.o); dropOnLine(d.o); d.list = pg.shapes.filter(function (q) { return CV.def(q).list; }); d.list.forEach(stackList); }
            CV.done(d.alt ? "Copy" : "Move"); return;
        }
        if (d.k === "band") {
            if (d.q) {
                var x0 = Math.min(d.p.x, d.q.x), x1 = Math.max(d.p.x, d.q.x), y0 = Math.min(d.p.y, d.q.y), y1 = Math.max(d.p.y, d.q.y), touch = d.q.x < d.p.x, ids = d.add.slice(), add = function (o) { CV.withGroup(o).forEach(function (i) { if (ids.indexOf(i) < 0) ids.push(i); }); };
                pg.shapes.concat(pg.lines).forEach(function (o) { if (CV.hidden(o)) return; var b = CV.bounds([o], pg), inn = d.lasso ? inPoly(d.lasso, b.x + b.w / 2, b.y + b.h / 2) : touch && !CV.def(o).box ? b.x < x1 && b.x + b.w > x0 && b.y < y1 && b.y + b.h > y0 : b.x >= x0 && b.x + b.w <= x1 && b.y >= y0 && b.y + b.h <= y1; if (inn) add(o); });
                CV.select(ids);
            } CV.overlay(); return;
        }
        if (d.k === "add") {
            if (!d.moved) { var n = CV.addNext(d.s, d.d); CV.done("Add shape", true); CV.select(n.id); CV.reveal(n.id); if (!(VK.isPhone && VK.isPhone())) CV.edit(n); return; }
            finishJoin(d, p, e); return;
        }
        if (d.k === "join") { if (!d.moved) { CV.overlay(); return; } finishJoin(d, p, e); return; }
        if (d.k === "stamp") {
            var df = CV.defs[d.t], st; if (d.moved) { var w = Math.abs(d.q.x - d.p.x), h = Math.abs(d.q.y - d.p.y); st = CV.insert(d.t, 0, 0); st.w = Math.max(8, w); st.h = Math.max(6, h); st.x = Math.min(d.p.x, d.q.x); st.y = Math.min(d.p.y, d.q.y); } else st = CV.insert(d.t, snapv(d.p.x), snapv(d.p.y));
            CV.done("Add " + df.name, true); CV.select(st.id); if (!CV.stampKeep) CV.setTool("select"); return;
        }
        if (d.k === "guide") { if (d.out) pg.guides.splice(pg.guides.indexOf(d.g), 1); if (!pg.guides.length) delete pg.guides; CV.done("Guide"); return; }
        if (!d.moved) { if (d.k === "pt" && d.l.pts && !d.l.pts.length) delete d.l.pts; CV.render(); return; }
        if (d.k === "seg") { var cl = CV.route(d.l, pg); d.l.pts = cl.slice(1, -1).map(function (q) { return [Math.round(q[0]), Math.round(q[1])]; }); if (!d.l.pts.length) delete d.l.pts; }
        if (d.k === "size" && d.f && d.f.lanes) d.f.lanes.forEach(function (l, i) { var r = CV.laneRects(d.f)[i]; l.z = Math.round(d.f.v ? r.w : r.h); });
        CV.done({ size: "Resize", turn: "Turn", end: "Move line end", seg: "Move line", pt: "Bend line", label: "Move words", lane: "Resize lane" }[d.k] || "Change");
    }
    function finishJoin(d, p, e) {
        var pg = CV.page(), l = CV.join(d.a, d.b || { x: p.x, y: p.y }, "", CV.lineStyle()); if (d.b && !d.b.s && d.a.s) { CV.overlay(); CV.quickPick(e, d.a.s, p); return; }
        if (!d.b) return; if (!l.b.s) { l.b.x = snapv(l.b.x); l.b.y = snapv(l.b.y); } if (CV.def(CV.get(l.a.s) || { t: "step" }).role === "decision" && CV.get(l.a.s) && CV.get(l.a.s).t === "decision") { var t = pg.lines.filter(function (q) { return q.a.s === l.a.s; }).map(function (q) { return q.text; }); if (t.indexOf("Yes") < 0) l.text = "Yes"; else if (t.indexOf("No") < 0) l.text = "No"; }
        if (pg.on) l.ly = pg.on; pg.lines.push(l); CV.done("Join"); CV.select(l.id);
    }
    function inPoly(P, x, y) { var c = false; for (var i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; }
    /** A shape let go on a line goes into it: before, new shape, after. */
    /** Doors, windows and openings turn to the nearest wall and sit in it. The number says where the wall runs through the shape, from its top. */
    var IN_WALL = { "f-door": .94, "f-door2": .93, "f-slide": .5, "f-window": .5, "f-gap": .5 };
    function toWall(s) {
        var k = IN_WALL[s.t]; if (!k || CV.locked(s)) return false;
        var near = 34, best = null, cx = s.x + s.w / 2, cy = s.y + s.h / 2, at = CV.toPage(s, s.w / 2, s.h * k);
        function side(x1, y1, x2, y2, ix, iy) {
            var up = x1 === x2, a = up ? y1 : x1, b = up ? y2 : x2, line = up ? x1 : y1, along = up ? at.y : at.x, off = Math.min(Math.abs((up ? at.x : at.y) - line), Math.abs((up ? cx : cy) - line));
            if (off > near || b - a < s.w || along < a - near || along > b + near) return;
            if (best && best.off <= off) return;
            var way = (up ? cx : cy) - line; if (Math.abs(way) < 3) way = ix || iy || -1;
            best = { off: off, up: up, line: line, along: Math.max(a + s.w / 2, Math.min(b - s.w / 2, along)), way: way < 0 ? -1 : 1 };
        }
        CV.page().shapes.forEach(function (o) {
            if (o === s || CV.hidden(o)) return; var r = CV.def(o).role;
            if (o.t === "f-room" && !o.r) { side(o.x, o.y, o.x + o.w, o.y, 0, 1); side(o.x, o.y + o.h, o.x + o.w, o.y + o.h, 0, -1); side(o.x, o.y, o.x, o.y + o.h, 1, 0); side(o.x + o.w, o.y, o.x + o.w, o.y + o.h, -1, 0); }
            else if (r === "wall" && (o.t === "f-wall" || o.t === "f-glass") && (o.r || 0) % 90 === 0) { var b = CV.box(o); if (b.w >= b.h) side(b.x, b.y + b.h / 2, b.x + b.w, b.y + b.h / 2, 0, 0); else side(b.x + b.w / 2, b.y, b.x + b.w / 2, b.y + b.h, 0, 0); }
        });
        if (!best) return false;
        var d = s.h * (k - .5) * best.way, mx = best.up ? best.line + d : best.along, my = best.up ? best.along : best.line + d;
        s.r = best.up ? (best.way > 0 ? 90 : 270) : best.way > 0 ? 180 : 0; if (k === .5) s.r = best.up ? 90 : 0; if (!s.r) delete s.r;
        s.x = Math.round((mx - s.w / 2) * 10) / 10; s.y = Math.round((my - s.h / 2) * 10) / 10; return true;
    }
    CV.toWall = toWall;
    function dropOnLine(s) {
        var d = CV.def(s), pg = CV.page(), c = CV.center(s); if (d.box || d.free || d.textOnly || d.role === "note" || pg.lines.some(function (l) { return l.a.s === s.id || l.b.s === s.id; })) return false;
        var l = pg.lines.filter(function (l) { return l.a.s && l.b.s && !CV.hidden(l) && CV.nearT(l, pg, c.x, c.y).d < 14; })[0]; if (!l) return false;
        var n = CV.copy(l); n.id = CV.uid("l"); delete n._p; n.a = { s: s.id }; delete n.pts; delete n.text; l.b = { s: s.id }; delete l.pts; pg.lines.push(n); return true;
    }
    CV.dropOnLine = dropOnLine;
    function intoList(box, s) { s.x = box.x + 10; stackList(box); }
    function stackList(box) { var pg = CV.page(), inn = pg.shapes.filter(function (o) { if (o === box || CV.def(o).box) return false; var c = CV.center(o); return c.x > box.x && c.x < box.x + box.w && c.y > box.y && c.y < box.y + box.h; }).sort(function (a, b) { return CV.center(a).y - CV.center(b).y; }), y = box.y + 38; inn.forEach(function (o) { if (o.w > box.w - 20) o.w = box.w - 20; o.x = Math.round(box.x + (box.w - o.w) / 2); o.y = y; y += o.h + 10; }); if (y + 6 > box.y + box.h) box.h = y + 6 - box.y; }
    CV.stackList = stackList;
    [stage].forEach(function (s) { s.addEventListener("pointerdown", down); }); view.addEventListener("pointermove", move); view.addEventListener("pointerup", up); view.addEventListener("pointercancel", function (e) { delete touches[e.pointerId]; pinch = null; if (drag && drag.moved) CV.refresh(); cancel(); });
    view.addEventListener("pointerleave", function () { if (!drag && hoverPts) { hoverPts = null; CV.overlay(); } if (CV.onHover) CV.onHover(null); });
    view.addEventListener("dblclick", function (e) {                                          // the view holds the pointer while a button is down
        if (e.target.closest && e.target.closest("button,input,#cvEdit,.cv-walk")) return;
        if (CV.readOnly || CV.playing) return; var u = under(e), o = u.id && CV.get(u.id); if (CV.toolDbl && CV.toolDbl(e)) return; if (u.h && u.h.getAttribute("data-h") !== "size") { return; }
        if (!o) { var p = CV.at(e), b = CV.shapeAt(p.x, p.y, null, true); if (b) { CV.select(b.id); CV.edit(b); return; } CV.quickPick(e, null, p); return; }
        if (o.g && !CV.inside) { CV.inside = groupOf(o); CV.select(o.id); return; }
        CV.select(o.id); if (o.a) CV.edit(o); else if (CV.def(o).rows && CV.openRows) CV.openRows(o); else if (o.lanes && CV.openLanes) { CV.openLanes(o, CV.at(e)); } else CV.edit(o);
    });
    // rulers: pull a guide out
    [["cvRulerX", "h"], ["cvRulerY", "v"]].forEach(function (r) { var c = $(r[0]); if (!c) return; c.addEventListener("pointerdown", function (e) { if (CV.guard()) return; var pg = CV.page(), p = CV.at(e); pg.guides = pg.guides || []; var g = { o: r[1], p: Math.round(r[1] === "v" ? p.x : p.y) }; pg.guides.push(g); CV.show.guides = 1; drag = { k: "guide", g: g, moved: true, out: true }; view.setPointerCapture(e.pointerId); }); });

    // ============================================================ quick list of shapes at the pointer
    var QUICK = { org: ["person", "personcard", "boss", "assist", "vacant", "team"], network: ["n-switch", "n-pc", "n-laptop", "n-server", "n-print", "n-wifi", "n-cam", "n-fire"], mind: ["b-idea", "b-main", "note", "words"], bpmn: ["m-task", "m-user", "m-auto", "m-xor", "m-and", "m-timer", "m-end", "m-data"], fault: ["t-or", "t-and", "t-basic", "t-open"] };
    CV.quickPick = function (e, from, p) {
        var types = QUICK[CV.doc.kind] || ["step", "decision", "document", "data", "store", "subflow", "note", "start"], old = $("cvQuick"); if (old) old.remove();
        var q = document.createElement("div"); q.id = "cvQuick"; q.className = "cv-quick"; q.innerHTML = types.map(function (t) { return "<button type='button' data-t='" + t + "' title='" + esc(CV.defs[t].name) + "'>" + CV.thumb(t, 46, 32) + "<span>" + esc(CV.defs[t].name) + "</span></button>"; }).join("");
        document.body.appendChild(q); q.style.left = Math.max(8, Math.min(innerWidth - q.offsetWidth - 8, e.clientX - q.offsetWidth / 2)) + "px"; q.style.top = Math.max(8, Math.min(innerHeight - q.offsetHeight - 8, e.clientY + 10)) + "px";
        function shut(ev) { if (ev && q.contains(ev.target)) return; q.remove(); document.removeEventListener("pointerdown", shut, true); document.removeEventListener("keydown", key, true); } function key(ev) { if (ev.key === "Escape") { shut(); ev.stopPropagation(); } }
        setTimeout(function () { document.addEventListener("pointerdown", shut, true); document.addEventListener("keydown", key, true); }, 0);
        q.addEventListener("click", function (ev) { var b = ev.target.closest("[data-t]"); if (!b) return; shut(); var d = CV.defs[b.getAttribute("data-t")], s = CV.insert(d.t, p.x, p.y); if (from) { CV.page().lines.push(CV.join(from, s.id, "", CV.lineStyle())); } CV.done("Add " + d.name, true); CV.select(s.id); CV.edit(s); });
    };
    /** A small picture of a shape for lists and shelves. */
    CV.thumb = function (t, w, h, shape) {
        var d = CV.defs[t], s = shape || CV.make(t, 0, 0), k = Math.min((w - 6) / s.w, (h - 6) / s.h), sw = CV.def(s).tb ? 1 : 1; s = CV.copy(s); s.id = "th" + Math.random().toString(36).slice(2, 7); s.x = 0; s.y = 0; delete s.r; s.st = CV.mergeStyle({}, s.st); if (k < 1) s.st.w = Math.min(7, 1.3 / k) * sw; else k = Math.min(k, 1.2);
        return "<svg class='cv-th' width='" + w + "' height='" + h + "' viewBox='" + [R((s.w - w / k) / 2), R((s.h - h / k) / 2), R(w / k), R(h / k)].join(" ") + "' aria-hidden='true'>" + CV.shapeSvg(s, { noText: !d.ownText && !(d.init && d.init.text), badges: false }).replace(/ data-id='[^']*'/, "") + "</svg>";
    };

    // ============================================================ typing in a shape
    var ed = $("cvEdit"), edO = null, edTo = null;
    function toHtml(o) {
        var lk = o.a ? null : CV.look(o); return CV.runs(o).map(function (r) { var st = "", t = esc(r.t).replace(/\n/g, "<br>"); if (r.z) st += "font-size:" + r.z + "px;"; if (r.c) st += "color:" + CV.col(r.c) + ";"; if (r.f) st += "font-family:" + esc(CV.fam(r.f)) + ";"; if (r.b != null) st += "font-weight:" + (r.b ? 600 : 400) + ";"; if (r.i) st += "font-style:italic;"; if (r.u || r.k) st += "text-decoration:" + (r.u ? "underline " : "") + (r.k ? "line-through" : "") + ";"; if (r.v) t = "<" + r.v + ">" + t + "</" + r.v + ">"; return st ? "<span style=\"" + st.replace(/"/g, "'") + "\">" + t + "</span>" : t; }).join("") || (lk ? "" : "");
    }
    function fromHtml(root, base) {
        var runs = [], bc = CV.hex(base.c) || base.c;
        function rgb(c) { var m = /rgba?\((\d+), *(\d+), *(\d+)/.exec(c); return m ? "#" + [m[1], m[2], m[3]].map(function (n) { return ("0" + (+n).toString(16)).slice(-2); }).join("").toUpperCase() : null; }
        function add(t, st) { var l = runs[runs.length - 1], k = JSON.stringify(st); if (l && l._k === k) l.t += t; else { var r = { t: t, _k: k }; for (var q in st) r[q] = st[q]; runs.push(r); } }
        function walk(n, u, v) {
            if (n.nodeType === 3) { var t = n.nodeValue.replace(/\u200b/g, "").replace(/\u00a0/g, " "); if (!t) return; var c = getComputedStyle(n.parentNode), s = {}, b = +c.fontWeight >= 550 ? 1 : 0, i = c.fontStyle === "italic" ? 1 : 0, z = Math.round(parseFloat(c.fontSize) * 10) / 10, col = rgb(c.color), f = c.fontFamily.split(",")[0].replace(/['"]/g, "").trim(); if (b !== (base.b ? 1 : 0)) s.b = b; if (i !== (base.i ? 1 : 0)) s.i = i; if (!v && Math.abs(z - base.fs) > .3) s.z = z; if (col && col !== bc) s.c = col; if (f && f !== base.ff) s.f = f; if (u[0] && !base.u) s.u = 1; if (u[1] && !base.k) s.k = 1; if (v) s.v = v; add(t, s); return; }
            if (n.nodeType !== 1) return; if (n.tagName === "BR") { if (n.nextSibling || n.parentNode === root) add("\n", {}); return; }
            if (/^(DIV|P|LI)$/.test(n.tagName) && runs.length && !/\n$/.test(runs[runs.length - 1].t)) add("\n", {}); var d = getComputedStyle(n).textDecorationLine || "", u2 = [u[0] || /underline/.test(d), u[1] || /line-through/.test(d)], v2 = n.tagName === "SUP" ? "sup" : n.tagName === "SUB" ? "sub" : v;
            [].forEach.call(n.childNodes, function (c) { walk(c, u2, v2); });
        }
        [].forEach.call(root.childNodes, function (c) { walk(c, [0, 0], null); });
        if (runs.length) { var l = runs[runs.length - 1]; l.t = l.t.replace(/\n+$/, ""); if (!l.t) runs.pop(); }
        runs.forEach(function (r) { delete r._k; }); return runs;
    }
    CV.placeEdit = function () {
        if (!edO) return; var o = edO, z = CV.zoom, x, y, w, lk;
        if (o.a) { lk = CV.lineLook(o); var b = CV.labelAt(o, CV.page()), W = Math.max(90, b.w + 24); x = b.x - W / 2; y = b.y - lk.fs * .8; w = W; ed.style.textAlign = "center"; ed.style.background = CV.theme().page || "#fff"; ed.style.color = lk.c; ed.style.height = "auto"; ed.style.paddingTop = 0; ed.style.transform = "scale(" + z + ")"; }
        else {
            lk = CV.look(o); var t = CV.def(o).ownText ? { x: o.lanes || CV.def(o).draw ? 6 : 6, y: 0, w: o.w - 12, h: o.lanes || o.t === "areahead" ? 30 : CV.def(o).rows ? 32 : o.h } : CV.textBox(o), p = CV.toPage(o, 0, 0); x = o.x; y = o.y; w = Math.max(30, t.w); var up = o.st && o.st.up; ed.style.background = "transparent"; ed.style.textAlign = lk.al; ed.style.color = CV.def(o).tb && !(o.st && o.st.c) ? CV.theme().tx : o.lanes || CV.def(o).ownText && CV.def(o).draw && lk.s !== "none" && (o.lanes || o.t === "areahead" || o.t === "e-table") ? "#FFFFFF" : lk.c;
            var H = ed.scrollHeight, va = t.va || lk.va, ty = va === "top" ? t.y : va === "bottom" ? t.y + t.h - ed.offsetHeight : t.y + (t.h - ed.offsetHeight) / 2; void p; void H; ed.style.transformOrigin = R(o.w / 2 * z - t.x * z) + "px " + R((o.h / 2 - ty) * z) + "px"; ed.style.transform = (o.r && !up ? "rotate(" + o.r + "deg) " : ""); ed.style.zoom = ""; x += t.x; y += ty;
        }
        var s = CV.scr(x, y); ed.style.left = R(s.x) + "px"; ed.style.top = R(s.y) + "px"; ed.style.width = (o.a ? w : w * z) + "px"; ed.style.fontFamily = CV.fam(lk.ff); ed.style.fontWeight = lk.b ? 600 : 400; ed.style.fontStyle = lk.i ? "italic" : "normal"; ed.style.lineHeight = o.a ? 1.3 : lk.ls; ed.style.fontSize = (o.a ? lk.fs : lk.fs) + "px";
        if (!o.a) { ed.style.width = w + "px"; ed.style.transformOrigin = "0 0"; var ts = (t.va || lk.va) === "top" ? t.y : (t.va || lk.va) === "bottom" ? t.y + t.h - ed.offsetHeight : t.y + (t.h - ed.offsetHeight) / 2, pp = o.r && !(o.st && o.st.up) ? CV.toPage(o, t.x, ts) : { x: o.x + t.x, y: o.y + ts }, sp = CV.scr(pp.x, pp.y); ed.style.left = R(sp.x) + "px"; ed.style.top = R(sp.y) + "px"; ed.style.transform = (o.r && !(o.st && o.st.up) ? "rotate(" + o.r + "deg) " : "") + "scale(" + z + ")"; } else ed.style.transformOrigin = "50% 50%";
    };
    CV.edit = function (o, sel) {
        if (!o || CV.guard() || CV.locked(o)) return; if (o.pr && o.pr.indexOf("w") >= 0) { VK.toast("The words of this shape are protected. Arrange > Protect opens them.", "warning"); return; } if (CV.editing) CV.endEdit(); edO = o; CV.editing = o.id; edTo = CV.json(o); if (!o.a && !CV.look) return;
        ed.hidden = false; ed.innerHTML = o.a ? esc(o.text || "").replace(/\n/g, "<br>") : toHtml(o); CV.render(); CV.placeEdit(); CV.overlay(); ed.focus({ preventScroll: true }); if (sel !== false) { var r = document.createRange(); r.selectNodeContents(ed); var s = getSelection(); s.removeAllRanges(); s.addRange(r); } if (CV.onSelect) CV.onSelect();
    };
    CV.endEdit = function (drop) {
        if (!edO) return; var o = edO, live = CV.get(o.id); edO = null; CV.editing = null; if (!live) { ed.hidden = true; ed.innerHTML = ""; CV.render(); return; } o = live;
        if (!drop) {
            if (o.a) { var t = ed.innerText.replace(/\u00a0/g, " ").replace(/\n+$/, "").trim(); if (t) o.text = t; else delete o.text; }
            else { var lk = CV.look(o), base = { b: lk.b, i: lk.i, fs: lk.fs, ff: lk.ff, c: ed.style.color ? (function () { var m = /rgb\((\d+), *(\d+), *(\d+)/.exec(getComputedStyle(ed).color); return m ? "#" + [m[1], m[2], m[3]].map(function (n) { return ("0" + (+n).toString(16)).slice(-2); }).join("").toUpperCase() : lk.c; })() : lk.c, u: lk.u, k: lk.k }, r = fromHtml(ed, base), plain = r.map(function (q) { return q.t; }).join(""), rich = r.some(function (q) { for (var k in q) if (k !== "t") return true; return false; }); o.text = plain; if (rich) o.rt = r; else delete o.rt; if (!plain && !CV.def(o).textOnly) delete o.text; if (!plain && CV.def(o).textOnly) { var pg = CV.page(); pg.shapes.splice(pg.shapes.indexOf(o), 1); CV.sel = []; } CV.grow(o); }
        }
        ed.hidden = true; ed.innerHTML = ""; if (CV.json(o) !== edTo || !CV.get(o.id)) CV.done("Words"); else CV.render(); if (CV.onSelect) CV.onSelect();
    };
    /** A shape gets taller when its words need more room (unless told to stay, or to make the words smaller). */
    CV.grow = function (o) {
        var d = CV.def(o), st = o.st || {}; if (d.tb || d.box || d.ownText || st.fit || st.stay || !CV.plain(o)) return; var t = CV.textSize(o);
        if (d.textOnly) { if (o.w < t.w + 18 && !o._w) o.w = Math.min(460, Math.ceil(t.w) + 18); t = CV.textSize(o); o.h = Math.max(20, Math.ceil(t.h) + 8); return; }
        if (t.h > t.box.h + 1) { var k = t.box.h / o.h, nh = Math.ceil(t.h / Math.max(.3, k)) + 2; o.y -= Math.round((nh - o.h) / 2); o.h = nh; }
    };
    ed.addEventListener("input", CV.placeEdit);
    ed.addEventListener("keydown", function (e) {
        e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); CV.endEdit(); view.focus(); return; }
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey || (edO && edO.a && !e.shiftKey))) { e.preventDefault(); CV.endEdit(); view.focus(); return; }
        if (e.key === "Tab") { e.preventDefault(); var o = edO; CV.endEdit(); if (o && !o.a && CV.get(o.id) && !CV.def(o).box) { var n = CV.addNext(CV.get(o.id), CV.page().dir === "tb" || CV.doc.kind === "org" ? 2 : 1); CV.done("Add shape", true); CV.select(n.id); CV.reveal(n.id); CV.edit(n); } return; }
        if ((e.ctrlKey || e.metaKey) && /^[biu]$/i.test(e.key)) { e.preventDefault(); document.execCommand({ b: "bold", i: "italic", u: "underline" }[e.key.toLowerCase()]); }
        if ((e.ctrlKey || e.metaKey) && /^s$/i.test(e.key)) { e.preventDefault(); CV.endEdit(); VK.save(VK.getContent()); }
    });
    ed.addEventListener("paste", function (e) { e.preventDefault(); e.stopPropagation(); document.execCommand("insertText", false, (e.clipboardData || window.clipboardData).getData("text/plain")); });
    ed.addEventListener("pointerdown", function (e) { e.stopPropagation(); });

    // ============================================================ copy, paste, delete, order, groups
    var CLIP = "vk-canvas:";
    CV.clip = function (list) {
        var pg = CV.page(), sh = list.filter(function (o) { return !o.a; }), all = CV.carried(sh), ids = {}; all.forEach(function (s) { ids[s.id] = 1; });
        var ls = pg.lines.filter(function (l) { return list.indexOf(l) >= 0 || (ids[l.a.s] && ids[l.b.s]); }).map(function (l) { var c = JSON.parse(CV.json(l)), r = CV.route(l, pg); if (c.a.s && !ids[c.a.s]) c.a = { x: r[0][0], y: r[0][1] }; if (c.b.s && !ids[c.b.s]) c.b = { x: r[r.length - 1][0], y: r[r.length - 1][1] }; return c; }), img = {};
        all = pg.shapes.filter(function (s) { return ids[s.id]; }).map(function (s) { if (s.img && CV.doc.img[s.img]) img[s.img] = CV.doc.img[s.img]; return JSON.parse(CV.json(s)); }); return { shapes: all, lines: ls, img: img };
    };
    CV.putClip = function (c, dx, dy) {
        var pg = CV.page(), map = {}, gm = {}, out = [], g = function (v) { return v.split("/").map(function (p) { return (gm[p] = gm[p] || CV.uid("g")); }).join("/"); }; c = CV.copy(c);
        for (var k in c.img || {}) CV.doc.img[k] = c.img[k]; c.shapes.forEach(function (s) { map[s.id] = CV.uid(); }); c.shapes.forEach(function (s) { s.id = map[s.id]; s.x += dx; s.y += dy; if (s.g) s.g = g(s.g); if (s.ly && !CV.layer(pg, s.ly)) delete s.ly; pg.shapes.push(s); out.push(s.id); });
        c.lines.forEach(function (l) { l.id = CV.uid("l"); ["a", "b"].forEach(function (e) { if (l[e].s) l[e].s = map[l[e].s]; else { l[e].x += dx; l[e].y += dy; } }); if (l.pts) l.pts.forEach(function (p) { p[0] += dx; p[1] += dy; }); if (l.g) l.g = g(l.g); if (l.ly && !CV.layer(pg, l.ly)) delete l.ly; pg.lines.push(l); out.push(l.id); }); return out;
    };
    var memClip = null, pasteN = 0;
    function copyText() { return CLIP + CV.json(CV.clip(CV.selected())); }
    CV.copySel = function (cut) { if (!CV.sel.length) { VK.toast("Choose a shape first."); return; } memClip = copyText(); pasteN = 0; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(memClip).catch(function () { }); if (cut) CV.remove("Cut"); };
    CV.pasteText = function (t) {
        if (CV.guard()) return; t = String(t || ""); if (t.indexOf(CLIP) === 0) { var c = JSON.parse(t.slice(CLIP.length)), b = CV.bounds(c.shapes.length ? c.shapes : []), r = view.getBoundingClientRect(), p = CV.pad(), cx = (view.scrollLeft + r.width / 2 - p[0]) / CV.zoom, cy = (view.scrollTop + r.height / 2 - p[1]) / CV.zoom, seen = b.w && b.x < cx + r.width / 2 / CV.zoom && b.x + b.w > cx - r.width / 2 / CV.zoom && b.y < cy + r.height / 2 / CV.zoom && b.y + b.h > cy - r.height / 2 / CV.zoom; pasteN++; var ids = CV.putClip(c, seen || !b.w ? 24 * pasteN : Math.round(cx - b.x - b.w / 2), seen || !b.w ? 24 * pasteN : Math.round(cy - b.y - b.h / 2)); CV.done("Paste", true); CV.select(ids); return; }
        t = t.trim(); if (!t) return; if (CV.pasteSmart && CV.pasteSmart(t)) return; var v = view.getBoundingClientRect(), q = CV.at({ clientX: v.left + v.width / 2, clientY: v.top + v.height / 2 }), s = CV.insert("words", q.x, q.y, { text: t.slice(0, 4000), w: 260 }); s.st = CV.mergeStyle({ al: "left" }, s.st); s._w = 1; CV.grow(s); delete s._w; CV.done("Paste words", true); CV.select(s.id);
    };
    document.addEventListener("copy", function (e) { if (typing(e.target) || !CV.sel.length || inDialog()) return; memClip = copyText(); pasteN = 0; e.clipboardData.setData("text/plain", memClip); e.preventDefault(); });
    document.addEventListener("cut", function (e) { if (typing(e.target) || !CV.sel.length || inDialog() || CV.guard()) return; memClip = copyText(); pasteN = 0; e.clipboardData.setData("text/plain", memClip); e.preventDefault(); CV.remove("Cut"); });
    document.addEventListener("paste", function (e) { if (typing(e.target) || inDialog()) return; var d = e.clipboardData, f = [].filter.call(d.files || [], function (x) { return /^image\//.test(x.type); })[0]; e.preventDefault(); if (f && CV.addPicture) { CV.addPicture(f); return; } CV.pasteText(d.getData("text/plain")); });
    function typing(t) { return t && t.closest && !!t.closest("input,textarea,select,[contenteditable='true'],[contenteditable='']"); }
    function inDialog() { return !!document.querySelector("dialog[open]"); }
    CV.typing = typing;
    CV.remove = function (label) {
        if (CV.guard()) return; var pg = CV.page(), ids = {}, kept = 0; CV.selected().forEach(function (o) { if (CV.locked(o)) { kept++; return; } ids[o.id] = 1; }); if (kept) VK.toast(kept === 1 ? "A locked shape stays. Unlock it first." : kept + " locked shapes stay. Unlock them first.", "warning"); if (!Object.keys(ids).length) return;
        // taking one step out of a line of steps joins the ones around it
        var gone = pg.shapes.filter(function (s) { return ids[s.id]; }); if (gone.length === 1 && !CV.def(gone[0]).box) { var s = gone[0], inn = pg.lines.filter(function (l) { return l.b.s === s.id && l.a.s && !ids[l.id]; }), out = pg.lines.filter(function (l) { return l.a.s === s.id && l.b.s && !ids[l.id]; }); if (inn.length === 1 && out.length === 1 && inn[0].a.s !== out[0].b.s) { inn[0].b = CV.copy(out[0].b); delete inn[0].pts; } }
        pg.shapes = pg.shapes.filter(function (s) { return !ids[s.id]; }); pg.lines = pg.lines.filter(function (l) { return !ids[l.id] && !ids[l.a.s] && !ids[l.b.s]; }); CV.sel = []; CV.done(label || "Delete", true);
    };
    var C = {                                                                 // commands that only change what is chosen
        copy: function () { CV.copySel(); }, cut: function () { CV.copySel(true); }, paste: function () { if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (t) { CV.pasteText(t || memClip); }, function () { CV.pasteText(memClip); }); else CV.pasteText(memClip); },
        del: function () { CV.remove(); }, dup: function () { if (!need(1)) return; var ids = CV.putClip(CV.clip(CV.selected()), 24, 24); CV.done("Duplicate", true); CV.select(ids); },
        selAll: function (k) { var pg = CV.page(), one = CV.selShapes()[0]; if (k === "lines") CV.select(pg.lines.map(id)); else if (k === "shapes") CV.select(pg.shapes.map(id)); else if (k === "same") { if (one) CV.select(pg.shapes.filter(function (s) { return s.t === one.t && !CV.hidden(s); }).map(id)); else VK.toast("Choose a shape first."); } else if (k === "loose") { var j = {}; pg.lines.forEach(function (l) { j[l.a.s] = j[l.b.s] = 1; }); CV.select(pg.shapes.filter(function (s) { return !j[s.id] && !CV.def(s).box; }).map(id)); } else CV.select(pg.shapes.concat(pg.lines).filter(function (o) { return !CV.hidden(o); }).map(id)); },
        group: function () { if (!need(2)) return; var g = CV.uid("g"); CV.selected().forEach(function (o) { o.g = o.g ? g + "/" + o.g : g; }); CV.done("Group"); }, ungroup: function () { CV.selected().forEach(function (o) { if (!o.g) return; var p = o.g.split("/").slice(1).join("/"); if (p) o.g = p; else delete o.g; }); CV.inside = null; CV.done("Ungroup"); },
        order: function (k) { var pg = CV.page(); ["shapes", "lines"].forEach(function (n) { var l = pg[n], on = l.filter(function (o) { return CV.sel.indexOf(o.id) >= 0; }), off = l.filter(function (o) { return CV.sel.indexOf(o.id) < 0; }); if (!on.length) return; if (k === "front") pg[n] = off.concat(on); else if (k === "back") pg[n] = on.concat(off); else { var i, a = l.slice(), t; if (k === "up") for (i = a.length - 2; i >= 0; i--) { if (CV.sel.indexOf(a[i].id) >= 0 && CV.sel.indexOf(a[i + 1].id) < 0) { t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } } else for (i = 1; i < a.length; i++) if (CV.sel.indexOf(a[i].id) >= 0 && CV.sel.indexOf(a[i - 1].id) < 0) { t = a[i]; a[i] = a[i - 1]; a[i - 1] = t; } pg[n] = a; } }); CV.selLines().forEach(function (l) { if (k === "front") l.top = 1; if (k === "back") delete l.top; }); CV.done("Order", true); },
        align: function (k) { var s = free(); if (s.length < 2) { if (s.length === 1) { var pg = CV.page(), o = s[0]; if (k === "l") o.x = 30; if (k === "c") o.x = (pg.w - o.w) / 2; if (k === "r") o.x = pg.w - o.w - 30; if (k === "t") o.y = 30; if (k === "m") o.y = (pg.h - o.h) / 2; if (k === "b") o.y = pg.h - o.h - 30; CV.done("Line up"); return; } need(2); return; } var b = CV.bounds(s), f = CV.box(s[0]); s.forEach(function (o) { var q = CV.box(o), ox = o.x - q.x, oy = o.y - q.y; if (k === "l") o.x = b.x + ox; if (k === "r") o.x = b.x + b.w - q.w + ox; if (k === "c") o.x = f.x + f.w / 2 - q.w / 2 + ox; if (k === "t") o.y = b.y + oy; if (k === "b") o.y = b.y + b.h - q.h + oy; if (k === "m") o.y = f.y + f.h / 2 - q.h / 2 + oy; }); CV.done("Line up"); },
        space: function (k) { var s = free(); if (s.length < 3) { VK.toast("Choose three or more shapes to space them evenly."); return; } var hz = k === "h"; s.sort(function (a, b) { return hz ? a.x - b.x : a.y - b.y; }); var a = s[0], z = s[s.length - 1], tot = s.reduce(function (m, o) { return m + (hz ? o.w : o.h); }, 0), gap = ((hz ? z.x + z.w - a.x : z.y + z.h - a.y) - tot) / (s.length - 1), at = hz ? a.x : a.y; s.forEach(function (o) { if (hz) { o.x = Math.round(at); at += o.w + gap; } else { o.y = Math.round(at); at += o.h + gap; } }); CV.done("Space evenly"); },
        same: function (k) { var s = free(); if (s.length < 2) { need(2); return; } s.slice(1).forEach(function (o) { var c = CV.center(o); if (k !== "h") o.w = s[0].w; if (k !== "w") o.h = s[0].h; o.x = c.x - o.w / 2; o.y = c.y - o.h / 2; }); CV.done("Same size"); },
        turn: function (k) { if (!need(1)) return; var s = CV.selShapes(), b = CV.bounds(s), cx = b.x + b.w / 2, cy = b.y + b.h / 2, a = +k; s.forEach(function (o) { var c = CV.center(o), t = a * Math.PI / 180, x = c.x - cx, y = c.y - cy; o.x = cx + x * Math.cos(t) - y * Math.sin(t) - o.w / 2; o.y = cy + x * Math.sin(t) + y * Math.cos(t) - o.h / 2; o.r = ((o.r || 0) + a + 360) % 360; if (!o.r) delete o.r; }); CV.done("Turn"); },
        flip: function (k) { if (!need(1)) return; var s = CV.selShapes(), b = CV.bounds(s); s.forEach(function (o) { if (k === "h") { if (o.fx) delete o.fx; else o.fx = 1; o.x = 2 * b.x + b.w - o.x - o.w; } else { if (o.fy) delete o.fy; else o.fy = 1; o.y = 2 * b.y + b.h - o.y - o.h; } }); CV.done("Flip"); },
        lock: function () { if (!need(1)) return; var all = CV.selected().every(function (o) { return o.lk; }); CV.selected().forEach(function (o) { if (all) delete o.lk; else o.lk = 1; }); CV.done(all ? "Unlock" : "Lock"); VK.toast(all ? "Unlocked. You can move it again." : "Locked. It can't be moved, changed or deleted by mistake."); },
        reroute: function () { var l = CV.selLines(), pg = CV.page(), sh = CV.sel; if (!l.length) l = pg.lines.filter(function (q) { return !sh.length || sh.indexOf(q.a.s) >= 0 || sh.indexOf(q.b.s) >= 0; }); l.forEach(function (q) { delete q.pts; delete q.a.p; delete q.b.p; delete q.tp; }); CV.done("Straighten lines"); },
        turnround: function () { var l = CV.selLines(); if (!l.length) { VK.toast("Choose a line first."); return; } l.forEach(function (q) { var t = q.a; q.a = q.b; q.b = t; if (q.pts) q.pts.reverse(); }); CV.done("Turn the line round"); }
    };
    function id(o) { return o.id; }
    function need(n) { if (CV.sel.length >= n) return true; VK.toast(n > 1 ? "Choose two or more shapes first. Hold Shift and click them." : "Choose a shape first."); return false; }
    function free() { return CV.selShapes().filter(function (o) { return !CV.locked(o); }); }
    CV.need = need; CV.cmd = C;
    Object.keys(C).forEach(function (k) { VK.on("cv-" + k, function (a, el) { if (!/^(copy|selAll)$/.test(k) && CV.guard()) return; if (CV.editing) CV.endEdit(); C[k](a, el); }); });

    // ============================================================ tools and keys
    CV.setTool = function (t, arg) { if (CV.tool === "path" && t !== "path" && CV.toolEnd) CV.toolEnd(); CV.tool = t; CV.stamp = t === "stamp" ? arg : null; view.setAttribute("data-tool", t); [].forEach.call(document.querySelectorAll("[data-cmd='tool']"), function (b) { b.classList.toggle("on", b.getAttribute("data-arg") === (arg && t !== "stamp" ? t + ":" + arg : t)); }); hoverPts = null; CV.overlay(); if (CV.onTool) CV.onTool(t); };
    VK.on("tool", function (t) { if (t !== "select" && t !== "pan" && CV.guard()) return; if (CV.editing) CV.endEdit(); var p = t.split(":"); if (CV.tool === p[0] && t !== "select") p = ["select"]; CV.setTool(p[0], p[1]); });
    VK.on("connectMode", function () { if (CV.guard()) return; CV.setTool(CV.tool === "connect" ? "select" : "connect"); if (CV.tool === "connect") VK.toast("Pull from one shape to another to join them."); });
    document.addEventListener("keyup", function (e) { if (e.key === " ") { CV.space = false; view.classList.remove("cv-pan"); } });
    document.addEventListener("keydown", function (e) {
        if (typing(e.target) || inDialog() || e.defaultPrevented) return; var c = e.ctrlKey || e.metaKey, k = e.key, l = k.toLowerCase(), inBar = e.target.closest && e.target.closest(".vk-ribbon,.vk-appbar,.cv-shelf,.cv-panel,.vkx-pop,.cv-tabs"), go = function (cmd, arg) { e.preventDefault(); VK.handlers[cmd](arg); };
        if (CV.playKey && CV.playKey(e)) return; if (inBar && /^(Enter| |Tab|Arrow.*)$/.test(k)) return;
        if (c && l === "z") return go(e.shiftKey ? "cvRedo" : "cvUndo"); if (c && l === "y") return go("cvRedo"); if (c && l === "a") return go("cv-selAll"); if (c && l === "d") return go("cv-dup"); if (c && l === "g") return go(e.shiftKey ? "cv-ungroup" : "cv-group"); if (c && l === "l" && !e.shiftKey) return go("cv-lock");
        if (c && l === "s") { e.preventDefault(); VK.handlers.fileSave(); return; } if (c && l === "f") return go("find"); if (c && l === "p") return go("print"); if (c && (k === "=" || k === "+")) return go("zoomIn"); if (c && k === "-") return go("zoomOut"); if (c && k === "0") { e.preventDefault(); VK.setZoom(100); return; }
        if (c && /^[biu]$/.test(l)) return go("fmt", { b: "b", i: "i", u: "u" }[l]); if (c && k === "]") return go("cv-order", e.shiftKey ? "front" : "up"); if (c && k === "[") return go("cv-order", e.shiftKey ? "back" : "down"); if (c) return;
        if (k === " ") { CV.space = true; view.classList.add("cv-pan"); e.preventDefault(); return; }
        if (k === "Delete" || k === "Backspace") return go("cv-del"); if (k === "Escape") { if (CV.brush) { CV.brush = null; view.classList.remove("cv-brush"); return; } if (CV.tool !== "select") { CV.setTool("select"); return; } CV.inside = null; CV.select([]); return; }
        if (k === "F2" || k === "Enter") { var o = CV.selected()[0]; if (o) { e.preventDefault(); CV.edit(o); } return; }
        if (k === "Tab") { var s = CV.selShapes()[0], pg = CV.page(); if (s && CV.sel.length === 1 && !e.shiftKey && !CV.readOnly && !CV.def(s).box) { e.preventDefault(); var n = CV.addNext(s, pg.dir === "tb" || CV.doc.kind === "org" ? 2 : 1); CV.done("Add shape", true); CV.select(n.id); CV.edit(n); } else if (pg.shapes.length) { e.preventDefault(); var i = s ? pg.shapes.indexOf(s) : -1; i = (i + (e.shiftKey ? -1 : 1) + pg.shapes.length) % pg.shapes.length; CV.select(pg.shapes[i].id); CV.reveal(pg.shapes[i].id); } return; }
        if (/^Arrow/.test(k)) { if (!CV.sel.length || CV.readOnly) return; e.preventDefault(); var st = e.shiftKey ? 10 : e.altKey ? 1 : (CV.page().grid || 24) / 4, dx = k === "ArrowLeft" ? -st : k === "ArrowRight" ? st : 0, dy = k === "ArrowUp" ? -st : k === "ArrowDown" ? st : 0, all = CV.carried(free()); all.forEach(function (o) { o.x += dx; o.y += dy; }); CV.selLines().forEach(function (q) { ["a", "b"].forEach(function (n) { if (!q[n].s) { q[n].x += dx; q[n].y += dy; } }); (q.pts || []).forEach(function (p) { p[0] += dx; p[1] += dy; }); }); CV.stale(CV.page()); CV.render(); clearTimeout(CV._nudge); CV._nudge = setTimeout(function () { CV.done("Move"); }, 350); return; }
        if (e.altKey) return;
        if (CV.sel.length === 1 && k.length === 1 && !CV.readOnly) { var w0 = CV.selected()[0]; if (w0 && !CV.locked(w0) && !(CV.def(w0) && !w0.a && CV.def(w0).rows)) { CV.edit(w0); return; } }        // typing goes into the chosen shape
        var T1 = { v: "select", c: "connect", t: "text", h: "pan", p: "pen" }[l]; if (T1) return go("tool", T1); if (CV.readOnly) return;
        var quick = { r: "step", d: "decision", s: "start", o: "oval", n: "note" }[l]; if (quick) { e.preventDefault(); CV.addShape(quick); }
    });
    /** Clicked on the shelf or typed: goes next to the chosen shape, joined to it, or in the middle of the screen. */
    CV.addShape = function (t) {
        if (CV.guard()) return; var d = CV.defs[t], one = CV.sel.length === 1 ? CV.selShapes()[0] : null, s, join = one && !CV.def(one).box && !CV.def(one).free && !CV.def(one).textOnly && !d.box && !d.free && !d.textOnly && !d.lineOnly && d.role !== "note" && CV.page().shapes.length < 3000;
        if (join) s = CV.addNext(one, CV.page().dir === "tb" || CV.doc.kind === "org" || CV.doc.kind === "network" ? 2 : 1, t);
        else { var r = view.getBoundingClientRect(), p = CV.at({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }), pg = CV.page(), w = d.w, h = d.h, q; p.x = Math.max(w / 2 + 20, Math.min(pg.w - w / 2 - 20, p.x)); p.y = Math.max(h / 2 + 20, Math.min(pg.h - h / 2 - 20, p.y)); q = d.box ? { x: p.x - w / 2, y: p.y - h / 2 } : CV.free(p.x - w / 2, p.y - h / 2, w, h); s = CV.insert(t, Math.round(q.x + w / 2), Math.round(q.y + h / 2)); }
        CV.done("Add " + d.name, true); CV.select(s.id); CV.reveal(s.id); if (CV.used) CV.used(t); return s;
    };

    // ============================================================ the format painter
    VK.on("painter", function () { var o = CV.selected()[0]; if (!o) { VK.toast("Choose the shape whose look you want to copy."); return; } CV.brush = { a: !!o.a, st: CV.copy(o.st || {}), t: o.t }; view.classList.add("cv-brush"); VK.toast("Now click the shapes that should look the same. Esc stops."); });
    CV.paintOn = function (o, e) { if (!CV.brush || CV.locked(o)) return; (CV.sel.indexOf(o.id) >= 0 ? CV.selected() : [o]).forEach(function (q) { if (!!q.a !== CV.brush.a) return; q.st = CV.copy(CV.brush.st); if (!q.a) delete q.rt; }); CV.done("Copy the look"); if (!e.ctrlKey && !e.shiftKey) { CV.brush = null; view.classList.remove("cv-brush"); } };
})();
