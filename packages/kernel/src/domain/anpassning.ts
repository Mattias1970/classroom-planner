/**
 * Del 288 · Anpassningar och riskzonslarm.
 *
 * En anpassning hör till en elev och gäller ett ämne eller alla ämnen. Den läggs in i elevkortet.
 *
 * Larmet: en elev som ligger i Riskzon (Trendkluster) i ett ämne behöver en anpassning. Larmet går att
 * tysta, och en inlagd anpassning tystar det också. Kommer det sedan minst `RISKLARM_NYA_RESULTAT` nya
 * resultat utan att snittet på dem är högre än elevens snitt när larmet tystades, och eleven fortfarande
 * ligger i riskzonen, går larmet igen — med dagen då riskzonen först upptäcktes.
 *
 * ”Först upptäckt” räknas ur resultaten: dagen för det första resultatet i den sammanhängande period då
 * eleven har legat i riskzonen (samma regel som Trendkluster, räknad på resultaten fram till varje dag).
 * Ingenting om upptäckten sparas, så samma data ger alltid samma svar. Larmet beskriver resultaten —
 * det drar inga slutsatser om varför.
 */
import { KLUSTER_NAMN, elevKurva, klusterFor, provTillfallen, trendKluster } from './dashboard.js';
import { amnetGallerKlass, nyttId } from './struktur.js';
import type { Struktur } from './typer.js';

export interface Anpassning {
  id: string;
  elevId: string;
  /** Ämnet anpassningen gäller; saknas = alla ämnen. */
  amneId?: string;
  /** Vad anpassningen är, med lärarens ord. */
  text: string;
  /** Dagen anpassningen lades in (YYYY-MM-DD). */
  datum: string;
  /** Dagen anpassningen avslutades — saknas = gäller fortfarande. */
  avslutad?: string;
}

/** Ett tystat riskzonslarm: eleven, ämnet och dagen larmet tystades. */
export interface RiskTystnad { elevId: string; amneId: string; datum: string }

/** Så många nya resultat behövs efter att larmet tystades innan det kan gå igen. */
export const RISKLARM_NYA_RESULTAT = 2;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const medel = (xs: readonly number[]): number | null => (xs.length === 0 ? null : Math.round(xs.reduce((a, b) => a + b, 0) / xs.length));

// ── Anpassningar ────────────────────────────────────────────────────────────────────────────────────────

/** Lägger in en anpassning för en elev. Kastar ett förklarande fel när något saknas. */
export function laggTillAnpassning(s: Struktur, post: { elevId: string; amneId?: string; text: string; datum: string }): { s: Struktur; id: string } {
  const elev = s.elever.find((e) => e.id === post.elevId);
  if (elev === undefined) throw new Error('Eleven finns inte.');
  const text = post.text.replace(/\s+/g, ' ').trim();
  if (text === '') throw new Error('Skriv vad anpassningen är.');
  if (!ISO.test(post.datum)) throw new Error('Ange datum som ÅÅÅÅ-MM-DD.');
  if (post.amneId !== undefined) {
    const amne = s.amnen.find((a) => a.id === post.amneId);
    if (amne === undefined) throw new Error('Ämnet finns inte.');
    if (!amnetGallerKlass(amne, elev.klassId)) throw new Error(`${amne.namn} hör inte till elevens klass.`);
  }
  const id = nyttId('anp');
  const ny: Anpassning = { id, elevId: post.elevId, ...(post.amneId !== undefined ? { amneId: post.amneId } : {}), text, datum: post.datum };
  return { s: { ...s, anpassningar: [...(s.anpassningar ?? []), ny] }, id };
}

/** Avslutar en anpassning (den står kvar i elevkortet som avslutad). `datum` undefined = gäller igen. */
export function avslutaAnpassning(s: Struktur, id: string, datum: string | undefined): Struktur {
  const post = (s.anpassningar ?? []).find((a) => a.id === id);
  if (post === undefined) throw new Error('Anpassningen finns inte.');
  if (datum !== undefined && !ISO.test(datum)) throw new Error('Ange datum som ÅÅÅÅ-MM-DD.');
  if (datum !== undefined && datum < post.datum) throw new Error('Anpassningen kan inte avslutas före dagen den lades in.');
  const { avslutad: _a, ...bas } = post; void _a;
  return { ...s, anpassningar: (s.anpassningar ?? []).map((a) => (a.id === id ? { ...bas, ...(datum !== undefined ? { avslutad: datum } : {}) } : a)) };
}

export function taBortAnpassning(s: Struktur, id: string): Struktur {
  return { ...s, anpassningar: (s.anpassningar ?? []).filter((a) => a.id !== id) };
}

/** Elevens anpassningar, nyast först. Med `amneId`: de som gäller ämnet eller alla ämnen. */
export function elevensAnpassningar(s: Struktur, elevId: string, amneId?: string): Anpassning[] {
  return (s.anpassningar ?? [])
    .filter((a) => a.elevId === elevId && (amneId === undefined || a.amneId === undefined || a.amneId === amneId))
    .sort((a, b) => b.datum.localeCompare(a.datum) || a.id.localeCompare(b.id));
}

