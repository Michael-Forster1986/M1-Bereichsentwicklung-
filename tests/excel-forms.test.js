// Excel-Dateien in den Formen, in denen sie eintreffen: Stammdaten (Berechtigungsmatrix mit Cluster), Jahresurlaubsplan
// mit einem Block je Team, K-Auswertung – dazu die Erkennung der Datei und die Abwesenheit „Lehrgang“ (nicht produktiv).
// Alle Namen, Nummern und Zahlen hier sind erfunden.
import { describe, it, expect } from 'vitest';
import * as Core from '../src/core/index.js';

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const serial = iso => String(Core.excelDate(iso));
const PEOPLE = [['Adler, Anna', '700101A'], ['Bach, Ben', '700102B'], ['Christ, Clara', '700103C'], ['Dorn, David', '700104D'], ['Engel, Eva', '700105E']];
function project() {
  const st = Core.newProjectState(2027);
  for (const [name, pk] of PEOPLE) st.people.push(Core.normPerson({ pk, name, cluster: '2' }));
  Core.assignAliases(st.people);
  return st;
}
const sorted = st => st.absences.map(a => [a.pk, a.type, a.start, a.end].join(' ')).sort();

// ---------- Stammdaten -----------------------------------------------------------------------
const MATRIX_HEAD = ['Name', 'Personalnummer', 'U-Nummer', 'Organisation', 'M-Bereich', 'A320 Family', 'A330', 'A350', 'A380', 'CFM56', 'Musterabdeckung', 'Höchste Berechtigung', 'B1+B2', 'Ablaufdatum', 'Cluster'];
const matrixBook = () => [{ name: 'Hinweise', rows: [['Beispiel – alle Angaben erfunden']] }, { name: 'Berechtigungsmatrix', rows: [['Bereichsentwicklung M1'], ['Stand: 01.12.2026'], [], MATRIX_HEAD,
  ['Adler, Anna', '700101A', '', 'L/TM-M 12 MUC - CAB', 'M1', 'B1', 'B1', '', '', 'x', '2', 'B1', 'nein', serial('2028-03-15'), '5 - B1/B2 vollständig'],
  ['Bach, Ben', '700102B', '', 'L/TM-M 12 MUC - CAB', 'M1', 'A', '', '', '', '', '1', 'CAT A', '', '', '3 - CAT A'],
  ['Christ, Clara', '700103C', '', 'L/TM-M 12 MUC - IFE', 'M1', '', '', '', '', '', '0', '', '', '', '4A - B1 in Ausbildung'],
  ['Dorn, David', '700104D', '', 'L/TM-M 12 MUC - IFE', 'M1', '', '', '', '', '', '0', '', '', '', 'ausgeschlossen'],
  ['Engel, Eva', '700105E', '', 'L/TM-M 12 MUC - VM', 'M1', '', '', '', '', '', '0', '', '', '', '']] }];

describe('Stammdaten in der Form der Berechtigungsmatrix', () => {
  it('findet die Kopfzeile unter den Titelzeilen und liest Nummer, Organisation, Muster, Berechtigung und Cluster', () => {
    const t = Core.xlsxPeopleTable(matrixBook());
    expect(t.sheet).toBe('Berechtigungsmatrix');
    const { head, rows } = Core.rowsToObjects(t.rows), chk = Core.checkPeople(rows, head);
    expect(chk.errors).toEqual([]);
    expect(chk.fields).toEqual(['name', 'pk', 'org', 'area', 'A320', 'A330', 'A350', 'A380', 'rights', 'cluster']);   // „Personalnummer“ und die leere „U-Nummer“ sind ein Feld
    const st = Core.newProjectState(2027), info = Core.applyPeople(st, chk, 'replace');
    expect(info.added).toBe(5);
    expect(st.people.map(p => [p.pk, p.name, p.cluster, p.locked, p.org, p.rights, p.patterns.A320, p.patterns.A330])).toEqual([
      ['700101A', 'Adler, Anna', '5', false, 'L/TM-M 12 MUC - CAB', 'B1', 'B1', 'B1'],
      ['700102B', 'Bach, Ben', '3', false, 'L/TM-M 12 MUC - CAB', 'CAT A', 'A', '—'],
      ['700103C', 'Christ, Clara', '4A', false, 'L/TM-M 12 MUC - IFE', '—', '—', '—'],
      ['700104D', 'Dorn, David', 'ausgeschlossen', true, 'L/TM-M 12 MUC - IFE', '—', '—', '—'],
      ['700105E', 'Engel, Eva', 'offen', false, 'L/TM-M 12 MUC - VM', '—', '—', '—']]);
  });
  it('nimmt die Nummer aus der zweiten Spalte, wenn die erste leer ist', () => {
    const { rows } = Core.rowsToObjects([['Name', 'Personalnummer', 'U-Nummer'], ['Adler, Anna', '', 'U700101'], ['Bach, Ben', '700102B', 'U700102']]);
    expect(rows.map(r => r.pk)).toEqual(['U700101', '700102B']);
  });
});

