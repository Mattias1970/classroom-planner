/**
 * Del 313 · Grupper på nivå, material och film per grupp, individuella planeringar och veckans förberedelser.
 */
import { describe, expect, it } from 'vitest';
import {
  ANPASSAD_NOTIS, amnesPlanFor, antalForberedelser, bokFromImport, bytGenomgangMotFilm, eleverMedEgenPlan, elevensLektion, elevensPlanering, forberedVecka, gruppPlaneringText, gruppensArbete, gruppensBam,
  gruppensNiva, gruppensPlanering, hamtaElevLektion, hamtaGruppLektion, klassensGrupper, laggInBamForslag, laggTillAmne, laggTillAnpassning, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst,
  lektionensBam, mobilDag, passetsForberedelser, registreraPlanering, resetIdRaknare, sattElevLektion, sattGruppLektion, sattGruppNiva, sparaBok, sparaGrupp, sparaStudioStod, tomStruktur, veckansForberedelser,
  type Struktur,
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
const IDAG = '2026-11-30';

/** 8B med fyra elever och matematik måndag 10:50 och onsdag 08:25. Grupp 1 = Omar och Ted. */
function bygg(): { s: Struktur; g: string; nycklar: string[] } {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'MaNO' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  for (const [id, namn] of [['e1', 'Anna Berg'], ['e2', 'Omar Ali'], ['e3', 'Pia Provlund'], ['e4', 'Ted Testsson']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  s = laggInBamForslag(s, 'matematik');
  const r = sparaGrupp(s, { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2', 'e4'] });
  const plan = amnesPlanFor(r.s, 'maB', IDAG, false)!.a;
  return { s: r.s, g: r.id, nycklar: plan.map((x, i) => x.nyckel ?? `i:${i}`) };
}
const NIVAER = { niva1: '1–10', niva2: '11–20', niva3: '21–30' };

describe('Del 313 · gruppens nivå', () => {
  it('stöd är standard: E-nivån som arbete och resten som extra', () => {
    const { s, g } = bygg();
    const grupp = klassensGrupper(s, 'b').find((x) => x.id === g)!;
    expect(gruppensNiva(grupp)).toBe('stod');
    expect(gruppensArbete(undefined, NIVAER, MA.nivaer)).toEqual(gruppensArbete(undefined, NIVAER, MA.nivaer, 'stod'));
  });

  it('ordinarie nivå ger klassens alla uppgifter, högre nivå uppgifterna över E-nivån med E-nivån som extra', () => {
    const stod = gruppensArbete(undefined, NIVAER, MA.nivaer, 'stod');
    const ord = gruppensArbete(undefined, NIVAER, MA.nivaer, 'ordinarie');
    const hog = gruppensArbete(undefined, NIVAER, MA.nivaer, 'hogre');
    expect(ord.extra).toBeNull();
    expect(ord.arbete).toContain('1–10');
    expect(ord.arbete).toContain('21–30');
    expect(hog.arbete).toBe(stod.extra);
    expect(hog.extra).toBe(stod.arbete);
    // Egen text går alltid först
    expect(gruppensArbete('Stencil A', NIVAER, MA.nivaer, 'hogre')).toMatchObject({ arbete: 'Stencil A', egen: true });
  });

  it('nivån sparas på gruppen och det finns ingen gräns för antalet grupper', () => {
    let { s } = bygg();
    const g = klassensGrupper(s, 'b')[0];
    s = sattGruppNiva(s, g.id, 'hogre');
    expect(gruppensNiva(klassensGrupper(s, 'b')[0])).toBe('hogre');
    s = sattGruppNiva(s, g.id, 'stod');
    expect(klassensGrupper(s, 'b')[0].niva).toBeUndefined();
    for (let i = 2; i <= 12; i++) s = sparaGrupp(s, { klassId: 'b', namn: `Grupp ${i}`, elevIds: ['e1'] }).s;
    expect(klassensGrupper(s, 'b')).toHaveLength(12);
  });
});

describe('Del 313 · material och film i stället för genomgång', () => {
  it('material och film sparas per grupp och lektion, och tas bort var för sig', () => {
    const { s: s0, g, nycklar } = bygg();
    let s = sattGruppLektion(s0, { gruppId: g, amneId: 'maB', nyckel: nycklar[0], material: ' Stenciler, linjal ', film: 'Binogi: Area' });
    expect(hamtaGruppLektion(s, g, 'maB', nycklar[0])).toMatchObject({ material: 'Stenciler, linjal', film: 'Binogi: Area' });
    s = sattGruppLektion(s, { gruppId: g, amneId: 'maB', nyckel: nycklar[0], film: null });
    expect(hamtaGruppLektion(s, g, 'maB', nycklar[0])).toEqual({ gruppId: g, amneId: 'maB', nyckel: nycklar[0], material: 'Stenciler, linjal' });
    s = sattGruppLektion(s, { gruppId: g, amneId: 'maB', nyckel: nycklar[0], material: '' });
    expect(hamtaGruppLektion(s, g, 'maB', nycklar[0])).toBeNull();
  });

  it('filmen byter delen Genomgång mot Film med samma tid — klassen ändras inte', () => {
    expect(bytGenomgangMotFilm([{ namn: 'Läxförhör', minuter: 10 }, { namn: 'Genomgång', minuter: 15 }, { namn: 'Arbete', minuter: 30 }])).toEqual([{ namn: 'Läxförhör', minuter: 10 }, { namn: 'Film', minuter: 15 }, { namn: 'Arbete', minuter: 30 }]);
    const { s: s0, g, nycklar } = bygg();
    const s = sattGruppLektion(s0, { gruppId: g, amneId: 'maB', nyckel: nycklar[0], film: 'Binogi: Area' });
    const amne = s.amnen.find((a) => a.id === 'maB')!;
    const grupp = klassensGrupper(s, 'b')[0];
    const klassens = lektionensBam(s, 'Matematik', '2026-11-30', 'regular', undefined, { bokId: 'ma', kapitel: 3, avsnitt: '3.1 Omkrets och area' });
    const gb = gruppensBam(s, grupp, amne, { datum: '2026-11-30', nyckel: nycklar[0], typ: 'regular' }, klassens);
    expect(gb.film).toBe('Binogi: Area');
    if (klassens.delar !== undefined) {
      expect(gb.delar!.map((d) => d.namn)).toEqual(klassens.delar.map((d) => (/genomgång/i.test(d.namn) ? 'Film' : d.namn)));
      expect(gb.delar!.map((d) => d.minuter)).toEqual(klassens.delar.map((d) => d.minuter));
      expect(klassens.delar.some((d) => d.namn === 'Film')).toBe(false);
    }
    // Utan film följer gruppen klassen
    expect(gruppensBam(s0, grupp, amne, { datum: '2026-11-30', nyckel: nycklar[0], typ: 'regular' }, klassens)).toMatchObject({ film: null, kalla: 'klassen' });
  });

  it('gruppens planering och texten visar film och material', () => {
    const { s: s0, g, nycklar } = bygg();
    const s = sattGruppLektion(s0, { gruppId: g, amneId: 'maB', nyckel: nycklar[0], material: 'Stenciler', film: 'Binogi: Area' });
    const p = gruppensPlanering(s, g, 'maB', 3, IDAG)!;
    expect(p.lektioner[0]).toMatchObject({ material: 'Stenciler', film: 'Binogi: Area' });
    expect(p.lektioner[1]).toMatchObject({ material: null, film: null });
    const text = gruppPlaneringText(p);
    expect(text).toContain('Film i stället för genomgång: Binogi: Area');
    expect(text).toContain('Material: Stenciler');
  });
});

describe('Del 313 · individuella planeringar', () => {
  it('egen text sparas per elev och lektion och tas bort med tom text', () => {
    const { s: s0, nycklar } = bygg();
    let s = sattElevLektion(s0, { elevId: 'e1', amneId: 'maB', nyckel: nycklar[0], arbete: ' Fördjupning s. 90 ', material: 'Passare' });
    expect(hamtaElevLektion(s, 'e1', 'maB', nycklar[0])).toEqual({ elevId: 'e1', amneId: 'maB', nyckel: nycklar[0], arbete: 'Fördjupning s. 90', material: 'Passare' });
    expect(eleverMedEgenPlan(s, 'maB')).toEqual(['e1']);
    s = sattElevLektion(s, { elevId: 'e1', amneId: 'maB', nyckel: nycklar[0], arbete: null });
    expect(hamtaElevLektion(s, 'e1', 'maB', nycklar[0])).toEqual({ elevId: 'e1', amneId: 'maB', nyckel: nycklar[0], material: 'Passare' });
    s = sattElevLektion(s, { elevId: 'e1', amneId: 'maB', nyckel: nycklar[0], material: '' });
    expect(s.elevLektioner).toEqual([]);
    expect(() => sattElevLektion(s, { elevId: 'finns-inte', amneId: 'maB', nyckel: nycklar[0], arbete: 'x' })).toThrow('Eleven finns inte.');
  });

  it('egen text går först, sedan elevens grupp, sedan klassens plan med notisen om anpassad nivå', () => {
    const { s: s0, g, nycklar } = bygg();
    let s = sattElevLektion(s0, { elevId: 'e2', amneId: 'maB', nyckel: nycklar[0], arbete: 'Eget häfte' });
    s = sattGruppLektion(s, { gruppId: g, amneId: 'maB', nyckel: nycklar[1], arbete: 'Gruppens stencil', material: 'Stencil B' });
    // Omar (i Grupp 1): egen plan på lektion 1, gruppens text på lektion 2
    expect(elevensLektion(s, 'e2', 'maB', 0, IDAG)).toMatchObject({ arbete: 'Eget häfte', kalla: 'elev', notis: null, grupp: 'Grupp 1' });
    expect(elevensLektion(s, 'e2', 'maB', 1, IDAG)).toMatchObject({ arbete: 'Gruppens stencil', material: 'Stencil B', kalla: 'grupp', notis: null });
    // Ted (i Grupp 1): gruppens nivå på lektion 1 — ingen text skriven för lektionen, alltså notisen
    const ted = elevensLektion(s, 'e4', 'maB', 0, IDAG)!;
    expect(ted).toMatchObject({ kalla: 'grupp', grupp: 'Grupp 1', notis: ANPASSAD_NOTIS });
    expect(ted.arbete).toBe(gruppensArbete(undefined, NIVAER, MA.nivaer, 'stod').arbete);
    // Anna (ingen grupp): klassens plan med notisen
    const anna = elevensLektion(s, 'e1', 'maB', 0, IDAG)!;
    expect(anna).toMatchObject({ kalla: 'klassen', grupp: null, notis: ANPASSAD_NOTIS, extra: null });
    expect(anna.arbete).toBe(gruppensArbete(undefined, NIVAER, MA.nivaer, 'ordinarie').arbete);
    expect(ANPASSAD_NOTIS).toBe('Anpassad nivå inom samma område som klassen.');
  });

  it('elevens planering av kapitlet har samma form som gruppens, med notisen på lektioner utan egen plan', () => {
    const { s: s0, nycklar } = bygg();
    const s = sattElevLektion(s0, { elevId: 'e1', amneId: 'maB', nyckel: nycklar[0], arbete: 'Fördjupning s. 90', material: 'Passare' });
    const p = elevensPlanering(s, 'e1', 'maB', 3, IDAG)!;
    expect(p).toMatchObject({ grupp: 'Anna Berg', klass: '8B', kapitelNr: 3 });
    expect(p.lektioner[0]).toMatchObject({ arbete: 'Fördjupning s. 90', egen: true, material: 'Passare', notis: null });
    expect(p.lektioner[1]).toMatchObject({ egen: false, notis: ANPASSAD_NOTIS });
    expect(gruppPlaneringText(p)).toContain(ANPASSAD_NOTIS);
    expect(elevensPlanering(s, 'e1', 'maB', 99, IDAG)).toBeNull();
    expect(elevensPlanering(s, 'finns-inte', 'maB', 3, IDAG)).toBeNull();
  });
});

describe('Del 313 · veckans förberedelser måndag–fredag', () => {
  function medAllt() {
    const { s: s0, g, nycklar } = bygg();
    let s = sattGruppLektion(s0, { gruppId: g, amneId: 'maB', nyckel: nycklar[0], material: 'Stenciler', film: 'Binogi: Area' });
    s = sattElevLektion(s, { elevId: 'e1', amneId: 'maB', nyckel: nycklar[1], arbete: 'Fördjupning s. 90', material: 'Passare' });
    s = sparaStudioStod(s, { amneId: 'maB', elevIds: ['e3'], dag: 1, start: '10:50', fran: '11:00', till: '11:30' }).s;
    s = laggTillAnpassning(s, { elevId: 'e4', amneId: 'maB', text: 'Sitter längst fram', datum: '2026-11-30' }).s;
    return s;
  }

  it('mobilens pass bär gruppens material och film och eleverna med egen plan', () => {
    const s = medAllt();
    const [man] = mobilDag(s, 'la', '2026-11-30', IDAG);
    expect(man.grupper[0]).toMatchObject({ namn: 'Grupp 1', niva: 'stod', material: 'Stenciler', film: 'Binogi: Area', egetPaLektionen: true, egetArbete: false });
    expect(man.grupper[0].tider!.some((t) => /Film/.test(t))).toBe(true);
    expect(man.individer).toEqual([]);
    const [ons] = mobilDag(s, 'la', '2026-12-02', IDAG);
    expect(ons.individer).toMatchObject([{ elevId: 'e1', namn: 'Anna Berg', arbete: 'Fördjupning s. 90', material: 'Passare' }]);
    expect(ons.grupper[0]).toMatchObject({ material: null, film: null, egetPaLektionen: false });
  });

  it('veckan visar grupp, egen plan, studio och anpassning på rätt dag', () => {
    const s = medAllt();
    const dagar = veckansForberedelser(s, 'la', '2026-11-30', IDAG);
    expect(dagar.map((d) => d.datum)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
    const man = dagar[0].pass[0];
    expect(man).toMatchObject({ start: '10:50', amnesNamn: 'Matematik', klassId: 'b', klassNamn: '8B' });
    // Del 317: matematikens lektioner har en startuppgift att skriva ut — den står först (prövas i del317)
    expect(man.punkter.map((p) => p.typ)).toEqual(['utskrift', 'grupp', 'studio', 'anpassning']);
    const punkter = man.punkter.slice(1);
    expect(punkter[0]).toMatchObject({ grupp: 'Grupp 1', text: 'Film i stället för genomgång: Binogi: Area · Material: Stenciler' });
    expect(punkter[0].elever.map((e) => e.namn)).toEqual(['Omar Ali', 'Ted Testsson']);
    expect(punkter[1]).toMatchObject({ text: 'Studio 11:00–11:30' });
    expect(punkter[1].elever.map((e) => e.elevId)).toEqual(['e3']);
    expect(punkter[2]).toMatchObject({ text: 'Sitter längst fram' });
    const ons = dagar[2].pass[0];
    expect(ons.punkter.map((p) => p.typ)).toEqual(['utskrift', 'elev', 'anpassning']);
    expect(ons.punkter[1]).toMatchObject({ grupp: null, text: 'Material: Passare · Arbete: Fördjupning s. 90' });
    expect(dagar.map(antalForberedelser)).toEqual([4, 0, 3, 0, 0]);
    // Nycklarna är olika, så att punkterna kan kryssas var för sig
    const nycklar = dagar.flatMap((d) => d.pass.flatMap((p) => p.punkter.map((x) => x.nyckel)));
    expect(new Set(nycklar).size).toBe(nycklar.length);
  });

  it('en grupp utan något eget på lektionen ger ingen punkt', () => {
    const { s } = bygg();
    const [man] = mobilDag(s, 'la', '2026-11-30', IDAG);
    // Del 317: startuppgiften att skriva ut är ingen grupp-punkt
    expect(passetsForberedelser(man).map((p) => p.typ)).toEqual(['utskrift']);
  });

  it('på lördag och söndag förbereds nästa vecka', () => {
    expect(forberedVecka('2026-12-02')).toBe('2026-11-30');
    expect(forberedVecka('2026-12-04')).toBe('2026-11-30');
    expect(forberedVecka('2026-12-05')).toBe('2026-12-07');
    expect(forberedVecka('2026-12-06')).toBe('2026-12-07');
  });
});
