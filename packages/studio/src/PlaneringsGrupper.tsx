/**
 * Del 273 · Fliken 👥 Grupper. En planeringsgrupp är en eller flera av klassens elever som följer klassens
 * lektioner (samma lektioner och datum) men kan ha **egen BAM** och **eget arbete** — klassens arbete står då
 * som extra. Gruppen gäller i alla klassens ämnen; här kan elever läggas till eller tas bort i just det här
 * ämnet. Gruppen kan väljas ur resultatgrupperna (Resultat → Trendkluster, t.ex. Riskzon), och vid varje elev
 * står vilken resultatgrupp eleven tillhör.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  ANPASSAD_NOTIS, BAM_TYPER, BAM_TYPNAMN_FLERA, GRUPP_NIVAER, GRUPP_NIVA_FARG, GRUPP_NIVA_NAMN, GRUPP_NIVA_PRICK, KLUSTER_NAMN, automatiskaElevIds, amnesPlanFor, bamAvvikelse, bamGruppFor, bamMallarFor, bamTypFor, effektivaNivaer, eleverIResultatgrupp, gruppensArbete, gruppensBam,
  eleverMedEgenPlan, elevensGrupper, elevensLektion, elevensPlanering, gruppensElever, gruppensNiva, gruppensPlanering, gruppensTidslinje, gruppensResultatgrupper, hamtaGruppLektion, provlappForGrupp, hamtaLektionsplan, klassensElever, klassensGrupper, ledigtGruppnamn, lektionensBam, lektionsNamn, mallensTyp, resultatgrupper,
  lektionensFilmTitlar, riskzonGrupp, sattElevLektion, skapaRiskzonGrupp, sattGruppBam, sattGruppElevIAmne, sattGruppLektion, sattGruppNiva, sparaGrupp, standardBamDelar, taBortGrupp, tavelTidslinje,
  type Amne, type BamDel, type BamTyp, type Bok, type GruppNiva, type Kluster, type LektionensBam, type PlaneradLektion, type PlaneringsGrupp, type Struktur,
} from '@planner/kernel';
import { BamRedigering } from './BamRedigering.js';
import { dagOchDatum } from './flytt.js';
import { lasStruktur } from './store.js';

const KLUSTER: Kluster[] = ['riskzon', 'ojamn', 'stabil', 'stigande', 'utmarkt'];
const elevOrd = (n: number) => `${n} ${n === 1 ? 'elev' : 'elever'}`;
const tillMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const radNyckel = (r: PlaneradLektion, i: number) => r.nyckel ?? `i:${i}`;

/** Elevens resultatgrupp som en liten märkning. */
export function ResultatMarke({ kluster }: { kluster: Kluster | null }) {
  return <span className={`rg-marke ${kluster ?? 'ingen'}`} title={kluster === null ? 'Eleven har inga resultat i urvalet — ingen resultatgrupp' : `Resultatgrupp (Resultat → Trendkluster): ${KLUSTER_NAMN[kluster]}`}>{kluster === null ? 'utan resultat' : KLUSTER_NAMN[kluster]}</span>;
}

