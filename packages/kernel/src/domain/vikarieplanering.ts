/**
 * Del 272 · Vikarieplanering. En instruktion till vikarien för en dag (eller några dagar): alla lärarens pass i
 * tidsordning — klass, ämne och vad eleverna ska göra. Texten föreslås ur planeringen (delkapitel, uppgifter,
 * sidor, filmer, Socrative-rum) och läraren kan skriva om varje pass; den egna texten sparas per dag och pass.
 *
 * Texten är vanliga rader. En rad som börjar med en kort etikett och kolon ('Eleverna ska: …', 'Film: …') får
 * etiketten i fetstil i Word, och länkar skrivs som [Titel](https://…).  (Ring 1, I2: ren logik.)
 */
import { NO_TK_AMNEN, begreppsRum, delkapitelUrAvsnitt } from './amnen.js';
import { bamGruppFor, vikarieBam } from './bammall.js';
import { binogiFilmerFor } from './binogifilmer.js';
import { delkapitelKod } from './bok.js';
import { kalenderHandelser, type KalenderHandelse } from './kalender.js';
import { begreppForLektion, effektivaNivaer, tavelTidslinje } from './lektionskort.js';
import { amnesPlanFor, hamtaLektionsplan, kortetPassarRaden, lektionsNamn } from './struktur.js';
import { arMatematik } from './provlappmatematik.js';
import type { Bok, LektionsPlan, PlaneradLektion, Struktur } from './typer.js';

export const VIKARIE_INTRO = 'Nedan följer en instruktion för vikarie.';
/** Del 277 · Rubriken för filmsteget i ett pass. */
export const VIKARIE_VISA_FILM = 'Visa film';
/** Redovisningskravet i matematik — geometri har bilder med beteckningar. */
export const VIKARIE_REDOVISNING = { geometri: 'Utförliga redovisningar som innehåller bilder med beteckningar, samband och lösningar.', annars: 'Utförliga redovisningar där sambandet, beräkningarna och svaret syns.' };

const DAGAR = ['Söndag', 'Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lördag'];
const har = (x: string | undefined | null): x is string => x !== undefined && x !== null && x.trim() !== '' && x.trim() !== '—';
const utanSPrefix = (x: string) => x.trim().replace(/^s\.\s*/i, '');
const sidor = (x: string | undefined | null) => (har(x) ? `s. ${utanSPrefix(x)}` : null);

export interface VikariePass {
  /** Nyckeln den egna texten sparas under: 'datum|ämne|start|grupp'. */
  nyckel: string;
  start: string;
  slut: string;
  klassNamn: string;
  amnesNamn: string;
  /** 'Laboration/halvklass, grupp A', 'halvklass, grupp B', 'Prov', 'Diagnos' — eller null. */
  marke: string | null;
  /** Kort namn på lektionen till dagens översikt: '3.2 Cirkelns area'. */
  lektion: string;
  /** Förslaget ur planeringen. */
  forslag: string;
  /** Texten som gäller: lärarens egen om den finns, annars förslaget. */
  text: string;
  /** Sant när läraren har skrivit om texten. */
  egen: boolean;
  /** Något läraren bör tänka på för just det här passet (visas i appen, inte i dokumentet), eller null. */
  tips: string | null;
  /** Del 274 · Passets tider enligt ämnets vikariemall: '08:25–08:35 Närvaro och instruktion' … Tom när ingen vikariemall är vald. */
  tider: string[];
  /** Del 274 · Namnet på BAM-mallen som ger tiderna, eller null. */
  bamMall: string | null;
  /** Del 276 · Lärarens val av BAM för just det här passet: en malls id, 'ingen', eller null = ämnets vikariemall. */
  bamVal: string | null;
  /** Del 276 · Ämnets vikariemall (namnet) — det passet följer utan eget val; null när ingen är vald. */
  bamStandard: string | null;
  /** Del 276 · BAM:en har ett avsnitt för film. */
  harFilmDel: boolean;
  /** Del 276 · Filmerna i planeringen för området: lektionens egna först, sedan kapitlets övriga. */
  filmer: VikarieFilm[];
}

