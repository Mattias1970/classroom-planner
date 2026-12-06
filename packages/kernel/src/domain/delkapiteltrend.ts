/**
 * SuperTeach · Delkapitel i kumulativa förhör.
 *
 * Läxförhören byggs på: Biologi41 är ungefär halva Biologi412, och
 * Biologi41 + Biologi42 är hela Biologi412. Genom att spåra vilken fråga
 * som dök upp först i vilket rum kan varje fråga knytas till det
 * delkapitel den introducerades i. Då går det att se om eleven fortfarande
 * kommer ihåg 4.1-delen när provet heter 41234.
 *
 * (Ring 1, I2: ingen fetch/DOM/lagring.)
 */
import { amnesForkortning } from './amnen.js';
import { elevernaIKlassen } from './struktur.js';
import type { Elev, Struktur } from './typer.js';
import { begreppUrFacit, type Resultat, type ResultatKalla } from './resultat.js';
import { svarText } from './trendkoll.js';
import { enaFragor, fragenyckel, utanKapitelmarke, type TidigareKunskap } from './fragaidentitet.js';
import { koderForProv } from './elevrapport.js';
import { amneMatchar } from './dashboard.js';
import { kapitelMatcharFor } from './planeratkapitel.js';
import { magmaKlassFor, magmaTestForProv } from './magmauppgifter.js';
import { digiexamProvInfo } from './digiexam.js';

export interface DelkapitelFilter { klassId: string; amneId?: string; amneIds?: string[]; kapitel?: number; kallor?: ResultatKalla[]; fran?: string; till?: string; elevId?: string; }

/** Ett tillfälle med frågor grupperade per delkapitel. */
export interface Tillfalle {
  nyckel: string; prov: string; datum: string; tid?: string; kalla: ResultatKalla; rum?: string; resultat: Resultat[];
  /** Del 156: DigiExam/Magma — frågans grupp (provet resp. delkapitlet) per frågenyckel. */
  fragaKod?: Map<string, string>;
  /** Del 251 · Ämnet tillfället hör till — kapitel 7.1 finns i både Biologi och Kemi, och de får inte blandas. */
  amneId?: string;
  amnesNamn?: string;
  /** Ämnets förkortning ('Bi', 'Ke') — står före delkapitlet när flera ämnen visas tillsammans. */
  amnesKort?: string;
}

/** Del 156 · Frågematrisens tre världar: Socrative-quiz, DigiExam-prov och Magma-test blandas aldrig. */
export type MatrisKalla = 'socrative' | 'digiexam' | 'magma';
export function matrisKalla(k: ResultatKalla): MatrisKalla {
  return k === 'digiexam' ? 'digiexam' : k === 'magma' ? 'magma' : 'socrative';
}

/** Filtrets källor begränsade till en värld: Socrative om filtret saknar källor eller har någon Socrative-källa. */
export function matrisKallor(kallor: ResultatKalla[] | undefined): ResultatKalla[] {
  const socr: ResultatKalla[] = ['socrative-laxforhor', 'socrative-exit', 'socrative-ovning'];
  if (kallor === undefined || kallor.length === 0) return socr;
  const s = kallor.filter((k) => matrisKalla(k) === 'socrative');
  if (s.length > 0) return s;
  const forsta = matrisKalla(kallor[0]);
  return kallor.filter((k) => matrisKalla(k) === forsta);
}

/** Läxförhöret inleder lektionen, exit ticket avslutar den; övningar hamnar sist. */
const TYP_ORDNING: Record<ResultatKalla, number> = {
  'socrative-laxforhor': 0, magma: 1, digiexam: 2, 'socrative-exit': 3, 'socrative-ovning': 4,
};

/** Det som behövs för att ordna ett tillfälle i tid. */
export interface TidsNyckel { datum: string; tid?: string; kalla: ResultatKalla; prov: string }

/** Kronologisk ordning: datum, sedan klockslag när det finns, annars lektionens rytm. */
export function jamforTillfalle(a: TidsNyckel, b: TidsNyckel): number {
  if (a.datum !== b.datum) return a.datum.localeCompare(b.datum);
  if (a.tid !== undefined && b.tid !== undefined && a.tid !== b.tid) return a.tid.localeCompare(b.tid);
  if (a.kalla !== b.kalla) return TYP_ORDNING[a.kalla] - TYP_ORDNING[b.kalla];
  return a.prov.localeCompare(b.prov, 'sv');
}

// Samma memoisering som i dashboard.ts: tillfällena räknas om bara när strukturen
// eller filtret ändras, inte vid varje omritning av gränssnittet.
const tillfallenCache = new WeakMap<Struktur, Map<string, Tillfalle[]>>();

function tillfallenFor(s: Struktur, f: DelkapitelFilter): Tillfalle[] {
  let per = tillfallenCache.get(s);
  if (per === undefined) { per = new Map(); tillfallenCache.set(s, per); }
  // elevId påverkar inte urvalet av tillfällen — bara hur de sedan läses
  const nyckel = JSON.stringify([f.klassId, f.amneId ?? '', f.amneIds ?? null, f.kapitel ?? null, f.kallor ?? null, f.fran ?? null, f.till ?? null]);
  const cachad = per.get(nyckel);
  if (cachad !== undefined) return cachad;
  const ut = tillfallenForRaknad(s, f);
  per.set(nyckel, ut);
  return ut;
}

/** Resultaten som filtret släpper igenom — oavsett om de har svar per fråga. */
function resultatIFilter(s: Struktur, f: DelkapitelFilter): Resultat[] {
  const elevIds = new Set(elevernaIKlassen(s, f.klassId).map((e) => e.id));
  const iKapitlet = kapitelMatcharFor(s, f.amneId, f.kapitel);   // Del 310 · det planerade kapitlet
  return (s.resultat ?? []).filter((r) => elevIds.has(r.elevId)
    && amneMatchar(f, r.amneId)
    && iKapitlet(r.prov, r.rum)
    && matrisKallor(f.kallor).includes(r.kalla)
    && (f.fran === undefined || r.datum >= f.fran) && (f.till === undefined || r.datum <= f.till));
}

/** Ett tillfälle som inte kan visas fråga för fråga: resultaten saknar svar per fråga. */
export interface TillfalleUtanSvar { nyckel: string; datum: string; tid?: string; kalla: ResultatKalla; prov: string; antal: number }

/**
 * Tillfällen i filtret vars resultat saknar svar per fråga (inklistrade resultat eller
 * en import gjord innan svaren sparades). De syns i korten men inte i frågematrisen
 * eller trendkollen — gränssnittet visar dem som en förklarande rad i stället för
 * att tyst utelämna dem. Excel-filen kan importeras om, då kommer svaren med.
 */
