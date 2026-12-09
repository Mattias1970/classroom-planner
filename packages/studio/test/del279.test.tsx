// @vitest-environment jsdom
/**
 * Del 279 · Anonymt läge i appen: inget riktigt elevnamn syns i någon vy, läget slås på i menyn och stängs av
 * efter en bekräftelse, det som sparas bär de riktiga namnen, och filer tas inte emot så länge läget är på.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  anonymisera, bokFromImport, elevPseudonym, importeraResultat, klassensGrupper, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst,
  registreraPlanering, resetIdRaknare, sattVikarieText, sparaBok, sparaGrupp, tomStruktur, type Struktur,
} from '@planner/kernel';
import { App } from '../src/App';
import { anonymtLage, exportJson, importJson, lasStruktur, sattAnonymtLage, sparaStruktur } from '../src/store';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [
    { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
    { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12', två: '13–24', tre: '25–30' },
    { id: 3, type: 'regular', avsnitt: '3.3 Volym', del: 1, ett: '1–9', två: '10–18', tre: '19–24' },
  ] },
}));
/** 8B: Zelda Qvistgren (stigande), Hugo Xanthis (riskzon), Wilma Jernqvist (stabil), Malte Zetterkvist (utan resultat). */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'MaNO' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  for (const [id, namn] of [['e1', 'Zelda Qvistgren'], ['e2', 'Hugo Xanthis'], ['e3', 'Wilma Jernqvist'], ['e4', 'Malte Zetterkvist']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = { ...s, elever: s.elever.map((e) => (e.id === 'e2' ? { ...e, epost: 'hugo.xanthis@skola.se', vardnadshavare: [{ epost: 'far.xanthis@hem.se', namn: 'Leonidas Xanthis' }] } : e)) };
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'ma', skapad: '2026-11-01' });
  const imp = (kalla: 'socrative-laxforhor' | 'socrative-exit', prov: string, datum: string, p: number[]) => {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla, prov, datum, rader: [
      { namn: 'Zelda Qvistgren', poang: p[0], maxPoang: 10 }, { namn: 'Hugo Xanthis', poang: p[1], maxPoang: 10 }, { namn: 'Wilma Jernqvist', poang: p[2], maxPoang: 10 }] }).s;
  };
  imp('socrative-exit', 'E1', '2026-11-30', [6, 3, 9]);
  imp('socrative-laxforhor', 'L1', '2026-12-02', [7, 4, 10]);
  imp('socrative-exit', 'E2', '2026-12-02', [8, 4, 10]);
  imp('socrative-laxforhor', 'L2', '2026-12-07', [9, 5, 10]);
  imp('socrative-exit', 'E3', '2026-12-07', [10, 2, 10]);
  s = sparaGrupp(s, { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2', 'e4'] }).s;
  s = sattVikarieText(s, '2026-12-09|obs', 'Hugo och Wilma sitter längst fram.');
  return laggInBamForslag(s, 'matematik');
}
/** Varje del av elevernas och vårdnadshavarens namn och e-post — inget av det får synas. */
const RIKTIGT = /Zelda|Qvistgren|Hugo|Xanthis|Wilma|Jernqvist|Malte|Zetterkvist|Leonidas|skola\.se|hem\.se/i;

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
beforeEach(() => {
  localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
  Element.prototype.scrollIntoView = () => {};
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-08T07:00:00Z'));
});
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); vi.restoreAllMocks(); });
const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const knapp = (txt: string) => [...div.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement;
const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
/** Allt som syns eller kan läsas på sidan: texten, attributen (hjälptexter, etiketter) och fältens värden. */
const sidansText = () => `${document.body.innerHTML}\n${[...document.querySelectorAll('input, textarea, select')].map((e) => (e as HTMLInputElement).value).join('\n')}`;
function starta(vy: unknown, anonymt: boolean): void {
  localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(bygg()));
  localStorage.setItem('cp3.filter', JSON.stringify({ klassId: 'b', skolarId: 'la', amneId: 'maB', periodText: '', sok: '' }));
  localStorage.setItem('cp3.vy', JSON.stringify(vy));
  if (anonymt) localStorage.setItem('cp.anonymt', 'true');
  act(() => { rot!.render(<App />); });
}

