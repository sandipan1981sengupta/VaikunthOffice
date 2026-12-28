/* Hrishikesha Workbook · puts form answers into the sheet. Used by the browser (workbook-suite.js) and by the server's scheduled
   report (Reports.cs), so it touches nothing but the book it is given. book.meta.forms remembers how far each form has come. ES5. */
(function () {
    "use strict";
    var E = window.WBE;
    function two(n) { return (n < 10 ? "0" : "") + n; }
    function stamp(iso, offset) { var d = new Date(Date.parse(/Z$/.test(iso) ? iso : iso + "Z") + (offset || 0) * 60000); return { day: two(d.getUTCDate()) + "/" + two(d.getUTCMonth() + 1) + "/" + d.getUTCFullYear(), time: two(d.getUTCHours()) + ":" + two(d.getUTCMinutes()) }; }
    function cell(type, v) {
        if (v === "") return null;
        if (type === "number" || type === "stars") return { input: v };
        if (type === "date") { var p = v.split("-"); return { input: p[2] + "/" + p[1] + "/" + p[0], format: "date" }; }
        if (type === "time") return { input: v, format: "time" };
        return { input: v, format: "text" };   // text stays text: nothing a stranger types can become a formula
    }
    window.WBForms = {
        head: ["Date", "Time"],
        /** Adds the answers that aren't in the book yet. Returns how many rows it added. newSheet(name) makes a sheet object. */
        merge: function (book, form, answers, newSheet) {
            var meta = book.meta = book.meta || {}, state = meta.forms = meta.forms || {}, st = state[form.id] = state[form.id] || { n: 0 }, i, k;
            var list = answers.filter(function (a) { return a.n > st.n; }); if (!list.length && st.made) return 0;
            var s = null; for (i = 0; i < book.sheets.length; i++) if (book.sheets[i].name.toLowerCase() === String(form.sheet).toLowerCase()) s = book.sheets[i];
            if (!s) { s = newSheet(form.sheet); book.sheets.push(s); }
            var last = 0; for (k in s.cells) { var p = s.cells[k] && s.cells[k].input !== "" && s.cells[k].input != null ? E.parseAddr(k) : null; if (p && p.r > last) last = p.r; }
            var labels = ["Date", "Time"].concat(form.fields.map(function (f) { return f.label; }));
            if (!last) last = 1;
            if (!st.made || st.cols !== labels.join("\n")) {   // the headings: written once, and again when a question is added or renamed
                labels.forEach(function (l, c) { var a = E.addr(c, 1), old = s.cells[a] || {}; old.input = l; old.format = "text"; if (old.bold == null) { old.bold = true; old.fill = "#D1FAE5"; } s.cells[a] = old; if (!s.colW[c]) s.colW[c] = Math.max(90, Math.min(260, l.length * 8 + 34)); });
                if (!st.made && !s.freezeRows) s.freezeRows = 1; st.made = 1; st.cols = labels.join("\n");
            }
            list.forEach(function (a) {
                last++; var t = stamp(a.at, form.offset);
                s.cells[E.addr(0, last)] = { input: t.day, format: "date" }; s.cells[E.addr(1, last)] = { input: t.time, format: "time" };
                form.fields.forEach(function (f, c) { var x = cell(f.type, a.v[c] == null ? "" : a.v[c]); if (x) s.cells[E.addr(c + 2, last)] = x; });
                st.n = a.n;
            });
            if (s.rows < last + 50) s.rows = last + 100; if (s.cols < labels.length + 4) s.cols = labels.length + 6;
            return list.length;
        }
    };
})();
