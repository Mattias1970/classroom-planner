/**
 * Del 319 · Magmas Progression — vilka kunskaper eleven klarar och vilka som är utvecklingsområden
 * (Ring 1, I2: ingen fetch/DOM/lagring).
 *
 * Underlaget är Progression-matrisen i Magma (rad = elev, kolumn = kunskap) med Magmas färger.
 * Läraren beslutade 9 december 2026 att kunskaper och utvecklingsområden ska tas därifrån — inte räknas
 * ur enskilda uppgifter. Varje hämtning sparas som en ögonblicksbild per klass och datum, så att elevens
 * egen utveckling kan jämföras mellan hämtningarna.
 *
 * Färgerna (Magmas, tolkningen är ungefärlig):
 *   G mörkgrön = klarar bra · g ljusgrön = på väg · Y gul = osäker · r ljusröd = svårigheter ·
 *   R röd = stora svårigheter · - grå = ej arbetat med (saknat underlag — redovisas separat, aldrig som "klarar").
 *
 * Texterna beskriver färgerna med datum och källa och drar inga slutsatser om orsaker.
 */
import { elevernaIKlassen } from './struktur.js';
import { datumText } from './samtalsperiod.js';
import { magmaAnalys, type MagmaKategori, type MagmaValbarTyp } from './magmaprov.js';
import type { FragaSvar } from './resultat.js';

export type ProgressionKod = 'G' | 'g' | 'Y' | 'r' | 'R' | '-';
export const PROGRESSION_KODER: ProgressionKod[] = ['G', 'g', 'Y', 'r', 'R', '-'];
export const PROGRESSION_FARG: Record<ProgressionKod, string> = { G: 'Mörkgrön', g: 'Ljusgrön', Y: 'Gul', r: 'Ljusröd', R: 'Röd', '-': 'Grå' };
export const PROGRESSION_TOLKNING: Record<ProgressionKod, string> = {
  G: 'Klarar bra', g: 'På väg', Y: 'Osäker', r: 'Svårigheter', R: 'Stora svårigheter', '-': 'Ej arbetat med',
};
/** Poäng för sortering och jämförelse mellan hämtningar; grått saknar värde. */
export const PROGRESSION_POANG: Record<ProgressionKod, number | null> = { G: 4, g: 3, Y: 2, r: 1, R: 0, '-': null };
/** Gult, ljusrött och rött är utvecklingsområden. */
export const UTVECKLA_KODER: ProgressionKod[] = ['R', 'r', 'Y'];

export interface ProgressionKunskap { omrade: string; kunskap: string; }

/** En hämtning av Progression för en klass: kunskaperna i Magmas ordning och en kodsträng per elev (ett tecken per kunskap). */
export interface MagmaProgression {
  klassId: string;
  /** Hämtningsdatum YYYY-MM-DD. */
  datum: string;
  kunskaper: ProgressionKunskap[];
  /** elevId → kodsträng, t.ex. 'GG-YR…' (samma längd som kunskaper). */
  elever: Record<string, string>;
}

const FARGNAMN: Record<string, ProgressionKod> = {
  'mörkgrön': 'G', 'morkgron': 'G', 'ljusgrön': 'g', 'ljusgron': 'g', 'gul': 'Y', 'ljusröd': 'r', 'ljusrod': 'r', 'röd': 'R', 'rod': 'R', 'grå': '-', 'gra': '-',
};

/** Koden ur färgnamnet (tål ändrad skiftläge) eller ur koden; null när inget går att tolka. */
export function tolkaProgressionKod(kod: unknown, farg?: unknown): ProgressionKod | null {
  const f = typeof farg === 'string' ? farg.trim().toLowerCase() : '';
  if (f !== '' && FARGNAMN[f] !== undefined) return FARGNAMN[f];
  const k = typeof kod === 'string' ? kod.trim() : '';
  return (PROGRESSION_KODER as string[]).includes(k) ? (k as ProgressionKod) : null;
}

