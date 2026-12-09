// @vitest-environment jsdom
/**
 * Del 273 · Planeringsgrupper: fliken 👥 Grupper (ny grupp ur resultatgrupperna, elever per ämne, gruppens BAM och
 * arbete per lektion), gruppen på lektionssidan, knappen i Trendkluster och grupperna när ett kapitel används i
 * en annan klass.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  amnesPlanFor, bamMallarFor, bokFromImport, hamtaGruppLektion, importeraResultat, klassensGrupper, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst,
  registreraPlanering, resetIdRaknare, sattGruppLektion, sparaBok, sparaGrupp, tomStruktur, type Struktur,
} from '@planner/kernel';
import { App } from '../src/App';
import { PlaneringsGrupper } from '../src/PlaneringsGrupper';
import { KapitelTillKlasser } from '../src/KapitelTillKlasser';
import { lasStruktur, sparaStruktur } from '../src/store';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [
    { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
    { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12', två: '13–24', tre: '25–30' },
    { id: 3, type: 'regular', avsnitt: '3.3 Volym', del: 1, ett: '1–9', två: '10–18', tre: '19–24' },
  ] },
}));
/**
 * 8B: Anna (stigande), Omar (riskzon), Pia (stabil), Ted (utan resultat). Matematik mån 10:50–12:00 och ons 08:25–09:15
 * från mån 30/11: 3.1 (30/11), 3.2 (2/12), 3.3 (7/12). 8A har matematik tis och tor.
 */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'MaNO' });
  s = laggTillKlass(laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' }), { id: 'a', tjanstId: 'tj', namn: '8A' });
  for (const [id, namn] of [['e1', 'Anna Berg'], ['e2', 'Omar Ali'], ['e3', 'Pia Provlund'], ['e4', 'Ted Testsson']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillElev(s, { id: 'x1', klassId: 'a', namn: 'Örjan Övnegård', grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  s = laggTillAmne(s, { id: 'biB', klassId: 'b', namn: 'Biologi', schema: [{ dag: 2, start: '10:00', slut: '11:00' }] });
  s = laggTillAmne(s, { id: 'maA', klassId: 'a', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 2, start: '08:25', slut: '09:15' }, { dag: 4, start: '08:25', slut: '09:15' }] });
  for (const id of ['maB', 'maA']) s = registreraPlanering(s, { id: `p-${id}`, amneId: id, bokId: 'ma', skapad: '2026-11-01' });
  const imp = (kalla: 'socrative-laxforhor' | 'socrative-exit', prov: string, datum: string, p: number[]) => {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla, prov, datum, rader: [
      { namn: 'Anna Berg', poang: p[0], maxPoang: 10 }, { namn: 'Omar Ali', poang: p[1], maxPoang: 10 }, { namn: 'Pia Provlund', poang: p[2], maxPoang: 10 }] }).s;
  };
  imp('socrative-exit', 'E1', '2026-11-30', [6, 3, 9]);
  imp('socrative-laxforhor', 'L1', '2026-12-02', [7, 4, 10]);
  imp('socrative-exit', 'E2', '2026-12-02', [8, 4, 10]);
  imp('socrative-laxforhor', 'L2', '2026-12-07', [9, 5, 10]);
  imp('socrative-exit', 'E3', '2026-12-07', [10, 2, 10]);
  return laggInBamForslag(s, 'matematik');
}
const IDAG = '2026-12-01';          // tisdag: 3.1 har varit, 3.2 är i morgon
const mall = (s: Struktur, namn: string) => bamMallarFor(s, 'matematik').find((m) => m.namn === namn)!.id;
const nyckel = (s: Struktur, i: number) => amnesPlanFor(s, 'maB', IDAG, false)!.a[i].nyckel!;

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
beforeEach(() => { localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div); Element.prototype.scrollIntoView = () => {}; });
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); vi.restoreAllMocks(); });

