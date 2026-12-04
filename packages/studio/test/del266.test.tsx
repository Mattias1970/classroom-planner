// @vitest-environment jsdom
/**
 * Del 266 · Lektionsplan: läraren väljer ”✏ Redigera lektioner som har varit” och kan då lägga till moment på pass
 * som har varit och flytta lektioner till senare — utan fler frågor, och med ↩ som ångrar. Utan valet frågar appen.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lektionsplanMedVerktyg } from './lektionsplan';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { bokFromImport, hamtaLektionsplan, laggTillAmne, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, sattLektionsplan, sparaBok, tomStruktur, type Struktur } from '@planner/kernel';
import { App } from '../src/App';
import { RadAndring, momentTypUr, type NyttMoment } from '../src/RadAndring';
import { lasStruktur } from '../src/store';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: {
    '3': [
      { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1 }, { id: 2, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 2 },
      { id: 3, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1 }, { id: 4, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 2 },
      { id: 5, type: 'regular', avsnitt: '3.3 Volym', del: 1 }, { id: 6, type: 'repetition', avsnitt: 'Blandade uppgifter', del: 1 },
    ],
  },
}));
/** Sex lektioner från mån 9/11 på mån, tis, ons och fre: 9, 10, 11, 13, 16 och 17 november. */
function bygg(): Struktur {
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-09', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8A' });
  s = laggTillAmne(s, { id: 'ma', klassId: 'k', namn: 'Matematik', bokId: 'ma',
    schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 2, start: '10:15', slut: '11:15' }, { dag: 3, start: '08:25', slut: '09:15' }, { dag: 5, start: '12:50', slut: '13:40' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'ma', bokId: 'ma', skapad: '2026-11-01' });
  return sattLektionsplan(s, { id: 'lp1', amneId: 'ma', lektionsIndex: 1, sammanfattning: 'Sammansatta figurer' });
}
const IDAG = '2026-11-12';          // torsdag: 9, 10 och 11 november har varit

let rot: ReturnType<typeof createRoot> | null = null;
let host: HTMLElement;
beforeEach(() => { localStorage.clear(); resetIdRaknare(); document.body.innerHTML = ''; Element.prototype.scrollIntoView = () => {}; host = document.createElement('div'); document.body.appendChild(host); rot = createRoot(host); });
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); vi.restoreAllMocks(); });

