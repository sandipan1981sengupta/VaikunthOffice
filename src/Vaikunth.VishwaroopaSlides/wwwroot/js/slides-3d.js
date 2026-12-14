/* Vishwaroopa Slides · 3-D models. Our own models built from simple solids, or a .glb file from the device.
   Drawn with three.js (MIT, loaded only when needed). The slide keeps a picture of the model (b.img) so thumbnails,
   printing and PowerPoint downloads work without 3-D; in the show a model can turn slowly.
   b.kind "model3d", b.m = { prim | src (glb data URL), color, metal, rx, ry, rz, zoom, spin } */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc;
    var LIB = "/_content/Vaikunth.VishwaroopaSlides/lib/three/";
    function lib() { return window.THREE && THREE.GLTFLoader ? Promise.resolve() : VK.loadScript(LIB + "three.min.js").then(function () { return VK.loadScript(LIB + "GLTFLoader.js"); }); }
    function rad(d) { return (d || 0) * Math.PI / 180; }

    // ------------------------------------------------------------ our own models
    var MODELS = [
        ["cube", "Cube", "#4F7CFF"], ["sphere", "Sphere", "#E8B04B"], ["torus", "Ring donut", "#E0245E"], ["knot", "Knot", "#7C5CFF"],
        ["cone", "Cone", "#2E9D5B"], ["cylinder", "Cylinder", "#0EA5E9"], ["pyramid", "Pyramid", "#D9822B"], ["gem", "Gem", "#14B8A6"],
        ["diamond", "Diamond", "#60A5FA"], ["capsule", "Capsule", "#F472B6"], ["planet", "Ringed planet", "#F59E0B"], ["rocket", "Rocket", "#EF4444"],
        ["tree", "Tree", "#22A35A"], ["house", "House", "#C2410C"], ["trophy", "Trophy", "#EAB308"], ["vase", "Vase", "#8B5CF6"],
        ["pawn", "Chess pawn", "#1F2238"], ["mug", "Mug", "#0F766E"], ["bulb", "Idea bulb", "#FACC15"], ["molecule", "Molecule", "#38BDF8"],
        ["bars", "3-D bar chart", "#4F7CFF"], ["coin", "Coin", "#D4A017"], ["arrow", "Arrow", "#E11D48"], ["stairs", "Steps", "#64748B"]
    ];
    SL.models3d = MODELS;
    function mat(c, metal) { return new THREE.MeshStandardMaterial({ color: new THREE.Color(c), metalness: metal == null ? .15 : metal, roughness: metal > .5 ? .28 : .45 }); }
    function lathe(pts, m) { return new THREE.Mesh(new THREE.LatheGeometry(pts.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 48), m); }
    function build(kind, c, metal) {
        var g = new THREE.Group(), m = mat(c, metal), add = function (geo, mm, x, y, z) { var o = new THREE.Mesh(geo, mm || m); o.position.set(x || 0, y || 0, z || 0); g.add(o); return o; };
        var dark = mat(new THREE.Color(c).multiplyScalar(.55), metal), white = mat("#F4F5FA", .05);
        switch (kind) {
            case "cube": add(new THREE.BoxGeometry(1.4, 1.4, 1.4)); break;
            case "sphere": add(new THREE.SphereGeometry(1, 48, 32)); break;
            case "torus": add(new THREE.TorusGeometry(.9, .38, 32, 72)); break;
            case "knot": add(new THREE.TorusKnotGeometry(.8, .26, 160, 24)); break;
            case "cone": add(new THREE.ConeGeometry(.9, 1.8, 48)); break;
            case "cylinder": add(new THREE.CylinderGeometry(.8, .8, 1.6, 48)); break;
            case "pyramid": add(new THREE.ConeGeometry(1.1, 1.5, 4)); break;
            case "gem": add(new THREE.IcosahedronGeometry(1, 0)); break;
            case "diamond": add(new THREE.OctahedronGeometry(1, 0)).scale.set(1, 1.3, 1); break;
            case "capsule": add(new THREE.CapsuleGeometry(.55, 1.1, 12, 32)); break;
            case "planet": add(new THREE.SphereGeometry(.8, 48, 32)); add(new THREE.TorusGeometry(1.25, .07, 12, 96), dark).rotation.x = 1.25; break;
            case "rocket":
                add(new THREE.CylinderGeometry(.38, .38, 1.5, 32), white); add(new THREE.ConeGeometry(.38, .7, 32), m, 0, 1.1);
                add(new THREE.SphereGeometry(.16, 24, 16), mat("#38BDF8", .3), 0, .35, .33);
                [0, 1, 2].forEach(function (k) { var f = add(new THREE.BoxGeometry(.06, .5, .45), m, Math.sin(k * 2.094) * .42, -.6, Math.cos(k * 2.094) * .42); f.rotation.y = k * 2.094; });
                break;
            case "tree": add(new THREE.CylinderGeometry(.14, .18, .6, 16), mat("#7A4A24"), 0, -.9); [0, 1, 2].forEach(function (k) { add(new THREE.ConeGeometry(.9 - k * .2, .8, 32), m, 0, -.35 + k * .45); }); break;
            case "house": add(new THREE.BoxGeometry(1.4, 1, 1.2), white, 0, -.3); var roof = add(new THREE.ConeGeometry(1.15, .7, 4), m, 0, .55); roof.rotation.y = Math.PI / 4; add(new THREE.BoxGeometry(.3, .5, .05), dark, 0, -.55, .61); break;
            case "trophy": g.add(lathe([[0, -1], [.55, -1], [.55, -.85], [.18, -.7], [.12, -.2], [.18, -.05], [.62, .25], [.7, .9], [.62, .9], [.52, .3], [0, .2]], m)); add(new THREE.TorusGeometry(.25, .05, 12, 32, Math.PI), m, .7, .5).rotation.z = -Math.PI / 2; add(new THREE.TorusGeometry(.25, .05, 12, 32, Math.PI), m, -.7, .5).rotation.z = Math.PI / 2; break;
            case "vase": g.add(lathe([[0, -1], [.45, -1], [.7, -.5], [.75, 0], [.45, .5], [.3, .8], [.42, 1], [.38, 1], [.25, .82], [0, .8]], m)); break;
            case "pawn": g.add(lathe([[0, -1], [.7, -1], [.7, -.85], [.45, -.7], [.3, -.1], [.5, .05], [.25, .15], [.22, .3], [.38, .5], [.4, .7], [.3, .95], [0, 1.05]], m)); break;
            case "mug": add(new THREE.CylinderGeometry(.6, .55, 1.2, 48, 1, true), m).material.side = THREE.DoubleSide; add(new THREE.CylinderGeometry(.55, .55, .05, 48), m, 0, -.58); add(new THREE.TorusGeometry(.32, .08, 16, 32), m, .65, 0); add(new THREE.CylinderGeometry(.55, .55, .02, 48), mat("#4A2B17"), 0, .4); break;
            case "bulb": add(new THREE.SphereGeometry(.7, 48, 32), mat(c, .05), 0, .3); add(new THREE.CylinderGeometry(.3, .38, .4, 32), mat(c, .05), 0, -.35); add(new THREE.CylinderGeometry(.3, .3, .4, 32), mat("#9CA3AF", .8), 0, -.7); break;
            case "molecule":
                var pts = [[0, 0, 0], [1, .4, 0], [-.8, .6, .3], [.2, -.9, .4], [-.3, -.2, -.95]];
                pts.forEach(function (p, i) { add(new THREE.SphereGeometry(i ? .28 : .42, 32, 24), i ? white : m, p[0], p[1], p[2]); });
                pts.slice(1).forEach(function (p) { var v = new THREE.Vector3(p[0], p[1], p[2]), len = v.length(), cyl = add(new THREE.CylinderGeometry(.07, .07, len, 12), dark, p[0] / 2, p[1] / 2, p[2] / 2); cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); });
                break;
            case "bars": [.6, 1.1, .85, 1.6].forEach(function (h, i) { add(new THREE.BoxGeometry(.38, h, .38), i === 3 ? m : dark, -.75 + i * .5, -.8 + h / 2); }); add(new THREE.BoxGeometry(2.2, .06, .8), white, 0, -.83); break;
            case "coin": var cn = add(new THREE.CylinderGeometry(.9, .9, .16, 64), mat(c, .85)); cn.rotation.x = Math.PI / 2; add(new THREE.TorusGeometry(.72, .04, 12, 64), mat(c, .9), 0, 0, .09); break;
            case "arrow": var sh = new THREE.Shape(); sh.moveTo(-1, -.25); sh.lineTo(.2, -.25); sh.lineTo(.2, -.6); sh.lineTo(1, 0); sh.lineTo(.2, .6); sh.lineTo(.2, .25); sh.lineTo(-1, .25); sh.lineTo(-1, -.25);
                add(new THREE.ExtrudeGeometry(sh, { depth: .35, bevelEnabled: true, bevelThickness: .05, bevelSize: .04, bevelSegments: 3 }), m, 0, 0, -.17); break;
            case "stairs": for (var k = 0; k < 5; k++) add(new THREE.BoxGeometry(1.6, .28, .4), k % 2 ? dark : m, 0, -.7 + k * .28, .8 - k * .4); break;
            default: add(new THREE.BoxGeometry(1, 1, 1));
        }
        return g;
    }
    function fit(obj) {
        var box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
        var holder = new THREE.Group(), s = 2 / (Math.max(size.x, size.y, size.z) || 1);
        obj.position.sub(c); holder.add(obj); holder.scale.setScalar(s); return holder;
    }
    var cache = {};
    function modelOf(b) {
        var m = b.m || {}, key = (m.src ? "src:" + m.src.length + ":" + m.src.slice(-40) : "prim:" + m.prim) + ":" + (m.color || "") + ":" + (m.metal || 0);
        if (cache[b.id] && cache[b.id].key === key) return Promise.resolve(cache[b.id].obj);
        var p = m.src ? new Promise(function (ok, bad) {
            var bin = atob(m.src.split(",")[1] || ""), buf = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
            new THREE.GLTFLoader().parse(buf.buffer, "", function (gl) {
                if (m.color) gl.scene.traverse(function (o) { if (o.isMesh && o.material && o.material.color && m.tint) o.material.color.set(m.color); });
                ok(fit(gl.scene));
            }, bad);
        }) : Promise.resolve(fit(build(m.prim || "cube", m.color || "#4F7CFF", m.metal)));
        return p.then(function (obj) { cache[b.id] = { key: key, obj: obj }; return obj; });
    }
    var R = null;
    function renderer(w, h) {
        if (!R) { R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.outputEncoding = THREE.sRGBEncoding; R.setPixelRatio(1); }
        R.setSize(w, h, false); return R;
    }
    function scene(obj, m) {
        var sc = new THREE.Scene(), pivot = new THREE.Group();
        sc.add(new THREE.HemisphereLight(0xffffff, 0x4a5068, .95));
        var d = new THREE.DirectionalLight(0xffffff, 1.15); d.position.set(3, 5, 4); sc.add(d);
        var d2 = new THREE.DirectionalLight(0xffffff, .45); d2.position.set(-4, -1, -3); sc.add(d2);
        pivot.add(obj); pivot.rotation.set(rad(m.rx), rad(m.ry), rad(m.rz), "YXZ"); sc.add(pivot);
        return { sc: sc, pivot: pivot };
    }
    function camera(w, h, m) { var cam = new THREE.PerspectiveCamera(32, w / h, .1, 100); var dist = 4.4 / (m.zoom || 1) * Math.max(1, (h / w) * 1.05); cam.position.set(0, 0, dist); cam.lookAt(0, 0, 0); return cam; }
    function sizeOf(b) { var w = b.w / 100 * SL.W() * 2, h = b.h / 100 * SL.H * 2, k = Math.min(1, 1600 / Math.max(w, h)); return [Math.max(32, Math.round(w * k)), Math.max(32, Math.round(h * k))]; }
    /** Draws the model and returns a PNG data URL. */
    function snap(b, wh) {
        return lib().then(function () { return modelOf(b); }).then(function (obj) {
            var s = wh || sizeOf(b), m = b.m || {}, r = renderer(s[0], s[1]), o = scene(obj, m);
            r.render(o.sc, camera(s[0], s[1], m)); var url = r.domElement.toDataURL("image/png"); o.pivot.remove(obj); return url;
        });
    }
    SL.snap3d = snap;
    function refresh(i) {
        var s = SL.slide(), b = s.boxes[i]; if (!b) return Promise.resolve();
        return snap(b).then(function (url) { b.img = url; SL.drawStage(); SL.select(SL.sel); SL.drawThumb(); SL.changed(); });
    }

    // ------------------------------------------------------------ drawing on the slide
    SL.kinds.model3d = function (b, mode) {
        var m = b.m || {};
        var img = b.img ? "<img class='sl-m3d-img' src='" + esc(b.img) + "' alt='" + esc(b.alt || "3-D model") + "' draggable='false'" + (mode === "show" && m.spin ? " data-m3d='" + esc(b.id) + "'" : "") + ">"
            : "<div class='sl-m3d-wait'><i class='fa fa-cube'></i></div>";
        return "<div class='sl-m3d'>" + img + (mode === "edit" ? "<span class='sl-m3d-rot' title='Drag to turn the model'><i class='fa fa-repeat'></i></span>" : "") + "</div>";
    };
    SL.ctxTabs = SL.ctxTabs || {}; SL.ctxTabs["3d-model"] = function (b) { return b.kind === "model3d"; };

    // turn the model by dragging the round handle in its middle
    var turn = null, raf = 0;
    document.addEventListener("mousedown", function (e) {
        var h = e.target.closest && e.target.closest(".sl-m3d-rot"); if (!h) return;
        var el = h.closest(".sl-box"), i = +el.getAttribute("data-i"); if (isNaN(i)) i = SL.sel[0];
        var b = SL.slide().boxes[i]; if (!b || b.kind !== "model3d") return;
        e.preventDefault(); e.stopPropagation();
        b.m = b.m || {}; turn = { i: i, b: b, x: e.clientX, y: e.clientY, rx: b.m.rx || 0, ry: b.m.ry || 0, snap: SL.state(), img: el.querySelector("img") };
        lib().then(function () { return modelOf(b); });
    }, true);
    document.addEventListener("mousemove", function (e) {
        if (!turn) return;
        turn.b.m.ry = Math.round(turn.ry + (e.clientX - turn.x) * .8); turn.b.m.rx = Math.max(-90, Math.min(90, Math.round(turn.rx + (e.clientY - turn.y) * .6)));
        if (raf || !window.THREE || !cache[turn.b.id]) return;
        raf = requestAnimationFrame(function () {
            raf = 0; if (!turn) return; var s = sizeOf(turn.b), k = .5, w = Math.round(s[0] * k), h = Math.round(s[1] * k), m = turn.b.m, r = renderer(w, h), o = scene(cache[turn.b.id].obj, m);
            r.render(o.sc, camera(w, h, m)); if (turn.img) turn.img.src = r.domElement.toDataURL("image/png"); o.pivot.remove(cache[turn.b.id].obj);
        });
    });
    document.addEventListener("mouseup", function () { if (!turn) return; var t = turn; turn = null; SL.mark(t.snap); refresh(t.i); });

    // ------------------------------------------------------------ inserting
    function insert(m, alt) {
        VK.closeRibbonMenus(); SL.close("dlg3d");
        var h = Math.min(70, 30 * SL.W() / SL.H * 1.1);   // a little taller than wide
        var i = SL.addBox({ kind: "model3d", x: 35, y: (100 - h) / 2, w: 30, h: h, fontSize: 16, m: m, alt: alt || "3-D model" });
        VK.toast("Drawing the model…");
        refresh(i).catch(function () { VK.toast("3-D drawing isn't available in this browser (WebGL is off).", "error"); });
    }
    on("model3dGallery", function () {
        VK.closeRibbonMenus();
        var list = document.getElementById("m3dList");
        list.innerHTML = MODELS.map(function (x) { return "<button type='button' class='sl-m3d-pick' data-cmd='model3dAdd' data-arg='" + x[0] + "' title='" + esc(x[1]) + "'><img alt='' data-prim='" + x[0] + "'><span>" + esc(x[1]) + "</span></button>"; }).join("");
        SL.dlg("dlg3d");
        lib().then(function () {
            var imgs = list.querySelectorAll("img[data-prim]"), k = 0;
            (function next() {
                if (k >= imgs.length) return; var im = imgs[k++], x = MODELS.filter(function (q) { return q[0] === im.getAttribute("data-prim"); })[0];
                snap({ id: "g-" + x[0], w: 20, h: 20, m: { prim: x[0], color: x[2], rx: 18, ry: -28, metal: /coin|trophy/.test(x[0]) ? .85 : null } }, [200, 160]).then(function (u) { im.src = u; setTimeout(next, 0); });
            })();
        }).catch(function () { list.insertAdjacentHTML("afterbegin", "<p class='vk-muted'>3-D drawing isn't available in this browser.</p>"); });
    });
    on("model3dAdd", function (k) { var x = MODELS.filter(function (q) { return q[0] === k; })[0]; if (!x) return; insert({ prim: k, color: x[2], rx: 18, ry: -28, metal: /coin|trophy/.test(k) ? .85 : null, zoom: 1 }, x[1]); });
    on("model3dFile", function () { VK.closeRibbonMenus(); var f = document.getElementById("m3dFile"); f.value = ""; f.click(); });
    document.getElementById("m3dFile").addEventListener("change", function () {
        var f = this.files[0]; if (!f) return;
        if (f.size > 25 * 1048576) { VK.toast("That model is over 25 MB. Pick a smaller .glb file.", "error"); return; }
        var rd = new FileReader();
        rd.onload = function () { var url = String(rd.result).replace(/^data:[^;]*;/, "data:model/gltf-binary;"); insert({ src: url, rx: 12, ry: -24, zoom: 1 }, f.name.replace(/\.[^.]+$/, "")); };
        rd.readAsDataURL(f);
    });

    // ------------------------------------------------------------ the 3D Model tab
    function each(fn) { var l = SL.selBoxes().filter(function (b) { return b.kind === "model3d"; }); if (!l.length) { VK.toast("Select a 3-D model first."); return; } SL.mark(); var s = SL.slide(); l.forEach(function (b) { b.m = b.m || {}; fn(b.m, b); }); Promise.all(l.map(function (b) { return refresh(s.boxes.indexOf(b)); })); }
    var VIEWS = { front: [0, 0], back: [0, 180], left: [0, 90], right: [0, -90], top: [90, 0], bottom: [-90, 0], aboveLeft: [25, 35], aboveRight: [25, -35], belowLeft: [-25, 35], belowRight: [-25, -35], tilt: [18, -28] };
    on("m3dView", function (v) { var a = VIEWS[v]; if (!a) return; each(function (m) { m.rx = a[0]; m.ry = a[1]; m.rz = 0; }); });
    on("m3dColor", function (c) { each(function (m) { m.color = c; m.tint = true; }); });
    on("m3dMetal", function () { each(function (m) { m.metal = m.metal > .5 ? .15 : .85; }); });
    on("m3dZoom", function (d) { each(function (m) { m.zoom = Math.max(.4, Math.min(2.5, (m.zoom || 1) * (+d > 0 ? 1.15 : 1 / 1.15))); }); });
    on("m3dSpin", function () { each(function (m) { m.spin = !m.spin; }); var b = SL.box(); VK.toast(b && b.m && b.m.spin ? "The model turns slowly in the slide show." : "The model stays still in the slide show."); });
    on("m3dReset", function () { each(function (m) { m.rx = 18; m.ry = -28; m.rz = 0; m.zoom = 1; }); });
    on("m3dChange", function () { var b = SL.box(); if (!b || b.kind !== "model3d") { VK.toast("Select a 3-D model first."); return; } VK.handlers.model3dGallery(); });

    // ------------------------------------------------------------ the show: models marked to turn are drawn live
    SL.onShowEnter = (function (prev) {
        return function (idx, pos, mode) {
            if (prev) prev(idx, pos, mode);
            setTimeout(function () {
                var L = document.querySelector("#showStage .sl-layer:last-child"); if (!L) return;
                var s = SL.deck.slides[idx]; if (!s) return;
                L.querySelectorAll("img[data-m3d]").forEach(function (im) {
                    var b = s.boxes.filter(function (x) { return x.id === im.getAttribute("data-m3d"); })[0]; if (!b) return;
                    lib().then(function () { return modelOf(b); }).then(function (obj) {
                        var r0 = im.getBoundingClientRect(), w = Math.max(64, Math.round(r0.width)), h = Math.max(64, Math.round(r0.height));
                        var cv = document.createElement("canvas"); cv.className = "sl-m3d-img"; cv.width = w; cv.height = h;
                        var rr = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); rr.outputEncoding = THREE.sRGBEncoding;
                        var o = scene(obj.clone(), b.m || {}), cam = camera(w, h, b.m || {}), t0 = performance.now();
                        im.replaceWith(cv);
                        (function tick(t) { if (!cv.isConnected) { rr.dispose(); return; } o.pivot.rotation.y = rad((b.m || {}).ry) + (t - t0) / 1000 * .6; rr.render(o.sc, cam); requestAnimationFrame(tick); })(t0);
                    });
                });
            }, 300);
        };
    })(SL.onShowEnter);

    // ------------------------------------------------------------ PowerPoint: the picture of the model
    SL.exportKinds = SL.exportKinds || {};
    SL.exportKinds.model3d = function (o) { var b = o.b; if (!b.img) return; var io = Object.assign({ data: b.img, altText: b.alt || "3-D model" }, o.common); o.slide.addImage(io); };
})();
