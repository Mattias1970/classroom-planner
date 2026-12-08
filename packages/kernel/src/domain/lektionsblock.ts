/**
 * Del 314 · Lektionskortet i block. Till vänster lektionens förlopp: BAM-delarna med klockslag (Startuppgift,
 * Läxförhör, Film, Genomgång, Arbete, Exit ticket …). Till höger det som hör till förberedelserna: mål, begrepp
 * och läxa, flippat klassrum, laboration, material, anteckning. Ett block utan innehåll visas inte på kortet men
 * kan öppnas; ett moment läggs till i lektionens egna BAM-delar och tar sin tid från arbetet.
 *
 * (Ring 1, I2: ren logik.)
 */
import { bamMedResten, bamTidslinje, tillKlockslag, tillMin } from './lektionskort.js';
import { elevIKlassen } from './struktur.js';
import { gruppensArbete, gruppensBam, gruppensElever, gruppensNiva, gruppensTidslinje, hamtaGruppLektion, klassensGrupper } from './planeringsgrupp.js';
import type { LektionensBam } from './bammall.js';
import type { Amne, BamDel, Bok, GruppNiva, Lektion, LektionsPlan, PlaneradLektion, Struktur } from './typer.js';

const har = (t: string | undefined | null): t is string => typeof t === 'string' && t.trim() !== '' && t.trim() !== '—';

// ── Momenten i tidslinjen ─────────────────────────────────────────────────────────────────────────────────

export type MomentTyp = 'startuppgift' | 'laxforhor' | 'film' | 'genomgang' | 'arbete' | 'exit' | 'avslutning' | 'laboration' | 'magma' | 'instruktion' | 'prov' | 'annat';

/** Vilken sorts moment en BAM-del är, ur namnet ('Exit ticket', 'Startuppgift', 'Film' …). */
export function momentTyp(namn: string): MomentTyp {
  const n = namn.trim().toLowerCase();
  if (/^start/.test(n)) return 'startuppgift';
  if (/läxförhör/.test(n)) return 'laxforhor';
  if (/film/.test(n)) return 'film';
  if (/genomgång/.test(n)) return 'genomgang';
  if (/arbete/.test(n)) return 'arbete';
  if (/exit/.test(n)) return 'exit';
  if (/avslut/.test(n)) return 'avslutning';
  if (/laboration|labb/.test(n)) return 'laboration';
  if (/magma/.test(n)) return 'magma';
  if (/instruktion/.test(n)) return 'instruktion';
  if (/^prov/.test(n)) return 'prov';
  return 'annat';
}

export interface KortMoment {
  /** Delens plats bland BAM-delarna (för att ändra eller ta bort den), null när lektionen följer appens standard. */
  index: number | null;
  typ: MomentTyp;
  namn: string;
  start: string;
  slut: string;
  minuter: number;
  /** Lärarens egen text på delen, eller null. */
  text: string | null;
}

/**
 * Lektionens moment med klockslag, i ordning. `delar` = lektionens BAM (egna delar eller mallen); undefined =
 * appens standard. Delar med 0 minuter hoppas över, men behåller sin plats (index) bland delarna.
 */
export function lektionensMoment(lektion: Pick<Lektion, 'typ'>, start: string, slut: string, delar?: BamDel[]): KortMoment[] {
  const total = Math.max(0, tillMin(slut) - tillMin(start));
  const lista = delar === undefined
    ? bamTidslinje(lektion, start, slut).map((x) => ({ d: { namn: x.namn, minuter: x.minuter } as BamDel, index: null as number | null }))
    : bamMedResten(delar, total).map((d, index) => ({ d, index: index as number | null }));
  const ut: KortMoment[] = [];
  let t = tillMin(start);
  for (const { d, index } of lista) {
    const min = Math.max(0, Math.round(d.minuter));
    if (min === 0) continue;
    ut.push({ index, typ: momentTyp(d.namn), namn: d.namn, start: tillKlockslag(t), slut: tillKlockslag(t + min), minuter: min, text: har(d.text) ? d.text.trim() : null });
    t += min;
  }
  return ut;
}

/** Momenten som kan läggas till i tidslinjen, med sina minuter. */
export const NYA_MOMENT: ReadonlyArray<{ namn: string; minuter: number; ikon: string }> = [
  { namn: 'Startuppgift', minuter: 10, ikon: '🚀' },
  { namn: 'Film', minuter: 10, ikon: '🎬' },
  { namn: 'Magma', minuter: 10, ikon: '🟫' },
  { namn: 'Laboration', minuter: 20, ikon: '🧪' },
  { namn: 'Diskussion', minuter: 10, ikon: '💬' },
];

