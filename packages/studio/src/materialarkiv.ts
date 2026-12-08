/**
 * Del 316 · Startuppgifterna i datarepot (`material/startuppgifter/<bok-id>/kap<N>/`): listan över filerna, uppladdning
 * och att öppna eller ladda ner en fil. Här bor nätverkslagret — kärnan läser bara filnamnen (`lasStartuppgiftFil`).
 *
 * Listan sparas också i webbläsaren, så att lektionerna visar vilka filer som finns redan innan datarepot har
 * svarat (och i mobilen utan nät). Innehållet hämtas först när en fil öppnas.
 */
import { useEffect, useState } from 'react';
import { STARTUPPGIFT_MAPP, lasStartuppgiftFil, startuppgiftSokvag, type StartuppgiftFil } from '@planner/kernel';
import { githubLank, hamtaBinarFilFranGitHub, konfigKomplett, lasGitHubConfig, listaFilerIGitHub, sparaBinarFilTillGitHub } from './github.js';
import { lasInstallning, sparaInstallning } from './store.js';

const LISTA = 'cp.material.startuppgifter';
/** Så ofta listan hämtas om av sig själv (ms). Knappen ⟳ hämtar direkt. */
const MAX_ALDER = 10 * 60_000;

interface Lage { filer: StartuppgiftFil[]; hamtad: number; laddar: boolean; fel: string | null }
let lage: Lage = { filer: lasSparad(), hamtad: 0, laddar: false, fel: null };
const lyssnare = new Set<() => void>();
const andra = (ny: Partial<Lage>) => { lage = { ...lage, ...ny }; for (const cb of lyssnare) cb(); };

function lasSparad(): StartuppgiftFil[] {
  const v = lasInstallning<unknown>(LISTA, []);
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map(lasStartuppgiftFil).filter((x): x is StartuppgiftFil => x !== null) : [];
}
function sparaLista(filer: StartuppgiftFil[]): void { sparaInstallning(LISTA, filer.map((f) => f.sokvag)); }

/** Kan datarepot nås — finns en ifylld GitHub-konfiguration? */
export function materialKonfig(): boolean { return konfigKomplett(lasGitHubConfig()); }

/** Hämtar listan över startuppgifter ur datarepot. */
export async function hamtaStartuppgiftsLista(): Promise<StartuppgiftFil[]> {
  const cfg = lasGitHubConfig();
  if (!konfigKomplett(cfg)) throw new Error('Fyll i ☁ Datarepo (GitHub) först — startuppgifterna ligger i datarepot.');
  andra({ laddar: true, fel: null });
  try {
    const sokvagar = await listaFilerIGitHub(cfg, new RegExp(`^${STARTUPPGIFT_MAPP}/`));
    const filer = sokvagar.map(lasStartuppgiftFil).filter((x): x is StartuppgiftFil => x !== null);
    sparaLista(filer);
    andra({ filer, hamtad: Date.now(), laddar: false });
    return filer;
  } catch (e) {
    andra({ laddar: false, fel: e instanceof Error ? e.message : String(e), hamtad: Date.now() });
    throw e;
  }
}

/** Listan över startuppgifter i datarepot, hämtad när den behövs (högst var tionde minut av sig själv). */
export function useStartuppgiftsFiler(): Lage & { uppdatera: () => void; konfig: boolean } {
  const [, rita] = useState(0);
  useEffect(() => {
    const cb = () => rita((n) => n + 1);
    lyssnare.add(cb);
    if (materialKonfig() && !lage.laddar && Date.now() - lage.hamtad > MAX_ALDER) void hamtaStartuppgiftsLista().catch(() => { /* felet står i läget */ });
    return () => { lyssnare.delete(cb); };
  }, []);
  return { ...lage, konfig: materialKonfig(), uppdatera: () => { void hamtaStartuppgiftsLista().catch(() => { /* felet står i läget */ }); } };
}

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
  const nya = ut.filter((x) => x.fel === null && x.sokvag !== null).map((x) => lasStartuppgiftFil(x.sokvag!)).filter((x): x is StartuppgiftFil => x !== null);
  if (nya.length > 0) {
    const filerna = [...lage.filer.filter((f) => !nya.some((n) => n.sokvag === f.sokvag)), ...nya];
    sparaLista(filerna);
    andra({ filer: filerna });
  }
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
 * Öppnar (pdf i en ny flik) eller laddar ner en startuppgift. Fliken öppnas direkt vid klicket, innan filen har
 * hämtats — annars stoppar webbläsaren den som ett popupfönster. En Word-fil laddas alltid ner.
 */
export async function oppnaStartuppgift(fil: StartuppgiftFil, satt: 'oppna' | 'ladda'): Promise<void> {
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

/** Filens sida på github.com — fungerar också i Android-appen, där länken öppnas i webbläsaren. */
export function startuppgiftLank(fil: StartuppgiftFil): string { return githubLank(lasGitHubConfig(), fil.sokvag, 'blob'); }

/** För testerna: glöm listan i minnet. */
export function nollstallMaterial(): void { lage = { filer: lasSparad(), hamtad: 0, laddar: false, fel: null }; }
