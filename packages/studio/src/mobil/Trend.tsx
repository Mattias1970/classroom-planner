/**
 * Del 286 · Trendkurvan i mobilvyn: klassens snitt på de senaste läxförhören eller exit ticketsen.
 * Kurvan visas på skärmens undre halva så länge fingret hålls kvar på ”Läxförhör” eller ”Exit ticket”,
 * så att fingret inte skymmer den. En tunn grön linje visar gränsen för godkänt.
 * Kurvan beskriver resultaten — den drar inga slutsatser.
 */
import React, { useEffect, useRef, useState } from 'react';
import { MOBIL_TRENDGRUPPER, MOBIL_TRENDGRUPP_NAMN, isoVecka, unikaInitialer, type MobilGruppTrend, type MobilTrend, type MobilTrendGrupp, type MobilTrendTyp } from '@planner/kernel';
import { VRIDNING_START, svepRiktning, vrid, type Svep, type Vridning } from './gester.js';
import { diagramBredd, useLiggande, useNypZoom } from './zoom.js';
import { androidBro } from './android.js';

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

/** Diagrammets storlek stående (Del 295: liggande blir det bredare). */
const B_STAENDE = 328, H = 208;
const VANSTER = 34, HOGER = 12, TOPP = 32, BOTTEN = 24;
/** Så brett behöver ett datum ('27/11') respektive en veckodag ('må') under kurvan. */
const DATUMBREDD = 30, DAGBREDD = 15;

/** Del 295 · Rutan runt ett diagram: diagrammet, och knappen 1:1 när det är inzoomat. */
function Zoomyta({ zoom, children }: { zoom: ReturnType<typeof useNypZoom>; children: React.ReactNode }) {
  return (
    <div className="mb-trend-yta">
      {children}
      {zoom.zoom > 1.01 && <button type="button" className="mb-zoom-1" aria-label="Visa hela diagrammet" title="Visa hela diagrammet (eller dubbeltryck)" onClick={zoom.aterstall}>1:1</button>}
    </div>
  );
}

function Kurva({ trend, B = B_STAENDE }: { trend: MobilTrend; B?: number }) {
  const zoom = useNypZoom(B, H);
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
    <Zoomyta zoom={zoom}>
    <svg className="mb-trend-kurva" viewBox={zoom.viewBox} data-zoom={zoom.zoom.toFixed(2)} role="img" aria-label={beskrivning} {...zoom.handelser}>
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
    </Zoomyta>
  );
}

const GRUPP_FOR_SVEP: Record<Svep, MobilTrendGrupp> = { upp: 'uppgang', ned: 'nedat', fram: 'stabil', bak: 'riskzon' };
const SVEP_FOR_GRUPP: Record<MobilTrendGrupp, Svep> = { uppgang: 'upp', nedat: 'ned', stabil: 'fram', riskzon: 'bak' };
const PIL: Record<Svep, string> = { upp: '↑', ned: '↓', fram: '→', bak: '←' };
/** Gruppens regel i ord (Del 291: Trendklusters grupper, utom ”Trendar nedåt”). */
export function trendGruppRegel(g: MobilTrendGrupp): string {
  if (g === 'uppgang') return 'Trendkluster: Stigande';
  if (g === 'nedat') return 'kurvan sjunker, oavsett grupp';
  if (g === 'stabil') return 'Trendkluster: Stabil och Ojämn';
  return 'Trendkluster: Riskzon';
}

const GH = 208, G_HOGER = 36;

/**
 * Del 289 · Gruppens kurvor: gruppens snitt, och — i läget 'alla' — varje elevs egen kurva. Elevernas linjer ligger
 * alltid i bilden: i läget 'snitt' ligger de ovanpå snittlinjen och är genomskinliga, så att bytet kan animeras
 * (linjerna glider ut ur snittet och tillbaka). Varje kurva har högst fem punkter.
 */
