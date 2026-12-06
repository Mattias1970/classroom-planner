/**
 * Del 305 · Rullreglaget i Resultat: Läxförhör, Exit tickets eller båda. Ett tryck väljer, och reglaget går också att
 * rulla med fingret åt sidan. Valet styr vilka nyckeltal och vilka test som visas, och appen minns det.
 */
import React, { useRef } from 'react';

export type ResultatTyp = 'laxforhor' | 'exit' | 'bada';
export const RESULTAT_TYPER: ResultatTyp[] = ['laxforhor', 'exit', 'bada'];
export const RESULTAT_TYP_NAMN: Record<ResultatTyp, string> = { laxforhor: 'Läxförhör', exit: 'Exit tickets', bada: 'Båda' };
export const arResultatTyp = (x: unknown): x is ResultatTyp => typeof x === 'string' && (RESULTAT_TYPER as string[]).includes(x);

/** Så långt fingret ska rulla reglaget för att byta läge. */
const RULL_PX = 28;

export function Typval({ varde, onByte }: { varde: ResultatTyp; onByte: (t: ResultatTyp) => void }) {
  const start = useRef<number | null>(null);
  const i = RESULTAT_TYPER.indexOf(varde);
  const steg = (r: number) => onByte(RESULTAT_TYPER[Math.max(0, Math.min(RESULTAT_TYPER.length - 1, i + r))]);
  return (
    <div className="mb-typval" role="radiogroup" aria-label="Visa resultat för"
      onPointerDown={(e) => { start.current = e.clientX; }}
      onPointerUp={(e) => { const s0 = start.current; start.current = null; if (s0 === null) return; const dx = e.clientX - s0; if (Math.abs(dx) >= RULL_PX) steg(dx > 0 ? 1 : -1); }}
      onPointerCancel={() => { start.current = null; }}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); steg(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); steg(-1); } }}>
      <span className="mb-typval-tumme" aria-hidden="true" style={{ transform: `translateX(${i * 100}%)` }} />
      {RESULTAT_TYPER.map((t) => (
        <button key={t} type="button" role="radio" aria-checked={t === varde} tabIndex={t === varde ? 0 : -1}
          title={t === 'bada' ? 'Visa både läxförhör och exit tickets' : `Visa bara ${RESULTAT_TYP_NAMN[t].toLowerCase()}`} onClick={() => onByte(t)}>{RESULTAT_TYP_NAMN[t]}</button>
      ))}
    </div>
  );
}
