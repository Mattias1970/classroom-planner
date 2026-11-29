/**
 * Del 267 · Kopiera en lektion och klistra in den: kopian blir nästa del av avsnittet (del 3, del 4 …) med bokens
 * innehåll, och lektionskortet följer med. Det som låg efter flyttas ett pass senare.
 */
import { describe, expect, it } from 'vitest';
import {
  amnesPlanFor, bokFromImport, hamtaLektionsplan, klistraInLektion, kopieraLektion, laggTillAmne, laggTillKlass, laggTillLektionEfter, laggTillSkolar, laggTillTjanst, nastaDelFor,
  registreraPlanering, resetIdRaknare, sattLektionsplan, sparaBok, taBortLektion, tomStruktur, type Struktur,
} from '../src/index.js';

const bokJson = (id: string) => JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id, titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: {
    '3': [
      { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '21–30', sidor_teori: 's. 96–99', begrepp: 'omkrets, area' },
      { id: 2, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 2, ett: '—', två: '11–20', tre: '21–30', sidor_teori: 's. 96–99', begrepp: 'omkrets, area' },
      { id: 3, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1 }, { id: 4, type: 'repetition', avsnitt: 'Blandade uppgifter', del: 1 },
    ],
  },
});
const MA = bokFromImport(bokJson('ma'));
/** Fyra lektioner från mån 9/11 på mån, tis, ons och fre: 9, 10, 11 och 13 november. Två klasser med samma bok, en med en annan. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-09', slut: '2027-06-11', dagar: [] });
  s = sparaBok(sparaBok(s, MA), bokFromImport(bokJson('annan')));
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  const schema = [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 2, start: '10:15', slut: '11:15' }, { dag: 3, start: '08:25', slut: '09:15' }, { dag: 5, start: '12:50', slut: '13:40' }];
  for (const [klass, amne, bok] of [['8A', 'ma', 'ma'], ['8B', 'mb', 'ma'], ['8C', 'mc', 'annan']] as const) {
    s = laggTillKlass(s, { id: klass, tjanstId: 'tj', namn: klass });
    s = laggTillAmne(s, { id: amne, klassId: klass, namn: 'Matematik', bokId: bok, schema });
    s = registreraPlanering(s, { id: `p-${amne}`, amneId: amne, bokId: bok, skapad: '2026-11-01' });
  }
  return sattLektionsplan(s, { id: 'lp1', amneId: 'ma', lektionsIndex: 1, genomgang: 'Sammansatta figurer', mal: 'Dela upp en figur', klar: true });
}
const IDAG = '2026-11-05';
const rader = (s: Struktur, amne = 'ma') => (amnesPlanFor(s, amne, IDAG, false)?.a ?? []).filter((r) => r.datum !== null);
const plan = (s: Struktur, amne = 'ma') => rader(s, amne).map((r) => `${r.datum!.slice(5)} ${r.lektion.avsnitt} d${r.lektion.del}`);
const nyckel = (s: Struktur, datum: string, amne = 'ma') => rader(s, amne).find((r) => r.datum === datum)!.nyckel!;

describe('Del 267 · kopiera en lektion', () => {
  it('kopian är en ögonblicksbild: bokens lektion, delen och lektionskortet — utan avklarad-krysset', () => {
    const s = bygg();
    expect(kopieraLektion(s, 'ma', nyckel(s, '2026-11-10'), IDAG)).toEqual({
      bokId: 'ma', kapitel: 3, lektionId: 2, rubrik: '3.1 Omkrets och area', del: 2, typ: 'lektion', detaljer: { genomgang: 'Sammansatta figurer', mal: 'Dela upp en figur' },
    });
    expect(kopieraLektion(s, 'ma', nyckel(s, '2026-11-13'), IDAG)).toEqual({ bokId: 'ma', kapitel: 3, lektionId: 4, rubrik: 'Blandade uppgifter', del: 1, typ: 'ovning' });
    expect(() => kopieraLektion(s, 'ma', '9:9', IDAG)).toThrow('Lektionen finns inte i planeringen.');
  });

  it('en egen lektion kopieras med rubrik och beskrivning', () => {
    const s0 = bygg();
    const egen = laggTillLektionEfter(s0, 'ma', nyckel(s0, '2026-11-09'), { rubrik: 'Genomgång av diagnosen', typ: 'lektion', beskrivning: 'Vanliga fel' }, IDAG);
    expect(kopieraLektion(egen.s, 'ma', egen.nyckel, IDAG)).toEqual({ bokId: 'ma', kapitel: 3, lektionId: null, rubrik: 'Genomgång av diagnosen', del: 1, typ: 'lektion', beskrivning: 'Vanliga fel' });
  });
});

describe('Del 267 · klistra in som en ny del', () => {
  it('kopian av del 2 blir del 3 direkt efter lektionen — med bokens innehåll och lektionskortet, och resten ett pass senare', () => {
    const s = bygg();
    const kopia = kopieraLektion(s, 'ma', nyckel(s, '2026-11-10'), IDAG);
    expect(nastaDelFor(s, 'ma', kopia, IDAG)).toBe(3);
    const r = klistraInLektion(s, 'ma', nyckel(s, '2026-11-10'), kopia, IDAG);
    expect(plan(r.s)).toEqual(['11-09 3.1 Omkrets och area d1', '11-10 3.1 Omkrets och area d2', '11-11 3.1 Omkrets och area d3', '11-13 3.2 Cirkelns area d1', '11-16 Blandade uppgifter d1']);
    expect({ rubrik: r.rubrik, del: r.del, datum: r.datum, senarelagda: r.senarelagda, medKort: r.medKort }).toEqual({ rubrik: '3.1 Omkrets och area', del: 3, datum: '2026-11-11', senarelagda: 2, medKort: true });
    const ny = rader(r.s)[2];
    expect(ny.lektion).toMatchObject({ id: 2, typ: 'regular', niva2: '11–20', niva3: '21–30', sidorTeori: 's. 96–99', begrepp: 'omkrets, area', del: 3 });
    expect(ny.kapitel).toBe(3);
    expect(hamtaLektionsplan(r.s, 'ma', 2)).toMatchObject({ genomgang: 'Sammansatta figurer', mal: 'Dela upp en figur' });
    expect(hamtaLektionsplan(r.s, 'ma', 2)?.klar).toBeUndefined();          // kopian är inte avklarad
    expect(hamtaLektionsplan(r.s, 'ma', 1)).toMatchObject({ genomgang: 'Sammansatta figurer', klar: true });          // förlagan är orörd
  });

  it('klistra in igen ger del 4, del 5 … — var kopian än läggs', () => {
    const s = bygg();
    const kopia = kopieraLektion(s, 'ma', nyckel(s, '2026-11-10'), IDAG);
    const a = klistraInLektion(s, 'ma', nyckel(s, '2026-11-10'), kopia, IDAG);
    const b = klistraInLektion(a.s, 'ma', nyckel(a.s, '2026-11-13'), kopia, IDAG);          // efter 3.2
    const c = klistraInLektion(b.s, 'ma', nyckel(b.s, '2026-11-09'), kopia, IDAG);          // direkt efter del 1
    expect([a.del, b.del, c.del]).toEqual([3, 4, 5]);
    expect(plan(c.s)).toEqual([
      '11-09 3.1 Omkrets och area d1', '11-10 3.1 Omkrets och area d5', '11-11 3.1 Omkrets och area d2', '11-13 3.1 Omkrets och area d3',
      '11-16 3.2 Cirkelns area d1', '11-17 3.1 Omkrets och area d4', '11-18 Blandade uppgifter d1',
    ]);
    // En kopia av en kopia fungerar likadant
    const avKopia = kopieraLektion(c.s, 'ma', nyckel(c.s, '2026-11-17'), IDAG);
    expect(avKopia).toMatchObject({ lektionId: 2, del: 4, rubrik: '3.1 Omkrets och area' });
    expect(klistraInLektion(c.s, 'ma', nyckel(c.s, '2026-11-17'), avKopia, IDAG).del).toBe(6);
  });

  it('kopian står kvar också när förlagan tas bort ur planeringen', () => {
    const s = bygg();
    const kopia = kopieraLektion(s, 'ma', nyckel(s, '2026-11-10'), IDAG);
    const a = klistraInLektion(s, 'ma', nyckel(s, '2026-11-10'), kopia, IDAG);
    const utan = taBortLektion(a.s, 'ma', nyckel(a.s, '2026-11-10'), IDAG).s;
    expect(plan(utan)).toEqual(['11-09 3.1 Omkrets och area d1', '11-10 3.1 Omkrets och area d3', '11-11 3.2 Cirkelns area d1', '11-13 Blandade uppgifter d1']);
    expect(rader(utan)[1].lektion.niva2).toBe('11–20');
  });

  it('en annan klass med samma bok: kopian blir nästa del där; med en annan bok blir den en egen lektion med samma rubrik', () => {
    const s = bygg();
    const kopia = kopieraLektion(s, 'ma', nyckel(s, '2026-11-10'), IDAG);
    const b = klistraInLektion(s, 'mb', nyckel(s, '2026-11-10', 'mb'), kopia, IDAG);
    expect(plan(b.s, 'mb').slice(0, 4)).toEqual(['11-09 3.1 Omkrets och area d1', '11-10 3.1 Omkrets och area d2', '11-11 3.1 Omkrets och area d3', '11-13 3.2 Cirkelns area d1']);
    expect(hamtaLektionsplan(b.s, 'mb', 2)?.genomgang).toBe('Sammansatta figurer');
    expect(plan(b.s)).toEqual(plan(s));          // 8A är orörd
    expect(nastaDelFor(s, 'mc', kopia, IDAG)).toBeNull();
    const c = klistraInLektion(s, 'mc', nyckel(s, '2026-11-10', 'mc'), kopia, IDAG);
    expect(c.del).toBeNull();
    expect(rader(c.s, 'mc')[2].lektion).toMatchObject({ avsnitt: '3.1 Omkrets och area', del: 1, niva2: '—' });
    expect(hamtaLektionsplan(c.s, 'mc', 2)?.genomgang).toBe('Sammansatta figurer');
  });

  it('ett pass som har varit kräver lärarens val; en egen lektion klistras in med sin beskrivning', () => {
    const s = bygg();
    const kopia = kopieraLektion(s, 'ma', nyckel(s, '2026-11-09'), '2026-11-12');
    expect(() => klistraInLektion(s, 'ma', nyckel(s, '2026-11-09'), kopia, '2026-11-12')).toThrow('Passet efter lektionen har varit — bekräfta att genomförda lektioner får skrivas om.');
    expect(klistraInLektion(s, 'ma', nyckel(s, '2026-11-09'), kopia, '2026-11-12', true).del).toBe(3);
    const egen = laggTillLektionEfter(s, 'ma', nyckel(s, '2026-11-09'), { rubrik: 'Genomgång av diagnosen', typ: 'lektion', beskrivning: 'Vanliga fel' }, IDAG);
    const r = klistraInLektion(egen.s, 'ma', nyckel(egen.s, '2026-11-13'), kopieraLektion(egen.s, 'ma', egen.nyckel, IDAG), IDAG);
    expect(r.del).toBeNull();
    expect(rader(r.s).map((x) => x.lektion.avsnitt)).toEqual(['3.1 Omkrets och area', 'Genomgång av diagnosen', '3.1 Omkrets och area', '3.2 Cirkelns area', 'Genomgång av diagnosen', 'Blandade uppgifter']);
    expect(rader(r.s)[4].lektion.genomgang).toBe('Vanliga fel');
  });
});
