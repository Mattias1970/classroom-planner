// @vitest-environment jsdom
/**
 * Del 278 · Gruppens egna dokument: knapparna för gruppens planering och provlapp under 👥 Grupper, och
 * Word-filerna — planeringen med gruppens arbete, klassens innehåll som extra och gruppens tider, provlappen med
 * fokus på E-nivån.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import JSZip from 'jszip';
import { Packer } from 'docx';
import {
  GRUPP_PROVLAPP_FOKUS, amnesPlanFor, bokFromImport, gruppensPlanering, klassensGrupper, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst,
  provlappForGrupp, registreraPlanering, resetIdRaknare, sattGruppLektion, sparaBok, sparaGrupp, tomStruktur, type GruppPlanering, type Provlapp, type Struktur,
} from '@planner/kernel';
import { PlaneringsGrupper } from '../src/PlaneringsGrupper';
import { gruppDokument, gruppFilnamn } from '../src/gruppWord';
import { provlappDokument, provlappFilnamn } from '../src/provlappWord';
import { sparaStruktur } from '../src/store';

const nedladdat: { planering: GruppPlanering[]; provlapp: Array<{ p: Provlapp; farg: string }> } = { planering: [], provlapp: [] };
vi.mock('../src/gruppWord.js', async (orig) => ({ ...(await orig<typeof import('../src/gruppWord')>()), laddaNerGruppPlanering: async (p: GruppPlanering) => { nedladdat.planering.push(p); } }));
vi.mock('../src/provlappWord.js', async (orig) => ({ ...(await orig<typeof import('../src/provlappWord')>()), laddaNerProvlapp: async (p: Provlapp, farg: string) => { nedladdat.provlapp.push({ p, farg }); } }));

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8', mal: ['beräkna omkrets och area', 'beräkna cirkelns area'] }, '4': { name: 'Algebra', col: '#a8452f' } } },
  lektioner: {
    '3': [
      { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '21–30', begrepp: 'omkrets, area' },
      { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12', två: '13–24', tre: '25–30', begrepp: 'radie, diameter' },
      { id: 3, type: 'exam', avsnitt: 'Prov kapitel 3', del: 1 },
    ],
    '4': [{ id: 4, type: 'regular', avsnitt: '4.1 Uttryck', del: 1, ett: '1–8', två: '9–16', tre: '17–22', begrepp: 'uttryck' }],
  },
}));
/** 8B matematik mån 10:50–12:00 och ons 08:25–09:15 från mån 30/11: 3.1 (30/11), 3.2 (2/12), prov (7/12), 4.1 (9/12). */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillElev(s, { id: 'e1', klassId: 'b', namn: 'Omar Ali', grupp: 'A' });
  s = laggTillAmne(s, { id: 'ma', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'ma', bokId: 'ma', skapad: '2026-11-01' });
  s = laggInBamForslag(s, 'matematik');
  s = sparaGrupp(s, { klassId: 'b', namn: 'Grupp 1', elevIds: ['e1'] }).s;
  return sattGruppLektion(s, { gruppId: klassensGrupper(s, 'b')[0].id, amneId: 'ma', nyckel: amnesPlanFor(s, 'ma', IDAG, false)!.a[1].nyckel!, arbete: 'Uppgift 1–6 med stödmall' });
}
const IDAG = '2026-12-01';
const gid = (s: Struktur) => klassensGrupper(s, 'b')[0].id;

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
beforeEach(() => { localStorage.clear(); nedladdat.planering = []; nedladdat.provlapp = []; document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div); });
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; });
const tryck = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const valj = async (el: Element | null, v: string) => { await act(async () => { (el as HTMLSelectElement).value = v; el!.dispatchEvent(new Event('change', { bubbles: true })); }); };
const knapp = (txt: string) => [...div.querySelectorAll('button')].find((b) => b.textContent?.includes(txt)) as HTMLButtonElement;
const q = (sel: string) => div.querySelector(sel) as HTMLElement;

const xmlUr = async (dok: Parameters<typeof Packer.toBuffer>[0]) => (await JSZip.loadAsync(await Packer.toBuffer(dok))).file('word/document.xml')!.async('string');
const rader = (xml: string) => xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').split('\n').map((r) => r.trim()).filter((r) => r !== '');

