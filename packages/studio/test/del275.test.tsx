// @vitest-environment jsdom
/**
 * Del 275 · Lektionskort som hamnat på fel lektion: ändringar som lägger om passen låter korten följa sina
 * lektioner, laborationens platshållarnamn låses inte längre fast på kortet, och lektionssidan säger till när
 * ett korts namn pekar på en annan lektion — med en knapp som rensar det.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  amnesPlanFor, bokFromImport, hamtaLektionsplan, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, sattLektionsplan, sparaBok, tomStruktur,
  uppdateraAmne, type Struktur,
} from '@planner/kernel';
import { App } from '../src/App';
import { PedagogiskPlaneringKnapp } from '../src/PedagogiskPlaneringKnapp';
import { korMedKort } from '../src/kortfolj';
import { lasStruktur, sparaStruktur } from '../src/store';

const KE = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ke', titel: 'Spektrum Kemi', förlag: 'Liber', ämne: 'Kemi', årskurs: 8, kapitelMeta: { '7': { name: 'Organisk kemi', col: '#7e22ce' } } },
  lektioner: { '7': Array.from({ length: 8 }, (_, i) => ({ id: i + 1, type: 'regular', avsnitt: `7.${i + 1} Avsnitt ${i + 1}`, del: 1 })) },
}));
const IDAG = '2026-11-30';
/** Kemi i halvklass: måndag 10:00 helklass (teori), torsdag halvklass (laboration). Plan: 7.1, Laboration 1, 7.2, Laboration 2, 7.3 … */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: IDAG, slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, KE);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'ke', klassId: 'b', namn: 'Kemi', bokId: 'ke', halvklass: true, laborationsstandard: true, planFrystTill: IDAG,
    schema: [{ dag: 1, start: '10:00', slut: '11:00' }, { dag: 4, start: '10:00', slut: '11:00' }], schemaB: [{ dag: 1, start: '10:00', slut: '11:00' }, { dag: 4, start: '08:00', slut: '09:00' }] });
  return registreraPlanering(s, { id: 'p', amneId: 'ke', bokId: 'ke', skapad: '2026-11-01' });
}
const radPa = (s: Struktur, id: string) => amnesPlanFor(s, 'ke', IDAG, false)!.a[s.lektionsplaner.find((p) => p.id === id)!.lektionsIndex].lektion.avsnitt;

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
beforeEach(() => { localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div); Element.prototype.scrollIntoView = () => {}; });
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); vi.restoreAllMocks(); });

