// ניתוח: רווח סמך Wilson לסיכוי לדוח, לפי בלוקים של שעה וחצי, בחנייה ללא פנגו.
const AN = {
  SOURCE: 'תצפיות',
  TARGET: 'Analytics',
  GROUP: 'Baseline',  // שורות עם קבוצה אחרת מוחרגות; תא ריק נחשב Baseline
  MODE: 'overlap',    // 'overlap' או 'arrival' (הסבר בהודעה)
  MIN_OVERLAP: 15,    // דקות נוכחות מינימליות בבלוק כדי להיספר (במצב overlap)
  BLOCK: 90,
  OPEN: 8 * 60,
  CLOSE: 19 * 60,
  CLOSE_FRI: 14 * 60
};

function onOpen() {
  SpreadsheetApp.getUi().createMenu('ניתוח').addItem('עדכון Analytics', 'updateAnalytics').addToUi();
}

// פונקציות עזר מסתיימות ב-_ כדי שלא יהיו נגישות מהאפליקציה הציבורית
function hm_(s) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(s).trim());
  return m ? +m[1] * 60 + +m[2] : null;
}

function dow_(s) { // 0=ראשון ... 5=שישי, 6=שבת
  s = String(s).trim();
  let m = /^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})/.exec(s);
  if (m) return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])).getUTCDay();
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay() : null;
}

function norm_(s) {
  return String(s).replace(/["'״׳“”\s\u200e\u200f]/g, '');
}

function lbl_(a, b) {
  const f = t => ('0' + Math.floor(t / 60)).slice(-2) + ':' + ('0' + (t % 60)).slice(-2);
  return f(a) + '–' + f(b);
}

function observations_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(AN.SOURCE);
  const v = sh.getDataRange().getDisplayValues();
  const h = v[0].map(norm_);
  const need = { area: 'אזור חנייה', date: 'תאריך', arr: 'שעה הגעה', lv: 'שעה עזיבה', on: 'שעת הפעלת פנגו', tk: 'דו"ח', tt: 'שעת קבלת הדוח' };
  const c = {};
  Object.keys(need).forEach(k => {
    c[k] = h.indexOf(norm_(need[k]));
    if (c[k] < 0) throw new Error('חסרה כותרת בגיליון "' + AN.SOURCE + '": ' + need[k]);
  });
  c.g = h.indexOf(norm_('קבוצת מדגם')); // אופציונלי

  const rows = [];
  let total = 0;
  for (let i = 1; i < v.length; i++) {
    const r = v[i];
    if (!r[c.date]) continue;
    total++;
    const g = c.g < 0 ? '' : String(r[c.g]).trim();
    if (g && g !== AN.GROUP) continue;
    if (hm_(r[c.on]) !== null) continue; // הופעל פנגו
    const d = dow_(r[c.date]), a = hm_(r[c.arr]), l = hm_(r[c.lv]);
    if (d === null || d === 6 || a === null || l === null || l <= a) continue; // שבת חינם
    const t = String(r[c.tk]).trim() === 'כן';
    const tt = hm_(r[c.tt]);
    if (t && tt === null && AN.MODE !== 'arrival') continue; // דוח בלי שעה
    rows.push({ area: String(r[c.area]).trim(), d: d, a: a, l: l, t: t, tt: tt });
  }
  return { rows: rows, total: total };
}

function updateAnalytics() {
  try {
    run_();
  } catch (e) {
    const ss = SpreadsheetApp.getActive();
    const sh = ss.getSheetByName(AN.TARGET) || ss.insertSheet(AN.TARGET);
    sh.getRange('A1').setValue('שגיאה: ' + e.message);
    throw e;
  }
}

function blocks_(rows, starts) {
  const n = starts.map(() => 0), x = starts.map(() => 0);
  rows.forEach(r => {
    const close = r.d === 5 ? AN.CLOSE_FRI : AN.CLOSE;
    const exposureEnd = (r.t && r.tt !== null && r.tt >= r.a && r.tt <= r.l) ? r.tt : r.l;
    starts.forEach((s, i) => {
      if (s >= close) return;
      const e = Math.min(s + AN.BLOCK, close);
      if (AN.MODE === 'arrival') {
        if (r.a >= s && r.a < e) { n[i]++; if (r.t) x[i]++; }
        return;
      }
      const hit = r.t && r.tt !== null && r.tt >= r.a && r.tt >= s && r.tt < e;
      const overlap = Math.min(exposureEnd, e) - Math.max(r.a, s);
      if (hit || overlap >= AN.MIN_OVERLAP) { n[i]++; if (hit) x[i]++; }
    });
  });
  return { n: n, x: x };
}

// כותב טבלה אחת החל מהשורה top ומחזיר את השורה הפנויה הבאה
function table_(sh, top, title, rows, starts) {
  const b = blocks_(rows, starts);
  const z = '$I$4';
  sh.getRange(top, 1).setValue(title + ' (' + rows.length + ' חניות)').setFontWeight('bold').setFontSize(12);
  const header = ['בלוק שעות', 'חניות במדגם (n)', 'דוחות (x)', 'שיעור נצפה', 'Wilson תחתון', 'Wilson עליון'];
  sh.getRange(top + 1, 1, 1, 6).setValues([header]).setFontWeight('bold').setBackground('#e8eef8');
  const data = starts.map((s, i) => {
    const r = top + 2 + i;
    const core = z + '^2/(2*B' + r + ')';
    const root = z + '*SQRT(D' + r + '*(1-D' + r + ')/B' + r + '+' + z + '^2/(4*B' + r + '^2))';
    const den = '(1+' + z + '^2/B' + r + ')';
    return [
      lbl_(s, Math.min(s + AN.BLOCK, AN.CLOSE)), b.n[i], b.x[i],
      '=IF(B' + r + '=0,"",C' + r + '/B' + r + ')',
      '=IF(B' + r + '=0,"",MAX(0,(D' + r + '+' + core + '-' + root + ')/' + den + '))',
      '=IF(B' + r + '=0,"",MIN(1,(D' + r + '+' + core + '+' + root + ')/' + den + '))'
    ];
  });
  sh.getRange(top + 2, 1, data.length, 6).setValues(data);
  sh.getRange(top + 2, 4, data.length, 3).setNumberFormat('0.0%');
  return top + 2 + data.length + 2;
}

function run_() {
  const o = observations_();
  const starts = [];
  for (let s = AN.OPEN; s < AN.CLOSE; s += AN.BLOCK) starts.push(s);

  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(AN.TARGET) || ss.insertSheet(AN.TARGET);
  sh.clear();
  sh.setRightToLeft(true);

  sh.getRange('I1:I4').setValues([['רמת ביטחון'], [0.95], ['Z'], ['=NORM.S.INV(1-(1-I2)/2)']]);
  sh.getRange('I1').setFontWeight('bold');
  sh.getRange('I2').setNumberFormat('0%').setBackground('#fff2cc');
  sh.getRange('I4').setNumberFormat('0.000');

  const areas = [];
  o.rows.forEach(r => { if (areas.indexOf(r.area) < 0) areas.push(r.area); });

  let top = 1;
  areas.forEach(a => { top = table_(sh, top, a, o.rows.filter(r => r.area === a), starts); });
  top = table_(sh, top, 'כל האזורים', o.rows, starts);

  sh.getRange(top, 1).setValue('נכללו ' + o.rows.length + ' חניות ללא פנגו מתוך ' + o.total + ' שורות. מצב: ' + AN.MODE +
    '. קבוצה: ' + AN.GROUP + '. שבת מוחרגת; שישי עד 14:00.');
  sh.autoResizeColumns(1, 6);
}
