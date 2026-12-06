/**
 * Del 288 · Riskzonslarm och anpassningar.
 *
 * `RiskLarmBand` — larmet överst i appen: elever i riskzonen som behöver en anpassning, och larm som går igen
 * för att eleven inte har förbättrats sedan larmet tystades. Larmet går att tysta och att slå på igen.
 * `AnpassningarPanel` — anpassningarna i elevkortet, med elevens egna larm.
 */
import React, { useState } from 'react';
import {
  RISKLARM_NYA_RESULTAT, VANLIGA_ANPASSNINGAR, aktivAnpassning, vaxlaAnpassning, allaRiskLarm, amnetGallerKlass, anpassningGaller, aterstallRiskLarm, avslutaAnpassning, elevensAnpassningar, laggTillAnpassning, riskLarmText, taBortAnpassning,
  tystaRiskLarm, type RiskLarm, type Struktur,
} from '@planner/kernel';
import { lasInstallning, lasStruktur, sparaInstallning } from './store.js';

type Kor = (fn: () => Struktur, m: string) => void;
const OPPET = 'cp.risklarm.oppet';
const idagLokalt = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dag = (datum: string) => `${Number(datum.slice(8, 10))}/${Number(datum.slice(5, 7))}`;

function LarmRad({ l, kor, idag, onOppna, medNamn }: { l: RiskLarm; kor: Kor; idag: string; onOppna?: (l: RiskLarm) => void; medNamn: boolean }) {
  const vem = `${l.namn} i ${l.amnesNamn}`;
  return (
    <li className={`risklarm-rad ${l.lage}`}>
      <span className="risklarm-text">
        {medNamn && <><b>{l.namn}</b> <small className="muted">{l.klassNamn}</small> · </>}
        {l.lage === 'igen' && <span className="risklarm-marke">går igen</span>} {riskLarmText(l)}
      </span>
      <span className="risklarm-knappar">
        {onOppna !== undefined && <button className="btn sec sm" aria-label={`Öppna elevkortet för ${l.namn}`} title="Öppna elevkortet — där läggs anpassningen in" onClick={() => onOppna(l)}>🪪 Elevkort</button>}
        {l.lage !== 'tystad' && (
          <button className="btn sec sm" aria-label={`Tysta larmet för ${vem}`}
            title={`Tysta larmet. Det går igen om eleven fortfarande ligger i riskzonen efter ${RISKLARM_NYA_RESULTAT} nya resultat utan att snittet har blivit högre.`}
            onClick={() => kor(() => tystaRiskLarm(lasStruktur(), l.elevId, l.amneId, idag), `Larmet för ${vem} är tystat. Det går igen om resultaten inte förbättras.`)}>🔕 Tysta</button>
        )}
        {l.lage === 'tystad' && l.tystad?.orsak === 'tystad' && (
          <button className="btn sec sm" aria-label={`Slå på larmet för ${vem}`} title="Slå på larmet igen — tystnaden tas bort"
            onClick={() => kor(() => aterstallRiskLarm(lasStruktur(), l.elevId, l.amneId), `Larmet för ${vem} är påslaget igen.`)}>🔔 Slå på</button>
        )}
      </span>
    </li>
  );
}

