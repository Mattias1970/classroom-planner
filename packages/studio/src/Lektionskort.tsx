/**
 * Del 314 · Lektionskortet i Lektionsplan, uppbyggt av block.
 *
 * Till vänster lektionens förlopp: BAM-delarna med klockslag, och vad varje del innehåller. Till höger det som hör
 * till förberedelserna: mål, begrepp och läxa, flippat klassrum, material, grupperna (Grön, Blå, Röd) och stödet i
 * studion. Block utan innehåll syns inte på kortet — de står under ”Inte ifyllt” och öppnas med ett klick. Ett
 * moment som läggs till hamnar i lektionens egna BAM-delar och tar sin tid från arbetet.
 *
 * Allt som skrivs sparas i lektionsplanen när man lämnar fältet (samma lektionsplan som Detaljplaneringen).
 */
import { useEffect, useState, type ReactNode } from 'react';
import {
  GRUPP_NIVA_FARG, GRUPP_NIVA_NAMN, SIDOBLOCK, SIDOBLOCK_FALT, SIDOBLOCK_NAMN,
  arMatematik, arbetsNivaer, bamAvvikelse, begreppForLektion, bokHarNivaer, delkapitelUrAvsnitt, effektivaNivaer, foreslagnaRum,
  hamtaLektionsplan, kortetsFilmer, laggTillMoment, lektionensBam, lektionensFilmTitlar, lektionensGrupper, lektionensLaxa, lektionensMal,
  lektionensMoment, lektionensStartuppgift, lektionsNamn, momentAttLaggaTill, momentTyp, sattLektionsplan, sattMomentText, sidoblocken, standardBamDelar, startuppgiftNamn,
  startuppgiftensFiler, START_NIVAER, START_NIVA_NAMN, type StartNiva,
  studioStodForPass, taBortMoment, tavelrubrik, tillMin, MINSTA_ARBETE,
  type BamDel, type Bok, type KortMoment, type LektionsPlan, type MomentTyp, type PlaneradLektion, type SidoBlock, type Struktur,
} from '@planner/kernel';
import { lasStruktur } from './store.js';
import { oppnaStartuppgift, useStartuppgiftsFiler } from './materialarkiv.js';

type Kor = (fn: () => Struktur, m: string) => void;

/** Färgen på momentets punkt och rubrik i tidslinjen. */
export const MOMENT_FARG: Record<MomentTyp, string> = {
  startuppgift: '#C2410C', laxforhor: '#1A2A6B', film: '#0F766E', genomgang: '#6D28D9', arbete: '#15803D', exit: '#2F5AA8',
  avslutning: '#5B6B80', laboration: '#A16207', magma: '#7E22CE', instruktion: '#5B6B80', prov: '#B91C1C', annat: '#475569',
};
const NIVA_TEXT = ['introduktion', 'E-nivå', 'C/A-nivå'] as const;
const STARTFARGER: Record<StartNiva, string> = { gron: '#15803D', bla: '#1D4ED8', rod: '#B91C1C' };
const har = (v: string | undefined | null): v is string => typeof v === 'string' && v.trim() !== '' && v.trim() !== '—';
const rader = (t: string) => t.split('\n').map((x) => x.replace(/^\s*[-•*–·]\s*/u, '').trim()).filter((x) => x !== '');

/** Ett textfält som sparas när man lämnar det (eller trycker Enter i ett enradsfält). */
function Falt({ etikett, varde, platshallare = '', flerRader = false, onSpara }: {
  etikett: string; varde: string; platshallare?: string; flerRader?: boolean; onSpara: (v: string) => void;
}) {
  const [v, setV] = useState(varde);
  useEffect(() => setV(varde), [varde]);
  const spara = () => { if (v.trim() !== varde.trim()) onSpara(v.trim()); };
  return (
    <label className="lk-falt">{etikett}
      {flerRader
        ? <textarea aria-label={etikett} rows={3} value={v} placeholder={platshallare} onChange={(e) => setV(e.target.value)} onBlur={spara} />
        : <input aria-label={etikett} value={v} placeholder={platshallare} onChange={(e) => setV(e.target.value)} onBlur={spara}
            onKeyDown={(e) => { if (e.key === 'Enter') spara(); }} />}
    </label>
  );
}

