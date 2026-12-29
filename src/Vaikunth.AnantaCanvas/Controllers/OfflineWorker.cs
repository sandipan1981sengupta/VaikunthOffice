namespace Vaikunth.AnantaCanvas.Controllers;

/// <summary>Opens kept diagrams without internet. Online it stays out of the way: every page and file comes from the server first,
/// except files with their version in the address, which never change.</summary>
internal static class OfflineWorker
{
    public const string Script = """
        "use strict";
        var CACHE = "vk-canvas-1";
        self.addEventListener("install", function () { self.skipWaiting(); });
        self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });
        function kept(c, url) { return c.match(url, { ignoreVary: true }); }
        function esc(s) { return String(s).replace(/[&<>"]/g, function (x) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[x]; }); }
        /** The page from this computer. The mark tells the editor that it came from here. */
        function here(r) { return r.text().then(function (h) { return new Response(h.replace("<head>", "<head><script>window.CVFromHere=1</script>"), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }); }); }
        function list(c) {
            return c.keys().then(function (k) {
                return Promise.all(k.filter(function (q) { return /\/canvas\/editor\?id=/.test(q.url); }).map(function (q) { return kept(c, q.url).then(function (r) { return r.text(); }).then(function (h) { var m = /id="docTitle"[^>]*value="([^"]*)"/.exec(h) || /value="([^"]*)"[^>]*id="docTitle"/.exec(h); return "<a href='" + esc(q.url) + "'>" + (m ? m[1] : "Diagram") + "</a>"; }); }));
            }).then(function (a) { return new Response("<!DOCTYPE html><html lang='en'><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>No internet</title><style>body{font:16px/1.5 Inter,system-ui,sans-serif;background:#F3F6FC;color:#1B2145;margin:0;display:grid;place-items:center;min-height:100vh}main{background:#fff;border-radius:22px;padding:34px;width:min(460px,calc(100vw - 80px));box-shadow:0 18px 60px rgba(27,33,69,.14)}h1{font-size:22px;margin:0 0 6px}p{color:#5A6480;margin:0 0 18px}a{display:block;padding:13px 16px;border:1px solid #DDE3F1;border-radius:13px;margin:8px 0;color:#2A55B8;text-decoration:none;font-weight:600}</style><main><h1>No internet just now</h1><p>" + (a.length ? "These diagrams are kept on this computer:" : "No diagram is kept on this computer.") + "</p>" + a.join("") + "<a href='/canvas/editor/new'>New diagram</a></main></html>", { headers: { "Content-Type": "text/html; charset=utf-8" } }); });
        }
        self.addEventListener("fetch", function (e) {
            var q = e.request, u = new URL(q.url); if (q.method !== "GET" || u.origin !== self.location.origin) return;
            if (q.mode === "navigate") {
                if (!/^\/canvas(\/|$)/.test(u.pathname) || /^\/canvas\/view/.test(u.pathname)) return;
                e.respondWith(fetch(q).then(function (r) {
                    var id = u.searchParams.get("id"); if (r.ok && !r.redirected && id && /^\/canvas\/editor\/?$/i.test(u.pathname)) { var copy = r.clone(); e.waitUntil(caches.open(CACHE).then(function (c) { var k = "/canvas/editor?id=" + id; return kept(c, k).then(function (old) { return old ? c.put(k, copy) : 0; }); })); }
                    return r;
                }, function () { return caches.open(CACHE).then(function (c) { var id = u.searchParams.get("id"), k = /\/new\/?$/.test(u.pathname) ? "/canvas/editor/new" : id ? "/canvas/editor?id=" + id : ""; return (k ? kept(c, k) : Promise.resolve(null)).then(function (r) { return r ? here(r) : list(c); }); }); }));
                return;
            }
            if (!/^\/(bundles|_content|lib|css|js|fonts|img|images|favicon)/i.test(u.pathname)) return;
            e.respondWith(caches.open(CACHE).then(function (c) {
                return kept(c, q.url).then(function (had) {
                    if (had && u.searchParams.has("v")) return had;
                    return fetch(q).then(function (r) { if (r.ok && r.status === 200) { var k = r.clone(); e.waitUntil(c.put(q.url, k).catch(function () { })); } return r; }, function () { return had || c.keys().then(function (all) { var p = u.pathname, m = all.filter(function (x) { return new URL(x.url).pathname === p; })[0]; return m ? kept(c, m.url) : Response.error(); }); });
                });
            }));
        });
        """;
}
