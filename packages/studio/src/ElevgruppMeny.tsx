/**
 * Del 315 · Menyn 👥 Elevgrupper. Alla klassers grupper på ett ställe: överst en översikt per klass (nivå, elever,
 * resultatgrupper), sedan en klass och ett ämne att arbeta i — där ligger samma redigering som under ämnets flik
 * 👥 Grupper (ny grupp, nivå, elever, egen BAM, gruppens lektioner och dokument).
 *
 * Riskzon-eleverna läggs in automatiskt: när menyn öppnas får varje klass med elever och ämnen en stödgrupp som tar
 * med eleverna i Riskzon (`autoRiskzonGrupper`). Har klassen redan en egen grupp på stödnivå skapas ingen till —
 * då föreslås det att den gruppen tar med Riskzon. En stödgrupp som läraren tar bort skapas inte igen.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  GRUPP_NIVA_NAMN, GRUPP_NIVA_PRICK, autoRiskzonGrupper, gruppensElever, gruppensNiva, gruppensResultatgrupper, klassensGrupper, sorteraKlasser, sparaGrupp,
  type Struktur,
} from '@planner/kernel';
import { PlaneringsGrupper } from './PlaneringsGrupper.js';
import { lasStruktur } from './store.js';

const elevOrd = (n: number) => `${n} ${n === 1 ? 'elev' : 'elever'}`;

/** Klasserna i läsåret (alla klasser när inget läsår är valt), i bokstavsordning. */
export function gruppMenyKlasser(s: Struktur, skolarId: string | undefined): Struktur['klasser'] {
  return sorteraKlasser(s.klasser.filter((k) => skolarId === undefined || skolarId === '' || s.tjanster.find((t) => t.id === k.tjanstId)?.skolarId === skolarId));
}

