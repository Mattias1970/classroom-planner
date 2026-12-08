/**
 * Del 281 · Mobilvyn: dagens pass med det läraren behöver när lektionen börjar — vad som ska stå på tavlan
 * (BAM med klockslag), vad klassen och planeringsgrupperna ska göra och vilka elever som ska få extra startstöd —
 * samt larmen fem minuter före start och slut, och en kort resultatöversikt per klass och ämne.
 *
 * Allt räknas ur planeringen i stunden: inget av det sparas. Startstödet är eleverna i resultatgruppen Riskzon
 * (Trendkluster) i lektionens ämne.
 */
import { amnesForkortning } from './amnen.js';
import { anpassningGaller, elevensAnpassningar } from './anpassning.js';
import { lektionensBam } from './bammall.js';
import { KLUSTER_NAMN, trendKluster, type Kluster } from './dashboard.js';
import { kapitelMatcharFor } from './planeratkapitel.js';
import { kalenderHandelser, type KalenderHandelse } from './kalender.js';
import { effektivaNivaer, tavelTidslinje } from './lektionskort.js';
import { hamtaElevLektion } from './individplan.js';
import { amnetsGrupper, eleverIResultatgrupp, gruppensArbete, gruppensBam, gruppensElever, gruppensNiva, gruppensTidslinje, hamtaGruppLektion } from './planeringsgrupp.js';
import { kravFor, type ResultatKalla } from './resultat.js';
import { studioStodForPass } from './studiostod.js';
import { START_NIVAER, lektionensStartuppgift, startuppgiftAntal, type StartNiva } from './startuppgift.js';
import { amnesPlanFor, elevIKlassen, hamtaLektionsplan, kortetPassarRaden, lektionsNamn } from './struktur.js';
import { quizText, tavelInnehall } from './tavelinnehall.js';
import { lektionensFilmTitlar } from './vikarieplanering.js';
import { delkapitelKod } from './bok.js';
import type { GruppNiva, Struktur } from './typer.js';

// ── Inställningar ────────────────────────────────────────────────────────────────────────────────────────

export interface MobilInstallningar {
  /** Larm före lektionens start, och hur många minuter före. */
  start: boolean; minStart: number;
  /** Larm före lektionens slut, och hur många minuter före. */
  slut: boolean; minSlut: number;
  /** Visa tavlan (BAM) när larmet går. */
  visaTavla: boolean;
  /** Visa eleverna som ska få startstöd: initialerna, och namnet när fingret hålls på dem (Del 283). Av = bara antalet. */
  visaNamn: boolean;
  /** Håll skärmen tänd så länge mobilvyn är öppen. */
  vaken: boolean;
  /** Del 282 · Blinka med skärmen när larmet går. */
  blinkSkarm: boolean;
  /** Del 282 · Blinka med telefonens lampa (kameralampan) när larmet går. */
  blinkLampa: boolean;
  /** Del 297 · Hur telefonen vibrerar när larmet går. */
  vibration: MobilVibration;
  /** Del 305 · Ljudsignalen när larmet går. */
  ljud: MobilLjud;
  /** Del 317 · Påminnelse om utskrifterna (startuppgifterna) på morgonen de dagar som har lektioner med startuppgift. */
  utskrift: boolean;
  /** Del 317 · Klockslaget för påminnelsen, 'HH:MM' (standard 07:30). */
  utskriftTid: string;
}
/**
 * Del 305 · Ljudsignalerna vid larm: korta, diskreta toner som appen gör själv (inga ljudfiler). Varje ton är
 * frekvens (Hz), längd (ms) och paus efter (ms); `klang` = tonen klingar av som en klocka i stället för att sluta rakt.
 * Android-appens Ljud.java har samma signaler.
 */
export type MobilLjud = 'av' | 'pip' | 'dubbelpip' | 'ding' | 'mjuk';
export const MOBIL_LJUDEN: MobilLjud[] = ['av', 'pip', 'dubbelpip', 'ding', 'mjuk'];
export const MOBIL_LJUD_NAMN: Record<MobilLjud, string> = { av: 'Av', pip: 'Pip', dubbelpip: 'Dubbel', ding: 'Ding', mjuk: 'Mjuk' };
/** Del 305 · Signalerna beskrivna, till knapparnas hjälptext. */
export const MOBIL_LJUD_BESKRIVNING: Record<MobilLjud, string> = { av: 'Tyst', pip: 'Ett kort pip', dubbelpip: 'Två korta pip', ding: 'Ding-dong som klingar av', mjuk: 'Två mjuka toner, stigande' };
export const MOBIL_LJUD: Record<MobilLjud, { toner: Array<{ hz: number; ms: number; paus: number }>; klang: boolean }> = {
  av: { toner: [], klang: false },
  pip: { toner: [{ hz: 880, ms: 140, paus: 0 }], klang: false },
  dubbelpip: { toner: [{ hz: 880, ms: 110, paus: 90 }, { hz: 880, ms: 110, paus: 0 }], klang: false },
  ding: { toner: [{ hz: 1047, ms: 420, paus: 0 }, { hz: 784, ms: 650, paus: 0 }], klang: true },
  mjuk: { toner: [{ hz: 523, ms: 240, paus: 60 }, { hz: 659, ms: 320, paus: 0 }], klang: false },
};
/** Del 297 · Vibrationen vid larm: av, kort, normal eller lång. */
export type MobilVibration = 'av' | 'kort' | 'normal' | 'lang';
export const MOBIL_VIBRATIONER: MobilVibration[] = ['av', 'kort', 'normal', 'lang'];
export const MOBIL_VIBRATION_NAMN: Record<MobilVibration, string> = { av: 'Av', kort: 'Kort', normal: 'Normal', lang: 'Lång' };
/** Mönstren i millisekunder (vibrera, paus, vibrera …). Larmet före slut har fler korta stötar än larmet före start. */
export const MOBIL_VIBRATION: Record<MobilVibration, { start: number[]; slut: number[] }> = {
  av: { start: [], slut: [] },
  kort: { start: [200], slut: [120, 100, 120] },
  normal: { start: [400, 200, 400], slut: [200, 120, 200, 120, 200] },
  lang: { start: [800, 300, 800, 300, 800], slut: [400, 200, 400, 200, 400, 200, 400] },
};
export const MOBIL_STANDARD: MobilInstallningar = { start: true, minStart: 5, slut: true, minSlut: 5, visaTavla: true, visaNamn: true, vaken: true, blinkSkarm: false, blinkLampa: false, vibration: 'normal', ljud: 'pip', utskrift: true, utskriftTid: '07:30' };
/** Del 282 · Ljusblinkningen: sex blinkningar, två i sekunden — under gränsen tre i sekunden för blinkande ljus (WCAG 2.3.1). */
export const MOBIL_BLINK = { antal: 6, pa: 250, av: 250 } as const;
export const MOBIL_MIN_MINUTER = 1;
export const MOBIL_MAX_MINUTER = 30;

