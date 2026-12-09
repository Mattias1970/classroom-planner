/**
 * Del 273 · Planeringsgrupper. En grupp är en eller flera av klassens elever som följer klassens planering —
 * samma lektioner och datum — men kan ha **egen BAM** och **eget arbete**. Klassens arbete står då som extra.
 *
 * - Gruppen hör till klassen och gäller i alla klassens ämnen; i ett enskilt ämne kan elever läggas till eller
 *   tas bort (`perAmne`).
 * - Gruppen kan väljas ur resultatgrupperna (Resultat → Trendkluster, t.ex. Riskzon). Resultatgruppen sparas
 *   inte: den räknas ur resultaten varje gång, så det syns vilken resultatgrupp varje elev tillhör just nu och
 *   vilka resultatgrupper som finns i planeringsgruppen.
 * - Eftersom gruppen följer klassens lektioner finns den automatiskt i varje planering som läggs in i klassen.
 *
 * (Ring 1, I2: ren logik.)
 */
import { amnesPlanFor, elevernaIKlassen, hamtaLektionsplan, lektionsNamn, nyttId, sorteraKlasser } from './struktur.js';
import { KLUSTER_NAMN, trendKluster, type Kluster } from './dashboard.js';
import { BAM_TYPNAMN_FLERA, bamGruppFor, bamTypFor, lektionensBam, mallensTyp, type LektionensBam } from './bammall.js';
import { effektivaNivaer, tavelTidslinje } from './lektionskort.js';
import { delkapitelKod } from './bok.js';
import { nivaKarta, provlapp, provlappForOmfang, type Provlapp } from './provlapp.js';
import type { Amne, BamDel, BamMall, BamTyp, Elev, GruppLektion, GruppNiva, LektionsTyp, NivaEtiketter, PlaneringsGrupp, Struktur } from './typer.js';

const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const har = (x: string | undefined | null): x is string => x !== undefined && x !== null && x.trim() !== '' && x.trim() !== '—';
const unika = (x: string[]) => [...new Set(x)];

/** Klassens grupper i namnordning. */
export function klassensGrupper(s: Struktur, klassId: string): PlaneringsGrupp[] {
  return (s.planeringsGrupper ?? []).filter((g) => g.klassId === klassId).sort((a, b) => a.namn.localeCompare(b.namn, 'sv', { numeric: true }));
}

/** Grupperna i ämnets klass. */
export function amnetsGrupper(s: Struktur, amneId: string): PlaneringsGrupp[] {
  const a = s.amnen.find((x) => x.id === amneId);
  return a === undefined ? [] : klassensGrupper(s, a.klassId);
}

/** Ett ledigt namn för en ny grupp i klassen: 'Grupp 1', 'Grupp 2' … */
export function ledigtGruppnamn(s: Struktur, klassId: string): string {
  const namn = new Set(klassensGrupper(s, klassId).map((g) => g.namn.toLowerCase()));
  for (let i = 1; ; i += 1) if (!namn.has(`grupp ${i}`)) return `Grupp ${i}`;
}

/**
 * Sparar en grupp (ny eller ändrad): namn och vilka elever som är med i alla ämnen.
 * Del 315 · `niva` och `automatisk` sätts när de skickas med (`automatisk: null` stänger av det automatiska urvalet).
 * En grupp som tar med Riskzon automatiskt får sparas utan egna elever — den fylls ur resultaten.
 */
export function sparaGrupp(s: Struktur, g: { id?: string; klassId: string; namn: string; elevIds: string[]; niva?: GruppNiva; automatisk?: 'riskzon' | null }): { s: Struktur; id: string } {
  const namn = g.namn.trim();
  if (namn === '') throw new Error('Ge gruppen ett namn.');
  if (!s.klasser.some((k) => k.id === g.klassId)) throw new Error('Klassen finns inte.');
  const iKlassen = new Set(s.elever.filter((e) => e.klassId === g.klassId).map((e) => e.id));
  const elevIds = unika(g.elevIds).filter((id) => iKlassen.has(id));
  const alla = s.planeringsGrupper ?? [];
  const gammal = g.id === undefined ? undefined : alla.find((x) => x.id === g.id);
  if (g.id !== undefined && gammal === undefined) throw new Error('Gruppen finns inte.');
  const automatisk = g.automatisk === undefined ? gammal?.automatisk : g.automatisk ?? undefined;
  if (elevIds.length === 0 && automatisk === undefined) throw new Error('Välj minst en elev till gruppen.');
  if (klassensGrupper(s, g.klassId).some((x) => x.id !== g.id && x.namn.toLowerCase() === namn.toLowerCase())) throw new Error(`Klassen har redan en grupp som heter ”${namn}”.`);
  const tillagg = (x: PlaneringsGrupp): PlaneringsGrupp => {
    const ny: PlaneringsGrupp = { ...x, ...(g.niva !== undefined ? { niva: g.niva } : {}), ...(automatisk !== undefined ? { automatisk } : {}) };
    if (ny.niva === 'stod') delete ny.niva;
    if (automatisk === undefined) delete ny.automatisk;
    return ny;
  };
  // Del 321 · En elev har en färg: de valda tas ur klassens grupper med en annan nivå (de som inte valts ligger kvar
  // i sina färggrupper). Grupper med samma nivå rörs inte.
  const nyNiva = g.niva ?? (gammal !== undefined ? gruppensNiva(gammal) : 'stod');
  const valdaSet = new Set(elevIds);
  const forut = alla;
  const utanAndraFarger = alla.map((x) => (x.klassId !== g.klassId || x.id === g.id || gruppensNiva(x) === nyNiva || !x.elevIds.some((id) => valdaSet.has(id))
    ? x : { ...x, elevIds: x.elevIds.filter((id) => !valdaSet.has(id)) }));
  s = utanAndraFarger === forut ? s : { ...s, planeringsGrupper: utanAndraFarger };
  if (gammal !== undefined) {
    // En elev som nu är med i alla ämnen behöver inte stå som tillagd i ett enskilt ämne
    const perAmne = Object.fromEntries(Object.entries(gammal.perAmne ?? {})
      // Del 315 · ett undantag för en elev som gruppen tar med automatiskt står kvar — läraren har valt bort eleven i ämnet
      .map(([amneId, v]) => [amneId, { med: (v.med ?? []).filter((id) => !elevIds.includes(id)), utan: (v.utan ?? []).filter((id) => elevIds.includes(id) || (automatisk !== undefined && iKlassen.has(id))) }] as const)
      .filter(([, v]) => v.med.length + v.utan.length > 0));
    const ny: PlaneringsGrupp = tillagg({ ...gammal, namn, elevIds, ...(Object.keys(perAmne).length > 0 ? { perAmne } : {}) });
    if (Object.keys(perAmne).length === 0) delete ny.perAmne;
    return { s: riskzonVal({ ...s, planeringsGrupper: (s.planeringsGrupper ?? []).map((x) => (x.id === gammal.id ? ny : x)) }, g.klassId, gammal.automatisk, automatisk), id: gammal.id };
  }
  const id = nyttId('grupp');
  return { s: riskzonVal({ ...s, planeringsGrupper: [...(s.planeringsGrupper ?? []), tillagg({ id, klassId: g.klassId, namn, elevIds })] }, g.klassId, undefined, automatisk), id };
}

