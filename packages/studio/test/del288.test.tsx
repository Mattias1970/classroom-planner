// @vitest-environment jsdom
/**
 * Del 288 · Anpassningar i elevkortet och riskzonslarm: en elev i riskzonen behöver en anpassning. Larmet går
 * att tysta, men går igen — med dagen då riskzonen först upptäcktes — om resultaten inte förbättras.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  RISKLARM_NYA_RESULTAT, allaRiskLarm, anonymisera, aterstallRiskLarm, avslutaAnpassning, bokFromImport, eleverIResultatgrupp, elevensAnpassningar, importeraResultat, laggInBamForslag,
  laggTillAmne, laggTillAnpassning, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, riskLarm, riskLarmText, riskPeriod, slaIhopElever,
  sparaBok, taBortAnpassning, tomStruktur, tystaRiskLarm, type Struktur,
} from '@planner/kernel';
import { AnpassningarPanel, RiskLarmBand } from '../src/RiskLarm';
import { Mobil } from '../src/mobil/Mobil';
import { lasStruktur, sparaStruktur } from '../src/store';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  // Del 294 · tjugo lektioner, så att ämnet pågår under hela testet (avslutade ämnen larmar inte)
  lektioner: { '3': Array.from({ length: 20 }, (_, i) => ({ id: i + 1, type: 'regular', avsnitt: `3.${i + 1} Avsnitt`, del: 1, ett: '1–10' })) },
}));
/**
 * 8B Matematik och Biologi. Exit tickets (godkänt från 70 %):
 * Omar Ali 30 % och 40 % (3/11, 10/11) — riskzon från första resultatet.
 * Anna Berg 90 % (3/11), sedan 20 % (10/11) — riskzon från 10/11.
 * Pia Provlund 90 % och 100 % — aldrig i riskzonen.
 */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  for (const [id, namn] of [['e1', 'Omar Ali'], ['e2', 'Anna Berg'], ['e3', 'Pia Provlund']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 3, start: '08:25', slut: '09:15' }] });
  s = laggTillAmne(s, { id: 'biB', klassId: 'b', namn: 'Biologi', schema: [{ dag: 4, start: '08:25', slut: '09:15' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  s = exit(s, 'E1', '2026-11-03', [3, 9, 9]);
  s = exit(s, 'E2', '2026-11-10', [4, 2, 10]);
  return laggInBamForslag(s, 'matematik');
}
/** En exit ticket för Omar, Anna och Pia (null = eleven var inte med). */
function exit(s: Struktur, prov: string, datum: string, p: Array<number | null>): Struktur {
  const namn = ['Omar Ali', 'Anna Berg', 'Pia Provlund'];
  return importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla: 'socrative-exit', prov, datum, rader: p.flatMap((x, i) => (x === null ? [] : [{ namn: namn[i], poang: x, maxPoang: 10 }])) }).s;
}
const IDAG = '2026-11-18';
const omar = (s: Struktur, idag = IDAG) => riskLarm(s, 'b', 'maB', idag).find((l) => l.elevId === 'e1')!;

describe('Del 288 · riskzonens historik', () => {
  it('”först upptäckt” är dagen för det första resultatet i den sammanhängande perioden i riskzonen', () => {
    const s = bygg();
    expect(eleverIResultatgrupp(s, 'b', 'riskzon', 'maB').sort()).toEqual(['e1', 'e2']);
    expect(riskPeriod(s, 'b', 'maB', 'e1')!.sedan).toBe('2026-11-03');
    expect(riskPeriod(s, 'b', 'maB', 'e2')!.sedan).toBe('2026-11-10');          // 90 % den 3/11 var inte riskzon
    expect(riskPeriod(s, 'b', 'maB', 'e3')).toBeNull();
    expect(riskPeriod(s, 'b', 'biB', 'e1')).toBeNull();                         // inga resultat i biologi
  });

  it('nuläget är alltid detsamma som i Trendkluster', () => {
    let s = bygg();
    s = exit(s, 'E3', '2026-11-17', [10, 10, 2]); s = exit(s, 'E4', '2026-11-24', [10, 10, 1]);
    const iRisk = eleverIResultatgrupp(s, 'b', 'riskzon', 'maB').sort();
    expect(['e1', 'e2', 'e3'].filter((id) => riskPeriod(s, 'b', 'maB', id) !== null)).toEqual(iRisk);
  });
});

describe('Del 288 · larmet', () => {
  it('en elev i riskzonen utan anpassning larmar: en anpassning behövs', () => {
    const s = bygg();
    const larm = riskLarm(s, 'b', 'maB', IDAG);
    expect(larm.map((l) => [l.namn, l.lage, l.sedan, l.snitt, l.antal])).toEqual([['Omar Ali', 'ny', '2026-11-03', 35, 2], ['Anna Berg', 'ny', '2026-11-10', 55, 2]]);
    expect(riskLarmText(larm[0])).toBe('Riskzon i Matematik · först upptäckt 3/11 · snitt 35 % på 2 resultat. En anpassning behövs.');
    expect(riskLarm(s, 'b', 'biB', IDAG)).toEqual([]);
    expect(allaRiskLarm(s, IDAG).map((l) => `${l.klassNamn} ${l.amnesNamn} ${l.namn}`)).toEqual(['8B Matematik Anna Berg', '8B Matematik Omar Ali']);
  });

  it('tystat larm är tyst tills det har kommit två nya resultat — och går igen om snittet inte är högre', () => {
    expect(RISKLARM_NYA_RESULTAT).toBe(2);
    let s = tystaRiskLarm(bygg(), 'e1', 'maB', IDAG);
    expect(omar(s).lage).toBe('tystad');
    expect(omar(s).tystad).toEqual({ datum: IDAG, orsak: 'tystad', snitt: 35 });
    expect(riskLarmText(omar(s))).toBe('Riskzon i Matematik · först upptäckt 3/11 · snitt 35 % på 2 resultat · larmet tystat 18/11 · 0 av 2 nya resultat sedan dess.');
    s = exit(s, 'E3', '2026-11-24', [2, null, 10]);
    expect(omar(s, '2026-11-25').lage).toBe('tystad');                          // ett nytt resultat räcker inte
    s = exit(s, 'E4', '2026-12-01', [3, null, 10]);
    const l = omar(s, '2026-12-02');
    expect(l.lage).toBe('igen');
    expect(l.nya).toEqual({ antal: 2, snitt: 25 });
    expect(l.sedan).toBe('2026-11-03');                                         // påminnelsen om när det först upptäcktes
    expect(riskLarmText(l)).toBe('Fortfarande i riskzonen i Matematik. Först upptäckt 3/11 · larmet tystat 18/11 · 2 nya resultat sedan dess med snitt 25 % (35 % när larmet tystades). En anpassning behövs.');
    // larmen som går igen står först
    expect(riskLarm(s, 'b', 'maB', '2026-12-02').map((x) => [x.namn, x.lage])).toEqual([['Omar Ali', 'igen'], ['Anna Berg', 'ny']]);
  });

  it('förbättras eleven är larmet fortsatt tyst, och lämnar eleven riskzonen finns inget larm', () => {
    let s = tystaRiskLarm(bygg(), 'e1', 'maB', IDAG);
    s = exit(s, 'E3', '2026-11-24', [5, null, 10]); s = exit(s, 'E4', '2026-12-01', [6, null, 10]);
    const l = omar(s, '2026-12-02');
    expect([l.lage, l.nya.snitt, l.snitt]).toEqual(['tystad', 55, 45]);         // snittet på de nya är högre än 35 %
    expect(riskLarmText(l)).toContain('2 nya resultat sedan dess med snitt 55 % (35 % när larmet tystades)');
    s = exit(s, 'E5', '2026-12-08', [10, null, 10]); s = exit(s, 'E6', '2026-12-09', [10, null, 10]); s = exit(s, 'E7', '2026-12-10', [10, null, 10]); s = exit(s, 'E8', '2026-12-11', [10, null, 10]);
    expect(eleverIResultatgrupp(s, 'b', 'riskzon', 'maB')).not.toContain('e1');
    expect(riskLarm(s, 'b', 'maB', '2026-12-12').some((x) => x.elevId === 'e1')).toBe(false);
  });

  it('tystas larmet igen börjar räkningen om, och en tystnad från en tidigare period gäller inte', () => {
    let s = tystaRiskLarm(bygg(), 'e1', 'maB', IDAG);
    s = exit(s, 'E3', '2026-11-24', [2, null, 10]); s = exit(s, 'E4', '2026-12-01', [3, null, 10]);
    s = tystaRiskLarm(s, 'e1', 'maB', '2026-12-02');
    expect(s.riskTystnader).toEqual([{ elevId: 'e1', amneId: 'maB', datum: '2026-12-02' }]);
    expect([omar(s, '2026-12-02').lage, omar(s, '2026-12-02').tystad!.snitt]).toEqual(['tystad', 30]);
    expect(omar(aterstallRiskLarm(s, 'e1', 'maB'), '2026-12-02').lage).toBe('ny');
    // Anna hamnade i riskzonen 10/11 — en tystnad från 5/11 hör till tiden före
    const anna = (x: Struktur) => riskLarm(x, 'b', 'maB', IDAG).find((l) => l.elevId === 'e2')!;
    expect(anna(tystaRiskLarm(bygg(), 'e2', 'maB', '2026-11-05')).lage).toBe('ny');
    expect(anna(tystaRiskLarm(bygg(), 'e2', 'maB', '2026-11-12')).lage).toBe('tystad');
    expect(() => tystaRiskLarm(bygg(), 'finns-inte', 'maB', IDAG)).toThrow('Eleven finns inte.');
  });
});

describe('Del 288 · anpassningar', () => {
  it('läggs in för ett ämne eller alla ämnen, går att avsluta och ta bort, och fel förklaras', () => {
    let s = bygg();
    const a = laggTillAnpassning(s, { elevId: 'e1', amneId: 'maB', text: '  Får uppgifterna   upplästa ', datum: IDAG }); s = a.s;
    const b = laggTillAnpassning(s, { elevId: 'e1', text: 'Sitter längst fram', datum: '2026-11-19' }); s = b.s;
    expect(elevensAnpassningar(s, 'e1').map((x) => [x.text, x.amneId ?? null, x.datum])).toEqual([['Sitter längst fram', null, '2026-11-19'], ['Får uppgifterna upplästa', 'maB', IDAG]]);
    expect(elevensAnpassningar(s, 'e1', 'biB').map((x) => x.text)).toEqual(['Sitter längst fram']);   // bara den som gäller alla ämnen
    s = avslutaAnpassning(s, a.id, '2026-12-01');
    expect(s.anpassningar!.find((x) => x.id === a.id)!.avslutad).toBe('2026-12-01');
    expect(avslutaAnpassning(s, a.id, undefined).anpassningar!.find((x) => x.id === a.id)!.avslutad).toBeUndefined();
    expect(taBortAnpassning(s, b.id).anpassningar!.map((x) => x.id)).toEqual([a.id]);
    expect(() => laggTillAnpassning(s, { elevId: 'e1', text: '   ', datum: IDAG })).toThrow('Skriv vad anpassningen är.');
    expect(() => laggTillAnpassning(s, { elevId: 'x', text: 'a', datum: IDAG })).toThrow('Eleven finns inte.');
    expect(() => laggTillAnpassning(s, { elevId: 'e1', text: 'a', datum: '18/11' })).toThrow('Ange datum som ÅÅÅÅ-MM-DD.');
    expect(() => avslutaAnpassning(s, b.id, '2026-11-01')).toThrow('Anpassningen kan inte avslutas före dagen den lades in.');
  });

  it('en inlagd anpassning tystar larmet — och larmet går igen om resultaten inte förbättras: anpassningen behöver följas upp', () => {
    let s = laggTillAnpassning(bygg(), { elevId: 'e1', amneId: 'maB', text: 'Får uppgifterna upplästa', datum: IDAG }).s;
    expect([omar(s).lage, omar(s).tystad]).toEqual(['tystad', { datum: IDAG, orsak: 'anpassning', snitt: 35 }]);
    expect(omar(s).anpassningar.map((a) => a.text)).toEqual(['Får uppgifterna upplästa']);
    s = exit(s, 'E3', '2026-11-24', [2, null, 10]); s = exit(s, 'E4', '2026-12-01', [3, null, 10]);
    const l = omar(s, '2026-12-02');
    expect(l.lage).toBe('igen');
    expect(riskLarmText(l)).toBe('Fortfarande i riskzonen i Matematik. Först upptäckt 3/11 · anpassning inlagd 18/11 · 2 nya resultat sedan dess med snitt 25 % (35 % före anpassningen). Anpassningen behöver följas upp.');
    // en avslutad anpassning tystar inte längre, och en anpassning i ett annat ämne tystar inte matematiken
    expect(omar(avslutaAnpassning(s, s.anpassningar![0].id, '2026-11-20'), '2026-12-02').lage).toBe('ny');
    expect(omar(laggTillAnpassning(bygg(), { elevId: 'e1', amneId: 'biB', text: 'Bildstöd', datum: IDAG }).s).lage).toBe('ny');
    expect(omar(laggTillAnpassning(bygg(), { elevId: 'e1', text: 'Sitter längst fram', datum: IDAG }).s).lage).toBe('tystad');   // alla ämnen
  });

  it('anpassningar och tystade larm följer med när två elever slås ihop, och anonymt läge byter namnen i texten', () => {
    let s = laggTillElev(bygg(), { id: 'e9', klassId: 'b', namn: 'Omar B Ali', grupp: 'A' });
    s = laggTillAnpassning(s, { elevId: 'e9', text: 'Omar får börja med tre uppgifter', datum: IDAG }).s;
    s = tystaRiskLarm(s, 'e9', 'maB', IDAG);
    const ihop = slaIhopElever(s, 'e9', 'e1').s;
    expect(ihop.anpassningar!.map((a) => a.elevId)).toEqual(['e1']);
    expect(ihop.riskTystnader).toEqual([{ elevId: 'e1', amneId: 'maB', datum: IDAG }]);
    const anonym = anonymisera(s);
    expect(anonym.anpassningar![0].text).not.toContain('Omar');
    expect(anonym.anpassningar![0].text).toMatch(/^Elev \d\d får börja med tre uppgifter$/);
    expect(riskLarm(anonym, 'b', 'maB', IDAG).every((l) => /^Elev \d\d$/.test(l.namn))).toBe(true);
  });
});

describe('Del 288 · i appen', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${IDAG}T09:00:00Z`));
  });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); });
  const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const alla = (sel: string) => [...div.querySelectorAll(sel)] as HTMLElement[];
  const skriv = async (el: Element | null, v: string) => {
    await act(async () => {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v);
      el!.dispatchEvent(new Event('input', { bubbles: true })); el!.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };

  it('larmet överst: två elever behöver en anpassning; tysta en, och den hamnar bland de tystade och går att slå på igen', async () => {
    sparaStruktur(bygg());
    const medd: string[] = []; const oppnade: string[] = [];
    const rita = () => act(() => { rot!.render(<RiskLarmBand larm={allaRiskLarm(lasStruktur(), IDAG)} idag={IDAG} utfalld onOppna={(l) => oppnade.push(l.elevId)} kor={(fn, m) => { sparaStruktur(fn()); medd.push(m); rita(); }} />); });
    rita();
    const band = q('[aria-label="Riskzonslarm"]')!;
    expect(band.getAttribute('role')).toBe('alert');
    expect(band.querySelector('.risklarm-huvud')!.textContent).toContain('2 elever behöver en anpassning');
    expect(alla('[aria-label="Elever som larmar"] li').map((li) => li.querySelector('.risklarm-text')!.textContent)).toEqual([
      'Anna Berg 8B ·  Riskzon i Matematik · först upptäckt 10/11 · snitt 55 % på 2 resultat. En anpassning behövs.',
      'Omar Ali 8B ·  Riskzon i Matematik · först upptäckt 3/11 · snitt 35 % på 2 resultat. En anpassning behövs.',
    ]);
    await tryck(q('button[aria-label="Öppna elevkortet för Omar Ali"]'));
    expect(oppnade).toEqual(['e1']);
    expect(q('button[aria-label="Tysta larmet för Omar Ali i Matematik"]')!.title).toContain('Det går igen om eleven fortfarande ligger i riskzonen efter 2 nya resultat');
    await tryck(q('button[aria-label="Tysta larmet för Omar Ali i Matematik"]'));
    expect(medd).toEqual(['Larmet för Omar Ali i Matematik är tystat. Det går igen om resultaten inte förbättras.']);
    expect(lasStruktur().riskTystnader).toEqual([{ elevId: 'e1', amneId: 'maB', datum: IDAG }]);
    expect(band.querySelector('.risklarm-huvud')!.textContent).toContain('1 elev behöver en anpassning');
    expect(band.querySelector('.risklarm-huvud')!.textContent).toContain('1 tystat');
    expect(alla('[aria-label="Elever som larmar"] li')).toHaveLength(1);
    await tryck([...div.querySelectorAll('button')].find((b) => b.textContent?.includes('Tystade larm (1)')));
    expect(q('[aria-label="Tystade larm"] li')!.textContent).toContain('larmet tystat 18/11 · 0 av 2 nya resultat sedan dess.');
    await tryck(q('button[aria-label="Slå på larmet för Omar Ali i Matematik"]'));
    expect(lasStruktur().riskTystnader).toEqual([]);
    expect(alla('[aria-label="Elever som larmar"] li')).toHaveLength(2);
  });

  it('ett larm som går igen står först, är märkt och säger när problemet först upptäcktes', async () => {
    let s = tystaRiskLarm(bygg(), 'e1', 'maB', IDAG);
    s = exit(s, 'E3', '2026-11-24', [2, null, 10]); s = exit(s, 'E4', '2026-12-01', [3, null, 10]);
    act(() => { rot!.render(<RiskLarmBand larm={allaRiskLarm(s, '2026-12-02')} idag="2026-12-02" utfalld kor={() => {}} />); });
    expect(q('.risklarm-huvud')!.textContent).toContain('1 elev utan förbättring — larmet går igen');
    const forst = q('[aria-label="Elever som larmar"] li')!;
    expect(forst.classList.contains('igen')).toBe(true);
    expect(forst.querySelector('.risklarm-marke')!.textContent).toBe('går igen');
    expect(forst.textContent).toContain('Omar Ali');
    expect(forst.textContent).toContain('Först upptäckt 3/11 · larmet tystat 18/11 · 2 nya resultat sedan dess med snitt 25 % (35 % när larmet tystades)');
  });

  it('utan elever i riskzonen visas inget larm; med bara tystade larm är raden lugn', () => {
    act(() => { rot!.render(<RiskLarmBand larm={[]} kor={() => {}} />); });
    expect(q('[aria-label="Riskzonslarm"]')).toBeNull();
    const s = tystaRiskLarm(tystaRiskLarm(bygg(), 'e1', 'maB', IDAG), 'e2', 'maB', IDAG);
    act(() => { rot!.render(<RiskLarmBand larm={allaRiskLarm(s, IDAG)} idag={IDAG} kor={() => {}} />); });
    expect(q('[aria-label="Riskzonslarm"]')!.getAttribute('role')).toBeNull();
    expect(q('[aria-label="Riskzonslarm"]')!.classList.contains('lugn')).toBe(true);
    expect(q('.risklarm-huvud')!.textContent).toContain('2 tystade');
  });

  it('elevkortet: elevens larm visas, en anpassning läggs in och tystar larmet, och den går att avsluta och ta bort', async () => {
    sparaStruktur(bygg());
    const medd: string[] = [];
    const rita = () => act(() => { rot!.render(<AnpassningarPanel s={lasStruktur()} elevId="e1" amneId="maB" idag={IDAG} kor={(fn, m) => { sparaStruktur(fn()); medd.push(m); rita(); }} />); });
    rita();
    const panel = q('[aria-label="Anpassningar"]')!;
    expect(panel.textContent).toContain('Inga anpassningar är inlagda.');
    expect(q('[aria-label="Elevens riskzonslarm"]')!.textContent).toContain('Riskzon i Matematik · först upptäckt 3/11 · snitt 35 % på 2 resultat. En anpassning behövs.');
    expect([...q('[aria-label="Anpassningen gäller"]')!.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['Alla ämnen', 'Biologi', 'Matematik']);
    expect((q('[aria-label="Anpassningen gäller"]') as HTMLSelectElement).value).toBe('maB');
    const lagg = [...div.querySelectorAll('button')].find((b) => b.textContent?.includes('Lägg till anpassning')) as HTMLButtonElement;
    expect(lagg.disabled).toBe(true);
    await skriv(q('[aria-label="Ny anpassning"]'), 'Får uppgifterna upplästa');
    await tryck([...div.querySelectorAll('button')].find((b) => b.textContent?.includes('Lägg till anpassning')));
    expect(medd).toEqual(['Anpassning inlagd för Omar Ali i Matematik.']);
    expect(lasStruktur().anpassningar!.map((a) => [a.elevId, a.amneId, a.text, a.datum])).toEqual([['e1', 'maB', 'Får uppgifterna upplästa', IDAG]]);
    expect(q('[aria-label="Inlagda anpassningar"] li')!.textContent).toContain('18/11 · Matematik · Får uppgifterna upplästa');
    expect((q('[aria-label="Ny anpassning"]') as HTMLTextAreaElement).value).toBe('');
    // larmet är tystat av anpassningen
    expect(q('[aria-label="Elevens riskzonslarm"] li')!.classList.contains('tystad')).toBe(true);
    expect(q('[aria-label="Elevens riskzonslarm"]')!.textContent).toContain('anpassning inlagd 18/11 · 0 av 2 nya resultat sedan dess.');
    await tryck(q('button[aria-label="Avsluta anpassningen Får uppgifterna upplästa"]'));
    expect(lasStruktur().anpassningar![0].avslutad).toBe(IDAG);
    expect(q('[aria-label="Inlagda anpassningar"] li')!.classList.contains('avslutad')).toBe(true);
    expect(q('[aria-label="Elevens riskzonslarm"] li')!.classList.contains('ny')).toBe(true);      // larmet gäller igen
    await tryck(q('button[aria-label="Ta bort anpassningen Får uppgifterna upplästa"]'));
    expect(lasStruktur().anpassningar).toEqual([]);
  });

  it('mobilens översikt visar larmen med initialer när listan fälls ut — tystade larm visas inte', async () => {
    const s = tystaRiskLarm(bygg(), 'e2', 'maB', IDAG);
    act(() => { rot!.render(<Mobil s={s} onDator={() => {}} klocka={() => ({ datum: IDAG, tid: '07:30' })} />); });
    const kort = q('[aria-label="Anpassning"]')!;
    expect(kort.textContent).not.toContain('i riskzonen');                       // Del 305: bara Anpassning (och antalet nya)
    await tryck(kort.querySelector('.mb-risk-vaxla'));
    expect(kort.textContent).toContain('8B');
    expect(kort.textContent).toContain('Matematik');
    expect([...kort.querySelectorAll('.mb-initial')].map((b) => b.textContent)).toEqual(['OA']);
    expect(kort.textContent).not.toContain('Omar');
    act(() => { rot!.render(<Mobil s={tystaRiskLarm(s, 'e1', 'maB', IDAG)} onDator={() => {}} klocka={() => ({ datum: IDAG, tid: '07:30' })} />); });
    expect(q('[aria-label="Anpassning"]')).toBeNull();
  });
});
