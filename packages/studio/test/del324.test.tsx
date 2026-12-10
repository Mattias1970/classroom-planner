// @vitest-environment jsdom
/**
 * Del 324 · Facit-menyn per kurs: knappen med antal, kapitlen med rader per delkapitel, uppladdning av pdf till
 * datarepot under appens filnamn, och att listan visar det nya facit direkt.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { bokFromImport } from '@planner/kernel';
import { sparaGitHubConfig } from '../src/github';
import { hamtaFacitLista, hamtaStartuppgiftsLista, laddaUppFacit, nollstallMaterial } from '../src/materialarkiv';
import { FacitMeny } from '../src/Facit';

const KE = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'spektrum-kemi', titel: 'Spektrum Kemi', förlag: 'Liber', ämne: 'Kemi', årskurs: 8, kapitelMeta: { '7': { name: 'Organisk kemi', col: '#2f5aa8' }, '10': { name: 'Kol och förbränning', col: '#a82f2f' } } },
  lektioner: {
    '7': [{ id: 1, type: 'regular', avsnitt: '7.4 Alkoholer', del: 1 }, { id: 2, type: 'regular', avsnitt: '7.5 Organiska syror', del: 1 }],
    '10': [{ id: 1, type: 'regular', avsnitt: '10.1 Kolets kretslopp', del: 1 }],
  },
}));
const TRAD = [
  'material/facit/spektrum-kemi/kap7/Kap 7 - Facit 7.4 Frågor.pdf',
  'material/startuppgifter/liber-matematik-y/kap2/Kap 2 - Start Lektion 2 - grön facit.pdf',
  'resultat/ak8/8B/x.xlsx',
];

let anrop: Array<{ url: string; metod: string }> = [];
function natet(): void {
  anrop = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    anrop.push({ url, metod: init?.method ?? 'GET' });
    if (url.includes('/git/trees/')) return new Response(JSON.stringify({ tree: TRAD.map((path) => ({ path, type: 'blob' })) }), { status: 200 });
    if (init?.method === 'PUT') return new Response('{}', { status: 201 });
    return new Response('{}', { status: 404 });
  }));
}
const pdf = (namn: string) => new File([new Uint8Array([37, 80, 68, 70])], namn, { type: 'application/pdf' });
const vanta = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
beforeEach(() => {
  localStorage.clear(); nollstallMaterial(); document.body.innerHTML = '';
  div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
  sparaGitHubConfig({ owner: 'o', repo: 'data', branch: 'main', path: 'struktur.json', token: 't' });
  natet();
});
afterEach(() => { act(() => rot?.unmount()); rot = null; vi.unstubAllGlobals(); });

describe('Del 324 · facit i datarepot', () => {
  it('listan tar bara med facit — startuppgifternas facit hör inte hit, och tvärtom', async () => {
    expect((await hamtaFacitLista()).map((f) => f.filnamn)).toEqual(['Kap 7 - Facit 7.4 Frågor.pdf']);
    expect((await hamtaStartuppgiftsLista()).map((f) => f.filnamn)).toEqual(['Kap 2 - Start Lektion 2 - grön facit.pdf']);
  });

  it('uppladdningen sparar pdf:en under appens namn, oavsett vad filen hette', async () => {
    const ny = await laddaUppFacit(pdf('skannat 2026-12-09.pdf'), 'spektrum-kemi', { kapitel: 7, typ: 'fragor', delkapitel: '7.5' });
    expect(ny.sokvag).toBe('material/facit/spektrum-kemi/kap7/Kap 7 - Facit 7.5 Frågor.pdf');
    const put = anrop.find((a) => a.metod === 'PUT')!;
    expect(decodeURIComponent(put.url)).toContain('material/facit/spektrum-kemi/kap7/Kap 7 - Facit 7.5 Frågor.pdf');
    await expect(laddaUppFacit(new File(['x'], 'facit.docx'), 'spektrum-kemi', { kapitel: 7, typ: 'fragor' })).rejects.toThrow('är inte en pdf');
  });
});

describe('Del 324 · facit-menyn', () => {
  it('är stängd från början: en knapp med hur många delkapitel som har facit', async () => {
    act(() => { rot!.render(<FacitMeny bok={KE} amnesNamn="Kemi" meddela={() => {}} />); });
    await vanta();
    const knapp = div.querySelector('button[aria-label="Facit"]') as HTMLButtonElement;
    expect(knapp.getAttribute('aria-expanded')).toBe('false');
    expect(knapp.textContent).toContain('1/3');
    expect(div.querySelector('[role="region"][aria-label="Facit"]')).toBeNull();
    await act(async () => { knapp.click(); });
    expect(div.querySelector('[role="region"][aria-label="Facit"]')).not.toBeNull();
  });

  it('visar kapitlen med rader per delkapitel, och ett uppladdat facit syns direkt', async () => {
    const medd: string[] = [];
    act(() => { rot!.render(<FacitMeny bok={KE} amnesNamn="Kemi" aktuelltKapitel={7} utfalld meddela={(m) => medd.push(m)} />); });
    await vanta();
    const kapitel = [...div.querySelectorAll('details.facit-kapitel')] as HTMLDetailsElement[];
    expect(kapitel.map((k) => [k.querySelector('summary b')!.textContent, k.open])).toEqual([['Kapitel 7 Organisk kemi', true], ['Kapitel 10 Kol och förbränning', false]]);
    const rader = () => [...div.querySelectorAll('table[aria-label="Facit kapitel 7"] tbody tr')].map((tr) => [tr.querySelector('th')!.textContent, tr.querySelector('td')!.textContent]);
    expect(rader()).toEqual([
      ['Hela kapitel 7 · Frågor', 'inget facit än'],
      ['7.4 Alkoholer · Frågor', '✓ Kap 7 - Facit 7.4 Frågor.pdf📄 Öppna⬇'],
      ['7.5 Organiska syror · Frågor', 'inget facit än'],
      ['Laboration 1', 'ny laboration'],
    ]);
    const input = div.querySelector('input[aria-label="Ladda upp facit 7.5 Organiska syror · Frågor"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [pdf('mitt facit.pdf')], configurable: true });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
    await vanta();
    expect(medd).toEqual(['☁ Facit sparat i datarepot: material/facit/spektrum-kemi/kap7/Kap 7 - Facit 7.5 Frågor.pdf']);
    expect(rader()[2]).toEqual(['7.5 Organiska syror · Frågor', '✓ Kap 7 - Facit 7.5 Frågor.pdf📄 Öppna⬇']);
    expect((div.querySelector('button[aria-label="Facit"]') as HTMLButtonElement).textContent).toContain('2/3');
  });

  it('kapitlets facit gäller delkapitel utan eget, och matematik har facit till uppgifter', async () => {
    TRAD.push('material/facit/spektrum-kemi/kap10/Kap 10 - Facit Frågor.pdf');
    act(() => { rot!.render(<FacitMeny bok={KE} amnesNamn="Kemi" aktuelltKapitel={10} utfalld meddela={() => {}} />); });
    await vanta();
    const rader = [...div.querySelectorAll('table[aria-label="Facit kapitel 10"] tbody tr')].map((tr) => [tr.querySelector('th')!.textContent, tr.querySelector('td')!.textContent]);
    expect(rader[1]).toEqual(['10.1 Kolets kretslopp · Frågor', 'kapitlets facit gäller']);
    TRAD.pop();
    const MA = { ...KE, id: 'liber-matematik-y', amne: 'Matematik' };
    act(() => { rot!.render(<FacitMeny bok={MA} amnesNamn="Matematik" utfalld meddela={() => {}} />); });
    await vanta();
    expect(div.querySelector('table[aria-label="Facit kapitel 7"] tbody th')!.textContent).toBe('Hela kapitel 7 · Uppgifter');
  });
});
