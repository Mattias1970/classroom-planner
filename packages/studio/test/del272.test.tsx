// @vitest-environment jsdom
/**
 * Del 272 · Knappen 🧑‍🏫 Vikarieplanering: dagens pass med förslag ur planeringen, egna texter som sparas per dag
 * och pass, och en Word-fil med översikt, ett block per pass och OBS-ruta.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import JSZip from 'jszip';
import { Packer } from 'docx';
import {
  bokFromImport, laggTillAmne, laggTillKlass, laggTillLarare, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, sattVikarieText, sparaBok, tomStruktur, vikarieplanering,
  type Struktur,
} from '@planner/kernel';
import { App } from '../src/App';
import { VikarieKnapp } from '../src/VikariePlanering';
import { vikarieDokument, vikarieFilnamn } from '../src/vikarieWord';
import { lasStruktur, sparaStruktur } from '../src/store';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [
    { id: 1, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12', två: '13–24', tre: '25–30', sidor_teori: 's. 104–105' },
    { id: 2, type: 'regular', avsnitt: '3.3 Volym', del: 1, ett: '1–9', två: '10–18', tre: '19–24' },
    { id: 3, type: 'regular', avsnitt: '3.4 Enheter för volym', del: 1, ett: '1–9', två: '10–18', tre: '19–24' },
  ] },
}));
const KE = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ke', titel: 'Spektrum Kemi', förlag: 'Liber', ämne: 'Kemi', årskurs: 8, kapitelMeta: { '7': { name: 'Organisk kemi', col: '#7e22ce', filmer: [{ titel: '7.5 · Organiska syror', url: 'https://app.binogi.se/l/organiska-syror' }] } } },
  lektioner: { '7': [{ id: 1, type: 'regular', avsnitt: '7.5 Organiska syror i frukt och din kropp', del: 1, sidor_teori: 's. 172–176' }, { id: 2, type: 'regular', avsnitt: '7.6 Estrar', del: 1 }, { id: 3, type: 'regular', avsnitt: '7.7 Fetter', del: 1 }] },
}));
/** Tisdag 1/12 2026: 8A matematik 08:25–09:15, 8B matematik 10:15–11:20, 8B kemi 12:50–14:05. Nästa skoldag med pass: tisdag 8/12. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(sparaBok(s, MA), KE);
  s = laggTillLarare(s, { id: 'l', namn: 'Lena Lärare', signatur: 'LL' });
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'MaNO', larareId: 'l' });
  s = laggTillKlass(laggTillKlass(s, { id: 'a', tjanstId: 'tj', namn: '8A' }), { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'maA', klassId: 'a', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 2, start: '08:25', slut: '09:15' }] });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 2, start: '10:15', slut: '11:20' }] });
  s = laggTillAmne(s, { id: 'keB', klassId: 'b', namn: 'Kemi', bokId: 'ke', schema: [{ dag: 2, start: '12:50', slut: '14:05' }] });
  for (const id of ['maA', 'maB', 'keB']) s = registreraPlanering(s, { id: `p-${id}`, amneId: id, bokId: id === 'keB' ? 'ke' : 'ma', skapad: '2026-11-01' });
  return s;
}
const TIS = '2026-12-01';

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
beforeEach(() => { localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div); Element.prototype.scrollIntoView = () => {}; });
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); vi.restoreAllMocks(); });

const taSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
const inSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
/** Skriver i ett textfält och lämnar det — texten sparas när fältet lämnas. */
const skrivOchLamna = async (el: Element | null, v: string) => { await act(async () => { (el as HTMLElement).focus(); taSetter.call(el, v); el!.dispatchEvent(new Event('input', { bubbles: true })); }); await act(async () => { (el as HTMLElement).blur(); }); };
const datum = async (el: Element | null, v: string) => { await act(async () => { inSetter.call(el, v); el!.dispatchEvent(new Event('input', { bubbles: true })); }); };
const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const knapp = (txt: string, i = div as Element) => [...i.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement;
const q = (sel: string) => div.querySelector(sel);
const passen = () => [...div.querySelectorAll('.vikarie-pass')].map((p) => p.getAttribute('aria-label'));

function montera(start: Struktur, idag = TIS): { s: () => Struktur; medd: string[] } {
  let s = start; const medd: string[] = [];
  sparaStruktur(s);
  const kor = (fn: () => Struktur, m: string) => { s = fn(); sparaStruktur(s); medd.push(m); rendera(); };
  const rendera = () => act(() => rot!.render(<VikarieKnapp s={s} skolarId="la" kor={kor} meddela={(m) => medd.push(m)} idag={idag} />));
  rendera();
  return { s: () => s, medd };
}

describe('Del 272 · knappen Vikarieplanering', () => {
  it('öppnar dagens pass i tidsordning med förslag ur planeringen', async () => {
    montera(bygg());
    expect(q('[role="dialog"]')).toBeNull();
    expect(knapp('Vikarieplanering').title).toContain('instruktion till vikarien');
    await tryck(knapp('Vikarieplanering'));
    expect(q('[role="dialog"]')!.getAttribute('aria-label')).toBe('Vikarieplanering');
    expect(q('.vikarie-dag h3')!.textContent).toBe('Tisdag 1/12');
    expect(passen()).toEqual(['08:25 – 09:15 8A Matematik', '10:15 – 11:20 8B Matematik', '12:50 – 14:05 8B Kemi']);
    expect((q('[aria-label="Text till vikarien: 08:25 – 09:15 8A Matematik"]') as HTMLTextAreaElement).value.split('\n')).toEqual([
      '3.2 Geometri – Cirkelns area (kapitel 3.2, teori s. 104–105)',
      'Eleverna ska: Arbeta med uppgifterna i avsnitt ETT (1–12) och TVÅ (13–24).',
      'Redovisning: Utförliga redovisningar som innehåller bilder med beteckningar, samband och lösningar.',
      'Om de blir klara: Fortsätt med avsnitt TRE (25–30).',
    ]);
    expect((q('[aria-label="Text till vikarien: 12:50 – 14:05 8B Kemi"]') as HTMLTextAreaElement).value).toContain('Film: [Organiska syror](https://app.binogi.se/l/organiska-syror)');
    expect((q('[aria-label="Inledning till vikarien"]') as HTMLTextAreaElement).value).toBe('Nedan följer en instruktion för vikarie.');
    // Varje knapp i rutan har en hjälptext
    expect([...q('[role="dialog"]')!.querySelectorAll('button, textarea, input')].filter((e) => (e.getAttribute('title') ?? '').trim().length < 10).map((e) => e.textContent ?? e.getAttribute('aria-label'))).toEqual([]);
    await tryck(knapp('Stäng'));
    expect(q('[role="dialog"]')).toBeNull();
  });

  it('en helg öppnar nästa dag med lektioner, och Nästa skoldag bläddrar framåt', async () => {
    montera(bygg(), '2026-12-05');          // lördag
    await tryck(knapp('Vikarieplanering'));
    expect(q('.vikarie-dag h3')!.textContent).toBe('Tisdag 8/12');
    expect((q('[aria-label="Vikarieplanering från"]') as HTMLInputElement).value).toBe('2026-12-08');
    await tryck(knapp('Nästa skoldag'));
    expect(q('.vikarie-dag h3')!.textContent).toBe('Tisdag 15/12');
    // Flera dagar på en gång
    await datum(q('[aria-label="Vikarieplanering från"]'), '2026-12-08');
    expect([...div.querySelectorAll('.vikarie-dag h3')].map((h) => h.textContent)).toEqual(['Tisdag 8/12', 'Tisdag 15/12']);
    // En dag utan lektioner
    await datum(q('[aria-label="Vikarieplanering från"]'), '2026-12-09');
    await datum(q('[aria-label="Vikarieplanering till"]'), '2026-12-09');
    expect(q('.vikarie-ruta')!.textContent).toContain('Inga lektioner den dagen.');
    expect(knapp('Ladda ner Word').disabled).toBe(true);
  });

  it('egen text sparas per dag och pass, går att återställa, och OBS och inledning sparas', async () => {
    const { s, medd } = montera(bygg());
    await tryck(knapp('Vikarieplanering'));
    const falt = () => q('[aria-label="Text till vikarien: 10:15 – 11:20 8B Matematik"]') as HTMLTextAreaElement;
    const forslag = falt().value;
    await skrivOchLamna(falt(), 'Geometri - Cirkelns area.\nEleverna ska jobba med Kapitel 3.2 Uppgifter i avsnitt ETT (TVÅ).');
    expect(s().vikarieTexter).toEqual({ [`${TIS}|maB|10:15|`]: 'Geometri - Cirkelns area.\nEleverna ska jobba med Kapitel 3.2 Uppgifter i avsnitt ETT (TVÅ).' });
    expect(medd.at(-1)).toBe('Texten för 10:15 – 11:20 8B Matematik är sparad.');
    expect(q('[aria-label="10:15 – 11:20 8B Matematik"]')!.textContent).toContain('Din egen text.');
    // Tillbaka till förslaget
    await tryck(q('[aria-label="Tillbaka till förslaget för 10:15 – 11:20 8B Matematik"]'));
    expect(s().vikarieTexter).toEqual({});
    expect(falt().value).toBe(forslag);
    expect(q('[aria-label="Tillbaka till förslaget för 10:15 – 11:20 8B Matematik"]')).toBeNull();
    // OBS för dagen och inledningen
    await skrivOchLamna(q('[aria-label="OBS för Tisdag 1/12"]'), 'Det ska finnas en digital kemibok på skolon.');
    await skrivOchLamna(q('[aria-label="Inledning till vikarien"]'), 'Hej! Här är planeringen.');
    expect(s().vikarieTexter).toEqual({ [`${TIS}|obs`]: 'Det ska finnas en digital kemibok på skolon.', intro: 'Hej! Här är planeringen.' });
    expect(medd.slice(-2)).toEqual(['OBS för Tisdag 1/12 är sparad.', 'Inledningen är sparad.']);
    // Att lämna ett fält orört sparar ingenting
    const antal = medd.length;
    await skrivOchLamna(falt(), forslag);
    expect(medd).toHaveLength(antal);
  });

  it('kopierar planeringen som text', async () => {
    const skriv = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: skriv }, configurable: true });
    const { medd } = montera(bygg());
    await tryck(knapp('Vikarieplanering'));
    await tryck(knapp('Kopiera som text'));
    expect((skriv.mock.calls[0] as unknown as string[])[0].split('\n').slice(0, 5)).toEqual(['Nedan följer en instruktion för vikarie.', '', 'Tisdag 1/12', '', '08:25 – 09:15 8A Matematik']);
    expect(medd.at(-1)).toBe('Vikarieplaneringen är kopierad som text.');
  });
});