/** Anpassningen gäller den dagen. */
export const anpassningGaller = (a: Anpassning, datum: string): boolean => a.datum <= datum && (a.avslutad === undefined || a.avslutad > datum);

// ── Riskzonens historik ─────────────────────────────────────────────────────────────────────────────────

export interface RiskPeriod {
  /** Dagen för det första resultatet i den sammanhängande perioden i riskzonen — ”först upptäckt”. */
  sedan: string;
  /** Elevens resultat i ämnet, i tidsordning. */
  punkter: Array<{ datum: string; procent: number }>;
}

/**
 * Hur länge eleven har legat i riskzonen i ämnet. null = eleven ligger inte i riskzonen nu.
 * Nuläget räknas exakt som i `trendKluster`; bakåt i tiden räknas samma regel på resultaten fram till varje dag.
 */
export function riskPeriod(s: Struktur, klassId: string, amneId: string, elevId: string): RiskPeriod | null {
  const f = { klassId, amneId };
  const kurva = elevKurva(s, elevId, f);
  if (kurva.length === 0) return null;
  const lax = elevKurva(s, elevId, { ...f, kallor: ['socrative-laxforhor' as const] });
  const tillfallen = provTillfallen(s, f).filter((t) => t.krav !== null).map((t) => ({ datum: t.datum, krav: t.krav as number }));
  const gransVid = (dag: string | null) => {
    const krav = tillfallen.filter((t) => dag === null || t.datum <= dag).map((t) => t.krav);
    return krav.length > 0 ? Math.min(...krav) : 60;
  };
  const iRisk = (dag: string | null) => klusterFor(
    kurva.filter((p) => dag === null || p.datum <= dag).map((p) => p.procent),
    lax.filter((p) => dag === null || p.datum <= dag).map((p) => p.procent),
    gransVid(dag),
  ) === 'riskzon';
  if (!iRisk(null)) return null;
  const dagar = [...new Set(kurva.map((p) => p.datum))].sort();
  let sedan = dagar[dagar.length - 1];
  for (let i = dagar.length - 2; i >= 0; i--) {
    if (!iRisk(dagar[i])) break;
    sedan = dagar[i];
  }
  return { sedan, punkter: kurva.map((p) => ({ datum: p.datum, procent: p.procent })) };
}

// ── Larmet ──────────────────────────────────────────────────────────────────────────────────────────────

export type RiskLarmLage = 'ny' | 'tystad' | 'igen';

export interface RiskLarm {
  elevId: string; namn: string;
  klassId: string; klassNamn: string;
  amneId: string; amnesNamn: string;
  /** 'ny' = behöver en anpassning, 'tystad' = tystat eller anpassat och inget nytt att larma om, 'igen' = ingen förbättring sedan dess. */
  lage: RiskLarmLage;
  /** Först upptäckt: dagen eleven hamnade i riskzonen. */
  sedan: string;
  /** Elevens snitt i ämnet i procent, och antalet resultat. */
  snitt: number; antal: number;
  /** Det som tystade larmet: läraren tystade det, eller en anpassning lades in. `snitt` = elevens snitt den dagen (null = inga resultat då). */
  tystad: { datum: string; orsak: 'tystad' | 'anpassning'; snitt: number | null } | null;
  /** Resultaten efter att larmet tystades. */
  nya: { antal: number; snitt: number | null };
  /** Anpassningarna som gäller eleven i ämnet. */
  anpassningar: Anpassning[];
}

/** Larmen för en klass i ett ämne: en rad per elev i riskzonen, de som larmar först. */
export function riskLarm(s: Struktur, klassId: string, amneId: string, idag: string): RiskLarm[] {
  const klass = s.klasser.find((k) => k.id === klassId);
  const amne = s.amnen.find((a) => a.id === amneId);
  if (klass === undefined || amne === undefined) return [];
  const iRisk = trendKluster(s, { klassId, amneId }).find((g) => g.kluster === 'riskzon')?.elever ?? [];
  const ut: RiskLarm[] = [];
  for (const elev of iRisk) {
    const period = riskPeriod(s, klassId, amneId, elev.id);
    if (period === null) continue;
    const anpassningar = elevensAnpassningar(s, elev.id, amneId).filter((a) => anpassningGaller(a, idag));
    // Det senaste som tystade larmet: en tystnad under den här perioden i riskzonen, eller en anpassning som gäller
    const tystnad = (s.riskTystnader ?? []).filter((x) => x.elevId === elev.id && x.amneId === amneId && x.datum >= period.sedan).map((x) => x.datum).sort().pop();
    const anpassad = anpassningar.map((a) => a.datum).sort().pop();
    const datum = [tystnad, anpassad].filter((d): d is string => d !== undefined).sort().pop();
    const allt = period.punkter.map((p) => p.procent);
    let tystad: RiskLarm['tystad'] = null;
    let nya: RiskLarm['nya'] = { antal: 0, snitt: null };
    let lage: RiskLarmLage = 'ny';
    if (datum !== undefined) {
      const fore = period.punkter.filter((p) => p.datum <= datum).map((p) => p.procent);
      const efter = period.punkter.filter((p) => p.datum > datum).map((p) => p.procent);
      tystad = { datum, orsak: anpassad !== undefined && anpassad === datum ? 'anpassning' : 'tystad', snitt: medel(fore) };
      nya = { antal: efter.length, snitt: medel(efter) };
      lage = efter.length >= RISKLARM_NYA_RESULTAT && (tystad.snitt === null || (nya.snitt ?? 0) <= tystad.snitt) ? 'igen' : 'tystad';
    }
    ut.push({
      elevId: elev.id, namn: elev.namn, klassId, klassNamn: klass.namn, amneId, amnesNamn: amne.namn,
      lage, sedan: period.sedan, snitt: medel(allt) ?? 0, antal: allt.length, tystad, nya, anpassningar,
    });
  }
  const ordning: Record<RiskLarmLage, number> = { igen: 0, ny: 1, tystad: 2 };
  return ut.sort((a, b) => ordning[a.lage] - ordning[b.lage] || a.sedan.localeCompare(b.sedan) || a.namn.localeCompare(b.namn, 'sv', { numeric: true }));
}

