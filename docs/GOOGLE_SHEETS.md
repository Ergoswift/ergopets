# ErgoPets for Google Sheets

ErgoPets runs in Google Sheets as a sidebar that embeds the hosted pane (`https://ergopets.app/addin/pane/sheets.html`) and bridges two lightweight spreadsheet signals — **an edit happened** and **the selection moved** — without ever reading cell values or writing to the sheet.

The same Apps Script code in `sheets/` supports two deployments:

1. **Demo workbook** (`dist-sheets/demo/`): a container-bound Google Sheet you can share from `ergopets.app` via a `/copy` link so anyone can try ErgoPets immediately in Google Sheets.
2. **Google Workspace Marketplace Editor Add-on** (`dist-sheets/addon/`): the publishable add-on using `ui.createAddonMenu()`, the clean Marketplace edition (`?ch=store`), and zero cell-writing helpers.

## How it works (and privacy)

- `sheets/Code.gs` carries `@OnlyCurrentDoc` and `sheets/appsscript.json` restricts OAuth scopes to `spreadsheets.currentonly` and `script.container.ui`.
- Simple triggers `onEdit(e)` and `onSelectionChange(e)` write only a millisecond timestamp (`Date.now()`) to `CacheService.getUserCache()` (120-second TTL). They never access `e.value`, `e.oldValue`, `e.range`, or sheet contents.
- `sheets/Sidebar.html` loads `https://ergopets.app/addin/pane/sheets.html` in an iframe (no `office.js` is loaded), polls `pollSignal()` adaptively (1.5 s while active, 3.5 s while idle, paused while the tab is hidden), and forwards only `{ source: 'ergopets-sheets', type: 'edit' | 'select' }` via `postMessage`.
- Pop-out works in Google Sheets too: **Their own window** opens a connected pop-up that keeps receiving live edit and selection signals, and **In my browser** opens a full tab where Chrome/Edge **Float on top** (Document Picture-in-Picture) works.

## Build the Apps Script packages

```bash
npm run build:site     # builds dist-site/ including /addin/pane/sheets.html
npm run build:sheets   # builds dist-sheets/demo/ and dist-sheets/addon/
```

Make sure `dist-site/` is deployed to `ergopets.app` first so `https://ergopets.app/addin/pane/sheets.html` is live.

## Create the linkable demo workbook (2 minutes)

1. Create a new Google Sheet (e.g. name it **ErgoPets Demo**).
2. Open **Extensions → Apps Script**.
3. In **Project Settings** (gear icon), enable **Show "appsscript.json" manifest file in editor**.
4. Copy the four files from `dist-sheets/demo/` (or directly from `sheets/`):
   - Replace `appsscript.json` with `dist-sheets/demo/appsscript.json`.
   - Replace `Code.gs` with `dist-sheets/demo/Code.gs`.
   - Click **+** → **HTML**, name it `Sidebar`, and paste `dist-sheets/demo/Sidebar.html`.
   - Click **+** → **Script**, name it `DemoSetup`, and paste `dist-sheets/demo/DemoSetup.gs`.
5. Save the project, select `setupDemoSheet` in the function dropdown, and click **Run** once (authorize when prompted). This populates the **Try ErgoPets** playground sheet.
6. Optional: delete `DemoSetup.gs` after running it so visitors inspecting the script see only the ~70-line read-nothing `Code.gs`.
7. Reload the spreadsheet, click **ErgoPets → Open Pet yard**, and verify the pets react when you click and edit cells.
8. Click **Share → General access → Anyone with the link (Viewer)**.
9. Build the website link by changing the end of the sheet URL from `/edit...` to `/copy`:
   ```
   https://docs.google.com/spreadsheets/d/<YOUR_SPREADSHEET_ID>/copy
   ```
10. Paste that `/copy` URL into `SHEETS_DEMO_URL` at the top of `site/site.js` (and optionally update the button text in `site/index.html`) and redeploy `ergopets.app`.

### Tip: pushing with `clasp`

If you use Google's [`@google/clasp`](https://github.com/google/clasp) CLI, you can push `dist-sheets/demo/` or `dist-sheets/addon/` directly without copy-pasting:

```bash
npm run build:sheets
cd dist-sheets/demo
clasp login
clasp clone <SCRIPT_ID>   # only copy .clasp.json, keep built files
clasp push
```

## Publishing to Google Workspace Marketplace later

When you are ready to sell or distribute ErgoPets as an official Google Sheets Editor Add-on:

1. Build `dist-sheets/addon/` via `npm run build:sheets` (this sets `ADDON_MODE = true` for `ui.createAddonMenu()`, points the sidebar to `https://ergopets.app/addin/pane/sheets.html?ch=store`, and omits `DemoSetup.gs`).
2. Attach a standard Google Cloud Project to the Apps Script project, configure the OAuth consent screen with the two scopes in `sheets/appsscript.json` (`spreadsheets.currentonly` and `script.container.ui`), and link it in the **Google Workspace Marketplace SDK**.
3. Because `Sidebar.html` loads the hosted pane from `https://ergopets.app/addin/pane/sheets.html?ch=store`, bug fixes, new pets, and future Premium features deployed to `ergopets.app` roll out immediately without waiting for a new Apps Script deployment.