/** Ny grupp eller ändra en grupp: namn och elever — med snabbval ur resultatgrupperna. */
export function GruppRedigering({ s, klassId, amneId, grupp, kor, onKlar }: {
  s: Struktur; klassId: string;
  /** Ämnet resultatgrupperna räknas på från början (kan bytas till alla ämnen). */
  amneId?: string;
  grupp?: PlaneringsGrupp;
  kor: (fn: () => Struktur, m: string) => void;
  onKlar: () => void;
}) {
  const [namn, setNamn] = useState(grupp?.namn ?? ledigtGruppnamn(s, klassId));
  const [valda, setValda] = useState<string[]>(grupp?.elevIds ?? []);
  const [resAmne, setResAmne] = useState(amneId ?? '');
  const [fel, setFel] = useState('');
  // Del 315 · nivån och om Riskzon-eleverna ska komma med automatiskt
  const [niva, setNiva] = useState<GruppNiva>(grupp === undefined ? 'stod' : gruppensNiva(grupp));
  const [auto, setAuto] = useState(grupp?.automatisk === 'riskzon');
  const elever = useMemo(() => klassensElever(s, klassId), [s, klassId]);
  const autoIds = useMemo(() => (auto ? automatiskaElevIds(s, { id: grupp?.id ?? '', klassId, namn: '', elevIds: [], automatisk: 'riskzon' }, resAmne === '' ? undefined : resAmne) : []), [s, auto, grupp?.id, klassId, resAmne]);
  const rg = useMemo(() => resultatgrupper(s, klassId, resAmne === '' ? undefined : resAmne), [s, klassId, resAmne]);
  const amnen = s.amnen.filter((a) => a.klassId === klassId);
  const klassNamn = s.klasser.find((k) => k.id === klassId)?.namn ?? '';
  const vaxla = (id: string) => setValda(valda.includes(id) ? valda.filter((x) => x !== id) : [...valda, id]);
  const valdaKluster = KLUSTER.map((k) => ({ k, antal: elever.filter((e) => valda.includes(e.id) && rg.get(e.id) === k).length })).filter((x) => x.antal > 0);
  const utan = elever.filter((e) => valda.includes(e.id) && !rg.has(e.id)).length;

  return (
    <div className="grupp-red" role="group" aria-label={grupp === undefined ? `Ny grupp i ${klassNamn}` : `Ändra gruppen ${grupp.namn}`}>
      <div className="rad" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label className="small">Gruppens namn<br /><input aria-label="Gruppens namn" title="Namnet syns också i gruppens egna dokument — välj ett namn som går bra att visa för eleverna" value={namn} style={{ minWidth: 200 }} onChange={(e) => setNamn(e.target.value)} /></label>
        <label className="small">Resultatgrupperna räknas på<br />
          <select aria-label="Resultat som resultatgrupperna räknas på" title="Resultatgruppen är elevens Trendkluster under Resultat — räknad på ett ämnes resultat eller på alla ämnen" value={resAmne} onChange={(e) => setResAmne(e.target.value)}>
            <option value="">alla ämnen</option>
            {amnen.map((a) => <option key={a.id} value={a.id}>{a.namn}</option>)}
          </select></label>
      </div>
      <div className="rad" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <label className="small">Nivå<br />
          <select aria-label="Gruppens nivå" title="Gruppens nivå av klassens uppgifter när inget eget arbete är skrivet — och vilken startuppgift gruppen får: 🟢 stöd = E-nivån (grön), 🔵 ordinarie = klassens uppgifter (blå), 🔴 högre = uppgifterna över E-nivån (röd)" value={niva} onChange={(e) => setNiva(e.target.value as GruppNiva)}>
            {GRUPP_NIVAER.map((n) => <option key={n} value={n}>{GRUPP_NIVA_PRICK[n]} {GRUPP_NIVA_NAMN[n]}</option>)}
          </select></label>
        <label className="small grupp-auto" title="Eleverna i resultatgruppen Riskzon (Resultat → Trendkluster) kommer med automatiskt — i varje ämne de som är i Riskzon i just det ämnet. Urvalet räknas om när nya resultat kommer in; eleverna du bockar i nedan är med dessutom">
          <input type="checkbox" aria-label="Ta med eleverna i Riskzon automatiskt" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Ta med eleverna i <b>Riskzon</b> automatiskt</label>
      </div>
      {auto && (
        <p className="small grupp-auto-lista" aria-label="Kommer med automatiskt">
          <b>Kommer med automatiskt nu{resAmne === '' ? ' (Riskzon i något av klassens ämnen)' : ` (Riskzon i ${amnen.find((a) => a.id === resAmne)?.namn ?? 'ämnet'})`}:</b>{' '}
          {autoIds.length === 0 ? 'ingen elev är i Riskzon just nu' : elever.filter((e) => autoIds.includes(e.id)).map((e) => e.namn).join(', ')}
        </p>
      )}
      <div className="rad grupp-snabbval" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }} role="group" aria-label="Välj ur resultatgrupperna">
        <span className="small">Välj ur resultatgrupp:</span>
        {KLUSTER.map((k) => {
          const ids = eleverIResultatgrupp(s, klassId, k, resAmne === '' ? undefined : resAmne);
          return <button key={k} type="button" className={`btn sec sm rg-knapp ${k}`} disabled={ids.length === 0}
            title={`Bocka i alla ${ids.length} elever i resultatgruppen ${KLUSTER_NAMN[k]} (Resultat → Trendkluster) — du kan sedan bocka i eller ur enskilda elever`}
            onClick={() => setValda([...new Set([...valda, ...ids])])}>{KLUSTER_NAMN[k]} ({ids.length})</button>;
        })}
        <button type="button" className="btn sec sm" title="Bocka ur alla elever" disabled={valda.length === 0} onClick={() => setValda([])}>Rensa</button>
      </div>
      <ul className="grupp-elever" aria-label="Elever att välja till gruppen">
        {elever.map((e) => (
          <li key={e.id}><label title={`Bocka i för att ta med ${e.namn} i gruppen`}>
            <input type="checkbox" aria-label={`Elev ${e.namn}`} checked={valda.includes(e.id)} onChange={() => vaxla(e.id)} /> {e.namn}</label> <ResultatMarke kluster={rg.get(e.id) ?? null} /></li>
        ))}
      </ul>
      <p className="small" aria-label="Resultatgrupper bland de valda" style={{ margin: '4px 0' }}>
        <b>{elevOrd(valda.length)} valda{auto ? ' + Riskzon automatiskt' : ''}</b>{valda.length > 0 ? ` — resultatgrupper: ${[...valdaKluster.map((x) => `${KLUSTER_NAMN[x.k]} ${x.antal}`), ...(utan > 0 ? [`utan resultat ${utan}`] : [])].join(' · ')}` : ''}
      </p>
      {fel !== '' && <p className="status warn" role="alert">✗ {fel}</p>}
      <div className="rad" style={{ gap: 6 }}>
        <button type="button" className="btn sm" title="Spara gruppen — den gäller i alla klassens ämnen och följer klassens lektioner. Ångra med ↩ eller Ctrl+Z"
          onClick={() => {
            try {
              const r = sparaGrupp(lasStruktur(), { ...(grupp !== undefined ? { id: grupp.id } : {}), klassId, namn, elevIds: valda, niva, automatisk: auto ? 'riskzon' : null });
              kor(() => r.s, `Gruppen ”${namn.trim()}” i ${klassNamn} är sparad med ${elevOrd(valda.length)}${auto ? ' och eleverna i Riskzon automatiskt' : ''}. Nivå: ${GRUPP_NIVA_NAMN[niva].toLowerCase()}. Den följer klassens lektioner — ge den egen BAM och eget arbete under 👥 Grupper.`);
              onKlar();
            } catch (e) { setFel((e as Error).message); }
          }}>💾 Spara gruppen</button>
        <button type="button" className="btn sec sm" title="Stäng utan att spara" onClick={onKlar}>Avbryt</button>
      </div>
    </div>
  );
}

/** Ett fält som sparar när man lämnar det — en ändring blir ett steg att ångra. */
export function ArbeteFalt({ etikett, varde, platshallare, onSpara, tips }: { etikett: string; varde: string; platshallare: string; onSpara: (v: string) => void; tips?: string }) {
  const [utkast, setUtkast] = useState(varde);
  useEffect(() => { setUtkast(varde); }, [varde]);
  return <input aria-label={etikett} title={tips ?? 'Gruppens eget arbete på lektionen. Lämna tomt för gruppens nivå av klassens uppgifter. Sparas när du lämnar fältet'} value={utkast} placeholder={platshallare}
    onChange={(e) => setUtkast(e.target.value)} onBlur={() => { if (utkast.trim() !== varde.trim()) onSpara(utkast); }} />;
}

const NIVA_KORT: Record<GruppNiva, string> = { stod: 'E-nivå', ordinarie: 'klassens uppgifter', hogre: 'högre nivå' };

/** Del 313 · Filmen gruppen ser i stället för genomgången: lektionens filmer att välja bland. */
export function FilmVal({ etikett, film, titlar, onValj }: { etikett: string; film: string | null; titlar: string[]; onValj: (film: string | null) => void }) {
  const alla = film !== null && !titlar.includes(film) ? [film, ...titlar] : titlar;
  // Lektionen har inga filmer att välja bland: skriv filmens titel
  if (alla.length === 0) return <ArbeteFalt etikett={etikett} varde="" platshallare="Film i stället för genomgång (titel)" tips="Lektionen har inga filmer att välja bland — skriv titeln på filmen gruppen ser i stället för genomgången (t.ex. en Binogi-film). Sparas när du lämnar fältet" onSpara={(v) => onValj(v.trim() === '' ? null : v.trim())} />;
  return (
    <select aria-label={etikett} title="Byt genomgången mot en film för gruppen: delen Genomgång blir Film, med samma tid. Klassen har sin genomgång som vanligt" value={film ?? ''} onChange={(e) => onValj(e.target.value === '' ? null : e.target.value)}>
      <option value="">genomgång som klassen</option>
      {alla.map((t) => <option key={t} value={t}>🎬 {t}</option>)}
    </select>
  );
}

/** Klassens BAM på en rad i planen — det gruppen följer när den inte har något eget. */
function klassensBamFor(s: Struktur, amne: Amne, r: PlaneradLektion, i: number): LektionensBam {
  return lektionensBam(s, amne.namn, r.datum, r.lektion.typ, hamtaLektionsplan(s, amne.id, i)?.bam, { bokId: amne.bokId, kapitel: r.kapitel, avsnitt: r.lektion.avsnitt });
}

