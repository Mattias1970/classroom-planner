/**
 * Del 321 · 🟢🔵🔴 Färggrupperna i en klass: Grön, Blå och Röd med varje elevs rullande 2-veckorssnitt (exit tickets)
 * och riktning — på väg upp, kvar i gruppen eller på väg ned — samt det som ska göras: utvärdera temporärt gröna
 * elever (varannan vecka), elever i Röd som inte visar Röd nivå, och elever i Riskzon att prata med om Grön.
 * Allt räknas i kernel (fargniva.ts); vyn läser `s` från sin prop (anonymt läge).
 */
import { useState } from 'react';
import {
  FARG_NAMN, FONSTER_DAGAR, GRON_GRANS, RIKTNING_PIL, ROD_GRANS, ROD_LAGE_TEXT, STARTUPPGIFT_BEDOMNING_NAMN,
  dagarEfter, fargGrupper, flyttaTillGron, forlangGron, gronUtvarderingar, klassTrender2v, noteraGronSamtal, noteraRodSamtal, riskzonGronForslag,
  rodUtvarderingar, tillbakaFranGron,
  type ElevTrend2v, type Farg, type FargGruppElev, type GronStatus, type StartuppgiftBedomning, type Struktur,
} from '@planner/kernel';
import { lasStruktur } from './store.js';

