/* Akshara Pages · Picture colours. Pictures from our own picture library (covers, template art, illustrations)
   are drawn from a scene and four colours [main, second, light, dark]. This window redraws the picture in
   ready-made colours, the document's own colours, or colours the person mixes and saves ("My colours").
   img data-art = "scene|palIndex" or "scene|#main,#second,#light,#dark". My colours live in localStorage vk-art-mypals.
   ES5 only. */
(function () {
    "use strict";
    var PG = window.PG; if (!PG || !window.VK) return;
    var on = VK.on, page = PG.page, KEY = "vk-art-mypals";
    var ROLES = [["Main", "the biggest shapes"], ["Second", "shadows and details"], ["Light", "sky and soft areas"], ["Dark", "deep parts and outlines"]];
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function V() { return window.VKArt; }
    function mine() { try { return JSON.parse(localStorage.getItem(KEY) || "[]") || []; } catch (x) { return []; } }
    function saveMine(l) { try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, 24))); } catch (x) { } }
    function docCols() { var t = PG.doc && PG.doc.theme; return t && t.pal && t.pal.length >= 4 ? [t.pal[0], t.pal[1], t.pal[2], t.pal[3]] : null; }
    function hex(c) { c = String(c || "").trim(); if (/^#[0-9a-f]{3}$/i.test(c)) c = "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]; return /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : "#888888"; }

    /** What a library picture was drawn from: { scene, cols }, or null for a photo. */
    function info(img) {
        var A = V(); if (!A || !img) return null;
        var a = img.getAttribute("data-art");
        if (a) {
            var p = a.split("|"), cols = /#/.test(p[1] || "") ? p[1].split(",") : (A.palettes[+p[1] || 0] || A.palettes[0])[1];
            return { scene: p[0], cols: cols.map(hex) };
        }
        var cv = img.closest(".pg-cover");
        if (cv && PG.COVERS) {
            var c = PG.COVERS.filter(function (x) { return x[0] === cv.getAttribute("data-cover"); })[0];
            if (c) return { scene: c[2], cols: A.palettes[c[3]][1].map(hex) };
        }
        return null;
    }
    PG.artInfo = info;

    function swatch(cols) { return "<span class='pac-sw'>" + cols.map(function (c) { return "<i style='background:" + c + "'></i>"; }).join("") + "</span>"; }
    function curImg() { return page.querySelector("img.pg-img-on"); }

    on("pgArtColors", function () {
        var img = curImg(), A = V();
        if (!img) { VK.toast("Click a picture first.", "info"); return; }
        if (!A) { VK.toast("The picture library didn't load.", "error"); return; }
        var known = info(img), st = known ? { scene: known.scene, cols: known.cols.slice() } : { scene: A.scenes[0].id, cols: A.palettes[0][1].map(hex) };
        var w = img.naturalWidth || 1280, h = img.naturalHeight || 720, dc = docCols();
        function lists() {
            var my = mine();
            return "<div class='pac-h'>Ready-made colours</div><div class='pac-pals'>" + A.palettes.map(function (p, i) { return "<button type='button' data-pac-pal='" + i + "' title='" + esc(p[0]) + "'>" + swatch(p[1]) + "<small>" + esc(p[0]) + "</small></button>"; }).join("") + "</div>" +
                (dc ? "<div class='pac-h'>From this document</div><div class='pac-pals'><button type='button' data-pac-doc='1' title='The colours of Design › Colours'>" + swatch(dc) + "<small>Document colours</small></button></div>" : "") +
                "<div class='pac-h'>My colours</div><div class='pac-pals' id='pacMine'>" + (my.length ? my.map(function (p, i) { return "<button type='button' data-pac-my='" + i + "' title='" + esc(p.name) + "'>" + swatch(p.cols) + "<small>" + esc(p.name) + "</small><b data-pac-del='" + i + "' title='Remove'>×</b></button>"; }).join("") : "<p class='pac-none'>None yet. Mix colours below and press Save.</p>") + "</div>";
        }
        var html = "<div class='pac'>" +
            "<div class='pac-left'><img id='pacPrev' alt='Preview'/>" +
            "<label class='pac-row'>Picture <select id='pacScene'>" + A.scenes.map(function (s) { return "<option value='" + s.id + "'" + (s.id === st.scene ? " selected" : "") + ">" + esc(s.name) + "</option>"; }).join("") + "</select></label>" +
            (known ? "" : "<p class='pac-note'>This picture isn't from the picture library, so pick a scene. The picture will be replaced.</p>") +
            "<div class='pac-h'>Make your own</div><div class='pac-mix'>" + ROLES.map(function (r, i) { return "<label title='" + r[1] + "'><input type='color' data-pac-c='" + i + "' value='" + st.cols[i] + "'/><span>" + r[0] + "<small>" + r[1] + "</small></span></label>"; }).join("") + "</div>" +
            "<div class='pac-row'><input type='text' id='pacName' placeholder='Name, e.g. Our brand' maxlength='30'/><button type='button' class='vk-btn' data-pac-save='1'><i class='fa fa-floppy-o'></i> Save to My colours</button></div>" +
            "<label class='pac-check'><input type='checkbox' id='pacDoc'/> Also use these colours for the document's headings and lines</label>" +
            "</div><div class='pac-right' id='pacLists'>" + lists() + "</div></div>";
        var body = PG.panel("Picture colours", "paint-brush", html, "Use these colours", function () {
            var s = A.svg(st.scene, st.cols, { mode: "full", w: w, h: h });
            A.raster(s, w, h, "image/jpeg").then(function (src) {
                img.src = src; img.setAttribute("data-art", st.scene + "|" + st.cols.join(","));
                if (PG.fval("pacDoc")) {
                    var t = PG.doc.theme || {};
                    PG.doc.theme = { id: "cs", name: "Picture colours", pal: [st.cols[0], st.cols[1], st.cols[2], st.cols[3]], font: t.font || 0, acc: t.acc };
                    if (t.fontPair) PG.doc.theme.fontPair = t.fontPair;
                    if (PG.applyDesign) PG.applyDesign();
                    if (VK.colorPickers && VK.colorPickers.refresh) VK.colorPickers.refresh();
                }
                PG.changed(); VK.toast("Picture colours changed.", "success");
            });
        }, "820px");
        if (!body) return;
        var prev = document.getElementById("pacPrev"), timer = 0;
        function paint() {
            clearTimeout(timer);
            timer = setTimeout(function () { prev.src = A.url(A.svg(st.scene, st.cols, { mode: "full", w: 640, h: Math.round(640 * h / w) })); }, 40);
            [].forEach.call(body.querySelectorAll("[data-pac-c]"), function (inp) { inp.value = st.cols[+inp.getAttribute("data-pac-c")]; });
        }
        function use(cols) { st.cols = cols.map(hex); paint(); }
        paint();
        body.addEventListener("input", function (e) {
            var c = e.target.closest("[data-pac-c]"); if (c) { st.cols[+c.getAttribute("data-pac-c")] = c.value; paint(); }
        });
        body.addEventListener("change", function (e) { if (e.target.id === "pacScene") { st.scene = e.target.value; paint(); } });
        body.addEventListener("click", function (e) {
            var t = e.target, del = t.closest("[data-pac-del]");
            if (del) { e.stopPropagation(); var l = mine(); l.splice(+del.getAttribute("data-pac-del"), 1); saveMine(l); document.getElementById("pacLists").innerHTML = lists(); return; }
            var p = t.closest("[data-pac-pal]"), m = t.closest("[data-pac-my]"), d = t.closest("[data-pac-doc]"), sv = t.closest("[data-pac-save]");
            if (p) use(A.palettes[+p.getAttribute("data-pac-pal")][1]);
            else if (m) use(mine()[+m.getAttribute("data-pac-my")].cols);
            else if (d) use(docCols());
            else if (sv) {
                var n = (document.getElementById("pacName").value || "").trim() || "My colours " + (mine().length + 1), l2 = mine().filter(function (x) { return x.name !== n; });
                l2.unshift({ name: n, cols: st.cols.slice() }); saveMine(l2);
                document.getElementById("pacLists").innerHTML = lists(); VK.toast("Saved as “" + n + "” in My colours.", "success");
            }
            if (p || m || d) [].forEach.call(body.querySelectorAll(".pac-pals button"), function (b) { b.classList.toggle("on", b === (p || m || d)); });
        });
    });

    // the picture bar over a clicked picture gets a Colours button for library pictures
    var bar = document.getElementById("imgBar");
    if (bar && !bar.querySelector("[data-cmd='pgArtColors']")) {
        var b = document.createElement("button"); b.type = "button"; b.setAttribute("data-cmd", "pgArtColors");
        b.title = "Picture colours | Redraw this picture in other colours, or mix your own";
        b.innerHTML = "<i class='fa fa-paint-brush'></i> Colours";
        var alt = bar.querySelector("[data-cmd='imgAlt']"); bar.insertBefore(b, alt);
        page.addEventListener("click", function (e) { var img = e.target.closest && e.target.closest("img"); b.hidden = !(img && info(img)); });
    }
})();
