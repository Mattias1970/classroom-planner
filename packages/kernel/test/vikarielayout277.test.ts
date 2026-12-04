/**
 * Del 277 · Vikarieplaneringens upplägg efter lärarens förlaga: lektionens rad, sedan steget ”Visa film” med filmen
 * som länk och var den finns, sedan vad eleverna ska göra — och begreppen också i matematik.
 */
import { describe, expect, it } from 'vitest';
import {
  VIKARIE_VISA_FILM, bokFromImport, laggFilmITexten, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, sattLektionsplan, sparaBok, tomStruktur,
  vikarieArRubrik, vikarieplanering, type Struktur,
} from '../src/index.js';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [
    { id: 1, type: 'regular', avsnitt: '3.3 Volym och begränsningsarea', del: 1, ett: '49–54', två: '55–60', tre: '—', sidor_teori: 's. 118–120', sidor_uppgifter: { ett: '121', två: '122' }, begrepp: 'volym, begränsningsarea, rätblock, kub' },
    { id: 2, type: 'repetition', avsnitt: 'Blandade uppgifter', del: 1, ett: '1–8', sidor_teori: 's. 140', begrepp: 'volym' },
  ] },
}));
const KE = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ke', titel: 'Spektrum Kemi', förlag: 'Liber', ämne: 'Kemi', årskurs: 8, kapitelMeta: { '7': { name: 'Organisk kemi', col: '#7e22ce' } } },
  lektioner: { '7': [{ id: 1, type: 'regular', avsnitt: '7.6 Estrar ger smak och doft', del: 1, sidor_teori: 's. 177–179', begrepp: 'ester, nitroglycerin' }] },
}));
/** Fredag 4/12 2026: 8B kemi 08:25–09:35 (7.6) och 8A matematik 12:50–13:40 (3.3). */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-12-04', slut: '2027-06-11', dagar: [] });
  s = sparaBok(sparaBok(s, MA), KE);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'MaNO' });
  s = laggTillKlass(laggTillKlass(s, { id: 'a', tjanstId: 'tj', namn: '8A' }), { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'keB', klassId: 'b', namn: 'Kemi', bokId: 'ke', schema: [{ dag: 5, start: '08:25', slut: '09:35' }] });
  s = laggTillAmne(s, { id: 'maA', klassId: 'a', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 5, start: '12:50', slut: '13:40' }] });
  for (const id of ['keB', 'maA']) s = registreraPlanering(s, { id: `p-${id}`, amneId: id, bokId: id === 'keB' ? 'ke' : 'ma', skapad: '2026-11-01' });
  return sattLektionsplan(s, { id: 'lp', amneId: 'maA', lektionsIndex: 0, filmer: ['Kuber och rätblock|https://app.binogi.se/l/kuber-och-raetblock', 'Kubens och rätblockets yta|https://app.binogi.se/l/kubens-och-raetblockets-yta'] });
}
const FRE = '2026-12-04';
const pass = (s: Struktur) => vikarieplanering(s, 'la', FRE, FRE).dagar[0].pass;

describe('Del 277 · upplägget i ett pass', () => {
  it('matematik: lektionens rad med delkapitel, ”Visa film” med filmerna, uppgifterna, redovisningen och begreppen', () => {
    expect(pass(bygg())[1].text.split('\n')).toEqual([
      '3.3 Geometri – Volym och begränsningsarea (kapitel 3.3, teori s. 118–120)',
      'Visa film',
      'Film: [Kuber och rätblock](https://app.binogi.se/l/kuber-och-raetblock) (Binogi) · [Kubens och rätblockets yta](https://app.binogi.se/l/kubens-och-raetblockets-yta) (Binogi)',
      'Eleverna ska: Arbeta med uppgifterna i avsnitt ETT (49–54, s. 121) och TVÅ (55–60, s. 122).',
      'Redovisning: Utförliga redovisningar som innehåller bilder med beteckningar, samband och lösningar.',
      'Begrepp: volym, begränsningsarea, rätblock, kub',
    ]);
  });

  it('matematik utan delkapitel (Blandade uppgifter) får också sina begrepp; lärarens egna begrepp på kortet går före', () => {
    const s = sattLektionsplan(bygg(), { id: 'lp2', amneId: 'maA', lektionsIndex: 1, begreppText: 'volym, liter' });
    expect(vikarieplanering(s, 'la', '2026-12-11', '2026-12-11').dagar[0].pass[0].text.split('\n')).toEqual([
      'Geometri – Blandade uppgifter (s. 140)', 'Eleverna ska: Arbeta med Blandade uppgifter: ETT (1–8).', 'Begrepp: volym, liter',
    ]);
  });

  it('kemi utan film i planeringen: inget filmsteg — och en egen film från Begreppa hamnar under ”Visa film” direkt efter lektionens rad', () => {
    const kemi = pass(bygg())[0];
    expect(kemi.text.split('\n')).toEqual([
      'Kap 7.6 Estrar ger smak och doft (s. 177–179)',
      'Eleverna ska: Läsa igenom avsnittet, beskriva begreppen och besvara frågorna till avsnittet.',
      'Begrepp: ester, nitroglycerin',
      'Quiz: socrative.com · Roomname: Kemi76',
    ]);
    expect(laggFilmITexten(kemi.text, { titel: 'Alkoholer, organiska syror och estrar', url: 'https://app.begreppa.se/videos/kemi/organisk-kemi/alkoholer-organiska-syror-och-estrar' }).split('\n')).toEqual([
      'Kap 7.6 Estrar ger smak och doft (s. 177–179)',
      'Visa film',
      'Film: [Alkoholer, organiska syror och estrar](https://app.begreppa.se/videos/kemi/organisk-kemi/alkoholer-organiska-syror-och-estrar) (Begreppa)',
      'Eleverna ska: Läsa igenom avsnittet, beskriva begreppen och besvara frågorna till avsnittet.',
      'Begrepp: ester, nitroglycerin',
      'Quiz: socrative.com · Roomname: Kemi76',
    ]);
  });

  it('en film till i matematiken hamnar på raden under ”Visa film”', () => {
    const text = laggFilmITexten(pass(bygg())[1].text, { titel: 'Begränsningsarea åk 7-9', url: 'https://app.begreppa.se/videos/matematik/geometri/begransningsarea-ak-7-9' }).split('\n');
    expect(text[1]).toBe(VIKARIE_VISA_FILM);
    expect(text[2].endsWith('· [Begränsningsarea åk 7-9](https://app.begreppa.se/videos/matematik/geometri/begransningsarea-ak-7-9) (Begreppa)')).toBe(true);
    expect(text).toHaveLength(6);
  });

  it('stegrubriker är korta rader utan etikett, siffror eller parenteser', () => {
    expect(['Visa film', 'Arbete i boken', 'Kap 7.6 Estrar ger smak och doft (s. 177–179)', '3.3 Geometri – Volym', 'Eleverna ska: Läsa', 'Läs sidan.', '[Film](https://a.se)'].map(vikarieArRubrik)).toEqual([true, true, false, false, false, false, false]);
  });
});
