# Trying ErgoPets in real Excel

Excel loads add-ins from an **HTTPS** address, so the files in `dist/` must be hosted somewhere first. ErgoPets is static files only: no server code, no database.

## 1. Host the files
Options that work on free static hosting:
- **Cloudflare Pages / Workers:** connect your GitHub repo, build command `node tools/build.mjs https://<your-host>/`, output folder `dist`.
- **Netlify:** the same idea.
- **GitHub Pages:** publish `dist/` directly from your public repository.

## 2. Build for that address
```
node tools/build.mjs https://<your-host>/
```
This writes `dist/` and `dist/manifest.xml` with every URL pointing at your host.

## 3. Sideload in Excel on the web
1. Open any workbook in Excel on the web.
2. Open the add-ins menu (Home > Add-ins, or Insert > Add-ins; Microsoft moves this now and then), then **More add-ins > My add-ins > Upload my add-in**.
3. Choose `manifest.xml`. An **ErgoPets** group with a **Pet yard** button appears on the Home tab.

Since 23 Feb 2026, Marketplace add-ins can't open their pane automatically, so ErgoPets never tries. You open it with the button.

## 4. Short real-Excel checklist (about 5 minutes)
Everything else is covered by automated tests (`npm test`, `npm run test:e2e`). These checks need real Excel:
1. **Pet yard opens** from the Home tab and the pets move around.
2. **Wake on edit:** press **Nap**, then type something in any cell. The pets wake up.
3. **Peek:** click a few different cells. Within about 15 seconds a pet walks to the left edge and shows the cell address (e.g. "B7?").
4. **Undo still works:** type in a cell, then press Ctrl+Z. Your edit is undone, which shows ErgoPets doesn't write to the workbook.
5. **Sound:** click the speaker in the top bar. Lofi plays; click again and it stops.
6. **Focus:** click the round button in the top bar. The light dims and a badge appears. Set a timer, then use the arrows on the badge to put it in its own window.
7. **Pop out:** leaf > Pop out. The pets move to their own window, and come home when you close it.
8. **It remembers:** close the pane and reopen it. Your pets, outfits and settings are still there.

Note anything odd and send it back; there's no need to dig into causes.
