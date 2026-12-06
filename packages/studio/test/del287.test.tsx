// @vitest-environment jsdom
/**
 * Del 287 · Mobilvyn: kurvans tidsaxel (streck per tillfälle och per vecka), namnet nedanför fingret,
 * och lektionens innehåll — vad som ska arbetas med, vad som ska gås igenom och kunskapsmålen.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  bokFromImport, hamtaLektionsplan, importeraResultat, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilDag, registreraPlanering,
  resetIdRaknare, sattLektionsplan, sparaBok, tomStruktur, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';
import { trendSynliga, trendTidsaxel } from '../src/mobil/Trend';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [
    { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '21–26', genomgang: 'Omkrets och area av rektanglar och trianglar', ex: 'Exempel 1 och 2 s. 96',
      mal: ['beräkna omkrets och area av rektanglar', 'välja rätt enhet för area'] },
    { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12' },
  ] },
}));
/** 8B Matematik ons 08:25–09:15. `lax`: datum för läxförhören (snittet stiger med ett tiotal per förhör från 50 %). */
function bygg(lax: string[] = []): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  for (const [id, namn] of [['e1', 'Omar Ali'], ['e2', 'Pia Provlund']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 3, start: '08:25', slut: '09:15' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  lax.forEach((datum, i) => {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla: 'socrative-laxforhor', prov: `L${i + 1}`, datum, rader: [{ namn: 'Omar Ali', poang: 2 + (i % 3), maxPoang: 10 }, { namn: 'Pia Provlund', poang: 8 + (i % 3), maxPoang: 10 }] }).s;
  });
  return laggInBamForslag(s, 'matematik');
}
const ONS = '2026-12-02';

describe('Del 287 · lektionens innehåll i mobilvyn', () => {
  it('Arbete bär uppgifterna, Genomgång det som ska gås igenom med exemplen, och passet bär bokens mål', () => {
    const p = mobilDag(bygg(), 'la', ONS)[0];
    expect(p.tavla.map((r) => r.slice(12))).toEqual(['Läxförhör', 'Genomgång', 'Arbete', 'Exit ticket']);
    // Del 299 · boken anger inget läxförhör och ingen exit ticket på lektionen — det står på raderna
    expect(p.tavelText).toEqual(['Inget läxförhör på den här lektionen.', 'Omkrets och area av rektanglar och trianglar · Exempel: Exempel 1 och 2 s. 96', 'ETT 1–10 · TVÅ 11–20 · TRE 21–26', 'Ingen exit ticket på den här lektionen.']);
    expect(p.genomgang).toBe('Omkrets och area av rektanglar och trianglar');
    expect(p.exempel).toBe('Exempel 1 och 2 s. 96');
    expect(p.mal).toEqual(['beräkna omkrets och area av rektanglar', 'välja rätt enhet för area']);
  });

  it('lektionskortets egna texter går före bokens, och lärarens text på en del går före allt', () => {
    let s = bygg();
    expect(hamtaLektionsplan(s, 'maB', 0)).toBeNull();
    s = sattLektionsplan(s, { id: 'kort1', amneId: 'maB', lektionsIndex: 0, genomgang: 'Repetera omkrets, sedan area', exempelRakna: 'Uppgift 4 och 9', laraOss: '• Area av trianglar\n- Enheter för area', vadGora: 'Räkna i par',
      bam: [{ namn: 'Läxförhör', minuter: 10, text: 'Rum Matte8B' }, { namn: 'Genomgång', minuter: 10 }, { namn: 'Arbete', minuter: 20 }, { namn: 'Exit ticket', minuter: 10 }] });
    const p = mobilDag(s, 'la', ONS)[0];
    expect(p.tavelText).toEqual(['Rum Matte8B', 'Repetera omkrets, sedan area · Exempel: Uppgift 4 och 9', 'Räkna i par · ETT 1–10 · TVÅ 11–20 · TRE 21–26', 'Ingen exit ticket på den här lektionen.']);
    expect(p.mal).toEqual(['Area av trianglar', 'Enheter för area']);
  });

  it('en lektion utan genomgång och mål i boken får tomma fält — inget hittas på', () => {
    const p = mobilDag(bygg(), 'la', '2026-12-09')[0];
    expect(p.lektion).toContain('3.2');
    expect([p.genomgang, p.exempel, p.mal]).toEqual([null, null, []]);
    expect(p.tavelText[p.tavla.findIndex((r) => r.endsWith('Arbete'))]).toBe('ETT 1–12');
    expect(p.tavelText[p.tavla.findIndex((r) => r.endsWith('Genomgång'))]).toBeNull();
  });
});

