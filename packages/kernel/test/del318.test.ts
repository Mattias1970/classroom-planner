/**
 * Del 318 · De differentierade grupperna på lektionen (varv medsols i mobilen): det gemensamma ur klassens
 * planering överst, sedan nivåerna stöd → klassen → högre med arbete, antal och startuppgiftens version.
 */
import { describe, expect, it } from 'vitest';
import {
  bokFromImport, differentieradeGrupper, importeraResultat, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilDag,
  registreraPlanering, resetIdRaknare, skapaRiskzonGrupp, sparaBok, sparaGrupp, tomStruktur, type MobilPass, type Struktur,
} from '../src/index.js';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '2': { name: 'Samband', col: '#2f5aa8' } } },
  lektioner: { '2': [
    { id: 1, type: 'regular', avsnitt: '2.1 Andelar', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
    { id: 2, type: 'regular', avsnitt: '2.2 Procent', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
    { id: 3, type: 'exam', avsnitt: 'Prov kapitel 2', del: 1 },
  ] },
}));
const BI = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'bi', titel: 'Spektrum Biologi', förlag: 'Liber', ämne: 'Biologi', årskurs: 8, kapitelMeta: { '6': { name: 'Kroppen', col: '#2fa85a' } } },
  lektioner: { '6': [{ id: 1, type: 'regular', avsnitt: '6.1 Celler', del: 1 }] },
}));

