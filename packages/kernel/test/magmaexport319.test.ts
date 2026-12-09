import { describe, expect, it } from 'vitest';
import {
  elevKunskapsbild, elevKunskapsText, elevMagmaResultat, importeraMagmaExport, importeraResultat, klassKunskapsbild, klassKunskapsText,
  klassMagmaResultat, klassensUtvarderingar, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, magmaAnalys,
  magmaExportTestInfo, magmaIdentitet, magmaKapitelUrNamn, magmaMojligaDubbletter, magmaTyp, magmaTypBeslut, matematikAmne, sattMagmaTyp,
  sparaMagmaProgression, tilltalsnamn, tolkaMagmaExport, tolkaProgressionKod, tomStruktur, uppraknad, arMagmaExport,
  type MagmaCell, type MagmaExport, type Struktur,
} from '../src/index.js';

// ── Typregler (lärarens beslut 9 december 2026) ──────────────────────────────

describe('Del 319 · Magma-testens typ: Exit, Diagnos eller Övning', () => {
  const typ = (n: string) => magmaTyp(n);
  it('namnet avgör från kapitel 2: Exit → Exit ticket, Diagnos → diagnos, allt annat är lektionsövningar', () => {
    expect(typ('Exit ticket 2.1a')).toBe('exit');
    expect(typ('Exit 2.3a')).toBe('exit');
    expect(typ('3.1 exit b')).toBe('exit');
    expect(typ('Kap 2 Diagnos')).toBe('diagnos');
    expect(typ('Diagnos 2.1 - 2.3 Höstlov')).toBe('diagnos');
    expect(typ('Öva efter avsnitt 2.5')).toBe('ovning');
    expect(typ('BAS Läxa 8 – efter avsnitt 2.5')).toBe('ovning');
    expect(typ('Kap 2.2 (basläxa 6) Nivå 1')).toBe('ovning');
    expect(typ('2.1 (basläxa 5) Nivå 1')).toBe('ovning');
    expect(typ('Kap 3 Repetition')).toBe('ovning');
  });
  it('kapitel 1: test med avsnittsnummer är diagnoser, men Öva, läxor och arbetsblad är övningar', () => {
    for (const n of ['1.1 - 1.3 Test', '8a 1.1 - 1.3 Test rest', '8a 1.1 - 1.3 rest. 2', '8b 1.4 - 1.5', '1.3 Nivå', '1.3 Multiplikation med bråk etc']) expect(typ(n)).toBe('diagnos');
    for (const n of ['1.2 Öva Bråkform, addition och subtraktion', '1.5 Öva division och potensräkning', 'AB 05 Bråkform och blandad form', 'BAS Läxa 2 – efter avsnitt 1.3']) expect(typ(n)).toBe('ovning');
  });
  it('övningskopian av en diagnos är en övning; screeningen är en årskursdiagnos', () => {
    expect(typ('Övningskopia av Diagnos Kap 1')).toBe('ovning');
    expect(typ('Screening HT26 - Åk 8')).toBe('screening');
    expect(typ('Ma 8B Kap 2 Läxförhör 2.1 - 2.4')).toBe('laxforhor');   // Del 178 gäller fortfarande
  });
  it('ett namn utan kapitel och utan typord är osäkert; lärarens val går före namnet och gäller i alla klasser', () => {
    expect(magmaTypBeslut('Bråkträning')).toMatchObject({ typ: 'ovning', saker: false, manuell: false });
    let s: Struktur = tomStruktur();
    s = sattMagmaTyp(s, 'Bråkträning', 'diagnos');
    expect(s.magmaTyper).toEqual({ 'bråkträning': 'diagnos' });
    expect(magmaTypBeslut('  BRÅKTRÄNING ', s.magmaTyper)).toMatchObject({ typ: 'diagnos', saker: true, manuell: true, regel: 'ditt val' });
    expect(sattMagmaTyp(s, 'Bråkträning', null).magmaTyper).toEqual({});
  });
  it('kapitlet ur namnet', () => {
    expect(magmaKapitelUrNamn('8a 1.4 - 1.5')).toBe(1);
    expect(magmaKapitelUrNamn('3.1 Exit a')).toBe(3);
    expect(magmaKapitelUrNamn('Ma 8B Kap 2 Diagnos')).toBe(2);
    expect(magmaKapitelUrNamn('Screening HT26 - Åk 8')).toBeNull();
  });
});

