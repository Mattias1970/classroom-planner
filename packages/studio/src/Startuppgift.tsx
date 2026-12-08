/**
 * Del 316 · Startuppgiften på lektionssidan: vilken startuppgift lektionen har (ur planeringens lektionsnummer eller
 * lärarens val), de tre versionerna i datarepot — grön till stödgruppen och Riskzon, blå till klassen, röd till
 * högre nivå — att öppna, ladda ner och skriva ut, hur många ex av varje som behövs, och uppladdning av nya filer.
 */
import { useMemo, useState } from 'react';
import {
  INGEN_STARTUPPGIFT, START_NIVAER, START_NIVA_NAMN, START_NIVA_PRICK, START_NIVA_VEM, amnesPlanFor, lektionensStartuppgift, sattStartuppgift, startuppgiftAntal, startuppgiftMapp,
  startuppgiftNamn, startuppgiftensFiler,
  type StartuppgiftFil, type Struktur,
} from '@planner/kernel';
import { githubLank, lasGitHubConfig } from './github.js';
import { laddaUppStartuppgifter, oppnaStartuppgift, uppladdadText, useStartuppgiftsFiler } from './materialarkiv.js';
import { lasStruktur } from './store.js';

const ex = (n: number) => `${n} ex`;

/** Knapparna för en fil: öppna (pdf) och ladda ner. */
function FilKnappar({ fil, etikett, meddela }: { fil: StartuppgiftFil; etikett: string; meddela: (m: string) => void }) {
  const [vantar, setVantar] = useState(false);
  const kor = (satt: 'oppna' | 'ladda') => {
    setVantar(true);
    oppnaStartuppgift(fil, satt).catch((e: unknown) => meddela(`✗ ${fil.filnamn}: ${e instanceof Error ? e.message : String(e)}`)).finally(() => setVantar(false));
  };
  return (
    <span className="su-filknappar">
      {fil.typ === 'pdf' && <button type="button" className="btn sm" disabled={vantar} aria-label={`Öppna ${etikett}`} title={`Öppna ${fil.filnamn} i en ny flik — därifrån skriver du ut`} onClick={() => kor('oppna')}>📄 Öppna</button>}
      <button type="button" className="btn sec sm" disabled={vantar} aria-label={`Ladda ner ${etikett}`} title={`Ladda ner ${fil.filnamn}`} onClick={() => kor('ladda')}>⬇</button>
    </span>
  );
}

