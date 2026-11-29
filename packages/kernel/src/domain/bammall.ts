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
import type { BamDel, BamGrupp, BamMall, BamVal, LektionsTyp, Struktur } from './typer.js';

const DATUM = /^\d{4}-\d{2}-\d{2}$/;

export const BAM_GRUPPNAMN: Record<BamGrupp, string> = { matematik: 'Matematik', no: 'NO-ämnen' };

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

/** Förslag att börja med — läraren ändrar dem fritt. En del i varje mall tar tiden som blir över. */
export function forslagBamMallar(grupp: BamGrupp): Array<Omit<BamMall, 'id'>> {
  if (grupp === 'matematik') return [
    { grupp, namn: 'Matematik – genomgång och räkning', delar: [
      { namn: 'Läxförhör', minuter: 10, ikon: '📱' }, { namn: 'Genomgång', minuter: 15, ikon: '🧑‍🏫' }, { namn: 'Arbete', minuter: 25, ikon: '✏️', resten: true }, { namn: 'Exit ticket', minuter: 10, ikon: '🎫' },
    ] },
    { grupp, namn: 'Matematik – räknelektion', delar: [
      { namn: 'Läxförhör', minuter: 10, ikon: '📱' }, { namn: 'Kort repetition', minuter: 5, ikon: '🧑‍🏫' }, { namn: 'Arbete', minuter: 35, ikon: '✏️', resten: true }, { namn: 'Exit ticket', minuter: 10, ikon: '🎫' },
    ] },
  ];
  return [
    { grupp, namn: 'NO – teorilektion', delar: [
      { namn: 'Läxförhör', minuter: 10, ikon: '📱' }, { namn: 'Genomgång', minuter: 20, ikon: '🧑‍🏫' }, { namn: 'Arbete', minuter: 20, ikon: '✏️', resten: true }, { namn: 'Exit ticket', minuter: 10, ikon: '🎫' },
    ] },
    { grupp, namn: 'NO – laboration', delar: [
      { namn: 'Instruktion', minuter: 10, ikon: '📋' }, { namn: 'Laboration', minuter: 30, ikon: '🧪', resten: true }, { namn: 'Sammanfattning', minuter: 10, ikon: '💬' },
    ] },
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
  const ny: BamMall = { id, namn, grupp: mall.grupp, delar: rensaDelar(mall.delar) };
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

/** Tar bort en mall. En mall som är vald att gälla från ett datum tas inte bort — byt eller ta bort valet först. */
export function taBortBamMall(s: Struktur, id: string): Struktur {
  const anvand = (s.bamVal ?? []).filter((v) => v.mallId === id || v.labMallId === id).map((v) => v.fran).sort();
  if (anvand.length > 0) throw new Error(`Mallen är vald att gälla från ${anvand.join(', ')} — byt mall eller ta bort det valet först.`);
  return { ...s, bamMallar: (s.bamMallar ?? []).filter((m) => m.id !== id) };
}

/** Ämnesgruppens val i datumordning. */
export function bamValFor(s: Struktur, grupp: BamGrupp): BamVal[] {
  return (s.bamVal ?? []).filter((v) => v.grupp === grupp).sort((a, b) => a.fran.localeCompare(b.fran));
}

/**
 * Ställer in vilken mall som gäller för ämnesgruppen från och med `fran`. Ett val på samma datum ersätts;
 * tidigare val gäller fram till detta datum, senare val tar över från sina datum.
 */
export function sattBamVal(s: Struktur, val: { grupp: BamGrupp; fran: string; mallId: string; labMallId?: string }): Struktur {
  if (!DATUM.test(val.fran)) throw new Error('Ange från vilket datum mallen ska gälla (ÅÅÅÅ-MM-DD).');
  const mallar = bamMallarFor(s, val.grupp);
  if (!mallar.some((m) => m.id === val.mallId)) throw new Error('Välj en mall ur ämnesgruppens lista.');
  if (val.labMallId !== undefined && !mallar.some((m) => m.id === val.labMallId)) throw new Error('Välj en laborationsmall ur ämnesgruppens lista.');
  const ovriga = (s.bamVal ?? []).filter((v) => !(v.grupp === val.grupp && v.fran === val.fran));
  const ny: BamVal = { id: nyttId('bamval'), grupp: val.grupp, fran: val.fran, mallId: val.mallId, ...(val.labMallId !== undefined ? { labMallId: val.labMallId } : {}) };
  return { ...s, bamVal: [...ovriga, ny] };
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
  /** Varifrån: lektionens egna delar, ämnesgruppens gällande mall eller standard. */
  kalla: 'egen' | 'mall' | 'standard';
  /** Mallen som gäller för lektionens datum (också när lektionen har egna delar), eller null. */
  mall: BamMall | null;
  /** Från vilket datum den mallen gäller. */
  mallFran: string | null;
}

/**
 * BAM för en lektion: lektionens egna delar går först, sedan ämnesgruppens mall som gäller på lektionens
 * datum (laborationer: laborationsmallen om en är vald), annars standard. Prov följer alltid standard
 * (instruktion + provtid) om de inte har egna delar.
 */
export function lektionensBam(s: Struktur, amnesNamn: string, datum: string | null, typ: LektionsTyp, egen?: BamDel[]): LektionensBam {
  const grupp = bamGruppFor(amnesNamn);
  const val = grupp === null || datum === null ? null : gallandeBamVal(s, grupp, datum);
  const mallId = val === null ? undefined : typ === 'laboration' ? val.labMallId : val.mallId;
  const mall = typ === 'exam' || mallId === undefined ? null : (s.bamMallar ?? []).find((m) => m.id === mallId) ?? null;
  const mallFran = mall === null ? null : val!.fran;
  if (egen !== undefined) return { delar: egen, kalla: 'egen', mall, mallFran };
  if (mall !== null) return { delar: mall.delar, kalla: 'mall', mall, mallFran };
  return { delar: undefined, kalla: 'standard', mall: null, mallFran: null };
}

/** 'Läxförhör 10 · Genomgång 15 · Arbete resten · Exit ticket 10' — mallen på en rad. */
export function bamSammanfattning(delar: BamDel[]): string {
  return delar.map((d) => `${d.ikon ?? '▪'} ${d.namn} ${d.resten === true ? 'resten' : `${Math.max(0, Math.round(d.minuter))} min`}`).join(' · ');
}
