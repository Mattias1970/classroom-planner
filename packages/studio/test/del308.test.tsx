// @vitest-environment jsdom
/**
 * Del 308 · Kunskapskedjan i SuperTeach (Elev, Klass, Undervisning) och i mobilens Resultat: ringarna har kvartilerna
 * 0, 25, 50 och 75 %, förhörsgränsen och jämförelsen; elevkartan och lektionerna öppnar eleven; i mobilen syns
 * initialer och förnamnen först efter fingeravtrycket, aldrig i anonymt läge.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  importeraResultat, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, resetIdRaknare, tomStruktur,
  type FragaSvar, type Struktur,
} from '@planner/kernel';
import { App } from '../src/App';
import { Kunskapsvy } from '../src/Kunskapsvy';
import { Ring } from '../src/Kunskapsring';
import { KunskapsKort } from '../src/mobil/Kunskap';

const NAMN = ['Anna Berg', 'Omar Ali', 'Pia Provlund', 'Ted Testsson'];
const B61 = ['cell', 'vävnad', 'organ', 'organsystem'];
const B62 = ['magsaft', 'bukspott', 'tarmludd', 'enzym'];
const svar = (begrepp: string[], m: string): FragaSvar[] => begrepp.map((b, i) => ({
  fraga: `Vad kallas ${b}?`, svar: m[i] === '1' ? `A • ${b}` : `B • ${begrepp[(i + 1) % begrepp.length]}`, ratt: m[i] === '1', facit: `A • ${b}`,
}));
function bygg(): Struktur {
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO' });
  s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'bi', klassId: 'k', namn: 'Biologi', schema: [{ dag: 1, start: '09:00', slut: '10:00' }] });
  NAMN.forEach((n, i) => { s = laggTillElev(s, { id: `e${i + 1}`, klassId: 'k', namn: n, grupp: 'A' }); });
  const f = (kalla: 'socrative-exit' | 'socrative-laxforhor', prov: string, datum: string, tid: string, begrepp: string[], m: string[]) => {
    s = importeraResultat(s, { klassId: 'k', amneId: 'bi', kalla, prov, datum, tid, rader: NAMN.map((namn, i) => ({ namn, poang: [...m[i]!].filter((c) => c === '1').length, maxPoang: m[i]!.length, svar: svar(begrepp, m[i]!) })) }).s;
  };
  f('socrative-exit', 'Biologi 6.1 Begrepp', '2026-09-17', '09:30', B61, ['1111', '1000', '1111', '1110']);
  f('socrative-laxforhor', '6.1 Begrepp', '2026-09-21', '09:17', B61, ['1111', '1110', '1100', '1111']);
  f('socrative-exit', 'Biologi 6.2 Begrepp', '2026-09-21', '10:20', B62, ['1111', '1000', '1110', '1111']);
  f('socrative-laxforhor', '6.1-6.2 Begrepp', '2026-09-25', '08:27', [...B61, ...B62], ['11111111', '11101100', '11001111', '00011111']);
  return s;
}
const IDAG = '2026-10-01';

let rot: ReturnType<typeof createRoot> | null = null;
let host: HTMLDivElement;
beforeEach(() => { localStorage.clear(); resetIdRaknare(); document.body.innerHTML = ''; host = document.createElement('div'); document.body.appendChild(host); rot = createRoot(host); });
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; });
const klicka = (el: Element | null | undefined) => { if (el === null || el === undefined) throw new Error('saknas'); act(() => { (el as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true })); }); };
const knapp = (text: string, inom: ParentNode = host) => [...inom.querySelectorAll('button')].find((b) => b.textContent!.includes(text));

describe('Del 308 · ringen', () => {
  it('har kvartilerna 0, 25, 50 och 75 %, förhörsgränsen och jämförelsen — och säger allt i text', () => {
    act(() => { rot!.render(<Ring varde={76.4} grans={70} jamforelse={80} etikett="Klass 8B, på lektionen" />); });
    const svg = host.querySelector('svg.kk-ring')!;
    expect([...svg.querySelectorAll('.kk-kvartil-text')].map((t) => t.textContent)).toEqual(['0 %', '25 %', '50 %', '75 %']);
    expect(svg.querySelectorAll('.kk-kvartil-streck')).toHaveLength(4);
    expect(svg.querySelector('.kk-grans')).not.toBeNull();
    expect(svg.querySelector('.kk-jamforelse')).not.toBeNull();
    expect(svg.getAttribute('aria-label')).toBe('Klass 8B, på lektionen: 76 procent, förhörsgräns 70 procent, jämförelse 80 procent');
    expect(svg.querySelector('.kk-ring-tal')!.textContent).toBe('76%');
  });

  it('i mobilen står kvartilerna utan procenttecken och större', () => {
    act(() => { rot!.render(<Ring varde={50} etikett="x" kompakt />); });
    expect([...host.querySelectorAll('.kk-kvartil-text.kompakt')].map((t) => t.textContent)).toEqual(['0', '25', '50', '75']);
  });
});

describe('Del 308 · Kunskapskedjan i SuperTeach', () => {
  it('Klass visar kedjan och elevkartan; en elev i kartan öppnar Elev', () => {
    act(() => { rot!.render(<Kunskapsvy s={bygg()} f={{ klassId: 'k', amneId: 'bi' }} klassNamn="8B" idag={IDAG} />); });
    expect(host.querySelector('.kk-klassnamn')!.textContent).toBe('8B');
    expect(host.querySelector('.kk-insikt')!.textContent).toBe('Resultaten stiger från exit ticket till läxförhör på samma begrepp.');
    const ringar = [...host.querySelectorAll('.kk-kedja .kk-ring')];
    expect(ringar.map((r) => r.querySelector('.kk-ring-tal')!.textContent)).toEqual(['75%', '84%', '77%']);
    expect(ringar.every((r) => r.querySelectorAll('.kk-kvartil-text').length === 4)).toBe(true);
    const ted = host.querySelector('.kk-karta [aria-label^="Ted Testsson"]');
    klicka(ted);
    expect(host.querySelector('.kk-elevhuvud h3')!.textContent).toBe('Ted Testsson');
    expect(host.textContent).toContain('Begreppskartan');
    expect(host.textContent).toContain('Fokus framåt');
    expect(localStorage.getItem('st.kunskap.lins')).toBe('"elev"');
  });

  it('Undervisning visar inför nästa lektion och lektionerna, nyaste först, med jämfört med vanligt', () => {
    act(() => { rot!.render(<Kunskapsvy s={bygg()} f={{ klassId: 'k', amneId: 'bi' }} klassNamn="8B" idag={IDAG} />); });
    klicka(knapp('Undervisning'));
    expect(host.querySelector('.kk-nasta')!.textContent).toContain('bygger på exit ticketen Biologi 6.2 Begrepp, 21 sep');
    expect([...host.querySelectorAll('.kk-lk-titel')].map((t) => t.textContent)).toEqual(['Biologi 6.2 Begrepp', 'Biologi 6.1 Begrepp']);
    expect(host.textContent).toContain('Ingen lektion har nått Mycket bra eller Utmärkt.');
    expect(host.querySelector('.kk-badge.som')!.textContent).toBe('Som vanligt (±0)');
  });

  it('rutan finns i SuperTeach och är öppen från start', () => {
    localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(bygg()));
    localStorage.setItem('st.omfang', JSON.stringify('allt'));
    localStorage.setItem('cp3.vy', JSON.stringify({ typ: 'resultat' }));
    act(() => { rot!.render(<App />); });
    const amne = host.querySelector('select[aria-label="SuperTeach ämne"]') as HTMLSelectElement;
    act(() => { amne.value = 'bi'; amne.dispatchEvent(new Event('change', { bubbles: true })); });
    const widget = host.querySelector('.st-kunskap')!;
    expect(widget.textContent).toContain('Kunskapskedjan — elev, klass, undervisning');
    expect(widget.querySelectorAll('.kk-kedja .kk-ring')).toHaveLength(3);
  });
});

describe('Del 308 · Kunskapskedjan i mobilen (och Android-appen)', () => {
  it('flikarna Klass, Lektioner och Elev; initialer tills fingeravtrycket, förnamn sedan', async () => {
    act(() => { rot!.render(<KunskapsKort s={bygg()} klassId="k" klassNamn="8B" amneId="bi" kapitel={null} idag={IDAG} anonymt={false} />); });
    expect([...host.querySelectorAll('.mbk-flikar button')].map((b) => b.textContent)).toEqual(['Klass', 'Lektioner', 'Elev']);
    expect([...host.querySelectorAll('.kk-kvartil-text.kompakt')].length).toBe(12);
    klicka(knapp('Elev', host.querySelector('.mbk-flikar')!));
    const initialer = [...host.querySelectorAll('.mbk-elevrad .mbk-initial')].map((b) => b.textContent);
    expect(initialer).toEqual(['AB', 'OA', 'PP', 'TT']);
    klicka(host.querySelectorAll('.mbk-elevrad .mbk-initial')[3]);
    expect(host.querySelector('.mbk-elevtopp b')!.textContent).toBe('TT');
    expect(host.textContent).not.toContain('Ted');
    // I en vanlig webbläsare finns inget fingeravtryck att fråga efter — namnen visas efter knappen
    await act(async () => { knapp('Visa namn')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); await Promise.resolve(); });
    expect(host.querySelector('.mbk-elevtopp b')!.textContent).toBe('Ted');
    expect(host.textContent).not.toContain('Testsson');
  });

  it('i anonymt läge finns ingen knapp för namn', () => {
    act(() => { rot!.render(<KunskapsKort s={bygg()} klassId="k" klassNamn="8B" amneId="bi" kapitel={null} idag={IDAG} anonymt />); });
    klicka(knapp('Lektioner', host.querySelector('.mbk-flikar')!));
    expect(knapp('Visa namn')).toBeUndefined();
    expect(host.textContent).toContain('Anonymt läge: bara beteckningar visas.');
    expect(host.querySelector('.mbk-nasta')!.textContent).toContain('Inför nästa lektion');
  });
});
