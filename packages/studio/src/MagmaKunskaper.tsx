/**
 * Del 319 · 🧭 Kunskaper & utvecklingsområden (Resultat → Matematik): vad eleven och klassen klarar och behöver
 * utveckla enligt Magmas Progression, och Magma-testens resultat i procent (Exit tickets och Diagnoser, sorterbara
 * på typ). Allt räknas i kernel (magmaprogression.ts, magmaprov.ts); vyn läser `s` från sin prop (anonymt läge).
 */
import { useState } from 'react';
import {
  elevKunskapsbild, elevKunskapsText, elevMagmaResultat, elevernaIKlassen, klassKunskapsbild, klassKunskapsText, klassMagmaResultat,
  magmaAnalys, magmaEtikett, magmaKategori, magmaOmdome, magmaTypBeslut, progressionerForKlass, sattMagmaTyp,
  MAGMA_KATEGORI_NAMN, MAGMA_KATEGORI_ORDNING, MAGMA_TYP_NAMN, MAGMA_VALBARA_TYPER, PROGRESSION_FARG, PROGRESSION_KODER, PROGRESSION_TOLKNING,
  type Amne, type Klass, type KunskapRad, type MagmaKategori, type MagmaOmdome, type MagmaValbarTyp, type ProgressionKod, type Struktur,
} from '@planner/kernel';
import { lasStruktur } from './store.js';

/** Magmas färger. Färgen står alltid med text bredvid (tolkningen), aldrig ensam. */
export const PROGRESSION_FARGKOD: Record<ProgressionKod, string> = { G: '#1B5E20', g: '#81C784', Y: '#FBC02D', r: '#EF9A9A', R: '#C62828', '-': '#BDBDBD' };
const OMDOME_FARG: Record<MagmaOmdome, string> = { 'Utmärkt': '#6A1B9A', 'Bra': '#1565C0', 'Godkänt': '#2E7D32', 'Under godkänt': '#C62828' };

function Prick({ kod }: { kod: ProgressionKod }) {
  return <span className="mk-prick" style={{ background: PROGRESSION_FARGKOD[kod] }} title={`${PROGRESSION_FARG[kod]} — ${PROGRESSION_TOLKNING[kod]}`} aria-hidden="true" />;
}

function KunskapsLista({ rader, visaFarg = false }: { rader: KunskapRad[]; visaFarg?: boolean }) {
  if (rader.length === 0) return <p className="small muted">Inga.</p>;
  const omraden = [...new Set(rader.map((r) => r.omrade))];
  return (
    <ul className="mk-lista">
      {omraden.map((o) => (
        <li key={o}><b className="small">{o}</b>
          <ul>{rader.filter((r) => r.omrade === o).map((r) => (
            <li key={r.kunskap}><Prick kod={r.kod} /> {r.kunskap}{visaFarg && <small className="muted"> · {PROGRESSION_FARG[r.kod].toLowerCase()}</small>}</li>
          ))}</ul>
        </li>
      ))}
    </ul>
  );
}

function Procent({ p }: { p: number | null | undefined }) {
  if (p === null || p === undefined) return <span className="muted">—</span>;
  const o = magmaOmdome(p);
  return <span style={{ color: o !== null ? OMDOME_FARG[o] : undefined, fontWeight: 600 }} title={o ?? ''}>{Math.round(p)} %</span>;
}

function KopieraKnapp({ text }: { text: string }) {
  const [klar, setKlar] = useState(false);
  return (
    <button className="btn sec sm" title="Kopierar texten så att den kan klistras in i ett dokument eller ett meddelande"
      onClick={() => { void navigator.clipboard?.writeText(text).then(() => { setKlar(true); window.setTimeout(() => setKlar(false), 1500); }); }}>
      {klar ? '✓ Kopierad' : '📋 Kopiera texten'}
    </button>
  );
}

type Flik = 'elev' | 'klass' | 'test';

