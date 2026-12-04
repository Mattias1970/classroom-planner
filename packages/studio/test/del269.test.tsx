// @vitest-environment jsdom
/**
 * Del 269 · Under Vägen till provet: 📤 Använd kapitlet i andra klasser. Kapitlets planering (lektioner, delar,
 * egna moment, lektionskort) läggs in i klasserna med samma ämne och bok, på deras egna pass, i ett steg som går att ångra.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  amnesPlanFor, bokFromImport, hamtaLektionsplan, laggTillAmne, laggTillKlass, laggTillLektionPa, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare,
  sattAntalPaAvsnitt, sattLektionsplan, sparaBok, tomStruktur, type Struktur,
} from '@planner/kernel';
import { App } from '../src/App';
import { lasStruktur } from '../src/store';
import { nollstallUrklipp } from '../src/urklipp';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '2': { name: 'Samband', col: '#b23a48' }, '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: {
    '2': [{ id: 1, type: 'regular', avsnitt: '2.1 Procent', del: 1 }, { id: 2, type: 'regular', avsnitt: '2.2 Ränta', del: 1 }],
    '3': [{ id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1 }, { id: 2, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 2 }, { id: 3, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1 }],
  },
}));
const IDAG = '2026-11-09';
const rader = (s: Struktur, amne: string) => (amnesPlanFor(s, amne, IDAG, false)?.a ?? []).filter((r) => r.datum !== null);
const plan = (s: Struktur, amne: string) => rader(s, amne).map((r) => `${r.datum!.slice(5)} ${r.lektion.avsnitt}${r.lektion.del > 1 ? ` d${r.lektion.del}` : ''}`);
const nyckel = (s: Struktur, amne: string, avsnitt: string) => rader(s, amne).find((r) => r.lektion.avsnitt === avsnitt)!.nyckel!;

/** 8A (mån–tis–ons–fre), 8B (tis, tors) och 8C (mån, fre) läser samma bok. 8A har planerat kapitel 3: tre lektioner på 3.1, ett eget moment och ett lektionskort. */
function bygg(): Struktur {
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-09', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  const scheman: Record<string, Array<{ dag: number; start: string; slut: string }>> = {
    a: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 2, start: '10:15', slut: '11:15' }, { dag: 3, start: '08:25', slut: '09:15' }, { dag: 5, start: '12:50', slut: '13:40' }],
    b: [{ dag: 2, start: '08:20', slut: '09:20' }, { dag: 4, start: '13:00', slut: '14:00' }],
    c: [{ dag: 1, start: '09:00', slut: '10:00' }, { dag: 5, start: '09:00', slut: '10:00' }],
  };
  for (const [klass, amne] of [['8A', 'a'], ['8B', 'b'], ['8C', 'c']] as const) {
    s = laggTillKlass(s, { id: klass, tjanstId: 'tj', namn: klass });
    s = laggTillAmne(s, { id: amne, klassId: klass, namn: 'Matematik', bokId: 'ma', schema: scheman[amne] });
    s = registreraPlanering(s, { id: `p-${amne}`, amneId: amne, bokId: 'ma', skapad: '2026-11-01' });
  }
  s = sattAntalPaAvsnitt(s, 'a', nyckel(s, 'a', '3.1 Omkrets och area'), 3, IDAG).s;
  s = laggTillLektionPa(s, 'a', nyckel(s, 'a', '3.2 Cirkelns area'), { rubrik: 'Genomgång av diagnosen', typ: 'lektion' }, IDAG).s;
  const i = (amnesPlanFor(s, 'a', IDAG, false)?.a ?? []).findIndex((r) => r.lektion.avsnitt === '3.2 Cirkelns area');
  return sattLektionsplan(s, { id: 'lp-a', amneId: 'a', lektionsIndex: i, genomgang: 'Area = π · r²', filmer: ['https://film.example/cirkel'] });
}

let rot: ReturnType<typeof createRoot> | null = null;
let host: HTMLElement;
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); nollstallUrklipp(); resetIdRaknare(); document.body.innerHTML = ''; Element.prototype.scrollIntoView = () => {}; host = document.createElement('div'); document.body.appendChild(host); rot = createRoot(host); });
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); vi.restoreAllMocks(); });

