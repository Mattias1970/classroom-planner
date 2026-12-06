/**
 * Del 305 · Rullreglaget i Resultat: Läxförhör, Exit tickets eller båda. Ett tryck väljer, och reglaget går också att
 * rulla med fingret åt sidan. Appen minns valet.
 *
 * Del 306 · Reglaget står där det används: i rubriken på Senaste test (läxa, exit eller båda) och i diagrammets panel
 * (läxa eller exit) — så att man byter medan man tittar på resultaten. `Rullreglage` är samma reglage med valfria val.
 */
import React, { useRef } from 'react';

export type ResultatTyp = 'laxforhor' | 'exit' | 'bada';
export const RESULTAT_TYPER: ResultatTyp[] = ['laxforhor', 'exit', 'bada'];
export const RESULTAT_TYP_NAMN: Record<ResultatTyp, string> = { laxforhor: 'Läxförhör', exit: 'Exit tickets', bada: 'Båda' };
/** Del 306 · De korta orden på reglaget — som de sägs: läxa och exit. */
export const RESULTAT_TYP_KORT: Record<ResultatTyp, string> = { laxforhor: 'Läxa', exit: 'Exit', bada: 'Båda' };
export const arResultatTyp = (x: unknown): x is ResultatTyp => typeof x === 'string' && (RESULTAT_TYPER as string[]).includes(x);

/** Så långt fingret ska rulla reglaget för att byta läge. */
const RULL_PX = 28;

export interface RullVal<T extends string> {
  id: T;
  /** Det som står på reglaget. */
  text: string;
  /** Namnet som läses upp (och som testerna hittar valet med). */
  namn: string;
  titel: string;
}

/** Ett rullreglage: ett tryck väljer, och ett rull åt sidan med fingret flyttar ett steg. */
export function Rullreglage<T extends string>({ varde, val, onByte, etikett, liten = false }: {
  varde: T; val: ReadonlyArray<RullVal<T>>; onByte: (t: T) => void; etikett: string;
  /** Det mindre reglaget, för rubriker. */
  liten?: boolean;
}) {
  const start = useRef<number | null>(null);
  const i = Math.max(0, val.findIndex((v) => v.id === varde));
  const steg = (r: number) => { const ny = val[Math.max(0, Math.min(val.length - 1, i + r))].id; if (ny !== varde) onByte(ny); };
  return (
    <div className={`mb-typval${liten ? ' liten' : ''}`} role="radiogroup" aria-label={etikett} style={{ gridTemplateColumns: `repeat(${val.length}, minmax(0, 1fr))` }}
      onPointerDown={(e) => { start.current = e.clientX; }}
      onPointerUp={(e) => { const s0 = start.current; start.current = null; if (s0 === null) return; const dx = e.clientX - s0; if (Math.abs(dx) >= RULL_PX) steg(dx > 0 ? 1 : -1); }}
      onPointerCancel={() => { start.current = null; }}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); steg(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); steg(-1); } }}>
      <span className="mb-typval-tumme" aria-hidden="true" style={{ width: `calc((100% - ${liten ? 6 : 8}px) / ${val.length})`, transform: `translateX(${i * 100}%)` }} />
      {val.map((v) => (
        <button key={v.id} type="button" role="radio" aria-checked={v.id === varde} aria-label={v.namn} tabIndex={v.id === varde ? 0 : -1}
          title={v.titel} onClick={() => { if (v.id !== varde) onByte(v.id); }}>{v.text}</button>
      ))}
    </div>
  );
}

const RESULTAT_VAL: ReadonlyArray<RullVal<ResultatTyp>> = RESULTAT_TYPER.map((t) => ({
  id: t, text: RESULTAT_TYP_KORT[t], namn: RESULTAT_TYP_NAMN[t],
  titel: t === 'bada' ? 'Visa både läxförhör och exit tickets' : `Visa bara ${RESULTAT_TYP_NAMN[t].toLowerCase()}`,
}));

/** Läxa, exit eller båda — i rubriken på Senaste test. */
export function Typval({ varde, onByte }: { varde: ResultatTyp; onByte: (t: ResultatTyp) => void }) {
  return <Rullreglage varde={varde} val={RESULTAT_VAL} onByte={onByte} etikett="Visa resultat för" liten />;
}
