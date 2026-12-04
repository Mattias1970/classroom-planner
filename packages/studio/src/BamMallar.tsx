/**
 * Del 265/271 · Fliken ⏱ BAM. Ämnesgruppen (matematik för sig, NO-ämnena tillsammans) har mallar per lektionstyp:
 * teorilektion, diagnos, prov och laboration. Här väljer läraren
 *   1. en **standardmall per lektionstyp** från och med ett datum (byts med ett nytt val från ett senare datum),
 *   2. en mall för **ett helt kapitel eller vissa delkapitel** — den går före standardmallen.
 * En mall används bara på sin egen lektionstyp och bara i ämnesgruppen. En enskild lektion kan ändå ha sin egen
 * BAM under ✏ Ändra BAM.
 */
import { useState } from 'react';
import {
  BAM_GRUPPNAMN, BAM_TYPER, BAM_TYPNAMN, BAM_TYPNAMN_FLERA, BAM_VALFALT, amnesPlanFor, bamAvsnitt, bamGruppFor, bamMallarFor, bamMedResten, bamOmfangFor, bamSammanfattning, bamValFor, bokLektioner, delkapitelKod, gallandeBamVal,
  hamtaLektionsplan, laggInBamForslag, lektionensBam, mallensTyp, sattBamOmfang, sattBamVal, sparaBamMall, taBortBamMall, taBortBamOmfang, taBortBamVal,
  type BamDel, type BamGrupp, type BamMall, type BamTyp, type BamVal, type Bok, type Struktur,
} from '@planner/kernel';
import { BamDelTabell } from './BamRedigering.js';
import { lasStruktur } from './store.js';

