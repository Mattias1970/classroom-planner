/**
 * Del 202 · Kortraden — alla lektionsplanskort i en rad (horisontell eller vertikal) med veckor och
 * dagar som ram. Klick på ett kort öppnar lektionssidan (Detaljplanering). Korten kan dras för att byta
 * ordning (Del 259: också prov och diagnoser — korten emellan flyttas ett pass, och får ett prov eller en
 * diagnos nytt datum på köpet frågas först), ➕ lägger in en ny lektion efter ett kort och 🗑 tar bort det —
 * de följande flyttas, laborationer ligger kvar på sina pass. Kartan överst visar hela terminen i
 * miniatyr med det synliga fönstret markerat; klick i kartan hoppar dit.
 */
import React, { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  flyttaKortTill, hamtaLektionsplan, laggTillLektionEfter, lektionsNamn, taBortLektion,
  type Bok, type PlaneradLektion, type Struktur,
} from '@planner/kernel';
import { flyttaMedFragor } from './flytt.js';
import { AntalLektionerKnapp, andraAntalMedFraga } from './AntalLektioner.js';
import { klippUtTillUrklipp, klistraInFranUrklipp, kopieraTillUrklipp, tangentenGallerText, urklippText, useUrklipp } from './urklipp.js';
import { UrklippRuta } from './UrklippRuta.js';
import { kapitelFarg } from './kapitelfarg.js';
import { lasInstallning, lasStruktur, sparaInstallning } from './store.js';

const DAG = ['sön', 'mån', 'tis', 'ons', 'tor', 'fre', 'lör'];
const MAN = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const dagText = (d: string) => `${DAG[new Date(`${d}T00:00:00Z`).getUTCDay()]} ${Number(d.slice(8, 10))} ${MAN[Number(d.slice(5, 7)) - 1]}`;
const arFast = (n: string | undefined) => n === undefined || n.startsWith('lab:') || n.startsWith('pass:');

type Lage = 'horisontell' | 'vertikal';

