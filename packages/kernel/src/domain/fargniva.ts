/**
 * Del 321 · Färggrupperna Grön, Blå och Röd — elevens färg, temporärt Grön, utvärderingarna och det rullande
 * 2-veckorssnittet (Ring 1, I2: ren logik).
 *
 * Lärarens regler (9 december 2026):
 *   • Alla elever är Blå om inget annat gäller. Färgen kommer ur planeringsgrupperna: en elev i en grön grupp (nivå
 *     stöd) är Grön, annars Röd i en röd grupp (nivå högre), annars Blå. En ny grupp ändrar bara de valda eleverna.
 *   • Att flyttas till Grön är temporärt. Det utvärderas varannan vecka: exit tickets sedan flytten och en checklista
 *     (startuppgifterna bedöms, pratat med eleven). Har eleven minst 70 % i snitt på exit tickets de senaste två
 *     veckorna föreslås Blå — läraren väljer "Tillbaka till Blå" eller "Två veckor till". I gruppen står eleven som
 *     "Grön (Blå)", och i den blå gruppen som "Temp Grön".
 *   • Röd nivå: snittet på exit tickets (Magma i matematik) de senaste två veckorna är över 90 %, och detsamma för
 *     delkapitel- och kapiteldiagnoserna. Visar en elev i Röd inte det ska statusen utvärderas; lever eleven inte upp
 *     till Röd nivå under två veckor ska läraren prata med eleven.
 *   • Hamnar en elev i Riskzon flyttas hen inte automatiskt: läraren pratar med eleven om hen vill flyttas till Grön och
 *     arbeta med gröna startuppgifter.
 *
 * Grafen: det rullande 2-veckorssnittet av exit tickets vid varje resultatdag, mot banden Grön (< 70 %), Blå (70–90 %)
 * och Röd (> 90 %). Är snittet i ett högre band än elevens grupp är eleven på väg upp, i ett lägre på väg ned.
 *
 * Texterna beskriver resultaten — inga orsaksslutsatser.
 */
import { elevensGrupper, gruppensNiva, klassensGrupper, automatiskaElevIds, eleverIResultatgrupp } from './planeringsgrupp.js';
import { riskPeriod } from './anpassning.js';
import { magmaKategori, magmaTyp } from './magmaprov.js';
import { resultatProcent } from './resultat.js';
import { elevernaIKlassen, nyttId } from './struktur.js';
import type { Elev, GruppNiva, PlaneringsGrupp, Struktur } from './typer.js';

export type Farg = 'gron' | 'bla' | 'rod';
export const FARG_NAMN: Record<Farg, string> = { gron: 'Grön', bla: 'Blå', rod: 'Röd' };
export const FARG_PRICK: Record<Farg, string> = { gron: '🟢', bla: '🔵', rod: '🔴' };
const RANG: Record<Farg, number> = { gron: 0, bla: 1, rod: 2 };
const NIVA_FARG: Record<GruppNiva, Farg> = { stod: 'gron', ordinarie: 'bla', hogre: 'rod' };

/** Under detta snitt (exit tickets) är bandet Grön; från och med det föreslås en temporärt Grön elev tillbaka till Blå. */
export const GRON_GRANS = 70;
/** Över detta snitt (exit tickets och diagnoser) är Röd nivå. */
export const ROD_GRANS = 90;
/** Fönstret för det rullande snittet och för utvärderingarna. */
export const FONSTER_DAGAR = 14;

/** Del 321 · En elev som flyttats till Grön — temporärt. Bär elevens id, aldrig namnet. */
export interface TempGron {
  id: string;
  elevId: string;
  klassId: string;
  /** Dagen eleven flyttades till Grön. */
  fran: string;
  /** Färgen eleven går tillbaka till. */
  grund: 'bla' | 'rod';
  /** Grupperna (röda) eleven togs ur vid flytten — eleven läggs tillbaka i dem. */
  grundGrupper?: string[];
  /** Nästa utvärdering: två veckor efter flytten, sedan två veckor efter varje "Två veckor till". */
  nasta: string;
  utvarderingar?: GronUtvardering[];
  /** Dagen eleven gick tillbaka — saknas = eleven är Grön nu. */
  avslutad?: string;
}

export type StartuppgiftBedomning = 'bra' | 'delvis' | 'inte';
export const STARTUPPGIFT_BEDOMNING_NAMN: Record<StartuppgiftBedomning, string> = { bra: 'Bra', delvis: 'Delvis', inte: 'Inte bra' };

