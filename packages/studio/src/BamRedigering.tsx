import { useState } from 'react';
import { bamMedResten, bamSammanfattning, type BamDel, type BamMall } from '@planner/kernel';

/** Del 143 · Redigera lektionens delar (BAM) med egna tider: namn, minuter, ikon, ordning. */
const BAM_IKONER = ['📱', '🧑‍🏫', '✏️', '🎫', '📋', '📝', '🧪', '💬', '🎬', '☕', '▪'];

/**
 * Del 265 · Tabellen med delarna — delas av lektionens BAM och BAM-mallarna. En del kan märkas "tar resten":
 * den får tiden som blir över när de andra fått sina minuter, så att samma BAM passar olika långa pass.
 */
export function BamDelTabell({ delar, setDelar, passMinuter }: { delar: BamDel[]; setDelar: (d: BamDel[]) => void; passMinuter?: number }) {
  const satt = (i: number, patch: Partial<BamDel>) => setDelar(delar.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const flytta = (i: number, dir: -1 | 1) => { const j = i + dir; if (j < 0 || j >= delar.length) return; const n = [...delar]; [n[i], n[j]] = [n[j], n[i]]; setDelar(n); };
  const sattResten = (i: number, pa: boolean) => setDelar(delar.map((d, j) => { const { resten: _r, ...utan } = d; void _r; return j === i && pa ? { ...utan, resten: true } : utan; }));
  const harResten = delar.some((d) => d.resten === true);
  const fasta = delar.reduce((a, d) => a + (d.resten === true ? 0 : Math.max(0, Math.round(d.minuter))), 0);
  const utraknade = passMinuter !== undefined ? bamMedResten(delar, passMinuter) : delar;
  return (
    <>
      <table className="tbl small">
        <thead><tr><th></th><th>Del</th><th>Minuter</th><th title="Den här delen får tiden som blir över — då passar BAM olika långa lektioner">Tar resten</th><th>Text på tavlan</th><th></th></tr></thead>
        <tbody>{delar.map((d, i) => (
          <tr key={i}>
            <td><select aria-label={`Ikon del ${i + 1}`} value={d.ikon ?? '▪'} onChange={(e) => satt(i, { ikon: e.target.value })}>{BAM_IKONER.map((ik) => <option key={ik} value={ik}>{ik}</option>)}</select></td>
            <td><input aria-label={`Namn del ${i + 1}`} value={d.namn} onChange={(e) => satt(i, { namn: e.target.value })} /></td>
            <td>{d.resten === true
              ? <span className="muted" aria-label={`Minuter del ${i + 1}`}>{passMinuter !== undefined ? `${utraknade[i].minuter} min` : 'resten'}</span>
              : <input aria-label={`Minuter del ${i + 1}`} type="number" min={0} step={5} value={d.minuter} style={{ width: 64 }} onChange={(e) => satt(i, { minuter: Number(e.target.value) })} />}</td>
            <td style={{ textAlign: 'center' }}><input type="checkbox" aria-label={`Del ${i + 1} tar resten`} checked={d.resten === true} onChange={(e) => sattResten(i, e.target.checked)} /></td>
            <td><input aria-label={`Text del ${i + 1}`} value={d.text ?? ''} placeholder="t.ex. rum, uppgifter" onChange={(e) => satt(i, { text: e.target.value })} /></td>
            <td className="rad" style={{ gap: 2 }}>
              <button className="icon-btn" aria-label={`Flytta upp del ${i + 1}`} disabled={i === 0} onClick={() => flytta(i, -1)}>↑</button>
              <button className="icon-btn" aria-label={`Flytta ned del ${i + 1}`} disabled={i === delar.length - 1} onClick={() => flytta(i, 1)}>↓</button>
              <button className="icon-btn" aria-label={`Ta bort del ${i + 1}`} onClick={() => setDelar(delar.filter((_, j) => j !== i))}>🗑</button>
            </td>
          </tr>
        ))}</tbody>
      </table>
      <small className="muted" aria-label="Summa minuter">
        {harResten
          ? `fasta delar ${fasta} min — resten går till ${delar.find((d) => d.resten === true)!.namn || 'den märkta delen'}${passMinuter !== undefined ? ` (${Math.max(0, passMinuter - fasta)} min av passets ${passMinuter})` : ''}`
          : `summa ${fasta} min${passMinuter !== undefined && passMinuter !== fasta ? ` — passet är ${passMinuter} min` : ''}`}
      </small>
    </>
  );
}

export function BamRedigering({ bam, standard, onSpara, mallar, passMinuter, foljer }: {
  bam: BamDel[] | undefined; standard: BamDel[]; onSpara: (bam: BamDel[] | undefined, m: string) => void;
  /** Del 265 · Ämnesgruppens BAM-mallar — kan laddas på lektionen. */
  mallar?: BamMall[];
  passMinuter?: number;
  /** Del 265 · Vad lektionen följer när den inte har egna delar: 'mallen ”NO – teorilektion” (gäller från 2026-11-30)'. */
  foljer?: string;
}) {
  const [oppen, setOppen] = useState(false);
  const [delar, setDelar] = useState<BamDel[]>(bam ?? standard);
  if (!oppen) {
    return (
      <div className="rad" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button className="btn sec sm" title="Ändra lektionens delar och minuter, eller ladda en BAM-mall på just den här lektionen" onClick={() => { setDelar(bam ?? standard); setOppen(true); }}>✏ Ändra BAM</button>
        {bam !== undefined
          ? <small className="muted">egna delar · <button className="linkbtn" onClick={() => onSpara(undefined, foljer !== undefined ? `Lektionen följer ${foljer} igen.` : 'Lektionen följer standard-BAM igen.')}>↺ {foljer !== undefined ? 'följ mallen' : 'standard'}</button></small>
          : foljer !== undefined && <small className="muted" aria-label="BAM som gäller">följer {foljer}</small>}
      </div>
    );
  }
  return (
    <div className="bam-red">
      {mallar !== undefined && mallar.length > 0 && (
        <label className="small" style={{ display: 'block', marginBottom: 6 }}>📥 Ladda en BAM-mall på den här lektionen{' '}
          <select aria-label="Ladda BAM-mall" value="" onChange={(e) => { const m = mallar.find((x) => x.id === e.target.value); if (m !== undefined) setDelar(m.delar.map((d) => ({ ...d }))); }}>
            <option value="">— välj mall —</option>
            {mallar.map((m) => <option key={m.id} value={m.id} title={bamSammanfattning(m.delar)}>{m.namn}</option>)}
          </select>
        </label>
      )}
      <BamDelTabell delar={delar} setDelar={setDelar} passMinuter={passMinuter} />
      <div className="rad" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button className="btn sec sm" onClick={() => setDelar([...delar, { namn: 'Ny del', minuter: 10, ikon: '▪' }])}>➕ Ny del</button>
        <button className="btn sec sm" onClick={() => setDelar(standard)}>↺ Standard</button>
        <span className="spacer" />
        <button className="btn sec sm" onClick={() => setOppen(false)}>Avbryt</button>
        <button className="btn sm" disabled={delar.length === 0 || delar.some((d) => d.namn.trim() === '')} onClick={() => { onSpara(delar.map((d) => ({ ...d, namn: d.namn.trim(), minuter: Math.max(0, Math.round(d.minuter)) })), 'Lektionens delar sparade.'); setOppen(false); }}>💾 Spara BAM</button>
      </div>
    </div>
  );
}
