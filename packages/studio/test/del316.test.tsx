// @vitest-environment jsdom
/**
 * Del 316 · Startuppgifterna i datarepot: listan, uppladdningen och kortet på lektionssidan med versionerna,
 * antalet ex att skriva ut och lärarens val av startuppgift.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  amnesPlanFor, bamMallarFor, bokFromImport, laggInBamForslag, mallensTyp, sattBamVal, importeraResultat, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, lektionIKapitel, lektionensStartuppgift, registreraPlanering,
  resetIdRaknare, sattStartuppgift, skapaRiskzonGrupp, sparaBok, tomStruktur, type Struktur,
} from '@planner/kernel';
import { sparaGitHubConfig } from '../src/github';
import { hamtaStartuppgiftsLista, laddaUppStartuppgifter, nollstallMaterial, startuppgiftLank, uppladdadText } from '../src/materialarkiv';
import { StartuppgiftPaLektion } from '../src/Startuppgift';
import { Lektionskort } from '../src/Lektionskort';
import { sparaStruktur } from '../src/store';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'liber-matematik-y', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '2': { name: 'Samband', col: '#2f5aa8' } } },
  lektioner: { '2': [
    { id: 1, type: 'regular', avsnitt: '2.1 Andelar', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
    { id: 2, type: 'regular', avsnitt: '2.2 Procent', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
  ] },
}));
const IDAG = '2026-11-30';
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'MaNO' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  for (const [id, namn] of [['e1', 'Anna Berg'], ['e2', 'Omar Ali'], ['e3', 'Pia Provlund']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'liber-matematik-y', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'maB', bokId: 'liber-matematik-y', skapad: '2026-11-01' });
  const imp = (kalla: 'socrative-laxforhor' | 'socrative-exit', prov: string, datum: string, p: number[]) => {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla, prov, datum, rader: [
      { namn: 'Anna Berg', poang: p[0], maxPoang: 10 }, { namn: 'Omar Ali', poang: p[1], maxPoang: 10 }, { namn: 'Pia Provlund', poang: p[2], maxPoang: 10 }] }).s;
  };
  imp('socrative-exit', 'E1', '2026-12-02', [6, 3, 9]);
  imp('socrative-laxforhor', 'L1', '2026-12-07', [7, 4, 10]);
  imp('socrative-exit', 'E2', '2026-12-07', [8, 4, 10]);
  imp('socrative-laxforhor', 'L2', '2026-12-09', [9, 5, 10]);
  imp('socrative-exit', 'E3', '2026-12-09', [10, 2, 10]);
  return skapaRiskzonGrupp(s, 'b').s;
}
const TRAD = [
  'material/startuppgifter/liber-matematik-y/kap2/Kap 2 - Start Lektion 2 - grön.pdf',
  'material/startuppgifter/liber-matematik-y/kap2/Kap 2 - Start Lektion 2 - grön facit.pdf',
  'material/startuppgifter/liber-matematik-y/kap2/Kap 2 - Start Lektion 2 - blå.docx',
  'material/startuppgifter/liber-matematik-y/kap2/Kap 2 - Start Lektion 4 - blå.pdf',
  'resultat/ak8/8B/x.xlsx',
];

let anrop: Array<{ url: string; metod: string; body?: string }> = [];
function natet(): void {
  anrop = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    anrop.push({ url, metod: init?.method ?? 'GET', ...(typeof init?.body === 'string' ? { body: init.body } : {}) });
    if (url.includes('/git/trees/')) return new Response(JSON.stringify({ tree: TRAD.map((path) => ({ path, type: 'blob' })) }), { status: 200 });
    if (init?.method === 'PUT') return new Response('{}', { status: 201 });
    return new Response('{}', { status: 404 });
  }));
}

let rot: ReturnType<typeof createRoot> | null = null;
let div: HTMLElement;
beforeEach(() => { localStorage.clear(); nollstallMaterial(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div); });
afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Del 316 · startuppgifterna i datarepot', () => {
  it('listan läser bara startuppgifterna, och sparas i webbläsaren', async () => {
    sparaGitHubConfig({ owner: 'o', repo: 'classroom-planner-data', branch: 'main', path: 'studio/struktur.json', token: 't' });
    natet();
    const filer = await hamtaStartuppgiftsLista();
    expect(filer.map((f) => `${f.lektion}:${f.niva}:${f.facit}`)).toEqual(['2:gron:false', '2:gron:true', '2:bla:false', '4:bla:false']);
    expect(JSON.parse(localStorage.getItem('cp.material.startuppgifter')!)).toHaveLength(4);
    expect(startuppgiftLank(filer[0])).toBe('https://github.com/o/classroom-planner-data/blob/main/material/startuppgifter/liber-matematik-y/kap2/Kap%202%20-%20Start%20Lektion%202%20-%20gr%C3%B6n.pdf');
  });

  it('uppladdningen lägger filen i kapitlets mapp — ett namn som inte är en startuppgift laddas inte upp', async () => {
    sparaGitHubConfig({ owner: 'o', repo: 'classroom-planner-data', branch: 'main', path: 'studio/struktur.json', token: 't' });
    natet();
    const u = await laddaUppStartuppgifter([new File(['%PDF'], 'Kap 2 - Start Lektion 1 - röd.pdf'), new File(['x'], 'Provlapp.pdf')], 'liber-matematik-y');
    expect(u.map((x) => x.fel)).toEqual([null, 'namnet ska börja ”Kap N - Start Lektion nr”']);
    const put = anrop.find((a) => a.metod === 'PUT')!;
    expect(decodeURIComponent(put.url)).toContain('/contents/material/startuppgifter/liber-matematik-y/kap2/Kap 2 - Start Lektion 1 - röd.pdf');
    expect(JSON.parse(put.body!).message).toMatch(/^Startuppgift: material\/startuppgifter\//);
    expect(uppladdadText(u)).toContain('☁ 1 startuppgift sparade i datarepot (material/startuppgifter/liber-matematik-y/kap2/)');
    expect(uppladdadText(u)).toContain('✗ Provlapp.pdf');
  });

  it('utan GitHub-konfiguration går inget att ladda upp', async () => {
    await expect(laddaUppStartuppgifter([new File(['x'], 'Kap 2 - Start Lektion 1.pdf')], 'liber-matematik-y')).rejects.toThrow('Datarepo');
  });
});

describe('Del 316 · startuppgiften på lektionssidan', () => {
  function montera(start: Struktur, index: number): { s: () => Struktur; medd: string[] } {
    let s = start; const medd: string[] = [];
    sparaStruktur(s);
    const kor = (fn: () => Struktur, m: string) => { s = fn(); sparaStruktur(s); medd.push(m); rendera(); };
    const rendera = () => act(() => rot!.render(<StartuppgiftPaLektion s={s} amneId="maB" index={index} idag={IDAG} kor={kor} meddela={(m) => medd.push(m)} />));
    rendera();
    return { s: () => s, medd };
  }
  const rader = () => [...div.querySelectorAll('[aria-label="Startuppgiftens versioner"] tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent?.trim()).join(' | '));

  it('visar versionerna, vem som får dem och hur många ex som ska skrivas ut', async () => {
    sparaGitHubConfig({ owner: 'o', repo: 'classroom-planner-data', branch: 'main', path: 'studio/struktur.json', token: 't' });
    natet();
    montera(bygg(), 1);
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(div.querySelector('.ls-sek-rubrik')!.textContent).toContain('Kap 2 - Start Lektion 2');
    expect(div.querySelector('[aria-label="Skriv ut före lektionen"]')!.textContent).toBe('Skriv ut före lektionen: 🟢 Grön 1 ex · 🔵 Blå 2 ex');
    expect(rader()).toEqual([
      '🟢 Grön | stödgruppen och Riskzon | 1 | 📄 Öppna⬇ | 📄 Öppna⬇',
      '🔵 Blå | klassen | 2 | ⬇ | —',                               // Word-filen kan bara laddas ner
      '🔴 Röd | högre nivå | 0 | saknas i datarepot | —',
    ]);
  });

  it('läraren väljer en annan startuppgift ur kapitlets filer, eller ingen', async () => {
    sparaGitHubConfig({ owner: 'o', repo: 'classroom-planner-data', branch: 'main', path: 'studio/struktur.json', token: 't' });
    natet();
    const m = montera(bygg(), 1);
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    const sel = div.querySelector('[aria-label="Lektionens startuppgift"]') as HTMLSelectElement;
    expect([...sel.options].map((o) => o.textContent)).toEqual(['Kap 2 - Start Lektion 2 (planeringen)', 'Kap 2 - Start Lektion 4', 'Ingen startuppgift']);
    await act(async () => { sel.value = 'Kap 2 - Start Lektion 4'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(lektionensStartuppgift(m.s(), 'maB', 1, IDAG)).toMatchObject({ namn: 'Kap 2 - Start Lektion 4', kalla: 'larare' });
    expect(m.medd.at(-1)).toBe('Lektionen har startuppgiften Kap 2 - Start Lektion 4.');
    expect(rader()[1]).toBe('🔵 Blå | klassen | 2 | 📄 Öppna⬇ | —');
  });

  it('utan konfiguration står det hur startuppgifterna kommer fram', () => {
    montera(bygg(), 0);
    expect(div.textContent).toContain('Fyll i ☁ Datarepo (GitHub)');
    expect(rader()[0]).toContain('saknas i datarepot');
  });
});

describe('Del 316 · startuppgiften i lektionskortets tidslinje (Del 314)', () => {
  it('färgerna öppnar versionerna ur datarepot, och lärarens val går före lektionsnumret', async () => {
    sparaGitHubConfig({ owner: 'o', repo: 'classroom-planner-data', branch: 'main', path: 'studio/struktur.json', token: 't' });
    natet();
    await hamtaStartuppgiftsLista();
    // Matematikens BAM-mall för teorilektioner börjar med startuppgiften
    let s0 = laggInBamForslag(bygg(), 'matematik');
    s0 = sattBamVal(s0, { grupp: 'matematik', fran: '2026-11-01', mallId: bamMallarFor(s0, 'matematik').find((m) => mallensTyp(m) === 'teori')!.id });
    sparaStruktur(s0);
    const plan = amnesPlanFor(s0, 'maB', IDAG, false)!.a;
    const rita = (s: Struktur) => act(() => rot!.render(
      <Lektionskort rad={plan[1]} bok={MA} amnesNamn="Matematik" klassNamn="8B" rum="Matte8BB" nr={2} onStang={() => {}}
        lektionIKapitel={lektionIKapitel(plan, 1)} s={s} amneId="maB" lektionsIndex={1} />));
    const start = () => div.querySelector('section[aria-label="Startuppgift"]')!;
    const piller = () => [...start().querySelectorAll('.lk-pille')].map((p) => `${p.tagName}:${p.textContent}`);
    rita(s0);
    expect(start().textContent).toContain('Kap 2 - Start Lektion 2');
    expect(piller()).toEqual(['BUTTON:Grön 📄', 'BUTTON:Blå ⬇', 'SPAN:Röd']);   // röd finns inte i datarepot
    // Grön öppnas ur datarepot i en ny flik; går hämtningen fel stängs fliken och felet står på kortet
    const flik = { location: { href: '' }, close: vi.fn() };
    const open = vi.spyOn(window, 'open').mockReturnValue(flik as unknown as Window);
    anrop = [];
    await act(async () => { (start().querySelector('[aria-label="Öppna startuppgiften Grön"]') as HTMLButtonElement).click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(open).toHaveBeenCalledTimes(1);
    expect(decodeURIComponent(anrop[0].url)).toContain('/contents/material/startuppgifter/liber-matematik-y/kap2/Kap 2 - Start Lektion 2 - grön.pdf');
    expect(flik.close).toHaveBeenCalled();
    expect(start().querySelector('[role="alert"]')!.textContent).toContain('✗ Kap 2 - Start Lektion 2 - grön.pdf: GitHub 404');
    // Läraren har valt Lektion 4 på lektionssidan
    rita(sattStartuppgift(s0, 'maB', plan[1].nyckel!, 'Kap 2 - Start Lektion 4'));
    expect(start().textContent).toContain('Kap 2 - Start Lektion 4');
    expect(piller()).toEqual(['SPAN:Grön', 'BUTTON:Blå 📄', 'SPAN:Röd']);
  });
});
