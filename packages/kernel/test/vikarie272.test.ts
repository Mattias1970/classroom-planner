/**
 * Del 272 · Vikarieplanering: dagens pass i tidsordning med ett förslag ur planeringen, som läraren kan skriva om.
 */
import { describe, expect, it } from 'vitest';
import {
  VIKARIE_INTRO, bokFromImport, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, sattLektionsplan, sattVikarieText, sparaBok, sparaLaborationer,
  tomStruktur, vikarieDagRubrik, vikarieLankar, vikariePassRubrik, vikarieRad, vikarieText, vikarieplanering, type Struktur,
} from '../src/index.js';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' }, '4': { name: 'Algebra', col: '#15803d' } } },
  lektioner: {
    '3': [
      { id: 1, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12', två: '13–24', tre: '25–30', sidor_teori: 's. 104–105', sidor_uppgifter: { ett: '106', två: '107', tre: '108' } },
      { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 2, ett: '1–12', två: '13–24', tre: '25–30', sidor_teori: 's. 104–105', sidor_uppgifter: { ett: '106', två: '107', tre: '108' } },
      { id: 3, type: 'repetition', avsnitt: 'Blandade uppgifter', del: 1, ett: '1–8', två: '—', tre: '—', sidor_teori: 's. 120' },
      { id: 4, type: 'exam', avsnitt: 'Prov kapitel 3', del: 1 },
    ],
    '4': [{ id: 1, type: 'regular', avsnitt: '4.1 Algebraiska uttryck', del: 1, ett: '1–9', två: '10–18', tre: '19–24' }],
  },
}));
const KE = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ke', titel: 'Spektrum Kemi', förlag: 'Liber', ämne: 'Kemi', årskurs: 8, kapitelMeta: { '7': { name: 'Organisk kemi', col: '#7e22ce', filmer: [{ titel: '7.5 · Organiska syror', url: 'https://app.binogi.se/l/organiska-syror' }] } } },
  lektioner: { '7': [
    { id: 1, type: 'regular', avsnitt: '7.5 Organiska syror i frukt och din kropp', del: 1, sidor_teori: 's. 172–176', begrepp: 'organisk syra, ättiksyra' },
    { id: 2, type: 'regular', avsnitt: '7.6 Estrar', del: 1, sidor_teori: 's. 177–180', begrepp: 'ester' },
  ] },
}));

