/**
 * SuperTeach · Kunskapskedjan (Del 308) — samma resultat läst på tre sätt: eleven, klassen och undervisningen.
 *
 * Kedjan har tre länkar, och alla tre räknas på samma begrepp:
 *  - **På lektionen** — exit ticketen: hur mycket av lektionens nya begrepp som var rätt.
 *  - **Efter läxan** — samma begrepp i nästa läxförhör (läxförhöret direkt efter exit ticketen).
 *  - **Sitter kvar** — av begreppen som var rätt i ett läxförhör: andelen som var rätt även i nästa läxförhör.
 *
 * Kedjan finns för klassen, för varje elev och för varje lektion, så att de läses på samma sätt. Lektionerna bedöms
 * med lärarens nivåer (Mycket bra = alla minst 70 % på exit ticketen, Utmärkt = mer än hälften 90 % eller mer och
 * ingen under 70 %) och jämfört med vanligt (varje elevs resultat mot elevens eget snitt på övriga exit tickets).
 *
 * Allt här beskriver resultaten — varför ett mönster uppstår följs upp med eleven. Ett saknat förhör betyder inte
 * frånvaro, och 90 % / 70 % är förhörsgränser, inte betyg. (Ring 1, I2: ingen fetch/DOM/lagring.)
 */
import { elevernaIKlassen } from './struktur.js';
import { dashboardResultat, SOCRATIVE_KALLOR, trendKluster, type DashboardFilter, type Kluster } from './dashboard.js';
import { begreppUrFacit, kravFor, resultatProcent, type FragaSvar, type Resultat, type ResultatKalla } from './resultat.js';
import { arBildfraga, begreppsnyckel, fragenyckel } from './fragaidentitet.js';
import { koderForProv } from './delkapitelkoder.js';
import type { Elev, Struktur } from './typer.js';

// ── Gränser ────────────────────────────────────────────────────────────────

/** Förhörsgränserna som ringarna visar: exit ticket 70 %, läxförhör 90 %. */
export const KEDJA_GRANS = { lektion: kravFor('socrative-exit') ?? 70, laxa: kravFor('socrative-laxforhor') ?? 90 } as const;
/** Minst så många gemensamma begrepp för att en exit ticket och nästa läxförhör ska jämföras. */
export const KEDJA_MIN_GEMENSAMMA = 3;
/** ±5 procentenheter mot elevernas egna snitt = som vanligt. */
export const LEKTION_VANLIGT_PE = 5;
/** Två förhör med samma quiz inom så många dagar är samma tillfälle (halvklass A och B). */
const HALVKLASS_DAGAR = 7;
/** Mindre underlag än så räknas som litet underlag för en elev. */
export const KEDJA_LITET_UNDERLAG = { laxforhor: 2, exit: 2 } as const;
/** Så många begrepp som blivit fel igen efter att ha varit rätt ger en etikett. */
export const TAPPAT_IGEN_OBS = 5;
/** Kvartilerna som ringarna markerar. */
export const RING_KVARTILER = [0, 25, 50, 75] as const;

// ── Typer ──────────────────────────────────────────────────────────────────

/** De tre länkarna. null = inget underlag. */
export interface KedjaVarden {
  /** Exit ticketens resultat på de begrepp som också fanns i nästa läxförhör. */
  lektion: number | null;
  /** Nästa läxförhörs resultat på samma begrepp. */
  laxa: number | null;
  /** Andel av rätta begrepp i ett läxförhör som var rätt även i nästa. */
  minne: number | null;
  /** Antal par exit ticket → läxförhör (per elev). */
  antalPar: number;
  /** Antal begrepp som jämförts mellan två läxförhör. */
  antalMinne: number;
  /** Andel av paren där eleven nådde 90 % på läxbegreppen. */
  andel90: number | null;
}

export interface KedjaMonster { ton: 'bra' | 'obs' | 'neutral'; text: string }
export interface KedjaFokus { rubrik: string; underlag: string; lararen: string; foljsUpp: string }

/** Ett begrepp i begreppskartan. `grupp` pekar på `Kunskapskedja.grupper`. */
export interface KedjaBegrepp { nyckel: string; text: string; grupp: number }
export interface KedjaGrupp { amneId?: string; kod: string; namn: string }
/** r = rätt i senaste försöket, f = fel i senaste försöket, t = fel igen efter att ha varit rätt, o = inte testat. */
export type BegreppStatus = 'r' | 'f' | 't' | 'o';

export interface KedjaPunkt { datum: string; tid: string; kalla: ResultatKalla; prov: string; procent: number; rel: number }

export interface KunskapsElev {
  elev: Elev;
  kluster: Kluster | null;
  exit: { snitt: number | null; antal: number; andel70: number | null; senasteDatum: string | null };
  laxforhor: { snitt: number | null; antal: number; senaste: { procent: number; datum: string; prov: string; amneId?: string } | null };
  kedja: KedjaVarden;
  /** Nästa läxförhör minus exit ticketen, samma begrepp (procentenheter). */
  forandring: number | null;
  /** Senaste läxans begrepp mot de äldre i samma läxförhör. `nyaRel`/`aldreRel` = mot klassens snitt. */
  nyaAldre: { nya: number; aldre: number; antal: number; nyaRel: number; aldreRel: number } | null;
  /** Begrepp som har blivit fel igen mer än en gång efter att ha varit rätt. */
  tappatIgen: number;
  /** Läxförhörens lutning mot klassens snitt, procentenheter per 30 dagar (minst sex läxförhör). */
  trend: { lutning: number; antal: number } | null;
  /** Läxförhör per veckodag (1 = måndag) mot klassens snitt. */
  veckodagar: Array<{ dag: number; rel: number; antal: number }>;
  serie: KedjaPunkt[];
  /** Status per begrepp i `Kunskapskedja.begrepp`-ordning. */
  begrepp: BegreppStatus[];
  litetUnderlag: boolean;
  monster: KedjaMonster[];
  fokus: KedjaFokus[];
}

export type LektionsNiva = 'utmarkt' | 'mycket-bra';
export type JamfortMedVanligt = 'mer' | 'som' | 'mindre';
export const LEKTIONSNIVA_NAMN: Record<LektionsNiva, string> = { utmarkt: 'Utmärkt', 'mycket-bra': 'Mycket bra' };
export const JAMFORT_NAMN: Record<JamfortMedVanligt, string> = { mer: 'Mer än vanligt', som: 'Som vanligt', mindre: 'Mindre än vanligt' };

