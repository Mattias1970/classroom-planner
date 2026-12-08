/**
 * Del 317 · Utskrifterna i mobilen (och därmed i Android-appen): det som ska skrivas ut före lektionerna i dag och
 * nästa lektionsdag — startuppgiften med antal ex av varje version (grön till stödgruppen och Riskzon, blå till
 * klassen, röd till högre nivå) och gruppernas material. Morgonens påminnelse (`utskriftLarm`) öppnar kortet.
 *
 * Krysset ”utskrivet” delas med Förbered-listan. Filerna öppnas på github.com — i Android-appen i webbläsaren, där
 * du är inloggad på GitHub och kan skriva ut.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  START_NIVAER, START_NIVA_NAMN, START_NIVA_PRICK, dagensUtskrifter, startuppgiftensFiler,
  type MobilStartuppgift, type Struktur, type UtskriftPass,
} from '@planner/kernel';
import { startuppgiftLank, useStartuppgiftsFiler } from '../materialarkiv.js';
import { useForberett } from './Forbered.js';

const DAGNAMN = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag'];
const dagText = (datum: string, idag: string) => (datum === idag ? 'I dag' : `${DAGNAMN[new Date(`${datum}T12:00:00Z`).getUTCDay()].replace(/^./, (c) => c.toUpperCase())} ${Number(datum.slice(8, 10))}/${Number(datum.slice(5, 7))}`);
/** Samma nyckel som Förbered-listans punkt för utskriften, så att krysset gäller båda. */
export const utskriftKryssNyckel = (p: Pick<UtskriftPass, 'passNyckel'>, su: Pick<MobilStartuppgift, 'namn'>) => `${p.passNyckel}|utskrift|${su.namn}`;

/** Versionerna med antal ex: '🟢 Grön 3 · 🔵 Blå 20 · 🔴 Röd 4' (versioner utan elever står inte med). */
export function versionerText(su: Pick<MobilStartuppgift, 'antal'>): string {
  return START_NIVAER.filter((n) => su.antal[n] > 0).map((n) => `${START_NIVA_PRICK[n]} ${START_NIVA_NAMN[n]} ${su.antal[n]}`).join(' · ');
}

function Lankar({ su }: { su: MobilStartuppgift }) {
  const material = useStartuppgiftsFiler();
  const filer = startuppgiftensFiler(su.namn, su.bokId, material.filer);
  const lankar = START_NIVAER.filter((n) => su.antal[n] > 0).map((n) => ({ n, fil: filer.uppgift[n] ?? filer.gemensamma.find((f) => !f.facit) ?? null }));
  if (!material.konfig) return null;
  return (
    <span className="mb-utskrift-filer">
      {lankar.map(({ n, fil }) => fil !== null
        ? <a key={n} href={startuppgiftLank(fil)} target="_blank" rel="noreferrer" title={`Öppna ${fil.filnamn} på GitHub och skriv ut ${su.antal[n]} ex`}>{START_NIVA_PRICK[n]} Öppna {START_NIVA_NAMN[n].toLowerCase()}</a>
        : <span key={n} className="mb-utskrift-saknas">{START_NIVA_PRICK[n]} {START_NIVA_NAMN[n].toLowerCase()} saknas i datarepot</span>)}
    </span>
  );
}