const DAG = ['sön', 'mån', 'tis', 'ons', 'tor', 'fre', 'lör'];
const MAN = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const dagText = (d: string) => `${DAG[new Date(`${d}T00:00:00Z`).getUTCDay()]} ${Number(d.slice(8, 10))} ${MAN[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;

/** Fältet i ett datumval som bär lektionstypens mall. */
const VALFALT = BAM_VALFALT;
const VALETIKETT: Record<BamTyp, string> = { teori: 'Mall som ska gälla', diagnos: 'Mall för diagnoser', prov: 'Mall för prov', laboration: 'Mall för laborationer', vikarie: 'Mall för vikariepass' };
const TYP_FLERA = BAM_TYPNAMN_FLERA;

/**
 * Hur många lektioner som har varit som får en annan BAM av ändringen (lektioner med egna delar räknas inte —
 * de ändras aldrig av ett mallval). Används för att fråga läraren innan något som har varit ändras.
 */
export function varitSomAndras(fore: Struktur, efter: Struktur, grupp: BamGrupp, idag: string): number {
  let n = 0;
  for (const a of fore.amnen) {
    if (bamGruppFor(a.namn) !== grupp) continue;
    (amnesPlanFor(fore, a.id, idag, false)?.a ?? []).forEach((r, i) => {
      if (r.datum === null || r.datum >= idag || hamtaLektionsplan(fore, a.id, i)?.bam !== undefined) return;
      const plats = { bokId: a.bokId, kapitel: r.kapitel, avsnitt: r.lektion.avsnitt };
      const f = lektionensBam(fore, a.namn, r.datum, r.lektion.typ, undefined, plats).delar;
      const e = lektionensBam(efter, a.namn, r.datum, r.lektion.typ, undefined, plats).delar;
      if (JSON.stringify(f ?? null) !== JSON.stringify(e ?? null)) n += 1;
    });
  }
  return n;
}
const VARIT_FRAGA = (n: number) => `${n} ${n === 1 ? 'lektion som har varit visas' : 'lektioner som har varit visas'} då med en annan BAM än ${n === 1 ? 'den hade' : 'de hade'} (lektioner med egna delar ändras inte).\n\nFortsätta ändå? Du kan ångra med ↩ eller Ctrl+Z.`;

/** Hur mallen ryms på ett pass: 'Arbete 10 min' eller '10 min för mycket'. */
export function passarPass(delar: BamDel[], minuter: number): string {
  const fasta = delar.filter((d) => d.resten !== true).reduce((n, d) => n + Math.max(0, Math.round(d.minuter)), 0);
  const rest = delar.find((d) => d.resten === true);
  if (fasta > minuter) return `${fasta - minuter} min för mycket`;
  if (rest === undefined) return fasta === minuter ? 'går jämnt upp' : `${minuter - fasta} min över`;
  return `${rest.namn} ${bamMedResten(delar, minuter).find((d) => d.resten === true)?.minuter ?? 0} min`;
}

export function BamMallar({ s, amnesNamn, idag, kor, bok, passLangder = [] }: {
  s: Struktur; amnesNamn: string; idag: string;
  kor: (fn: () => Struktur, m: string) => void;
  /** Ämnets bok — för valet per kapitel och delkapitel. */
  bok?: Bok;
  /** Hur långa ämnets pass är (minuter), för att visa hur mallarna ryms. */
  passLangder?: number[];
}) {
  const grupp = bamGruppFor(amnesNamn);
  const [redigerar, setRedigerar] = useState<{ id?: string; namn: string; typ: BamTyp; delar: BamDel[] } | null>(null);
  const [fel, setFel] = useState('');
  const [valMall, setValMall] = useState<Partial<Record<BamTyp, string>>>({});
  const [valFran, setValFran] = useState(idag);
  const [kapMall, setKapMall] = useState('');
  const [kapNr, setKapNr] = useState<number | null>(null);
  const [helaKapitlet, setHelaKapitlet] = useState(true);
  const [kapDelar, setKapDelar] = useState<string[]>([]);
  if (grupp === null) return <p className="muted">BAM-mallar finns för matematik och för NO-ämnena. {amnesNamn} följer standard-BAM, och varje lektion kan ha egna delar under ✏ Ändra BAM.</p>;

  const mallar = bamMallarFor(s, grupp);
  const avTyp = (typ: BamTyp) => mallar.filter((m) => mallensTyp(m) === typ);
  const val = bamValFor(s, grupp);
  const nu = gallandeBamVal(s, grupp, idag);
  const namnPa = (id: string | undefined) => mallar.find((m) => m.id === id)?.namn ?? '—';
  const forsok = (fn: () => void) => { try { fn(); setFel(''); } catch (e) { setFel((e as Error).message); } };
  const no = grupp === 'no';
  // Teorimallen måste väljas; de andra typerna kan lämnas på appens standard
  const vald = (typ: BamTyp): string => valMall[typ] ?? (typ === 'teori' ? (avTyp('teori')[0]?.id ?? '') : (nu?.[VALFALT[typ]] ?? ''));
  const valdaNamn = () => BAM_TYPER.filter((t) => vald(t) !== '').map((t) => `${TYP_FLERA[t]}: ”${namnPa(vald(t))}”`).join(', ');
  const nuMall = (m: BamMall) => nu !== null && nu[VALFALT[mallensTyp(m)]] === m.id;

  // Kapitel och delkapitel ur ämnets bok
  const kapitel = bok?.kapitel ?? [];
  const valtKap = kapNr ?? kapitel[0]?.nr ?? null;
  const delkapitel = (() => {
    if (bok === undefined || valtKap === null) return [];
    const ut: Array<{ kod: string; namn: string }> = [];
    for (const x of bokLektioner(bok)) {
      const kod = x.kapitel === valtKap ? delkapitelKod(x.lektion.avsnitt) : null;
      if (kod !== null && !ut.some((d) => d.kod === kod)) ut.push({ kod, namn: x.lektion.avsnitt });
    }
    return ut;
  })();
  const omfang = bamOmfangFor(s, grupp, bok?.id);
  const valdKapMall = kapMall !== '' ? kapMall : (mallar[0]?.id ?? '');
  const kapNamn = (nr: number) => kapitel.find((k) => k.nr === nr)?.namn ?? '';

  /** Lägger avsnittet på sin vanliga plats i ordningen (Startuppgift först, Avslutning sist). */
  const laggTillAvsnitt = (d: BamDel) => {
    if (redigerar === null) return;
    const ordning = bamAvsnitt(grupp).map((x) => x.namn);
    const plats = ordning.indexOf(d.namn);
    let i = redigerar.delar.length;
    for (let j = 0; j < redigerar.delar.length; j += 1) { const p = ordning.indexOf(redigerar.delar[j].namn); if (p > plats) { i = j; break; } }
    const ny = { ...d, ...(d.resten === true && redigerar.delar.some((x) => x.resten === true) ? { resten: undefined, minuter: 10 } : {}) };
    if (ny.resten === undefined) delete ny.resten;
    setRedigerar({ ...redigerar, delar: [...redigerar.delar.slice(0, i), ny, ...redigerar.delar.slice(i)] });
  };

  return (
    <div className="bam-mallar" aria-label="BAM-mallar">
      <h3 style={{ margin: '0 0 4px' }}>⏱ BAM för {BAM_GRUPPNAMN[grupp]}</h3>
      <p className="small muted" style={{ marginTop: 0 }}>
        En BAM är lektionens avsnitt i ordning, med tider. {no ? 'NO-ämnena (biologi, fysik, kemi och teknik) delar den här listan' : 'All matematik delar den här listan'}, och valen gäller alla klasser.
        Varje mall hör till en lektionstyp — teorilektion, diagnos, prov eller laboration — och används bara på lektioner av den typen och bara i {no ? 'NO-ämnena' : 'matematik'}.
        <b> Vikarie har sin egen mall</b>: den används i 🧑‍🏫 Vikarieplaneringen för pass som en vikarie har, aldrig på dina egna lektioner.
        En enskild lektion kan ha sin egen BAM: öppna lektionen och tryck ✏ Ändra BAM.
      </p>

      <section className="bam-ruta" aria-label="BAM som gäller">
        <b>Standardmall per lektionstyp — gäller nu:</b>{' '}
        {nu === null
          ? <span>standard-BAM (läxförhör, genomgång, arbete och exit ticket räknas ur lektionens längd) — ingen mall är vald än.</span>
          : <span>{BAM_TYPER.filter((t) => nu[VALFALT[t]] !== undefined).map((t, i) => <span key={t}>{i > 0 ? ' · ' : ''}{TYP_FLERA[t]}: <b>{namnPa(nu[VALFALT[t]])}</b></span>)} sedan {dagText(nu.fran)}</span>}
        {val.length > 0 && (
          <table className="tbl small" style={{ marginTop: 8 }} aria-label="Val av BAM i datumordning">
            <thead><tr><th>Från och med</th>{BAM_TYPER.map((t) => <th key={t}>{BAM_TYPNAMN[t]}</th>)}<th></th></tr></thead>
            <tbody>{val.map((v: BamVal) => (
              <tr key={v.id} className={nu?.id === v.id ? 'bam-nu' : undefined}>
                <td>{dagText(v.fran)}{v.fran > idag ? ' (kommande)' : nu?.id === v.id ? ' (gäller nu)' : ''}</td>
                {BAM_TYPER.map((t) => <td key={t}>{v[VALFALT[t]] !== undefined ? namnPa(v[VALFALT[t]]) : <span className="muted">{t === 'vikarie' ? 'ingen mall' : 'standard'}</span>}</td>)}
                <td><button className="icon-btn" aria-label={`Ta bort valet från ${v.fran}`} title="Tar bort valet — det tidigare valet gäller då vidare"
                  onClick={() => { if (window.confirm(`Ta bort valet som gäller från ${dagText(v.fran)}?\n\nLektioner från det datumet följer då det tidigare valet (eller standard-BAM). Lektioner med egna delar ändras inte.`)) kor(() => taBortBamVal(lasStruktur(), v.id), 'Valet av BAM är borttaget.'); }}>🗑</button></td>
              </tr>
            ))}</tbody>
          </table>
        )}
        <div className="rad bam-nyttval" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'flex-end', marginTop: 10 }}>
          {BAM_TYPER.map((t) => (
            <label key={t} className="small">{TYP_FLERA[t][0].toUpperCase() + TYP_FLERA[t].slice(1)}<br />
              <select aria-label={VALETIKETT[t]} title={t === 'vikarie' ? 'Mallen för pass som en vikarie har, från datumet — tiderna skrivs ut i vikarieplaneringen. Bara vikariemallar går att välja' : `Standardmallen för ${TYP_FLERA[t]} från datumet — bara mallar gjorda för ${TYP_FLERA[t]} går att välja`} value={vald(t)} disabled={avTyp(t).length === 0}
                onChange={(e) => setValMall({ ...valMall, [t]: e.target.value })}>
                {t === 'teori' ? (avTyp(t).length === 0 && <option value="">— inga mallar än —</option>) : <option value="">{t === 'vikarie' ? 'ingen mall' : 'appens standard'}</option>}
                {avTyp(t).map((m) => <option key={m.id} value={m.id}>{m.namn}</option>)}
              </select></label>
          ))}
          <label className="small">Från och med<br /><input aria-label="BAM gäller från" type="date" title="Från vilket datum standardmallarna ska gälla" value={valFran} onChange={(e) => setValFran(e.target.value)} /></label>
          <button title="Låt de valda mallarna gälla för ämnesgruppens lektioner från och med datumet — varje mall bara för sin lektionstyp. Lektioner med egna delar ändras inte. Ångra med ↩ eller Ctrl+Z" className="btn" disabled={vald('teori') === '' || valFran === ''}
            onClick={() => forsok(() => {
              const ny = sattBamVal(lasStruktur(), {
                grupp, fran: valFran, mallId: vald('teori'),
                ...(vald('laboration') !== '' ? { labMallId: vald('laboration') } : {}), ...(vald('diagnos') !== '' ? { diagnosMallId: vald('diagnos') } : {}), ...(vald('prov') !== '' ? { provMallId: vald('prov') } : {}), ...(vald('vikarie') !== '' ? { vikarieMallId: vald('vikarie') } : {}),
              });
              // Lektioner som har varit ändras bara på lärarens uttryckliga val
              if (valFran < idag && !window.confirm(`${dagText(valFran)} ligger före idag.\n\nLektioner som har varit från det datumet visas då med ”${namnPa(vald('teori'))}” i stället för den BAM de hade (lektioner med egna delar ändras inte).\n\nVälj dagens datum eller senare om bara kommande lektioner ska ändras. Fortsätta ändå? Du kan ångra med ↩.`)) return;
              kor(() => ny, `”${namnPa(vald('teori'))}” gäller för ${BAM_GRUPPNAMN[grupp].toLowerCase()} från ${valFran}${BAM_TYPER.some((t) => t !== 'teori' && vald(t) !== '') ? ` (${valdaNamn()})` : ''}. Lektioner med egna delar ändras inte.`);
            })}>✔ Gäller från datumet</button>
        </div>
        <p className="small muted" style={{ marginBottom: 0 }}>Byt mall senare genom att lägga in ett nytt val från ett senare datum — det tidigare valet gäller fram till dess. Lämnas en typ på ”appens standard” räknas den lektionens BAM ur passets längd.</p>
      </section>

      {bok !== undefined && (
        <section className="bam-ruta" aria-label="BAM per kapitel">
          <b>BAM för ett helt kapitel eller vissa delkapitel</b>
          <p className="small muted" style={{ margin: '2px 0 6px' }}>Mallen gäller kapitlets lektioner av mallens typ — i {bok.titel}, i alla klasser — och går före standardmallen. En teorimall här ändrar inte kapitlets diagnos eller prov.</p>
          {omfang.length > 0 && (
            <ul className="bam-lista" aria-label="Mallar per kapitel">
              {omfang.map((o) => {
                const m = mallar.find((x) => x.id === o.mallId);
                const var_ = `Kapitel ${o.kapitel} ${kapNamn(o.kapitel)} · ${o.delkapitel !== undefined ? o.delkapitel.join(', ') : 'hela kapitlet'}`;
                return (
                  <li key={o.id}>
                    <div><b>{var_}</b> — {m?.namn ?? '—'} <span className="muted small">({m !== undefined ? TYP_FLERA[mallensTyp(m)] : '—'})</span></div>
                    <button className="icon-btn" aria-label={`Ta bort valet för ${var_}`} title="Ta bort valet — kapitlets lektioner följer då standardmallen igen. Ångra med ↩ eller Ctrl+Z"
                      onClick={() => {
                        const fore = lasStruktur(); const ny = taBortBamOmfang(fore, o.id);
                        const varit = varitSomAndras(fore, ny, grupp, idag);
                        if (varit > 0 && !window.confirm(`Ta bort valet för ${var_}?\n\n${VARIT_FRAGA(varit)}`)) return;
                        kor(() => ny, `Valet för ${var_} är borttaget — lektionerna följer standardmallen.`);
                      }}>🗑</button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="rad" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'flex-end', marginTop: 6 }}>
            <label className="small">Mall<br />
              <select aria-label="Mall för kapitlet" title="Mallen som kapitlets lektioner av samma typ ska följa" value={valdKapMall} disabled={mallar.length === 0} onChange={(e) => setKapMall(e.target.value)}>
                {mallar.length === 0 && <option value="">— inga mallar än —</option>}
                {mallar.map((m) => <option key={m.id} value={m.id}>{m.namn} ({BAM_TYPNAMN[mallensTyp(m)].toLowerCase()})</option>)}
              </select></label>
            <label className="small">Kapitel<br />
              <select aria-label="Kapitel för mallen" title="Kapitlet mallen ska gälla i" value={valtKap ?? ''} onChange={(e) => { setKapNr(Number(e.target.value)); setKapDelar([]); }}>
                {kapitel.map((k) => <option key={k.nr} value={k.nr}>Kapitel {k.nr} · {k.namn}</option>)}
              </select></label>
            <label className="small" title="Bocka ur för att välja enskilda delkapitel"><input type="checkbox" aria-label="Hela kapitlet" checked={helaKapitlet} onChange={(e) => setHelaKapitlet(e.target.checked)} /> Hela kapitlet</label>
            <button className="btn" disabled={valdKapMall === '' || valtKap === null || (!helaKapitlet && kapDelar.length === 0)}
              title="Låt mallen gälla kapitlets lektioner av mallens typ — hela kapitlet eller de ikryssade delkapitlen. Ångra med ↩ eller Ctrl+Z"
              onClick={() => forsok(() => {
                const m = mallar.find((x) => x.id === valdKapMall)!;
                const fore = lasStruktur();
                const ny = sattBamOmfang(fore, { grupp, bokId: bok.id, kapitel: valtKap!, mallId: valdKapMall, ...(helaKapitlet ? {} : { delkapitel: kapDelar }) });
                // Lektioner som har varit ändras bara på lärarens uttryckliga val
                const varit = varitSomAndras(fore, ny, grupp, idag);
                if (varit > 0 && !window.confirm(`”${m.namn}” i kapitel ${valtKap}:\n\n${VARIT_FRAGA(varit)}`)) return;
                kor(() => ny, `”${m.namn}” gäller ${TYP_FLERA[mallensTyp(m)]} i kapitel ${valtKap}${helaKapitlet ? '' : ` · ${[...kapDelar].sort((a, b) => a.localeCompare(b, 'sv', { numeric: true })).join(', ')}`}. Lektioner med egna delar ändras inte.`);
              })}>✔ Använd i kapitlet</button>
          </div>
          {!helaKapitlet && (
            <div className="bam-delkapitel" role="group" aria-label="Delkapitel för mallen">
              {delkapitel.length === 0 ? <span className="muted small">Kapitlet har inga delkapitel i boken.</span> : delkapitel.map((d) => (
                <label key={d.kod} className="small" title={`Mallen ska gälla ${d.namn}`}>
                  <input type="checkbox" aria-label={`Delkapitel ${d.kod}`} checked={kapDelar.includes(d.kod)} onChange={() => setKapDelar(kapDelar.includes(d.kod) ? kapDelar.filter((k) => k !== d.kod) : [...kapDelar, d.kod])} /> {d.namn}
                </label>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="bam-ruta" aria-label="Lista av BAM-mallar">
        <div className="rad" style={{ gap: 8, flexWrap: 'wrap' }}>
          <b>Mallar för {BAM_GRUPPNAMN[grupp].toLowerCase()}</b><span className="spacer" />
          <button title="Lägg in färdiga mallar för teorilektion, diagnos, prov, laboration och vikarie att börja med — du kan ändra dem efteråt" className="btn sec sm" onClick={() => kor(() => laggInBamForslag(lasStruktur(), grupp), 'Förslag på BAM-mallar inlagda — ändra dem som du vill.')}>➕ Lägg in förslag</button>
          <button title="Skapa en egen BAM-mall från början: namn, lektionstyp, avsnitt och minuter" className="btn sm" onClick={() => { setFel(''); setRedigerar({ namn: '', typ: 'teori', delar: [{ namn: 'Läxförhör', minuter: 10, ikon: '📱' }, { namn: 'Genomgång', minuter: 15, ikon: '🧑‍🏫' }, { namn: 'Arbete', minuter: 25, ikon: '✏️', resten: true }, { namn: 'Exit ticket', minuter: 10, ikon: '🎫' }] }); }}>➕ Ny mall</button>
        </div>
        {mallar.length === 0
          ? <p className="muted small">Inga mallar än. Tryck <b>➕ Lägg in förslag</b> för att börja med några färdiga, eller <b>➕ Ny mall</b> för att bygga en egen.</p>
          : BAM_TYPER.filter((t) => avTyp(t).length > 0).map((t) => (
            <div key={t} className="bam-typ" role="group" aria-label={`Mallar för ${TYP_FLERA[t]}`}>
              <h4 className="bam-typ-rubrik">{BAM_TYPNAMN[t]}</h4>
              <ul className="bam-lista">
                {avTyp(t).map((m: BamMall) => (
                  <li key={m.id}>
                    <div><b>{m.namn}</b>{nuMall(m) && <span className="bam-marke">gäller nu</span>}
                      <div className="small muted">{bamSammanfattning(m.delar)}</div>
                      {passLangder.length > 0 && <div className="small bam-passar" aria-label={`Så ryms ${m.namn} på passen`}>{passLangder.map((p) => `${p} min: ${passarPass(m.delar, p)}`).join(' · ')}</div>}</div>
                    <span className="rad" style={{ gap: 4 }}>
                      <button className="btn sec sm" aria-label={`Ändra mallen ${m.namn}`} title="Ändra mallens namn, lektionstyp, avsnitt och tider" onClick={() => { setFel(''); setRedigerar({ id: m.id, namn: m.namn, typ: mallensTyp(m), delar: m.delar.map((d) => ({ ...d })) }); }}>✏ Ändra</button>
                      <button className="icon-btn" aria-label={`Ta bort mallen ${m.namn}`} title="Ta bort mallen — går inte om den är vald att gälla" onClick={() => forsok(() => { const ny = taBortBamMall(lasStruktur(), m.id); if (window.confirm(`Ta bort mallen ”${m.namn}”?`)) kor(() => ny, `Mallen ”${m.namn}” är borttagen.`); })}>🗑</button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        {fel !== '' && <p className="status warn" role="alert">✗ {fel}</p>}
        {redigerar !== null && (
          <div className="bam-red" aria-label="Redigera BAM-mall">
            <div className="rad" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <label className="small">Mallens namn<br /><input aria-label="Mallens namn" value={redigerar.namn} placeholder={no ? 't.ex. NO – teorilektion' : 't.ex. Matematik – räknelektion'} style={{ minWidth: 280 }} onChange={(e) => setRedigerar({ ...redigerar, namn: e.target.value })} /></label>
              <label className="small">Lektionstyp<br />
                <select aria-label="Mallens lektionstyp" title="Vilken sorts lektion mallen är till för — den används aldrig på en annan typ" value={redigerar.typ} onChange={(e) => setRedigerar({ ...redigerar, typ: e.target.value as BamTyp })}>
                  {BAM_TYPER.map((t) => <option key={t} value={t}>{BAM_TYPNAMN[t]}</option>)}
                </select></label>
            </div>
            <BamDelTabell delar={redigerar.delar} setDelar={(delar) => setRedigerar({ ...redigerar, delar })} />
            <div className="rad bam-avsnitt" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }} role="group" aria-label="Lägg till avsnitt">
              <span className="small">Lägg till avsnitt:</span>
              {bamAvsnitt(grupp).filter((d) => !redigerar.delar.some((x) => x.namn === d.namn)).map((d) => (
                <button key={d.namn} className="btn sec sm" aria-label={`Lägg till avsnittet ${d.namn}`} title={`Lägg till ${d.namn} (${d.resten === true ? 'tar tiden som blir över' : `${d.minuter} min`}) på sin vanliga plats i ordningen — tiden går att ändra`} onClick={() => laggTillAvsnitt(d)}>{d.ikon} {d.namn}</button>
              ))}
              <button className="btn sec sm" title="Lägg till en egen del sist — ge den namn och minuter" onClick={() => setRedigerar({ ...redigerar, delar: [...redigerar.delar, { namn: 'Ny del', minuter: 10, ikon: '▪' }] })}>➕ Ny del</button>
            </div>
            {passLangder.length > 0 && <p className="small bam-passar" aria-label="Så ryms mallen på passen" style={{ margin: 0 }}>På ämnets pass: {passLangder.map((p) => `${p} min: ${passarPass(redigerar.delar, p)}`).join(' · ')}</p>}
            <div className="rad" style={{ gap: 6, flexWrap: 'wrap' }}>
              <span className="spacer" />
              <button className="btn sec sm" title="Stäng utan att spara mallen" onClick={() => { setRedigerar(null); setFel(''); }}>Avbryt</button>
              <button className="btn sm" title="Spara mallen — lektioner som följer den får de nya avsnitten och tiderna" onClick={() => forsok(() => {
                const r = sparaBamMall(lasStruktur(), { ...(redigerar.id !== undefined ? { id: redigerar.id } : {}), namn: redigerar.namn, grupp, typ: redigerar.typ, delar: redigerar.delar });
                kor(() => r.s, `Mallen ”${redigerar.namn.trim()}” är sparad.`);
                setRedigerar(null);
              })}>💾 Spara mallen</button>
            </div>
            {redigerar.id !== undefined && (val.some((v) => BAM_TYPER.some((t) => v[VALFALT[t]] === redigerar.id)) || omfang.some((o) => o.mallId === redigerar.id)) && <p className="small muted" role="note" aria-label="Mallen är vald">Mallen är vald att gälla — ändringen slår igenom på alla lektioner som följer den, också de som har varit (inte på lektioner med egna delar). Ska lektioner som har varit stå kvar som de var: gör en ny mall och låt den gälla från ett datum.</p>}
          </div>
        )}
      </section>
    </div>
  );
}