export interface LektionsBedomning {
  nyckel: string;
  amneId?: string;
  prov: string;
  datum: string;
  /** Sista datumet när halvklasserna gjorde exit ticketen olika dagar. */
  datumTill: string;
  tid: string;
  antalFragor: number;
  antal: number;
  klassAntal: number;
  snitt: number;
  andel70: number;
  andel90: number;
  under70: number;
  /** Antal elever under 70 %, mellan 70 och 89 % och på 90 % eller mer. */
  fordelning: [number, number, number];
  niva: LektionsNiva | null;
  /** Elevernas resultat mot deras egna snitt på övriga exit tickets (procentenheter). */
  index: number | null;
  jamfort: JamfortMedVanligt | null;
  /** Läxförhöret i början av samma lektion (snitt). */
  laxforhorStart: number | null;
  /** Samma begrepp i nästa läxförhör: klassens snitt där och förändringen från exit ticketen. */
  nastaGang: { laxa: number; lektion: number; forandring: number; antal: number } | null;
  /** Samma exit ticket i en annan klass med samma ämne. */
  andraKlassen: { klassNamn: string; snitt: number } | null;
  svagaste: Array<{ text: string; procent: number }>;
  underIds: string[];
  fullaIds: string[];
}

export interface InforNastaLektion {
  lektion: LektionsBedomning;
  forvaxlas: Array<{ ratt: string; valt: string; antal: number; varandra?: boolean }>;
}

export interface Kunskapskedja {
  klass: KedjaVarden;
  /** Samma kedja i en annan klass med samma ämne och samma urval (kapitel, period). */
  andraKlassen: { klassId: string; klassNamn: string; kedja: KedjaVarden } | null;
  /** På samma exit tickets: klassens snitt minus andra klassens (procentenheter). */
  exitMotAndra: number | null;
  elever: KunskapsElev[];
  lektioner: LektionsBedomning[];
  begrepp: KedjaBegrepp[];
  grupper: KedjaGrupp[];
  /** Ämnenas namn (ämnes-id → namn) — begreppskartan visar ämnet när urvalet har flera. */
  amnesNamn: Record<string, string>;
  svarast: Array<{ text: string; procent: number; antal: number }>;
  /** Vanligaste felsvaret per begrepp. `varandra` = båda begreppen väljs i stället för det andra (antal = båda hållen). */
  forvaxlas: Array<{ ratt: string; valt: string; antal: number; varandra?: boolean }>;
  /** Läxförhör per veckodag (1 = måndag): klassens snitt. */
  veckodagar: Array<{ dag: number; snitt: number; antal: number }>;
  infor: InforNastaLektion | null;
}

// ── Hjälpare ───────────────────────────────────────────────────────────────

const snitt = (xs: readonly number[]): number | null => (xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length);
const avrunda = (x: number | null): number | null => (x === null ? null : Math.round(x * 10) / 10);
const arLaxTyp = (k: ResultatKalla) => k === 'socrative-laxforhor' || k === 'socrative-ovning';
const dagar = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const veckodag = (datum: string) => { const d = new Date(`${datum}T12:00:00Z`).getUTCDay(); return d === 0 ? 7 : d; };
const ordning = (a: { datum: string; tid: string }, b: { datum: string; tid: string }) => a.datum.localeCompare(b.datum) || a.tid.localeCompare(b.tid);
const forsta = (t: string) => (t === '' ? t : t.charAt(0).toUpperCase() + t.slice(1));

/** Begreppet en fråga prövar: det rätta svaret (Del 238). Bildfrågor hålls isär från textfrågor (Del 243). */
function begreppFor(a: FragaSvar): { nyckel: string; text: string } {
  const bild = arBildfraga(a.fraga) ? 'bild|' : '';
  const b = begreppsnyckel(a.facit);
  if (b !== null) return { nyckel: `${bild}${b}`, text: forsta(begreppUrFacit(a.facit) ?? b) };
  const f = fragenyckel(a.fraga);
  return { nyckel: `fraga|${f}`, text: a.fraga.length > 60 ? `${a.fraga.slice(0, 57)}…` : a.fraga };
}

interface ElevSvar { procent: number; resultat: Resultat; begrepp: Map<string, { ratt: number; antal: number }> }
interface Tillfalle {
  nyckel: string; kalla: ResultatKalla; prov: string; amneId?: string; rum?: string;
  datum: string; datumTill: string; tid: string; antalFragor: number;
  elever: Map<string, ElevSvar>;
  begrepp: Set<string>;
  snitt: number;
}

/** Klassens Socrative-förhör som tillfällen (halvklass A och B ihop), i tidsordning. */
function tillfallen(rs: readonly Resultat[], texter: Map<string, string>): Tillfalle[] {
  const sorterade = [...rs].sort((a, b) => a.datum.localeCompare(b.datum) || (a.tid ?? '').localeCompare(b.tid ?? ''));
  const ut: Tillfalle[] = [];
  const oppna = new Map<string, Tillfalle>();
  // Del 309 · En körning (samma förhör samma dag) hålls ihop och delas aldrig mellan två tillfällen
  const grundFor = (r: Resultat) => `${r.kalla}|${r.amneId ?? ''}|${fragenyckel(r.prov)}`;
  const korningar = new Map<string, Resultat[]>();
  for (const r of sorterade) {
    if (resultatProcent(r) === null) continue;
    const n = `${grundFor(r)}§${r.datum}`;
    korningar.set(n, [...(korningar.get(n) ?? []), r]);
  }
  for (const dagens of korningar.values()) {
    const r0 = dagens[0];
    const grund = grundFor(r0);
    let t = oppna.get(grund);
    // omtag, eller samma quiz kört igen en annan dag: någon av dagens elever finns redan i tillfället
    const omtag = t !== undefined && dagens.some((r) => t!.elever.has(r.elevId));
    if (t === undefined || omtag || dagar(t.datumTill, r0.datum) > HALVKLASS_DAGAR) {
      t = { nyckel: `${r0.datum}|${r0.tid ?? ''}|${grund}`, kalla: r0.kalla, prov: r0.prov, ...(r0.amneId !== undefined ? { amneId: r0.amneId } : {}), ...(r0.rum !== undefined ? { rum: r0.rum } : {}),
        datum: r0.datum, datumTill: r0.datum, tid: r0.tid ?? '', antalFragor: 0, elever: new Map(), begrepp: new Set(), snitt: 0 };
      oppna.set(grund, t); ut.push(t);
    }
    t.datumTill = r0.datum;
    for (const r of dagens) laggTill(t, r);
  }
  for (const t of ut) t.snitt = snitt([...t.elever.values()].map((e) => e.procent)) ?? 0;
  return ut.sort(ordning);

  function laggTill(t: Tillfalle, r: Resultat): void {
    const procent = resultatProcent(r)!;
    const begrepp = new Map<string, { ratt: number; antal: number }>();
    for (const a of r.svar ?? []) {
      if (a.ratt === null) continue;
      const b = begreppFor(a);
      if (!texter.has(b.nyckel)) texter.set(b.nyckel, b.text);
      const x = begrepp.get(b.nyckel) ?? { ratt: 0, antal: 0 };
      x.antal += 1; if (a.ratt) x.ratt += 1;
      begrepp.set(b.nyckel, x);
      t.begrepp.add(b.nyckel);
    }
    t.antalFragor = Math.max(t.antalFragor, r.svar?.length ?? 0);
    t.elever.set(r.elevId, { procent, resultat: r, begrepp });
  }
}

