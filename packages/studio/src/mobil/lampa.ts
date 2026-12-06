/**
 * Del 282 · Telefonens lampa (kameralampan) som blinkar när larmet går. Webbläsaren når lampan genom kameran:
 * den bakre kameran öppnas ett par sekunder, lampan tänds och släcks, och kameran stängs igen — ingen bild tas
 * eller sparas. Första gången frågar webbläsaren om lov att använda kameran.
 */
import { MOBIL_BLINK } from '@planner/kernel';
import { androidBro } from './android.js';

export type Lampresultat = 'ok' | 'saknas' | 'nekad';
type MedLampa = MediaTrackCapabilities & { torch?: boolean };

const vanta = (ms: number) => new Promise<void>((klar) => { setTimeout(klar, ms); });
let pagar = false;

/**
 * Blinkar med lampan. 'saknas' = webbläsaren eller telefonen har ingen lampa att nå; 'nekad' = kameran fick inte
 * användas. Två blinkningar samtidigt körs aldrig — den andra väntar inte utan avstår.
 */
export async function blinkaLampa(antal: number = MOBIL_BLINK.antal): Promise<Lampresultat> {
  // Del 297 · I Android-appen tänds lampan direkt av appen — webbvyn får inte använda kameran
  const bro = androidBro();
  if (bro !== null && typeof bro.lampa === 'function') {
    try { return bro.lampa(antal) ? 'ok' : 'saknas'; } catch { return 'saknas'; }
  }
  if (typeof navigator === 'undefined' || navigator.mediaDevices === undefined || typeof navigator.mediaDevices.getUserMedia !== 'function') return 'saknas';
  if (pagar) return 'ok';
  pagar = true;
  let strom: MediaStream | null = null;
  try {
    strom = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
    const spar = strom.getVideoTracks()[0] as MediaStreamTrack | undefined;
    // Kameror utan lampa har inget 'torch' bland sina förmågor
    if (spar === undefined || typeof spar.getCapabilities !== 'function' || (spar.getCapabilities() as MedLampa).torch !== true) return 'saknas';
    const lampa = (pa: boolean) => spar.applyConstraints({ advanced: [{ torch: pa } as MediaTrackConstraintSet] });
    for (let i = 0; i < antal; i += 1) {
      await lampa(true); await vanta(MOBIL_BLINK.pa);
      await lampa(false); await vanta(MOBIL_BLINK.av);
    }
    return 'ok';
  } catch (e) {
    return e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'nekad' : 'saknas';
  } finally {
    if (strom !== null) for (const s of strom.getTracks()) s.stop();
    pagar = false;
  }
}