export interface GronUtvardering {
  datum: string;
  beslut: 'tillbaka' | 'forlang';
  /** Snittet på exit tickets de senaste två veckorna (avrundat) och antalet. */
  exitSnitt: number | null;
  antalExit: number;
  startuppgifter?: StartuppgiftBedomning;
  pratat: boolean;
}

/** Läraren har pratat med en elev i Röd som inte lever upp till Röd nivå — larmet vilar i två veckor. */
export interface RodSamtal { elevId: string; amneId: string; datum: string }
/** Läraren har pratat med en elev i Riskzon som stannar i Blå — förslaget vilar i två veckor. */
export interface GronSamtal { elevId: string; datum: string }

// ── Datum ───────────────────────────────────────────────────────────────────────────────────────────────

/** Datumet `n` dagar efter (negativt: före). */
export function dagarEfter(datum: string, n: number): string {
  const [y, m, d] = datum.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
/** Antal dagar från `a` till `b`. */
export function dagarMellan(a: string, b: string): number {
  const t = (x: string) => { const [y, m, d] = x.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((t(b) - t(a)) / 86400000);
}
const medel = (xs: readonly number[]): number | null => (xs.length === 0 ? null : Math.round(xs.reduce((a, b) => a + b, 0) / xs.length));

// ── Elevens färg ────────────────────────────────────────────────────────────────────────────────────────

/** Elevens pågående temporära plats i Grön, eller null. */
export function tempGronFor(s: Struktur, elevId: string): TempGron | null {
  return (s.tempGron ?? []).find((t) => t.elevId === elevId && t.avslutad === undefined) ?? null;
}

export interface ElevensFarg {
  farg: Farg;
  /** Färgen eleven har utan den temporära platsen i Grön (Blå om inget annat gäller). */
  grund: Farg;
  /** Eleven är Grön temporärt (alla flyttar till Grön är temporära). */
  temp: TempGron | null;
  /** Etiketten i gruppen: 'Grön (Blå)', 'Blå', 'Röd'. */
  etikett: string;
}

/** Elevens färg ur grupperna: Grön före Röd före Blå. `amneId` = grupperna i ett visst ämne. */
export function elevensFarg(s: Struktur, elevId: string, amneId?: string): ElevensFarg {
  const nivaer = elevensGrupper(s, elevId, amneId).map((g) => NIVA_FARG[gruppensNiva(g)]);
  const farg: Farg = nivaer.includes('gron') ? 'gron' : nivaer.includes('rod') ? 'rod' : 'bla';
  const temp = farg === 'gron' ? tempGronFor(s, elevId) : null;
  // En elev i Grön utan sparad flytt (äldre grupper) är också temporärt Grön, med Blå som grund
  const grund: Farg = farg !== 'gron' ? farg : temp?.grund ?? (nivaer.includes('rod') ? 'rod' : 'bla');
  return { farg, grund, temp, etikett: farg === 'gron' ? `Grön (${FARG_NAMN[grund]})` : FARG_NAMN[farg] };
}

export interface FargGruppElev { elev: Elev; farg: ElevensFarg; /** Står i sin grundfärg men är temporärt Grön ("Temp Grön"). */ tempGron: boolean }
export interface FargGrupper {
  gron: FargGruppElev[];
  /** Blå: alla som inte är Röd eller Grön — och de temporärt gröna med Blå som grund, som "Temp Grön". */
  bla: FargGruppElev[];
  /** Röd — och de temporärt gröna med Röd som grund, som "Temp Grön". */
  rod: FargGruppElev[];
}

/** Klassens elever i färggrupperna (namnordning). Den blå gruppen visar de temporärt gröna som Temp Grön. */
export function fargGrupper(s: Struktur, klassId: string, amneId?: string): FargGrupper {
  const ut: FargGrupper = { gron: [], bla: [], rod: [] };
  for (const elev of elevernaIKlassen(s, klassId).sort((a, b) => a.namn.localeCompare(b.namn, 'sv'))) {
    const farg = elevensFarg(s, elev.id, amneId);
    if (farg.farg === 'gron') {
      ut.gron.push({ elev, farg, tempGron: false });
      (farg.grund === 'rod' ? ut.rod : ut.bla).push({ elev, farg, tempGron: true });
    } else (farg.farg === 'rod' ? ut.rod : ut.bla).push({ elev, farg, tempGron: false });
  }
  return ut;
}

// ── Flytta till Grön och tillbaka ───────────────────────────────────────────────────────────────────────

/** Klassens gröna grupp att flytta till: den som brukar ta emot (Riskzon-gruppen), annars den första gröna. */
export function klassensGronaGrupp(s: Struktur, klassId: string): PlaneringsGrupp | null {
  const grona = klassensGrupper(s, klassId).filter((g) => gruppensNiva(g) === 'stod');
  return grona.find((g) => g.automatisk === 'riskzon') ?? grona[0] ?? null;
}

/**
 * Flyttar eleven till en grön grupp — temporärt, med utvärdering om två veckor. Saknar klassen en grön grupp skapas
 * "Grön". Eleven tas ur röda grupper (och läggs tillbaka i dem när hen går tillbaka).
 */
export function flyttaTillGron(s: Struktur, post: { elevId: string; idag: string; gruppId?: string }): { s: Struktur; gruppId: string; skapad: boolean } {
  const elev = s.elever.find((e) => e.id === post.elevId);
  if (elev === undefined) throw new Error('Eleven finns inte.');
  let ut = s;
  let skapad = false;
  let grupp = post.gruppId !== undefined ? klassensGrupper(s, elev.klassId).find((g) => g.id === post.gruppId) ?? null : klassensGronaGrupp(s, elev.klassId);
  if (grupp === null) {
    const tagna = new Set(klassensGrupper(s, elev.klassId).map((g) => g.namn.toLowerCase()));
    let namn = 'Grön';
    for (let i = 2; tagna.has(namn.toLowerCase()); i += 1) namn = `Grön ${i}`;
    grupp = { id: nyttId('grupp'), klassId: elev.klassId, namn, elevIds: [] };
    ut = { ...ut, planeringsGrupper: [...(ut.planeringsGrupper ?? []), grupp] };
    skapad = true;
  }
  const fore = elevensFarg(ut, elev.id);
  if (fore.farg === 'gron' && tempGronFor(ut, elev.id) !== null) return { s: ut, gruppId: grupp.id, skapad };
  const roda = klassensGrupper(ut, elev.klassId).filter((g) => gruppensNiva(g) === 'hogre' && g.elevIds.includes(elev.id)).map((g) => g.id);
  const malId = grupp.id;
  ut = {
    ...ut,
    planeringsGrupper: (ut.planeringsGrupper ?? []).map((g) => {
      if (g.id === malId) return g.elevIds.includes(elev.id) ? g : { ...g, elevIds: [...g.elevIds, elev.id] };
      if (roda.includes(g.id)) return { ...g, elevIds: g.elevIds.filter((id) => id !== elev.id) };
      return g;
    }),
  };
  return { s: sparaTemp(ut, elev.id, elev.klassId, post.idag, roda.length > 0 ? 'rod' : 'bla', roda), gruppId: malId, skapad };
}

function sparaTemp(s: Struktur, elevId: string, klassId: string, idag: string, grund: 'bla' | 'rod', grundGrupper: string[]): Struktur {
  const ny: TempGron = { id: nyttId('tgron'), elevId, klassId, fran: idag, grund, nasta: dagarEfter(idag, FONSTER_DAGAR), ...(grundGrupper.length > 0 ? { grundGrupper } : {}) };
  return { ...s, tempGron: [...(s.tempGron ?? []).filter((t) => !(t.elevId === elevId && t.avslutad === undefined)), ny] };
}

/**
 * Följer flyttarna som gjorts i grupperna (en ny grön grupp, en elev som bockats i eller ur): en elev i en grön grupp
 * utan pågående temporär plats får en från `idag`; en elev som inte längre är Grön får sin plats avslutad. Idempotent.
 */
export function synkaGronaFlyttar(s: Struktur, klassId: string, idag: string): Struktur {
  let ut = s;
  for (const elev of elevernaIKlassen(s, klassId)) {
    const gron = elevensFarg(ut, elev.id).farg === 'gron';
    const t = tempGronFor(ut, elev.id);
    if (gron && t === null) {
      const roda = klassensGrupper(ut, klassId).some((g) => gruppensNiva(g) === 'hogre' && g.elevIds.includes(elev.id));
      ut = sparaTemp(ut, elev.id, klassId, idag, roda ? 'rod' : 'bla', []);
    } else if (!gron && t !== null) {
      ut = { ...ut, tempGron: (ut.tempGron ?? []).map((x) => (x.id === t.id ? { ...x, avslutad: idag } : x)) };
    }
  }
  return ut;
}

/** Utvärderingen: eleven går tillbaka till sin grundfärg (Blå, eller Röd), ur de gröna grupperna. */
export function tillbakaFranGron(s: Struktur, elevId: string, utv: Omit<GronUtvardering, 'beslut'>): Struktur {
  const elev = s.elever.find((e) => e.id === elevId);
  if (elev === undefined) throw new Error('Eleven finns inte.');
  const t = tempGronFor(s, elevId);
  const grona = new Set(klassensGrupper(s, elev.klassId).filter((g) => gruppensNiva(g) === 'stod').map((g) => g.id));
  const tillbaka = new Set(t?.grundGrupper ?? []);
  const planeringsGrupper = (s.planeringsGrupper ?? []).map((g) => {
    if (grona.has(g.id)) {
      const perAmne = g.perAmne === undefined ? undefined : Object.fromEntries(Object.entries(g.perAmne).map(([a, v]) => [a, { ...v, med: (v.med ?? []).filter((id) => id !== elevId) }]));
      return { ...g, elevIds: g.elevIds.filter((id) => id !== elevId), ...(perAmne !== undefined ? { perAmne } : {}) };
    }
    if (tillbaka.has(g.id) && !g.elevIds.includes(elevId)) return { ...g, elevIds: [...g.elevIds, elevId] };
    return g;
  });
  const post: GronUtvardering = { ...utv, beslut: 'tillbaka' };
  const tempGron = t === null
    ? [...(s.tempGron ?? []), { id: nyttId('tgron'), elevId, klassId: elev.klassId, fran: utv.datum, grund: 'bla' as const, nasta: utv.datum, utvarderingar: [post], avslutad: utv.datum }]
    : (s.tempGron ?? []).map((x) => (x.id === t.id ? { ...x, utvarderingar: [...(x.utvarderingar ?? []), post], avslutad: utv.datum } : x));
  return { ...s, planeringsGrupper, tempGron };
}

/** Utvärderingen: eleven stannar i Grön två veckor till. */
export function forlangGron(s: Struktur, elevId: string, utv: Omit<GronUtvardering, 'beslut'>): Struktur {
  const elev = s.elever.find((e) => e.id === elevId);
  if (elev === undefined) throw new Error('Eleven finns inte.');
  let ut = s;
  if (tempGronFor(ut, elevId) === null) ut = synkaGronaFlyttar(ut, elev.klassId, utv.datum);
  const t = tempGronFor(ut, elevId);
  if (t === null) throw new Error(`${elev.namn} är inte i en grön grupp.`);
  const post: GronUtvardering = { ...utv, beslut: 'forlang' };
  return { ...ut, tempGron: (ut.tempGron ?? []).map((x) => (x.id === t.id ? { ...x, nasta: dagarEfter(utv.datum, FONSTER_DAGAR), utvarderingar: [...(x.utvarderingar ?? []), post] } : x)) };
}

// ── Resultaten som räknas: exit tickets och diagnoser ───────────────────────────────────────────────────

export interface FargPunkt { datum: string; procent: number; typ: 'exit' | 'diagnos'; prov: string; amneId: string }

/**
 * Elevens exit tickets och diagnoser i ämnet (eller i alla klassens ämnen), äldst först. Matematik: Magmas Exit
 * tickets och diagnoser (inte screeningen, inte övningar); finns inga Magma-exit används Socrative. Övriga ämnen:
 * Socratives exit tickets.
 */
export function fargPunkter(s: Struktur, klassId: string, elevId: string, amneId?: string): FargPunkt[] {
  const amnen = s.amnen.filter((a) => a.klassId === klassId && (amneId === undefined || a.id === amneId));
  const ut: FargPunkt[] = [];
  for (const a of amnen) {
    const egna = (s.resultat ?? []).filter((r) => r.elevId === elevId && r.amneId === a.id);
    const matte = /matematik|matte/i.test(a.namn);
    const magma = egna.filter((r) => r.kalla === 'magma').map((r) => ({ r, typ: magmaTyp(r.prov, s.magmaTyper) }));
    const magmaExit = magma.filter((x) => magmaKategori(x.typ) === 'exit');
    const exit = matte && magmaExit.length > 0 ? magmaExit.map((x) => x.r) : egna.filter((r) => r.kalla === 'socrative-exit');
    for (const r of exit) { const p = resultatProcent(r); if (p !== null) ut.push({ datum: r.datum, procent: p, typ: 'exit', prov: r.prov, amneId: a.id }); }
    if (matte) for (const x of magma.filter((y) => y.typ === 'diagnos')) { const p = resultatProcent(x.r); if (p !== null) ut.push({ datum: x.r.datum, procent: p, typ: 'diagnos', prov: x.r.prov, amneId: a.id }); }
  }
  return ut.sort((a, b) => a.datum.localeCompare(b.datum) || a.prov.localeCompare(b.prov, 'sv'));
}

/** Snittet (avrundat) i fönstret som slutar `slut`. */
function fonsterSnitt(punkter: readonly FargPunkt[], typ: FargPunkt['typ'], slut: string): { snitt: number | null; antal: number } {
  const fran = dagarEfter(slut, -(FONSTER_DAGAR - 1));
  const xs = punkter.filter((p) => p.typ === typ && p.datum >= fran && p.datum <= slut).map((p) => p.procent);
  return { snitt: medel(xs), antal: xs.length };
}

// ── Utvärdering: temporärt Grön ─────────────────────────────────────────────────────────────────────────

export interface GronStatus {
  elevId: string; namn: string; klassId: string;
  /** Dagen eleven flyttades till Grön (null: flytten är inte sparad — äldre grupp). */
  fran: string | null;
  grund: 'bla' | 'rod';
  /** Nästa utvärdering. */
  nasta: string;
  /** Utvärderingen är dags (idag eller tidigare). */
  dags: boolean;
  /** Exit tickets sedan flytten. */
  exitSedan: FargPunkt[];
  /** Snittet på exit tickets de senaste två veckorna. */
  snitt2v: number | null; antal2v: number;
  /** Förslaget: tillbaka (minst 70 % i snitt), stanna (under) eller underlag saknas (inga exit tickets på två veckor). */
  forslag: 'tillbaka' | 'stanna' | 'underlag';
  senaste: GronUtvardering | null;
}

/** Utvärderingen av en elev i Grön: underlaget och förslaget. null när eleven inte är Grön. */
export function gronStatus(s: Struktur, elevId: string, idag: string, amneId?: string): GronStatus | null {
  const elev = s.elever.find((e) => e.id === elevId);
  if (elev === undefined) return null;
  const f = elevensFarg(s, elevId);
  if (f.farg !== 'gron') return null;
  const t = f.temp;
  const punkter = fargPunkter(s, elev.klassId, elevId, amneId);
  const exitSedan = punkter.filter((p) => p.typ === 'exit' && (t === null || p.datum >= t.fran));
  const { snitt, antal } = fonsterSnitt(punkter, 'exit', idag);
  const nasta = t?.nasta ?? idag;
  return {
    elevId, namn: elev.namn, klassId: elev.klassId, fran: t?.fran ?? null, grund: f.grund === 'rod' ? 'rod' : 'bla', nasta, dags: nasta <= idag,
    exitSedan, snitt2v: snitt, antal2v: antal, forslag: snitt === null ? 'underlag' : snitt >= GRON_GRANS ? 'tillbaka' : 'stanna',
    senaste: t?.utvarderingar?.at(-1) ?? null,
  };
}

/** Alla elever i Grön (i en klass eller alla klasser) — de vars utvärdering är dags först. */
export function gronUtvarderingar(s: Struktur, idag: string, klassId?: string, amneId?: string): GronStatus[] {
  const ut: GronStatus[] = [];
  for (const k of s.klasser.filter((x) => klassId === undefined || x.id === klassId)) {
    for (const e of elevernaIKlassen(s, k.id)) { const g = gronStatus(s, e.id, idag, amneId); if (g !== null) ut.push(g); }
  }
  return ut.sort((a, b) => Number(b.dags) - Number(a.dags) || a.nasta.localeCompare(b.nasta) || a.namn.localeCompare(b.namn, 'sv'));
}

// ── Utvärdering: Röd ────────────────────────────────────────────────────────────────────────────────────

export type RodLage = 'rod' | 'utvardera' | 'prata' | 'pratat' | 'underlag';
export const ROD_LAGE_TEXT: Record<RodLage, string> = {
  rod: 'lever upp till Röd nivå',
  utvardera: 'visar inte Röd nivå — utvärdera statusen',
  prata: 'har inte levt upp till Röd nivå på två veckor — prata med eleven',
  pratat: 'samtal hållet — följs upp om två veckor',
  underlag: 'inga exit tickets eller diagnoser de senaste två veckorna',
};

export interface RodStatus {
  elevId: string; namn: string; klassId: string; amneId: string; amnesNamn: string;
  lage: RodLage;
  /** Första dagen i den pågående perioden under Röd nivå (null när eleven lever upp till den). */
  sedan: string | null;
  exitSnitt: number | null; antalExit: number;
  diagnosSnitt: number | null; antalDiagnos: number;
  /** Senaste samtalet om Röd nivå i ämnet. */
  samtal: string | null;
}

/** Röd nivå i fönstret som slutar `dag`: true/false, eller null utan underlag. */
function rodVid(punkter: readonly FargPunkt[], dag: string): boolean | null {
  const e = fonsterSnitt(punkter, 'exit', dag);
  const d = fonsterSnitt(punkter, 'diagnos', dag);
  if (e.snitt === null && d.snitt === null) return null;
  return (e.snitt === null || e.snitt > ROD_GRANS) && (d.snitt === null || d.snitt > ROD_GRANS);
}

/** Röd nivå för en elev i ett ämne: nuläget, sedan när eleven ligger under, och om läraren ska prata med eleven. */
export function rodStatus(s: Struktur, elevId: string, amneId: string, idag: string): RodStatus | null {
  const elev = s.elever.find((e) => e.id === elevId);
  const amne = s.amnen.find((a) => a.id === amneId);
  if (elev === undefined || amne === undefined) return null;
  const punkter = fargPunkter(s, elev.klassId, elevId, amneId).filter((p) => p.datum <= idag);
  const e = fonsterSnitt(punkter, 'exit', idag);
  const d = fonsterSnitt(punkter, 'diagnos', idag);
  const nu = rodVid(punkter, idag);
  // Hur länge eleven har legat under: bakåt dag för dag (resultatdagarna) så länge fönstret är under Röd nivå
  let sedan: string | null = null;
  if (nu === false) {
    const dagar = [...new Set(punkter.map((p) => p.datum))].sort().reverse();
    sedan = idag;
    for (const dag of dagar) { if (rodVid(punkter, dag) === false) sedan = dag; else break; }
  }
  const samtal = (s.rodSamtal ?? []).filter((x) => x.elevId === elevId && x.amneId === amneId).map((x) => x.datum).sort().pop() ?? null;
  let lage: RodLage = nu === null ? 'underlag' : nu ? 'rod' : sedan !== null && dagarMellan(sedan, idag) >= FONSTER_DAGAR ? 'prata' : 'utvardera';
  if (lage === 'prata' && samtal !== null && sedan !== null && samtal >= sedan && dagarMellan(samtal, idag) < FONSTER_DAGAR) lage = 'pratat';
  return {
    elevId, namn: elev.namn, klassId: elev.klassId, amneId, amnesNamn: amne.namn, lage, sedan,
    exitSnitt: e.snitt, antalExit: e.antal, diagnosSnitt: d.snitt, antalDiagnos: d.antal, samtal,
  };
}

/** Eleverna i Röd i en klass (eller alla klasser): en rad per elev och ämne med underlag; de som ska ha samtal först. */
export function rodUtvarderingar(s: Struktur, idag: string, klassId?: string, amneId?: string): RodStatus[] {
  const ordning: Record<RodLage, number> = { prata: 0, utvardera: 1, pratat: 2, underlag: 3, rod: 4 };
  const ut: RodStatus[] = [];
  for (const k of s.klasser.filter((x) => klassId === undefined || x.id === klassId)) {
    const amnen = s.amnen.filter((a) => a.klassId === k.id && (amneId === undefined || a.id === amneId));
    for (const e of elevernaIKlassen(s, k.id)) {
      if (elevensFarg(s, e.id).farg !== 'rod') continue;
      for (const a of amnen) {
        const r = rodStatus(s, e.id, a.id, idag);
        if (r !== null && (amneId !== undefined || r.lage !== 'underlag')) ut.push(r);
      }
    }
  }
  return ut.sort((a, b) => ordning[a.lage] - ordning[b.lage] || a.namn.localeCompare(b.namn, 'sv') || a.amnesNamn.localeCompare(b.amnesNamn, 'sv'));
}

/** Läraren har pratat med eleven om Röd nivå i ämnet. */
export function noteraRodSamtal(s: Struktur, elevId: string, amneId: string, idag: string): Struktur {
  return { ...s, rodSamtal: [...(s.rodSamtal ?? []).filter((x) => !(x.elevId === elevId && x.amneId === amneId)), { elevId, amneId, datum: idag }] };
}

// ── Riskzon: prata med eleven om Grön ───────────────────────────────────────────────────────────────────

export interface GronForslag {
  elevId: string; namn: string; klassId: string;
  /** Ämnena där eleven är i Riskzon, med dagen eleven hamnade där. */
  amnen: Array<{ amneId: string; amnesNamn: string; sedan: string }>;
}

/**
 * Elever i Riskzon (i något av klassens ämnen) som inte är Gröna: läraren pratar med eleven om hen vill flyttas till
 * Grön och arbeta med gröna startuppgifter. Har eleven sagt att hen stannar vilar förslaget i två veckor.
 */
export function riskzonGronForslag(s: Struktur, idag: string, klassId?: string): GronForslag[] {
  const ut: GronForslag[] = [];
  for (const k of s.klasser.filter((x) => klassId === undefined || x.id === klassId)) {
    const amnen = s.amnen.filter((a) => a.klassId === k.id);
    const per = new Map<string, GronForslag['amnen']>();
    for (const a of amnen) {
      for (const id of eleverIResultatgrupp(s, k.id, 'riskzon', a.id)) {
        const p = riskPeriod(s, k.id, a.id, id);
        per.set(id, [...(per.get(id) ?? []), { amneId: a.id, amnesNamn: a.namn, sedan: p?.sedan ?? idag }]);
      }
    }
    for (const [elevId, xs] of per) {
      const elev = s.elever.find((e) => e.id === elevId);
      if (elev === undefined || elevensFarg(s, elevId).farg === 'gron') continue;
      const samtal = (s.gronSamtal ?? []).filter((x) => x.elevId === elevId).map((x) => x.datum).sort().pop();
      if (samtal !== undefined && dagarMellan(samtal, idag) < FONSTER_DAGAR) continue;
      ut.push({ elevId, namn: elev.namn, klassId: k.id, amnen: xs.sort((a, b) => a.amnesNamn.localeCompare(b.amnesNamn, 'sv')) });
    }
  }
  return ut.sort((a, b) => a.namn.localeCompare(b.namn, 'sv'));
}

/** Eleven stannar i sin grupp efter samtalet — förslaget vilar i två veckor. */
export function noteraGronSamtal(s: Struktur, elevId: string, idag: string): Struktur {
  return { ...s, gronSamtal: [...(s.gronSamtal ?? []).filter((x) => x.elevId !== elevId), { elevId, datum: idag }] };
}

/**
 * Riskzon flyttar inte längre automatiskt (beslut 9 december 2026): grupper som tog med Riskzon automatiskt får
 * eleverna som är med nu som vanliga, temporärt gröna medlemmar — från dagen de hamnade i Riskzon — och slutar ta med
 * Riskzon. Idempotent.
 */
export function avvecklaAutomatiskRiskzon(s: Struktur, idag: string): { s: Struktur; flyttade: Array<{ elevId: string; gruppId: string }> } {
  let ut = s;
  const flyttade: Array<{ elevId: string; gruppId: string }> = [];
  for (const g of (s.planeringsGrupper ?? []).filter((x) => x.automatisk === 'riskzon')) {
    const auto = automatiskaElevIds(s, g).filter((id) => !g.elevIds.includes(id));
    const amnen = s.amnen.filter((a) => a.klassId === g.klassId);
    const ny: PlaneringsGrupp = { ...g, elevIds: [...g.elevIds, ...auto] };
    delete ny.automatisk;
    ut = { ...ut, planeringsGrupper: (ut.planeringsGrupper ?? []).map((x) => (x.id === g.id ? ny : x)) };
    for (const id of auto) {
      const sedan = amnen.map((a) => riskPeriod(s, g.klassId, a.id, id)?.sedan).filter((d): d is string => d !== undefined).sort()[0] ?? idag;
      if (gruppensNiva(g) === 'stod' && tempGronFor(ut, id) === null) ut = sparaTemp(ut, id, g.klassId, sedan, 'bla', []);
      flyttade.push({ elevId: id, gruppId: g.id });
    }
  }
  return { s: ut, flyttade };
}

// ── Rullande 2-veckorssnitt (grafen) ────────────────────────────────────────────────────────────────────

export interface RullandePunkt { datum: string; snitt: number; antal: number }

/** Det rullande snittet vid varje dag med ett resultat: medel av punkterna de `fonster` dagarna fram till och med dagen. */
export function rullandeSnitt(punkter: ReadonlyArray<{ datum: string; procent: number }>, fonster = FONSTER_DAGAR): RullandePunkt[] {
  const dagar = [...new Set(punkter.map((p) => p.datum))].sort();
  return dagar.map((dag) => {
    const fran = dagarEfter(dag, -(fonster - 1));
    const xs = punkter.filter((p) => p.datum >= fran && p.datum <= dag).map((p) => p.procent);
    return { datum: dag, snitt: medel(xs) ?? 0, antal: xs.length };
  });
}

/** Bandet ett snitt ligger i: Grön under 70 %, Röd över 90 %, annars Blå. */
export function bandFor(procent: number): Farg {
  return procent < GRON_GRANS ? 'gron' : procent > ROD_GRANS ? 'rod' : 'bla';
}

export type Riktning = 'upp' | 'kvar' | 'ned' | 'underlag';
export const RIKTNING_PIL: Record<Riktning, string> = { upp: '↑', kvar: '→', ned: '↓', underlag: '·' };

export interface ElevTrend2v {
  elevId: string; namn: string;
  farg: ElevensFarg;
  punkter: FargPunkt[];
  /** Det rullande 2-veckorssnittet av exit tickets. */
  rullande: RullandePunkt[];
  /** Snittet de senaste två veckorna (null: inga exit tickets i fönstret). */
  nu: number | null;
  /** Bandet snittet ligger i nu. */
  band: Farg | null;
  /** På väg upp (högre band än gruppen), kvar eller på väg ned (lägre band — för Röd också en diagnos under 90 %). */
  riktning: Riktning;
  /** Förändringen mot snittet en vecka tidigare (procentenheter), eller null. */
  andring: number | null;
  /** 'På väg upp mot Blå', 'Kvar i Röd' … */
  text: string;
}

/** Elevens rullande 2-veckorssnitt och riktning mot gruppens färg. `amneId` = ett ämne, annars alla klassens ämnen. */
export function elevTrend2v(s: Struktur, elevId: string, idag: string, amneId?: string): ElevTrend2v | null {
  const elev = s.elever.find((e) => e.id === elevId);
  if (elev === undefined) return null;
  const farg = elevensFarg(s, elevId, amneId);
  const punkter = fargPunkter(s, elev.klassId, elevId, amneId).filter((p) => p.datum <= idag);
  const exit = punkter.filter((p) => p.typ === 'exit');
  const rullande = rullandeSnitt(exit);
  const { snitt: nu } = fonsterSnitt(punkter, 'exit', idag);
  const band = nu === null ? null : bandFor(nu);
  const veckaSedan = [...rullande].reverse().find((p) => p.datum <= dagarEfter(idag, -7));
  const andring = nu !== null && veckaSedan !== undefined ? nu - veckaSedan.snitt : null;
  const diag = fonsterSnitt(punkter, 'diagnos', idag);
  let riktning: Riktning = 'underlag';
  if (band !== null) {
    riktning = RANG[band] > RANG[farg.farg] ? 'upp' : RANG[band] < RANG[farg.farg] ? 'ned' : 'kvar';
    if (farg.farg === 'rod' && riktning === 'kvar' && diag.snitt !== null && diag.snitt <= ROD_GRANS) riktning = 'ned';
  } else if (farg.farg === 'rod' && diag.snitt !== null) {
    riktning = diag.snitt > ROD_GRANS ? 'kvar' : 'ned';
  }
  const grupp = FARG_NAMN[farg.farg];
  const text = riktning === 'underlag' ? 'Inga exit tickets de senaste två veckorna'
    : riktning === 'kvar' ? `Kvar i ${grupp}`
      : riktning === 'upp' ? `På väg upp mot ${FARG_NAMN[band ?? 'rod']}`
        : `På väg ned${band !== null && RANG[band] < RANG[farg.farg] ? ` mot ${FARG_NAMN[band]}` : ''}`;
  return { elevId, namn: elev.namn, farg, punkter, rullande, nu, band, riktning, andring, text };
}

/** Klassens elever med rullande snitt och riktning, i färgordning (Grön, Blå, Röd) och namnordning. */
export function klassTrender2v(s: Struktur, klassId: string, idag: string, amneId?: string): ElevTrend2v[] {
  return elevernaIKlassen(s, klassId).map((e) => elevTrend2v(s, e.id, idag, amneId)).filter((x): x is ElevTrend2v => x !== null)
    .sort((a, b) => RANG[a.farg.farg] - RANG[b.farg.farg] || a.namn.localeCompare(b.namn, 'sv'));
}
