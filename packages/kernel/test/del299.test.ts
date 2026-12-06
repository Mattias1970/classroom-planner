/**
 * Del 299 · Tavlan i mobilen: vilket läxförhör och vilken exit ticket som körs (Socrative-rummet och quizet), vad
 * eleverna arbetar med när boken saknar uppgiftsnivåer (NO, laborationer), filmerna och genomgångens begrepp.
 */
import { describe, expect, it } from 'vitest';
import {
  amnesPlanFor, bokFromImport, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilDag, quizText, quizUrText, quizetsDelkapitel,
  registreraPlanering, resetIdRaknare, sattLektionsplan, sparaBok, tavelInnehall, tomStruktur, type Lektion, type MobilPass, type Struktur,
} from '../src/index.js';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [
    { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '21–30', begrepp: 'omkrets, area', soc_start: 'Matte8AA (8A) / Matte8BB (8B)', exit: 'Matte8AA (8A) / Matte8BB (8B)' },
    { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12', två: '13–24', tre: '25–30', begrepp: 'radie, diameter, pi', soc_start: 'Matte8AA (8A) / Matte8BB (8B)', exit: 'Matte8AA (8A) / Matte8BB (8B)' },
  ] },
}));

const KE = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ke', titel: 'Spektrum Kemi', förlag: 'Sanoma', ämne: 'Kemi', årskurs: 8, kapitelMeta: { '7': { name: 'Organisk kemi', col: '#2e7d32' } } },
  lektioner: { '7': [
    { id: 1, type: 'regular', avsnitt: '7.1 Kolatomen', del: 1, sidor_teori: '158–160', begrepp: 'kolföreningar, organisk kemi', ex: 'Testa dig själv 7.1 · uppgift 1–3', soc_start: '—', exit: 'Kemi71 (exit ticket)' },
    { id: 2, type: 'regular', avsnitt: '7.2 Kolväten', del: 1, sidor_teori: '161–165', begrepp: 'kolväte, metan', ex: 'Testa dig själv 7.2 · uppgift 1–2', soc_start: 'Kemi71 (läxförhör)', exit: 'Kemi72 (exit ticket)' },
    { id: 3, type: 'repetition', avsnitt: 'FINALEN', del: 1, sidor_teori: '183–185', ex: '11 uppgifter', soc_start: 'Kemi712 (omtag)', exit: '—' },
  ] },
}));

/** 8B: Matematik mån 10:50–12:00 och ons 08:25–09:15, Kemi mån 13:00–14:10 och ons 13:00–14:10 — från mån 30/11. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(sparaBok(s, MA), KE);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma/NO' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillElev(s, { id: 'e1', klassId: 'b', namn: 'Anna Berg', grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  s = laggTillAmne(s, { id: 'keB', klassId: 'b', namn: 'Kemi', bokId: 'ke', schema: [{ dag: 1, start: '13:00', slut: '14:10' }, { dag: 3, start: '13:00', slut: '14:10' }] });
  s = registreraPlanering(s, { id: 'pm', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  s = registreraPlanering(s, { id: 'pk', amneId: 'keB', bokId: 'ke', skapad: '2026-11-01' });
  return laggInBamForslag(laggInBamForslag(s, 'matematik'), 'no');
}
const MAN = '2026-11-30'; const ONS = '2026-12-02';

/** Texten på tavlans rad för en del ('Läxförhör', 'Arbete' …). */
const rad = (p: MobilPass, del: RegExp): string | null | undefined => p.tavelText[p.tavla.findIndex((r) => del.test(r.slice(12)))];
const pass = (s: Struktur, datum: string, amne: string) => mobilDag(s, 'la', datum).find((p) => p.amnesNamn === amne)!;