export function StartuppgiftPaLektion({ s, amneId, index, idag, kor, meddela }: {
  s: Struktur; amneId: string; index: number; idag: string;
  kor: (fn: () => Struktur, m: string) => void;
  meddela: (m: string) => void;
}) {
  const st = useMemo(() => lektionensStartuppgift(s, amneId, index, idag), [s, amneId, index, idag]);
  const material = useStartuppgiftsFiler();
  const [laddarUpp, setLaddarUpp] = useState(false);
  const rad = useMemo(() => amnesPlanFor(s, amneId, idag, false)?.a[index], [s, amneId, idag, index]);
  const antal = useMemo(() => startuppgiftAntal(s, amneId, rad?.datum ?? idag), [s, amneId, rad?.datum, idag]);
  if (st === null) return null;
  const filer = st.namn === null ? null : startuppgiftensFiler(st.namn, st.bokId, material.filer);
  // Ämnen utan startuppgifter (NO) visar ingenting förrän det finns filer till lektionen
  if (!st.vantas && st.kalla === 'planering' && filer?.finns !== true) return null;

  // Andra startuppgifter i kapitlet att välja bland (lektionsnumren som finns i datarepot)
  const iKapitlet = [...new Set(material.filer.filter((f) => f.kapitel === st.kapitel && (f.bokId === null || f.bokId === st.bokId)).map((f) => f.lektion))].sort((a, b) => a - b);
  const valbara = [...new Set([st.lektion, ...iKapitlet])].sort((a, b) => a - b).map((n) => startuppgiftNamn(st.kapitel, n));
  const valt = st.kalla === 'ingen' ? INGEN_STARTUPPGIFT : st.kalla === 'larare' ? st.namn! : '';
  const mapp = startuppgiftMapp(st.bokId, st.kapitel);

  return (
    <section className="ls-sektion ls-startuppgift" aria-label="Startuppgift">
      <div className="ls-sek-rubrik">🖨 STARTUPPGIFT{st.namn !== null && <> — <span className="su-namn">{st.namn}</span></>}
        {st.kalla === 'larare' && <span className="su-kalla" title="Du har valt startuppgiften för lektionen själv">vald</span>}</div>
      <div className="rad no-print" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label className="small">Startuppgift<br />
          <select aria-label="Lektionens startuppgift" title="Vilken startuppgift lektionen har. Förvalt är lektionens nummer i kapitlet enligt planeringen — välj en annan om numren har flyttats, eller ingen" value={valt}
            onChange={(e) => {
              const v = e.target.value;
              const r = sattStartuppgift(lasStruktur(), amneId, st.nyckel, v === '' ? null : v);
              kor(() => r, v === '' ? `Lektionen följer planeringen: ${startuppgiftNamn(st.kapitel, st.lektion)}.` : v === INGEN_STARTUPPGIFT ? 'Lektionen har ingen startuppgift.' : `Lektionen har startuppgiften ${v}.`);
            }}>
            <option value="">{startuppgiftNamn(st.kapitel, st.lektion)} (planeringen)</option>
            {valbara.filter((n) => n !== startuppgiftNamn(st.kapitel, st.lektion)).map((n) => <option key={n} value={n}>{n}</option>)}
            <option value={INGEN_STARTUPPGIFT}>Ingen startuppgift</option>
          </select></label>
        <label className={`btn sec sm file-btn${laddarUpp ? ' disabled' : ''}`} title={`Ladda upp startuppgifter till datarepot (${mapp}/). Filnamnet avgör lektionen och versionen, t.ex. ”${st.namn ?? startuppgiftNamn(st.kapitel, st.lektion)} - grön.pdf” och ”… - grön facit.pdf”. Flera filer går bra`}>
          ⬆ Ladda upp
          <input type="file" multiple accept=".pdf,.docx" hidden aria-label="Ladda upp startuppgifter" disabled={laddarUpp || !material.konfig} onChange={(e) => {
            const valda = [...(e.target.files ?? [])];
            e.currentTarget.value = '';
            if (valda.length === 0) return;
            setLaddarUpp(true);
            laddaUppStartuppgifter(valda, st.bokId).then((u) => meddela(uppladdadText(u))).catch((err: unknown) => meddela(`✗ ${err instanceof Error ? err.message : String(err)}`)).finally(() => setLaddarUpp(false));
          }} />
        </label>
        <button type="button" className="btn sec sm" disabled={material.laddar || !material.konfig} title="Hämta listan över startuppgifter i datarepot igen" onClick={material.uppdatera}>{material.laddar ? '⟳ Hämtar…' : '⟳'}</button>
        {material.konfig && <a className="small" href={githubLank(lasGitHubConfig(), mapp)} target="_blank" rel="noreferrer" title="Kapitlets mapp med startuppgifter på github.com">Mappen på GitHub ↗</a>}
      </div>
      {!material.konfig && <p className="small muted">Fyll i ☁ Datarepo (GitHub), så visas startuppgifterna här och kan sparas i datarepot.</p>}
      {material.fel !== null && <p className="small status warn" role="alert">✗ Listan kunde inte hämtas: {material.fel}</p>}

      {st.namn !== null && filer !== null && (
        <>
          <p className="small su-skrivut" aria-label="Skriv ut före lektionen"><b>Skriv ut före lektionen:</b> {START_NIVAER.filter((n) => antal.antal[n] > 0).map((n) => `${START_NIVA_PRICK[n]} ${START_NIVA_NAMN[n]} ${ex(antal.antal[n])}`).join(' · ') || '—'}</p>
          <table className="tbl small su-tabell" aria-label="Startuppgiftens versioner">
            <thead><tr><th>Version</th><th>Till</th><th>Ex</th><th>Uppgifter</th><th>Facit</th></tr></thead>
            <tbody>
              {START_NIVAER.map((n) => {
                const uppg = filer.uppgift[n] ?? filer.gemensamma.find((f) => !f.facit) ?? null;
                const facit = filer.facit[n] ?? filer.gemensamma.find((f) => f.facit) ?? null;
                return (
                  <tr key={n} className={`su-${n}`}>
                    <td><span aria-hidden="true">{START_NIVA_PRICK[n]}</span> {START_NIVA_NAMN[n]}</td>
                    <td>{START_NIVA_VEM[n]}</td>
                    <td>{antal.antal[n]}</td>
                    <td>{uppg !== null ? <FilKnappar fil={uppg} etikett={`${START_NIVA_NAMN[n].toLowerCase()} startuppgift`} meddela={meddela} /> : <span className={st.vantas && antal.antal[n] > 0 ? 'su-saknas' : 'muted'}>saknas i datarepot</span>}</td>
                    <td>{facit !== null ? <FilKnappar fil={facit} etikett={`${START_NIVA_NAMN[n].toLowerCase()} facit`} meddela={meddela} /> : <span className="muted">—</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!filer.finns && material.konfig && !material.laddar && <p className="small muted">Inga filer för {st.namn} i datarepot än. Ladda upp dem med ⬆ — namnet ska börja ”{st.namn}”.</p>}
        </>
      )}
    </section>
  );
}
