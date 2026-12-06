/**
 * Del 308 · Kunskapskedjans ringar — samma ring på datorn och i mobilen.
 *
 * En ring visar en procentsats som en båge från klockan tolv och medsols. Kvartilerna 0, 25, 50 och 75 % är
 * markerade med streck och siffror runt ringen, förhörsgränsen (70 % för exit tickets, 90 % för läxförhör) med ett
 * grönt streck och jämförelsen (klassen eller andra klassen) med en grå ring på bågen. Allt förklaras också i text,
 * aldrig bara med färg.
 */
import React, { useEffect, useState } from 'react';
import { RING_KVARTILER, KEDJA_GRANS } from '@planner/kernel';
import './kunskap.css';

export const KEDJA_FARG = '#5B4FD6';
const R = 38;
const OMKRETS = 2 * Math.PI * R;
const vinkel = (p: number) => (p / 100) * 2 * Math.PI - Math.PI / 2;
const pa = (p: number, r: number): [number, number] => [50 + r * Math.cos(vinkel(p)), 50 + r * Math.sin(vinkel(p))];
const avr = (x: number) => Math.round(x * 10) / 10;

/** Var en kvartils siffra står och hur den ligger an mot ringen (ovanför, till höger, under, till vänster). */
function kvartilText(p: number): { x: number; y: number; ankare: 'start' | 'middle' | 'end' } {
  const [x, y] = pa(p, 51);
  if (p === 0) return { x, y: y - 1, ankare: 'middle' };
  // 25 och 75 står strax ovanför strecket, så att de inte krockar med länken mellan ringarna
  if (p === 25) return { x: x - 3, y: y - 6, ankare: 'start' };
  if (p === 50) return { x, y: y + 8, ankare: 'middle' };
  return { x: x + 3, y: y - 6, ankare: 'end' };
}

export interface RingProps {
  varde: number | null;
  /** Förhörsgränsen som grönt streck (70 eller 90). */
  grans?: number | null;
  /** Jämförelsen som grå ring på bågen. */
  jamforelse?: number | null;
  etikett: string;
  farg?: string;
  /** Tar bort kvartilernas siffror — strecken står kvar. */
  utanSiffror?: boolean;
  /** Liten ring (mobilen): kvartilerna utan procenttecken och med större siffror, så att de går att läsa. */
  kompakt?: boolean;
  className?: string;
}

/** En ring med kvartilerna 0, 25, 50 och 75 %. */
export function Ring({ varde, grans = null, jamforelse = null, etikett, farg = KEDJA_FARG, utanSiffror = false, kompakt = false, className }: RingProps) {
  const v = varde === null ? 0 : Math.max(0, Math.min(100, varde));
  // Bågen ritas från noll när ringen visas första gången eller värdet ändras (ingen rörelse med reducerad rörelse — se CSS)
  const [visad, setVisad] = useState(0);
  useEffect(() => { const id = requestAnimationFrame(() => setVisad(v)); return () => cancelAnimationFrame(id); }, [v]);
  const text = varde === null ? `${etikett}: inget underlag` : `${etikett}: ${Math.round(varde)} procent${grans !== null ? `, förhörsgräns ${grans} procent` : ''}${jamforelse !== null ? `, jämförelse ${Math.round(jamforelse)} procent` : ''}`;
  return (
    <svg viewBox="-16 -14 132 130" className={`kk-ring${className !== undefined ? ` ${className}` : ''}`} role="img" aria-label={text}>
      <title>{text}</title>
      <circle cx="50" cy="50" r={R} className="kk-ring-spar" />
      {varde !== null && (
        <circle cx="50" cy="50" r={R} className="kk-ring-bage" stroke={farg} strokeDasharray={OMKRETS} strokeDashoffset={OMKRETS * (1 - visad / 100)} transform="rotate(-90 50 50)" />
      )}
      {RING_KVARTILER.map((p) => {
        const [x1, y1] = pa(p, 32); const [x2, y2] = pa(p, 44);
        const t = kvartilText(p);
        return (
          <g key={p} className="kk-kvartil">
            <line x1={avr(x1)} y1={avr(y1)} x2={avr(x2)} y2={avr(y2)} className="kk-kvartil-halo" />
            <line x1={avr(x1)} y1={avr(y1)} x2={avr(x2)} y2={avr(y2)} className="kk-kvartil-streck" />
            {!utanSiffror && <text x={avr(t.x)} y={avr(t.y)} textAnchor={t.ankare} className={`kk-kvartil-text${kompakt ? ' kompakt' : ''}`}>{kompakt ? p : `${p} %`}</text>}
          </g>
        );
      })}
      {grans !== null && (() => { const [x1, y1] = pa(grans, 30); const [x2, y2] = pa(grans, 46); return <line x1={avr(x1)} y1={avr(y1)} x2={avr(x2)} y2={avr(y2)} className="kk-grans" />; })()}
      {jamforelse !== null && (() => { const [x, y] = pa(Math.max(0, Math.min(100, jamforelse)), R); return <circle cx={avr(x)} cy={avr(y)} r="4.6" className="kk-jamforelse" />; })()}
      <text x="50" y="56" textAnchor="middle" className="kk-ring-tal">{varde === null ? '–' : Math.round(varde)}{varde !== null && <tspan className="kk-ring-procent" dx="1">%</tspan>}</text>
    </svg>
  );
}

