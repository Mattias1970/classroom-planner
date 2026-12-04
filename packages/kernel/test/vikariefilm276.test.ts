/**
 * Del 276 · BAM och film i vikarieplaneringen: en BAM kan väljas per pass, filmerna i planeringen för området går
 * att välja, och en film läggs in som länk med filmens namn och var den finns (Binogi, UR, Begreppa, YouTube).
 */
import { describe, expect, it } from 'vitest';
import {
  bamMallarFor, bokFromImport, filmKalla, laggFilmITexten, laggInBamForslag, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, sattBamVal,
  sattLektionsplan, sattVikarieBam, sparaBok, tomStruktur, vikarieFilmLank, vikarieplanering, type Struktur,
} from '../src/index.js';

const KE = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ke', titel: 'Spektrum Kemi', förlag: 'Liber', ämne: 'Kemi', årskurs: 8, kapitelMeta: { '7': { name: 'Organisk kemi', col: '#7e22ce', filmer: [{ titel: '7.5 · Organiska syror', url: 'https://app.binogi.se/l/organiska-syror' }, { titel: '7.6 · Fetter är estrar', url: 'https://app.binogi.se/l/fetter-aer-estrar' }] } } },
  lektioner: { '7': [{ id: 1, type: 'regular', avsnitt: '7.5 Organiska syror', del: 1 }, { id: 2, type: 'regular', avsnitt: '7.6 Estrar', del: 1 }, { id: 3, type: 'regular', avsnitt: '7.7 Fetter', del: 1 }] },
}));
/** Tisdag 1/12 2026: 8B kemi 12:50–14:05 (75 min), lektionen 7.5. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, KE);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'ke', klassId: 'b', namn: 'Kemi', bokId: 'ke', schema: [{ dag: 2, start: '12:50', slut: '14:05' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'ke', bokId: 'ke', skapad: '2026-11-01' });
  return laggInBamForslag(s, 'no');
}
const TIS = '2026-12-01';
const passet = (s: Struktur) => vikarieplanering(s, 'la', TIS, TIS).dagar[0].pass[0];
const mall = (s: Struktur, namn: string) => bamMallarFor(s, 'no').find((m) => m.namn === namn)!.id;

describe('Del 276 · var filmen finns', () => {
  it('läses ur länken: Binogi, UR, Begreppa, YouTube — annars webbplatsens namn', () => {
    expect([
      'https://app.binogi.se/l/organiska-syror', 'https://urplay.se/program/123-kemi', 'https://www.ur.se/x', 'https://www.begreppa.se/film/estrar', 'https://www.youtube.com/watch?v=abc',
      'https://youtu.be/abc', 'https://www.sli.se/film', 'inte en länk',
    ].map(filmKalla)).toEqual(['Binogi', 'UR', 'UR', 'Begreppa', 'YouTube', 'YouTube', 'sli.se', 'länk']);
    expect(vikarieFilmLank({ titel: 'Fetter är estrar', url: 'https://app.binogi.se/l/fetter-aer-estrar' })).toBe('[Fetter är estrar](https://app.binogi.se/l/fetter-aer-estrar) (Binogi)');
  });
});

describe('Del 276 · filmerna i planeringen för området', () => {
  it('lektionens film först, sedan kapitlets övriga — med delkapitel och var de finns', () => {
    const s = sattLektionsplan(bygg(), { id: 'lp', amneId: 'ke', lektionsIndex: 2, filmer: ['Fett – vad är det?|https://urplay.se/program/fett'] });
    expect(passet(s).filmer).toEqual([
      { titel: 'Organiska syror', url: 'https://app.binogi.se/l/organiska-syror', kalla: 'Binogi', avsnitt: '7.5' },
      { titel: 'Fetter är estrar', url: 'https://app.binogi.se/l/fetter-aer-estrar', kalla: 'Binogi', avsnitt: '7.6' },
      { titel: 'Fett – vad är det?', url: 'https://urplay.se/program/fett', kalla: 'UR', avsnitt: '7.7' },
    ]);
    // Förslaget nämner lektionens egen film, som länk med namn och källa
    expect(passet(s).text.split('\n').filter((r) => r.startsWith('Film:'))).toEqual(['Film: [Organiska syror](https://app.binogi.se/l/organiska-syror) (Binogi)']);
  });

  it('en film läggs in i texten som länk med namn och källa — sist på filmraden, och inte två gånger', () => {
    const text = passet(bygg()).text;
    const med = laggFilmITexten(text, { titel: 'Fetter är estrar', url: 'https://app.binogi.se/l/fetter-aer-estrar' });
    expect(med.split('\n').filter((r) => r.startsWith('Film:'))).toEqual(['Film: [Organiska syror](https://app.binogi.se/l/organiska-syror) (Binogi) · [Fetter är estrar](https://app.binogi.se/l/fetter-aer-estrar) (Binogi)']);
    expect(laggFilmITexten(med, { titel: 'Fetter är estrar', url: 'https://app.binogi.se/l/fetter-aer-estrar' })).toBe(med);
    // Utan filmrad läggs blocket ”Visa film” direkt efter lektionens rad; en egen film från YouTube får sitt namn och sin källa
    expect(laggFilmITexten('Kap 7.7 Fetter\nEleverna ska: Läsa.\n', { titel: ' Estrar – så funkar det ', url: ' https://www.youtube.com/watch?v=abc ' })).toBe('Kap 7.7 Fetter\nVisa film\nFilm: [Estrar – så funkar det](https://www.youtube.com/watch?v=abc) (YouTube)\nEleverna ska: Läsa.');
    expect(laggFilmITexten('', { titel: 'Estrar', url: 'https://youtu.be/abc' })).toBe('Visa film\nFilm: [Estrar](https://youtu.be/abc) (YouTube)');
    expect(() => laggFilmITexten(text, { titel: '', url: 'https://youtu.be/x' })).toThrow('Skriv filmens namn.');
    expect(() => laggFilmITexten(text, { titel: 'Film', url: 'youtube.com/x' })).toThrow('Ange filmens länk (börjar med https://).');
  });
});

describe('Del 276 · en BAM för passet', () => {
  it('ämnets vikariemall gäller tills läraren väljer en annan BAM för passet — eller ingen', () => {
    const s0 = bygg();
    const s = sattBamVal(s0, { grupp: 'no', fran: TIS, mallId: mall(s0, 'NO – teorilektion'), vikarieMallId: mall(s0, 'NO – vikarie') });
    const p = passet(s);
    expect(p).toMatchObject({ bamMall: 'NO – vikarie', bamStandard: 'NO – vikarie', bamVal: null, harFilmDel: false });
    expect(p.tider).toEqual(['12:50–13:00 Närvaro och instruktion', '13:00–14:00 Arbete', '14:00–14:05 Avslutning']);
    // En annan BAM för just det här passet: teorimallen
    const medTeori = sattVikarieBam(s, p.nyckel, mall(s, 'NO – teorilektion'));
    expect(passet(medTeori)).toMatchObject({ bamMall: 'NO – teorilektion', bamVal: mall(s, 'NO – teorilektion'), bamStandard: 'NO – vikarie' });
    expect(passet(medTeori).tider).toEqual(['12:50–13:00 Läxförhör', '13:00–13:20 Genomgång', '13:20–13:55 Arbete', '13:55–14:05 Exit ticket']);
    // Ingen BAM: inga tider
    expect(passet(sattVikarieBam(s, p.nyckel, 'ingen'))).toMatchObject({ bamMall: null, bamVal: 'ingen', tider: [] });
    // Tillbaka till ämnets vikariemall
    expect(passet(sattVikarieBam(medTeori, p.nyckel, null))).toMatchObject({ bamMall: 'NO – vikarie', bamVal: null });
    expect(sattVikarieBam(medTeori, p.nyckel, null).vikarieBamVal).toEqual({});
    expect(() => sattVikarieBam(s, p.nyckel, 'finns-inte')).toThrow('Välj en BAM-mall ur listan.');
    // Valet gäller bara det passet: nästa tisdag följer ämnets vikariemall
    expect(vikarieplanering(medTeori, 'la', '2026-12-08', '2026-12-08').dagar[0].pass[0].bamMall).toBe('NO – vikarie');
  });

  it('en BAM med avsnittet Film säger till att en film ska väljas', () => {
    const s0 = bygg();
    const medFilm: Struktur = { ...s0, bamMallar: [...s0.bamMallar!, { id: 'vf', grupp: 'no', typ: 'vikarie', namn: 'NO – vikarie med film', delar: [{ namn: 'Närvaro', minuter: 5 }, { namn: 'Film', minuter: 15 }, { namn: 'Arbete', minuter: 0, resten: true }] }] };
    const p = passet(sattVikarieBam(medFilm, passet(medFilm).nyckel, 'vf'));
    expect(p).toMatchObject({ bamMall: 'NO – vikarie med film', harFilmDel: true });
    expect(p.tider).toEqual(['12:50–12:55 Närvaro', '12:55–13:10 Film', '13:10–14:05 Arbete']);
  });
});
