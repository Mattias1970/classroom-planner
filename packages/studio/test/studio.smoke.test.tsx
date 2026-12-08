// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lektionsplanMedVerktyg } from './lektionsplan';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '../src/App';
import { amnesPlanFor, kalenderHandelser, planForAmne } from '@planner/kernel';
import { lasStruktur } from '../src/store';
import { resetIdRaknare } from '@planner/kernel';

// Fejkad roster som XLSX.read/sheet_to_json 'läser' — verkliga elevuppgifter hör inte hemma i kodrepot.
const FEJK_ROSTER: Array<Array<string | null>> = [
  ['First Name', 'Last Name', 'Student ID', 'Email'],
  ['Anna', 'Berg', 'ANNA', 'anna@skola.se'],
  ['Omar', 'Ali', 'OMAR', null],
  ['Pia', 'Provlund', 'PIA', null],
];
// Fejkad .pptx: en bild med rutor för Anna och Omar (rad 1) + rubrik med datum
const SP = (t: string, x: number, y: number) => `<p:sp><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="1000000" cy="500000"/></a:xfrm></p:spPr><p:txBody><a:p><a:r><a:t>${t}</a:t></a:r></a:p></p:txBody></p:sp>`;
const FEJK_SLIDE = `<p:sld>${SP('Placering 8B 2 sep 2026', 500000, 100000)}${SP('Anna', 1000000, 1000000)}${SP('Omar', 2500000, 1000000)}${SP('Kateder', 1000000, 2500000)}</p:sld>`;
vi.mock('jszip', () => ({
  default: { loadAsync: async () => ({ file: () => [{ name: 'ppt/slides/slide1.xml', async: async () => FEJK_SLIDE }] }) },
}));
vi.mock('xlsx', () => ({
  read: () => ({ SheetNames: ['Roster'], Sheets: { Roster: {} } }),
  utils: { json_to_sheet: () => ({}), book_new: () => ({}), book_append_sheet: () => {}, sheet_to_json: () => FEJK_ROSTER },
  writeFile: () => {},
}));

afterEach(() => { vi.useRealTimers(); });

// De befintliga testerna är skrivna mot v2-flikarna; v3-skalet testas separat nedan
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('cp.layout', JSON.stringify('v2'));
  // Testerna är skrivna mot 'alla källor, allt' — standardvalet för användaren är läxförhör i aktivt kapitel
  localStorage.setItem('st.kallor', JSON.stringify([]));
  localStorage.setItem('st.omfang', JSON.stringify('allt'));
  resetIdRaknare(); document.body.innerHTML = '';
});

function render(): HTMLElement {
  const host = document.createElement('div');
  document.body.appendChild(host);
  act(() => { createRoot(host).render(<App />); });
  return host;
}
const inSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
const taSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
const seSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
function skriv(el: HTMLInputElement | HTMLTextAreaElement, v: string) {
  if (el === null) throw new Error('skriv: elementet finns inte');
  const setter = el instanceof HTMLTextAreaElement ? taSetter : inSetter;
  act(() => { setter.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); });
}
function skrivArea(el: HTMLTextAreaElement, v: string) { act(() => { taSetter.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }); }
function valj(el: HTMLSelectElement, v: string) { act(() => { seSetter.call(el, v); el.dispatchEvent(new Event('change', { bubbles: true })); }); }
function knapp(host: HTMLElement, text: string): HTMLButtonElement {
  const panelen = host.querySelector('.panel');
  const iPanel = panelen ? [...panelen.querySelectorAll('button')].find((x) => x.textContent?.includes(text)) : undefined;
  const b = iPanel ?? [...host.querySelectorAll('button')].find((x) => x.textContent?.includes(text));
  if (!b) throw new Error(`Hittar inte knappen "${text}"`);
  return b;
}
/** Del 138: knapp med exakt text inuti en öppen 💾/📂-dialog. */
function dialogKnapp(host: HTMLElement, text: string): HTMLButtonElement {
  const b = [...host.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((x) => x.textContent === text);
  if (!b) throw new Error(`Hittar inte dialogknappen "${text}"`);
  return b;
}
// Trädknapp (nav eller "Lägg till"-panelöppnare) — söker i vänstermenyn.
function treeKnapp(host: HTMLElement, text: string): HTMLButtonElement {
  const tree = host.querySelector('.tree')!;
  const b = [...tree.querySelectorAll('button')].find((x) => x.textContent?.includes(text));
  if (!b) throw new Error(`Hittar inte trädknappen "${text}"`);
  return b;
}
/** Skapar ett skolår: öppnar panelen via trädet, fyller fälten, lägger till. */
function skapaSkolar(host: HTMLElement, namn: string, start = '2026-08-17', slut = '2027-06-11') {
  act(() => { treeKnapp(host, '➕ Lägg till skolår').click(); });
  skriv(input(host, 'Skolårets namn'), namn);
  skriv(input(host, 'Start'), start);
  skriv(input(host, 'Slut'), slut);
  act(() => { knapp(host, '➕ Lägg till skolår').click(); });
}
const input = (host: HTMLElement, label: string) => host.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
const select = (host: HTMLElement, label: string) => host.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;

const BOKJSON = JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'liber-matematik-y', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8,
    kapitelMeta: { '1': { name: 'Tal', col: '#2f5aa8' } } },
  lektioner: { '1': [
    { id: 1, type: 'regular', avsnitt: '1.1 Bråk', del: 1, ett: '1–8', två: '9–16', tre: '—', sidor_teori: 's. 10–13', begrepp: 'täljare, nämnare' },
    { id: 2, type: 'regular', avsnitt: '1.1 Bråk', del: 2, ett: '—', två: '17–24', tre: '25–32', sidor_teori: 's. 13–15' },
  ] },
});

const BIOJSON = JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'gleerups-biologi-8', titel: 'Biologi 8', förlag: 'Gleerups', ämne: 'Biologi', årskurs: 8,
    kapitelMeta: { '4': { name: 'Fotosyntes och cellen', col: '#2e7d46' } } },
  lektioner: { '4': [
    { id: 1, type: 'regular', avsnitt: '4.1 Cellen', del: 1, ett: '1–6', begrepp: 'cell, cellmembran, cellkärna' },
    { id: 2, type: 'regular', avsnitt: '4.2 Fotosyntes', del: 1, ett: '7–12', begrepp: 'fotosyntes, klorofyll' },
  ] },
});

/** Importerar boken genom filväljaren i trädet. */
async function importeraBok(host: HTMLElement, json: string = BOKJSON) {
  act(() => { treeKnapp(host, '➕ Lägg till bok').click(); }); // öppna importpanelen
  const fil = new File([json], 'book.json', { type: 'application/json' });
  const inp = [...host.querySelectorAll<HTMLInputElement>('input[type="file"]')]
    .find((x) => x.accept.includes('.json'))!;
  Object.defineProperty(inp, 'files', { value: [fil] });
  await act(async () => { inp.dispatchEvent(new Event('change', { bubbles: true })); await Promise.resolve(); });
  await act(async () => { await Promise.resolve(); });
  // Importen navigerar till bokpanelen — återgå till skolåret om ett finns, så
  // att efterföljande tjänst-/klasstillägg sker i rätt panel.
  const skolarNod = [...host.querySelector('.tree')!.querySelectorAll('button')].find((b) => b.textContent?.startsWith('📅'));
  if (skolarNod) act(() => { skolarNod.click(); });
}

