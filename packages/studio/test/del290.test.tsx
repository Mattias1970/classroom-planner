// @vitest-environment jsdom
/**
 * Del 290 · Android-appen: webbappen lämnar de kommande larmen till telefonen genom bron `SuperTeachAndroid`,
 * och visar lektionen när ett alarm har gått. Utan bro (vanlig webbläsare) fungerar allt som förut.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  MOBIL_STANDARD, bokFromImport, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilLarmSchema, registreraPlanering, resetIdRaknare, sparaBok,
  tomStruktur, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';
import { androidBro, androidSaknas, larmTillAndroid } from '../src/mobil/android';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [{ id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10' }, { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12' }] },
}));
/** 8B Matematik onsdagar 08:25–09:15. */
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

/** Del 317: lektionslarmen prövas här utan morgonens påminnelse om utskrifter (den prövas i del317). */
const UTAN_UTSKRIFT = { ...MOBIL_STANDARD, utskrift: false };

describe('Del 290 · larmen som lämnas till telefonen', () => {
  it('i dag och sju dagar framåt: ett larm före start och ett före slut per pass, med rubrik utan elevnamn', () => {
    expect(mobilLarmSchema(bygg(), 'la', ONS, MOBIL_STANDARD).filter((l) => l.typ === 'utskrift')).toHaveLength(2);   // Del 317
    const larm = mobilLarmSchema(bygg(), 'la', ONS, UTAN_UTSKRIFT);
    expect(larm.map((l) => [l.datum, l.tid, l.typ, l.rubrik, l.text])).toEqual([
      [ONS, '08:20', 'start', '8B Matematik börjar 08:25', '3.1 Omkrets och area'],
      [ONS, '09:10', 'slut', '8B Matematik slutar 09:15', '3.1 Omkrets och area'],
      ['2026-12-09', '08:20', 'start', '8B Matematik börjar 08:25', '3.2 Cirkelns area'],
      ['2026-12-09', '09:10', 'slut', '8B Matematik slutar 09:15', '3.2 Cirkelns area'],
    ]);
    expect(new Set(larm.map((l) => l.nyckel)).size).toBe(4);                    // nycklarna är unika också över dagar
    expect(JSON.stringify(larm)).not.toContain('Omar');
    expect(mobilLarmSchema(bygg(), 'la', ONS, { ...UTAN_UTSKRIFT, slut: false }).map((l) => l.typ)).toEqual(['start', 'start']);
    expect(mobilLarmSchema(bygg(), 'la', ONS, { ...UTAN_UTSKRIFT, start: false, slut: false })).toEqual([]);
    expect(mobilLarmSchema(bygg(), 'la', ONS, UTAN_UTSKRIFT, 0)).toHaveLength(2);
  });

  it('listan till telefonen bär klockslaget i millisekunder (telefonens lokala tid) och om lampan ska blinka', () => {
    const json = JSON.parse(larmTillAndroid(mobilLarmSchema(bygg(), 'la', ONS, UTAN_UTSKRIFT, 0), true)) as Array<Record<string, unknown>>;
    expect(json.map((x) => [x.typ, x.tid, x.rubrik, x.blink])).toEqual([
      ['start', new Date(`${ONS}T08:20:00`).getTime(), '8B Matematik börjar 08:25', true],
      ['slut', new Date(`${ONS}T09:10:00`).getTime(), '8B Matematik slutar 09:15', true],
    ]);
    expect(Object.keys(json[0]).sort()).toEqual(['blink', 'ljud', 'nyckel', 'rubrik', 'text', 'tid', 'typ', 'vibration']);   // Del 297: vibrationen, Del 305: ljudet
  });

  it('bron finns bara i Android-appen, och det som saknas sägs i ord', () => {
    expect(androidBro()).toBeNull();
    const bro = { version: () => 1, sattLarm: () => 0, hamtaLarm: () => '', saknas: () => 'meddelanden,exakt' };
    expect(androidSaknas(bro)).toEqual(['Tillåt meddelanden för SuperTeach i telefonens inställningar.', 'Tillåt ”Alarm och påminnelser” för SuperTeach, så går larmen på minuten.']);
    expect(androidSaknas({ ...bro, saknas: () => '' })).toEqual([]);
  });
});

