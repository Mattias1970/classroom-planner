/**
 * Del 304 · Schemat som kalender i mobilen.
 *
 * Tidsschema (1–4 dagar, 1–2 veckor): en kolumn per vardag och passen på sina klockslag. Rutnät (3 veckor, månader,
 * terminen, läsåret): en rad per vecka och en ruta per vardag med passen som små märken.
 * Gester: dra isär två fingrar = färre dagar (en nivå i taget), nyp ihop = fler; svep åt sidan = föregående eller
 * nästa (Del 306); ett varv motsols med ett finger går tillbaka till listan. Ett tryck på ett pass öppnar lektionen; i de minsta rutorna öppnar trycket dagen.
 * Kalendern fyller ytan mellan rubriken och menyn och rullar aldrig — zoomen bestämmer hur mycket som syns.
 */
import React, { useRef } from 'react';
import { SCHEMA_NIVAER, SCHEMA_NIVA_NAMN, amnesForkortning, type KalenderPass, type SchemaOmfang } from '@planner/kernel';
import { VRIDNING_START, nypSteg, sidsvep, vrid, type Vridning } from './gester.js';

const DAG_KORT = ['sön', 'mån', 'tis', 'ons', 'tor', 'fre', 'lör'];
const MANAD_KORT = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const dagNr = (d: string) => Number(d.slice(8, 10));
const minut = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const veckodag = (d: string) => new Date(`${d}T12:00:00`).getDay();

/** Så långt ett finger får röra sig innan trycket inte längre är ett tryck (det var en gest). */
const TRYCK_GLID = 10;

type Finger = { x: number; y: number; x0: number; y0: number; fangad: boolean };

/**
 * Gesterna i kalendern: knipning stegar zoomen, ett svep åt sidan bläddrar, ett varv med ett finger byter vy.
 * Rörelse gör att klicket inte räknas.
 *
 * Del 306 · Rättat: stegen räknas på hur många punkter fingrarna har flyttats (NYP_PX), inte på en andel — med andelen
 * blev stegen allt tätare och en vanlig knipning hoppade från en månad till tre dagar. Fingrarna fångas av kalendern
 * så fort de rör sig, så att inga händelser försvinner när innehållet ritas om mitt i gesten, och ett nytt första
 * finger nollställer allt (ett finger som aldrig släpptes kan inte längre störa nästa knipning).
 */
function useKalenderGester(yta: React.RefObject<HTMLDivElement | null>, onZooma: (riktning: 1 | -1) => void, onVarv: (varv: 'medsols' | 'motsols') => void, onBladdra: (riktning: 1 | -1) => void) {
  const fingrar = useRef(new Map<number, Finger>());
  const bas = useRef<number | null>(null);
  const vridning = useRef<Vridning>(VRIDNING_START);
  const rorde = useRef(false);
  /** Gesten har varit en knipning (eller ritat ett varv) — då blir det inget svep när fingret släpps. */
  const nypt = useRef(false);
  const varvat = useRef(false);
  const avstand = () => { const p = [...fingrar.current.values()]; return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); };
  const fanga = (id: number) => { try { yta.current?.setPointerCapture?.(id); } catch { /* fingret är redan släppt */ } };
  const slapp = (e: React.PointerEvent, avbruten: boolean) => {
    const f = fingrar.current.get(e.pointerId);
    fingrar.current.delete(e.pointerId);
    if (fingrar.current.size < 2) bas.current = null;
    if (avbruten || f === undefined || nypt.current || varvat.current || fingrar.current.size > 0) return;
    const r = sidsvep(e.clientX - f.x0, e.clientY - f.y0, vridning.current);
    if (r !== null) { rorde.current = true; onBladdra(r); }
  };
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.isPrimary || fingrar.current.size === 0) {
        fingrar.current.clear(); bas.current = null;
        rorde.current = false; nypt.current = false; varvat.current = false; vridning.current = VRIDNING_START;
      }
      fingrar.current.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, fangad: false });
      if (fingrar.current.size === 2) {
        bas.current = avstand(); rorde.current = true; nypt.current = true;
        for (const [id, f] of fingrar.current) { fanga(id); f.fangad = true; }
      }
    },
    onPointerMove: (e: React.PointerEvent) => {
      const f = fingrar.current.get(e.pointerId);
      if (f === undefined) return;
      f.x = e.clientX; f.y = e.clientY;
      if (!f.fangad && Math.hypot(f.x - f.x0, f.y - f.y0) > TRYCK_GLID) { rorde.current = true; fanga(e.pointerId); f.fangad = true; }
      if (fingrar.current.size >= 2) {
        const d = avstand();
        if (bas.current === null || bas.current <= 0) { bas.current = d; return; }
        const steg = nypSteg(bas.current, d);
        if (steg !== 0) { onZooma(steg); bas.current = d; }
        return;
      }
      // ett finger kvar efter en knipning: ingenting förrän alla fingrar har släppts
      if (nypt.current) return;
      const r = vrid(vridning.current, e.clientX, e.clientY);
      vridning.current = r.v;
      if (r.varv !== null) { varvat.current = true; onVarv(r.varv); }
    },
    onPointerUp: (e: React.PointerEvent) => slapp(e, false),
    onPointerCancel: (e: React.PointerEvent) => slapp(e, true),
    // Ett klick efter en gest (knipning, svep, varv, drag) öppnar ingenting
    onClickCapture: (e: React.MouseEvent) => { if (rorde.current) { e.stopPropagation(); e.preventDefault(); rorde.current = false; } },
    // Datorn: ctrl + mushjulet (eller styrplattans nyp) zoomar
    onWheel: (e: React.WheelEvent) => { if (e.ctrlKey && Math.abs(e.deltaY) > 2) onZooma(e.deltaY < 0 ? 1 : -1); },
    // Tangentbordet: plus och minus zoomar, pilarna åt sidan bläddrar
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === '+' || e.key === '=') { e.preventDefault(); onZooma(1); }
      else if (e.key === '-') { e.preventDefault(); onZooma(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); onBladdra(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); onBladdra(-1); }
    },
  };
}