describe('Studio v2 — hela kedjan', () => {
  it('skolår → kalendarium → tjänst → klass → ämne (eget schema) → bok → planering med datum', async () => {
    const host = render();

    // 1. Skolår
    skapaSkolar(host, 'Läsåret 2026/2027', '2026-08-17', '2027-06-11');
    expect(lasStruktur().skolar).toHaveLength(1);
    act(() => { knapp(host, 'Läsåret 2026/2027').click(); });

    // 2. Kalendarium: temadag + höstlov (tar bort onsdagspass 19/8 resp. v.44)
    skrivArea(host.querySelector('textarea[aria-label="Kalendariumtext"]')!, '2026-08-19 Temadag\n2026-10-26--2026-10-30 Höstlov');
    act(() => { knapp(host, 'Lägg till från text').click(); });
    expect(lasStruktur().skolar[0].dagar).toHaveLength(6);
    expect(host.textContent).toContain('Höstlov');

    // 3. Bok importeras fristående (utan koppling till schema/lärare/klass)
    await importeraBok(host);
    expect(lasStruktur().bocker.map((b) => b.titel)).toEqual(['Matematik Y']);
    expect(host.textContent).toContain('koppla den till ett ämne');

    // 4. Tjänst (utan lärare) → klass
    skriv(input(host, 'Tjänstens namn'), 'Ma åk 8');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { knapp(host, 'Ma åk 8').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { knapp(host, '8B').click(); });

    // 5. Ämne med eget schema (onsdag 09:00) + bok
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    const amne = lasStruktur().amnen[0];
    expect(amne).toMatchObject({ namn: 'Matematik', bokId: 'liber-matematik-y' });
    expect(amne.schema).toEqual([{ dag: 3, start: '09:00', slut: '10:00' }]);

    // 6. Planeringen visas direkt: temadag 19/8 hoppas — första lektionen 26/8
    expect(host.textContent).toContain('2026-08-26');
    expect(host.textContent).toContain('1.1 Bråk');
    expect(host.textContent).toContain('ETT'); // bokens nivånamn i tabellhuvudet
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    expect(lasStruktur().planeringar).toHaveLength(1);
    expect(host.textContent).toContain('2 lektioner får datum');
  });

  it('Del 234: utan planering skapar 👨‍👩‍👧 Pedagogisk planering appens planering — valda delkapitel först i dokumentets ordning, Binogi-film på köpet', async () => {
    const KEMI = JSON.stringify({
      schema: 'classroom-planner-bok', version: 1,
      bok: { id: 'liber-kemi', titel: 'Spektrum Kemi', förlag: 'Liber', ämne: 'Kemi', årskurs: 8,
        kapitelMeta: { '7': { name: 'Organisk kemi', col: '#2f5aa8' }, '10': { name: 'Kol och förbränning', col: '#b05c22' } } },
      lektioner: {
        '7': [{ id: 1, type: 'regular', avsnitt: '7.1 Kolatomen', del: 1, begrepp: 'bindning' }, { id: 2, type: 'regular', avsnitt: '7.2 Kolväten', del: 1, begrepp: 'metan' }],
        '10': [{ id: 1, type: 'regular', avsnitt: '10.1 Former av kol', del: 1, begrepp: 'diamant, grafit, grafen' }],
      },
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-10T10:00:00Z'));   // före läsårsstart: inget är genomfört
    const host = render();
    skapaSkolar(host, '2026/2027');
    act(() => { knapp(host, '2026/2027').click(); });
    await importeraBok(host, KEMI);
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { knapp(host, 'NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { knapp(host, '8B').click(); });
    valj(select(host, 'Ämne'), 'Kemi');
    valj(select(host, 'Bok för ämnet'), 'liber-kemi');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    // Ingen planering än: dialogen varnar och erbjuder att skapa planeringen (förval)
    act(() => { knapp(host, '👨‍👩‍👧 Pedagogisk planering').click(); });
    const dialog = host.querySelector('[aria-label="Pedagogisk planering"]')!;
    expect(dialog.textContent).toContain('Ämnet har ingen planering än');
    skriv(input(host, 'Planeringens omfång'), '7.1, 10.1');
    expect(input(host, 'Skapa planeringen i appen').checked).toBe(true);
    expect(knapp(host, '📄 Ladda ner Word och skapa planeringen')).toBeTruthy();
    // Kap 10 först i dokumentets ordning
    act(() => { dialog.querySelector<HTMLButtonElement>('[aria-label="Flytta kapitel 10 tidigare"]')!.click(); });
    act(() => { knapp(host, '✔ Skapa bara planeringen').click(); });
    expect(lasStruktur().planeringar).toHaveLength(1);
    const teori = (rader: { nyckel?: string; lektion: { avsnitt: string } }[]) => rader.filter((r) => !(r.nyckel ?? '').startsWith('lab:') && !(r.nyckel ?? '').startsWith('pass:')).map((r) => r.lektion.avsnitt);
    expect(teori(amnesPlanFor(lasStruktur(), lasStruktur().amnen[0].id, undefined, false)!.a).slice(0, 3)).toEqual(['10.1 Former av kol', '7.1 Kolatomen', '7.2 Kolväten']);
    expect(lasStruktur().amnen[0].kursOrdning).toContain('10:10.1');   // sparas på ämnet (☁), inte i boken
    expect(lasStruktur().lektionsplaner.flatMap((p) => p.filmer ?? [])).toContain('Grundämnet kol|https://app.binogi.se/l/grundaemnet-kol');
    // Nu finns planeringen: dokumentet följer den och omfångets etikett står i planens ordning
    act(() => { knapp(host, '👨‍👩‍👧 Pedagogisk planering').click(); });
    expect(host.querySelector('[aria-label="Pedagogisk planering"]')!.textContent).toContain('Dokumentet följer klassens planering');
    expect(input(host, 'Skapa planeringen i appen')).toBeNull();
    act(() => { knapp(host, 'Avbryt').click(); });
    vi.useRealTimers();
  });

  it('Del 227: ▶ Skapa planering öppnar kapitelordningen — bokens ordning förvald, kap 10 kan läggas före kap 7', async () => {
    const KEMI = JSON.stringify({
      schema: 'classroom-planner-bok', version: 1,
      bok: { id: 'liber-kemi', titel: 'Spektrum Kemi', förlag: 'Liber', ämne: 'Kemi', årskurs: 8,
        kapitelMeta: { '7': { name: 'Organisk kemi', col: '#2f5aa8' }, '10': { name: 'Kol och förbränning', col: '#b05c22' } } },
      lektioner: {
        '7': [{ id: 1, type: 'regular', avsnitt: '7.1 Kolatomen', del: 1, begrepp: 'bindning' }, { id: 2, type: 'regular', avsnitt: '7.2 Kolväten', del: 1, begrepp: 'metan' }],
        '10': [{ id: 1, type: 'regular', avsnitt: '10.1 Former av kol', del: 1, begrepp: 'diamant, grafit, grafen' }],
      },
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-10T10:00:00Z'));   // före läsårsstart: inget är genomfört
    const host = render();
    skapaSkolar(host, '2026/2027');
    act(() => { knapp(host, '2026/2027').click(); });
    await importeraBok(host, KEMI);
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { knapp(host, 'NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { knapp(host, '8B').click(); });
    valj(select(host, 'Ämne'), 'Kemi');
    valj(select(host, 'Bok för ämnet'), 'liber-kemi');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    // Rutan: bokens ordning förvald (kap 7 före kap 10)
    const ruta = host.querySelector('[aria-label="Kapitlens ordning"]')!;
    expect(ruta.textContent).toContain('Bokens ordning');
    expect([...ruta.querySelectorAll('li')].map((li) => li.textContent?.slice(0, 6))).toEqual(['Kap 7 ', 'Kap 10']);
    act(() => { ruta.querySelector<HTMLButtonElement>('[aria-label="Flytta kapitel 10 tidigare"]')!.click(); });
    expect(ruta.textContent).toContain('Egen ordning');
    // Delkapitel kan väljas bort: 7.2 kryssas ur
    act(() => { ruta.querySelector<HTMLInputElement>('[aria-label="Ta med 7.2"]')!.click(); });
    expect(ruta.textContent).toContain('1 delkapitel tas inte med');
    // Del 231 · Binogi-steget är förvalt: bästa filmen per delkapitel läggs på lektionen när planeringen skapas
    expect(ruta.querySelector<HTMLInputElement>('input[type="checkbox"]:checked')).not.toBeNull();
    act(() => { knapp(host, '✔ Skapa planering med egen ordning utan 1 delkapitel').click(); });
    expect(lasStruktur().planeringar).toHaveLength(1);
    const binogiVidSkapande = lasStruktur().lektionsplaner.flatMap((p) => p.filmer ?? []).filter((f) => f.includes('https://app.binogi.se/l/'));
    expect(binogiVidSkapande).toEqual(['Grundämnet kol|https://app.binogi.se/l/grundaemnet-kol']);   // 10.1 Former av kol; 7.1 har ingen tillräckligt bra träff
    const teori = (rader: { nyckel?: string; lektion: { avsnitt: string } }[]) => rader.filter((r) => !(r.nyckel ?? '').startsWith('lab:') && !(r.nyckel ?? '').startsWith('pass:')).map((r) => r.lektion.avsnitt);
    const plan = amnesPlanFor(lasStruktur(), lasStruktur().amnen[0].id, undefined, false)!.a;
    expect(teori(plan).slice(0, 2)).toEqual(['10.1 Former av kol', '7.1 Kolatomen']);   // 7.2 bortvald; laborationerna (halvklass) räknas inte
    expect(plan.some((r) => r.lektion.avsnitt === '7.2 Kolväten')).toBe(false);
    // 🧩 Kursernas ordning visar kapitelpanelen med den nya följden (Del 280: under 🧰 Planeringsverktyg)
    lektionsplanMedVerktyg(host);
    expect(host.textContent).toContain('📚 Kapitlens ordning');
    // Del 230 · Ordningen i 👨‍👩‍👧 Pedagogisk planering ÄR planeringens ordning: flyttas kap 7 först där, följer lektionsplanen med
    act(() => { knapp(host, '👨‍👩‍👧 Pedagogisk planering').click(); });
    skriv(input(host, 'Planeringens omfång'), '7.1, 10.1');
    const ppRuta = host.querySelector('[aria-label="Pedagogisk planering"]')!;
    expect([...ppRuta.querySelectorAll('li')].map((li) => li.textContent?.slice(0, 6))).toEqual(['Kap 10', 'Kap 7 ']);
    act(() => { ppRuta.querySelector<HTMLButtonElement>('[aria-label="Flytta kapitel 7 tidigare"]')!.click(); });
    const planEfter = amnesPlanFor(lasStruktur(), lasStruktur().amnen[0].id, undefined, false)!.a;
    expect(teori(planEfter)[0]).toBe('7.1 Kolatomen');
    expect(lasStruktur().amnen[0].kursOrdning?.[0]).toBe('7:7.1');   // sparas på ämnet (☁), inte i boken
    // Del 234 · Finns en planering följer dokumentet den — ingen "skapa planering"-kryssruta, och knappen är bara nedladdning
    const ppDialog = host.querySelector('[aria-label="Pedagogisk planering"]')!;
    expect(ppDialog.textContent).toContain('Dokumentet följer klassens planering');
    expect(input(host, 'Skapa planeringen i appen')).toBeNull();
    expect(knapp(host, '📄 Ladda ner Word')).toBeTruthy();
    act(() => { knapp(host, 'Avbryt').click(); });
    // Del 229 · 🎬 Filmer: Binogi-förslag per delkapitel ur katalogen, läggs på lektionen med ett klick
    act(() => { knapp(host, '🎬 Filmer').click(); });
    expect(host.textContent).toContain('🎬 Binogi-förslag per delkapitel');
    act(() => { knapp(host, 'Kapitel 7 Organisk kemi').click(); });
    const binogiRuta = host.querySelector('.binogi-forslag')!;
    expect(binogiRuta.textContent).toContain('▶ Kolväten');          // 7.2 bortvald ur planen men kvar i boken → förslag ur Binogis katalog
    expect(binogiRuta.textContent).toContain('ingen lektion i planen');   // 7.2 är bortvald
    act(() => { knapp(host, 'Kapitel 10 Kol och förbränning').click(); });
    expect(binogiRuta.textContent).toContain('▶ Grundämnet kol');
    expect(binogiRuta.textContent).toContain('finns redan');          // den film som lades på vid skapandet
    // Ytterligare förslag läggs på lektionen med ett klick
    const forslag = [...binogiRuta.querySelectorAll('button')].find((b) => b.textContent?.startsWith('+ på lektion')) as HTMLButtonElement | undefined;
    if (forslag !== undefined) {
      act(() => { forslag.click(); });
      const filmer = lasStruktur().lektionsplaner.flatMap((p) => p.filmer ?? []).filter((f) => f.includes('https://app.binogi.se/l/'));
      expect(filmer.length).toBeGreaterThan(binogiVidSkapande.length);
    }
  });

  it('lärare kopplas till tjänsten och får härlett schema; ämnen planeras utan lärare', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027');
    act(() => { knapp(host, '2026/2027').click(); });
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { knapp(host, 'Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { knapp(host, '8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); }); // default måndag 08:10 — inget bokval, ingen lärare
    expect(lasStruktur().amnen).toHaveLength(1);

    // Lärare läggs till och kopplas — schemat härleds ur ämnespasset
    act(() => { treeKnapp(host, '➕ Lägg till lärare').click(); });
    skriv(input(host, 'Lärarens namn'), 'Mattias');
    skriv(input(host, 'Signatur'), 'MT');
    act(() => { knapp(host, '➕ Lägg till lärare').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    valj(select(host, 'Lärare för tjänsten'), lasStruktur().larare[0].id);
    act(() => { treeKnapp(host, '🧑‍🏫 Mattias').click(); });
    expect(host.textContent).toContain('Måndag');
    expect(host.textContent).toContain('08:10–09:10');
    expect(host.textContent).toContain('8B');
  });

  it('ämne utan giltigt pass kan inte skapas — knappen är låst tills schema angetts', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027');
    act(() => { knapp(host, '2026/2027').click(); });
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { knapp(host, 'Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { knapp(host, '8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    skriv(input(host, 'Slut pass 1'), '07:00'); // start 08:10 > slut ⇒ ogiltigt
    expect(knapp(host, '➕ Lägg till ämne').disabled).toBe(true);
    skriv(input(host, 'Slut pass 1'), '09:10');
    expect(knapp(host, '➕ Lägg till ämne').disabled).toBe(false);
  });

  it('bokpanelen visar sidregister-data, begrepp och flipp-resurser per kapitel', async () => {
    const host = render();
    await importeraBok(host);
    act(() => { treeKnapp(host, '📗 Matematik Y').click(); });
    expect(host.textContent).toContain('s. 10–15');       // kapitlets sidspann
    expect(host.textContent).toContain('täljare, nämnare');
    act(() => { knapp(host, 'Öppna').click(); });
    expect(host.textContent).toContain('Flippat klassrum');
    // Film läggs till i kapitlets öppna filmlista
    skriv(input(host, 'Filmtitel'), 'Bråk — introduktion');
    skriv(input(host, 'Filmlänk'), 'https://example.com/brak');
    act(() => { knapp(host, '➕ Film').click(); });
    expect(lasStruktur().bocker[0].kapitel[0].resurser.filmer).toEqual([
      { titel: 'Bråk — introduktion', url: 'https://example.com/brak' },
    ]);
  });
});

describe('Lektionskort i planeringen', () => {
  it('klick på planeringsrad öppnar kort med tavelrubrik, BAM-tider, Socrative-rum, nivåer och begrepp', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    act(() => { knapp(host, '2026/2027').click(); });
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { knapp(host, 'Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });   // default Socrative-rum: Matte8B
    act(() => { knapp(host, '8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });

    // Öppna första radens lektionskort
    const rad = [...host.querySelectorAll('table.plan tbody tr')][0] as HTMLTableRowElement;
    act(() => { rad.click(); });
    const kort = host.querySelector('[data-testid="lektionskort"]')!;
    expect(kort.textContent).toContain('Matematik 09:00–10:00');          // tavelrubriken
    expect(kort.textContent).toContain('Läxförhör');
    expect(kort.textContent).toContain('Matte8BB');                        // Socrative-rum per klass
    expect(kort.textContent).toContain('09:50–10:00');                     // exit ticket-tid
    expect(kort.textContent).toContain('ETT – introduktion');              // bokens nivånamn
    expect(kort.textContent).toContain('minimum: ETT');                    // del 1
    expect(kort.textContent).toContain('täljare');                         // delkapitlets begrepp
    expect(kort.textContent).toContain('laddas upp i Teams');              // Del 263: inlämningar görs i Teams
    expect(kort.textContent).not.toContain('Classroom');
    // Del 2-raden: minimum TVÅ
    act(() => { rad.click(); });                                           // stäng
    const rad2 = [...host.querySelectorAll('table.plan tbody tr')][1] as HTMLTableRowElement;
    act(() => { rad2.click(); });
    expect(host.querySelector('[data-testid="lektionskort"]')!.textContent).toContain('minimum: TVÅ');
  });
});

describe('Spara-knappar och automatisk nästa veckodag', () => {
  async function tillKlass(host: HTMLElement) {
    skapaSkolar(host, '2026/2027');
    act(() => { knapp(host, '2026/2027').click(); });
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { knapp(host, 'Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { knapp(host, '8B').click(); });
  }

  it('➕ Pass hoppar till nästa veckodag med samma tider; fredag slår om till måndag', async () => {
    const host = render();
    await tillKlass(host);
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Pass').click(); });          // mån → tis
    expect(select(host, 'Veckodag pass 2').value).toBe('2');
    expect(input(host, 'Start pass 2').value).toBe('09:00'); // tider kopieras
    valj(select(host, 'Veckodag pass 2'), '5');
    act(() => { knapp(host, '➕ Pass').click(); });          // fre → mån (omslag)
    expect(select(host, 'Veckodag pass 3').value).toBe('1');
  });

  it('elever läggs till med grupp; elevens lektioner följer gruppen', async () => {
    const host = render();
    await tillKlass(host);
    // Halvklassämne: Biologi med Grupp A (tis) och Grupp B (tor)
    valj(select(host, 'Ämne'), 'Biologi');
    valj(select(host, 'Veckodag pass 1'), '2');
    valj(select(host, 'Veckodag pass 2'), '4');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '8B').click(); });        // tillbaka till klassen
    skriv(input(host, 'Elevens namn'), 'Alva');
    act(() => { knapp(host, '➕ Lägg till elev').click(); });     // Grupp A
    skriv(input(host, 'Elevens namn'), 'Bo');
    valj(select(host, 'Grupp för ny elev'), 'B');
    act(() => { knapp(host, '➕ Lägg till elev').click(); });
    expect(lasStruktur().elever.map((e) => `${e.namn}:${e.grupp}`)).toEqual(['Alva:A', 'Bo:B']);
    expect(host.textContent).toContain('Grupp A: 1 · Grupp B: 1');
    // Alvas schema: tisdag (Grupp A), rum Biologi8BA
    const visa = [...host.querySelectorAll('button[title="Visa elevens lektioner"]')][0] as HTMLButtonElement;
    act(() => { visa.click(); });
    expect(host.textContent).toContain('Tisdag');
    expect(host.textContent).toContain('Biologi8BB');
    expect(host.textContent).not.toContain('Torsdag 08:10');
    // Byt Alva till Grupp B — schemat följer med
    valj(select(host, 'Grupp för Alva'), 'B');
    act(() => { visa.click(); }); act(() => { visa.click(); });
    expect(host.textContent).toContain('Biologi8BB');
  });

  it('ämnets schema redigeras, sparas uttryckligen och planeringen räknas om', async () => {
    const host = render();
    await tillKlass(host);
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    expect(host.textContent).toContain('2026-08-19');            // onsdag
    // Schemat redigeras i 🗓 Schema-fliken
    act(() => { knapp(host, '🗓 Schema').click(); });
    valj(select(host, 'Veckodag pass 1'), '4');
    expect(host.textContent).toContain('osparade ändringar');
    expect(lasStruktur().amnen[0].schema[0].dag).toBe(3);
    // Spara — kvitto + omräknade datum
    act(() => { knapp(host, '💾 Spara schema').click(); });
    expect(lasStruktur().amnen[0].schema[0].dag).toBe(4);
    expect(host.textContent).toContain('✓ Sparat!');
    act(() => { knapp(host, '📝 Lektionsplan').click(); });
    expect(host.textContent).toContain('2026-08-20');            // torsdag
    expect(host.textContent).not.toContain('2026-08-19');
  });
});

describe('Skolår: redigering och unika namn', () => {
  it('valt skolår kan redigeras och sparas; dubblettnamn avvisas', async () => {
    const host = render();
    skapaSkolar(host, 'Läsåret 2026/2027');
    // Dubblettnamn vid tillägg avvisas med svenskt fel
    skapaSkolar(host, 'läsåret 2026/2027');
    expect(host.textContent).toContain('finns redan');
    expect(lasStruktur().skolar).toHaveLength(1);
    // Redigera valt skolår
    act(() => { treeKnapp(host, 'Läsåret 2026/2027').click(); });
    skriv(input(host, 'Redigera skolårets namn'), 'Läsåret 2027/2028');
    skriv(input(host, 'Redigera slut'), '2028-06-09');
    expect(host.textContent).toContain('osparade ändringar');
    act(() => { knapp(host, '💾 Spara skolår').click(); });
    expect(host.textContent).toContain('✓ Sparat!');
    expect(lasStruktur().skolar[0]).toMatchObject({ namn: 'Läsåret 2027/2028', slut: '2028-06-09' });
  });
});

describe('Halvklassämne i planeringen', () => {
  it('Biologi får Grupp A- och B-scheman, två planeringar och gruppmärkta lektionskort', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    act(() => { knapp(host, '2026/2027').click(); });
    await importeraBok(host, BIOJSON);
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { knapp(host, 'NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { knapp(host, '8B').click(); });

    valj(select(host, 'Ämne'), 'Biologi');
    expect(host.textContent).toContain('Grupp A');
    expect(host.textContent).toContain('Biologi8BB');
    valj(select(host, 'Veckodag pass 1'), '2');            // Grupp A: tisdag
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    valj(select(host, 'Veckodag pass 2'), '4');    // Grupp B: torsdag
    skriv(input(host, 'Start pass 2'), '13:00');
    skriv(input(host, 'Slut pass 2'), '14:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });

    const amne = lasStruktur().amnen[0];
    expect(amne).toMatchObject({ namn: 'Biologi', halvklass: true });
    expect(amne.schemaB).toEqual([{ dag: 4, start: '13:00', slut: '14:00' }]);
    // Ämnespanelens bokval visar endast ämnets böcker — Biologi 8, inte Matematik Y.
    valj(select(host, 'Bok för ämnet'), 'gleerups-biologi-8');
    expect(host.textContent).toContain('Grupp A');
    expect(host.textContent).toContain('2026-08-18');       // tisdag (Grupp A)
    expect(host.textContent).toContain('2026-08-20');       // torsdag (Grupp B)
    // EN sammanslagen tabell — en klass, gemensam planering; grupprader märkta med chip
    const tabeller = [...host.querySelectorAll('table.plan')];
    expect(tabeller).toHaveLength(1);
    expect(host.textContent).toContain('en klass, gemensam planering');
    const radB = [...tabeller[0].querySelectorAll('tbody tr')]
      .find((tr) => tr.textContent!.includes('Grupp B')) as HTMLTableRowElement;
    act(() => { radB.click(); });
    const kort = host.querySelector('[data-testid="lektionskort"]')!;
    expect(kort.textContent).toContain('Grupp B');
    expect(kort.textContent).toContain('Biologi8BB');
    expect(kort.textContent).toContain('13:50–14:00');
  });
});

describe('Bokväljaren filtreras per ämne', () => {
  it('Matematik-ämnet ser bara matteböcker och Biologi-ämnet bara biologiböcker', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    act(() => { knapp(host, '2026/2027').click(); });
    await importeraBok(host);                 // Matematik Y (Matematik)
    await importeraBok(host, BIOJSON);        // Biologi 8 (Biologi)
    skriv(input(host, 'Tjänstens namn'), 'Ma/NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma/NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });

    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });

    // Ämnespanelen för Matematik: endast matteboken bland alternativen
    const val = () => [...select(host, 'Bok för ämnet').querySelectorAll('option')].map((o) => o.getAttribute('value'));
    expect(val()).toEqual(['', 'liber-matematik-y']);

    // Biologi (halvklass): endast biologiboken
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Biologi');
    valj(select(host, 'Veckodag pass 1'), '2');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    valj(select(host, 'Veckodag pass 2'), '4');
    skriv(input(host, 'Start pass 2'), '13:00');
    skriv(input(host, 'Slut pass 2'), '14:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    expect(val()).toEqual(['', 'gleerups-biologi-8']);
  });
});

describe('Kalenderutskrift och Planering-huvudfliken', () => {
  async function medPlanering2(host: HTMLElement) {
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
  }

  it('🖨 Skriv ut månader visar en sida per månad i skolåret', async () => {
    const host = render();
    await medPlanering2(host);
    act(() => { knapp(host, '📆 Kalender').click(); });
    act(() => { knapp(host, '🖨 Skriv ut (månader/veckor)').click(); });
    const sidor = [...host.querySelectorAll('.kal-utskrift-sida')];
    expect(sidor).toHaveLength(11);                        // aug 2026 – jun 2027
    expect(sidor[0].textContent).toContain('augusti 2026');
    expect(sidor[10].textContent).toContain('juni 2027');
    expect(sidor[0].querySelector('.mgrid')).not.toBeNull();
    act(() => { knapp(host, 'Stäng').click(); });
    expect(host.querySelector('.kal-utskrift')).toBeNull();
  });

  it('📋 Planering-fliken visar ämnena som ikonflikar (Del 138) och hela planeringsvyn', async () => {
    const host = render();
    await medPlanering2(host);
    act(() => { knapp(host, '📋 Planering').click(); }); lektionsplanMedVerktyg(host);
    const flikar = [...host.querySelectorAll('[role="tablist"][aria-label="Planera ämne"] [role="tab"]')];
    expect(flikar.map((f) => f.textContent)).toEqual(['Matematik8B']);
    expect(flikar[0].getAttribute('aria-selected')).toBe('true');
    expect(flikar[0].querySelector('svg')).not.toBeNull();           // ämnesikon (π)
    expect(host.querySelector('select[aria-label="Planera ämne"]')).toBeNull();   // rullgardinen är borta
    expect(host.textContent).toContain('🧭 Detaljplanering');
    expect(host.querySelector('table.plan')).not.toBeNull();
  });

  it('Del 138: 💾 Spara planering (nytt namn → ny version → ersätt) och 📂 Hämta öppnar en sparad version', async () => {
    const host = render();
    await medPlanering2(host);
    act(() => { knapp(host, '📋 Planering').click(); }); lektionsplanMedVerktyg(host);
    const amneId = lasStruktur().amnen[0].id;
    expect(JSON.parse(localStorage.getItem('cp.planeringAmne') ?? '""')).toBe('');   // inget val gjort än

    // Spara som nytt namn (förslag ur ämne · klass · bok)
    act(() => { knapp(host, '💾 Spara').click(); });
    const namn = input(host, 'Namn på planering');
    expect(namn.value).toBe('Matematik 8B · Matematik Y');
    expect(host.querySelector('[role="dialog"][aria-label="Spara planeringen"]')!.textContent).toContain('Spara som nytt namn');
    skriv(namn, 'Höstplanering');
    act(() => { dialogKnapp(host, 'Spara').click(); });
    expect(lasStruktur().sparadePlaneringar!.map((p) => `${p.namn} v${p.version}`)).toEqual(['Höstplanering v1']);
    expect(host.querySelector('[role="dialog"]')).toBeNull();

    // Samma namn igen: standard är Ny version → v2; Ersätt finns som val
    act(() => { knapp(host, '💾 Spara').click(); });
    expect(input(host, 'Namn på planering').value).toBe('Höstplanering');
    const dialog = host.querySelector('[role="dialog"][aria-label="Spara planeringen"]')!;
    expect(dialog.textContent).toContain('Ny version'); expect(dialog.textContent).toContain('→ v2');
    expect(dialog.textContent).toContain('Ersätt version');
    act(() => { dialogKnapp(host, 'Spara').click(); });
    expect(lasStruktur().sparadePlaneringar!.map((p) => p.version)).toEqual([1, 2]);

    // Ersätt v2
    act(() => { knapp(host, '💾 Spara').click(); });
    act(() => { [...host.querySelectorAll<HTMLInputElement>('input[name="sparlage"]')][1].click(); });
    valj(select(host, 'Version att ersätta'), lasStruktur().sparadePlaneringar![1].id);
    act(() => { dialogKnapp(host, 'Ersätt').click(); });
    expect(lasStruktur().sparadePlaneringar!.map((p) => p.version)).toEqual([1, 2]);

    // Hämta: listan visar båda versionerna; Öppna gör den till aktiv planering (ny aktiv version)
    act(() => { knapp(host, '📂 Hämta').click(); });
    const poster = [...host.querySelectorAll('.sparameny-post')];
    expect(poster.map((p) => p.querySelector('b')?.textContent)).toEqual(['Höstplanering v2', 'Höstplanering v1']);
    expect(poster[0].textContent).toContain('Matematik Y');
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    act(() => { [...poster[1].querySelectorAll('button')].find((b) => b.textContent === 'Öppna')!.click(); });
    const aktiv = lasStruktur().planeringar.find((p) => p.amneId === amneId)!;
    expect(aktiv.namn).toBe('Höstplanering v1'); expect(aktiv.version).toBe(2);
    expect(lasStruktur().planeringsarkiv).toHaveLength(1);
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });

  it('egna rader: ett prov infogas i planeringen och bokens lektioner skjuts framåt', async () => {
    const host = render();
    await medPlanering2(host);
    act(() => { knapp(host, '📋 Planering').click(); }); lektionsplanMedVerktyg(host);
    const fore = [...host.querySelectorAll('table.plan tbody tr')].length;
    valj(select(host, 'Radtyp'), 'prov');
    skriv(input(host, 'Radrubrik'), 'Prov i Tal');
    valj(select(host, 'Radposition'), '1');                // före lektion 2
    skriv(input(host, 'Radbeskrivning'), 'Kapitel 1');
    act(() => { knapp(host, '+ Infoga rad').click(); });
    const rader = [...host.querySelectorAll('table.plan tbody tr')];
    expect(rader).toHaveLength(fore + 1);
    expect(rader[1].textContent).toContain('Prov i Tal');
    // Raden ligger kvar i strukturen och kan tas bort
    expect(lasStruktur().amnen[0].egnaRader).toHaveLength(1);
    act(() => { knapp(host, '✕').click(); });
    expect(lasStruktur().amnen[0].egnaRader).toHaveLength(0);
    expect([...host.querySelectorAll('table.plan tbody tr')]).toHaveLength(fore);
  });
});

describe('Stödpass (Ma/NO-stöd)', () => {
  it('läggs till på tjänsten, hänvisas i uppgiftsreglerna och syns i kalendern', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'MatTe');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 MatTe').click(); });

    // Lägg till stödpasset på tjänsten (torsdag 15:00–16:00 är förvalt)
    act(() => { knapp(host, '+ Lägg till stödpass').click(); });
    expect(lasStruktur().tjanster[0].stodPass).toEqual([
      { id: expect.any(String) as unknown as string, namn: 'Ma/NO-stöd', dag: 4, start: '15:00', slut: '16:00' },
    ]);
    expect(host.textContent).toContain('Ma/NO-stöd — Torsdag 15:00–16:00');

    // Klass + ämne + planering → uppgiftsreglerna hänvisar till stödpasset
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    act(() => { knapp(host, '✏ Uppgifter').click(); });
    expect(host.querySelector('.regel')!.textContent).toContain('Ma/NO-stöd');
    expect(host.querySelector('.regel')!.textContent).toContain('torsdag 15:00–16:00');

    // Kalendern visar stödtiden
    act(() => { knapp(host, '📆 Kalender').click(); });
    act(() => { knapp(host, 'Månad').click(); });
    expect(host.querySelector('.panel')!.textContent).toContain('Ma/NO-stöd');
  });
});

describe('Stödämnen (fri planering)', () => {
  it('Ma/NO-stöd läggs till som ämne, planeras utan bok och detaljplaneras', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'MatTe');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 MatTe').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });

    valj(select(host, 'Ämne'), 'Ma/NO-stöd');
    valj(select(host, 'Veckodag pass 1'), '4');
    skriv(input(host, 'Start pass 1'), '15:00');
    skriv(input(host, 'Slut pass 1'), '16:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    expect(lasStruktur().amnen[0].namn).toBe('Ma/NO-stöd');
    expect(lasStruktur().amnen[0].halvklass).not.toBe(true);  // helklass — öppet för alla

    act(() => { treeKnapp(host, '📖 Ma/NO-stöd').click(); });
    expect(host.textContent).toContain('Fri planering');
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    // Fri bok skapad och kopplad; ett tillfälle per torsdag
    expect(lasStruktur().bocker.some((b) => b.id.startsWith('fri-'))).toBe(true);
    const rader = [...host.querySelectorAll('table.plan tbody tr')];
    expect(rader.length).toBeGreaterThan(30);
    expect(rader[0].textContent).toContain('Tillfälle 1');
    expect(rader[0].textContent).toContain('2026-08-20');     // första torsdagen

    // Detaljplanering: genomgångstexten kan redigeras fritt
    act(() => { knapp(host, '🧭 Detaljplanering').click(); });
    expect(host.textContent).toContain('Tillfälle 1');
  });
});

describe('Tema, kapitelheader och avklarat-kryss', () => {
  it('temat sparas i localStorage och sätts på body', async () => {
    const host = render();
    expect(document.body.dataset.tema).toBe('varm');
    valj(select(host, 'Färgtema'), 'klassisk');
    expect(document.body.dataset.tema).toBe('klassisk');
    expect(window.localStorage.getItem('classroom-planner.studio.tema')).toBe('klassisk');
    valj(select(host, 'Färgtema'), 'varm');
  });

  it('kapitelheadern visar aktuellt kapitel och kryssen räknas som avklarade', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-18T07:00:00Z'));
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)

    const header = host.querySelector('.kap-header')!;
    expect(header.textContent).toContain('Kapitel 1');            // testbokens kapitel
    // Del 280: avklarad = datumet har passerat eller avbockad — tisdag 18/8 har ingen lektion varit än
    expect(header.textContent).toMatch(/0\/\d+ avklarade totalt/);

    // Kryssa första lektionen som klar → overlay sätts och headern räknar upp
    const kryss = host.querySelector('input[aria-label="Lektion 1 avklarad"]') as HTMLInputElement;
    act(() => { kryss.click(); });
    expect(lasStruktur().lektionsplaner.some((lp) => lp.klar === true)).toBe(true);
    expect(host.querySelector('.kap-header')!.textContent).toContain('1/');
    expect(host.querySelector('table.plan tbody tr')!.className).toContain('klar');
    vi.useRealTimers();
  });
});

describe('Veckoutskrift och versionerade planeringar', () => {
  it('utskriftsläget kan växla till en vecka per sida', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    act(() => { knapp(host, '📆 Kalender').click(); });
    act(() => { knapp(host, '🖨 Skriv ut (månader/veckor)').click(); });
    act(() => { knapp(host, 'Veckor').click(); });
    const sidor = [...host.querySelectorAll('.kal-utskrift-sida')];
    expect(sidor.length).toBeGreaterThan(40);                 // en vecka per sida
    expect(sidor[0].textContent).toContain('vecka');
    expect(sidor[0].querySelector('.schema')).not.toBeNull(); // veckorutnätet
  });

  it('↻ Uppdatera planering arkiverar den gamla; ↩ Återställ tar tillbaka den', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    lektionsplanMedVerktyg(host);   // Del 280: knappen ligger under 🧰 Planeringsverktyg
    act(() => { knapp(host, '➕ Spara ny planeringsversion').click(); });
    act(() => { knapp(host, '✔ Spara ny planeringsversion').click(); });

    expect(lasStruktur().planeringar[0].version).toBe(2);
    expect(lasStruktur().planeringsarkiv).toHaveLength(1);
    expect(host.textContent).toContain('🗂 Tidigare planeringsversioner');
    expect(host.textContent).toContain('v1 (');
    act(() => { knapp(host, '↩ Återställ').click(); });
    expect(lasStruktur().planeringar[0].version).toBe(1);
    expect(lasStruktur().planeringsarkiv![0].version).toBe(2);
  });
});

describe('Vänstermeny, tjänstöversikt och årsöversikt', () => {
  async function byggUpp(host: HTMLElement) {
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'Ma åk 8');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma åk 8').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
  }

  it('vänstermenyn listar skolår, tjänster, böcker och lärare med Lägg till-knappar', async () => {
    const host = render();
    await byggUpp(host);
    const tree = host.querySelector('.tree')!;
    expect(tree.textContent).toContain('SKOLÅR');
    expect(tree.textContent).toContain('TJÄNSTER');
    expect(tree.textContent).toContain('BÖCKER');
    expect(tree.textContent).toContain('LÄRARE');
    expect(tree.textContent).toContain('➕ Lägg till skolår');
    expect(tree.textContent).toContain('➕ Lägg till bok');
    expect(tree.textContent).toContain('➕ Lägg till lärare');
    expect(tree.textContent).toContain('💼 Ma åk 8');
    expect(tree.textContent).toContain('📗 Matematik Y');
  });

  it('tjänstöversikten visar klasser med ämnen, bok och planeringsstatus', async () => {
    const host = render();
    await byggUpp(host);
    act(() => { treeKnapp(host, '💼 Ma åk 8').click(); });
    const panel = host.querySelector('.panel')!;
    expect(panel.textContent).toContain('Klasser och ämnen');
    expect(panel.textContent).toContain('8B');
    expect(panel.textContent).toContain('Matematik');
    expect(panel.textContent).toContain('Matematik Y');
    expect(panel.textContent).toContain('ej skapad');       // bok kopplad men ingen planering än
    // Öppna ämnet via tjänstöversikten och skapa planering
    act(() => { knapp(host, 'Öppna / planera →').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    act(() => { treeKnapp(host, '💼 Ma åk 8').click(); });
    expect(host.querySelector('.panel')!.textContent).toContain('✓ planerad');
  });

  it('årsöversikten visar kapitelkort och lektionsregler för ämnet', async () => {
    const host = render();
    await byggUpp(host);
    act(() => { knapp(host, '📊 Årsöversikt').click(); });
    const panel = host.querySelector('.panel')!;
    expect(panel.textContent).toContain('Årsöversikt — Matematik Y');
    expect(panel.textContent).toContain('Kapitel 1');
    expect(panel.textContent).toContain('begrepp');
    expect(panel.textContent).toContain('Lektionsregler');
    expect(panel.textContent).toContain('Läxförhör via Socrative');
    expect(panel.textContent).toContain('ETT');              // bokens nivånamn i reglerna
  });
});

describe('Kalender', () => {
  async function medPlanering(host: HTMLElement) {
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
  }

  it('kalendervyn visar månadsrutnät med lektioner och kapitelfärgförklaring', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-26T10:00:00Z'));
    const host = render();
    await medPlanering(host);
    act(() => { knapp(host, '📆 Kalender').click(); });
    act(() => { knapp(host, 'Månad').click(); });
    const panel = host.querySelector('.panel')!;
    expect(panel.textContent).toContain('📆 Kalender');
    expect(panel.querySelector('.mgrid')).not.toBeNull();
    // Lektionen ligger onsdag; en händelsechip finns i rutnätet
    expect([...panel.querySelectorAll('.kh')].length).toBeGreaterThan(0);
    expect(panel.textContent).toContain('1.1 Bråk');
    expect(panel.textContent).toContain('Ämne (bakgrund)');
    expect(panel.textContent).toContain('Klass (färg)');
  });

  it('lägena Vecka och Läsår renderar; klassfiltret finns', async () => {
    const host = render();
    await medPlanering(host);
    act(() => { knapp(host, '📆 Kalender').click(); });
    act(() => { knapp(host, 'Läsår').click(); });
    expect(host.querySelector('.lasar-grid')).not.toBeNull();
    expect([...host.querySelectorAll('.minimanad')].length).toBe(11); // aug–jun
    act(() => { knapp(host, 'Vecka').click(); });
    expect(host.querySelector('.schema')).not.toBeNull();       // veckoschema-rutnät
    // Filterknappar (klass + ämne) finns
    expect([...host.querySelectorAll('.chipbtn')].some((b) => b.textContent === 'Alla klasser')).toBe(true);
    expect([...host.querySelectorAll('.chipbtn')].some((b) => b.textContent === 'Alla ämnen')).toBe(true);
    expect([...host.querySelectorAll('.chipbtn')].some((b) => b.textContent === '8B')).toBe(true);
  });
})

describe('Veckoschema och schemakonflikter', () => {
  async function tvaAmnenSammaTid(host: HTMLElement) {
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    // Ämne 1: Matematik onsdag 09:00–10:00
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
  }

  it('veckovyn ritar ett schema-rutnät med lektionen på rätt dagkolumn', async () => {
    // Datumberoende: kalendern öppnar på 'aktuell' vecka/månad — frys klockan i skolåret
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-26T10:00:00Z'));
    const host = render();
    await tvaAmnenSammaTid(host);
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    act(() => { knapp(host, '📆 Kalender').click(); });
    // Default vecka-läge; navigera till skolårets start (aug) via schemat
    expect(host.querySelector('.schema')).not.toBeNull();
    // Onsdagskolumnen ska ha en lektionsruta
    expect([...host.querySelectorAll('.sch-lekt')].length).toBeGreaterThan(0);
    expect(host.textContent).toContain('1.1 Bråk');
  });

  it('att lägga ett ämne på samma tid kräver två varningar innan det går igenom', async () => {
    const host = render();
    await tvaAmnenSammaTid(host);          // Matematik ons 09:00–10:00 finns
    act(() => { treeKnapp(host, '👥 8B').click(); });
    // Ämne 2: Fysik samma tid (ons 09:00–10:00) → halvklass, båda grupperna krockar
    valj(select(host, 'Ämne'), 'Fysik');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    valj(select(host, 'Veckodag pass 2'), '3');
    skriv(input(host, 'Start pass 2'), '09:00');
    skriv(input(host, 'Slut pass 2'), '10:00');
    // Klick 1: varning 1/2, inget skapat
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    expect(host.textContent).toContain('Krock med redan lagd lektion');
    expect(host.textContent).toContain('(1/2)');
    expect(lasStruktur().amnen.filter((a) => a.namn === 'Fysik')).toHaveLength(0);
    // Klick 2: varning 2/2, fortfarande inget skapat
    act(() => { knapp(host, '⚠ Lägg till ändå (1/2)').click(); });
    expect(host.textContent).toContain('(2/2)');
    expect(lasStruktur().amnen.filter((a) => a.namn === 'Fysik')).toHaveLength(0);
    // Klick 3: skapas trots krock
    act(() => { knapp(host, '⚠ Lägg till ändå (2/2)').click(); });
    expect(lasStruktur().amnen.filter((a) => a.namn === 'Fysik')).toHaveLength(1);
  });

  it('annan tid ger ingen varning', async () => {
    const host = render();
    await tvaAmnenSammaTid(host);
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');   // helklass, torsdag → ingen krock
    valj(select(host, 'Veckodag pass 1'), '4');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    expect(host.textContent).not.toContain('Krock');
    expect(lasStruktur().amnen).toHaveLength(2);
  });
})

describe('Fritt schemaförval, veckonummer och dolda helgdagar', () => {
  it('nytt ämnes förval undviker en redan upptagen tid i klassen', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    // Lägg matte måndag 08:10 (förvalet)
    valj(select(host, 'Ämne'), 'Matematik');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    // Nästa nya ämne: förvalet får INTE vara måndag 08:10 igen (upptaget)
    act(() => { treeKnapp(host, '👥 8B').click(); });
    const dag = select(host, 'Veckodag pass 1').value;
    const start = input(host, 'Start pass 1').value;
    expect(!(dag === '1' && start === '08:10')).toBe(true);
  });

  it('månadskalendern visar veckonummer och döljer röda dagar', async () => {
    // Datumberoende: kalendern öppnar på 'aktuell' vecka/månad — frys klockan i skolåret
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-26T10:00:00Z'));
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    // temadag så vi vet att skolans dagar ändå syns
    act(() => { treeKnapp(host, '📅 2026/2027').click(); });
    skrivArea(host.querySelector('textarea[aria-label="Kalendariumtext"]')!, '2026-12-01 Temadag');
    act(() => { knapp(host, 'Lägg till från text').click(); });
    act(() => { knapp(host, '📆 Kalender').click(); });
    act(() => { knapp(host, 'Månad').click(); });
    // bläddra till december 2026 (från augusti: 4 steg framåt)
    for (let i = 0; i < 4; i++) act(() => { knapp(host, '▶').click(); });
    const panel = host.querySelector('.panel')!;
    expect(panel.textContent).toContain('december 2026');
    expect(panel.querySelector('.mgrid.vecko')).not.toBeNull();          // veckonummerkolumn finns
    expect([...panel.querySelectorAll('.mgrid-vk')].length).toBeGreaterThan(0);
    expect(panel.textContent).toContain('Temadag');                       // skolans dag syns
    expect(panel.textContent).not.toContain('Juldagen');                  // röd dag döljs
    expect(panel.textContent).not.toContain('Annandag jul');
  });
})

describe('NO+Tk blockkurs och kalenderfärger', () => {
  async function noKlass(host: HTMLElement) {
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
  }

  it('NO+Tk skapar fyra länkade delämnen i vald ordning med block-position', async () => {
    const host = render();
    await noKlass(host);
    valj(select(host, 'Ämne'), 'NO+Tk');
    // schema (halvklass): Grupp A tis, Grupp B tor
    valj(select(host, 'Veckodag pass 1'), '2');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    valj(select(host, 'Veckodag pass 2'), '4');
    skriv(input(host, 'Start pass 2'), '09:00');
    skriv(input(host, 'Slut pass 2'), '10:00');
    // Ordning: sätt block 1 = Kemi (byter plats med Biologi)
    valj(select(host, 'NO-block 1'), 'Kemi');
    act(() => { knapp(host, '➕ Skapa NO+Tk (fyra block)').click(); });
    const amnen = lasStruktur().amnen.filter((x) => x.noGrupp !== undefined);
    expect(amnen).toHaveLength(4);
    expect(amnen.every((x) => x.halvklass === true)).toBe(true);
    const iOrder = amnen.slice().sort((x, y) => (x.noOrder ?? 0) - (y.noOrder ?? 0)).map((x) => x.namn);
    expect(iOrder[0]).toBe('Kemi');                       // block 1 = Kemi
    expect(new Set(iOrder)).toEqual(new Set(['Biologi', 'Fysik', 'Kemi', 'Teknik']));
  });

  it('ämnespanelen visar NO-block och varnar när boken är för lång för budgeten', async () => {
    const host = render();
    await noKlass(host);
    valj(select(host, 'Ämne'), 'NO+Tk');
    valj(select(host, 'Veckodag pass 1'), '2');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    valj(select(host, 'Veckodag pass 2'), '4');
    skriv(input(host, 'Start pass 2'), '09:00');
    skriv(input(host, 'Slut pass 2'), '10:00');
    act(() => { knapp(host, '➕ Skapa NO+Tk (fyra block)').click(); });
    // Öppna första delämnet, koppla den korta boken (3 lektioner < budget → ingen varning)
    const forsta = lasStruktur().amnen.filter((x) => x.noGrupp !== undefined).sort((x, y) => (x.noOrder ?? 0) - (y.noOrder ?? 0))[0];
    act(() => { treeKnapp(host, `📖 ${forsta.namn}`).click(); });
    expect(host.querySelector('.panel')!.textContent).toContain('NO+Tk block 1/4');
    act(() => { knapp(host, '🗓 Schema').click(); });      // budget + NO-ordning bor i 🗓-fliken
    expect(host.querySelector('.panel')!.textContent).toContain('budget');
  });

  it('kalendern färgar bakgrund per ämne och klassnamn i egen färg', async () => {
    // Datumberoende: kalendern öppnar på 'aktuell' vecka/månad — frys klockan i skolåret
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-26T10:00:00Z'));
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '2');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    act(() => { knapp(host, '📆 Kalender').click(); });
    const lekt = host.querySelector('.sch-lekt') as HTMLElement;
    expect(lekt).not.toBeNull();
    expect(lekt.style.background).not.toBe('');           // ämnesbakgrund satt
    expect(host.querySelector('.kal-forkl')!.textContent).toContain('Ämne (bakgrund)');
    expect(host.querySelector('.kal-forkl')!.textContent).toContain('Klass (färg)');
  });
})

describe('Inga dubblettämnen, redigerbar NO-ordning, GitHub-panel', () => {
  async function klassMedMatte(host: HTMLElement) {
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
  }

  it('ämnesväljaren döljer ämnen som redan finns i klassen', async () => {
    const host = render();
    await klassMedMatte(host);
    // Lägg Matematik
    valj(select(host, 'Ämne'), 'Matematik');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    // Öppna klassen igen — Matematik ska inte längre vara valbart
    act(() => { treeKnapp(host, '👥 8B').click(); });
    const opts = [...select(host, 'Ämne').options].map((o) => o.value);
    expect(opts).not.toContain('Matematik');
    expect(opts).toContain('Biologi');
  });

  it('NO+Tk försvinner ur listan när ett NO-ämne redan finns, och tvärtom', async () => {
    const host = render();
    await klassMedMatte(host);
    valj(select(host, 'Ämne'), 'Biologi');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    const opts = [...select(host, 'Ämne').options].map((o) => o.value);
    expect(opts).not.toContain('NO+Tk');          // Biologi finns ⇒ NO+Tk döljs
    expect(opts).not.toContain('Biologi');
  });

  it('NO+Tk-ordningen kan redigeras i efterhand från ämnespanelen', async () => {
    const host = render();
    await klassMedMatte(host);
    valj(select(host, 'Ämne'), 'NO+Tk');
    valj(select(host, 'Veckodag pass 1'), '2');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    valj(select(host, 'Veckodag pass 2'), '4');
    skriv(input(host, 'Start pass 2'), '09:00');
    skriv(input(host, 'Slut pass 2'), '10:00');
    act(() => { knapp(host, '➕ Skapa NO+Tk (fyra block)').click(); });
    const forsta = lasStruktur().amnen.filter((x) => x.noGrupp !== undefined).sort((x, y) => (x.noOrder ?? 0) - (y.noOrder ?? 0))[0];
    act(() => { treeKnapp(host, `📖 ${forsta.namn}`).click(); });
    act(() => { knapp(host, '🗓 Schema').click(); });
    // Byt block 1 till Teknik via redigeraren
    valj(select(host, 'Ändra NO-block 1'), 'Teknik');
    act(() => { knapp(host, '💾 Spara ny ordning').click(); });
    const teknik = lasStruktur().amnen.find((x) => x.namn === 'Teknik' && x.noGrupp !== undefined);
    expect(teknik?.noOrder).toBe(0);              // Teknik ligger nu först
  });

  it('GitHub-panelen öppnas från topbaren och har konfigurationsfält', async () => {
    const host = render();
    act(() => { knapp(host, '☁ GitHub').click(); });
    const panel = host.querySelector('.panel')!;
    expect(panel.textContent).toContain('Synka med GitHub');
    expect(input(host, 'GitHub owner')).not.toBeNull();
    expect(input(host, 'GitHub token')).not.toBeNull();
    expect((input(host, 'GitHub repo')).value).toBe('classroom-planner-data');
  });
})

describe('Del 314 · lektionskortet i block (NO)', () => {
  it('tomma block syns inte men kan öppnas; begreppsrum föreslås, fälten sparas när man lämnar dem och flipp-layouten förhandsvisas', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host, BIOJSON);
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Biologi');
    valj(select(host, 'Bok för ämnet'), 'gleerups-biologi-8');
    valj(select(host, 'Veckodag pass 1'), '2');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    valj(select(host, 'Veckodag pass 2'), '4');
    skriv(input(host, 'Start pass 2'), '09:00');
    skriv(input(host, 'Slut pass 2'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    // Öppna lektion 2 (4.2 Fotosyntes) i Grupp A-planeringen
    const rad = [...host.querySelectorAll('table.plan tbody tr')].find((r) => r.textContent?.includes('4.2 Fotosyntes'))!;
    act(() => { (rad as HTMLElement).click(); });
    const kort = () => host.querySelector('[data-testid="lektionskort"]')!;
    const iKortet = (sel: string) => kort().querySelector(sel) as HTMLElement;
    const lamna = (el: Element) => act(() => { el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
    const fyll = (etikett: string, v: string) => { const el = iKortet(`[aria-label="${etikett}"]`) as HTMLInputElement; skriv(el, v); lamna(el); };
    const tomma = () => [...kort().querySelectorAll('[aria-label="Inte ifyllt"] button')].map((b) => b.textContent);
    // Förloppet till vänster, förberedelserna till höger
    expect(iKortet('[aria-label="Lektionens förlopp"]')).not.toBeNull();
    expect(iKortet('aside[aria-label="Inför lektionen"]').textContent).toContain('INFÖR LEKTIONEN');
    // Tomma block syns inte på kortet — de står under Inte ifyllt
    expect(tomma()).toEqual(expect.arrayContaining(['Flippat klassrumÖppna', 'LaborationÖppna', 'MaterialÖppna', 'AnteckningÖppna']));
    expect(iKortet('section[aria-label="Flippat klassrum"]')).toBeNull();
    // Begreppsrummen föreslås i fälten: läxförhör aggregerat Biologi412, exit Biologi42
    act(() => { iKortet('button[aria-label="Ändra Läxförhör"]').click(); });
    expect((iKortet('input[aria-label="Läxförhör · quiz"]') as HTMLInputElement).placeholder).toBe('Biologi412');
    act(() => { iKortet('button[aria-label="Ändra Exit ticket"]').click(); });
    expect((iKortet('input[aria-label="Exit ticket · quiz"]') as HTMLInputElement).placeholder).toBe('Biologi42');
    // Presentationen hör till genomgången
    act(() => { iKortet('button[aria-label="Ändra Genomgång"]').click(); });
    fyll('Presentation', 'Fotosyntes.pptx');
    expect(iKortet('section[aria-label="Genomgång"]').textContent).toContain('Presentation: Fotosyntes.pptx');
    // Öppna flippat klassrum och laborationen ur Inte ifyllt
    act(() => { [...kort().querySelectorAll('[aria-label="Inte ifyllt"] button')].find((b) => b.textContent?.startsWith('Flippat klassrum'))!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    expect(iKortet('section[aria-label="Flippat klassrum"]')).not.toBeNull();
    expect(tomma()).not.toContain('Flippat klassrumÖppna');
    fyll('Kort teoritext', 'Fotosyntesen omvandlar ljus till energi.');
    fyll('Länk till kort film', 'https://binogi.se/fotosyntes');
    fyll('Quiz (namn)', 'Biologi42');
    expect(kort().textContent).toContain('Det här skickas till eleven');
    expect(kort().textContent).toContain('Se filmen');
    act(() => { [...kort().querySelectorAll('[aria-label="Inte ifyllt"] button')].find((b) => b.textContent?.startsWith('Laboration'))!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    fyll('Frågeställning (systematisk undersökning)', 'Hur påverkar ljusmängden fotosyntesens hastighet?');
    const sparad = lasStruktur().lektionsplaner.find((p) => p.presentation === 'Fotosyntes.pptx');
    expect(sparad).toBeDefined();
    expect(sparad?.labFraga).toContain('ljusmängden');
    expect(sparad?.flippFilm).toBe('https://binogi.se/fotosyntes');
    // Återöppning: de ifyllda blocken syns, de tomma ligger kvar under Inte ifyllt
    act(() => { knapp(host, '✕ Stäng').click(); });
    act(() => { (rad as HTMLElement).click(); });
    expect(iKortet('section[aria-label="Flippat klassrum"]').textContent).toContain('Fotosyntesen omvandlar ljus till energi.');
    expect(iKortet('section[aria-label="Laboration"]').textContent).toContain('ljusmängden');
    expect(tomma()).not.toContain('Flippat klassrumÖppna');
    expect(tomma()).toContain('MaterialÖppna');
    // 🗑 Töm lägger blocket under Inte ifyllt igen
    act(() => { iKortet('button[aria-label="Ändra Flippat klassrum"]').click(); });
    act(() => { [...iKortet('section[aria-label="Flippat klassrum"]').querySelectorAll('button')].find((b) => b.textContent === '🗑 Töm')!.click(); });
    expect(iKortet('section[aria-label="Flippat klassrum"]')).toBeNull();
    expect(tomma()).toContain('Flippat klassrumÖppna');
    expect(lasStruktur().lektionsplaner.find((p) => p.presentation === 'Fotosyntes.pptx')?.flippFilm).toBeUndefined();
  });
})

describe('Del 159 · lektionskortet sparas och områden kan döljas', () => {
  it('💾 Spara planering skriver inte över det som ändrats i kortet; ✕ döljer ett område och 🙈-menyn slår på det igen', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host, BIOJSON);
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Biologi');
    valj(select(host, 'Bok för ämnet'), 'gleerups-biologi-8');
    valj(select(host, 'Veckodag pass 1'), '2');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '🧭 Detaljplanering').click(); });
    valj(select(host, 'Välj lektion'), '1');
    const sektion = () => host.querySelector('.detaljflik')!;
    // Ändra genomgången i lektionskortet och presentationen i den detaljerade planeringen
    skrivArea(sektion().querySelector('section.ls-genomgang textarea[aria-label="Genomgång"]')!, 'Fotosyntesen steg för steg');
    skriv(sektion().querySelector('input[aria-label="Presentation"]') as HTMLInputElement, 'Fotosyntes.pptx');
    act(() => { knapp(host, '💾 Spara planering').click(); });
    const lp = () => lasStruktur().lektionsplaner.find((p) => p.lektionsIndex === 1)!;
    expect(lp()).toMatchObject({ genomgang: 'Fotosyntesen steg för steg', presentation: 'Fotosyntes.pptx' });
    expect((sektion().querySelector('section.ls-genomgang textarea') as HTMLTextAreaElement).value).toBe('Fotosyntesen steg för steg');

    // Dölj Läxa och Filmer — de syns inte, menyn listar dem
    expect(host.textContent).toContain('🙈 Dolda områden (0)');
    act(() => { (host.querySelector('button[aria-label="Dölj Läxa"]') as HTMLButtonElement).click(); });
    act(() => { (host.querySelector('button[aria-label="Dölj Filmer"]') as HTMLButtonElement).click(); });
    expect(host.querySelector('section.ls-laxa')).toBeNull();
    expect(host.querySelector('section.ls-filmer')).toBeNull();
    expect(host.textContent).toContain('🙈 Dolda områden (2)');
    // Gäller ämnets alla lektioner
    valj(select(host, 'Välj lektion'), '0');
    expect(host.querySelector('section.ls-laxa')).toBeNull();
    act(() => { (host.querySelector('button[aria-label="Visa Läxa"]') as HTMLButtonElement).click(); });
    expect(host.querySelector('section.ls-laxa')).not.toBeNull();
    act(() => { (host.querySelector('button[aria-label="Dölj Läxa"]') as HTMLButtonElement).click(); });
    act(() => { knapp(host, 'Visa alla').click(); });
    expect(host.querySelector('section.ls-laxa')).not.toBeNull();
    expect(host.querySelector('section.ls-filmer')).not.toBeNull();
    expect(lasStruktur().amnen.find((a) => a.namn === 'Biologi')?.doldaOmraden).toBeUndefined();
  });
});

describe('Del 161 · 🔁 Följ en annan klass planering', () => {
  it('8A följer 8B från idag: samma lektionsföljd och lektionskort', async () => {
    const host = render();
    // Läsåret börjar om ett år så att alla lektioner ligger framåt i tiden (det genomförda följs aldrig)
    const start = new Date(); start.setFullYear(start.getFullYear() + 1); const st = start.toISOString().slice(0, 10); const sl = `${start.getFullYear() + 1}-06-11`;
    skapaSkolar(host, '2027/2028', st, sl);
    await importeraBok(host, BIOJSON);
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    for (const kl of ['8B', '8A']) {
      act(() => { treeKnapp(host, '💼 NO').click(); });
      skriv(input(host, 'Klassens namn'), kl);
      act(() => { knapp(host, '➕ Lägg till klass').click(); });
      act(() => { treeKnapp(host, `👥 ${kl}`).click(); });
      valj(select(host, 'Ämne'), 'Biologi');
      valj(select(host, 'Bok för ämnet'), 'gleerups-biologi-8');
      valj(select(host, 'Veckodag pass 1'), kl === '8B' ? '2' : '1');
      skriv(input(host, 'Start pass 1'), '09:00');
      skriv(input(host, 'Slut pass 1'), '10:00');
      valj(select(host, 'Veckodag pass 2'), kl === '8B' ? '2' : '1');   // samma pass för grupp B → helklass → teori
      skriv(input(host, 'Start pass 2'), '09:00');
      skriv(input(host, 'Slut pass 2'), '10:00');
      act(() => { knapp(host, '➕ Lägg till ämne').click(); });
      act(() => { treeKnapp(host, '📖 Biologi').click(); });
      act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    }
    // 8B: film på lektion 2 via detaljplaneringen
    act(() => { treeKnapp(host, '👥 8B').click(); });
    act(() => { treeKnapp(host, '📖 Biologi').click(); });
    act(() => { knapp(host, '🧭 Detaljplanering').click(); });
    valj(select(host, 'Välj lektion'), '1');
    skriv(input(host, 'Ny film'), 'Fotosyntes|https://exempel.se/f');
    act(() => { knapp(host, '+ Lägg till film').click(); });
    const bId = lasStruktur().amnen.find((a) => a.klassId === lasStruktur().klasser.find((k) => k.namn === '8B')!.id)!.id;
    expect(lasStruktur().lektionsplaner.find((p) => p.amneId === bId && p.lektionsIndex === 1)?.filmer).toContain('Fotosyntes|https://exempel.se/f');   // Del 231: Binogis film kan redan ligga där
    // 8A: följ 8B
    act(() => { treeKnapp(host, '👥 8A').click(); });
    act(() => { treeKnapp(host, '📖 Biologi').click(); });
    act(() => { knapp(host, '📝 Lektionsplan').click(); });
    lektionsplanMedVerktyg(host);   // Del 280: 🔁 Följ en annan klass ligger under 🧰 Planeringsverktyg
    valj(select(host, 'Planering att följa'), bId);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    act(() => { knapp(host, '🔁 Följ planeringen').click(); });
    const aId = lasStruktur().amnen.find((a) => a.klassId === lasStruktur().klasser.find((k) => k.namn === '8A')!.id)!.id;
    expect(lasStruktur().amnen.find((a) => a.id === aId)?.planFranUtkast?.namn).toBe('Följer 8B · Biologi');
    expect(host.textContent).toContain('8A följer 8B · Biologi');
    const planA = lasStruktur().lektionsplaner.filter((p) => p.amneId === aId);
    expect(planA.some((p) => p.filmer?.includes('Fotosyntes|https://exempel.se/f'))).toBe(true);
  });
});

describe('Del 165 · inklistrade DigiExam-resultat', () => {
  it('rader med mellanslag tolkas; omprov utan provtyp paras med det ordinarie provet och får dess gräns', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host, BIOJSON);
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    for (const n of ['Anna Berg', 'Omar Ali']) { skriv(input(host, 'Elevens namn'), n); act(() => { knapp(host, '➕ Lägg till elev').click(); }); }
    valj(select(host, 'Ämne'), 'Biologi');
    valj(select(host, 'Bok för ämnet'), 'gleerups-biologi-8');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '📊 SuperTeach').click(); });
    valj(select(host, 'SuperTeach ämne'), lasStruktur().amnen[0].id);
    const spara = (prov: string, datum: string, rader: string) => {
      skriv(input(host, 'Provnamn'), prov);
      skriv(input(host, 'Provdatum'), datum);
      skrivArea(host.querySelector('textarea[aria-label="Resultatrader"]') as HTMLTextAreaElement, rader);
      act(() => { knapp(host, '💾 Spara resultat').click(); });
    };
    valj(select(host, 'Källa'), 'digiexam');
    skriv(input(host, 'Maxpoäng'), '14');
    skrivArea(host.querySelector('textarea[aria-label="Resultatrader"]') as HTMLTextAreaElement, 'Anna Berg 11 14\nOmar Ali 5 14');
    expect(host.textContent).toContain('2 rader · 2 matchade');
    spara('8b ekologi eprov', '2026-09-30', 'Anna Berg 11 14\nOmar Ali 5 14');
    spara('8b omprov ekologi', '2026-10-01', 'Omar Ali 8 14');
    const dx = lasStruktur().resultat!.filter((r) => r.kalla === 'digiexam');
    expect(dx.map((r) => [r.prov, r.poang, r.maxPoang, r.godkantGrans, r.omprov ?? false, r.provNyckel])).toEqual([
      ['8b ekologi eprov', 11, 14, 8, false, 'ekologi eprov'], ['8b ekologi eprov', 5, 14, 8, false, 'ekologi eprov'], ['8b omprov ekologi', 8, 14, 8, true, 'ekologi eprov'],
    ]);
  });
});

