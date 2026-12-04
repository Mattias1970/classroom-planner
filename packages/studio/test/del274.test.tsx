// @vitest-environment jsdom
/**
 * Del 274 · Menyn ⏱ BAM: utifrån ämne väljs en mall per lektionstyp, och vikarie har sin egen mall. Vikariemallen
 * ger passets tider i vikarieplaneringen — i rutan och i Word.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import JSZip from 'jszip';
import { Packer } from 'docx';
import {
  bamMallarFor, bamValFor, bokFromImport, laggInBamForslag, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, sattBamVal, sparaBok,
  tomStruktur, vikarieplanering, type Struktur,
} from '@planner/kernel';
import { App } from '../src/App';
import { BamMeny, bamAmnen } from '../src/BamMeny';
import { VikarieKnapp } from '../src/VikariePlanering';
import { vikarieDokument } from '../src/vikarieWord';
import { lasStruktur, sparaStruktur } from '../src/store';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [{ id: 1, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12', två: '13–24', tre: '25–30' }, { id: 2, type: 'regular', avsnitt: '3.3 Volym', del: 1, ett: '1–9', två: '10–18', tre: '19–24' }] },
}));
const KE = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ke', titel: 'Spektrum Kemi', förlag: 'Liber', ämne: 'Kemi', årskurs: 8, kapitelMeta: { '7': { name: 'Organisk kemi', col: '#7e22ce' } } },
  lektioner: { '7': [{ id: 1, type: 'regular', avsnitt: '7.5 Organiska syror', del: 1 }, { id: 2, type: 'regular', avsnitt: '7.6 Estrar', del: 1 }] },
}));
/** Tisdag 1/12 2026: 8A matematik 08:25–09:15, 8B kemi 12:50–14:05. 8B har också biologi (ons) och svenska (tor). */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(sparaBok(s, MA), KE);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'MaNO' });
  s = laggTillKlass(laggTillKlass(s, { id: 'a', tjanstId: 'tj', namn: '8A' }), { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'maA', klassId: 'a', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 2, start: '08:25', slut: '09:15' }] });
  s = laggTillAmne(s, { id: 'keB', klassId: 'b', namn: 'Kemi', bokId: 'ke', schema: [{ dag: 2, start: '12:50', slut: '14:05' }] });
  s = laggTillAmne(s, { id: 'biB', klassId: 'b', namn: 'Biologi', schema: [{ dag: 3, start: '10:00', slut: '11:00' }] });
  s = laggTillAmne(s, { id: 'svB', klassId: 'b', namn: 'Svenska', schema: [{ dag: 4, start: '10:00', slut: '11:00' }] });
  for (const id of ['maA', 'keB']) s = registreraPlanering(s, { id: `p-${id}`, amneId: id, bokId: id === 'keB' ? 'ke' : 'ma', skapad: '2026-11-01' });
  return laggInBamForslag(laggInBamForslag(s, 'matematik'), 'no');
}
const TIS = '2026-12-01';
const mall = (s: Struktur, grupp: 'matematik' | 'no', namn: string) => bamMallarFor(s, grupp).find((m) => m.namn === namn)!.id;

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
beforeEach(() => { localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div); Element.prototype.scrollIntoView = () => {}; });
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); vi.restoreAllMocks(); });

