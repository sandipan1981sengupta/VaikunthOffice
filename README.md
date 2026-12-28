# Help section with the user manuals

What you get: a **Help** button in the left menu. It opens a page with the user manuals of all five apps.
Each one has **Read** (opens in the browser) and **Download**, and **Download all** gives them in one zip file.

Help is also in the person's menu (top right), and in the About window of every app.
People see the manuals of the apps in their company's plan. You must be signed in to open them.
On a phone, the workspace pages (Apps, People and so on) were covered by a blur. That is corrected here too.

The three earlier screen fixes (Workbook, Planner and Reader, from `screen-fixes.zip`) are included as well, so that zip isn't needed.

## Install

Install `workbook-dropdown.zip` and `dhruva-planner-full.zip` first if you have not done so already.

1. Stop the website.
2. Copy the `src` folder over your own `src` folder and replace the files when asked.
3. Rebuild (Visual Studio: Build > Rebuild Solution) and start it again.
4. In the browser press Ctrl + F5 once, then click **Help** on the left.

There is no database script to run.

## A new edition of a manual

Replace the PDF in `src/Vaikunth.UI/Manuals` (same file name), set its page count in
`src/Vaikunth.UI/Controllers/HelpController.cs`, and rebuild.
