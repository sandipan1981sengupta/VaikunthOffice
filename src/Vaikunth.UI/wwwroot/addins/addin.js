/* Vaikunth Desk built-in add-ins: the bridge to the file (see vk-addins.js for the messages). */
(function () {
    var n = 0, waits = {};
    var q = location.search;
    if (/[?&]dark=1/.test(q)) document.documentElement.classList.add("dark");
    window.VKA = {
        app: (/[?&]app=(\w+)/.exec(q) || [, "pages"])[1],
        call: function (type, extra) {
            return new Promise(function (ok, fail) {
                var id = ++n, m = { vk: type, id: id }; for (var k in extra || {}) m[k] = extra[k];
                waits[id] = function (r) { if (r.error) { VKA.toast(r.error); fail(new Error(r.error)); } else ok(r.value); };
                parent.postMessage(m, "*");
            });
        },
        selection: function () { return VKA.call("getSelection"); },
        text: function () { return VKA.call("getText"); },
        insert: function (text) { return VKA.call("insertText", { text: text }); },
        insertHtml: function (html, text) { return VKA.call("insertHtml", { html: html, text: text || "" }); },
        image: function (src, w, h) { return VKA.call("insertImage", { src: src, w: w, h: h }); },
        toast: function (t) { parent.postMessage({ vk: "toast", text: t }, "*"); },
        $: function (id) { return document.getElementById(id); }
    };
    window.addEventListener("message", function (e) {
        if (e.source !== parent) return;
        var m = e.data || {};
        if (m.vk === "reply" && waits[m.id]) { waits[m.id](m); delete waits[m.id]; }
        if (m.vk === "ready" && m.dark) document.body.classList.add("dark");
    });
    document.addEventListener("DOMContentLoaded", function () { if (document.documentElement.classList.contains("dark")) document.body.classList.add("dark"); parent.postMessage({ vk: "hello" }, "*"); });
})();