export function MagmaKunskaper({ s, klass, amne, kor, onStang }: {
  s: Struktur; klass: Klass; amne: Amne | undefined; kor: (fn: () => Struktur, m: string) => void; onStang: () => void;
}) {
  const [flik, setFlik] = useState<Flik>('elev');
  const elever = elevernaIKlassen(s, klass.id).sort((a, b) => a.namn.localeCompare(b.namn, 'sv'));
  const [elevId, setElevId] = useState(elever[0]?.id ?? '');
  const hamtningar = progressionerForKlass(s, klass.id);
  const senaste = hamtningar[hamtningar.length - 1];
  return (
    <div className="card mk-panel" role="region" aria-label="Kunskaper och utvecklingsområden">
      <div className="rad" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <h3 style={{ margin: 0 }}>🧭 Kunskaper & utvecklingsområden <small className="muted">· {klass.namn}{amne !== undefined ? ` · ${amne.namn}` : ''}</small></h3>
        <span className="small muted">{senaste !== undefined ? `Magmas Progression hämtad ${senaste.datum}${hamtningar.length > 1 ? ` (${hamtningar.length} hämtningar)` : ''}` : 'ingen Progression importerad'}</span>
        <span className="spacer" />
        <div className="rad" role="tablist" aria-label="Visa" style={{ gap: 4 }}>
          {([['elev', '👤 Per elev', 'Vad eleven klarar och behöver utveckla, med en beskrivning'], ['klass', '👥 Klassen', 'Klassens styrkor och utvecklingsområden'], ['test', '📊 Testresultat %', 'Exit tickets och diagnoser i procent, sorterbara på typ']] as const).map(([id, namn, hjalp]) => (
            <button key={id} role="tab" aria-selected={flik === id} className={`chipbtn ${flik === id ? 'act' : ''}`} title={hjalp} onClick={() => setFlik(id)}>{namn}</button>
          ))}
        </div>
        <button className="icon-btn" aria-label="Stäng" title="Stäng Kunskaper & utvecklingsområden" onClick={onStang}>✕</button>
      </div>
      {senaste === undefined && flik !== 'test' && (
        <p className="status warn small">Ingen Progression för {klass.namn} ännu. Hämta Magma-sammanställningen (Magma_resultat_….xlsx) och läs in den under 📥 Importera → Magma — kunskaperna och utvecklingsområdena tas från Magmas Progression.</p>
      )}
      {flik === 'elev' && senaste !== undefined && <ElevFlik s={s} klass={klass} amne={amne} elever={elever} elevId={elevId} setElevId={setElevId} />}
      {flik === 'klass' && senaste !== undefined && <KlassFlik s={s} klass={klass} amne={amne} />}
      {flik === 'test' && <TestFlik s={s} klass={klass} amne={amne} kor={kor} />}
    </div>
  );
}

