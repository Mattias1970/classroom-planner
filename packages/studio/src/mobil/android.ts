/**
 * Del 290 · Bron till Android-appen (android/ i repot). När webbappen körs i appen finns `window.SuperTeachAndroid`,
 * och larmen ställs då som riktiga alarm i telefonen — de går också när telefonen är låst och appen är stängd.
 * I en vanlig webbläsare finns ingen bro, och appen larmar som förut (bara medan den är öppen).
 */
import { useCallback, useEffect, useState } from 'react';
import type { MobilLarmPost, MobilLjud, MobilVibration } from '@planner/kernel';

export interface AndroidBro {
  version(): number;
  /** Ersätter de ställda larmen med listan (JSON). Svarar med antalet ställda larm. */
  sattLarm(json: string): number;
  /** Larmet som gick nyss och inte har visats än, eller "" — lämnas ut en gång. */
  hamtaLarm(): string;
  /** Vad som saknas för att larmen ska fungera fullt ut: "" eller "meddelanden", "helskarm", "exakt" med komma emellan. */
  saknas?(): string;
  /** Del 292 · Är appen upplåst med fingeravtrycket? Saknas metoden har appen inget lås. */
  arUpplast?(): boolean;
  /** Del 292 · Visar telefonens fråga om fingeravtryck. När inloggningen är klar kommer händelsen 'superteach-las'. */
  lasUpp?(): void;
  /** Del 292 · Tiden för inloggningen före den senaste, i ms sedan 1970 som text ("0" = det finns ingen). */
  foregaendeInloggning?(): string;
  /** Del 292 · Appens byggnummer. */
  bygge?(): number;
  /** Del 295 · Får telefonen vridas (ett diagram är öppet)? Annars följer appen telefonens inställning. */
  tillatVridning?(pa: boolean): void;
  /** Del 296 · Söker efter en ny version av appen direkt (knappen i Översikt). */
  sokUppdatering?(): void;
  /** Del 297 · Blinkar med telefonens lampa `antal` gånger (direkt, utan kameran). Falskt = telefonen har ingen lampa. */
  lampa?(antal: number): boolean;
  /** Del 298 · Frågar efter fingeravtrycket. Svaret kommer som händelsen 'superteach-bekraftad' med { id, ok }. */
  bekrafta?(id: string, syfte: string): void;
  /**
   * Del 303 · Vibrerar med mönstret ('400,200,400' = vibrera, paus, vibrera i ms). `larm` = som ett alarm (också i tyst
   * läge). Falskt = telefonen kan inte vibrera. Webbvyn i appen kan inte vibrera själv.
   */
  vibrera?(monster: string, larm: boolean): boolean;
  /** Del 303 · Lampan appen hittade: 'ok', 'saknas' eller 'fel: …' — för att förklara varför lampan inte blinkar. */
  lampStatus?(): string;
  /** Del 305 · Spelar ljudsignalen ('pip', 'dubbelpip', 'ding', 'mjuk') som ett alarm. Falskt = gick inte. */
  ljud?(namn: string): boolean;
}

export function androidBro(): AndroidBro | null {
  const b = (globalThis as { SuperTeachAndroid?: AndroidBro }).SuperTeachAndroid;
  return b !== undefined && b !== null && typeof b.sattLarm === 'function' && typeof b.hamtaLarm === 'function' ? b : null;
}

/** Larmlistan som Android-appen tar emot: klockslaget som millisekunder i telefonens lokala tid. Del 297: och vibrationen. */
export function larmTillAndroid(poster: readonly MobilLarmPost[], blink: boolean, vibration: MobilVibration = 'normal', ljud: MobilLjud = 'av'): string {
  return JSON.stringify(poster.map((p) => ({ nyckel: p.nyckel, typ: p.typ, tid: new Date(`${p.datum}T${p.tid}:00`).getTime(), rubrik: p.rubrik, text: p.text, blink, vibration, ljud })));
}

const SAKNAS: Record<string, string> = {
  meddelanden: 'Tillåt meddelanden för SuperTeach i telefonens inställningar.',
  helskarm: 'Tillåt helskärmsmeddelanden för SuperTeach, så öppnas lektionen på låsskärmen.',
  exakt: 'Tillåt ”Alarm och påminnelser” för SuperTeach, så går larmen på minuten.',
};
/** Det som saknas, i ord. */
export function androidSaknas(bro: AndroidBro): string[] {
  try { return (bro.saknas?.() ?? '').split(',').map((x) => SAKNAS[x.trim()]).filter((x): x is string => x !== undefined); } catch { return []; }
}