/** Momenten som går att lägga till på lektionen: de som inte redan finns (Diskussion får finnas flera gånger). */
export function momentAttLaggaTill(moment: readonly KortMoment[], matematik: boolean): Array<{ namn: string; minuter: number; ikon: string }> {
  const finns = new Set(moment.map((m) => m.typ));
  return NYA_MOMENT.filter((n) => (n.namn !== 'Startuppgift' || matematik) && (momentTyp(n.namn) === 'annat' || !finns.has(momentTyp(n.namn))));
}

/** Delen som tar tid när ett moment läggs till eller ger tillbaka tid när ett tas bort: den som tar resten, annars Arbete. */
function tidsdel(delar: readonly BamDel[]): number {
  const resten = delar.findIndex((d) => d.resten === true);
  return resten !== -1 ? resten : delar.findIndex((d) => momentTyp(d.namn) === 'arbete');
}

/** Minsta tid som arbetet får när ett moment läggs till. */
export const MINSTA_ARBETE = 5;

/**
 * Lägger till ett moment bland delarna. Startuppgiften hamnar först, filmen före genomgången och övriga före exit
 * ticketen (annars före avslutningen, annars sist). Tiden tas från delen som tar resten — eller från arbetet, så
 * länge minst fem minuter arbete blir kvar. Med passets längd (`total`) och en del som tar resten kortas det nya
 * momentet (till minst fem minuter) så att arbetet får sina fem. Räcker inte tiden ändå blir lektionen längre än
 * passet eller arbetet kortare (kortet varnar).
 */
export function laggTillMoment(delar: readonly BamDel[], nytt: { namn: string; minuter: number; ikon?: string }, total?: number): BamDel[] {
  let minuter = nytt.minuter;
  const ri = delar.findIndex((d) => d.resten === true);
  if (total !== undefined && ri !== -1) {
    const fasta = delar.reduce((a, d, i) => (i === ri ? a : a + Math.max(0, Math.round(d.minuter))), 0);
    const ledigt = total - fasta - MINSTA_ARBETE;
    if (ledigt < minuter) minuter = Math.max(MINSTA_ARBETE, ledigt);
  }
  const del: BamDel = { namn: nytt.namn, minuter, ...(nytt.ikon !== undefined ? { ikon: nytt.ikon } : {}) };
  const typ = momentTyp(nytt.namn);
  const hitta = (t: MomentTyp) => delar.findIndex((d) => momentTyp(d.namn) === t);
  let plats: number;
  if (typ === 'startuppgift') plats = 0;
  else if (typ === 'film' && hitta('genomgang') !== -1) plats = hitta('genomgang');
  else if (hitta('exit') !== -1) plats = hitta('exit');
  else if (hitta('avslutning') !== -1) plats = hitta('avslutning');
  else plats = delar.length;
  const ut = [...delar.slice(0, plats), del, ...delar.slice(plats)].map((d) => ({ ...d }));
  const ti = tidsdel(ut);
  if (ti !== -1 && ut[ti].resten !== true && ut[ti].minuter - minuter >= MINSTA_ARBETE) ut[ti] = { ...ut[ti], minuter: ut[ti].minuter - minuter };
  return ut;
}

/** Tar bort momentet på plats `index`; dess minuter går tillbaka till arbetet (delen som tar resten får dem ändå). */
export function taBortMoment(delar: readonly BamDel[], index: number): BamDel[] {
  if (index < 0 || index >= delar.length) return delar.map((d) => ({ ...d }));
  const bort = delar[index];
  const ut = delar.filter((_, i) => i !== index).map((d) => ({ ...d }));
  const ti = tidsdel(ut);
  if (ti !== -1 && ut[ti].resten !== true && momentTyp(bort.namn) !== 'arbete') ut[ti] = { ...ut[ti], minuter: ut[ti].minuter + Math.max(0, Math.round(bort.minuter)) };
  return ut;
}

/** Ändrar texten på momentet på plats `index` (tom text tar bort den). */
export function sattMomentText(delar: readonly BamDel[], index: number, text: string): BamDel[] {
  return delar.map((d, i) => {
    if (i !== index) return { ...d };
    const { text: _t, ...rest } = d; void _t;
    return text.trim() === '' ? rest : { ...rest, text: text.trim() };
  });
}

/** Startuppgiftens dokument: 'Kap 3 - Start Lektion 4' (löpande lektionsnummer inom kapitlet). */
export function startuppgiftNamn(kapitel: number, lektionIKapitel: number): string {
  return `Kap ${kapitel} - Start Lektion ${lektionIKapitel}`;
}