describe('Planeringsflikar (portade från v1)', () => {
  async function amneMedPlan(host: HTMLElement) {
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '2');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
  }

  it('Översikt visar lektionstabell med typ och nivåer; Uppgifter visar nivåkort med min-nivå', async () => {
    const host = render();
    await amneMedPlan(host);
    act(() => { knapp(host, 'ℹ Översikt').click(); });
    const panel = host.querySelector('.panel')!;
    expect(panel.textContent).toContain('LEKTION');
    expect(panel.textContent).toContain('1.1 Bråk');
    act(() => { knapp(host, '✏ Uppgifter').click(); });
    expect(panel.textContent).toContain('ETT – introduktion');   // Matematik Y-nivåer
    expect(panel.textContent).toContain('Obligatorisk');
    expect(panel.textContent).toContain('min. ETT');             // lek 1 minimum
    expect(panel.textContent).toContain('min. TVÅ');             // lek 2 minimum
  });

  it('Begrepp listar begrepp per lektion; Magma-länk och anteckning sparas per lektion', async () => {
    const host = render();
    await amneMedPlan(host);
    act(() => { knapp(host, '💡 Begrepp').click(); });
    expect(host.querySelector('.panel')!.textContent).toContain('täljare');
    act(() => { knapp(host, '🟫 Magma').click(); });
    expect(host.textContent).toContain('0 av 2 lektioner har en Magma-aktivitet');
    skriv(input(host, 'Magma-länk lektion 1'), 'https://magma.example/tal');
    expect(lasStruktur().lektionsplaner.find((p) => p.lektionsIndex === 0)?.magma).toBe('https://magma.example/tal');
    act(() => { knapp(host, '👥 Anteckningar').click(); });
    skrivArea(host.querySelector('textarea[aria-label="Anteckning lektion 2"]')!, 'Gick fort — repetera bråk.');
    expect(lasStruktur().lektionsplaner.find((p) => p.lektionsIndex === 1)?.anteckning).toContain('repetera bråk');
  });

  it('Filmer läggs till och tas bort per lektion', async () => {
    const host = render();
    await amneMedPlan(host);
    act(() => { knapp(host, '🎬 Filmer').click(); });
    skriv(input(host, 'Filmtitel lektion 1'), 'Bråk – Binogi');
    skriv(input(host, 'Filmlänk lektion 1'), 'https://binogi.se/brak');
    act(() => { knapp(host, '+ Lägg till film').click(); });
    expect(host.textContent).toContain('▶ Bråk – Binogi');
    expect(lasStruktur().lektionsplaner.find((p) => p.lektionsIndex === 0)?.filmer).toEqual(['Bråk – Binogi|https://binogi.se/brak']);
    act(() => { knapp(host, '✕').click(); });   // ta bort filmen
    expect(lasStruktur().lektionsplaner.find((p) => p.lektionsIndex === 0)?.filmer).toEqual([]);
  });

  it('rad i Översikt och Öppna lektion i Filmer hoppar till rätt lektionssida', async () => {
    const host = render();
    await amneMedPlan(host);
    act(() => { knapp(host, 'ℹ Översikt').click(); });
    const rad2 = host.querySelectorAll('table.plan tbody tr')[1] as HTMLTableRowElement;
    act(() => { rad2.click(); });
    // Detaljfliken öppen på lektion 2
    expect(host.textContent).toContain('TAVLAN');
    expect((select(host, 'Välj lektion') as HTMLSelectElement).value).toBe('1');
    // Filmer → Öppna lektion → på första lektionen
    act(() => { knapp(host, '🎬 Filmer').click(); });
    act(() => { (host.querySelectorAll('.film-lekt button.btn.sec.sm')[0] as HTMLButtonElement).click(); });
    expect((select(host, 'Välj lektion') as HTMLSelectElement).value).toBe('0');
  });
})

describe('Kalenderklick öppnar lektionsplaneringen', () => {
  it('klick på en händelsechip hoppar till rätt lektion i detaljplaneringen', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-26T10:00:00Z'));
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)

    act(() => { knapp(host, '📆 Kalender').click(); });
    act(() => { knapp(host, 'Månad').click(); });
    const chip = [...host.querySelectorAll('.kh')].find((c) => c.textContent!.includes('1.1')) as HTMLElement;
    expect(chip).toBeDefined();
    act(() => { chip.click(); });
    // Planeringsvyn öppen på lektionssidan för den klickade lektionen
    expect(host.textContent).toContain('TAVLAN');
    expect((select(host, 'Välj lektion') as HTMLSelectElement).selectedOptions[0].textContent).toContain('1.1');
  });

  it('elevlistor kan klistras in i klump med dubblettskydd', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    skriv(input(host, 'Elevens namn'), 'Pia Provlund');
    act(() => { knapp(host, '➕ Lägg till elev').click(); });

    skrivArea(host.querySelector('textarea[aria-label="Elevlista"]') as HTMLTextAreaElement,
      'Testsson, Ted\nProvlund, Pia\nÖvnegård, Öjvind');
    valj(select(host, 'Grupp för elevlistan'), 'B');
    act(() => { knapp(host, '➕ Lägg till alla').click(); });
    // Pia fanns redan (omvänd namnordning) → 2 nya, dubbletten hoppades
    expect(host.textContent).toContain('2 elever tillagda i Grupp B');
    const st = lasStruktur();
    expect(st.elever).toHaveLength(3);
    expect(st.elever.map((e) => e.namn)).toContain('Ted Testsson');   // 'Testsson, Ted' lagras som Förnamn Efternamn (Del 157)
  });

  it('veckovyns lektionsblock är klickbara och Läsår-dagar hoppar till veckovyn; gruppkoden sist i etiketten', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-26T10:00:00Z'));
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)

    act(() => { knapp(host, '📆 Kalender').click(); });
    // Läsår-vyn: dag med lektion är klickbar → veckovyn öppnas på den veckan
    act(() => { knapp(host, 'Läsår').click(); });
    const dag = [...host.querySelectorAll('.mini-d.har')][0] as HTMLElement;
    expect(dag).toBeDefined();
    act(() => { dag.click(); });
    expect(host.querySelector('.schema')).not.toBeNull();          // veckovyn
    // Blocket bär "8B Matematik" (gruppkod sist när grupp finns) och är klickbart
    const block = host.querySelector('.sch-lekt') as HTMLElement;
    expect(block.textContent).toContain('8B Matematik');
    act(() => { block.click(); });
    expect(host.textContent).toContain('TAVLAN');                   // lektionssidan öppen
  });
});

describe('📊 SuperTeach', () => {
  it('resultat klistras in, matchas, sparas ämnesvis och aggregeras med källfilter', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    skriv(input(host, 'Elevens namn'), 'Anna Berg');
    act(() => { knapp(host, '➕ Lägg till elev').click(); });
    skriv(input(host, 'Elevens namn'), 'Omar Ali');
    act(() => { knapp(host, '➕ Lägg till elev').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });

    act(() => { knapp(host, '📊 SuperTeach').click(); });
    valj(select(host, 'SuperTeach ämne'), lasStruktur().amnen[0].id);
    skriv(input(host, 'Provnamn'), 'Quiz 1.1a');
    skrivArea(host.querySelector('textarea[aria-label="Resultatrader"]') as HTMLTextAreaElement,
      'BERG, anna\t9\nomar ali\t6\nNils Okänd\t4');
    expect(host.textContent).toContain('3 rader · 2 matchade');
    expect(host.textContent).toContain('⚠ omatchade: Nils Okänd');
    act(() => { knapp(host, '💾 Spara resultat').click(); });
    expect(lasStruktur().resultat).toHaveLength(2);
    expect(lasStruktur().resultat![0].amneId).toBe(lasStruktur().amnen[0].id);

    // Del 138: SuperTeach-data sparas separat från planeringen, med koppling (ingen planering här → visas)
    act(() => { knapp(host, '💾 Spara ▾').click(); });
    const stDialog = host.querySelector('[role="dialog"][aria-label="Spara SuperTeach-data"]')!;
    expect(input(host, 'Namn på SuperTeach-data').value).toMatch(/^Resultat Matematik 8B (HT|VT)\d\d$/);
    expect(stDialog.textContent).toContain('ingen planering på ämnet');
    act(() => { dialogKnapp(host, 'Spara').click(); });
    const [sparad] = lasStruktur().sparadSuperTeach!;
    expect(sparad.resultat).toHaveLength(2); expect(sparad.koppling).toBeNull(); expect(sparad.version).toBe(1);
    expect(lasStruktur().sparadePlaneringar ?? []).toHaveLength(0);           // planeringar rörs inte
    act(() => { knapp(host, '📂 Hämta ▾').click(); });
    expect(host.querySelector('.sparameny-post')!.textContent).toContain('2 resultat · 1 prov');
    act(() => { dialogKnapp(host, 'Lägg till').click(); });
    expect(lasStruktur().resultat).toHaveLength(2);                          // inga dubbletter

    // Översikten: Annas exit 90 % klarar 70-kravet; Omars 60 % gör det inte
    const tabell = [...host.querySelectorAll('.st-tabell')].find((t) => t.textContent?.includes('Anna Berg'))!;
    expect(tabell.textContent).toContain('Anna Berg');
    expect(tabell.textContent).toContain('90 %');
    expect(tabell.textContent).toContain('60 %');
    expect(tabell.querySelectorAll('.st-krav.ok')).toHaveLength(1);
    expect(tabell.querySelectorAll('.st-krav.ej')).toHaveLength(1);

    // Källfilter: Läxförhör tomt → snitt försvinner
    act(() => { knapp(host, 'Läxförhör').click(); });
    expect(host.querySelector('.st-tabell')!.textContent).not.toContain('90 %');
    act(() => { knapp(host, 'Läxförhör').click(); });

    // Enskilt prov
    valj(select(host, 'Visa prov'), 'Quiz 1.1a');
    const provTabell = [...host.querySelectorAll('.st-tabell')].find((t) => t.textContent?.includes('9/10'))!;
    expect(provTabell.textContent).toContain('9/10');
    expect(provTabell.textContent).toContain('Godkänt');
  });

  it('dashboard: frågekort, klasskurva, elev × prov-matris och elevvy med period- och elevfilter', () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    for (const n of ['Anna Berg', 'Omar Ali']) {
      skriv(input(host, 'Elevens namn'), n);
      act(() => { knapp(host, '➕ Lägg till elev').click(); });
    }
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '📊 SuperTeach').click(); });
    valj(select(host, 'SuperTeach ämne'), lasStruktur().amnen[0].id);

    // Två exit tickets (v.35 och v.36) + ett läxförhör (v.36)
    const spara = (prov: string, datum: string, rader: string) => {
      skriv(input(host, 'Provnamn'), prov);
      skriv(input(host, 'Provdatum'), datum);
      skrivArea(host.querySelector('textarea[aria-label="Resultatrader"]') as HTMLTextAreaElement, rader);
      act(() => { knapp(host, '💾 Spara resultat').click(); });
    };
    spara('Quiz 1.1a', '2026-08-26', 'Anna Berg\t9\nOmar Ali\t6');
    spara('Quiz 1.1b', '2026-09-02', 'Anna Berg\t10\nOmar Ali\t8');
    valj(select(host, 'Källa'), 'socrative-laxforhor');
    spara('Quiz 1.1a', '2026-09-02', 'Anna Berg\t9\nOmar Ali\t10');
    valj(select(host, 'Källa'), 'socrative-exit');
    spara('Quiz 1.2a', '2026-09-09', 'Anna Berg\t10'); // Omar saknas → frånvarande v.37

    // Frågekorten
    const kort = [...host.querySelectorAll('.st-kort')];
    expect(kort.map((k) => k.querySelector('.st-kort-fraga')?.textContent)).toEqual([
      'Gör eleven läxor?', 'Lär sig eleven på lektionen?', 'Kan eleven begreppen?', 'Klarar eleven proven?', 'Hur går det sammantaget i läxförhör, exit och övningar?',
      'Är eleven på lektionen?', 'Elever som trendar tillsammans',
    ]);
    // Övningskortet visas bara när det finns övningar
    // Närvaro härledd ur Socrative: tre lektioner, Omar borta på en → klass 83 %
    expect(kort[5].textContent).toContain('83 %');
    expect(kort[5].textContent).toContain('1 elever under 80 %');
    expect(host.querySelector('.st-narvarolista')!.textContent).toContain('Omar Ali');
    expect(host.querySelector('.st-narvarolista')!.textContent).toContain('67 %');
    expect(kort[1].textContent).toContain('% vs tidigare i perioden'); // periodDelta i kortet
    expect(kort[1].textContent).toContain('86 %');            // exit-snitt (9+6+10+8+10)/5
    expect(kort[1].textContent).toContain('80 % godkända');
    expect(kort[0].textContent).toContain('100 % godkända');
    expect(kort[2].textContent).toContain('Inga resultat ännu');

    // Veckodiagram 'Läxförhör vs Exit tickets' med värdeetiketter, insiktsruta, kluster, grupper och samband
    const vecko = host.querySelectorAll('.st-diagram')[0]!;
    expect(vecko.textContent).toContain('v.35');
    expect(vecko.textContent).toContain('v.36');
    expect(vecko.querySelectorAll('text').length).toBeGreaterThan(8);
    expect(host.querySelectorAll('.st-klusterkort')).toHaveLength(5);   // Del 298: Utmärkt
    expect(host.querySelector('.st-grupper')!.textContent).toContain('Grupp A');
    expect(host.querySelector('.st-samband, .st-widget p.muted')).not.toBeNull(); // 2 elever → 'kräver minst tre'

    // Dagfilter: läxförhör + exit 2/9 blir en post; valet begränsar korten till den dagen
    const dagSel = select(host, 'Lektionsdag');
    expect([...dagSel.options].map((o) => o.textContent)).toEqual(['alla', 'ons 26 aug · exit', 'ons 2 sep · läxförhör + exit', 'ons 9 sep · exit']);
    valj(dagSel, '2026-09-02');
    expect(host.querySelectorAll('.st-kort')[1].textContent).toContain('90 %'); // exit 1.1b: (10+8)/2
    expect(host.querySelectorAll('.st-kort')[0].textContent).toContain('95 %'); // läxförhör 1.1a: (9+10)/2
    act(() => { knapp(host, '✕ visa alla dagar').click(); });
    expect(host.querySelectorAll('.st-kort')[1].textContent).toContain('86 %');

    // Normerad graf (standard): snittet = 100, band om 3 procentenheter, axeletiketter v/dag/kapitel
    const alla = host.querySelectorAll('.st-diagram');
    const normerad = [...alla].find((d) => d.getAttribute('aria-label') === 'Normerad spridning kring klassens snitt')!;
    expect(normerad).not.toBeUndefined();
    expect(normerad.textContent).toContain('100 snitt');
    expect(normerad.textContent).toContain('v35');
    expect(normerad.textContent).toContain('Ons 26/8');
    expect(normerad.querySelectorAll('rect').length).toBeGreaterThan(0);
    // Zoom i 'klassen över tid': y-spannet krymper vid +, panorerar och återställs med ⟲
    const klasskort = [...host.querySelectorAll('.uppg-kort')].find((k) => k.textContent?.includes('📈'))!;
    const zknapp = (etikett: string) => klasskort.querySelector(`button[aria-label="${etikett}"]`) as HTMLButtonElement;
    const spann = () => klasskort.querySelector('.st-zoomspann')!.textContent;
    expect(spann()).toBe('70–130 %');
    act(() => { zknapp('Zooma in').click(); });
    expect(spann()).toBe('80–120 %'); // 60 → 40 procentenheter
    act(() => { zknapp('Panorera upp').click(); });
    expect(spann()).toBe('85–125 %');
    act(() => { zknapp('Bredda').click(); });
    expect(klasskort.querySelector('.st-diagram-ram.bred')).not.toBeNull();
    expect(spann()).toContain('1.5×');
    // Yttre ramen mäts, inte den scrollande — bredden ska inte krympa av sig själv
    expect(klasskort.querySelector('.st-diagram-yttre')!.querySelector('.st-diagram-ram.bred')).not.toBeNull();
    act(() => { zknapp('Smalna').click(); });
    expect(klasskort.querySelector('.st-diagram-ram.bred')).toBeNull();
    act(() => { zknapp('Bredda').click(); });
    // Hjulet ska INTE zooma (gjorde appen trög) — dubbelklick återställer
    const ram = klasskort.querySelector('.st-diagram-ram.gest')!;
    act(() => { zknapp('Zooma in').click(); });
    expect(spann()).not.toBe('70–130 %');
    act(() => { ram.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true })); });
    expect(spann()).not.toBe('70–130 %'); // oförändrat av hjulet
    act(() => { ram.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); });
    expect(spann()).toBe('70–130 %');
    act(() => { zknapp('Återställ zoom').click(); });
    expect(spann()).toBe('70–130 %');

    // Axeln visar T-nummer i stället för långa provnamn; namnen står i testlistan
    // Axeltexterna (tspan) är korta; provnamnet finns bara i tooltip (<title>)
    const axelText = [...normerad.querySelectorAll('tspan')].map((t) => t.textContent).join(' ');
    expect(axelText).toContain('T1');
    expect(axelText).not.toContain('Quiz 1.1a');
    expect([...normerad.querySelectorAll('title')].map((t) => t.textContent).join(' ')).toContain('Quiz 1.1a');
    const listor = [...host.querySelectorAll('.st-testlista')];
    expect(listor.length).toBeGreaterThan(0);
    expect(listor[0].textContent).toContain('Quiz 1.1a');
    expect(listor[0].textContent).toContain('T1');
    // Förklaringen till trendklustren finns att fälla ut
    expect(host.querySelector('.st-forklaring')!.textContent).toContain('klassens snitt vid varje enskilt tillfälle');

    // Klusterknapparna är på/av-knappar med aria-pressed
    expect(host.querySelectorAll('.st-toggle[aria-pressed="true"]').length).toBeGreaterThan(0);
    // Växla till Spridning
    act(() => { knapp(host, 'Spridning').click(); });
    const spridning = [...host.querySelectorAll('.st-diagram')].find((d) => d.getAttribute('aria-label') === 'Klassens spridning per provtillfälle')!;
    expect(spridning.getAttribute('aria-label')).toBe('Klassens spridning per provtillfälle');
    expect(spridning.querySelectorAll('linearGradient')).toHaveLength(4);
    expect(spridning.textContent).toContain('(snitt 75 %, 60–90 %)');
    const punkter = [...spridning.querySelectorAll('circle')].filter((c) => c.getAttribute('opacity') !== null);
    expect(punkter.length).toBe(7); // 2 elever × 4 tillfällen minus Omars saknade 1.2a
    // Växla till kurvan
    act(() => { knapp(host, 'Kurva').click(); });

    // Klasskurvan: tre tillfällen, kravlinjer 70 och 90, punkter klickbara
    const diagram = [...host.querySelectorAll('.st-diagram')].find((d) => d.getAttribute('aria-label') === 'Utveckling över provtillfällen' && d.querySelector('.st-punkt') !== null)!;
    expect(diagram.textContent).toContain('Godkänt'); // kravlinjerna heter Godkänt, inte 70/90 %
    expect(diagram.querySelectorAll('.st-punkt').length).toBeGreaterThanOrEqual(3);

    // Delkapitel som led + begrepp som fastnat: kräver frågedata, förklaras annars
    expect(host.querySelector('.st-led')!.textContent).toContain('rumsnamn som Biologi41');
    expect(host.querySelector('.st-fastnat')!.textContent).toContain('Inga svåra begrepp');

    const fmKort = host.querySelector('.st-fragematris')!;
    expect(fmKort.textContent).toContain('Kräver förhör med frågedata');
    // Typfilter och sorteringsordning finns även utan frågedata
    expect([...fmKort.querySelectorAll('.st-fmverktyg .chipbtn')].map((b) => b.textContent))
      .toEqual(['Alla', 'Läxförhör', 'Exit', 'Övning', '↑ Äldsta först']);
    const ordning = [...fmKort.querySelectorAll('.st-fmverktyg .chipbtn')].pop() as HTMLButtonElement;
    act(() => { ordning.click(); });
    expect(fmKort.textContent).toContain('↓ Senaste först');
    // Del 130: under Alla lyser alla typer; ett klick på en tänd typ släcker just den
    const typKnapp = (t: string) => [...fmKort.querySelectorAll('.st-fmverktyg .chipbtn')].find((b) => b.textContent === t) as HTMLButtonElement;
    expect(typKnapp('Läxförhör').getAttribute('aria-pressed')).toBe('true');
    act(() => { typKnapp('Läxförhör').click(); });
    expect(typKnapp('Läxförhör').getAttribute('aria-pressed')).toBe('false');
    expect(typKnapp('Exit').getAttribute('aria-pressed')).toBe('true');
    expect(fmKort.querySelector('.st-fmverktyg .chipbtn')!.getAttribute('aria-pressed')).toBe('false'); // 'Alla' släcks

    // Ordning: frågematris och trendkoll före de fällbara sektionerna; import högst upp
    const stVy = host.querySelector('.superteach')!;
    const pos = (sel: string) => [...stVy.querySelectorAll('*')].findIndex((el) => el.matches(sel));
    expect(pos('.st-import')).toBeLessThan(pos('.st-fragematris'));
    expect(pos('.st-fragematris')).toBeLessThan(pos('.st-trendkoll'));
    expect(pos('.st-trendkoll')).toBeLessThan(pos('.st-lektionstest'));
    const fall = [...stVy.querySelectorAll('details.st-fall > summary')].map((x) => x.textContent ?? '');
    expect(fall.some((t) => t.includes('Lektionstest'))).toBe(true);
    expect(fall.some((t) => t.includes('Närvaro'))).toBe(true);
    expect(fall.some((t) => t.includes('Läxförhör vs Exit tickets'))).toBe(true);

    // KPI-korten öppnar sina sektioner: Närvaro → närvarosektionen, Trendkluster → jämförelsesektionen
    Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
    const narvSekt = host.querySelector('#st-sekt-narv') as HTMLDetailsElement;
    expect(narvSekt.open).toBe(false);
    const narvKort = [...host.querySelectorAll('.st-kort.klick')].find((k) => k.textContent?.includes('Närvaro'))!;
    act(() => { (narvKort as HTMLElement).click(); });
    expect(narvSekt.open).toBe(true);
    const jamfSekt = host.querySelector('#st-sekt-jamf') as HTMLDetailsElement;
    expect(jamfSekt.open).toBe(false);
    act(() => { ([...host.querySelectorAll('.st-kort.klick')].find((k) => k.textContent?.includes('Trendkluster')) as HTMLElement).click(); });
    expect(jamfSekt.open).toBe(true);

    // ℹ-knappen öppnar förklaringen som popup; Esc stänger
    const info = host.querySelector('button[aria-label="Vad betyder Sambandsanalys?"]') as HTMLButtonElement;
    expect(info).not.toBeNull();
    act(() => { info.click(); });
    expect(host.querySelector('.st-info-popup')!.textContent).toContain('Pearson');
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(host.querySelector('.st-info-popup')).toBeNull();

    // Trendkoll: utan frågedata (inklistrade resultat) förklaras varför
    expect(host.querySelector('.st-trendkoll')!.textContent).toContain('kräver att samma fråga ställs igen');

    // Lektionstest: läxförhör och exit hålls isär, Δ = exit − läxförhör
    const lt = host.querySelector('.st-lektionstest')!;
    expect(lt.textContent).toContain('Quiz 1.1a');
    expect(lt.textContent).toContain('Quiz 1.1b');
    const elevDiff = [...lt.querySelectorAll('input[type="checkbox"]')][0] as HTMLInputElement;
    act(() => { elevDiff.click(); });
    expect(lt.textContent).toContain('Anna Berg');
    expect(lt.querySelectorAll('.st-diff.ned').length + lt.querySelectorAll('.st-diff.upp').length).toBeGreaterThan(0);
    act(() => { elevDiff.click(); });

    // Matrisen: 2 elever × 4 tillfällen, färgade celler; Omars saknade exit v.37 visas som frånvaro ✕
    const matris = host.querySelector('.st-matris')!;
    expect(matris.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(matris.querySelectorAll('tbody tr')[1].querySelectorAll('.st-cell')).toHaveLength(4);
    expect(matris.querySelectorAll('.st-cell.franvaro')).toHaveLength(1);
    expect(matris.textContent).toContain('v35 Quiz 1.1a'); // hela provnamnet i kolumnrubriken

    // Periodfilter v.36 → ett exit + ett läxförhör
    skriv(input(host, 'Period (veckor)'), 'v.36');
    expect(host.querySelector('.st-matris')!.querySelectorAll('thead th')).toHaveLength(4 + 2);
    skriv(input(host, 'Period (veckor)'), '');

    // Elevsök + elevvy
    skriv(input(host, 'Sök elev'), 'omar');
    expect(host.querySelector('.st-matris')!.querySelectorAll('tbody tr')).toHaveLength(1);
    act(() => { (host.querySelector('.st-matris .linkbtn') as HTMLButtonElement).click(); });
    const elevvy = host.querySelector('.st-elev')!;
    expect(elevvy.textContent).toContain('👤 Omar Ali');
    expect(elevvy.textContent).toContain('Gör eleven läxor?');
    expect(elevvy.textContent).toContain('närvaro 67 % (2/3)');
    expect(elevvy.querySelectorAll('.st-krav.ej')).toHaveLength(2); // 60 % < 70 + närvaro < 80
    expect(elevvy.querySelectorAll('.st-krav.ok')).toHaveLength(2);

    // Fokusvyn är en stor overlay: källfilter, trendlinjer, lägg till elev → gruppvy, ✕ Tillbaka stänger
    expect(host.querySelector('.st-fokus-bak')).not.toBeNull();
    expect(host.querySelector('.st-elev')!.textContent).toContain('4 tillfällen i urvalet');
    act(() => { (host.querySelector('.st-elev input[type="checkbox"]') as HTMLInputElement).click(); }); // Läxförhör av
    expect(host.querySelector('.st-elev')!.textContent).toContain('3 tillfällen i urvalet'); // bara exit tickets kvar
    act(() => { ([...host.querySelectorAll('.st-elev label')].find((l) => l.textContent?.includes('trendlinjer'))!.querySelector('input') as HTMLInputElement).click(); }); // trendlinjer på
    expect(host.querySelector('.st-elev')!.textContent).toContain('DigiExam- och Magma-resultat visas i egna diagram');
    expect(host.querySelector('.st-elev .st-diagram')!.querySelectorAll('polyline, path').length).toBeGreaterThan(1);
    skriv(input(host, 'Lägg till elev i fokus'), 'Anna');
    act(() => { knapp(host, '+ Anna Berg').click(); });
    expect(host.querySelector('.st-elev')!.textContent).toContain('2 elever');
    expect(host.querySelectorAll('.st-chip-elev')).toHaveLength(2);
    act(() => { knapp(host, '✕ Tillbaka').click(); });
    expect(host.querySelector('.st-fokus-bak')).toBeNull();

    // Klusterrubrik → hela gruppen i fokus
    const klusterKnapp = [...host.querySelectorAll('.st-klusterknapp')].find((b) => !(b as HTMLButtonElement).disabled) as HTMLButtonElement;
    act(() => { klusterKnapp.click(); });
    expect(host.querySelector('.st-elev')!.textContent).toMatch(/Stigande|Stabil|Riskzon|Ojämn/);
    act(() => { knapp(host, '✕ Tillbaka').click(); });

    // Klick på en kurvpunkt öppnar provet i 'Visa prov'
    act(() => { (diagram.querySelector('.st-punkt') as SVGCircleElement).dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    expect(select(host, 'Visa prov').value).toBe('Quiz 1.1a');
  });

  it('sittplatser: pptx-import med datumförslag från bilden, karta med snitt och grannjämförelse', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    for (const n of ['Anna Berg', 'Omar Ali']) { skriv(input(host, 'Elevens namn'), n); act(() => { knapp(host, '➕ Lägg till elev').click(); }); }
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '📊 SuperTeach').click(); });
    valj(select(host, 'SuperTeach ämne'), lasStruktur().amnen[0].id);
    valj(select(host, 'Källa'), 'socrative-exit');
    skriv(input(host, 'Provnamn'), 'E1'); skriv(input(host, 'Provdatum'), '2026-09-05');
    skrivArea(host.querySelector('textarea[aria-label="Resultatrader"]') as HTMLTextAreaElement, 'Anna Berg\t9\nOmar Ali\t5');
    act(() => { knapp(host, '💾 Spara resultat').click(); });

    expect(host.textContent).toContain('Ingen placering importerad för 8B ännu.');
    const filInput = input(host, 'Placering (pptx)');
    Object.defineProperty(filInput, 'files', { value: [new File([new Uint8Array([1])], 'placering.pptx')], configurable: true });
    await act(async () => { filInput.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 0)); });
    expect((input(host, 'Placeringsdatum') as HTMLInputElement).value).toBe('2026-09-02');
    expect(host.textContent).toContain('hittat på bilden');
    expect(host.textContent).toContain('2 elever matchade · 2 rutor utan elev'); // rubrik + Kateder
    act(() => { knapp(host, '🪑 Spara placering').click(); });
    expect(lasStruktur().sittplatser).toHaveLength(1);
    expect(host.textContent).toContain('Gäller 2026-09-02 – tills vidare · 2 elever');
    const rutor = [...host.querySelectorAll('button.st-sittruta')];
    expect(rutor.map((r) => r.textContent)).toEqual(['Anna Berg90 %+40 vs grannar', 'Omar Ali50 %-40 vs grannar']);
    act(() => { (rutor[1] as HTMLButtonElement).click(); });
    expect(host.querySelector('.st-elev')!.textContent).toContain('👤 Omar Ali');
  });
});