// ── Sammanställningen ────────────────────────────────────────────────────────

const UPPG_RUBRIK = ['Klass', 'Elev', 'Test', 'Typ', 'Datum', 'Uppgift', 'Nivå', 'Område', 'Uppgiftstext', 'Statuskod', 'Status', 'Färg', 'Antal försök'];
const uppg = (klass: string, elev: string, test: string, datum: string, nr: number, omr: string, text: string, kod: string): MagmaCell[] =>
  [klass, elev, test, '', datum, nr, 'Nivå 1', omr, text, kod, '', '', null];
const KUNSKAPER: Array<[string, string]> = [['Taluppfattning', 'Bråkform och decimalform'], ['Taluppfattning', 'Beräkna andel i procent'], ['De fyra räknesätten', 'Multiplicera bråk med bråk'], ['De fyra räknesätten', 'Dividera decimaltal'], ['Geometri', 'Omkrets av månghörningar'], ['Algebra', 'Lösa enstegsekvationer']];
const FARG: Record<string, string> = { G: 'Mörkgrön', g: 'Ljusgrön', Y: 'Gul', r: 'Ljusröd', R: 'Röd', '-': 'Grå' };

function exportBlad(): Record<string, MagmaCell[][]> {
  const u: MagmaCell[][] = [UPPG_RUBRIK];
  // Exit ticket 2.1a: Anna F F W, Omar N W -, Pia - - - (gjorde inte testet)
  const exit: Array<[string, string[]]> = [['Anna Testsson', ['F', 'F', 'W']], ['Omar Provlund', ['N', 'W', '-']], ['Pia Övnegård', ['-', '-', '-']]];
  for (const [elev, koder] of exit) koder.forEach((k, i) => u.push(uppg('8A', elev, 'Exit ticket 2.1a', '2026-10-12', i + 1, 'Procent', `Hur många procent är ${i + 1}/4?`, k)));
  // Kap 2 Diagnos: två uppgifter
  for (const [elev, koder] of [['Anna Testsson', ['F', 'F']], ['Omar Provlund', ['W', 'F']]] as Array<[string, string[]]>) koder.forEach((k, i) => u.push(uppg('8A', elev, 'Kap 2 Diagnos', '2026-11-13', i + 1, 'Procent', `Diagnosuppgift ${i + 1}`, k)));
  // En lektionsövning — importeras inte
  for (const elev of ['Anna Testsson', 'Omar Provlund']) u.push(uppg('8A', elev, 'Öva efter avsnitt 2.5', '2026-11-03', 1, 'Pengar', 'Övningsuppgift', 'F'));
  const t: MagmaCell[][] = [['Klass', 'Elev', 'Test', 'Typ', 'Datum', 'Rätt svar', 'Rätt nivå 1', 'Rätt nivå 2', 'Rätt nivå 3', 'Tydliga uträkningar', 'Resultat'],
    ['8A', 'Anna Testsson', 'Screening HT26 - Åk 8', 'Test', '2026-08-20', 30, 0, 0, 0, 0, 0.75],
    ['8A', 'Omar Provlund', 'Screening HT26 - Åk 8', 'Test', '2026-08-20', 0, 0, 0, 0, 0, 0],
    ['8A', 'Anna Testsson', 'Exit ticket 2.1a', 'Exit ticket', '2026-10-12', 2, 2, 0, 0, 0, 0.6667]];
  const k: MagmaCell[][] = [['Klass', 'Elev', 'Område', 'Kunskap', 'Färgkod', 'Färg', 'Tolkning']];
  const koder: Record<string, string> = { 'Anna Testsson': 'GGgY--', 'Omar Provlund': 'GRrY-G', 'Pia Övnegård': 'G-Rg--' };
  for (const [elev, kod] of Object.entries(koder)) KUNSKAPER.forEach(([omr, kun], i) => k.push(['8A', elev, omr, kun, kod[i], FARG[kod[i]], '']));
  const b: MagmaCell[][] = [['Klass', 'Test', 'Typ', 'Datum', 'Uppgift', 'Nivå', 'Område', 'Uppgiftstext', 'Magma-id'],
    ...[1, 2, 3].map((nr) => ['8A', 'Exit ticket 2.1a', 'Exit ticket', '2026-10-12', nr, 'Nivå 1', 'Procent', `Hur många procent är ${nr}/4?`, 'abc123'])];
  const f: MagmaCell[][] = [['Begrepp', 'Förklaring'], ['Källa', 'Magma (teachers.matteappen.se), hämtat 2026-12-09. Klasser 8A och 8B, läsår 2026/2027.']];
  return { Testresultat: t, Uppgifter: u, Kunskaper: k, Uppgiftsbank: b, 'Förklaring': f };
}

