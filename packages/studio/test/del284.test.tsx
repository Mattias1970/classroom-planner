// @vitest-environment jsdom
/**
 * Del 284 · Mobilvyn: bläddra till andra dagar, förhandsvisa hur det ser ut när en lektion börjar och slutar,
 * se gruppernas elever, och se vilken version appen är.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  amnesPlanFor, bokFromImport, importeraResultat, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilDagar, registreraPlanering,
  resetIdRaknare, sattGruppLektion, sparaBok, sparaGrupp, tomStruktur, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [
    { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
    { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12', två: '13–24', tre: '25–30' },
    { id: 3, type: 'regular', avsnitt: '3.3 Volym', del: 1, ett: '1–9', två: '10–18', tre: '19–24' },
    { id: 4, type: 'regular', avsnitt: '3.4 Prismor', del: 1, ett: '1–8' },
    { id: 5, type: 'regular', avsnitt: '3.5 Cylindrar', del: 1, ett: '1–8' },
  ] },
}));
/** 8B Matematik mån 10:50–12:00 och ons 08:25–09:15 från mån 30/11. Omar i Riskzon; Grupp 1 = Omar och Ted, med eget arbete på 3.3. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  for (const [id, namn] of [['e1', 'Anna Berg'], ['e2', 'Omar Ali'], ['e3', 'Pia Provlund'], ['e4', 'Ted Testsson']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  const imp = (prov: string, datum: string, p: number[]) => {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla: 'socrative-exit', prov, datum, rader: [
      { namn: 'Anna Berg', poang: p[0], maxPoang: 10 }, { namn: 'Omar Ali', poang: p[1], maxPoang: 10 }, { namn: 'Pia Provlund', poang: p[2], maxPoang: 10 }] }).s;
  };
  imp('E1', '2026-11-23', [6, 3, 9]); imp('E2', '2026-11-25', [8, 4, 10]); imp('E3', '2026-11-30', [10, 2, 10]);
  const g = sparaGrupp(s, { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2', 'e4'] }); s = g.s;
  s = sattGruppLektion(s, { gruppId: g.id, amneId: 'maB', nyckel: amnesPlanFor(s, 'maB', '2026-12-05', false)!.a[2].nyckel!, arbete: 'Uppgift 1–5 med konkret material' });
  return laggInBamForslag(s, 'matematik');
}
/** Lördag 5/12: inga pass i dag. Nästa dag med pass är måndag 7/12 (3.3 Volym). */
const LOR = '2026-12-05';

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
beforeEach(() => {
  localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true });
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(`${LOR}T14:00:00Z`));
});
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); });
const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
const knapp = (txt: string) => [...div.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement;
const nav = (txt: string) => [...q('nav[aria-label="Mobilmeny"]')!.querySelectorAll('button')].find((b) => b.textContent === txt) as HTMLButtonElement;
const starta = () => act(() => { rot!.render(<Mobil s={bygg()} onDator={() => {}} klocka={() => ({ datum: LOR, tid: '15:00' })} />); });

describe('Del 284 · dagarna med pass', () => {
  it('kärnan ger dagarna i ordning', () => {
    expect(mobilDagar(bygg(), 'la', LOR).slice(0, 4)).toEqual(['2026-11-30', '2026-12-02', '2026-12-07', '2026-12-09']);
  });
});

describe('Del 284 · en dag utan pass', () => {
  it('Översikt visar nästa lektion en annan dag, och den går att förhandsvisa som när larmet går', async () => {
    starta();
    const nasta = q('[aria-label="Nästa lektion"]')!;
    expect(nasta.textContent).toContain('Nästa lektion · mån 7/12 · larm 10:45');
    expect(nasta.textContent).toContain('8B Matematik');
    expect(nasta.textContent).toContain('10:50–12:00 · 3.3 Volym');
    await tryck(knapp('Visa tavlan och grupperna'));
    const larm = q('[role="dialog"]')!;
    expect(larm.getAttribute('aria-label')).toBe('Lektionen börjar snart');
    expect(larm.querySelector('.mb-larm-besked')!.textContent).toContain('Förhandsvisning · mån 7/12 · börjar om 5 min');
    expect(larm.querySelector('.mb-tavla-rubrik')!.textContent).toBe('Ma 10:50–12:00');
    // Gruppens eget innehåll och gruppens elever (initialer — namnet när fingret hålls kvar)
    const grupper = larm.querySelector('[aria-label="Grupperna"]')!;
    expect(grupper.textContent).toContain('Grupp 1 · 2 eleverUppgift 1–5 med konkret materialExtra: ETT 1–9 · TVÅ 10–18 · TRE 19–24');
    expect([...grupper.querySelectorAll('[aria-label="Elever i Grupp 1"] button')].map((b) => b.textContent)).toEqual(['OA', 'TT']);
    expect([...larm.querySelectorAll('[aria-label="Extra startstöd"] button')].map((b) => b.textContent)).toEqual(['OA']);
    // Slutlarmet förhandsvisas från sitt klockslag: fem minuter kvar, bara det sista på tavlan
    await tryck(knapp('Visa slutlarmet'));
    const slut = q('[role="dialog"]')!;
    expect(slut.querySelector('.mb-larm-besked')!.textContent).toContain('Förhandsvisning · mån 7/12 · slutar om 5 min');
    const kvar = slut.querySelectorAll('[aria-label="Kvar på tavlan"] li').length;
    expect(kvar).toBeGreaterThan(0);
    expect(kvar).toBeLessThan(3);
    // Klar → den dagens pass
    await tryck(knapp('Klar'));
    expect(q('.mb-rubrik')!.textContent).toBe('Måndag 7 december · 1 passMåndag');
  });

  it('Testa larmet visar nästa lektion också när dagen saknar pass', async () => {
    starta();
    await tryck(knapp('Testa larmet'));
    expect(q('[role="dialog"] header p')!.textContent).toBe('10:50–12:00 · 3.3 Volym · teori');
  });
});

describe('Del 284 · bläddra mellan dagar', () => {
  it('pilarna går till föregående och nästa dag med pass, och Idag går tillbaka', async () => {
    starta();
    await tryck(nav('Idag'));
    expect(q('.mb-rubrik')!.textContent).toBe('Lördag 5 december · 0 passIdag');
    expect(div.textContent).toContain('Inga pass i dag. Nästa dag med pass är mån 7/12 — tryck på ›.');
    const fram = () => q('[aria-label="Nästa dag med pass"]') as HTMLButtonElement;
    const bak = () => q('[aria-label="Föregående dag med pass"]') as HTMLButtonElement;
    expect([fram().title, bak().title, knapp('Idag').disabled]).toEqual(['Visa mån 7/12', 'Visa ons 2/12', true]);
    await tryck(fram());
    expect(q('.mb-rubrik')!.textContent).toBe('Måndag 7 december · 1 passMåndag');
    expect(q('.mb-pass')!.textContent).toContain('10:50–12:008B Matematik3.3 Volym'.replace('12:008B', '12:00Teori8B'));
    expect(q('.mb-pass')!.className.trim()).toBe('mb-pass');                    // inget är "nästa" eller "varit" en annan dag
    await tryck(fram());
    expect(q('.mb-rubrik')!.textContent).toContain('Onsdag 9 december');
    await tryck(bak()); await tryck(bak());
    expect(q('.mb-rubrik')!.textContent).toBe('Onsdag 2 december · 1 passOnsdag');
    await tryck(q('.mb-pass'));
    expect(q('[role="dialog"] .mb-larm-besked')!.textContent).toContain('Förhandsvisning · ons 2/12 · börjar om 5 min');
    await tryck(knapp('Klar'));
    await tryck([...div.querySelectorAll('.mb-dagar button')].find((b) => b.textContent === 'Idag'));
    expect(q('.mb-rubrik')!.textContent).toBe('Lördag 5 december · 0 passIdag');
  });
});

describe('Del 284 · version', () => {
  it('Översikt visar appens version och har en knapp för att ladda om', () => {
    starta();
    expect(q('[aria-label="Appens version"]')!.textContent).toMatch(/^Version: \S/);
    expect(knapp('Ladda om appen').title).toContain('senaste versionen');
  });
});