describe('Del 299 · läxförhör och exit ticket på tavlan', () => {
  it('matematik: klassens rum, och läxförhöret prövar begreppen från förra delkapitlet', () => {
    const s = bygg();
    const forsta = pass(s, MAN, 'Matematik');
    expect(forsta.lektion).toContain('3.1');
    // Första delkapitlet i kapitlet har inget tidigare att förhöra
    expect(rad(forsta, /läxförhör/i)).toBe('Inget läxförhör på den här lektionen.');
    expect(rad(forsta, /exit/i)).toBe('socrative.com · Roomname: Matte8BB · Quiz: Begrepp 3.1');
    const andra = pass(s, ONS, 'Matematik');
    expect(rad(andra, /läxförhör/i)).toBe('socrative.com · Roomname: Matte8BB · Quiz: Begrepp 3.1');
    expect(rad(andra, /exit/i)).toBe('socrative.com · Roomname: Matte8BB · Quiz: Begrepp 3.2');
  });

  it('NO: quizet heter som begreppsrummet och körs i klassens rum; omtag står ut', () => {
    const s = bygg();
    expect(rad(pass(s, MAN, 'Kemi'), /läxförhör/i)).toBe('Inget läxförhör på den här lektionen.');
    expect(rad(pass(s, MAN, 'Kemi'), /exit/i)).toBe('socrative.com · Roomname: Kemi8BB · Quiz: Kemi71 (begrepp 7.1)');
    expect(rad(pass(s, ONS, 'Kemi'), /läxförhör/i)).toBe('socrative.com · Roomname: Kemi8BB · Quiz: Kemi71 (begrepp 7.1)');
    const finalen = pass(s, '2026-12-07', 'Kemi');
    expect(finalen.lektion).toBe('FINALEN');
    expect(rad(finalen, /läxförhör/i)).toBe('socrative.com · Roomname: Kemi8BB · Quiz: Kemi712 (begrepp 7.1–7.2) · omtag');
  });

  it('lektionskortets quiz går före bokens, men klassens rumsnamn i fältet räknas inte som ett quiz', () => {
    let s = bygg();
    s = sattLektionsplan(s, { id: 'k1', amneId: 'keB', lektionsIndex: 1, laxforhorRum: 'Kemi71b', exitQuiz: 'Kemi72 extra' });
    expect(rad(pass(s, ONS, 'Kemi'), /läxförhör/i)).toBe('socrative.com · Roomname: Kemi8BB · Quiz: Kemi71b');
    expect(rad(pass(s, ONS, 'Kemi'), /exit/i)).toBe('socrative.com · Roomname: Kemi8BB · Quiz: Kemi72 extra');
    s = sattLektionsplan(s, { id: 'k2', amneId: 'maB', lektionsIndex: 1, laxforhorRum: 'Matte8BB', exitQuiz: 'matte8bb' });
    expect(rad(pass(s, ONS, 'Matematik'), /läxförhör/i)).toBe('socrative.com · Roomname: Matte8BB · Quiz: Begrepp 3.1');
    expect(rad(pass(s, ONS, 'Matematik'), /exit/i)).toBe('socrative.com · Roomname: Matte8BB · Quiz: Begrepp 3.2');
  });

  it('lärarens egen text på delen går fortfarande före allt', () => {
    const s = sattLektionsplan(bygg(), { id: 'k1', amneId: 'keB', lektionsIndex: 1,
      bam: [{ namn: 'Startuppgift', minuter: 10, text: 'Rita metan' }, { namn: 'Läxförhör', minuter: 10, text: 'Muntligt i par' }, { namn: 'Arbete', minuter: 40 }, { namn: 'Exit ticket', minuter: 10 }] });
    const p = pass(s, ONS, 'Kemi');
    expect(p.tavelText).toEqual(['Rita metan', 'Muntligt i par', 'Läs s. 161–165 och besvara skriftligt: Testa dig själv 7.2 · uppgift 1–2', 'socrative.com · Roomname: Kemi8BB · Quiz: Kemi72 (begrepp 7.2)']);
  });
});

