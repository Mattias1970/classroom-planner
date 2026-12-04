/**
 * Del 270 · Diagnosverktyget (fliken 🩺 Diagnoser): välj efter hur många delkapitel en diagnos ska ligga, och om
 * kapitlet ska sluta med en. Verktyget föreslår platserna, läraren kan bocka i och ur enskilda delkapitel, och
 * diagnoserna läggs på passet efter delkapitlets sista lektion. De följer lektionsföljden: får ett delkapitel fler
 * lektioner flyttas diagnosen med. Lektioner och diagnoser som har varit ändras aldrig.
 */
import { useMemo, useState } from 'react';
import { diagnosOversikt, forslagDiagnosPlatser, kapitelIPlan, laggInDiagnoser, type DiagnosDelkapitel, type DiagnosOversikt, type Struktur } from '@planner/kernel';
import { dagOchDatum } from './flytt.js';
import { lasStruktur } from './store.js';

const ord = (n: number, en: string, flera: string) => `${n} ${n === 1 ? en : flera}`;

export function DiagnosVerktyg({ s, amneId, idag, kor }: {
  s: Struktur; amneId: string; idag: string;
  kor: (fn: () => Struktur, m: string) => void;
}) {
  const kapitel = useMemo(() => kapitelIPlan(s, amneId, idag), [s, amneId, idag]);
  // Öppnas på kapitlet som pågår (det första som inte är helt genomfört)
  const [valtKapitel, setValtKapitel] = useState<number | null>(null);
  const kap = valtKapitel ?? (kapitel.find((k) => k.varit < k.lektioner) ?? kapitel[0])?.nr ?? null;
  const [varje, setVarje] = useState(2);
  const [efterSista, setEfterSista] = useState(true);
  /** Lärarens egna val per kapitel; saknas det följer rutorna förslaget (eller det som redan ligger i planeringen). */
  const [egna, setEgna] = useState<Record<number, string[]>>({});
  const [forslagValt, setForslagValt] = useState<Record<number, boolean>>({});

  const o: DiagnosOversikt | null = useMemo(() => { try { return kap === null ? null : diagnosOversikt(s, amneId, kap, idag); } catch { return null; } }, [s, amneId, kap, idag]);
  if (kap === null || o === null) return <p className="small muted">Ämnet har ingen planering än — skapa den under 📋 Lektionsplan.</p>;
  const koder = o.delkapitel.map((d) => d.kod);
  const iPlanen = o.delkapitel.filter((d) => d.diagnos?.auto === true).map((d) => d.kod);
  // Har verktyget redan lagt in diagnoser i kapitlet visas de som valda, tills läraren ber om ett nytt förslag
  const valda = egna[kap] ?? (iPlanen.length > 0 && forslagValt[kap] !== true ? iPlanen : forslagDiagnosPlatser(koder, varje, efterSista));
  const arVald = (kod: string) => valda.includes(kod);
  const forhand = (() => { try { return laggInDiagnoser(s, amneId, kap, valda, idag); } catch { return null; } })();
  const andras = forhand !== null && (forhand.inlagda.length > 0 || forhand.borttagna > 0);
  const nyttForslag = (v: number, sist: boolean) => { setVarje(v); setEfterSista(sist); setForslagValt({ ...forslagValt, [kap]: true }); setEgna((e) => { const n = { ...e }; delete n[kap]; return n; }); };
  const sista = o.delkapitel[o.delkapitel.length - 1];

  /** Vad som händer med raden när diagnoserna läggs in. */
  const hander = (d: DiagnosDelkapitel): { text: string; ton: 'ny' | 'finns' | 'bort' | 'ingen' } => {
    const vald = arVald(d.kod);
    if (d.diagnos !== null && !d.diagnos.auto) return { text: `✓ finns redan: ${d.diagnos.rubrik} ${dagOchDatum(d.diagnos.datum)} (inte inlagd av verktyget — rörs inte)`, ton: 'finns' };
    if (d.diagnos !== null) {
      const varit = d.diagnos.datum !== null && d.diagnos.datum < idag;
      if (vald || varit) return { text: `✓ ${d.diagnos.rubrik} ligger ${dagOchDatum(d.diagnos.datum)}${varit ? ' (har varit — står kvar)' : ''}`, ton: 'finns' };
      return { text: `tas bort: ${d.diagnos.rubrik} ${dagOchDatum(d.diagnos.datum)} — lektionerna efter flyttas ett pass tidigare`, ton: 'bort' };
    }
    if (d.harVarit) return { text: 'delkapitlet har varit — ingen diagnos läggs in', ton: 'ingen' };
    if (!vald) return { text: '—', ton: 'ingen' };
    if (d.kod === sista.kod && o.slutdiagnos !== null) return { text: `kapitlet har redan ${o.slutdiagnos.rubrik} ${dagOchDatum(o.slutdiagnos.datum)} efter sista delkapitlet — ingen ny läggs in`, ton: 'finns' };
    const ny = forhand?.inlagda.find((x) => x.efter === d.kod);
    return { text: ny === undefined ? '→ ny diagnos på passet efter delkapitlets sista lektion' : `→ ny: ${ny.rubrik} ${dagOchDatum(ny.datum)} — lektionerna efter flyttas ett pass senare`, ton: 'ny' };
  };
  const last = (d: DiagnosDelkapitel) => (d.diagnos !== null && !d.diagnos.auto) || (d.diagnos === null && d.harVarit) || (d.diagnos?.auto === true && d.diagnos.datum !== null && d.diagnos.datum < idag);

  return (
    <section className="diagnosverktyg" aria-label="Diagnosverktyg">
      <h3 style={{ margin: '0 0 4px' }}>🩺 Diagnoser</h3>
      <p className="small muted" style={{ marginTop: 0 }}>Välj efter hur många delkapitel en diagnos ska ligga. Diagnosen läggs på passet efter delkapitlets sista lektion, och lektionerna efter flyttas ett pass senare. Den följer med om delkapitlet får fler eller färre lektioner. Lektioner och diagnoser som har varit ändras inte.</p>
      <div className="rad diagnos-val" style={{ gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label>Kapitel<br />
          <select aria-label="Kapitel för diagnoser" title="Välj kapitlet som diagnoserna ska läggas in i" value={kap} onChange={(e) => setValtKapitel(Number(e.target.value))}>
            {kapitel.map((k) => <option key={k.nr} value={k.nr}>Kapitel {k.nr} · {k.namn}</option>)}
          </select></label>
        <label>En diagnos efter vart<br />
          <select aria-label="Diagnos efter vart N:e delkapitel" title="Hur många delkapitel som ska vara klara mellan diagnoserna — rutorna i tabellen fylls i efter valet" value={varje} onChange={(e) => nyttForslag(Number(e.target.value), efterSista)}>
            <option value={0}>— ingen under kapitlet —</option>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 1 ? 'delkapitel' : `${n}:e delkapitel`}</option>)}
          </select></label>
        <label title="En diagnos på passet efter kapitlets sista delkapitel — innan repetitionen börjar">
          <input type="checkbox" aria-label="Diagnos efter sista delkapitlet" checked={efterSista} onChange={(e) => nyttForslag(varje, e.target.checked)} /> och en efter <b>sista delkapitlet</b></label>
      </div>
      <table className="kompakt diagnos-tabell" aria-label={`Diagnoser i kapitel ${kap}`}>
        <thead><tr><th>Delkapitel</th><th>Lektioner</th><th>Sista lektionen</th><th title="Bocka i de delkapitel som ska följas av en diagnos">Diagnos efter</th><th>Vad som händer</th></tr></thead>
        <tbody>
          {o.delkapitel.map((d) => {
            const h = hander(d);
            return (
              <tr key={d.kod} className={`diagnos-${h.ton}`}>
                <td><b>{d.namn}</b></td>
                <td>{d.lektioner}</td>
                <td>{dagOchDatum(d.sista)}{d.harVarit ? <small className="muted"> · har varit</small> : ''}</td>
                <td style={{ textAlign: 'center' }}>
                  <input type="checkbox" aria-label={`Diagnos efter ${d.kod}`} disabled={last(d)} checked={last(d) ? d.diagnos !== null : arVald(d.kod)}
                    title={last(d) ? 'Går inte att ändra: det som har varit och diagnoser som inte kommer från verktyget rörs inte' : arVald(d.kod) ? `Bocka ur: ingen diagnos efter ${d.kod}` : `Bocka i: en diagnos på passet efter sista lektionen på ${d.kod}`}
                    onChange={() => setEgna({ ...egna, [kap]: arVald(d.kod) ? valda.filter((k) => k !== d.kod) : koder.filter((k) => k === d.kod || valda.includes(k)) })} />
                </td>
                <td>{h.text}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="rad" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
        <button className="btn" disabled={!andras}
          title={andras ? 'Lägg in diagnoserna enligt tabellen — lektionerna efter varje ny diagnos flyttas ett pass senare. Ångra med ↩ eller Ctrl+Z' : 'Planeringen stämmer redan med tabellen — inget att lägga in'}
          onClick={() => {
            const r = laggInDiagnoser(lasStruktur(), amneId, kap, valda, idag);
            const ny = r.s;
            kor(() => ny, `🩺 Kapitel ${kap}: ${[
              ...(r.inlagda.length > 0 ? [`${ord(r.inlagda.length, 'diagnos inlagd', 'diagnoser inlagda')} — ${r.inlagda.map((x) => `${x.rubrik} ${dagOchDatum(x.datum)}`).join(', ')}`] : []),
              ...(r.borttagna > 0 ? [`${ord(r.borttagna, 'diagnos borttagen', 'diagnoser borttagna')}`] : []),
            ].join('; ')}. Lektionerna efter är flyttade. Ångra med ↩ eller Ctrl+Z.`);
            setEgna((e) => { const n = { ...e }; delete n[kap]; return n; });
            setForslagValt((f) => ({ ...f, [kap]: false }));
          }}>✅ Lägg in diagnoserna</button>
        <span className="small" role="status" aria-label="Diagnoser att lägga in">
          {forhand === null ? '' : andras
            ? `${[...(forhand.inlagda.length > 0 ? [ord(forhand.inlagda.length, 'ny diagnos', 'nya diagnoser')] : []), ...(forhand.borttagna > 0 ? [ord(forhand.borttagna, 'tas bort', 'tas bort')] : [])].join(' · ')}`
            : 'Planeringen stämmer med tabellen.'}
        </span>
      </div>
      {o.slutdiagnos !== null && <p className="small muted">Kapitlet har redan <b>{o.slutdiagnos.rubrik}</b> {dagOchDatum(o.slutdiagnos.datum)} efter sista delkapitlet. Den räknas som kapitlets slutdiagnos, så verktyget lägger inte in en till där.</p>}
    </section>
  );
}
