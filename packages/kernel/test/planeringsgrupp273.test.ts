/**
 * Del 273 · Planeringsgrupper: några av klassens elever som följer klassens lektioner men har egen BAM och eget
 * arbete. Gruppen kan väljas ur resultatgrupperna (Trendkluster, t.ex. Riskzon), och det syns vilken resultatgrupp
 * varje elev tillhör och vilka resultatgrupper som finns i planeringsgruppen.
 */
import { describe, expect, it } from 'vitest';
import {
  amnesPlanFor, amnetsGrupper, bamMallarFor, bokFromImport, eleverIResultatgrupp, elevensGrupper, gruppensArbete, gruppensBam, gruppensElever, gruppensResultatgrupper, hamtaGruppLektion,
  importeraResultat, klassensGrupper, kopieraGruppLektioner, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, ledigtGruppnamn, lektionensBam,
  registreraPlanering, resetIdRaknare, resultatgrupper, sattGruppBam, sattGruppElevIAmne, sattGruppLektion, sparaBok, sparaGrupp, taBortGrupp, tomStruktur, type Struktur,
} from '../src/index.js';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [
    { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
    { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12', två: '13–24', tre: '25–30' },
    { id: 3, type: 'test', avsnitt: 'Diagnos', del: 1 },
  ] },
}));

