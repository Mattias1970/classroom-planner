/**
 * Del 269 · Ett kapitel planeras en gång och används i alla klasser: lektionernas ordning, antal delar, egna
 * moment och lektionskort läggs in på varje klass egna pass. Det som en klass redan har gjort ändras inte.
 */
import { describe, expect, it } from 'vitest';
import {
  amnesPlanFor, anvandKapitelIKlass, bokFromImport, hamtaLektionsplan, laggTillAmne, laggTillKlass, laggTillLektionPa, laggTillSkolar, laggTillTjanst,
  registreraPlanering, resetIdRaknare, sattAntalPaAvsnitt, sattLektionsplan, sparaBok, taBortLektion, tomStruktur, type Struktur,
} from '../src/index.js';

const bokJson = (id: string) => JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id, titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '2': { name: 'Samband', col: '#b23a48' }, '3': { name: 'Geometri', col: '#2f5aa8' }, '4': { name: 'Algebra', col: '#3a7d44' } } },
  lektioner: {
    '2': [{ id: 1, type: 'regular', avsnitt: '2.1 Procent', del: 1 }, { id: 2, type: 'regular', avsnitt: '2.2 Ränta', del: 1 }],
    '3': [
      { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, två: '1–10' }, { id: 2, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 2, två: '11–20' },
      { id: 3, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1 }, { id: 4, type: 'repetition', avsnitt: 'Blandade uppgifter', del: 1 },
    ],
    '4': [{ id: 1, type: 'regular', avsnitt: '4.1 Uttryck', del: 1 }, { id: 2, type: 'regular', avsnitt: '4.2 Ekvationer', del: 1 }],
  },
});
/**
 * Tre klasser med samma bok och olika scheman, från mån 9/11: 8A mån–tis–ons–fre, 8B tis och tors, 8C mån och fre.
 * 8D har en annan bok.
 */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-09', slut: '2027-06-11', dagar: [] });
  s = sparaBok(sparaBok(s, bokFromImport(bokJson('ma'))), bokFromImport(bokJson('annan')));
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  const scheman = {
    a: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 2, start: '10:15', slut: '11:15' }, { dag: 3, start: '08:25', slut: '09:15' }, { dag: 5, start: '12:50', slut: '13:40' }],
    b: [{ dag: 2, start: '08:20', slut: '09:20' }, { dag: 4, start: '13:00', slut: '14:00' }],
    c: [{ dag: 1, start: '09:00', slut: '10:00' }, { dag: 5, start: '09:00', slut: '10:00' }],
  };
  for (const [klass, amne, bok, schema] of [['8A', 'a', 'ma', scheman.a], ['8B', 'b', 'ma', scheman.b], ['8C', 'c', 'ma', scheman.c], ['8D', 'd', 'annan', scheman.c]] as const) {
    s = laggTillKlass(s, { id: klass, tjanstId: 'tj', namn: klass });
    s = laggTillAmne(s, { id: amne, klassId: klass, namn: 'Matematik', bokId: bok, schema: [...schema] });
    s = registreraPlanering(s, { id: `p-${amne}`, amneId: amne, bokId: bok, skapad: '2026-11-01' });
  }
  return s;
}
const IDAG = '2026-11-09';          // måndag: inget har varit
const rader = (s: Struktur, amne: string, idag = IDAG) => (amnesPlanFor(s, amne, idag, false)?.a ?? []).filter((r) => r.datum !== null);
const plan = (s: Struktur, amne: string, idag = IDAG) => rader(s, amne, idag).map((r) => `${r.datum!.slice(5)} ${r.lektion.avsnitt}${r.lektion.del > 1 ? ` d${r.lektion.del}` : ''}`);
const nyckel = (s: Struktur, amne: string, avsnitt: string, del = 1) => rader(s, amne).find((r) => r.lektion.avsnitt === avsnitt && r.lektion.del === del)!.nyckel!;
const index = (s: Struktur, amne: string, avsnitt: string, del = 1, idag = IDAG) => (amnesPlanFor(s, amne, idag, false)?.a ?? []).findIndex((r) => r.lektion.avsnitt === avsnitt && r.lektion.del === del);