/** Lektionens nummer inom sitt kapitel i planeringen (1 = kapitlets första lektion). */
export function lektionIKapitel(plan: readonly Pick<PlaneradLektion, 'kapitel'>[], index: number): number {
  const r = plan[index];
  if (r === undefined) return 0;
  return plan.slice(0, index + 1).filter((x) => x.kapitel === r.kapitel).length;
}

// ── Blocken inför lektionen ───────────────────────────────────────────────────────────────────────────────

export type SidoBlock = 'mal' | 'begrepp' | 'sammanfattning' | 'flipp' | 'laboration' | 'filmer' | 'magma' | 'material' | 'anteckning';

export const SIDOBLOCK: ReadonlyArray<{ id: SidoBlock; namn: string; tips: string }> = [
  { id: 'mal', namn: 'Vad ska vi lära oss', tips: 'Lektionens mål — står också i mobilen när lektionen börjar' },
  { id: 'begrepp', namn: 'Begrepp och läxa', tips: 'Begreppen lektionen tar upp och läxan till nästa vanliga lektion' },
  { id: 'sammanfattning', namn: 'Sammanfattning', tips: 'Sammanfattning av delkapitlet' },
  { id: 'flipp', namn: 'Flippat klassrum', tips: 'Kort teoritext, film och quiz som eleverna får före lektionen' },
  { id: 'laboration', namn: 'Laboration', tips: 'Länk till laborationen eller frågeställningen för en systematisk undersökning' },
  { id: 'filmer', namn: 'Filmer', tips: 'Filmer till lektionen' },
  { id: 'magma', namn: 'Magma', tips: 'Länk till Magma-aktiviteten' },
  { id: 'material', namn: 'Material', tips: 'Det som ska förberedas till lektionen — syns i veckans förberedelser' },
  { id: 'anteckning', namn: 'Anteckning', tips: 'Egna anteckningar om klassen på lektionen' },
];
export const SIDOBLOCK_NAMN: Record<SidoBlock, string> = Object.fromEntries(SIDOBLOCK.map((b) => [b.id, b.namn])) as Record<SidoBlock, string>;

/** Lektionens mål i text: kortets ”Vad ska vi lära oss”, kortets mål eller bokens mål för delkapitlet. */
export function lektionensMal(lektion: Pick<Lektion, 'mal'>, lp: LektionsPlan | null): string {
  return har(lp?.laraOss) ? lp.laraOss.trim() : har(lp?.mal) ? lp.mal.trim() : har(lektion.mal) ? lektion.mal.trim() : '';
}

/** Läxan: kortets egen text, annars begreppen. */
export function lektionensLaxa(lp: LektionsPlan | null, begrepp: readonly string[]): string {
  return har(lp?.laxa) ? lp.laxa.trim() : begrepp.join(', ');
}

/** Filmerna på kortet ('Titel|https://…'), som titel och länk. */
export function kortetsFilmer(lp: LektionsPlan | null): Array<{ titel: string; url: string }> {
  return (lp?.filmer ?? []).map((f) => { const [titel, url] = f.split('|'); return { titel: (titel ?? '').trim(), url: (url ?? '').trim() }; })
    .filter((f) => f.url !== '' || f.titel !== '').map((f) => ({ titel: f.titel !== '' ? f.titel : f.url, url: f.url }));
}

/** Har blocket något innehåll? */
export function sidoblockIfyllt(id: SidoBlock, lektion: Pick<Lektion, 'mal' | 'sammanfattning'>, lp: LektionsPlan | null, begrepp: readonly string[]): boolean {
  switch (id) {
    case 'mal': return lektionensMal(lektion, lp) !== '';
    case 'begrepp': return begrepp.length > 0 || har(lp?.laxa);
    case 'sammanfattning': return har(lp?.sammanfattning) || har(lektion.sammanfattning);
    case 'flipp': return har(lp?.flippTeori) || har(lp?.flippFilm) || har(lp?.flippQuiz);
    case 'laboration': return har(lp?.labLank) || har(lp?.labFraga);
    case 'filmer': return kortetsFilmer(lp).length > 0;
    case 'magma': return har(lp?.magma);
    case 'material': return har(lp?.material);
    case 'anteckning': return har(lp?.anteckning);
  }
}

export interface Sidoblocken {
  /** Blocken med innehåll, i kortets ordning. */
  visade: SidoBlock[];
  /** Tomma block som kan öppnas. */
  tomma: SidoBlock[];
}

