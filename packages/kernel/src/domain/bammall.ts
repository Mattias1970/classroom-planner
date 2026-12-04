/**
 * Del 265 · BAM-mallar. En BAM är lektionens delar i ordning (läxförhör, genomgång, arbete, exit ticket …).
 * Matematik har en lista av mallar och NO-ämnena en annan. För varje ämnesgrupp ställer läraren in vilken
 * mall som gäller framöver, från och med ett datum — valet kan bytas från ett senare datum, och det gäller
 * alla klasser. En enskild lektion kan ändå ha sin egen BAM (lektionsplanens `bam`), till exempel en mall
 * som laddats just där.
 *
 * Passen är olika långa: en del i mallen kan vara märkt "tar resten" och får tiden som blir över.
 * Utan något val gäller standard-BAM som tidigare (räknad ur passets längd). (Ring 1, I2: ren logik.)
 */
import { NO_TK_AMNEN } from './amnen.js';
import { nyttId } from './struktur.js';
import { delkapitelKod } from './bok.js';
import type { BamDel, BamGrupp, BamMall, BamOmfang, BamTyp, BamVal, LektionsTyp, Struktur } from './typer.js';

const DATUM = /^\d{4}-\d{2}-\d{2}$/;

export const BAM_GRUPPNAMN: Record<BamGrupp, string> = { matematik: 'Matematik', no: 'NO-ämnen' };

/** Del 271 · Lektionstyperna som har egna mallar, i den ordning de visas. */
export const BAM_TYPER: BamTyp[] = ['teori', 'diagnos', 'prov', 'laboration', 'vikarie'];
export const BAM_TYPNAMN: Record<BamTyp, string> = { teori: 'Teorilektion', diagnos: 'Diagnos', prov: 'Prov', laboration: 'Laboration', vikarie: 'Vikarie' };
/** Lektionstyperna i flertal, för löpande text: 'standardmall för teorilektioner'. */
export const BAM_TYPNAMN_FLERA: Record<BamTyp, string> = { teori: 'teorilektioner', diagnos: 'diagnoser', prov: 'prov', laboration: 'laborationer', vikarie: 'vikariepass' };
/** Del 274 · Fältet i ett datumval (BamVal) som bär lektionstypens mall. */
export const BAM_VALFALT: Record<BamTyp, 'mallId' | 'diagnosMallId' | 'provMallId' | 'labMallId' | 'vikarieMallId'> = { teori: 'mallId', diagnos: 'diagnosMallId', prov: 'provMallId', laboration: 'labMallId', vikarie: 'vikarieMallId' };

/** Vilken sorts mall en lektion följer: diagnoser, prov och laborationer har sina egna — allt annat är teori. */
export function bamTypFor(typ: LektionsTyp): BamTyp {
  return typ === 'test' ? 'diagnos' : typ === 'exam' ? 'prov' : typ === 'laboration' ? 'laboration' : 'teori';
}

/** Mallens lektionstyp. Äldre mallar saknar typ: en mall med ”laboration” i namnet är en laborationsmall, annars teori. */
export function mallensTyp(m: BamMall): BamTyp {
  return m.typ ?? (/laboration/i.test(m.namn) ? 'laboration' : 'teori');
}

/**
 * Del 271 · Avsnitten en BAM brukar byggas av, med tider att börja från. Läraren väljer vilka som ska vara med
 * och ändrar tiderna; Arbete tar tiden som blir över.
 */
export function bamAvsnitt(grupp: BamGrupp): BamDel[] {
  const gemensamma: BamDel[] = [
    { namn: 'Startuppgift', minuter: 10, ikon: '🚀' }, { namn: 'Läxförhör', minuter: 10, ikon: '📱' }, { namn: 'Film', minuter: 10, ikon: '🎬' },
    { namn: 'Genomgång', minuter: 15, ikon: '🧑‍🏫' }, { namn: 'Arbete', minuter: 0, ikon: '✏️', resten: true }, { namn: 'Exit ticket', minuter: 10, ikon: '🎫' }, { namn: 'Avslutning', minuter: 5, ikon: '👋' },
  ];
  return grupp === 'no' ? [...gemensamma.slice(0, 5), { namn: 'Laboration', minuter: 30, ikon: '🧪' }, ...gemensamma.slice(5)] : gemensamma;
}

