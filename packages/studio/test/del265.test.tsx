// @vitest-environment jsdom
/**
 * Del 265 · Planeringstavlan öppnar ett kapitel från lektion 1 och visar många veckor; lektioner som har varit
 * ändras bara på lärarens uttryckliga val. BAM-mallar: en lista för matematik och en för NO-ämnena, och ett val
 * av vilken mall som gäller från och med ett datum.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  amnesPlanFor, bamMallarFor, bamValFor, bokFromImport, hamtaLektionsplan, laggInBamForslag, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, lektionensBam,
  registreraPlanering, resetIdRaknare, sattBamVal, sparaBok, tomStruktur, type BamDel, type Struktur,
} from '@planner/kernel';
import { App } from '../src/App';
import { PlaneringsTavla } from '../src/PlaneringsTavla';
import { BamMallar } from '../src/BamMallar';
import { BamRedigering } from '../src/BamRedigering';
import { exportJson, importJson, lasStruktur, sparaStruktur } from '../src/store';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '2': { name: 'Samband och förändring', col: '#b23a48' }, '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: {
    '2': [
      { id: 1, type: 'regular', avsnitt: '2.3 Andelen', del: 1 }, { id: 2, type: 'regular', avsnitt: '2.4 Procent', del: 1 },
      { id: 3, type: 'regular', avsnitt: '2.5 Ränta', del: 1 }, { id: 4, type: 'repetition', avsnitt: 'Blandade uppgifter', del: 1 }, { id: 5, type: 'repetition', avsnitt: 'Träna', del: 1 },
    ],
    '3': [
      { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1 }, { id: 2, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 2 },
      { id: 3, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1 }, { id: 4, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 2 },
    ],
  },
}));
/** Nio lektioner från mån 9/11: kapitel 2 t.o.m. mån 16/11; kapitel 3 tis 17/11, ons 18/11, fre 20/11 och mån 23/11. */
function bygg(amne = 'Matematik'): Struktur {
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-09', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8A' });
  s = laggTillAmne(s, { id: 'ma', klassId: 'k', namn: amne, bokId: 'ma',
    schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 2, start: '10:15', slut: '11:15' }, { dag: 3, start: '08:25', slut: '09:15' }, { dag: 5, start: '12:50', slut: '13:40' }] });
  return registreraPlanering(s, { id: 'p', amneId: 'ma', bokId: 'ma', skapad: '2026-11-01' });
}
const IDAG = '2026-11-19';          // torsdag: 3.1 (två lektioner) har varit, 3.2 börjar i morgon

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
beforeEach(() => { localStorage.clear(); resetIdRaknare(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div); Element.prototype.scrollIntoView = () => {}; });
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); vi.restoreAllMocks(); });