export function tillfallenUtanSvar(s: Struktur, f: DelkapitelFilter): TillfalleUtanSvar[] {
  const grupper = new Map<string, Resultat[]>();
  for (const r of resultatIFilter(s, f)) {
    const n = `${r.datum}|${r.kalla}|${r.prov}`;
    grupper.set(n, [...(grupper.get(n) ?? []), r]);
  }
  return [...grupper.entries()]
    .filter(([, rs]) => rs.every((r) => (r.svar ?? []).length === 0))
    .map(([nyckel, rs]) => {
      const tid = rs.map((r) => r.tid).filter((t): t is string => t !== undefined).sort()[0];
      return { nyckel, datum: rs[0].datum, ...(tid !== undefined ? { tid } : {}), kalla: rs[0].kalla, prov: rs[0].prov, antal: rs.length };
    })
    .sort(jamforTillfalle);
}

/**
 * Del 156 · DigiExam- och Magma-frågor heter 'Fråga 1'/'Uppgift 1' i alla prov — de får en
 * egen identitet: DigiExam = provet (ordinarie och omprov delar kolumner) + frågan;
 * Magma = uppgiften ur testets PDF (samma uppgift i olika test = samma kolumn).
 * Gruppen (kolumnrubriken) blir provet resp. uppgiftens delkapitel.
 */
function ommarkera(s: Struktur, r: Resultat, kod: Map<string, string>): Resultat {
  if (matrisKalla(r.kalla) === 'socrative' || r.svar === undefined) return r;
  if (r.kalla === 'digiexam') {
    const prov = digiexamProvInfo(r.prov).namn;
    return { ...r, svar: r.svar.map((sv) => { const fraga = `${prov} · ${sv.fraga}`; kod.set(fragenyckel(fraga), prov); return { ...sv, fraga }; }) };
  }
  const def = magmaTestForProv(s, r.prov);
  return {
    ...r,
    svar: r.svar.map((sv) => {
      const nr = sv.fraga.replace(/^Uppgift\s*/i, '');
      const u = def?.uppgifter.find((x) => x.nr === nr);
      if (u === undefined) { const fraga = `${r.prov} · ${sv.fraga}`; kod.set(fragenyckel(fraga), r.prov); return { ...sv, fraga }; }
      const fraga = `${u.text.replace(/\n/g, ' ')} [${u.nyckel}]`;
      kod.set(fragenyckel(fraga), magmaKlassFor(s, u).delkapitel ?? r.prov);
      return { ...sv, fraga };
    }),
  };
}

function tillfallenForRaknad(s: Struktur, f: DelkapitelFilter): Tillfalle[] {
  const fragaKod = new Map<string, string>();
  // Del 238: omskrivna Socrative-frågor hålls ihop på begreppet (det rätta svaret), inte på frågetexten.
  // Del 249: bara inom kapitlet — frågor ur olika kapitel hålls isär och får en länk bakåt (tidigareKunskap).
  // Identiteten räknas på ämnets alla Socrative-resultat — inte bara urvalet — så att en fråga är densamma (och
  // länken till ett tidigare kapitel finns kvar) även när bara ett kapitel eller en period visas.
  const enade = enadeForAmne(s, f);
  const rs = resultatIFilter(s, f).filter((r) => (r.svar ?? []).length > 0).map((r) => ommarkera(s, enade.omskrivna.get(r) ?? r, fragaKod));
  // Del 251: ett tillfälle hör till ETT ämne — samma quiznamn samma dag i två ämnen är två tillfällen
  const grupper = new Map<string, Resultat[]>();
  for (const r of rs) {
    const n = `${r.datum}|${r.kalla}|${r.prov}|${r.amneId ?? ''}`;
    grupper.set(n, [...(grupper.get(n) ?? []), r]);
  }
  const tagnaNycklar = new Set<string>();
  const ut = [...grupper.values()].map((resultat): Tillfalle => {
    // Klockslag: tidigaste kända bland resultaten (sätts vid filimport)
    const tid = resultat.map((r) => r.tid).filter((t): t is string => t !== undefined).sort()[0];
    const amne = s.amnen.find((a) => a.id === resultat[0].amneId);
    const bas = `${resultat[0].datum}|${resultat[0].kalla}|${resultat[0].prov}`;
    const nyckel = tagnaNycklar.has(bas) ? `${bas}|${resultat[0].amneId ?? ''}` : bas;
    tagnaNycklar.add(nyckel);
    return {
      nyckel,
      prov: resultat[0].prov, datum: resultat[0].datum, ...(tid !== undefined ? { tid } : {}),
      kalla: resultat[0].kalla, ...(resultat[0].rum !== undefined ? { rum: resultat[0].rum } : {}), resultat,
      ...(fragaKod.size > 0 && matrisKalla(resultat[0].kalla) !== 'socrative' ? { fragaKod } : {}),
      ...(amne !== undefined ? { amneId: amne.id, amnesNamn: amne.namn, amnesKort: amnesForkortning(amne.namn) } : {}),
    };
  }).sort(jamforTillfalle);
  tidigareKunskap.set(ut, enade.tidigare);
  return ut;
}

const SOCRATIVE_TYPER: ReadonlySet<ResultatKalla> = new Set<ResultatKalla>(['socrative-laxforhor', 'socrative-exit', 'socrative-ovning']);
const enadeCache = new WeakMap<Struktur, Map<string, { omskrivna: Map<Resultat, Resultat>; tidigare: Map<string, TidigareKunskap> }>>();

/** Del 249 · Frågornas identitet för klassens ämne(n), räknad på alla Socrative-resultat med svar per fråga. */
function enadeForAmne(s: Struktur, f: DelkapitelFilter): { omskrivna: Map<Resultat, Resultat>; tidigare: Map<string, TidigareKunskap> } {
  let per = enadeCache.get(s);
  if (per === undefined) { per = new Map(); enadeCache.set(s, per); }
  const nyckel = JSON.stringify([f.klassId, f.amneId ?? '', f.amneIds ?? null]);
  const c = per.get(nyckel);
  if (c !== undefined) return c;
  const elevIds = new Set(elevernaIKlassen(s, f.klassId).map((e) => e.id));
  const alla = (s.resultat ?? []).filter((r) => elevIds.has(r.elevId) && amneMatchar(f, r.amneId) && SOCRATIVE_TYPER.has(r.kalla) && (r.svar ?? []).length > 0);
  const enade = enaFragor(alla);
  const omskrivna = new Map<Resultat, Resultat>();
  alla.forEach((r, i) => { if (enade.resultat[i] !== r) omskrivna.set(r, enade.resultat[i]); });
  const ut = { omskrivna, tidigare: enade.tidigare };
  per.set(nyckel, ut);
  return ut;
}

/** Del 249 · Länkarna bakåt för en uppsättning tillfällen: frågenyckel → samma kunskap i ett tidigare kapitel. */
const tidigareKunskap = new WeakMap<Tillfalle[], Map<string, TidigareKunskap>>();

/**
 * Knyter varje fråga till det delkapitel där den först ställdes.
 * Rummet ger delkapitlen ('Biologi412' → 4.1 och 4.2); det som är NYTT
 * jämfört med tidigare tillfällen är det delkapitel frågan hör till.
 * Frågor i ett förstagångsrum med flera delar får dess sista del.
 */
