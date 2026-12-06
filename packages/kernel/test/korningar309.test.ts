/**
 * Del 309 · Olika körningar av samma quiz står kvar — men bara när appen är säker: en annan dag, en annan fil och
 * en riktig körning. Ett avbrutet quiz (under 30 % av de möjliga svaren) är ingen egen körning.
 */
import { describe, expect, it } from 'vitest';
import {
  filerMedFaSvar, importeraKorning, importeraResultat, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst,
  provSammanstallning, registreraFil, sparraFil, tidigareKorningar, tillfalleIndex, tomStruktur, type FragaSvar, type ImportUnderlag,
  type ResultatKalla, type Struktur,
} from '../src/index.js';

const NAMN = ['Anna Berg', 'Omar Ali', 'Pia Provlund', 'Ted Testsson', 'Kim Testsson', 'Lo Övnegård', 'Mira Berg', 'Sam Provlund', 'Hugo Ali', 'Vera Berg'];
const PROV = 'Quiz 1.2a';

function bygg(): Struktur {
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'MA' });
  s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'ma', klassId: 'k', namn: 'Matematik', schema: [{ dag: 1, start: '08:15', slut: '09:15' }] });
  NAMN.forEach((n, i) => { s = laggTillElev(s, { id: `e${i}`, klassId: 'k', namn: n, grupp: 'A' }); });
  return s;
}

/** Fyra besvarade frågor; `poang` av dem rätt. */
const svar = (poang: number): FragaSvar[] => [0, 1, 2, 3].map((i) => ({ fraga: `Fråga ${i + 1}`, svar: i < poang ? `A. rätt${i}` : 'B. fel', ratt: i < poang, facit: `A. rätt${i}` }));

const filnamn = (datum: string, tid: string, extra = '') => `Class_${datum.replace(/-/g, '_')}__${tid.replace(':', '_')}_QZ_Quiz_1.2a${extra}.xlsx`;

function underlag(datum: string, tid: string | undefined, namn: string[], poang: number, kalla: ResultatKalla = 'socrative-laxforhor'): ImportUnderlag {
  return {
    klassId: 'k', amneId: 'ma', kalla, prov: PROV, datum, rum: 'MATTE8B', autoTyp: true, ...(tid !== undefined ? { tid } : {}),
    rader: namn.map((n) => ({ namn: n, poang, maxPoang: 4, svar: svar(poang) })),
  };
}

/** Importerar en körning som appen gör det: via importeraKorning och sedan filregistret. */
function kor(s: Struktur, datum: string, tid: string, namn: string[], poang: number, opt: { fil?: string; behall?: boolean } = {}) {
  const fil = opt.fil ?? filnamn(datum, tid);
  const u = importeraKorning(s, underlag(datum, tid, namn, poang), fil);
  const st = registreraFil(u.s, { amneId: 'ma', filnamn: fil, importerad: `${datum}T12:00:00Z`, kalla: 'socrative-laxforhor', prov: PROV, datum, rum: 'MATTE8B',
    traffar: u.traffar, ...(opt.behall === true ? { behallTrotsFaSvar: true } : {}) });
  return { s: st, u };
}

const annasDatum = (s: Struktur) => (s.resultat ?? []).filter((r) => r.elevId === 'e0' && r.prov === PROV).map((r) => `${r.datum} ${r.poang}`).sort();

