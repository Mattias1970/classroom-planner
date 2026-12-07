// @vitest-environment jsdom
/**
 * Del 304 · Schemat som kalender: ett varv medsols i listan visar kalendern, motsols i kalendern listan igen, och appen
 * minns vilken; knipzoom en nivå i taget (färre dagar in, fler dagar, veckor, månader, terminen och läsåret ut);
 * ett tryck på en lektion öppnar den.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  amnesPlanFor, bokFromImport, importeraResultat, laggInBamForslag, laggTillAmne, laggTillAnpassning, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst,
  registreraPlanering, resetIdRaknare, sattGruppLektion, sparaBok, sparaGrupp, tomStruktur, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [
    { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
    { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12', två: '13–24', tre: '25–30' },
    { id: 3, type: 'regular', avsnitt: '3.3 Volym', del: 1, ett: '1–8', två: '9–16', tre: '17–20' },
  ] },
}));

/** 8B Matematik mån 10:50–12:00 och ons 08:25–09:15, 8A ons 10:00–11:00. Omar i Riskzon, Pia med en anpassning, Ted i Grupp 1. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' }), { id: 'a', tjanstId: 'tj', namn: '8A' });
  for (const [id, namn] of [['e1', 'Anna Berg'], ['e2', 'Omar Ali'], ['e3', 'Pia Provlund'], ['e4', 'Ted Testsson']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  s = laggTillAmne(s, { id: 'maA', klassId: 'a', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 3, start: '10:00', slut: '11:00' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  const imp = (kalla: 'socrative-laxforhor' | 'socrative-exit', prov: string, datum: string, p: number[]) => {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla, prov, datum, rader: [
      { namn: 'Anna Berg', poang: p[0], maxPoang: 10 }, { namn: 'Omar Ali', poang: p[1], maxPoang: 10 }, { namn: 'Pia Provlund', poang: p[2], maxPoang: 10 }] }).s;
  };
  imp('socrative-exit', 'E1', '2026-11-23', [6, 3, 9]);
  imp('socrative-laxforhor', 'L1', '2026-11-25', [7, 4, 10]);
  imp('socrative-exit', 'E2', '2026-11-25', [8, 4, 10]);
  imp('socrative-laxforhor', 'L2', '2026-11-30', [9, 5, 10]);
  imp('socrative-exit', 'E3', '2026-11-30', [10, 2, 10]);
  s = laggTillAnpassning(s, { elevId: 'e3', amneId: 'maB', text: 'Hjälp att komma igång', datum: '2026-11-20' }).s;
  s = laggTillAnpassning(s, { elevId: 'e2', text: 'Sitter nära tavlan', datum: '2026-11-20' }).s;
  const g = sparaGrupp(s, { klassId: 'b', namn: 'Grupp 1', elevIds: ['e4'] }); s = g.s;
  const nyckel = amnesPlanFor(s, 'maB', '2026-12-02', false)!.a[1].nyckel!;
  s = sattGruppLektion(s, { gruppId: g.id, amneId: 'maB', nyckel, arbete: 'Uppgift 1–6 med stödmall' });
  return laggInBamForslag(s, 'matematik');
}
const ONS = '2026-12-02';

/** Punkter längs en cirkel på skärmen (y växer nedåt): ökande vinkel = medsols. */
const cirkel = (varv: number, steg = 24, r = 60, cx = 180, cy = 400) => Array.from({ length: Math.round(Math.abs(varv) * steg) + 1 }, (_, i) => {
  const v = (Math.sign(varv) * i * 2 * Math.PI) / steg;
  return { x: cx + r * Math.cos(v), y: cy + r * Math.sin(v) };
});