/** Sparade inställningar gjorda hela: okända fält får standardvärdet och minuterna hålls inom 1–30. */
export function mobilInstallningar(v: unknown): MobilInstallningar {
  const o = (typeof v === 'object' && v !== null ? v : {}) as Partial<Record<keyof MobilInstallningar, unknown>>;
  const bool = (k: keyof MobilInstallningar) => (typeof o[k] === 'boolean' ? (o[k] as boolean) : (MOBIL_STANDARD[k] as boolean));
  const min = (k: 'minStart' | 'minSlut') => (typeof o[k] === 'number' && Number.isFinite(o[k]) ? Math.max(MOBIL_MIN_MINUTER, Math.min(MOBIL_MAX_MINUTER, Math.round(o[k] as number))) : MOBIL_STANDARD[k]);
  return { start: bool('start'), minStart: min('minStart'), slut: bool('slut'), minSlut: min('minSlut'), visaTavla: bool('visaTavla'), visaNamn: bool('visaNamn'), vaken: bool('vaken'), blinkSkarm: bool('blinkSkarm'), blinkLampa: bool('blinkLampa'), vibration: MOBIL_VIBRATIONER.includes(o.vibration as MobilVibration) ? (o.vibration as MobilVibration) : MOBIL_STANDARD.vibration,
    ljud: MOBIL_LJUDEN.includes(o.ljud as MobilLjud) ? (o.ljud as MobilLjud) : MOBIL_STANDARD.ljud,
    utskrift: bool('utskrift'), utskriftTid: typeof o.utskriftTid === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(o.utskriftTid) ? o.utskriftTid : MOBIL_STANDARD.utskriftTid };
}

// ── Dagens pass ──────────────────────────────────────────────────────────────────────────────────────────

export interface MobilGrupp {
  namn: string;
  /** Antal elever i gruppen på det här passet. */
  antal: number;
  arbete: string;
  /** Klassens innehåll som extra, eller null. */
  extra: string | null;
  /** Gruppens egna tider — bara när gruppen har en egen BAM (annars följer den klassens). */
  tider: string[] | null;
  /** Del 284 · Eleverna i gruppen som har passet, med initialerna som visas först. */
  elever: Array<{ elevId: string; namn: string; initialer: string }>;
  /** Del 313 · Gruppens nivå, material att förbereda och filmen i stället för genomgången. */
  niva: GruppNiva;
  material: string | null;
  film: string | null;
  /** Sant när något är skrivet eller valt för gruppen på just den här lektionen (arbete, material, film eller egna delar). */
  egetPaLektionen: boolean;
  /** Sant när gruppens arbete är skrivet för just den här lektionen. */
  egetArbete: boolean;
}
/** Del 313 · En elev med egen plan på passet. */
export interface MobilIndivid { elevId: string; namn: string; initialer: string; arbete: string | null; material: string | null }
export interface MobilPass {
  /** 'datum|ämne|start|grupp' — larmens och visningens nyckel. */
  nyckel: string;
  datum: string; start: string; slut: string;
  klassId: string; klassNamn: string;
  amneId: string | null; amnesNamn: string;
  /** 'halvklass, grupp A' eller null. */
  marke: string | null;
  lektion: string;
  /** 'Teori', 'Laboration', 'Prov', 'Diagnos' eller 'Lektion'. */
  typ: string;
  /** Överst på tavlan: 'Ma 08:30–09:40'. */
  tavelRubrik: string;
  /** Lektionens delar med klockslag: '08:30–08:40 Läxförhör'. */
  tavla: string[];
  /**
   * Del 287 · Vad varje del på tavlan innehåller, i samma ordning som `tavla` (null = inget att visa):
   * Arbete = uppgifterna, Genomgång = det som ska gås igenom, annars lärarens egen text på delen.
   */
  tavelText: Array<string | null>;
  /** Del 287 · Det som ska gås igenom (lektionskortets genomgång, annars bokens) — null när inget står. */
  genomgang: string | null;
  /** Del 287 · Exempel att räkna tillsammans — null när inget står. */
  exempel: string | null;
  /** Del 287 · Lektionens kunskapsmål: lektionskortets ”Vad ska vi lära oss” eller mål, annars bokens mål för delkapitlet. */
  mal: string[];
  /** Del 299 · Begreppen som genomgången tar upp (lektionskortets, annars bokens) — tom när inga står. */
  begrepp: string[];
  /**
   * Klassens uppgifter: 'ETT 1–12 · TVÅ 13–24 · TRE 25–30'. Del 299 · Saknar boken nivåer (NO) står det vad som ska
   * läsas och besvaras, och på en laboration frågeställningen.
   */
  arbete: string;
  laxa: string | null;
  /** Del 314 · Material att förbereda till lektionen (lektionskortets block Material), eller null. */
  material: string | null;
  grupper: MobilGrupp[];
  /** Del 313 · Elever med egen plan på passet (eget arbete eller eget material). */
  individer: MobilIndivid[];
  /** Eleverna i Riskzon i ämnet (Trendkluster) som har passet — de som ska få extra startstöd. `initialer` är det som visas först (Del 283). */
  startstod: Array<{ elevId: string; namn: string; initialer: string }>;
  /** Del 285 · Stöd i studion under passet: mellan vilka klockslag och vilka elever. */
  studio: Array<{ fran: string; till: string; anteckning: string | null; elever: Array<{ elevId: string; namn: string; initialer: string }> }>;
  /**
   * Del 294 · Eleverna på passet som har en anpassning som gäller den dagen, i ämnet eller i alla ämnen:
   * en rad per elev med anpassningarnas texter.
   */
  anpassningar: Array<{ elevId: string; namn: string; initialer: string; texter: string[] }>;
  /** Del 317 · Startuppgiften att skriva ut och dela ut — null när lektionen inte har någon. */
  startuppgift: MobilStartuppgift | null;
  /** Del 318 · Antalet elever som har passet (för klassens del när grupperna visas). Saknas på pass utan ämne. */
  antalElever?: number;
  /** Passet har ingen planering. */
  oplanerad: boolean;
}

/**
 * Del 317 · Lektionens startuppgift i mobilen: namnet, hur många ex av varje version som ska skrivas ut, och vilka
 * elever som får den gröna (stödgruppen och Riskzon) och den röda (högre nivå) — alla andra får den blå.
 */
export interface MobilStartuppgift {
  namn: string;
  bokId: string;
  kapitel: number;
  lektion: number;
  antal: Record<StartNiva, number>;
  /** 'grön 3 · blå 20 · röd 4' — utan elevnamn, så den får stå på låsskärmen. */
  text: string;
  elever: { gron: Array<{ elevId: string; namn: string; initialer: string }>; rod: Array<{ elevId: string; namn: string; initialer: string }> };
}

const TYPNAMN: Record<string, string> = { regular: 'Teori', laboration: 'Laboration', exam: 'Prov', test: 'Diagnos' };

/**
 * Del 283 · Elevens initialer: förnamnets första bokstav och efternamnets första (`langd` bokstäver ur efternamnet).
 * 'Efternamn, Förnamn' läses med förnamnet efter kommat; ett namn i ett ord ger sina två första bokstäver.
 */
export function initialer(namn: string, langd = 1): string {
  const t = namn.trim();
  const komma = t.indexOf(',');
  const delar = (komma >= 0 ? `${t.slice(komma + 1)} ${t.slice(0, komma)}` : t).split(/\s+/).filter((d) => d !== '');
  if (delar.length === 0) return '';
  const stor = (x: string) => x.charAt(0).toLocaleUpperCase('sv') + x.slice(1);
  if (delar.length === 1) return stor([...delar[0]].slice(0, langd + 1).join(''));
  return `${[...delar[0]][0].toLocaleUpperCase('sv')}${stor([...delar[delar.length - 1]].slice(0, langd).join(''))}`;
}