const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
const skriv = async (el: Element | null, v: string) => { await act(async () => { setter.call(el, v); el!.dispatchEvent(new Event('input', { bubbles: true })); }); };
const valj = async (el: Element | null, v: string) => { await act(async () => { (el as HTMLSelectElement).value = v; el!.dispatchEvent(new Event('change', { bubbles: true })); }); };
const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const knapp = (txt: string, i = div as Element) => [...i.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement;
const q = (sel: string) => div.querySelector(sel);

/** En komponent som ritas om med appens sparade struktur efter varje ändring, som i appen. */
function montera(start: Struktur, rita: (s: Struktur, kor: (fn: () => Struktur, m: string) => void) => React.ReactElement): { s: () => Struktur; medd: string[] } {
  let s = start; const medd: string[] = [];
  sparaStruktur(s);
  const kor = (fn: () => Struktur, m: string) => { s = fn(); sparaStruktur(s); medd.push(m); rendera(); };
  const rendera = () => act(() => rot!.render(rita(s, kor)));
  rendera();
  return { s: () => s, medd };
}
const planen = (s: Struktur) => (amnesPlanFor(s, 'ma', IDAG, false)?.a ?? []).filter((r) => r.datum !== null).map((r) => `${r.datum!.slice(5)} ${r.lektion.avsnitt}${r.lektion.del > 1 ? ` d${r.lektion.del}` : ''}`);
const kort = () => [...div.querySelectorAll('.pt-kort')].map((k) => `${k.querySelector('.pt-tid b')!.textContent} ${k.querySelector('.pt-rubrik')!.textContent}${k.classList.contains('varit') ? ' ✓' : ''}${k.classList.contains('nasta') ? ' ▶' : ''}`);

describe('Del 265 · Planeringstavlan öppnar ett kapitel från lektion 1', () => {
  const tavlan = (start = bygg()) => montera(start, (s, kor) => <PlaneringsTavla s={s} amneId="ma" bok={MA} kor={kor} idag={IDAG} />);

  it('kapitlen går att välja, och kapitel 3 öppnas från sin första lektion — också fast den har varit', async () => {
    tavlan();
    const val = q('select[aria-label="Öppna kapitel"]') as HTMLSelectElement;
    expect([...val.options].map((o) => o.textContent)).toEqual([
      '— välj kapitel —',
      'Kapitel 2 · Samband och förändring — från mån 9/11 · 5 lektioner (5 har varit)',
      'Kapitel 3 · Geometri — från tis 17/11 · 4 lektioner (2 har varit)',
    ]);
    expect(q('[aria-label="Tavlan börjar före idag"]')).toBeNull();
    await valj(val, '3');
    expect((q('input[aria-label="Planeringens namn"]') as HTMLInputElement).value).toBe('Kapitel 3 · Geometri');
    expect((q('input[aria-label="Startdatum"]') as HTMLInputElement).value).toBe('2026-11-17');
    expect(kort().slice(0, 4)).toEqual(['tis 17/11 3.1 Omkrets och area ✓', 'ons 18/11 3.1 Omkrets och area ✓', 'fre 20/11 3.2 Cirkelns area ▶', 'mån 23/11 3.2 Cirkelns area']);
    expect([...div.querySelectorAll('.pt-tag.varit')].map((x) => x.textContent)).toEqual(['✓ har varit', '✓ har varit']);
    expect(q('.pt-tag.nasta')!.textContent).toBe('▶ nästa lektion');
    expect(q('[aria-label="Tavlan börjar före idag"]')!.textContent).toContain('Tavlan börjar tis 17/11, före idag.');
    expect(q('[aria-label="Tavlan börjar före idag"]')!.textContent).toContain('Just nu ändras inget som har varit.');
    // Kapitlets lektioner ligger öppna i kapitellistan
    expect([...div.querySelectorAll('.pt-palett details[open] summary')].map((x) => x.textContent)).toEqual([expect.stringContaining('Geometri')]);
  });

  it('en ändring bland lektioner som har varit: appen frågar med listan, de kommande lektionerna flyttas rätt och lektionskortet följer med', async () => {
    const t = tavlan();
    await valj(q('select[aria-label="Öppna kapitel"]'), '3');
    // Onsdagens lektion blev en annan: en ny lektion läggs på det passet
    await tryck(knapp('Ny lektion'));
    await tryck(q('.pt-kort[aria-label="Pass 2026-11-18 08:25"] button[aria-label="Lägg Ny lektion här"]'));
    expect(kort().slice(0, 5)).toEqual(['tis 17/11 3.1 Omkrets och area ✓', 'ons 18/11 ✎ Ny lektion ✓', 'fre 20/11 3.1 Omkrets och area ▶', 'mån 23/11 3.2 Cirkelns area', 'tis 24/11 3.2 Cirkelns area']);
    expect(q('[aria-label="Tavlan börjar före idag"]')!.textContent).toContain('1 lektion som har varit får annat innehåll när utkastet läggs in — appen frågar först.');

    const fraga = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const ersatt = knapp('Ersätt nuvarande planering');
    expect(ersatt.disabled).toBe(false);
    await tryck(ersatt);
    expect(fraga.mock.calls[0][0]).toBe([
      'Ersätta Matematiks planering från 2026-11-17 med ”Kapitel 3 · Geometri”?', '',
      '⚠ 1 lektion som har varit får annat innehåll:', '• ons 18/11: 3.1 Omkrets och area · del 2 → Ny lektion', '',
      'Det skriver om genomförd planering — gör det bara när planeringen ska visa vad som faktiskt hände. Du kan ångra med ↩.', '',
      'Lektionskorten (filmer, begrepp, BAM …) följer sina lektioner.',
    ].join('\n'));
    expect(planen(t.s())).toEqual(planen(bygg()));          // nej = inget ändras

    fraga.mockReturnValue(true);
    await tryck(knapp('Ersätt nuvarande planering'));
    expect(planen(t.s())).toEqual([
      '11-09 2.3 Andelen', '11-10 2.4 Procent', '11-11 2.5 Ränta', '11-13 Blandade uppgifter', '11-16 Träna',
      '11-17 3.1 Omkrets och area', '11-18 Ny lektion', '11-20 3.1 Omkrets och area d2', '11-23 3.2 Cirkelns area', '11-24 3.2 Cirkelns area d2',
    ]);
    expect(t.medd).toEqual(['”Kapitel 3 · Geometri” gäller nu från 2026-11-17.']);
  });

  it('inget som har varit ändras: frågan säger det, och en ändring bland kommande lektioner lämnar det som har varit', async () => {
    const t = tavlan();
    await valj(q('select[aria-label="Öppna kapitel"]'), '3');
    await tryck(q('button[aria-label="Ta bort 3.2 Cirkelns area"]'));          // fre 20/11 utgår
    const fraga = vi.spyOn(window, 'confirm').mockReturnValue(true);
    await tryck(knapp('Ersätt nuvarande planering'));
    expect(fraga.mock.calls[0][0]).toContain('Utkastet börjar före idag, men lektionerna som har varit (före 2026-11-19) står kvar som de är.');
    expect(planen(t.s()).slice(5)).toEqual(['11-17 3.1 Omkrets och area', '11-18 3.1 Omkrets och area d2', '11-20 3.2 Cirkelns area d2']);
  });

  it('många veckor: veckorna bryts på flera rader, en rad går att välja och kapitellistan går att dölja — valen sparas', async () => {
    tavlan();
    expect(q('.pt-rad')!.classList.contains('flera')).toBe(true);
    expect(knapp('Flera veckor').getAttribute('aria-pressed')).toBe('true');
    expect(q('.pt-palett')).not.toBeNull();
    await tryck(knapp('En rad'));
    expect(q('.pt-rad')!.classList.contains('flera')).toBe(false);
    expect(q('.pt-yta')!.classList.contains('en')).toBe(true);
    await tryck(knapp('Dölj kapitellistan'));
    expect(q('.pt-palett')).toBeNull();
    expect(knapp('Visa kapitellistan')).toBeDefined();
    expect([localStorage.getItem('cp.tavla.rader'), localStorage.getItem('cp.tavla.palett')]).toEqual(['"en"', 'false']);
    // Nästa gång tavlan öppnas ser den likadan ut
    act(() => rot!.unmount()); rot = createRoot(div);
    tavlan();
    expect(q('.pt-rad')!.classList.contains('flera')).toBe(false);
    expect(q('.pt-palett')).toBeNull();
  });
});

describe('Del 265 · fliken ⏱ BAM', () => {
  const fliken = (start: Struktur, amne = 'Matematik', idag = IDAG) => montera(start, (s, kor) => <BamMallar s={s} amnesNamn={amne} idag={idag} kor={kor} />);
  const mallnamn = () => [...div.querySelectorAll('.bam-lista li b')].map((x) => x.textContent);
  const valen = () => [...div.querySelectorAll('[aria-label="Val av BAM i datumordning"] tbody tr')].map((r) => [...r.querySelectorAll('td')].slice(0, -1).map((x) => x.textContent).join(' | '));

  it('matematik: förslag läggs in, en mall väljs från ett datum och byts från ett senare', async () => {
    const t = fliken(bygg());
    expect(q('h3')!.textContent).toBe('⏱ BAM för Matematik');
    expect(q('[aria-label="BAM som gäller"]')!.textContent).toContain('gäller nu: standard-BAM');
    expect(knapp('Gäller från datumet').disabled).toBe(true);          // inga mallar än
    await tryck(knapp('Lägg in förslag'));
    expect(mallnamn()).toEqual(['Matematik – teorilektion', 'Matematik – räknelektion', 'Matematik – diagnos', 'Matematik – prov', 'Matematik – laboration', 'Matematik – vikarie']);
    expect(q('.bam-lista li .muted')!.textContent).toBe('🚀 Startuppgift 10 min · 📱 Läxförhör 10 min · 🎬 Film 10 min · 🧑‍🏫 Genomgång 15 min · ✏️ Arbete resten · 🎫 Exit ticket 10 min · 👋 Avslutning 5 min');
    expect([...q('[aria-label="Mall för laborationer"]')!.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['appens standard', 'Matematik – laboration']);          // bara laborationsmallar går att välja för laborationer
    expect((q('[aria-label="BAM gäller från"]') as HTMLInputElement).value).toBe(IDAG);

    const fraga = vi.spyOn(window, 'confirm');
    await tryck(knapp('Gäller från datumet'));          // från idag: ingen fråga
    expect(fraga).not.toHaveBeenCalled();
    expect(q('[aria-label="BAM som gäller"]')!.textContent).toContain('gäller nu: teorilektioner: Matematik – teorilektion sedan tor 19 nov 2026');
    expect(q('.bam-marke')!.textContent).toBe('gäller nu');
    await valj(q('[aria-label="Mall som ska gälla"]'), bamMallarFor(t.s(), 'matematik')[1].id);
    await skriv(q('[aria-label="BAM gäller från"]'), '2027-01-11');
    await tryck(knapp('Gäller från datumet'));
    expect(valen()).toEqual(['tor 19 nov 2026 (gäller nu) | Matematik – teorilektion | standard | standard | standard | ingen mall', 'mån 11 jan 2027 (kommande) | Matematik – räknelektion | standard | standard | standard | ingen mall']);
    expect(t.medd[2]).toBe('”Matematik – räknelektion” gäller för matematik från 2027-01-11. Lektioner med egna delar ändras inte.');
    expect(lektionensBam(t.s(), 'Matematik', '2026-12-01', 'regular').mall?.namn).toBe('Matematik – teorilektion');
    expect(lektionensBam(t.s(), 'Matematik', '2027-01-12', 'regular').mall?.namn).toBe('Matematik – räknelektion');

    // En vald mall tas inte bort; ett val tas bort efter en fråga
    await tryck(q('button[aria-label="Ta bort mallen Matematik – räknelektion"]'));
    expect(q('[role="alert"]')!.textContent).toBe('✗ Mallen är vald att gälla från 2027-01-11 — byt mall eller ta bort det valet först.');
    fraga.mockReturnValue(true);
    await tryck(q('button[aria-label="Ta bort valet från 2027-01-11"]'));
    expect(valen()).toEqual(['tor 19 nov 2026 (gäller nu) | Matematik – teorilektion | standard | standard | standard | ingen mall']);
  });

  it('ett datum före idag: appen frågar innan lektioner som har varit får en annan BAM', async () => {
    const t = fliken(laggInBamForslag(bygg(), 'matematik'));
    await skriv(q('[aria-label="BAM gäller från"]'), '2026-11-09');
    const fraga = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await tryck(knapp('Gäller från datumet'));
    expect(fraga.mock.calls[0][0]).toContain('mån 9 nov 2026 ligger före idag.');
    expect(fraga.mock.calls[0][0]).toContain('Lektioner som har varit från det datumet visas då med ”Matematik – teorilektion”');
    expect(bamValFor(t.s(), 'matematik')).toEqual([]);
    fraga.mockReturnValue(true);
    await tryck(knapp('Gäller från datumet'));
    expect(bamValFor(t.s(), 'matematik').map((v) => v.fran)).toEqual(['2026-11-09']);
  });

  it('en egen mall: namn, delar och vilken del som tar resten; en mall som gäller säger att ändringen slår igenom', async () => {
    const t = fliken(bygg());
    await tryck(knapp('Ny mall'));
    const red = () => q('[aria-label="Redigera BAM-mall"]')!;
    await tryck(knapp('Spara mallen', red()));
    expect(q('[role="alert"]')!.textContent).toBe('✗ Ge mallen ett namn.');
    await skriv(red().querySelector('[aria-label="Mallens namn"]'), 'Matematik – problemlösning');
    expect(red().querySelector('[aria-label="Summa minuter"]')!.textContent).toBe('fasta delar 35 min — resten går till Arbete');
    // Genomgången tar resten i stället — bara en del kan göra det
    await tryck(red().querySelector('[aria-label="Del 2 tar resten"]'));
    expect([...red().querySelectorAll('input[type="checkbox"]')].map((c) => (c as HTMLInputElement).checked)).toEqual([false, true, false, false]);
    expect(red().querySelector('[aria-label="Minuter del 2"]')!.textContent).toBe('resten');
    await skriv(red().querySelector('input[aria-label="Minuter del 3"]'), '30');
    await tryck(knapp('Spara mallen', red()));
    expect(q('[aria-label="Redigera BAM-mall"]')).toBeNull();
    expect(bamMallarFor(t.s(), 'matematik').map((m) => `${m.namn}: ${m.delar.map((d) => `${d.namn} ${d.resten === true ? 'resten' : d.minuter}`).join(', ')}`)).toEqual(['Matematik – problemlösning: Läxförhör 10, Genomgång resten, Arbete 30, Exit ticket 10']);

    await tryck(knapp('Gäller från datumet'));
    await tryck(q('button[aria-label="Ändra mallen Matematik – problemlösning"]'));
    expect(red().querySelector('[aria-label="Mallen är vald"]')!.textContent).toContain('ändringen slår igenom på alla lektioner som följer den, också de som har varit');
    await tryck(knapp('Avbryt', red()));
    expect(q('[aria-label="Redigera BAM-mall"]')).toBeNull();
  });

  it('NO-ämnena har sin egen lista och en mall för laborationer; andra ämnen följer standard', async () => {
    const start = laggInBamForslag(laggInBamForslag(bygg('Kemi'), 'matematik'), 'no');
    const t = fliken(start, 'Kemi');
    expect(q('h3')!.textContent).toBe('⏱ BAM för NO-ämnen');
    expect(mallnamn()).toEqual(['NO – teorilektion', 'NO – diagnos', 'NO – prov', 'NO – laboration', 'NO – vikarie']);          // matematikens mallar syns inte här; listan är ordnad per lektionstyp
    await valj(q('[aria-label="Mall för laborationer"]'), bamMallarFor(t.s(), 'no')[1].id);
    await tryck(knapp('Gäller från datumet'));
    expect(valen()).toEqual(['tor 19 nov 2026 (gäller nu) | NO – teorilektion | standard | standard | NO – laboration | ingen mall']);
    expect([...div.querySelectorAll('.bam-lista li')].filter((li) => li.querySelector('.bam-marke') !== null).map((li) => li.querySelector('b')!.textContent)).toEqual(['NO – teorilektion', 'NO – laboration']);
    expect(lektionensBam(t.s(), 'Fysik', '2026-11-20', 'laboration').mall?.namn).toBe('NO – laboration');
    expect(lektionensBam(t.s(), 'Matematik', '2026-11-20', 'regular').kalla).toBe('standard');

    act(() => rot!.unmount()); rot = createRoot(div);
    fliken(start, 'Svenska');
    expect(div.textContent).toBe('BAM-mallar finns för matematik och för NO-ämnena. Svenska följer standard-BAM, och varje lektion kan ha egna delar under ✏ Ändra BAM.');
  });

  it('mallarna och valen följer med i en sparad fil', () => {
    const s0 = laggInBamForslag(bygg(), 'matematik');
    const s = sattBamVal(s0, { grupp: 'matematik', fran: '2026-11-30', mallId: bamMallarFor(s0, 'matematik')[0].id });
    const ater = importJson(exportJson(s));
    expect(ater.bamMallar).toEqual(s.bamMallar);
    expect(ater.bamVal).toEqual(s.bamVal);
  });
});

describe('Del 265 · lektionens BAM', () => {
  const STANDARD: BamDel[] = [{ namn: 'Läxförhör', minuter: 10 }, { namn: 'Genomgång', minuter: 20 }, { namn: 'Arbete', minuter: 30 }, { namn: 'Exit ticket', minuter: 10 }];

  it('en mall laddas på en enskild lektion och delen som tar resten räknas ur passets längd', async () => {
    const mallar = bamMallarFor(laggInBamForslag(tomStruktur(), 'matematik'), 'matematik');
    const sparat: Array<{ bam: BamDel[] | undefined; m: string }> = [];
    act(() => rot!.render(<BamRedigering bam={undefined} standard={STANDARD} onSpara={(bam, m) => sparat.push({ bam, m })} mallar={mallar} passMinuter={70} foljer="mallen ”Matematik – teorilektion” (gäller från 2026-11-30)" />));
    expect(q('[aria-label="BAM som gäller"]')!.textContent).toBe('följer mallen ”Matematik – teorilektion” (gäller från 2026-11-30)');
    await tryck(knapp('Ändra BAM'));
    await valj(q('[aria-label="Ladda BAM-mall"]'), mallar[1].id);
    expect([...div.querySelectorAll('input[aria-label^="Namn del"]')].map((x) => (x as HTMLInputElement).value)).toEqual(['Läxförhör', 'Kort repetition', 'Arbete', 'Exit ticket']);
    expect(q('[aria-label="Minuter del 3"]')!.textContent).toBe('45 min');
    expect(q('[aria-label="Summa minuter"]')!.textContent).toBe('fasta delar 25 min — resten går till Arbete (45 min av passets 70)');
    await tryck(knapp('Spara BAM'));
    expect(sparat[0].bam?.map((d) => `${d.namn} ${d.resten === true ? 'resten' : d.minuter}`)).toEqual(['Läxförhör 10', 'Kort repetition 5', 'Arbete resten', 'Exit ticket 10']);
  });

  it('en lektion med egna delar kan gå tillbaka till mallen', async () => {
    const sparat: Array<{ bam: BamDel[] | undefined; m: string }> = [];
    act(() => rot!.render(<BamRedigering bam={STANDARD} standard={STANDARD} onSpara={(bam, m) => sparat.push({ bam, m })} mallar={[]} passMinuter={70} foljer="mallen ”Matematik – räknelektion” (gäller från 2026-11-30)" />));
    expect(div.textContent).toContain('egna delar');
    await tryck(knapp('följ mallen'));
    expect(sparat).toEqual([{ bam: undefined, m: 'Lektionen följer mallen ”Matematik – räknelektion” (gäller från 2026-11-30) igen.' }]);
    // Utan mallar ser rutan ut som förut
    act(() => rot!.render(<BamRedigering bam={STANDARD} standard={STANDARD} onSpara={() => {}} />));
    expect(knapp('standard')).toBeDefined();
  });

  it('i appen: fliken ⏱ BAM finns på ämnet, och lektionssidan visar mallen på passets tider', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${IDAG}T07:00:00Z`));
    const s0 = laggInBamForslag(bygg(), 'matematik');
    localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(sattBamVal(s0, { grupp: 'matematik', fran: IDAG, mallId: bamMallarFor(s0, 'matematik')[0].id })));
    localStorage.setItem('cp3.vy', JSON.stringify({ typ: 'amne', amneNamn: 'Matematik' }));
    act(() => { rot!.render(<App />); });
    const flik = (text: string) => [...div.querySelectorAll('button.flik')].find((b) => b.textContent!.includes(text)) as HTMLButtonElement;
    await tryck(flik('BAM'));
    expect(q('[aria-label="BAM-mallar"] h3')!.textContent).toBe('⏱ BAM för Matematik');
    expect(q('[aria-label="BAM som gäller"]')!.textContent).toContain('gäller nu: teorilektioner: Matematik – teorilektion');
    // Lektionssidan för nästa lektion (fre 20/11, 12:50–13:40 — 50 minuter)
    await tryck(flik('Detaljplanering'));
    expect(q('.ls-tavla-bar')!.textContent).toContain('12:50 – 13:40');
    expect([...div.querySelectorAll('.ls-tider .ls-tid')].map((x) => `${x.querySelector('.ls-tid-t')!.textContent} ${x.querySelector('b')!.textContent}`)).toEqual([
      '12:50–13:00 🚀 Startuppgift', '13:00–13:10 📱 Läxförhör', '13:10–13:20 🎬 Film', '13:20–13:35 🧑‍🏫 Genomgång', '13:35–13:45 🎫 Exit ticket', '13:45–13:50 👋 Avslutning',
    ]);
    // Del 271 · de sju avsnitten tar 60 minuter utan Arbete — på ett pass om 50 minuter säger sidan det
    expect(q('.ls-tider .status.warn')!.textContent).toContain('är 10 minuter längre än passet');
    expect(q('.ls-tider [aria-label="BAM som gäller"]')!.textContent).toBe(`följer mallen ”Matematik – teorilektion” (standardmall för teorilektioner från ${IDAG})`);
    // En mall laddas på just den lektionen — de andra lektionerna följer fortfarande valet
    await tryck(knapp('Ändra BAM', q('.ls-tider')!));
    await valj(q('.ls-tider [aria-label="Ladda BAM-mall"]'), bamMallarFor(lasStruktur(), 'matematik')[1].id);
    await tryck(knapp('Spara BAM', q('.ls-tider')!));
    expect([...div.querySelectorAll('.ls-tider .ls-tid')].map((x) => `${x.querySelector('.ls-tid-t')!.textContent} ${x.querySelector('b')!.textContent}`)).toEqual([
      '12:50–13:00 📱 Läxförhör', '13:00–13:05 🧑‍🏫 Kort repetition', '13:05–13:30 ✏️ Arbete', '13:30–13:40 🎫 Exit ticket',
    ]);
    expect(hamtaLektionsplan(lasStruktur(), 'ma', 7)?.bam?.map((d) => d.namn)).toEqual(['Läxförhör', 'Kort repetition', 'Arbete', 'Exit ticket']);
    expect(hamtaLektionsplan(lasStruktur(), 'ma', 8)?.bam).toBeUndefined();
  });
});
