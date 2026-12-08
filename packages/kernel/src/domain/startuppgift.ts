/**
 * Del 316 · Startuppgifter. Varje matematiklektion börjar med en startuppgift (10 min) i tre versioner: grön till
 * stödgruppen (Riskzon), blå till klassen och röd till gruppen på högre nivå — var och en med eget facit.
 *
 * Filerna ligger i datarepot under `material/startuppgifter/<bok-id>/kap<N>/` och heter som dokumenten:
 * ”Kap <N> - Start Lektion <nr>” (löpande lektionsnummer inom kapitlet) följt av versionen, t.ex.
 * `Kap 2 - Start Lektion 5 - grön.pdf` och `Kap 2 - Start Lektion 5 - grön facit.pdf`. Appen läser filnamnen;
 * innehållet hämtas först när filen öppnas.
 *
 * Lektionsnumret räknas ur planeringen. Läggs en lektion till i kapitlet flyttas numren — därför kan läraren välja
 * startuppgift för en lektion själv (`sattStartuppgift`, nycklat på radens nyckel så att valet följer lektionen).
 *
 * (Ring 1, I2: ren logik.)
 */
import { arMatematik } from './provlappmatematik.js';
import { GRUPP_NIVA_FARGNAMN, amnetsGrupper, gruppensElevIdsI, gruppensNiva } from './planeringsgrupp.js';
import { lektionIKapitel, startuppgiftNamn } from './lektionsblock.js';
import { amnesPlanFor, elevIKlassen } from './struktur.js';
import type { GruppNiva, LektionsTyp, PlaneradLektion, Struktur } from './typer.js';

/** Startuppgiftens version — samma färger som gruppernas nivåer. */
export type StartNiva = 'gron' | 'bla' | 'rod';
export const START_NIVAER: StartNiva[] = ['gron', 'bla', 'rod'];
export const START_NIVA_NAMN: Record<StartNiva, string> = { gron: 'Grön', bla: 'Blå', rod: 'Röd' };
export const START_NIVA_PRICK: Record<StartNiva, string> = { gron: '🟢', bla: '🔵', rod: '🔴' };
/** Vilka som får versionen. */
export const START_NIVA_VEM: Record<StartNiva, string> = { gron: 'stödgruppen och Riskzon', bla: 'klassen', rod: 'högre nivå' };
/** Gruppens nivå → versionen gruppen får. */
export const START_NIVA_FOR: Record<GruppNiva, StartNiva> = GRUPP_NIVA_FARGNAMN;

/** Mappen i datarepot. */
export const STARTUPPGIFT_MAPP = 'material/startuppgifter';

/** Mappen för ett kapitels startuppgifter: 'material/startuppgifter/liber-matematik-y/kap2'. */
export function startuppgiftMapp(bokId: string, kapitel: number): string {
  return `${STARTUPPGIFT_MAPP}/${bokId}/kap${kapitel}`;
}

export interface StartuppgiftFil {
  /** Sökvägen i datarepot. */
  sokvag: string;
  filnamn: string;
  /** Boken (mappen efter material/startuppgifter/), eller null när filen ligger någon annanstans. */
  bokId: string | null;
  kapitel: number;
  lektion: number;
  /** Versionen, eller null när namnet inte säger någon (då gäller filen alla). */
  niva: StartNiva | null;
  facit: boolean;
  typ: 'pdf' | 'docx' | 'annan';
}

const NAMN = /kap(?:itel)?\.?\s*(\d+)\s*[-–—_:,.]*\s*start(?:uppgift(?:er)?)?\s*[-–—_:,.]*\s*(?:lektion|lekt\.?|l)\s*(\d+)/i;
// Ordgränser med svenska bokstäver: \b räknar inte å, ä och ö som bokstäver
const ORD = (x: string) => new RegExp(`(?<![a-zåäöé])(?:${x})(?![a-zåäöé])`, 'i');
const NIVA: Array<[StartNiva, RegExp]> = [['gron', ORD('gr[öo]n|green')], ['bla', ORD('bl[åa]|blue')], ['rod', ORD('r[öo]d|red')]];

/**
 * Läser en fils namn: kapitel, lektion, version och om det är facit. null när namnet inte är en startuppgift.
 * Versionen och facit läses efter lektionsnumret, så att inget annat i namnet räknas.
 */
export function lasStartuppgiftFil(sokvag: string): StartuppgiftFil | null {
  const delar = sokvag.split('/');
  const filnamn = delar[delar.length - 1] ?? '';
  const m = NAMN.exec(filnamn.normalize('NFC'));
  if (m === null) return null;
  const rest = filnamn.normalize('NFC').slice((m.index ?? 0) + m[0].length).replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ');
  const niva = NIVA.find(([, re]) => re.test(rest))?.[0] ?? null;
  const ext = /\.([^.]+)$/.exec(filnamn)?.[1]?.toLowerCase() ?? '';
  const iMappen = sokvag.startsWith(`${STARTUPPGIFT_MAPP}/`) ? delar[STARTUPPGIFT_MAPP.split('/').length] ?? null : null;
  return {
    sokvag, filnamn, bokId: iMappen !== null && iMappen !== filnamn ? iMappen : null,
    kapitel: Number(m[1]), lektion: Number(m[2]), niva, facit: ORD('facit').test(rest),
    typ: ext === 'pdf' ? 'pdf' : ext === 'docx' ? 'docx' : 'annan',
  };
}

