# ErgoPets

Little companions for big spreadsheets. Free, open-source pixel pets that live in Microsoft Excel: they nap when you stop, wake when you type and wear tiny hats. Add your own to the zoo. Never reads your data.

> **Try it:** live at [ergopets.app](https://ergopets.app) — free and open source for Excel on Windows, Mac and the web.

## Meet the cast
| Pet | Animal |
|---|---|
| Swifty Rick | red swift (the Ergoswift mascot) |
| Miso | cat |
| Biscuit | dog |
| Capy | capybara |
| Pickle | frog |

## What it does (first version)
- **Pet yard:** a side pane in Excel (Windows, Mac and web) where your pets live.
- **Reactions:** pets nap when you're idle, wake when you edit, and now and then peek at the cell you selected. Only event signals are used; cell values are never read, stored or sent.
- **Play:** pet, treat, throw the ball, nap, or pick a pet up and carry it. Now and then something surprising happens.
- **Pop out:** pets can move to their own window or float on top of your other work.
- **Focus:** a timer with a small badge. The light dims and the pets work quietly beside you.
- **Lofi and rain:** made in the pane, nothing downloaded. Always muted until you press play.
- **Breaks:** an optional stretch nudge from a pet. Off until you switch it on.
- **Pet mail:** send a pet to a friend with a note, by link.
- **Weather:** the yard matches your weather and time of day. Pick your city or leave it to your time zone.
- **Premium, later:** making your own pet, breathing, more modes and more sounds. They show with a small lock; none of their code is in this version.
- **Wardrobe:** six small accessories that are free or earned, never bought.
- **The zoo:** add your own pet by pull request.

## Repository layout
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

## Try it in Excel (desktop)
Needs Node.js 18+ and Excel on Windows or Mac.
```
npm install      # first time only
npm start        # HTTPS dev server + opens Excel with ErgoPets sideloaded
npm stop         # when you're done: unloads the add-in and stops the server
```
The first `npm start` installs a trusted localhost certificate; say Yes when asked. In Excel, open **Home > Pet yard**.
For Excel on the web: `npm run start:web -- --document "<link to a workbook in OneDrive/SharePoint>"`.

## Develop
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
