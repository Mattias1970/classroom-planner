/**
 * Del 314 · Lektionskortet i block: momenten i tidslinjen, blocken inför lektionen, grupperna som Grön/Blå/Röd
 * och materialet i veckans förberedelser.
 */
import { describe, expect, it } from 'vitest';
import {
  GRUPP_NIVA_NAMN, amnesPlanFor, bokFromImport, hamtaLektionsplan, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillMoment, laggTillSkolar, laggTillTjanst,
  dagensUtskrifter, lektionIKapitel, lektionensBam, lektionensGrupper, lektionensMal, lektionensMoment, mobilDag, momentAttLaggaTill, momentTyp, passetsForberedelser, utskriftLarm, registreraPlanering, resetIdRaknare,
  sattGruppLektion, sattGruppNiva, sattLektionsplan, sattMomentText, sidoblocken, sparaBok, sparaGrupp, startuppgiftNamn, taBortMoment, tomStruktur,
  type BamDel, type Struktur,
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

function bygg(): { s: Struktur; g: string } {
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
  return { s: r.s, g: r.id };
}

const BAM: BamDel[] = [
  { namn: 'Startuppgift', minuter: 10 }, { namn: 'Läxförhör', minuter: 10 }, { namn: 'Genomgång', minuter: 15 },
  { namn: 'Arbete', minuter: 20 }, { namn: 'Exit ticket', minuter: 10 }, { namn: 'Avslutning', minuter: 5 },
];

describe('Del 314 · momenten i tidslinjen', () => {
  it('delarnas namn blir momenttyper', () => {
    expect(['Startuppgift', 'Läxförhör', 'Film', 'Genomgång', 'Arbete', 'Exit ticket', 'Avslutning', 'Laboration', 'Magma', 'Instruktion', 'Prov', 'Diskussion'].map(momentTyp))
      .toEqual(['startuppgift', 'laxforhor', 'film', 'genomgang', 'arbete', 'exit', 'avslutning', 'laboration', 'magma', 'instruktion', 'prov', 'annat']);
  });

  it('momenten får klockslag i ordning och behåller sin plats bland delarna, också efter en del med 0 minuter', () => {
    const delar: BamDel[] = [{ namn: 'Startuppgift', minuter: 10 }, { namn: 'Film', minuter: 0 }, { namn: 'Genomgång', minuter: 15, text: ' Cirkelns area ' }, { namn: 'Arbete', minuter: 10, resten: true }];
    const m = lektionensMoment({ typ: 'regular' }, '09:40', '10:50', delar);
    expect(m.map((x) => [x.index, x.typ, x.start, x.slut, x.minuter])).toEqual([[0, 'startuppgift', '09:40', '09:50', 10], [2, 'genomgang', '09:50', '10:05', 15], [3, 'arbete', '10:05', '10:50', 45]]);
    expect(m[1].text).toBe('Cirkelns area');
    // Utan sparade delar: appens standard, utan plats bland delarna
    const std = lektionensMoment({ typ: 'regular' }, '09:00', '10:00');
    expect(std.map((x) => [x.namn, x.index])).toEqual([['Läxförhör', null], ['Genomgång', null], ['Arbete', null], ['Exit ticket', null]]);
    expect(lektionensMoment({ typ: 'exam' }, '09:00', '10:00').map((x) => x.typ)).toEqual(['instruktion', 'prov']);
  });

  it('ett nytt moment hamnar på sin plats och tar sin tid från arbetet', () => {
    const film = laggTillMoment(BAM, { namn: 'Film', minuter: 10, ikon: '🎬' });
    expect(film.map((d) => d.namn)).toEqual(['Startuppgift', 'Läxförhör', 'Film', 'Genomgång', 'Arbete', 'Exit ticket', 'Avslutning']);
    expect(film.find((d) => d.namn === 'Arbete')!.minuter).toBe(10);
    expect(film.reduce((a, d) => a + d.minuter, 0)).toBe(70);
    const magma = laggTillMoment(BAM, { namn: 'Magma', minuter: 10 });
    expect(magma.map((d) => d.namn).slice(-3)).toEqual(['Magma', 'Exit ticket', 'Avslutning']);
    const start = laggTillMoment(BAM.slice(1), { namn: 'Startuppgift', minuter: 10 });
    expect(start[0].namn).toBe('Startuppgift');
    // Arbetet krymper aldrig under fem minuter — då blir lektionen längre än passet
    const lang = laggTillMoment(BAM, { namn: 'Laboration', minuter: 20 });
    expect(lang.find((d) => d.namn === 'Arbete')!.minuter).toBe(20);
    // Med en del som tar resten tas tiden därifrån av sig själv
    const resten = laggTillMoment(BAM.map((d) => (d.namn === 'Arbete' ? { ...d, resten: true } : d)), { namn: 'Film', minuter: 10 });
    expect(resten.find((d) => d.namn === 'Arbete')!.minuter).toBe(20);
    // Originalet ändras inte
    expect(BAM.find((d) => d.namn === 'Arbete')!.minuter).toBe(20);
  });

  it('med passets längd kortas det nya momentet så att arbetet som tar resten får minst fem minuter', () => {
    const mall = BAM.map((d) => (d.namn === 'Arbete' ? { ...d, minuter: 0, resten: true } : d));
    // 70 minuter: de fasta delarna tar 50, så arbetet har 20 — en film på 10 får plats
    expect(laggTillMoment(mall, { namn: 'Film', minuter: 10 }, 70).find((d) => d.namn === 'Film')!.minuter).toBe(10);
    // 60 minuter: arbetet har 10 — filmen får 5 så att arbetet behåller 5
    const kort = laggTillMoment(mall, { namn: 'Film', minuter: 10 }, 60);
    expect(kort.find((d) => d.namn === 'Film')!.minuter).toBe(5);
    expect(lektionensMoment({ typ: 'regular' }, '09:00', '10:00', kort).find((m) => m.typ === 'arbete')!.minuter).toBe(5);
    // Ingen tid över: momentet får ändå fem minuter (kortet varnar för arbetet)
    expect(laggTillMoment(mall, { namn: 'Film', minuter: 10 }, 50).find((d) => d.namn === 'Film')!.minuter).toBe(5);
  });

  it('ett borttaget moment ger tillbaka sin tid till arbetet; texten på ett moment kan ändras och tas bort', () => {
    const utan = taBortMoment(BAM, 0);
    expect(utan.map((d) => d.namn)).toEqual(['Läxförhör', 'Genomgång', 'Arbete', 'Exit ticket', 'Avslutning']);
    expect(utan.find((d) => d.namn === 'Arbete')!.minuter).toBe(30);
    const text = sattMomentText(BAM, 0, '  Kap 3 - Start Lektion 4 ');
    expect(text[0]).toEqual({ namn: 'Startuppgift', minuter: 10, text: 'Kap 3 - Start Lektion 4' });
    expect(sattMomentText(text, 0, '')[0]).toEqual({ namn: 'Startuppgift', minuter: 10 });
  });

  it('momenten som kan läggas till är de som saknas — startuppgiften bara i matematik', () => {
    const m = lektionensMoment({ typ: 'regular' }, '09:40', '10:50', BAM);
    expect(momentAttLaggaTill(m, true).map((x) => x.namn)).toEqual(['Film', 'Magma', 'Laboration', 'Diskussion']);
    const std = lektionensMoment({ typ: 'regular' }, '09:00', '10:00');
    expect(momentAttLaggaTill(std, false).map((x) => x.namn)).toEqual(['Film', 'Magma', 'Laboration', 'Diskussion']);
    expect(momentAttLaggaTill(std, true).map((x) => x.namn)).toContain('Startuppgift');
  });

  it('startuppgiftens dokument heter efter lektionens nummer inom kapitlet', () => {
    const plan = [{ kapitel: 2 }, { kapitel: 3 }, { kapitel: 3 }, { kapitel: 3 }, { kapitel: 3 }];
    expect(lektionIKapitel(plan, 4)).toBe(4);
    expect(lektionIKapitel(plan, 0)).toBe(1);
    expect(startuppgiftNamn(3, lektionIKapitel(plan, 4))).toBe('Kap 3 - Start Lektion 4');
  });
});

describe('Del 314 · blocken inför lektionen', () => {
  const lektion = { typ: 'regular' as const, mal: '', sammanfattning: '' };
  const lp = (x: object) => ({ id: 'lp', amneId: 'a', lektionsIndex: 0, ...x });
  const m = lektionensMoment({ typ: 'regular' }, '09:40', '10:50', BAM);

  it('bara block med innehåll visas; tomma kan öppnas — utom filmer och Magma, som läggs till som moment', () => {
    const tom = sidoblocken(lektion, null, m, []);
    expect(tom.visade).toEqual([]);
    expect(tom.tomma).toEqual(['mal', 'begrepp', 'sammanfattning', 'flipp', 'laboration', 'material', 'anteckning']);
    const fylld = sidoblocken(lektion, lp({ flippFilm: 'https://binogi.se/x', material: 'Passare', filmer: ['Area|https://x'], magma: ' ' }), m, ['radie']);
    expect(fylld.visade).toEqual(['begrepp', 'flipp', 'filmer', 'material']);
    expect(fylld.tomma).toEqual(['mal', 'sammanfattning', 'laboration', 'anteckning']);
  });

  it('laboration, filmer och Magma står i tidslinjen när lektionen har ett sådant moment', () => {
    const med = lektionensMoment({ typ: 'regular' }, '09:40', '10:50', [...BAM.slice(0, 3), { namn: 'Film', minuter: 5 }, { namn: 'Laboration', minuter: 10 }, { namn: 'Magma', minuter: 5 }, ...BAM.slice(3)]);
    const b = sidoblocken(lektion, lp({ labFraga: 'Hur?', filmer: ['A|https://a'], magma: 'https://magma' }), med, []);
    expect(b.visade).toEqual([]);
    expect(b.tomma).not.toContain('laboration');
    expect(sidoblocken({ ...lektion, typ: 'laboration' }, null, m, []).tomma).not.toContain('laboration');
  });

  it('målet: kortets ”Vad ska vi lära oss”, kortets mål eller bokens mål', () => {
    expect(lektionensMal({ mal: 'Bokens mål' }, null)).toBe('Bokens mål');
    expect(lektionensMal({ mal: 'Bokens mål' }, lp({ mal: 'Kortets mål' }))).toBe('Kortets mål');
    expect(lektionensMal({ mal: 'Bokens mål' }, lp({ mal: 'Kortets mål', laraOss: 'Tavlans mål' }))).toBe('Tavlans mål');
    expect(lektionensMal({ mal: '—' }, null)).toBe('');
  });
});

describe('Del 314 · grupperna som Grön, Blå och Röd, och materialet i förberedelserna', () => {
  it('nivåerna heter som färgerna', () => {
    expect(GRUPP_NIVA_NAMN).toEqual({ stod: 'Grön', ordinarie: 'Blå', hogre: 'Röd' });
  });

  it('lektionens grupper har sin nivå, sina elever på passet och det som skiljer dem från klassen', () => {
    let { s, g } = bygg();
    s = sattGruppNiva(s, g, 'hogre');
    const plan = amnesPlanFor(s, 'maB', IDAG, false)!.a;
    const rad = plan[1];
    s = sattGruppLektion(s, { gruppId: g, amneId: 'maB', nyckel: rad.nyckel!, material: 'Stencil', film: 'Cirkelns area' });
    const amne = s.amnen.find((a) => a.id === 'maB')!;
    const lb = lektionensBam(s, 'Matematik', rad.datum, rad.lektion.typ, undefined, { bokId: 'ma', kapitel: 3, avsnitt: rad.lektion.avsnitt });
    const [grupp] = lektionensGrupper(s, amne, MA, rad, 1, null, lb);
    expect(grupp).toMatchObject({ namn: 'Grupp 1', niva: 'hogre', antal: 2, film: 'Cirkelns area', material: 'Stencil', egetArbete: false });
    expect(grupp.arbete).toContain('25–30');
    expect(grupp.tider?.some((t) => t.endsWith('Film'))).toBe(true);
    // Grupp B har inga av gruppens elever
    expect(lektionensGrupper(s, amne, MA, rad, 1, null, lb, 'B')).toEqual([]);
  });

  it('materialet på lektionskortet står i veckans förberedelser för hela klassen', () => {
    let { s } = bygg();
    const [man0] = mobilDag(s, 'la', '2026-11-30', IDAG);
    // Del 317 · matematiklektionen har startuppgiften att skriva ut — den står först, före materialet
    const utskrift = { nyckel: `${man0.nyckel}|utskrift|Kap 3 - Start Lektion 1`, typ: 'utskrift', grupp: null, elever: [], text: 'Startuppgift Kap 3 - Start Lektion 1: grön 2 · blå 2' };
    expect(passetsForberedelser(man0)).toEqual([utskrift]);
    s = sattLektionsplan(s, { ...(hamtaLektionsplan(s, 'maB', 0) ?? { id: 'lp1', amneId: 'maB', lektionsIndex: 0 }), material: ' Passare och snören ' });
    const [man] = mobilDag(s, 'la', '2026-11-30', IDAG);
    expect(man.material).toBe('Passare och snören');
    expect(passetsForberedelser(man)).toEqual([utskrift, { nyckel: `${man.nyckel}|lektion`, typ: 'lektion', grupp: 'Klassen', elever: [], text: 'Material: Passare och snören' }]);
    // Del 317 · utskriftslistan och morgonens påminnelse tar med lektionens material (påminnelsen utan materialets text)
    expect(dagensUtskrifter(s, 'la', '2026-11-30', IDAG)[0].material).toEqual([{ grupp: 'Klassen', text: 'Passare och snören' }]);
    expect(utskriftLarm([man], '2026-11-30', '07:30')!.text).toBe('10:50 8B Ma · Kap 3 - Start Lektion 1 (grön 2 · blå 2) · material till klassen');
  });
});
