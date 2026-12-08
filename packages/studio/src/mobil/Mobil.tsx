/**
 * Del 281 · Mobilvyn: appen i en telefonskärm. Tre flikar — Översikt (nästa lektion och larminställningarna),
 * Idag (dagens pass) och Resultat — och larmvyn som visas av sig själv fem minuter före ett pass börjar och
 * slutar: tavlan (BAM), klassens och gruppernas arbete och eleverna som ska få extra startstöd.
 *
 * Mobilvyn läser bara. Larmen går så länge vyn är öppen i förgrunden; telefonen vibrerar om webbläsaren får.
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  MOBIL_BLINK, MOBIL_MAX_MINUTER, MOBIL_MIN_MINUTER, MOBIL_VIBRATION, MOBIL_VIBRATIONER, MOBIL_VIBRATION_NAMN, MOBIL_LJUDEN, MOBIL_LJUD_NAMN, MOBIL_LJUD_BESKRIVNING, TYPNAMN, fornamn, riskElever, unikaInitialer, amnetGallerKlass, larmAttVisa, minuterFore, mobilDag, mobilDagar, mobilInstallningar, mobilLarm, aktivtKapitel, delkapitelText, planeratKapitelFor, mobilGruppTrend, mobilLarmSchema, mobilNastaPass, mobilResultat, mobilTrend, resultatFokus, sorteraKlasser, arLektionstid, mobilGrannpass, mobilSupport, mobilVecka, veckansMandag, plusDagar, isoVecka, SCHEMA_NIVA_NAMN, SCHEMA_STANDARDNIVA, arSchemaNiva, mobilKalender, schemaBladdra, schemaOmfang, schemaZooma, type KalenderPass, type SchemaNiva,
  type MobilGruppTrend, type MobilSupportElev, type MobilInstallningar, type MobilPass, type MobilTrend, type MobilTrendTyp, type Struktur,
} from '@planner/kernel';
import { lasInstallning, sparaInstallning, useAnonymt } from '../store.js';
import { AnonymtKnapp } from '../Anonymt.js';
import { AnonymtFlik } from './AnonymtFlik.js';
import { Ikon } from '../v3/ikoner.js';
import { blinkaLampa } from './lampa.js';
import { vibrera } from './vibration.js';
import { spelaLjud } from './ljud.js';
import { androidBro, androidSaknas, larmTillAndroid } from './android.js';
import { StartuppgiftLarm, UtskriftKort } from './Utskrift.js';
import { DiffVy, useLektionsVarv } from './Grupper.js';
import { TrendHall, trendTypFor } from './Trend.js';
import { KlusterBollar } from './Kluster.js';
import { KunskapsKort } from './Kunskap.js';
import { ResultatKnapp, SchemaKnapp } from './NavMeny.js';
import { SchemaKalender } from './Kalender.js';
import { Forbered } from './Forbered.js';
import { RESULTAT_TYP_NAMN, Typval, arResultatTyp, type ResultatTyp } from './Typval.js';
import { VRIDNING_START, sidsvep, vrid, type Vridning } from './gester.js';
import { KALLKOD, tal } from '../kallkod.js';
import './mobil.css';

type Flik = 'oversikt' | 'idag' | 'schema' | 'resultat';
/** `forhand`: öppnad av läraren (inte av ett larm) — visas som det ser ut när larmet går, med tiden räknad från larmets klockslag. */
/** Del 303 · `test`: testlarmet — visas som när larmet går (tiden räknas från larmets klockslag), och Klar går till Översikt. */
type Visning = { pass: MobilPass; typ: 'start' | 'slut'; forhand: boolean; test?: boolean };

declare const __CP_VERSION__: string | undefined;
declare const __CP_BYGGD__: string | undefined;
/** Del 284 · Vilken version som körs — så att det går att se om telefonen har hämtat den senaste. */
const VERSION = typeof __CP_VERSION__ === 'string' ? __CP_VERSION__ : 'utvecklingsversion';
const BYGGD = typeof __CP_BYGGD__ === 'string' ? __CP_BYGGD__ : '';

const DAGAR = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag'];
/** Del 306 · Den andra typen — för bytet läxa/exit i diagrammets panel. */
const ANNAN_TYP: Record<MobilTrendTyp, MobilTrendTyp> = { 'socrative-laxforhor': 'socrative-exit', 'socrative-exit': 'socrative-laxforhor' };
const MANADER = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
const stor = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const tva = (n: number) => String(n).padStart(2, '0');
/** Datum och klockslag i telefonens lokala tid. */
function nuLokalt(): { datum: string; tid: string } {
  const d = new Date();
  return { datum: `${d.getFullYear()}-${tva(d.getMonth() + 1)}-${tva(d.getDate())}`, tid: `${tva(d.getHours())}:${tva(d.getMinutes())}` };
}
const datumText = (datum: string) => { const d = new Date(`${datum}T12:00:00`); return `${stor(DAGAR[d.getDay()])} ${d.getDate()} ${MANADER[d.getMonth()]}`; };
const kortDag = (datum: string) => { const d = new Date(`${datum}T12:00:00`); return `${DAGAR[d.getDay()].slice(0, 3)} ${d.getDate()}/${d.getMonth() + 1}`; };

function Brytare({ pa, etikett, hjalp, onByte }: { pa: boolean; etikett: string; hjalp: string; onByte: (v: boolean) => void }) {
  return (
    <button type="button" className={`mb-brytare${pa ? ' pa' : ''}`} role="switch" aria-checked={pa} aria-label={etikett} title={hjalp} onClick={() => onByte(!pa)}><span /></button>
  );
}

function Minuter({ varde, etikett, onByte }: { varde: number; etikett: string; onByte: (v: number) => void }) {
  return (
    <span className="mb-minuter" role="group" aria-label={etikett}>
      <button type="button" aria-label={`Färre minuter: ${etikett}`} title="En minut mindre" disabled={varde <= MOBIL_MIN_MINUTER} onClick={() => onByte(varde - 1)}>−</button>
      <b aria-live="polite">{varde} min</b>
      <button type="button" aria-label={`Fler minuter: ${etikett}`} title="En minut mer" disabled={varde >= MOBIL_MAX_MINUTER} onClick={() => onByte(varde + 1)}>+</button>
    </span>
  );
}

/** Tavlan: det som ska skrivas upp, med ämne och tid överst. `fran` = bara delarna som inte har slutat vid det klockslaget. */
/** Del 286 · Klassens trendkurvor för passets ämne — null när passet saknar ämne. */
type PassTrend = { plats: string; kurvor: Record<MobilTrendTyp, MobilTrend>; grupper: Record<MobilTrendTyp, MobilGruppTrend>; initialer: boolean } | null;

function Tavla({ pass, rubrik, fran, trend }: { pass: MobilPass; rubrik: string; fran?: string; trend: PassTrend }) {
  const rader = pass.tavla.map((r, i) => ({ r, text: pass.tavelText[i] ?? null })).filter((x) => fran === undefined || x.r.slice(6, 11) > fran);
  // Del 299 · Begreppen står under Genomgång — eller sist, när lektionen inte har någon genomgång
  const begreppText = pass.begrepp.length > 0 ? pass.begrepp.join(', ') : null;
  const harGenomgang = rader.some(({ r }) => /genomgång/i.test(r.slice(12)));
  return (
    <section className="mb-tavla" aria-label={rubrik}>
      <small>{rubrik}</small>
      <b className="mb-tavla-rubrik">{pass.tavelRubrik}</b>
      {rader.length > 0
        ? <ul>{rader.map(({ r, text }) => {
          const typ = trend === null ? null : trendTypFor(r.slice(12));
          return (
            <li key={r}><span>{r.slice(0, 5)}</span>
              <div className="mb-tavla-del">
                {typ !== null && trend !== null
                  ? <TrendHall trend={trend.kurvor[typ]} grupper={trend.grupper[typ]} initialer={trend.initialer} plats={trend.plats} className="mb-tavla-trend" etikett={`${r.slice(12)} — håll för att se klassens trendkurva`}
                    annan={{ trend: trend.kurvor[ANNAN_TYP[typ]], grupper: trend.grupper[ANNAN_TYP[typ]] }}>{r.slice(12)}</TrendHall>
                  : <span>{r.slice(12)}</span>}
                {text !== null && <small>{text}</small>}
                {begreppText !== null && /genomgång/i.test(r.slice(12)) && <small className="mb-tavla-begrepp"><b>Begrepp:</b> {begreppText}</small>}
              </div></li>
          );
        })}</ul>
        : <p>{pass.oplanerad ? 'Passet har ingen planering.' : 'Inga delar kvar.'}</p>}
      {begreppText !== null && !harGenomgang && fran === undefined && <p className="mb-tavla-laxa"><b>Begrepp</b> · {begreppText}</p>}
      {pass.laxa !== null && <p className="mb-tavla-laxa"><b>Läxa</b> · {pass.laxa}</p>}
    </section>
  );
}

/** Tiden fingret ska ligga kvar innan namnet visas. */
const HALLTID_MS = 300;
/** Del 287 · Avståndet mellan initialerna och bubblan med namnet — så att namnet hamnar nedanför fingret. */
const NAMN_LUFT = 18;

/**
 * Del 283 · En elev i startstödet: initialerna visas, och namnet så länge fingret hålls kvar på dem (eller
 * mellanslag/Enter hålls nere). Släpps fingret, eller börjar sidan rullas, försvinner namnet igen.
 * Del 287 · Namnet skrivs i en bubbla nedanför fingret, så att fingret inte skymmer det.
 */
/** Del 292 · I en låst app visas initialerna men aldrig namnen. */
const NamnLas = React.createContext(false);

/**
 * Del 300 · `stjarnor`: blå stjärna = Riskzon i ämnet, grön = egen planering. `bubbla`: det som visas i stället för
 * hela namnet (förnamnet och stödet under lektionstid), med `etikett` som samma sak i ord för skärmläsare.
 */
