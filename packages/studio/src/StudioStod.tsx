/**
 * Del 285 · Stöd i studion: under 👥 Grupper anger läraren vilka elever som arbetar i studion, på vilket pass i
 * schemat och mellan vilka klockslag under passet. Mobilvyn visar det när lektionen börjar.
 */
import React, { useState } from 'react';
import {
  amnetsStudioStod, elevernaIKlassen, klassensGrupper, gruppensElever, sparaStudioStod, studioPass, studioPassText, studioStodGaller, taBortStudioStod, type Struktur,
} from '@planner/kernel';
import { lasStruktur } from './store.js';

export function StudioStodPanel({ s, amneId, kor }: { s: Struktur; amneId: string; kor: (fn: () => Struktur, m: string) => void }) {
  const amne = s.amnen.find((a) => a.id === amneId);
  const pass = studioPass(s, amneId);
  const [passVal, setPassVal] = useState(0);
  const valt = pass[Math.min(passVal, Math.max(0, pass.length - 1))];
  const [fran, setFran] = useState('');
  const [till, setTill] = useState('');
  const [valda, setValda] = useState<string[]>([]);
  const [franDatum, setFranDatum] = useState('');
  const [tillDatum, setTillDatum] = useState('');
  const [anteckning, setAnteckning] = useState('');
  const [fel, setFel] = useState('');
  if (amne === undefined) return null;
  const elever = [...elevernaIKlassen(s, amne.klassId)].sort((a, b) => a.namn.localeCompare(b.namn, 'sv', { numeric: true }));
  const namn = (id: string) => s.elever.find((e) => e.id === id)?.namn ?? '(borttagen elev)';
  const poster = amnetsStudioStod(s, amneId);
  const grupper = klassensGrupper(s, amne.klassId).map((g) => ({ g, ids: gruppensElever(s, g, amneId).map((e) => e.id) })).filter((x) => x.ids.length > 0);
  const vaxla = (id: string) => setValda((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));
  const laggTill = () => {
    if (valt === undefined) return;
    try {
      const r = sparaStudioStod(lasStruktur(), { amneId, elevIds: valda, dag: valt.dag, start: valt.start, fran: fran === '' ? valt.start : fran, till: till === '' ? valt.slut : till, franDatum, tillDatum, anteckning });
      const antal = valda.length;
      kor(() => r.s, `✓ Stöd i studion ${studioPassText(valt)}, ${fran === '' ? valt.start : fran}–${till === '' ? valt.slut : till}, för ${antal} ${antal === 1 ? 'elev' : 'elever'} är inlagt.`);
      setValda([]); setAnteckning(''); setFel('');
    } catch (e) { setFel(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <section className="studiostod" role="region" aria-label="Stöd i studion">
      <h3>🏫 Stöd i studion</h3>
      <p className="muted small">Elever som arbetar i studion en del av vissa lektioner. Ange passet, tiden under passet och eleverna — mobilvyn visar det när lektionen börjar.</p>
      {poster.length === 0 && <p className="muted small">Inget stöd i studion är inlagt för {amne.namn}.</p>}
      {poster.length > 0 && (
        <ul className="studiostod-lista" aria-label="Inlagt stöd i studion">
          {poster.map((x) => {
            const p = pass.find((q) => q.dag === x.dag && q.start === x.start);
            return (
              <li key={x.id}>
                <span><b>{p !== undefined ? studioPassText(p) : `pass ${x.start}`}</b> · i studion {x.fran}–{x.till} · {x.elevIds.map(namn).join(', ')}
                  {(x.franDatum !== undefined || x.tillDatum !== undefined) && <span className="muted"> · {x.franDatum !== undefined ? `från ${x.franDatum}` : ''}{x.franDatum !== undefined && x.tillDatum !== undefined ? ' ' : ''}{x.tillDatum !== undefined ? `till och med ${x.tillDatum}` : ''}</span>}
                  {x.anteckning !== undefined && <span className="muted"> · {x.anteckning}</span>}
                  {!studioStodGaller(s, x) && <span className="status warn"> ⚠ Passet finns inte längre i schemat med de här tiderna — stödet visas inte. Ta bort det och lägg in det på rätt pass.</span>}</span>{' '}
                <button className="btn sec sm" aria-label={`Ta bort stödet i studion ${p !== undefined ? studioPassText(p) : x.start} ${x.fran}–${x.till}`} title="Ta bort stödet i studion — går att ångra med ↩"
                  onClick={() => kor(() => taBortStudioStod(lasStruktur(), x.id), '🗑 Stödet i studion är borttaget.')}>🗑 Ta bort</button>
              </li>
            );
          })}
        </ul>
      )}
      {pass.length === 0 ? <p className="status warn">Ämnet har inga pass i schemat — lägg in schemat först.</p> : (
        <div className="studiostod-ny" role="group" aria-label="Nytt stöd i studion">
          <label>Lektion (pass i schemat){' '}
            <select aria-label="Pass för stödet i studion" title="Vilket pass i schemat stödet gäller — varje vecka" value={passVal} onChange={(e) => { setPassVal(Number(e.target.value)); setFran(''); setTill(''); }}>
              {pass.map((p, i) => <option key={`${p.dag}|${p.start}`} value={i}>{studioPassText(p)}</option>)}
            </select></label>{' '}
          <label>i studion från{' '}<input type="time" aria-label="I studion från" title="När under passet eleverna går till studion" value={fran === '' ? valt?.start ?? '' : fran} min={valt?.start} max={valt?.slut} onChange={(e) => setFran(e.target.value)} /></label>{' '}
          <label>till{' '}<input type="time" aria-label="I studion till" title="När under passet eleverna är tillbaka" value={till === '' ? valt?.slut ?? '' : till} min={valt?.start} max={valt?.slut} onChange={(e) => setTill(e.target.value)} /></label>
          <div className="studiostod-elever" role="group" aria-label="Elever med stöd i studion">
            {grupper.map(({ g, ids }) => <button key={g.id} type="button" className="btn sec sm" title={`Markera eleverna i ${g.namn}`} onClick={() => setValda((f) => [...new Set([...f, ...ids])])}>＋ {g.namn}</button>)}
            {elever.map((e) => <label key={e.id} className="studiostod-elev"><input type="checkbox" checked={valda.includes(e.id)} onChange={() => vaxla(e.id)} /> {e.namn}</label>)}
          </div>
          <label>Gäller från{' '}<input type="date" aria-label="Stödet gäller från" title="Lämna tomt om stödet gäller hela läsåret" value={franDatum} onChange={(e) => setFranDatum(e.target.value)} /></label>{' '}
          <label>till och med{' '}<input type="date" aria-label="Stödet gäller till och med" title="Lämna tomt om stödet gäller tills vidare. Samma datum som från = en enda lektion" value={tillDatum} onChange={(e) => setTillDatum(e.target.value)} /></label>{' '}
          <label>Anteckning{' '}<input type="text" aria-label="Anteckning om stödet i studion" title="Valfritt, t.ex. vem som tar emot i studion" value={anteckning} onChange={(e) => setAnteckning(e.target.value)} /></label>{' '}
          <button className="btn sm" disabled={valda.length === 0} title={valda.length === 0 ? 'Välj minst en elev' : 'Lägg in stödet i studion — går att ångra med ↩'} onClick={laggTill}>➕ Lägg in stöd i studion</button>
          {fel !== '' && <p className="status err" role="alert">✗ {fel}</p>}
        </div>
      )}
    </section>
  );
}
