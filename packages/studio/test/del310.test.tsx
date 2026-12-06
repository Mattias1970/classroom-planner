// @vitest-environment jsdom
/**
 * Del 310 · Svepmenyn i Resultat ser ut som alla svepmenyer: genomskinliga ljusstrålar från menyns mitt som vidgas mot
 * hållen. Strålen fingret följer fylls; halvvägs lyser hållet (eller båda hållen mellan två) och valet görs när fingret
 * släpps — mellan två visas båda grupperna. Klassens individuella linjer visas med samma varv (medsols alla, motsols
 * snittet). Kapitelchippet med lånade delkapitel.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  bokFromImport, importeraResultat, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst,
  registreraPlanering, resetIdRaknare, sparaBok, tomStruktur, type KapitelVeckor, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';
import { STRALE_LYS, SVEP_TROSKEL, straleAndel, svepVal } from '../src/mobil/gester';
import { GRUPP_FARG } from '../src/mobil/Trend';
import { PeriodFilter } from '../src/PeriodFilter';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [{ id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10' }, { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12' }] },
}));
const NAMN = ['Anna Berg', 'Omar Ali', 'Pia Provlund', 'Ted Testsson', 'Örjan Övnegård', 'Ny Elevsson'];
/** Som Del 289: Anna Stigande, Omar och Örjan Riskzon, Pia, Ted och Ny Över målet; Ted och Örjan trendar nedåt. */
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
  s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla: 'socrative-exit', prov: 'E1', datum: '2026-10-21', rader: NAMN.map((namn) => ({ namn, poang: 8, maxPoang: 10 })) }).s;
  return laggInBamForslag(s, 'matematik');
}
const ONS = '2026-12-02';
const cirkel = (varv: number, steg = 24, r = 60, cx = 180, cy = 400) => Array.from({ length: Math.round(Math.abs(varv) * steg) + 1 }, (_, i) => {
  const v = (Math.sign(varv) * i * 2 * Math.PI) / steg;
  return { x: cx + r * Math.cos(v), y: cy + r * Math.sin(v) };
});

describe('Del 310 · svepets val', () => {
  it('ett håll inom 30° från upp, ner, fram och bakåt — mellan två båda, och inget innan fingret dragits långt nog', () => {
    expect([svepVal(0, -60), svepVal(0, 60), svepVal(60, 0), svepVal(-60, 0)]).toEqual([['upp'], ['ned'], ['fram'], ['bak']]);
    expect([svepVal(60, -30), svepVal(30, -60)]).toEqual([['fram'], ['upp']]);                       // 27° och 63°: fortfarande ett håll
    expect([svepVal(60, -60), svepVal(-60, -60), svepVal(60, 60), svepVal(-60, 60)]).toEqual([['upp', 'fram'], ['upp', 'bak'], ['ned', 'fram'], ['ned', 'bak']]);
    expect([svepVal(60, -40), svepVal(-40, 60)]).toEqual([['upp', 'fram'], ['ned', 'bak']]);           // 34° och 236°
    expect(svepVal(20, 20)).toEqual([]);
    expect(SVEP_TROSKEL).toBe(44);
  });

  it('hur långt längs strålen fingret har kommit — halvvägs lyser valet', () => {
    expect(STRALE_LYS).toBe(0.5);
    expect([straleAndel({ x: 0, y: -60 }, { x: 0, y: -124 }), straleAndel({ x: 0, y: -62 }, { x: 0, y: -124 }), straleAndel({ x: 10, y: -200 }, { x: 0, y: -124 }), straleAndel({ x: 0, y: 30 }, { x: 0, y: -124 })])
      .toEqual([60 / 124, 0.5, 1, 0]);
  });
});