/** Initialer för en lista elever, så korta som möjligt men olika: delar två elever initialer får de fler bokstäver ur efternamnet. */
export function unikaInitialer(namn: readonly string[]): string[] {
  const langd = namn.map(() => 1);
  for (let varv = 0; varv < 12; varv += 1) {
    const nu = namn.map((n, i) => initialer(n, langd[i]));
    const dubbla = nu.map((x, i) => nu.some((y, j) => j !== i && y === x && namn[j] !== namn[i]));
    if (!dubbla.some((d) => d)) return nu;
    dubbla.forEach((d, i) => { if (d) langd[i] += 1; });
  }
  return namn.map((n, i) => initialer(n, langd[i]));
}
const har = (t: string | undefined | null): t is string => typeof t === 'string' && t.trim() !== '';

function passFor(s: Struktur, h: KalenderHandelse, idag: string): MobilPass {
  const grund: MobilPass = {
    nyckel: `${h.datum}|${h.amneId ?? h.amnesNamn}|${h.start}|${h.grupp ?? ''}`, datum: h.datum, start: h.start, slut: h.slut,
    klassId: h.klassId, klassNamn: h.klassNamn, amneId: h.amneId ?? null, amnesNamn: h.amnesNamn,
    marke: h.grupp !== undefined ? `halvklass, grupp ${h.grupp}` : null, lektion: h.amneId === undefined ? 'Stödtid' : 'Ingen planering', typ: 'Lektion',
    tavelRubrik: `${amnesForkortning(h.amnesNamn)} ${h.start}–${h.slut}`, tavla: [], tavelText: [], genomgang: null, exempel: null, mal: [], begrepp: [], arbete: '', laxa: null, material: null, grupper: [], individer: [], startstod: [], studio: [], anpassningar: [], startuppgift: null, oplanerad: h.amneId !== undefined,
  };
  const amne = s.amnen.find((a) => a.id === h.amneId);
  if (amne === undefined) return grund;
  // Startstödet gäller ämnet, också när passet saknar planering
  const klasser = new Set(h.klassIds ?? [h.klassId]);
  const risk = new Set([...klasser].flatMap((k) => eleverIResultatgrupp(s, k, 'riskzon', amne.id)));
  const harPasset = (e: { startDatum?: string; slutDatum?: string; aktiv?: boolean; grupp?: string }) => elevIKlassen(e, h.datum) && (h.grupp === undefined || e.grupp === h.grupp);
  const ordnade = <T extends { namn: string }>(xs: T[]) => xs.sort((a, b) => a.namn.localeCompare(b.namn, 'sv', { numeric: true }));
  const stod = ordnade(s.elever.filter((e) => risk.has(e.id) && harPasset(e)).map((e) => ({ elevId: e.id, namn: e.namn })));
  // Initialerna är olika för alla elever som visas på passet — i startstödet och i grupperna (Del 284)
  const gruppElever = amnetsGrupper(s, amne.id).map((g) => ({ g, elever: ordnade(gruppensElever(s, g, amne.id).filter(harPasset).map((e) => ({ elevId: e.id, namn: e.namn }))) }));
  const iStudion = studioStodForPass(s, amne.id, h.datum, h.start, h.grupp);
  // Del 294 · Anpassningarna som gäller passets elever den dagen (i ämnet eller i alla ämnen), äldst först per elev
  const anpassade = ordnade(s.elever.filter((e) => klasser.has(e.klassId) && harPasset(e)).map((e) => ({
    elevId: e.id, namn: e.namn,
    texter: elevensAnpassningar(s, e.id, amne.id).filter((a) => anpassningGaller(a, h.datum)).reverse().map((a) => a.text),
  })).filter((e) => e.texter.length > 0));
  const visade = new Map([...stod, ...gruppElever.flatMap((x) => x.elever), ...iStudion.flatMap((x) => x.elever), ...anpassade].map((e) => [e.elevId, e.namn]));
  const korta = new Map(unikaInitialer([...visade.values()]).map((k, i) => [[...visade.keys()][i], k]));
  const medInitialer = (xs: Array<{ elevId: string; namn: string }>) => xs.map((e) => ({ ...e, initialer: korta.get(e.elevId) ?? initialer(e.namn) }));
  const startstod = medInitialer(stod);
  const studio = iStudion.map((x) => ({ fran: x.fran, till: x.till, anteckning: x.anteckning, elever: medInitialer(x.elever) }));
  const anpassningar = anpassade.map((e) => ({ elevId: e.elevId, namn: e.namn, initialer: korta.get(e.elevId) ?? initialer(e.namn), texter: e.texter }));
  const bok = s.bocker.find((b) => b.id === amne.bokId);
  const ap = amnesPlanFor(s, amne.id, idag, false);
  const plan = ap === null ? [] : h.grupp === 'B' ? ap.b : ap.a;
  const r = h.lektionsIndex === undefined ? undefined : plan[h.lektionsIndex];
  if (bok === undefined || r === undefined || h.oplanerad === true) return { ...grund, startstod, studio, anpassningar };
  // Planeringens rad avgör vad passet är; ett lektionskort som heter något annat hör inte till lektionen (Del 274)
  const kortet = hamtaLektionsplan(s, amne.id, h.lektionsIndex!);
  const lp = kortetPassarRaden(r.lektion, kortet?.avsnittText?.trim() ?? '') ? kortet : null;
  const namn = `${lektionsNamn(r.lektion, lp).replace(/^🧪\s*/u, '')}${r.lektion.del > 1 ? ` · del ${r.lektion.del}` : ''}`;
  /** Texten finns på riktigt — bokens tomma fält står som ett tankstreck. */
  const finns = (t: string | undefined | null): t is string => har(t) && t.trim() !== '—';
  const tider = (delar: Parameters<typeof tavelTidslinje>[3]) => tavelTidslinje(r.lektion, h.start, h.slut, delar).map((x) => `${x.start}–${x.slut} ${x.namn}`);
  const genomgang = finns(lp?.genomgang) ? lp.genomgang.trim() : finns(r.lektion.genomgang) ? r.lektion.genomgang.trim() : null;
  const mal = (finns(lp?.laraOss) ? lp.laraOss : finns(lp?.mal) ? lp.mal : finns(r.lektion.mal) ? r.lektion.mal : '')
    .split('\n').map((x) => x.replace(/^\s*[-•*–·]\s*/u, '').trim()).filter((x) => x !== '');
  const klassens = lektionensBam(s, amne.namn, h.datum, r.lektion.typ, lp?.bam, { bokId: bok.id, kapitel: r.kapitel, avsnitt: r.lektion.avsnitt });
  const nivaer = effektivaNivaer(r.lektion, lp);
  const etikett = (i: 1 | 2 | 3) => (i === 1 ? bok.nivaer.niva1 : i === 2 ? bok.nivaer.niva2 : bok.nivaer.niva3);
  const uppgift = (i: 1 | 2 | 3) => (i === 1 ? nivaer.niva1 : i === 2 ? nivaer.niva2 : nivaer.niva3);
  // Del 299 · Läxförhör, exit ticket, arbete utan nivåer och begrepp — samma regler som den pedagogiska planeringen
  const agare = s.klasser.find((k) => k.id === amne.klassId)?.namn ?? h.klassNamn;
  const forra = plan.slice(0, h.lektionsIndex).filter((x) => x.kapitel === r.kapitel).map((x) => delkapitelKod(x.lektion.avsnitt)).filter((x): x is string => x !== null).pop() ?? null;
  const innehall = tavelInnehall(bok, amne.namn, agare, r, lp, forra);
  const nivaArbete = ([1, 2, 3] as const).filter((i) => finns(uppgift(i))).map((i) => `${etikett(i)} ${uppgift(i).trim()}`).join(' · ');
  const arbete = nivaArbete !== '' ? nivaArbete : innehall.arbete ?? '';
  // I NO är bokens ”exempel” frågorna eleverna besvarar — står de under Arbete upprepas de inte under Genomgång
  const bokEx = finns(r.lektion.ex) ? r.lektion.ex.trim() : null;
  const exempel = finns(lp?.exempelRakna) ? lp.exempelRakna.trim() : bokEx !== null && !(nivaArbete === '' && (innehall.arbete ?? '').includes(bokEx)) ? bokEx : null;
  const filmTitlar = lektionensFilmTitlar(bok, r, lp);
  const radNyckel = r.nyckel ?? `i:${h.lektionsIndex!}`;
  const grupper: MobilGrupp[] = [];
  for (const { g, elever } of gruppElever) {
    const antal = elever.length;
    if (antal === 0) continue;
    const gl = hamtaGruppLektion(s, g.id, amne.id, radNyckel);
    const arb = gruppensArbete(gl?.arbete, nivaer, bok.nivaer, gruppensNiva(g));
    const gb = gruppensBam(s, g, amne, { datum: h.datum, nyckel: radNyckel, typ: r.lektion.typ }, klassens);
    grupper.push({
      namn: g.namn, antal, arbete: arb.arbete, extra: arb.extra, tider: gb.kalla !== 'klassen' || gb.film !== null ? gruppensTidslinje(r.lektion, h.start, h.slut, gb).map((x) => `${x.start}–${x.slut} ${x.namn}`) : null, elever: medInitialer(elever),
      niva: gruppensNiva(g), material: gl?.material ?? null, film: gb.film, egetPaLektionen: gl !== null, egetArbete: arb.egen,
    });
  }
  // Del 313 · Elever med egen plan på lektionen — bland dem som har passet
  const passElever = new Map(s.elever.filter((e) => klasser.has(e.klassId) && harPasset(e)).map((e) => [e.id, { elevId: e.id, namn: e.namn }]));
  const individer: MobilIndivid[] = medInitialer((s.elevLektioner ?? []).filter((x) => x.amneId === amne.id && x.nyckel === radNyckel && passElever.has(x.elevId)).map((x) => passElever.get(x.elevId)!)
    .sort((a, b) => a.namn.localeCompare(b.namn, 'sv', { numeric: true })))
    .map((e) => { const x = hamtaElevLektion(s, e.elevId, amne.id, radNyckel)!; return { ...e, arbete: x.arbete ?? null, material: x.material ?? null }; });
  // Del 287 · Vad delarna innehåller: lärarens egen text på delen går först, annars uppgifterna vid Arbete och genomgången vid Genomgång
  const tavelText = tavelTidslinje(r.lektion, h.start, h.slut, klassens.delar).map((x) => {
    if (har(x.text)) return x.text.trim();
    if (/arbete/i.test(x.namn)) return finns(lp?.vadGora) ? [lp.vadGora.trim(), arbete].filter((y) => y !== '').join(' · ') : arbete !== '' ? arbete : null;
    if (/genomgång/i.test(x.namn)) return genomgang === null && exempel === null ? null : [genomgang, exempel !== null ? `Exempel: ${exempel}` : null].filter((y) => y !== null).join(' · ');
    // Del 299 · Vilket läxförhör och vilken exit ticket: rummet och quizet — eller att lektionen inte har något
    if (/läxförhör/i.test(x.namn)) return /stöd/i.test(amne.namn) ? null : innehall.laxforhor !== null ? quizText(innehall.laxforhor) : 'Inget läxförhör på den här lektionen.';
    if (/exit/i.test(x.namn)) return /stöd/i.test(amne.namn) ? null : innehall.exit !== null ? quizText(innehall.exit) : 'Ingen exit ticket på den här lektionen.';
    if (/film/i.test(x.namn)) return filmTitlar.length > 0 ? `Film: ${filmTitlar.join(' · ')}` : null;
    return null;
  });
  // Del 317 · Startuppgiften: matematikens lektioner (och lektioner där läraren har valt en), med antal ex per version för eleverna som har passet
  const su = lektionensStartuppgift(s, amne.id, h.lektionsIndex!, idag, h.grupp);
  let startuppgift: MobilStartuppgift | null = null;
  if (su !== null && su.namn !== null && (su.vantas || su.kalla === 'larare') && !/stöd/i.test(amne.namn)) {
    const a = startuppgiftAntal(s, amne.id, h.datum, h.grupp);
    if (START_NIVAER.some((n) => a.antal[n] > 0)) {
      const namnPa = new Map(s.elever.map((e) => [e.id, e.namn]));
      const lista = (ids: string[]) => medInitialer(ids.map((id) => ({ elevId: id, namn: namnPa.get(id) ?? '' })));
      startuppgift = { namn: su.namn, bokId: su.bokId, kapitel: su.kapitel, lektion: su.lektion, antal: a.antal, text: a.text, elever: { gron: lista(a.elever.gron), rod: lista(a.elever.rod) } };
    }
  }
  return {
    ...grund, lektion: /stöd/i.test(amne.namn) ? 'Stödtid' : namn, typ: TYPNAMN[r.lektion.typ] ?? 'Lektion', tavla: tider(klassens.delar), tavelText, genomgang, exempel, mal, begrepp: innehall.begrepp, arbete,
    laxa: har(lp?.laxa) ? lp.laxa.trim() : null, material: har(lp?.material) ? lp.material.trim() : null, grupper, individer, startstod, studio, anpassningar, startuppgift, antalElever: passElever.size, oplanerad: false,
  };
}

