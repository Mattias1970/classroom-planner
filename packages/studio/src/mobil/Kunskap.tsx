/**
 * Del 308 · Kunskapskedjan i mobilens Resultat (och därmed i Android-appen, som visar webbappen).
 *
 * Tre flikar på samma resultat som på datorn: Klass (kedjan med andra klassen som grå jämförelse, begrepp att
 * repetera och förväxlade begrepp), Lektioner (inför nästa lektion och de senaste lektionerna med nivå och jämfört
 * med vanligt) och Elev (elevens kedja mot klassen, etiketter, fokus och begreppskartan).
 *
 * Eleverna visas med initialer. Förnamnen syns först efter ett fingeravtryck (som i Trendklusters bollar) och aldrig i
 * anonymt läge. Ringarna har kvartilerna 0, 25, 50 och 75 % som på datorn.
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  JAMFORT_NAMN, KLUSTER_NAMN, LEKTIONSNIVA_NAMN, kedjaDatum, kedjaInsikt, kunskapskedja, unikaFornamn, unikaInitialer,
  type BegreppStatus, type KunskapsElev, type Struktur,
} from '@planner/kernel';
import { Kedja } from '../Kunskapsring.js';
import { KLUSTER_FARG, STATUS_TEXT, nb } from '../Kunskapsvy.js';
import { bekraftaMedFingeravtryck } from './android.js';
import { lasInstallning, sparaInstallning } from '../store.js';

type Flik = 'klass' | 'lektioner' | 'elev';
const FLIKAR: Array<{ id: Flik; namn: string }> = [{ id: 'klass', namn: 'Klass' }, { id: 'lektioner', namn: 'Lektioner' }, { id: 'elev', namn: 'Elev' }];
const STATUS_FARG: Record<BegreppStatus, string> = { r: '#2D8A57', t: '#E3B04B', f: '#C4463A', o: '#D3D9E1' };
const pct = (x: number | null | undefined) => (x === null || x === undefined ? '–' : `${Math.round(x)} %`);
const pe = (x: number | null | undefined) => { if (x === null || x === undefined) return '–'; const v = Math.round(x); return `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v)}`; };

/** Del 310 · I mobilen är Utmärkt guld, som guldbollen i Trendkluster. */
const MOBIL_KLUSTER_FARG = { ...KLUSTER_FARG, utmarkt: '#8A6200' };

