// @vitest-environment jsdom
/**
 * Del 294 · Riskzonslarmen: avslutade ämnen larmar inte, varje elev räknas en gång (med ämnena), ”ny i riskzonen”
 * för elever som normalt inte ligger där, listan i översikten fälls ut med ett tryck, och lektionslarmet visar
 * studion och elevernas anpassningar direkt efter tavlan.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  allaRiskLarm, amnetAvslutat, anonymisera, avslutaAnpassning, bokFromImport, importeraResultat, laggInBamForslag, laggTillAmne, laggTillAnpassning, laggTillElev, laggTillKlass,
  laggTillSkolar, laggTillTjanst, mobilDag, registreraPlanering, resetIdRaknare, riskElever, riskLarm, sparaBok, sparaStudioStod, terminensStart, tomStruktur, tystaRiskLarm, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';
import { RiskLarmBand } from '../src/RiskLarm';

const bok = (id: string, titel: string, antal: number) => bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id, titel, förlag: 'Liber', ämne: titel, årskurs: 8, kapitelMeta: { '1': { name: 'Kapitel 1', col: '#2f5aa8' } } },
  lektioner: { '1': Array.from({ length: antal }, (_, i) => ({ id: i + 1, type: 'regular', avsnitt: `1.${i + 1} Avsnitt`, del: 1, ett: '1–10' })) },
}));
const NAMN: Record<string, string> = { e1: 'Omar Ali', e2: 'Anna Berg', e3: 'Pia Provlund', e4: 'Ted Testsson', e5: 'Örjan Övnegård' };
const ID = Object.fromEntries(Object.entries(NAMN).map(([k, v]) => [v, k]));
const IDAG = '2026-12-02';

/**
 * 8B: Matematik (onsdagar, pågår), Kemi (torsdagar, två lektioner i augusti — avslutad) och Biologi (ingen bok — pågår).
 * Exit tickets (godkänt från 70 %):
 *  Omar   — Matematik 30, 30 och Biologi 20, 20: riskzon i två ämnen.
 *  Anna   — Matematik 30, 30, annars 100: riskzon i ett ämne, aldrig förut → ny i riskzonen.
 *  Pia    — Matematik 30, 30, och Kemi 20, 20 i september: Kemi är avslutad men visar att hon har legat i riskzonen förut.
 *  Ted    — Matematik 30, 30, sedan fyra gånger 100 (ur riskzonen), sedan 10: tillbaka i riskzonen — har varit där förut.
 *  Örjan  — 100 överallt.
 */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, bok('ma', 'Matematik', 40));
  s = sparaBok(s, bok('ke', 'Kemi', 2));
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma/NO' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  for (const [id, namn] of Object.entries(NAMN)) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 3, start: '08:25', slut: '09:15' }] });
  s = laggTillAmne(s, { id: 'keB', klassId: 'b', namn: 'Kemi', bokId: 'ke', schema: [{ dag: 4, start: '10:00', slut: '11:00' }] });
  s = laggTillAmne(s, { id: 'biB', klassId: 'b', namn: 'Biologi', schema: [{ dag: 5, start: '10:00', slut: '11:00' }] });
  s = registreraPlanering(s, { id: 'pm', amneId: 'maB', bokId: 'ma', skapad: '2026-08-01' });
  s = registreraPlanering(s, { id: 'pk', amneId: 'keB', bokId: 'ke', skapad: '2026-08-01' });
  const exit = (amneId: string, prov: string, datum: string, poang: Record<string, number>) => {
    s = importeraResultat(s, { klassId: 'b', amneId, kalla: 'socrative-exit', prov, datum, rader: Object.entries(poang).map(([namn, p]) => ({ namn, poang: p, maxPoang: 10 })) }).s;
  };
  const alla = (p: Record<string, number>) => ({ 'Omar Ali': 10, 'Anna Berg': 10, 'Pia Provlund': 10, 'Ted Testsson': 10, 'Örjan Övnegård': 10, ...p });
  exit('maB', 'M1', '2026-11-02', alla({ 'Omar Ali': 3, 'Anna Berg': 3, 'Pia Provlund': 3, 'Ted Testsson': 3 }));
  exit('maB', 'M2', '2026-11-03', alla({ 'Omar Ali': 3, 'Anna Berg': 3, 'Pia Provlund': 3, 'Ted Testsson': 3 }));
  ['2026-11-04', '2026-11-05', '2026-11-06', '2026-11-09'].forEach((d, i) => exit('maB', `T${i + 1}`, d, { 'Ted Testsson': 10 }));
  exit('maB', 'T5', '2026-11-10', { 'Ted Testsson': 1 });
  exit('biB', 'B1', '2026-11-12', alla({ 'Omar Ali': 2 }));
  exit('biB', 'B2', '2026-11-19', alla({ 'Omar Ali': 2 }));
  exit('keB', 'K1', '2026-09-10', alla({ 'Pia Provlund': 2 }));
  exit('keB', 'K2', '2026-09-17', alla({ 'Pia Provlund': 2 }));
  return laggInBamForslag(s, 'matematik');
}