/**
 * Lärarens pass en dag, i tidsordning. Ett helklasspass i ett halvklassämne står en gång per grupp i kalendern —
 * har grupperna samma pass och samma lektion blir det ett pass här.
 */
export function mobilDag(s: Struktur, skolarId: string, datum: string, idag: string = datum): MobilPass[] {
  const handelser = kalenderHandelser(s, skolarId, idag).filter((h) => h.datum === datum);
  const pass = handelser.map((h) => ({ h, p: passFor(s, h, idag) }));
  const ut: MobilPass[] = [];
  for (const { h, p } of pass) {
    const tvilling = h.grupp === undefined ? undefined : pass.find((x) => x.h !== h && x.h.grupp !== undefined && x.h.grupp !== h.grupp
      && x.h.start === h.start && x.h.slut === h.slut && h.amneId !== undefined && x.h.amneId === h.amneId && x.p.lektion === p.lektion && x.p.typ === p.typ);
    if (tvilling === undefined) { ut.push(p); continue; }
    if (h.grupp !== 'A') continue;
    // Helklass: en rad, med båda gruppernas elever
    const { grupp: _g, ...hel } = h; void _g;
    ut.push(passFor(s, hel, idag));
  }
  return ut.sort((a, b) => a.start.localeCompare(b.start) || a.klassNamn.localeCompare(b.klassNamn, 'sv', { numeric: true }) || a.amnesNamn.localeCompare(b.amnesNamn, 'sv'));
}

/**
 * Del 305 · Förnamnen för en lista elever — bara förnamnet när det är unikt, annars förnamnet och så många bokstäver
 * ur efternamnet som behövs för att skilja eleverna åt ('Anna B', 'Anna Be').
 */
