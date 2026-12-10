/**
 * Del 316 · Startuppgifterna i datarepot (`material/startuppgifter/<bok-id>/kap<N>/`) och Del 324 · facit
 * (`material/facit/<bok-id>/kap<N>/`): listan över filerna, uppladdning
 * och att öppna eller ladda ner en fil. Här bor nätverkslagret — kärnan läser bara filnamnen (`lasStartuppgiftFil`).
 *
 * Listan sparas också i webbläsaren, så att lektionerna visar vilka filer som finns redan innan datarepot har
 * svarat (och i mobilen utan nät). Innehållet hämtas först när en fil öppnas.
 */
import { useEffect, useState } from 'react';
import { FACIT_MAPP, STARTUPPGIFT_MAPP, facitSokvag, lasFacitFil, lasStartuppgiftFil, startuppgiftSokvag, type FacitFil, type FacitMal, type StartuppgiftFil } from '@planner/kernel';
import { githubLank, hamtaBinarFilFranGitHub, konfigKomplett, lasGitHubConfig, listaFilerIGitHub, sparaBinarFilTillGitHub } from './github.js';
import { lasInstallning, sparaInstallning } from './store.js';

/** Så ofta en lista hämtas om av sig själv (ms). Knappen ⟳ hämtar direkt. */
const MAX_ALDER = 10 * 60_000;

export interface MaterialLage<T> { filer: T[]; hamtad: number; laddar: boolean; fel: string | null }

/** Kan datarepot nås — finns en ifylld GitHub-konfiguration? */
export function materialKonfig(): boolean { return konfigKomplett(lasGitHubConfig()); }

/**
 * Del 324 · En lista över ett slags material i datarepot (startuppgifter, facit): hämtas ur repots filträd, sparas i
 * webbläsaren och delas mellan alla som visar den. `las` tolkar en sökväg (null = hör inte hit).
 */
export function skapaMaterialLista<T extends { sokvag: string }>(nyckel: string, mapp: string, vad: string, las: (sokvag: string) => T | null) {
  const lasSparad = (): T[] => {
    const v = lasInstallning<unknown>(nyckel, []);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map(las).filter((x): x is T => x !== null) : [];
  };
  const sparaLista = (filer: T[]): void => { sparaInstallning(nyckel, filer.map((f) => f.sokvag)); };
  let lage: MaterialLage<T> = { filer: lasSparad(), hamtad: 0, laddar: false, fel: null };
  const lyssnare = new Set<() => void>();
  const andra = (ny: Partial<MaterialLage<T>>) => { lage = { ...lage, ...ny }; for (const cb of lyssnare) cb(); };

  /** Hämtar listan ur datarepot. */
  async function hamta(): Promise<T[]> {
    const cfg = lasGitHubConfig();
    if (!konfigKomplett(cfg)) throw new Error(`Fyll i ☁ Datarepo (GitHub) först — ${vad} ligger i datarepot.`);
    andra({ laddar: true, fel: null });
    try {
      const sokvagar = await listaFilerIGitHub(cfg, new RegExp(`^${mapp}/`));
      const filer = sokvagar.map(las).filter((x): x is T => x !== null);
      sparaLista(filer);
      andra({ filer, hamtad: Date.now(), laddar: false });
      return filer;
    } catch (e) {
      andra({ laddar: false, fel: e instanceof Error ? e.message : String(e), hamtad: Date.now() });
      throw e;
    }
  }
  const tyst = () => { void hamta().catch(() => { /* felet står i läget */ }); };

  /** Listan, hämtad när den behövs (högst var tionde minut av sig själv). */
  function use(): MaterialLage<T> & { uppdatera: () => void; konfig: boolean } {
    const [, rita] = useState(0);
    useEffect(() => {
      const cb = () => rita((n) => n + 1);
      lyssnare.add(cb);
      if (materialKonfig() && !lage.laddar && Date.now() - lage.hamtad > MAX_ALDER) tyst();
      return () => { lyssnare.delete(cb); };
    }, []);
    return { ...lage, konfig: materialKonfig(), uppdatera: tyst };
  }

  /** Nya eller ersatta filer syns direkt, utan att listan hämtas om. */
  function laggTill(nya: readonly T[]): void {
    if (nya.length === 0) return;
    const filerna = [...lage.filer.filter((f) => !nya.some((n) => n.sokvag === f.sokvag)), ...nya];
    sparaLista(filerna);
    andra({ filer: filerna });
  }

  /** För testerna: glöm listan i minnet. */
  function nollstall(): void { lage = { filer: lasSparad(), hamtad: 0, laddar: false, fel: null }; }

  return { hamta, use, laggTill, nollstall };
}

const startuppgifter = skapaMaterialLista<StartuppgiftFil>('cp.material.startuppgifter', STARTUPPGIFT_MAPP, 'startuppgifterna', lasStartuppgiftFil);

/** Hämtar listan över startuppgifter ur datarepot. */
export const hamtaStartuppgiftsLista = startuppgifter.hamta;
/** Listan över startuppgifter i datarepot, hämtad när den behövs (högst var tionde minut av sig själv). */
export const useStartuppgiftsFiler = startuppgifter.use;

export interface Uppladdad { filnamn: string; sokvag: string | null; fel: string | null }

/**
 * Laddar upp startuppgifter till bokens mapp i datarepot. Filnamnet avgör kapitlet och lektionen
 * ('Kap 2 - Start Lektion 5 - grön.pdf'); en fil med samma namn ersätts (den gamla finns kvar i historiken).
 */
