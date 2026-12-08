// @vitest-environment jsdom
/**
 * Del 314 · Lektionskortet i block (förslag C): lektionens förlopp till vänster, förberedelserna till höger. Tomma
 * block syns inte men öppnas med ett klick; moment läggs till och tas bort i tidslinjen; grupperna står som
 * Grön, Blå och Röd.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  amnesPlanFor, bamMallarFor, bokFromImport, mallensTyp, sattBamVal, hamtaLektionsplan, klassensGrupper, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, lektionIKapitel,
  registreraPlanering, resetIdRaknare, sattGruppLektion, sattGruppNiva, sparaBok, sparaGrupp, sparaStudioStod, tomStruktur,
  type Struktur,
} from '@planner/kernel';
import { Lektionskort } from '../src/Lektionskort';
import { lasStruktur, sparaStruktur } from '../src/store';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8' } } },
  lektioner: { '3': [
    { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '21–30', begrepp: 'omkrets, area' },
    { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12', två: '13–24', tre: '25–30', begrepp: 'radie, diameter' },
  ] },
}));
const IDAG = '2026-11-30';

/** 8B matematik mån 10:50–12:00 och ons 08:25–09:15 med matematikens BAM-mall. Grupp 1 = Omar och Ted. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  for (const [id, namn] of [['e1', 'Anna Berg'], ['e2', 'Omar Ali'], ['e3', 'Pia Provlund'], ['e4', 'Ted Testsson']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillAmne(s, { id: 'ma', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'ma', bokId: 'ma', skapad: '2026-11-01' });
  s = laggInBamForslag(s, 'matematik');
  s = sattBamVal(s, { grupp: 'matematik', fran: '2026-11-01', mallId: bamMallarFor(s, 'matematik').find((m) => mallensTyp(m) === 'teori')!.id });
  return sparaGrupp(s, { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2', 'e4'] }).s;
}

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
let medd: string[] = [];
beforeEach(() => { localStorage.clear(); medd = []; document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div); });
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; });
const tryck = async (el: Element | null | undefined) => { if (el === null || el === undefined) throw new Error('Hittar inte knappen'); await act(async () => { (el as HTMLElement).click(); }); };
const skriv = async (el: Element | null, v: string) => {
  const input = el as HTMLInputElement | HTMLTextAreaElement;
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => { input.focus(); Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(input, v); input.dispatchEvent(new Event('input', { bubbles: true })); });
  await act(async () => { input.blur(); input.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
};
const knapp = (txt: string) => [...div.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement;
const q = (sel: string) => div.querySelector(sel) as HTMLElement;
const moment = () => [...div.querySelectorAll('[aria-label="Lektionens förlopp"] section')].map((x) => x.getAttribute('aria-label'));
const tid = (namn: string) => q(`section[aria-label="${namn}"] .lk-moment-huvud .muted`).textContent;

/** Ritar lektion `index` med en `kor` som sparar och ritar om — som appen gör. */
function rita(s0: Struktur, index: number, medKor = true) {
  sparaStruktur(s0);
  const plan = amnesPlanFor(s0, 'ma', IDAG, false)!.a;
  const kort = (s: Struktur, kor?: (fn: () => Struktur, m: string) => void) => (
    <Lektionskort rad={plan[index]} bok={MA} amnesNamn="Matematik" klassNamn="8B" rum="Matte8BB" nr={index + 1} onStang={() => {}}
      lektionIKapitel={lektionIKapitel(plan, index)} s={s} amneId="ma" lektionsIndex={index} kor={kor} />
  );
  if (!medKor) { act(() => rot!.render(kort(s0))); return; }
  const kor = (fn: () => Struktur, m: string) => { const ny = fn(); sparaStruktur(ny); medd.push(m); act(() => rot!.render(kort(ny, kor))); };
  act(() => rot!.render(kort(s0, kor)));
}