const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
const skrivOchLamna = async (el: Element | null, v: string) => { await act(async () => { (el as HTMLElement).focus(); setter.call(el, v); el!.dispatchEvent(new Event('input', { bubbles: true })); }); await act(async () => { (el as HTMLElement).blur(); }); };
const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const knapp = (txt: string, i = div as Element) => [...i.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement;
const q = (sel: string) => div.querySelector(sel);

describe('Del 275 · ändringar som lägger om passen låter korten följa med', () => {
  it('schemat får ett nytt pass: laborationens kort ligger kvar på laborationen, och meddelandet säger att kortet följde med', () => {
    let s = sattLektionsplan(bygg(), { id: 'labb', amneId: 'ke', lektionsIndex: 3, labFraga: 'Hur framställs en ester?' });
    s = sattLektionsplan(s, { id: 'film', amneId: 'ke', lektionsIndex: 2, filmer: ['Kolväten|https://app.binogi.se/l/kolvaeten'] });
    sparaStruktur(s);
    expect([radPa(s, 'labb'), radPa(s, 'film')]).toEqual(['Laboration 2', '7.2 Avsnitt 2']);
    const medd: string[] = [];
    const kor = (fn: () => Struktur, m: string) => { sparaStruktur(fn()); medd.push(m); };
    korMedKort(kor, () => uppdateraAmne(lasStruktur(), 'ke', {
      schema: [{ dag: 1, start: '10:00', slut: '11:00' }, { dag: 4, start: '10:00', slut: '11:00' }, { dag: 5, start: '10:00', slut: '11:00' }],
      schemaB: [{ dag: 1, start: '10:00', slut: '11:00' }, { dag: 4, start: '08:00', slut: '09:00' }, { dag: 5, start: '10:00', slut: '11:00' }],
    }), 'Schema sparat.', IDAG);
    const efter = lasStruktur();
    expect([radPa(efter, 'labb'), radPa(efter, 'film')]).toEqual(['Laboration 2', '7.2 Avsnitt 2']);
    expect(medd).toEqual(['Schema sparat. 1 lektionskort följde med sina lektioner.']);
    // En ändring utan omläggning ger meddelandet som det är
    korMedKort(kor, () => lasStruktur(), 'Inget ändrat.', IDAG);
    expect(medd.at(-1)).toBe('Inget ändrat.');
    // Ett fel i ändringen visas som vanligt (kor får kasta det)
    expect(() => korMedKort((fn) => { fn(); }, () => { throw new Error('Passet krockar.'); }, 'x', IDAG)).toThrow('Passet krockar.');
  });
});

describe('Del 275 · laborationens namn i den pedagogiska planeringen', () => {
  it('bara frågeställningen ändras: platshållarnamnet ”Laboration 1” sparas inte på kortet', async () => {
    const sparaLabb = vi.fn();
    act(() => rot!.render(<PedagogiskPlaneringKnapp s={bygg()} amneId="ke" aktivtKapitel={7} sparaLabb={sparaLabb} />));
    await tryck(knapp('Pedagogisk planering'));
    const namn = [...div.querySelectorAll('input[aria-label^="Laborationens namn"]')] as HTMLInputElement[];
    expect(namn[0].value).toBe('Laboration 1');
    await skrivOchLamna(div.querySelectorAll('input[aria-label^="Frågeställning"]')[0], 'TBA');
    expect(sparaLabb.mock.calls).toEqual([[1, '', 'TBA']]);          // plats 1 i planen, inget namn, frågeställningen
    // Ändrar läraren namnet sparas det
    await skrivOchLamna(namn[0], 'Framställ en ester');
    expect(sparaLabb.mock.calls.at(-1)).toEqual([1, 'Framställ en ester', 'TBA']);
  });
});

describe('Del 275 · lektionssidan säger till när kortet hör till en annan lektion', () => {
  it('”Laboration 6” på en teorilektion: varning, och knappen tar bort namnet och frågeställningen men behåller filmen', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${IDAG}T06:00:00Z`));
    const s = sattLektionsplan(bygg(), { id: 'k', amneId: 'ke', lektionsIndex: 0, avsnittText: 'Laboration 6', labFraga: 'TBA', filmer: ['Fetter är estrar|https://app.binogi.se/l/fetter-aer-estrar'] });
    localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(s));
    localStorage.setItem('cp3.vy', JSON.stringify({ typ: 'amne', amneNamn: 'Kemi' }));
    act(() => { rot!.render(<App />); });
    await tryck([...div.querySelectorAll('button.flik')].find((b) => b.textContent!.includes('Detaljplanering')));
    const varning = q('[aria-label="Lektionskortet passar inte lektionen"]')!;
    expect(varning.textContent).toContain('Lektionskortet heter ”Laboration 6”, men planeringen har 7.1 Avsnitt 1 på det här passet. Kortets namn och laborationsuppgifter hör troligen till en annan lektion.');
    await tryck(knapp('Ta bort namnet och laborationsuppgifterna'));
    expect(hamtaLektionsplan(lasStruktur(), 'ke', 0)).toEqual({ id: 'k', amneId: 'ke', lektionsIndex: 0, filmer: ['Fetter är estrar|https://app.binogi.se/l/fetter-aer-estrar'] });
    expect(q('[aria-label="Lektionskortet passar inte lektionen"]')).toBeNull();
    expect((q('[aria-label="Lektionens namn"]') as HTMLInputElement).value).toBe('');
  });
});