interface MedProgression { magmaProgression?: MagmaProgression[]; }

/** Sparar en hämtning; en tidigare hämtning för samma klass och datum ersätts. */
export function sparaMagmaProgression<S extends MedProgression>(s: S, post: MagmaProgression): S {
  const kvar = (s.magmaProgression ?? []).filter((p) => !(p.klassId === post.klassId && p.datum === post.datum));
  return { ...s, magmaProgression: [...kvar, post] };
}

/** Klassens hämtningar, äldst först. */
export function progressionerForKlass(s: MedProgression, klassId: string): MagmaProgression[] {
  return (s.magmaProgression ?? []).filter((p) => p.klassId === klassId).sort((a, b) => a.datum.localeCompare(b.datum));
}

function kodFor(post: MagmaProgression, elevId: string, i: number): ProgressionKod {
  const k = (post.elever[elevId] ?? '')[i];
  return k !== undefined && (PROGRESSION_KODER as string[]).includes(k) ? (k as ProgressionKod) : '-';
}

const nyckelFor = (k: ProgressionKunskap) => `${k.omrade}|${k.kunskap}`;

// ── Elevens kunskapsbild ──────────────────────────────────────────────────────

export interface KunskapRad extends ProgressionKunskap { kod: ProgressionKod; }
export interface KunskapAndring extends KunskapRad { fore: ProgressionKod; }

export interface OmradeSummering { omrade: string; klararBra: number; paVag: number; utveckla: number; medFarg: number; }

export interface ElevKunskapsbild {
  elevId: string;
  namn: string;
  datum: string;
  totalt: number;
  /** Kunskaper med färg (inte grå). */
  medFarg: number;
  klararBra: KunskapRad[];
  paVag: KunskapRad[];
  /** Röda först, sedan ljusröda och gula. */
  utveckla: KunskapRad[];
  /** Grå för eleven men klassen har arbetat med dem (minst hälften av klassen har färg). */
  saknarUnderlag: KunskapRad[];
  /** Högst två utvecklingsområden att börja med. */
  fokus: KunskapRad[];
  perOmrade: OmradeSummering[];
  /** Jämförelse med förra hämtningen; null när det inte finns någon. */
  forandring: { fran: string; battre: KunskapAndring[]; samre: KunskapAndring[] } | null;
}

/** Andelen av klassen (eleverna i hämtningen) som har färg på varje kunskap. */
function tackning(post: MagmaProgression, elevIds: string[]): number[] {
  return post.kunskaper.map((_, i) => (elevIds.length === 0 ? 0 : elevIds.filter((id) => kodFor(post, id, i) !== '-').length / elevIds.length));
}

const utvecklaOrdning = (a: KunskapRad, b: KunskapRad) => UTVECKLA_KODER.indexOf(a.kod) - UTVECKLA_KODER.indexOf(b.kod);

/**
 * Elevens kunskapsbild ur klassens senaste hämtning (eller hämtningen på `datum`). null när klassen saknar
 * hämtning eller eleven inte finns i den.
 */