describe('Del 304 · schemat som kalender', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${ONS}T06:00:00Z`));
  });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); });
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const alla = (sel: string) => [...div.querySelectorAll(sel)] as HTMLElement[];
  const skicka = async (el: Element, typ: string, init: Record<string, unknown> = {}) => { await act(async () => { el.dispatchEvent(Object.assign(new Event(typ, { bubbles: true, cancelable: true }), init)); }); };
  const tryck = async (el: Element | null) => { await act(async () => { (el as HTMLElement).click(); }); };
  const nav = (text: string) => [...q('[aria-label="Mobilmeny"]')!.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLElement;
  const visa = async () => {
    act(() => { rot!.render(<Mobil s={bygg()} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '09:00' })} />); });
    await tryck(nav('Schema'));
  };
  const rubrik = () => q('.mb-rubrik h1')!.textContent;
  const kalender = () => q('.mb-kalender')!;
  /** Ett varv med fingret i listan: pekhändelserna läses medan sidan rullar. */
  const varvIListan = async (varv: number) => {
    const yta = q('.mb-schema-lista')!;
    const p = cirkel(varv);
    await skicka(yta, 'touchstart', { touches: [{ clientX: p[0].x, clientY: p[0].y }] });
    for (const x of p) await skicka(yta, 'touchmove', { touches: [{ clientX: x.x, clientY: x.y }] });
    await skicka(yta, 'touchend', { touches: [] });
  };
  const varvIKalendern = async (varv: number) => {
    const p = cirkel(varv);
    const k = kalender();
    await skicka(k, 'pointerdown', { pointerId: 1, clientX: p[0].x, clientY: p[0].y });
    for (const x of p) await skicka(k, 'pointermove', { pointerId: 1, clientX: x.x, clientY: x.y });
    await skicka(k, 'pointerup', { pointerId: 1 });
  };
  /** Två fingrar: `steg` > 0 drar isär (zoomar in) i `steg` steg, < 0 nyper ihop. Del 306: ett steg per 80 punkter. */
  const nyp = async (steg: number) => {
    const k = kalender();
    let avstand = steg > 0 ? 100 : 100 + 85 * Math.abs(steg);
    await skicka(k, 'pointerdown', { pointerId: 7, clientX: 100, clientY: 300 });
    await skicka(k, 'pointerdown', { pointerId: 8, clientX: 100 + avstand, clientY: 300 });
    for (let i = 0; i < Math.abs(steg); i += 1) {
      avstand += steg > 0 ? 85 : -85;
      await skicka(k, 'pointermove', { pointerId: 8, clientX: 100 + avstand, clientY: 300 });
    }
    await skicka(k, 'pointerup', { pointerId: 8 }); await skicka(k, 'pointerup', { pointerId: 7 });
  };

  it('ett varv medsols i listan visar kalendern, ett varv motsols listan igen — och appen minns vilken', async () => {
    await visa();
    expect(q('.mb-schema-lista')).not.toBeNull();
    expect(q('.mb-kalender')).toBeNull();
    await varvIListan(-1);                                                      // motsols i listan: ingenting
    expect(q('.mb-kalender')).toBeNull();
    await varvIListan(1);
    expect(q('.mb-kalender')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem('cp.mobil.schematyp')!)).toBe('kalender');
    // en ny start av appen ritar kalendern direkt
    act(() => rot!.unmount()); rot = createRoot(div);
    await visa();
    expect(q('.mb-kalender')).not.toBeNull();
    await varvIKalendern(-1);
    expect(q('.mb-kalender')).toBeNull();
    expect(q('.mb-schema-lista')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem('cp.mobil.schematyp')!)).toBe('lista');
  });

  it('veckan som tidsschema: en kolumn per dag, passen på sina tider — ett tryck öppnar lektionen', async () => {
    localStorage.setItem('cp.mobil.schematyp', JSON.stringify('kalender'));
    await visa();
    expect(rubrik()).toBe('Vecka 49');
    expect(q('.mb-rubrik small')!.textContent).toBe('1 vecka · mån 30/11 – fre 4/12');
    expect(alla('.mb-ts-dag').map((d) => d.textContent)).toEqual(['mån 30/11', 'tis 1/12', 'ons 2/12', 'tor 3/12', 'fre 4/12']);
    expect(q('.mb-ts-dag.idag')!.textContent).toBe('ons 2/12');
    const onsdag = alla('.mb-ts-kolumn')[2];
    expect([...onsdag.querySelectorAll('.mb-ts-pass')].map((b) => b.getAttribute('aria-label'))).toEqual([
      '08:25–09:15 8B Matematik: 3.2 Cirkelns area', '10:00–11:00 8A Matematik: Ingen planering',
    ]);
    const forsta = onsdag.querySelector('.mb-ts-pass') as HTMLElement;
    expect(parseFloat(forsta.style.top)).toBeGreaterThan(0);
    expect(q('.mb-ts-nu')).not.toBeNull();                                      // klockan 09:00 i dagens kolumn
    await tryck(forsta);
    expect(q('[role="dialog"] h1')!.textContent).toBe('8B Matematik');
    await tryck([...div.querySelectorAll('button')].find((b) => b.textContent === 'Klar')!);
    expect(q('.mb-kalender')).not.toBeNull();
  });

  it('knipzoom: isär = en dag färre i taget till en dag, ihop = fler dagar, veckor, månader, terminen och läsåret', async () => {
    localStorage.setItem('cp.mobil.schematyp', JSON.stringify('kalender'));
    await visa();
    const kolumner = () => alla('.mb-ts-dag').map((d) => d.textContent);
    await nyp(1);
    expect(kolumner()).toEqual(['tis 1/12', 'ons 2/12', 'tor 3/12', 'fre 4/12']);
    await nyp(2);
    expect(kolumner()).toEqual(['ons 2/12', 'tor 3/12']);
    await nyp(3);
    expect(kolumner()).toEqual(['ons 2/12']);                                   // en dag är minst
    expect(rubrik()).toBe('Onsdag 2 december');
    expect(JSON.parse(localStorage.getItem('cp.mobil.schemaniva')!)).toBe('d1');
    const nivaer: string[] = [];
    for (let i = 0; i < 11; i += 1) { await nyp(-1); nivaer.push(kalender().getAttribute('data-niva')!); }
    expect(nivaer).toEqual(['d2', 'd3', 'd4', 'v1', 'v2', 'v3', 'm1', 'm2', 'm3', 'termin', 'lasar']);
    expect(rubrik()).toBe('Läsåret 2026/27');
    expect(q('.mb-rutnat')!.classList.contains('mb-rn-prick')).toBe(true);
    expect(alla('.mb-rn-vecka')).toHaveLength(28);                              // 30/11 2026 – 11/6 2027
  });

  it('i månaden öppnar ett tryck på ett pass lektionen; i de minsta rutorna visar trycket dagen', async () => {
    localStorage.setItem('cp.mobil.schematyp', JSON.stringify('kalender'));
    localStorage.setItem('cp.mobil.schemaniva', JSON.stringify('m1'));
    await visa();
    expect(rubrik()).toBe('December 2026');
    expect(q('.mb-rutnat')!.classList.contains('mb-rn-text')).toBe(true);
    const idag = q('.mb-rn-ruta.idag')!;
    expect([...idag.querySelectorAll('.mb-rn-pass')].map((b) => b.textContent)).toEqual(['Ma 8B', 'Ma 8A']);
    await tryck(idag.querySelector('.mb-rn-pass'));
    expect(q('[role="dialog"] h1')!.textContent).toBe('8B Matematik');
    await tryck([...div.querySelectorAll('button')].find((b) => b.textContent === 'Klar')!);
    // terminen (här bara december, läsåret börjar 30/11) står som text; läsåret som små märken
    localStorage.setItem('cp.mobil.schemaniva', JSON.stringify('termin'));
    act(() => rot!.unmount()); rot = createRoot(div);
    await visa();
    expect(rubrik()).toBe('Höstterminen 2026');
    localStorage.setItem('cp.mobil.schemaniva', JSON.stringify('lasar'));
    act(() => rot!.unmount()); rot = createRoot(div);
    await visa();
    expect(q('.mb-rutnat')!.classList.contains('mb-rn-prick')).toBe(true);
    const dag = alla('.mb-rn-dagknapp').find((b) => b.getAttribute('aria-label')!.startsWith('ons 9 dec'))!;
    expect(dag.getAttribute('aria-label')).toBe('ons 9 dec: 10:00 8A Matematik');
    await tryck(dag);
    expect(kalender().getAttribute('data-niva')).toBe('d1');
    expect(rubrik()).toBe('Onsdag 9 december');
  });

  it('pilarna bläddrar ett omfång i taget och pil upp går tillbaka till i dag; ett klick efter en gest öppnar inget', async () => {
    localStorage.setItem('cp.mobil.schematyp', JSON.stringify('kalender'));
    await visa();
    await tryck(q('button[aria-label="Framåt"]'));
    expect(rubrik()).toBe('Vecka 50');
    await tryck(q('button[aria-label="Bakåt"]'));
    await tryck(q('button[aria-label="Bakåt"]'));
    expect(rubrik()).toBe('Vecka 48');
    expect(q('.mb-veckomitt')!.getAttribute('aria-label')).toBe('Vecka 48 — tillbaka till den här veckan, vecka 49');   // Del 312
    await tryck(q('.mb-veckomitt'));
    expect(rubrik()).toBe('Vecka 49');
    // ett drag som slutar på ett pass räknas inte som ett tryck
    const pass = alla('.mb-ts-pass')[0];
    await skicka(kalender(), 'pointerdown', { pointerId: 3, clientX: 50, clientY: 300 });
    await skicka(kalender(), 'pointermove', { pointerId: 3, clientX: 120, clientY: 360 });
    await skicka(kalender(), 'pointerup', { pointerId: 3 });
    await tryck(pass);
    expect(q('[role="dialog"]')).toBeNull();
  });
});
