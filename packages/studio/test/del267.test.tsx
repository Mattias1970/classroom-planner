// @vitest-environment jsdom
/**
 * Del 267 · Lektionsplan: 📋 kopierar en lektion, 📥 Klistra in lägger kopian efter en rad som nästa del av avsnittet
 * (del 3, del 4 …) med lektionskortet. Ctrl+C / Ctrl+V fungerar på den markerade raden.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lektionsplanMedVerktyg } from './lektionsplan';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { bokFromImport, hamtaLektionsplan, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, sattLektionsplan, sparaBok, tomStruktur, type Struktur } from '@planner/kernel';
import { App } from '../src/App';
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


const tangent = async (bokstav: string, mal: Element = document.body) => { await act(async () => { mal.dispatchEvent(new KeyboardEvent('keydown', { key: bokstav, ctrlKey: true, bubbles: true, cancelable: true })); }); };
const banner = () => q('[aria-label="Kopierad lektion"]');
const klistraKnappar = () => [...host.querySelectorAll('button[aria-label^="Klistra in efter lektion"]')];

describe('Del 267 · Kopiera en lektion och klistra in den som en ny del', () => {
  it('📋 kopierar: raden markeras, det står vad som är kopierat och vilken del kopian blir, och varje rad får 📥 Klistra in', async () => {
    starta();
    expect(rader()).toEqual(FORE);          // avsnitt på flera lektioner visar vilken del raden är
    expect(banner()).toBeNull();
    expect(klistraKnappar()).toHaveLength(0);
    await tryck(q('button[aria-label="Kopiera lektion 2"]'));
    expect(banner()!.textContent).toContain('Kopierad: 3.1 Omkrets och area · del 2 med lektionskortet.');
    expect(banner()!.textContent).toContain('Klicka 📥 Klistra in på raden som den ska ligga efter, eller markera raden och tryck Ctrl+V — den blir del 3. Lektionerna efter flyttas ett pass senare.');
    expect([...host.querySelectorAll('table.plan tr.kopierad')].map((r) => r.querySelector('.lekt-nr')!.textContent)).toEqual(['2']);
    expect(klistraKnappar()).toHaveLength(6);
    expect(rader()).toEqual(FORE);          // att kopiera ändrar ingenting
  });

  it('📥 Klistra in: kopian läggs efter raden som del 3 med lektionskortet, resten flyttas ett pass senare — och en gång till ger del 4', async () => {
    starta();
    const fraga = vi.spyOn(window, 'confirm');
    await tryck(q('button[aria-label="Kopiera lektion 2"]'));
    await tryck(q('button[aria-label="Klistra in efter lektion 5"]'));
    expect(fraga).not.toHaveBeenCalled();
    expect(rader()).toEqual([...FORE.slice(0, 5), '11-17 3.1 Omkrets och area · del 3', '11-18 Blandade uppgifter']);
    expect(status()).toContain('📥 3.1 Omkrets och area · del 3 inlagd tis 17/11 med lektionskortet — 1 lektion flyttade senare. Klistra in igen för en del till.');
    expect(hamtaLektionsplan(lasStruktur(), 'ma', 5)?.sammanfattning).toBe('Sammansatta figurer');
    expect(hamtaLektionsplan(lasStruktur(), 'ma', 1)?.sammanfattning).toBe('Sammansatta figurer');          // förlagan är orörd
    // Urklippet ligger kvar: nästa kopia blir del 4
    expect(banner()!.textContent).toContain('den blir del 4');
    await tryck(q('button[aria-label="Klistra in efter lektion 6"]'));
    expect(rader().slice(5)).toEqual(['11-17 3.1 Omkrets och area · del 3', '11-18 3.1 Omkrets och area · del 4', '11-20 Blandade uppgifter']);
    // ↩ tar bort den senaste kopian; ✕ tömmer urklippet
    await tryck(q('button[aria-label="Ångra"]'));
    expect(rader().slice(5)).toEqual(['11-17 3.1 Omkrets och area · del 3', '11-18 Blandade uppgifter']);
    await tryck(knapp('Klar med kopian'));
    expect(banner()).toBeNull();
    expect(klistraKnappar()).toHaveLength(0);
    expect(lasUrklipp()).toBeNull();
  });

  it('⧉ Gör en del till: ett val i radens meny lägger kopian direkt efter lektionen', async () => {
    starta();
    await valj(q('select[aria-label="Åtgärd lektion 5"]'), 'nydel');
    expect(rader().slice(4)).toEqual(['11-16 3.3 Volym · del 1', '11-17 3.3 Volym · del 2', '11-18 Blandade uppgifter']);
    expect(status()).toContain('📥 3.3 Volym · del 2 inlagd tis 17/11 — 1 lektion flyttade senare.');
    expect(banner()).toBeNull();          // urklippet används inte för det
  });

  it('Ctrl+C och Ctrl+V på den markerade raden — men inte när läraren skriver i ett fält', async () => {
    starta();
    const rad = (n: number) => [...host.querySelectorAll('table.plan tbody tr')][n - 1].querySelector('td.lekt-nr');
    await tangent('c');
    expect(banner()).toBeNull();          // ingen rad är markerad
    await tryck(rad(5));
    await tangent('c');
    expect(banner()!.textContent).toContain('Kopierad: 3.3 Volym');
    await tryck(rad(5)); await tryck(rad(6));          // markera Blandade uppgifter i stället
    const falt = document.createElement('input'); host.appendChild(falt);
    await tangent('v', falt);
    expect(rader()).toEqual(FORE);          // Ctrl+V i ett textfält klistrar in text, inte lektioner
    await tangent('v');
    expect(rader().slice(4)).toEqual(['11-16 3.3 Volym · del 1', '11-17 Blandade uppgifter', '11-18 3.3 Volym · del 2']);
  });

  it('klistra in där passet efter har varit: appen frågar — utom när läraren redigerar lektioner som har varit', async () => {
    starta();
    const fraga = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await tryck(q('button[aria-label="Kopiera lektion 1"]'));
    await tryck(q('button[aria-label="Klistra in efter lektion 1"]'));
    expect(fraga.mock.calls[0][0]).toContain('Klistra in ”3.1 Omkrets och area · del 1” efter 3.1 Omkrets och area (mån 9/11)?');
    expect(fraga.mock.calls[0][0]).toContain('⚠ Passet efter har varit');
    expect(rader()).toEqual(FORE);
    fraga.mockClear();
    await tryck(knapp('Redigera lektioner som har varit'));
    await tryck(q('button[aria-label="Klistra in efter lektion 1"]'));
    expect(fraga).not.toHaveBeenCalled();
    expect(rader().slice(0, 4)).toEqual(['11-09 3.1 Omkrets och area · del 1', '11-10 3.1 Omkrets och area · del 3', '11-11 3.1 Omkrets och area · del 2', '11-13 3.2 Cirkelns area · del 1']);
  });

  it('urklippet ligger kvar när fliken öppnas igen', async () => {
    starta();
    await tryck(q('button[aria-label="Kopiera lektion 4"]'));
    expect(lasUrklipp()).toMatchObject({ amneId: 'ma', klippt: false, kopior: [{ rubrik: '3.2 Cirkelns area', del: 2, lektionId: 4 }] });
    act(() => rot!.unmount()); rot = createRoot(host);
    nollstallUrklipp();          // som när sidan laddas om: urklippet läses ur fliken igen
    act(() => { rot!.render(<App />); });
  lektionsplanMedVerktyg();
    expect(banner()!.textContent).toContain('Kopierad: 3.2 Cirkelns area · del 2.');
    expect(klistraKnappar()).toHaveLength(6);
  });
});