function klass8A(): Struktur {
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '26/27', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8A' });
  s = laggTillAmne(s, { id: 'st', klassId: 'k', namn: 'MaNOTk-stöd', schema: [{ dag: 4, start: '14:55', slut: '15:45' }] });
  s = laggTillAmne(s, { id: 'ma', klassId: 'k', namn: 'Matematik', schema: [{ dag: 2, start: '10:00', slut: '11:00' }] });
  for (const [id, namn] of [['e1', 'Anna Testsson'], ['e2', 'Omar Provlund'], ['e3', 'Pia Övnegård']]) s = laggTillElev(s, { id, klassId: 'k', namn, grupp: 'A' });
  return s;
}
const VAL = { mal: { '8A': { klassId: 'k', amneId: 'ma' } }, skapaElever: false, filnamn: 'Magma_resultat_8A.xlsx', importerad: '2026-12-09T08:00:00Z', progressionDatum: '2026-12-09' };

describe('Del 319 · Magma-sammanställningen tolkas', () => {
  it('känns igen på bladen', () => {
    expect(arMagmaExport(['Testresultat', 'Uppgifter', 'Kunskaper'])).toBe(true);
    expect(arMagmaExport(['2026-09-30'])).toBe(false);
  });
  it('procent = (rätt första försöket + rätt efter flera försök) / antal uppgifter; en elev utan svar har inte gjort testet', () => {
    const exp = tolkaMagmaExport(exportBlad());
    expect(exp.hamtad).toBe('2026-12-09');
    expect(exp.klasser).toEqual(['8A']);
    const exit = exp.tester.find((t) => t.namn === 'Exit ticket 2.1a')!;
    expect(exit).toMatchObject({ magmaId: 'abc123', ejGjort: 1, harUppgifter: true });
    expect(exit.elever.map((e) => [e.namn, e.poang, e.maxPoang])).toEqual([['Anna Testsson', 2, 3], ['Omar Provlund', 1, 3]]);
    expect(exit.elever[1].svar).toEqual([
      { fraga: 'Uppgift 1', svar: 'N', ratt: true }, { fraga: 'Uppgift 2', svar: 'W', ratt: false }, { fraga: 'Uppgift 3', svar: '', ratt: null }]);
    expect(magmaExportTestInfo(exit).medel).toBe(50);
  });
  it('test som bara finns i översikten (screeningen) får poäng och maxpoäng ur andelen', () => {
    const scr = tolkaMagmaExport(exportBlad()).tester.find((t) => t.namn.startsWith('Screening'))!;
    expect(scr).toMatchObject({ harUppgifter: false, ejGjort: 1 });
    expect(scr.elever).toEqual([{ namn: 'Anna Testsson', poang: 30, maxPoang: 40, svar: [] }]);
  });
  it('Progression: en kodsträng per elev, färgnamnet går före koden', () => {
    const p = tolkaMagmaExport(exportBlad()).progression[0];
    expect(p.kunskaper).toHaveLength(6);
    expect(p.elever.find((e) => e.namn === 'Omar Provlund')!.koder).toBe('GRrY-G');
    expect(tolkaProgressionKod('g', 'LJUSGRÖN')).toBe('g');
    expect(tolkaProgressionKod('G', '')).toBe('G');
    expect(tolkaProgressionKod('x', 'okänd')).toBeNull();
  });
});