/** Filmerna på kortet: listan med ✕ och ett fält för en ny film. */
function FilmFalt({ filmer, onSpara }: { filmer: Array<{ titel: string; url: string }>; onSpara: (lista: string[], m: string) => void }) {
  const [titel, setTitel] = useState('');
  const [url, setUrl] = useState('');
  const lista = filmer.map((f) => `${f.titel}|${f.url}`);
  return (
    <div className="lk-filmfalt">
      {filmer.map((f, i) => (
        <div key={`${f.url}-${i}`} className="lk-film-rad">
          <span>🎬 {f.titel}</span>
          <button type="button" className="icon-btn" aria-label={`Ta bort filmen ${f.titel}`} title="Ta bort filmen från lektionen"
            onClick={() => onSpara(lista.filter((_, j) => j !== i), `Filmen ”${f.titel}” är borttagen från lektionen.`)}>✕</button>
        </div>
      ))}
      <div className="lk-film-ny">
        <input aria-label="Filmens titel" placeholder="Titel" value={titel} onChange={(e) => setTitel(e.target.value)} />
        <input aria-label="Filmens länk" placeholder="https://binogi.se/…" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button type="button" className="btn sec sm" disabled={url.trim() === ''} title="Lägg till filmen på lektionen"
          onClick={() => { const t = titel.trim() !== '' ? titel.trim() : url.trim(); onSpara([...lista, `${t}|${url.trim()}`], `Filmen ”${t}” är tillagd på lektionen.`); setTitel(''); setUrl(''); }}>Lägg till film</button>
      </div>
    </div>
  );
}

