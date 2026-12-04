/**
 * Del 268 · Knappen ✏ som ändrar hur många lektioner ett avsnitt (delkapitel) har — samma knapp i Vägen till
 * provet, Lektionsplan, Kortrad och Planeringstavlan. Fungerar före och efter att lektionerna har varit: rör
 * ändringen något som har varit frågar appen först, och allt går att ångra med ↩ eller Ctrl+Z.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MAX_LEKTIONER_PA_AVSNITT, avsnittetsLektioner, sattAntalPaAvsnitt, type Struktur } from '@planner/kernel';
import { lasStruktur } from './store.js';

/**
 * Ändrar antalet i planeringen. Lektioner som har varit ändras bara på lärarens val: antingen är valet redan
 * gjort (`varitGodkant`, läget ”Redigera lektioner som har varit”) eller så frågar appen här.
 */
export function andraAntalMedFraga(amneId: string, nyckel: string, antal: number, idag: string, kor: (fn: () => Struktur, m: string) => void, varitGodkant = false): void {
  try {
    const nu = avsnittetsLektioner(lasStruktur(), amneId, nyckel, idag);
    if (antal === nu.antal) return;
    let r;
    try { r = sattAntalPaAvsnitt(lasStruktur(), amneId, nyckel, antal, idag, false); }
    catch (e) {
      if (!/har varit/.test((e as Error).message)) throw e;
      const vad = antal > nu.antal
        ? 'De nya lektionerna läggs direkt efter avsnittets sista lektion, på pass som har varit, och lektionerna efter flyttas senare.'
        : `Avsnittets ${nu.antal - antal === 1 ? 'sista lektion tas' : `${nu.antal - antal} sista lektioner tas`} bort fast ${nu.antal - antal === 1 ? 'den' : 'de'} har varit, med sina lektionskort, och lektionerna efter flyttas tidigare.`;
      if (!varitGodkant && !window.confirm(`Ändra ${nu.avsnitt} från ${nu.antal} till ${antal} ${antal === 1 ? 'lektion' : 'lektioner'}?\n\n⚠ Det berör lektioner som har varit. ${vad}\n\nGör det när planeringen ska visa vad som faktiskt hände — då hamnar de kommande lektionerna rätt. Du kan ångra med ↩ eller Ctrl+Z.`)) return;
      r = sattAntalPaAvsnitt(lasStruktur(), amneId, nyckel, antal, idag, true);
    }
    const ny = r.s;
    kor(() => ny, `${r.avsnitt}: ${r.fore} → ${r.efter} ${r.efter === 1 ? 'lektion' : 'lektioner'}. Lektionerna efter är flyttade ${r.efter > r.fore ? 'senare' : 'tidigare'}. Ångra med ↩ eller Ctrl+Z.`);
  } catch (e) { kor(() => { throw e; }, ''); }
}

export function AntalLektionerKnapp({ avsnitt, antal, genomforda = 0, onValj, text, className }: {
  /** Avsnittets namn, t.ex. '3.1 Omkrets och area'. */
  avsnitt: string;
  /** Hur många lektioner avsnittet har nu. */
  antal: number;
  /** Hur många av dem som har varit. */
  genomforda?: number;
  onValj: (antal: number) => void;
  /** Text på knappen (standard: ✏). */
  text?: string;
  className?: string;
}) {
  const [oppen, setOppen] = useState(false);
  const [plats, setPlats] = useState<{ top: number; left: number } | null>(null);
  const knapp = useRef<HTMLButtonElement>(null);
  const ruta = useRef<HTMLDivElement>(null);
  // Rutan ligger fast på skärmen under knappen, så att den inte klipps av tabeller och rullande rader
  useLayoutEffect(() => {
    if (!oppen || knapp.current === null) return;
    const r = knapp.current.getBoundingClientRect();
    setPlats({ top: Math.min(r.bottom + 6, Math.max(8, window.innerHeight - 250)), left: Math.max(8, Math.min(r.left, window.innerWidth - 372)) });
  }, [oppen]);
  useEffect(() => {
    if (!oppen) return;
    const utanfor = (e: MouseEvent) => { const m = e.target as Node; if (ruta.current?.contains(m) !== true && knapp.current?.contains(m) !== true) setOppen(false); };
    const tangent = (e: KeyboardEvent) => { if (e.key === 'Escape') setOppen(false); };
    document.addEventListener('mousedown', utanfor);
    document.addEventListener('keydown', tangent);
    return () => { document.removeEventListener('mousedown', utanfor); document.removeEventListener('keydown', tangent); };
  }, [oppen]);
  const ord = (n: number) => (n === 1 ? 'lektion' : 'lektioner');
  return (
    <span className="antal-lekt no-print" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <button ref={knapp} type="button" className={className ?? 'icon-btn antal-lekt-knapp'} aria-haspopup="dialog" aria-expanded={oppen}
        aria-label={`Ändra antal lektioner på ${avsnitt}`}
        title={`Ändra hur många lektioner ${avsnitt} har — nu ${antal} ${ord(antal)}${genomforda > 0 ? `, ${genomforda} har varit` : ''}. Går att göra både före och efter att lektionerna har varit.`}
        onClick={() => setOppen(!oppen)}>{text ?? '✏'}</button>
      {oppen && (
        <div ref={ruta} className="antal-lekt-ruta" role="dialog" aria-label={`Antal lektioner på ${avsnitt}`} style={plats === null ? undefined : { top: plats.top, left: plats.left }}>
          <b>Antal lektioner på {avsnitt}</b>
          <div className="antal-lekt-val" role="group" aria-label="Välj antal lektioner">
            {Array.from({ length: MAX_LEKTIONER_PA_AVSNITT }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" className={`btn sm ${n === antal ? '' : 'sec'}`} aria-pressed={n === antal} aria-label={`${n} ${ord(n)}`}
                title={n === antal ? `Avsnittet har ${n} ${ord(n)} nu` : n > antal
                  ? `Ändra till ${n} ${ord(n)}: ${n - antal} ${n - antal === 1 ? 'ny lektion läggs' : 'nya lektioner läggs'} direkt efter avsnittets sista lektion, och lektionerna efter flyttas senare`
                  : `Ändra till ${n} ${ord(n)}: avsnittets ${antal - n === 1 ? 'sista lektion tas' : `${antal - n} sista lektioner tas`} bort, och lektionerna efter flyttas tidigare`}
                onClick={() => { setOppen(false); if (n !== antal) onValj(n); }}>{n}</button>
            ))}
          </div>
          <small>Nu <b>{antal} {ord(antal)}</b>{genomforda > 0 ? ` (${genomforda} har varit)` : ''}. <b>Fler:</b> nya delar läggs efter avsnittets sista lektion och lektionerna efter flyttas senare. <b>Färre:</b> de sista delarna tas bort och lektionerna efter flyttas tidigare. Rör ändringen något som har varit frågar appen först. Ångra med ↩ eller Ctrl+Z.</small>
          <button type="button" className="btn sec sm" title="Stäng rutan utan att ändra något (Esc)" onClick={() => setOppen(false)}>Stäng</button>
        </div>
      )}
    </span>
  );
}
