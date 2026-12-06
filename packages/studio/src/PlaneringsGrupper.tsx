/**
 * Del 273 · Fliken 👥 Grupper. En planeringsgrupp är en eller flera av klassens elever som följer klassens
 * lektioner (samma lektioner och datum) men kan ha **egen BAM** och **eget arbete** — klassens arbete står då
 * som extra. Gruppen gäller i alla klassens ämnen; här kan elever läggas till eller tas bort i just det här
 * ämnet. Gruppen kan väljas ur resultatgrupperna (Resultat → Trendkluster, t.ex. Riskzon), och vid varje elev
 * står vilken resultatgrupp eleven tillhör.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  BAM_TYPER, BAM_TYPNAMN_FLERA, KLUSTER_NAMN, amnesPlanFor, bamAvvikelse, bamGruppFor, bamMallarFor, bamTypFor, effektivaNivaer, eleverIResultatgrupp, gruppensArbete, gruppensBam,
  gruppensElever, gruppensPlanering, gruppensResultatgrupper, hamtaGruppLektion, provlappForGrupp, hamtaLektionsplan, klassensElever, klassensGrupper, ledigtGruppnamn, lektionensBam, lektionsNamn, mallensTyp, resultatgrupper,
  sattGruppBam, sattGruppElevIAmne, sattGruppLektion, sparaGrupp, standardBamDelar, taBortGrupp, tavelTidslinje,
  type Amne, type BamDel, type BamTyp, type Bok, type Kluster, type LektionensBam, type PlaneradLektion, type PlaneringsGrupp, type Struktur,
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
  const elever = useMemo(() => klassensElever(s, klassId), [s, klassId]);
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
        <b>{elevOrd(valda.length)} valda</b>{valda.length > 0 ? ` — resultatgrupper: ${[...valdaKluster.map((x) => `${KLUSTER_NAMN[x.k]} ${x.antal}`), ...(utan > 0 ? [`utan resultat ${utan}`] : [])].join(' · ')}` : ''}
      </p>
      {fel !== '' && <p className="status warn" role="alert">✗ {fel}</p>}
      <div className="rad" style={{ gap: 6 }}>
        <button type="button" className="btn sm" title="Spara gruppen — den gäller i alla klassens ämnen och följer klassens lektioner. Ångra med ↩ eller Ctrl+Z"
          onClick={() => {
            try {
              const r = sparaGrupp(lasStruktur(), { ...(grupp !== undefined ? { id: grupp.id } : {}), klassId, namn, elevIds: valda });
              kor(() => r.s, `Gruppen ”${namn.trim()}” i ${klassNamn} är sparad med ${elevOrd(valda.length)}. Den följer klassens lektioner — ge den egen BAM och eget arbete under 👥 Grupper.`);
              onKlar();
            } catch (e) { setFel((e as Error).message); }
          }}>💾 Spara gruppen</button>
        <button type="button" className="btn sec sm" title="Stäng utan att spara" onClick={onKlar}>Avbryt</button>
      </div>
    </div>
  );
}

/** Ett fält som sparar när man lämnar det — en ändring blir ett steg att ångra. */
function ArbeteFalt({ etikett, varde, platshallare, onSpara }: { etikett: string; varde: string; platshallare: string; onSpara: (v: string) => void }) {
  const [utkast, setUtkast] = useState(varde);
  useEffect(() => { setUtkast(varde); }, [varde]);
  return <input aria-label={etikett} title="Gruppens eget arbete på lektionen. Lämna tomt för uppgifterna på E-nivå. Sparas när du lämnar fältet" value={utkast} placeholder={platshallare}
    onChange={(e) => setUtkast(e.target.value)} onBlur={() => { if (utkast.trim() !== varde.trim()) onSpara(utkast); }} />;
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
        <thead><tr><th>Lektion</th><th title="Klassens uppgifter på lektionen">Klassen</th><th title="Gruppens arbete: egen text, annars uppgifterna på E-nivå. Klassens övriga innehåll står som extra">{grupp.namn}: arbete</th><th title="Gruppens BAM: egna delar, gruppens mall eller klassens BAM">BAM</th></tr></thead>
        <tbody>
          {plan.map((r, i) => ({ r, i })).filter(({ r }) => r.kapitel === valt).map(({ r, i }) => {
            const nyckel = radNyckel(r, i);
            const lp = hamtaLektionsplan(s, amne.id, i);
            const namn = lektionsNamn(r.lektion, lp);
            const eff = effektivaNivaer(r.lektion, lp);
            const gl = hamtaGruppLektion(s, grupp.id, amne.id, nyckel);
            const arb = gruppensArbete(gl?.arbete, eff, bok.nivaer);
            const forslag = gruppensArbete(undefined, eff, bok.nivaer);
            const klassens = klassensBamFor(s, amne, r, i);
            const gb = gruppensBam(s, grupp, amne, { datum: r.datum, nyckel, typ: r.lektion.typ }, klassens);
            const standard = gb.delar ?? (r.start !== null && r.slutTid !== null ? standardBamDelar(r.lektion, r.start, r.slutTid) : []);
            const lektionText = `${namn}${r.lektion.del > 1 ? ` · del ${r.lektion.del}` : ''} (${dagOchDatum(r.datum)})`;
            return (
              <tr key={nyckel} className={r.datum !== null && r.datum < idag ? 'varit' : undefined}>
                <td><b>{namn}</b>{r.lektion.del > 1 ? ` · del ${r.lektion.del}` : ''}<br /><span className="muted">{dagOchDatum(r.datum)}{r.start !== null ? ` ${r.start}–${r.slutTid}` : ''}</span></td>
                <td className="muted">{gruppensArbete('x', eff, bok.nivaer).extra ?? '—'}</td>
                <td>
                  <ArbeteFalt etikett={`Arbete för ${grupp.namn}: ${lektionText}`} varde={gl?.arbete ?? ''} platshallare={forslag.arbete !== '' ? `${forslag.arbete} (E-nivå)` : 'Gruppens arbete'}
                    onSpara={(v) => kor(() => sattGruppLektion(lasStruktur(), { gruppId: grupp.id, amneId: amne.id, nyckel, arbete: v }), v.trim() === '' ? `${grupp.namn} arbetar med E-nivåns uppgifter på ${lektionText} igen.` : `Arbetet för ${grupp.namn} på ${lektionText} är sparat.`)} />
                  {arb.extra !== null && <div className="muted grupp-extra">Extra (klassens): {arb.extra}</div>}
                </td>
                <td>
                  <span className="grupp-bam-text" aria-label={`BAM för ${grupp.namn}: ${lektionText}`}>{gb.kalla === 'egen' ? 'egna delar' : gb.kalla === 'gruppmall' ? `gruppens mall ”${gb.mall!.namn}”` : 'som klassen'}</span>{' '}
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
        return (
          <section key={g.id} className="grupp-kort" aria-label={`Gruppen ${g.namn}`}>
            <div className="rad" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <b className="grupp-namn">{g.namn}</b>
              <span className="small muted">{elevOrd(rg.elever.length)} i {amne.namn}{rg.elever.length !== g.elevIds.length || !g.elevIds.every((id) => iAmnet.has(id)) ? ` · ${elevOrd(g.elevIds.length)} i gruppen i övrigt` : ''}</span>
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
                <li key={elev.id}>{elev.namn} <ResultatMarke kluster={kluster} />{baraHar.has(elev.id) && <span className="grupp-bara" title={`Med i gruppen bara i ${amne.namn}`}>bara i {amne.namn}</span>}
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
    </div>
  );
}

/** Lektionssidan: varje grupps arbete och BAM på lektionen, under klassens tider. */
export function GrupperPaLektion({ s, amne, bok, rad, index, klassens }: { s: Struktur; amne: Amne; bok: Bok; rad: PlaneradLektion; index: number; klassens: LektionensBam }) {
  const grupper = klassensGrupper(s, amne.klassId).filter((g) => gruppensElever(s, g, amne.id).length > 0);
  if (grupper.length === 0) return null;
  const nyckel = radNyckel(rad, index);
  const eff = effektivaNivaer(rad.lektion, hamtaLektionsplan(s, amne.id, index));
  return (
    <div className="ls-grupper" role="region" aria-label="Grupper på lektionen">
      {grupper.map((g) => {
        const arb = gruppensArbete(hamtaGruppLektion(s, g.id, amne.id, nyckel)?.arbete, eff, bok.nivaer);
        const gb = gruppensBam(s, g, amne, { datum: rad.datum, nyckel, typ: rad.lektion.typ }, klassens);
        const tider = gb.kalla !== 'klassen' && gb.delar !== undefined && rad.start !== null && rad.slutTid !== null ? tavelTidslinje(rad.lektion, rad.start, rad.slutTid, gb.delar) : [];
        const avvik = gb.kalla !== 'klassen' && gb.delar !== undefined && rad.start !== null && rad.slutTid !== null ? bamAvvikelse(rad.start, rad.slutTid, gb.delar) : 0;
        return (
          <div key={g.id} className="ls-grupp" role="group" aria-label={`${g.namn} på lektionen`}>
            <b>👥 {g.namn}</b> <span className="muted small">{gruppensElever(s, g, amne.id).map((e) => e.namn).join(', ')}</span>
            <div className="small"><b>Arbete:</b> {arb.arbete !== '' ? arb.arbete : '—'}{!arb.egen && arb.arbete !== '' ? ' (E-nivå)' : ''}{arb.extra !== null && <span className="muted"> · Extra (klassens): {arb.extra}</span>}</div>
            <div className="small"><b>BAM:</b> {gb.kalla === 'klassen' ? 'som klassen' : `${gb.kalla === 'egen' ? 'egna delar' : `gruppens mall ”${gb.mall!.namn}”`}: ${tider.map((x) => `${x.start}–${x.slut} ${x.namn}`).join(' · ')}`}
              {avvik > 0 && <span className="status warn"> ⚠ {avvik} min längre än passet</span>}</div>
          </div>
        );
      })}
    </div>
  );
}
