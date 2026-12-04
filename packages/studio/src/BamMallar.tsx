/**
 * Del 265 · Fliken ⏱ BAM: ämnesgruppens lista av BAM-mallar (matematik har sin, NO-ämnena sin) och vilken
 * som gäller framöver. Valet gäller hela ämnesgruppen i alla klasser, från och med ett datum, och byts
 * genom att lägga in ett nytt val från ett senare datum. En enskild lektion kan ändå ha sin egen BAM —
 * mallarna härifrån kan laddas på lektionen under ✏ Ändra BAM.
 */
import { useState } from 'react';
import {
  BAM_GRUPPNAMN, bamGruppFor, bamMallarFor, bamSammanfattning, bamValFor, gallandeBamVal, laggInBamForslag, sattBamVal, sparaBamMall, taBortBamMall, taBortBamVal,
  type BamDel, type BamMall, type Struktur,
} from '@planner/kernel';
import { BamDelTabell } from './BamRedigering.js';
import { lasStruktur } from './store.js';

const DAG = ['sön', 'mån', 'tis', 'ons', 'tor', 'fre', 'lör'];
const MAN = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const dagText = (d: string) => `${DAG[new Date(`${d}T00:00:00Z`).getUTCDay()]} ${Number(d.slice(8, 10))} ${MAN[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;

export function BamMallar({ s, amnesNamn, idag, kor }: {
  s: Struktur; amnesNamn: string; idag: string;
  kor: (fn: () => Struktur, m: string) => void;
}) {
  const grupp = bamGruppFor(amnesNamn);
  const [redigerar, setRedigerar] = useState<{ id?: string; namn: string; delar: BamDel[] } | null>(null);
  const [fel, setFel] = useState('');
  const [valMall, setValMall] = useState('');
  const [valLab, setValLab] = useState('');
  const [valFran, setValFran] = useState(idag);
  if (grupp === null) return <p className="muted">BAM-mallar finns för matematik och för NO-ämnena. {amnesNamn} följer standard-BAM, och varje lektion kan ha egna delar under ✏ Ändra BAM.</p>;

  const mallar = bamMallarFor(s, grupp);
  const val = bamValFor(s, grupp);
  const nu = gallandeBamVal(s, grupp, idag);
  const namnPa = (id: string | undefined) => mallar.find((m) => m.id === id)?.namn ?? '—';
  const forsok = (fn: () => void) => { try { fn(); setFel(''); } catch (e) { setFel((e as Error).message); } };
  const no = grupp === 'no';
  const valdMall = valMall !== '' ? valMall : (mallar[0]?.id ?? '');

  return (
    <div className="bam-mallar" aria-label="BAM-mallar">
      <h3 style={{ margin: '0 0 4px' }}>⏱ BAM för {BAM_GRUPPNAMN[grupp]}</h3>
      <p className="small muted" style={{ marginTop: 0 }}>
        En BAM är lektionens delar i ordning. {no ? 'NO-ämnena (biologi, fysik, kemi och teknik) delar den här listan' : 'All matematik delar den här listan'} — och valet nedan gäller alla klasser.
        En enskild lektion kan ha sin egen BAM: öppna lektionen, tryck ✏ Ändra BAM och ladda en mall där.
      </p>

      <section className="bam-ruta" aria-label="BAM som gäller">
        <b>Gäller nu:</b>{' '}
        {nu === null
          ? <span>standard-BAM (läxförhör, genomgång, arbete och exit ticket räknas ur lektionens längd) — ingen mall är vald än.</span>
          : <span><b>{namnPa(nu.mallId)}</b>{nu.labMallId !== undefined ? <> · laborationer: <b>{namnPa(nu.labMallId)}</b></> : null} sedan {dagText(nu.fran)}</span>}
        {val.length > 0 && (
          <table className="tbl small" style={{ marginTop: 8 }} aria-label="Val av BAM i datumordning">
            <thead><tr><th>Från och med</th><th>Lektioner</th>{no && <th>Laborationer</th>}<th></th></tr></thead>
            <tbody>{val.map((v) => (
              <tr key={v.id} className={nu?.id === v.id ? 'bam-nu' : undefined}>
                <td>{dagText(v.fran)}{v.fran > idag ? ' (kommande)' : nu?.id === v.id ? ' (gäller nu)' : ''}</td>
                <td>{namnPa(v.mallId)}</td>
                {no && <td>{v.labMallId !== undefined ? namnPa(v.labMallId) : <span className="muted">standard</span>}</td>}
                <td><button className="icon-btn" aria-label={`Ta bort valet från ${v.fran}`} title="Tar bort valet — det tidigare valet gäller då vidare"
                  onClick={() => { if (window.confirm(`Ta bort valet som gäller från ${dagText(v.fran)}?\n\nLektioner från det datumet följer då det tidigare valet (eller standard-BAM). Lektioner med egna delar ändras inte.`)) kor(() => taBortBamVal(lasStruktur(), v.id), 'Valet av BAM är borttaget.'); }}>🗑</button></td>
              </tr>
            ))}</tbody>
          </table>
        )}
        <div className="rad bam-nyttval" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'flex-end', marginTop: 10 }}>
          <label className="small">Mall som ska gälla framöver<br />
            <select aria-label="Mall som ska gälla" title="Välj mallen som ämnesgruppens lektioner ska följa från datumet" value={valdMall} disabled={mallar.length === 0} onChange={(e) => setValMall(e.target.value)}>
              {mallar.length === 0 && <option value="">— inga mallar än —</option>}
              {mallar.map((m) => <option key={m.id} value={m.id}>{m.namn}</option>)}
            </select></label>
          {no && <label className="small">Laborationer<br />
            <select aria-label="Mall för laborationer" value={valLab} disabled={mallar.length === 0} onChange={(e) => setValLab(e.target.value)}>
              <option value="">standard-BAM</option>
              {mallar.map((m) => <option key={m.id} value={m.id}>{m.namn}</option>)}
            </select></label>}
          <label className="small">Från och med<br /><input aria-label="BAM gäller från" type="date" value={valFran} onChange={(e) => setValFran(e.target.value)} /></label>
          <button title="Låt den valda mallen gälla för ämnesgruppens lektioner från och med datumet — lektioner med egna delar ändras inte. Ångra med ↩ eller Ctrl+Z" className="btn" disabled={mallar.length === 0 || valdMall === '' || valFran === ''}
            onClick={() => forsok(() => {
              const ny = sattBamVal(lasStruktur(), { grupp, fran: valFran, mallId: valdMall, ...(no && valLab !== '' ? { labMallId: valLab } : {}) });
              // Lektioner som har varit ändras bara på lärarens uttryckliga val
              if (valFran < idag && !window.confirm(`${dagText(valFran)} ligger före idag.\n\nLektioner som har varit från det datumet visas då med ”${namnPa(valdMall)}” i stället för den BAM de hade (lektioner med egna delar ändras inte).\n\nVälj dagens datum eller senare om bara kommande lektioner ska ändras. Fortsätta ändå? Du kan ångra med ↩.`)) return;
              kor(() => ny, `”${namnPa(valdMall)}” gäller för ${BAM_GRUPPNAMN[grupp].toLowerCase()} från ${valFran}. Lektioner med egna delar ändras inte.`);
            })}>✔ Gäller från datumet</button>
        </div>
        <p className="small muted" style={{ marginBottom: 0 }}>Byt mall senare genom att lägga in ett nytt val från ett senare datum — det tidigare valet gäller fram till dess.</p>
      </section>

      <section className="bam-ruta" aria-label="Lista av BAM-mallar">
        <div className="rad" style={{ gap: 8, flexWrap: 'wrap' }}>
          <b>Mallar för {BAM_GRUPPNAMN[grupp].toLowerCase()}</b><span className="spacer" />
          <button title="Lägg in några färdiga BAM-mallar att börja med — du kan ändra dem efteråt" className="btn sec sm" onClick={() => kor(() => laggInBamForslag(lasStruktur(), grupp), 'Förslag på BAM-mallar inlagda — ändra dem som du vill.')}>➕ Lägg in förslag</button>
          <button title="Skapa en egen BAM-mall från början: namn, delar och minuter" className="btn sm" onClick={() => { setFel(''); setRedigerar({ namn: '', delar: [{ namn: 'Läxförhör', minuter: 10, ikon: '📱' }, { namn: 'Genomgång', minuter: 15, ikon: '🧑‍🏫' }, { namn: 'Arbete', minuter: 25, ikon: '✏️', resten: true }, { namn: 'Exit ticket', minuter: 10, ikon: '🎫' }] }); }}>➕ Ny mall</button>
        </div>
        {mallar.length === 0
          ? <p className="muted small">Inga mallar än. Tryck <b>➕ Lägg in förslag</b> för att börja med några färdiga, eller <b>➕ Ny mall</b> för att bygga en egen.</p>
          : (
            <ul className="bam-lista">
              {mallar.map((m: BamMall) => (
                <li key={m.id}>
                  <div><b>{m.namn}</b>{nu !== null && (nu.mallId === m.id || nu.labMallId === m.id) && <span className="bam-marke">gäller nu{nu.labMallId === m.id && nu.mallId !== m.id ? ' för laborationer' : ''}</span>}
                    <div className="small muted">{bamSammanfattning(m.delar)}</div></div>
                  <span className="rad" style={{ gap: 4 }}>
                    <button className="btn sec sm" aria-label={`Ändra mallen ${m.namn}`} onClick={() => { setFel(''); setRedigerar({ id: m.id, namn: m.namn, delar: m.delar.map((d) => ({ ...d })) }); }}>✏ Ändra</button>
                    <button className="icon-btn" aria-label={`Ta bort mallen ${m.namn}`} onClick={() => forsok(() => { const ny = taBortBamMall(lasStruktur(), m.id); if (window.confirm(`Ta bort mallen ”${m.namn}”?`)) kor(() => ny, `Mallen ”${m.namn}” är borttagen.`); })}>🗑</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        {fel !== '' && <p className="status warn" role="alert">✗ {fel}</p>}
        {redigerar !== null && (
          <div className="bam-red" aria-label="Redigera BAM-mall">
            <label className="small">Mallens namn<br /><input aria-label="Mallens namn" value={redigerar.namn} placeholder={no ? 't.ex. NO – teorilektion' : 't.ex. Matematik – räknelektion'} style={{ minWidth: 280 }} onChange={(e) => setRedigerar({ ...redigerar, namn: e.target.value })} /></label>
            <BamDelTabell delar={redigerar.delar} setDelar={(delar) => setRedigerar({ ...redigerar, delar })} />
            <div className="rad" style={{ gap: 6, flexWrap: 'wrap' }}>
              <button className="btn sec sm" onClick={() => setRedigerar({ ...redigerar, delar: [...redigerar.delar, { namn: 'Ny del', minuter: 10, ikon: '▪' }] })}>➕ Ny del</button>
              <span className="spacer" />
              <button className="btn sec sm" title="Stäng utan att spara mallen" onClick={() => { setRedigerar(null); setFel(''); }}>Avbryt</button>
              <button className="btn sm" onClick={() => forsok(() => {
                const r = sparaBamMall(lasStruktur(), { ...(redigerar.id !== undefined ? { id: redigerar.id } : {}), namn: redigerar.namn, grupp, delar: redigerar.delar });
                kor(() => r.s, `Mallen ”${redigerar.namn.trim()}” är sparad.`);
                setRedigerar(null);
              })}>💾 Spara mallen</button>
            </div>
            {redigerar.id !== undefined && val.some((v) => v.mallId === redigerar.id || v.labMallId === redigerar.id) && <p className="small muted" role="note" aria-label="Mallen är vald">Mallen är vald att gälla — ändringen slår igenom på alla lektioner som följer den, också de som har varit (inte på lektioner med egna delar). Ska lektioner som har varit stå kvar som de var: gör en ny mall och låt den gälla från ett datum.</p>}
          </div>
        )}
      </section>
    </div>
  );
}
