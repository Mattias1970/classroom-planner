/**
 * Del 267/268 · Urklipp för lektioner — delat av Lektionsplan och Kortrad. Kopiera (Ctrl+C), klipp ut (Ctrl+X) och
 * klistra in (Ctrl+V) en eller flera lektioner. Urklippet ligger kvar medan fliken är öppen, så att en kopia kan
 * klistras in flera gånger (del 3, del 4 …) och i en annan klass. Innehållet är en ögonblicksbild av lektionerna.
 */
import { useSyncExternalStore } from 'react';
import { klippUtLektioner, klistraInLektioner, kopieraLektion, type LektionsKopia, type Struktur } from '@planner/kernel';
import { dagOchDatum } from './flytt.js';
import { lasStruktur } from './store.js';

const NYCKEL = 'cp.urklipp.lektion';

export interface Urklipp {
  /** Lektionerna i urklippet, i planeringens ordning. */
  kopior: LektionsKopia[];
  /** Var de togs: ämnet och radernas nycklar (för att markera raderna). */
  amneId: string;
  nycklar: string[];
  /** true = urklippta (flyttas), false = kopierade. */
  klippt: boolean;
}

let minne: Urklipp | null | undefined;
const lyssnare = new Set<() => void>();

export function lasUrklipp(): Urklipp | null {
  if (minne !== undefined) return minne;
  try {
    const rå = sessionStorage.getItem(NYCKEL);
    const u = rå === null ? null : JSON.parse(rå) as Partial<Urklipp> & { kopia?: LektionsKopia; nyckel?: string };
    // Del 267 sparade en enda lektion (kopia/nyckel) — läs den som ett urklipp med en lektion
    if (u !== null && Array.isArray(u.kopior) && u.kopior.length > 0 && typeof u.amneId === 'string') minne = { kopior: u.kopior, amneId: u.amneId, nycklar: u.nycklar ?? [], klippt: u.klippt === true };
    else if (u !== null && typeof u.kopia?.rubrik === 'string' && typeof u.amneId === 'string') minne = { kopior: [u.kopia], amneId: u.amneId, nycklar: u.nyckel !== undefined ? [u.nyckel] : [], klippt: false };
    else minne = null;
  } catch { minne = null; }
  return minne;
}

export function sattUrklipp(u: Urklipp | null): void {
  minne = u;
  try { if (u === null) sessionStorage.removeItem(NYCKEL); else sessionStorage.setItem(NYCKEL, JSON.stringify(u)); } catch { /* utan lagring finns urklippet bara i minnet */ }
  for (const f of lyssnare) f();
}

/** Glömmer det inlästa urklippet (tester: efter sessionStorage.clear()). */
export function nollstallUrklipp(): void { minne = undefined; for (const f of lyssnare) f(); }

/** Urklippet som React-tillstånd: alla vyer som visar det ritas om när det ändras. */
export function useUrklipp(): Urklipp | null {
  return useSyncExternalStore((f) => { lyssnare.add(f); return () => { lyssnare.delete(f); }; }, lasUrklipp, lasUrklipp);
}

/** Skriver läraren i ett fält? Då är Ctrl+C/X/V/Z fältets egna. */
export function skriverIFalt(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null;
  return el !== null && typeof el.tagName === 'string' && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable === true);
}
/** Ctrl+C / Ctrl+X / Ctrl+V ska bara gälla lektioner när läraren inte skriver eller har markerat text. */
export function tangentenGallerText(e: KeyboardEvent): boolean {
  return skriverIFalt(e) || (window.getSelection()?.toString() ?? '') !== '';
}

/** 'X · del 2' för en lektion, '3 lektioner (A, B …)' för flera. */
export function urklippText(u: Urklipp): string {
  const namn = (k: LektionsKopia) => `${k.rubrik}${k.lektionId !== null ? ` · del ${k.del}` : ''}`;
  if (u.kopior.length === 1) return namn(u.kopior[0]);
  return `${u.kopior.length} lektioner (${u.kopior.slice(0, 3).map(namn).join(', ')}${u.kopior.length > 3 ? ' …' : ''})`;
}

type Kor = (fn: () => Struktur, m: string) => void;