/** Larmen för alla ämnen i en klass, eller — utan `klassId` — för alla klasser. */
export function allaRiskLarm(s: Struktur, idag: string, klassId?: string): RiskLarm[] {
  const ordning: Record<RiskLarmLage, number> = { igen: 0, ny: 1, tystad: 2 };
  return s.klasser.filter((k) => klassId === undefined || k.id === klassId)
    .flatMap((k) => s.amnen.filter((a) => amnetGallerKlass(a, k.id)).flatMap((a) => riskLarm(s, k.id, a.id, idag)))
    .sort((a, b) => ordning[a.lage] - ordning[b.lage] || a.klassNamn.localeCompare(b.klassNamn, 'sv', { numeric: true }) || a.amnesNamn.localeCompare(b.amnesNamn, 'sv') || a.namn.localeCompare(b.namn, 'sv', { numeric: true }));
}

const dag = (datum: string) => `${Number(datum.slice(8, 10))}/${Number(datum.slice(5, 7))}`;

/** Larmet i ord. Beskriver resultaten — drar inga slutsatser om varför. */
export function riskLarmText(l: RiskLarm): string {
  const grund = `${KLUSTER_NAMN.riskzon} i ${l.amnesNamn} · först upptäckt ${dag(l.sedan)} · snitt ${l.snitt} % på ${l.antal} resultat`;
  if (l.lage === 'ny') return `${grund}. En anpassning behövs.`;
  const t = l.tystad!;
  const hur = t.orsak === 'anpassning' ? `anpassning inlagd ${dag(t.datum)}` : `larmet tystat ${dag(t.datum)}`;
  const da = t.snitt === null ? '' : ` (${t.snitt} % ${t.orsak === 'anpassning' ? 'före anpassningen' : 'när larmet tystades'})`;
  if (l.lage === 'igen') return `Fortfarande i riskzonen i ${l.amnesNamn}. Först upptäckt ${dag(l.sedan)} · ${hur} · ${l.nya.antal} nya resultat sedan dess med snitt ${l.nya.snitt} %${da}.${t.orsak === 'anpassning' ? ' Anpassningen behöver följas upp.' : ' En anpassning behövs.'}`;
  const vantar = l.nya.antal < RISKLARM_NYA_RESULTAT
    ? `${l.nya.antal} av ${RISKLARM_NYA_RESULTAT} nya resultat sedan dess`
    : `${l.nya.antal} nya resultat sedan dess med snitt ${l.nya.snitt} %${da}`;
  return `${grund} · ${hur} · ${vantar}.`;
}

/** Tystar larmet för en elev i ett ämne från och med `datum`. En äldre tystnad för samma elev och ämne ersätts. */
export function tystaRiskLarm(s: Struktur, elevId: string, amneId: string, datum: string): Struktur {
  if (!s.elever.some((e) => e.id === elevId)) throw new Error('Eleven finns inte.');
  if (!s.amnen.some((a) => a.id === amneId)) throw new Error('Ämnet finns inte.');
  if (!ISO.test(datum)) throw new Error('Ange datum som ÅÅÅÅ-MM-DD.');
  return { ...s, riskTystnader: [...(s.riskTystnader ?? []).filter((x) => !(x.elevId === elevId && x.amneId === amneId)), { elevId, amneId, datum }] };
}

/** Slår på larmet igen: tystnaden för eleven i ämnet tas bort. */
export function aterstallRiskLarm(s: Struktur, elevId: string, amneId: string): Struktur {
  return { ...s, riskTystnader: (s.riskTystnader ?? []).filter((x) => !(x.elevId === elevId && x.amneId === amneId)) };
}
