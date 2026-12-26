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
