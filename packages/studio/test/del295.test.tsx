// @vitest-environment jsdom
/**
 * Del 295 · Knipzoom på diagrammen, liggande diagram när telefonen vrids, och resultatvyerna som öppnas med fokus på
 * det aktuella ämnet (Matematik eller NO-ämnet som läses) och dess aktiva kapitel.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  aktivtKapitel, bokFromImport, importeraResultat, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilGruppTrend, mobilResultat, mobilTrend,
  registreraPlanering, resetIdRaknare, resultatFokus, sparaBok, tomStruktur, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';
import { Trendpanel } from '../src/mobil/Trend';
import { MAX_ZOOM, diagramBredd, nypVy, skarmTillVy, useLiggande } from '../src/mobil/zoom';
import { useMobilLage } from '../src/mobil/lage';
import { App } from '../src/App';

const bok = (id: string, titel: string, kapitel: Record<string, number>) => bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id, titel, förlag: 'Liber', ämne: titel, årskurs: 8, kapitelMeta: Object.fromEntries(Object.keys(kapitel).map((k) => [k, { name: `Kapitel ${k}`, col: '#2f5aa8' }])) },
  lektioner: Object.fromEntries(Object.entries(kapitel).map(([k, n]) => [k, Array.from({ length: n }, (_, i) => ({ id: Number(k) * 100 + i + 1, type: 'regular', avsnitt: `${k}.${i + 1} Avsnitt`, del: 1, ett: '1–10' }))])),
}));
const NAMN = ['Omar Ali', 'Anna Berg', 'Pia Provlund'];

/**
 * 8B från måndag 23/11: Matematik mån och ons 08:25–09:15 (kapitel 3 har fyra lektioner: 23/11, 25/11, 30/11, 2/12),
 * Kemi tis 10:00–11:00, och Biologi tor 10:00–11:00 med en enda lektion (26/11) — avslutad.
 * Resultat: Matematik ”Läxförhör 2.4” (18/11), ”Läxförhör 3.1” (23/11), ”Läxförhör 3.2” (25/11), ”Exit 3.2” (25/11);
 * Kemi ”L1” (24/11, ingen kapitelkod); Biologi ”Läxförhör 1.1” (26/11).
 */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-23', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, bok('ma', 'Matematik', { '3': 4, '4': 30 }));
  s = sparaBok(s, bok('ke', 'Kemi', { '1': 30 }));
  s = sparaBok(s, bok('bi', 'Biologi', { '1': 1 }));
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma/NO' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  NAMN.forEach((namn, i) => { s = laggTillElev(s, { id: `e${i + 1}`, klassId: 'b', namn, grupp: 'A' }); });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '08:25', slut: '09:15' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  s = laggTillAmne(s, { id: 'keB', klassId: 'b', namn: 'Kemi', bokId: 'ke', schema: [{ dag: 2, start: '10:00', slut: '11:00' }] });
  s = laggTillAmne(s, { id: 'biB', klassId: 'b', namn: 'Biologi', bokId: 'bi', schema: [{ dag: 4, start: '10:00', slut: '11:00' }] });
  for (const [id, amneId, bokId] of [['pm', 'maB', 'ma'], ['pk', 'keB', 'ke'], ['pb', 'biB', 'bi']]) s = registreraPlanering(s, { id, amneId, bokId, skapad: '2026-11-01' });
  const imp = (amneId: string, kalla: 'socrative-laxforhor' | 'socrative-exit', prov: string, datum: string, p: number[]) => {
    s = importeraResultat(s, { klassId: 'b', amneId, kalla, prov, datum, rader: NAMN.map((namn, i) => ({ namn, poang: p[i], maxPoang: 10 })) }).s;
  };
  imp('maB', 'socrative-laxforhor', 'Läxförhör 2.4', '2026-11-18', [10, 10, 10]);
  imp('maB', 'socrative-laxforhor', 'Läxförhör 3.1', '2026-11-23', [4, 9, 10]);
  imp('maB', 'socrative-laxforhor', 'Läxförhör 3.2', '2026-11-25', [5, 9, 10]);
  imp('maB', 'socrative-exit', 'Exit 3.2', '2026-11-25', [4, 8, 10]);
  imp('keB', 'socrative-laxforhor', 'L1', '2026-11-24', [7, 8, 9]);
  imp('biB', 'socrative-laxforhor', 'Läxförhör 1.1', '2026-11-26', [9, 9, 9]);
  return laggInBamForslag(s, 'matematik');
}
const ONS = '2026-12-02';