export type KedjaTyp = 'klass' | 'elev' | 'lektion';
const LANKAR: Record<KedjaTyp, Array<{ namn: string; vad: string; grans: number | null }>> = {
  klass: [
    { namn: 'På lektionen', vad: 'exit ticket, nya begrepp', grans: KEDJA_GRANS.lektion },
    { namn: 'Efter läxan', vad: 'samma begrepp i nästa läxförhör', grans: KEDJA_GRANS.laxa },
    { namn: 'Sitter kvar', vad: 'rätt även i läxförhöret därefter', grans: null },
  ],
  elev: [
    { namn: 'På lektionen', vad: 'exit ticket, nya begrepp', grans: KEDJA_GRANS.lektion },
    { namn: 'Efter läxan', vad: 'samma begrepp i nästa läxförhör', grans: KEDJA_GRANS.laxa },
    { namn: 'Sitter kvar', vad: 'rätt även i läxförhöret därefter', grans: null },
  ],
  lektion: [
    { namn: 'Läxförhör', vad: 'i början av lektionen', grans: KEDJA_GRANS.laxa },
    { namn: 'Exit ticket', vad: 'lektionens nya begrepp', grans: KEDJA_GRANS.lektion },
    { namn: 'Nästa gång', vad: 'samma begrepp i nästa läxförhör', grans: KEDJA_GRANS.laxa },
  ],
};
const pe = (x: number) => { const v = Math.round(x); return `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v)}`; };

export interface KedjaProps {
  varden: [number | null, number | null, number | null];
  jamforelse?: [number | null, number | null, number | null] | null;
  typ: KedjaTyp;
  /** Vad kedjan gäller ('Klass 8B', 'Anna', 'Lektionen') — i förklaringen under ringarna. */
  namn: string;
  /** Vad jämförelsen är ('8A', 'Klassen'). */
  jamforelseNamn?: string;
  kompakt?: boolean;
}

/** Tre ringar med länkar emellan: förändringen från första till andra länken står på länken. */
export function Kedja({ varden, jamforelse = null, typ, namn, jamforelseNamn, kompakt = false }: KedjaProps) {
  const l = LANKAR[typ];
  const [a, b, c] = varden;
  const led1 = typ === 'lektion' ? null : a !== null && b !== null ? b - a : null;
  const led2 = typ === 'lektion' && b !== null && c !== null ? c - b : null;
  const Led = ({ tal, text }: { tal: number | null; text: string }) => (
    <div className={`kk-led${tal === null ? ' utan-tal' : ''}`} aria-hidden="true">
      <div className="kk-led-streck" />
      {tal !== null && <div className={`kk-led-tal${tal < 0 ? ' neg' : ''}`}>{pe(tal)}</div>}
      <div className="kk-led-text">{text}</div>
    </div>
  );
  return (
    <div className={`kk-kedja-yta${kompakt ? ' kompakt' : ''}`}>
      <div className="kk-kedja">
        {[0, 1, 2].map((i) => (
          <React.Fragment key={i}>
            {i === 1 && <Led tal={led1} text={typ === 'lektion' ? 'samma lektion' : 'med läxan'} />}
            {i === 2 && <Led tal={led2} text={typ === 'lektion' ? 'till nästa gång' : 'nästa läxförhör'} />}
            <div className="kk-lank">
              <Ring varde={varden[i]!} grans={l[i]!.grans} jamforelse={jamforelse?.[i] ?? null} etikett={`${namn}, ${l[i]!.namn.toLowerCase()}`} kompakt={kompakt} />
              <div className="kk-lank-namn">{l[i]!.namn}</div>
              {!kompakt && <div className="kk-lank-vad">{l[i]!.vad}</div>}
            </div>
          </React.Fragment>
        ))}
      </div>
      <div className="kk-kedja-forklaring">
        <span><i className="kk-prick" style={{ background: KEDJA_FARG }} />{namn}</span>
        {jamforelse !== null && jamforelseNamn !== undefined && <span><i className="kk-prick kk-prick-ihalig" />{jamforelseNamn}</span>}
        <span><i className="kk-streck-gron" />förhörsgräns</span>
        <span><i className="kk-streck-gra" />kvartiler 0, 25, 50, 75 %</span>
      </div>
      {c === null && a === null && b === null && <p className="kk-mut">Inget underlag ännu: kedjan behöver en exit ticket och läxförhöret efter den.</p>}
    </div>
  );
}
