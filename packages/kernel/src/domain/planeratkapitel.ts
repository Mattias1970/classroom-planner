/**
 * Del 310 · Det planerade kapitlet. (Ring 1, I2: ingen fetch/DOM/lagring.)
 *
 * Planeringen följer inte alltid bokens kapitel. I kemin läses 10.1 först och sedan 7.1–7.6, och provet efter 7.6
 * gäller allt: resten av kapitel 10, och dess prov, är bortvalt. Ett kapitel där planeringen bara tar med en del av
 * bokens delkapitel och som saknar eget prov (eller diagnos) hör därför till kapitlet som kommer efter det i
 * planeringen. Finns inget kapitel efter står det för sig själv. Hela kapitel, och kapitel med eget prov, är alltid
 * sina egna — matematikens kapitel rörs inte.
 *
 * Det planerade kapitlet bär värdkapitlets nummer och namn och innehåller alla delkapitel i planeringens ordning.
 * När läraren väljer ett kapitel i resultaten (omfånget Aktivt kapitel, perioden, mobilen) gäller valet det
 * planerade kapitlet: proven märkta med värdkapitlets delkapitel och med de lånade delkapitlen.
 */
import { delkapitelKod } from './bok.js';
import { koderForProv } from './delkapitelkoder.js';
import { amnesPlanFor } from './struktur.js';
import type { Struktur } from './typer.js';

export interface PlaneratKapitel {
  /** Kapitlet det planerade kapitlet bär namn efter (kemin: 7). */
  nr: number;
  namn: string;
  /** Bokkapitlen som ingår, i planeringens ordning (kemin: [10, 7]). */
  kapitel: number[];
  /** Delkapitlen i planeringens ordning (kemin: 10.1, 7.1 … 7.6). */
  delkapitel: string[];
  /** Delkapitel ur andra kapitel som planeringen lägger i kapitlet (kemin: 10.1). Tom för ett vanligt kapitel. */
  lanade: string[];
}

const cache = new WeakMap<Struktur, Map<string, PlaneratKapitel[]>>();

/** Ämnets planerade kapitel i planeringens ordning. Tomt utan bok eller skolår. */
export function planeradeKapitel(s: Struktur, amneId: string, idag?: string): PlaneratKapitel[] {
  let per = cache.get(s);
  if (per === undefined) { per = new Map(); cache.set(s, per); }
  const nyckel = `${amneId}|${idag ?? ''}`;
  const finns = per.get(nyckel);
  if (finns !== undefined) return finns;
  const ut = raknaPlaneradeKapitel(s, amneId, idag);
  per.set(nyckel, ut);
  return ut;
}

function raknaPlaneradeKapitel(s: Struktur, amneId: string, idag?: string): PlaneratKapitel[] {
  const amne = s.amnen.find((a) => a.id === amneId);
  const bok = s.bocker.find((b) => b.id === amne?.bokId);
  const plan = amne === undefined || bok === undefined ? null : amnesPlanFor(s, amneId, idag, false);
  if (bok === undefined || plan === null) return [];
  // Bokkapitlen i den ordning planeringen börjar dem, med sina delkapitel och om de har ett eget prov kvar
  const delar: Array<{ nr: number; koder: string[]; prov: boolean }> = [];
  const index = new Map<number, (typeof delar)[number]>();
  for (const r of plan.a) {
    let d = index.get(r.kapitel);
    if (d === undefined) { d = { nr: r.kapitel, koder: [], prov: false }; index.set(r.kapitel, d); delar.push(d); }
    const kod = delkapitelKod(r.lektion.avsnitt);
    if (kod !== null && !d.koder.includes(kod)) d.koder.push(kod);
    if (r.lektion.typ === 'exam' || r.lektion.typ === 'test') d.prov = true;
  }
  const bokKoder = (nr: number) => bok.kapitel.find((k) => k.nr === nr)?.delkapitel.map((x) => x.kod) ?? [];
  const egen = (d: (typeof delar)[number]) => d.prov || !bokKoder(d.nr).some((k) => !d.koder.includes(k));
  const namn = (nr: number) => bok.kapitel.find((k) => k.nr === nr)?.namn ?? `Kapitel ${nr}`;
  const ut: PlaneratKapitel[] = [];
  const block = new Map<number, PlaneratKapitel>();
  delar.forEach((d, i) => {
    const vard = egen(d) ? d.nr : delar.slice(i + 1).find(egen)?.nr ?? d.nr;
    let b = block.get(vard);
    if (b === undefined) { b = { nr: vard, namn: namn(vard), kapitel: [], delkapitel: [], lanade: [] }; block.set(vard, b); ut.push(b); }
    b.kapitel.push(d.nr);
    for (const k of d.koder) if (!b.delkapitel.includes(k)) b.delkapitel.push(k);
    if (d.nr !== vard) for (const k of d.koder) if (!b.lanade.includes(k)) b.lanade.push(k);
  });
  return ut;
}

/** Det planerade kapitel som bokkapitlet `nr` ingår i (kemin: både 10 och 7 → kapitel 7). */
export function planeratKapitelFor(s: Struktur, amneId: string, nr: number, idag?: string): PlaneratKapitel | null {
  return planeradeKapitel(s, amneId, idag).find((p) => p.kapitel.includes(nr)) ?? null;
}

/**
 * Hör provet till det valda kapitlet? Utan ämne, eller när kapitlet inte lånar något, gäller bokkapitlet som förut
 * (4 → 4.1, 4.2 …). Med ämne gäller det planerade kapitlet: värdkapitlets delkapitel och de lånade.
 */
export function kapitelMatcharFor(s: Struktur, amneId: string | undefined, kapitel: number | undefined, idag?: string): (prov: string, rum: string | undefined) => boolean {
  if (kapitel === undefined) return () => true;
  const p = amneId === undefined || amneId === '' ? null : planeratKapitelFor(s, amneId, kapitel, idag);
  const nr = String(p?.nr ?? kapitel);
  const lanade = new Set(p?.lanade ?? []);
  return (prov, rum) => koderForProv(prov, rum).some((k) => k.split('.')[0] === nr || lanade.has(k));
}

/** '10.1, 7.1–7.6' — delkapitel i given ordning, där följande nummer i samma kapitel skrivs som ett spann. */
export function delkapitelText(koder: readonly string[]): string {
  const delar: string[] = [];
  let i = 0;
  while (i < koder.length) {
    const kap = koder[i].split('.')[0];
    let j = i;
    while (j + 1 < koder.length) {
      const [k2, d2] = koder[j + 1].split('.');
      if (k2 !== kap || Number(d2) !== Number(koder[j].split('.')[1]) + 1) break;
      j += 1;
    }
    delar.push(j > i + 1 ? `${koder[i]}–${koder[j]}` : koder.slice(i, j + 1).join(', '));
    i = j + 1;
  }
  return delar.join(', ');
}
