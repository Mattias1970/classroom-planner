/**
 * Del 305 · Ljudsignalen vid larm. I Android-appen spelar telefonen tonen själv (bron `ljud`, som ett alarm); i en
 * vanlig webbläsare görs tonen med Web Audio. Signalerna är korta och diskreta (MOBIL_LJUD) — inga ljudfiler.
 */
import { MOBIL_LJUD, type MobilLjud } from '@planner/kernel';
import { androidBro } from './android.js';

type Ljudkontext = { currentTime: number; destination: unknown; createOscillator: () => Oscillator; createGain: () => Forstarkning; state?: string; resume?: () => Promise<void> };
type Oscillator = { type: string; frequency: { setValueAtTime: (v: number, t: number) => void }; connect: (x: unknown) => void; start: (t: number) => void; stop: (t: number) => void };
type Forstarkning = { gain: { setValueAtTime: (v: number, t: number) => void; linearRampToValueAtTime: (v: number, t: number) => void; exponentialRampToValueAtTime: (v: number, t: number) => void }; connect: (x: unknown) => void };

let kontext: Ljudkontext | null = null;
function ljudkontext(): Ljudkontext | null {
  if (kontext !== null) return kontext;
  const K = (globalThis as { AudioContext?: new () => Ljudkontext; webkitAudioContext?: new () => Ljudkontext }).AudioContext
    ?? (globalThis as { webkitAudioContext?: new () => Ljudkontext }).webkitAudioContext;
  if (K === undefined) return null;
  try { kontext = new K(); } catch { kontext = null; }
  return kontext;
}

/** Spelar signalen. Svarar om något tog emot den ('av' spelar ingenting). */
export function spelaLjud(namn: MobilLjud): boolean {
  if (namn === 'av') return false;
  const bro = androidBro();
  if (bro !== null && typeof bro.ljud === 'function') {
    try { return bro.ljud(namn); } catch { return false; }
  }
  const k = ljudkontext();
  if (k === null) return false;
  try {
    if (k.state === 'suspended') void k.resume?.();
    const signal = MOBIL_LJUD[namn];
    let t = k.currentTime + 0.02;
    for (const ton of signal.toner) {
      const osc = k.createOscillator();
      const g = k.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(ton.hz, t);
      const slut = t + ton.ms / 1000;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.25, t + 0.01);
      if (signal.klang) g.gain.exponentialRampToValueAtTime(0.0001, slut);
      else { g.gain.setValueAtTime(0.25, Math.max(t + 0.01, slut - 0.02)); g.gain.linearRampToValueAtTime(0.0001, slut); }
      osc.connect(g); g.connect(k.destination);
      osc.start(t); osc.stop(slut + 0.02);
      t = slut + ton.paus / 1000;
    }
    return true;
  } catch { return false; }
}