// ── Del 292 · Inloggning med fingeravtryck ──────────────────────────────────────────────────────────────

/** Så många dagar får gå mellan två inloggningar innan GitHub-inloggningen tas bort ur appen (sex månader). */
export const INLOGGNING_GILTIG_DAGAR = 183;

/**
 * Har det gått mer än sex månader mellan förra inloggningen och den här? `foregaende` = tiden för förra
 * inloggningen (ms), 0 = det finns ingen — då är inget för gammalt. GitHub-inloggningen tas bara bort när detta är sant.
 */
export function inloggningForGammal(foregaende: number, nu: number): boolean {
  return Number.isFinite(foregaende) && foregaende > 0 && nu - foregaende > INLOGGNING_GILTIG_DAGAR * 86_400_000;
}

export interface AndroidLas {
  /** Appen har ett lås (Android-appen med fingeravtryck). */
  finns: boolean;
  /** Appen är låst just nu — bara lektionen som ett larm har öppnat får visas. */
  last: boolean;
  /** Visa telefonens fråga om fingeravtryck. */
  lasUpp: () => void;
  /** Sant första gången efter en inloggning där det hade gått mer än sex månader sedan den förra. */
  forGammal: boolean;
}

/** Låsets läge i Android-appen. I en vanlig webbläsare finns inget lås. */
export function useAndroidLas(nu: () => number = Date.now): AndroidLas {
  const bro = androidBro();
  const finns = bro !== null && typeof bro.arUpplast === 'function' && typeof bro.lasUpp === 'function';
  const las = useCallback(() => { try { return finns ? bro!.arUpplast!() === true : true; } catch { return true; } }, [finns]); // eslint-disable-line react-hooks/exhaustive-deps
  const [upplast, setUpplast] = useState(las);
  const [forGammal, setForGammal] = useState(false);
  useEffect(() => {
    if (!finns) return;
    let forra = las();
    const uppdatera = () => {
      const nytt = las();
      if (nytt && !forra) {
        // just inloggad: hur länge sedan var förra gången?
        let foregaende = 0;
        try { foregaende = Number(bro!.foregaendeInloggning?.() ?? '0'); } catch { foregaende = 0; }
        if (inloggningForGammal(foregaende, nu())) setForGammal(true);
      }
      forra = nytt;
      setUpplast(nytt);
    };
    const synlig = () => { if (document.visibilityState === 'visible') uppdatera(); };
    window.addEventListener('superteach-las', uppdatera);
    document.addEventListener('visibilitychange', synlig);
    return () => { window.removeEventListener('superteach-las', uppdatera); document.removeEventListener('visibilitychange', synlig); };
  }, [finns]); // eslint-disable-line react-hooks/exhaustive-deps
  const lasUpp = useCallback(() => { try { bro?.lasUpp?.(); } catch { /* bron svarar inte */ } }, [finns]); // eslint-disable-line react-hooks/exhaustive-deps
  return { finns, last: finns && !upplast, lasUpp, forGammal };
}

// ── Del 298 · Fingeravtrycket på begäran ────────────────────────────────────────────────────────────────

/** Kan appen fråga efter fingeravtrycket? Bara i Android-appen (bron version 6 och senare). */
export function kanBekrafta(): boolean {
  const bro = androidBro();
  return bro !== null && typeof bro.bekrafta === 'function';
}

let raknare = 0;
/**
 * Frågar efter fingeravtrycket. 'ok' = bekräftat, 'nej' = avbrutet eller fel finger, 'saknas' = det går inte att fråga
 * här (en vanlig webbläsare eller en äldre app) — då bestämmer anroparen vad som gäller.
 */
export function bekraftaMedFingeravtryck(syfte: string): Promise<'ok' | 'nej' | 'saknas'> {
  const bro = androidBro();
  if (bro === null || typeof bro.bekrafta !== 'function') return Promise.resolve('saknas');
  raknare += 1;
  const id = `bekrafta-${Date.now()}-${raknare}`;
  return new Promise((klar) => {
    const lyssna = (e: Event) => {
      const d = (e as CustomEvent<{ id?: string; ok?: boolean }>).detail;
      if (d === undefined || d === null || d.id !== id) return;
      window.removeEventListener('superteach-bekraftad', lyssna);
      klar(d.ok === true ? 'ok' : 'nej');
    };
    window.addEventListener('superteach-bekraftad', lyssna);
    try { bro.bekrafta!(id, syfte); } catch { window.removeEventListener('superteach-bekraftad', lyssna); klar('saknas'); }
  });
}
