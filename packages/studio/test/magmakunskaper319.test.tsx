// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, resetIdRaknare, tomStruktur, type Struktur } from '@planner/kernel';
import { MagmaImport } from '../src/MagmaImport';
import { MagmaKunskaper } from '../src/MagmaKunskaper';
import { sparaStruktur } from '../src/store';

// Fejkad Magma-sammanställning (påhittade namn) som XLSX.read/sheet_to_json 'läser' blad för blad.
const KUN: Array<[string, string]> = [['Taluppfattning', 'Bråkform och decimalform'], ['De fyra räknesätten', 'Multiplicera bråk med bråk'], ['De fyra räknesätten', 'Dividera decimaltal'], ['Geometri', 'Omkrets av månghörningar']];
const FARG: Record<string, string> = { G: 'Mörkgrön', g: 'Ljusgrön', Y: 'Gul', r: 'Ljusröd', R: 'Röd', '-': 'Grå' };
const BLAD: Record<string, Array<Array<string | number | null>>> = {
  Testresultat: [['Klass', 'Elev', 'Test', 'Typ', 'Datum', 'Rätt svar', 'Resultat']],
  Uppgifter: [['Klass', 'Elev', 'Test', 'Typ', 'Datum', 'Uppgift', 'Nivå', 'Område', 'Uppgiftstext', 'Statuskod'],
    ...[['Anna Berg', 'F', 'F'], ['Omar Ali', 'N', 'W']].flatMap(([e, a, b]) => [['8B', e, 'Exit 2.3a', '', '2026-10-19', 1, 'Nivå 1', 'Procent', 'Uppg 1', a], ['8B', e, 'Exit 2.3a', '', '2026-10-19', 2, 'Nivå 1', 'Procent', 'Uppg 2', b]]),
    ...[['Anna Berg', 'F'], ['Omar Ali', 'W']].map(([e, a]) => ['8B', e, 'Kap 2 Diagnos', '', '2026-11-13', 1, 'Nivå 2', 'Procent', 'Diagnos 1', a]),
    ['8B', 'Anna Berg', 'AB 05 Bråkform', '', '2026-09-09', 1, '', 'Bråk', 'Övning', 'F']],
  Kunskaper: [['Klass', 'Elev', 'Område', 'Kunskap', 'Färgkod', 'Färg'],
    ...Object.entries({ 'Anna Berg': 'GGY-', 'Omar Ali': 'GRr-' }).flatMap(([e, k]) => KUN.map(([o, n], i) => ['8B', e, o, n, k[i], FARG[k[i]]]))],
  'Förklaring': [['Begrepp', 'Förklaring'], ['Källa', 'Magma, hämtat 2026-12-09.']],
};
vi.mock('xlsx', () => ({
  read: () => ({ SheetNames: Object.keys(BLAD), Sheets: Object.fromEntries(Object.keys(BLAD).map((n) => [n, { namn: n }])) }),
  utils: { sheet_to_json: (ark: { namn: string }) => BLAD[ark.namn] },
}));