/** Delkapitelkoder för ett tillfälle — rummet först, annars quiznamnet. */
export function koderForTillfalle(t: { prov: string; rum?: string }): string[] {
  return koderForProv(t.prov, t.rum);
}

const hemvistCache = new WeakMap<Tillfalle[], Map<string, string>>();

export function fragansDelkapitel(tillfallen: Tillfalle[]): Map<string, string> {
  const c = hemvistCache.get(tillfallen);
  if (c !== undefined) return c;
  const karta = fragansDelkapitelRaknad(tillfallen);
  hemvistCache.set(tillfallen, karta);
  return karta;
}

/** Del 251 · Visas flera ämnen tillsammans? Då får delkapitlen ämnet före sig ('Bi 7.1', 'Ke 7.1'). */
function fleraAmnen(tillfallen: Tillfalle[]): boolean {
  return new Set(tillfallen.map((t) => t.amneId ?? '')).size > 1;
}

/** 'Bi 7.1' → '7.1' — delkapitelkoden utan ämnesförkortning. */
export function utanAmne(kod: string): string {
  return kod.replace(/^\D+\s(?=\d+\.\d+$)/, '');
}

function fragansDelkapitelRaknad(tillfallen: Tillfalle[]): Map<string, string> {
  const karta = new Map<string, string>();
  // Del 251: kapitelnumren är ämnets egna — 7.1 i Biologi och 7.1 i Kemi är olika delkapitel. Vad som redan är
  // förhört minns vi därför per ämne, och med flera ämnen i urvalet står ämnet före koden.
  const flera = fleraAmnen(tillfallen);
  const seddaPerAmne = new Map<string, Set<string>>();
  for (const t of tillfallen) {
    const sedda = seddaPerAmne.get(t.amneId ?? '') ?? new Set<string>();
    seddaPerAmne.set(t.amneId ?? '', sedda);
    const medAmne = (kod: string): string => (flera && t.amnesKort !== undefined && /^\d+\.\d+$/.test(kod) ? `${t.amnesKort} ${kod}` : kod);
    const alla = koderForTillfalle(t);
    const nya = alla.filter((k) => !sedda.has(k));
    const hemvist = nya.length > 0 ? nya[nya.length - 1] : alla[alla.length - 1] ?? '—';
    for (const k of alla) sedda.add(k);
    for (const r of t.resultat) {
      for (const sv of r.svar ?? []) {
        const n = fragenyckel(sv.fraga);
        if (!karta.has(n)) karta.set(n, medAmne(t.fragaKod?.get(n) ?? hemvist));
      }
    }
  }
  return karta;
}

export interface Segment {
  /** Delkapitelkod, t.ex. '4.1'. */
  kod: string;
  antalFragor: number;
  /** Antal bedömda svar (elever × frågor). */
  bedomda: number;
  ratt: number;
  /** Andel rätt i segmentet (0–100), null utan bedömda svar. */
  procent: number | null;
}

export interface SegmentTillfalle {
  nyckel: string; prov: string; datum: string; tid?: string; kalla: ResultatKalla; rum?: string;
  segment: Segment[];
  antalFragor: number;
  /** Andel rätt i hela tillfället. */
  procent: number | null;
}

/**
 * Del 248 · Delkapitlens ordning är den de förhördes i, inte nummerordning: läses kapitel 10 före kapitel 7 står
 * 10.1 före 7.1. Tillfällena kommer i tidsordning; ett delkapitel får sin plats första gången en av dess frågor
 * ställs. Okänt delkapitel ('—') hamnar sist, och delkapitel utan plats faller tillbaka på nummerordning.
 */
function delkapitelITidsordning(tillfallen: Tillfalle[], hemvist: Map<string, string>): { jamfor: (a: string, b: string) => number; forst: Map<string, string>; amneFor: Map<string, string> } {
  const plats = new Map<string, number>();
  const forst = new Map<string, string>();
  // Del 251: ämnena hålls ihop — Biologis delkapitel står för sig och Kemis för sig, ämnena i den ordning de började
  const amnePlats = new Map<string, number>();
  const kodAmne = new Map<string, string>();
  const amneFor = new Map<string, string>();
  for (const t of tillfallen) {
    const amne = t.amneId ?? '';
    for (const r of t.resultat) {
      for (const sv of r.svar ?? []) {
        const kod = hemvist.get(fragenyckel(sv.fraga)) ?? '—';
        if (!plats.has(kod)) {
          plats.set(kod, plats.size); forst.set(kod, t.datum); kodAmne.set(kod, amne);
          if (!amnePlats.has(amne)) amnePlats.set(amne, amnePlats.size);
          if (t.amnesNamn !== undefined) amneFor.set(kod, t.amnesNamn);
        }
      }
    }
  }
  const jamfor = (a: string, b: string): number => {
    if (a === b) return 0;
    if (a === '—') return 1;
    if (b === '—') return -1;
    const aa = kodAmne.get(a); const ab = kodAmne.get(b);
    if (aa !== undefined && ab !== undefined && aa !== ab) return (amnePlats.get(aa) ?? 0) - (amnePlats.get(ab) ?? 0);
    const pa = plats.get(a); const pb = plats.get(b);
    if (pa !== undefined && pb !== undefined) return pa - pb;
    if (pa !== undefined) return -1;
    if (pb !== undefined) return 1;
    return a.localeCompare(b, 'sv', { numeric: true });
  };
  return { jamfor, forst, amneFor };
}

/**
 * Varje tillfälle uppdelat i delkapitelsegment, kronologiskt. Med `elevId`
 * gäller siffrorna en elev, annars hela klassen.
 */
export function delkapitelSegment(s: Struktur, f: DelkapitelFilter): SegmentTillfalle[] {
  const tillfallen = tillfallenFor(s, f);
  const hemvist = fragansDelkapitel(tillfallen);
  const ordning = delkapitelITidsordning(tillfallen, hemvist);
  return tillfallen.map((t) => {
    const rader = f.elevId === undefined ? t.resultat : t.resultat.filter((r) => r.elevId === f.elevId);
    const per = new Map<string, { fragor: Set<string>; bedomda: number; ratt: number }>();
    for (const r of rader) {
      for (const sv of r.svar ?? []) {
        const n = fragenyckel(sv.fraga);
        const kod = hemvist.get(n) ?? '—';
        const post = per.get(kod) ?? { fragor: new Set<string>(), bedomda: 0, ratt: 0 };
        post.fragor.add(n);
        if (sv.ratt !== null) { post.bedomda += 1; if (sv.ratt) post.ratt += 1; }
        per.set(kod, post);
      }
    }
    const segment: Segment[] = [...per.entries()]
      .sort(([a], [b]) => ordning.jamfor(a, b))
      .map(([kod, v]) => ({
        kod, antalFragor: v.fragor.size, bedomda: v.bedomda, ratt: v.ratt,
        procent: v.bedomda === 0 ? null : Math.round((v.ratt / v.bedomda) * 100),
      }));
    const bedomda = segment.reduce((n, x) => n + x.bedomda, 0);
    const ratt = segment.reduce((n, x) => n + x.ratt, 0);
    return {
      nyckel: t.nyckel, prov: t.prov, datum: t.datum, ...(t.tid !== undefined ? { tid: t.tid } : {}),
      kalla: t.kalla, ...(t.rum !== undefined ? { rum: t.rum } : {}),
      segment, antalFragor: segment.reduce((n, x) => n + x.antalFragor, 0),
      procent: bedomda === 0 ? null : Math.round((ratt / bedomda) * 100),
    };
  });
}