/** Larmet överst i appen. `larm` = allaRiskLarm(s, idag), uträknat en gång av appen. */
export function RiskLarmBand({ larm, kor, idag, onOppna, utfalld }: { larm: RiskLarm[]; kor: Kor; idag?: string; onOppna?: (l: RiskLarm) => void; utfalld?: boolean }) {
  const [oppen, setOppen] = useState<boolean>(() => utfalld ?? lasInstallning<boolean>(OPPET, false));
  const [visaTystade, setVisaTystade] = useState(false);
  const nu = idag ?? idagLokalt();
  const aktiva = larm.filter((l) => l.lage !== 'tystad');
  const tystade = larm.filter((l) => l.lage === 'tystad');
  if (larm.length === 0) return null;
  // Del 294 · Varje elev räknas en gång, också när eleven larmar i flera ämnen
  const elever = (xs: RiskLarm[]) => new Set(xs.map((l) => l.elevId)).size;
  const igen = elever(aktiva.filter((l) => l.lage === 'igen'));
  const nya = elever(aktiva.filter((l) => l.lage === 'ny'));
  const vaxla = () => { const ny = !oppen; setOppen(ny); if (utfalld === undefined) sparaInstallning(OPPET, ny); };
  return (
    <div className={`risklarm${aktiva.length === 0 ? ' lugn' : ''}${oppen ? ' oppen' : ''}`} role={aktiva.length > 0 ? 'alert' : undefined} aria-label="Riskzonslarm">
      <div className="risklarm-huvud">
        <button className="risklarm-vaxla" aria-expanded={oppen} aria-label={oppen ? 'Fäll ihop riskzonslarmet' : 'Fäll ut riskzonslarmet'} title="Visa eller dölj eleverna i larmet" onClick={vaxla}>
          <span aria-hidden="true">{oppen ? '▾' : '▸'}</span> <b>{aktiva.length > 0 ? '🚨 Riskzon' : '🔕 Riskzon'}</b>
        </button>
        {nya > 0 && <span className="risklarm-bricka">{nya} {nya === 1 ? 'elev behöver' : 'elever behöver'} en anpassning</span>}
        {igen > 0 && <span className="risklarm-bricka igen">{igen} {igen === 1 ? 'elev' : 'elever'} utan förbättring — larmet går igen</span>}
        {tystade.length > 0 && <span className="risklarm-bricka tyst">{tystade.length} {tystade.length === 1 ? 'tystat' : 'tystade'}</span>}
      </div>
      {oppen && (<>
        {aktiva.length > 0 && <ul className="risklarm-lista" aria-label="Elever som larmar">{aktiva.map((l) => <LarmRad key={`${l.elevId}|${l.amneId}`} l={l} kor={kor} idag={nu} medNamn {...(onOppna !== undefined ? { onOppna } : {})} />)}</ul>}
        {tystade.length > 0 && (<>
          <button className="linkbtn small" aria-expanded={visaTystade} title="Visa larmen som är tystade eller har en anpassning" onClick={() => setVisaTystade(!visaTystade)}>{visaTystade ? '▾' : '▸'} Tystade larm ({tystade.length})</button>
          {visaTystade && <ul className="risklarm-lista" aria-label="Tystade larm">{tystade.map((l) => <LarmRad key={`${l.elevId}|${l.amneId}`} l={l} kor={kor} idag={nu} medNamn {...(onOppna !== undefined ? { onOppna } : {})} />)}</ul>}
        </>)}
        <p className="small muted" style={{ margin: '6px 0 0' }}>Larmet räknas ur resultaten: eleven ligger i resultatgruppen Riskzon i ämnet. Ett tystat larm går igen när det har kommit {RISKLARM_NYA_RESULTAT} nya resultat utan att snittet på dem är högre än när larmet tystades.</p>
      </>)}
    </div>
  );
}