describe('Bokens nivåkonventioner följs', () => {
  const PRIOJSON = JSON.stringify({
    schema: 'classroom-planner-bok', version: 1,
    bok: { id: 'sanoma-prio-8', titel: 'Prio Matematik 8', förlag: 'Sanoma', ämne: 'Matematik', årskurs: 8,
      kapitelMeta: { '1': { name: 'Tal', col: '#8d4a2f' } } },
    lektioner: { '1': [
      { id: 1, type: 'regular', avsnitt: '1.1 Negativa tal', del: 1, grön: '1–13', blå: '14–21', röd: '—' },
      { id: 2, type: 'regular', avsnitt: '1.1 Negativa tal', del: 2, grön: '—', blå: '14–21', röd: '22–25' },
    ] },
  });

  async function medBok(host: HTMLElement, json: string, bokId: string) {
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host, json);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), bokId);
    valj(select(host, 'Veckodag pass 1'), '2');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '✏ Uppgifter').click(); });
  }

  it('Prio (Grön/Blå/Röd): namnen ordagrant med färgboxar', async () => {
    const host = render();
    await medBok(host, PRIOJSON, 'sanoma-prio-8');
    const panel = host.querySelector('.panel')!;
    expect(panel.textContent).toContain('Grön – introduktion');   // ej GRÖN
    expect(panel.textContent).not.toContain('GRÖN');
    expect(panel.querySelector('.niva-gron')).not.toBeNull();     // färgbox för färgbok
  });

  it('NO-bok utan nivåer: inga nivåkolumner eller Grön/Blå-regler', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    const SPEKTRUM = JSON.stringify({
      id: 'spektrum-biologi', titel: 'Spektrum Biologi', forlag: 'Liber', amne: 'Biologi', arskurs: 8,
      kapitel: [{ nummer: 6, titel: 'Vår fantastiska kropp', sidor: 's. 150–199', delkapitel: [
        { nummer: '6.1', titel: 'Cellen', sidor: 's. 152–155', begrepp: ['cell'], extraBegrepp: [], testaDigSjalv: { sida: 155, fragor: ['Vad är en cell?'] } },
        { nummer: '6.2', titel: 'Organsystem', sidor: 's. 156–160', begrepp: ['organ'], extraBegrepp: [] },
      ] }],
    });
    await importeraBok(host, SPEKTRUM);
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Biologi');
    valj(select(host, 'Veckodag pass 1'), '2');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    valj(select(host, 'Veckodag pass 2'), '4');
    skriv(input(host, 'Start pass 2'), '09:00');
    skriv(input(host, 'Slut pass 2'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    valj(select(host, 'Bok för ämnet'), 'spektrum-biologi');
    // Del 127b: halvklassämnen får laborationer automatiskt — det här testet gäller bokens lektioner, så stäng av
    act(() => { knapp(host, '🗓 Schema').click(); });
    act(() => { ([...host.querySelectorAll('input[type="checkbox"]')].find((c) => c.parentElement?.textContent?.includes('Halvklasspass är laborationer')) as HTMLInputElement).click(); });
    act(() => { knapp(host, '📝 Lektionsplan').click(); });
    const panel = host.querySelector('.panel')!;
    expect(panel.textContent).not.toContain('Grön');
    expect(panel.textContent).not.toContain('ETT');
    // Plantabellen saknar nivåkolumner (✓/Nr/Datum/Dag/V./Tid/Klass/Kap/Avsnitt = 9 för halvklassämne utan planering)
    expect(panel.querySelector('table.plan')!.querySelectorAll('thead th')).toHaveLength(9);
    expect(panel.textContent).toContain('Grupp A');     // omfattningen syns per rad (inga helklasspass i schemat)
    act(() => { knapp(host, '✏ Uppgifter').click(); });
    expect(host.querySelector('.regel')!.textContent).toContain('Testa dig själv');
    // Magma är mattemjukvara — varken flik eller lektionsyta för NO/Tk
    expect([...host.querySelectorAll('.flik')].some((f) => f.textContent === '🟫 Magma')).toBe(false);
    expect(host.querySelector('.regel')!.textContent).not.toContain('obligatoriska.');
    act(() => { knapp(host, '🧭 Detaljplanering').click(); });
    expect(host.textContent).not.toContain('MAGMA');
    expect(host.textContent).toContain('Testa dig själv 6.1 · uppgift 1–1');   // Spektrums arbete: Kap/Delkapitel + intervall
    // Lektion 2 inleds med läxförhör (kumulativt) — klar → börja med arbetet
    act(() => { knapp(host, '▶').click(); });
    expect(host.textContent).toContain('LÄXFÖRHÖR');
    expect(host.textContent).toContain('Klar med läxförhöret? Börja direkt med arbetet');
  });

  it('Matematik Y (ETT/TVÅ/TRE, versaler): namnen ordagrant — färgerna används ändå', async () => {
    const host = render();
    await medBok(host, BOKJSON, 'liber-matematik-y');
    const panel = host.querySelector('.panel')!;
    expect(panel.textContent).toContain('ETT – introduktion');
    expect(panel.textContent).toContain('TVÅ – E-nivå');
    expect(panel.textContent).not.toContain('Grön');              // aldrig fel namn
    expect(panel.querySelector('.niva-gron')).not.toBeNull();     // färgerna alltid
  });

  it('ämne som tas bort och läggs tillbaka har tomt innehåll', async () => {
    const host = render();
    await medBok(host, BOKJSON, 'liber-matematik-y');
    // Anteckna på lektion 1
    act(() => { knapp(host, '👥 Anteckningar').click(); });
    skrivArea(host.querySelector('textarea[aria-label="Anteckning lektion 1"]')!, 'Gammalt innehåll');
    expect(lasStruktur().lektionsplaner).toHaveLength(1);
    // Ta bort ämnet och lägg tillbaka det
    window.confirm = () => true;
    act(() => { knapp(host, '🗑 Ta bort ämne').click(); });
    expect(lasStruktur().lektionsplaner).toHaveLength(0);          // städat
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '👥 Anteckningar').click(); });
    expect((host.querySelector('textarea[aria-label="Anteckning lektion 1"]') as HTMLTextAreaElement).value).toBe('');
  });
})

describe('Hel- och halvklasspass för NO', () => {
  it('helklasspass hamnar i BÅDA gruppernas schema; A/B bara i sin grupp', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Biologi');
    // Pass 1: måndag Helklass (A+B), Pass 2: torsdag Halvklass Grupp B
    valj(select(host, 'Veckodag pass 1'), '1');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    valj(select(host, 'Omfattning pass 1'), 'hel');
    valj(select(host, 'Veckodag pass 2'), '4');
    skriv(input(host, 'Start pass 2'), '13:00');
    skriv(input(host, 'Slut pass 2'), '14:00');
    valj(select(host, 'Omfattning pass 2'), 'B');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    const amne = lasStruktur().amnen[0];
    expect(amne.schema).toEqual([{ dag: 1, start: '09:00', slut: '10:00' }]);              // Grupp A: helklasspasset
    expect(amne.schemaB).toEqual([
      { dag: 1, start: '09:00', slut: '10:00' },                                          // Grupp B: helklass + B-pass
      { dag: 4, start: '13:00', slut: '14:00' },
    ]);
    // Redigeraren bor i 🗓 Schema-fliken; visar omfattningen och kan ändra den
    act(() => { knapp(host, '🗓 Schema').click(); });
    expect(host.textContent).toContain('Helklass');
    valj(select(host, 'Omfattning pass 1'), 'A');            // gör måndagspasset till halvklass A
    act(() => { knapp(host, '💾 Spara schema').click(); });
    const efter = lasStruktur().amnen[0];
    expect(efter.schemaB).toEqual([{ dag: 4, start: '13:00', slut: '14:00' }]);           // B har bara sitt pass
  });

  it('saneraIdn i store: dubblett-ämnen ur gammal data döps om vid laddning', () => {
    // Skriv gammal-stil-data med två ämnen som delar id direkt i localStorage
    window.localStorage.setItem('classroom-planner.studio.v2', JSON.stringify({
      skolar: [{ id: 'la', namn: 'X', start: '2026-08-17', slut: '2027-06-11', dagar: [] }],
      larare: [], elever: [], bocker: [], planeringar: [], lektionsplaner: [],
      tjanster: [{ id: 'tj', skolarId: 'la', namn: 'T' }],
      klasser: [{ id: 'k1', tjanstId: 'tj', namn: '8A' }, { id: 'k2', tjanstId: 'tj', namn: '8B' }],
      amnen: [
        { id: 'am-3', klassId: 'k2', namn: 'Matematik', schema: [] },
        { id: 'am-3', klassId: 'k1', namn: 'Biologi', schema: [] },   // samma id!
      ],
    }));
    const s = lasStruktur();
    const idn = s.amnen.map((a) => a.id);
    expect(new Set(idn).size).toBe(2);                       // unika efter sanering
    expect(s.amnen.find((a) => a.namn === 'Biologi')?.id).not.toBe('am-3');
  });
})

describe('Stabila id:n, ingen blank skärm, NO+Tk-nod i trädet', () => {
  it('saneringen persisteras: samma id:n vid varje läsning och trädvalet håller', () => {
    window.localStorage.setItem('classroom-planner.studio.v2', JSON.stringify({
      skolar: [{ id: 'la', namn: 'X', start: '2026-08-17', slut: '2027-06-11', dagar: [] }],
      larare: [], elever: [], bocker: [], planeringar: [], lektionsplaner: [],
      tjanster: [{ id: 'tj', skolarId: 'la', namn: 'T' }],
      klasser: [{ id: 'k1', tjanstId: 'tj', namn: '8A' }, { id: 'k2', tjanstId: 'tj', namn: '8B' }],
      amnen: [
        { id: 'am-3', klassId: 'k2', namn: 'Matematik', schema: [] },
        { id: 'am-3', klassId: 'k1', namn: 'Biologi', schema: [] },
      ],
    }));
    const forsta = lasStruktur();
    const andra = lasStruktur();
    expect(andra.amnen.map((a) => a.id)).toEqual(forsta.amnen.map((a) => a.id)); // stabila
    // Trädet: fäll ut allt, klick på Biologi öppnar Biologi (inte Matematik)
    const host = render();
    act(() => { knapp(host, '⊞ fäll ut').click(); });
    act(() => { treeKnapp(host, '📖 Biologi').click(); });
    const rubrik = host.querySelector('.panel h2')!;
    expect(rubrik.textContent).toContain('Biologi');
    expect(rubrik.textContent).not.toContain('Matematik');
  });

  it('ta bort ämne visar klassen — ingen blank skärm', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    window.confirm = () => true;
    act(() => { knapp(host, '🗑 Ta bort ämne').click(); });
    const panel = host.querySelector('.panel')!;
    expect(panel.textContent).toContain('8B');                 // klasspanelen visas
    expect(panel.querySelector('h2')).not.toBeNull();          // inte blank
  });

  it('NO+Tk visas som egen nod i trädet ovanför delämnena', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'NO+Tk');
    act(() => { knapp(host, '➕ Skapa NO+Tk (fyra block)').click(); });
    const tree = host.querySelector('.tree')!;
    expect(tree.textContent).toContain('🧪 NO+Tk');            // noden med små bokstäver
    expect(tree.textContent).toContain('📖 Biologi');
    // klick på NO+Tk-noden öppnar första delämnet
    act(() => { treeKnapp(host, '🧪 NO+Tk').click(); });
    expect(host.querySelector('.panel h2')!.textContent).toContain('NO+Tk block 1/4');
  });
})

describe('Detaljplanering som egen flik', () => {
  it('flik med lektionsmeny, begrepp, filmer och öppet planeringsformulär', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host, BIOJSON);
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Biologi');
    valj(select(host, 'Veckodag pass 1'), '2');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    valj(select(host, 'Veckodag pass 2'), '4');
    skriv(input(host, 'Start pass 2'), '09:00');
    skriv(input(host, 'Slut pass 2'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    valj(select(host, 'Bok för ämnet'), 'gleerups-biologi-8');
    // Del 127b: halvklassämnen får laborationer automatiskt — det här testet gäller bokens lektioner, så stäng av
    act(() => { knapp(host, '🗓 Schema').click(); });
    act(() => { ([...host.querySelectorAll('input[type="checkbox"]')].find((c) => c.parentElement?.textContent?.includes('Halvklasspass är laborationer')) as HTMLInputElement).click(); });
    act(() => { knapp(host, '📝 Lektionsplan').click(); });
    act(() => { knapp(host, '🧭 Detaljplanering').click(); });
    const panel = host.querySelector('.panel')!;
    // Lektionsmeny + formulär öppet direkt (utan fällknapp)
    expect(select(host, 'Välj lektion')).not.toBeNull();
    expect(panel.textContent).toContain('Lektion 1 av 2');
    // Lektionssidans sektioner (förlagan) + NO-formuläret öppet för halvklassämnen
    expect(panel.textContent).toContain('TAVLAN');
    expect(panel.textContent).toContain('VAD SKA VI GÖRA');
    expect(panel.textContent).toContain('EXIT TICKET');
    // NO-ramen: Testa dig själv + kumulativa läxförhör — inga matematiktermer
    expect(panel.textContent).toContain('TESTA DIG SJÄLV');
    expect(panel.textContent).toContain('Skriv ner betydelsen av begreppen');
    expect(panel.textContent).toContain('kumulativ');
    expect(panel.textContent).not.toContain('EXEMPEL VI RÄKNAR');
    expect(panel.textContent).not.toContain('foto på beräkningarna');
    expect(panel.querySelector('.np-grid')).not.toBeNull();        // NO-formuläret öppet
    expect(panel.textContent).toContain('BEGREPP');
    expect(panel.textContent).toContain('cell');                   // 4.1-begrepp
    // Bläddra till lektion 2 → begrepp och rumsförslag följer med
    act(() => { knapp(host, '▶').click(); });
    expect(panel.textContent).toContain('fotosyntes');
    expect(panel.textContent).toContain('Biologi412');             // aggregerat läxförhörsrum
    // Film läggs till från lektionssidan
    skriv(input(host, 'Ny film'), 'Fotosyntes|https://binogi.se/f');
    act(() => { knapp(host, '+ Lägg till film').click(); });
    expect(lasStruktur().lektionsplaner.find((p) => p.lektionsIndex === 1)?.filmer).toEqual(['Fotosyntes|https://binogi.se/f']);
    // Del 148: lektionen kan tas bort från lektionssidan — efterföljande flyttas fram; ämnet finns kvar
    // Del 197: även en lektion som har varit kan tas bort — knappen säger då att följande flyttas tidigare
    if (new Date().toISOString().slice(0, 10) > '2026-08-18') expect(knapp(host, '🗑 Ta bort denna lektion').textContent).toContain('har varit');
    const antalFore = lasStruktur().amnen.length;
    window.confirm = () => true;
    act(() => { knapp(host, '🗑 Ta bort denna lektion').click(); });
    expect(panel.textContent).toContain('Lektion 1 av 1');
    expect(lasStruktur().amnen).toHaveLength(antalFore);
    expect(panel.querySelector('.modal-actions')).toBeNull();     // ingen ämnesknapp under lektionerna — bara länken i panelhuvudet
  });
})

describe('Lektionssidans redigerbara ytor', () => {
  it('Vad ska vi göra/lära oss/Exempel sparas i lektionsplanen', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    act(() => { knapp(host, '🧭 Detaljplanering').click(); });
    valj(select(host, 'Välj lektion'), '0');   // Del 133: förvalet är dagens lektion — testet gäller lektion 1

    const area = (t: string) => host.querySelector<HTMLTextAreaElement>(`textarea[aria-label="${t}"]`)!;
    skriv(area('Vad ska vi göra'), 'Placera tal på tallinjen');
    skriv(area('Vad ska vi lära oss'), 'Talmängder');
    skriv(area('Exempel vi räknar'), 'Ex 1 s. 11');
    skriv(input(host, 'Magma-länk'), 'https://magma.se/x');
    const lp = lasStruktur().lektionsplaner.find((x) => x.lektionsIndex === 0)!;
    expect(lp).toMatchObject({ vadGora: 'Placera tal på tallinjen', laraOss: 'Talmängder', exempelRakna: 'Ex 1 s. 11', magma: 'https://magma.se/x' });
    // Matematik (helklass): matteramen — nivåer + foto på beräkningarna; NO-formuläret visas inte
    expect(host.querySelector('.panel')!.textContent).toContain('EXEMPEL VI RÄKNAR');
    expect(host.querySelector('.panel')!.textContent).toContain('foto på beräkningarna');
    expect(host.querySelector('.panel')!.textContent).not.toContain('TESTA DIG SJÄLV');
    expect(host.querySelector('.np-grid')).toBeNull();
  });
});

describe('Funktionsparitet med v1: Ångra + uppgiftsintervall', () => {
  it('↩ Ångra återställer senaste ändringen', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    expect(lasStruktur().skolar).toHaveLength(1);
    act(() => { knapp(host, '↩ Ångra').click(); });
    expect(lasStruktur().skolar).toHaveLength(0);           // skolåret borta
  });

  it('uppgiftsintervall kan överstyras i Detaljplanering och slår igenom i Uppgifter-fliken', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '2');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '🧭 Detaljplanering').click(); });
    valj(select(host, 'Välj lektion'), '0');
    skriv(input(host, 'Uppgifter ETT'), '1–8');
    expect(lasStruktur().lektionsplaner[0]?.uppgNiva1).toBe('1–8');
    act(() => { knapp(host, '✏ Uppgifter').click(); });
    expect(host.querySelector('.panel')!.textContent).toContain('1–8');   // överstyrningen syns
  });
})

describe('Biblioteket hämtar böcker från datarepot', () => {
  it('☁-knappen listar books/, importerar giltiga och rapporterar ogiltiga', async () => {
    const { sparaGitHubConfig } = await import('../src/github');
    const b64 = (t: string) => btoa(String.fromCharCode(...new TextEncoder().encode(t)));
    const f = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ tree: [
        { path: 'books/ma/liber-matematik-y/book.json', type: 'blob' },
        { path: 'books/no/biologi/spektrum-biologi/book.json', type: 'blob' },
        { path: 'books/trasig/book.json', type: 'blob' },
      ] }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ content: b64(BOKJSON) }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ content: b64(JSON.stringify({
        id: 'spektrum-biologi', titel: 'Spektrum Biologi', amne: 'Biologi', arskurs: 8,
        kapitel: [{ nummer: 6, titel: 'Vår fantastiska kropp', delkapitel: [
          { nummer: '6.1', titel: 'Cellen', begrepp: ['cell'] },
        ] }],
      })) }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ content: b64('{"inte":"en bokfil"}') }) });
    vi.stubGlobal('fetch', f);
    try {
      const host = render();
      // Del 239: nyckeln fylls i efter start — annars läser bevakningen av resultatarkivet filträdet först
      // och tar det första av de ordnade svaren nedan
      sparaGitHubConfig({ owner: 'Mattias1970', repo: 'classroom-planner-data', branch: 'main', path: 'studio/struktur.json', token: 'tok' });
      act(() => { treeKnapp(host, '➕ Lägg till bok').click(); });
      await act(async () => { knapp(host, '☁ Hämta böcker från datarepot').click(); await Promise.resolve(); });
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      // Bokfil och NO-bok sparas; trasig fil rapporteras med fel, sparas inte.
      expect(lasStruktur().bocker.map((b) => b.id)).toEqual(['liber-matematik-y', 'spektrum-biologi']);
      const panel = host.querySelector('.panel')!.textContent ?? '';
      expect(panel).toContain('✅ liber-matematik-y');
      expect(panel).toContain('✅ spektrum-biologi: Spektrum Biologi (Biologi, åk 8)');
      expect(panel).toContain('⚠ trasig');
    } finally { vi.unstubAllGlobals(); }
  });
})

describe('👥 Socrative-roster', () => {
  it('importeras under klassen: nya elever läggs till, befintliga kompletteras med Student ID', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    skriv(input(host, 'Elevens namn'), 'Berg, Anna');
    act(() => { knapp(host, '➕ Lägg till elev').click(); });

    const filInput = input(host, 'Socrative-roster');
    const fil = new File([new Uint8Array([1, 2, 3])], 'roster.xlsx');
    Object.defineProperty(filInput, 'files', { value: [fil], configurable: true });
    await act(async () => { filInput.dispatchEvent(new Event('change', { bubbles: true })); await Promise.resolve(); });
    expect(host.textContent).toContain('3 elever i rostern');
    expect(host.textContent).toContain('2 nya');
    expect(host.textContent).toContain('1 kompletteras');

    act(() => { knapp(host, '📥 Importera till 8B').click(); });
    const elever = lasStruktur().elever;
    expect(elever).toHaveLength(3);
    expect(elever.find((e) => e.namn === 'Anna Berg')).toMatchObject({ grupp: 'A', socrativeId: 'ANNA', epost: 'anna@skola.se' });   // inlagd som 'Berg, Anna'
    expect(elever.find((e) => e.namn === 'Omar Ali')).toMatchObject({ grupp: 'A', socrativeId: 'OMAR' });
    expect(host.textContent).toContain('8B: 2 elever tillagda, 1 kompletterade.');

    // Laborationsgrupper ur lista: förnamn räcker, "Pia Provlund B" med helt namn
    const ta = host.querySelector('textarea[aria-label="Grupplista"]') as HTMLTextAreaElement;
    skriv(ta, 'Omar B\nPia Provlund B\nOkänd A');
    expect(host.textContent).toContain('Finns inte i 8B: Okänd');
    expect(host.textContent).toContain('2 byter grupp');
    act(() => { knapp(host, '🧪 Sätt grupper').click(); });
    expect(lasStruktur().elever.filter((e) => e.grupp === 'B').map((e) => e.namn).sort()).toEqual(['Omar Ali', 'Pia Provlund']);

    // Rostern finns också i SuperTeach-fliken — under importnavets flik Elever (Del 142)
    act(() => { knapp(host, '📊 SuperTeach').click(); });
    expect([...host.querySelectorAll('.st-importnav [role="tab"]')].map((b) => b.textContent)).toEqual([
      'SSocrativequiz-rapporter (.xlsx) · rum & QR', 'MMagmaprovresultat (.xlsx) · rätt/fel per uppgift', 'DDigiExamprovresultat (.xlsx) · poäng per fråga', 'TTeamsinlämningar · tilldelningsdata (.xlsx)', 'PPowerPointplaceringar (.pptx)', '👥EleverSocrative-lista · grupper A/B',
    ]);
    act(() => { ([...host.querySelectorAll<HTMLButtonElement>('.st-importnav [role="tab"]')].find((b) => b.textContent?.includes('Elever')))!.click(); });
    expect(host.textContent).toContain('3 elever registrerade');
    expect(host.querySelector('input[aria-label="Socrative-roster"]')).not.toBeNull();
    // Magma-fliken förväljer källan Magma i inklistringen, PowerPoint-fliken visar placeringsimporten
    const flik = (t: string) => [...host.querySelectorAll<HTMLButtonElement>('.st-importnav [role="tab"]')].find((b) => b.textContent?.includes(t))!;
    act(() => { flik('Magma').click(); });
    expect(select(host, 'Källa').value).toBe('magma');
    expect(host.querySelector('.st-klistra')!.textContent).toContain('Magma resultat');
    act(() => { flik('DigiExam').click(); });
    expect(select(host, 'Källa').value).toBe('digiexam');
    act(() => { flik('PowerPoint').click(); });
    expect(host.querySelector('.st-import input[aria-label="Placering (pptx)"]')).not.toBeNull();
    expect(host.querySelector('.st-klistra')).toBeNull();
  });
});

