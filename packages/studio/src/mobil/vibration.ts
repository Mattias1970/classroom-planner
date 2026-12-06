/**
 * Del 303 · Vibrationen i mobilvyn. Android-appens webbvy kan inte vibrera själv (navigator.vibrate gör ingenting
 * där), så i appen går vibrationen genom bron till telefonen. I en vanlig webbläsare används navigator.vibrate.
 *
 * `larm` = ett larm (testlarmet, ett larm i webbläsaren): telefonen vibrerar som ett alarm, också i tyst läge.
 * Annars är det en kort känning när fingret har hållits kvar eller ett val görs.
 */
import { androidBro } from './android.js';

/** Vibrerar med mönstret (vibrera, paus, vibrera … i ms). Svarar om något tog emot det. */
export function vibrera(monster: number | readonly number[], larm = false): boolean {
  const lista = (typeof monster === 'number' ? [monster] : [...monster]).map((x) => Math.max(0, Math.round(x)));
  if (lista.length === 0 || lista.every((x) => x === 0)) return false;
  const bro = androidBro();
  if (bro !== null && typeof bro.vibrera === 'function') {
    try { return bro.vibrera(lista.join(','), larm); } catch { return false; }
  }
  try { return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' && navigator.vibrate(typeof monster === 'number' ? lista[0] : lista); } catch { return false; }
}
