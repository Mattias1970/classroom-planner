// @vitest-environment jsdom
/**
 * Del 301 · Diagrammen i mobilvyn: initialerna skyms inte av strecken och fingret på dem visar namnet, fingret på
 * veckodagen visar datumet och testet, den fasta panelen dras upp till tre fjärdedelar av skärmen, och gränsen för
 * godkänt är mörkgrön för läxförhören och ljusgrön för exit ticketsen.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  bokFromImport, importeraResultat, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, sparaBok,
  tomStruktur, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';
import { TREND_ANDEL_MAX, TREND_ANDEL_MIN, diagramHojd, trendAndel } from '../src/mobil/zoom';
import { placeraEtiketter } from '../src/mobil/Trend';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [{ id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10' }, { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12' }] },
}));
const NAMN = ['Anna Berg', 'Omar Ali', 'Pia Provlund', 'Ted Testsson', 'Örjan Övnegård', 'Ny Elevsson'];
/**
 * 8B Matematik, sex läxförhör (tisdagar 20/10–24/11; de fem senaste räknas). Poäng av 10 på de fem senaste:
 * Anna 5 6 7 8 9 (Stigande), Omar 5 4 5 4 5 (Riskzon), Pia 10 9 10 10 9 (Stabil), Ted 10 10 10 9 9 (Stabil, sjunker),
 * Örjan 8 7 6 5 4 (Riskzon, sjunker), Ny Elevsson 5 10 5 10 6 (Ojämn utveckling). Alla har 80 % på en exit ticket.
 */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  NAMN.forEach((namn, i) => { s = laggTillElev(s, { id: `e${i + 1}`, klassId: 'b', namn, grupp: 'A' }); });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 3, start: '08:25', slut: '09:15' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  const poang = [[5, 5, 6, 7, 8, 9], [5, 5, 4, 5, 4, 5], [10, 10, 9, 10, 10, 9], [10, 10, 10, 10, 9, 9], [8, 8, 7, 6, 5, 4], [10, 5, 10, 5, 10, 6]];
  for (let t = 0; t < 6; t++) {
    const datum = new Date(Date.UTC(2026, 9, 20 + 7 * t)).toISOString().slice(0, 10);
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla: 'socrative-laxforhor', prov: `L${t + 1}`, datum, rader: poang.map((p, i) => ({ namn: NAMN[i], poang: p[t], maxPoang: 10 })) }).s;
  }
  // en exit ticket, så att målet i Trendkluster är 70 % (lägsta kravet i urvalet)
  s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla: 'socrative-exit', prov: 'E1', datum: '2026-10-21', rader: NAMN.map((namn) => ({ namn, poang: 8, maxPoang: 10 })) }).s;
  return laggInBamForslag(s, 'matematik');
}
const ONS = '2026-12-02';


describe('Del 301 · panelens höjd', () => {
  it('överkanten dras mellan halva skärmen och tre fjärdedelar', () => {
    expect([TREND_ANDEL_MIN, TREND_ANDEL_MAX]).toEqual([0.5, 0.75]);
    expect([trendAndel(175, 700), trendAndel(0, 700), trendAndel(600, 700), trendAndel(280, 700), trendAndel(Number.NaN, 700), trendAndel(100, 0)])
      .toEqual([0.75, 0.75, 0.5, 0.6, 0.5, 0.5]);
  });

  it('diagrammet blir högre i samma mån som panelen — vid halva skärmen som förut', () => {
    const tel = { bredd: 360, hojd: 700 };
    expect(diagramHojd(0.5, tel, 150, 328, 208)).toBe(208);
    expect(diagramHojd(0.75, tel, 150, 328, 208)).toBe(375);
    expect(diagramHojd(0.55, tel, 150, 328, 208)).toBe(235);
    // ett brett fönster (datorn) ger aldrig ett lägre diagram
    expect(diagramHojd(0.75, { bredd: 1400, hojd: 700 }, 150, 328, 208)).toBe(208);
  });
});