export function KunskapsKort({ s, klassId, klassNamn, amneId, kapitel, idag, anonymt }: {
  s: Struktur; klassId: string; klassNamn: string; amneId: string; kapitel: number | null; idag: string; anonymt: boolean;
}) {
  const [flik, setFlikRa] = useState<Flik>(() => { const v = lasInstallning<string>('cp.mobil.kunskap', 'klass'); return v === 'lektioner' || v === 'elev' ? v : 'klass'; });
  const setFlik = (f: Flik) => { setFlikRa(f); sparaInstallning('cp.mobil.kunskap', f); };
  const [elevId, setElevId] = useState<string | null>(null);
  const [namnSynliga, setNamnSynliga] = useState(false);
  const [besked, setBesked] = useState('');
  const [oppenLektion, setOppenLektion] = useState<string | null>(null);
  const k = useMemo(() => kunskapskedja(s, { klassId, amneId, ...(kapitel !== null ? { kapitel } : {}) }, idag), [s, klassId, amneId, kapitel, idag]);
  // Byts klass, ämne eller kapitel döljs namnen och eleven väljs om
  useEffect(() => { setNamnSynliga(false); setElevId(null); setOppenLektion(null); }, [klassId, amneId, kapitel]);
  useEffect(() => { if (anonymt) setNamnSynliga(false); }, [anonymt]);
  const korta = useMemo(() => { const i = unikaInitialer(k.elever.map((e) => e.elev.namn)); return new Map(k.elever.map((e, j) => [e.elev.id, i[j]!])); }, [k]);
  const fornamn = useMemo(() => { const f = unikaFornamn(k.elever.map((e) => e.elev.namn)); return new Map(k.elever.map((e, j) => [e.elev.id, f[j]!])); }, [k]);
  const visas = (id: string) => (namnSynliga && !anonymt ? fornamn.get(id) : korta.get(id)) ?? '?';
  const visaNamn = async () => {
    const svar = await bekraftaMedFingeravtryck('Visa elevernas namn i Kunskapskedjan');
    if (svar === 'nej') { setBesked('Fingeravtrycket bekräftades inte — initialerna visas.'); return; }
    setBesked(''); setNamnSynliga(true);
  };
  const Initial = ({ e, onTryck }: { e: KunskapsElev; onTryck?: () => void }) => {
    const farg = e.kluster === null || e.litetUnderlag ? null : MOBIL_KLUSTER_FARG[e.kluster];
    return (
      <button type="button" className={`mbk-initial${farg === null ? ' ihalig' : ''}${namnSynliga && !anonymt ? ' namn' : ''}`} style={farg !== null ? { background: farg } : undefined}
        aria-label={`${visas(e.elev.id)}${e.kluster !== null ? `, ${KLUSTER_NAMN[e.kluster]}` : ''}`} aria-pressed={elevId === e.elev.id}
        onClick={onTryck ?? (() => { setElevId(e.elev.id); setFlik('elev'); })}>{visas(e.elev.id)}</button>
    );
  };
  const elev = (id: string) => k.elever.find((e) => e.elev.id === id);
  const insikt = kedjaInsikt(k, klassNamn);
  const a = k.andraKlassen;
  const valdElev = elevId === null ? undefined : elev(elevId);

  return (
    <section className="mb-kort kk mbk" aria-label="Kunskapskedjan">
      <div className="mb-kort-rubrik"><h2>Kunskapskedjan</h2></div>
      <div className="mbk-flikar" role="tablist" aria-label="Kunskapskedjan">
        {FLIKAR.map((f) => <button key={f.id} type="button" role="tab" aria-selected={flik === f.id} onClick={() => setFlik(f.id)}>{f.namn}</button>)}
      </div>

      {flik === 'klass' && (<>
        <p className="mbk-insikt">{insikt?.rubrik ?? 'Kedjan behöver en exit ticket och läxförhöret efter den.'}</p>
        <Kedja kompakt varden={[k.klass.lektion, k.klass.laxa, k.klass.minne]} jamforelse={a === null ? null : [a.kedja.lektion, a.kedja.laxa, a.kedja.minne]} typ="klass" namn={`Klass ${klassNamn}`} jamforelseNamn={a?.klassNamn} />
        {insikt !== null && <p className="mb-mut">{nb(insikt.stod)}</p>}
        {k.svarast.length > 0 && (<>
          <h3 className="mbk-rubrik">Begrepp att repetera</h3>
          <ul className="mbk-lista">{k.svarast.slice(0, 4).map((b) => <li key={b.text}><span>{b.text}</span><b>{pct(b.procent)}</b></li>)}</ul>
        </>)}
        {k.forvaxlas.length > 0 && (<>
          <h3 className="mbk-rubrik">Förväxlas</h3>
          <ul className="mbk-lista">{k.forvaxlas.slice(0, 3).map((x) => <li key={`${x.ratt}|${x.valt}`}><span>{x.ratt} {x.varandra === true ? '⇄' : '→'} {x.valt}</span><b>{x.antal}</b></li>)}</ul>
        </>)}
      </>)}

      {flik === 'lektioner' && (<>
        {k.infor !== null && (
          <div className="mbk-nasta">
            <b>Inför nästa lektion</b>
            <small className="mb-mut">bygger på {k.infor.lektion.prov}, {kedjaDatum(k.infor.lektion.datum)}</small>
            {k.infor.lektion.svagaste.length > 0 && <p>Starta med: {k.infor.lektion.svagaste.map((b) => `${b.text} (${pct(b.procent)})`).join(', ')}</p>}
            <small className="mb-mut">Extra startstöd — under 70 %</small>
            <div className="mbk-initialer">{k.infor.lektion.underIds.map(elev).filter((e): e is KunskapsElev => e !== undefined).map((e) => <Initial key={e.elev.id} e={e} />)}{k.infor.lektion.underIds.length === 0 && <span className="mb-mut">Ingen</span>}</div>
            <small className="mb-mut">Kan utmanas — alla rätt</small>
            <div className="mbk-initialer">{k.infor.lektion.fullaIds.map(elev).filter((e): e is KunskapsElev => e !== undefined).map((e) => <Initial key={e.elev.id} e={e} />)}{k.infor.lektion.fullaIds.length === 0 && <span className="mb-mut">Ingen</span>}</div>
          </div>
        )}
        {k.lektioner.length === 0 ? <p className="mb-mut">Inga exit tickets här.</p> : (
          <ul className="mbk-lektioner">{[...k.lektioner].reverse().slice(0, 8).map((l) => {
            const [u, m, h] = l.fordelning; const n = Math.max(1, u + m + h);
            const oppen = oppenLektion === l.nyckel;
            return (
              <li key={l.nyckel}>
                <button type="button" className="mbk-lektion" aria-expanded={oppen} onClick={() => setOppenLektion(oppen ? null : l.nyckel)}>
                  <span className="mbk-lk-topp"><span>{kedjaDatum(l.datum)} · {l.prov}</span><b>{pct(l.snitt)}</b></span>
                  <span className="kk-fordelning" aria-label={`${u} under 70 %, ${m} mellan 70 och 89 %, ${h} på 90 % eller mer`}>
                    <span style={{ width: `${(u / n) * 100}%`, background: '#C4463A' }} /><span style={{ width: `${(m / n) * 100}%`, background: '#E3B04B' }} /><span style={{ width: `${(h / n) * 100}%`, background: '#2D8A57' }} /></span>
                  <span className="mbk-badges">
                    {l.niva !== null && <span className={`kk-badge ${l.niva}`}>{LEKTIONSNIVA_NAMN[l.niva]}</span>}
                    {l.jamfort !== null && <span className={`kk-badge ${l.jamfort}`}>{JAMFORT_NAMN[l.jamfort]} ({pe(l.index)})</span>}
                    {l.nastaGang !== null && <span className="mb-mut">nästa gång {pct(l.nastaGang.laxa)}</span>}
                  </span>
                </button>
                {oppen && (
                  <div className="mbk-lk-detalj">
                    {l.svagaste.length > 0 && <p>Svagast: {l.svagaste.map((b) => `${b.text} ${pct(b.procent)}`).join(', ')}</p>}
                    <small className="mb-mut">{u} under 70 %, {m} mellan 70 och 89 %, {h} på 90 % eller mer{l.andraKlassen !== null ? ` · ${l.andraKlassen.klassNamn}: ${pct(l.andraKlassen.snitt)}` : ''}</small>
                    <div className="mbk-initialer">{l.underIds.map(elev).filter((e): e is KunskapsElev => e !== undefined).map((e) => <Initial key={e.elev.id} e={e} />)}</div>
                  </div>
                )}
              </li>
            );
          })}</ul>
        )}
        <small className="mb-mut">Mycket bra = alla minst 70 %. Utmärkt = mer än hälften 90 % eller mer och ingen under 70 %. Jämfört med vanligt = elevernas resultat mot deras eget snitt.</small>
      </>)}

      {flik === 'elev' && (<>
        <div className="mbk-initialer mbk-elevrad" role="list" aria-label="Elever">{k.elever.map((e) => <Initial key={e.elev.id} e={e} onTryck={() => setElevId(e.elev.id)} />)}</div>
        {valdElev === undefined ? <p className="mb-mut">Tryck på initialerna för att se elevens kedja.</p> : (<>
          <div className="mbk-elevtopp">
            <b>{visas(valdElev.elev.id)}</b>
            {valdElev.kluster !== null && <span className="kk-etikett" style={{ background: MOBIL_KLUSTER_FARG[valdElev.kluster] }}>{KLUSTER_NAMN[valdElev.kluster]}</span>}
            <small className="mb-mut">Läxförhör {pct(valdElev.laxforhor.snitt)} · exit {pct(valdElev.exit.snitt)} · {valdElev.laxforhor.antal} + {valdElev.exit.antal} förhör</small>
          </div>
          <Kedja kompakt varden={[valdElev.kedja.lektion, valdElev.kedja.laxa, valdElev.kedja.minne]} jamforelse={[k.klass.lektion, k.klass.laxa, k.klass.minne]} typ="elev" namn={visas(valdElev.elev.id)} jamforelseNamn="Klassen" />
          <div className="kk-chips">{valdElev.monster.map((m) => <span key={m.text} className={`kk-chip ${m.ton === 'neutral' ? '' : m.ton}`}>{nb(m.text)}</span>)}</div>
          {valdElev.fokus.map((f) => (
            <div key={f.rubrik} className="kk-fokuskort mbk-fokus"><h4>{f.rubrik}</h4><p>{nb(f.underlag)}</p><small className="mb-mut">{f.lararen} Följs upp: {f.foljsUpp.charAt(0).toLowerCase() + f.foljsUpp.slice(1)}</small></div>
          ))}
          <h3 className="mbk-rubrik">Begreppen</h3>
          <div className="mbk-begrepp">{k.grupper.map((g, gi) => {
            const egna = k.begrepp.map((b, i) => ({ b, st: valdElev.begrepp[i] ?? 'o' })).filter((x) => x.b.grupp === gi);
            if (egna.length === 0) return null;
            const antal: Record<BegreppStatus, number> = { r: 0, f: 0, t: 0, o: 0 };
            for (const x of egna) antal[x.st] += 1;
            const inteRatt = egna.filter((x) => x.st !== 'r');
            return (
              <div key={`${g.amneId ?? ''}|${g.kod}`} className="mbk-bgrupp">
                <span className="mbk-bgrupp-topp"><b>{g.kod}</b><span>{g.namn}</span><small>{antal.r}/{egna.length}</small></span>
                <span className="kk-segment" aria-hidden="true">{(['r', 't', 'f', 'o'] as BegreppStatus[]).map((st) => antal[st] > 0 ? <span key={st} style={{ width: `${(antal[st] / egna.length) * 100}%`, background: STATUS_FARG[st] }} /> : null)}</span>
                {inteRatt.length > 0 && <span className="kk-tiles">{inteRatt.map((x) => <span key={x.b.nyckel} className={`kk-tile ${x.st}`} title={STATUS_TEXT[x.st]}>{x.b.text}</span>)}</span>}
              </div>
            );
          })}</div>
          <div className="kk-forklaring">{(['f', 't', 'o'] as BegreppStatus[]).map((st) => <span key={st} className={`kk-tile ${st}`}>{STATUS_TEXT[st]}</span>)}</div>
        </>)}
      </>)}

      {besked !== '' && <p className="mb-varning" role="status">{besked}</p>}
      {(flik !== 'klass') && (anonymt
        ? <small className="mb-mut">Anonymt läge: bara beteckningar visas.</small>
        : namnSynliga
          ? <button type="button" className="mb-knapp sek" title="Visa bara initialerna igen" onClick={() => setNamnSynliga(false)}>Dölj namnen</button>
          : <button type="button" className="mb-knapp sek" title="Visar elevernas förnamn efter att fingeravtrycket har bekräftats" onClick={() => { void visaNamn(); }}>🔒 Visa namn</button>)}
    </section>
  );
}
