// @vitest-environment jsdom
/**
 * Del 297 · Lampan i Android-appen tänds av appen (inte genom kameran), och vibrationen vid larm går att ställa in.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  MOBIL_STANDARD, MOBIL_VIBRATION, bokFromImport, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilInstallningar, mobilLarmSchema,
  registreraPlanering, resetIdRaknare, sparaBok, tomStruktur, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';
import { larmTillAndroid } from '../src/mobil/android';
import { blinkaLampa } from '../src/mobil/lampa';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': Array.from({ length: 10 }, (_, i) => ({ id: i + 1, type: 'regular', avsnitt: `3.${i + 1} Avsnitt`, del: 1, ett: '1–10' })) },
}));
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillElev(s, { id: 'e1', klassId: 'b', namn: 'Omar Ali', grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 3, start: '08:25', slut: '09:15' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  return laggInBamForslag(s, 'matematik');
}
const ONS = '2026-12-02';

describe('Del 297 · vibrationen', () => {
  it('fyra val: av, kort, normal och lång — normal som förut; ett okänt sparat värde blir normal', () => {
    expect(MOBIL_STANDARD.vibration).toBe('normal');
    expect(MOBIL_VIBRATION.normal).toEqual({ start: [400, 200, 400], slut: [200, 120, 200, 120, 200] });
    expect(MOBIL_VIBRATION.av).toEqual({ start: [], slut: [] });
    expect(MOBIL_VIBRATION.lang.start.reduce((a, b) => a + b, 0)).toBeGreaterThan(MOBIL_VIBRATION.kort.start.reduce((a, b) => a + b, 0));
    expect(mobilInstallningar({ vibration: 'lang' }).vibration).toBe('lang');
    expect(mobilInstallningar({ vibration: 'storm' }).vibration).toBe('normal');
    expect(mobilInstallningar({}).vibration).toBe('normal');
  });

  it('telefonens larm får vibrationen med sig', () => {
    const json = JSON.parse(larmTillAndroid(mobilLarmSchema(bygg(), 'la', ONS, MOBIL_STANDARD, 0), false, 'kort')) as Array<Record<string, unknown>>;
    expect(json.map((x) => x.vibration)).toEqual(['kort', 'kort', 'kort']);   // Del 317: också morgonens påminnelse om utskrifter
  });
});

describe('Del 297 · i mobilen', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  let vibrationer: unknown[];
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    vibrationer = [];
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (m: unknown) => { vibrationer.push(m); return true; } });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${ONS}T06:30:00Z`));
  });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; delete (globalThis as Record<string, unknown>).SuperTeachAndroid; vi.useRealTimers(); });
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
  const visa = (tid = '07:30') => { act(() => { rot!.render(<Mobil s={bygg()} onDator={() => {}} klocka={() => ({ datum: ONS, tid })} />); }); };
  const val = (namn: string) => [...q('[aria-label="Vibration vid larm"]')!.querySelectorAll('button')].find((b) => b.textContent === namn) as HTMLElement;

  it('vibrationen väljs i Översikt och vibrerar en gång som prov; valet sparas', async () => {
    visa();
    expect([...q('[aria-label="Vibration vid larm"]')!.querySelectorAll('button')].map((b) => [b.textContent, b.getAttribute('aria-checked')])).toEqual([['Av', 'false'], ['Kort', 'false'], ['Normal', 'true'], ['Lång', 'false']]);
    await tryck(val('Lång'));
    expect(vibrationer).toEqual([MOBIL_VIBRATION.lang.start]);
    expect(val('Lång').getAttribute('aria-checked')).toBe('true');
    expect(JSON.parse(localStorage.getItem('cp.mobil.larm')!).vibration).toBe('lang');
    await tryck(val('Av'));
    expect(vibrationer).toHaveLength(1);                                         // Av vibrerar inte som prov
  });

  it('med vibrationen av går larmet utan vibration — lektionen visas ändå', () => {
    localStorage.setItem('cp.mobil.larm', JSON.stringify({ vibration: 'av' }));
    visa('08:21');
    expect(q('[role="dialog"][aria-label="Lektionen börjar snart"]')).not.toBeNull();
    expect(vibrationer).toEqual([]);
  });

  it('kort vibration vid larmet före start', () => {
    localStorage.setItem('cp.mobil.larm', JSON.stringify({ vibration: 'kort' }));
    visa('08:21');
    expect(vibrationer).toEqual([MOBIL_VIBRATION.kort.start]);
  });

  it('Android-appen: lampans reglage stannar på — lampan tänds av appen och blinkar två gånger som prov', async () => {
    const blinkningar: number[] = [];
    (globalThis as Record<string, unknown>).SuperTeachAndroid = { version: () => 5, sattLarm: () => 0, hamtaLarm: () => '', saknas: () => '', lampa: (n: number) => { blinkningar.push(n); return true; } };
    visa();
    const reglage = q('[aria-label="Blinka med lampan vid larm"]')!;
    await tryck(reglage);
    expect(blinkningar).toEqual([2]);
    expect(reglage.getAttribute('aria-checked')).toBe('true');
    expect(JSON.parse(localStorage.getItem('cp.mobil.larm')!).blinkLampa).toBe(true);
  });

  it('Android-appen utan lampa: reglaget går tillbaka till av och säger varför', async () => {
    (globalThis as Record<string, unknown>).SuperTeachAndroid = { version: () => 5, sattLarm: () => 0, hamtaLarm: () => '', saknas: () => '', lampa: () => false };
    visa();
    const reglage = q('[aria-label="Blinka med lampan vid larm"]')!;
    await tryck(reglage);
    expect(reglage.getAttribute('aria-checked')).toBe('false');
    expect(div.textContent).toContain('Appen hittade ingen lampa att tända. Skärmen kan blinka i stället.');
  });

  it('Del 303 · en äldre app utan lampa i bron: reglaget går tillbaka och säger att appen ska uppdateras', async () => {
    (globalThis as Record<string, unknown>).SuperTeachAndroid = { version: () => 4, sattLarm: () => 0, hamtaLarm: () => '', saknas: () => '' };
    visa();
    const reglage = q('[aria-label="Blinka med lampan vid larm"]')!;
    await tryck(reglage);
    expect(reglage.getAttribute('aria-checked')).toBe('false');
    expect(div.textContent).toContain('Den här versionen av appen kan inte tända lampan. Tryck på Sök efter uppdatering av appen');
  });

  it('Del 303 · fel när appen frågar efter lampan står i beskedet', async () => {
    (globalThis as Record<string, unknown>).SuperTeachAndroid = { version: () => 7, sattLarm: () => 0, hamtaLarm: () => '', saknas: () => '', lampa: () => false, lampStatus: () => 'fel: CameraAccessException' };
    visa();
    await tryck(q('[aria-label="Blinka med lampan vid larm"]')!);
    expect(div.textContent).toContain('Appen hittade ingen lampa att tända (fel: CameraAccessException).');
  });

  it('blinkaLampa använder appen när den finns, och kameran annars', async () => {
    (globalThis as Record<string, unknown>).SuperTeachAndroid = { version: () => 5, sattLarm: () => 0, hamtaLarm: () => '', lampa: (n: number) => n === 6 };
    expect(await blinkaLampa()).toBe('ok');
    expect(await blinkaLampa(2)).toBe('saknas');
    delete (globalThis as Record<string, unknown>).SuperTeachAndroid;
    expect(await blinkaLampa(2)).toBe('saknas');                                // jsdom har ingen kamera
  });
});

describe('Del 297 · Android-projektet', () => {
  const java = (namn: string) => readFileSync(resolve(__dirname, '../../..', `android/app/src/main/java/se/superteach/mobil/${namn}.java`), 'utf-8');
  it('bron tänder lampan direkt, och larmet vibrerar med det valda mönstret — eller inte alls', () => {
    expect(java('LarmBro')).toContain('public boolean lampa(int antal)');
    const mottagare = java('LarmMottagare');
    expect(mottagare).toContain('static long[] monster(String vibration, boolean slut)');
    expect(mottagare).toContain('case "av": return null;');
    expect(mottagare).toContain('new long[] { 0, 400, 200, 400 }');            // normal: samma som webbappens mönster
    expect(java('Larm')).toContain('i.putExtra(VIBRATION, larm.optString(VIBRATION, "normal"));');
  });
});
