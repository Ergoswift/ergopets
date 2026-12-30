<p align="center">
  <a href="https://ergopets.app/demo.html"><img src="docs/media/yard.gif" width="100%" alt="ErgoPets — Miso wanders the meadow while Swifty Rick flies by. Open the live demo."></a>
</p>

<h3 align="center">Little companions for big spreadsheets</h3>

<p align="center">Free pixel pets for Excel and Google Sheets. They wake up when you type, nap when you stop,<br>and never read the contents of your cells.</p>

<p align="center">
  <a href="https://ergopets.app/demo.html"><strong>Play in your browser</strong></a> &nbsp; · &nbsp;
  <a href="https://ergopets.app/excel.html">Excel beta</a> &nbsp; · &nbsp;
  <a href="https://ergopets.app/sheets.html">Google Sheets beta</a>
</p>

## Meet the pets

| <img src="site/media/pets/swifty.png" width="96" alt="Red swift"> | <img src="site/media/pets/miso.png" width="96" alt="Ginger cat"> | <img src="site/media/pets/biscuit.png" width="96" alt="Dog"> | <img src="site/media/pets/capy.png" width="96" alt="Capybara"> | <img src="site/media/pets/frog.png" width="96" alt="Green frog"> |
| :---: | :---: | :---: | :---: | :---: |
| **Swifty Rick** | **Miso** | **Biscuit** | **Capy** | **Pickle** |

## A little yard beside your work

<a href="https://ergopets.app/demo.html"><img align="right" width="43%" src="site/media/play.webp" alt="Animated demo of the pet yard beside a spreadsheet"></a>

**Throw a ball.** Pick up a pet, give it a treat or see who comes running. Try on a tiny hat from the wardrobe.

**Settle in.** Start a focus timer to dim the yard. Switch on rain or lo-fi sounds if you like. Everything starts muted.

**Take a break.** Turn on an occasional stretch reminder, or send a friend a pet carrying a note.

**Change the scenery.** Pick a city for local weather or let the yard follow your time zone. Pop the yard out into its own window.

<br clear="both">

### What can the pets see?

The yard reacts to events such as edits and selection changes. It never reads, stores or sends cell values. [Read the privacy policy](https://ergopets.app/privacy.html).

### Add a pet

Start with [Miso’s sprite sheet](sprites/miso/miso.png) and [pet description](sprites/miso/pet.json). The four rows show how Miso idles, walks, celebrates and sleeps. Contributions are welcome by pull request.

## For developers

### Repository layout
| Folder | What's in it |
|---|---|
| `src/engine/` | The pet engine: behaviour, movement, ball and unlocks. No Office or DOM code, so a future Windows companion can reuse it |
| `src/render/` | Draws pets and accessories from the sprite data |
| `src/pane/` | The spreadsheet side pane ("Pet yard") and the adapters for Excel and Google Sheets |
| `sheets/` | Google Sheets Apps Script shell (`Code.gs`, `Sidebar.html`, `appsscript.json`, `DemoSetup.gs`) |
| `src/assets/` | `pets.json` (generated sprite data) and icons |
| `sprites/` | Hand-placed pixel art source (`concepts/styles.py`) and exported PNG sheets |
| `tools/` | Sprite export, scenery, previews, build and a tiny local server |
| `installer/` | Windows install and uninstall scripts for testers, zipped by `npm run build:site` |
| `relay/` | Optional weather relay (Cloudflare Worker) for MET Norway data; not deployed |
| `tests/` | Engine unit tests and Playwright tests with a mocked Office.js |
| `docs/` | Sideload and uninstall guides |

### Run a local build in Excel
Needs Node.js 18+ and Excel on Windows or Mac.
```
npm install      # first time only
npm start        # HTTPS dev server + opens Excel with ErgoPets sideloaded
npm stop         # when you're done: unloads the add-in and stops the server
```
The first `npm start` installs a trusted localhost certificate; say Yes when asked. In Excel, open **Home > Pet yard**.
For Excel on the web: `npm run start:web -- --document "<link to a workbook in OneDrive/SharePoint>"`.

### Development commands
```
python3 tools/export_pets.py           # art -> src/assets/pets.json and PNG sheets
npm test                               # engine + build tests
npm run test:e2e                       # pane tests in headless Chrome (CHROME_PATH to override)
npm run serve                          # http://127.0.0.1:3000/pane/taskpane.html (demo mode)
npm run build:sheets                   # dist-sheets/demo/ and dist-sheets/addon/ for Google Sheets
node tools/build.mjs https://host/path # dist/ + manifest.xml for sideloading
```
See [docs/SIDELOAD.md](docs/SIDELOAD.md) to try it in Excel, [docs/GOOGLE_SHEETS.md](docs/GOOGLE_SHEETS.md) for Google Sheets (demo workbook & Workspace Marketplace add-on), and [docs/UNINSTALL.md](docs/UNINSTALL.md) to remove it.

## Licence
- Code: [MIT](LICENSE)
- Art: [CC BY 4.0](LICENSE-ART), credited in each pet's `pet.json`
- **Not open:** Swifty, the Ergoswift mascot, and the names ErgoPets and Ergoswift. If you publish your own version, take him out and rename it. Details are in [LICENSE-ART](LICENSE-ART).

Copyright (c) 2026 Daniel Moriarty (Ergoswift).

ErgoPets is made by [Ergoswift](https://ergoswift.tools).

## Support Daniel’s work

[![Buy me a coffee](https://img.shields.io/badge/Buy_me_a_coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/danielmoriarty)
