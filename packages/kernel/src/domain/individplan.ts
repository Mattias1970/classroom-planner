/**
 * Del 313 · Individuella planeringar. En elev kan ha en **egen plan på en lektion** (eget arbete och material att
 * förbereda). Elevens planering av ett kapitel byggs så här, lektion för lektion:
 *
 * 1. elevens egen text på lektionen,
 * 2. annars elevens grupp (gruppens eget arbete, eller gruppens nivå av klassens uppgifter),
 * 3. annars klassens ordinarie plan.
 *
 * Finns ingen text skriven för just den lektionen (varken elevens eller gruppens) står notisen om anpassad nivå
 * inom samma område som klassen. Posterna bär elevens id, aldrig namnet.
 *
 * (Ring 1, I2: ren logik.)
 */
import { amnesPlanFor, hamtaLektionsplan, lektionsNamn } from './struktur.js';
import { lektionensBam } from './bammall.js';
import { effektivaNivaer } from './lektionskort.js';
import { elevensGrupper, gruppensArbete, gruppensBam, gruppensNiva, gruppensTidslinje, hamtaGruppLektion, type GruppPlanering, type GruppPlanLektion } from './planeringsgrupp.js';
import type { BamDel, ElevLektion, Struktur } from './typer.js';

/** Notisen på lektioner utan individuell plan. */
export const ANPASSAD_NOTIS = 'Anpassad nivå inom samma område som klassen.';

const har = (x: string | undefined | null): x is string => x !== undefined && x !== null && x.trim() !== '' && x.trim() !== '—';

/** Elevens egen plan på en lektion, eller null. */
export function hamtaElevLektion(s: Struktur, elevId: string, amneId: string, nyckel: string): ElevLektion | null {
  return (s.elevLektioner ?? []).find((x) => x.elevId === elevId && x.amneId === amneId && x.nyckel === nyckel) ?? null;
}

/**
 * Sätter elevens eget arbete och/eller material på en lektion. `undefined` lämnar fältet som det är, `null`
 * (eller tom text) tar bort det — eleven följer då sin grupp eller klassen igen.
 */
export function sattElevLektion(s: Struktur, v: { elevId: string; amneId: string; nyckel: string; arbete?: string | null; material?: string | null }): Struktur {
  const elev = s.elever.find((e) => e.id === v.elevId);
  const amne = s.amnen.find((a) => a.id === v.amneId);
  if (elev === undefined) throw new Error('Eleven finns inte.');
  if (amne === undefined || amne.klassId !== elev.klassId) throw new Error('Ämnet hör inte till elevens klass.');
  const gammal = hamtaElevLektion(s, v.elevId, v.amneId, v.nyckel);
  const arbete = v.arbete === undefined ? gammal?.arbete : har(v.arbete) ? v.arbete.trim() : undefined;
  const material = v.material === undefined ? gammal?.material : har(v.material) ? v.material.trim() : undefined;
  const ovriga = (s.elevLektioner ?? []).filter((x) => x !== gammal);
  if (arbete === undefined && material === undefined) return { ...s, elevLektioner: ovriga };
  return { ...s, elevLektioner: [...ovriga, { elevId: v.elevId, amneId: v.amneId, nyckel: v.nyckel, ...(arbete !== undefined ? { arbete } : {}), ...(material !== undefined ? { material } : {}) }] };
}

/** Eleverna i ämnets klass som har någon egen plan i ämnet (elev-id:n). */
export function eleverMedEgenPlan(s: Struktur, amneId: string): string[] {
  return [...new Set((s.elevLektioner ?? []).filter((x) => x.amneId === amneId).map((x) => x.elevId))];
}

export interface ElevensLektion {
  arbete: string;
  /** Klassens (eller gruppens övriga) innehåll som extra, eller null. */
  extra: string | null;
  material: string | null;
  /** Filmen i stället för genomgången (gruppens), eller null. */
  film: string | null;
  /** Varifrån planen kommer. */
  kalla: 'elev' | 'grupp' | 'klassen';
  /** Gruppens namn när planen kommer från en grupp. */
  grupp: string | null;
  /** Notisen om anpassad nivå — när ingen text är skriven för just den här lektionen. */
  notis: string | null;
  /** Delarna som gäller eleven (gruppens BAM eller klassens) — undefined = appens standard. */
  delar: BamDel[] | undefined;
  bamKalla: 'egen' | 'gruppmall' | 'klassen';
}

