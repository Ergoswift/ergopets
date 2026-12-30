// Unit tests for Google Sheets host adapter, Apps Script triggers/privacy, and build outputs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { connectSheets, isAllowedSheetsOrigin, SHEETS_SOURCE, PANE_SOURCE } from '../../src/pane/sheets-adapter.js';
import { build } from '../../tools/build.mjs';
import { buildSheets } from '../../tools/build_sheets.mjs';

const ROOT = path.join(import.meta.dirname, '..', '..');

function runGas(codePath) {
  const store = new Map();
  const cache = {
    put(k, v) { store.set(k, String(v)); },
    get(k) { return store.has(k) ? store.get(k) : null; },
    getAll(keys) {
      const out = {};
      for (const k of keys) if (store.has(k)) out[k] = store.get(k);
      return out;
    },
  };
  const menus = [];
  const sidebars = [];
  const mkMenu = (kind, name) => {
    const items = [];
    const m = {
      addItem(label, fn) { items.push([label, fn]); return m; },
      addToUi() { menus.push({ kind, name, items }); },
    };
    return m;
  };
  const sandbox = {
    Date,
    Number,
    String,
    ScriptApp: { AuthMode: { NONE: 'NONE', LIMITED: 'LIMITED', FULL: 'FULL' } },
    CacheService: { getUserCache: () => cache, getDocumentCache: () => cache },
    HtmlService: {
      createTemplateFromFile(name) {
        const tpl = {
          name,
          evaluate() {
            return {
              tpl,
              setTitle(t) { this.title = t; return this; },
            };
          },
        };
        return tpl;
      },
    },
    SpreadsheetApp: {
      getUi: () => ({
        createMenu: (name) => mkMenu('custom', name),
        createAddonMenu: () => mkMenu('addon', null),
        showSidebar: (html) => sidebars.push(html),
      }),
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(codePath, 'utf8'), sandbox);
  return { sandbox, menus, sidebars, store };
}

test('isAllowedSheetsOrigin allows Apps Script and same-origin, rejects others', () => {
  assert.equal(isAllowedSheetsOrigin('https://n-abc123-0lu-script.googleusercontent.com', 'https://ergopets.app'), true);
  assert.equal(isAllowedSheetsOrigin('https://script.google.com', 'https://ergopets.app'), true);
  assert.equal(isAllowedSheetsOrigin('https://ergopets.app', 'https://ergopets.app'), true);
  assert.equal(isAllowedSheetsOrigin('http://n-abc-script.googleusercontent.com', 'https://ergopets.app'), false);
  assert.equal(isAllowedSheetsOrigin('https://googleusercontent.com.evil.test', 'https://ergopets.app'), false);
  assert.equal(isAllowedSheetsOrigin('https://evil.test', 'https://ergopets.app'), false);
  assert.equal(isAllowedSheetsOrigin('', 'https://ergopets.app'), false);
});

test('connectSheets falls back to browser mode when not in a parent iframe', async () => {
  const win = { location: { origin: 'https://ergopets.app' } };
  win.parent = win;
  assert.deepEqual(await connectSheets({ win }), { mode: 'browser' });
});

test('connectSheets handshakes with Apps Script parent, ignores foreign origins, and forwards signals', async () => {
  const listeners = [];
  const posted = [];
  const parent = { postMessage: (data, target) => posted.push({ data, target }) };
  const win = {
    parent,
    location: { origin: 'https://ergopets.app' },
    addEventListener: (evt, fn) => { if (evt === 'message') listeners.push(fn); },
  };
  let edits = 0, selects = 0;
  const pending = connectSheets({ onEdit: () => { edits += 1; }, onSelect: () => { selects += 1; }, timeoutMs: 500, win });
  assert.deepEqual(posted, [{ data: { source: PANE_SOURCE, type: 'ready' }, target: '*' }]);

  const send = (e) => listeners.forEach((fn) => fn(e));
  // Ignored: wrong origin and wrong source
  send({ source: parent, origin: 'https://evil.test', data: { source: SHEETS_SOURCE, type: 'edit' } });
  send({ source: {}, origin: 'https://n-1-script.googleusercontent.com', data: { source: SHEETS_SOURCE, type: 'edit' } });
  assert.equal(edits, 0);

  send({ source: parent, origin: 'https://n-1-script.googleusercontent.com', data: { source: SHEETS_SOURCE, type: 'hello' } });
  assert.deepEqual(await pending, { mode: 'sheets' });

  send({ source: parent, origin: 'https://n-1-script.googleusercontent.com', data: { source: SHEETS_SOURCE, type: 'select' } });
  send({ source: parent, origin: 'https://n-1-script.googleusercontent.com', data: { source: SHEETS_SOURCE, type: 'edit' } });
  assert.equal(selects, 1);
  assert.equal(edits, 1);
});

test('connectSheets degrades cleanly when parent does not reply', async () => {
  const win = {
    parent: { postMessage() {} },
    location: { origin: 'https://ergopets.app' },
    addEventListener() {},
  };
  assert.deepEqual(await connectSheets({ timeoutMs: 25, win }), { mode: 'sheets-no-events' });
});

test('Code.gs records edit and selection timestamps without ever touching cell data', () => {
  const { sandbox, menus, sidebars } = runGas(path.join(ROOT, 'sheets', 'Code.gs'));
  sandbox.onInstall({ authMode: 'LIMITED' });
  assert.deepEqual(menus, [{ kind: 'custom', name: 'ErgoPets', items: [['Open Pet yard', 'openPetYard']] }]);

  sandbox.openPetYard();
  assert.equal(sidebars.length, 1);
  assert.equal(sidebars[0].title, 'ErgoPets');
  assert.equal(sidebars[0].tpl.paneUrl, 'https://ergopets.app/addin/pane/sheets.html');
  assert.equal(sidebars[0].tpl.paneOrigin, 'https://ergopets.app');

  // Guard traps ensure the triggers never read cell values, ranges or workbook data.
  const forbid = (name) => ({ get() { throw new Error(`Trigger must not access ${name}`); } });
  const trapEvent = (authMode) => Object.defineProperties({ authMode }, {
    value: forbid('e.value'),
    oldValue: forbid('e.oldValue'),
    range: forbid('e.range'),
    source: forbid('e.source'),
  });

  // AuthMode.NONE is ignored.
  sandbox.onEdit(trapEvent('NONE'));
  sandbox.onSelectionChange(trapEvent('NONE'));
  assert.deepEqual({ ...sandbox.pollSignal() }, { e: 0, s: 0, ok: true });

  sandbox.onSelectionChange(trapEvent('LIMITED'));
  const afterSelect = sandbox.pollSignal();
  assert.equal(afterSelect.ok, true);
  assert.equal(afterSelect.e, 0);
  assert.ok(afterSelect.s > 0);

  sandbox.onEdit(trapEvent('LIMITED'));
  const afterEdit = sandbox.pollSignal();
  assert.ok(afterEdit.e > 0);
  assert.equal(afterEdit.s, afterSelect.s);
});

test('buildSheets builds demo and Marketplace add-on packages with minimal scopes', () => {
  assert.throws(() => buildSheets('http://example.test', fs.mkdtempSync(path.join(os.tmpdir(), 'ep-sh-'))));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ep-sheets-'));
  const { demoDir, addonDir } = buildSheets('https://ergopets.app/addin', out);

  // Demo package has DemoSetup.gs and top-level ErgoPets menu
  assert.ok(fs.existsSync(path.join(demoDir, 'DemoSetup.gs')));
  const demoGas = runGas(path.join(demoDir, 'Code.gs'));
  demoGas.sandbox.onOpen({ authMode: 'LIMITED' });
  assert.equal(demoGas.menus[0].kind, 'custom');
  demoGas.sandbox.openPetYard();
  assert.equal(demoGas.sidebars[0].tpl.paneUrl, 'https://ergopets.app/addin/pane/sheets.html');

  // Marketplace add-on omits DemoSetup.gs, uses createAddonMenu() and Store edition (?ch=store)
  assert.ok(!fs.existsSync(path.join(addonDir, 'DemoSetup.gs')));
  const addonGas = runGas(path.join(addonDir, 'Code.gs'));
  addonGas.sandbox.onOpen({ authMode: 'LIMITED' });
  assert.equal(addonGas.menus[0].kind, 'addon');
  addonGas.sandbox.openPetYard();
  assert.equal(addonGas.sidebars[0].tpl.paneUrl, 'https://ergopets.app/addin/pane/sheets.html?ch=store');

  // Manifest keeps minimal OAuth scopes only
  const manifest = JSON.parse(fs.readFileSync(path.join(addonDir, 'appsscript.json'), 'utf8'));
  assert.deepEqual(manifest.oauthScopes, [
    'https://www.googleapis.com/auth/spreadsheets.currentonly',
    'https://www.googleapis.com/auth/script.container.ui',
  ]);
  assert.match(fs.readFileSync(path.join(addonDir, 'Code.gs'), 'utf8'), /@OnlyCurrentDoc/);
});

test('build emits sheets.html and badge-sheets.html without Office.js', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ep-dist-'));
  build('https://ergopets.app/addin', out);
  const sheets = fs.readFileSync(path.join(out, 'pane', 'sheets.html'), 'utf8');
  const badge = fs.readFileSync(path.join(out, 'pane', 'badge-sheets.html'), 'utf8');
  assert.match(sheets, /<html lang="en" data-host="sheets">/);
  assert.doesNotMatch(sheets, /office\.js/);
  assert.doesNotMatch(badge, /office\.js/);
});
