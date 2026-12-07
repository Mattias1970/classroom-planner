/**
 * Del 302 · Knapparna längst ned som går att hålla.
 *
 * Schema: ett tryck visar veckans schema. Håll fingret kvar (telefonen vibrerar) och följ strålen till förra, den här
 * eller nästa vecka (Del 306). Del 304: valen står som veckonummer med pil, den här veckan blå.
 * Resultat: ett tryck visar resultaten. Håll fingret kvar så visas klassens ämnen på en båge — följ strålen till ett
 * ämne (Del 312: samma strålar som i Schema).
 * Släpps fingret utan att något valts står menyn kvar, så att valen går att trycka på; ett tryck utanför stänger.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { STRALE_LYS, STRALE_VALJ, straleTraff } from './gester.js';
import { Straler, bagMeny, stralmal } from './Straler.js';
import { vibrera } from './vibration.js';

/** Tiden fingret ska ligga kvar innan menyn visas — samma som för trendkurvan och namnen. */
export const NAV_HALLTID_MS = 300;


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

const VECKA_PIL: Record<-1 | 0 | 1, string> = { [-1]: '←', 0: '↑', 1: '→' };
const VECKA_NAMN: Record<-1 | 0 | 1, string> = { [-1]: 'Förra veckan', 0: 'Den här veckan', 1: 'Nästa vecka' };
const STEGEN = [-1, 0, 1] as const;
/** Del 306 · Var valen står i förhållande till fingret: snett uppåt vänster, rakt upp och snett uppåt höger. */
const VECKA_LAGE: Record<-1 | 0 | 1, { dx: number; dy: number }> = { [-1]: { dx: -100, dy: -84 }, 0: { dx: 0, dy: -140 }, 1: { dx: 100, dy: -84 } };
/** Valens storlek innan de har mätts. */
const VAL_STORLEK = { w: 80, h: 40 };

/** Valens mitt på skärmen — inom skärmens kanter. */
export function veckovalLage(m: { x: number; y: number }, steg: -1 | 0 | 1, bredd: number): { x: number; y: number } {
  const l = VECKA_LAGE[steg];
  return { x: Math.max(60, Math.min(bredd - 60, m.x + l.dx)), y: Math.max(40, m.y + l.dy) };
}


/**
 * Schema-knappen: tryck = den här veckans schema.
 * Del 306 · Håll fingret kvar: tre val visas ovanför fingret och från fingret växer en genomskinlig stråle mot varje
 * val, smal vid fingret och lika bred som valet där den slutar. Följer fingret en stråle fylls den, och när fingret
 * når valet väljs veckan (släpps fingret mer än halvvägs väljs den också). Veckan visas som en vecka i schemat, också
 * när kalendern var inzoomad på några dagar eller utzoomad på månader.
 */