describe('Del 301 · initialerna vid linjernas slut', () => {
  const grans = { xMax: 326, yMin: 18, yMax: 186 };
  it('lediga platser behålls; två linjer som slutar på samma ställe får initialerna bredvid varandra', () => {
    const p = placeraEtiketter([{ i: 0, x: 280, y: 100, w: 17 }, { i: 1, x: 280, y: 100, w: 17 }, { i: 2, x: 200, y: 150, w: 17 }], grans);
    expect([...p.entries()].sort((a, b) => a[0] - b[0])).toEqual([[0, { x: 280, y: 100 }], [1, { x: 300, y: 100 }], [2, { x: 200, y: 150 }]]);
  });

  it('ryms de inte bredvid varandra står de under (eller över) — ingen försvinner, och ingen skymmer en annan', () => {
    const p = placeraEtiketter([0, 1, 2, 3].map((i) => ({ i, x: 300, y: 100, w: 17 })), grans);
    expect(p.size).toBe(4);
    expect([...p.values()].map((v) => v.y).sort((a, b) => a - b)).toEqual([88, 100, 112, 124]);
    const lador = [...p.values()].map((v) => ({ x1: v.x, x2: v.x + 17, y1: v.y - 10, y2: v.y + 2 }));
    expect(lador.every((a, i) => lador.every((b, j) => i === j || a.x2 <= b.x1 || b.x2 <= a.x1 || a.y2 <= b.y1 || b.y2 <= a.y1))).toBe(true);
  });
});

/** Punkter längs en cirkel på skärmen (y växer nedåt): ökande vinkel = medsols. */
const cirkel = (varv: number, steg = 24, r = 60, cx = 180, cy = 400) => Array.from({ length: Math.round(Math.abs(varv) * steg) + 1 }, (_, i) => {
  const v = (Math.sign(varv) * i * 2 * Math.PI) / steg;
  return { x: cx + r * Math.cos(v), y: cy + r * Math.sin(v) };
});

