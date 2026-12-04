/**
 * Del 270 · Diagnosverktyget: en diagnos efter ett valt antal delkapitel och en efter det sista. Diagnosen läggs på
 * passet efter delkapitlets sista lektion och följer lektionsföljden när lektionerna flyttas.
 */
import { describe, expect, it } from 'vitest';
import {
  amnesPlanFor, bokFromImport, diagnosOversikt, forslagDiagnosPlatser, laggInDiagnoser, laggTillAmne, laggTillLektionEfter, laggTillKlass, laggTillSkolar, laggTillTjanst,
  registreraPlanering, resetIdRaknare, sattAntalPaAvsnitt, sparaBok, tomStruktur, type Struktur,
} from '../src/index.js';

const bok = (medDiagnos: boolean) => bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' }, '4': { name: 'Algebra', col: '#3a7d44' } } },
  lektioner: {
    '3': [
      { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1 }, { id: 2, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 2 },
      { id: 3, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1 }, { id: 4, type: 'regular', avsnitt: '3.3 Volym', del: 1 },
      { id: 5, type: 'regular', avsnitt: '3.4 Enheter', del: 1 }, { id: 6, type: 'repetition', avsnitt: 'Blandade uppgifter', del: 1 },
      ...(medDiagnos ? [{ id: 7, type: 'test', avsnitt: 'Diagnos', del: 1 }] : []),
    ],
    '4': [{ id: 1, type: 'regular', avsnitt: '4.1 Uttryck', del: 1 }],
  },
}));
/** Lektioner varje vardag från mån 9/11. */
function bygg(medDiagnos = false): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-09', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, bok(medDiagnos));
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8A' });
  s = laggTillAmne(s, { id: 'ma', klassId: 'k', namn: 'Matematik', bokId: 'ma', schema: [1, 2, 3, 4, 5].map((dag) => ({ dag, start: '10:00', slut: '11:00' })) });
  return registreraPlanering(s, { id: 'p', amneId: 'ma', bokId: 'ma', skapad: '2026-11-01' });
}
const IDAG = '2026-11-09';
const plan = (s: Struktur, idag = IDAG) => (amnesPlanFor(s, 'ma', idag, false)?.a ?? []).filter((r) => r.datum !== null).map((r) => `${r.datum!.slice(5)} ${r.lektion.avsnitt}${r.lektion.del > 1 ? ` d${r.lektion.del}` : ''}`);
const nyckel = (s: Struktur, avsnitt: string) => (amnesPlanFor(s, 'ma', IDAG, false)?.a ?? []).find((r) => r.lektion.avsnitt === avsnitt)!.nyckel!;

describe('Del 270 · förslaget', () => {
  it('efter vart N:e delkapitel, och en efter det sista', () => {
    const koder = ['3.1', '3.2', '3.3', '3.4', '3.5', '3.6'];
    expect(forslagDiagnosPlatser(koder, 2, true)).toEqual(['3.2', '3.4', '3.6']);
    expect(forslagDiagnosPlatser(koder, 2, false)).toEqual(['3.2', '3.4']);          // det sista delkapitlet styrs av ”efter sista”
    expect(forslagDiagnosPlatser(koder, 3, true)).toEqual(['3.3', '3.6']);
    expect(forslagDiagnosPlatser(koder, 1, false)).toEqual(['3.1', '3.2', '3.3', '3.4', '3.5']);
    expect(forslagDiagnosPlatser(koder, 0, true)).toEqual(['3.6']);
    expect(forslagDiagnosPlatser(koder, 0, false)).toEqual([]);
    expect(forslagDiagnosPlatser(koder, 4, true)).toEqual(['3.4', '3.6']);
    expect(forslagDiagnosPlatser([], 2, true)).toEqual([]);
  });
});