describe('📄 Rapporter', () => {
  it('egen huvudflik: elevlista med nyckeltal → rapport med läget, råd och Word-knapp', () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    skriv(input(host, 'Elevens namn'), 'Anna Berg');
    act(() => { knapp(host, '➕ Lägg till elev').click(); });
    valj(select(host, 'Ämne'), 'Biologi');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });

    // Resultat via SuperTeach
    act(() => { knapp(host, '📊 SuperTeach').click(); });
    valj(select(host, 'SuperTeach ämne'), lasStruktur().amnen[0].id);
    valj(select(host, 'Källa'), 'socrative-exit');
    skriv(input(host, 'Provnamn'), 'Quiz 4.1a');
    skriv(input(host, 'Provdatum'), '2026-09-02');
    skrivArea(host.querySelector('textarea[aria-label="Resultatrader"]')!, 'Anna Berg\t5\t10');
    act(() => { knapp(host, '💾 Spara resultat').click(); });

    act(() => { knapp(host, '📄 Rapporter').click(); });
    expect(host.textContent).toContain('en läsbar rapport per elev');
    const rad = host.querySelector('.st-rapportrad')!;
    expect(rad.textContent).toContain('Anna Berg');
    expect(rad.textContent).toContain('50 %'); // exit-snittet
    expect(rad.textContent).toContain('att ta tag i');

    // En knapp för alla elever öppnar utskriftsvalet: mallar (inga än) + Word-format
    act(() => { knapp(host, '🖨 Skriv ut alla…').click(); });
    expect(host.querySelector('.st-utskriftval')!.textContent).toContain('Inga mallar än');
    expect(host.querySelector('.st-utskriftval')!.textContent).toContain('Enkla rapporter (zip)');
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(host.querySelector('.st-utskriftval')).toBeNull();

    act(() => { (rad as HTMLElement).click(); });
    // Enkel rapport öppnas först: rubrik, begrepp med problem och Word-knapp
    expect(host.querySelector('.st-enkel')).not.toBeNull();
    expect(host.textContent).toContain('Begrepp du haft problem med');
    expect(host.textContent).toContain('har inga läxförhör i perioden'); // bara en exit ticket i testet
    // Utskrift går alltid via valet: mallar + Word-format
    act(() => { knapp(host, '🖨 Skriv ut…').click(); });
    expect(host.querySelector('.st-utskriftval')!.textContent).toContain('Enkel rapport');
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    // Studieguiden inför provet
    act(() => { knapp(host, '📚 Inför provet').click(); });
    expect(host.querySelector('.st-studie')).not.toBeNull();
    expect(host.textContent).toContain('Så pluggar du bäst');
    expect(host.textContent).toContain('Din plan');
    act(() => { knapp(host, 'Fullständig rapport').click(); });
    expect(host.textContent).toContain('1. Aktuellt kunnande');
    expect(host.textContent).toContain('2. Nästa steg');
    expect(host.textContent).toContain('3. Historik');
    expect(host.querySelectorAll('.st-punkt-kort').length).toBeGreaterThan(1);
    expect(knapp(host, '🖨 Skriv ut…')).not.toBeNull();
    act(() => { knapp(host, 'Enkel rapport').click(); });
    expect(host.querySelector('.st-enkel')).not.toBeNull();
    act(() => { knapp(host, '← Alla elever').click(); });
    expect(host.querySelector('.st-rapportrad')).not.toBeNull();
  });
});

describe('🌳 Trädet och lektionsnamn', () => {
  it('noderna är hopfällda tills man fäller ut, och vägen till vald nod hålls öppen', () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    // Tjänsten är vald → skolåret hålls öppet och tjänsten syns
    expect(treeKnapp(host, '💼 NO')).not.toBeNull();
    act(() => { treeKnapp(host, '💼 NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    expect(treeKnapp(host, '👥 8B')).not.toBeNull();

    // Fäll ut allt → knappen byter till fäll ihop; fäll ihop och välj skolåret:
    // då är bara skolårets väg öppen och klassen syns inte längre
    act(() => { knapp(host, '⊞ fäll ut').click(); });
    act(() => { knapp(host, '⊟ fäll ihop').click(); });
    act(() => { treeKnapp(host, '📅 2026/2027').click(); });
    expect([...host.querySelectorAll('.node')].some((n) => n.textContent?.includes('8B'))).toBe(false);
    act(() => { knapp(host, '⊞ fäll ut').click(); });
    expect(treeKnapp(host, '👥 8B')).not.toBeNull();
  });

  it('lektionens namn går att rätta i detaljplaneringen och kan återställas', async () => {
    const { lektionsNamn } = await import('@planner/kernel');
    expect(lektionsNamn({ avsnitt: '1.1 Negativa tal' }, { avsnittText: '1.1 Negativa tal (rättad)' })).toBe('1.1 Negativa tal (rättad)');
  });
});

describe('🎨 Rapportdesign', () => {
  it('startmall → block läggs till, markeras, flyttas med tangent och sparas; utskrift med mall i Rapporter', () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    skriv(input(host, 'Elevens namn'), 'Anna Berg');
    act(() => { knapp(host, '➕ Lägg till elev').click(); });

    // Designern nås från Rapporter
    act(() => { knapp(host, '📄 Rapporter').click(); });
    act(() => { knapp(host, '🎨 Rapportdesign').click(); });
    expect(host.textContent).toContain('Välj en mall till vänster');
    // Namnet frågas vid skapande; Döp om ändrar det
    window.prompt = () => 'Terminsrapport';
    act(() => { knapp(host, '✨ Börja med startmallen').click(); });
    expect((host.querySelector('input[aria-label="Mallens namn"]') as HTMLInputElement).value).toBe('Terminsrapport');
    window.prompt = () => 'Terminsrapport HT';
    act(() => { knapp(host, '✏ Döp om').click(); });
    expect((host.querySelector('input[aria-label="Mallens namn"]') as HTMLInputElement).value).toBe('Terminsrapport HT');
    // Avbrutet prompt (null) ändrar ingenting
    window.prompt = () => null;
    act(() => { knapp(host, '✏ Döp om').click(); });
    expect((host.querySelector('input[aria-label="Mallens namn"]') as HTMLInputElement).value).toBe('Terminsrapport HT');
    expect(host.querySelectorAll('.rd-block').length).toBeGreaterThan(8);
    expect(host.querySelector('.rd-block.rubrik')!.textContent).toContain('Rapport — Anna Berg'); // {elev} ifylld

    // Lägg till ett textblock via paletten, markera det, flytta med piltangent
    const antal = host.querySelectorAll('.rd-block').length;
    act(() => { knapp(host, 'Text').click(); });
    expect(host.querySelectorAll('.rd-block').length).toBe(antal + 1);
    const vald = host.querySelector('.rd-block.vald') as HTMLElement;
    expect(vald).not.toBeNull();
    const fore = vald.style.left;
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); });
    expect((host.querySelector('.rd-block.vald') as HTMLElement).style.left).not.toBe(fore);

    // Typografi: mallens rubrik/text-pt slår igenom på blocken, blockets egen vinner
    const rubrikPt = host.querySelector('input[aria-label="Rubrikstorlek pt"]') as HTMLInputElement;
    skriv(rubrikPt, '16');
    const text0 = host.querySelector('.rd-block.text') as HTMLElement;
    expect(text0.style.getPropertyValue('--rubrik-pt')).toBe('16pt');
    expect(text0.style.getPropertyValue('--brod-pt')).toBe('10pt');
    act(() => { text0.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })); });
    const egenPt = host.querySelector('input[aria-label="Blockets brödtextstorlek"]') as HTMLInputElement | null;
    if (egenPt !== null) { skriv(egenPt, '8'); expect((host.querySelector('.rd-block.vald') as HTMLElement).style.getPropertyValue('--brod-pt')).toBe('8pt'); }
    // Alla datablock har rubrik
    for (const el of host.querySelectorAll('.rd-block.kpi, .rd-block.laxkurva, .rd-block\\.begrepp-kvar')) expect(el.querySelector('.rd-blockrubrik')).not.toBeNull();

    // Passning: valet finns i verktygsraden, standard är att krympa texten
    const passning = host.querySelector('select[aria-label="Passning"]') as HTMLSelectElement;
    expect(passning.value).toBe('krymp');
    valj(passning, 'flytta');
    expect((host.querySelector('select[aria-label="Passning"]') as HTMLSelectElement).value).toBe('flytta');
    valj(host.querySelector('select[aria-label="Passning"]') as HTMLSelectElement, 'krymp');

    // Sida 2: läggs till, block hamnar där, utskriften får två ark
    act(() => { knapp(host, '＋').click(); });
    expect(host.querySelectorAll('.rd-sidflik').length).toBeGreaterThanOrEqual(3); // Sida 1, Sida 2, ＋(, 🗑)
    expect(host.querySelectorAll('.rd-block').length).toBe(0); // tom sida 2
    act(() => { knapp(host, 'KPI-kort').click(); });
    act(() => { knapp(host, 'KPI-kort').click(); });
    expect(host.querySelectorAll('.rd-block').length).toBe(2);
    // Markera båda (Ctrl+A) och linjera överkanter
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true })); });
    expect(host.querySelectorAll('.rd-block.vald').length).toBe(2);
    const topp = host.querySelector('button[aria-label="Överkanter"]') as HTMLButtonElement;
    expect(topp.disabled).toBe(false);
    act(() => { topp.click(); });
    const tops = [...host.querySelectorAll('.rd-block')].map((b) => (b as HTMLElement).style.top);
    expect(tops[0]).toBe(tops[1]);

    // Spara mallen → finns i strukturen; syns sedan som utskriftsval i Rapporter
    act(() => { knapp(host, '💾 Spara mall *').click(); });
    expect(lasStruktur().rapportmallar).toHaveLength(1);
    expect(lasStruktur().rapportmallar![0].namn).toBe('Terminsrapport HT');
    // Kopiera under nytt namn → två mallar med egna block-id:n
    window.prompt = () => 'Terminsrapport VT';
    act(() => { knapp(host, '⧉ Kopiera').click(); });
    expect(lasStruktur().rapportmallar!.map((m) => m.namn)).toEqual(['Terminsrapport HT', 'Terminsrapport VT']);
    const [a, b] = lasStruktur().rapportmallar!;
    expect(a.block.map((x) => x.id)).not.toEqual(b.block.map((x) => x.id));
    expect(a.block.length).toBe(b.block.length);
    expect(lasStruktur().rapportmallar![0].block.some((b) => b.typ === 'text')).toBe(true);

    act(() => { knapp(host, '← Rapporter').click(); });
    // Utan resultat visar listan eleven men rapporten går ändå att öppna
    const rad = host.querySelector('.st-rapportrad') as HTMLElement;
    act(() => { rad.click(); });
    act(() => { knapp(host, '🖨 Skriv ut…').click(); });
    const mallKnapp = [...host.querySelectorAll('.st-utskrift-knapp')].find((b) => b.textContent?.includes('Terminsrapport HT')) as HTMLButtonElement;
    expect(mallKnapp).not.toBeUndefined();
    act(() => { mallKnapp.click(); });
    expect(host.querySelectorAll('.rd-utskrift')).toHaveLength(2); // två sidor
    expect(knapp(host, '🖨 Skriv ut / PDF')).not.toBeNull();

    // Alla elever med mall: eleven utan resultat hoppas över → 0 sidor, men vyn och knappen finns
    act(() => { knapp(host, '← Tillbaka').click(); });
    act(() => { knapp(host, '← Alla elever').click(); });
    act(() => { knapp(host, '🖨 Skriv ut alla…').click(); });
    const allaMall = [...host.querySelectorAll('.st-utskrift-knapp')].find((b) => b.textContent?.includes('Terminsrapport HT')) as HTMLButtonElement;
    act(() => { allaMall.click(); });
    expect(host.querySelector('.rd-alla')).not.toBeNull();
    expect(host.textContent).toContain('utan resultat hoppas över');
    expect(knapp(host, '🖨 Skriv ut / spara som PDF')).not.toBeNull();
  });
});

describe('✨ Studio v3', () => {
  it('v3-skalet: sidopanel med Översikt/Planering/ämnen/Classroom/Resultat/Elever/Föräldrakontakt, filter i toppraden, struktur under Översikt, växling till v2', () => {
    localStorage.setItem('cp.layout', JSON.stringify('v3'));
    const host = render();
    // Sidopanelen som i designen
    for (const t of ['Översikt', 'Planering', 'Classroom', 'Resultat', 'Elever', 'Föräldrakontakt']) {
      expect([...host.querySelectorAll('.v3-nav')].some((b) => b.textContent?.trim() === t), t).toBe(true);
    }
    expect(host.querySelector('.v3-nav.act')!.textContent).toContain('Översikt');
    // Toppradens filter — Del 201: bara fälten sidan använder (Översikt: klass, läsår, period — inte sök)
    expect(host.querySelector('select[aria-label="Filter klass"]')).not.toBeNull();
    expect(host.querySelector('input[aria-label="Filter period"]')).not.toBeNull();
    expect(host.querySelector('input[aria-label="Filter sök"]')).toBeNull();
    // Översikt visar KPI-kort och "Data saknas" när inget finns, och strukturen (v2:s träd) ligger under
    expect(host.querySelectorAll('.v3-kpi').length).toBeGreaterThanOrEqual(4);
    expect(host.textContent).toContain('Data saknas');
    expect(host.querySelector('.v3-struktur')).not.toBeNull();
    expect(host.querySelector('.tree')).not.toBeNull(); // strukturträdet finns kvar
    // Bygg upp klass + ämne via strukturen → ämnet dyker upp i sidopanelen med sin ikon
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Biologi');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    const bio = [...host.querySelectorAll('.v3-nav')].find((b) => b.textContent?.trim() === 'Biologi') as HTMLButtonElement;
    expect(bio).not.toBeUndefined();
    expect(bio.querySelector('svg')).not.toBeNull();
    act(() => { bio.click(); });
    expect(host.querySelector('.v3-nav.act')!.textContent).toContain('Biologi');
    expect(host.textContent).toContain('Progression i kapitlet');
    // Alla vyer går att öppna
    for (const t of ['Planering', 'Classroom', 'Resultat', 'Elever', 'Föräldrakontakt']) {
      act(() => { ([...host.querySelectorAll('.v3-nav')].find((b) => b.textContent?.trim() === t) as HTMLButtonElement).click(); });
      expect(host.querySelector('.v3-nav.act')!.textContent, t).toContain(t);
    }
    // Datarepo: egen sida med nyckelfält, spara/ladda, böcker, mallar och anslutningstest
    act(() => { ([...host.querySelectorAll('.v3-nav')].find((b) => b.textContent?.trim() === 'Datarepo') as HTMLButtonElement).click(); });
    expect(host.querySelector('input[aria-label="Token"]')).not.toBeNull();
    for (const t of ['🔌 Testa anslutningen', 'Spara strukturen', 'Ladda strukturen', 'Hämta böcker', 'Hämta mallar']) expect(knapp(host, t), t).not.toBeNull();
    expect(knapp(host, 'Hämta böcker').disabled).toBe(true); // tomt token → avstängt
    skriv(host.querySelector('input[aria-label="Ägare"]') as HTMLInputElement, 'Mattias1970');
    skriv(host.querySelector('input[aria-label="Token"]') as HTMLInputElement, 'github_pat_test');
    expect(knapp(host, 'Hämta böcker').disabled).toBe(false);
    // Användarmenyn: verktygen (Ångra, Datarepo, Backup, Återställ) finns och v2 kan väljas
    act(() => { (host.querySelector('.v3-anvandare') as HTMLButtonElement).click(); });
    for (const t of ['↩ Ångra', '☁ Datarepo (GitHub)', '⬇ Backup']) expect(knapp(host, t)).not.toBeNull();
    act(() => { knapp(host, '🗂 Visa v2-flikarna').click(); });
    expect(knapp(host, '🗂 Struktur')).not.toBeNull(); // v2-flikarna
    act(() => { knapp(host, '✨ v3').click(); });
    expect(host.querySelector('.v3-sida')).not.toBeNull();
  });
});

describe('Del 138: ämnesikoner i v3-Planering', () => {
  it('ikonflik → toppradens ämnesfilter följer med; senast använda ämnet öppnas nästa gång', () => {
    localStorage.setItem('cp.layout', JSON.stringify('v3'));
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Biologi');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Kemi');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    const [bio, kemi] = lasStruktur().amnen;
    act(() => { ([...host.querySelectorAll('.v3-nav')].find((b) => b.textContent?.trim() === 'Planering') as HTMLButtonElement).click(); });
    const flik = (namn: string) => [...host.querySelectorAll<HTMLButtonElement>('[aria-label="Planera ämne"] [role="tab"]')].find((f) => f.textContent?.startsWith(namn))!;
    expect(flik('Biologi').getAttribute('aria-selected')).toBe('true');
    // Del 201: det öppna ämnet syns direkt i topplisten (inte "alla"), och Planering saknar "alla"-valen
    expect(select(host, 'Filter ämne').value).toBe(bio.id);
    expect([...select(host, 'Filter ämne').querySelectorAll('option')].some((o) => o.value === '')).toBe(false);
    expect(select(host, 'Filter klass').value).toBe(bio.klassId);
    expect(flik('Kemi').className).toContain('utan-plan');
    // Klick på Kemi-ikonen: fliken blir aktiv OCH toppradens ämnesfilter pekar på Kemi
    act(() => { flik('Kemi').click(); });
    expect(flik('Kemi').getAttribute('aria-selected')).toBe('true');
    expect(select(host, 'Filter ämne').value).toBe(kemi.id);
    expect(JSON.parse(localStorage.getItem('cp.planeringAmne')!)).toBe(kemi.id);
    // Toppradens filter → fliken följer
    valj(select(host, 'Filter ämne'), bio.id);
    expect(flik('Biologi').getAttribute('aria-selected')).toBe('true');
    // Ny sida: senast använda (Biologi via filtret) öppnas som standard
    act(() => { flik('Kemi').click(); });
    document.body.innerHTML = '';
    const host2 = render();
    act(() => { ([...host2.querySelectorAll('.v3-nav')].find((b) => b.textContent?.trim() === 'Planering') as HTMLButtonElement).click(); });
    const aktiv = host2.querySelector('[aria-label="Planera ämne"] [role="tab"][aria-selected="true"]')!;
    expect(aktiv.textContent).toContain('Kemi');
  });
});

describe('Del 139: lektionsregler och inga Del-etiketter', () => {
  it('Prio: reglerna visas utan "del 1/del 2", kan ändras, sparas som overlay och återställas; inga "· Del N" i Lektionsplan', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    expect(host.querySelector('.panel')!.textContent).not.toContain('· Del 1');
    act(() => { knapp(host, '📊 Årsöversikt').click(); });
    const panel = () => host.querySelector('.panel')!;
    expect(panel().textContent).toContain('Lektionsregler');
    expect(panel().textContent).toContain('Uppgiftsnivåer');
    expect(panel().textContent).not.toMatch(/del 1 arbetar|del 2 arbetar/);
    expect(panel().textContent).not.toContain('egna regler');
    // Ändra: skriv om Läxor-regeln, ta bort Inlämning, lägg till en ny
    act(() => { knapp(host, '✏ Ändra regler').click(); });
    skriv(input(host, 'Regel 4 rubrik'), 'Läxor');
    skrivArea(host.querySelector('textarea[aria-label="Regel 4 text"]') as HTMLTextAreaElement, 'Begreppen övas i Quizlet.');
    act(() => { (host.querySelector('button[aria-label="Ta bort regel 3"]') as HTMLButtonElement).click(); });
    act(() => { knapp(host, '➕ Ny regel').click(); });
    skriv(input(host, 'Regel 4 rubrik'), 'Mobiler');
    skrivArea(host.querySelector('textarea[aria-label="Regel 4 text"]') as HTMLTextAreaElement, 'Mobilen i skåpet.');
    act(() => { knapp(host, '💾 Spara regler').click(); });
    const bokId = lasStruktur().bocker[0].id;
    expect(lasStruktur().lektionsregler![bokId].map((r) => r.rubrik)).toEqual(['Lektionsstruktur (BAM)', 'Uppgiftsnivåer', 'Läxor', 'Mobiler']);
    expect(panel().textContent).toContain('Begreppen övas i Quizlet.');
    expect(panel().textContent).toContain('egna regler');
    expect(lasStruktur().bocker[0]).not.toHaveProperty('lektionsregler');   // boken rörs inte
    // Återställ
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    act(() => { knapp(host, '↺ Standard').click(); });
    expect(lasStruktur().lektionsregler![bokId]).toBeUndefined();
    expect(panel().textContent).toContain('Inlämning');
  });
});

describe('Del 140: planeringsmall', () => {
  it('📥 Planeringsmall slår ihop lektionsantal och lektionsplaner från terminsstart; lärarens texter behålls', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    const amneId = lasStruktur().amnen[0].id;
    expect(host.querySelectorAll('table.plan tbody tr').length).toBe(2);
    const mall = JSON.stringify({
      schema: 'classroom-planner-planeringsmall', version: 1, namn: 'Testmall', bokId: 'liber-matematik-y',
      lektionerPerDelkapitel: [{ antal: 3 }],
      lektionsplaner: { '1:1': { mal: 'Grunderna' }, '1:2#3': { mal: 'Repetition', uppgNiva1: 'Träna 1–5' }, '7:7': { mal: 'saknas' } },
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const fil = new File([mall], 'mall.json', { type: 'application/json' });
    const inp = host.querySelector('input[aria-label="Planeringsmall"]') as HTMLInputElement;
    Object.defineProperty(inp, 'files', { value: [fil] });
    await act(async () => { inp.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 20)); });
    const planer = lasStruktur().lektionsplaner.filter((p) => p.amneId === amneId);
    expect(planer.map((p) => `${p.lektionsIndex}:${p.mal}`).sort()).toEqual(['0:Grunderna', '2:Repetition']);
    expect(host.querySelectorAll('table.plan tbody tr').length).toBe(3);      // 3 lektioner på 1.1
    expect(alert.mock.calls.some((c) => String(c[0]).includes('7:7'))).toBe(true);
  });
});

describe('Del 126: omfång i SuperTeach', () => {
  it('chipparna finns, standard är aktivt kapitel och läxförhör, och omfånget syns i rubriken', () => {
    localStorage.removeItem('st.kallor'); localStorage.removeItem('st.omfang');
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Biologi');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); }); // tillbaka till klassen — elevfältet finns där
    skriv(input(host, 'Elevens namn'), 'Anna Berg');
    act(() => { knapp(host, '➕ Lägg till elev').click(); });
    act(() => { knapp(host, '📊 SuperTeach').click(); });
    const radio = [...host.querySelectorAll('[role="radiogroup"][aria-label="Omfång"] [role="radio"]')] as HTMLButtonElement[];
    expect(radio.map((b) => b.textContent?.split(' ·')[0].trim())).toEqual(['Aktivt kapitel', 'Hela terminen', 'Alla NO-ämnen', 'Alla NO-ämnen', 'Allt']);
    expect(radio[0].getAttribute('aria-checked')).toBe('true');
    // Läxförhör förvalt bland källchipparna
    expect(host.querySelector('.chipbtn.act')!.textContent).toContain('Läxförhör');
    act(() => { radio[2].click(); }); // alla NO · terminen
    expect(host.querySelector('h2')!.textContent).toMatch(/HT 20\d\d · Biologi/);
    expect(JSON.parse(localStorage.getItem('st.omfang')!)).toBe('no-termin');
  });
});

describe('Del 127: halvklasspass är laborationer', () => {
  it('halvklassämne får laborationer automatiskt; 🧪-fliken visar passen; teori på halvklasstid och ny laboration via valet; samma plan i kalendern', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host, BIOJSON); // boken måste finnas i biblioteket innan den kan kopplas
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Biologi');
    valj(select(host, 'Veckodag pass 1'), '2');   // A: tisdag
    valj(select(host, 'Veckodag pass 2'), '4');   // B: torsdag
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    const amne = lasStruktur().amnen[0];
    expect(amne).toMatchObject({ halvklass: true });
    // Boken kopplas på ämnessidan (som i de andra Biologi-testerna) och planeringen skapas
    valj(select(host, 'Bok för ämnet'), 'gleerups-biologi-8');
    expect(lasStruktur().amnen[0].bokId).toBe('gleerups-biologi-8');
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    // Lektionsplanen: halvklasspassen är laborationer — automatiskt
    expect(host.textContent).toContain('Laboration 1');
    act(() => { knapp(host, '🧪 Laborationer').click(); });
    expect(host.textContent).toContain('laborationspass');
    // Teori på halvklasstid: nästa teorilektion i planeringen
    const val = host.querySelector('select[aria-label^="Val för "]') as HTMLSelectElement;
    expect(val).not.toBeNull();
    valj(val, 'teori-nasta');
    const nyckel = val.getAttribute('aria-label')!.replace('Val för ', '');
    expect(lasStruktur().amnen[0].passVal![nyckel]).toEqual({ typ: 'teori', kalla: 'nasta' });
    expect(host.textContent).toContain('nästa i planeringen');
    // Ny laboration med egen rubrik på ett annat pass
    window.prompt = () => 'Fältstudie vid dammen';
    const val2 = host.querySelectorAll('select[aria-label^="Val för "]')[1] as HTMLSelectElement;
    valj(val2, 'lab-egen');
    expect(host.textContent).toContain('🧪 Fältstudie vid dammen');
    // Planera en laboration
    act(() => { knapp(host, '➕ Lägg till laboration').click(); });
    skriv(host.querySelector('input[aria-label="Laboration 1 rubrik"]') as HTMLInputElement, 'Mikroskopera celler');
    expect(lasStruktur().amnen[0].laborationer![0].rubrik).toBe('Mikroskopera celler');
    act(() => { knapp(host, '📝 Lektionsplan').click(); });
    expect(host.textContent).toContain('🧪 Mikroskopera celler');
    // Samma planering i kalendern (en plats för datat). Kalendern öppnar på dagens vecka,
    // så jämför den vecka som visas med planens rader för samma datum i stället för att
    // leta efter en viss laboration som kan ligga i en annan vecka.
    act(() => { knapp(host, '📆 Kalender').click(); });
    const st = lasStruktur();
    // Genomförd planering är låst till och med igår (frysdatumet sattes när planeringen skapades)
    const idag = new Date().toISOString().slice(0, 10);
    expect(st.amnen[0].planFrystTill).toBe(idag);
    const kal = kalenderHandelser(st, st.skolar[0].id, idag).filter((x) => x.amneId === st.amnen[0].id);
    expect(kal.some((x) => x.avsnitt === '🧪 Mikroskopera celler')).toBe(true);
    const planRader = planForAmne(st, st.amnen[0].id, idag).filter((r) => r.datum !== null);
    expect(kal.length).toBe(planRader.length);
    for (const h of kal) expect(planRader.some((r) => r.datum === h.datum && r.lektion.avsnitt === h.avsnitt), `${h.datum} ${h.avsnitt}`).toBe(true);
    // Veckovyn öppnar på dagens vecka: varje händelse kernelns kalender har den veckan syns i vyn
    const d = new Date(`${idag}T12:00:00Z`);
    const manDag = new Date(d); manDag.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const freDag = new Date(manDag); freDag.setUTCDate(manDag.getUTCDate() + 4);
    const iso = (x: Date) => x.toISOString().slice(0, 10);
    const veckans = kal.filter((h) => h.datum >= iso(manDag) && h.datum <= iso(freDag));
    const kalText = host.textContent ?? '';
    for (const h of veckans) expect(kalText, `${h.datum} ${h.avsnitt} saknas i veckovyn`).toContain(h.avsnitt);
  });
});

describe('Del 129: lektioner tas bort, ersätts och utökas i Lektionsplan', () => {
  const BOK129 = JSON.stringify({
    schema: 'classroom-planner-bok', version: 1,
    bok: { id: 'bok-129', titel: 'Matematik Z', förlag: 'Test', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '1': { name: 'Tal', col: '#2f5aa8' } } },
    lektioner: { '1': [
      { id: 1, type: 'regular', avsnitt: '1.1 Tal', del: 1, ett: '1–8', två: '9–16', tre: '17–20' },
      { id: 2, type: 'regular', avsnitt: '1.2 Potenser', del: 1, ett: '1–6', två: '7–12', tre: '13–15' },
      { id: 3, type: 'exam', avsnitt: 'Prov kap 1', del: 1 },
    ] },
  });
  const avsnitten = (host: HTMLElement) => [...host.querySelectorAll('table.plan tbody tr')].map((tr) => (tr.querySelector('td.lekt-avsnitt')?.textContent ?? '').replace(/ · del \d+/, ''));
  const nummer = (host: HTMLElement) => [...host.querySelectorAll('table.plan tbody tr')].map((tr) => tr.querySelector('td.lekt-nr')?.textContent ?? '');

  it('lektionsnummer, ämnesinställning 1–4, eget antal per delkapitel, ersätt, ta bort — genomförda lektioner låses och planerna följer lektionen', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-18T10:00:00Z'));   // tisdag — första lektionen (ons 19/8) ligger framåt
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host, BOK129);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'bok-129');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    act(() => { knapp(host, '📋 Planering').click(); }); lektionsplanMedVerktyg(host);

    // Lektionsnummer i Lektionsplan
    expect(nummer(host)).toEqual(['1', '2', '3']);
    expect(avsnitten(host)).toEqual(['1.1 Tal', '1.2 Potenser', 'Prov kap 1']);

    // Ämnesinställning: 2 lektioner per delkapitel (under 🗓 Schema) → Del 2 på varje delkapitel, inte på provet
    act(() => { knapp(host, '🗓 Schema').click(); });
    expect(select(host, 'Lektioner per delkapitel').value).toBe('1');
    valj(select(host, 'Lektioner per delkapitel'), '2');
    act(() => { knapp(host, '📝 Lektionsplan').click(); });
    expect(avsnitten(host)).toEqual(['1.1 Tal', '1.1 Tal', '1.2 Potenser', '1.2 Potenser', 'Prov kap 1']);
    expect(nummer(host)).toEqual(['1', '2', '3', '4', '5']);
    expect(lasStruktur().amnen[0].lektionerPerDelkapitel).toEqual([{ antal: 2 }]);

    // Ett enskilt delkapitel: 1.1 får tre lektioner, sedan två igen (Del 268: knappen ✏ i kolumnen Lekt., samma i alla planeringsvyer)
    const antalKnapp = (rad: number) => [...host.querySelectorAll('table.plan tbody tr')][rad - 1].querySelector('.antal-lekt button') as HTMLButtonElement | null;
    const sattAntal = (rad: number, n: number) => {
      act(() => { antalKnapp(rad)!.click(); });
      act(() => { (host.querySelector(`[role="dialog"] button[aria-label="${n} ${n === 1 ? 'lektion' : 'lektioner'}"]`) as HTMLButtonElement).click(); });
    };
    expect(antalKnapp(1)!.textContent).toBe('2 ✏');
    expect(antalKnapp(1)!.getAttribute('aria-label')).toBe('Ändra antal lektioner på 1.1 Tal');
    sattAntal(1, 3);
    expect(avsnitten(host).slice(0, 3)).toEqual(['1.1 Tal', '1.1 Tal', '1.1 Tal']);
    sattAntal(1, 2);
    expect(avsnitten(host)).toHaveLength(5);
    expect(antalKnapp(5)).toBeNull();   // provet utökas inte

    // Ersätt lektion 2 med en egen lektion, och tillbaka till bokens
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue('Fältstudie');
    valj(select(host, 'Åtgärd lektion 2'), 'egen');
    expect(avsnitten(host)[1]).toBe('Fältstudie · ersatt');
    valj(select(host, 'Åtgärd lektion 2'), 'aterstall');
    expect(avsnitten(host)[1]).toBe('1.1 Tal');
    // Ersätt med en lektion ur boken
    valj(select(host, 'Åtgärd lektion 4'), 'bok:1:1');
    expect(avsnitten(host)[3]).toBe('1.1 Tal · ersatt');
    valj(select(host, 'Åtgärd lektion 4'), 'aterstall');

    // Lektionsplanen följer sin lektion: kryssa lektion 3 avklarad, ta bort lektion 2 → 1.2 Del 1 är nu lektion 2 och fortfarande kryssad
    act(() => { input(host, 'Lektion 3 avklarad').click(); });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    valj(select(host, 'Åtgärd lektion 2'), 'bort');
    expect(avsnitten(host)).toEqual(['1.1 Tal', '1.2 Potenser', '1.2 Potenser', 'Prov kap 1']);
    expect(input(host, 'Lektion 2 avklarad').checked).toBe(true);
    expect(input(host, 'Lektion 3 avklarad').checked).toBe(false);
    expect(lasStruktur().amnen[0].lektionsVal).toEqual({ '1:1#2': { bort: true } });
    // Avbrutet borttag ändrar inget
    confirm.mockReturnValueOnce(false);
    valj(select(host, 'Åtgärd lektion 3'), 'bort');
    expect(avsnitten(host)).toHaveLength(4);
    prompt.mockRestore(); confirm.mockRestore();

    // Tiden går: ons 19/8 och 26/8 är genomförda — de kan inte ändras, det som kommer kan
    vi.setSystemTime(new Date('2026-08-27T10:00:00Z'));
    act(() => { knapp(host, '📆 Kalender').click(); });
    expect(host.textContent).toContain('1.2 Potenser');   // veckovyn (24–30/8) visar samma plan
    act(() => { knapp(host, '📋 Planering').click(); }); lektionsplanMedVerktyg(host);
    expect(select(host, 'Åtgärd lektion 1')).toBeNull();
    expect(select(host, 'Ändra genomförd lektion 1')).not.toBeNull();   // Del 200: genomförda rader har samma meny (med bekräftelse)
    expect(select(host, 'Åtgärd lektion 3')).not.toBeNull();
    // Del 268: antalet går att ändra också på avsnitt där lektioner har varit — knappen finns på både genomförda och kommande rader
    expect(antalKnapp(2)!.getAttribute('title')).toContain('nu 2 lektioner, 1 har varit');
    expect(antalKnapp(3)).not.toBeNull();
    const fore = avsnitten(host);
    act(() => { knapp(host, '🗓 Schema').click(); });
    valj(select(host, 'Lektioner per delkapitel'), '3');
    act(() => { knapp(host, '📝 Lektionsplan').click(); });
    // 1.1 (genomförd) behåller sin ena lektion, 1.2 får en tredje — lektion 1–2 orörda
    expect(avsnitten(host)).toEqual(['1.1 Tal', '1.2 Potenser', '1.2 Potenser', '1.2 Potenser', 'Prov kap 1']);
    expect(avsnitten(host).slice(0, 2)).toEqual(fore.slice(0, 2));
    expect(lasStruktur().amnen[0].lektionerPerDelkapitel).toEqual([{ antal: 2 }, { fran: '1:2', antal: 3 }]);
    const datum = [...host.querySelectorAll('table.plan tbody tr')].map((tr) => tr.querySelectorAll('td')[2].textContent);
    expect(datum.slice(0, 2)).toEqual(['2026-08-19', '2026-08-26']);

    // Ännu senare: 1.2 Del 1 och Del 2 är genomförda — delkapitlet kan aldrig få färre än två
    vi.setSystemTime(new Date('2026-09-03T10:00:00Z'));
    act(() => { knapp(host, '📆 Kalender').click(); });
    act(() => { knapp(host, '📋 Planering').click(); }); lektionsplanMedVerktyg(host);
    // Del 133: dagens/nästa lektion är markerad i Lektionsplan och förvald i Detaljplanering (ons 9/9 = lektion 4)
    expect(host.querySelector('table.plan tbody tr.aktuell td.lekt-nr')!.textContent).toBe('4');
    act(() => { knapp(host, '🧭 Detaljplanering').click(); });
    expect(select(host, 'Välj lektion').value).toBe('3');
    act(() => { knapp(host, '📝 Lektionsplan').click(); });
    expect(antalKnapp(3)!.getAttribute('title')).toContain('2 har varit');
    expect(antalKnapp(4)).not.toBeNull();
    expect(select(host, 'Åtgärd lektion 4')).not.toBeNull();
    // Lektionsnumret i lektionskortet och detaljplaneringen följer tabellen
    act(() => { [...host.querySelectorAll('table.plan tbody tr')][3].querySelector('td.lekt-avsnitt')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    expect(host.textContent).toContain('Lektion 4');
  });
});

