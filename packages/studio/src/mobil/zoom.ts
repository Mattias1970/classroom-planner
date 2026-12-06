/**
 * Del 295 · Knipzoom på diagrammen i mobilvyn, och det liggande läget.
 *
 * Zoomen ändrar diagrammets viewBox: två fingrar som sprids isär zoomar in kring punkten mellan fingrarna, och
 * fingrarna flyttar bilden när de dras. Ett dubbeltryck (eller knappen 1:1) visar hela diagrammet igen.
 * Allt i diagrammet förstoras, också text och linjer — som ett förstoringsglas.
 *
 * Liggande: när telefonen vrids fyller diagrammet hela skärmen och blir bredare, så att det syns större.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface Vy { x: number; y: number; w: number; h: number }
/** Så mycket diagrammet kan förstoras. */
export const MAX_ZOOM = 4;
/** Två tryck inom så här lång tid är ett dubbeltryck. */
const DUBBELTRYCK_MS = 320;

type Ruta = { left: number; top: number; width: number; height: number };

/** Punkten på skärmen i diagrammets koordinater, när vyn ritas centrerad i rutan med bibehållna proportioner. */
export function skarmTillVy(x: number, y: number, vy: Vy, ruta: Ruta): { x: number; y: number } {
  const s = Math.min(ruta.width / vy.w, ruta.height / vy.h);
  if (!(s > 0)) return { x: vy.x + vy.w / 2, y: vy.y + vy.h / 2 };
  const ox = ruta.left + (ruta.width - vy.w * s) / 2;
  const oy = ruta.top + (ruta.height - vy.h * s) / 2;
  return { x: vy.x + (x - ox) / s, y: vy.y + (y - oy) / s };
}

/**
 * Vyn efter en knipning: `start` är vyn och fingrarnas avstånd och mittpunkt när knipningen började, `nu` fingrarnas
 * avstånd och mittpunkt nu. Punkten som låg under mittpunkten följer med fingrarna. Vyn hålls inom diagrammet.
 */
export function nypVy(start: { vy: Vy; avstand: number; mitt: { x: number; y: number } }, nu: { avstand: number; mitt: { x: number; y: number } }, ruta: Ruta, hel: { w: number; h: number }): Vy {
  const z0 = hel.w / start.vy.w;
  const z = Math.min(MAX_ZOOM, Math.max(1, start.avstand > 0 ? (z0 * nu.avstand) / start.avstand : z0));
  const w = hel.w / z; const h = hel.h / z;
  const fast = skarmTillVy(start.mitt.x, start.mitt.y, start.vy, ruta);
  // Var den punkten ska ligga i den nya vyn: samma andel av rutan som fingrarnas mittpunkt nu
  const s = Math.min(ruta.width / w, ruta.height / h);
  const ox = ruta.left + (ruta.width - w * s) / 2;
  const oy = ruta.top + (ruta.height - h * s) / 2;
  const x = fast.x - (nu.mitt.x - ox) / s;
  const y = fast.y - (nu.mitt.y - oy) / s;
  return { x: Math.min(hel.w - w, Math.max(0, x)), y: Math.min(hel.h - h, Math.max(0, y)), w, h };
}

export const vyText = (v: Vy): string => `${+v.x.toFixed(2)} ${+v.y.toFixed(2)} ${+v.w.toFixed(2)} ${+v.h.toFixed(2)}`;

/**
 * Zoomen för ett diagram som är `bredd` × `hojd` stort. Ger viewBox, händelserna som läggs på svg-elementet och
 * en funktion som visar hela diagrammet igen. Zoomen nollställs när diagrammets storlek ändras (telefonen vrids).
 */