function bygg(): Struktur {
  let s = tomStruktur();
  s = laggTillSkolar(s, { id: 'la', namn: '26/27', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'ma', klassId: 'k', namn: 'Matematik', schema: [{ dag: 3, start: '09:00', slut: '10:00' }] });
  s = laggTillElev(s, { id: 'e1', klassId: 'k', namn: 'Anna Berg', grupp: 'A' });
  s = laggTillElev(s, { id: 'e2', klassId: 'k', namn: 'Omar Ali', grupp: 'B' });
  return s;
}
const sov = () => new Promise((r) => setTimeout(r, 0));
const knapp = (div: HTMLElement, text: string) => [...div.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!;

beforeEach(() => { localStorage.clear(); resetIdRaknare(); document.body.innerHTML = ''; });

describe('Del 319 · Magma-sammanställningen och 🧭 Kunskaper & utvecklingsområden', () => {
  it('sammanställningen känns igen, visar typerna, hoppar över övningar och importerar Exit, Diagnos och Progression', async () => {
    let s = bygg();
    sparaStruktur(s);
    const div = document.createElement('div'); document.body.appendChild(div);
    const root = createRoot(div);
    const kor = (fn: () => Struktur) => { s = fn(); sparaStruktur(s); rendera(); };
    const rendera = () => act(() => root.render(<MagmaImport s={s} klass={s.klasser[0]} amne={s.amnen[0]} kor={kor} />));
    rendera();
    const input = div.querySelector('input[aria-label="Magma-filer"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'Magma_resultat_8B.xlsx')] });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); await sov(); await sov(); await sov(); });
    expect(div.textContent).toContain('Magma-sammanställning');
    expect(div.textContent).toContain('2 test importeras · 1 övningar hoppas över');
    expect((div.querySelector('select[aria-label="Typ för Exit 2.3a"]') as HTMLSelectElement).value).toBe('exit');
    expect(div.textContent).not.toContain('AB 05 Bråkform');           // övningar visas bara på begäran
    await act(async () => { knapp(div, 'Importera 2 test och Progression').click(); await sov(); });
    expect([...new Set((s.resultat ?? []).map((r) => r.prov))].sort()).toEqual(['Exit 2.3a', 'Kap 2 Diagnos']);
    expect(s.magmaProgression?.[0]).toMatchObject({ klassId: 'k', datum: '2026-12-09', elever: { e1: 'GGY-', e2: 'GRr-' } });
    root.unmount();
  });

  it('panelen: per elev (text, utvecklingsområden), klassen och testresultat i procent sorterade på typ', async () => {
    let s = bygg();
    s = { ...s, magmaProgression: [{ klassId: 'k', datum: '2026-12-09', kunskaper: KUN.map(([omrade, kunskap]) => ({ omrade, kunskap })), elever: { e1: 'GGY-', e2: 'GRr-' } }] };
    const res = (elevId: string, prov: string, datum: string, poang: number, max: number) => ({ id: `${elevId}${prov}`, elevId, amneId: 'ma', kalla: 'magma' as const, prov, datum, poang, maxPoang: max });
    s = { ...s, resultat: [res('e1', 'Exit 2.3a', '2026-10-19', 2, 2), res('e2', 'Exit 2.3a', '2026-10-19', 1, 2), res('e1', 'Kap 2 Diagnos', '2026-11-13', 4, 5), res('e2', 'Kap 2 Diagnos', '2026-11-13', 3, 5)] };
    sparaStruktur(s);
    const div = document.createElement('div'); document.body.appendChild(div);
    const root = createRoot(div);
    act(() => root.render(<MagmaKunskaper s={s} klass={s.klasser[0]} amne={s.amnen[0]} kor={() => undefined} onStang={() => undefined} />));
    expect(div.textContent).toContain('Magmas Progression hämtad 2026-12-09');
    // Första eleven i bokstavsordning: Anna Berg
    expect(div.textContent).toContain('Underlag: Magmas Progression hämtad 9 december 2026 – 3 av 4 kunskaper har färg för Anna.');
    expect(div.textContent).toContain('Utvecklingsområden: Dividera decimaltal (gul).');
    expect(div.textContent).toContain('Resultat i Magma: diagnoser Kap 2 Diagnos (hela kapitlet) 80 %; exit tickets i snitt 100 % (1 test).');
    act(() => { knapp(div, '👥 Klassen').click(); });
    expect(div.textContent).toContain('Underlag: Magmas Progression för 8B hämtad 9 december 2026 – 2 elever');
    act(() => { knapp(div, '📊 Testresultat %').click(); });
    const rubriker = [...div.querySelectorAll('.mk-testtabell thead tr:nth-child(2) th')].map((th) => th.textContent);
    expect(rubriker[0]).toContain('Kap 2 Diagnos');                   // diagnoser före exit tickets
    expect(rubriker[1]).toContain('Exit');
    expect(div.querySelector('.mk-testtabell tbody')?.textContent).toContain('80 %');
    act(() => { knapp(div, 'Sorterat på typ').click(); });
    const iDatumordning = [...div.querySelectorAll('.mk-testtabell thead tr:nth-child(2) th')].map((th) => th.textContent);
    expect(iDatumordning[0]).toContain('Exit');                       // 19 oktober före 13 november
    root.unmount();
  });
});
