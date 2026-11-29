/**
 * Del 266 · Lektioner som har varit går att rätta så att planeringen visar vad som faktiskt hände: ett moment läggs
 * in på passet (lektionen och allt efter flyttas ett pass senare), eller lektionen flyttas till en senare plats.
 * Det görs bara på lärarens uttryckliga val (`tillatGenomford`).
 */
import { describe, expect, it } from 'vitest';
import {
  amnesPlanFor, bokFromImport, flyttaKortTill, hamtaLektionsplan, laggTillAmne, laggTillKlass, laggTillLektionEfter, laggTillLektionPa, laggTillSkolar, laggTillTjanst,
  registreraPlanering, resetIdRaknare, sattLektionsplan, sparaBok, tomStruktur, type Struktur,
} from '../src/index.js';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: {
    '3': [
      { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1 }, { id: 2, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 2 },
      { id: 3, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1 }, { id: 4, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 2 },
      { id: 5, type: 'regular', avsnitt: '3.3 Volym', del: 1 }, { id: 6, type: 'repetition', avsnitt: 'Blandade uppgifter', del: 1 },
    ],
  },
}));
/** Sex lektioner från mån 9/11 på mån, tis, ons och fre: 9, 10, 11, 13, 16 och 17 november. */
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
const IDAG = '2026-11-12';          // torsdag: tre lektioner har varit (9, 10 och 11 november)
const plan = (s: Struktur) => (amnesPlanFor(s, 'ma', IDAG, false)?.a ?? []).filter((r) => r.datum !== null).map((r) => `${r.datum!.slice(5)} ${r.lektion.avsnitt}${r.lektion.del > 1 ? ` d${r.lektion.del}` : ''}`);
const nyckel = (s: Struktur, datum: string) => (amnesPlanFor(s, 'ma', IDAG, false)?.a ?? []).find((r) => r.datum === datum)!.nyckel!;
const FORE = ['11-09 3.1 Omkrets och area', '11-10 3.1 Omkrets och area d2', '11-11 3.2 Cirkelns area', '11-13 3.2 Cirkelns area d2', '11-16 3.3 Volym', '11-17 Blandade uppgifter'];

