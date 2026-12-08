/**
 * Del 317 · Utskrifter inför lektionerna i mobilen och Android-appen: lektionens startuppgift med antal ex per
 * version, punkten i veckans förberedelser, dagens utskrifter och morgonens påminnelse som ställs i telefonen.
 */
import { describe, expect, it } from 'vitest';
import {
  MOBIL_STANDARD, UTSKRIFT_FORE_MIN, bokFromImport, dagensUtskrifter, importeraResultat, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilDag,
  mobilInstallningar, mobilLarmSchema, passetsForberedelser, registreraPlanering, resetIdRaknare, sattGruppLektion, sattStartuppgift, skapaRiskzonGrupp, sparaBok, sparaGrupp,
  tomStruktur, utskriftLarm, utskriftLarmNyckel, amnesPlanFor, INGEN_STARTUPPGIFT, type Struktur,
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
const maPass = (s: Struktur, datum: string) => mobilDag(s, 'la', datum, MAN).find((p) => p.amneId === 'maB')!;

describe('Del 317 · startuppgiften på passet', () => {
  it('matematiken har startuppgift med antal ex per version och vilka som får grön och röd', () => {
    const p = maPass(bygg(), MAN);
    expect(p.startuppgift).toEqual({
      namn: 'Kap 2 - Start Lektion 1', bokId: 'ma', kapitel: 2, lektion: 1,
      antal: { gron: 1, bla: 2, rod: 1 }, text: 'grön 1 · blå 2 · röd 1',
      elever: { gron: [{ elevId: 'e2', namn: 'Omar Ali', initialer: 'OA' }], rod: [{ elevId: 'e3', namn: 'Pia Provlund', initialer: 'PP' }] },
    });
    expect(maPass(bygg(), ONS).startuppgift?.namn).toBe('Kap 2 - Start Lektion 2');
    // Biologin har ingen startuppgift
    expect(mobilDag(bygg(), 'la', MAN, MAN).find((p) => p.amneId === 'biB')!.startuppgift).toBeNull();
  });

  it('provet och en lektion där läraren valt bort startuppgiften har ingen', () => {
    const s0 = bygg();
    const plan = amnesPlanFor(s0, 'maB', MAN, false)!.a;
    expect(mobilDag(s0, 'la', plan[2].datum!, MAN).find((p) => p.amneId === 'maB')!.startuppgift).toBeNull();
    const s = sattStartuppgift(s0, 'maB', plan[0].nyckel!, INGEN_STARTUPPGIFT);
    expect(maPass(s, MAN).startuppgift).toBeNull();
  });
});

describe('Del 317 · förberedelser och dagens utskrifter', () => {
  it('utskriften står först bland passets förberedelser', () => {
    let s = bygg();
    const g = s.planeringsGrupper!.find((x) => x.namn === 'Utmaning')!;
    s = sattGruppLektion(s, { gruppId: g.id, amneId: 'maB', nyckel: amnesPlanFor(s, 'maB', MAN, false)!.a[0].nyckel!, material: 'Stencil A' });
    const punkter = passetsForberedelser(maPass(s, MAN));
    expect(punkter.map((x) => [x.typ, x.text])).toEqual([
      ['utskrift', 'Startuppgift Kap 2 - Start Lektion 1: grön 1 · blå 2 · röd 1'],
      ['grupp', 'Material: Stencil A'],
    ]);
    expect(punkter[0].nyckel).toBe(`${maPass(s, MAN).nyckel}|utskrift|Kap 2 - Start Lektion 1`);
    expect(dagensUtskrifter(s, 'la', MAN, MAN).map((p) => [p.start, p.startuppgift?.namn ?? null, p.material])).toEqual([
      ['10:50', 'Kap 2 - Start Lektion 1', [{ grupp: 'Utmaning', text: 'Stencil A' }]],
    ]);
  });
});

describe('Del 317 · påminnelsen om utskrifter', () => {
  it('går på morgonen med en rad per lektion — utan elevnamn och utan materialets text', () => {
    let s = bygg();
    const g = s.planeringsGrupper!.find((x) => x.namn === 'Utmaning')!;
    s = sattGruppLektion(s, { gruppId: g.id, amneId: 'maB', nyckel: amnesPlanFor(s, 'maB', MAN, false)!.a[0].nyckel!, material: 'Stencil till Pia' });
    const larm = utskriftLarm(mobilDag(s, 'la', MAN, MAN), MAN, '07:30')!;
    expect(larm).toEqual({
      nyckel: utskriftLarmNyckel(MAN), typ: 'utskrift', datum: MAN, tid: '07:30',
      rubrik: 'Skriv ut startuppgiften före lektionerna',
      text: '10:50 8B Ma · Kap 2 - Start Lektion 1 (grön 1 · blå 2 · röd 1) · material till Utmaning',
    });
    expect(`${larm.rubrik} ${larm.text}`).not.toMatch(/Omar|Pia|Anna|Ted|Stencil/);
  });

  it('går senast en halvtimme före första lektionen, och inte alls en dag utan utskrifter', () => {
    const pass = mobilDag(bygg(), 'la', ONS, MAN);
    expect(UTSKRIFT_FORE_MIN).toBe(30);
    expect(utskriftLarm(pass, ONS, '07:30')!.tid).toBe('07:30');
    expect(utskriftLarm(pass, ONS, '08:10')!.tid).toBe('07:55');
    expect(utskriftLarm(pass.filter((p) => p.amneId !== 'maB'), ONS, '07:30')).toBeNull();
  });

  it('ställs i telefonen tillsammans med lektionslarmen, i tidsordning, och kan stängas av', () => {
    const s = bygg();
    const alla = mobilLarmSchema(s, 'la', MAN, MOBIL_STANDARD, 2).map((l) => `${l.datum} ${l.tid} ${l.typ}`);
    expect(alla.slice(0, 5)).toEqual([`${MAN} 07:30 utskrift`, `${MAN} 08:05 start`, `${MAN} 09:05 slut`, `${MAN} 10:45 start`, `${MAN} 11:55 slut`]);
    expect(alla.filter((x) => x.endsWith('utskrift'))).toEqual([`${MAN} 07:30 utskrift`, `${ONS} 07:30 utskrift`]);
    expect(mobilLarmSchema(s, 'la', MAN, { ...MOBIL_STANDARD, utskrift: false }, 2).some((l) => l.typ === 'utskrift')).toBe(false);
    expect(mobilLarmSchema(s, 'la', MAN, { ...MOBIL_STANDARD, utskriftTid: '06:45' }, 0)[0].tid).toBe('06:45');
  });

  it('inställningen: standard på 07:30, och ett trasigt klockslag blir standard', () => {
    expect(mobilInstallningar(null)).toMatchObject({ utskrift: true, utskriftTid: '07:30' });
    expect(mobilInstallningar({ utskrift: false, utskriftTid: '06:15' })).toMatchObject({ utskrift: false, utskriftTid: '06:15' });
    expect(mobilInstallningar({ utskriftTid: '25:00' }).utskriftTid).toBe('07:30');
  });
});
