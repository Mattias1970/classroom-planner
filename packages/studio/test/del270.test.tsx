// @vitest-environment jsdom
/**
 * Del 270 · Kortraden har tydligt olika färger per kapitel, och fliken 🩺 Diagnoser lägger in diagnoser efter ett
 * valt antal delkapitel och efter det sista.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { amnesPlanFor, bokFromImport, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, sparaBok, tomStruktur, type Struktur } from '@planner/kernel';
import { App } from '../src/App';
import { kapitelFarg } from '../src/kapitelfarg';
import { lasStruktur } from '../src/store';
import { nollstallUrklipp } from '../src/urklipp';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  // Bokens egna färger ligger nära varandra — Kortraden ska ändå skilja kapitlen åt
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#4a3f9f' }, '4': { name: 'Algebra', col: '#2f5aa8' } } },
  lektioner: {
    '3': [
      { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1 }, { id: 2, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 2 },
      { id: 3, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1 }, { id: 4, type: 'regular', avsnitt: '3.3 Volym', del: 1 },
      { id: 5, type: 'regular', avsnitt: '3.4 Enheter', del: 1 }, { id: 6, type: 'repetition', avsnitt: 'Blandade uppgifter', del: 1 },
    ],
    '4': [{ id: 1, type: 'regular', avsnitt: '4.1 Uttryck', del: 1 }, { id: 2, type: 'regular', avsnitt: '4.2 Ekvationer', del: 1 }],
  },
}));
/** Lektioner varje vardag från mån 9/11. */
function bygg(): Struktur {
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-09', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8A' });
  s = laggTillAmne(s, { id: 'ma', klassId: 'k', namn: 'Matematik', bokId: 'ma', schema: [1, 2, 3, 4, 5].map((dag) => ({ dag, start: '10:00', slut: '11:00' })) });
  return registreraPlanering(s, { id: 'p', amneId: 'ma', bokId: 'ma', skapad: '2026-11-01' });
}
const IDAG = '2026-11-09';
const planen = () => (amnesPlanFor(lasStruktur(), 'ma', IDAG, false)?.a ?? []).filter((r) => r.datum !== null).map((r) => `${r.datum!.slice(5)} ${r.lektion.avsnitt}${r.lektion.del > 1 ? ` d${r.lektion.del}` : ''}`);
const PLAN = ['11-09 3.1 Omkrets och area', '11-10 3.1 Omkrets och area d2', '11-11 3.2 Cirkelns area', '11-12 3.3 Volym', '11-13 3.4 Enheter', '11-16 Blandade uppgifter', '11-17 4.1 Uttryck', '11-18 4.2 Ekvationer'];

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
}
const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const valj = async (el: Element | null, v: string) => { await act(async () => { (el as HTMLSelectElement).value = v; el!.dispatchEvent(new Event('change', { bubbles: true })); }); };
const knapp = (txt: string, i: Element = host) => [...i.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement | undefined;
const flik = (text: string) => [...host.querySelectorAll('button.flik')].find((b) => b.textContent!.includes(text)) as HTMLButtonElement;
const q = (sel: string) => host.querySelector(sel);

describe('Del 270 · Kortraden: tydligt olika färger per kapitel', () => {
  it('paletten: kapitel som följer på varandra har helt olika färg, och varje färg har en stark och en ljus ton', () => {
    const farger = Array.from({ length: 10 }, (_, i) => kapitelFarg(i));
    expect(new Set(farger.map((f) => f.stark)).size).toBe(10);
    expect(farger.slice(0, 5).map((f) => f.stark)).toEqual(['#c2410c', '#1d4ed8', '#15803d', '#7e22ce', '#b91c1c']);          // orange, blå, grön, lila, röd
    expect(kapitelFarg(0).ljus).toBe('#f6e4dd');
    expect(kapitelFarg(10)).toEqual(kapitelFarg(0));          // fler än tio kapitel börjar om
    expect(kapitelFarg(-1)).toEqual({ stark: '#5c6b7a', ljus: '#f1f3f6' });          // okänt kapitel är grått
  });

  it('korten får kapitlets färg på kant, bakgrund och märke, och en förklaring visar vilken färg som är vilket kapitel', async () => {
    starta();
    await tryck(flik('Kortrad'));
    const kort = [...host.querySelectorAll<HTMLElement>('.kortrad-kort')];
    expect(kort.map((k) => `${k.dataset.kapitel} ${k.style.getPropertyValue('--kap')} ${k.querySelector('.kortrad-kap')!.textContent}`)).toEqual([
      ...Array(6).fill('3 #c2410c Kap 3'), '4 #1d4ed8 Kap 4', '4 #1d4ed8 Kap 4',
    ]);
    expect(kort[0].style.getPropertyValue('--kap-ljus')).toBe('#f6e4dd');
    expect([...host.querySelectorAll('[aria-label="Kapitlens färger"] [role="listitem"]')].map((x) => `${x.textContent!.replace(/\s+/g, ' ').trim()} ${(x as HTMLElement).style.getPropertyValue('--kap')}`))
      .toEqual(['Kap 3 Geometri #c2410c', 'Kap 4 Algebra #1d4ed8']);
    // Kartan överst har samma färger
    expect([...new Set([...host.querySelectorAll<HTMLElement>('.kortrad-karta-kort')].map((k) => k.style.background))]).toEqual(['rgb(194, 65, 12)', 'rgb(29, 78, 216)']);
  });
});

describe('Del 270 · fliken 🩺 Diagnoser', () => {
  const tabell = () => [...host.querySelectorAll('.diagnos-tabell tbody tr')].map((r) => {
    const c = [...r.querySelectorAll('td')]; const ruta = c[3].querySelector('input') as HTMLInputElement;
    return `${c[0].textContent} | ${c[1].textContent} | ${c[2].textContent} | ${ruta.checked ? '☑' : '☐'}${ruta.disabled ? ' låst' : ''} | ${c[4].textContent}`;
  });
  const status = () => q('[aria-label="Diagnoser att lägga in"]')!.textContent;
  const medd = () => [...host.querySelectorAll('p.status')].map((x) => x.textContent).join(' ');

  it('förslaget: en diagnos efter vartannat delkapitel och en efter det sista — med datum för varje ny diagnos', async () => {
    starta();
    await tryck(flik('Diagnoser'));
    expect(q('[aria-label="Diagnosverktyg"] h3')!.textContent).toBe('🩺 Diagnoser');
    expect((q('[aria-label="Kapitel för diagnoser"]') as HTMLSelectElement).value).toBe('3');
    expect((q('[aria-label="Diagnos efter vart N:e delkapitel"]') as HTMLSelectElement).value).toBe('2');
    expect(tabell()).toEqual([
      '3.1 Omkrets och area | 2 | tis 10/11 | ☐ | —',
      '3.2 Cirkelns area | 1 | ons 11/11 | ☑ | → ny: Diagnos 3.1–3.2 tor 12/11 — lektionerna efter flyttas ett pass senare',
      '3.3 Volym | 1 | tor 12/11 | ☐ | —',
      '3.4 Enheter | 1 | fre 13/11 | ☑ | → ny: Diagnos kapitel 3 tis 17/11 — lektionerna efter flyttas ett pass senare',
    ]);
    expect(status()).toBe('2 nya diagnoser');
    expect(planen()).toEqual(PLAN);          // inget ändras förrän läraren trycker
  });

  it('diagnoserna läggs in, står sedan som inlagda, och Ctrl+Z tar bort dem igen', async () => {
    starta();
    await tryck(flik('Diagnoser'));
    await tryck(knapp('Lägg in diagnoserna'));
    expect(planen()).toEqual([
      '11-09 3.1 Omkrets och area', '11-10 3.1 Omkrets och area d2', '11-11 3.2 Cirkelns area', '11-12 Diagnos 3.1–3.2', '11-13 3.3 Volym',
      '11-16 3.4 Enheter', '11-17 Diagnos kapitel 3', '11-18 Blandade uppgifter', '11-19 4.1 Uttryck', '11-20 4.2 Ekvationer',
    ]);
    expect(medd()).toContain('🩺 Kapitel 3: 2 diagnoser inlagda — Diagnos 3.1–3.2 tor 12/11, Diagnos kapitel 3 tis 17/11. Lektionerna efter är flyttade. Ångra med ↩ eller Ctrl+Z.');
    expect(tabell().map((r) => r.split(' | ').slice(3).join(' | '))).toEqual(['☐ | —', '☑ | ✓ Diagnos 3.1–3.2 ligger tor 12/11', '☐ | —', '☑ | ✓ Diagnos kapitel 3 ligger tis 17/11']);
    expect(status()).toBe('Planeringen stämmer med tabellen.');
    expect(knapp('Lägg in diagnoserna')!.disabled).toBe(true);
    await act(async () => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true })); });
    expect(planen()).toEqual(PLAN);
  });

  it('läraren väljer själv: ett annat antal delkapitel, enskilda rutor och ingen diagnos sist', async () => {
    starta();
    await tryck(flik('Diagnoser'));
    await valj(q('[aria-label="Diagnos efter vart N:e delkapitel"]'), '1');
    expect(tabell().map((r) => r.split(' | ')[3])).toEqual(['☑', '☑', '☑', '☑']);
    await tryck(q('[aria-label="Diagnos efter sista delkapitlet"]'));
    expect(tabell().map((r) => r.split(' | ')[3])).toEqual(['☑', '☑', '☑', '☐']);
    await tryck(q('[aria-label="Diagnos efter 3.1"]')); await tryck(q('[aria-label="Diagnos efter 3.2"]'));          // bara efter 3.3
    expect(tabell()[2]).toBe('3.3 Volym | 1 | tor 12/11 | ☑ | → ny: Diagnos 3.1–3.3 fre 13/11 — lektionerna efter flyttas ett pass senare');
    expect(status()).toBe('1 ny diagnos');
    await tryck(knapp('Lägg in diagnoserna'));
    expect(planen().slice(3, 6)).toEqual(['11-12 3.3 Volym', '11-13 Diagnos 3.1–3.3', '11-16 3.4 Enheter']);
    // Ett nytt val: diagnosen efter 3.3 bockas ur och tas bort
    await tryck(q('[aria-label="Diagnos efter 3.3"]'));
    expect(tabell()[2]).toContain('☐ | tas bort: Diagnos 3.1–3.3 fre 13/11 — lektionerna efter flyttas ett pass tidigare');
    expect(status()).toBe('1 tas bort');
    await tryck(knapp('Lägg in diagnoserna'));
    expect(planen()).toEqual(PLAN);
    expect(medd()).toContain('🩺 Kapitel 3: 1 diagnos borttagen.');
  });

  it('ett annat kapitel väljs i listan, och diagnosen syns i Kortraden med kapitlets färg', async () => {
    starta();
    await tryck(flik('Diagnoser'));
    await valj(q('[aria-label="Kapitel för diagnoser"]'), '4');
    expect(tabell()).toEqual([
      '4.1 Uttryck | 1 | tis 17/11 | ☐ | —',
      '4.2 Ekvationer | 1 | ons 18/11 | ☑ | → ny: Diagnos kapitel 4 tor 19/11 — lektionerna efter flyttas ett pass senare',
    ]);
    await tryck(knapp('Lägg in diagnoserna'));
    await tryck(flik('Kortrad'));
    const sista = [...host.querySelectorAll<HTMLElement>('.kortrad-kort')].pop()!;
    expect(`${sista.querySelector('.kortrad-kort-rubrik')!.textContent} · ${sista.querySelector('.kortrad-kap')!.textContent} · ${sista.style.getPropertyValue('--kap')}`).toBe('Diagnos kapitel 4 · Kap 4 · #1d4ed8');
  });
});
