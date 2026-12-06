/**
 * Del 309 · Olika körningar av samma quiz. (Ring 1, I2: ingen fetch/DOM/lagring.)
 *
 * En ny import av samma quiz ersätter elevens tidigare resultat: en omstart eller en rättad fil ska inte bli en
 * dubblett. Men samma quiz kan köras igen en annan dag (ett nytt läxförhör på samma begrepp, en övning som görs
 * om), och då är det två körningar som båda ska stå kvar. Här avgörs vilka tidigare körningar appen är SÄKER på
 * är andra körningar. Allt detta måste gälla:
 *
 *   1. Socrative-förhör (läxförhör, exit ticket, övning). Magma och DigiExam har egna regler (Del 152, Del 176).
 *   2. En annan dag än den nya körningen. Samma dag är en omstart eller en rättad fil och ersätts som förut.
 *   3. En annan fil: inte samma filnamn och inte samma starttid som den nya filen. En rapport som laddats ner två
 *      gånger, eller en fil som importeras om efter att datumet rättats (Del 256) eller planeringen flyttats, är
 *      samma körning.
 *   4. En riktig körning: minst 30 % av elevernas möjliga svar, eller en fil läraren har valt att behålla.
 *      Ett avbrutet quiz (Del 242: väldigt få har gjort det) är ingen egen körning. Det blandas aldrig ihop med en
 *      ny körning, utan ersätts som förut — och det som blir kvar av det tas om hand av quizvakten.
 *
 * Går något av det inte att avgöra ersätts det tidigare resultatet, precis som förut.
 */
import { importeraResultat, type FilPost, type ImportUnderlag, type ImportUtfall, type Resultat, type ResultatKalla } from './resultat.js';
import { LAGSTA_SVARSANDEL, svarsandelForFil } from './quizvakt.js';
import { tolkaSocrativeFilnamn } from './socrative.js';
import type { Struktur } from './typer.js';

const SOCRATIVE: ReadonlySet<ResultatKalla> = new Set<ResultatKalla>(['socrative-laxforhor', 'socrative-exit', 'socrative-ovning']);

/** Varför en tidigare körning står kvar eller ersätts. */
export type KorningSkal = 'olika-korningar' | 'samma-dag' | 'samma-fil' | 'avbruten' | 'okand';

export const KORNING_SKAL_TEXT: Record<KorningSkal, string> = {
  'olika-korningar': 'en annan körning en annan dag – står kvar',
  'samma-dag': 'samma dag – ersätts (omstart eller rättad fil)',
  'samma-fil': 'samma fil – ersätts',
  avbruten: 'avbrutet quiz (under 30 % av de möjliga svaren) – ingen egen körning, ersätts',
  okand: 'går inte att avgöra – ersätts som förut',
};

/** En tidigare körning av samma quiz i klassen. */
export interface TidigareKorning {
  datum: string;
  /** Klockslaget körningen startade, när det är känt. */
  tid?: string;
  amneId?: string;
  /** Elever med resultat i körningen. */
  elever: number;
  /** Andel av elevernas möjliga svar (0–1); null när den inte går att räkna. */
  andel: number | null;
  skal: KorningSkal;
  /** true = körningen står kvar när den nya importeras. */
  behalls: boolean;
}

const starttid = (filnamn: string): string | null => tolkaSocrativeFilnamn(filnamn)?.startUtc ?? null;

/**
 * De tidigare körningarna av samma quiz (samma typ och namn) i klassen, och om de står kvar när underlaget
 * importeras. `filnamn` är den nya filens namn; utan det går en omimport inte att känna igen, och då står bara
 * körningar med känt och annat klockslag kvar.
 */
