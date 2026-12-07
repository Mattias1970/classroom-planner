// @vitest-environment jsdom
/**
 * Del 289 · Gestmenyn i mobilvyn: håll fingret på Läxförhör, svep upp/ner/fram/bakåt för en grupp, och rita ett
 * varv medsols för alla elevers kurvor (motsols för snittet).
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  MOBIL_GRUPPTREND_PUNKTER, bokFromImport, importeraResultat, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilGruppTrend, mobilResultat,
  registreraPlanering, resetIdRaknare, sparaBok, tomStruktur, trendKluster, trendRiktning, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';
import { VRIDNING_START, svepRiktning, vrid, type Vridning } from '../src/mobil/gester';
import { trendGruppRegel } from '../src/mobil/Trend';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [{ id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10' }, { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12' }] },
}));
const NAMN = ['Anna Berg', 'Omar Ali', 'Pia Provlund', 'Ted Testsson', 'Örjan Övnegård', 'Ny Elevsson'];
/**
 * 8B Matematik, sex läxförhör (tisdagar 20/10–24/11; de fem senaste räknas). Poäng av 10 på de fem senaste:
 * Anna 5 6 7 8 9 (Stigande), Omar 5 4 5 4 5 (Riskzon), Pia 10 9 10 10 9 (Stabil), Ted 10 10 10 9 9 (Stabil, sjunker),
 * Örjan 8 7 6 5 4 (Riskzon, sjunker), Ny Elevsson 5 10 5 10 6 (Ojämn utveckling). Alla har 80 % på en exit ticket.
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
  // en exit ticket, så att målet i Trendkluster är 70 % (lägsta kravet i urvalet)
  s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla: 'socrative-exit', prov: 'E1', datum: '2026-10-21', rader: NAMN.map((namn) => ({ namn, poang: 8, maxPoang: 10 })) }).s;
  return laggInBamForslag(s, 'matematik');
}
const ONS = '2026-12-02';

describe('Del 289 · de fyra grupperna', () => {
  it('riktningen: första halvans snitt mot andra halvans, minst fem procentenheter', () => {
    expect([trendRiktning([50, 60, 70, 80, 90]), trendRiktning([100, 100, 100, 90, 90]), trendRiktning([100, 90, 100, 100, 90]), trendRiktning([80, 90]), trendRiktning([90, 86]), trendRiktning([70]), trendRiktning([])])
      .toEqual(['upp', 'ned', 'jamn', 'upp', 'jamn', 'jamn', 'jamn']);
  });

  it('grupperna är Trendklusters: Stigande, Riskzon, och Stabil med Ojämn som ”Över målet”', () => {
    const s = bygg();
    const kluster = Object.fromEntries(trendKluster(s, { klassId: 'b', amneId: 'maB' }).map((g) => [g.kluster, g.elever.map((e) => e.namn).sort((x, y) => x.localeCompare(y, 'sv'))]));
    expect(kluster).toEqual({ stigande: ['Anna Berg'], stabil: ['Pia Provlund', 'Ted Testsson'], riskzon: ['Omar Ali', 'Örjan Övnegård'], ojamn: ['Ny Elevsson'], utmarkt: [] });
    const g = mobilGruppTrend(s, 'b', 'maB', 'socrative-laxforhor');
    const namn = (k: keyof typeof g.grupper) => g.grupper[k].elever.map((e) => e.namn);
    expect(namn('uppgang')).toEqual(kluster.stigande);
    expect(namn('riskzon')).toEqual(kluster.riskzon);
    expect(namn('stabil')).toEqual(['Ny Elevsson', 'Pia Provlund', 'Ted Testsson']);          // Stabil och Ojämn utveckling
  });

  it('”Trendar nedåt” är ingen Trendkluster-grupp: där står de vars kurva sjunker, vilken grupp de än hör till', () => {
    const g = mobilGruppTrend(bygg(), 'b', 'maB', 'socrative-laxforhor');
    expect(g.grupper.nedat.elever.map((e) => e.namn)).toEqual(['Ted Testsson', 'Örjan Övnegård']);   // Ted är Stabil, Örjan i Riskzon
    expect(g.grupper.nedat.elever.map((e) => trendRiktning(e.varden.filter((v): v is number => v !== null)))).toEqual(['ned', 'ned']);
    expect(g.grupper.nedat.snitt).toEqual([90, 85, 80, 70, 65]);
  });

  it('kurvorna visar de fem senaste läxförhören, med högst fem punkter per elev och gruppens snitt', () => {
    const g = mobilGruppTrend(bygg(), 'b', 'maB', 'socrative-laxforhor');
    expect(MOBIL_GRUPPTREND_PUNKTER).toBe(5);
    expect(g.krav).toBe(90);
    expect(g.test.map((t) => t.prov)).toEqual(['L2', 'L3', 'L4', 'L5', 'L6']);
    expect(g.grupper.uppgang.elever[0].varden).toEqual([50, 60, 70, 80, 90]);
    expect(g.grupper.riskzon.snitt).toEqual([65, 55, 55, 45, 45]);
    expect(Object.values(g.grupper).every((x) => x.elever.every((e) => e.varden.length <= 5))).toBe(true);
    expect(mobilResultat(bygg(), 'b', 'maB').trendGrupper.laxforhor).toEqual(g);
    // exit ticketsen har samma grupper men sina egna kurvor
    const exit = mobilGruppTrend(bygg(), 'b', 'maB', 'socrative-exit');
    expect(exit.test.map((t) => t.prov)).toEqual(['E1']);
    expect(exit.grupper.riskzon.elever.map((e) => [e.namn, e.varden])).toEqual([['Omar Ali', [80]], ['Örjan Övnegård', [80]]]);
  });

  it('en elev som saknar ett resultat får en lucka — kurvan har de punkter som finns', () => {
    let s = bygg();
    s = { ...s, resultat: s.resultat!.filter((r) => !(r.elevId === 'e3' && r.prov === 'L4')) };
    expect(mobilGruppTrend(s, 'b', 'maB', 'socrative-laxforhor').grupper.stabil.elever.find((e) => e.namn === 'Pia Provlund')!.varden).toEqual([100, 90, null, 100, 90]);
  });

  it('gruppernas regler står i ord', () => {
    expect([trendGruppRegel('uppgang'), trendGruppRegel('nedat'), trendGruppRegel('stabil'), trendGruppRegel('riskzon')])
      .toEqual(['Trendkluster: Stigande', 'kurvan sjunker, oavsett grupp', 'Trendkluster: Stabil och Ojämn', 'Trendkluster: Riskzon']);
  });
});

/** Punkter längs en cirkel på skärmen (y växer nedåt): ökande vinkel = medsols. */
const cirkel = (varv: number, steg = 24, r = 60, cx = 180, cy = 400) => Array.from({ length: Math.round(Math.abs(varv) * steg) + 1 }, (_, i) => {
  const v = (Math.sign(varv) * i * 2 * Math.PI) / steg;
  return { x: cx + r * Math.cos(v), y: cy + r * Math.sin(v) };
});
const rita = (punkter: Array<{ x: number; y: number }>) => {
  let v: Vridning = VRIDNING_START; const varv: string[] = [];
  for (const p of punkter) { const r = vrid(v, p.x, p.y); v = r.v; if (r.varv !== null) varv.push(r.varv); }
  return varv;
};

