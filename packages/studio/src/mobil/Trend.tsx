/**
 * Del 286 · Trendkurvan i mobilvyn: klassens snitt på de senaste läxförhören eller exit ticketsen.
 * Kurvan visas på skärmens undre halva så länge fingret hålls kvar på ”Läxförhör” eller ”Exit ticket”,
 * så att fingret inte skymmer den. En tunn grön linje visar gränsen för godkänt.
 * Kurvan beskriver resultaten — den drar inga slutsatser.
 */
import React, { useEffect, useRef, useState } from 'react';
import type { MobilTrend, MobilTrendTyp } from '@planner/kernel';

/** Tiden fingret ska ligga kvar innan kurvan visas — samma som för namnen i startstödet. */
export const TREND_HALLTID_MS = 300;

const TYP: Record<MobilTrendTyp, { en: string; flera: string; inga: string; rubrik: string }> = {
  'socrative-laxforhor': { en: 'läxförhör', flera: 'läxförhören', inga: 'läxförhör', rubrik: 'Läxförhör' },
  'socrative-exit': { en: 'exit ticket', flera: 'exit ticketsen', inga: 'exit tickets', rubrik: 'Exit ticket' },
};
const DAG = ['sön', 'mån', 'tis', 'ons', 'tor', 'fre', 'lör'];
const datumKort = (datum: string) => { const d = new Date(`${datum}T12:00:00`); return `${d.getDate()}/${d.getMonth() + 1}`; };
const dagKort = (datum: string) => `${DAG[new Date(`${datum}T12:00:00`).getDay()]} ${datumKort(datum)}`;

/** Vilken trendkurva en rad på tavlan hör till — ”Läxförhör” eller ”Exit ticket”; annars null. */
export function trendTypFor(text: string): MobilTrendTyp | null {
  if (/läxförhör/i.test(text)) return 'socrative-laxforhor';
  if (/exit\s*ticket/i.test(text)) return 'socrative-exit';
  return null;
}

/**
 * Y-axelns skala: alltid upp till 100 %, och nedåt så långt att både det lägsta snittet och gränsen
 * för godkänt får plats med luft under. Stegen är jämna tiotal (eller 20/25 när spannet är stort).
 */
export function trendSkala(varden: readonly number[], krav: number): { min: number; steg: number; streck: number[] } {
  const lagst = Math.max(0, Math.min(krav, ...varden) - 10);
  const spann = 100 - lagst;
  const steg = spann <= 40 ? 10 : spann <= 60 ? 20 : 25;
  const min = Math.max(0, 100 - Math.ceil(spann / steg) * steg);
  const streck: number[] = [];
  for (let v = min; v <= 100; v += steg) streck.push(v);
  return { min, steg, streck };
}

const B = 328, H = 200;
const VANSTER = 34, HOGER = 14, TOPP = 24, BOTTEN = 24;

function Kurva({ trend }: { trend: MobilTrend }) {
  const p = trend.punkter;
  const skala = trendSkala(p.map((x) => x.snitt), trend.krav);
  const x = (i: number) => (p.length === 1 ? (VANSTER + B - HOGER) / 2 : VANSTER + 8 + (i * (B - HOGER - VANSTER - 16)) / (p.length - 1));
  const y = (v: number) => TOPP + ((100 - v) * (H - TOPP - BOTTEN)) / (100 - skala.min);
  const t = TYP[trend.kalla];
  const beskrivning = `Klassens snitt på ${p.length === 1 ? `ett ${t.en}` : `de ${p.length} senaste ${t.flera}`}: ${p.map((q) => `${q.snitt}`).join(', ')} procent. Godkänt från ${trend.krav} procent.`;
  return (
    <svg className="mb-trend-kurva" viewBox={`0 0 ${B} ${H}`} role="img" aria-label={beskrivning}>
      {skala.streck.map((v) => (
        <g key={v}>
          <line className="mb-trend-rutnat" x1={VANSTER} x2={B - HOGER} y1={y(v)} y2={y(v)} />
          <text className="mb-trend-axel" x={VANSTER - 6} y={y(v) + 4} textAnchor="end">{v}</text>
        </g>
      ))}
      <line className="mb-trend-godkant" data-krav={trend.krav} x1={VANSTER} x2={B - HOGER} y1={y(trend.krav)} y2={y(trend.krav)} />
      {p.length > 1 && <polyline className="mb-trend-linje" points={p.map((q, i) => `${x(i).toFixed(1)},${y(q.snitt).toFixed(1)}`).join(' ')} />}
      {p.map((q, i) => (
        <g key={`${q.prov}|${q.datum}`}>
          <circle className="mb-trend-punkt" cx={x(i)} cy={y(q.snitt)} r={4} />
          <text className={`mb-trend-varde${i === p.length - 1 ? ' sist' : ''}`} x={x(i)} y={y(q.snitt) - 9} textAnchor="middle">{q.snitt}</text>
        </g>
      ))}
      <text className="mb-trend-axel" x={p.length === 1 ? x(0) : VANSTER} y={H - 6} textAnchor={p.length === 1 ? 'middle' : 'start'}>{datumKort(p[0].datum)}</text>
      {p.length > 1 && <text className="mb-trend-axel" x={B - HOGER} y={H - 6} textAnchor="end">{datumKort(p[p.length - 1].datum)}</text>}
    </svg>
  );
}

/** Panelen på skärmens undre halva. `plats` = klassen och ämnet, t.ex. ”8B Matematik”. */
export function Trendpanel({ trend, plats }: { trend: MobilTrend; plats: string }) {
  const t = TYP[trend.kalla];
  const p = trend.punkter;
  const sist = p[p.length - 1];
  return (
    <div className="mb-trend" role="status" aria-label={`Trendkurva för ${t.en}`}>
      <header>
        <b>{t.rubrik} · klassens snitt</b>
        <small>{plats}{p.length > 0 ? ` · ${p.length === 1 ? `1 ${t.en}` : `de ${p.length} senaste`}` : ''}</small>
      </header>
      {p.length === 0
        ? <p className="mb-mut">Inga {t.inga} är inlästa för {plats}.</p>
        : (<>
          <div className="mb-trend-forklaring"><span><i className="snitt" />Snitt i procent</span><span><i className="godkant" />Godkänt från {trend.krav} %</span></div>
          <Kurva trend={trend} />
          <small className="mb-trend-sist">Senaste: {sist.prov} · {dagKort(sist.datum)} · {sist.snitt} % · {sist.antal} {sist.antal === 1 ? 'elev' : 'elever'}</small>
        </>)}
    </div>
  );
}

/**
 * En yta att hålla fingret på. Kurvan visas efter en kort stund och så länge fingret ligger kvar
 * (eller mellanslag/Enter hålls nere); släpps fingret eller börjar sidan rullas försvinner den.
 */
export function TrendHall({ trend, plats, className, etikett, children }: { trend: MobilTrend; plats: string; className: string; etikett: string; children: React.ReactNode }) {
  const [visas, setVisas] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const ned = () => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setVisas(true), TREND_HALLTID_MS); };
  const upp = () => { window.clearTimeout(timer.current); setVisas(false); };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <>
      <button type="button" className={`${className} mb-trendyta${visas ? ' aktiv' : ''}`} aria-label={etikett} aria-pressed={visas} title="Håll fingret kvar för att se klassens trendkurva"
        onPointerDown={ned} onPointerUp={upp} onPointerLeave={upp} onPointerCancel={upp} onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) setVisas(true); }} onKeyUp={upp} onBlur={upp}>{children}</button>
      {visas && <Trendpanel trend={trend} plats={plats} />}
    </>
  );
}
