/**
 * Del 308 · Kunskapskedjan i SuperTeach: samma resultat i tre linser — Elev, Klass och Undervisning.
 *
 * Klass: meningen om klassen, kedjan (på lektionen → efter läxan → sitter kvar) med andra klassen som grå jämförelse,
 * elevkartan (exit tickets mot läxförhör, med förhörsgränserna), Trendklusters grupper, begrepp att repetera,
 * förväxlade begrepp och läxförhör per veckodag.
 * Elev: elevens kedja mot klassen, etiketterna, utvecklingen mot klassen, högst två fokus framåt och begreppskartan.
 * Undervisning: inför nästa lektion och alla lektioner med nivå (Mycket bra / Utmärkt) och jämfört med vanligt.
 *
 * Läser bara — beskriver resultaten, drar inga slutsatser om varför. Namnen kommer ur `s`, så anonymt läge gäller.
 */
import React, { useMemo, useState } from 'react';
import {
  JAMFORT_NAMN, KEDJA_GRANS, KLUSTER_NAMN, LEKTIONSNIVA_NAMN, kedjaDatum, kedjaInsikt, kunskapskedja,
  type BegreppStatus, type DashboardFilter, type Kluster, type Kunskapskedja, type KunskapsElev, type LektionsBedomning, type Struktur,
} from '@planner/kernel';
import { Kedja, KEDJA_FARG } from './Kunskapsring.js';
import { lasInstallning, sparaInstallning } from './store.js';
import './kunskap.css';

export type KunskapsLins = 'elev' | 'klass' | 'undervisning';
const LINSER: Array<{ id: KunskapsLins; namn: string; fraga: string }> = [
  { id: 'elev', namn: 'Elev', fraga: 'Hur går det för eleven?' },
  { id: 'klass', namn: 'Klass', fraga: 'Hur går det för klassen?' },
  { id: 'undervisning', namn: 'Undervisning', fraga: 'Hur gick lektionerna?' },
];
export const KLUSTER_FARG: Record<Kluster, string> = { utmarkt: '#00737D', stigande: '#2E7D32', stabil: '#1F4FB5', ojamn: '#A4551A', riskzon: '#B42318' };
export const KLUSTER_TEXT: Record<Kluster, string> = {
  utmarkt: 'Minst tre av de fem senaste exit tickets och fyra av de fem senaste läxförhören på 100 %.',
  stigande: 'Resultaten stiger.',
  stabil: 'Följer sin nivå utan stora svängningar.',
  ojamn: 'Stora skillnader från förhör till förhör.',
  riskzon: 'Snittet ligger under lägsta förhörsgränsen.',
};
const KLUSTER_ORDNING: Kluster[] = ['utmarkt', 'stigande', 'stabil', 'ojamn', 'riskzon'];
const DAGNAMN = ['', 'Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lördag', 'Söndag'];
export const STATUS_TEXT: Record<BegreppStatus, string> = { r: 'Rätt i senaste försöket', f: 'Fel i senaste försöket', t: 'Fel igen efter att ha varit rätt', o: 'Inte testat' };
const STATUS_FARG: Record<BegreppStatus, string> = { r: '#2D8A57', t: '#E3B04B', f: '#C4463A', o: '#D3D9E1' };
const pct = (x: number | null | undefined) => (x === null || x === undefined ? '–' : `${Math.round(x)} %`);
const pe = (x: number | null | undefined) => { if (x === null || x === undefined) return '–'; const v = Math.round(x); return `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v)}`; };
/** Procenttecknet hålls ihop med talet (inget radbyte mellan 71 och %). */
export const nb = (t: string) => t.replace(/(\d) %/g, '$1\u00a0%');
const nivaLf = (p: number) => (p < 90 ? 'under godkänd nivå' : p < 94 ? 'Bra' : p < 97 ? 'Mycket bra' : 'Utmärkt');

/** Initialer: förnamnets och efternamnets första bokstav ('Elev 07' → '07'). */
export function kortNamn(namn: string): string {
  const m = /^Elev (\S+)$/.exec(namn.trim());
  if (m !== null) return m[1]!;
  const d = namn.trim().split(/\s+/);
  return ((d[0]?.[0] ?? '') + (d.length > 1 ? d[d.length - 1]![0] : (d[0]?.[1] ?? ''))).toUpperCase();
}

function Bubbla({ e, onElev, cur = false }: { e: KunskapsElev; onElev?: (id: string) => void; cur?: boolean }) {
  const f = e.kluster === null || e.litetUnderlag ? null : KLUSTER_FARG[e.kluster];
  return (
    <button type="button" className={`kk-bubbla${f === null ? ' ihalig' : ''}`} style={f !== null ? { background: f } : undefined}
      title={`${e.elev.namn}${e.kluster !== null ? ` · ${KLUSTER_NAMN[e.kluster]}` : ''} — öppna eleven`} aria-label={`${e.elev.namn}, öppna eleven`}
      aria-current={cur ? 'true' : undefined} onClick={() => onElev?.(e.elev.id)}>{kortNamn(e.elev.namn)}</button>
  );
}