function StartstodElev({ namn, kort, stjarnor, bubbla, etikett }: { namn: string; kort: string; stjarnor?: { risk: boolean; egen: boolean }; bubbla?: React.ReactNode; etikett?: string }) {
  const namnLast = React.useContext(NamnLas);
  /** Var bubblan med namnet ska stå: mitt under knappen, eller ovanför när det inte finns plats nedanför. */
  const [plats, setPlats] = useState<{ x: number; y: number; over: boolean } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const knapp = useRef<HTMLButtonElement>(null);
  const bubblan = useRef<HTMLSpanElement>(null);
  const visa = () => {
    const r = knapp.current?.getBoundingClientRect();
    if (r === undefined || namnLast) return;
    const over = r.bottom + NAMN_LUFT + (bubbla !== undefined ? 140 : 56) > window.innerHeight;
    setPlats({ x: r.left + r.width / 2, y: over ? r.top - NAMN_LUFT : r.bottom + NAMN_LUFT, over });
  };
  const ned = () => { window.clearTimeout(timer.current); timer.current = window.setTimeout(visa, HALLTID_MS); };
  const upp = () => { window.clearTimeout(timer.current); setPlats(null); };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // Bubblan centreras under fingret men hålls inom skärmen
  useLayoutEffect(() => {
    const b = bubblan.current;
    if (b === null || plats === null) return;
    b.style.left = `${Math.max(8, Math.min(plats.x - b.offsetWidth / 2, window.innerWidth - b.offsetWidth - 8))}px`;
  }, [plats]);
  const visas = plats !== null;
  return (
    <li>
      <button ref={knapp} type="button" className={`mb-initial${visas ? ' namn' : ''}`} title={namnLast ? 'Lås upp appen för att se förnamnet' : bubbla !== undefined ? 'Håll fingret på initialerna för att se förnamnet och stödet' : 'Håll fingret på initialerna för att se förnamnet'} aria-label={visas ? etikett ?? fornamn(namn) : namnLast ? kort : `${kort}${stjarnor?.risk === true ? ', blå stjärna' : ''}${stjarnor?.egen === true ? ', grön stjärna' : ''} — håll för att se förnamnet${bubbla !== undefined ? ' och stödet' : ''}`}
        onPointerDown={ned} onPointerUp={upp} onPointerLeave={upp} onPointerCancel={upp} onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) visa(); }} onKeyUp={upp} onBlur={upp}>{kort}
        {stjarnor !== undefined && (stjarnor.risk || stjarnor.egen) && <span className="mb-stjarnor" aria-hidden="true">{stjarnor.risk && <span className="mb-stjarna bla">★</span>}{stjarnor.egen && <span className="mb-stjarna gron">★</span>}</span>}
      </button>
      {plats !== null && <span ref={bubblan} role="tooltip" className={`mb-namnbubbla${plats.over ? ' over' : ''}${bubbla !== undefined ? ' stod' : ''}`} style={{ top: plats.y }}>{bubbla ?? fornamn(namn)}</span>}
    </li>
  );
}

/** Del 300 · Så långt fingret ska svepa i sidled (px) för att byta lektion, och hur länge svepet får ta. */
const SVEP_MIN_PX = 70;
const SVEP_MAX_MS = 800;

/** Del 300 · Det som står i bubblan för en elev under Support: förnamnet och stödet. */
function supportRader(e: MobilSupportElev): string[] {
  return [
    ...(e.risk ? ['Extra startstöd'] : []),
    ...e.stod,
    ...(e.egen !== null ? [`Egen planering: ${e.egen.arbete !== '' ? e.egen.arbete : 'se gruppens planering'}${e.egen.extra !== null ? ` · extra: ${e.egen.extra}` : ''}`] : []),
  ];
}

function Support({ elever, visaNamn }: { elever: MobilSupportElev[]; visaNamn: boolean }) {
  return (
    <section className="mb-kort mb-support" aria-label="Support">
      <h2>Support</h2>
      {visaNamn
        ? <>
          <ul className="mb-initialer">{elever.map((e) => {
            const rader = supportRader(e);
            return <StartstodElev key={e.elevId} namn={e.namn} kort={e.initialer} stjarnor={{ risk: e.risk, egen: e.egen !== null }} etikett={[e.fornamn, ...rader].join(' · ')}
              bubbla={<><b>{e.fornamn}</b>{rader.map((r) => <span key={r}>{r}</span>)}</>} />;
          })}</ul>
          <StjarnInfo />
        </>
        : <p>{elever.length} {elever.length === 1 ? 'elev' : 'elever'} · initialerna är dolda</p>}
    </section>
  );
}

/** Del 300 · Vad stjärnorna betyder. */
function StjarnInfo({ utanfor = false }: { utanfor?: boolean }) {
  return (
    <small className="mb-stjarninfo">
      {utanfor && 'Under lektionstid står eleverna under Support, så att det inte syns vad stödet gäller. '}
      <span className="mb-stjarna bla" aria-hidden="true">★</span> Riskzon i ämnet · <span className="mb-stjarna gron" aria-hidden="true">★</span> Egen planering. Håll fingret på initialerna för förnamnet och stödet.
    </small>
  );
}

function Larmvy({ pass, typ, nu, forhand, annanDag, inst, nasta, trend, onKlar, onSlut, lektionstid = false, onByt, harForra = false, harNasta = false, test = false }: {
  pass: MobilPass; trend: PassTrend; typ: Visning['typ']; nu: string; forhand: boolean; annanDag: string | null; inst: MobilInstallningar; nasta: MobilPass | null; onKlar: () => void; onSlut?: () => void;
  /** Del 303 · Testlarmet: som när larmet går, märkt Testlarm. */
  test?: boolean;
  /** Del 300 · Lektionen pågår (eller börjar inom en kvart): stödet står under Support utan att det syns vad det gäller. */
  lektionstid?: boolean;
  /** Del 300 · Till lektionen före (-1) eller efter (1) — med svep eller pilarna. */
  onByt?: (riktning: 1 | -1) => void; harForra?: boolean; harNasta?: boolean;
}) {
  const support = useMemo(() => mobilSupport(pass), [pass]);
  const svep = useRef<{ x: number; y: number; t: number } | null>(null);
  // Del 318 · Tavlan eller grupperna. Varje lektion öppnas på tavlan (Larmvy får lektionens nyckel som key)
  const [vy, setVy] = useState<'tavla' | 'grupper'>('tavla');
  const vyNu = useRef(vy);
  vyNu.current = vy;
  const varv = useLektionsVarv((r) => {
    svep.current = null;
    const ny = r === 'medsols' ? 'grupper' : 'tavla';
    if (vyNu.current === ny) return;
    vyNu.current = ny;
    vibrera([25]);
    setVy(ny);
  });
  const svepStart = (e: React.PointerEvent) => {
    // Svep som börjar på något man håller fingret på (trendkurvan, initialerna) är inte ett byte
    svep.current = onByt === undefined || (e.target as HTMLElement).closest('.mb-tavla-trend, .mb-initial') !== null ? null : { x: e.clientX, y: e.clientY, t: Date.now() };
  };
  const svepSlut = (e: React.PointerEvent) => {
    const f = svep.current; svep.current = null;
    if (f === null || onByt === undefined) return;
    const dx = e.clientX - f.x; const dy = e.clientY - f.y;
    if (Math.abs(dx) < SVEP_MIN_PX || Math.abs(dx) < 2 * Math.abs(dy) || Date.now() - f.t > SVEP_MAX_MS) return;
    if (dx < 0 && harNasta) onByt(1);
    if (dx > 0 && harForra) onByt(-1);
  };
  const kvar = (till: string) => Math.max(0, Number(till.slice(0, 2)) * 60 + Number(till.slice(3, 5)) - (Number(nu.slice(0, 2)) * 60 + Number(nu.slice(3, 5))));
  const forbokstav = forhand || test;
  const besked = `${test ? 'Testlarm · ' : forhand ? `Förhandsvisning${annanDag !== null ? ` · ${annanDag}` : ''} · ` : ''}${typ === 'start' ? `${forbokstav ? 'b' : 'B'}örjar om ${kvar(pass.start)} min` : `${forbokstav ? 's' : 'S'}lutar om ${kvar(pass.slut)} min`}`;
  return (
    <div className={`mb-larm mb-larm-${typ}`} role="dialog" aria-modal="true" aria-label={typ === 'slut' ? 'Lektionen slutar snart' : 'Lektionen börjar snart'}
      {...varv.hanterare}
      onPointerDown={(e) => { svepStart(e); varv.hanterare.onPointerDown?.(e); }}
      onPointerUp={(e) => { varv.hanterare.onPointerUp?.(e); if (varv.harVarvat()) { svep.current = null; return; } svepSlut(e); }}
      onPointerCancel={() => { svep.current = null; }}>
      <header>
        <span className="mb-larm-besked"><Ikon.klocka storlek={18} /> {besked}</span>
        <h1>{pass.klassNamn} {pass.amnesNamn}</h1>
        <p>{typ === 'slut' ? `Slutar ${pass.slut}` : `${pass.start}–${pass.slut}`} · {pass.lektion}{pass.typ !== 'Lektion' ? ` · ${pass.typ.toLowerCase()}` : ''}{pass.marke !== null ? ` · ${pass.marke}` : ''}</p>
      </header>
      {/* Del 318 · Tavlan eller de differentierade grupperna — också med ett varv medsols (grupperna) eller motsols (tavlan) */}
      <div className="mb-segment mb-larm-vyval" role="radiogroup" aria-label="Visa i lektionen" title="Rita ett varv medsols med fingret för grupperna, motsols för tavlan">
        <button type="button" role="radio" aria-checked={vy === 'tavla'} onClick={() => setVy('tavla')}>Tavlan</button>
        <button type="button" role="radio" aria-checked={vy === 'grupper'} onClick={() => setVy('grupper')}>Grupperna ↻</button>
      </div>
      <div className="mb-larm-innehall">
        {vy === 'grupper' ? <DiffVy pass={pass} visaNamn={inst.visaNamn} elev={(e) => <StartstodElev namn={e.namn} kort={e.initialer} />} /> : <>
        {typ === 'slut'
          ? <Tavla pass={pass} rubrik="Kvar på tavlan" fran={nu} trend={trend} />
          : inst.visaTavla && <Tavla pass={pass} rubrik="Skriv på tavlan" trend={trend} />}
        {typ !== 'slut' && pass.studio.length > 0 && (
          <section className="mb-kort mb-studio" aria-label="Stöd i studion">
            <h2>Stöd i studion</h2>
            {pass.studio.map((x) => (
              <div className="mb-grupp" key={`${x.fran}|${x.till}|${x.elever.map((e) => e.elevId).join(',')}`}>
                <b>{x.fran}–{x.till}</b>
                {inst.visaNamn
                  ? <ul className="mb-initialer" aria-label={`I studion ${x.fran}–${x.till}`}>{x.elever.map((e) => <StartstodElev key={e.elevId} namn={e.namn} kort={e.initialer} />)}</ul>
                  : <p>{x.elever.length} {x.elever.length === 1 ? 'elev' : 'elever'}</p>}
                {x.anteckning !== null && <small>{x.anteckning}</small>}
              </div>
            ))}
          </section>
        )}
        {typ !== 'slut' && lektionstid && support.length > 0 && <Support elever={support} visaNamn={inst.visaNamn} />}
        {typ !== 'slut' && !lektionstid && pass.anpassningar.length > 0 && (
          <section className="mb-kort mb-anpassningar" aria-label="Anpassningar">
            <h2>Anpassningar</h2>
            {inst.visaNamn
              ? (
                <ul className="mb-anp-lista">{pass.anpassningar.map((e) => (
                  <li key={e.elevId}>
                    <ul className="mb-initialer"><StartstodElev namn={e.namn} kort={e.initialer} /></ul>
                    <span>{e.texter.join(' · ')}</span>
                  </li>
                ))}</ul>
              )
              : <p>{pass.anpassningar.length} {pass.anpassningar.length === 1 ? 'elev har' : 'elever har'} anpassningar · initialerna är dolda</p>}
          </section>
        )}
        {/* Del 317 · startuppgiften: vilken version som delas ut till vilka (studion och anpassningarna står före, Del 294) */}
        {typ !== 'slut' && pass.startuppgift !== null && <StartuppgiftLarm su={pass.startuppgift} visaNamn={inst.visaNamn} lektionstid={lektionstid} />}
        {typ !== 'slut' && pass.mal.length > 0 && (
          <section className="mb-kort" aria-label="Kunskapsmål">
            <h2>Kunskapsmål</h2>
            <ul className="mb-mal">{pass.mal.map((m) => <li key={m}>{m}</li>)}</ul>
          </section>
        )}
        {typ !== 'slut' && (pass.arbete !== '' || pass.grupper.length > 0) && (
          <section className="mb-kort" aria-label="Grupperna">
            <h2>Grupperna</h2>
            {pass.arbete !== '' && <div className="mb-grupp"><b>Klassen</b><p>{pass.arbete}</p></div>}
            {pass.grupper.map((g) => (
              <div className="mb-grupp" key={g.namn}>
                <b>{g.namn} · {g.antal} {g.antal === 1 ? 'elev' : 'elever'}</b>{g.film !== null ? <span className="mb-marke">film</span> : g.tider !== null && <span className="mb-marke">egen BAM</span>}
                {g.film !== null && <p className="mb-grupp-film">🎬 Film i stället för genomgång: {g.film}</p>}
                <p>{g.arbete !== '' ? g.arbete : '—'}</p>
                {g.material !== null && <p className="mb-grupp-material">Material: {g.material}</p>}
                {g.extra !== null && <p className="mb-mut">Extra: {g.extra}</p>}
                {inst.visaNamn && g.elever.length > 0 && <ul className="mb-initialer" aria-label={`Elever i ${g.namn}`}>{g.elever.map((e) => <StartstodElev key={e.elevId} namn={e.namn} kort={e.initialer} />)}</ul>}
                {g.tider !== null && <small>{g.tider.join(' · ')}</small>}
              </div>
            ))}
          </section>
        )}
        {typ !== 'slut' && pass.individer.length > 0 && (
          <section className="mb-kort mb-individer" aria-label="Egna planer">
            <h2>Egna planer</h2>
            {inst.visaNamn
              ? (
                <ul className="mb-anp-lista">{pass.individer.map((e) => (
                  <li key={e.elevId}>
                    <ul className="mb-initialer"><StartstodElev namn={e.namn} kort={e.initialer} /></ul>
                    <span>{[e.arbete, e.material !== null ? `Material: ${e.material}` : null].filter((x) => x !== null).join(' · ')}</span>
                  </li>
                ))}</ul>
              )
              : <p>{pass.individer.length} {pass.individer.length === 1 ? 'elev har' : 'elever har'} egen plan · initialerna är dolda</p>}
          </section>
        )}
        {typ !== 'slut' && !lektionstid && pass.startstod.length > 0 && (
          <section className="mb-startstod" aria-label="Extra startstöd">
            <b>Ge extra startstöd</b>
            <small>Riskzon i {pass.amnesNamn}</small>
            {inst.visaNamn
              ? <><ul>{pass.startstod.map((e) => <StartstodElev key={e.elevId} namn={e.namn} kort={e.initialer} />)}</ul><small className="mb-startstod-hjalp">Håll fingret på initialerna — förnamnet visas nedanför fingret.</small></>
              : <p>{pass.startstod.length} {pass.startstod.length === 1 ? 'elev' : 'elever'} · initialerna är dolda</p>}
          </section>
        )}
        {typ !== 'slut' && !lektionstid && support.length > 0 && inst.visaNamn && <p className="mb-stjarninfo-rad"><StjarnInfo utanfor /></p>}
        {typ === 'slut' && nasta !== null && (
          <section className="mb-kort" aria-label="Nästa lektion">
            <h2>Nästa lektion</h2>
            <p><b>{nasta.start}–{nasta.slut} · {nasta.klassNamn} {nasta.amnesNamn}</b><br />{nasta.lektion}</p>
            {inst.start && <small>Larm {minuterFore(nasta.start, inst.minStart)}</small>}
          </section>
        )}
        </>}
        <div className="mb-knapprad">
          {onSlut !== undefined && <button type="button" className="mb-knapp sek" title="Visa det som visas när lektionen snart slutar" onClick={onSlut}>Visa slutlarmet</button>}
          {onByt !== undefined && <>
            <button type="button" className="mb-knapp sek mb-pil" aria-label="Föregående lektion" title="Gå till lektionen före (eller svep åt höger)" disabled={!harForra} onClick={() => onByt(-1)}>‹</button>
            <button type="button" className="mb-knapp sek mb-pil" aria-label="Nästa lektion" title="Gå till nästa lektion (eller svep åt vänster)" disabled={!harNasta} onClick={() => onByt(1)}>›</button>
          </>}
          <button type="button" className="mb-knapp" title="Stäng och gå till dagens pass" onClick={onKlar}>Klar</button>
        </div>
      </div>
    </div>
  );
}

