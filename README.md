# Vaikunth Desk: everything together

This one zip has all of it: the work of the earlier zips, **Ananta Canvas** with all 32 points, the **Summary** in
Shashwat Reader, the five new **Smart tools**, and all seven user manuals. You don't need any earlier zip.

## Install

1. Stop the website. Take a copy of your project folder, or commit it to git. Take a backup of the database.
2. Copy the `src` folder and `VaikunthOffice.sln` over your own and replace the files when asked.
   If you added projects of your own to the solution, keep your solution file and check that it has the project
   `Vaikunth.AnantaCanvas` (right-click the solution > Add > Existing Project).
3. Run `database/Vaikunth_Update.sql` on your database. It is the same script as in the zip of 28 December, so if you ran that one
   you are done. It is safe to run more than once.
4. Rebuild (Visual Studio: Build > Rebuild Solution) **with the internet on**. Two new packages are fetched: ACadSharp and Anthropic.
5. Start the site and press Ctrl + F5 once in the browser.

Your `appsettings.json` is not in the zip, so your settings stay as they are.

## New in this version

### Smart tools (in the left menu, `/smart`)
Five helpers for everyday office problems. They work without AI and cost nothing to run.
- **Number Guard**: finds amounts, dates, percentages, names and GST numbers that don't match between the files of one job, and corrects them.
- **Payment Chaser**: who pays late, the interest, and the letter in English and 15 Indian languages, for WhatsApp, email or Akshara Pages.
- **Tender Desk**: a tender PDF becomes dates, amounts, papers to send, a checklist, a work plan and draft bid papers.
- **Bill Doctor**: photos and PDFs of bills go into a workbook. Wrong GST numbers, wrong sums and double bills are marked.
- **Speak and it's done**: say it, and a letter, a sheet, a task list or the answer to a sum is made.

Tenders and bills are read in the browser and are not uploaded. Each person's lists are kept for that person only.
There is no new setting and no change in the database.

Please have them checked once: the interest (bank rate 6.25% since 4 December 2026, change it on the page when it changes) by your
accountant, and the final notice by a lawyer. Scans and photos can be misread, so compare amounts and dates with the paper.
In Chrome and Edge the voice goes to Google's or Microsoft's servers to become words.

### Ananta Canvas
- **2,192 shapes in 63 sets** and **67 ready diagrams**, 16 of them for India. All drawn for Vaikunth Desk.
- **Drafting tab**: exact lines, arcs, trim, offset, dimensions, hatching, blocks. Opens and saves **.dxf** and **.dwg**. Opens old **.vsd** files too.
- **From a photo**: a photo of a sketch becomes a diagram. Free and in the browser; AI for handwriting only if you switch it on.
- **See in 3D**: look at a floor plan from above or walk through it.
- **Moving picture**: the diagram as a video or GIF.
- **Work offline**, and a safe choice when two people changed the same diagram.
- **PDF with password**, limits, and a mark such as DRAFT.
- Data: summary tree, team chart, draw a database, SQL script, send changes back to the sheet, formulas, material list with GST.
- Check: own rules, strict process rules, spelling, descriptions for everyone.
- Team: company shapes and templates, link and QR code for anybody, notes, votes, clock, live cases, due dates, speak to draw, scripts.
- **Vishwaroopa Slides** and **Akshara Pages** > Insert > Ananta Canvas put a diagram on a slide or in a document.

### Shashwat Reader
- **Summary** (Smart tab) is now a panel beside the pages: the gist first, then key points, then chapter by chapter, and Ask.
  Every line shows its page. The free way reads the whole PDF in the browser.
- **Write it with AI** explains in new words. It is off until you switch it on, and the cost is shown first.

### Manuals
- **Help** has seven manuals. **Smart tools** (18 pages) is new. The other six have a new page about the Smart tools and new pictures of the home screen.

## Switch on AI (only if you want it)

Everything works without this.

