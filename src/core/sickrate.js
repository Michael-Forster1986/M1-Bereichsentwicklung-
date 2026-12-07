import { normDate } from './dates.js';

// ---------- Krankenquote aus der K-Auswertung ---------------------------------------------
// Die Auswertung der Krankenabwesenheiten führt je Tag und Bereich die Anwesenheits- und die Krankenstunden (Blatt
// „DAILY K-QUOTA“): vorn Kalenderwoche und Datum, weiter rechts je Bereich ein Block „<Bereich> | Anw. | K“.
// Daraus entsteht die Krankenquote je Monat (K-Stunden ÷ Anwesenheitsstunden) – der Vorschlag für die Krankenreserve.
// Die Auswertung enthält keine Personen, nur Summen je Bereich.

const flat = s => String(s ?? '').toLowerCase().replace(/[\s.]/g, '');
const toNum = v => { const s = String(v ?? '').trim(); if (!s) return NaN; const n = Number(s.replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
/** Kopfzeile mit den Blöcken „<Bereich> | Anw. | K“ und die Datumsspalte davor. */
function blocksOf(rows) {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const r = rows[i] || [], blocks = [];
    for (let j = 0; j + 2 < r.length; j++) if (r[j] && flat(r[j + 1]) === 'anw' && flat(r[j + 2]) === 'k') blocks.push({ name: String(r[j]).trim().slice(0, 40), col: j });
    if (!blocks.length) continue;
    for (let j = 0; j < blocks[0].col; j++) {
      let n = 0;
      for (let k = i + 1; k < Math.min(rows.length, i + 8); k++) if (normDate((rows[k] || [])[j])) n++;
      if (n >= 3) return { row: i, date: j, blocks };
    }
  }
  return null;
}
/** Blattname der Tagesquote – daran ist die Auswertung zu erkennen, ohne ihre großen Blätter zu lesen. */
export const isSickSheetName = name => /k[\s_-]*quot/i.test(String(name ?? ''));
export const isSickReport = sheets => Array.isArray(sheets) && sheets.some(s => blocksOf(s.rows || []));

/**
 * Liest die K-Auswertung. sheets = [{ name, rows }]. Liefert { errors, warnings, sheet, range: { start, end },
 * units: [{ name, months: { 'JJJJ-MM': { present, sick, days } } }] } – Stunden je Bereich und Monat; days = Tage mit Anwesenheit.
 */
export function parseSickReport(sheets) {
  const out = { errors: [], warnings: [], sheet: '', range: null, units: [] };
  let hit = null, src = null;
  for (const s of sheets || []) { const h = blocksOf(s.rows || []); if (h) { hit = h; src = s; break; } }
  if (!hit) { out.errors.push('Keine Tabelle mit Anwesenheits- und Krankenstunden je Tag gefunden – erwartet wird das Blatt „DAILY K-QUOTA“ mit den Spalten „Bereich | Anw. | K“'); return out; }
  out.sheet = src.name;
  const units = hit.blocks.map(b => ({ name: b.name, col: b.col, months: {} }));
  let first = '', last = '';
  for (let i = hit.row + 1; i < src.rows.length; i++) {
    const r = src.rows[i] || [], d = normDate(r[hit.date]);
    if (!d) continue;
    for (const u of units) {
      const a = toNum(r[u.col + 1]), k = toNum(r[u.col + 2]);
      if (!(a > 0)) continue;                                   // Tage ohne Anwesenheitsstunden (Zukunft, Lücke) zählen nicht
      const key = d.slice(0, 7), m = u.months[key] || (u.months[key] = { present: 0, sick: 0, days: 0 });
      m.present += a; m.sick += k > 0 ? k : 0; m.days++;
      if (!first || d < first) first = d;
      if (!last || d > last) last = d;
    }
  }
  out.units = units.filter(u => Object.keys(u.months).length).map(u => ({ name: u.name, months: u.months }));
  if (!out.units.length) out.errors.push('Die Tabelle enthält keine Tage mit Anwesenheitsstunden');
  else out.range = { start: first, end: last };
  return out;
}
/** Die letzten zwei Kalenderjahre, für die ein Bereich Daten führt: [vorletztes, letztes]. */
export function sickYears(unit) {
  const last = Math.max(0, ...Object.keys((unit && unit.months) || {}).map(k => +k.slice(0, 4)));
  return [last - 1, last];
}
/**
 * Vorschlag für die Krankenreserve je Monat (in %, zwei Nachkommastellen, höchstens 50) aus einem Bereich der Auswertung.
 * basis 'recent': die letzten zwei Kalenderjahre der Auswertung zusammen (so ist die Vorgabe des Programms entstanden) ·
 * 'latest': je Kalendermonat der jüngste Monat mit Daten · 'all': alle Jahre zusammen.
 * Angefangene Monate (weniger als 20 Tage mit Daten) zählen nur, wenn es für den Kalendermonat keinen vollen gibt.
 * Liefert zwölf Einträge { value (null = keine Daten), from: ['JJJJ-MM', …], days }.
 */
export function sickProposal(unit, basis = 'recent') {
  const out = [], all = Object.keys((unit && unit.months) || {}), since = sickYears(unit)[0];
  for (let m = 1; m <= 12; m++) {
    const mm = '-' + String(m).padStart(2, '0');
    let keys = all.filter(k => k.endsWith(mm)).sort().reverse();
    const full = keys.filter(k => unit.months[k].days >= 20);
    if (full.length) keys = full;
    const use = basis === 'all' ? keys : basis === 'latest' ? keys.slice(0, 1) : keys.filter(k => +k.slice(0, 4) >= since);
    let a = 0, k = 0, days = 0;
    for (const key of use) { a += unit.months[key].present; k += unit.months[key].sick; days += unit.months[key].days; }
    out.push(a > 0 ? { value: Math.min(50, Math.round(k / a * 10000) / 100), from: use.slice().reverse(), days } : { value: null, from: [], days: 0 });
  }
  return out;
}