export interface BegreppsFel {
  fraga: string;
  /** Delkapitlet frågan hör till. */
  kod: string;
  antalFel: number;
  antalRatt: number;
  senasteFel: string;
  /** Antal rätt efter det senaste felet. */
  rattEfterSenasteFel: number;
  historik: Array<{ datum: string; prov: string; ratt: boolean }>;
}

/**
 * Begrepp eleven svarat fel på mer än en gång och ännu inte visat att den
 * lärt sig: frågan lämnar listan när eleven svarat rätt två gånger efter
 * det senaste felet (alla svar sedan dess måste vara rätt — ett nytt fel
 * nollställer räkningen).
 */
export function aterkommandeFel(s: Struktur, elevId: string, f: DelkapitelFilter, gransFel = 2, gransRatt = 2): BegreppsFel[] {
  const tillfallen = tillfallenFor(s, f);
  return aterkommandeFelUr(elevId, tillfallen, fragansDelkapitel(tillfallen), null, gransFel, gransRatt);
}

function aterkommandeFelUr(
  elevId: string, tillfallen: Tillfalle[], hemvist: Map<string, string>,
  perElevTillfalle: Array<Map<string, Resultat>> | null, gransFel = 2, gransRatt = 2,
): BegreppsFel[] {
  const per = new Map<string, { fraga: string; historik: BegreppsFel['historik'] }>();
  for (const [ti, t] of tillfallen.entries()) {
    const r = perElevTillfalle !== null ? perElevTillfalle[ti].get(elevId) : t.resultat.find((x) => x.elevId === elevId);
    if (r === undefined) continue;
    for (const sv of r.svar ?? []) {
      if (sv.ratt === null) continue;
      const n = fragenyckel(sv.fraga);
      const post = per.get(n) ?? { fraga: sv.fraga, historik: [] };
      post.historik.push({ datum: t.datum, prov: t.prov, ratt: sv.ratt });
      per.set(n, post);
    }
  }
  const ut: BegreppsFel[] = [];
  for (const [n, post] of per) {
    const fel = post.historik.filter((h) => !h.ratt);
    if (fel.length < gransFel) continue;
    const senasteFelIndex = post.historik.map((h) => h.ratt).lastIndexOf(false);
    const efter = post.historik.slice(senasteFelIndex + 1);
    const rattEfter = efter.filter((h) => h.ratt).length;
    if (rattEfter >= gransRatt) continue; // eleven har visat att den kan det nu
    ut.push({
      fraga: utanKapitelmarke(post.fraga), kod: hemvist.get(n) ?? '—',
      antalFel: fel.length, antalRatt: post.historik.length - fel.length,
      senasteFel: post.historik[senasteFelIndex].datum,
      rattEfterSenasteFel: rattEfter, historik: post.historik,
    });
  }
  return ut.sort((a, b) => b.antalFel - a.antalFel || a.kod.localeCompare(b.kod, 'sv', { numeric: true }));
}

export interface KlassBegreppsFel { fraga: string; kod: string; elever: Array<{ elev: Elev; antalFel: number }>; antalElever: number; }

/** Samma lista för hela klassen: vilka begrepp som fastnar för flest elever. */
export function aterkommandeFelKlass(s: Struktur, f: DelkapitelFilter): KlassBegreppsFel[] {
  const per = new Map<string, KlassBegreppsFel>();
  // Indexera varje tillfälles resultat per elev EN gång; aterkommandeFel per elev
  // gjorde annars 30 × (filtrera alla resultat + räkna hemvist)
  const tillfallen = tillfallenFor(s, f);
  const hemvist = fragansDelkapitel(tillfallen);
  const perElevTillfalle = tillfallen.map((t) => new Map(t.resultat.map((r) => [r.elevId, r])));
  for (const elev of elevernaIKlassen(s, f.klassId)) {
    for (const b of aterkommandeFelUr(elev.id, tillfallen, hemvist, perElevTillfalle)) {
      const n = `${b.kod}|${fragenyckel(b.fraga)}`;   // Del 249: samma text i två kapitel är två frågor
      const post = per.get(n) ?? { fraga: b.fraga, kod: b.kod, elever: [], antalElever: 0 };
      post.elever.push({ elev, antalFel: b.antalFel });
      post.antalElever = post.elever.length;
      per.set(n, post);
    }
  }
  return [...per.values()].sort((a, b) => b.antalElever - a.antalElever);
}

// ── Del 75: frågematris — fråga × testtillfälle ──────────────

/**
 * Kort testnamn ur delkapitelkoder: ['4.1','4.2'] → 'test412', ['4.3'] → 'test43'.
 * Blandas kapitel eller saknas koder används koderna rakt av.
 */
export function testEtikett(koder: string[], prefix = 'test'): string {
  const unika = [...new Set(koder)].sort((a, b) => a.localeCompare(b, 'sv', { numeric: true }));
  if (unika.length === 0) return `${prefix}?`;
  const kapitel = [...new Set(unika.map((k) => k.split('.')[0]))];
  if (kapitel.length !== 1) return prefix + unika.join('/');
  return prefix + kapitel[0] + unika.map((k) => k.split('.')[1]).join('');
}

export interface MatrisFraga {
  /** Löpnummer 1..N, grupperat efter ursprungsdelkapitel. */
  nr: number;
  fraga: string;
  /** Delkapitlet frågan hör till ('4.1'). */
  kod: string;
  /** Provet där frågan först ställdes. */
  ursprung: string;
  ursprungRum?: string;
  /** Begreppet frågan beskriver, ur facit i Socrative-rapporten (finns när frågan importerats med facit). */
  begrepp?: string;
  /**
   * Del 249 · Samma kunskap prövades i ett tidigare kapitel. Frågan räknas för sig — i sitt eget kapitel — men
   * länken visar hur många som minns. `nr`/`kod` finns när den tidigare frågan står i samma matris.
   */
  tidigare?: { kapitel: string; fraga: string; nr?: number; kod?: string };
  /**
   * Del 253 · Frågan har skrivits om men svaret är detsamma: de äldre formuleringarna, äldst först, med datum för
   * första och sista förhöret där de användes. `fraga` är den senaste formuleringen.
   */
  aldre?: Array<{ fraga: string; begrepp?: string; forst: string; sist: string }>;
}

