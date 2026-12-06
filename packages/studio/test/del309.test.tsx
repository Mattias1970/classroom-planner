// @vitest-environment jsdom
/**
 * Del 309 · Samma quiz kört igen en annan dag: i importen syns att den förra körningen står kvar, och efter importen
 * finns båda. Ett avbrutet quiz (under 30 % av de möjliga svaren) är ingen egen körning och ersätts som förut.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import * as XLSX from 'xlsx';
import { importeraResultat, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraFil, resetIdRaknare, tomStruktur, type Struktur } from '@planner/kernel';
import { App } from '../src/App';
import { lasStruktur, sparaStruktur } from '../src/store';

const NAMN = ['Tove Testsson', 'Sam Provlund', 'Elsa Övnegård', 'Hugo Ali'];
const FRAGOR = ['Läran om samspelet i naturen.', 'En naturtyp med en viss sorts växter och djur.'];
const FACIT = ['A. Ekologi', 'B. Biotop'];
const MANDAG = 'Class_2026_09_21__07_02_QZ_Biologi_6.1.xlsx';
const TORSDAG = 'Class_2026_09_24__07_02_QZ_Biologi_6.1.xlsx';

function bygg(): Struktur {
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO' });
  s = laggTillKlass(s, { id: 'kb', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'bi-kb', klassId: 'kb', namn: 'Biologi', schema: [{ dag: 1, start: '09:00', slut: '10:00' }] });
  NAMN.forEach((n, i) => { s = laggTillElev(s, { id: `kb-${i}`, klassId: 'kb', namn: n, grupp: 'A' }); });
  return s;
}

/** En Socrative-klassrapport som riktig xlsx-fil, där alla fyra elever svarat; `ratt` = antal rätt per elev. */
function rapport(filnamn: string, ratt: number): File {
  const soc = (n: string) => { const [f, ...e] = n.split(' '); return `${e.join(' ')}, ${f}`; };
  const svar = FACIT.map((f, j) => (j < ratt ? f : 'C. Population'));
  const ark = XLSX.utils.aoa_to_sheet([
    ['Biologi 6.1'], ['Mon Sep 21 2026'], ['BIOLOGI8BB'], [], [],
    ['Presence', 'Student Name', 'Student ID', 'Score (%)', 'Score (#)', ...FRAGOR],
    [null, null, null, null, FRAGOR.length, ...FRAGOR.map(() => '1 point')],
    ...NAMN.map((namn) => ['Yes', soc(namn), namn.split(' ')[0].toUpperCase(), String(Math.round((100 * ratt) / FRAGOR.length)), ratt, ...svar]),
  ]);
  const bok = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(bok, ark, 'Rapport');
  return new File([XLSX.write(bok, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer], filnamn);
}

const vanta = async (varv = 6) => { for (let i = 0; i < varv; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
let rot: ReturnType<typeof createRoot> | null = null;
function starta(s: Struktur): HTMLElement {
  sparaStruktur(s);
  localStorage.setItem('cp3.vy', JSON.stringify({ typ: 'resultat' }));
  const host = document.createElement('div'); document.body.appendChild(host);
  rot = createRoot(host);
  act(() => { rot!.render(<App />); });
  return host;
}
async function lasIn(host: HTMLElement, filer: File[]) {
  const input = host.querySelector('input[aria-label="Socrative-filer"]') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: filer, configurable: true });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 0)); });
  await vanta();
}
async function importera(host: HTMLElement) {
  const b = [...host.querySelectorAll('button')].find((x) => /Importera 1 fil/.test(x.textContent ?? ''))!;
  await act(async () => { b.click(); await new Promise((r) => setTimeout(r, 0)); });
  await vanta();
}
const granskning = (host: HTMLElement) => [...host.querySelectorAll('table.st-tabell')].find((t) => t.textContent?.includes('Tolkning'));
const dagarFor = (elevId: string) => (lasStruktur().resultat ?? []).filter((r) => r.elevId === elevId).map((r) => `${r.datum} ${r.poang}`).sort();

