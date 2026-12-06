/**
 * Del 302 · Knapparna längst ned som går att hålla.
 *
 * Schema: ett tryck visar veckans schema. Håll fingret kvar (telefonen vibrerar) och dra framåt för nästa vecka,
 * uppåt för den här veckan och bakåt för förra veckan.
 * Resultat: ett tryck visar resultaten. Håll fingret kvar så visas klassens ämnen ovanför knappen — dra fingret till
 * ett ämne och släpp.
 * Släpps fingret utan att något valts står menyn kvar, så att valen går att trycka på; ett tryck utanför stänger.
 */
import React, { useEffect, useRef, useState } from 'react';
import { svepRiktning, type Svep } from './gester.js';

/** Tiden fingret ska ligga kvar innan menyn visas — samma som för trendkurvan och namnen. */
export const NAV_HALLTID_MS = 300;

const vibrera = (monster: number | number[]) => { try { if (typeof navigator.vibrate === 'function') navigator.vibrate(monster); } catch { /* vibration saknas */ } };

/** Menyns läge: var fingret var när den öppnades, och om fingret har släppts (då går valen att trycka på). */
type Meny = { x: number; y: number; fast: boolean };

/** Hållet: ett tryck, eller håll → menyn. `onRor` får fingrets rörelse medan menyn är öppen och fingret ligger kvar. */
function useHall(onTryck: () => void, onRor: (x: number, y: number, meny: Meny) => boolean, onSlapp: (meny: Meny) => boolean) {
  const [meny, setMenyRa] = useState<Meny | null>(null);
  const menyRef = useRef<Meny | null>(null);
  const setMeny = (m: Meny | null) => { menyRef.current = m; setMenyRa(m); };
  const timer = useRef<number | undefined>(undefined);
  const start = useRef({ x: 0, y: 0 });
  /** Trycket öppnade menyn — då är klicket som följer inget vanligt tryck på knappen. */
  const hallits = useRef(false);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const stang = () => { window.clearTimeout(timer.current); setMeny(null); };
  const handelser = {
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      start.current = { x: e.clientX, y: e.clientY };
      try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* fångst saknas */ }
      window.clearTimeout(timer.current);
      hallits.current = false;
      if (menyRef.current !== null) return;
      timer.current = window.setTimeout(() => { timer.current = undefined; hallits.current = true; setMeny({ ...start.current, fast: false }); vibrera(30); }, NAV_HALLTID_MS);
    },
    onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => {
      const m = menyRef.current;
      if (m === null || m.fast) return;
      if (onRor(e.clientX, e.clientY, m)) stang();
    },
    onPointerUp: () => {
      // Ett kort tryck (menyn hann inte öppnas) blir ett vanligt klick på knappen
      if (timer.current !== undefined) { window.clearTimeout(timer.current); timer.current = undefined; return; }
      const m = menyRef.current;
      if (m === null || m.fast) return;
      if (onSlapp(m)) stang(); else setMeny({ ...m, fast: true });
    },
    onPointerCancel: () => { window.clearTimeout(timer.current); timer.current = undefined; if (menyRef.current !== null && !menyRef.current.fast) setMeny({ ...menyRef.current, fast: true }); },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    // Klicket: ett kort tryck, Enter eller mellanslag — men inte klicket efter ett håll som öppnade menyn
    onClick: () => { if (hallits.current) { hallits.current = false; return; } if (menyRef.current === null) onTryck(); },
  };
  return { meny, stang, handelser };
}

const VECKA_FOR_SVEP: Partial<Record<Svep, -1 | 0 | 1>> = { upp: 0, fram: 1, bak: -1 };
const VECKA_PIL: Record<-1 | 0 | 1, string> = { [-1]: '←', 0: '↑', 1: '→' };
const VECKA_NAMN: Record<-1 | 0 | 1, string> = { [-1]: 'Förra veckan', 0: 'Den här veckan', 1: 'Nästa vecka' };
/** Kort, så att de tre valen ryms bredvid fingret på en smal skärm. */
const VECKA_KORT: Record<-1 | 0 | 1, string> = { [-1]: 'Förra', 0: 'Denna', 1: 'Nästa' };