/** Ämnesgruppen ett ämne hör till: NO-ämnena och teknik delar lista, matematik har sin. Andra ämnen har ingen. */
export function bamGruppFor(amnesNamn: string): BamGrupp | null {
  const namn = amnesNamn.trim();
  if ((NO_TK_AMNEN as readonly string[]).includes(namn)) return 'no';
  if (/^matematik$/i.test(namn)) return 'matematik';
  return null;
}

/** Ämnesgruppens mallar i den ordning de lades till. */
export function bamMallarFor(s: Struktur, grupp: BamGrupp): BamMall[] {
  return (s.bamMallar ?? []).filter((m) => m.grupp === grupp);
}

/** Förslag att börja med — en eller flera mallar per lektionstyp. Läraren ändrar dem fritt. En del i varje mall tar tiden som blir över. */
export function forslagBamMallar(grupp: BamGrupp): Array<Omit<BamMall, 'id'>> {
  const namn = BAM_GRUPPNAMN[grupp] === 'Matematik' ? 'Matematik' : 'NO';
  const diagnos: Omit<BamMall, 'id'> = { grupp, typ: 'diagnos', namn: `${namn} – diagnos`, delar: [
    { namn: 'Instruktion', minuter: 5, ikon: '📋' }, { namn: 'Diagnos', minuter: 0, ikon: '🩺', resten: true }, { namn: 'Avslutning', minuter: 5, ikon: '👋' },
  ] };
  const prov: Omit<BamMall, 'id'> = { grupp, typ: 'prov', namn: `${namn} – prov`, delar: [
    { namn: 'Instruktion', minuter: 5, ikon: '📋' }, { namn: 'Prov', minuter: 0, ikon: '📝', resten: true },
  ] };
  const laboration: Omit<BamMall, 'id'> = { grupp, typ: 'laboration', namn: `${namn} – laboration`, delar: [
    { namn: 'Instruktion', minuter: 10, ikon: '📋' }, { namn: 'Laboration', minuter: 30, ikon: '🧪', resten: true }, { namn: 'Sammanfattning', minuter: 10, ikon: '💬' },
  ] };
  // Del 274 · Vikariens pass: närvaro och instruktion, arbete resten av tiden, avslutning
  const vikarie: Omit<BamMall, 'id'> = { grupp, typ: 'vikarie', namn: `${namn} – vikarie`, delar: [
    { namn: 'Närvaro och instruktion', minuter: 10, ikon: '📋' }, { namn: 'Arbete', minuter: 0, ikon: '✏️', resten: true }, { namn: 'Avslutning', minuter: 5, ikon: '👋' },
  ] };
  if (grupp === 'matematik') return [
    { grupp, typ: 'teori', namn: 'Matematik – teorilektion', delar: bamAvsnitt('matematik') },
    { grupp, typ: 'teori', namn: 'Matematik – räknelektion', delar: [
      { namn: 'Läxförhör', minuter: 10, ikon: '📱' }, { namn: 'Kort repetition', minuter: 5, ikon: '🧑‍🏫' }, { namn: 'Arbete', minuter: 35, ikon: '✏️', resten: true }, { namn: 'Exit ticket', minuter: 10, ikon: '🎫' },
    ] },
    diagnos, prov, laboration, vikarie,
  ];
  return [
    { grupp, typ: 'teori', namn: 'NO – teorilektion', delar: [
      { namn: 'Läxförhör', minuter: 10, ikon: '📱' }, { namn: 'Genomgång', minuter: 20, ikon: '🧑‍🏫' }, { namn: 'Arbete', minuter: 20, ikon: '✏️', resten: true }, { namn: 'Exit ticket', minuter: 10, ikon: '🎫' },
    ] },
    laboration, diagnos, prov, vikarie,
  ];
}