describe('Del 314 · lektionskortet i block', () => {
  it('tidslinjen följer lektionens BAM: startuppgiften med dokumentets namn och Grön, Blå, Röd — och arbetet med nivåerna', () => {
    rita(bygg(), 0);
    expect(q('.tavla').textContent).toBe('Matematik 10:50–12:00');
    expect(moment()).toEqual(['Startuppgift', 'Läxförhör', 'Film', 'Genomgång', 'Arbete', 'Exit ticket', 'Avslutning']);
    expect(tid('Startuppgift')).toBe('10:50–11:00 · 10 min');
    const start = q('section[aria-label="Startuppgift"]');
    expect(start.textContent).toContain('Kap 3 - Start Lektion 1');
    expect([...start.querySelectorAll('.lk-pille')].map((p) => p.textContent)).toEqual(['Grön', 'Blå', 'Röd']);
    expect(q('section[aria-label="Läxförhör"]').textContent).toContain('Matte8BB');
    expect(q('section[aria-label="Film"]').textContent).toContain('Ingen film vald');
    const arbete = q('section[aria-label="Arbete"]');
    expect(arbete.textContent).toContain('ETT – introduktion');
    expect(arbete.textContent).toContain('Uppg. 1–10');
    expect(arbete.textContent).toContain('minimum: ETT');
    expect(arbete.textContent).toContain('laddas upp i Teams');
    expect(div.querySelector('.status.warn')).toBeNull();
  });

  it('ett kort pass där mallens delar inte lämnar tid till arbetet får en varning', () => {
    rita(bygg(), 1);
    expect(q('.tavla').textContent).toBe('Matematik 08:25–09:15');
    expect(moment()).not.toContain('Arbete');
    expect(q('.status.warn').textContent).toBe('⚠ Arbetet får ingen tid — ta bort ett moment eller korta något i BAM.');
  });

  it('inför lektionen: begrepp och läxa syns, tomma block ligger under Inte ifyllt och öppnas med ett klick', async () => {
    rita(bygg(), 1);
    const infor = q('aside[aria-label="Inför lektionen"]');
    expect(infor.querySelector('section[aria-label="Begrepp och läxa"]')!.textContent).toContain('radie');
    expect(infor.querySelector('section[aria-label="Material"]')).toBeNull();
    const tomma = () => [...div.querySelectorAll('[aria-label="Inte ifyllt"] button')].map((b) => b.querySelector('span')!.textContent);
    expect(tomma()).toEqual(['Vad ska vi lära oss', 'Sammanfattning', 'Flippat klassrum', 'Laboration', 'Material', 'Anteckning']);
    await tryck([...div.querySelectorAll('[aria-label="Inte ifyllt"] button')].find((b) => b.textContent?.startsWith('Material')));
    expect(tomma()).not.toContain('Material');
    await skriv(q('textarea[aria-label="Material att förbereda"]'), 'Passare och snören');
    expect(hamtaLektionsplan(lasStruktur(), 'ma', 1)?.material).toBe('Passare och snören');
    expect(q('section[aria-label="Material"]').textContent).toContain('Står i veckans förberedelser');
    expect(medd.at(-1)).toBe('Materialet är sparat på lektion 2 (3.2 Cirkelns area).');
    // Ett öppnat block som lämnas tomt kan döljas igen
    await tryck([...div.querySelectorAll('[aria-label="Inte ifyllt"] button')].find((b) => b.textContent?.startsWith('Anteckning')));
    await tryck([...q('section[aria-label="Anteckning"]').querySelectorAll('button')].find((b) => b.textContent === 'Dölj'));
    expect(q('section[aria-label="Anteckning"]')).toBeNull();
    expect(tomma()).toContain('Anteckning');
  });

  it('ett moment läggs till och tas bort i tidslinjen — tiden tas från och ges tillbaka till arbetet', async () => {
    rita(bygg(), 0);
    expect(tid('Arbete')).toBe('11:35–11:45 · 10 min');
    await tryck(knapp('+ Magma'));
    expect(moment()).toEqual(['Startuppgift', 'Läxförhör', 'Film', 'Genomgång', 'Arbete', 'Magma', 'Exit ticket', 'Avslutning']);
    expect(tid('Arbete')).toBe('11:35–11:40 · 5 min');
    expect(medd.at(-1)).toBe('Magma är tillagt på lektion 1 (3.1 Omkrets och area) — 5 minuter tas från arbetet.');
    // Det nya momentets fält är öppna
    await skriv(q('input[aria-label="Magma-aktivitet (länk)"]'), 'https://magma.se/test');
    expect(hamtaLektionsplan(lasStruktur(), 'ma', 0)?.magma).toBe('https://magma.se/test');
    expect(knapp('+ Magma')).toBeUndefined();
    // Filmen tas bort ur tidslinjen
    await tryck(q('button[aria-label="Ändra Film"]'));
    await tryck(knapp('🗑 Ta bort ur tidslinjen'));
    expect(moment()).not.toContain('Film');
    expect(tid('Arbete')).toBe('11:25–11:40 · 15 min');
    expect(knapp('+ Film')).toBeDefined();
  });

  it('texten vid ett moment och lektionens quiz sparas när man lämnar fältet', async () => {
    rita(bygg(), 1);
    await tryck(q('button[aria-label="Ändra Startuppgift"]'));
    await skriv(q('input[aria-label="Text på tavlan · Startuppgift"]'), 'Kap 3 - Start Lektion 2 (repetition)');
    expect(q('section[aria-label="Startuppgift"]').textContent).toContain('Kap 3 - Start Lektion 2 (repetition)');
    await tryck(q('button[aria-label="Ändra Exit ticket"]'));
    await skriv(q('input[aria-label="Exit ticket · quiz"]'), 'Exit 3.2a');
    expect(q('section[aria-label="Exit ticket"]').textContent).toContain('Exit 3.2a');
    expect(hamtaLektionsplan(lasStruktur(), 'ma', 1)).toMatchObject({ exitQuiz: 'Exit 3.2a' });
  });

  it('grupperna står som Grön, Blå eller Röd med det som skiljer dem från klassen, och stödet i studion syns', () => {
    let s = bygg();
    const g = klassensGrupper(s, 'b')[0].id;
    const plan = amnesPlanFor(s, 'ma', IDAG, false)!.a;
    s = sattGruppLektion(s, { gruppId: g, amneId: 'ma', nyckel: plan[1].nyckel!, film: 'Cirkelns area' });
    s = sparaGrupp(s, { klassId: 'b', namn: 'Röd', elevIds: ['e1'] }).s;
    s = sattGruppNiva(s, klassensGrupper(s, 'b').find((x) => x.namn === 'Röd')!.id, 'hogre');
    s = sparaStudioStod(s, { amneId: 'ma', elevIds: ['e3'], dag: 3, start: '08:25', fran: '08:50', till: '09:15' }).s;
    rita(s, 1);
    const grupper = [...q('section[aria-label="Grupper"]').querySelectorAll('.lk-grupp')].map((p) => p.textContent);
    expect(grupper[0]).toMatch(/^Grön · Grupp 1 \(2 elever\) · film i stället för genomgången: Cirkelns area · ETT 1–12/);
    expect(grupper[1]).toMatch(/^Röd \(1 elev\) · TVÅ 13–24 · TRE 25–30/);
    expect(q('section[aria-label="Grupper"]').textContent).not.toMatch(/stöd/i);
    expect(q('section[aria-label="Stöd i studion"]').textContent).toBe('Stöd i studion08:50–09:15 · Pia Provlund');
  });

  it('utan kor visas kortet utan fält, knappar för att ändra och Inte ifyllt', () => {
    rita(bygg(), 1, false);
    expect(q('[data-testid="lektionskort"]')).not.toBeNull();
    expect(div.querySelector('.lk-andra')).toBeNull();
    expect(div.querySelector('[aria-label="Inte ifyllt"]')).toBeNull();
    expect(div.querySelector('[aria-label="Lägg till moment"]')).toBeNull();
  });
});
