/**
 * Del 272 · Knappen 🧑‍🏫 Vikarieplanering. Öppnar en ruta med dagens (eller några dagars) pass i tidsordning.
 * Varje pass har ett förslag ur planeringen som läraren kan skriva om; texten sparas per dag och pass och går
 * att ångra. Planeringen laddas ner som Word eller kopieras som text.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  BAM_TYPNAMN, bamGruppFor, bamMallarFor, filmKalla, forstaDagMedPass, laggFilmITexten, mallensTyp, sattVikarieBam, sattVikarieText, vikariePassRubrik, vikarieText, vikarieplanering,
  type Struktur, type VikariePass,
} from '@planner/kernel';
import { lasStruktur } from './store.js';

const plusDagar = (datum: string, n: number) => { const d = new Date(`${datum}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** Ett textfält som sparar när man lämnar det — så att varje ändring blir ett steg att ångra, inte varje tecken. */
function Falt({ etikett, varde, onSpara, rader, platshallare, title }: { etikett: string; varde: string; onSpara: (v: string) => void; rader: number; platshallare?: string; title: string }) {
  const [utkast, setUtkast] = useState(varde);
  useEffect(() => { setUtkast(varde); }, [varde]);
  return <textarea aria-label={etikett} title={title} rows={rader} value={utkast} placeholder={platshallare}
    onChange={(e) => setUtkast(e.target.value)} onBlur={() => { if (utkast.trim() !== varde.trim()) onSpara(utkast); }} />;
}

/**
 * Del 276 · BAM och film för ett pass. BAM: ämnets vikariemall, en annan mall eller ingen — den ger passets tider.
 * Film: välj bland filmerna som finns i planeringen för området, eller lägg in en egen med namn och länk. Filmen
 * hamnar i passets text som en länk med filmens namn och var den finns (Binogi, UR, Begreppa, YouTube).
 */
function PassVerktyg({ s, p, kor }: { s: Struktur; p: VikariePass; kor: (fn: () => Struktur, m: string) => void }) {
  const [egen, setEgen] = useState(false);
  const [namn, setNamn] = useState('');
  const [lank, setLank] = useState('');
  const [fel, setFel] = useState('');
  const grupp = bamGruppFor(p.amnesNamn);
  const mallar = grupp === null ? [] : bamMallarFor(s, grupp);
  const rubrik = vikariePassRubrik(p);
  const laggFilm = (film: { titel: string; url: string }) => {
    try {
      const ny = laggFilmITexten(p.text, film);
      setFel('');
      if (ny === p.text) { setFel(`”${film.titel.trim()}” står redan i texten.`); return false; }
      kor(() => sattVikarieText(lasStruktur(), p.nyckel, ny), `Filmen ”${film.titel.trim()}” (${filmKalla(film.url)}) är inlagd som länk för ${rubrik}.`);
      return true;
    } catch (e) { setFel((e as Error).message); return false; }
  };
  const harFilmITexten = /\]\(https?:\/\//.test(p.text.split('\n').filter((r) => /^Film(er)?:/.test(r)).join(' '));
  return (
    <div className="vikarie-verktyg" role="group" aria-label={`BAM och film för ${rubrik}`}>
      {grupp !== null && (
        <label className="small">⏱ BAM{' '}
          <select aria-label={`BAM för ${rubrik}`} title="Vilken BAM passet ska ha i vikarieplaneringen — den ger tiderna under passets rad. Ämnets vikariemall väljs under BAM i menyn" value={p.bamVal ?? ''}
            onChange={(e) => { const v = e.target.value; kor(() => sattVikarieBam(lasStruktur(), p.nyckel, v === '' ? null : v), v === '' ? `${rubrik} följer ämnets vikariemall igen.` : v === 'ingen' ? `${rubrik} har ingen BAM i vikarieplaneringen.` : `${rubrik} följer BAM:en ”${mallar.find((m) => m.id === v)?.namn ?? ''}”.`); }}>
            <option value="">{p.bamStandard !== null ? `ämnets vikariemall (${p.bamStandard})` : 'ämnets vikariemall (ingen vald)'}</option>
            <option value="ingen">ingen BAM</option>
            {mallar.map((m) => <option key={m.id} value={m.id}>{m.namn} ({BAM_TYPNAMN[mallensTyp(m)].toLowerCase()})</option>)}
          </select></label>
      )}
      <label className="small">🎬 Film{' '}
        <select aria-label={`Film till ${rubrik}`} title="Lägg in en film i passets text som en länk med filmens namn och var den finns. Listan visar filmerna i planeringen för området — lektionens egna först" value=""
          onChange={(e) => { const v = e.target.value; if (v === 'egen') { setEgen(true); setFel(''); return; } const f = p.filmer.find((x) => x.url === v); if (f !== undefined) laggFilm(f); }}>
          <option value="">{p.filmer.length > 0 ? '— välj film ur planeringen —' : '— inga filmer i planeringen för området —'}</option>
          {p.filmer.map((f) => <option key={f.url} value={f.url}>{f.avsnitt} · {f.titel} ({f.kalla})</option>)}
          <option value="egen">➕ egen film (namn och länk) …</option>
        </select></label>
      {egen && (
        <span className="rad vikarie-egenfilm" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <input aria-label={`Filmens namn för ${rubrik}`} title="Filmens riktiga namn — det blir länkens text" placeholder="Filmens namn" value={namn} onChange={(e) => setNamn(e.target.value)} />
          <input aria-label={`Filmens länk för ${rubrik}`} title="Länken till filmen — var filmen finns (Binogi, UR, Begreppa, YouTube) läses ur länken" placeholder="https://…" value={lank} style={{ minWidth: 240 }} onChange={(e) => setLank(e.target.value)} />
          {lank.trim() !== '' && <span className="small muted">{filmKalla(lank)}</span>}
          <button className="btn sm" title="Lägg in filmen i passets text som en länk med namnet och var den finns" onClick={() => { if (laggFilm({ titel: namn, url: lank })) { setNamn(''); setLank(''); setEgen(false); } }}>➕ Lägg in filmen</button>
          <button className="btn sec sm" title="Stäng utan att lägga in någon film" onClick={() => { setEgen(false); setFel(''); }}>Avbryt</button>
        </span>
      )}
      {fel !== '' && <span className="small status warn" role="alert">{fel}</span>}
      {p.harFilmDel && !harFilmITexten && <span className="small vikarie-tips" role="note">🎬 BAM:en har avsnittet Film, men ingen film står i texten — välj en film.</span>}
    </div>
  );
}

