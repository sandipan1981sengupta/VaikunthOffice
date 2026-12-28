/* Dhruva Planner · the phone page, late-task reminders and simple mode */
(function () {
    "use strict";
    var PL = window.PL; if (!PL || !VK.splitWindow) return;
    var $ = function (id) { return document.getElementById(id); }, esc = PL.esc, plan = PL.plan;
    function shut(id) { var w = $(id); if (w && w.open) w.close(); }
    function win(o) { o.cls = "vks-win"; return VK.splitWindow(o); }
    function save() { return VK.docId ? VK.save(PL.content()) : VK.suite.saveFirst(); }
    var LOCAL = /\/\/(localhost|127\.|\[::1)/;
    function qr(url) { return VK.loadScript("/_content/Vaikunth.UI/addins/lib/qrcode.js").then(function () { var q = window.qrcode(0, "M"); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 5, margin: 12, scalable: true }); }); }
    function num(p) { p = String(p || ""); var d = p.replace(/[^0-9]/g, ""); if (/^\s*\+/.test(p)) return d; d = d.replace(/^0+/, ""); return d.length === 10 ? "91" + d : d; }

    // ---------- phone number of a person ----------
    PL.personOpen = PL.personOpen || []; PL.personSave = PL.personSave || [];
    PL.personOpen.push(function (p) { setModernInputValue("#rPhone", p ? p.phone || "" : ""); });
    PL.personSave.push(function (p) { p.phone = (getModernInputValue("#rPhone") || "").trim().slice(0, 20); });

    // ---------- what people send from their phones ----------
    var busy = false;
    function pull() {
        if (!VK.docId || PL.sandbox || busy) return Promise.resolve(); busy = true;
        return VK.suite.get("/planner/phone/updates/" + VK.docId + "?after=" + (plan.phoneSeq || 0)).then(function (l) {
            if (!l.length || PL.sandbox) return; var said = [];
            l.forEach(function (u) {
                if (u.seq <= (plan.phoneSeq || 0)) return; plan.phoneSeq = u.seq; var t = PL.byId(u.task); if (!t) return;
                function line(x) { return { by: u.by, at: u.at, text: x }; }
                if (u.progress != null) { var from = t.status; t.progress = u.progress; PL.syncStatus(t, "progress"); if (from !== t.status) PL.fire("status", t, from); }
                if (u.note || u.stuck) t.comments.push(line((u.stuck ? "Stuck: " : "") + (u.note || "needs help")));
                if (u.file) { t.files = t.files || []; if (!t.files.some(function (f) { return f.id === u.file.id; })) t.files.push(u.file); }
                t.log.push(line("updated from the phone" + (u.progress != null ? ": " + u.progress + "%" : "") + (u.file ? ", added a photo" : ""))); said.push({ u: u, t: t });
            });
            PL.changed(); if (!said.length) return; var x = said[said.length - 1];
            VK.toast(said.length > 1 ? said.length + " updates came in from phones." : x.u.by + (x.u.stuck ? " is stuck on " : " updated ") + x.t.title + (x.u.progress != null ? ": " + x.u.progress + "%" : "") + (x.u.file ? ", with a photo" : "") + ".", said.some(function (s) { return s.u.stuck; }) ? "warning" : "success");
        }).catch(function () { }).then(function () { busy = false; });
    }
    PL.pullPhones = pull; setTimeout(pull, 1500); setInterval(function () { if (!document.hidden) pull(); }, 20000);

    // ---------- the phone page ----------
    function owners() { var o = {}; plan.tasks.forEach(function (t) { if (t._sum) return; PL.team(t).forEach(function (m) { o[m.name] = (o[m.name] || 0) + (PL.isDone(t) ? 0 : 1); }); }); return Object.keys(o).sort().map(function (n) { return { name: n, open: o[n] }; }); }
    VK.on("phoneTasks", function () {
        var l = owners(); shut("plPhone");
        win({ id: "plPhone", icon: "mobile", width: 820, title: "Tasks on the phone", sub: "Each person sees only their own tasks. They set how far a task is, write a note and add a photo from the site.", tip: "A person's link works without signing in, so send it only to that person. “New link” switches the old one off.",
            body: (l.length ? "<div class='vks-list plp-list'>" + l.map(function (p) { var q = PL.person(p.name) || {}; return "<div class='vks-row'>" + PL.avatar(p.name) + "<span><b>" + esc(p.name) + "</b><small>" + (p.open ? p.open + " open" : "nothing open") + (q.phone ? " · " + esc(q.phone) : "") + "</small></span><button type='button' class='vk-btn vk-btn-light' data-cmd='phoneLink' data-arg='" + esc(p.name) + "'><i class='fa fa-qrcode'></i> Link</button></div>"; }).join("") + "</div>" : "<p class='vks-muted'>No task has an owner yet. Give tasks to people first, then send them their link.</p>") + "<div id='plpOne'></div>",
            foot: "<button type='button' class='vk-btn vk-btn-light' data-cmd='phoneMine'><i class='fa fa-user-o'></i> My own page</button><span style='flex:1'></span><button type='button' class='vk-btn vk-btn-primary' data-x>Done</button>" });
    });
    function show(name, url, own) {
        return qr(url).then(function (svg) {
            var p = PL.person(name) || {}, box = $("plpOne"); if (!box) return;
            box.innerHTML = "<div class='vks-qr'>" + svg + "<div style='flex:1;min-width:0'><b>" + esc(own ? "My tasks in every project" : name) + "</b><p class='vks-muted'>" + (own ? "Scan it with your phone and sign in once. Then add the page to your home screen." : "Scan it with their phone, or send the link.") + "</p><div class='vks-link'><input type='text' id='plpUrl' readonly aria-label='Link' value='" + esc(url) + "'><button type='button' class='vk-btn vk-btn-light' data-cmd='phoneCopy'>Copy</button></div>" +
                (own ? "" : "<div class='plp-acts'><button type='button' class='vk-btn vk-btn-light' data-cmd='phoneWa' data-arg='" + esc(name) + "'><i class='fa fa-whatsapp'></i> Send on WhatsApp</button><button type='button' class='vk-btn vk-btn-light' data-cmd='phoneRenew' data-arg='" + esc(name) + "'><i class='fa fa-refresh'></i> New link</button></div>") +
                (LOCAL.test(url) ? "<p class='vks-stat bad'>Phones can't open “localhost”. Use your site's address, or set Suite:PublicBaseUrl.</p>" : "") + "</div></div>"; box.scrollIntoView({ block: "nearest" });
        });
    }
    function link(name, renew) { return save().then(function () { return VK.suite.post("/planner/phone/link", { documentId: VK.docId, name: name, renew: !!renew }); }).then(function (r) { if (!r.ok) throw new Error(r.error); return r; }); }
    VK.on("phoneLink", function (n) { link(n).then(function (r) { return show(n, r.url); }).catch(VK.suite.fail); });
    VK.on("phoneRenew", function (n) { link(n, true).then(function (r) { VK.toast("The old link is off. Send the new one.", "success"); return show(n, r.url); }).catch(VK.suite.fail); });
    VK.on("phoneMine", function () { link(VK.me || "me").then(function (r) { return show(VK.me, r.mine, true); }).catch(VK.suite.fail); });
    VK.on("phoneCopy", function () { var i = $("plpUrl"); i.select(); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).catch(function () { document.execCommand("copy"); }).then(function () { VK.toast("Link copied.", "success"); }); });
    function wa(phone, text) { window.open("https://wa.me/" + num(phone) + "?text=" + encodeURIComponent(text), "_blank", "noopener"); }
    VK.on("phoneWa", function (n) { wa((PL.person(n) || {}).phone, "Hello " + n + ", your tasks are here. Open the link to say how far they are and add a photo: " + $("plpUrl").value); });

    // ---------- reminders ----------
    var last = null;
    VK.on("lateRemind", function () {
        save().then(function () { return VK.suite.get("/planner/phone/reminder/" + VK.docId + "?zone=" + encodeURIComponent(zone())); }).then(function (r) {
            last = r; shut("plRemind"); var l = r.people || [];
            win({ id: "plRemind", icon: "whatsapp", width: 860, title: "Remind late tasks", sub: "Each person hears only about their own late tasks, with a link to update them.", tip: r.whatsapp ? "Reminders go by WhatsApp. People without a number get them in their Inbox." : "By-itself WhatsApp messages need a WhatsApp Business account (see the README). Until then the morning reminder goes to the Inbox and by email, and you can send on WhatsApp by hand below.",
                body: (l.length ? "<div class='vks-list plp-list'>" + l.map(function (p, i) { return "<div class='vks-row'>" + PL.avatar(p.name) + "<span><b>" + esc(p.name) + "</b> " + (p.late ? "<em class='vks-stat bad'>" + p.late + " late</em>" : "<em class='vks-stat'>" + p.soon + " finishing</em>") + "<small>" + esc(p.text) + "</small></span><input type='tel' class='plp-tel' data-tel='" + esc(p.name) + "' value='" + esc((PL.person(p.name) || {}).phone || "") + "' placeholder='Phone' aria-label='Phone number of " + esc(p.name) + "'><button type='button' class='vk-btn vk-btn-light' data-cmd='remindWa' data-arg='" + i + "'><i class='fa fa-whatsapp'></i> Send</button></div>"; }).join("") + "</div>" : "<p class='vks-muted'><i class='fa fa-check-circle'></i> Nobody has late tasks today.</p>") +
                    "<label class='vk-check'><input type='checkbox' id='plrOn'" + (r.on ? " checked" : "") + "><span class='vk-check-box'></span><span class='vk-check-text'>Remind people by itself every working day</span></label><div class='vks-cols'><label class='vk-field'>At<input type='time' id='plrAt' value='" + esc(r.time) + "'></label><label class='vk-check'><input type='checkbox' id='plrSoon'" + (r.soon ? " checked" : "") + "><span class='vk-check-box'></span><span class='vk-check-text'>Also tasks that finish today or tomorrow</span></label></div>" +
                    (r.lastUtc ? "<p class='vks-muted'>Last time (" + esc(VK.suite.when(r.lastUtc)) + "): " + esc(r.last) + "</p>" : ""),
                foot: (l.length ? "<button type='button' class='vk-btn vk-btn-light' data-cmd='remindNow'><i class='fa fa-paper-plane-o'></i> Remind everyone now</button>" : "") + "<span style='flex:1'></span><button type='button' class='vk-btn vk-btn-light' data-x>Cancel</button><button type='button' class='vk-btn vk-btn-primary' data-cmd='remindSave'>Save</button>" });
            $("plRemind").addEventListener("change", function (e) { var n = e.target.getAttribute("data-tel"); if (!n) return; var p = PL.person(n); if (!p) { p = { name: n, kind: "work", maxUnits: 100, rate: 0 }; plan.people.push(p); } p.phone = e.target.value.trim().slice(0, 20); PL.changed(); });
        }).catch(VK.suite.fail);
    });
    function zone() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata"; } catch (e) { return "Asia/Kolkata"; } }
    VK.on("remindWa", function (i) { var p = last.people[+i], tel = document.querySelector("#plRemind [data-tel='" + String(p.name).replace(/['\\]/g, "\\$&") + "']").value; wa(tel, "Hello " + p.name + ", in the project " + last.title + " these tasks need you: " + p.text + ". Update them here: " + p.link); });
    function send(now) { return save().then(function () { return VK.suite.post("/planner/phone/reminder", { documentId: VK.docId, on: $("plrOn").checked, time: $("plrAt").value, zone: zone(), soon: $("plrSoon").checked, now: now }); }).then(function (r) { if (!r.ok) throw new Error(r.error); return r; }); }
    VK.on("remindSave", function () { var on = $("plrOn").checked, at = $("plrAt").value; send(false).then(function () { shut("plRemind"); VK.toast(on ? "Done. People are reminded every working day at " + at + "." : "Daily reminders are off.", "success"); }).catch(VK.suite.fail); });
    VK.on("remindNow", function () { send(true).then(function (r) { VK.toast(r.said, /not sent/.test(r.said) ? "warning" : "success"); }).catch(VK.suite.fail); });

    // ---------- simple mode: only the buttons most people need ----------
    var KEEP = { view: "gantt board list calendar mywork reports portfolio", newTask: 1, newSummary: 1, newMilestone: 1, openTask: 1, indent: 1, outdent: 1, link: 1, unlink: 1, plUndo: 1, plRedo: 1, deleteSel: 1, copyTasks: 1, pasteTasks: 1, updateTasks: 1, assign: 1, addPerson: 1, fmt: "critical", filterTo: "late milestones", printPlan: 1, fileExport: 1, importPlan: 1, projectInfo: 1, workTime: 1, setBaseline: 1, moveProject: 1, scale: "day week month", today: 1, fitAll: 1, lang: 1, simpleMode: 1, details: 1, readyPlans: 1, sentencePlan: 1, logTime: 1, replan: 1, statusReport: 1, approvalSend: 1, portal: 1, phoneTasks: 1, lateRemind: 1 };
    function simple(on) {
        document.body.classList.toggle("pl-simple", on);
        [].forEach.call(document.querySelectorAll(".vk-ribbon-panel"), function (panel) {
            var any = false;
            [].forEach.call(panel.querySelectorAll(".vk-ribbon-group"), function (g) {
                var some = false;
                [].forEach.call(g.querySelectorAll("[data-cmd]"), function (b) { var k = KEEP[b.getAttribute("data-cmd")], a = b.getAttribute("data-arg") || "", keep = k === 1 || typeof k === "string" && (" " + k + " ").indexOf(" " + a + " ") >= 0; b.classList.toggle("pl-adv", !keep); some = some || keep; });
                g.classList.toggle("pl-adv", !some); any = any || some;
            });
            var tab = document.querySelector(".vk-ribbon-tab[data-tab='" + panel.getAttribute("data-panel") + "']"); if (!tab) return; tab.classList.toggle("pl-adv", !any);
            if (on && !any && tab.classList.contains("active")) document.querySelector(".vk-ribbon-tab:not(.pl-adv)").click();
        });
        [].forEach.call(document.querySelectorAll(".pl-simple-btn"), function (b) { b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); });
        PL.simpleOn = on;
    }
    VK.on("simpleMode", function () { var on = !PL.simpleOn; try { localStorage.setItem("vk-planner-simple", on ? "1" : ""); } catch (e) { } simple(on); VK.toast(on ? "Simple mode: only the everyday buttons are shown. Turn it off in the same place, under View." : "Every button is back.", "success"); });
    PL.simple = simple; try { if (localStorage.getItem("vk-planner-simple")) simple(true); } catch (e) { }
})();
