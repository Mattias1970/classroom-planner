// @vitest-environment jsdom
/**
 * Del 281 · Mobilvyn: Översikt med nästa lektion och larminställningarna, Idag med dagens pass, Resultat, och
 * larmvyn som visas av sig själv före passets start och slut — med tavlan, grupperna och startstödet.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  bokFromImport, elevPseudonym, importeraResultat, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare,
  sparaBok, sparaGrupp, tomStruktur, type Struktur,
} from '@planner/kernel';
import { App } from '../src/App';
import { Mobil } from '../src/mobil/Mobil';
import { lasInstallning, lasStruktur } from '../src/store';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [
    { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
    { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12', två: '13–24', tre: '25–30' },
    { id: 3, type: 'exam', avsnitt: 'Prov kapitel 3', del: 1 },
  ] },
}));
/** 8B Matematik mån 10:50–12:00 och ons 08:25–09:15 från mån 30/11; 8A Matematik ons 10:00–11:00 utan planering. Omar är i Riskzon, Grupp 1 = Omar och Ted. */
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
  s = sparaGrupp(s, { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2', 'e4'] }).s;
  return laggInBamForslag(s, 'matematik');
}
const ONS = '2026-12-02';

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
let tid = '07:30';
let vibrationer: number[][] = [];
beforeEach(() => {
  localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
  tid = '07:30'; vibrationer = [];
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (m: number[]) => { vibrationer.push(m); return true; } });
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(`${ONS}T06:30:00Z`));
});
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); });
const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
const knapp = (txt: string) => [...div.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement;
const nav = (txt: string) => [...q('nav[aria-label="Mobilmeny"]')!.querySelectorAll('button')].find((b) => b.textContent === txt) as HTMLButtonElement;
const klockan = async (t: string) => { tid = t; await act(async () => { vi.advanceTimersByTime(10_000); }); };
const KLOCKA = () => ({ datum: ONS, tid });
const starta = (s: Struktur = bygg()) => act(() => { rot!.render(<Mobil s={s} onDator={() => {}} klocka={KLOCKA} />); });

describe('Del 281 · Översikt', () => {
  it('nästa lektion med larmtiden, och inställningarna för larmen — de sparas och flyttar larmtiderna', async () => {
    starta();
    expect(q('.mb-rubrik')!.textContent).toBe('Onsdag 2 decemberÖversikt');
    const nasta = q('[aria-label="Nästa lektion"]')!;
    expect(nasta.textContent).toContain('Nästa lektion · larm 08:20');
    expect(nasta.textContent).toContain('8B Matematik');
    expect(nasta.textContent).toContain('08:25–09:15 · 3.2 Cirkelns area');
    // Alla reglage har hjälptext och är minst 44 punkter i stilmallen (klassen mb-brytare)
    const brytare = [...div.querySelectorAll('.mb-brytare')] as HTMLButtonElement[];
    expect(brytare.map((b) => `${b.getAttribute('aria-label')}: ${b.getAttribute('aria-checked')}`)).toEqual([
      // Del 317: påminnelsen om utskrifter står efter larmen före start och slut
      'Larm före lektionens start: true', 'Larm före lektionens slut: true', 'Påminnelse om utskrifter: true', 'Visa tavlan vid larm: true', 'Visa initialer på startstöd: true',
      'Blinka med skärmen vid larm: false', 'Blinka med lampan vid larm: false', 'Skärmen tänd när appen är öppen: true',
    ]);
    expect(brytare.every((b) => b.title !== '')).toBe(true);
    // Tio minuter före start
    for (let i = 0; i < 5; i += 1) await tryck(q('[aria-label="Fler minuter: minuter före start"]'));
    expect(q('[aria-label="minuter före start"]')!.textContent).toContain('10 min');
    expect(q('[aria-label="Nästa lektion"]')!.textContent).toContain('larm 08:15');
    expect(lasInstallning<{ minStart: number }>('cp.mobil.larm', { minStart: 0 }).minStart).toBe(10);
    await tryck(q('[aria-label="Larm före lektionens start"]'));
    expect(q('[aria-label="Nästa lektion"]')!.textContent).not.toContain('larm');
    expect(q('[aria-label="Skärmens storlek"]')!.textContent).toMatch(/^Skärm: \d+ × \d+ punkter$/);
  });

  it('Testa larmet vibrerar och visar larmvyn för nästa pass', async () => {
    starta();
    await tryck(knapp('Testa larmet'));
    expect(vibrationer).toEqual([[400, 200, 400]]);
    expect(q('[role="dialog"]')!.getAttribute('aria-label')).toBe('Lektionen börjar snart');
    expect(q('[role="dialog"] h1')!.textContent).toBe('8B Matematik');
  });
});

describe('Del 281 · larmet går av sig självt', () => {
  it('fem minuter före start: vibration och lektionen med tavlan, grupperna och startstödet — en gång', async () => {
    starta();
    expect(q('[role="dialog"]')).toBeNull();
    await klockan('08:19');
    expect(q('[role="dialog"]')).toBeNull();
    await klockan('08:20');
    const larm = q('[role="dialog"]')!;
    expect(vibrationer).toEqual([[400, 200, 400]]);
    expect(larm.querySelector('.mb-larm-besked')!.textContent).toContain('Börjar om 5 min');
    expect(larm.querySelector('header p')!.textContent).toBe('08:25–09:15 · 3.2 Cirkelns area · teori');
    const tavla = larm.querySelector('[aria-label="Skriv på tavlan"]')!;
    expect(tavla.querySelector('.mb-tavla-rubrik')!.textContent).toBe('Ma 08:25–09:15');
    expect(tavla.querySelectorAll('li').length).toBeGreaterThan(2);
    expect(tavla.querySelector('li')!.textContent).toMatch(/^08:25/);
    const grupper = larm.querySelector('[aria-label="Grupperna"]')!;
    expect(grupper.textContent).toContain('KlassenETT 1–12 · TVÅ 13–24 · TRE 25–30');
    expect(grupper.textContent).toContain('Grupp 1 · 2 eleverETT 1–12Extra: TVÅ 13–24 · TRE 25–30');
    // Del 283: initialerna visas först. Del 300: larmet går under lektionstid — stödet står under Support, utan att det syns vad det gäller
    expect(larm.querySelector('[aria-label="Extra startstöd"]')).toBeNull();
    const support = larm.querySelector('[aria-label="Support"]')!;
    expect(support.querySelector('h2')!.textContent).toBe('Support');
    expect([...support.querySelectorAll('.mb-initial')].map((b) => b.firstChild!.textContent)).toContain('OA');
    expect(larm.textContent).not.toContain('Riskzon i Matematik');
    // Klar → dagens pass; larmet går inte en gång till
    await tryck(knapp('Klar'));
    expect(q('[role="dialog"]')).toBeNull();
    expect(nav('Idag').getAttribute('aria-current')).toBe('page');
    await klockan('08:21');
    expect(q('[role="dialog"]')).toBeNull();
    expect(vibrationer).toHaveLength(1);
  });

  it('fem minuter före slut: det som är kvar på tavlan och nästa lektion', async () => {
    starta();
    await klockan('09:10');
    const larm = q('[role="dialog"]')!;
    expect(larm.getAttribute('aria-label')).toBe('Lektionen slutar snart');
    expect(vibrationer.at(-1)).toEqual([200, 120, 200, 120, 200]);
    expect(larm.querySelector('.mb-larm-besked')!.textContent).toContain('Slutar om 5 min');
    const kvar = [...larm.querySelectorAll('[aria-label="Kvar på tavlan"] li')].map((li) => li.textContent);
    expect(kvar.length).toBeGreaterThan(0);
    expect(kvar.length).toBeLessThan(4);                                        // delarna som redan är slut står inte kvar
    expect(larm.querySelector('[aria-label="Grupperna"]')).toBeNull();
    expect(larm.querySelector('[aria-label="Nästa lektion"]')!.textContent).toContain('10:00–11:00 · 8A Matematik');
    expect(larm.querySelector('[aria-label="Nästa lektion"]')!.textContent).toContain('Larm 09:55');
  });

  it('med larmen avstängda går inget; med namnen dolda står bara antalet', async () => {
    localStorage.setItem('cp.mobil.larm', JSON.stringify({ start: false, slut: false, visaNamn: false, visaTavla: false }));
    starta();
    await klockan('08:20');
    expect(q('[role="dialog"]')).toBeNull();
    expect(vibrationer).toEqual([]);
    await tryck(nav('Idag'));
    await tryck(q('[aria-label="08:25–09:15 8B Matematik"]'));
    const larm = q('[role="dialog"]')!;
    // Del 300 · under lektionstid: Support — startstödet (Omar) och Grupp 1 (Omar och Ted) är två elever
    expect(larm.querySelector('[aria-label="Support"]')!.textContent).toBe('Support2 elever · initialerna är dolda');
    expect(larm.textContent).not.toContain('Riskzon i Matematik');
    expect(larm.querySelector('[aria-label="Skriv på tavlan"]')).toBeNull();
    expect(larm.textContent).not.toContain('Omar');
  });
});

describe('Del 281 · Idag och Resultat', () => {
  it('Idag: passen i tidsordning med larmtider, grupper och startstöd', async () => {
    starta();
    await tryck(nav('Idag'));
    expect(q('.mb-rubrik')!.textContent).toBe('Onsdag 2 december · 2 passIdag');
    const pass = [...div.querySelectorAll('.mb-pass')].map((p) => p.textContent);
    expect(pass[0]).toBe('08:25–09:15NästaTeori8B Matematik3.2 Cirkelns areaLarm 08:20 och 09:10 · Grupp 1 med eget arbete · 1 startstöd');
    expect(pass[1]).toBe('10:00–11:00Lektion8A MatematikIngen planeringLarm 09:55 och 10:55');
  });

  it('Resultat: snitt, resultatgrupperna med de tre senaste resultaten och de senaste testen', async () => {
    starta();
    await tryck(nav('Resultat'));
    expect((q('select[aria-label="Klass"]') as HTMLSelectElement).value).toBe('b');     // klassen för nästa pass är förvald
    expect(q('[aria-label="Läxförhör"]')!.textContent).toBe('Läxförhör75 %snitt · 2 test');
    expect(q('[aria-label="Exit ticket"]')!.textContent).toBe('Exit ticket69 %snitt · 3 test');
    // Del 298: en boll per resultatgrupp — ingen lista öppnas av sig själv; Enter (eller ett långt tryck) öppnar
    expect([...div.querySelectorAll('.mb-boll')].map((b) => b.getAttribute('aria-label'))).toEqual(['Stigande: 1 elev', 'Stabil: 1 elev', 'Ojämn utveckling: 0 elever', 'Riskzon: 1 elev', 'Utmärkt: 0 elever']);
    expect(q('[aria-label="Elever i Riskzon"]')).toBeNull();
    await act(async () => { q('.mb-boll-riskzon')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    // Del 312 · En kolumn per test: de tre senaste testen (läxförhör och exit tickets), samma dag läxförhöret först
    const celler = (grupp: string) => [...q(`[aria-label="Elever i ${grupp}"] tbody tr`)!.children].map((c) => c.textContent);
    expect(celler('Riskzon')).toEqual(['OA', '40 %', '50 %', '20 %']);
    expect([...q('[aria-label="Elever i Riskzon"] ol')!.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['125/11Exit · E2', '230/11Läxa · L2', '330/11Exit · E3']);
    expect(q('[aria-label="Elever i Riskzon"]')!.textContent).not.toContain('Omar');
    await act(async () => { q('.mb-boll-stigande')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    expect(celler('Stigande')).toEqual(['AB', '80 %', '90 %', '100 %']);
    expect(q('[aria-label="Senaste test"] li')!.textContent).toBe('Exit E3 · mån 30/1173 %');
    // 8A har inga resultat
    await act(async () => { const sel = q('select[aria-label="Klass"]') as HTMLSelectElement; sel.value = 'a'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(div.textContent).toContain('Inga resultat är inlästa för 8A i Matematik.');
  });
});

describe('Del 281 · i appen', () => {
  it('mobilvyn väljs i menyn, Visa datorversionen går tillbaka, och anonymt läge gäller också i mobilen', async () => {
    localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(bygg()));
    localStorage.setItem('cp3.vy', JSON.stringify({ typ: 'oversikt' }));
    act(() => { rot!.render(<App />); });
    expect(q('.mb')).toBeNull();
    await tryck(q('.v3-anvandare'));
    const mobil = q('[aria-label="Visa mobilvyn"]') as HTMLButtonElement;
    expect(mobil.title).toContain('larm före lektionernas start och slut');
    await tryck(mobil);
    expect(q('.mb')).not.toBeNull();
    expect(q('nav[aria-label="Mobilmeny"]')!.textContent).toBe('ÖversiktIdagSchemaResultat');   // Del 302: Schema
    expect(q('.v3-topp')).toBeNull();                                           // datorversionens topprad visas inte
    // Anonymt läge i mobilen: startstödet står med elevens beteckning
    await tryck(q('[aria-label="Slå på anonymt läge"]'));
    await tryck(nav('Resultat'));
    const s = lasStruktur();
    await act(async () => { q('.mb-boll-riskzon')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    expect(elevPseudonym(s, 'e2')).toMatch(/^Elev \d\d$/);
    expect(q('[aria-label="Elever i Riskzon"]')!.textContent).toContain('Anonymt läge: bara beteckningar visas.');
    expect([...q('[aria-label="Elever i Riskzon"]')!.querySelectorAll('button')].some((b) => b.textContent!.includes('Visa namn'))).toBe(false);
    expect(div.textContent).not.toContain('Omar');
    expect(s.elever.find((e) => e.id === 'e2')!.namn).toBe('Omar Ali');
    // Tillbaka till datorversionen
    await tryck(nav('Översikt'));
    await tryck(knapp('Visa datorversionen'));
    expect(q('.mb')).toBeNull();
    expect(q('.v3-topp')).not.toBeNull();
  });
});