export function ElevgruppMeny({ s, skolarId, klassId: klassIn, amneId: amneIn, idag: idagIn, kor, meddela }: {
  s: Struktur; skolarId: string | undefined;
  /** Klassen och ämnet som är valda i sidhuvudets filter — menyn öppnas på dem. */
  klassId?: string; amneId?: string;
  idag?: string;
  kor: (fn: () => Struktur, m: string) => void;
  meddela?: (m: string) => void;
}) {
  const idag = idagIn ?? new Date().toISOString().slice(0, 10);
  const klasser = gruppMenyKlasser(s, skolarId);
  const klassIds = klasser.map((k) => k.id).join(',');

  // Riskzon-eleverna läggs in automatiskt — en gång, när menyn öppnas (och när en ny klass dyker upp)
  useEffect(() => {
    const r = autoRiskzonGrupper(lasStruktur(), klassIds === '' ? [] : klassIds.split(','));
    if (r.skapade.length === 0) return;
    const namn = r.skapade.map((x) => r.s.klasser.find((k) => k.id === x.klassId)?.namn ?? '').filter((x) => x !== '').join(', ');
    kor(() => r.s, `Stödgruppen är skapad i ${namn}: den tar med eleverna i Riskzon automatiskt — i varje ämne de som är i Riskzon i just det ämnet. Ångra med ↩ eller Ctrl+Z.`);
  }, [klassIds]); // eslint-disable-line react-hooks/exhaustive-deps

  const forslag = useMemo(() => autoRiskzonGrupper(s, klasser.map((k) => k.id)).forslag, [s, klassIds]); // eslint-disable-line react-hooks/exhaustive-deps

  const startKlass = klasser.find((k) => k.id === klassIn)?.id ?? klasser.find((k) => s.amnen.some((a) => a.id === amneIn && a.klassId === k.id))?.id ?? klasser[0]?.id ?? '';
  const [klassId, setKlassId] = useState(startKlass);
  const valdKlass = klasser.some((k) => k.id === klassId) ? klassId : startKlass;
  const amnen = s.amnen.filter((a) => a.klassId === valdKlass).sort((a, b) => a.namn.localeCompare(b.namn, 'sv'));
  const [amneId, setAmneId] = useState(amneIn ?? '');
  const valtAmne = amnen.find((a) => a.id === amneId) ?? amnen.find((a) => a.id === amneIn) ?? amnen[0];

  if (klasser.length === 0) return <p className="muted">Inga klasser än. Lägg till klasser, elever och ämnen under Struktur & inställningar, så kan klasserna få grupper.</p>;

  return (
    <div className="elevgrupp-meny" aria-label="Elevgrupper">
      <p className="small muted" style={{ marginTop: 0 }}>
        En elevgrupp följer klassens <b>gemensamma planering</b> — samma lektioner, mål och begrepp — men kan ha egen nivå, eget arbete, egen BAM, film och material.
        Nivån ger också gruppens startuppgift: <b>🟢 stöd</b> (grön), <b>🔵 ordinarie</b> (blå, klassen) och <b>🔴 högre</b> (röd).
        Stödgruppen tar med eleverna i <b>Riskzon</b> automatiskt, ämne för ämne, och räknas om när nya resultat kommer in.
      </p>

      <table className="tbl small elevgrupp-tabell" aria-label="Grupperna per klass">
        <thead><tr><th>Klass</th><th>Grupp</th><th>Nivå</th><th>Elever (alla ämnen)</th><th>Resultatgrupper</th></tr></thead>
        <tbody>
          {klasser.map((k) => {
            const grupper = klassensGrupper(s, k.id);
            const f = forslag.find((x) => x.klassId === k.id);
            const fg = f === undefined ? undefined : grupper.find((g) => g.id === f.gruppId);
            if (grupper.length === 0) {
              return <tr key={k.id}><td><b>{k.namn}</b></td><td colSpan={4} className="muted">{s.amnen.some((a) => a.klassId === k.id) && s.elever.some((e) => e.klassId === k.id) ? 'inga grupper' : 'inga grupper — klassen saknar elever eller ämnen'}</td></tr>;
            }
            return grupper.map((g, i) => {
              const elever = gruppensElever(s, g);
              return (
                <tr key={g.id} className={k.id === valdKlass ? 'vald' : undefined}>
                  {i === 0 && <td rowSpan={grupper.length}><button type="button" className={`btn sm ${k.id === valdKlass ? '' : 'sec'}`} aria-pressed={k.id === valdKlass} aria-label={`Visa grupperna i ${k.namn}`} title={`Arbeta med grupperna i ${k.namn} här nedanför`} onClick={() => setKlassId(k.id)}>{k.namn}</button></td>}
                  <td><b>{g.namn}</b>{g.automatisk === 'riskzon' && <span className="grupp-auto-marke" title="Eleverna i Riskzon är med automatiskt — i varje ämne de som är i Riskzon i just det ämnet">Riskzon automatiskt</span>}
                    {fg !== undefined && fg.id === g.id && (
                      <button type="button" className="linkbtn" title={`Låt ${g.namn} ta med eleverna i Riskzon automatiskt, så att de inte behöver läggas in för hand. Ångra med ↩ eller Ctrl+Z`}
                        onClick={() => { const r = sparaGrupp(lasStruktur(), { id: g.id, klassId: k.id, namn: g.namn, elevIds: g.elevIds, automatisk: 'riskzon' }); kor(() => r.s, `${g.namn} i ${k.namn} tar nu med eleverna i Riskzon automatiskt.`); }}>
                        {' '}➕ ta med Riskzon automatiskt</button>
                    )}</td>
                  <td>{GRUPP_NIVA_PRICK[gruppensNiva(g)]} {GRUPP_NIVA_NAMN[gruppensNiva(g)]}</td>
                  <td>{elever.length === 0 ? <span className="muted">{g.automatisk === 'riskzon' ? 'ingen i Riskzon just nu' : '—'}</span> : `${elevOrd(elever.length)}: ${elever.map((e) => e.namn).join(', ')}`}</td>
                  <td>{gruppensResultatgrupper(s, g).text || '—'}</td>
                </tr>
              );
            });
          })}
        </tbody>
      </table>

      <div className="rad" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'flex-end', margin: '12px 0 8px' }}>
        <label className="small">Klass<br />
          <select aria-label="Klass för elevgrupperna" title="Klassen vars grupper du arbetar med här nedanför" value={valdKlass} onChange={(e) => setKlassId(e.target.value)}>
            {klasser.map((k) => <option key={k.id} value={k.id}>{k.namn}</option>)}
          </select></label>
        <label className="small">Ämne<br />
          <select aria-label="Ämne för elevgrupperna" title="Ämnet där du ser gruppernas elever, lektioner, BAM och dokument — gruppen gäller i alla klassens ämnen" value={valtAmne?.id ?? ''} disabled={amnen.length === 0} onChange={(e) => setAmneId(e.target.value)}>
            {amnen.length === 0 && <option value="">—</option>}
            {amnen.map((a) => <option key={a.id} value={a.id}>{a.namn}</option>)}
          </select></label>
      </div>
      {valtAmne === undefined
        ? <p className="muted small">Klassen har inga ämnen än.</p>
        : <PlaneringsGrupper s={s} amneId={valtAmne.id} idag={idag} kor={kor} bok={s.bocker.find((b) => b.id === valtAmne.bokId)} meddela={(m) => meddela?.(m)} />}
    </div>
  );
}
