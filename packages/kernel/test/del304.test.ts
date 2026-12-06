/**
 * Del 304 · Schemat som kalender: zoomnivåerna, vad en nivå visar runt fokus, zoom och bläddring, och passen i ett intervall.
 */
import { describe, expect, it } from 'vitest';
import {
  SCHEMA_NIVAER, arSchemaNiva, bokFromImport, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilKalender, registreraPlanering, resetIdRaknare, schemaBladdra,
  schemaOmfang, schemaZooma, sparaBok, tomStruktur, type SchemaNiva, type Struktur,
} from '../src/index.js';

const LA = { start: '2026-08-17', slut: '2027-06-11' };
const ONS = '2026-12-02';

describe('Del 304 · nivåerna', () => {
  it('från en dag till läsåret', () => {
    expect(SCHEMA_NIVAER).toEqual(['d1', 'd2', 'd3', 'd4', 'v1', 'v2', 'v3', 'm1', 'm2', 'm3', 'termin', 'lasar']);
    expect([arSchemaNiva('v1'), arSchemaNiva('vecka'), arSchemaNiva(3)]).toEqual([true, false, false]);
  });

  it('dagar och veckor som tidsschema, tre veckor och mer som rutnät med en rad per vecka', () => {
    const o = (n: SchemaNiva, f = ONS) => schemaOmfang(n, f, LA);
    expect([o('v1').fran, o('v1').till, o('v1').vy, o('v1').dagar.length]).toEqual(['2026-11-30', '2026-12-04', 'tid', 5]);
    expect(o('d3', '2026-12-03').dagar).toEqual(['2026-12-03', '2026-12-04', '2026-12-07']);       // över helgen
    expect(o('d1', '2026-12-05').dagar).toEqual(['2026-12-07']);                                   // lördag → måndag
    expect([o('v2').dagar.length, o('v2').vy, o('v3').vy, o('v3').veckor.length]).toEqual([10, 'tid', 'manad', 3]);
    const m = o('m1');
    expect([m.fran, m.till, m.dagar[0], m.veckor.length, m.veckor[0].nr]).toEqual(['2026-12-01', '2026-12-31', '2026-12-01', 5, 49]);
    expect(m.veckor[0].dagar.map((d) => d.i)).toEqual([false, true, true, true, true]);              // måndag 30/11 hör till november
    expect([o('m3').fran, o('m3').till]).toEqual(['2026-12-01', '2027-02-28']);
    expect([o('termin').fran, o('termin').till]).toEqual(['2026-08-17', '2026-12-31']);
    expect([o('termin', '2027-02-01').fran, o('termin', '2027-02-01').till]).toEqual(['2027-01-01', '2027-06-11']);
    expect([o('lasar').fran, o('lasar').till, o('lasar').veckor.length]).toEqual(['2026-08-17', '2027-06-11', 43]);
  });
});

describe('Del 304 · zoom och bläddring', () => {
  it('zoomar man in försvinner en dag i taget och i dag stannar i bilden', () => {
    let z = { niva: 'v1' as SchemaNiva, fokus: ONS };
    const steg: string[][] = [];
    for (let i = 0; i < 5; i += 1) { z = schemaZooma(z.niva, z.fokus, 1, ONS, LA); steg.push(schemaOmfang(z.niva, z.fokus, LA).dagar); }
    expect(steg).toEqual([
      ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'],
      ['2026-12-02', '2026-12-03', '2026-12-04'],
      ['2026-12-02', '2026-12-03'],
      ['2026-12-02'],
      ['2026-12-02'],                                                                               // en dag är minst
    ]);
    // en vecka utan i dag: dagarna börjar på måndagen
    expect(schemaZooma('v1', '2026-12-09', 1, ONS, LA)).toEqual({ niva: 'd4', fokus: '2026-12-07' });
  });

  it('zoomar man ut kommer fler dagar, veckor, månader, terminen och läsåret', () => {
    let z = { niva: 'd1' as SchemaNiva, fokus: ONS };
    const nivaer: string[] = [];
    for (let i = 0; i < 12; i += 1) { z = schemaZooma(z.niva, z.fokus, -1, ONS, LA); nivaer.push(z.niva); }
    expect(nivaer).toEqual(['d2', 'd3', 'd4', 'v1', 'v2', 'v3', 'm1', 'm2', 'm3', 'termin', 'lasar', 'lasar']);
    expect(schemaOmfang(z.niva, z.fokus, LA).dagar).toContain(ONS);
  });

  it('bläddra ett omfång i taget — läsåret står still', () => {
    expect(schemaBladdra('d3', ONS, 1, LA)).toBe('2026-12-07');
    expect(schemaBladdra('d1', '2026-11-30', -1, LA)).toBe('2026-11-27');
    expect(schemaBladdra('v1', ONS, 1, LA)).toBe('2026-12-07');
    expect(schemaBladdra('v2', ONS, -1, LA)).toBe('2026-11-16');
    expect(schemaBladdra('m1', ONS, 1, LA)).toBe('2027-01-01');
    expect(schemaBladdra('m3', '2027-01-15', -1, LA)).toBe('2026-10-01');
    expect(schemaBladdra('termin', ONS, 1, LA)).toBe('2027-01-01');
    expect(schemaBladdra('termin', '2027-03-01', -1, LA)).toBe('2026-08-17');
    expect(schemaBladdra('lasar', ONS, 1, LA)).toBe(ONS);
  });
});

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [{ id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10' }, { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12' }, { id: 3, type: 'regular', avsnitt: '3.3 Volym', del: 1, ett: '1–8' }] },
}));
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  return registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
}

describe('Del 304 · passen i kalendern', () => {
  it('per datum inom intervallet, med lektionen och ämnets färger', () => {
    const k = mobilKalender(bygg(), 'la', '2026-11-30', '2026-12-04', ONS);
    expect([...k.keys()]).toEqual(['2026-11-30', '2026-12-02']);
    expect(k.get(ONS)!.map((p) => [p.start, p.slut, p.klassNamn, p.amnesNamn, p.avsnitt, p.amneId])).toEqual([['08:25', '09:15', '8B', 'Matematik', '3.2 Cirkelns area', 'maB']]);
    expect(k.get(ONS)![0].amnesFarg).toMatch(/^#/);
    expect(mobilKalender(bygg(), 'la', '2026-12-01', '2026-12-01', ONS).size).toBe(0);
  });
});
