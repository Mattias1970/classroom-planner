/**
 * Del 269 · Ett kapitel planeras en gång och används i alla klasser. Knappen ligger under Vägen till provet:
 * kapitlets lektioner, ordning, antal delar, egna moment och lektionskort (genomgång, filmer, läxa, exit ticket,
 * BAM …) läggs in i de andra klasserna som har samma ämne och bok — på varje klass egna pass. Lektioner som en
 * klass redan har gjort ändras inte. Allt görs i ett steg som går att ångra.
 */
import { useMemo, useState } from 'react';
import { anvandKapitelIKlass, foljbaraAmnen, gruppensElever, klassensGrupper, kopieraGruppLektioner, type KapitelIKlass, type Struktur } from '@planner/kernel';
import { GruppRedigering } from './PlaneringsGrupper.js';
import { dagOchDatum } from './flytt.js';
import { lasStruktur } from './store.js';

const ord = (n: number, en: string, flera: string) => `${n} ${n === 1 ? en : flera}`;

/** Vad som händer i en klass, på en rad. */
export function kapitelIKlassText(r: KapitelIKlass): string {
  if (!r.andrad) {
    return r.orsak === 'genomfort' ? 'kapitlet är redan genomfört här — inget ändras'
      : r.orsak === 'saknas' ? 'kapitlet finns inte i klassens kommande planering — inget ändras'
        : 'har redan samma planering av kapitlet';
  }
  return [
    `${ord(r.lektioner, 'lektion', 'lektioner')} ${dagOchDatum(r.fran)} – ${dagOchDatum(r.till)}`,
    ...(r.nya > 0 ? [`${ord(r.nya, 'ny', 'nya')}`] : []),
    ...(r.borttagna > 0 ? [`${ord(r.borttagna, 'tas bort', 'tas bort')}`] : []),
    ...(r.redanGjorda > 0 ? [`${ord(r.redanGjorda, 'redan gjord hoppas över', 'redan gjorda hoppas över')}`] : []),
    ...(r.kort > 0 ? [`${ord(r.kort, 'lektionskort', 'lektionskort')} följer med`] : []),
  ].join(' · ');
}

