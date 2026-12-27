# Shashwat Reader: 25 PDF features (23 Dec 2026)

Copy the `src` and `database` folders over your project (same paths). These files are complete
copies built on top of the earlier zips I sent (client delete fix, plans/Mail/Calendar, app labels).

## Do once
1. Run `database/Vaikunth_Update.sql` on SQL Server. It adds `dbo.Vaikunth_Document_Share`
   (used by Send for signature). Safe to run again.
2. `dotnet restore`. Two NuGet packages were added to Vaikunth.ShashvataReader:
   PDFsharp 6.2.4 (MIT) and System.Security.Cryptography.Pkcs 10.0.16.
3. Build and run. The OCR engine (tesseract.js, Apache 2.0, English + Hindi) is inside
   `wwwroot/lib/tesseract` (16 MB), so no internet is needed for it.

## Optional settings (appsettings.Local.json, never commit keys)
```json
"Pdf": {
  "Ai":        { "Url": "https://.../v1/chat/completions", "Model": "...", "ApiKey": "..." },
  "Translate": { "Url": "https://your-libretranslate/translate", "ApiKey": "" },
  "Dsc":       { "CompanyPfxPath": "C:\\certs\\company.pfx", "CompanyPfxPassword": "...",
                 "TimestampUrl": "http://timestamp.digicert.com" }
}
```
- Without `Pdf:Ai`, Summary and Ask the PDF still work with a built-in local method.
- Without `Pdf:Translate`, Translate shows a short setup note.
- Without `Pdf:Dsc`, people upload their own .pfx file when they sign.

## The new tabs
- **Edit:** edit existing text, whiteout, add text, stamps (12 + your own), round company seal,
  picture, signature, header & footer, page numbers, watermark, blank page, insert from a PDF.
- **Convert:** to Pages, to Workbook (tables become real cells), to Slides, pictures to PDF,
  Office files to PDF, make smaller (3 levels), make searchable (OCR).
- **Protect:** lock with password (AES-256, with print/copy/edit rights), remove password,
  digital signature (DSC, .pfx), send for signature (in order or any order, Inbox notice,
  reminders, audit trail page), redact by hand, find and redact (Aadhaar, PAN, phone, email,
  bank account, IFSC, card, your words), remove hidden data.
