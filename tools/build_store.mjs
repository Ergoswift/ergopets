// The Microsoft Marketplace manifest.
//   node tools/build_store.mjs   ->  store/manifest.xml (upload this file in Partner Center)
// Made from manifest.template.xml with the live address, plus:
//  - its own add-in Id, so a Marketplace install never collides with one from ergopets.app;
//  - ?ch=store in the pane's address: the Store edition (see src/pane/channel.js);
//  - ExcelApi 1.9, which the edit and selection signals need, so it isn't offered where they can't work;
//  - words that lead with what it does: focus sessions, breaks and sounds.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const STORE_ID = '345aa18a-a28b-4a43-af48-e47b2178f131'; // never change after the first submission
export const STORE_VERSION = '1.0.0.0';
const BASE = 'https://ergopets.app/addin';
const SUPPORT = 'https://ergoswift.tools/support/';

const CHANGES = [
  [/<Id>[^<]+<\/Id>/, `<Id>${STORE_ID}</Id>`],
  [/<Version>[^<]+<\/Version>/, `<Version>${STORE_VERSION}</Version>`],
  [/(<Description DefaultValue=")[^"]+/, '$1Focus timer, break reminders and calm background sounds in an Excel side pane, with animated pets that respond as you work. Never reads or changes your cells.'],
  [/(<SupportUrl DefaultValue=")[^"]+/, `$1${SUPPORT}`],
  [/(<Set Name="ExcelApi" MinVersion=")[^"]+/, '$11.9'],
  [/(id="GetStarted.LearnMoreUrl" DefaultValue=")[^"]+/, '$1https://ergopets.app/'],
  [/(id="GetStarted.Title" DefaultValue=")[^"]+/, '$1ErgoPets is ready'],
  [/(id="GetStarted.Description" DefaultValue=")[^"]+/, '$1Go to Home, then Focus & pets, to start a focus session, set break reminders or play calm sounds.'],
  [/(id="Button.Label" DefaultValue=")[^"]+/, '$1Focus & pets'],
  [/(id="Button.Tooltip" DefaultValue=")[^"]+/, '$1Open the focus timer, break reminders, calm sounds and your pets.'],
];

export function storeManifest() {
  let xml = fs.readFileSync(path.join(ROOT, 'manifest.template.xml'), 'utf8').replaceAll('{{BASE}}', BASE);
  for (const [find, put] of CHANGES) {
    if (!find.test(xml)) throw new Error(`Not in the template: ${find}`);
    xml = xml.replace(find, put.replace(/&(?!amp;)/g, '&amp;'));
  }
  const panes = xml.split('/pane/taskpane.html"').length - 1;
  if (panes !== 2) throw new Error(`Expected 2 pane addresses, found ${panes}`);
  return xml.replaceAll('/pane/taskpane.html"', '/pane/taskpane.html?ch=store"').replace(/<!-- ErgoPets add-in manifest\.[^>]*-->/, '<!-- ErgoPets for Microsoft Marketplace. Made by tools/build_store.mjs: change that, not this. -->');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = path.join(ROOT, 'store', 'manifest.xml');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, storeManifest());
  console.log(`Wrote ${file}`);
}
