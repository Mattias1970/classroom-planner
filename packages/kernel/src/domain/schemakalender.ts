/**
 * Del 304 · Schemat som kalender i mobilen: zoomnivåerna (en dag … hela läsåret), vilka dagar och veckor en nivå
 * visar runt ett fokusdatum, hur zoom och bläddring flyttar fokus, och passen i ett datumintervall.
 *
 * Nivåerna: 1–4 dagar och 1–2 veckor visas som ett tidsschema (kolumner per dag, passen på sina klockslag);
 * 3 veckor, 1–3 månader, terminen och läsåret som ett rutnät med en rad per vecka och en ruta per vardag.
 * Zoomar man in försvinner en dag i taget tills en dag är kvar; zoomar man ut kommer fler dagar, veckor, månader,
 * terminen och sist hela läsåret.
 */
import { kalenderHandelser } from './kalender.js';
import { isoVecka } from './skolar.js';
import type { Struktur } from './typer.js';

export type SchemaNiva = 'd1' | 'd2' | 'd3' | 'd4' | 'v1' | 'v2' | 'v3' | 'm1' | 'm2' | 'm3' | 'termin' | 'lasar';
/** Från mest inzoomad (en dag) till mest utzoomad (läsåret). */
export const SCHEMA_NIVAER: readonly SchemaNiva[] = ['d1', 'd2', 'd3', 'd4', 'v1', 'v2', 'v3', 'm1', 'm2', 'm3', 'termin', 'lasar'];
export const SCHEMA_NIVA_NAMN: Record<SchemaNiva, string> = {
  d1: '1 dag', d2: '2 dagar', d3: '3 dagar', d4: '4 dagar', v1: '1 vecka', v2: '2 veckor', v3: '3 veckor',
  m1: '1 månad', m2: '2 månader', m3: '3 månader', termin: 'Terminen', lasar: 'Läsåret',
};
export const SCHEMA_STANDARDNIVA: SchemaNiva = 'v1';

export const arSchemaNiva = (x: unknown): x is SchemaNiva => typeof x === 'string' && (SCHEMA_NIVAER as readonly string[]).includes(x);

const DAG_MS = 86_400_000;
const tid = (d: string) => Date.parse(`${d}T12:00:00Z`);
const datum = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const plus = (d: string, n: number) => datum(tid(d) + n * DAG_MS);
const veckodag = (d: string) => new Date(tid(d)).getUTCDay();          // 0 = söndag
const arVardag = (d: string) => { const w = veckodag(d); return w >= 1 && w <= 5; };
const mandagen = (d: string) => plus(d, -((veckodag(d) + 6) % 7));
/** Datumet om det är en vardag, annars måndagen efter. */
const vardagFran = (d: string) => (arVardag(d) ? d : plus(mandagen(d), 7));
/** `n` vardagar framåt (eller bakåt) från en vardag. */
function vardagarFram(d: string, n: number): string {
  let x = vardagFran(d);
  const steg = n < 0 ? -1 : 1;
  for (let i = 0; i < Math.abs(n); i += 1) { do { x = plus(x, steg); } while (!arVardag(x)); }
  return x;
}
const manadStart = (d: string) => `${d.slice(0, 7)}-01`;
function plusManader(d: string, n: number): string {
  const y = Number(d.slice(0, 4)); const m = Number(d.slice(5, 7)) - 1 + n;
  const ar = y + Math.floor(m / 12); const man = ((m % 12) + 12) % 12;
  return `${ar}-${String(man + 1).padStart(2, '0')}-01`;
}
const manadSlut = (d: string) => plus(plusManader(manadStart(d), 1), -1);

/** Terminerna i ett läsår: hösten från läsårets start till nyår, våren från nyår till läsårets slut. */
function terminFor(d: string, skolar: { start: string; slut: string }): { fran: string; till: string; ht: boolean } {
  const hostAr = Number(skolar.start.slice(0, 4));
  const htSlut = `${hostAr}-12-31`;
  return d <= htSlut ? { fran: skolar.start, till: htSlut, ht: true } : { fran: `${hostAr + 1}-01-01`, till: skolar.slut, ht: false };
}

export interface SchemaVecka { mandag: string; nr: number; dagar: Array<{ datum: string; i: boolean }> }
export interface SchemaOmfang {
  niva: SchemaNiva;
  /** Första och sista dagen nivån gäller. */
  fran: string; till: string;
  /** 'tid' = kolumner per dag med klockslag; 'manad' = en rad per vecka och en ruta per vardag. */
  vy: 'tid' | 'manad';
  /** Vardagarna i omfånget, i ordning. */
  dagar: string[];
  /** Veckorna som berörs, med sina fem vardagar (`i` = hör till omfånget). */
  veckor: SchemaVecka[];
}

function veckorMellan(fran: string, till: string): SchemaVecka[] {
  const ut: SchemaVecka[] = [];
  for (let m = mandagen(fran); m <= till; m = plus(m, 7)) {
    ut.push({ mandag: m, nr: isoVecka(m), dagar: [0, 1, 2, 3, 4].map((i) => { const d = plus(m, i); return { datum: d, i: d >= fran && d <= till }; }) });
  }
  return ut;
}