function rensaDelar(delar: BamDel[]): BamDel[] {
  let harResten = false;
  return delar.map((d) => {
    const resten = d.resten === true && !harResten;     // högst en del tar resten
    if (resten) harResten = true;
    const { resten: _r, ...utan } = d; void _r;
    return { ...utan, namn: d.namn.trim(), minuter: Math.max(0, Math.round(d.minuter)), ...(resten ? { resten: true } : {}) };
  });
}

/** Sparar en mall (ny eller ändrad). Ändras en mall som gäller ändras också lektionerna som följer den. */
export function sparaBamMall(s: Struktur, mall: Omit<BamMall, 'id'> & { id?: string }): { s: Struktur; id: string } {
  const namn = mall.namn.trim();
  if (namn === '') throw new Error('Ge mallen ett namn.');
  if (mall.delar.length === 0) throw new Error('Mallen behöver minst en del.');
  if (mall.delar.some((d) => d.namn.trim() === '')) throw new Error('Varje del behöver ett namn.');
  const andra = (s.bamMallar ?? []).filter((m) => m.id !== mall.id);
  if (andra.some((m) => m.grupp === mall.grupp && m.namn.trim().toLowerCase() === namn.toLowerCase())) throw new Error(`Det finns redan en mall som heter ”${namn}”.`);
  const id = mall.id ?? nyttId('bam');
  const ny: BamMall = { id, namn, grupp: mall.grupp, delar: rensaDelar(mall.delar), ...(mall.typ !== undefined ? { typ: mall.typ } : {}) };
  // En mall som är vald för en lektionstyp kan inte byta typ — då skulle den hamna på fel sorts lektioner
  const gammal = (s.bamMallar ?? []).find((m) => m.id === id);
  if (gammal !== undefined && mallensTyp(gammal) !== mallensTyp(ny) && mallAnvands(s, id).length > 0) throw new Error(`Mallen är vald att gälla (${mallAnvands(s, id).join(', ')}) — ta bort de valen innan den byter lektionstyp.`);
  const finns = (s.bamMallar ?? []).some((m) => m.id === id);
  return { s: { ...s, bamMallar: finns ? (s.bamMallar ?? []).map((m) => (m.id === id ? ny : m)) : [...(s.bamMallar ?? []), ny] }, id };
}

/** Lägger in förslagen för en ämnesgrupp som saknar mallar med de namnen. */
export function laggInBamForslag(s: Struktur, grupp: BamGrupp): Struktur {
  let ut = s;
  for (const f of forslagBamMallar(grupp)) {
    if (bamMallarFor(ut, grupp).some((m) => m.namn === f.namn)) continue;
    ut = sparaBamMall(ut, f).s;
  }
  return ut;
}

/** Var en mall är vald: datumval ('från 2026-11-30') och kapitelval ('kapitel 3'). */
function mallAnvands(s: Struktur, id: string): string[] {
  return [
    ...(s.bamVal ?? []).filter((v) => BAM_TYPER.some((t) => v[BAM_VALFALT[t]] === id)).map((v) => v.fran).sort().map((d) => `från ${d}`),
    ...(s.bamOmfang ?? []).filter((o) => o.mallId === id).map((o) => `kapitel ${o.kapitel}${o.delkapitel !== undefined ? ` (${o.delkapitel.join(', ')})` : ''}`),
  ];
}

/** Tar bort en mall. En mall som är vald att gälla — från ett datum eller i ett kapitel — tas inte bort: byt eller ta bort valet först. */
export function taBortBamMall(s: Struktur, id: string): Struktur {
  const datum = (s.bamVal ?? []).filter((v) => BAM_TYPER.some((t) => v[BAM_VALFALT[t]] === id)).map((v) => v.fran).sort();
  const kapitel = (s.bamOmfang ?? []).filter((o) => o.mallId === id).map((o) => `kapitel ${o.kapitel}${o.delkapitel !== undefined ? ` (${o.delkapitel.join(', ')})` : ''}`);
  if (datum.length > 0 || kapitel.length > 0) {
    throw new Error(`Mallen är vald att gälla ${[...(datum.length > 0 ? [`från ${datum.join(', ')}`] : []), ...(kapitel.length > 0 ? [`i ${kapitel.join(', ')}`] : [])].join(' och ')} — byt mall eller ta bort det valet först.`);
  }
  return { ...s, bamMallar: (s.bamMallar ?? []).filter((m) => m.id !== id) };
}