/** Klassens utfall på en fråga i ett tillfälle. */
export interface FragaCell {
  bedomda: number; ratt: number; procent: number | null;
  /** Del 253 · Tillfället ställde frågan i en äldre formulering (samma svar) — texten som den stod då. */
  aldreFraga?: string;
}

export interface FragaRad {
  nyckel: string; prov: string; datum: string; tid?: string; kalla: ResultatKalla; rum?: string;
  /** Kort testnamn ur de delkapitel provet täcker: 'test41', 'test412'. */
  test: string;
  /** Del 251 · Ämnet förhöret hör till (sätts när tillfället har ett ämne). */
  amnesNamn?: string;
  /** En cell per fråga i `fragor`; null = frågan ingick inte i provet. */
  celler: Array<FragaCell | null>;
  /** Per elev: true/false/null (obesvarad). Sätts bara när elevId angetts. */
  elevCeller?: Array<boolean | null>;
  /** Elevens svarstext per fråga (null = obesvarad). Sätts bara när elevId angetts. */
  elevSvar?: Array<string | null>;
}

export interface Fragematris {
  fragor: MatrisFraga[];
  rader: FragaRad[];
  /**
   * Kolumngrupper: delkapitlet och dess intervall av frågenummer — i den ordning delkapitlen förhördes. `forst` = datum
   * för första förhöret. Del 251: `amnesNamn` säger vilket ämne delkapitlet hör till; med flera ämnen i urvalet står
   * ämnena var för sig och koden har ämnet före sig ('Bi 7.1', 'Ke 7.1').
   */
  grupper: Array<{ kod: string; etikett: string; ursprung: string; fran: number; till: number; forst?: string; amnesNamn?: string }>;
  /** Tillfällen i filtret som inte kan visas fråga för fråga (resultaten saknar svar per fråga). */
  utanSvar: TillfalleUtanSvar[];
}

/**
 * Matris med en rad per testtillfälle och en kolumn per fråga. Frågorna
 * numreras i den ordning delkapitlen introduceras, så kolumnerna grupperar
 * sig som Test41 · Test42 · Test43 … precis som i lärarens kalkylblad.
 * Del 248: "introduceras" betyder när delkapitlet först förhördes — inte nummerordning (10.1 kan komma före 7.1).
 */
export function fragematris(s: Struktur, f: DelkapitelFilter): Fragematris {
  const tillfallen = tillfallenFor(s, f);
  const hemvist = fragansDelkapitel(tillfallen);
  // Frågornas ordning: efter delkapitel, sedan efter när de först dök upp
  type Aldre = NonNullable<MatrisFraga['aldre']>[number];
  const forstaGangen = new Map<string, { fraga: string; ursprung: string; rum?: string; ordning: number; begrepp?: string; facit: Map<string, { text: string; tillfallen: Set<Tillfalle>; sist: number }>; aldre: Map<string, Aldre> }>();
  let raknare = 0;
  for (const t of tillfallen) {
    for (const r of t.resultat) {
      for (const sv of r.svar ?? []) {
        const n = fragenyckel(sv.fraga);
        const facit = begreppUrFacit(sv.facit);
        let post = forstaGangen.get(n);
        if (post === undefined) {
          post = { fraga: sv.fraga, ursprung: t.prov, ...(t.rum !== undefined ? { rum: t.rum } : {}), ordning: raknare++, facit: new Map(), aldre: new Map() };
          forstaGangen.set(n, post);
        }
        if (sv.aldreFraga === undefined) {
          // Rätt svar som det står till den formulering som gäller nu — det som flest förhör anger (ett enstaka
          // förhör kan ha fått ett osäkert härlett facit)
          if (facit !== null) {
            const fk = facit.toLowerCase();
            const fp = post.facit.get(fk) ?? { text: facit, tillfallen: new Set<Tillfalle>(), sist: 0 };
            fp.tillfallen.add(t); fp.sist = raknare; fp.text = facit;
            post.facit.set(fk, fp);
          }
        } else {
          // Del 253: en äldre formulering av samma fråga — texten, svaret som det stod då och när den användes
          const an = fragenyckel(sv.aldreFraga);
          const a = post.aldre.get(an);
          if (a === undefined) post.aldre.set(an, { fraga: sv.aldreFraga, ...(facit !== null ? { begrepp: facit } : {}), forst: t.datum, sist: t.datum });
          else { if (t.datum < a.forst) a.forst = t.datum; if (t.datum > a.sist) a.sist = t.datum; if (a.begrepp === undefined && facit !== null) a.begrepp = facit; }
        }
        if (post.begrepp === undefined && facit !== null) post.begrepp = facit;
      }
    }
  }
  const ordning = delkapitelITidsordning(tillfallen, hemvist);
  const nycklar = [...forstaGangen.keys()].sort((a, b) => {
    const ka = hemvist.get(a) ?? '—'; const kb = hemvist.get(b) ?? '—';
    return ordning.jamfor(ka, kb) || forstaGangen.get(a)!.ordning - forstaGangen.get(b)!.ordning;
  });
  const fragor: MatrisFraga[] = nycklar.map((n, i) => {
    const post = forstaGangen.get(n)!;
    const begrepp = [...post.facit.values()].sort((a, b) => b.tillfallen.size - a.tillfallen.size || b.sist - a.sist)[0]?.text ?? post.begrepp;
    const aldre = [...post.aldre.values()].sort((a, b) => a.forst.localeCompare(b.forst));
    return {
      nr: i + 1, fraga: utanKapitelmarke(post.fraga), kod: hemvist.get(n) ?? '—', ursprung: post.ursprung, ...(post.rum !== undefined ? { ursprungRum: post.rum } : {}),
      ...(begrepp !== undefined ? { begrepp } : {}), ...(aldre.length > 0 ? { aldre } : {}),
    };
  });
  const index = new Map(nycklar.map((n, i) => [n, i]));
  // Del 249: länken till samma kunskap i ett tidigare kapitel
  const lankar = tidigareKunskap.get(tillfallen);
  if (lankar !== undefined && lankar.size > 0) {
    nycklar.forEach((n, i) => {
      const l = lankar.get(n);
      if (l === undefined) return;
      const j = index.get(fragenyckel(l.fraga));
      fragor[i].tidigare = { kapitel: l.kapitel, fraga: utanKapitelmarke(l.fraga), ...(j !== undefined && j !== i ? { nr: fragor[j].nr, kod: fragor[j].kod } : {}) };
    });
  }
  const rader: FragaRad[] = tillfallen.map((t) => {
    const celler: Array<FragaCell | null> = fragor.map(() => null);
    const elevCeller: Array<boolean | null> = fragor.map(() => null);
    const elevSvar: Array<string | null> = fragor.map(() => null);
    for (const r of t.resultat) {
      for (const sv of r.svar ?? []) {
        const i = index.get(fragenyckel(sv.fraga));
        if (i === undefined) continue;
        const cell = celler[i] ?? { bedomda: 0, ratt: 0, procent: null };
        if (sv.ratt !== null) { cell.bedomda += 1; if (sv.ratt) cell.ratt += 1; }
        cell.procent = cell.bedomda === 0 ? null : Math.round((cell.ratt / cell.bedomda) * 100);
        if (sv.aldreFraga !== undefined && cell.aldreFraga === undefined) cell.aldreFraga = sv.aldreFraga;
        celler[i] = cell;
        if (f.elevId !== undefined && r.elevId === f.elevId) { elevCeller[i] = sv.ratt; elevSvar[i] = sv.svar.trim() === '' ? null : sv.svar; }
      }
    }
    // Testnamnet byggs av de delkapitel provet faktiskt innehåller: 4.1 + 4.2 → test412
    const koder = fragor.filter((_, i) => celler[i] !== null).map((fr) => utanAmne(fr.kod)).filter((k) => k !== '—');
    return {
      nyckel: t.nyckel, prov: t.prov, datum: t.datum, ...(t.tid !== undefined ? { tid: t.tid } : {}),
      kalla: t.kalla, ...(t.rum !== undefined ? { rum: t.rum } : {}), ...(t.amnesNamn !== undefined ? { amnesNamn: t.amnesNamn } : {}),
      test: testEtikett(koder), celler, ...(f.elevId !== undefined ? { elevCeller, elevSvar } : {}),
    };
  });
  const grupper: Fragematris['grupper'] = [];
  for (const fr of fragor) {
    const sista = grupper[grupper.length - 1];
    if (sista !== undefined && sista.kod === fr.kod) sista.till = fr.nr;
    else {
      const forst = ordning.forst.get(fr.kod);
      const amnesNamn = ordning.amneFor.get(fr.kod);
      grupper.push({ kod: fr.kod, etikett: /^\d+\.\d+$/.test(fr.kod) ? testEtikett([fr.kod], 'Test') : fr.kod, ursprung: fr.ursprung, fran: fr.nr, till: fr.nr,
        ...(forst !== undefined ? { forst } : {}), ...(amnesNamn !== undefined ? { amnesNamn } : {}) });
    }
  }
  return { fragor, rader, grupper, utanSvar: tillfallenUtanSvar(s, f) };
}