/** Vad nivån visar runt `fokus`. */
export function schemaOmfang(niva: SchemaNiva, fokus: string, skolar: { start: string; slut: string }): SchemaOmfang {
  let fran: string; let till: string;
  if (niva === 'd1' || niva === 'd2' || niva === 'd3' || niva === 'd4') {
    const n = Number(niva.slice(1));
    fran = vardagFran(fokus); till = vardagarFram(fran, n - 1);
  } else if (niva === 'v1' || niva === 'v2' || niva === 'v3') {
    fran = mandagen(fokus); till = plus(fran, 7 * Number(niva.slice(1)) - 3);
  } else if (niva === 'm1' || niva === 'm2' || niva === 'm3') {
    fran = manadStart(fokus); till = manadSlut(plusManader(fran, Number(niva.slice(1)) - 1));
  } else if (niva === 'termin') {
    ({ fran, till } = terminFor(fokus, skolar));
  } else {
    fran = skolar.start; till = skolar.slut;
  }
  const dagar: string[] = [];
  for (let d = vardagFran(fran); d <= till; d = vardagarFram(d, 1)) dagar.push(d);
  const vy = niva === 'd1' || niva === 'd2' || niva === 'd3' || niva === 'd4' || niva === 'v1' || niva === 'v2' ? 'tid' : 'manad';
  return { niva, fran, till, vy, dagar, veckor: veckorMellan(fran, till) };
}

/**
 * Zoom: `riktning` 1 = in (färre dagar, en nivå i taget), -1 = ut (fler). Zoomar man in till några dagar hålls i dag
 * kvar i bilden om den syntes, annars börjar dagarna där omfånget började. Zoomar man ut hamnar det man såg i det
 * större omfånget.
 */
export function schemaZooma(niva: SchemaNiva, fokus: string, riktning: 1 | -1, idag: string, skolar: { start: string; slut: string }): { niva: SchemaNiva; fokus: string } {
  const i = SCHEMA_NIVAER.indexOf(niva);
  const ny = SCHEMA_NIVAER[Math.max(0, Math.min(SCHEMA_NIVAER.length - 1, i - riktning))];
  if (ny === niva) return { niva, fokus };
  const nu = schemaOmfang(niva, fokus, skolar);
  const synligIdag = nu.dagar.includes(idag);
  if (ny === 'd1' || ny === 'd2' || ny === 'd3' || ny === 'd4') {
    const n = Number(ny.slice(1));
    const dagar = nu.dagar.length > 0 ? nu.dagar : [vardagFran(fokus)];
    const onskad = synligIdag ? dagar.indexOf(idag) : 0;
    const start = Math.max(0, Math.min(onskad, dagar.length - n));
    return { niva: ny, fokus: dagar[start] ?? dagar[0] };
  }
  return { niva: ny, fokus: synligIdag ? idag : nu.fran };
}

/** Bläddra ett omfång bakåt (-1) eller framåt (1). Läsåret bläddras inte. */
export function schemaBladdra(niva: SchemaNiva, fokus: string, riktning: 1 | -1, skolar: { start: string; slut: string }): string {
  if (niva === 'd1' || niva === 'd2' || niva === 'd3' || niva === 'd4') return vardagarFram(fokus, riktning * Number(niva.slice(1)));
  if (niva === 'v1' || niva === 'v2' || niva === 'v3') return plus(mandagen(fokus), riktning * 7 * Number(niva.slice(1)));
  if (niva === 'm1' || niva === 'm2' || niva === 'm3') return plusManader(manadStart(fokus), riktning * Number(niva.slice(1)));
  if (niva === 'termin') {
    const t = terminFor(fokus, skolar);
    if (riktning === 1) return t.ht ? plus(t.till, 1) : t.fran;
    return t.ht ? t.fran : skolar.start;
  }
  return fokus;
}

/** Ett pass i kalendern — det som behövs för att rita det; lektionen öppnas med mobilvyns pass för dagen. */
export interface KalenderPass {
  datum: string; start: string; slut: string;
  klassNamn: string; amnesNamn: string; amneId: string | null;
  /** Lektionen: '3.2 Cirkelns area', 'Ingen planering' … */
  avsnitt: string;
  amnesFarg: string; kapitelFarg: string;
  /** Halvklass: gruppen — saknas när båda grupperna har samma lektion (då står passet en gång). */
  grupp?: 'A' | 'B';
}

/** Passen från och med `fran` till och med `till`, per datum. Halvklassernas likadana pass står en gång. */
export function mobilKalender(s: Struktur, skolarId: string, fran: string, till: string, idag: string): Map<string, KalenderPass[]> {
  const ut = new Map<string, KalenderPass[]>();
  for (const h of kalenderHandelser(s, skolarId, idag)) {
    if (h.datum < fran || h.datum > till) continue;
    const lista = ut.get(h.datum) ?? [];
    const lik = lista.find((p) => p.start === h.start && p.slut === h.slut && p.amnesNamn === h.amnesNamn && p.klassNamn === h.klassNamn && p.avsnitt === h.avsnitt);
    if (lik !== undefined) { delete lik.grupp; continue; }
    lista.push({ datum: h.datum, start: h.start, slut: h.slut, klassNamn: h.klassNamn, amnesNamn: h.amnesNamn, amneId: h.amneId ?? null, avsnitt: h.avsnitt.replace(/^🧪\s*/u, ''),
      amnesFarg: h.amnesFarg, kapitelFarg: h.kapitelFarg, ...(h.grupp !== undefined ? { grupp: h.grupp } : {}) });
    ut.set(h.datum, lista);
  }
  for (const l of ut.values()) l.sort((a, b) => a.start.localeCompare(b.start) || a.klassNamn.localeCompare(b.klassNamn, 'sv', { numeric: true }));
  return ut;
}
