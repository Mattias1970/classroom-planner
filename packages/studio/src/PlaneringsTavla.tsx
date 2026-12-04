/**
 * Del 158 · Planeringstavlan — en alternativ planeringsvy. Alla pass från startdatum
 * ligger som lektionskort i en rad med veckorna som bakgrund (vecka, dag, datum, tid).
 * Bokens kapitel ligger bredvid; lektioner dras in (eller väljs och läggs med ⤵),
 * flyttas och tas bort så att de följande flyttas fram. Egna kort — tom lektion, prov,
 * repetition, diagnos, laboration — fylls i direkt i lektionskortet (BAM, genomgång,
 * uppgifter, filmer …). Utkastet namnges, sparas och kan ersätta den riktiga
 * planeringen från startdatum. Bokens lektionskort behålls: filmer, begrepp och
 * lektionsplaner följer sina lektioner.
 */
import { Fragment, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  amnesPlanFor, amnetsUtkast, bamFoljerText, bamGruppFor, mallensTyp, bamMallarFor, bamSammanfattning, genomfordaAndringar, infogaIUtkast, kapitelIPlan, kortDetaljer, laggProvPaDatum, lektionensBam, nyttKortIUtkast, planeringstavla, sattAntalIUtkast, sattKortDetaljer,
  sparaUtkast, standardBamDelar, taBortUrUtkast, taBortUtkast, tabortInlagtUtkast, tillampaUtkast, tillMin, uppdateraKortIUtkast, utkastForKapitel,
  utkastFranPlan, type Bok, type LektionsDetaljer, type PlanFranUtkast, type Struktur, type TavlaKort, type UtkastKo, type UtkastKort,
} from '@planner/kernel';
import { BamRedigering } from './BamRedigering.js';
import { AntalLektionerKnapp } from './AntalLektioner.js';
import { skriverIFalt } from './urklipp.js';
import { lasInstallning, lasStruktur, sparaInstallning } from './store.js';

type Val = { nyckel: string; rubrik: string } | { nytt: UtkastKort['typ']; rubrik: string };

