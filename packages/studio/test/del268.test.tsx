// @vitest-environment jsdom
/**
 * Del 268 · ✏ ändrar antal lektioner på ett avsnitt i alla planeringsvyer (också när lektionerna har varit),
 * ångra med ↩ eller Ctrl+Z, kopiera / klipp ut / klistra in delar av planeringen med Ctrl+C / Ctrl+X / Ctrl+V,
 * och tydliga hjälptexter på knapparna.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lektionsplanMedVerktyg } from './lektionsplan';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { amnesPlanFor, bokFromImport, hamtaLektionsplan, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, sattLektionsplan, sparaBok, tomStruktur, type Struktur } from '@planner/kernel';
import { App } from '../src/App';
import { Hjalptext } from '../src/Hjalptext';
import { lasUrklipp, nollstallUrklipp } from '../src/urklipp';
import { lasStruktur } from '../src/store';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: {
    '3': [
      { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1 }, { id: 2, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 2 },
      { id: 3, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1 }, { id: 4, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 2 },
      { id: 5, type: 'regular', avsnitt: '3.3 Volym', del: 1 }, { id: 6, type: 'repetition', avsnitt: 'Blandade uppgifter', del: 1 },
    ],
  },
}));
/** Sex lektioner från mån 9/11 på mån, tis, ons och fre: 9, 10, 11, 13, 16 och 17 november. */
function bygg(): Struktur {
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-09', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8A' });
  s = laggTillAmne(s, { id: 'ma', klassId: 'k', namn: 'Matematik', bokId: 'ma',
    schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 2, start: '10:15', slut: '11:15' }, { dag: 3, start: '08:25', slut: '09:15' }, { dag: 5, start: '12:50', slut: '13:40' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'ma', bokId: 'ma', skapad: '2026-11-01' });
  return sattLektionsplan(s, { id: 'lp1', amneId: 'ma', lektionsIndex: 1, sammanfattning: 'Sammansatta figurer' });
}
const IDAG = '2026-11-12';          // torsdag: 9, 10 och 11 november har varit

let rot: ReturnType<typeof createRoot> | null = null;
let host: HTMLElement;
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); nollstallUrklipp(); resetIdRaknare(); document.body.innerHTML = ''; Element.prototype.scrollIntoView = () => {}; host = document.createElement('div'); document.body.appendChild(host); rot = createRoot(host); });
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); vi.restoreAllMocks(); });