/** 8B med fyra elever (Anna stigande, Omar i riskzon, Pia stabil, Ted utan resultat), matematik och biologi; 8A med matematik. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'MaNO' });
  s = laggTillKlass(laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' }), { id: 'a', tjanstId: 'tj', namn: '8A' });
  for (const [id, namn] of [['e1', 'Anna Berg'], ['e2', 'Omar Ali'], ['e3', 'Pia Provlund'], ['e4', 'Ted Testsson']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillElev(s, { id: 'x1', klassId: 'a', namn: 'Örjan Övnegård', grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  s = laggTillAmne(s, { id: 'biB', klassId: 'b', namn: 'Biologi', schema: [{ dag: 2, start: '10:00', slut: '11:00' }] });
  s = laggTillAmne(s, { id: 'maA', klassId: 'a', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 2, start: '08:25', slut: '09:15' }, { dag: 4, start: '08:25', slut: '09:15' }] });
  for (const id of ['maB', 'maA']) s = registreraPlanering(s, { id: `p-${id}`, amneId: id, bokId: 'ma', skapad: '2026-11-01' });
  const imp = (kalla: 'socrative-laxforhor' | 'socrative-exit', prov: string, datum: string, p: number[]) => {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla, prov, datum, rader: [
      { namn: 'Anna Berg', poang: p[0], maxPoang: 10 }, { namn: 'Omar Ali', poang: p[1], maxPoang: 10 }, { namn: 'Pia Provlund', poang: p[2], maxPoang: 10 }] }).s;
  };
  imp('socrative-exit', 'E1', '2026-12-02', [6, 3, 9]);
  imp('socrative-laxforhor', 'L1', '2026-12-07', [7, 4, 10]);
  imp('socrative-exit', 'E2', '2026-12-07', [8, 4, 10]);
  imp('socrative-laxforhor', 'L2', '2026-12-09', [9, 5, 10]);
  imp('socrative-exit', 'E3', '2026-12-09', [10, 2, 10]);
  return laggInBamForslag(s, 'matematik');
}
const mall = (s: Struktur, namn: string) => bamMallarFor(s, 'matematik').find((m) => m.namn === namn)!.id;
const namn = (s: Struktur, gruppId: string, amneId?: string) => gruppensElever(s, klassensGrupper(s, 'b').find((g) => g.id === gruppId)!, amneId).map((e) => e.namn);

describe('Del 273 · en planeringsgrupp i klassen', () => {
  it('skapas med namn och elever, och gäller i alla klassens ämnen', () => {
    const s0 = bygg();
    expect(ledigtGruppnamn(s0, 'b')).toBe('Grupp 1');
    const { s, id } = sparaGrupp(s0, { klassId: 'b', namn: ' Grupp 1 ', elevIds: ['e2', 'e4', 'e2', 'x1'] });          // x1 går inte i klassen
    expect(klassensGrupper(s, 'b')).toMatchObject([{ id, namn: 'Grupp 1', elevIds: ['e2', 'e4'] }]);
    expect(namn(s, id)).toEqual(['Omar Ali', 'Ted Testsson']);
    expect([namn(s, id, 'maB'), namn(s, id, 'biB')]).toEqual([['Omar Ali', 'Ted Testsson'], ['Omar Ali', 'Ted Testsson']]);
    expect(amnetsGrupper(s, 'biB').map((g) => g.namn)).toEqual(['Grupp 1']);
    expect(amnetsGrupper(s, 'maA')).toEqual([]);                    // en annan klass
    expect(ledigtGruppnamn(s, 'b')).toBe('Grupp 2');
    expect(elevensGrupper(s, 'e2').map((g) => g.namn)).toEqual(['Grupp 1']);
    expect(elevensGrupper(s, 'e1')).toEqual([]);
    // En grupp kan vara en enda elev
    expect(sparaGrupp(s, { klassId: 'b', namn: 'Grupp 2', elevIds: ['e1'] }).s.planeringsGrupper).toHaveLength(2);
  });

  it('kräver namn, minst en elev och ett namn som inte redan finns i klassen', () => {
    const { s } = sparaGrupp(bygg(), { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2'] });
    expect(() => sparaGrupp(s, { klassId: 'b', namn: ' ', elevIds: ['e1'] })).toThrow('Ge gruppen ett namn.');
    expect(() => sparaGrupp(s, { klassId: 'b', namn: 'Ny', elevIds: ['x1'] })).toThrow('Välj minst en elev till gruppen.');
    expect(() => sparaGrupp(s, { klassId: 'b', namn: 'grupp 1', elevIds: ['e1'] })).toThrow('Klassen har redan en grupp som heter ”grupp 1”.');
    expect(sparaGrupp(s, { klassId: 'a', namn: 'Grupp 1', elevIds: ['x1'] }).s.planeringsGrupper).toHaveLength(2);   // samma namn i en annan klass går bra
  });

  it('i ett enskilt ämne kan elever läggas till och tas bort — gruppen i övriga ämnen ändras inte', () => {
    const r = sparaGrupp(bygg(), { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2', 'e4'] });
    let s = sattGruppElevIAmne(r.s, r.id, 'biB', 'e4', false);          // Ted är inte med i biologi
    s = sattGruppElevIAmne(s, r.id, 'biB', 'e3', true);                  // Pia är med bara i biologi
    expect(namn(s, r.id, 'biB')).toEqual(['Omar Ali', 'Pia Provlund']);
    expect(namn(s, r.id, 'maB')).toEqual(['Omar Ali', 'Ted Testsson']);
    expect(namn(s, r.id)).toEqual(['Omar Ali', 'Ted Testsson']);
    expect(elevensGrupper(s, 'e3').length).toBe(0);
    expect(elevensGrupper(s, 'e3', 'biB').map((g) => g.namn)).toEqual(['Grupp 1']);
    // Tillbaka igen: inga rester ligger kvar
    s = sattGruppElevIAmne(sattGruppElevIAmne(s, r.id, 'biB', 'e4', true), r.id, 'biB', 'e3', false);
    expect(klassensGrupper(s, 'b')[0].perAmne).toBeUndefined();
    expect(() => sattGruppElevIAmne(s, r.id, 'maA', 'e2', true)).toThrow('Ämnet hör inte till gruppens klass.');
    // Läggs Pia till i gruppen i alla ämnen behöver hon inte stå som tillagd i biologi
    const medPia = sattGruppElevIAmne(s, r.id, 'biB', 'e3', true);
    expect(sparaGrupp(medPia, { id: r.id, klassId: 'b', namn: 'Grupp 1', elevIds: ['e2', 'e3', 'e4'] }).s.planeringsGrupper![0].perAmne).toBeUndefined();
  });

  it('tas bort tillsammans med sina egna delar och sitt arbete', () => {
    const r = sparaGrupp(bygg(), { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2'] });
    const s = sattGruppLektion(r.s, { gruppId: r.id, amneId: 'maB', nyckel: '3:1', arbete: 'Uppgift 1–5' });
    expect(taBortGrupp(s, r.id)).toMatchObject({ planeringsGrupper: [], gruppLektioner: [] });
  });
});

describe('Del 273 · resultatgrupper (Trendkluster)', () => {
  it('gruppen väljs ur Riskzon, och varje elevs resultatgrupp syns', () => {
    const s0 = bygg();
    expect(Object.fromEntries(resultatgrupper(s0, 'b', 'maB'))).toEqual({ e1: 'stigande', e2: 'riskzon', e3: 'stabil' });
    expect(eleverIResultatgrupp(s0, 'b', 'riskzon', 'maB')).toEqual(['e2']);
    const { s, id } = sparaGrupp(s0, { klassId: 'b', namn: 'Grupp 1', elevIds: [...eleverIResultatgrupp(s0, 'b', 'riskzon', 'maB'), 'e3', 'e4'] });
    const rg = gruppensResultatgrupper(s, klassensGrupper(s, 'b').find((g) => g.id === id)!, 'maB', 'maB');
    expect(rg.elever.map((x) => `${x.elev.namn}: ${x.kluster ?? '–'}`)).toEqual(['Omar Ali: riskzon', 'Pia Provlund: stabil', 'Ted Testsson: –']);
    expect(rg.antal).toEqual([{ kluster: 'riskzon', namn: 'Riskzon', antal: 1 }, { kluster: 'stabil', namn: 'Stabil', antal: 1 }, { kluster: null, namn: 'utan resultat', antal: 1 }]);
    expect(rg.text).toBe('Riskzon 1 · Stabil 1 · utan resultat 1');
    // Resultatgruppen sparas inte i gruppen — den räknas ur resultaten varje gång
    expect(JSON.stringify(s.planeringsGrupper)).not.toContain('riskzon');
  });
});

describe('Del 273 · gruppens BAM', () => {
  const rad = (s: Struktur, i: number) => { const r = amnesPlanFor(s, 'maB', '2026-11-30', false)!.a[i]; return { datum: r.datum, nyckel: r.nyckel!, typ: r.lektion.typ }; };
  const klassens = (s: Struktur, i: number) => { const r = amnesPlanFor(s, 'maB', '2026-11-30', false)!.a[i]; return lektionensBam(s, 'Matematik', r.datum, r.lektion.typ, undefined, { bokId: 'ma', kapitel: r.kapitel, avsnitt: r.lektion.avsnitt }); };
  const amne = { id: 'maB', namn: 'Matematik' };

  it('följer klassen tills gruppen har en egen mall — som gäller från sitt datum och bara sin lektionstyp', () => {
    const r = sparaGrupp(bygg(), { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2'] });
    const g = (s: Struktur) => klassensGrupper(s, 'b')[0];
    expect(gruppensBam(r.s, g(r.s), amne, rad(r.s, 0), klassens(r.s, 0))).toMatchObject({ kalla: 'klassen', delar: undefined });
    // Mallen gäller från onsdag 2/12: måndagens lektion (30/11) följer klassen, onsdagens följer gruppens mall
    const s = sattGruppBam(r.s, r.id, { amneId: 'maB', typ: 'teori', mallId: mall(r.s, 'Matematik – räknelektion'), fran: '2026-12-02' });
    expect(gruppensBam(s, g(s), amne, rad(s, 0), klassens(s, 0)).kalla).toBe('klassen');
    expect(gruppensBam(s, g(s), amne, rad(s, 1), klassens(s, 1))).toMatchObject({ kalla: 'gruppmall', mall: { namn: 'Matematik – räknelektion' }, mallFran: '2026-12-02' });
    expect(gruppensBam(s, g(s), amne, rad(s, 2), klassens(s, 2)).kalla).toBe('klassen');          // diagnosen: teorimallen gäller inte
    // Fel sorts mall och fel ämne avvisas
    expect(() => sattGruppBam(r.s, r.id, { amneId: 'maB', typ: 'teori', mallId: mall(r.s, 'Matematik – diagnos'), fran: '2026-12-02' })).toThrow('”Matematik – diagnos” är en mall för diagnoser — välj en mall för teorilektioner.');
    expect(() => sattGruppBam(r.s, r.id, { amneId: 'biB', typ: 'teori', mallId: mall(r.s, 'Matematik – räknelektion'), fran: '2026-12-02' })).toThrow('Välj en mall ur ämnets lista.');
    // Valet tas bort: gruppen följer klassen igen
    const utan = sattGruppBam(s, r.id, { amneId: 'maB', typ: 'teori', mallId: null, fran: '' });
    expect(g(utan).bamVal).toBeUndefined();
  });

  it('egna delar på en lektion går före gruppens mall, och tas bort igen', () => {
    const r = sparaGrupp(bygg(), { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2'] });
    const nyckel = rad(r.s, 1).nyckel;
    let s = sattGruppLektion(r.s, { gruppId: r.id, amneId: 'maB', nyckel, bam: [{ namn: 'Genomgång i grupp', minuter: 20 }, { namn: 'Arbete', minuter: 30, resten: true }] });
    expect(gruppensBam(s, klassensGrupper(s, 'b')[0], amne, rad(s, 1), klassens(s, 1))).toMatchObject({ kalla: 'egen', delar: [{ namn: 'Genomgång i grupp' }, { namn: 'Arbete' }] });
    s = sattGruppLektion(s, { gruppId: r.id, amneId: 'maB', nyckel, arbete: 'Uppgift 1–6 med stödmall' });
    expect(hamtaGruppLektion(s, r.id, 'maB', nyckel)).toMatchObject({ arbete: 'Uppgift 1–6 med stödmall', bam: [{ namn: 'Genomgång i grupp' }, { namn: 'Arbete' }] });
    s = sattGruppLektion(s, { gruppId: r.id, amneId: 'maB', nyckel, bam: null });
    expect(hamtaGruppLektion(s, r.id, 'maB', nyckel)).toEqual({ gruppId: r.id, amneId: 'maB', nyckel, arbete: 'Uppgift 1–6 med stödmall' });
    s = sattGruppLektion(s, { gruppId: r.id, amneId: 'maB', nyckel, arbete: '  ' });
    expect(s.gruppLektioner).toEqual([]);
  });
});

describe('Del 273 · gruppens arbete', () => {
  const ETT = { niva1: 'ETT', niva2: 'TVÅ', niva3: 'TRE' };
  const FARG = { niva1: 'Grön', niva2: 'Blå', niva3: 'Röd' };
  const uppg = { niva1: '1–10', niva2: '11–20', niva3: '21–30' };
  it('utan egen text: uppgifterna på E-nivå, och klassens övriga uppgifter som extra', () => {
    expect(gruppensArbete(undefined, uppg, ETT)).toEqual({ arbete: 'ETT 1–10', egen: false, extra: 'TVÅ 11–20 · TRE 21–30' });
    expect(gruppensArbete(undefined, uppg, FARG)).toEqual({ arbete: 'Grön 1–10 · Blå 11–20', egen: false, extra: 'Röd 21–30' });
    expect(gruppensArbete('', { niva1: '1–10', niva2: '—', niva3: '—' }, ETT)).toEqual({ arbete: 'ETT 1–10', egen: false, extra: null });
  });
  it('med egen text: klassens alla uppgifter står som extra', () => {
    expect(gruppensArbete(' Uppgift 1–6 med stödmall ', uppg, ETT)).toEqual({ arbete: 'Uppgift 1–6 med stödmall', egen: true, extra: 'ETT 1–10 · TVÅ 11–20 · TRE 21–30' });
  });
});

describe('Del 273 · gruppernas arbete följer med när ett kapitel används i en annan klass', () => {
  it('till grupper med samma namn, för lektioner som inte har varit, utan att skriva över', () => {
    let s = bygg();
    const b = sparaGrupp(s, { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2'] }); s = b.s;
    const a = sparaGrupp(s, { klassId: 'a', namn: 'grupp 1', elevIds: ['x1'] }); s = a.s;
    const plan = amnesPlanFor(s, 'maB', '2026-11-30', false)!.a;
    s = sattGruppLektion(s, { gruppId: b.id, amneId: 'maB', nyckel: plan[0].nyckel!, arbete: 'Uppgift 1–5' });
    s = sattGruppLektion(s, { gruppId: b.id, amneId: 'maB', nyckel: plan[1].nyckel!, arbete: 'Uppgift 1–6', bam: [{ namn: 'Arbete', minuter: 50 }] });
    s = sattGruppLektion(s, { gruppId: a.id, amneId: 'maA', nyckel: plan[1].nyckel!, arbete: '8A:s eget' });
    // Idag är onsdag 2/12: 8A:s första lektion (tis 1/12) har varit och lämnas; den andra har redan eget arbete
    const k = kopieraGruppLektioner(s, 'maB', 'maA', 3, '2026-12-02');
    expect(k.antal).toBe(0);
    expect(hamtaGruppLektion(k.s, a.id, 'maA', plan[1].nyckel!)?.arbete).toBe('8A:s eget');
    // Från början av läsåret: den första lektionen följer med, den andra står kvar som den är
    const k2 = kopieraGruppLektioner(s, 'maB', 'maA', 3, '2026-11-30');
    expect([k2.antal, k2.grupper]).toEqual([1, ['grupp 1']]);
    expect(hamtaGruppLektion(k2.s, a.id, 'maA', plan[0].nyckel!)?.arbete).toBe('Uppgift 1–5');
    expect(hamtaGruppLektion(k2.s, a.id, 'maA', plan[1].nyckel!)?.arbete).toBe('8A:s eget');
    // Utan en grupp med samma namn följer inget med
    expect(kopieraGruppLektioner(taBortGrupp(s, a.id), 'maB', 'maA', 3, '2026-11-30').antal).toBe(0);
  });
});