describe('Del 279 · inget riktigt namn syns i anonymt läge', () => {
  const VYER: Array<[string, unknown, string[]]> = [
    ['Översikt', { typ: 'oversikt' }, []],
    ['Planering', { typ: 'planering' }, []],
    ['Ämnessidan', { typ: 'amne', amneNamn: 'Matematik' }, ['Grupper', 'Detaljplanering']],
    ['Resultat', { typ: 'resultat' }, []],
    ['Elever', { typ: 'elever' }, []],
    ['Föräldrakontakt', { typ: 'foraldrakontakt' }, []],
    ['Classroom', { typ: 'classroom' }, []],
    ['Kalender', { typ: 'kalender' }, []],
    ['BAM', { typ: 'bam' }, []],
    ['Datarepo', { typ: 'datarepo' }, []],
  ];
  for (const [namn, vy, flikar] of VYER) {
    it(`${namn}: beteckningar i stället för namn, och bandet och märket visar att läget är på`, async () => {
      starta(vy, true);
      expect(q('[aria-label="Anonymt läge"]')!.textContent).toContain('Anonymt läge.');
      expect(q('.anonymt-marke')).not.toBeNull();
      expect(sidansText()).not.toMatch(RIKTIGT);
      for (const f of flikar) {
        await tryck([...div.querySelectorAll('button.flik')].find((b) => b.textContent!.includes(f)));
        expect(sidansText()).not.toMatch(RIKTIGT);
      }
    });
  }

  it('utan anonymt läge syns namnen som vanligt — provet ovan mäter något', async () => {
    starta({ typ: 'amne', amneNamn: 'Matematik' }, false);
    await tryck([...div.querySelectorAll('button.flik')].find((b) => b.textContent!.includes('Grupper')));
    expect(q('[aria-label="Anonymt läge"]')).toBeNull();
    expect(div.textContent).toContain('Hugo Xanthis');
  });

  it('grupperna och resultatgrupperna står med elevernas beteckningar', async () => {
    starta({ typ: 'amne', amneNamn: 'Matematik' }, true);
    await tryck([...div.querySelectorAll('button.flik')].find((b) => b.textContent!.includes('Grupper')));
    const s = lasStruktur();
    const chips = [...q('[aria-label="Elever i Grupp 1"]')!.querySelectorAll('li')].map((li) => li.textContent!.replace(/[✕↩]$/, '').trim());
    // Del 321 · eleverna i en grön grupp står som Grön (Blå)
    expect(chips.sort()).toEqual([`${elevPseudonym(s, 'e2')!} Grön (Blå) Riskzon`, `${elevPseudonym(s, 'e4')!} Grön (Blå) utan resultat`].sort());
  });
});

describe('Del 279 · slå på och stänga av', () => {
  it('knappen i menyn slår på läget direkt; att stänga av kräver en bekräftelse', async () => {
    starta({ typ: 'amne', amneNamn: 'Matematik' }, false);
    await tryck(q('.v3-anvandare'));
    const pa = q('[aria-label="Slå på anonymt läge"]') as HTMLButtonElement;
    expect(pa.title).toContain('Inget ändras i din data');
    await tryck(pa);
    expect(anonymtLage()).toBe(true);
    await tryck([...div.querySelectorAll('button.flik')].find((b) => b.textContent!.includes('Grupper')));
    expect(sidansText()).not.toMatch(RIKTIGT);
    // Stäng av: först en fråga, och Avbryt behåller läget
    await tryck(knapp('Stäng av'));
    expect(q('[aria-label="Visa riktiga namn?"]')!.textContent).toContain('Visa elevernas riktiga namn?');
    await tryck(knapp('Avbryt'));
    expect(anonymtLage()).toBe(true);
    await tryck(knapp('Stäng av'));
    await tryck(knapp('Ja, visa namnen'));
    expect(anonymtLage()).toBe(false);
    expect(q('[aria-label="Anonymt läge"]')).toBeNull();
    await tryck([...div.querySelectorAll('button.flik')].find((b) => b.textContent!.includes('Grupper')));
    expect(div.textContent).toContain('Hugo Xanthis');
  });
});