const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const valj = async (el: Element | null, v: string) => { await act(async () => { (el as HTMLSelectElement).value = v; el!.dispatchEvent(new Event('change', { bubbles: true })); }); };
const knapp = (txt: string, i: Element = host) => [...i.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement | undefined;
const q = (sel: string) => host.querySelector(sel);

describe('Del 269 · 📤 Använd kapitlet i andra klasser', () => {
  async function oppna(): Promise<Struktur> {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${IDAG}T07:00:00Z`));
    const s = bygg();
    localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(s));
    localStorage.setItem('cp3.vy', JSON.stringify({ typ: 'amne', amneNamn: 'Matematik' }));
    act(() => { rot!.render(<App />); });
    await valj(q('select[aria-label="Kapitel på vägen"]'), '3');
    await tryck(knapp('Använd kapitlet i andra klasser'));
    return s;
  }
  const panel = () => q('[aria-label="Använd kapitel 3 i andra klasser"]')!;
  // Del 273 · raden om klassens grupper står under varje klass — här läses klassens egen rad
  const lista = () => [...panel().querySelectorAll('li')].map((li) => `${li.querySelector('label')!.textContent}${li.querySelector('label + span')!.textContent}`.replace(/\s+/g, ' ').trim());

  it('panelen visar vad som händer i varje klass innan något ändras', async () => {
    const s = await oppna();
    expect(panel().querySelector('b')!.textContent).toBe('Kapitel 3 Geometri från 8A → andra klasser');
    expect(lista()).toEqual([
      '8B — 5 lektioner tis 17/11 – tis 1/12 · 2 nya · 1 lektionskort följer med',
      '8C — 5 lektioner mån 16/11 – mån 30/11 · 2 nya · 1 lektionskort följer med',
    ]);
    expect(knapp('Lägg in i 2 klasser')!.disabled).toBe(false);
    expect(panel().textContent).toContain('Varje klass får lektionerna på sina egna pass');
    expect(plan(lasStruktur(), 'b')).toEqual(plan(s, 'b'));          // förhandsvisningen sparar ingenting
  });

  it('kapitlet läggs in i de ikryssade klasserna på deras egna pass, med lektionskortet — och Ctrl+Z tar tillbaka allt i ett steg', async () => {
    const s = await oppna();
    await tryck(q('input[aria-label="Lägg in i 8C"]'));          // 8C lämnas som den är
    expect(knapp('Lägg in i 8B')).toBeDefined();
    const fraga = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await tryck(knapp('Lägg in i 8B'));
    expect(fraga.mock.calls[0][0]).toBe([
      'Lägga in 8A:s planering av kapitel 3 Geometri i 8B?', '',
      '• 8B: 5 lektioner tis 17/11 – tis 1/12 · 2 nya · 1 lektionskort följer med', '',
      'Lektionerna läggs på varje klass egna pass. Lektioner som har varit ändras inte. Du kan ångra med ↩ eller Ctrl+Z.',
    ].join('\n'));
    expect(plan(lasStruktur(), 'b')).toEqual(plan(s, 'b'));          // nej = inget ändras
    fraga.mockReturnValue(true);
    await tryck(knapp('Lägg in i 8B'));
    const ny = lasStruktur();
    expect(plan(ny, 'b')).toEqual(['11-10 2.1 Procent', '11-12 2.2 Ränta', '11-17 3.1 Omkrets och area', '11-19 3.1 Omkrets och area d2', '11-24 3.1 Omkrets och area d3', '11-26 Genomgång av diagnosen', '12-01 3.2 Cirkelns area']);
    const i = (amnesPlanFor(ny, 'b', IDAG, false)?.a ?? []).findIndex((r) => r.lektion.avsnitt === '3.2 Cirkelns area');
    expect(hamtaLektionsplan(ny, 'b', i)).toMatchObject({ genomgang: 'Area = π · r²', filmer: ['https://film.example/cirkel'] });
    expect(plan(ny, 'c')).toEqual(plan(s, 'c'));
    expect(plan(ny, 'a')).toEqual(plan(s, 'a'));
    expect([...host.querySelectorAll('p.status')].map((x) => x.textContent).join(' ')).toContain('Kapitel 3 Geometri från 8A är inlagt i 8B — på klassernas egna pass.');
    expect(q('[aria-label="Använd kapitel 3 i andra klasser"]')).toBeNull();
    await act(async () => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true })); });
    expect(plan(lasStruktur(), 'b')).toEqual(plan(s, 'b'));
  });

  it('en klass som redan har samma planering går inte att kryssa i', async () => {
    await oppna();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await tryck(knapp('Lägg in i 2 klasser'));
    await tryck(knapp('Använd kapitlet i andra klasser'));
    expect(lista()).toEqual(['8B — har redan samma planering av kapitlet', '8C — har redan samma planering av kapitlet']);
    expect((q('input[aria-label="Lägg in i 8B"]') as HTMLInputElement).disabled).toBe(true);
    expect(knapp('Lägg in i 0 klasser')!.disabled).toBe(true);
  });
});
