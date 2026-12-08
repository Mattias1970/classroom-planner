/**
 * Del 315 · Elevgrupper: en stödgrupp som automatiskt tar med eleverna i Riskzon (Resultat → Trendkluster) —
 * i varje ämne de som är i Riskzon i just det ämnet. Urvalet räknas ur resultaten varje gång och sparas aldrig.
 */
import { describe, expect, it } from 'vitest';
import {
  STODGRUPP_NAMN, autoRiskzonGrupper, automatiskaElevIds, bokFromImport, eleverIResultatgrupp, elevensGrupper, gruppensElevIdsI, gruppensElever, gruppensNiva, gruppensResultatgrupper, importeraResultat,
  klassensGrupper, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilDag, registreraPlanering, resetIdRaknare, riskzonGrupp, sattGruppElevIAmne,
  skapaRiskzonGrupp, sparaBok, sparaGrupp, taBortGrupp, tomStruktur, type Struktur,
} from '../src/index.js';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [
    { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
    { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12', två: '13–24', tre: '25–30' },
  ] },
}));

/**
 * 8B med fyra elever: i matematik är Omar i Riskzon (Anna stigande, Pia stabil, Ted utan resultat); i biologi är
 * Pia i Riskzon. 8A har en elev och inga resultat.
 */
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
  s = registreraPlanering(s, { id: 'p-maB', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  const imp = (amneId: string, kalla: 'socrative-laxforhor' | 'socrative-exit', prov: string, datum: string, p: number[]) => {
    s = importeraResultat(s, { klassId: 'b', amneId, kalla, prov, datum, rader: [
      { namn: 'Anna Berg', poang: p[0], maxPoang: 10 }, { namn: 'Omar Ali', poang: p[1], maxPoang: 10 }, { namn: 'Pia Provlund', poang: p[2], maxPoang: 10 }] }).s;
  };
  imp('maB', 'socrative-exit', 'E1', '2026-12-02', [6, 3, 9]);
  imp('maB', 'socrative-laxforhor', 'L1', '2026-12-07', [7, 4, 10]);
  imp('maB', 'socrative-exit', 'E2', '2026-12-07', [8, 4, 10]);
  imp('maB', 'socrative-laxforhor', 'L2', '2026-12-09', [9, 5, 10]);
  imp('maB', 'socrative-exit', 'E3', '2026-12-09', [10, 2, 10]);
  imp('biB', 'socrative-exit', 'B1', '2026-12-03', [9, 9, 3]);
  imp('biB', 'socrative-laxforhor', 'BL1', '2026-12-08', [10, 10, 4]);
  imp('biB', 'socrative-exit', 'B2', '2026-12-08', [9, 10, 2]);
  return laggInBamForslag(s, 'matematik');
}
const grupp = (s: Struktur, id: string) => klassensGrupper(s, 'b').find((g) => g.id === id)!;
const namn = (s: Struktur, id: string, amneId?: string) => gruppensElever(s, grupp(s, id), amneId).map((e) => e.namn);

describe('Del 315 · stödgruppen med Riskzon', () => {
  it('skapas med nivå stöd och utan egna elever — Riskzon i varje ämne kommer med automatiskt', () => {
    const s0 = bygg();
    expect(eleverIResultatgrupp(s0, 'b', 'riskzon', 'maB')).toEqual(['e2']);
    expect(eleverIResultatgrupp(s0, 'b', 'riskzon', 'biB')).toEqual(['e3']);
    const { s, id, ny } = skapaRiskzonGrupp(s0, 'b');
    expect(ny).toBe(true);
    const g = grupp(s, id);
    expect(g).toMatchObject({ namn: STODGRUPP_NAMN, elevIds: [], automatisk: 'riskzon' });
    expect(gruppensNiva(g)).toBe('stod');
    expect(namn(s, id, 'maB')).toEqual(['Omar Ali']);
    expect(namn(s, id, 'biB')).toEqual(['Pia Provlund']);
    // I alla ämnen: de som är i Riskzon i något av klassens ämnen
    expect(namn(s, id)).toEqual(['Omar Ali', 'Pia Provlund']);
    expect(automatiskaElevIds(s, g, 'maB')).toEqual(['e2']);
    // Urvalet sparas inte — det räknas ur resultaten
    expect(JSON.stringify(s.planeringsGrupper)).not.toContain('e2');
    expect(riskzonGrupp(s, 'b')?.id).toBe(id);
    expect(riskzonGrupp(s, 'a')).toBeNull();
  });

  it('en klass får bara en: andra gången lämnas den befintliga tillbaka, och ett upptaget namn får en siffra', () => {
    let s = sparaGrupp(bygg(), { klassId: 'b', namn: STODGRUPP_NAMN, elevIds: ['e1'] }).s;
    const forsta = skapaRiskzonGrupp(s, 'b');
    expect(grupp(forsta.s, forsta.id).namn).toBe(`${STODGRUPP_NAMN} 2`);
    s = forsta.s;
    const andra = skapaRiskzonGrupp(s, 'b');
    expect(andra).toMatchObject({ id: forsta.id, ny: false });
    expect(andra.s).toBe(s);
  });

  it('följer resultaten: en elev som hamnar i Riskzon kommer med utan att gruppen ändras', () => {
    const { s: s0, id } = skapaRiskzonGrupp(bygg(), 'b');
    const fore = s0.planeringsGrupper;
    // Anna får tre svaga resultat i matematik och hamnar i Riskzon
    let s = s0;
    for (const [prov, datum] of [['L3', '2026-12-10'], ['L4', '2026-12-11'], ['L5', '2026-12-14']]) {
      s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla: 'socrative-laxforhor', prov, datum, rader: [{ namn: 'Anna Berg', poang: 1, maxPoang: 10 }, { namn: 'Omar Ali', poang: 3, maxPoang: 10 }, { namn: 'Pia Provlund', poang: 10, maxPoang: 10 }] }).s;
    }
    const risk = eleverIResultatgrupp(s, 'b', 'riskzon', 'maB');
    expect(risk).toContain('e1');
    expect(namn(s, id, 'maB')).toEqual(gruppensElever(s, grupp(s, id), 'maB').map((e) => e.namn));
    expect(gruppensElevIdsI(s, grupp(s, id), 'maB').sort()).toEqual([...risk].sort());
    expect(s.planeringsGrupper).toBe(fore);
  });

  it('läraren kan lägga till egna elever och ta bort en Riskzon-elev i ett enskilt ämne', () => {
    const { s: s0, id } = skapaRiskzonGrupp(bygg(), 'b');
    // Ted läggs till i alla ämnen
    let s = sparaGrupp(s0, { id, klassId: 'b', namn: STODGRUPP_NAMN, elevIds: ['e4'] }).s;
    expect(grupp(s, id).automatisk).toBe('riskzon');
    expect(namn(s, id, 'maB')).toEqual(['Omar Ali', 'Ted Testsson']);
    // Omar tas bort i matematik — men är kvar som Riskzon-elev i resultaten
    s = sattGruppElevIAmne(s, id, 'maB', 'e2', false);
    expect(namn(s, id, 'maB')).toEqual(['Ted Testsson']);
    expect(grupp(s, id).perAmne).toEqual({ maB: { med: [], utan: ['e2'] } });
    expect(namn(s, id, 'biB')).toEqual(['Pia Provlund', 'Ted Testsson']);
    // …och läggs tillbaka
    s = sattGruppElevIAmne(s, id, 'maB', 'e2', true);
    expect(namn(s, id, 'maB')).toEqual(['Omar Ali', 'Ted Testsson']);
    expect(grupp(s, id).perAmne).toBeUndefined();
    // Undantaget följer med när gruppen sparas om
    s = sattGruppElevIAmne(s, id, 'maB', 'e2', false);
    s = sparaGrupp(s, { id, klassId: 'b', namn: 'Stöd', elevIds: ['e4'] }).s;
    expect(grupp(s, id).perAmne).toEqual({ maB: { med: [], utan: ['e2'] } });
  });

  it('elevens grupper och gruppens resultatgrupper räknar med de automatiska', () => {
    const { s, id } = skapaRiskzonGrupp(bygg(), 'b');
    expect(elevensGrupper(s, 'e2', 'maB').map((g) => g.id)).toEqual([id]);
    expect(elevensGrupper(s, 'e2', 'biB')).toEqual([]);
    expect(gruppensResultatgrupper(s, grupp(s, id), 'maB', 'maB').text).toBe('Riskzon 1');
  });

  it('det automatiska urvalet kan stängas av — då behövs egna elever', () => {
    const { s: s0, id } = skapaRiskzonGrupp(bygg(), 'b');
    expect(() => sparaGrupp(s0, { id, klassId: 'b', namn: STODGRUPP_NAMN, elevIds: [], automatisk: null })).toThrow('Välj minst en elev');
    const s = sparaGrupp(s0, { id, klassId: 'b', namn: STODGRUPP_NAMN, elevIds: ['e1'], automatisk: null }).s;
    expect(grupp(s, id).automatisk).toBeUndefined();
    expect(namn(s, id, 'maB')).toEqual(['Anna Berg']);
  });

  it('en ny grupp kan få nivå och automatiskt urval direkt, och ändrar inte originalet', () => {
    const s0 = bygg();
    const fore = JSON.stringify(s0);
    const { s, id } = sparaGrupp(s0, { klassId: 'b', namn: 'Utmaning', elevIds: ['e1'], niva: 'hogre' });
    expect(grupp(s, id)).toMatchObject({ niva: 'hogre' });
    expect(grupp(s, id).automatisk).toBeUndefined();
    expect(JSON.stringify(s0)).toBe(fore);
  });

  it('mobilens lektion visar stödgruppen med Riskzon-eleverna', () => {
    const { s } = skapaRiskzonGrupp(bygg(), 'b');
    const pass = mobilDag(s, 'la', '2026-11-30', '2026-11-30').find((p) => p.amneId === 'maB')!;
    expect(pass.grupper.map((g) => `${g.namn}: ${g.elever.map((e) => e.namn).join(', ')}`)).toEqual([`${STODGRUPP_NAMN}: Omar Ali`]);
  });

  it('eleverIResultatgrupp lämnar en egen lista varje gång', () => {
    const s = bygg();
    const a = eleverIResultatgrupp(s, 'b', 'riskzon', 'maB');
    a.push('falsk');
    expect(eleverIResultatgrupp(s, 'b', 'riskzon', 'maB')).toEqual(['e2']);
  });
});

