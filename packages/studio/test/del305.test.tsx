// @vitest-environment jsdom
/**
 * Del 305 · Rullreglaget i Resultat (läxförhör, exit tickets eller båda), elevernas kurvor i egna färger med förnamnet på
 * en skylt i samma färg, översiktens Anpassning med antalet nya och krysslistan, ljudsignalen vid larm och
 * krysslistan med vanliga anpassningar i elevkortet.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  bokFromImport, importeraResultat, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, sparaBok,
  tomStruktur, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';
import { ELEV_FARGER, elevFarg, textPaFarg } from '../src/mobil/Trend';
import { ljusFarg } from '../src/mobil/Kalender';
import { spelaLjud } from '../src/mobil/ljud';
import { AnpassningarPanel } from '../src/RiskLarm';
import { lasStruktur, sparaStruktur } from '../src/store';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [{ id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10' }, { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12' }] },
}));
const NAMN = ['Anna Berg', 'Omar Ali', 'Pia Provlund', 'Ted Testsson', 'Örjan Övnegård', 'Ny Elevsson'];
/**
 * 8B Matematik, sex läxförhör (tisdagar 20/10–24/11; de fem senaste räknas). Poäng av 10 på de fem senaste:
 * Anna 5 6 7 8 9 (Stigande), Omar 5 4 5 4 5 (Riskzon), Pia 10 9 10 10 9 (Stabil), Ted 10 10 10 9 9 (Stabil, sjunker),
 * Örjan 8 7 6 5 4 (Riskzon, sjunker), Ny Elevsson 5 10 5 10 6 (Ojämn utveckling). Alla har 80 % på en exit ticket.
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
  // en exit ticket, så att målet i Trendkluster är 70 % (lägsta kravet i urvalet)
  s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla: 'socrative-exit', prov: 'E1', datum: '2026-10-21', rader: NAMN.map((namn) => ({ namn, poang: 8, maxPoang: 10 })) }).s;
  return laggInBamForslag(s, 'matematik');
}
const ONS = '2026-12-02';


const riskbok = (id: string, titel: string, antal: number) => bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id, titel, förlag: 'Liber', ämne: titel, årskurs: 8, kapitelMeta: { '1': { name: 'Kapitel 1', col: '#2f5aa8' } } },
  lektioner: { '1': Array.from({ length: antal }, (_, i) => ({ id: i + 1, type: 'regular', avsnitt: `1.${i + 1} Avsnitt`, del: 1, ett: '1–10' })) },
}));
const RISKNAMN: Record<string, string> = { e1: 'Omar Ali', e2: 'Anna Berg', e3: 'Pia Provlund', e4: 'Ted Testsson', e5: 'Örjan Övnegård' };
/** Del 294:s elever i riskzonen (Matematik pågår på onsdagar). */
function byggRisk(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, riskbok('ma', 'Matematik', 40));
  s = sparaBok(s, riskbok('ke', 'Kemi', 2));
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma/NO' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  for (const [id, namn] of Object.entries(RISKNAMN)) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 3, start: '08:25', slut: '09:15' }] });
  s = laggTillAmne(s, { id: 'keB', klassId: 'b', namn: 'Kemi', bokId: 'ke', schema: [{ dag: 4, start: '10:00', slut: '11:00' }] });
  s = laggTillAmne(s, { id: 'biB', klassId: 'b', namn: 'Biologi', schema: [{ dag: 5, start: '10:00', slut: '11:00' }] });
  s = registreraPlanering(s, { id: 'pm', amneId: 'maB', bokId: 'ma', skapad: '2026-08-01' });
  s = registreraPlanering(s, { id: 'pk', amneId: 'keB', bokId: 'ke', skapad: '2026-08-01' });
  const exit = (amneId: string, prov: string, datum: string, poang: Record<string, number>) => {
    s = importeraResultat(s, { klassId: 'b', amneId, kalla: 'socrative-exit', prov, datum, rader: Object.entries(poang).map(([namn, p]) => ({ namn, poang: p, maxPoang: 10 })) }).s;
  };
  const alla = (p: Record<string, number>) => ({ 'Omar Ali': 10, 'Anna Berg': 10, 'Pia Provlund': 10, 'Ted Testsson': 10, 'Örjan Övnegård': 10, ...p });
  exit('maB', 'M1', '2026-11-02', alla({ 'Omar Ali': 3, 'Anna Berg': 3, 'Pia Provlund': 3, 'Ted Testsson': 3 }));
  exit('maB', 'M2', '2026-11-03', alla({ 'Omar Ali': 3, 'Anna Berg': 3, 'Pia Provlund': 3, 'Ted Testsson': 3 }));
  ['2026-11-04', '2026-11-05', '2026-11-06', '2026-11-09'].forEach((d, i) => exit('maB', `T${i + 1}`, d, { 'Ted Testsson': 10 }));
  exit('maB', 'T5', '2026-11-10', { 'Ted Testsson': 1 });
  exit('biB', 'B1', '2026-11-12', alla({ 'Omar Ali': 2 }));
  exit('biB', 'B2', '2026-11-19', alla({ 'Omar Ali': 2 }));
  exit('keB', 'K1', '2026-09-10', alla({ 'Pia Provlund': 2 }));
  exit('keB', 'K2', '2026-09-17', alla({ 'Pia Provlund': 2 }));
  return laggInBamForslag(s, 'matematik');
}