export function SchemaKnapp({ aktiv, onTryck, onVecka, veckonr, children }: {
  aktiv: boolean; onTryck: () => void;
  /** -1 = förra veckan, 0 = den här, 1 = nästa — räknat från i dag. */
  onVecka: (steg: -1 | 0 | 1) => void;
  /** Veckonumret för varje val, till menyn. */
  veckonr: Record<-1 | 0 | 1, number>;
  children: React.ReactNode;
}) {
  const [foljer, setFoljerRa] = useState<{ steg: -1 | 0 | 1; andel: number } | null>(null);
  const foljerRef = useRef(foljer);
  const setFoljer = (f: typeof foljer) => { foljerRef.current = f; setFoljerRa(f); };
  const valRef = useRef<Partial<Record<-1 | 0 | 1, HTMLButtonElement | null>>>({});
  const [storlek, setStorlek] = useState<Partial<Record<-1 | 0 | 1, { w: number; h: number }>>>({});
  const bredd = typeof window === 'undefined' ? 360 : window.innerWidth;
  const malen = (m: { x: number; y: number }) => STEGEN.map((steg) => stralmal(m, veckovalLage(m, steg, bredd), storlek[steg] ?? VAL_STORLEK));
  const valj = (steg: -1 | 0 | 1) => { onVecka(steg); vibrera(20); setFoljer(null); };
  const { meny, stang, handelser } = useHall(onTryck, (x, y, m) => {
    const t = straleTraff(m, malen(m), { x, y });
    const steg = t === null ? null : STEGEN[t.i];
    if (t !== null && steg !== null && t.andel >= STRALE_VALJ) { valj(steg); return true; }
    // Del 310 · Valet lyser (och telefonen vibrerar) först när fingret har kommit halvvägs längs strålen
    const forra = foljerRef.current;
    if (steg !== null && t !== null && t.andel >= STRALE_LYS && (forra === null || forra.steg !== steg || forra.andel < STRALE_LYS)) vibrera(8);
    setFoljer(t === null || steg === null ? null : { steg, andel: t.andel });
    return false;
  }, () => {
    const f = foljerRef.current;
    if (f !== null && f.andel >= STRALE_LYS) { valj(f.steg); return true; }
    setFoljer(null);
    return false;
  });
  // Valen mäts när menyn har öppnats, så att strålarna blir exakt lika breda som valen
  const oppen = meny !== null;
  useLayoutEffect(() => {
    if (!oppen) { setFoljer(null); return; }
    const ny: Partial<Record<-1 | 0 | 1, { w: number; h: number }>> = {};
    for (const steg of STEGEN) {
      const r = valRef.current[steg]?.getBoundingClientRect();
      if (r !== undefined && r.width > 0) ny[steg] = { w: r.width, h: r.height };
    }
    if (Object.keys(ny).length > 0) setStorlek(ny);
  }, [oppen]); // eslint-disable-line react-hooks/exhaustive-deps
  const mal = meny === null ? [] : malen(meny);
  return (
    <>
      <button type="button" className="mb-hallbar" aria-current={aktiv ? 'page' : undefined} aria-haspopup="menu" aria-expanded={meny !== null}
        title="Veckans schema. Håll fingret kvar och följ strålen till förra, den här eller nästa vecka." {...handelser}>{children}</button>
      {meny !== null && (<>
        {meny.fast && <div className="mb-navmeny-fang" data-testid="navfang" onPointerDown={stang} />}
        <div className={`mb-navmeny mb-veckomeny${meny.fast ? ' fast' : ''}`} role="menu" aria-label="Välj vecka">
          {/* Del 310 · Samma strålar som i alla svepmenyer */}
          {!meny.fast && (
            <Straler start={meny} val={mal.map((mm, k) => ({ nyckel: String(STEGEN[k]), mal: mm }))} attribut="steg" testid="straler"
              foljer={foljer === null ? [] : [{ nyckel: String(foljer.steg), andel: foljer.andel }]} />
          )}
          {STEGEN.map((steg) => {
            const p = veckovalLage(meny, steg, bredd);
            return (
              <button key={steg} ref={(el) => { valRef.current[steg] = el; }} type="button" role="menuitem" tabIndex={meny.fast ? 0 : -1}
                className={`mb-svepval${steg === 0 ? ' nu' : ''}${foljer?.steg === steg && foljer.andel >= STRALE_LYS ? ' over' : ''}`} style={{ left: p.x, top: p.y }} aria-label={`${VECKA_NAMN[steg]}, vecka ${veckonr[steg]}`}
                title={`${VECKA_NAMN[steg]} (vecka ${veckonr[steg]})`} onClick={() => { valj(steg); stang(); }}>
                <b>{VECKA_PIL[steg]}</b>v.{veckonr[steg]}
              </button>
            );
          })}
        </div>
      </>)}
    </>
  );
}

