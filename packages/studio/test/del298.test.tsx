// @vitest-environment jsdom
/**
 * Del 298 · Resultatgruppen Utmärkt, Trendkluster som bollar i mobilens Resultat, och fingeravtryck för att öppna en
 * elevlista och visa namnen.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  KLUSTER_NAMN, MOBIL_GRUPP_FOR_KLUSTER, UTMARKT_KRAV, arUtmarkt, bokFromImport, importeraResultat, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar,
  laggTillTjanst, mobilGruppTrend, mobilResultat, registreraPlanering, resetIdRaknare, riskPeriod, sparaBok, tomStruktur, trendKluster, type Struktur,
} from '@planner/kernel';
import { KlusterBollar } from '../src/mobil/Kluster';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': Array.from({ length: 10 }, (_, i) => ({ id: i + 1, type: 'regular', avsnitt: `3.${i + 1} Avsnitt`, del: 1, ett: '1–10' })) },
}));
const NAMN = ['Anna Berg', 'Omar Ali', 'Pia Provlund'];
/**
 * Anna: fem läxförhör, fyra på 100 %, och fem exit tickets, tre på 100 % → Utmärkt.
 * Pia: fem läxförhör på 100 % men bara två exit tickets på 100 % → inte Utmärkt (Stabil).
 * Omar: låga resultat → Riskzon.
 */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-02', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  NAMN.forEach((namn, i) => { s = laggTillElev(s, { id: `e${i + 1}`, klassId: 'b', namn, grupp: 'A' }); });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 3, start: '08:25', slut: '09:15' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  // kolumnerna: Anna, Omar, Pia
  const lax = [[10, 3, 10], [10, 4, 10], [9, 3, 10], [10, 4, 10], [10, 3, 10]];
  const exit = [[10, 3, 10], [8, 4, 10], [10, 3, 9], [9, 2, 8], [10, 3, 9]];
  for (let t = 0; t < 5; t++) {
    const d = (n: number) => new Date(Date.UTC(2026, 10, 2 + 7 * t + n)).toISOString().slice(0, 10);
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla: 'socrative-laxforhor', prov: `L${t + 1}`, datum: d(0), rader: NAMN.map((namn, i) => ({ namn, poang: lax[t][i], maxPoang: 10 })) }).s;
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla: 'socrative-exit', prov: `E${t + 1}`, datum: d(2), rader: NAMN.map((namn, i) => ({ namn, poang: exit[t][i], maxPoang: 10 })) }).s;
  }
  return laggInBamForslag(s, 'matematik');
}

describe('Del 298 · Utmärkt', () => {
  it('av de fem senaste exit ticketsen minst tre på 100 %, och av de fem senaste läxförhören minst fyra', () => {
    expect(UTMARKT_KRAV).toEqual({ exit: { av: 5, minst: 3 }, laxforhor: { av: 5, minst: 4 } });
    expect(arUtmarkt([100, 100, 90, 100, 100], [100, 80, 100, 90, 100])).toBe(true);
    expect(arUtmarkt([100, 100, 100, 100, 100], [100, 100, 90, 80, 90])).toBe(false);   // bara två exit tickets på 100 %
    expect(arUtmarkt([100, 100, 90, 90, 100], [100, 100, 100])).toBe(false);           // bara tre läxförhör på 100 %
    expect(arUtmarkt([100, 100, 100, 100], [100, 100, 100])).toBe(true);               // färre än fem räcker när antalet på 100 % nås
    expect(arUtmarkt([100, 100, 100, 100, 60, 60, 60, 60, 60], [100, 100, 100])).toBe(false);   // bara de fem senaste räknas
    expect(arUtmarkt([], [])).toBe(false);
  });

  it('Utmärkt är en egen resultatgrupp i Trendkluster — och står under ”Över målet” i gestmenyn', () => {
    const s = bygg();
    const g = Object.fromEntries(trendKluster(s, { klassId: 'b', amneId: 'maB' }).map((x) => [x.kluster, x.elever.map((e) => e.namn)]));
    expect(g).toEqual({ stigande: [], stabil: ['Pia Provlund'], riskzon: ['Omar Ali'], ojamn: [], utmarkt: ['Anna Berg'] });
    expect(KLUSTER_NAMN.utmarkt).toBe('Utmärkt');
    expect(MOBIL_GRUPP_FOR_KLUSTER.utmarkt).toBe('stabil');
    expect(mobilGruppTrend(s, 'b', 'maB', 'socrative-laxforhor').grupper.stabil.elever.map((e) => e.namn)).toEqual(['Anna Berg', 'Pia Provlund']);
    expect(riskPeriod(s, 'b', 'maB', 'e1')).toBeNull();
    expect(riskPeriod(s, 'b', 'maB', 'e2')).not.toBeNull();
  });
});

