/* Akshara Pages · File › New: 240 ready-made documents (40 kinds × 6 picture looks). Each one has a painted picture
   from our own VKArt scenes (banner, band, corner or full cover), a matching colour theme and style set, and real
   sample wording to replace. Create opens it in a new tab; Use here puts it into this document. Every layout, name,
   sentence and picture is our own. ES5 only. */
(function () {
    "use strict";
    if (!window.PG || !window.VK) return;
    var on = VK.on, A = function () { return window.VKArt; };
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function mix(a, b, t) { return A() && A().mix ? A().mix(a, b, t) : a; }

    // ------------------------------------------------------------ small HTML builders (inline styles, so export keeps the look)
    function h1(t, L) { return "<h1 style='color:" + L.dark + "'>" + t + "</h1>"; }
    function h2(t, L) { return "<h2 style='color:" + L.dark + "'>" + t + "</h2>"; }
    function h3(t, L) { return "<h3 style='color:" + L.main + "'>" + t + "</h3>"; }
    function p(t, st) { return "<p" + (st ? " style='" + st + "'" : "") + ">" + t + "</p>"; }
    function small(t, L) { return p(t, "color:" + mix(L.dark, "#ffffff", .35) + ";font-size:10pt"); }
    function ul(items) { return "<ul>" + items.map(function (i) { return "<li>" + i + "</li>"; }).join("") + "</ul>"; }
    function ol(items) { return "<ol>" + items.map(function (i) { return "<li>" + i + "</li>"; }).join("") + "</ol>"; }
    function check(items) { return "<ul class='pg-checklist'>" + items.map(function (i) { return "<li>" + i + "</li>"; }).join("") + "</ul>"; }
    function note(t, L) { return "<div class='pg-note' style='background:" + mix(L.main, "#ffffff", .9) + ";border-left:4px solid " + L.main + ";padding:8px 12px;border-radius:6px;margin:8px 0'>" + t + "</div>"; }
    function rule(L) { return "<div style='height:3px;width:72px;background:" + L.main + ";border-radius:2px;margin:4px 0 12px'></div>"; }
    function quote(t, L) { return "<blockquote style='border-left:4px solid " + L.second + ";background:" + mix(L.second, "#ffffff", .9) + ";padding:8px 14px;color:" + L.dark + "'>" + t + "</blockquote>"; }
    function table(head, rows, L, o) {
        o = o || {};
        var th = "<tr>" + head.map(function (h, j) { return "<th style='background:" + L.main + ";color:#fff;padding:6px 8px;text-align:" + (o.right && o.right.indexOf(j) >= 0 ? "right" : "left") + "'>" + h + "</th>"; }).join("") + "</tr>";
        var body = rows.map(function (r, i) {
            var last = o.total && i === rows.length - 1;
            return "<tr>" + r.map(function (c, j) { return "<td style='padding:5px 8px;border-bottom:1px solid " + mix(L.main, "#ffffff", .7) + ";" + (i % 2 && !last ? "background:" + mix(L.main, "#ffffff", .93) + ";" : "") + (last ? "font-weight:700;background:" + L.light + ";" : "") + (o.right && o.right.indexOf(j) >= 0 ? "text-align:right;" : "") + "'>" + c + "</td>"; }).join("") + "</tr>";
        }).join("");
        return "<table style='width:100%;border-collapse:collapse;margin:8px 0 12px' data-topt='{\"header\":true,\"banded\":true}'><thead>" + th + "</thead><tbody>" + body + "</tbody></table>";
    }
    function kv(pairs, L) { return "<table style='width:100%;border-collapse:collapse;margin:6px 0 12px'><tbody>" + pairs.map(function (r) { return "<tr><td style='width:32%;padding:4px 8px;font-weight:700;color:" + L.dark + ";background:" + mix(L.main, "#ffffff", .9) + "'>" + r[0] + "</td><td style='padding:4px 8px;border-bottom:1px solid " + mix(L.main, "#ffffff", .8) + "'>" + r[1] + "</td></tr>"; }).join("") + "</tbody></table>"; }
    function two(a, b) { return "<table style='width:100%;border-collapse:collapse;margin:4px 0 10px'><tbody><tr><td style='width:50%;vertical-align:top;padding-right:12px'>" + a + "</td><td style='width:50%;vertical-align:top;padding-left:12px'>" + b + "</td></tr></tbody></table>"; }
    function side(a, b, L) { return "<table style='width:100%;border-collapse:collapse;margin:4px 0 10px'><tbody><tr><td style='width:32%;vertical-align:top;padding:12px;background:" + mix(L.main, "#ffffff", .9) + ";border-radius:8px'>" + a + "</td><td style='vertical-align:top;padding:4px 0 0 18px'>" + b + "</td></tr></tbody></table>"; }
    function sign(name, role) { return "<p style='margin-top:22px'>Warm regards,</p><p style='margin-top:26px'><b>" + name + "</b><br>" + role + "</p>"; }
    function date() { return "12 December 2026"; }
    function center(t, st) { return "<p style='text-align:center;" + (st || "") + "'>" + t + "</p>"; }
    var BR = "<hr class='pg-pagebreak'>";

    // ------------------------------------------------------------ the 40 kinds
    var KINDS = [
        // ---- letters
        { id: "cover-letter", name: "Cover letter", cat: "Letters", tags: "job apply application hiring", set: "minimal", make: function (L) {
            return p("<b>Ananya Rao</b><br>14 Lake View Road, Pune 411001<br>ananya.rao@example.com · +91 98000 00000", "color:" + L.dark) + rule(L) + p(date()) +
                p("Hiring Manager<br>Northwind Studio<br>2 Park Street, Bengaluru") + p("Dear Hiring Manager,") +
                p("I am writing to apply for the <b>Product Designer</b> role. Over the last five years I have shaped apps used by more than two million people, and I enjoy turning messy problems into calm, simple screens.") +
                p("At my current company I led the redesign of our booking flow, which cut drop-off by 18% in three months. I worked closely with engineers and support staff, and I tested every idea with real customers before we built it.") +
                p("I would welcome the chance to bring the same care to Northwind. Thank you for your time; I look forward to talking with you.") + sign("Ananya Rao", "Product Designer");
        } },
        { id: "formal-letter", name: "Formal letter", cat: "Letters", tags: "official business request", set: "lines", make: function (L) {
            return p("<b>Greenfield Traders Pvt. Ltd.</b><br>Plot 9, Industrial Area, Nagpur", "text-align:right;color:" + L.dark) + p("Ref: GT/ADM/2026/114<br>" + date()) +
                p("The Branch Manager<br>City Co-operative Bank<br>Civil Lines, Nagpur") + p("<b>Subject: Request to update the authorised signatories</b>") + p("Dear Sir or Madam,") +
                p("Following our board meeting on 2 December 2026, please update the list of people allowed to sign on our current account ending 4471. The new list is attached, with specimen signatures and the board resolution.") +
                p("Kindly confirm once the change is made. For any question, please call our office on 0712 000 0000.") + p("Yours faithfully,") + p("<br><b>Raghav Menon</b><br>Director, Greenfield Traders");
        } },
        { id: "thank-you", name: "Thank-you note", cat: "Letters", tags: "gratitude thanks card", set: "serif", make: function (L) {
            return center("<span style='font-size:30pt;color:" + L.main + ";font-family:Georgia,serif;font-style:italic'>Thank you</span>") + center("for making our day so special", "color:" + L.dark) + rule(L).replace("margin:4px 0 12px", "margin:6px auto 18px") +
                p("Dear Meera and Arjun,") + p("Your lovely gift and your kind words meant the world to us. It was wonderful to see you at the celebration, and the photo frame already has pride of place in our living room.") +
                p("We hope to see you again very soon. Come over for tea whenever you are in town!") + p("With love,<br><b>Kavya &amp; Rohan</b>");
        } },
        { id: "resignation", name: "Resignation letter", cat: "Letters", tags: "notice job leave work", set: "minimal", make: function (L) {
            return p(date()) + p("Ms. Neha Kapoor<br>Head of Operations<br>Bluebird Logistics") + p("Dear Neha,") +
                p("Please accept this letter as formal notice of my resignation from the role of <b>Operations Analyst</b>. My last working day will be <b>11 January 2027</b>, which completes my 30-day notice period.") +
                p("I am grateful for the support and the chances to grow that I have had here. During the notice period I will hand over my reports, document the weekly routines and train whoever takes over.") +
                p("Thank you again. I hope to stay in touch.") + sign("Vikram Shah", "Operations Analyst");
        } },
        { id: "recommendation", name: "Recommendation letter", cat: "Letters", tags: "reference referral support", set: "lines", make: function (L) {
            return p(date()) + p("To the Admissions Committee,") +
                p("It is a pleasure to recommend <b>Ishaan Verma</b>, who was a student in my Physics classes for two years. Ishaan is curious, careful and generous with classmates.") +
                h3("Strengths I have seen", L) + ul(["Designed a low-cost water filter for the science fair that won first place in the district", "Tutored younger students every Saturday", "Writes clear, well-argued lab reports"]) +
                p("I recommend him without hesitation. Please contact me if you need anything more.") + sign("Dr. Lata Krishnan", "Senior Teacher, Physics");
        } },
        { id: "complaint", name: "Complaint letter", cat: "Letters", tags: "issue refund service problem", set: "default", make: function (L) {
            return p(date()) + p("Customer Care<br>BrightHome Appliances") + p("<b>Subject: Faulty washing machine, order BH-559201</b>") + p("Dear Customer Care team,") +
                p("The washing machine delivered on 28 November stops mid-cycle and shows error E4. Your technician visited on 3 December but the fault came back the next day.") +
                kv([["Order number", "BH-559201"], ["Model", "AquaCare 7 kg"], ["Delivered", "28 Nov 2026"], ["Visits so far", "1 (3 Dec 2026)"]], L) +
                p("I request a replacement unit within seven days. Copies of the invoice and the service report are attached.") + p("Sincerely,<br><b>Farah Siddiqui</b>");
        } },
        // ---- resumes
        { id: "resume-modern", name: "Modern resume", cat: "Resumes", tags: "cv job profile career", set: "side", make: function (L) {
            return "<h1 style='color:" + L.dark + ";margin-bottom:0'>Aditya Kulkarni</h1>" + p("Data Analyst · Mumbai · aditya.k@example.com", "color:" + L.main + ";font-weight:600") + rule(L) +
                side(h3("Skills", L) + ul(["SQL and Python", "Dashboards", "Forecasting", "Storytelling with data"]) + h3("Languages", L) + p("English, Hindi, Marathi") + h3("Education", L) + p("<b>B.Sc. Statistics</b><br>Fergusson College, 2019"),
                    h2("Profile", L) + p("Analyst with five years of turning raw numbers into decisions for retail and finance teams.") + h2("Experience", L) +
                    p("<b>Senior Data Analyst</b>, Kestrel Retail · 2022–now") + ul(["Built a sales forecast that cut overstock by 12%", "Runs the weekly numbers review with 9 store heads"]) +
                    p("<b>Data Analyst</b>, Harbor Finance · 2019–2022") + ul(["Automated 30 monthly reports", "Trained 15 colleagues in SQL"]), L);
        } },
        { id: "resume-simple", name: "Simple CV", cat: "Resumes", tags: "resume job classic", set: "lines", make: function (L) {
            return center("<span style='font-size:24pt;font-weight:700;color:" + L.dark + "'>Sana Fernandes</span>") + center("Chartered Accountant · Goa · sana.f@example.com · +91 90000 11111", "color:" + mix(L.dark, "#ffffff", .3)) +
                h2("Summary", L) + p("Accountant with seven years in audit and tax for small and mid-size firms.") +
                h2("Work", L) + table(["Years", "Role", "Company"], [["2021–now", "Finance Manager", "Coastline Hotels"], ["2018–2021", "Audit Senior", "Desai &amp; Co."], ["2016–2018", "Article Trainee", "Desai &amp; Co."]], L) +
                h2("Education", L) + ul(["CA, Institute of Chartered Accountants, 2018", "B.Com, Goa University, 2015"]) + h2("Interests", L) + p("Choir singing, coastal birdwatching, chess.");
        } },
        { id: "resume-student", name: "Student resume", cat: "Resumes", tags: "fresher internship school college", set: "band", make: function (L) {
            return h1("Riya Malhotra", L) + p("Final-year B.Tech (Computer Science) · Chandigarh · riya.m@example.com", "color:" + L.main) +
                h2("Objective", L) + p("Looking for a summer internship in web development where I can learn from a friendly team.") +
                h2("Projects", L) + ul(["<b>Campus Bites</b>: food ordering web app used by 600 students", "<b>Library Bot</b>: answers book questions on the college site"]) +
                h2("Skills", L) + p("HTML, CSS, JavaScript, C#, SQL, Git, teamwork") + h2("Activities", L) + ul(["Coding club secretary", "NSS volunteer, 120 hours"]);
        } },
        // ---- business
        { id: "business-plan", name: "Business plan", cat: "Business", tags: "startup company plan investors", set: "band", cover: true, make: function (L) {
            return h1("1. Summary", L) + p("Leaf &amp; Loaf is a neighbourhood bakery-café using local grains. We plan to open in March 2027 and break even in month 14.") +
                h1("2. The market", L) + p("Over 40,000 people live within 2 km, and the nearest café is 3 km away. Our survey of 300 residents found 71% would visit at least weekly.") +
                h1("3. Money", L) + table(["", "Year 1", "Year 2", "Year 3"], [["Sales (₹ lakh)", "48", "72", "95"], ["Costs (₹ lakh)", "52", "60", "71"], ["Profit (₹ lakh)", "-4", "12", "24"]], L, { right: [1, 2, 3] }) +
                h1("4. Team", L) + ul(["Neha Joshi, baker, 9 years in hotels", "Karan Joshi, operations, ran two franchise stores"]) + h1("5. What we need", L) + p("₹25 lakh for fit-out, ovens and six months of running costs.");
        } },
        { id: "proposal", name: "Project proposal", cat: "Business", tags: "plan pitch scope client", set: "side", make: function (L) {
            return h1("Website refresh for Riverbank Clinic", L) + small("Prepared by Indigo Works · " + date(), L) +
                h2("The goal", L) + p("Make it easy for patients to book a visit in under a minute, from any phone.") + h2("What we will do", L) +
                ol(["Talk to staff and ten patients", "Design and test new pages", "Build, connect online booking, train the staff"]) + h2("Timeline and cost", L) +
                table(["Phase", "Weeks", "Cost (₹)"], [["Research", "2", "60,000"], ["Design", "3", "1,20,000"], ["Build and launch", "5", "2,40,000"], ["Total", "10", "4,20,000"]], L, { total: true, right: [1, 2] }) +
                note("<b>Next step:</b> a 30-minute call to agree the start date.", L);
        } },
        { id: "minutes", name: "Meeting minutes", cat: "Business", tags: "notes agenda actions team", set: "lines", make: function (L) {
            return h1("Team meeting minutes", L) + kv([["Date", date() + ", 10:00–11:00"], ["Where", "Room 3 and online"], ["Present", "Asha, Dev, Imran, Lina, Paul"], ["Notes by", "Lina"]], L) +
                h2("Decisions", L) + ul(["Launch the spring catalogue on 5 February", "Move the Friday review to Thursday afternoons"]) +
                h2("Actions", L) + table(["What", "Who", "By"], [["Send printer quotes", "Dev", "18 Dec"], ["Draft customer email", "Asha", "20 Dec"], ["Book photo studio", "Imran", "22 Dec"]], L) + p("Next meeting: 19 December, 10:00.");
        } },
        { id: "memo", name: "Office memo", cat: "Business", tags: "notice internal staff announcement", set: "boxed", make: function (L) {
            return "<h1 style='color:" + L.dark + ";letter-spacing:.2em'>MEMO</h1>" + kv([["To", "All staff"], ["From", "Human Resources"], ["Date", date()], ["About", "Year-end office hours"]], L) +
                p("The office will close at 2 pm on 24 and 31 December, and will stay closed on 25 December and 1 January. Support lines remain open from 9 am to 6 pm on working days.") +
                p("Please update your calendars and let your team lead know about any leave plans by 18 December.") + p("Thank you, and happy holidays!");
        } },
        { id: "invoice", name: "Invoice", cat: "Business", tags: "bill payment client gst", set: "minimal", make: function (L) {
            return two(h1("Invoice", L) + p("No. INV-2026-087<br>Date: " + date() + "<br>Due: 26 December 2026"), p("<b>Studio Saffron</b><br>21 MG Road, Indore<br>GSTIN 23ABCDE1234F1Z5", "text-align:right")) +
                p("<b>Bill to:</b> Lotus Events, 4 Ring Road, Bhopal") +
                table(["Item", "Qty", "Rate (₹)", "Amount (₹)"], [["Logo design", "1", "25,000", "25,000"], ["Event poster set", "4", "6,000", "24,000"], ["Social media pack", "1", "12,000", "12,000"], ["GST 18%", "", "", "10,980"], ["Total due", "", "", "71,980"]], L, { total: true, right: [1, 2, 3] }) +
                note("Please pay by bank transfer to A/C 0000 1111 2222 (IFSC SAMP0001234). Thank you for your business!", L);
        } },
        { id: "quotation", name: "Quotation", cat: "Business", tags: "quote estimate price offer", set: "lines", make: function (L) {
            return h1("Quotation", L) + kv([["Quote no.", "Q-1142"], ["For", "Sunrise Public School"], ["Valid until", "31 January 2027"]], L) +
                table(["Item", "Qty", "Unit price (₹)", "Total (₹)"], [["Classroom chairs", "120", "1,450", "1,74,000"], ["Desks, 2-seater", "60", "3,900", "2,34,000"], ["Delivery and fitting", "1", "15,000", "15,000"], ["Total", "", "", "4,23,000"]], L, { total: true, right: [1, 2, 3] }) +
                h3("Terms", L) + ul(["50% advance, balance on delivery", "Delivery within 21 days of order", "Two-year warranty on frames"]);
        } },
        { id: "press", name: "Press release", cat: "Business", tags: "news media launch announcement", set: "bold", make: function (L) {
            return small("FOR IMMEDIATE RELEASE", L) + h1("Tara Bikes opens India's first bicycle-sharing hub run on solar power", L) +
                p("<b>Kochi, " + date() + "</b> – Tara Bikes today opened a 200-bike hub at Marine Drive, charged fully by rooftop solar panels. Riders can unlock a bike with a phone and return it at any of 14 stations across the city.") +
                quote("“We want a ride across town to be cheaper than a bus ticket and kinder to the air,” said founder Meera Thomas.", L) +
                p("The hub opens daily from 5 am to 11 pm. The first ride is free until 31 December.") + h3("About Tara Bikes", L) + p("Tara Bikes is a Kochi company founded in 2024. Contact: press@tarabikes.example") + center("###");
        } },
        { id: "newsletter", name: "Newsletter", cat: "Business", tags: "news update community monthly", set: "ribbon", make: function (L) {
            return center("<span style='font-size:28pt;font-weight:800;color:" + L.dark + "'>The Courtyard</span>") + center("Green Acres Residents' News · December 2026", "color:" + L.main + ";font-weight:600") + rule(L).replace("margin:4px 0 12px", "margin:4px auto 14px") +
                two(h2("Winter fair", L) + p("Our winter fair is on 21 December by the clubhouse. Expect food stalls, a book swap and a music corner for children."), h2("Water saving", L) + p("Thanks to new taps in the common areas, we used 14% less water this quarter. Well done, everyone!")) +
                two(h2("New neighbours", L) + p("Welcome to the Dsouza family in B-204 and to Mr. Bose in D-11."), h2("Dates", L) + ul(["18 Dec: committee meeting", "21 Dec: winter fair", "1 Jan: yoga in the park"]));
        } },
        { id: "brochure", name: "Product brochure", cat: "Business", tags: "marketing sales leaflet product", set: "band", make: function (L) {
            return h1("Meet AquaPure Home", L) + p("Clean, tasty water for the whole family, with a filter that tells you when it needs a change.", "font-size:13pt;color:" + L.main) +
                two(h3("Why families choose it", L) + check(["7-stage filtering", "Saves 60% more water", "Quiet, under 40 dB", "Free fitting"]), h3("At a glance", L) + kv([["Tank", "8 litres"], ["Power", "36 W"], ["Warranty", "3 years"], ["Price", "₹14,990"]], L)) +
                note("<b>Call 1800 000 000</b> for a free home demo this week.", L);
        } },
        { id: "company-profile", name: "Company profile", cat: "Business", tags: "about us corporate overview", set: "center", cover: true, make: function (L) {
            return h1("Who we are", L) + p("Vistara Engineering designs and builds small hydro and solar plants for villages and towns. Since 2011 we have delivered 140 projects in six states.") +
                h1("What we do", L) + two(h3("Design", L) + p("Site surveys, drawings and permits."), h3("Build", L) + p("Civil work, turbines, panels and grid connection.")) +
                h1("In numbers", L) + table(["Projects", "Megawatts", "People", "States"], [["140", "212", "380", "6"]], L) + h1("Contact", L) + p("hello@vistara.example · Hyderabad");
        } },
        { id: "sop", name: "Standard procedure", cat: "Business", tags: "sop process steps policy how", set: "boxed", make: function (L) {
            return h1("Procedure: handling a customer refund", L) + kv([["Owner", "Customer Service"], ["Version", "2.1"], ["Reviewed", date()]], L) +
                h2("Purpose", L) + p("To refund customers quickly and fairly, and keep a clear record.") + h2("Steps", L) +
                ol(["Check the order and the reason for the refund", "Approve up to ₹5,000 yourself; above that, ask a team lead", "Refund to the original payment method", "Email the customer the reference number", "Log it in the refunds sheet the same day"]) +
                note("<b>Never</b> refund to a different account than the one used to pay.", L);
        } },
        { id: "policy", name: "Policy document", cat: "Business", tags: "rules hr leave guidelines", set: "lines", make: function (L) {
            return h1("Work-from-home policy", L) + small("Effective 1 January 2027", L) + h2("1. Who it covers", L) + p("All permanent staff after their first three months.") +
                h2("2. How it works", L) + ul(["Up to two home days a week, agreed with your manager", "Core hours are 11 am to 4 pm", "Teams meet in the office every Wednesday"]) +
                h2("3. Equipment", L) + p("The company provides a laptop and pays ₹1,000 a month towards internet costs.") + h2("4. Questions", L) + p("Write to people@company.example.");
        } },
        { id: "status-report", name: "Project status report", cat: "Reports", tags: "progress update rag weekly", set: "side", make: function (L) {
            return h1("Status: New mobile app", L) + kv([["Week", "50, 2026"], ["Overall", "<b style='color:#2E9E5B'>On track</b>"], ["Owner", "Pooja Nair"]], L) +
                h2("Done this week", L) + ul(["Sign-in and profile screens finished", "First 40 testers invited"]) + h2("Next week", L) + ul(["Payments screen", "Fix the 6 bugs from testing"]) +
                h2("Milestones", L) + table(["Milestone", "Due", "State"], [["Design", "15 Nov", "Done"], ["Beta", "20 Dec", "On track"], ["Launch", "31 Jan", "On track"]], L) +
                h2("Risks", L) + p("The payment partner's test account is late. We asked again on 10 December.");
        } },
        // ---- reports
        { id: "annual-report", name: "Annual report", cat: "Reports", tags: "year review results company ngo", set: "bold", cover: true, make: function (L) {
            return h1("A word from our chair", L) + p("2026 was our busiest year yet. We reached 18,000 families, opened two new centres and kept our running costs below 9% of spending.") +
                h1("The year in numbers", L) + table(["", "2025", "2026", "Change"], [["Families helped", "12,400", "18,000", "+45%"], ["Volunteers", "310", "455", "+47%"], ["Centres", "5", "7", "+2"]], L, { right: [1, 2, 3] }) +
                h1("Where the money went", L) + table(["Area", "Share"], [["Schooling", "46%"], ["Health camps", "31%"], ["Clean water", "14%"], ["Running costs", "9%"]], L, { right: [1] }) + h1("Thank you", L) + p("None of this happens without our donors and volunteers.");
        } },
        { id: "research", name: "Research paper", cat: "Reports", tags: "academic study journal science", set: "serif", make: function (L) {
            return center("<span style='font-size:20pt;font-weight:700;color:" + L.dark + "'>Rooftop gardens and summer indoor heat in Chennai homes</span>") + center("P. Raman, S. Iqbal · Department of Environmental Science", "color:" + mix(L.dark, "#ffffff", .3)) +
                h3("Abstract", L) + p("We measured indoor temperatures in 48 homes over the summer of 2026. Homes with rooftop gardens were on average 2.6 °C cooler in the afternoon.", "font-style:italic") +
                h2("1. Introduction", L) + p("Hot roofs push heat into the rooms below. Green roofs shade and cool the slab.") + h2("2. Method", L) + p("Sensors logged temperature every 10 minutes from April to June.") +
                h2("3. Results", L) + table(["Group", "Homes", "Mean 3 pm °C"], [["Garden roof", "24", "31.4"], ["Bare roof", "24", "34.0"]], L, { right: [1, 2] }) + h2("4. Conclusion", L) + p("Rooftop gardens are a low-cost way to cool homes.") + h2("References", L) + p("[1] Our own field data, 2026.");
        } },
        { id: "case-study", name: "Case study", cat: "Reports", tags: "customer story success example", set: "ribbon", make: function (L) {
            return h1("How Annapurna Foods cut delivery times by a third", L) + h2("The challenge", L) + p("Orders were planned on paper, and trucks often crossed the city twice.") +
                h2("What they did", L) + ul(["Moved planning to a shared route map", "Grouped orders by area each morning", "Gave drivers a phone checklist"]) + h2("The result", L) +
                table(["Measure", "Before", "After"], [["Average delivery", "3.1 h", "2.0 h"], ["Fuel per month", "₹1.9 lakh", "₹1.4 lakh"], ["On-time rate", "78%", "96%"]], L) + quote("“Our drivers now go home an hour earlier.” – Operations head", L);
        } },
        { id: "lab-report", name: "Lab report", cat: "School", tags: "experiment science practical", set: "lines", make: function (L) {
            return h1("Experiment 4: Finding g with a simple pendulum", L) + kv([["Name", "Arnav Gupta"], ["Class", "XI-B"], ["Date", date()]], L) + h2("Aim", L) + p("To measure the acceleration due to gravity.") +
                h2("Readings", L) + table(["Length (m)", "Time for 20 swings (s)", "Period T (s)"], [["0.50", "28.4", "1.42"], ["0.75", "34.8", "1.74"], ["1.00", "40.1", "2.01"]], L, { right: [0, 1, 2] }) +
                h2("Result", L) + p("g = 9.77 m/s², close to the accepted 9.8 m/s².") + h2("Sources of error", L) + ul(["Reaction time when starting the watch", "Swings larger than 10°"]);
        } },
        { id: "white-paper", name: "White paper", cat: "Reports", tags: "guide insight industry technology", set: "caps", cover: true, make: function (L) {
            return h1("Executive summary", L) + p("Small clinics lose about 11% of appointments to no-shows. A reminder message the day before cuts that by half, at almost no cost.") +
                h1("The problem", L) + p("Every missed visit is an empty slot that could have helped someone else.") + h1("Our findings", L) + ul(["Text reminders cut no-shows from 11% to 5%", "Letting patients reschedule by reply filled 60% of freed slots"]) +
                h1("Recommendations", L) + ol(["Send a reminder 24 hours before", "Allow one-tap rescheduling", "Review no-show numbers monthly"]);
        } },
        // ---- school
        { id: "lesson-plan", name: "Lesson plan", cat: "School", tags: "teacher class teaching", set: "band", make: function (L) {
            return h1("Lesson plan: Fractions on a number line", L) + kv([["Class", "Grade 4"], ["Time", "40 minutes"], ["Teacher", "Mrs. Sharma"]], L) + h2("Learning goals", L) + ul(["Place halves and quarters on a number line", "Compare two fractions"]) +
                h2("Plan", L) + table(["Time", "Activity"], [["5 min", "Warm-up: fold paper strips"], ["15 min", "Number line on the floor with tape"], ["15 min", "Pair work with fraction cards"], ["5 min", "Exit ticket"]], L) + h2("Materials", L) + p("Paper strips, tape, fraction cards, worksheet 4.2");
        } },
        { id: "assignment", name: "Assignment", cat: "School", tags: "homework project college submission", set: "default", cover: true, make: function (L) {
            return h1("Question 1", L) + p("Explain, with one example, how a market sets the price of a good.") + h2("Answer", L) + p("When more people want a good than there is to sell, the price rises until some buyers drop out. For example, the price of mangoes falls in May when supply is at its peak.") +
                h1("Question 2", L) + p("List three reasons a government might set a minimum price.") + ol(["To protect farmers' incomes", "To keep production steady", "To build food stocks"]) + h1("Bibliography", L) + p("Class notes, Unit 3; our own examples.");
        } },
        { id: "book-report", name: "Book report", cat: "School", tags: "reading review story", set: "serif", make: function (L) {
            return h1("Book report", L) + kv([["Title", "The River Keeper (a story we made up)"], ["Author", "A. Writer"], ["Pages", "212"], ["Rating", "★★★★☆"]], L) +
                h2("What happens", L) + p("A girl named Tara looks after the river near her village, and finds out why the fish are disappearing.") + h2("Favourite character", L) + p("Old Mr. Das, who remembers the river from sixty years ago.") +
                h2("What I learned", L) + p("Small actions, like not throwing plastic, add up.") + h2("Would I recommend it?", L) + p("Yes, especially to readers aged 10 to 14.");
        } },
        { id: "essay", name: "Essay", cat: "School", tags: "writing composition article", set: "serif", make: function (L) {
            return center("<span style='font-size:22pt;color:" + L.dark + ";font-family:Georgia,serif'>Why every town needs a library</span>") + center("by Nikhil Rao", "color:" + L.main) +
                p("A library is one of the few places where anyone can walk in, sit for hours and owe nothing. It is a classroom, a study room and a meeting place all at once.") +
                p("First, a library gives everyone the same chance to learn. A child without a computer at home can still finish a project.") +
                p("Second, it brings people together. Story hours, book clubs and exam-season study groups build friendships.") + p("In the end, a town that keeps its library open is a town that believes in its people.");
        } },
        { id: "certificate", name: "Certificate", cat: "School", tags: "award achievement prize course", set: "center", landscape: true, make: function (L) {
            return "<div style='border:6px double " + L.main + ";padding:28px 20px;border-radius:10px;text-align:center'>" + center("<span style='letter-spacing:.3em;color:" + L.main + ";font-weight:700'>CERTIFICATE OF ACHIEVEMENT</span>") +
                center("This is presented to", "margin-top:18px") + center("<span style='font-size:30pt;font-family:Georgia,serif;font-style:italic;color:" + L.dark + "'>Aarav Mehta</span>") +
                center("for coming first in the Inter-School Science Quiz, 2026") + "<table style='width:80%;margin:36px auto 0'><tbody><tr><td style='text-align:center;border:0;border-top:1px solid " + L.dark + ";padding-top:4px'>Principal</td><td style='width:20%;border:0'></td><td style='text-align:center;border:0;border-top:1px solid " + L.dark + ";padding-top:4px'>Date</td></tr></tbody></table></div>";
        } },
        { id: "study-notes", name: "Study notes", cat: "School", tags: "revision summary exam notes", set: "side", make: function (L) {
            return h1("Notes: The water cycle", L) + note("<b>Key idea:</b> water keeps moving between the sea, the air and the land, driven by the sun.", L) +
                h2("Stages", L) + ol(["<b>Evaporation</b>: sun warms water, it rises as vapour", "<b>Condensation</b>: vapour cools into clouds", "<b>Precipitation</b>: rain, snow or hail", "<b>Collection</b>: rivers, lakes and ground water"]) +
                h2("Words to know", L) + kv([["Transpiration", "Water lost from leaves"], ["Run-off", "Water flowing over land"]], L) + h2("Quick quiz", L) + check(["Name the four stages", "Why does a puddle dry up?"]);
        } },
        // ---- events
        { id: "flyer", name: "Event flyer", cat: "Events", tags: "poster promotion sale concert", set: "bold", make: function (L) {
            return center("<span style='font-size:13pt;letter-spacing:.3em;color:" + L.main + ";font-weight:700'>SATURDAY 20 DECEMBER</span>") + center("<span style='font-size:40pt;font-weight:900;color:" + L.dark + ";line-height:1.1'>Winter Music Night</span>") +
                center("Live bands · Food trucks · Lights by the lake", "font-size:14pt") + rule(L).replace("margin:4px 0 12px", "margin:10px auto 16px") +
                two(kv([["Time", "6 pm – 11 pm"], ["Place", "Lakeside Park"], ["Tickets", "₹299"]], L), note("Bring a friend: two tickets for ₹499 until 15 December.", L)) + center("<b>Book at the park office or call 98000 22222</b>");
        } },
        { id: "wedding", name: "Wedding invitation", cat: "Events", tags: "marriage invite card shaadi", set: "serif", make: function (L) {
            return center("With the blessings of our families", "color:" + mix(L.dark, "#ffffff", .3) + ";margin-top:12px") + center("we invite you to the wedding of") +
                center("<span style='font-size:34pt;font-family:Georgia,serif;font-style:italic;color:" + L.main + "'>Priya &amp; Siddharth</span>") + rule(L).replace("margin:4px 0 12px", "margin:6px auto 16px") +
                center("<b>Saturday, 14 February 2027</b><br>Muhurtham at 10:30 am") + center("Rose Garden Hall<br>12 Temple Road, Jaipur") + center("Lunch to follow", "font-style:italic;color:" + L.dark) + center("Kindly reply by 31 January · +91 98000 33333", "font-size:10pt;margin-top:18px");
        } },
        { id: "birthday", name: "Birthday invitation", cat: "Events", tags: "party kids celebration", set: "center", make: function (L) {
            return center("<span style='font-size:16pt;color:" + L.main + ";font-weight:700'>You're invited!</span>") + center("<span style='font-size:36pt;font-weight:900;color:" + L.dark + "'>Zoya is turning 7</span>") +
                center("Come for games, cake and a magic show") + kv([["When", "Sunday, 28 December, 4–7 pm"], ["Where", "Sky Garden, Block C terrace"], ["Theme", "Under the sea – come dressed up!"]], L) + center("Please let us know by 22 December · Rehana, 98000 44444");
        } },
        { id: "menu", name: "Restaurant menu", cat: "Events", tags: "food cafe dinner card", set: "caps", make: function (L) {
            function dish(n, d, pr) { return "<p style='margin:0 0 8px'><b>" + n + "</b><span style='float:right;color:" + L.main + ";font-weight:700'>" + pr + "</span><br><span style='font-size:10pt;color:" + mix(L.dark, "#ffffff", .3) + "'>" + d + "</span></p>"; }
            return center("<span style='font-size:28pt;font-family:Georgia,serif;color:" + L.dark + "'>The Spice Courtyard</span>") + center("Dinner menu", "color:" + L.main + ";letter-spacing:.2em") +
                two(h2("Starters", L) + dish("Corn tikki", "Spiced sweetcorn cakes, mint chutney", "₹220") + dish("Paneer skewers", "Charred with peppers", "₹280") + h2("Mains", L) + dish("Coconut vegetable stew", "With appam", "₹360") + dish("Butter dal", "Slow-cooked black lentils", "₹310"),
                    h2("Breads &amp; rice", L) + dish("Garlic naan", "", "₹80") + dish("Jeera rice", "", "₹160") + h2("Desserts", L) + dish("Gulab jamun", "Two pieces, warm", "₹140") + dish("Mango kulfi", "", "₹160"));
        } },
        { id: "agenda", name: "Event programme", cat: "Events", tags: "agenda schedule conference seminar", set: "band", make: function (L) {
            return h1("Annual Teachers' Conference", L) + p("Saturday 10 January 2027 · City Hall, Lucknow", "color:" + L.main + ";font-weight:600") +
                table(["Time", "Session", "Speaker"], [["9:30", "Welcome and lamp lighting", "Principal R. Singh"], ["10:00", "Joyful maths in early years", "Dr. Anita Paul"], ["11:15", "Tea break", ""], ["11:45", "Panel: phones in classrooms", "Four teachers"], ["1:00", "Lunch", ""], ["2:00", "Workshops", "Rooms A–D"], ["4:00", "Closing and certificates", ""]], L);
        } },
        // ---- personal
        { id: "recipe", name: "Recipe card", cat: "Personal", tags: "cooking food kitchen", set: "ribbon", make: function (L) {
            return h1("Grandma's lemon rice", L) + p("Serves 4 · 25 minutes", "color:" + L.main + ";font-weight:600") +
                side(h3("You need", L) + ul(["2 cups cooked rice", "2 lemons", "1 tsp mustard seeds", "10 curry leaves", "2 tbsp peanuts", "½ tsp turmeric", "Salt"]),
                    h3("Method", L) + ol(["Heat oil, add mustard seeds and let them pop", "Add peanuts and curry leaves, fry until golden", "Stir in turmeric, then the rice and salt", "Turn off the heat, squeeze in the lemons and mix gently"]) + note("Tastes even better the next day, packed for lunch.", L), L);
        } },
        { id: "itinerary", name: "Travel itinerary", cat: "Personal", tags: "trip holiday plan vacation", set: "side", make: function (L) {
            return h1("Kerala in five days", L) + kv([["Travellers", "4"], ["Dates", "22–26 December"], ["Budget", "₹80,000"]], L) +
                table(["Day", "Where", "Plan"], [["1", "Kochi", "Fort Kochi walk, sunset by the nets"], ["2", "Munnar", "Tea gardens, spice farm"], ["3", "Munnar", "Sunrise hike, waterfall"], ["4", "Alleppey", "Houseboat overnight"], ["5", "Kochi", "Shopping, fly home 8 pm"]], L) + h2("Packing", L) + check(["Light jacket for Munnar", "Sun cream", "Copies of tickets and IDs"]);
        } },
        { id: "journal", name: "Journal page", cat: "Personal", tags: "diary gratitude daily mood", set: "serif", make: function (L) {
            return h1("Friday, 12 December", L) + kv([["Mood", "Calm and a bit tired"], ["Weather", "Cool, clear sky"]], L) + h2("Three good things", L) + ol(["Long call with Amma", "Finished the report early", "The chai at the corner shop"]) +
                h2("Today", L) + p("Write a few lines about your day here…") + h2("Tomorrow I will", L) + check(["Walk for 30 minutes", "Read one chapter"]);
        } },
        { id: "weekly-plan", name: "Weekly planner", cat: "Personal", tags: "schedule week tasks organiser", set: "minimal", landscape: true, make: function (L) {
            var D = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
            return h1("This week", L) + table(D.map(function (d) { return d.slice(0, 3); }), [["Gym 7 am", "", "Team call", "", "Pay bills", "Market", "Family lunch"], ["", "", "", "", "", "", ""], ["", "", "", "", "", "", ""], ["", "", "", "", "", "", ""]], L) +
                two(h3("Top three", L) + check(["", "", ""]), h3("Notes", L) + p("&nbsp;"));
        } },
        { id: "todo", name: "To-do checklist", cat: "Personal", tags: "tasks list checklist moving", set: "boxed", make: function (L) {
            return h1("Moving house checklist", L) + h2("Four weeks before", L) + check(["Book the packers", "Tell the school and the bank", "Start using up the freezer"]) + h2("One week before", L) + check(["Pack a first-night box", "Take meter photos", "Confirm the truck time"]) +
                h2("Moving day", L) + check(["Check every cupboard", "Hand over the keys", "Celebrate!"]);
        } },
        { id: "reading-list", name: "Reading list", cat: "Personal", tags: "books library tracker", set: "lines", make: function (L) {
            return h1("My reading list for 2027", L) + table(["Book", "Type", "Started", "Done"], [["A novel set in the hills", "Fiction", "", ""], ["A history of spices", "History", "", ""], ["Learning to draw", "Hobby", "", ""], ["Poems for mornings", "Poetry", "", ""]], L) + note("Goal: one book a month. Swap with friends to save money!", L);
        } }
    ];

    // ------------------------------------------------------------ six looks per kind: picture placement × scene × palette
    var LAYOUTS = ["banner", "band", "corner", "banner", "side", "band"];
    var SETS_ALT = ["lines", "band", "side", "boxed", "default", "ribbon"];
    function looks() {
        var V = A(); if (!V) return [];
        var sc = V.scenes.filter(function (s) { return !s.dark; }), out = [];
        KINDS.forEach(function (k, i) {
            for (var j = 0; j < 6; j++) {
                var pi = (i * 5 + j * 7 + 3) % V.palettes.length, sci = (i * 7 + j * 11 + 2) % sc.length, pal = V.palettes[pi][1];
                var lay = k.cover && j % 2 === 0 ? "cover" : LAYOUTS[j];
                out.push({ key: k.id + "-" + j, kind: k, lay: lay, set: j === 0 ? k.set : SETS_ALT[(i + j) % SETS_ALT.length], font: [0, 1, 2, 4, 5, 6, 3][(i + j) % 7],
                    L: { main: pal[0], second: pal[1], light: pal[2], dark: pal[3], pal: pi, scene: sc[sci].id, palName: V.palettes[pi][0], sceneName: sc[sci].name } });
            }
        });
        return out;
    }
    PG.TEMPLATE_KINDS = KINDS; PG.templateLooks = looks;

    var SIZE = { banner: [1400, 300, "full"], band: [1400, 110, "full"], corner: [480, 480, "full"], side: [360, 900, "full"], cover: [900, 1200, "full"] };
    function art(l, lay) { var V = A(), s = SIZE[lay]; return V.raster(V.svg(l.L.scene, V.palettes[l.L.pal][1], { mode: s[2], w: s[0], h: s[1] }), s[0], s[1], "image/jpeg"); }
    /** Builds the HTML of one look; resolves with { html, extra }. */
    function build(l) {
        var L = l.L, k = l.kind, body = k.make(L), title = k.name;
        return art(l, l.lay).then(function (src) {
            var img = "<img class='pg-tpl-art pg-tpl-" + l.lay + "' alt='' data-art='" + L.scene + "|" + L.pal + "' src='" + src + "' style='";
            var html;
            if (l.lay === "banner") html = img + "display:block;width:100%;height:150px;object-fit:cover;border-radius:12px;margin:0 0 14px'>" + body;
            else if (l.lay === "band") html = img + "display:block;width:100%;height:46px;object-fit:cover;border-radius:8px;margin:0 0 14px'>" + body;
            else if (l.lay === "corner") html = img + "float:right;width:150px;height:150px;object-fit:cover;border-radius:50%;margin:0 0 10px 16px;box-shadow:0 8px 20px -8px rgba(0,0,0,.35)'>" + body;
            else if (l.lay === "side") html = img + "float:left;width:90px;height:260px;object-fit:cover;border-radius:10px;margin:0 16px 10px 0'>" + body;
            else html = "<div class='pg-cover pg-cover-full' contenteditable='false' style='position:relative;min-height:880px;border-radius:14px;overflow:hidden'><img class='pg-cover-art' alt='' data-art='" + L.scene + "|" + L.pal + "' src='" + src + "' style='position:absolute;inset:0;width:100%;height:100%;object-fit:cover'>" +
                "<div style='position:absolute;left:8%;right:8%;bottom:12%;background:rgba(255,255,255,.88);border-radius:14px;padding:26px 28px'><h1 class='pg-cover-title' contenteditable='true' style='margin:0;color:" + L.dark + ";font-size:30pt'>" + esc(title) + "</h1><div class='pg-cover-line' style='height:4px;width:80px;background:" + L.main + ";border-radius:2px;margin:10px 0'></div><p class='pg-cover-sub' contenteditable='true' style='margin:0;color:" + L.dark + "'>Subtitle or company name</p><p class='pg-cover-meta' contenteditable='true' style='margin:6px 0 0;font-size:10pt;color:" + mix(L.dark, "#ffffff", .35) + "'>" + date() + "</p></div></div>" + BR + body;
            var extra = {
                theme: { id: "tpl", name: L.palName, pal: [L.main, L.second, L.light, L.dark], font: l.font }, styleSet: l.set, paraSpace: null, pageArt: null,
                orientation: k.landscape ? "landscape" : "portrait", columns: 1, header: "", footer: "", props: { title: title, subject: k.cat, keywords: k.tags },
                macros: null, restrict: null, forceTrack: false, final: false, roAsk: false, comments: [], mail: null
            };
            return { html: html, extra: extra, title: title };
        });
    }
    PG.buildTemplate = function (key) { var l = looks().filter(function (x) { return x.key === key; })[0]; return l ? build(l) : Promise.resolve(null); };

    // ------------------------------------------------------------ File › New gallery
    var CATS = ["All", "Letters", "Resumes", "Business", "Reports", "School", "Events", "Personal"], cat = "All";
    var panel = document.querySelector('[data-bs-panel="new"]');
    function tileHtml(l) {
        var k = l.kind, L = l.L, V = A();
        return "<div class='pg-new-tile' data-key='" + l.key + "' style='--m:" + L.main + ";--d:" + L.dark + ";--l:" + L.light + "'>" +
            "<div class='pg-new-thumb pg-new-" + l.lay + (k.landscape ? " pg-new-land" : "") + "'><div class='pg-new-sheet'><img alt='' data-art='" + L.scene + "|" + L.pal + "|" + l.lay + "'/><b>" + esc(k.name) + "</b><i></i><i></i><i></i><i></i><i></i></div></div>" +
            "<div class='pg-new-meta'><b>" + esc(k.name) + "</b><small>" + esc(k.cat) + " · " + esc(L.palName) + "</small></div>" +
            "<div class='pg-new-acts'><button type='button' class='vk-btn vk-btn-primary' data-cmd='pgNewCreate' data-arg='" + l.key + "' title='Opens in a new tab'><i class='fa fa-plus'></i> Create</button><button type='button' class='vk-btn vk-btn-light' data-cmd='pgNewUseHere' data-arg='" + l.key + "' title='Put it into this document'><i class='fa fa-magic'></i> Use here</button></div></div>";
    }
    function paintThumb(img) { var p = img.getAttribute("data-art").split("|"), V = A(); if (!V) return; var s = p[2] === "side" ? [90, 240] : p[2] === "corner" ? [160, 160] : p[2] === "cover" ? [240, 330] : [400, 110]; img.src = V.url(V.svg(p[0], V.palettes[+p[1]][1], { mode: "full", w: s[0], h: s[1] })); }
    var io = window.IntersectionObserver ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); paintThumb(e.target); } }); }, { rootMargin: "200px" }) : null;
    function draw() {
        if (!panel) return;
        var q = (document.getElementById("pgNewQ").value || "").trim().toLowerCase(), all = looks();
        document.getElementById("pgNewCats").innerHTML = CATS.map(function (c) { return "<button type='button' class='pg-chip" + (c === cat ? " on" : "") + "' data-newcat='" + c + "'>" + c + "</button>"; }).join("");
        var list = all.filter(function (l) { if (cat !== "All" && l.kind.cat !== cat) return false; return !q || q.split(/\s+/).every(function (w) { return (l.kind.name + " " + l.kind.tags + " " + l.kind.cat + " " + l.L.palName + " " + l.L.sceneName).toLowerCase().indexOf(w) >= 0; }); });
        var grid = document.getElementById("pgNewGrid");
        grid.innerHTML = "<div class='pg-new-tile pg-new-blank'><div class='pg-new-thumb'><div class='pg-new-sheet'><i class='fa fa-file-text-o'></i></div></div><div class='pg-new-meta'><b>Blank document</b><small>Start from nothing</small></div><div class='pg-new-acts'><a class='vk-btn vk-btn-primary' href='/pages/editor/new' target='_blank'><i class='fa fa-plus'></i> Create</a></div></div>" +
            (list.length ? list.map(tileHtml).join("") : "<p class='pg-bs-muted'>Nothing matches. Try letter, resume, invoice, school, wedding, recipe or a colour like ocean.</p>");
        document.getElementById("pgNewCount").textContent = list.length + " of " + all.length + " templates";
        [].forEach.call(grid.querySelectorAll("img[data-art]"), function (img) { if (io) io.observe(img); else paintThumb(img); });
    }
    PG.drawNewGallery = draw;
    on("pgNewCreate", function (key) {
        var l = looks().filter(function (x) { return x.key === key; })[0]; if (!l) return;
        VK.toast("Making " + l.kind.name + "…", "info");
        build(l).then(function (t) { return PG.saveNew(t.title, t.html, t.extra); })
            .then(function () { PG.close("pgFileDialog"); VK.toast(l.kind.name + " is ready. It opens in a new tab.", "success"); })
            .catch(function () { VK.toast("The document couldn't be made. Check your connection.", "error"); });
    });
    on("pgNewUseHere", function (key) {
        var l = looks().filter(function (x) { return x.key === key; })[0]; if (!l) return;
        if (PG.locked && PG.locked()) { VK.toast("This document is read-only.", "info"); return; }
        build(l).then(function (t) {
            var empty = !(PG.page.textContent || "").trim() && !PG.page.querySelector("img,table");
            function go() {
                var d = PG.doc; d.theme = t.extra.theme; d.styleSet = t.extra.styleSet; if (d.orientation !== t.extra.orientation) { if (PG.setDoc) PG.setDoc("orientation", t.extra.orientation); else d.orientation = t.extra.orientation; }
                PG.page.innerHTML = t.html; PG.close("pgFileDialog");
                if (PG.applyDesign) PG.applyDesign(); if (PG.layout) PG.layout(); PG.changed();
                VK.toast(l.kind.name + " is ready to fill in. Undo isn't kept for this step; Versions has the old text.", "success");
            }
            if (empty) go();
            else { PG.snapshot(true); PG.close("pgFileDialog"); PG.confirm("Use this template?", "Replace this document with " + l.kind.name + "? The current text is kept in File › Versions.", "Replace", go); }
        });
    });
    if (panel) {
        document.getElementById("pgNewQ").addEventListener("input", draw);
        document.getElementById("pgNewCats").addEventListener("click", function (e) { var b = e.target.closest("[data-newcat]"); if (b) { cat = b.getAttribute("data-newcat"); draw(); } });
        document.getElementById("pgFileDialog").addEventListener("click", function (e) { if (e.target.closest('[data-bs="new"]')) setTimeout(function () { cat = "All"; document.getElementById("pgNewQ").value = ""; draw(); }, 0); });
    }
    on("pgNewGallery", function () { if (VK.closeRibbonMenus) VK.closeRibbonMenus(); if (VK.handlers.fileMenu) VK.handlers.fileMenu(); var b = document.querySelector('#pgFileDialog [data-bs="new"]'); if (b) b.click(); });
})();