/** 8A planerar kapitel 3: 3.1 får tre lektioner, ett eget moment före 3.2, Blandade uppgifter tas bort, och 3.2 får ett lektionskort. */
function planerad(): Struktur {
  let s = bygg();
  s = sattAntalPaAvsnitt(s, 'a', nyckel(s, 'a', '3.1 Omkrets och area'), 3, IDAG).s;
  s = laggTillLektionPa(s, 'a', nyckel(s, 'a', '3.2 Cirkelns area'), { rubrik: 'Genomgång av diagnosen', typ: 'lektion' }, IDAG).s;
  s = taBortLektion(s, 'a', nyckel(s, 'a', 'Blandade uppgifter'), IDAG).s;
  return sattLektionsplan(s, {
    id: 'lp-a', amneId: 'a', lektionsIndex: index(s, 'a', '3.2 Cirkelns area'), genomgang: 'Area = π · r²', filmer: ['https://film.example/cirkel'], laxa: 'Begreppen 3.2', exitQuiz: 'Exit 3.2',
    bam: [{ namn: 'Genomgång', minuter: 15 }, { namn: 'Arbete', minuter: 0, resten: true }], laxforhorRum: 'MATTE8A', anteckning: 'Tre elever borta', klar: true,
  });
}

describe('Del 269 · ett kapitels planering används i en annan klass', () => {
  it('kapitlets lektioner, delar och egna moment läggs på den andra klassens pass — kapitlen före och efter står kvar', () => {
    const s = planerad();
    expect(plan(s, 'a')).toEqual([
      '11-09 2.1 Procent', '11-10 2.2 Ränta', '11-11 3.1 Omkrets och area', '11-13 3.1 Omkrets och area d2', '11-16 3.1 Omkrets och area d3',
      '11-17 Genomgång av diagnosen', '11-18 3.2 Cirkelns area', '11-20 4.1 Uttryck', '11-23 4.2 Ekvationer',
    ]);
    expect(plan(s, 'b')).toEqual(['11-10 2.1 Procent', '11-12 2.2 Ränta', '11-17 3.1 Omkrets och area', '11-19 3.1 Omkrets och area d2', '11-24 3.2 Cirkelns area', '11-26 Blandade uppgifter', '12-01 4.1 Uttryck', '12-03 4.2 Ekvationer']);
    const r = anvandKapitelIKlass(s, 'a', 'b', 3, IDAG);
    // Samma följd som i 8A, på 8B:s tisdagar och torsdagar
    expect(plan(r.s, 'b')).toEqual([
      '11-10 2.1 Procent', '11-12 2.2 Ränta', '11-17 3.1 Omkrets och area', '11-19 3.1 Omkrets och area d2', '11-24 3.1 Omkrets och area d3',
      '11-26 Genomgång av diagnosen', '12-01 3.2 Cirkelns area', '12-03 4.1 Uttryck', '12-08 4.2 Ekvationer',
    ]);
    expect({ andrad: r.andrad, lektioner: r.lektioner, fran: r.fran, till: r.till, nya: r.nya, borttagna: r.borttagna, redanGjorda: r.redanGjorda, kort: r.kort })
      .toEqual({ andrad: true, lektioner: 5, fran: '2026-11-17', till: '2026-12-01', nya: 2, borttagna: 1, redanGjorda: 0, kort: 1 });
    expect(rader(r.s, 'b')[4].lektion).toMatchObject({ niva2: '11–20', del: 3 });          // den nya delen har bokens uppgifter
    expect(plan(r.s, 'a')).toEqual(plan(s, 'a'));          // 8A är orörd
    expect(plan(r.s, 'c')).toEqual(plan(s, 'c'));          // 8C också
  });

  it('lektionskortet följer med — genomgång, filmer, läxa, exit ticket och BAM — men inte klassens rum, anteckningar eller avklarad-kryss', () => {
    const r = anvandKapitelIKlass(planerad(), 'a', 'b', 3, IDAG);
    const lp = hamtaLektionsplan(r.s, 'b', index(r.s, 'b', '3.2 Cirkelns area'))!;
    expect(lp).toMatchObject({ genomgang: 'Area = π · r²', filmer: ['https://film.example/cirkel'], laxa: 'Begreppen 3.2', exitQuiz: 'Exit 3.2', bam: [{ namn: 'Genomgång', minuter: 15 }, { namn: 'Arbete', minuter: 0, resten: true }] });
    expect([lp.laxforhorRum, lp.anteckning, lp.klar]).toEqual([undefined, undefined, undefined]);
  });

  it('en gång till ändrar ingenting, och en senare ändring i 8A förs över med ett nytt tryck', () => {
    const s = planerad();
    const b = anvandKapitelIKlass(s, 'a', 'b', 3, IDAG);
    const igen = anvandKapitelIKlass(b.s, 'a', 'b', 3, IDAG);
    expect({ andrad: igen.andrad, orsak: igen.orsak }).toEqual({ andrad: false, orsak: 'lika' });
    expect(igen.s).toBe(b.s);
    // 8A lägger till en del till på 3.2 och ändrar genomgången
    let a2 = sattAntalPaAvsnitt(b.s, 'a', nyckel(b.s, 'a', '3.2 Cirkelns area'), 2, IDAG).s;
    a2 = sattLektionsplan(a2, { ...hamtaLektionsplan(a2, 'a', index(a2, 'a', '3.2 Cirkelns area'))!, genomgang: 'Area och omkrets' });
    const b2 = anvandKapitelIKlass(a2, 'a', 'b', 3, IDAG);
    expect(plan(b2.s, 'b').slice(6)).toEqual(['12-01 3.2 Cirkelns area', '12-03 3.2 Cirkelns area d2', '12-08 4.1 Uttryck', '12-10 4.2 Ekvationer']);
    expect({ nya: b2.nya, borttagna: b2.borttagna, kort: b2.kort }).toEqual({ nya: 1, borttagna: 0, kort: 1 });
    expect(hamtaLektionsplan(b2.s, 'b', index(b2.s, 'b', '3.2 Cirkelns area'))?.genomgang).toBe('Area och omkrets');
  });

  it('det klassen redan har gjort ändras inte: lektionerna som har varit står kvar och hoppas över', () => {
    const s = planerad();
    const SENT = '2026-11-20';          // 8B har gjort 2.1, 2.2, 3.1 del 1 (17/11) och del 2 (19/11)
    const r = anvandKapitelIKlass(s, 'a', 'b', 3, SENT);
    expect(plan(r.s, 'b', SENT)).toEqual([
      '11-10 2.1 Procent', '11-12 2.2 Ränta', '11-17 3.1 Omkrets och area', '11-19 3.1 Omkrets och area d2',
      '11-24 3.1 Omkrets och area d3', '11-26 Genomgång av diagnosen', '12-01 3.2 Cirkelns area', '12-03 4.1 Uttryck', '12-08 4.2 Ekvationer',
    ]);
    expect({ redanGjorda: r.redanGjorda, lektioner: r.lektioner, fran: r.fran }).toEqual({ redanGjorda: 2, lektioner: 3, fran: '2026-11-24' });
    // En klass som är klar med kapitlet lämnas helt i fred
    const KLAR = '2026-12-02';
    const klar = anvandKapitelIKlass(s, 'a', 'b', 3, KLAR);
    expect({ andrad: klar.andrad, orsak: klar.orsak }).toEqual({ andrad: false, orsak: 'genomfort' });
    expect(klar.s).toBe(s);
  });

  it('varje klass får kapitlet på sitt eget schema, och det spelar ingen roll i vilken klass det planerades', () => {
    const s = planerad();
    const c = anvandKapitelIKlass(anvandKapitelIKlass(s, 'a', 'b', 3, IDAG).s, 'a', 'c', 3, IDAG);
    expect(plan(c.s, 'c')).toEqual([
      '11-09 2.1 Procent', '11-13 2.2 Ränta', '11-16 3.1 Omkrets och area', '11-20 3.1 Omkrets och area d2', '11-23 3.1 Omkrets och area d3',
      '11-27 Genomgång av diagnosen', '11-30 3.2 Cirkelns area', '12-04 4.1 Uttryck', '12-07 4.2 Ekvationer',
    ]);
    // Från 8B vidare till en ny 8A ger samma kapitel tillbaka
    const tillbaka = anvandKapitelIKlass(anvandKapitelIKlass(bygg(), 'b', 'a', 3, IDAG).s, 'b', 'a', 3, IDAG);
    expect(tillbaka.andrad).toBe(false);
    const fran8b = anvandKapitelIKlass(c.s, 'b', 'a', 3, IDAG);
    expect({ andrad: fran8b.andrad, orsak: fran8b.orsak }).toEqual({ andrad: false, orsak: 'lika' });
  });

  it('klasserna måste ha samma bok, och kapitlet måste finnas i planeringen', () => {
    const s = planerad();
    expect(() => anvandKapitelIKlass(s, 'a', 'd', 3, IDAG)).toThrow('Klasserna måste använda samma bok i ämnet.');
    expect(() => anvandKapitelIKlass(s, 'a', 'a', 3, IDAG)).toThrow('Välj en annan klass.');
    expect(() => anvandKapitelIKlass(s, 'a', 'b', 7, IDAG)).toThrow('Kapitel 7 ligger inte i planeringen.');
  });
});