// ---------- Jahresurlaubsplan ----------------------------------------------------------------
/** Urlaubsplan im Aufbau der Arbeitsmappe: Datumszeile, darunter je Team ein Block. blocks = [[Team, [[Name, Nummer, [[von, Tage, Kürzel] …]] …]] …] */
function vacationPlan(blocks, { note = '' } = {}) {
  const cal = Core.makeCalendar(2027), C0 = 8, blank = () => Array(C0 + cal.n).fill('');
  const r1 = blank(), r3 = blank(), r4 = blank(), r5 = blank(), r6 = blank();
  r1[0] = '2027'; [r6[3], r6[4], r6[5], r6[6]] = ['U', 'A', 'FU', 'FaT'];
  for (let d = 0; d < cal.n; d++) {
    if (cal.dom[d] === 1) r1[C0 + d] = Core.MONTH_NAMES[cal.month[d]];
    r3[C0 + d] = serial(cal.iso[d]); r4[C0 + d] = cal.dow[d] % 6 ? 'JA' : '#N/A'; r5[C0 + d] = String(cal.dom[d]); r6[C0 + d] = WD[cal.dow[d]];
  }
  const rows = [r1, blank(), r3, r4, r5, r6];
  for (const [team, people] of blocks) {
    const title = blank(); title[0] = team; if (note) title[C0 + 40] = note; rows.push(title);
    const head = blank(); [head[0], head[1], head[2]] = ['Name', 'PK', 'U-Anspruch']; rows.push(head);
    const sum = blank(); sum[0] = 'Summe';
    for (const [name, id, marks] of people) {
      const r = blank(); [r[0], r[1], r[2]] = [name, id, '30'];
      for (const [from, len, code] of marks) for (let d = cal.idx(from), n = 0; n < len; d++, n++) { r[C0 + d] = code; sum[C0 + d] = String((+sum[C0 + d] || 0) + 1); }
      r[3] = String(r.slice(C0).filter(Boolean).length);
      rows.push(r);
    }
    rows.push(sum);
    for (const lab of ['U', 'A', 'H', 'FU', 'SUM', 'FaT']) { const c = blank(); c[7] = lab; for (let d = 0; d < cal.n; d += 3) c[C0 + d] = String(d % 4); rows.push(c); }
    rows.push(blank());
  }
  return rows;
}
const PLAN = () => vacationPlan([
  ['L/TM-M 12 MUC - CAB', [
    ['Adler, Anna', '700101A', [['2027-02-08', 5, 'U'], ['2027-07-05', 10, 'u'], ['2027-04-06', 2, 'A']]],
    ['#REF!', 'U700102', [['2027-02-15', 5, 'U'], ['2027-08-16', 5, 'FU'], ['2027-10-04', 3, 'LG']]]]],        // Namenszelle mit Fehlerwert, Nummer in anderer Schreibweise
  ['L/TM-M 12 MUC - IFE', [
    ['Christ, Clara', '', [['2027-03-01', 5, 'U'], ['2027-05-14', 1, 'FaT'], ['2027-11-09', 1, '-']]],        // ohne Nummer: der Name trägt
    ['Fremd, Fritz', '799999X', [['2027-03-08', 5, 'U']]],                                                    // nicht im Projekt
    ['Leer, Lena', '799998Y', []]]]], { note: 'Hinweis: Brückentage bitte früh abstimmen' });