export function Mobil({ s, moln, msg, onDator, efterAnonymtByte, klocka, last }: {
  /** Strukturen som visas — i anonymt läge kopian med elevernas namn utbytta. */
  s: Struktur;
  /** Knapparna för GitHub (hämta data till telefonen). */
  moln?: React.ReactNode;
  msg?: string;
  /** Byt till datorversionen. */
  onDator: () => void;
  efterAnonymtByte?: (pa: boolean) => void;
  /** Datum och klockslag — telefonens klocka om inget anges (testerna anger sin egen). */
  klocka?: () => { datum: string; tid: string };
  /** Del 292 · Appen är låst (Android-appen före inloggning): bara lektionen som ett larm har öppnat visas, utan namn. */
  last?: { lasUpp: () => void };
}) {
  const las = klocka ?? nuLokalt;
  const [nu, setNu] = useState(las);
  const [flik, setFlikRa] = useState<Flik>(() => lasInstallning<Flik>('cp.mobil.flik', 'oversikt'));
  // Del 312 · Menyradens höjd, så att reglaget i Resultat kan ligga precis ovanför den
  const mbRot = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const satt = () => { const h = navRef.current?.offsetHeight ?? 0; if (h > 0) mbRot.current?.style.setProperty('--mb-nav-h', `${h}px`); };
    satt();
    window.addEventListener('resize', satt);
    return () => window.removeEventListener('resize', satt);
  }, []);
  const setFlik = (f: Flik) => { setFlikRa(f); sparaInstallning('cp.mobil.flik', f); };
  const [inst, setInstRa] = useState<MobilInstallningar>(() => mobilInstallningar(lasInstallning<unknown>('cp.mobil.larm', null)));
  const setInst = (andring: Partial<MobilInstallningar>) => setInstRa((f) => { const ny = mobilInstallningar({ ...f, ...andring }); sparaInstallning('cp.mobil.larm', ny); return ny; });
  const [visning, setVisning] = useState<Visning | null>(null);
  /** Del 317 · Morgonens påminnelse om utskrifter har öppnat appen: kortet Skriv ut fälls ut (ett nytt nummer per gång). */
  const [utskriftOppna, setUtskriftOppna] = useState(0);
  /** Del 298 · Anonymt läge: då visas aldrig namn, inte ens efter fingeravtrycket. */
  const anonymt = useAnonymt();
  /** Del 290 · Bron till Android-appen — null i en vanlig webbläsare. */
  const bro = useMemo(() => androidBro(), []);
  // Del 292 · En låst app frågar efter fingeravtrycket direkt — utom när ett larm just har öppnat en lektion
  const arLast = last !== undefined;
  const visningRef = useRef(visning); visningRef.current = visning;
  useEffect(() => {
    if (!arLast) return;
    // en kort stund, så att ett larm som just har gått hinner öppna sin lektion först
    const t = window.setTimeout(() => { if (visningRef.current === null) last?.lasUpp(); }, 300);
    return () => window.clearTimeout(t);
  }, [arLast]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Del 294 · Listan med riskzonslarm i översikten är hopfälld tills man trycker på den. */
  const [riskOppen, setRiskOppen] = useState(false);
  /**
   * Del 305 · Krysslistan: eleverna läraren har kryssat som ordnade, sparat i telefonen (elev + ämnena). Får eleven
   * larm i ett nytt ämne blir nyckeln en annan och eleven står okryssad igen.
   */
  const [anpKryss, setAnpKryss] = useState<string[]>(() => { const v = lasInstallning<unknown>('cp.mobil.anpkryss', []); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; });
  const kryssNyckel = (e: { elevId: string; amnen: Array<{ amneId: string }> }) => `${e.elevId}|${e.amnen.map((x) => x.amneId).sort().join(',')}`;
  const vaxlaKryss = (e: { elevId: string; amnen: Array<{ amneId: string }> }) => setAnpKryss((f) => {
    const k = kryssNyckel(e);
    const ny = f.includes(k) ? f.filter((x) => x !== k) : [...f, k];
    sparaInstallning('cp.mobil.anpkryss', ny);
    return ny;
  });
  /** Del 288/294 · Eleverna med riskzonslarm som inte är tystade — varje elev en gång, med ämnena och unika initialer. */
  const riskLista = useMemo(() => {
    let elever: ReturnType<typeof riskElever> = [];
    try { elever = riskElever(s, nu.datum); } catch { elever = []; }
    const korta = unikaInitialer(elever.map((e) => e.namn));
    return elever.map((e, i) => ({ ...e, initialer: korta[i] }));
  }, [s, nu.datum]);
  /** Del 286 · Klassens trendkurvor för det visade passets ämne — hålls ”Läxförhör” eller ”Exit ticket” på tavlan visas kurvan. */
  const passTrend = useMemo(() => {
    const p = visning?.pass;
    if (p === undefined || p.amneId === null) return null;
    return {
      plats: `${p.klassNamn} ${p.amnesNamn}`, initialer: inst.visaNamn,
      kurvor: { 'socrative-laxforhor': mobilTrend(s, p.klassId, p.amneId, 'socrative-laxforhor'), 'socrative-exit': mobilTrend(s, p.klassId, p.amneId, 'socrative-exit') },
      grupper: { 'socrative-laxforhor': mobilGruppTrend(s, p.klassId, p.amneId, 'socrative-laxforhor'), 'socrative-exit': mobilGruppTrend(s, p.klassId, p.amneId, 'socrative-exit') },
    };
  }, [s, visning, inst.visaNamn]);
  /** Del 300 · Lektionen före och efter den som visas, och den dagens pass — för att bläddra i larmvyn. */
  const skolarIdNu = (s.skolar.find((la) => la.start <= nu.datum && nu.datum <= la.slut) ?? s.skolar[0])?.id ?? '';
  const grannar = useMemo(() => {
    const p = visning?.pass;
    if (p === undefined || skolarIdNu === '') return { forra: null, efter: null, dagens: p === undefined ? [] : [p] };
    return { forra: mobilGrannpass(s, skolarIdNu, p, -1, nu.datum), efter: mobilGrannpass(s, skolarIdNu, p, 1, nu.datum), dagens: mobilDag(s, skolarIdNu, p.datum, nu.datum) };
  }, [s, skolarIdNu, visning, nu.datum]);
  // Del 284 · dagen som visas under Idag — null = i dag. Bläddringen går mellan dagarna som har pass
  const [visadDag, setVisadDag] = useState<string | null>(null);
  const [besked, setBesked] = useState('');
  // Del 282 · ljusblinkningen: skärmen blinkar så länge `blink` är satt (ett nytt nummer per larm)
  const [blink, setBlink] = useState(0);
  const ljus = useCallback((i: MobilInstallningar) => {
    if (i.blinkSkarm) setBlink((n) => n + 1);
    if (i.blinkLampa) void blinkaLampa();
  }, []);
  useEffect(() => {
    if (blink === 0) return undefined;
    const t = window.setTimeout(() => setBlink(0), MOBIL_BLINK.antal * (MOBIL_BLINK.pa + MOBIL_BLINK.av) + 100);
    return () => window.clearTimeout(t);
  }, [blink]);
  const visade = useRef<{ datum: string; nycklar: string[] }>({ datum: '', nycklar: [] });

  const skolarId = (s.skolar.find((la) => la.start <= nu.datum && nu.datum <= la.slut) ?? s.skolar[0])?.id ?? '';
  const pass = useMemo(() => (skolarId === '' ? [] : mobilDag(s, skolarId, nu.datum)), [s, skolarId, nu.datum]);
  const larm = useMemo(() => mobilLarm(pass, inst), [pass, inst]);
  const nasta = mobilNastaPass(pass, nu.tid);
  const dagar = useMemo(() => (skolarId === '' ? [] : mobilDagar(s, skolarId, nu.datum)), [s, skolarId, nu.datum]);
  const dag = visadDag ?? nu.datum;
  const dagensPass = useMemo(() => (dag === nu.datum ? pass : skolarId === '' ? [] : mobilDag(s, skolarId, dag, nu.datum)), [s, skolarId, dag, nu.datum, pass]);
  const foregaende = [...dagar].reverse().find((d) => d < dag) ?? null;
  const kommande = dagar.find((d) => d > dag) ?? null;
  // Nästa lektion en annan dag — visas i Översikt när dagens pass är slut eller dagen saknar pass
  const nastaDag = nasta === null ? dagar.find((d) => d > nu.datum) ?? null : null;
  const nastaSenare = useMemo(() => (nastaDag === null || skolarId === '' ? null : mobilDag(s, skolarId, nastaDag, nu.datum)[0] ?? null), [s, skolarId, nastaDag, nu.datum]);
  const forhandsvisa = (p: MobilPass) => setVisning({ pass: p, typ: 'start', forhand: true });

  // Klockan: var tionde sekund, och direkt när vyn kommer tillbaka i förgrunden
  useEffect(() => {
    const ticka = () => setNu((f) => { const n = las(); return n.datum === f.datum && n.tid === f.tid ? f : n; });
    const t = window.setInterval(ticka, 10_000);
    document.addEventListener('visibilitychange', ticka);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', ticka); };
  }, [las]);

  // Larmet: när klockslaget har passerats vibrerar telefonen och lektionen visas — en gång per larm
  useEffect(() => {
    if (visade.current.datum !== nu.datum) {
      // Det som redan har visats i dag minns appen också över en omladdning
      const sparat = lasInstallning<{ datum: string; nycklar: string[] }>('cp.mobil.visade', { datum: '', nycklar: [] });
      visade.current = { datum: nu.datum, nycklar: sparat.datum === nu.datum && Array.isArray(sparat.nycklar) ? sparat.nycklar : [] };
    }
    const l = larmAttVisa(larm, nu.tid, visade.current.nycklar);
    if (l === null) return;
    visade.current.nycklar = [...visade.current.nycklar, l.nyckel];
    sparaInstallning('cp.mobil.visade', visade.current);
    // I Android-appen har telefonens eget alarm redan vibrerat och blinkat (Del 290)
    if (bro === null) { if (inst.vibration !== 'av') vibrera(MOBIL_VIBRATION[inst.vibration][l.typ], true); spelaLjud(inst.ljud); ljus(inst); }
    const p = pass.find((x) => x.nyckel === l.passNyckel);
    if (p !== undefined) setVisning({ pass: p, typ: l.typ, forhand: false });
  }, [larm, nu.datum, nu.tid]); // eslint-disable-line react-hooks/exhaustive-deps

  // Del 290 · Android-appen: larmen för de närmaste dagarna ställs i telefonen, så att de går också när den är låst
  useEffect(() => {
    if (bro === null || skolarId === '') return;
    try { bro.sattLarm(larmTillAndroid(mobilLarmSchema(s, skolarId, nu.datum, inst), inst.blinkLampa, inst.vibration, inst.ljud)); } catch { /* bron svarar inte */ }
  }, [bro, s, skolarId, nu.datum, inst]);
  // … och när ett alarm har gått och appen öppnas visas lektionen
  const larmRef = useRef(larm); larmRef.current = larm;
  const passRef = useRef(pass); passRef.current = pass;
  useEffect(() => {
    if (bro === null) return;
    const hamta = () => {
      let nyckel = '';
      try { nyckel = bro.hamtaLarm(); } catch { return; }
      if (nyckel === '') return;
      // Del 317 · Morgonens påminnelse om utskrifter: Översikt med kortet Skriv ut utfällt
      if (nyckel.endsWith('|utskrift')) { setVisning(null); setFlik('oversikt'); setUtskriftOppna((n) => n + 1); return; }
      const l = larmRef.current.find((x) => x.nyckel === nyckel);
      const p = l === undefined ? undefined : passRef.current.find((x) => x.nyckel === l.passNyckel);
      if (l === undefined || p === undefined) return;
      if (!visade.current.nycklar.includes(l.nyckel)) { visade.current.nycklar = [...visade.current.nycklar, l.nyckel]; sparaInstallning('cp.mobil.visade', visade.current); }
      setVisning({ pass: p, typ: l.typ, forhand: false });
    };
    const synlig = () => { if (document.visibilityState === 'visible') hamta(); };
    hamta();
    window.addEventListener('superteach-larm', hamta);
    document.addEventListener('visibilitychange', synlig);
    return () => { window.removeEventListener('superteach-larm', hamta); document.removeEventListener('visibilitychange', synlig); };
  }, [bro]);

  // Skärmen hålls tänd så länge vyn är öppen (om webbläsaren kan)
  const [vakenStatus, setVakenStatus] = useState<'pa' | 'av' | 'saknas'>('av');
  useEffect(() => {
    type Las = { release: () => Promise<void> };
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Las> } }).wakeLock;
    if (!inst.vaken) { setVakenStatus('av'); return undefined; }
    if (wl === undefined) { setVakenStatus('saknas'); return undefined; }
    let las2: Las | null = null; let slut = false;
    const ta = () => { if (document.visibilityState !== 'visible') return; wl.request('screen').then((x) => { if (slut) { void x.release(); return; } las2 = x; setVakenStatus('pa'); }).catch(() => setVakenStatus('av')); };
    ta();
    document.addEventListener('visibilitychange', ta);
    return () => { slut = true; document.removeEventListener('visibilitychange', ta); if (las2 !== null) void las2.release().catch(() => {}); };
  }, [inst.vaken]);

  // Del 303 · Testlarmet gör som när tiden för larmet är inne: telefonen vibrerar som ett alarm (i appen genom
  // telefonen själv), lampan och skärmen blinkar om det är valt, och lektionen visas som när larmet går
  const testaLarm = useCallback(() => {
    const p = nasta ?? nastaSenare ?? pass[0];
    const vibrerade = inst.vibration === 'av' || vibrera(MOBIL_VIBRATION[inst.vibration].start, true);
    spelaLjud(inst.ljud);
    ljus(inst);
    const ej = bro !== null ? ' Telefonen vibrerade inte — uppdatera appen med knappen Sök efter uppdatering.' : ' Den här webbläsaren vibrerade inte.';
    setBesked(vibrerade ? '' : `${ej.trim()} Larmet visas ändå på skärmen.`);
    if (p === undefined) { setBesked(`Schemat har inga kommande pass att visa.${vibrerade ? '' : ej}`); return; }
    setVisning({ pass: p, typ: 'start', forhand: false, test: true });
  }, [nasta, nastaSenare, pass, inst, ljus, bro]);

  // ── Resultat: klass och ämne ──
  const klasser = useMemo(() => sorteraKlasser(s.klasser), [s.klasser]);
  // Del 295 · Resultat öppnas med fokus på det aktuella ämnet (Matematik eller NO-ämnet som läses) och dess aktiva kapitel.
  // Ett eget val gäller tills appen öppnas nästa gång — det sparas inte.
  const [klassId, setKlassIdRa] = useState<string>('');
  const [amneId, setAmneIdRa] = useState<string>('');
  const [helaAmnet, setHelaAmnet] = useState(false);
  const fokus = useMemo(() => { try { return resultatFokus(s, nu.datum, nu.tid); } catch { return null; } }, [s, nu.datum]); // eslint-disable-line react-hooks/exhaustive-deps
  const valdKlass = klasser.find((k) => k.id === klassId) ?? klasser.find((k) => k.id === fokus?.klassId) ?? klasser.find((k) => k.id === nasta?.klassId) ?? klasser[0];
  const amnen = useMemo(() => (valdKlass === undefined ? [] : s.amnen.filter((a) => amnetGallerKlass(a, valdKlass.id)).sort((a, b) => a.namn.localeCompare(b.namn, 'sv'))), [s.amnen, valdKlass]);
  const klassFokus = useMemo(() => {
    if (valdKlass === undefined) return null;
    if (fokus !== null && fokus.klassId === valdKlass.id) return fokus;
    try { return resultatFokus(s, nu.datum, nu.tid, valdKlass.id); } catch { return null; }
  }, [s, valdKlass, fokus, nu.datum]); // eslint-disable-line react-hooks/exhaustive-deps
  const valtAmne = amnen.find((a) => a.id === amneId) ?? amnen.find((a) => a.id === klassFokus?.amneId) ?? amnen.find((a) => (s.resultat ?? []).some((r) => r.amneId === a.id)) ?? amnen[0];
  // Kapitlet räknas bara när klassen har prov märkta med det (delkapitelkoder i quiznamn eller rum) — annars hela ämnet
  const aktivtKap = useMemo(() => {
    if (valtAmne === undefined || valdKlass === undefined) return null;
    let kap: number | null = null;
    try { kap = aktivtKapitel(s, valtAmne.id, nu.datum); } catch { kap = null; }
    return kap !== null && mobilResultat(s, valdKlass.id, valtAmne.id, kap).senaste.length > 0 ? kap : null;
  }, [s, valdKlass, valtAmne, nu.datum]);
  const kapitel = helaAmnet ? null : aktivtKap;
  // Del 310 · Det planerade kapitlet: delkapitel som planeringen lånar in (kemins 10.1 före 7.1–7.6)
  const lanadeText = useMemo(() => {
    if (aktivtKap === null || valtAmne === undefined) return '';
    try { const l = planeratKapitelFor(s, valtAmne.id, aktivtKap, nu.datum)?.lanade ?? []; return l.length > 0 ? delkapitelText(l) : ''; } catch { return ''; }
  }, [s, valtAmne, aktivtKap, nu.datum]);
  const resultat = useMemo(() => (valdKlass === undefined || valtAmne === undefined ? null : mobilResultat(s, valdKlass.id, valtAmne.id, kapitel)), [s, valdKlass, valtAmne, kapitel]);
  const platsText = `${valdKlass?.namn ?? ''} ${valtAmne?.namn ?? ''}${kapitel !== null ? ` kap ${kapitel}` : ''}`.trim();
  // Del 305 · Rullreglaget: läxförhör, exit tickets eller båda — appen minns valet.
  // Del 306 · Nyckeltalen visas båda, och i diagrammet byts typen där.
  // Del 312 · Reglaget sitter längst ned, ovanför menyraden, där tummen når det — och styr både Senaste test och Trendklusters lista
  const [resTyp, setResTypRa] = useState<ResultatTyp>(() => { const t = lasInstallning<unknown>('cp.mobil.resultattyp', 'bada'); return arResultatTyp(t) ? t : 'bada'; });
  const setResTyp = (t: ResultatTyp) => { setResTypRa(t); sparaInstallning('cp.mobil.resultattyp', t); };

  // ── Del 302 · Schema: veckan som visas (schemaFokus = en dag i den; null = i dag) ──
  const [schemaFokusRa, setSchemaFokus] = useState<string | null>(null);
  const schemaFokus = schemaFokusRa ?? nu.datum;
  const mandag = veckansMandag(schemaFokus);
  const denHarVeckan = veckansMandag(nu.datum);
  const vecka = useMemo(() => (flik !== 'schema' || skolarId === '' ? [] : mobilVecka(s, skolarId, mandag, nu.datum)), [s, skolarId, mandag, nu.datum, flik]);
  const veckonr = (steg: number) => isoVecka(plusDagar(denHarVeckan, 7 * steg));
  // ── Del 304 · Schemat som lista eller kalender (ett varv medsols/motsols), och kalenderns zoom — appen minns båda ──
  const [schemaTyp, setSchemaTypRa] = useState<'lista' | 'kalender'>(() => (lasInstallning<string>('cp.mobil.schematyp', 'lista') === 'kalender' ? 'kalender' : 'lista'));
  const setSchemaTyp = (t: 'lista' | 'kalender') => { if (t !== schemaTyp) vibrera([20, 40, 20]); setSchemaTypRa(t); sparaInstallning('cp.mobil.schematyp', t); };
  const [schemaNiva, setSchemaNivaRa] = useState<SchemaNiva>(() => { const n = lasInstallning<unknown>('cp.mobil.schemaniva', SCHEMA_STANDARDNIVA); return arSchemaNiva(n) ? n : SCHEMA_STANDARDNIVA; });
  const setSchemaNiva = (n: SchemaNiva) => { setSchemaNivaRa(n); sparaInstallning('cp.mobil.schemaniva', n); };
  const skolarNu = s.skolar.find((la) => la.id === skolarId) ?? { start: nu.datum, slut: nu.datum };
  const omfang = useMemo(() => schemaOmfang(schemaNiva, schemaFokus, skolarNu), [schemaNiva, schemaFokus, skolarNu.start, skolarNu.slut]); // eslint-disable-line react-hooks/exhaustive-deps
  const kalPass = useMemo(() => (flik !== 'schema' || schemaTyp !== 'kalender' || skolarId === '' ? new Map<string, KalenderPass[]>() : mobilKalender(s, skolarId, omfang.fran, omfang.till, nu.datum)), [s, skolarId, omfang, nu.datum, flik, schemaTyp]);
  const zooma = (r: 1 | -1) => { const z = schemaZooma(schemaNiva, schemaFokus, r, nu.datum, skolarNu); if (z.niva !== schemaNiva) vibrera(15); setSchemaNiva(z.niva); setSchemaFokus(z.fokus === nu.datum ? null : z.fokus); };
  // Ett pass i kalendern öppnas som lektionen i mobilvyn: dagens pass med samma tid, ämne och klass
  const oppnaKalenderPass = (kp: KalenderPass) => {
    if (skolarId === '') return;
    const p = mobilDag(s, skolarId, kp.datum, nu.datum).find((x) => x.start === kp.start && x.amnesNamn === kp.amnesNamn && x.klassNamn === kp.klassNamn) ?? mobilDag(s, skolarId, kp.datum, nu.datum).find((x) => x.start === kp.start);
    if (p !== undefined) forhandsvisa(p);
  };
  // Listan: ett varv medsols med fingret visar kalendern. Fingret rullar sidan samtidigt, så varvet läses ur
  // pekhändelserna utan att stoppa rullningen
  const listVrid = useRef<Vridning>(VRIDNING_START);
  /** Del 306 · Var fingret sattes ned i listan och var det är nu — ett svep åt sidan byter vecka. */
  const listStart = useRef<{ x0: number; y0: number; x: number; y: number } | null>(null);
  const listGest = {
    onTouchStart: (e: React.TouchEvent) => {
      listVrid.current = VRIDNING_START;
      const t = e.touches?.[0];
      listStart.current = e.touches?.length === 1 && t !== undefined ? { x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY } : null;
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s0 = listStart.current; listStart.current = null;
      if (s0 === null || (e.touches?.length ?? 0) > 0) return;
      // Del 307 · Där fingret släpptes — eller där det senast var, om händelsen inte säger det
      const t = e.changedTouches?.[0];
      const x = t?.clientX ?? s0.x; const y = t?.clientY ?? s0.y;
      const r = sidsvep(x - s0.x0, y - s0.y0, listVrid.current);
      if (r !== null) { vibrera(10); setSchemaFokus(plusDagar(mandag, 7 * r)); }
    },
    onTouchMove: (e: React.TouchEvent) => {
      if (e.touches?.length !== 1) { listVrid.current = VRIDNING_START; listStart.current = null; return; }
      const t = e.touches[0];
      if (listStart.current !== null) { listStart.current.x = t.clientX; listStart.current.y = t.clientY; }
      const r = vrid(listVrid.current, t.clientX, t.clientY);
      listVrid.current = r.v;
      if (r.varv === 'medsols') { listVrid.current = VRIDNING_START; setSchemaTyp('kalender'); }
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.buttons === 0) return;
      const r = vrid(listVrid.current, e.clientX, e.clientY);
      listVrid.current = r.v;
      if (r.varv === 'medsols') { listVrid.current = VRIDNING_START; setSchemaTyp('kalender'); }
    },
    onPointerDown: () => { listVrid.current = VRIDNING_START; },
  };
  /**
   * Del 312 · Mittknappen i schemats huvud visar veckan (eller veckorna) som visas — blå när i dag är med. Annars står
   * vägen tillbaka under: ↑ v.49 (eller ↑ i dag när den här veckan visas men inte i dag). Ett tryck går till i dag.
   */
  const veckaMitt = (fran: string, till: string) => {
    const w0 = isoVecka(fran); const w1 = isoVecka(till);
    const text = w0 === w1 ? `v.${w0}` : `v.${w0}–${w1}`;
    const namn = w0 === w1 ? `Vecka ${w0}` : `Vecka ${w0}–${w1}`;
    const idagMed = fran <= nu.datum && nu.datum <= till;
    const veckanMed = veckansMandag(fran) <= denHarVeckan && denHarVeckan <= veckansMandag(till);
    const tillbaka = veckanMed ? '↑ i dag' : `↑ v.${veckonr(0)}`;
    return (
      <button type="button" className={`mb-knapp sek mb-veckomitt${idagMed ? ' mb-nu-vecka' : ''}`} aria-label={idagMed ? `${namn}, med i dag` : `${namn} — tillbaka till ${veckanMed ? 'i dag' : `den här veckan, vecka ${veckonr(0)}`}`}
        title={idagMed ? 'Veckan som visas — i dag är med' : 'Tillbaka till i dag'} onClick={() => setSchemaFokus(null)}>
        <span>{text}</span>{!idagMed && <small>{tillbaka}</small>}
      </button>
    );
  };
  const dagSpann = (fran: string, till: string) => (fran === till ? datumText(fran) : `${kortDag(fran)} – ${kortDag(till)}`);
  const MANAD_LANG = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
  const manadNamn = (d: string) => `${MANAD_LANG[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
  const kalRubrik = (() => {
    const o = omfang;
    if (o.niva === 'd1') return datumText(o.dagar[0] ?? o.fran);
    if (o.niva === 'termin') return `${o.fran.slice(5, 7) <= '06' ? 'Vårterminen' : 'Höstterminen'} ${o.fran.slice(0, 4)}`;
    if (o.niva === 'lasar') return `Läsåret ${o.fran.slice(0, 4)}/${o.till.slice(2, 4)}`;
    if (o.niva === 'm1') return stor(manadNamn(o.fran));
    if (o.niva === 'm2' || o.niva === 'm3') {
      const ettAr = o.fran.slice(0, 4) === o.till.slice(0, 4);
      return `${stor(MANAD_LANG[Number(o.fran.slice(5, 7)) - 1].slice(0, 3))}${ettAr ? '' : ` ${o.fran.slice(0, 4)}`} – ${MANAD_LANG[Number(o.till.slice(5, 7)) - 1].slice(0, 3)} ${o.till.slice(0, 4)}`;
    }
    const v0 = o.veckor[0]?.nr; const v1 = o.veckor[o.veckor.length - 1]?.nr;
    return v0 === v1 ? `Vecka ${v0}` : `Vecka ${v0}–${v1}`;
  })();

  const larmtider = (p: MobilPass) => [inst.start ? minuterFore(p.start, inst.minStart) : null, inst.slut ? minuterFore(p.slut, inst.minSlut) : null].filter((x): x is string => x !== null);
  const skarm = typeof window !== 'undefined' ? `${window.innerWidth} × ${window.innerHeight}` : '';
  // Lampan nås genom kameran: när reglaget slås på frågar webbläsaren om lov och lampan blinkar två gånger som prov
  const bytLampa = (pa: boolean) => {
    setInst({ blinkLampa: pa });
    if (!pa) return;
    // Del 303 · En äldre app kan inte tända lampan själv — då ska den uppdateras, inte gå via kameran (det kan inte webbvyn)
    if (bro !== null && typeof bro.lampa !== 'function') {
      setInst({ blinkLampa: false });
      setBesked('Den här versionen av appen kan inte tända lampan. Tryck på Sök efter uppdatering av appen längre ned och installera den nya versionen — sedan går reglaget att slå på.');
      return;
    }
    void blinkaLampa(2).then((r) => {
      if (r === 'ok') { setBesked(''); return; }
      setInst({ blinkLampa: false });
      let orsak = '';
      try { orsak = bro?.lampStatus?.() ?? ''; } catch { orsak = ''; }
      setBesked(r === 'nekad' ? 'Lampan nås genom kameran, och webbläsaren fick inte använda den. Tillåt kameran för sidan och slå på reglaget igen.'
        : bro !== null ? `Appen hittade ingen lampa att tända${orsak.startsWith('fel') ? ` (${orsak})` : ''}. Skärmen kan blinka i stället.` : 'Den här webbläsaren når inte telefonens lampa. Skärmen kan blinka i stället.');
    });
  };

  // Del 292 · Låst app: bara lektionen som ett larm har öppnat (utan namn), och knappen för att låsa upp
  if (last !== undefined) {
    const p = visning?.pass;
    return (
      <div className="mb mb-last" data-last="ja">
        <NamnLas.Provider value={true}>
          {visning !== null && p !== undefined
            ? <Larmvy pass={p} typ={visning.typ} nu={nu.tid} forhand={false} annanDag={null} inst={inst} nasta={pass.find((x) => x.start >= p.slut) ?? null} trend={null} onKlar={() => setVisning(null)} lektionstid={arLektionstid(p, nu.datum, nu.tid, inst.minStart)} />
            : null}
        </NamnLas.Provider>
        <section className={`mb-lasruta${visning !== null ? ' over' : ''}`} aria-label="Appen är låst">
          {visning === null && <><h1>SuperTeach är låst</h1><p>Logga in med fingeravtrycket för att se planeringen, resultaten och elevernas namn.</p></>}
          <button type="button" className="mb-knapp" title="Logga in med fingeravtrycket (telefonens skärmlås fungerar som reserv)" onClick={last.lasUpp}>🔓 Lås upp med fingeravtryck</button>
          {visning !== null && <small>Lektionen visas utan namn tills appen är upplåst.</small>}
        </section>
      </div>
    );
  }

  return (
    <div ref={mbRot} className="mb" data-flik={flik} data-anonymt={anonymt ? 'ja' : undefined}>
      {/* Del 303 · Anonymt läge: en liten flik högst upp till vänster i stället för bandet och märket */}
      <AnonymtFlik efterByte={efterAnonymtByte} />
      <main className="mb-sida">
        {msg !== undefined && msg !== '' && <p className="status" role="status">{msg}</p>}
        {besked !== '' && <p className="status warn" role="status">{besked}</p>}

        {flik === 'oversikt' && (<>
          <header className="mb-rubrik"><small>{datumText(nu.datum)}</small><h1>Översikt</h1></header>
          {nasta !== null ? (
            <section className="mb-nasta" aria-label="Nästa lektion">
              <span className="mb-larm-besked"><Ikon.klocka storlek={18} /> {nasta.start <= nu.tid ? 'Pågår nu' : `Nästa lektion${inst.start ? ` · larm ${minuterFore(nasta.start, inst.minStart)}` : ''}`}</span>
              <b>{nasta.klassNamn} {nasta.amnesNamn}</b>
              <p>{nasta.start}–{nasta.slut} · {nasta.lektion}</p>
              <button type="button" className="mb-knapp ljus" title="Visa vad som ska stå på tavlan, vad grupperna ska göra och vilka som ska få startstöd" onClick={() => forhandsvisa(nasta)}>Visa tavlan och grupperna</button>
            </section>
          ) : nastaSenare !== null ? (
            <section className="mb-nasta" aria-label="Nästa lektion">
              <span className="mb-larm-besked"><Ikon.klocka storlek={18} /> Nästa lektion · {kortDag(nastaSenare.datum)}{inst.start ? ` · larm ${minuterFore(nastaSenare.start, inst.minStart)}` : ''}</span>
              <b>{nastaSenare.klassNamn} {nastaSenare.amnesNamn}</b>
              <p>{nastaSenare.start}–{nastaSenare.slut} · {nastaSenare.lektion}</p>
              <button type="button" className="mb-knapp ljus" title="Visa hur det ser ut när lektionen börjar: tavlan, grupperna och startstödet" onClick={() => forhandsvisa(nastaSenare)}>Visa tavlan och grupperna</button>
            </section>
          ) : (
            <section className="mb-kort" aria-label="Nästa lektion"><h2>{pass.length === 0 ? 'Inga lektioner i dag' : 'Dagens lektioner är slut'}</h2><p className="mb-mut">{pass.length === 0 ? 'Schemat har inga pass den här dagen.' : `${pass.length} pass i dag.`}</p></section>
          )}

          {/* Del 317 · det som ska skrivas ut före dagens och nästa lektionsdags lektioner */}
          <UtskriftKort s={s} skolarId={skolarId} idag={nu.datum} tid={nu.tid} nastaDag={dagar.find((d) => d > nu.datum) ?? null} oppna={utskriftOppna} />
          {/* Del 313 · det som ska ordnas inför veckans lektioner */}
          <Forbered s={s} skolarId={skolarId} idag={nu.datum} visaNamn={inst.visaNamn} />

          {riskLista.length > 0 && (() => {
            const ovanliga = riskLista.filter((e) => e.ovanlig && !anpKryss.includes(kryssNyckel(e))).length;
            return (
              <section className={`mb-startstod mb-risklista${riskOppen ? ' oppen' : ''}`} aria-label="Anpassning">
                <button type="button" className="mb-risk-vaxla" aria-expanded={riskOppen} title={riskOppen ? 'Dölj listan' : 'Visa eleverna i riskzonen som behöver en anpassning'} onClick={() => setRiskOppen(!riskOppen)}>
                  <span><b>Anpassning</b>{ovanliga > 0 && <small>{ovanliga} {ovanliga === 1 ? 'ny' : 'nya'}</small>}</span>
                  <i aria-hidden="true">{riskOppen ? '▾' : '▸'}</i>
                </button>
                {riskOppen && (
                  <div className="mb-risk-rulla">
                    <ul className="mb-risk-elever" aria-label="Elever i riskzonen">
                      {[...riskLista].sort((a, b) => Number(anpKryss.includes(kryssNyckel(a))) - Number(anpKryss.includes(kryssNyckel(b)))).map((e) => (
                        <li key={e.elevId} className={`${e.ovanlig ? 'ovanlig' : ''}${anpKryss.includes(kryssNyckel(e)) ? ' kryssad' : ''}`.trim() || undefined}>
                          <input type="checkbox" className="mb-anp-kryss" checked={anpKryss.includes(kryssNyckel(e))} aria-label={`Anpassningen är ordnad${inst.visaNamn ? ` för ${e.initialer}` : ''} (${e.amnen.map((x) => x.amnesNamn).join(', ')})`}
                            title="Kryssa när anpassningen är ordnad. Krysset sparas bara i den här telefonen — elevens data ändras inte." onChange={() => vaxlaKryss(e)} />
                          {inst.visaNamn ? <ul className="mb-initialer"><StartstodElev namn={e.namn} kort={e.initialer} /></ul> : <span className="mb-risk-klass">{e.klassNamn}</span>}
                          <span className="mb-risk-amnen">
                            {inst.visaNamn && <small>{e.klassNamn}</small>}
                            <span>{e.amnen.map((x) => <span key={x.amneId} className={x.lage === 'igen' ? 'igen' : undefined} title={x.lage === 'igen' ? `${x.amnesNamn}: larmet går igen — ingen förbättring sedan det tystades` : `${x.amnesNamn}: i riskzonen sedan ${Number(x.sedan.slice(8, 10))}/${Number(x.sedan.slice(5, 7))}`}>{x.amnesNamn}{x.lage === 'igen' ? ' ↻' : ''}</span>)}</span>
                            {e.ovanlig && <span className="mb-marke mb-ny" title="Eleven ligger inte i riskzonen i andra ämnen och har inte gjort det tidigare under terminen">ny i riskzonen</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <small className="mb-startstod-hjalp">Kryssa eleverna när anpassningen är ordnad — krysset sparas i telefonen och tas bort om eleven får larm i ett nytt ämne. ”Ny i riskzonen” = inte i andra ämnen och inte tidigare under terminen. ↻ = larmet går igen. Anpassningar läggs in i elevkortet på datorn.</small>
                  </div>
                )}
              </section>
            );
          })()}
          <section className="mb-kort" aria-label="Larm i mobilen">
            <h2>Larm i mobilen</h2>
            {bro === null
              ? <p className="mb-mut">Mobilen vibrerar och visar lektionen. Larmen går när appen är öppen på skärmen.</p>
              : (
                <div aria-label="Android-larm">
                  <p className="mb-mut">Android-appen ställer larmen som alarm i telefonen. De går också när telefonen är låst, och lektionen öppnas på låsskärmen.</p>
                  {androidSaknas(bro).map((x) => <p key={x} className="mb-varning">{x}</p>)}
                </div>
              )}
            <div className="mb-rad"><span>Före start</span><Minuter varde={inst.minStart} etikett="minuter före start" onByte={(v) => setInst({ minStart: v })} /><Brytare pa={inst.start} etikett="Larm före lektionens start" hjalp="Vibrera och visa lektionen före passets start" onByte={(v) => setInst({ start: v })} /></div>
            <div className="mb-rad"><span>Före slut</span><Minuter varde={inst.minSlut} etikett="minuter före slut" onByte={(v) => setInst({ minSlut: v })} /><Brytare pa={inst.slut} etikett="Larm före lektionens slut" hjalp="Vibrera och visa det som är kvar före passets slut" onByte={(v) => setInst({ slut: v })} /></div>
            <div className="mb-rad"><span>Påminn om utskrifter</span>
              <input type="time" className="mb-tid" aria-label="Klockslag för påminnelsen om utskrifter" title="När telefonen påminner om dagens utskrifter (startuppgifterna och gruppernas material) — senast en halvtimme före första lektionen" value={inst.utskriftTid} disabled={!inst.utskrift} onChange={(e) => { if (/^\d{2}:\d{2}$/.test(e.target.value)) setInst({ utskriftTid: e.target.value }); }} />
              <Brytare pa={inst.utskrift} etikett="Påminnelse om utskrifter" hjalp={bro !== null ? 'Telefonen påminner på morgonen de dagar som har lektioner med startuppgift eller material att förbereda — med vad som ska skrivas ut och hur många ex' : 'Påminnelsen ställs som alarm i Android-appen. Här i webbläsaren står utskrifterna i kortet Skriv ut överst i Översikt'} onByte={(v) => setInst({ utskrift: v })} /></div>
            <div className="mb-rad mb-rad-val"><span>Vibration vid larm</span>
              <span className="mb-segment" role="radiogroup" aria-label="Vibration vid larm">
                {MOBIL_VIBRATIONER.map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={inst.vibration === v} title={v === 'av' ? 'Larmet vibrerar inte — det visas och blinkar som du har valt' : `${MOBIL_VIBRATION_NAMN[v]} vibration — telefonen vibrerar en gång som prov`}
                    onClick={() => { setInst({ vibration: v }); if (v !== 'av') vibrera(MOBIL_VIBRATION[v].start, true); }}>{MOBIL_VIBRATION_NAMN[v]}</button>
                ))}
              </span>
            </div>
            <div className="mb-rad mb-rad-val"><span>Ljud vid larm</span>
              <span className="mb-segment mb-segment-ljud" role="radiogroup" aria-label="Ljud vid larm">
                {MOBIL_LJUDEN.map((l) => (
                  <button key={l} type="button" role="radio" aria-checked={inst.ljud === l} aria-label={MOBIL_LJUD_BESKRIVNING[l]} title={l === 'av' ? 'Larmet är tyst — det vibrerar och visas som du har valt' : `${MOBIL_LJUD_BESKRIVNING[l]} — signalen spelas en gång som prov`}
                    onClick={() => { setInst({ ljud: l }); spelaLjud(l); }}>{MOBIL_LJUD_NAMN[l]}</button>
                ))}
              </span>
            </div>
            <div className="mb-rad"><span>Visa tavlan (BAM) vid larm</span><Brytare pa={inst.visaTavla} etikett="Visa tavlan vid larm" hjalp="Visa lektionens delar med klockslag när larmet går" onByte={(v) => setInst({ visaTavla: v })} /></div>
            <div className="mb-rad"><span>Visa initialer på startstöd</span><Brytare pa={inst.visaNamn} etikett="Visa initialer på startstöd" hjalp="På: elevernas initialer visas, och namnet när du håller fingret på dem. Av: bara antalet elever visas" onByte={(v) => setInst({ visaNamn: v })} /></div>
            <div className="mb-rad"><span>Blinka med skärmen vid larm</span><Brytare pa={inst.blinkSkarm} etikett="Blinka med skärmen vid larm" hjalp="Skärmen blinkar ljust sex gånger när larmet går — två blinkningar i sekunden" onByte={(v) => { setInst({ blinkSkarm: v }); if (v) setBlink((n) => n + 1); }} /></div>
            <div className="mb-rad"><span>Blinka med lampan vid larm</span><Brytare pa={inst.blinkLampa} etikett="Blinka med lampan vid larm" hjalp={bro !== null ? 'Telefonens lampa blinkar sex gånger när larmet går — också när telefonen är låst. Den blinkar två gånger som prov när du slår på reglaget' : 'Telefonens lampa blinkar sex gånger när larmet går. Lampan nås genom kameran — webbläsaren frågar om lov första gången, och ingen bild tas'} onByte={bytLampa} /></div>
            <div className="mb-rad"><span>Skärmen tänd när appen är öppen</span><Brytare pa={inst.vaken} etikett="Skärmen tänd när appen är öppen" hjalp="Håller skärmen tänd så att larmen kan gå — drar mer batteri" onByte={(v) => setInst({ vaken: v })} /></div>
            <p className="mb-mut" aria-label="Skärmens status">{vakenStatus === 'pa' ? 'Skärmen hålls tänd.' : vakenStatus === 'saknas' ? 'Den här webbläsaren kan inte hålla skärmen tänd.' : inst.vaken ? 'Skärmen hålls tänd när appen syns.' : 'Skärmen släcks som vanligt — då går inga larm.'}</p>
            <button type="button" className="mb-knapp sek" title="Vibrera och visa larmet för nästa pass, för att prova" onClick={testaLarm}>Testa larmet</button>
          </section>

          <section className="mb-kort" aria-label="Data och visning">
            <h2>Data och visning</h2>
            <p className="mb-mut">Mobilen läser bara. Hämta det senaste från GitHub när planeringen har ändrats på datorn.</p>
            {moln !== undefined && <div className="mb-moln">{moln}</div>}
            <div className="mb-knapprad">
              <AnonymtKnapp efterByte={efterAnonymtByte} />
              <button type="button" className="mb-knapp sek" title="Visa appen som på datorn — för att fylla i GitHub-nyckeln eller ändra i planeringen" onClick={onDator}>Visa datorversionen</button>
            </div>
            <button type="button" className="mb-knapp sek" title="Laddar om appen så att den senaste versionen hämtas" onClick={() => window.location.reload()}>Ladda om appen</button>
            <p className="mb-mut" aria-label="Appens version">Version: {VERSION}{BYGGD !== '' ? ` · byggd ${kortDag(BYGGD.slice(0, 10))} ${new Date(BYGGD).toTimeString().slice(0, 5)}` : ''}</p>
            {bro !== null && (() => {
              // Del 296 · Android-appens eget versionsnummer, och en knapp som söker efter en ny version direkt
              let bygge = 0;
              try { bygge = bro.bygge?.() ?? 0; } catch { bygge = 0; }
              return (<>
                {bygge > 0 && <p className="mb-mut" aria-label="Android-appens version">Android-appen: version {bygge}</p>}
                {typeof bro.sokUppdatering === 'function' && (
                  <button type="button" className="mb-knapp sek" title="Söker direkt efter en ny version av Android-appen. Annars söker appen själv varje gång den öppnas (högst var femtonde minut)."
                    onClick={() => { try { bro.sokUppdatering?.(); } catch { /* bron svarar inte */ } }}>Sök efter uppdatering av appen</button>
                )}
              </>);
            })()}
            <p className="mb-mut" aria-label="Skärmens storlek">Skärm: {skarm} punkter</p>
            {/* Del 307 · Raderna källkod, räknade när appen byggdes */}
            <p className="mb-mut mb-kallkod" aria-label="Källkod">{KALLKOD === null
              ? 'Källkod: raderna räknas när appen byggs.'
              : <>Källkod: <span className="mb-kallkod-del">webbappen {tal(KALLKOD.webb.rader)} rader</span> · <span className="mb-kallkod-del">Android-appen {tal(KALLKOD.android.rader)} rader</span></>}</p>
          </section>
        </>)}

        {flik === 'idag' && (<>
          <header className="mb-rubrik"><small>{datumText(dag)} · {dagensPass.length} pass</small><h1>{dag === nu.datum ? 'Idag' : stor(DAGAR[new Date(`${dag}T12:00:00`).getDay()])}</h1></header>
          <div className="mb-dagar" role="group" aria-label="Byt dag">
            <button type="button" className="mb-knapp sek" disabled={foregaende === null} aria-label="Föregående dag med pass" title={foregaende === null ? 'Ingen tidigare dag med pass' : `Visa ${kortDag(foregaende)}`} onClick={() => setVisadDag(foregaende === nu.datum ? null : foregaende)}>‹</button>
            <button type="button" className="mb-knapp sek" disabled={dag === nu.datum} title="Tillbaka till i dag" onClick={() => setVisadDag(null)}>Idag</button>
            <button type="button" className="mb-knapp sek" disabled={kommande === null} aria-label="Nästa dag med pass" title={kommande === null ? 'Ingen senare dag med pass' : `Visa ${kortDag(kommande)}`} onClick={() => setVisadDag(kommande === nu.datum ? null : kommande)}>›</button>
          </div>
          {dagensPass.length === 0 && <section className="mb-kort"><p className="mb-mut">Inga pass {dag === nu.datum ? 'i dag' : 'den här dagen'}.{kommande !== null ? ` Nästa dag med pass är ${kortDag(kommande)} — tryck på ›.` : ''}</p></section>}
          {dagensPass.map((p) => {
            const tider = larmtider(p);
            const lage = dag !== nu.datum ? '' : p.slut <= nu.tid ? 'varit' : p === nasta ? 'nasta' : '';
            return (
              <button type="button" key={p.nyckel} className={`mb-pass ${lage}`} aria-label={`${p.start}–${p.slut} ${p.klassNamn} ${p.amnesNamn}`} title="Visa hur det ser ut när lektionen börjar: tavlan, grupperna och startstödet" onClick={() => forhandsvisa(p)}>
                <span className="mb-pass-tid"><b>{p.start}–{p.slut}</b>{lage === 'nasta' && <span className="mb-marke">{p.start <= nu.tid ? 'Pågår' : 'Nästa'}</span>}<small>{p.typ}{p.marke !== null ? ` · ${p.marke}` : ''}</small></span>
                <span className="mb-pass-namn">{p.klassNamn} {p.amnesNamn}</span>
                <span>{p.lektion}</span>
                <small>{[tider.length > 0 ? `Larm ${tider.join(' och ')}` : null, p.grupper.length > 0 ? `${p.grupper.length === 1 ? p.grupper[0].namn : `${p.grupper.length} grupper`} med eget arbete` : null, p.startstod.length > 0 ? `${p.startstod.length} startstöd` : null, p.studio.length > 0 ? `${new Set(p.studio.flatMap((x) => x.elever.map((e) => e.elevId))).size} i studion` : null].filter((x) => x !== null).join(' · ')}</small>
              </button>
            );
          })}
        </>)}

        {flik === 'schema' && schemaTyp === 'kalender' && (<>
          <header className="mb-rubrik"><small>{SCHEMA_NIVA_NAMN[schemaNiva]} · {dagSpann(omfang.dagar[0] ?? omfang.fran, omfang.dagar[omfang.dagar.length - 1] ?? omfang.till)}</small><h1>{kalRubrik}</h1></header>
          <div className="mb-dagar" role="group" aria-label="Bläddra i kalendern">
            <button type="button" className="mb-knapp sek" aria-label="Bakåt" title={`Visa föregående ${SCHEMA_NIVA_NAMN[schemaNiva].toLowerCase()}`} disabled={schemaNiva === 'lasar'}
              onClick={() => setSchemaFokus(schemaBladdra(schemaNiva, schemaFokus, -1, skolarNu))}>←</button>
            {veckaMitt(omfang.fran, omfang.till)}
            <button type="button" className="mb-knapp sek" aria-label="Framåt" title={`Visa nästa ${SCHEMA_NIVA_NAMN[schemaNiva].toLowerCase()}`} disabled={schemaNiva === 'lasar'}
              onClick={() => setSchemaFokus(schemaBladdra(schemaNiva, schemaFokus, 1, skolarNu))}>→</button>
          </div>
          <SchemaKalender omfang={omfang} pass={kalPass} idag={nu.datum} nuTid={nu.tid} onPass={oppnaKalenderPass} onZooma={zooma}
            onDag={(d) => { setSchemaNiva('d1'); setSchemaFokus(d === nu.datum ? null : d); }} onVarv={(v) => { if (v === 'motsols') setSchemaTyp('lista'); }}
            onBladdra={(r) => { if (schemaNiva === 'lasar') return; vibrera(10); setSchemaFokus(schemaBladdra(schemaNiva, schemaFokus, r, skolarNu)); }} />
          <p className="mb-mut mb-trend-hjalp">Dra isär två fingrar för färre dagar — en dag i taget — och nyp ihop för fler: veckor, månader, terminen och hela läsåret. Svep åt vänster eller höger för nästa eller föregående. Ett varv motsols med fingret visar listan igen. Tryck på en lektion för att öppna den.</p>
        </>)}

        {flik === 'schema' && schemaTyp === 'lista' && (<div className="mb-schema-lista" {...listGest}>
          <header className="mb-rubrik"><small>{kortDag(mandag)} – {kortDag(plusDagar(mandag, 4))}</small><h1>Vecka {isoVecka(mandag)}</h1></header>
          <div className="mb-dagar mb-veckodagar" role="group" aria-label="Byt vecka">
            <button type="button" className="mb-knapp sek" aria-label="Förra veckan" title={`Visa vecka ${isoVecka(plusDagar(mandag, -7))}`} onClick={() => setSchemaFokus(plusDagar(mandag, -7))}>← v.{isoVecka(plusDagar(mandag, -7))}</button>
            {veckaMitt(mandag, plusDagar(mandag, 6))}
            <button type="button" className="mb-knapp sek" aria-label="Nästa vecka" title={`Visa vecka ${isoVecka(plusDagar(mandag, 7))}`} onClick={() => setSchemaFokus(plusDagar(mandag, 7))}>→ v.{isoVecka(plusDagar(mandag, 7))}</button>
          </div>
          {vecka.map(({ datum, pass: dp }) => (
            <section key={datum} className={`mb-kort mb-schemadag${datum === nu.datum ? ' idag' : ''}${datum < nu.datum ? ' varit' : ''}`} aria-label={datumText(datum)}>
              <h2>{stor(DAGAR[new Date(`${datum}T12:00:00`).getDay()])} <small>{kortDag(datum).replace(/^\S+\s/, '')}</small>{datum === nu.datum && <span className="mb-marke">Idag</span>}</h2>
              {dp.length === 0
                ? <p className="mb-mut">Inga pass.</p>
                : <ul className="mb-schema-pass">{dp.map((p) => (
                  <li key={p.nyckel}>
                    <button type="button" className={datum < nu.datum || (datum === nu.datum && p.slut <= nu.tid) ? 'varit' : undefined} aria-label={`${datumText(datum)} ${p.start}–${p.slut} ${p.klassNamn} ${p.amnesNamn}`}
                      title="Visa hur det ser ut när lektionen börjar: tavlan, grupperna och stödet" onClick={() => forhandsvisa(p)}>
                      <b>{p.start}–{p.slut}</b><span>{p.klassNamn} {p.amnesNamn}</span><small>{p.lektion}</small>
                    </button>
                  </li>
                ))}</ul>}
            </section>
          ))}
          <p className="mb-mut mb-trend-hjalp">Svep åt vänster eller höger för nästa eller förra veckan. Rita ett varv medsols med fingret för veckan som kalender. Håll fingret på Schema längst ned och följ strålen till veckan du vill se.</p>
        </div>)}

        {flik === 'resultat' && (<>
          <header className="mb-rubrik"><small>Läxförhör och exit tickets</small><h1>Resultat</h1></header>
          <div className="mb-val">
            <label>Klass<select aria-label="Klass" title="Välj klass" value={valdKlass?.id ?? ''} onChange={(e) => { setKlassIdRa(e.target.value); setAmneIdRa(''); setHelaAmnet(false); }}>{klasser.map((k) => <option key={k.id} value={k.id}>{k.namn}</option>)}</select></label>
            <label>Ämne<select aria-label="Ämne" title="Välj ämne" value={valtAmne?.id ?? ''} onChange={(e) => { setAmneIdRa(e.target.value); setHelaAmnet(false); }}>{amnen.map((a) => <option key={a.id} value={a.id}>{a.namn}</option>)}</select></label>
          </div>
          {aktivtKap !== null && (
            <div className="mb-kapitelval" role="radiogroup" aria-label="Omfång">
              <button type="button" role="radio" aria-checked={!helaAmnet} title={`Bara proven i kapitel ${aktivtKap}${lanadeText !== '' ? ` och ${lanadeText}` : ''} — det kapitel planeringen är i`} onClick={() => setHelaAmnet(false)}>Kapitel {aktivtKap}{lanadeText !== '' ? ` + ${lanadeText}` : ''}</button>
              <button type="button" role="radio" aria-checked={helaAmnet} title="Alla prov i ämnet" onClick={() => setHelaAmnet(true)}>Hela ämnet</button>
            </div>
          )}
          {resultat === null || (resultat.senaste.length === 0) ? (
            <section className="mb-kort"><p className="mb-mut">Inga resultat är inlästa för {valdKlass?.namn ?? 'klassen'}{valtAmne !== undefined ? ` i ${valtAmne.namn}` : ''}{kapitel !== null ? ` i kapitel ${kapitel}` : ''}.</p>{kapitel !== null && <button type="button" className="mb-knapp sek" onClick={() => setHelaAmnet(true)}>Visa hela ämnet</button>}</section>
          ) : (<>
            <div className="mb-nyckeltal">
              <TrendHall trend={resultat.trend.laxforhor} grupper={resultat.trendGrupper.laxforhor} annan={{ trend: resultat.trend.exit, grupper: resultat.trendGrupper.exit }} initialer={inst.visaNamn} plats={platsText} className="mb-kort" etikett="Läxförhör"><small>Läxförhör</small><b>{resultat.laxforhor.snitt === null ? '—' : `${resultat.laxforhor.snitt} %`}</b><small>snitt · {resultat.laxforhor.antal} test</small></TrendHall>
              <TrendHall trend={resultat.trend.exit} grupper={resultat.trendGrupper.exit} annan={{ trend: resultat.trend.laxforhor, grupper: resultat.trendGrupper.laxforhor }} initialer={inst.visaNamn} plats={platsText} className="mb-kort" etikett="Exit ticket"><small>Exit ticket</small><b>{resultat.exit.snitt === null ? '—' : `${resultat.exit.snitt} %`}</b><small>snitt · {resultat.exit.antal} test</small></TrendHall>
            </div>
            <p className="mb-mut mb-trend-hjalp">Håll fingret på Läxförhör eller Exit ticket för klassens trendkurva. Dra sedan upp (stigande), ner (trendar nedåt), fram (över målet: stabila och ojämna) eller bakåt (riskzon) — samma grupper som i Trendkluster — och släpp. Mellan två håll visas båda grupperna. Rita ett varv medsols för alla elevers kurvor, motsols för snittet; det gäller också klassens kurva. Byt mellan Läxa och Exit med reglaget längst ned i diagrammet.</p>
            <KlusterBollar kluster={resultat.kluster} test={resultat.klusterTest} val={resTyp} anonymt={anonymt} />
            {/* Del 308 · Kunskapskedjan: klassen, lektionerna och eleven — samma analys som på datorn */}
            {valdKlass !== undefined && valtAmne !== undefined && <KunskapsKort s={s} klassId={valdKlass.id} klassNamn={valdKlass.namn} amneId={valtAmne.id} kapitel={kapitel} idag={nu.datum} anonymt={anonymt} />}
            <section className="mb-kort" aria-label="Senaste test">
              <h2>Senaste test <small className="mb-mut">· {resTyp === 'bada' ? 'läxförhör och exit tickets' : RESULTAT_TYP_NAMN[resTyp].toLowerCase()}</small></h2>
              {(() => {
                const urval = resTyp === 'bada' ? resultat.senaste : resultat.senastePerTyp[resTyp];
                return urval.length === 0
                  ? <p className="mb-mut">Inga {resTyp === 'laxforhor' ? 'läxförhör' : 'exit tickets'} är inlästa här.</p>
                  : <ul className="mb-test">{urval.map((t) => <li key={`${t.kalla}|${t.prov}|${t.datum}`}><span>{TYPNAMN[t.kalla]} {t.prov} · {kortDag(t.datum)}</span><b>{t.snitt} %</b></li>)}</ul>;
              })()}
            </section>
            {/* Del 312 · Reglaget längst ned ovanför menyraden — nära tummen. Styr Senaste test och Trendklusters lista */}
            <div className="mb-resultat-reglage"><Typval varde={resTyp} onByte={setResTyp} /></div>
          </>)}
        </>)}
      </main>

      <nav ref={navRef} className="mb-nav" aria-label="Mobilmeny">
        <button type="button" aria-current={flik === 'oversikt' ? 'page' : undefined} title="Nästa lektion och larminställningarna" onClick={() => setFlik('oversikt')}><Ikon.hus storlek={22} /><span>Översikt</span></button>
        <button type="button" aria-current={flik === 'idag' ? 'page' : undefined} title="Dagens pass" onClick={() => setFlik('idag')}><Ikon.tid storlek={22} /><span>Idag</span></button>
        <SchemaKnapp aktiv={flik === 'schema'} onTryck={() => { setSchemaFokus(null); setFlik('schema'); }} onVecka={(steg) => { setSchemaFokus(steg === 0 ? null : plusDagar(denHarVeckan, 7 * steg)); if (schemaNiva !== 'v1') setSchemaNiva('v1'); setFlik('schema'); }}
          veckonr={{ [-1]: veckonr(-1), 0: veckonr(0), 1: veckonr(1) }}><Ikon.kalender storlek={22} /><span>Schema</span></SchemaKnapp>
        <ResultatKnapp aktiv={flik === 'resultat'} onTryck={() => setFlik('resultat')} amnen={amnen} valt={valtAmne?.id} rubrik={valdKlass?.namn ?? 'Klassen'}
          onAmne={(id) => { if (valdKlass !== undefined) setKlassIdRa(valdKlass.id); setAmneIdRa(id); setHelaAmnet(false); setFlik('resultat'); }}><Ikon.staplar storlek={22} /><span>Resultat</span></ResultatKnapp>
      </nav>

      {blink !== 0 && <div key={blink} className="mb-blink" aria-hidden="true" style={{ animationDuration: `${MOBIL_BLINK.pa + MOBIL_BLINK.av}ms`, animationIterationCount: MOBIL_BLINK.antal }} />}
      {visning !== null && (() => {
        const p = visning.pass;
        // En förhandsvisning räknar tiden från larmets klockslag — så ser det ut när larmet går
        const tid = !visning.forhand && visning.test !== true ? nu.tid : visning.typ === 'start' ? minuterFore(p.start, inst.minStart) : minuterFore(p.slut, inst.minSlut);
        const sammaDag = p.datum === nu.datum ? pass : dagensPass.some((x) => x.nyckel === p.nyckel) ? dagensPass : grannar.dagens;
        // Del 300 · Bläddra till lektionen före eller efter — samma dag, annars närmaste dag med pass
        const { forra, efter } = grannar;
        return (
          <Larmvy key={p.nyckel} pass={p} typ={visning.typ} nu={tid} forhand={visning.forhand} test={visning.test === true} annanDag={p.datum === nu.datum || visning.test === true ? null : kortDag(p.datum)} inst={inst}
            nasta={sammaDag.find((x) => x.start >= p.slut) ?? null} trend={passTrend}
            lektionstid={visning.test === true ? arLektionstid(p, p.datum, tid, inst.minStart) : arLektionstid(p, nu.datum, nu.tid, inst.minStart)}
            harForra={forra !== null} harNasta={efter !== null}
            onByt={(r) => { const ny = r === 1 ? efter : forra; if (ny !== null) setVisning({ pass: ny, typ: 'start', forhand: true, ...(visning.test === true ? { test: true } : {}) }); }}
            onKlar={() => { const vy = visning; setVisning(null); if (vy.test === true) { setFlik('oversikt'); return; } if (flik === 'schema') return; setFlik('idag'); if (p.datum !== nu.datum) setVisadDag(p.datum); }}
            onSlut={visning.typ === 'slut' ? undefined : () => setVisning({ pass: p, typ: 'slut', forhand: true, ...(visning.test === true ? { test: true } : {}) })} />
        );
      })()}
    </div>
  );
}
