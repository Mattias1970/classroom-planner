/**
 * Del 324 · Facit per kurs. En knapp i ämnets planering (bredvid 🧰 Planeringsverktyg) fäller ut bokens kapitel och
 * delkapitel; på varje rad laddar läraren upp facit som pdf — till delkapitlets frågor (matematik: uppgifter), till
 * hela kapitlet eller till en laboration. Filerna sparas i datarepot (`material/facit/<bok-id>/kap<N>/`) och får
 * sitt namn av appen. Facit används när inlämningarna i Teams jämförs och för kort återkoppling till eleven.
 */
import { useMemo, useState } from 'react';
import { FACIT_TYP_NAMN, facitFilnamn, facitMapp, facitOversikt, facitTypFor, type Bok, type FacitFil, type FacitMal } from '@planner/kernel';
import { githubLank, lasGitHubConfig } from './github.js';
import { laddaUppFacit, oppnaFacit, useFacitFiler } from './materialarkiv.js';
import { lasInstallning, sparaInstallning } from './store.js';

type Meddela = (m: string) => void;
const felText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** En rad: vad facit gäller, filen om den finns (öppna, ladda ner) och uppladdning (eller byte) av pdf. */
function FacitRad({ etikett, mal, fil, not, bokId, konfig, meddela }: {
  etikett: string; mal: FacitMal; fil: FacitFil | null; not?: string; bokId: string; konfig: boolean; meddela: Meddela;
}) {
  const [vantar, setVantar] = useState(false);
  const namn = facitFilnamn(mal);
  const oppna = (satt: 'oppna' | 'ladda') => {
    if (fil === null) return;
    setVantar(true);
    oppnaFacit(fil, satt).catch((e: unknown) => meddela(`✗ ${fil.filnamn}: ${felText(e)}`)).finally(() => setVantar(false));
  };
  return (
    <tr className={fil !== null ? 'facit-finns' : ''}>
      <th scope="row">{etikett}</th>
      <td>
        {fil !== null
          ? <span className="su-filknappar">
              <span className="facit-ok" title={fil.sokvag}>✓ {fil.filnamn}</span>
              <button type="button" className="btn sm" disabled={vantar} aria-label={`Öppna facit ${etikett}`} title={`Öppna ${fil.filnamn} i en ny flik`} onClick={() => oppna('oppna')}>📄 Öppna</button>
              <button type="button" className="btn sec sm" disabled={vantar} aria-label={`Ladda ner facit ${etikett}`} title={`Ladda ner ${fil.filnamn}`} onClick={() => oppna('ladda')}>⬇</button>
            </span>
          : <span className="muted">{not ?? 'inget facit än'}</span>}
      </td>
      <td>
        <label className={`btn sec sm file-btn${vantar || !konfig ? ' disabled' : ''}`}
          title={`${fil !== null ? 'Byt facit' : 'Ladda upp facit'} (pdf) för ${etikett}. Filen sparas i datarepot som ”${namn}”${fil !== null ? ' — det gamla finns kvar i datarepots historik' : ''}`}>
          ⬆ {fil !== null ? 'Byt' : 'Ladda upp'}
          <input type="file" accept=".pdf,application/pdf" hidden aria-label={`Ladda upp facit ${etikett}`} disabled={vantar || !konfig} onChange={(e) => {
            const vald = e.target.files?.[0];
            e.currentTarget.value = '';
            if (vald === undefined) return;
            setVantar(true);
            laddaUppFacit(vald, bokId, mal).then((ny) => meddela(`☁ Facit sparat i datarepot: ${ny.sokvag}`)).catch((err: unknown) => meddela(`✗ ${felText(err)}`)).finally(() => setVantar(false));
          }} />
        </label>
      </td>
    </tr>
  );
}

const OPPET = 'cp.facit.oppet';