function ElevFlik({ s, klass, amne, elever, elevId, setElevId }: {
  s: Struktur; klass: Klass; amne: Amne | undefined; elever: Array<{ id: string; namn: string }>; elevId: string; setElevId: (id: string) => void;
}) {
  const i = Math.max(0, elever.findIndex((e) => e.id === elevId));
  const elev = elever[i];
  if (elev === undefined) return <p className="muted small">Klassen har inga elever.</p>;
  const bild = elevKunskapsbild(s, klass.id, elev.id);
  const res = elevMagmaResultat(s, klass.id, elev.id, amne?.id);
  const text = bild !== null ? elevKunskapsText(bild, res) : [];
  return (
    <div className="mk-elev">
      <div className="rad" style={{ gap: 6, alignItems: 'center', margin: '8px 0' }}>
        <button className="btn sec sm" aria-label="Föregående elev" title="Föregående elev" disabled={i === 0} onClick={() => setElevId(elever[i - 1].id)}>‹</button>
        <select aria-label="Elev" value={elev.id} onChange={(e) => setElevId(e.target.value)}>
          {elever.map((e, n) => <option key={e.id} value={e.id}>{n + 1}. {e.namn}</option>)}
        </select>
        <button className="btn sec sm" aria-label="Nästa elev" title="Nästa elev" disabled={i === elever.length - 1} onClick={() => setElevId(elever[i + 1].id)}>›</button>
        <span className="spacer" />
        {text.length > 0 && <KopieraKnapp text={`${elev.namn}\n${text.join('\n')}`} />}
      </div>
      {bild === null ? (
        <p className="small muted">{elev.namn} finns inte i den senaste Progression-hämtningen — det finns inget underlag om kunskaperna.</p>
      ) : (<>
        <div className="mk-text">{text.map((r) => <p key={r}>{r}</p>)}</div>
        <div className="mk-kolumner">
          <section className="mk-ruta mk-utveckla"><h4>Utvecklingsområden <small className="muted">({bild.utveckla.length}) · gult, ljusrött och rött</small></h4><KunskapsLista rader={bild.utveckla} visaFarg /></section>
          <section className="mk-ruta mk-klarar"><h4>Klarar bra <small className="muted">({bild.klararBra.length}) · mörkgrönt</small></h4><KunskapsLista rader={bild.klararBra} /></section>
          <section className="mk-ruta"><h4>På väg <small className="muted">({bild.paVag.length}) · ljusgrönt</small></h4><KunskapsLista rader={bild.paVag} />
            <h4 style={{ marginTop: 10 }}>Saknar underlag <small className="muted">({bild.saknarUnderlag.length}) · grått, men klassen har arbetat med det</small></h4><KunskapsLista rader={bild.saknarUnderlag} /></section>
        </div>
        {bild.forandring !== null && (bild.forandring.battre.length > 0 || bild.forandring.samre.length > 0) && (
          <div className="mk-ruta" style={{ marginTop: 8 }}>
            <h4>Sedan hämtningen {bild.forandring.fran}</h4>
            <ul className="mk-lista small">
              {bild.forandring.battre.map((r) => <li key={`b${r.kunskap}`}>▲ <Prick kod={r.fore} />→<Prick kod={r.kod} /> {r.kunskap} <small className="muted">({PROGRESSION_FARG[r.fore].toLowerCase()} → {PROGRESSION_FARG[r.kod].toLowerCase()})</small></li>)}
              {bild.forandring.samre.map((r) => <li key={`s${r.kunskap}`}>▼ <Prick kod={r.fore} />→<Prick kod={r.kod} /> {r.kunskap} <small className="muted">({PROGRESSION_FARG[r.fore].toLowerCase()} → {PROGRESSION_FARG[r.kod].toLowerCase()})</small></li>)}
            </ul>
          </div>
        )}
      </>)}
      <div className="mk-kolumner" style={{ marginTop: 8 }}>
        {(['diagnos', 'exit'] as const).map((kat) => {
          const lista = kat === 'diagnos' ? res.diagnoser : res.exit;
          return (
            <section key={kat} className="mk-ruta">
              <h4>{kat === 'diagnos' ? 'Diagnoser' : 'Exit tickets'} i Magma {kat === 'exit' && res.exitSnitt !== null && <small className="muted">· snitt {res.exitSnitt} %</small>}</h4>
              {lista.length === 0 ? <p className="small muted">Inga resultat.</p> : (
                <table className="tbl small"><tbody>{lista.map((x) => <tr key={`${x.datum}|${x.prov}`}><td>{x.datum}</td><td>{x.etikett}</td><td><Procent p={x.procent} /></td></tr>)}</tbody></table>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Fordelning({ antal, medFarg }: { antal: Record<ProgressionKod, number>; medFarg: number }) {
  if (medFarg === 0) return <span className="muted small">—</span>;
  const koder = PROGRESSION_KODER.filter((k) => k !== '-' && antal[k] > 0);
  return (
    <span className="mk-fordelning" role="img" aria-label={koder.map((k) => `${PROGRESSION_FARG[k]} ${antal[k]}`).join(', ')}>
      {koder.map((k) => <span key={k} style={{ width: `${(antal[k] / medFarg) * 100}%`, background: PROGRESSION_FARGKOD[k], color: k === 'G' || k === 'R' ? '#fff' : '#222' }} title={`${PROGRESSION_FARG[k]} (${PROGRESSION_TOLKNING[k]}): ${antal[k]}`}>{antal[k]}</span>)}
    </span>
  );
}

function KlassFlik({ s, klass, amne }: { s: Struktur; klass: Klass; amne: Amne | undefined }) {
  const [sortering, setSortering] = useState<'utveckla' | 'magma'>('utveckla');
  const bild = klassKunskapsbild(s, klass.id);
  if (bild === null) return null;
  const text = klassKunskapsText(bild, klass.namn, klassMagmaResultat(s, klass.id, amne?.id));
  const rader = sortering === 'magma' ? bild.arbetade : [...bild.arbetade].sort((a, b) => b.utvecklaElever.length - a.utvecklaElever.length || (a.andelKlarar ?? 0) - (b.andelKlarar ?? 0));
  return (
    <div className="mk-klass">
      <div className="rad" style={{ gap: 6, margin: '8px 0', alignItems: 'center' }}>
        <span className="spacer" />
        <KopieraKnapp text={`${klass.namn}\n${text.join('\n')}`} />
      </div>
      <div className="mk-text">{text.map((r) => <p key={r}>{r}</p>)}</div>
      <div className="rad" style={{ gap: 6, alignItems: 'center', margin: '8px 0 4px' }}>
        <h4 style={{ margin: 0 }}>Kunskaper som klassen har arbetat med <small className="muted">({bild.arbetade.length})</small></h4>
        <span className="spacer" />
        <button className="chipbtn act" title="Byt ordning: flest elever med gult eller rött först, eller Magmas ordning (område för område)" onClick={() => setSortering(sortering === 'utveckla' ? 'magma' : 'utveckla')}>
          {sortering === 'utveckla' ? 'Flest att utveckla först' : 'Magmas ordning'}
        </button>
      </div>
      <table className="tbl small mk-klasstabell">
        <thead><tr><th>Område</th><th>Kunskap</th><th title="Antal elever per färg (grå räknas inte)">Fördelning</th><th title="Andel gröna av eleverna med färg">Gröna</th><th>Behöver utveckla</th></tr></thead>
        <tbody>{rader.map((r) => (
          <tr key={`${r.omrade}|${r.kunskap}`}>
            <td className="muted">{r.omrade}</td>
            <td>{r.kunskap}</td>
            <td><Fordelning antal={r.antal} medFarg={r.medFarg} /></td>
            <td style={{ whiteSpace: 'nowrap' }}>{r.andelKlarar ?? '—'} %</td>
            <td>{r.utvecklaElever.length === 0 ? <span className="muted">—</span> : (
              <details><summary>{r.utvecklaElever.length} {r.utvecklaElever.length === 1 ? 'elev' : 'elever'}</summary>
                <ul className="mk-lista">{r.utvecklaElever.map((e) => <li key={e.elevId}><Prick kod={e.kod} /> {e.namn} <small className="muted">{PROGRESSION_FARG[e.kod].toLowerCase()}</small></li>)}</ul>
              </details>
            )}</td>
          </tr>
        ))}</tbody>
      </table>
      {bild.enstaka.length > 0 && <details className="small"><summary>Bara enstaka elever har färg ({bild.enstaka.length})</summary><ul className="mk-lista">{bild.enstaka.map((r) => <li key={r.kunskap}>{r.kunskap} <small className="muted">· {r.omrade} · {r.medFarg} elever</small></li>)}</ul></details>}
      {bild.ejArbetade.length > 0 && <details className="small"><summary>Ej arbetat med i Magma ({bild.ejArbetade.length}) — saknat underlag, inte klarat</summary><ul className="mk-lista">{bild.ejArbetade.map((r) => <li key={r.kunskap}>{r.kunskap} <small className="muted">· {r.omrade}</small></li>)}</ul></details>}
    </div>
  );
}

function TestFlik({ s, klass, amne, kor }: { s: Struktur; klass: Klass; amne: Amne | undefined; kor: (fn: () => Struktur, m: string) => void }) {
  const [kategorier, setKategorier] = useState<MagmaKategori[]>([]);
  const [sortering, setSortering] = useState<'typ' | 'datum'>('typ');
  // Lektionsövningar redovisas inte (lärarens beslut 9 december 2026)
  const alla = magmaAnalys(s, klass.id, amne?.id, ['diagnos', 'exit', 'laxforhor']);
  const finns = MAGMA_KATEGORI_ORDNING.filter((k) => alla.prov.some((p) => p.kategori === k));
  const valda = kategorier.length === 0 ? finns : kategorier;
  const ordning = alla.prov.map((p, i) => ({ p, i })).filter((x) => valda.includes(x.p.kategori))
    .sort((a, b) => (sortering === 'typ' ? MAGMA_KATEGORI_ORDNING.indexOf(a.p.kategori) - MAGMA_KATEGORI_ORDNING.indexOf(b.p.kategori) : 0) || a.p.datum.localeCompare(b.p.datum));
  const snitt = (v: Array<number | null>) => { const t = v.filter((x): x is number => x !== null); return t.length > 0 ? t.reduce((a, b) => a + b, 0) / t.length : null; };
  const medElev = alla.elever.filter((e) => ordning.some((x) => e.procent[x.i] !== null));
  // Testen i klassen med typ — läraren kan ändra typen (gäller testet med samma namn i alla klasser)
  const elevIds = new Set(s.elever.filter((e) => e.klassId === klass.id).map((e) => e.id));
  const provnamn = [...new Set((s.resultat ?? []).filter((r) => r.kalla === 'magma' && elevIds.has(r.elevId) && (amne === undefined || r.amneId === amne.id)).map((r) => r.prov))].sort((a, b) => a.localeCompare(b, 'sv', { numeric: true }));
  const andraTyp = (prov: string, typ: MagmaValbarTyp) => kor(() => sattMagmaTyp(lasStruktur(), prov, typ), `${prov} räknas nu som ${MAGMA_KATEGORI_NAMN[typ].toLowerCase()}${typ === 'ovning' ? ' och visas inte längre bland resultaten' : ''}.`);
  return (
    <div className="mk-test">
      <div className="rad" role="group" aria-label="Typ av test" style={{ gap: 6, margin: '8px 0', flexWrap: 'wrap', alignItems: 'center' }}>
        <button className={`chipbtn ${kategorier.length === 0 ? 'act' : ''}`} aria-pressed={kategorier.length === 0} title="Visa diagnoser och exit tickets" onClick={() => setKategorier([])}>Alla</button>
        {finns.map((k) => (
          <button key={k} className={`chipbtn ${kategorier.includes(k) ? 'act' : ''}`} aria-pressed={kategorier.includes(k)} title={`Visa bara ${MAGMA_KATEGORI_NAMN[k].toLowerCase()} (klicka igen för att ta bort)`}
            onClick={() => setKategorier(kategorier.includes(k) ? kategorier.filter((x) => x !== k) : [...kategorier, k])}>{MAGMA_KATEGORI_NAMN[k]}</button>
        ))}
        <span className="spacer" />
        <button className="chipbtn act" title="Sortera kolumnerna på typ (diagnoser först, sedan exit tickets) eller bara på datum" onClick={() => setSortering(sortering === 'typ' ? 'datum' : 'typ')}>{sortering === 'typ' ? 'Sorterat på typ' : 'Sorterat på datum'}</button>
      </div>
      {ordning.length === 0 ? <p className="small muted">Inga Exit tickets eller diagnoser från Magma för {klass.namn} ännu (📥 Importera → Magma).</p> : (
        <div className="st-scroll">
          <table className="tbl small mk-testtabell">
            <thead>
              <tr><th rowSpan={2}>Elev</th>{ordning.map(({ p }) => <th key={p.prov} className={`mk-typ-${p.kategori}`}><span className={`st-typ magma-${p.typ}`}>{MAGMA_TYP_NAMN[p.typ]}</span></th>)}
                {valda.map((k) => <th key={k} rowSpan={2} title={`Elevens snitt över ${MAGMA_KATEGORI_NAMN[k].toLowerCase()}`}>Snitt {MAGMA_KATEGORI_NAMN[k].toLowerCase()}</th>)}</tr>
              <tr>{ordning.map(({ p }) => <th key={p.prov} title={`${p.prov} · ${p.datum}`}>{magmaEtikett(p)}<br /><small className="muted">{p.datum.slice(5)}</small></th>)}</tr>
            </thead>
            <tbody>
              {medElev.map((e) => (
                <tr key={e.elevId}>
                  <td>{e.namn}</td>
                  {ordning.map(({ p, i }) => <td key={p.prov}><Procent p={e.procent[i]} /></td>)}
                  {valda.map((k) => <td key={k}><Procent p={snitt(ordning.filter((x) => x.p.kategori === k).map((x) => e.procent[x.i]))} /></td>)}
                </tr>
              ))}
              <tr className="mk-medel"><td><b>Klassens medel</b></td>{ordning.map(({ p }) => <td key={p.prov}><Procent p={p.medel} /> <small className="muted">({p.antal})</small></td>)}
                {valda.map((k) => <td key={k}><Procent p={snitt(ordning.filter((x) => x.p.kategori === k).map((x) => x.p.medel))} /></td>)}</tr>
            </tbody>
          </table>
        </div>
      )}
      <p className="small muted">Procent = rätt (på första försöket eller efter flera försök) delat med antal uppgifter. Omdöme: 70 % Godkänt · 85 % Bra · 95 % Utmärkt. Test som gjorts om (samma uppgifter, t.ex. "rest") räknas som ett test — elevens senaste försök gäller.</p>
      {provnamn.length > 0 && (
        <details className="small">
          <summary>Testens typ ({provnamn.length}) — ändra om ett test hamnat fel</summary>
          <table className="tbl small"><tbody>{provnamn.map((p) => {
            const b = magmaTypBeslut(p, s.magmaTyper); const kat = magmaKategori(b.typ);
            return (
              <tr key={p}>
                <td>{p}</td>
                <td><select aria-label={`Typ för ${p}`} value={kat === 'laxforhor' ? 'diagnos' : kat} title={b.regel} onChange={(e) => andraTyp(p, e.target.value as MagmaValbarTyp)}>
                  {MAGMA_VALBARA_TYPER.map((x) => <option key={x} value={x}>{MAGMA_KATEGORI_NAMN[x]}</option>)}
                </select>{!b.saker && <span className="st-krav ej" title={b.regel}> ?</span>}</td>
                <td className="muted">{b.regel}</td>
              </tr>
            );
          })}</tbody></table>
        </details>
      )}
    </div>
  );
}