beforeEach(() => { localStorage.clear(); resetIdRaknare(); document.body.innerHTML = ''; });
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; });

describe('Del 309 · samma quiz en annan dag i importen', () => {
  it('importen visar att måndagens körning står kvar, och efter importen finns båda', async () => {
    const host = starta(bygg());
    await lasIn(host, [rapport(MANDAG, 1)]);
    expect(granskning(host)!.textContent).not.toContain('körd även');
    await importera(host);
    expect(dagarFor('kb-0')).toEqual(['2026-09-21 1']);

    await lasIn(host, [rapport(TORSDAG, 2)]);
    expect(granskning(host)!.textContent).toContain('körd även mån 21 sep – står kvar som egen körning');
    await importera(host);
    expect(dagarFor('kb-0')).toEqual(['2026-09-21 1', '2026-09-24 2']);
    expect(lasStruktur().resultat).toHaveLength(8);
    expect(host.textContent).toContain('4 elever har nu mer än en körning av samma quiz på olika dagar – alla körningar står kvar');
    // Det enskilda provet visar den senaste körningen och att det finns en tidigare
    const val = host.querySelector('select[aria-label="Visa prov"]') as HTMLSelectElement;
    await act(async () => { val.value = 'Biologi 6.1'; val.dispatchEvent(new Event('change', { bubbles: true })); });
    const rad = [...host.querySelectorAll('tr')].find((tr) => tr.textContent?.startsWith('Tove Testsson2/2'))!;
    expect(rad.textContent).toContain('senaste körningen tor 24 sep, en tidigare');
  });

  it('samma fil en gång till ersätter — den blir ingen ny körning', async () => {
    const host = starta(bygg());
    await lasIn(host, [rapport(MANDAG, 1)]);
    await importera(host);
    const kopia = new File([await rapport(MANDAG, 2).arrayBuffer()], 'Class_2026_09_21__07_02_QZ_Biologi_6.1 (1).xlsx');
    await lasIn(host, [kopia]);
    expect(granskning(host)!.textContent).not.toContain('körd även');
    await importera(host);
    expect(dagarFor('kb-0')).toEqual(['2026-09-21 2']);
  });
});

describe('Del 309 · ett avbrutet quiz blandas inte ihop med en ny körning', () => {
  it('måndagens avbrutna quiz (en av fyra svarade) ersätts av torsdagens körning', async () => {
    // Måndagens avbrutna quiz importerades förut, utan att läraren valt att behålla det
    const u = importeraResultat(bygg(), { klassId: 'kb', amneId: 'bi-kb', kalla: 'socrative-ovning', prov: 'Biologi 6.1', datum: '2026-09-21', tid: '09:02', rum: 'BIOLOGI8BB',
      rader: [{ namn: 'Tove Testsson', poang: 1, maxPoang: 2, svar: [{ fraga: FRAGOR[0], svar: FACIT[0], ratt: true, facit: FACIT[0] }, { fraga: FRAGOR[1], svar: 'C. Population', ratt: false, facit: FACIT[1] }] }] });
    const s = registreraFil(u.s, { amneId: 'bi-kb', filnamn: MANDAG, importerad: '2026-09-21T12:00:00Z', kalla: 'socrative-ovning', prov: 'Biologi 6.1', datum: '2026-09-21', rum: 'BIOLOGI8BB', traffar: 1 });
    const host = starta(s);
    await lasIn(host, [rapport(TORSDAG, 2)]);
    const tabell = granskning(host)!.textContent ?? '';
    expect(tabell).toContain('avbrutet quiz mån 21 sep – ingen egen körning');
    expect(tabell).not.toContain('står kvar som egen körning');
    await importera(host);
    expect(dagarFor('kb-0')).toEqual(['2026-09-24 2']);
    expect(lasStruktur().resultat).toHaveLength(4);
    expect(host.textContent).not.toContain('mer än en körning');
  });
});
