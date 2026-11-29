/**
 * Del 267 · Urklipp för en kopierad lektion. Ligger kvar medan fliken är öppen, så att kopian kan klistras in
 * flera gånger (del 3, del 4 …) och i en annan klass. Innehållet är en ögonblicksbild av lektionen — ingenting
 * i planeringen ändras av att kopiera.
 */
import type { LektionsKopia } from '@planner/kernel';

const NYCKEL = 'cp.urklipp.lektion';

export interface Urklipp { kopia: LektionsKopia; /** Var kopian togs: ämnet och radens nyckel (för att markera raden). */ amneId: string; nyckel: string }

export function lasUrklipp(): Urklipp | null {
  try {
    const rå = sessionStorage.getItem(NYCKEL);
    if (rå === null) return null;
    const u = JSON.parse(rå) as Urklipp;
    return typeof u?.kopia?.rubrik === 'string' && typeof u.amneId === 'string' ? u : null;
  } catch { return null; }
}

export function sattUrklipp(u: Urklipp | null): void {
  try { if (u === null) sessionStorage.removeItem(NYCKEL); else sessionStorage.setItem(NYCKEL, JSON.stringify(u)); } catch { /* utan lagring finns urklippet bara i minnet */ }
}

/** Ctrl+C / Ctrl+V ska bara kopiera lektioner när läraren inte skriver eller har markerat text. */
export function tangentenGallerText(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null;
  if (el !== null && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return true;
  return (window.getSelection()?.toString() ?? '') !== '';
}