/** Schema-knappen: tryck = den här veckans schema; håll och dra fram/upp/bak = nästa, den här eller förra veckan. */
export function SchemaKnapp({ aktiv, onTryck, onVecka, veckonr, children }: {
  aktiv: boolean; onTryck: () => void;
  /** -1 = förra veckan, 0 = den här, 1 = nästa — räknat från i dag. */
  onVecka: (steg: -1 | 0 | 1) => void;
  /** Veckonumret för varje val, till menyn. */
  veckonr: Record<-1 | 0 | 1, number>;
  children: React.ReactNode;
}) {
  const valj = (steg: -1 | 0 | 1) => { onVecka(steg); vibrera(20); };
  const { meny, stang, handelser } = useHall(onTryck, (x, y, m) => {
    const s = svepRiktning(x - m.x, y - m.y);
    const steg = s === null ? undefined : VECKA_FOR_SVEP[s];
    if (steg === undefined) return false;
    valj(steg);
    return true;
  }, () => false);
  const bredd = typeof window === 'undefined' ? 360 : window.innerWidth;
  const plats = (dx: number, dy: number) => (meny === null ? {} : { left: Math.max(72, Math.min(bredd - 72, meny.x + dx)), top: Math.max(24, meny.y + dy) });
  const lage: Record<-1 | 0 | 1, React.CSSProperties> = { [-1]: plats(-80, -62), 0: plats(0, -114), 1: plats(80, -62) };
  return (
    <>
      <button type="button" className="mb-hallbar" aria-current={aktiv ? 'page' : undefined} aria-haspopup="menu" aria-expanded={meny !== null}
        title="Veckans schema. Håll fingret kvar och dra framåt för nästa vecka, uppåt för den här veckan och bakåt för förra veckan." {...handelser}>{children}</button>
      {meny !== null && (<>
        {meny.fast && <div className="mb-navmeny-fang" data-testid="navfang" onPointerDown={stang} />}
        <div className={`mb-navmeny mb-veckomeny${meny.fast ? ' fast' : ''}`} role="menu" aria-label="Välj vecka">
          {([-1, 0, 1] as const).map((steg) => (
            <button key={steg} type="button" role="menuitem" tabIndex={meny.fast ? 0 : -1} className="mb-svepval" style={lage[steg]} aria-label={`${VECKA_NAMN[steg]}, vecka ${veckonr[steg]}`}
              title={`${VECKA_NAMN[steg]} (vecka ${veckonr[steg]})`} onClick={() => { valj(steg); stang(); }}>
              <b>{VECKA_PIL[steg]}</b>{VECKA_KORT[steg]} <i>v.{veckonr[steg]}</i>
            </button>
          ))}
        </div>
      </>)}
    </>
  );
}

/** Resultat-knappen: tryck = resultaten; håll = klassens ämnen ovanför knappen — dra fingret till ett ämne och släpp. */
export function ResultatKnapp({ aktiv, onTryck, amnen, valt, rubrik, onAmne, children }: {
  aktiv: boolean; onTryck: () => void;
  amnen: ReadonlyArray<{ id: string; namn: string }>;
  /** Ämnet som visas nu. */
  valt: string | undefined;
  /** Klassen, överst i menyn. */
  rubrik: string;
  onAmne: (id: string) => void;
  children: React.ReactNode;
}) {
  const [over, setOver] = useState<string | null>(null);
  const overRef = useRef<string | null>(null);
  /** Ämnet under fingret (null = inget). */
  const under = (x: number, y: number): string | null => {
    const el = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : null;
    return (el?.closest('[data-amne]') as HTMLElement | null)?.dataset.amne ?? null;
  };
  const valj = (id: string) => { onAmne(id); vibrera(20); overRef.current = null; setOver(null); };
  const { meny, stang, handelser } = useHall(onTryck, (x, y) => {
    const id = under(x, y);
    if (id !== overRef.current) { overRef.current = id; setOver(id); if (id !== null) vibrera(8); }
    return false;
  }, () => {
    const id = overRef.current;
    if (id === null) return false;
    valj(id);
    return true;
  });
  const stangHelt = () => { overRef.current = null; setOver(null); stang(); };
  return (
    <>
      <button type="button" className="mb-hallbar" aria-current={aktiv ? 'page' : undefined} aria-haspopup="menu" aria-expanded={meny !== null}
        title="Resultat per klass och ämne. Håll fingret kvar för klassens ämnen — dra till ett ämne och släpp." {...handelser}>{children}</button>
      {meny !== null && (<>
        {meny.fast && <div className="mb-navmeny-fang" data-testid="navfang" onPointerDown={stangHelt} />}
        <div className={`mb-navmeny mb-amnesmeny${meny.fast ? ' fast' : ''}`} role="menu" aria-label={`Ämnen i ${rubrik}`}>
          <small>{rubrik}</small>
          {amnen.length === 0 && <p className="mb-mut">Klassen har inga ämnen.</p>}
          {amnen.map((a) => (
            <button key={a.id} type="button" role="menuitem" data-amne={a.id} tabIndex={meny.fast ? 0 : -1}
              className={`${a.id === over ? 'over' : ''}${a.id === valt ? ' vald' : ''}`.trim() || undefined} aria-current={a.id === valt ? 'true' : undefined}
              onClick={() => { valj(a.id); stangHelt(); }}>{a.namn}</button>
          ))}
        </div>
      </>)}
    </>
  );
}