describe('Del 289 · gesterna', () => {
  it('svepet: hållet fingret har dragits åt, när det har dragits långt nog', () => {
    expect([svepRiktning(0, -60), svepRiktning(0, 60), svepRiktning(60, 5), svepRiktning(-60, -10), svepRiktning(20, 20), svepRiktning(40, -45)]).toEqual(['upp', 'ned', 'fram', 'bak', null, 'upp']);
  });

  it('ett varv medsols och ett varv motsols känns igen — var cirkeln än ritas och hur stor den än är', () => {
    expect(rita(cirkel(1))).toEqual(['medsols']);
    expect(rita(cirkel(-1))).toEqual(['motsols']);
    expect(rita(cirkel(1, 16, 25, 40, 600))).toEqual(['medsols']);
    expect(rita(cirkel(2))).toEqual(['medsols', 'medsols']);
    expect(rita(cirkel(0.5))).toEqual([]);                                       // ett halvt varv räcker inte
    // en sväng åt fel håll först (som mellan svepet och cirkeln) förstör inte varvet
    expect(rita([{ x: 300, y: 200 }, { x: 240, y: 200 }, { x: 180, y: 200 }, { x: 180, y: 260 }, ...cirkel(1.05)])).toEqual(['medsols']);
  });

  it('raka svep, darr och fram-och-tillbaka är inget varv', () => {
    expect(rita(Array.from({ length: 30 }, (_, i) => ({ x: 100 + i * 10, y: 300 })))).toEqual([]);
    expect(rita(Array.from({ length: 40 }, (_, i) => ({ x: 100 + (i % 2) * 3, y: 300 + (i % 3) })))).toEqual([]);
    expect(rita(Array.from({ length: 40 }, (_, i) => ({ x: 100 + (i % 2) * 80, y: 300 })))).toEqual([]);
  });
});