// ── Elevkartan ─────────────────────────────────────────────────────────────

/** Exit tickets vågrätt, läxförhör lodrätt. Skalan är tätare under 70 % (exit) och under 90 % (läxförhör) där få elever ligger. */
function Elevkarta({ elever, onElev }: { elever: KunskapsElev[]; onElev: (id: string) => void }) {
  const W = 420; const H = 360; const m = { l: 32, r: 8, t: 22, b: 44 }; const R = 12;
  const sx = (v: number) => { const x = Math.max(0, Math.min(100, v)); return m.l + (x < 70 ? (x / 70) * 0.45 : 0.45 + ((x - 70) / 30) * 0.55) * (W - m.l - m.r); };
  const sy = (v: number) => { const y = Math.max(30, Math.min(100, v)); const f = y < 70 ? ((y - 30) / 40) * 0.3 : y < 90 ? 0.3 + ((y - 70) / 20) * 0.32 : 0.62 + ((y - 90) / 10) * 0.38; return H - m.b - f * (H - m.t - m.b); };
  const punkter = useMemo(() => {
    const p = elever.filter((e) => e.exit.snitt !== null && e.laxforhor.snitt !== null).map((e) => ({ e, x0: sx(e.exit.snitt!), y0: sy(e.laxforhor.snitt!), x: sx(e.exit.snitt!), y: sy(e.laxforhor.snitt!) }));
    // Prickarna knuffas isär så att initialerna går att läsa — de dras hela tiden tillbaka mot sin plats
    for (let varv = 0; varv < 160; varv++) {
      for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
        const a = p[i]!; const b = p[j]!; const dx = b.x - a.x; const dy = b.y - a.y; const d = Math.hypot(dx, dy) || 0.01;
        if (d < 2 * R + 1) { const k = (2 * R + 1 - d) / 2; a.x -= (dx / d) * k; a.y -= (dy / d) * k; b.x += (dx / d) * k; b.y += (dy / d) * k; }
      }
      for (const q of p) { q.x += (q.x0 - q.x) * 0.04; q.y += (q.y0 - q.y) * 0.04; q.x = Math.max(m.l + R, Math.min(W - m.r - R, q.x)); q.y = Math.max(m.t + R, Math.min(H - m.b - R, q.y)); }
    }
    return p;
  }, [elever]); // eslint-disable-line react-hooks/exhaustive-deps
  const x70 = sx(KEDJA_GRANS.lektion); const y90 = sy(KEDJA_GRANS.laxa);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Elevkartan: exit tickets mot läxförhör">
      <rect x={x70} y={m.t} width={W - m.r - x70} height={y90 - m.t} fill="#EAF5EE" />
      <rect x={m.l} y={m.t} width={x70 - m.l} height={y90 - m.t} fill="#EFEEFC" />
      <rect x={x70} y={y90} width={W - m.r - x70} height={H - m.b - y90} fill="#FDF4E3" />
      <rect x={m.l} y={y90} width={x70 - m.l} height={H - m.b - y90} fill="#FCEDEB" />
      <text x={W - m.r} y={m.t - 8} textAnchor="end" fontSize="11" fill="#5C687B">Klarar lektion och läxa</text>
      <text x={m.l} y={m.t - 8} fontSize="11" fill="#5C687B">Lyfter sig med läxan</text>
      <text x={W - m.r} y={H - m.b + 14} textAnchor="end" fontSize="11" fill="#5C687B">Tappar till läxförhöret</text>
      <text x={m.l} y={H - m.b + 14} fontSize="11" fill="#5C687B">Behöver stöd i båda</text>
      <line x1={x70} y1={m.t} x2={x70} y2={H - m.b} stroke="#2D8A57" strokeWidth="1.5" strokeDasharray="4 3" />
      <line x1={m.l} y1={y90} x2={W - m.r} y2={y90} stroke="#2D8A57" strokeWidth="1.5" strokeDasharray="4 3" />
      {[0, 70, 100].map((v) => <text key={v} x={sx(v)} y={H - m.b + 28} textAnchor={v === 0 ? 'start' : v === 100 ? 'end' : 'middle'} fontSize="11" fill="#5C687B">{v}</text>)}
      {[30, 70, 90, 100].map((v) => <text key={v} x={m.l - 5} y={sy(v) + 4} textAnchor="end" fontSize="11" fill="#5C687B">{v}</text>)}
      <text x={(W + m.l) / 2} y={H - 3} textAnchor="middle" fontSize="11" fill="#5C687B">Exit tickets, snitt (%) — lodrätt: läxförhör, snitt (%)</text>
      {punkter.map(({ e, x, y }) => {
        const f = e.kluster === null || e.litetUnderlag ? null : KLUSTER_FARG[e.kluster];
        const text = `${e.elev.namn}: exit tickets ${pct(e.exit.snitt)}, läxförhör ${pct(e.laxforhor.snitt)}`;
        return (
          <g key={e.elev.id} className="kk-ptk" tabIndex={0} role="button" aria-label={`${text} — öppna eleven`}
            onClick={() => onElev(e.elev.id)} onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onElev(e.elev.id); } }}>
            <title>{text}</title>
            <circle cx={x} cy={y} r={R} fill={f ?? '#fff'} stroke={f === null ? '#8A95A6' : undefined} strokeDasharray={f === null ? '3 2' : undefined} strokeWidth={f === null ? 1.5 : undefined} />
            <text x={x} y={y + 3.4} textAnchor="middle" style={f === null ? { fill: '#5C687B' } : undefined}>{kortNamn(e.elev.namn)}</text>
          </g>
        );
      })}
    </svg>
  );
}