/**
 * Del 315 · Läraren stänger av det automatiska urvalet (eller tar bort gruppen): då skapas ingen ny stödgrupp med
 * Riskzon i klassen av sig själv. Slås urvalet på igen får appen skapa den igen.
 */
function riskzonVal(s: Struktur, klassId: string, fore: 'riskzon' | undefined, efter: 'riskzon' | undefined): Struktur {
  const av = s.riskzonGruppAv ?? [];
  if (fore === 'riskzon' && efter === undefined && riskzonGrupp(s, klassId) === null && !av.includes(klassId)) return { ...s, riskzonGruppAv: [...av, klassId] };
  if (efter === 'riskzon' && av.includes(klassId)) {
    const kvar = av.filter((k) => k !== klassId);
    const ny: Struktur = { ...s, riskzonGruppAv: kvar };
    if (kvar.length === 0) delete ny.riskzonGruppAv;
    return ny;
  }
  return s;
}

/** Del 315 · Namnet en ny stödgrupp med Riskzon får: 'Stödgruppen', annars 'Stödgruppen 2' … */
export const STODGRUPP_NAMN = 'Stödgruppen';

/** Del 315 · Klassens grupp som tar med Riskzon automatiskt, eller null. */
export function riskzonGrupp(s: Struktur, klassId: string): PlaneringsGrupp | null {
  return klassensGrupper(s, klassId).find((g) => g.automatisk === 'riskzon') ?? null;
}

/**
 * Del 315 · Skapar klassens stödgrupp som automatiskt tar med eleverna i Riskzon (nivå stöd). Finns en sådan grupp
 * redan lämnas den tillbaka orörd (`ny: false`) — en klass behöver bara en.
 */
export function skapaRiskzonGrupp(s: Struktur, klassId: string): { s: Struktur; id: string; ny: boolean } {
  const finns = riskzonGrupp(s, klassId);
  if (finns !== null) return { s, id: finns.id, ny: false };
  const tagna = new Set(klassensGrupper(s, klassId).map((g) => g.namn.toLowerCase()));
  let namn = STODGRUPP_NAMN;
  for (let i = 2; tagna.has(namn.toLowerCase()); i += 1) namn = `${STODGRUPP_NAMN} ${i}`;
  const r = sparaGrupp(s, { klassId, namn, elevIds: [], niva: 'stod', automatisk: 'riskzon' });
  return { ...r, ny: true };
}

export interface AutoRiskzon {
  s: Struktur;
  /** Klasserna som fick en stödgrupp med Riskzon nu. */
  skapade: Array<{ klassId: string; gruppId: string }>;
  /**
   * Klasser som redan har en egen grupp på stödnivå: ingen ny grupp skapas (då kunde eleverna stå i två grupper) —
   * läraren föreslås låta den gruppen ta med Riskzon automatiskt.
   */
  forslag: Array<{ klassId: string; gruppId: string }>;
}

/**
 * Del 315 · Lägger in Riskzon-eleverna automatiskt: varje klass med elever och ämnen får en stödgrupp som tar med
 * eleverna i Riskzon — utom klasser som redan har en sådan, där läraren har tagit bort den (`riskzonGruppAv`), och
 * klasser som redan har en egen grupp på stödnivå (de blir förslag). `klassIds` begränsar till vissa klasser.
 * Idempotent: körs den igen händer ingenting.
 */