export function elevKunskapsbild(
  s: MedProgression & { elever: Array<{ id: string; klassId: string; namn: string; aktiv?: boolean; startDatum?: string; slutDatum?: string }> },
  klassId: string, elevId: string, datum?: string,
): ElevKunskapsbild | null {
  const lista = progressionerForKlass(s, klassId);
  const post = datum !== undefined ? lista.find((p) => p.datum === datum) : lista[lista.length - 1];
  if (post === undefined || post.elever[elevId] === undefined) return null;
  const elev = s.elever.find((e) => e.id === elevId);
  const klassensIds = elevernaIKlassen(s, klassId).map((e) => e.id).filter((id) => post.elever[id] !== undefined);
  const tack = tackning(post, klassensIds);
  const rader: KunskapRad[] = post.kunskaper.map((k, i) => ({ ...k, kod: kodFor(post, elevId, i) }));
  const klararBra = rader.filter((r) => r.kod === 'G');
  const paVag = rader.filter((r) => r.kod === 'g');
  const utvecklaMedTack = rader.map((r, i) => ({ r, t: tack[i] })).filter((x) => UTVECKLA_KODER.includes(x.r.kod));
  // Fokus: rött före ljusrött före gult; vid lika det klassen arbetat mest med (aktuellt i undervisningen)
  const fokus = [...utvecklaMedTack].sort((a, b) => utvecklaOrdning(a.r, b.r) || b.t - a.t).slice(0, 2).map((x) => x.r);
  const utveckla = utvecklaMedTack.map((x) => x.r).sort(utvecklaOrdning);
  const saknarUnderlag = rader.filter((r, i) => r.kod === '-' && tack[i] >= 0.5);
  const omraden = [...new Set(post.kunskaper.map((k) => k.omrade))];
  const perOmrade = omraden.map((omrade) => {
    const i = rader.filter((r) => r.omrade === omrade);
    return { omrade, klararBra: i.filter((r) => r.kod === 'G').length, paVag: i.filter((r) => r.kod === 'g').length, utveckla: i.filter((r) => UTVECKLA_KODER.includes(r.kod)).length, medFarg: i.filter((r) => r.kod !== '-').length };
  }).filter((o) => o.medFarg > 0);
  // Förra hämtningen före denna där eleven finns
  const fore = lista.filter((p) => p.datum < post.datum && p.elever[elevId] !== undefined).at(-1);
  let forandring: ElevKunskapsbild['forandring'] = null;
  if (fore !== undefined) {
    const foreKod = new Map(fore.kunskaper.map((k, i) => [nyckelFor(k), kodFor(fore, elevId, i)]));
    const battre: KunskapAndring[] = []; const samre: KunskapAndring[] = [];
    for (const r of rader) {
      const f = foreKod.get(nyckelFor(r));
      if (f === undefined || f === r.kod) continue;
      const pf = PROGRESSION_POANG[f]; const pn = PROGRESSION_POANG[r.kod];
      if (pn === null) continue;
      if (pf === null || pn > pf) battre.push({ ...r, fore: f }); else if (pn < pf) samre.push({ ...r, fore: f });
    }
    forandring = { fran: fore.datum, battre, samre };
  }
  return {
    elevId, namn: elev?.namn ?? '—', datum: post.datum, totalt: rader.length, medFarg: rader.filter((r) => r.kod !== '-').length,
    klararBra, paVag, utveckla, saknarUnderlag, fokus, perOmrade, forandring,
  };
}

// ── Klassens kunskapsbild ─────────────────────────────────────────────────────

export interface KlassKunskapRad extends ProgressionKunskap {
  antal: Record<ProgressionKod, number>;
  medFarg: number;
  /** Andel av eleverna med färg som är mörk- eller ljusgröna (0–100, avrundad); null utan färg. */
  andelKlarar: number | null;
  /** Andel av eleverna med färg som är gula eller röda (0–100, avrundad); null utan färg. */
  andelUtveckla: number | null;
  /** Elever med gult eller rött, rött först. */
  utvecklaElever: Array<{ elevId: string; namn: string; kod: ProgressionKod }>;
}

export interface KlassKunskapsbild {
  klassId: string;
  datum: string;
  antalElever: number;
  /** Kunskaper som minst en fjärdedel av klassen (och minst tre elever) har färg på — det klassen har arbetat med. */
  arbetade: KlassKunskapRad[];
  /** Arbetade kunskaper där minst 80 % av eleverna med färg är gröna. */
  styrkor: KlassKunskapRad[];
  /** Arbetade kunskaper där minst 25 % av eleverna med färg är gula eller röda — flest elever först. */
  utvecklingsomraden: KlassKunskapRad[];
  /** Kunskaper som bara enstaka elever har färg på. */
  enstaka: KlassKunskapRad[];
  /** Kunskaper utan färg för någon elev. */
  ejArbetade: ProgressionKunskap[];
  /** Högst två utvecklingsområden för undervisningen. */
  fokus: KlassKunskapRad[];
  /** Elever med flest gula eller röda kunskaper (minst tre), flest först. */
  flestUtveckla: Array<{ elevId: string; namn: string; antal: number }>;
}