describe('Del 301 · diagrammen i mobilvyn', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true });
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 360 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 700 });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${ONS}T06:30:00Z`));
  });
  afterEach(() => {
    if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 768 });
  });
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const alla = (sel: string) => [...div.querySelectorAll(sel)] as HTMLElement[];
  const skicka = async (el: Element, typ: string, init: Record<string, unknown> = {}) => { await act(async () => { el.dispatchEvent(Object.assign(new Event(typ, { bubbles: true, cancelable: true }), init)); }); };
  const fram = async (ms: number) => { await act(async () => { vi.advanceTimersByTime(ms); }); };
  const kortet = (namn = 'Läxförhör') => q(`button[aria-label="${namn}"]`)!;
  const hall = async (namn = 'Läxförhör') => {
    act(() => { rot!.render(<Mobil s={bygg()} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '07:30' })} />); });
    await act(async () => { ([...q('[aria-label="Mobilmeny"]')!.querySelectorAll('button')].find((b) => b.textContent === 'Resultat') as HTMLElement).click(); });
    await skicka(kortet(namn), 'pointerdown', { clientX: 90, clientY: 210, pointerId: 1 }); await fram(350);
  };
  /** Riskzon i den fasta panelen, med alla kurvor (ett varv medsols) — fingret släppt. */
  const riskzonAlla = async () => {
    await hall();
    await skicka(kortet(), 'pointermove', { clientX: 30, clientY: 210, pointerId: 1 });
    await skicka(kortet(), 'pointerup', { pointerId: 1 });                         // Del 310: valet görs när fingret släpps
    const fang = q('.mb-trend-fang')!;
    await skicka(fang, 'pointerdown', { clientX: 240, clientY: 400, pointerId: 2 });
    for (const p of cirkel(1)) await skicka(fang, 'pointermove', { clientX: p.x, clientY: p.y, pointerId: 2, buttons: 1 });
    await skicka(fang, 'pointerup', { clientX: 240, clientY: 400, pointerId: 2 });
  };
  const bubbla = () => q('.mb-trend-namnbubbla')?.textContent ?? null;

  it('gränsen för godkänt: mörkgrön för läxförhören, ljusgrön för exit ticketsen — också i förklaringen', async () => {
    await hall();
    expect(q('.mb-trend-godkant')!.getAttribute('class')).toBe('mb-trend-godkant lax');
    expect(q('.mb-trend-forklaring i.godkant')!.className).toBe('godkant lax');
    await skicka(kortet(), 'pointerup', { pointerId: 1 });
    await skicka(kortet('Exit ticket'), 'pointerdown', { clientX: 90, clientY: 210, pointerId: 2 }); await fram(350);
    expect(q('.mb-trend-godkant')!.getAttribute('class')).toBe('mb-trend-godkant exit');
    expect(q('.mb-trend-forklaring i.godkant')!.className).toBe('godkant exit');
  });

  it('initialerna ritas sist med vit kant, och fingret på dem visar namnet nedanför fingret', async () => {
    await riskzonAlla();
    expect(q('[role="dialog"] svg')!.getAttribute('data-lage')).toBe('alla');
    const etiketter = alla('.mb-trend-initialyta');
    expect(etiketter.map((g) => g.querySelector('text')!.textContent)).toEqual(['Omar', 'Örjan']);   // Del 305: förnamnen
    // initialerna ligger efter strecken i bilden, så att inga streck ritas ovanpå dem
    const svgBarn = [...q('[role="dialog"] svg')!.children];
    expect(svgBarn.indexOf(etiketter[0])).toBeGreaterThan(Math.max(...alla('.mb-trend-tillfalle, .mb-trend-vecka').map((l) => svgBarn.indexOf(l.closest('svg > *')!))));
    const yta = etiketter[1].querySelector('rect')!;
    await skicka(yta, 'pointerdown', { clientX: 300, clientY: 380, pointerId: 5 }); await fram(350);
    expect(bubbla()).toBe('Örjan');                                       // Del 306 · bara förnamnet
    expect(parseFloat(q('.mb-trend-namnbubbla')!.style.top)).toBeGreaterThan(380);
    await skicka(yta, 'pointerup', { pointerId: 5 });
    expect(bubbla()).toBeNull();
    expect(q('[role="dialog"]')).not.toBeNull();                                // panelen står kvar
    // glider fingret iväg är det inget håll
    await skicka(yta, 'pointerdown', { clientX: 300, clientY: 380, pointerId: 6 });
    await skicka(yta, 'pointermove', { clientX: 330, clientY: 380, pointerId: 6 }); await fram(350);
    expect(bubbla()).toBeNull();
  });

  it('fingret på veckodagen under kurvan visar dagen, datumet och testet', async () => {
    await riskzonAlla();
    const dag = alla('[role="dialog"] .mb-trend-etikett').filter((g) => !g.classList.contains('mb-trend-initialyta')).pop()!;
    await skicka(dag.querySelector('rect')!, 'pointerdown', { clientX: 320, clientY: 660, pointerId: 7 }); await fram(350);
    expect(bubbla()).toBe('tisdag 24/11 · L6');
    expect(q('.mb-trend-namnbubbla')!.classList.contains('over')).toBe(true);    // nära skärmens nederkant: ovanför fingret
  });

  it('handtaget i överkanten: piltangent, tryck och drag ändrar höjden upp till tre fjärdedelar — och telefonen minns den', async () => {
    await riskzonAlla();
    const panel = () => q('[role="dialog"]')!;
    const handtag = () => q('[role="slider"][aria-label="Diagrammets höjd"]')!;
    const vy = () => q('[role="dialog"] svg')!.getAttribute('viewBox');
    expect(handtag().getAttribute('aria-valuenow')).toBe('50');
    expect(panel().style.height).toBe('');
    expect(vy()).toBe('0 0 328 208');
    await act(async () => { handtag().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); });
    expect(handtag().getAttribute('aria-valuenow')).toBe('55');
    expect(panel().style.height).toBe('385px');
    // ett tryck: tre fjärdedelar
    await skicka(handtag(), 'pointerdown', { clientX: 180, clientY: 300, pointerId: 8 }); await skicka(handtag(), 'pointerup', { clientX: 180, clientY: 301, pointerId: 8 });
    expect(handtag().getAttribute('aria-valuenow')).toBe('75');
    expect(panel().style.height).toBe('525px');
    expect(vy()).toBe('0 0 328 375');
    expect(JSON.parse(localStorage.getItem('cp.mobil.trendhojd')!)).toBe(0.75);
    // drag nedåt till y = 280: 60 % — längre än halva skärmen går inte
    await skicka(handtag(), 'pointerdown', { clientX: 180, clientY: 175, pointerId: 9 });
    await skicka(handtag(), 'pointermove', { clientX: 180, clientY: 280, pointerId: 9 });
    expect(handtag().getAttribute('aria-valuenow')).toBe('60');
    await skicka(handtag(), 'pointermove', { clientX: 180, clientY: 690, pointerId: 9 });
    await skicka(handtag(), 'pointerup', { clientX: 180, clientY: 690, pointerId: 9 });
    expect(handtag().getAttribute('aria-valuenow')).toBe('50');
    // ett tryck när den redan är tre fjärdedelar ger hälften igen
    await skicka(handtag(), 'pointerdown', { clientX: 180, clientY: 350, pointerId: 10 }); await skicka(handtag(), 'pointerup', { clientX: 180, clientY: 350, pointerId: 10 });
    await skicka(handtag(), 'pointerdown', { clientX: 180, clientY: 175, pointerId: 11 }); await skicka(handtag(), 'pointerup', { clientX: 180, clientY: 175, pointerId: 11 });
    expect(handtag().getAttribute('aria-valuenow')).toBe('50');
    // draget stänger inte panelen och byter inte visning
    expect(panel()).not.toBeNull();
    expect(q('[role="dialog"] svg')!.getAttribute('data-lage')).toBe('alla');
  });
});
