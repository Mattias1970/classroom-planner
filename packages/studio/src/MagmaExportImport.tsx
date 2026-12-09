/**
 * Del 319 · Import av Magma-sammanställningen (Magma_resultat_<klasser>.xlsx): alla test och Progression för en
 * eller flera klasser i en fil. Förhandsvisningen visar varje test med typ (Diagnos, Exit ticket, Övning) och
 * klassens medel i procent; läraren kan ändra typen. Lektionsövningar importeras inte. Tolkning och import sker
 * i kernel (magmaexport.ts); här läses bladen och resultatet visas.
 */
import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  importeraMagmaExport, magmaExportTestInfo, magmaKategori, magmaMojligaDubbletter, magmaTypNyckel, matchaElevKandidater, matematikAmne, tolkaMagmaExport,
  MAGMA_KATEGORI_NAMN, MAGMA_KATEGORI_ORDNING, MAGMA_TYP_NAMN, MAGMA_VALBARA_TYPER,
  type Amne, type MagmaCell, type MagmaExport, type MagmaValbarTyp, type Struktur,
} from '@planner/kernel';
import { lasStruktur } from './store.js';
import { arkiveraFiler, uppladdningsText } from './resultatarkiv.js';
import { ImportFragor, type VantandeImport } from './ImportFragor.js';

/** Läser alla blad i arbetsboken som cellmatriser (rad 1 = rubriker). */
export async function lasMagmaExport(fil: File): Promise<MagmaExport> {
  const wb = XLSX.read(await fil.arrayBuffer(), { type: 'array' });
  const blad: Record<string, MagmaCell[][]> = {};
  for (const namn of wb.SheetNames) blad[namn] = XLSX.utils.sheet_to_json<MagmaCell[]>(wb.Sheets[namn], { header: 1, raw: true, defval: null });
  return tolkaMagmaExport(blad);
}