/**
 * Blocken inför lektionen. Laboration, filmer och Magma står i tidslinjen när lektionen har ett sådant moment
 * (eller är en laboration) — då inte här. Filmer och Magma öppnas som moment, så de står inte bland de tomma.
 */
export function sidoblocken(lektion: Pick<Lektion, 'mal' | 'sammanfattning' | 'typ'>, lp: LektionsPlan | null, moment: readonly KortMoment[], begrepp: readonly string[]): Sidoblocken {
  const iTidslinjen = new Set<SidoBlock>();
  if (lektion.typ === 'laboration' || moment.some((m) => m.typ === 'laboration')) iTidslinjen.add('laboration');
  if (moment.some((m) => m.typ === 'film')) iTidslinjen.add('filmer');
  if (moment.some((m) => m.typ === 'magma')) iTidslinjen.add('magma');
  const visade: SidoBlock[] = [];
  const tomma: SidoBlock[] = [];
  for (const { id } of SIDOBLOCK) {
    if (iTidslinjen.has(id)) continue;
    if (sidoblockIfyllt(id, lektion, lp, begrepp)) visade.push(id);
    else if (id !== 'filmer' && id !== 'magma') tomma.push(id);
  }
  return { visade, tomma };
}

/** Fälten ett block skriver i lektionsplanen — för att tömma blocket. */
export const SIDOBLOCK_FALT: Record<SidoBlock, Array<keyof LektionsPlan>> = {
  mal: ['laraOss', 'mal'], begrepp: ['begreppText', 'laxa'], sammanfattning: ['sammanfattning'], flipp: ['flippTeori', 'flippFilm', 'flippQuiz'],
  laboration: ['labLank', 'labFraga'], filmer: ['filmer'], magma: ['magma'], material: ['material'], anteckning: ['anteckning'],
};

// ── Grupperna på lektionen ────────────────────────────────────────────────────────────────────────────────

/** Gruppens nivå som färg: Grön, Blå eller Röd. */
export const GRUPP_NIVA_FARG: Record<GruppNiva, string> = { stod: '#15803D', ordinarie: '#1D4ED8', hogre: '#B91C1C' };

export interface KortGrupp {
  id: string;
  namn: string;
  niva: GruppNiva;
  /** Antal elever i gruppen som har passet. */
  antal: number;
  arbete: string;
  egetArbete: boolean;
  film: string | null;
  material: string | null;
  /** Gruppens egna tider ('10:00–10:15 Film'), null när gruppen följer klassen. */
  tider: string[] | null;
}

/** Klassens grupper på lektionen (bara de som har elever på passet), med det som skiljer dem från klassen. */
export function lektionensGrupper(s: Struktur, amne: Pick<Amne, 'id' | 'namn' | 'klassId'>, bok: Bok, rad: PlaneradLektion, index: number, lp: LektionsPlan | null, klassens: LektionensBam, grupp?: 'A' | 'B'): KortGrupp[] {
  const nyckel = rad.nyckel ?? `i:${index}`;
  const nivaer = { niva1: har(lp?.uppgNiva1) ? lp.uppgNiva1 : rad.lektion.niva1, niva2: har(lp?.uppgNiva2) ? lp.uppgNiva2 : rad.lektion.niva2, niva3: har(lp?.uppgNiva3) ? lp.uppgNiva3 : rad.lektion.niva3 };
  const ut: KortGrupp[] = [];
  for (const g of klassensGrupper(s, amne.klassId)) {
    const elever = gruppensElever(s, g, amne.id).filter((e) => (rad.datum === null || elevIKlassen(e, rad.datum)) && (grupp === undefined || e.grupp === grupp));
    if (elever.length === 0) continue;
    const gl = hamtaGruppLektion(s, g.id, amne.id, nyckel);
    const niva = gruppensNiva(g);
    const arb = gruppensArbete(gl?.arbete, nivaer, bok.nivaer, niva);
    const gb = gruppensBam(s, g, amne, { datum: rad.datum, nyckel, typ: rad.lektion.typ }, klassens);
    const tider = (gb.kalla !== 'klassen' || gb.film !== null) && rad.start !== null && rad.slutTid !== null
      ? gruppensTidslinje(rad.lektion, rad.start, rad.slutTid, gb).map((x) => `${x.start}–${x.slut} ${x.namn}`) : null;
    ut.push({ id: g.id, namn: g.namn, niva, antal: elever.length, arbete: arb.arbete, egetArbete: arb.egen, film: gb.film, material: gl?.material ?? null, tider });
  }
  return ut;
}