/** Anpassningarna i elevkortet: elevens larm, listan och formuläret för en ny anpassning. */
export function AnpassningarPanel({ s, elevId, amneId, kor, idag }: { s: Struktur; elevId: string; amneId?: string; kor: Kor; idag?: string }) {
  const nu = idag ?? idagLokalt();
  const elev = s.elever.find((e) => e.id === elevId);
  const [text, setText] = useState('');
  const [amne, setAmne] = useState(amneId ?? '');
  const [datum, setDatum] = useState(nu);
  const [fel, setFel] = useState<string | null>(null);
  if (elev === undefined) return null;
  const amnen = s.amnen.filter((a) => amnetGallerKlass(a, elev.klassId)).sort((a, b) => a.namn.localeCompare(b.namn, 'sv'));
  const larm = allaRiskLarm(s, nu, elev.klassId).filter((l) => l.elevId === elevId);
  const lista = elevensAnpassningar(s, elevId);
  const amnesNamn = (id: string | undefined) => (id === undefined ? 'Alla ämnen' : s.amnen.find((a) => a.id === id)?.namn ?? 'Ämnet finns inte längre');
  const laggTill = () => {
    try {
      const valt = amnen.some((a) => a.id === amne) ? amne : '';
      kor(() => laggTillAnpassning(lasStruktur(), { elevId, text, datum, ...(valt !== '' ? { amneId: valt } : {}) }).s, `Anpassning inlagd för ${elev.namn}${valt !== '' ? ` i ${amnesNamn(valt)}` : ''}.`);
      setText(''); setFel(null);
    } catch (e) { setFel(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <section className="ek-vh ek-anpassningar" aria-label="Anpassningar">
      <div className="rad" style={{ gap: 8, alignItems: 'baseline' }}><b>🧩 Anpassningar</b><small className="muted">det som görs annorlunda för eleven — i ett ämne eller i alla</small></div>
      {/* Del 305 · Krysslistan: de vanligaste anpassningarna, i ämnet som är valt under Gäller (eller alla ämnen) */}
      {(() => {
        const valt = amnen.some((a) => a.id === amne) ? amne : undefined;
        return (
          <fieldset className="ek-anp-kryss" aria-label="Vanliga anpassningar">
            <legend className="small">Kryssa i — gäller {valt === undefined ? 'alla ämnen' : amnesNamn(valt)} från i dag</legend>
            {VANLIGA_ANPASSNINGAR.map((t) => {
              const pa = aktivAnpassning(s, elevId, t, valt, nu) !== null;
              return (
                <label key={t} className="ek-anp-kryssrad" title={pa ? 'Kryssa ur: anpassningen avslutas i dag (den står kvar i listan som avslutad)' : 'Kryssa i: anpassningen läggs in från i dag'}>
                  <input type="checkbox" checked={pa} aria-label={t}
                    onChange={() => kor(() => vaxlaAnpassning(lasStruktur(), { elevId, text: t, idag: nu, ...(valt !== undefined ? { amneId: valt } : {}) }), pa ? `${t} avslutad för ${elev.namn}.` : `${t} inlagd för ${elev.namn}${valt !== undefined ? ` i ${amnesNamn(valt)}` : ''}.`)} />
                  {t}
                </label>
              );
            })}
          </fieldset>
        );
      })()}
      {larm.length > 0 && <ul className="risklarm-lista ek-larm" aria-label="Elevens riskzonslarm">{larm.map((l) => <LarmRad key={l.amneId} l={l} kor={kor} idag={nu} medNamn={false} />)}</ul>}
      {lista.length === 0 ? <p className="small muted">Inga anpassningar är inlagda.</p> : (
        <ul className="ek-anp-lista" aria-label="Inlagda anpassningar">{lista.map((a) => {
          const galler = anpassningGaller(a, nu);
          return (
            <li key={a.id} className={galler ? '' : 'avslutad'}>
              <span><b>{dag(a.datum)}</b> · {amnesNamn(a.amneId)} · {a.text}{a.avslutad !== undefined ? <small className="muted"> · avslutad {dag(a.avslutad)}</small> : null}</span>{' '}
              {a.avslutad === undefined
                ? <button className="linkbtn small" aria-label={`Avsluta anpassningen ${a.text}`} title="Anpassningen gäller inte längre — den står kvar i listan som avslutad" onClick={() => kor(() => avslutaAnpassning(lasStruktur(), a.id, nu), `Anpassningen är avslutad.`)}>Avsluta</button>
                : <button className="linkbtn small" aria-label={`Låt anpassningen ${a.text} gälla igen`} title="Anpassningen gäller igen" onClick={() => kor(() => avslutaAnpassning(lasStruktur(), a.id, undefined), `Anpassningen gäller igen.`)}>Gäller igen</button>}{' '}
              <button className="linkbtn small" aria-label={`Ta bort anpassningen ${a.text}`} title="Ta bort anpassningen helt (går att ångra)" onClick={() => kor(() => taBortAnpassning(lasStruktur(), a.id), `Anpassningen är borttagen.`)}>✕</button>
            </li>
          );
        })}</ul>
      )}
      <div className="rad ek-anp-ny" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label className="ek-anp-text">Ny anpassning<textarea aria-label="Ny anpassning" rows={2} placeholder="t.ex. Får uppgifterna upplästa, börjar med de tre första uppgifterna" value={text} onChange={(e) => setText(e.target.value)} /></label>
        <label>Gäller<select aria-label="Anpassningen gäller" title="Ämnet anpassningen gäller — eller alla ämnen" value={amnen.some((a) => a.id === amne) ? amne : ''} onChange={(e) => setAmne(e.target.value)}>
          <option value="">Alla ämnen</option>{amnen.map((a) => <option key={a.id} value={a.id}>{a.namn}</option>)}
        </select></label>
        <label>Från<input type="date" aria-label="Anpassningen gäller från" title="Dagen anpassningen börjar gälla" value={datum} onChange={(e) => setDatum(e.target.value)} /></label>
        <button className="btn sm" disabled={text.trim() === ''} title="Lägg in anpassningen. Ett riskzonslarm för eleven i ämnet tystas, och går igen om resultaten inte förbättras." onClick={laggTill}>➕ Lägg till anpassning</button>
      </div>
      {fel !== null && <p className="status warn small" role="alert">{fel}</p>}
    </section>
  );
}