const valj = async (el: Element | null, v: string) => { await act(async () => { (el as HTMLSelectElement).value = v; el!.dispatchEvent(new Event('change', { bubbles: true })); }); };
const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const knapp = (txt: string, i = div as Element) => [...i.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement;
const q = (sel: string) => div.querySelector(sel);
const tabell = () => [...q('[aria-label="BAM som gäller nu per ämne"] tbody')!.querySelectorAll('tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent).join(' | '));

function montera(start: Struktur, rita: (s: Struktur, kor: (fn: () => Struktur, m: string) => void) => React.ReactElement): { s: () => Struktur; medd: string[] } {
  let s = start; const medd: string[] = [];
  sparaStruktur(s);
  const kor = (fn: () => Struktur, m: string) => { s = fn(); sparaStruktur(s); medd.push(m); rendera(); };
  const rendera = () => act(() => rot!.render(rita(s, kor)));
  rendera();
  return { s: () => s, medd };
}
const menyn = (start: Struktur) => montera(start, (s, kor) => <BamMeny s={s} skolarId="la" kor={kor} idag={TIS} />);

describe('Del 274 · menyn ⏱ BAM', () => {
  it('visar vad som gäller i varje ämne, per lektionstyp och för vikarie', () => {
    const s0 = bygg();
    expect(bamAmnen(s0, 'la')).toEqual(['Matematik', 'Biologi', 'Kemi', 'Svenska']);
    menyn(sattBamVal(s0, { grupp: 'no', fran: TIS, mallId: mall(s0, 'no', 'NO – teorilektion'), labMallId: mall(s0, 'no', 'NO – laboration') }));
    expect([...q('[aria-label="BAM som gäller nu per ämne"] thead')!.querySelectorAll('th')].map((th) => th.textContent)).toEqual(['Ämne', 'Teorilektion', 'Diagnos', 'Prov', 'Laboration', 'Vikarie']);
    expect(tabell()).toEqual([
      'Matematik | appens standard | appens standard | appens standard | appens standard | ingen mall',
      'Biologi | NO – teorilektion | appens standard | appens standard | NO – laboration | ingen mall',          // NO-ämnena delar val
      'Kemi | NO – teorilektion | appens standard | appens standard | NO – laboration | ingen mall',
      'Svenska | — | — | — | — | —',
    ]);
    // Menyn öppnas på första ämnet
    expect(q('[aria-label="Valt ämne"]')!.textContent).toBe('Matematik');
    expect(q('[aria-label="BAM-mallar"] h3')!.textContent).toBe('⏱ BAM för Matematik');
  });

  it('utifrån ämne väljs mallarna — också vikariens — och översikten uppdateras', async () => {
    const { s, medd } = menyn(bygg());
    await tryck(q('[aria-label="Välj mall för Kemi"]'));
    expect(q('[aria-label="Valt ämne"]')!.textContent).toBe('Kemi — mallarna delas av no-ämnen');
    expect(q('[aria-label="BAM-mallar"] h3')!.textContent).toBe('⏱ BAM för NO-ämnen');
    expect((q('[aria-label="Välj mall för Kemi"]') as HTMLButtonElement).getAttribute('aria-pressed')).toBe('true');
    // Vikariens lista innehåller bara vikariemallar
    expect([...q('[aria-label="Mall för vikariepass"]')!.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['ingen mall', 'NO – vikarie']);
    await valj(q('[aria-label="Mall för vikariepass"]'), mall(s(), 'no', 'NO – vikarie'));
    await tryck(knapp('Gäller från datumet'));
    expect(bamValFor(s(), 'no')).toMatchObject([{ fran: TIS, mallId: mall(s(), 'no', 'NO – teorilektion'), vikarieMallId: mall(s(), 'no', 'NO – vikarie') }]);
    expect(medd.at(-1)).toBe(`”NO – teorilektion” gäller för no-ämnen från ${TIS} (teorilektioner: ”NO – teorilektion”, vikariepass: ”NO – vikarie”). Lektioner med egna delar ändras inte.`);
    expect(tabell().slice(1, 3)).toEqual([
      'Biologi | NO – teorilektion | appens standard | appens standard | appens standard | NO – vikarie',
      'Kemi | NO – teorilektion | appens standard | appens standard | appens standard | NO – vikarie',
    ]);
    expect(tabell()[0]).toBe('Matematik | appens standard | appens standard | appens standard | appens standard | ingen mall');
    // Ett ämne utan mallista
    await tryck(q('[aria-label="Välj mall för Svenska"]'));
    expect(div.textContent).toContain('BAM-mallar finns för matematik och för NO-ämnena. Svenska följer standard-BAM');
    // Varje knapp och lista i menyn har en hjälptext
    await tryck(q('[aria-label="Välj mall för Matematik"]'));
    expect([...q('.bam-meny')!.querySelectorAll('button, select')].filter((e) => (e.getAttribute('title') ?? '').trim().length < 10).map((e) => e.textContent)).toEqual([]);
  });
});

describe('Del 274 · vikarieplaneringen visar vikariemallens tider', () => {
  const medVikarie = () => { const s0 = bygg(); return sattBamVal(s0, { grupp: 'matematik', fran: TIS, mallId: mall(s0, 'matematik', 'Matematik – teorilektion'), vikarieMallId: mall(s0, 'matematik', 'Matematik – vikarie') }); };

  it('i rutan: tiderna när ämnet har en vikariemall, annars en hänvisning till BAM-menyn', async () => {
    montera(medVikarie(), (s, kor) => <VikarieKnapp s={s} skolarId="la" kor={kor} idag={TIS} />);
    await tryck(knapp('Vikarieplanering'));
    expect(q('[aria-label="Tider för 08:25 – 09:15 8A Matematik"]')!.textContent).toBe('⏱ Vikariemallen ”Matematik – vikarie”: 08:25–08:35 Närvaro och instruktion · 08:35–09:10 Arbete · 09:10–09:15 Avslutning');
    expect(q('[aria-label="Tider för 12:50 – 14:05 8B Kemi"]')!.textContent).toBe('⏱ Ingen vikariemall är vald för Kemi — välj en BAM för passet här ovanför, eller ämnets vikariemall under BAM i menyn.');
  });

  it('i Word: tiderna står under passets rad', async () => {
    const dok = vikarieDokument(vikarieplanering(medVikarie(), 'la', TIS, TIS));
    const xml = await (await JSZip.loadAsync(await Packer.toBuffer(dok))).file('word/document.xml')!.async('string');
    const rader = xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').split('\n').map((r) => r.trim()).filter((r) => r !== '');
    const i = rader.lastIndexOf('08:25 – 09:15');
    expect(rader.slice(i, i + 4)).toEqual(['08:25 – 09:15', '8A Matematik', 'Tider: 08:25–08:35 Närvaro och instruktion   ·   08:35–09:10 Arbete   ·   09:10–09:15 Avslutning', '3.2 Geometri – Cirkelns area (kapitel 3.2)']);
    const k = rader.lastIndexOf('12:50 – 14:05');
    expect(rader[k + 2]).toBe('Kap 7.5 Organiska syror');          // kemin har ingen vikariemall — inga tider
  });
});

describe('Del 274 · i appen', () => {
  it('BAM finns i huvudmenyn: ämnet väljs i menyn och valet sparas', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${TIS}T07:00:00Z`));
    localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(bygg()));
    localStorage.setItem('cp3.filter', JSON.stringify({ klassId: 'b', skolarId: 'la', amneId: 'keB', periodText: '', sok: '' }));
    localStorage.setItem('cp3.vy', JSON.stringify({ typ: 'oversikt' }));
    act(() => { rot!.render(<App />); });
    const nav = () => [...q('nav[aria-label="Huvudmeny"]')!.querySelectorAll('button')].find((b) => b.textContent === 'BAM')!;
    expect(nav().title).toBe('Öppna BAM');
    await tryck(nav());
    expect(nav().getAttribute('aria-current')).toBe('page');
    expect(tabell().map((r) => r.split(' | ')[0])).toEqual(['Matematik', 'Biologi', 'Kemi', 'Svenska']);
    await tryck(q('[aria-label="Välj mall för Kemi"]'));
    expect(q('[aria-label="Valt ämne"]')!.textContent).toBe('Kemi — mallarna delas av no-ämnen');
    // Valet sparas i appen och går att ångra
    await valj(q('[aria-label="Mall för vikariepass"]'), mall(lasStruktur(), 'no', 'NO – vikarie'));
    await tryck(knapp('Gäller från datumet'));
    expect(bamValFor(lasStruktur(), 'no')[0].vikarieMallId).toBe(mall(lasStruktur(), 'no', 'NO – vikarie'));
    expect(knapp('Vikarieplanering')).toBeDefined();
  });
});