export function unikaFornamn(namn: readonly string[]): string[] {
  const delar = namn.map((n) => { const t = n.trim(); const k = t.indexOf(','); const ord = (k >= 0 ? `${t.slice(k + 1)} ${t.slice(0, k)}` : t).split(/\s+/).filter((x) => x !== ''); return { for: ord[0] ?? t, efter: ord.length > 1 ? ord[ord.length - 1] : '' }; });
  const langd = namn.map(() => 0);
  const text = (i: number) => (langd[i] === 0 || delar[i].efter === '' ? delar[i].for : `${delar[i].for} ${[...delar[i].efter].slice(0, langd[i]).join('')}`);
  for (let varv = 0; varv < 12; varv += 1) {
    const nu = namn.map((_, i) => text(i));
    const dubbla = nu.map((x, i) => nu.some((y, j) => j !== i && y === x && namn[j] !== namn[i]));
    if (!dubbla.some((d) => d)) return nu;
    dubbla.forEach((d, i) => { if (d) langd[i] += 1; });
  }
  return namn.map((_, i) => text(i));
}

/** Del 300 · Elevens förnamn: efter kommat i 'Efternamn, Förnamn', annars första ordet. */
export function fornamn(namn: string): string {
  const t = namn.trim();
  const komma = t.indexOf(',');
  return (komma >= 0 ? t.slice(komma + 1) : t).trim().split(/\s+/)[0] ?? t;
}

/**
 * Del 300 · En elev under Support på lektionen. Under lektionstid står eleverna som behöver stöd under en
 * gemensam rubrik så att det inte syns vad det handlar om: `risk` = Riskzon i ämnet (blå stjärna), `egen` =
 * egen planering (grön stjärna) med gruppen och vad eleven gör på lektionen, `stod` = anpassningarnas texter.
 */
export interface MobilSupportElev {
  elevId: string;
  namn: string;
  fornamn: string;
  initialer: string;
  risk: boolean;
  egen: { grupp: string; arbete: string; extra: string | null } | null;
  stod: string[];
}

/** Del 300 · Passets elever under Support: startstödet (Riskzon), anpassningarna och de med egen planering — en rad per elev. */
export function mobilSupport(pass: MobilPass): MobilSupportElev[] {
  const ut = new Map<string, MobilSupportElev>();
  const rad = (e: { elevId: string; namn: string; initialer: string }): MobilSupportElev => {
    const f = ut.get(e.elevId) ?? { elevId: e.elevId, namn: e.namn, fornamn: fornamn(e.namn), initialer: e.initialer, risk: false, egen: null, stod: [] };
    ut.set(e.elevId, f);
    return f;
  };
  for (const e of pass.startstod) rad(e).risk = true;
  for (const e of pass.anpassningar) rad(e).stod.push(...e.texter);
  for (const g of pass.grupper) for (const e of g.elever) { const f = rad(e); if (f.egen === null) f.egen = { grupp: g.namn, arbete: g.arbete, extra: g.extra }; }
  return [...ut.values()].sort((a, b) => a.namn.localeCompare(b.namn, 'sv', { numeric: true }));
}

/** Del 300 · Lektionstid: från en kvart före passet (eller larmets minuter, om fler) till passets slut, samma dag. */
export const MOBIL_LEKTIONSTID_FORE = 15;
export function arLektionstid(pass: Pick<MobilPass, 'datum' | 'start' | 'slut'>, datum: string, tid: string, minFore: number = MOBIL_LEKTIONSTID_FORE): boolean {
  return pass.datum === datum && tid >= minuterFore(pass.start, Math.max(MOBIL_LEKTIONSTID_FORE, minFore)) && tid < pass.slut;
}

/**
 * Del 300 · Lektionen före eller efter ett pass, för att bläddra i larmvyn: samma dag i tidsordning, och vid dagens
 * början eller slut närmaste dag med pass. null när det inte finns någon.
 */
export function mobilGrannpass(s: Struktur, skolarId: string, pass: Pick<MobilPass, 'nyckel' | 'datum'>, riktning: 1 | -1, idag: string): MobilPass | null {
  const dagens = mobilDag(s, skolarId, pass.datum, idag);
  const i = dagens.findIndex((p) => p.nyckel === pass.nyckel);
  const granne = i === -1 ? undefined : dagens[i + riktning];
  if (granne !== undefined) return granne;
  const dagar = mobilDagar(s, skolarId, idag);
  const dag = riktning === 1 ? dagar.find((d) => d > pass.datum) : [...dagar].reverse().find((d) => d < pass.datum);
  if (dag === undefined) return null;
  const pa = mobilDag(s, skolarId, dag, idag);
  return (riktning === 1 ? pa[0] : pa[pa.length - 1]) ?? null;
}

/** Del 302 · Måndagen i datumets vecka (ÅÅÅÅ-MM-DD), och datumet `dagar` dagar senare. */
export function veckansMandag(datum: string): string {
  const d = new Date(`${datum}T12:00:00Z`);
  const steg = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - steg * 86_400_000).toISOString().slice(0, 10);
}
export function plusDagar(datum: string, dagar: number): string {
  return new Date(Date.parse(`${datum}T12:00:00Z`) + dagar * 86_400_000).toISOString().slice(0, 10);
}

/** Del 302 · En veckas pass dag för dag, måndag till fredag från måndagen `mandag` (lektionspass finns bara mån–fre). */
export function mobilVecka(s: Struktur, skolarId: string, mandag: string, idag: string): Array<{ datum: string; pass: MobilPass[] }> {
  return [0, 1, 2, 3, 4].map((i) => { const datum = plusDagar(mandag, i); return { datum, pass: mobilDag(s, skolarId, datum, idag) }; });
}

/** Del 284 · Dagarna som har pass, i ordning — för att bläddra till en annan dag i mobilvyn. */
export function mobilDagar(s: Struktur, skolarId: string, idag: string): string[] {
  return [...new Set(kalenderHandelser(s, skolarId, idag).map((h) => h.datum))].sort();
}

// ── Larm ─────────────────────────────────────────────────────────────────────────────────────────────────

export interface MobilLarm {
  /** 'passets nyckel|start' eller '…|slut'. */
  nyckel: string;
  passNyckel: string;
  typ: 'start' | 'slut';
  /** Klockslaget då larmet går, 'HH:MM'. */
  tid: string;
}

const tillMinuter = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const tillTid = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** Klockslaget ett antal minuter före (aldrig före midnatt). */
export function minuterFore(tid: string, minuter: number): string {
  return tillTid(Math.max(0, tillMinuter(tid) - minuter));
}

/** Dagens larm i tidsordning: före start och före slut på varje pass, enligt inställningarna. */
export function mobilLarm(pass: readonly MobilPass[], inst: MobilInstallningar): MobilLarm[] {
  const ut: MobilLarm[] = [];
  for (const p of pass) {
    if (inst.start) ut.push({ nyckel: `${p.nyckel}|start`, passNyckel: p.nyckel, typ: 'start', tid: minuterFore(p.start, inst.minStart) });
    if (inst.slut) ut.push({ nyckel: `${p.nyckel}|slut`, passNyckel: p.nyckel, typ: 'slut', tid: minuterFore(p.slut, inst.minSlut) });
  }
  return ut.sort((a, b) => a.tid.localeCompare(b.tid) || a.typ.localeCompare(b.typ) || a.nyckel.localeCompare(b.nyckel));
}

/** Del 290 · Ett kommande larm med datum, rubrik och text — det Android-appen ställer som ett riktigt alarm i telefonen. */
export interface MobilLarmPost {
  nyckel: string;
  /** Del 317 · 'utskrift' = morgonens påminnelse om dagens utskrifter. */
  typ: 'start' | 'slut' | 'utskrift';
  datum: string;
  /** Klockslaget då larmet går, 'HH:MM'. */
  tid: string;
  /** '8B Matematik börjar 10:50' — visas på låsskärmen, och bär därför aldrig elevnamn. */
  rubrik: string;
  /** Lektionens namn. */
  text: string;
}

