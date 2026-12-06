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