describe('Del 290 · webbappen i Android-appen', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  let vibrationer: unknown[];
  let stallda: string[];
  let vantande: string;
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    vibrationer = []; stallda = []; vantande = '';
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (m: unknown) => { vibrationer.push(m); return true; } });
    (globalThis as Record<string, unknown>).SuperTeachAndroid = { version: () => 1, sattLarm: (j: string) => { stallda.push(j); return (JSON.parse(j) as unknown[]).length; }, hamtaLarm: () => { const k = vantande; vantande = ''; return k; }, saknas: () => '' };
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${ONS}T06:30:00Z`));
  });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; delete (globalThis as Record<string, unknown>).SuperTeachAndroid; vi.useRealTimers(); });
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const visa = (tid: string) => { act(() => { rot!.render(<Mobil s={bygg()} onDator={() => {}} klocka={() => ({ datum: ONS, tid })} />); }); };

  it('larmen för de närmaste dagarna ställs i telefonen, och ställs om när inställningarna ändras', async () => {
    visa('07:30');
    expect(stallda).toHaveLength(1);
    // Del 317: påminnelserna om utskrifter ställs också — här gäller lektionslarmen
    const lektionslarm = (j: string) => (JSON.parse(j) as Array<{ typ: string; rubrik: string }>).filter((x) => x.typ !== 'utskrift');
    expect(lektionslarm(stallda[0]).map((x) => x.rubrik)).toEqual(['8B Matematik börjar 08:25', '8B Matematik slutar 09:15', '8B Matematik börjar 08:25', '8B Matematik slutar 09:15']);
    expect(q('[aria-label="Android-larm"]')!.textContent).toContain('De går också när telefonen är låst');
    await act(async () => { (q('button[aria-label="Larm före lektionens slut"]') as HTMLElement).click(); });
    expect(stallda).toHaveLength(2);
    expect(lektionslarm(stallda[1]).map((x) => x.typ)).toEqual(['start', 'start']);
  });

  it('när telefonens alarm har gått och appen öppnas visas lektionen — utan att webbappen vibrerar en gång till', async () => {
    visa('08:21');                                                               // ett larm är aktuellt just nu
    expect(q('[role="dialog"][aria-label="Lektionen börjar snart"]')).not.toBeNull();
    expect(vibrationer).toEqual([]);                                             // telefonens alarm har redan vibrerat
    await act(async () => { ([...div.querySelectorAll('button')].find((b) => b.textContent === 'Klar') as HTMLElement).click(); });
    expect(q('[role="dialog"]')).toBeNull();
    // slutlarmet går medan telefonen är låst; appen öppnas av alarmet och får veta det
    const slut = (JSON.parse(stallda[0]) as Array<{ nyckel: string; typ: string }>).find((x) => x.typ === 'slut')!;
    vantande = slut.nyckel;
    await act(async () => { window.dispatchEvent(new Event('superteach-larm')); });
    expect(q('[role="dialog"][aria-label="Lektionen slutar snart"]')).not.toBeNull();
    expect(vantande).toBe('');                                                   // larmet lämnas ut en gång
  });

  it('ett okänt eller gammalt larm från telefonen visar ingenting', async () => {
    visa('07:30');
    vantande = 'finns-inte|start';
    await act(async () => { window.dispatchEvent(new Event('superteach-larm')); });
    expect(q('[role="dialog"]')).toBeNull();
  });

  it('det som saknas i telefonen visas som en varning', () => {
    (globalThis as { SuperTeachAndroid: { saknas: () => string } }).SuperTeachAndroid.saknas = () => 'helskarm';
    visa('07:30');
    expect(q('[aria-label="Android-larm"] .mb-varning')!.textContent).toBe('Tillåt helskärmsmeddelanden för SuperTeach, så öppnas lektionen på låsskärmen.');
  });
});

describe('Del 290 · utan Android-appen är allt som förut', () => {
  it('i en vanlig webbläsare vibrerar webbappen själv och ingenting lämnas till någon bro', () => {
    const div = document.createElement('div'); document.body.appendChild(div); const rot = createRoot(div);
    const vib: unknown[] = [];
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (m: unknown) => { vib.push(m); return true; } });
    localStorage.clear();
    act(() => { rot.render(<Mobil s={bygg()} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '08:21' })} />); });
    expect(div.querySelector('[role="dialog"][aria-label="Lektionen börjar snart"]')).not.toBeNull();
    expect(vib).toHaveLength(1);
    expect(div.querySelector('[aria-label="Android-larm"]')).toBeNull();
    act(() => rot.unmount());
  });
});

describe('Del 290 · Android-projektet', () => {
  const rot = resolve(__dirname, '../../..');
  const las = (fil: string) => readFileSync(resolve(rot, fil), 'utf-8');
  it('bron i Java har samma metoder som webbappen anropar, och appen visar bara webbappens egen adress', () => {
    const bro = las('android/app/src/main/java/se/superteach/mobil/LarmBro.java');
    for (const metod of ['public int version()', 'public int sattLarm(String json)', 'public String hamtaLarm()', 'public String saknas()']) expect(bro).toContain(metod);
    expect((bro.match(/@JavascriptInterface/g) ?? []).length).toBeGreaterThanOrEqual(4);
    const huvud = las('android/app/src/main/java/se/superteach/mobil/MainActivity.java');
    expect(huvud).toContain('addJavascriptInterface(new LarmBro(this), "SuperTeachAndroid")');
    expect(huvud).toContain('"mattias1970.github.io"');
    expect(huvud).toContain("new Event('superteach-larm')");
  });

  it('larmen läser samma fält som webbappen skickar, och manifestet har rättigheterna larmen behöver', () => {
    const larm = las('android/app/src/main/java/se/superteach/mobil/Larm.java');
    for (const falt of ['"nyckel"', '"rubrik"', '"text"', '"blink"', '"typ"', '"tid"']) expect(larm).toContain(falt);
    const manifest = las('android/app/src/main/AndroidManifest.xml');
    for (const r of ['INTERNET', 'VIBRATE', 'POST_NOTIFICATIONS', 'USE_FULL_SCREEN_INTENT', 'USE_EXACT_ALARM', 'RECEIVE_BOOT_COMPLETED']) expect(manifest).toContain(`android.permission.${r}`);
    expect(manifest).toContain('android:showWhenLocked="true"');
    expect(las('.github/workflows/android.yml')).toContain('gradle --no-daemon assembleDebug');
  });
});
