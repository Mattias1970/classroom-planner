/**
 * Del 308 · Kunskapskedjan: på lektionen (exit ticket) → efter läxan (samma begrepp i nästa läxförhör) → sitter kvar
 * (rätt även i läxförhöret därefter), för klassen, eleven och lektionen. Lektionerna bedöms med lärarens nivåer och
 * jämfört med vanligt.
 */
import { describe, expect, it } from 'vitest';
import {
  bokFromImport, importeraResultat, kunskapskedja, kedjaDatum, kedjaInsikt, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst,
  resetIdRaknare, sparaBok, tomStruktur, KEDJA_GRANS, RING_KVARTILER, type FragaSvar, type Struktur,
} from '../src/index.js';

const BOK = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'bio', titel: 'Spektrum Biologi', förlag: 'Liber', ämne: 'Biologi', årskurs: 8, kapitelMeta: { '6': { name: 'Kroppen', col: '#2f5aa8' } } },
  lektioner: { '6': [{ id: 1, type: 'regular', avsnitt: '6.1 Celler i samarbete', del: 1 }, { id: 2, type: 'regular', avsnitt: '6.2 Maten ger näring', del: 1 }] },
}));
const NAMN = ['Anna Berg', 'Omar Ali', 'Pia Provlund', 'Ted Testsson'];
const B61 = ['cell', 'vävnad', 'organ', 'organsystem'];
const B62 = ['magsaft', 'bukspott', 'tarmludd', 'enzym'];

/** Svar på begreppsfrågor: '1' = rätt, '0' = fel (eleven valde nästa begrepp i listan). */
function svar(begrepp: string[], monster: string): FragaSvar[] {
  return begrepp.map((b, i) => {
    const ratt = monster[i] === '1';
    const fel = begrepp[(i + 1) % begrepp.length]!;
    return { fraga: `Vad kallas ${b}?`, svar: ratt ? `A • ${b}` : `B • ${fel}`, ratt, facit: `A • ${b}` };
  });
}

function forhor(s: Struktur, klassId: string, amneId: string, kalla: 'socrative-exit' | 'socrative-laxforhor', prov: string, datum: string, tid: string, begrepp: string[], monster: Record<string, string>): Struktur {
  return importeraResultat(s, {
    klassId, amneId, kalla, prov, datum, tid,
    rader: Object.entries(monster).map(([namn, m]) => ({ namn, poang: [...m].filter((c) => c === '1').length, maxPoang: m.length, svar: svar(begrepp, m) })),
  }).s;
}

/**
 * 8B Biologi:
 *  - Exit 6.1 (tor 17/9): Anna 1111, Omar 1000, Pia 1111, Ted 1110
 *  - Läxförhör 6.1 (mån 21/9): Anna 1111, Omar 1110, Pia 1100, Ted 1111
 *  - Exit 6.2 (mån 21/9): Anna 1111, Omar 1000, Pia 1110, Ted 1111
 *  - Läxförhör 6.1–6.2 (fre 25/9), först 6.1:s begrepp, sedan 6.2:s: Anna 11111111, Omar 11101100, Pia 11001111, Ted 00011111
 */
function bygg(medAndraKlass = false): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, BOK);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  NAMN.forEach((namn, i) => { s = laggTillElev(s, { id: `e${i + 1}`, klassId: 'b', namn, grupp: 'A' }); });
  s = laggTillAmne(s, { id: 'biB', klassId: 'b', namn: 'Biologi', bokId: 'bio', schema: [{ dag: 1, start: '09:15', slut: '10:30' }] });
  const [a, o, p, t] = NAMN as [string, string, string, string];
  s = forhor(s, 'b', 'biB', 'socrative-exit', 'Biologi 6.1 Begrepp', '2026-09-17', '09:30', B61, { [a]: '1111', [o]: '1000', [p]: '1111', [t]: '1110' });
  s = forhor(s, 'b', 'biB', 'socrative-laxforhor', '6.1 Begrepp', '2026-09-21', '09:17', B61, { [a]: '1111', [o]: '1110', [p]: '1100', [t]: '1111' });
  s = forhor(s, 'b', 'biB', 'socrative-exit', 'Biologi 6.2 Begrepp', '2026-09-21', '10:20', B62, { [a]: '1111', [o]: '1000', [p]: '1110', [t]: '1111' });
  s = forhor(s, 'b', 'biB', 'socrative-laxforhor', '6.1-6.2 Begrepp', '2026-09-25', '08:27', [...B61, ...B62], { [a]: '11111111', [o]: '11101100', [p]: '11001111', [t]: '00011111' });
  if (medAndraKlass) {
    s = laggTillKlass(s, { id: 'a', tjanstId: 'tj', namn: '8A' });
    s = laggTillElev(s, { id: 'x1', klassId: 'a', namn: 'Elin Exempel', grupp: 'A' });
    s = laggTillElev(s, { id: 'x2', klassId: 'a', namn: 'Erik Exempelsson', grupp: 'A' });
    s = laggTillAmne(s, { id: 'biA', klassId: 'a', namn: 'Biologi', bokId: 'bio', schema: [{ dag: 4, start: '12:50', slut: '14:05' }] });
    s = forhor(s, 'a', 'biA', 'socrative-exit', 'Biologi 6.1 Begrepp', '2026-09-17', '13:55', B61, { 'Elin Exempel': '1100', 'Erik Exempelsson': '1000' });
    s = forhor(s, 'a', 'biA', 'socrative-laxforhor', '6.1 Begrepp', '2026-09-18', '09:45', B61, { 'Elin Exempel': '1110', 'Erik Exempelsson': '1100' });
  }
  return s;
}
const IDAG = '2026-10-01';
const elev = (k: ReturnType<typeof kunskapskedja>, namn: string) => k.elever.find((e) => e.elev.namn === namn)!;