function starta(): void {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(`${IDAG}T07:00:00Z`));
  localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(bygg()));
  localStorage.setItem('cp3.vy', JSON.stringify({ typ: 'amne', amneNamn: 'Matematik' }));
  act(() => { rot!.render(<App />); });
  lektionsplanMedVerktyg();
}
const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
const skriv = async (el: Element | null, v: string) => { await act(async () => { setter.call(el, v); el!.dispatchEvent(new Event('input', { bubbles: true })); }); };
const valj = async (el: Element | null, v: string) => { await act(async () => { (el as HTMLSelectElement).value = v; el!.dispatchEvent(new Event('change', { bubbles: true })); }); };
const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const knapp = (txt: string, i: Element = host) => [...i.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement | undefined;
const q = (sel: string) => host.querySelector(sel);
/** Planens rader som 'datum avsnitt'. */
const rader = () => [...host.querySelectorAll('table.plan tbody tr')].map((r) => `${r.querySelectorAll('td')[2].textContent!.slice(5)} ${r.querySelector('.lekt-avsnitt')!.textContent}`);
const FORE = ['11-09 3.1 Omkrets och area · del 1', '11-10 3.1 Omkrets och area · del 2', '11-11 3.2 Cirkelns area · del 1', '11-13 3.2 Cirkelns area · del 2', '11-16 3.3 Volym', '11-17 Blandade uppgifter'];
const status = () => [...host.querySelectorAll('p.status, [role="status"]')].map((x) => x.textContent).join(' | ');



const tangent = async (bokstav: string, mal: Element = document.body, extra: KeyboardEventInit = {}) => { await act(async () => { mal.dispatchEvent(new KeyboardEvent('keydown', { key: bokstav, ctrlKey: true, bubbles: true, cancelable: true, ...extra })); }); };
const flik = (text: string) => [...host.querySelectorAll('button.flik')].find((b) => b.textContent!.includes(text)) as HTMLButtonElement;
/** Planeringen som den är sparad: 'datum avsnitt dN'. */
const planen = () => (amnesPlanFor(lasStruktur(), 'ma', IDAG, false)?.a ?? []).filter((r) => r.datum !== null).map((r) => `${r.datum!.slice(5)} ${r.lektion.avsnitt} d${r.lektion.del}`);
const PLAN = ['11-09 3.1 Omkrets och area d1', '11-10 3.1 Omkrets och area d2', '11-11 3.2 Cirkelns area d1', '11-13 3.2 Cirkelns area d2', '11-16 3.3 Volym d1', '11-17 Blandade uppgifter d1'];
const ruta = () => document.querySelector('.antal-lekt-ruta');
const valjAntal = async (n: number) => { await tryck(ruta()!.querySelector(`button[aria-label="${n} ${n === 1 ? 'lektion' : 'lektioner'}"]`)); };
const banner = () => q('.urklipp');

describe('Del 268 · ✏ ändrar antal lektioner på ett avsnitt — före och efter att lektionerna har varit', () => {
  it('Vägen till provet: knappen sitter bredvid ”Gjord 2/2”, och ett kommande avsnitt ändras direkt', async () => {
    starta();
    const boxar = [...host.querySelectorAll('.v3-vagbox-ram')];
    expect(boxar.map((b) => `${b.querySelector('.v3-vagbox b')!.textContent!.trim()} · ${b.querySelector('.v3-status')!.textContent} · ${b.querySelector('.antal-lekt button')?.getAttribute('aria-label') ?? '–'}`)).toEqual([
      '📖 3.1 Omkrets och area · Gjord · 2/2 · Ändra antal lektioner på 3.1 Omkrets och area',
      '📖 3.2 Cirkelns area · Pågår · 1/2 · Ändra antal lektioner på 3.2 Cirkelns area',
      '📖 3.3 Volym · Kommande · Ändra antal lektioner på 3.3 Volym',
      '🔀 Blandade uppgifter · Kommande · Ändra antal lektioner på Blandade uppgifter',
    ]);
    const penna = boxar[2].querySelector('.antal-lekt button') as HTMLButtonElement;
    expect(penna.title).toBe('Ändra hur många lektioner 3.3 Volym har — nu 1 lektion. Går att göra både före och efter att lektionerna har varit.');
    expect(ruta()).toBeNull();
    await tryck(penna);
    expect(ruta()!.getAttribute('aria-label')).toBe('Antal lektioner på 3.3 Volym');
    expect([...ruta()!.querySelectorAll('.antal-lekt-val button')].map((b) => `${b.textContent}${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}`)).toEqual(['1*', '2', '3', '4', '5', '6', '7', '8']);
    expect(ruta()!.querySelector('button[aria-label="3 lektioner"]')!.getAttribute('title')).toBe('Ändra till 3 lektioner: 2 nya lektioner läggs direkt efter avsnittets sista lektion, och lektionerna efter flyttas senare');
    const fraga = vi.spyOn(window, 'confirm');
    await valjAntal(3);
    expect(fraga).not.toHaveBeenCalled();
    expect(ruta()).toBeNull();
    expect(planen()).toEqual([...PLAN.slice(0, 5), '11-17 3.3 Volym d2', '11-18 3.3 Volym d3', '11-20 Blandade uppgifter d1']);
    expect(status()).toContain('3.3 Volym: 1 → 3 lektioner. Lektionerna efter är flyttade senare. Ångra med ↩ eller Ctrl+Z.');
    expect(host.querySelectorAll('.v3-vagbox-ram')[2].querySelector('.v3-status')!.textContent).toBe('Kommande · 0/3');
  });

  it('ett avsnitt som är gjort: appen frågar först, och sedan hamnar de kommande lektionerna rätt', async () => {
    starta();
    const penna = () => host.querySelectorAll('.v3-vagbox-ram')[0].querySelector('.antal-lekt button') as HTMLButtonElement;
    expect(penna().title).toContain('nu 2 lektioner, 2 har varit');
    const fraga = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await tryck(penna()); await valjAntal(3);
    expect(fraga.mock.calls[0][0]).toBe('Ändra 3.1 Omkrets och area från 2 till 3 lektioner?\n\n⚠ Det berör lektioner som har varit. De nya lektionerna läggs direkt efter avsnittets sista lektion, på pass som har varit, och lektionerna efter flyttas senare.\n\nGör det när planeringen ska visa vad som faktiskt hände — då hamnar de kommande lektionerna rätt. Du kan ångra med ↩ eller Ctrl+Z.');
    expect(planen()).toEqual(PLAN);          // nej = inget ändras
    fraga.mockReturnValue(true);
    await tryck(penna()); await valjAntal(3);
    expect(planen()).toEqual(['11-09 3.1 Omkrets och area d1', '11-10 3.1 Omkrets och area d2', '11-11 3.1 Omkrets och area d3', '11-13 3.2 Cirkelns area d1', '11-16 3.2 Cirkelns area d2', '11-17 3.3 Volym d1', '11-18 Blandade uppgifter d1']);
    // … och färre: avsnittet tog bara en lektion
    await tryck(penna()); await valjAntal(1);
    expect(fraga.mock.calls[2][0]).toContain('Avsnittets 2 sista lektioner tas bort fast de har varit, med sina lektionskort, och lektionerna efter flyttas tidigare.');
    expect(planen()).toEqual(['11-09 3.1 Omkrets och area d1', '11-10 3.2 Cirkelns area d1', '11-11 3.2 Cirkelns area d2', '11-13 3.3 Volym d1', '11-16 Blandade uppgifter d1']);
  });

  it('Lektionsplan: samma knapp i kolumnen Lekt. på varje rad — i läget ”Redigera lektioner som har varit” utan fråga', async () => {
    starta();
    const knappar = () => [...host.querySelectorAll('table.plan tbody tr')].map((r) => r.querySelector('.antal-lekt button')?.textContent ?? '–');
    expect(knappar()).toEqual(['2 ✏', '2 ✏', '2 ✏', '2 ✏', '1 ✏', '1 ✏']);
    const fraga = vi.spyOn(window, 'confirm');
    await tryck(knapp('Redigera lektioner som har varit'));
    await tryck(host.querySelectorAll('table.plan tbody tr')[1].querySelector('.antal-lekt button'));
    await valjAntal(3);
    expect(fraga).not.toHaveBeenCalled();
    expect(knappar()).toEqual(['3 ✏', '3 ✏', '3 ✏', '2 ✏', '2 ✏', '1 ✏', '1 ✏']);
    expect(planen().slice(0, 4)).toEqual(['11-09 3.1 Omkrets och area d1', '11-10 3.1 Omkrets och area d2', '11-11 3.1 Omkrets och area d3', '11-13 3.2 Cirkelns area d1']);
    // Esc och ett klick utanför stänger rutan utan att ändra något
    await tryck(host.querySelectorAll('table.plan tbody tr')[0].querySelector('.antal-lekt button'));
    expect(ruta()).not.toBeNull();
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(ruta()).toBeNull();
  });

  it('Kortrad: N ✏ på kortet ändrar antalet', async () => {
    starta();
    await tryck(flik('Kortrad'));
    const kort = () => [...host.querySelectorAll('.kortrad-kort')];
    expect(kort().map((k) => k.querySelector('.antal-lekt button')?.textContent ?? '–')).toEqual(['2 ✏', '2 ✏', '2 ✏', '2 ✏', '1 ✏', '1 ✏']);
    await tryck(kort()[5].querySelector('.antal-lekt button'));
    await valjAntal(2);
    expect(planen().slice(5)).toEqual(['11-17 Blandade uppgifter d1', '11-18 Blandade uppgifter d2']);
    expect(kort()).toHaveLength(7);
  });

  it('Planeringstavlan: antalet ändras i utkastet, lektionerna före startdatum räknas med, och ↩ Ångra i utkastet eller Ctrl+Z tar tillbaka', async () => {
    starta();
    await tryck(flik('Planeringstavla'));
    const kort = () => [...host.querySelectorAll('.pt-kort')].slice(0, 5).map((k) => `${k.querySelector('.pt-rubrik')!.textContent} [${k.querySelector('.antal-lekt button')?.textContent ?? '–'}]`);
    expect(kort().slice(0, 3)).toEqual(['3.2 Cirkelns area [2✏]', '3.3 Volym [1✏]', 'Blandade uppgifter [1✏]']);          // 3.2 del 1 ligger före startdatum men räknas
    const angra = () => q('button[aria-label="Ångra i utkastet"]') as HTMLButtonElement;
    expect(angra().disabled).toBe(true);
    await tryck(host.querySelector('.pt-kort .antal-lekt button'));
    await valjAntal(3);
    expect(kort().slice(0, 3)).toEqual(['3.2 Cirkelns area [3✏]', '⧉ 3.2 Cirkelns area · del 3 [3✏]', '3.3 Volym [1✏]']);
    expect(planen()).toEqual(PLAN);          // planeringen ändras först när utkastet läggs in
    expect(angra().disabled).toBe(false);
    await tryck(angra());
    expect(kort().slice(0, 2)).toEqual(['3.2 Cirkelns area [2✏]', '3.3 Volym [1✏]']);
    expect(angra().disabled).toBe(true);
    // Ctrl+Z ångrar i utkastet så länge det finns steg där
    await tryck(host.querySelectorAll('.pt-kort')[1].querySelector('.antal-lekt button'));
    await valjAntal(2);
    expect(kort().slice(1, 3)).toEqual(['3.3 Volym [2✏]', '⧉ 3.3 Volym · del 2 [2✏]']);
    await tangent('z');
    expect(kort().slice(1, 3)).toEqual(['3.3 Volym [1✏]', 'Blandade uppgifter [1✏]']);
  });
});

describe('Del 268 · Ångra med knappen ↩ eller Ctrl+Z, gör om med Ctrl+Y', () => {
  it('Ctrl+Z tar tillbaka den senaste ändringen och Ctrl+Y gör om den — men inte när läraren skriver i ett fält', async () => {
    starta();
    expect(q('button[aria-label="Ångra"]')!.textContent).toBe('↩ Ångra');
    expect(q('button[aria-label="Ångra"]')!.getAttribute('title')).toBe('Ångra den senaste ändringen — upp till 20 steg bakåt. Kortkommando: Ctrl+Z');
    expect(q('button[aria-label="Gör om"]')!.getAttribute('title')).toBe('Gör om det du nyss ångrade. Kortkommando: Ctrl+Y');
    await tryck(host.querySelectorAll('.v3-vagbox-ram')[2].querySelector('.antal-lekt button'));
    await valjAntal(2);
    const andrad = planen();
    expect(andrad).toHaveLength(7);
    const falt = document.createElement('input'); host.appendChild(falt);
    await tangent('z', falt);
    expect(planen()).toEqual(andrad);          // i ett fält är Ctrl+Z fältets eget
    await tangent('z');
    expect(planen()).toEqual(PLAN);
    expect(status()).toContain('↩ Ångrat. Gör om med ↪ eller Ctrl+Y.');
    await tangent('y');
    expect(planen()).toEqual(andrad);
    expect(status()).toContain('↪ Gjort om.');
    await tryck(q('button[aria-label="Ångra"]'));
    expect(planen()).toEqual(PLAN);
    await tangent('z', document.body, { shiftKey: true });          // Ctrl+Skift+Z gör också om
    expect(planen()).toEqual(andrad);
    await tryck(q('button[aria-label="Gör om"]'));
    expect(status()).toContain('Inget att göra om.');
  });
});

describe('Del 268 · Kopiera, klipp ut och klistra in delar av planeringen', () => {
  it('✂ klipper ut en lektion: den försvinner och ligger i urklippet; 📥 lägger den på nya platsen med samma del, och urklippet töms', async () => {
    starta();
    await tryck(q('button[aria-label="Klipp ut lektion 5"]'));          // 3.3 Volym, mån 16/11
    expect(planen()).toEqual([...PLAN.slice(0, 4), '11-16 Blandade uppgifter d1']);
    expect(banner()!.getAttribute('aria-label')).toBe('Urklippta lektioner');
    expect(banner()!.textContent).toContain('✂ Urklippt: 3.3 Volym · del 1.');
    expect(banner()!.textContent).toContain('eller markera raden och tryck Ctrl+V — lektionen flyttas dit.');
    expect(status()).toContain('✂ 3.3 Volym · del 1 urklippt — 1 lektion flyttade tidigare. Klistra in med 📥 eller Ctrl+V där den ska ligga.');
    await tryck(q('button[aria-label="Klistra in efter lektion 5"]'));          // efter Blandade uppgifter
    expect(planen()).toEqual([...PLAN.slice(0, 4), '11-16 Blandade uppgifter d1', '11-17 3.3 Volym d1']);
    expect(banner()).toBeNull();          // en urklippt lektion klistras in en gång
    expect(status()).toContain('📥 3.3 Volym · del 1 inlagd tis 17/11 — 0 lektioner flyttade senare.');
  });

  it('Ctrl+X på den markerade raden, Ctrl+V efter en annan — och en lektion som har varit klipps ut först efter en fråga', async () => {
    starta();
    const rad = (n: number) => [...host.querySelectorAll('table.plan tbody tr')][n - 1].querySelector('td.lekt-nr');
    await tryck(rad(4));          // 3.2 del 2, fre 13/11 (kommande)
    await tangent('x');
    expect(planen()).toEqual([...PLAN.slice(0, 3), '11-13 3.3 Volym d1', '11-16 Blandade uppgifter d1']);
    await tryck(rad(5));
    await tangent('v');
    expect(planen()).toEqual([...PLAN.slice(0, 3), '11-13 3.3 Volym d1', '11-16 Blandade uppgifter d1', '11-17 3.2 Cirkelns area d2']);
    // En lektion som har varit
    const fraga = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await tryck(q('button[aria-label="Klipp ut lektion 2"]'));
    expect(fraga.mock.calls[0][0]).toContain('Klippa ut lektionen?');
    expect(fraga.mock.calls[0][0]).toContain('⚠ Det berör lektioner som har varit');
    expect(planen()).toHaveLength(6);
    expect(banner()).toBeNull();
  });

  it('☑ Välj flera: kopiera flera lektioner på en gång och klistra in dem i följd', async () => {
    starta();
    await tryck(knapp('☑ Välj flera'));
    const rader2 = () => [...host.querySelectorAll('table.plan tbody tr')];
    await tryck(rader2()[4].querySelector('td.lekt-nr')); await tryck(rader2()[5].querySelector('td.lekt-nr'));
    expect(knapp('📋 Kopiera 2')!.getAttribute('title')).toContain('Kopiera de valda lektionerna till urklippet (Ctrl+C)');
    expect(knapp('✂ Klipp ut 2')).toBeDefined();
    await tryck(knapp('📋 Kopiera 2'));
    expect(banner()!.textContent).toContain('📋 Kopierade: 2 lektioner (3.3 Volym · del 1, Blandade uppgifter · del 1).');
    expect(banner()!.textContent).toContain('de blir nästa delar av sina avsnitt');
    expect([...host.querySelectorAll('table.plan tr.kopierad')]).toHaveLength(2);
    await tryck(q('button[aria-label="Klistra in efter lektion 6"]'));
    expect(planen().slice(4)).toEqual(['11-16 3.3 Volym d1', '11-17 Blandade uppgifter d1', '11-18 3.3 Volym d2', '11-20 Blandade uppgifter d2']);
    expect(status()).toContain('📥 2 lektioner inlagda från ons 18/11 — 0 lektioner flyttade senare. Klistra in igen för en del till.');
    // Ctrl+X i läget gäller de ikryssade raderna
    await tryck(knapp('☑ Välj flera'));
    await tryck(rader2()[6].querySelector('td.lekt-nr')); await tryck(rader2()[7].querySelector('td.lekt-nr'));
    await tangent('x');
    expect(planen()).toHaveLength(6);
    expect(banner()!.textContent).toContain('✂ Urklippt: 2 lektioner');
  });

  it('Kortrad: 📋, ✂ och 📥 på korten, och Ctrl+C / Ctrl+V på kortet som har fokus — samma urklipp som i Lektionsplan', async () => {
    starta();
    await tryck(flik('Kortrad'));
    const kort = () => [...host.querySelectorAll('.kortrad-kort')];
    expect(q('button[aria-label="Klistra in efter lektion 5"]')).toBeNull();
    await tangent('c', kort()[4]);          // 3.3 Volym
    expect(banner()!.textContent).toContain('📋 Kopierad: 3.3 Volym · del 1.');
    expect(kort()[4].classList.contains('kopierad')).toBe(true);
    await tangent('v', kort()[5]);          // efter Blandade uppgifter
    expect(planen().slice(4)).toEqual(['11-16 3.3 Volym d1', '11-17 Blandade uppgifter d1', '11-18 3.3 Volym d2']);
    await tryck(q('button[aria-label="Klipp ut lektion 6"]'));
    expect(planen().slice(4)).toEqual(['11-16 3.3 Volym d1', '11-17 3.3 Volym d2']);
    await tryck(q('button[aria-label="Klistra in efter lektion 5"]'));
    expect(planen().slice(4)).toEqual(['11-16 3.3 Volym d1', '11-17 Blandade uppgifter d1', '11-18 3.3 Volym d2']);
    // Urklippet syns också i Lektionsplan
    await tryck(q('button[aria-label="Kopiera lektion 1"]'));
    await tryck(flik('Lektionsplan'));
    expect(banner()!.textContent).toContain('📋 Kopierad: 3.1 Omkrets och area · del 1.');
  });
});

describe('Del 268 · Tydliga hjälptexter', () => {
  it('hjälptexten visas i en stor ruta när pekaren hålls över en knapp, och texten läggs tillbaka efteråt', async () => {
    vi.useFakeTimers();
    act(() => rot!.render(<div><Hjalptext /><button title="Ångra den senaste ändringen">↩</button><p title="en vanlig förklaring">text</p></div>));
    const k = host.querySelector('button')!;
    const bubbla = () => document.querySelector('.hjalptext') as HTMLElement;
    expect(bubbla().hidden).toBe(true);
    act(() => { k.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); });
    expect(k.hasAttribute('title')).toBe(false);          // webbläsarens lilla ruta ska inte visas samtidigt
    expect(k.getAttribute('data-hjalp')).toBe('Ångra den senaste ändringen');
    act(() => { vi.advanceTimersByTime(300); });
    expect(bubbla().hidden).toBe(false);
    expect(bubbla().textContent).toBe('Ångra den senaste ändringen');
    expect(bubbla().getAttribute('role')).toBe('tooltip');
    act(() => { k.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })); });
    expect(bubbla().hidden).toBe(true);
    expect(k.getAttribute('title')).toBe('Ångra den senaste ändringen');
    expect(k.hasAttribute('data-hjalp')).toBe(false);
    // Ytor som inte är knappar behåller webbläsarens vanliga förklaring
    act(() => { host.querySelector('p')!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); vi.advanceTimersByTime(300); });
    expect(bubbla().hidden).toBe(true);
    expect(host.querySelector('p')!.getAttribute('title')).toBe('en vanlig förklaring');
    // Ett klick stänger rutan
    act(() => { k.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); vi.advanceTimersByTime(300); });
    expect(bubbla().hidden).toBe(false);
    act(() => { k.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); });
    expect(bubbla().hidden).toBe(true);
    act(() => rot!.unmount()); rot = null;
    expect(document.querySelector('.hjalptext')).toBeNull();
  });

  it('varje knapp, lista och utfällbar rubrik i planeringsvyerna har en hjälptext', async () => {
    starta();
    const utan: string[] = [];
    const samla = (vy: string) => {
      for (const b of host.querySelectorAll('button, select, summary')) {
        if ((b.getAttribute('title') ?? '').trim() !== '' || b.closest('[title]') !== null) continue;
        utan.push(`${vy}: ${(b.getAttribute('aria-label') ?? b.textContent ?? '').trim().slice(0, 50)}`);
      }
    };
    samla('Lektionsplan');
    for (const f of ['Kortrad', 'Planeringstavla', 'Detaljplanering', 'Uppgifter', 'Begrepp', 'Filmer', 'Diagnoser', 'Grupper', 'BAM', 'Schema']) { await tryck(flik(f)); samla(f); }
    expect(utan).toEqual([]);
  });
});
