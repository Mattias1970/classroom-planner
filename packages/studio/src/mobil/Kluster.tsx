/**
 * Del 298 · Trendkluster i mobilens Resultat: en boll per resultatgrupp till höger om rubriken — grön (Stigande), blå
 * (Stabil), brunorange (Ojämn utveckling), röd (Riskzon) och guld (Utmärkt, Del 310 — diamanten var för ljus) — med antalet elever.
 *
 * Del 312 · Listan visar vilka test resultaten kommer från: testen står numrerade med datum och namn, och varje elev
 * har en kolumn per test (– = inget resultat på det testet). Valet Läxa/Exit/Båda görs med reglaget längst ned i
 * Resultat (nära tummen) och gäller också Senaste test.
 *
 * Ingen lista öppnas av sig själv. Håll fingret på en boll: telefonen vibrerar och frågar efter fingeravtrycket, och
 * sedan visas gruppens elever med initialer och sina tre senaste resultat. Namnen visas först efter ett nytt
 * fingeravtryck (knappen Visa namn) — och aldrig i anonymt läge, där finns bara beteckningarna.
 * I en vanlig webbläsare finns inget fingeravtryck att fråga efter; där öppnas listan när fingret har legat kvar.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { fornamn, unikaInitialer, type Kluster, type KlusterTestVal, type MobilKlusterTest, type MobilResultat } from '@planner/kernel';
import { bekraftaMedFingeravtryck } from './android.js';
import { vibrera } from './vibration.js';
import { RESULTAT_TYP_NAMN } from './Typval.js';

/** Tiden fingret ska ligga kvar på en boll — samma som för initialerna och trendkurvan. */
export const BOLL_HALLTID_MS = 300;


/** Del 312 · Kort datum till listans kolumner: 24/11. */
export const kortDatum = (datum: string): string => `${Number(datum.slice(8, 10))}/${Number(datum.slice(5, 7))}`;

/** Del 312 · Testets namn i listan — med typen först när båda typerna visas och namnet inte redan säger vilken. */
export function klusterTestNamn(t: MobilKlusterTest, val: KlusterTestVal): string {
  if (val !== 'bada') return t.prov;
  const sager = t.kalla === 'socrative-exit' ? /exit/i.test(t.prov) : /läx/i.test(t.prov);
  return sager ? t.prov : `${t.kalla === 'socrative-exit' ? 'Exit' : 'Läxa'} · ${t.prov}`;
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
      <span className="mb-boll-tal">{antal}</span>
    </button>
  );
}

export function KlusterBollar({ kluster, test, val, anonymt }: {
  kluster: MobilResultat['kluster']; test: MobilResultat['klusterTest'];
  /** Del 312 · Läxa, exit eller båda — reglaget längst ned i Resultat. */
  val: KlusterTestVal;
  anonymt: boolean;
}) {
  const [oppet, setOppet] = useState<Kluster | null>(null);
  const tester = test[val];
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
          {tester.length === 0
            ? <p className="mb-mut">Inga {val === 'exit' ? 'exit tickets' : val === 'laxforhor' ? 'läxförhör' : 'läxförhör eller exit tickets'} ännu.</p>
            : (<>
              <small className="mb-mut">{tester.length === 1 ? 'Det senaste' : `De ${tester.length === 2 ? 'två' : 'tre'} senaste`} {val === 'bada' ? (tester.length === 1 ? 'testet' : 'testen') : RESULTAT_TYP_NAMN[val].toLowerCase()}</small>
              <ol className="mb-kluster-test" aria-label="Testen i listan">{tester.map((t, i) => (
                <li key={t.nyckel} title={`${klusterTestNamn(t, 'bada')} · ${t.datum}`}><b>{i + 1}</b><span className="mb-kluster-datum">{kortDatum(t.datum)}</span><span className="mb-kluster-provnamn">{klusterTestNamn(t, val)}</span></li>
              ))}</ol>
              <table className="mb-kluster-tabell">
                <thead><tr><th scope="col"><span className="mb-dold">Elev</span></th>{tester.map((t, i) => <th key={t.nyckel} scope="col" title={`${klusterTestNamn(t, 'bada')} · ${t.datum}`}><b>{i + 1}</b><small>{kortDatum(t.datum)}</small></th>)}</tr></thead>
                <tbody>{grupp.elever.map((e) => (
                  <tr key={e.elevId}>
                    <th scope="row"><span className={namnSynliga ? 'mb-kluster-namn' : 'mb-initial mb-kluster-initial'}>{namnSynliga ? fornamn(e.namn) : korta.get(e.elevId)}</span></th>
                    {tester.map((t) => { const v = e.varden[t.nyckel]; return <td key={t.nyckel}>{v === undefined ? <span className="mb-mut" aria-label="inget resultat">–</span> : `${v} %`}</td>; })}
                  </tr>
                ))}</tbody>
              </table>
            </>)}
          {!anonymt && (namnSynliga
            ? <button type="button" className="mb-knapp sek" title="Visa bara initialerna igen" onClick={() => setNamnSynliga(false)}>Dölj namnen</button>
            : <button type="button" className="mb-knapp sek" title="Visar elevernas namn efter att fingeravtrycket har bekräftats" onClick={() => { void visaNamn(); }}>🔒 Visa namn</button>)}
          {anonymt && <small className="mb-mut">Anonymt läge: bara beteckningar visas.</small>}
        </div>
      )}
    </section>
  );
}
