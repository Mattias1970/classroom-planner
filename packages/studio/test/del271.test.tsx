// @vitest-environment jsdom
/**
 * Del 271 · BAM-mallar per lektionstyp (teorilektion, diagnos, prov, laboration): en standardmall per typ från ett
 * datum, och en mall för ett helt kapitel eller vissa delkapitel. En mall används bara på sin egen lektionstyp.
 * Matematikens avsnitt (Startuppgift, Läxförhör, Film, Genomgång, Arbete, Exit ticket, Avslutning) läggs till med
 * en knapp var, och tiderna går att ändra.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  amnesPlanFor, bamMallarFor, bamOmfangFor, bamValFor, bokFromImport, laggInBamForslag, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, lektionensBam,
  mallensTyp, registreraPlanering, resetIdRaknare, sattBamOmfang, sattBamVal, sattLektionsplan, sparaBok, tomStruktur, type Struktur,
} from '@planner/kernel';
import { App } from '../src/App';
import { BamMallar, passarPass, varitSomAndras } from '../src/BamMallar';
import { lasStruktur, sparaStruktur } from '../src/store';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '2': { name: 'Samband och förändring', col: '#b23a48' }, '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: {
    '2': [
      { id: 1, type: 'regular', avsnitt: '2.3 Andelen', del: 1 }, { id: 2, type: 'regular', avsnitt: '2.4 Procent', del: 1 },
      { id: 3, type: 'test', avsnitt: 'Diagnos', del: 1 }, { id: 4, type: 'exam', avsnitt: 'Prov', del: 1 },
    ],
    '3': [
      { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1 }, { id: 2, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 2 },
      { id: 3, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1 }, { id: 4, type: 'test', avsnitt: 'Diagnos', del: 1 }, { id: 5, type: 'exam', avsnitt: 'Prov', del: 1 },
    ],
  },
}));
/**
 * Nio lektioner från mån 9/11 på pass om 70, 60, 50 och 50 minuter: kapitel 2 mån 9/11–fre 13/11 (2.3, 2.4,
 * diagnos, prov), kapitel 3 mån 16/11 (3.1), tis 17/11 (3.1 del 2), ons 18/11 (3.2), fre 20/11 (diagnos), mån 23/11 (prov).
 */
function bygg(): Struktur {
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-09', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8A' });
  s = laggTillAmne(s, { id: 'ma', klassId: 'k', namn: 'Matematik', bokId: 'ma',
    schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 2, start: '10:15', slut: '11:15' }, { dag: 3, start: '08:25', slut: '09:15' }, { dag: 5, start: '12:50', slut: '13:40' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'ma', bokId: 'ma', skapad: '2026-11-01' });
  return laggInBamForslag(s, 'matematik');
}
const IDAG = '2026-11-17';          // tisdag: kapitel 2 och 3.1 (del 1) har varit
const mall = (s: Struktur, namn: string) => bamMallarFor(s, 'matematik').find((m) => m.namn === namn)!.id;

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
beforeEach(() => { localStorage.clear(); resetIdRaknare(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div); Element.prototype.scrollIntoView = () => {}; });
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); vi.restoreAllMocks(); });