function KlusterForklaring() {
  return (
    <div className="kk-forklaring">
      {KLUSTER_ORDNING.map((k) => <span key={k}><i className="kk-prick" style={{ background: KLUSTER_FARG[k] }} />{KLUSTER_NAMN[k]}</span>)}
      <span><i className="kk-prick kk-prick-ihalig" style={{ borderStyle: 'dashed' }} />Litet underlag</span>
    </div>
  );
}

// ── Klass ──────────────────────────────────────────────────────────────────

function KlassLins({ k, klassNamn, onElev }: { k: Kunskapskedja; klassNamn: string; onElev: (id: string) => void }) {
  const insikt = kedjaInsikt(k, klassNamn);
  const a = k.andraKlassen;
  const jamf: [number | null, number | null, number | null] | null = a === null ? null : [a.kedja.lektion, a.kedja.laxa, a.kedja.minne];
  const dagMax = Math.max(...k.veckodagar.map((d) => d.snitt)); const dagMin = Math.min(...k.veckodagar.map((d) => d.snitt));
  return (
    <>
      <section className="kk-hjalte">
        <div>
          <div className="kk-klassnamn">{klassNamn}</div>
          <p className="kk-insikt">{insikt?.rubrik ?? 'Kedjan behöver en exit ticket och läxförhöret efter den.'}</p>
          {insikt !== null && <p className="kk-stod">{nb(insikt.stod)}</p>}
        </div>
        <Kedja varden={[k.klass.lektion, k.klass.laxa, k.klass.minne]} jamforelse={jamf} typ="klass" namn={`Klass ${klassNamn}`} jamforelseNamn={a?.klassNamn} />
      </section>
      <div className="kk-rad">
        <section className="kk-ruta kk-karta">
          <h3>Elevkartan</h3>
          <p className="kk-mut">Vågrätt exit tickets (lektionen), lodrätt läxförhör (efter läxan). Linjerna är förhörsgränserna 70 och 90 %. Klicka på en elev.</p>
          <Elevkarta elever={k.elever} onElev={onElev} />
          <KlusterForklaring />
        </section>
        <section className="kk-ruta">
          <h3>Grupper</h3>
          <p className="kk-mut">Trendklusters grupper för samma urval.</p>
          {KLUSTER_ORDNING.map((kl) => {
            const el = k.elever.filter((e) => e.kluster === kl);
            if (el.length === 0) return null;
            return (
              <div key={kl} className="kk-grupp">
                <div className="kk-grupp-topp"><i className="kk-prick" style={{ background: KLUSTER_FARG[kl] }} /><b>{KLUSTER_NAMN[kl]}</b><span>{el.length} {el.length === 1 ? 'elev' : 'elever'}</span></div>
                <div className="kk-mut">{KLUSTER_TEXT[kl]}</div>
                <div className="kk-bubblor">{el.map((e) => <Bubbla key={e.elev.id} e={e} onElev={onElev} />)}</div>
              </div>
            );
          })}
          {k.elever.some((e) => e.kluster === null) && (
            <div className="kk-grupp"><div className="kk-grupp-topp"><b>Inga resultat i urvalet</b><span>{k.elever.filter((e) => e.kluster === null).length} elever</span></div>
              <div className="kk-bubblor">{k.elever.filter((e) => e.kluster === null).map((e) => <Bubbla key={e.elev.id} e={e} onElev={onElev} />)}</div></div>
          )}
        </section>
      </div>
      <div className="kk-rad">
        <section className="kk-ruta">
          <h3>Begrepp att repetera</h3>
          <p className="kk-mut">Lägst andel rätt i det senaste läxförhöret där begreppet fanns.</p>
          {k.svarast.length === 0 ? <p className="kk-mut">Inga begrepp under 100 % med minst fem svar.</p> : (
            <div className="kk-staplar">{k.svarast.map((b) => (
              <div key={b.text} className="kk-stapel"><span>{b.text} <small className="kk-mut">{b.antal} svar</small></span><span className="v">{pct(b.procent)}</span>
                <div className="spar"><span style={{ width: `${b.procent}%`, background: b.procent < 70 ? '#C4463A' : '#B87A12' }} /></div></div>
            ))}</div>
          )}
          <h4>Förväxlas</h4>
          <p className="kk-mut">Vanligaste felsvaret – rätt svar först.</p>
          {k.forvaxlas.length === 0 ? <p className="kk-mut">Inga felsvar som återkommer minst tre gånger.</p>
            : k.forvaxlas.map((x) => <div key={`${x.ratt}|${x.valt}`} className="kk-par"><span className="kk-ord">{x.ratt}</span><span className="kk-mut">{x.varandra === true ? 'och' : 'förväxlas med'}</span><span className="kk-ord">{x.valt}</span>{x.varandra === true && <span className="kk-mut">förväxlas med varandra</span>}<span className="ggr">{x.antal} gånger</span></div>)}
        </section>
        <section className="kk-ruta">
          <h3>Dag och tid</h3>
          <p className="kk-mut">Läxförhör per veckodag, klassens snitt.</p>
          {k.veckodagar.length === 0 ? <p className="kk-mut">Inga läxförhör i urvalet.</p> : (<>
            <div className="kk-staplar" style={{ marginTop: 8 }}>{k.veckodagar.map((d) => (
              <div key={d.dag} className="kk-stapel"><span>{DAGNAMN[d.dag]} <small className="kk-mut">{d.antal} läxförhör</small></span><span className="v">{pct(d.snitt)}</span>
                <div className="spar"><span style={{ width: `${d.snitt}%`, background: '#1F4FB5' }} /></div></div>
            ))}</div>
            <p style={{ marginTop: 10 }}>{k.veckodagar.length < 2 ? 'Bara en veckodag i urvalet.'
              : dagMax - dagMin >= 4 ? `Lägst på ${DAGNAMN[k.veckodagar.find((d) => d.snitt === dagMin)!.dag]!.toLowerCase()}ar (${pct(dagMin)} mot ${pct(dagMax)}). Med ${Math.min(...k.veckodagar.map((d) => d.antal))}–${Math.max(...k.veckodagar.map((d) => d.antal))} läxförhör per dag är det en svag tendens — förhören är olika svåra.`
                : 'Ingen skillnad mellan dagarna som går att skilja från slumpen.'}</p>
          </>)}
          <h4>Underlag</h4>
          <p className="kk-mut">{k.lektioner.length} exit tickets och {k.klass.antalPar} jämförelser exit ticket → läxförhör. Ett saknat förhör betyder inte frånvaro.</p>
        </section>
      </div>
    </>
  );
}

