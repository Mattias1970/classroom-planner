// @vitest-environment jsdom
/**
 * Del 292 · Android-appen: inloggning med fingeravtryck, GitHub-inloggningen som ligger kvar (och bara tas bort efter
 * sex månader utan inloggning) och automatisk uppdatering.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  bokFromImport, importeraResultat, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, sparaBok, tomStruktur,
  type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';
import { INLOGGNING_GILTIG_DAGAR, inloggningForGammal, useAndroidLas, type AndroidLas } from '../src/mobil/android';
import { glomGitHubToken, lasGitHubConfig, sparaGitHubConfig } from '../src/github';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [{ id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10' }, { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12' }] },
}));
/** 8B Matematik onsdagar 08:25–09:15; Omar Ali ligger i riskzonen (startstöd). */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  for (const [id, namn] of [['e1', 'Omar Ali'], ['e2', 'Pia Provlund']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 3, start: '08:25', slut: '09:15' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  for (const [prov, datum] of [['E1', '2026-11-23'], ['E2', '2026-11-25']]) {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla: 'socrative-exit', prov, datum, rader: [{ namn: 'Omar Ali', poang: 3, maxPoang: 10 }, { namn: 'Pia Provlund', poang: 10, maxPoang: 10 }] }).s;
  }
  return laggInBamForslag(s, 'matematik');
}
const ONS = '2026-12-02';
const DAG = 86_400_000;

describe('Del 292 · sexmånadersregeln', () => {
  it('GitHub-inloggningen är för gammal först när det har gått mer än sex månader mellan två inloggningar', () => {
    const nu = Date.UTC(2026, 11, 5);
    expect(INLOGGNING_GILTIG_DAGAR).toBe(183);
    expect(inloggningForGammal(nu - 1 * DAG, nu)).toBe(false);
    expect(inloggningForGammal(nu - 183 * DAG, nu)).toBe(false);                // precis sex månader räcker inte
    expect(inloggningForGammal(nu - 184 * DAG, nu)).toBe(true);
    expect(inloggningForGammal(0, nu)).toBe(false);                             // första inloggningen: det finns ingen tidigare
    expect(inloggningForGammal(Number.NaN, nu)).toBe(false);
  });

  it('token tas bort men resten av GitHub-inställningarna ligger kvar', () => {
    localStorage.clear();
    sparaGitHubConfig({ owner: 'agare', repo: 'data', branch: 'main', path: 'studio/struktur.json', token: 'hemlig' });
    expect(glomGitHubToken()).toBe(true);
    expect(lasGitHubConfig()).toEqual({ owner: 'agare', repo: 'data', branch: 'main', path: 'studio/struktur.json', token: '' });
    expect(glomGitHubToken()).toBe(false);
  });

  it('ingenting annat i webbappen tar bort token', () => {
    const rot = resolve(__dirname, '../src');
    const app = readFileSync(resolve(rot, 'App.tsx'), 'utf-8');
    expect((app.match(/glomGitHubToken\(\)/g) ?? []).length).toBe(1);           // bara i sexmånadersregeln
    expect(app.slice(app.indexOf('androidLas.forGammal') - 80, app.indexOf('glomGitHubToken();'))).toContain('if (!androidLas.forGammal) return;');
    expect(readFileSync(resolve(rot, 'GitHubSynk.tsx'), 'utf-8')).not.toMatch(/token: ''/);               // knapparna för GitHub tömmer aldrig token
  });
});