export interface FragefilterVal {
  /** Lägsta andel rätt (0–100) som frågan ska ha i klassen. */
  min?: number;
  /** Högsta andel rätt. */
  max?: number;
  /** Bara dessa tillfällen (nycklar ur matrisen); tom eller utelämnad = alla. */
  tillfallen?: string[];
}

export interface FragefilterRad extends MatrisFraga {
  bedomda: number;
  ratt: number;
  /** Andel rätt över de valda tillfällena. */
  procent: number;
  /** Antal tillfällen frågan ställdes i urvalet. */
  antalTillfallen: number;
}

/**
 * Plockar ut frågor efter hur väl klassen svarat, över valda tillfällen —
 * t.ex. "alla frågor under 50 % i test412 och test4123".
 */
export function filtreraFragor(m: Fragematris, val: FragefilterVal = {}): FragefilterRad[] {
  const valda = val.tillfallen !== undefined && val.tillfallen.length > 0
    ? m.rader.filter((r) => val.tillfallen!.includes(r.nyckel))
    : m.rader;
  const min = val.min ?? 0; const max = val.max ?? 100;
  return m.fragor.map((fr, i) => {
    let bedomda = 0; let ratt = 0; let antal = 0;
    for (const rad of valda) {
      const c = rad.celler[i];
      if (c === null) continue;
      antal += 1; bedomda += c.bedomda; ratt += c.ratt;
    }
    return { ...fr, bedomda, ratt, procent: bedomda === 0 ? 0 : Math.round((ratt / bedomda) * 100), antalTillfallen: antal };
  }).filter((r) => r.bedomda > 0 && r.procent >= min && r.procent <= max)
    .sort((a, b) => a.procent - b.procent || a.nr - b.nr);
}

// ── Del 90: nuläget — vad eleven kan NU ──────────────────────
//
// Läxförhören är kumulativa: samma fråga återkommer i varje nytt förhör.
// Det som betyder något är därför det SENASTE svaret på varje fråga, inte
// att eleven missade den för tre veckor sedan. Nuläget läser matrisen
// bakifrån och tar första bedömda svaret per fråga.

export interface FragaNu {
  fraga: string;
  kod: string;
  nr: number;
  /** Senaste bedömda svaret. */
  ratt: boolean;
  senastProv: string;
  senastDatum: string;
  /** Antal fel tidigare (före det senaste svaret). */
  tidigareFel: number;
  /** Antal gånger frågan ställts. */
  antalGanger: number;
  /** Begreppet frågan beskriver, när det gick att slå upp i boken. */
  begrepp?: string;
}

export interface DelkapitelNu {
  kod: string;
  ratt: number;
  fel: number;
  /** Andel rätt på det eleven senast svarat i delkapitlet (0–100). */
  procent: number | null;
  /** Senaste provet som testade delkapitlet. */
  senastProv: string | null;
  senastDatum: string | null;
}

export interface Nulage {
  /** Alla frågor eleven svarat på, med sitt senaste svar. */
  fragor: FragaNu[];
  /** Delkapitlen, sammanräknade på senaste svaren. */
  delkapitel: DelkapitelNu[];
  /** Kan nu: senaste svaret rätt. */
  kan: FragaNu[];
  /** Kvar att lära: senaste svaret fel. */
  kvar: FragaNu[];
  /** Vände till rätt: tidigare fel men senaste svaret rätt. */
  fixat: FragaNu[];
  /** Andel rätt av de senaste svaren (0–100). */
  procent: number | null;
  /** Provet som ger den färskaste bilden. */
  senastProv: string | null;
  senastDatum: string | null;
}

/** Elevens aktuella kunskapsläge: senaste svaret på varje fråga. */
/**
 * Begreppet bakom varje fråga, hämtat ur elevernas RÄTTA svar: den som svarade
 * rätt på 'En naturtyp med vissa typiska …' valde 'B • biotop', och det svaret
 * är begreppet. Säkrare än att matcha frågetexten mot boken, vars förklaringar
 * kan vara formulerade annorlunda. Räknas per struktur och filter.
 */
