/**
 * Del 324 · Facit i datarepot. Läraren laddar upp facit som pdf per kurs (ämnets bok): till frågorna i ett
 * delkapitel (NO: Testa dig själv), till uppgifterna (matematik), till ett helt kapitel eller till en laboration.
 * Facit används när elevernas inlämningar i Teams jämförs med vad som skulle göras, och för kort återkoppling.
 *
 * Filerna ligger under `material/facit/<bok-id>/kap<N>/` och får sitt namn av appen, så att det går att läsa ur
 * namnet vad facit gäller:
 *
 *   Kap 7 - Facit 7.5 Frågor.pdf      ett delkapitel
 *   Kap 7 - Facit Frågor.pdf          hela kapitlet
 *   Kap 7 - Facit Laboration 2.pdf    en laboration
 *
 * Begreppen behöver inget facit — begreppslistan med förklaringar finns redan i bokfilen.
 *
 * (Ring 1, I2: ren logik — appen läser bara filnamnen.)
 */
import { arMatematik } from './provlappmatematik.js';
import type { Bok } from './typer.js';

/** Mappen i datarepot. */
export const FACIT_MAPP = 'material/facit';

/** Vad facit gäller: frågorna (NO), uppgifterna (matematik) eller en laboration. */
export type FacitTyp = 'fragor' | 'uppgifter' | 'laboration';
export const FACIT_TYP_NAMN: Record<FacitTyp, string> = { fragor: 'Frågor', uppgifter: 'Uppgifter', laboration: 'Laboration' };

/** Ämnets vanliga facit: uppgifter i matematik, frågor i övriga ämnen. */
export function facitTypFor(bokAmne: string, amnesNamn: string): Exclude<FacitTyp, 'laboration'> {
  return arMatematik(bokAmne, amnesNamn) ? 'uppgifter' : 'fragor';
}

/** Mappen för ett kapitels facit: 'material/facit/spektrum-kemi/kap7'. */
export function facitMapp(bokId: string, kapitel: number): string {
  return `${FACIT_MAPP}/${bokId}/kap${kapitel}`;
}

/** Vad ett facit gäller. Utan delkapitel och laboration gäller det hela kapitlet. */
export interface FacitMal {
  kapitel: number;
  typ: FacitTyp;
  /** Delkapitlets kod ('7.5'). */
  delkapitel?: string;
  /** Laborationens nummer (typ 'laboration'). */
  laboration?: number;
}

export interface FacitFil {
  /** Sökvägen i datarepot. */
  sokvag: string;
  filnamn: string;
  /** Boken (mappen efter material/facit/), eller null när filen ligger någon annanstans. */
  bokId: string | null;
  kapitel: number;
  typ: FacitTyp;
  /** Delkapitlets kod, eller null när facit gäller hela kapitlet eller en laboration. */
  delkapitel: string | null;
  /** Laborationens nummer, eller null. */
  laboration: number | null;
}

/** Filnamnet appen ger ett facit: 'Kap 7 - Facit 7.5 Frågor.pdf'. */
export function facitFilnamn(mal: FacitMal): string {
  if (mal.typ === 'laboration') return `Kap ${mal.kapitel} - Facit Laboration ${mal.laboration ?? 1}.pdf`;
  return `Kap ${mal.kapitel} - Facit ${mal.delkapitel !== undefined ? `${mal.delkapitel} ` : ''}${FACIT_TYP_NAMN[mal.typ]}.pdf`;
}

/** Sökvägen i datarepot för ett facit. */
export function facitSokvag(bokId: string, mal: FacitMal): string {
  return `${facitMapp(bokId, mal.kapitel)}/${facitFilnamn(mal)}`;
}

const NAMN = /^kap(?:itel)?\.?\s*(\d+)\s*[-–—_]*\s*facit\b\s*(.*)\.pdf$/i;

