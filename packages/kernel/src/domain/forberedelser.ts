/**
 * Del 313 · Veckans förberedelser: det som ska ordnas inför lektionerna måndag–fredag — gruppernas material,
 * filmer och eget arbete, elevernas egna planer, tiderna i studion och anpassningarna som gäller.
 *
 * Bygger på samma pass som mobilvyn visar, så att översikten och lektionen alltid säger samma sak.
 *
 * (Ring 1, I2: ren logik.)
 */
import { mobilDag, mobilVecka, plusDagar, veckansMandag, type MobilPass, type MobilStartuppgift } from './mobil.js';
import type { Struktur } from './typer.js';

/** Del 317 · 'utskrift' = startuppgiften som ska skrivas ut före lektionen. */
export type ForberedTyp = 'utskrift' | 'lektion' | 'grupp' | 'elev' | 'studio' | 'anpassning';
export const FORBERED_TYP_NAMN: Record<ForberedTyp, string> = { utskrift: 'Skriv ut', lektion: 'Lektionen', grupp: 'Grupp', elev: 'Egen plan', studio: 'Studio', anpassning: 'Anpassning' };

export interface ForberedElev { elevId: string; namn: string; initialer: string }
export interface ForberedPunkt {
  /** Passets nyckel + vad punkten gäller — för att kunna kryssa punkten som ordnad. */
  nyckel: string;
  typ: ForberedTyp;
  /** Gruppens namn när punkten gäller en grupp. */
  grupp: string | null;
  /** Eleverna punkten gäller (gruppens elever på passet, eller eleven själv). Vyn väljer om namn eller initialer visas. */
  elever: ForberedElev[];
  text: string;
}
export interface ForberedPass {
  nyckel: string;
  start: string; slut: string;
  amnesNamn: string; klassId: string; klassNamn: string;
  lektion: string;
  punkter: ForberedPunkt[];
}
export interface ForberedDag { datum: string; pass: ForberedPass[] }

/** Passets förberedelser. Tom lista = inget särskilt att ordna. */
export function passetsForberedelser(p: MobilPass): ForberedPunkt[] {
  const ut: ForberedPunkt[] = [];
  const elev = (e: ForberedElev): ForberedElev => ({ elevId: e.elevId, namn: e.namn, initialer: e.initialer });
  // Del 317 · Utskriften först: den måste göras före lektionen
  if (p.startuppgift !== null) ut.push({ nyckel: `${p.nyckel}|utskrift|${p.startuppgift.namn}`, typ: 'utskrift', grupp: null, elever: [], text: `Startuppgift ${p.startuppgift.namn}: ${p.startuppgift.text}` });
  // Del 314 · Materialet på lektionskortet gäller hela klassen
  if (p.material !== null) ut.push({ nyckel: `${p.nyckel}|lektion`, typ: 'lektion', grupp: 'Klassen', elever: [], text: `Material: ${p.material}` });
  for (const g of p.grupper) {
    const delar = [
      g.film !== null ? `Film i stället för genomgång: ${g.film}` : null,
      g.material !== null ? `Material: ${g.material}` : null,
      g.egetArbete ? `Arbete: ${g.arbete}` : null,
    ].filter((x): x is string => x !== null);
    if (delar.length > 0) ut.push({ nyckel: `${p.nyckel}|grupp|${g.namn}`, typ: 'grupp', grupp: g.namn, elever: g.elever.map(elev), text: delar.join(' · ') });
  }
  for (const e of p.individer) {
    const delar = [e.material !== null ? `Material: ${e.material}` : null, e.arbete !== null ? `Arbete: ${e.arbete}` : null].filter((x): x is string => x !== null);
    ut.push({ nyckel: `${p.nyckel}|elev|${e.elevId}`, typ: 'elev', grupp: null, elever: [elev(e)], text: delar.join(' · ') });
  }
  for (const x of p.studio) ut.push({ nyckel: `${p.nyckel}|studio|${x.fran}|${x.elever.map((e) => e.elevId).join(',')}`, typ: 'studio', grupp: null, elever: x.elever.map(elev), text: `Studio ${x.fran}–${x.till}${x.anteckning !== null ? ` · ${x.anteckning}` : ''}` });
  for (const a of p.anpassningar) ut.push({ nyckel: `${p.nyckel}|anpassning|${a.elevId}`, typ: 'anpassning', grupp: null, elever: [elev(a)], text: a.texter.join(' · ') });
  return ut;
}

/** Veckan som förbereds: den här veckans måndag — på lördag och söndag nästa veckas. */
export function forberedVecka(idag: string): string {
  const dag = new Date(`${idag}T12:00:00Z`).getUTCDay();
  return dag === 6 || dag === 0 ? plusDagar(veckansMandag(idag), 7) : veckansMandag(idag);
}

/** Veckans förberedelser, måndag–fredag. Dagar och pass utan något att ordna finns med (tomma), så att veckan syns hel. */
export function veckansForberedelser(s: Struktur, skolarId: string, mandag: string, idag: string): ForberedDag[] {
  return mobilVecka(s, skolarId, mandag, idag).slice(0, 5).map((d) => ({
    datum: d.datum,
    pass: d.pass.filter((p) => p.amneId !== null).map((p) => ({ nyckel: p.nyckel, start: p.start, slut: p.slut, amnesNamn: p.amnesNamn, klassId: p.klassId, klassNamn: p.klassNamn, lektion: p.lektion, punkter: passetsForberedelser(p) })),
  }));
}

/** Antalet punkter att förbereda en dag. */
export const antalForberedelser = (d: ForberedDag): number => d.pass.reduce((n, p) => n + p.punkter.length, 0);

/** Del 317 · En lektion med något att skriva ut eller förbereda: startuppgiften, lektionens och gruppernas material. */
export interface UtskriftPass {
  passNyckel: string;
  datum: string; start: string; slut: string;
  klassNamn: string; amnesNamn: string; lektion: string;
  startuppgift: MobilStartuppgift | null;
  /** Material att förbereda på lektionen: lektionskortets (grupp 'Klassen', Del 314) och gruppernas. */
  material: Array<{ grupp: string; text: string }>;
}

/** Del 317 · Dagens utskrifter, i tidsordning — tom lista när dagen inte har något att skriva ut. */
export function dagensUtskrifter(s: Struktur, skolarId: string, datum: string, idag: string): UtskriftPass[] {
  return mobilDag(s, skolarId, datum, idag)
    .map((p) => ({ passNyckel: p.nyckel, datum: p.datum, start: p.start, slut: p.slut, klassNamn: p.klassNamn, amnesNamn: p.amnesNamn, lektion: p.lektion, startuppgift: p.startuppgift,
      material: [...(p.material !== null ? [{ grupp: 'Klassen', text: p.material }] : []), ...p.grupper.filter((g) => g.material !== null).map((g) => ({ grupp: g.namn, text: g.material! }))] }))
    .filter((p) => p.startuppgift !== null || p.material.length > 0);
}
