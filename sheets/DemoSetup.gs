/**
 * One-time helper for styling the ErgoPets Google Sheets demo workbook.
 *
 * Because the published add-on uses only `script.container.ui`, temporarily
 * include `spreadsheets.currentonly` in appsscript.json when running
 * setupDemoSheet() on a blank sheet, then delete DemoSetup.gs and restore
 * appsscript.json to `script.container.ui` only.
 *
 * @OnlyCurrentDoc
 */

function setupDemoSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheets()[0];
  sheet.setName('ErgoPets Crew');
  sheet.clear();
  sheet.clearFormats();
  sheet.setHiddenGridlines(true);

  // Remove any previously created charts so re-running stays spotless
  var existingCharts = sheet.getCharts();
  for (var c = 0; c < existingCharts.length; c++) {
    sheet.removeChart(existingCharts[c]);
  }

  // Trim extra columns/rows for a crisp, app-like canvas
  var maxCols = sheet.getMaxColumns();
  if (maxCols > 10) sheet.deleteColumns(11, maxCols - 10);
  var maxRows = sheet.getMaxRows();
  if (maxRows > 32) sheet.deleteRows(33, maxRows - 32);

  // Soft lavender-cream canvas background
  sheet.getRange(1, 1, 32, 10).setBackground('#F7F4FB').setFontFamily('Nunito').setFontColor('#2B1B1E');

  // Column widths: A margin | B pet img | C name | D species | E treats | F treat bar | G weekly cost | H vibe | I margin
  var widths = [24, 78, 126, 102, 92, 130, 104, 248, 24, 24];
  for (var i = 0; i < widths.length; i++) {
    sheet.setColumnWidth(i + 1, widths[i]);
  }

  // Row heights
  sheet.setRowHeight(1, 18);
  sheet.setRowHeight(2, 42);
  sheet.setRowHeight(3, 28);
  sheet.setRowHeight(4, 16);
  sheet.setRowHeight(5, 22);
  sheet.setRowHeight(6, 36);
  sheet.setRowHeight(7, 18);
  sheet.setRowHeight(8, 30);
  sheet.setRowHeight(9, 34);
  for (var pr = 10; pr <= 14; pr++) sheet.setRowHeight(pr, 64);
  sheet.setRowHeight(15, 36);
  sheet.setRowHeight(16, 18);
  sheet.setRowHeight(17, 24);
  sheet.setRowHeight(18, 44);
  sheet.setRowHeight(19, 16);
  sheet.setRowHeight(20, 26);

  var PET_BASE = 'https://ergopets.app/media/pets/';

  // ------------------------------------------------------------------ Hero banner
  sheet.getRange('B2:F3').setBackground('#BFE3FF');
  sheet.getRange('B2:B3').merge()
    .setFormula('=IMAGE("' + PET_BASE + 'swifty.png")')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');

  sheet.getRange('C2:F2').merge()
    .setValue('ErgoPets')
    .setFontSize(24)
    .setFontWeight('bold')
    .setFontColor('#2B1B1E')
    .setVerticalAlignment('bottom');

  sheet.getRange('C3:F3').merge()
    .setValue('Little pixel companions for big spreadsheets')
    .setFontSize(11)
    .setFontColor('#45363C')
    .setVerticalAlignment('top');

  // Right call-to-action tile
  sheet.getRange('G2:H2').merge()
    .setValue('OPEN THE PET YARD')
    .setBackground('#FFC83D')
    .setFontSize(9)
    .setFontWeight('bold')
    .setFontColor('#5C3D00')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('bottom');

  sheet.getRange('G3:H3').merge()
    .setValue('Menu bar:  ErgoPets → Open Pet yard')
    .setBackground('#FFC83D')
    .setFontSize(11)
    .setFontWeight('bold')
    .setFontColor('#2B1B1E')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('top');

  sheet.getRange('B2:H3').setBorder(true, true, true, true, false, false, '#2B1B1E', SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  sheet.getRange('G2:G3').setBorder(null, true, null, null, null, null, '#2B1B1E', SpreadsheetApp.BorderStyle.SOLID);

  // ------------------------------------------------------------------ KPI cards
  var cards = [
    ['B', 'C', 'THE CREW', '=COUNTA(C10:C14)&" pets"', '#FFFFFF', '#2B1B1E'],
    ['D', 'E', 'TREATS / WEEK', '=SUM(E10:E14)', '#FFFFFF', '#C42620'],
    ['F', 'G', 'WEEKLY TREAT BUDGET', '=SUM(G10:G14)', '#FFFFFF', '#2E7D32'],
    ['H', 'H', 'PRIVACY', 'Zero sheet access', '#E8F5E9', '#1B5E20'],
  ];
  for (var k = 0; k < cards.length; k++) {
    var cd = cards[k];
    var topRange = sheet.getRange(cd[0] + '5:' + cd[1] + '5').merge();
    var botRange = sheet.getRange(cd[0] + '6:' + cd[1] + '6').merge();
    topRange.setValue(cd[2]).setBackground(cd[4]).setFontSize(9).setFontWeight('bold')
      .setFontColor('#6B5F66').setHorizontalAlignment('center').setVerticalAlignment('bottom');
    if (cd[3].charAt(0) === '=') {
      botRange.setFormula(cd[3]);
    } else {
      botRange.setValue(cd[3]);
    }
    botRange.setBackground(cd[4]).setFontSize(16).setFontWeight('bold')
      .setFontColor(cd[5]).setHorizontalAlignment('center').setVerticalAlignment('middle');
    if (cd[2] === 'WEEKLY TREAT BUDGET') botRange.setNumberFormat('$#,##0.00');
    sheet.getRange(cd[0] + '5:' + cd[1] + '6')
      .setBorder(true, true, true, true, false, false, '#D9D0E3', SpreadsheetApp.BorderStyle.SOLID);
  }

  // ------------------------------------------------------------------ Crew Roster & Treat Ledger
  sheet.getRange('B8:H8').merge()
    .setValue('Meet the Crew & Weekly Treat Budget')
    .setFontSize(13)
    .setFontWeight('bold')
    .setFontColor('#2B1B1E')
    .setVerticalAlignment('bottom');

  var headers = [['Pet', 'Name', 'Species', 'Treats / wk', 'Appetite', 'Cost ($0.50)', 'Personality & Vibe']];
  sheet.getRange('B9:H9')
    .setValues(headers)
    .setBackground('#2B1B1E')
    .setFontColor('#FFFFFF')
    .setFontSize(10)
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
  sheet.getRange('C9').setHorizontalAlignment('left');
  sheet.getRange('H9').setHorizontalAlignment('left');

  var crew = [
    ['swifty.png', 'Swifty Rick', 'Red Swift', 8, '#C42620', 'Ergoswift mascot. Loves flying laps around the yard.'],
    ['miso.png', 'Miso', 'Cat', 10, '#E89B4C', 'Climbs walls and naps on top of your buttons.'],
    ['biscuit.png', 'Biscuit', 'Dog', 14, '#D4943A', 'Will drop absolutely everything for a red ball.'],
    ['capy.png', 'Capy', 'Capybara', 7, '#8D6E63', 'Completely unbothered. Professional lounger.'],
    ['frog.png', 'Pickle', 'Frog', 5, '#62B84A', 'Tiny ribbits. Surprisingly big opinions.'],
  ];

  for (var idx = 0; idx < crew.length; idx++) {
    var rowNum = 10 + idx;
    var pet = crew[idx];
    var bg = idx % 2 === 0 ? '#FFFFFF' : '#FAF7FF';
    sheet.getRange(rowNum, 2, 1, 7).setBackground(bg).setVerticalAlignment('middle');

    sheet.getRange(rowNum, 2)
      .setFormula('=IMAGE("' + PET_BASE + pet[0] + '")')
      .setHorizontalAlignment('center');
    sheet.getRange(rowNum, 3)
      .setValue(pet[1]).setFontSize(12).setFontWeight('bold');
    sheet.getRange(rowNum, 4)
      .setValue(pet[2]).setFontSize(10).setFontColor('#6B5F66').setHorizontalAlignment('center');
    sheet.getRange(rowNum, 5)
      .setValue(pet[3]).setFontSize(12).setFontWeight('bold').setHorizontalAlignment('center');
    sheet.getRange(rowNum, 6)
      .setFormula('=SPARKLINE(E' + rowNum + ',{"charttype","bar";"max",MAX($E$10:$E$14);"color1","' + pet[4] + '"})');
    sheet.getRange(rowNum, 7)
      .setFormula('=E' + rowNum + '*0.5')
      .setNumberFormat('$#,##0.00').setFontSize(11).setHorizontalAlignment('center');
    sheet.getRange(rowNum, 8)
      .setValue(pet[5]).setFontSize(10).setFontColor('#45363C').setWrap(true);
  }

  sheet.getRange('B10:H14').setBorder(false, true, false, true, false, true, '#E5DFEE', SpreadsheetApp.BorderStyle.SOLID);

  // Totals row
  sheet.getRange('B15:H15').setBackground('#EDE7F6').setVerticalAlignment('middle').setFontWeight('bold');
  sheet.getRange('B15').setValue('★').setHorizontalAlignment('center').setFontColor('#C42620').setFontSize(14);
  sheet.getRange('C15:D15').merge().setValue('Weekly Total').setFontSize(11);
  sheet.getRange('E15').setFormula('=SUM(E10:E14)').setHorizontalAlignment('center').setFontSize(12);
  sheet.getRange('F15').setValue('Try editing col E!').setFontSize(9).setFontStyle('italic').setFontColor('#6B5F66').setHorizontalAlignment('center');
  sheet.getRange('G15').setFormula('=SUM(G10:G14)').setNumberFormat('$#,##0.00').setHorizontalAlignment('center').setFontSize(12);
  sheet.getRange('H15').setValue('All 5 pets can visit your yard at once (up to 4 at a time)').setFontSize(9).setFontColor('#5A4D53');
  sheet.getRange('B15:H15').setBorder(true, true, true, true, false, false, '#2B1B1E', SpreadsheetApp.BorderStyle.SOLID);

  // ------------------------------------------------------------------ Things to try in the sidebar
  var tips = [
    ['B', 'C', 'PAT & CARRY', 'Click a pet to pat it, or press and hold to lift it up.'],
    ['D', 'E', 'BALL & TREATS', 'Tap the green leaf button at the bottom right of the yard.'],
    ['F', 'G', 'FOCUS & LOFI', 'Start a focus timer or play cosy lofi & live-weather rain.'],
    ['H', 'H', 'HATS & PET MAIL', 'Open PetPhone for outfits, pop-out windows & Pet mail.'],
  ];
  for (var t = 0; t < tips.length; t++) {
    var tp = tips[t];
    sheet.getRange(tp[0] + '17:' + tp[1] + '17').merge()
      .setValue(tp[2])
      .setBackground('#FFF6DC')
      .setFontSize(9)
      .setFontWeight('bold')
      .setFontColor('#7A4B00')
      .setHorizontalAlignment('center')
      .setVerticalAlignment('bottom');
    sheet.getRange(tp[0] + '18:' + tp[1] + '18').merge()
      .setValue(tp[3])
      .setBackground('#FFF6DC')
      .setFontSize(10)
      .setFontColor('#2B1B1E')
      .setHorizontalAlignment('center')
      .setVerticalAlignment('top')
      .setWrap(true);
    sheet.getRange(tp[0] + '17:' + tp[1] + '18')
      .setBorder(true, true, true, true, false, false, '#E6D096', SpreadsheetApp.BorderStyle.SOLID);
  }

  // ------------------------------------------------------------------ Embedded Bar Chart
  var chart = sheet.newChart()
    .setChartType(Charts.ChartType.BAR)
    .addRange(sheet.getRange('C9:C14'))
    .addRange(sheet.getRange('E9:E14'))
    .setPosition(20, 2, 0, 6)
    .setOption('title', 'Weekly Treats by Pet')
    .setOption('titleTextStyle', { color: '#2B1B1E', fontName: 'Nunito', fontSize: 13, bold: true })
    .setOption('legend', { position: 'none' })
    .setOption('colors', ['#C42620'])
    .setOption('backgroundColor', '#FFFFFF')
    .setOption('chartArea', { left: 110, top: 44, width: '74%', height: '68%' })
    .setOption('hAxis', { minValue: 0, gridlines: { color: '#EFEBF5' }, textStyle: { color: '#5A4D53', fontName: 'Nunito' } })
    .setOption('vAxis', { textStyle: { color: '#2B1B1E', fontName: 'Nunito', bold: true } })
    .setOption('width', 880)
    .setOption('height', 240)
    .build();
  sheet.insertChart(chart);

  sheet.setActiveRange(sheet.getRange('E10'));
}