describe('Del 295 · resultatens fokus', () => {
  it('lektionen nu, eller senast i dag, annars nästa — med ämnets aktiva kapitel', () => {
    const s = bygg();
    expect(resultatFokus(s, ONS, '07:30')).toEqual({ klassId: 'b', amneId: 'maB', kapitel: 3, varfor: 'nasta' });
    expect(resultatFokus(s, ONS, '08:40')).toEqual({ klassId: 'b', amneId: 'maB', kapitel: 3, varfor: 'nu' });
    expect(resultatFokus(s, ONS, '13:00')).toEqual({ klassId: 'b', amneId: 'maB', kapitel: 3, varfor: 'idag' });
    // tisdag: ingen matematik — Kemi kl 10 är nästa, och efter lektionen är den senaste i dag
    expect(resultatFokus(s, '2026-12-01', '07:30')).toMatchObject({ amneId: 'keB', kapitel: 1, varfor: 'nasta' });
    expect(resultatFokus(s, '2026-12-01', '12:00')).toMatchObject({ amneId: 'keB', varfor: 'idag' });
  });

  it('ett avslutat ämne (Biologi) väljs inte — torsdagen går till nästa lektion i ett ämne som pågår', () => {
    const s = bygg();
    // torsdag kl 10: Biologis tid, men planeringen är genomförd — nästa lektion är Matematik måndag 7/12
    expect(resultatFokus(s, '2026-12-03', '10:30')).toMatchObject({ amneId: 'maB', varfor: 'nasta' });
    expect(resultatFokus(s, '2026-11-26', '10:30')).toMatchObject({ amneId: 'biB', varfor: 'nu' });     // medan Biologi pågick
    expect(aktivtKapitel(s, 'maB', '2026-12-07')).toBe(4);                                             // nästa vecka: kapitel 4
  });

  it('utan lektioner kvar: ämnet med de senaste resultaten; utan resultat: inget fokus', () => {
    let s = bygg();
    s = { ...s, amnen: s.amnen.map((a) => ({ ...a, schema: [] })) };
    expect(resultatFokus(s, ONS, '08:40')).toMatchObject({ klassId: 'b', amneId: 'biB', varfor: 'resultat' });
    expect(resultatFokus({ ...s, resultat: [] }, ONS, '08:40')).toBeNull();
  });

  it('med kapitel räknas bara proven som är märkta med kapitlet — också trenden och resultatgrupperna', () => {
    const s = bygg();
    expect(mobilResultat(s, 'b', 'maB').senaste.map((t) => t.prov)).toEqual(['Exit 3.2', 'Läxförhör 3.2', 'Läxförhör 3.1', 'Läxförhör 2.4']);
    expect(mobilResultat(s, 'b', 'maB', 3).senaste.map((t) => t.prov)).toEqual(['Exit 3.2', 'Läxförhör 3.2', 'Läxförhör 3.1']);
    expect(mobilTrend(s, 'b', 'maB', 'socrative-laxforhor', 8, 3).punkter.map((p) => p.prov)).toEqual(['Läxförhör 3.1', 'Läxförhör 3.2']);
    expect(mobilGruppTrend(s, 'b', 'maB', 'socrative-laxforhor', 5, 3).test.map((p) => p.prov)).toEqual(['Läxförhör 3.1', 'Läxförhör 3.2']);
    expect(mobilResultat(s, 'b', 'keB', 1).senaste).toEqual([]);              // Kemins prov saknar kapitelkod
  });
});

