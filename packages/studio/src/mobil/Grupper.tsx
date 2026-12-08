/**
 * Del 318 · De differentierade grupperna i lektionen. Ett varv medsols med fingret i lektionen (Android-appen,
 * mobilvyn) visar grupperna som utgår från klassens gemensamma planering; ett varv motsols går tillbaka till tavlan.
 * Samma byte finns som knappar (Tavlan / Grupperna) för den som inte vill rita varv, och för tangentbordet.
 *
 * Varvet läses ur touchmove — lektionen får rulla samtidigt (`touch-action: pan-y`), och pekarhändelserna avbryts
 * när sidan rullar. Med mus läses pointermove medan knappen hålls nere. Ett varv som börjar på trendraden eller på
 * initialerna räknas inte: där har fingret egna gester.
 */
import { Fragment, useMemo, useRef, type HTMLAttributes, type ReactNode } from 'react';
import { START_NIVA_NAMN, START_NIVA_PRICK, differentieradeGrupper, type DiffNiva, type MobilPass } from '@planner/kernel';
import { vrid, VRIDNING_START, type Vridning } from './gester.js';

/** Var fingret inte får börja ett varv: trendkurvan och initialerna har egna gester. */
const EGNA_GESTER = '.mb-tavla-trend, .mb-initial, .mb-trendpanel, input, select, textarea';

/**
 * Del 318 · Varvgesten i lektionen. Lämnar händelsehanterarna att lägga på lektionens yta, och säger om gesten har
 * ritat ett varv (då ska ett svep åt sidan inte räknas när fingret släpps).
 */
export function useLektionsVarv(onVarv: (varv: 'medsols' | 'motsols') => void): {
  hanterare: Pick<HTMLAttributes<HTMLElement>, 'onTouchStart' | 'onTouchMove' | 'onTouchEnd' | 'onTouchCancel' | 'onPointerDown' | 'onPointerMove' | 'onPointerUp'>;
  harVarvat: () => boolean;
} {
  const vridning = useRef<Vridning | null>(null);
  const varvat = useRef(false);
  const borja = (mal: EventTarget | null) => {
    varvat.current = false;
    vridning.current = mal instanceof Element && mal.closest(EGNA_GESTER) !== null ? null : VRIDNING_START;
  };
  const flytta = (x: number, y: number) => {
    if (vridning.current === null) return;
    const r = vrid(vridning.current, x, y);
    vridning.current = r.v;
    if (r.varv !== null) { varvat.current = true; onVarv(r.varv); }
  };
  const sluta = () => { vridning.current = null; };
  return {
    hanterare: {
      onTouchStart: (e) => { if (e.touches.length === 1) borja(e.target); else sluta(); },
      onTouchMove: (e) => { const t = e.touches?.[0] ?? e.changedTouches?.[0]; if (t !== undefined && e.touches.length <= 1) flytta(t.clientX, t.clientY); },
      onTouchEnd: sluta,
      onTouchCancel: sluta,
      // Mus (datorn, simulatorn): pointermove medan knappen hålls nere — fingrar går genom touchhändelserna
      onPointerDown: (e) => { if (e.pointerType === 'mouse') borja(e.target); },
      onPointerMove: (e) => { if (e.pointerType === 'mouse' && (e.buttons & 1) === 1) flytta(e.clientX, e.clientY); },
      onPointerUp: (e) => { if (e.pointerType === 'mouse') sluta(); },
    },
    harVarvat: () => varvat.current,
  };
}

/** En elev i en grupp: lektionsvyn lämnar sin knapp med initialerna (namnet när fingret hålls kvar, aldrig i en låst app). */
export type ElevKnapp = (e: { elevId: string; namn: string; initialer: string }) => ReactNode;

function Niva({ n, visaNamn, elev }: { n: DiffNiva; visaNamn: boolean; elev: ElevKnapp }) {
  return (
    <section className={`mb-kort mb-diff-niva ${n.farg}`} aria-label={`${n.namn} · ${n.nivaNamn}`}>
      <h2><span className={`mb-niva ${n.farg}`}>{START_NIVA_PRICK[n.farg]} {n.niva === null ? 'Klassen' : n.namn}</span> <small>{n.nivaNamn}{n.antal > 0 ? ` · ${n.antal} ${n.antal === 1 ? 'elev' : 'elever'}` : ''}</small></h2>
      {n.film !== null && <p className="mb-grupp-film">🎬 Film i stället för genomgång: {n.film}</p>}
      <p><b>Arbete:</b> {n.arbete !== '' ? n.arbete : '—'}{n.egetArbete && <span className="mb-marke">eget</span>}{n.somKlassen && <span className="mb-mut"> (som klassen)</span>}</p>
      {n.extra !== null && <p className="mb-mut">Extra: {n.extra}</p>}
      {n.material !== null && <p className="mb-grupp-material">Material: {n.material}</p>}
      {n.startuppgift !== null && <p className="mb-mut">Startuppgift: {START_NIVA_PRICK[n.startuppgift]} {START_NIVA_NAMN[n.startuppgift].toLowerCase()}</p>}
      {n.tider !== null && <small className="mb-diff-tider">{n.tider.join(' · ')}</small>}
      {visaNamn && n.elever.length > 0 && <ul className="mb-initialer mb-diff-ini" aria-label={`Elever i ${n.namn}`}>{n.elever.map((e) => <Fragment key={e.elevId}>{elev(e)}</Fragment>)}</ul>}
    </section>
  );
}

/** Del 318 · Grupperna i lektionen: det gemensamma överst, sedan nivåerna stöd → klassen → högre. */
export function DiffVy({ pass, visaNamn, elev }: { pass: MobilPass; visaNamn: boolean; elev: ElevKnapp }) {
  const d = useMemo(() => differentieradeGrupper(pass), [pass]);
  return (
    <div className="mb-diff" aria-label="De differentierade grupperna">
      <section className="mb-kort mb-diff-gemensamt" aria-label="Gemensamt för alla">
        <h2>Gemensamt för alla</h2>
        <p><b>{d.gemensamt.lektion}</b></p>
        {d.gemensamt.mal.length > 0 && <ul className="mb-mal">{d.gemensamt.mal.map((m) => <li key={m}>{m}</li>)}</ul>}
        {d.gemensamt.begrepp.length > 0 && <p><b>Begrepp:</b> {d.gemensamt.begrepp.join(', ')}</p>}
        {d.gemensamt.genomgang !== null && <p><b>Genomgång:</b> {d.gemensamt.genomgang}</p>}
        {d.gemensamt.material !== null && <p><b>Material:</b> {d.gemensamt.material}</p>}
        {d.gemensamt.tavla.length > 0 && <small className="mb-diff-tider">{d.gemensamt.tavla.join(' · ')}</small>}
      </section>
      {d.nivaer.length === 0
        ? <p className="mb-mut" role="status">Lektionen har inga grupper — alla följer klassens planering. Grupper skapas under 👥 Elevgrupper i webbappen.</p>
        : d.nivaer.map((n) => <Niva key={`${n.namn}|${n.niva ?? 'klassen'}`} n={n} visaNamn={visaNamn} elev={elev} />)}
    </div>
  );
}
