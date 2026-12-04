/**
 * Del 274 · Menyn ⏱ BAM. Här väljs BAM-mall utifrån ämne: överst står vad som gäller nu i varje ämne — en mall
 * per lektionstyp (teorilektion, diagnos, prov, laboration) och vikariens egen mall — och ett klick på ett ämne
 * öppnar ämnets mallar och val. NO-ämnena delar mallista, matematiken har sin egen.
 */
import { useState } from 'react';
import {
  BAM_GRUPPNAMN, BAM_TYPER, BAM_TYPNAMN, BAM_VALFALT, bamGruppFor, bamMallarFor, gallandeBamVal,
  type Bok, type Struktur,
} from '@planner/kernel';
import { BamMallar } from './BamMallar.js';

const tillMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Lärarens ämnen i läsåret (namn), matematik först. */
export function bamAmnen(s: Struktur, skolarId: string | undefined): string[] {
  const klasser = new Set(s.klasser.filter((k) => skolarId === undefined || s.tjanster.find((t) => t.id === k.tjanstId)?.skolarId === skolarId).map((k) => k.id));
  const namn = [...new Set(s.amnen.filter((a) => klasser.has(a.klassId)).map((a) => a.namn))];
  return namn.sort((a, b) => Number(bamGruppFor(b) === 'matematik') - Number(bamGruppFor(a) === 'matematik') || a.localeCompare(b, 'sv'));
}

export function BamMeny({ s, skolarId, amneId, kor, idag: idagIn }: {
  s: Struktur; skolarId: string | undefined;
  /** Ämnet som är valt i sidhuvudets filter — menyn öppnas på det ämnet. */
  amneId?: string;
  kor: (fn: () => Struktur, m: string) => void;
  idag?: string;
}) {
  const idag = idagIn ?? new Date().toISOString().slice(0, 10);
  const amnen = bamAmnen(s, skolarId);
  const [valt, setValt] = useState<string | null>(null);
  const fran = s.amnen.find((a) => a.id === amneId)?.namn;
  const amne = valt !== null && amnen.includes(valt) ? valt : fran !== undefined && amnen.includes(fran) ? fran : amnen[0];
  if (amne === undefined) return <p className="muted">Inga ämnen än. Lägg till klasser och ämnen under Struktur & inställningar, så kan varje ämne få sina BAM-mallar.</p>;

  // Ämnets bok och passlängder — för valet per kapitel och för att visa hur mallarna ryms
  const amnets = s.amnen.filter((a) => a.namn === amne);
  const bok: Bok | undefined = s.bocker.find((b) => b.id === (amnets.find((a) => a.id === amneId) ?? amnets.find((a) => a.bokId !== undefined))?.bokId);
  const passLangder = [...new Set(amnets.flatMap((a) => [...a.schema, ...(a.schemaB ?? [])]).map((p) => tillMin(p.slut) - tillMin(p.start)))].filter((n) => n > 0).sort((a, b) => a - b);
  const mallNamn = (namn: string, typ: typeof BAM_TYPER[number]): string | null => {
    const grupp = bamGruppFor(namn);
    if (grupp === null) return null;
    const id = gallandeBamVal(s, grupp, idag)?.[BAM_VALFALT[typ]];
    return bamMallarFor(s, grupp).find((m) => m.id === id)?.namn ?? null;
  };

  return (
    <div className="bam-meny" aria-label="BAM-meny">
      <p className="small muted" style={{ marginTop: 0 }}>
        Välj ett ämne och sedan vilken mall som ska gälla för varje sorts lektion. <b>Vikarie har sin egen mall</b> — den ger passets tider i 🧑‍🏫 Vikarieplaneringen.
        Matematiken har en egen mallista; NO-ämnena (biologi, fysik, kemi och teknik) delar en.
      </p>
      <table className="tbl small bam-meny-tabell" aria-label="BAM som gäller nu per ämne">
        <thead><tr><th>Ämne</th>{BAM_TYPER.map((t) => <th key={t}>{BAM_TYPNAMN[t]}</th>)}</tr></thead>
        <tbody>
          {amnen.map((namn) => {
            const grupp = bamGruppFor(namn);
            return (
              <tr key={namn} className={namn === amne ? 'vald' : undefined}>
                <td><button type="button" className={`btn sm ${namn === amne ? '' : 'sec'}`} aria-pressed={namn === amne} aria-label={`Välj mall för ${namn}`}
                  title={grupp === null ? `${namn} har inga BAM-mallar — ämnet följer appens standard` : `Visa och välj BAM-mallar för ${namn}${grupp === 'no' ? ' (NO-ämnena delar mallista)' : ''}`}
                  onClick={() => setValt(namn)}>{namn}</button></td>
                {BAM_TYPER.map((t) => {
                  const m = mallNamn(namn, t);
                  return <td key={t} className={m === null ? 'muted' : undefined}>{grupp === null ? '—' : m ?? (t === 'vikarie' ? 'ingen mall' : 'appens standard')}</td>;
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      <h3 className="bam-meny-rubrik" aria-label="Valt ämne">{amne}{bamGruppFor(amne) === 'no' ? ` — mallarna delas av ${BAM_GRUPPNAMN.no.toLowerCase()}` : ''}</h3>
      <BamMallar key={amne} s={s} amnesNamn={amne} idag={idag} kor={kor} bok={bok} passLangder={passLangder} />
    </div>
  );
}
