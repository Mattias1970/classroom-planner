/**
 * Del 279 · Anonymt läge: knappen som slår på och av läget, bandet som visar att det är på, märket som alltid
 * syns, och spärren som håller filer med riktiga namn utanför appen så länge läget är på.
 */
import React, { useEffect, useState } from 'react';
import { sattAnonymtLage, useAnonymt } from './store.js';

export const ANONYMT_HJALP = 'Anonymt läge: elevernas namn, e-post och vårdnadshavare byts mot beteckningar (Elev 01, Elev 02 …) överallt i appen och i det som laddas ner, så att appen går att använda och visa för andra. Inget ändras i din data — de riktiga namnen finns kvar och visas igen när läget stängs av.';

/** Knappen i verktygsmenyn. Att slå PÅ sker direkt; att stänga av frågar först, så att namnen inte visas av misstag. */
export function AnonymtKnapp({ efterByte }: { efterByte?: (pa: boolean) => void }) {
  const pa = useAnonymt();
  if (pa) return <span className="btn sec anonymt-pa" title={ANONYMT_HJALP}>🕶 Anonymt läge är på</span>;
  return (
    <button className="btn sec" aria-label="Slå på anonymt läge" title={ANONYMT_HJALP}
      onClick={() => { sattAnonymtLage(true); efterByte?.(true); }}>🕶 Anonymt läge</button>
  );
}

/** Bandet överst i innehållet och märket nere i hörnet — syns bara när läget är på. */
export function AnonymtBand({ efterByte }: { efterByte?: (pa: boolean) => void }) {
  const pa = useAnonymt();
  const [fragar, setFragar] = useState(false);
  if (!pa) return null;
  return (
    <>
      <div className="status anonymt-band" role="status" aria-label="Anonymt läge">
        <span>🕶 <b>Anonymt läge.</b> Elevernas namn, e-post och vårdnadshavare är utbytta mot beteckningar, också i det som laddas ner. Din data är orörd. Filer kan inte läsas in förrän läget stängs av.</span>{' '}
        {!fragar ? (
          <button className="btn sec sm" title="Stäng av anonymt läge och visa elevernas riktiga namn igen — du får bekräfta först" onClick={() => setFragar(true)}>Stäng av</button>
        ) : (
          <span className="anonymt-fraga" role="group" aria-label="Visa riktiga namn?">
            <b>Visa elevernas riktiga namn?</b>{' '}
            <button className="btn sm" title="De riktiga namnen visas igen i hela appen" onClick={() => { setFragar(false); sattAnonymtLage(false); efterByte?.(false); }}>Ja, visa namnen</button>{' '}
            <button className="btn sec sm" title="Behåll anonymt läge" onClick={() => setFragar(false)}>Avbryt</button>
          </span>
        )}
      </div>
      <span className="anonymt-marke" aria-hidden="true" title="Anonymt läge är på — elevernas namn är utbytta">🕶 Anonymt</span>
    </>
  );
}

/**
 * Spärren mot filer: i anonymt läge öppnas ingen filväljare och inget som släpps på sidan tas emot. Resultatfiler,
 * klasslistor och backuper bär riktiga namn — de skulle både synas och matchas mot beteckningarna i stället för
 * mot eleverna.
 */
export function useFilsparr(pa: boolean, meddela: (m: string) => void): void {
  useEffect(() => {
    if (!pa) return undefined;
    const besked = () => meddela('✗ Anonymt läge är på — filer kan inte läsas in, eftersom de innehåller elevernas riktiga namn. Stäng av anonymt läge först.');
    const arFilfalt = (t: EventTarget | null): boolean => t instanceof HTMLInputElement && t.type === 'file';
    const klick = (e: MouseEvent) => { if (arFilfalt(e.target)) { e.preventDefault(); e.stopPropagation(); besked(); } };
    const byte = (e: Event) => { if (arFilfalt(e.target)) { e.stopPropagation(); (e.target as HTMLInputElement).value = ''; besked(); } };
    const slapp = (e: DragEvent) => { if ((e.dataTransfer?.files.length ?? 0) > 0 || [...(e.dataTransfer?.types ?? [])].includes('Files')) { e.preventDefault(); e.stopPropagation(); besked(); } };
    document.addEventListener('click', klick, true);
    document.addEventListener('change', byte, true);
    document.addEventListener('drop', slapp, true);
    return () => {
      document.removeEventListener('click', klick, true);
      document.removeEventListener('change', byte, true);
      document.removeEventListener('drop', slapp, true);
    };
  }, [pa, meddela]);
}
