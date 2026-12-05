/**
 * Del 295 · Resultatens fokus: vilken klass, vilket ämne och vilket kapitel resultatvyerna (SuperTeach på datorn och
 * Resultat i mobilen) visar när de öppnas.
 *
 * Ämnet är det som är aktuellt med klassen just nu — Matematik eller det NO-ämne som läses (ett NO-ämne vars planering
 * är genomförd har inga lektioner kvar och väljs därför inte):
 *  1. lektionen som pågår eller senast började i dag (då vill man se resultaten från lektionen som just varit),
 *  2. annars nästa lektion,
 *  3. annars ämnet med de senaste resultaten.
 * Kapitlet är ämnets aktiva kapitel: kapitlet för den senaste lektionen till och med i dag.
 */
import { kalenderHandelser } from './kalender.js';
import { aktivtKapitel } from './omfang.js';
import type { Struktur } from './typer.js';

export interface ResultatFokus {
  klassId: string;
  amneId: string;
  /** Ämnets aktiva kapitel — null när ämnet saknar planering och resultaten inte bär kapitelkoder. */
  kapitel: number | null;
  /** Varför ämnet valdes: lektion nu, tidigare i dag, nästa lektion, eller de senaste resultaten. */
  varfor: 'nu' | 'idag' | 'nasta' | 'resultat';
}

/** `tid` = klockslaget 'HH:MM'. Utan `klassId` väljs också klassen (lärarens aktuella lektion). */
export function resultatFokus(s: Struktur, idag: string, tid: string, klassId?: string): ResultatFokus | null {
  const iKlassen = (h: { klassId: string; klassIds?: string[] }) => klassId === undefined || h.klassId === klassId || (h.klassIds ?? []).includes(klassId);
  const skolar = s.skolar.find((la) => la.start <= idag && idag <= la.slut) ?? s.skolar[0];
  let handelser: ReturnType<typeof kalenderHandelser> = [];
  try { handelser = skolar === undefined ? [] : kalenderHandelser(s, skolar.id, idag).filter((h) => h.amneId !== undefined && iKlassen(h)); } catch { handelser = []; }
  const klar = (h: (typeof handelser)[number], varfor: ResultatFokus['varfor']): ResultatFokus => {
    const amneId = h.amneId as string;
    let kap: number | null = null;
    try { kap = aktivtKapitel(s, amneId, idag); } catch { kap = null; }
    return { klassId: klassId ?? h.klassId, amneId, kapitel: kap ?? h.kapitel ?? null, varfor };
  };
  const borjat = handelser.filter((h) => h.datum === idag && h.start <= tid).sort((a, b) => b.start.localeCompare(a.start))[0];
  if (borjat !== undefined) return klar(borjat, tid < borjat.slut ? 'nu' : 'idag');
  const nasta = handelser.filter((h) => h.datum > idag || (h.datum === idag && h.start > tid)).sort((a, b) => a.datum.localeCompare(b.datum) || a.start.localeCompare(b.start))[0];
  if (nasta !== undefined) return klar(nasta, 'nasta');
  // Inga lektioner kvar: ämnet med de senaste resultaten
  const elevKlass = new Map(s.elever.map((e) => [e.id, e.klassId]));
  const senaste = (s.resultat ?? [])
    .filter((r) => klassId === undefined || elevKlass.get(r.elevId) === klassId)
    .filter((r) => r.amneId !== undefined && s.amnen.some((a) => a.id === r.amneId))
    .sort((a, b) => b.datum.localeCompare(a.datum))[0];
  const amneId = senaste?.amneId;
  if (senaste === undefined || amneId === undefined) return null;
  let kap: number | null = null;
  try { kap = aktivtKapitel(s, amneId, idag); } catch { kap = null; }
  return { klassId: klassId ?? elevKlass.get(senaste.elevId) ?? '', amneId, kapitel: kap, varfor: 'resultat' };
}