/** Ämnesgruppens val i datumordning. */
export function bamValFor(s: Struktur, grupp: BamGrupp): BamVal[] {
  return (s.bamVal ?? []).filter((v) => v.grupp === grupp).sort((a, b) => a.fran.localeCompare(b.fran));
}

/**
 * Ställer in standardmallarna för ämnesgruppen från och med `fran`: en för teorilektioner och — om läraren vill —
 * en var för laborationer, diagnoser och prov. Varje mall måste vara gjord för sin lektionstyp. Ett val på samma
 * datum ersätts; tidigare val gäller fram till detta datum, senare val tar över från sina datum.
 */
export function sattBamVal(s: Struktur, val: { grupp: BamGrupp; fran: string; mallId: string; labMallId?: string; diagnosMallId?: string; provMallId?: string; vikarieMallId?: string }): Struktur {
  if (!DATUM.test(val.fran)) throw new Error('Ange från vilket datum mallen ska gälla (ÅÅÅÅ-MM-DD).');
  const mallar = bamMallarFor(s, val.grupp);
  const kontroll = (id: string | undefined, typ: BamTyp, saknas: string) => {
    if (id === undefined) return;
    const m = mallar.find((x) => x.id === id);
    if (m === undefined) throw new Error(saknas);
    if (mallensTyp(m) !== typ) throw new Error(`”${m.namn}” är en mall för ${BAM_TYPNAMN_FLERA[mallensTyp(m)]} — välj en mall för ${BAM_TYPNAMN_FLERA[typ]}.`);
  };
  kontroll(val.mallId, 'teori', 'Välj en mall ur ämnesgruppens lista.');
  kontroll(val.labMallId, 'laboration', 'Välj en laborationsmall ur ämnesgruppens lista.');
  kontroll(val.diagnosMallId, 'diagnos', 'Välj en diagnosmall ur ämnesgruppens lista.');
  kontroll(val.provMallId, 'prov', 'Välj en provmall ur ämnesgruppens lista.');
  kontroll(val.vikarieMallId, 'vikarie', 'Välj en vikariemall ur ämnesgruppens lista.');
  const ovriga = (s.bamVal ?? []).filter((v) => !(v.grupp === val.grupp && v.fran === val.fran));
  const ny: BamVal = {
    id: nyttId('bamval'), grupp: val.grupp, fran: val.fran, mallId: val.mallId,
    ...(val.labMallId !== undefined ? { labMallId: val.labMallId } : {}), ...(val.diagnosMallId !== undefined ? { diagnosMallId: val.diagnosMallId } : {}), ...(val.provMallId !== undefined ? { provMallId: val.provMallId } : {}),
    ...(val.vikarieMallId !== undefined ? { vikarieMallId: val.vikarieMallId } : {}),
  };
  return { ...s, bamVal: [...ovriga, ny] };
}

/** Del 271 · Ämnesgruppens kapitelval (för en bok, om den anges), i den ordning de lades in. */
export function bamOmfangFor(s: Struktur, grupp: BamGrupp, bokId?: string): BamOmfang[] {
  return (s.bamOmfang ?? []).filter((o) => o.grupp === grupp && (bokId === undefined || o.bokId === bokId));
}

/**
 * Del 271 · Låter en mall gälla ett helt kapitel eller vissa delkapitel i en bok — för lektionerna av mallens typ.
 * Ett tidigare val för samma kapitel, lektionstyp och delkapitel ersätts. Valet går före standardmallen.
 */
