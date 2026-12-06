// @vitest-environment jsdom
/**
 * Del 303 · Testlarmet gör som när tiden för larmet är inne (vibration genom telefonen i appen, lampan, lektionen som
 * när larmet går) och Klar går till Översikt; vibrationen i appen går genom bron; rubriken Anpassning; anonymt läge
 * som en liten flik högst upp till vänster som stängs av med fingeravtrycket.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  MOBIL_VIBRATION, amnesPlanFor, bokFromImport, importeraResultat, laggInBamForslag, laggTillAmne, laggTillAnpassning, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst,
  registreraPlanering, resetIdRaknare, sattGruppLektion, sparaBok, sparaGrupp, tomStruktur, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';
import { vibrera } from '../src/mobil/vibration';
import { sattAnonymtLage, useAnonymt } from '../src/store';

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
type Bro = Record<string, unknown>;
const satt = (bro: Bro | undefined) => { if (bro === undefined) delete (globalThis as Bro).SuperTeachAndroid; else (globalThis as Bro).SuperTeachAndroid = bro; };

describe('Del 303 · vibrationen', () => {
  afterEach(() => satt(undefined));
  it('i appen går vibrationen genom telefonen — som ett alarm vid larm, annars som en känning', () => {
    const anrop: Array<[string, boolean]> = [];
    satt({ version: () => 7, sattLarm: () => 0, hamtaLarm: () => '', vibrera: (m: string, larm: boolean) => { anrop.push([m, larm]); return true; } });
    expect(vibrera([400, 200, 400], true)).toBe(true);
    expect(vibrera(30)).toBe(true);
    expect(vibrera([0, 0])).toBe(false);
    expect(anrop).toEqual([['400,200,400', true], ['30', false]]);
  });
  it('i webbläsaren navigator.vibrate', () => {
    const anrop: unknown[] = [];
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (m: unknown) => { anrop.push(m); return true; } });
    expect([vibrera([200, 100]), vibrera(30)]).toEqual([true, true]);
    expect(anrop).toEqual([[200, 100], 30]);
  });
  it('bron vibrerar med telefonens Vibrator och svarar lampans status', () => {
    const java = (namn: string) => readFileSync(resolve(__dirname, '../../..', `android/app/src/main/java/se/superteach/mobil/${namn}.java`), 'utf-8');
    expect(java('LarmBro')).toContain('public boolean vibrera(String monster, boolean larm)');
    expect(java('LarmBro')).toContain('public String lampStatus()');
    expect(java('LarmBro')).toMatch(/public int version\(\) \{\s+return [78];/);   // Del 305: v8
    expect(java('LarmMottagare')).toContain('if (reserv == null) reserv = id;');
  });
});

describe('Del 303 · mobilvyn', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  let vib: unknown[];
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    vib = [];
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (m: unknown) => { vib.push(m); return true; } });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${ONS}T05:00:00Z`));
  });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); satt(undefined); act(() => sattAnonymtLage(false)); });
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const knapp = (text: string) => [...div.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLElement;
  const tryck = async (el: Element | null) => { await act(async () => { (el as HTMLElement).click(); }); };
  const nav = (text: string) => [...q('[aria-label="Mobilmeny"]')!.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLElement;
  const visa = () => { act(() => { rot!.render(<Mobil s={bygg()} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '06:00' })} />); }); };

  it('Testa larmet: vibrerar som ett alarm genom telefonen, blinkar med lampan och visar lektionen som när larmet går', async () => {
    const vibbar: Array<[string, boolean]> = []; const lampa: number[] = [];
    localStorage.setItem('cp.mobil.larm', JSON.stringify({ blinkLampa: true }));
    satt({ version: () => 7, sattLarm: () => 0, hamtaLarm: () => '', saknas: () => '', vibrera: (m: string, larm: boolean) => { vibbar.push([m, larm]); return true; }, lampa: (n: number) => { lampa.push(n); return true; } });
    visa();
    await tryck(knapp('Testa larmet'));
    expect(vibbar).toEqual([[MOBIL_VIBRATION.normal.start.join(','), true]]);
    expect(lampa).toEqual([6]);
    expect(vib).toEqual([]);                                                     // webbvyns egen vibration används inte i appen
    const larm = q('[role="dialog"]')!;
    expect(larm.querySelector('.mb-larm-besked')!.textContent).toContain('Testlarm · börjar om 5 min');
    expect(larm.textContent).not.toContain('Förhandsvisning');
    // som vid larmets klockslag: lektionstid — stödet står under Support
    expect(larm.querySelector('[aria-label="Support"]')).not.toBeNull();
    expect(larm.querySelector('[aria-label="Extra startstöd"]')).toBeNull();
    // Klar går tillbaka till Översikt
    await tryck(knapp('Klar'));
    expect(q('[role="dialog"]')).toBeNull();
    expect(nav('Översikt').getAttribute('aria-current')).toBe('page');
  });

  it('i webbläsaren vibrerar testlarmet med navigator.vibrate; Klar efter bläddring går också till Översikt', async () => {
    visa();
    await tryck(nav('Idag'));
    await tryck(nav('Översikt'));
    await tryck(knapp('Testa larmet'));
    expect(vib).toEqual([MOBIL_VIBRATION.normal.start]);
    await tryck(q('button[aria-label="Nästa lektion"]'));
    expect(q('[role="dialog"] h1')!.textContent).toBe('8A Matematik');
    await tryck(knapp('Klar'));
    expect(nav('Översikt').getAttribute('aria-current')).toBe('page');
  });

  it('anonymt läge: inget band och inget märke — en liten flik högst upp till vänster', async () => {
    act(() => sattAnonymtLage(true));
    visa();
    expect(q('.anonymt-band')).toBeNull();
    expect(q('.anonymt-marke')).toBeNull();
    expect(q('.mb')!.getAttribute('data-anonymt')).toBe('ja');
    const flik = q('button.mb-anonymt-flik')!;
    expect(flik.getAttribute('aria-label')).toBe('Anonymt läge');
    expect(q('[role="dialog"][aria-label="Anonymt läge"]')).toBeNull();
    await tryck(flik);
    const ruta = q('[role="dialog"][aria-label="Anonymt läge"]')!;
    expect(ruta.querySelector('b')!.textContent).toBe('Anonymt läge');
    await tryck(ruta.querySelector('[aria-label="Stäng rutan"]'));
    expect(q('[role="dialog"][aria-label="Anonymt läge"]')).toBeNull();
  });

  it('i appen stängs anonymt läge av med fingeravtrycket — fel finger lämnar det på', async () => {
    const fragor: Array<{ id: string; syfte: string }> = [];
    satt({ version: () => 7, sattLarm: () => 0, hamtaLarm: () => '', saknas: () => '', bekrafta: (id: string, syfte: string) => { fragor.push({ id, syfte }); } });
    const svara = async (ok: boolean) => { const f = fragor[fragor.length - 1]; await act(async () => { window.dispatchEvent(new CustomEvent('superteach-bekraftad', { detail: { id: f.id, ok } })); }); };
    act(() => sattAnonymtLage(true));
    let lage = true;
    function Lyssna() { lage = useAnonymt(); return null; }
    act(() => { rot!.render(<><Lyssna /><Mobil s={bygg()} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '06:00' })} /></>); });
    await tryck(q('button.mb-anonymt-flik'));
    await tryck(knapp('🔒 Stäng av med fingeravtryck'));
    expect(fragor.map((f) => f.syfte)).toEqual(['Stäng av anonymt läge']);
    await svara(false);
    expect(lage).toBe(true);
    expect(q('[aria-label="Anonymt läge"][role="dialog"]')!.textContent).toContain('Fingeravtrycket bekräftades inte — anonymt läge är kvar.');
    await tryck(knapp('🔒 Stäng av med fingeravtryck'));
    await svara(true);
    expect(lage).toBe(false);
    expect(q('button.mb-anonymt-flik')).toBeNull();
  });

  it('utan fingeravtryck (webbläsaren) frågar knappen först', async () => {
    act(() => sattAnonymtLage(true));
    visa();
    await tryck(q('button.mb-anonymt-flik'));
    await tryck(knapp('Stäng av anonymt läge'));
    expect(q('[aria-label="Visa riktiga namn?"]')).not.toBeNull();
    await tryck(knapp('Avbryt'));
    expect(q('button.mb-anonymt-flik')).not.toBeNull();
    await tryck(knapp('Stäng av anonymt läge'));
    await tryck(knapp('Ja, visa namnen'));
    expect(q('button.mb-anonymt-flik')).toBeNull();
  });
});