/** Var en uppladdad fil ska ligga: bokens mapp för kapitlet. null när filnamnet inte är en startuppgift. */
export function startuppgiftSokvag(bokId: string, filnamn: string): string | null {
  const f = lasStartuppgiftFil(filnamn);
  return f === null ? null : `${startuppgiftMapp(bokId, f.kapitel)}/${filnamn.normalize('NFC')}`;
}

// ── Lektionens startuppgift ────────────────────────────────────────────────────────────────────────────────

/** Lektionstyper som börjar med en startuppgift: allt utom prov och laborationer. */
const MED_START: readonly LektionsTyp[] = ['regular', 'test', 'repetition', 'review', 'ovaformagor'];

/**
 * Lektionens löpande nummer inom kapitlet i planeringen (1 = kapitlets första lektion), null utanför planeringen.
 * Samma räkning som lektionskortet (`lektionIKapitel`, Del 314) — dokumentnamnet är `startuppgiftNamn` därifrån.
 */
export function lektionsnummerIKapitel(plan: readonly PlaneradLektion[], index: number): number | null {
  const nr = lektionIKapitel(plan, index);
  return nr === 0 ? null : nr;
}

const VAL_NYCKEL = (amneId: string, nyckel: string) => `${amneId}|${nyckel}`;
/** Läraren har valt bort startuppgiften på lektionen. */
export const INGEN_STARTUPPGIFT = 'ingen';

export interface LektionensStartuppgift {
  /** 'Kap 2 - Start Lektion 5', eller null när lektionen inte har någon. */
  namn: string | null;
  kapitel: number;
  /** Numret planeringen ger lektionen. */
  lektion: number;
  /** 'planering' = numret ur planeringen, 'larare' = lärarens val, 'ingen' = läraren har valt bort den. */
  kalla: 'planering' | 'larare' | 'ingen';
  /** Ämnet ska ha startuppgifter på lektionen (matematik, inte prov) — saknade filer är då värda att påpeka. */
  vantas: boolean;
  bokId: string;
  /** Radens nyckel — valet sparas på den. */
  nyckel: string;
}

/**
 * Startuppgiften på en lektion i planeringen (index i grupp A:s följd — eller B:s, för halvklassens grupp B).
 * null när raden inte finns eller ämnet saknar bok.
 */
export function lektionensStartuppgift(s: Struktur, amneId: string, index: number, idag?: string, grupp?: 'A' | 'B'): LektionensStartuppgift | null {
  const amne = s.amnen.find((a) => a.id === amneId);
  const bok = s.bocker.find((b) => b.id === amne?.bokId);
  const ap = amnesPlanFor(s, amneId, idag, false);
  const plan = grupp === 'B' ? ap?.b : ap?.a;
  const r = plan?.[index];
  if (amne === undefined || bok === undefined || plan === undefined || r === undefined) return null;
  const nr = lektionsnummerIKapitel(plan, index) ?? 1;
  const nyckel = r.nyckel ?? `i:${index}`;
  const val = s.startuppgiftVal?.[VAL_NYCKEL(amneId, nyckel)];
  const vantas = arMatematik(bok.amne, amne.namn) && MED_START.includes(r.lektion.typ);
  if (val === INGEN_STARTUPPGIFT) return { namn: null, kapitel: r.kapitel, lektion: nr, kalla: 'ingen', vantas: false, bokId: bok.id, nyckel };
  if (val !== undefined) return { namn: val, kapitel: r.kapitel, lektion: nr, kalla: 'larare', vantas, bokId: bok.id, nyckel };
  return { namn: startuppgiftNamn(r.kapitel, nr), kapitel: r.kapitel, lektion: nr, kalla: 'planering', vantas, bokId: bok.id, nyckel };
}

/**
 * Lärarens val av startuppgift på en lektion: ett dokuments namn ('Kap 2 - Start Lektion 4'), `INGEN_STARTUPPGIFT`,
 * eller null för att följa planeringens nummer igen.
 */
export function sattStartuppgift(s: Struktur, amneId: string, nyckel: string, namn: string | null): Struktur {
  if (!s.amnen.some((a) => a.id === amneId)) throw new Error('Ämnet finns inte.');
  const val = { ...(s.startuppgiftVal ?? {}) };
  const k = VAL_NYCKEL(amneId, nyckel);
  if (namn === null || namn.trim() === '') delete val[k];
  else if (namn === INGEN_STARTUPPGIFT) val[k] = INGEN_STARTUPPGIFT;
  else {
    const m = NAMN.exec(namn);
    if (m === null) throw new Error('Skriv startuppgiftens namn som ”Kap 2 - Start Lektion 5”.');
    val[k] = startuppgiftNamn(Number(m[1]), Number(m[2]));
  }
  const ny: Struktur = { ...s, startuppgiftVal: val };
  if (Object.keys(val).length === 0) delete ny.startuppgiftVal;
  return ny;
}

