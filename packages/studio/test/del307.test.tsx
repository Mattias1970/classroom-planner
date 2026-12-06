// @vitest-environment jsdom
/**
 * Del 307 · Raderna källkod i webbappen och Android-appen — räknade när appen byggs, visade längst ned i Översikt
 * och på Datarepo.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { tomStruktur } from '@planner/kernel';
import { raderI, raknaKallkod } from '../radrakning';
import { delText, tal } from '../src/kallkod';
import { Mobil } from '../src/mobil/Mobil';

const ROT = resolve(__dirname, '../../..');

describe('Del 307 · raderna källkod', () => {
  afterEach(() => { delete (globalThis as { __CP_KALLKOD__?: unknown }).__CP_KALLKOD__; vi.resetModules(); });

  it('raderna räknas som wc -l: en sista rad utan radbrytning räknas också', () => {
    expect(raderI('')).toBe(0);
    expect(raderI('a\n')).toBe(1);
    expect(raderI('a\nb')).toBe(2);
    expect(raderI('a\n\nb\n')).toBe(3);                                         // tomma rader räknas
  });

  it('webbappen (studio + kernel), testerna för sig och Android-appen (Java, XML, Gradle)', () => {
    const k = raknaKallkod(ROT);
    expect(k.webb.filer).toBeGreaterThan(100);
    expect(k.tester.filer).toBeGreaterThan(100);
    expect(k.android.filer).toBeGreaterThanOrEqual(8);
    // den här filen är ett test: den räknas bland testerna, inte i webbappen
    const denna = raderI(readFileSync(resolve(__dirname, 'del307.test.tsx'), 'utf-8'));
    expect(k.tester.rader).toBeGreaterThan(denna);
    // Android: Java-filerna finns med
    const larm = raderI(readFileSync(resolve(ROT, 'android/app/src/main/java/se/superteach/mobil/Larm.java'), 'utf-8'));
    expect(k.android.rader).toBeGreaterThan(larm);
    expect(raknaKallkod(resolve(ROT, 'finns-inte'))).toEqual({ webb: { filer: 0, rader: 0 }, tester: { filer: 0, rader: 0 }, android: { filer: 0, rader: 0 } });
  });

  it('talen skrivs med mellanrum mellan tusentalen', () => {
    expect(tal(46567)).toBe('46 567');
    expect(tal(1234567)).toBe('1 234 567');
    expect(tal(967)).toBe('967');
    expect(delText({ filer: 8, rader: 1113 })).toBe('1 113 rader i 8 filer');
    expect(delText({ filer: 1, rader: 5 })).toBe('5 rader i 1 fil');
  });

  it('talen från bygget läses in; utan bygge står det att de räknas när appen byggs — längst ned i Översikt', async () => {
    (globalThis as { __CP_KALLKOD__?: unknown }).__CP_KALLKOD__ = { webb: { filer: 157, rader: 46567 }, tester: { filer: 170, rader: 30000 }, android: { filer: 16, rader: 1113 } };
    vi.resetModules();
    const m = await import('../src/kallkod');
    expect(m.KALLKOD?.android.rader).toBe(1113);
    // Översikten: texten längst ned (körs testerna från studio-mappen gäller byggets inställningar och talen finns)
    localStorage.clear(); document.body.innerHTML = '';
    const div = document.createElement('div'); document.body.appendChild(div);
    const rot = createRoot(div);
    act(() => { rot.render(<Mobil s={tomStruktur()} onDator={() => {}} klocka={() => ({ datum: '2026-12-02', tid: '07:30' })} />); });
    const rad = div.querySelector('[aria-label="Källkod"]')!;
    expect(rad.textContent).toMatch(/^Källkod: (raderna räknas när appen byggs\.|webbappen [\d\u00a0]+ rader · Android-appen [\d\u00a0]+ rader)$/);
    expect(rad.closest('section')!.lastElementChild).toBe(rad);                // längst ned i Översikt
    act(() => rot.unmount());
  });
});
