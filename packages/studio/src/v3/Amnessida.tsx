/**
 * v3 · Ämnessida (Matematik, Kemi, Biologi, Fysik, Teknik …)
 *
 * Överst kapitlets KPI-kort och vägen till provet (Del 144): kapitlets alla
 * avsnitt som boxar i planeringsordning — delkapitel, Blandade uppgifter,
 * Träna/Utveckla, Förmågorna i fokus, Sammanfattning (Matematik Y), PERSPEKTIV
 * och FINALEN (Spektrum), laborationer, diagnoser — fram till provet. Varje box
 * är gjord, pågår eller kommer; ett klick öppnar en infopanel med sidor,
 * uppgifter per nivå, mål, begrepp, genomgång och exempel, samt hopp till
 * lektionens detaljplanering. Under det ligger v2:s Planering för ämnet.
 *
 * Del 259 · Rutorna kan dras: släpps en ruta på en annan läggs avsnittet till höger om den (flyttaAvsnittEfter).
 * Berörs pass som har varit, eller får ett prov eller en diagnos nytt datum, frågas först; ↩ ångrar.
 */
import React, { useMemo, useState } from 'react';
import { amnesKallor, amnetGallerKlass, flyttaAvsnittEfter, flyttaKortTill, frageKort, planForAmne, radensKapitel, vagTillProvet, vagTypNamn, type Struktur, type VagBox, type VagLektion } from '@planner/kernel';
import { flyttaMedFragor } from '../flytt.js';
import { AntalLektionerKnapp, andraAntalMedFraga } from '../AntalLektioner.js';
import { KapitelTillKlasser } from '../KapitelTillKlasser.js';
import { lasStruktur } from '../store.js';
import { Ikon, amnesIkon } from './ikoner.js';
import { DataSaknas, Kort, Kpi, type Filter, type V3Vy } from './Skal.js';