describe('Jahresurlaubsplan mit einem Block je Team', () => {
  it('liest die Blöcke, übergeht Überschriften, Summen- und Zählzeilen und ordnet Personen auch über den Ziffernkern zu', () => {
    const st = project(), m = Core.parseDayMatrix(st, PLAN(), { fileName: 'M1_JUP_2027.xlsm' });
    expect(m.errors).toEqual([]);
    expect([m.dates.length, m.range.start, m.range.end, m.layout]).toEqual([365, '2027-01-01', '2027-12-31', 'Datum je Spalte']);
    expect([...m.cells.keys()]).toEqual(['700101A', '700102B', '700103C']);
    expect(m.persons).toBe(3);
    expect(m.unknown).toHaveLength(1);                                   // nur die Person, die es im Projekt nicht gibt – keine Überschrift, keine Zählzeile
    expect(m.unknown[0]).toContain('Fremd, Fritz');
    expect(m.rowCount).toBe(4);
    expect(m.density).toBeLessThan(Core.DENSE_PLAN);                     // nur an wenigen Tagen gefüllt: ein reiner Abwesenheitsplan
    // Kürzel zählen ohne Rücksicht auf Groß- und Kleinschreibung; die Schreibweisen bleiben sichtbar
    expect(Object.fromEntries(m.codes)).toEqual({ U: 25, A: 2, FU: 5, LG: 3, FAT: 1, '-': 1 });
    expect(Object.fromEntries(m.symbols)).toMatchObject({ U: 15, u: 10, FaT: 1 });
  });
  it('schlägt im reinen Abwesenheitsplan jede Abwesenheit vor; Gemerktes und gleich geschriebene Schichtsymbole gewinnen', () => {
    const codes = ['U', 'FU', 'A', 'LG', 'FAT', '-'];
    expect(Core.defaultCodeMap(codes, false, true)).toEqual({ U: 'Urlaub', FU: 'Sonstiges', A: 'Sonstiges', LG: 'Lehrgang', FAT: 'Sonstiges', '-': '' });
    expect(Core.defaultCodeMap(codes, false, false)).toEqual({ U: 'Urlaub', FU: '', A: '', LG: 'Lehrgang', FAT: '', '-': '' });      // gemischte Tabelle: Unbekanntes bleibt offen
    expect(Core.defaultCodeMap(codes, false, true, { FU: 'Urlaub', A: '-' })).toMatchObject({ FU: 'Urlaub', A: '', FAT: 'Sonstiges' });   // „-“ = bewusst nicht übernehmen
    expect(Core.defaultCodeMap(codes, false, true, null, { FU: 'Urlaub', FaT: 'Krank', A: 'Frei' })).toMatchObject({ FU: 'Urlaub', FAT: 'Krank', A: 'Sonstiges' });
    for (const c of ['Lehrgang', 'LC', 'Schulung', 'Seminar', 'Kurs']) expect(Core.defaultCodeMap([c])[c]).toBe('Lehrgang');
    // umgekehrt: ein im Urlaubsplan gemerktes Kürzel gilt als Vorschlag für das gleich geschriebene Schichtsymbol
    expect(Core.defaultSymbolMap(['FU', 'FaT', 'F1', 'M1'], {}, { FU: 'Urlaub', FAT: 'Sonstiges', F1: 'Urlaub', M1: '-' })).toEqual({ FU: 'Urlaub', FaT: 'Sonstiges', F1: 'Urlaub', M1: '' });
    expect(Core.defaultSymbolMap(['FU'], { FU: 'Frei' }, { FU: 'Urlaub' })).toEqual({ FU: 'Frei' });
  });
  it('übernimmt die Abwesenheiten, führt „Lehrgang“ als eigene Art und merkt sich die Zuordnung der Kürzel', () => {
    const st = project(), m = Core.parseDayMatrix(st, PLAN(), {}), map = Core.defaultCodeMap([...m.codes.keys()], false, true);
    const info = Core.applyDayMatrix(st, m, map);
    expect(info).toMatchObject({ absences: 8, days: 36, shiftDays: 0, rosterDays: 0 });      // „-“ wird nicht übernommen
    expect(sorted(st)).toEqual([
      '700101A Sonstiges 2027-04-06 2027-04-07', '700101A Urlaub 2027-02-08 2027-02-12', '700101A Urlaub 2027-07-05 2027-07-14',
      '700102B Lehrgang 2027-10-04 2027-10-06', '700102B Sonstiges 2027-08-16 2027-08-20', '700102B Urlaub 2027-02-15 2027-02-19',
      '700103C Sonstiges 2027-05-14 2027-05-14', '700103C Urlaub 2027-03-01 2027-03-05']);
    expect(st.settings.codes).toEqual({ U: 'Urlaub', FU: 'Sonstiges', A: 'Sonstiges', LG: 'Lehrgang', FAT: 'Sonstiges', '-': '-' });
    // Speichern und Laden; beim nächsten Einspielen gilt das Gemerkte
    const back = Core.sanitize(JSON.parse(JSON.stringify(st))).state;
    expect(back.settings.codes).toEqual(st.settings.codes);
    expect(back.absences.filter(a => a.type === 'Lehrgang')).toEqual([{ pk: '700102B', type: 'Lehrgang', start: '2027-10-04', end: '2027-10-06' }]);
    st.settings.codes.FU = 'Urlaub';
    expect(Core.defaultCodeMap(['FU', 'LG', '-', 'NEU'], false, true, st.settings.codes)).toEqual({ FU: 'Urlaub', LG: 'Lehrgang', '-': '', NEU: 'Sonstiges' });
  });
  it('bereinigt die gemerkten Kürzel', () => {
    expect(Core.normCodeMap({ fu: 'Urlaub', A: '-', LG: 'Lehrgang', X: 'Quatsch', '': 'Urlaub', F: 'Früh' })).toEqual({ FU: 'Urlaub', A: '-', LG: 'Lehrgang', F: 'Früh' });
    expect(Core.normCodeMap(null)).toEqual({});
    expect(Core.normCodeMap('x')).toEqual({});
  });
});