/** Andel rätt (0–100) på en uppsättning begrepp, eller null om eleven inte hade något av dem. */
function andelPa(e: ElevSvar, begrepp: ReadonlySet<string>): number | null {
  let r = 0; let n = 0;
  for (const b of begrepp) { const x = e.begrepp.get(b); if (x !== undefined) { r += x.ratt / x.antal; n += 1; } }
  return n === 0 ? null : (r / n) * 100;
}

interface Par { elevId: string; et: Tillfalle; lf: Tillfalle; lektion: number; laxa: number }
interface ParTillfalle { et: Tillfalle; lf: Tillfalle; gemensamma: Set<string> }

/** Varje exit ticket med läxförhöret direkt efter (samma ämne), när de har minst tre begrepp gemensamt. */
function parTillfallen(ts: readonly Tillfalle[]): ParTillfalle[] {
  const ut: ParTillfalle[] = [];
  ts.forEach((et, i) => {
    if (et.kalla !== 'socrative-exit') return;
    const lf = ts.slice(i + 1).find((t) => arLaxTyp(t.kalla) && t.amneId === et.amneId && (t.datum > et.datum || (t.datum === et.datum && t.tid > et.tid)));
    if (lf === undefined) return;
    const gemensamma = new Set([...et.begrepp].filter((b) => lf.begrepp.has(b)));
    if (gemensamma.size >= KEDJA_MIN_GEMENSAMMA) ut.push({ et, lf, gemensamma });
  });
  return ut;
}

function parFor(pt: readonly ParTillfalle[]): Par[] {
  const ut: Par[] = [];
  for (const p of pt) {
    for (const [elevId, e] of p.et.elever) {
      const l = p.lf.elever.get(elevId);
      if (l === undefined) continue;
      const a = andelPa(e, p.gemensamma); const b = andelPa(l, p.gemensamma);
      if (a !== null && b !== null) ut.push({ elevId, et: p.et, lf: p.lf, lektion: a, laxa: b });
    }
  }
  return ut;
}

/** Övergångar mellan läxförhör per elev och begrepp: kvar = rätt även nästa gång; tappadeIgen = begrepp fel igen mer än en gång. */
function minneFor(ts: readonly Tillfalle[]): Map<string, { kvar: number; antal: number; tappadeIgen: number }> {
  const forsok = new Map<string, Map<string, boolean[]>>();
  for (const t of ts) {
    if (!arLaxTyp(t.kalla)) continue;
    for (const [elevId, e] of t.elever) {
      const per = forsok.get(elevId) ?? new Map<string, boolean[]>();
      for (const [b, x] of e.begrepp) { const l = per.get(`${t.amneId ?? ''}|${b}`) ?? []; l.push(x.ratt === x.antal); per.set(`${t.amneId ?? ''}|${b}`, l); }
      forsok.set(elevId, per);
    }
  }
  const ut = new Map<string, { kvar: number; antal: number; tappadeIgen: number }>();
  for (const [elevId, per] of forsok) {
    const m = { kvar: 0, antal: 0, tappadeIgen: 0 };
    for (const seq of per.values()) {
      let tapp = 0;
      for (let i = 1; i < seq.length; i++) if (seq[i - 1]) { m.antal += 1; if (seq[i]) m.kvar += 1; else tapp += 1; }
      if (tapp >= 2) m.tappadeIgen += 1;
    }
    ut.set(elevId, m);
  }
  return ut;
}

/** Senaste läxans begrepp mot de äldre, i varje läxförhör som har minst tre nya och fyra äldre. */
function nyaOchAldre(ts: readonly Tillfalle[]): Map<string, Array<{ nya: number; aldre: number; nyaRel: number; aldreRel: number }>> {
  const ut = new Map<string, Array<{ nya: number; aldre: number; nyaRel: number; aldreRel: number }>>();
  const perAmne = new Map<string, { sedda: Set<string>; senasteEt: Set<string> | null }>();
  for (const t of ts) {
    const a = perAmne.get(t.amneId ?? '') ?? { sedda: new Set<string>(), senasteEt: null };
    perAmne.set(t.amneId ?? '', a);
    if (t.kalla === 'socrative-exit') { a.senasteEt = t.begrepp; continue; }
    if (!arLaxTyp(t.kalla)) continue;
    const nya = new Set([...t.begrepp].filter((b) => a.senasteEt !== null && a.senasteEt.has(b) && !a.sedda.has(b)));
    const aldre = new Set([...t.begrepp].filter((b) => a.sedda.has(b)));
    if (nya.size >= 3 && aldre.size >= 4) {
      const rader: Array<{ elevId: string; nya: number; aldre: number }> = [];
      for (const [elevId, e] of t.elever) {
        const n = andelPa(e, nya); const al = andelPa(e, aldre);
        if (n !== null && al !== null) rader.push({ elevId, nya: n, aldre: al });
      }
      const mn = snitt(rader.map((r) => r.nya)) ?? 0; const ma = snitt(rader.map((r) => r.aldre)) ?? 0;
      for (const r of rader) ut.set(r.elevId, [...(ut.get(r.elevId) ?? []), { nya: r.nya, aldre: r.aldre, nyaRel: r.nya - mn, aldreRel: r.aldre - ma }]);
    }
    for (const b of t.begrepp) a.sedda.add(b);
    a.senasteEt = null;
  }
  return ut;
}

function kedjaAv(par: readonly Par[], minne: Iterable<{ kvar: number; antal: number }>): KedjaVarden {
  let kvar = 0; let antal = 0;
  for (const m of minne) { kvar += m.kvar; antal += m.antal; }
  return {
    lektion: avrunda(snitt(par.map((p) => p.lektion))),
    laxa: avrunda(snitt(par.map((p) => p.laxa))),
    minne: antal === 0 ? null : avrunda((kvar / antal) * 100),
    antalPar: par.length, antalMinne: antal,
    andel90: par.length === 0 ? null : avrunda((par.filter((p) => p.laxa >= KEDJA_GRANS.laxa).length / par.length) * 100),
  };
}

