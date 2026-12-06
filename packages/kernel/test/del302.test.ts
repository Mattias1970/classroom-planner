/**
 * Del 302 · Veckans schema i mobilen: måndagen i en vecka, datum framåt och bakåt, och veckans pass dag för dag.
 */
import { describe, expect, it } from 'vitest';
import {
  bokFromImport, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilVecka, plusDagar, registreraPlanering, resetIdRaknare, sparaBok, tomStruktur, veckansMandag, type Struktur,
} from '../src/index.js';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [{ id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10' }, { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12' }] },
}));

/** 8B Matematik mån 10:50 och ons 08:25 från mån 30/11. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  return registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
}

describe('Del 302 · veckan', () => {
  it('måndagen i veckan, också över månads- och årsskiften', () => {
    expect(['2026-12-02', '2026-11-30', '2026-12-06', '2027-01-01', '2026-12-28'].map(veckansMandag)).toEqual(['2026-11-30', '2026-11-30', '2026-11-30', '2026-12-28', '2026-12-28']);
    expect([plusDagar('2026-11-30', 7), plusDagar('2026-11-30', -7), plusDagar('2026-12-31', 1)]).toEqual(['2026-12-07', '2026-11-23', '2027-01-01']);
  });

  it('måndag till fredag med sina pass, också dagarna utan pass', () => {
    const v = mobilVecka(bygg(), 'la', '2026-11-30', '2026-12-02');
    expect(v.map((d) => [d.datum, d.pass.map((p) => `${p.start} ${p.klassNamn} ${p.amnesNamn}: ${p.lektion}`)])).toEqual([
      ['2026-11-30', ['10:50 8B Matematik: 3.1 Omkrets och area']],
      ['2026-12-01', []],
      ['2026-12-02', ['08:25 8B Matematik: 3.2 Cirkelns area']],
      ['2026-12-03', []],
      ['2026-12-04', []],
    ]);
    // En annan vecka börjar på sin måndag och har alltid fem dagar
    expect(mobilVecka(bygg(), 'la', '2026-12-07', '2026-12-02').map((d) => d.datum)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11']);
  });
});