describe('Del 319 · import av sammanställningen', () => {
  it('Exit tickets och diagnoser importeras med rätt/fel per uppgift; lektionsövningar inte; Progression sparas; originalet orört', () => {
    const s0 = klass8A();
    const frys = JSON.stringify(s0);
    const exp = tolkaMagmaExport(exportBlad());
    const u = importeraMagmaExport(s0, exp, VAL);
    expect(JSON.stringify(s0)).toBe(frys);
    expect(u.perKlass[0]).toMatchObject({ klass: '8A', tester: 3, ovningar: 1, progressionElever: 3, omatchade: [] });
    const prov = [...new Set((u.s.resultat ?? []).map((r) => r.prov))].sort();
    expect(prov).toEqual(['Exit ticket 2.1a', 'Kap 2 Diagnos', 'Screening HT26 - Åk 8']);
    expect((u.s.resultat ?? []).every((r) => r.kalla === 'magma' && r.amneId === 'ma')).toBe(true);
    expect(u.s.magmaTester?.find((t) => t.titel === 'Exit ticket 2.1a')).toMatchObject({ magmaId: 'abc123', uppgifter: [{ nr: '1', omrade: 'Procent', niva: 'Nivå 1' }, { nr: '2' }, { nr: '3' }] });
    expect(u.s.magmaProgression).toEqual([{ klassId: 'k', datum: '2026-12-09', kunskaper: KUNSKAPER.map(([omrade, kunskap]) => ({ omrade, kunskap })), elever: { e1: 'GGgY--', e2: 'GRrY-G', e3: 'G-Rg--' } }]);
    // En ny import av samma fil skriver inga dubbletter
    const igen = importeraMagmaExport(u.s, exp, VAL);
    expect((igen.s.resultat ?? []).length).toBe((u.s.resultat ?? []).length);
    expect(igen.s.magmaProgression).toHaveLength(1);
  });
  it('lärarens typval i förhandsvisningen sparas och gör att en övning importeras', () => {
    const u = importeraMagmaExport(klass8A(), tolkaMagmaExport(exportBlad()), { ...VAL, typer: { 'öva efter avsnitt 2.5': 'diagnos' } });
    expect(u.s.magmaTyper).toEqual({ 'öva efter avsnitt 2.5': 'diagnos' });
    expect((u.s.resultat ?? []).some((r) => r.prov === 'Öva efter avsnitt 2.5')).toBe(true);
  });
  it('namn som saknas i klassen läggs till bara när läraren valt det', () => {
    let s = klass8A();
    s = { ...s, elever: s.elever.filter((e) => e.id !== 'e3') };
    const utan = importeraMagmaExport(s, tolkaMagmaExport(exportBlad()), VAL);
    expect(utan.perKlass[0].omatchade).toEqual(['Pia Övnegård']);
    const med = importeraMagmaExport(s, tolkaMagmaExport(exportBlad()), { ...VAL, skapaElever: true });
    expect(med.perKlass[0].nyaElever).toEqual(['Pia Övnegård']);
    expect(med.s.elever.filter((e) => e.klassId === 'k')).toHaveLength(3);
  });
  it('ett äldre prov med samma test under ett annat filnamn hittas och kan ersättas', () => {
    let s = klass8A();
    s = importeraResultat(s, { klassId: 'k', amneId: 'ma', kalla: 'magma', prov: 'Ma 8A Kap 2 Exit ticket 2.1a', datum: '2026-10-12', rader: [{ namn: 'Anna Testsson', poang: 1, maxPoang: 3 }] }).s;
    s = importeraResultat(s, { klassId: 'k', amneId: 'ma', kalla: 'magma', prov: 'Ma 8A Kap 1 Diagnos 1.3 - 1.4', datum: '2026-09-20', rader: [{ namn: 'Anna Testsson', poang: 1, maxPoang: 3 }] }).s;
    const d = magmaMojligaDubbletter(s, 'k', 'ma', ['Exit ticket 2.1a', 'Kap 2 Diagnos']);
    expect(d).toEqual([{ klassId: 'k', amneId: 'ma', gammalt: 'Ma 8A Kap 2 Exit ticket 2.1a', nytt: 'Exit ticket 2.1a', antal: 1 }]);
    const u = importeraMagmaExport(s, tolkaMagmaExport(exportBlad()), { ...VAL, ersatt: [{ klassId: 'k', amneId: 'ma', prov: d[0].gammalt }] });
    expect(u.perKlass[0].ersatta).toEqual(['Ma 8A Kap 2 Exit ticket 2.1a']);
    expect((u.s.resultat ?? []).some((r) => r.prov === 'Ma 8A Kap 2 Exit ticket 2.1a')).toBe(false);
    expect((u.s.resultat ?? []).some((r) => r.prov === 'Ma 8A Kap 1 Diagnos 1.3 - 1.4')).toBe(true);
  });
  it('identiteten oberoende av filnamnet', () => {
    expect(magmaIdentitet('Exit 2.3a')).toBe(magmaIdentitet('Ma 8B Kap 2 Exit ticket 2.3a'));
    expect(magmaIdentitet('3.1 Exit a')).toBe('exit|3.1a');
    expect(magmaIdentitet('Kap 2 Diagnos')).toBe(magmaIdentitet('Ma 8B Kap 2 Diagnos'));
    expect(magmaIdentitet('1.2 Öva bråkform')).toBe('ovning|1.2');
    expect(magmaIdentitet('Screening HT26 - Åk 8')).toBeNull();
  });
  it('matematikämnet väljs före stödämnet', () => {
    expect(matematikAmne(klass8A().amnen, 'k')?.id).toBe('ma');
  });
});