describe('Del 289 · gestmenyn i mobilvyn', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  let vibrationer: Array<number | number[]>;
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    vibrationer = [];
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (m: number | number[]) => { vibrationer.push(m); return true; } });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${ONS}T06:30:00Z`));
  });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); });
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const alla = (sel: string) => [...div.querySelectorAll(sel)] as HTMLElement[];
  const skicka = async (el: Element, typ: string, init: Record<string, unknown> = {}) => { await act(async () => { el.dispatchEvent(Object.assign(new Event(typ, { bubbles: true, cancelable: true }), init)); }); };
  const fram = async (ms: number) => { await act(async () => { vi.advanceTimersByTime(ms); }); };
  const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
  const kortet = () => q('button[aria-label="Läxförhör"]')!;
  /** Öppna Resultat och håll fingret på Läxförhör i punkten (90, 210) tills menyn visas. */
  const hall = async () => {
    act(() => { rot!.render(<Mobil s={bygg()} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '07:30' })} />); });
    await act(async () => { ([...q('[aria-label="Mobilmeny"]')!.querySelectorAll('button')].find((b) => b.textContent === 'Resultat') as HTMLElement).click(); });
    await skicka(kortet(), 'pointerdown', { clientX: 90, clientY: 210, pointerId: 1 }); await fram(350);
  };
  const svep = async (dx: number, dy: number) => { await skicka(kortet(), 'pointermove', { clientX: 90 + dx, clientY: 210 + dy, pointerId: 1 }); };
  const ritaVarv = async (pa: Element, varv: number) => { for (const p of cirkel(varv)) await skicka(pa, 'pointermove', { clientX: p.x, clientY: p.y, pointerId: 1, buttons: 1 }); };

  it('håll: telefonen vibrerar, klassens kurva visas och menyn ger fyra håll med antalet elever', async () => {
    await hall();
    expect(vibrationer).toEqual([30]);
    expect(q('[aria-label="Trendkurva för läxförhör"]')).not.toBeNull();
    expect(alla('.mb-svepval').map((x) => x.textContent)).toEqual(['↑Stigande 1', '↓Trendar nedåt 2', '→Över målet 3', '←Riskzon 2']);
    // menyn står runt fingret: upp ovanför, ner nedanför, fram till höger, bakåt till vänster
    const lage = Object.fromEntries(alla('.mb-svepval').map((x) => [x.classList[1], { x: parseFloat(x.style.left), y: parseFloat(x.style.top) }]));
    expect(lage.upp.y).toBeLessThan(210); expect(lage.ned.y).toBeGreaterThan(210); expect(lage.fram.x).toBeGreaterThan(90); expect(lage.bak.x).toBeLessThan(lage.fram.x);
    // släpps fingret utan svep försvinner allt
    await skicka(kortet(), 'pointerup', { pointerId: 1 });
    expect([q('.mb-trend'), q('.mb-svepmeny')]).toEqual([null, null]);
  });

  it('svep upp: Stigande — hållet lyser, och gruppens kurva visas när fingret släpps och stannar kvar', async () => {
    await hall();
    await svep(0, -20);
    expect(q('.mb-svepmeny')).not.toBeNull();                                    // för kort svep väljer inget
    expect(alla('.mb-svepval.over')).toHaveLength(0);
    await svep(0, -90);
    // Del 310 · Hållet lyser när fingret har kommit halvvägs längs strålen — valet görs när fingret släpps
    expect(alla('.mb-svepval.over').map((x) => x.classList[1])).toEqual(['upp']);
    expect(q('[role="dialog"]')).toBeNull();
    await skicka(kortet(), 'pointerup', { pointerId: 1 });
    const panel = q('[role="dialog"][aria-label="Läxförhör: Stigande"]')!;
    expect(panel.querySelector('header')!.textContent).toBe('↑ Stigande · 1 elevLäxförhör 8B Matematik · Trendkluster: Stigande');
    // Del 312 · Reglaget läxa/exit längst ned i panelen, ovanför knapparna — där tummen når det
    expect(panel.querySelector('.mb-trend-typrad [role="radio"][aria-checked="true"]')!.getAttribute('aria-label')).toBe('Läxförhör');
    expect(panel.querySelector('.mb-trend-typrad')!.nextElementSibling!.classList.contains('mb-trend-val')).toBe(true);
    expect(q('.mb-svepmeny')).toBeNull();
    expect(vibrationer).toEqual([30, 10, 20]);                                   // håll, hållet lyser, valet
    expect(panel.querySelector('svg')!.getAttribute('data-lage')).toBe('snitt');
    expect([...panel.querySelectorAll('.mb-trend-snittvarde')].map((t) => t.textContent)).toEqual(['50', '60', '70', '80', '90']);
    expect(panel.querySelectorAll('.mb-trend-tillfalle')).toHaveLength(5);       // högst fem punkter
    expect(q('[aria-label="Läxförhör: Stigande"]')).not.toBeNull();
  });

  it('svep ner, fram och bakåt ger trendar nedåt, över målet och riskzon', async () => {
    for (const [dx, dy, namn, antal] of [[0, 90, 'Trendar nedåt', '2 elever'], [90, 0, 'Över målet', '3 elever'], [-90, 0, 'Riskzon', '2 elever']] as const) {
      await hall();
      await svep(dx, dy);
      await skicka(kortet(), 'pointerup', { pointerId: 1 });
      expect(q('[role="dialog"]')!.getAttribute('aria-label')).toBe(`Läxförhör: ${namn}`);
      expect(q('[role="dialog"] header b')!.textContent).toContain(antal);
      await tryck(q('button[aria-label="Stäng trendkurvan"]'));
      expect(q('[role="dialog"]')).toBeNull();
    }
  });

  it('ett varv medsols visar alla elevers kurvor, ett varv motsols bara snittet igen — elevernas linjer glider ut ur snittet', async () => {
    await hall();
    await svep(-90, 0);                                                          // Riskzon: Omar och Örjan
    await skicka(kortet(), 'pointerup', { pointerId: 1 });
    const fang = q('.mb-trend-fang')!;
    await skicka(fang, 'pointerdown', { clientX: 240, clientY: 400, pointerId: 2 });
    const svg = () => q('[role="dialog"] svg')!;
    const linjer = () => alla('.mb-trend-elev').map((p) => p.getAttribute('d'));
    const snitt = q('[role="dialog"] path.mb-trend-linje')!.getAttribute('d');
    expect(alla('.mb-trend-elev')).toHaveLength(2);
    expect(linjer()).toEqual([snitt, snitt]);                                    // i snittläget ligger elevernas linjer på snittet
    await ritaVarv(fang, 1);                                                     // Del 310: ett nytt finger ritar varvet
    expect(svg().getAttribute('data-lage')).toBe('alla');
    expect(svg().classList.contains('alla')).toBe(true);
    expect(linjer()[0]).not.toBe(snitt); expect(linjer()[1]).not.toBe(snitt); expect(linjer()[0]).not.toBe(linjer()[1]);
    expect(linjer().every((d) => (d!.match(/[ML]/g) ?? []).length === 5)).toBe(true);   // fem punkter var
    expect(alla('.mb-trend-initial').map((t) => t.textContent)).toEqual(['Omar', 'Örjan']);   // Del 305: förnamnen
    expect(q('.mb-trend-sist')!.textContent).toBe('Alla kurvor · ett varv motsols ger snittet · nyp för att zooma');
    expect(vibrationer.slice(-1)).toEqual([[20, 40, 20]]);
    await ritaVarv(fang, -1);
    expect(svg().getAttribute('data-lage')).toBe('snitt');
    expect(linjer()).toEqual([snitt, snitt]);
  });

  it('varvet går också att rita med ett nytt finger var som helst på skärmen, och ett tryck utanför panelen stänger', async () => {
    await hall();
    await svep(0, -90);
    await skicka(kortet(), 'pointerup', { pointerId: 1 });
    const fang = q('.mb-trend-fang')!;
    await skicka(fang, 'pointerdown', { clientX: 240, clientY: 400, pointerId: 2 });
    await ritaVarv(fang, 1);
    await skicka(fang, 'pointerup', { clientX: 240, clientY: 400, pointerId: 2 });
    expect(q('[role="dialog"]')).not.toBeNull();                                 // cirkeln slutade där den började, men det var inget tryck — panelen står kvar
    expect(q('[role="dialog"] svg')!.getAttribute('data-lage')).toBe('alla');
    await skicka(fang, 'pointerdown', { clientX: 100, clientY: 100, pointerId: 3 });
    await skicka(fang, 'pointerup', { clientX: 102, clientY: 101, pointerId: 3 });
    expect(q('[role="dialog"]')).toBeNull();
  });

  it('knapparna i panelen gör samma sak: byt grupp, visa alla kurvor, stäng', async () => {
    await hall();
    await svep(0, -90);
    await skicka(kortet(), 'pointerup', { pointerId: 1 });
    expect(alla('.mb-trend-val button').map((b) => b.textContent)).toEqual(['Klass', '↑ 1', '↓ 2', '→ 3', '← 2', 'Alla', '✕']);
    await tryck(q('button[aria-label="Riskzon, 2 elever"]'));
    expect(q('[role="dialog"]')!.getAttribute('aria-label')).toBe('Läxförhör: Riskzon');
    expect(q('button[aria-label="Riskzon, 2 elever"]')!.getAttribute('aria-pressed')).toBe('true');
    await tryck(q('button[aria-label="Visa alla kurvor"]'));
    expect(q('[role="dialog"] svg')!.getAttribute('data-lage')).toBe('alla');
    await tryck(q('button[aria-label="Visa bara snittet"]'));
    expect(q('[role="dialog"] svg')!.getAttribute('data-lage')).toBe('snitt');
    await act(async () => { document.dispatchEvent(Object.assign(new Event('keydown', { bubbles: true }), { key: 'Escape' })); });
    expect(q('[role="dialog"]')).toBeNull();
  });

  it('tangentbordet: håll mellanslag och välj grupp med piltangenterna', async () => {
    act(() => { rot!.render(<Mobil s={bygg()} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '07:30' })} />); });
    await act(async () => { ([...q('[aria-label="Mobilmeny"]')!.querySelectorAll('button')].find((b) => b.textContent === 'Resultat') as HTMLElement).click(); });
    await skicka(kortet(), 'keydown', { key: ' ' });
    expect(q('.mb-svepmeny')).not.toBeNull();
    await skicka(kortet(), 'keydown', { key: 'ArrowLeft' });
    expect(q('[role="dialog"]')!.getAttribute('aria-label')).toBe('Läxförhör: Riskzon');
    await skicka(kortet(), 'keyup', { key: ' ' });
    expect(q('[role="dialog"]')).not.toBeNull();
  });

  it('med initialerna dolda visas inga initialer vid kurvorna', async () => {
    localStorage.setItem('cp.mobil.larm', JSON.stringify({ visaNamn: false }));
    await hall();
    await svep(-90, 0);
    await skicka(kortet(), 'pointerup', { pointerId: 1 });
    await tryck(q('button[aria-label="Visa alla kurvor"]'));
    expect(alla('.mb-trend-elev')).toHaveLength(2);
    expect(alla('.mb-trend-initial')).toHaveLength(0);
    expect(q('[role="dialog"]')!.textContent).not.toMatch(/Omar|Örjan|OA|ÖÖ/);
  });
});
