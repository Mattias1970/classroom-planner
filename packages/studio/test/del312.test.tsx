// @vitest-environment jsdom
/**
 * Del 312 · Resultat-knappens ämnen på en båge med samma strålar som i Schema, och tunnare linjer i graferna.
 * (Trendklusters testkolumner, reglaget längst ned och veckan i schemahuvudet: trendkluster312.test.tsx.)
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { bagMeny } from '../src/mobil/Straler';

describe('Del 312 · ämnesbågen och linjerna', () => {
  it('ämnena på en båge: valen hamnar inte på varandra, ryms på skärmen och strålarna går inte genom andra val', () => {
    expect(bagMeny({ x: 180, y: 660 }, 0, 360).lagen).toEqual([]);
    expect(bagMeny({ x: 180, y: 660 }, 1, 360).lagen.map((p) => [Math.round(p.x), Math.round(p.y)])).toEqual([[180, 520]]);   // rakt upp
    for (const antal of [2, 3, 4, 5]) {
      for (const x of [40, 180, 320]) {
        const { mitt: nav, lagen: p } = bagMeny({ x, y: 660 }, antal, 360);
        expect(p).toHaveLength(antal);
        for (const q of p) {
          expect(q.y).toBeLessThan(nav.y - 40);                                       // ovanför navet
          expect(q.x).toBeGreaterThanOrEqual(57.9); expect(q.x).toBeLessThanOrEqual(302.1);   // inom skärmen
        }
        for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
          expect(Math.abs(p[i].x - p[j].x) >= 108 || Math.abs(p[i].y - p[j].y) >= 46).toBe(true);   // inte på varandra
        }
        for (let j = 0; j < p.length; j++) for (let i = 0; i < p.length; i++) {
          if (i === j) continue;
          for (let t = 0.05; t <= 1; t += 0.05) {                                    // strålen till j går inte genom i
            const sx = nav.x + (p[j].x - nav.x) * t; const sy = nav.y + (p[j].y - nav.y) * t;
            expect(Math.abs(sx - p[i].x) < 54 && Math.abs(sy - p[i].y) < 23).toBe(false);
          }
        }
      }
    }
    // mitt på skärmen är navet fingret; vid kanten flyttas navet så att bågen ryms
    expect(bagMeny({ x: 180, y: 660 }, 3, 360).mitt).toEqual({ x: 180, y: 660 });
    expect(bagMeny({ x: 315, y: 660 }, 2, 360).mitt.x).toBeLessThan(315);
  });

  it('linjerna i graferna är tunnare och blir inte tjockare när diagrammet zoomas', () => {
    const css = readFileSync(resolve(__dirname, '../src/mobil/mobil.css'), 'utf-8');
    const sista = (val: string) => { const m = [...css.matchAll(new RegExp(`^${val.replace(/[.]/g, '\\.')} \\{ stroke-width: ([\\d.]+); \\}`, 'gm'))]; return Number(m[m.length - 1]?.[1]); };
    expect(sista('.mb-trend-linje')).toBe(1.5);
    expect(sista('.mb-trend-elev')).toBe(1);
    expect(sista('.mb-trend-godkant')).toBe(1);
    expect(sista('.mb-trend-klasselev')).toBe(1);
    expect(css).toContain('.mb-trend-kurva line, .mb-trend-kurva path, .mb-trend-kurva polyline { vector-effect: non-scaling-stroke; }');
  });
});