export function sattBamOmfang(s: Struktur, val: { grupp: BamGrupp; bokId: string; kapitel: number; delkapitel?: string[]; mallId: string }): Struktur {
  const mall = bamMallarFor(s, val.grupp).find((m) => m.id === val.mallId);
  if (mall === undefined) throw new Error('Välj en mall ur ämnesgruppens lista.');
  if (!(val.kapitel >= 1)) throw new Error('Välj ett kapitel.');
  const delkapitel = val.delkapitel === undefined ? undefined : [...new Set(val.delkapitel)].sort((a, b) => a.localeCompare(b, 'sv', { numeric: true }));
  if (delkapitel !== undefined && delkapitel.length === 0) throw new Error('Välj minst ett delkapitel, eller hela kapitlet.');
  const typ = mallensTyp(mall);
  const typAv = (o: BamOmfang) => { const m = (s.bamMallar ?? []).find((x) => x.id === o.mallId); return m === undefined ? null : mallensTyp(m); };
  const sammaPlats = (o: BamOmfang) => o.grupp === val.grupp && o.bokId === val.bokId && o.kapitel === val.kapitel && typAv(o) === typ && JSON.stringify(o.delkapitel ?? null) === JSON.stringify(delkapitel ?? null);
  const ny: BamOmfang = { id: nyttId('bamomf'), grupp: val.grupp, bokId: val.bokId, kapitel: val.kapitel, mallId: val.mallId, ...(delkapitel !== undefined ? { delkapitel } : {}) };
  return { ...s, bamOmfang: [...(s.bamOmfang ?? []).filter((o) => !sammaPlats(o)), ny] };
}

export function taBortBamOmfang(s: Struktur, id: string): Struktur {
  return { ...s, bamOmfang: (s.bamOmfang ?? []).filter((o) => o.id !== id) };
}

export function taBortBamVal(s: Struktur, id: string): Struktur {
  return { ...s, bamVal: (s.bamVal ?? []).filter((v) => v.id !== id) };
}

/** Valet som gäller för ämnesgruppen ett visst datum: det senaste på eller före datumet. */
export function gallandeBamVal(s: Struktur, grupp: BamGrupp, datum: string): BamVal | null {
  return bamValFor(s, grupp).filter((v) => v.fran <= datum).pop() ?? null;
}

export interface LektionensBam {
  /** Delarna som gäller — undefined = standard-BAM ur passets längd. */
  delar: BamDel[] | undefined;
  /** Varifrån: lektionens egna delar, en mall (kapitelval eller standardmall) eller appens standard. */
  kalla: 'egen' | 'mall' | 'standard';
  /** Mallen som gäller för lektionen (också när lektionen har egna delar), eller null. */
  mall: BamMall | null;
  /** Från vilket datum standardmallen gäller (null när mallen kommer av ett kapitelval). */
  mallFran: string | null;
  /** Del 271 · Kapitelvalet som mallen kommer av, eller null. */
  mallOmfang: BamOmfang | null;
  /** Del 271 · Lektionstypen mallen valdes för. */
  typ: BamTyp;
}

/** Var lektionen ligger i boken — behövs för mallar som gäller ett kapitel eller vissa delkapitel. */
export interface BamPlats { bokId: string | undefined; kapitel: number; avsnitt: string }

/**
 * BAM för en lektion. Ordningen är: lektionens egna delar → en mall vald för lektionens delkapitel → en mall vald
 * för hela kapitlet → ämnesgruppens standardmall på lektionens datum → appens standard ur passets längd.
 * **En mall används bara på sin egen lektionstyp**: en teorimall hamnar aldrig på en diagnos, ett prov eller en
 * laboration, och aldrig i ett ämne utanför ämnesgruppen.
 */