export function autoRiskzonGrupper(s: Struktur, klassIds?: readonly string[]): AutoRiskzon {
  let ut = s;
  const skapade: AutoRiskzon['skapade'] = [];
  const forslag: AutoRiskzon['forslag'] = [];
  for (const k of sorteraKlasser(s.klasser)) {
    if (klassIds !== undefined && !klassIds.includes(k.id)) continue;
    if (riskzonGrupp(ut, k.id) !== null || (ut.riskzonGruppAv ?? []).includes(k.id)) continue;
    if (!ut.elever.some((e) => e.klassId === k.id) || !ut.amnen.some((a) => a.klassId === k.id)) continue;
    const stod = klassensGrupper(ut, k.id).find((g) => gruppensNiva(g) === 'stod');
    if (stod !== undefined) { forslag.push({ klassId: k.id, gruppId: stod.id }); continue; }
    const r = skapaRiskzonGrupp(ut, k.id);
    ut = r.s;
    skapade.push({ klassId: k.id, gruppId: r.id });
  }
  return { s: ut, skapade, forslag };
}

/**
 * Del 313 · Gruppens nivåer. Stöd är förvalt — så har grupperna fungerat sedan Del 273.
 * Del 314 · Nivåerna heter som färgerna i startuppgifterna: Grön (enklare uppgifter, E-nivå), Blå (klassens
 * uppgifter) och Röd (högre nivå).
 */
export const GRUPP_NIVAER: GruppNiva[] = ['stod', 'ordinarie', 'hogre'];
export const GRUPP_NIVA_NAMN: Record<GruppNiva, string> = { stod: 'Grön', ordinarie: 'Blå', hogre: 'Röd' };
export const gruppensNiva = (g: Pick<PlaneringsGrupp, 'niva'>): GruppNiva => g.niva ?? 'stod';
/**
 * Del 315 · Nivåns färg som namn — samma som startuppgifternas versioner: grön = stöd (riskgruppen), blå =
 * ordinarie (klassen), röd = högre nivå. (Färgen som CSS-värde är `GRUPP_NIVA_FARG` i lektionsblock.ts, Del 314.)
 */
export const GRUPP_NIVA_FARGNAMN: Record<GruppNiva, 'gron' | 'bla' | 'rod'> = { stod: 'gron', ordinarie: 'bla', hogre: 'rod' };
export const GRUPP_NIVA_PRICK: Record<GruppNiva, string> = { stod: '🟢', ordinarie: '🔵', hogre: '🔴' };

/** Del 313 · Väljer gruppens nivå: styr vilka av klassens uppgifter som är gruppens arbete när läraren inte har skrivit något eget. */
export function sattGruppNiva(s: Struktur, gruppId: string, niva: GruppNiva): Struktur {
  const g = hitta(s, gruppId);
  const ny: PlaneringsGrupp = { ...g, niva };
  if (niva === 'stod') delete ny.niva;
  return { ...s, planeringsGrupper: (s.planeringsGrupper ?? []).map((x) => (x.id === g.id ? ny : x)) };
}

/** Tar bort gruppen och dess egna delar och arbete på lektionerna. Del 315: en borttagen stödgrupp med Riskzon skapas inte igen av sig själv. */
export function taBortGrupp(s: Struktur, id: string): Struktur {
  const g = (s.planeringsGrupper ?? []).find((x) => x.id === id);
  const ut: Struktur = { ...s, planeringsGrupper: (s.planeringsGrupper ?? []).filter((x) => x.id !== id), gruppLektioner: (s.gruppLektioner ?? []).filter((x) => x.gruppId !== id) };
  return g === undefined ? ut : riskzonVal(ut, g.klassId, g.automatisk, undefined);
}

const hitta = (s: Struktur, id: string): PlaneringsGrupp => {
  const g = (s.planeringsGrupper ?? []).find((x) => x.id === id);
  if (g === undefined) throw new Error('Gruppen finns inte.');
  return g;
};

/**
 * Elev-id:n som läraren har valt till gruppen — i alla ämnen, eller i ett visst ämne (med ämnets tillägg och
 * undantag). Del 315: eleverna som en automatisk grupp tar med ur Riskzon ingår inte här — se `gruppensElevIdsI`.
 */
export function gruppensElevIds(g: PlaneringsGrupp, amneId?: string): string[] {
  if (amneId === undefined) return g.elevIds;
  const v = g.perAmne?.[amneId];
  const utan = new Set(v?.utan ?? []);
  return unika([...g.elevIds.filter((id) => !utan.has(id)), ...(v?.med ?? [])]);
}

/**
 * Del 315 · Eleverna som gruppen tar med automatiskt: i ett ämne de som är i Riskzon i ämnet, i alla ämnen de som är
 * i Riskzon i något av klassens ämnen. Räknas ur resultaten varje gång — ingenting om urvalet sparas.
 */
export function automatiskaElevIds(s: Struktur, g: PlaneringsGrupp, amneId?: string): string[] {
  if (g.automatisk !== 'riskzon') return [];
  if (amneId !== undefined) return eleverIResultatgrupp(s, g.klassId, 'riskzon', amneId);
  return unika(s.amnen.filter((a) => a.klassId === g.klassId).flatMap((a) => eleverIResultatgrupp(s, g.klassId, 'riskzon', a.id)));
}

/**
 * Del 315 · Hela gruppen: lärarens val (`gruppensElevIds`) och — i en automatisk grupp — eleverna i Riskzon, utom de
 * som läraren har tagit bort i just det ämnet.
 */
export function gruppensElevIdsI(s: Struktur, g: PlaneringsGrupp, amneId?: string): string[] {
  const valda = gruppensElevIds(g, amneId);
  const auto = automatiskaElevIds(s, g, amneId);
  if (auto.length === 0) return valda;
  const utan = new Set(amneId === undefined ? [] : g.perAmne?.[amneId]?.utan ?? []);
  return unika([...valda, ...auto.filter((id) => !utan.has(id))]);
}