/** Läser ett facits filnamn: kapitel, delkapitel eller laboration, och typ. null när namnet inte är ett facit (pdf). */
export function lasFacitFil(sokvag: string): FacitFil | null {
  const delar = sokvag.split('/');
  const filnamn = delar[delar.length - 1] ?? '';
  const m = NAMN.exec(filnamn.normalize('NFC'));
  if (m === null) return null;
  const rest = m[2];
  const iMappen = sokvag.startsWith(`${FACIT_MAPP}/`) ? delar[FACIT_MAPP.split('/').length] ?? null : null;
  const bas = { sokvag, filnamn, bokId: iMappen !== null && iMappen !== filnamn ? iMappen : null, kapitel: Number(m[1]) };
  const lab = /laboration\s*(\d+)?/i.exec(rest);
  if (lab !== null) return { ...bas, typ: 'laboration', delkapitel: null, laboration: Number(lab[1] ?? 1) };
  const dk = /(?<![\d.])(\d{1,2}\.\d{1,2})(?![\d.])/.exec(rest);
  return { ...bas, typ: /uppgift/i.test(rest) ? 'uppgifter' : 'fragor', delkapitel: dk?.[1] ?? null, laboration: null };
}

const sammaBok = (f: FacitFil, bokId: string) => f.bokId === null || f.bokId === bokId;

/**
 * Facit för ett delkapitel: delkapitlets eget facit i första hand, annars kapitlets. null när inget finns.
 * `typ` är 'fragor' eller 'uppgifter'.
 */
export function facitFor(filer: readonly FacitFil[], bokId: string, delkapitel: string, typ: Exclude<FacitTyp, 'laboration'>): FacitFil | null {
  const kapitel = Number(delkapitel.split('.')[0]);
  const kandidater = filer.filter((f) => sammaBok(f, bokId) && f.kapitel === kapitel && f.typ === typ);
  return kandidater.find((f) => f.delkapitel === delkapitel) ?? kandidater.find((f) => f.delkapitel === null) ?? null;
}

/** Facit för en laboration i kapitlet, eller null. */
export function laborationsFacit(filer: readonly FacitFil[], bokId: string, kapitel: number, laboration: number): FacitFil | null {
  return filer.find((f) => sammaBok(f, bokId) && f.kapitel === kapitel && f.typ === 'laboration' && f.laboration === laboration) ?? null;
}

export interface FacitDelkapitelRad {
  kod: string;
  namn: string;
  /** Delkapitlets eget facit. */
  fil: FacitFil | null;
  /** Delkapitlet saknar eget facit men täcks av kapitlets. */
  viaKapitlet: boolean;
}

export interface FacitKapitelRad {
  nr: number;
  namn: string;
  /** Facit för hela kapitlet. */
  hela: FacitFil | null;
  delkapitel: FacitDelkapitelRad[];
  /** Uppladdade laborationsfacit, i nummerordning. */
  laborationer: FacitFil[];
  /** Nästa lediga laborationsnummer. */
  nastaLaboration: number;
}

export interface FacitOversikt {
  kapitel: FacitKapitelRad[];
  /** Antal delkapitel som har facit (eget eller kapitlets). */
  finns: number;
  /** Antal delkapitel i boken. */
  totalt: number;
}

/** Bokens kapitel och delkapitel med de facit som finns i datarepot — underlaget för facit-menyn. */
export function facitOversikt(bok: Bok, filer: readonly FacitFil[], typ: Exclude<FacitTyp, 'laboration'>): FacitOversikt {
  const bokens = filer.filter((f) => sammaBok(f, bok.id));
  const kapitel = bok.kapitel.map((k): FacitKapitelRad => {
    const iKapitlet = bokens.filter((f) => f.kapitel === k.nr);
    const hela = iKapitlet.find((f) => f.typ === typ && f.delkapitel === null) ?? null;
    const laborationer = iKapitlet.filter((f) => f.typ === 'laboration').sort((a, b) => (a.laboration ?? 0) - (b.laboration ?? 0));
    return {
      nr: k.nr, namn: k.namn, hela, laborationer,
      nastaLaboration: laborationer.reduce((n, f) => Math.max(n, (f.laboration ?? 0) + 1), 1),
      delkapitel: k.delkapitel.map((d) => {
        const fil = iKapitlet.find((f) => f.typ === typ && f.delkapitel === d.kod) ?? null;
        return { kod: d.kod, namn: d.namn, fil, viaKapitlet: fil === null && hela !== null };
      }),
    };
  });
  const alla = kapitel.flatMap((k) => k.delkapitel);
  return { kapitel, finns: alla.filter((d) => d.fil !== null || d.viaKapitlet).length, totalt: alla.length };
}
