# ErgoPets for Google Sheets

## Marketplace draft

**Name** ErgoPets

**Short description** Pixel pets, focus timer and calm lofi & rain sounds right beside your Google Sheet — zero access to your spreadsheet data.

**Description**

Open Extensions > ErgoPets > Focus & pets in Google Sheets to meet your companions. Start a 25-minute focus session, play calm lofi or rain sounds, pat your pets, throw a ball or dress them in tiny hats while you work.

ErgoPets is a UI-only sidebar: it does not request spreadsheet permissions and cannot read or modify your cells, formulas, selection or sheet names.

**Category** Office Applications

**Support** daniel@ergoswift.tools

## OAuth scope explanation

- `https://www.googleapis.com/auth/script.container.ui` — lets ErgoPets display its HTML sidebar and embedded pet yard. No spreadsheet data scopes are requested.

## Before submission

1. Configure External OAuth in testing with only the `script.container.ui` scope. Link the standalone Apps Script project to the ErgoPets Cloud project using its project number. Keep the demo separate.
2. Run `npm run build:sheets` and use only `dist-sheets/addon`. Test as an Editor add-on in a blank spreadsheet with no bound script. Authorize (confirm only the sidebar UI permission is requested) and open **Extensions → ErgoPets → Focus & pets**.
3. Verify the focus timer, lofi/rain sounds, pets, weather card, and pop-out windows work with no console errors.
4. Save an Apps Script version. Configure the Marketplace SDK as a Sheets Editor add-on using the script ID and version. Choose public visibility for distribution outside the organization.
5. Use `src/assets/icons/icon-32.png` and `icon-128.png`. Supply a 220 by 140 card banner and a 1280 by 800 screenshot of the actual Sheets integration. Verify the homepage, privacy, terms and support pages before submission.

[Google listing requirements](https://developers.google.com/workspace/marketplace/create-listing)

Use [the animated Marketplace card](../store/ErgoPets.gif) for the 220 by 140 banner. Rebuild with PowerShell 7 on Windows using `tools/marketplace.ps1`. Verify animation in the Marketplace preview before submitting.