export const KLASS_STYRKA_GRANS = 80;
export const KLASS_UTVECKLA_GRANS = 25;

/** Klassens kunskapsbild ur senaste hämtningen (eller hämtningen på `datum`); null utan hämtning. */
export function klassKunskapsbild(
  s: MedProgression & { elever: Array<{ id: string; klassId: string; namn: string; aktiv?: boolean; startDatum?: string; slutDatum?: string }> },
  klassId: string, datum?: string,
): KlassKunskapsbild | null {
  const lista = progressionerForKlass(s, klassId);
  const post = datum !== undefined ? lista.find((p) => p.datum === datum) : lista[lista.length - 1];
  if (post === undefined) return null;
  const elever = elevernaIKlassen(s, klassId).filter((e) => post.elever[e.id] !== undefined).sort((a, b) => a.namn.localeCompare(b.namn, 'sv'));
  const rader: KlassKunskapRad[] = post.kunskaper.map((k, i) => {
    const antal: Record<ProgressionKod, number> = { G: 0, g: 0, Y: 0, r: 0, R: 0, '-': 0 };
    const utvecklaElever: KlassKunskapRad['utvecklaElever'] = [];
    for (const e of elever) {
      const kod = kodFor(post, e.id, i);
      antal[kod] += 1;
      if (UTVECKLA_KODER.includes(kod)) utvecklaElever.push({ elevId: e.id, namn: e.namn, kod });
    }
    const medFarg = elever.length - antal['-'];
    const pct = (n: number) => (medFarg > 0 ? Math.round((n / medFarg) * 100) : null);
    utvecklaElever.sort((a, b) => UTVECKLA_KODER.indexOf(a.kod) - UTVECKLA_KODER.indexOf(b.kod) || a.namn.localeCompare(b.namn, 'sv'));
    return { ...k, antal, medFarg, andelKlarar: pct(antal.G + antal.g), andelUtveckla: pct(antal.Y + antal.r + antal.R), utvecklaElever };
  });
  const minst = Math.max(3, Math.ceil(elever.length / 4));
  const arbetade = rader.filter((r) => r.medFarg >= minst);
  // Flest elever först; vid lika den högsta andelen
  const utvecklingsomraden = arbetade.filter((r) => (r.andelUtveckla ?? 0) >= KLASS_UTVECKLA_GRANS)
    .sort((a, b) => b.utvecklaElever.length - a.utvecklaElever.length || (b.andelUtveckla ?? 0) - (a.andelUtveckla ?? 0));
  const flest = elever.map((e) => ({ elevId: e.id, namn: e.namn, antal: post.kunskaper.filter((_, i) => UTVECKLA_KODER.includes(kodFor(post, e.id, i))).length }))
    .filter((x) => x.antal >= 3).sort((a, b) => b.antal - a.antal || a.namn.localeCompare(b.namn, 'sv'));
  return {
    klassId, datum: post.datum, antalElever: elever.length, arbetade,
    styrkor: arbetade.filter((r) => (r.andelKlarar ?? 0) >= KLASS_STYRKA_GRANS).sort((a, b) => (b.andelKlarar ?? 0) - (a.andelKlarar ?? 0)),
    utvecklingsomraden,
    enstaka: rader.filter((r) => r.medFarg > 0 && r.medFarg < minst),
    ejArbetade: rader.filter((r) => r.medFarg === 0).map(({ omrade, kunskap }) => ({ omrade, kunskap })),
    fokus: utvecklingsomraden.slice(0, 2),
    flestUtveckla: flest,
  };
}

