const CFG = {
  SHEET: 'תצפיות',
  RATE: 6.8,           // ₪ לשעה (נגזר מהטבלה שלך)
  PAID_FROM: '08:00',  // הנחה - לאמת מול השילוט
  PAID_TO: '19:00',    // ראשון עד חמישי
  PAID_TO_FRI: '14:00', // שישי; שבת חינם
  FINE: 100,
  AREAS: ['שדרות בן גוריון (סורוקה)', "סמוך לשער 90 (שכונה ו')"]
};
const HEADERS = ['אזור חנייה','תאריך','שעה הגעה','שעה עזיבה','שעת הפעלת פנגו','שעת כיבוי פנגו','דו"ח','שעת קבלת הדוח','קנס','מחיר פנגו מלא','תשלום פנגו בפועל','עלויות','חיסכון','מזהה'];

// להריץ פעם אחת מהעורך
function setup() {
  const ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone('Asia/Jerusalem');
  const sh = ss.getSheetByName(CFG.SHEET) || ss.insertSheet(CFG.SHEET);
  sh.setRightToLeft(true);
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.getRange('B2:B').setNumberFormat('dd/MM/yyyy');
  ['C2:F', 'H2:H'].forEach(a => sh.getRange(a).setNumberFormat('HH:mm'));
  sh.getRange('I2:M').setNumberFormat('0.00');
}

function doGet() {
  const t = HtmlService.createTemplateFromFile('Index');
  t.areas = CFG.AREAS;
  return t.evaluate().setTitle('תצפית חנייה')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function mins(s) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(s || '');
  if (!m) throw new Error('שעה חסרה או לא תקינה');
  return +m[1] * 60 + +m[2];
}

function price(from, to, day) {
  if (day === 6) return 0; // שבת
  const end = mins(day === 5 ? CFG.PAID_TO_FRI : CFG.PAID_TO);
  const paid = Math.min(to, end) - Math.max(from, mins(CFG.PAID_FROM));
  return Math.max(0, paid) * CFG.RATE / 60;
}

function submit(d) {
  if (CFG.AREAS.indexOf(d.area) < 0) throw new Error('בחרו אזור');
  const p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d.date || '');
  if (!p) throw new Error('תאריך חסר');
  const date = new Date(+p[1], p[2] - 1, +p[3]);
  if (date > new Date()) throw new Error('התאריך בעתיד');
  const a = mins(d.arrive), l = mins(d.leave);
  if (l <= a) throw new Error('שעת העזיבה צריכה להיות אחרי ההגעה');
  let on = 'לא הופעל', off = 'לא הופעל', paid = 0;
  if (d.pango) {
    const s = mins(d.on), e = mins(d.off);
    if (e <= s) throw new Error('כיבוי פנגו צריך להיות אחרי ההפעלה');
    on = s / 1440; off = e / 1440; paid = price(s, e, date.getDay());
  }
  const ticket = d.ticket ? mins(d.ticketTime) / 1440 : 'ל.ר';
  const fine = d.ticket ? CFG.FINE : 0;
  const full = price(a, l, date.getDay()), cost = paid + fine;

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(CFG.SHEET);
    const id = String(d.id).slice(0, 40).replace(/[^\w-]/g, '');
    // מניעת כפילות בשליחה חוזרת
    if (sh.getRange('N:N').createTextFinder(id).matchEntireCell(true).findNext()) return { saved: full - cost };
    sh.appendRow([d.area, date, a / 1440, l / 1440, on, off, d.ticket ? 'כן' : 'לא', ticket, fine, full, paid, cost, full - cost, id]);
  } finally {
    lock.releaseLock();
  }
  return { saved: full - cost };
}