const begreppCache = new WeakMap<Struktur, Map<string, Map<string, string>>>();
export function begreppUrSvar(s: Struktur, f: DelkapitelFilter): Map<string, string> {
  let per = begreppCache.get(s);
  if (per === undefined) { per = new Map(); begreppCache.set(s, per); }
  const nyckel = `${f.klassId}|${f.amneId ?? ''}`;
  const c = per.get(nyckel); if (c !== undefined) return c;
  const karta = new Map<string, string>();
  const rakna = new Map<string, Map<string, number>>();
  for (const t of tillfallenFor(s, { klassId: f.klassId, ...(f.amneId !== undefined ? { amneId: f.amneId } : {}) })) {
    for (const r of t.resultat) {
      for (const sv of r.svar ?? []) {
        if (sv.ratt !== true) continue;
        const text = svarText(sv.svar);
        // En ensam bokstav ('B') är alternativet, inte begreppet — ger ingen ledning
        if (text.length <= 2) continue;
        const n = fragenyckel(sv.fraga);
        const m = rakna.get(n) ?? new Map<string, number>();
        m.set(text, (m.get(text) ?? 0) + 1);
        rakna.set(n, m);
      }
    }
  }
  // Vanligaste rätta svaret per fråga (skydd mot enstaka felmärkta rader)
  for (const [n, m] of rakna) karta.set(n, [...m.entries()].sort((a, b) => b[1] - a[1])[0][0]);
  per.set(nyckel, karta);
  return karta;
}

export function nulage(s: Struktur, elevId: string, f: DelkapitelFilter): Nulage {
  const m = fragematris(s, { ...f, elevId });
  const begrepp = begreppUrSvar(s, f);
  const fragor: FragaNu[] = [];
  m.fragor.forEach((fr, i) => {
    let senast: { ratt: boolean; prov: string; datum: string } | null = null;
    let tidigareFel = 0; let antal = 0;
    for (const rad of m.rader) { // kronologisk ordning
      const svar = rad.elevCeller?.[i];
      if (svar === null || svar === undefined) continue;
      antal += 1;
      if (senast !== null && !senast.ratt) tidigareFel += 1;
      senast = { ratt: svar, prov: rad.prov, datum: rad.datum };
    }
    if (senast === null) return;
    // Facit ur rapporten först, annars vanligaste rätta svaret i klassen
    const b = fr.begrepp ?? begrepp.get(fragenyckel(fr.fraga));
    fragor.push({
      fraga: fr.fraga, kod: fr.kod, nr: fr.nr, ratt: senast.ratt,
      senastProv: senast.prov, senastDatum: senast.datum, tidigareFel, antalGanger: antal,
      ...(b !== undefined ? { begrepp: b } : {}),
    });
  });
  const perDel = new Map<string, FragaNu[]>();
  for (const fr of fragor) perDel.set(fr.kod, [...(perDel.get(fr.kod) ?? []), fr]);
  // Del 248: matrisens frågor står redan i den ordning delkapitlen förhördes — den ordningen behålls här
  const delkapitel: DelkapitelNu[] = [...perDel.entries()]
    .map(([kod, lista]) => {
      const ratt = lista.filter((x) => x.ratt).length;
      const senast = [...lista].sort((a, b) => a.senastDatum.localeCompare(b.senastDatum)).pop() ?? null;
      return {
        kod, ratt, fel: lista.length - ratt,
        procent: lista.length === 0 ? null : Math.round((ratt / lista.length) * 100),
        senastProv: senast?.senastProv ?? null, senastDatum: senast?.senastDatum ?? null,
      };
    });
  const kan = fragor.filter((x) => x.ratt);
  const senasteRad = [...m.rader].reverse().find((r) => (r.elevCeller ?? []).some((c) => c !== null)) ?? null;
  return {
    fragor, delkapitel, kan,
    kvar: fragor.filter((x) => !x.ratt),
    fixat: fragor.filter((x) => x.ratt && x.tidigareFel > 0),
    procent: fragor.length === 0 ? null : Math.round((kan.length / fragor.length) * 100),
    senastProv: senasteRad?.prov ?? null, senastDatum: senasteRad?.datum ?? null,
  };
}

// ── Del 92: övningar som egentligen är läxförhör eller exit ──
//
// Ett quiz som märkts som Övning kan i själva verket vara samma frågor som
// ett läxförhör eller en exit ticket — då bör det räknas dit i stället, och
// inte ligga vid sidan om.

export interface OvningsMatchning {
  /** Övningen. */
  ovning: { nyckel: string; prov: string; datum: string; rum?: string; antalFragor: number };
  /** Tillfället den liknar mest. */
  liknar: { nyckel: string; prov: string; datum: string; kalla: ResultatKalla };
  /** Andel av övningens frågor som också finns i det andra provet (0–100). */
  overlapp: number;
  /** Antal gemensamma frågor. */
  gemensamma: number;
  /** Sant när frågorna är identiska åt båda håll. */
  identiska: boolean;
}

/**
 * Letar upp övningar vars frågor sammanfaller med ett läxförhör eller en
 * exit ticket. `grans` är minsta överlapp i procent för att räknas som träff.
 */
export function ovningsDubbletter(s: Struktur, f: DelkapitelFilter, grans = 60): OvningsMatchning[] {
  const tillfallen = tillfallenFor(s, { ...f, kallor: undefined });
  const fragorFor = (t: Tillfalle): Set<string> => {
    const ut = new Set<string>();
    for (const r of t.resultat) for (const sv of r.svar ?? []) ut.add(fragenyckel(sv.fraga));
    return ut;
  };
  const ovningar = tillfallen.filter((t) => t.kalla === 'socrative-ovning');
  const ovriga = tillfallen.filter((t) => t.kalla === 'socrative-laxforhor' || t.kalla === 'socrative-exit');
  const ut: OvningsMatchning[] = [];
  for (const ov of ovningar) {
    const mina = fragorFor(ov);
    if (mina.size === 0) continue;
    let bast: OvningsMatchning | null = null;
    for (const annan of ovriga) {
      const deras = fragorFor(annan);
      if (deras.size === 0) continue;
      const gemensamma = [...mina].filter((q) => deras.has(q)).length;
      const overlapp = Math.round((gemensamma / mina.size) * 100);
      if (overlapp < grans) continue;
      if (bast === null || overlapp > bast.overlapp) {
        bast = {
          ovning: { nyckel: ov.nyckel, prov: ov.prov, datum: ov.datum, ...(ov.rum !== undefined ? { rum: ov.rum } : {}), antalFragor: mina.size },
          liknar: { nyckel: annan.nyckel, prov: annan.prov, datum: annan.datum, kalla: annan.kalla },
          overlapp, gemensamma, identiska: gemensamma === mina.size && gemensamma === deras.size,
        };
      }
    }
    if (bast !== null) ut.push(bast);
  }
  return ut.sort((a, b) => b.overlapp - a.overlapp);
}


// ── Del 99: övningar som använder samma quiz räknas in i huvudsviten ──
//
// En övning som ställer samma frågor som ett läxförhör eller en exit ticket
// är i praktiken samma test kört igen. Den ska då räknas som den typen i
// analysen (trendkoll, nuläge, matris, kurvor), inte ligga vid sidan av.
// Övningar med egna frågor lämnas som separata tester.

export interface Inkluderad {
  resultatIds: string[];
  prov: string;
  datum: string;
  /** Typen övningen räknas som. */
  som: ResultatKalla;
  /** Provet den matchade. */
  liknar: string;
  overlapp: number;
}

export interface HarmoniseradStruktur {
  s: Struktur;
  inkluderade: Inkluderad[];
}