export function VikarieKnapp({ s, skolarId, kor, meddela, idag: idagIn, className = 'btn sec sm' }: {
  s: Struktur; skolarId: string | undefined;
  kor: (fn: () => Struktur, m: string) => void;
  meddela?: (m: string) => void;
  idag?: string; className?: string;
}) {
  const idag = idagIn ?? new Date().toISOString().slice(0, 10);
  const [oppen, setOppen] = useState(false);
  const [fran, setFran] = useState(idag);
  const [till, setTill] = useState(idag);
  const skolar = s.skolar.find((x) => x.id === skolarId) ?? s.skolar[0];
  const plan = useMemo(() => (oppen && skolar !== undefined ? vikarieplanering(s, skolar.id, fran, till, idag) : null), [oppen, s, skolar, fran, till, idag]);
  useEffect(() => {
    if (!oppen) return undefined;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') setOppen(false); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [oppen]);

  const oppna = () => {
    // Börja på idag — eller på nästa dag med lektioner när dagens är slut eller det är helg
    const forsta = skolar === undefined ? null : forstaDagMedPass(s, skolar.id, idag, idag);
    const start = forsta ?? idag;
    setFran(start); setTill(start); setOppen(true);
  };
  const valjDag = (d: string) => { setFran(d); setTill(d); };
  const spara = (nyckel: string, text: string | null, m: string) => kor(() => sattVikarieText(lasStruktur(), nyckel, text), m);
  const antalPass = plan?.dagar.reduce((n, d) => n + d.pass.length, 0) ?? 0;

  return (
    <>
      <button className={className} style={{ whiteSpace: 'nowrap' }} disabled={skolar === undefined} onClick={oppna}
        title="Skapa en instruktion till vikarien: dagens pass med klass, ämne och vad eleverna ska göra — förslag ur planeringen som du kan skriva om. Laddas ner som Word">🧑‍🏫 Vikarieplanering</button>
      {oppen && plan !== null && (
        <div className="st-info-bak" role="presentation">
          <div className="vikarie-ruta" role="dialog" aria-label="Vikarieplanering">
            <div className="rad vikarie-topp">
              <b>🧑‍🏫 Vikarieplanering</b><span className="spacer" />
              <button className="btn sm" disabled={antalPass === 0} title="Ladda ner vikarieplaneringen som Word-fil (.docx) med dagens översikt och ett block per pass"
                onClick={() => { void import('./vikarieWord.js').then(({ laddaNerVikarieplanering }) => laddaNerVikarieplanering(plan)).then(() => meddela?.('Vikarieplaneringen är nedladdad som Word.')); }}>⬇ Ladda ner Word</button>
              <button className="btn sec sm" disabled={antalPass === 0} title="Kopiera vikarieplaneringen som text — till mejl eller Teams"
                onClick={() => { void navigator.clipboard?.writeText(vikarieText(plan)).then(() => meddela?.('Vikarieplaneringen är kopierad som text.')); }}>📋 Kopiera som text</button>
              <button className="btn sec sm" title="Stäng rutan — texterna du har skrivit är sparade" onClick={() => setOppen(false)}>✕ Stäng</button>
            </div>
            <div className="rad vikarie-dagar" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <label className="small">Från<br /><input type="date" aria-label="Vikarieplanering från" title="Första dagen vikarien har dina lektioner" value={fran} onChange={(e) => { setFran(e.target.value); if (e.target.value > till) setTill(e.target.value); }} /></label>
              <label className="small">Till<br /><input type="date" aria-label="Vikarieplanering till" title="Sista dagen — samma som Från för en enda dag" value={till} min={fran} onChange={(e) => setTill(e.target.value < fran ? fran : e.target.value)} /></label>
              <button className="btn sec sm" title="Visa dagens pass" onClick={() => valjDag(idag)}>Idag</button>
              <button className="btn sec sm" title="Visa nästa dag med lektioner efter den valda" disabled={skolar === undefined || forstaDagMedPass(s, skolar.id, plusDagar(till, 1), idag) === null}
                onClick={() => { const d = forstaDagMedPass(s, skolar!.id, plusDagar(till, 1), idag); if (d !== null) valjDag(d); }}>Nästa skoldag →</button>
              <span className="small muted">{antalPass} pass{plan.dagar.length > 1 ? ` på ${plan.dagar.length} dagar` : ''}</span>
            </div>
            <label className="small vikarie-intro">Inledning<br />
              <Falt etikett="Inledning till vikarien" title="Texten överst i vikarieplaneringen — gäller alla dagar tills du ändrar den" rader={1} varde={plan.intro}
                onSpara={(v) => spara('intro', v, v.trim() === '' ? 'Inledningen är återställd.' : 'Inledningen är sparad.')} /></label>
            {plan.dagar.length === 0 && <p className="muted">Inga lektioner {fran === till ? 'den dagen' : 'de dagarna'}. Välj en annan dag eller tryck <b>Nästa skoldag →</b>.</p>}
            {plan.dagar.map((d) => (
              <section key={d.datum} className="vikarie-dag" aria-label={d.rubrik}>
                <h3>{d.rubrik}</h3>
                {d.pass.map((p) => (
                  <div key={p.nyckel} className="vikarie-pass" role="group" aria-label={vikariePassRubrik(p)}>
                    <div className="vikarie-passhuvud">
                      <span className="vikarie-tid">{p.start} – {p.slut}</span>
                      <span className="vikarie-vad"><b>{p.klassNamn !== '' ? `${p.klassNamn} ` : ''}{p.amnesNamn}</b>{p.marke !== null && <i> {p.marke}</i>}<span className="muted small"> · {p.lektion}</span></span>
                      {p.egen && <button className="btn sec sm" aria-label={`Tillbaka till förslaget för ${vikariePassRubrik(p)}`} title="Ta bort din egen text och visa förslaget ur planeringen igen. Ångra med ↩ eller Ctrl+Z"
                        onClick={() => spara(p.nyckel, null, `Förslaget ur planeringen gäller igen för ${vikariePassRubrik(p)}.`)}>↺ Förslaget</button>}
                    </div>
                    {(p.bamMall !== null || bamGruppFor(p.amnesNamn) !== null) && <p className="small vikarie-tider" aria-label={`Tider för ${vikariePassRubrik(p)}`}>⏱ {p.bamMall !== null ? <>{p.bamVal === null ? 'Vikariemallen' : 'BAM'} ”{p.bamMall}”: {p.tider.join(' · ')}</> : p.bamVal === 'ingen' ? <span className="muted">Ingen BAM för passet.</span> : <span className="muted">Ingen vikariemall är vald för {p.amnesNamn} — välj en BAM för passet här ovanför, eller ämnets vikariemall under BAM i menyn.</span>}</p>}
                    <PassVerktyg s={s} p={p} kor={kor} />
                    {p.tips !== null && <p className="small vikarie-tips" role="note">💡 {p.tips}</p>}
                    <Falt etikett={`Text till vikarien: ${vikariePassRubrik(p)}`} title="Det vikarien ska göra med klassen. En rad som börjar med en etikett och kolon (Eleverna ska: …) får etiketten i fetstil i Word; länkar skrivs [Titel](https://…). Texten sparas när du lämnar fältet"
                      rader={Math.max(3, p.text.split('\n').length + 1)} varde={p.text} platshallare="Skriv vad eleverna ska göra"
                      onSpara={(v) => spara(p.nyckel, v.trim() === p.forslag.trim() ? null : v, v.trim() === '' || v.trim() === p.forslag.trim() ? `Förslaget ur planeringen gäller för ${vikariePassRubrik(p)}.` : `Texten för ${vikariePassRubrik(p)} är sparad.`)} />
                    <span className="small muted">{p.egen ? 'Din egen text.' : p.forslag === '' ? 'Inget förslag — skriv själv.' : 'Förslag ur planeringen — skriv om det som du vill.'}</span>
                  </div>
                ))}
                <label className="small vikarie-obs">OBS! till vikarien (valfritt)<br />
                  <Falt etikett={`OBS för ${d.rubrik}`} title="Något vikarien behöver veta just den dagen — står i en ruta sist för dagen" rader={2} varde={d.obs} platshallare="t.ex. var böckerna finns, eller vad som gäller om något saknas"
                    onSpara={(v) => spara(`${d.datum}|obs`, v, v.trim() === '' ? `OBS för ${d.rubrik} är borttagen.` : `OBS för ${d.rubrik} är sparad.`)} /></label>
              </section>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
