/**
 * Del 307 · Hur många rader källkod appen har — räknas när appen byggs (vite.config.ts) och visas längst ned i
 * mobilens Översikt och på sidan Datarepo.
 *
 * Webbappen: det som körs — studio och kernel (src, .ts/.tsx/.css) och studios index.html.
 * Tester: studios och kernels testfiler, räknade för sig.
 * Android-appen: Java, XML (manifest och resurser) och Gradle-filerna under android/.
 * Varje rad räknas, också tomma rader och kommentarer — samma tal som `wc -l` ger.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { extname, join } from 'path';

export interface Kallkoddel { filer: number; rader: number }
export interface Kallkod { webb: Kallkoddel; tester: Kallkoddel; android: Kallkoddel }

const HOPPA_OVER = new Set(['node_modules', 'dist', 'build', '.gradle', '.git']);

/** Antalet rader i en text, som `wc -l`: en sista rad utan radbrytning räknas också. */
export function raderI(text: string): number {
  if (text === '') return 0;
  const n = text.split('\n').length;
  return text.endsWith('\n') ? n - 1 : n;
}

function filerUnder(mapp: string, andelser: ReadonlySet<string>): string[] {
  let poster: string[];
  try { poster = readdirSync(mapp); } catch { return []; }
  const ut: string[] = [];
  for (const namn of poster) {
    if (HOPPA_OVER.has(namn)) continue;
    const sokvag = join(mapp, namn);
    let st;
    try { st = statSync(sokvag); } catch { continue; }
    if (st.isDirectory()) ut.push(...filerUnder(sokvag, andelser));
    else if (andelser.has(extname(namn))) ut.push(sokvag);
  }
  return ut;
}

function rakna(filer: readonly string[]): Kallkoddel {
  let rader = 0;
  for (const f of filer) { try { rader += raderI(readFileSync(f, 'utf-8')); } catch { /* filen gick inte att läsa */ } }
  return { filer: filer.length, rader };
}

/** Räknar raderna från repots rot (mappen med packages/ och android/). */
export function raknaKallkod(rot: string): Kallkod {
  const kod = new Set(['.ts', '.tsx', '.css']);
  const webb = [
    ...filerUnder(join(rot, 'packages/studio/src'), kod),
    ...filerUnder(join(rot, 'packages/kernel/src'), kod),
    ...[join(rot, 'packages/studio/index.html')].filter((f) => { try { return statSync(f).isFile(); } catch { return false; } }),
  ];
  const tester = [...filerUnder(join(rot, 'packages/studio/test'), new Set(['.ts', '.tsx'])), ...filerUnder(join(rot, 'packages/kernel/test'), new Set(['.ts', '.tsx']))];
  const android = filerUnder(join(rot, 'android'), new Set(['.java', '.xml', '.gradle']));
  return { webb: rakna(webb), tester: rakna(tester), android: rakna(android) };
}
