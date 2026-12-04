// @vitest-environment jsdom
/**
 * Del 280 · Klasserna i bokstavsordning i toppraden, klassbyte i Planering behåller ämnet, ämnet öppnas på
 * Kortrad, kapitelhuvudet med flikarna ligger i ett fast block, avklarade lektioner räknas ur datumet och
 * planeringsverktygen ligger under en knapp.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { bokFromImport, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, sparaBok, tomStruktur, type Struktur } from '@planner/kernel';
import { App } from '../src/App';
import { lasInstallning } from '../src/store';

const bok = (id: string, amne: string) => bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id, titel: `${amne}boken`, förlag: 'L', ämne: amne, årskurs: 8, kapitelMeta: { '1': { name: 'Ett', col: '#2f5aa8' }, '2': { name: 'Två', col: '#a8452f' } } },
  lektioner: {
    '1': [{ id: 1, type: 'regular', avsnitt: '1.1 A', del: 1 }, { id: 2, type: 'regular', avsnitt: '1.2 B', del: 1 }, { id: 3, type: 'exam', avsnitt: 'Prov kapitel 1', del: 1 }],
    '2': [{ id: 4, type: 'regular', avsnitt: '2.1 C', del: 1 }],
  },
}));
/** Klasserna läggs in i ordningen 8B, 8C, 8A. 8A: Biologi (tis), Matematik (mån). 8B: Biologi (ons), Matematik (tor). 8C: Kemi (fre). */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  for (const [id, amne] of [['bi', 'Biologi'], ['ma', 'Matematik'], ['ke', 'Kemi']]) s = sparaBok(s, bok(id, amne));
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'MaNO' });
  for (const [id, namn] of [['b', '8B'], ['c', '8C'], ['a', '8A']]) s = laggTillKlass(s, { id, tjanstId: 'tj', namn });
  const amne = (id: string, klassId: string, namn: string, bokId: string, dag: number) => {
    s = laggTillAmne(s, { id, klassId, namn, bokId, schema: [{ dag, start: '09:00', slut: '10:00' }] });
    s = registreraPlanering(s, { id: `p-${id}`, amneId: id, bokId, skapad: '2026-11-01' });
  };
  amne('biA', 'a', 'Biologi', 'bi', 2); amne('maA', 'a', 'Matematik', 'ma', 1);
  amne('biB', 'b', 'Biologi', 'bi', 3); amne('maB', 'b', 'Matematik', 'ma', 4);
  amne('keC', 'c', 'Kemi', 'ke', 5);
  return s;
}

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
beforeEach(() => {
  localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
  Element.prototype.scrollIntoView = () => {};
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); });
const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const valj = async (el: Element | null, v: string) => { await act(async () => { (el as HTMLSelectElement).value = v; el!.dispatchEvent(new Event('change', { bubbles: true })); }); await act(async () => { vi.advanceTimersByTime(200); }); };
const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
const flik = (text: string) => [...div.querySelectorAll('button.flik')].find((b) => b.textContent!.includes(text)) as HTMLButtonElement;
const aktivFlik = () => q('button.flik.act')!.textContent!.trim();
const rubrik = () => [...div.querySelectorAll('h2')].map((x) => x.textContent ?? '').find((x) => x.startsWith('📖')) ?? '';
function starta(idag: string, amneId: string, klassId: string, vy: unknown = { typ: 'planering' }): void {
  vi.setSystemTime(new Date(`${idag}T07:00:00Z`));
  localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(bygg()));
  localStorage.setItem('cp3.filter', JSON.stringify({ klassId, skolarId: 'la', amneId, periodText: '', sok: '' }));
  localStorage.setItem('cp.planeringAmne', JSON.stringify(amneId));
  localStorage.setItem('cp3.vy', JSON.stringify(vy));
  act(() => { rot!.render(<App />); });
}