export function tidigareKorningar(s: Struktur, u: ImportUnderlag, filnamn?: string): TidigareKorning[] {
  if (!SOCRATIVE.has(u.kalla)) return [];
  const prov = u.prov.trim();
  const iKlassen = new Set(s.elever.filter((e) => e.klassId === u.klassId).map((e) => e.id));
  const perDag = new Map<string, Resultat[]>();
  for (const r of s.resultat ?? []) {
    if (r.kalla !== u.kalla || r.prov !== prov || !iKlassen.has(r.elevId)) continue;
    const n = `${r.datum}|${r.amneId ?? ''}`;
    perDag.set(n, [...(perDag.get(n) ?? []), r]);
  }
  const register = s.filregister ?? [];
  const nyStart = filnamn === undefined ? null : starttid(filnamn);
  const sammaFil = (f: FilPost) => filnamn !== undefined && (f.filnamn === filnamn || (nyStart !== null && starttid(f.filnamn) === nyStart));
  // Filen har importerats förut: körningen med filens datum är samma körning (utan datum går den inte att peka ut)
  const omimport = u.amneId === undefined ? undefined : register.find((f) => f.amneId === u.amneId && f.kalla === u.kalla && sammaFil(f));
  const ut: TidigareKorning[] = [];
  for (const rs of perDag.values()) {
    const { datum, amneId } = rs[0];
    const tid = rs.map((r) => r.tid).filter((t): t is string => t !== undefined).sort()[0];
    const filer = register.filter((f) => f.amneId === amneId && f.kalla === u.kalla && f.prov === prov && f.datum === datum);
    const andel = amneId === undefined ? null
      : svarsandelForFil(s, { id: '', amneId, filnamn: '', importerad: '', kalla: u.kalla, prov, datum })?.andel ?? null;
    const behallen = filer.some((f) => f.behallTrotsFaSvar === true);
    let skal: KorningSkal;
    if (datum === u.datum) skal = 'samma-dag';
    else if (filer.some(sammaFil) || (omimport !== undefined && (omimport.datum === undefined || omimport.datum === datum))) skal = 'samma-fil';
    else if (filer.length === 0 && (tid === undefined || u.tid === undefined)) skal = 'okand';
    else if (filer.length === 0 && tid === u.tid) skal = 'samma-fil';
    else if (behallen || (andel !== null && andel >= LAGSTA_SVARSANDEL)) skal = 'olika-korningar';
    else skal = andel === null ? 'okand' : 'avbruten';
    ut.push({
      datum, ...(tid !== undefined ? { tid } : {}), ...(amneId !== undefined ? { amneId } : {}),
      elever: new Set(rs.map((r) => r.elevId)).size, andel, skal, behalls: skal === 'olika-korningar',
    });
  }
  return ut.sort((a, b) => a.datum.localeCompare(b.datum) || (a.tid ?? '').localeCompare(b.tid ?? ''));
}

export interface KorningsImport extends ImportUtfall {
  /** Underlaget som importerades, med dagarna som står kvar — sparas för en senare import med lärarens svar (Del 181). */
  underlag: ImportUnderlag;
  tidigare: TidigareKorning[];
  /** Elever i den nya körningen som nu har resultat från mer än en körning av quizet. */
  flera: number;
}

/**
 * Importerar en Socrative-körning: som `importeraResultat`, men tidigare körningar av samma quiz som säkert är
 * andra körningar (se överst) står kvar i stället för att ersättas.
 */
export function importeraKorning(s: Struktur, u: ImportUnderlag, filnamn?: string): KorningsImport {
  const tidigare = tidigareKorningar(s, u, filnamn);
  const behall = [...new Set(tidigare.filter((t) => t.behalls).map((t) => t.datum))];
  const underlag: ImportUnderlag = { ...u };
  if (behall.length > 0) underlag.behallKorningar = behall;
  else delete underlag.behallKorningar;
  const utfall = importeraResultat(s, underlag);
  let flera = 0;
  if (behall.length > 0) {
    const prov = u.prov.trim();
    const dagar = new Map<string, Set<string>>();
    for (const r of utfall.s.resultat ?? []) {
      if (r.kalla !== u.kalla || r.prov !== prov) continue;
      dagar.set(r.elevId, (dagar.get(r.elevId) ?? new Set()).add(r.datum));
    }
    for (const d of dagar.values()) if (d.has(u.datum) && d.size > 1) flera += 1;
  }
  return { ...utfall, underlag, tidigare, flera };
}
