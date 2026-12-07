import { HEAD, normHead } from './csv.js';
import { isCourseOverview } from './courseplan.js';
import { isSickReport, isSickSheetName } from './sickrate.js';
import { DENSE_PLAN, parseDayMatrix } from './daymatrix.js';

// ---------- Was ist das für eine Excel-Datei? -------------------------------------------
// Die Dateien kommen in festen Formen: Stammdaten (Berechtigungsmatrix mit Cluster), Schichtplan des Monats,
// Jahresurlaubsplan, Teilnehmerübersicht der Lehrgänge, K-Auswertung. Jede hat ein eigenes Merkmal.

export const WORKBOOK_KINDS = { people: 'Stammdaten', shiftplan: 'Schichtplan', vacation: 'Urlaubsplan', courses: 'Teilnehmerübersicht der Lehrgänge', sick: 'K-Auswertung (Krankenquote)' };
/** Schon am Blattnamen erkennbar? Die K-Auswertung ist groß – von ihr wird nur das Blatt mit der Tagesquote gelesen. */
export const workbookKindByNames = names => (names || []).some(isSickSheetName) ? 'sick' : '';
/**
 * Erkennt, was die Blätter enthalten: 'courses' | 'sick' | 'shiftplan' | 'vacation' | 'people' | '' (nicht erkannt).
 * Schichtplan und Urlaubsplan sind beide Tabellen je Tag – der Schichtplan ist fast an jedem Tag gefüllt, der Urlaubsplan nur an wenigen.
 */
export function detectWorkbook(st, sheets, fileName = '') {
  if (!Array.isArray(sheets) || !sheets.length) return '';
  if (isCourseOverview(sheets)) return 'courses';
  if (isSickReport(sheets)) return 'sick';
  let best = null;
  for (const s of sheets) {
    const m = parseDayMatrix(st, s.rows, { fileName, newPeople: true });
    if (m.dates.length >= 7 && m.rowCount > 0 && (!best || m.rowCount * m.dates.length > best.rowCount * best.dates.length)) best = m;
  }
  if (best) return best.density >= DENSE_PLAN ? 'shiftplan' : 'vacation';
  if (sheets.some(s => (s.rows || []).slice(0, 30).some(r => r.some(c => HEAD[normHead(c)] === 'pk')))) return 'people';
  return '';
}