- **Smart:** summary, ask the PDF, translate, OCR, compare two versions, fillable form maker.
- **Review:** download with real PDF comments, live review (people see each other's marks as they make them).

## Limits to know
- DSC signs with .pfx files. USB tokens (e.g. ePass) can't be reached from a browser; export a .pfx or use the company certificate setting.
- The searchable layer from OCR is English letters only. Hindi text still shows in the text box to copy.
- Redaction turns the affected pages into pictures, so the hidden text is really gone.
- Office files to PDF go through each app's own Save as PDF (print window).
- Signers must be people in the same company.

## Update 26 Dec 2026: every PDF window uses the tag helper controls
All 22 Reader windows are now built from tag helpers instead of plain HTML inputs:
`vk-input` (passwords with the eye button, numbers, dates), `vk-checkbox`, `vk-select`, and three new ones in
`Vaikunth.UI/TagHelpers/VkFormTagHelpers.cs`:
- `<vk-file id="…" label="…" accept="…" title="…" hint="…" icon="…" />`: a drop zone with a Browse button that shows the chosen file's name. You can also drop a file on it.
- `<vk-radio-group name="…" label="…" look="list|cards|seg|swatch">` with `<vk-radio value="…" title="…" hint="…" />` inside. Anything written inside a vk-radio (for example a vk-input for "Some pages") shows under its title.
- `<vk-textarea id="…" label="…" rows="3" max-length="…" />`

Small additions to existing tag helpers (old pages keep working): `vk-input` has `min`, `max`, `step`, `list`,
`read-only` and `css-class`. `vk-checkbox` can hold markup between its tags and has `css-class` and `posts`.
`vk-select` has `css-class`. Their styles and script are `css/vk-forms.css` and `js/vk-forms.js`, which are added to the Reader bundles.

## Update 26 Dec 2026 (evening)
- Big PDFs: the Reader now takes files up to `Storage:MaxFileMb` from appsettings (200 MB by default; it was a fixed 100 MB before). A 148 MB PDF opened in 3 seconds, saved and reopened. To allow more, raise `Storage:MaxFileMb` (up to 350).
- Icons no longer overlap text: the person icon on "Who signs" is fixed, and typed passwords stay clear of the eye button. I checked every Reader window and every ribbon tab automatically.
- The ribbon's page number box and Find box are tag helpers now too (`vk-ribbon-pager`, `vk-ribbon-search` in `VkRibbonExtraTagHelpers.cs`).

## Update 26 Dec 2026 (night): the same modern controls as the workspace pages
Every Reader window now uses the suite's modern controls, the same ones the Team, Calendar and Admin pages use:
`modern-input` (text, passwords, multi-line), `modern-dropdown-with-label`, `modern-datepicker-with-label`
(flatpickr calendar, dd-mm-yyyy), `modern-checkbox` and `modern-radio-group`.
- The Reader bundles now also load jQuery, flatpickr, bootstrap-icons and those controls' scripts and styles (Bundles.cs).
- New file `css/Theme/vaikunth-controls-dialog.css` gives them the same look inside a window as on the workspace pages, Kesari theme included.
- Only two things still use the Vaikunth tag helpers, because the modern set has nothing like them: the file picker (`vk-file`) and the colour dots for stamps, seals and notes.

## Fix 26 Dec 2026: the Reader froze for a while after closing Organise pages / Merge a PDF
The Organise window drew a thumbnail of every page of every PDF at once, and kept drawing after the window closed.
With big PDFs that kept pdf.js busy, so the PDF's own pages waited and the Reader looked frozen until it finished.
Now thumbnails are drawn only as they scroll into view, two at a time. Closing the window stops all drawing and
frees the PDFs that were added only for their thumbnails. Test: merging a 100 MB, 30-page scanned PDF into itself
(60 thumbnails), the page redrew at 200% in about 0.15 seconds after closing.

## Update 26 Dec 2026 (late night): PDFs up to 2 GB, without hanging the browser
A big PDF is no longer kept as text inside the Reader file. Above `Storage:PdfInlineMb` (50 MB) it is kept as its
own file next to the Reader file, in `{client}/Reader/{file id}.{version}.pdf`, and the browser reads it page by page.
- **Opening:** the PDF goes to the server in 8 MB pieces with a progress bar (nothing is turned into text, and a lost
  piece is sent again). pdf.js then asks only for the pieces of the pages on screen (HTTP range requests).
- **Test, 991 MB PDF with 720 scanned pages:** uploaded and open in 6 seconds on the test machine (your upload speed
  decides the real time). The page stayed responsive the whole time (it always answered within 25 ms). Opening it
  again took 0.4 seconds and fetched 7 MB, not 991. Jumping to page 500 drew it in well under a second.
- **Fast open:** many PDFs keep each page's small description next to its big picture, so a reader had to fetch a
  piece for every earlier page. After upload, the server adds a copy of all page descriptions at the end of the file,
  as a standard PDF update. The original bytes don't change, and other PDF readers open it as before.
- **Changing a big PDF** is done on the server with PDFsharp, so the browser never holds the whole file:
  organise pages (turn, delete, reorder, blank pages), merge, split out to a new file, redact, make smaller,
  and Download with marks. On the 1 GB file: turn a page 3 s, delete 2 s, redact 3.5 s, undo at once.
  Redaction and Strong/Maximum make-smaller draw the pages in the browser one at a time and send them as pictures.
- **Other tools** (header and footer, watermark, password, DSC, form maker, OCR and so on) need the whole PDF in the
  browser. They work up to `Storage:PdfBrowserMb` (350 MB). Above that the tool says so in plain words.
- **Download with marks above 350 MB:** the pages that have marks become pictures with the marks drawn in, and every
  other page stays as it was, text and all. Notes stay in the Reader for a PDF that big.
- **Undo** keeps the last three versions of a big PDF on disk. Older versions are removed automatically.
- **Storage quota:** the PDF file counts towards the company's storage, the same way big workbooks do.
  No database change is needed.
- PDFs up to 50 MB work exactly as before, inside the Reader file.

New files: `Controllers/PdfFileController.cs` (upload in pieces, range reading, server page changes) and
`Controllers/PdfFastOpen.cs`. Changed: the Reader's `EditorController.cs` (saving checks the PDF file is there,
and Download from Recent files streams it from disk) and `ReaderContent.File` in `Vaikunth.DtoLibrary/DocumentDtos.cs` (one new property: if your copy of that file has other changes, just add `public string? File { get; set; }` to `ReaderContent`).

### Settings (optional, these are the defaults)
Add to the `Storage` section of appsettings.json or appsettings.Local.json:
```json
"Storage": { "PdfInlineMb": 50, "PdfBrowserMb": 350, "MaxPdfMb": 2048 }
```
`Storage:MaxFileMb` still limits Pages, Workbook and Slides files. It no longer limits PDFs.

### Server notes
- After an upload, and while it changes a big PDF, PDFsharp keeps the whole PDF in memory: about twice its size (a 1 GB PDF needs about
  2 GB of RAM for a few seconds). Only one such job runs at a time; others wait their turn.
- Behind nginx, set `client_max_body_size 20m;` or more (each piece is 8 MB). IIS's default limit is already enough.
- Pieces of uploads that were never finished are removed from `_imports/pdf` after a day.
