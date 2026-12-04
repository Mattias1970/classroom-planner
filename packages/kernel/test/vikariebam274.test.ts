/**
 * Del 274 · Vikarie har sin egen BAM-mall: den väljs per ämnesgrupp från ett datum (eller för ett kapitel), används
 * aldrig på lärarens egna lektioner och ger passets tider i vikarieplaneringen.
 */
import { describe, expect, it } from 'vitest';
import {
  BAM_TYPER, BAM_VALFALT, bamMallarFor, bokFromImport, laggInBamForslag, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, lektionensBam, mallensTyp, registreraPlanering,
  resetIdRaknare, sattBamOmfang, sattBamVal, sparaBok, taBortBamMall, tomStruktur, vikarieBam, vikarieText, vikarieplanering, type Struktur,
} from '../src/index.js';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [{ id: 1, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12', två: '13–24', tre: '25–30' }, { id: 2, type: 'regular', avsnitt: '3.3 Volym', del: 1, ett: '1–9', två: '10–18', tre: '19–24' }] },
}));
/** Tisdag 1/12 2026: 8A matematik 08:25–09:15 och 8B svenska 10:00–11:00 (utan bok och planering). */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(laggTillKlass(s, { id: 'a', tjanstId: 'tj', namn: '8A' }), { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'maA', klassId: 'a', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 2, start: '08:25', slut: '09:15' }] });
  s = laggTillAmne(s, { id: 'svB', klassId: 'b', namn: 'Svenska', schema: [{ dag: 2, start: '10:00', slut: '11:00' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maA', bokId: 'ma', skapad: '2026-11-01' });
  return laggInBamForslag(laggInBamForslag(s, 'matematik'), 'no');
}
const mall = (s: Struktur, grupp: 'matematik' | 'no', namn: string) => bamMallarFor(s, grupp).find((m) => m.namn === namn)!.id;
const TIS = '2026-12-01';

describe('Del 274 · vikariens egen mall', () => {
  it('finns bland förslagen för matematik och NO, som en egen lektionstyp', () => {
    const s = bygg();
    expect(BAM_TYPER).toEqual(['teori', 'diagnos', 'prov', 'laboration', 'vikarie']);
    expect(BAM_VALFALT.vikarie).toBe('vikarieMallId');
    const v = bamMallarFor(s, 'matematik').find((m) => m.namn === 'Matematik – vikarie')!;
    expect(mallensTyp(v)).toBe('vikarie');
    expect(v.delar.map((d) => `${d.namn} ${d.resten === true ? 'resten' : d.minuter}`)).toEqual(['Närvaro och instruktion 10', 'Arbete resten', 'Avslutning 5']);
    expect(bamMallarFor(s, 'no').some((m) => m.namn === 'NO – vikarie' && mallensTyp(m) === 'vikarie')).toBe(true);
  });

  it('väljs från ett datum, måste vara en vikariemall, och används aldrig på lärarens egna lektioner', () => {
    const s0 = bygg();
    const teori = mall(s0, 'matematik', 'Matematik – teorilektion'); const vik = mall(s0, 'matematik', 'Matematik – vikarie');
    expect(() => sattBamVal(s0, { grupp: 'matematik', fran: TIS, mallId: teori, vikarieMallId: teori })).toThrow('”Matematik – teorilektion” är en mall för teorilektioner — välj en mall för vikariepass.');
    expect(() => sattBamVal(s0, { grupp: 'matematik', fran: TIS, mallId: vik })).toThrow('”Matematik – vikarie” är en mall för vikariepass — välj en mall för teorilektioner.');
    expect(() => sattBamVal(s0, { grupp: 'matematik', fran: TIS, mallId: teori, vikarieMallId: mall(s0, 'no', 'NO – vikarie') })).toThrow('Välj en vikariemall ur ämnesgruppens lista.');
    const s = sattBamVal(s0, { grupp: 'matematik', fran: TIS, mallId: teori, vikarieMallId: vik });
    expect(vikarieBam(s, 'Matematik', TIS)).toMatchObject({ mall: { namn: 'Matematik – vikarie' }, mallFran: TIS, mallOmfang: null });
    expect(vikarieBam(s, 'Matematik', '2026-11-30')).toBeNull();          // före datumet
    expect(vikarieBam(s, 'Fysik', TIS)).toBeNull();                        // NO har inget val
    expect(vikarieBam(s, 'Svenska', TIS)).toBeNull();                      // ämnet har ingen mallista
    // Lärarens egna lektioner följer teorimallen — aldrig vikariemallen
    expect((['regular', 'test', 'exam', 'laboration'] as const).map((typ) => lektionensBam(s, 'Matematik', TIS, typ).mall?.namn ?? '–')).toEqual(['Matematik – teorilektion', '–', '–', '–']);
    // En vald vikariemall tas inte bort
    expect(() => taBortBamMall(s, vik)).toThrow(`Mallen är vald att gälla från ${TIS} — byt mall eller ta bort det valet först.`);
  });

  it('en vikariemall för ett kapitel går före ämnets vikariemall — och rör inte kapitlets egna lektioner', () => {
    const s0 = bygg();
    const egen = { ...bamMallarFor(s0, 'matematik').find((m) => m.namn === 'Matematik – vikarie')!, id: 'vik2', namn: 'Matematik – vikarie kort' };
    let s: Struktur = { ...s0, bamMallar: [...s0.bamMallar!, egen] };
    s = sattBamVal(s, { grupp: 'matematik', fran: TIS, mallId: mall(s, 'matematik', 'Matematik – teorilektion'), vikarieMallId: mall(s, 'matematik', 'Matematik – vikarie') });
    s = sattBamOmfang(s, { grupp: 'matematik', bokId: 'ma', kapitel: 3, delkapitel: ['3.2'], mallId: 'vik2' });
    expect(vikarieBam(s, 'Matematik', TIS, { bokId: 'ma', kapitel: 3, avsnitt: '3.2 Cirkelns area' })?.mall.namn).toBe('Matematik – vikarie kort');
    expect(vikarieBam(s, 'Matematik', TIS, { bokId: 'ma', kapitel: 3, avsnitt: '3.3 Volym' })?.mall.namn).toBe('Matematik – vikarie');
    expect(lektionensBam(s, 'Matematik', TIS, 'regular', undefined, { bokId: 'ma', kapitel: 3, avsnitt: '3.2 Cirkelns area' }).mall?.namn).toBe('Matematik – teorilektion');
  });
});

describe('Del 274 · vikarieplaneringen följer vikariemallen', () => {
  it('passets tider räknas ur mallen på passets längd; utan vald mall står inga tider', () => {
    const s0 = bygg();
    const utan = vikarieplanering(s0, 'la', TIS, TIS).dagar[0].pass;
    expect(utan.map((p) => [p.amnesNamn, p.bamMall, p.tider])).toEqual([['Matematik', null, []], ['Svenska', null, []]]);
    const s = sattBamVal(s0, { grupp: 'matematik', fran: TIS, mallId: mall(s0, 'matematik', 'Matematik – teorilektion'), vikarieMallId: mall(s0, 'matematik', 'Matematik – vikarie') });
    const plan = vikarieplanering(s, 'la', TIS, TIS);
    expect(plan.dagar[0].pass[0]).toMatchObject({ bamMall: 'Matematik – vikarie', tider: ['08:25–08:35 Närvaro och instruktion', '08:35–09:10 Arbete', '09:10–09:15 Avslutning'] });
    expect(plan.dagar[0].pass[1]).toMatchObject({ bamMall: null, tider: [] });          // svenska har ingen mallista
    // Texten: tiderna står direkt under passets rubrik
    const rader = vikarieText(plan).split('\n');
    const i = rader.indexOf('08:25 – 09:15 8A Matematik');
    expect(rader[i + 1]).toBe('Tider: 08:25–08:35 Närvaro och instruktion · 08:35–09:10 Arbete · 09:10–09:15 Avslutning');
    expect(rader[i + 2]).toBe('3.2 Geometri – Cirkelns area (kapitel 3.2)');
  });
});