// ── Elev ───────────────────────────────────────────────────────────────────

function Utveckling({ e }: { e: KunskapsElev }) {
  const W = 420; const H = 160; const m = { l: 30, r: 8, t: 12, b: 22 };
  if (e.serie.length === 0) return <p className="kk-mut">Inga förhör i urvalet.</p>;
  const tider = e.serie.map((p) => Date.parse(p.datum));
  const t0 = Math.min(...tider); const t1 = Math.max(...tider, t0 + 86_400_000);
  const rel = e.serie.map((p) => p.rel);
  const lo = Math.min(-40, Math.floor(Math.min(...rel) / 10) * 10); const hi = Math.max(30, Math.ceil(Math.max(...rel) / 10) * 10);
  const sx = (d: string) => m.l + ((Date.parse(d) - t0) / (t1 - t0)) * (W - m.l - m.r);
  const sy = (v: number) => m.t + ((hi - Math.max(lo, Math.min(hi, v))) / (hi - lo)) * (H - m.t - m.b);
  const lf = e.serie.filter((p) => p.kalla === 'socrative-laxforhor');
  const et = e.serie.filter((p) => p.kalla === 'socrative-exit');
  const steg: number[] = [];
  for (let v = Math.ceil(lo / 20) * 20; v <= hi; v += 20) steg.push(v);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Utveckling jämfört med klassens snitt">
      <rect x={m.l} y={sy(hi)} width={W - m.l - m.r} height={sy(0) - sy(hi)} fill="#F3F8F5" />
      <line x1={m.l} x2={W - m.r} y1={sy(0)} y2={sy(0)} stroke="#7D889A" strokeWidth="1.2" />
      {steg.map((v) => <text key={v} x={m.l - 5} y={sy(v) + 3.5} textAnchor="end" fontSize="10" fill="#5C687B">{v === 0 ? '±0' : v > 0 ? `+${v}` : `−${Math.abs(v)}`}</text>)}
      <text x={W - m.r} y={sy(hi) + 11} textAnchor="end" fontSize="10" fill="#1D6B41">över klassens snitt</text>
      <text x={m.l} y={H - 6} fontSize="10" fill="#5C687B">{kedjaDatum(e.serie[0]!.datum)}</text>
      <text x={W - m.r} y={H - 6} textAnchor="end" fontSize="10" fill="#5C687B">{kedjaDatum(e.serie[e.serie.length - 1]!.datum)}</text>
      {et.map((p, i) => <rect key={`e${i}`} x={sx(p.datum) - 3} y={sy(p.rel) - 3} width="6" height="6" fill="#C2CAD5"><title>{`Exit ticket ${kedjaDatum(p.datum)} ${p.prov}: ${pct(p.procent)} (${pe(p.rel)} mot klassen)`}</title></rect>)}
      {lf.length > 1 && <polyline fill="none" stroke={KEDJA_FARG} strokeWidth="2.4" strokeLinejoin="round" points={lf.map((p) => `${sx(p.datum).toFixed(1)},${sy(p.rel).toFixed(1)}`).join(' ')} />}
      {lf.map((p, i) => <circle key={`l${i}`} cx={sx(p.datum)} cy={sy(p.rel)} r="3.6" fill="#fff" stroke={KEDJA_FARG} strokeWidth="2"><title>{`Läxförhör ${kedjaDatum(p.datum)} ${p.prov}: ${pct(p.procent)} (${pe(p.rel)} mot klassen)`}</title></circle>)}
    </svg>
  );
}

