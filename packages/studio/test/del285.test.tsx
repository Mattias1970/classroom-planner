// @vitest-environment jsdom
/**
 * Del 285 · Stöd i studion: vilka elever som arbetar i studion, på vilket pass och mellan vilka klockslag. Läggs
 * in under 👥 Grupper och visas i mobilvyn när lektionen börjar.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  amnetsStudioStod, anonymisera, avanonymisera, bokFromImport, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilDag, registreraPlanering,
  resetIdRaknare, sparaBok, sparaGrupp, sparaStudioStod, studioPass, studioPassText, studioStodForPass, studioStodGaller, taBortStudioStod, tomStruktur, type Struktur,
} from '@planner/kernel';
import { StudioStodPanel } from '../src/StudioStod';
import { Mobil } from '../src/mobil/Mobil';
import { lasStruktur, sparaStruktur } from '../src/store';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [1, 2, 3, 4, 5, 6].map((i) => ({ id: i, type: 'regular', avsnitt: `3.${i} Avsnitt ${i}`, del: 1, ett: '1–10' })) },
}));
/** 8B Matematik mån 10:50–12:00 och ons 08:25–09:15 från mån 30/11. Grupp 1 = Omar och Ted. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  for (const [id, namn] of [['e1', 'Anna Berg'], ['e2', 'Omar Ali'], ['e3', 'Pia Provlund'], ['e4', 'Ted Testsson']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  s = sparaGrupp(s, { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2', 'e4'] }).s;
  return laggInBamForslag(s, 'matematik');
}
const MAN = '2026-12-07'; const ONS = '2026-12-09';
const POST = { amneId: 'maB', elevIds: ['e2', 'e4'], dag: 1, start: '10:50', fran: '11:00', till: '11:40' };

describe('Del 285 · kärnan', () => {
  it('ämnets pass i schemat, och en post sparas med pass, tider, elever och datum', () => {
    const s = bygg();
    expect(studioPass(s, 'maB').map(studioPassText)).toEqual(['mån 10:50–12:00', 'ons 08:25–09:15']);
    const r = sparaStudioStod(s, { ...POST, franDatum: '2026-12-01', anteckning: ' Speciallärare tar emot ' });
    expect(amnetsStudioStod(r.s, 'maB')).toEqual([{ id: r.id, amneId: 'maB', elevIds: ['e2', 'e4'], dag: 1, start: '10:50', fran: '11:00', till: '11:40', franDatum: '2026-12-01', anteckning: 'Speciallärare tar emot' }]);
    expect(studioStodGaller(r.s, amnetsStudioStod(r.s, 'maB')[0])).toBe(true);
    // Ändra posten: samma id, nya tider
    const andrad = sparaStudioStod(r.s, { ...POST, id: r.id, till: '11:30' });
    expect(amnetsStudioStod(andrad.s, 'maB').map((x) => `${x.fran}–${x.till}`)).toEqual(['11:00–11:30']);
    expect(taBortStudioStod(andrad.s, r.id).studioStod).toEqual([]);
    expect(taBortStudioStod(s, 'saknas')).toBe(s);
  });

  it('fel som förklaras: pass som inte finns, tider utanför passet eller i fel ordning, ingen elev, datum i fel ordning', () => {
    const s = bygg();
    expect(() => sparaStudioStod(s, { ...POST, dag: 2 })).toThrow('Passet finns inte i ämnets schema.');
    expect(() => sparaStudioStod(s, { ...POST, fran: '10:30' })).toThrow('Tiden i studion måste ligga inom passet 10:50–12:00.');
    expect(() => sparaStudioStod(s, { ...POST, till: '12:10' })).toThrow('inom passet');
    expect(() => sparaStudioStod(s, { ...POST, fran: '11:40', till: '11:00' })).toThrow('Sluttiden måste vara efter starttiden.');
    expect(() => sparaStudioStod(s, { ...POST, elevIds: [] })).toThrow('Välj minst en elev.');
    expect(() => sparaStudioStod(s, { ...POST, elevIds: ['finns-inte'] })).toThrow('Välj minst en elev.');
    expect(() => sparaStudioStod(s, { ...POST, franDatum: '2026-12-10', tillDatum: '2026-12-01' })).toThrow('Till och med-datumet');
  });

  it('stödet gäller passets veckodag och starttid, inom datumen — och ändras schemat gäller det inte längre', () => {
    let s = sparaStudioStod(bygg(), { ...POST, franDatum: '2026-12-07', tillDatum: '2026-12-14' }).s;
    s = sparaStudioStod(s, { ...POST, elevIds: ['e1'], fran: '10:50', till: '11:00' }).s;
    expect(studioStodForPass(s, 'maB', MAN, '10:50').map((x) => `${x.fran}–${x.till}: ${x.elever.map((e) => e.namn).join(', ')}`)).toEqual(['10:50–11:00: Anna Berg', '11:00–11:40: Omar Ali, Ted Testsson']);
    expect(studioStodForPass(s, 'maB', ONS, '08:25')).toEqual([]);                    // onsdagens pass har inget stöd
    expect(studioStodForPass(s, 'maB', '2026-11-30', '10:50').map((x) => x.fran)).toEqual(['10:50']);   // före från-datumet
    expect(studioStodForPass(s, 'maB', '2026-12-21', '10:50').map((x) => x.fran)).toEqual(['10:50']);   // efter till och med
    // Dagens pass i mobilvyn bär stödet, med initialer
    const p = mobilDag(s, 'la', MAN, '2026-12-05')[0];
    expect(p.studio).toEqual([
      { fran: '10:50', till: '11:00', anteckning: null, elever: [{ elevId: 'e1', namn: 'Anna Berg', initialer: 'AB' }] },
      { fran: '11:00', till: '11:40', anteckning: null, elever: [{ elevId: 'e2', namn: 'Omar Ali', initialer: 'OA' }, { elevId: 'e4', namn: 'Ted Testsson', initialer: 'TT' }] },
    ]);
    // Schemat ändras: måndagens pass börjar 11:00
    const flyttat = { ...s, amnen: s.amnen.map((a) => ({ ...a, schema: [{ dag: 1, start: '11:00', slut: '12:10' }, a.schema[1]] })) };
    expect(amnetsStudioStod(flyttat, 'maB').map((x) => studioStodGaller(flyttat, x))).toEqual([false, false]);
    expect(studioStodForPass(flyttat, 'maB', MAN, '11:00')).toEqual([]);
  });

  it('i anonymt läge står eleverna med beteckningar, och anteckningens namn byts — det som sparas är orört', () => {
    const s = sparaStudioStod(bygg(), { ...POST, anteckning: 'Omar börjar, Ted följer efter' }).s;
    const a = anonymisera(s);
    expect(a.studioStod![0].elevIds).toEqual(['e2', 'e4']);
    expect(a.studioStod![0].anteckning).not.toMatch(/Omar|Ted/);
    expect(mobilDag(a, 'la', MAN, '2026-12-05')[0].studio[0].elever.every((e) => /^Elev \d\d$/.test(e.namn))).toBe(true);
    expect(avanonymisera({ ...s, studioStod: a.studioStod }, s).studioStod).toEqual(s.studioStod);
  });
});

describe('Del 285 · i appen', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-12-05T14:00:00Z'));
  });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); });
  const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const knapp = (txt: string) => [...div.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement;
  const skriv = async (el: Element | null, v: string) => { await act(async () => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!; set.call(el, v); el!.dispatchEvent(new Event('input', { bubbles: true })); el!.dispatchEvent(new Event('change', { bubbles: true })); }); };

  it('under Grupper: välj pass, tider och elever — stödet läggs in, står i listan och går att ta bort', async () => {
    sparaStruktur(bygg());
    const medd: string[] = [];
    const rita = () => act(() => { rot!.render(<StudioStodPanel s={lasStruktur()} amneId="maB" kor={(fn, m) => { sparaStruktur(fn()); medd.push(m); rita(); }} />); });
    rita();
    expect(q('[aria-label="Stöd i studion"]')!.textContent).toContain('Inget stöd i studion är inlagt för Matematik.');
    expect([...q('[aria-label="Pass för stödet i studion"]')!.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['mån 10:50–12:00', 'ons 08:25–09:15']);
    // Tiderna är passets från början, och knappen kräver en elev
    expect([(q('[aria-label="I studion från"]') as HTMLInputElement).value, (q('[aria-label="I studion till"]') as HTMLInputElement).value]).toEqual(['10:50', '12:00']);
    expect(knapp('Lägg in stöd i studion').disabled).toBe(true);
    await tryck(knapp('＋ Grupp 1'));                                          // gruppens elever markeras
    expect([...div.querySelectorAll('.studiostod-elev input:checked')].map((i) => i.parentElement!.textContent!.trim())).toEqual(['Omar Ali', 'Ted Testsson']);
    await skriv(q('[aria-label="I studion från"]'), '11:00');
    await skriv(q('[aria-label="I studion till"]'), '12:30');
    await tryck(knapp('Lägg in stöd i studion'));
    expect(q('[role="alert"]')!.textContent).toBe('✗ Tiden i studion måste ligga inom passet 10:50–12:00.');
    await skriv(q('[aria-label="I studion till"]'), '11:40');
    await tryck(knapp('Lägg in stöd i studion'));
    expect(medd.at(-1)).toBe('✓ Stöd i studion mån 10:50–12:00, 11:00–11:40, för 2 elever är inlagt.');
    expect(q('[aria-label="Inlagt stöd i studion"] li')!.textContent).toContain('mån 10:50–12:00 · i studion 11:00–11:40 · Omar Ali, Ted Testsson');
    expect(lasStruktur().studioStod).toHaveLength(1);
    const taBort = q('[aria-label="Ta bort stödet i studion mån 10:50–12:00 11:00–11:40"]') as HTMLButtonElement;
    expect(taBort.title).toContain('går att ångra');
    await tryck(taBort);
    expect(lasStruktur().studioStod).toEqual([]);
  });

  it('mobilvyn visar stödet när lektionen börjar: tiden och elevernas initialer', async () => {
    const s = sparaStudioStod(bygg(), { ...POST, anteckning: 'Speciallärare tar emot' }).s;
    act(() => { rot!.render(<Mobil s={s} onDator={() => {}} klocka={() => ({ datum: '2026-12-05', tid: '15:00' })} />); });
    await tryck(knapp('Visa tavlan och grupperna'));
    const studio = q('[role="dialog"] [aria-label="Stöd i studion"]')!;
    expect(studio.textContent).toBe('Stöd i studion11:00–11:40OATTSpeciallärare tar emot');
    expect([...studio.querySelectorAll('[aria-label="I studion 11:00–11:40"] button')].map((b) => b.textContent)).toEqual(['OA', 'TT']);
    // Slutlarmet visar inte stödet, och passet under Idag säger hur många som är i studion
    await tryck(knapp('Visa slutlarmet'));
    expect(q('[role="dialog"] [aria-label="Stöd i studion"]')).toBeNull();
    await tryck(knapp('Klar'));
    expect(q('.mb-pass')!.textContent).toContain('2 i studion');
  });
});