function Gruppkurva({ data, grupp, lage, initialer, B = B_STAENDE }: { data: MobilGruppTrend; grupp: MobilTrendGrupp; lage: 'snitt' | 'alla'; initialer: boolean; B?: number }) {
  const zoom = useNypZoom(B, GH);
  const aterstall = zoom.aterstall;
  useEffect(() => { aterstall(); }, [grupp, aterstall]);
  const g = data.grupper[grupp];
  const alla = [...g.elever.flatMap((e) => e.varden), ...g.snitt].filter((v): v is number => v !== null);
  const skala = trendSkala(alla, data.krav);
  const axel = trendTidsaxel(data.test.map((x) => x.datum));
  const bredd = B - VANSTER - G_HOGER;
  const xs = axel.lage.map((l) => VANSTER + l * bredd);
  const y = (v: number) => TOPP + ((100 - v) * (GH - TOPP - BOTTEN)) / (100 - skala.min);
  const bana = (varden: Array<number | null>, hojd: (i: number) => number) => varden.map((v, i) => (v === null ? null : `${xs[i].toFixed(1)} ${hojd(i).toFixed(1)}`)).filter((s): s is string => s !== null).map((s, i) => `${i === 0 ? 'M' : 'L'}${s}`).join(' ');
  const tatast = xs.slice(1).reduce((m, v, i) => Math.min(m, v - xs[i]), Infinity);
  const medDatum = tatast >= DATUMBREDD;
  const etiketter = trendSynliga(xs, medDatum ? DATUMBREDD : DAGBREDD);
  const varden = trendSynliga(xs, 22);
  const veckobredd = bredd / Math.max(1, axel.veckor.length);
  const veckosteg = veckobredd >= 26 ? 1 : veckobredd >= 13 ? 2 : 4;
  const korta = unikaInitialer(g.elever.map((e) => e.namn));
  // Initialerna vid linjernas slut: bara de som får plats under varandra
  const slut = g.elever.map((e, i) => { const sista = e.varden.reduce<number>((m, v, j) => (v === null ? m : j), -1); return { i, x: sista === -1 ? 0 : xs[sista], y: sista === -1 ? 0 : y(e.varden[sista] as number), finns: sista !== -1 }; })
    .filter((s) => s.finns).sort((a, b) => a.y - b.y);
  const plats = new Set<number>(); let forra = -Infinity;
  for (const s of slut) if (s.y - forra >= 11) { plats.add(s.i); forra = s.y; }
  const snittText = g.snitt.filter((v): v is number => v !== null).join(', ');
  return (
    <Zoomyta zoom={zoom}>
    <svg className={`mb-trend-kurva mb-trend-grupp ${lage}`} viewBox={zoom.viewBox} data-zoom={zoom.zoom.toFixed(2)} role="img" data-lage={lage} {...zoom.handelser}
      aria-label={`${MOBIL_TRENDGRUPP_NAMN[grupp]}: ${g.elever.length} ${g.elever.length === 1 ? 'elev' : 'elever'}. Gruppens snitt på de ${data.test.length} senaste testen: ${snittText} procent. Godkänt från ${data.krav} procent.${lage === 'alla' ? ' Varje elevs kurva visas.' : ''}`}>
      {skala.streck.map((v) => (
        <g key={v}>
          <line className="mb-trend-rutnat" x1={VANSTER} x2={B - G_HOGER} y1={y(v)} y2={y(v)} />
          <text className="mb-trend-axel" x={VANSTER - 6} y={y(v) + 4} textAnchor="end">{v}</text>
        </g>
      ))}
      {[...axel.veckor, null].map((v, i) => {
        const x = VANSTER + (i / axel.veckor.length) * bredd;
        return (
          <g key={v?.start ?? 'slut'}>
            <line className="mb-trend-vecka" x1={x} x2={x} y1={TOPP - 14} y2={GH - BOTTEN} />
            {v !== null && i % veckosteg === 0 && <text className="mb-trend-veckonr" x={x + 4} y={TOPP - 16} textAnchor="start">v.{v.nr}</text>}
          </g>
        );
      })}
      {data.test.map((q, i) => <line key={`${q.prov}|${q.datum}`} className="mb-trend-tillfalle" x1={xs[i]} x2={xs[i]} y1={TOPP} y2={GH - BOTTEN + 4} />)}
      <line className="mb-trend-godkant" data-krav={data.krav} x1={VANSTER} x2={B - G_HOGER} y1={y(data.krav)} y2={y(data.krav)} />
      {g.elever.map((e, i) => (
        <path key={e.elevId} className="mb-trend-elev" data-elev={e.elevId}
          d={bana(e.varden, (j) => (lage === 'alla' ? y(e.varden[j] as number) : y(g.snitt[j] ?? (e.varden[j] as number))))} />
      ))}
      <path className="mb-trend-linje" d={bana(g.snitt, (j) => y(g.snitt[j] as number))} />
      {g.snitt.map((v, i) => (v === null ? null : (
        <g key={`${data.test[i].prov}|${data.test[i].datum}`}>
          <circle className="mb-trend-punkt" cx={xs[i]} cy={y(v)} r={4} />
          {varden[i] && <text className={`mb-trend-varde mb-trend-snittvarde${i === g.snitt.length - 1 ? ' sist' : ''}`} x={xs[i]} y={y(v) - 9} textAnchor="middle">{v}</text>}
        </g>
      )))}
      {initialer && slut.filter((s) => plats.has(s.i)).map((s) => <text key={g.elever[s.i].elevId} className="mb-trend-initial" x={s.x + 7} y={s.y + 4} textAnchor="start">{korta[s.i]}</text>)}
      {data.test.map((q, i) => (etiketter[i] ? <text key={`${q.prov}|${q.datum}`} className="mb-trend-axel mb-trend-dag" x={xs[i]} y={GH - 6} textAnchor="middle">{medDatum ? datumKort(q.datum) : axel.dagar[i]}</text> : null))}
    </svg>
    </Zoomyta>
  );
}

