// @vitest-environment jsdom
/**
 * Del 318 · Ett varv medsols med fingret i en öppen lektion (Android-appen, mobilvyn) visar de differentierade
 * grupperna som utgår från klassens gemensamma planering; ett varv motsols går tillbaka till tavlan.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  bokFromImport, importeraResultat, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, skapaRiskzonGrupp, sparaBok, sparaGrupp,
  tomStruktur, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';
import { nollstallMaterial } from '../src/materialarkiv';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '2': { name: 'Samband', col: '#2f5aa8' } } },
  lektioner: { '2': [
    { id: 1, type: 'regular', avsnitt: '2.1 Andelar', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
    { id: 2, type: 'regular', avsnitt: '2.2 Procent', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
  ] },
}));
/** 8B matematik onsdagar 08:25 och fredagar 10:00 från 2/12. Omar i Riskzon (grön), Pia på högre nivå (röd). */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  for (const [id, namn] of [['e1', 'Anna Berg'], ['e2', 'Omar Ali'], ['e3', 'Pia Provlund'], ['e4', 'Ted Testsson']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 3, start: '08:25', slut: '09:15' }, { dag: 5, start: '10:00', slut: '11:00' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  const imp = (kalla: 'socrative-laxforhor' | 'socrative-exit', prov: string, datum: string, p: number[]) => {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla, prov, datum, rader: [
      { namn: 'Anna Berg', poang: p[0], maxPoang: 10 }, { namn: 'Omar Ali', poang: p[1], maxPoang: 10 }, { namn: 'Pia Provlund', poang: p[2], maxPoang: 10 }] }).s;
  };
  imp('socrative-exit', 'E1', '2026-11-25', [6, 3, 9]);
  imp('socrative-laxforhor', 'L1', '2026-11-26', [7, 4, 10]);
  imp('socrative-exit', 'E2', '2026-11-26', [8, 4, 10]);
  imp('socrative-laxforhor', 'L2', '2026-11-27', [9, 5, 10]);
  imp('socrative-exit', 'E3', '2026-11-27', [10, 2, 10]);
  s = skapaRiskzonGrupp(s, 'b').s;
  return sparaGrupp(s, { klassId: 'b', namn: 'Utmaning', elevIds: ['e3'], niva: 'hogre' }).s;
}
const ONS = '2026-12-02';

/** Punkter längs en cirkel på skärmen (y växer nedåt): ökande vinkel = medsols. */
const cirkel = (varv: number, steg = 24, r = 60, cx = 180, cy = 400) => Array.from({ length: Math.round(Math.abs(varv) * steg) + 1 }, (_, i) => {
  const v = (Math.sign(varv) * i * 2 * Math.PI) / steg;
  return { x: cx + r * Math.cos(v), y: cy + r * Math.sin(v) };
});

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
let vibrerat: unknown[];
beforeEach(() => {
  localStorage.clear(); nollstallMaterial(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
  vibrerat = [];
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (m: unknown) => { vibrerat.push(m); return true; } });
});
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); });
const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
const knapp = (txt: string) => [...div.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement;
const skicka = async (el: Element, typ: string, init: Record<string, unknown> = {}) => { await act(async () => { el.dispatchEvent(Object.assign(new Event(typ, { bubbles: true, cancelable: true }), init)); }); };
/** Öppnar onsdagens matematiklektion som förhandsvisning. */
const oppna = async (s: Struktur = bygg()) => {
  act(() => { rot!.render(<Mobil s={s} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '07:00' })} />); });
  await act(async () => { knapp('Visa tavlan och grupperna').click(); });
};
/** Ett varv med fingret: touchhändelserna (sidan får rulla samtidigt). `yta` är där fingret sätts ned. */
const varv = async (antal: number, yta: Element = q('.mb-larm-innehall')!) => {
  const p = cirkel(antal);
  await skicka(yta, 'touchstart', { touches: [{ clientX: p[0].x, clientY: p[0].y }] });
  for (const x of p) await skicka(yta, 'touchmove', { touches: [{ clientX: x.x, clientY: x.y }] });
  await skicka(yta, 'touchend', { touches: [], changedTouches: [{ clientX: p.at(-1)!.x, clientY: p.at(-1)!.y }] });
};
const grupperna = () => q('[aria-label="De differentierade grupperna"]');
const vald = () => [...q('[aria-label="Visa i lektionen"]')!.querySelectorAll('button')].find((b) => b.getAttribute('aria-checked') === 'true')!.textContent;