export function Begreppskarta({ k, e, amne: amneVal = null, allaBegrepp }: { k: Kunskapskedja; e: KunskapsElev; amne?: string | null; allaBegrepp: boolean }) {
  const ordning: Record<BegreppStatus, number> = { f: 0, t: 1, o: 2, r: 3 };
  let senaste: string | undefined = '-';
  const flerAmnen = new Set(k.grupper.map((g) => g.amneId ?? '')).size > 1;
  return (
    <>
      {k.grupper.map((g, gi) => {
        if (amneVal !== null && g.amneId !== amneVal) return null;
        const egna = k.begrepp.map((b, i) => ({ b, s: e.begrepp[i] ?? 'o' })).filter((x) => x.b.grupp === gi);
        if (egna.length === 0) return null;
        const antal: Record<BegreppStatus, number> = { r: 0, f: 0, t: 0, o: 0 };
        for (const x of egna) antal[x.s] += 1;
        const visa = (allaBegrepp ? egna : egna.filter((x) => x.s !== 'r')).sort((a, b) => ordning[a.s] - ordning[b.s] || a.b.text.localeCompare(b.b.text, 'sv'));
        const rubrik = flerAmnen && g.amneId !== senaste ? <div className="kk-amne">{k.amnesNamn[g.amneId ?? ''] ?? ''}</div> : null;
        senaste = g.amneId;
        return (
          <React.Fragment key={`${g.amneId ?? ''}|${g.kod}`}>
            {rubrik}
            <div className="kk-bgrupp">
              <div className="kk-bgrupp-topp"><b>{g.kod}</b><span>{g.namn}</span><span>{antal.r} av {egna.length} rätt</span></div>
              <div className="kk-segment" aria-hidden="true">{(['r', 't', 'f', 'o'] as BegreppStatus[]).map((st) => antal[st] > 0 ? <span key={st} style={{ width: `${(antal[st] / egna.length) * 100}%`, background: STATUS_FARG[st] }} /> : null)}</div>
              {visa.length > 0 && <div className="kk-tiles">{visa.map((x) => <span key={x.b.nyckel} className={`kk-tile ${x.s}`} title={STATUS_TEXT[x.s]}>{x.b.text}</span>)}</div>}
            </div>
          </React.Fragment>
        );
      })}
    </>
  );
}

