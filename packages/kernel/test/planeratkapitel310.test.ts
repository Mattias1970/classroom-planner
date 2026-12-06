/**
 * Del 310 · Det planerade kapitlet: i kemin läses 10.1 först och sedan 7.1–7.6, och provet efter 7.6 gäller allt.
 * Ett kapitelval i resultaten tar då med alla delar, i planeringens ordning.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { bokFromImport } from '../src/domain/bok.js';
import {
  aktivtKapitel, amnesPlanFor, andraPlanering, dashboardResultat, delkapitelText, importeraResultat, kapitelMatcharFor, kapitelVeckor,
  laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilResultat, omfangFilter, planeradeKapitel,
  planeratKapitelFor, registreraPlanering, resetIdRaknare, sattKapitelOrdning, sparaBok, tomStruktur, type Struktur,
} from '../src/index.js';

const KE = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ke', titel: 'Spektrum Kemi', förlag: 'Liber', ämne: 'Kemi', årskurs: 8, kapitelMeta: { '7': { name: 'Organisk kemi', col: '#2f5aa8' }, '10': { name: 'Kol och förbränning', col: '#b05c22' } } },
  lektioner: {
    '7': [
      { id: 1, type: 'regular', avsnitt: '7.1 Kolatomen', del: 1, begrepp: 'kolföreningar' },
      { id: 2, type: 'regular', avsnitt: '7.2 Kolväten', del: 1, begrepp: 'metan' },
      { id: 3, type: 'regular', avsnitt: '7.3 Omättade kolväten', del: 1, begrepp: 'eten' },
      { id: 4, type: 'exam', avsnitt: 'Prov kap 7', del: 1 },
    ],
    '10': [
      { id: 1, type: 'regular', avsnitt: '10.1 Former av kol', del: 1, begrepp: 'diamant, grafit' },
      { id: 2, type: 'regular', avsnitt: '10.2 Fossila bränslen', del: 1, begrepp: 'råolja' },
      { id: 3, type: 'exam', avsnitt: 'Prov kap 10', del: 1 },
    ],
  },
}));
const IDAG = '2026-08-10';

function bygg(): Struktur {
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, KE);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO 8' });
  s = laggTillKlass(s, { id: 'k8b', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'ke', klassId: 'k8b', namn: 'Kemi', bokId: 'ke', schema: [{ dag: 2, start: '10:00', slut: '11:00' }, { dag: 4, start: '10:00', slut: '11:00' }] });
  s = laggTillElev(s, { id: 'e1', klassId: 'k8b', namn: 'Anna Berg', grupp: 'A' });
  s = laggTillElev(s, { id: 'e2', klassId: 'k8b', namn: 'Omar Ali', grupp: 'A' });
  return registreraPlanering(s, { id: 'pl', amneId: 'ke', bokId: 'ke', skapad: IDAG });
}
/** Som kemiplaneringen: resten av kapitel 10 (och dess prov) bortvalt, och 10.1 läses före kapitel 7. */
function kemin(): Struktur {
  const s = andraPlanering(bygg(), 'ke', { lektionsVal: { '10:2': { bort: true }, '10:3': { bort: true } } }, IDAG);
  return sattKapitelOrdning(s, 'ke', { kapitel: [10, 7] }, IDAG);
}
const avsnitt = (s: Struktur) => amnesPlanFor(s, 'ke', IDAG)!.a.map((r) => `${r.datum} ${r.lektion.avsnitt}`);

function medResultat(s: Struktur): Struktur {
  for (const [prov, datum] of [['Quiz 10.1', '2026-08-18'], ['Quiz 7.1', '2026-08-20'], ['Quiz 7.2', '2026-08-25'], ['Quiz 10.2', '2026-08-26']]) {
    s = importeraResultat(s, { klassId: 'k8b', amneId: 'ke', kalla: 'socrative-laxforhor', prov, datum, rum: 'KEMI8BB',
      rader: [{ namn: 'Anna Berg', poang: 9, maxPoang: 10 }, { namn: 'Omar Ali', poang: 6, maxPoang: 10 }] }).s;
  }
  return s;
}

beforeEach(resetIdRaknare);