/** Gruppens elever (de som går i klassen nu), i namnordning — i alla ämnen eller i ett visst ämne. Del 315: med Riskzon i en automatisk grupp. */
export function gruppensElever(s: Struktur, g: PlaneringsGrupp, amneId?: string): Elev[] {
  const ids = new Set(gruppensElevIdsI(s, g, amneId));
  return elevernaIKlassen(s, g.klassId).filter((e) => ids.has(e.id)).sort((a, b) => a.namn.localeCompare(b.namn, 'sv'));
}

/** Lägger till eller tar bort en elev i gruppen i **ett** ämne — gruppen i övriga ämnen ändras inte. */
export function sattGruppElevIAmne(s: Struktur, gruppId: string, amneId: string, elevId: string, med: boolean): Struktur {
  const g = hitta(s, gruppId);
  const amne = s.amnen.find((a) => a.id === amneId);
  if (amne === undefined || amne.klassId !== g.klassId) throw new Error('Ämnet hör inte till gruppens klass.');
  if (!s.elever.some((e) => e.id === elevId && e.klassId === g.klassId)) throw new Error('Eleven går inte i klassen.');
  const v = g.perAmne?.[amneId] ?? {};
  // Del 315 · En elev som gruppen tar med automatiskt (Riskzon i ämnet) räknas som en av gruppens: att ta bort hen är ett undantag i ämnet
  const iGrunden = g.elevIds.includes(elevId) || automatiskaElevIds(s, g, amneId).includes(elevId);
  const ny = {
    med: iGrunden ? (v.med ?? []).filter((id) => id !== elevId) : med ? unika([...(v.med ?? []), elevId]) : (v.med ?? []).filter((id) => id !== elevId),
    utan: iGrunden ? (med ? (v.utan ?? []).filter((id) => id !== elevId) : unika([...(v.utan ?? []), elevId])) : (v.utan ?? []).filter((id) => id !== elevId),
  };
  const perAmne = { ...(g.perAmne ?? {}), [amneId]: ny };
  if (ny.med.length + ny.utan.length === 0) delete perAmne[amneId];
  const uppdaterad: PlaneringsGrupp = { ...g, perAmne };
  if (Object.keys(perAmne).length === 0) delete uppdaterad.perAmne;
  return { ...s, planeringsGrupper: (s.planeringsGrupper ?? []).map((x) => (x.id === g.id ? uppdaterad : x)) };
}

/** Grupperna eleven är med i — i alla ämnen eller i ett visst ämne. */
export function elevensGrupper(s: Struktur, elevId: string, amneId?: string): PlaneringsGrupp[] {
  const e = s.elever.find((x) => x.id === elevId);
  return e === undefined ? [] : klassensGrupper(s, e.klassId).filter((g) => gruppensElevIdsI(s, g, amneId).includes(elevId));
}

// ── Resultatgrupper (Resultat → Trendkluster) ─────────────────────────────────────────────────────────────

/** Elevens resultatgrupp i klassen (Trendkluster), räknad på ett ämnes resultat eller på alla ämnen. Elever utan resultat saknas. */
export function resultatgrupper(s: Struktur, klassId: string, amneId?: string): Map<string, Kluster> {
  const ut = new Map<string, Kluster>();
  for (const g of trendKluster(s, { klassId, ...(amneId !== undefined ? { amneId } : {}) })) for (const e of g.elever) ut.set(e.id, g.kluster);
  return ut;
}

/**
 * Del 315 · Resultatgrupperna per klass och ämne, räknade en gång per struktur: automatiska grupper frågar efter
 * Riskzon för varje pass och varje vy, och Trendkluster är en tung uträkning. Strukturen ändras aldrig på plats.
 */
const resultatgruppCache = new WeakMap<Struktur, Map<string, Map<Kluster, readonly string[]>>>();

/** Klassens elever i en resultatgrupp — för att välja en planeringsgrupp ur t.ex. Riskzon. */
export function eleverIResultatgrupp(s: Struktur, klassId: string, kluster: Kluster, amneId?: string): string[] {
  let perStruktur = resultatgruppCache.get(s);
  if (perStruktur === undefined) { perStruktur = new Map(); resultatgruppCache.set(s, perStruktur); }
  const nyckel = `${klassId}|${amneId ?? ''}`;
  let grupper = perStruktur.get(nyckel);
  if (grupper === undefined) {
    grupper = new Map(trendKluster(s, { klassId, ...(amneId !== undefined ? { amneId } : {}) }).map((g) => [g.kluster, g.elever.map((e) => e.id)] as const));
    perStruktur.set(nyckel, grupper);
  }
  // En kopia: anroparna får lägga till och sortera utan att röra det som sparats
  return [...(grupper.get(kluster) ?? [])];
}

export interface GruppResultat {
  /** Gruppens elever med resultatgrupp (null = inga resultat i urvalet). */
  elever: Array<{ elev: Elev; kluster: Kluster | null }>;
  /** Resultatgrupperna som finns i planeringsgruppen, med antal elever. */
  antal: Array<{ kluster: Kluster | null; namn: string; antal: number }>;
  /** 'Riskzon 3 · Stabil 1 · utan resultat 1' */
  text: string;
}

/**
 * Vilken resultatgrupp varje elev i planeringsgruppen tillhör, och vilka resultatgrupper som finns i gruppen.
 * `iAmne` = gruppens elever i det ämnet (annars gruppen i alla ämnen); `resultatAmne` = ämnet resultaten
 * räknas på (annars alla ämnen).
 */