const MANADER = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
/** '2026-11-13' → '13 nov'. */
export function kedjaDatum(datum: string): string {
  const m = Number(datum.slice(5, 7)); const d = Number(datum.slice(8, 10));
  return Number.isNaN(m) || Number.isNaN(d) ? datum : `${d} ${MANADER[m - 1] ?? ''}`.trim();
}
const pct = (x: number | null) => (x === null ? '–' : `${Math.round(x)} %`);
const pe = (x: number) => { const v = Math.round(x); return `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v)}`; };

/** Etiketterna för en elev — beskriver resultaten, aldrig varför. */
export function kedjaMonster(e: Omit<KunskapsElev, 'monster' | 'fokus'>, klass: KedjaVarden): KedjaMonster[] {
  if (e.litetUnderlag) return [{ ton: 'neutral', text: 'Litet underlag' }];
  const ut: KedjaMonster[] = [];
  if (e.exit.andel70 !== null && e.exit.antal >= KEDJA_LITET_UNDERLAG.exit) {
    const n70 = Math.round((e.exit.andel70 * e.exit.antal) / 100);
    if (e.exit.andel70 >= 80) ut.push({ ton: 'bra', text: `Exit ticket ≥ 70 %: ${n70} av ${e.exit.antal}` });
    else if (e.exit.andel70 <= 40) ut.push({ ton: 'obs', text: `Exit ticket ≥ 70 %: ${n70} av ${e.exit.antal}` });
  }
  if (e.kedja.antalPar >= 3 && e.forandring !== null) {
    if ((e.kedja.andel90 ?? 0) >= 75) ut.push({ ton: 'bra', text: 'Läxförhöret på godkänd nivå' });
    else if (e.forandring >= 15) ut.push({ ton: 'bra', text: `Höjer sig till läxförhöret (${pe(e.forandring)})` });
    if (e.forandring <= -5) ut.push({ ton: 'obs', text: `Lägre på läxförhöret än på exit ticketen (${pe(e.forandring)})` });
  }
  if (e.nyaAldre !== null) {
    if (e.nyaAldre.nya >= 90 && e.nyaAldre.aldre >= 90) ut.push({ ton: 'bra', text: 'Nya och äldre begrepp ≥ 90 %' });
    else if (e.nyaAldre.nyaRel - e.nyaAldre.aldreRel <= -10) ut.push({ ton: 'obs', text: 'Senaste läxans begrepp svagare än de äldre' });
  }
  if (e.kedja.antalMinne >= 40 && e.kedja.minne !== null && klass.minne !== null) {
    if (e.kedja.minne <= klass.minne - 7) ut.push({ ton: 'obs', text: 'Tappar äldre begrepp oftare än klassen' });
    else if (e.kedja.minne >= 98) ut.push({ ton: 'bra', text: 'Behåller äldre begrepp' });
  }
  if (e.tappatIgen >= TAPPAT_IGEN_OBS) ut.push({ ton: 'obs', text: `${e.tappatIgen} begrepp fel igen efter att ha varit rätt` });
  if (e.laxforhor.snitt !== null && e.laxforhor.snitt < KEDJA_GRANS.laxa) ut.push({ ton: 'obs', text: `Läxförhör ${pct(e.laxforhor.snitt)} i snitt – under ${KEDJA_GRANS.laxa} %` });
  if (e.trend !== null) {
    if (e.trend.lutning >= 8) ut.push({ ton: 'bra', text: 'Stiger jämfört med klassen' });
    else if (e.trend.lutning <= -8) ut.push({ ton: 'obs', text: 'Sjunker jämfört med klassen' });
  }
  return ut.length > 0 ? ut : [{ ton: 'neutral', text: 'Inget som sticker ut' }];
}

/**
 * Högst två fokus framåt, var och en med underlag, vad läraren gör och när det följs upp (rapportprinciperna).
 * Beskriver resultaten — orsaken följs upp med eleven.
 */
export function kedjaFokus(e: Omit<KunskapsElev, 'monster' | 'fokus'>, klass: KedjaVarden): KedjaFokus[] {
  if (e.litetUnderlag) {
    return [{ rubrik: 'Mer underlag behövs', underlag: `${e.laxforhor.antal} läxförhör och ${e.exit.antal} exit tickets i urvalet.`,
      lararen: 'Stämmer av mot närvaroregistreringen – ett saknat förhör betyder inte frånvaro.', foljsUpp: 'När eleven har gjort fler förhör.' }];
  }
  const ut: KedjaFokus[] = [];
  if (e.exit.andel70 !== null && e.exit.andel70 <= 40) {
    ut.push({ rubrik: 'Lektionens nya begrepp',
      underlag: `Exit tickets: 70 % nåddes ${Math.round((e.exit.andel70 * e.exit.antal) / 100)} av ${e.exit.antal} gånger${e.exit.senasteDatum !== null ? `, senast ${kedjaDatum(e.exit.senasteDatum)}` : ''}.`,
      lararen: 'Går igenom de nya begreppen med eleven när arbetet startar.', foljsUpp: 'Nästa exit ticket.' });
  }
  if (e.nyaAldre !== null && e.nyaAldre.nyaRel - e.nyaAldre.aldreRel <= -10) {
    ut.push({ rubrik: 'Den senaste läxans begrepp', underlag: `Läxförhören: senaste läxans begrepp ${pct(e.nyaAldre.nya)}, äldre begrepp ${pct(e.nyaAldre.aldre)}.`,
      lararen: 'Visar hur läxan kan övas med Testa dig själv-frågorna.', foljsUpp: 'Nästa läxförhör.' });
  }
  if (e.kedja.antalPar >= 3 && e.forandring !== null && e.forandring <= -5) {
    ut.push({ rubrik: 'Öva mellan lektionerna', underlag: `Samma begrepp: ${pct(e.kedja.lektion)} på exit ticketen, ${pct(e.kedja.laxa)} på nästa läxförhör (${e.kedja.antalPar} gånger).`,
      lararen: 'Ger en kort lista med lektionens begrepp att öva hemma.', foljsUpp: 'Nästa läxförhör.' });
  }
  if ((e.kedja.antalMinne >= 40 && e.kedja.minne !== null && klass.minne !== null && e.kedja.minne <= klass.minne - 7) || e.tappatIgen >= TAPPAT_IGEN_OBS) {
    ut.push({ rubrik: 'Repetera äldre begrepp',
      underlag: `${e.tappatIgen} begrepp har blivit fel igen efter att ha varit rätt. ${pct(e.kedja.minne)} av rätta begrepp var rätt även nästa gång (klassen ${pct(klass.minne)}).`,
      lararen: 'Samlar begreppen i en egen repetitionslista.', foljsUpp: 'Om två veckor.' });
  }
  if (ut.length === 0 && e.laxforhor.snitt !== null && e.laxforhor.snitt < KEDJA_GRANS.laxa && e.laxforhor.senaste !== null) {
    ut.push({ rubrik: 'Läxans begrepp', underlag: `Läxförhör ${pct(e.laxforhor.snitt)} i snitt på ${e.laxforhor.antal} läxförhör, senast ${pct(e.laxforhor.senaste.procent)} (${kedjaDatum(e.laxforhor.senaste.datum)}).`,
      lararen: 'Går igenom läxans begrepp med eleven och visar hur de kan övas.', foljsUpp: 'Nästa läxförhör.' });
  }
  if (ut.length === 0) {
    ut.push({ rubrik: 'Fortsätt som nu', underlag: `Läxförhör ${pct(e.laxforhor.snitt)} och exit tickets ${pct(e.exit.snitt)} i snitt.`,
      lararen: 'Erbjuder fördjupning, till exempel bokens svårare frågor.', foljsUpp: 'Vid nästa kapitelavslut.' });
  }
  return ut.slice(0, 2);
}