describe('Del 310 · svepmenyn och klassens linjer i mobilen', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  let vibrationer: Array<number | number[]>;
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    vibrationer = [];
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (m: number | number[]) => { vibrationer.push(m); return true; } });
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 412 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 860 });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${ONS}T06:30:00Z`));
  });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); });
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const alla = (sel: string) => [...div.querySelectorAll(sel)] as HTMLElement[];
  const skicka = async (el: Element, typ: string, init: Record<string, unknown> = {}) => { await act(async () => { el.dispatchEvent(Object.assign(new Event(typ, { bubbles: true, cancelable: true }), init)); }); };
  const fram = async (ms: number) => { await act(async () => { vi.advanceTimersByTime(ms); }); };
  const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
  const kortet = () => q('button[aria-label="Läxförhör"]')!;
  const X = 200, Y = 420;
  const hall = async () => {
    act(() => { rot!.render(<Mobil s={bygg()} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '07:30' })} />); });
    await act(async () => { ([...q('[aria-label="Mobilmeny"]')!.querySelectorAll('button')].find((b) => b.textContent === 'Resultat') as HTMLElement).click(); });
    await skicka(kortet(), 'pointerdown', { clientX: X, clientY: Y, pointerId: 1 }); await fram(350);
  };
  const dra = async (dx: number, dy: number) => { await skicka(kortet(), 'pointermove', { clientX: X + dx, clientY: Y + dy, pointerId: 1 }); };
  const slapp = async () => { await skicka(kortet(), 'pointerup', { pointerId: 1 }); };
  const varv = async (riktning: 1 | -1) => {
    const fang = q('.mb-trend-fang')!;
    await skicka(fang, 'pointerdown', { clientX: 240, clientY: 400, pointerId: 2 });
    for (const p of cirkel(riktning)) await skicka(fang, 'pointermove', { clientX: p.x, clientY: p.y, pointerId: 2, buttons: 1 });
    await skicka(fang, 'pointerup', { clientX: 240, clientY: 400, pointerId: 2 });
  };

  it('hållen står längre ut, med en genomskinlig stråle från menyns mitt till vart och ett — som veckomenyn', async () => {
    await hall();
    const lage = () => Object.fromEntries(alla('.mb-svepval').map((x) => [x.classList[1], { x: parseFloat(x.style.left), y: parseFloat(x.style.top) }]));
    expect(lage()).toEqual({ upp: { x: X, y: Y - 124 }, ned: { x: X, y: Y + 124 }, fram: { x: X + 118, y: Y }, bak: { x: X - 118, y: Y } });
    const straler = q('.mb-svepmeny svg.mb-straler')!;
    expect([...straler.querySelectorAll('polygon.mb-strale')].map((p) => p.getAttribute('data-svep'))).toEqual(['upp', 'ned', 'fram', 'bak']);
    expect(straler.querySelectorAll('linearGradient')).toHaveLength(4);           // mellanlägenas strålar visas först när fingret följer dem
    // strålen uppåt börjar smal vid mitten och vidgas till hållets bredd (150 innan hållen har mätts)
    const pkt = (straler.querySelector('polygon[data-svep="upp"]')!.getAttribute('points') ?? '').split(' ').map((p) => p.split(',').map(Number));
    expect(Math.abs(pkt[0][0] - pkt[3][0])).toBeCloseTo(18, 0);
    expect(Math.abs(pkt[1][0] - pkt[2][0])).toBeCloseTo(150, 0);
    expect(q('.mb-svep-mitt')!.getAttribute('cx')).toBe(String(X));
    await skicka(kortet(), 'pointerup', { pointerId: 1 });
    // Fingret nära vänsterkanten: menyns mitt flyttas in så att hållet till vänster får plats — hållet väljs ändå av dragets riktning
    await skicka(kortet(), 'pointerdown', { clientX: 90, clientY: Y, pointerId: 3 }); await fram(350);
    expect(q('.mb-svep-mitt')!.getAttribute('cx')).toBe('190');
    expect(lage().bak).toEqual({ x: 72, y: Y });
    await skicka(kortet(), 'pointermove', { clientX: 20, clientY: Y, pointerId: 3 });
    expect(alla('.mb-svepval.over').map((x) => x.classList[1])).toEqual(['bak']);
  });

  it('man ska svepa så långt att man ser strålen: den fylls, och först halvvägs lyser hållet', async () => {
    await hall();
    await dra(0, -40);                                                              // en tredjedel av strålen
    expect(q('.mb-svepmeny svg.mb-straler')!.classList.contains('foljer')).toBe(true);
    expect(q('polygon.mb-strale.over')!.getAttribute('data-svep')).toBe('upp');
    expect(q('.mb-strale-fyll')).not.toBeNull();
    expect(alla('.mb-svepval.over')).toHaveLength(0);
    expect(vibrationer).toEqual([30]);
    await dra(0, -70);
    expect(alla('.mb-svepval.over').map((x) => x.classList[1])).toEqual(['upp']);
    expect(vibrationer).toEqual([30, 10]);
    await dra(0, -40);                                                              // tillbaka: hållet släcks
    expect(alla('.mb-svepval.over')).toHaveLength(0);
    await slapp();                                                                  // för kort — inget val, allt stängs
    expect([q('.mb-trend'), q('.mb-svepmeny')]).toEqual([null, null]);
  });

  it('mellan två håll växer en stråle mellan dem och båda ändarna lyser — när fingret släpps visas båda grupperna', async () => {
    await hall();
    await dra(60, -60);                                                             // mellan upp (Stigande) och fram (Över målet)
    // en stråle växer mellan de två hållen, och båda ändarna lyser
    expect(q('polygon.mb-strale.over')!.getAttribute('data-svep')).toBe('upp-fram');
    expect(q('polygon.mb-strale.mellan')).not.toBeNull();
    expect(alla('.mb-svepval.over').map((x) => x.classList[1])).toEqual(['upp', 'fram']);
    expect(q('.mb-svep-bada')!.textContent).toBe('båda');
    expect(q('.mb-svep-bada')!.classList.contains('over')).toBe(true);
    expect(q('[role="dialog"]')).toBeNull();                                        // inget valt förrän fingret släpps
    await slapp();
    const panel = q('[role="dialog"]')!;
    expect(panel.getAttribute('aria-label')).toBe('Läxförhör: Stigande och Över målet');
    expect(panel.querySelector('.mb-trend-rubrik-text b')!.textContent).toBe('↑ Stigande + → Över målet · 4 elever');
    expect([...panel.querySelectorAll('.mb-trend-gruppforklaring span')].map((s) => s.textContent)).toEqual(['↑ Stigande 1', '→ Över målet 3']);
    // varje grupps snitt i gruppens färg
    const linjer = [...panel.querySelectorAll('[data-grupp] > path.mb-trend-linje')] as SVGPathElement[];
    expect(linjer.map((l) => l.closest('[data-grupp]')!.getAttribute('data-grupp'))).toEqual(['uppgang', 'stabil']);
    expect(linjer.map((l) => l.style.stroke)).toEqual([GRUPP_FARG.uppgang, GRUPP_FARG.stabil].map((h) => `rgb(${parseInt(h.slice(1, 3), 16)}, ${parseInt(h.slice(3, 5), 16)}, ${parseInt(h.slice(5, 7), 16)})`));
    expect(alla('.mb-trend-val button[aria-pressed="true"]').map((b) => b.getAttribute('aria-label'))).toEqual(['Stigande, 1 elever', 'Över målet, 3 elever']);
    // samma varv som förut: medsols alla kurvor — eleverna ur båda grupperna
    await varv(1);
    expect(q('[role="dialog"] svg')!.getAttribute('data-lage')).toBe('alla');
    expect(alla('.mb-trend-elev')).toHaveLength(4);
    expect(vibrationer.slice(0, 3)).toEqual([30, 10, 20]);
  });

  it('”Trendar nedåt” och Riskzon delar elever — var och en visas en gång', async () => {
    await hall();
    await dra(-60, 60);                                                              // mellan ner och bakåt
    await slapp();
    expect(q('[role="dialog"]')!.getAttribute('aria-label')).toBe('Läxförhör: Trendar nedåt och Riskzon');
    expect(q('.mb-trend-rubrik-text b')!.textContent).toBe('↓ Trendar nedåt + ← Riskzon · 3 elever');   // Ted, Örjan och Omar
  });

  it('dras fingret tillbaka till mitten släcks hållet, och då stängs allt när fingret släpps', async () => {
    await hall();
    await dra(0, -90);
    expect(alla('.mb-svepval.over')).toHaveLength(1);
    await dra(5, -10);
    expect(alla('.mb-svepval.over')).toHaveLength(0);
    expect(q('.mb-strale-fyll')).toBeNull();
    await slapp();
    expect([q('.mb-trend'), q('.mb-svepmeny')]).toEqual([null, null]);
  });

  it('klassens individuella linjer: ett varv medsols visar dem, motsols bara snittet — i en färg och genomskinliga', async () => {
    await hall();
    await dra(0, -90); await slapp();
    await tryck(q('button[aria-label="Klassens snitt"]'));
    const svg = () => q('[role="dialog"] svg')!;
    const elevLinjer = () => alla('.mb-trend-klasselev');
    expect(elevLinjer()).toHaveLength(6);
    expect(svg().getAttribute('data-lage')).toBe('snitt');
    expect(svg().classList.contains('mb-trend-klass')).toBe(true);
    const snittD = () => elevLinjer().map((p) => p.getAttribute('d'));
    expect(new Set(snittD()).size).toBe(1);                                           // i snittläget ligger linjerna på snittet
    expect(q('.mb-trend-sist')!.textContent).toContain('ett varv medsols ger alla elever');
    await varv(1);
    expect(svg().getAttribute('data-lage')).toBe('alla');
    expect(svg().classList.contains('alla')).toBe(true);
    expect(new Set(snittD()).size).toBe(6);
    expect(elevLinjer().every((p) => p.getAttribute('style') === null)).toBe(true);   // samma färg för alla — ur stilmallen
    expect(q('.mb-trend-sist')!.textContent).toContain('alla elever · ett varv motsols ger snittet');
    expect(q('[role="dialog"]')!.textContent).not.toMatch(/Omar|Örjan|Anna/);          // klassens linjer bär inga namn
    await varv(-1);
    expect(svg().getAttribute('data-lage')).toBe('snitt');
    // knappen gör samma sak
    await tryck(q('button[aria-label="Visa alla kurvor"]'));
    expect(svg().getAttribute('data-lage')).toBe('alla');
  });
});

describe('Del 310 · kapitelchippet visar det planerade kapitlet', () => {
  it('Kap 7 + 10.1 — med alla delkapitel i planeringens ordning i titeln', () => {
    const div = document.createElement('div'); document.body.appendChild(div);
    const rot = createRoot(div);
    const kap: KapitelVeckor[] = [{ nr: 7, namn: 'Organisk kemi', veckaFran: 46, veckaTill: 51, lektioner: 14, delkapitel: ['10.1', '7.1', '7.2', '7.3', '7.4', '7.5', '7.6'], lanade: ['10.1'] }];
    act(() => { rot.render(<PeriodFilter periodText="" setPeriodText={() => {}} kapitel={kap} idag="2026-12-06" />); });
    const chip = [...div.querySelectorAll('.st-chips button')].find((b) => b.textContent?.startsWith('Kap'))!;
    expect(chip.textContent).toBe('Kap 7 + 10.1 v.46–51');
    expect(chip.getAttribute('title')).toBe('Organisk kemi · 10.1, 7.1–7.6 · 14 lektioner · v.46–51');
    act(() => rot.unmount());
  });
});