describe('Del 279 · det som sparas bär de riktiga namnen', () => {
  it('en ändring gjord i anonymt läge sparas på riktig data, och meddelandet visar beteckningar', async () => {
    starta({ typ: 'resultat' }, true);
    // Del 295 · SuperTeach öppnas på det aktuella ämnet (här Biologi, nästa lektion) — välj alla ämnen, som vyn visade förut
    const amne = q('select[aria-label="SuperTeach ämne"]') as HTMLSelectElement;
    act(() => { amne.value = ''; amne.dispatchEvent(new Event('change', { bubbles: true })); });
    const fore = lasStruktur();
    await tryck(q('[aria-label="Gör en planeringsgrupp av Riskzon"]'));
    const efter = lasStruktur();
    expect(klassensGrupper(efter, 'b').map((g) => `${g.namn}: ${g.elevIds.join(',')}`)).toEqual(['Grupp 1: e2,e4', 'Grupp 2: e2']);
    expect(efter.elever).toEqual(fore.elever);                       // namn, e-post och vårdnadshavare som de var
    expect(efter.elever.map((e) => e.namn)).toEqual(['Zelda Qvistgren', 'Hugo Xanthis', 'Wilma Jernqvist', 'Malte Zetterkvist']);
    expect(efter.vikarieTexter).toEqual(fore.vikarieTexter);
    expect(sidansText()).not.toMatch(RIKTIGT);
  });

  it('lagringen, backupfilen och datarepot får riktiga namn också när en anonym kopia lämnas in', () => {
    const s = bygg();
    sparaStruktur(s);
    sattAnonymtLage(true);
    const a = anonymisera(s);
    expect(sparaStruktur(a)).toBe(s);
    expect(lasStruktur().elever.map((e) => e.namn)).toEqual(['Zelda Qvistgren', 'Hugo Xanthis', 'Wilma Jernqvist', 'Malte Zetterkvist']);
    // En kopia med en ändring: ändringen sparas, namnen och texterna kommer tillbaka
    const sparad = sparaStruktur({ ...a, klasser: a.klasser.map((k) => ({ ...k, namn: '8B (ny)' })) });
    expect(sparad.klasser[0].namn).toBe('8B (ny)');
    expect(sparad.elever).toEqual(s.elever);
    expect(sparad.vikarieTexter!['2026-12-09|obs']).toBe('Hugo och Wilma sitter längst fram.');
    const fil = exportJson(anonymisera(lasStruktur()));
    expect(fil).toContain('Hugo Xanthis');
    expect(fil).not.toMatch(/Elev 0\d/);
    expect(importJson(fil).elever.map((e) => e.namn)).toEqual(['Zelda Qvistgren', 'Hugo Xanthis', 'Wilma Jernqvist', 'Malte Zetterkvist']);
    // Utan anonymt läge sparas det som lämnas in
    sattAnonymtLage(false);
    expect(sparaStruktur(s)).toBe(s);
  });
});

describe('Del 279 · filer tas inte emot i anonymt läge', () => {
  it('filväljaren öppnas inte och ett besked visas; utan läget fungerar den som vanligt', async () => {
    starta({ typ: 'oversikt' }, true);
    const fil = document.createElement('input'); fil.type = 'file'; div.appendChild(fil);
    const klick = new MouseEvent('click', { bubbles: true, cancelable: true });
    await act(async () => { fil.dispatchEvent(klick); });
    expect(klick.defaultPrevented).toBe(true);
    expect(div.textContent).toContain('Anonymt läge är på — filer kan inte läsas in');
    // Inget bevakar datarepot i anonymt läge
    expect(q('.arkiv-bevakning')).toBeNull();
    act(() => rot!.unmount()); rot = createRoot(div); localStorage.clear();
    starta({ typ: 'oversikt' }, false);
    const fil2 = document.createElement('input'); fil2.type = 'file'; div.appendChild(fil2);
    const klick2 = new MouseEvent('click', { bubbles: true, cancelable: true });
    await act(async () => { fil2.dispatchEvent(klick2); });
    expect(klick2.defaultPrevented).toBe(false);
  });
});