export function lektionensBam(s: Struktur, amnesNamn: string, datum: string | null, typ: LektionsTyp, egen?: BamDel[], plats?: BamPlats): LektionensBam {
  const grupp = bamGruppFor(amnesNamn);
  const bt = bamTypFor(typ);
  const mallAv = (id: string | undefined): BamMall | null => {
    const m = id === undefined ? undefined : (s.bamMallar ?? []).find((x) => x.id === id);
    return m !== undefined && m.grupp === grupp && mallensTyp(m) === bt ? m : null;
  };
  let mall: BamMall | null = null; let mallFran: string | null = null; let mallOmfang: BamOmfang | null = null;
  if (grupp !== null && plats !== undefined && plats.bokId !== undefined) {
    const kod = delkapitelKod(plats.avsnitt);
    const kandidater = bamOmfangFor(s, grupp, plats.bokId).filter((o) => o.kapitel === plats.kapitel && mallAv(o.mallId) !== null);
    // Ett val för just delkapitlet går före ett val för hela kapitlet; det senast inlagda vinner
    mallOmfang = (kod === null ? undefined : kandidater.filter((o) => o.delkapitel?.includes(kod) === true).pop()) ?? kandidater.filter((o) => o.delkapitel === undefined).pop() ?? null;
    if (mallOmfang !== null) mall = mallAv(mallOmfang.mallId);
  }
  if (mall === null && grupp !== null && datum !== null) {
    const val = gallandeBamVal(s, grupp, datum);
    const id = val === null ? undefined : val[BAM_VALFALT[bt]];
    mall = mallAv(id);
    if (mall !== null) mallFran = val!.fran;
  }
  if (egen !== undefined) return { delar: egen, kalla: 'egen', mall, mallFran, mallOmfang, typ: bt };
  if (mall !== null) return { delar: mall.delar, kalla: 'mall', mall, mallFran, mallOmfang, typ: bt };
  return { delar: undefined, kalla: 'standard', mall: null, mallFran: null, mallOmfang: null, typ: bt };
}

export interface VikarieBam { mall: BamMall; delar: BamDel[]; mallFran: string | null; mallOmfang: BamOmfang | null }

/**
 * Del 274 · Vikariemallen för ett pass i ämnet: en vikariemall vald för lektionens delkapitel eller kapitel, annars
 * ämnesgruppens vikariemall på passets datum. null när ingen vikariemall är vald (eller ämnet saknar mallista).
 * Vikariemallen gäller passet oavsett vilken sorts lektion läraren hade planerat.
 */
export function vikarieBam(s: Struktur, amnesNamn: string, datum: string, plats?: BamPlats): VikarieBam | null {
  const grupp = bamGruppFor(amnesNamn);
  if (grupp === null) return null;
  const mallAv = (id: string | undefined): BamMall | null => {
    const m = id === undefined ? undefined : (s.bamMallar ?? []).find((x) => x.id === id);
    return m !== undefined && m.grupp === grupp && mallensTyp(m) === 'vikarie' ? m : null;
  };
  if (plats !== undefined && plats.bokId !== undefined) {
    const kod = delkapitelKod(plats.avsnitt);
    const kandidater = bamOmfangFor(s, grupp, plats.bokId).filter((o) => o.kapitel === plats.kapitel && mallAv(o.mallId) !== null);
    const o = (kod === null ? undefined : kandidater.filter((x) => x.delkapitel?.includes(kod) === true).pop()) ?? kandidater.filter((x) => x.delkapitel === undefined).pop();
    if (o !== undefined) { const m = mallAv(o.mallId)!; return { mall: m, delar: m.delar, mallFran: null, mallOmfang: o }; }
  }
  const val = gallandeBamVal(s, grupp, datum);
  const m = mallAv(val?.vikarieMallId);
  return m === null ? null : { mall: m, delar: m.delar, mallFran: val!.fran, mallOmfang: null };
}

/** Del 271 · 'mallen ”X” (vald för kapitel 3 · 3.1, 3.2)' eller '… (standardmall för teorilektioner från 2026-11-30)' — vad lektionen följer. */
export function bamFoljerText(b: LektionensBam): string | undefined {
  if (b.mall === null) return undefined;
  const varfor = b.mallOmfang !== null
    ? `vald för kapitel ${b.mallOmfang.kapitel}${b.mallOmfang.delkapitel !== undefined ? ` · ${b.mallOmfang.delkapitel.join(', ')}` : ''}`
    : `standardmall för ${BAM_TYPNAMN_FLERA[b.typ]} från ${b.mallFran}`;
  return `mallen ”${b.mall.namn}” (${varfor})`;
}

/** 'Läxförhör 10 · Genomgång 15 · Arbete resten · Exit ticket 10' — mallen på en rad. */
export function bamSammanfattning(delar: BamDel[]): string {
  return delar.map((d) => `${d.ikon ?? '▪'} ${d.namn} ${d.resten === true ? 'resten' : `${Math.max(0, Math.round(d.minuter))} min`}`).join(' · ');
}
