// @vitest-environment jsdom
/**
 * Del 276 · I vikarieplaneringen väljs en BAM per pass och filmer läggs in ur planeringen för området — eller en
 * egen film — som länk med filmens namn och var den finns.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import JSZip from 'jszip';
import { Packer } from 'docx';
import {
  bamMallarFor, bokFromImport, laggInBamForslag, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, sattBamVal, sparaBok, tomStruktur,
  vikarieplanering, type Struktur,
} from '@planner/kernel';
import { VikarieKnapp } from '../src/VikariePlanering';
import { vikarieDokument } from '../src/vikarieWord';
import { sparaStruktur } from '../src/store';

const KE = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ke', titel: 'Spektrum Kemi', förlag: 'Liber', ämne: 'Kemi', årskurs: 8, kapitelMeta: { '7': { name: 'Organisk kemi', col: '#7e22ce', filmer: [{ titel: '7.5 · Organiska syror', url: 'https://app.binogi.se/l/organiska-syror' }, { titel: '7.6 · Fetter är estrar', url: 'https://app.binogi.se/l/fetter-aer-estrar' }] } } },
  lektioner: { '7': [{ id: 1, type: 'regular', avsnitt: '7.5 Organiska syror', del: 1 }, { id: 2, type: 'regular', avsnitt: '7.6 Estrar', del: 1 }] },
}));
/** Tisdag 1/12 2026: 8B kemi 12:50–14:05, lektionen 7.5. NO har vikariemallen vald. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, KE);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'ke', klassId: 'b', namn: 'Kemi', bokId: 'ke', schema: [{ dag: 2, start: '12:50', slut: '14:05' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'ke', bokId: 'ke', skapad: '2026-11-01' });
  s = laggInBamForslag(s, 'no');
  const id = (namn: string) => bamMallarFor(s, 'no').find((m) => m.namn === namn)!.id;
  return sattBamVal(s, { grupp: 'no', fran: '2026-12-01', mallId: id('NO – teorilektion'), vikarieMallId: id('NO – vikarie') });
}
const TIS = '2026-12-01';
const PASS = '12:50 – 14:05 8B Kemi';

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
beforeEach(() => { localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div); });
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.restoreAllMocks(); });

const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
const skriv = async (el: Element | null, v: string) => { await act(async () => { setter.call(el, v); el!.dispatchEvent(new Event('input', { bubbles: true })); }); };
const valj = async (el: Element | null, v: string) => { await act(async () => { (el as HTMLSelectElement).value = v; el!.dispatchEvent(new Event('change', { bubbles: true })); }); };
const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const knapp = (txt: string, i = div as Element) => [...i.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement;
const q = (sel: string) => div.querySelector(sel);
const alternativ = (sel: string) => [...q(sel)!.querySelectorAll('option')].map((o) => o.textContent);
const filmrader = () => (q(`[aria-label="Text till vikarien: ${PASS}"]`) as HTMLTextAreaElement).value.split('\n').filter((r) => r.startsWith('Film:'));

function oppna(start = bygg()): { s: () => Struktur; medd: string[] } {
  let s = start; const medd: string[] = [];
  sparaStruktur(s);
  const kor = (fn: () => Struktur, m: string) => { s = fn(); sparaStruktur(s); medd.push(m); rendera(); };
  const rendera = () => act(() => rot!.render(<VikarieKnapp s={s} skolarId="la" kor={kor} meddela={(m) => medd.push(m)} idag={TIS} />));
  rendera();
  return { s: () => s, medd };
}

describe('Del 276 · BAM per pass i vikarieplaneringen', () => {
  it('passet följer ämnets vikariemall; en annan BAM eller ingen kan väljas för just det passet', async () => {
    const { s, medd } = oppna();
    await tryck(knapp('Vikarieplanering'));
    expect(alternativ(`[aria-label="BAM för ${PASS}"]`)).toEqual([
      'ämnets vikariemall (NO – vikarie)', 'ingen BAM', 'NO – teorilektion (teorilektion)', 'NO – laboration (laboration)', 'NO – diagnos (diagnos)', 'NO – prov (prov)', 'NO – vikarie (vikarie)',
    ]);
    expect(q(`[aria-label="Tider för ${PASS}"]`)!.textContent).toBe('⏱ Vikariemallen ”NO – vikarie”: 12:50–13:00 Närvaro och instruktion · 13:00–14:00 Arbete · 14:00–14:05 Avslutning');
    const teori = bamMallarFor(s(), 'no').find((m) => m.namn === 'NO – teorilektion')!.id;
    await valj(q(`[aria-label="BAM för ${PASS}"]`), teori);
    expect(s().vikarieBamVal).toEqual({ [`${TIS}|ke|12:50|`]: teori });
    expect(q(`[aria-label="Tider för ${PASS}"]`)!.textContent).toBe('⏱ BAM ”NO – teorilektion”: 12:50–13:00 Läxförhör · 13:00–13:20 Genomgång · 13:20–13:55 Arbete · 13:55–14:05 Exit ticket');
    expect(medd.at(-1)).toBe(`${PASS} följer BAM:en ”NO – teorilektion”.`);
    await valj(q(`[aria-label="BAM för ${PASS}"]`), 'ingen');
    expect(q(`[aria-label="Tider för ${PASS}"]`)!.textContent).toBe('⏱ Ingen BAM för passet.');
    await valj(q(`[aria-label="BAM för ${PASS}"]`), '');
    expect(s().vikarieBamVal).toEqual({});
    expect(medd.at(-1)).toBe(`${PASS} följer ämnets vikariemall igen.`);
  });
});

describe('Del 276 · film i vikarieplaneringen', () => {
  it('filmerna i planeringen för området går att välja, och filmen läggs in som länk med namn och var den finns', async () => {
    const { s, medd } = oppna();
    await tryck(knapp('Vikarieplanering'));
    expect(alternativ(`[aria-label="Film till ${PASS}"]`)).toEqual(['— välj film ur planeringen —', '7.5 · Organiska syror (Binogi)', '7.6 · Fetter är estrar (Binogi)', '➕ egen film (namn och länk) …']);
    expect(filmrader()).toEqual(['Film: [Organiska syror](https://app.binogi.se/l/organiska-syror) (Binogi)']);
    await valj(q(`[aria-label="Film till ${PASS}"]`), 'https://app.binogi.se/l/fetter-aer-estrar');
    expect(filmrader()).toEqual(['Film: [Organiska syror](https://app.binogi.se/l/organiska-syror) (Binogi) · [Fetter är estrar](https://app.binogi.se/l/fetter-aer-estrar) (Binogi)']);
    expect(medd.at(-1)).toBe(`Filmen ”Fetter är estrar” (Binogi) är inlagd som länk för ${PASS}.`);
    expect(Object.keys(s().vikarieTexter ?? {})).toEqual([`${TIS}|ke|12:50|`]);
    // Samma film en gång till: den står redan där
    await valj(q(`[aria-label="Film till ${PASS}"]`), 'https://app.binogi.se/l/fetter-aer-estrar');
    expect(q('.vikarie-verktyg [role="alert"]')!.textContent).toBe('”Fetter är estrar” står redan i texten.');
  });

  it('en egen film: namn och länk, och källan läses ur länken (YouTube, UR, Begreppa)', async () => {
    oppna();
    await tryck(knapp('Vikarieplanering'));
    await valj(q(`[aria-label="Film till ${PASS}"]`), 'egen');
    // Utan namn eller med en ofullständig länk läggs ingenting in
    await skriv(q(`[aria-label="Filmens länk för ${PASS}"]`), 'https://www.youtube.com/watch?v=abc');
    expect(q('.vikarie-egenfilm')!.textContent).toContain('YouTube');
    await tryck(knapp('Lägg in filmen'));
    expect(q('.vikarie-verktyg [role="alert"]')!.textContent).toBe('Skriv filmens namn.');
    await skriv(q(`[aria-label="Filmens namn för ${PASS}"]`), 'Estrar – så funkar det');
    await tryck(knapp('Lägg in filmen'));
    expect(filmrader()).toEqual(['Film: [Organiska syror](https://app.binogi.se/l/organiska-syror) (Binogi) · [Estrar – så funkar det](https://www.youtube.com/watch?v=abc) (YouTube)']);
    expect(q('.vikarie-egenfilm')).toBeNull();
    // Varje knapp, lista och fält i passets verktyg har en hjälptext
    expect([...q('.vikarie-verktyg')!.querySelectorAll('button, select, input')].filter((e) => (e.getAttribute('title') ?? '').trim().length < 10)).toEqual([]);
  });

  it('en BAM med avsnittet Film säger till när ingen film står i texten', async () => {
    const s0 = bygg();
    const s: Struktur = { ...s0, bamMallar: [...s0.bamMallar!, { id: 'vf', grupp: 'no', typ: 'vikarie', namn: 'NO – vikarie med film', delar: [{ namn: 'Närvaro', minuter: 5 }, { namn: 'Film', minuter: 15 }, { namn: 'Arbete', minuter: 0, resten: true }] }],
      vikarieBamVal: { [`${TIS}|ke|12:50|`]: 'vf' }, vikarieTexter: { [`${TIS}|ke|12:50|`]: 'Eleverna ska: Arbeta i boken.' } };
    oppna(s);
    await tryck(knapp('Vikarieplanering'));
    expect(q('.vikarie-verktyg [role="note"]')!.textContent).toBe('🎬 BAM:en har avsnittet Film, men ingen film står i texten — välj en film.');
    await valj(q(`[aria-label="Film till ${PASS}"]`), 'https://app.binogi.se/l/organiska-syror');
    expect(q('.vikarie-verktyg [role="note"]')).toBeNull();
    expect(filmrader()).toEqual(['Film: [Organiska syror](https://app.binogi.se/l/organiska-syror) (Binogi)']);
  });

  it('i Word: filmens namn är länken, och källan står efter', async () => {
    const xml = await (await JSZip.loadAsync(await Packer.toBuffer(vikarieDokument(vikarieplanering(bygg(), 'la', TIS, TIS))))).file('word/document.xml')!.async('string');
    const rader = xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').split('\n').map((r) => r.trim());
    expect(rader).toContain('Film: Organiska syror (Binogi)');
  });
});