// ── Huvudfunktionen ────────────────────────────────────────────────────────

const cache = new WeakMap<Struktur, Map<string, Kunskapskedja>>();

/**
 * Kunskapskedjan för en klass med filtret (ämne, kapitel, period). Källvalet i filtret används inte: kedjan behöver
 * både exit tickets och läxförhör. `idag` avgör vilka elever som ingår i klassen.
 */
export function kunskapskedja(s: Struktur, f: DashboardFilter, idag?: string): Kunskapskedja {
  let per = cache.get(s);
  if (per === undefined) { per = new Map(); cache.set(s, per); }
  const nyckel = JSON.stringify([f.klassId, f.amneId ?? '', f.amneIds ?? null, f.kapitel ?? null, f.veckaFran ?? null, f.veckaTill ?? null, f.fran ?? null, f.till ?? null, idag ?? '']);
  const cachad = per.get(nyckel);
  if (cachad !== undefined) return cachad;
  const ut = raknaKedja(s, f, idag);
  per.set(nyckel, ut);
  return ut;
}

interface Grund { ts: Tillfalle[]; par: Par[]; pt: ParTillfalle[]; minne: Map<string, { kvar: number; antal: number; tappadeIgen: number }>; texter: Map<string, string> }

function grund(s: Struktur, f: DashboardFilter): Grund {
  const texter = new Map<string, string>();
  const rs = dashboardResultat(s, { ...f, kallor: SOCRATIVE_KALLOR });
  const ts = tillfallen(rs, texter);
  const pt = parTillfallen(ts);
  return { ts, pt, par: parFor(pt), minne: minneFor(ts), texter };
}

/** En annan klass med ett ämne som heter som klassens — samma kapitel och period jämförs. */
function andraKlass(s: Struktur, f: DashboardFilter): { klassId: string; klassNamn: string; amneId: string } | null {
  if (f.amneId === undefined || f.amneId === '') return null;
  const amne = s.amnen.find((a) => a.id === f.amneId);
  if (amne === undefined) return null;
  const kandidater = s.klasser.filter((k) => k.id !== f.klassId)
    .map((k) => ({ k, a: s.amnen.find((a) => a.klassId === k.id && a.namn.toLowerCase() === amne.namn.toLowerCase() && (amne.bokId === undefined || a.bokId === undefined || a.bokId === amne.bokId)) }))
    .filter((x): x is { k: (typeof s.klasser)[number]; a: (typeof s.amnen)[number] } => x.a !== undefined)
    .sort((a, b) => a.k.namn.localeCompare(b.k.namn, 'sv', { numeric: true }));
  const valt = kandidater.find((x) => (s.resultat ?? []).some((r) => r.amneId === x.a.id && r.kalla === 'socrative-exit'));
  return valt === undefined ? null : { klassId: valt.k.id, klassNamn: valt.k.namn, amneId: valt.a.id };
}

