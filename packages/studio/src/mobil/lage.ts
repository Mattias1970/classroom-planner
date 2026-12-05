/**
 * Del 281 · Vilken version som visas: mobilvyn i en smal skärm, datorversionen annars. Läraren kan välja själv —
 * valet sparas per webbläsare ('auto' följer skärmens bredd).
 */
import { useEffect, useState } from 'react';
import { lasInstallning, sparaInstallning } from '../store.js';

export type Visning = 'auto' | 'mobil' | 'dator';
const NYCKEL = 'cp.visning';
/**
 * Smal skärm: högst 640 punkter bred (en telefon i stående läge) — Del 295: eller en låg pekskärm, alltså en telefon
 * som ligger ner, så att mobilvyn (och ett öppet diagram) står kvar när telefonen vrids.
 */
const SMAL = '(max-width: 640px), (max-height: 500px) and (orientation: landscape) and (pointer: coarse)';
const arSmal = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(SMAL).matches;

export function useMobilLage(): { mobil: boolean; visning: Visning; satt: (v: Visning) => void } {
  const [visning, setVisning] = useState<Visning>(() => { const v = lasInstallning<Visning>(NYCKEL, 'auto'); return v === 'mobil' || v === 'dator' ? v : 'auto'; });
  const [smal, setSmal] = useState<boolean>(arSmal);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(SMAL);
    const byt = () => setSmal(mq.matches);
    mq.addEventListener('change', byt);
    return () => mq.removeEventListener('change', byt);
  }, []);
  return { mobil: visning === 'mobil' || (visning === 'auto' && smal), visning, satt: (v) => { setVisning(v); sparaInstallning(NYCKEL, v); } };
}