describe('Del 299 · arbetet när boken saknar nivåer, och begreppen', () => {
  it('NO: läsa sidorna och besvara frågorna — på tavlan och som klassens arbete', () => {
    const s = bygg();
    const p = pass(s, ONS, 'Kemi');
    expect(rad(p, /arbete/i)).toBe('Läs s. 161–165 och besvara skriftligt: Testa dig själv 7.2 · uppgift 1–2');
    expect(p.arbete).toBe('Läs s. 161–165 och besvara skriftligt: Testa dig själv 7.2 · uppgift 1–2');
    // En lektion utan delkapitel: namnet, sidorna och uppgifterna
    expect(pass(s, '2026-12-07', 'Kemi').arbete).toBe('FINALEN s. 183–185 · 11 uppgifter');
    // Matematiken har sina nivåer som förut
    expect(pass(s, ONS, 'Matematik').arbete).toBe('ETT 1–12 · TVÅ 13–24 · TRE 25–30');
  });

  it('begreppen: bokens för lektionen, lektionskortets när läraren skrivit egna', () => {
    let s = bygg();
    expect(pass(s, ONS, 'Kemi').begrepp).toEqual(['kolväte', 'metan']);
    expect(pass(s, ONS, 'Matematik').begrepp).toEqual(['radie', 'diameter', 'pi']);
    expect(pass(s, '2026-12-07', 'Kemi').begrepp).toEqual([]);
    s = sattLektionsplan(s, { id: 'k1', amneId: 'keB', lektionsIndex: 1, begreppText: 'alkan, isomer' });
    expect(pass(s, ONS, 'Kemi').begrepp).toEqual(['alkan', 'isomer']);
  });

  it('filmerna på lektionskortet står på en Film-del', () => {
    const s = sattLektionsplan(bygg(), { id: 'k1', amneId: 'keB', lektionsIndex: 1, filmer: ['Kolväten|https://binogi.se/a', 'Alkaner|https://binogi.se/b'],
      bam: [{ namn: 'Film', minuter: 10 }, { namn: 'Genomgång', minuter: 20 }, { namn: 'Arbete', minuter: 40 }] });
    expect(rad(pass(s, ONS, 'Kemi'), /film/i)).toBe('Film: Kolväten · Alkaner');
  });

  it('laborationer: inget läxförhör, ingen exit ticket och inga begrepp — frågeställningen är arbetet', () => {
    const s = bygg();
    const r = { ...amnesPlanFor(s, 'keB', ONS, false)!.a[1] };
    const lab: Lektion = { ...r.lektion, typ: 'laboration', avsnitt: 'Laboration 4' };
    const ut = tavelInnehall(KE, 'Kemi', '8B', { ...r, lektion: lab }, { id: 'l', amneId: 'keB', lektionsIndex: 1, labFraga: 'Vilka ämnen innehåller kol?' }, '7.1');
    expect(ut).toEqual({ laxforhor: null, exit: null, arbete: 'Frågeställning: Vilka ämnen innehåller kol?', begrepp: [] });
    expect(tavelInnehall(KE, 'Kemi', '8B', { ...r, lektion: lab }, null, '7.1').arbete).toBeNull();
  });

  it('stödtid får inga quiz och inget påhittat arbete', () => {
    const s = bygg();
    const r = amnesPlanFor(s, 'keB', ONS, false)!.a[1];
    expect(tavelInnehall(KE, 'MaNOTk-stöd', '8B', r, null, '7.1')).toEqual({ laxforhor: null, exit: null, arbete: null, begrepp: [] });
  });
});

describe('Del 299 · quizens namn', () => {
  it('quizet ur bokens fält, och delkapitlen ett begreppsrum täcker', () => {
    expect([quizUrText('Kemi71 (läxförhör)'), quizUrText('Matte8AA (8A) / Matte8BB (8B)'), quizUrText('—'), quizUrText('Testa dig själv'), quizUrText(undefined)])
      .toEqual(['Kemi71', 'Matte8AA', null, null, null]);
    expect(['Kemi71', 'Kemi712', 'Biologi41234', 'Kemi101', 'Kemi1012345', 'Matte8BB', 'Begrepp 3.2'].map(quizetsDelkapitel))
      .toEqual(['7.1', '7.1–7.2', '4.1–4.4', '10.1', '10.1–10.5', null, null]);
    expect(quizText({ rum: 'Biologi8BB', quiz: 'Biologi612', omtag: false })).toBe('socrative.com · Roomname: Biologi8BB · Quiz: Biologi612 (begrepp 6.1–6.2)');
  });
});