describe('Del 308 · kedjan för klassen', () => {
  it('På lektionen och Efter läxan räknas på samma begrepp, elev för elev', () => {
    const k = kunskapskedja(bygg(), { klassId: 'b', amneId: 'biB' }, IDAG);
    // Par 1 (exit 6.1 → läxförhör 6.1): Anna 100→100, Omar 25→75, Pia 100→50, Ted 75→100
    // Par 2 (exit 6.2 → läxförhör 6.1–6.2, bara 6.2:s begrepp): Anna 100→100, Omar 25→50, Pia 75→100, Ted 100→100
    expect(k.klass.antalPar).toBe(8);
    expect(k.klass.lektion).toBe(75);
    expect(k.klass.laxa).toBe(84.4);
    expect(k.klass.andel90).toBe(62.5);
  });

  it('Sitter kvar: av begreppen som var rätt i ett läxförhör, andelen som var rätt även i nästa', () => {
    const k = kunskapskedja(bygg(), { klassId: 'b', amneId: 'biB' }, IDAG);
    // 6.1:s begrepp rätt i läxförhör 1: Anna 4, Omar 3, Pia 2, Ted 4 = 13; rätt även i läxförhör 2: Anna 4, Omar 3, Pia 2, Ted 1 = 10
    expect(k.klass.antalMinne).toBe(13);
    expect(k.klass.minne).toBe(76.9);
    expect(elev(k, 'Ted Testsson').kedja.minne).toBe(25);
    expect(elev(k, 'Anna Berg').kedja.minne).toBe(100);
  });

  it('källvalet i filtret spelar ingen roll — kedjan behöver både exit tickets och läxförhör', () => {
    const s = bygg();
    const a = kunskapskedja(s, { klassId: 'b', amneId: 'biB', kallor: ['socrative-laxforhor'] }, IDAG);
    const b = kunskapskedja(s, { klassId: 'b', amneId: 'biB' }, IDAG);
    expect(a.klass).toEqual(b.klass);
  });

  it('ringarnas kvartiler och förhörsgränser', () => {
    expect([...RING_KVARTILER]).toEqual([0, 25, 50, 75]);
    expect(KEDJA_GRANS).toEqual({ lektion: 70, laxa: 90 });
  });
});