/** Panelen på skärmens undre halva. `plats` = klassen och ämnet, t.ex. ”8B Matematik”. Med `grupp` visas gruppens kurvor. */
export function Trendpanel({ trend, plats, grupper, grupp = null, lage = 'snitt', initialer = false, onGrupp, onLage, onStang, liggande = false, klassVald = false, onKlass }: {
  trend: MobilTrend; plats: string; grupper?: MobilGruppTrend; grupp?: MobilTrendGrupp | null; lage?: 'snitt' | 'alla'; initialer?: boolean;
  onGrupp?: (g: MobilTrendGrupp) => void; onLage?: (l: 'snitt' | 'alla') => void; onStang?: () => void;
  /** Del 295 · Telefonen ligger ner: panelen fyller skärmen och diagrammet blir bredare. */
  liggande?: boolean;
  /** Del 295 · Klassens snitt i den fasta panelen (knappen Klass) — så att också det diagrammet kan zoomas och vridas. */
  klassVald?: boolean; onKlass?: () => void;
}) {
  const fonster = typeof window === 'undefined' ? { bredd: 699, hojd: 360 } : { bredd: window.innerWidth, hojd: window.innerHeight };
  const ligg = liggande ? ' liggande' : '';
  const t = TYP[trend.kalla];
  const p = trend.punkter;
  const sist = p[p.length - 1];
  // Knapparna i den fasta panelen: klassens snitt, de fyra grupperna, alla kurvor/snittet, stäng
  const knappar = (g: { elever: unknown[] } | null) => grupper === undefined ? null : (
    <div className="mb-trend-val" role="group" aria-label="Grupp och visning">
      <button type="button" aria-pressed={klassVald} aria-label="Klassens snitt" title="Klassens snitt" onClick={() => onKlass?.()}>Klass</button>
      {MOBIL_TRENDGRUPPER.map((x) => (
        <button key={x} type="button" aria-pressed={!klassVald && x === grupp} aria-label={`${MOBIL_TRENDGRUPP_NAMN[x]}, ${grupper.grupper[x].elever.length} elever`} title={`${MOBIL_TRENDGRUPP_NAMN[x]}: ${trendGruppRegel(x)}`}
          onClick={() => onGrupp?.(x)}>{PIL[SVEP_FOR_GRUPP[x]]} {grupper.grupper[x].elever.length}</button>
      ))}
      {g !== null && (
        <button type="button" className="bred" aria-pressed={lage === 'alla'} disabled={g.elever.length === 0} aria-label={lage === 'alla' ? 'Visa bara snittet' : 'Visa alla kurvor'} title={lage === 'alla' ? 'Visa bara gruppens snitt' : 'Visa varje elevs kurva'}
          onClick={() => onLage?.(lage === 'alla' ? 'snitt' : 'alla')}>{lage === 'alla' ? 'Snitt' : 'Alla'}</button>
      )}
      <button type="button" aria-label="Stäng trendkurvan" title="Stäng" onClick={() => onStang?.()}>✕</button>
    </div>
  );
  if (klassVald && grupper !== undefined) {
    return (
      <div className={`mb-trend fast${ligg}`} role="dialog" aria-label={`${t.rubrik}: klassens snitt`}>
        <header>
          <b>{t.rubrik} · klassens snitt</b>
          <small>{plats}{p.length > 0 ? ` · ${p.length === 1 ? `1 ${t.en}` : `de ${p.length} senaste`}` : ''} · godkänt {trend.krav} %</small>
        </header>
        {p.length === 0
          ? <p className="mb-mut mb-trend-tom">Inga {t.inga} är inlästa för {plats}.</p>
          : <Kurva trend={trend} B={diagramBredd(liggande, H, fonster, 132)} />}
        <small className="mb-trend-sist">{p.length > 0 ? `Senaste: ${sist.prov} · ${dagKort(sist.datum)} · ${sist.snitt} % · ` : ''}nyp för att zooma</small>
        {knappar(null)}
      </div>
    );
  }
  if (grupp !== null && grupper !== undefined) {
    const g = grupper.grupper[grupp];
    return (
      <div className={`mb-trend fast${ligg}`} role="dialog" aria-label={`${t.rubrik}: ${MOBIL_TRENDGRUPP_NAMN[grupp]}`}>
        <header>
          <b>{PIL[SVEP_FOR_GRUPP[grupp]]} {MOBIL_TRENDGRUPP_NAMN[grupp]} · {g.elever.length} {g.elever.length === 1 ? 'elev' : 'elever'}</b>
          <small>{t.rubrik} {plats} · {trendGruppRegel(grupp)}</small>
        </header>
        {g.elever.length === 0
          ? <p className="mb-mut mb-trend-tom">Inga elever i gruppen.</p>
          : <Gruppkurva data={grupper} grupp={grupp} lage={lage} initialer={initialer} B={diagramBredd(liggande, GH, fonster, 132)} />}
        <small className="mb-trend-sist">{lage === 'alla' ? 'Alla kurvor · ett varv motsols ger snittet' : 'Gruppens snitt · ett varv medsols ger alla kurvor'} · nyp för att zooma</small>
        {knappar(g)}
      </div>
    );
  }
  return (
    <div className={`mb-trend${ligg}`} role="status" aria-label={`Trendkurva för ${t.en}`}>
      <header>
        <b>{t.rubrik} · klassens snitt</b>
        <small>{plats}{p.length > 0 ? ` · ${p.length === 1 ? `1 ${t.en}` : `de ${p.length} senaste`}` : ''}</small>
      </header>
      {p.length === 0
        ? <p className="mb-mut">Inga {t.inga} är inlästa för {plats}.</p>
        : (<>
          <div className="mb-trend-forklaring"><span><i className="snitt" />Snitt %</span><span><i className="godkant" />Godkänt {trend.krav} %</span><span><i className="vecka" />Ny vecka</span></div>
          <Kurva trend={trend} B={diagramBredd(liggande, H, fonster, 96)} />
          <small className="mb-trend-sist">Senaste: {sist.prov} · {dagKort(sist.datum)} · {sist.snitt} % · {sist.antal} {sist.antal === 1 ? 'elev' : 'elever'}</small>
        </>)}
    </div>
  );
}