export function FacitMeny({ bok, amnesNamn, aktuelltKapitel, meddela, utfalld }: {
  bok: Bok; amnesNamn: string;
  /** Kapitlet klassen arbetar med — det är utfällt från början. */
  aktuelltKapitel?: number;
  meddela: Meddela;
  utfalld?: boolean;
}) {
  const [oppen, setOppenRa] = useState<boolean>(() => utfalld ?? lasInstallning<boolean>(OPPET, false) === true);
  const setOppen = (v: boolean) => { setOppenRa(v); if (utfalld === undefined) sparaInstallning(OPPET, v); };
  const material = useFacitFiler();
  const typ = facitTypFor(bok.amne, amnesNamn);
  const o = useMemo(() => facitOversikt(bok, material.filer, typ), [bok, material.filer, typ]);
  const vad = FACIT_TYP_NAMN[typ].toLowerCase();
  return (
    <>
      <button type="button" className="btn sec sm no-print planeringsverktyg-knapp" aria-expanded={oppen} aria-label="Facit"
        title={`Visa eller dölj kursens facit: ladda upp facit som pdf till ${vad} per delkapitel, till ett helt kapitel eller till en laboration. ${o.finns} av ${o.totalt} delkapitel har facit`}
        onClick={() => setOppen(!oppen)}>📘 Facit <small>{o.finns}/{o.totalt}</small> {oppen ? '▾' : '▸'}</button>
      {oppen && (
        <div className="planeringsverktyg facit-meny no-print" role="region" aria-label="Facit">
          <p className="small" style={{ margin: '0 0 6px' }}>
            <b>Facit till {bok.titel}</b> — ladda upp pdf för {vad} per delkapitel, för ett helt kapitel (gäller då alla delkapitel utan eget facit) eller för en laboration.
            Begreppen behöver inget facit; de finns redan i boken.{' '}
            <button type="button" className="btn sec sm" disabled={material.laddar || !material.konfig} title="Hämta listan över facit i datarepot igen" onClick={material.uppdatera}>{material.laddar ? '⟳ Hämtar…' : '⟳'}</button>
          </p>
          {!material.konfig && <p className="small muted">Fyll i ☁ Datarepo (GitHub), så kan facit sparas i datarepot.</p>}
          {material.fel !== null && <p className="small status warn" role="alert">✗ Listan kunde inte hämtas: {material.fel}</p>}
          {o.kapitel.map((k) => {
            const antal = k.delkapitel.filter((d) => d.fil !== null || d.viaKapitlet).length;
            return (
              <details key={k.nr} className="facit-kapitel" open={k.nr === aktuelltKapitel || o.kapitel.length === 1}>
                <summary><b>Kapitel {k.nr} {k.namn}</b> <span className="muted small">· {antal}/{k.delkapitel.length} delkapitel har facit{k.laborationer.length > 0 ? ` · ${k.laborationer.length} laborationsfacit` : ''}</span>
                  {material.konfig && <> <a className="small" href={githubLank(lasGitHubConfig(), facitMapp(bok.id, k.nr))} target="_blank" rel="noreferrer" title="Kapitlets mapp med facit på github.com">Mappen på GitHub ↗</a></>}</summary>
                <table className="tbl small facit-tabell" aria-label={`Facit kapitel ${k.nr}`}>
                  <thead><tr><th>Gäller</th><th>Facit</th><th /></tr></thead>
                  <tbody>
                    <FacitRad etikett={`Hela kapitel ${k.nr} · ${FACIT_TYP_NAMN[typ]}`} mal={{ kapitel: k.nr, typ }} fil={k.hela} bokId={bok.id} konfig={material.konfig} meddela={meddela} />
                    {k.delkapitel.map((d) => (
                      <FacitRad key={d.kod} etikett={`${d.kod} ${d.namn} · ${FACIT_TYP_NAMN[typ]}`} mal={{ kapitel: k.nr, typ, delkapitel: d.kod }} fil={d.fil}
                        {...(d.viaKapitlet ? { not: 'kapitlets facit gäller' } : {})} bokId={bok.id} konfig={material.konfig} meddela={meddela} />
                    ))}
                    {k.laborationer.map((f) => (
                      <FacitRad key={f.sokvag} etikett={`Laboration ${f.laboration}`} mal={{ kapitel: k.nr, typ: 'laboration', laboration: f.laboration ?? 1 }} fil={f} bokId={bok.id} konfig={material.konfig} meddela={meddela} />
                    ))}
                    <FacitRad etikett={`Laboration ${k.nastaLaboration}`} mal={{ kapitel: k.nr, typ: 'laboration', laboration: k.nastaLaboration }} fil={null} not="ny laboration" bokId={bok.id} konfig={material.konfig} meddela={meddela} />
                  </tbody>
                </table>
              </details>
            );
          })}
        </div>
      )}
    </>
  );
}