// ── Testresultat i procent (Exit tickets och diagnoser) ──────────────────────

/** Provets namn i texter och tabeller: 'Kap 1 Diagnos (hela kapitlet)', 'Exit ticket 2.1a', '1.1 - 1.3 Test'. */
export function magmaEtikett(p: { etikett: string; kapitelEtikett: string }): string {
  return p.kapitelEtikett !== '' && !p.etikett.startsWith(p.kapitelEtikett) ? `${p.kapitelEtikett} ${p.etikett}` : p.etikett;
}

export interface MagmaProvProcent { prov: string; etikett: string; datum: string; kategori: MagmaKategori; procent: number; }
export interface ElevMagmaResultat {
  diagnoser: MagmaProvProcent[];
  exit: MagmaProvProcent[];
  /** Snittet av elevens exit tickets (avrundat); null utan exit tickets. */
  exitSnitt: number | null;
}

interface MinRes { elevId: string; amneId?: string; kalla: string; prov: string; datum: string; poang: number; maxPoang: number; svar?: FragaSvar[]; }
type MedResultat = { elever: Array<{ id: string; klassId: string; namn: string }>; resultat?: MinRes[]; magmaTester?: Array<{ titel: string; filnamn: string; testNyckel: string }>; magmaTyper?: Record<string, MagmaValbarTyp> };

/** Elevens Magma-resultat i procent: diagnoserna (med screeningen) och exit tickets, äldst först. Övningar ingår inte. */
export function elevMagmaResultat(s: MedResultat, klassId: string, elevId: string, amneId?: string): ElevMagmaResultat {
  const a = magmaAnalys(s, klassId, amneId, ['diagnos', 'exit']);
  const serie = a.elever.find((e) => e.elevId === elevId);
  const ut: MagmaProvProcent[] = [];
  a.prov.forEach((p, i) => {
    const v = serie?.procent[i];
    if (v !== null && v !== undefined) ut.push({ prov: p.prov, etikett: magmaEtikett(p), datum: p.datum, kategori: p.kategori, procent: Math.round(v) });
  });
  const exit = ut.filter((x) => x.kategori === 'exit');
  return {
    diagnoser: ut.filter((x) => x.kategori === 'diagnos'), exit,
    exitSnitt: exit.length > 0 ? Math.round(exit.reduce((x, y) => x + y.procent, 0) / exit.length) : null,
  };
}

// ── Texter ───────────────────────────────────────────────────────────────────

/**
 * 'a', 'a och b', 'a, b och c' — med "och N till" när listan kortas. Innehåller någon del ett kommatecken
 * ('Decimaltal på tallinjen, jämföra och avrunda decimaltal') skiljs delarna med semikolon, så att listan går att läsa.
 */
export function uppraknad(lista: string[], max = 4): string {
  if (lista.length === 0) return '';
  const visas = lista.slice(0, max);
  const rest = lista.length - visas.length;
  const sep = visas.some((x) => x.includes(',')) ? '; ' : ', ';
  if (rest > 0) return `${visas.join(sep)} och ${rest} till`;
  return visas.length === 1 ? visas[0] : `${visas.slice(0, -1).join(sep)} och ${visas[visas.length - 1]}`;
}

const smaFarg = (k: ProgressionKod) => PROGRESSION_FARG[k].toLowerCase();
const antalOrd = (n: number, en: string, flera: string) => `${n} ${n === 1 ? en : flera}`;

/** Elevens tilltalsnamn i texten: förnamnet, men hela beteckningen i anonymt läge ('Elev 07'). */
export function tilltalsnamn(namn: string): string {
  return /^Elev\s+\S+$/.test(namn.trim()) ? namn.trim() : namn.trim().split(/\s+/)[0] ?? namn;
}