describe('Del 298 · bollarna i Resultat', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  let fragor: Array<{ id: string; syfte: string }>;
  beforeEach(() => {
    document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    fragor = [];
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; delete (globalThis as Record<string, unknown>).SuperTeachAndroid; vi.useRealTimers(); });
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const skicka = async (el: Element, typ: string) => { await act(async () => { el.dispatchEvent(new Event(typ, { bubbles: true, cancelable: true })); }); };
  const fram = async (ms: number) => { await act(async () => { vi.advanceTimersByTime(ms); }); };
  const hall = async (sel: string) => { await skicka(q(sel)!, 'pointerdown'); await fram(350); await skicka(q(sel)!, 'pointerup'); };
  const svara = async (ok: boolean) => { const f = fragor[fragor.length - 1]; await act(async () => { window.dispatchEvent(new CustomEvent('superteach-bekraftad', { detail: { id: f.id, ok } })); }); };
  const visa = (anonymt = false, val: 'laxforhor' | 'exit' | 'bada' = 'bada') => { const r = mobilResultat(bygg(), 'b', 'maB'); act(() => { rot!.render(<KlusterBollar kluster={r.kluster} test={r.klusterTest} val={val} anonymt={anonymt} />); }); };
  const medBro = () => { (globalThis as Record<string, unknown>).SuperTeachAndroid = { version: () => 6, sattLarm: () => 0, hamtaLarm: () => '', bekrafta: (id: string, syfte: string) => { fragor.push({ id, syfte }); } }; };

  it('fem bollar till höger om rubriken — grön, blå, brunorange, röd och guldbollen (Del 310) — och ingen lista öppen', () => {
    visa();
    const bollar = [...div.querySelectorAll('.mb-kluster-huvud .mb-boll')] as HTMLElement[];
    expect(bollar.map((b) => [b.classList[1], b.getAttribute('aria-label')])).toEqual([
      ['mb-boll-stigande', 'Stigande: 0 elever'], ['mb-boll-stabil', 'Stabil: 1 elev'], ['mb-boll-ojamn', 'Ojämn utveckling: 0 elever'], ['mb-boll-riskzon', 'Riskzon: 1 elev'], ['mb-boll-utmarkt', 'Utmärkt: 1 elev'],
    ]);
    expect(bollar[4].classList.contains('mb-boll-utmarkt')).toBe(true);                   // Del 310: en guldboll, ingen diamant
    expect(bollar[4].querySelector('svg')).toBeNull();
    expect(bollar[4].querySelector('.mb-boll-tal')).not.toBeNull()
    expect(bollar.map((b) => b.textContent)).toEqual(['0', '1', '0', '1', '1']);
    expect(q('.mb-kluster-lista')).toBeNull();
    expect(div.textContent).toContain('Håll fingret på en boll för att se eleverna.');
  });

  it('i Android-appen: fingret hålls kvar → fingeravtrycket efterfrågas → listan öppnas med initialer', async () => {
    medBro();
    visa();
    await skicka(q('.mb-boll-utmarkt')!, 'pointerdown'); await fram(100); await skicka(q('.mb-boll-utmarkt')!, 'pointerup'); await fram(400);
    expect(fragor).toEqual([]);                                                  // ett kort tryck gör ingenting
    await hall('.mb-boll-utmarkt');
    expect(fragor.map((f) => f.syfte)).toEqual(['Visa eleverna i Utmärkt']);
    expect(q('.mb-kluster-lista')).toBeNull();                                   // inget öppnas förrän fingeravtrycket är bekräftat
    await svara(true);
    const lista = q('[aria-label="Elever i Utmärkt"]')!;
    expect(lista.querySelector('.mb-kluster-rubrik')!.textContent).toContain('Utmärkt · 1 elev');
    // Del 312 · Testen står numrerade med datum och namn, och eleven har en kolumn per test
    expect([...lista.querySelectorAll('ol.mb-kluster-test li')].map((li) => li.textContent)).toEqual(['125/11Exit · E4', '230/11Läxa · L5', '32/12Exit · E5']);
    expect([...lista.querySelectorAll('thead th')].map((th) => th.textContent)).toEqual(['Elev', '125/11', '230/11', '32/12']);
    const rad = lista.querySelector('tbody tr')!;
    expect(rad.querySelector('th')!.textContent).toBe('AB');
    expect([...rad.querySelectorAll('td')].map((td) => td.textContent)).toEqual(['90 %', '100 %', '100 %']);
    expect(lista.textContent).not.toContain('Anna');
  });

  it('fel finger eller avbrutet: listan öppnas inte och det sägs', async () => {
    medBro();
    visa();
    await hall('.mb-boll-riskzon');
    await svara(false);
    expect(q('.mb-kluster-lista')).toBeNull();
    expect(div.textContent).toContain('Fingeravtrycket bekräftades inte — listan öppnades inte.');
  });

  it('namnen visas först efter ett nytt fingeravtryck, och kan döljas igen', async () => {
    medBro();
    visa();
    await hall('.mb-boll-riskzon'); await svara(true);
    const visaNamn = () => [...div.querySelectorAll('button')].find((b) => b.textContent!.includes('Visa namn')) as HTMLElement | undefined;
    await act(async () => { visaNamn()!.click(); });
    expect(fragor[fragor.length - 1].syfte).toBe('Visa elevernas namn');
    expect(div.textContent).not.toContain('Omar');
    await svara(true);
    expect(q('[aria-label="Elever i Riskzon"] tbody tr')!.textContent).toContain('Omar');   // Del 306 · bara förnamnet
    expect(q('[aria-label="Elever i Riskzon"] tbody tr')!.textContent).not.toContain('Ali');
    await act(async () => { ([...div.querySelectorAll('button')].find((b) => b.textContent === 'Dölj namnen') as HTMLElement).click(); });
    expect(q('[aria-label="Elever i Riskzon"] tbody tr')!.textContent).toContain('OA');
    expect(div.textContent).not.toContain('Omar');
  });

  it('anonymt läge: ingen knapp för namn — bara beteckningar', async () => {
    medBro();
    visa(true);
    await hall('.mb-boll-riskzon'); await svara(true);
    expect([...div.querySelectorAll('button')].some((b) => b.textContent!.includes('Visa namn'))).toBe(false);
    expect(div.textContent).toContain('Anonymt läge: bara beteckningar visas.');
  });

  it('i en vanlig webbläsare finns inget fingeravtryck: listan öppnas när fingret har legat kvar', async () => {
    visa();
    await hall('.mb-boll-stabil');
    expect(q('[aria-label="Elever i Stabil"]')!.textContent).toContain('PP');
  });
});

describe('Del 298 · Android-projektet', () => {
  const java = (namn: string) => readFileSync(resolve(__dirname, '../../..', `android/app/src/main/java/se/superteach/mobil/${namn}.java`), 'utf-8');
  it('bron frågar efter fingeravtrycket och svarar webbsidan med händelsen superteach-bekraftad', () => {
    expect(java('LarmBro')).toContain('public void bekrafta(String id, String syfte)');
    expect(java('Inloggning')).toContain('static void bekrafta(final MainActivity a, final String id, String syfte)');
    expect(java('MainActivity')).toContain("new CustomEvent('superteach-bekraftad', { detail: { id: \" + JSONObject.quote(id)");
  });
});
