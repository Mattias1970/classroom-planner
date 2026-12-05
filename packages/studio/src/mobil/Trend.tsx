/**
 * Del 286 · Trendkurvan i mobilvyn: klassens snitt på de senaste läxförhören eller exit ticketsen.
 * Kurvan visas på skärmens undre halva så länge fingret hålls kvar på ”Läxförhör” eller ”Exit ticket”,
 * så att fingret inte skymmer den. En tunn grön linje visar gränsen för godkänt.
 * Kurvan beskriver resultaten — den drar inga slutsatser.
 */
import React, { useEffect, useRef, useState } from 'react';
import { isoVecka, type MobilTrend, type MobilTrendTyp } from '@planner/kernel';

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

const DAG2 = ['må', 'ti', 'on', 'to', 'fr', 'lö', 'sö'];
/** Dagar sedan 1970-01-01 — för att räkna med datum utan tidszoner. */
const dagnr = (datum: string) => Math.round(Date.UTC(Number(datum.slice(0, 4)), Number(datum.slice(5, 7)) - 1, Number(datum.slice(8, 10))) / 86400000);
/** Veckodagen med måndag = 0. */
const veckodag = (n: number) => (((n + 3) % 7) + 7) % 7;
const tillDatum = (n: number) => new Date(n * 86400000).toISOString().slice(0, 10);

/**
 * Del 287 · Tidsaxeln: hela veckor från veckan med det första tillfället till veckan med det sista. Varje vecka
 * är lika bred och har fem platser (måndag–fredag; ett tillfälle på en helg läggs på fredagens plats).
 * `lage` = tillfällets plats längs axeln, 0–1. `granser` = veckornas början (och den sista veckans slut), 0–1.
 */
export function trendTidsaxel(datum: readonly string[]): { veckor: Array<{ start: string; nr: number }>; lage: number[]; dagar: string[] } {
  if (datum.length === 0) return { veckor: [], lage: [], dagar: [] };
  const n = datum.map(dagnr);
  const forsta = Math.min(...n) - veckodag(Math.min(...n));
  const antal = Math.floor((Math.max(...n) - forsta) / 7) + 1;
  return {
    veckor: Array.from({ length: antal }, (_, i) => ({ start: tillDatum(forsta + i * 7), nr: isoVecka(tillDatum(forsta + i * 7)) })),
    lage: n.map((d) => (Math.floor((d - forsta) / 7) * 5 + Math.min(veckodag(d), 4) + 0.5) / (antal * 5)),
    dagar: n.map((d) => DAG2[veckodag(d)]),
  };
}

/** Vilka etiketter som får plats: gå bakifrån och behåll dem som ligger minst `luft` punkter från nästa som visas. */
export function trendSynliga(x: readonly number[], luft: number): boolean[] {
  const ut = x.map(() => false);
  let nasta = Infinity;
  for (let i = x.length - 1; i >= 0; i--) if (nasta - x[i] >= luft) { ut[i] = true; nasta = x[i]; }
  return ut;
}

const B = 328, H = 208;
const VANSTER = 34, HOGER = 12, TOPP = 32, BOTTEN = 24;
/** Så brett behöver ett datum ('27/11') respektive en veckodag ('må') under kurvan. */
const DATUMBREDD = 30, DAGBREDD = 15;

function Kurva({ trend }: { trend: MobilTrend }) {
  const p = trend.punkter;
  const skala = trendSkala(p.map((q) => q.snitt), trend.krav);
  const axel = trendTidsaxel(p.map((q) => q.datum));
  const bredd = B - VANSTER - HOGER;
  const xs = axel.lage.map((l) => VANSTER + l * bredd);
  const y = (v: number) => TOPP + ((100 - v) * (H - TOPP - BOTTEN)) / (100 - skala.min);
  const tatast = xs.slice(1).reduce((m, v, i) => Math.min(m, v - xs[i]), Infinity);
  // Datum under varje tillfälle när de får plats, annars veckodagens två första bokstäver
  const medDatum = tatast >= DATUMBREDD;
  const etiketter = trendSynliga(xs, medDatum ? DATUMBREDD : DAGBREDD);
  const varden = trendSynliga(xs, 22);
  const veckobredd = bredd / Math.max(1, axel.veckor.length);
  const veckosteg = veckobredd >= 26 ? 1 : veckobredd >= 13 ? 2 : 4;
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
      {[...axel.veckor, null].map((v, i) => {
        const x = VANSTER + (i / axel.veckor.length) * bredd;
        return (
          <g key={v?.start ?? 'slut'}>
            <line className="mb-trend-vecka" x1={x} x2={x} y1={TOPP - 14} y2={H - BOTTEN} />
            {v !== null && i % veckosteg === 0 && <text className="mb-trend-veckonr" x={x + 4} y={TOPP - 16} textAnchor="start">v.{v.nr}</text>}
          </g>
        );
      })}
      {p.map((q, i) => <line key={`${q.prov}|${q.datum}`} className="mb-trend-tillfalle" x1={xs[i]} x2={xs[i]} y1={TOPP} y2={H - BOTTEN + 4} />)}
      <line className="mb-trend-godkant" data-krav={trend.krav} x1={VANSTER} x2={B - HOGER} y1={y(trend.krav)} y2={y(trend.krav)} />
      {p.length > 1 && <polyline className="mb-trend-linje" points={p.map((q, i) => `${xs[i].toFixed(1)},${y(q.snitt).toFixed(1)}`).join(' ')} />}
      {p.map((q, i) => (
        <g key={`${q.prov}|${q.datum}`}>
          <circle className="mb-trend-punkt" cx={xs[i]} cy={y(q.snitt)} r={4} />
          {varden[i] && <text className={`mb-trend-varde${i === p.length - 1 ? ' sist' : ''}`} x={xs[i]} y={y(q.snitt) - 9} textAnchor="middle">{q.snitt}</text>}
          {etiketter[i] && <text className="mb-trend-axel mb-trend-dag" x={xs[i]} y={H - 6} textAnchor="middle">{medDatum ? datumKort(q.datum) : axel.dagar[i]}</text>}
        </g>
      ))}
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
          <div className="mb-trend-forklaring"><span><i className="snitt" />Snitt %</span><span><i className="godkant" />Godkänt {trend.krav} %</span><span><i className="vecka" />Ny vecka</span></div>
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