describe('Del 292 · låset', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  let upplast: boolean; let foregaende: string; let fragor: number; let vantande: string;
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    upplast = false; foregaende = '0'; fragor = 0; vantande = '';
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true });
    (globalThis as Record<string, unknown>).SuperTeachAndroid = {
      version: () => 2, sattLarm: (j: string) => (JSON.parse(j) as unknown[]).length, hamtaLarm: () => { const k = vantande; vantande = ''; return k; }, saknas: () => '',
      arUpplast: () => upplast, lasUpp: () => { fragor += 1; }, foregaendeInloggning: () => foregaende, bygge: () => 7,
    };
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${ONS}T06:30:00Z`));
  });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; delete (globalThis as Record<string, unknown>).SuperTeachAndroid; vi.useRealTimers(); });
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const skicka = async (el: Element, typ: string, init: Record<string, unknown> = {}) => { await act(async () => { el.dispatchEvent(Object.assign(new Event(typ, { bubbles: true, cancelable: true }), init)); }); };
  const fram = async (ms: number) => { await act(async () => { vi.advanceTimersByTime(ms); }); };
  /** Appens yttersta lager i miniatyr: låst → bara det låsta läget, upplåst → hela mobilvyn. */
  let senaste: AndroidLas | null = null;
  function Skal({ tid }: { tid: string }) {
    const las = useAndroidLas();
    senaste = las;
    const klocka = () => ({ datum: ONS, tid });
    return las.last ? <Mobil s={bygg()} onDator={() => {}} klocka={klocka} last={{ lasUpp: las.lasUpp }} /> : <Mobil s={bygg()} onDator={() => {}} klocka={klocka} />;
  }
  const visa = (tid = '07:30') => { act(() => { rot!.render(<Skal tid={tid} />); }); };
  const loggaIn = async () => { upplast = true; await act(async () => { window.dispatchEvent(new Event('superteach-las')); }); };

  it('appen är låst när den öppnas: ingenting av innehållet visas, och fingeravtrycket efterfrågas direkt', async () => {
    visa();
    await fram(400);
    expect(q('[data-last="ja"]')).not.toBeNull();
    expect(q('[aria-label="Appen är låst"]')!.textContent).toContain('SuperTeach är låst');
    expect(q('[aria-label="Mobilmeny"]')).toBeNull();
    expect(div.textContent).not.toMatch(/8B|Matematik|Omar|Översikt/);
    expect(fragor).toBe(1);
  });

  it('knappen frågar efter fingeravtrycket igen, och efter inloggningen visas hela appen', async () => {
    visa();
    await fram(400);
    await act(async () => { ([...div.querySelectorAll('button')].find((b) => b.textContent?.includes('Lås upp')) as HTMLElement).click(); });
    expect(fragor).toBe(2);
    await loggaIn();
    expect(q('[data-last="ja"]')).toBeNull();
    expect(q('[aria-label="Mobilmeny"]')).not.toBeNull();
    expect(senaste!.forGammal).toBe(false);
  });

  it('ett larm öppnar lektionen också i en låst app — med initialer men utan namn och utan resultatkurvor', async () => {
    visa('08:21');
    await fram(400);
    const larm = q('[role="dialog"][aria-label="Lektionen börjar snart"]')!;
    expect(larm.textContent).toContain('8B Matematik');
    expect(fragor).toBe(0);                                                     // lektionen visas direkt — ingen fråga i vägen
    // Del 300 · under lektionstid står stödet under Support (blå stjärna = Riskzon)
    const elev = larm.querySelector('[aria-label="Support"] button') as HTMLElement;
    expect(elev.firstChild!.textContent).toBe('OA');
    expect(elev.title).toBe('Lås upp appen för att se förnamnet');
    await skicka(elev, 'pointerdown'); await fram(400);
    expect(q('.mb-namnbubbla')).toBeNull();                                     // namnet visas inte i en låst app
    expect(div.textContent).not.toContain('Omar');
    expect(larm.querySelector('.mb-tavla-trend')).toBeNull();                   // inga kurvor att hålla fram
    expect(q('[aria-label="Appen är låst"]')!.textContent).toContain('Lektionen visas utan namn tills appen är upplåst.');
    // Klar → tillbaka till låsskärmen, inte in i appen
    await act(async () => { ([...div.querySelectorAll('button')].find((b) => b.textContent === 'Klar') as HTMLElement).click(); });
    expect(q('[role="dialog"]')).toBeNull();
    expect(q('[aria-label="Appen är låst"]')!.textContent).toContain('SuperTeach är låst');
    // efter inloggningen går namnen att se igen
    await loggaIn();
    expect(q('[aria-label="Mobilmeny"]')).not.toBeNull();
  });

  it('låses appen igen (den har legat i bakgrunden) försvinner innehållet', async () => {
    upplast = true;
    visa();
    expect(q('[aria-label="Mobilmeny"]')).not.toBeNull();
    upplast = false;
    await act(async () => { window.dispatchEvent(new Event('superteach-las')); });
    expect(q('[data-last="ja"]')).not.toBeNull();
    expect(q('[aria-label="Mobilmeny"]')).toBeNull();
  });

  it('sex månader: först när förra inloggningen är äldre än så flaggas GitHub-inloggningen som för gammal', async () => {
    foregaende = String(Date.now() - 30 * DAG);
    visa();
    await loggaIn();
    expect(senaste!.forGammal).toBe(false);
    act(() => rot!.unmount()); rot = createRoot(div);
    upplast = false; foregaende = String(Date.now() - 200 * DAG);
    visa();
    expect(senaste!.forGammal).toBe(false);                                     // inget händer före inloggningen
    await loggaIn();
    expect(senaste!.forGammal).toBe(true);
  });

  it('utan Android-appen, eller med en äldre app utan lås, är ingenting låst', () => {
    delete (globalThis as Record<string, unknown>).SuperTeachAndroid;
    visa();
    expect([senaste!.finns, senaste!.last]).toEqual([false, false]);
    expect(q('[aria-label="Mobilmeny"]')).not.toBeNull();
    act(() => rot!.unmount()); rot = createRoot(div);
    (globalThis as Record<string, unknown>).SuperTeachAndroid = { version: () => 1, sattLarm: () => 0, hamtaLarm: () => '', saknas: () => '' };
    visa();
    expect([senaste!.finns, senaste!.last]).toEqual([false, false]);
  });
});

describe('Del 292 · Android-projektet', () => {
  const rot = resolve(__dirname, '../../..');
  const las = (fil: string) => readFileSync(resolve(rot, fil), 'utf-8');
  const java = (namn: string) => las(`android/app/src/main/java/se/superteach/mobil/${namn}.java`);

  it('bron har låsets metoder, och inloggningen sparar de två senaste tiderna', () => {
    const bro = java('LarmBro');
    for (const metod of ['public boolean arUpplast()', 'public void lasUpp()', 'public String foregaendeInloggning()', 'public int bygge()']) expect(bro).toContain(metod);
    const inl = java('Inloggning');
    expect(inl).toContain('BiometricPrompt');
    expect(inl).toContain('DEVICE_CREDENTIAL');                                  // skärmlåset är reserv, så att appen alltid går att öppna
    expect(inl).toContain('putLong("inloggadForegaende", senaste)');
    expect(java('MainActivity')).toContain("new Event('superteach-las')");
  });

  it('uppdateringen hämtas från samma release som GitHub bygger, efter en fråga', () => {
    const upp = java('Uppdatering');
    const bygge = las('.github/workflows/android.yml');
    expect(upp).toContain('releases/download/android-senaste/');
    expect(bygge).toContain('gh release create android-senaste SuperTeach.apk version.json');
    expect(bygge).toContain('"bygge": %s');
    expect(upp).toContain('optInt("bygge", 0)');
    expect(upp).toContain('.setPositiveButton("Uppdatera"');
    expect(upp).toContain('.setNegativeButton("Senare"');
    expect(upp).toContain('PackageInstaller');
  });

  it('Del 293 · ett misslyckat bygge skriver ut felraderna öppet, så att de går att läsa utan inloggning', () => {
    const bygge = las('.github/workflows/android.yml');
    expect(bygge).toContain('tee "$RUNNER_TEMP/bygglogg.txt"');
    expect(bygge).toContain('set -o pipefail');                                  // annars döljer tee att bygget misslyckades
    expect(bygge).toContain('if: failure()');
    expect(bygge).toContain('::error title=Byggfel');
    expect(bygge).toContain('GITHUB_STEP_SUMMARY');
  });

  it('appen signeras med en fast nyckel när hemligheten finns, och manifestet har rättigheterna', () => {
    const bygge = las('.github/workflows/android.yml');
    expect(bygge).toContain('secrets.ANDROID_NYCKEL');
    expect(bygge).toContain('android/nyckel.p12');
    const gradle = las('android/app/build.gradle');
    expect(gradle).toContain("rootProject.file('nyckel.p12')");
    expect(gradle).toContain('signingConfig signingConfigs.fast');
    expect(las('android/.gitignore')).toContain('nyckel.p12');                   // nyckeln hamnar aldrig i repot
    const manifest = las('android/app/src/main/AndroidManifest.xml');
    for (const r of ['USE_BIOMETRIC', 'REQUEST_INSTALL_PACKAGES']) expect(manifest).toContain(`android.permission.${r}`);
  });
});