/**
 * Del 305 · Ämnets färg ljusad till en bakgrund som mörk text syns bra mot (kontrast över 7:1). Kanten till vänster
 * behåller kapitlets mättade färg, så att ämnet och kapitlet syns ändå.
 */
export function ljusFarg(farg: string, andel = 0.82): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(farg.trim());
  if (hex !== null) {
    const v = [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16));
    return `#${v.map((x) => Math.round(x + (255 - x) * andel).toString(16).padStart(2, '0')).join('')}`;
  }
  const hsl = /^hsl\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*\)$/i.exec(farg.trim());
  if (hsl !== null) return `hsl(${hsl[1]}, ${hsl[2]}%, ${Math.round(Number(hsl[3]) + (100 - Number(hsl[3])) * andel)}%)`;
  return '#F3F6FB';
}

function passText(p: KalenderPass): string {
  return `${p.start}–${p.slut} ${p.klassNamn} ${p.amnesNamn}${p.grupp !== undefined ? ` grupp ${p.grupp}` : ''}: ${p.avsnitt}`;
}

export function SchemaKalender({ omfang, pass, idag, nuTid, onPass, onDag, onZooma, onVarv, onBladdra }: {
  omfang: SchemaOmfang;
  pass: Map<string, KalenderPass[]>;
  idag: string; nuTid: string;
  /** Ett pass trycktes — öppna lektionen. */
  onPass: (p: KalenderPass) => void;
  /** En dag trycktes i de minsta rutorna — visa den dagen. */
  onDag: (datum: string) => void;
  onZooma: (riktning: 1 | -1) => void;
  onVarv: (varv: 'medsols' | 'motsols') => void;
  /** Del 306 · Ett svep åt sidan: 1 = nästa (fingret drogs åt vänster), -1 = föregående. */
  onBladdra: (riktning: 1 | -1) => void;
}) {
  const yta = useRef<HTMLDivElement>(null);
  const gester = useKalenderGester(yta, onZooma, onVarv, onBladdra);
  // Del 306 · Sidan glider in från det håll man bläddrade åt, och vid zoom visas den nya nivån en kort stund mitt i kalendern
  const sist = useRef<{ niva: string; fran: string; rorelse: '' | 'fram' | 'bak' | 'in' | 'ut' }>({ niva: omfang.niva, fran: omfang.fran, rorelse: '' });
  if (sist.current.niva !== omfang.niva || sist.current.fran !== omfang.fran) {
    const f = sist.current;
    const rorelse = f.niva !== omfang.niva
      ? (SCHEMA_NIVAER.indexOf(omfang.niva) < SCHEMA_NIVAER.indexOf(f.niva as typeof omfang.niva) ? 'in' : 'ut')
      : (omfang.fran > f.fran ? 'fram' : 'bak');
    sist.current = { niva: omfang.niva, fran: omfang.fran, rorelse };
  }
  const { rorelse } = sist.current;
  return (
    <div ref={yta} className={`mb-kalender mb-kalender-${omfang.vy}`} data-niva={omfang.niva} role="region" tabIndex={0}
      aria-label={`Schema som kalender: ${omfang.dagar.length} ${omfang.dagar.length === 1 ? 'dag' : 'dagar'}. Plus och minus zoomar, pilarna bläddrar.`} {...gester}>
      <div key={`${omfang.niva}|${omfang.fran}`} className={`mb-kal-sida${rorelse !== '' ? ` mb-kal-${rorelse}` : ''}`}>
        {omfang.vy === 'tid'
          ? <Tidsschema omfang={omfang} pass={pass} idag={idag} nuTid={nuTid} onPass={onPass} />
          : <Rutnat omfang={omfang} pass={pass} idag={idag} onPass={onPass} onDag={onDag} />}
        {(rorelse === 'in' || rorelse === 'ut') && <span className="mb-kal-niva" aria-hidden="true">{SCHEMA_NIVA_NAMN[omfang.niva]}</span>}
      </div>
    </div>
  );
}

