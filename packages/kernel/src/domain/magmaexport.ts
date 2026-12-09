/**
 * Del 319 · Magma-sammanställningen (Magma_resultat_<klasser>.xlsx) — en fil med alla test och Progression för
 * flera klasser (Ring 1, I2: ingen fetch/DOM/lagring; bladen läses i UI-lagret och skickas hit som cellmatriser).
 *
 * Flikarna (rad 1 = rubriker, kolumnerna hittas på namn):
 *   Testresultat  — en rad per elev och test: Rätt svar och Resultat (andel 0–1).
 *   Uppgifter     — en rad per elev, test och uppgift: Statuskod F (rätt första försöket), N (rätt efter flera
 *                   försök), W (fel), - (inte besvarad).
 *   Kunskaper     — Progression: en rad per elev och kunskap med Magmas färg.
 *   Uppgiftsbank  — en rad per uppgift i varje test (nivå, område, text, Magma-id).
 *   Förklaring    — hämtningsdatumet står i raden Källa.
 *
 * Procenten är Magmas egen: (F + N) / antal uppgifter i testet — en uppgift eleven inte besvarat räknas som fel
 * när eleven har gjort testet. En elev utan något svar har inte gjort testet och får inget resultat.
 *
 * Lärarens beslut 9 december 2026: lektionsövningar importeras inte (de kompletterar boken) — bara Exit tickets
 * och Diagnoser (med screeningen, en årskursdiagnos). Typen avgörs av magmaTypBeslut och lärarens val.
 */
import {
  magmaKategori, magmaKapitelUrNamn, magmaTypBeslut, magmaTypNyckel, taBortMagmaProv,
  type MagmaCell, type MagmaTypBeslut, type MagmaValbarTyp,
} from './magmaprov.js';
import { klassaFormaga, kortHash, magmaTestForProv, sparaMagmaTest, type MagmaTestDef, type MagmaUppgiftDef } from './magmauppgifter.js';
import { importeraResultat, matchaElevKandidater, registreraFil, type FilPost, type FragaSvar, type ImportFraga, type ImportUnderlag } from './resultat.js';
import { sparaMagmaProgression, tolkaProgressionKod, type MagmaProgression, type ProgressionKunskap } from './magmaprogression.js';
import { laggTillElev, nyttId } from './struktur.js';
import type { Struktur } from './typer.js';

export type MagmaStatusKod = 'F' | 'N' | 'W' | '-';

export interface MagmaExportUppgift { nr: number; niva: string; omrade: string; text: string; }

export interface MagmaExportElev {
  namn: string;
  poang: number;
  maxPoang: number;
  /** Svar per uppgift ('Uppgift 1' …; svar = statuskoden). Tomt när bara översikten (Testresultat) finns. */
  svar: FragaSvar[];
}

export interface MagmaExportTest {
  klass: string;
  namn: string;
  datum: string;
  magmaId: string | null;
  uppgifter: MagmaExportUppgift[];
  /** Eleverna som gjort testet. */
  elever: MagmaExportElev[];
  /** Elever i filen som inte gjort testet. */
  ejGjort: number;
  /** false när testet bara finns i översikten (t.ex. screeningen) — då saknas svar per uppgift. */
  harUppgifter: boolean;
}

export interface MagmaExportProgression {
  klass: string;
  kunskaper: ProgressionKunskap[];
  /** Namn och kodsträng (ett tecken per kunskap, '-' när färgen saknas). */
  elever: Array<{ namn: string; koder: string }>;
}

export interface MagmaExport {
  /** Hämtningsdatum ur fliken Förklaring (YYYY-MM-DD) eller null. */
  hamtad: string | null;
  klasser: string[];
  tester: MagmaExportTest[];
  progression: MagmaExportProgression[];
}

/** Bladen i en Magma-sammanställning — skiljer den från Magmas vanliga resultatexport (ett blad per test). */
export function arMagmaExport(bladnamn: string[]): boolean {
  const n = new Set(bladnamn.map((b) => b.trim().toLowerCase()));
  return n.has('uppgifter') && (n.has('testresultat') || n.has('kunskaper'));
}

