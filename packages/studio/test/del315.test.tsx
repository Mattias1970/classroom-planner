// @vitest-environment jsdom
/**
 * Del 315 · Menyn 👥 Elevgrupper: alla klassers grupper på ett ställe, och stödgruppen som automatiskt tar med
 * eleverna i Riskzon.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  STODGRUPP_NAMN, bokFromImport, importeraResultat, klassensGrupper, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering,
  resetIdRaknare, riskzonGrupp, sparaBok, sparaGrupp, tomStruktur, type Struktur,
} from '@planner/kernel';
import { ElevgruppMeny, gruppMenyKlasser } from '../src/ElevgruppMeny';
import { sparaStruktur } from '../src/store';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [{ id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '21–30' }] },
}));
/** 8A och 8B; i 8B:s matematik är Omar i Riskzon. 8A har en elev och matematik utan resultat. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'MaNO' });
  s = laggTillKlass(laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' }), { id: 'a', tjanstId: 'tj', namn: '8A' });
  for (const [id, namn] of [['e1', 'Anna Berg'], ['e2', 'Omar Ali'], ['e3', 'Pia Provlund']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillElev(s, { id: 'x1', klassId: 'a', namn: 'Örjan Övnegård', grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '10:50', slut: '12:00' }] });
  s = laggTillAmne(s, { id: 'maA', klassId: 'a', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 2, start: '08:25', slut: '09:15' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  const imp = (kalla: 'socrative-laxforhor' | 'socrative-exit', prov: string, datum: string, p: number[]) => {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla, prov, datum, rader: [
      { namn: 'Anna Berg', poang: p[0], maxPoang: 10 }, { namn: 'Omar Ali', poang: p[1], maxPoang: 10 }, { namn: 'Pia Provlund', poang: p[2], maxPoang: 10 }] }).s;
  };
  imp('socrative-exit', 'E1', '2026-12-02', [6, 3, 9]);
  imp('socrative-laxforhor', 'L1', '2026-12-07', [7, 4, 10]);
  imp('socrative-exit', 'E2', '2026-12-07', [8, 4, 10]);
  imp('socrative-laxforhor', 'L2', '2026-12-09', [9, 5, 10]);
  imp('socrative-exit', 'E3', '2026-12-09', [10, 2, 10]);
  return laggInBamForslag(s, 'matematik');
}

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
beforeEach(() => { localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div); });
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.restoreAllMocks(); });

const knapp = (txt: string) => [...div.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement | undefined;
const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const rader = () => [...div.querySelectorAll('[aria-label="Grupperna per klass"] tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent?.trim()).join(' | '));

function montera(start: Struktur): { s: () => Struktur; medd: string[] } {
  let s = start; const medd: string[] = [];
  sparaStruktur(s);
  const kor = (fn: () => Struktur, m: string) => { s = fn(); sparaStruktur(s); medd.push(m); rendera(); };
  const rendera = () => act(() => rot!.render(<ElevgruppMeny s={s} skolarId="la" klassId="b" kor={kor} idag="2026-12-10" />));
  rendera();
  return { s: () => s, medd };
}

describe('Del 315 · menyn 👥 Elevgrupper', () => {
  it('klasserna står i bokstavsordning', () => {
    expect(gruppMenyKlasser(bygg(), 'la').map((k) => k.namn)).toEqual(['8A', '8B']);
  });

  it('när menyn öppnas får klasserna en stödgrupp som tar med Riskzon automatiskt', () => {
    const m = montera(bygg());
    expect(m.medd).toHaveLength(1);
    expect(m.medd[0]).toContain('Stödgruppen är skapad i 8A, 8B');
    expect(riskzonGrupp(m.s(), 'b')?.namn).toBe(STODGRUPP_NAMN);
    expect(rader()).toEqual([
      `8A | ${STODGRUPP_NAMN}Riskzon automatiskt | 🟢 Grön | ingen i Riskzon just nu | —`,
      `8B | ${STODGRUPP_NAMN}Riskzon automatiskt | 🟢 Grön | 1 elev: Omar Ali | Riskzon 1`,
    ]);
    // Klassens grupper i ämnet syns nedanför, med märket och eleven
    const kort = div.querySelector(`[aria-label="Gruppen ${STODGRUPP_NAMN}"]`)!;
    expect(kort.textContent).toContain('Riskzon automatiskt');
    expect(kort.querySelector(`[aria-label="Elever i ${STODGRUPP_NAMN}"]`)!.textContent).toContain('Omar Ali');
    expect(kort.querySelector(`[aria-label="Elever i ${STODGRUPP_NAMN}"]`)!.textContent).toContain('automatiskt');
  });

  it('har klassen redan en egen stödgrupp föreslås den ta med Riskzon i stället för en grupp till', async () => {
    const { s: s0, id } = sparaGrupp(bygg(), { klassId: 'b', namn: 'Grupp 1', elevIds: ['e1'] });
    const m = montera(s0);
    expect(klassensGrupper(m.s(), 'b').map((g) => g.namn)).toEqual(['Grupp 1']);
    await tryck(knapp('ta med Riskzon automatiskt'));
    const g = klassensGrupper(m.s(), 'b').find((x) => x.id === id)!;
    expect(g.automatisk).toBe('riskzon');
    expect(rader().find((r) => r.startsWith('8B'))).toContain('2 elever: Anna Berg, Omar Ali');
  });

  it('en ny grupp får nivå och automatiskt urval i redigeringen', async () => {
    const m = montera(bygg());
    await tryck(knapp('Ny grupp'));
    const red = div.querySelector('[aria-label="Ny grupp i 8B"]')!;
    await act(async () => { const sel = red.querySelector('[aria-label="Gruppens nivå"]') as HTMLSelectElement; sel.value = 'hogre'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    await act(async () => { (red.querySelector('[aria-label="Elev Anna Berg"]') as HTMLInputElement).click(); });
    await tryck([...red.querySelectorAll('button')].find((b) => b.textContent?.includes('Spara gruppen')));
    const ny = klassensGrupper(m.s(), 'b').find((g) => g.namn === 'Grupp 1')!;
    expect(ny).toMatchObject({ niva: 'hogre', elevIds: ['e1'] });
    expect(ny.automatisk).toBeUndefined();
    expect(rader().some((r) => r.includes('Grupp 1') && r.includes('🔴 Röd'))).toBe(true);
  });
});