export function useNypZoom(bredd: number, hojd: number) {
  const hel = { x: 0, y: 0, w: bredd, h: hojd };
  const [vy, setVy] = useState<Vy>(hel);
  const vyRef = useRef(vy); vyRef.current = vy;
  const fingrar = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ vy: Vy; avstand: number; mitt: { x: number; y: number } } | null>(null);
  const senasteTryck = useRef(0);
  const rorelse = useRef(0);
  useEffect(() => { setVy({ x: 0, y: 0, w: bredd, h: hojd }); fingrar.current.clear(); start.current = null; }, [bredd, hojd]);
  const aterstall = useCallback(() => setVy({ x: 0, y: 0, w: bredd, h: hojd }), [bredd, hojd]);
  const matt = () => {
    const p = [...fingrar.current.values()];
    return { avstand: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), mitt: { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 } };
  };
  const ned = (e: React.PointerEvent<SVGSVGElement>) => {
    fingrar.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    rorelse.current = 0;
    if (fingrar.current.size === 2) start.current = { vy: vyRef.current, ...matt() };
  };
  const ror = (e: React.PointerEvent<SVGSVGElement>) => {
    const forra = fingrar.current.get(e.pointerId);
    if (forra === undefined) return;
    rorelse.current += Math.hypot(e.clientX - forra.x, e.clientY - forra.y);
    fingrar.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingrar.current.size < 2 || start.current === null) return;
    // två fingrar: knipning — ingen annan gest (t.ex. varvet som visar alla kurvor) ska räkna rörelsen
    e.stopPropagation();
    setVy(nypVy(start.current, matt(), e.currentTarget.getBoundingClientRect(), { w: bredd, h: hojd }));
  };
  const upp = (e: React.PointerEvent<SVGSVGElement>) => {
    const varTva = fingrar.current.size >= 2;
    fingrar.current.delete(e.pointerId);
    if (fingrar.current.size < 2) start.current = null;
    if (varTva) { e.stopPropagation(); senasteTryck.current = 0; return; }
    // dubbeltryck med ett finger som knappt rörde sig: hela diagrammet igen
    if (e.type === 'pointerup' && rorelse.current < 10) {
      const nu = Date.now();
      if (nu - senasteTryck.current < DUBBELTRYCK_MS) { aterstall(); senasteTryck.current = 0; } else senasteTryck.current = nu;
    }
  };
  return {
    viewBox: vyText(vy),
    zoom: bredd / vy.w,
    aterstall,
    handelser: { onPointerDown: ned, onPointerMove: ror, onPointerUp: upp, onPointerCancel: upp },
  };
}

/** Telefonen ligger ner: liggande och låg skärm (en telefon, inte en dator med brett fönster). */
const LIGGANDE = '(orientation: landscape) and (max-height: 500px)';

/** Ligger telefonen ner? Följer vridningen. I en miljö utan matchMedia (testerna) är den stående. */
export function useLiggande(): boolean {
  const las = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(LIGGANDE).matches;
  const [liggande, setLiggande] = useState(las);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(LIGGANDE);
    const byt = () => setLiggande(mq.matches);
    mq.addEventListener('change', byt);
    window.addEventListener('resize', byt);
    return () => { mq.removeEventListener('change', byt); window.removeEventListener('resize', byt); };
  }, []);
  return liggande;
}

/**
 * Diagrammets bredd i viewBox-enheter: stående den vanliga, liggande så bred att diagrammet fyller skärmen utan att
 * dras ut (höjden är fast). `reserverat` = punkterna ovanför och under diagrammet (rubrik, förklaring, knappar).
 */
export function diagramBredd(liggande: boolean, hojd: number, fonster: { bredd: number; hojd: number }, reserverat: number, staende = 328): number {
  if (!liggande) return staende;
  const yta = { bredd: fonster.bredd - 32, hojd: fonster.hojd - reserverat };
  if (!(yta.bredd > 0 && yta.hojd > 0)) return staende;
  return Math.round(Math.min(1000, Math.max(staende, (hojd * yta.bredd) / yta.hojd)));
}

/** Del 301 · Diagrampanelens höjd som andel av skärmen: hälften som förut, upp till tre fjärdedelar när överkanten dras upp. */
export const TREND_ANDEL_MIN = 0.5;
export const TREND_ANDEL_MAX = 0.75;

/** Del 301 · Andelen när panelens överkant dras till `overkant` (px från skärmens topp), inom gränserna. */
export function trendAndel(overkant: number, fonsterHojd: number): number {
  if (!(fonsterHojd > 0) || !Number.isFinite(overkant)) return TREND_ANDEL_MIN;
  return Math.min(TREND_ANDEL_MAX, Math.max(TREND_ANDEL_MIN, 1 - overkant / fonsterHojd));
}

/**
 * Del 301 · Diagrammets höjd i viewBox-enheter när panelen är `andel` av skärmen: så hög att diagrammet fyller den
 * större ytan (då blir skalan högre och kurvorna lättare att läsa), aldrig lägre än vanligt. Vid hälften som förut.
 */
export function diagramHojd(andel: number, fonster: { bredd: number; hojd: number }, reserverat: number, bredd: number, hojd: number): number {
  if (andel <= TREND_ANDEL_MIN + 0.001) return hojd;
  const yta = { bredd: fonster.bredd - 32, hojd: fonster.hojd * andel - reserverat };
  if (!(yta.bredd > 0 && yta.hojd > 0)) return hojd;
  return Math.round(Math.min(hojd * 3, Math.max(hojd, (bredd * yta.hojd) / yta.bredd)));
}