export function MagmaExportImport({ s, amne, fil, franArkiv, kor, onKlar }: {
  s: Struktur; amne: Amne | undefined; fil: File; franArkiv: boolean;
  kor: (fn: () => Struktur, m: string) => void; onKlar: () => void;
}) {
  const [exp, setExp] = useState<MagmaExport | null>(null);
  const [fel, setFel] = useState<string | null>(null);
  const [typVal, setTypVal] = useState<Record<string, MagmaValbarTyp>>({});
  const [skapaElever, setSkapaElever] = useState(false);
  const [datum, setDatum] = useState(new Date().toISOString().slice(0, 10));
  // Dubbletter som INTE ska ersättas (allt annat ersätts) — nyckel 'klassId|prov'
  const [behall, setBehall] = useState<Set<string>>(new Set());
  const [vantande, setVantande] = useState<VantandeImport[]>([]);
  const [visaOvningar, setVisaOvningar] = useState(false);

  useEffect(() => {
    let aktiv = true;
    setExp(null); setFel(null); setTypVal({}); setBehall(new Set());
    lasMagmaExport(fil).then((e) => { if (!aktiv) return; setExp(e); if (e.hamtad !== null) setDatum(e.hamtad); })
      .catch((e: unknown) => { if (aktiv) setFel(e instanceof Error ? e.message : 'Filen kunde inte läsas.'); });
    return () => { aktiv = false; };
  }, [fil]);

  if (fel !== null) return <div className="uppg-kort st-magmaexport"><b>📗 {fil.name}</b> <span className="st-krav ej">{fel}</span> <button className="btn sec sm" title="Stäng rutan" onClick={onKlar}>Stäng</button></div>;
  if (exp === null) return <div className="uppg-kort st-magmaexport"><b>📗 {fil.name}</b> <span className="muted small">läser filen…</span></div>;

  const typer = { ...(s.magmaTyper ?? {}), ...typVal };
  const klasser = exp.klasser.map((namn) => {
    const klass = s.klasser.find((k) => k.namn.trim().toUpperCase() === namn.trim().toUpperCase());
    const amnet = klass === undefined ? undefined : (amne !== undefined && amne.klassId === klass.id ? amne : matematikAmne(s.amnen, klass.id));
    const tester = exp.tester.filter((t) => t.klass === namn).map((t) => magmaExportTestInfo(t, typer))
      .sort((a, b) => MAGMA_KATEGORI_ORDNING.indexOf(magmaKategori(a.beslut.typ)) - MAGMA_KATEGORI_ORDNING.indexOf(magmaKategori(b.beslut.typ)) || a.test.datum.localeCompare(b.test.datum));
    const nya = tester.filter((t) => t.importeras && t.test.elever.length > 0);
    const prog = exp.progression.find((p) => p.klass === namn);
    const namnen = [...new Set([...nya.flatMap((t) => t.test.elever.map((e) => e.namn)), ...(prog?.elever.map((e) => e.namn) ?? [])])];
    const omatchade = klass === undefined ? namnen : namnen.filter((n) => matchaElevKandidater(s, klass.id, n).kandidater.length === 0);
    const dubbletter = klass !== undefined && amnet !== undefined ? magmaMojligaDubbletter({ ...s, magmaTyper: typer }, klass.id, amnet.id, nya.map((t) => t.test.namn)) : [];
    return { namn, klass, amnet, tester, nya, prog, omatchade, dubbletter };
  });
  const mal: Record<string, { klassId: string; amneId: string }> = {};
  for (const k of klasser) if (k.klass !== undefined && k.amnet !== undefined) mal[k.namn] = { klassId: k.klass.id, amneId: k.amnet.id };
  const kanImportera = Object.keys(mal).length > 0;

  const importera = () => {
    const ersatt = klasser.flatMap((k) => k.dubbletter.filter((d) => !behall.has(`${d.klassId}|${d.gammalt}`)).map((d) => ({ klassId: d.klassId, amneId: d.amneId, prov: d.gammalt })));
    const u = importeraMagmaExport(lasStruktur(), exp, {
      mal, typer: typVal, skapaElever, ersatt, filnamn: fil.name, importerad: new Date().toISOString(), progressionDatum: datum,
    });
    const delar = u.perKlass.map((k) => `${k.klass}: ${k.tester} test (${k.resultat} elevresultat)${k.ovningar > 0 ? `, ${k.ovningar} övningar hoppades över` : ''}${k.progressionElever > 0 ? `, Progression för ${k.progressionElever} elever` : ''}${k.ersatta.length > 0 ? `, ${k.ersatta.length} äldre prov ersatta` : ''}${k.nyaElever.length > 0 ? `, ${k.nyaElever.length} nya elever` : ''}${k.omatchade.length > 0 ? ` · ⚠ omatchade: ${k.omatchade.join(', ')}` : ''}`);
    const fragor = u.vantande.reduce((a, v) => a + v.fragor.length, 0);
    kor(() => u.s, `Magma importerat — ${delar.join(' · ')}${fragor > 0 ? ` · ${fragor} namn behöver ett svar nedan` : ''}.`);
    setVantande(u.vantande);
    // Filen läggs i resultatarkivet (datarepot) under det valda matematikämnet
    const aId = amne !== undefined && Object.values(mal).some((m) => m.amneId === amne.id) ? amne.id : Object.values(mal)[0]?.amneId;
    if (aId !== undefined) {
      void (async () => {
        const text = uppladdningsText(await arkiveraFiler(aId, 'magma', [fil], franArkiv));
        if (text !== '' && !franArkiv) kor(() => lasStruktur(), `Importen klar.${text}`);
      })();
    }
    if (u.vantande.length === 0) onKlar();
  };

  const valjTyp = (namn: string, typ: MagmaValbarTyp) => setTypVal({ ...typVal, [magmaTypNyckel(namn)]: typ });

  return (
    <div className="uppg-kort st-magmaexport">
      <div className="rad" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <b>📗 Magma-sammanställning</b>
        <span className="small" title={fil.name}>📄 {fil.name}</span>
        <span className="small muted">{exp.hamtad !== null ? `hämtad ${exp.hamtad}` : 'hämtningsdatum saknas i filen'} · {exp.klasser.join(' och ')} · {exp.tester.length} test</span>
        <span className="spacer" />
        <button className="btn sec sm" title="Stäng utan att importera" onClick={onKlar}>Avbryt</button>
      </div>
      <p className="small muted" style={{ margin: '4px 0' }}>
        Exit tickets och diagnoser (med screeningen, som är en årskursdiagnos) importeras med rätt/fel per uppgift; procenten är Magmas egen
        (rätt på första försöket + rätt efter flera försök, delat med antal uppgifter). <b>Lektionsövningar importeras inte</b> — de kompletterar boken.
        Typen kommer ur namnet; ändra den i listan om den blivit fel — valet sparas och gäller nästa gång. ? = namnet säger inte typen, kontrollera.
      </p>

      {klasser.map((k) => (
        <div key={k.namn} className="st-magmaexport-klass">
          <h4 style={{ margin: '8px 0 4px' }}>
            {k.namn}{' '}
            {k.klass === undefined ? <span className="st-krav ej">finns inte i appen — hoppas över</span>
              : k.amnet === undefined ? <span className="st-krav ej">saknar ämnet Matematik — hoppas över</span>
                : <small className="muted">→ {k.klass.namn} · {k.amnet.namn} · {k.nya.length} test importeras · {k.tester.length - k.tester.filter((t) => t.importeras).length} övningar hoppas över{k.prog !== undefined ? ` · Progression: ${k.prog.elever.length} elever × ${k.prog.kunskaper.length} kunskaper` : ''}</small>}
          </h4>
          <table className="tbl small st-magmaexport-tabell">
            <thead><tr><th>Typ</th><th>Datum</th><th>Test</th><th title="Antal uppgifter i testet">Uppg.</th><th title="Elever som gjort testet">Gjort</th><th title="Klassens medel bland de som gjort testet">Medel</th><th>Import</th></tr></thead>
            <tbody>
              {k.tester.filter((t) => visaOvningar || t.importeras || t.beslut.manuell || !t.beslut.saker).map((t) => {
                const kat = magmaKategori(t.beslut.typ);
                return (
                  <tr key={`${t.test.namn}|${t.test.datum}`} className={t.importeras ? '' : 'muted'}>
                    <td>
                      <select aria-label={`Typ för ${t.test.namn}`} value={kat === 'laxforhor' ? 'diagnos' : kat} title={`Typ: ${MAGMA_TYP_NAMN[t.beslut.typ]} — ${t.beslut.regel}`}
                        onChange={(e) => valjTyp(t.test.namn, e.target.value as MagmaValbarTyp)}>
                        {MAGMA_VALBARA_TYPER.map((x) => <option key={x} value={x}>{MAGMA_KATEGORI_NAMN[x]}{x === 'diagnos' && t.beslut.typ === 'screening' ? ' (årskurs)' : ''}</option>)}
                      </select>
                      {!t.beslut.saker && <span className="st-krav ej" title={t.beslut.regel}> ?</span>}
                    </td>
                    <td>{t.test.datum}</td>
                    <td title={t.beslut.regel}>{t.test.namn}{t.test.magmaId !== null && <small className="muted"> · Magma</small>}</td>
                    <td>{t.test.harUppgifter ? t.test.uppgifter.length : <span className="muted" title="Bara poäng i Magmas översikt — inga svar per uppgift">—</span>}</td>
                    <td>{t.test.elever.length}</td>
                    <td>{t.medel !== null ? `${t.medel} %` : '—'}</td>
                    <td>{!t.importeras ? <span className="small">nej — lektionsövning</span> : t.test.elever.length === 0 ? <span className="small muted">ingen har gjort testet</span> : <span className="st-krav ok">importeras</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {k.dubbletter.length > 0 && (
            <div className="st-magmaexport-dubbletter small">
              <b>Samma test finns redan under ett annat namn</b> — bockade ersätts av filens version (rätt/fel per uppgift):
              {k.dubbletter.map((d) => {
                const nyckel = `${d.klassId}|${d.gammalt}`;
                return (
                  <label key={nyckel} style={{ display: 'block' }} title="Ta bort det äldre provet (alla elevresultat) och importera filens version">
                    <input type="checkbox" checked={!behall.has(nyckel)} onChange={(e) => { const ny = new Set(behall); if (e.target.checked) ny.delete(nyckel); else ny.add(nyckel); setBehall(ny); }} />
                    {' '}ersätt <b>{d.gammalt}</b> ({d.antal} elevresultat) med <b>{d.nytt}</b>
                  </label>
                );
              })}
            </div>
          )}
          {k.klass !== undefined && k.omatchade.length > 0 && (
            <p className="small" style={{ margin: '4px 0' }}>⚠ {k.omatchade.length} namn finns inte bland {k.klass.namn}:s elever: {k.omatchade.join(', ')}.</p>
          )}
        </div>
      ))}

      <div className="rad" style={{ gap: 10, flexWrap: 'wrap', marginTop: 6, alignItems: 'center' }}>
        <label className="small" title="Visar också lektionsövningarna (de importeras inte, men typen kan ändras)"><input type="checkbox" checked={visaOvningar} onChange={(e) => setVisaOvningar(e.target.checked)} /> visa övningarna</label>
        {klasser.some((k) => k.klass !== undefined && k.omatchade.length > 0) && (
          <label className="small" title="Namn i filen som inte finns bland klassens elever läggs till som nya elever (grupp A)"><input type="checkbox" checked={skapaElever} onChange={(e) => setSkapaElever(e.target.checked)} /> lägg till saknade namn som nya elever</label>
        )}
        <label className="small" title="Datum för Progression-hämtningen — en ny hämtning ett annat datum sparas bredvid, så att utvecklingen kan jämföras">Progression hämtad:{' '}
          <input type="date" aria-label="Progression hämtad" value={datum} onChange={(e) => setDatum(e.target.value)} /></label>
        <span className="spacer" />
        <button className="btn" disabled={!kanImportera} title={kanImportera ? 'Importera Exit tickets, diagnoser och Progression för klasserna ovan' : 'Ingen av klasserna i filen finns i appen med ämnet Matematik'} onClick={importera}>
          💾 Importera {klasser.reduce((a, k) => a + (mal[k.namn] !== undefined ? k.nya.length : 0), 0)} test och Progression
        </button>
      </div>
      {vantande.length > 0 && <ImportFragor vantande={vantande} kor={kor} onKlar={() => { setVantande([]); onKlar(); }} />}
    </div>
  );
}