export async function laddaUppStartuppgifter(filer: readonly File[], bokId: string): Promise<Uppladdad[]> {
  const cfg = lasGitHubConfig();
  if (!konfigKomplett(cfg)) throw new Error('Fyll i ☁ Datarepo (GitHub) först — startuppgifterna sparas i datarepot.');
  const ut: Uppladdad[] = [];
  for (const f of filer) {
    const sokvag = startuppgiftSokvag(bokId, f.name);
    if (sokvag === null) { ut.push({ filnamn: f.name, sokvag: null, fel: 'namnet ska börja ”Kap N - Start Lektion nr”' }); continue; }
    try {
      await sparaBinarFilTillGitHub(cfg, sokvag, await f.arrayBuffer(), 'Startuppgift');
      ut.push({ filnamn: f.name, sokvag, fel: null });
    } catch (e) {
      ut.push({ filnamn: f.name, sokvag, fel: e instanceof Error ? e.message : String(e) });
    }
  }
  // Listan visar de nya filerna direkt
  startuppgifter.laggTill(ut.filter((x) => x.fel === null && x.sokvag !== null).map((x) => lasStartuppgiftFil(x.sokvag!)).filter((x): x is StartuppgiftFil => x !== null));
  return ut;
}

/** Kort text om uppladdningen, för statusraden. */
export function uppladdadText(u: readonly Uppladdad[]): string {
  const ok = u.filter((x) => x.fel === null);
  const fel = u.filter((x) => x.fel !== null);
  const mappar = [...new Set(ok.map((x) => x.sokvag!.split('/').slice(0, -1).join('/')))];
  return [
    ok.length > 0 ? `☁ ${ok.length} startuppgift${ok.length === 1 ? '' : 'er'} sparade i datarepot (${mappar.map((m) => `${m}/`).join(', ')}).` : '',
    fel.length > 0 ? `✗ ${fel.map((x) => `${x.filnamn}: ${x.fel}`).join(' · ')}` : '',
  ].filter((x) => x !== '').join(' ');
}

const MIME: Record<StartuppgiftFil['typ'], string> = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', annan: 'application/octet-stream' };

/**
 * Öppnar (pdf i en ny flik) eller laddar ner en fil ur datarepot. Fliken öppnas direkt vid klicket, innan filen har
 * hämtats — annars stoppar webbläsaren den som ett popupfönster. En Word-fil laddas alltid ner.
 */
export async function oppnaMaterialFil(fil: { sokvag: string; filnamn: string; typ: StartuppgiftFil['typ'] }, satt: 'oppna' | 'ladda'): Promise<void> {
  const oppna = satt === 'oppna' && fil.typ === 'pdf';
  const flik = oppna && typeof window.open === 'function' ? window.open('about:blank', '_blank') : null;
  try {
    const bytes = await hamtaBinarFilFranGitHub(lasGitHubConfig(), fil.sokvag);
    const url = URL.createObjectURL(new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], { type: MIME[fil.typ] }));
    if (flik !== null) { flik.location.href = url; return; }
    const a = document.createElement('a');
    a.href = url; a.download = fil.filnamn;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    flik?.close();
    throw e;
  }
}

/** Öppnar eller laddar ner en startuppgift. */
export const oppnaStartuppgift: (fil: StartuppgiftFil, satt: 'oppna' | 'ladda') => Promise<void> = oppnaMaterialFil;

/** Filens sida på github.com — fungerar också i Android-appen, där länken öppnas i webbläsaren. */
export function startuppgiftLank(fil: StartuppgiftFil): string { return githubLank(lasGitHubConfig(), fil.sokvag, 'blob'); }

// ── Del 324 · Facit ──────────────────────────────────────────

const facit = skapaMaterialLista<FacitFil>('cp.material.facit', FACIT_MAPP, 'facit', lasFacitFil);

/** Hämtar listan över facit ur datarepot. */
export const hamtaFacitLista = facit.hamta;
/** Listan över facit i datarepot. */
export const useFacitFiler = facit.use;

/**
 * Laddar upp ett facit (pdf) till bokens mapp i datarepot. Appen ger filen dess namn efter vad facit gäller
 * ('Kap 7 - Facit 7.5 Frågor.pdf'); ett facit för samma sak ersätts (det gamla finns kvar i historiken).
 */
export async function laddaUppFacit(fil: File, bokId: string, mal: FacitMal): Promise<FacitFil> {
  const cfg = lasGitHubConfig();
  if (!konfigKomplett(cfg)) throw new Error('Fyll i ☁ Datarepo (GitHub) först — facit sparas i datarepot.');
  if (!/\.pdf$/i.test(fil.name)) throw new Error(`${fil.name} är inte en pdf — facit laddas upp som pdf.`);
  const sokvag = facitSokvag(bokId, mal);
  await sparaBinarFilTillGitHub(cfg, sokvag, await fil.arrayBuffer(), 'Facit');
  const ny = lasFacitFil(sokvag)!;
  facit.laggTill([ny]);
  return ny;
}

/** Öppnar (ny flik) eller laddar ner ett facit. */
export function oppnaFacit(fil: FacitFil, satt: 'oppna' | 'ladda'): Promise<void> { return oppnaMaterialFil({ ...fil, typ: 'pdf' }, satt); }

/** För testerna: glöm listorna i minnet. */
export function nollstallMaterial(): void { startuppgifter.nollstall(); facit.nollstall(); }