type Bro = Record<string, unknown>;
const satt = (bro: Bro | undefined) => { if (bro === undefined) delete (globalThis as Bro).SuperTeachAndroid; else (globalThis as Bro).SuperTeachAndroid = bro; };
const cirkel = (varv: number, steg = 24, r = 60, cx = 180, cy = 400) => Array.from({ length: Math.round(Math.abs(varv) * steg) + 1 }, (_, i) => {
  const v = (Math.sign(varv) * i * 2 * Math.PI) / steg;
  return { x: cx + r * Math.cos(v), y: cy + r * Math.sin(v) };
});

describe('Del 305 · färgerna', () => {
  it('åtta färger i fast ordning, sedan samma färger streckade; texten på skylten är den som syns bäst', () => {
    expect(ELEV_FARGER).toHaveLength(8);
    expect([elevFarg(0), elevFarg(8), elevFarg(17)]).toEqual([{ farg: '#257de0', streck: undefined }, { farg: '#257de0', streck: '5 3' }, { farg: '#f47230', streck: '1.5 2.5' }]);
    expect(ELEV_FARGER.map(textPaFarg)).toEqual(['#ffffff', '#1B2A41', '#1B2A41', '#1B2A41', '#1B2A41', '#ffffff', '#ffffff', '#ffffff']);
  });
  it('schemats färger ljusas till bakgrunder', () => {
    expect(ljusFarg('#8d4a2f')).toBe('#eadeda');
    expect(ljusFarg('hsl(120, 45%, 32%)')).toBe('hsl(120, 45%, 88%)');
    expect(ljusFarg('okänd')).toBe('#F3F6FB');
  });
});

describe('Del 305 · ljudet', () => {
  afterEach(() => { satt(undefined); delete (globalThis as Bro).AudioContext; });
  it('i appen spelar telefonen signalen; i webbläsaren Web Audio; av spelar ingenting', () => {
    const spelat: string[] = [];
    satt({ version: () => 8, sattLarm: () => 0, hamtaLarm: () => '', ljud: (n: string) => { spelat.push(n); return true; } });
    expect([spelaLjud('dubbelpip'), spelaLjud('av')]).toEqual([true, false]);
    expect(spelat).toEqual(['dubbelpip']);
    satt(undefined);
    const toner: number[] = [];
    const param = () => ({ setValueAtTime: (v: number) => { toner.push(v); }, linearRampToValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} });
    (globalThis as Bro).AudioContext = class { currentTime = 0; destination = {}; createOscillator() { return { type: '', frequency: param(), connect: () => {}, start: () => {}, stop: () => {} }; } createGain() { return { gain: { setValueAtTime: () => {}, linearRampToValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} }, connect: () => {} }; } };
    expect(spelaLjud('mjuk')).toBe(true);
    expect(toner).toEqual([523, 659]);
  });
  it('Android-appen gör tonerna själv och spelar dem vid larmet', () => {
    const java = (namn: string) => readFileSync(resolve(__dirname, '../../..', `android/app/src/main/java/se/superteach/mobil/${namn}.java`), 'utf-8');
    expect(java('Ljud')).toContain('case "dubbelpip": return new int[][] { { 880, 110, 90 }, { 880, 110, 0 } };');
    expect(java('LarmBro')).toContain('public boolean ljud(String namn)');
    expect(java('LarmMottagare')).toContain('Ljud.spela(ljud)');
    expect(java('Larm')).toContain('i.putExtra(LJUD, larm.optString(LJUD, "av"));');
  });
});