type Kor = (fn: () => Struktur, m: string) => void;
const BAND_FARG: Record<Farg, string> = { gron: '#E8F5E9', bla: '#E3F2FD', rod: '#FFEBEE' };
const LINJE_FARG: Record<Farg, string> = { gron: '#2E7D32', bla: '#1565C0', rod: '#C62828' };
const kort = (d: string) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`;

/** Liten kurva: banden, det rullande snittet och den senaste punkten. */
export function Sparkline({ t, bredd = 96, hojd = 26 }: { t: ElevTrend2v; bredd?: number; hojd?: number }) {
  const y = (p: number) => hojd - (p / 100) * hojd;
  const r = t.rullande.slice(-10);
  const x = (i: number) => (r.length <= 1 ? bredd / 2 : (i / (r.length - 1)) * (bredd - 4) + 2);
  return (
    <svg width={bredd} height={hojd} className="fg-spark" role="img" aria-label={`Rullande snitt: ${r.map((p) => `${kort(p.datum)} ${p.snitt} %`).join(', ') || 'inga exit tickets'}`}>
      <rect x={0} y={0} width={bredd} height={y(ROD_GRANS)} fill={BAND_FARG.rod} />
      <rect x={0} y={y(ROD_GRANS)} width={bredd} height={y(GRON_GRANS) - y(ROD_GRANS)} fill={BAND_FARG.bla} />
      <rect x={0} y={y(GRON_GRANS)} width={bredd} height={hojd - y(GRON_GRANS)} fill={BAND_FARG.gron} />
      {r.length > 1 && <polyline fill="none" stroke="#263238" strokeWidth={1.6} points={r.map((p, i) => `${x(i)},${y(p.snitt)}`).join(' ')} />}
      {r.length > 0 && <circle cx={x(r.length - 1)} cy={y(r[r.length - 1].snitt)} r={2.6} fill="#263238" />}
    </svg>
  );
}

/** Den stora grafen: banden Grön/Blå/Röd, exit tickets (prickar), diagnoser (romber) och det rullande 2-veckorssnittet. */
export function TrendGraf({ t, idag }: { t: ElevTrend2v; idag: string }) {
  const B = 680; const H = 240; const V = 38; const O = 14; const N = 26;
  const alla = [...t.punkter.map((p) => p.datum), ...t.rullande.map((p) => p.datum)];
  const start = alla.length > 0 ? [...alla].sort()[0] : dagarEfter(idag, -28);
  const slut = idag;
  const dagar = Math.max(1, (Date.parse(slut) - Date.parse(start)) / 86400000);
  const x = (d: string) => V + ((Date.parse(d) - Date.parse(start)) / 86400000 / dagar) * (B - V - 10);
  const y = (p: number) => O + (1 - p / 100) * (H - O - N);
  const temp = t.farg.temp;
  return (
    <svg viewBox={`0 0 ${B} ${H}`} className="fg-graf" role="img" aria-label={`${t.namn}: rullande 2-veckorssnitt ${t.nu ?? '—'} %, ${t.text}`}>
      <rect x={V} y={y(100)} width={B - V - 10} height={y(ROD_GRANS) - y(100)} fill={BAND_FARG.rod} />
      <rect x={V} y={y(ROD_GRANS)} width={B - V - 10} height={y(GRON_GRANS) - y(ROD_GRANS)} fill={BAND_FARG.bla} />
      <rect x={V} y={y(GRON_GRANS)} width={B - V - 10} height={y(0) - y(GRON_GRANS)} fill={BAND_FARG.gron} />
      {temp !== null && temp.fran >= start && <rect x={x(temp.fran)} y={y(100)} width={Math.max(2, x(slut) - x(temp.fran))} height={y(0) - y(100)} fill="#2E7D32" opacity={0.07} />}
      {[0, 50, GRON_GRANS, ROD_GRANS, 100].map((v) => <g key={v}><line x1={V} x2={B - 10} y1={y(v)} y2={y(v)} stroke={v === GRON_GRANS || v === ROD_GRANS ? '#607D8B' : '#CFD8DC'} strokeDasharray={v === GRON_GRANS || v === ROD_GRANS ? '4 3' : undefined} /><text x={V - 4} y={y(v) + 4} textAnchor="end" fontSize={10} fill="#546E7A">{v} %</text></g>)}
      <text x={B - 12} y={y(95) + 3} textAnchor="end" fontSize={10} fill={LINJE_FARG.rod}>Röd</text>
      <text x={B - 12} y={y(80) + 3} textAnchor="end" fontSize={10} fill={LINJE_FARG.bla}>Blå</text>
      <text x={B - 12} y={y(35) + 3} textAnchor="end" fontSize={10} fill={LINJE_FARG.gron}>Grön</text>
      {t.punkter.map((p, i) => p.typ === 'exit'
        ? <circle key={i} cx={x(p.datum)} cy={y(p.procent)} r={3} fill="#90A4AE"><title>{`${kort(p.datum)} ${p.prov}: ${p.procent} %`}</title></circle>
        : <rect key={i} x={x(p.datum) - 4} y={y(p.procent) - 4} width={8} height={8} transform={`rotate(45 ${x(p.datum)} ${y(p.procent)})`} fill="#6A1B9A"><title>{`${kort(p.datum)} ${p.prov} (diagnos): ${p.procent} %`}</title></rect>)}
      {t.rullande.length > 1 && <polyline fill="none" stroke="#263238" strokeWidth={2.4} points={t.rullande.map((p) => `${x(p.datum)},${y(p.snitt)}`).join(' ')} />}
      {t.rullande.map((p) => <circle key={p.datum} cx={x(p.datum)} cy={y(p.snitt)} r={2.4} fill="#263238"><title>{`Rullande snitt ${kort(p.datum)}: ${p.snitt} % (${p.antal} exit tickets de senaste ${FONSTER_DAGAR} dagarna)`}</title></circle>)}
      <text x={V} y={H - 8} fontSize={10} fill="#546E7A">{kort(start)}</text>
      <text x={B - 10} y={H - 8} textAnchor="end" fontSize={10} fill="#546E7A">{kort(slut)}</text>
    </svg>
  );
}

function Riktning({ t }: { t: ElevTrend2v }) {
  return <span className={`fg-riktning ${t.riktning}`} title={`${t.text}${t.nu !== null ? ` — snitt ${t.nu} % på exit tickets de senaste två veckorna` : ''}${t.andring !== null ? ` (${t.andring >= 0 ? '+' : ''}${t.andring} mot en vecka tidigare)` : ''}`}>{RIKTNING_PIL[t.riktning]}</span>;
}

function ElevChip({ x, t, vald, onValj }: { x: FargGruppElev; t: ElevTrend2v | undefined; vald: boolean; onValj: () => void }) {
  const etikett = x.tempGron ? 'Temp Grön' : x.farg.farg === 'gron' ? x.farg.etikett : null;
  return (
    <li className={`fg-chip${vald ? ' vald' : ''}${x.tempGron ? ' temp' : ''}`}>
      <button type="button" className="fg-chip-knapp" aria-pressed={vald} title={`Visa ${x.elev.namn}s rullande 2-veckorssnitt i grafen${t !== undefined ? ` — ${t.text}` : ''}`} onClick={onValj}>
        <span className="fg-namn">{x.elev.namn}</span>
        {etikett !== null && <span className={`fg-marke ${x.tempGron ? 'temp' : 'gron'}`} title={x.tempGron ? `Temporärt Grön sedan ${x.farg.temp?.fran ?? '—'} — står kvar här i sin grundfärg` : `Temporärt Grön — grundfärg ${FARG_NAMN[x.farg.grund]}`}>{etikett}</span>}
        {t !== undefined && <Sparkline t={t} />}
        {t !== undefined && <span className="fg-nu">{t.nu !== null ? `${t.nu} %` : '—'}</span>}
        {t !== undefined && <Riktning t={t} />}
      </button>
    </li>
  );
}

function GronUtvardering({ g, kor, idag }: { g: GronStatus; kor: Kor; idag: string }) {
  const [start, setStart] = useState<StartuppgiftBedomning | ''>('');
  const [pratat, setPratat] = useState(false);
  const utv = () => ({ datum: idag, exitSnitt: g.snitt2v, antalExit: g.antal2v, pratat, ...(start !== '' ? { startuppgifter: start } : {}) });
  const forslag = g.forslag === 'tillbaka' ? `Förslag: tillbaka till ${FARG_NAMN[g.grund]} — snitt ${g.snitt2v} % på exit tickets de senaste två veckorna (minst ${GRON_GRANS} %).`
    : g.forslag === 'stanna' ? `Förslag: två veckor till i Grön — snitt ${g.snitt2v} % de senaste två veckorna (under ${GRON_GRANS} %).`
      : 'Inga exit tickets de senaste två veckorna — bedöm utifrån startuppgifterna och samtalet.';
  return (
    <li className="fg-utv" aria-label={`Utvärdering av ${g.namn}`}>
      <div className="rad" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <b>🟢 {g.namn}</b> <span className="fg-marke gron">Grön ({FARG_NAMN[g.grund]})</span>
        <span className="small muted">{g.fran !== null ? `temporärt Grön sedan ${kort(g.fran)}` : 'temporärt Grön (startdag saknas)'} · utvärdering {g.dags ? <b>dags</b> : kort(g.nasta)}</span>
      </div>
      <p className="small" style={{ margin: '4px 0' }}>
        Exit tickets sedan flytten: {g.exitSedan.length === 0 ? 'inga' : g.exitSedan.map((p) => `${kort(p.datum)} ${p.procent} %`).join(' · ')}
      </p>
      <p className={`small fg-forslag ${g.forslag}`} style={{ margin: '4px 0' }}>{forslag}</p>
      <div className="rad" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <span className="small">Startuppgifterna:</span>
        {(['bra', 'delvis', 'inte'] as const).map((b) => (
          <label key={b} className="small" title="Hur de gröna startuppgifterna har gått under perioden"><input type="radio" name={`su-${g.elevId}`} checked={start === b} onChange={() => setStart(b)} /> {STARTUPPGIFT_BEDOMNING_NAMN[b]}</label>
        ))}
        <label className="small" title="Bocka i när du har pratat med eleven om hur det går"><input type="checkbox" checked={pratat} onChange={(e) => setPratat(e.target.checked)} /> Pratat med eleven</label>
        <span className="spacer" />
        <button className={`btn sm ${g.forslag === 'tillbaka' ? '' : 'sec'}`} title={`${g.namn} går tillbaka till ${FARG_NAMN[g.grund]} och tas ur de gröna grupperna. Ångra med ↩ eller Ctrl+Z`}
          onClick={() => kor(() => tillbakaFranGron(lasStruktur(), g.elevId, utv()), `${g.namn} är tillbaka i ${FARG_NAMN[g.grund]}.`)}>Tillbaka till {FARG_NAMN[g.grund]}</button>
        <button className={`btn sm ${g.forslag === 'stanna' ? '' : 'sec'}`} title={`${g.namn} stannar i Grön — nästa utvärdering om två veckor. Ångra med ↩ eller Ctrl+Z`}
          onClick={() => kor(() => forlangGron(lasStruktur(), g.elevId, utv()), `${g.namn} stannar i Grön två veckor till — nästa utvärdering ${kort(dagarEfter(idag, FONSTER_DAGAR))}.`)}>Två veckor till</button>
      </div>
    </li>
  );
}

export function FargGrupper({ s, klassId, amneId, idag, kor }: { s: Struktur; klassId: string; amneId?: string; idag: string; kor: Kor }) {
  const [valdElev, setValdElev] = useState<string | null>(null);
  const [visaAllaGrona, setVisaAllaGrona] = useState(false);
  const klass = s.klasser.find((k) => k.id === klassId);
  const amne = s.amnen.find((a) => a.id === amneId);
  const fg = fargGrupper(s, klassId);
  const trender = new Map(klassTrender2v(s, klassId, idag, amneId).map((t) => [t.elevId, t]));
  const grona = gronUtvarderingar(s, idag, klassId, amneId);
  const dags = grona.filter((g) => g.dags);
  const roda = rodUtvarderingar(s, idag, klassId, amneId).filter((r) => r.lage === 'prata' || r.lage === 'utvardera');
  const forslag = riskzonGronForslag(s, idag, klassId);
  const vald = valdElev === null ? undefined : trender.get(valdElev);
  const kolumner: Array<{ farg: Farg; lista: FargGruppElev[] }> = [{ farg: 'gron', lista: fg.gron }, { farg: 'bla', lista: fg.bla }, { farg: 'rod', lista: fg.rod }];
  const attGora = dags.length + roda.length + forslag.length;
  return (
    <section className="fg" aria-label={`Färggrupper i ${klass?.namn ?? ''}`}>
      <h3 style={{ margin: '0 0 4px' }}>🟢🔵🔴 Färggrupper i {klass?.namn ?? ''}{amne !== undefined ? <small className="muted"> · resultat i {amne.namn}</small> : null}</h3>
      <p className="small muted" style={{ marginTop: 0 }}>
        Alla elever är Blå om inget annat gäller. Att flyttas till Grön är temporärt och utvärderas varannan vecka. Kurvan är det rullande snittet på exit tickets de senaste två veckorna
        mot banden Grön (under {GRON_GRANS} %), Blå ({GRON_GRANS}–{ROD_GRANS} %) och Röd (över {ROD_GRANS} %): ↑ på väg upp, → kvar i gruppen, ↓ på väg ned.
      </p>

      <div className={`fg-attgora${attGora === 0 ? ' lugn' : ''}`} aria-label="Att göra i grupperna">
        <b>{attGora === 0 ? '✓ Inget att utvärdera just nu' : `📋 Att göra (${attGora})`}</b>
        {dags.length > 0 && <ul className="fg-lista">{dags.map((g) => <GronUtvardering key={g.elevId} g={g} kor={kor} idag={idag} />)}</ul>}
        {roda.length > 0 && (
          <ul className="fg-lista" aria-label="Röd nivå">
            {roda.map((r) => (
              <li key={`${r.elevId}|${r.amneId}`} className={`fg-rod ${r.lage}`}>
                <b>🔴 {r.namn}</b> <span className="small">{r.amnesNamn}: {ROD_LAGE_TEXT[r.lage]}{r.sedan !== null ? ` (sedan ${kort(r.sedan)})` : ''} · exit tickets {r.exitSnitt ?? '—'} % ({r.antalExit}){r.antalDiagnos > 0 ? ` · diagnoser ${r.diagnosSnitt} %` : ''} — Röd nivå är över {ROD_GRANS} %.</span>{' '}
                {r.lage === 'prata' && <button className="btn sec sm" title="Bocka av samtalet — larmet vilar i två veckor och kommer tillbaka om eleven fortfarande inte visar Röd nivå" onClick={() => kor(() => noteraRodSamtal(lasStruktur(), r.elevId, r.amneId, idag), `Samtalet med ${r.namn} är noterat.`)}>✓ Pratat med eleven</button>}
              </li>
            ))}
          </ul>
        )}
        {forslag.length > 0 && (
          <ul className="fg-lista" aria-label="Riskzon">
            {forslag.map((f) => (
              <li key={f.elevId} className="fg-risk">
                <b>⚠ {f.namn}</b> <span className="small">i Riskzon i {f.amnen.map((a) => `${a.amnesNamn} sedan ${kort(a.sedan)}`).join(', ')}. Prata med eleven om hen vill flyttas till Grön grupp och arbeta med gröna startuppgifter.</span>{' '}
                <button className="btn sm" title={`${f.namn} flyttas till klassens gröna grupp — temporärt, med utvärdering om två veckor. Ångra med ↩ eller Ctrl+Z`}
                  onClick={() => { const r = flyttaTillGron(lasStruktur(), { elevId: f.elevId, idag }); kor(() => r.s, `${f.namn} är temporärt Grön${r.skapad ? ' (gruppen Grön skapades)' : ''} — utvärdering ${kort(dagarEfter(idag, FONSTER_DAGAR))}.`); }}>🟢 Flytta till Grön</button>{' '}
                <button className="btn sec sm" title="Eleven stannar i sin grupp efter samtalet — förslaget kommer tillbaka om två veckor om eleven fortfarande är i Riskzon" onClick={() => kor(() => noteraGronSamtal(lasStruktur(), f.elevId, idag), `${f.namn} stannar — förslaget vilar i två veckor.`)}>Stannar</button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="fg-kolumner">
        {kolumner.map(({ farg, lista }) => (
          <div key={farg} className={`fg-kolumn ${farg}`} aria-label={`${FARG_NAMN[farg]} grupp`}>
            <h4>{FARG_NAMN[farg]} <small className="muted">({lista.filter((x) => !x.tempGron).length}{lista.some((x) => x.tempGron) ? ` + ${lista.filter((x) => x.tempGron).length} temp Grön` : ''})</small></h4>
            {lista.length === 0 ? <p className="small muted">Inga elever.</p> : (
              <ul className="fg-chips">{lista.map((x) => <ElevChip key={`${x.elev.id}${x.tempGron ? 't' : ''}`} x={x} t={trender.get(x.elev.id)} vald={valdElev === x.elev.id} onValj={() => setValdElev(valdElev === x.elev.id ? null : x.elev.id)} />)}</ul>
            )}
          </div>
        ))}
      </div>

      {vald !== undefined && (
        <div className="fg-detalj" aria-label={`Graf för ${vald.namn}`}>
          <div className="rad" style={{ gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
            <b>{vald.namn}</b> <span className="small">{vald.farg.etikett}{vald.farg.temp !== null ? ` · temporärt Grön sedan ${kort(vald.farg.temp.fran)}, utvärdering ${kort(vald.farg.temp.nasta)}` : ''}</span>
            <span className={`fg-text ${vald.riktning}`}>{RIKTNING_PIL[vald.riktning]} {vald.text}{vald.nu !== null ? ` — ${vald.nu} % de senaste två veckorna` : ''}{vald.andring !== null ? ` (${vald.andring >= 0 ? '+' : ''}${vald.andring} mot en vecka tidigare)` : ''}</span>
            <span className="spacer" />
            <button className="icon-btn" aria-label="Stäng grafen" title="Stäng grafen" onClick={() => setValdElev(null)}>✕</button>
          </div>
          <TrendGraf t={vald} idag={idag} />
          <p className="small muted" style={{ margin: 0 }}>● exit ticket · ◆ diagnos · svart linje = rullande snitt de senaste {FONSTER_DAGAR} dagarna{vald.farg.temp !== null ? ' · grönt skimmer = tiden som temporärt Grön' : ''}.</p>
        </div>
      )}

      {grona.length > dags.length && (
        <details className="small" open={visaAllaGrona} onToggle={(e) => setVisaAllaGrona((e.target as HTMLDetailsElement).open)}>
          <summary>Temporärt gröna som utvärderas senare ({grona.length - dags.length})</summary>
          <ul className="fg-lista">{grona.filter((g) => !g.dags).map((g) => <li key={g.elevId}>{g.namn} · sedan {g.fran !== null ? kort(g.fran) : '—'} · utvärdering {kort(g.nasta)} · snitt {g.snitt2v ?? '—'} % ({g.antal2v} exit tickets)</li>)}</ul>
        </details>
      )}
    </section>
  );
}

export interface GruppAttGora { gron: number; rod: number; risk: number }

/** Antalet saker att göra i grupperna (alla klasser) — till bandet överst i appen. */
export function gruppAttGora(s: Struktur, idag: string): GruppAttGora {
  return {
    gron: gronUtvarderingar(s, idag).filter((g) => g.dags).length,
    rod: rodUtvarderingar(s, idag).filter((r) => r.lage === 'prata').length,
    risk: riskzonGronForslag(s, idag).length,
  };
}

/** Bandet överst i appen: utvärderingar som är dags och samtal att hålla. */
export function GruppLarmBand({ antal, onOppna }: { antal: GruppAttGora; onOppna: () => void }) {
  if (antal.gron + antal.rod + antal.risk === 0) return null;
  const delar = [
    antal.gron > 0 ? `${antal.gron} temporärt ${antal.gron === 1 ? 'grön att utvärdera' : 'gröna att utvärdera'}` : '',
    antal.rod > 0 ? `${antal.rod} i Röd att prata med` : '',
    antal.risk > 0 ? `${antal.risk} i Riskzon att prata med om Grön` : '',
  ].filter((x) => x !== '');
  return (
    <div className="fg-band" role="status" aria-label="Utvärderingar i grupperna">
      <b>🟢🔵🔴 Grupperna:</b> {delar.join(' · ')}{' '}
      <button className="btn sec sm" title="Öppna Elevgrupper — där finns utvärderingarna, samtalen och graferna" onClick={onOppna}>Öppna Elevgrupper</button>
    </div>
  );
}
