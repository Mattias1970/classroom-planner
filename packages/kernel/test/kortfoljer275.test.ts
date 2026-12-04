/**
 * Del 275 · Lektionskorten ligger per plats i planeringen. När passen läggs om — schemat ändras, ett pass byter
 * mellan teori och laboration — ska korten följa sina lektioner. Annars hamnar en laborations kort på en
 * teorilektion (och en teorilektions filmer på en laboration).
 */
import { describe, expect, it } from 'vitest';
import {
  amnesPlanFor, bokFromImport, foljKortenMed, hamtaLektionsplan, kortetPassarRaden, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, pedagogiskPlanering, registreraPlanering,
  resetIdRaknare, sattLektionsplan, sattPassVal, sparaBok, tomStruktur, uppdateraAmne, type Struktur,
} from '../src/index.js';

const KE = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ke', titel: 'Spektrum Kemi', förlag: 'Liber', ämne: 'Kemi', årskurs: 8, kapitelMeta: { '7': { name: 'Organisk kemi', col: '#7e22ce' } } },
  lektioner: { '7': Array.from({ length: 8 }, (_, i) => ({ id: i + 1, type: 'regular', avsnitt: `7.${i + 1} Avsnitt ${i + 1}`, del: 1 })) },
}));
const IDAG = '2026-11-30';
/** Kemi i halvklass: måndag 10:00 helklass (teori), torsdag halvklass (laboration) — grupp B 08:00, grupp A 10:00. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: IDAG, slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, KE);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'ke', klassId: 'b', namn: 'Kemi', bokId: 'ke', halvklass: true, laborationsstandard: true, planFrystTill: IDAG,
    schema: [{ dag: 1, start: '10:00', slut: '11:00' }, { dag: 4, start: '10:00', slut: '11:00' }], schemaB: [{ dag: 1, start: '10:00', slut: '11:00' }, { dag: 4, start: '08:00', slut: '09:00' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'ke', bokId: 'ke', skapad: '2026-11-01' });
  // Kort: filmen på 7.2 (plats 2) och frågeställningen på laboration 2 (plats 3)
  s = sattLektionsplan(s, { id: 'film', amneId: 'ke', lektionsIndex: 2, filmer: ['Kolväten|https://app.binogi.se/l/kolvaeten'] });
  return sattLektionsplan(s, { id: 'labb', amneId: 'ke', lektionsIndex: 3, labFraga: 'Hur framställs en ester?' });
}
const plan = (s: Struktur) => amnesPlanFor(s, 'ke', IDAG, false)!.a.slice(0, 7).map((r, i) => `${i}:${r.lektion.avsnitt.replace(/ Avsnitt \d/, '')}`);
/** Var korten ligger: 'film→7.2', 'labb→Laboration 2'. */
const kort = (s: Struktur) => s.lektionsplaner.filter((p) => p.amneId === 'ke').sort((a, b) => a.id.localeCompare(b.id)).map((p) => `${p.id}→${amnesPlanFor(s, 'ke', IDAG, false)!.a[p.lektionsIndex].lektion.avsnitt.replace(/ Avsnitt \d/, '')}`);
const medFredag = (s: Struktur) => uppdateraAmne(s, 'ke', {
  schema: [{ dag: 1, start: '10:00', slut: '11:00' }, { dag: 4, start: '10:00', slut: '11:00' }, { dag: 5, start: '10:00', slut: '11:00' }],
  schemaB: [{ dag: 1, start: '10:00', slut: '11:00' }, { dag: 4, start: '08:00', slut: '09:00' }, { dag: 5, start: '10:00', slut: '11:00' }],
});