describe('Del 305 · mobilvyn', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${ONS}T06:30:00Z`));
  });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); satt(undefined); });
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const alla = (sel: string) => [...div.querySelectorAll(sel)] as HTMLElement[];
  const skicka = async (el: Element, typ: string, init: Record<string, unknown> = {}) => { await act(async () => { el.dispatchEvent(Object.assign(new Event(typ, { bubbles: true, cancelable: true }), init)); }); };
  const fram = async (ms: number) => { await act(async () => { vi.advanceTimersByTime(ms); }); };
  const tryck = async (el: Element | null) => { await act(async () => { (el as HTMLElement).click(); }); };
  const nav = (text: string) => [...q('[aria-label="Mobilmeny"]')!.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLElement;
  const visa = () => { act(() => { rot!.render(<Mobil s={bygg()} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '07:30' })} />); }); };

  it('rullreglaget: läxförhör, exit tickets eller båda — testen följer valet, och appen minns det', async () => {
    // Del 306 · Reglaget står i rubriken på Senaste test (läxa, exit, båda); nyckeltalen visas alltid båda
    visa();
    await tryck(nav('Resultat'));
    const val = () => alla('[role="radiogroup"][aria-label="Visa resultat för"] button');
    expect(q('.mb-resultat-reglage [role="radiogroup"]')).not.toBeNull();       // Del 312 · längst ned, ovanför menyraden
    expect(val().map((b) => [b.textContent, b.getAttribute('aria-label'), b.getAttribute('aria-checked')])).toEqual([['Läxa', 'Läxförhör', 'false'], ['Exit', 'Exit tickets', 'false'], ['Båda', 'Båda', 'true']]);
    const kort = () => alla('.mb-nyckeltal > button').map((b) => b.getAttribute('aria-label'));
    const test = () => alla('[aria-label="Senaste test"] li').map((li) => li.textContent!.split(' ')[0]);
    expect(kort()).toEqual(['Läxförhör', 'Exit ticket']);
    await tryck(val()[0]);
    expect(kort()).toEqual(['Läxförhör', 'Exit ticket']);
    expect(new Set(test())).toEqual(new Set(['Läxförhör']));
    await tryck(val()[1]);
    expect(new Set(test())).toEqual(new Set(['Exit']));
    expect(JSON.parse(localStorage.getItem('cp.mobil.resultattyp')!)).toBe('exit');
    // rulla reglaget åt höger med fingret: båda
    const reglage = q('[aria-label="Visa resultat för"]')!;
    await skicka(reglage, 'pointerdown', { clientX: 100 }); await skicka(reglage, 'pointerup', { clientX: 160 });
    expect(val().map((b) => b.getAttribute('aria-checked'))).toEqual(['false', 'false', 'true']);
    expect(JSON.parse(localStorage.getItem('cp.mobil.resultattyp')!)).toBe('bada');
  });

  it('elevernas kurvor har egna färger, och förnamnet står på en skylt i kurvans färg', async () => {
    visa();
    await tryck(nav('Resultat'));
    const kortet = q('button[aria-label="Läxförhör"]')!;
    await skicka(kortet, 'pointerdown', { clientX: 90, clientY: 210, pointerId: 1 }); await fram(350);
    await skicka(kortet, 'pointermove', { clientX: 160, clientY: 210, pointerId: 1 });       // fram: över målet (tre elever)
    await skicka(kortet, 'pointerup', { pointerId: 1 });                                       // Del 310: valet görs när fingret släpps
    const fang = q('.mb-trend-fang')!;
    await skicka(fang, 'pointerdown', { clientX: 240, clientY: 400, pointerId: 2 });
    for (const p of cirkel(1)) await skicka(fang, 'pointermove', { clientX: p.x, clientY: p.y, pointerId: 2, buttons: 1 });
    const linjer = alla('.mb-trend-elev').map((p) => p.style.stroke);
    expect(linjer).toHaveLength(3);
    expect(new Set(linjer).size).toBe(3);
    const skyltar = alla('.mb-trend-initialyta');
    expect(skyltar.map((g) => g.querySelector('text')!.textContent)).toEqual(['Ny', 'Pia', 'Ted']);
    // skyltens färg = kurvans färg
    const elevFor = alla('.mb-trend-elev').map((p) => p.getAttribute('data-elev'));
    expect(skyltar.map((g) => g.querySelector('rect')!.style.fill)).toEqual(skyltar.map((_, i) => linjer[i]));
    expect(elevFor).toHaveLength(3);
  });

  it('översikten: bara Anpassning och antalet nya; eleverna kryssas i en lista som sparas i telefonen', async () => {
    act(() => { rot!.render(<Mobil s={byggRisk()} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '07:30' })} />); });
    const kort = q('[aria-label="Anpassning"]')!;
    const knapp = kort.querySelector('.mb-risk-vaxla') as HTMLElement;
    expect(knapp.textContent).toBe('Anpassning1 ny▸');                          // Anna är ny i riskzonen
    await tryck(knapp);
    const kryss = () => [...kort.querySelectorAll('.mb-anp-kryss')] as HTMLInputElement[];
    expect(kryss().length).toBeGreaterThan(0);
    expect(kryss().every((k) => !k.checked)).toBe(true);
    const vanlig = kryss().find((k) => !k.closest('li')!.classList.contains('ovanlig'))!;
    const forsta = vanlig.closest('li')!.querySelector('.mb-initial')!.textContent;
    await tryck(vanlig);
    expect(knapp.textContent).toBe('Anpassning1 ny▾');                          // en vanlig elev kryssad: Anna är fortfarande ny
    const kryssad = [...kort.querySelectorAll('li.kryssad')];
    expect(kryssad).toHaveLength(1);
    expect(kryssad[0].querySelector('.mb-initial')!.textContent).toBe(forsta);
    expect(kort.querySelector('[aria-label="Elever i riskzonen"] > li:last-child')!.classList.contains('kryssad')).toBe(true);   // kryssade sist
    expect((JSON.parse(localStorage.getItem('cp.mobil.anpkryss')!) as string[])).toHaveLength(1);
    // kryssas den nya eleven försvinner ”1 ny”
    const anna = kryss().find((k) => k.closest('li')!.classList.contains('ovanlig') && !k.checked)!;
    await tryck(anna);
    expect(knapp.textContent).toBe('Anpassning▾');
    await tryck(kort.querySelector('li.kryssad .mb-anp-kryss'));
    await tryck(kort.querySelector('li.kryssad .mb-anp-kryss'));
    expect(kort.querySelectorAll('li.kryssad')).toHaveLength(0);
  });

  it('ljud vid larm: fem val med pip som standard; valet spelar signalen och följer med larmen till telefonen', async () => {
    const spelat: string[] = []; const satta: string[] = [];
    satt({ version: () => 8, sattLarm: (j: string) => { satta.push(j); return 0; }, hamtaLarm: () => '', saknas: () => '', ljud: (n: string) => { spelat.push(n); return true; }, vibrera: () => true });
    act(() => { rot!.render(<Mobil s={byggRisk()} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '07:30' })} />); });
    const val = () => alla('[role="radiogroup"][aria-label="Ljud vid larm"] button');
    expect(val().map((b) => [b.textContent, b.getAttribute('aria-checked')])).toEqual([['Av', 'false'], ['Pip', 'true'], ['Dubbel', 'false'], ['Ding', 'false'], ['Mjuk', 'false']]);
    expect(val()[3].getAttribute('aria-label')).toBe('Ding-dong som klingar av');
    await tryck(val()[3]);
    expect(spelat).toEqual(['ding']);
    expect(JSON.parse(localStorage.getItem('cp.mobil.larm')!).ljud).toBe('ding');
    const sista = JSON.parse(satta[satta.length - 1]) as Array<{ ljud: string }>;
    expect(sista.length).toBeGreaterThan(0);
    expect(sista.every((l) => l.ljud === 'ding')).toBe(true);
    await tryck([...div.querySelectorAll('button')].find((b) => b.textContent === 'Testa larmet')!);
    expect(spelat).toEqual(['ding', 'ding']);
  });
});

describe('Del 305 · krysslistan i elevkortet', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; });
  it('vanliga anpassningar kryssas i och ur, i ämnet som är valt', async () => {
    sparaStruktur(bygg());
    const div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    const medd: string[] = [];
    const rita = () => act(() => { rot!.render(<AnpassningarPanel s={lasStruktur()} elevId="e2" amneId="maB" idag={ONS} kor={(fn, m) => { sparaStruktur(fn()); medd.push(m); rita(); }} />); });
    rita();
    const ruta = (t: string) => div.querySelector(`[aria-label="Vanliga anpassningar"] input[aria-label="${t}"]`) as HTMLInputElement;
    expect(div.querySelector('[aria-label="Vanliga anpassningar"] legend')!.textContent).toBe('Kryssa i — gäller Matematik från i dag');
    expect(ruta('Extra startstöd').checked).toBe(false);
    await act(async () => { ruta('Extra startstöd').click(); });
    expect(lasStruktur().anpassningar!.map((a) => [a.elevId, a.amneId, a.text, a.datum])).toEqual([['e2', 'maB', 'Extra startstöd', ONS]]);
    expect(ruta('Extra startstöd').checked).toBe(true);
    expect(medd).toEqual(['Extra startstöd inlagd för Omar Ali i Matematik.']);
    await act(async () => { ruta('Extra startstöd').click(); });
    expect(lasStruktur().anpassningar).toEqual([]);
    expect(ruta('Extra startstöd').checked).toBe(false);
  });
});
