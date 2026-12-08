/**
 * Del 281 · Mobilvyn: dagens pass med tavlan, klassens och gruppernas arbete och startstödet; larmen före start
 * och slut; och resultaten per klass och ämne.
 */
import { describe, expect, it } from 'vitest';
import {
  MOBIL_STANDARD, amnesPlanFor, bamMallarFor, bokFromImport, importeraResultat, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, larmAttVisa,
  minuterFore, mobilDag, mobilInstallningar, mobilLarm, mobilNastaPass, mobilResultat, registreraPlanering, resetIdRaknare, sattGruppBam, sattGruppLektion, sparaBok, sparaGrupp,
  tomStruktur, type Struktur,
} from '../src/index.js';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [
    { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
    { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12', två: '13–24', tre: '25–30' },
    { id: 3, type: 'exam', avsnitt: 'Prov kapitel 3', del: 1 },
  ] },
}));
/**
 * 8B: Anna (stigande), Omar (riskzon), Pia (stabil), Ted (utan resultat). Matematik mån 10:50–12:00 och ons 08:25–09:15
 * från mån 30/11: 3.1 (30/11), 3.2 (2/12), prov (7/12). 8A har Matematik tis 08:25–09:15 utan planering.
 */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' }), { id: 'a', tjanstId: 'tj', namn: '8A' });
  for (const [id, namn] of [['e1', 'Anna Berg'], ['e2', 'Omar Ali'], ['e3', 'Pia Provlund'], ['e4', 'Ted Testsson']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  s = laggTillAmne(s, { id: 'maA', klassId: 'a', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 3, start: '10:00', slut: '11:00' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  const imp = (kalla: 'socrative-laxforhor' | 'socrative-exit', prov: string, datum: string, p: number[]) => {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla, prov, datum, rader: [
      { namn: 'Anna Berg', poang: p[0], maxPoang: 10 }, { namn: 'Omar Ali', poang: p[1], maxPoang: 10 }, { namn: 'Pia Provlund', poang: p[2], maxPoang: 10 }] }).s;
  };
  imp('socrative-exit', 'E1', '2026-11-23', [6, 3, 9]);
  imp('socrative-laxforhor', 'L1', '2026-11-25', [7, 4, 10]);
  imp('socrative-exit', 'E2', '2026-11-25', [8, 4, 10]);
  imp('socrative-laxforhor', 'L2', '2026-11-30', [9, 5, 10]);
  imp('socrative-exit', 'E3', '2026-11-30', [10, 2, 10]);
  return laggInBamForslag(s, 'matematik');
}
const ONS = '2026-12-02';

describe('Del 281 · dagens pass', () => {
  it('passen i tidsordning med tavlan, klassens uppgifter och eleverna i Riskzon som startstöd', () => {
    const dag = mobilDag(bygg(), 'la', ONS);
    expect(dag.map((p) => `${p.start}–${p.slut} ${p.klassNamn} ${p.amnesNamn}: ${p.lektion} (${p.typ})`)).toEqual([
      '08:25–09:15 8B Matematik: 3.2 Cirkelns area (Teori)',
      '10:00–11:00 8A Matematik: Ingen planering (Lektion)',
    ]);
    const p = dag[0];
    expect(p.tavelRubrik).toBe('Ma 08:25–09:15');
    expect(p.tavla.length).toBeGreaterThan(2);
    expect(p.tavla[0]).toMatch(/^08:25–\d\d:\d\d \S/);
    expect(p.tavla[p.tavla.length - 1]).toMatch(/–09:15 /);
    expect(p.arbete).toBe('ETT 1–12 · TVÅ 13–24 · TRE 25–30');
    expect(p.startstod).toEqual([{ elevId: 'e2', namn: 'Omar Ali', initialer: 'OA' }]);
    expect([p.grupper, p.oplanerad, p.marke, p.nyckel]).toEqual([[], false, null, `${ONS}|maB|08:25|`]);
    // Passet utan planering finns med, utan tavla
    expect(dag[1]).toMatchObject({ oplanerad: true, tavla: [], arbete: '', startstod: [], tavelRubrik: 'Ma 10:00–11:00' });
    // En dag utan pass, och provet på måndagen
    expect(mobilDag(bygg(), 'la', '2026-12-03')).toEqual([]);
    expect(mobilDag(bygg(), 'la', '2026-12-07', ONS)[0]).toMatchObject({ lektion: 'Prov kapitel 3', typ: 'Prov' });
  });

  it('planeringsgrupperna står med sitt arbete, klassens innehåll som extra och egna tider när gruppen har en egen BAM', () => {
    let s = bygg();
    const g = sparaGrupp(s, { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2', 'e4'] }); s = g.s;
    // Del 284: gruppens elever står med — Omar har samma initialer i startstödet och i gruppen
    expect(mobilDag(s, 'la', ONS)[0].grupper).toEqual([{ namn: 'Grupp 1', antal: 2, arbete: 'ETT 1–12', extra: 'TVÅ 13–24 · TRE 25–30', tider: null,
      elever: [{ elevId: 'e2', namn: 'Omar Ali', initialer: 'OA' }, { elevId: 'e4', namn: 'Ted Testsson', initialer: 'TT' }],
      niva: 'stod', material: null, film: null, egetPaLektionen: false, egetArbete: false }]);          // Del 313
    const nyckel = amnesPlanFor(s, 'maB', ONS, false)!.a[1].nyckel!;
    s = sattGruppLektion(s, { gruppId: g.id, amneId: 'maB', nyckel, arbete: 'Uppgift 1–6 med stödmall' });
    s = sattGruppBam(s, g.id, { amneId: 'maB', typ: 'teori', mallId: bamMallarFor(s, 'matematik').find((m) => m.namn === 'Matematik – räknelektion')!.id, fran: '2026-12-01' });
    const grupp = mobilDag(s, 'la', ONS)[0].grupper[0];
    expect(grupp).toMatchObject({ arbete: 'Uppgift 1–6 med stödmall', extra: 'ETT 1–12 · TVÅ 13–24 · TRE 25–30' });
    expect(grupp.tider).toEqual(['08:25–08:35 Läxförhör', '08:35–08:40 Kort repetition', '08:40–09:05 Arbete', '09:05–09:15 Exit ticket']);
  });
});

describe('Del 281 · larmen', () => {
  it('fem minuter före start och slut som standard; inställningarna flyttar och stänger av dem', () => {
    const dag = mobilDag(bygg(), 'la', ONS);
    expect(mobilLarm(dag, MOBIL_STANDARD).map((l) => `${l.tid} ${l.typ}`)).toEqual(['08:20 start', '09:10 slut', '09:55 start', '10:55 slut']);
    expect(mobilLarm(dag, { ...MOBIL_STANDARD, minStart: 10, slut: false }).map((l) => `${l.tid} ${l.typ}`)).toEqual(['08:15 start', '09:50 start']);
    expect(mobilLarm(dag, { ...MOBIL_STANDARD, start: false, slut: false })).toEqual([]);
    expect([minuterFore('08:25', 5), minuterFore('00:03', 5), minuterFore('12:00', 30)]).toEqual(['08:20', '00:00', '11:30']);
  });

  it('larmet går när klockslaget har passerats — en gång, och inte i efterhand när appen har varit stängd', () => {
    const larm = mobilLarm(mobilDag(bygg(), 'la', ONS), MOBIL_STANDARD);
    expect(larmAttVisa(larm, '08:19', [])).toBeNull();
    expect(larmAttVisa(larm, '08:20', [])).toMatchObject({ typ: 'start', tid: '08:20' });
    expect(larmAttVisa(larm, '08:22', [])).toMatchObject({ typ: 'start', tid: '08:20' });
    expect(larmAttVisa(larm, '08:22', [larm[0].nyckel])).toBeNull();          // redan visat
    expect(larmAttVisa(larm, '08:23', [])).toBeNull();                         // missat med mer än tre minuter
    expect(larmAttVisa(larm, '09:10', [larm[0].nyckel])).toMatchObject({ typ: 'slut', tid: '09:10' });
  });

  it('nästa pass är det första som inte har slutat', () => {
    const dag = mobilDag(bygg(), 'la', ONS);
    expect(mobilNastaPass(dag, '07:00')!.start).toBe('08:25');
    expect(mobilNastaPass(dag, '09:00')!.start).toBe('08:25');                // pågår
    expect(mobilNastaPass(dag, '09:15')!.start).toBe('10:00');
    expect(mobilNastaPass(dag, '11:00')).toBeNull();
  });

  it('sparade inställningar görs hela: okända fält får standardvärdet och minuterna hålls inom 1–30', () => {
    expect(mobilInstallningar(null)).toEqual(MOBIL_STANDARD);
    expect(mobilInstallningar({ minStart: 99, minSlut: 0, vaken: false, start: 'ja' })).toEqual({ ...MOBIL_STANDARD, minStart: 30, minSlut: 1, vaken: false });
  });
});

describe('Del 281 · resultaten', () => {
  it('snitt per typ, resultatgrupperna med elevernas tre senaste resultat, och de senaste testen', () => {
    const r = mobilResultat(bygg(), 'b', 'maB');
    expect(r.laxforhor).toEqual({ snitt: 75, antal: 2 });
    expect(r.exit).toEqual({ snitt: 69, antal: 3 });
    expect(r.kluster.map((k) => `${k.namn}: ${k.elever.map((e) => `${e.namn} ${e.senaste.join('/')}`).join(', ')}`)).toEqual([
      // Del 298: bollarnas ordning — grön, blå, brunorange, röd och diamanten
      'Stigande: Anna Berg 80/90/100', 'Stabil: Pia Provlund 100/100/100', 'Ojämn utveckling: ', 'Riskzon: Omar Ali 40/50/20', 'Utmärkt: ',
    ]);
    expect(r.senaste.map((t) => `${t.datum} ${t.prov} ${t.snitt} % (${t.antal})`)).toEqual([
      '2026-11-30 E3 73 % (3)', '2026-11-30 L2 80 % (3)', '2026-11-25 E2 73 % (3)', '2026-11-25 L1 70 % (3)', '2026-11-23 E1 60 % (3)',
    ]);
    expect(mobilResultat(bygg(), 'a', 'maA')).toMatchObject({ laxforhor: { snitt: null, antal: 0 }, senaste: [] });
  });
});
