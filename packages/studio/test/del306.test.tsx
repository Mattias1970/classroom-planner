// @vitest-environment jsdom
/**
 * Del 306 · Schemat: knipzoomen ett steg per 80 punkter (inte fem nivåer i en knipning), svep åt sidan i kalendern och
 * listan, schemamenyns strålar (geometrin). Resultat: reglaget läxa/exit i diagrammets panel. Bara förnamn i mobilen.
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
import { NYP_PX, STRALE_START_HALV, VRIDNING_START, nypSteg, sidsvep, stralePunkter, straleTraff, vrid } from '../src/mobil/gester';
import { veckovalLage } from '../src/mobil/NavMeny';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  // 40 lektioner, så att planeringen från läsårets start räcker in i december
  lektioner: { '3': Array.from({ length: 40 }, (_, i) => ({ id: i + 1, type: 'regular', avsnitt: `3.${i + 1} Avsnitt ${i + 1}`, del: 1, ett: '1–10' })) },
}));
/** Två elever heter Pia — namnen ska ändå bara vara förnamn. */
const NAMN = ['Anna Berg', 'Omar Ali', 'Pia Provlund', 'Pia Testsson', 'Örjan Övnegård', 'Ny Elevsson'];
/**
 * 8B Matematik, sex läxförhör (de fem senaste räknas): Anna stigande, Omar riskzon, Pia P stabil, Pia T stabil, Örjan
 * riskzon, Ny ojämn. Två exit tickets där Omar och Örjan är i riskzonen (40 %) och övriga över målet.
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
  for (const [prov, datum] of [['E1', '2026-11-18'], ['E2', '2026-11-25']]) {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla: 'socrative-exit', prov, datum, rader: NAMN.map((namn, i) => ({ namn, poang: i === 1 || i === 4 ? 4 : 9, maxPoang: 10 })) }).s;
  }
  return laggInBamForslag(s, 'matematik');
}
const ONS = '2026-12-02';

describe('Del 306 · gesterna (ren geometri)', () => {
  it('knipzoomen: ett steg först när fingrarna har flyttats 80 punkter — oavsett hur nära varandra de började', () => {
    expect(NYP_PX).toBe(80);
    expect(nypSteg(60, 139)).toBe(0);
    expect(nypSteg(60, 140)).toBe(1);
    expect(nypSteg(300, 220)).toBe(-1);
    expect(nypSteg(300, 221)).toBe(0);
    // en vanlig knipning från 60 till 260 punkter: två steg (förr, med 25 % per steg, blev det sex)
    let bas = 60; let steg = 0;
    for (let d = 60; d <= 260; d += 10) { const r = nypSteg(bas, d); if (r !== 0) { steg += 1; bas = d; } }
    expect(steg).toBe(2);
  });

  it('svep åt sidan: tydligt åt sidan och långt nog — en båge (början på ett varv) räknas inte', () => {
    expect(sidsvep(-80, 10)).toBe(1);                                            // åt vänster = nästa
    expect(sidsvep(80, -10)).toBe(-1);                                           // åt höger = föregående
    expect(sidsvep(-50, 0)).toBeNull();                                          // för kort
    expect(sidsvep(-80, 60)).toBeNull();                                         // lika mycket nedåt — det var en rullning
    let v = VRIDNING_START;
    for (let i = 0; i <= 14; i++) { const a = Math.PI + (i * Math.PI) / 14; v = vrid(v, 100 + 60 * Math.cos(a), 100 + 60 * Math.sin(a)).v; }
    expect(sidsvep(120, 0, v)).toBeNull();                                       // en halv cirkel med fingret
  });

  it('strålarna: smala vid fingret och lika breda som valet vid valet; fingret följer den stråle det ligger inom', () => {
    const start = { x: 180, y: 660 };
    const mal = [-1, 0, 1].map((steg) => ({ ...veckovalLage(start, steg as -1 | 0 | 1, 360), halv: 40 }));
    expect(mal.map((m) => [m.x, m.y])).toEqual([[80, 576], [180, 520], [280, 576]]);
    expect(veckovalLage({ x: 20, y: 60 }, -1, 360)).toEqual({ x: 60, y: 40 });   // valen hålls inom skärmen
    const p = stralePunkter(start, mal[1]);
    expect(p.map((q) => [Math.round(q.x), Math.round(q.y)])).toEqual([[189, 660], [220, 520], [140, 520], [171, 660]]);
    expect(Math.abs(p[0].x - p[3].x)).toBe(2 * STRALE_START_HALV);
    const halv = stralePunkter(start, mal[1], 0.5);
    expect(halv[1].y).toBe(590);
    expect(straleTraff(start, mal, { x: 183, y: 655 })).toBeNull();              // fingret har knappt rört sig
    expect(straleTraff(start, mal, { x: 180, y: 590 })).toEqual({ i: 1, andel: 0.5 });
    expect(straleTraff(start, mal, { x: 130, y: 618 })?.i).toBe(0);
    expect(straleTraff(start, mal, { x: 230, y: 618 })?.i).toBe(2);
    expect(straleTraff(start, mal, { x: 180, y: 700 })).toBeNull();              // åt andra hållet
    expect(straleTraff(start, mal, { x: 180, y: 400 })?.andel).toBe(1);          // förbi valet räknas som framme
  });
});

describe('Del 306 · mobilvyn', () => {
  let div: HTMLDivElement;
  let rot: ReturnType<typeof createRoot> | null = null;
  let vibrationer: Array<number | number[]> = [];
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    vibrationer = [];
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (m: number | number[]) => { vibrationer.push(m); return true; } });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${ONS}T06:30:00Z`));
  });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); });
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const alla = (sel: string) => [...div.querySelectorAll(sel)] as HTMLElement[];
  const skicka = async (el: Element, typ: string, init: Record<string, unknown> = {}) => { await act(async () => { el.dispatchEvent(Object.assign(new Event(typ, { bubbles: true, cancelable: true }), init)); }); };
  const fram = async (ms: number) => { await act(async () => { vi.advanceTimersByTime(ms); }); };
  const tryck = async (el: Element | null) => { await act(async () => { (el as HTMLElement).click(); }); };
  const nav = (text: string) => [...q('[aria-label="Mobilmeny"]')!.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLElement;
  const visa = () => { act(() => { rot!.render(<Mobil s={bygg()} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '07:30' })} />); }); };
  const rubrik = () => q('.mb-rubrik h1')!.textContent;
  const kalender = () => q('.mb-kalender')!;
  /** Ett finger dras från (x0, y0) till (x1, y1) i kalendern. */
  const drag = async (x0: number, y0: number, x1: number, y1: number, id = 1, primar = true) => {
    const k = kalender();
    await skicka(k, 'pointerdown', { pointerId: id, clientX: x0, clientY: y0, isPrimary: primar });
    for (let i = 1; i <= 6; i++) await skicka(k, 'pointermove', { pointerId: id, clientX: x0 + ((x1 - x0) * i) / 6, clientY: y0 + ((y1 - y0) * i) / 6 });
    await skicka(k, 'pointerup', { pointerId: id, clientX: x1, clientY: y1 });
  };
  const visaKalender = async (niva = 'v1') => {
    localStorage.setItem('cp.mobil.schematyp', JSON.stringify('kalender'));
    localStorage.setItem('cp.mobil.schemaniva', JSON.stringify(niva));
    visa();
    await tryck(nav('Schema'));
  };

  it('kalendern: svep åt vänster = nästa vecka, åt höger = förra; sidan glider in från det hållet, och ett pass under fingret öppnas inte', async () => {
    await visaKalender();
    expect(rubrik()).toBe('Vecka 49');
    await drag(260, 300, 160, 310);
    expect(rubrik()).toBe('Vecka 50');
    expect(q('.mb-kal-sida')!.classList.contains('mb-kal-fram')).toBe(true);
    await drag(100, 300, 220, 290);
    await drag(100, 300, 220, 290);
    expect(rubrik()).toBe('Vecka 48');
    expect(q('.mb-kal-sida')!.classList.contains('mb-kal-bak')).toBe(true);
    // ett svep som börjar på ett pass öppnar inte lektionen
    await tryck(q('.mb-veckomitt'));
    const pass = alla('.mb-ts-pass')[0];
    await skicka(pass, 'pointerdown', { pointerId: 4, clientX: 260, clientY: 300, isPrimary: true });
    for (let i = 1; i <= 6; i++) await skicka(pass, 'pointermove', { pointerId: 4, clientX: 260 - i * 20, clientY: 300 });
    await skicka(pass, 'pointerup', { pointerId: 4, clientX: 140, clientY: 300 });
    await tryck(pass);
    expect(q('[role="dialog"]')).toBeNull();
    expect(rubrik()).toBe('Vecka 50');
    // en dag i taget när kalendern visar en dag
    act(() => rot!.unmount()); rot = createRoot(div);
    await visaKalender('d1');
    expect(rubrik()).toBe('Onsdag 2 december');
    await drag(260, 300, 160, 300);
    expect(rubrik()).toBe('Torsdag 3 december');
  });

  it('knipzoomen: 85 punkter isär = en nivå (inte fem); nivån visas en kort stund mitt i kalendern; ett kvarglömt finger stör inte nästa knipning', async () => {
    await visaKalender();
    const k = kalender();
    await skicka(k, 'pointerdown', { pointerId: 7, clientX: 100, clientY: 300, isPrimary: true });
    await skicka(k, 'pointerdown', { pointerId: 8, clientX: 160, clientY: 300 });
    await skicka(k, 'pointermove', { pointerId: 8, clientX: 245, clientY: 300 });
    expect(k.getAttribute('data-niva')).toBe('d4');
    expect(q('.mb-kal-niva')!.textContent).toBe('4 dagar');
    await skicka(k, 'pointermove', { pointerId: 8, clientX: 300, clientY: 300 });   // 55 punkter till: inget nytt steg
    expect(k.getAttribute('data-niva')).toBe('d4');
    // fingret 8 släpps aldrig (händelsen försvann) — nästa gest börjar med ett nytt första finger och nollställer
    await skicka(k, 'pointerup', { pointerId: 7 });
    expect(vibrationer.filter((v) => v === 15)).toHaveLength(1);
    await skicka(k, 'pointerdown', { pointerId: 9, clientX: 200, clientY: 300, isPrimary: true });
    await skicka(k, 'pointerdown', { pointerId: 10, clientX: 100, clientY: 300 });
    await skicka(k, 'pointermove', { pointerId: 9, clientX: 285, clientY: 300 });
    expect(k.getAttribute('data-niva')).toBe('d3');
    // efter knipningen är ett finger kvar: det drar inte sidan åt sidan
    await skicka(k, 'pointerup', { pointerId: 10 });
    await skicka(k, 'pointermove', { pointerId: 9, clientX: 100, clientY: 300 });
    await skicka(k, 'pointerup', { pointerId: 9, clientX: 100, clientY: 300 });
    expect(k.getAttribute('data-niva')).toBe('d3');
    expect(rubrik()).toBe('Vecka 49');
    // tangentbordet: minus zoomar ut, pilarna bläddrar
    await skicka(k, 'keydown', { key: '-' });
    expect(k.getAttribute('data-niva')).toBe('d4');
    await skicka(k, 'keydown', { key: '+' });
    expect(k.getAttribute('data-niva')).toBe('d3');
  });

  it('listan: svep åt vänster = nästa vecka, åt höger = förra; en rullning uppåt byter inte vecka', async () => {
    visa();
    await tryck(nav('Schema'));
    const lista = q('.mb-schema-lista')!;
    const svep = async (x0: number, y0: number, x1: number, y1: number) => {
      await skicka(lista, 'touchstart', { touches: [{ clientX: x0, clientY: y0 }] });
      await skicka(lista, 'touchmove', { touches: [{ clientX: (x0 + x1) / 2, clientY: (y0 + y1) / 2 }] });
      await skicka(lista, 'touchend', { touches: [], changedTouches: [{ clientX: x1, clientY: y1 }] });
    };
    expect(rubrik()).toBe('Vecka 49');
    await svep(300, 400, 180, 410);
    expect(rubrik()).toBe('Vecka 50');
    await svep(100, 400, 230, 395);
    expect(rubrik()).toBe('Vecka 49');
    await svep(200, 500, 160, 300);
    expect(rubrik()).toBe('Vecka 49');
    // Del 307 · Säger släpphändelsen inte var fingret släpptes räknas platsen där det senast var — och inget går sönder
    await skicka(lista, 'touchstart', { touches: [{ clientX: 300, clientY: 400 }] });
    await skicka(lista, 'touchmove', { touches: [{ clientX: 170, clientY: 405 }] });
    await skicka(lista, 'touchend', { touches: [] });
    expect(rubrik()).toBe('Vecka 50');
    await skicka(lista, 'touchend', {});
    expect(rubrik()).toBe('Vecka 50');
  });

  it('diagrammets panel: reglaget läxa/exit byter typ med samma grupp och visning; nästa gång börjar det på kortets typ', async () => {
    visa();
    await tryck(nav('Resultat'));
    const kortet = q('.mb-trendyta[aria-label="Läxförhör"]')!;
    await skicka(kortet, 'pointerdown', { clientX: 90, clientY: 210, pointerId: 1 }); await fram(350);
    await skicka(kortet, 'pointermove', { clientX: 20, clientY: 210, pointerId: 1 });        // bakåt: riskzon
    await skicka(kortet, 'pointerup', { clientX: 20, clientY: 210, pointerId: 1 });
    const panel = () => q('.mb-trend.fast')!;
    expect(panel().getAttribute('aria-label')).toBe('Läxförhör: Riskzon');
    const reglage = () => panel().querySelector('[role="radiogroup"][aria-label="Visa i diagrammet"]')!;
    expect([...reglage().querySelectorAll('button')].map((b) => [b.textContent, b.getAttribute('aria-checked')])).toEqual([['Läxa', 'true'], ['Exit', 'false']]);
    expect(panel().querySelector('header small')!.textContent).toBe('Läxförhör 8B Matematik · Trendkluster: Riskzon');
    expect(reglage().closest('.mb-trend-typrad')).not.toBeNull();                 // Del 312 · längst ned, ovanför knapparna
    await tryck(panel().querySelector('[role="radio"][aria-label="Exit ticket"]'));
    expect(panel().getAttribute('aria-label')).toBe('Exit ticket: Riskzon');
    expect(panel().querySelector('.mb-trend-godkant')!.getAttribute('class')).toBe('mb-trend-godkant exit');
    expect(vibrationer).toContain(20);
    // till klassens snitt och tillbaka till läxförhör med fingret på reglaget
    await tryck([...panel().querySelectorAll('button')].find((b) => b.textContent === 'Klass')!);
    expect(panel().getAttribute('aria-label')).toBe('Exit ticket: klassens snitt');
    expect(panel().querySelector('header b')!.textContent).toBe('Exit ticket · klassens snitt');
    await skicka(reglage(), 'pointerdown', { clientX: 300 }); await skicka(reglage(), 'pointerup', { clientX: 240 });
    expect(panel().getAttribute('aria-label')).toBe('Läxförhör: klassens snitt');
    await tryck(panel().querySelector('[role="radio"][aria-label="Exit ticket"]'));
    await tryck(panel().querySelector('button[aria-label="Stäng trendkurvan"]'));
    expect(q('.mb-trend.fast')).toBeNull();
    await skicka(kortet, 'pointerdown', { clientX: 90, clientY: 210, pointerId: 2 }); await fram(350);
    expect(q('.mb-trend[role="status"]')!.getAttribute('aria-label')).toBe('Trendkurva för läxförhör');
  });

  it('bara förnamn: på skyltarna i diagrammet och när fingret hålls på dem — också när två heter likadant', async () => {
    visa();
    await tryck(nav('Resultat'));
    const kortet = q('.mb-trendyta[aria-label="Läxförhör"]')!;
    await skicka(kortet, 'pointerdown', { clientX: 90, clientY: 210, pointerId: 1 }); await fram(350);
    await skicka(kortet, 'pointermove', { clientX: 160, clientY: 210, pointerId: 1 });       // fram: över målet
    await skicka(kortet, 'pointerup', { clientX: 160, clientY: 210, pointerId: 1 });
    await tryck([...q('.mb-trend.fast')!.querySelectorAll('button')].find((b) => b.textContent === 'Alla')!);
    const skyltar = alla('.mb-trend-initialyta');
    expect(skyltar.map((g) => g.querySelector('text')!.textContent)).toEqual(['Ny', 'Pia', 'Pia']);
    expect(new Set(skyltar.map((g) => g.querySelector('rect')!.style.fill)).size).toBe(3);   // färgen skiljer dem åt
    expect(div.textContent).not.toContain('Provlund');
    expect(div.textContent).not.toContain('Testsson');
    const yta = skyltar[2].querySelector('rect')!;
    await skicka(yta, 'pointerdown', { clientX: 300, clientY: 380, pointerId: 5 }); await fram(350);
    expect(q('.mb-trend-namnbubbla')!.textContent).toBe('Pia');
  });
});