// ---------- Schichtplan und Urlaubsplan zusammen ----------------------------------------------------
/** Schichtplan eines Monats in der Export-Form. cells(i, Tag im Monat, Wochentag) liefert das Symbol der Person i. */
function shiftSheet(month, cells) {
  const cal = Core.makeCalendar(2027), a = cal.monthStart[month - 1], b = cal.monthStart[month];
  const day = ['DayDateRowWidth', '', '', '', ''], label = ['Team', 'Nachname', 'Vorname', 'U-Nummer', 'MF'];
  for (let d = a; d < b; d++) { day.push(String(cal.dom[d]).padStart(2, '0') + '\r\n' + WD[cal.dow[d]]); label.push('Erstes Datum: ShiftShort_Masking'); }
  const rows = [day, label];
  PEOPLE.forEach(([name, pk], i) => { const [last, first] = name.split(', '), r = ['L/TM-M 12 MUC - CAB', last, first, pk, 'CAB']; for (let d = a; d < b; d++) r.push(cells(i, cal.dom[d], cal.dow[d])); rows.push(r); });
  rows.push([], ['Angewendete Filter: \r\nSlicerCheckMonth ist ' + month + '\r\nYear-Default ist 2027\r\nMonat-Default ist ' + Core.MONTH_NAMES[month - 1]]);
  return rows;
}
/** Früh in der Woche; Adler (0) ist vom 18. bis 22. im Lehrgang, Bach (1) am 12. mit unbekanntem Symbol. */
const january = (i, dom, dow) => dow === 0 || dow === 6 ? '-' : i === 0 && dom >= 18 && dom <= 22 ? 'LC*' : i === 1 && dom === 12 ? 'C' : 'F1';
const SYMBOLS = { '-': 'Frei', F1: 'Früh', 'LC*': 'Lehrgang', C: '' };
const overlap = () => vacationPlan([['L/TM-M 12 MUC - CAB', [
  ['Adler, Anna', '700101A', [['2027-01-19', 2, 'U'], ['2027-02-08', 5, 'U']]],          // 19./20.01. liegen im eingespielten Schichtplan
  ['Bach, Ben', '700102B', [['2027-01-27', 3, 'U'], ['2027-03-01', 2, 'LG']]]]]]);

