// @vitest-environment jsdom
/**
 * Del 312 · Trendklusters lista visar vilka test resultaten kommer från (numrerade, med datum och namn, en kolumn per
 * test) och följer reglaget Läxa/Exit/Båda, som sitter längst ned i Resultat där tummen når det. Utmärkt är en guldboll.
 * Schemats mittknapp visar veckan som visas.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  bokFromImport, importeraResultat, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilResultat, registreraPlanering, resetIdRaknare, sparaBok,
  tomStruktur, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';
import { klusterTestNamn, kortDatum } from '../src/mobil/Kluster';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  // 40 lektioner, så att planeringen från läsårets start räcker in i december
  lektioner: { '3': Array.from({ length: 40 }, (_, i) => ({ id: i + 1, type: 'regular', avsnitt: `3.${i + 1} Avsnitt ${i + 1}`, del: 1, ett: '1–10' })) },
}));
/** Två elever heter Pia — namnen ska ändå bara vara förnamn. */
const NAMN = ['Anna Berg', 'Omar Ali', 'Pia Provlund', 'Pia Testsson', 'Örjan Övnegård', 'Ny Elevsson'];
/**
 * 8B Matematik, sex läxförhör (de fem senaste räknas): Anna stigande, Omar riskzon, Pia P stabil, Pia T stabil, Örjan
 * riskzon, Ny ojämn. Två exit tickets där Omar och Örjan är i riskzonen (40 %) och övriga över målet.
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
  for (const [prov, datum] of [['E1', '2026-11-18'], ['E2', '2026-11-25']]) {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla: 'socrative-exit', prov, datum, rader: NAMN.map((namn, i) => ({ namn, poang: i === 1 || i === 4 ? 4 : 9, maxPoang: 10 })) }).s;
  }
  // Del 312 · en tredje exit ticket där Omar saknas
  s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla: 'socrative-exit', prov: 'Exit 3.4', datum: '2026-11-30', rader: NAMN.filter((_, i) => i !== 1).map((namn, i) => ({ namn, poang: i === 3 ? 5 : 8, maxPoang: 10 })) }).s;
  return laggInBamForslag(s, 'matematik');
}
const ONS = '2026-12-02';

describe('Del 312 · testen i Trendklusters lista (kernel)', () => {
  it('klassens tre senaste läxförhör, exit tickets eller båda, äldst först — och elevens resultat per test', () => {
    const r = mobilResultat(bygg(), 'b', 'maB');
    const namn = (v: 'laxforhor' | 'exit' | 'bada') => r.klusterTest[v].map((t) => `${t.prov} ${t.datum}`);
    expect(namn('laxforhor')).toEqual(['L4 2026-11-10', 'L5 2026-11-17', 'L6 2026-11-24']);
    expect(namn('exit')).toEqual(['E1 2026-11-18', 'E2 2026-11-25', 'Exit 3.4 2026-11-30']);
    expect(namn('bada')).toEqual(['L6 2026-11-24', 'E2 2026-11-25', 'Exit 3.4 2026-11-30']);
    const omar = r.kluster.flatMap((k) => k.elever).find((e) => e.namn === 'Omar Ali')!;
    expect(r.klusterTest.exit.map((t) => omar.varden[t.nyckel])).toEqual([40, 40, undefined]);   // Omar saknas på Exit 3.4
    expect(r.klusterTest.laxforhor.map((t) => omar.varden[t.nyckel])).toEqual([50, 40, 50]);
  });

  it('samma dag utan klockslag: läxförhöret (lektionens början) före exit ticketen', () => {
    let s = bygg();
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla: 'socrative-exit', prov: 'A-exit', datum: '2026-12-01', rader: NAMN.map((namn) => ({ namn, poang: 7, maxPoang: 10 })) }).s;
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla: 'socrative-laxforhor', prov: 'Z-läxa', datum: '2026-12-01', rader: NAMN.map((namn) => ({ namn, poang: 7, maxPoang: 10 })) }).s;
    expect(mobilResultat(s, 'b', 'maB').klusterTest.bada.map((t) => t.prov)).toEqual(['Exit 3.4', 'Z-läxa', 'A-exit']);
  });

  it('namnen i listan: typen först bara när båda visas och namnet inte redan säger det; kort datum', () => {
    const t = (prov: string, kalla: 'socrative-laxforhor' | 'socrative-exit') => ({ nyckel: '', prov, kalla, datum: '2026-11-03' });
    expect(klusterTestNamn(t('L4', 'socrative-laxforhor'), 'bada')).toBe('Läxa · L4');
    expect(klusterTestNamn(t('Läxförhör 10.1 & 7.1', 'socrative-laxforhor'), 'bada')).toBe('Läxförhör 10.1 & 7.1');
    expect(klusterTestNamn(t('Exit 3.4', 'socrative-exit'), 'bada')).toBe('Exit 3.4');
    expect(klusterTestNamn(t('E2', 'socrative-exit'), 'bada')).toBe('Exit · E2');
    expect(klusterTestNamn(t('E2', 'socrative-exit'), 'exit')).toBe('E2');
    expect(kortDatum('2026-11-03')).toBe('3/11');
  });
});

describe('Del 312 · mobilvyn', () => {
  let div: HTMLDivElement;
  let rot: ReturnType<typeof createRoot> | null = null;
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${ONS}T06:30:00Z`));
  });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); });
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const alla = (sel: string) => [...div.querySelectorAll(sel)] as HTMLElement[];
  const tryck = async (el: Element | null) => { await act(async () => { (el as HTMLElement).click(); }); };
  const nav = (text: string) => [...q('[aria-label="Mobilmeny"]')!.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLElement;
  const visa = () => { act(() => { rot!.render(<Mobil s={bygg()} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '07:30' })} />); }); };
  const rubrik = () => q('.mb-rubrik h1')!.textContent;

  it('reglaget längst ned i Resultat byter testen i Trendklusters lista och i Senaste test', async () => {
    visa();
    await tryck(nav('Resultat'));
    // proven heter L1–L6 och E1–E2 utan delkapitel — hela ämnet
    const hela = [...div.querySelectorAll('[aria-label="Omfång"] button')].find((b) => b.textContent === 'Hela ämnet');
    if (hela !== undefined) await tryck(hela);
    const reglage = q('.mb-resultat-reglage [role="radiogroup"][aria-label="Visa resultat för"]')!;
    expect(q('main.mb-sida')!.lastElementChild).toBe(q('.mb-resultat-reglage'));   // sist i sidan — fäst längst ned ovanför menyraden
    expect(q('[aria-label="Senaste test"] [role="radiogroup"]')).toBeNull();
    await act(async () => { q('.mb-boll-riskzon')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    const lista = () => q('[aria-label="Elever i Riskzon"]')!;
    const test = () => [...lista().querySelectorAll('ol.mb-kluster-test li')].map((li) => li.textContent);
    const omar = () => [...lista().querySelectorAll('tbody tr')].find((tr) => tr.querySelector('th')!.textContent === 'OA')!;
    expect(lista().textContent).toContain('De tre senaste testen');
    expect(test()).toEqual(['124/11Läxa · L6', '225/11Exit · E2', '330/11Exit 3.4']);
    expect([...omar().querySelectorAll('td')].map((td) => td.textContent)).toEqual(['50 %', '40 %', '–']);
    await tryck(reglage.querySelector('[aria-label="Läxförhör"]'));
    expect(lista().textContent).toContain('De tre senaste läxförhör');
    expect(test()).toEqual(['110/11L4', '217/11L5', '324/11L6']);
    expect([...omar().querySelectorAll('td')].map((td) => td.textContent)).toEqual(['50 %', '40 %', '50 %']);
    expect(new Set(alla('[aria-label="Senaste test"] li').map((li) => li.textContent!.split(' ')[0]))).toEqual(new Set(['Läxförhör']));
    expect(q('[aria-label="Senaste test"] h2')!.textContent).toBe('Senaste test · läxförhör');
    await tryck(reglage.querySelector('[aria-label="Exit tickets"]'));
    expect(test()).toEqual(['118/11E1', '225/11E2', '330/11Exit 3.4']);
    expect(JSON.parse(localStorage.getItem('cp.mobil.resultattyp')!)).toBe('exit');
  });

  it('Utmärkt är en guldboll som de andra bollarna', async () => {
    visa();
    await tryck(nav('Resultat'));
    const boll = q('.mb-boll-utmarkt')!;
    expect(boll.querySelector('svg')).toBeNull();
    expect(boll.querySelector('.mb-boll-tal')).not.toBeNull();
  });

  it('schemats mittknapp visar veckan som visas: blå med i dag, annars vägen tillbaka under', async () => {
    visa();
    await tryck(nav('Schema'));
    const mitt = () => q('.mb-veckomitt')!;
    expect(mitt().textContent).toBe('v.49');
    expect(mitt().classList.contains('mb-nu-vecka')).toBe(true);
    await tryck(q('button[aria-label="Nästa vecka"]'));
    await tryck(q('button[aria-label="Nästa vecka"]'));
    expect(rubrik()).toBe('Vecka 51');
    expect(mitt().textContent).toBe('v.51↑ v.49');
    expect(mitt().classList.contains('mb-nu-vecka')).toBe(false);
    expect(q('button[aria-label="Förra veckan"]')!.textContent).toBe('← v.50');
    expect(q('button[aria-label="Nästa vecka"]')!.textContent).toBe('→ v.52');
    await tryck(mitt());
    expect(rubrik()).toBe('Vecka 49');
    // kalendern: en dag i den här veckan men inte i dag → ↑ i dag; flera veckor → v.49–51
    act(() => rot!.unmount()); rot = createRoot(div);
    localStorage.setItem('cp.mobil.schematyp', JSON.stringify('kalender'));
    localStorage.setItem('cp.mobil.schemaniva', JSON.stringify('d1'));
    visa();
    await tryck(nav('Schema'));
    expect(mitt().textContent).toBe('v.49');
    await tryck(q('button[aria-label="Framåt"]'));
    expect(rubrik()).toBe('Torsdag 3 december');
    expect(mitt().textContent).toBe('v.49↑ i dag');
    act(() => rot!.unmount()); rot = createRoot(div);
    localStorage.setItem('cp.mobil.schemaniva', JSON.stringify('v3'));
    visa();
    await tryck(nav('Schema'));
    expect(mitt().textContent).toMatch(/^v\.\d+–\d+$/);
    expect(mitt().classList.contains('mb-nu-vecka')).toBe(true);
  });
});