export function Lektionskort(props: {
  rad: PlaneradLektion; bok: Bok; amnesNamn: string; klassNamn: string;
  rum: string; grupp?: 'A' | 'B'; nr: number; onStang: () => void;
  /** Lektionens nummer inom kapitlet — till startuppgiftens namn ('Kap 3 - Start Lektion 4'). */
  lektionIKapitel?: number;
  s?: Struktur; amneId?: string; lektionsIndex?: number; kor?: Kor;
}) {
  const { rad, bok, amnesNamn, klassNamn, rum, grupp, nr, onStang, lektionIKapitel, s, amneId, lektionsIndex, kor } = props;
  const l = rad.lektion;
  const start = rad.start ?? '08:10';
  const slut = rad.slutTid ?? '09:10';
  const kanAndra = s !== undefined && amneId !== undefined && lektionsIndex !== undefined && kor !== undefined;
  const lp = s !== undefined && amneId !== undefined && lektionsIndex !== undefined ? hamtaLektionsplan(s, amneId, lektionsIndex) : null;
  const amne = s?.amnen.find((a) => a.id === amneId);
  const lb = s !== undefined ? lektionensBam(s, amnesNamn, rad.datum, l.typ, lp?.bam, { bokId: bok.id, kapitel: rad.kapitel, avsnitt: l.avsnitt }) : null;
  const delar = lb !== null ? lb.delar : lp?.bam;
  const moment = lektionensMoment(l, start, slut, delar);
  const begrepp = har(lp?.begreppText) ? lp.begreppText.split(',').map((b) => b.trim()).filter((b) => b !== '') : begreppForLektion(bok, rad.kapitel, l);
  const sido = sidoblocken(l, lp, moment, begrepp);
  const matte = arMatematik(bok.amne, amnesNamn);
  const nivaBok = bokHarNivaer(bok);
  const eff = effektivaNivaer(l, lp);
  const { minimum } = arbetsNivaer(l);
  const N = bok.nivaer;
  const nivaNamn = [N.niva1, N.niva2, N.niva3] as const;
  const nivaUppg = [eff.niva1, eff.niva2, eff.niva3] as const;
  const dk = delkapitelUrAvsnitt(l.avsnitt);
  const forslag = dk !== null ? foreslagnaRum(amnesNamn, dk.kap, dk.del) : null;
  const avvik = delar !== undefined ? bamAvvikelse(start, slut, delar) : 0;
  const total = Math.max(0, tillMin(slut) - tillMin(start));
  // Arbetet som tar resten av tiden kan bli kort när moment läggs till
  const arbetsdel = delar?.find((d) => d.resten === true && momentTyp(d.namn) === 'arbete');
  const arbetsMinuter = moment.find((m) => m.typ === 'arbete')?.minuter ?? 0;
  const kortArbete = arbetsdel !== undefined && arbetsMinuter < MINSTA_ARBETE;
  const namn = lektionsNamn(l, lp);
  const lektionText = `lektion ${nr} (${namn})`;
  const grupper = s !== undefined && amne !== undefined && lb !== null && lektionsIndex !== undefined ? lektionensGrupper(s, amne, bok, rad, lektionsIndex, lp, lb, grupp) : [];
  const studio = s !== undefined && amneId !== undefined && rad.datum !== null && rad.start !== null ? studioStodForPass(s, amneId, rad.datum, rad.start, grupp) : [];
  const nyaMoment = momentAttLaggaTill(moment, matte);

  // Del 316 · Startuppgiftens filer i datarepot: lärarens val på lektionssidan går före lektionsnumret
  const material = useStartuppgiftsFiler();
  const [suFel, setSuFel] = useState<string | null>(null);
  const suVal = s !== undefined && amneId !== undefined && lektionsIndex !== undefined && grupp !== 'B' ? lektionensStartuppgift(s, amneId, lektionsIndex) : null;

  // Block som läraren öppnat utan innehåll, och block som visar sina fält
  const [oppna, setOppna] = useState<SidoBlock[]>([]);
  const [andrar, setAndrar] = useState<string[]>([]);
  const redigerar = (k: string) => andrar.includes(k);
  const vaxla = (k: string) => setAndrar((a) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k]));

  // ── Att spara ──
  const bas = (): LektionsPlan => hamtaLektionsplan(lasStruktur(), amneId!, lektionsIndex!) ?? { id: `lp-${amneId}-${lektionsIndex}`, amneId: amneId!, lektionsIndex: lektionsIndex! };
  const satt = (delta: Partial<LektionsPlan>, m: string) => {
    if (!kanAndra) return;
    kor(() => {
      const nu: LektionsPlan = { ...bas(), ...delta };
      for (const [k, v] of Object.entries(delta)) if (v === '' || (Array.isArray(v) && v.length === 0)) delete (nu as unknown as Record<string, unknown>)[k];
      return sattLektionsplan(lasStruktur(), nu);
    }, m);
  };
  const sparat = (vad: string, v: string) => (v === '' ? `${vad} är borttaget från ${lektionText}.` : `${vad} är sparat på ${lektionText}.`);
  const tom = (id: SidoBlock) => {
    if (!kanAndra) return;
    kor(() => {
      const nu = { ...bas() } as unknown as Record<string, unknown>;
      for (const f of SIDOBLOCK_FALT[id]) delete nu[f];
      return sattLektionsplan(lasStruktur(), nu as unknown as LektionsPlan);
    }, `${SIDOBLOCK_NAMN[id]} är tömt på ${lektionText} — blocket ligger under Inte ifyllt (↩ Ångra finns).`);
    setAndrar((a) => a.filter((x) => x !== `s:${id}`));
  };
  /** Delarna att utgå från när tidslinjen ändras: de som gäller nu, annars appens standard. */
  const bamBas = (): BamDel[] => (delar !== undefined ? delar.map((d) => ({ ...d })) : standardBamDelar(l, start, slut));
  const plats = (m: KortMoment) => m.index ?? moment.indexOf(m);
  const momentNyckel = (m: Pick<KortMoment, 'typ' | 'namn'>) => `m:${m.typ === 'annat' ? m.namn : m.typ}`;

  // ── Momenten i tidslinjen ──
  const quizLax = har(lp?.laxforhorRum) ? lp.laxforhorRum.trim() : har(l.socStart) ? l.socStart.trim() : null;
  const quizExit = har(lp?.exitQuiz) ? lp.exitQuiz.trim() : har(l.exit) ? l.exit.trim() : null;
  const kortFilmer = kortetsFilmer(lp);
  const filmForslag = kortFilmer.length === 0 ? lektionensFilmTitlar(bok, rad, lp) : [];
  const momentText = (m: KortMoment) => m.text !== null && <p className="lk-text">{m.text}</p>;

  const innehall = (m: KortMoment): ReactNode => {
    switch (m.typ) {
      case 'startuppgift': {
        const dokument = suVal?.kalla === 'larare' && suVal.namn !== null ? suVal.namn
          : suVal?.kalla === 'ingen' ? null
            : lektionIKapitel !== undefined && lektionIKapitel > 0 ? startuppgiftNamn(rad.kapitel, lektionIKapitel) : null;
        // Del 316 · Versionerna öppnas ur datarepot (pdf i en ny flik, Word laddas ner); utan fil står bara färgen
        const filer = dokument !== null ? startuppgiftensFiler(dokument, bok.id, material.filer) : null;
        const gemensam = filer?.gemensamma.find((f) => !f.facit) ?? null;
        return (<>
          <p>{m.text ?? dokument ?? 'Startuppgift'}{matte ? ' · miniräknarfri' : ''}</p>
          {(matte || filer?.finns === true) && <div className="lk-piller">{START_NIVAER.map((n) => {
            const fil = filer?.uppgift[n] ?? gemensam;
            const prick = <span className="lk-prick-liten" style={{ background: STARTFARGER[n] }} />;
            return fil === null
              ? <span key={n} className="lk-pille" title={dokument !== null ? `${dokument} - ${START_NIVA_NAMN[n].toLowerCase()} finns inte i datarepot ännu` : undefined}>{prick}{START_NIVA_NAMN[n]}</span>
              : <button key={n} type="button" className="lk-pille lk-pille-fil" aria-label={`Öppna startuppgiften ${START_NIVA_NAMN[n]}`} title={`${fil.typ === 'pdf' ? 'Öppna' : 'Ladda ner'} ${fil.filnamn} ur datarepot`}
                onClick={() => { setSuFel(null); oppnaStartuppgift(fil, 'oppna').catch((e: unknown) => setSuFel(`✗ ${fil.filnamn}: ${e instanceof Error ? e.message : String(e)}`)); }}>{prick}{START_NIVA_NAMN[n]} {fil.typ === 'pdf' ? '📄' : '⬇'}</button>;
          })}</div>}
          {suFel !== null && <p className="status warn small" role="alert">{suFel}</p>}
        </>);
      }
      case 'laxforhor':
        if (l.typ === 'laboration') return <p className="muted">Inget läxförhör på laborationer.</p>;
        return (<>
          <p>Socrative · rum <b>{rum}</b>{quizLax !== null ? <> · {quizLax}</> : null}. Läxan är delkapitlets begrepp.</p>
          {momentText(m)}
        </>);
      case 'film':
        return (<>
          {kortFilmer.length > 0
            ? <ul className="lk-lista">{kortFilmer.map((f, i) => <li key={i}>🎬 {f.url !== '' ? <a href={f.url} target="_blank" rel="noreferrer">{f.titel}</a> : f.titel}</li>)}</ul>
            : <p className="muted">{filmForslag.length > 0 ? `Ingen film vald · förslag: ${filmForslag.slice(0, 3).join(' · ')}` : 'Ingen film vald.'}</p>}
          {momentText(m)}
        </>);
      case 'genomgang': {
        const text = har(lp?.genomgang) ? lp.genomgang.trim() : har(l.genomgang) ? l.genomgang.trim() : null;
        const ex = har(lp?.exempelRakna) ? lp.exempelRakna.trim() : nivaBok && har(l.ex) ? l.ex.trim() : null;
        const sidor = har(lp?.sidorTeori) ? lp.sidorTeori.trim() : har(l.sidorTeori) ? l.sidorTeori.trim() : null;
        return (<>
          {momentText(m)}
          <p>{text ?? '—'}</p>
          {ex !== null && <p><b>Exempel att räkna tillsammans:</b> {ex}</p>}
          {(sidor !== null || har(lp?.presentation) || har(l.genomgangLank)) && (
            <p className="muted small">{[sidor !== null ? `Teori: ${sidor}` : null, har(lp?.presentation) ? `Presentation: ${lp.presentation.trim()}` : null].filter((x) => x !== null).join(' · ')}
              {har(l.genomgangLank) && <>{sidor !== null || har(lp?.presentation) ? ' · ' : ''}<a href={l.genomgangLank} target="_blank" rel="noreferrer">Genomgångsfilm</a></>}</p>
          )}
        </>);
      }
      case 'arbete':
        if (l.typ === 'laboration') return laboration(m);
        if (!nivaBok) {
          const sidor = har(lp?.sidorTeori) ? lp.sidorTeori.trim() : har(l.sidorTeori) ? l.sidorTeori.trim() : 'delkapitlet';
          return (<>
            {har(lp?.vadGora) && <p>{lp.vadGora.trim()}</p>}
            {momentText(m)}
            <p>Läs {sidor} och besvara <i>{har(l.ex) ? l.ex.trim() : 'Testa dig själv'}</i> skriftligt.</p>
          </>);
        }
        return (<>
          {har(lp?.vadGora) && <p>{lp.vadGora.trim()}</p>}
          {momentText(m)}
          <p className="small">{l.del === 2 ? `${N.niva2}/${N.niva3}` : `${N.niva1}/${N.niva2}`} · <span className="muted">minimum: {nivaNamn[minimum - 1]}</span></p>
          <div className="lk-nivaer">
            {[0, 1, 2].map((i) => har(nivaUppg[i]) && (
              <div key={i} className={`lk-niva n${i + 1}`}>
                <b>{nivaNamn[i]} – {NIVA_TEXT[i]}</b>
                <span>Uppg. {nivaUppg[i]}</span>
                <small>{i < 2 ? 'Obligatorisk' : 'Frivillig / vid lektionstid'}</small>
              </div>
            ))}
          </div>
          <p className="muted small">Klara uppgifter fotograferas och laddas upp i Teams. Minst {nivaNamn[0]}- och {nivaNamn[1]}-uppgifter är obligatoriska; {nivaNamn[2]} är frivillig fördjupning. Ej klart görs hemma eller på stödtid.</p>
        </>);
      case 'exit':
        return (<>
          <p>Socrative · rum <b>{rum}</b>{quizExit !== null ? <> · {quizExit}</> : null}. Lektionstest på dagens grundläggande uppgifter.</p>
          {momentText(m)}
        </>);
      case 'laboration':
        return laboration(m);
      case 'magma':
        return (<>
          {har(lp?.magma) ? <p><a href={lp.magma.trim()} target="_blank" rel="noreferrer">Magma-aktiviteten</a></p> : <p className="muted">Ingen Magma-aktivitet vald.</p>}
          {momentText(m)}
        </>);
      default:
        return momentText(m) || null;
    }
  };
  function laboration(m: KortMoment): ReactNode {
    return (<>
      {momentText(m)}
      {har(lp?.labFraga) && <p><b>Frågeställning:</b> {lp.labFraga.trim()}</p>}
      {har(lp?.labLank) && <p><a href={lp.labLank.trim()} target="_blank" rel="noreferrer">Laborationen</a></p>}
      {!har(lp?.labFraga) && !har(lp?.labLank) && m.text === null && <p className="muted">Ingen laboration vald.</p>}
    </>);
  }

  const textFalt = (m: KortMoment, etikett = 'Text på tavlan') => (
    <Falt etikett={`${etikett} · ${m.namn}`} varde={m.text ?? ''} platshallare="Det som ska stå på tavlan vid den här delen"
      onSpara={(v) => satt({ bam: sattMomentText(bamBas(), plats(m), v) }, sparat(`Texten vid ${m.namn}`, v))} />
  );
  const labFalt = () => (<>
    <Falt etikett="Länk till laboration" varde={lp?.labLank ?? ''} platshallare="https://…" onSpara={(v) => satt({ labLank: v }, sparat('Länken till laborationen', v))} />
    <Falt etikett="Frågeställning (systematisk undersökning)" flerRader varde={lp?.labFraga ?? ''} platshallare="T.ex. Hur påverkar ljusmängden fotosyntesens hastighet?" onSpara={(v) => satt({ labFraga: v }, sparat('Frågeställningen', v))} />
  </>);

  const redigera = (m: KortMoment): ReactNode => {
    switch (m.typ) {
      case 'laxforhor':
        return <Falt etikett="Läxförhör · quiz" varde={lp?.laxforhorRum ?? ''} platshallare={forslag?.laxforhor ?? (har(l.socStart) ? l.socStart : 'Quizets namn')} onSpara={(v) => satt({ laxforhorRum: v }, sparat('Läxförhörets quiz', v))} />;
      case 'exit':
        return <Falt etikett="Exit ticket · quiz" varde={lp?.exitQuiz ?? ''} platshallare={forslag?.exit ?? (har(l.exit) ? l.exit : 'Quizets namn')} onSpara={(v) => satt({ exitQuiz: v }, sparat('Exit ticketens quiz', v))} />;
      case 'film':
        return <FilmFalt filmer={kortFilmer} onSpara={(lista, msg) => satt({ filmer: lista }, msg)} />;
      case 'genomgang':
        return (<>
          <Falt etikett="Genomgång" flerRader varde={lp?.genomgang ?? ''} platshallare={har(l.genomgang) ? l.genomgang : 'Det du berättar under genomgången …'} onSpara={(v) => satt({ genomgang: v }, sparat('Genomgången', v))} />
          <Falt etikett="Exempel att räkna tillsammans" varde={lp?.exempelRakna ?? ''} platshallare={har(l.ex) ? l.ex : 'T.ex. exempel 1 och 2'} onSpara={(v) => satt({ exempelRakna: v }, sparat('Exemplen', v))} />
          <Falt etikett="Presentation" varde={lp?.presentation ?? ''} platshallare="T.ex. Fotosyntes.pptx" onSpara={(v) => satt({ presentation: v }, sparat('Presentationen', v))} />
        </>);
      case 'arbete':
        if (l.typ === 'laboration') return labFalt();
        return (<>
          <Falt etikett="Vad ska vi göra" varde={lp?.vadGora ?? ''} platshallare="Kort instruktion till eleverna" onSpara={(v) => satt({ vadGora: v }, sparat('Instruktionen', v))} />
          {nivaBok && ([1, 2, 3] as const).map((n) => {
            const falt = `uppgNiva${n}` as const;
            return <Falt key={n} etikett={`Uppgifter ${nivaNamn[n - 1]}`} varde={lp?.[falt] ?? ''} platshallare={har(l[`niva${n}`]) ? l[`niva${n}`] : '—'} onSpara={(v) => satt({ [falt]: v } as Partial<LektionsPlan>, sparat(`Uppgifterna på ${nivaNamn[n - 1]}`, v))} />;
          })}
        </>);
      case 'laboration':
        return (<>{labFalt()}{textFalt(m)}</>);
      case 'magma':
        return <Falt etikett="Magma-aktivitet (länk)" varde={lp?.magma ?? ''} platshallare="https://…" onSpara={(v) => satt({ magma: v }, sparat('Magma-aktiviteten', v))} />;
      default:
        return textFalt(m);
    }
  };

  // ── Blocken inför lektionen ──
  const sidoInnehall = (id: SidoBlock): ReactNode => {
    switch (id) {
      case 'mal': { const r = rader(lektionensMal(l, lp)); return r.length > 1 ? <ul className="lk-lista">{r.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p>{r[0] ?? ''}</p>; }
      case 'begrepp':
        return (<>
          {begrepp.length > 0 && <p>{begrepp.map((b) => <span key={b} className="chip">{b}</span>)}</p>}
          <p className="muted small">Läxa: {lektionensLaxa(lp, begrepp) || '—'}</p>
        </>);
      case 'sammanfattning': return <p>{har(lp?.sammanfattning) ? lp.sammanfattning.trim() : (l.sammanfattning ?? '').trim()}</p>;
      case 'flipp':
        return (
          <div className="lk-flipp">
            <div className="lk-flipp-rubrik">📨 Det här skickas till eleven före lektionen</div>
            {har(lp?.flippTeori) && <p>{lp.flippTeori.trim()}</p>}
            {har(lp?.flippFilm) && <p>🎬 Se filmen: <a href={lp.flippFilm.trim()} target="_blank" rel="noreferrer">{lp.flippFilm.trim()}</a></p>}
            {har(lp?.flippQuiz) && <p>✅ Gör quizet <b>{lp.flippQuiz.trim()}</b> på socrative.com{forslag !== null ? <> · rum <b>{forslag.exit}</b></> : null}</p>}
            {begrepp.length > 0 && <p>💡 Begrepp att kunna: {lektionensLaxa(lp, begrepp)}</p>}
          </div>
        );
      case 'laboration': return laboration({ index: null, typ: 'laboration', namn: 'Laboration', start, slut, minuter: 0, text: null });
      case 'filmer': return <ul className="lk-lista">{kortFilmer.map((f, i) => <li key={i}>🎬 {f.url !== '' ? <a href={f.url} target="_blank" rel="noreferrer">{f.titel}</a> : f.titel}</li>)}</ul>;
      case 'magma': return har(lp?.magma) ? <p><a href={lp.magma.trim()} target="_blank" rel="noreferrer">Magma-aktiviteten</a></p> : null;
      case 'material': return (<><p>{(lp?.material ?? '').trim()}</p><p className="muted small">Står i veckans förberedelser.</p></>);
      case 'anteckning': return <p className="lk-text">{(lp?.anteckning ?? '').trim()}</p>;
    }
  };
  const sidoFalt = (id: SidoBlock): ReactNode => {
    switch (id) {
      case 'mal': return <Falt etikett="Vad ska vi lära oss" flerRader varde={lektionensMal(l, lp)} platshallare="Lektionens mål — en rad per mål" onSpara={(v) => satt({ laraOss: v }, sparat('Målet', v))} />;
      case 'begrepp':
        return (<>
          <Falt etikett="Begrepp (kommaseparerade)" varde={lp?.begreppText ?? ''} platshallare={begreppForLektion(bok, rad.kapitel, l).join(', ')} onSpara={(v) => satt({ begreppText: v }, sparat('Begreppen', v))} />
          <Falt etikett="Läxa" flerRader varde={lp?.laxa ?? ''} platshallare={begrepp.length > 0 ? begrepp.join(', ') : 'Delkapitlets begrepp'} onSpara={(v) => satt({ laxa: v }, sparat('Läxan', v))} />
        </>);
      case 'sammanfattning': return <Falt etikett="Sammanfattning av delkapitlet" flerRader varde={lp?.sammanfattning ?? ''} platshallare={har(l.sammanfattning) ? l.sammanfattning : 'Kort sammanfattning …'} onSpara={(v) => satt({ sammanfattning: v }, sparat('Sammanfattningen', v))} />;
      case 'flipp':
        return (<>
          <Falt etikett="Kort teoritext" flerRader varde={lp?.flippTeori ?? ''} platshallare="Kort teoritext eleven läser hemma …" onSpara={(v) => satt({ flippTeori: v }, sparat('Teoritexten', v))} />
          <Falt etikett="Länk till kort film" varde={lp?.flippFilm ?? ''} platshallare="https://binogi.se/…" onSpara={(v) => satt({ flippFilm: v }, sparat('Filmen till det flippade klassrummet', v))} />
          <Falt etikett="Quiz (namn)" varde={lp?.flippQuiz ?? ''} platshallare={forslag !== null ? `T.ex. ${forslag.exit}` : 'Quiznamn'} onSpara={(v) => satt({ flippQuiz: v }, sparat('Quizet', v))} />
        </>);
      case 'laboration': return labFalt();
      case 'filmer': return <FilmFalt filmer={kortFilmer} onSpara={(lista, msg) => satt({ filmer: lista }, msg)} />;
      case 'magma': return <Falt etikett="Magma-aktivitet (länk)" varde={lp?.magma ?? ''} platshallare="https://…" onSpara={(v) => satt({ magma: v }, sparat('Magma-aktiviteten', v))} />;
      case 'material': return <Falt etikett="Material att förbereda" flerRader varde={lp?.material ?? ''} platshallare="Utskrifter, laborationsmaterial …" onSpara={(v) => satt({ material: v }, sparat('Materialet', v))} />;
      case 'anteckning': return <Falt etikett="Anteckning" flerRader varde={lp?.anteckning ?? ''} platshallare="Det här vill jag minnas om klassen …" onSpara={(v) => satt({ anteckning: v }, sparat('Anteckningen', v))} />;
    }
  };
  const ifyllda = new Set(sido.visade);
  const sidoVisade: SidoBlock[] = SIDOBLOCK.map((b) => b.id).filter((id) => ifyllda.has(id) || (oppna.includes(id) && sido.tomma.includes(id)));
  const tommaKvar = sido.tomma.filter((id) => !oppna.includes(id));

  return (
    <div className="lkort lk" data-testid="lektionskort">
      <div className="lkort-topp">
        <div>
          <div className="tavla" title="Högst upp på tavlan">{tavelrubrik(amnesNamn, start, slut)}</div>
          <h3>Lektion {nr} · {namn} · Del {l.del} <small className="muted">{rad.datum ?? 'ryms ej'}{rad.vecka !== null ? ` · v. ${rad.vecka}` : ''} · {klassNamn}{grupp !== undefined ? ` · Grupp ${grupp}` : ''}</small></h3>
        </div>
        <div className="rad no-print">
          <button className="btn sec" title="Skriv ut lektionskortet — förberedelserna överst, sedan lektionens förlopp" onClick={() => window.print()}>🖨 Skriv ut</button>
          <button className="btn sec" title="Stäng lektionskortet" onClick={onStang}>✕ Stäng</button>
        </div>
      </div>

      <div className="lk-kropp">
        <div className="lk-tidslinje" role="list" aria-label="Lektionens förlopp">
          {moment.map((m, i) => {
            const k = momentNyckel(m);
            const farg = MOMENT_FARG[m.typ];
            return (
              <div key={`${m.namn}-${i}`} className="lk-rad" role="listitem">
                <span className="lk-tid">{m.start}</span>
                <span className="lk-spar" aria-hidden="true"><span className="lk-prick" style={{ background: farg }} />{i < moment.length - 1 && <span className="lk-linje" />}</span>
                <section className={`lk-moment lk-${m.typ}`} aria-label={m.namn}>
                  <header className="lk-moment-huvud">
                    <h4 style={{ color: farg }}>{m.namn}</h4>
                    <span className="muted small">{m.start}–{m.slut} · {m.minuter} min</span>
                    {kanAndra && <button type="button" className={`icon-btn lk-andra no-print${redigerar(k) ? ' act' : ''}`} aria-label={redigerar(k) ? `Klar med ${m.namn}` : `Ändra ${m.namn}`} aria-expanded={redigerar(k)}
                      title={redigerar(k) ? 'Stäng fälten — det du skrivit är sparat' : `Ändra det som hör till ${m.namn.toLowerCase()} på den här lektionen`} onClick={() => vaxla(k)}>{redigerar(k) ? '✓' : '✏'}</button>}
                  </header>
                  {innehall(m)}
                  {kanAndra && redigerar(k) && (
                    <div className="lk-redigera no-print">
                      {redigera(m)}
                      <button type="button" className="btn sec sm lk-ta-bort" title={`Ta bort ${m.namn.toLowerCase()} ur lektionens tidslinje — tiden går till arbetet. Ångra med ↩ eller Ctrl+Z`}
                        onClick={() => { satt({ bam: taBortMoment(bamBas(), plats(m)) }, `${m.namn} är borttaget ur ${lektionText} — tiden går till arbetet (↩ Ångra finns).`); vaxla(k); }}>🗑 Ta bort ur tidslinjen</button>
                    </div>
                  )}
                </section>
              </div>
            );
          })}
          {kortArbete && <p className="status warn small">⚠ Arbetet får {arbetsMinuter === 0 ? 'ingen tid' : `bara ${arbetsMinuter} minuter`} — ta bort ett moment eller korta något i BAM.</p>}
          {avvik !== 0 && <p className="status warn small">⚠ Delarna {avvik > 0 ? `är ${avvik} minuter längre än passet` : `lämnar ${-avvik} minuter över`} ({start}–{slut}).</p>}
          {kanAndra && nyaMoment.length > 0 && (
            <div className="lk-lagg-till no-print" role="group" aria-label="Lägg till moment">
              <span className="muted small">Lägg till moment:</span>
              {nyaMoment.map((n) => (
                <button key={n.namn} type="button" className="chipbtn" title={`Lägg till ${n.namn.toLowerCase()} (${n.minuter} min) i lektionens tidslinje — tiden tas från arbetet`}
                  onClick={() => {
                    const nya = laggTillMoment(bamBas(), n, total);
                    const min = nya.filter((d) => d.namn === n.namn).map((d) => d.minuter).pop() ?? n.minuter;
                    satt({ bam: nya }, `${n.namn} är tillagt på ${lektionText} — ${min} minuter tas från arbetet.`);
                    setAndrar((a) => [...a, momentNyckel({ typ: momentTyp(n.namn), namn: n.namn })]);
                  }}>+ {n.namn}</button>
              ))}
            </div>
          )}
        </div>

        <aside className="lk-infor" aria-label="Inför lektionen">
          <h4 className="lk-infor-rubrik">INFÖR LEKTIONEN</h4>
          {sidoVisade.map((id) => {
            const k = `s:${id}`;
            const tomt = !ifyllda.has(id);
            const oppen = redigerar(k) || tomt;
            return (
              <section key={id} className={`lk-block lk-block-${id}${tomt ? ' lk-nytt' : ''}`} aria-label={SIDOBLOCK_NAMN[id]}>
                <header className="lk-block-huvud">
                  <h5>{SIDOBLOCK_NAMN[id]}</h5>
                  {kanAndra && !tomt && <button type="button" className={`icon-btn lk-andra no-print${redigerar(k) ? ' act' : ''}`} aria-label={redigerar(k) ? `Klar med ${SIDOBLOCK_NAMN[id]}` : `Ändra ${SIDOBLOCK_NAMN[id]}`} aria-expanded={redigerar(k)}
                    title={redigerar(k) ? 'Stäng fälten — det du skrivit är sparat' : `Ändra ${SIDOBLOCK_NAMN[id].toLowerCase()}`} onClick={() => vaxla(k)}>{redigerar(k) ? '✓' : '✏'}</button>}
                </header>
                {!tomt && sidoInnehall(id)}
                {kanAndra && oppen && (
                  <div className="lk-redigera no-print">
                    {sidoFalt(id)}
                    {tomt
                      ? <button type="button" className="btn sec sm" title="Lägg tillbaka blocket under Inte ifyllt" onClick={() => { setOppna((o) => o.filter((x) => x !== id)); setAndrar((a) => a.filter((x) => x !== k)); }}>Dölj</button>
                      : <button type="button" className="btn sec sm" title={`Ta bort allt i ${SIDOBLOCK_NAMN[id].toLowerCase()} på den här lektionen — blocket hamnar under Inte ifyllt. Ångra med ↩ eller Ctrl+Z`} onClick={() => tom(id)}>🗑 Töm</button>}
                  </div>
                )}
              </section>
            );
          })}

          {grupper.length > 0 && (
            <section className="lk-block lk-block-grupper" aria-label="Grupper">
              <header className="lk-block-huvud"><h5>Grupper</h5></header>
              {grupper.map((g) => (
                <p key={g.id} className="lk-grupp">
                  <span className="lk-prick-liten" style={{ background: GRUPP_NIVA_FARG[g.niva] }} />
                  <span><b>{GRUPP_NIVA_NAMN[g.niva]}</b>{g.namn.trim().toLowerCase() !== GRUPP_NIVA_NAMN[g.niva].toLowerCase() ? ` · ${g.namn}` : ''} <span className="muted">({g.antal} {g.antal === 1 ? 'elev' : 'elever'})</span>
                    {g.film !== null && <> · film i stället för genomgången: {g.film}</>}
                    {g.arbete !== '' && <> · {g.arbete}</>}
                    {g.material !== null && <> · material: {g.material}</>}</span>
                </p>
              ))}
              <p className="muted small no-print">Gruppernas arbete, material och film ändras i 🧭 Detaljplanering.</p>
            </section>
          )}

          {studio.length > 0 && (
            <section className="lk-block lk-block-studio" aria-label="Stöd i studion">
              <header className="lk-block-huvud"><h5>Stöd i studion</h5></header>
              {studio.map((x) => <p key={x.id}>{x.fran}–{x.till} · {x.elever.map((e) => e.namn).join(', ')}{x.anteckning !== null ? ` · ${x.anteckning}` : ''}</p>)}
            </section>
          )}

          {kanAndra && tommaKvar.length > 0 && (
            <div className="lk-tomma no-print" role="group" aria-label="Inte ifyllt">
              <p className="muted small">Inte ifyllt · syns inte på kortet</p>
              {tommaKvar.map((id) => (
                <button key={id} type="button" className="lk-tomt" title={SIDOBLOCK.find((b) => b.id === id)?.tips}
                  onClick={() => { setOppna((o) => [...o, id]); setAndrar((a) => [...a, `s:${id}`]); }}>
                  <span>{SIDOBLOCK_NAMN[id]}</span><span className="lk-oppna">Öppna</span>
                </button>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