/** Menyn runt fingret: fyra håll att svepa åt, med antalet elever i varje grupp. */
function Svepmeny({ x, y, grupper }: { x: number; y: number; grupper: MobilGruppTrend }) {
  const bredd = typeof window === 'undefined' ? 360 : window.innerWidth;
  const hall = (dx: number, dy: number) => ({ left: Math.max(72, Math.min(bredd - 72, x + dx)), top: Math.max(24, y + dy) });
  const lage: Record<Svep, { left: number; top: number }> = { upp: hall(0, -84), ned: hall(0, 84), fram: hall(104, 0), bak: hall(-104, 0) };
  return (
    <div className="mb-svepmeny" role="menu" aria-label="Svep för en grupp">
      {(Object.keys(lage) as Svep[]).map((s) => (
        <span key={s} role="menuitem" className={`mb-svepval ${s}`} style={lage[s]}>
          <b>{PIL[s]}</b>{MOBIL_TRENDGRUPP_NAMN[GRUPP_FOR_SVEP[s]]} <i>{grupper.grupper[GRUPP_FOR_SVEP[s]].elever.length}</i>
        </span>
      ))}
    </div>
  );
}

const vibrera = (monster: number | number[]) => { try { if (typeof navigator.vibrate === 'function') navigator.vibrate(monster); } catch { /* vibration saknas */ } };

