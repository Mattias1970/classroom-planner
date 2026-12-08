// @vitest-environment jsdom
/**
 * Del 313 · Grupper på nivå, material och film per grupp, lektionen expanderad till grupperna, individuella
 * planeringar med Word-dokument, och veckans förberedelser på datorn och i mobilen.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import JSZip from 'jszip';
import { Packer } from 'docx';
import {
  ANPASSAD_NOTIS, amnesPlanFor, bokFromImport, elevensPlanering, gruppensNiva, hamtaElevLektion, hamtaGruppLektion, klassensGrupper, laggInBamForslag, laggTillAmne, laggTillAnpassning, laggTillElev,
  laggTillKlass, laggTillSkolar, laggTillTjanst, lektionensBam, registreraPlanering, resetIdRaknare, sattElevLektion, sattGruppLektion, sparaBok, sparaGrupp, sparaStudioStod, tomStruktur,
  type GruppPlanering, type Struktur,
} from '@planner/kernel';
import { GrupperPaLektion, PlaneringsGrupper } from '../src/PlaneringsGrupper';
import { gruppDokument } from '../src/gruppWord';
import { Forberedelser } from '../src/v3/Forberedelser';
import { Forbered } from '../src/mobil/Forbered';
import { lasStruktur, sparaStruktur } from '../src/store';

const nedladdat: GruppPlanering[] = [];
vi.mock('../src/gruppWord.js', async (orig) => ({ ...(await orig<typeof import('../src/gruppWord')>()), laddaNerGruppPlanering: async (p: GruppPlanering) => { nedladdat.push(p); } }));

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8', mal: ['beräkna omkrets och area'] } } },
  lektioner: { '3': [
    { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '21–30', genomgang_lank: 'https://app.binogi.se/l/area' },
    { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12', två: '13–24', tre: '25–30' },
    { id: 3, type: 'exam', avsnitt: 'Prov kapitel 3', del: 1 },
  ] },
}));
const IDAG = '2026-11-30';
/** 8B matematik mån 10:50–12:00 och ons 08:25–09:15 från mån 30/11. Grupp 1 = Omar och Ted. */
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
  return sparaGrupp(s, { klassId: 'b', namn: 'Grupp 1', elevIds: ['e2', 'e4'] }).s;
}
const gid = (s: Struktur) => klassensGrupper(s, 'b')[0].id;
const nyckel = (s: Struktur, i: number) => amnesPlanFor(s, 'ma', IDAG, false)!.a[i].nyckel!;

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
let medd: string[] = [];
beforeEach(() => { localStorage.clear(); nedladdat.length = 0; medd = []; document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div); });
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; });
const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const valj = async (el: Element | null, v: string) => { await act(async () => { (el as HTMLSelectElement).value = v; el!.dispatchEvent(new Event('change', { bubbles: true })); }); };
const skriv = async (el: Element | null, v: string) => {
  const input = el as HTMLInputElement;
  await act(async () => { input.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, v); input.dispatchEvent(new Event('input', { bubbles: true })); });
  await act(async () => { input.blur(); input.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
};
const knapp = (txt: string) => [...div.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement;
const q = (sel: string) => div.querySelector(sel) as HTMLElement;

/** Renderar med en `kor` som sparar och ritar om — som appen gör. */
function medKor(rita: (s: Struktur, kor: (fn: () => Struktur, m: string) => void) => React.ReactElement, s0: Struktur) {
  sparaStruktur(s0);
  const kor = (fn: () => Struktur, m: string) => { const ny = fn(); sparaStruktur(ny); medd.push(m); act(() => rot!.render(rita(ny, kor))); };
  act(() => rot!.render(rita(s0, kor)));
}

describe('Del 313 · 👥 Grupper: nivå, material och film', () => {
  const rita = (s: Struktur, kor: (fn: () => Struktur, m: string) => void) => <PlaneringsGrupper s={s} amneId="ma" idag={IDAG} kor={kor} bok={MA} meddela={(m) => medd.push(m)} />;

  it('gruppens nivå väljs på gruppen: Grön, Blå eller Röd (Del 314)', async () => {
    medKor(rita, bygg());
    const niva = q('[aria-label="Nivå för Grupp 1"]') as HTMLSelectElement;
    expect([...niva.options].map((o) => o.textContent)).toEqual(['Grön', 'Blå', 'Röd']);
    expect(niva.value).toBe('stod');
    expect(niva.title).toContain('Grön = uppgifterna på E-nivå');
    await valj(niva, 'hogre');
    expect(gruppensNiva(klassensGrupper(lasStruktur(), 'b')[0])).toBe('hogre');
    expect(medd.at(-1)).toBe('Grupp 1: Röd.');
  });

  it('material och film i stället för genomgång skrivs per lektion', async () => {
    medKor(rita, bygg());
    await tryck(knapp('Lektioner, planering och provlapp'));
    const material = q('[aria-label^="Material för Grupp 1: 3.1"]');
    expect(material.title).toContain('veckans förberedelser');
    await skriv(material, 'Stenciler, linjal');
    const s1 = lasStruktur();
    expect(hamtaGruppLektion(s1, gid(s1), 'ma', nyckel(s1, 0))).toMatchObject({ material: 'Stenciler, linjal' });
    const film = q('[aria-label^="Film i stället för genomgång för Grupp 1: 3.1"]') as HTMLSelectElement;
    expect([...film.options].map((o) => o.textContent)).toEqual(['genomgång som klassen', '🎬 Genomgångsfilm']);
    expect(film.title).toContain('Klassen har sin genomgång som vanligt');
    await valj(film, 'Genomgångsfilm');
    const s2 = lasStruktur();
    expect(hamtaGruppLektion(s2, gid(s2), 'ma', nyckel(s2, 0))).toMatchObject({ material: 'Stenciler, linjal', film: 'Genomgångsfilm' });
    expect(medd.at(-1)).toContain('ser filmen ”Genomgångsfilm” i stället för genomgången');
    // En lektion utan filmer att välja bland: titeln skrivs i ett fält
    const fritt = q('[aria-label^="Film i stället för genomgång för Grupp 1: 3.2"]') as HTMLInputElement;
    expect(fritt.tagName).toBe('INPUT');
    await skriv(fritt, 'Binogi: Cirkelns area');
    expect(hamtaGruppLektion(lasStruktur(), gid(s2), 'ma', nyckel(s2, 1))).toMatchObject({ film: 'Binogi: Cirkelns area' });
    expect((q('[aria-label^="Film i stället för genomgång för Grupp 1: 3.2"]') as HTMLSelectElement).value).toBe('Binogi: Cirkelns area');
    await valj(q('[aria-label^="Film i stället för genomgång för Grupp 1: 3.1"]'), '');
    expect(hamtaGruppLektion(lasStruktur(), gid(s2), 'ma', nyckel(s2, 0))).toEqual({ gruppId: gid(s2), amneId: 'ma', nyckel: nyckel(s2, 0), material: 'Stenciler, linjal' });
  });
});

describe('Del 313 · individuella planeringar', () => {
  const rita = (s: Struktur, kor: (fn: () => Struktur, m: string) => void) => <PlaneringsGrupper s={s} amneId="ma" idag={IDAG} kor={kor} bok={MA} meddela={(m) => medd.push(m)} />;

  it('välj elev, skriv eget arbete och material — utan egen plan står vad eleven följer', async () => {
    medKor(rita, bygg());
    const sektion = q('[aria-label="Individuella planeringar"]');
    expect(sektion.textContent).toContain(ANPASSAD_NOTIS);
    await valj(q('[aria-label="Elev för individuell planering"]'), 'e2');
    const rader = [...div.querySelectorAll('[aria-label="Lektioner för Omar Ali"] tbody tr')];
    expect(rader).toHaveLength(3);
    expect(rader[0].textContent).toContain('följer Grupp 1 · anpassad nivå');
    await skriv(q('[aria-label^="Eget arbete för Omar Ali: 3.1"]'), 'Eget häfte s. 4–6');
    await skriv(q('[aria-label^="Eget material för Omar Ali: 3.1"]'), 'Häftet');
    const s1 = lasStruktur();
    expect(hamtaElevLektion(s1, 'e2', 'ma', nyckel(s1, 0))).toMatchObject({ arbete: 'Eget häfte s. 4–6', material: 'Häftet' });
    expect(q('[aria-label="Elever med egen plan"]').textContent).toBe('Egen plan i Matematik: Omar Ali');
    expect((q('[aria-label="Elev för individuell planering"]') as HTMLSelectElement).selectedOptions[0].textContent).toBe('★ Omar Ali');
    // En elev utan grupp följer klassen
    await valj(q('[aria-label="Elev för individuell planering"]'), 'e1');
    expect(div.querySelector('[aria-label="Lektioner för Anna Berg"] tbody tr')!.textContent).toContain('följer klassen · anpassad nivå');
  });

  it('elevens planering laddas ner som Word, med notisen på lektioner utan egen plan', async () => {
    const s0 = bygg();
    medKor(rita, sattElevLektion(s0, { elevId: 'e1', amneId: 'ma', nyckel: nyckel(s0, 0), arbete: 'Fördjupning s. 90', material: 'Passare' }));
    await valj(q('[aria-label="Elev för individuell planering"]'), 'e1');
    await tryck(q('[aria-label="Planering för Anna Berg som Word"]'));
    expect(nedladdat).toHaveLength(1);
    expect(nedladdat[0]).toMatchObject({ grupp: 'Anna Berg', kapitelNr: 3 });
    expect(nedladdat[0].lektioner.map((l) => l.notis)).toEqual([null, ANPASSAD_NOTIS, ANPASSAD_NOTIS]);
    expect(medd.at(-1)).toBe('Planeringen för Anna Berg (kapitel 3) är nedladdad som Word.');
    const xml = await (await JSZip.loadAsync(await Packer.toBuffer(gruppDokument(elevensPlanering(lasStruktur(), 'e1', 'ma', 3, IDAG)!)))).file('word/document.xml')!.async('string');
    const text = xml.replace(/<[^>]+>/g, ' ');
    expect(text).toContain('Planering · Anna Berg');
    expect(text).toContain(ANPASSAD_NOTIS);
    expect(text).toContain('Fördjupning s. 90');
    expect(text).toMatch(/Material:\s+Passare/);
  });

  it('gruppens Word-dokument visar filmen i stället för genomgången och materialet', async () => {
    const s0 = bygg();
    const s = sattGruppLektion(s0, { gruppId: gid(s0), amneId: 'ma', nyckel: nyckel(s0, 0), film: 'Genomgångsfilm', material: 'Stenciler' });
    const { gruppensPlanering } = await import('@planner/kernel');
    const xml = await (await JSZip.loadAsync(await Packer.toBuffer(gruppDokument(gruppensPlanering(s, gid(s), 'ma', 3, IDAG)!)))).file('word/document.xml')!.async('string');
    const text = xml.replace(/<[^>]+>/g, ' ');
    expect(text).toMatch(/Film i stället för genomgång:\s+Genomgångsfilm/);
    expect(text).toMatch(/Material:\s+Stenciler/);
  });
});

describe('Del 313 · lektionen expanderas till grupperna och till egna planer', () => {
  const rita = (s: Struktur, kor: (fn: () => Struktur, m: string) => void) => {
    const amne = s.amnen.find((a) => a.id === 'ma')!;
    const rad = amnesPlanFor(s, 'ma', IDAG, false)!.a[0];
    const klassens = lektionensBam(s, 'Matematik', rad.datum, rad.lektion.typ, undefined, { bokId: 'ma', kapitel: 3, avsnitt: rad.lektion.avsnitt });
    return <GrupperPaLektion s={s} amne={amne} bok={MA} rad={rad} index={0} klassens={klassens} kor={kor} />;
  };

  it('stängd från början med antalet grupper, och valet minns', async () => {
    medKor(rita, bygg());
    const vaxla = q('.ls-grupper-vaxla');
    expect(vaxla.getAttribute('aria-expanded')).toBe('false');
    expect(vaxla.textContent).toContain('Grupper och egna planer · 1 grupp');
    expect(div.querySelector('[aria-label="Grupp 1 på lektionen"]')).toBeNull();
    await tryck(vaxla);
    expect(q('.ls-grupper-vaxla').getAttribute('aria-expanded')).toBe('true');
    expect(q('[aria-label="Grupp 1 på lektionen"]').textContent).toContain('Grön');
    expect(localStorage.getItem('cp.lektion.grupper')).toBe('1');
  });

  it('gruppens arbete, material och film ändras på lektionen', async () => {
    localStorage.setItem('cp.lektion.grupper', '1');
    medKor(rita, bygg());
    await skriv(q('[aria-label="Arbete för Grupp 1 på lektionen"]'), 'Stencil A');
    await skriv(q('[aria-label="Material för Grupp 1 på lektionen"]'), 'Stenciler');
    await valj(q('[aria-label="Film i stället för genomgång för Grupp 1 på lektionen"]'), 'Genomgångsfilm');
    const s = lasStruktur();
    expect(hamtaGruppLektion(s, gid(s), 'ma', nyckel(s, 0))).toMatchObject({ arbete: 'Stencil A', material: 'Stenciler', film: 'Genomgångsfilm' });
    const grupp = q('[aria-label="Grupp 1 på lektionen"]').textContent!;
    expect(grupp).toContain('Arbete: Stencil A');
    expect(grupp).toContain('Film i stället för genomgång: 🎬 Genomgångsfilm');
    expect(grupp).toContain('Material: Stenciler');
    expect(grupp).toMatch(/BAM: film i stället för genomgång: .*Film/);
  });

  it('en elev får egen plan på lektionen', async () => {
    localStorage.setItem('cp.lektion.grupper', '1');
    medKor(rita, bygg());
    await valj(q('[aria-label="Lägg till egen plan för en elev på lektionen"]'), 'e1');
    await skriv(q('[aria-label="Eget arbete för Anna Berg på lektionen"]'), 'Fördjupning s. 90');
    const s = lasStruktur();
    expect(hamtaElevLektion(s, 'e1', 'ma', nyckel(s, 0))).toMatchObject({ arbete: 'Fördjupning s. 90' });
    expect(q('.ls-grupper-vaxla').textContent).toContain('1 grupp · 1 elev med egen plan');
    expect(q('[aria-label="Anna Berg på lektionen"]').textContent).toContain('egen plan');
  });
});

/** Måndag: gruppens film och material, studio och anpassning. Onsdag: egen plan och anpassning. */
function medAllt(): Struktur {
  const s0 = bygg();
  let s = sattGruppLektion(s0, { gruppId: gid(s0), amneId: 'ma', nyckel: nyckel(s0, 0), material: 'Stenciler', film: 'Genomgångsfilm' });
  s = sattElevLektion(s, { elevId: 'e1', amneId: 'ma', nyckel: nyckel(s0, 1), arbete: 'Fördjupning s. 90', material: 'Passare' });
  s = sparaStudioStod(s, { amneId: 'ma', elevIds: ['e3'], dag: 1, start: '10:50', fran: '11:00', till: '11:30' }).s;
  return laggTillAnpassning(s, { elevId: 'e4', amneId: 'ma', text: 'Sitter längst fram', datum: '2026-11-30' }).s;
}

describe('Del 313 · veckans förberedelser på datorns Översikt', () => {
  it('måndag–fredag med grupp, egen plan, studio och anpassning — och kryss som minns', async () => {
    act(() => rot!.render(<Forberedelser s={medAllt()} skolarId="la" klassIds={[]} idag={IDAG} />));
    expect(q('.v3-forbered .v3-kort-huvud').textContent).toContain('vecka 49');
    // Del 317: matematikens två lektioner har också en startuppgift att skriva ut — 5 + 2 punkter
    expect(q('.v3-forbered .v3-kort-huvud').textContent).toContain('7 av 7 kvar att ordna');
    const dagar = [...div.querySelectorAll('.v3-forbered-dag')];
    expect(dagar.map((d) => d.getAttribute('aria-label')!.split(' ')[0])).toEqual(['Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag']);
    expect(dagar[0].className).toContain('idag');
    const man = [...dagar[0].querySelectorAll('li')].map((li) => li.textContent!.trim());
    expect(man.slice(1)).toEqual([
      'Grupp Grupp 1 · Film i stället för genomgång: Genomgångsfilm · Material: Stenciler',
      'Studio Pia Provlund · Studio 11:00–11:30',
      'Anpassning Ted Testsson · Sitter längst fram',
    ]);
    expect(man[0]).toMatch(/^Skriv ut Startuppgift Kap 3 - Start Lektion 1: /);
    expect([...dagar[2].querySelectorAll('li')].map((li) => li.textContent!.trim())[1]).toBe('Egen plan Anna Berg · Material: Passare · Arbete: Fördjupning s. 90');
    expect(dagar[1].textContent).toContain('Inga lektioner.');
    await tryck(dagar[0].querySelector('input[type="checkbox"]'));
    expect(q('.v3-forbered .v3-kort-huvud').textContent).toContain('6 av 7 kvar att ordna');
    expect(div.querySelector('.v3-forbered-dag li.klar')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem('cp.forberett')!)).toHaveLength(1);
  });

  it('bläddrar mellan veckorna och visar bara lektioner med förberedelser om man vill', async () => {
    act(() => rot!.render(<Forberedelser s={medAllt()} skolarId="la" klassIds={[]} idag={IDAG} />));
    await tryck(q('[aria-label="Nästa vecka"]'));
    expect(q('.v3-forbered .v3-kort-huvud').textContent).toContain('vecka 50');
    // Nästa veckas måndag: studion och anpassningen gäller varje vecka, gruppens film och material bara den lektionen
    expect([...[...div.querySelectorAll('.v3-forbered-dag')][0].querySelectorAll('li')].map((li) => li.textContent!.trim().split(' ')[0])).toEqual(['Studio', 'Anpassning']);
    await tryck(knapp('Den här veckan'));
    expect(q('.v3-forbered .v3-kort-huvud').textContent).toContain('vecka 49');
    expect(knapp('Den här veckan').disabled).toBe(true);
    // En annan klass i filtret: inga lektioner
    act(() => rot!.render(<Forberedelser s={medAllt()} skolarId="la" klassIds={['finns-inte']} idag={IDAG} />));
    expect(q('.v3-forbered .v3-kort-huvud').textContent).toContain('inget särskilt att ordna');
  });
});

describe('Del 313 · Förbered i mobilens Översikt', () => {
  it('visar veckans punkter med initialer i stället för namn, och kryssen sparas i telefonen', async () => {
    act(() => rot!.render(<Forbered s={medAllt()} skolarId="la" idag={IDAG} visaNamn />));
    const vaxla = q('.mb-risk-vaxla');
    expect(vaxla.textContent).toContain('Förbered · vecka 49');
    expect(vaxla.textContent).toContain('7 av 7 kvar');                       // Del 317: två startuppgifter att skriva ut
    expect(div.querySelector('.mb-forbered-dag')).toBeNull();
    await tryck(vaxla);
    const text = q('.mb-forbered').textContent!;
    for (const namn of ['Anna', 'Omar', 'Pia', 'Ted', 'Berg', 'Testsson']) expect(text).not.toContain(namn);
    expect(text).toContain('Grupp 1');
    expect(text).toContain('Film i stället för genomgång: Genomgångsfilm · Material: Stenciler');
    expect(text).toContain('Studio 11:00–11:30');
    expect([...div.querySelectorAll('.mb-forbered-dag')].map((d) => d.getAttribute('aria-label')!.split(' ')[0])).toEqual(['Måndag', 'Onsdag']);
    expect(div.querySelectorAll('.mb-forbered-ini i').length).toBeGreaterThan(0);
    await tryck(div.querySelector('.mb-forbered input[type="checkbox"]'));
    expect(q('.mb-risk-vaxla').textContent).toContain('6 av 7 kvar');
    expect(JSON.parse(localStorage.getItem('cp.mobil.forberett')!)).toHaveLength(1);
  });

  it('med dolda initialer står bara antalet elever, och utan något att ordna visas ingenting', async () => {
    act(() => rot!.render(<Forbered s={medAllt()} skolarId="la" idag={IDAG} visaNamn={false} />));
    await tryck(q('.mb-risk-vaxla'));
    expect(div.querySelector('.mb-forbered-ini')).toBeNull();
    expect(q('.mb-forbered').textContent).toContain('1 elev');
    // Del 317: utan något eget att ordna står bara startuppgifterna att skriva ut kvar
    act(() => rot!.render(<Forbered s={bygg()} skolarId="la" idag={IDAG} visaNamn />));   // listan är fortfarande utfälld
    expect([...div.querySelectorAll('.mb-forbered-typ')].map((x) => x.textContent)).toEqual(['Skriv ut', 'Skriv ut']);
  });
});