export function gruppensResultatgrupper(s: Struktur, g: PlaneringsGrupp, iAmne?: string, resultatAmne?: string): GruppResultat {
  const rg = resultatgrupper(s, g.klassId, resultatAmne);
  const elever = gruppensElever(s, g, iAmne).map((elev) => ({ elev, kluster: rg.get(elev.id) ?? null }));
  const ordning: Array<Kluster | null> = ['riskzon', 'ojamn', 'stabil', 'stigande', 'utmarkt', null];
  const antal = ordning.map((kluster) => ({ kluster, namn: kluster === null ? 'utan resultat' : KLUSTER_NAMN[kluster], antal: elever.filter((x) => x.kluster === kluster).length })).filter((x) => x.antal > 0);
  return { elever, antal, text: antal.map((x) => `${x.namn} ${x.antal}`).join(' · ') };
}

// ── Gruppens BAM ──────────────────────────────────────────────────────────────────────────────────────────

/**
 * Väljer gruppens BAM-mall för en lektionstyp i ett ämne från och med ett datum (`mallId: null` tar bort valet —
 * gruppen följer då klassens BAM). Mallen måste höra till ämnets grupp av mallar och till lektionstypen.
 */
export function sattGruppBam(s: Struktur, gruppId: string, val: { amneId: string; typ: BamTyp; mallId: string | null; fran: string }): Struktur {
  const g = hitta(s, gruppId);
  const amne = s.amnen.find((a) => a.id === val.amneId);
  if (amne === undefined || amne.klassId !== g.klassId) throw new Error('Ämnet hör inte till gruppens klass.');
  const ovriga = (g.bamVal ?? []).filter((v) => !(v.amneId === val.amneId && v.typ === val.typ));
  let bamVal = ovriga;
  if (val.mallId !== null) {
    if (!DATUM.test(val.fran)) throw new Error('Välj från vilket datum mallen ska gälla.');
    const m = (s.bamMallar ?? []).find((x) => x.id === val.mallId);
    if (m === undefined || m.grupp !== bamGruppFor(amne.namn)) throw new Error('Välj en mall ur ämnets lista.');
    if (mallensTyp(m) !== val.typ) throw new Error(`”${m.namn}” är en mall för ${BAM_TYPNAMN_FLERA[mallensTyp(m)]} — välj en mall för ${BAM_TYPNAMN_FLERA[val.typ]}.`);
    bamVal = [...ovriga, { amneId: val.amneId, typ: val.typ, mallId: val.mallId, fran: val.fran }];
  }
  const ny: PlaneringsGrupp = { ...g, bamVal };
  if (bamVal.length === 0) delete ny.bamVal;
  return { ...s, planeringsGrupper: (s.planeringsGrupper ?? []).map((x) => (x.id === g.id ? ny : x)) };
}

/** Gruppens egna delar och arbete på en lektion, eller null. */
export function hamtaGruppLektion(s: Struktur, gruppId: string, amneId: string, nyckel: string): GruppLektion | null {
  return (s.gruppLektioner ?? []).find((x) => x.gruppId === gruppId && x.amneId === amneId && x.nyckel === nyckel) ?? null;
}

/**
 * Sätter gruppens egna delar och/eller eget arbete på en lektion. `undefined` lämnar fältet som det är,
 * `null` (eller tom text) tar bort det — gruppen följer då sin mall respektive E-nivåns uppgifter igen.
 */
export function sattGruppLektion(s: Struktur, v: { gruppId: string; amneId: string; nyckel: string; bam?: BamDel[] | null; arbete?: string | null; material?: string | null; film?: string | null }): Struktur {
  hitta(s, v.gruppId);
  const gammal = hamtaGruppLektion(s, v.gruppId, v.amneId, v.nyckel);
  // Del 313 · material att förbereda, och filmen i stället för genomgången
  const material = v.material === undefined ? gammal?.material : har(v.material) ? v.material.trim() : undefined;
  const film = v.film === undefined ? gammal?.film : har(v.film) ? v.film.trim() : undefined;
  const bam = v.bam === undefined ? gammal?.bam : v.bam === null || v.bam.length === 0 ? undefined : v.bam.map((d) => ({ ...d, namn: d.namn.trim(), minuter: Math.max(0, Math.round(d.minuter)) }));
  const arbete = v.arbete === undefined ? gammal?.arbete : har(v.arbete) ? v.arbete.trim() : undefined;
  const ovriga = (s.gruppLektioner ?? []).filter((x) => x !== gammal);
  if (bam === undefined && arbete === undefined && material === undefined && film === undefined) return { ...s, gruppLektioner: ovriga };
  return { ...s, gruppLektioner: [...ovriga, { gruppId: v.gruppId, amneId: v.amneId, nyckel: v.nyckel, ...(bam !== undefined ? { bam } : {}), ...(arbete !== undefined ? { arbete } : {}), ...(material !== undefined ? { material } : {}), ...(film !== undefined ? { film } : {}) }] };
}

/** Del 313 · Genomgången byts mot en film: delen som heter Genomgång blir Film, med samma tid. Finns ingen genomgång ändras ingenting. */
export function bytGenomgangMotFilm(delar: readonly BamDel[]): BamDel[] {
  return delar.map((d) => (/genomgång/i.test(d.namn) ? { ...d, namn: 'Film' } : { ...d }));
}

export interface GruppensBam {
  /** Del 313 · Filmen gruppen ser i stället för genomgången, eller null. */
  film: string | null;
  /** Delarna som gäller för gruppen — undefined = appens standard ur passets längd (som klassen). */
  delar: BamDel[] | undefined;
  /** Varifrån: gruppens egna delar på lektionen, gruppens mall, eller klassens BAM. */
  kalla: 'egen' | 'gruppmall' | 'klassen';
  mall: BamMall | null;
  mallFran: string | null;
}

