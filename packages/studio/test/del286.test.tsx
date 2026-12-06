// @vitest-environment jsdom
/**
 * Del 286 · Håll fingret på Läxförhör eller Exit ticket i mobilvyn: klassens trendkurva visas på skärmens
 * undre halva, med en tunn grön linje för godkänt.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  MOBIL_TREND_ANTAL, anonymisera, bokFromImport, importeraResultat, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilResultat, mobilTrend,
  registreraPlanering, resetIdRaknare, sparaBok, tomStruktur, type ResultatKalla, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';
import { trendSkala, trendTypFor } from '../src/mobil/Trend';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [{ id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10' }, { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12' }] },
}));
/** 8B Matematik ons 08:25–09:15 med tio läxförhör och tre exit tickets; 8A har ett eget läxförhör som inte ska räknas. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillKlass(s, { id: 'a', tjanstId: 'tj', namn: '8A' });
  for (const [id, namn] of [['e1', 'Omar Ali'], ['e2', 'Anna Berg'], ['e3', 'Pia Provlund']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillElev(s, { id: 'x1', klassId: 'a', namn: 'Ted Testsson', grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 3, start: '08:25', slut: '09:15' }] });
  s = laggTillAmne(s, { id: 'maA', klassId: 'a', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 4, start: '08:25', slut: '09:15' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  const imp = (kalla: ResultatKalla, prov: string, datum: string, p: number[]) => {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla, prov, datum, rader: [
      { namn: 'Omar Ali', poang: p[0], maxPoang: 10 }, { namn: 'Anna Berg', poang: p[1], maxPoang: 10 }, { namn: 'Pia Provlund', poang: p[2], maxPoang: 10 }] }).s;
  };
  // Läxförhör L1–L10: snitten 60, 70, 73, 80, 83, 87, 90, 93, 97, 100
  const lax = [[5, 6, 7], [6, 7, 8], [7, 7, 8], [8, 8, 8], [8, 8, 9], [8, 9, 9], [9, 9, 9], [9, 9, 10], [9, 10, 10], [10, 10, 10]];
  // ett läxförhör i veckan, tisdagar 22/9–24/11
  const tisdag = (i: number) => new Date(Date.UTC(2026, 8, 22 + 7 * i)).toISOString().slice(0, 10);
  lax.forEach((p, i) => imp('socrative-laxforhor', `L${i + 1}`, tisdag(i), p));
  imp('socrative-exit', 'E1', '2026-11-23', [3, 4, 9]); imp('socrative-exit', 'E2', '2026-11-25', [4, 3, 10]); imp('socrative-exit', 'E3', '2026-11-30', [8, 8, 10]);
  s = importeraResultat(s, { klassId: 'a', amneId: 'maA', kalla: 'socrative-laxforhor', prov: 'L1', datum: '2026-11-02', rader: [{ namn: 'Ted Testsson', poang: 1, maxPoang: 10 }] }).s;
  return laggInBamForslag(s, 'matematik');
}
const ONS = '2026-12-02';

describe('Del 286 · klassens snitt test för test', () => {
  it('de åtta senaste läxförhören, äldst först, med gränsen 90 %; exit tickets med gränsen 70 %', () => {
    const s = bygg();
    const lax = mobilTrend(s, 'b', 'maB', 'socrative-laxforhor');
    expect(MOBIL_TREND_ANTAL).toBe(8);
    expect(lax.krav).toBe(90);
    expect(lax.punkter.map((p) => p.prov)).toEqual(['L3', 'L4', 'L5', 'L6', 'L7', 'L8', 'L9', 'L10']);
    expect(lax.punkter.map((p) => p.snitt)).toEqual([73, 80, 83, 87, 90, 93, 97, 100]);
    expect(lax.punkter.every((p) => p.antal === 3)).toBe(true);
    const exit = mobilTrend(s, 'b', 'maB', 'socrative-exit');
    expect(exit.krav).toBe(70);
    expect(exit.punkter).toEqual([{ prov: 'E1', datum: '2026-11-23', snitt: 53, antal: 3 }, { prov: 'E2', datum: '2026-11-25', snitt: 57, antal: 3 }, { prov: 'E3', datum: '2026-11-30', snitt: 87, antal: 3 }]);
    expect(mobilTrend(s, 'b', 'maB', 'socrative-laxforhor', 3).punkter.map((p) => p.prov)).toEqual(['L8', 'L9', 'L10']);
  });

  it('bara klassens egna resultat räknas, en klass utan test får en tom kurva, och resultatsidan bär kurvorna', () => {
    const s = bygg();
    expect(mobilTrend(s, 'a', 'maA', 'socrative-laxforhor').punkter).toEqual([{ prov: 'L1', datum: '2026-11-02', snitt: 10, antal: 1 }]);
    expect(mobilTrend(s, 'a', 'maA', 'socrative-exit').punkter).toEqual([]);
    const r = mobilResultat(s, 'b', 'maB');
    expect(r.trend.laxforhor).toEqual(mobilTrend(s, 'b', 'maB', 'socrative-laxforhor'));
    expect(r.trend.exit.punkter).toHaveLength(3);
  });

  it('anonymt läge ger samma kurva — den bär inga namn', () => {
    const s = bygg();
    expect(mobilTrend(anonymisera(s), 'b', 'maB', 'socrative-laxforhor')).toEqual(mobilTrend(s, 'b', 'maB', 'socrative-laxforhor'));
    expect(JSON.stringify(mobilTrend(s, 'b', 'maB', 'socrative-exit'))).not.toMatch(/Omar|Berg|Provlund/);
  });

  it('skalan går alltid till 100 % och rymmer både lägsta snittet och godkäntgränsen', () => {
    expect(trendSkala([73, 80, 100], 90)).toEqual({ min: 60, steg: 10, streck: [60, 70, 80, 90, 100] });
    expect(trendSkala([95, 97], 90)).toEqual({ min: 80, steg: 10, streck: [80, 90, 100] });
    expect(trendSkala([53, 57, 87], 70)).toEqual({ min: 40, steg: 20, streck: [40, 60, 80, 100] });
    expect(trendSkala([10], 90)).toEqual({ min: 0, steg: 25, streck: [0, 25, 50, 75, 100] });
    expect(trendSkala([], 70).min).toBe(60);
  });

  it('raderna på tavlan känns igen som läxförhör eller exit ticket', () => {
    expect([trendTypFor('📱 Läxförhör'), trendTypFor('🎫 Exit ticket'), trendTypFor('Exit  Ticket'), trendTypFor('✏️ Arbete'), trendTypFor('Kort repetition')])
      .toEqual(['socrative-laxforhor', 'socrative-exit', 'socrative-exit', null, null]);
  });
});

describe('Del 286 · håll fingret på Läxförhör eller Exit ticket', () => {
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
  const knapp = (text: string) => [...div.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLElement;
  const skicka = async (el: Element, typ: string, init: Record<string, unknown> = {}) => { await act(async () => { el.dispatchEvent(Object.assign(new Event(typ, { bubbles: true, cancelable: true }), init)); }); };
  const fram = async (ms: number) => { await act(async () => { vi.advanceTimersByTime(ms); }); };
  const visa = (s: Struktur = bygg()) => { act(() => { rot!.render(<Mobil s={s} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '07:30' })} />); }); };
  const tillResultat = async () => {
    visa();
    await act(async () => { ([...q('[aria-label="Mobilmeny"]')!.querySelectorAll('button')].find((b) => b.textContent === 'Resultat') as HTMLElement).click(); });
    await act(async () => { const v = q('select[aria-label="Klass"]') as HTMLSelectElement; v.value = 'b'; v.dispatchEvent(new Event('change', { bubbles: true })); });
  };

  it('Läxförhör: efter ett kort håll visas kurvan med åtta punkter och godkäntlinjen på 90 %; släpps fingret försvinner den', async () => {
    await tillResultat();
    const kort = q('button[aria-label="Läxförhör"]')!;
    expect(kort.title).toBe('Håll fingret kvar för klassens trendkurva. Dra sedan upp, ner, fram eller bakåt för en grupp — mellan två för båda — och släpp.');
    expect(div.textContent).toContain('Håll fingret på Läxförhör eller Exit ticket för klassens trendkurva.');
    expect(q('.mb-trend')).toBeNull();
    await skicka(kort, 'pointerdown');
    await fram(200);
    expect(q('.mb-trend')).toBeNull();                                          // ett kort tryck visar inget
    await fram(150);
    const panel = q('[aria-label="Trendkurva för läxförhör"]')!;
    expect(panel.querySelector('header')!.textContent).toBe('Läxförhör · klassens snitt8B Matematik · de 8 senaste');
    expect(panel.querySelectorAll('.mb-trend-punkt')).toHaveLength(8);
    expect([...panel.querySelectorAll('.mb-trend-varde')].map((t) => t.textContent)).toEqual(['73', '80', '83', '87', '90', '93', '97', '100']);
    expect(panel.querySelectorAll('.mb-trend-godkant')).toHaveLength(1);
    expect(panel.querySelector('.mb-trend-godkant')!.getAttribute('data-krav')).toBe('90');
    expect(panel.querySelector('.mb-trend-forklaring')!.textContent).toBe('Snitt %Godkänt 90 %Ny vecka');
    expect(panel.querySelector('.mb-trend-sist')!.textContent).toBe('Senaste: L10 · tis 24/11 · 100 % · 3 elever');
    expect(panel.querySelector('svg')!.getAttribute('aria-label')).toBe('Klassens snitt på de 8 senaste läxförhören: 73, 80, 83, 87, 90, 93, 97, 100 procent. Godkänt från 90 procent.');
    expect(kort.getAttribute('aria-pressed')).toBe('true');
    await skicka(kort, 'pointerup');
    expect(q('.mb-trend')).toBeNull();
    expect(kort.getAttribute('aria-pressed')).toBe('false');
  });

  it('godkäntlinjen ligger på rätt höjd: mellan punkterna under och över gränsen', async () => {
    await tillResultat();
    await skicka(q('button[aria-label="Läxförhör"]')!, 'pointerdown'); await fram(350);
    const y = (el: Element, a: string) => Number(el.getAttribute(a));
    const linje = y(q('.mb-trend-godkant')!, 'y1');
    const punkter = [...div.querySelectorAll('.mb-trend-punkt')].map((c) => y(c, 'cy'));
    expect(punkter[3]).toBeGreaterThan(linje);                                  // 87 % ligger under linjen (större y)
    expect(punkter[4]).toBeCloseTo(linje, 5);                                   // 90 % ligger på linjen
    expect(punkter[5]).toBeLessThan(linje);                                     // 93 % ligger över
  });

  it('Exit ticket har sin egen kurva med gränsen 70 %; ett kort tryck eller en rullning visar ingenting', async () => {
    await tillResultat();
    const kort = q('button[aria-label="Exit ticket"]')!;
    await skicka(kort, 'pointerdown'); await fram(100); await skicka(kort, 'pointerup'); await fram(400);
    expect(q('.mb-trend')).toBeNull();
    await skicka(kort, 'pointerdown'); await fram(100); await skicka(kort, 'pointercancel'); await fram(400);   // sidan började rullas
    expect(q('.mb-trend')).toBeNull();
    await skicka(kort, 'pointerdown'); await fram(350);
    const panel = q('[aria-label="Trendkurva för exit ticket"]')!;
    expect(panel.querySelector('.mb-trend-godkant')!.getAttribute('data-krav')).toBe('70');
    expect([...panel.querySelectorAll('.mb-trend-varde')].map((t) => t.textContent)).toEqual(['53', '57', '87']);
    expect(panel.querySelector('header')!.textContent).toContain('de 3 senaste');
    const meny = Object.assign(new Event('contextmenu', { bubbles: true, cancelable: true }));
    await act(async () => { kort.dispatchEvent(meny); });
    expect(meny.defaultPrevented).toBe(true);                                   // långt tryck ger ingen meny
    await skicka(kort, 'pointerup');
    expect(q('.mb-trend')).toBeNull();
  });

  it('tangentbordet: mellanslag hållet visar kurvan, släppt döljer den', async () => {
    await tillResultat();
    const kort = q('button[aria-label="Läxförhör"]')!;
    await skicka(kort, 'keydown', { key: ' ' });
    expect(q('.mb-trend')).not.toBeNull();
    await skicka(kort, 'keyup', { key: ' ' });
    expect(q('.mb-trend')).toBeNull();
  });

  it('när lektionen börjar: håll fingret på Läxförhör eller Exit ticket på tavlan — kurvan gäller passets klass och ämne', async () => {
    visa();
    await act(async () => { knapp('Visa tavlan och grupperna').click(); });
    const rader = [...div.querySelectorAll('.mb-tavla-trend')] as HTMLElement[];
    expect(rader.map((r) => trendTypFor(r.textContent ?? ''))).toEqual(['socrative-laxforhor', 'socrative-exit']);
    expect(rader[0].getAttribute('aria-label')).toContain('håll för att se klassens trendkurva');
    await skicka(rader[1], 'pointerdown'); await fram(350);
    const panel = q('[aria-label="Trendkurva för exit ticket"]')!;
    expect(panel.querySelector('header')!.textContent).toBe('Exit ticket · klassens snitt8B Matematik · de 3 senaste');
    expect(panel.querySelector('.mb-trend-godkant')!.getAttribute('data-krav')).toBe('70');
    await skicka(rader[1], 'pointerup');
    expect(q('.mb-trend')).toBeNull();
    await skicka(rader[0], 'pointerdown'); await fram(350);
    expect(q('[aria-label="Trendkurva för läxförhör"]')!.querySelectorAll('.mb-trend-punkt')).toHaveLength(8);
  });

  it('en klass utan exit tickets får ett besked i stället för en tom kurva', async () => {
    visa();
    await act(async () => { ([...q('[aria-label="Mobilmeny"]')!.querySelectorAll('button')].find((b) => b.textContent === 'Resultat') as HTMLElement).click(); });
    await act(async () => { const v = q('select[aria-label="Klass"]') as HTMLSelectElement; v.value = 'a'; v.dispatchEvent(new Event('change', { bubbles: true })); });
    await skicka(q('button[aria-label="Exit ticket"]')!, 'pointerdown'); await fram(350);
    const panel = q('[aria-label="Trendkurva för exit ticket"]')!;
    expect(panel.textContent).toContain('Inga exit tickets är inlästa för 8A Matematik.');
    expect(panel.querySelector('svg')).toBeNull();
    await skicka(q('button[aria-label="Exit ticket"]')!, 'pointerup');
    await skicka(q('button[aria-label="Läxförhör"]')!, 'pointerdown'); await fram(350);
    expect(q('.mb-trend header')!.textContent).toContain('1 läxförhör');
    expect(div.querySelectorAll('.mb-trend-punkt')).toHaveLength(1);
    expect(div.querySelector('.mb-trend-linje')).toBeNull();
  });
});
