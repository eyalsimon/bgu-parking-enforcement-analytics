// בונה את הלשונית "Live dashboard". להרצה חד-פעמית: buildDashboard
// הערכים הם נוסחאות חיות על לשונית "תצפיות" (קבוצת Intervention בלבד), ללא צורך בטריגר.
// דורש את Analytics.gs באותו פרויקט (משתמש ב-norm_).
const DB = {
  SHEET: 'Live dashboard',
  SRC: 'תצפיות',
  GROUP: 'Intervention',
  RATE: 6.8, // תעריף עירייה לשעה (תא G4 בדשבורד)
  C: { green: '#cfe8d5', yellow: '#fdf0b8', red: '#f3c9c9', head: '#d9d9d9', value: '#f3f3f3', section: '#f3f3f3' }
};

function colLetter_(sh, name) {
  const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(norm_);
  const i = h.indexOf(norm_(name));
  if (i < 0) throw new Error('חסרה כותרת בגיליון "' + DB.SRC + '": ' + name);
  return sh.getRange(1, i + 1).getA1Notation().replace(/\d+/g, '');
}

function buildDashboard() {
  const ss = SpreadsheetApp.getActive();
  const src = ss.getSheetByName(DB.SRC);
  const R = name => { const l = colLetter_(src, name); return "'" + DB.SRC + "'!$" + l + ':$' + l; };
  const grp = R('קבוצת מדגם'), tk = R('דו"ח'), sav = R('חיסכון'), full = R('מחיר פנגו מלא'),
        paid = R('תשלום פנגו בפועל'), cost = R('עלויות');
  const G = '"' + DB.GROUP + '"';
  const sum = r => 'SUMIFS(' + r + ',' + grp + ',' + G + ')';
  const n = 'COUNTIFS(' + grp + ',' + G + ')';
  const pct = '0.00%', ils = '₪#,##0.00';

  const perf = [
    { he: '% חיסכון מול פנגו מלא', en: 'Intervention Efficiency',
      f: '=IFERROR(' + sum(sav) + '/' + sum(full) + ',"—")', fmt: pct,
      dir: 'high', g: 0.55, y: 0.40, lg: '>=55%', ly: '40%-55%', lr: '< 40%' },
    { he: '% חניות ללא דו"ח', en: 'Successful Intervention Rate',
      f: '=IFERROR(COUNTIFS(' + grp + ',' + G + ',' + tk + ',"לא")/' + n + ',"—")', fmt: pct,
      dir: 'high', g: 0.90, y: 0.85, lg: '>=90%', ly: '85%-90%', lr: '< 85%' },
    { he: 'חיסכון חלקי עלות בפועל (מוסכם ל-Efficiency)', en: 'ROI',
      f: '=IFERROR(' + sum(sav) + '/' + sum(cost) + ',"—")', fmt: pct,
      dir: 'high', g: 1.22, y: 0.67, lg: '>=122%', ly: '67%-122%', lr: '< 67%' },
    { he: '="עלות שעת חנייה ממוצעת (עיריית "&$G$4&")"', en: 'Avg Parking cost / Hour',
      f: '=IFERROR(' + sum(cost) + '/(' + sum(full) + '/$G$4),"—")', fmt: ils,
      dir: 'low', g: 3.06, y: 4.08, lg: '<₪3.06', ly: '₪3.06–₪4.08', lr: '>₪4.08' }
  ];
  const samp = [
    { he: 'מספר התצפיות בקבוצת ההתערבות (מינימום נדרש: 15)', en: 'Sample Size (Intervention)',
      f: '=' + n, fmt: '0',
      dir: 'high', g: 30, y: 15, lg: '>=30', ly: '15–29', lr: '< 15' },
    { he: 'שעות חנייה בתשלום שלא שולמו בפנגו', en: 'Total Unpaid Car-Hours',
      f: '=(' + sum(full) + '-' + sum(paid) + ')/$G$4', fmt: '#,##0.0',
      dir: null, lg: '—', ly: '—', lr: '—' },
    { he: 'חיסכון נטו לאחר תשלום פנגו וקנסות (₪)', en: 'Total Net Savings (₪)',
      f: '=' + sum(sav), fmt: ils,
      dir: 'high', g: 0, y: 0, lg: '>=₪0', ly: '—', lr: '< ₪0' }
  ];

  const sh = ss.getSheetByName(DB.SHEET) || ss.insertSheet(DB.SHEET);
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).breakApart();
  sh.clear();
  sh.clearConditionalFormatRules();

  const rules = [];
  block_(sh, 1, 'Performance KPIs', perf, rules, false);
  block_(sh, 10, 'Sample KPIs', samp, rules, true);
  sh.setConditionalFormatRules(rules);

  sh.getRange('G3').setValue('תעריף עירייה (₪/שעה)').setFontWeight('bold');
  sh.getRange('G4').setValue(DB.RATE).setBackground(DB.C.yellow).setHorizontalAlignment('center');
  sh.getRange('A19:E19').merge()
    .setValue('כל הערכים מחושבים בזמן אמת מלשונית "' + DB.SRC + '", עבור תצפיות Intervention בלבד.')
    .setFontStyle('italic').setFontColor('#666666');
  sh.setColumnWidth(1, 110);
  sh.setColumnWidths(2, 4, 270);
  sh.setColumnWidth(7, 150);
}