/**
 * En yta att hålla fingret på.
 *
 * 1. Håll: efter en kort stund vibrerar telefonen, klassens kurva visas på skärmens undre halva och en meny med
 *    fyra håll visas runt fingret. Släpps fingret utan svep försvinner allt.
 * 2. Svep upp, ner, fram (höger) eller bakåt (vänster): gruppens kurva visas och stannar kvar när fingret släpps.
 * 3. Rita ett varv medsols med fingret: alla elevers kurvor. Ett varv motsols: bara gruppens snitt igen.
 * Allt går också att göra med knapparna i panelen och med tangentbordet (håll mellanslag, välj med piltangenterna).
 */
export function TrendHall({ trend, grupper, plats, className, etikett, initialer = false, children }: {
  trend: MobilTrend; grupper?: MobilGruppTrend; plats: string; className: string; etikett: string; initialer?: boolean; children: React.ReactNode;
}) {
  const [fas, setFasRa] = useState<'vila' | 'meny' | 'grupp'>('vila');
  const liggande = useLiggande();
  // Del 295 · I Android-appen får telefonen vridas medan ett diagram är öppet — också när skärmrotationen är låst
  const oppet = fas !== 'vila';
  useEffect(() => {
    if (!oppet) return undefined;
    const bro = androidBro();
    try { bro?.tillatVridning?.(true); } catch { /* bron svarar inte */ }
    return () => { try { bro?.tillatVridning?.(false); } catch { /* bron svarar inte */ } };
  }, [oppet]);
  const [grupp, setGrupp] = useState<MobilTrendGrupp | null>(null);
  const [klassVald, setKlassVald] = useState(false);
  const [lage, setLageRa] = useState<'snitt' | 'alla'>('snitt');
  const [origo, setOrigo] = useState({ x: 0, y: 0 });
  const fasRef = useRef(fas); const lageRef = useRef(lage);
  const setFas = (f: typeof fas) => { fasRef.current = f; setFasRa(f); };
  const setLage = (l: typeof lage) => { if (lageRef.current !== l) vibrera([20, 40, 20]); lageRef.current = l; setLageRa(l); };
  const timer = useRef<number | undefined>(undefined);
  const senaste = useRef({ x: 0, y: 0 });
  const origoRef = useRef({ x: 0, y: 0 });
  const vridning = useRef<Vridning>(VRIDNING_START);
  const start = useRef({ x: 0, y: 0 });
  /** Längsta avståndet från där fingret sattes ned — ett tryck är en beröring som knappt rörde sig. */
  const langst = useRef(0);
  const knapp = useRef<HTMLButtonElement>(null);

  const stang = () => { window.clearTimeout(timer.current); setFas('vila'); setGrupp(null); setKlassVald(false); lageRef.current = 'snitt'; setLageRa('snitt'); vridning.current = VRIDNING_START; };
  const oppna = () => { origoRef.current = { ...senaste.current }; setOrigo(origoRef.current); setFas('meny'); vibrera(30); };
  const valj = (g: MobilTrendGrupp) => { if (grupper === undefined) return; setKlassVald(false); setGrupp(g); lageRef.current = 'snitt'; setLageRa('snitt'); vridning.current = VRIDNING_START; setFas('grupp'); vibrera(20); };
  /** Fingret rör sig: i menyn väljer ett svep grupp, i gruppvyn räknas varven. */
  const ror = (x: number, y: number) => {
    senaste.current = { x, y };
    if (fasRef.current === 'meny') {
      const s = svepRiktning(x - origoRef.current.x, y - origoRef.current.y);
      if (s !== null) valj(GRUPP_FOR_SVEP[s]);
    } else if (fasRef.current === 'grupp') {
      const r = vrid(vridning.current, x, y);
      vridning.current = r.v;
      if (r.varv === 'medsols') setLage('alla');
      if (r.varv === 'motsols') setLage('snitt');
    }
  };
  const ned = (e: React.PointerEvent) => {
    senaste.current = { x: e.clientX, y: e.clientY }; start.current = senaste.current;
    try { (e.currentTarget as Element).setPointerCapture?.(e.pointerId); } catch { /* fångst saknas */ }
    window.clearTimeout(timer.current);
    if (fasRef.current === 'vila') timer.current = window.setTimeout(oppna, TREND_HALLTID_MS);
  };
  const upp = () => { window.clearTimeout(timer.current); vridning.current = VRIDNING_START; if (fasRef.current === 'meny') stang(); };
  const lamnar = () => { if (fasRef.current === 'vila') window.clearTimeout(timer.current); };
  const avbruten = () => { window.clearTimeout(timer.current); if (fasRef.current === 'meny') stang(); };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // När menyn är öppen ska fingrets rörelse inte rulla sidan
  useEffect(() => {
    const el = knapp.current;
    if (el === null) return;
    const stoppa = (e: TouchEvent) => { if (fasRef.current !== 'vila' && e.cancelable) e.preventDefault(); };
    el.addEventListener('touchmove', stoppa, { passive: false });
    return () => el.removeEventListener('touchmove', stoppa);
  }, []);
  useEffect(() => {
    if (fas !== 'grupp') return;
    const tangent = (e: KeyboardEvent) => { if (e.key === 'Escape') stang(); };
    document.addEventListener('keydown', tangent);
    return () => document.removeEventListener('keydown', tangent);
  }, [fas]); // eslint-disable-line react-hooks/exhaustive-deps
  const PILTANGENT: Record<string, Svep> = { ArrowUp: 'upp', ArrowDown: 'ned', ArrowRight: 'fram', ArrowLeft: 'bak' };
  return (
    <>
      <button ref={knapp} type="button" className={`${className} mb-trendyta${fas !== 'vila' ? ' aktiv' : ''}`} aria-label={etikett} aria-pressed={fas !== 'vila'}
        title="Håll fingret kvar för klassens trendkurva. Svep sedan upp, ner, fram eller bakåt för en grupp."
        onPointerDown={ned} onPointerMove={(e) => ror(e.clientX, e.clientY)} onPointerUp={upp} onPointerLeave={lamnar} onPointerCancel={avbruten} onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && fasRef.current === 'vila') { const r = knapp.current?.getBoundingClientRect(); senaste.current = { x: (r?.left ?? 0) + (r?.width ?? 0) / 2, y: (r?.top ?? 0) + (r?.height ?? 0) / 2 }; oppna(); }
          else if (fasRef.current === 'meny' && PILTANGENT[e.key] !== undefined) { e.preventDefault(); valj(GRUPP_FOR_SVEP[PILTANGENT[e.key]]); }
        }}
        onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') upp(); }} onBlur={() => { if (fasRef.current === 'meny') stang(); }}>{children}</button>
      {fas === 'meny' && (<>
        <Trendpanel trend={trend} plats={plats} liggande={liggande} />
        {grupper !== undefined && <Svepmeny x={origo.x} y={origo.y} grupper={grupper} />}
      </>)}
      {fas === 'grupp' && grupper !== undefined && (
        <div className="mb-trend-fang" data-testid="trendfang"
          onPointerDown={(e) => { start.current = { x: e.clientX, y: e.clientY }; senaste.current = start.current; langst.current = 0; vridning.current = VRIDNING_START; }}
          onPointerMove={(e) => { if (e.buttons !== 0 || e.pointerType === 'touch') { langst.current = Math.max(langst.current, Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y)); ror(e.clientX, e.clientY); } }}
          onPointerUp={(e) => { vridning.current = VRIDNING_START; if (e.target === e.currentTarget && langst.current < 10) stang(); }}>
          <Trendpanel trend={trend} plats={plats} grupper={grupper} grupp={grupp} lage={lage} initialer={initialer} onGrupp={valj} onLage={setLage} onStang={stang} liggande={liggande}
            klassVald={klassVald} onKlass={() => { setKlassVald(true); vibrera(20); }} />
        </div>
      )}
    </>
  );
}
