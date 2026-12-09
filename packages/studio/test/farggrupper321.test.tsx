// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { beforeEach, describe, expect, it } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  flyttaTillGron, importeraResultat, klassensGrupper, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, resetIdRaknare, sparaGrupp, tomStruktur,
  type Struktur,
} from '@planner/kernel';
import { FargGrupper, GruppLarmBand, gruppAttGora } from '../src/FargGrupper';
import { sparaStruktur } from '../src/store';

const IDAG = '2026-12-09';
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '26/27', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'ma', klassId: 'k', namn: 'Matematik', schema: [{ dag: 1, start: '10:00', slut: '11:00' }] });
  for (const [id, namn] of [['e1', 'Anna Berg'], ['e2', 'Omar Ali'], ['e3', 'Pia Provlund']]) s = laggTillElev(s, { id, klassId: 'k', namn, grupp: 'A' });
  s = flyttaTillGron(s, { elevId: 'e2', idag: '2026-11-20' }).s;                  // utvärdering dags 4/12
  s = sparaGrupp(s, { klassId: 'k', namn: 'Röd', elevIds: ['e3'], niva: 'hogre' }).s;
  const magma = (prov: string, datum: string, p: [number, number, number]) => {
    s = importeraResultat(s, { klassId: 'k', amneId: 'ma', kalla: 'magma', prov, datum, rader: [
      { namn: 'Anna Berg', poang: p[0], maxPoang: 10 }, { namn: 'Omar Ali', poang: p[1], maxPoang: 10 }, { namn: 'Pia Provlund', poang: p[2], maxPoang: 10 }] }).s;
  };
  magma('Exit 2.3a', '2026-11-24', [8, 6, 10]);
  magma('Exit 2.4a', '2026-11-30', [8, 7, 9]);
  magma('Exit 2.5b', '2026-12-04', [8, 8, 8]);
  magma('Kap 2 Diagnos', '2026-12-07', [8, 7, 8]);
  return s;
}

let div: HTMLElement;
beforeEach(() => { localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); });
const knapp = (txt: string) => [...div.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement;
const kolumn = (farg: string) => [...div.querySelector(`[aria-label="${farg} grupp"]`)!.querySelectorAll('.fg-chip')].map((li) => li.textContent!.trim());

describe('Del 321 · färggrupperna i Elevgrupper', () => {
  it('kolumnerna Grön, Blå och Röd med Temp Grön, utvärderingen med förslag och grafen för en elev', () => {
    let s = bygg();
    sparaStruktur(s);
    const medd: string[] = [];
    const root = createRoot(div);
    const rendera = () => act(() => root.render(<FargGrupper s={s} klassId="k" amneId="ma" idag={IDAG} kor={(fn, m) => { s = fn(); sparaStruktur(s); medd.push(m); rendera(); }} />));
    rendera();
    expect(kolumn('Grön')[0]).toMatch(/^Omar AliGrön \(Blå\)/);
    expect(kolumn('Blå').map((x) => x.split(/\d/)[0])).toEqual(['Anna Berg', 'Omar AliTemp Grön']);
    expect(kolumn('Röd')[0]).toMatch(/^Pia Provlund/);
    const attGora = div.querySelector('[aria-label="Att göra i grupperna"]')!.textContent!;
    // Omar: 70 % och 80 % de senaste två veckorna → förslag Blå
    expect(attGora).toContain('Exit tickets sedan flytten: 24/11 60 % · 30/11 70 % · 4/12 80 %');
    expect(attGora).toContain('Förslag: tillbaka till Blå — snitt 75 % på exit tickets de senaste två veckorna (minst 70 %).');
    // Pia: 100, 90, 80 % → 90 % i snitt den 4/12 (inte över 90) och diagnosen 80 % → under Röd nivå sedan 4/12
    expect(attGora).toContain('Pia Provlund Matematik: visar inte Röd nivå — utvärdera statusen (sedan 4/12) · exit tickets 85 % (2) · diagnoser 80 %');
    // Grafen för Anna: 80 % → Kvar i Blå
    act(() => { (div.querySelector('[aria-label="Blå grupp"] .fg-chip-knapp') as HTMLButtonElement).click(); });
    expect(div.querySelector('[aria-label="Graf för Anna Berg"]')!.textContent).toContain('→ Kvar i Blå — 80 % de senaste två veckorna');
    expect(div.querySelector('svg.fg-graf')).not.toBeNull();
    // Utvärdera Omar: tillbaka till Blå
    act(() => { (div.querySelector('[aria-label="Utvärdering av Omar Ali"] input[type="checkbox"]') as HTMLInputElement).click(); });
    act(() => { knapp('Tillbaka till Blå').click(); });
    expect(medd.at(-1)).toBe('Omar Ali är tillbaka i Blå.');
    expect(klassensGrupper(s, 'k').find((g) => g.namn === 'Grön')!.elevIds).toEqual([]);
    expect(s.tempGron?.[0].utvarderingar?.[0]).toMatchObject({ beslut: 'tillbaka', exitSnitt: 75, pratat: true });
    expect(kolumn('Grön')).toEqual([]);
    root.unmount();
  });

  it('bandet överst räknar det som är dags i alla klasser', () => {
    const antal = gruppAttGora(bygg(), IDAG);
    expect(antal).toEqual({ gron: 1, rod: 0, risk: 0 });
    const root = createRoot(div);
    let oppnad = false;
    act(() => root.render(<GruppLarmBand antal={antal} onOppna={() => { oppnad = true; }} />));
    expect(div.textContent).toContain('Grupperna: 1 temporärt grön att utvärdera');
    act(() => { knapp('Öppna Elevgrupper').click(); });
    expect(oppnad).toBe(true);
    root.unmount();
  });
});
