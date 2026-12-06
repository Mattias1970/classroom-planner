// @vitest-environment jsdom
/**
 * Del 300 · Larmvyn under lektionstid: eleverna som behöver stöd står under Support (blå stjärna = Riskzon, grön =
 * egen planering) och fingret på initialerna visar förnamnet och stödet. Utanför lektionstid som förut, med en
 * förklaring av stjärnorna. Pilarna och svep i sidled går till lektionen före och efter.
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

describe('Del 300 · larmvyn', () => {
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
  const knapp = (text: string) => [...div.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLElement;
  const skicka = async (el: Element, typ: string, init: Record<string, unknown> = {}) => { await act(async () => { el.dispatchEvent(Object.assign(new Event(typ, { bubbles: true, cancelable: true }), init)); }); };
  const fram = async (ms: number) => { await act(async () => { vi.advanceTimersByTime(ms); }); };
  const oppna = async (tid: string) => {
    act(() => { rot!.render(<Mobil s={bygg()} onDator={() => {}} klocka={() => ({ datum: ONS, tid })} />); });
    await act(async () => { knapp('Visa tavlan och grupperna').click(); });
  };
  /** Håller fingret på initialerna och läser bubblan. */
  const hall = async (kort: string) => {
    const b = alla('[aria-label="Support"] .mb-initial').find((x) => x.textContent!.startsWith(kort))!;
    await skicka(b, 'pointerdown'); await fram(350);
    const text = [...q('.mb-namnbubbla')!.children].map((x) => x.textContent);
    await skicka(b, 'pointerup');
    return text;
  };

  it('under lektionstid står stödet under Support, utan rubriker som visar vad det gäller', async () => {
    await oppna('08:12');
    expect(q('[role="dialog"] h1')!.textContent).toBe('8B Matematik');
    const larm = q('[role="dialog"]')!.textContent!;
    expect(larm).not.toContain('Ge extra startstöd');
    expect(larm).not.toContain('Riskzon i Matematik');
    expect(q('[aria-label="Extra startstöd"]')).toBeNull();
    expect(q('[aria-label="Anpassningar"]')).toBeNull();
    const support = q('[aria-label="Support"]')!;
    expect(support.querySelector('h2')!.textContent).toBe('Support');
    // En knapp per elev, med stjärnorna: blå för Riskzon, grön för egen planering
    expect(alla('[aria-label="Support"] .mb-initial').map((b) => [b.firstChild!.textContent, [...b.querySelectorAll('.mb-stjarna')].map((x) => x.className.replace('mb-stjarna ', ''))]))
      .toEqual([['OA', ['bla']], ['PP', []], ['TT', ['gron']]]);
    expect(support.textContent).toContain('Riskzon i ämnet');
    expect(support.textContent).toContain('Egen planering');
  });

  it('fingret på initialerna visar förnamnet och stödet — och för egen planering vad eleven gör', async () => {
    await oppna('08:12');
    expect(await hall('OA')).toEqual(['Omar', 'Extra startstöd', 'Sitter nära tavlan']);
    expect(await hall('PP')).toEqual(['Pia', 'Hjälp att komma igång']);
    expect(await hall('TT')).toEqual(['Ted', 'Egen planering: Uppgift 1–6 med stödmall · extra: ETT 1–12 · TVÅ 13–24 · TRE 25–30']);
    expect(q('.mb-namnbubbla')).toBeNull();
  });

  it('utanför lektionstid står det som förut, med en förklaring av stjärnorna', async () => {
    await oppna('07:00');
    expect(q('[aria-label="Support"]')).toBeNull();
    expect(q('[aria-label="Extra startstöd"]')!.textContent).toContain('Ge extra startstöd');
    expect(q('[aria-label="Anpassningar"]')).not.toBeNull();
    expect(q('.mb-stjarninfo')!.textContent).toContain('Under lektionstid står eleverna under Support');
  });

  it('pilarna går till lektionen efter och före — också till en annan dag', async () => {
    await oppna('07:00');
    const nasta = q('button[aria-label="Nästa lektion"]') as HTMLButtonElement;
    // Pilarna står mellan Visa slutlarmet och Klar
    expect(alla('.mb-larm .mb-knapprad button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Visa slutlarmet', 'Föregående lektion', 'Nästa lektion', 'Klar']);
    await act(async () => { nasta.click(); });
    expect(q('[role="dialog"] h1')!.textContent).toBe('8A Matematik');
    await act(async () => { (q('button[aria-label="Föregående lektion"]') as HTMLElement).click(); });
    expect(q('[role="dialog"] h1')!.textContent).toBe('8B Matematik');
    await act(async () => { (q('button[aria-label="Föregående lektion"]') as HTMLElement).click(); });
    expect(q('[role="dialog"] header p')!.textContent).toContain('10:50–12:00');
    expect(q('[role="dialog"] .mb-larm-besked')!.textContent).toContain('mån');
    // Måndagen 30/11 är första dagen med pass: ingen lektion före
    expect((q('button[aria-label="Föregående lektion"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('svep åt vänster går till nästa lektion, åt höger tillbaka; ett kort eller lodrätt drag gör inget', async () => {
    await oppna('07:00');
    const larm = () => q('.mb-larm')!;
    await skicka(larm(), 'pointerdown', { clientX: 300, clientY: 400 }); await skicka(larm(), 'pointerup', { clientX: 280, clientY: 400 });
    expect(q('[role="dialog"] h1')!.textContent).toBe('8B Matematik');
    await skicka(larm(), 'pointerdown', { clientX: 200, clientY: 200 }); await skicka(larm(), 'pointerup', { clientX: 120, clientY: 420 });
    expect(q('[role="dialog"] h1')!.textContent).toBe('8B Matematik');
    await skicka(larm(), 'pointerdown', { clientX: 300, clientY: 400 }); await skicka(larm(), 'pointerup', { clientX: 120, clientY: 410 });
    expect(q('[role="dialog"] h1')!.textContent).toBe('8A Matematik');
    await skicka(larm(), 'pointerdown', { clientX: 60, clientY: 400 }); await skicka(larm(), 'pointerup', { clientX: 260, clientY: 390 });
    expect(q('[role="dialog"] h1')!.textContent).toBe('8B Matematik');
  });
});