describe('Del 130: tillfällen utan svar per fråga förklaras i frågematrisen; Alla tänder alla typer', () => {
  it('exit utan svar visas som förklarande rad, filregistret visar ✗ saknas, och typchipparna följer Alla', async () => {
    const { importeraResultat, registreraFil, laggTillSkolar, laggTillTjanst, laggTillKlass, laggTillAmne, laggTillElev, tomStruktur } = await import('@planner/kernel');
    let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
    s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO' });
    s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8B' });
    s = laggTillAmne(s, { id: 'bi', klassId: 'k', namn: 'Biologi', schema: [{ dag: 5, start: '08:10', slut: '09:10' }] });
    s = laggTillElev(s, { id: 'e1', klassId: 'k', namn: 'Anna Testsson', grupp: 'A' });
    s = laggTillElev(s, { id: 'e2', klassId: 'k', namn: 'Omar Provlund', grupp: 'B' });
    const svar = (a: boolean, b: boolean) => [{ fraga: 'Cellens chef?', svar: a ? 'D. • cellkärna' : 'A. • cellteorin', ratt: a, facit: 'D. • cellkärna' }, { fraga: 'Cellens hud?', svar: b ? 'C. • cellmembran' : 'B. • cellandning', ratt: b, facit: 'C. • cellmembran' }];
    // Exit torsdag 17/9 — klistrad, utan svar per fråga
    s = importeraResultat(s, { klassId: 'k', amneId: 'bi', kalla: 'socrative-exit', prov: '6.1 Begrepp + cellens delar', datum: '2026-09-17', tid: '09:31', rum: 'BIOLOGI8BB', rader: [
      { namn: 'Anna Testsson', poang: 1, maxPoang: 2 }, { namn: 'Omar Provlund', poang: 2, maxPoang: 2 }] }).s;
    s = registreraFil(s, { amneId: 'bi', filnamn: 'exit.xlsx', importerad: '2026-09-20T10:00:00Z', kalla: 'socrative-exit', prov: '6.1 Begrepp + cellens delar', datum: '2026-09-17', traffar: 2, rum: 'BIOLOGI8BB' });
    // Läxförhör fredag 18/9 — ur Excel, med svar
    s = importeraResultat(s, { klassId: 'k', amneId: 'bi', kalla: 'socrative-laxforhor', prov: '6.1 Begrepp + cellens delar', datum: '2026-09-18', tid: '08:32', rum: 'BIOLOGI8BB', rader: [
      { namn: 'Anna Testsson', poang: 1, maxPoang: 2, svar: svar(true, false) }, { namn: 'Omar Provlund', poang: 2, maxPoang: 2, svar: svar(true, true) }] }).s;
    s = registreraFil(s, { amneId: 'bi', filnamn: 'lax.xlsx', importerad: '2026-09-20T10:00:00Z', kalla: 'socrative-laxforhor', prov: '6.1 Begrepp + cellens delar', datum: '2026-09-18', traffar: 2, rum: 'BIOLOGI8BB' });
    window.localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(s));
    localStorage.setItem('st.kallor', JSON.stringify(['socrative-laxforhor', 'socrative-exit']));

    const host = render();
    act(() => { knapp(host, '📊 SuperTeach').click(); });
    valj(select(host, 'SuperTeach ämne'), 'bi');

    // Matrisen: läxförhöret som vanlig rad, exit-tillfället som förklarande rad — inte tyst borta
    const tabell = host.querySelector('.st-fmtabell')!;
    expect(tabell.querySelectorAll('tbody tr')).toHaveLength(2);
    const utan = tabell.querySelector('tr.st-fm-utansvar')!;
    expect(utan.textContent).toContain('17 sep');
    expect(utan.textContent).toContain('2 resultat utan svar per fråga');
    expect(utan.textContent).toContain('importera om');
    // Dagfiltret listar båda dagarna (samma som förut)
    expect([...select(host, 'Lektionsdag').querySelectorAll('option')].map((o) => o.textContent)).toEqual(['alla', 'tor 17 sep · exit', 'fre 18 sep · läxförhör']);

    // Typ-chipparna: Alla tänder alla; ett klick på Exit släcker bara Exit; tänds den igen är det Alla
    const chip = (t: string) => [...host.querySelectorAll<HTMLButtonElement>('.st-fmverktyg .chipbtn')].find((b) => b.textContent === t)!;
    // Del 250: typvalet börjar som källvalet överst (läxförhör + exit) — Övning är släckt, alltså inte Alla
    expect(['Alla', 'Läxförhör', 'Exit', 'Övning'].map((t) => chip(t).classList.contains('act'))).toEqual([false, true, true, false]);
    act(() => { chip('Övning').click(); });
    expect(['Alla', 'Läxförhör', 'Exit', 'Övning'].map((t) => chip(t).classList.contains('act'))).toEqual([true, true, true, true]);
    act(() => { chip('Exit').click(); });
    expect(['Alla', 'Läxförhör', 'Exit', 'Övning'].map((t) => chip(t).classList.contains('act'))).toEqual([false, true, false, true]);
    expect(tabell.querySelector('tr.st-fm-utansvar')).toBeNull();   // exit-raden följer typfiltret
    act(() => { chip('Exit').click(); });
    expect(chip('Alla').classList.contains('act')).toBe(true);
    act(() => { chip('Läxförhör').click(); });                         // Alla → bara Läxförhör släckt
    expect(['Alla', 'Läxförhör', 'Exit', 'Övning'].map((t) => chip(t).classList.contains('act'))).toEqual([false, false, true, true]);
    act(() => { chip('Alla').click(); });
    expect(chip('Läxförhör').classList.contains('act')).toBe(true);

    // Filregistret: kolumnen Frågesvar
    const filer = host.querySelector('.st-filer')!;
    act(() => { (filer.querySelector('summary') as HTMLElement).click(); });
    const rader = [...filer.querySelectorAll('tbody tr')].map((tr) => tr.textContent ?? '');
    expect(rader.find((r) => r.includes('2026-09-17'))).toContain('✗ saknas');
    expect(rader.find((r) => r.includes('2026-09-18'))).toContain('✓ 2 frågor');
  });
});

describe('Del 141: elevfilter för hela dashboarden, fällbara widgets, fråga + svar, Svåra begrepp', () => {
  async function fixtur() {
    const { importeraResultat, registreraFil, laggTillSkolar, laggTillTjanst, laggTillKlass, laggTillAmne, laggTillElev, tomStruktur } = await import('@planner/kernel');
    let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
    s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO' });
    s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8B' });
    s = laggTillAmne(s, { id: 'bi', klassId: 'k', namn: 'Biologi', schema: [{ dag: 5, start: '08:10', slut: '09:10' }] });
    s = laggTillElev(s, { id: 'e1', klassId: 'k', namn: 'Anna Testsson', grupp: 'A' });
    s = laggTillElev(s, { id: 'e2', klassId: 'k', namn: 'Omar Provlund', grupp: 'B' });
    s = laggTillElev(s, { id: 'e3', klassId: 'k', namn: 'Pia Övnegård', grupp: 'B' });
    const svar = (a: boolean, b: boolean) => [{ fraga: 'Cellens chef?', svar: a ? 'D. • cellkärna' : 'A. • cellteorin', ratt: a, facit: 'D. • cellkärna' }, { fraga: 'Cellens hud?', svar: b ? 'C. • cellmembran' : 'B. • cellandning', ratt: b, facit: 'C. • cellmembran' }];
    // Tre läxförhör: Anna stark, Omar svag (riskzon), Pia borta två gånger (närvaro 33 %)
    let nr = 0;
    const prov = (datum: string, rader: Array<{ namn: string; a: boolean; b: boolean }>) => {
      nr += 1;
      s = importeraResultat(s, { klassId: 'k', amneId: 'bi', kalla: 'socrative-laxforhor', prov: `Läxförhör ${nr}`, datum, tid: '08:32', rum: 'BIOLOGI8BB',
        rader: rader.map((r) => ({ namn: r.namn, poang: (r.a ? 1 : 0) + (r.b ? 1 : 0), maxPoang: 2, svar: svar(r.a, r.b) })) }).s;
      s = registreraFil(s, { amneId: 'bi', filnamn: `lax-${datum}.xlsx`, importerad: '2026-09-20T10:00:00Z', kalla: 'socrative-laxforhor', prov: `Läxförhör ${nr}`, datum, traffar: rader.length, rum: 'BIOLOGI8BB' });
    };
    prov('2026-09-04', [{ namn: 'Anna Testsson', a: true, b: true }, { namn: 'Omar Provlund', a: false, b: false }, { namn: 'Pia Övnegård', a: true, b: true }]);
    prov('2026-09-14', [{ namn: 'Anna Testsson', a: true, b: true }, { namn: 'Omar Provlund', a: true, b: false }]);
    prov('2026-09-25', [{ namn: 'Anna Testsson', a: true, b: true }, { namn: 'Omar Provlund', a: false, b: false }]);
    window.localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(s));
    localStorage.setItem('st.kallor', JSON.stringify(['socrative-laxforhor', 'socrative-exit']));
    const host = render();
    act(() => { knapp(host, '📊 SuperTeach').click(); });
    valj(select(host, 'SuperTeach ämne'), 'bi');
    return host;
  }

  it('elevfiltret ligger i filterraden, kluster/närvaro/bocklista väljer elever och alla grafer följer urvalet', async () => {
    const host = await fixtur();
    const filter = host.querySelector('.st-elevfilter:not(.st-periodfilter)')!;
    expect(filter.querySelector('summary')!.textContent).toContain('Alla elever');
    expect(filter.querySelector('summary')!.textContent).toContain('(3)');
    // Frågematris och Elev × prov visar tre elever
    expect(host.querySelector('.st-elevprov .st-matris tbody')!.querySelectorAll('tr')).toHaveLength(3);

    // Trendkluster → Riskzon väljer Omar (snitt 33 % < 90 %)
    const klusterChip = (t: string) => [...filter.querySelectorAll<HTMLButtonElement>('.st-klusterchip')].find((b) => b.textContent?.includes(t))!;
    expect(klusterChip('Riskzon').textContent).toContain('1');
    act(() => { klusterChip('Riskzon').click(); });
    expect(filter.querySelector('summary')!.textContent).toContain('1 av 3 elever · Riskzon');
    expect(host.querySelector('.st-urvalsrad')!.textContent).toContain('Alla grafer visar 1 av 3 elever');
    expect(host.querySelector('.st-elevprov .st-matris tbody')!.querySelectorAll('tr')).toHaveLength(1);
    expect(host.querySelector('.st-elevprov .st-matris tbody')!.textContent).toContain('Omar Provlund');
    expect(host.querySelector('.st-narvarolista')!.textContent).not.toContain('Anna Testsson');
    expect(host.querySelector('.st-narvarolista')!.textContent).toContain('Omar Provlund');
    // Trendkoll räknas på urvalet: bara Omar i tabellen
    expect(host.querySelector('.st-trendkoll')!.textContent).toContain('Omar Provlund');
    expect(host.querySelector('.st-trendkoll')!.textContent).not.toContain('Anna Testsson');
    // Frågematrisens celler: 0 % rätt på fråga 1 första förhöret (bara Omar räknas)
    const forstaRad = host.querySelector('.st-fmtabell tbody tr')!;
    expect(forstaRad.querySelector('.st-fmruta')!.getAttribute('title')).toContain('0 % rätt (0/1)');

    // Klusterkortet i widgeten är markerat, ett klick till släpper filtret
    const riskKort = host.querySelector('.st-klusterkort.riskzon')!;
    expect(riskKort.classList.contains('valt')).toBe(true);
    act(() => { (riskKort as HTMLElement).click(); });
    expect(filter.querySelector('summary')!.textContent).toContain('Alla elever');

    // Närvaro ⬇ under 80 % → Pia (33 %)
    act(() => { knapp(host, '⬇ välj elever med närvaro under 80 %').click(); });
    expect(filter.querySelector('summary')!.textContent).toContain('1 av 3 elever · närvaro under 80 %');
    expect(host.querySelector('.st-elevprov .st-matris tbody')!.textContent).toContain('Pia Övnegård');
    valj(select(host, 'Närvaro under eller minst'), 'over');
    expect(filter.querySelector('summary')!.textContent).toContain('2 av 3 elever · närvaro minst 80 %');

    // Bocklistan: kryssa i Pia igen → egen lista med 3 elever; ✕ visar alla
    const kryss = (n: string) => filter.querySelector(`input[aria-label="Elev ${n}"]`) as HTMLInputElement;
    expect(kryss('Pia Övnegård').checked).toBe(false);
    act(() => { kryss('Pia Övnegård').click(); });
    expect(filter.querySelector('summary')!.textContent).toContain('3 av 3 elever · 3 elever');
    act(() => { (filter.querySelector('button[aria-label="Visa alla elever"]') as HTMLButtonElement).click(); });
    expect(filter.querySelector('summary')!.textContent).toContain('Alla elever');
    expect(host.querySelector('.st-urvalsrad')).toBeNull();
  });

  it('alla rutor är fällbara widgets med miniatyr; ordningen är frågematris → resultat per delkapitel/svåra begrepp → trendkoll; klick på en ruta visar fråga och rätt svar', async () => {
    const host = await fixtur();
    const stVy = host.querySelector('.superteach')!;
    const pos = (sel: string) => [...stVy.querySelectorAll('*')].findIndex((el) => el.matches(sel));
    expect(pos('.st-fragematris')).toBeLessThan(pos('.st-led'));
    expect(pos('.st-led')).toBeLessThan(pos('.st-fastnat'));
    expect(pos('.st-fastnat')).toBeLessThan(pos('.st-trendkoll'));
    // Rubrikerna
    const rubriker = [...stVy.querySelectorAll('details.st-widget > summary > b')].map((b) => b.textContent ?? '');
    expect(rubriker.some((r) => r.includes('Resultat per delkapitel'))).toBe(true);
    expect(rubriker.some((r) => r.includes('Svåra begrepp'))).toBe(true);
    expect(stVy.textContent).not.toContain('Begrepp som fastnat');
    expect(stVy.textContent).not.toContain('Delkapitel i förhören');
    // Öppna från start: frågematris, resultat per delkapitel, svåra begrepp — övriga hopfällda med miniatyr
    const w = (id: string) => host.querySelector(`#${id}`) as HTMLDetailsElement;
    expect(w('st-fragematris').open).toBe(true);
    expect(w('st-led').open).toBe(true);
    expect(w('st-trendkoll').open).toBe(false);
    expect(w('st-trendkoll').querySelector('summary .st-mini')!.textContent).toContain('netto');
    expect(w('st-sekt-narv').querySelector('summary .st-mini svg.st-spark')).not.toBeNull();
    expect(w('st-fragematris').querySelector('summary .st-mini .st-mini-remsa i')).not.toBeNull();
    // Fälla ut sparas per webbläsare (jsdom köar toggle-händelsen — skicka den själv)
    act(() => { (w('st-trendkoll').querySelector('summary') as HTMLElement).click(); w('st-trendkoll').dispatchEvent(new Event('toggle')); });
    expect(w('st-trendkoll').open).toBe(true);
    expect(JSON.parse(localStorage.getItem('classroom-planner.studio.st-widgets')!)).toEqual({ 'st-trendkoll': true });
    // ℹ i rubriken öppnar förklaringen utan att fälla ihop rutan
    act(() => { (w('st-fragematris').querySelector('summary button[aria-label^="Vad betyder"]') as HTMLButtonElement).click(); });
    expect(host.querySelector('.st-info-popup')).not.toBeNull();
    expect(w('st-fragematris').open).toBe(true);
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });

    // Klick på en ruta: fråga OCH rätt svar
    act(() => { (host.querySelector('.st-fmtabell tbody tr .st-fmruta') as HTMLElement).click(); });
    const vald = host.querySelector('.st-fmvald')!;
    expect(vald.textContent).toContain('Cellens chef?');
    expect(vald.textContent).toContain('Rätt svar');
    expect(vald.textContent).toContain('cellkärna');
    // Med en elev vald visas elevens svar per förhör
    act(() => { [...host.querySelectorAll<HTMLButtonElement>('.st-led .chipbtn')].find((b) => b.textContent === 'Omar Provlund')!.click(); });
    const svar = [...host.querySelectorAll('.st-fmvald .st-fmsvar')].map((x) => x.textContent ?? '');
    expect(svar).toHaveLength(3);
    expect(svar[0]).toContain('cellteorin');
    expect(svar[0]).toContain('✗');
    expect(svar[1]).toContain('cellkärna');
    expect(svar[1]).toContain('✓');
  });

  it('laborationsgrupper: Excel-tabell med Grupp A/Grupp B klistras in, dubbelnamn matchar, elever som saknas i listan pekas ut och kan tas bort', async () => {
    const { laggTillSkolar, laggTillTjanst, laggTillKlass, laggTillElev, tomStruktur } = await import('@planner/kernel');
    let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
    s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO' });
    s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8B' });
    s = laggTillElev(s, { id: 'e1', klassId: 'k', namn: 'Jack Sixten Provlund', grupp: 'B' });
    s = laggTillElev(s, { id: 'e2', klassId: 'k', namn: 'Sixten Testsson', grupp: 'A' });
    s = laggTillElev(s, { id: 'e3', klassId: 'k', namn: 'Denys Övnegård', grupp: 'A' });
    window.localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(s));
    const host = render();
    act(() => { treeKnapp(host, '💼 NO').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    skrivArea(host.querySelector('textarea[aria-label="Grupplista"]') as HTMLTextAreaElement, '\tGrupp A\tGrupp B\nJack Sixten\tA\t\nSixten\t\tB\n');
    const ruta = host.querySelector('.grupp-import')!;
    expect(ruta.textContent).toContain('2 elever matchade');
    expect(ruta.textContent).not.toContain('Finns inte i 8B');
    expect(ruta.querySelector('.st-ejlistade')!.textContent).toContain('Saknas i listan (1): Denys Övnegård');
    window.confirm = () => true;
    act(() => { (ruta.querySelector('button[aria-label="Ta bort Denys Övnegård"]') as HTMLButtonElement).click(); });
    expect(lasStruktur().elever.map((e) => e.id)).toEqual(['e1', 'e2']);
    act(() => { knapp(host, '🧪 Sätt grupper').click(); });
    expect(lasStruktur().elever.map((e) => `${e.id}:${e.grupp}`)).toEqual(['e1:A', 'e2:B']);
  });
});

describe('Del 143: byt grupp A/B med ett klick, redigerbar BAM i detaljplaneringen', () => {
  it('gruppväxlaren i Elever-vyn och i SuperTeach-fokus flyttar eleven mellan A och B', async () => {
    const { importeraResultat, laggTillSkolar, laggTillTjanst, laggTillKlass, laggTillAmne, laggTillElev, tomStruktur } = await import('@planner/kernel');
    let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
    s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO' });
    s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8B' });
    s = laggTillAmne(s, { id: 'bi', klassId: 'k', namn: 'Biologi', schema: [{ dag: 5, start: '08:10', slut: '09:10' }] });
    s = laggTillElev(s, { id: 'e1', klassId: 'k', namn: 'Anna Testsson', grupp: 'A' });
    s = laggTillElev(s, { id: 'e2', klassId: 'k', namn: 'Omar Provlund', grupp: 'B' });
    s = importeraResultat(s, { klassId: 'k', amneId: 'bi', kalla: 'socrative-laxforhor', prov: 'Läxförhör 1', datum: '2026-09-04', tid: '08:32', rum: 'BIOLOGI8BB',
      rader: [{ namn: 'Anna Testsson', poang: 2, maxPoang: 2 }, { namn: 'Omar Provlund', poang: 1, maxPoang: 2 }] }).s;
    window.localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(s));
    const host = render();

    // Elever-vyn (📄 Rapporter): kolumnen Grupp har växlaren, klick på B flyttar Anna utan att öppna rapporten
    act(() => { knapp(host, '📄 Rapporter').click(); });
    const rubriker = [...host.querySelectorAll('.st-tabell thead th')].map((th) => th.textContent);
    expect(rubriker).toContain('Grupp');
    expect(rubriker).toContain('Svåra begrepp');
    const vaxlare = host.querySelector<HTMLElement>('[aria-label="Grupp för Anna Testsson"]')!;
    expect(vaxlare.querySelector('button[aria-pressed="true"]')!.textContent).toBe('A');
    act(() => { [...vaxlare.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'B')!.click(); });
    expect(lasStruktur().elever.find((e) => e.id === 'e1')!.grupp).toBe('B');
    expect(host.querySelector('[aria-label="Grupp för Anna Testsson"] button[aria-pressed="true"]')!.textContent).toBe('B');
    expect(host.querySelector('.st-fokus-bak')).toBeNull();

    // SuperTeach-fokus: samma växlare i elevhuvudet, tillbaka till A
    act(() => { knapp(host, '📊 SuperTeach').click(); });
    valj(select(host, 'SuperTeach ämne'), 'bi');
    act(() => { ([...host.querySelectorAll<HTMLButtonElement>('.st-matris .linkbtn')].find((b) => b.textContent === 'Anna Testsson'))!.click(); });
    const fokus = host.querySelector('.st-fokus-bak')!;
    const vaxlare2 = fokus.querySelector<HTMLElement>('[aria-label="Grupp för Anna Testsson"]')!;
    expect(vaxlare2.querySelector('button[aria-pressed="true"]')!.textContent).toBe('B');
    act(() => { [...vaxlare2.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'A')!.click(); });
    expect(lasStruktur().elever.find((e) => e.id === 'e1')!.grupp).toBe('A');
  });

  it('BAM kan redigeras per lektion: egna delar med egna tider på tavlan, avvikelsevarning och återgång till standard', async () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'liber-matematik-y');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    act(() => { knapp(host, '🧭 Detaljplanering').click(); });
    expect(host.textContent).toContain('TAVLAN');

    // Standard-BAM: tavlan börjar 09:00 och slutar 10:00, ingen varning
    const tider = () => [...host.querySelectorAll('.ls-tid .ls-tid-t')].map((x) => x.textContent);
    // Lektion 1 saknar läxförhör → tavlan börjar med genomgången 09:10 (standardens läxförhörsplats hålls fri), slutar 10:00
    expect(tider()).toEqual(['09:10–09:25', '09:25–09:50', '09:50–10:00']);
    expect(host.querySelector('.ls-tider .status.warn')).toBeNull();
    const amneId = lasStruktur().amnen.find((a) => a.namn === 'Matematik')!.id;
    expect((lasStruktur().lektionsplaner ?? []).some((p) => p.amneId === amneId && p.bam !== undefined)).toBe(false);

    // Öppna redigeringen: delarna förifylls från standard, del 1 får 20 min och en egen text
    act(() => { knapp(host, '✏ Ändra BAM').click(); });
    // Förifyllt utan läxförhör: genomgången har fått läxförhörets 10 minuter (25 min), summan är passets 60
    const antalDelar = host.querySelectorAll('.bam-red tbody tr').length;
    expect(antalDelar).toBe(3);
    expect(input(host, 'Namn del 1').value).toBe('Genomgång');
    expect(input(host, 'Minuter del 1').value).toBe('25');
    expect(host.querySelector('.bam-red')!.textContent).toContain('summa 60 min');
    skriv(input(host, 'Minuter del 1'), '20');
    skriv(input(host, 'Text del 1'), 'sal 214');
    act(() => { knapp(host, '➕ Ny del').click(); });
    expect(host.querySelectorAll('.bam-red tbody tr')).toHaveLength(antalDelar + 1);
    skriv(input(host, `Namn del ${antalDelar + 1}`), 'Fråga på allt');
    skriv(input(host, `Minuter del ${antalDelar + 1}`), '10');
    act(() => { knapp(host, '💾 Spara BAM').click(); });

    const lp = (lasStruktur().lektionsplaner ?? []).find((p) => p.amneId === amneId && p.bam !== undefined)!;
    expect(lp).toBeDefined();
    expect(lp.bam![0]).toMatchObject({ namn: 'Genomgång', minuter: 20, text: 'sal 214' });
    expect(lp.bam!.at(-1)).toMatchObject({ namn: 'Fråga på allt', minuter: 10 });
    // Tavlan följer de egna tiderna: del 1 = 09:00–09:20, sista delen är den nya
    expect(tider()[0]).toBe('09:00–09:20');
    const rader = [...host.querySelectorAll('.ls-tid')];
    expect(rader[0].textContent).toContain('sal 214');
    expect(rader.at(-1)!.textContent).toContain('Fråga på allt');
    // Summan skiljer sig från passets 60 minuter → varning
    expect(host.querySelector('.ls-tider .status.warn')!.textContent).toContain('minuter');
    expect(host.textContent).toContain('egna delar');

    // ↺ standard tar bort de egna delarna och tavlan blir som förut
    act(() => { knapp(host, '↺ standard').click(); });
    expect((lasStruktur().lektionsplaner ?? []).some((p) => p.amneId === amneId && p.bam !== undefined)).toBe(false);
    expect(tider().at(-1)!.endsWith('10:00')).toBe(true);
    expect(host.querySelector('.ls-tider .status.warn')).toBeNull();
  });
});