/**
 * Resultat-knappen: tryck = resultaten; håll = klassens ämnen.
 * Del 312 · Samma strålar som i Schema och trendkurvans meny: ämnena står på en båge med klassen överst, och från
 * menyns mitt växer en stråle mot varje ämne. Ämnet lyser när fingret har kommit halvvägs längs strålen och väljs när
 * fingret når fram eller släpps. Vid skärmens kant ligger menyns mitt en bit från fingret (en liten ring visar var) —
 * fingrets rörelse räknas därifrån. Släpps fingret innan dess står menyn kvar och ämnena går att trycka på.
 */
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
  const bredd = typeof window === 'undefined' ? 360 : window.innerWidth;
  const [foljer, setFoljerRa] = useState<{ i: number; andel: number } | null>(null);
  const foljerRef = useRef(foljer);
  const setFoljer = (f: { i: number; andel: number } | null) => { foljerRef.current = f; setFoljerRa(f); };
  const valRef = useRef<Array<HTMLButtonElement | null>>([]);
  const [storlek, setStorlek] = useState<Array<{ w: number; h: number } | undefined>>([]);
  const malen = (b: ReturnType<typeof bagMeny>) => b.lagen.map((p, i) => stralmal(b.mitt, p, storlek[i] ?? { w: 104, h: 44 }));
  const valj = (id: string) => { onAmne(id); vibrera(20); setFoljer(null); };
  const { meny, stang, handelser } = useHall(onTryck, (x, y, m) => {
    const b = bagMeny(m, amnen.length, bredd);
    const t = straleTraff(b.mitt, malen(b), { x: b.mitt.x + x - m.x, y: b.mitt.y + y - m.y });
    if (t !== null && t.andel >= STRALE_VALJ && amnen[t.i] !== undefined) { valj(amnen[t.i].id); return true; }
    const forra = foljerRef.current;
    if (t !== null && t.andel >= STRALE_LYS && (forra === null || forra.i !== t.i || forra.andel < STRALE_LYS)) vibrera(8);
    setFoljer(t);
    return false;
  }, () => {
    const f = foljerRef.current;
    if (f !== null && f.andel >= STRALE_LYS && amnen[f.i] !== undefined) { valj(amnen[f.i].id); return true; }
    setFoljer(null);
    return false;
  });
  // Valen mäts när menyn har öppnats, så att strålarna blir exakt lika breda som valen
  const oppen = meny !== null;
  useLayoutEffect(() => {
    if (!oppen) { setFoljer(null); return; }
    setStorlek(valRef.current.map((el) => { const r = el?.getBoundingClientRect(); return r !== undefined && r.width > 0 ? { w: r.width, h: r.height } : undefined; }));
  }, [oppen]); // eslint-disable-line react-hooks/exhaustive-deps
  const stangHelt = () => { setFoljer(null); stang(); };
  const bage = meny === null ? null : bagMeny(meny, amnen.length, bredd);
  const pos = bage?.lagen ?? [];
  const topp = pos.length === 0 ? null : { x: pos.reduce((a, p) => a + p.x, 0) / pos.length, y: Math.max(14, Math.min(...pos.map((p) => p.y)) - 40) };
  const lyser = (i: number) => foljer?.i === i && foljer.andel >= STRALE_LYS;
  return (
    <>
      <button type="button" className="mb-hallbar" aria-current={aktiv ? 'page' : undefined} aria-haspopup="menu" aria-expanded={meny !== null}
        title="Resultat per klass och ämne. Håll fingret kvar och följ strålen till ett ämne." {...handelser}>{children}</button>
      {meny !== null && bage !== null && (<>
        {meny.fast && <div className="mb-navmeny-fang" data-testid="navfang" onPointerDown={stangHelt} />}
        <div className={`mb-navmeny mb-amnesmeny${meny.fast ? ' fast' : ''}`} role="menu" aria-label={`Ämnen i ${rubrik}`}>
          {!meny.fast && amnen.length > 0 && (
            <Straler start={bage.mitt} val={malen(bage).map((mm, i) => ({ nyckel: amnen[i].id, mal: mm }))} attribut="val" testid="straler"
              foljer={foljer === null || amnen[foljer.i] === undefined ? [] : [{ nyckel: amnen[foljer.i].id, andel: foljer.andel }]}>
              {Math.hypot(bage.mitt.x - meny.x, bage.mitt.y - meny.y) > 12 && <circle className="mb-svepnav" cx={bage.mitt.x} cy={bage.mitt.y} r={6} />}
            </Straler>
          )}
          {topp !== null && <small className="mb-amnesmeny-klass" style={{ left: topp.x, top: topp.y }}>{rubrik}</small>}
          {amnen.length === 0 && <p className="mb-mut mb-amnesmeny-tom" style={{ left: Math.max(90, Math.min(bredd - 90, meny.x)), top: Math.max(30, meny.y - 90) }}>Klassen har inga ämnen.</p>}
          {amnen.map((a, i) => (
            <button key={a.id} ref={(el) => { valRef.current[i] = el; }} type="button" role="menuitem" data-amne={a.id} tabIndex={meny.fast ? 0 : -1} style={{ left: pos[i].x, top: pos[i].y }}
              className={`mb-svepval${lyser(i) ? ' over' : ''}${a.id === valt ? ' vald' : ''}`} aria-current={a.id === valt ? 'true' : undefined}
              onClick={() => { valj(a.id); stangHelt(); }}>{a.namn}</button>
          ))}
        </div>
      </>)}
    </>
  );
}