describe('Del 270 · diagnoser i planeringen', () => {
  it('översikten: kapitlets delkapitel med sina lektioner, och diagnosen som redan finns', () => {
    const o = diagnosOversikt(bygg(true), 'ma', 3, '2026-11-12');
    expect(o.namn).toBe('Geometri');
    expect(o.delkapitel.map((d) => `${d.kod} ${d.lektioner} ${d.sista} ${d.harVarit}`)).toEqual(['3.1 2 2026-11-10 true', '3.2 1 2026-11-11 true', '3.3 1 2026-11-12 false', '3.4 1 2026-11-13 false']);
    expect(o.delkapitel.every((d) => d.diagnos === null)).toBe(true);
    expect(o.slutdiagnos).toEqual({ rubrik: 'Diagnos', datum: '2026-11-17' });          // bokens diagnos efter Blandade uppgifter
  });

  it('en diagnos efter vartannat delkapitel och en efter det sista: på passet efter delkapitlets sista lektion, resten ett pass senare', () => {
    const s = bygg();
    expect(plan(s)).toEqual(['11-09 3.1 Omkrets och area', '11-10 3.1 Omkrets och area d2', '11-11 3.2 Cirkelns area', '11-12 3.3 Volym', '11-13 3.4 Enheter', '11-16 Blandade uppgifter', '11-17 4.1 Uttryck']);
    const r = laggInDiagnoser(s, 'ma', 3, forslagDiagnosPlatser(['3.1', '3.2', '3.3', '3.4'], 2, true), IDAG);
    expect(plan(r.s)).toEqual([
      '11-09 3.1 Omkrets och area', '11-10 3.1 Omkrets och area d2', '11-11 3.2 Cirkelns area', '11-12 Diagnos 3.1–3.2',
      '11-13 3.3 Volym', '11-16 3.4 Enheter', '11-17 Diagnos kapitel 3', '11-18 Blandade uppgifter', '11-19 4.1 Uttryck',
    ]);
    expect(r.inlagda).toEqual([{ rubrik: 'Diagnos 3.1–3.2', datum: '2026-11-12', efter: '3.2' }, { rubrik: 'Diagnos kapitel 3', datum: '2026-11-17', efter: '3.4' }]);
    expect({ borttagna: r.borttagna, hoppade: r.hoppade }).toEqual({ borttagna: 0, hoppade: [] });
    const rad = (amnesPlanFor(r.s, 'ma', IDAG, false)?.a ?? [])[3];
    expect(rad.lektion).toMatchObject({ typ: 'test', avsnitt: 'Diagnos 3.1–3.2', genomgang: 'Diagnos på 3.1–3.2.' });
    expect(rad.kapitel).toBe(3);
    expect(diagnosOversikt(r.s, 'ma', 3, IDAG).delkapitel.map((d) => d.diagnos?.auto ?? null)).toEqual([null, true, null, true]);
  });

  it('diagnosen följer lektionsföljden: får delkapitlet före en lektion till flyttas diagnosen med', () => {
    const s0 = laggInDiagnoser(bygg(), 'ma', 3, ['3.2'], IDAG).s;
    const s = sattAntalPaAvsnitt(s0, 'ma', nyckel(s0, '3.1 Omkrets och area'), 3, IDAG).s;
    expect(plan(s).slice(0, 6)).toEqual(['11-09 3.1 Omkrets och area', '11-10 3.1 Omkrets och area d2', '11-11 3.1 Omkrets och area d3', '11-12 3.2 Cirkelns area', '11-13 Diagnos 3.1–3.2', '11-16 3.3 Volym']);
  });

  it('en gång till ändrar ingenting; ett nytt val tar bort verktygets diagnoser som inte längre är valda och rättar namnen', () => {
    const forst = laggInDiagnoser(bygg(), 'ma', 3, ['3.2', '3.4'], IDAG);
    const igen = laggInDiagnoser(forst.s, 'ma', 3, ['3.2', '3.4'], IDAG);
    expect(plan(igen.s)).toEqual(plan(forst.s));
    expect({ inlagda: igen.inlagda, borttagna: igen.borttagna, hoppade: igen.hoppade }).toEqual({ inlagda: [], borttagna: 0, hoppade: [{ kod: '3.2', orsak: 'finns' }, { kod: '3.4', orsak: 'finns' }] });
    // Nu bara en diagnos efter 3.3 och en efter det sista
    const ny = laggInDiagnoser(forst.s, 'ma', 3, ['3.3', '3.4'], IDAG);
    expect(plan(ny.s)).toEqual(['11-09 3.1 Omkrets och area', '11-10 3.1 Omkrets och area d2', '11-11 3.2 Cirkelns area', '11-12 3.3 Volym', '11-13 Diagnos 3.1–3.3', '11-16 3.4 Enheter', '11-17 Diagnos kapitel 3', '11-18 Blandade uppgifter', '11-19 4.1 Uttryck']);
    expect({ inlagda: ny.inlagda.map((x) => x.rubrik), borttagna: ny.borttagna }).toEqual({ inlagda: ['Diagnos 3.1–3.3'], borttagna: 1 });
    // Inga valda: verktygets diagnoser tas bort och planeringen är som från början
    const inga = laggInDiagnoser(ny.s, 'ma', 3, [], IDAG);
    expect(plan(inga.s)).toEqual(plan(bygg()));
    expect(inga.borttagna).toBe(2);
  });

  it('efter ett delkapitel som har varit läggs ingen diagnos in, och diagnoser som har varit rörs aldrig', () => {
    const s = bygg();
    const SENT = '2026-11-12';          // 3.1 och 3.2 har varit
    const r = laggInDiagnoser(s, 'ma', 3, ['3.2', '3.4'], SENT);
    expect(plan(r.s, SENT)).toEqual(['11-09 3.1 Omkrets och area', '11-10 3.1 Omkrets och area d2', '11-11 3.2 Cirkelns area', '11-12 3.3 Volym', '11-13 3.4 Enheter', '11-16 Diagnos kapitel 3', '11-17 Blandade uppgifter', '11-18 4.1 Uttryck']);
    expect(r.hoppade).toEqual([{ kod: '3.2', orsak: 'harVarit' }]);
    // En av verktygets diagnoser som har varit står kvar när valet töms
    const tidigt = laggInDiagnoser(s, 'ma', 3, ['3.2', '3.4'], IDAG).s;
    const SENARE = '2026-11-13';          // Diagnos 3.1–3.2 (tors 12/11) har varit
    const tomt = laggInDiagnoser(tidigt, 'ma', 3, [], SENARE);
    expect(plan(tomt.s, SENARE).slice(0, 7)).toEqual(['11-09 3.1 Omkrets och area', '11-10 3.1 Omkrets och area d2', '11-11 3.2 Cirkelns area', '11-12 Diagnos 3.1–3.2', '11-13 3.3 Volym', '11-16 3.4 Enheter', '11-17 Blandade uppgifter']);
    expect(tomt.borttagna).toBe(1);
  });

  it('bokens diagnos räknas som kapitlets slutdiagnos — då läggs ingen till efter sista delkapitlet', () => {
    const r = laggInDiagnoser(bygg(true), 'ma', 3, ['3.2', '3.4'], IDAG);
    expect(plan(r.s)).toEqual(['11-09 3.1 Omkrets och area', '11-10 3.1 Omkrets och area d2', '11-11 3.2 Cirkelns area', '11-12 Diagnos 3.1–3.2', '11-13 3.3 Volym', '11-16 3.4 Enheter', '11-17 Blandade uppgifter', '11-18 Diagnos', '11-19 4.1 Uttryck']);
    expect(r.hoppade).toEqual([{ kod: '3.4', orsak: 'slutdiagnos' }]);
  });

  it('tydliga fel', () => {
    const s = bygg();
    expect(() => laggInDiagnoser(s, 'ma', 3, ['3.9'], IDAG)).toThrow('Delkapitel 3.9 finns inte i kapitel 3.');
    expect(() => laggInDiagnoser(s, 'ma', 7, [], IDAG)).toThrow('Kapitel 7 har inga delkapitel i planeringen.');
  });
});

