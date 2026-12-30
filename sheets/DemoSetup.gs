/**
 * One-time helper for building the linkable ErgoPets Google Sheets demo workbook.
 *
 * Run setupDemoSheet() once from the Apps Script editor on a fresh Google Sheet,
 * then share the spreadsheet as "Anyone with the link: Viewer" and link to:
 *   https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/copy
 *
 * Not included in the Google Workspace Marketplace add-on build (tools/build_sheets.mjs).
 *
 * @OnlyCurrentDoc
 */

function setupDemoSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheets()[0];
  sheet.setName('Try ErgoPets');
  sheet.clear();
  sheet.setHiddenGridlines(false);

  // Column widths
  var widths = [28, 170, 120, 120, 120, 260];
  for (var i = 0; i < widths.length; i++) {
    sheet.setColumnWidth(i + 1, widths[i]);
  }

  // Title banner
  sheet.getRange('B2:F2').merge()
    .setValue('ErgoPets · Google Sheets Demo')
    .setFontFamily('Nunito')
    .setFontSize(20)
    .setFontWeight('bold')
    .setFontColor('#2B1B1E')
    .setBackground('#BFE3FF')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(2, 46);

  sheet.getRange('B3:F3').merge()
    .setValue('Little pixel companions for big spreadsheets — never reads your cell values.')
    .setFontSize(11)
    .setFontColor('#2B1B1E')
    .setBackground('#E8F5FF')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(3, 28);

  // Quick-start instructions
  var steps = [
    ['1. Open the yard', 'Click  ErgoPets → Open Pet yard  in the menu bar above (allow access once — it only applies to your copy).'],
    ['2. Watch them react', 'Click around the cells below and a pet will peek over. Type a number to wake them up!'],
    ['3. Play & focus', 'Click a pet to pat it, press and hold to pick it up, or click the leaf button for balls, treats, focus timer and lofi rain.'],
  ];
  for (var s = 0; s < steps.length; s++) {
    var row = 5 + s;
    sheet.getRange(row, 2).setValue(steps[s][0]).setFontWeight('bold').setBackground('#FFF8E7');
    sheet.getRange(row, 3, 1, 4).merge().setValue(steps[s][1]).setBackground('#FFF8E7').setWrap(true);
    sheet.setRowHeight(row, 28);
  }
  sheet.getRange('B5:F7').setBorder(true, true, true, true, false, true, '#E6D4A8', SpreadsheetApp.BorderStyle.SOLID);

  // Playground table
  sheet.getRange('B9:F9').merge()
    .setValue('Playground — click or edit any cell here to test pet reactions')
    .setFontWeight('bold')
    .setFontSize(12)
    .setFontColor('#2B1B1E');

  var headers = [['Day', 'Focus sessions', 'Cups of coffee', 'Stretch breaks', 'Notes (type anything!)']];
  sheet.getRange('B10:F10')
    .setValues(headers)
    .setFontWeight('bold')
    .setBackground('#2B1B1E')
    .setFontColor('#FFFFFF')
    .setHorizontalAlignment('center');
  sheet.setRowHeight(10, 30);

  var rows = [
    ['Monday', 3, 2, 2, 'Miso took a nap while I checked formulas'],
    ['Tuesday', 4, 2, 3, 'Try clicking down this column'],
    ['Wednesday', 2, 3, 2, 'Edit a number to wake a sleeping pet!'],
    ['Thursday', 4, 1, 3, 'Throw a ball from the leaf button'],
    ['Friday', 3, 2, 4, 'Happy Friday — pet Swifty!'],
  ];
  sheet.getRange('B11:F15').setValues(rows).setVerticalAlignment('middle');
  sheet.getRange('C11:E15').setHorizontalAlignment('center');
  sheet.getRange('B11:F15').setBorder(true, true, true, true, true, true, '#D9D2DF', SpreadsheetApp.BorderStyle.SOLID);
  for (var r = 11; r <= 15; r++) {
    sheet.setRowHeight(r, 28);
    if (r % 2 === 0) sheet.getRange(r, 2, 1, 5).setBackground('#FBF7FF');
  }

  sheet.getRange('B16').setValue('Total').setFontWeight('bold').setBackground('#EFE8F5');
  sheet.getRange('C16').setFormula('=SUM(C11:C15)').setFontWeight('bold').setHorizontalAlignment('center').setBackground('#EFE8F5');
  sheet.getRange('D16').setFormula('=SUM(D11:D15)').setFontWeight('bold').setHorizontalAlignment('center').setBackground('#EFE8F5');
  sheet.getRange('E16').setFormula('=SUM(E11:E15)').setFontWeight('bold').setHorizontalAlignment('center').setBackground('#EFE8F5');
  sheet.getRange('F16').setValue('Edit the numbers above — totals update live').setFontStyle('italic').setBackground('#EFE8F5');
  sheet.setRowHeight(16, 30);
  sheet.getRange('B16:F16').setBorder(true, true, true, true, true, true, '#2B1B1E', SpreadsheetApp.BorderStyle.SOLID);

  // Privacy note
  sheet.getRange('B18:F19').merge()
    .setValue('Privacy: ErgoPets only notices that you edited or moved the selection. It never reads, stores or sends cell values. You can inspect the entire Apps Script under Extensions → Apps Script.')
    .setFontSize(10)
    .setFontColor('#5A4D53')
    .setWrap(true)
    .setVerticalAlignment('middle');

  sheet.setActiveRange(sheet.getRange('C11'));
}