describe('Del 295 · knipzoom', () => {
  const RUTA = { left: 0, top: 300, width: 328, height: 208 };
  const HEL = { x: 0, y: 0, w: 328, h: 208 };
  it('fingrarna sprids isär: zoom kring punkten mellan dem, som ligger kvar under fingrarna', () => {
    expect(skarmTillVy(164, 404, HEL, RUTA)).toEqual({ x: 164, y: 104 });
    const v = nypVy({ vy: HEL, avstand: 100, mitt: { x: 164, y: 404 } }, { avstand: 200, mitt: { x: 164, y: 404 } }, RUTA, { w: 328, h: 208 });
    expect(v).toEqual({ x: 82, y: 52, w: 164, h: 104 });
    expect(skarmTillVy(164, 404, v, RUTA)).toEqual({ x: 164, y: 104 });
  });

  it('högst fyra gånger, aldrig mindre än hela diagrammet, och bilden stannar inom diagrammet när fingrarna drar', () => {
    expect(MAX_ZOOM).toBe(4);
    expect(nypVy({ vy: HEL, avstand: 100, mitt: { x: 164, y: 404 } }, { avstand: 1000, mitt: { x: 164, y: 404 } }, RUTA, { w: 328, h: 208 }).w).toBe(82);
    expect(nypVy({ vy: HEL, avstand: 100, mitt: { x: 164, y: 404 } }, { avstand: 40, mitt: { x: 164, y: 404 } }, RUTA, { w: 328, h: 208 })).toEqual(HEL);
    const zoomad = { x: 82, y: 52, w: 164, h: 104 };
    const dragen = nypVy({ vy: zoomad, avstand: 100, mitt: { x: 164, y: 404 } }, { avstand: 100, mitt: { x: 600, y: 404 } }, RUTA, { w: 328, h: 208 });
    expect(dragen).toEqual({ x: 0, y: 52, w: 164, h: 104 });                // dragen åt höger: vänsterkanten nås och stannar där
  });

  it('liggande blir diagrammet bredare så att det fyller skärmen; stående är det som förut', () => {
    expect(diagramBredd(false, 208, { bredd: 360, hojd: 699 }, 96)).toBe(328);
    expect(diagramBredd(true, 208, { bredd: 699, hojd: 360 }, 96)).toBe(526);
    expect(diagramBredd(true, 208, { bredd: 2000, hojd: 300 }, 96)).toBe(1000);
  });
});