export interface StartuppgiftensFiler {
  /** Elevernas version per färg (null = saknas). */
  uppgift: Record<StartNiva, StartuppgiftFil | null>;
  /** Facit per färg (null = saknas). */
  facit: Record<StartNiva, StartuppgiftFil | null>;
  /** Filer utan färg i namnet: gäller alla. */
  gemensamma: StartuppgiftFil[];
  /** Färgerna som saknar en elevversion (när det inte finns en gemensam fil). */
  saknas: StartNiva[];
  /** Det finns minst en fil. */
  finns: boolean;
}

/**
 * Lektionens filer bland datarepots startuppgifter: samma kapitel och lektionsnummer som namnet, i bokens mapp (filer
 * utan bok i sökvägen räknas också). En pdf går före en Word-fil med samma version.
 */
export function startuppgiftensFiler(namn: string, bokId: string | null, filer: readonly StartuppgiftFil[]): StartuppgiftensFiler {
  const m = NAMN.exec(namn);
  const tom = { gron: null, bla: null, rod: null };
  if (m === null) return { uppgift: { ...tom }, facit: { ...tom }, gemensamma: [], saknas: [...START_NIVAER], finns: false };
  const kap = Number(m[1]); const nr = Number(m[2]);
  const egna = filer.filter((f) => f.kapitel === kap && f.lektion === nr && (f.bokId === null || bokId === null || f.bokId === bokId))
    .sort((a, b) => Number(b.typ === 'pdf') - Number(a.typ === 'pdf') || a.filnamn.localeCompare(b.filnamn, 'sv'));
  const valj = (niva: StartNiva, facit: boolean) => egna.find((f) => f.niva === niva && f.facit === facit) ?? null;
  const uppgift = { gron: valj('gron', false), bla: valj('bla', false), rod: valj('rod', false) };
  const facit = { gron: valj('gron', true), bla: valj('bla', true), rod: valj('rod', true) };
  const gemensamma = egna.filter((f) => f.niva === null);
  const harGemensam = gemensamma.some((f) => !f.facit);
  return { uppgift, facit, gemensamma, saknas: harGemensam ? [] : START_NIVAER.filter((n) => uppgift[n] === null), finns: egna.length > 0 };
}

// ── Hur många av varje version ─────────────────────────────────────────────────────────────────────────────

export interface StartuppgiftAntal {
  /** Elev-id per version, i namnordning. */
  elever: Record<StartNiva, string[]>;
  antal: Record<StartNiva, number>;
  /** 'grön 3 · blå 20 · röd 4' (versioner utan elever står inte med). */
  text: string;
}

/**
 * Hur många ex av varje version som behövs: grön till eleverna i ämnets grupper på stödnivå (stödgruppen med
 * Riskzon), röd till grupperna på högre nivå, blå till alla andra. En elev i både en stöd- och en högre grupp får
 * grön. `datum` och `grupp` (halvklass A/B) begränsar till eleverna som har passet.
 */
export function startuppgiftAntal(s: Struktur, amneId: string, datum?: string, grupp?: 'A' | 'B'): StartuppgiftAntal {
  const amne = s.amnen.find((a) => a.id === amneId);
  const tom: StartuppgiftAntal = { elever: { gron: [], bla: [], rod: [] }, antal: { gron: 0, bla: 0, rod: 0 }, text: '' };
  if (amne === undefined) return tom;
  const klasser = new Set([amne.klassId, ...(amne.medKlassIds ?? [])]);
  const elever = s.elever.filter((e) => klasser.has(e.klassId) && elevIKlassen(e, datum) && (grupp === undefined || e.grupp === grupp))
    .sort((a, b) => a.namn.localeCompare(b.namn, 'sv', { numeric: true }));
  const niva = new Map<string, StartNiva>();
  const rang: Record<StartNiva, number> = { gron: 0, rod: 1, bla: 2 };
  for (const g of amnetsGrupper(s, amneId)) {
    const v = START_NIVA_FOR[gruppensNiva(g)];
    for (const id of gruppensElevIdsI(s, g, amneId)) { const f = niva.get(id); if (f === undefined || rang[v] < rang[f]) niva.set(id, v); }
  }
  const per: Record<StartNiva, string[]> = { gron: [], bla: [], rod: [] };
  for (const e of elever) per[niva.get(e.id) ?? 'bla'].push(e.id);
  const antal = { gron: per.gron.length, bla: per.bla.length, rod: per.rod.length };
  return { elever: per, antal, text: START_NIVAER.filter((n) => antal[n] > 0).map((n) => `${START_NIVA_NAMN[n].toLowerCase()} ${antal[n]}`).join(' · ') };
}
