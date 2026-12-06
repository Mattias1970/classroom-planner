// @vitest-environment jsdom
/**
 * Del 296 · Android-appen tittar efter en ny version varje gång den öppnas (högst var femtonde minut), och Översikt har
 * en knapp som söker direkt och visar appens versionsnummer.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { laggTillKlass, laggTillSkolar, laggTillTjanst, tomStruktur } from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';

const s = laggTillKlass(laggTillTjanst(laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] }), { id: 'tj', skolarId: 'la', namn: 'Ma' }), { id: 'b', tjanstId: 'tj', namn: '8B' });

describe('Del 296 · knappen Sök efter uppdatering', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  let sokningar: number;
  beforeEach(() => { localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div); sokningar = 0; });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; delete (globalThis as Record<string, unknown>).SuperTeachAndroid; });
  const visa = () => { act(() => { rot!.render(<Mobil s={s} onDator={() => {}} klocka={() => ({ datum: '2026-12-06', tid: '09:00' })} />); }); };
  const knapp = () => [...div.querySelectorAll('button')].find((b) => b.textContent === 'Sök efter uppdatering av appen') as HTMLButtonElement | undefined;

  it('i Android-appen: appens versionsnummer och en knapp som söker direkt', async () => {
    (globalThis as Record<string, unknown>).SuperTeachAndroid = { version: () => 4, sattLarm: () => 0, hamtaLarm: () => '', saknas: () => '', bygge: () => 7, sokUppdatering: () => { sokningar += 1; } };
    visa();
    expect(div.querySelector('[aria-label="Android-appens version"]')!.textContent).toBe('Android-appen: version 7');
    expect(knapp()!.title).toContain('varje gång den öppnas');
    await act(async () => { knapp()!.click(); });
    expect(sokningar).toBe(1);
  });

  it('en äldre app utan knappens metod visar bara versionen, och i en vanlig webbläsare visas ingetdera', () => {
    (globalThis as Record<string, unknown>).SuperTeachAndroid = { version: () => 3, sattLarm: () => 0, hamtaLarm: () => '', saknas: () => '', bygge: () => 6 };
    visa();
    expect(div.querySelector('[aria-label="Android-appens version"]')!.textContent).toBe('Android-appen: version 6');
    expect(knapp()).toBeUndefined();
    act(() => rot!.unmount()); rot = createRoot(div);
    delete (globalThis as Record<string, unknown>).SuperTeachAndroid;
    visa();
    expect(div.querySelector('[aria-label="Android-appens version"]')).toBeNull();
    expect(knapp()).toBeUndefined();
  });
});

describe('Del 296 · Android-projektet', () => {
  const java = (namn: string) => readFileSync(resolve(__dirname, '../../..', `android/app/src/main/java/se/superteach/mobil/${namn}.java`), 'utf-8');
  it('appen söker varje gång den öppnas, högst var femtonde minut — och knappen söker direkt', () => {
    const upp = java('Uppdatering');
    expect(upp).toContain('MELLANRUM_MS = 15 * 60 * 1000L');
    expect(upp).toContain('static void sok(final MainActivity a, final boolean tvinga)');
    expect(upp).toContain('Du har den senaste versionen');
    expect(java('LarmBro')).toContain('public void sokUppdatering()');
    expect(java('LarmBro')).toContain('Uppdatering.sok(huvud, true)');
    expect(java('MainActivity')).toContain('Uppdatering.sok(this);');            // varje gång appen kommer fram
  });
});
