/**
 * Del 298 · Trendkluster i mobilens Resultat: en boll per resultatgrupp till höger om rubriken — grön (Stigande), blå
 * (Stabil), brunorange (Ojämn utveckling), röd (Riskzon) och en diamant med facetter (Utmärkt) — med antalet elever.
 *
 * Ingen lista öppnas av sig själv. Håll fingret på en boll: telefonen vibrerar och frågar efter fingeravtrycket, och
 * sedan visas gruppens elever med initialer och sina tre senaste resultat. Namnen visas först efter ett nytt
 * fingeravtryck (knappen Visa namn) — och aldrig i anonymt läge, där finns bara beteckningarna.
 * I en vanlig webbläsare finns inget fingeravtryck att fråga efter; där öppnas listan när fingret har legat kvar.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { unikaInitialer, type Kluster, type MobilResultat } from '@planner/kernel';
import { bekraftaMedFingeravtryck } from './android.js';

/** Tiden fingret ska ligga kvar på en boll — samma som för initialerna och trendkurvan. */
export const BOLL_HALLTID_MS = 300;

const vibrera = (ms: number) => { try { if (typeof navigator.vibrate === 'function') navigator.vibrate(ms); } catch { /* vibration saknas */ } };

/** Diamanten med facetter (Utmärkt): en blågrön kula med slipade ytor. */
function Diamant({ antal }: { antal: number }) {
  return (
    <svg viewBox="0 0 40 40" className="mb-boll-diamant" aria-hidden="true">
      <defs>
        <radialGradient id="mb-diamant-glans" cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#F2FEFF" />
          <stop offset="45%" stopColor="#7FDDE8" />
          <stop offset="100%" stopColor="#00737D" />
        </radialGradient>
      </defs>
      <circle cx="20" cy="20" r="19" fill="url(#mb-diamant-glans)" stroke="#00626B" strokeWidth="1" />
      <g fill="none" stroke="#FFFFFF" strokeOpacity=".7" strokeWidth="0.9" strokeLinejoin="round">
        <polygon points="20,3 31,12 20,15 9,12" />
        <polyline points="9,12 3,22 20,15 37,22 31,12" />
        <polyline points="3,22 12,33 20,15 28,33 37,22" />
        <polyline points="12,33 20,37 28,33" />
      </g>
      <text x="20" y="25" textAnchor="middle" className="mb-boll-tal">{antal}</text>
    </svg>
  );
}

function Boll({ kluster, namn, antal, vald, onHall }: { kluster: Kluster; namn: string; antal: number; vald: boolean; onHall: () => void }) {
  const timer = useRef<number | undefined>(undefined);
  const [haller, setHaller] = useState(false);
  const ned = () => { window.clearTimeout(timer.current); setHaller(true); timer.current = window.setTimeout(() => { setHaller(false); vibrera(30); onHall(); }, BOLL_HALLTID_MS); };
  const upp = () => { window.clearTimeout(timer.current); setHaller(false); };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <button type="button" className={`mb-boll mb-boll-${kluster}${vald ? ' vald' : ''}${haller ? ' haller' : ''}`} aria-label={`${namn}: ${antal} ${antal === 1 ? 'elev' : 'elever'}`} aria-pressed={vald}
      title={`${namn} · ${antal} ${antal === 1 ? 'elev' : 'elever'} — håll fingret kvar för att se eleverna`} disabled={antal === 0}
      onPointerDown={ned} onPointerUp={upp} onPointerLeave={upp} onPointerCancel={upp} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); onHall(); } }}>
      {kluster === 'utmarkt' ? <Diamant antal={antal} /> : <span className="mb-boll-tal">{antal}</span>}
    </button>
  );
}

export function KlusterBollar({ kluster, anonymt }: { kluster: MobilResultat['kluster']; anonymt: boolean }) {
  const [oppet, setOppet] = useState<Kluster | null>(null);
  const [namnSynliga, setNamnSynliga] = useState(false);
  const [besked, setBesked] = useState('');
  // Initialerna är olika för alla klassens elever i grupperna
  const korta = useMemo(() => {
    const alla = kluster.flatMap((k) => k.elever);
    const ut = unikaInitialer(alla.map((e) => e.namn));
    return new Map(alla.map((e, i) => [e.elevId, ut[i]]));
  }, [kluster]);
  const grupp = kluster.find((k) => k.kluster === oppet) ?? null;
  // Byts klass, ämne eller kapitel stängs listan och namnen döljs
  useEffect(() => { setOppet(null); setNamnSynliga(false); }, [kluster]);
  useEffect(() => { if (anonymt) setNamnSynliga(false); }, [anonymt]);
  const oppna = async (k: Kluster, namn: string) => {
    setBesked('');
    const svar = await bekraftaMedFingeravtryck(`Visa eleverna i ${namn}`);
    if (svar === 'nej') { setBesked('Fingeravtrycket bekräftades inte — listan öppnades inte.'); return; }
    setNamnSynliga(false);
    setOppet(k);
  };
  const visaNamn = async () => {
    const svar = await bekraftaMedFingeravtryck('Visa elevernas namn');
    if (svar === 'nej') { setBesked('Fingeravtrycket bekräftades inte — initialerna visas.'); return; }
    setBesked('');
    setNamnSynliga(true);
  };
  return (
    <section className="mb-kort mb-trendkluster" aria-label="Trendkluster">
      <div className="mb-kluster-huvud">
        <h2>Trendkluster</h2>
        <span className="mb-bollar">{kluster.map((k) => <Boll key={k.kluster} kluster={k.kluster} namn={k.namn} antal={k.elever.length} vald={oppet === k.kluster} onHall={() => { void oppna(k.kluster, k.namn); }} />)}</span>
      </div>
      {grupp === null && <small className="mb-mut mb-kluster-hjalp">Håll fingret på en boll för att se eleverna.</small>}
      {besked !== '' && <p className="mb-varning" role="status">{besked}</p>}
      {grupp !== null && (
        <div className="mb-kluster-lista" role="region" aria-label={`Elever i ${grupp.namn}`}>
          <div className="mb-kluster-rubrik">
            <b>{grupp.namn} · {grupp.elever.length} {grupp.elever.length === 1 ? 'elev' : 'elever'}</b>
            <button type="button" className="mb-kluster-stang" aria-label="Stäng listan" title="Stäng" onClick={() => { setOppet(null); setNamnSynliga(false); }}>✕</button>
          </div>
          <small className="mb-mut">De tre senaste resultaten</small>
          <ul>{grupp.elever.map((e) => (
            <li key={e.elevId}>
              <span className={namnSynliga ? 'mb-kluster-namn' : 'mb-initial mb-kluster-initial'}>{namnSynliga ? e.namn : korta.get(e.elevId)}</span>
              <span>{e.senaste.map((x) => `${x} %`).join(' · ')}</span>
            </li>
          ))}</ul>
          {!anonymt && (namnSynliga
            ? <button type="button" className="mb-knapp sek" title="Visa bara initialerna igen" onClick={() => setNamnSynliga(false)}>Dölj namnen</button>
            : <button type="button" className="mb-knapp sek" title="Visar elevernas namn efter att fingeravtrycket har bekräftats" onClick={() => { void visaNamn(); }}>🔒 Visa namn</button>)}
          {anonymt && <small className="mb-mut">Anonymt läge: bara beteckningar visas.</small>}
        </div>
      )}
    </section>
  );
}