describe('Del 266 · ett moment på ett pass som har varit', () => {
  it('momentet hamnar på passet — lektionen som låg där och allt efter flyttas ett pass senare', () => {
    const s = bygg();
    expect(plan(s)).toEqual(FORE);
    // Tisdag 10/11 blev en friluftsdag: 3.1 del 2 hölls i stället onsdag, och allt efter kom ett pass senare
    const r = laggTillLektionPa(s, 'ma', nyckel(s, '2026-11-10'), { rubrik: ' Friluftsdag ', typ: 'annat' }, IDAG, true);
    expect(plan(r.s)).toEqual(['11-09 3.1 Omkrets och area', '11-10 Friluftsdag', '11-11 3.1 Omkrets och area d2', '11-13 3.2 Cirkelns area', '11-16 3.2 Cirkelns area d2', '11-17 3.3 Volym', '11-18 Blandade uppgifter']);
    expect({ datum: r.datum, senarelagda: r.senarelagda, fasta: r.fasta }).toEqual({ datum: '2026-11-10', senarelagda: 5, fasta: 0 });
    expect(r.nyckel.startsWith('u:')).toBe(true);
  });

  it('utan lärarens val ändras inget som har varit', () => {
    const s = bygg();
    expect(() => laggTillLektionPa(s, 'ma', nyckel(s, '2026-11-10'), { rubrik: 'Friluftsdag', typ: 'annat' }, IDAG)).toThrow('Passet har varit — bekräfta att genomförda lektioner får skrivas om.');
    expect(plan(s)).toEqual(FORE);
  });

  it('lektionskorten och avklarad-krysset följer sina lektioner', () => {
    let s = bygg();
    s = sattLektionsplan(s, { id: 'lp1', amneId: 'ma', lektionsIndex: 1, sammanfattning: 'Sammansatta figurer', klar: true });
    s = sattLektionsplan(s, { id: 'lp4', amneId: 'ma', lektionsIndex: 4, sammanfattning: 'Rätblock' });
    const r = laggTillLektionPa(s, 'ma', nyckel(s, '2026-11-10'), { rubrik: 'Friluftsdag', typ: 'annat' }, IDAG, true);
    expect(hamtaLektionsplan(r.s, 'ma', 2)).toMatchObject({ sammanfattning: 'Sammansatta figurer', klar: true });       // 3.1 del 2 ligger nu på index 2
    expect(hamtaLektionsplan(r.s, 'ma', 5)?.sammanfattning).toBe('Rätblock');
    expect(hamtaLektionsplan(r.s, 'ma', 1)?.sammanfattning).toBeUndefined();          // det nya momentet har inget kort
  });

  it('också på planeringens första pass och på ett kommande pass — då behövs inget särskilt val', () => {
    const s = bygg();
    const forst = laggTillLektionPa(s, 'ma', nyckel(s, '2026-11-09'), { rubrik: 'Uppstart', typ: 'lektion' }, IDAG, true);
    expect(plan(forst.s).slice(0, 3)).toEqual(['11-09 Uppstart', '11-10 3.1 Omkrets och area', '11-11 3.1 Omkrets och area d2']);
    const kommande = laggTillLektionPa(s, 'ma', nyckel(s, '2026-11-16'), { rubrik: 'Repetition', typ: 'ovning' }, IDAG);
    expect(plan(kommande.s)).toEqual([...FORE.slice(0, 4), '11-16 Repetition', '11-17 3.3 Volym', '11-18 Blandade uppgifter']);
    expect(kommande.senarelagda).toBe(2);
  });

  it('två moment efter varandra, och fel som säger vad som saknas', () => {
    const s = bygg();
    const a = laggTillLektionPa(s, 'ma', nyckel(s, '2026-11-10'), { rubrik: 'Friluftsdag', typ: 'annat' }, IDAG, true);
    const b = laggTillLektionPa(a.s, 'ma', nyckel(a.s, '2026-11-11'), { rubrik: 'Genomgång av diagnosen', typ: 'lektion' }, IDAG, true);
    expect(plan(b.s).slice(0, 5)).toEqual(['11-09 3.1 Omkrets och area', '11-10 Friluftsdag', '11-11 Genomgång av diagnosen', '11-13 3.1 Omkrets och area d2', '11-16 3.2 Cirkelns area']);
    expect(() => laggTillLektionPa(s, 'ma', nyckel(s, '2026-11-10'), { rubrik: '  ', typ: 'annat' }, IDAG, true)).toThrow('Ge momentet en rubrik.');
    expect(() => laggTillLektionPa(s, 'ma', '9:9', { rubrik: 'X', typ: 'annat' }, IDAG, true)).toThrow('Lektionen finns inte i planeringen.');
  });

  it('”efter lektionen” fungerar som förut: momentet hamnar på nästa pass', () => {
    const s = bygg();
    const r = laggTillLektionEfter(s, 'ma', nyckel(s, '2026-11-10'), { rubrik: 'Extra räkning', typ: 'ovning' }, IDAG, true);
    expect(plan(r.s).slice(0, 4)).toEqual(['11-09 3.1 Omkrets och area', '11-10 3.1 Omkrets och area d2', '11-11 Extra räkning', '11-13 3.2 Cirkelns area']);
  });
});

describe('Del 266 · en lektion som har varit flyttas till senare', () => {
  it('lektionen läggs efter en senare lektion — lektionerna däremellan flyttas ett pass tidigare, resten står kvar', () => {
    const s = bygg();
    // 3.1 del 2 (tis 10/11) gjordes först efter 3.2 del 2
    expect(() => flyttaKortTill(s, 'ma', [nyckel(s, '2026-11-10')], nyckel(s, '2026-11-13'), IDAG)).toThrow('Flytten berör pass som har varit — bekräfta att genomförda lektioner får skrivas om.');
    const r = flyttaKortTill(s, 'ma', [nyckel(s, '2026-11-10')], nyckel(s, '2026-11-13'), IDAG, true);
    expect(plan(r.s)).toEqual(['11-09 3.1 Omkrets och area', '11-10 3.2 Cirkelns area', '11-11 3.2 Cirkelns area d2', '11-13 3.1 Omkrets och area d2', '11-16 3.3 Volym', '11-17 Blandade uppgifter']);
    expect({ fran: r.fran, andrade: r.andrade, flyttadeFasta: r.flyttadeFasta }).toEqual({ fran: '2026-11-10', andrade: 3, flyttadeFasta: [] });
  });
});