/** 8B: matematik måndag 10:50 och onsdag 08:25, biologi måndag 08:10. Omar i Riskzon i matematik, Pia på högre nivå. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(sparaBok(s, MA), BI);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'MaNO' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  for (const [id, namn] of [['e1', 'Anna Berg'], ['e2', 'Omar Ali'], ['e3', 'Pia Provlund'], ['e4', 'Ted Testsson']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  s = laggTillAmne(s, { id: 'biB', klassId: 'b', namn: 'Biologi', bokId: 'bi', schema: [{ dag: 1, start: '08:10', slut: '09:10' }] });
  s = registreraPlanering(s, { id: 'p-ma', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  s = registreraPlanering(s, { id: 'p-bi', amneId: 'biB', bokId: 'bi', skapad: '2026-11-01' });
  const imp = (kalla: 'socrative-laxforhor' | 'socrative-exit', prov: string, datum: string, p: number[]) => {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla, prov, datum, rader: [
      { namn: 'Anna Berg', poang: p[0], maxPoang: 10 }, { namn: 'Omar Ali', poang: p[1], maxPoang: 10 }, { namn: 'Pia Provlund', poang: p[2], maxPoang: 10 }] }).s;
  };
  imp('socrative-exit', 'E1', '2026-12-02', [6, 3, 9]);
  imp('socrative-laxforhor', 'L1', '2026-12-07', [7, 4, 10]);
  imp('socrative-exit', 'E2', '2026-12-07', [8, 4, 10]);
  imp('socrative-laxforhor', 'L2', '2026-12-09', [9, 5, 10]);
  imp('socrative-exit', 'E3', '2026-12-09', [10, 2, 10]);
  s = skapaRiskzonGrupp(s, 'b').s;
  return sparaGrupp(s, { klassId: 'b', namn: 'Utmaning', elevIds: ['e3'], niva: 'hogre' }).s;
}
const MAN = '2026-11-30';
const ONS = '2026-12-02';
const pass = (s: Struktur, amneId: string) => mobilDag(s, 'la', MAN, MAN).find((p) => p.amneId === amneId)!;
const fryst = <T>(x: T): T => { if (x !== null && typeof x === 'object') { for (const v of Object.values(x)) fryst(v); Object.freeze(x); } return x; };

describe('Del 318 · differentieradeGrupper', () => {
  it('matematiken: det gemensamma överst, sedan Stödgruppen, klassen och Utmaning', () => {
    const p = pass(bygg(), 'maB');
    const d = differentieradeGrupper(p);
    expect(d.gemensamt).toEqual({ lektion: '2.1 Andelar', mal: p.mal, begrepp: p.begrepp, genomgang: p.genomgang, material: null, tavla: p.tavla });
    expect(d.gemensamt.tavla[0]).toBe('10:50–11:00 Läxförhör');
    expect(d.nivaer.map((n) => [n.namn, n.niva, n.farg, n.antal, n.startuppgift])).toEqual([
      ['Stödgruppen', 'stod', 'gron', 1, 'gron'],
      ['Klassen', null, 'bla', 2, 'bla'],
      ['Utmaning', 'hogre', 'rod', 1, 'rod'],
    ]);
    const [stod, klassen, hogre] = d.nivaer;
    expect(stod.elever.map((e) => e.initialer)).toEqual(['OA']);
    expect([stod.arbete, stod.extra]).toEqual(['ETT 1–10', 'TVÅ 11–20 · TRE 21–30']);
    expect(klassen).toMatchObject({ nivaNamn: 'Klassens planering', arbete: 'ETT 1–10 · TVÅ 11–20 · TRE 21–30', elever: [], somKlassen: false });
    expect([hogre.nivaNamn, hogre.arbete, hogre.extra]).toEqual(['Röd', 'TVÅ 11–20 · TRE 21–30', 'ETT 1–10']);
  });

  it('biologin: utan nivåer i boken följer gruppen klassens arbete, och ingen startuppgift', () => {
    const d = differentieradeGrupper(pass(bygg(), 'biB'));
    expect(d.nivaer.map((n) => [n.namn, n.antal, n.startuppgift])).toEqual([['Klassen', 3, null], ['Utmaning', 1, null]]);
    expect(d.nivaer[1]).toMatchObject({ arbete: 'Besvara skriftligt: Testa dig själv', somKlassen: true });
  });

  it('utan grupper finns bara det gemensamma', () => {
    resetIdRaknare();
    let s = bygg();
    s = { ...s, planeringsGrupper: [], riskzonGruppAv: ['b'] };
    const d = differentieradeGrupper(pass(s, 'maB'));
    expect(d.nivaer).toEqual([]);
    expect(d.gemensamt.lektion).toBe('2.1 Andelar');
  });

  it('en blå grupp hamnar efter klassen, och klassen göms när alla elever är i grupper', () => {
    let s = bygg();
    s = sparaGrupp(s, { klassId: 'b', namn: 'Bänkrad 1', elevIds: ['e1'], niva: 'ordinarie' }).s;
    expect(differentieradeGrupper(pass(s, 'maB')).nivaer.map((n) => n.namn)).toEqual(['Stödgruppen', 'Klassen', 'Bänkrad 1', 'Utmaning']);
    s = sparaGrupp(s, { klassId: 'b', namn: 'Bänkrad 2', elevIds: ['e4'], niva: 'ordinarie' }).s;
    expect(differentieradeGrupper(pass(s, 'maB')).nivaer.map((n) => n.namn)).toEqual(['Stödgruppen', 'Bänkrad 1', 'Bänkrad 2', 'Utmaning']);
  });

  it('lektionskortets material (Del 314) står bland det gemensamma', () => {
    const p: MobilPass = { ...pass(bygg(), 'maB'), material: 'Passare' };
    expect(differentieradeGrupper(p).gemensamt.material).toBe('Passare');
  });

  it('utan antal elever på passet visas klassen ändå', () => {
    const p: MobilPass = { ...pass(bygg(), 'maB'), antalElever: undefined };
    const d = differentieradeGrupper(p);
    expect(d.nivaer.find((n) => n.niva === null)).toMatchObject({ namn: 'Klassen', antal: 0 });
  });

  it('muterar inte passet och delar inga listor med det', () => {
    const p = fryst(pass(bygg(), 'maB'));
    const d = differentieradeGrupper(p);
    d.gemensamt.tavla.push('x');
    d.nivaer[0].elever.push({ elevId: 'z', namn: 'Z', initialer: 'Z' });
    expect(p.tavla).not.toContain('x');
    expect(p.grupper[0].elever).toHaveLength(1);
  });
});