/** Gruppens lektioner i ett kapitel: eget arbete och egen BAM per lektion. */
function GruppensLektioner({ s, amne, bok, grupp, idag, kor, meddela }: { s: Struktur; amne: Amne; bok: Bok; grupp: PlaneringsGrupp; idag: string; kor: (fn: () => Struktur, m: string) => void; meddela: (m: string) => void }) {
  const plan = useMemo(() => amnesPlanFor(s, amne.id, idag, false)?.a ?? [], [s, amne.id, idag]);
  const kapitel = [...new Set(plan.map((r) => r.kapitel))];
  const aktuellt = plan.find((r) => r.datum !== null && r.datum >= idag)?.kapitel ?? kapitel[0];
  const [kap, setKap] = useState<number | null>(null);
  const [bamRad, setBamRad] = useState<string | null>(null);
  const valt = kap ?? aktuellt;
  const mallar = bamGruppFor(amne.namn) === null ? [] : bamMallarFor(s, bamGruppFor(amne.namn)!);
  if (plan.length === 0) return <p className="small muted">Ämnet har ingen planering än.</p>;
  return (
    <div className="grupp-lektioner" role="region" aria-label={`Lektioner för ${grupp.namn}`}>
      <label className="small">Kapitel{' '}
        <select aria-label={`Kapitel för ${grupp.namn}`} title="Vilket kapitels lektioner som visas" value={valt} onChange={(e) => setKap(Number(e.target.value))}>
          {kapitel.map((k) => <option key={k} value={k}>Kapitel {k} · {bok.kapitel.find((x) => x.nr === k)?.namn ?? ''}</option>)}
        </select></label>
      {' '}
      {/* Del 278 · gruppens egna dokument för kapitlet */}
      <button className="btn sec sm" aria-label={`Planering för ${grupp.namn} som Word`}
        title="Ladda ner gruppens planering av kapitlet som Word: samma mål och begrepp som klassen, gruppens arbete per lektion med klassens uppgifter som extra, och gruppens tider"
        onClick={() => {
          const pl = gruppensPlanering(s, grupp.id, amne.id, valt, idag);
          if (pl === null) { meddela('✗ Kapitlet har inga lektioner i planeringen.'); return; }
          void import('./gruppWord.js').then(({ laddaNerGruppPlanering }) => laddaNerGruppPlanering(pl)).then(() => meddela(`Planeringen för ${grupp.namn} (kapitel ${valt}) är nedladdad som Word.`));
        }}>📄 Gruppens planering → Word</button>{' '}
      <button className="btn sec sm" aria-label={`Provlapp för ${grupp.namn} som Word`}
        title="Ladda ner gruppens provlapp för kapitlet som Word: samma mål och begrepp som klassens provlapp, med fokus på E-nivån — C- och A-nivån är märkt Extra"
        onClick={() => {
          const pl = provlappForGrupp(s, grupp.id, amne.id, valt, idag);
          if (pl === null) { meddela('✗ Det gick inte att bygga provlappen — kapitlet saknar delkapitel i planeringen.'); return; }
          const farg = bok.kapitel.find((x) => x.nr === valt)?.farg ?? '#4a3f9f';
          void import('./provlappWord.js').then(({ laddaNerProvlapp }) => laddaNerProvlapp(pl, farg)).then(() => meddela(`Provlappen för ${grupp.namn} (kapitel ${valt}, fokus E-nivå) är nedladdad som Word.`));
        }}>📝 Gruppens provlapp → Word</button>
      <table className="tbl small grupp-tabell">
        <thead><tr><th>Lektion</th><th title="Klassens uppgifter på lektionen">Klassen</th><th title="Gruppens arbete: egen text, annars gruppens nivå av klassens uppgifter. Under står materialet som ska förberedas">{grupp.namn}: arbete och material</th><th title="Film i stället för genomgången, och gruppens BAM: egna delar, gruppens mall eller klassens BAM">Film och BAM</th></tr></thead>
        <tbody>
          {plan.map((r, i) => ({ r, i })).filter(({ r }) => r.kapitel === valt).map(({ r, i }) => {
            const nyckel = radNyckel(r, i);
            const lp = hamtaLektionsplan(s, amne.id, i);
            const namn = lektionsNamn(r.lektion, lp);
            const eff = effektivaNivaer(r.lektion, lp);
            const gl = hamtaGruppLektion(s, grupp.id, amne.id, nyckel);
            const niva = gruppensNiva(grupp);
            const arb = gruppensArbete(gl?.arbete, eff, bok.nivaer, niva);
            const forslag = gruppensArbete(undefined, eff, bok.nivaer, niva);
            const klassens = klassensBamFor(s, amne, r, i);
            const gb = gruppensBam(s, grupp, amne, { datum: r.datum, nyckel, typ: r.lektion.typ }, klassens);
            const standard = gb.delar ?? (r.start !== null && r.slutTid !== null ? standardBamDelar(r.lektion, r.start, r.slutTid) : []);
            const lektionText = `${namn}${r.lektion.del > 1 ? ` · del ${r.lektion.del}` : ''} (${dagOchDatum(r.datum)})`;
            return (
              <tr key={nyckel} className={r.datum !== null && r.datum < idag ? 'varit' : undefined}>
                <td><b>{namn}</b>{r.lektion.del > 1 ? ` · del ${r.lektion.del}` : ''}<br /><span className="muted">{dagOchDatum(r.datum)}{r.start !== null ? ` ${r.start}–${r.slutTid}` : ''}</span></td>
                <td className="muted">{gruppensArbete('x', eff, bok.nivaer).extra ?? '—'}</td>
                <td>
                  <ArbeteFalt etikett={`Arbete för ${grupp.namn}: ${lektionText}`} varde={gl?.arbete ?? ''} platshallare={forslag.arbete !== '' ? `${forslag.arbete} (${NIVA_KORT[niva]})` : 'Gruppens arbete'}
                    onSpara={(v) => kor(() => sattGruppLektion(lasStruktur(), { gruppId: grupp.id, amneId: amne.id, nyckel, arbete: v }), v.trim() === '' ? `${grupp.namn} arbetar med sin nivå av klassens uppgifter på ${lektionText} igen.` : `Arbetet för ${grupp.namn} på ${lektionText} är sparat.`)} />
                  {arb.extra !== null && <div className="muted grupp-extra">Extra (klassens): {arb.extra}</div>}
                  <ArbeteFalt etikett={`Material för ${grupp.namn}: ${lektionText}`} varde={gl?.material ?? ''} platshallare="Material att förbereda (stenciler, laborativt material …)" tips="Det som ska förberedas till gruppen inför lektionen. Syns i veckans förberedelser. Sparas när du lämnar fältet"
                    onSpara={(v) => kor(() => sattGruppLektion(lasStruktur(), { gruppId: grupp.id, amneId: amne.id, nyckel, material: v }), v.trim() === '' ? `Materialet för ${grupp.namn} på ${lektionText} är borttaget.` : `Materialet för ${grupp.namn} på ${lektionText} är sparat.`)} />
                </td>
                <td>
                  <FilmVal etikett={`Film i stället för genomgång för ${grupp.namn}: ${lektionText}`} film={gb.film} titlar={lektionensFilmTitlar(bok, r, lp)}
                    onValj={(film) => kor(() => sattGruppLektion(lasStruktur(), { gruppId: grupp.id, amneId: amne.id, nyckel, film }), film === null ? `${grupp.namn} har genomgången med klassen på ${lektionText}.` : `${grupp.namn} ser filmen ”${film}” i stället för genomgången på ${lektionText}.`)} />
                  <br />
                  <span className="grupp-bam-text" aria-label={`BAM för ${grupp.namn}: ${lektionText}`}>{gb.film !== null && gl?.bam === undefined && gb.kalla !== 'gruppmall' ? 'film i stället för genomgång' : gb.kalla === 'egen' ? 'egna delar' : gb.kalla === 'gruppmall' ? `gruppens mall ”${gb.mall!.namn}”` : 'som klassen'}</span>{' '}
                  {r.start !== null && r.slutTid !== null && (bamRad === nyckel
                    ? <button className="linkbtn" title="Stäng BAM-redigeringen" onClick={() => setBamRad(null)}>stäng</button>
                    : <button className="linkbtn" aria-label={`Ändra BAM för ${grupp.namn}: ${lektionText}`} title="Ge gruppen egna delar och tider på just den här lektionen" onClick={() => setBamRad(nyckel)}>✏</button>)}
                  {bamRad === nyckel && r.start !== null && r.slutTid !== null && (
                    <BamRedigering bam={gl?.bam} standard={standard} passMinuter={Math.max(0, tillMin(r.slutTid) - tillMin(r.start))}
                      mallar={mallar.filter((m) => mallensTyp(m) === bamTypFor(r.lektion.typ))} foljer={gb.kalla === 'gruppmall' ? `gruppens mall ”${gb.mall!.namn}”` : 'klassens BAM'}
                      onSpara={(bam, m) => kor(() => sattGruppLektion(lasStruktur(), { gruppId: grupp.id, amneId: amne.id, nyckel, bam: bam ?? null }), bam === undefined ? `${grupp.namn}: ${m}` : `${grupp.namn} har egna delar på ${lektionText}.`)} />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function PlaneringsGrupper({ s, amneId, idag, kor, bok, meddela }: {
  s: Struktur; amneId: string; idag: string; bok?: Bok;
  kor: (fn: () => Struktur, m: string) => void;
  /** Del 278 · besked om nedladdade dokument */
  meddela?: (m: string) => void;
}) {
  const [redigerar, setRedigerar] = useState<string | null>(null);          // grupp-id, eller 'ny'
  const [lektioner, setLektioner] = useState<string | null>(null);
  const [bamFran, setBamFran] = useState(idag);
  const [fel, setFel] = useState('');
  const amne = s.amnen.find((a) => a.id === amneId);
  if (amne === undefined) return null;
  const klass = s.klasser.find((k) => k.id === amne.klassId);
  const grupper = klassensGrupper(s, amne.klassId);
  const allaElever = klassensElever(s, amne.klassId);
  const bg = bamGruppFor(amne.namn);
  const mallar = bg === null ? [] : bamMallarFor(s, bg);
  const forsok = (fn: () => void) => { try { fn(); setFel(''); } catch (e) { setFel((e as Error).message); } };

  /** Hur många av gruppens lektioner som har varit som får en annan BAM av ändringen. */
  const varitSomAndras = (fore: Struktur, efter: Struktur, g: PlaneringsGrupp): number => {
    const ge = klassensGrupper(efter, amne.klassId).find((x) => x.id === g.id);
    if (ge === undefined) return 0;
    return (amnesPlanFor(fore, amne.id, idag, false)?.a ?? []).filter((r, i) => {
      if (r.datum === null || r.datum >= idag) return false;
      const l = { datum: r.datum, nyckel: radNyckel(r, i), typ: r.lektion.typ };
      return JSON.stringify(gruppensBam(fore, g, amne, l, klassensBamFor(fore, amne, r, i)).delar ?? null) !== JSON.stringify(gruppensBam(efter, ge, amne, l, klassensBamFor(efter, amne, r, i)).delar ?? null);
    }).length;
  };

  return (
    <div className="planeringsgrupper" aria-label="Planeringsgrupper">
      <h3 style={{ margin: '0 0 4px' }}>👥 Grupper i {klass?.namn ?? ''}</h3>
      <p className="small muted" style={{ marginTop: 0 }}>
        En grupp är en eller flera elever som följer klassens lektioner men kan ha <b>egen BAM</b> och <b>eget arbete</b> — klassens innehåll står då som extra.
        Gruppen gäller i alla klassens ämnen och finns automatiskt i varje planering som läggs in i klassen. Här i {amne.namn} kan du lägga till eller ta bort enskilda elever.
        Resultatgruppen vid varje elev är elevens Trendkluster under Resultat, räknad på resultaten i {amne.namn}.
      </p>
      <div className="rad" style={{ gap: 8 }}>
        <button className="btn sm" title="Skapa en ny grupp: ge den ett namn och välj elever — till exempel alla i resultatgruppen Riskzon" onClick={() => { setFel(''); setRedigerar('ny'); }}>➕ Ny grupp</button>
        {riskzonGrupp(s, amne.klassId) === null && (
          <button className="btn sec sm" title="Skapa en stödgrupp (nivå stöd, grön startuppgift) som automatiskt tar med eleverna i Riskzon — i varje ämne de som är i Riskzon i just det ämnet. Ångra med ↩ eller Ctrl+Z"
            onClick={() => forsok(() => { const r = skapaRiskzonGrupp(lasStruktur(), amne.klassId); kor(() => r.s, `${klassensGrupper(r.s, amne.klassId).find((g) => g.id === r.id)?.namn ?? 'Stödgruppen'} i ${klass?.namn ?? ''} tar med eleverna i Riskzon automatiskt.`); })}>🟢 Stödgrupp med Riskzon</button>
        )}
      </div>
      {redigerar === 'ny' && <GruppRedigering s={s} klassId={amne.klassId} amneId={amne.id} kor={kor} onKlar={() => setRedigerar(null)} />}
      {fel !== '' && <p className="status warn" role="alert">✗ {fel}</p>}
      {grupper.length === 0 && redigerar !== 'ny' && <p className="muted small">Klassen har inga grupper än. Tryck <b>➕ Ny grupp</b>, eller skapa en grupp direkt ur ett Trendkluster under Resultat.</p>}

      {grupper.map((g) => {
        const rg = gruppensResultatgrupper(s, g, amne.id, amne.id);
        const iAmnet = new Set(rg.elever.map((x) => x.elev.id));
        const baraHar = new Set(g.perAmne?.[amne.id]?.med ?? []);
        const inteHar = allaElever.filter((e) => (g.perAmne?.[amne.id]?.utan ?? []).includes(e.id));
        const kanLaggas = allaElever.filter((e) => !iAmnet.has(e.id) && !inteHar.includes(e));
        // Del 315 · de som är med bara för att de är i Riskzon i ämnet
        const autoHar = new Set(automatiskaElevIds(s, g, amne.id).filter((id) => !g.elevIds.includes(id) && !baraHar.has(id)));
        return (
          <section key={g.id} className="grupp-kort" aria-label={`Gruppen ${g.namn}`}>
            <div className="rad" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <b className="grupp-namn"><span aria-hidden="true">{GRUPP_NIVA_PRICK[gruppensNiva(g)]}</span> {g.namn}</b>
              {g.automatisk === 'riskzon' && <span className="grupp-auto-marke" title={`Eleverna i Riskzon i ${amne.namn} (Resultat → Trendkluster) är med automatiskt — urvalet räknas om när nya resultat kommer in`}>Riskzon automatiskt</span>}
              <span className="small muted">{elevOrd(rg.elever.length)} i {amne.namn}{g.automatisk !== 'riskzon' && (rg.elever.length !== g.elevIds.length || !g.elevIds.every((id) => iAmnet.has(id))) ? ` · ${elevOrd(g.elevIds.length)} i gruppen i övrigt` : ''}</span>
              <label className="small">Nivå{' '}
                <select aria-label={`Nivå för ${g.namn}`} title="Gruppens nivå av klassens uppgifter när inget eget arbete är skrivet: Grön = uppgifterna på E-nivå, Blå = klassens uppgifter, Röd = uppgifterna över E-nivå" value={gruppensNiva(g)}
                  onChange={(e) => { const niva = e.target.value as GruppNiva; kor(() => sattGruppNiva(lasStruktur(), g.id, niva), `${g.namn}: ${GRUPP_NIVA_NAMN[niva]}.`); }}>
                  {GRUPP_NIVAER.map((n) => <option key={n} value={n}>{GRUPP_NIVA_NAMN[n]}</option>)}
                </select></label>
              <span className="spacer" />
              <button className="btn sec sm" aria-expanded={lektioner === g.id} title="Visa gruppens lektioner i ämnet: skriv gruppens eget arbete, ge gruppen egna delar på enskilda lektioner, och ladda ner gruppens planering och provlapp som Word" disabled={bok === undefined}
                onClick={() => setLektioner(lektioner === g.id ? null : g.id)}>📋 Lektioner, planering och provlapp</button>
              <button className="btn sec sm" aria-label={`Ändra gruppen ${g.namn}`} title="Ändra gruppens namn och vilka elever som är med i alla ämnen" onClick={() => { setFel(''); setRedigerar(redigerar === g.id ? null : g.id); }}>✏ Ändra</button>
              <button className="icon-btn" aria-label={`Ta bort gruppen ${g.namn}`} title="Ta bort gruppen och dess egna delar och arbete — eleverna och klassens planering ändras inte. Ångra med ↩ eller Ctrl+Z"
                onClick={() => { if (window.confirm(`Ta bort gruppen ”${g.namn}”?\n\nGruppens egna delar och eget arbete på lektionerna tas också bort. Eleverna och klassens planering ändras inte. Du kan ångra med ↩.`)) kor(() => taBortGrupp(lasStruktur(), g.id), `Gruppen ”${g.namn}” är borttagen.`); }}>🗑</button>
            </div>
            <p className="small grupp-rg" aria-label={`Resultatgrupper i ${g.namn}`}><b>Resultatgrupper i gruppen:</b> {rg.text === '' ? 'inga elever i ämnet' : rg.text}</p>
            <ul className="grupp-chips" aria-label={`Elever i ${g.namn}`}>
              {rg.elever.map(({ elev, kluster }) => (
                <li key={elev.id}>{elev.namn} <ResultatMarke kluster={kluster} />{baraHar.has(elev.id) && <span className="grupp-bara" title={`Med i gruppen bara i ${amne.namn}`}>bara i {amne.namn}</span>}{autoHar.has(elev.id) && <span className="grupp-bara" title={`Med automatiskt — i Riskzon i ${amne.namn}`}>automatiskt</span>}
                  <button className="linkbtn" aria-label={`Ta bort ${elev.namn} ur ${g.namn} i ${amne.namn}`} title={`${elev.namn} är inte med i gruppen i ${amne.namn} — i övriga ämnen ändras ingenting. Ångra med ↩ eller Ctrl+Z`}
                    onClick={() => forsok(() => { const ny = sattGruppElevIAmne(lasStruktur(), g.id, amne.id, elev.id, false); kor(() => ny, `${elev.namn} är inte med i ${g.namn} i ${amne.namn}.`); })}>✕</button></li>
              ))}
              {inteHar.map((e) => (
                <li key={e.id} className="utan">{e.namn} <span className="grupp-bara">inte i {amne.namn}</span>
                  <button className="linkbtn" aria-label={`Lägg tillbaka ${e.namn} i ${g.namn} i ${amne.namn}`} title={`${e.namn} är med i gruppen i ${amne.namn} igen`}
                    onClick={() => forsok(() => { const ny = sattGruppElevIAmne(lasStruktur(), g.id, amne.id, e.id, true); kor(() => ny, `${e.namn} är med i ${g.namn} i ${amne.namn} igen.`); })}>↩</button></li>
              ))}
            </ul>
            <div className="rad" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <label className="small">Lägg till en elev bara i {amne.namn}<br />
                <select aria-label={`Lägg till elev i ${g.namn} bara i ${amne.namn}`} title={`Eleven blir med i gruppen i ${amne.namn} — inte i de andra ämnena`} value="" disabled={kanLaggas.length === 0}
                  onChange={(e) => { const elev = allaElever.find((x) => x.id === e.target.value); if (elev !== undefined) forsok(() => { const ny = sattGruppElevIAmne(lasStruktur(), g.id, amne.id, elev.id, true); kor(() => ny, `${elev.namn} är med i ${g.namn} i ${amne.namn}.`); }); }}>
                  <option value="">— välj elev —</option>
                  {kanLaggas.map((e) => <option key={e.id} value={e.id}>{e.namn}</option>)}
                </select></label>
              {bg !== null && BAM_TYPER.filter((t) => t !== 'vikarie' && mallar.some((m) => mallensTyp(m) === t)).map((t: BamTyp) => {
                const val = (g.bamVal ?? []).find((v) => v.amneId === amne.id && v.typ === t);
                return (
                  <label key={t} className="small">Gruppens BAM: {BAM_TYPNAMN_FLERA[t]}<br />
                    <select aria-label={`BAM-mall för ${g.namn}: ${BAM_TYPNAMN_FLERA[t]}`} title={`Gruppens egen mall för ${BAM_TYPNAMN_FLERA[t]} i ${amne.namn}, från datumet bredvid — ”som klassen” följer klassens BAM`} value={val?.mallId ?? ''}
                      onChange={(e) => forsok(() => {
                        const fore = lasStruktur();
                        const ny = sattGruppBam(fore, g.id, { amneId: amne.id, typ: t, mallId: e.target.value === '' ? null : e.target.value, fran: bamFran });
                        // Lektioner som har varit ändras bara på lärarens uttryckliga val
                        const varit = varitSomAndras(fore, ny, g);
                        if (varit > 0 && !window.confirm(`${varit} ${varit === 1 ? 'lektion som har varit visas' : 'lektioner som har varit visas'} då med en annan BAM för ${g.namn}.\n\nVälj dagens datum eller senare om bara kommande lektioner ska ändras. Fortsätta ändå? Du kan ångra med ↩.`)) return;
                        const m = mallar.find((x) => x.id === e.target.value);
                        kor(() => ny, m === undefined ? `${g.namn} följer klassens BAM på ${BAM_TYPNAMN_FLERA[t]} i ${amne.namn}.` : `${g.namn} följer ”${m.namn}” på ${BAM_TYPNAMN_FLERA[t]} i ${amne.namn} från ${bamFran}.`);
                      })}>
                      <option value="">som klassen</option>
                      {mallar.filter((m) => mallensTyp(m) === t).map((m) => <option key={m.id} value={m.id}>{m.namn}</option>)}
                    </select>{val !== undefined && <span className="muted"> från {val.fran}</span>}</label>
                );
              })}
              {bg !== null && mallar.length > 0 && <label className="small">Mallen gäller från<br /><input type="date" aria-label={`Gruppens mall gäller från (${g.namn})`} title="Från vilket datum en mall du väljer här ska gälla för gruppen" value={bamFran} onChange={(e) => setBamFran(e.target.value)} /></label>}
            </div>
            {bg !== null && mallar.length === 0 && <p className="small muted">Inga BAM-mallar finns än — lägg in dem under fliken ⏱ BAM, så kan gruppen få en egen mall.</p>}
            {redigerar === g.id && <GruppRedigering s={s} klassId={amne.klassId} amneId={amne.id} grupp={g} kor={kor} onKlar={() => setRedigerar(null)} />}
            {lektioner === g.id && bok !== undefined && <GruppensLektioner s={s} amne={amne} bok={bok} grupp={g} idag={idag} kor={kor} meddela={(m) => meddela?.(m)} />}
          </section>
        );
      })}
      {bok !== undefined && <IndividPlaner s={s} amne={amne} bok={bok} idag={idag} kor={kor} meddela={(m) => meddela?.(m)} />}
    </div>
  );
}

/** Varifrån elevens plan på en lektion kommer, i klartext. */
function kallaText(e: { kalla: 'elev' | 'grupp' | 'klassen'; grupp: string | null; notis: string | null }): string {
  return e.kalla === 'elev' ? 'egen plan' : e.kalla === 'grupp' ? `följer ${e.grupp ?? 'gruppen'}` : 'följer klassen';
}

/**
 * Del 313 · Individuella planeringar: en elev kan ha egen text på en lektion. Annars gäller elevens grupp, annars
 * klassens plan — då med notisen om anpassad nivå inom samma område som klassen.
 */
export function IndividPlaner({ s, amne, bok, idag, kor, meddela }: { s: Struktur; amne: Amne; bok: Bok; idag: string; kor: (fn: () => Struktur, m: string) => void; meddela: (m: string) => void }) {
  const elever = useMemo(() => klassensElever(s, amne.klassId), [s, amne.klassId]);
  const medPlan = eleverMedEgenPlan(s, amne.id);
  const plan = useMemo(() => amnesPlanFor(s, amne.id, idag, false)?.a ?? [], [s, amne.id, idag]);
  const kapitel = [...new Set(plan.map((r) => r.kapitel))];
  const aktuellt = plan.find((r) => r.datum !== null && r.datum >= idag)?.kapitel ?? kapitel[0];
  const [elevId, setElevId] = useState('');
  const [kap, setKap] = useState<number | null>(null);
  const valt = kap ?? aktuellt;
  const elev = elever.find((e) => e.id === elevId);
  return (
    <section className="grupp-kort individ-planer" aria-label="Individuella planeringar">
      <h3 style={{ margin: '0 0 4px' }}>🧑 Individuella planeringar</h3>
      <p className="small muted" style={{ marginTop: 0 }}>
        En elev kan ha <b>egen plan</b> på en lektion: eget arbete och eget material. Annars gäller elevens grupp, och annars klassens plan — i elevens planering står då ”{ANPASSAD_NOTIS}”
      </p>
      <div className="rad" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label className="small">Elev<br />
          <select aria-label="Elev för individuell planering" title="Välj eleven vars planering du vill se eller skriva. ★ = eleven har egen plan på någon lektion i ämnet" value={elevId} onChange={(e) => setElevId(e.target.value)}>
            <option value="">— välj elev —</option>
            {elever.map((e) => <option key={e.id} value={e.id}>{medPlan.includes(e.id) ? '★ ' : ''}{e.namn}</option>)}
          </select></label>
        {elev !== undefined && plan.length > 0 && (<>
          <label className="small">Kapitel<br />
            <select aria-label="Kapitel för individuell planering" title="Vilket kapitels lektioner som visas" value={valt} onChange={(e) => setKap(Number(e.target.value))}>
              {kapitel.map((k) => <option key={k} value={k}>Kapitel {k} · {bok.kapitel.find((x) => x.nr === k)?.namn ?? ''}</option>)}
            </select></label>
          <button className="btn sec sm" aria-label={`Planering för ${elev.namn} som Word`}
            title="Ladda ner elevens planering av kapitlet som Word: samma mål och begrepp som klassen, elevens arbete per lektion, och notisen om anpassad nivå på lektioner utan egen plan"
            onClick={() => {
              const pl = elevensPlanering(s, elev.id, amne.id, valt, idag);
              if (pl === null) { meddela('✗ Kapitlet har inga lektioner i planeringen.'); return; }
              void import('./gruppWord.js').then(({ laddaNerGruppPlanering }) => laddaNerGruppPlanering(pl)).then(() => meddela(`Planeringen för ${elev.namn} (kapitel ${valt}) är nedladdad som Word.`));
            }}>📄 Elevens planering → Word</button>
        </>)}
      </div>
      {medPlan.length > 0 && <p className="small" aria-label="Elever med egen plan"><b>Egen plan i {amne.namn}:</b> {elever.filter((e) => medPlan.includes(e.id)).map((e) => e.namn).join(', ')}</p>}
      {elev !== undefined && plan.length === 0 && <p className="small muted">Ämnet har ingen planering än.</p>}
      {elev !== undefined && plan.length > 0 && (
        <table className="tbl small grupp-tabell" aria-label={`Lektioner för ${elev.namn}`}>
          <thead><tr><th>Lektion</th><th title="Det eleven gör när ingen egen plan är skriven: gruppens arbete, annars klassens">Utan egen plan</th><th title="Elevens eget arbete och material på lektionen. Lämna tomt för gruppens eller klassens plan">{elev.namn}: eget arbete och material</th></tr></thead>
          <tbody>
            {plan.map((r, i) => ({ r, i })).filter(({ r }) => r.kapitel === valt).map(({ r, i }) => {
              const nyckel = radNyckel(r, i);
              const namn = lektionsNamn(r.lektion, hamtaLektionsplan(s, amne.id, i));
              const lektionText = `${namn}${r.lektion.del > 1 ? ` · del ${r.lektion.del}` : ''} (${dagOchDatum(r.datum)})`;
              const egen = (s.elevLektioner ?? []).find((x) => x.elevId === elev.id && x.amneId === amne.id && x.nyckel === nyckel);
              // Det som gäller utan elevens egen text
              const utan = elevensLektion({ ...s, elevLektioner: (s.elevLektioner ?? []).filter((x) => x !== egen) }, elev.id, amne.id, i, idag);
              return (
                <tr key={nyckel} className={r.datum !== null && r.datum < idag ? 'varit' : undefined}>
                  <td><b>{namn}</b>{r.lektion.del > 1 ? ` · del ${r.lektion.del}` : ''}<br /><span className="muted">{dagOchDatum(r.datum)}{r.start !== null ? ` ${r.start}–${r.slutTid}` : ''}</span></td>
                  <td className="muted">{utan === null ? '—' : <>{utan.arbete !== '' ? utan.arbete : '—'}<br /><span className="individ-kalla">{kallaText(utan)}{utan.notis !== null ? ' · anpassad nivå' : ''}</span></>}</td>
                  <td>
                    <ArbeteFalt etikett={`Eget arbete för ${elev.namn}: ${lektionText}`} varde={egen?.arbete ?? ''} platshallare="Elevens eget arbete" tips="Elevens eget arbete på lektionen. Lämna tomt för gruppens eller klassens plan. Sparas när du lämnar fältet"
                      onSpara={(v) => kor(() => sattElevLektion(lasStruktur(), { elevId: elev.id, amneId: amne.id, nyckel, arbete: v }), v.trim() === '' ? `${elev.namn} följer ${elevensGrupper(s, elev.id, amne.id)[0]?.namn ?? 'klassen'} på ${lektionText} igen.` : `Det egna arbetet för ${elev.namn} på ${lektionText} är sparat.`)} />
                    <ArbeteFalt etikett={`Eget material för ${elev.namn}: ${lektionText}`} varde={egen?.material ?? ''} platshallare="Material att förbereda" tips="Det som ska förberedas till eleven inför lektionen. Syns i veckans förberedelser. Sparas när du lämnar fältet"
                      onSpara={(v) => kor(() => sattElevLektion(lasStruktur(), { elevId: elev.id, amneId: amne.id, nyckel, material: v }), v.trim() === '' ? `Materialet för ${elev.namn} på ${lektionText} är borttaget.` : `Materialet för ${elev.namn} på ${lektionText} är sparat.`)} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

const LAS_OPPEN = (): boolean => { try { return localStorage.getItem('cp.lektion.grupper') === '1'; } catch { return false; } };

/**
 * Lektionssidan: lektionens plan expanderad till grupperna och till elever med egen plan (Del 313). Varje grupp
 * visar sitt arbete, sin film och sin BAM, och kan ändras här: arbete, material och film i stället för genomgång.
 */
export function GrupperPaLektion({ s, amne, bok, rad, index, klassens, kor }: {
  s: Struktur; amne: Amne; bok: Bok; rad: PlaneradLektion; index: number; klassens: LektionensBam;
  /** Utan `kor` visas grupperna utan fält att ändra. */
  kor?: (fn: () => Struktur, m: string) => void;
}) {
  const [oppen, setOppenRa] = useState(LAS_OPPEN);
  const setOppen = (v: boolean) => { setOppenRa(v); try { localStorage.setItem('cp.lektion.grupper', v ? '1' : '0'); } catch { /* utan lagring gäller valet tills sidan laddas om */ } };
  const [nyElev, setNyElev] = useState('');
  const grupper = klassensGrupper(s, amne.klassId).filter((g) => gruppensElever(s, g, amne.id).length > 0);
  const nyckel = radNyckel(rad, index);
  const elever = klassensElever(s, amne.klassId);
  const egna = (s.elevLektioner ?? []).filter((x) => x.amneId === amne.id && x.nyckel === nyckel).map((x) => ({ x, elev: elever.find((e) => e.id === x.elevId) })).filter((y): y is { x: typeof y.x; elev: NonNullable<typeof y.elev> } => y.elev !== undefined)
    .sort((a, b) => a.elev.namn.localeCompare(b.elev.namn, 'sv', { numeric: true }));
  const visade = [...egna.map((y) => y.elev), ...(nyElev !== '' && !egna.some((y) => y.elev.id === nyElev) ? elever.filter((e) => e.id === nyElev) : [])];
  if (grupper.length === 0 && kor === undefined && egna.length === 0) return null;
  const lp = hamtaLektionsplan(s, amne.id, index);
  const eff = effektivaNivaer(rad.lektion, lp);
  const filmer = lektionensFilmTitlar(bok, rad, lp);
  const lektionText = `${lektionsNamn(rad.lektion, lp)}${rad.lektion.del > 1 ? ` · del ${rad.lektion.del}` : ''} (${dagOchDatum(rad.datum)})`;
  const antal = [grupper.length > 0 ? `${grupper.length} ${grupper.length === 1 ? 'grupp' : 'grupper'}` : null, egna.length > 0 ? `${egna.length} ${egna.length === 1 ? 'elev' : 'elever'} med egen plan` : null].filter((x) => x !== null).join(' · ');
  return (
    <div className="ls-grupper" role="region" aria-label="Grupper på lektionen">
      <button type="button" className="btn sec sm ls-grupper-vaxla" aria-expanded={oppen} title={oppen ? 'Dölj gruppernas och elevernas planer på lektionen' : 'Visa lektionens plan för varje grupp och för elever med egen plan — och ändra arbete, material och film'}
        onClick={() => setOppen(!oppen)}>{oppen ? '▾' : '▸'} 👥 Grupper och egna planer{antal !== '' ? ` · ${antal}` : ''}</button>
      {oppen && grupper.length === 0 && <p className="small muted">Klassen har inga grupper i ämnet — skapa dem under fliken 👥 Grupper.</p>}
      {oppen && grupper.map((g) => {
        const gl = hamtaGruppLektion(s, g.id, amne.id, nyckel);
        const niva = gruppensNiva(g);
        const arb = gruppensArbete(gl?.arbete, eff, bok.nivaer, niva);
        const forslag = gruppensArbete(undefined, eff, bok.nivaer, niva);
        const gb = gruppensBam(s, g, amne, { datum: rad.datum, nyckel, typ: rad.lektion.typ }, klassens);
        const egnaTider = gb.kalla !== 'klassen' || gb.film !== null;
        const tider = egnaTider && rad.start !== null && rad.slutTid !== null ? gruppensTidslinje(rad.lektion, rad.start, rad.slutTid, gb) : [];
        const avvik = gb.kalla !== 'klassen' && gb.delar !== undefined && rad.start !== null && rad.slutTid !== null ? bamAvvikelse(rad.start, rad.slutTid, gb.delar) : 0;
        return (
          <div key={g.id} className="ls-grupp" role="group" aria-label={`${g.namn} på lektionen`}>
            <b>👥 {g.namn}</b> <span className="ls-grupp-niva"><span className="lk-prick-liten" style={{ background: GRUPP_NIVA_FARG[niva] }} /> {GRUPP_NIVA_NAMN[niva]}</span> <span className="muted small">{gruppensElever(s, g, amne.id).map((e) => e.namn).join(', ')}</span>
            <div className="small"><b>Arbete:</b> {arb.arbete !== '' ? arb.arbete : '—'}{!arb.egen && arb.arbete !== '' ? ` (${NIVA_KORT[niva]})` : ''}{arb.extra !== null && <span className="muted"> · Extra (klassens): {arb.extra}</span>}</div>
            {gb.film !== null && <div className="small"><b>Film i stället för genomgång:</b> 🎬 {gb.film}</div>}
            {gl?.material !== undefined && <div className="small"><b>Material:</b> {gl.material}</div>}
            <div className="small"><b>BAM:</b> {!egnaTider ? 'som klassen' : `${gb.film !== null && gl?.bam === undefined && gb.kalla !== 'gruppmall' ? 'film i stället för genomgång' : gb.kalla === 'egen' ? 'egna delar' : `gruppens mall ”${gb.mall!.namn}”`}: ${tider.map((x) => `${x.start}–${x.slut} ${x.namn}`).join(' · ')}`}
              {avvik > 0 && <span className="status warn"> ⚠ {avvik} min längre än passet</span>}</div>
            {kor !== undefined && (
              <div className="ls-grupp-falt">
                <ArbeteFalt etikett={`Arbete för ${g.namn} på lektionen`} varde={gl?.arbete ?? ''} platshallare={forslag.arbete !== '' ? `${forslag.arbete} (${NIVA_KORT[niva]})` : 'Gruppens arbete'}
                  onSpara={(v) => kor(() => sattGruppLektion(lasStruktur(), { gruppId: g.id, amneId: amne.id, nyckel, arbete: v }), v.trim() === '' ? `${g.namn} arbetar med sin nivå av klassens uppgifter på ${lektionText} igen.` : `Arbetet för ${g.namn} på ${lektionText} är sparat.`)} />
                <ArbeteFalt etikett={`Material för ${g.namn} på lektionen`} varde={gl?.material ?? ''} platshallare="Material att förbereda" tips="Det som ska förberedas till gruppen inför lektionen. Syns i veckans förberedelser. Sparas när du lämnar fältet"
                  onSpara={(v) => kor(() => sattGruppLektion(lasStruktur(), { gruppId: g.id, amneId: amne.id, nyckel, material: v }), v.trim() === '' ? `Materialet för ${g.namn} på ${lektionText} är borttaget.` : `Materialet för ${g.namn} på ${lektionText} är sparat.`)} />
                <FilmVal etikett={`Film i stället för genomgång för ${g.namn} på lektionen`} film={gb.film} titlar={filmer}
                  onValj={(film) => kor(() => sattGruppLektion(lasStruktur(), { gruppId: g.id, amneId: amne.id, nyckel, film }), film === null ? `${g.namn} har genomgången med klassen på ${lektionText}.` : `${g.namn} ser filmen ”${film}” i stället för genomgången på ${lektionText}.`)} />
              </div>
            )}
          </div>
        );
      })}
      {oppen && visade.map((elev) => {
        const egen = egna.find((y) => y.elev.id === elev.id)?.x;
        return (
          <div key={elev.id} className="ls-grupp ls-individ" role="group" aria-label={`${elev.namn} på lektionen`}>
            <b>🧑 {elev.namn}</b> <span className="ls-grupp-niva">egen plan</span>
            {kor === undefined
              ? <div className="small">{egen?.arbete !== undefined && <><b>Arbete:</b> {egen.arbete} </>}{egen?.material !== undefined && <><b>Material:</b> {egen.material}</>}</div>
              : (
                <div className="ls-grupp-falt">
                  <ArbeteFalt etikett={`Eget arbete för ${elev.namn} på lektionen`} varde={egen?.arbete ?? ''} platshallare="Elevens eget arbete" tips="Elevens eget arbete på lektionen. Lämna tomt för gruppens eller klassens plan. Sparas när du lämnar fältet"
                    onSpara={(v) => kor(() => sattElevLektion(lasStruktur(), { elevId: elev.id, amneId: amne.id, nyckel, arbete: v }), v.trim() === '' ? `Det egna arbetet för ${elev.namn} på ${lektionText} är borttaget.` : `Det egna arbetet för ${elev.namn} på ${lektionText} är sparat.`)} />
                  <ArbeteFalt etikett={`Eget material för ${elev.namn} på lektionen`} varde={egen?.material ?? ''} platshallare="Material att förbereda" tips="Det som ska förberedas till eleven inför lektionen. Syns i veckans förberedelser. Sparas när du lämnar fältet"
                    onSpara={(v) => kor(() => sattElevLektion(lasStruktur(), { elevId: elev.id, amneId: amne.id, nyckel, material: v }), v.trim() === '' ? `Materialet för ${elev.namn} på ${lektionText} är borttaget.` : `Materialet för ${elev.namn} på ${lektionText} är sparat.`)} />
                </div>
              )}
          </div>
        );
      })}
      {oppen && kor !== undefined && (
        <label className="small">Egen plan för en elev på lektionen{' '}
          <select aria-label="Lägg till egen plan för en elev på lektionen" title="Välj en elev och skriv elevens eget arbete eller material på just den här lektionen. Övriga elever följer sin grupp eller klassen" value="" onChange={(e) => setNyElev(e.target.value)}>
            <option value="">— välj elev —</option>
            {elever.filter((e) => !visade.some((v) => v.id === e.id)).map((e) => <option key={e.id} value={e.id}>{e.namn}</option>)}
          </select></label>
      )}
    </div>
  );
}