/** Så många dagar framåt larmen ställs i telefonen. */
export const MOBIL_LARM_DAGAR = 7;

/** Del 290 · Larmen från och med i dag och `dagar` dagar framåt, i tidsordning. */
export function mobilLarmSchema(s: Struktur, skolarId: string, idag: string, inst: MobilInstallningar, dagar: number = MOBIL_LARM_DAGAR): MobilLarmPost[] {
  const ut: MobilLarmPost[] = [];
  const start = Date.UTC(Number(idag.slice(0, 4)), Number(idag.slice(5, 7)) - 1, Number(idag.slice(8, 10)));
  for (let i = 0; i <= dagar; i++) {
    const datum = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
    const pass = mobilDag(s, skolarId, datum, idag);
    // Del 317 · Morgonens påminnelse om utskrifterna — först på dagen, före lektionslarmen
    const utskrift = inst.utskrift ? utskriftLarm(pass, datum, inst.utskriftTid) : null;
    if (utskrift !== null) ut.push(utskrift);
    for (const l of mobilLarm(pass, inst)) {
      const p = pass.find((x) => x.nyckel === l.passNyckel);
      if (p === undefined) continue;
      ut.push({
        nyckel: l.nyckel, typ: l.typ, datum, tid: l.tid,
        rubrik: l.typ === 'start' ? `${p.klassNamn} ${p.amnesNamn} börjar ${p.start}` : `${p.klassNamn} ${p.amnesNamn} slutar ${p.slut}`,
        text: p.lektion,
      });
    }
  }
  // Del 317 · i tidsordning (påminnelsen om utskrifter kan ha ett annat klockslag än morgonen)
  return ut.sort((a, b) => a.datum.localeCompare(b.datum) || a.tid.localeCompare(b.tid));
}

/** Del 317 · Nyckeln på en dags utskriftspåminnelse. */
export const utskriftLarmNyckel = (datum: string): string => `${datum}|utskrift`;
/** Del 317 · Påminnelsen går senast så här många minuter före dagens första lektion med utskrifter. */
export const UTSKRIFT_FORE_MIN = 30;

/**
 * Del 317 · Dagens påminnelse om utskrifter: en rad per lektion med startuppgift och antal ex per version, och
 * grupper som har material att förbereda (gruppens namn, aldrig materialets text eller elevernas namn — påminnelsen
 * syns på låsskärmen). Klockslaget är inställningens, men senast `UTSKRIFT_FORE_MIN` minuter före första lektionen.
 * null när dagen inte har något att skriva ut.
 */
export function utskriftLarm(pass: readonly MobilPass[], datum: string, tid: string): MobilLarmPost | null {
  const rader: string[] = [];
  let forsta: string | null = null;
  for (const p of pass) {
    // Lektionskortets material (Del 314) gäller klassen; gruppernas material står med gruppens namn
    const material = [...(p.material !== null ? ['klassen'] : []), ...p.grupper.filter((g) => g.material !== null).map((g) => g.namn)];
    if (p.startuppgift === null && material.length === 0) continue;
    forsta ??= p.start;
    const delar = [
      p.startuppgift !== null ? `${p.startuppgift.namn} (${p.startuppgift.text})` : null,
      material.length > 0 ? `material till ${material.join(', ')}` : null,
    ].filter((x): x is string => x !== null);
    rader.push(`${p.start} ${p.klassNamn} ${amnesForkortning(p.amnesNamn)} · ${delar.join(' · ')}`);
  }
  if (forsta === null) return null;
  const senast = minuterFore(forsta, UTSKRIFT_FORE_MIN);
  const antal = pass.filter((p) => p.startuppgift !== null).length;
  return {
    nyckel: utskriftLarmNyckel(datum), typ: 'utskrift', datum, tid: tid < senast ? tid : senast,
    rubrik: antal > 0 ? `Skriv ut ${antal === 1 ? 'startuppgiften' : `${antal} startuppgifter`} före lektionerna` : 'Förbered material före lektionerna',
    text: rader.join('\n'),
  };
}

/**
 * Larmet som ska gå nu: det senaste vars klockslag har passerats de senaste `fonster` minuterna och som inte redan
 * har visats. Ett larm som missades med mer än så (appen var stängd) går inte i efterhand.
 */
export function larmAttVisa(larm: readonly MobilLarm[], nu: string, visade: readonly string[], fonster = 3): MobilLarm | null {
  const n = tillMinuter(nu);
  const aktuella = larm.filter((l) => !visade.includes(l.nyckel) && tillMinuter(l.tid) <= n && n < tillMinuter(l.tid) + fonster);
  return aktuella.length === 0 ? null : aktuella[aktuella.length - 1];
}

/** Passet som pågår eller kommer härnäst (det första som inte har slutat), eller null när dagen är slut. */
export function mobilNastaPass(pass: readonly MobilPass[], nu: string): MobilPass | null {
  return pass.find((p) => p.slut > nu) ?? null;
}

// ── Resultat ─────────────────────────────────────────────────────────────────────────────────────────────

/** Testtyperna som har en trendkurva i mobilvyn. */
export type MobilTrendTyp = 'socrative-laxforhor' | 'socrative-exit';

/** Del 286 · Klassens snitt på de senaste testen av en typ — underlaget till trendkurvan i mobilvyn. */
export interface MobilTrend {
  kalla: MobilTrendTyp;
  /** Gränsen för godkänt i procent (läxförhör 90, exit ticket 70). */
  krav: number;
  /** Ett värde per test, äldst först: klassens snitt i procent och antalet elever som har ett resultat. */
  punkter: Array<{ prov: string; datum: string; snitt: number; antal: number }>;
  /**
   * Del 310 · Varje elevs resultat i procent på samma test (null = inget resultat) — klassens individuella linjer.
   * Utan namn: klassens kurva bär inga namn (Del 286), och linjerna ritas i en och samma färg.
   */
  elever?: Array<{ elevId: string; varden: Array<number | null> }>;
}

/** Så många test trendkurvan visar som mest. */
export const MOBIL_TREND_ANTAL = 8;

// ── Del 289 · Grupperna i gestmenyn ──────────────────────────────────────────────────────────────────────

/**
 * De fyra grupperna i gestmenyn: svep upp, ner, fram (höger) och bakåt (vänster).
 * Del 291 · Tre av dem är Trendklusters grupper för ämnet — samma elever som under Trendkluster, i startstödet och i
 * riskzonslarmet: `uppgang` = Stigande, `riskzon` = Riskzon, `stabil` = Stabil och Ojämn utveckling (alla som ligger
 * på eller över målet utan att stiga). `nedat` är ingen Trendkluster-grupp: där står eleverna vars kurva sjunker,
 * vilken grupp de än hör till — en elev kan alltså stå både där och i en av de andra.
 */
export type MobilTrendGrupp = 'uppgang' | 'nedat' | 'stabil' | 'riskzon';
export const MOBIL_TRENDGRUPPER: MobilTrendGrupp[] = ['uppgang', 'nedat', 'stabil', 'riskzon'];
export const MOBIL_TRENDGRUPP_NAMN: Record<MobilTrendGrupp, string> = { uppgang: 'Stigande', nedat: 'Trendar nedåt', stabil: 'Över målet', riskzon: 'Riskzon' };
/** Så många test varje kurva i gruppvyn har som mest. */
export const MOBIL_GRUPPTREND_PUNKTER = 5;
/** Så många procentenheter resultaten ska ha ändrats för att räknas som uppgång eller nedgång. */
export const MOBIL_TREND_STEG = 5;