describe('Del 315 · Riskzon-eleverna läggs in automatiskt', () => {
  it('varje klass med elever och ämnen får en stödgrupp — 8A har inget ämne och får ingen', () => {
    const s0 = bygg();
    const r = autoRiskzonGrupper(s0);
    expect(r.skapade.map((x) => x.klassId)).toEqual(['b']);
    expect(r.forslag).toEqual([]);
    expect(riskzonGrupp(r.s, 'b')?.namn).toBe(STODGRUPP_NAMN);
    // Idempotent
    const igen = autoRiskzonGrupper(r.s);
    expect(igen.s).toBe(r.s);
    expect(igen.skapade).toEqual([]);
  });

  it('en klass som redan har en egen grupp på stödnivå får ett förslag i stället för en grupp till', () => {
    const { s: s0, id } = sparaGrupp(bygg(), { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2'] });
    const r = autoRiskzonGrupper(s0);
    expect(r.skapade).toEqual([]);
    expect(r.forslag).toEqual([{ klassId: 'b', gruppId: id }]);
    expect(r.s).toBe(s0);
    // En grupp på högre nivå hindrar inte
    const { s: s1 } = sparaGrupp(bygg(), { klassId: 'b', namn: 'Utmaning', elevIds: ['e1'], niva: 'hogre' });
    expect(autoRiskzonGrupper(s1).skapade.map((x) => x.klassId)).toEqual(['b']);
  });

  it('tar läraren bort stödgruppen, eller stänger av urvalet, skapas den inte igen av sig själv', () => {
    const r = autoRiskzonGrupper(bygg());
    const id = r.skapade[0].gruppId;
    const borta = taBortGrupp(r.s, id);
    expect(borta.riskzonGruppAv).toEqual(['b']);
    expect(autoRiskzonGrupper(borta).skapade).toEqual([]);
    const avstangd = sparaGrupp(r.s, { id, klassId: 'b', namn: STODGRUPP_NAMN, elevIds: ['e2'], automatisk: null }).s;
    expect(avstangd.riskzonGruppAv).toEqual(['b']);
    expect(autoRiskzonGrupper(avstangd).skapade).toEqual([]);
    // Läraren skapar den själv igen: då får appen sköta den igen
    const tillbaka = skapaRiskzonGrupp(borta, 'b');
    expect(tillbaka.ny).toBe(true);
    expect(tillbaka.s.riskzonGruppAv).toBeUndefined();
  });

  it('en vanlig grupp som tas bort påverkar inte stödgruppen', () => {
    const { s: s0, id } = sparaGrupp(bygg(), { klassId: 'b', namn: 'Utmaning', elevIds: ['e1'], niva: 'hogre' });
    expect(taBortGrupp(s0, id).riskzonGruppAv).toBeUndefined();
  });
});