describe('Del 144: vägen till provet på ämnessidan — alla avsnitt som boxar, klick ger info', () => {
  const MATTEJSON = JSON.stringify({
    schema: 'classroom-planner-bok', version: 1,
    bok: { id: 'liber-matematik-y', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8,
      kapitelMeta: { '1': { name: 'Tal', col: '#2f5aa8' }, '2': { name: 'Geometri', col: '#2e7d46' } } },
    lektioner: {
      '1': [
        { id: 1, type: 'regular', avsnitt: '1.1 Bråk', del: 1, ett: '1–8', två: '9–16', tre: '—', sidor_teori: 's. 10–13', begrepp: 'täljare, nämnare', mal: 'förkorta bråk\nförlänga bråk' },
        { id: 2, type: 'regular', avsnitt: '1.1 Bråk', del: 2, ett: '—', två: '17–24', tre: '25–32', sidor_teori: 's. 13–15' },
        { id: 3, type: 'repetition', avsnitt: 'Blandade uppgifter', del: 1, ett: '40–47', två: '48–55', tre: '56–63', sidor_teori: 's. 20–22', mal: 'Repetera hela kapitlet.' },
        { id: 4, type: 'review', avsnitt: 'Sammanfattning', del: 1, sidor_teori: 's. 23' },
      ],
      '2': [{ id: 1, type: 'regular', avsnitt: '2.1 Vinklar', del: 1, ett: '1–10', sidor_teori: 's. 30–33', begrepp: 'vinkel' }],
    },
  });

  it('boxar i planeringsordning med status gjord/pågår/kommande, provet sist, klick visar uppgifter per nivå, mål och begrepp', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-26T10:00:00Z')); // onsdag: lektion 2 idag
    const { bokFromImport, laggTillAmne, laggTillEgenRad, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, sattLektionsplan, sparaBok, tomStruktur } = await import('@planner/kernel');
    const bok = bokFromImport(MATTEJSON);
    let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
    s = sparaBok(s, bok);
    s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
    s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8B' });
    s = laggTillAmne(s, { id: 'ma', klassId: 'k', namn: 'Matematik', bokId: bok.id, schema: [{ dag: 3, start: '09:00', slut: '10:00' }] });
    s = registreraPlanering(s, { id: 'pl', amneId: 'ma', bokId: bok.id, skapad: '2026-08-10' });
    s = laggTillEgenRad(s, 'ma', { id: 'er1', position: 4, rubrik: 'Prov kapitel 1', typ: 'prov' }, '2026-08-17');
    s = sattLektionsplan(s, { id: 'lp0', amneId: 'ma', lektionsIndex: 0, klar: true, uppgNiva2: '9–14' });
    window.localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(s));
    localStorage.setItem('cp.layout', JSON.stringify('v3'));
    const host = render();
    act(() => { ([...host.querySelectorAll('.v3-nav')].find((b) => b.textContent?.trim() === 'Matematik') as HTMLButtonElement).click(); });

    const vag = host.querySelector('.v3-vag')!;
    expect(vag.textContent).toContain('Kap 1 Tal – Vägen till provet');
    expect(vag.textContent).toContain('3 avsnitt · 1 av 5 lektioner gjorda · prov 2026-09-16');
    const boxar = [...vag.querySelectorAll<HTMLButtonElement>('.v3-vagbox')];
    expect(boxar.map((b) => b.getAttribute('aria-label'))).toEqual([
      '1.1 Bråk: Pågår', 'Blandade uppgifter: Kommande', 'Sammanfattning: Kommande', 'Prov kapitel 1: Kommande',
    ]);
    expect(boxar[0].textContent).toContain('2 lektioner · ons 19/8 – ons 26/8');
    expect(boxar[0].textContent).toContain('Pågår · 1/2');
    // Vecka i varje box: 1.1 spänner v.34–35, Blandade v.36, provet v.38
    expect(boxar.map((b) => b.querySelector('.v3-vag-vecka')!.textContent)).toEqual(['📅 v.34–35', '📅 v.36', '📅 v.37', '📅 v.38']);
    expect(boxar[3].className).toContain('prov');
    expect(vag.querySelector('.v3-vag-info')).toBeNull();

    // Klick på 1.1 → infopanel: Del 1 gjord (kryss) med lärarens eget TVÅ-intervall, Del 2 idag, mål och begrepp
    act(() => { boxar[0].click(); });
    const info = vag.querySelector('.v3-vag-info')!;
    expect(info.getAttribute('aria-label')).toBe('Om 1.1 Bråk');
    expect(info.textContent).toContain('Delkapitel 1.1 · s. 10–15');
    const lekt = [...info.querySelectorAll('.v3-vag-lektion')];
    expect(lekt).toHaveLength(2);
    expect(lekt[0].textContent).toContain('Del 1');
    expect(lekt[0].textContent).toContain('✔ gjord');
    expect(lekt[0].querySelector('.v3-vag-nivaer')!.textContent).toBe('Uppgifter: ETT 1–8TVÅ 9–14');
    expect(lekt[1].textContent).toContain('Del 2');
    expect(lekt[1].textContent).toContain('● idag');
    expect(lekt[1].querySelector('.v3-vag-nivaer')!.textContent).toBe('Uppgifter: TVÅ 17–24TRE 25–32');
    expect([...info.querySelectorAll('.v3-vag-mal li')].map((li) => li.textContent)).toEqual(['förkorta bråk', 'förlänga bråk']);
    expect([...info.querySelectorAll('.v3-vag-begrepp .v3-chip')].map((c) => c.textContent)).toEqual(['täljare', 'nämnare']);
    expect(boxar[0].getAttribute('aria-pressed')).toBe('true');

    // Blandade uppgifter: tre nivåer och målet; provet: egen rad utan uppgifter
    act(() => { boxar[1].click(); });
    expect(vag.querySelector('.v3-vag-info')!.textContent).toContain('Blandade uppgifter · s. 20–22');
    expect(vag.querySelector('.v3-vag-nivaer')!.textContent).toBe('Uppgifter: ETT 40–47TVÅ 48–55TRE 56–63');
    expect(vag.querySelector('.v3-vag-mal')!.textContent).toContain('Repetera hela kapitlet.');
    act(() => { boxar[3].click(); });
    expect(vag.querySelector('.v3-vag-info')!.textContent).toContain('Prov kapitel 1 ons 16/9 · v.38 · ○ kommer');
    expect(vag.querySelector('.v3-vag-nivaer')).toBeNull();

    // "Öppna lektionen →" hoppar till detaljplaneringen för rätt lektion
    act(() => { boxar[0].click(); });
    act(() => { ([...vag.querySelectorAll<HTMLButtonElement>('.v3-vag-lektion .v3-lank')][1]).click(); });
    expect(host.textContent).toContain('TAVLAN');
    expect((select(host, 'Välj lektion') as HTMLSelectElement).value).toBe('1');

    // Kapitelväljaren: kapitel 2 har inget prov planerat
    valj(select(host, 'Kapitel på vägen'), '2');
    expect(host.querySelector('.v3-vag')!.textContent).toContain('Kap 2 Geometri – Vägen till provet');
    expect(host.querySelector('.v3-vag .v3-kedja-kort.prov.saknas')!.textContent).toContain('inte planerat än');
    expect(host.querySelector('.v3-vag .v3-vag-info')).toBeNull();
  });
});

describe('Del 149: kurser (delkapitel) flyttas fram och tillbaka', () => {
  const BOK149 = JSON.stringify({
    schema: 'classroom-planner-bok', version: 1,
    bok: { id: 'bok-149', titel: 'Matematik Z', förlag: 'Test', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '1': { name: 'Tal', col: '#2f5aa8' } } },
    lektioner: { '1': [
      { id: 1, type: 'regular', avsnitt: '1.1 Tal', del: 1, ett: '1–8', två: '9–16', tre: '17–20' },
      { id: 2, type: 'regular', avsnitt: '1.1 Tal', del: 2, ett: '—', två: '21–26', tre: '27–30' },
      { id: 3, type: 'regular', avsnitt: '1.2 Potenser', del: 1, ett: '1–6', två: '7–12', tre: '13–15' },
      { id: 4, type: 'regular', avsnitt: '1.3 Bråk', del: 1, ett: '1–6', två: '7–12', tre: '13–15' },
      { id: 5, type: 'exam', avsnitt: 'Prov kap 1', del: 1 },
    ] },
  });
  const avsnitten = (host: HTMLElement) => [...host.querySelectorAll('table.plan tbody tr')].map((tr) => (tr.querySelector('td.lekt-avsnitt')?.textContent ?? '').replace(/ · del \d+/, ''));

  it('▲/▼ i lektionsplanen byter plats på hela kursen; kalendern visar samma följd och har pilar på kursens första lektion', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-18T10:00:00Z'));
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host, BOK149);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'bok-149');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    act(() => { knapp(host, '📋 Planering').click(); }); lektionsplanMedVerktyg(host);
    expect(avsnitten(host).slice(0, 4)).toEqual(['1.1 Tal', '1.1 Tal', '1.2 Potenser', '1.3 Bråk']);
    // Kurslistan: 1.3 Bråk tidigare → hamnar före 1.2 Potenser
    expect(host.textContent).toContain('Kursernas ordning');
    const pil = (label: string) => host.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;
    act(() => { pil('Flytta 1.3 Bråk tidigare').click(); });
    expect(avsnitten(host).slice(0, 4)).toEqual(['1.1 Tal', '1.1 Tal', '1.3 Bråk', '1.2 Potenser']);
    // Hela kursen 1.1 Tal (två lektioner) senare → efter 1.3 Bråk
    act(() => { pil('Flytta 1.1 Tal senare').click(); });
    expect(avsnitten(host).slice(0, 4)).toEqual(['1.3 Bråk', '1.1 Tal', '1.1 Tal', '1.2 Potenser']);
    const amneId = lasStruktur().amnen[0].id;
    expect(lasStruktur().amnen[0].kursOrdning).toEqual(['1:1.3', '1:1.1', '1:1.2', '1:5']);
    // Kalendern följer och har pilar på kursens första lektion (inte på den andra)
    act(() => { knapp(host, '📆 Kalender').click(); });
    act(() => { [...host.querySelectorAll('button')].find((b) => b.textContent === 'Månad')?.click(); });
    const chips = [...host.querySelectorAll('.kh')].map((c) => c.textContent ?? '');
    expect(chips[0]).toContain('1.3 Bråk'); expect(chips[1]).toContain('1.1 Tal'); expect(chips[2]).toContain('1.1 Tal');
    expect(host.querySelector('button[aria-label="Flytta kursen 1.1 Tal tidigare"]')).not.toBeNull();
    expect(host.querySelectorAll('button[aria-label="Flytta kursen 1.1 Tal tidigare"]')).toHaveLength(1);
    act(() => { (host.querySelector('button[aria-label="Flytta kursen 1.1 Tal tidigare"]') as HTMLButtonElement).click(); });
    expect(lasStruktur().amnen.find((a) => a.id === amneId)!.kursOrdning).toEqual(['1:1.1', '1:1.3', '1:1.2', '1:5']);
    vi.useRealTimers();
  });
});

describe('Del 155 · numrerad elevlista, slutat och elever som slutat', () => {
  it('klasspanelen och Rapporter numrerar eleverna; 👋 Slutat döljer eleven, listan över slutade kan visas och eleven läggas tillbaka', () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'NO');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 NO').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    for (const n of ['Omar Ali', 'Anna Berg', 'Pia Provlund']) { skriv(input(host, 'Elevens namn'), n); act(() => { knapp(host, '➕ Lägg till elev').click(); }); }
    const lista = () => host.querySelector('.elevlista')!;
    const rader = () => [...lista().querySelectorAll('table.tbl:not(.st-slutade) tbody tr')].map((r) => [...r.querySelectorAll('td')].slice(0, 2).map((c) => c.textContent).join(' '));
    expect(rader()).toEqual(['1 Anna Berg', '2 Omar Ali', '3 Pia Provlund']);
    expect(lista().textContent).toContain('3 i klassen');
    act(() => { (lista().querySelector('button[aria-label="Slutat Omar Ali"]') as HTMLButtonElement).click(); });
    expect(rader()).toEqual(['1 Anna Berg', '2 Pia Provlund']);
    expect(lasStruktur().elever.find((e) => e.namn === 'Omar Ali')).toMatchObject({ aktiv: false });
    const slutadeKnapp = () => [...lista().querySelectorAll('button')].find((b) => b.textContent?.includes('Elever som slutat'))!;
    expect(slutadeKnapp().textContent).toContain('(1)');
    act(() => { slutadeKnapp().click(); });
    expect(lista().querySelector('.st-slutade')!.textContent).toContain('Omar Ali');

    // Rapporter: samma — numrerad, Omar syns inte, men finns under 'Elever som slutat'
    act(() => { knapp(host, '📄 Rapporter').click(); });
    expect([...host.querySelectorAll('.st-rapportrad')].map((r) => r.querySelector('.st-elevnr')!.textContent + ' ' + r.querySelectorAll('td')[1].textContent)).toEqual(['1 Anna Berg', '2 Pia Provlund']);
    expect(host.textContent).toContain('2 elever i 8B');
    act(() => { knapp(host, 'Elever som slutat (1)').click(); });
    const slutade = host.querySelector('table[aria-label="Elever som slutat"]')!;
    expect(slutade.textContent).toContain('Omar Ali');
    act(() => { (slutade.querySelector('button[aria-label="Tillbaka i klassen Omar Ali"]') as HTMLButtonElement).click(); });
    expect([...host.querySelectorAll('.st-rapportrad')].map((r) => r.querySelectorAll('td')[1].textContent)).toEqual(['Anna Berg', 'Omar Ali', 'Pia Provlund']);
    expect(lasStruktur().elever.find((e) => e.namn === 'Omar Ali')!.aktiv).toBeUndefined();
  });
});

import { importeraResultat as impRes, laggTillAmne as lAmne, laggTillElev as lElev, laggTillKlass as lKlass, laggTillSkolar as lSkolar, laggTillTjanst as lTjanst, tomStruktur as tomS, type ResultatKalla as RK } from '@planner/kernel';

describe('Del 156 · frågematrisen i tre flikar', () => {
  it('Socrative-quiz är standard; DigiExam och Magma visas i egna matriser', () => {
    let st = lSkolar(tomS(), { id: 'la', namn: '26/27', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
    st = lTjanst(st, { id: 'tj', skolarId: 'la', namn: 'Ma' });
    st = lKlass(st, { id: 'k', tjanstId: 'tj', namn: '8B' });
    st = lAmne(st, { id: 'ma', klassId: 'k', namn: 'Matematik', schema: [{ dag: 1, start: '08:10', slut: '09:10' }] });
    st = lElev(st, { id: 'e1', klassId: 'k', namn: 'Anna Berg', grupp: 'A' });
    const imp = (kalla: RK, prov: string, datum: string, fragor: string[]) => {
      st = impRes(st, { klassId: 'k', amneId: 'ma', kalla, prov, datum, rader: [{ namn: 'Anna Berg', poang: 1, maxPoang: fragor.length, svar: fragor.map((fraga, i) => ({ fraga, svar: i === 0 ? '1' : '0', ratt: i === 0 })) }] }).s;
    };
    imp('socrative-laxforhor', 'Matte11', '2026-09-01', ['Vad är en täljare?', 'Vad är en nämnare?']);
    imp('digiexam', 'Ekologi E-prov', '2026-09-14', ['Fråga 1', 'Fråga 2', 'Fråga 3']);
    imp('magma', '1.1 - 1.3 Test', '2026-09-20', ['Uppgift 1', 'Uppgift 2', 'Uppgift 3', 'Uppgift 4']);
    localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(st));
    const host = render();
    act(() => { knapp(host, '📊 SuperTeach').click(); });
    valj(select(host, 'SuperTeach ämne'), 'ma');
    act(() => { ([...host.querySelectorAll('[aria-label="Omfång"] [role="radio"]')].find((b) => b.textContent!.startsWith('Allt')) as HTMLElement).click(); });   // Del 295 · vyn öppnas med aktivt kapitel
    const matris = () => host.querySelector('.st-fragematris')!;
    const kolumner = () => matris().querySelectorAll('.st-fmtabell thead tr:last-child th').length - 4;
    const flik = (namn: string) => [...matris().querySelectorAll('[role="tab"]')].find((b) => b.textContent?.includes(namn)) as HTMLButtonElement;
    expect(flik('Socrative-quiz').getAttribute('aria-selected')).toBe('true');
    expect(kolumner()).toBe(2);
    expect(matris().textContent).toContain('Matte11');
    expect(matris().textContent).not.toContain('Ekologi E-prov');
    act(() => { flik('DigiExam-prov').click(); });
    expect(kolumner()).toBe(3);
    expect(matris().textContent).toContain('Ekologi E-prov');
    expect(matris().textContent).not.toContain('Matte11');
    act(() => { flik('Magma-test').click(); });
    expect(kolumner()).toBe(4);
    expect(matris().textContent).toContain('1.1 - 1.3 Test');
    expect(matris().textContent).toContain('uppgifter');
  });
});

describe('Del 185: ladda ett kapitel från ett pass och ta bort en lektion med 🗑', () => {
  const BOK185 = JSON.stringify({
    schema: 'classroom-planner-bok', version: 1,
    bok: { id: 'bok-185', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '1': { name: 'Tal', col: '#2f5aa8' }, '2': { name: 'Samband', col: '#2f8a58' } } },
    lektioner: {
      '1': [{ id: 1, type: 'regular', avsnitt: '1.1 Tal', del: 1 }, { id: 2, type: 'regular', avsnitt: '1.2 Potenser', del: 1 }, { id: 3, type: 'exam', avsnitt: 'Prov kap 1', del: 1 }],
      '2': [{ id: 1, type: 'regular', avsnitt: '2.1 Andelen', del: 1 }, { id: 2, type: 'regular', avsnitt: '2.2 Delen', del: 1 }],
    },
  });
  const avsnitten = (host: HTMLElement) => [...host.querySelectorAll('table.plan tbody tr')].map((tr) => (tr.querySelector('td.lekt-avsnitt')?.textContent ?? '').replace(/ · del \d+/, ''));

  it('förhandsvisning, inläggning från valt datum och borttag med 🗑 — genomförda rader har 🗑 med varning (Del 198)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-24T10:00:00Z'));   // måndag v. 35 — ons 19/8 är genomförd
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host, BOK185);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8A');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8A').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'bok-185');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    act(() => { knapp(host, '📋 Planering').click(); }); lektionsplanMedVerktyg(host);
    // ons 19/8 1.1 (genomförd), 26/8 1.2, 2/9 Prov, 9/9 2.1, 16/9 2.2
    expect(avsnitten(host)).toEqual(['1.1 Tal', '1.2 Potenser', 'Prov kap 1', '2.1 Andelen', '2.2 Delen']);
    expect((host.querySelector('button[aria-label^="Ta bort lektion 1.1 Tal"]') as HTMLButtonElement).title).toContain('fast den har varit');

    // Ladda kapitel 2 från 26/8: förhandsvisning, sedan inläggning
    valj(select(host, 'Kapitel att ladda'), '2');
    skriv(input(host, 'Ladda kapitel från'), '2026-08-26');
    act(() => { knapp(host, '👁 Förhandsvisa').click(); });
    const fv = host.querySelector('[aria-label="Förhandsvisning av laddat kapitel"]')!;
    expect(fv.textContent).toContain('Kapitel 2 Samband: 2 lektioner läggs ons 26/8 – ons 2/9');
    expect(fv.textContent).toContain('2 kommande lektioner flyttas senare');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    act(() => { knapp(host, '📥 Lägg in kapitlet').click(); });
    expect(avsnitten(host)).toEqual(['1.1 Tal', '2.1 Andelen', '2.2 Delen', '1.2 Potenser', 'Prov kap 1']);
    expect(host.textContent).toContain('Kapitel 2 Samband inlagt från ons 26/8');

    // 🗑 på 2.2 Delen: de följande flyttas ett pass tidigare
    act(() => { (host.querySelector('button[aria-label^="Ta bort lektion 2.2 Delen"]') as HTMLButtonElement).click(); });
    expect(avsnitten(host)).toEqual(['1.1 Tal', '2.1 Andelen', '1.2 Potenser', 'Prov kap 1']);
    expect(host.textContent).toContain('2.2 Delen (2026-09-02) borttagen — 2 lektioner flyttade ett pass tidigare');
    // Avbrutet borttag ändrar inget
    confirm.mockReturnValueOnce(false);
    act(() => { (host.querySelector('button[aria-label^="Ta bort lektion 2.1 Andelen"]') as HTMLButtonElement).click(); });
    expect(avsnitten(host)).toHaveLength(4);
    confirm.mockRestore();
    vi.useRealTimers();
  });
});

describe('Del 187: schemabrytande aktivitet mellan två klockslag', () => {
  const BOK187 = JSON.stringify({
    schema: 'classroom-planner-bok', version: 1,
    bok: { id: 'bok-187', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '1': { name: 'Tal', col: '#2f5aa8' } } },
    lektioner: { '1': [{ id: 1, type: 'regular', avsnitt: '1.1 Tal', del: 1 }, { id: 2, type: 'regular', avsnitt: '1.2 Potenser', del: 1 }, { id: 3, type: 'regular', avsnitt: '1.3 Bråk', del: 1 }] },
  });
  const datum = (host: HTMLElement) => [...host.querySelectorAll('table.plan tbody tr')].map((tr) => `${tr.querySelectorAll('td')[2]?.textContent ?? ''} ${(tr.querySelector('td.lekt-avsnitt')?.textContent ?? '').replace(/ · del \d+/, '')}`);

  it('aktiviteten tar passet, lektionerna flyttas till nästa pass; borttag återställer', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-24T10:00:00Z'));
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host, BOK187);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8A');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8A').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'bok-187');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    act(() => { knapp(host, '📋 Planering').click(); }); lektionsplanMedVerktyg(host);
    expect(datum(host)).toEqual(['2026-08-19 1.1 Tal', '2026-08-26 1.2 Potenser', '2026-09-02 1.3 Bråk']);

    act(() => { knapp(host, '➕ Lägg till').click(); });
    skriv(input(host, 'Aktivitetens namn'), 'Utflykt');
    skriv(input(host, 'Aktivitetens datum'), '2026-08-26');
    skriv(input(host, 'Aktiviteten börjar'), '08:30');
    skriv(input(host, 'Aktiviteten slutar'), '09:15');
    expect(host.querySelector('[aria-label="Förhandsvisning av aktiviteten"]')?.textContent).toContain('8A Matematik 1 pass');
    act(() => { knapp(host, 'Spara aktiviteten').click(); });
    expect(datum(host)).toEqual(['2026-08-19 1.1 Tal', '2026-09-02 1.2 Potenser', '2026-09-09 1.3 Bråk']);
    expect(host.textContent).toContain('Utflykt ons 26/8 08:30–09:15 (8A) inlagd');

    act(() => { (host.querySelector('button[aria-label="Ta bort aktivitet Utflykt 2026-08-26"]') as HTMLButtonElement).click(); });
    expect(datum(host)).toEqual(['2026-08-19 1.1 Tal', '2026-08-26 1.2 Potenser', '2026-09-02 1.3 Bråk']);
    vi.useRealTimers();
  });
});

describe('Del 204: tid som försvinner från schemat (Struktur → skolår) — period, hela dagar eller klockslag', () => {
  const BOK204 = JSON.stringify({
    schema: 'classroom-planner-bok', version: 1,
    bok: { id: 'bok-204', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '1': { name: 'Tal', col: '#2f5aa8' } } },
    lektioner: { '1': [1, 2, 3, 4].map((id) => ({ id, type: 'regular', avsnitt: `1.${id} Del`, del: 1 })) },
  });
  const datum = (host: HTMLElement) => [...host.querySelectorAll('table.plan tbody tr')].map((tr) => `${tr.querySelectorAll('td')[2]?.textContent ?? ''} ${(tr.querySelector('td.lekt-avsnitt')?.textContent ?? '').replace(/ · del \d+/, '')}`);

  it('en period över två veckor tar alla pass; resten av dagen bara eftermiddagspass; borttag i ett svep', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-24T10:00:00Z'));
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host, BOK204);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8A');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8A').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'bok-204');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    act(() => { knapp(host, '📋 Planering').click(); }); lektionsplanMedVerktyg(host);
    expect(datum(host)).toEqual(['2026-08-19 1.1 Del', '2026-08-26 1.2 Del', '2026-09-02 1.3 Del', '2026-09-09 1.4 Del']);

    // Struktur → skolåret: prao 26/8–4/9, hela dagarna, bara 8A
    act(() => { knapp(host, '🗂 Struktur').click(); });
    act(() => { treeKnapp(host, '📅 2026/2027').click(); });
    act(() => { knapp(host, '➕ Lägg till period').click(); });
    skriv(input(host, 'Periodens namn'), 'Prao');
    skriv(input(host, 'Perioden från datum'), '2026-08-26');
    skriv(input(host, 'Perioden till datum'), '2026-09-04');
    expect(host.querySelector('[aria-label="Förhandsvisning av perioden"]')?.textContent).toContain('8 skoldagar · 8A Matematik 2 pass');
    act(() => { knapp(host, 'Spara perioden').click(); });
    expect(host.textContent).toContain('Prao ons 26/8–fre 4/9 (hela dagen, alla klasser): 8 skoldagar · 8A Matematik 2 pass');
    expect(host.textContent).toContain('2026-08-26 – 2026-09-04');
    act(() => { knapp(host, '📋 Planering').click(); }); lektionsplanMedVerktyg(host);
    expect(datum(host)).toEqual(['2026-08-19 1.1 Del', '2026-09-09 1.2 Del', '2026-09-16 1.3 Del', '2026-09-23 1.4 Del']);

    // Ta bort perioden → som förut
    act(() => { knapp(host, '🗂 Struktur').click(); });
    act(() => { treeKnapp(host, '📅 2026/2027').click(); });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    act(() => { (host.querySelector('button[aria-label="Ta bort perioden Prao"]') as HTMLButtonElement).click(); });
    expect(host.textContent).toContain('Prao borttagen — 8 dagar');
    act(() => { knapp(host, '📋 Planering').click(); }); lektionsplanMedVerktyg(host);
    expect(datum(host)).toEqual(['2026-08-19 1.1 Del', '2026-08-26 1.2 Del', '2026-09-02 1.3 Del', '2026-09-09 1.4 Del']);

    // Resten av dagen från 12:00 (passet 9–10 ligger före) → inget berörs
    act(() => { knapp(host, '🗂 Struktur').click(); });
    act(() => { treeKnapp(host, '📅 2026/2027').click(); });
    act(() => { knapp(host, '➕ Lägg till period').click(); });
    skriv(input(host, 'Periodens namn'), 'Friluftsdag');
    skriv(input(host, 'Perioden från datum'), '2026-08-26');
    skriv(input(host, 'Perioden till datum'), '2026-08-26');
    act(() => { (host.querySelector('input[aria-label="Från skoldagens början"]') as HTMLInputElement).click(); });
    skriv(input(host, 'Perioden börjar klockan'), '12:00');
    expect(host.querySelector('[aria-label="Förhandsvisning av perioden"]')?.textContent).toContain('1 skoldag · inga lektionspass berörs');
    confirm.mockRestore();
    vi.useRealTimers();
  });
});

describe('Del 188: redigera genomförda lektioner — låsta tills läraren låser upp', () => {
  const BOK188 = JSON.stringify({
    schema: 'classroom-planner-bok', version: 1,
    bok: { id: 'bok-188', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '1': { name: 'Tal', col: '#2f5aa8' } } },
    lektioner: { '1': [{ id: 1, type: 'regular', avsnitt: '1.1 Tal', del: 1 }, { id: 2, type: 'regular', avsnitt: '1.2 Potenser', del: 1 }, { id: 3, type: 'regular', avsnitt: '1.3 Bråk', del: 1 }] },
  });
  const rader = (host: HTMLElement) => [...host.querySelectorAll('table.plan tbody tr')].map((tr) => `${tr.querySelectorAll('td')[2]?.textContent ?? ''} ${(tr.querySelector('td.lekt-avsnitt')?.textContent ?? '').replace(/ · del \d+/, '')}`);

  it('genomförda rader har samma meny — ändringar bekräftas och gäller bara det passet (Del 200: inget lås)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-27T10:00:00Z'));   // torsdag — ons 19/8 och 26/8 har varit
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host, BOK188);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8A');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8A').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'bok-188');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    act(() => { knapp(host, '📋 Planering').click(); }); lektionsplanMedVerktyg(host);
    const fore = rader(host);
    expect(fore).toEqual(['2026-08-19 1.1 Tal', '2026-08-26 1.2 Potenser', '2026-09-02 1.3 Bråk']);
    expect(host.querySelector('select[aria-label="Ändra genomförd lektion 2"]')).not.toBeNull();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    valj(select(host, 'Ändra genomförd lektion 2'), 'bok:1:3');
    expect(rader(host)).toEqual(fore);                                   // avbrutet: inget ändras
    confirm.mockReturnValue(true);
    valj(select(host, 'Ändra genomförd lektion 2'), 'bok:1:3');
    expect(confirm.mock.calls[1][0]).toContain('Bara det här passet ändras');
    expect(rader(host)).toEqual(['2026-08-19 1.1 Tal', '2026-08-26 1.3 Bråk · ersatt', '2026-09-02 1.3 Bråk']);
    // Del 197: en genomförd lektion kan tas bort när den är upplåst — de följande flyttas ett pass tidigare
    valj(select(host, 'Ändra genomförd lektion 1'), 'bort');
    expect(confirm.mock.calls[2][0]).toContain('flyttas ett pass tidigare');
    expect(rader(host)).toEqual(['2026-08-19 1.3 Bråk · ersatt', '2026-08-26 1.3 Bråk']);
    // Del 200: ↩ Ångra i tabellens verktygsrad tar tillbaka borttaget
    act(() => { knapp(host, '↩ Ångra').click(); });
    expect(rader(host)).toEqual(['2026-08-19 1.1 Tal', '2026-08-26 1.3 Bråk · ersatt', '2026-09-02 1.3 Bråk']);
    // ➕ på en rad: ny lektion efter lektion 2 (passet efter har inte varit: 2/9) — 1.3 flyttas en vecka
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue('Repetition');
    act(() => { (host.querySelector('button[aria-label="Lägg till lektion efter 2"]') as HTMLButtonElement).click(); });
    expect(rader(host)).toEqual(['2026-08-19 1.1 Tal', '2026-08-26 1.3 Bråk · ersatt', '2026-09-02 Repetition', '2026-09-09 1.3 Bråk']);
    prompt.mockRestore();
    confirm.mockRestore();
    vi.useRealTimers();
  });

  it('Del 198: 🗑 på en genomförd rad, och ☑ välj flera (även genomförda, klick på raden) → ta bort på en gång', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-27T10:00:00Z'));   // ons 19/8 och 26/8 har varit
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host, BOK188);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8A');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8A').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'bok-188');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    act(() => { knapp(host, '📋 Planering').click(); }); lektionsplanMedVerktyg(host);
    expect(rader(host)).toEqual(['2026-08-19 1.1 Tal', '2026-08-26 1.2 Potenser', '2026-09-02 1.3 Bråk']);
    // 🗑 finns på den genomförda raden utan 🔓; avbryt ändrar inget, OK tar bort och de följande flyttas tidigare
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    act(() => { (host.querySelector('button[aria-label="Ta bort lektion 1.2 Potenser 2026-08-26"]') as HTMLButtonElement).click(); });
    expect(confirm.mock.calls[0][0]).toContain('har varit (2026-08-26)');
    expect(rader(host)).toEqual(['2026-08-19 1.1 Tal', '2026-08-26 1.2 Potenser', '2026-09-02 1.3 Bråk']);
    confirm.mockReturnValue(true);
    act(() => { (host.querySelector('button[aria-label="Ta bort lektion 1.2 Potenser 2026-08-26"]') as HTMLButtonElement).click(); });
    expect(rader(host)).toEqual(['2026-08-19 1.1 Tal', '2026-08-26 1.3 Bråk']);
    // Välj flera: bocka i båda (en genomförd) och ta bort på en gång
    act(() => { knapp(host, '☑ Välj flera').click(); });
    expect(host.querySelector('input[aria-label="Lektion 1 avklarad"]')).toBeNull();   // ✓-kolumnen döljs i välj-läget
    act(() => { (host.querySelector('input[aria-label="Välj lektion 1"]') as HTMLInputElement).click(); });
    act(() => { (host.querySelectorAll('table.plan tbody tr')[1] as HTMLTableRowElement).click(); });   // klick på raden väljer också
    act(() => { knapp(host, '🗑 Ta bort 2 valda').click(); });
    expect(confirm.mock.calls[2][0]).toContain('Ta bort 2 lektioner?');
    expect(confirm.mock.calls[2][0]).toContain('2 av dem har varit');
    expect(rader(host)).toEqual([]);
    confirm.mockRestore();
    vi.useRealTimers();
  });

  it('Del 197: ✂ kapitlet slutar efter ett delkapitel och kan återställas', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-10T10:00:00Z'));   // före terminsstart — inget har varit
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host, BOK188);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8A');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8A').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'bok-188');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    act(() => { knapp(host, '📋 Planering').click(); }); lektionsplanMedVerktyg(host);
    valj(select(host, 'Sista delkapitlet'), '1.1');
    expect(host.querySelector('.kapitel-slut')?.textContent).toContain('Tar bort 1.2, 1.3 (2 lektioner)');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    act(() => { knapp(host, '✂ Avsluta kapitlet').click(); });
    expect(confirm.mock.calls[0][0]).toContain('Delkapitel 1.2, 1.3 (2 lektioner) tas bort');
    expect(rader(host)).toEqual(['2026-08-19 1.1 Tal']);
    act(() => { knapp(host, '↺ Återställ kapitel 1').click(); });
    expect(rader(host)).toEqual(['2026-08-19 1.1 Tal', '2026-08-26 1.2 Potenser', '2026-09-02 1.3 Bråk']);
    confirm.mockRestore();
    vi.useRealTimers();
  });
});

describe('Del 189–190: samma och snarlika elevnamn', () => {
  it('samma namn med extra efternamn slås ihop automatiskt; snarlika namn ger en fråga', () => {
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8B');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    for (const n of ['Kalle Testsson Ek', 'Kalle Testsson Lund']) { skriv(input(host, 'Elevens namn'), n); act(() => { knapp(host, '➕ Lägg till elev').click(); }); }
    expect(host.querySelector('[aria-label="Frågor om elevnamn"]')?.textContent).toContain('samma förnamn och namnet "testsson"');
    act(() => { (host.querySelector('button[aria-label="Olika elever: Kalle Testsson Ek och Kalle Testsson Lund"]') as HTMLButtonElement).click(); });
    expect(host.querySelector('[aria-label="Frågor om elevnamn"]')).toBeNull();
    skriv(input(host, 'Elevens namn'), 'Kalle Testsson');
    act(() => { knapp(host, '➕ Lägg till elev').click(); });
    // 'Kalle Testsson' passar både Ek och Lund → ingen automatisk sammanslagning, appen frågar
    expect(lasStruktur().elever).toHaveLength(3);
    const fragor = host.querySelector('[aria-label="Frågor om elevnamn"]')!.textContent!;
    expect(fragor).toContain('Kalle Testsson Ek (0 resultat) och Kalle Testsson (0 resultat)');
    expect(fragor).toContain('Kalle Testsson Lund (0 resultat) och Kalle Testsson (0 resultat)');
    // Läraren väljer: samma elev som Kalle Testsson Ek
    act(() => { (host.querySelector('button[aria-label="Samma elev: Kalle Testsson och Kalle Testsson Ek, behåll Kalle Testsson Ek"]') as HTMLButtonElement).click(); });
    expect(lasStruktur().elever.map((e) => e.namn).sort()).toEqual(['Kalle Testsson Ek', 'Kalle Testsson Lund']);
    expect(host.querySelector('[aria-label="Frågor om elevnamn"]')).toBeNull();
  });
});

