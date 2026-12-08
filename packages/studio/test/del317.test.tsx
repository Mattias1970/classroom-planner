// @vitest-environment jsdom
/**
 * Del 317 · Utskrifterna i mobilen och Android-appen: kortet Skriv ut i Översikt, startuppgiften på lektionen,
 * inställningen och morgonens påminnelse som ställs i telefonen och öppnar kortet.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  bokFromImport, importeraResultat, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, skapaRiskzonGrupp, sparaBok, sparaGrupp,
  tomStruktur, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';
import { sparaGitHubConfig } from '../src/github';
import { nollstallMaterial } from '../src/materialarkiv';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '2': { name: 'Samband', col: '#2f5aa8' } } },
  lektioner: { '2': [
    { id: 1, type: 'regular', avsnitt: '2.1 Andelar', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
    { id: 2, type: 'regular', avsnitt: '2.2 Procent', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
  ] },
}));
/** 8B matematik onsdagar 08:25 och fredagar 10:00 från 2/12. Omar i Riskzon (grön), Pia på högre nivå (röd). */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  for (const [id, namn] of [['e1', 'Anna Berg'], ['e2', 'Omar Ali'], ['e3', 'Pia Provlund'], ['e4', 'Ted Testsson']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 3, start: '08:25', slut: '09:15' }, { dag: 5, start: '10:00', slut: '11:00' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  const imp = (kalla: 'socrative-laxforhor' | 'socrative-exit', prov: string, datum: string, p: number[]) => {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla, prov, datum, rader: [
      { namn: 'Anna Berg', poang: p[0], maxPoang: 10 }, { namn: 'Omar Ali', poang: p[1], maxPoang: 10 }, { namn: 'Pia Provlund', poang: p[2], maxPoang: 10 }] }).s;
  };
  imp('socrative-exit', 'E1', '2026-11-25', [6, 3, 9]);
  imp('socrative-laxforhor', 'L1', '2026-11-26', [7, 4, 10]);
  imp('socrative-exit', 'E2', '2026-11-26', [8, 4, 10]);
  imp('socrative-laxforhor', 'L2', '2026-11-27', [9, 5, 10]);
  imp('socrative-exit', 'E3', '2026-11-27', [10, 2, 10]);
  s = skapaRiskzonGrupp(s, 'b').s;
  return sparaGrupp(s, { klassId: 'b', namn: 'Utmaning', elevIds: ['e3'], niva: 'hogre' }).s;
}
const ONS = '2026-12-02';

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
let stallda: string[];
let vantande: string;
beforeEach(() => {
  localStorage.clear(); nollstallMaterial(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
  stallda = []; vantande = '';
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true });
});
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; delete (globalThis as Record<string, unknown>).SuperTeachAndroid; vi.unstubAllGlobals(); vi.useRealTimers(); });
const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
const knapp = (txt: string) => [...div.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement;
const visa = (tid: string, s = bygg()) => { act(() => { rot!.render(<Mobil s={s} onDator={() => {}} klocka={() => ({ datum: ONS, tid })} />); }); };

describe('Del 317 · kortet Skriv ut i Översikt', () => {
  it('visar i dag och nästa lektionsdag med startuppgiften och antal ex per version', async () => {
    visa('07:00');
    const kort = q('[aria-label="Skriv ut"]')!;
    expect(kort.textContent).toContain('Skriv ut före lektionerna');
    expect(kort.textContent).toContain('2 av 2 startuppgifter kvar');
    await act(async () => { (kort.querySelector('.mb-risk-vaxla') as HTMLElement).click(); });
    expect([...kort.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(['I dag', 'Fredag 4/12']);
    expect(kort.querySelector('[aria-label="Utskrifter i dag"]')!.textContent).toContain('Kap 2 - Start Lektion 1🟢 Grön 1 · 🔵 Blå 2 · 🔴 Röd 1');
    // Krysset delas med Förbered-listan
    await act(async () => { (kort.querySelector('[aria-label="Utskrivet: Kap 2 - Start Lektion 1 · 08:25 Matematik"]') as HTMLInputElement).click(); });
    expect(kort.textContent).toContain('1 av 2 startuppgifter kvar');
    await act(async () => { (q('[aria-label="Förbered i veckan"] .mb-risk-vaxla') as HTMLElement).click(); });
    const punkt = [...div.querySelectorAll('[aria-label="Förbered i veckan"] li')].find((li) => li.textContent?.includes('Skriv ut'))!;
    expect(punkt.className).toBe('kryssad');
  });

  it('en lektion som redan har börjat står inte kvar för i dag', () => {
    visa('09:00');
    act(() => { (q('[aria-label="Skriv ut"] .mb-risk-vaxla') as HTMLElement).click(); });
    expect([...q('[aria-label="Skriv ut"]')!.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(['Fredag 4/12']);
  });

  it('med datarepot ifyllt finns länkar till filerna på GitHub', async () => {
    sparaGitHubConfig({ owner: 'o', repo: 'classroom-planner-data', branch: 'main', path: 'studio/struktur.json', token: 't' });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.includes('/git/trees/')
      ? new Response(JSON.stringify({ tree: [{ path: 'material/startuppgifter/ma/kap2/Kap 2 - Start Lektion 1 - grön.pdf', type: 'blob' }] }), { status: 200 })
      : new Response('{}', { status: 404 }))));
    visa('07:00');
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    await act(async () => { (q('[aria-label="Skriv ut"] .mb-risk-vaxla') as HTMLElement).click(); });
    const dag = q('[aria-label="Utskrifter i dag"]')!;
    const lank = [...dag.querySelectorAll('a')].find((a) => a.textContent?.includes('Öppna grön'))!;
    expect(lank.getAttribute('href')).toContain('/blob/main/material/startuppgifter/ma/kap2/');
    expect(dag.textContent).toContain('🔵 blå saknas i datarepot');
  });
});

describe('Del 317 · startuppgiften på lektionen', () => {
  it('förhandsvisningen visar vilka som får grön och röd — under lektionstid bara antalet', async () => {
    visa('07:00');
    await act(async () => { knapp('Visa tavlan och grupperna').click(); });
    const kort = q('[aria-label="Startuppgift"]')!;
    expect(kort.querySelector('h2')!.textContent).toBe('🖨 Startuppgift · Kap 2 - Start Lektion 1');
    expect([...kort.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['🟢 Grön 1OA', '🔵 Blå 2övriga i klassen', '🔴 Röd 1PP']);
    act(() => rot!.unmount());
    rot = createRoot(div);
    visa('08:21');                                                                   // larmet går — lektionstid
    expect([...q('[aria-label="Startuppgift"]')!.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['🟢 Grön 1stödgruppen och Riskzon', '🔵 Blå 2övriga i klassen', '🔴 Röd 1högre nivå']);
  });
});

describe('Del 317 · påminnelsen i Android-appen', () => {
  beforeEach(() => {
    (globalThis as Record<string, unknown>).SuperTeachAndroid = { version: () => 1, sattLarm: (j: string) => { stallda.push(j); return (JSON.parse(j) as unknown[]).length; }, hamtaLarm: () => { const k = vantande; vantande = ''; return k; }, saknas: () => '' };
  });

  it('ställs i telefonen med en rad per lektion, och kan stängas av eller flyttas', async () => {
    visa('06:00');
    const lista = JSON.parse(stallda.at(-1)!) as Array<{ nyckel: string; typ: string; rubrik: string; text: string; tid: number }>;
    const utskrift = lista.filter((x) => x.typ === 'utskrift');
    expect(utskrift.map((x) => [x.nyckel, x.rubrik, x.text])).toEqual([
      [`${ONS}|utskrift`, 'Skriv ut startuppgiften före lektionerna', '08:25 8B Ma · Kap 2 - Start Lektion 1 (grön 1 · blå 2 · röd 1)'],
      ['2026-12-04|utskrift', 'Skriv ut startuppgiften före lektionerna', '10:00 8B Ma · Kap 2 - Start Lektion 2 (grön 1 · blå 2 · röd 1)'],
    ]);
    expect(utskrift[0].tid).toBe(new Date(`${ONS}T07:30:00`).getTime());
    const tid = q('[aria-label="Klockslag för påminnelsen om utskrifter"]') as HTMLInputElement;
    await act(async () => {
      const satt = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      satt.call(tid, '06:50'); tid.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect((JSON.parse(stallda.at(-1)!) as Array<{ typ: string; tid: number }>).find((x) => x.typ === 'utskrift')!.tid).toBe(new Date(`${ONS}T06:50:00`).getTime());
    await act(async () => { (q('button[aria-label="Påminnelse om utskrifter"]') as HTMLElement).click(); });
    expect((JSON.parse(stallda.at(-1)!) as Array<{ typ: string }>).some((x) => x.typ === 'utskrift')).toBe(false);
  });

  it('när påminnelsen har gått öppnas Översikt med kortet Skriv ut utfällt', async () => {
    localStorage.setItem('cp.mobil.flik', JSON.stringify('resultat'));
    visa('07:31');
    vantande = `${ONS}|utskrift`;
    await act(async () => { window.dispatchEvent(new Event('superteach-larm')); });
    expect(q('[role="dialog"]')).toBeNull();
    expect(q('[aria-label="Skriv ut"]')!.className).toContain('oppen');
    expect(q('[aria-label="Utskrifter i dag"]')).not.toBeNull();
  });
});