describe('Del 309 · samma quiz en annan dag', () => {
  it('båda körningarna står kvar — och varje körning blir ett eget tillfälle', () => {
    const mandag = kor(bygg(), '2026-11-09', '08:20', NAMN, 2);
    const torsdag = kor(mandag.s, '2026-11-12', '08:20', NAMN, 4);
    expect(torsdag.u.tidigare).toEqual([{ datum: '2026-11-09', tid: '08:20', amneId: 'ma', elever: 10, andel: 1, skal: 'olika-korningar', behalls: true }]);
    expect(torsdag.u.underlag.behallKorningar).toEqual(['2026-11-09']);
    expect(torsdag.u.flera).toBe(10);
    expect(annasDatum(torsdag.s)).toEqual(['2026-11-09 2', '2026-11-12 4']);
    expect(torsdag.s.resultat).toHaveLength(20);
    // Tre dagar mellan körningarna (inom halvklassfönstret) — ändå två tillfällen, med tio elever var
    expect(tillfalleIndex(torsdag.s.resultat!).tillfallen.map((t) => t.resultat.length)).toEqual([10, 10]);
    // Sammanställningen visar den senaste körningen och räknar den tidigare
    const anna = provSammanstallning(torsdag.s, 'k', PROV).find((r) => r.elev.id === 'e0')!;
    expect([anna.resultat?.datum, anna.tidigare.map((r) => r.datum)]).toEqual(['2026-11-12', ['2026-11-09']]);
  });

  it('en körning delas aldrig: eleven som var borta förra gången hamnar i samma tillfälle som resten av körningen', () => {
    // Vera var borta på måndagen och står först i torsdagens fil — förut hamnade hon i måndagens tillfälle
    const mandag = kor(bygg(), '2026-11-09', '08:20', NAMN.slice(0, 9), 2);
    const torsdag = kor(mandag.s, '2026-11-12', '08:20', ['Vera Berg', ...NAMN.slice(0, 9)], 4);
    const t = tillfalleIndex(torsdag.s.resultat!).tillfallen;
    expect(t.map((x) => [x.resultat[0].datum, x.resultat.length, new Set(x.resultat.map((r) => r.datum)).size])).toEqual([['2026-11-09', 9, 1], ['2026-11-12', 10, 1]]);
    // En halvklass utan gemensamma elever slås fortfarande ihop med förra sessionen
    const a = importeraKorning(bygg(), underlag('2026-11-09', '08:20', NAMN.slice(0, 5), 2), filnamn('2026-11-09', '08:20'));
    const b = importeraKorning(a.s, underlag('2026-11-12', '08:20', NAMN.slice(5), 4), filnamn('2026-11-12', '08:20'));
    expect(tillfalleIndex(b.s.resultat!).tillfallen.map((x) => x.resultat.length)).toEqual([10]);
  });

  it('en tredje körning lägger sig bredvid de två första; en omimport av körning två ersätter bara den', () => {
    let s = kor(bygg(), '2026-11-09', '08:20', NAMN, 2).s;
    s = kor(s, '2026-11-12', '08:20', NAMN, 3).s;
    s = kor(s, '2026-11-16', '08:20', NAMN, 4).s;
    expect(annasDatum(s)).toEqual(['2026-11-09 2', '2026-11-12 3', '2026-11-16 4']);
    // Samma fil som torsdagens, nu med rättade poäng
    const om = kor(s, '2026-11-12', '08:20', NAMN, 1);
    expect(om.u.tidigare.map((t) => [t.datum, t.skal])).toEqual([['2026-11-09', 'olika-korningar'], ['2026-11-12', 'samma-dag'], ['2026-11-16', 'olika-korningar']]);
    expect(annasDatum(om.s)).toEqual(['2026-11-09 2', '2026-11-12 1', '2026-11-16 4']);
  });

  it('läraren svarar senare på en namnfråga (Del 181): underlaget bär dagarna, och körningen står kvar', () => {
    const mandag = kor(bygg(), '2026-11-09', '08:20', NAMN, 2);
    const torsdag = kor(mandag.s, '2026-11-12', '08:20', NAMN, 4);
    const igen = importeraResultat(torsdag.s, { ...torsdag.u.underlag, beslut: { 'anna berg': { elevId: 'e0', atgard: 'ersatt' } } });
    expect(annasDatum(igen.s)).toEqual(['2026-11-09 2', '2026-11-12 4']);
  });
});