describe('Del 294 · avslutade ämnen larmar inte', () => {
  it('ett ämne är avslutat när alla lektioner i planeringen är avklarade; ett ämne utan planering är aldrig avslutat', () => {
    const s = bygg();
    expect([amnetAvslutat(s, 'keB', IDAG), amnetAvslutat(s, 'maB', IDAG), amnetAvslutat(s, 'biB', IDAG)]).toEqual([true, false, false]);
    expect(amnetAvslutat(s, 'keB', '2026-08-20')).toBe(false);                 // före sista lektionen
  });

  it('Kemi är avslutad och larmar inte, fast Pia ligger i riskzonen där', () => {
    const s = bygg();
    expect(riskLarm(s, 'b', 'keB', IDAG).map((l) => l.namn)).toEqual(['Pia Provlund']);   // själva larmet finns …
    expect(allaRiskLarm(s, IDAG).some((l) => l.amneId === 'keB')).toBe(false);            // … men visas inte
  });
});

describe('Del 294 · varje elev en gång', () => {
  it('fyra elever i riskzonen — Omar en gång med två ämnen', () => {
    const s = bygg();
    expect(allaRiskLarm(s, IDAG)).toHaveLength(5);
    const elever = riskElever(s, IDAG);
    expect(elever.map((e) => [e.namn, e.amnen.map((a) => a.amnesNamn)])).toEqual([
      ['Anna Berg', ['Matematik']], ['Omar Ali', ['Biologi', 'Matematik']], ['Pia Provlund', ['Matematik']], ['Ted Testsson', ['Matematik']],
    ]);
  });

  it('”ny i riskzonen”: inte i andra ämnen nu och inte i riskzonen tidigare under terminen', () => {
    const ny = Object.fromEntries(riskElever(bygg(), IDAG).map((e) => [e.namn, e.ovanlig]));
    expect(ny).toEqual({ 'Anna Berg': true, 'Omar Ali': false, 'Pia Provlund': false, 'Ted Testsson': false });
  });

  it('riskzon förra terminen räknas inte — då är eleven ny i riskzonen den här terminen', () => {
    // Örjan låg i riskzonen i Biologi i maj och kom ur den i juni (vårterminen); nu hamnar han i riskzonen i Matematik
    let s = bygg();
    const exit = (amneId: string, prov: string, datum: string, p: number) => { s = importeraResultat(s, { klassId: 'b', amneId, kalla: 'socrative-exit', prov, datum, rader: [{ namn: 'Örjan Övnegård', poang: p, maxPoang: 10 }] }).s; };
    s = { ...s, resultat: s.resultat!.filter((r) => !(r.elevId === 'e5' && r.amneId === 'biB')) };
    exit('biB', 'V1', '2026-05-04', 1); exit('biB', 'V2', '2026-05-11', 1); exit('biB', 'V3', '2026-06-01', 10); exit('biB', 'V4', '2026-06-02', 10); exit('biB', 'V5', '2026-06-03', 10); exit('biB', 'V6', '2026-06-04', 10);
    s = { ...s, resultat: s.resultat!.filter((r) => !(r.elevId === 'e5' && r.amneId === 'maB')) };
    exit('maB', 'Ö1', '2026-11-20', 2); exit('maB', 'Ö2', '2026-11-27', 2);
    expect(terminensStart(IDAG)).toBe('2026-07-01');
    expect(terminensStart('2027-03-15')).toBe('2027-01-01');
    const orjan = riskElever(s, IDAG).find((e) => e.namn === 'Örjan Övnegård')!;
    expect([orjan.amnen.map((a) => a.amnesNamn), orjan.ovanlig]).toEqual([['Matematik'], true]);
  });

  it('tystade larm och elever vars alla larm är tystade räknas inte; anonymt läge ger samma lista utan namn', () => {
    let s = bygg();
    s = tystaRiskLarm(s, ID['Omar Ali'], 'maB', IDAG);
    s = tystaRiskLarm(s, ID['Anna Berg'], 'maB', IDAG);
    const e = riskElever(s, IDAG);
    expect(e.map((x) => [x.namn, x.amnen.map((a) => a.amnesNamn)])).toEqual([['Omar Ali', ['Biologi']], ['Pia Provlund', ['Matematik']], ['Ted Testsson', ['Matematik']]]);
    const anonym = riskElever(anonymisera(bygg()), IDAG);
    const verklig = riskElever(bygg(), IDAG);
    expect(anonym.map((x) => [x.amnen.length, x.ovanlig]).sort()).toEqual(verklig.map((x) => [x.amnen.length, x.ovanlig]).sort());
    expect(anonym.every((x) => /^Elev \d\d$/.test(x.namn))).toBe(true);
  });
});