describe('Del 319 · analysen håller isär typerna', () => {
  it('omtagningar av samma diagnos (samma uppgifter) räknas som ett test; en övning slås aldrig ihop med en diagnos', () => {
    let s = klass8A();
    const exp: MagmaExport = { hamtad: null, klasser: ['8A'], progression: [], tester: ['1.1 - 1.3 Test', '8a 1.1 - 1.3 Test rest', 'BAS Läxa 2 – efter avsnitt 1.3'].map((namn, i) => ({
      klass: '8A', namn, datum: `2026-08-2${8 + i}`.replace('2026-08-210', '2026-08-30'), magmaId: null, ejGjort: 0, harUppgifter: true,
      uppgifter: [{ nr: 1, niva: '', omrade: 'Bråk', text: 'Förkorta 2/4' }, { nr: 2, niva: '', omrade: 'Bråk', text: 'Förläng 1/3' }],
      elever: [{ namn: i === 1 ? 'Omar Provlund' : 'Anna Testsson', poang: 1, maxPoang: 2, svar: [{ fraga: 'Uppgift 1', svar: 'F', ratt: true }, { fraga: 'Uppgift 2', svar: 'W', ratt: false }] }],
    })) };
    s = importeraMagmaExport(s, exp, { ...VAL, typer: { 'bas läxa 2 – efter avsnitt 1.3': 'ovning' } }).s;
    // Läxan är en övning och importeras inte — men om läraren gör den till övning efter importen hålls den ändå isär
    s = importeraResultat(s, { klassId: 'k', amneId: 'ma', kalla: 'magma', prov: 'BAS Läxa 2 – efter avsnitt 1.3', datum: '2026-09-01', rader: [{ namn: 'Pia Övnegård', poang: 2, maxPoang: 2 }] }).s;
    const a = magmaAnalys(s, 'k', 'ma');
    expect(a.prov.map((p) => [p.huvudnamn, p.kategori, p.antal])).toEqual([['1.1 - 1.3 Test', 'diagnos', 2], ['BAS Läxa 2 – efter avsnitt 1.3', 'ovning', 1]]);
    expect(magmaAnalys(s, 'k', 'ma', ['diagnos', 'exit']).prov).toHaveLength(1);
  });
  it('utvecklingssamtalet räknar inte lektionsövningar som diagnoser', () => {
    let s = klass8A();
    const imp = (prov: string, p: number) => { s = importeraResultat(s, { klassId: 'k', amneId: 'ma', kalla: 'magma', prov, datum: '2026-10-01', rader: [{ namn: 'Anna Testsson', poang: p, maxPoang: 10 }] }).s; };
    imp('Diagnos Kap 1', 8); imp('AB 05 Bråkform och blandad form', 2);
    const anna = klassensUtvarderingar(s, 'k', 'ma', '2026-10-07').find((u) => u.elevId === 'e1')!;
    expect(anna.diagnoser.lista.map((d) => d.prov)).toEqual(['Diagnos Kap 1']);
  });
});