describe('Del 309 · det appen inte är säker på ersätts som förut', () => {
  it('samma dag är en omstart eller en rättad fil', () => {
    const forst = kor(bygg(), '2026-11-09', '08:20', NAMN, 2);
    const omstart = kor(forst.s, '2026-11-09', '08:40', NAMN, 3);
    expect(omstart.u.tidigare.map((t) => t.skal)).toEqual(['samma-dag']);
    expect(annasDatum(omstart.s)).toEqual(['2026-11-09 3']);
    expect(omstart.s.resultat).toHaveLength(10);
  });

  it('samma fil med ett annat datum (planeringen flyttad, datumet rättat) är samma körning', () => {
    const forst = kor(bygg(), '2026-11-09', '08:20', NAMN, 2);
    const fil = filnamn('2026-11-09', '08:20');
    const omimport = kor(forst.s, '2026-11-10', '08:20', NAMN, 2, { fil });
    expect(omimport.u.tidigare.map((t) => t.skal)).toEqual(['samma-fil']);
    expect(annasDatum(omimport.s)).toEqual(['2026-11-10 2']);
  });

  it('samma rapport nedladdad två gånger ("(1)") har samma starttid — samma körning', () => {
    const forst = kor(bygg(), '2026-11-09', '08:20', NAMN, 2);
    const kopia = kor(forst.s, '2026-11-11', '08:20', NAMN, 2, { fil: filnamn('2026-11-09', '08:20', ' (1)') });
    expect(kopia.u.tidigare.map((t) => t.skal)).toEqual(['samma-fil']);
    expect(annasDatum(kopia.s)).toEqual(['2026-11-11 2']);
  });

  it('utan fil i registret avgör klockslaget — och utan klockslag ersätts resultatet', () => {
    const utanTid = importeraResultat(bygg(), underlag('2026-11-09', undefined, NAMN, 2)).s;
    const a = importeraKorning(utanTid, underlag('2026-11-12', '08:20', NAMN, 4), filnamn('2026-11-12', '08:20'));
    expect(a.tidigare.map((t) => t.skal)).toEqual(['okand']);
    expect(annasDatum(a.s)).toEqual(['2026-11-12 4']);

    const medTid = importeraResultat(bygg(), underlag('2026-11-09', '10:05', NAMN, 2)).s;
    const b = importeraKorning(medTid, underlag('2026-11-12', '08:20', NAMN, 4), filnamn('2026-11-12', '08:20'));
    expect(b.tidigare.map((t) => t.skal)).toEqual(['olika-korningar']);
    expect(annasDatum(b.s)).toEqual(['2026-11-09 2', '2026-11-12 4']);
    // Samma klockslag utan fil: kan vara samma körning med ett annat datum — ersätts
    const sammaTid = importeraResultat(bygg(), underlag('2026-11-09', '08:20', NAMN, 2)).s;
    expect(tidigareKorningar(sammaTid, underlag('2026-11-12', '08:20', NAMN, 4), filnamn('2026-11-12', '08:20')).map((t) => t.skal)).toEqual(['samma-fil']);
  });

  it('Magma och DigiExam har egna regler och berörs inte', () => {
    const s = importeraResultat(bygg(), underlag('2026-11-09', '08:20', NAMN, 2, 'magma')).s;
    expect(tidigareKorningar(s, underlag('2026-11-12', '08:20', NAMN, 4, 'magma'))).toEqual([]);
  });
});

describe('Del 309 · ett avbrutet quiz är ingen egen körning', () => {
  it('avbrutet först (två av tio har svarat): den riktiga körningen en annan dag ersätter det', () => {
    const avbrutet = kor(bygg(), '2026-11-09', '08:20', NAMN.slice(0, 2), 1);
    const riktig = kor(avbrutet.s, '2026-11-12', '08:20', NAMN, 4);
    expect(riktig.u.tidigare).toEqual([expect.objectContaining({ datum: '2026-11-09', elever: 2, andel: 0.2, skal: 'avbruten', behalls: false })]);
    expect(annasDatum(riktig.s)).toEqual(['2026-11-12 4']);
    expect(riktig.u.flera).toBe(0);
  });

  it('avbrutet efter den riktiga körningen: att ta bort det avbrutna tar aldrig bort den riktiga körningen', () => {
    const riktig = kor(bygg(), '2026-11-09', '08:20', NAMN, 3);
    const avbrutet = kor(riktig.s, '2026-11-12', '08:20', NAMN.slice(0, 2), 1);
    // Måndagens körning är riktig och står kvar; torsdagens avbrutna ligger bredvid och quizvakten hittar det
    expect(annasDatum(avbrutet.s)).toEqual(['2026-11-09 3', '2026-11-12 1']);
    const vakt = filerMedFaSvar(avbrutet.s);
    expect(vakt.map((v) => v.fil.datum)).toEqual(['2026-11-12']);
    const efter = sparraFil(avbrutet.s, vakt[0].fil.id, '2026-11-12');
    expect(annasDatum(efter)).toEqual(['2026-11-09 3']);
    expect((efter.resultat ?? []).filter((r) => r.prov === PROV)).toHaveLength(10);
  });

  it('en fil läraren valt att behålla trots få svar är en egen körning', () => {
    const fa = kor(bygg(), '2026-11-09', '08:20', NAMN.slice(0, 2), 1, { behall: true });
    const riktig = kor(fa.s, '2026-11-12', '08:20', NAMN, 4);
    expect(riktig.u.tidigare.map((t) => [t.skal, t.behalls])).toEqual([['olika-korningar', true]]);
    expect(annasDatum(riktig.s)).toEqual(['2026-11-09 1', '2026-11-12 4']);
  });
});