describe('Del 272 · vikarieplaneringen som Word', () => {
  const xmlUr = async (dok: Parameters<typeof Packer.toBuffer>[0]) => {
    const zip = await JSZip.loadAsync(await Packer.toBuffer(dok));
    return { dokument: await zip.file('word/document.xml')!.async('string'), lankar: await zip.file('word/_rels/document.xml.rels')!.async('string') };
  };
  const text = (xml: string) => xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');

  it('rubrik med dag och lärare, översikt, ett block per pass med etiketter i fetstil, klickbara länkar och OBS-ruta', async () => {
    const s = sattVikarieText(bygg(), `${TIS}|obs`, 'Det ska finnas en digital kemibok på skolon.');
    const plan = vikarieplanering(s, 'la', TIS, TIS);
    const { dokument, lankar } = await xmlUr(vikarieDokument(plan));
    const rader = text(dokument).split('\n').map((r) => r.trim()).filter((r) => r !== '');
    expect(rader.slice(0, 3)).toEqual(['Vikarieplanering', 'Tisdag 1/12 2026   ·   Lärare: Lena Lärare', 'Nedan följer en instruktion för vikarie.']);
    // Översikten: en rad per pass
    expect(rader.slice(3, 8)).toEqual(['Tisdag 1/12', 'Tid', 'Klass', 'Ämne', 'Lektion']);
    expect(rader.slice(8, 12)).toEqual(['08:25 – 09:15', '8A', 'Matematik', '3.2 Cirkelns area']);
    // Blocket för ett pass
    const i = rader.lastIndexOf('12:50 – 14:05');
    expect(rader.slice(i, i + 6)).toEqual(['12:50 – 14:05', '8B Kemi', 'Kap 7.5 Organiska syror i frukt och din kropp (s. 172–176)', 'Visa film', 'Film: Organiska syror (Binogi)', 'Eleverna ska: Läsa igenom avsnittet, beskriva begreppen och besvara frågorna till avsnittet.']);
    expect(dokument).toMatch(/<w:b\/>[^<]*(<[^>]+>)*<w:t[^>]*>Visa film<\/w:t>/);          // stegrubriken i fetstil
    expect(dokument).not.toMatch(/<w:b\/>[^<]*(<[^>]+>)*<w:t[^>]*>Kap 7\.5/);                  // lektionens rad i vanlig stil
    expect(dokument).toMatch(/<w:b\/>[^<]*(<[^>]+>)*<w:t[^>]*>Eleverna ska: <\/w:t>/);          // etiketten i fetstil
    expect(text(dokument)).toContain('Film: Organiska syror');                                       // länken visas med sin titel
    expect(lankar).toContain('https://app.binogi.se/l/organiska-syror');
    expect(rader.slice(-2)).toEqual(['OBS!', 'Det ska finnas en digital kemibok på skolon.']);
    expect(vikarieFilnamn(plan)).toBe('Vikarieplanering 2026-12-01');
    expect(vikarieFilnamn(vikarieplanering(s, 'la', TIS, '2026-12-10'))).toBe('Vikarieplanering 2026-12-01–2026-12-08');
  });

  it('flera dagar: en rubrik per dag, och inga pass ger ett tydligt besked', async () => {
    const flera = text((await xmlUr(vikarieDokument(vikarieplanering(bygg(), 'la', TIS, '2026-12-08')))).dokument);
    expect(flera).toContain('Tisdag 1/12 – Tisdag 8/12 2026');
    const tom = text((await xmlUr(vikarieDokument(vikarieplanering(bygg(), 'la', '2026-12-05', '2026-12-06')))).dokument);
    expect(tom).toContain('Inga lektioner de valda dagarna.');
  });
});

describe('Del 272 · knappen finns i appen', () => {
  it('på Översikt, Planering och Kalender', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${TIS}T07:00:00Z`));
    localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(bygg()));
    for (const vy of ['oversikt', 'planering', 'kalender']) {
      localStorage.setItem('cp3.vy', JSON.stringify({ typ: vy }));
      act(() => { rot!.render(<App key={vy} />); });
      expect(knapp('Vikarieplanering'), vy).toBeDefined();
    }
    await tryck(knapp('Vikarieplanering'));
    expect(passen()).toEqual(['08:25 – 09:15 8A Matematik', '10:15 – 11:20 8B Matematik', '12:50 – 14:05 8B Kemi']);
    await skrivOchLamna(q('[aria-label="OBS för Tisdag 1/12"]'), 'Nycklar finns på expeditionen.');
    expect(lasStruktur().vikarieTexter).toEqual({ [`${TIS}|obs`]: 'Nycklar finns på expeditionen.' });
  });
});
