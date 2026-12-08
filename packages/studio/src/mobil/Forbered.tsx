/**
 * Del 313 · Mobilens Översikt: veckans förberedelser måndag–fredag — gruppernas material, filmer och eget arbete,
 * elevernas egna planer, tiderna i studion och anpassningarna. Eleverna står med initialer (eller som antal när
 * initialerna är dolda). Kryssen sparas i telefonen.
 */
import { useEffect, useMemo, useState } from 'react';
import { FORBERED_TYP_NAMN, antalForberedelser, forberedVecka, isoVecka, veckansForberedelser, type ForberedPunkt, type Struktur } from '@planner/kernel';
import { lasInstallning, sparaInstallning } from '../store.js';

const DAG = ['Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag'];
const NYCKEL = 'cp.mobil.forberett';
const kort = (datum: string) => `${Number(datum.slice(8, 10))}/${Number(datum.slice(5, 7))}`;

// Del 317 · Kryssen delas mellan Förbered-listan och kortet Skriv ut — kryssar man utskriften på det ena syns det på det andra
const kryssLyssnare = new Set<() => void>();
function lasKryss(): string[] { const v = lasInstallning<unknown>(NYCKEL, []); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; }
/** Del 317 · De kryssade punkterna (sparade i telefonen) och en funktion som kryssar i eller ur. */
export function useForberett(): [string[], (n: string) => void] {
  const [kryss, setKryss] = useState<string[]>(lasKryss);
  useEffect(() => { const cb = () => setKryss(lasKryss()); kryssLyssnare.add(cb); return () => { kryssLyssnare.delete(cb); }; }, []);
  const vaxla = (n: string) => {
    const f = lasKryss();
    sparaInstallning(NYCKEL, (f.includes(n) ? f.filter((x) => x !== n) : [...f, n]).slice(-400));
    for (const cb of kryssLyssnare) cb();
  };
  return [kryss, vaxla];
}

function Vem({ p, visaNamn }: { p: ForberedPunkt; visaNamn: boolean }) {
  if (p.typ === 'utskrift') return null;
  if (p.grupp !== null) return <b>{p.grupp}</b>;
  if (!visaNamn) return <b>{p.elever.length} {p.elever.length === 1 ? 'elev' : 'elever'}</b>;
  return <span className="mb-forbered-ini">{p.elever.map((e) => <i key={e.elevId}>{e.initialer}</i>)}</span>;
}

export function Forbered({ s, skolarId, idag, visaNamn }: { s: Struktur; skolarId: string; idag: string; visaNamn: boolean }) {
  const mandag = forberedVecka(idag);
  const dagar = useMemo(() => veckansForberedelser(s, skolarId, mandag, idag), [s, skolarId, mandag, idag]);
  const [oppen, setOppen] = useState(false);
  const [kryss, vaxla] = useForberett();
  const antal = dagar.reduce((n, d) => n + antalForberedelser(d), 0);
  if (antal === 0) return null;
  const kvar = dagar.reduce((n, d) => n + d.pass.reduce((m, p) => m + p.punkter.filter((x) => !kryss.includes(x.nyckel)).length, 0), 0);
  return (
    <section className={`mb-startstod mb-risklista mb-forbered${oppen ? ' oppen' : ''}`} aria-label="Förbered i veckan">
      <button type="button" className="mb-risk-vaxla" aria-expanded={oppen} title={oppen ? 'Dölj listan' : 'Visa det som ska ordnas inför veckans lektioner: utskrifter, material, filmer, egna planer, studiotider och anpassningar'} onClick={() => setOppen(!oppen)}>
        <span><b>Förbered · vecka {isoVecka(mandag)}</b><small>{kvar === 0 ? 'allt är ordnat' : `${kvar} av ${antal} kvar`}</small></span>
        <i aria-hidden="true">{oppen ? '▾' : '▸'}</i>
      </button>
      {oppen && (
        <div className="mb-risk-rulla">
          {dagar.map((d, i) => {
            const pass = d.pass.filter((p) => p.punkter.length > 0);
            if (pass.length === 0) return null;
            return (
              <div key={d.datum} className={`mb-forbered-dag${d.datum === idag ? ' idag' : ''}`} role="group" aria-label={`${DAG[i]} ${kort(d.datum)}`}>
                <h3>{DAG[i]} <small>{kort(d.datum)}</small></h3>
                {pass.map((p) => (
                  <div key={p.nyckel} className="mb-forbered-pass">
                    <b>{p.start} {p.klassNamn} {p.amnesNamn}</b><small>{p.lektion}</small>
                    <ul>
                      {p.punkter.map((x) => (
                        <li key={x.nyckel} className={kryss.includes(x.nyckel) ? 'kryssad' : undefined}>
                          <input type="checkbox" className="mb-anp-kryss" checked={kryss.includes(x.nyckel)} aria-label={`Ordnat: ${FORBERED_TYP_NAMN[x.typ]}${x.grupp !== null ? ` ${x.grupp}` : ''} · ${p.start} ${p.amnesNamn}`} onChange={() => vaxla(x.nyckel)} />
                          <span><span className={`mb-forbered-typ typ-${x.typ}`}>{FORBERED_TYP_NAMN[x.typ]}</span> <Vem p={x} visaNamn={visaNamn} />{x.text !== '' && <em>{x.text}</em>}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            );
          })}
          <small className="mb-startstod-hjalp">Kryssa när det är ordnat — krysset sparas i telefonen. Material, film och egna planer skrivs i webbappen under 👥 Grupper eller på lektionen.</small>
        </div>
      )}
    </section>
  );
}