function resultatRad(r: ElevMagmaResultat | null | undefined): string | null {
  if (r === null || r === undefined || (r.diagnoser.length === 0 && r.exit.length === 0)) return null;
  const delar: string[] = [];
  if (r.diagnoser.length > 0) delar.push(`diagnoser ${r.diagnoser.map((d) => `${d.etikett} ${d.procent} %`).join(', ')}`);
  if (r.exitSnitt !== null) delar.push(`exit tickets i snitt ${r.exitSnitt} % (${antalOrd(r.exit.length, 'test', 'test')})`);
  const t = delar.join('; ');
  return `Resultat i Magma: ${t}.`;
}

/**
 * Beskrivningen av elevens kunskaper, högst sju rader: underlaget, det eleven klarar, det som är på väg,
 * utvecklingsområdena med fokus, saknat underlag, testresultaten och förändringen sedan förra hämtningen.
 */
export function elevKunskapsText(bild: ElevKunskapsbild, resultat?: ElevMagmaResultat | null): string[] {
  const namn = tilltalsnamn(bild.namn);
  const rader: Array<{ text: string; prio: number }> = [];
  rader.push({ prio: 1, text: `Underlag: Magmas Progression hämtad ${datumText(bild.datum)} – ${bild.medFarg} av ${bild.totalt} kunskaper har färg för ${namn}.` });
  if (bild.medFarg === 0) {
    rader.push({ prio: 1, text: `${namn} har ännu ingen färg i Progression – det finns inget underlag om kunskaperna. Det betyder inte att något saknas, bara att det inte är prövat i Magma.` });
  } else {
    const omr = bild.perOmrade.filter((o) => o.klararBra > 0).sort((a, b) => b.klararBra - a.klararBra);
    rader.push({ prio: 1, text: bild.klararBra.length === 0
      ? `Ingen kunskap är mörkgrön ännu.`
      : `Klarar bra (mörkgrönt): ${antalOrd(bild.klararBra.length, 'kunskap', 'kunskaper')}${omr.length > 0 ? `, flest inom ${uppraknad(omr.slice(0, 3).map((o) => `${o.omrade} (${o.klararBra})`))}` : ''}.` });
    if (bild.paVag.length > 0) rader.push({ prio: 4, text: `På väg (ljusgrönt): ${uppraknad(bild.paVag.map((r) => r.kunskap))}.` });
    if (bild.utveckla.length === 0) {
      rader.push({ prio: 2, text: `Inga gula eller röda kunskaper i Progression – ${namn} klarar det som prövats hittills.` });
    } else {
      rader.push({ prio: 2, text: `Utvecklingsområden: ${uppraknad(bild.utveckla.map((r) => `${r.kunskap} (${smaFarg(r.kod)})`), 5)}.` });
      rader.push({ prio: 2, text: `Fokus framåt: ${uppraknad(bild.fokus.map((r) => r.kunskap))}.` });
    }
  }
  if (bild.saknarUnderlag.length > 0) {
    rader.push({ prio: 5, text: `Saknar underlag: ${antalOrd(bild.saknarUnderlag.length, 'kunskap', 'kunskaper')} som klassen har arbetat med är grå för ${namn} (${uppraknad(bild.saknarUnderlag.map((r) => r.kunskap), 3)}).` });
  }
  const res = resultatRad(resultat);
  if (res !== null) rader.push({ prio: 3, text: res });
  if (bild.forandring !== null && (bild.forandring.battre.length > 0 || bild.forandring.samre.length > 0)) {
    const f = bild.forandring;
    const delar: string[] = [];
    if (f.battre.length > 0) delar.push(`${antalOrd(f.battre.length, 'kunskap har', 'kunskaper har')} fått en bättre färg (${uppraknad(f.battre.map((r) => r.kunskap), 3)})`);
    if (f.samre.length > 0) delar.push(`${antalOrd(f.samre.length, 'har', 'har')} fått en sämre färg (${uppraknad(f.samre.map((r) => r.kunskap), 3)})`);
    rader.push({ prio: 3, text: `Sedan ${datumText(f.fran)}: ${delar.join(' och ')}.` });
  }
  // Högst sju rader — det minst viktiga faller bort först, ordningen behålls
  const behall = new Set([...rader].sort((a, b) => a.prio - b.prio).slice(0, 7));
  return rader.filter((r) => behall.has(r)).map((r) => r.text);
}

