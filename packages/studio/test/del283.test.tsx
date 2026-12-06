// @vitest-environment jsdom
/**
 * Del 283 · Extra startstöd visar elevernas initialer. Namnet visas så länge fingret hålls kvar på initialerna.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  anonymisera, bokFromImport, importeraResultat, initialer, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilDag, registreraPlanering,
  resetIdRaknare, sparaBok, tomStruktur, unikaInitialer, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [{ id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10' }, { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12' }] },
}));
/** 8B Matematik ons 08:25–09:15. Omar Ali och Olle Andersson är i Riskzon (samma initialer), Pia Provlund är stabil. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  for (const [id, namn] of [['e1', 'Omar Ali'], ['e2', 'Olle Andersson'], ['e3', 'Pia Provlund']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 3, start: '08:25', slut: '09:15' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  const imp = (prov: string, datum: string, p: number[]) => {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla: 'socrative-exit', prov, datum, rader: [
      { namn: 'Omar Ali', poang: p[0], maxPoang: 10 }, { namn: 'Olle Andersson', poang: p[1], maxPoang: 10 }, { namn: 'Pia Provlund', poang: p[2], maxPoang: 10 }] }).s;
  };
  imp('E1', '2026-11-23', [3, 4, 9]); imp('E2', '2026-11-25', [4, 3, 10]); imp('E3', '2026-11-30', [2, 2, 10]);
  return laggInBamForslag(s, 'matematik');
}
const ONS = '2026-12-02';

describe('Del 283 · initialer', () => {
  it('förnamnets och efternamnets första bokstav; fler bokstäver ur efternamnet när två elever annars får samma', () => {
    expect([initialer('Omar Ali'), initialer('anna-karin berg'), initialer('Berg, Anna'), initialer('Ödön von Horváth'), initialer('Omar'), initialer('')]).toEqual(['OA', 'AB', 'AB', 'ÖH', 'Om', '']);
    expect(unikaInitialer(['Omar Ali', 'Pia Provlund'])).toEqual(['OA', 'PP']);
    expect(unikaInitialer(['Omar Ali', 'Olle Andersson', 'Pia Provlund'])).toEqual(['OAl', 'OAn', 'PP']);
    expect(unikaInitialer(['Anna Berg', 'Alva Bergman', 'Arvid Bergström'])).toEqual(['ABerg', 'ABergm', 'ABergs']);
    expect(unikaInitialer([])).toEqual([]);
  });

  it('dagens pass bär initialerna för eleverna i startstödet — i anonymt läge elevens nummer', () => {
    const s = bygg();
    expect(mobilDag(s, 'la', ONS)[0].startstod).toEqual([{ elevId: 'e2', namn: 'Olle Andersson', initialer: 'OAn' }, { elevId: 'e1', namn: 'Omar Ali', initialer: 'OAl' }]);
    const anonyma = mobilDag(anonymisera(s), 'la', ONS)[0].startstod;
    expect(anonyma.map((e) => e.namn).every((n) => /^Elev \d\d$/.test(n))).toBe(true);
    expect(anonyma.map((e) => e.initialer).every((i) => /^E\d\d$/.test(i))).toBe(true);
  });
});

describe('Del 283 · håll fingret på initialerna', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${ONS}T06:30:00Z`));
  });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); });
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const skicka = async (el: Element, typ: string, init: Record<string, unknown> = {}) => { await act(async () => { el.dispatchEvent(Object.assign(new Event(typ, { bubbles: true, cancelable: true }), init)); }); };
  const fram = async (ms: number) => { await act(async () => { vi.advanceTimersByTime(ms); }); };
  /** Del 287 · Namnet står i en bubbla nedanför fingret — initialerna står kvar på knappen. */
  const bubbla = () => q('.mb-namnbubbla')?.textContent ?? null;
  const oppna = async () => {
    act(() => { rot!.render(<Mobil s={bygg()} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '07:30' })} />); });
    await act(async () => { ([...div.querySelectorAll('button')].find((b) => b.textContent === 'Visa tavlan och grupperna') as HTMLElement).click(); });
    return [...q('[aria-label="Extra startstöd"]')!.querySelectorAll('button')] as HTMLButtonElement[];
  };

  it('initialerna visas; efter ett kort håll visas namnet, och när fingret släpps initialerna igen', async () => {
    const knappar = await oppna();
    expect(knappar.map((b) => b.textContent)).toEqual(['OAn', 'OAl']);
    expect(knappar[0].title).toBe('Håll fingret på initialerna för att se förnamnet');
    expect(q('[aria-label="Extra startstöd"]')!.textContent).not.toContain('Andersson');
    await skicka(knappar[0], 'pointerdown');
    await fram(200);
    expect(bubbla()).toBeNull();                                                // ett kort tryck visar inget
    await fram(150);
    expect(bubbla()).toBe('Olle');                                         // Del 306 · bara förnamnet
    expect(knappar.map((b) => b.textContent)).toEqual(['OAn', 'OAl']);          // initialerna står kvar under fingret
    expect(knappar[0].getAttribute('aria-label')).toBe('Olle');
    expect(div.querySelectorAll('.mb-namnbubbla')).toHaveLength(1);             // bara den man håller på
    await skicka(knappar[0], 'pointerup');
    expect(bubbla()).toBeNull();
  });

  it('ett kort tryck, ett finger som dras därifrån och en rullning visar inget namn; långt tryck ger ingen meny', async () => {
    const knappar = await oppna();
    await skicka(knappar[1], 'pointerdown'); await fram(100); await skicka(knappar[1], 'pointerup'); await fram(400);
    expect(bubbla()).toBeNull();
    await skicka(knappar[1], 'pointerdown'); await fram(100); await skicka(knappar[1], 'pointercancel'); await fram(400);   // sidan började rullas
    expect(bubbla()).toBeNull();
    await skicka(knappar[1], 'pointerdown'); await fram(350);
    expect(bubbla()).toBe('Omar');
    // React lyssnar på pointerout för onPointerLeave
    await skicka(knappar[1], 'pointerout', { relatedTarget: document.body });
    expect(bubbla()).toBeNull();
    const meny = new Event('contextmenu', { bubbles: true, cancelable: true });
    await act(async () => { knappar[1].dispatchEvent(meny); });
    expect(meny.defaultPrevented).toBe(true);
  });

  it('med tangentbord: mellanslag hålls nere för namnet', async () => {
    const knappar = await oppna();
    await skicka(knappar[0], 'keydown', { key: ' ' });
    expect(bubbla()).toBe('Olle');                                         // Del 306 · bara förnamnet
    await skicka(knappar[0], 'keyup', { key: ' ' });
    expect(bubbla()).toBeNull();
  });

  it('med reglaget av visas bara antalet', async () => {
    localStorage.setItem('cp.mobil.larm', JSON.stringify({ visaNamn: false }));
    await oppna();
    expect(q('[aria-label="Extra startstöd"]')!.textContent).toBe('Ge extra startstödRiskzon i Matematik2 elever · initialerna är dolda');
    expect(q('[aria-label="Extra startstöd"] button')).toBeNull();
  });
});
