/**
 * Del 285 · Stöd i studion: vissa elever arbetar i studion en del av vissa lektioner. Varje post säger vilket
 * pass i ämnets schema det gäller (veckodag och passets starttid), mellan vilka klockslag under passet, vilka
 * elever, och — om läraren vill — från och till vilket datum.
 *
 * Posten bär elevernas id, aldrig deras namn. Mobilvyn visar stödet när lektionen börjar.
 */
import { elevIKlassen, nyttId } from './struktur.js';
import type { Struktur } from './typer.js';

export interface StudioStod {
  id: string;
  amneId: string;
  elevIds: string[];
  /** Passet i ämnets schema: veckodag (1 = måndag) och passets starttid. */
  dag: number;
  start: string;
  /** Tiden i studion under passet, 'HH:MM'. */
  fran: string;
  till: string;
  /** Gäller från och med / till och med de här datumen (utelämnat = hela läsåret). */
  franDatum?: string;
  tillDatum?: string;
  anteckning?: string;
}

const TID = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const DAGAR = ['', 'mån', 'tis', 'ons', 'tors', 'fre', 'lör', 'sön'];

/** Ämnets pass i schemat (båda gruppernas i ett halvklassämne), utan dubbletter, i veckoordning. */
export function studioPass(s: Struktur, amneId: string): Array<{ dag: number; start: string; slut: string }> {
  const amne = s.amnen.find((a) => a.id === amneId);
  if (amne === undefined) return [];
  const alla = [...amne.schema, ...(amne.schemaB ?? [])];
  const unika = new Map(alla.map((p) => [`${p.dag}|${p.start}`, { dag: p.dag, start: p.start, slut: p.slut }]));
  return [...unika.values()].sort((a, b) => a.dag - b.dag || a.start.localeCompare(b.start));
}

/** 'mån 10:50–12:00'. */
export function studioPassText(p: { dag: number; start: string; slut: string }): string {
  return `${DAGAR[p.dag] ?? `dag ${p.dag}`} ${p.start}–${p.slut}`;
}

/** Ämnets poster, i veckoordning. */
export function amnetsStudioStod(s: Struktur, amneId: string): StudioStod[] {
  return (s.studioStod ?? []).filter((x) => x.amneId === amneId).sort((a, b) => a.dag - b.dag || a.start.localeCompare(b.start) || a.fran.localeCompare(b.fran) || a.id.localeCompare(b.id));
}

/**
 * Sparar en post (ny utan id, annars ändrad). Kastar ett fel med en förklaring när något inte stämmer: passet finns
 * inte i ämnets schema, tiderna ligger utanför passet eller i fel ordning, eller ingen elev är vald.
 */
export function sparaStudioStod(s: Struktur, post: Omit<StudioStod, 'id'> & { id?: string }): { s: Struktur; id: string } {
  const amne = s.amnen.find((a) => a.id === post.amneId);
  if (amne === undefined) throw new Error('Ämnet finns inte.');
  const pass = studioPass(s, post.amneId).find((p) => p.dag === post.dag && p.start === post.start);
  if (pass === undefined) throw new Error('Passet finns inte i ämnets schema.');
  if (!TID.test(post.fran) || !TID.test(post.till)) throw new Error('Ange tiderna som TT:MM.');
  if (post.fran >= post.till) throw new Error('Sluttiden måste vara efter starttiden.');
  if (post.fran < pass.start || post.till > pass.slut) throw new Error(`Tiden i studion måste ligga inom passet ${pass.start}–${pass.slut}.`);
  const iKlassen = new Set(s.elever.filter((e) => e.klassId === amne.klassId).map((e) => e.id));
  const elevIds = [...new Set(post.elevIds)].filter((id) => iKlassen.has(id));
  if (elevIds.length === 0) throw new Error('Välj minst en elev.');
  const franDatum = post.franDatum !== undefined && post.franDatum !== '' ? post.franDatum : undefined;
  const tillDatum = post.tillDatum !== undefined && post.tillDatum !== '' ? post.tillDatum : undefined;
  if ((franDatum !== undefined && !DATUM.test(franDatum)) || (tillDatum !== undefined && !DATUM.test(tillDatum))) throw new Error('Ange datum som ÅÅÅÅ-MM-DD.');
  if (franDatum !== undefined && tillDatum !== undefined && franDatum > tillDatum) throw new Error('Till och med-datumet måste vara efter från-datumet.');
  const anteckning = post.anteckning?.trim();
  const id = post.id ?? nyttId('studio');
  const ny: StudioStod = {
    id, amneId: post.amneId, elevIds, dag: post.dag, start: post.start, fran: post.fran, till: post.till,
    ...(franDatum !== undefined ? { franDatum } : {}), ...(tillDatum !== undefined ? { tillDatum } : {}), ...(anteckning !== undefined && anteckning !== '' ? { anteckning } : {}),
  };
  const fore = s.studioStod ?? [];
  return { s: { ...s, studioStod: fore.some((x) => x.id === id) ? fore.map((x) => (x.id === id ? ny : x)) : [...fore, ny] }, id };
}

export function taBortStudioStod(s: Struktur, id: string): Struktur {
  const kvar = (s.studioStod ?? []).filter((x) => x.id !== id);
  return kvar.length === (s.studioStod ?? []).length ? s : { ...s, studioStod: kvar };
}

/** true = postens pass finns kvar i ämnets schema (schemat kan ha ändrats sedan posten lades in). */
export function studioStodGaller(s: Struktur, post: StudioStod): boolean {
  return studioPass(s, post.amneId).some((p) => p.dag === post.dag && p.start === post.start && post.fran >= p.start && post.till <= p.slut);
}

export interface StudioPaPass { id: string; fran: string; till: string; anteckning: string | null; elever: Array<{ elevId: string; namn: string }> }

/**
 * Stödet i studion på ett visst pass: posterna för passets veckodag och starttid som gäller datumet, med eleverna
 * som har passet (i ett halvklasspass bara den gruppens elever). Poster utan elever på passet utelämnas.
 */
export function studioStodForPass(s: Struktur, amneId: string, datum: string, start: string, grupp?: 'A' | 'B'): StudioPaPass[] {
  const dag = ((new Date(`${datum}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
  const ut: StudioPaPass[] = [];
  for (const x of amnetsStudioStod(s, amneId)) {
    if (x.dag !== dag || x.start !== start) continue;
    if ((x.franDatum !== undefined && datum < x.franDatum) || (x.tillDatum !== undefined && datum > x.tillDatum)) continue;
    const elever = s.elever.filter((e) => x.elevIds.includes(e.id) && elevIKlassen(e, datum) && (grupp === undefined || e.grupp === grupp))
      .map((e) => ({ elevId: e.id, namn: e.namn })).sort((a, b) => a.namn.localeCompare(b.namn, 'sv', { numeric: true }));
    if (elever.length > 0) ut.push({ id: x.id, fran: x.fran, till: x.till, anteckning: x.anteckning ?? null, elever });
  }
  return ut.sort((a, b) => a.fran.localeCompare(b.fran) || a.till.localeCompare(b.till));
}
