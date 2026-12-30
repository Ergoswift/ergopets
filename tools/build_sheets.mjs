// Build deployable Google Apps Script packages for Google Sheets into dist-sheets/:
//   dist-sheets/demo/   - container-bound demo workbook (top-level ErgoPets menu + DemoSetup.gs)
//   dist-sheets/addon/  - Google Workspace Marketplace Editor Add-on (Extensions menu, Store edition, no cell-writing helper)
//
// Usage:
//   node tools/build_sheets.mjs [https://ergopets.app/addin]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHEETS_SRC = path.join(ROOT, 'sheets');
export const DEFAULT_BASE = 'https://ergopets.app/addin';

function renderCode(code, { paneUrl, paneOrigin, addonMode }) {
  const checks = [
    [/^var PANE_URL = '[^']+';/m, `var PANE_URL = '${paneUrl}';`],
    [/^var PANE_ORIGIN = '[^']+';/m, `var PANE_ORIGIN = '${paneOrigin}';`],
    [/^var ADDON_MODE = (?:true|false);/m, `var ADDON_MODE = ${addonMode};`],
  ];
  let out = code;
  for (const [pattern, replacement] of checks) {
    if (!pattern.test(out)) throw new Error(`Expected ${pattern} in sheets/Code.gs`);
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function buildSheets(base = DEFAULT_BASE, out = path.join(ROOT, 'dist-sheets')) {
  if (!/^https:\/\/[^\s"<>]+$/.test(base)) throw new Error('Give the HTTPS address the add-in is hosted at, e.g. https://ergopets.app/addin');
  base = base.replace(/\/+$/, '');
  const origin = new URL(base).origin;
  const code = fs.readFileSync(path.join(SHEETS_SRC, 'Code.gs'), 'utf8');
  const sidebar = fs.readFileSync(path.join(SHEETS_SRC, 'Sidebar.html'), 'utf8');
  const manifest = fs.readFileSync(path.join(SHEETS_SRC, 'appsscript.json'), 'utf8');
  const demoSetup = fs.readFileSync(path.join(SHEETS_SRC, 'DemoSetup.gs'), 'utf8');

  fs.rmSync(out, { recursive: true, force: true });

  const demoDir = path.join(out, 'demo');
  fs.mkdirSync(demoDir, { recursive: true });
  fs.writeFileSync(path.join(demoDir, 'appsscript.json'), manifest);
  fs.writeFileSync(path.join(demoDir, 'Sidebar.html'), sidebar);
  fs.writeFileSync(path.join(demoDir, 'DemoSetup.gs'), demoSetup);
  fs.writeFileSync(path.join(demoDir, 'Code.gs'), renderCode(code, {
    paneUrl: `${base}/pane/sheets.html`,
    paneOrigin: origin,
    addonMode: false,
  }));

  const addonDir = path.join(out, 'addon');
  fs.mkdirSync(addonDir, { recursive: true });
  fs.writeFileSync(path.join(addonDir, 'appsscript.json'), manifest);
  fs.writeFileSync(path.join(addonDir, 'Sidebar.html'), sidebar);
  fs.writeFileSync(path.join(addonDir, 'Code.gs'), renderCode(code, {
    paneUrl: `${base}/pane/sheets.html?ch=store`,
    paneOrigin: origin,
    addonMode: true,
  }));

  return { out, demoDir, addonDir, base };
}

const isMain = (() => {
  if (!process.argv[1]) return false;
  try {
    const a = fs.realpathSync(process.argv[1]);
    const b = fs.realpathSync(fileURLToPath(import.meta.url));
    return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
  } catch {
    return false;
  }
})();

if (isMain) {
  const base = process.argv[2] || process.env.BASE_URL || DEFAULT_BASE;
  const r = buildSheets(base);
  console.log(`Built Google Sheets demo (${r.demoDir}) and add-on (${r.addonDir}) for ${r.base}`);
}