describe('Del 278 · gruppens dokument under 👥 Grupper', () => {
  it('två knappar med hjälptext: gruppens planering och gruppens provlapp för det valda kapitlet', async () => {
    const s = bygg(); const medd: string[] = [];
    sparaStruktur(s);
    act(() => rot!.render(<PlaneringsGrupper s={s} amneId="ma" idag={IDAG} kor={() => {}} bok={MA} meddela={(m) => medd.push(m)} />));
    await tryck(knapp('Lektioner, planering och provlapp'));
    const planering = q('[aria-label="Planering för Grupp 1 som Word"]'); const lapp = q('[aria-label="Provlapp för Grupp 1 som Word"]');
    expect([planering.textContent, lapp.textContent]).toEqual(['📄 Gruppens planering → Word', '📝 Gruppens provlapp → Word']);
    expect(planering.title).toContain('samma mål och begrepp som klassen');
    expect(lapp.title).toContain('fokus på E-nivån');

    await tryck(planering);
    expect(nedladdat.planering).toHaveLength(1);
    expect(nedladdat.planering[0]).toMatchObject({ grupp: 'Grupp 1', kapitelNr: 3, klass: '8B' });
    expect(nedladdat.planering[0].lektioner[1]).toMatchObject({ arbete: 'Uppgift 1–6 med stödmall', extra: 'ETT 1–12 · TVÅ 13–24 · TRE 25–30' });
    expect(medd.at(-1)).toBe('Planeringen för Grupp 1 (kapitel 3) är nedladdad som Word.');

    await tryck(lapp);
    expect(nedladdat.provlapp).toHaveLength(1);
    expect(nedladdat.provlapp[0]).toMatchObject({ farg: '#2f5aa8', p: { klass: '8B · Grupp 1', provNamn: 'Prov kapitel 3', notis: GRUPP_PROVLAPP_FOKUS } });
    expect(medd.at(-1)).toBe('Provlappen för Grupp 1 (kapitel 3, fokus E-nivå) är nedladdad som Word.');

    // Ett annat kapitel: dokumenten följer valet
    await valj(q('[aria-label="Kapitel för Grupp 1"]'), '4');
    await tryck(q('[aria-label="Planering för Grupp 1 som Word"]'));
    expect(nedladdat.planering[1]).toMatchObject({ kapitelNr: 4, kapitelNamn: 'Algebra' });
    await tryck(q('[aria-label="Provlapp för Grupp 1 som Word"]'));
    expect(nedladdat.provlapp[1]).toMatchObject({ farg: '#a8452f', p: { klass: '8B · Grupp 1', provDatum: null } });
  });
});

describe('Del 278 · gruppens dokument som Word', () => {
  it('planeringen: rubrik med gruppen, mål, begrepp och en rad per lektion med Arbete, Extra och Tider — inga elevnamn', async () => {
    const s = bygg();
    const p = gruppensPlanering(s, gid(s), 'ma', 3, IDAG)!;
    expect(gruppFilnamn(p)).toBe('Planering Matematik 8B Grupp 1 kap 3');
    const xml = await xmlUr(gruppDokument(p));
    const r = rader(xml);
    expect(r.slice(0, 2)).toEqual(['Planering · Grupp 1', 'Matematik 8B   ·   Kapitel 3 Geometri   ·   Matematik Y']);
    expect(r.slice(2, 7)).toEqual(['Det här får du lära dig', '•  beräkna omkrets och area', '•  beräkna cirkelns area', 'Begrepp du ska kunna', 'omkrets, area, radie, diameter']);
    const i = r.indexOf('ons 2/12');
    expect(r.slice(i, i + 5)).toEqual(['ons 2/12', '08:25–09:15', '3.2 Cirkelns area', 'Arbete: Uppgift 1–6 med stödmall', 'Extra: ETT 1–12 · TVÅ 13–24 · TRE 25–30']);
    expect(r[i + 5]).toMatch(/^Tider: 08:25–/);
    // Lektionen utan eget arbete: E-nivån som arbete, resten som extra
    const j = r.indexOf('mån 30/11');
    expect(r.slice(j + 2, j + 5)).toEqual(['3.1 Omkrets och area', 'Arbete: ETT 1–10', 'Extra: TVÅ 11–20 · TRE 21–30']);
    expect(xml).not.toContain('Omar');
  });

  it('provlappen: klassens provlapp med gruppens namn, fokustexten och C- och A-nivån märkt Extra', async () => {
    const s = bygg();
    const p = provlappForGrupp(s, gid(s), 'ma', 3, IDAG)!;
    expect(provlappFilnamn(p)).toBe('Provlapp Matematik 8B Grupp 1 kap 3');
    const xml = await xmlUr(provlappDokument(p, '#2f5aa8'));
    const text = rader(xml).join('\n');
    expect(text).toContain('8B · Grupp 1');
    expect(text).toContain('Börja med E-nivån');
    expect(text).toContain('Extra – TVÅ');
    expect(text).toContain('Extra – TRE');
    expect(text).not.toContain('Omar');
  });
});