describe('Abwesenheit „Lehrgang“: nicht produktiv, kein Anteil an der freien Kapazität', () => {
  it('ein Symbol mit der Bedeutung „Lehrgang“ nimmt die Person an diesen Tagen aus der Kapazität', () => {
    const st = project(), m = Core.parseDayMatrix(st, shiftSheet(1, january), { newPeople: true });
    expect(Core.defaultSymbolMap([...m.symbols.keys()])).toEqual({ '-': 'Frei', F1: 'Früh', 'LC*': 'Lehrgang', C: '' });
    expect(Core.shiftPlanSummary(m, SYMBOLS)).toMatchObject({ persons: 5, courseDays: 5, absences: 1, absenceDays: 5, open: 1 });
    Core.applyShiftPlan(st, m, SYMBOLS);
    expect(st.absences).toEqual([{ pk: '700101A', type: 'Lehrgang', start: '2027-01-18', end: '2027-01-22' }]);
    const ix = Core.buildIndex(st), cal = ix.cal, day = s => cal.idx(s), i = ix.pi.get('700101A');
    expect(ix.abs[i][day('2027-01-19')]).toBe(Core.ABS_COURSE);
    expect(Core.assign(ix, i, day('2027-01-19'))).toBe(-1);
    expect(Core.assign(ix, i, day('2027-01-12'))).toBe(0);
    // Früh M1: in der Lehrgangswoche zählt eine Person weniger – und sie taucht auch nicht als „abwesend aus dem Dienst“ auf
    expect([ix.cap.gross[0][day('2027-01-13')], ix.cap.base[0][day('2027-01-13')]]).toEqual([5, 5]);
    expect([ix.cap.gross[0][day('2027-01-19')], ix.cap.base[0][day('2027-01-19')]]).toEqual([4, 4]);
  });
  it('gilt genauso für eine von Hand oder über den Urlaubsplan geführte Abwesenheit „Lehrgang“ an Diensttagen', () => {
    const st = project(), m = Core.parseDayMatrix(st, shiftSheet(1, () => 'F1'), { newPeople: true });
    Core.applyShiftPlan(st, m, { F1: 'Früh' });
    const d = Core.makeCalendar(2027).idx('2027-01-12'), free = Core.buildIndex(st).cap.pre[0][d];
    st.absences.push({ pk: '700102B', type: 'Lehrgang', start: '2027-01-12', end: '2027-01-13' });
    const ix = Core.buildIndex(st), i = ix.pi.get('700102B');
    expect([ix.cap.gross[0][d], ix.cap.absent[0][d], ix.cap.base[0][d]]).toEqual([5, 1, 4]);
    expect(ix.cap.pre[0][d]).toBeLessThan(free);
    expect(Core.assign(ix, i, d)).toBe(-1);
  });
  it('eine andere Maßnahme an so einem Tag ist ein Konflikt und kostet keine Kapazität; eine Lehrgangsteilnahme ist keiner', () => {
    const st = project(), m = Core.parseDayMatrix(st, shiftSheet(1, january), { newPeople: true });
    Core.applyShiftPlan(st, m, SYMBOLS);
    const ev = (id, extra = {}) => ({ id, pk: '700101A', type: 'Practical Logbook', auto: false, start: '2027-01-19', end: '2027-01-19', dates: ['2027-01-19'], trainee: 1, mentor: 0.5, tec: 0, examiner: 0, target: '', ...extra });
    st.events.push(ev('fremd'));
    let ix = Core.buildIndex(st); const d = ix.cal.idx('2027-01-19');
    expect(ix.load.loss[0][d]).toBe(0);
    expect(Core.findConflicts(st, ix).map(c => [c.id, c.hard.map(h => h[0])])).toEqual([['fremd', ['Im Lehrgang – nicht verfügbar']]]);
    st.events = [ev('kurs', { type: 'Theorie', courseId: 'c1', courseKind: 'Lehrgang', start: '2027-01-18', end: '2027-01-22', dates: undefined })];
    ix = Core.buildIndex(st);
    expect(Core.findConflicts(st, ix)).toEqual([]);
    // Ablegen im Jahresplan: der Lehrgang als Block ist dort kein Befund, eine andere Maßnahme weicht auf den nächsten Diensttag aus
    st.events = []; ix = Core.buildIndex(st);
    const block = Core.checkPlacement(st, ix, { pk: '700101A', type: 'Theorie', start: ix.cal.idx('2027-01-18'), len: 5, factors: { trainee: 1 } });
    expect(block.crit).toBe(0);
    expect(block.perDay.every(x => x.why.join().includes('im Lehrgang'))).toBe(true);
    const other = Core.checkPlacement(st, ix, { pk: '700101A', type: 'Practical Logbook', start: ix.cal.idx('2027-01-18'), len: 1, factors: { trainee: 1 } });
    expect(ix.cal.iso[other.days[0]]).toBe('2027-01-25');
  });
  it('wo ein Schichtplan eingespielt ist, gilt der Schichtplan – gleich, ob der Urlaubsplan davor oder danach kommt', () => {
    const expected = ['700101A Lehrgang 2027-01-18 2027-01-22', '700101A Urlaub 2027-02-08 2027-02-12', '700102B Lehrgang 2027-03-01 2027-03-02'];
    const map = { U: 'Urlaub', LG: 'Lehrgang' };
    // erst Schichtplan, dann Urlaubsplan
    const a = project(); Core.applyShiftPlan(a, Core.parseDayMatrix(a, shiftSheet(1, january), { newPeople: true }), SYMBOLS);
    const va = Core.parseDayMatrix(a, overlap(), {}), held = Core.shiftPlanDays(a, va);
    expect([...held.keys()]).toEqual(['700101A', '700102B']);
    expect(held.get('700101A').size).toBe(31);
    expect(Core.matrixAbsences(va, map, held)).toHaveLength(2);
    expect(Core.matrixAbsences(va, map)).toHaveLength(4);
    expect(Core.applyDayMatrix(a, va, map)).toMatchObject({ absences: 2, shiftDays: 5, removed: 0 });      // 2 + 3 Einträge fielen auf Schichtplan-Tage
    expect(sorted(a)).toEqual(expected);
    // erst Urlaubsplan, dann Schichtplan
    const b = project(), vb = Core.parseDayMatrix(b, overlap(), {});
    expect(Core.shiftPlanDays(b, vb).size).toBe(0);
    expect(Core.applyDayMatrix(b, vb, map)).toMatchObject({ absences: 4, shiftDays: 0 });
    Core.applyShiftPlan(b, Core.parseDayMatrix(b, shiftSheet(1, january), { newPeople: true }), SYMBOLS);
    expect(sorted(b)).toEqual(expected);
    // die Kapazität ist in beiden Fällen dieselbe
    const cap = st => { const ix = Core.buildIndex(st); return Array.from(ix.cap.base[0].slice(0, 90)); };
    expect(cap(a)).toEqual(cap(b));
  });
});