describe('Del 295 · i mobilen', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  let vridning: boolean[];
  const mm = (liggande: boolean) => (q: string) => ({ matches: liggande && q.includes('orientation: landscape'), media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false });
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    vridning = [];
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true });
    (globalThis as Record<string, unknown>).SuperTeachAndroid = { version: () => 3, sattLarm: () => 0, hamtaLarm: () => '', saknas: () => '', tillatVridning: (pa: boolean) => { vridning.push(pa); } };
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${ONS}T07:40:00Z`));
  });
  afterEach(() => {
    if (rot !== null) act(() => rot!.unmount()); rot = null;
    delete (globalThis as Record<string, unknown>).SuperTeachAndroid;
    delete (window as { matchMedia?: unknown }).matchMedia;
    vi.useRealTimers();
  });
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const alla = (sel: string) => [...div.querySelectorAll(sel)] as HTMLElement[];
  const skicka = async (el: Element, typ: string, init: Record<string, unknown> = {}) => { await act(async () => { el.dispatchEvent(Object.assign(new Event(typ, { bubbles: true, cancelable: true }), init)); }); };
  const fram = async (ms: number) => { await act(async () => { vi.advanceTimersByTime(ms); }); };
  const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
  const visa = (s: Struktur = bygg(), tid = '08:40') => { act(() => { rot!.render(<Mobil s={s} onDator={() => {}} klocka={() => ({ datum: ONS, tid })} />); }); };
  const tillResultat = async () => { await tryck([...q('[aria-label="Mobilmeny"]')!.querySelectorAll('button')].find((b) => b.textContent === 'Resultat')); };

  it('Resultat öppnas på ämnet som pågår och dess aktiva kapitel; Hela ämnet visar också de äldre proven', async () => {
    visa();
    await tillResultat();
    expect((q('select[aria-label="Klass"]') as HTMLSelectElement).value).toBe('b');
    expect((q('select[aria-label="Ämne"]') as HTMLSelectElement).value).toBe('maB');
    const val = alla('[aria-label="Omfång"] [role="radio"]');
    expect(val.map((b) => [b.textContent, b.getAttribute('aria-checked')])).toEqual([['Kapitel 3', 'true'], ['Hela ämnet', 'false']]);
    expect(div.textContent).toContain('Läxförhör 3.1');
    expect(div.textContent).not.toContain('Läxförhör 2.4');
    await tryck(val[1]);
    expect(div.textContent).toContain('Läxförhör 2.4');
    // ett annat ämne: dess eget kapitel — Kemins prov saknar kapitelkod, så då visas hela ämnet utan kapitelval
    await act(async () => { const v = q('select[aria-label="Ämne"]') as HTMLSelectElement; v.value = 'keB'; v.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(q('[aria-label="Omfång"]')).toBeNull();
    expect(div.textContent).toContain('L1');
  });

  it('valet sparas inte: nästa gång appen öppnas är fokus tillbaka på det aktuella ämnet', async () => {
    visa();
    await tillResultat();
    await act(async () => { const v = q('select[aria-label="Ämne"]') as HTMLSelectElement; v.value = 'keB'; v.dispatchEvent(new Event('change', { bubbles: true })); });
    act(() => rot!.unmount()); rot = createRoot(div);
    visa();
    expect((q('select[aria-label="Ämne"]') as HTMLSelectElement).value).toBe('maB');
  });

  it('knappen Klass i den fasta panelen visar klassens snitt; två fingrar zoomar diagrammet och knappen 1:1 visar hela', async () => {
    visa();
    await tillResultat();
    const kort = q('button[aria-label="Läxförhör"]')!;
    await skicka(kort, 'pointerdown', { clientX: 90, clientY: 210, pointerId: 1 }); await fram(350);
    expect(vridning).toEqual([true]);                                           // telefonen får vridas medan diagrammet är öppet
    await skicka(kort, 'pointermove', { clientX: 90, clientY: 120, pointerId: 1 });   // svep upp (Del 310: halvvägs längs strålen)
    await skicka(kort, 'pointerup', { pointerId: 1 });
    await tryck(q('button[aria-label="Klassens snitt"]'));
    const panel = q('[role="dialog"][aria-label="Läxförhör: klassens snitt"]')!;
    expect(panel.querySelector('header')!.textContent).toContain('8B Matematik kap 3');
    const svg = panel.querySelector('svg')!;
    svg.getBoundingClientRect = () => ({ left: 0, top: 300, width: 328, height: 208, right: 328, bottom: 508, x: 0, y: 300, toJSON: () => ({}) });
    expect(svg.getAttribute('viewBox')).toBe('0 0 328 208');
    expect(panel.querySelector('.mb-zoom-1')).toBeNull();
    await skicka(svg, 'pointerdown', { clientX: 114, clientY: 404, pointerId: 5 });
    await skicka(svg, 'pointerdown', { clientX: 214, clientY: 404, pointerId: 6 });
    await skicka(svg, 'pointermove', { clientX: 64, clientY: 404, pointerId: 5 });
    await skicka(svg, 'pointermove', { clientX: 264, clientY: 404, pointerId: 6 });
    expect(svg.getAttribute('data-zoom')).toBe('2.00');
    expect(svg.getAttribute('viewBox')).toBe('82 52 164 104');
    await skicka(svg, 'pointerup', { pointerId: 5 }); await skicka(svg, 'pointerup', { pointerId: 6 });
    expect(q('[role="dialog"]')).not.toBeNull();                                 // knipningen stänger inte panelen
    await tryck(q('button[aria-label="Visa hela diagrammet"]'));
    expect(svg.getAttribute('viewBox')).toBe('0 0 328 208');
    await tryck(q('button[aria-label="Stäng trendkurvan"]'));
    expect(vridning).toEqual([true, false]);                                     // stängt: telefonens egen inställning igen
  });

  it('en knipning i gruppvyn räknas inte som ett varv — kurvorna byter inte läge', async () => {
    visa();
    await tillResultat();
    const kort = q('button[aria-label="Läxförhör"]')!;
    await skicka(kort, 'pointerdown', { clientX: 90, clientY: 210, pointerId: 1 }); await fram(350);
    await skicka(kort, 'pointermove', { clientX: 0, clientY: 210, pointerId: 1 });     // bakåt: Riskzon
    await skicka(kort, 'pointerup', { pointerId: 1 });
    const svg = q('[role="dialog"] svg')!;
    svg.getBoundingClientRect = () => ({ left: 0, top: 300, width: 328, height: 208, right: 328, bottom: 508, x: 0, y: 300, toJSON: () => ({}) });
    await skicka(svg, 'pointerdown', { clientX: 140, clientY: 404, pointerId: 7 });
    await skicka(svg, 'pointerdown', { clientX: 190, clientY: 404, pointerId: 8 });
    for (let i = 0; i <= 24; i++) {
      const v = (i * 2 * Math.PI) / 24;
      await skicka(svg, 'pointermove', { clientX: 165 + 60 * Math.cos(v), clientY: 404 + 60 * Math.sin(v), pointerId: 7, buttons: 1 });
      await skicka(svg, 'pointermove', { clientX: 165 - 60 * Math.cos(v), clientY: 404 - 60 * Math.sin(v), pointerId: 8, buttons: 1 });
    }
    expect(svg.getAttribute('data-lage')).toBe('snitt');
  });

  it('liggande: panelen fyller skärmen och diagrammet blir bredare', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 699 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 360 });
    const s = bygg();
    act(() => { rot!.render(<Trendpanel trend={mobilTrend(s, 'b', 'maB', 'socrative-laxforhor')} plats="8B Matematik" grupper={mobilGruppTrend(s, 'b', 'maB', 'socrative-laxforhor')} valda={['riskzon']} liggande />); });
    const panel = q('[role="dialog"]')!;
    expect(panel.classList.contains('liggande')).toBe(true);
    expect(Number(panel.querySelector('svg')!.getAttribute('viewBox')!.split(' ')[2])).toBeGreaterThan(328);
  });

  it('telefonen som ligger ner känns igen, och mobilvyn står kvar fast skärmen då är bredare än 640 punkter', () => {
    (window as { matchMedia?: unknown }).matchMedia = mm(true);
    let ligger: boolean | null = null; let lage: ReturnType<typeof useMobilLage> | null = null;
    function Prov() { ligger = useLiggande(); lage = useMobilLage(); return null; }
    act(() => { rot!.render(<Prov />); });
    expect(ligger).toBe(true);
    expect(lage!.mobil).toBe(true);
    act(() => rot!.unmount()); rot = createRoot(div);
    (window as { matchMedia?: unknown }).matchMedia = mm(false);
    act(() => { rot!.render(<Prov />); });
    expect(ligger).toBe(false);
  });
});

describe('Del 295 · SuperTeach på datorn', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); });
  it('öppnas på ämnet som pågår och med aktivt kapitel — också om ett annat omfång valdes förra gången', () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${ONS}T07:40:00Z`));
    localStorage.clear();
    localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(bygg()));
    localStorage.setItem('st.omfang', JSON.stringify('allt'));
    localStorage.setItem('cp3.vy', JSON.stringify({ typ: 'resultat' }));
    const host = document.createElement('div'); document.body.appendChild(host);
    rot = createRoot(host);
    act(() => { rot!.render(<App />); });
    expect((host.querySelector('select[aria-label="SuperTeach ämne"]') as HTMLSelectElement).value).toBe('maB');
    const val = [...host.querySelectorAll('[aria-label="Omfång"] [role="radio"]')] as HTMLElement[];
    const aktivt = val.find((b) => b.getAttribute('aria-checked') === 'true')!;
    expect(aktivt.textContent).toContain('Aktivt kapitel');
    expect(aktivt.textContent).toContain('Kap 3 · Matematik');
  });
});

describe('Del 295 · Android-appen', () => {
  const las = (fil: string) => readFileSync(resolve(__dirname, '../../..', fil), 'utf-8');
  it('bron låter webbappen tillåta vridning medan ett diagram är öppet', () => {
    const bro = las('android/app/src/main/java/se/superteach/mobil/LarmBro.java');
    expect(bro).toContain('public void tillatVridning(boolean pa)');
    const huvud = las('android/app/src/main/java/se/superteach/mobil/MainActivity.java');
    expect(huvud).toContain('SCREEN_ORIENTATION_FULL_SENSOR');
    expect(huvud).toContain('SCREEN_ORIENTATION_UNSPECIFIED');
    expect(las('android/app/src/main/AndroidManifest.xml')).toContain('orientation|screenSize');   // vridningen startar inte om appen
  });
});
