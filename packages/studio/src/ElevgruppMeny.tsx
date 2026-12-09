/**
 * Del 315 · Menyn 👥 Elevgrupper. Alla klassers grupper på ett ställe: överst en översikt per klass (nivå, elever,
 * resultatgrupper), sedan en klass och ett ämne att arbeta i — där ligger samma redigering som under ämnets flik
 * 👥 Grupper (ny grupp, nivå, elever, egen BAM, gruppens lektioner och dokument).
 *
 * Del 321 · Färggrupperna Grön, Blå och Röd (alla elever är Blå om inget annat gäller) med rullande 2-veckorssnitt,
 * utvärderingarna och Riskzon-samtalen ligger överst i klassen (`FargGrupper`). Riskzon flyttar inte längre någon
 * automatiskt: grupper som tog med Riskzon får de elever som var med nu som temporärt gröna (`avvecklaAutomatiskRiskzon`).
 */
import { useEffect, useState } from 'react';
import {
  GRUPP_NIVA_NAMN, GRUPP_NIVA_PRICK, avvecklaAutomatiskRiskzon, elevensFarg, gruppensElever, gruppensNiva, gruppensResultatgrupper, klassensGrupper, sorteraKlasser,
  type Struktur,
} from '@planner/kernel';
import { PlaneringsGrupper } from './PlaneringsGrupper.js';
import { FargGrupper } from './FargGrupper.js';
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

  // Del 321 · Riskzon flyttar ingen automatiskt längre: grupper som tog med Riskzon får eleverna som är med nu som
  // temporärt gröna — en gång, när menyn öppnas
  useEffect(() => {
    const nu = lasStruktur();
    if (!(nu.planeringsGrupper ?? []).some((g) => g.automatisk === 'riskzon')) return;
    const r = avvecklaAutomatiskRiskzon(nu, idag);
    kor(() => r.s, `Riskzon flyttar inte längre elever automatiskt — ${r.flyttade.length === 0 ? 'ingen elev var med automatiskt' : `${r.flyttade.length} ${r.flyttade.length === 1 ? 'elev som var med automatiskt är nu temporärt Grön' : 'elever som var med automatiskt är nu temporärt gröna'}`}. Elever i Riskzon visas under Att göra: prata med eleven om Grön. Ångra med ↩ eller Ctrl+Z.`);
  }, [klassIds]); // eslint-disable-line react-hooks/exhaustive-deps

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
        Nivån ger också gruppens startuppgift: <b>🟢 Grön</b>, <b>🔵 Blå</b> (klassen — alla elever är Blå om inget annat gäller) och <b>🔴 Röd</b>.
        Att flyttas till Grön är temporärt och utvärderas varannan vecka. Elever i <b>Riskzon</b> flyttas inte automatiskt — prata med eleven om Grön.
      </p>

      <table className="tbl small elevgrupp-tabell" aria-label="Grupperna per klass">
        <thead><tr><th>Klass</th><th>Grupp</th><th>Nivå</th><th>Elever (alla ämnen)</th><th>Resultatgrupper</th></tr></thead>
        <tbody>
          {klasser.map((k) => {
            const grupper = klassensGrupper(s, k.id);
            if (grupper.length === 0) {
              return <tr key={k.id}><td><b>{k.namn}</b></td><td colSpan={4} className="muted">{s.amnen.some((a) => a.klassId === k.id) && s.elever.some((e) => e.klassId === k.id) ? 'inga grupper' : 'inga grupper — klassen saknar elever eller ämnen'}</td></tr>;
            }
            return grupper.map((g, i) => {
              const elever = gruppensElever(s, g);
              return (
                <tr key={g.id} className={k.id === valdKlass ? 'vald' : undefined}>
                  {i === 0 && <td rowSpan={grupper.length}><button type="button" className={`btn sm ${k.id === valdKlass ? '' : 'sec'}`} aria-pressed={k.id === valdKlass} aria-label={`Visa grupperna i ${k.namn}`} title={`Arbeta med grupperna i ${k.namn} här nedanför`} onClick={() => setKlassId(k.id)}>{k.namn}</button></td>}
                  <td><b>{g.namn}</b></td>
                  <td>{GRUPP_NIVA_PRICK[gruppensNiva(g)]} {GRUPP_NIVA_NAMN[gruppensNiva(g)]}</td>
                  <td>{elever.length === 0 ? <span className="muted">—</span> : `${elevOrd(elever.length)}: ${elever.map((e) => { const f = elevensFarg(s, e.id); return f.farg === 'gron' && gruppensNiva(g) === 'stod' ? `${e.namn} (${f.etikett})` : e.namn; }).join(', ')}`}</td>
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
      {valdKlass !== '' && <FargGrupper s={s} klassId={valdKlass} {...(valtAmne !== undefined ? { amneId: valtAmne.id } : {})} idag={idag} kor={kor} />}
      {valtAmne === undefined
        ? <p className="muted small">Klassen har inga ämnen än.</p>
        : <PlaneringsGrupper s={s} amneId={valtAmne.id} idag={idag} kor={kor} bok={s.bocker.find((b) => b.id === valtAmne.bokId)} meddela={(m) => meddela?.(m)} />}
    </div>
  );
}
