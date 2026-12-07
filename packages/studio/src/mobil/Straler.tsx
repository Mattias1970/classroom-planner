/**
 * Del 310 · Strålarna i svepmenyerna — samma i alla (veckorna under Schema och grupperna i Resultat): från menyns mitt
 * växer en genomskinlig ljusstråle mot varje val, smal vid mitten och lika bred som valet där den slutar (Del 306).
 * Strålen fingret följer fylls så långt fingret har kommit, och de andra bleknar.
 */
import React, { useId } from 'react';
import { stralePunkter, type Stralmal } from './gester.js';

export interface StraleVal {
  /** Valets nyckel — skrivs som `data-<attribut>` på strålen. */
  nyckel: string;
  mal: Stralmal;
  /** Strålen visas bara när fingret följer den (mellanlägena mellan två val). */
  dold?: boolean;
}

const punkter = (p: Array<{ x: number; y: number }>) => p.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ');

/** Strålens mål: valets mitt och dess bredd tvärs strålen (ett val rakt ovanför mitten ger valets bredd). */
export function stralmal(start: { x: number; y: number }, mitt: { x: number; y: number }, s: { w: number; h: number }): Stralmal {
  const vx = mitt.x - start.x; const vy = mitt.y - start.y;
  const L = Math.hypot(vx, vy) || 1;
  return { x: mitt.x, y: mitt.y, halv: (Math.abs(vy / L) * s.w + Math.abs(vx / L) * s.h) / 2 };
}

export function Straler({ start, val, foljer, attribut = 'strale', testid, children }: {
  start: { x: number; y: number };
  val: StraleVal[];
  /** Strålarna fingret följer, och hur långt det har kommit längs dem (0–1). */
  foljer: ReadonlyArray<{ nyckel: string; andel: number }>;
  attribut?: string;
  testid?: string;
  children?: React.ReactNode;
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bredd = typeof window === 'undefined' ? 360 : window.innerWidth;
  const hojd = typeof window === 'undefined' ? 700 : window.innerHeight;
  const foljs = new Map(foljer.map((f) => [f.nyckel, f.andel]));
  const synliga = val.filter((v) => v.dold !== true || foljs.has(v.nyckel));
  return (
    <svg className={`mb-straler${foljer.length > 0 ? ' foljer' : ''}`} width={bredd} height={hojd} viewBox={`0 0 ${bredd} ${hojd}`} aria-hidden="true" data-testid={testid}>
      <defs>
        {synliga.map((v) => (
          <linearGradient key={v.nyckel} id={`${id}-strale-${v.nyckel}`} gradientUnits="userSpaceOnUse" x1={start.x} y1={start.y} x2={v.mal.x} y2={v.mal.y}>
            <stop offset="0" className="mb-strale-borjan" /><stop offset="1" className="mb-strale-slut" />
          </linearGradient>
        ))}
      </defs>
      {synliga.map((v, k) => (
        <polygon key={v.nyckel} className={`mb-strale${foljs.has(v.nyckel) ? ' over' : ''}${v.dold === true ? ' mellan' : ''}`} {...{ [`data-${attribut}`]: v.nyckel }}
          points={punkter(stralePunkter(start, v.mal))} fill={`url(#${id}-strale-${v.nyckel})`}
          style={{ transformOrigin: `${start.x}px ${start.y}px`, animationDelay: v.dold === true ? '0ms' : `${k * 40}ms` }} />
      ))}
      {foljer.map((f) => {
        const v = val.find((x) => x.nyckel === f.nyckel);
        return v === undefined ? null : <polygon key={`fyll-${f.nyckel}`} className="mb-strale-fyll" points={punkter(stralePunkter(start, v.mal, f.andel))} />;
      })}
      {children}
    </svg>
  );
}

/**
 * Del 312 · Bågarna för menyer med flera val (ämnena under Resultat-knappen): spridning i grader, inre och yttre radie
 * och vilka val som står på den yttre — framräknat så att valen (cirka 108 × 46 punkter) inte hamnar på varandra, att
 * ingen stråle går genom ett annat val och att bågen ryms på en telefon som är 360 punkter bred.
 */
const BAGAR: Record<number, { S: number; rI: number; rO: number; yttre: (i: number, n: number) => boolean }> = {
  1: { S: 0, rI: 140, rO: 140, yttre: () => false },
  2: { S: 70, rI: 140, rO: 140, yttre: () => false },
  3: { S: 120, rI: 140, rO: 140, yttre: () => false },
  4: { S: 135, rI: 125, rO: 150, yttre: (i, n) => i > 0 && i < n - 1 },
  5: { S: 130, rI: 125, rO: 210, yttre: (i) => i % 2 === 1 },
};
/** Fler än fem val: samma mönster som för fem, bredare. */
const BAGE_MANGA = { S: 150, rI: 125, rO: 215, yttre: (i: number) => i % 2 === 1 };

/**
 * Del 312 · Val på en båge ovanför menyns mitt. Mitten är fingret, eller närmaste punkt där hela bågen ryms på
 * skärmen — fingrets rörelse räknas då från mitten (som i trendkurvans meny).
 */
export function bagMeny(finger: { x: number; y: number }, antal: number, bredd: number, marg = 58): { mitt: { x: number; y: number }; lagen: Array<{ x: number; y: number }> } {
  if (antal === 0) return { mitt: { ...finger }, lagen: [] };
  const b = BAGAR[antal] ?? BAGE_MANGA;
  const steg = antal === 1 ? 0 : b.S / (antal - 1);
  const ut = Array.from({ length: antal }, (_, i) => {
    const vinkel = ((-90 + (i - (antal - 1) / 2) * steg) * Math.PI) / 180;
    const r = b.yttre(i, antal) ? b.rO : b.rI;
    return { x: r * Math.cos(vinkel), y: r * Math.sin(vinkel) };
  });
  const minx = Math.min(...ut.map((p) => p.x)); const maxx = Math.max(...ut.map((p) => p.x)); const miny = Math.min(...ut.map((p) => p.y));
  const lag = marg - minx; const hog = bredd - marg - maxx;
  const mitt = { x: lag > hog ? bredd / 2 : Math.max(lag, Math.min(hog, finger.x)), y: Math.max(finger.y, 30 - miny) };
  return { mitt, lagen: ut.map((p) => ({ x: mitt.x + p.x, y: mitt.y + p.y })) };
}
