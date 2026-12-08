/**
 * Del 313 · Veckans förberedelser på Översikt: det som ska ordnas inför lektionerna måndag–fredag — gruppernas
 * material, filmer och eget arbete, elevernas egna planer, tiderna i studion och anpassningarna som gäller.
 * Kryssen (”ordnat”) sparas i den här webbläsaren.
 */
import { useMemo, useState } from 'react';
import { FORBERED_TYP_NAMN, antalForberedelser, forberedVecka, isoVecka, kortDatum, plusDagar, veckansForberedelser, type ForberedPunkt, type Struktur } from '@planner/kernel';
import { Kort } from './Skal.js';

const DAG = ['Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag'];
const NYCKEL = 'cp.forberett';
const lasKryss = (): string[] => { try { const v: unknown = JSON.parse(localStorage.getItem(NYCKEL) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } };

/** Vem punkten gäller: gruppens namn, eller elevernas namn. */
export const forberedVem = (p: ForberedPunkt): string => p.grupp ?? p.elever.map((e) => e.namn).join(', ');

export function Forberedelser({ s, skolarId, klassIds, idag }: { s: Struktur; skolarId: string; klassIds: string[]; idag: string }) {
  const [mandag, setMandag] = useState(() => forberedVecka(idag));
  const [kryss, setKryssRa] = useState<string[]>(lasKryss);
  const [bara, setBara] = useState(true);
  const vaxla = (n: string) => {
    const ny = kryss.includes(n) ? kryss.filter((x) => x !== n) : [...kryss, n];
    setKryssRa(ny);
    try { localStorage.setItem(NYCKEL, JSON.stringify(ny.slice(-400))); } catch { /* utan lagring gäller kryssen tills sidan laddas om */ }
  };
  const dagar = useMemo(() => veckansForberedelser(s, skolarId, mandag, idag).map((d) => ({ ...d, pass: d.pass.filter((p) => klassIds.length === 0 || klassIds.includes(p.klassId)) })), [s, skolarId, mandag, idag, klassIds.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const antal = dagar.reduce((n, d) => n + antalForberedelser(d), 0);
  const kvar = dagar.reduce((n, d) => n + d.pass.reduce((m, p) => m + p.punkter.filter((x) => !kryss.includes(x.nyckel)).length, 0), 0);
  return (
    <Kort className="v3-forbered" rubrik="🧰 Veckans förberedelser" under={`vecka ${isoVecka(mandag)} · ${kortDatum(mandag)}–${kortDatum(plusDagar(mandag, 4))} · ${antal === 0 ? 'inget särskilt att ordna' : `${kvar} av ${antal} kvar att ordna`}`}
      hoger={(
        <span className="rad" style={{ gap: 6 }}>
          <label className="small" title="Visa bara lektionerna som har något att förbereda"><input type="checkbox" aria-label="Visa bara lektioner med förberedelser" checked={bara} onChange={(e) => setBara(e.target.checked)} /> bara med förberedelser</label>
          <button className="btn sec sm" aria-label="Föregående vecka" title="Visa veckan före" onClick={() => setMandag(plusDagar(mandag, -7))}>‹</button>
          <button className="btn sec sm" title="Visa veckan som förbereds nu" disabled={mandag === forberedVecka(idag)} onClick={() => setMandag(forberedVecka(idag))}>Den här veckan</button>
          <button className="btn sec sm" aria-label="Nästa vecka" title="Visa veckan efter" onClick={() => setMandag(plusDagar(mandag, 7))}>›</button>
        </span>
      )}>
      <div className="v3-forbered-dagar" role="list" aria-label="Förberedelser måndag till fredag">
        {dagar.map((d, i) => {
          const pass = d.pass.filter((p) => !bara || p.punkter.length > 0);
          return (
            <div key={d.datum} role="listitem" className={`v3-forbered-dag${d.datum === idag ? ' idag' : ''}`} aria-label={`${DAG[i]} ${kortDatum(d.datum)}`}>
              <b>{DAG[i]} <small className="muted">{Number(d.datum.slice(8, 10))}/{Number(d.datum.slice(5, 7))}</small></b>
              {pass.length === 0 && <p className="muted small">{d.pass.length === 0 ? 'Inga lektioner.' : 'Inget särskilt att ordna.'}</p>}
              {pass.map((p) => (
                <div key={p.nyckel} className="v3-forbered-pass">
                  <span className="small"><b>{p.start} {p.amnesNamn} {p.klassNamn}</b> · {p.lektion}</span>
                  {p.punkter.length > 0 && (
                    <ul>
                      {p.punkter.map((x) => (
                        <li key={x.nyckel} className={kryss.includes(x.nyckel) ? 'klar' : undefined}>
                          <label title="Kryssa när det är ordnat — krysset sparas i den här webbläsaren">
                            <input type="checkbox" aria-label={`Ordnat: ${FORBERED_TYP_NAMN[x.typ]}${x.typ === 'utskrift' ? '' : ` ${forberedVem(x)}`} · ${p.start} ${p.amnesNamn}`} checked={kryss.includes(x.nyckel)} onChange={() => vaxla(x.nyckel)} />
                            {/* Del 317 · utskriften gäller ingen elev — där står bara vad som ska skrivas ut */}
                            <span className={`v3-forbered-typ typ-${x.typ}`}>{FORBERED_TYP_NAMN[x.typ]}</span> {x.typ === 'utskrift' ? x.text : <><b>{forberedVem(x)}</b>{x.text !== '' ? ` · ${x.text}` : ''}</>}
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </Kort>
  );
}