// ---------- K-Auswertung ------------------------------------------------------------------------------
/** Tagesquote: je Tag und Bereich Anwesenheits- und Krankenstunden. rate(Bereich, Jahr, Monat 0–11) = Quote in %. */
function sickBook(rate, { from = '2025-01-01', to = '2026-10-27', units = ['MUCL/TMM32', 'MUCL/TMM1*', 'MUCL/TQ*'] } = {}) {
  const head = ['KW', 'L/T', 'Quote L/T', 'Quote MUC']; units.forEach(u => head.push(u, 'Anw.', 'K'));
  const rows = [['DAILY K-QUOTA'], head];
  for (let t = Date.parse(from + 'T00:00:00Z'); t <= Date.parse(to + 'T00:00:00Z'); t += 864e5) {
    const dt = new Date(t), r = ['1', serial(dt.toISOString().slice(0, 10)), '', ''];
    units.forEach((u, i) => { const q = rate(i, dt.getUTCFullYear(), dt.getUTCMonth()); r.push('', q == null ? '' : '1000', q == null ? '' : String(q * 10)); });
    rows.push(r);
  }
  return [{ name: 'Erläuterungen', rows: [['Summen je Bereich – keine Personen']] }, { name: 'DAILY K-QUOTA', rows }];
}

describe('Krankenquote aus der K-Auswertung', () => {
  const book = sickBook((i, y, m) => i === 2 ? null : (i === 0 ? 10 : 6) + (y === 2026 ? 2 : 0) + (m === 0 ? 1 : 0));
  it('liest Stunden je Bereich und Monat; Bereiche ohne Anwesenheit entfallen', () => {
    expect(Core.isSickReport(book)).toBe(true);
    expect(['DAILY K-QUOTA', 'Daily K_Quota', 'K-Quote'].map(Core.isSickSheetName)).toEqual([true, true, true]);
    expect(['Chart', 'Erläuterungen', 'BR Ansicht'].some(Core.isSickSheetName)).toBe(false);
    const r = Core.parseSickReport(book);
    expect(r.errors).toEqual([]);
    expect([r.sheet, r.range]).toEqual(['DAILY K-QUOTA', { start: '2025-01-01', end: '2026-10-27' }]);
    expect(r.units.map(u => u.name)).toEqual(['MUCL/TMM32', 'MUCL/TMM1*']);
    const u = r.units[1];
    expect(u.months['2025-02']).toEqual({ present: 28000, sick: 1680, days: 28 });
    expect(u.months['2026-10'].days).toBe(27);
    expect(Core.sickYears(u)).toEqual([2025, 2026]);
  });
  it('schlägt die Krankenreserve je Monat vor – aus den letzten zwei Jahren, dem jüngsten Stand oder allen Jahren', () => {
    const u = Core.parseSickReport(book).units[1], val = b => Core.sickProposal(u, b).map(x => x.value);
    expect(val('recent')).toEqual([8, 7, 7, 7, 7, 7, 7, 7, 7, 6.93, 6, 6]);         // Okt 2026 hat 27 Tage: nach Stunden gewichtet · Nov/Dez gibt es nur 2025
    expect(val('latest')).toEqual([9, 8, 8, 8, 8, 8, 8, 8, 8, 8, 6, 6]);
    expect(val('all')).toEqual(val('recent'));
    const oct = Core.sickProposal(u, 'recent')[9];
    expect([oct.from, oct.days]).toEqual([['2025-10', '2026-10'], 58]);
  });
  it('ein angefangener Monat zählt nur, wenn es keinen vollen gibt; ältere Jahre bleiben bei „recent“ außen vor', () => {
    const long = sickBook((i, y) => y === 2024 ? 20 : y === 2025 ? 6 : 12, { from: '2024-01-01', to: '2026-03-10', units: ['MUCL/TMM1*'] }), u = Core.parseSickReport(long).units[0];
    const recent = Core.sickProposal(u, 'recent'), all = Core.sickProposal(u, 'all');
    expect(recent[2]).toMatchObject({ value: 6, from: ['2025-03'] });               // März 2026 hat erst 10 Tage
    expect(recent[0]).toMatchObject({ value: 9, from: ['2025-01', '2026-01'] });
    expect(all[0].from).toEqual(['2024-01', '2025-01', '2026-01']);
    expect(Core.sickProposal(u, 'latest')[2].from).toEqual(['2025-03']);
    const short = sickBook(() => 5, { from: '2026-03-01', to: '2026-03-10', units: ['MUCL/TMM1*'] }), s = Core.sickProposal(Core.parseSickReport(short).units[0]);
    expect(s[2]).toMatchObject({ value: 5, days: 10 });                             // besser als nichts
    expect(s[3]).toEqual({ value: null, from: [], days: 0 });
    expect(Core.sickProposal({ months: { '2026-01': { present: 100, sick: 80, days: 31 } } })[0].value).toBe(50);   // höchstens 50 %
  });
  it('meldet verständlich, wenn die Tabelle fehlt', () => {
    expect(Core.parseSickReport([{ name: 'Chart', rows: [['a', 'b']] }]).errors[0]).toMatch(/DAILY K-QUOTA/);
    expect(Core.isSickReport(matrixBook())).toBe(false);
  });
});