/** Kolumner per dag med passen på sina klockslag. Timmarna sträcker sig från dagens första till sista pass. */
function Tidsschema({ omfang, pass, idag, nuTid, onPass }: { omfang: SchemaOmfang; pass: Map<string, KalenderPass[]>; idag: string; nuTid: string; onPass: (p: KalenderPass) => void }) {
  const alla = omfang.dagar.flatMap((d) => pass.get(d) ?? []);
  const t0 = Math.min(8 * 60, ...alla.map((p) => Math.floor(minut(p.start) / 60) * 60));
  const t1 = Math.max(Math.max(t0 + 6 * 60, 15 * 60), ...alla.map((p) => Math.ceil(minut(p.slut) / 60) * 60));
  const lage = (t: string) => `${((minut(t) - t0) / (t1 - t0)) * 100}%`;
  const n = omfang.dagar.length;
  const tat = n > 5 ? 'smal' : n > 2 ? 'mellan' : 'bred';
  // klasserna har prefix — appen har globala klasser med korta namn (t.ex. .prick)
  const timmar: number[] = [];
  for (let h = t0; h <= t1; h += 60) timmar.push(h);
  const nuMin = minut(nuTid);
  return (
    <div className={`mb-tidsschema mb-ts-${tat}`} style={{ gridTemplateColumns: `30px repeat(${n}, minmax(0, 1fr))` }}>
      <div className="mb-ts-horn" />
      {omfang.dagar.map((d) => (
        <div key={d} className={`mb-ts-dag${d === idag ? ' idag' : ''}`}>
          {tat === 'smal' ? <><b>{DAG_KORT[veckodag(d)].charAt(0).toUpperCase()}</b>{dagNr(d)}</> : <><b>{DAG_KORT[veckodag(d)]}</b> {dagNr(d)}/{Number(d.slice(5, 7))}</>}
        </div>
      ))}
      <div className="mb-ts-axel">
        {timmar.map((h) => <span key={h} style={{ top: `${((h - t0) / (t1 - t0)) * 100}%` }}>{String(h / 60).padStart(2, '0')}</span>)}
      </div>
      {omfang.dagar.map((d) => (
        <div key={d} className={`mb-ts-kolumn${d === idag ? ' idag' : ''}`}>
          {timmar.map((h) => <i key={h} className="mb-ts-timme" style={{ top: `${((h - t0) / (t1 - t0)) * 100}%` }} />)}
          {(pass.get(d) ?? []).map((p) => (
            <button key={`${p.start}|${p.amnesNamn}|${p.klassNamn}|${p.grupp ?? ''}`} type="button" className="mb-ts-pass" aria-label={passText(p)} title={passText(p)}
              style={{ top: lage(p.start), height: `calc(${lage(p.slut)} - ${lage(p.start)})`, background: ljusFarg(p.amnesFarg), borderLeftColor: p.amnesFarg }}
              onClick={() => onPass(p)}>
              {tat === 'smal'
                ? <b>{amnesForkortning(p.amnesNamn)}</b>
                : <><small>{p.start}</small><b>{amnesForkortning(p.amnesNamn)} {p.klassNamn}{p.grupp !== undefined ? ` ${p.grupp}` : ''}</b><span>{p.avsnitt}</span></>}
            </button>
          ))}
          {d === idag && nuMin >= t0 && nuMin <= t1 && <i className="mb-ts-nu" style={{ top: lage(nuTid) }} aria-hidden="true" />}
        </div>
      ))}
    </div>
  );
}