/**
 * Gruppens BAM på en lektion: gruppens egna delar på lektionen → gruppens mall för lektionstypen (från sitt
 * datum) → klassens BAM. Gruppens mall används bara på sin lektionstyp och bara i ämnen som delar mallistan.
 */
export function gruppensBam(s: Struktur, g: PlaneringsGrupp, amne: Pick<Amne, 'id' | 'namn'>, lektion: { datum: string | null; nyckel: string; typ: LektionsTyp }, klassens: LektionensBam): GruppensBam {
  const gl = hamtaGruppLektion(s, g.id, amne.id, lektion.nyckel);
  const film = gl?.film ?? null;
  const egen = gl?.bam;
  if (egen !== undefined) return { film, delar: egen, kalla: 'egen', mall: null, mallFran: null };
  const typ = bamTypFor(lektion.typ);
  const val = (g.bamVal ?? []).find((v) => v.amneId === amne.id && v.typ === typ && lektion.datum !== null && v.fran <= lektion.datum);
  const m = val === undefined ? undefined : (s.bamMallar ?? []).find((x) => x.id === val.mallId);
  // Del 313 · Med en film i stället för genomgången får gruppen egna delar: mallens (eller klassens) med Genomgång utbytt mot Film
  if (m !== undefined && m.grupp === bamGruppFor(amne.namn) && mallensTyp(m) === typ) return { film, delar: film !== null ? bytGenomgangMotFilm(m.delar) : m.delar, kalla: 'gruppmall', mall: m, mallFran: val!.fran };
  if (film !== null && klassens.delar !== undefined) return { film, delar: bytGenomgangMotFilm(klassens.delar), kalla: 'egen', mall: null, mallFran: null };
  return { film, delar: klassens.delar, kalla: 'klassen', mall: klassens.mall, mallFran: klassens.mallFran };
}

// ── Gruppens arbete ───────────────────────────────────────────────────────────────────────────────────────

/**
 * Del 313 · Gruppens tider på passet. Följer klassen appens standard (inga sparade delar) och gruppen ser en film,
 * heter delen Genomgång i stället Film — med samma tid.
 */
export function gruppensTidslinje(lektion: Parameters<typeof tavelTidslinje>[0], start: string, slut: string, gb: Pick<GruppensBam, 'delar' | 'film'>): ReturnType<typeof tavelTidslinje> {
  const t = tavelTidslinje(lektion, start, slut, gb.delar);
  return gb.film !== null && gb.delar === undefined ? t.map((x) => (/genomgång/i.test(x.namn) ? { ...x, namn: 'Film' } : x)) : t;
}

export interface GruppensArbete {
  /** Det gruppen arbetar med: lärarens egen text, annars uppgifterna på E-nivå. */
  arbete: string;
  /** Sant när läraren har skrivit gruppens arbete själv. */
  egen: boolean;
  /** Klassens innehåll som extra: resten av uppgifterna (eller alla, när gruppen har eget arbete). null = inget. */
  extra: string | null;
}

/**
 * Gruppens arbete på en lektion. Utan egen text arbetar gruppen med uppgifterna på E-nivå (bokens nivåer lästa
 * som E/C/A), och klassens övriga uppgifter står som extra. Med egen text står klassens alla uppgifter som extra.
 */
export function gruppensArbete(egen: string | undefined, klassens: { niva1: string; niva2: string; niva3: string }, etiketter: NivaEtiketter, niva: GruppNiva = 'stod'): GruppensArbete {
  const { karta } = nivaKarta(etiketter);
  const namn = (i: 1 | 2 | 3) => (i === 1 ? etiketter.niva1 : i === 2 ? etiketter.niva2 : etiketter.niva3);
  const uppg = (i: 1 | 2 | 3) => (i === 1 ? klassens.niva1 : i === 2 ? klassens.niva2 : klassens.niva3);
  const text = (nivaer: Array<1 | 2 | 3>) => nivaer.filter((i) => har(uppg(i))).map((i) => `${namn(i)} ${uppg(i).trim()}`).join(' · ');
  const alla: Array<1 | 2 | 3> = [1, 2, 3];
  if (har(egen)) { const extra = text(alla); return { arbete: egen.trim(), egen: true, extra: extra === '' ? null : extra }; }
  // Del 313 · Ordinarie nivå: klassens alla uppgifter. Högre nivå: uppgifterna över E-nivå, med E-nivån som grund vid behov
  if (niva === 'ordinarie') return { arbete: text(alla), egen: false, extra: null };
  if (niva === 'hogre') {
    const hogre = text(alla.filter((i) => !karta.E.includes(i)));
    if (hogre === '') return { arbete: text(alla), egen: false, extra: null };
    const grund = text(karta.E);
    return { arbete: hogre, egen: false, extra: grund === '' ? null : grund };
  }
  const e = text(karta.E);
  const extra = text(alla.filter((i) => !karta.E.includes(i)));
  return { arbete: e, egen: false, extra: extra === '' ? null : extra };
}

// ── Grupperna i en planering som läggs in i en annan klass ────────────────────────────────────────────────

export interface GruppKopia { s: Struktur; antal: number; grupper: string[] }

/**
 * När ett kapitels planering används i en annan klass (Del 269) följer gruppernas egna delar och arbete med
 * till **grupper med samma namn** i målklassen — för lektioner med samma nyckel i kapitlet som inte har varit
 * i målklassen, och bara där målklassens grupp inte redan har något eget. Gruppernas elever är klassens egna.
 */