export function UtskriftKort({ s, skolarId, idag, tid, nastaDag, oppna }: {
  s: Struktur; skolarId: string; idag: string; tid: string;
  /** Nästa dag med lektioner efter i dag, eller null. */
  nastaDag: string | null;
  /** Ändras när morgonens påminnelse har öppnat appen: kortet fälls ut och visas. */
  oppna?: number;
}) {
  const dagar = useMemo(() => {
    if (skolarId === '') return [];
    const ut: Array<{ datum: string; pass: UtskriftPass[] }> = [];
    // I dag bara lektioner som inte har börjat — det som redan har varit behöver inte skrivas ut
    const iDag = dagensUtskrifter(s, skolarId, idag, idag).filter((p) => p.start > tid);
    if (iDag.length > 0) ut.push({ datum: idag, pass: iDag });
    if (nastaDag !== null) { const nasta = dagensUtskrifter(s, skolarId, nastaDag, idag); if (nasta.length > 0) ut.push({ datum: nastaDag, pass: nasta }); }
    return ut;
  }, [s, skolarId, idag, tid, nastaDag]);
  const [kryss, vaxla] = useForberett();
  const [oppen, setOppen] = useState(false);
  const yta = useRef<HTMLElement>(null);
  useEffect(() => {
    if (oppna === undefined || oppna === 0) return;
    setOppen(true);
    yta.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  }, [oppna]);
  const allaSu = dagar.flatMap((d) => d.pass.filter((p) => p.startuppgift !== null));
  if (dagar.length === 0) return null;
  const kvar = allaSu.filter((p) => !kryss.includes(utskriftKryssNyckel(p, p.startuppgift!))).length;
  return (
    <section ref={yta} className={`mb-startstod mb-risklista mb-utskrift${oppen ? ' oppen' : ''}`} aria-label="Skriv ut">
      <button type="button" className="mb-risk-vaxla" aria-expanded={oppen} title={oppen ? 'Dölj listan' : 'Visa vad som ska skrivas ut före lektionerna: startuppgifterna med antal ex per version och gruppernas material'} onClick={() => setOppen(!oppen)}>
        <span><b>🖨 Skriv ut före lektionerna</b><small>{allaSu.length === 0 ? 'material att förbereda' : kvar === 0 ? 'allt är utskrivet' : `${kvar} av ${allaSu.length} startuppgifter kvar`}</small></span>
        <i aria-hidden="true">{oppen ? '▾' : '▸'}</i>
      </button>
      {oppen && (
        <div className="mb-risk-rulla">
          {dagar.map((d) => (
            <div key={d.datum} className="mb-forbered-dag" role="group" aria-label={`Utskrifter ${dagText(d.datum, idag).toLowerCase()}`}>
              <h3>{dagText(d.datum, idag)}</h3>
              {d.pass.map((p) => (
                <div key={p.passNyckel} className="mb-forbered-pass">
                  <b>{p.start} {p.klassNamn} {p.amnesNamn}</b><small>{p.lektion}</small>
                  <ul>
                    {p.startuppgift !== null && (() => {
                      const su = p.startuppgift;
                      const n = utskriftKryssNyckel(p, su);
                      return (
                        <li className={kryss.includes(n) ? 'kryssad' : undefined}>
                          <input type="checkbox" className="mb-anp-kryss" checked={kryss.includes(n)} aria-label={`Utskrivet: ${su.namn} · ${p.start} ${p.amnesNamn}`} onChange={() => vaxla(n)} />
                          <span><b>{su.namn}</b><em>{versionerText(su)}</em><Lankar su={su} /></span>
                        </li>
                      );
                    })()}
                    {p.material.map((m) => <li key={m.grupp} className="mb-utskrift-material"><span aria-hidden="true">📎</span><span><b>{m.grupp}</b><em>Material: {m.text}</em></span></li>)}
                  </ul>
                </div>
              ))}
            </div>
          ))}
          <small className="mb-startstod-hjalp">🟢 grön till stödgruppen och Riskzon · 🔵 blå till klassen · 🔴 röd till högre nivå. Kryssa när det är utskrivet — krysset sparas i telefonen. Filerna öppnas på GitHub; startuppgifterna laddas upp från lektionssidan i webbappen.</small>
        </div>
      )}
    </section>
  );
}

/** Del 317 · Startuppgiften på lektionen: vilka som får vilken version. Under lektionstid bara antalet (initialerna står under Support). */
export function StartuppgiftLarm({ su, visaNamn, lektionstid }: { su: MobilStartuppgift; visaNamn: boolean; lektionstid: boolean }) {
  const initialer = (xs: Array<{ initialer: string }>) => xs.map((e) => e.initialer).join(', ');
  return (
    <section className="mb-kort mb-startuppgift" aria-label="Startuppgift">
      <h2>🖨 Startuppgift · {su.namn}</h2>
      <ul className="mb-startuppgift-lista">
        {su.antal.gron > 0 && <li><span className="mb-niva gron">{START_NIVA_PRICK.gron} Grön {su.antal.gron}</span>{visaNamn && !lektionstid ? <span>{initialer(su.elever.gron)}</span> : <span className="mb-mut">stödgruppen och Riskzon</span>}</li>}
        {su.antal.bla > 0 && <li><span className="mb-niva bla">{START_NIVA_PRICK.bla} Blå {su.antal.bla}</span><span className="mb-mut">{su.antal.gron + su.antal.rod > 0 ? 'övriga i klassen' : 'hela klassen'}</span></li>}
        {su.antal.rod > 0 && <li><span className="mb-niva rod">{START_NIVA_PRICK.rod} Röd {su.antal.rod}</span>{visaNamn && !lektionstid ? <span>{initialer(su.elever.rod)}</span> : <span className="mb-mut">högre nivå</span>}</li>}
      </ul>
    </section>
  );
}
