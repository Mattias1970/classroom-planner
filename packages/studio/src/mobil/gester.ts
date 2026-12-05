/**
 * Del 289 · Gesterna i trendmenyn — ren geometri, utan DOM, så att de går att testa.
 *
 * Svep: åt vilket håll fingret har dragits från där menyn öppnades.
 * Vridning: hur många varv fingret har ritat, medsols eller motsols. Varvet räknas på hur färdriktningen
 * vrider sig, så det spelar ingen roll var på skärmen cirkeln ritas eller hur stor den är.
 */

export type Svep = 'upp' | 'ned' | 'fram' | 'bak';

/** Så långt fingret ska dras för att ett håll ska väljas. */
export const SVEP_TROSKEL = 44;

/** Hållet fingret har dragits åt (skärmens y växer nedåt), eller null när det inte har dragits långt nog. */
export function svepRiktning(dx: number, dy: number, troskel: number = SVEP_TROSKEL): Svep | null {
  if (Math.hypot(dx, dy) < troskel) return null;
  return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'fram' : 'bak') : (dy > 0 ? 'ned' : 'upp');
}

export interface Vridning {
  /** Senaste punkten som räknades. */
  punkt: { x: number; y: number } | null;
  /** Färdriktningen i det senaste steget (radianer), null före första steget. */
  riktning: number | null;
  /** Hur långt fingret har vridit sig medsols respektive motsols (radianer). Vridning åt andra hållet minskar summan, aldrig under noll. */
  medsols: number;
  motsols: number;
}

export const VRIDNING_START: Vridning = { punkt: null, riktning: null, medsols: 0, motsols: 0 };
/** Kortaste steget som räknas — kortare rörelser är darr. */
export const VRID_STEG = 8;
/** Så stor del av ett varv som räcker (ett finger ritar sällan en hel cirkel exakt). */
export const VRID_VARV = 0.85;

/**
 * För in en ny fingerpunkt. `varv`: 'medsols' eller 'motsols' när ett varv just blev fullt (räkningen börjar då om).
 * De två hållen räknas var för sig, så en sväng åt fel håll i början (t.ex. mellan svepet och cirkeln) förstör inte varvet.
 */
export function vrid(v: Vridning, x: number, y: number): { v: Vridning; varv: 'medsols' | 'motsols' | null } {
  if (v.punkt === null) return { v: { ...v, punkt: { x, y }, riktning: null }, varv: null };
  const dx = x - v.punkt.x; const dy = y - v.punkt.y;
  if (Math.hypot(dx, dy) < VRID_STEG) return { v, varv: null };
  const riktning = Math.atan2(dy, dx);
  let { medsols, motsols } = v;
  if (v.riktning !== null) {
    let d = riktning - v.riktning;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    // en tvär vändning (fingret byter håll) är ingen vridning
    if (Math.abs(d) < Math.PI * 0.75) { medsols = Math.max(0, medsols + d); motsols = Math.max(0, motsols - d); }
  }
  const grans = 2 * Math.PI * VRID_VARV;
  const nasta = { punkt: { x, y }, riktning };
  if (medsols >= grans) return { v: { ...nasta, medsols: 0, motsols: 0 }, varv: 'medsols' };
  if (motsols >= grans) return { v: { ...nasta, medsols: 0, motsols: 0 }, varv: 'motsols' };
  return { v: { ...nasta, medsols, motsols }, varv: null };
}