export function kopieraGruppLektioner(s: Struktur, kallAmneId: string, malAmneId: string, kapitel: number, idag: string): GruppKopia {
  const kalla = s.amnen.find((a) => a.id === kallAmneId); const mal = s.amnen.find((a) => a.id === malAmneId);
  if (kalla === undefined || mal === undefined) return { s, antal: 0, grupper: [] };
  const malNycklar = new Set((amnesPlanFor(s, malAmneId, idag, false)?.a ?? []).filter((r) => r.kapitel === kapitel && r.nyckel !== undefined && (r.datum === null || r.datum >= idag)).map((r) => r.nyckel!));
  const kallNycklar = new Set((amnesPlanFor(s, kallAmneId, idag, false)?.a ?? []).filter((r) => r.kapitel === kapitel && r.nyckel !== undefined).map((r) => r.nyckel!));
  let ut = s; let antal = 0; const grupper: string[] = [];
  for (const kg of klassensGrupper(s, kalla.klassId)) {
    const mg = klassensGrupper(s, mal.klassId).find((x) => x.namn.toLowerCase() === kg.namn.toLowerCase());
    if (mg === undefined) continue;
    let n = 0;
    for (const gl of (s.gruppLektioner ?? []).filter((x) => x.gruppId === kg.id && x.amneId === kallAmneId && kallNycklar.has(x.nyckel) && malNycklar.has(x.nyckel))) {
      if (hamtaGruppLektion(ut, mg.id, malAmneId, gl.nyckel) !== null) continue;
      ut = sattGruppLektion(ut, { gruppId: mg.id, amneId: malAmneId, nyckel: gl.nyckel, ...(gl.bam !== undefined ? { bam: gl.bam } : {}), ...(gl.arbete !== undefined ? { arbete: gl.arbete } : {}), ...(gl.material !== undefined ? { material: gl.material } : {}), ...(gl.film !== undefined ? { film: gl.film } : {}) });
      n += 1;
    }
    if (n > 0) { antal += n; grupper.push(mg.namn); }
  }
  return { s: ut, antal, grupper };
}

// ── Gruppens egna dokument (Del 278) ──────────────────────────────────────────────────────────────────────

export interface GruppPlanLektion {
  datum: string | null; start: string | null; slut: string | null;
  namn: string;
  /** Gruppens arbete: egen text, annars uppgifterna på E-nivå. */
  arbete: string;
  egen: boolean;
  /** Klassens innehåll som extra. */
  extra: string | null;
  /** Gruppens tider på passet enligt gruppens BAM: '08:25–08:35 Läxförhör' … */
  tider: string[];
  bamKalla: 'egen' | 'gruppmall' | 'klassen';
  /** Klassens tider när gruppens BAM är en annan än klassens (annars null). */
  klassensTider: string[] | null;
  /** Del 313 · Material att förbereda, filmen i stället för genomgången, och en notis (individuella planeringar). */
  material?: string | null;
  film?: string | null;
  notis?: string | null;
}

export interface GruppPlanering {
  amne: string; klass: string; grupp: string; bok: string;
  kapitelNr: number; kapitelNamn: string;
  /** Kapitlets mål — samma som klassens. */
  mal: string[];
  /** Kapitlets begrepp — samma som klassens. */
  begrepp: string[];
  lektioner: GruppPlanLektion[];
}

/**
 * Gruppens planering av ett kapitel: samma lektioner, mål och begrepp som klassen, med gruppens arbete och
 * gruppens BAM — klassens innehåll står som extra. null när ämnet saknar bok eller planering av kapitlet.
 */
export function gruppensPlanering(s: Struktur, gruppId: string, amneId: string, kapitel: number, idag?: string): GruppPlanering | null {
  const g = (s.planeringsGrupper ?? []).find((x) => x.id === gruppId);
  const amne = s.amnen.find((a) => a.id === amneId);
  const bok = s.bocker.find((b) => b.id === amne?.bokId);
  const klass = s.klasser.find((k) => k.id === amne?.klassId);
  const plan = amnesPlanFor(s, amneId, idag, false)?.a;
  const kap = bok?.kapitel.find((k) => k.nr === kapitel);
  if (g === undefined || amne === undefined || bok === undefined || klass === undefined || plan === undefined || kap === undefined) return null;
  const tider = (r: typeof plan[number], delar: BamDel[] | undefined) => (r.start === null || r.slutTid === null ? [] : tavelTidslinje(r.lektion, r.start, r.slutTid, delar).map((x) => `${x.start}–${x.slut} ${x.namn}`));
  const lektioner: GruppPlanLektion[] = [];
  plan.forEach((r, i) => {
    if (r.kapitel !== kapitel || r.datum === null) return;
    const lp = hamtaLektionsplan(s, amneId, i);
    const nyckel = r.nyckel ?? `i:${i}`;
    const klassens = lektionensBam(s, amne.namn, r.datum, r.lektion.typ, lp?.bam, { bokId: bok.id, kapitel: r.kapitel, avsnitt: r.lektion.avsnitt });
    const gb = gruppensBam(s, g, amne, { datum: r.datum, nyckel, typ: r.lektion.typ }, klassens);
    const gl = hamtaGruppLektion(s, g.id, amneId, nyckel);
    const arb = gruppensArbete(gl?.arbete, effektivaNivaer(r.lektion, lp), bok.nivaer, gruppensNiva(g));
    lektioner.push({
      material: gl?.material ?? null, film: gb.film,
      datum: r.datum, start: r.start, slut: r.slutTid, namn: `${lektionsNamn(r.lektion, lp).replace(/^🧪\s*/u, '')}${r.lektion.del > 1 ? ` · del ${r.lektion.del}` : ''}`,
      arbete: arb.arbete, egen: arb.egen, extra: arb.extra, tider: r.start === null || r.slutTid === null ? [] : gruppensTidslinje(r.lektion, r.start, r.slutTid, gb).map((x) => `${x.start}–${x.slut} ${x.namn}`), bamKalla: gb.kalla,
      klassensTider: gb.kalla === 'klassen' ? null : tider(r, klassens.delar),
    });
  });
  if (lektioner.length === 0) return null;
  return {
    amne: amne.namn, klass: klass.namn, grupp: g.namn, bok: bok.titel, kapitelNr: kap.nr, kapitelNamn: kap.namn,
    mal: (kap.mal ?? []).filter((x) => x.trim() !== ''), begrepp: kap.begreppslista, lektioner,
  };
}