function block_(sh, top, title, kpis, rules, shaded) {
  const C = DB.C, h = top + 2, last = 1 + kpis.length;
  const t = sh.getRange(top, 1, 1, 5).merge();
  t.setValue(title).setFontSize(28).setFontWeight('bold').setHorizontalAlignment('center').setVerticalAlignment('middle');
  if (shaded) t.setBackground(C.section);
  sh.setRowHeight(top, 56);

  sh.getRange(h, 1, 1, last).setBackground(C.head);
  sh.getRange(h, 2, 1, kpis.length).setFontWeight('bold').setWrap(true);
  sh.setRowHeight(h, 48);
  sh.getRange(h + 1, 2, 1, kpis.length).setFontWeight('bold').setFontSize(13);
  sh.getRange(h + 2, 1, 1, last).setBackground(C.value);
  sh.getRange(h + 3, 1, 3, last).setNumberFormat('@');
  [[h + 3, C.green], [h + 4, C.yellow], [h + 5, C.red]].forEach(p => sh.getRange(p[0], 1, 1, last).setBackground(p[1]));
  sh.getRange(h + 2, 1, 4, 1).setValues([['Value'], ['Green flag'], ['Yellow flag'], ['Red flag']]);
  sh.getRange(h, 1, 6, last).setHorizontalAlignment('center').setVerticalAlignment('middle');

  kpis.forEach((k, i) => {
    const col = 2 + i;
    sh.getRange(h, col).setValue(k.he);
    sh.getRange(h + 1, col).setValue(k.en);
    sh.getRange(h + 2, col).setFormula(k.f).setNumberFormat(k.fmt);
    sh.getRange(h + 3, col, 3, 1).setValues([[k.lg], [k.ly], [k.lr]]);
    if (!k.dir) return;
    const a = sh.getRange(h + 2, col).getA1Notation(), num = 'ISNUMBER(' + a + ')';
    const cond = k.dir === 'high'
      ? [a + '>=' + k.g, a + '>=' + k.y + ',' + a + '<' + k.g, a + '<' + k.y]
      : [a + '<' + k.g, a + '>=' + k.g + ',' + a + '<=' + k.y, a + '>' + k.y];
    [C.green, C.yellow, C.red].forEach((bg, j) => {
      rules.push(SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied('=AND(' + num + ',' + cond[j] + ')')
        .setBackground(bg).setRanges([sh.getRange(h + 2, col)]).build());
    });
  });
}