describe('Del 205: 📅 Läsåret i Översikt — lov bakåt i tiden, tid som försvinner, NO+Tk-perioder', () => {
  const BOK205 = JSON.stringify({
    schema: 'classroom-planner-bok', version: 1,
    bok: { id: 'bok-205', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '1': { name: 'Tal', col: '#2f5aa8' } } },
    lektioner: { '1': [1, 2, 3, 4].map((id) => ({ id, type: 'regular', avsnitt: `1.${id} Del`, del: 1 })) },
  });
  const datum = (host: HTMLElement) => [...host.querySelectorAll('table.plan tbody tr')].map((tr) => `${tr.querySelectorAll('td')[2]?.textContent ?? ''} ${(tr.querySelector('td.lekt-avsnitt')?.textContent ?? '').replace(/ · del \d+/, '')}`);
  const nav = (host: HTMLElement, t: string) => [...host.querySelectorAll<HTMLButtonElement>('.v3-nav')].find((b) => b.textContent?.trim() === t)!;

  it('lov som intervall bakåt i tiden bekräftas och räknar om genomförda lektioner; perioden bakåt tillåts; dagen kan tas bort', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-09-15T10:00:00Z'));
    localStorage.setItem('cp.layout', JSON.stringify('v3'));
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host, BOK205);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8A');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8A').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'bok-205');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    act(() => { nav(host, 'Planering').click(); }); lektionsplanMedVerktyg(host);
    expect(datum(host)).toEqual(['2026-08-19 1.1 Del', '2026-08-26 1.2 Del', '2026-09-02 1.3 Del', '2026-09-09 1.4 Del']);

    // Översikt → 📅 Läsåret: temadagar 19–20/8 (har varit) → bekräftas → lektionerna flyttas
    act(() => { nav(host, 'Översikt').click(); });
    expect(host.textContent).toContain('📅 Läsåret');
    expect(host.textContent).toContain('🏖 Lov, temadagar och halvdagar');
    expect(host.textContent).toContain('🚫 Tid som försvinner från schemat');
    act(() => { knapp(host, '➕ Lägg till dagar').click(); });
    valj(select(host, 'Typ av dag'), 'heldag');
    skriv(input(host, 'Dagens namn'), 'Uppstartsdagar');
    skriv(input(host, 'Dagar från datum'), '2026-08-19');
    skriv(input(host, 'Dagar till datum'), '2026-08-20');
    expect(host.textContent).toContain('bakåt i tiden — lektionerna räknas om');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    act(() => { knapp(host, 'Spara dagarna').click(); });
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(host.textContent).not.toContain('Uppstartsdagar 2026-08-19');   // avbrutet
    confirm.mockReturnValue(true);
    act(() => { knapp(host, 'Spara dagarna').click(); });
    expect(host.textContent).toContain('Temadag / heldag Uppstartsdagar 2026-08-19 – 2026-08-20 tillagd (bakåt i tiden — lektionerna är omräknade)');
    act(() => { nav(host, 'Planering').click(); }); lektionsplanMedVerktyg(host);
    expect(datum(host)).toEqual(['2026-08-26 1.1 Del', '2026-09-02 1.2 Del', '2026-09-09 1.3 Del', '2026-09-16 1.4 Del']);

    // Tid som försvinner bakåt i tiden går också (ingen min på datumet, bekräftelse)
    act(() => { nav(host, 'Översikt').click(); });
    act(() => { knapp(host, '➕ Lägg till period').click(); });
    expect(input(host, 'Perioden från datum').min).toBe('');
    skriv(input(host, 'Periodens namn'), 'Prao');
    skriv(input(host, 'Perioden från datum'), '2026-08-26');
    skriv(input(host, 'Perioden till datum'), '2026-08-26');
    act(() => { knapp(host, 'Spara perioden').click(); });
    expect(host.textContent).toContain('Prao ons 26/8 (hela dagen, alla klasser): 1 skoldagar · 8A Matematik 1 pass');
    act(() => { nav(host, 'Planering').click(); }); lektionsplanMedVerktyg(host);
    expect(datum(host)).toEqual(['2026-09-02 1.1 Del', '2026-09-09 1.2 Del', '2026-09-16 1.3 Del', '2026-09-23 1.4 Del']);

    // Ta bort dagarna som varit (visas under "dagar som varit") → tillbaka
    act(() => { nav(host, 'Översikt').click(); });
    act(() => { knapp(host, 'Visa 2 dagar som varit').click(); });
    act(() => { (host.querySelector('button[aria-label="Ta bort Uppstartsdagar 2026-08-19"]') as HTMLButtonElement).click(); });
    expect(host.textContent).toContain('Uppstartsdagar borttagen — 2 dagar är skoldagar igen');
    act(() => { (host.querySelector('button[aria-label="Ta bort perioden Prao"]') as HTMLButtonElement).click(); });
    expect(host.textContent).toContain('Prao borttagen — 1 dagar');
    act(() => { nav(host, 'Planering').click(); }); lektionsplanMedVerktyg(host);
    expect(datum(host)).toEqual(['2026-08-19 1.1 Del', '2026-08-26 1.2 Del', '2026-09-02 1.3 Del', '2026-09-09 1.4 Del']);
    confirm.mockRestore();
    vi.useRealTimers();
  });
});

describe('Del 205b: Del av dag i Läsåret — utvecklingssamtal 13–17 tar eftermiddagspasset, förmiddagen kvar', () => {
  const BOK = JSON.stringify({
    schema: 'classroom-planner-bok', version: 1,
    bok: { id: 'bok-205b', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '1': { name: 'Tal', col: '#2f5aa8' } } },
    lektioner: { '1': [1, 2, 3, 4].map((id) => ({ id, type: 'regular', avsnitt: `1.${id} Del`, del: 1 })) },
  });
  const datum = (host: HTMLElement) => [...host.querySelectorAll('table.plan tbody tr')].map((tr) => `${tr.querySelectorAll('td')[2]?.textContent ?? ''} ${(tr.querySelector('td.lekt-avsnitt')?.textContent ?? '').replace(/ · del \d+/, '')}`);
  const nav = (host: HTMLElement, t: string) => [...host.querySelectorAll<HTMLButtonElement>('.v3-nav')].find((b) => b.textContent?.trim() === t)!;

  it('ons 9:00 och ons 14:00; utvecklingssamtal ons 26/8 13–17 → bara eftermiddagspasset flyttas', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-24T10:00:00Z'));
    localStorage.setItem('cp.layout', JSON.stringify('v3'));
    const host = render();
    skapaSkolar(host, '2026/2027', '2026-08-17', '2027-06-11');
    await importeraBok(host, BOK);
    skriv(input(host, 'Tjänstens namn'), 'Ma');
    act(() => { knapp(host, '➕ Lägg till tjänst').click(); });
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    skriv(input(host, 'Klassens namn'), '8A');
    act(() => { knapp(host, '➕ Lägg till klass').click(); });
    act(() => { treeKnapp(host, '👥 8A').click(); });
    valj(select(host, 'Ämne'), 'Matematik');
    valj(select(host, 'Bok för ämnet'), 'bok-205b');
    valj(select(host, 'Veckodag pass 1'), '3');
    skriv(input(host, 'Start pass 1'), '09:00');
    skriv(input(host, 'Slut pass 1'), '10:00');
    act(() => { knapp(host, '➕ Pass').click(); });
    valj(select(host, 'Veckodag pass 2'), '3');
    skriv(input(host, 'Start pass 2'), '14:00');
    skriv(input(host, 'Slut pass 2'), '15:00');
    act(() => { knapp(host, '➕ Lägg till ämne').click(); });
    act(() => { knapp(host, '▶ Skapa planering').click(); });
    act(() => { knapp(host, '✔ Skapa planering').click(); });   // Del 227: bekräfta kapitelordningen (bokens)
    act(() => { nav(host, 'Planering').click(); }); lektionsplanMedVerktyg(host);
    expect(datum(host)).toEqual(['2026-08-19 1.1 Del', '2026-08-19 1.2 Del', '2026-08-26 1.3 Del', '2026-08-26 1.4 Del']);

    act(() => { nav(host, 'Översikt').click(); });
    act(() => { knapp(host, '➕ Lägg till dagar').click(); });
    valj(select(host, 'Typ av dag'), 'del');
    expect(host.textContent).toContain('Del av dag: passen som överlappar klockslagen utgår');
    skriv(input(host, 'Dagens namn'), 'Utvecklingssamtal');
    skriv(input(host, 'Dagar från datum'), '2026-08-26');
    skriv(input(host, 'Dagar till datum'), '2026-08-26');
    skriv(input(host, 'Del av dag från klockan'), '13:00');
    skriv(input(host, 'Del av dag till klockan'), '17:00');
    act(() => { knapp(host, 'Spara dagarna').click(); });
    expect(host.textContent).toContain('Utvecklingssamtal 2026-08-26 kl. 13:00–17:00: 8A Matematik 1 pass — visas under 🚫 Tid som försvinner');
    expect(host.textContent).toContain('13:00–17:00');   // i 🚫-listan
    act(() => { nav(host, 'Planering').click(); }); lektionsplanMedVerktyg(host);
    expect(datum(host)).toEqual(['2026-08-19 1.1 Del', '2026-08-19 1.2 Del', '2026-08-26 1.3 Del', '2026-09-02 1.4 Del']);
    vi.useRealTimers();
  });
});

describe('Del 206: 📄 Provlapp-fliken i ämnespanelen — hittar provet, genererar lappen med djup/bredd', () => {
  const BOK = JSON.stringify({
    schema: 'classroom-planner-bok', version: 1,
    bok: { id: 'bok-206', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '1': { name: 'Tal', col: '#2f5aa8' } } },
    lektioner: { '1': [
      { id: 1, type: 'regular', avsnitt: '1.1 Bråk', del: 1, ett: '1–8', två: '9–16', sidor_teori: 's. 10–13', begrepp: 'täljare, nämnare' },
      { id: 2, type: 'regular', avsnitt: '1.2 Potenser', del: 1, ett: '17–24', två: '25–30', sidor_teori: 's. 14–16', begrepp: 'potens, bas, exponent' },
    ] },
  });

  it('utan prov förklaras hur man lägger till ett; med prov visas lappen och Word-knappen', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-24T10:00:00Z'));
    const { bokFromImport, laggTillAmne, laggTillEgenRad, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, sparaBok, tomStruktur } = await import('@planner/kernel');
    const bok = bokFromImport(BOK);
    let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
    s = sparaBok(s, bok);
    s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
    s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8B' });
    s = laggTillAmne(s, { id: 'ma', klassId: 'k', namn: 'Matematik', bokId: bok.id, schema: [{ dag: 3, start: '09:00', slut: '10:00' }] });
    s = registreraPlanering(s, { id: 'pl', amneId: 'ma', bokId: bok.id, skapad: '2026-08-10' });
    window.localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(s));
    const host = render();
    act(() => { treeKnapp(host, '💼 Ma').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    act(() => { treeKnapp(host, '📖 Matematik').click(); });
    act(() => { knapp(host, '📄 Provlapp').click(); });
    expect(host.textContent).toContain('Planeringen har inget prov än');

    // Med ett prov
    s = laggTillEgenRad(s, 'ma', { id: 'er1', position: 2, rubrik: 'Prov kapitel 1', typ: 'prov' }, '2026-08-17');
    window.localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(s));
    document.body.innerHTML = '';
    const host2 = render();
    act(() => { treeKnapp(host2, '💼 Ma').click(); });
    act(() => { treeKnapp(host2, '👥 8B').click(); });
    act(() => { treeKnapp(host2, '📖 Matematik').click(); });
    act(() => { knapp(host2, '📄 Provlapp').click(); });
    expect(host2.textContent).toContain('Prov kapitel 1 · 2026-09-02');
    act(() => { knapp(host2, '📄 Generera provlapp').click(); });
    const vy = host2.querySelector('[role="document"]')!;
    expect(vy.getAttribute('aria-label')).toBe('Provlapp Prov kapitel 1');
    // Del 260: matematikens lapp följer de fem förmågorna — regeln för E överst, checklistan sist
    expect(vy.querySelector('[aria-label="Regeln för betyget E"]')!.textContent).toContain('alla fem förmågorna på E-nivå');
    expect([...vy.querySelectorAll('section.provlapp-formaga')].map((x) => x.getAttribute('aria-label'))).toEqual(['Begrepp', 'Metod', 'Problemlösning', 'Resonemang', 'Kommunikation', 'Checklista']);
    expect(vy.querySelector('img.provlapp-figur')).toBeNull();          // djup/bredd-figuren hör till de andra ämnena
    expect([...host2.querySelectorAll('button')].some((b) => b.textContent?.includes('Ladda ner Word'))).toBe(true);
    vi.useRealTimers();
  });
});

describe('Del 207: Planering hoppar inte mellan ämnen när samma ämnesnamn finns i två klasser', () => {
  const BOK = JSON.stringify({ schema: 'classroom-planner-bok', version: 1, bok: { id: 'bok-207', titel: 'Y', förlag: 'L', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '1': { name: 'Tal', col: '#2f5aa8' } } }, lektioner: { '1': [{ id: 1, type: 'regular', avsnitt: '1.1 A', del: 1 }] } });

  it('senast öppnade ämnet ligger i 8F, topplisten står på 8B → samma ämne i 8B öppnas (Del 280) och topplisten följer; byte i toppen håller', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-10-30T10:00:00Z'));
    const { bokFromImport, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, sparaBok, tomStruktur } = await import('@planner/kernel');
    const bok = bokFromImport(BOK);
    let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
    s = sparaBok(s, bok);
    s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'T' });
    s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8B' });
    s = laggTillKlass(s, { id: 'k2', tjanstId: 'tj', namn: '8F' });
    const sch = [{ dag: 3, start: '09:00', slut: '10:00' }];
    s = laggTillAmne(s, { id: 'bi', klassId: 'k', namn: 'Biologi', bokId: bok.id, schema: sch });
    s = laggTillAmne(s, { id: 'ma', klassId: 'k', namn: 'Matematik', bokId: bok.id, schema: sch });
    s = laggTillAmne(s, { id: 'ma2', klassId: 'k2', namn: 'Matematik', bokId: bok.id, schema: sch });
    for (const id of ['bi', 'ma', 'ma2']) s = registreraPlanering(s, { id: `p${id}`, amneId: id, bokId: bok.id, skapad: '2026-08-10' });
    window.localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(s));
    localStorage.setItem('cp.layout', JSON.stringify('v3'));
    localStorage.setItem('cp3.vy', JSON.stringify({ typ: 'planering' }));
    localStorage.setItem('cp.planeringAmne', JSON.stringify('ma2'));
    const host = render();
    const topp = () => (host.querySelector('select[aria-label="Filter ämne"]') as HTMLSelectElement).value;
    const visar = () => { const h = [...host.querySelectorAll('h2')].map((x) => x.textContent ?? '').find((x) => x.includes(' · ')) ?? ''; return h.includes('8B · Matematik') ? 'ma' : h.includes('8B · Biologi') ? 'bi' : h.includes('8F · Matematik') ? 'ma2' : '?'; };
    await act(async () => { vi.advanceTimersByTime(500); });
    // Del 280: klassen i toppen (8B) gäller, och ämnet är detsamma som det som var öppet — Matematik, inte klassens första ämne
    expect([topp(), visar()]).toEqual(['ma', 'ma']);
    valj(select(host, 'Filter ämne'), 'bi');
    for (let i = 0; i < 4; i++) { await act(async () => { vi.advanceTimersByTime(200); }); expect([topp(), visar()], `varv ${i}`).toEqual(['bi', 'bi']); }
    valj(select(host, 'Filter ämne'), 'ma');
    for (let i = 0; i < 4; i++) { await act(async () => { vi.advanceTimersByTime(200); }); expect([topp(), visar()], `varv ${i}`).toEqual(['ma', 'ma']); }
    // Byte till 8F i toppen → 8F:s Matematik, topplisten följer
    valj(select(host, 'Filter klass'), 'k2');
    await act(async () => { vi.advanceTimersByTime(200); });
    expect([topp(), visar()]).toEqual(['ma2', 'ma2']);
    // … och tillbaka till 8B: Matematik igen
    valj(select(host, 'Filter klass'), 'k');
    await act(async () => { vi.advanceTimersByTime(200); });
    expect([topp(), visar()]).toEqual(['ma', 'ma']);
    vi.useRealTimers();
  });
});

describe('Del 211: elevfiltret stängs när man valt, klickar utanför eller trycker Esc', () => {
  it('kluster-klick stänger menyn; klick utanför och Esc stänger; elevbock håller den öppen; ✕ stänger', async () => {
    localStorage.setItem('cp.layout', JSON.stringify('v2'));
    const { bokFromValfriImport, importeraResultat, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, sparaBok, tomStruktur } = await import('@planner/kernel');
    const bok = bokFromValfriImport(JSON.stringify({ id: 'bio', titel: 'Biologi', forlag: 'L', amne: 'Biologi', arskurs: 8, kapitel: [{ nummer: 6, titel: 'Kroppen', sidor: '1–2', delkapitel: [{ nummer: '6.1', titel: 'Celler', sidor: '1', begrepp: ['cell'], extraBegrepp: [], testaDigSjalv: { sida: 1, fragor: [] } }] }] }));
    let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
    s = sparaBok(s, bok);
    s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO' });
    s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8B' });
    s = laggTillAmne(s, { id: 'bi', klassId: 'k', namn: 'Biologi', bokId: bok.id, schema: [{ dag: 2, start: '10:00', slut: '11:00' }] });
    s = registreraPlanering(s, { id: 'p', amneId: 'bi', bokId: bok.id, skapad: '2026-08-10' });
    s = laggTillElev(s, { id: 'a', klassId: 'k', namn: 'Anna Testsson' });
    s = laggTillElev(s, { id: 'b', klassId: 'k', namn: 'Omar Provlund' });
    for (let i = 0; i < 3; i++) s = importeraResultat(s, { klassId: 'k', amneId: 'bi', kalla: 'socrative-laxforhor', prov: `L${i}`, rum: 'Biologi61', datum: `2026-09-0${i + 1}`, rader: [{ namn: 'Anna Testsson', poang: 9, maxPoang: 10 }, { namn: 'Omar Provlund', poang: 3, maxPoang: 10 }] }).s;
    window.localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(s));
    const host = render();
    act(() => { knapp(host, '📊 SuperTeach').click(); });
    valj(select(host, 'SuperTeach ämne'), 'bi');
    const filter = () => host.querySelector<HTMLDetailsElement>('.st-elevfilter:not(.st-periodfilter)')!;
    const oppna = () => act(() => { filter().querySelector('summary')!.dispatchEvent(new Event('click', { bubbles: true })); filter().open = true; filter().dispatchEvent(new Event('toggle')); });
    oppna();
    expect(filter().open).toBe(true);
    // Klusterval stänger
    const chip = [...filter().querySelectorAll<HTMLButtonElement>('.st-klusterchip')].find((b) => !b.disabled)!;
    act(() => { chip.click(); });
    expect(filter().open).toBe(false);
    expect(filter().querySelector('summary')!.textContent).toContain('av 2 elever');
    // Klick utanför stänger
    oppna(); expect(filter().open).toBe(true);
    act(() => { document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); });
    expect(filter().open).toBe(false);
    // Elevbock håller öppen; Esc stänger
    oppna();
    act(() => { (filter().querySelector('input[aria-label="Elev Anna Testsson"]') as HTMLInputElement).click(); });
    expect(filter().open).toBe(true);
    act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(filter().open).toBe(false);
    // ✕-knappen i panelen stänger
    oppna();
    act(() => { (filter().querySelector('button[aria-label="Stäng elevfiltret"]') as HTMLButtonElement).click(); });
    expect(filter().open).toBe(false);
  });
});

describe('Del 212: perioden i SuperTeach väljs som veckor eller kapitel', () => {
  it('kapitelchip sätter veckorna ur planeringen och stänger menyn; chippen lyser när veckorna matchar; ✕ nollställer', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-10-30T10:00:00Z'));
    localStorage.setItem('cp.layout', JSON.stringify('v2'));
    const { bokFromValfriImport, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, sparaBok, tomStruktur } = await import('@planner/kernel');
    const bok = bokFromValfriImport(JSON.stringify({ id: 'bio', titel: 'Biologi', forlag: 'L', amne: 'Biologi', arskurs: 8, kapitel: [
      { nummer: 6, titel: 'Kroppen', sidor: '1–2', delkapitel: [{ nummer: '6.1', titel: 'Celler', sidor: '1', begrepp: ['cell'], extraBegrepp: [], testaDigSjalv: { sida: 1, fragor: [] } }, { nummer: '6.2', titel: 'Maten', sidor: '2', begrepp: ['enzym'], extraBegrepp: [], testaDigSjalv: { sida: 2, fragor: [] } }] },
      { nummer: 7, titel: 'Nerver', sidor: '3–4', delkapitel: [{ nummer: '7.1', titel: 'Nervsystemet', sidor: '3', begrepp: ['synaps'], extraBegrepp: [], testaDigSjalv: { sida: 3, fragor: [] } }] },
    ] }));
    let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
    s = sparaBok(s, bok);
    s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO' });
    s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8B' });
    s = laggTillAmne(s, { id: 'bi', klassId: 'k', namn: 'Biologi', bokId: bok.id, schema: [{ dag: 2, start: '10:00', slut: '11:00' }] });
    s = registreraPlanering(s, { id: 'p', amneId: 'bi', bokId: bok.id, skapad: '2026-08-10' });
    s = laggTillElev(s, { id: 'a', klassId: 'k', namn: 'Anna Testsson' });
    window.localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(s));
    const host = render();
    act(() => { knapp(host, '📊 SuperTeach').click(); });
    valj(select(host, 'SuperTeach ämne'), 'bi');
    const pf = () => host.querySelector<HTMLDetailsElement>('.st-periodfilter')!;
    expect(pf().querySelector('summary')!.textContent).toContain('Alla veckor');
    act(() => { pf().open = true; pf().dispatchEvent(new Event('toggle')); });
    const chips = [...pf().querySelectorAll<HTMLButtonElement>('.chipbtn')].filter((b) => /^Kap \d/.test(b.textContent ?? ''));
    expect(chips.map((b) => b.textContent)).toEqual(['Kap 6 v.34–36', 'Kap 7 v.37–38']);
    act(() => { chips[0].click(); });
    expect(pf().open).toBe(false);
    expect(pf().querySelector('summary')!.textContent).toContain('v.34–36 · Kap 6');
    expect(input(host, 'Period (veckor)').value).toBe('v.34–36');
    // Två kapitel i rad → ett spann
    act(() => { pf().open = true; pf().dispatchEvent(new Event('toggle')); });
    act(() => { [...pf().querySelectorAll<HTMLButtonElement>('.chipbtn')].find((b) => b.textContent?.startsWith('Kap 7'))!.click(); });
    expect(pf().querySelector('summary')!.textContent).toContain('v.34–38 · Kap 6, 7');
    // ✕ i rubriken nollställer
    act(() => { (pf().querySelector('button[aria-label="Visa alla veckor"]') as HTMLButtonElement).click(); });
    expect(pf().querySelector('summary')!.textContent).toContain('Alla veckor');
    vi.useRealTimers();
  });
});

describe('Del 217: 👨‍👩‍👧 Pedagogisk planering — välj delkapitel i en ruta', () => {
  it('knappen öppnar rutan med kapitlets delkapitel förkryssade; kryss skriver omfånget; valet sparas per ämne', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-24T10:00:00Z'));
    const { bokFromValfriImport, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, sparaBok, tomStruktur } = await import('@planner/kernel');
    const bok = bokFromValfriImport(JSON.stringify({ id: 'bio', titel: 'Biologi', forlag: 'L', amne: 'Biologi', arskurs: 8, kapitel: [
      { nummer: 6, titel: 'Kroppen', sidor: '1–2', delkapitel: [1, 2, 3].map((n) => ({ nummer: `6.${n}`, titel: `Del ${n}`, sidor: `${n}`, begrepp: [`b${n}`], extraBegrepp: [], testaDigSjalv: { sida: n, fragor: [] } })) },
      { nummer: 7, titel: 'Nerver', sidor: '3–4', delkapitel: [1, 2].map((n) => ({ nummer: `7.${n}`, titel: `N ${n}`, sidor: `${n}`, begrepp: [`n${n}`], extraBegrepp: [], testaDigSjalv: { sida: n, fragor: [] } })) },
    ] }));
    let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
    s = sparaBok(s, bok);
    s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO' });
    s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8B' });
    s = laggTillAmne(s, { id: 'bi', klassId: 'k', namn: 'Biologi', bokId: bok.id, schema: [{ dag: 2, start: '10:00', slut: '11:00' }] });
    s = registreraPlanering(s, { id: 'p', amneId: 'bi', bokId: bok.id, skapad: '2026-08-10' });
    window.localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(s));
    const host = render();
    act(() => { treeKnapp(host, '💼 NO').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    act(() => { treeKnapp(host, '📖 Biologi').click(); });
    act(() => { knapp(host, '👨‍👩‍👧 Pedagogisk planering').click(); });
    const dialog = host.querySelector('[role="dialog"][aria-label="Pedagogisk planering"]')!;
    expect(dialog).not.toBeNull();
    const omf = () => (dialog.querySelector('input[aria-label="Planeringens omfång"]') as HTMLInputElement).value;
    expect(omf()).toBe('6.1-6.3');   // pågående kapitel förkryssat
    act(() => { (dialog.querySelector('input[aria-label="Planering delkapitel 6.3"]') as HTMLInputElement).click(); });
    act(() => { (dialog.querySelector('input[aria-label="Planering delkapitel 7.1"]') as HTMLInputElement).click(); });
    expect(omf()).toBe('6.1-6.2, 7.1');
    expect(JSON.parse(localStorage.getItem('pp.omfang.bi') ?? '""')).toBe('6.1-6.2, 7.1');
    expect((knapp(host, '📄 Ladda ner Word') as HTMLButtonElement).disabled).toBe(false);
    act(() => { knapp(host, 'Avbryt').click(); });
    expect(host.querySelector('[role="dialog"][aria-label="Pedagogisk planering"]')).toBeNull();
    vi.useRealTimers();
  });
});

describe('Del 224: 👨‍👩‍👧 Pedagogisk planering — vilka laborationer är genomförda', () => {
  it('rutan listar laborationerna i omfånget med frågeställning; förval efter datum; krysset sparas per ämne', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-08-25T10:00:00Z'));   // efter första labben (torsdag 20/8), före de senare
    const { bokFromValfriImport, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, sattLaborationsstandard, sattLektionsplan, sparaBok, tomStruktur, pedagogiskPlanering } = await import('@planner/kernel');
    const bok = bokFromValfriImport(JSON.stringify({ id: 'bio', titel: 'Biologi', forlag: 'L', amne: 'Biologi', arskurs: 8, kapitel: [
      { nummer: 6, titel: 'Kroppen', sidor: '1–2', delkapitel: [1, 2, 3].map((n) => ({ nummer: `6.${n}`, titel: `Del ${n}`, sidor: `${n}`, begrepp: [`b${n}`], extraBegrepp: [], testaDigSjalv: { sida: n, fragor: [] } })) },
    ] }));
    let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
    s = sparaBok(s, bok);
    s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO' });
    s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8B' });
    s = laggTillAmne(s, { id: 'bi', klassId: 'k', namn: 'Biologi', bokId: bok.id, halvklass: true, schema: [{ dag: 1, start: '10:00', slut: '11:00' }, { dag: 4, start: '13:00', slut: '14:00' }], schemaB: [{ dag: 1, start: '10:00', slut: '11:00' }, { dag: 4, start: '14:10', slut: '15:10' }] });
    s = registreraPlanering(s, { id: 'p', amneId: 'bi', bokId: bok.id, skapad: '2026-08-10' });
    s = sattLaborationsstandard(s, 'bi', true, '2026-08-17');
    const fore = pedagogiskPlanering(s, 'bi', 6, '2026-08-17')!;
    const lab1 = fore.veckor.flatMap((v) => v.dagar).find((d) => d.typ === 'laboration')!;
    s = sattLektionsplan(s, { id: 'lpL', amneId: 'bi', lektionsIndex: lab1.nr - 1, labFraga: 'Hur påverkar temperaturen enzymets aktivitet?' });
    window.localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(s));
    const host = render();
    act(() => { treeKnapp(host, '💼 NO').click(); });
    act(() => { treeKnapp(host, '👥 8B').click(); });
    act(() => { treeKnapp(host, '📖 Biologi').click(); });
    act(() => { knapp(host, '👨‍👩‍👧 Pedagogisk planering').click(); });
    const dialog = host.querySelector('[role="dialog"][aria-label="Pedagogisk planering"]')!;
    expect(dialog.textContent).toContain('Vilka laborationer har genomförts?');
    const fragor = [...dialog.querySelectorAll('input[aria-label^="Frågeställning"]')] as HTMLInputElement[];
    expect(fragor[0].value).toBe('Hur påverkar temperaturen enzymets aktivitet?');
    expect(fragor[1].value).toBe('');
    expect(fragor[1].className).toContain('fel');   // saknad frågeställning markeras
    const kryss = [...dialog.querySelectorAll('input[aria-label^="Laboration genomförd"]')] as HTMLInputElement[];
    expect(kryss.length).toBeGreaterThan(1);
    // första labben (augusti) ligger före idag → förkryssad; en senare inte
    expect(kryss[0].checked).toBe(true);
    expect(kryss[kryss.length - 1].checked).toBe(false);
    act(() => { kryss[0].click(); });
    expect((dialog.querySelectorAll('input[aria-label^="Laboration genomförd"]')[0] as HTMLInputElement).checked).toBe(false);
    const sparat = JSON.parse(localStorage.getItem('pp.labbar.bi') ?? '{}') as Record<string, boolean>;
    expect(Object.values(sparat)).toEqual([false]);
    // Del 226 · namn och frågeställning skrivs i rutan och sparas i lektionsplanen när fältet lämnas
    const namn = dialog.querySelectorAll('input[aria-label^="Laborationens namn"]')[1] as HTMLInputElement;
    skriv(namn, 'Enzym i saliv');
    act(() => { namn.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
    const fraga2 = dialog.querySelectorAll('input[aria-label^="Frågeställning"]')[1] as HTMLInputElement;
    skriv(fraga2, 'Bryter saliv ner stärkelse?');
    act(() => { fraga2.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
    const { hamtaLektionsplan } = await import('@planner/kernel');
    const lagrad = JSON.parse(localStorage.getItem('classroom-planner.studio.v2')!) as Parameters<typeof hamtaLektionsplan>[0];
    const planen = lagrad.lektionsplaner.find((p) => p.avsnittText === 'Enzym i saliv');
    expect(planen?.labFraga).toBe('Bryter saliv ner stärkelse?');
    act(() => { knapp(host, 'Avbryt').click(); });
    vi.useRealTimers();
  });
});