describe('Del 294 · anpassningarna på lektionen', () => {
  it('passet bär anpassningarna som gäller den dagen i ämnet eller i alla ämnen, äldst först per elev', () => {
    let s = bygg();
    s = laggTillAnpassning(s, { elevId: ID['Anna Berg'], text: 'Sitter längst fram', datum: '2026-10-01' }).s;
    s = laggTillAnpassning(s, { elevId: ID['Anna Berg'], amneId: 'maB', text: 'Får uppgifterna upplästa', datum: '2026-11-20' }).s;
    s = laggTillAnpassning(s, { elevId: ID['Omar Ali'], amneId: 'biB', text: 'Bildstöd', datum: '2026-11-20' }).s;                     // annat ämne
    const avslutad = laggTillAnpassning(s, { elevId: ID['Pia Provlund'], amneId: 'maB', text: 'Kortare uppgifter', datum: '2026-10-01' }); s = avslutad.s;
    s = avslutaAnpassning(s, avslutad.id, '2026-11-30');                                                                                // avslutad
    s = laggTillAnpassning(s, { elevId: ID['Ted Testsson'], text: 'Hörselkåpor', datum: '2026-12-15' }).s;                               // inte än
    const p = mobilDag(s, 'la', IDAG).find((x) => x.amnesNamn === 'Matematik')!;
    expect(p.anpassningar.map((a) => [a.initialer, a.texter])).toEqual([['AB', ['Sitter längst fram', 'Får uppgifterna upplästa']]]);
    const fredag = mobilDag(s, 'la', '2026-12-04').find((x) => x.amnesNamn === 'Biologi')!;
    expect(fredag.anpassningar.map((a) => [a.namn, a.texter])).toEqual([['Anna Berg', ['Sitter längst fram']], ['Omar Ali', ['Bildstöd']]]);
  });
});