1. Make a key at platform.claude.com. Put it in `appsettings.Local.json` on the server. Never put it in git or in a chat.
2. Restart the site. Your company admin opens **AI help** in the left menu (`/ai`) and switches it on.

```json
{ "Claude": { "ApiKey": "your key", "Model": "claude-opus-5-6", "RupeesPerDollar": 93, "MonthlyRupeesPerCompany": 2000 } }
```

- A company can use up to 2,000 rupees a month. Change `MonthlyRupeesPerCompany`, or write 0 for no limit.
- The photo or the text goes to Anthropic, the company that runs the AI. This model needs its requests to be kept for up to 30 days there.
- Prices on the screen are estimates.

## Other settings you can switch on

All are off until you fill them in, also in `appsettings.Local.json`. If your file already has one of these names, add the new lines inside it.

```json
{
  "Canvas": { "DatabaseServers": [ "your-sql-server" ] },
  "Suite": { "PublicBaseUrl": "https://your-site-address" },
  "Ai": { "Url": "", "Model": "", "ApiKey": "" },
  "WhatsApp": { "Token": "", "PhoneNumberId": "", "Template": "task_reminder", "Language": "en", "CountryCode": "91" },
  "Pdf": { "Helper": { "Path": "" } }
}
```

- **DatabaseServers**: servers from which an admin may read table names for *Draw a database*. Rows are never read and passwords are not kept.
- **Team chart from Microsoft**: the Microsoft app registration needs the permission `User.Read.All` with admin consent.
- **PublicBaseUrl**: links and QR codes for phones use this address. A phone can't open `localhost`.
- **Ai**: the older writing help in Akshara Pages, for any service that speaks the usual chat format.
- **WhatsApp**: needs a WhatsApp Business account with Meta and an approved template called `task_reminder`. Example text:
  `Hello {{1}}, you have work due in {{2}}: {{3}}. Open your tasks: {{4}} Thank you.`
- **Pdf Helper Path**: leave it empty. It is only for keeping the sign helper in another folder.

Work offline, speaking and the camera need an address that starts with `https://` (or `localhost`).

## What Ananta Canvas does not do

- Macros and add-ins made for Visio don't run, and shape formulas from a .vsdx file aren't kept.
- From old .vsd files, layer names, custom details, some inserted objects and a few exact curves don't come across.
- .dwg and .dxf work as flat drawings, without 3D models.

## Please try these yourself

They need things I don't have, so they were checked only with stand-ins:

- the AI, with a real key: real answers and real cost
- photos of your own sketches: only made-up test pictures were tried
- .vsdx files saved here, opened in Microsoft Visio, and .dwg files in AutoCAD
- the people list from a real Microsoft directory
- a real USB token on Windows, a real WhatsApp Business account and real outgoing mail

The buttons and menus are in 15 languages. Long explanations and rare commands stay in English.
Ask a native speaker to look over each language before you show it to customers. The words are in
`src/Vaikunth.UI/wwwroot/js/lang`, one file for each language.

## Signing with a USB token

The person downloads a small Windows program once, from the signing window in Shashwat Reader. It is in the zip:
`src/Vaikunth.Office.Web/SignHelper/VaikunthSignHelper.exe`. It isn't signed by a software certificate, so Windows may warn the first time.
To make it again yourself: `dotnet publish src/Vaikunth.SignHelper -c Release -r win-x64`

## Work of others used in the new parts

The reader of old .vsd files is our own; the places of values follow the public table of Apache POI (Apache 2.0).
ACadSharp (MIT), PDFsharp (MIT), the Anthropic library for .NET (Apache 2.0), English words from SCOWL (its licence is in
`src/Vaikunth.AnantaCanvas/wwwroot/lib/words-licence.txt`). Microsoft and Visio are trademarks of Microsoft Corporation, AutoCAD of Autodesk.
Vaikunth Desk is not made by or connected to them.
