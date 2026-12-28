# Customer ready: all five apps, 15 languages, phone screens, new manuals

This one zip has everything. It also holds the newest version of every file from the earlier zips
(planner, dropdown, help section, PDF features and the others), so you don't need any of those again.

## Install

1. Stop the website. Take a copy of your project folder, or commit it to git.
2. Copy the `src` folder over your own `src` folder and replace the files when asked.
3. Rebuild (Visual Studio: Build > Rebuild Solution) with the internet on. It downloads one new free package, Jint 4.19.0.
4. Start the site and press Ctrl + F5 once in the browser.

There is no database script. Your `appsettings.json` is not in the zip, so your settings stay as they are.
You can delete `src/Vaikunth.DhruvaPlanner/wwwroot/js/planner-hi.js`. Nothing uses it now.

## Where to find things

| App | New | Where |
|---|---|---|
| All | 15 languages | View tab > Language, or the menu under your name |
| All | Company brand kit | Brand in the left menu (company admin only) |
| All | Approval and sharing | Buttons on the ribbon, and Approvals in the left menu |
| All | Phone screens | Open the site on a phone |
| Akshara Pages | Compare, clause library, writing help, stronger grammar check | Ribbon |
| Hrishikesha Workbook | Phone form, ask in plain words, scheduled report | Ribbon |
| Vishwaroopa Slides | Live poll, phone remote, document to slides, who viewed it | Ribbon |
| Shashwat Reader | USB token signing, sign many, invoice reader, paragraph editing | Ribbon |
| Dhruva Planner | 12 ready plans, phone page with site photo, WhatsApp reminders, simple mode | Ribbon |

Press Alt + Q in any editor and type a name to find its button. The manuals (Help in the left menu) show every step.

## Settings you can switch on

These four are off until you fill them in. Put them in `appsettings.Local.json`, never in git or in a chat.

```json
{
  "Suite": { "PublicBaseUrl": "https://your-site-address" },
  "Ai": { "Url": "", "Model": "", "ApiKey": "" },
  "WhatsApp": { "Token": "", "PhoneNumberId": "", "Template": "task_reminder", "Language": "en", "CountryCode": "91" },
  "Pdf": { "Helper": { "Path": "" } }
}
```

If your file already has one of these names, add the new lines inside it instead of writing it twice.

- **PublicBaseUrl**: links and QR codes for phones use this address. A phone can't open `localhost`.
- **Ai**: writing help in Akshara Pages. Url is the full chat address of any OpenAI-style service. Text a person sends
  to writing help goes to that service. Everything else, including "ask in plain words", works without it.
- **WhatsApp**: needs a WhatsApp Business account with Meta. Make a template called `task_reminder`, language English, and
  wait for Meta to approve it. Example text with its four blanks:
  `Hello {{1}}, you have work due in {{2}}: {{3}}. Open your tasks: {{4}} Thank you.`
  Until then reminders go to the Inbox and by email.
- **Pdf Helper Path**: leave it empty. It is only for keeping the sign helper in another folder.

## Signing with a USB token

A web page can't reach a USB token, so the person downloads a small Windows program once, from the signing window in Shashwat Reader.
It is in the zip: `src/Vaikunth.Office.Web/SignHelper/VaikunthSignHelper.exe`. Its code is in `src/Vaikunth.SignHelper`.
It isn't signed by a software certificate, so Windows may warn the first time. To make it again yourself:

    dotnet publish src/Vaikunth.SignHelper -c Release -r win-x64

## Please try these yourself

They need things I don't have, so they were checked only with stand-ins: a real USB token on Windows, a paid AI service,
a real WhatsApp Business account, and real outgoing mail.

The buttons and menus are in 15 languages. Long explanations and rare commands stay in English.
Ask a native speaker to look over each language before you show it to customers. The words are in
`src/Vaikunth.UI/wwwroot/js/lang`, one file for each language.