/** Tisdag: 8A matematik 08:25–09:15, 8B matematik 10:15–11:20, 8B kemi 12:50–14:05. Första tisdagen är 1/12 2026. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(sparaBok(s, MA), KE);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'MaNO' });
  s = laggTillKlass(laggTillKlass(s, { id: 'a', tjanstId: 'tj', namn: '8A' }), { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'maA', klassId: 'a', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 2, start: '08:25', slut: '09:15' }, { dag: 4, start: '08:25', slut: '09:15' }] });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 2, start: '10:15', slut: '11:20' }] });
  s = laggTillAmne(s, { id: 'keB', klassId: 'b', namn: 'Kemi', bokId: 'ke', schema: [{ dag: 2, start: '12:50', slut: '14:05' }] });
  for (const id of ['maA', 'maB', 'keB']) s = registreraPlanering(s, { id: `p-${id}`, amneId: id, bokId: id === 'keB' ? 'ke' : 'ma', skapad: '2026-11-01' });
  return s;
}
const TIS = '2026-12-01';

describe('Del 272 · vikarieplanering', () => {
  it('dagens pass i tidsordning med klass och ämne', () => {
    const p = vikarieplanering(bygg(), 'la', TIS, TIS);
    expect(p.intro).toBe(VIKARIE_INTRO);
    expect(p.dagar.map((d) => d.rubrik)).toEqual(['Tisdag 1/12']);
    expect(p.dagar[0].pass.map(vikariePassRubrik)).toEqual(['08:25 – 09:15 8A Matematik', '10:15 – 11:20 8B Matematik', '12:50 – 14:05 8B Kemi']);
    expect(p.dagar[0].pass.map((x) => x.lektion)).toEqual(['3.2 Cirkelns area', '3.2 Cirkelns area', '7.5 Organiska syror i frukt och din kropp']);
    expect(vikarieDagRubrik('2026-12-03')).toBe('Torsdag 3/12');
  });

  it('matematik: kapitel, delkapitel, uppgifter per nivå med sidor och redovisningskravet', () => {
    const p = vikarieplanering(bygg(), 'la', TIS, TIS);
    expect(p.dagar[0].pass[0].text.split('\n')).toEqual([
      '3.2 Geometri – Cirkelns area (kapitel 3.2, teori s. 104–105)',
      'Eleverna ska: Arbeta med uppgifterna i avsnitt ETT (1–12, s. 106) och TVÅ (13–24, s. 107).',
      'Redovisning: Utförliga redovisningar som innehåller bilder med beteckningar, samband och lösningar.',
      'Om de blir klara: Fortsätt med avsnitt TRE (25–30, s. 108).',
    ]);
    // 8A har två pass i veckan: på torsdagen är det delkapitlets andra lektion — de två högre nivåerna
    const tor = vikarieplanering(bygg(), 'la', '2026-12-03', '2026-12-03').dagar[0].pass[0];
    expect(tor.text.split('\n').slice(1, 3)).toEqual([
      'Eleverna ska: Arbeta med uppgifterna i avsnitt TVÅ (13–24, s. 107) och TRE (25–30, s. 108).',
      'Redovisning: Utförliga redovisningar som innehåller bilder med beteckningar, samband och lösningar.',
    ]);
    // Blandade uppgifter (utan delkapitel) och provet
    const v2 = vikarieplanering(bygg(), 'la', '2026-12-08', '2026-12-10').dagar;
    expect(v2[0].pass[0].text.split('\n')).toEqual(['Geometri – Blandade uppgifter (s. 120)', 'Eleverna ska: Arbeta med Blandade uppgifter: ETT (1–8).']);
    expect(v2[1].pass[0]).toMatchObject({ text: 'Prov: Prov kapitel 3', marke: 'Prov', tips: 'Prov — skriv hur provet ska genomföras (hjälpmedel, tid, var proven lämnas).' });
    // Ett annat kapitel än geometri: redovisningen utan bilder med beteckningar
    expect(vikarieplanering(bygg(), 'la', '2026-12-15', '2026-12-15').dagar[0].pass[0].text.split('\n')[2]).toBe('Redovisning: Utförliga redovisningar där sambandet, beräkningarna och svaret syns.');
  });

  it('NO: läsa, begrepp och frågor — nästa delkapitel, filmer och Socrative-rum', () => {
    const p = vikarieplanering(bygg(), 'la', TIS, TIS);
    expect(p.dagar[0].pass[2].text.split('\n')).toEqual([
      'Kap 7.5 Organiska syror i frukt och din kropp (s. 172–176)',
      'Visa film',
      'Film: [Organiska syror](https://app.binogi.se/l/organiska-syror) (Binogi)',
      'Eleverna ska: Läsa igenom avsnittet, beskriva begreppen och besvara frågorna till avsnittet.',
      'Begrepp: organisk syra, ättiksyra',
      'Om de blir klara: Börja med kap 7.6 Estrar.',
      'Quiz: socrative.com · Roomname: Kemi75',
    ]);
    // Lärarens egna filmer, rum och text på tavlan tas med
    const s = sattLektionsplan(bygg(), { id: 'lp', amneId: 'keB', lektionsIndex: 0, filmer: ['Estrar|https://app.binogi.se/l/fetter-aer-estrar'], laxforhorRum: 'Kemi7456', vadGora: 'Besvara frågorna på sidan 176' });
    const egna = vikarieplanering(s, 'la', TIS, TIS).dagar[0].pass[2].text.split('\n');
    expect(egna.slice(1, 3)).toEqual(['Visa film', 'Film: [Estrar](https://app.binogi.se/l/fetter-aer-estrar) (Binogi) · [Organiska syror](https://app.binogi.se/l/organiska-syror) (Binogi)']);
    expect(egna.slice(-2)).toEqual(['Quiz: socrative.com · Roomname: Kemi7456', 'På tavlan: Besvara frågorna på sidan 176']);
  });

  it('läraren skriver om ett pass, lägger till OBS och ändrar inledningen — och kan gå tillbaka till förslaget', () => {
    const s0 = bygg();
    const pass = vikarieplanering(s0, 'la', TIS, TIS).dagar[0].pass[1];
    let s = sattVikarieText(s0, pass.nyckel, 'Geometri - Cirkelns area.\nEleverna ska jobba med Kapitel 3.2 Uppgifter i avsnitt ETT (TVÅ).\n');
    s = sattVikarieText(s, `${TIS}|obs`, 'Det ska finnas en digital kemibok på skolon.');
    s = sattVikarieText(s, 'intro', 'Hej! Här är dagens planering.');
    const p = vikarieplanering(s, 'la', TIS, TIS);
    expect(p.dagar[0].pass[1]).toMatchObject({ egen: true, text: 'Geometri - Cirkelns area.\nEleverna ska jobba med Kapitel 3.2 Uppgifter i avsnitt ETT (TVÅ).', forslag: pass.forslag });
    expect(p.dagar[0].pass[0].egen).toBe(false);
    expect([p.intro, p.dagar[0].obs]).toEqual(['Hej! Här är dagens planering.', 'Det ska finnas en digital kemibok på skolon.']);
    // Texten gäller bara den dagen — nästa tisdag har förslaget
    expect(vikarieplanering(s, 'la', '2026-12-08', '2026-12-08').dagar[0].pass[1].egen).toBe(false);
    const tillbaka = vikarieplanering(sattVikarieText(s, pass.nyckel, null), 'la', TIS, TIS).dagar[0].pass[1];
    expect(tillbaka).toMatchObject({ egen: false, text: pass.forslag });
    expect(sattVikarieText(sattVikarieText(s0, 'intro', 'x'), 'intro', '  ').vikarieTexter).toEqual({});
  });

  it('halvklass med laborationer: helklasspasset står en gång, och laborationen har bokarbetet som alternativ', () => {
    let s = bygg();
    s = laggTillAmne(s, { id: 'keA', klassId: 'a', namn: 'Kemi', bokId: 'ke', halvklass: true, laborationsstandard: true,
      schema: [{ dag: 3, start: '12:50', slut: '14:05' }, { dag: 5, start: '08:30', slut: '09:40' }], schemaB: [{ dag: 3, start: '12:50', slut: '14:05' }, { dag: 5, start: '09:45', slut: '10:55' }] });
    s = registreraPlanering(s, { id: 'p-keA', amneId: 'keA', bokId: 'ke', skapad: '2026-11-01' });
    s = sparaLaborationer(s, 'keA', [{ id: 'l1', rubrik: 'Framställ en ester', delkapitel: '7.6' }]);
    const ons = vikarieplanering(s, 'la', '2026-12-02', '2026-12-02').dagar[0].pass;
    expect(ons.map(vikariePassRubrik)).toEqual(['12:50 – 14:05 8A Kemi']);                 // en gång, inte en per grupp
    const fre = vikarieplanering(s, 'la', '2026-12-04', '2026-12-04').dagar[0].pass;
    expect(fre.map(vikariePassRubrik)).toEqual(['08:30 – 09:40 8A Kemi · Laboration/halvklass, grupp A', '09:45 – 10:55 8A Kemi · Laboration/halvklass, grupp B']);
    expect(fre[0].text.split('\n')).toEqual([
      'Planerad laboration: Framställ en ester',
      'Om laborationen inte genomförs: Arbeta med frågor och begrepp i boken, kap 7.5 Organiska syror i frukt och din kropp (s. 172–176)',
      'Visa film',
      'Film: [Organiska syror](https://app.binogi.se/l/organiska-syror) (Binogi)',
      'Begrepp: organisk syra, ättiksyra',
      'Om de blir klara: Börja med kap 7.6 Estrar.',
      'Quiz: socrative.com · Roomname: Kemi75',
    ]);
    expect(fre[0].tips).toBe('Laboration — bestäm om vikarien ska genomföra den eller om eleverna ska arbeta i boken.');
    expect(fre[0].nyckel).not.toBe(fre[1].nyckel);
  });

  it('planeringen avgör vad passet är — ett lektionskort som heter något annat byter inte lektion', () => {
    // Kortet på kemilektionen heter ”Laboration 6” (det hör till en laboration), men planeringen har teorilektionen 7.5 i helklass
    const fel = sattLektionsplan(bygg(), { id: 'lp', amneId: 'keB', lektionsIndex: 0, avsnittText: 'Laboration 6', labFraga: 'Hur framställs en ester?', filmer: ['Labbfilm|https://exempel.se/labb'] });
    const p = vikarieplanering(fel, 'la', TIS, TIS).dagar[0].pass[2];
    expect(p).toMatchObject({ lektion: '7.5 Organiska syror i frukt och din kropp', marke: null });
    expect(p.text.split('\n').slice(0, 4)).toEqual(['Kap 7.5 Organiska syror i frukt och din kropp (s. 172–176)', 'Visa film', 'Film: [Organiska syror](https://app.binogi.se/l/organiska-syror) (Binogi)', 'Eleverna ska: Läsa igenom avsnittet, beskriva begreppen och besvara frågorna till avsnittet.']);
    expect(p.text).not.toContain('Labbfilm');          // kortet hör inte till lektionen och används inte
    expect(p.tips).toBe('Lektionskortet på passet heter ”Laboration 6”, men planeringen har 7.5 Organiska syror i frukt och din kropp — förslaget följer planeringen och kortet används inte. Kontrollera lektionskortet.');
    // Ett annat delkapitel i namnet är också en annan lektion
    const annat = sattLektionsplan(bygg(), { id: 'lp', amneId: 'keB', lektionsIndex: 0, avsnittText: '7.2 Alkoholer' });
    expect(vikarieplanering(annat, 'la', TIS, TIS).dagar[0].pass[2].lektion).toBe('7.5 Organiska syror i frukt och din kropp');
    // En rättad stavning (samma delkapitel) används
    const rattad = sattLektionsplan(bygg(), { id: 'lp', amneId: 'keB', lektionsIndex: 0, avsnittText: '7.5 Organiska syror i frukt och i din kropp' });
    expect(vikarieplanering(rattad, 'la', TIS, TIS).dagar[0].pass[2]).toMatchObject({ lektion: '7.5 Organiska syror i frukt och i din kropp', tips: null });
  });

  it('stödtid och ämnen som inte är matematik eller NO får en enkel text', () => {
    let s = bygg();
    s = sparaBok(s, bokFromImport(JSON.stringify({ schema: 'classroom-planner-bok', version: 1, bok: { id: 'fri', titel: 'Planering', ämne: 'Stöd', årskurs: 8, kapitelMeta: { '1': { name: 'Planering' } } }, lektioner: { '1': [{ id: 1, type: 'regular', avsnitt: 'Tillfälle 1', del: 1 }, { id: 2, type: 'regular', avsnitt: 'Tillfälle 2', del: 1 }] } })));
    s = laggTillAmne(s, { id: 'stod', klassId: 'b', namn: 'MaNOTk-stöd', bokId: 'fri', schema: [{ dag: 2, start: '14:55', slut: '15:45' }] });
    s = laggTillAmne(s, { id: 'sv', klassId: 'b', namn: 'Svenska', bokId: 'fri', schema: [{ dag: 2, start: '15:50', slut: '16:30' }] });
    for (const id of ['stod', 'sv']) s = registreraPlanering(s, { id: `p-${id}`, amneId: id, bokId: 'fri', skapad: '2026-11-01' });
    const pass = vikarieplanering(s, 'la', TIS, TIS).dagar[0].pass.slice(-2);
    expect(pass.map((p) => [vikariePassRubrik(p), p.lektion, p.text])).toEqual([
      ['14:55 – 15:45 8B MaNOTk-stöd', 'Stödtid', 'Stödtid: eleverna arbetar med det de behöver hjälp med.'],
      ['15:50 – 16:30 8B Svenska', 'Tillfälle 1', 'Tillfälle 1\nEleverna ska: Arbeta med Tillfälle 1.'],
    ]);
  });

  it('flera dagar: en rubrik per dag med pass, och dagar utan pass tas inte med', () => {
    const p = vikarieplanering(bygg(), 'la', TIS, '2026-12-04');
    expect(p.dagar.map((d) => `${d.rubrik}: ${d.pass.length}`)).toEqual(['Tisdag 1/12: 3', 'Torsdag 3/12: 1']);
    expect(vikarieplanering(bygg(), 'la', '2026-12-05', '2026-12-06').dagar).toEqual([]);
    expect(vikarieplanering(bygg(), 'la', '2026-12-04', TIS).till).toBe('2026-12-04');
  });

  it('som text, och raderna delade i etikett och länkar för Word', () => {
    const s = sattVikarieText(bygg(), `${TIS}|obs`, 'Ring expeditionen vid frågor.');
    const text = vikarieText(vikarieplanering(s, 'la', TIS, TIS)).split('\n');
    expect(text.slice(0, 6)).toEqual([VIKARIE_INTRO, '', 'Tisdag 1/12', '', '08:25 – 09:15 8A Matematik', '3.2 Geometri – Cirkelns area (kapitel 3.2, teori s. 104–105)']);
    expect(text.slice(-2)).toEqual(['OBS!', 'Ring expeditionen vid frågor.']);
    expect(vikarieRad('Eleverna ska: Arbeta med uppgifterna.')).toEqual({ etikett: 'Eleverna ska', text: 'Arbeta med uppgifterna.' });
    expect(vikarieRad('Geometri – Cirkelns area (kapitel 3.2)').etikett).toBeNull();
    expect(vikarieRad('[Film](https://a.se/x): se den').etikett).toBeNull();
    expect(vikarieRad('Se https://a.se/x: bra film').etikett).toBeNull();
    expect(vikarieLankar('Se [Organiska syror](https://app.binogi.se/l/organiska-syror) och https://a.se/x nu')).toEqual([
      { text: 'Se ' }, { text: 'Organiska syror', url: 'https://app.binogi.se/l/organiska-syror' }, { text: ' och ' }, { text: 'https://a.se/x', url: 'https://a.se/x' }, { text: ' nu' },
    ]);
  });
});