const text = (c: MagmaCell): string => (c === null || c === undefined ? '' : String(c).trim());
const normRubrik = (c: MagmaCell) => text(c).toLowerCase().replace(/[\s_-]+/g, '');

/** Datumcell → 'YYYY-MM-DD': text ('2026-11-27') eller Excels serienummer. */
function datumCell(c: MagmaCell): string {
  if (typeof c === 'number' && Number.isFinite(c) && c > 20000 && c < 80000) {
    return new Date(Date.UTC(1899, 11, 30) + Math.round(c) * 86400000).toISOString().slice(0, 10);
  }
  const t = text(c);
  const m = /(\d{4})-(\d{2})-(\d{2})/.exec(t);
  return m !== null ? `${m[1]}-${m[2]}-${m[3]}` : t;
}

const tal = (c: MagmaCell): number | null => {
  if (typeof c === 'number') return Number.isFinite(c) ? c : null;
  const t = text(c).replace(',', '.').replace('%', '');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

/** Ett blad som rader med kolumner hittade på namn. */
function blad(matris: MagmaCell[][] | undefined, kolumner: Record<string, string[]>): Array<Record<string, MagmaCell>> {
  if (matris === undefined || matris.length === 0) return [];
  const rubrik = (matris[0] ?? []).map(normRubrik);
  const index: Record<string, number> = {};
  for (const [nyckel, namn] of Object.entries(kolumner)) {
    const i = rubrik.findIndex((r) => namn.some((x) => normRubrik(x) === r));
    if (i >= 0) index[nyckel] = i;
  }
  return matris.slice(1).filter((rad) => (rad ?? []).some((c) => text(c) !== '')).map((rad) => {
    const ut: Record<string, MagmaCell> = {};
    for (const [nyckel, i] of Object.entries(index)) ut[nyckel] = rad[i];
    return ut;
  });
}

/** Bladet med ett av namnen (skiftläge spelar ingen roll). */
function hittaBlad(alla: Record<string, MagmaCell[][]>, namn: string): MagmaCell[][] | undefined {
  const k = Object.keys(alla).find((b) => b.trim().toLowerCase() === namn.toLowerCase());
  return k === undefined ? undefined : alla[k];
}

function statusKod(c: MagmaCell): MagmaStatusKod {
  const t = text(c).toUpperCase();
  return t === 'F' || t === 'N' || t === 'W' ? t : '-';
}

/** Tolkar Magma-sammanställningens blad. Kastar ett svenskt fel när fliken Uppgifter saknas eller är tom. */
export function tolkaMagmaExport(alla: Record<string, MagmaCell[][]>): MagmaExport {
  const uppgiftsRader = blad(hittaBlad(alla, 'Uppgifter'), {
    klass: ['Klass'], elev: ['Elev'], test: ['Test'], datum: ['Datum'], uppgift: ['Uppgift'], niva: ['Nivå'], omrade: ['Område'], text: ['Uppgiftstext'], status: ['Statuskod'],
  });
  const oversikt = blad(hittaBlad(alla, 'Testresultat'), { klass: ['Klass'], elev: ['Elev'], test: ['Test'], datum: ['Datum'], ratt: ['Rätt svar'], resultat: ['Resultat'] });
  const bank = blad(hittaBlad(alla, 'Uppgiftsbank'), { klass: ['Klass'], test: ['Test'], datum: ['Datum'], uppgift: ['Uppgift'], niva: ['Nivå'], omrade: ['Område'], text: ['Uppgiftstext'], id: ['Magma-id', 'Magmaid'] });
  const kunskapsRader = blad(hittaBlad(alla, 'Kunskaper'), { klass: ['Klass'], elev: ['Elev'], omrade: ['Område'], kunskap: ['Kunskap'], kod: ['Färgkod'], farg: ['Färg'] });
  if (uppgiftsRader.length === 0 && oversikt.length === 0 && kunskapsRader.length === 0) {
    throw new Error('Hittar varken fliken Uppgifter, Testresultat eller Kunskaper — är det Magma-sammanställningen?');
  }

  const nyckel = (klass: string, test: string, datum: string) => `${klass}|${test}|${datum}`;
  // Testen ur Uppgifter: elev → uppgiftsnummer → statuskod
  type TestUnderBygge = { klass: string; namn: string; datum: string; uppgifter: Map<number, MagmaExportUppgift>; elever: Map<string, Map<number, MagmaStatusKod>> };
  const perTest = new Map<string, TestUnderBygge>();
  for (const r of uppgiftsRader) {
    const klass = text(r.klass).toUpperCase(); const namn = text(r.test); const datum = datumCell(r.datum); const elev = text(r.elev);
    const nr = tal(r.uppgift);
    if (klass === '' || namn === '' || elev === '' || nr === null) continue;
    const k = nyckel(klass, namn, datum);
    const t: TestUnderBygge = perTest.get(k) ?? { klass, namn, datum, uppgifter: new Map(), elever: new Map() };
    perTest.set(k, t);
    if (!t.uppgifter.has(nr)) t.uppgifter.set(nr, { nr, niva: text(r.niva), omrade: text(r.omrade), text: text(r.text) });
    const e = t.elever.get(elev) ?? new Map<number, MagmaStatusKod>();
    e.set(nr, statusKod(r.status));
    t.elever.set(elev, e);
  }
  // Uppgiftsbanken kompletterar text, nivå och område och ger Magma-id
  const bankPerTest = new Map<string, { id: string | null; uppgifter: Map<number, MagmaExportUppgift> }>();
  for (const r of bank) {
    const klass = text(r.klass).toUpperCase(); const namn = text(r.test); const datum = datumCell(r.datum); const nr = tal(r.uppgift);
    if (klass === '' || namn === '' || nr === null) continue;
    const k = nyckel(klass, namn, datum);
    const b: { id: string | null; uppgifter: Map<number, MagmaExportUppgift> } = bankPerTest.get(k) ?? { id: text(r.id) !== '' ? text(r.id) : null, uppgifter: new Map() };
    bankPerTest.set(k, b);
    b.uppgifter.set(nr, { nr, niva: text(r.niva), omrade: text(r.omrade), text: text(r.text) });
  }

  const tester: MagmaExportTest[] = [];
  for (const [k, t] of perTest) {
    const b = bankPerTest.get(k);
    const uppgifter = [...new Set([...t.uppgifter.keys(), ...(b?.uppgifter.keys() ?? [])])].sort((x, y) => x - y)
      .map((nr) => ({ ...(b?.uppgifter.get(nr) ?? t.uppgifter.get(nr)!) }));
    const elever: MagmaExportElev[] = [];
    let ejGjort = 0;
    for (const [namn, svarMap] of t.elever) {
      const koder = uppgifter.map((u) => svarMap.get(u.nr) ?? '-');
      if (!koder.some((x) => x !== '-')) { ejGjort += 1; continue; }
      const svar: FragaSvar[] = uppgifter.map((u, i) => ({ fraga: `Uppgift ${u.nr}`, svar: koder[i] === '-' ? '' : koder[i], ratt: koder[i] === '-' ? null : koder[i] !== 'W' }));
      elever.push({ namn, poang: koder.filter((x) => x === 'F' || x === 'N').length, maxPoang: uppgifter.length, svar });
    }
    tester.push({ klass: t.klass, namn: t.namn, datum: t.datum, magmaId: b?.id ?? null, uppgifter, elever, ejGjort, harUppgifter: true });
  }
  // Test som bara finns i översikten (screeningen, test vars uppgifter inte gick att hämta): poäng och andel rätt
  const bara = new Map<string, MagmaExportTest>();
  for (const r of oversikt) {
    const klass = text(r.klass).toUpperCase(); const namn = text(r.test); const datum = datumCell(r.datum); const elev = text(r.elev);
    if (klass === '' || namn === '' || elev === '') continue;
    const k = nyckel(klass, namn, datum);
    if (perTest.has(k)) continue;
    const t: MagmaExportTest = bara.get(k) ?? { klass, namn, datum, magmaId: bankPerTest.get(k)?.id ?? null, uppgifter: [], elever: [], ejGjort: 0, harUppgifter: false };
    bara.set(k, t);
    const ratt = tal(r.ratt) ?? 0;
    let andel = tal(r.resultat) ?? 0;
    if (andel > 1) andel /= 100;
    // Resultat 0 och Rätt svar 0 = eleven har inte gjort testet; maxpoängen räknas fram ur andelen
    if (ratt <= 0 || andel <= 0) { t.ejGjort += 1; continue; }
    t.elever.push({ namn: elev, poang: ratt, maxPoang: Math.max(ratt, Math.round(ratt / andel)), svar: [] });
  }
  tester.push(...bara.values());
  tester.sort((a, b) => a.klass.localeCompare(b.klass, 'sv') || a.datum.localeCompare(b.datum) || a.namn.localeCompare(b.namn, 'sv', { numeric: true }));

  // Progression per klass: kunskaperna i Magmas ordning, en kodsträng per elev
  type ProgUnderBygge = { kunskaper: ProgressionKunskap[]; index: Map<string, number>; elever: Map<string, Map<number, string>> };
  const progPerKlass = new Map<string, ProgUnderBygge>();
  for (const r of kunskapsRader) {
    const klass = text(r.klass).toUpperCase(); const elev = text(r.elev); const omrade = text(r.omrade); const kunskap = text(r.kunskap);
    if (klass === '' || elev === '' || kunskap === '') continue;
    const p: ProgUnderBygge = progPerKlass.get(klass) ?? { kunskaper: [], index: new Map(), elever: new Map() };
    progPerKlass.set(klass, p);
    const kk = `${omrade}|${kunskap}`;
    if (!p.index.has(kk)) { p.index.set(kk, p.kunskaper.length); p.kunskaper.push({ omrade, kunskap }); }
    const e = p.elever.get(elev) ?? new Map<number, string>();
    e.set(p.index.get(kk)!, tolkaProgressionKod(r.kod, r.farg) ?? '-');
    p.elever.set(elev, e);
  }
  const progression: MagmaExportProgression[] = [...progPerKlass.entries()].map(([klass, p]) => ({
    klass, kunskaper: p.kunskaper,
    elever: [...p.elever.entries()].map(([namn, m]) => ({ namn, koder: p.kunskaper.map((_, i) => m.get(i) ?? '-').join('') })),
  })).sort((a, b) => a.klass.localeCompare(b.klass, 'sv'));

  // Hämtningsdatum: 'Magma (…), hämtat 2026-12-09, …' i fliken Förklaring
  const forklaring = hittaBlad(alla, 'Förklaring') ?? [];
  let hamtad: string | null = null;
  for (const rad of forklaring) {
    const m = /h[äa]mtat?\s+(\d{4}-\d{2}-\d{2})/i.exec((rad ?? []).map(text).join(' '));
    if (m !== null) { hamtad = m[1]; break; }
  }
  const klasser = [...new Set([...tester.map((t) => t.klass), ...progression.map((p) => p.klass)])].sort((a, b) => a.localeCompare(b, 'sv'));
  return { hamtad, klasser, tester, progression };
}

// ── Förhandsvisning: typ, klassens medel och vad som importeras ──────────────

export interface MagmaExportTestInfo {
  test: MagmaExportTest;
  beslut: MagmaTypBeslut;
  /** Importeras (Exit ticket, Diagnos eller Läxförhör) — lektionsövningar importeras inte. */
  importeras: boolean;
  /** Klassens medel i procent bland de som gjort testet (avrundat); null när ingen gjort det. */
  medel: number | null;
}

/** Testets typ med lärarens val (sparade och de som gjorts i förhandsvisningen) och om det ska importeras. */
export function magmaExportTestInfo(test: MagmaExportTest, typer?: Record<string, MagmaValbarTyp>): MagmaExportTestInfo {
  const beslut = magmaTypBeslut(test.namn, typer);
  const pct = test.elever.filter((e) => e.maxPoang > 0).map((e) => (e.poang / e.maxPoang) * 100);
  return {
    test, beslut, importeras: magmaKategori(beslut.typ) !== 'ovning',
    medel: pct.length > 0 ? Math.round(pct.reduce((a, b) => a + b, 0) / pct.length) : null,
  };
}

// ── Dubbletter: samma test importerat tidigare under ett annat filnamn ───────

/**
 * Testets identitet oberoende av hur filen döpts: kategori + avsnittsnumren ('Exit 2.3a' och 'Ma 8B Kap 2 Exit ticket 2.3a'
 * → 'exit|2.3a'), eller kapitlet när avsnitt saknas ('Kap 2 Diagnos' = 'Ma 8B Kap 2 Diagnos'). null när namnet varken har
 * avsnitt eller kapitel — då jämförs det inte.
 */
export function magmaIdentitet(prov: string, typer?: Record<string, MagmaValbarTyp>): string | null {
  const kat = magmaKategori(magmaTypBeslut(prov, typer).typ);
  // Ämnet och klassen först i namnet ('Ma 8B …', '8a …'), kapitlet och typorden bort; kvar blir avsnitten, med en
  // ensam bokstav efter avsnittet ('3.1 exit a' → 3.1a, 'Exit ticket 2.1a' → 2.1a — men inte b:et i '1.2 bråk')
  const n = magmaTypNyckel(prov).replace(/^(ma|matte|matematik)\s+/, '').replace(/^\d[a-zåäö]\s+/, '')
    .replace(/\bkap(?:itel)?\.?\s*\d+/g, ' ').replace(/exit(\s*tickets?)?|diagnos(en)?|l[äa]xf[öo]rh[öo]r(et|en)?/g, ' ');
  const avsnitt: string[] = [];
  const re = /(\d{1,2}\.\d{1,2})(?!\d)(?:\s*([a-d])(?![a-zåäö0-9]))?/g;
  for (let m = re.exec(n); m !== null; m = re.exec(n)) avsnitt.push(`${m[1]}${m[2] ?? ''}`);
  if (avsnitt.length > 0) return `${kat}|${avsnitt.join('-')}`;
  const kap = magmaKapitelUrNamn(prov);
  return kap !== null ? `${kat}|kap${kap}` : null;
}

export interface MagmaDubblett { klassId: string; amneId: string; gammalt: string; nytt: string; antal: number; }

/**
 * Magma-prov i klassen (ämnet) som troligen är samma test som ett av de nya under ett annat namn — t.ex. en äldre fil
 * 'Ma 8B Kap 2 Exit ticket 2.3a' när sammanställningen har 'Exit 2.3a'. Prov med exakt samma namn ersätts ändå vid importen.
 */
export function magmaMojligaDubbletter(s: Struktur, klassId: string, amneId: string, nyaProv: string[]): MagmaDubblett[] {
  const elevIds = new Set(s.elever.filter((e) => e.klassId === klassId).map((e) => e.id));
  const nyaNamn = new Set(nyaProv.map((p) => p.trim().toLowerCase()));
  const nyaId = new Map<string, string>();
  for (const p of nyaProv) { const id = magmaIdentitet(p, s.magmaTyper); if (id !== null && !nyaId.has(id)) nyaId.set(id, p); }
  const gamla = new Map<string, number>();
  for (const r of s.resultat ?? []) {
    if (r.kalla !== 'magma' || r.amneId !== amneId || !elevIds.has(r.elevId) || nyaNamn.has(r.prov.trim().toLowerCase())) continue;
    gamla.set(r.prov, (gamla.get(r.prov) ?? 0) + 1);
  }
  const ut: MagmaDubblett[] = [];
  for (const [gammalt, antal] of gamla) {
    const id = magmaIdentitet(gammalt, s.magmaTyper);
    const nytt = id === null ? undefined : nyaId.get(id);
    if (nytt !== undefined) ut.push({ klassId, amneId, gammalt, nytt, antal });
  }
  return ut.sort((a, b) => a.gammalt.localeCompare(b.gammalt, 'sv', { numeric: true }));
}

// ── Import ───────────────────────────────────────────────────────────────────

export interface MagmaExportVal {
  /** Klassnamnet i filen ('8A') → klass och matematikämne i appen. Klasser utan mål hoppas över. */
  mal: Record<string, { klassId: string; amneId: string }>;
  /** Typval gjorda i förhandsvisningen (testnamnets nyckel → typ) — sparas i magmaTyper och gäller framöver. */
  typer?: Record<string, MagmaValbarTyp>;
  /** Namn i filen som inte finns bland klassens elever läggs till (grupp A). */
  skapaElever: boolean;
  /** Äldre prov som är samma test under ett annat namn — tas bort före importen. */
  ersatt?: Array<{ klassId: string; amneId: string; prov: string }>;
  filnamn: string;
  /** ISO-tidpunkt för filregistret. */
  importerad: string;
  /** Datum för Progression-hämtningen (YYYY-MM-DD) — normalt filens hämtningsdatum. */
  progressionDatum: string;
}

export interface MagmaExportVantande { etikett: string; underlag: ImportUnderlag; fragor: ImportFraga[]; fil: Omit<FilPost, 'id'>; }

export interface MagmaExportKlassUtfall {
  klass: string;
  /** Importerade test (Exit, Diagnos, Läxförhör). */
  tester: number;
  resultat: number;
  /** Lektionsövningar som inte importerades. */
  ovningar: number;
  progressionElever: number;
  nyaElever: string[];
  /** Namn som inte gick att koppla till en elev (resultat och Progression). */
  omatchade: string[];
  /** Äldre prov som ersattes. */
  ersatta: string[];
}

export interface MagmaExportUtfall { s: Struktur; perKlass: MagmaExportKlassUtfall[]; vantande: MagmaExportVantande[]; }

/** Testdefinitionen ur uppgiftstexterna: samma texter = samma test (en omtagning, 'rest', får samma testnyckel). */
export function magmaTestDefUrExport(test: MagmaExportTest): MagmaTestDef {
  const norm = (t: string) => t.replace(/\s+/g, ' ').trim().toLowerCase();
  const uppgifter: MagmaUppgiftDef[] = test.uppgifter.map((u) => ({
    nr: String(u.nr), nyckel: kortHash(norm(u.text)), text: u.text, flerval: false, sida: 0,
    delkapitel: null, formagor: klassaFormaga(u.text, false),
    ...(u.omrade !== '' ? { omrade: u.omrade } : {}), ...(u.niva !== '' ? { niva: u.niva } : {}),
  }));
  return {
    titel: test.namn, filnamn: `magma:${test.magmaId ?? test.namn}`, testNyckel: kortHash(uppgifter.map((u) => u.nyckel).join(',')), uppgifter,
    ...(test.magmaId !== null ? { magmaId: test.magmaId } : {}),
  };
}

/** Lägger till testdefinitionen om testet saknar en; en befintlig (t.ex. ur PDF:en) får område och nivå där de saknas. */
function sparaTestDef(s: Struktur, test: MagmaExportTest): Struktur {
  if (!test.harUppgifter || test.uppgifter.length === 0) return s;
  const fanns = magmaTestForProv(s, test.namn);
  if (fanns === null) return sparaMagmaTest(s, magmaTestDefUrExport(test));
  const perNr = new Map(test.uppgifter.map((u) => [String(u.nr), u]));
  if (!fanns.uppgifter.some((u) => u.omrade === undefined && (perNr.get(u.nr)?.omrade ?? '') !== '')) return s;
  const berikad: MagmaTestDef = {
    ...fanns,
    uppgifter: fanns.uppgifter.map((u) => {
      const x = perNr.get(u.nr);
      return x === undefined ? u : { ...u, ...(u.omrade === undefined && x.omrade !== '' ? { omrade: x.omrade } : {}), ...(u.niva === undefined && x.niva !== '' ? { niva: x.niva } : {}) };
    }),
  };
  return { ...s, magmaTester: (s.magmaTester ?? []).map((t) => (t === fanns ? berikad : t)) };
}

/**
 * Importerar sammanställningen: per klass Exit tickets och Diagnoser som Magma-resultat (rätt/fel per uppgift),
 * testdefinitioner för uppgiftstexterna och en Progression-hämtning. Lektionsövningar hoppas över. Namn som passar
 * flera elever returneras som frågor (Del 181) i stället för att gissas.
 */
export function importeraMagmaExport(s0: Struktur, exp: MagmaExport, val: MagmaExportVal): MagmaExportUtfall {
  let s: Struktur = s0;
  if (val.typer !== undefined && Object.keys(val.typer).length > 0) s = { ...s, magmaTyper: { ...(s.magmaTyper ?? {}), ...val.typer } };
  const perKlass: MagmaExportKlassUtfall[] = [];
  const vantande: MagmaExportVantande[] = [];
  for (const klass of exp.klasser) {
    const mal = val.mal[klass];
    if (mal === undefined) continue;
    const ut: MagmaExportKlassUtfall = { klass, tester: 0, resultat: 0, ovningar: 0, progressionElever: 0, nyaElever: [], omatchade: [], ersatta: [] };
    for (const e of val.ersatt ?? []) {
      if (e.klassId !== mal.klassId) continue;
      s = taBortMagmaProv(s, e.amneId, e.prov);
      ut.ersatta.push(e.prov);
    }
    const tester = exp.tester.filter((t) => t.klass === klass);
    const typade = tester.filter((t) => magmaExportTestInfo(t, s.magmaTyper).importeras);
    ut.ovningar = tester.length - typade.length;
    // Ett test som ingen elev gjort ger inga resultat — det registreras inte
    const importeras = typade.filter((t) => t.elever.length > 0);
    const prog = exp.progression.find((p) => p.klass === klass);
    if (val.skapaElever) {
      // Bara namn som ingen elev passar — ett namn som passar flera blir en fråga, aldrig en ny elev
      const namn = [...new Set([...importeras.flatMap((t) => t.elever.map((e) => e.namn)), ...(prog?.elever.map((e) => e.namn) ?? [])])];
      for (const n of namn) {
        if (matchaElevKandidater(s, mal.klassId, n).kandidater.length > 0) continue;
        s = laggTillElev(s, { id: nyttId('elev'), klassId: mal.klassId, namn: n, grupp: 'A' });
        ut.nyaElever.push(n);
      }
    }
    for (const t of importeras) {
      const underlag: ImportUnderlag = {
        klassId: mal.klassId, amneId: mal.amneId, kalla: 'magma', prov: t.namn, datum: t.datum,
        rader: t.elever.map((e) => ({ namn: e.namn, poang: e.poang, maxPoang: e.maxPoang, ...(e.svar.length > 0 ? { svar: e.svar } : {}) })),
      };
      const u = importeraResultat(s, underlag);
      const fil = { amneId: mal.amneId, filnamn: `${val.filnamn} › ${t.namn}`, importerad: val.importerad, kalla: 'magma' as const, prov: t.namn, datum: t.datum };
      s = registreraFil(u.s, { ...fil, traffar: u.traffar });
      s = sparaTestDef(s, t);
      ut.tester += 1; ut.resultat += u.traffar;
      ut.omatchade.push(...u.omatchade);
      if (u.fragor.length > 0) vantande.push({ etikett: `${klass} · ${t.namn}`, underlag, fragor: u.fragor, fil });
    }
    if (prog !== undefined) {
      const elever: Record<string, string> = {};
      for (const e of prog.elever) {
        const m = matchaElevKandidater(s, mal.klassId, e.namn);
        if (m.elev === null) { ut.omatchade.push(e.namn); continue; }
        elever[m.elev.id] = e.koder;
      }
      if (Object.keys(elever).length > 0) {
        const post: MagmaProgression = { klassId: mal.klassId, datum: val.progressionDatum, kunskaper: prog.kunskaper, elever };
        s = sparaMagmaProgression(s, post);
        ut.progressionElever = Object.keys(elever).length;
      }
    }
    ut.omatchade = [...new Set(ut.omatchade)].sort((a, b) => a.localeCompare(b, 'sv'));
    perKlass.push(ut);
  }
  return { s, perKlass, vantande };
}

/** Klassens matematikämne: 'Matematik' före andra ämnen med matematik i namnet (inte MaNOTk-stödet). */
export function matematikAmne<A extends { id: string; klassId: string; namn: string }>(amnen: A[], klassId: string): A | undefined {
  const egna = amnen.filter((a) => a.klassId === klassId);
  return egna.find((a) => /^\s*matematik\s*$/i.test(a.namn)) ?? egna.find((a) => /matematik|matte/i.test(a.namn) && !/stöd|spec/i.test(a.namn));
}
