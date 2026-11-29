/**
 * Del 266 · Formuläret som öppnas under en rad i Lektionsplan: lägg till ett moment på passet, eller flytta
 * lektionen till senare. Används både för kommande lektioner och — på lärarens val — för lektioner som har varit,
 * så att planeringen visar vad som faktiskt hände och de kommande lektionerna hamnar rätt.
 */
import { useState } from 'react';
import type { UtkastKort } from '@planner/kernel';

export type MomentTyp = Exclude<UtkastKort['typ'], 'lab'>;
export interface NyttMoment { rubrik: string; typ: MomentTyp; plats: 'pa' | 'efter' }

const TYPER: Array<{ typ: MomentTyp; namn: string }> = [
  { typ: 'lektion', namn: 'Lektion' }, { typ: 'ovning', namn: 'Övning / repetition' }, { typ: 'annat', namn: 'Annat (inställt, friluftsdag …)' },
  { typ: 'diagnos', namn: 'Diagnos' }, { typ: 'prov', namn: 'Prov' },
];
/** Gissar typen ur rubriken — läraren kan alltid välja själv. */
export function momentTypUr(rubrik: string): MomentTyp {
  // Prov och diagnos bara när rubriken börjar så — ”Genomgång av diagnosen” är en vanlig lektion
  return /^\s*(prov|kapiteltest|slutprov)\b/i.test(rubrik) ? 'prov' : /^\s*diagnos\b/i.test(rubrik) ? 'diagnos' : /övning|repetition|träna|räkna/i.test(rubrik) ? 'ovning' : /inställ|friluftsdag|studiedag|utflykt|lov\b/i.test(rubrik) ? 'annat' : 'lektion';
}

export function RadAndring({ typ, lektion, pass, harVarit, senare, onMoment, onFlytta, onStang }: {
  typ: 'moment' | 'senare';
  /** Lektionens namn, t.ex. '3.2 Cirkelns area'. */
  lektion: string;
  /** Passet lektionen ligger på, t.ex. 'fre 13/11'. */
  pass: string;
  harVarit: boolean;
  /** Lektionerna som ligger senare — lektionen kan läggas efter någon av dem. */
  senare: Array<{ nyckel: string; text: string }>;
  onMoment: (m: NyttMoment) => void;
  onFlytta: (efterNyckel: string) => void;
  onStang: () => void;
}) {
  const [rubrik, setRubrik] = useState('');
  const [valdTyp, setValdTyp] = useState<MomentTyp | null>(null);
  const [plats, setPlats] = useState<'pa' | 'efter'>('pa');
  const [efter, setEfter] = useState(senare[0]?.nyckel ?? '');
  const momentTyp = valdTyp ?? momentTypUr(rubrik);

  if (typ === 'moment') {
    return (
      <form className="rad-andring" aria-label={`Lägg till moment vid ${lektion}`} onSubmit={(e) => { e.preventDefault(); if (rubrik.trim() !== '') onMoment({ rubrik: rubrik.trim(), typ: momentTyp, plats }); }}>
        <b>➕ Lägg till moment</b>
        <label>{harVarit ? 'Vad gjordes?' : 'Vad ska läggas in?'}<br />
          <input autoFocus aria-label="Momentets rubrik" value={rubrik} placeholder="t.ex. Repetition, Genomgång av provet, Friluftsdag" style={{ width: 300 }} onChange={(e) => setRubrik(e.target.value)} /></label>
        <label>Typ<br />
          <select aria-label="Momentets typ" value={momentTyp} onChange={(e) => setValdTyp(e.target.value as MomentTyp)}>
            {TYPER.map((t) => <option key={t.typ} value={t.typ}>{t.namn}</option>)}
          </select></label>
        <fieldset className="rad-andring-plats">
          <label><input type="radio" name="moment-plats" aria-label="På det här passet" checked={plats === 'pa'} onChange={() => setPlats('pa')} /> <b>På det här passet ({pass})</b> — {lektion} och lektionerna efter flyttas ett pass senare</label>
          <label><input type="radio" name="moment-plats" aria-label="Efter den här lektionen" checked={plats === 'efter'} onChange={() => setPlats('efter')} /> <b>Efter {lektion}</b> — lektionerna efter flyttas ett pass senare</label>
        </fieldset>
        <span className="rad" style={{ gap: 6 }}>
          <button className="btn sm" type="submit" disabled={rubrik.trim() === ''}>➕ Lägg in momentet</button>
          <button className="btn sec sm" type="button" onClick={onStang}>Avbryt</button>
        </span>
        <small className="muted">Egna prov, diagnoser och laborationer ligger kvar på sina datum. Lektionskorten följer sina lektioner. Går att ångra med ↩.</small>
      </form>
    );
  }
  return (
    <form className="rad-andring" aria-label={`Flytta ${lektion} till senare`} onSubmit={(e) => { e.preventDefault(); if (efter !== '') onFlytta(efter); }}>
      <b>⏩ Flytta till senare</b>
      {senare.length === 0
        ? <span>Det finns ingen senare lektion att lägga {lektion} efter.</span>
        : (
          <label>Lägg {lektion} ({pass}) efter<br />
            <select aria-label="Flytta till efter" value={efter} onChange={(e) => setEfter(e.target.value)}>
              {senare.map((x) => <option key={x.nyckel} value={x.nyckel}>{x.text}</option>)}
            </select></label>
        )}
      <span className="rad" style={{ gap: 6 }}>
        <button className="btn sm" type="submit" disabled={efter === ''}>⏩ Flytta</button>
        <button className="btn sec sm" type="button" onClick={onStang}>Avbryt</button>
      </span>
      <small className="muted">Lektionerna däremellan flyttas ett pass tidigare; det som ligger före och efter står kvar. Blev passet något annat, så att allt ska ett pass senare? Använd <b>➕ Moment</b> i stället. Går att ångra med ↩.</small>
    </form>
  );
}