describe('Del 270 · egna kort hör till rätt kapitel', () => {
  const kapitelAv = (s: Struktur, avsnitt: string) => (amnesPlanFor(s, 'ma', IDAG, false)?.a ?? []).find((r) => r.lektion.avsnitt === avsnitt)!.kapitel;

  it('en diagnos hör till kapitlet den är inlagd i — också i ett senare kapitel, och verktyget känner igen den nästa gång', () => {
    const r = laggInDiagnoser(bygg(), 'ma', 4, ['4.1'], IDAG);
    expect(r.inlagda).toEqual([{ rubrik: 'Diagnos kapitel 4', datum: '2026-11-18', efter: '4.1' }]);
    expect(kapitelAv(r.s, 'Diagnos kapitel 4')).toBe(4);
    expect(diagnosOversikt(r.s, 'ma', 4, IDAG).delkapitel[0].diagnos).toEqual({ rubrik: 'Diagnos kapitel 4', datum: '2026-11-18', auto: true });
    expect(laggInDiagnoser(r.s, 'ma', 4, ['4.1'], IDAG).inlagda).toEqual([]);
  });

  it('en egen lektion som läggs in efter en lektion ärver den lektionens kapitel — inte bokens första kapitel', () => {
    const s = bygg();
    const r = laggTillLektionEfter(s, 'ma', nyckel(s, '4.1 Uttryck'), { rubrik: 'Extra räkning', typ: 'ovning' }, IDAG);
    expect(kapitelAv(r.s, 'Extra räkning')).toBe(4);
  });
});