export interface VikarieDag {
  datum: string;
  /** 'Torsdag 3/12' */
  rubrik: string;
  pass: VikariePass[];
  /** Lärarens OBS-text för dagen ('' = ingen). */
  obs: string;
}

export interface VikariePlan {
  fran: string;
  till: string;
  intro: string;
  /** Lärarens namn om det finns i strukturen. */
  larare: string | null;
  dagar: VikarieDag[];
}

/** 'Torsdag 3/12' */
export function vikarieDagRubrik(datum: string): string {
  return `${DAGAR[new Date(`${datum}T00:00:00Z`).getUTCDay()]} ${Number(datum.slice(8, 10))}/${Number(datum.slice(5, 7))}`;
}

/** '11:10 – 12:10 8B Matematik · Laboration/halvklass, grupp A' */
export function vikariePassRubrik(p: Pick<VikariePass, 'start' | 'slut' | 'klassNamn' | 'amnesNamn' | 'marke'>): string {
  return `${p.start} – ${p.slut}${p.klassNamn !== '' ? ` ${p.klassNamn}` : ''} ${p.amnesNamn}${p.marke !== null ? ` · ${p.marke}` : ''}`;
}

const passNyckel = (h: KalenderHandelse) => `${h.datum}|${h.amneId ?? h.amnesNamn}|${h.start}|${h.grupp ?? ''}`;

/** Sparar lärarens egen text (null eller tomt = tillbaka till förslaget). Nycklar: passets nyckel, 'datum|obs' eller 'intro'. */
export function sattVikarieText(s: Struktur, nyckel: string, text: string | null): Struktur {
  const { [nyckel]: _bort, ...ovriga } = s.vikarieTexter ?? {}; void _bort;
  if (text === null || text.trim() === '') return { ...s, vikarieTexter: ovriga };
  return { ...s, vikarieTexter: { ...ovriga, [nyckel]: text.replace(/\s+$/, '') } };
}

const namnUtanKod = (avsnitt: string) => avsnitt.replace(/^\d+\.\d+\s*/, '').trim();

