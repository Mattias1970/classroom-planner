// @vitest-environment jsdom
/**
 * Del 302 · Knapparna längst ned: Schema (veckans schema; håll och dra fram/upp/bak för nästa, den här eller förra
 * veckan) och Resultat (håll för en meny med klassens ämnen — dra till ett ämne och släpp).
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
  s = laggTillAmne(s, { id: 'biB', klassId: 'b', namn: 'Biologi', bokId: 'ma', schema: [{ dag: 5, start: '13:00', slut: '14:00' }] });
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

describe('Del 302 · knapparna längst ned', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  let vibrationer: Array<number | number[]>;
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    vibrationer = [];
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (m: number | number[]) => { vibrationer.push(m); return true; } });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${ONS}T06:00:00Z`));
  });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); delete (document as { elementFromPoint?: unknown }).elementFromPoint; });
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const alla = (sel: string) => [...div.querySelectorAll(sel)] as HTMLElement[];
  const skicka = async (el: Element, typ: string, init: Record<string, unknown> = {}) => { await act(async () => { el.dispatchEvent(Object.assign(new Event(typ, { bubbles: true, cancelable: true }), init)); }); };
  const fram = async (ms: number) => { await act(async () => { vi.advanceTimersByTime(ms); }); };
  const tryck = async (el: Element | null) => { await act(async () => { (el as HTMLElement).click(); }); };
  const nav = (text: string) => [...q('[aria-label="Mobilmeny"]')!.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLElement;
  const visa = () => { act(() => { rot!.render(<Mobil s={bygg()} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '07:00' })} />); }); };
  const rubrik = () => q('.mb-rubrik h1')!.textContent;
  /** Håll fingret på en knapp i (180, 660) tills menyn visas. */
  const hall = async (knapp: HTMLElement) => { await skicka(knapp, 'pointerdown', { clientX: 180, clientY: 660, pointerId: 1 }); await fram(350); };

  it('Schema: veckans dagar med passen; pilarna byter vecka; ett pass visar lektionen och Klar går tillbaka till schemat', async () => {
    visa();
    expect(alla('[aria-label="Mobilmeny"] button').map((b) => b.textContent)).toEqual(['Översikt', 'Idag', 'Schema', 'Resultat']);
    await tryck(nav('Schema'));
    expect(nav('Schema').getAttribute('aria-current')).toBe('page');
    expect(rubrik()).toBe('Vecka 49');
    expect(alla('.mb-schemadag h2').map((h) => h.firstChild!.textContent!.trim())).toEqual(['Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag']);
    expect(q('.mb-schemadag.idag')!.getAttribute('aria-label')).toBe('Onsdag 2 december');
    const onsdag = alla('.mb-schemadag')[2];
    expect([...onsdag.querySelectorAll('.mb-schema-pass button')].map((b) => b.textContent)).toEqual(['08:25–09:158B Matematik3.2 Cirkelns area', '10:00–11:008A MatematikIngen planering']);
    expect(alla('.mb-schemadag')[0].querySelector('button')!.className).toBe('varit');    // måndagen har varit
    await tryck(q('button[aria-label="Nästa vecka"]'));
    expect(rubrik()).toBe('Vecka 50');
    await tryck(q('button[aria-label="Förra veckan"]'));
    await tryck(q('button[aria-label="Förra veckan"]'));
    expect(rubrik()).toBe('Vecka 48');
    // Del 312 · Mittknappen visar veckan som visas, och under den vägen tillbaka
    expect(q('.mb-veckomitt')!.textContent).toBe('v.48↑ v.49');
    expect(q('.mb-veckomitt')!.classList.contains('mb-nu-vecka')).toBe(false);
    await tryck(q('.mb-veckomitt'));
    expect(q('.mb-veckomitt')!.textContent).toBe('v.49');
    expect(q('.mb-veckomitt')!.classList.contains('mb-nu-vecka')).toBe(true);
    expect(rubrik()).toBe('Vecka 49');
    await tryck(alla('.mb-schemadag')[2].querySelector('.mb-schema-pass button'));
    expect(q('[role="dialog"] h1')!.textContent).toBe('8B Matematik');
    await tryck([...div.querySelectorAll('button')].find((b) => b.textContent === 'Klar')!);
    expect(q('[role="dialog"]')).toBeNull();
    expect(rubrik()).toBe('Vecka 49');
  });

  it('håll Schema och följ strålen: snett höger = nästa vecka, rakt upp = den här veckan, snett vänster = förra veckan', async () => {
    // Del 306 · Valen står snett uppåt vänster, rakt upp och snett uppåt höger om fingret, och strålarna leder dit.
    // Fingret i (180, 660): förra veckan i (80, 576), den här i (180, 520), nästa i (280, 576)
    visa();
    const knapp = nav('Schema');
    await hall(knapp);
    expect(vibrationer).toEqual([30]);
    expect(alla('.mb-veckomeny button').map((b) => b.textContent)).toEqual(['←v.48', '↑v.49', '→v.50']);   // Del 304: bara veckonummer med pil
    expect(alla('.mb-veckomeny button').map((b) => b.classList.contains('nu'))).toEqual([false, true, false]);
    expect(alla('.mb-veckomeny button').map((b) => b.getAttribute('aria-label'))).toEqual(['Förra veckan, vecka 48', 'Den här veckan, vecka 49', 'Nästa vecka, vecka 50']);
    await skicka(knapp, 'pointermove', { clientX: 265, clientY: 589, pointerId: 1 });
    expect(q('.mb-veckomeny')).toBeNull();                                       // fingret nådde valet — veckan väljs direkt
    await skicka(knapp, 'pointerup', { clientX: 265, clientY: 589, pointerId: 1 });
    await skicka(knapp, 'click');
    expect(rubrik()).toBe('Vecka 50');
    await hall(knapp);
    await skicka(knapp, 'pointermove', { clientX: 95, clientY: 589, pointerId: 1 });
    await skicka(knapp, 'pointerup', { pointerId: 1 }); await skicka(knapp, 'click');
    expect(rubrik()).toBe('Vecka 48');
    await hall(knapp);
    await skicka(knapp, 'pointermove', { clientX: 182, clientY: 540, pointerId: 1 });
    await skicka(knapp, 'pointerup', { pointerId: 1 }); await skicka(knapp, 'click');
    expect(rubrik()).toBe('Vecka 49');
    // ett kort tryck visar den här veckan
    await tryck(q('button[aria-label="Nästa vecka"]'));
    await skicka(knapp, 'pointerdown', { clientX: 180, clientY: 660, pointerId: 2 }); await fram(100);
    await skicka(knapp, 'pointerup', { pointerId: 2 }); await skicka(knapp, 'click');
    expect(rubrik()).toBe('Vecka 49');
  });

  it('Del 306 · strålarna: en per val, den fingret följer fylls — släpps fingret mer än halvvägs väljs veckan, annars står menyn kvar', async () => {
    visa();
    const knapp = nav('Schema');
    await hall(knapp);
    const straler = q('[data-testid="straler"]')!;
    expect(straler.querySelectorAll('polygon.mb-strale')).toHaveLength(3);
    expect(straler.querySelectorAll('linearGradient')).toHaveLength(3);
    // strålen mot den här veckan börjar smal vid fingret och är lika bred som valet (80) vid valet
    const pkt = (straler.querySelector('polygon[data-steg="0"]')!.getAttribute('points') ?? '').split(' ').map((p) => p.split(',').map(Number));
    expect(Math.abs(pkt[0][0] - pkt[3][0])).toBeCloseTo(18, 0);
    expect(Math.abs(pkt[1][0] - pkt[2][0])).toBeCloseTo(80, 0);
    expect([pkt[1][1], pkt[2][1]]).toEqual([520, 520]);
    // fingret en bit på väg mot förra veckan: den strålen fylls och de andra bleknar — Del 310: valet lyser först halvvägs
    await skicka(knapp, 'pointermove', { clientX: 140, clientY: 626, pointerId: 1 });
    const straler2 = q('[data-testid="straler"]')!;
    expect(straler2.classList.contains('foljer')).toBe(true);
    expect(q('polygon.mb-strale.over')!.getAttribute('data-steg')).toBe('-1');
    expect(q('.mb-strale-fyll')).not.toBeNull();
    expect(alla('.mb-veckomeny button').map((b) => b.classList.contains('over'))).toEqual([false, false, false]);
    expect(vibrationer).toEqual([30]);
    await skicka(knapp, 'pointermove', { clientX: 120, clientY: 610, pointerId: 1 });
    expect(alla('.mb-veckomeny button').map((b) => b.classList.contains('over'))).toEqual([true, false, false]);
    expect(vibrationer).toEqual([30, 8]);
    // fingret går åt andra hållet (nedåt): ingen stråle följs
    await skicka(knapp, 'pointermove', { clientX: 180, clientY: 690, pointerId: 1 });
    expect(q('.mb-strale-fyll')).toBeNull();
    // drygt halvvägs mot nästa vecka och släpp: veckan väljs
    await skicka(knapp, 'pointermove', { clientX: 240, clientY: 609, pointerId: 1 });
    expect(q('polygon.mb-strale.over')!.getAttribute('data-steg')).toBe('1');
    expect(alla('.mb-veckomeny button').map((b) => b.classList.contains('over'))).toEqual([false, false, true]);
    await skicka(knapp, 'pointerup', { pointerId: 1 }); await skicka(knapp, 'click');
    expect(q('.mb-veckomeny')).toBeNull();
    expect(rubrik()).toBe('Vecka 50');
    // en kort bit och släpp: menyn står kvar utan strålar, valen går att trycka på
    await hall(knapp);
    await skicka(knapp, 'pointermove', { clientX: 200, clientY: 643, pointerId: 1 });
    await skicka(knapp, 'pointerup', { pointerId: 1 }); await skicka(knapp, 'click');
    expect(q('.mb-veckomeny')!.classList.contains('fast')).toBe(true);
    expect(q('[data-testid="straler"]')).toBeNull();
  });

  it('Del 306 · veckan i menyn visas som en vecka också när kalendern var inzoomad på några dagar eller utzoomad på månader', async () => {
    localStorage.setItem('cp.mobil.schematyp', JSON.stringify('kalender'));
    for (const niva of ['d2', 'm2']) {
      localStorage.setItem('cp.mobil.schemaniva', JSON.stringify(niva));
      visa();
      await tryck(nav('Schema'));
      expect(q('.mb-kalender')!.getAttribute('data-niva')).toBe(niva);
      const knapp = nav('Schema');
      await hall(knapp);
      await skicka(knapp, 'pointermove', { clientX: 95, clientY: 589, pointerId: 1 });
      await skicka(knapp, 'pointerup', { pointerId: 1 }); await skicka(knapp, 'click');
      expect(q('.mb-kalender')!.getAttribute('data-niva')).toBe('v1');
      expect(rubrik()).toBe('Vecka 48');
      expect(alla('.mb-ts-dag').map((d) => d.textContent)).toEqual(['mån 23/11', 'tis 24/11', 'ons 25/11', 'tor 26/11', 'fre 27/11']);
      act(() => rot!.unmount()); rot = createRoot(div);
    }
  });

  it('släpps fingret utan svep står veckomenyn kvar: valen går att trycka på, och ett tryck utanför stänger', async () => {
    visa();
    const knapp = nav('Schema');
    await hall(knapp);
    await skicka(knapp, 'pointerup', { pointerId: 1 }); await skicka(knapp, 'click');
    expect(q('.mb-veckomeny')!.classList.contains('fast')).toBe(true);
    expect(nav('Översikt').getAttribute('aria-current')).toBe('page');               // ingen flik byttes av hållet
    await tryck(alla('.mb-veckomeny button')[0]);
    expect(rubrik()).toBe('Vecka 48');
    expect(q('.mb-veckomeny')).toBeNull();
    await hall(knapp);
    await skicka(knapp, 'pointerup', { pointerId: 1 }); await skicka(knapp, 'click');
    await skicka(q('[data-testid="navfang"]')!, 'pointerdown');
    expect(q('.mb-veckomeny')).toBeNull();
    expect(rubrik()).toBe('Vecka 48');
  });

  it('håll Resultat: klassens ämnen på en båge med strålar dit — ämnet lyser halvvägs och väljs när fingret släpps', async () => {
    // Del 312 · Samma strålar som i Schema. Fingret i (180, 660): Biologi i (100, 545), Matematik i (260, 545)
    visa();
    const knapp = nav('Resultat');
    await hall(knapp);
    const meny = q('[role="menu"][aria-label="Ämnen i 8B"]')!;
    expect([...meny.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Biologi', 'Matematik']);
    expect(meny.querySelector('.vald')!.textContent).toBe('Matematik');
    expect(meny.querySelector('.mb-amnesmeny-klass')!.textContent).toBe('8B');
    expect([...meny.querySelectorAll('polygon.mb-strale')].map((p) => p.getAttribute('data-val'))).toEqual(['biB', 'maB']);
    const bio = meny.querySelector('[data-amne="biB"]') as HTMLElement;
    expect([Math.round(parseFloat(bio.style.left)), Math.round(parseFloat(bio.style.top))]).toEqual([100, 545]);
    // en bit på väg: strålen fylls men ämnet lyser inte ännu
    await skicka(knapp, 'pointermove', { clientX: 160, clientY: 632, pointerId: 1 });
    expect(q('.mb-strale-fyll')).not.toBeNull();
    expect(bio.classList.contains('over')).toBe(false);
    // halvvägs: ämnet lyser
    await skicka(knapp, 'pointermove', { clientX: 130, clientY: 590, pointerId: 1 });
    expect(bio.classList.contains('over')).toBe(true);
    await skicka(knapp, 'pointerup', { clientX: 130, clientY: 590, pointerId: 1 }); await skicka(knapp, 'click');
    expect(q('[role="menu"]')).toBeNull();
    expect(nav('Resultat').getAttribute('aria-current')).toBe('page');
    expect((q('select[aria-label="Ämne"]') as HTMLSelectElement).value).toBe('biB');
  });

  it('släpps fingret utanför ämnena står menyn kvar och ett ämne går att trycka på; ett kort tryck visar bara Resultat', async () => {
    visa();
    const knapp = nav('Resultat');
    await hall(knapp);
    await skicka(knapp, 'pointermove', { clientX: 60, clientY: 300, pointerId: 1 });   // Del 312 · vid sidan av strålarna
    await skicka(knapp, 'pointerup', { pointerId: 1 }); await skicka(knapp, 'click');
    const meny = q('.mb-amnesmeny')!;
    expect(meny.classList.contains('fast')).toBe(true);
    await tryck(meny.querySelector('[data-amne="maB"]'));
    expect((q('select[aria-label="Ämne"]') as HTMLSelectElement).value).toBe('maB');
    await tryck(nav('Översikt'));
    await tryck(nav('Resultat'));
    expect(q('.mb-amnesmeny')).toBeNull();
    expect(nav('Resultat').getAttribute('aria-current')).toBe('page');
  });
});
