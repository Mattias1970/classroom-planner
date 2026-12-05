/**
 * Del 290 · Bron till Android-appen (android/ i repot). När webbappen körs i appen finns `window.SuperTeachAndroid`,
 * och larmen ställs då som riktiga alarm i telefonen — de går också när telefonen är låst och appen är stängd.
 * I en vanlig webbläsare finns ingen bro, och appen larmar som förut (bara medan den är öppen).
 */
import type { MobilLarmPost } from '@planner/kernel';

export interface AndroidBro {
  version(): number;
  /** Ersätter de ställda larmen med listan (JSON). Svarar med antalet ställda larm. */
  sattLarm(json: string): number;
  /** Larmet som gick nyss och inte har visats än, eller "" — lämnas ut en gång. */
  hamtaLarm(): string;
  /** Vad som saknas för att larmen ska fungera fullt ut: "" eller "meddelanden", "helskarm", "exakt" med komma emellan. */
  saknas?(): string;
}

export function androidBro(): AndroidBro | null {
  const b = (globalThis as { SuperTeachAndroid?: AndroidBro }).SuperTeachAndroid;
  return b !== undefined && b !== null && typeof b.sattLarm === 'function' && typeof b.hamtaLarm === 'function' ? b : null;
}

/** Larmlistan som Android-appen tar emot: klockslaget som millisekunder i telefonens lokala tid. */
export function larmTillAndroid(poster: readonly MobilLarmPost[], blink: boolean): string {
  return JSON.stringify(poster.map((p) => ({ nyckel: p.nyckel, typ: p.typ, tid: new Date(`${p.datum}T${p.tid}:00`).getTime(), rubrik: p.rubrik, text: p.text, blink })));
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
