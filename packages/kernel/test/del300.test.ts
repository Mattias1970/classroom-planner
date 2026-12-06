/**
 * Del 300 · Support under lektionstid (en rad per elev: Riskzon, anpassningar och egen planering), lektionstiden,
 * förnamnet och lektionen före och efter i larmvyn.
 */
import { describe, expect, it } from 'vitest';
import {
  amnesPlanFor, arLektionstid, bokFromImport, fornamn, importeraResultat, laggInBamForslag, laggTillAmne, laggTillAnpassning, laggTillElev, laggTillKlass, laggTillSkolar,
  laggTillTjanst, mobilDag, mobilGrannpass, mobilSupport, registreraPlanering, resetIdRaknare, sattGruppLektion, sparaBok, sparaGrupp, tomStruktur, type Struktur,
} from '../src/index.js';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [
    { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
    { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12', två: '13–24', tre: '25–30' },
    { id: 3, type: 'regular', avsnitt: '3.3 Volym', del: 1, ett: '1–8', två: '9–16', tre: '17–20' },
  ] },
}));

/**
 * 8B Matematik mån 10:50–12:00 och ons 08:25–09:15, 8A Matematik ons 10:00–11:00 (utan planering) — från mån 30/11.
 * Omar (inläst som 'Ali, Omar' — appen vänder namnet) ligger i Riskzon, Pia har en anpassning, Ted är i gruppen ”Grupp 1” med eget arbete.
 */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' }), { id: 'a', tjanstId: 'tj', namn: '8A' });
  for (const [id, namn] of [['e1', 'Anna Berg'], ['e2', 'Ali, Omar'], ['e3', 'Pia Provlund'], ['e4', 'Ted Testsson']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  s = laggTillAmne(s, { id: 'maA', klassId: 'a', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 3, start: '10:00', slut: '11:00' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  const imp = (kalla: 'socrative-laxforhor' | 'socrative-exit', prov: string, datum: string, p: number[]) => {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla, prov, datum, rader: [
      { namn: 'Anna Berg', poang: p[0], maxPoang: 10 }, { namn: 'Ali, Omar', poang: p[1], maxPoang: 10 }, { namn: 'Pia Provlund', poang: p[2], maxPoang: 10 }] }).s;
  };
  imp('socrative-exit', 'E1', '2026-11-23', [6, 3, 9]);
  imp('socrative-laxforhor', 'L1', '2026-11-25', [7, 4, 10]);
  imp('socrative-exit', 'E2', '2026-11-25', [8, 4, 10]);
  imp('socrative-laxforhor', 'L2', '2026-11-30', [9, 5, 10]);
  imp('socrative-exit', 'E3', '2026-11-30', [10, 2, 10]);
  s = laggTillAnpassning(s, { elevId: 'e3', amneId: 'maB', text: 'Hjälp att komma igång', datum: '2026-11-20' }).s;
  s = laggTillAnpassning(s, { elevId: 'e2', text: 'Sitter nära tavlan', datum: '2026-11-20' }).s;
  const g = sparaGrupp(s, { klassId: 'b', namn: 'Grupp 1', elevIds: ['e4'] }); s = g.s;
  const nyckel = amnesPlanFor(s, 'maB', '2026-12-02', false)!.a[1].nyckel!;
  s = sattGruppLektion(s, { gruppId: g.id, amneId: 'maB', nyckel, arbete: 'Uppgift 1–6 med stödmall' });
  return laggInBamForslag(s, 'matematik');
}
const ONS = '2026-12-02';

describe('Del 300 · Support', () => {
  it('förnamnet ur båda namnordningarna', () => {
    expect(['Anna Berg', 'Ali, Omar', 'Pia Maria Provlund', '  Ted  ', 'Berg, Anna Lisa'].map(fornamn)).toEqual(['Anna', 'Omar', 'Pia', 'Ted', 'Anna']);
  });

  it('en rad per elev: Riskzon (blå stjärna), anpassningarna och egen planering (grön stjärna) med gruppens arbete', () => {
    const p = mobilDag(bygg(), 'la', ONS)[0];
    expect(p.lektion).toContain('3.2');
    expect(mobilSupport(p)).toEqual([
      { elevId: 'e2', namn: 'Omar Ali', fornamn: 'Omar', initialer: 'OA', risk: true, egen: null, stod: ['Sitter nära tavlan'] },
      { elevId: 'e3', namn: 'Pia Provlund', fornamn: 'Pia', initialer: 'PP', risk: false, egen: null, stod: ['Hjälp att komma igång'] },
      { elevId: 'e4', namn: 'Ted Testsson', fornamn: 'Ted', initialer: 'TT', risk: false, egen: { grupp: 'Grupp 1', arbete: 'Uppgift 1–6 med stödmall', extra: 'ETT 1–12 · TVÅ 13–24 · TRE 25–30' }, stod: [] },
    ]);
    // Ett pass utan stöd ger en tom lista
    expect(mobilSupport(mobilDag(bygg(), 'la', ONS)[1])).toEqual([]);
  });
});

describe('Del 300 · lektionstiden', () => {
  it('från en kvart före (eller larmets minuter om fler) till passets slut, samma dag', () => {
    const p = { datum: ONS, start: '08:25', slut: '09:15' };
    expect(['08:09', '08:10', '08:25', '09:14', '09:15'].map((t) => arLektionstid(p, ONS, t))).toEqual([false, true, true, true, false]);
    expect(arLektionstid(p, ONS, '08:00', 25)).toBe(true);
    expect(arLektionstid(p, '2026-12-01', '08:30')).toBe(false);
  });
});

describe('Del 300 · lektionen före och efter', () => {
  it('samma dag i tidsordning, annars närmaste dag med pass — och ingen före den första', () => {
    const s = bygg();
    const dag = mobilDag(s, 'la', ONS);
    expect(mobilGrannpass(s, 'la', dag[0], 1, ONS)?.nyckel).toBe(dag[1].nyckel);
    expect(mobilGrannpass(s, 'la', dag[1], -1, ONS)?.nyckel).toBe(dag[0].nyckel);
    // Efter onsdagens sista pass: måndagen efter (8B) — före onsdagens första: måndagen före
    expect(mobilGrannpass(s, 'la', dag[1], 1, ONS)).toMatchObject({ datum: '2026-12-07', klassNamn: '8B' });
    expect(mobilGrannpass(s, 'la', dag[0], -1, ONS)).toMatchObject({ datum: '2026-11-30', start: '10:50' });
    const forsta = mobilDag(s, 'la', '2026-11-30', ONS)[0];
    expect(mobilGrannpass(s, 'la', forsta, -1, ONS)).toBeNull();
  });
});
