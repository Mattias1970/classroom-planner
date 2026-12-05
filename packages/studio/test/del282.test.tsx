// @vitest-environment jsdom
/**
 * Del 282 · Ljusblinkning vid larm: skärmen blinkar och telefonens lampa blinkar, var för sig valbara under
 * Larm i mobilen. Lampan nås genom kameran — utan lov eller utan lampa stängs reglaget av med ett besked.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  MOBIL_BLINK, MOBIL_STANDARD, bokFromImport, laggInBamForslag, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilInstallningar, registreraPlanering, resetIdRaknare,
  sparaBok, tomStruktur, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';
import { blinkaLampa } from '../src/mobil/lampa';
import { lasInstallning } from '../src/store';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [{ id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10' }, { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12' }] },
}));
/** 8B Matematik mån 10:50–12:00 och ons 08:25–09:15 från mån 30/11. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  return laggInBamForslag(s, 'matematik');
}
const ONS = '2026-12-02';

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
let tid = '07:30';
/** Lampans lägen i den ordning de sattes, och hur kameran svarar. */
let lampa: boolean[] = [];
let stoppade = 0;
let kamera: 'lampa' | 'utan lampa' | 'nekad' | 'ingen' = 'lampa';
beforeEach(() => {
  localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
  tid = '07:30'; lampa = []; stoppade = 0; kamera = 'lampa';
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true });
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, get: () => (kamera === 'ingen' ? undefined : {
    getUserMedia: async () => {
      if (kamera === 'nekad') throw new DOMException('nej', 'NotAllowedError');
      const spar = { getCapabilities: () => (kamera === 'lampa' ? { torch: true } : {}), applyConstraints: async (c: { advanced: Array<{ torch: boolean }> }) => { lampa.push(c.advanced[0].torch); }, stop: () => { stoppade += 1; } };
      return { getVideoTracks: () => [spar], getTracks: () => [spar] };
    },
  }) });
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(`${ONS}T06:30:00Z`));
});
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); });
const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
const knapp = (txt: string) => [...div.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement;
const fram = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
const klockan = async (t: string) => { tid = t; await fram(10_000); };
const starta = () => act(() => { rot!.render(<Mobil s={bygg()} onDator={() => {}} klocka={() => ({ datum: ONS, tid })} />); });
const BLINKTID = MOBIL_BLINK.antal * (MOBIL_BLINK.pa + MOBIL_BLINK.av);

describe('Del 282 · inställningarna', () => {
  it('ljusblinkningen är avstängd från början, och blinkar högst två gånger i sekunden', () => {
    expect([MOBIL_STANDARD.blinkSkarm, MOBIL_STANDARD.blinkLampa]).toEqual([false, false]);
    expect(mobilInstallningar({ blinkSkarm: true, blinkLampa: 'ja' })).toMatchObject({ blinkSkarm: true, blinkLampa: false });
    expect(1000 / (MOBIL_BLINK.pa + MOBIL_BLINK.av)).toBeLessThanOrEqual(2);
  });
});

describe('Del 282 · skärmen blinkar', () => {
  it('reglaget blinkar en gång som prov och sparas; larmet blinkar skärmen och blinkningen tar slut av sig själv', async () => {
    starta();
    const reglage = () => q('[aria-label="Blinka med skärmen vid larm"]') as HTMLButtonElement;
    expect(reglage().title).toContain('två blinkningar i sekunden');
    expect(q('.mb-blink')).toBeNull();
    await tryck(reglage());
    expect(reglage().getAttribute('aria-checked')).toBe('true');
    expect(lasInstallning<{ blinkSkarm: boolean }>('cp.mobil.larm', { blinkSkarm: false }).blinkSkarm).toBe(true);
    expect(q('.mb-blink')).not.toBeNull();                                      // provblinkningen
    expect(q('.mb-blink')!.style.animationIterationCount).toBe(String(MOBIL_BLINK.antal));
    await fram(BLINKTID + 200);
    expect(q('.mb-blink')).toBeNull();
    // Larmet 08:20
    await klockan('08:20');
    expect(q('[role="dialog"]')).not.toBeNull();
    expect(q('.mb-blink')).not.toBeNull();
    expect(lampa).toEqual([]);                                                  // lampan är inte vald
    await fram(BLINKTID + 200);
    expect(q('.mb-blink')).toBeNull();
    expect(q('[role="dialog"]')).not.toBeNull();                                // larmvyn står kvar
  });

  it('utan reglaget blinkar inget när larmet går', async () => {
    starta();
    await klockan('08:20');
    expect(q('[role="dialog"]')).not.toBeNull();
    expect(q('.mb-blink')).toBeNull();
    expect(lampa).toEqual([]);
  });
});

describe('Del 282 · lampan blinkar', () => {
  it('reglaget provblinkar två gånger; larmet blinkar sex gånger och kameran stängs efteråt', async () => {
    starta();
    const reglage = () => q('[aria-label="Blinka med lampan vid larm"]') as HTMLButtonElement;
    expect(reglage().title).toContain('ingen bild tas');
    await tryck(reglage());
    await fram(2 * (MOBIL_BLINK.pa + MOBIL_BLINK.av) + 100);
    expect(lampa).toEqual([true, false, true, false]);
    expect(stoppade).toBe(1);
    expect(reglage().getAttribute('aria-checked')).toBe('true');
    lampa = [];
    await tryck(knapp('Testa larmet'));
    await fram(BLINKTID + 200);
    expect(lampa).toEqual([true, false, true, false, true, false, true, false, true, false, true, false]);
    expect(lampa.at(-1)).toBe(false);                                           // lampan lämnas släckt
    expect(stoppade).toBe(2);
  });

  it('nekad kamera eller telefon utan lampa: reglaget stängs av igen med ett besked', async () => {
    starta();
    const reglage = () => q('[aria-label="Blinka med lampan vid larm"]') as HTMLButtonElement;
    kamera = 'nekad';
    await tryck(reglage()); await fram(50);
    expect(reglage().getAttribute('aria-checked')).toBe('false');
    expect(div.textContent).toContain('webbläsaren fick inte använda den');
    kamera = 'utan lampa';
    await tryck(reglage()); await fram(50);
    expect(reglage().getAttribute('aria-checked')).toBe('false');
    expect(div.textContent).toContain('Den här webbläsaren når inte telefonens lampa. Skärmen kan blinka i stället.');
    expect(stoppade).toBe(1);                                                   // kameran stängs också när lampan saknas
    expect(lasInstallning<{ blinkLampa: boolean }>('cp.mobil.larm', { blinkLampa: true }).blinkLampa).toBe(false);
    kamera = 'ingen';
    expect(await blinkaLampa()).toBe('saknas');
  });
});