function raknaKedja(s: Struktur, f: DashboardFilter, idag?: string): Kunskapskedja {
  const g = grund(s, f);
  const { ts, par, pt, minne, texter } = g;
  const klass = kedjaAv(par, minne.values());

  // ── Andra klassen
  const andra = andraKlass(s, f);
  let andraKlassen: Kunskapskedja['andraKlassen'] = null;
  let andraEt = new Map<string, number>();
  if (andra !== null) {
    const ga = grund(s, { ...f, klassId: andra.klassId, amneId: andra.amneId, amneIds: undefined });
    andraKlassen = { klassId: andra.klassId, klassNamn: andra.klassNamn, kedja: kedjaAv(ga.par, ga.minne.values()) };
    andraEt = new Map(ga.ts.filter((t) => t.kalla === 'socrative-exit').map((t) => [fragenyckel(t.prov), t.snitt]));
  }
  const egnaEt = ts.filter((t) => t.kalla === 'socrative-exit');
  const gemensammaEt = egnaEt.filter((t) => andraEt.has(fragenyckel(t.prov)));
  const exitMotAndra = gemensammaEt.length === 0 ? null : avrunda(snitt(gemensammaEt.map((t) => t.snitt - andraEt.get(fragenyckel(t.prov))!)));

  // ── Begreppen och deras delkapitel (första quiz med ett enda delkapitel, annars quizets högsta)
  const forstaKod = new Map<string, string>();
  const enkelKod = new Map<string, string>();
  for (const t of ts) {
    const koder = koderForProv(t.prov, t.rum);
    for (const b of t.begrepp) {
      const k = `${t.amneId ?? ''}|${b}`;
      if (koder.length === 1 && !enkelKod.has(k)) enkelKod.set(k, koder[0]!);
      if (!forstaKod.has(k)) forstaKod.set(k, koder.length === 0 ? '' : koder[koder.length - 1]!);
    }
  }
  // Delkapitlet räknas från det första quiz som bär dess kod (inte från första gången ett av dess begrepp syntes)
  const kodForst = new Map<string, string>();
  for (const t of ts) for (const kod of koderForProv(t.prov, t.rum)) { const k = `${t.amneId ?? ''}|${kod}`; if (!kodForst.has(k)) kodForst.set(k, `${t.datum}|${t.tid}`); }
  const forstaGang = new Map<string, string>();
  for (const t of ts) for (const b of t.begrepp) { const k = `${t.amneId ?? ''}|${b}`; if (!forstaGang.has(k)) forstaGang.set(k, `${t.datum}|${t.tid}`); }
  const grupper: KedjaGrupp[] = [];
  const gruppIndex = new Map<string, number>();
  const gruppForst = new Map<number, string>();
  const begreppLista: Array<KedjaBegrepp & { amneKey: string; forst: string }> = [];
  for (const [k, forst] of forstaGang) {
    const [amneId, ...rest] = k.split('|');
    const b = rest.join('|');
    const kod = enkelKod.get(k) ?? forstaKod.get(k) ?? '';
    const gk = `${amneId}|${kod}`;
    let gi = gruppIndex.get(gk);
    if (gi === undefined) {
      gi = grupper.length;
      grupper.push({ ...(amneId !== '' ? { amneId } : {}), kod: kod === '' ? 'Övrigt' : kod, namn: delkapitelNamn(s, amneId ?? '', kod) });
      gruppIndex.set(gk, gi); gruppForst.set(gi, kodForst.get(gk) ?? forst);
    }
    if (!kodForst.has(gk) && forst < gruppForst.get(gi)!) gruppForst.set(gi, forst);
    begreppLista.push({ nyckel: b, text: texter.get(b) ?? b, grupp: gi, amneKey: amneId ?? '', forst });
  }
  // Delkapitlen i den ordning de genomförts (10.1 före 7.1 när kapitel 10 lästes först)
  const gruppOrdning = grupper.map((_, i) => i).sort((a, b) => (grupper[a]!.amneId ?? '').localeCompare(grupper[b]!.amneId ?? '') || gruppForst.get(a)!.localeCompare(gruppForst.get(b)!));
  const nyIndex = new Map(gruppOrdning.map((gamla, ny) => [gamla, ny]));
  const grupperSorterade = gruppOrdning.map((i) => grupper[i]!);
  const sorterade = begreppLista.map((b) => ({ ...b, grupp: nyIndex.get(b.grupp)! }))
    .sort((a, b) => a.grupp - b.grupp || a.text.localeCompare(b.text, 'sv'));
  const begrepp: KedjaBegrepp[] = sorterade.map(({ nyckel, text, grupp }) => ({ nyckel, text, grupp }));
  const begreppPlats = new Map(sorterade.map((b, i) => [`${b.amneKey}|${b.nyckel}`, i]));

  // ── Elevernas exit tickets: elevens eget snitt (lämna-en-ute) ger lektionens index
  const exitPerElev = new Map<string, Array<{ t: Tillfalle; procent: number }>>();
  for (const t of egnaEt) for (const [elevId, e] of t.elever) exitPerElev.set(elevId, [...(exitPerElev.get(elevId) ?? []), { t, procent: e.procent }]);

  // ── Lektionerna (exit tickets)
  const lektioner: LektionsBedomning[] = egnaEt.map((t) => {
    const varden = [...t.elever.entries()].map(([elevId, e]) => ({ elevId, procent: e.procent }));
    const under = varden.filter((v) => v.procent < KEDJA_GRANS.lektion);
    const mitt = varden.filter((v) => v.procent >= KEDJA_GRANS.lektion && v.procent < 89.5);
    const hoga = varden.filter((v) => v.procent >= 89.5);
    const andel90 = (hoga.length / varden.length) * 100;
    const niva: LektionsNiva | null = under.length === 0 ? (andel90 > 50 ? 'utmarkt' : 'mycket-bra') : null;
    const motNorm = varden.map((v) => {
      const ovriga = (exitPerElev.get(v.elevId) ?? []).filter((x) => x.t !== t && x.t.amneId === t.amneId);
      return ovriga.length === 0 ? null : v.procent - (snitt(ovriga.map((x) => x.procent)) ?? 0);
    }).filter((x): x is number => x !== null);
    const index = motNorm.length >= 3 ? avrunda(snitt(motNorm)) : null;
    const jamfort: JamfortMedVanligt | null = index === null ? null : index >= LEKTION_VANLIGT_PE ? 'mer' : index <= -LEKTION_VANLIGT_PE ? 'mindre' : 'som';
    const start = ts.filter((x) => arLaxTyp(x.kalla) && x.kalla === 'socrative-laxforhor' && x.amneId === t.amneId && x.datum >= t.datum && x.datum <= t.datumTill);
    const startElever = start.flatMap((x) => [...x.elever.values()].map((e) => e.procent));
    const p = pt.find((x) => x.et === t);
    const parHar = par.filter((x) => x.et === t);
    const perBegrepp = [...t.begrepp].map((b) => {
      let r = 0; let n = 0;
      for (const e of t.elever.values()) { const x = e.begrepp.get(b); if (x !== undefined) { r += x.ratt / x.antal; n += 1; } }
      return { text: texter.get(b) ?? b, procent: n === 0 ? 100 : (r / n) * 100, n };
    }).filter((x) => x.n >= 3).sort((a, b) => a.procent - b.procent || a.text.localeCompare(b.text, 'sv'));
    const andraSnitt = andraEt.get(fragenyckel(t.prov));
    return {
      nyckel: t.nyckel, ...(t.amneId !== undefined ? { amneId: t.amneId } : {}), prov: t.prov, datum: t.datum, datumTill: t.datumTill, tid: t.tid,
      antalFragor: t.antalFragor, antal: varden.length, klassAntal: elevernaIKlassen(s, f.klassId, t.datum).length || varden.length,
      snitt: Math.round(t.snitt * 10) / 10, andel70: Math.round(((varden.length - under.length) / varden.length) * 1000) / 10, andel90: Math.round(andel90 * 10) / 10,
      under70: under.length, fordelning: [under.length, mitt.length, hoga.length], niva, index, jamfort,
      laxforhorStart: avrunda(snitt(startElever)),
      nastaGang: p === undefined || parHar.length === 0 ? null : (() => {
        const lx = snitt(parHar.map((x) => x.laxa)) ?? 0; const le = snitt(parHar.map((x) => x.lektion)) ?? 0;
        return { laxa: Math.round(lx * 10) / 10, lektion: Math.round(le * 10) / 10, forandring: Math.round((lx - le) * 10) / 10, antal: parHar.length };
      })(),
      andraKlassen: andra !== null && andraSnitt !== undefined ? { klassNamn: andra.klassNamn, snitt: Math.round(andraSnitt * 10) / 10 } : null,
      svagaste: perBegrepp.slice(0, 3).map((x) => ({ text: x.text, procent: Math.round(x.procent) })),
      underIds: under.map((v) => v.elevId),
      fullaIds: varden.filter((v) => v.procent >= 99.5).map((v) => v.elevId),
    };
  });

  // ── Eleverna
  const kluster = new Map<string, Kluster>();
  for (const k of trendKluster(s, f)) for (const e of k.elever) kluster.set(e.id, k.kluster);
  const nyaAldre = nyaOchAldre(ts);
  const klassElever = elevernaIKlassen(s, f.klassId, idag).sort((a, b) => a.namn.localeCompare(b.namn, 'sv'));
  const elever: KunskapsElev[] = klassElever.map((elev) => {
    const mina = ts.filter((t) => t.elever.has(elev.id)).map((t) => ({ t, e: t.elever.get(elev.id)! }));
    const lf = mina.filter((x) => x.t.kalla === 'socrative-laxforhor');
    const et = mina.filter((x) => x.t.kalla === 'socrative-exit');
    const minaPar = par.filter((p) => p.elevId === elev.id);
    const m = minne.get(elev.id) ?? { kvar: 0, antal: 0, tappadeIgen: 0 };
    const kedja = kedjaAv(minaPar, [m]);
    const na = nyaAldre.get(elev.id) ?? [];
    const serie: KedjaPunkt[] = mina.filter((x) => x.t.kalla !== 'socrative-ovning').map((x) => ({ datum: x.t.datum === x.e.resultat.datum ? x.t.datum : x.e.resultat.datum, tid: x.e.resultat.tid ?? x.t.tid, kalla: x.t.kalla, prov: x.t.prov, procent: Math.round(x.e.procent * 10) / 10, rel: Math.round((x.e.procent - x.t.snitt) * 10) / 10 }));
    const lfSerie = serie.filter((p) => p.kalla === 'socrative-laxforhor');
    let trend: KunskapsElev['trend'] = null;
    if (lfSerie.length >= 6) {
      const x0 = Date.parse(lfSerie[0]!.datum);
      const xs = lfSerie.map((p) => (Date.parse(p.datum) - x0) / 86_400_000); const ys = lfSerie.map((p) => p.rel);
      const mx = snitt(xs)!; const my = snitt(ys)!;
      const namnare = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
      if (namnare > 0) trend = { lutning: Math.round((xs.reduce((a, x, i) => a + (x - mx) * (ys[i]! - my), 0) / namnare) * 30 * 10) / 10, antal: lfSerie.length };
    }
    const vd = new Map<number, number[]>();
    for (const p of lfSerie) vd.set(veckodag(p.datum), [...(vd.get(veckodag(p.datum)) ?? []), p.rel]);
    // Begreppen: status i senaste försöket
    const status: BegreppStatus[] = begrepp.map(() => 'o');
    const historik = new Map<number, boolean[]>();
    for (const x of mina) {
      for (const [b, v] of x.e.begrepp) {
        const plats = begreppPlats.get(`${x.t.amneId ?? ''}|${b}`);
        if (plats === undefined) continue;
        historik.set(plats, [...(historik.get(plats) ?? []), v.ratt === v.antal]);
      }
    }
    for (const [plats, seq] of historik) status[plats] = seq[seq.length - 1] ? 'r' : seq.slice(0, -1).some((v) => v) ? 't' : 'f';
    const sistaLf = lf[lf.length - 1];
    const sistaEt = et[et.length - 1];
    const bas: Omit<KunskapsElev, 'monster' | 'fokus'> = {
      elev, kluster: kluster.get(elev.id) ?? null,
      exit: { snitt: avrunda(snitt(et.map((x) => x.e.procent))), antal: et.length, andel70: et.length === 0 ? null : avrunda((et.filter((x) => x.e.procent >= KEDJA_GRANS.lektion).length / et.length) * 100), senasteDatum: sistaEt?.e.resultat.datum ?? null },
      laxforhor: { snitt: avrunda(snitt(lf.map((x) => x.e.procent))), antal: lf.length,
        senaste: sistaLf === undefined ? null : { procent: Math.round(sistaLf.e.procent * 10) / 10, datum: sistaLf.e.resultat.datum, prov: sistaLf.t.prov, ...(sistaLf.t.amneId !== undefined ? { amneId: sistaLf.t.amneId } : {}) } },
      kedja,
      forandring: kedja.lektion === null || kedja.laxa === null ? null : Math.round((kedja.laxa - kedja.lektion) * 10) / 10,
      nyaAldre: na.length === 0 ? null : { nya: avrunda(snitt(na.map((x) => x.nya)))!, aldre: avrunda(snitt(na.map((x) => x.aldre)))!, antal: na.length, nyaRel: avrunda(snitt(na.map((x) => x.nyaRel)))!, aldreRel: avrunda(snitt(na.map((x) => x.aldreRel)))! },
      tappatIgen: m.tappadeIgen, trend,
      veckodagar: [...vd.entries()].sort((a, b) => a[0] - b[0]).map(([dag, v]) => ({ dag, rel: Math.round((snitt(v) ?? 0) * 10) / 10, antal: v.length })),
      serie, begrepp: status,
      litetUnderlag: lf.length < KEDJA_LITET_UNDERLAG.laxforhor || et.length < KEDJA_LITET_UNDERLAG.exit,
    };
    return { ...bas, monster: kedjaMonster(bas, klass), fokus: kedjaFokus(bas, klass) };
  });

  // ── Svåraste begreppen: andel rätt i det senaste läxförhöret där begreppet fanns
  const senasteLf = new Map<string, Tillfalle>();
  for (const t of ts) if (t.kalla === 'socrative-laxforhor') for (const b of t.begrepp) senasteLf.set(`${t.amneId ?? ''}|${b}`, t);
  const iKlassen = new Set(klassElever.map((e) => e.id));
  const svarast = [...senasteLf.entries()].map(([k, t]) => {
    const b = k.slice(k.indexOf('|') + 1);
    let r = 0; let n = 0;
    for (const [elevId, e] of t.elever) { if (!iKlassen.has(elevId)) continue; const x = e.begrepp.get(b); if (x !== undefined) { r += x.ratt / x.antal; n += 1; } }
    return { text: texter.get(b) ?? b, procent: n === 0 ? 100 : Math.round((r / n) * 100), antal: n };
  }).filter((x) => x.antal >= 5 && x.procent < 100).sort((a, b) => a.procent - b.procent || a.text.localeCompare(b.text, 'sv')).slice(0, 6);

  // ── Förväxlade begrepp: det vanligaste felsvaret per begrepp
  const fel = new Map<string, Map<string, number>>();
  for (const t of ts) for (const e of t.elever.values()) for (const a of e.resultat.svar ?? []) {
    if (a.ratt !== false || a.svar.trim() === '') continue;
    const ratt = begreppsnyckel(a.facit); const valt = begreppsnyckel(a.svar);
    if (ratt === null || valt === null || ratt === valt) continue;
    const m2 = fel.get(ratt) ?? new Map<string, number>();
    m2.set(valt, (m2.get(valt) ?? 0) + 1); fel.set(ratt, m2);
  }
  const vanligast = [...fel.entries()].map(([ratt, m2]) => {
    const [valt, antal] = [...m2.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'sv'))[0]!;
    return { ratt, valt, antal };
  });
  // Väljs två begrepp i stället för varandra blir det ett par, inte två rader
  const forvaxlas: Kunskapskedja['forvaxlas'] = [];
  const tagna = new Set<string>();
  for (const x of vanligast.sort((a, b) => b.antal - a.antal || a.ratt.localeCompare(b.ratt, 'sv'))) {
    if (tagna.has(x.ratt)) continue;
    const omvant = vanligast.find((y) => y.ratt === x.valt && y.valt === x.ratt);
    if (omvant !== undefined) { tagna.add(x.valt); forvaxlas.push({ ratt: texter.get(x.ratt) ?? forsta(x.ratt), valt: texter.get(x.valt) ?? forsta(x.valt), antal: x.antal + omvant.antal, varandra: true }); }
    else forvaxlas.push({ ratt: texter.get(x.ratt) ?? forsta(x.ratt), valt: texter.get(x.valt) ?? forsta(x.valt), antal: x.antal });
    tagna.add(x.ratt);
  }
  const forvaxlasUrval = forvaxlas.filter((x) => x.antal >= 3).sort((a, b) => b.antal - a.antal || a.ratt.localeCompare(b.ratt, 'sv')).slice(0, 6);

  // ── Läxförhör per veckodag
  const vd = new Map<number, number[]>();
  for (const t of ts) if (t.kalla === 'socrative-laxforhor') vd.set(veckodag(t.datum), [...(vd.get(veckodag(t.datum)) ?? []), t.snitt]);
  const veckodagar = [...vd.entries()].sort((a, b) => a[0] - b[0]).map(([dag, v]) => ({ dag, snitt: Math.round((snitt(v) ?? 0) * 10) / 10, antal: v.length }));

  // ── Inför nästa lektion: den senaste exit ticketen
  const sista = lektioner[lektioner.length - 1];
  const infor: InforNastaLektion | null = sista === undefined ? null : {
    lektion: sista,
    forvaxlas: forvaxlasUrval.filter((x) => sista.svagaste.some((v) => [x.ratt, x.valt].some((t) => t.toLowerCase() === v.text.toLowerCase()))),
  };

  const amnesNamn = Object.fromEntries(s.amnen.filter((a) => grupperSorterade.some((g) => g.amneId === a.id)).map((a) => [a.id, a.namn]));
  return { klass, andraKlassen, exitMotAndra, elever, lektioner, begrepp, grupper: grupperSorterade, amnesNamn, svarast, forvaxlas: forvaxlasUrval, veckodagar, infor };
}

