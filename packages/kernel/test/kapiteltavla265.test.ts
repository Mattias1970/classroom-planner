/**
 * Del 265 · Planeringstavlan kan öppna ett kapitel från dess första lektion — också när kapitlet har börjat.
 * Ändringar bland lektioner som har varit läggs in bara på lärarens uttryckliga val, och då hamnar de
 * kommande lektionerna rätt.
 */
import { describe, expect, it } from 'vitest';
import {
  amnesPlanFor, bokFromImport, genomfordaAndringar, hamtaLektionsplan, infogaIUtkast, kapitelIPlan, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, nyttKortIUtkast,
  planeringstavla, registreraPlanering, resetIdRaknare, sattLektionsplan, sparaBok, taBortUrUtkast, tillampaUtkast, tomStruktur, utkastForKapitel, type Struktur,
} from '../src/index.js';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '2': { name: 'Samband och förändring', col: '#b23a48' }, '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: {
    '2': [
      { id: 1, type: 'regular', avsnitt: '2.3 Andelen', del: 1 }, { id: 2, type: 'regular', avsnitt: '2.4 Procent', del: 1 },
      { id: 3, type: 'regular', avsnitt: '2.5 Ränta', del: 1 }, { id: 4, type: 'repetition', avsnitt: 'Blandade uppgifter', del: 1 }, { id: 5, type: 'repetition', avsnitt: 'Träna', del: 1 },
    ],
    '3': [
      { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1 }, { id: 2, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 2 },
      { id: 3, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1 }, { id: 4, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 2 },
    ],
  },
}));
/** Nio lektioner från mån 9/11: kapitel 2 t.o.m. mån 16/11; kapitel 3 tis 17/11, ons 18/11, fre 20/11 och mån 23/11. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-09', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8A' });
  s = laggTillAmne(s, { id: 'ma', klassId: 'k', namn: 'Matematik', bokId: 'ma',
    schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 2, start: '10:15', slut: '11:15' }, { dag: 3, start: '08:25', slut: '09:15' }, { dag: 5, start: '12:50', slut: '13:40' }] });
  return registreraPlanering(s, { id: 'p', amneId: 'ma', bokId: 'ma', skapad: '2026-11-01' });
}
const IDAG = '2026-11-19';          // torsdag: 3.1 (två lektioner) har varit, 3.2 börjar i morgon
const plan = (s: Struktur) => (amnesPlanFor(s, 'ma', IDAG, false)?.a ?? []).filter((r) => r.datum !== null).map((r) => `${r.datum!.slice(5)} ${r.lektion.avsnitt}${r.lektion.del > 1 ? ` d${r.lektion.del}` : ''}`);

describe('Del 265 · kapitlen i planeringen', () => {
  it('varje kapitel med sitt första och sista datum och hur många lektioner som har varit', () => {
    expect(kapitelIPlan(bygg(), 'ma', IDAG)).toEqual([
      { nr: 2, namn: 'Samband och förändring', farg: '#b23a48', forsta: '2026-11-09', sista: '2026-11-16', lektioner: 5, varit: 5 },
      { nr: 3, namn: 'Geometri', farg: '#2f5aa8', forsta: '2026-11-17', sista: '2026-11-23', lektioner: 4, varit: 2 },
    ]);
  });
});

describe('Del 265 · öppna ett kapitel från lektion 1', () => {
  it('utkastet börjar på kapitlets första lektion — också när den har varit — och visar lektionerna därifrån', () => {
    const s = bygg();
    const u = utkastForKapitel(s, 'ma', 3, IDAG);
    expect(u.fran).toBe('2026-11-17');
    expect(u.namn).toBe('Kapitel 3 · Geometri');
    expect(u.teori).toHaveLength(4);
    const t = planeringstavla(s, 'ma', u, undefined);
    expect(t.kolumner.slice(0, 4).map((k) => `${k.datum!.slice(5)} ${k.rubrik}`)).toEqual(['11-17 3.1 Omkrets och area', '11-18 3.1 Omkrets och area', '11-20 3.2 Cirkelns area', '11-23 3.2 Cirkelns area']);
    expect(t.varningar).toEqual([]);
    expect(genomfordaAndringar(s, 'ma', u, IDAG)).toEqual([]);          // inget som har varit ändras
    expect(() => utkastForKapitel(s, 'ma', 7, IDAG)).toThrow('Kapitel 7 ligger inte i planeringen.');
    // Ett kapitel som inte har börjat öppnas som vanligt från sitt första datum
    expect(utkastForKapitel(s, 'ma', 3, '2026-11-10').fran).toBe('2026-11-17');
  });

  it('en ändring bland kommande lektioner: det som har varit står kvar, och läggs in med lärarens val', () => {
    const s = bygg();
    const u0 = utkastForKapitel(s, 'ma', 3, IDAG);
    const { utkast: u } = nyttKortIUtkast(u0, { typ: 'ovning', rubrik: 'Extra räkning 3.1' }, 'teori', 2);     // på fre 20/11
    expect(genomfordaAndringar(s, 'ma', u, IDAG)).toEqual([]);
    expect(() => tillampaUtkast(s, 'ma', u, IDAG)).toThrow('Startdatum ligger före idag — genomförda lektioner ändras aldrig.');
    const ny = tillampaUtkast(s, 'ma', u, IDAG, true);
    expect(plan(ny)).toEqual([
      '11-09 2.3 Andelen', '11-10 2.4 Procent', '11-11 2.5 Ränta', '11-13 Blandade uppgifter', '11-16 Träna',
      '11-17 3.1 Omkrets och area', '11-18 3.1 Omkrets och area d2', '11-20 Extra räkning 3.1', '11-23 3.2 Cirkelns area', '11-24 3.2 Cirkelns area d2',
    ]);
  });

  it('en ändring bland lektioner som har varit: listas, läggs in bara med lärarens val, och de kommande lektionerna flyttas rätt', () => {
    let s = bygg();
    // Lektionskortet för 3.1 del 2 (ons 18/11, index 6) ska följa lektionen
    s = sattLektionsplan(s, { id: 'lp6', amneId: 'ma', lektionsIndex: 6, sammanfattning: 'Area av sammansatta figurer' });
    const u0 = utkastForKapitel(s, 'ma', 3, IDAG);
    // Onsdagens lektion blev något annat (en inställd lektion): ett eget kort läggs på det passet
    const { utkast: u } = nyttKortIUtkast(u0, { typ: 'annat', rubrik: 'Inställd – friluftsdag' }, 'teori', 1);
    expect(genomfordaAndringar(s, 'ma', u, IDAG)).toEqual([{ datum: '2026-11-18', start: '08:25', fore: '3.1 Omkrets och area · del 2', efter: 'Inställd – friluftsdag' }]);
    expect(() => tillampaUtkast(s, 'ma', u, IDAG)).toThrow('genomförda lektioner ändras aldrig');
    const ny = tillampaUtkast(s, 'ma', u, IDAG, true);
    expect(plan(ny)).toEqual([
      '11-09 2.3 Andelen', '11-10 2.4 Procent', '11-11 2.5 Ränta', '11-13 Blandade uppgifter', '11-16 Träna',          // kapitel 2 är orört
      '11-17 3.1 Omkrets och area', '11-18 Inställd – friluftsdag', '11-20 3.1 Omkrets och area d2', '11-23 3.2 Cirkelns area', '11-24 3.2 Cirkelns area d2',
    ]);
    expect(hamtaLektionsplan(ny, 'ma', 7)?.sammanfattning).toBe('Area av sammansatta figurer');       // kortet följde 3.1 del 2
    expect(hamtaLektionsplan(ny, 'ma', 6)?.sammanfattning).toBeUndefined();
    expect(genomfordaAndringar(ny, 'ma', utkastForKapitel(ny, 'ma', 3, IDAG), IDAG)).toEqual([]);     // nu är planeringen och tavlan överens
  });

  it('en lektion som har varit tas bort eller flyttas: varje pass som får annat innehåll räknas', () => {
    const s = bygg();
    const u0 = utkastForKapitel(s, 'ma', 3, IDAG);
    const utan = taBortUrUtkast(u0, u0.teori[1]);                       // 3.1 del 2 hölls aldrig
    expect(genomfordaAndringar(s, 'ma', utan, IDAG)).toEqual([{ datum: '2026-11-18', start: '08:25', fore: '3.1 Omkrets och area · del 2', efter: '3.2 Cirkelns area · del 1' }]);
    const bytt = infogaIUtkast(u0, 'teori', u0.teori[2], 0);            // 3.2 del 1 först
    expect(genomfordaAndringar(s, 'ma', bytt, IDAG).map((x) => `${x.datum.slice(5)} ${x.fore} → ${x.efter}`)).toEqual(['11-17 3.1 Omkrets och area · del 1 → 3.2 Cirkelns area · del 1', '11-18 3.1 Omkrets och area · del 2 → 3.1 Omkrets och area · del 1']);
    // Ett utkast som börjar idag eller senare har inget som har varit
    expect(genomfordaAndringar(s, 'ma', { ...u0, fran: IDAG }, IDAG)).toEqual([]);
  });
});