describe('Del 308 · lektionerna', () => {
  it('nivå: Mycket bra när alla har minst 70 %, annars ingen nivå; nästa gång och läxförhöret i början', () => {
    const k = kunskapskedja(bygg(), { klassId: 'b', amneId: 'biB' }, IDAG);
    const [l1, l2] = k.lektioner;
    expect(l1!.prov).toBe('Biologi 6.1 Begrepp');
    expect(l1!.under70).toBe(1);
    expect(l1!.niva).toBeNull();
    expect(l1!.fordelning).toEqual([1, 1, 2]);
    expect(l1!.nastaGang).toEqual({ lektion: 75, laxa: 81.3, forandring: 6.3, antal: 4 });
    expect(l2!.laxforhorStart).toBe(81.3); // läxförhöret 6.1 samma morgon: 100, 75, 50, 100
    expect(l2!.svagaste[0]).toEqual({ text: 'Enzym', procent: 50 }); // Omar och Pia fel
  });

  it('Utmärkt kräver mer än hälften på 90 % och ingen under 70 %; Mycket bra bara att ingen är under 70 %', () => {
    resetIdRaknare();
    let s = bygg();
    s = forhor(s, 'b', 'biB', 'socrative-exit', 'Biologi 6.3', '2026-09-28', '10:20', ['lunga', 'luftrör', 'alveol', 'diafragma', 'struphuvud'],
      { 'Anna Berg': '11111', 'Omar Ali': '11110', 'Pia Provlund': '11111', 'Ted Testsson': '11110' });
    s = forhor(s, 'b', 'biB', 'socrative-exit', 'Biologi 6.4', '2026-10-02', '10:20', ['hjärta', 'artär', 'ven', 'kapillär', 'blodplasma'],
      { 'Anna Berg': '11110', 'Omar Ali': '11110', 'Pia Provlund': '11111', 'Ted Testsson': '11110' });
    const k = kunskapskedja(s, { klassId: 'b', amneId: 'biB' }, IDAG);
    expect(k.lektioner.find((l) => l.prov === 'Biologi 6.3')!.niva).toBe('mycket-bra'); // 2 av 4 på 90 % = inte mer än hälften
    expect(k.lektioner.find((l) => l.prov === 'Biologi 6.4')!.niva).toBe('mycket-bra');
    s = forhor(s, 'b', 'biB', 'socrative-exit', 'Biologi 6.5', '2026-10-05', '10:20', ['njure', 'urin', 'lever', 'svett', 'urinblåsa'],
      { 'Anna Berg': '11111', 'Omar Ali': '11110', 'Pia Provlund': '11111', 'Ted Testsson': '11111' });
    expect(kunskapskedja(s, { klassId: 'b', amneId: 'biB' }, IDAG).lektioner.find((l) => l.prov === 'Biologi 6.5')!.niva).toBe('utmarkt');
  });

  it('jämfört med vanligt: elevernas resultat mot deras eget snitt på övriga exit tickets (±5 = som vanligt)', () => {
    const k = kunskapskedja(bygg(), { klassId: 'b', amneId: 'biB' }, IDAG);
    // Exit 6.1 mot exit 6.2: Anna 0, Omar 0, Pia +25, Ted −25 → 0
    expect(k.lektioner[0]!.index).toBe(0);
    expect(k.lektioner[0]!.jamfort).toBe('som');
  });

  it('samma exit ticket i en annan klass med samma ämne jämförs', () => {
    const k = kunskapskedja(bygg(true), { klassId: 'b', amneId: 'biB' }, IDAG);
    expect(k.andraKlassen?.klassNamn).toBe('8A');
    expect(k.lektioner[0]!.andraKlassen).toEqual({ klassNamn: '8A', snitt: 37.5 });
    expect(k.exitMotAndra).toBe(37.5);
    expect(k.andraKlassen!.kedja.lektion).toBe(37.5);
    expect(k.andraKlassen!.kedja.laxa).toBe(62.5);
  });

  it('meningen om klassen jämför med andra klassen, annars beskriver den klassens egen kedja', () => {
    const med = kunskapskedja(bygg(true), { klassId: 'b', amneId: 'biB' }, IDAG);
    expect(kedjaInsikt(med, '8B')!.rubrik).toBe('Lär sig mer på lektionerna än 8A – men ökar mindre efter läxan.');
    const utan = kunskapskedja(bygg(), { klassId: 'b', amneId: 'biB' }, IDAG);
    expect(kedjaInsikt(utan, '8B')).toEqual({
      rubrik: 'Resultaten stiger från exit ticket till läxförhör på samma begrepp.',
      stod: 'Exit ticket 75 % → nästa läxförhör 84 % på samma begrepp (8 jämförelser). 77 % av rätta begrepp var rätt även i läxförhöret därefter.',
    });
  });

  it('inför nästa lektion bygger på den senaste exit ticketen', () => {
    const k = kunskapskedja(bygg(), { klassId: 'b', amneId: 'biB' }, IDAG);
    expect(k.infor?.lektion.prov).toBe('Biologi 6.2 Begrepp');
    expect(k.infor?.lektion.underIds).toEqual(['e2']);
    expect(k.infor?.lektion.fullaIds.sort()).toEqual(['e1', 'e4']);
  });
});

