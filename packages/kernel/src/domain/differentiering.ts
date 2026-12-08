/**
 * Del 318 · De differentierade grupperna på en lektion — det som visas när läraren ritar ett varv medsols med
 * fingret i lektionen i mobilen (Android-appen). Allt utgår från klassens gemensamma planering: överst det
 * gemensamma (lektionen, målen, begreppen, genomgången och tavlans tider), sedan nivåerna i ordning — stöd (grön),
 * klassen och grupperna på ordinarie nivå (blå), högre nivå (röd) — var och en med sitt arbete, extra, film,
 * material, egna tider och versionen av startuppgiften.
 *
 * Bygger bara på passet (`MobilPass`), så att det som visas alltid är detsamma som lektionen i övrigt säger.
 *
 * (Ring 1, I2: ren logik.)
 */
import { GRUPP_NIVA_FARGNAMN, GRUPP_NIVA_NAMN } from './planeringsgrupp.js';
import type { MobilPass } from './mobil.js';
import type { GruppNiva } from './typer.js';

export interface DiffGemensamt {
  lektion: string;
  mal: string[];
  begrepp: string[];
  genomgang: string | null;
  /** Lektionskortets material (Del 314) — gäller hela klassen. */
  material: string | null;
  /** Tavlans tider för klassen: '08:25–08:35 Startuppgift' … */
  tavla: string[];
}

export interface DiffNiva {
  /** Gruppens namn, eller 'Klassen' för eleverna som följer klassens planering. */
  namn: string;
  /** Klassen = null (följer planeringen rakt av). */
  niva: GruppNiva | null;
  /** 'Grön', 'Blå', 'Röd' … eller 'Klassens planering'. */
  nivaNamn: string;
  farg: 'gron' | 'bla' | 'rod';
  antal: number;
  elever: Array<{ elevId: string; namn: string; initialer: string }>;
  arbete: string;
  /** Klassens innehåll som extra (grupper på stödnivå), eller null. */
  extra: string | null;
  film: string | null;
  material: string | null;
  /** Egna tider när gruppen har en egen BAM eller ser en film, annars null (följer tavlan). */
  tider: string[] | null;
  /** Läraren har skrivit gruppens arbete för just den här lektionen. */
  egetArbete: boolean;
  /** Gruppen har inget eget arbete på lektionen (boken saknar nivåer): `arbete` är klassens. */
  somKlassen: boolean;
  /** Versionen av startuppgiften (null när lektionen inte har någon). */
  startuppgift: 'gron' | 'bla' | 'rod' | null;
}

export interface Differentiering {
  gemensamt: DiffGemensamt;
  /** Nivåerna i ordning: stöd, klassen och ordinarie, högre. Tom när lektionen inte har några grupper. */
  nivaer: DiffNiva[];
}

const ORDNING: Record<'gron' | 'bla' | 'rod', number> = { gron: 0, bla: 1, rod: 2 };

/** Lektionens differentiering ur passet. */
export function differentieradeGrupper(pass: MobilPass): Differentiering {
  const gemensamt: DiffGemensamt = { lektion: pass.lektion, mal: [...pass.mal], begrepp: [...pass.begrepp], genomgang: pass.genomgang, material: pass.material, tavla: [...pass.tavla] };
  if (pass.grupper.length === 0) return { gemensamt, nivaer: [] };
  const harSu = pass.startuppgift !== null;
  const grupper: DiffNiva[] = pass.grupper.map((g) => ({
    namn: g.namn, niva: g.niva, nivaNamn: GRUPP_NIVA_NAMN[g.niva], farg: GRUPP_NIVA_FARGNAMN[g.niva], antal: g.antal, elever: g.elever.map((e) => ({ ...e })),
    arbete: g.arbete !== '' ? g.arbete : pass.arbete, somKlassen: g.arbete === '' && pass.arbete !== '', extra: g.extra, film: g.film, material: g.material, tider: g.tider === null ? null : [...g.tider], egetArbete: g.egetArbete,
    startuppgift: harSu ? GRUPP_NIVA_FARGNAMN[g.niva] : null,
  }));
  // Klassen: eleverna på passet som inte är med i någon grupp
  const iGrupp = new Set(pass.grupper.flatMap((g) => g.elever.map((e) => e.elevId)));
  const ovriga = pass.antalElever === undefined ? null : Math.max(0, pass.antalElever - iGrupp.size);
  const klassen: DiffNiva = {
    namn: 'Klassen', niva: null, nivaNamn: 'Klassens planering', farg: 'bla', antal: ovriga ?? 0, elever: [],
    arbete: pass.arbete, somKlassen: false, extra: null, film: null, material: null, tider: null, egetArbete: false, startuppgift: harSu ? 'bla' : null,
  };
  const nivaer = [...grupper, ...(ovriga === null || ovriga > 0 ? [klassen] : [])]
    // stöd först, klassen före andra blå grupper, högre sist
    .map((x, i) => ({ x, i }))
    .sort((a, b) => ORDNING[a.x.farg] - ORDNING[b.x.farg] || Number(a.x.niva !== null) - Number(b.x.niva !== null) || a.i - b.i)
    .map(({ x }) => x);
  return { gemensamt, nivaer };
}