const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
const skriv = async (el: Element | null, v: string) => { await act(async () => { setter.call(el, v); el!.dispatchEvent(new Event('input', { bubbles: true })); }); };
const valj = async (el: Element | null, v: string) => { await act(async () => { (el as HTMLSelectElement).value = v; el!.dispatchEvent(new Event('change', { bubbles: true })); }); };
const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const knapp = (txt: string, i = div as Element) => [...i.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement;
const q = (sel: string) => div.querySelector(sel);
const alternativ = (sel: string) => [...q(sel)!.querySelectorAll('option')].map((o) => o.textContent);

function montera(start: Struktur): { s: () => Struktur; medd: string[] } {
  let s = start; const medd: string[] = [];
  sparaStruktur(s);
  const kor = (fn: () => Struktur, m: string) => { s = fn(); sparaStruktur(s); medd.push(m); rendera(); };
  const rendera = () => act(() => rot!.render(<BamMallar s={s} amnesNamn="Matematik" idag={IDAG} kor={kor} bok={MA} passLangder={[50, 60, 70]} />));
  rendera();
  return { s: () => s, medd };
}
/** Vad varje lektion i planen följer: '11-16 3.1 Omkrets och area → Matematik – räknelektion'. */
const foljer = (s: Struktur) => (amnesPlanFor(s, 'ma', IDAG, false)?.a ?? []).map((r) => {
  const b = lektionensBam(s, 'Matematik', r.datum, r.lektion.typ, undefined, { bokId: 'ma', kapitel: r.kapitel, avsnitt: r.lektion.avsnitt });
  return `${r.datum!.slice(5)} ${r.lektion.avsnitt}${r.lektion.del > 1 ? ' d2' : ''} → ${b.mall?.namn ?? 'standard'}`;
});

describe('Del 271 · mallar per lektionstyp på fliken ⏱ BAM', () => {
  it('mallarna står under sin lektionstyp, och varje mall visar hur den ryms på ämnets pass', () => {
    montera(bygg());
    expect([...div.querySelectorAll('.bam-typ')].map((g) => `${g.querySelector('.bam-typ-rubrik')!.textContent}: ${[...g.querySelectorAll('li b')].map((b) => b.textContent).join(', ')}`)).toEqual([
      'Teorilektion: Matematik – teorilektion, Matematik – räknelektion', 'Diagnos: Matematik – diagnos', 'Prov: Matematik – prov', 'Laboration: Matematik – laboration', 'Vikarie: Matematik – vikarie',
    ]);
    // De sju avsnitten tar 60 minuter utan Arbete: 10 för mycket på 50, inget arbete på 60, 10 minuters arbete på 70
    expect(q('[aria-label="Så ryms Matematik – teorilektion på passen"]')!.textContent).toBe('50 min: 10 min för mycket · 60 min: Arbete 0 min · 70 min: Arbete 10 min');
    expect(q('[aria-label="Så ryms Matematik – räknelektion på passen"]')!.textContent).toBe('50 min: Arbete 25 min · 60 min: Arbete 35 min · 70 min: Arbete 45 min');
    expect(q('[aria-label="Så ryms Matematik – prov på passen"]')!.textContent).toBe('50 min: Prov 45 min · 60 min: Prov 55 min · 70 min: Prov 65 min');
    expect([passarPass([{ namn: 'A', minuter: 30 }, { namn: 'B', minuter: 20 }], 50), passarPass([{ namn: 'A', minuter: 30 }], 50)]).toEqual(['går jämnt upp', '20 min över']);
  });

  it('standardmall per lektionstyp: varje lista visar bara mallar av sin typ, och valet sparas per typ', async () => {
    const { s, medd } = montera(bygg());
    expect(alternativ('[aria-label="Mall som ska gälla"]')).toEqual(['Matematik – teorilektion', 'Matematik – räknelektion']);
    expect(alternativ('[aria-label="Mall för diagnoser"]')).toEqual(['appens standard', 'Matematik – diagnos']);
    expect(alternativ('[aria-label="Mall för prov"]')).toEqual(['appens standard', 'Matematik – prov']);
    expect(alternativ('[aria-label="Mall för laborationer"]')).toEqual(['appens standard', 'Matematik – laboration']);
    await valj(q('[aria-label="Mall som ska gälla"]'), mall(s(), 'Matematik – räknelektion'));
    await valj(q('[aria-label="Mall för diagnoser"]'), mall(s(), 'Matematik – diagnos'));
    await valj(q('[aria-label="Mall för prov"]'), mall(s(), 'Matematik – prov'));
    await skriv(q('[aria-label="BAM gäller från"]'), '2026-11-18');
    await tryck(knapp('Gäller från datumet'));
    expect(bamValFor(s(), 'matematik')).toMatchObject([{ fran: '2026-11-18', mallId: mall(s(), 'Matematik – räknelektion'), diagnosMallId: mall(s(), 'Matematik – diagnos'), provMallId: mall(s(), 'Matematik – prov') }]);
    expect(bamValFor(s(), 'matematik')[0].labMallId).toBeUndefined();
    expect(medd.at(-1)).toBe('”Matematik – räknelektion” gäller för matematik från 2026-11-18 (teorilektioner: ”Matematik – räknelektion”, diagnoser: ”Matematik – diagnos”, prov: ”Matematik – prov”). Lektioner med egna delar ändras inte.');
    expect([...q('[aria-label="Val av BAM i datumordning"]')!.querySelectorAll('tbody td')].slice(0, 5).map((td) => td.textContent)).toEqual([
      'ons 18 nov 2026 (kommande)', 'Matematik – räknelektion', 'Matematik – diagnos', 'Matematik – prov', 'standard',
    ]);
    // Varje lektion följer mallen för sin typ — från datumet
    expect(foljer(s())).toEqual([
      '11-09 2.3 Andelen → standard', '11-10 2.4 Procent → standard', '11-11 Diagnos → standard', '11-13 Prov → standard',
      '11-16 3.1 Omkrets och area → standard', '11-17 3.1 Omkrets och area d2 → standard', '11-18 3.2 Cirkelns area → Matematik – räknelektion',
      '11-20 Diagnos → Matematik – diagnos', '11-23 Prov → Matematik – prov',
    ]);
  });
});

describe('Del 271 · en mall för ett helt kapitel eller vissa delkapitel', () => {
  it('hela kapitlet: mallen gäller kapitlets teorilektioner — inte dess diagnos eller prov, och inte andra kapitel', async () => {
    const s0 = bygg();
    const { s, medd } = montera(sattBamVal(s0, { grupp: 'matematik', fran: '2026-11-09', mallId: mall(s0, 'Matematik – teorilektion') }));
    expect(alternativ('[aria-label="Mall för kapitlet"]')).toEqual([
      'Matematik – teorilektion (teorilektion)', 'Matematik – räknelektion (teorilektion)', 'Matematik – diagnos (diagnos)', 'Matematik – prov (prov)', 'Matematik – laboration (laboration)', 'Matematik – vikarie (vikarie)',
    ]);
    expect(alternativ('[aria-label="Kapitel för mallen"]')).toEqual(['Kapitel 2 · Samband och förändring', 'Kapitel 3 · Geometri']);
    await valj(q('[aria-label="Mall för kapitlet"]'), mall(s(), 'Matematik – räknelektion'));
    await valj(q('[aria-label="Kapitel för mallen"]'), '3');
    // 3.1 (del 1) har varit: läraren får frågan först, och ett nej ändrar ingenting
    const fraga = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await tryck(knapp('Använd i kapitlet'));
    expect(fraga.mock.calls[0][0]).toContain('”Matematik – räknelektion” i kapitel 3:\n\n1 lektion som har varit visas då med en annan BAM än den hade');
    expect(bamOmfangFor(s(), 'matematik')).toEqual([]);
    fraga.mockReturnValue(true);
    await tryck(knapp('Använd i kapitlet'));
    expect(bamOmfangFor(s(), 'matematik', 'ma')).toMatchObject([{ kapitel: 3, mallId: mall(s(), 'Matematik – räknelektion') }]);
    expect(bamOmfangFor(s(), 'matematik')[0].delkapitel).toBeUndefined();
    expect(medd.at(-1)).toBe('”Matematik – räknelektion” gäller teorilektioner i kapitel 3. Lektioner med egna delar ändras inte.');
    expect([...q('[aria-label="Mallar per kapitel"]')!.querySelectorAll('li')].map((li) => li.querySelector('div')!.textContent)).toEqual(['Kapitel 3 Geometri · hela kapitlet — Matematik – räknelektion (teorilektioner)']);
    expect(foljer(s())).toEqual([
      '11-09 2.3 Andelen → Matematik – teorilektion', '11-10 2.4 Procent → Matematik – teorilektion', '11-11 Diagnos → standard', '11-13 Prov → standard',
      '11-16 3.1 Omkrets och area → Matematik – räknelektion', '11-17 3.1 Omkrets och area d2 → Matematik – räknelektion', '11-18 3.2 Cirkelns area → Matematik – räknelektion',
      '11-20 Diagnos → standard', '11-23 Prov → standard',
    ]);
    // Valet tas bort igen — också då frågas läraren, eftersom en lektion som har varit ändras
    await tryck(q('[aria-label="Ta bort valet för Kapitel 3 Geometri · hela kapitlet"]'));
    expect(fraga.mock.calls.at(-1)![0]).toContain('Ta bort valet för Kapitel 3 Geometri · hela kapitlet?');
    expect(bamOmfangFor(s(), 'matematik')).toEqual([]);
    expect(foljer(s())[4]).toBe('11-16 3.1 Omkrets och area → Matematik – teorilektion');
  });

  it('vissa delkapitel: bara de ikryssade får mallen, och inget som har varit ändras utan fråga', async () => {
    const { s, medd } = montera(bygg());
    const fraga = vi.spyOn(window, 'confirm').mockReturnValue(true);
    await valj(q('[aria-label="Mall för kapitlet"]'), mall(s(), 'Matematik – räknelektion'));
    await valj(q('[aria-label="Kapitel för mallen"]'), '3');
    expect(q('[aria-label="Delkapitel för mallen"]')).toBeNull();
    await tryck(q('[aria-label="Hela kapitlet"]'));
    expect([...q('[aria-label="Delkapitel för mallen"]')!.querySelectorAll('label')].map((l) => l.textContent!.trim())).toEqual(['3.1 Omkrets och area', '3.2 Cirkelns area']);
    expect(knapp('Använd i kapitlet').disabled).toBe(true);          // inget delkapitel valt än
    await tryck(q('[aria-label="Delkapitel 3.2"]'));
    await tryck(knapp('Använd i kapitlet'));
    expect(fraga).not.toHaveBeenCalled();                              // 3.2 ligger framåt — ingen lektion som har varit berörs
    expect(bamOmfangFor(s(), 'matematik')).toMatchObject([{ kapitel: 3, delkapitel: ['3.2'] }]);
    expect(medd.at(-1)).toBe('”Matematik – räknelektion” gäller teorilektioner i kapitel 3 · 3.2. Lektioner med egna delar ändras inte.');
    expect(foljer(s()).slice(4, 7)).toEqual(['11-16 3.1 Omkrets och area → standard', '11-17 3.1 Omkrets och area d2 → standard', '11-18 3.2 Cirkelns area → Matematik – räknelektion']);
    expect(q('[aria-label="Mallar per kapitel"] li div')!.textContent).toBe('Kapitel 3 Geometri · 3.2 — Matematik – räknelektion (teorilektioner)');
  });

  it('en diagnosmall för kapitlet gäller bara kapitlets diagnos', async () => {
    const { s } = montera(bygg());
    await valj(q('[aria-label="Mall för kapitlet"]'), mall(s(), 'Matematik – diagnos'));
    await valj(q('[aria-label="Kapitel för mallen"]'), '3');
    await tryck(knapp('Använd i kapitlet'));
    expect(foljer(s()).filter((x) => !x.endsWith('standard'))).toEqual(['11-20 Diagnos → Matematik – diagnos']);
  });

  it('lektioner med egna delar räknas inte som ändrade', () => {
    const s0 = bygg();
    const efter = sattBamOmfang(s0, { grupp: 'matematik', bokId: 'ma', kapitel: 2, mallId: mall(s0, 'Matematik – räknelektion') });
    expect(varitSomAndras(s0, efter, 'matematik', IDAG)).toBe(2);       // 2.3 och 2.4 har varit
    const medEgen = sattLektionsplan(s0, { amneId: 'ma', lektionsIndex: 0, bam: [{ namn: 'Arbete', minuter: 70 }] });
    expect(varitSomAndras(medEgen, sattBamOmfang(medEgen, { grupp: 'matematik', bokId: 'ma', kapitel: 2, mallId: mall(s0, 'Matematik – räknelektion') }), 'matematik', IDAG)).toBe(1);
  });
});

describe('Del 271 · avsnitten i en mall', () => {
  it('en ny mall får lektionstyp, och avsnitten läggs till med en knapp var på sin vanliga plats', async () => {
    const { s, medd } = montera(bygg());
    await tryck(knapp('Ny mall'));
    const red = q('[aria-label="Redigera BAM-mall"]')!;
    expect(alternativ('[aria-label="Mallens lektionstyp"]')).toEqual(['Teorilektion', 'Diagnos', 'Prov', 'Laboration', 'Vikarie']);
    // Avsnitten som mallen inte har än går att lägga till
    const snabb = () => [...red.querySelectorAll('[aria-label="Lägg till avsnitt"] button')].map((b) => b.textContent);
    expect(snabb()).toEqual(['🚀 Startuppgift', '🎬 Film', '👋 Avslutning', '➕ Ny del']);
    expect(q('[aria-label="Lägg till avsnittet Film"]')!.getAttribute('title')).toBe('Lägg till Film (10 min) på sin vanliga plats i ordningen — tiden går att ändra');
    await tryck(q('[aria-label="Lägg till avsnittet Film"]'));
    await tryck(q('[aria-label="Lägg till avsnittet Startuppgift"]'));
    await tryck(q('[aria-label="Lägg till avsnittet Avslutning"]'));
    expect(snabb()).toEqual(['➕ Ny del']);
    expect(q('[aria-label="Så ryms mallen på passen"]')!.textContent).toBe('På ämnets pass: 50 min: 10 min för mycket · 60 min: Arbete 0 min · 70 min: Arbete 10 min');
    await skriv(q('[aria-label="Mallens namn"]'), 'Matematik – med film');
    await tryck(knapp('Spara mallen'));
    const ny = bamMallarFor(s(), 'matematik').find((m) => m.namn === 'Matematik – med film')!;
    expect(mallensTyp(ny)).toBe('teori');
    expect(ny.delar.map((d) => `${d.namn} ${d.resten === true ? 'resten' : d.minuter}`)).toEqual(['Startuppgift 10', 'Läxförhör 10', 'Film 10', 'Genomgång 15', 'Arbete resten', 'Exit ticket 10', 'Avslutning 5']);
    expect(medd.at(-1)).toBe('Mallen ”Matematik – med film” är sparad.');
  });

  it('en mall kan göras för diagnoser — den går då att välja som diagnosmall men inte som teorimall', async () => {
    const { s } = montera(bygg());
    await tryck(knapp('Ny mall'));
    await skriv(q('[aria-label="Mallens namn"]'), 'Matematik – kort diagnos');
    await valj(q('[aria-label="Mallens lektionstyp"]'), 'diagnos');
    await tryck(knapp('Spara mallen'));
    expect(mallensTyp(bamMallarFor(s(), 'matematik').find((m) => m.namn === 'Matematik – kort diagnos')!)).toBe('diagnos');
    expect(alternativ('[aria-label="Mall för diagnoser"]')).toEqual(['appens standard', 'Matematik – diagnos', 'Matematik – kort diagnos']);
    expect(alternativ('[aria-label="Mall som ska gälla"]')).toEqual(['Matematik – teorilektion', 'Matematik – räknelektion']);
  });
});

describe('Del 271 · lektionssidan följer kapitlets mall', () => {
  it('teorilektionen visar kapitlets mall och varför, och bara teorimallar går att ladda där', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${IDAG}T07:00:00Z`));
    const s0 = bygg();
    localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(sattBamOmfang(s0, { grupp: 'matematik', bokId: 'ma', kapitel: 3, delkapitel: ['3.1'], mallId: mall(s0, 'Matematik – räknelektion') })));
    localStorage.setItem('cp3.vy', JSON.stringify({ typ: 'amne', amneNamn: 'Matematik' }));
    act(() => { rot!.render(<App />); });
    const flik = (text: string) => [...div.querySelectorAll('button.flik')].find((b) => b.textContent!.includes(text)) as HTMLButtonElement;
    await tryck(flik('Detaljplanering'));
    // Dagens lektion: tis 17/11 10:15–11:15, 3.1 del 2
    expect(q('.ls-tavla-bar')!.textContent).toContain('10:15 – 11:15');
    expect([...div.querySelectorAll('.ls-tider .ls-tid')].map((x) => `${x.querySelector('.ls-tid-t')!.textContent} ${x.querySelector('b')!.textContent}`)).toEqual([
      '10:15–10:25 📱 Läxförhör', '10:25–10:30 🧑‍🏫 Kort repetition', '10:30–11:05 ✏️ Arbete', '11:05–11:15 🎫 Exit ticket',
    ]);
    expect(q('.ls-tider [aria-label="BAM som gäller"]')!.textContent).toBe('följer mallen ”Matematik – räknelektion” (vald för kapitel 3 · 3.1)');
    await tryck(knapp('Ändra BAM', q('.ls-tider')!));
    expect([...q('.ls-tider [aria-label="Ladda BAM-mall"]')!.querySelectorAll('option')].map((o) => o.textContent).filter((t) => t!.startsWith('Matematik'))).toEqual(['Matematik – teorilektion', 'Matematik – räknelektion']);
    expect(lasStruktur().bamOmfang).toHaveLength(1);
  });
});