/** Gruppens planering som ren text. */
export function gruppPlaneringText(p: GruppPlanering): string {
  const r: string[] = [`PLANERING · ${p.amne} ${p.klass} · ${p.grupp}`, `Kapitel ${p.kapitelNr}: ${p.kapitelNamn} (${p.bok})`];
  if (p.mal.length > 0) { r.push('', 'DET HÄR FÅR DU LÄRA DIG'); p.mal.forEach((m) => r.push(`• ${m}`)); }
  if (p.begrepp.length > 0) r.push('', `BEGREPP: ${p.begrepp.join(', ')}`);
  r.push('', 'LEKTIONER');
  for (const l of p.lektioner) {
    r.push(`${l.datum ?? '—'}${l.start !== null ? ` ${l.start}–${l.slut}` : ''} · ${l.namn}`);
    if (har(l.notis)) r.push(`  ${l.notis}`);
    if (har(l.film)) r.push(`  Film i stället för genomgång: ${l.film}`);
    if (l.arbete !== '') r.push(`  Arbete: ${l.arbete}`);
    if (l.extra !== null) r.push(`  Extra: ${l.extra}`);
    if (har(l.material)) r.push(`  Material: ${l.material}`);
    if (l.tider.length > 0) r.push(`  Tider: ${l.tider.join(' · ')}`);
  }
  return r.join('\n');
}

/** Raden som står först på gruppens provlapp. */
export const GRUPP_PROVLAPP_FOKUS = 'Börja med E-nivån: det som står under E är det viktigaste inför provet. Det som är märkt Extra (C- och A-nivå) gör du när E-nivån är klar.';

/**
 * Gruppens provlapp ur klassens: **samma mål och begrepp**, med fokus på E-nivån. E-nivåns krav, uppgifter och
 * checklista står som de är; allt som hör till C- och A-nivå märks ”Extra”, och rutor utan E-nivå läggs sist.
 */
export function gruppensProvlapp(p: Provlapp, gruppNamn: string): Provlapp {
  const extra = (text: string) => (/^Extra\b/.test(text) ? text : `Extra – ${text}`);
  const ovningar = { E: p.ovningar.E, C: p.ovningar.C.map((o) => ({ ...o, avsnitt: extra(o.avsnitt) })), A: p.ovningar.A.map((o) => ({ ...o, avsnitt: extra(o.avsnitt) })) };
  const matte = p.matte === null ? null : {
    ...p.matte,
    formagor: p.matte.formagor.map((f) => ({ ...f, krav: { ...f.krav, C: extra(f.krav.C), A: extra(f.krav.A) }, typiska: { E: f.typiska.E, C: f.typiska.C.map(extra), A: f.typiska.A.map(extra) } })),
    avsnitt: p.matte.avsnitt.map((a) => ({ ...a, kryss: [...a.kryss.filter((k) => k.betyg.includes('E')), ...a.kryss.filter((k) => !k.betyg.includes('E')).map((k) => ({ ...k, namn: extra(k.namn) }))] })),
    repetition: [...p.matte.repetition.filter((k) => k.betyg.includes('E')), ...p.matte.repetition.filter((k) => !k.betyg.includes('E')).map((k) => ({ ...k, namn: extra(k.namn) }))],
  };
  return { ...p, klass: `${p.klass} · ${gruppNamn}`, notis: [GRUPP_PROVLAPP_FOKUS, ...(p.notis !== null ? [p.notis] : [])].join('\n'), ovningar, matte };
}

/**
 * Provlappen för gruppen i ett kapitel: klassens provlapp för kapitlets prov (eller för kapitlets delkapitel när
 * provet inte ligger i planen), gjord om med fokus på E-nivån. null när kapitlet inte finns i planeringen.
 */
export function provlappForGrupp(s: Struktur, gruppId: string, amneId: string, kapitel: number, idag?: string): Provlapp | null {
  const g = (s.planeringsGrupper ?? []).find((x) => x.id === gruppId);
  const plan = amnesPlanFor(s, amneId, idag, false)?.a;
  if (g === undefined || plan === undefined) return null;
  const prov = plan.findIndex((r) => r.kapitel === kapitel && r.lektion.typ === 'exam');
  let p: Provlapp | null = prov === -1 ? null : provlapp(s, amneId, prov, idag);
  if (p === null) {
    const koder = [...new Set(plan.filter((r) => r.kapitel === kapitel).map((r) => delkapitelKod(r.lektion.avsnitt)).filter((k): k is string => k !== null))];
    if (koder.length === 0) return null;
    p = provlappForOmfang(s, amneId, [{ fran: koder[0], till: koder[koder.length - 1] }], { namn: `Prov kapitel ${kapitel}`, datum: null, vecka: null, notis: null }, idag);
  }
  return p === null ? null : gruppensProvlapp(p, g.namn);
}