export interface MobilGruppTrend {
  kalla: MobilTrendTyp;
  krav: number;
  /** De senaste testen av typen (högst `MOBIL_GRUPPTREND_PUNKTER`), äldst först. */
  test: Array<{ prov: string; datum: string }>;
  /** Per grupp: eleverna med sina resultat i procent per test (null = inget resultat), och gruppens snitt per test. */
  grupper: Record<MobilTrendGrupp, { elever: Array<{ elevId: string; namn: string; varden: Array<number | null> }>; snitt: Array<number | null> }>;
}

/** Vart resultaten är på väg: första halvans snitt mot andra halvans (två resultat: det första mot det andra). */
export function trendRiktning(varden: readonly number[], steg: number = MOBIL_TREND_STEG): 'upp' | 'ned' | 'jamn' {
  if (varden.length < 2) return 'jamn';
  const mitt = Math.floor(varden.length / 2);
  const medel = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const skillnad = medel(varden.slice(mitt)) - medel(varden.slice(0, mitt));
  return skillnad > steg ? 'upp' : skillnad < -steg ? 'ned' : 'jamn';
}

/** Vilken av gestmenyns grupper en Trendkluster-grupp visas i. */
export const MOBIL_GRUPP_FOR_KLUSTER: Record<Kluster, Exclude<MobilTrendGrupp, 'nedat'>> = { utmarkt: 'stabil', stigande: 'uppgang', riskzon: 'riskzon', stabil: 'stabil', ojamn: 'stabil' };

/**
 * Del 289/291 · Klassens elever i gestmenyns grupper, med varje elevs kurva över de senaste testen av typen (högst
 * fem punkter) och gruppens snitt. Grupperna är Trendklusters (se `MobilTrendGrupp`); kurvorna visar den valda
 * testtypen. En elev utan resultat av testtypen har ingen kurva och står inte med. Beskriver resultaten — drar inga slutsatser.
 */
export function mobilGruppTrend(s: Struktur, klassId: string, amneId: string, kalla: MobilTrendTyp, punkter: number = MOBIL_GRUPPTREND_PUNKTER, kapitel: number | null = null): MobilGruppTrend {
  const krav = kravFor(kalla) ?? 0;
  const test = mobilTrend(s, klassId, amneId, kalla, punkter, kapitel).punkter.map((p) => ({ prov: p.prov, datum: p.datum }));
  const plats = new Map(test.map((t, i) => [`${t.prov}|${t.datum}`, i]));
  const tom = () => ({ elever: [] as MobilGruppTrend['grupper'][MobilTrendGrupp]['elever'], snitt: [] as Array<number | null> });
  const grupper: MobilGruppTrend['grupper'] = { uppgang: tom(), nedat: tom(), stabil: tom(), riskzon: tom() };
  const kluster = new Map<string, Kluster>();
  for (const g of trendKluster(s, { klassId, amneId, ...(kapitel !== null ? { kapitel } : {}) })) for (const e of g.elever) kluster.set(e.id, g.kluster);
  const elever = s.elever.filter((e) => kluster.has(e.id)).sort((a, b) => a.namn.localeCompare(b.namn, 'sv', { numeric: true }));
  for (const e of elever) {
    const summor = test.map(() => ({ summa: 0, antal: 0 }));
    for (const r of s.resultat ?? []) {
      if (r.elevId !== e.id || r.amneId !== amneId || !(r.maxPoang > 0) || (r.inkluderadSom ?? r.kalla) !== kalla) continue;
      const i = plats.get(`${r.prov}|${r.datum}`);
      if (i !== undefined) { summor[i].summa += (r.poang / r.maxPoang) * 100; summor[i].antal += 1; }
    }
    const varden = summor.map((x) => (x.antal === 0 ? null : Math.round(x.summa / x.antal)));
    const finns = varden.filter((v): v is number => v !== null);
    if (finns.length === 0) continue;
    const post = { elevId: e.id, namn: e.namn, varden };
    grupper[MOBIL_GRUPP_FOR_KLUSTER[kluster.get(e.id)!]].elever.push(post);
    if (trendRiktning(finns) === 'ned') grupper.nedat.elever.push(post);
  }
  for (const g of MOBIL_TRENDGRUPPER) {
    grupper[g].snitt = test.map((_, i) => {
      const v = grupper[g].elever.map((e) => e.varden[i]).filter((x): x is number => x !== null);
      return v.length === 0 ? null : Math.round(v.reduce((a, b) => a + b, 0) / v.length);
    });
  }
  return { kalla, krav, test, grupper };
}

export interface MobilResultat {
  laxforhor: { snitt: number | null; antal: number };
  exit: { snitt: number | null; antal: number };
  /**
   * Resultatgrupperna (Trendkluster) med eleverna och deras tre senaste resultat i procent, äldst först.
   * Del 312 · `varden`: elevens resultat i procent per test (`MobilKlusterTest.nyckel`) — läxförhör och exit tickets.
   */
  kluster: Array<{ kluster: Kluster; namn: string; elever: Array<{ elevId: string; namn: string; senaste: number[]; varden: Record<string, number> }> }>;
  /** Del 312 · Testen som Trendklusters lista visar: klassens tre senaste läxförhör, exit tickets eller båda, äldst först. */
  klusterTest: Record<KlusterTestVal, MobilKlusterTest[]>;
  /** De senaste testen med klassens snitt i procent, nyast först. */
  senaste: Array<{ prov: string; kalla: ResultatKalla; datum: string; snitt: number; antal: number }>;
  /** Del 305 · De senaste läxförhören respektive exit ticketsen (högst fem var), nyast först — till rullreglaget. */
  senastePerTyp: { laxforhor: MobilResultat['senaste']; exit: MobilResultat['senaste'] };
  /** Del 286 · Klassens snitt test för test, till trendkurvorna. */
  trend: { laxforhor: MobilTrend; exit: MobilTrend };
  /** Del 289 · Eleverna i gestmenyns fyra grupper, per testtyp. */
  trendGrupper: { laxforhor: MobilGruppTrend; exit: MobilGruppTrend };
}

/**
 * Del 286 · Klassens snitt på de senaste läxförhören eller exit ticketsen i ett ämne, äldst först.
 * Ett test = samma typ, namn och datum. Beskriver resultaten — drar inga slutsatser.
 */
export function mobilTrend(s: Struktur, klassId: string, amneId: string, kalla: MobilTrendTyp, antal: number = MOBIL_TREND_ANTAL, kapitel: number | null = null): MobilTrend {
  const iKlassen = new Set(s.elever.filter((e) => e.klassId === klassId).map((e) => e.id));
  const iKapitlet = kapitelMatcharFor(s, amneId, kapitel ?? undefined);   // Del 310 · det planerade kapitlet
  const test = new Map<string, { prov: string; datum: string; tid: string; varden: number[]; perElev: Map<string, number[]> }>();
  for (const r of s.resultat ?? []) {
    if (!iKlassen.has(r.elevId) || r.amneId !== amneId || !(r.maxPoang > 0) || (r.inkluderadSom ?? r.kalla) !== kalla) continue;
    if (!iKapitlet(r.prov, r.rum)) continue;
    const k = `${r.prov}|${r.datum}`;
    const t = test.get(k) ?? { prov: r.prov, datum: r.datum, tid: r.tid ?? '', varden: [] as number[], perElev: new Map<string, number[]>() };
    if ((r.tid ?? '') !== '' && (t.tid === '' || (r.tid ?? '') < t.tid)) t.tid = r.tid ?? '';
    const procent = (r.poang / r.maxPoang) * 100;
    t.varden.push(procent); t.perElev.set(r.elevId, [...(t.perElev.get(r.elevId) ?? []), procent]); test.set(k, t);
  }
  const ordnade = [...test.values()].sort((a, b) => a.datum.localeCompare(b.datum) || a.tid.localeCompare(b.tid) || a.prov.localeCompare(b.prov, 'sv', { numeric: true }));
  const valda = ordnade.slice(-Math.max(1, Math.round(antal)));
  // Del 310 · Varje elevs kurva över samma test — klassens individuella linjer
  const medel = (xs: number[]) => Math.round(xs.reduce((x, y) => x + y, 0) / xs.length);
  const elever = [...iKlassen].filter((id) => valda.some((t) => t.perElev.has(id))).sort()
    .map((id) => ({ elevId: id, varden: valda.map((t) => { const v = t.perElev.get(id); return v === undefined ? null : medel(v); }) }));
  return {
    kalla, krav: kravFor(kalla) ?? 0,
    punkter: valda.map((t) => ({ prov: t.prov, datum: t.datum, snitt: medel(t.varden), antal: t.varden.length })),
    elever,
  };
}