const NYA_KORT: Array<{ typ: UtkastKort['typ']; rubrik: string; ikon: string }> = [
  { typ: 'lektion', rubrik: 'Ny lektion', ikon: '📄' },
  { typ: 'prov', rubrik: 'Prov', ikon: '📝' },
  { typ: 'ovning', rubrik: 'Repetition', ikon: '🔁' },
  { typ: 'diagnos', rubrik: 'Diagnos', ikon: '🩺' },
  { typ: 'lab', rubrik: 'Laboration', ikon: '🧪' },
];
const TYP_NAMN: Record<UtkastKort['typ'], string> = { lektion: 'Lektion', prov: 'Prov', ovning: 'Repetition/övning', diagnos: 'Diagnos', annat: 'Annat', lab: 'Laboration' };
const DAG = ['', 'mån', 'tis', 'ons', 'tor', 'fre'];
const kortDatum = (d: string) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`;
const veckodag = (d: string) => { const x = new Date(`${d}T00:00:00Z`).getUTCDay(); return DAG[x === 0 ? 7 : x] ?? ''; };

export function PlaneringsTavla({ s, amneId, bok, kor, idag }: {
  s: Struktur; amneId: string; bok: Bok; idag: string;
  kor: (fn: () => Struktur, m: string) => void;
}) {
  const amne = s.amnen.find((a) => a.id === amneId)!;
  const inlagt = amne.planFranUtkast;
  const [fel, setFel] = useState('');
  const [info, setInfo] = useState('');
  const [utkast, setUtkastRa] = useState<PlanFranUtkast | null>(() => {
    try { return utkastFranPlan(s, amneId, inlagt !== undefined && inlagt.fran > idag ? inlagt.fran : idag, idag, ''); } catch { return null; }
  });
  const [sparatId, setSparatId] = useState<string | undefined>(undefined);
  const [valt, setValt] = useState<Val | null>(null);
  const [oppetKort, setOppetKort] = useState<string | null>(null);
  const [heltAr, setHeltAr] = useState(false);
  // Del 265 · kapitlet som är öppnat (från dess första lektion), och hur tavlan ligger på skärmen
  const [kapitelNr, setKapitelNr] = useState<number | null>(null);
  const [rader, setRaderRaw] = useState<'flera' | 'en'>(() => lasInstallning<'flera' | 'en'>('cp.tavla.rader', 'flera'));
  const setRader = (r: 'flera' | 'en') => { setRaderRaw(r); sparaInstallning('cp.tavla.rader', r); };
  const [visaPalett, setVisaPalettRaw] = useState<boolean>(() => lasInstallning<boolean>('cp.tavla.palett', true));
  const setVisaPalett = (v: boolean) => { setVisaPalettRaw(v); sparaInstallning('cp.tavla.palett', v); };
  const kapitel = useMemo(() => { try { return kapitelIPlan(s, amneId, idag); } catch { return []; } }, [s, amneId, idag]);

  // Börjar tavlan före idag (ett kapitel som redan har börjat) läggs passen ut från startdatumet — också de som
  // har varit — precis som när en genomförd lektion flyttas. Inget skrivs in i planeringen förrän läraren bekräftar.
  const dagFor = (fran: string) => (fran < idag ? undefined : idag);
  // Del 268 · Ångra i utkastet (↩ på tavlan och Ctrl+Z medan utkastet har osparade steg)
  const angraUtkast = useRef<PlanFranUtkast[]>([]);
  /** Ett annat utkast öppnas (kapitel, sparad planering, börja om): då börjar ångra-kedjan om. */
  const setUtkast = (u: PlanFranUtkast | null) => { angraUtkast.current = []; setUtkastRa(u); };
  const angraRef = useRef<() => boolean>(() => false);
  const [, setAngraNr] = useState(0);
  useEffect(() => {
    const lyssna = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'z' || skriverIFalt(e)) return;
      // Har utkastet steg att ångra tar tavlan Ctrl+Z; annars går det vidare till appens vanliga ångra
      if (angraRef.current()) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    document.addEventListener('keydown', lyssna, true);
    return () => document.removeEventListener('keydown', lyssna, true);
  }, []);
  const tavla = useMemo(() => {
    if (utkast === null) return null;
    try { return planeringstavla(s, amneId, utkast, dagFor(utkast.fran)); } catch (e) { return (e as Error).message; }
  }, [s, amneId, utkast, idag]); // eslint-disable-line react-hooks/exhaustive-deps
  const andringar = useMemo(() => {
    if (utkast === null || utkast.fran >= idag) return [];
    try { return genomfordaAndringar(s, amneId, utkast, idag); } catch { return []; }
  }, [s, amneId, utkast, idag]);

  if (utkast === null) return <p className="muted">Planeringstavlan behöver ett skolår och en bok för ämnet.</p>;
  if (typeof tavla === 'string' || tavla === null) return <p className="status warn">✗ {tavla}</p>;

  const andra = (fn: () => PlanFranUtkast, m = '') => {
    try { const ny = fn(); if (ny !== utkast && utanNamn(ny) !== utanNamn(utkast)) angraUtkast.current = [...angraUtkast.current.slice(-29), utkast]; setUtkastRa(ny); setFel(''); setInfo(m); } catch (e) { setFel((e as Error).message); setInfo(''); }
  };
  /** Namnet skrivs bokstav för bokstav — det ska inte bli ett ångra-steg per tecken. */
  const utanNamn = (u: PlanFranUtkast) => JSON.stringify({ ...u, namn: '' });
  /** Del 268 · Ångra i utkastet: tavlans ändringar ligger i utkastet, inte i planeringen, och har därför en egen ångra-kedja. */
  const angraIUtkast = (): boolean => {
    const fore = angraUtkast.current.pop();
    if (fore === undefined) return false;
    setUtkastRa(fore); setFel(''); setInfo('↩ Ångrat i utkastet.'); setAngraNr((n) => n + 1);
    return true;
  };
  angraRef.current = angraIUtkast;
  // Del 268: antal kort per avsnitt i utkastet, för knappen ✏ som ändrar antal lektioner
  const avsnittsAntal = new Map<string, { antal: number; genomforda: number }>();
  // Avsnittets lektioner före utkastets startdatum räknas med — de står kvar som de är
  for (const r of amnesPlanFor(s, amneId, idag, false)?.a ?? []) {
    if (r.datum === null || r.datum >= utkast.fran || r.nyckel === undefined || r.nyckel.startsWith('lab:') || r.nyckel.startsWith('pass:')) continue;
    const n = `${r.kapitel}|${r.lektion.avsnitt}`;
    const a = avsnittsAntal.get(n) ?? { antal: 0, genomforda: 0 };
    a.antal += 1; if (r.datum < idag) a.genomforda += 1;
    avsnittsAntal.set(n, a);
  }
  for (const k of tavla.kolumner) {
    if (k.tom || k.nyckel === null || k.ko !== 'teori' || k.kapitel === null) continue;
    const n = `${k.kapitel}|${k.rubrik}`;
    const a = avsnittsAntal.get(n) ?? { antal: 0, genomforda: 0 };
    a.antal += 1; if (k.datum !== null && k.datum < idag) a.genomforda += 1;
    avsnittsAntal.set(n, a);
  }
  const fran = utkast.fran;
  const dag = dagFor(fran);
  const sparade = amnetsUtkast(s, amneId);
  const oppnaKapitel = (nr: number | null) => {
    setKapitelNr(nr);
    if (nr === null) return;
    const k = kapitel.find((x) => x.nr === nr);
    andra(() => ({ ...utkastForKapitel(s, amneId, nr, idag), ...(utkast.provDatum !== undefined && k !== undefined && utkast.provDatum >= k.forsta ? { provDatum: utkast.provDatum } : {}) }),
      k === undefined ? '' : `Kapitel ${k.nr} · ${k.namn} öppnat från första lektionen ${kortDatum(k.forsta)}${k.varit > 0 ? ` — ${k.varit} av ${k.lektioner} lektioner har varit` : ''}.`);
    setSparatId(undefined); setOppetKort(null); setHeltAr(false);
  };

  // ── Lägg ett valt/draget kort på en plats ──
  const lagg = (v: Val, ko: UtkastKo, index: number) => andra(() => {
    if ('nyckel' in v) {
      if (ko === 'labbar' && !v.nyckel.startsWith('lab:') && utkast.egna.find((k) => `u:${k.id}` === v.nyckel)?.typ !== 'lab') throw new Error('Halvklasspassen tar bara laborationer.');
      return infogaIUtkast(utkast, ko, v.nyckel, index);
    }
    const r = nyttKortIUtkast(utkast, { typ: v.nytt, rubrik: v.rubrik }, ko, index);
    setOppetKort(r.nyckel);
    return r.utkast;
  }, `${v.rubrik} inlagd.`);
  const slapp = (k: TavlaKort) => (e: DragEvent) => {
    e.preventDefault();
    if (k.ko === null || k.koIndex === null) return;
    const data = e.dataTransfer?.getData('text/plain') ?? '';
    try { lagg(JSON.parse(data) as Val, k.ko, k.koIndex); } catch { /* inget giltigt kort */ }
    setValt(null);
  };
  const dra = (v: Val) => (e: DragEvent) => { e.dataTransfer?.setData('text/plain', JSON.stringify(v)); setValt(v); };
  const flytta = (k: TavlaKort, steg: -1 | 1) => andra(() => (k.ko === null || k.nyckel === null || k.koIndex === null ? utkast : infogaIUtkast(utkast, k.ko, k.nyckel, k.koIndex + steg + (steg === 1 ? 1 : 0))));

  // ── Synliga pass: fram till sista kortet/provet + några tomma ──
  const sistaFyllda = Math.max(-1, ...tavla.kolumner.map((k, i) => (!k.tom ? i : -1)));
  const provIdx = tavla.prov?.malDatum != null ? tavla.kolumner.findIndex((k) => k.datum === tavla.prov!.malDatum) : -1;
  const synliga = heltAr ? tavla.kolumner : tavla.kolumner.slice(0, Math.max(sistaFyllda, provIdx) + 5);
  const veckor: Array<{ vecka: number; kort: TavlaKort[] }> = [];
  for (const k of synliga) {
    const sista = veckor[veckor.length - 1];
    if (sista !== undefined && sista.vecka === k.vecka) sista.kort.push(k); else veckor.push({ vecka: k.vecka!, kort: [k] });
  }
  const kapFarg = (nr: number | null) => bok.kapitel.find((x) => x.nr === nr)?.farg ?? '#5c6b7a';
  const forstaKommande = fran < idag ? (tavla.kolumner.find((k) => k.datum !== null && k.datum >= idag) ?? null) : null;
  const alla = [...tavla.kolumner, ...tavla.rymsEj];
  const oppet = oppetKort === null ? null : alla.find((k) => k.radNyckel === oppetKort || k.nyckel === oppetKort) ?? null;

  const kortVy = (k: TavlaKort) => {
    const arProv = tavla.prov?.malDatum === k.datum && k.ko === 'teori' && tavla.kolumner.find((x) => x.ko === 'teori' && x.datum === k.datum) === k;
    const flyttbar = k.ko !== null && k.nyckel !== null;
    const varit = k.datum !== null && k.datum < idag;
    const nasta = k === forstaKommande;
    return (
      <div className={`pt-kort ${k.tom ? 'tom' : ''} ${k.passTyp === 'lab' ? 'lab' : ''} ${k.lektionsTyp === 'exam' ? 'prov' : ''} ${arProv ? 'provdag' : ''} ${varit ? 'varit' : ''} ${nasta ? 'nasta' : ''}`}
        data-varit={varit ? 'ja' : undefined}
        style={k.tom ? undefined : { borderTopColor: kapFarg(k.kapitel) }}
        draggable={flyttbar} onDragStart={flyttbar ? dra({ nyckel: k.nyckel!, rubrik: k.rubrik }) : undefined}
        onDragOver={(e) => { if (k.ko !== null) e.preventDefault(); }} onDrop={slapp(k)}
        aria-label={`Pass ${k.datum ?? 'utan datum'} ${k.start ?? ''}`}>
        <div className="pt-tid">
          {k.datum !== null ? <><b>{veckodag(k.datum)} {kortDatum(k.datum)}</b> · {k.start}–{k.slut}</> : <b>ryms inte</b>}
          {k.b !== null && <div className="muted">B: {veckodag(k.b.datum)} {kortDatum(k.b.datum)} {k.b.start}</div>}
        </div>
        {varit && <span className="pt-tag varit">✓ har varit</span>}
        {nasta && <span className="pt-tag nasta">▶ nästa lektion</span>}
        {k.passTyp === 'lab' && <span className="pt-tag">halvklass</span>}
        {k.kod !== null && <span className="pt-kod" style={{ background: kapFarg(k.kapitel) }}>{k.kod}</span>}
        <div className="pt-rubrik">{k.egen !== null && k.egen.typ !== 'lab' ? (k.egen.kopia !== undefined ? '⧉ ' : '✎ ') : ''}{k.rubrik}{k.egen?.kopia !== undefined ? ` · del ${k.egen.kopia.del}` : ''}</div>
        {arProv && <div className="pt-provflagga">📅 provdatum</div>}
        <div className="pt-knappar">
          {valt !== null && k.ko !== null && <button className="btn sm" aria-label={`Lägg ${valt.rubrik} här`} onClick={() => { lagg(valt, k.ko!, k.koIndex!); setValt(null); }}>⤵ Hit</button>}
          {k.passTyp === 'pass' && <small className="muted">🔒 eget passval</small>}
          {flyttbar && <>
            <button className="icon-btn" aria-label={`Flytta ${k.rubrik} bakåt`} title="Flytta lektionen ett pass tidigare — den byter plats med lektionen före" disabled={k.koIndex === 0} onClick={() => flytta(k, -1)}>◀</button>
            <button className="icon-btn" aria-label={`Flytta ${k.rubrik} framåt`} title="Flytta lektionen ett pass senare — den byter plats med lektionen efter" onClick={() => flytta(k, 1)}>▶</button>
            {k.ko === 'teori' && k.kapitel !== null && k.lektionsTyp !== 'exam' && k.lektionsTyp !== 'test' && (() => {
              const a = avsnittsAntal.get(`${k.kapitel}|${k.rubrik}`);
              return a === undefined ? null : <AntalLektionerKnapp avsnitt={k.rubrik} antal={a.antal} genomforda={a.genomforda} text={`${a.antal}✏`}
                onValj={(n) => andra(() => sattAntalIUtkast(s, amneId, utkast, k.nyckel!, n, dag), `${k.rubrik}: ${a.antal} → ${n} ${n === 1 ? 'lektion' : 'lektioner'} i utkastet. Ångra med ↩ eller Ctrl+Z.`)} />;
            })()}
            <button className="icon-btn" aria-label={`Lektionskort ${k.rubrik}`} title="Öppna lektionskortet: genomgång, filmer, begrepp och BAM för den här lektionen" onClick={() => setOppetKort(k.radNyckel)}>✏️</button>
            <button className="icon-btn" aria-label={`Ta bort ${k.rubrik}`} title="Ta bort lektionen — de följande flyttas fram ett pass"
              onClick={() => { andra(() => taBortUrUtkast(utkast, k.nyckel!), `${k.rubrik} borttagen — följande lektioner flyttade fram.`); if (oppetKort === k.radNyckel) setOppetKort(null); }}>🗑</button>
          </>}
        </div>
      </div>
    );
  };

  return (
    <div className="pt">
      <div className="pt-kapitelval rad" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label><b>📖 Öppna kapitel</b> — från kapitlets första lektion och framåt<br />
          <select aria-label="Öppna kapitel" title="Öppna ett kapitel på tavlan från dess första lektion — också när kapitlet redan har börjat" value={kapitelNr ?? ''} onChange={(e) => oppnaKapitel(e.target.value === '' ? null : Number(e.target.value))}>
            <option value="">— välj kapitel —</option>
            {kapitel.map((k) => <option key={k.nr} value={k.nr}>Kapitel {k.nr} · {k.namn} — från {veckodag(k.forsta)} {kortDatum(k.forsta)} · {k.lektioner} lektioner{k.varit > 0 ? ` (${k.varit} har varit)` : ''}</option>)}
          </select></label>
        <span className="spacer" />
        <div className="pt-vyval" role="group" aria-label="Tavlans utseende">
          <button className={`btn sm ${rader === 'flera' ? '' : 'sec'}`} aria-pressed={rader === 'flera'} title="Veckorna bryts på flera rader — så många veckor som får plats syns" onClick={() => setRader('flera')}>▦ Flera veckor</button>
          <button className={`btn sm ${rader === 'en' ? '' : 'sec'}`} aria-pressed={rader === 'en'} title="Alla veckor på en rad — rulla i sidled" onClick={() => setRader('en')}>↔ En rad</button>
          <button className="btn sec sm" aria-pressed={!visaPalett} title="Visa eller dölj listan med kapitel och nya kort — utan den får fler veckor plats" onClick={() => setVisaPalett(!visaPalett)}>{visaPalett ? '◀ Dölj kapitellistan' : '▶ Visa kapitellistan'}</button>
        </div>
      </div>
      <div className="pt-huvud rad" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label>Namn<br /><input aria-label="Planeringens namn" value={utkast.namn} placeholder="t.ex. Kapitel 2 med lab" onChange={(e) => andra(() => ({ ...utkast, namn: e.target.value }))} /></label>
        <label>Startdatum<br /><input aria-label="Startdatum" type="date" value={fran} onChange={(e) => { if (e.target.value !== '') andra(() => ({ ...utkast, fran: e.target.value })); }} /></label>
        <label>Provdatum<br /><input aria-label="Provdatum" type="date" value={utkast.provDatum ?? ''} onChange={(e) => andra(() => { const { provDatum: _p, ...rest } = utkast; void _p; return e.target.value === '' ? rest : { ...rest, provDatum: e.target.value }; })} /></label>
        <button title="Flytta provet till passet på provdatumet — lektionerna före och efter fyller ut" className="btn sec" disabled={utkast.provDatum === undefined} onClick={() => andra(() => {
          const r = laggProvPaDatum(s, amneId, utkast, dag);
          setInfo(`Provet ligger ${r.utkast.provDatum}.${r.repetition > 0 ? ` ${r.repetition} repetitionspass lades till före provet.` : ''}${r.efterProv > 0 ? ` ${r.efterProv} lektioner ligger efter provet.` : ''}`);
          return r.utkast;
        })}>📌 Lägg provet på provdatum</button>
        <button className="btn sec" title="Börja om från ämnets nuvarande planering från startdatum" onClick={() => andra(() => ({ ...utkastFranPlan(s, amneId, fran, dag, utkast.namn), ...(utkast.provDatum !== undefined ? { provDatum: utkast.provDatum } : {}) }), 'Utkastet följer nuvarande planering från startdatum.')}>↺ Från nuvarande planering</button>
        <button title="Töm tavlan på alla kort och börja från en tom tavla — utkastet ändras, inte planeringen. Ångra med ↩ Ångra i utkastet eller Ctrl+Z" className="btn sec" onClick={() => andra(() => ({ ...utkast, teori: [], labbar: [], egna: [] }), 'Tom tavla — dra in lektioner från kapitlen.')}>⌫ Töm</button>
      </div>
      <div className="rad" style={{ gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
        <button className="btn sec" aria-label="Ångra i utkastet" disabled={angraUtkast.current.length === 0}
          title={angraUtkast.current.length === 0 ? 'Inget att ångra i utkastet än' : `Ångra den senaste ändringen i utkastet (${angraUtkast.current.length} steg finns). Kortkommando: Ctrl+Z`}
          onClick={() => angraIUtkast()}>↩ Ångra i utkastet</button>
        <button className="btn" title="Spara utkastet under sitt namn så att du kan öppna det igen — planeringen ändras inte förrän du trycker ✅ Ersätt nuvarande planering" onClick={() => {
          try {
            const r = sparaUtkast(lasStruktur(), amneId, utkast, sparatId, idag);
            setSparatId(r.id); setFel('');
            kor(() => r.s, `Planeringen ”${utkast.namn.trim()}” är sparad.`);
          } catch (e) { setFel((e as Error).message); }
        }}>💾 Spara utkast</button>
        {sparade.length > 0 && (
          <select aria-label="Sparade planeringar" value={sparatId ?? ''} onChange={(e) => {
            const p = sparade.find((x) => x.id === e.target.value);
            if (p === undefined) { setSparatId(undefined); return; }
            const { id: _i, amneId: _a, skapad: _s, ...u } = p; void _i; void _a; void _s;
            setSparatId(p.id); setUtkast(u); setInfo(`Öppnade ”${p.namn}”.`); setFel('');
          }}>
            <option value="">— sparade planeringar ({sparade.length}) —</option>
            {sparade.map((p) => <option key={p.id} value={p.id}>{p.namn} · från {p.fran}{p.provDatum !== undefined ? ` · prov ${p.provDatum}` : ''}</option>)}
          </select>
        )}
        {sparatId !== undefined && <button className="btn sec sm" onClick={() => { if (window.confirm(`Ta bort den sparade planeringen ”${utkast.namn}”?`)) { kor(() => taBortUtkast(lasStruktur(), sparatId), 'Sparad planering borttagen.'); setSparatId(undefined); } }}>🗑 Ta bort sparad</button>}
        <span className="spacer" />
        <button className="btn" disabled={utkast.namn.trim() === ''} title={utkast.namn.trim() === '' ? 'Ge planeringen ett namn först' : fran < idag ? 'Startdatum ligger före idag — appen frågar innan lektioner som har varit ändras' : ''}
          onClick={() => {
            // Del 265 · börjar utkastet före idag: det som har varit ändras bara på lärarens uttryckliga val
            const varit = fran < idag
              ? (andringar.length === 0
                ? `\n\nUtkastet börjar före idag, men lektionerna som har varit (före ${idag}) står kvar som de är.`
                : `\n\n⚠ ${andringar.length} ${andringar.length === 1 ? 'lektion som har varit får' : 'lektioner som har varit får'} annat innehåll:\n${andringar.slice(0, 8).map((x) => `• ${veckodag(x.datum)} ${kortDatum(x.datum)}: ${x.fore ?? 'tomt pass'} → ${x.efter ?? 'tomt pass'}`).join('\n')}${andringar.length > 8 ? `\n… och ${andringar.length - 8} till` : ''}\n\nDet skriver om genomförd planering — gör det bara när planeringen ska visa vad som faktiskt hände. Du kan ångra med ↩.`)
              : `\n\nLektioner före ${fran} ändras inte.`;
            if (!window.confirm(`Ersätta ${amne.namn}s planering från ${fran} med ”${utkast.namn.trim()}”?${varit}\n\nLektionskorten (filmer, begrepp, BAM …) följer sina lektioner.`)) return;
            kor(() => tillampaUtkast(lasStruktur(), amneId, utkast, idag, fran < idag), `”${utkast.namn.trim()}” gäller nu från ${fran}.`);
            setInfo(`”${utkast.namn.trim()}” är inlagd i planeringen.`);
          }}>✅ Ersätt nuvarande planering från {fran}</button>
      </div>
      {inlagt !== undefined && (
        <p className="note">Inlagd planering: <b>{inlagt.namn}</b> från {inlagt.fran}{inlagt.provDatum !== undefined ? `, prov ${inlagt.provDatum}` : ''}. Ändringar i kursordningen påverkar inte lektionerna efter {inlagt.fran}.
          {inlagt.fran >= idag && <button className="linkbtn warn" style={{ marginLeft: 8 }} onClick={() => { if (window.confirm('Ta bort den inlagda planeringen? Ämnet följer boken igen.')) kor(() => tabortInlagtUtkast(lasStruktur(), amneId, idag), 'Planeringen följer boken igen.'); }}>↺ Följ boken igen</button>}
        </p>
      )}
      {fel !== '' && <p className="status warn" role="alert">✗ {fel}</p>}
      {info !== '' && <p className="status">✓ {info}</p>}
      {fran < idag && (
        <p className="note" role="note" aria-label="Tavlan börjar före idag">
          📖 Tavlan börjar {veckodag(fran)} {kortDatum(fran)}, före idag. Lektioner som har varit är gråade. Ändra dem så att tavlan visar vad som faktiskt hände — då hamnar de kommande lektionerna rätt.{' '}
          {andringar.length === 0
            ? <b>Just nu ändras inget som har varit.</b>
            : <b>{andringar.length} {andringar.length === 1 ? 'lektion som har varit får' : 'lektioner som har varit får'} annat innehåll när utkastet läggs in — appen frågar först.</b>}
        </p>
      )}
      {tavla.varningar.map((v) => <p key={v} className="status warn">⚠ {v}</p>)}

      <div className={`pt-yta ${rader === 'flera' ? 'flera' : 'en'}`}>
        {visaPalett && <aside className="pt-palett" aria-label="Kapitel och kort">
          <h4>Nya kort</h4>
          <div className="pt-nya">
            {NYA_KORT.map((n) => {
              const v: Val = { nytt: n.typ, rubrik: n.rubrik };
              const ar = valt !== null && 'nytt' in valt && valt.nytt === n.typ;
              return <button key={n.typ} title={`Nytt kort: ${n.rubrik}. Klicka här och tryck sedan ⤵ Hit på passet där kortet ska ligga, eller dra kortet dit`} className={`pt-chip ${ar ? 'valt' : ''}`} draggable onDragStart={dra(v)} onClick={() => setValt(ar ? null : v)}>{n.ikon} {n.rubrik}</button>;
            })}
          </div>
          {tavla.halvklass && tavla.labbar.length > 0 && <>
            <h4>🧪 Laborationer</h4>
            {tavla.labbar.map((l) => {
              const v: Val = { nyckel: l.nyckel, rubrik: l.rubrik };
              const ar = valt !== null && 'nyckel' in valt && valt.nyckel === l.nyckel;
              return <button key={l.nyckel} title="Klicka här och tryck sedan ⤵ Hit på passet där laborationen ska ligga, eller dra den dit" className={`pt-chip ${l.anvand ? 'anvand' : ''} ${ar ? 'valt' : ''}`} draggable onDragStart={dra(v)} onClick={() => setValt(ar ? null : v)}>{l.rubrik}{l.delkapitel !== null ? ` (${l.delkapitel})` : ''}</button>;
            })}
          </>}
          {tavla.palett.map((kap) => (
            <details key={kap.nr} open={kapitelNr === null || kap.nr === kapitelNr}>
              <summary title="Visa eller dölj kapitlets lektioner — klicka på en lektion och tryck sedan ⤵ Hit på ett pass" style={{ borderLeft: `4px solid ${kap.farg}` }}>Kapitel {kap.nr} · {kap.namn}</summary>
              {kap.grupper.map((g) => (
                <div key={g.nyckel} className="pt-grupp">
                  <div className="pt-grupptitel">{g.titel}</div>
                  {g.lektioner.map((l) => {
                    const v: Val = { nyckel: l.nyckel, rubrik: l.rubrik };
                    const ar = valt !== null && 'nyckel' in valt && valt.nyckel === l.nyckel;
                    return l.anvand === 'fore'
                      ? <span key={l.nyckel} className="pt-chip fore" title="Ligger före startdatum — ändras inte">✓ {l.rubrik}</span>
                      : <button key={l.nyckel} className={`pt-chip ${l.anvand === 'utkast' ? 'anvand' : ''} ${ar ? 'valt' : ''}`} draggable onDragStart={dra(v)}
                          title={l.anvand === 'utkast' ? 'Lektionen finns redan på tavlan — klicka här och tryck ⤵ Hit på ett annat pass för att flytta den dit' : 'Klicka här och tryck sedan ⤵ Hit på passet där lektionen ska ligga, eller dra den dit'}
                          onClick={() => setValt(ar ? null : v)}>{l.rubrik}</button>;
                  })}
                </div>
              ))}
            </details>
          ))}
        </aside>}

        <div className="pt-spar">
          {valt !== null && <p className="note">Valt: <b>{valt.rubrik}</b> — dra kortet till ett pass eller tryck <b>⤵ Hit</b> på passet. <button className="linkbtn" onClick={() => setValt(null)}>avbryt</button></p>}
          <div className={`pt-rad ${rader === 'flera' ? 'flera' : ''}`} role="list" aria-label="Lektionskort i ordning">
            {veckor.map((v, i) => (
              <div key={`${v.vecka}-${i}`} className={`pt-vecka ${i % 2 === 1 ? 'udda' : ''}`} role="listitem">
                <div className="pt-veckanr">v. {v.vecka}</div>
                <div className="pt-veckakort">{v.kort.map((k) => <Fragment key={`${k.datum}|${k.start}`}>{kortVy(k)}</Fragment>)}</div>
              </div>
            ))}
            {tavla.rymsEj.length > 0 && (
              <div className="pt-vecka rymsej" role="listitem">
                <div className="pt-veckanr">ryms inte</div>
                <div className="pt-veckakort">{tavla.rymsEj.map((k) => <Fragment key={k.radNyckel ?? ''}>{kortVy(k)}</Fragment>)}</div>
              </div>
            )}
          </div>
          {!heltAr && synliga.length < tavla.kolumner.length && <button className="linkbtn" title="Visa alla pass fram till läsårets slut i stället för bara de närmaste veckorna" onClick={() => setHeltAr(true)}>Visa hela läsåret ({tavla.kolumner.length} pass)</button>}
          {heltAr && <button className="linkbtn" onClick={() => setHeltAr(false)}>Visa bara utkastets pass</button>}
        </div>
      </div>

      {oppet !== null && oppet.radNyckel !== null && (
        <KortRedigering key={oppet.radNyckel} kort={oppet} bok={bok}
          detaljer={kortDetaljer(s, amneId, utkast, oppet.radNyckel, dag)} s={s} amnesNamn={amne.namn}
          onKort={(patch) => andra(() => uppdateraKortIUtkast(utkast, oppet.egen!.id, patch))}
          onSpara={(d) => andra(() => sattKortDetaljer(utkast, oppet.radNyckel!, d), `Lektionskortet ${oppet.rubrik} är ändrat i utkastet — det sparas i planeringen när utkastet läggs in.`)}
          onStang={() => setOppetKort(null)} />
      )}
    </div>
  );
}

/** Lektionskortet i utkastet: BAM och lektionens alla delar. */
function KortRedigering({ kort, bok, detaljer, onKort, onSpara, onStang, s, amnesNamn }: {
  kort: TavlaKort; bok: Bok; detaljer: LektionsDetaljer; s: Struktur; amnesNamn: string;
  onKort: (patch: Partial<Omit<UtkastKort, 'id'>>) => void; onSpara: (d: LektionsDetaljer) => void; onStang: () => void;
}) {
  const [d, setD] = useState<LektionsDetaljer>(detaljer);
  const [filmer, setFilmer] = useState((detaljer.filmer ?? []).join('\n'));
  const egen = kort.egen;
  const N = bok.nivaer;
  const falt = (namn: keyof LektionsDetaljer, etikett: string, rader = 1, tips = '') => (
    <label className="pt-falt">{etikett}
      {rader > 1
        ? <textarea aria-label={etikett} rows={rader} value={(d[namn] as string | undefined) ?? ''} placeholder={tips} onChange={(e) => setD({ ...d, [namn]: e.target.value })} />
        : <input aria-label={etikett} value={(d[namn] as string | undefined) ?? ''} placeholder={tips} onChange={(e) => setD({ ...d, [namn]: e.target.value })} />}
    </label>
  );
  // Del 265 · BAM-mallen som gäller för lektionens datum är utgångspunkten; ämnesgruppens mallar kan laddas på kortet
  const typ = kort.passTyp === 'lab' ? 'laboration' : (kort.lektionsTyp ?? 'regular');
  const lb = lektionensBam(s, amnesNamn, kort.datum, typ, d.bam, kort.kapitel === null ? undefined : { bokId: bok.id, kapitel: kort.kapitel, avsnitt: kort.rubrik });
  const standard = lb.mall !== null ? lb.mall.delar.map((x) => ({ ...x }))
    : kort.start !== null && kort.slut !== null ? standardBamDelar({ typ: kort.lektionsTyp ?? 'regular' }, kort.start, kort.slut) : [];
  const bamGrupp = bamGruppFor(amnesNamn);
  const passMinuter = kort.start !== null && kort.slut !== null ? Math.max(0, tillMin(kort.slut) - tillMin(kort.start)) : undefined;
  return (
    <div className="card pt-redigering" aria-label="Lektionskort i utkastet">
      <div className="rad" style={{ gap: 8 }}>
        <h3 style={{ margin: 0 }}>✏️ {kort.rubrik}</h3>
        <span className="muted small">{kort.datum !== null ? `${veckodag(kort.datum)} ${kortDatum(kort.datum)} · ${kort.start}–${kort.slut}` : 'ryms inte'}</span>
        <span className="spacer" />
        <button className="btn sec sm" onClick={onStang}>Stäng</button>
      </div>
      {egen !== null ? (
        <div className="rad" style={{ gap: 8, flexWrap: 'wrap' }}>
          <label className="pt-falt">Rubrik<input aria-label="Kortets rubrik" defaultValue={egen.rubrik} onBlur={(e) => { if (e.target.value.trim() !== egen.rubrik) onKort({ rubrik: e.target.value }); }} /></label>
          <label className="pt-falt">Typ
            <select aria-label="Kortets typ" value={egen.typ} disabled={kort.passTyp === 'lab'} onChange={(e) => onKort({ typ: e.target.value as UtkastKort['typ'] })}>
              {(Object.keys(TYP_NAMN) as UtkastKort['typ'][]).map((t) => <option key={t} value={t}>{TYP_NAMN[t]}</option>)}
            </select>
          </label>
        </div>
      ) : <p className="muted small">Bokens lektionskort — bokens uppgifter, begrepp och filmer finns kvar. Det du fyller i här ersätter bara de fälten.</p>}
      <BamRedigering bam={d.bam} standard={standard} passMinuter={passMinuter} mallar={bamGrupp !== null ? bamMallarFor(s, bamGrupp).filter((m) => mallensTyp(m) === lb.typ) : undefined}
        foljer={bamFoljerText(lb)} onSpara={(bam) => { const { bam: _b, ...rest } = d; void _b; const ny = bam === undefined ? rest : { ...rest, bam }; setD(ny); onSpara({ ...ny, filmer: filmer.split('\n').map((x) => x.trim()).filter((x) => x !== '') }); }} />
      {d.bam !== undefined && <p className="small">BAM: {bamSammanfattning(d.bam)}</p>}
      <div className="pt-faltgrid">
        {falt('vadGora', 'Vad ska vi göra')}
        {falt('laraOss', 'Vad ska vi lära oss')}
        {falt('genomgang', 'Genomgång', 3)}
        {falt('exempelRakna', 'Exempel vi räknar tillsammans', 2)}
        {falt('uppgNiva1', `Uppgifter ${N.niva1}`)}
        {falt('uppgNiva2', `Uppgifter ${N.niva2}`)}
        {falt('uppgNiva3', `Uppgifter ${N.niva3}`)}
        {falt('laxa', 'Läxa')}
        {falt('begreppText', 'Begrepp (kommaseparerade)')}
        {falt('magma', 'Magma-aktivitet (länk)')}
        {kort.passTyp === 'lab' || egen?.typ === 'lab' ? <>{falt('labLank', 'Länk till laborationen')}{falt('labFraga', 'Frågeställning')}</> : null}
        <label className="pt-falt">Filmer (en per rad: Titel|https://…)
          <textarea aria-label="Filmer" rows={2} value={filmer} onChange={(e) => setFilmer(e.target.value)} />
        </label>
        {falt('anteckning', 'Anteckning', 2)}
      </div>
      <div className="rad" style={{ gap: 8 }}>
        <span className="spacer" />
        <button className="btn" onClick={() => onSpara({ ...d, filmer: filmer.split('\n').map((x) => x.trim()).filter((x) => x !== '') })}>💾 Spara lektionskortet</button>
      </div>
    </div>
  );
}