// ---------- Was ist das für eine Datei? -----------------------------------------------------------
describe('Erkennung der Excel-Datei', () => {
  const HEAD = ['', '', 'No.', 'Project', '', 'Product Duration', 'Quoten MUC', 'Scheduled Begin', 'Scheduled End', 'Provider', 'Location', 'Raum'];
  const courses = [{ name: 'TEC A330', rows: [HEAD, [], ['XY', '2027-1500', '27-4501', 'Airbus A330 EASA Part-66 B1 Theoretical', '', '20', '11', serial('2027-02-01'), serial('2027-02-26'), 'XY', 'MUC', 'R1'], ['', '', '1.', 'Adler, Anna', '700101A']] }];
  it('unterscheidet Stammdaten, Schichtplan, Urlaubsplan, Lehrgangsübersicht und K-Auswertung', () => {
    const st = project(), empty = Core.newProjectState(2027);
    expect(Core.detectWorkbook(empty, matrixBook(), 'Bereichsentwicklung.xlsx')).toBe('people');
    expect(Core.detectWorkbook(st, [{ name: 'Export', rows: shiftSheet(1, january) }], 'Schichtplan_Januar_27.xlsx')).toBe('shiftplan');
    expect(Core.detectWorkbook(empty, [{ name: 'Export', rows: shiftSheet(1, january) }], 'Schichtplan_Januar_27.xlsx')).toBe('shiftplan');   // auch ohne Stammdaten
    expect(Core.detectWorkbook(st, [{ name: 'Feiertage', rows: [['Datum'], [serial('2027-01-01')]] }, { name: 'M1', rows: PLAN() }], 'M1_JUP_2027.xlsm')).toBe('vacation');
    expect(Core.detectWorkbook(st, courses, 'Teilnehmerübersicht.xlsx')).toBe('courses');
    expect(Core.detectWorkbook(st, sickBook(() => 5, { to: '2025-01-20' }), 'K_Auswertung.xlsx')).toBe('sick');
    expect(Core.detectWorkbook(st, [{ name: 'Tabelle1', rows: [['irgendwas', 'anderes'], ['1', '2']] }], 'x.xlsx')).toBe('');
    expect(Core.detectWorkbook(st, [], 'x.xlsx')).toBe('');
  });
  it('erkennt die große K-Auswertung schon am Blattnamen und liest .xlsx wie .xlsm', () => {
    expect(Core.workbookKindByNames(['Erläuterungen', 'DAILY K-QUOTA', 'Chart', '1_0_Alle Anw_Abw'])).toBe('sick');
    expect(Core.workbookKindByNames(['Export'])).toBe('');
    expect(Object.keys(Core.WORKBOOK_KINDS).sort()).toEqual(['courses', 'people', 'shiftplan', 'sick', 'vacation']);
    expect(['M1_JUP_2027.xlsm', 'Plan.XLSX', 'alt.xls', 'liste.csv', 'x.xlsb'].map(Core.isXlsxName)).toEqual([true, true, false, false, false]);
  });
});