const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
const skriv = async (el: Element | null, v: string) => { await act(async () => { setter.call(el, v); el!.dispatchEvent(new Event('input', { bubbles: true })); }); };
const skrivOchLamna = async (el: Element | null, v: string) => { await act(async () => { (el as HTMLElement).focus(); setter.call(el, v); el!.dispatchEvent(new Event('input', { bubbles: true })); }); await act(async () => { (el as HTMLElement).blur(); }); };
const valj = async (el: Element | null, v: string) => { await act(async () => { (el as HTMLSelectElement).value = v; el!.dispatchEvent(new Event('change', { bubbles: true })); }); };
const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const knapp = (txt: string, i = div as Element) => [...i.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement;
const q = (sel: string) => div.querySelector(sel);
const chips = (grupp: string) => [...q(`[aria-label="Elever i ${grupp}"]`)!.querySelectorAll('li')].map((li) => li.textContent!.replace(/[✕↩]$/, '').trim());

function montera(start: Struktur, rita: (s: Struktur, kor: (fn: () => Struktur, m: string) => void) => React.ReactElement): { s: () => Struktur; medd: string[] } {
  let s = start; const medd: string[] = [];
  sparaStruktur(s);
  const kor = (fn: () => Struktur, m: string) => { s = fn(); sparaStruktur(s); medd.push(m); rendera(); };
  const rendera = () => act(() => rot!.render(rita(s, kor)));
  rendera();
  return { s: () => s, medd };
}
const fliken = (start: Struktur, amneId = 'maB') => montera(start, (s, kor) => <PlaneringsGrupper s={s} amneId={amneId} idag={IDAG} kor={kor} bok={amneId === 'biB' ? undefined : MA} />);

describe('Del 273 · fliken 👥 Grupper', () => {
  it('ny grupp: eleverna står med sin resultatgrupp, och Riskzon väljs med en knapp', async () => {
    const { s, medd } = fliken(bygg());
    expect(q('.planeringsgrupper')!.textContent).toContain('Klassen har inga grupper än.');
    await tryck(knapp('Ny grupp'));
    expect((q('[aria-label="Gruppens namn"]') as HTMLInputElement).value).toBe('Grupp 1');
    expect([...q('[aria-label="Elever att välja till gruppen"]')!.querySelectorAll('li')].map((li) => li.textContent!.trim())).toEqual([
      // Del 321 · varje elev står med sin färggrupp (alla är Blå om inget annat gäller)
      'Anna Berg Blå Stigande', 'Omar Ali Blå Riskzon', 'Pia Provlund Blå Stabil', 'Ted Testsson Blå utan resultat',
    ]);
    expect([...q('[aria-label="Välj ur resultatgrupperna"]')!.querySelectorAll('button')].map((b) => `${b.textContent}${b.disabled ? ' (av)' : ''}`)).toEqual([
      'Riskzon (1)', 'Ojämn utveckling (0) (av)', 'Stabil (1)', 'Stigande (1)', 'Utmärkt (0) (av)', 'Rensa (av)',
    ]);
    await tryck(knapp('Riskzon (1)'));
    await tryck(q('[aria-label="Elev Ted Testsson"]'));
    expect(q('[aria-label="Resultatgrupper bland de valda"]')!.textContent).toBe('2 elever valda — resultatgrupper: Riskzon 1 · utan resultat 1');
    await tryck(knapp('Spara gruppen'));
    expect(klassensGrupper(s(), 'b')).toMatchObject([{ namn: 'Grupp 1', elevIds: ['e2', 'e4'] }]);
    expect(medd.at(-1)).toContain('Gruppen ”Grupp 1” i 8B är sparad med 2 elever.');
    // Gruppens kort: eleverna med resultatgrupp, och vilka resultatgrupper som finns i gruppen
    expect(chips('Grupp 1')).toEqual(['Omar Ali Grön (Blå) Riskzon', 'Ted Testsson Grön (Blå) utan resultat']);   // Del 321 · temporärt gröna
    expect(q('[aria-label="Resultatgrupper i Grupp 1"]')!.textContent).toBe('Resultatgrupper i gruppen: Riskzon 1 · utan resultat 1');
    expect(q('[aria-label="Gruppen Grupp 1"]')!.textContent).toContain('2 elever i Matematik');
  });

  it('ett namn som redan finns och en grupp utan elever avvisas', async () => {
    fliken(sparaGrupp(bygg(), { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2'] }).s);
    await tryck(knapp('Ny grupp'));
    await tryck(knapp('Spara gruppen'));
    expect(q('.grupp-red [role="alert"]')!.textContent).toBe('✗ Välj minst en elev till gruppen.');
    await skriv(q('[aria-label="Gruppens namn"]'), 'Grupp 1');
    await tryck(q('[aria-label="Elev Anna Berg"]'));
    await tryck(knapp('Spara gruppen'));
    expect(q('.grupp-red [role="alert"]')!.textContent).toBe('✗ Klassen har redan en grupp som heter ”Grupp 1”.');
  });

  it('i ett ämne läggs elever till och tas bort — de andra ämnena ändras inte', async () => {
    const start = sparaGrupp(bygg(), { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2', 'e4'] }).s;
    const { s, medd } = fliken(start, 'biB');
    await tryck(q('[aria-label="Ta bort Ted Testsson ur Grupp 1 i Biologi"]'));
    await valj(q('[aria-label="Lägg till elev i Grupp 1 bara i Biologi"]'), 'e3');
    expect(medd.slice(-2)).toEqual(['Ted Testsson är inte med i Grupp 1 i Biologi.', 'Pia Provlund är med i Grupp 1 i Biologi.']);
    // Biologin har inga resultat: alla står utan resultatgrupp där
    // Del 321 · i en grön grupp står eleverna som temporärt gröna: Grön (Blå)
    expect(chips('Grupp 1')).toEqual(['Omar Ali Grön (Blå) utan resultat', 'Pia Provlund Grön (Blå) utan resultatbara i Biologi', 'Ted Testsson inte i Biologi']);
    expect(q('[aria-label="Gruppen Grupp 1"]')!.textContent).toContain('2 elever i Biologi · 2 elever i gruppen i övrigt');
    expect(klassensGrupper(s(), 'b')[0]).toMatchObject({ elevIds: ['e2', 'e4'], perAmne: { biB: { med: ['e3'], utan: ['e4'] } } });
    // Ted läggs tillbaka
    await tryck(q('[aria-label="Lägg tillbaka Ted Testsson i Grupp 1 i Biologi"]'));
    expect(klassensGrupper(s(), 'b')[0].perAmne).toEqual({ biB: { med: ['e3'], utan: [] } });
  });

  it('gruppens BAM-mall per lektionstyp — med fråga innan lektioner som har varit ändras', async () => {
    const start = sparaGrupp(bygg(), { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2'] }).s;
    const { s, medd } = fliken(start);
    expect([...q('[aria-label="BAM-mall för Grupp 1: teorilektioner"]')!.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['som klassen', 'Matematik – teorilektion', 'Matematik – räknelektion']);
    expect(q('[aria-label="BAM-mall för Grupp 1: diagnoser"]')).not.toBeNull();
    // Från idag: inget som har varit berörs — ingen fråga
    const fraga = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await valj(q('[aria-label="BAM-mall för Grupp 1: teorilektioner"]'), mall(s(), 'Matematik – räknelektion'));
    expect(fraga).not.toHaveBeenCalled();
    expect(klassensGrupper(s(), 'b')[0].bamVal).toEqual([{ amneId: 'maB', typ: 'teori', mallId: mall(s(), 'Matematik – räknelektion'), fran: IDAG }]);
    expect(medd.at(-1)).toBe(`Grupp 1 följer ”Matematik – räknelektion” på teorilektioner i Matematik från ${IDAG}.`);
    // Från läsårets start: lektionen 30/11 har varit — läraren får frågan, och ett nej ändrar ingenting
    await skriv(q('[aria-label="Gruppens mall gäller från (Grupp 1)"]'), '2026-11-30');
    await valj(q('[aria-label="BAM-mall för Grupp 1: teorilektioner"]'), mall(s(), 'Matematik – teorilektion'));
    expect(fraga.mock.calls[0][0]).toContain('1 lektion som har varit visas då med en annan BAM för Grupp 1.');
    expect(klassensGrupper(s(), 'b')[0].bamVal![0].mallId).toBe(mall(s(), 'Matematik – räknelektion'));
    // Tillbaka till klassens BAM
    await skriv(q('[aria-label="Gruppens mall gäller från (Grupp 1)"]'), IDAG);
    await valj(q('[aria-label="BAM-mall för Grupp 1: teorilektioner"]'), '');
    expect(klassensGrupper(s(), 'b')[0].bamVal).toBeUndefined();
    expect(medd.at(-1)).toBe('Grupp 1 följer klassens BAM på teorilektioner i Matematik.');
  });

  it('gruppens lektioner: E-nivån som förslag, eget arbete sparas, klassens innehåll står som extra, och egna delar', async () => {
    const start = sparaGrupp(bygg(), { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2'] }).s;
    const { s, medd } = fliken(start);
    await tryck(knapp('Lektioner, planering och provlapp'));
    const rader = () => [...q('.grupp-tabell tbody')!.querySelectorAll('tr')];
    expect(rader().map((r) => r.querySelector('td b')!.textContent)).toEqual(['3.1 Omkrets och area', '3.2 Cirkelns area', '3.3 Volym']);
    expect(rader()[1].querySelectorAll('td')[1].textContent).toBe('ETT 1–12 · TVÅ 13–24 · TRE 25–30');
    const falt = () => q('[aria-label="Arbete för Grupp 1: 3.2 Cirkelns area (ons 2/12)"]') as HTMLInputElement;
    expect(falt().placeholder).toBe('ETT 1–12 (E-nivå)');
    expect(rader()[1].querySelector('.grupp-extra')!.textContent).toBe('Extra (klassens): TVÅ 13–24 · TRE 25–30');
    await skrivOchLamna(falt(), 'Uppgift 1–6 med stödmall');
    expect(hamtaGruppLektion(s(), klassensGrupper(s(), 'b')[0].id, 'maB', nyckel(s(), 1))).toMatchObject({ arbete: 'Uppgift 1–6 med stödmall' });
    expect(medd.at(-1)).toBe('Arbetet för Grupp 1 på 3.2 Cirkelns area (ons 2/12) är sparat.');
    expect(rader()[1].querySelector('.grupp-extra')!.textContent).toBe('Extra (klassens): ETT 1–12 · TVÅ 13–24 · TRE 25–30');
    // Egna delar på lektionen
    expect(q('[aria-label="BAM för Grupp 1: 3.2 Cirkelns area (ons 2/12)"]')!.textContent).toBe('som klassen');
    await tryck(q('[aria-label="Ändra BAM för Grupp 1: 3.2 Cirkelns area (ons 2/12)"]'));
    await tryck(knapp('Ändra BAM', rader()[1]));
    await valj(rader()[1].querySelector('[aria-label="Ladda BAM-mall"]'), mall(s(), 'Matematik – räknelektion'));
    await tryck(knapp('Spara BAM', rader()[1]));
    expect(hamtaGruppLektion(s(), klassensGrupper(s(), 'b')[0].id, 'maB', nyckel(s(), 1))!.bam!.map((d) => d.namn)).toEqual(['Läxförhör', 'Kort repetition', 'Arbete', 'Exit ticket']);
    expect(q('[aria-label="BAM för Grupp 1: 3.2 Cirkelns area (ons 2/12)"]')!.textContent).toBe('egna delar');
    // Tomt fält: tillbaka till E-nivåns uppgifter
    await skrivOchLamna(falt(), '');
    expect(hamtaGruppLektion(s(), klassensGrupper(s(), 'b')[0].id, 'maB', nyckel(s(), 1))!.arbete).toBeUndefined();
  });

  it('gruppen tas bort efter en fråga', async () => {
    const { s, medd } = fliken(sparaGrupp(bygg(), { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2'] }).s);
    const fraga = vi.spyOn(window, 'confirm').mockReturnValue(true);
    await tryck(q('[aria-label="Ta bort gruppen Grupp 1"]'));
    expect(fraga.mock.calls[0][0]).toContain('Ta bort gruppen ”Grupp 1”?');
    expect(klassensGrupper(s(), 'b')).toEqual([]);
    expect(medd.at(-1)).toBe('Gruppen ”Grupp 1” är borttagen.');
  });
});

describe('Del 273 · grupperna när ett kapitel används i en annan klass', () => {
  it('klassens grupper står i förhandsvisningen, en ny grupp kan skapas där, och gruppens arbete följer med', async () => {
    let start = bygg();
    const b = sparaGrupp(start, { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2'] }); start = b.s;
    start = sattGruppLektion(start, { gruppId: b.id, amneId: 'maB', nyckel: nyckel(start, 2), arbete: 'Uppgift 1–5 med stödmall' });
    const { s, medd } = montera(start, (x, kor) => <KapitelTillKlasser s={x} amneId="maB" kapitel={3} kapitelNamn="Geometri" idag={IDAG} kor={kor} />);
    await tryck(knapp('Använd kapitlet i andra klasser'));
    expect(q('[aria-label="Grupper i 8A"]')!.textContent).toContain('Inga grupper i klassen.');
    // En grupp skapas i 8A direkt i rutan
    await tryck(knapp('Ny grupp i 8A'));
    await tryck(q('[aria-label="Elev Örjan Övnegård"]'));
    await tryck(knapp('Spara gruppen'));
    expect(klassensGrupper(s(), 'a')).toMatchObject([{ namn: 'Grupp 1', elevIds: ['x1'] }]);
    expect(q('[aria-label="Grupper i 8A"]')!.textContent).toContain('Grupper som finns i planeringen: Grupp 1 (1)');
    expect(q('.kap-klasser-lista li')!.textContent).toContain('1 gruppanpassning följer med');
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await tryck(knapp('Lägg in i 8A'));
    expect(hamtaGruppLektion(s(), klassensGrupper(s(), 'a')[0].id, 'maA', nyckel(s(), 2))?.arbete).toBe('Uppgift 1–5 med stödmall');
    expect(medd.at(-1)).toContain('Kapitel 3 Geometri från 8B är inlagt i 8A');
  });
});

describe('Del 273 · i appen', () => {
  it('fliken 👥 Grupper finns, lektionssidan visar gruppens arbete och BAM, och Trendkluster gör en planeringsgrupp', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${IDAG}T07:00:00Z`));
    let start = bygg();
    const g = sparaGrupp(start, { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2', 'e4'] }); start = g.s;
    start = sattGruppLektion(start, { gruppId: g.id, amneId: 'maB', nyckel: nyckel(start, 1), arbete: 'Uppgift 1–6 med stödmall', bam: [{ namn: 'Genomgång i grupp', minuter: 20 }, { namn: 'Arbete', minuter: 30, resten: true }] });
    localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(start));
    localStorage.setItem('cp3.filter', JSON.stringify({ klassId: 'b', skolarId: 'la', amneId: 'maB', periodText: '', sok: '' }));
    localStorage.setItem('cp3.vy', JSON.stringify({ typ: 'amne', amneNamn: 'Matematik' }));
    act(() => { rot!.render(<App />); });
    const flik = (text: string) => [...div.querySelectorAll('button.flik')].find((b) => b.textContent!.includes(text)) as HTMLButtonElement;
    await tryck(flik('Grupper'));
    expect(q('.planeringsgrupper h3')!.textContent).toBe('👥 Grupper i 8B');
    expect(chips('Grupp 1')).toEqual(['Omar Ali Grön (Blå) Riskzon', 'Ted Testsson Grön (Blå) utan resultat']);   // Del 321 · temporärt gröna
    // Lektionssidan för nästa lektion (ons 2/12 08:25–09:15, 3.2)
    await tryck(flik('Detaljplanering'));
    expect(q('.ls-tavla-bar')!.textContent).toContain('08:25 – 09:15');
    // Del 313 · lektionen expanderas till grupperna
    await tryck(q('.ls-grupper-vaxla'));
    const grupp = q('[aria-label="Grupp 1 på lektionen"]')!;
    expect(grupp.textContent).toContain('Omar Ali, Ted Testsson');
    expect(grupp.textContent).toContain('Arbete: Uppgift 1–6 med stödmall · Extra (klassens): ETT 1–12 · TVÅ 13–24 · TRE 25–30');
    expect(grupp.textContent).toContain('BAM: egna delar: 08:25–08:45 Genomgång i grupp · 08:45–09:15 Arbete');
  });

  it('Resultat → Trendkluster: knappen gör en planeringsgrupp av Riskzon', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-12-08T07:00:00Z'));
    localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(bygg()));
    localStorage.setItem('cp3.filter', JSON.stringify({ klassId: 'b', skolarId: 'la', amneId: 'maB', periodText: '', sok: '' }));
    localStorage.setItem('cp3.vy', JSON.stringify({ typ: 'resultat' }));
    act(() => { rot!.render(<App />); });
    // Del 295 · SuperTeach öppnas på det aktuella ämnet (här Biologi, nästa lektion) — välj alla ämnen, som vyn visade förut
    const amne = q('select[aria-label="SuperTeach ämne"]') as HTMLSelectElement;
    act(() => { amne.value = ''; amne.dispatchEvent(new Event('change', { bubbles: true })); });
    const k = q('[aria-label="Gör en planeringsgrupp av Riskzon"]') as HTMLButtonElement;
    expect(k).not.toBeNull();
    expect(k.title).toContain('Skapa en planeringsgrupp av de 1 eleverna i Riskzon');
    await tryck(k);
    expect(klassensGrupper(lasStruktur(), 'b')).toMatchObject([{ namn: 'Grupp 1', elevIds: ['e2'] }]);
    expect(div.textContent).toContain('Planeringsgruppen ”Grupp 1” är skapad med 1 elev ur Riskzon.');
  });
});
