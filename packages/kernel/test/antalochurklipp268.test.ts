/**
 * Del 268 · Antal lektioner på ett avsnitt ändras också när avsnittet har börjat eller är klart, och delar av en
 * planering kan kopieras, klippas ut och klistras in (flera lektioner åt gången).
 */
import { describe, expect, it } from 'vitest';
import {
  amnesPlanFor, avsnittetsLektioner, bokFromImport, hamtaLektionsplan, klippUtLektioner, klistraInLektioner, kopieraLektion, planeringstavla, sattAntalIUtkast, utkastFranPlan, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst,
  registreraPlanering, resetIdRaknare, sattAntalLektionerIPlan, sattAntalPaAvsnitt, sattLektionsplan, sparaBok, tomStruktur, type Struktur,
} from '../src/index.js';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: {
    '3': [
      { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '—' },
      { id: 2, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 2, ett: '—', två: '11–20', tre: '21–30' },
      { id: 3, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–8', två: '9–16', tre: '17–24' },
      { id: 4, type: 'regular', avsnitt: '3.3 Volym', del: 1 }, { id: 5, type: 'repetition', avsnitt: 'Blandade uppgifter', del: 1 },
    ],
  },
}));
/** Fem lektioner från mån 9/11 på mån, tis, ons och fre: 9, 10, 11, 13 och 16 november. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-09', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8A' });
  s = laggTillAmne(s, { id: 'ma', klassId: 'k', namn: 'Matematik', bokId: 'ma',
    schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 2, start: '10:15', slut: '11:15' }, { dag: 3, start: '08:25', slut: '09:15' }, { dag: 5, start: '12:50', slut: '13:40' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'ma', bokId: 'ma', skapad: '2026-11-01' });
  return sattLektionsplan(s, { id: 'lp1', amneId: 'ma', lektionsIndex: 1, genomgang: 'Sammansatta figurer', klar: true });
}
const TIDIGT = '2026-11-05';        // inget har varit
const SENT = '2026-11-12';          // 9, 10 och 11 november har varit: 3.1 (två lektioner) och 3.2 är gjorda
const rader = (s: Struktur, idag = TIDIGT) => (amnesPlanFor(s, 'ma', idag, false)?.a ?? []).filter((r) => r.datum !== null);
const plan = (s: Struktur, idag = TIDIGT) => rader(s, idag).map((r) => `${r.datum!.slice(5)} ${r.lektion.avsnitt} d${r.lektion.del}`);
const nyckel = (s: Struktur, datum: string) => rader(s).find((r) => r.datum === datum)!.nyckel!;
const FORE = ['11-09 3.1 Omkrets och area d1', '11-10 3.1 Omkrets och area d2', '11-11 3.2 Cirkelns area d1', '11-13 3.3 Volym d1', '11-16 Blandade uppgifter d1'];

describe('Del 268 · antal lektioner på ett avsnitt', () => {
  it('avsnittets lektioner räknas ur planeringen, från vilken av dem som helst', () => {
    const s = bygg();
    expect(plan(s)).toEqual(FORE);
    expect(avsnittetsLektioner(s, 'ma', nyckel(s, '2026-11-10'), SENT)).toMatchObject({ kapitel: 3, avsnitt: '3.1 Omkrets och area', antal: 2, genomforda: 2 });
    expect(avsnittetsLektioner(s, 'ma', nyckel(s, '2026-11-13'), SENT)).toMatchObject({ avsnitt: '3.3 Volym', antal: 1, genomforda: 0 });
  });

  it('fler: nya delar läggs efter avsnittets sista lektion med dess uppgifter ur boken, utan lektionskort — resten flyttas senare', () => {
    const s = bygg();
    const r = sattAntalPaAvsnitt(s, 'ma', nyckel(s, '2026-11-09'), 4, TIDIGT);
    expect({ avsnitt: r.avsnitt, fore: r.fore, efter: r.efter }).toEqual({ avsnitt: '3.1 Omkrets och area', fore: 2, efter: 4 });
    expect(plan(r.s)).toEqual(['11-09 3.1 Omkrets och area d1', '11-10 3.1 Omkrets och area d2', '11-11 3.1 Omkrets och area d3', '11-13 3.1 Omkrets och area d4', '11-16 3.2 Cirkelns area d1', '11-17 3.3 Volym d1', '11-18 Blandade uppgifter d1']);
    expect(rader(r.s)[2].lektion).toMatchObject({ niva2: '11–20', niva3: '21–30', del: 3 });          // som del 2
    expect(hamtaLektionsplan(r.s, 'ma', 2)).toBeNull();          // de nya delarna börjar utan lektionskort
    expect(hamtaLektionsplan(r.s, 'ma', 1)).toMatchObject({ genomgang: 'Sammansatta figurer', klar: true });
  });

  it('färre: avsnittets sista lektioner tas bort och resten flyttas tidigare; fler igen ger tillbaka bokens del', () => {
    const s = bygg();
    const en = sattAntalPaAvsnitt(s, 'ma', nyckel(s, '2026-11-10'), 1, TIDIGT);
    expect(plan(en.s)).toEqual(['11-09 3.1 Omkrets och area d1', '11-10 3.2 Cirkelns area d1', '11-11 3.3 Volym d1', '11-13 Blandade uppgifter d1']);
    const tva = sattAntalPaAvsnitt(en.s, 'ma', nyckel(en.s, '2026-11-09'), 2, TIDIGT);
    expect(plan(tva.s)).toEqual(FORE);
    expect(rader(tva.s)[1].lektion).toMatchObject({ niva1: '—', niva3: '21–30', del: 2 });          // bokens del 2, inte en kopia av del 1
    // Samma antal ändrar ingenting
    expect(sattAntalPaAvsnitt(s, 'ma', nyckel(s, '2026-11-09'), 2, TIDIGT).s).toBe(s);
  });

  it('ett avsnitt som är klart: ändringen görs bara på lärarens val, och då hamnar de kommande lektionerna rätt', () => {
    const s = bygg();
    const n = nyckel(s, '2026-11-10');
    // 3.1 tog tre lektioner: del 3 hamnar på ons 11/11 och allt efter kommer ett pass senare
    expect(() => sattAntalPaAvsnitt(s, 'ma', n, 3, SENT)).toThrow(/har varit/);
    const tre = sattAntalPaAvsnitt(s, 'ma', n, 3, SENT, true);
    expect(plan(tre.s, SENT)).toEqual(['11-09 3.1 Omkrets och area d1', '11-10 3.1 Omkrets och area d2', '11-11 3.1 Omkrets och area d3', '11-13 3.2 Cirkelns area d1', '11-16 3.3 Volym d1', '11-17 Blandade uppgifter d1']);
    // 3.1 tog bara en lektion: del 2 tas bort och allt efter kom ett pass tidigare
    expect(() => sattAntalPaAvsnitt(s, 'ma', n, 1, SENT)).toThrow(/har varit/);
    const en = sattAntalPaAvsnitt(s, 'ma', n, 1, SENT, true);
    expect(plan(en.s, SENT)).toEqual(['11-09 3.1 Omkrets och area d1', '11-10 3.2 Cirkelns area d1', '11-11 3.3 Volym d1', '11-13 Blandade uppgifter d1']);
    // Ett kommande avsnitt ändras utan särskilt val
    expect(plan(sattAntalPaAvsnitt(s, 'ma', nyckel(s, '2026-11-13'), 2, SENT).s, SENT).slice(3)).toEqual(['11-13 3.3 Volym d1', '11-16 3.3 Volym d2', '11-17 Blandade uppgifter d1']);
  });

  it('gränserna 1–8, och avsnitt som redan har extra lektioner från ämnets inställning', () => {
    const s = bygg();
    const n = nyckel(s, '2026-11-11');
    expect(() => sattAntalPaAvsnitt(s, 'ma', n, 0, TIDIGT)).toThrow('Ett avsnitt kan ha 1–8 lektioner.');
    expect(() => sattAntalPaAvsnitt(s, 'ma', n, 9, TIDIGT)).toThrow('Ett avsnitt kan ha 1–8 lektioner.');
    expect(plan(sattAntalPaAvsnitt(s, 'ma', n, 8, TIDIGT).s).filter((x) => x.includes('3.2')).map((x) => x.slice(-2))).toEqual(['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8']);
    // Den äldre inställningen (antal per delkapitel) gav 3.2 tre lektioner — de räknas och går att minska och öka
    const gammal = sattAntalLektionerIPlan(s, 'ma', '3:3.2', 3, TIDIGT);
    expect(plan(gammal).filter((x) => x.includes('3.2'))).toEqual(['11-11 3.2 Cirkelns area d1', '11-13 3.2 Cirkelns area d2', '11-16 3.2 Cirkelns area d3']);
    const tva = sattAntalPaAvsnitt(gammal, 'ma', nyckel(gammal, '2026-11-11'), 2, TIDIGT);
    expect(plan(tva.s)).toEqual(['11-09 3.1 Omkrets och area d1', '11-10 3.1 Omkrets och area d2', '11-11 3.2 Cirkelns area d1', '11-13 3.2 Cirkelns area d2', '11-16 3.3 Volym d1', '11-17 Blandade uppgifter d1']);
    const fyra = sattAntalPaAvsnitt(tva.s, 'ma', nyckel(tva.s, '2026-11-11'), 4, TIDIGT);
    expect(plan(fyra.s).filter((x) => x.includes('3.2')).map((x) => x.slice(-2))).toEqual(['d1', 'd2', 'd3', 'd4']);
  });
});

describe('Del 268 · klipp ut och klistra in delar av planeringen', () => {
  it('klipp ut: lektionerna försvinner ur planeringen och resten flyttas tidigare; klistra in lägger dem på nya platsen med samma del, kort och kryss', () => {
    const s = bygg();
    const u = klippUtLektioner(s, 'ma', [nyckel(s, '2026-11-10')], TIDIGT);
    expect(plan(u.s)).toEqual(['11-09 3.1 Omkrets och area d1', '11-10 3.2 Cirkelns area d1', '11-11 3.3 Volym d1', '11-13 Blandade uppgifter d1']);
    expect(u.kopior).toEqual([{ bokId: 'ma', kapitel: 3, lektionId: 2, rubrik: '3.1 Omkrets och area', del: 2, typ: 'lektion', detaljer: { genomgang: 'Sammansatta figurer' }, klar: true }]);
    expect({ fran: u.fran, framflyttade: u.framflyttade }).toEqual({ fran: '2026-11-10', framflyttade: 3 });
    const r = klistraInLektioner(u.s, 'ma', nyckel(u.s, '2026-11-11'), u.kopior, TIDIGT);          // efter 3.3 Volym
    expect(plan(r.s)).toEqual(['11-09 3.1 Omkrets och area d1', '11-10 3.2 Cirkelns area d1', '11-11 3.3 Volym d1', '11-13 3.1 Omkrets och area d2', '11-16 Blandade uppgifter d1']);
    expect(r.lektioner).toEqual([{ rubrik: '3.1 Omkrets och area', del: 2, datum: '2026-11-13' }]);
    expect(hamtaLektionsplan(r.s, 'ma', 3)).toMatchObject({ genomgang: 'Sammansatta figurer', klar: true });
  });

  it('flera lektioner åt gången: de klistras in i följd, i samma ordning', () => {
    const s = bygg();
    const u = klippUtLektioner(s, 'ma', [nyckel(s, '2026-11-11'), nyckel(s, '2026-11-09')], TIDIGT);          // ordningen i planeringen gäller
    expect(u.kopior.map((k) => `${k.rubrik} d${k.del}`)).toEqual(['3.1 Omkrets och area d1', '3.2 Cirkelns area d1']);
    expect(plan(u.s)).toEqual(['11-09 3.1 Omkrets och area d2', '11-10 3.3 Volym d1', '11-11 Blandade uppgifter d1']);
    const r = klistraInLektioner(u.s, 'ma', nyckel(u.s, '2026-11-11'), u.kopior, TIDIGT);
    expect(plan(r.s)).toEqual(['11-09 3.1 Omkrets och area d2', '11-10 3.3 Volym d1', '11-11 Blandade uppgifter d1', '11-13 3.1 Omkrets och area d1', '11-16 3.2 Cirkelns area d1']);
    // Kopior av två lektioner (förlagorna står kvar) blir nästa delar
    const k = [nyckel(s, '2026-11-09'), nyckel(s, '2026-11-10')].map((n) => kopieraLektion(s, 'ma', n, TIDIGT));
    const tva = klistraInLektioner(s, 'ma', nyckel(s, '2026-11-16'), k, TIDIGT);
    expect(plan(tva.s).slice(4)).toEqual(['11-16 Blandade uppgifter d1', '11-17 3.1 Omkrets och area d3', '11-18 3.1 Omkrets och area d4']);
    expect(tva.lektioner.map((x) => x.del)).toEqual([3, 4]);
  });

  it('lektioner som har varit klipps bara ut på lärarens val; tomt urval och tomt urklipp ger tydliga fel', () => {
    const s = bygg();
    expect(() => klippUtLektioner(s, 'ma', [nyckel(s, '2026-11-10')], SENT)).toThrow(/har varit/);
    expect(plan(klippUtLektioner(s, 'ma', [nyckel(s, '2026-11-10')], SENT, true).s, SENT)).toHaveLength(4);
    expect(() => klippUtLektioner(s, 'ma', [], TIDIGT)).toThrow('Välj minst en lektion att klippa ut.');
    expect(() => klistraInLektioner(s, 'ma', nyckel(s, '2026-11-10'), [], TIDIGT)).toThrow('Urklippet är tomt.');
  });
});

describe('Del 268 · antal lektioner i ett utkast på Planeringstavlan', () => {
  const kort = (s: Struktur, u: Parameters<typeof planeringstavla>[2]) => planeringstavla(s, 'ma', u, SENT).kolumner.filter((k) => !k.tom).map((k) => `${k.datum!.slice(5)} ${k.rubrik}${k.egen?.kopia !== undefined ? ` d${k.egen.kopia.del}` : ''}`);

  it('fler och färre kort i utkastet — planeringen ändras inte, och lektionerna före startdatum räknas med', () => {
    const s = bygg();
    const u = utkastFranPlan(s, 'ma', SENT, SENT, 'Utkast');
    expect(kort(s, u)).toEqual(['11-13 3.3 Volym', '11-16 Blandade uppgifter']);
    const tre = sattAntalIUtkast(s, 'ma', u, u.teori[0], 3, SENT);
    expect(kort(s, tre)).toEqual(['11-13 3.3 Volym', '11-16 3.3 Volym d2', '11-17 3.3 Volym d3', '11-18 Blandade uppgifter']);
    expect(plan(s, SENT)).toEqual(FORE);
    expect(kort(s, sattAntalIUtkast(s, 'ma', tre, tre.teori[0], 1, SENT))).toEqual(['11-13 3.3 Volym', '11-16 Blandade uppgifter']);
    expect(sattAntalIUtkast(s, 'ma', u, u.teori[0], 1, SENT)).toBe(u);          // samma antal ändrar ingenting
    expect(() => sattAntalIUtkast(s, 'ma', u, u.teori[0], 9, SENT)).toThrow('Ett avsnitt kan ha 1–8 lektioner.');
    expect(() => sattAntalIUtkast(s, 'ma', u, '9:9', 2, SENT)).toThrow('Kortet finns inte i utkastet.');
  });

  it('ett avsnitt som började före startdatum: delarna därifrån räknas, numreras vidare och kan inte tas bort från utkastet', () => {
    // 3.2 får tre lektioner: del 1 ons 11/11 (har varit), del 2 och 3 fre 13/11 och mån 16/11
    const s = sattAntalPaAvsnitt(bygg(), 'ma', '3:3', 3, TIDIGT).s;
    const u = utkastFranPlan(s, 'ma', SENT, SENT, 'Utkast');
    expect(kort(s, u).slice(0, 2)).toEqual(['11-13 3.2 Cirkelns area d2', '11-16 3.2 Cirkelns area d3']);
    const fyra = sattAntalIUtkast(s, 'ma', u, u.teori[0], 4, SENT);          // fyra totalt = en till i utkastet
    expect(kort(s, fyra).slice(0, 3)).toEqual(['11-13 3.2 Cirkelns area d2', '11-16 3.2 Cirkelns area d3', '11-17 3.2 Cirkelns area d4']);
    expect(kort(s, sattAntalIUtkast(s, 'ma', u, u.teori[0], 1, SENT))[0]).toBe('11-13 3.3 Volym');          // bara delen före startdatum blir kvar
  });
});