export function KapitelTillKlasser({ s, amneId, kapitel, kapitelNamn, idag, kor }: {
  s: Struktur; amneId: string; kapitel: number; kapitelNamn: string; idag: string;
  kor: (fn: () => Struktur, m: string) => void;
}) {
  const [oppen, setOppen] = useState(false);
  const [bort, setBort] = useState<Set<string>>(new Set());
  const [nyGrupp, setNyGrupp] = useState<string | null>(null);          // ämnes-id för klassen som får en ny grupp
  const klassNamn = (id: string) => s.klasser.find((k) => k.id === s.amnen.find((a) => a.id === id)?.klassId)?.namn ?? '';
  const har = klassNamn(amneId);
  const andra = useMemo(() => foljbaraAmnen(s, amneId), [s, amneId]);
  // Förhandsvisning: vad som skulle hända i varje klass (ingenting sparas)
  const forhand = useMemo(() => (!oppen ? [] : andra.map((a) => {
    // Del 273 · klassens grupper finns automatiskt i planeringen; gruppers eget arbete följer med till grupper med samma namn
    const grupper = klassensGrupper(s, a.klassId).map((g) => `${g.namn} (${gruppensElever(s, g, a.id).length})`);
    try {
      const r = anvandKapitelIKlass(s, amneId, a.id, kapitel, idag);
      return { amne: a, r, fel: null as string | null, grupper, gruppKopia: kopieraGruppLektioner(r.s, amneId, a.id, kapitel, idag).antal };
    } catch (e) { return { amne: a, r: null, fel: (e as Error).message, grupper, gruppKopia: 0 }; }
  })), [oppen, andra, s, amneId, kapitel, idag]);
  const kanLaggas = (x: typeof forhand[number]) => x.r !== null && (x.r.andrad || x.gruppKopia > 0);
  const valda = forhand.filter((x) => kanLaggas(x) && !bort.has(x.amne.id));
  const gruppText = (x: typeof forhand[number]) => (x.gruppKopia > 0 ? ` · ${ord(x.gruppKopia, 'gruppanpassning', 'gruppanpassningar')} följer med` : '');

  const laggIn = () => {
    const namn = valda.map((x) => klassNamn(x.amne.id));
    if (!window.confirm(`Lägga in ${har}:s planering av kapitel ${kapitel} ${kapitelNamn} i ${namn.join(', ')}?\n\n${valda.map((x) => `• ${klassNamn(x.amne.id)}: ${kapitelIKlassText(x.r!)}${gruppText(x)}`).join('\n')}\n\nLektionerna läggs på varje klass egna pass. Lektioner som har varit ändras inte. Du kan ångra med ↩ eller Ctrl+Z.`)) return;
    kor(() => valda.reduce((ut, x) => kopieraGruppLektioner(anvandKapitelIKlass(ut, amneId, x.amne.id, kapitel, idag).s, amneId, x.amne.id, kapitel, idag).s, lasStruktur()),
      `Kapitel ${kapitel} ${kapitelNamn} från ${har} är inlagt i ${namn.join(', ')} — på klassernas egna pass. Ångra med ↩ eller Ctrl+Z.`);
    setOppen(false);
  };

  return (
    <div className="kap-klasser no-print">
      <button type="button" className={`btn sm ${oppen ? '' : 'sec'}`} aria-expanded={oppen}
        title={`Använd den här klassens planering av kapitel ${kapitel} i de andra klasserna som har samma ämne och bok — lektionerna läggs automatiskt på varje klass eget schema`}
        onClick={() => setOppen(!oppen)}>📤 Använd kapitlet i andra klasser</button>
      {oppen && (
        <div className="kap-klasser-ruta" role="region" aria-label={`Använd kapitel ${kapitel} i andra klasser`}>
          <b>Kapitel {kapitel} {kapitelNamn} från {har} → andra klasser</b>
          {andra.length === 0
            ? <p className="small muted">Ingen annan klass har det här ämnet med samma bok och en planering.</p>
            : (
              <>
                <ul className="kap-klasser-lista">
                  {forhand.map((x) => {
                    const kan = kanLaggas(x);
                    return (
                      <li key={x.amne.id}>
                        <label title={kan ? `Bocka ur för att lämna ${klassNamn(x.amne.id)} som den är` : `Inget att lägga in i ${klassNamn(x.amne.id)}`}>
                          <input type="checkbox" aria-label={`Lägg in i ${klassNamn(x.amne.id)}`} disabled={!kan} checked={kan && !bort.has(x.amne.id)}
                            onChange={() => setBort((b) => { const n = new Set(b); if (n.has(x.amne.id)) n.delete(x.amne.id); else n.add(x.amne.id); return n; })} />{' '}
                          <b>{klassNamn(x.amne.id)}</b>
                        </label>
                        <span className={kan ? '' : 'muted'}> — {x.fel !== null ? `✗ ${x.fel}` : `${kapitelIKlassText(x.r!)}${gruppText(x)}`}</span>
                        <div className="small kap-klasser-grupper" aria-label={`Grupper i ${klassNamn(x.amne.id)}`}>
                          👥 {x.grupper.length === 0 ? 'Inga grupper i klassen.' : `Grupper som finns i planeringen: ${x.grupper.join(', ')} — de följer klassens lektioner med sin egen BAM och sitt eget arbete.`}{' '}
                          <button type="button" className="linkbtn" aria-expanded={nyGrupp === x.amne.id} title={`Skapa en grupp elever i ${klassNamn(x.amne.id)} — den finns sedan i planeringen och kan få egen BAM och eget arbete`}
                            onClick={() => setNyGrupp(nyGrupp === x.amne.id ? null : x.amne.id)}>➕ Ny grupp i {klassNamn(x.amne.id)}</button>
                        </div>
                        {nyGrupp === x.amne.id && <GruppRedigering s={s} klassId={x.amne.klassId} amneId={x.amne.id} kor={kor} onKlar={() => setNyGrupp(null)} />}
                      </li>
                    );
                  })}
                </ul>
                <div className="rad" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button type="button" className="btn sm" disabled={valda.length === 0}
                    title="Lägg in kapitlet i de ikryssade klasserna — appen visar först vad som händer i varje klass, och allt går att ångra i ett steg"
                    onClick={laggIn}>✅ Lägg in i {valda.length === 1 ? klassNamn(valda[0].amne.id) : `${valda.length} klasser`}</button>
                  <button type="button" className="btn sec sm" title="Stäng utan att ändra något" onClick={() => setOppen(false)}>Stäng</button>
                </div>
              </>
            )}
          <small className="muted">Det som följer med: kapitlets lektioner i samma ordning, antal lektioner per avsnitt, egna moment (repetition, genomgångar, diagnoser …) och lektionskorten med genomgång, filmer, läxa, läxförhör, exit ticket och BAM. Varje klass får lektionerna på sina egna pass, och kapitlen före och efter står kvar. Lektioner som en klass redan har gjort ändras inte. Socrative-rum, anteckningar och avklarad-kryss är klassens egna, och laborationer ligger kvar som de är.</small>
        </div>
      )}
    </div>
  );
}