function starta(): void {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(`${IDAG}T07:00:00Z`));
  localStorage.setItem('classroom-planner.studio.v2', JSON.stringify(bygg()));
  localStorage.setItem('cp3.vy', JSON.stringify({ typ: 'amne', amneNamn: 'Matematik' }));
  act(() => { rot!.render(<App />); });
  lektionsplanMedVerktyg();
}
const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
const skriv = async (el: Element | null, v: string) => { await act(async () => { setter.call(el, v); el!.dispatchEvent(new Event('input', { bubbles: true })); }); };
const valj = async (el: Element | null, v: string) => { await act(async () => { (el as HTMLSelectElement).value = v; el!.dispatchEvent(new Event('change', { bubbles: true })); }); };
const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const knapp = (txt: string, i: Element = host) => [...i.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement | undefined;
const q = (sel: string) => host.querySelector(sel);
/** Planens rader som 'datum avsnitt'. */
const rader = () => [...host.querySelectorAll('table.plan tbody tr')].filter((r) => !r.classList.contains('rad-andring-rad')).map((r) => `${r.querySelectorAll('td')[2].textContent!.slice(5)} ${r.querySelector('.lekt-avsnitt')!.textContent!.replace(/ · del \d+/, '')}`);
const FORE = ['11-09 3.1 Omkrets och area', '11-10 3.1 Omkrets och area', '11-11 3.2 Cirkelns area', '11-13 3.2 Cirkelns area', '11-16 3.3 Volym', '11-17 Blandade uppgifter'];
const status = () => [...host.querySelectorAll('p.status, [role="status"]')].map((x) => x.textContent).join(' | ');

describe('Del 266 · Redigera lektioner som har varit i Lektionsplan', () => {
  it('läget slås på av läraren: raderna som har varit får ➕ Moment och ⏩ Senare, de kommande får dem inte', async () => {
    starta();
    expect(rader()).toEqual(FORE);
    expect(q('button[aria-label="Lägg till moment på lektion 2"]')).toBeNull();
    const pa = knapp('Redigera lektioner som har varit')!;
    expect(pa.getAttribute('aria-pressed')).toBe('false');
    await tryck(pa);
    expect(knapp('Redigerar lektioner som har varit — klar')!.getAttribute('aria-pressed')).toBe('true');
    expect(q('[aria-label="Redigerar lektioner som har varit"]')!.textContent).toContain('Lektioner som har varit går nu att redigera utan fler frågor.');
    expect([...host.querySelectorAll('table.plan tr.varit-red')]).toHaveLength(3);
    expect([...host.querySelectorAll('button[aria-label^="Lägg till moment på lektion"]')].map((b) => b.getAttribute('aria-label'))).toEqual(['Lägg till moment på lektion 1', 'Lägg till moment på lektion 2', 'Lägg till moment på lektion 3']);
    expect([...host.querySelectorAll('button[aria-label^="Flytta lektion"]')]).toHaveLength(3);
    // Av igen: knapparna försvinner
    await tryck(knapp('Redigerar lektioner som har varit — klar'));
    expect(q('button[aria-label="Lägg till moment på lektion 2"]')).toBeNull();
  });

  it('➕ Moment på ett pass som har varit: momentet hamnar på passet, lektionen och allt efter flyttas ett pass senare — utan fråga, och ↩ ångrar', async () => {
    starta();
    const fraga = vi.spyOn(window, 'confirm');
    await tryck(knapp('Redigera lektioner som har varit'));
    await tryck(q('button[aria-label="Lägg till moment på lektion 2"]'));
    const form = q('form[aria-label="Lägg till moment vid 3.1 Omkrets och area"]')!;
    expect(form.textContent).toContain('Vad gjordes?');
    expect(form.textContent).toContain('På det här passet (tis 10/11) — 3.1 Omkrets och area och lektionerna efter flyttas ett pass senare');
    expect((knapp('Lägg in momentet', form) as HTMLButtonElement).disabled).toBe(true);
    await skriv(form.querySelector('[aria-label="Momentets rubrik"]'), 'Friluftsdag');
    expect((form.querySelector('[aria-label="Momentets typ"]') as HTMLSelectElement).value).toBe('annat');          // gissas ur rubriken
    await tryck(knapp('Lägg in momentet', form));
    expect(fraga).not.toHaveBeenCalled();
    expect(rader()).toEqual(['11-09 3.1 Omkrets och area', '11-10 Friluftsdag', '11-11 3.1 Omkrets och area', '11-13 3.2 Cirkelns area', '11-16 3.2 Cirkelns area', '11-17 3.3 Volym', '11-18 Blandade uppgifter']);
    expect(status()).toContain('”Friluftsdag” inlagd tis 10/11 — 5 lektioner flyttade ett pass senare. Nästa lektion fre 13/11: 3.2 Cirkelns area.');
    expect(q('form[aria-label^="Lägg till moment"]')).toBeNull();
    expect(hamtaLektionsplan(lasStruktur(), 'ma', 2)?.sammanfattning).toBe('Sammansatta figurer');          // kortet följde 3.1 del 2
    await tryck(q('button[aria-label="Ångra"]'));
    expect(rader()).toEqual(FORE);
  });

  it('momentet kan i stället läggas efter lektionen', async () => {
    starta();
    await tryck(knapp('Redigera lektioner som har varit'));
    await tryck(q('button[aria-label="Lägg till moment på lektion 2"]'));
    const form = q('form[aria-label^="Lägg till moment"]')!;
    await skriv(form.querySelector('[aria-label="Momentets rubrik"]'), 'Extra räkning');
    await tryck(form.querySelector('[aria-label="Efter den här lektionen"]'));
    await valj(form.querySelector('[aria-label="Momentets typ"]'), 'lektion');
    await tryck(knapp('Lägg in momentet', form));
    expect(rader().slice(0, 4)).toEqual(['11-09 3.1 Omkrets och area', '11-10 3.1 Omkrets och area', '11-11 Extra räkning', '11-13 3.2 Cirkelns area']);
  });

  it('⏩ Senare: lektionen läggs efter en senare lektion och lektionerna däremellan flyttas ett pass tidigare', async () => {
    starta();
    const fraga = vi.spyOn(window, 'confirm');
    await tryck(knapp('Redigera lektioner som har varit'));
    await tryck(q('button[aria-label="Flytta lektion 2 till senare"]'));
    const form = q('form[aria-label="Flytta 3.1 Omkrets och area till senare"]')!;
    const val = form.querySelector('[aria-label="Flytta till efter"]') as HTMLSelectElement;
    expect([...val.options].map((o) => o.textContent)).toEqual(['ons 11/11 · 3.2 Cirkelns area', 'fre 13/11 · 3.2 Cirkelns area (del 2)', 'mån 16/11 · 3.3 Volym', 'tis 17/11 · Blandade uppgifter']);
    await valj(val, val.options[1].value);
    await tryck(knapp('⏩ Flytta', form));
    expect(fraga).not.toHaveBeenCalled();
    expect(rader()).toEqual(['11-09 3.1 Omkrets och area', '11-10 3.2 Cirkelns area', '11-11 3.2 Cirkelns area', '11-13 3.1 Omkrets och area', '11-16 3.3 Volym', '11-17 Blandade uppgifter']);
    expect(status()).toContain('3.1 Omkrets och area flyttad — 3 lektioner har fått nytt pass. Nästa lektion fre 13/11: 3.1 Omkrets och area.');
    expect(hamtaLektionsplan(lasStruktur(), 'ma', 3)?.sammanfattning).toBe('Sammansatta figurer');
  });

  it('utan läget: samma val finns i ✏-menyn, och appen frågar innan något som har varit ändras', async () => {
    starta();
    const fraga = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const meny = q('select[aria-label="Ändra genomförd lektion 2"]') as HTMLSelectElement;
    expect([...meny.options].map((o) => o.textContent)).toEqual(expect.arrayContaining(['➕ Lägg till moment på det här passet…', '⏩ Flytta till senare…']));
    await valj(meny, 'moment');
    const form = q('form[aria-label^="Lägg till moment"]')!;
    await skriv(form.querySelector('[aria-label="Momentets rubrik"]'), 'Friluftsdag');
    await tryck(knapp('Lägg in momentet', form));
    expect(fraga.mock.calls[0][0]).toContain('Lägga in ”Friluftsdag” på passet tis 10/11?');
    expect(fraga.mock.calls[0][0]).toContain('⚠ Passet har varit');
    expect(rader()).toEqual(FORE);          // nej = inget ändras
    fraga.mockReturnValue(true);
    await tryck(knapp('Lägg in momentet', form));
    expect(rader().slice(0, 3)).toEqual(['11-09 3.1 Omkrets och area', '11-10 Friluftsdag', '11-11 3.1 Omkrets och area']);

    // Flytt utan läget frågar också
    await valj(q('select[aria-label="Ändra genomförd lektion 1"]'), 'senare');
    fraga.mockClear(); fraga.mockReturnValue(false);
    await tryck(knapp('⏩ Flytta', q('form[aria-label^="Flytta"]')!));
    expect(fraga.mock.calls[0][0]).toContain('⚠ Det berör pass som har varit');
    expect(rader().slice(0, 2)).toEqual(['11-09 3.1 Omkrets och area', '11-10 Friluftsdag']);
  });

  it('kommande lektioner: moment och flytt görs utan frågor', async () => {
    starta();
    const fraga = vi.spyOn(window, 'confirm');
    await valj(q('select[aria-label="Åtgärd lektion 5"]'), 'moment');
    const form = q('form[aria-label="Lägg till moment vid 3.3 Volym"]')!;
    expect(form.textContent).toContain('Vad ska läggas in?');
    await skriv(form.querySelector('[aria-label="Momentets rubrik"]'), 'Repetition');
    await tryck(knapp('Lägg in momentet', form));
    expect(fraga).not.toHaveBeenCalled();
    expect(rader().slice(3)).toEqual(['11-13 3.2 Cirkelns area', '11-16 Repetition', '11-17 3.3 Volym', '11-18 Blandade uppgifter']);
    expect(q('form[aria-label^="Lägg till moment"]')).toBeNull();
  });
});

describe('Del 266 · formuläret', () => {
  it('typen gissas ur rubriken, och den sista lektionen har ingen senare plats', async () => {
    expect(['Prov kapitel 3', 'Diagnos 3', 'Repetition', 'Friluftsdag', 'Inställd lektion', 'Genomgång av provet', 'Genomgång av diagnosen'].map(momentTypUr)).toEqual(['prov', 'diagnos', 'ovning', 'annat', 'annat', 'lektion', 'lektion']);
    const moment: NyttMoment[] = [];
    act(() => rot!.render(<RadAndring typ="senare" lektion="Blandade uppgifter" pass="tis 17/11" harVarit={false} senare={[]} onMoment={(m) => moment.push(m)} onFlytta={() => {}} onStang={() => {}} />));
    expect(host.textContent).toContain('Det finns ingen senare lektion att lägga Blandade uppgifter efter.');
    expect((knapp('⏩ Flytta') as HTMLButtonElement).disabled).toBe(true);
  });
});