describe('Del 294 · i mobilen', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${IDAG}T06:30:00Z`));
  });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); });
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
  const visa = (s: Struktur, tid: string) => { act(() => { rot!.render(<Mobil s={s} onDator={() => {}} klocka={() => ({ datum: IDAG, tid })} />); }); };

  it('översikten: en rad som räknar elever, och som fälls ut med ett tryck till en elev per rad med ämnena', async () => {
    visa(bygg(), '07:30');
    const kort = q('[aria-label="Anpassning"]')!;
    const knapp = kort.querySelector('.mb-risk-vaxla') as HTMLElement;
    expect(knapp.textContent).toBe('Anpassning1 ny▸');                          // Del 305: bara rubriken och antalet nya
    expect(kort.querySelector('b')!.textContent).toBe('Anpassning');                // Del 303: rubriken är kortare
    expect(knapp.getAttribute('aria-expanded')).toBe('false');
    expect(kort.querySelector('.mb-initial')).toBeNull();                       // hopfälld: tar ingen plats
    await tryck(knapp);
    expect(knapp.getAttribute('aria-expanded')).toBe('true');
    const rader = [...kort.querySelectorAll('[aria-label="Elever i riskzonen"] > li')] as HTMLElement[];
    expect(rader.map((r) => [r.querySelector('.mb-initial')!.textContent, r.querySelector('.mb-risk-amnen > span:not(.mb-marke)')!.textContent])).toEqual([
      ['AB', 'Matematik'], ['OA', 'BiologiMatematik'], ['PP', 'Matematik'], ['TT', 'Matematik'],
    ]);
    expect(rader.map((r) => r.querySelector('.mb-ny')?.textContent ?? null)).toEqual(['ny i riskzonen', null, null, null]);
    expect(rader[0].classList.contains('ovanlig')).toBe(true);
    expect(kort.querySelector('.mb-risk-rulla')).not.toBeNull();                // en lång lista rullar i sin egen ruta
    await tryck(knapp);
    expect(kort.querySelector('.mb-initial')).toBeNull();
  });

  it('lektionslarmet: studion och anpassningarna kommer direkt efter tavlan', async () => {
    let s = bygg();
    s = sparaStudioStod(s, { amneId: 'maB', elevIds: [ID['Omar Ali'], ID['Pia Provlund']], dag: 3, start: '08:25', fran: '08:30', till: '09:00', anteckning: 'Speciallärare tar emot' }).s;
    s = laggTillAnpassning(s, { elevId: ID['Anna Berg'], amneId: 'maB', text: 'Får uppgifterna upplästa', datum: '2026-11-20' }).s;
    visa(s, '08:21');
    const larm = q('[role="dialog"][aria-label="Lektionen börjar snart"]')!;
    const delar = [...larm.querySelectorAll('section')].map((x) => x.getAttribute('aria-label'));
    // Del 300 · larmet går under lektionstid: anpassningarna och startstödet står under Support
    expect(delar.slice(0, 3)).toEqual(['Skriv på tavlan', 'Stöd i studion', 'Support']);
    expect(delar.indexOf('Support')).toBeLessThan(delar.indexOf('Grupperna') === -1 ? 99 : delar.indexOf('Grupperna'));
    expect(delar).not.toContain('Anpassningar');
    expect(delar).not.toContain('Extra startstöd');
    const studio = larm.querySelector('[aria-label="Stöd i studion"]')!;
    expect(studio.textContent).toContain('08:30–09:00');
    expect([...studio.querySelectorAll('.mb-initial')].map((b) => b.textContent)).toEqual(['OA', 'PP']);
    const support = larm.querySelector('[aria-label="Support"]')!;
    expect([...support.querySelectorAll('.mb-initial')].map((b) => b.firstChild!.textContent)).toContain('AB');
    expect(support.textContent).not.toContain('Anna');
    expect(support.textContent).not.toContain('Får uppgifterna upplästa');
  });

  it('utan anpassningar på passet finns inget tomt kort', () => {
    visa(bygg(), '08:21');
    expect(q('[role="dialog"]')).not.toBeNull();
    expect(q('[role="dialog"] [aria-label="Anpassningar"]')).toBeNull();
  });
});

describe('Del 294 · datorns larm räknar elever', () => {
  it('fem larm men fyra elever', () => {
    const div = document.createElement('div'); document.body.appendChild(div); const rot = createRoot(div);
    act(() => { rot.render(<RiskLarmBand larm={allaRiskLarm(bygg(), IDAG)} idag={IDAG} utfalld kor={() => {}} />); });
    expect(div.querySelector('.risklarm-huvud')!.textContent).toContain('4 elever behöver en anpassning');
    act(() => rot.unmount());
  });
});
