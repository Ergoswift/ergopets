# ErgoPets for Google Sheets

ErgoPets runs in Google Sheets as a UI-only sidebar that embeds the hosted pane (`https://ergopets.app/addin/pane/sheets.html`). It never interacts with your spreadsheet grid, cells, selection, or formulas.

The same Apps Script code in `sheets/` supports two deployments:

1. **Demo workbook** (`dist-sheets/demo/`): a container-bound Google Sheet you can share from `ergopets.app` via `/template/preview` or `/copy`.
2. **Google Workspace Marketplace Editor Add-on** (`dist-sheets/addon/`): the publishable add-on using `ui.createAddonMenu()` and the clean Marketplace edition (`?ch=store`).

## How it works (and privacy)

- `sheets/appsscript.json` requests **only one OAuth scope**: `https://www.googleapis.com/auth/script.container.ui` (displaying web content in a sidebar).
- No spreadsheet scope (`spreadsheets.currentonly` or `spreadsheets`) is requested, so Google's OAuth sandbox makes it impossible for the add-on to read or edit any cell, selection, formula, or sheet metadata.
- `sheets/Code.gs` only registers the menu (`onInstall`/`onOpen`) and opens `Sidebar.html` (`openPetYard`). There are no `onEdit`/`onSelectionChange` triggers, no `CacheService` usage, and no server polling.
- `sheets/Sidebar.html` loads `https://ergopets.app/addin/pane/sheets.html` in an iframe (no `office.js` is loaded) and completes a one-time `hello` handshake.
- Pop-out works in Google Sheets too: **Their own window** opens a connected pop-up, and **In my browser** opens a full tab where Chrome/Edge **Float on top** (Document Picture-in-Picture) works.

## Build the Apps Script packages

```bash
npm run build:site     # builds dist-site/ including /addin/pane/sheets.html
npm run build:sheets   # builds dist-sheets/demo/ and dist-sheets/addon/
```

Make sure `dist-site/` is deployed to `ergopets.app` first so `https://ergopets.app/addin/pane/sheets.html` is live.

## Update or create the demo workbook

1. Open your Google Sheet and go to **Extensions → Apps Script**.
2. In **Project Settings** (gear icon), enable **Show "appsscript.json" manifest file in editor**.
3. Copy the three files from `dist-sheets/demo/`:
   - `appsscript.json`
   - `Code.gs`
   - `Sidebar.html` (HTML file named `Sidebar`)
4. *(Only when setting up a brand-new blank sheet)* You can temporarily add `sheets/DemoSetup.gs` (and temporarily include `spreadsheets.currentonly`), run `setupDemoSheet()` once to format the playground layout, then delete `DemoSetup.gs` and restore `appsscript.json` to `script.container.ui` only.
5. Share as **Anyone with the link (Viewer)** and link to `/template/preview` (or `/copy`).

## Google Workspace Marketplace release

See [listing copy and release checks](SHEETS_MARKETPLACE.md).

1. Build `dist-sheets/addon/` via `npm run build:sheets` (`ADDON_MODE = true`, `ui.createAddonMenu()`, `https://ergopets.app/addin/pane/sheets.html?ch=store`, `script.container.ui` scope only).
2. Attach a standard Google Cloud Project to the Apps Script project, configure the OAuth consent screen with the single `script.container.ui` scope, and link it in the **Google Workspace Marketplace SDK**.
3. Updates deployed to `ergopets.app` roll out immediately without waiting for a new Apps Script deployment.