describe('Del 287 · kurvans tidsaxel', () => {
  it('hela veckor från första till sista tillfället, fem platser per vecka', () => {
    // tis 24/11 (v.48), mån 30/11 och fre 4/12 (v.49)
    const a = trendTidsaxel(['2026-11-24', '2026-11-30', '2026-12-04']);
    expect(a.veckor).toEqual([{ start: '2026-11-23', nr: 48 }, { start: '2026-11-30', nr: 49 }]);
    expect(a.dagar).toEqual(['ti', 'må', 'fr']);
    expect(a.lage.map((x) => Math.round(x * 100) / 100)).toEqual([0.15, 0.55, 0.95]);
  });

  it('ett enda tillfälle ger en vecka; ett tillfälle på en helg läggs på fredagens plats; inga tillfällen ger en tom axel', () => {
    expect(trendTidsaxel(['2026-12-02'])).toEqual({ veckor: [{ start: '2026-11-30', nr: 49 }], lage: [0.5], dagar: ['on'] });
    expect(trendTidsaxel(['2026-12-05']).lage).toEqual([0.9]);
    expect(trendTidsaxel(['2026-12-28', '2027-01-04']).veckor.map((v) => v.nr)).toEqual([53, 1]);
    expect(trendTidsaxel([])).toEqual({ veckor: [], lage: [], dagar: [] });
  });

  it('etiketter som inte får plats hoppas över — den sista visas alltid', () => {
    expect(trendSynliga([10, 20, 30, 60, 70], 15)).toEqual([true, false, true, false, true]);
    expect(trendSynliga([10, 50, 90], 30)).toEqual([true, true, true]);
    expect(trendSynliga([], 30)).toEqual([]);
  });
});