const harmoniseraCache = new WeakMap<Struktur, Map<string, HarmoniseradStruktur>>();

/**
 * Returnerar en struktur där övningar med gemensamma frågor (≥ `grans` % av
 * övningens frågor) har fått den matchade typen. Originalet rörs inte; resultatet
 * bär `inkluderadSom` så gränssnittet kan visa att det ursprungligen var en övning.
 */
export function harmoniseraOvningar(s: Struktur, f: DelkapitelFilter, grans = 60): HarmoniseradStruktur {
  let per = harmoniseraCache.get(s);
  if (per === undefined) { per = new Map(); harmoniseraCache.set(s, per); }
  const nyckel = `${f.klassId}|${f.amneId ?? ''}|${grans}`;
  const cachad = per.get(nyckel);
  if (cachad !== undefined) return cachad;

  const matchningar = ovningsDubbletter(s, { klassId: f.klassId, ...(f.amneId !== undefined ? { amneId: f.amneId } : {}) }, grans);
  if (matchningar.length === 0) { const ut = { s, inkluderade: [] }; per.set(nyckel, ut); return ut; }
  const somTyp = new Map(matchningar.map((m) => [m.ovning.nyckel, m]));
  const inkluderade: Inkluderad[] = [];
  const resultat = (s.resultat ?? []).map((r) => {
    if (r.kalla !== 'socrative-ovning') return r;
    // Övning är en egen testtyp. Bara övningar som importen själv klassade som övning
    // (autoTyp) får räknas in som förhör när de kör samma quiz — allt läraren valt,
    // eller som importerats som övning med avsikt, stannar som övning.
    if (r.autoTyp !== true || r.manuellTyp === true) return r;
    const m = somTyp.get(`${r.datum}|${r.kalla}|${r.prov}`);
    if (m === undefined) return r;
    let post = inkluderade.find((x) => x.prov === r.prov && x.datum === r.datum);
    if (post === undefined) {
      post = { resultatIds: [], prov: r.prov, datum: r.datum, som: m.liknar.kalla, liknar: m.liknar.prov, overlapp: m.overlapp };
      inkluderade.push(post);
    }
    post.resultatIds.push(r.id);
    return { ...r, kalla: m.liknar.kalla, inkluderadSom: m.liknar.kalla };
  });
  const ut = { s: { ...s, resultat }, inkluderade };
  per.set(nyckel, ut);
  return ut;
}

// ── Del 122: övar eleven? och befästa delkapitel ─────────────

export interface OvarDel { ratt: number; antal: number; procent: number }

export interface OvarRad {
  prov: string;
  datum: string;
  /** Frågorna från exit ticket(s) sedan förra läxförhöret, som nu ställdes i läxförhöret. */
  exit: OvarDel | null;
  /** Frågorna från tidigare läxförhör (den gamla läxan). */
  tidigare: OvarDel | null;
  /** Frågor som var nya i det här läxförhöret. */
  nya: OvarDel | null;
  tolkning: 'hela läxan' | 'bara exit-begreppen' | 'bara tidigare läxa' | 'inte övat' | 'okänt';
}

function ovarDel(fragor: Set<string>, svar: Map<string, boolean>): OvarDel | null {
  let ratt = 0; let antal = 0;
  for (const n of fragor) { const v = svar.get(n); if (v === undefined) continue; antal += 1; if (v) ratt += 1; }
  return antal === 0 ? null : { ratt, antal, procent: Math.round((ratt / antal) * 100) };
}

/**
 * Övar eleven? För varje läxförhör: hur gick det på (a) frågorna från exit ticket
 * sedan förra läxförhöret och (b) frågorna från tidigare läxförhör? Har eleven
 * bara övat exit-begreppen syns det som högt på (a) och lågt på (b); har eleven
 * övat hela läxan är båda höga.
 */
export function ovarBild(s: Struktur, elevId: string, f: DelkapitelFilter): OvarRad[] {
  const tillfallen = tillfallenFor(s, f).filter((t) => t.kalla === 'socrative-laxforhor' || t.kalla === 'socrative-exit');
  const fragorFor = (t: Tillfalle): Set<string> => {
    const ut = new Set<string>();
    for (const r of t.resultat) for (const sv of r.svar ?? []) ut.add(fragenyckel(sv.fraga));
    return ut;
  };
  const ut: OvarRad[] = [];
  const tidigareLax = new Set<string>();
  let exitSedanSist = new Set<string>();
  let harHaftLax = false;
  for (const t of tillfallen) {
    if (t.kalla === 'socrative-exit') { for (const n of fragorFor(t)) exitSedanSist.add(n); continue; }
    // Läxförhör
    const egna = t.resultat.find((r) => r.elevId === elevId);
    const alla = fragorFor(t);
    if (egna !== undefined && harHaftLax) {
      const svar = new Map<string, boolean>();
      for (const sv of egna.svar ?? []) if (sv.ratt !== null) svar.set(fragenyckel(sv.fraga), sv.ratt);
      const exitF = new Set([...alla].filter((n) => exitSedanSist.has(n)));
      const tidigareF = new Set([...alla].filter((n) => tidigareLax.has(n) && !exitF.has(n)));
      const nyaF = new Set([...alla].filter((n) => !exitF.has(n) && !tidigareF.has(n)));
      const exit = ovarDel(exitF, svar); const tidigare = ovarDel(tidigareF, svar); const nya = ovarDel(nyaF, svar);
      const bra = (d: OvarDel | null) => d !== null && d.procent >= 90;
      const tolkning: OvarRad['tolkning'] = exit === null && tidigare === null ? 'okänt'
        : bra(exit) && (tidigare === null || bra(tidigare)) ? 'hela läxan'
        : bra(exit) && !bra(tidigare) ? 'bara exit-begreppen'
        : !bra(exit) && bra(tidigare) ? 'bara tidigare läxa'
        : 'inte övat';
      ut.push({ prov: t.prov, datum: t.datum, exit, tidigare, nya, tolkning });
    }
    for (const n of alla) tidigareLax.add(n);
    exitSedanSist = new Set();
    harHaftLax = true;
  }
  return ut;
}

/**
 * Delkapitel eleven klarat helt de två senaste läxförhören som testade dem.
 * Sådana ska inte märkas 'ej godkänt' eller 'öva' oavsett äldre resultat.
 */
export function befastaDelkapitel(segment: SegmentTillfalle[]): Set<string> {
  const lax = segment.filter((t) => t.kalla === 'socrative-laxforhor');
  const koder = new Set(lax.flatMap((t) => t.segment.map((x) => x.kod)));
  const ut = new Set<string>();
  for (const kod of koder) {
    const med = lax.filter((t) => t.segment.some((x) => x.kod === kod && x.procent !== null));
    if (med.length < 2) continue;
    const tva = med.slice(-2);
    if (tva.every((t) => (t.segment.find((x) => x.kod === kod)?.procent ?? 0) >= 100)) ut.add(kod);
  }
  return ut;
}