/** Filmerna till lektionen: lärarens egna, bokens genomgångsfilm och Binogi-filmerna för delkapitlet. */
/** Var en film finns, läst ur länken: Binogi, UR, Begreppa, YouTube — annars webbplatsens namn. */
export function filmKalla(url: string): string {
  const m = /^https?:\/\/([^/?#]+)/i.exec(url.trim());
  const host = (m?.[1] ?? '').toLowerCase().replace(/^www\./, '');
  if (/(^|\.)binogi\./.test(host)) return 'Binogi';
  if (/(^|\.)(urplay\.se|ur\.se)$/.test(host)) return 'UR';
  if (/(^|\.)begreppa\./.test(host)) return 'Begreppa';
  if (/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(host)) return 'YouTube';
  return host === '' ? 'länk' : host;
}

export interface VikarieFilm {
  titel: string;
  url: string;
  /** Var filmen finns: Binogi, UR, Begreppa, YouTube … */
  kalla: string;
  /** Delkapitlet (eller lektionen) filmen hör till i planeringen: '7.6'. */
  avsnitt: string;
}

/** Filmen som länk med namn och var den finns: '[Fetter är estrar](https://…) (Binogi)'. */
export function vikarieFilmLank(f: Pick<VikarieFilm, 'titel' | 'url'>): string {
  return `[${f.titel.trim().replace(/[[\]]/g, '')}](${f.url.trim()}) (${filmKalla(f.url)})`;
}

/**
 * Lägger en film i passets text: sist på raden 'Film: …' om den finns, annars som en ny sådan rad. En film vars
 * länk redan står i texten läggs inte in igen.
 */
export function laggFilmITexten(text: string, film: Pick<VikarieFilm, 'titel' | 'url'>): string {
  const url = film.url.trim();
  if (film.titel.trim() === '') throw new Error('Skriv filmens namn.');
  if (!/^https?:\/\/\S+$/i.test(url)) throw new Error('Ange filmens länk (börjar med https://).');
  if (text.includes(`(${url})`)) return text;
  const rader = text.replace(/\s+$/, '').split('\n').filter((r, j, alla) => !(alla.length === 1 && r === ''));
  const arFilm = (r: string | undefined) => r !== undefined && /^Film(er)?:\s/.test(r);
  // Filmraden under rubriken 'Visa film' i första hand, annars textens sista filmrad
  const rubrik = rader.findIndex((r) => r.trim().toLowerCase() === VIKARIE_VISA_FILM.toLowerCase());
  const i = rubrik !== -1 && arFilm(rader[rubrik + 1]) ? rubrik + 1 : rader.map(arFilm).lastIndexOf(true);
  if (i !== -1) { rader[i] = `${rader[i]} · ${vikarieFilmLank(film)}`; return rader.join('\n'); }
  // Ingen filmrad än: blocket 'Visa film' läggs direkt efter lektionens rad (textens första rad)
  const block = rubrik !== -1 ? [`Film: ${vikarieFilmLank(film)}`] : [VIKARIE_VISA_FILM, `Film: ${vikarieFilmLank(film)}`];
  const plats = rubrik !== -1 ? rubrik + 1 : Math.min(1, rader.length);
  return [...rader.slice(0, plats), ...block, ...rader.slice(plats)].join('\n');
}

/**
 * Del 277 · En rad som är en rubrik för ett steg i passet ('Visa film', 'Arbete i boken'): kort, utan etikett,
 * siffror eller parenteser. Rubriker står i fetstil i dokumentet; lektionens rad ('Kap 7.6 … (s. 177–179)') gör det inte.
 */
export function vikarieArRubrik(rad: string): boolean {
  return /^[^():\d[\]]{2,40}$/.test(rad.trim()) && !/[.!?]$/.test(rad.trim());
}

/** Del 299 · Filmernas titlar för en lektion (lektionskortets, bokens och Binogis) — till tavlan i mobilen. */
export function lektionensFilmTitlar(bok: Bok, r: PlaneradLektion, lp: LektionsPlan | null): string[] {
  return filmer(bok, r, lp).map((f) => f.titel);
}

function filmer(bok: Bok, r: PlaneradLektion, lp: LektionsPlan | null): VikarieFilm[] {
  const ut: Array<{ titel: string; url: string }> = [];
  for (const f of lp?.filmer ?? []) { const [titel, url] = f.split('|'); if (har(url)) ut.push({ titel: har(titel) ? titel.trim() : url.trim(), url: url.trim() }); }
  if (har(r.lektion.genomgangLank)) ut.push({ titel: 'Genomgångsfilm', url: r.lektion.genomgangLank.trim() });
  // Bokens egna filmer för delkapitlet ('7.5 · Titel'); annars den inbyggda Binogi-listan
  const kod = delkapitelKod(r.lektion.avsnitt);
  const bokens = kod === null ? [] : bok.kapitel.flatMap((k) => k.resurser.filmer).filter((f) => f.titel.startsWith(`${kod} · `)).map((f) => ({ titel: f.titel.slice(kod.length + 3), url: f.url }));
  for (const f of bokens.length > 0 ? bokens : binogiFilmerFor(bok, kod)) ut.push({ titel: f.titel, url: f.url });
  const sedda = new Set<string>();
  const avsnitt = delkapitelKod(r.lektion.avsnitt) ?? r.lektion.avsnitt.replace(/^🧪\s*/u, '');
  return ut.filter((f) => (sedda.has(f.url) ? false : (sedda.add(f.url), true))).map((f) => ({ titel: f.titel, url: f.url, kalla: filmKalla(f.url), avsnitt }));
}

/**
 * Del 277 · Filmblocket: rubriken 'Visa film' och raden med filmerna och var de finns —
 * 'Film: [A](…) (Binogi) · [B](…) (YouTube)'. Inget block när lektionen saknar filmer.
 */
function filmRad(bok: Bok, r: PlaneradLektion, lp: LektionsPlan | null): string[] {
  const f = filmer(bok, r, lp);
  return f.length === 0 ? [] : [VIKARIE_VISA_FILM, `Film: ${f.map(vikarieFilmLank).join(' · ')}`];
}

/** Nästa delkapitel i boken efter `kod` i samma kapitel: '7.6 Namn', eller null. */
function nastaDelkapitel(bok: Bok, kapitel: number, kod: string): string | null {
  const dk = bok.kapitel.find((k) => k.nr === kapitel)?.delkapitel ?? [];
  const i = dk.findIndex((d) => d.kod === kod);
  const n = i === -1 ? undefined : dk[i + 1];
  return n === undefined ? null : (n.lektioner[0]?.avsnitt ?? n.kod);
}

function matteRader(bok: Bok, r: PlaneradLektion, lp: LektionsPlan | null): string[] {
  const kap = bok.kapitel.find((k) => k.nr === r.kapitel);
  const namn = lektionsNamn(r.lektion, lp);
  const kod = delkapitelKod(namn);
  const n = effektivaNivaer(r.lektion, lp);
  const N = bok.nivaer;
  const niva = (i: 1 | 2 | 3): string | null => {
    const uppg = i === 1 ? n.niva1 : i === 2 ? n.niva2 : n.niva3;
    if (!har(uppg)) return null;
    const s = sidor(i === 1 ? r.lektion.uppgiftSidor?.niva1 : i === 2 ? r.lektion.uppgiftSidor?.niva2 : r.lektion.uppgiftSidor?.niva3);
    return `${i === 1 ? N.niva1 : i === 2 ? N.niva2 : N.niva3} (${uppg.trim().replace(/^uppg\.\s*/i, '')}${s !== null ? `, ${s}` : ''})`;
  };
  // Första lektionen på ett delkapitel: de två första nivåerna; andra lektionen: de två sista
  const valda: Array<1 | 2 | 3> = r.lektion.del >= 2 ? [2, 3] : [1, 2];
  const gor = valda.map(niva).filter((x): x is string => x !== null);
  const extra = ([1, 2, 3] as const).filter((i) => !valda.includes(i) && i > valda[0]).map(niva).filter((x): x is string => x !== null);
  const teori = sidor(lp?.sidorTeori ?? r.lektion.sidorTeori);
  const ut: string[] = [];
  // Del 277 · delkapitlets begrepp står med också i matematik
  const begrepp = begreppRad(bok, r, lp);
  if (kod !== null) {
    ut.push(`${kod} ${kap?.namn ?? `Kapitel ${r.kapitel}`} – ${namnUtanKod(namn)} (kapitel ${kod}${teori !== null ? `, teori ${teori}` : ''})`);
    ut.push(...filmRad(bok, r, lp));
    ut.push(`Eleverna ska: Arbeta med ${gor.length > 0 ? `uppgifterna i avsnitt ${gor.join(' och ')}` : `uppgifterna i kapitel ${kod}`}.`);
    ut.push(`Redovisning: ${/geometri/i.test(kap?.namn ?? '') ? VIKARIE_REDOVISNING.geometri : VIKARIE_REDOVISNING.annars}`);
    ut.push(...begrepp);
    if (extra.length > 0) ut.push(`Om de blir klara: Fortsätt med avsnitt ${extra.join(' och ')}.`);
  } else {
    const alla = ([1, 2, 3] as const).map(niva).filter((x): x is string => x !== null);
    ut.push(`${kap?.namn ?? `Kapitel ${r.kapitel}`} – ${namn}${teori !== null ? ` (${teori})` : ''}`);
    ut.push(...filmRad(bok, r, lp));
    ut.push(`Eleverna ska: Arbeta med ${namn}${alla.length > 0 ? `: ${alla.join(' · ')}` : ''}.`);
    ut.push(...begrepp);
  }
  return ut;
}

/** Raden med lektionens begrepp: lärarens egna (lektionskortet) eller delkapitlets ur boken. Ingen rad utan begrepp. */
function begreppRad(bok: Bok, r: PlaneradLektion, lp: LektionsPlan | null): string[] {
  const begrepp = har(lp?.begreppText) ? lp.begreppText.split(',').map((b) => b.trim()).filter((b) => b !== '') : begreppForLektion(bok, r.kapitel, r.lektion);
  return begrepp.length > 0 ? [`Begrepp: ${begrepp.join(', ')}`] : [];
}

/** Bokarbete i ett NO-ämne för ett delkapitel: läsa, beskriva begreppen, besvara frågorna — plus nästa delkapitel, filmer och quiz. */
function noRader(bok: Bok, amnesNamn: string, r: PlaneradLektion, lp: LektionsPlan | null, inledning: string): string[] {
  const namn = lektionsNamn(r.lektion, lp);
  const kod = delkapitelKod(namn);
  const teori = sidor(lp?.sidorTeori ?? r.lektion.sidorTeori);
  const ut: string[] = [];
  ut.push(`${inledning}${kod !== null ? `${inledning === '' ? 'Kap' : 'kap'} ${namn}` : namn}${teori !== null ? ` (${teori})` : ''}`);
  ut.push(...filmRad(bok, r, lp));
  if (inledning === '') ut.push('Eleverna ska: Läsa igenom avsnittet, beskriva begreppen och besvara frågorna till avsnittet.');
  ut.push(...begreppRad(bok, r, lp));
  const nasta = kod === null ? null : nastaDelkapitel(bok, r.kapitel, kod);
  if (nasta !== null) ut.push(`Om de blir klara: Börja med kap ${nasta}.`);
  const dk = delkapitelUrAvsnitt(namn);
  const rum = har(lp?.laxforhorRum) ? lp.laxforhorRum.trim() : dk !== null ? begreppsRum(amnesNamn, dk.kap, [dk.del]) : null;
  if (rum !== null) ut.push(`Quiz: socrative.com · Roomname: ${rum}`);
  return ut;
}

/**
 * Filmerna som finns i planeringen för området: lektionens egna först, sedan de andra delkapitlen i samma kapitel
 * (lektionskortens filmer, bokens filmer och Binogi-listan) — utan dubbletter.
 */
function omradetsFilmer(s: Struktur, amneId: string, bok: Bok, plan: PlaneradLektion[], r: PlaneradLektion): VikarieFilm[] {
  const ut: VikarieFilm[] = [];
  const kortFor = (x: PlaneradLektion) => { const i = plan.indexOf(x); const lp = i === -1 ? null : hamtaLektionsplan(s, amneId, i); return lp !== null && kortetPassarRaden(x.lektion, lp.avsnittText) ? lp : null; };
  const lagg = (x: PlaneradLektion) => { for (const f of filmer(bok, x, kortFor(x))) if (!ut.some((y) => y.url === f.url)) ut.push(f); };
  lagg(r);
  for (const x of plan) if (x !== r && x.kapitel === r.kapitel && x.lektion.typ !== 'laboration') lagg(x);
  return ut;
}

/** Förslaget för ett pass ur planeringen. */
function forslagFor(s: Struktur, h: KalenderHandelse, idag?: string): { text: string; marke: string | null; lektion: string; tips: string | null; plats?: { bokId: string; kapitel: number; avsnitt: string }; filmer?: VikarieFilm[] } {
  const grupp = h.grupp !== undefined ? `halvklass, grupp ${h.grupp}` : null;
  if (h.amneId === undefined) return { text: 'Öppen stödtid: eleverna arbetar med det de behöver hjälp med.', marke: null, lektion: 'Stödtid', tips: null };
  const amne = s.amnen.find((a) => a.id === h.amneId);
  const bok = s.bocker.find((b) => b.id === amne?.bokId);
  const ap = amne === undefined ? null : amnesPlanFor(s, amne.id, idag, false);
  const plan = ap === null ? [] : h.grupp === 'B' ? ap.b : ap.a;
  const r = h.lektionsIndex === undefined ? undefined : plan[h.lektionsIndex];
  if (amne === undefined || bok === undefined || r === undefined || h.oplanerad === true) return { text: '', marke: grupp, lektion: 'Ingen planering', tips: 'Passet har ingen planering — skriv vad eleverna ska göra.' };
  // Planeringens rad avgör vad passet är (teori, laboration, prov …). Lektionskortets eget namn får rätta en
  // stavning men aldrig byta lektion: heter kortet något annat än raden (t.ex. ”Laboration 6” på en teorilektion)
  // hör kortet inte till den här lektionen — då följer förslaget planeringen och kortet lämnas utanför.
  const kortet = hamtaLektionsplan(s, amne.id, h.lektionsIndex!);
  const eget = kortet?.avsnittText?.trim() ?? '';
  const kortetPassar = kortetPassarRaden(r.lektion, eget);
  const lp = kortetPassar ? kortet : null;
  const kortTips = kortetPassar ? null : `Lektionskortet på passet heter ”${eget}”, men planeringen har ${r.lektion.avsnitt.replace(/^🧪\s*/u, '')} — förslaget följer planeringen och kortet används inte. Kontrollera lektionskortet.`;
  const medKort = (tips: string | null) => [tips, kortTips].filter((x): x is string => x !== null).join(' ') || null;
  const namn = lektionsNamn(r.lektion, lp);
  const plats = { bokId: bok.id, kapitel: r.kapitel, avsnitt: r.lektion.avsnitt };
  const no = (NO_TK_AMNEN as readonly string[]).includes(amne.namn.trim());
  const matte = arMatematik(bok.amne, amne.namn);
  const tavlan = har(lp?.vadGora) ? [`På tavlan: ${lp.vadGora.trim()}`] : [];

  if (r.lektion.typ === 'laboration') {
    // Laborationen kanske inte går att genomföra med vikarie: ge bokarbetet på ämnets senaste teorilektion som alternativ
    const teori = [...(ap?.a ?? []), ...(ap?.b ?? [])]
      .filter((x) => x.datum !== null && x.datum <= h.datum && x.lektion.typ !== 'laboration' && delkapitelKod(x.lektion.avsnitt) !== null)
      .sort((a, b) => a.datum!.localeCompare(b.datum!)).pop();
    const labb = namn.replace(/^🧪\s*/u, '');
    const rader = [`Planerad laboration: ${labb}`];
    if (teori !== undefined) rader.push(...noRader(bok, amne.namn, teori, null, 'Om laborationen inte genomförs: Arbeta med frågor och begrepp i boken, '));
    return { text: [...rader, ...tavlan].join('\n'), marke: `Laboration${h.grupp !== undefined ? `/halvklass, grupp ${h.grupp}` : ''}`, lektion: labb, tips: medKort('Laboration — bestäm om vikarien ska genomföra den eller om eleverna ska arbeta i boken.'), plats, filmer: teori === undefined ? [] : omradetsFilmer(s, amne.id, bok, plan, teori) };
  }
  if (r.lektion.typ === 'exam') return { text: [`Prov: ${namn}`, ...tavlan].join('\n'), marke: ['Prov', grupp].filter((x) => x !== null).join(' · '), lektion: namn, tips: medKort('Prov — skriv hur provet ska genomföras (hjälpmedel, tid, var proven lämnas).'), plats, filmer: omradetsFilmer(s, amne.id, bok, plan, r) };
  const teoriSidor = sidor(lp?.sidorTeori ?? r.lektion.sidorTeori);
  const rader = /stöd/i.test(amne.namn) ? ['Stödtid: eleverna arbetar med det de behöver hjälp med.']
    : no && delkapitelKod(namn) !== null ? noRader(bok, amne.namn, r, lp, '')
      : matte ? matteRader(bok, r, lp)
        // Avsnitt utan delkapitel (Perspektiv, Finalen …) och ämnen utan egen form: namnet och sidorna
        : [`${namn}${teoriSidor !== null ? ` (${teoriSidor})` : ''}`, ...filmRad(bok, r, lp), `Eleverna ska: Arbeta med ${namn}.`];
  const marke = [r.lektion.typ === 'test' ? 'Diagnos' : null, grupp].filter((x) => x !== null).join(' · ');
  return { text: [...rader, ...tavlan].join('\n'), marke: marke === '' ? null : marke, lektion: /stöd/i.test(amne.namn) ? 'Stödtid' : namn, tips: medKort(null), plats, filmer: /stöd/i.test(amne.namn) ? [] : omradetsFilmer(s, amne.id, bok, plan, r) };
}

/**
 * Vikarieplaneringen för dagarna `fran`–`till` (inklusive): alla pass i skolåret de dagarna, i tidsordning.
 * Dagar utan pass tas inte med.
 */
export function vikarieplanering(s: Struktur, skolarId: string, fran: string, till: string, idag?: string): VikariePlan {
  const slut = till < fran ? fran : till;
  const egna = s.vikarieTexter ?? {};
  const perDag = new Map<string, VikariePass[]>();
  const handelser = kalenderHandelser(s, skolarId, idag).filter((h) => h.datum >= fran && h.datum <= slut);
  // Ett helklasspass i ett halvklassämne står en gång per grupp i kalendern: har grupperna samma pass och samma
  // lektion blir det ett pass i vikarieplaneringen
  const samma = (a: KalenderHandelse, b: KalenderHandelse) => a.datum === b.datum && a.start === b.start && a.slut === b.slut && a.amneId !== undefined && a.amneId === b.amneId;
  const sammanslagna: KalenderHandelse[] = [];
  for (const h of handelser) {
    const tvilling = h.grupp === undefined ? undefined : handelser.find((x) => x !== h && x.grupp !== undefined && x.grupp !== h.grupp && samma(x, h));
    if (tvilling !== undefined && forslagFor(s, h, idag).text === forslagFor(s, tvilling, idag).text) {
      if (h.grupp === 'A') { const { grupp: _g, ...hel } = h; void _g; sammanslagna.push(hel); }
      continue;
    }
    sammanslagna.push(h);
  }
  for (const h of sammanslagna) {
    const f = forslagFor(s, h, idag);
    const nyckel = passNyckel(h);
    const egen = egna[nyckel];
    // Del 274 · ämnets vikariemall ger passets tider; Del 276 · läraren kan välja en annan BAM (eller ingen) för passet
    const standard = h.amneId === undefined ? null : vikarieBam(s, h.amnesNamn, h.datum, f.plats);
    const bamVal = (s.vikarieBamVal ?? {})[nyckel] ?? null;
    const vald = bamVal === null || bamVal === 'ingen' ? undefined : (s.bamMallar ?? []).find((m) => m.id === bamVal && m.grupp === bamGruppFor(h.amnesNamn));
    const vb = bamVal === 'ingen' ? null : vald !== undefined ? { mall: vald, delar: vald.delar } : standard;
    const pass: VikariePass = {
      nyckel, start: h.start, slut: h.slut, klassNamn: h.klassNamn, amnesNamn: h.amnesNamn, marke: f.marke, lektion: f.lektion,
      forslag: f.text, text: egen ?? f.text, egen: egen !== undefined, tips: f.tips,
      tider: vb === null ? [] : tavelTidslinje({ typ: 'regular' }, h.start, h.slut, vb.delar).map((x) => `${x.start}–${x.slut} ${x.namn}`), bamMall: vb?.mall.namn ?? null,
      bamVal: bamVal === 'ingen' || vald !== undefined ? bamVal : null, bamStandard: standard?.mall.namn ?? null,
      harFilmDel: (vb?.delar ?? []).some((d) => /film/i.test(d.namn) && Math.round(d.minuter) > 0), filmer: f.filmer ?? [],
    };
    perDag.set(h.datum, [...(perDag.get(h.datum) ?? []), pass]);
  }
  const tjanst = s.tjanster.find((t) => t.skolarId === skolarId && t.larareId !== undefined);
  const larare = s.larare.find((l) => l.id === tjanst?.larareId)?.namn ?? null;
  return {
    fran, till: slut, intro: egna.intro ?? VIKARIE_INTRO, larare: har(larare) ? larare : null,
    dagar: [...perDag.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([datum, pass]) => ({
      datum, rubrik: vikarieDagRubrik(datum), obs: egna[`${datum}|obs`] ?? '',
      pass: pass.sort((a, b) => a.start.localeCompare(b.start) || a.klassNamn.localeCompare(b.klassNamn, 'sv')),
    })),
  };
}

/** Del 276 · Väljer BAM för ett pass i vikarieplaneringen: en malls id, 'ingen' (inga tider), eller null = ämnets vikariemall igen. */
export function sattVikarieBam(s: Struktur, nyckel: string, val: string | null): Struktur {
  const { [nyckel]: _bort, ...ovriga } = s.vikarieBamVal ?? {}; void _bort;
  if (val === null) return { ...s, vikarieBamVal: ovriga };
  if (val !== 'ingen' && !(s.bamMallar ?? []).some((m) => m.id === val)) throw new Error('Välj en BAM-mall ur listan.');
  return { ...s, vikarieBamVal: { ...ovriga, [nyckel]: val } };
}

/** Första dagen med pass från och med `fran` (inklusive) — för knappen "Nästa skoldag". null om ingen finns. */
export function forstaDagMedPass(s: Struktur, skolarId: string, fran: string, idag?: string): string | null {
  return kalenderHandelser(s, skolarId, idag).find((h) => h.datum >= fran)?.datum ?? null;
}

/** Vikarieplaneringen som ren text — till urklipp, mejl eller Teams. */
export function vikarieText(p: VikariePlan): string {
  const r: string[] = [p.intro];
  for (const d of p.dagar) {
    r.push('', d.rubrik);
    for (const x of d.pass) { r.push('', vikariePassRubrik(x)); if (x.tider.length > 0) r.push(`Tider: ${x.tider.join(' · ')}`); if (x.text.trim() !== '') r.push(x.text.trim()); }
    if (d.obs.trim() !== '') r.push('', 'OBS!', d.obs.trim());
  }
  return r.join('\n');
}

/** En rad delad i etikett och text: 'Film: [A](https://…)' → { etikett: 'Film', text: '[A](https://…)' }. Rader utan kort etikett: etikett null. */
export function vikarieRad(rad: string): { etikett: string | null; text: string } {
  const m = /^([^:[\]()]{2,34}):\s+(.*)$/.exec(rad);
  if (m === null || /https?$/i.test(m[1]) || /^\d{1,2}$/.test(m[1].trim())) return { etikett: null, text: rad };
  return { etikett: m[1].trim(), text: m[2] };
}

/** Delar en text i vanliga bitar och länkar: [Titel](https://…) och nakna https://-adresser. */
export function vikarieLankar(text: string): Array<{ text: string; url?: string }> {
  const ut: Array<{ text: string; url?: string }> = [];
  const re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s)]+)/g;
  let i = 0;
  for (let m = re.exec(text); m !== null; m = re.exec(text)) {
    if (m.index > i) ut.push({ text: text.slice(i, m.index) });
    ut.push(m[1] !== undefined ? { text: m[1], url: m[2] } : { text: m[3], url: m[3] });
    i = m.index + m[0].length;
  }
  if (i < text.length) ut.push({ text: text.slice(i) });
  return ut;
}