describe('Del 275 · korten följer sina lektioner när passen läggs om', () => {
  it('utgångsläget: filmen ligger på 7.2 och frågeställningen på laboration 2', () => {
    const s = bygg();
    expect(plan(s)).toEqual(['0:7.1', '1:Laboration 1', '2:7.2', '3:Laboration 2', '4:7.3', '5:Laboration 3', '6:7.4']);
    expect(kort(s)).toEqual(['film→7.2', 'labb→Laboration 2']);
  });

  it('ett nytt helklasspass i schemat: utan omkoppling hamnar laborationens kort på en teorilektion', () => {
    const fore = bygg();
    const efter = medFredag(fore);
    expect(plan(efter)).toEqual(['0:7.1', '1:Laboration 1', '2:7.2', '3:7.3', '4:Laboration 2', '5:7.4', '6:7.5']);
    // Så blev det förut: kortet ligger kvar på plats 3, som nu är teorilektionen 7.3
    expect(kort(efter)).toEqual(['film→7.2', 'labb→7.3']);
    // Nu följer korten sina lektioner
    const r = foljKortenMed(fore, efter, IDAG);
    expect(kort(r.s)).toEqual(['film→7.2', 'labb→Laboration 2']);
    expect([r.flyttade, r.borttagna]).toEqual([1, 0]);
    expect(hamtaLektionsplan(r.s, 'ke', 4)).toMatchObject({ id: 'labb', labFraga: 'Hur framställs en ester?' });
  });

  it('ett halvklasspass görs om till teori: filmen följer 7.3 och laborationens kort följer laborationen', () => {
    const s0 = sattLektionsplan(bygg(), { id: 'film3', amneId: 'ke', lektionsIndex: 4, filmer: ['Alkoholer|https://app.binogi.se/l/alkoholer'] });
    const torsdag = amnesPlanFor(s0, 'ke', IDAG, false)!.sessioner![1].nyckel;          // första torsdagens halvklasspass
    const efter = sattPassVal(s0, 'ke', torsdag, { typ: 'teori', kalla: 'nasta' });
    expect(plan(efter)).toEqual(['0:7.1', '1:7.2', '2:7.3', '3:Laboration 1', '4:7.4', '5:Laboration 2', '6:7.5']);
    const r = foljKortenMed(s0, efter, IDAG);
    expect(kort(r.s)).toEqual(['film→7.2', 'film3→7.3', 'labb→Laboration 2']);
    expect(r.flyttade).toBe(3);
  });

  it('ett kort vars laboration inte längre finns tas bort och räknas — inget hamnar på fel lektion', () => {
    const fore = bygg();
    // Torsdagarna tas bort ur schemat: inga halvklasspass, inga laborationer
    const efter = uppdateraAmne(fore, 'ke', { schema: [{ dag: 1, start: '10:00', slut: '11:00' }], schemaB: [{ dag: 1, start: '10:00', slut: '11:00' }] });
    const r = foljKortenMed(fore, efter, IDAG);
    expect(kort(r.s)).toEqual(['film→7.2']);
    expect([r.flyttade, r.borttagna]).toEqual([1, 1]);
  });

  it('en ändring som inte byter lektionernas följd rör inga kort', () => {
    const fore = bygg();
    const efter = uppdateraAmne(fore, 'ke', { schema: [{ dag: 1, start: '10:10', slut: '11:10' }, { dag: 4, start: '10:00', slut: '11:00' }], schemaB: [{ dag: 1, start: '10:10', slut: '11:10' }, { dag: 4, start: '08:00', slut: '09:00' }] });
    const r = foljKortenMed(fore, efter, IDAG);
    expect([r.flyttade, r.borttagna, r.s.lektionsplaner]).toEqual([0, 0, efter.lektionsplaner]);
  });
});

describe('Del 275 · passar kortets namn lektionen?', () => {
  it('en rättad stavning passar; ”Laboration 6” på en teorilektion eller ett annat delkapitel gör det inte', () => {
    const teori = { avsnitt: '7.6 Estrar ger smak och doft', typ: 'regular' as const };
    expect([undefined, '', '7.6 Estrar ger smak och doft!', 'Laboration 6', '7.2 Kolväten', 'Estrar'].map((n) => kortetPassarRaden(teori, n))).toEqual([true, true, true, false, false, false]);
    expect(kortetPassarRaden({ avsnitt: 'Laboration 3', typ: 'laboration' }, 'Laboration: Framställ en ester')).toBe(true);
    expect(kortetPassarRaden({ avsnitt: 'FINALEN', typ: 'repetition' }, 'Laboration 7')).toBe(false);
    expect(kortetPassarRaden({ avsnitt: 'FINALEN', typ: 'repetition' }, 'Finalen kapitel 7')).toBe(true);
  });
});

describe('Del 275 · den pedagogiska planeringens laborationer pekar på rätt lektionskort', () => {
  it('en laboration som står först i grupp B:s lista får sin plats i grupp A:s följd — där kortet ligger', () => {
    // Grupp B har sitt halvklasspass måndag 08:00 (före helklasspasset 10:00); grupp A har sitt på tisdag
    let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: IDAG, slut: '2027-06-11', dagar: [] });
    s = sparaBok(s, KE);
    s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO' });
    s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
    s = laggTillAmne(s, { id: 'ke', klassId: 'b', namn: 'Kemi', bokId: 'ke', halvklass: true, laborationsstandard: true, planFrystTill: IDAG,
      schema: [{ dag: 1, start: '10:00', slut: '11:00' }, { dag: 2, start: '10:00', slut: '11:00' }], schemaB: [{ dag: 1, start: '08:00', slut: '09:00' }, { dag: 1, start: '10:00', slut: '11:00' }] });
    s = registreraPlanering(s, { id: 'p', amneId: 'ke', bokId: 'ke', skapad: '2026-11-01' });
    const ap = amnesPlanFor(s, 'ke', IDAG, false)!;
    expect(ap.a.slice(0, 2).map((r) => r.nyckel)).toEqual(['7:1', 'lab:#1']);          // grupp A: teori måndag, laboration tisdag
    expect(ap.b.slice(0, 2).map((r) => r.nyckel)).toEqual(['lab:#1', '7:1']);          // grupp B: laboration måndag 08:00, teori 10:00
    const labb = pedagogiskPlanering(s, 'ke', 7, IDAG)!.laborationer[0];
    expect(labb).toMatchObject({ namn: 'Laboration 1', nyckel: 'lab:#1', lektionsIndex: 1 });          // förut 0 — teorilektionens kort
  });
});