describe('Del 318 · varvet i lektionen', () => {
  it('ett varv medsols visar grupperna utifrån klassens planering, motsols går tillbaka till tavlan', async () => {
    await oppna();
    expect(vald()).toBe('Tavlan');
    expect(grupperna()).toBeNull();
    expect(q('.mb-larm')!.textContent).toContain('Skriv på tavlan');
    await varv(1);
    expect(vald()).toBe('Grupperna ↻');
    const g = grupperna()!;
    expect(g.querySelector('[aria-label="Gemensamt för alla"]')!.textContent).toContain('2.1 Andelar');
    expect([...g.querySelectorAll('.mb-diff-niva')].map((x) => x.getAttribute('aria-label'))).toEqual([
      'Stödgruppen · Grön', 'Klassen · Klassens planering', 'Utmaning · Röd',
    ]);
    const stod = g.querySelector('[aria-label="Stödgruppen · Grön"]')!;
    expect(stod.textContent).toContain('1 elev');
    expect(stod.textContent).toContain('Arbete: ETT 1–10');
    expect(stod.textContent).toContain('Startuppgift: 🟢 grön');
    expect([...stod.querySelectorAll('.mb-initial')].map((b) => b.textContent)).toEqual(['OA']);
    expect(g.querySelector('[aria-label="Klassen · Klassens planering"]')!.textContent).toContain('2 elever');
    expect(q('.mb-larm')!.textContent).not.toContain('Skriv på tavlan');
    expect(vibrerat).toHaveLength(1);
    // Knappraden står kvar
    expect(q('.mb-larm .mb-knapprad')).not.toBeNull();
    await varv(-1);
    expect(vald()).toBe('Tavlan');
    expect(grupperna()).toBeNull();
    expect(vibrerat).toHaveLength(2);
  });

  it('ett varv till åt samma håll ändrar ingenting, och ett halvt varv räknas inte', async () => {
    await oppna();
    await varv(0.5);
    expect(grupperna()).toBeNull();
    await varv(1);
    await varv(1);
    expect(grupperna()).not.toBeNull();
    expect(vibrerat).toHaveLength(1);
  });

  it('ett varv som börjar på initialerna räknas inte — där håller fingret för att se namnet', async () => {
    await oppna();
    await act(async () => { knapp('Grupperna').click(); });
    expect(vald()).toBe('Grupperna ↻');
    await varv(-1, q('[aria-label="Elever i Stödgruppen"] .mb-initial')!);
    expect(vald()).toBe('Grupperna ↻');
    await act(async () => { knapp('Tavlan').click(); });
    expect(grupperna()).toBeNull();
  });

  it('med musen ritas varvet med knappen nedtryckt', async () => {
    await oppna();
    const yta = q('.mb-larm-innehall')!;
    const p = cirkel(1);
    await skicka(yta, 'pointerdown', { pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: p[0].x, clientY: p[0].y });
    for (const x of p) await skicka(yta, 'pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: x.x, clientY: x.y });
    await skicka(yta, 'pointerup', { pointerId: 1, pointerType: 'mouse', buttons: 0, clientX: p.at(-1)!.x, clientY: p.at(-1)!.y });
    expect(grupperna()).not.toBeNull();
  });

  it('en lektion utan grupper säger att alla följer klassens planering', async () => {
    const s = bygg();
    await oppna({ ...s, planeringsGrupper: [], riskzonGruppAv: ['b'] });
    await varv(1);
    expect(grupperna()!.querySelector('[role="status"]')!.textContent).toContain('Lektionen har inga grupper — alla följer klassens planering');
    expect(grupperna()!.querySelectorAll('.mb-diff-niva')).toHaveLength(0);
  });

  it('med initialerna avstängda visas antalet men inga initialer', async () => {
    localStorage.setItem('cp.mobil.larm', JSON.stringify({ visaNamn: false }));
    await oppna();
    await varv(1);
    const stod = q('[aria-label="Stödgruppen · Grön"]')!;
    expect(stod.textContent).toContain('1 elev');
    expect(stod.querySelector('.mb-initial')).toBeNull();
  });
});