describe('Del 287 · mobilvyn', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${ONS}T06:30:00Z`));
  });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); });
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const alla = (sel: string) => [...div.querySelectorAll(sel)] as HTMLElement[];
  const skicka = async (el: Element, typ: string, init: Record<string, unknown> = {}) => { await act(async () => { el.dispatchEvent(Object.assign(new Event(typ, { bubbles: true, cancelable: true }), init)); }); };
  const fram = async (ms: number) => { await act(async () => { vi.advanceTimersByTime(ms); }); };
  const visa = (s: Struktur) => { act(() => { rot!.render(<Mobil s={s} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '07:30' })} />); }); };
  const oppnaLektionen = async (s: Struktur) => { visa(s); await act(async () => { ([...div.querySelectorAll('button')].find((b) => b.textContent === 'Visa tavlan och grupperna') as HTMLElement).click(); }); };
  const hallKurvan = async (s: Struktur) => {
    visa(s);
    await act(async () => { ([...q('[aria-label="Mobilmeny"]')!.querySelectorAll('button')].find((b) => b.textContent === 'Resultat') as HTMLElement).click(); });
    await skicka(q('button[aria-label="Läxförhör"]')!, 'pointerdown'); await fram(350);
  };

  it('på tavlan står vad som ska arbetas med och vad som ska gås igenom, och kunskapsmålen står i ett eget kort', async () => {
    await oppnaLektionen(bygg());
    const rader = alla('.mb-tavla li').map((li) => [li.querySelector('.mb-tavla-del > :first-child')!.textContent, li.querySelector('.mb-tavla-del > small')?.textContent ?? null]);
    expect(rader).toEqual([
      ['Läxförhör', 'Inget läxförhör på den här lektionen.'],
      ['Genomgång', 'Omkrets och area av rektanglar och trianglar · Exempel: Exempel 1 och 2 s. 96'],
      ['Arbete', 'ETT 1–10 · TVÅ 11–20 · TRE 21–26'],
      ['Exit ticket', 'Ingen exit ticket på den här lektionen.'],
    ]);
    expect([...q('[aria-label="Kunskapsmål"]')!.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['beräkna omkrets och area av rektanglar', 'välja rätt enhet för area']);
  });

  it('slutlarmet visar inga kunskapsmål, och en lektion utan mål får inget tomt kort', async () => {
    await oppnaLektionen(bygg());
    await act(async () => { ([...div.querySelectorAll('button')].find((b) => b.textContent === 'Visa slutlarmet') as HTMLElement).click(); });
    expect(q('[aria-label="Kunskapsmål"]')).toBeNull();
  });

  it('namnet skrivs i en bubbla nedanför initialerna — initialerna står kvar', async () => {
    await oppnaLektionen(bygg(['2026-11-24', '2026-11-26']));
    const knapp = q('[aria-label="Extra startstöd"] button')!;
    knapp.getBoundingClientRect = () => ({ left: 40, right: 100, top: 300, bottom: 344, width: 60, height: 44, x: 40, y: 300, toJSON: () => ({}) });
    await skicka(knapp, 'pointerdown'); await fram(350);
    const bubbla = q('.mb-namnbubbla')!;
    expect(bubbla.textContent).toBe('Omar');                                 // Del 306 · bara förnamnet
    expect(bubbla.getAttribute('role')).toBe('tooltip');
    expect(knapp.textContent).toBe('OA');
    expect(parseFloat(bubbla.style.top)).toBeGreaterThan(344);                  // nedanför knappen — och fingret
    expect(bubbla.classList.contains('over')).toBe(false);
    await skicka(knapp, 'pointerup');
    expect(q('.mb-namnbubbla')).toBeNull();
    // längst ned på skärmen finns ingen plats nedanför — då står namnet ovanför
    knapp.getBoundingClientRect = () => ({ left: 40, right: 100, top: window.innerHeight - 50, bottom: window.innerHeight - 6, width: 60, height: 44, x: 40, y: window.innerHeight - 50, toJSON: () => ({}) });
    await skicka(knapp, 'pointerdown'); await fram(350);
    expect(q('.mb-namnbubbla')!.classList.contains('over')).toBe(true);
    expect(parseFloat(q('.mb-namnbubbla')!.style.top)).toBeLessThan(window.innerHeight - 50);
  });

  it('kurvan har ett lodrätt streck per tillfälle och ett tjockare per vecka, med veckonummer och datum under tillfällena', async () => {
    // fyra läxförhör, ett i veckan: tis 3/11, 10/11, 17/11, 24/11 (v.45–48)
    await hallKurvan(bygg(['2026-11-03', '2026-11-10', '2026-11-17', '2026-11-24']));
    expect(alla('.mb-trend-tillfalle')).toHaveLength(4);
    expect(alla('.mb-trend-vecka')).toHaveLength(5);                            // fyra veckors början och den sista veckans slut
    expect(alla('.mb-trend-veckonr').map((t) => t.textContent)).toEqual(['v.45', 'v.46', 'v.47', 'v.48']);
    expect(alla('.mb-trend-dag').map((t) => t.textContent)).toEqual(['3/11', '10/11', '17/11', '24/11']);
    const x = (el: Element, a: string) => Number(el.getAttribute(a));
    const streck = alla('.mb-trend-tillfalle').map((l) => x(l, 'x1'));
    expect(alla('.mb-trend-punkt').map((c) => x(c, 'cx'))).toEqual(streck);     // strecket går genom punkten
    const veckor = alla('.mb-trend-vecka').map((l) => x(l, 'x1'));
    streck.forEach((s, i) => { expect(s).toBeGreaterThan(veckor[i]); expect(s).toBeLessThan(veckor[i + 1]); });   // tillfället ligger i sin vecka
    expect(q('.mb-trend-forklaring')!.textContent).toContain('Ny vecka');
  });

  it('får datumen inte plats står veckodagens två första bokstäver', async () => {
    // läxförhör två dagar i rad (mån, tis), ett på torsdagen och ett veckan efter (tis): för tätt för datum
    await hallKurvan(bygg(['2026-11-16', '2026-11-17', '2026-11-19', '2026-11-24']));
    expect(alla('.mb-trend-dag').map((t) => t.textContent)).toEqual(['må', 'ti', 'to', 'ti']);
    expect(alla('.mb-trend-vecka')).toHaveLength(3);
    expect(alla('.mb-trend-veckonr').map((t) => t.textContent)).toEqual(['v.47', 'v.48']);
    expect(alla('.mb-trend-tillfalle')).toHaveLength(4);
  });
});
