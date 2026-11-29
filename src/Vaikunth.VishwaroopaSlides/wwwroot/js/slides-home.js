/* Vishwaroopa Slides · Home extras: character spacing, text direction, columns, bullet and number styles,
   Convert to SmartArt (turns a list into a diagram of shapes) and Add-ins. */
(function () {
    "use strict";
    var SL = window.SL; if (!SL) return;
    function on(cmd, fn) { VK.on(cmd, fn); }
    function onEdit() { var cur = SL.editing(); SL.stopEdit(true); if (cur >= 0) SL.sel = [cur]; }
    function textBoxes() { return SL.selBoxes().filter(function (b) { return b.kind === "text" || b.kind === "shape"; }); }

    // ---------------------------------------------------------------- font and paragraph
    on("charSpacing", function (v) { onEdit(); SL.each(function (b) { b.charSp = +v || 0; if (!b.charSp) delete b.charSp; }); });
    on("textDir", function (v) { onEdit(); SL.each(function (b) { if (v === "horz") delete b.textDir; else b.textDir = v; }); });
    on("textCols", function (v) { onEdit(); SL.each(function (b) { b.cols = +v || 1; if (b.cols < 2) delete b.cols; }); });

    /** The lines of a box's text, one per paragraph or list item. */
    function lines(html) {
        var d = document.createElement("div"); d.innerHTML = String(html || "").replace(/<br\s*\/?>/gi, "\n");
        var out = [];
        (function walk(n) {
            Array.prototype.forEach.call(n.childNodes, function (c) {
                if (c.nodeType === 3) { c.nodeValue.split("\n").forEach(function (t, i) { if (i && out.length) out.push(""); if (!out.length) out.push(""); out[out.length - 1] += t; }); return; }
                if (c.nodeType !== 1) return;
                if (/^(P|DIV|LI|H\d|BLOCKQUOTE)$/.test(c.tagName) && !c.querySelector("p,div,li")) { out.push(c.textContent); out.push(""); return; }
                walk(c);
            });
        })(d);
        return out.map(function (t) { return t.replace(/\s+/g, " ").trim(); }).filter(Boolean);
    }
    SL.textLines = lines;
    function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function asList(b, tag) {
        if (new RegExp("<" + tag + "[\\s>]", "i").test(b.html)) return;
        var ls = lines(b.html); if (!ls.length) ls = [""];
        b.html = "<" + tag + ">" + ls.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</" + tag + ">";
    }
    on("bulletStyle", function (k) { onEdit(); SL.each(function (b) { if (b.kind !== "text" && b.kind !== "shape") return; asList(b, "ul"); b.bullet = k; delete b.numStyle; }); });
    on("numStyle", function (k) { onEdit(); SL.each(function (b) { if (b.kind !== "text" && b.kind !== "shape") return; asList(b, "ol"); b.numStyle = k; delete b.bullet; }); });

    // ---------------------------------------------------------------- Convert to SmartArt
    on("smartArt", function (kind) {
        onEdit();
        var bs = textBoxes();
        if (bs.length !== 1) { VK.toast("Select one text box with a list (each line becomes a shape).", "info"); return; }
        var b = bs[0], items = lines(b.html);
        if (items.length < 2) { VK.toast("Put two or more lines in the box first. Each line becomes one shape.", "info"); return; }
        if (items.length > 10) items = items.slice(0, 10);
        SL.mark();
        var boxes = SL.slide().boxes, at = boxes.indexOf(b), n = items.length, pal = SL.palette(), made = [], ratio = SL.W() / SL.H;
        var X = b.x, Y = b.y, Wd = b.w, Ht = b.h, fs = Math.max(12, Math.min(24, Math.round((b.fontSize || 24) * (n > 5 ? .7 : .85))));
        function add(shape, x, y, w, h, text, i, extra) {
            var nb = Object.assign({ id: SL.uid(), kind: "shape", shape: shape, x: x, y: y, w: w, h: h, rot: 0, opacity: 1, html: esc(text), fontSize: fs, fill: pal[i % pal.length], color: "#FFFFFF", line: "none", align: "center", valign: "middle", shadow: true }, extra || {});
            made.push(nb);
        }
        if (kind === "process") {
            var w = Wd / n, h = Math.min(Ht, w * ratio * .55);
            items.forEach(function (t, i) { add("chevron", X + i * w, Y + (Ht - h) / 2, w * 1.04, h, t, i); });
        } else if (kind === "blocks") {
            var cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols), gx = 1.6, gy = 1.6 * ratio;
            var bw = (Wd - gx * (cols - 1)) / cols, bh = (Ht - gy * (rows - 1)) / rows;
            items.forEach(function (t, i) { add("round", X + (i % cols) * (bw + gx), Y + Math.floor(i / cols) * (bh + gy), bw, bh, t, i); });
        } else if (kind === "steps") {
            var sw = Wd / n, sh = Ht / n;
            items.forEach(function (t, i) { add("rect", X + i * sw, Y + Ht - (i + 1) * sh, sw * .96, (i + 1) * sh, t, i, { valign: "top" }); });
        } else if (kind === "list") {
            var g = 1.2 * ratio, lh = (Ht - g * (n - 1)) / n;
            items.forEach(function (t, i) { add("round", X, Y + i * (lh + g), Wd, lh, t, i, { align: "left" }); });
        } else if (kind === "cycle") {
            var cx = X + Wd / 2, cy = Y + Ht / 2, rx = Wd / 2 * .72, ry = Ht / 2 * .72, d = Math.min(Wd * .9 / Math.max(3, n) * 1.6, Ht * .9 / Math.max(3, n) * 1.6 * ratio, 22);
            var ew = d, eh = d / ratio;
            items.forEach(function (t, i) { var a = -Math.PI / 2 + i * 2 * Math.PI / n; add("ellipse", cx + rx * Math.cos(a) - ew / 2, cy + ry * Math.sin(a) - eh / 2, ew, eh, t, i); });
        } else return;
        boxes.splice.apply(boxes, [at, 1].concat(made));
        SL.sel = made.map(function (_, i) { return at + i; });
        SL.commit();
        VK.toast("Turned " + n + " lines into a diagram. Each shape can be moved, recoloured or edited.", "success");
    });

    // ---------------------------------------------------------------- Add-ins
    on("addins", function () { var d = document.getElementById("slAddinsDialog"); if (d && !d.open) d.showModal(); });
    function titleOf(s) { var t = s.boxes.filter(function (b) { return b.role === "title"; })[0]; return t ? lines(t.html).join(" ") : ""; }
    function titleCase(t) { return t.toLowerCase().replace(/(^|[\s\-(])(\p{L})/gu, function (m, a, c) { return a + c.toUpperCase(); }); }
    on("addinRun", function (kind) {
        var d = document.getElementById("slAddinsDialog"); if (d && d.open) VK.closeDialog(d);
        SL.stopEdit(true);
        var deck = SL.deck, n = 0;
        if (kind === "agenda" || kind === "thanks") {
            SL.mark();
            var s = SL.makeSlide(kind === "agenda" ? "content" : "title");
            var t = s.boxes.filter(function (b) { return b.role === "title"; })[0], body = s.boxes.filter(function (b) { return b.role === "body" || b.role === "subtitle"; })[0];
            if (kind === "agenda") {
                var titles = deck.slides.map(titleOf).filter(Boolean);
                if (!titles.length) { VK.toast("Give your slides titles first; the agenda lists them.", "info"); return; }
                t.html = "Agenda"; body.html = "<ul>" + titles.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
                deck.slides.splice(Math.min(1, deck.slides.length), 0, s); SL.cur = Math.min(1, deck.slides.length - 1);
            } else {
                t.html = "Thank you"; if (body) body.html = "Questions and thoughts are welcome";
                deck.slides.push(s); SL.cur = deck.slides.length - 1;
            }
            SL.sel = []; SL.draw(); SL.changed();
            VK.toast(kind === "agenda" ? "Added an agenda slide after the first slide." : "Added a thank-you slide at the end.", "success"); return;
        }
        if (kind === "titlecase" || kind === "tidy") {
            SL.mark();
            deck.slides.forEach(function (s) {
                s.boxes.forEach(function (b) {
                    if (!b.html || (kind === "titlecase" && b.role !== "title")) return;
                    var dv = document.createElement("div"); dv.innerHTML = b.html;
                    var w = document.createTreeWalker(dv, NodeFilter.SHOW_TEXT), x, before = b.html;
                    while ((x = w.nextNode())) x.nodeValue = kind === "titlecase" ? titleCase(x.nodeValue) : x.nodeValue.replace(/[  ]{2,}/g, " ").replace(/ ([,.;:!?])/g, "$1");
                    b.html = dv.innerHTML; if (b.html !== before) n++;
                });
            });
            SL.draw(); SL.changed();
            VK.toast(n ? (kind === "titlecase" ? "Capitalised " + n + " title" + (n === 1 ? "." : "s.") : "Tidied the spaces in " + n + " box" + (n === 1 ? "." : "es.")) : "Nothing needed changing.", n ? "success" : "info"); return;
        }
        if (kind === "empty") {
            SL.mark();
            deck.slides.forEach(function (s) { s.boxes = s.boxes.filter(function (b) { var keep = !(b.kind === "text" && !b.role && !lines(b.html).length); if (!keep) n++; return keep; }); });
            SL.sel = []; SL.draw(); SL.changed();
            VK.toast(n ? "Removed " + n + " empty text box" + (n === 1 ? "." : "es.") : "No empty text boxes found.", n ? "success" : "info"); return;
        }
        if (kind === "words") {
            var bx = textBoxes()[0];
            var txt = bx ? lines(bx.html).join(" ") : "", num = parseFloat(txt.replace(/[₹,\s]/g, ""));
            if (!bx || isNaN(num)) { VK.toast("Select a box that holds an amount, like 1,25,000.", "info"); return; }
            SL.mark(); bx.html = esc(txt) + "<br>" + esc(VK.inWords(num)); SL.commit(); return;
        }
        if (kind === "time") {
            var words = 0; deck.slides.forEach(function (s) { s.boxes.forEach(function (b) { words += lines(b.html).join(" ").split(/\s+/).filter(Boolean).length; }); words += String(s.notes || "").split(/\s+/).filter(Boolean).length; });
            var mins = Math.max(1, Math.round(deck.slides.length * .75 + words / 130));
            VK.toast(deck.slides.length + " slides and " + words + " words: plan about " + mins + " minute" + (mins === 1 ? "" : "s") + " to present.", "info", { timeout: 9000 });
        }
    });
})();
