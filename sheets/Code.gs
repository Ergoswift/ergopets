/**
 * ErgoPets for Google Sheets.
 *
 * UI-only sidebar: requests only `script.container.ui` and never accesses
 * your spreadsheet, cells, selection, formulas, or sheet metadata.
 */

var PANE_URL = 'https://ergopets.app/addin/pane/sheets.html';
var PANE_ORIGIN = 'https://ergopets.app';
var ADDON_MODE = false;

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
  var tpl = HtmlService.createTemplateFromFile('Sidebar');
  tpl.paneUrl = PANE_URL;
  tpl.paneOrigin = PANE_ORIGIN;
  var html = tpl.evaluate().setTitle('ErgoPets');
  SpreadsheetApp.getUi().showSidebar(html);
}