// ── Kunskapsbild ur Progression ──────────────────────────────────────────────

describe('Del 319 · kunskaper och utvecklingsområden ur Progression', () => {
  const importerad = () => importeraMagmaExport(klass8A(), tolkaMagmaExport(exportBlad()), VAL).s;
  it('eleven: klarar bra, på väg, utvecklingsområden (rött först), fokus och saknat underlag', () => {
    const b = elevKunskapsbild(importerad(), 'k', 'e2')!;
    expect(b.klararBra.map((r) => r.kunskap)).toEqual(['Bråkform och decimalform', 'Lösa enstegsekvationer']);
    expect(b.paVag).toEqual([]);
    expect(b.utveckla.map((r) => [r.kunskap, r.kod])).toEqual([['Beräkna andel i procent', 'R'], ['Multiplicera bråk med bråk', 'r'], ['Dividera decimaltal', 'Y']]);
    expect(b.fokus.map((r) => r.kunskap)).toEqual(['Beräkna andel i procent', 'Multiplicera bråk med bråk']);
    expect(b.saknarUnderlag).toEqual([]);
    expect(b.forandring).toBeNull();
    const pia = elevKunskapsbild(importerad(), 'k', 'e3')!;
    // Två av tre har färg på 'Beräkna andel i procent' — grå för Pia; 'Lösa enstegsekvationer' har bara en elev prövat
    expect(pia.saknarUnderlag.map((r) => r.kunskap)).toEqual(['Beräkna andel i procent']);
  });
  it('texten: underlag med datum, högst sju rader, inga orsaksslutsatser, resultaten i procent', () => {
    const s = importerad();
    const rader = elevKunskapsText(elevKunskapsbild(s, 'k', 'e2')!, elevMagmaResultat(s, 'k', 'e2', 'ma'));
    expect(rader[0]).toBe('Underlag: Magmas Progression hämtad 9 december 2026 – 5 av 6 kunskaper har färg för Omar.');
    expect(rader).toContain('Utvecklingsområden: Beräkna andel i procent (röd), Multiplicera bråk med bråk (ljusröd) och Dividera decimaltal (gul).');
    expect(rader).toContain('Fokus framåt: Beräkna andel i procent och Multiplicera bråk med bråk.');
    expect(rader).toContain('Resultat i Magma: diagnoser Kap 2 Diagnos (hela kapitlet) 50 %; exit tickets i snitt 33 % (1 test).');
    expect(rader.length).toBeLessThanOrEqual(7);
    expect(rader.join(' ')).not.toMatch(/eftersom|beror på|koncentration/);
  });
  it('utan färg: inget underlag, aldrig "klarar"', () => {
    let s = importerad();
    s = sparaMagmaProgression(s, { ...s.magmaProgression![0], elever: { ...s.magmaProgression![0].elever, e1: '------' } });
    const rader = elevKunskapsText(elevKunskapsbild(s, 'k', 'e1')!);
    expect(rader[1]).toMatch(/ingen färg i Progression – det finns inget underlag/);
  });
  it('förändring sedan förra hämtningen', () => {
    let s = importerad();
    s = sparaMagmaProgression(s, { ...s.magmaProgression![0], datum: '2026-11-20', elever: { e2: 'GRRR-g' } });
    const b = elevKunskapsbild(s, 'k', 'e2')!;
    expect(b.datum).toBe('2026-12-09');
    expect(b.forandring).toMatchObject({ fran: '2026-11-20', samre: [] });
    expect(b.forandring!.battre.map((r) => [r.kunskap, r.fore, r.kod])).toEqual([['Multiplicera bråk med bråk', 'R', 'r'], ['Dividera decimaltal', 'R', 'Y'], ['Lösa enstegsekvationer', 'g', 'G']]);
    expect(elevKunskapsText(b).some((r) => r.startsWith('Sedan 20 november 2026: 3 kunskaper har fått en bättre färg'))).toBe(true);
  });
  it('klassen: styrkor, utvecklingsområden med antal elever, fokus och det som inte arbetats med', () => {
    const s = importerad();
    const k = klassKunskapsbild(s, 'k')!;
    expect(k.antalElever).toBe(3);
    expect(k.styrkor.map((r) => r.kunskap)).toEqual(['Bråkform och decimalform']);
    // Bara kunskaper som minst tre elever har färg på räknas som arbetade ('Beräkna andel i procent' har två)
    expect(k.utvecklingsomraden.map((r) => [r.kunskap, r.utvecklaElever.length])).toEqual([['Multiplicera bråk med bråk', 2], ['Dividera decimaltal', 2]]);
    expect(k.utvecklingsomraden[0].utvecklaElever.map((e) => [e.namn, e.kod])).toEqual([['Pia Övnegård', 'R'], ['Omar Provlund', 'r']]);
    expect(k.enstaka.map((r) => r.kunskap)).toEqual(['Beräkna andel i procent', 'Lösa enstegsekvationer']);
    expect(k.ejArbetade.map((r) => r.kunskap)).toEqual(['Omkrets av månghörningar']);
    const text = klassKunskapsText(k, '8A', klassMagmaResultat(s, 'k', 'ma'));
    expect(text[0]).toBe('Underlag: Magmas Progression för 8A hämtad 9 december 2026 – 3 elever, 3 kunskaper som klassen har arbetat med.');
    expect(text).toContain('Klassens medel i Magma: diagnoser Screening HT26 - Åk 8 75 %, Kap 2 Diagnos (hela kapitlet) 75 %; exit tickets i snitt 50 % (1 test).');
  });
  it('anonymt läge: hela beteckningen används som tilltal; listor med kommatecken skiljs med semikolon', () => {
    expect(tilltalsnamn('Elev 07')).toBe('Elev 07');
    expect(tilltalsnamn('Anna Maria Testsson')).toBe('Anna');
    expect(uppraknad(['a', 'b', 'c'])).toBe('a, b och c');
    expect(uppraknad(['Decimaltal på tallinjen, jämföra och avrunda', 'Bråk'])).toBe('Decimaltal på tallinjen, jämföra och avrunda och Bråk');
    expect(uppraknad(['x, y', 'b', 'c'])).toBe('x, y; b och c');
    expect(uppraknad(['a', 'b', 'c', 'd', 'e', 'f'], 4)).toBe('a, b, c, d och 2 till');
  });
});