function ElevLins({ k, elevId, onElev }: { k: Kunskapskedja; elevId: string | null; onElev: (id: string) => void }) {
  const [sok, setSok] = useState('');
  const [alla, setAlla] = useState(false);
  const e = k.elever.find((x) => x.elev.id === elevId) ?? k.elever.find((x) => x.kluster === 'riskzon') ?? k.elever[0];
  if (e === undefined) return <p className="kk-mut">Klassen har inga elever.</p>;
  const lista = k.elever.filter((x) => sok.trim() === '' || x.elev.namn.toLowerCase().includes(sok.trim().toLowerCase()));
  const s = e.laxforhor.senaste;
  return (
    <div className="kk-elevlayout">
      <aside className="kk-elevlista" aria-label="Elever">
        <input type="search" placeholder="Sök elev" aria-label="Sök elev" value={sok} onChange={(ev) => setSok(ev.target.value)} />
        {lista.map((x) => (
          <button key={x.elev.id} type="button" className="kk-elevrad" aria-current={x.elev.id === e.elev.id ? 'true' : undefined} onClick={() => onElev(x.elev.id)}
            title={`Visa ${x.elev.namn}`}>
            <span className={`kk-bubbla${x.kluster === null || x.litetUnderlag ? ' ihalig' : ''}`} style={x.kluster !== null && !x.litetUnderlag ? { background: KLUSTER_FARG[x.kluster] } : undefined} aria-hidden="true">{kortNamn(x.elev.namn)}</span>
            <span>{x.elev.namn}<small>Läxförhör {pct(x.laxforhor.snitt)}, exit {pct(x.exit.snitt)}</small></span>
          </button>
        ))}
      </aside>
      <div>
        <div className="kk-elevhuvud">
          <h3>{e.elev.namn}</h3>
          {e.kluster !== null && <span className="kk-etikett" style={{ background: KLUSTER_FARG[e.kluster] }}>{KLUSTER_NAMN[e.kluster]}</span>}
          <p className="kk-status">{s === null ? 'Inget läxförhör i urvalet.' : <>Senaste läxförhöret: <b>{pct(s.procent)}</b> ({s.prov}, {kedjaDatum(s.datum)}) – {nivaLf(s.procent)}.</>} {e.laxforhor.antal} läxförhör och {e.exit.antal} exit tickets i urvalet.</p>
          <div className="kk-chips">{e.monster.map((m) => <span key={m.text} className={`kk-chip ${m.ton === 'neutral' ? '' : m.ton}`}>{nb(m.text)}</span>)}</div>
        </div>
        <Kedja varden={[e.kedja.lektion, e.kedja.laxa, e.kedja.minne]} jamforelse={[k.klass.lektion, k.klass.laxa, k.klass.minne]} typ="elev" namn={e.elev.namn} jamforelseNamn="Klassen" />
        <p className="kk-mut" style={{ textAlign: 'center', margin: '6px 0 16px' }}>{e.kedja.antalPar > 0 ? `Exit ticket → nästa läxförhör på samma begrepp, ${e.kedja.antalPar} ${e.kedja.antalPar === 1 ? 'gång' : 'gånger'}.` : 'Inga par exit ticket → läxförhör ännu.'}</p>
        <div className="kk-rad">
          <section className="kk-ruta kk-spark">
            <h3>Utveckling</h3>
            <p className="kk-mut" style={{ marginBottom: 6 }}>Läxförhör (linje) och exit tickets (grå rutor) jämfört med klassens snitt på samma förhör.</p>
            <Utveckling e={e} />
            {e.veckodagar.length > 0 && <p className="kk-mut" style={{ marginTop: 6 }}><b>Per veckodag</b> mot klassen: {e.veckodagar.map((d) => `${DAGNAMN[d.dag]!.slice(0, 3).toLowerCase()} ${pe(d.rel)} (${d.antal})`).join(', ')}.</p>}
          </section>
          <section>
            <h3 style={{ margin: '0 0 8px', color: '#17264A' }}>Fokus framåt</h3>
            <div className="kk-fokus">{e.fokus.map((f) => (
              <div key={f.rubrik} className="kk-fokuskort"><h4>{f.rubrik}</h4>
                <dl><dt>Underlag</dt><dd>{nb(f.underlag)}</dd><dt>Läraren</dt><dd>{f.lararen}</dd><dt>Följs upp</dt><dd>{f.foljsUpp}</dd></dl></div>
            ))}</div>
          </section>
        </div>
        <section className="kk-ruta">
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
            <h3>Begreppskartan</h3>
            <button type="button" className="kk-lankknapp" style={{ marginLeft: 'auto' }} onClick={() => setAlla(!alla)} title="Växlar mellan alla begrepp och bara dem som inte var rätt i senaste försöket">{alla ? 'Visa bara det som inte är rätt' : 'Visa alla begrepp'}</button>
          </div>
          <div className="kk-forklaring" style={{ margin: '4px 0' }}>{(['r', 'f', 't', 'o'] as BegreppStatus[]).map((st) => <span key={st} className={`kk-tile ${st}`}>{STATUS_TEXT[st]}</span>)}</div>
          {k.begrepp.length === 0 ? <p className="kk-mut">Inga frågor med svar i urvalet.</p> : <Begreppskarta k={k} e={e} allaBegrepp={alla} />}
        </section>
      </div>
    </div>
  );
}