/** Delkapitlets namn ur ämnets bok ('7.3' → 'Lukt, smak och känsel'), annars tomt. */
function delkapitelNamn(s: Struktur, amneId: string, kod: string): string {
  if (kod === '') return '';
  const amne = s.amnen.find((a) => a.id === amneId);
  const bok = s.bocker.find((b) => b.id === amne?.bokId);
  const [kap] = kod.split('.');
  const kapitel = bok?.kapitel.find((k) => String(k.nr) === kap);
  const nr = Number(kod.split('.')[1]);
  return kapitel?.delkapitel.find((d) => d.kod === kod)?.namn ?? kapitel?.delkapitel[nr - 1]?.namn ?? '';
}

/**
 * En mening om klassens kedja och stödtexten under den. Med en annan klass med samma ämne jämförs exit tickets
 * (samma quiz) och förändringen till nästa läxförhör; annars beskrivs klassens egen kedja. null = inget underlag.
 */
export function kedjaInsikt(k: Kunskapskedja, klassNamn: string): { rubrik: string; stod: string } | null {
  const { lektion, laxa, minne, antalPar } = k.klass;
  if (antalPar === 0 || lektion === null || laxa === null) return null;
  const vinst = laxa - lektion;
  const a = k.andraKlassen;
  if (a !== null && k.exitMotAndra !== null && a.kedja.lektion !== null && a.kedja.laxa !== null) {
    const d = k.exitMotAndra;
    const vinstA = a.kedja.laxa - a.kedja.lektion;
    const forsta = Math.abs(d) <= 3 ? `Lär sig lika mycket på lektionerna som ${a.klassNamn}` : d > 0 ? `Lär sig mer på lektionerna än ${a.klassNamn}` : `Lär sig mindre på lektionerna än ${a.klassNamn}`;
    const andra = vinst - vinstA >= 3 ? ' – och ökar mer efter läxan.' : vinst - vinstA <= -3 ? ' – men ökar mindre efter läxan.' : '.';
    return {
      rubrik: `${forsta}${andra}`,
      stod: Math.round(d) === 0
        ? `På samma exit tickets ligger ${klassNamn} och ${a.klassNamn} lika. Från exit ticket till nästa läxförhör ändras ${klassNamn} ${pe(vinst)} procentenheter på samma begrepp, ${a.klassNamn} ${pe(vinstA)}.`
        : `På samma exit tickets ligger ${klassNamn} ${Math.abs(Math.round(d))} ${Math.abs(Math.round(d)) === 1 ? 'procentenhet' : 'procentenheter'} ${d >= 0 ? 'över' : 'under'} ${a.klassNamn}. Från exit ticket till nästa läxförhör ändras ${klassNamn} ${pe(vinst)} procentenheter på samma begrepp, ${a.klassNamn} ${pe(vinstA)}.`,
    };
  }
  return {
    rubrik: vinst >= 5 ? 'Resultaten stiger från exit ticket till läxförhör på samma begrepp.' : vinst <= -5 ? 'Resultaten sjunker från exit ticket till läxförhör på samma begrepp.' : 'Resultaten ligger kvar från exit ticket till läxförhör på samma begrepp.',
    stod: `Exit ticket ${pct(lektion)} → nästa läxförhör ${pct(laxa)} på samma begrepp (${antalPar} jämförelser).${minne !== null ? ` ${pct(minne)} av rätta begrepp var rätt även i läxförhöret därefter.` : ''}`,
  };
}