export function Kortrad({ s, amneId, bok, plan, idag, kor, oppnaLektion }: {
  s: Struktur; amneId: string; bok: Bok; plan: PlaneradLektion[]; idag: string;
  kor: (fn: () => Struktur, m: string) => void; oppnaLektion: (i: number) => void;
}) {
  const [lage, setLageRaw] = useState<Lage>(() => lasInstallning<Lage>('cp.kortrad.lage', 'horisontell'));
  const setLage = (l: Lage) => { setLageRaw(l); sparaInstallning('cp.kortrad.lage', l); };
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [synliga, setSynliga] = useState<[number, number]>([0, 0]);
  const rullRef = useRef<HTMLDivElement>(null);
  const kortRef = useRef<Map<number, HTMLDivElement>>(new Map());

  const rader = useMemo(() => plan.map((r, i) => ({ r, i })).filter((x) => x.r.datum !== null), [plan]);
  const veckor = useMemo(() => {
    const ut: Array<{ vecka: number; fran: string; till: string; rader: typeof rader }> = [];
    for (const x of rader) {
      const v = x.r.vecka ?? 0; const sista = ut[ut.length - 1];
      if (sista !== undefined && sista.vecka === v) { sista.rader.push(x); sista.till = x.r.datum!; } else ut.push({ vecka: v, fran: x.r.datum!, till: x.r.datum!, rader: [x] });
    }
    return ut;
  }, [rader]);
  // Del 268: antal lektioner per avsnitt och hur många som har varit (för ✏), och urklippet som delas med Lektionsplan
  const avsnittsAntal = useMemo(() => {
    const ut = new Map<string, { antal: number; genomforda: number }>();
    for (const x of rader) {
      if (arFast(x.r.nyckel)) continue;
      const n = `${x.r.kapitel}|${x.r.lektion.avsnitt}`;
      const a = ut.get(n) ?? { antal: 0, genomforda: 0 };
      a.antal += 1; if (x.r.datum! < idag) a.genomforda += 1;
      ut.set(n, a);
    }
    return ut;
  }, [rader, idag]);
  const urklipp = useUrklipp();
  const klistraIn = (r: PlaneradLektion) => { if (r.nyckel !== undefined) klistraInFranUrklipp(amneId, { nyckel: r.nyckel, namn: r.lektion.avsnitt, datum: r.datum }, idag, kor); };
  /** Ctrl+C, Ctrl+X och Ctrl+V på kortet som har fokus (Tab eller ett klick på kortets knappar ger fokus). */
  const kortTangent = (e: React.KeyboardEvent, r: PlaneradLektion): boolean => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || r.nyckel === undefined || arFast(r.nyckel) || tangentenGallerText(e.nativeEvent)) return false;
    const k = e.key.toLowerCase();
    if (k === 'c') { kopieraTillUrklipp(amneId, [r.nyckel], idag, kor); }
    else if (k === 'x') { klippUtTillUrklipp(amneId, [r.nyckel], idag, kor); }
    else if (k === 'v' && urklipp !== null) { klistraIn(r); }
    else return false;
    e.preventDefault();
    return true;
  };
  // Del 270: tydligt olika färger per kapitel — efter kapitlets plats i boken, inte bokens egna (ofta lika) färger
  const kapFarg = (kapitel: number) => kapitelFarg(bok.kapitel.findIndex((k) => k.nr === kapitel));
  const farg = (kapitel: number) => kapFarg(kapitel).stark;
  /** Kapitlen som finns i raden, i ordning — för färgförklaringen. */
  const kapitelIRaden = useMemo(() => {
    const ut: number[] = [];
    for (const x of rader) if (!ut.includes(x.r.kapitel) && bok.kapitel.some((k) => k.nr === x.r.kapitel)) ut.push(x.r.kapitel);
    return ut;
  }, [rader, bok]);
  const aktuell = rader.find((x) => x.r.datum! >= idag)?.i ?? rader[rader.length - 1]?.i ?? 0;

  // Synligt fönster för kartan
  useEffect(() => {
    const el = rullRef.current; if (el === null) return;
    const rakna = () => {
      const box = el.getBoundingClientRect();
      let forsta = Infinity; let sista = -Infinity;
      for (const [i, k] of kortRef.current) {
        const r = k.getBoundingClientRect();
        const syns = lage === 'horisontell' ? r.right > box.left && r.left < box.right : r.bottom > box.top && r.top < box.bottom;
        if (syns) { forsta = Math.min(forsta, i); sista = Math.max(sista, i); }
      }
      if (Number.isFinite(forsta)) setSynliga([forsta, sista]);
    };
    rakna();
    let t = 0;
    const h = () => { cancelAnimationFrame(t); t = requestAnimationFrame(rakna); };
    el.addEventListener('scroll', h); window.addEventListener('resize', h);
    return () => { el.removeEventListener('scroll', h); window.removeEventListener('resize', h); cancelAnimationFrame(t); };
  }, [lage, rader.length]);
  // Del 280 · När kortraden öppnas läggs aktuell lektion mitt i raden — bara kortraden rullas, sidan står kvar
  // (förut rullades hela sidan, och menyerna ovanför hamnade utanför bild)
  useEffect(() => {
    const k = kortRef.current.get(aktuell); const yta = rullRef.current;
    if (k === undefined || yta === null) return;
    const kr = k.getBoundingClientRect(); const yr = yta.getBoundingClientRect();
    yta.scrollLeft += kr.left + kr.width / 2 - (yr.left + yr.width / 2);
    if (kr.top < yr.top || kr.bottom > yr.bottom) yta.scrollTop += kr.top - yr.top - 8;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const hoppa = (i: number) => { kortRef.current.get(i)?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' }); };

  const medBekraftelse = (f: (tillat: boolean) => Struktur, fraga: string, m: string) => {
    try { kor(() => f(false), m); }
    catch (e) {
      const text = (e as Error).message;
      if (!/har varit/.test(text)) { kor(() => { throw e; }, ''); return; }
      if (!window.confirm(`${fraga}\n\n⚠ Det berör pass som har varit — passen skrivs om, även genomförda. Det går att ångra med ↩ Ångra.`)) return;
      try { kor(() => f(true), m); } catch (e2) { kor(() => { throw e2; }, ''); }
    }
  };
  const flytta = (nyckel: string, efter: string | null) => {
    const namn = plan.find((r) => r.nyckel === nyckel)?.lektion.avsnitt ?? nyckel;
    // Del 259: korten byter plats som de ligger — också prov och diagnoser. Får något av dem nytt datum frågas först.
    flyttaMedFragor((t) => flyttaKortTill(lasStruktur(), amneId, [nyckel], efter, idag, t), namn, kor);
  };
  const laggTill = (efterNyckel: string, efterNamn: string) => {
    const rubrik = window.prompt(`Rubrik på lektionen som läggs in efter ${efterNamn}:`, 'Övning');
    if (rubrik === null || rubrik.trim() === '') return;
    const typ = /\bprov\b|kapiteltest|slutprov/i.test(rubrik) ? 'prov' as const : /diagnos/i.test(rubrik) ? 'diagnos' as const : /övning|repetition|träna/i.test(rubrik) ? 'ovning' as const : 'lektion' as const;
    medBekraftelse((t) => laggTillLektionEfter(lasStruktur(), amneId, efterNyckel, { rubrik: rubrik.trim(), typ }, idag, t).s, `Lägga in "${rubrik.trim()}" efter ${efterNamn}?`, `"${rubrik.trim()}" inlagd efter ${efterNamn}.`);
  };
  const taBort = (x: { r: PlaneradLektion; i: number }) => {
    const namn = lektionsNamn(x.r.lektion, hamtaLektionsplan(s, amneId, x.i));
    const harVarit = x.r.datum! < idag;
    if (!window.confirm(`Ta bort ${namn} (${x.r.datum})?\n\nDe följande lektionerna flyttas ett pass tidigare; prov, diagnoser och laborationer ligger kvar.${harVarit ? '\n\n⚠ Lektionen har varit — gör det bara om den inte blev av.' : ''}\n\nDet går att ångra med ↩ Ångra.`)) return;
    try { const b = taBortLektion(lasStruktur(), amneId, x.r.nyckel!, idag, harVarit); kor(() => b.s, `${b.rubrik} borttagen — ${b.framflyttade} lektioner flyttade ett pass tidigare.`); }
    catch (e) { kor(() => { throw e; }, ''); }
  };

  // Drag & drop
  const onDragStart = (e: DragEvent, nyckel: string) => { setDrag(nyckel); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', nyckel); };
  const onDrop = (e: DragEvent, mal: string | null) => {
    e.preventDefault();
    const nyckel = drag ?? e.dataTransfer.getData('text/plain');
    setDrag(null); setOver(null);
    if (nyckel === '' || nyckel === mal) return;
    flytta(nyckel, mal);
  };

  return (
    <div className={`kortrad kortrad-${lage}`} aria-label="Kortraden">
      <div className="rad no-print" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 }}>
        <b>🃏 Kortraden</b>
        <button className={`btn sm ${lage === 'horisontell' ? '' : 'sec'}`} aria-pressed={lage === 'horisontell'} title="Visa korten i en rad från vänster till höger — rulla i sidled" onClick={() => setLage('horisontell')}>↔ Horisontell</button>
        <button className={`btn sm ${lage === 'vertikal' ? '' : 'sec'}`} aria-pressed={lage === 'vertikal'} title="Visa veckorna under varandra — rulla nedåt" onClick={() => setLage('vertikal')}>↕ Vertikal</button>
        <button className="btn sec sm" title="Rulla till nästa lektion (den första som inte har varit)" onClick={() => hoppa(aktuell)}>📍 Till idag</button>
        <small className="muted">Klicka på ett kort för lektionssidan · dra ett kort för att flytta det · <b>N ✏</b> ändrar antal lektioner på avsnittet · 📋 kopierar (Ctrl+C) · ✂ klipper ut (Ctrl+X) · 📥 klistrar in efter kortet (Ctrl+V) · ＋ lägger in en ny efter · 🗑 tar bort. Ångra med ↩ eller Ctrl+Z.</small>
      </div>
      {urklipp !== null && <UrklippRuta s={s} amneId={amneId} idag={idag} urklipp={urklipp} />}

      {/* Kartan */}
      <div className="kortrad-karta no-print" role="navigation" aria-label="Karta över lektionerna">
        {veckor.map((v) => (
          <div key={v.vecka} className="kortrad-karta-vecka" title={`v.${v.vecka} · ${dagText(v.fran)}–${dagText(v.till)}`}>
            <span className="kortrad-karta-v">{v.vecka}</span>
            <span className="kortrad-karta-block">
              {v.rader.map((x) => (
                <button key={x.i} className={`kortrad-karta-kort${x.i >= synliga[0] && x.i <= synliga[1] ? ' syns' : ''}${x.i === aktuell ? ' idag' : ''}${x.r.datum! < idag ? ' varit' : ''}`}
                  style={{ background: farg(x.r.kapitel) }} aria-label={`Hoppa till lektion ${x.i + 1}`} title={`${x.i + 1}. ${x.r.lektion.avsnitt} · ${dagText(x.r.datum!)}`} onClick={() => hoppa(x.i)} />
              ))}
            </span>
          </div>
        ))}
      </div>

      <div className="kortrad-farger no-print" role="list" aria-label="Kapitlens färger">
        {kapitelIRaden.map((nr) => (
          <span key={nr} role="listitem" className="kortrad-farg" style={{ '--kap': kapFarg(nr).stark, '--kap-ljus': kapFarg(nr).ljus } as React.CSSProperties}>
            <span className="kortrad-kap">Kap {nr}</span> {bok.kapitel.find((k) => k.nr === nr)?.namn ?? ''}
          </span>
        ))}
      </div>

      {/* Raden */}
      <div className="kortrad-rull" ref={rullRef}>
        <div className={`kortrad-slapp forst${over === '__forst__' ? ' over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver('__forst__'); }} onDragLeave={() => setOver(null)} onDrop={(e) => onDrop(e, null)} title="Släpp här för att lägga lektionen först">⇤ först</div>
        {veckor.map((v) => (
          <section key={v.vecka} className="kortrad-vecka">
            <header className="kortrad-vecka-rubrik"><b>v.{v.vecka}</b> <span className="muted small">{dagText(v.fran)}{v.fran !== v.till ? ` – ${dagText(v.till)}` : ''}</span></header>
            <div className="kortrad-vecka-kort">
              {v.rader.map((x) => {
                const lp = hamtaLektionsplan(s, amneId, x.i);
                const namn = lektionsNamn(x.r.lektion, lp);
                const fast = arFast(x.r.nyckel);
                const varit = x.r.datum! < idag;
                const genomgang = (lp?.genomgang ?? x.r.lektion.genomgang ?? '').trim();
                return (
                  <div key={x.i} className="kortrad-post">
                    <div ref={(el) => { if (el) kortRef.current.set(x.i, el); else kortRef.current.delete(x.i); }}
                      className={`kortrad-kort${urklipp !== null && urklipp.amneId === amneId && x.r.nyckel !== undefined && urklipp.nycklar.includes(x.r.nyckel) ? ' kopierad' : ''}${varit ? ' varit' : ''}${lp?.klar === true ? ' klar' : ''}${x.i === aktuell ? ' aktuell' : ''}${drag === x.r.nyckel ? ' dras' : ''}${over === x.r.nyckel ? ' over' : ''}${fast ? ' fast' : ''}`}
                      style={{ '--kap': kapFarg(x.r.kapitel).stark, '--kap-ljus': kapFarg(x.r.kapitel).ljus } as React.CSSProperties} data-kapitel={x.r.kapitel} role="button" tabIndex={0} aria-label={`Lektion ${x.i + 1}: ${namn}`}
                      draggable={!fast} onDragStart={(e) => !fast && x.r.nyckel !== undefined && onDragStart(e, x.r.nyckel)} onDragEnd={() => { setDrag(null); setOver(null); }}
                      onDragOver={(e) => { if (fast || x.r.nyckel === undefined) return; e.preventDefault(); setOver(x.r.nyckel); }} onDragLeave={() => setOver(null)} onDrop={(e) => !fast && x.r.nyckel !== undefined && onDrop(e, x.r.nyckel)}
                      onClick={() => oppnaLektion(x.i)} onKeyDown={(e) => { if (kortTangent(e, x.r)) return; if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); oppnaLektion(x.i); } }}>
                      <div className="kortrad-kort-dag"><span>{dagText(x.r.datum!)}</span><span className="muted">{x.r.start !== null ? `${x.r.start}–${x.r.slutTid}` : ''}</span></div>
                      <div className="kortrad-kort-nr small"><span className="kortrad-kap">Kap {x.r.kapitel}</span> <span className="muted">{x.i + 1}{varit ? ' · genomförd' : ''}{lp?.klar === true ? ' ✓' : ''}</span></div>
                      <div className="kortrad-kort-rubrik">{namn}</div>
                      {genomgang !== '' && genomgang !== '—' && <div className="kortrad-kort-text muted small">{genomgang.length > 90 ? `${genomgang.slice(0, 90)}…` : genomgang}</div>}
                      {!fast && (
                        <div className="kortrad-kort-knappar no-print" onClick={(e) => e.stopPropagation()}>
                          {x.r.lektion.typ !== 'exam' && x.r.lektion.typ !== 'test' && (() => {
                            const a = avsnittsAntal.get(`${x.r.kapitel}|${x.r.lektion.avsnitt}`);
                            return a === undefined ? null : <AntalLektionerKnapp avsnitt={x.r.lektion.avsnitt} antal={a.antal} genomforda={a.genomforda} text={`${a.antal} ✏`}
                              onValj={(n) => andraAntalMedFraga(amneId, x.r.nyckel!, n, idag, kor)} />;
                          })()}
                          <button className="icon-btn" aria-label={`Kopiera lektion ${x.i + 1}`} title="Kopiera lektionen med sitt lektionskort — klistra sedan in den som del 3, del 4 … (Ctrl+C när kortet har fokus)" onClick={() => kopieraTillUrklipp(amneId, [x.r.nyckel!], idag, kor)}>📋</button>
                          <button className="icon-btn" aria-label={`Klipp ut lektion ${x.i + 1}`} title="Klipp ut lektionen: den tas bort härifrån och läggs i urklippet — klistra in den där den ska ligga (Ctrl+X när kortet har fokus)" onClick={() => klippUtTillUrklipp(amneId, [x.r.nyckel!], idag, kor)}>✂</button>
                          <button className="icon-btn" aria-label={`Ta bort lektion ${x.i + 1}`} title="Ta bort lektionen ur planeringen — lektionerna efter flyttas ett pass tidigare. Går att ångra med ↩ eller Ctrl+Z" onClick={() => taBort(x)}>🗑</button>
                        </div>
                      )}
                    </div>
                    {!fast && x.r.nyckel !== undefined && (
                      <span className="kortrad-efter no-print">
                        <button className="kortrad-plus" aria-label={`Lägg till lektion efter ${x.i + 1}`} title={`Lägg in en ny lektion (övning, prov, diagnos …) efter ${namn} — lektionerna efter flyttas ett pass senare`} onClick={() => laggTill(x.r.nyckel!, namn)}>＋</button>
                        {urklipp !== null && <button className="kortrad-plus kortrad-klistra" aria-label={`Klistra in efter lektion ${x.i + 1}`} title={`Klistra in ${urklippText(urklipp)} efter ${namn} — lektionerna efter flyttas senare (Ctrl+V när kortet har fokus)`} onClick={() => klistraIn(x.r)}>📥</button>}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        {rader.length === 0 && <p className="muted">Inga lektioner i planeringen.</p>}
      </div>
    </div>
  );
}
