/**
 * ErgoPets for Google Sheets.
 *
 * Privacy: only edit and selection *signals* (millisecond timestamps) are
 * written to short-lived user cache. Cell values, formulas, addresses, sheet
 * names and spreadsheet contents are never read, stored or sent.
 *
 * @OnlyCurrentDoc
 */

var PANE_URL = 'https://ergopets.app/addin/pane/sheets.html';
var PANE_ORIGIN = 'https://ergopets.app';
var ADDON_MODE = false;

var CACHE_TTL_SECONDS = 120;
var KEY_EDIT = 'ergopets_edit_at';
var KEY_SELECT = 'ergopets_select_at';

/** Runs when installed from the Google Workspace Marketplace. */
function onInstall(e) {
  onOpen(e);
}

/** Adds the ErgoPets menu when the spreadsheet opens. */
function onOpen(e) {
  var ui = SpreadsheetApp.getUi();
  if (ADDON_MODE) {
    ui.createAddonMenu()
      .addItem('Focus & pets', 'openPetYard')
      .addToUi();
    return;
  }
  ui.createMenu('ErgoPets')
    .addItem('Open Pet yard', 'openPetYard')
    .addToUi();
}

/** Opens the ErgoPets sidebar. */
function openPetYard() {
  var init = pollSignal();
  var tpl = HtmlService.createTemplateFromFile('Sidebar');
  tpl.paneUrl = PANE_URL;
  tpl.paneOrigin = PANE_ORIGIN;
  tpl.initEdit = init.e;
  tpl.initSelect = init.s;
  var html = tpl.evaluate().setTitle('ErgoPets');
  SpreadsheetApp.getUi().showSidebar(html);
}

/** Simple trigger: notices that an edit happened. Never reads cell values. */
function onEdit(e) {
  recordSignal_(e, KEY_EDIT);
}

/** Simple trigger: notices that the selection moved. Never reads cell values. */
function onSelectionChange(e) {
  recordSignal_(e, KEY_SELECT);
}

function recordSignal_(e, key) {
  try {
    if (e && e.authMode === ScriptApp.AuthMode.NONE) return;
    var cache = signalCache_();
    if (cache) cache.put(key, String(Date.now()), CACHE_TTL_SECONDS);
  } catch (err) {
    // Simple triggers fail silently so they never interrupt spreadsheet work.
  }
}

/** Called by Sidebar.html to check whether an edit or selection signal arrived. */
function pollSignal() {
  try {
    var cache = signalCache_();
    if (!cache) return { e: 0, s: 0, ok: false };
    var vals = cache.getAll([KEY_EDIT, KEY_SELECT]);
    return {
      e: Number(vals[KEY_EDIT]) || 0,
      s: Number(vals[KEY_SELECT]) || 0,
      ok: true,
    };
  } catch (err) {
    return { e: 0, s: 0, ok: false };
  }
}

function signalCache_() {
  return CacheService.getUserCache() || CacheService.getDocumentCache();
}