const STATUS_TEXT = { klar: 'Gjord', pagar: 'Pågår', kommande: 'Kommande', oplanerad: 'Ej planerad' } as const;
const LEKT_STATUS = { klar: '✔ gjord', idag: '● idag', kommande: '○ kommer', oplanerad: '— ej planerad' } as const;
const DAG = ['sön', 'mån', 'tis', 'ons', 'tor', 'fre', 'lör'];
function dagText(datum: string | null): string {
  if (datum === null) return 'ej planerad';
  const d = new Date(`${datum}T00:00:00Z`);
  return `${DAG[d.getUTCDay()]} ${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
}
function har(v: string): boolean { return v.trim() !== '' && v.trim() !== '—'; }

/** Nycklarna i planeringen som en ruta står för — det som flyttas när rutan dras (inte laborationer eller tomma pass). */
function boxensNycklar(box: VagBox): string[] {
  return [...new Set(box.lektioner.filter((l) => l.datum !== null && l.nyckel !== undefined && !l.nyckel.startsWith('lab:') && !l.nyckel.startsWith('pass:')).map((l) => l.nyckel!))];
}

export function Amnessida({ s, amneNamn, filter, setVy, planering, oppnaLektion, kor }: {
  s: Struktur; amneNamn: string; filter: Filter; setVy: (v: V3Vy) => void;
  /** Del 259: genomför en ändring så att den går att ångra — behövs för att rutorna ska kunna dras. */
  kor?: (fn: () => Struktur, m: string) => void;
  /** v2:s PlaneringVy för valt ämne, renderad av App. */
  planering: (amneId: string) => React.ReactNode;
  /** Hoppa till lektionens detaljplanering (position i ämnets planering). */
  oppnaLektion?: (amneId: string, index: number) => void;
}) {
  const kandidater = s.amnen.filter((a) => a.namn === amneNamn && (filter.klassId === '' || amnetGallerKlass(a, filter.klassId)));   // Del 246: även samlästa ämnen
  const amne = kandidater[0];
  const I = amnesIkon(amneNamn);
  const idag = new Date().toISOString().slice(0, 10);
  const plan = useMemo(() => (amne === undefined ? [] : planForAmne(s, amne.id, idag)), [s, amne?.id, idag]);
  const klass = amne === undefined ? undefined : s.klasser.find((k) => k.id === amne.klassId);
  // Del 268: hur många lektioner varje avsnitt har i planeringen, och hur många av dem som har varit
  const avsnittsAntal = useMemo(() => {
    const per = new Map<string, { avsnitt: string; antal: number; genomforda: number }>();
    const avNyckel = new Map<string, string>();
    for (const r of plan) {
      if (r.datum === null || r.nyckel === undefined || r.nyckel.startsWith('lab:') || r.nyckel.startsWith('pass:')) continue;
      const n = `${r.kapitel}|${r.lektion.avsnitt}`;
      const x = per.get(n) ?? { avsnitt: r.lektion.avsnitt, antal: 0, genomforda: 0 };
      x.antal += 1; if (r.datum < idag) x.genomforda += 1;
      per.set(n, x); avNyckel.set(r.nyckel, n);
    }
    return (nyckel: string | undefined) => (nyckel === undefined ? undefined : per.get(avNyckel.get(nyckel) ?? ''));
  }, [plan, idag]);
  const [kapVal, setKapVal] = useState<number | null>(null);
  const [valdBox, setValdBox] = useState<string | null>(null);
  // Del 259 · dra och släpp: rutan som dras och rutan (eller '__forst__') den hålls över
  const [dras, setDras] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  if (amne === undefined || klass === undefined) {
    return <div className="v3-sida-innehall"><Kort rubrik={<><I storlek={18} /> {amneNamn}</>}><DataSaknas text={`Inget ämne "${amneNamn}" i vald klass.`} atgard={{ text: 'Öppna struktur', onKlick: () => setVy({ typ: 'oversikt' }) }} /></Kort></div>;
  }

  // Aktuellt kapitel = kapitlet för nästa lektion (eller det sista genomförda), om läraren inte valt ett annat
  const nasta = plan.find((p) => p.datum !== null && p.datum >= idag) ?? plan[plan.length - 1];
  const bok = s.bocker.find((b) => b.id === amne.bokId);
  // Del 258: kapitlet ges av delkapitelkoden i rubriken när den finns (egna kort ärver annars kapitlet före)
  const bokensKapitel = (bok?.kapitel ?? []).map((k) => k.nr);
  const kapAv = (p: (typeof plan)[number]) => radensKapitel(p, bokensKapitel);
  const kapNr = kapVal ?? (nasta !== undefined ? kapAv(nasta) : null);
  const iKap = plan.filter((p) => kapAv(p) === kapNr);
  const genomforda = iKap.filter((p) => p.datum !== null && p.datum < idag).length;
  const progression = iKap.length === 0 ? null : Math.round((genomforda / iKap.length) * 100);
  const kapitel = bok?.kapitel.find((k) => k.nr === kapNr);
  const kommandeProv = plan.find((p) => p.datum !== null && p.datum >= idag && (p.lektion.typ === 'exam' || /prov|diagnos/i.test(p.lektion.avsnitt)));
  const kort = frageKort(s, { klassId: klass.id, amneId: amne.id, kallor: amnesKallor(amne.namn) });
  const helhet = kort.find((k) => k.kalla === 'helhet')?.snittProcent ?? null;
  const lax = kort.find((k) => k.kalla === 'socrative-laxforhor')?.snittProcent ?? null;

  const vag = kapNr === null ? null : vagTillProvet(s, amne.id, kapNr, idag);
  const allaBoxar = vag === null ? [] : [...vag.boxar, ...(vag.prov !== null ? [vag.prov] : [])];
  const vald = allaBoxar.find((b) => b.id === valdBox) ?? null;
  const flyttbar = (b: VagBox) => kor !== undefined && boxensNycklar(b).length > 0;
  /** Släpper den dragna rutan till höger om `mal` (null = först i raden). */
  const slapp = (malId: string | null) => {
    const kalla = allaBoxar.find((b) => b.id === dras);
    setDras(null); setOver(null);
    if (kalla === undefined || kor === undefined || amne === undefined || kalla.id === malId) return;
    const nycklar = boxensNycklar(kalla);
    if (malId === null) {
      // Först i raden: före den första rutans första lektion = efter lektionen som ligger närmast före den i planeringen
      const forsta = allaBoxar.find((b) => b.id !== kalla.id && boxensNycklar(b).length > 0);
      if (forsta === undefined) return;
      const rad = lasStruktur();
      const teori = planForAmne(rad, amne.id, idag).filter((p) => p.datum !== null && p.nyckel !== undefined && !p.nyckel.startsWith('lab:') && !p.nyckel.startsWith('pass:'));
      const i = teori.findIndex((p) => p.nyckel === boxensNycklar(forsta)[0]);
      const fore = teori.slice(0, Math.max(0, i)).filter((p) => !nycklar.includes(p.nyckel!)).pop()?.nyckel ?? null;
      flyttaMedFragor((t) => flyttaKortTill(lasStruktur(), amne.id, nycklar, fore, idag, t), kalla.rubrik, kor);
      return;
    }
    const mal = allaBoxar.find((b) => b.id === malId);
    if (mal === undefined || boxensNycklar(mal).length === 0) return;
    flyttaMedFragor((t) => flyttaAvsnittEfter(lasStruktur(), amne.id, nycklar, boxensNycklar(mal), idag, t), kalla.rubrik, kor);
  };
  /** Del 268 · Knappen ✏ bredvid ”Gjord 2/2”: ändrar hur många lektioner avsnittet har — inte för prov, diagnoser och laborationer. */
  const antalFor = (b: VagBox): AntalRuta | undefined => {
    if (kor === undefined || b.typ === 'prov' || b.typ === 'diagnos' || b.typ === 'laboration') return undefined;
    const nyckel = boxensNycklar(b)[0];
    const a = avsnittsAntal(nyckel);
    return a === undefined ? undefined : { ...a, onValj: (n) => andraAntalMedFraga(amne.id, nyckel, n, idag, kor) };
  };
  const dra = (b: VagBox) => (flyttbar(b) ? {
    dras: dras === b.id, over: over === b.id && dras !== null && dras !== b.id,
    onDragStart: () => setDras(b.id), onDragEnd: () => { setDras(null); setOver(null); },
    onDragOver: () => { if (dras !== null && dras !== b.id) setOver(b.id); }, onDragLeave: () => setOver((o) => (o === b.id ? null : o)),
    onDrop: () => slapp(b.id),
  } : undefined);

  return (
    <div className="v3-sida-innehall">
      <div className="v3-kpi-rad">
        <Kpi ikon={Ikon.staplar} rubrik="Progression i kapitlet" varde={progression === null ? '—' : `${progression} %`} under={kapNr !== null ? `Kap ${kapNr}${kapitel !== undefined ? ` ${kapitel.namn}` : ''} · ${genomforda} av ${iKap.length} lektioner` : 'ingen planering'} ton="bla" />
        <Kpi ikon={Ikon.bok} rubrik="Aktivt delkapitel" varde={nasta !== undefined ? nasta.lektion.avsnitt : '—'} under={nasta?.datum !== null && nasta !== undefined ? `nästa lektion ${nasta.datum}` : ''} ton="bla" badge={nasta !== undefined ? { text: 'Pågår', ton: 'bla' } : undefined} />
        <Kpi ikon={Ikon.check} rubrik="Kommande prov/diagnos" varde={kommandeProv !== undefined ? kommandeProv.lektion.avsnitt : 'Inget planerat'} under={kommandeProv?.datum ?? ''} ton="gron" />
        <Kpi ikon={Ikon.elever} rubrik="Klassens medel" varde={helhet === null ? '—' : `${helhet} %`} under={lax !== null ? `läxförhör ${lax} %` : 'inga förhör än'} ton="lila" onKlick={() => setVy({ typ: 'resultat' })} />
      </div>

      {vag !== null && bok !== undefined && (
        <Kort className="v3-vag" rubrik={`Kap ${vag.kapitelNr} ${vag.kapitelNamn} – Vägen till provet`}
          under={`${vag.boxar.length} avsnitt · ${vag.klara} av ${vag.totalt} lektioner gjorda${vag.prov !== null && vag.prov.fran !== null ? ` · prov ${vag.prov.fran}` : ''}`}
          hoger={bok.kapitel.length > 1 && (
            <label className="small muted">Kapitel{' '}
              <select aria-label="Kapitel på vägen" value={vag.kapitelNr} onChange={(e) => { setKapVal(Number(e.target.value)); setValdBox(null); }}>
                {bok.kapitel.map((k) => <option key={k.nr} value={k.nr}>{k.nr} {k.namn}</option>)}
              </select>
            </label>
          )}>
          <div className="v3-kedja" role="list" aria-label="Vägen till provet">
            {kor !== undefined && dras !== null && (
              <div className={`v3-kedja-forst${over === '__forst__' ? ' over' : ''}`} role="listitem" aria-label="Släpp här för att lägga först"
                onDragOver={(e) => { e.preventDefault(); setOver('__forst__'); }} onDragLeave={() => setOver((o) => (o === '__forst__' ? null : o))} onDrop={(e) => { e.preventDefault(); slapp(null); }}>⇤ först</div>
            )}
            {vag.boxar.map((b, i) => (
              <React.Fragment key={b.id}>
                <VagKort box={b} vald={vald?.id === b.id} onKlick={() => setValdBox(vald?.id === b.id ? null : b.id)} dra={dra(b)} antal={antalFor(b)} />
                {(i < vag.boxar.length - 1 || vag.prov !== null) && <span className="v3-kedja-pil" aria-hidden="true">→</span>}
              </React.Fragment>
            ))}
            {vag.prov !== null
              ? <VagKort box={vag.prov} vald={vald?.id === vag.prov.id} onKlick={() => setValdBox(vald?.id === vag.prov!.id ? null : vag.prov!.id)} dra={dra(vag.prov)} />
              : <div className="v3-kedja-kort prov saknas" role="listitem"><b>🏆 Prov</b><small>inte planerat än — lägg till en egen rad i planeringen</small></div>}
          </div>
          {kor !== undefined && <p className="v3-kedja-tips">✋ Dra en ruta och släpp den på en annan — då läggs avsnittet till höger om den. <b>✏</b> i rutans nedre högra hörn ändrar hur många lektioner avsnittet har, också när det är gjort. Enstaka lektioner flyttas, kopieras, läggs till och tas bort i 🃏 Kortrad och 📋 Lektionsplan längre ner. Ångra med ↩ eller Ctrl+Z.</p>}
          {kor !== undefined && <KapitelTillKlasser s={s} amneId={amne.id} kapitel={vag.kapitelNr} kapitelNamn={vag.kapitelNamn} idag={idag} kor={kor} />}
          {vald !== null && <VagInfo box={vald} nivaer={vag.nivaer} onStang={() => setValdBox(null)} oppna={oppnaLektion === undefined ? undefined : (i) => oppnaLektion(amne.id, i)} />}
        </Kort>
      )}

      {planering(amne.id)}
    </div>
  );
}

/** Del 259 · Det som behövs för att en ruta ska kunna dras och ta emot en annan ruta. */
interface DraRuta { dras: boolean; over: boolean; onDragStart: () => void; onDragEnd: () => void; onDragOver: () => void; onDragLeave: () => void; onDrop: () => void }

/** Del 268 · Det som behövs för knappen som ändrar antal lektioner på avsnittet. */
interface AntalRuta { avsnitt: string; antal: number; genomforda: number; onValj: (antal: number) => void }

function VagKort({ box, vald, onKlick, dra, antal }: { box: VagBox; vald: boolean; onKlick: () => void; dra?: DraRuta; antal?: AntalRuta }) {
  const n = box.lektioner.length;
  const andel = n === 0 ? 0 : (box.klara / n) * 100;
  const datum = box.fran === null ? 'ej planerad' : box.fran === box.till || box.till === null ? dagText(box.fran) : `${dagText(box.fran)} – ${dagText(box.till)}`;
  const vecka = box.veckaFran === null ? '' : box.veckaFran === box.veckaTill || box.veckaTill === null ? `v.${box.veckaFran}` : `v.${box.veckaFran}–${box.veckaTill}`;
  return (
    <span className="v3-vagbox-ram" role="presentation">
    <button type="button" role="listitem" className={`v3-kedja-kort v3-vagbox ${box.status}${box.typ === 'prov' ? ' prov' : ''}${vald ? ' vald' : ''}${dra?.dras === true ? ' dras' : ''}${dra?.over === true ? ' slapp-har' : ''}`}
      aria-pressed={vald} aria-label={`${box.rubrik}: ${STATUS_TEXT[box.status]}`}
      title={`${vagTypNamn(box.typ)} · ${datum} — klicka för uppgifter, mål och begrepp${dra !== undefined ? ' · dra rutan för att flytta avsnittet' : ''}`} onClick={onKlick}
      draggable={dra !== undefined}
      onDragStart={dra === undefined ? undefined : (e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', box.id); dra.onDragStart(); }}
      onDragEnd={dra?.onDragEnd}
      onDragOver={dra === undefined ? undefined : (e) => { e.preventDefault(); dra.onDragOver(); }}
      onDragLeave={dra?.onDragLeave}
      onDrop={dra === undefined ? undefined : (e) => { e.preventDefault(); dra.onDrop(); }}>
      <b><span aria-hidden="true">{box.ikon}</span> {box.rubrik}</b>
      <small>{n === 0 ? 'ingen lektion' : n === 1 ? datum : `${n} lektioner · ${datum}`}</small>
      {vecka !== '' && <small className="v3-vag-vecka">📅 {vecka}</small>}
      <span className="v3-progress"><i style={{ width: `${andel}%` }} /></span>
      <small className={`v3-status ${box.status}`}>{STATUS_TEXT[box.status]}{n > 1 ? ` · ${box.klara}/${n}` : ''}</small>
    </button>
    {antal !== undefined && <AntalLektionerKnapp avsnitt={antal.avsnitt} antal={antal.antal} genomforda={antal.genomforda} onValj={antal.onValj} className="v3-vag-antal" text="✏" />}
    </span>
  );
}

function VagInfo({ box, nivaer, onStang, oppna }: { box: VagBox; nivaer: { niva1: string; niva2: string; niva3: string }; onStang: () => void; oppna?: (index: number) => void }) {
  const nivaRad = (l: VagLektion) => ([['niva1', 'introduktion'], ['niva2', 'E-nivå'], ['niva3', 'C–A-nivå']] as const)
    .filter(([k]) => har(l.uppgifter[k]))
    .map(([k, under]) => <span key={k} className={`v3-vag-niva ${k}`} title={under}><b>{nivaer[k]}</b> {l.uppgifter[k]}</span>);
  return (
    <div className="v3-vag-info" role="region" aria-label={`Om ${box.rubrik}`}>
      <div className="v3-vag-info-huvud">
        <b><span aria-hidden="true">{box.ikon}</span> {box.rubrik}</b>
        <small className="muted"> {vagTypNamn(box.typ)}{box.kod !== null ? ` ${box.kod}` : ''}{har(box.sidor) ? ` · ${box.sidor}` : ''} · <span className={`v3-status ${box.status}`}>{STATUS_TEXT[box.status]}</span></small>
        <span className="spacer" />
        <button type="button" className="v3-lank" onClick={onStang} aria-label="Stäng infopanelen">✕ stäng</button>
      </div>
      {box.lektioner.length === 0 && <p className="small muted">Avsnittet finns i boken men har ingen lektion i planeringen.</p>}
      <div className="v3-vag-lektioner">
        {box.lektioner.map((l) => (
          <div key={`${l.index}-${l.grupp ?? ''}`} className={`v3-vag-lektion ${l.status}`}>
            <div className="v3-vag-lektion-huvud">
              <b>{box.typ === 'delkapitel' ? `Del ${l.del}` : l.namn}{l.grupp !== undefined ? ` · grupp ${l.grupp}` : ''}</b>
              <small className="muted"> {dagText(l.datum)}{l.vecka !== null ? ` · v.${l.vecka}` : ''} · {LEKT_STATUS[l.status]}{har(l.sidor) && l.sidor !== box.sidor ? ` · ${l.sidor}` : ''}</small>
              {oppna !== undefined && <button type="button" className="v3-lank" onClick={() => oppna(l.index)}>Öppna lektionen →</button>}
            </div>
            {nivaRad(l).length > 0 && <div className="v3-vag-nivaer">Uppgifter: {nivaRad(l)}</div>}
            {har(l.genomgang) && <p className="small"><b>Genomgång:</b> {l.genomgang}</p>}
            {har(l.exempel) && <p className="small"><b>Exempel:</b> {l.exempel}</p>}
            {har(l.laxa) && <p className="small"><b>Läxa:</b> {l.laxa}</p>}
          </div>
        ))}
      </div>
      {box.mal.length > 0 && <div className="v3-vag-mal"><b>Mål</b><ul>{box.mal.map((m) => <li key={m}>{m}</li>)}</ul></div>}
      {box.begrepp.length > 0 && <div className="v3-vag-begrepp"><b>Begrepp</b> {box.begrepp.map((b) => <span key={b} className="v3-chip">{b}</span>)}</div>}
    </div>
  );
}