describe('Del 280 · klasserna i bokstavsordning', () => {
  it('toppradens klassväljare visar 8A, 8B, 8C fast klasserna lades in i en annan ordning', () => {
    starta('2026-12-01', 'maB', 'b');
    expect([...q('select[aria-label="Filter klass"]')!.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['8A', '8B', '8C']);
  });
});

describe('Del 280 · klassbyte i Planering', () => {
  it('ämnet följer med till den nya klassen, och klassen utan det ämnet visar ämnet med närmast kommande lektion', async () => {
    starta('2026-12-01', 'maB', 'b');
    expect(rubrik()).toContain('8B · Matematik');
    await valj(q('select[aria-label="Filter klass"]'), 'a');
    expect(rubrik()).toContain('8A · Matematik');                       // inte Biologi, som är först i bokstavsordning
    expect((q('select[aria-label="Filter ämne"]') as HTMLSelectElement).value).toBe('maA');
    await valj(q('select[aria-label="Filter klass"]'), 'c');
    expect(rubrik()).toContain('8C · Kemi');                            // 8C har ingen Matematik
    await valj(q('select[aria-label="Filter klass"]'), 'b');
    // Från Kemi (som 8B inte har) tisdag 1/12: Biologi på onsdag kommer före Matematik på torsdag
    expect(rubrik()).toContain('8B · Biologi');
  });
});

describe('Del 280 · ämnet öppnas på Kortrad, och huvudet ligger i ett fast block', () => {
  it('i menyn Planering är Kortrad förvald; kapitelhuvudet och flikarna ligger i samma fasta block', async () => {
    starta('2026-12-01', 'maB', 'b');
    expect(aktivFlik()).toBe('🃏 Kortrad');
    expect(q('.kortrad')).not.toBeNull();
    expect(q('table.plan')).toBeNull();
    const huvud = q('.amne-huvud')!;
    expect(huvud.querySelector('.kap-header')).not.toBeNull();
    expect(huvud.querySelector('.flikar')).not.toBeNull();
    expect([...huvud.querySelectorAll('button.flik')].slice(0, 4).map((b) => b.textContent)).toEqual(['📝 Lektionsplan', '🃏 Kortrad', '🗂 Planeringstavla', '🧭 Detaljplanering']);
    // Innehållet ligger utanför blocket
    expect(huvud.querySelector('.kortrad')).toBeNull();
    // Efter ett klassbyte öppnas det nya ämnet också på Kortrad
    await valj(q('select[aria-label="Filter klass"]'), 'a');
    expect(aktivFlik()).toBe('🃏 Kortrad');
  });

  it('under Struktur öppnas ämnet på Lektionsplan, där bok och planering sköts', async () => {
    starta('2026-12-01', 'maB', 'b', { typ: 'oversikt' });
    const trad = () => [...div.querySelectorAll('.tree button')];
    for (const text of ['MaNO', '8B', 'Matematik']) { const b = trad().find((x) => x.textContent!.includes(text)); if (b !== undefined) await tryck(b); }
    expect(rubrik()).toContain('8B · Matematik');
    expect(aktivFlik()).toBe('📝 Lektionsplan');
  });
});

describe('Del 280 · avklarade lektioner i kapitelhuvudet', () => {
  it('räknas ur datumet: inga före första lektionen, alla när provet har varit', () => {
    starta('2026-12-03', 'maB', 'b');                                   // torsdag: dagens lektion räknas inte än
    expect(q('.kap-header')!.textContent).toContain('0/4 avklarade totalt');
    expect(q('.kap-header')!.textContent).not.toContain('planeringen är genomförd');
    act(() => rot!.unmount()); rot = createRoot(div); localStorage.clear();
    starta('2026-12-11', 'maB', 'b');                                   // två lektioner har varit (3/12 och 10/12)
    expect(q('.kap-header')!.textContent).toContain('2/4 avklarade totalt');
    act(() => rot!.unmount()); rot = createRoot(div); localStorage.clear();
    starta('2027-02-01', 'maB', 'b');                                   // provet och allt efter har varit
    expect(q('.kap-header')!.textContent).toContain('4/4 avklarade totalt');
    expect(q('.kap-header')!.textContent).toContain('planeringen är genomförd');
  });
});

describe('Del 280 · planeringsverktygen under en knapp', () => {
  it('Lektionsplan visar lektionerna direkt; verktygen fälls ut med knappen och appen minns valet', async () => {
    starta('2026-12-01', 'maB', 'b');
    await tryck(flik('Lektionsplan'));
    const knapp = () => q('[aria-label="Planeringsverktyg"]') as HTMLButtonElement;
    expect(knapp().getAttribute('aria-expanded')).toBe('false');
    expect(knapp().title).toContain('egna rader');
    expect(q('table.plan')).not.toBeNull();
    for (const text of ['➕ Egna rader', '🔁 Följ en annan klass planering', '🧩 Kursernas ordning', '📥 Ladda kapitel', '🚫 Schemabrytande aktiviteter', 'Spara ny planeringsversion']) expect(div.textContent).not.toContain(text);
    // Knapparna för att arbeta i listan står kvar
    expect(div.textContent).toContain('☑ Välj flera');
    await tryck(knapp());
    expect(knapp().getAttribute('aria-expanded')).toBe('true');
    for (const text of ['➕ Egna rader', '🔁 Följ en annan klass planering', '🧩 Kursernas ordning', '📥 Ladda kapitel', '🚫 Schemabrytande aktiviteter', 'Spara ny planeringsversion']) expect(div.textContent).toContain(text);
    expect(lasInstallning<boolean>('cp.planeringsverktyg', false)).toBe(true);
    // Ett annat ämne: verktygen är fortfarande utfällda
    await valj(q('select[aria-label="Filter klass"]'), 'a');
    await tryck(flik('Lektionsplan'));
    expect(knapp().getAttribute('aria-expanded')).toBe('true');
    await tryck(knapp());
    expect(div.textContent).not.toContain('➕ Egna rader');
    expect(lasInstallning<boolean>('cp.planeringsverktyg', true)).toBe(false);
  });
});
