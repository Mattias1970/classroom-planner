/**
 * Del 280 · Klasser i bokstavsordning, ämnet som visas vid klassbyte i Planering, och avklarade lektioner
 * räknade ur datumet.
 */
import { describe, expect, it } from 'vitest';
import {
  amneVidKlassbyte, amnesPlanFor, avklaradeLektioner, bokFromImport, hamtaLektionsplan, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare,
  sattLektionsplan, sorteraKlasser, sparaBok, tomStruktur, type Struktur,
} from '../src/index.js';

const bok = (id: string, amne: string) => bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id, titel: `${amne}boken`, förlag: 'L', ämne: amne, årskurs: 8, kapitelMeta: { '1': { name: 'Ett', col: '#2f5aa8' } } },
  lektioner: { '1': [{ id: 1, type: 'regular', avsnitt: '1.1 A', del: 1 }, { id: 2, type: 'regular', avsnitt: '1.2 B', del: 1 }, { id: 3, type: 'exam', avsnitt: 'Prov kapitel 1', del: 1 }] },
}));
/**
 * 8A: Biologi (tis), Matematik (mån). 8B: Biologi (ons), Kemi (fre), Matematik (tor). 8C: Kemi (fre) och Teknik (mån, utan planering).
 * Läsåret börjar mån 30/11 2026 — tre lektioner per ämne, en i veckan.
 */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  for (const [id, amne] of [['bi', 'Biologi'], ['ma', 'Matematik'], ['ke', 'Kemi'], ['tk', 'Teknik']]) s = sparaBok(s, bok(id, amne));
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'MaNO' });
  for (const [id, namn] of [['b', '8B'], ['c', '8C'], ['a', '8A']]) s = laggTillKlass(s, { id, tjanstId: 'tj', namn });
  const amne = (id: string, klassId: string, namn: string, bokId: string, dag: number, plan = true) => {
    s = laggTillAmne(s, { id, klassId, namn, bokId, schema: [{ dag, start: '09:00', slut: '10:00' }] });
    if (plan) s = registreraPlanering(s, { id: `p-${id}`, amneId: id, bokId, skapad: '2026-11-01' });
  };
  amne('biA', 'a', 'Biologi', 'bi', 2); amne('maA', 'a', 'Matematik', 'ma', 1);
  amne('biB', 'b', 'Biologi', 'bi', 3); amne('keB', 'b', 'Kemi', 'ke', 5); amne('maB', 'b', 'Matematik', 'ma', 4);
  amne('keC', 'c', 'Kemi', 'ke', 5); amne('tkC', 'c', 'Teknik', 'tk', 1, false);
  return s;
}

describe('Del 280 · klasserna i bokstavsordning', () => {
  it('svensk ordning med siffror som tal; originalet rörs inte', () => {
    const klasser = [{ namn: '8B' }, { namn: '10A' }, { namn: '8A' }, { namn: '7Ö' }, { namn: '7Å' }, { namn: '9C' }];
    expect(sorteraKlasser(klasser).map((k) => k.namn)).toEqual(['7Å', '7Ö', '8A', '8B', '9C', '10A']);
    expect(klasser[0].namn).toBe('8B');
    expect(sorteraKlasser(bygg().klasser).map((k) => k.namn)).toEqual(['8A', '8B', '8C']);
  });
});

describe('Del 280 · ämnet vid klassbyte i Planering', () => {
  it('samma ämne i den nya klassen — inte klassens första ämne i bokstavsordning', () => {
    const s = bygg();
    expect(amneVidKlassbyte(s, 'b', 'maA', '2026-12-01')).toBe('maB');
    expect(amneVidKlassbyte(s, 'a', 'maB', '2026-12-01')).toBe('maA');
    expect(amneVidKlassbyte(s, 'a', 'biB', '2026-12-01')).toBe('biA');
  });

  it('finns ämnet inte i klassen: ämnet med den närmast kommande lektionen', () => {
    const s = bygg();
    // 8A har ingen Kemi. Tisdag 1/12: Biologi har lektion i dag, Matematik först nästa måndag
    expect(amneVidKlassbyte(s, 'a', 'keB', '2026-12-01')).toBe('biA');
    // Onsdag 2/12: Matematik på måndag 7/12 kommer före Biologi på tisdag 8/12
    expect(amneVidKlassbyte(s, 'a', 'keB', '2026-12-02')).toBe('maA');
    // 8B har ingen Teknik. Torsdag 3/12: Matematik har lektion i dag
    expect(amneVidKlassbyte(s, 'b', 'tkC', '2026-12-03')).toBe('maB');
  });

  it('när allt har varit: ämnet som senast hade en lektion; utan planering alls: det första i bokstavsordning', () => {
    const s = bygg();
    // I juli har alla lektioner varit: 8A Biologi slutade tis 15/12, Matematik mån 14/12
    expect(amneVidKlassbyte(s, 'a', 'keB', '2027-07-01')).toBe('biA');
    // 8C från Matematik: Kemi har planering, Teknik har ingen
    expect(amneVidKlassbyte(s, 'c', 'maB', '2026-12-01')).toBe('keC');
    const utan = { ...s, planeringar: [] };
    expect(amneVidKlassbyte(utan, 'c', 'maB', '2026-12-01')).toBe('keC');
    expect(amneVidKlassbyte(s, 'saknas', 'maB', '2026-12-01')).toBeNull();
    expect(amneVidKlassbyte(s, 'b', undefined, '2026-12-03')).toBe('maB');
  });
});

describe('Del 280 · avklarade lektioner', () => {
  it('lektioner vars datum har passerat räknas — dagens lektion först när dagen är slut', () => {
    const s = bygg();
    const plan = amnesPlanFor(s, 'biA', '2026-12-01')!.a;
    expect(plan.map((r) => r.datum)).toEqual(['2026-12-01', '2026-12-08', '2026-12-15']);
    expect(avklaradeLektioner(s, 'biA', plan, '2026-12-01')).toBe(0);
    expect(avklaradeLektioner(s, 'biA', plan, '2026-12-02')).toBe(1);
    expect(avklaradeLektioner(s, 'biA', plan, '2026-12-15')).toBe(2);
    // Provet har varit: allt är avklarat utan att något är avbockat
    expect(avklaradeLektioner(s, 'biA', plan, '2026-12-16')).toBe(3);
    expect(hamtaLektionsplan(s, 'biA', 0) ?? null).toBeNull();
  });

  it('en lektion som läraren bockar av i förväg räknas också, och räknas inte två gånger när datumet har passerat', () => {
    let s = bygg();
    s = sattLektionsplan(s, { id: 'lp', amneId: 'biA', lektionsIndex: 2, klar: true });
    const plan = amnesPlanFor(s, 'biA', '2026-12-01')!.a;
    expect(avklaradeLektioner(s, 'biA', plan, '2026-12-01')).toBe(1);
    expect(avklaradeLektioner(s, 'biA', plan, '2026-12-09')).toBe(3);
    expect(avklaradeLektioner(s, 'biA', plan, '2027-01-10')).toBe(3);
  });
});