/** Del 312 · Vilka test Trendklusters lista visar. */
export type KlusterTestVal = 'laxforhor' | 'exit' | 'bada';
/** Del 312 · Ett test i Trendklusters lista. `nyckel` = typ, namn och datum. */
export interface MobilKlusterTest { nyckel: string; prov: string; kalla: ResultatKalla; datum: string }
/** Del 312 · Så många test listan visar. */
export const KLUSTER_TEST_ANTAL = 3;

/** Del 298 · Ordningen som i bollarna i mobilen: grön, blå, brunorange, röd, och guldbollen (Utmärkt, Del 310) sist. */
const KLUSTERORDNING: Kluster[] = ['stigande', 'stabil', 'ojamn', 'riskzon', 'utmarkt'];

/** Resultaten för en klass i ett ämne, i den form mobilvyn visar dem. Beskriver resultaten — drar inga slutsatser. */
export function mobilResultat(s: Struktur, klassId: string, amneId: string, kapitel: number | null = null): MobilResultat {
  const iKlassen = new Set(s.elever.filter((e) => e.klassId === klassId).map((e) => e.id));
  // Del 295 · med `kapitel`: bara prov vars delkapitelkoder hör till kapitlet (samma regel som SuperTeach på datorn)
  const iKapitlet = kapitelMatcharFor(s, amneId, kapitel ?? undefined);   // Del 310 · det planerade kapitlet
  const rader = (s.resultat ?? []).filter((r) => iKlassen.has(r.elevId) && r.amneId === amneId && r.maxPoang > 0 && iKapitlet(r.prov, r.rum));
  const procent = (r: { poang: number; maxPoang: number }) => (r.poang / r.maxPoang) * 100;
  const typ = (r: (typeof rader)[number]): ResultatKalla => r.inkluderadSom ?? r.kalla;
  const snitt = (xs: number[]) => (xs.length === 0 ? null : Math.round(xs.reduce((a, b) => a + b, 0) / xs.length));
  const per = (k: ResultatKalla) => {
    const urval = rader.filter((r) => typ(r) === k);
    return { snitt: snitt(urval.map(procent)), antal: new Set(urval.map((r) => `${r.prov}|${r.datum}`)).size };
  };
  const nyckel = (r: (typeof rader)[number]) => `${typ(r)}|${r.prov}|${r.datum}`;
  const test = new Map<string, { nyckel: string; prov: string; kalla: ResultatKalla; datum: string; tid: string; varden: number[] }>();
  for (const r of rader) {
    const k = nyckel(r);
    const t = test.get(k) ?? { nyckel: k, prov: r.prov, kalla: typ(r), datum: r.datum, tid: r.tid ?? '', varden: [] };
    if ((r.tid ?? '') !== '' && (t.tid === '' || (r.tid ?? '') < t.tid)) t.tid = r.tid ?? '';
    t.varden.push(procent(r)); test.set(k, t);
  }
  // Del 312 · Klassens tre senaste läxförhör, exit tickets eller båda — kolumnerna i Trendklusters lista. Samma dag och
  // utan klockslag kommer läxförhöret (lektionens början) före exit ticketen (lektionens slut)
  const typOrdning = (k: ResultatKalla) => (k === 'socrative-laxforhor' ? 0 : 1);
  const iTidsordning = [...test.values()].filter((t) => t.kalla === 'socrative-laxforhor' || t.kalla === 'socrative-exit')
    .sort((a, b) => a.datum.localeCompare(b.datum) || a.tid.localeCompare(b.tid) || typOrdning(a.kalla) - typOrdning(b.kalla) || a.prov.localeCompare(b.prov, 'sv', { numeric: true }));
  const sista = (f: (t: (typeof iTidsordning)[number]) => boolean): MobilKlusterTest[] =>
    iTidsordning.filter(f).slice(-KLUSTER_TEST_ANTAL).map((t) => ({ nyckel: t.nyckel, prov: t.prov, kalla: t.kalla, datum: t.datum }));
  const grupper = trendKluster(s, { klassId, amneId, ...(kapitel !== null ? { kapitel } : {}) });
  const allaTest = [...test.values()].sort((a, b) => b.datum.localeCompare(a.datum) || a.prov.localeCompare(b.prov, 'sv'))
    .map((t) => ({ prov: t.prov, kalla: t.kalla, datum: t.datum, snitt: Math.round(t.varden.reduce((a, b) => a + b, 0) / t.varden.length), antal: t.varden.length }));
  return {
    laxforhor: per('socrative-laxforhor'), exit: per('socrative-exit'),
    kluster: KLUSTERORDNING.map((k) => ({
      kluster: k, namn: KLUSTER_NAMN[k],
      elever: (grupper.find((g) => g.kluster === k)?.elever ?? []).map((e) => ({
        elevId: e.id, namn: e.namn,
        senaste: rader.filter((r) => r.elevId === e.id).sort((a, b) => a.datum.localeCompare(b.datum) || (a.tid ?? '').localeCompare(b.tid ?? '')).slice(-3).map((r) => Math.round(procent(r))),
        varden: Object.fromEntries(rader.filter((r) => r.elevId === e.id && (typ(r) === 'socrative-laxforhor' || typ(r) === 'socrative-exit')).map((r) => [nyckel(r), Math.round(procent(r))])),
      })).sort((a, b) => a.namn.localeCompare(b.namn, 'sv', { numeric: true })),
    })),
    klusterTest: {
      laxforhor: sista((t) => t.kalla === 'socrative-laxforhor'),
      exit: sista((t) => t.kalla === 'socrative-exit'),
      bada: sista(() => true),
    },
    senaste: allaTest.slice(0, 5),
    senastePerTyp: { laxforhor: allaTest.filter((t) => t.kalla === 'socrative-laxforhor').slice(0, 5), exit: allaTest.filter((t) => t.kalla === 'socrative-exit').slice(0, 5) },
    trend: { laxforhor: mobilTrend(s, klassId, amneId, 'socrative-laxforhor', MOBIL_TREND_ANTAL, kapitel), exit: mobilTrend(s, klassId, amneId, 'socrative-exit', MOBIL_TREND_ANTAL, kapitel) },
    trendGrupper: { laxforhor: mobilGruppTrend(s, klassId, amneId, 'socrative-laxforhor', MOBIL_GRUPPTREND_PUNKTER, kapitel), exit: mobilGruppTrend(s, klassId, amneId, 'socrative-exit', MOBIL_GRUPPTREND_PUNKTER, kapitel) },
  };
}