describe('Del 308 · eleven', () => {
  it('senaste läxans begrepp mot de äldre i samma läxförhör', () => {
    const k = kunskapskedja(bygg(), { klassId: 'b', amneId: 'biB' }, IDAG);
    const ted = elev(k, 'Ted Testsson');
    expect(ted.nyaAldre).toMatchObject({ nya: 100, aldre: 25, antal: 1 });
    const omar = elev(k, 'Omar Ali');
    expect(omar.nyaAldre).toMatchObject({ nya: 50, aldre: 75 });
  });

  it('begreppskartan: rätt i senaste försöket, fel, fel igen efter att ha varit rätt, inte testat — per delkapitel med bokens namn', () => {
    let s = bygg();
    s = forhor(s, 'b', 'biB', 'socrative-laxforhor', '6.1-6.2 Begrepp igen', '2026-09-28', '09:17', [...B61, ...B62], { 'Anna Berg': '11111111' });
    const k = kunskapskedja(s, { klassId: 'b', amneId: 'biB' }, IDAG);
    expect(k.grupper.map((g) => `${g.kod} ${g.namn}`)).toEqual(['6.1 Celler i samarbete', '6.2 Maten ger näring']);
    const ted = elev(k, 'Ted Testsson');
    const status = (text: string) => ted.begrepp[k.begrepp.findIndex((b) => b.text === text)];
    expect(status('Cell')).toBe('t');      // rätt i exit och läxförhör 1, fel i läxförhör 2
    expect(status('Enzym')).toBe('r');
    const omar = elev(k, 'Omar Ali');
    expect(omar.begrepp[k.begrepp.findIndex((b) => b.text === 'Tarmludd')]).toBe('f');
    const tom = { ...s, elever: [...s.elever, { id: 'e9', klassId: 'b', namn: 'Ny Elevsson', grupp: 'A' as const }] };
    const ny = elev(kunskapskedja(tom, { klassId: 'b', amneId: 'biB' }, IDAG), 'Ny Elevsson');
    expect(new Set(ny.begrepp)).toEqual(new Set(['o']));
    expect(ny.litetUnderlag).toBe(true);
    expect(ny.monster).toEqual([{ ton: 'neutral', text: 'Litet underlag' }]);
  });

  it('förväxlade begrepp och svåraste begreppen', () => {
    const k = kunskapskedja(bygg(), { klassId: 'b', amneId: 'biB' }, IDAG);
    // Felsvaret är nästa begrepp i quizets lista: organ → organsystem och organsystem → cell fyra gånger var
    expect(k.forvaxlas).toEqual([{ ratt: 'Organ', valt: 'Organsystem', antal: 4 }, { ratt: 'Organsystem', valt: 'Cell', antal: 4 }]);
    expect(k.svarast).toEqual([]);   // färre än fem svar per begrepp
  });

  it('två begrepp som väljs i stället för varandra blir ett par', () => {
    let s = bygg();
    s = forhor(s, 'b', 'biB', 'socrative-exit', 'Hjärtat', '2026-09-30', '10:20', ['fickklaff', 'segelklaff'],
      { 'Anna Berg': '00', 'Omar Ali': '00', 'Pia Provlund': '01', 'Ted Testsson': '10' });
    const k = kunskapskedja(s, { klassId: 'b', amneId: 'biB' }, IDAG);
    expect(k.forvaxlas[0]).toEqual({ ratt: 'Fickklaff', valt: 'Segelklaff', antal: 6, varandra: true });
    expect(k.forvaxlas.filter((x) => x.ratt === 'Segelklaff')).toEqual([]);
  });

  it('etiketter och fokus beskriver resultaten — högst två fokus, med underlag, lärarens del och uppföljning', () => {
    const k = kunskapskedja(bygg(), { klassId: 'b', amneId: 'biB' }, IDAG);
    for (const e of k.elever) {
      expect(e.fokus.length).toBeGreaterThan(0);
      expect(e.fokus.length).toBeLessThanOrEqual(2);
      for (const f of e.fokus) { expect(f.underlag).not.toBe(''); expect(f.lararen).not.toBe(''); expect(f.foljsUpp).not.toBe(''); }
      for (const m of [...e.monster.map((x) => x.text), ...e.fokus.map((x) => `${x.rubrik} ${x.underlag}`)]) expect(m).not.toMatch(/eftersom|beror på|koncentration|lat|slarv/i);
    }
    const omar = elev(k, 'Omar Ali');
    expect(omar.monster.map((m) => m.text)).toContain('Exit ticket ≥ 70 %: 0 av 2');
    expect(omar.fokus[0]!.rubrik).toBe('Lektionens nya begrepp');
    expect(omar.fokus[0]!.underlag).toContain('21 sep');
  });

  it('elever som slutat räknas inte, originalet ändras inte', () => {
    const s = bygg();
    const fore = JSON.stringify(s);
    const slut = { ...s, elever: s.elever.map((e) => (e.id === 'e4' ? { ...e, slutDatum: '2026-09-30' } : e)) };
    const k = kunskapskedja(slut, { klassId: 'b', amneId: 'biB' }, IDAG);
    expect(k.elever.map((e) => e.elev.namn)).not.toContain('Ted Testsson');
    expect(JSON.stringify(s)).toBe(fore);
  });

  it('kedjaDatum skriver dag och månad', () => {
    expect(kedjaDatum('2026-11-13')).toBe('13 nov');
  });
});