/** Elevens plan på en lektion i ämnets planering (raden `index`). null när raden inte finns. */
export function elevensLektion(s: Struktur, elevId: string, amneId: string, index: number, idag?: string): ElevensLektion | null {
  const amne = s.amnen.find((a) => a.id === amneId);
  const bok = s.bocker.find((b) => b.id === amne?.bokId);
  const r = amnesPlanFor(s, amneId, idag, false)?.a[index];
  if (amne === undefined || bok === undefined || r === undefined) return null;
  const lp = hamtaLektionsplan(s, amneId, index);
  const nyckel = r.nyckel ?? `i:${index}`;
  const nivaer = effektivaNivaer(r.lektion, lp);
  const klassens = lektionensBam(s, amne.namn, r.datum, r.lektion.typ, lp?.bam, { bokId: bok.id, kapitel: r.kapitel, avsnitt: r.lektion.avsnitt });
  const klassArbete = gruppensArbete(undefined, nivaer, bok.nivaer, 'ordinarie').arbete;
  const el = hamtaElevLektion(s, elevId, amneId, nyckel);
  const g = elevensGrupper(s, elevId, amneId)[0];
  const gl = g === undefined ? null : hamtaGruppLektion(s, g.id, amneId, nyckel);
  const gb = g === undefined ? null : gruppensBam(s, g, amne, { datum: r.datum, nyckel, typ: r.lektion.typ }, klassens);
  const bam = { delar: gb?.delar ?? klassens.delar, bamKalla: gb?.kalla ?? 'klassen' as const, film: gb?.film ?? null };
  const material = el?.material ?? gl?.material ?? null;
  if (har(el?.arbete)) return { arbete: el.arbete.trim(), extra: klassArbete === '' ? null : klassArbete, material, kalla: 'elev', grupp: g?.namn ?? null, notis: null, ...bam };
  if (g !== undefined) {
    const arb = gruppensArbete(gl?.arbete, nivaer, bok.nivaer, gruppensNiva(g));
    return { arbete: arb.arbete, extra: arb.extra, material, kalla: 'grupp', grupp: g.namn, notis: arb.egen ? null : ANPASSAD_NOTIS, ...bam };
  }
  return { arbete: klassArbete, extra: null, material, kalla: 'klassen', grupp: null, notis: ANPASSAD_NOTIS, ...bam };
}

/**
 * Elevens planering av ett kapitel — samma form som gruppens planering, så att samma Word-dokument används.
 * `grupp` är elevens namn. null när ämnet saknar bok eller planering av kapitlet, eller eleven inte går i klassen.
 */
export function elevensPlanering(s: Struktur, elevId: string, amneId: string, kapitel: number, idag?: string): GruppPlanering | null {
  const elev = s.elever.find((e) => e.id === elevId);
  const amne = s.amnen.find((a) => a.id === amneId);
  const bok = s.bocker.find((b) => b.id === amne?.bokId);
  const klass = s.klasser.find((k) => k.id === amne?.klassId);
  const plan = amnesPlanFor(s, amneId, idag, false)?.a;
  const kap = bok?.kapitel.find((k) => k.nr === kapitel);
  if (elev === undefined || amne === undefined || bok === undefined || klass === undefined || plan === undefined || kap === undefined || elev.klassId !== amne.klassId) return null;
  const lektioner: GruppPlanLektion[] = [];
  plan.forEach((r, i) => {
    if (r.kapitel !== kapitel || r.datum === null) return;
    const e = elevensLektion(s, elevId, amneId, i, idag);
    if (e === null) return;
    const lp = hamtaLektionsplan(s, amneId, i);
    const tider = r.start === null || r.slutTid === null ? [] : gruppensTidslinje(r.lektion, r.start, r.slutTid, e).map((x) => `${x.start}–${x.slut} ${x.namn}`);
    lektioner.push({
      datum: r.datum, start: r.start, slut: r.slutTid, namn: `${lektionsNamn(r.lektion, lp).replace(/^🧪\s*/u, '')}${r.lektion.del > 1 ? ` · del ${r.lektion.del}` : ''}`,
      arbete: e.arbete !== '' ? e.arbete : 'Samma arbete som klassen', egen: e.kalla === 'elev', extra: e.extra, tider, bamKalla: e.bamKalla, klassensTider: null,
      material: e.material, film: e.film, notis: e.notis,
    });
  });
  if (lektioner.length === 0) return null;
  return {
    amne: amne.namn, klass: klass.namn, grupp: elev.namn, bok: bok.titel, kapitelNr: kap.nr, kapitelNamn: kap.namn,
    mal: (kap.mal ?? []).filter((x) => x.trim() !== ''), begrepp: kap.begreppslista, lektioner,
  };
}