/** Kopierar lektionerna till urklippet. Ändrar ingenting i planeringen. */
export function kopieraTillUrklipp(amneId: string, nycklar: string[], idag: string, kor: Kor): Urklipp | null {
  try {
    const s = lasStruktur();
    const u: Urklipp = { kopior: nycklar.map((n) => kopieraLektion(s, amneId, n, idag)), amneId, nycklar, klippt: false };
    if (u.kopior.length === 0) return null;
    sattUrklipp(u);
    return u;
  } catch (e) { kor(() => { throw e; }, ''); return null; }
}

/**
 * Klipper ut lektionerna: de läggs i urklippet och tas bort ur planeringen (lektionerna efter flyttas tidigare).
 * Lektioner som har varit klipps bara ut på lärarens val — `varitGodkant` eller ett ja på frågan.
 */
export function klippUtTillUrklipp(amneId: string, nycklar: string[], idag: string, kor: Kor, varitGodkant = false): boolean {
  try {
    let r;
    try { r = klippUtLektioner(lasStruktur(), amneId, nycklar, idag, false); }
    catch (e) {
      if (!/har varit/.test((e as Error).message)) throw e;
      if (!varitGodkant && !window.confirm(`Klippa ut ${nycklar.length === 1 ? 'lektionen' : `${nycklar.length} lektioner`}?\n\n⚠ Det berör lektioner som har varit — de tas bort från sina pass och lektionerna efter flyttas tidigare. Klistra in dem där de ska ligga. Du kan ångra med ↩ eller Ctrl+Z.`)) return false;
      r = klippUtLektioner(lasStruktur(), amneId, nycklar, idag, true);
    }
    const ny = r.s; const u: Urklipp = { kopior: r.kopior, amneId, nycklar: [], klippt: true };
    kor(() => ny, `✂ ${urklippText(u)} urklippt — ${r.framflyttade} ${r.framflyttade === 1 ? 'lektion' : 'lektioner'} flyttade tidigare. Klistra in med 📥 eller Ctrl+V där ${u.kopior.length === 1 ? 'den' : 'de'} ska ligga. Ångra med ↩ eller Ctrl+Z.`);
    sattUrklipp(u);
    return true;
  } catch (e) { kor(() => { throw e; }, ''); return false; }
}

/**
 * Klistrar in urklippet direkt efter lektionen `efterNyckel`: det som låg efter flyttas senare. Kopior blir nästa
 * del av sitt avsnitt; urklippta lektioner behåller sin del. Ett urklippt urklipp töms när det har klistrats in.
 */
export function klistraInFranUrklipp(amneId: string, efter: { nyckel: string; namn: string; datum: string | null }, idag: string, kor: Kor, varitGodkant = false, u: Urklipp | null = lasUrklipp()): boolean {
  if (u === null) return false;
  try {
    let r;
    try { r = klistraInLektioner(lasStruktur(), amneId, efter.nyckel, u.kopior, idag, false); }
    catch (e) {
      if (!/har varit/.test((e as Error).message)) throw e;
      if (!varitGodkant && !window.confirm(`Klistra in ”${urklippText(u)}” efter ${efter.namn} (${dagOchDatum(efter.datum)})?\n\n⚠ Passet efter har varit — lektionerna därifrån flyttas senare, också de som har varit. Du kan ångra med ↩ eller Ctrl+Z.`)) return false;
      r = klistraInLektioner(lasStruktur(), amneId, efter.nyckel, u.kopior, idag, true);
    }
    const ny = r.s; const forsta = r.lektioner[0];
    const vad = r.lektioner.length === 1 ? `${forsta.rubrik}${forsta.del !== null ? ` · del ${forsta.del}` : ''} inlagd ${dagOchDatum(forsta.datum)}${u.kopior[0].detaljer !== undefined ? ' med lektionskortet' : ''}` : `${r.lektioner.length} lektioner inlagda från ${dagOchDatum(forsta.datum)}`;
    kor(() => ny, `📥 ${vad} — ${r.senarelagda} ${r.senarelagda === 1 ? 'lektion' : 'lektioner'} flyttade senare.${u.klippt ? '' : ' Klistra in igen för en del till.'}`);
    if (u.klippt && lasUrklipp() === u) sattUrklipp(null);
    return true;
  } catch (e) { kor(() => { throw e; }, ''); return false; }
}