export interface KlassMagmaResultat { diagnoser: Array<{ etikett: string; datum: string; medel: number | null; antal: number }>; exitSnitt: number | null; antalExit: number; }

/** Klassens medel per diagnos och snittet över exit tickets (Magma), äldst först. */
export function klassMagmaResultat(s: MedResultat, klassId: string, amneId?: string): KlassMagmaResultat {
  const a = magmaAnalys(s, klassId, amneId, ['diagnos', 'exit']);
  const exit = a.prov.filter((p) => p.kategori === 'exit' && p.medel !== null);
  return {
    diagnoser: a.prov.filter((p) => p.kategori === 'diagnos').map((p) => ({ etikett: magmaEtikett(p), datum: p.datum, medel: p.medel, antal: p.antal })),
    exitSnitt: exit.length > 0 ? Math.round(exit.reduce((x, p) => x + (p.medel ?? 0), 0) / exit.length) : null,
    antalExit: exit.length,
  };
}

/** Beskrivningen av klassens kunskaper: underlag, styrkor, utvecklingsområden, fokus och testresultat. */
export function klassKunskapsText(bild: KlassKunskapsbild, klassNamn: string, resultat?: KlassMagmaResultat | null): string[] {
  const rader: string[] = [];
  rader.push(`Underlag: Magmas Progression för ${klassNamn} hämtad ${datumText(bild.datum)} – ${antalOrd(bild.antalElever, 'elev', 'elever')}, ${antalOrd(bild.arbetade.length, 'kunskap', 'kunskaper')} som klassen har arbetat med.`);
  rader.push(bild.styrkor.length === 0
    ? `Ingen kunskap är grön för minst ${KLASS_STYRKA_GRANS} % av eleverna ännu.`
    : `Klassen klarar överlag (minst ${KLASS_STYRKA_GRANS} % gröna): ${uppraknad(bild.styrkor.map((r) => r.kunskap), 5)}.`);
  if (bild.utvecklingsomraden.length === 0) {
    rader.push(`Inga kunskaper där en fjärdedel eller fler av eleverna är gula eller röda.`);
  } else {
    rader.push(`Utvecklingsområden för klassen: ${uppraknad(bild.utvecklingsomraden.map((r) => `${r.kunskap} (${antalOrd(r.utvecklaElever.length, 'elev', 'elever')})`), 5)}.`);
    rader.push(`Fokus i undervisningen: ${uppraknad(bild.fokus.map((r) => r.kunskap))}.`);
  }
  if (bild.flestUtveckla.length > 0) {
    rader.push(`Elever med flest gula eller röda kunskaper: ${uppraknad(bild.flestUtveckla.map((e) => `${e.namn} (${e.antal})`), 5)}.`);
  }
  if (resultat !== null && resultat !== undefined && (resultat.diagnoser.length > 0 || resultat.exitSnitt !== null)) {
    const d: string[] = [];
    if (resultat.diagnoser.length > 0) d.push(`diagnoser ${resultat.diagnoser.map((x) => `${x.etikett} ${x.medel ?? '—'} %`).join(', ')}`);
    if (resultat.exitSnitt !== null) d.push(`exit tickets i snitt ${resultat.exitSnitt} % (${antalOrd(resultat.antalExit, 'test', 'test')})`);
    rader.push(`Klassens medel i Magma: ${d.join('; ')}.`);
  }
  if (bild.ejArbetade.length > 0) rader.push(`Ej arbetat med i Magma ännu: ${antalOrd(bild.ejArbetade.length, 'kunskap', 'kunskaper')} (redovisas separat, inte som klarade).`);
  return rader;
}