describe('Del 310 · det planerade kapitlet', () => {
  it('kemin: 10.1 först och sedan kapitel 7 är ett kapitel — kapitel 7, med delarna i planeringens ordning', () => {
    const s = kemin();
    expect(avsnitt(s)).toEqual(['2026-08-18 10.1 Former av kol', '2026-08-20 7.1 Kolatomen', '2026-08-25 7.2 Kolväten', '2026-08-27 7.3 Omättade kolväten', '2026-09-01 Prov kap 7']);
    expect(planeradeKapitel(s, 'ke', IDAG)).toEqual([
      { nr: 7, namn: 'Organisk kemi', kapitel: [10, 7], delkapitel: ['10.1', '7.1', '7.2', '7.3'], lanade: ['10.1'] },
    ]);
    expect(planeratKapitelFor(s, 'ke', 10, IDAG)?.nr).toBe(7);
  });

  it('hela kapitel och kapitel med eget prov är sina egna; ett bitkapitel sist i planeringen står för sig', () => {
    // Bokens kapitel hela, kapitel 10 först: två kapitel, inget lånat
    const hela = sattKapitelOrdning(bygg(), 'ke', { kapitel: [10, 7] }, IDAG);
    expect(planeradeKapitel(hela, 'ke', IDAG).map((p) => [p.nr, p.delkapitel, p.lanade])).toEqual([[10, ['10.1', '10.2'], []], [7, ['7.1', '7.2', '7.3'], []]]);
    // Bara 10.2 bortvalt — kapitel 10 har kvar sitt prov och är sitt eget
    const medProv = sattKapitelOrdning(andraPlanering(bygg(), 'ke', { lektionsVal: { '10:2': { bort: true } } }, IDAG), 'ke', { kapitel: [10, 7] }, IDAG);
    expect(planeradeKapitel(medProv, 'ke', IDAG).map((p) => [p.nr, p.lanade])).toEqual([[10, []], [7, []]]);
    // 10.1 efter kapitel 7:s prov, sist i planeringen: inget kapitel efter — det står för sig
    const sist = andraPlanering(bygg(), 'ke', { lektionsVal: { '10:2': { bort: true }, '10:3': { bort: true } } }, IDAG);
    expect(planeradeKapitel(sist, 'ke', IDAG).map((p) => [p.nr, p.kapitel, p.lanade])).toEqual([[7, [7], []], [10, [10], []]]);
  });

  it('kapitelvalet tar med de lånade delkapitlen — men inget annat ur kapitel 10', () => {
    const s = kemin();
    const kap7 = kapitelMatcharFor(s, 'ke', 7, IDAG);
    expect(['Quiz 10.1', 'Quiz 7.2', 'Quiz 10.2', 'Quiz 4.1'].map((p) => kap7(p, 'KEMI8BB'))).toEqual([true, true, false, false]);
    expect(kapitelMatcharFor(s, 'ke', 10, IDAG)('Quiz 7.1', 'KEMI8BB')).toBe(true);           // kapitel 10 ingår i kapitel 7
    expect(kapitelMatcharFor(s, undefined, 7)('Quiz 10.1', undefined)).toBe(false);            // utan ämne: bokkapitlet som förut
    const r = medResultat(s);
    expect([...new Set(dashboardResultat(r, { klassId: 'k8b', amneId: 'ke', kapitel: 7 }).map((x) => x.prov))]).toEqual(['Quiz 10.1', 'Quiz 7.1', 'Quiz 7.2']);
    expect(mobilResultat(r, 'k8b', 'ke', 7).senaste.map((x) => x.prov)).toEqual(['Quiz 7.2', 'Quiz 7.1', 'Quiz 10.1']);
  });

  it('aktivt kapitel, omfånget och periodens kapitelval visar det planerade kapitlet', () => {
    const s = kemin();
    expect(aktivtKapitel(s, 'ke', '2026-08-18')).toBe(7);                                        // lektionen i 10.1
    expect(omfangFilter(s, 'k8b', 'ke', 'kapitel', '2026-08-18')).toEqual({ filter: { kapitel: 7 }, etikett: 'Kap 7 med 10.1 · Kemi', kapitel: 7 });
    expect(kapitelVeckor(s, 'ke', IDAG)).toEqual([
      { nr: 7, namn: 'Organisk kemi', veckaFran: 34, veckaTill: 36, lektioner: 5, delkapitel: ['10.1', '7.1', '7.2', '7.3'], lanade: ['10.1'] },
    ]);
    // Utan lån är etiketten som förut
    expect(omfangFilter(bygg(), 'k8b', 'ke', 'kapitel', '2026-08-20').etikett).toBe('Kap 7 · Kemi');
  });

  it('delkapitlen i ord: följande nummer i samma kapitel blir ett spann', () => {
    expect(delkapitelText(['10.1', '7.1', '7.2', '7.3', '7.5'])).toBe('10.1, 7.1–7.3, 7.5');
    expect(delkapitelText(['7.1', '7.2'])).toBe('7.1, 7.2');
    expect(delkapitelText([])).toBe('');
  });

  it('klassens kurva har varje elevs linje på samma test — utan namn', () => {
    const t = mobilResultat(medResultat(kemin()), 'k8b', 'ke', 7).trend.laxforhor;
    expect(t.punkter.map((p) => [p.prov, p.snitt])).toEqual([['Quiz 10.1', 75], ['Quiz 7.1', 75], ['Quiz 7.2', 75]]);
    expect(t.elever).toEqual([
      { elevId: 'e1', varden: [90, 90, 90] },
      { elevId: 'e2', varden: [60, 60, 60] },
    ]);
  });
});