/** En rad per vecka och en ruta per vardag. Hur mycket som står i rutorna beror på hur många veckor som visas. */
function Rutnat({ omfang, pass, idag, onPass, onDag }: { omfang: SchemaOmfang; pass: Map<string, KalenderPass[]>; idag: string; onPass: (p: KalenderPass) => void; onDag: (datum: string) => void }) {
  const rader = omfang.veckor.length;
  const tat = rader <= 6 ? 'text' : rader <= 14 ? 'kort' : 'prick';
  return (
    <div className={`mb-rutnat mb-rn-${tat}`} style={{ gridTemplateRows: `auto repeat(${rader}, minmax(0, 1fr))` }}>
      <div className="mb-rn-horn">v.</div>
      {['mån', 'tis', 'ons', 'tor', 'fre'].map((d) => <div key={d} className="mb-rn-dagnamn">{d}</div>)}
      {omfang.veckor.map((v) => (
        <React.Fragment key={v.mandag}>
          <div className={`mb-rn-vecka${v.dagar.some((d) => d.datum === idag) ? ' nu' : ''}`}>{v.nr}</div>
          {v.dagar.map(({ datum, i }) => {
            const dp = i ? pass.get(datum) ?? [] : [];
            const forsta = dagNr(datum) === 1;
            const rubrik = `${DAG_KORT[veckodag(datum)]} ${dagNr(datum)} ${MANAD_KORT[Number(datum.slice(5, 7)) - 1]}: ${dp.length === 0 ? 'inga pass' : dp.map((p) => `${p.start} ${p.klassNamn} ${p.amnesNamn}`).join(', ')}`;
            return (
              <div key={datum} className={`mb-rn-ruta${i ? '' : ' utanfor'}${datum === idag ? ' idag' : ''}${forsta ? ' forsta' : ''}`}>
                {tat === 'text'
                  ? (<>
                    <small className="mb-rn-datum">{forsta ? `1 ${MANAD_KORT[Number(datum.slice(5, 7)) - 1]}` : dagNr(datum)}</small>
                    {dp.map((p) => (
                      <button key={`${p.start}|${p.amnesNamn}|${p.klassNamn}|${p.grupp ?? ''}`} type="button" className="mb-rn-pass" aria-label={passText(p)} title={passText(p)}
                        style={{ background: ljusFarg(p.amnesFarg), borderLeftColor: p.amnesFarg }} onClick={() => onPass(p)}>
                        {amnesForkortning(p.amnesNamn)} {p.klassNamn}
                      </button>
                    ))}
                  </>)
                  : (
                    <button type="button" className="mb-rn-dagknapp" aria-label={rubrik} title={`${rubrik} — tryck för att visa dagen`} onClick={() => onDag(datum)} disabled={!i}>
                      {tat === 'kort' && <small className="mb-rn-datum">{forsta ? `1 ${MANAD_KORT[Number(datum.slice(5, 7)) - 1]}` : dagNr(datum)}</small>}
                      <span className="mb-rn-markar">
                        {dp.map((p) => <i key={`${p.start}|${p.amnesNamn}|${p.klassNamn}|${p.grupp ?? ''}`} style={tat === 'kort' ? { background: ljusFarg(p.amnesFarg, 0.78), boxShadow: `inset 2px 0 0 ${p.amnesFarg}` } : { background: p.amnesFarg }}>{tat === 'kort' ? amnesForkortning(p.amnesNamn) : ''}</i>)}
                      </span>
                    </button>
                  )}
              </div>
            );
          })}
        </React.Fragment>
      ))}
    </div>
  );
}