// ── Undervisning ───────────────────────────────────────────────────────────

export function LektionsBetyg({ l }: { l: LektionsBedomning }) {
  return (
    <>
      {l.niva !== null && <span className={`kk-badge ${l.niva}`} title={l.niva === 'utmarkt' ? 'Mer än hälften 90 % eller mer och ingen under 70 %' : 'Alla minst 70 %'}>{LEKTIONSNIVA_NAMN[l.niva]}</span>}
      {l.jamfort !== null && <span className={`kk-badge ${l.jamfort}`} title="Elevernas resultat mot deras eget snitt på övriga exit tickets (±5 procentenheter = som vanligt)">{JAMFORT_NAMN[l.jamfort]} ({pe(l.index)})</span>}
    </>
  );
}

function Fordelning({ l }: { l: LektionsBedomning }) {
  const [u, m, h] = l.fordelning; const n = Math.max(1, u + m + h);
  return (
    <div className="kk-fordelning" title={`${u} under 70 %, ${m} mellan 70 och 89 %, ${h} på 90 % eller mer`} aria-label={`${u} under 70 %, ${m} mellan 70 och 89 %, ${h} på 90 % eller mer`}>
      <span style={{ width: `${(u / n) * 100}%`, background: '#C4463A' }} /><span style={{ width: `${(m / n) * 100}%`, background: '#E3B04B' }} /><span style={{ width: `${(h / n) * 100}%`, background: '#2D8A57' }} />
    </div>
  );
}

function UndervisningLins({ k, onElev }: { k: Kunskapskedja; onElev: (id: string) => void }) {
  const elev = (id: string) => k.elever.find((e) => e.elev.id === id);
  const antal = (j: string) => k.lektioner.filter((l) => l.jamfort === j).length;
  const nivaer = k.lektioner.filter((l) => l.niva !== null).length;
  const infor = k.infor;
  return (
    <>
      {infor !== null && (
        <section className="kk-nasta" aria-label="Inför nästa lektion">
          <div className="kk-nasta-topp"><h3>Inför nästa lektion</h3><span className="kk-mut">bygger på exit ticketen {infor.lektion.prov}, {kedjaDatum(infor.lektion.datum)}</span></div>
          <div className="kk-nasta-grid">
            <div><h4>Starta med</h4>
              {infor.lektion.svagaste.length === 0 ? <p className="kk-mut">Inga begrepp med minst tre svar.</p>
                : <ol>{infor.lektion.svagaste.map((b) => <li key={b.text}>{b.text} <small className="kk-mut">{pct(b.procent)} rätt</small></li>)}</ol>}
              {infor.forvaxlas.length > 0 && <p className="kk-mut" style={{ marginTop: 6 }}>Förväxlas ofta: {infor.forvaxlas.map((x) => `${x.ratt} och ${x.valt}`).join(', ')}.</p>}
            </div>
            <div><h4>Extra startstöd</h4><p className="kk-mut">Under 70 % på exit ticketen.</p>
              <div className="kk-bubblor">{infor.lektion.underIds.map(elev).filter((e): e is KunskapsElev => e !== undefined).map((e) => <Bubbla key={e.elev.id} e={e} onElev={onElev} />)}{infor.lektion.underIds.length === 0 && <span className="kk-mut">Ingen</span>}</div></div>
            <div><h4>Kan utmanas</h4><p className="kk-mut">Alla rätt på exit ticketen.</p>
              <div className="kk-bubblor">{infor.lektion.fullaIds.map(elev).filter((e): e is KunskapsElev => e !== undefined).map((e) => <Bubbla key={e.elev.id} e={e} onElev={onElev} />)}{infor.lektion.fullaIds.length === 0 && <span className="kk-mut">Ingen</span>}</div></div>
          </div>
        </section>
      )}
      <h3 style={{ margin: '0 0 2px', color: '#17264A' }}>Lektionerna</h3>
      {k.lektioner.length === 0 ? <p className="kk-mut">Inga exit tickets i urvalet.</p> : (<>
        <p className="kk-mut">{antal('mer')} mer än vanligt, {antal('som')} som vanligt och {antal('mindre')} mindre än vanligt.{nivaer === 0 ? ' Ingen lektion har nått Mycket bra eller Utmärkt.' : ` ${nivaer} ${nivaer === 1 ? 'lektion har' : 'lektioner har'} nått Mycket bra eller Utmärkt.`}</p>
        <div className="kk-skala"><span><span className="kk-badge utmarkt">Utmärkt</span> mer än hälften ≥ 90 %, ingen under 70 %</span><span><span className="kk-badge mycket-bra">Mycket bra</span> alla ≥ 70 %</span><span>Jämfört med vanligt: elevernas resultat mot deras eget snitt, ±5 procentenheter = som vanligt</span></div>
        {[...k.lektioner].reverse().map((l) => (
          <details key={l.nyckel} className="kk-lektion">
            <summary>
              <div className="kk-datum"><b>{kedjaDatum(l.datum).split(' ')[0]}</b><span>{kedjaDatum(l.datum).split(' ')[1]}<br />{l.tid}</span></div>
              <div>
                <div className="kk-lk-titel">{l.prov}</div>
                <div className="kk-lk-meta">{l.antal} av {l.klassAntal} elever, {l.antalFragor} frågor{l.andraKlassen !== null ? `, ${l.andraKlassen.klassNamn}: ${pct(l.andraKlassen.snitt)}` : ''}</div>
                <div className="kk-minikedja">
                  <div className="kk-mk"><b>{l.laxforhorStart === null ? '–' : Math.round(l.laxforhorStart)}</b><span>läxförhör</span></div><span className="kk-pil">›</span>
                  <div className="kk-mk mitt"><b>{Math.round(l.snitt)}</b><span>exit ticket</span></div><span className="kk-pil">›</span>
                  <div className="kk-mk"><b>{l.nastaGang === null ? '–' : Math.round(l.nastaGang.laxa)}</b><span>nästa gång</span></div>
                </div>
                <Fordelning l={l} />
              </div>
              <div className="kk-betyg"><LektionsBetyg l={l} /></div>
            </summary>
            <div className="kk-lk-detalj">
              <div><h4>Svagaste begreppen</h4>
                {l.svagaste.length === 0 ? <p className="kk-mut">Inga begrepp med minst tre svar.</p> : <ul>{l.svagaste.map((b) => <li key={b.text}>{b.text}: {pct(b.procent)} rätt</li>)}</ul>}
                <p className="kk-mut" style={{ marginTop: 6 }}>{l.fordelning[0]} under 70 %, {l.fordelning[1]} mellan 70 och 89 %, {l.fordelning[2]} på 90 % eller mer.{l.nastaGang !== null ? ` Samma begrepp i nästa läxförhör: ${pct(l.nastaGang.laxa)} (${pe(l.nastaGang.forandring)}).` : ''}</p></div>
              <div><h4>Under 70 %</h4><div className="kk-bubblor">{l.underIds.map(elev).filter((e): e is KunskapsElev => e !== undefined).map((e) => <Bubbla key={e.elev.id} e={e} onElev={onElev} />)}{l.underIds.length === 0 && <span className="kk-mut">Ingen</span>}</div></div>
            </div>
          </details>
        ))}
      </>)}
    </>
  );
}

// ── Vyn ────────────────────────────────────────────────────────────────────

/** Liten sammanfattning när rutan är hopfälld: klassens kedja. */
export function kunskapsMini(k: Kunskapskedja): string {
  return k.klass.antalPar === 0 ? 'inget underlag ännu' : `${pct(k.klass.lektion)} → ${pct(k.klass.laxa)} · sitter kvar ${pct(k.klass.minne)}`;
}

export function Kunskapsvy({ s, f, klassNamn, idag }: { s: Struktur; f: DashboardFilter; klassNamn: string; idag: string }) {
  const [lins, setLinsRa] = useState<KunskapsLins>(() => { const v = lasInstallning<string>('st.kunskap.lins', 'klass'); return v === 'elev' || v === 'undervisning' ? v : 'klass'; });
  const setLins = (l: KunskapsLins) => { setLinsRa(l); sparaInstallning('st.kunskap.lins', l); };
  const [elevId, setElevId] = useState<string | null>(null);
  const nyckel = JSON.stringify(f);
  const k = useMemo(() => kunskapskedja(s, f, idag), [s, nyckel, idag]); // eslint-disable-line react-hooks/exhaustive-deps
  const oppnaElev = (id: string) => { setElevId(id); setLins('elev'); };
  return (
    <div className="kk">
      <div className="kk-linser" role="group" aria-label="Lins">
        {LINSER.map((l) => <button key={l.id} type="button" aria-pressed={lins === l.id} onClick={() => setLins(l.id)} title={l.fraga}>{l.namn}<small>{l.fraga}</small></button>)}
      </div>
      {lins === 'klass' && <KlassLins k={k} klassNamn={klassNamn} onElev={oppnaElev} />}
      {lins === 'elev' && <ElevLins k={k} elevId={elevId} onElev={setElevId} />}
      {lins === 'undervisning' && <UndervisningLins k={k} onElev={oppnaElev} />}
    </div>
  );
}
