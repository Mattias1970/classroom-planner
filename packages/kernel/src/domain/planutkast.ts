/**
 * Del 158 · Planeringstavlan — ett utkast till ämnets planering som läggs ut på
 * schemats pass från ett startdatum. Utkastet är två köer (teori och, för halvklass-
 * ämnen, laborationer) av radnycklar: bokens lektioner ('4:12', '4:12#2', 'er:<id>')
 * och lärarens egna kort ('u:<id>' — tom lektion, prov, repetition, laboration …).
 *
 * Bokens lektionskort behålls som de är: utkastet pekar på samma radnycklar, och när
 * det läggs in följer lektionsplanerna (filmer, begrepp, BAM, anteckningar) sina
 * lektioner via andraPlanering. Pass före startdatum ändras aldrig.
 */
import { bokLektioner, delkapitelKod } from './bok.js';
import { isoVecka, laggTillAktivitet, skoldagarMellan, taBortAktivitet } from './skolar.js';
import {
  amnesOffset, amnesPlanFor, andraPlanering, gruppNyckel, hamtaLektionsplan, harLaborationsstandard,
  kopplaOmLektionsplaner, laggTillEgenRad, noFonster, nyttId, planeringsRader, registreraPlanering, samlaSlots, sattAntalLektioner, sattLektionerPerDelkapitel, sattLektionsplan, type PlanRad,
} from './struktur.js';
import type { Amne, EgenRad, LektionsDetaljer, LektionsPlan, LektionsTyp, PlaneradLektion, PlanFranUtkast, PlanUtkast, SchemaAktivitet, Skolar, Struktur, UtkastKort } from './typer.js';

export type UtkastKo = 'teori' | 'labbar';

/** Ett pass på tavlan med det kort som hamnar där. */
export interface TavlaKort {
  /** Passets nummer från startdatum (0-baserat); null för lektioner som inte ryms. */
  slotNr: number | null;
  datum: string | null;
  vecka: number | null;
  /** 1 = måndag … 5 = fredag. */
  veckodag: number | null;
  start: string | null;
  slut: string | null;
  /** Halvklassämnen: grupp B:s pass för samma laboration. */
  b: { datum: string; start: string; slut: string } | null;
  /** Passets sort: teori (helklass), lab (halvklass) eller ett låst eget passval. */
  passTyp: 'teori' | 'lab' | 'pass';
  /** Kön kortet tillhör (null för låsta passval). */
  ko: UtkastKo | null;
  /** Position i kön — ett släppt kort infogas här. */
  koIndex: number | null;
  /** Nyckeln i kön ('4:12', 'lab:<id>', 'u:<id>'); null för tomma pass. */
  nyckel: string | null;
  /** Radnyckeln i planen (lektionsplanerna följer den). */
  radNyckel: string | null;
  rubrik: string;
  kapitel: number | null;
  /** Delkapitelkod ('1.2') om lektionen har en. */
  kod: string | null;
  lektionsTyp: LektionsTyp | null;
  /** Lärarens eget kort. */
  egen: UtkastKort | null;
  /** Passet saknar lektion (kön är slut). */
  tom: boolean;
}

export interface PalettLektion { nyckel: string; rubrik: string; typ: LektionsTyp; anvand: 'fore' | 'utkast' | null }
export interface PalettGrupp { nyckel: string; titel: string; kod: string | null; lektioner: PalettLektion[] }
export interface PalettKapitel { nr: number; namn: string; farg: string; grupper: PalettGrupp[] }
export interface PalettLab { nyckel: string; rubrik: string; delkapitel: string | null; anvand: boolean }

export interface ProvInfo {
  provDatum: string;
  /** Provkortets nyckel i teorikön, om det finns ett. */
  nyckel: string | null;
  /** Datum provet hamnar på med nuvarande ordning. */
  hamnar: string | null;
  /** Första teoripasset på eller efter provdatum. */
  malDatum: string | null;
  /** Antal teoripass från startdatum fram till provdatum. */
  passFore: number;
  /** Provet ligger på provdatum (eller första teoripasset därefter). */
  paPlats: boolean;
  /** Bokens lektioner som hamnar efter provet. */
  efterProv: number;
}

export interface Planeringstavla {
  fran: string;
  halvklass: boolean;
  kolumner: TavlaKort[];
  /** Lektioner som inte ryms före läsårets slut. */
  rymsEj: TavlaKort[];
  palett: PalettKapitel[];
  labbar: PalettLab[];
  prov: ProvInfo | null;
  varningar: string[];
  /** Utkastet efter rensning (okända och dubbla nycklar borttagna). */
  utkast: PlanFranUtkast;
}

const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const arLab = (n: string) => n.startsWith('lab:');
const arPass = (n: string) => n.startsWith('pass:');
const koNyckel = (rad: string): string | null => (rad.startsWith('lab:#') ? null : rad.startsWith('lab:u:') ? rad.slice(4) : rad);

function hittaAmne(s: Struktur, amneId: string): Amne {
  const a = s.amnen.find((x) => x.id === amneId);
  if (a === undefined) throw new Error('Okänt ämne.');
  return a;
}

function utanUtkast(s: Struktur, amneId: string): Struktur {
  return { ...s, amnen: s.amnen.map((a) => { if (a.id !== amneId) return a; const { planFranUtkast: _u, ...rest } = a; void _u; return rest; }) };
}

function medUtkast(s: Struktur, amneId: string, u: PlanFranUtkast): Struktur {
  return { ...s, amnen: s.amnen.map((a) => (a.id === amneId ? { ...a, planFranUtkast: u } : a)) };
}

/** Bokens lektionsföljd (med ämnets inställningar men utan utkast) — paletten. */
export function bokensRader(s: Struktur, amneId: string): PlanRad[] {
  const a = hittaAmne(s, amneId);
  const bok = s.bocker.find((b) => b.id === a.bokId);
  if (bok === undefined) throw new Error('Ämnet saknar bok.');
  return planeringsRader(bok, a);
}

/** Ett tomt utkast. */
export function tomtUtkast(namn: string, fran: string): PlanFranUtkast {
  return { namn, fran, teori: [], labbar: [], egna: [] };
}

/** Nycklar som redan används i passen före startdatum (de ändras aldrig). */
function nycklarFore(s: Struktur, amneId: string, fran: string, idag?: string): { teori: Set<string>; labbar: Set<string> } {
  // Del 185: ett inlagt utkast som börjar före startdatumet gäller fram till det (tillampaUtkast behåller
  // dess pass) — då är det den planen som avgör vad som ligger före, inte bokens ordning utan utkast
  const a = hittaAmne(s, amneId);
  const bas = a.planFranUtkast !== undefined && a.planFranUtkast.fran < fran ? s : medUtkast(s, amneId, tomtUtkast('', fran));
  const plan = amnesPlanFor(bas, amneId, idag, false);
  const teori = new Set<string>(); const labbar = new Set<string>();
  for (const r of plan?.a ?? []) {
    if (r.datum === null || r.datum >= fran || r.nyckel === undefined) continue;
    if (arLab(r.nyckel)) { const k = koNyckel(r.nyckel); if (k !== null) labbar.add(k); } else if (!arPass(r.nyckel)) teori.add(r.nyckel);
  }
  return { teori, labbar };
}

/** Tar bort okända nycklar, dubbletter och lektioner som redan ligger före startdatum. */
export function rensaUtkast(s: Struktur, amneId: string, u: PlanFranUtkast, idag?: string): PlanFranUtkast {
  const a = hittaAmne(s, amneId);
  const rader = new Set(bokensRader(s, amneId).map((r) => r.nyckel));
  const egna = new Map(u.egna.map((k) => [`u:${k.id}`, k]));
  const labIds = new Set((a.laborationer ?? []).map((l) => `lab:${l.id}`));
  const fore = nycklarFore(s, amneId, u.fran, idag);
  const sett = new Set<string>();
  const teori = u.teori.filter((n) => {
    if (sett.has(n) || fore.teori.has(n) || !(rader.has(n) || egna.has(n))) return false;
    sett.add(n); return true;
  });
  const labbar = u.labbar.filter((n) => {
    if (sett.has(n) || fore.labbar.has(n) || !(labIds.has(n) || egna.has(n))) return false;
    sett.add(n); return true;
  });
  const anvanda = new Set([...teori, ...labbar]);
  return { ...u, teori, labbar, egna: u.egna.filter((k) => anvanda.has(`u:${k.id}`)) };
}

/**
 * Ett utkast som börjar som ämnets nuvarande planering från `fran`: samma lektioner och
 * laborationer i samma ordning (även ett tidigare inlagt utkasts egna kort).
 */
export function utkastFranPlan(s: Struktur, amneId: string, fran: string, idag?: string, namn = ''): PlanFranUtkast {
  if (!DATUM.test(fran)) throw new Error('Ange ett startdatum (ÅÅÅÅ-MM-DD).');
  const a = hittaAmne(s, amneId);
  const plan = amnesPlanFor(s, amneId, idag, false);
  if (plan === null) throw new Error('Ämnet saknar bok eller skolår.');
  const teori: string[] = []; const labbar: string[] = [];
  for (const r of plan.a) {
    if ((r.datum !== null && r.datum < fran) || r.nyckel === undefined || arPass(r.nyckel)) continue;
    if (arLab(r.nyckel)) { const k = koNyckel(r.nyckel); if (k !== null) labbar.push(k); } else teori.push(r.nyckel);
  }
  const u: PlanFranUtkast = { namn, fran, teori, labbar, egna: [...(a.planFranUtkast?.egna ?? [])] };
  if (a.planFranUtkast?.provDatum !== undefined && a.planFranUtkast.provDatum >= fran) u.provDatum = a.planFranUtkast.provDatum;
  return rensaUtkast(s, amneId, u, idag);
}

const VECKODAG = (datum: string) => { const d = new Date(`${datum}T00:00:00Z`).getUTCDay(); return d === 0 ? 7 : d; };

/** Tavlan: passen från startdatum med sina kort, paletten med kapitlen och laborationerna. */
export function planeringstavla(s: Struktur, amneId: string, utkast: PlanFranUtkast, idag?: string): Planeringstavla {
  if (!DATUM.test(utkast.fran)) throw new Error('Ange ett startdatum (ÅÅÅÅ-MM-DD).');
  const a = hittaAmne(s, amneId);
  const klass = s.klasser.find((k) => k.id === a.klassId);
  const tjanst = s.tjanster.find((t) => t.id === klass?.tjanstId);
  const skolar = s.skolar.find((x) => x.id === tjanst?.skolarId);
  const bok = s.bocker.find((b) => b.id === a.bokId);
  if (skolar === undefined || bok === undefined) throw new Error('Ämnet saknar bok eller skolår.');
  const u = rensaUtkast(s, amneId, utkast, idag);
  const s2 = medUtkast(s, amneId, u);
  const plan = amnesPlanFor(s2, amneId, idag, false)!;
  const egna = new Map(u.egna.map((k) => [`u:${k.id}`, k]));
  const halvklass = harLaborationsstandard(a);
  const radPa = new Map(plan.a.filter((r) => r.datum !== null).map((r) => [`${r.datum}|${r.start}`, r]));

  type Pass = { datum: string; vecka: number; start: string; slut: string; passTyp: TavlaKort['passTyp']; b: TavlaKort['b'] };
  let pass: Pass[];
  if (plan.sessioner !== null) {
    pass = plan.sessioner.filter((x) => x.a.datum >= u.fran).map((x) => ({
      datum: x.a.datum, vecka: x.vecka, start: x.a.start, slut: x.a.slut,
      passTyp: x.val?.kalla === 'egen' ? 'pass' : x.typ, b: x.helklass ? null : x.b,
    }));
  } else {
    const { offset, budget } = noFonster(skolar, a);
    const alla = samlaSlots(skolar, a.schema, a.klassId).slice(offset, a.noGrupp !== undefined ? offset + budget : undefined);
    pass = alla.filter((x) => x.datum >= u.fran).map((x) => ({ ...x, passTyp: 'teori' as const, b: null }));
  }

  const kortFor = (r: { kapitel: number; lektion: { avsnitt: string; typ: LektionsTyp }; nyckel?: string } | undefined, ko: UtkastKo | null) => {
    if (r === undefined || r.nyckel === undefined) return { nyckel: null, radNyckel: null, rubrik: ko === 'labbar' ? 'Laboration' : 'Tomt pass', kapitel: null, kod: null, lektionsTyp: null, egen: null, tom: true };
    const n = ko === null ? null : koNyckel(r.nyckel);
    return {
      nyckel: n, radNyckel: r.nyckel, rubrik: r.lektion.avsnitt, kapitel: r.kapitel, kod: delkapitelKod(r.lektion.avsnitt),
      lektionsTyp: r.lektion.typ, egen: n === null ? null : (egna.get(n) ?? null), tom: n === null && ko !== null,
    };
  };
  let ti = 0; let li = 0;
  const kolumner: TavlaKort[] = pass.map((p, i) => {
    const r = radPa.get(`${p.datum}|${p.start}`);
    const ko: UtkastKo | null = p.passTyp === 'pass' ? null : p.passTyp === 'lab' ? 'labbar' : 'teori';
    const k = kortFor(r, ko);
    // Ett halvklasspass som valts till 'nästa teorilektion' tar ur teorikön
    const iKo: UtkastKo | null = ko === 'labbar' && r?.nyckel !== undefined && !arLab(r.nyckel) ? 'teori' : ko;
    const koIndex = iKo === 'teori' ? (k.tom ? u.teori.length : ti++) : iKo === 'labbar' ? (k.tom ? u.labbar.length : li++) : null;
    return { slotNr: i, datum: p.datum, vecka: p.vecka, veckodag: VECKODAG(p.datum), start: p.start, slut: p.slut, b: p.b, passTyp: p.passTyp, ko: iKo, koIndex, ...k };
  });
  const rymsEj: TavlaKort[] = plan.a.filter((r) => r.datum === null).map((r) => ({
    slotNr: null, datum: null, vecka: null, veckodag: null, start: null, slut: null, b: null, passTyp: 'teori', ko: 'teori', koIndex: ti++, ...kortFor(r, 'teori'),
  }));

  // ── Paletten: kapitel → delkapitel → lektioner ──
  const fore = nycklarFore(s, amneId, u.fran, idag);
  const iUtkast = new Set([...u.teori, ...u.labbar]);
  const palett: PalettKapitel[] = [];
  for (const r of bokensRader(s, amneId)) {
    let kap = palett.find((k) => k.nr === r.kapitel);
    if (kap === undefined) {
      const bk = bok.kapitel.find((k) => k.nr === r.kapitel);
      kap = { nr: r.kapitel, namn: bk?.namn ?? `Kapitel ${r.kapitel}`, farg: bk?.farg ?? '#5c6b7a', grupper: [] };
      palett.push(kap);
    }
    const g = gruppNyckel(r);
    let grupp = kap.grupper.find((x) => x.nyckel === g);
    if (grupp === undefined) {
      const kod = delkapitelKod(r.lektion.avsnitt);
      grupp = { nyckel: g, kod, titel: kod === null ? r.lektion.avsnitt : r.lektion.avsnitt.replace(/\s*·?\s*Del \d+$/i, ''), lektioner: [] };
      kap.grupper.push(grupp);
    }
    grupp.lektioner.push({
      nyckel: r.nyckel, rubrik: r.lektion.del > 1 ? `${r.lektion.avsnitt} · Del ${r.lektion.del}` : r.lektion.avsnitt, typ: r.lektion.typ,
      anvand: fore.teori.has(r.nyckel) ? 'fore' : iUtkast.has(r.nyckel) ? 'utkast' : null,
    });
  }
  const labbar: PalettLab[] = (a.laborationer ?? []).map((l) => ({ nyckel: `lab:${l.id}`, rubrik: l.rubrik, delkapitel: l.delkapitel ?? null, anvand: iUtkast.has(`lab:${l.id}`) || fore.labbar.has(`lab:${l.id}`) }));

  // ── Provet ──
  let prov: ProvInfo | null = null;
  if (u.provDatum !== undefined && DATUM.test(u.provDatum)) {
    const teoriPass = kolumner.filter((k) => k.ko === 'teori');
    const mal = teoriPass.find((k) => k.datum! >= u.provDatum!) ?? null;
    const provKort = [...kolumner, ...rymsEj].find((k) => k.ko === 'teori' && k.lektionsTyp === 'exam') ?? null;
    const provIdx = provKort === null ? -1 : [...kolumner, ...rymsEj].indexOf(provKort);
    const efterProv = provIdx === -1 ? 0 : [...kolumner, ...rymsEj].slice(provIdx + 1)
      .filter((k) => k.ko === 'teori' && !k.tom && k.egen === null && k.lektionsTyp !== 'exam').length;
    prov = {
      provDatum: u.provDatum, nyckel: provKort?.nyckel ?? null, hamnar: provKort?.datum ?? null, malDatum: mal?.datum ?? null,
      passFore: teoriPass.filter((k) => k.datum! < u.provDatum!).length,
      paPlats: provKort !== null && mal !== null && provKort.datum === mal.datum && provKort.start === mal.start, efterProv,
    };
  }

  const varningar: string[] = [];
  if (idag !== undefined && u.fran < idag) varningar.push(`Startdatum ${u.fran} ligger före idag — genomförda lektioner ändras aldrig. Välj idag eller senare för att lägga in utkastet.`);
  if (rymsEj.length > 0) varningar.push(`${rymsEj.length} ${rymsEj.length === 1 ? 'lektion ryms' : 'lektioner ryms'} inte före läsårets slut.`);
  if (prov !== null) {
    if (prov.malDatum === null) varningar.push(`Det finns inget teoripass på eller efter provdatum ${prov.provDatum}.`);
    else if (prov.nyckel === null) varningar.push(`Inget prov i utkastet — ”📌 Lägg provet på provdatum” lägger in det ${prov.malDatum}.`);
    else if (!prov.paPlats) varningar.push(`Provet hamnar ${prov.hamnar ?? 'efter läsårets slut'}, inte på provdatum (${prov.malDatum}).`);
    if (prov.efterProv > 0) varningar.push(`${prov.efterProv} av bokens lektioner ligger efter provet.`);
  }
  if (u.teori.length !== utkast.teori.length || u.labbar.length !== utkast.labbar.length) varningar.push('Lektioner som redan ligger före startdatum (eller saknas i boken) togs bort ur utkastet.');
  return { fran: u.fran, halvklass, kolumner, rymsEj, palett, labbar, prov, varningar, utkast: u };
}

// ── Ändringar i utkastet (rena funktioner) ──

/** Lägger in en nyckel på plats `index` i kön; finns den redan i någon kö flyttas den. */
export function infogaIUtkast(u: PlanFranUtkast, ko: UtkastKo, nyckel: string, index: number): PlanFranUtkast {
  const ut = { ...u, teori: [...u.teori], labbar: [...u.labbar] };
  for (const k of ['teori', 'labbar'] as const) {
    const i = ut[k].indexOf(nyckel);
    if (i !== -1) { ut[k].splice(i, 1); if (k === ko && i < index) index -= 1; }
  }
  const lista = ut[ko];
  lista.splice(Math.max(0, Math.min(index, lista.length)), 0, nyckel);
  return ut;
}

/** Tar bort kortet ur kön — de följande lektionerna flyttas fram ett pass. Egna kort försvinner helt. */
export function taBortUrUtkast(u: PlanFranUtkast, nyckel: string): PlanFranUtkast {
  const detaljer = { ...(u.detaljer ?? {}) };
  delete detaljer[nyckel]; delete detaljer[`lab:${nyckel}`];
  const ut: PlanFranUtkast = {
    ...u, teori: u.teori.filter((n) => n !== nyckel), labbar: u.labbar.filter((n) => n !== nyckel),
    egna: u.egna.filter((k) => `u:${k.id}` !== nyckel),
  };
  if (Object.keys(detaljer).length > 0) ut.detaljer = detaljer; else delete ut.detaljer;
  return ut;
}

/** Skapar ett eget kort (tom lektion, prov, repetition, laboration …) och lägger det i kön. */
export function nyttKortIUtkast(u: PlanFranUtkast, kort: Omit<UtkastKort, 'id'> & { id?: string }, ko: UtkastKo, index: number): { utkast: PlanFranUtkast; nyckel: string } {
  const rubrik = kort.rubrik.trim();
  if (rubrik === '') throw new Error('Kortet behöver en rubrik.');
  if (ko === 'labbar' && kort.typ !== 'lab') throw new Error('Halvklasspassen tar bara laborationer.');
  const id = kort.id ?? nyttId('uk');
  const nytt: UtkastKort = { id, rubrik, typ: kort.typ, ...(kort.beskrivning !== undefined && kort.beskrivning.trim() !== '' ? { beskrivning: kort.beskrivning.trim() } : {}), ...(kort.kopia !== undefined ? { kopia: kort.kopia } : {}), ...(kort.foljer !== undefined ? { foljer: kort.foljer } : {}), ...(kort.kapitel !== undefined ? { kapitel: kort.kapitel } : {}) };
  const nyckel = `u:${id}`;
  return { utkast: infogaIUtkast({ ...u, egna: [...u.egna.filter((k) => k.id !== id), nytt] }, ko, nyckel, index), nyckel };
}

/** Ändrar ett eget korts rubrik, typ eller beskrivning. */
export function uppdateraKortIUtkast(u: PlanFranUtkast, id: string, patch: Partial<Omit<UtkastKort, 'id'>>): PlanFranUtkast {
  if (patch.rubrik !== undefined && patch.rubrik.trim() === '') throw new Error('Kortet behöver en rubrik.');
  return { ...u, egna: u.egna.map((k) => (k.id === id ? { ...k, ...patch, ...(patch.rubrik !== undefined ? { rubrik: patch.rubrik.trim() } : {}) } : k)) };
}

/** Sätter lektionskortets delar (BAM, genomgång, uppgifter, filmer …) för en radnyckel; null tar bort dem. */
export function sattKortDetaljer(u: PlanFranUtkast, radNyckel: string, detaljer: LektionsDetaljer | null): PlanFranUtkast {
  const d = { ...(u.detaljer ?? {}) };
  if (detaljer === null) delete d[radNyckel];
  else {
    const ren = Object.fromEntries(Object.entries(detaljer).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0))) as LektionsDetaljer;
    if (Object.keys(ren).length === 0) delete d[radNyckel]; else d[radNyckel] = ren;
  }
  const ut: PlanFranUtkast = { ...u, detaljer: d };
  if (Object.keys(d).length === 0) delete ut.detaljer;
  return ut;
}

/**
 * Lektionskortets delar som de ser ut nu: utkastets ändringar, annars lektionsplanen
 * som redan finns för lektionen i ämnets planering (filmer, begrepp, BAM …).
 */
export function kortDetaljer(s: Struktur, amneId: string, u: PlanFranUtkast, radNyckel: string, idag?: string): LektionsDetaljer {
  const egen = u.detaljer?.[radNyckel];
  if (egen !== undefined) return egen;
  const plan = amnesPlanFor(s, amneId, idag, false);
  const i = plan?.a.findIndex((r) => r.nyckel === radNyckel) ?? -1;
  if (i === -1) return {};
  const lp = hamtaLektionsplan(s, amneId, i);
  if (lp === null) return {};
  const { id: _i, amneId: _a, lektionsIndex: _l, klar: _k, ...rest } = lp;
  void _i; void _a; void _l; void _k;
  return rest;
}

/**
 * Lägger provet på provdatum: provkortet (bokens provlektion eller ett eget) flyttas till
 * första teoripasset på eller efter provdatum. Finns inget prov skapas ett. Räcker inte
 * lektionerna fram till provet fylls passen före med repetition.
 */
export function laggProvPaDatum(s: Struktur, amneId: string, u: PlanFranUtkast, idag?: string): { utkast: PlanFranUtkast; repetition: number; efterProv: number } {
  if (u.provDatum === undefined || !DATUM.test(u.provDatum)) throw new Error('Ange ett provdatum (ÅÅÅÅ-MM-DD).');
  if (u.provDatum < u.fran) throw new Error('Provdatum ligger före startdatum.');
  const tavla = planeringstavla(s, amneId, u, idag);
  const ren = tavla.utkast;
  const teoriPass = tavla.kolumner.filter((k) => k.ko === 'teori');
  const k = teoriPass.filter((x) => x.datum! < u.provDatum!).length;
  if (!teoriPass.some((x) => x.datum! >= u.provDatum!)) throw new Error(`Det finns inget teoripass på eller efter ${u.provDatum}.`);
  const provNyckel = [...tavla.kolumner, ...tavla.rymsEj].find((x) => x.ko === 'teori' && x.lektionsTyp === 'exam')?.nyckel ?? null;
  let utkast: PlanFranUtkast = { ...ren, teori: ren.teori.filter((n) => n !== provNyckel), egna: [...ren.egna] };
  let nyckel = provNyckel;
  if (nyckel === null) {
    const fore = bokensRader(s, amneId).find((r) => r.nyckel === utkast.teori[Math.min(k, utkast.teori.length) - 1]);
    const id = `prov-${u.provDatum}`;
    utkast.egna = [...utkast.egna.filter((x) => x.id !== id), { id, rubrik: fore === undefined ? 'Prov' : `Prov kapitel ${fore.kapitel}`, typ: 'prov' }];
    nyckel = `u:${id}`;
  }
  let repetition = 0;
  while (utkast.teori.length < k) {
    repetition += 1;
    const id = `rep-${u.provDatum}-${repetition}`;
    utkast = { ...utkast, egna: [...utkast.egna, { id, rubrik: 'Repetition inför provet', typ: 'ovning' }], teori: [...utkast.teori, `u:${id}`] };
  }
  utkast = { ...utkast, teori: [...utkast.teori.slice(0, k), nyckel, ...utkast.teori.slice(k)] };
  const efter = planeringstavla(s, amneId, utkast, idag);
  return { utkast, repetition, efterProv: efter.prov?.efterProv ?? 0 };
}

// ── Sparade utkast ──

/** Sparar (eller ersätter) ett namngivet utkast. */
export function sparaUtkast(s: Struktur, amneId: string, u: PlanFranUtkast, id?: string, skapad = ''): { s: Struktur; id: string } {
  hittaAmne(s, amneId);
  const namn = u.namn.trim();
  if (namn === '') throw new Error('Ge planeringen ett namn.');
  const lista = s.planUtkast ?? [];
  if (lista.some((x) => x.amneId === amneId && x.id !== id && x.namn.trim().toLowerCase() === namn.toLowerCase())) throw new Error(`Det finns redan en planering som heter ”${namn}”.`);
  const nyId = id ?? nyttId('pu');
  const tidigare = lista.find((x) => x.id === nyId);
  const post: PlanUtkast = { ...u, namn, id: nyId, amneId, skapad: tidigare?.skapad ?? skapad };
  return { s: { ...s, planUtkast: [...lista.filter((x) => x.id !== nyId), post] }, id: nyId };
}

export function taBortUtkast(s: Struktur, id: string): Struktur {
  return { ...s, planUtkast: (s.planUtkast ?? []).filter((x) => x.id !== id) };
}

/** Ämnets sparade utkast, senast skapade först. */
export function amnetsUtkast(s: Struktur, amneId: string): PlanUtkast[] {
  return (s.planUtkast ?? []).filter((x) => x.amneId === amneId).sort((a, b) => b.skapad.localeCompare(a.skapad) || a.namn.localeCompare(b.namn, 'sv'));
}

/**
 * Ersätter ämnets planering från utkastets startdatum. Pass före startdatum behålls (också
 * ett tidigare inlagt utkasts lektioner), lektionsplanerna följer sina lektioner och
 * utkastets kortdelar (BAM, genomgång …) förs över till lektionsplanerna.
 */
export function tillampaUtkast(s: Struktur, amneId: string, utkast: PlanFranUtkast, idag?: string, tillatGenomford = false): Struktur {
  const a = hittaAmne(s, amneId);
  if (utkast.namn.trim() === '') throw new Error('Ge planeringen ett namn.');
  if (!DATUM.test(utkast.fran)) throw new Error('Ange ett startdatum (ÅÅÅÅ-MM-DD).');
  if (idag !== undefined && utkast.fran < idag) {
    if (!tillatGenomford) throw new Error('Startdatum ligger före idag — genomförda lektioner ändras aldrig. Välj idag eller senare.');
    // Del 265 · lärarens uttryckliga val: passen skrivs om från startdatumet, också de som har varit —
    // som när en genomförd lektion tas bort eller flyttas (då får hjälpfunktionerna inget "idag")
    return tillampaUtkast(s, amneId, utkast, undefined);
  }
  if (a.bokId === undefined || !s.bocker.some((b) => b.id === a.bokId)) throw new Error('Ämnet saknar bok.');
  let u = rensaUtkast(s, amneId, utkast, idag);
  // Ett tidigare inlagt utkast som börjar före: behåll dess pass fram till det nya startdatumet
  const gammalt = a.planFranUtkast;
  if (gammalt !== undefined && gammalt.fran < u.fran) {
    const plan = amnesPlanFor(s, amneId, idag, false);
    const teori: string[] = []; const labbar: string[] = [];
    for (const r of plan?.a ?? []) {
      if (r.datum === null || r.datum < gammalt.fran || r.datum >= u.fran || r.nyckel === undefined || arPass(r.nyckel)) continue;
      if (arLab(r.nyckel)) { const k = koNyckel(r.nyckel); if (k !== null) labbar.push(k); } else teori.push(r.nyckel);
    }
    const anvanda = new Set([...teori, ...labbar]);
    const egnaGamla = gammalt.egna.filter((k) => anvanda.has(`u:${k.id}`) && !u.egna.some((x) => x.id === k.id));
    u = {
      ...u, fran: gammalt.fran,
      teori: [...teori, ...u.teori.filter((n) => !anvanda.has(n))],
      labbar: [...labbar, ...u.labbar.filter((n) => !anvanda.has(n))],
      egna: [...egnaGamla, ...u.egna],
    };
  }
  const { detaljer, ...lagras } = u;
  let ut = s.planeringar.some((p) => p.amneId === amneId) ? s
    : registreraPlanering(s, { id: nyttId('pl'), amneId, bokId: a.bokId, skapad: idag ?? utkast.fran, namn: utkast.namn.trim() });
  ut = andraPlanering(ut, amneId, { planFranUtkast: { ...lagras, namn: utkast.namn.trim() } }, idag);
  // Kortdelarna → lektionsplanerna
  const efter = amnesPlanFor(ut, amneId, idag, false)?.a ?? [];
  for (const [nyckel, d] of Object.entries(detaljer ?? {})) {
    const i = efter.findIndex((r) => r.nyckel === nyckel);
    if (i === -1) continue;
    const bas: LektionsPlan = hamtaLektionsplan(ut, amneId, i) ?? { id: `lp-${amneId}-${i}`, amneId, lektionsIndex: i };
    ut = sattLektionsplan(ut, { ...bas, ...d });
  }
  return ut;
}

// ── Del 265 · Öppna ett kapitel från dess första lektion ──────────────────────────────

/** Ett kapitel som ligger i ämnets planering: när det börjar och slutar, och hur mycket som har varit. */
export interface PlanKapitel {
  nr: number;
  namn: string;
  farg: string;
  /** Datumet för kapitlets första lektion i planeringen. */
  forsta: string;
  sista: string;
  /** Antal lektioner med datum i kapitlet (laborationer oräknade). */
  lektioner: number;
  /** Hur många av dem som har varit (före idag). */
  varit: number;
}

/** Kapitlen i den ordning de ligger i planeringen, med datum — underlaget för "Öppna kapitel". */
export function kapitelIPlan(s: Struktur, amneId: string, idag?: string): PlanKapitel[] {
  const a = hittaAmne(s, amneId);
  const bok = s.bocker.find((b) => b.id === a.bokId);
  const plan = amnesPlanFor(s, amneId, idag, false);
  if (bok === undefined || plan === null) return [];
  const ut: PlanKapitel[] = [];
  for (const r of plan.a) {
    // Bokens egna lektioner avgör var kapitlet ligger — egna kort och laborationer följer med i utkastet
    if (r.datum === null || r.nyckel === undefined || arLab(r.nyckel) || arPass(r.nyckel) || r.nyckel.startsWith('u:') || r.nyckel.startsWith('er:')) continue;
    let k = ut.find((x) => x.nr === r.kapitel);
    if (k === undefined) {
      const bk = bok.kapitel.find((x) => x.nr === r.kapitel);
      if (bk === undefined) continue;
      k = { nr: r.kapitel, namn: bk.namn, farg: bk.farg, forsta: r.datum, sista: r.datum, lektioner: 0, varit: 0 };
      ut.push(k);
    }
    if (r.datum < k.forsta) k.forsta = r.datum;
    if (r.datum > k.sista) k.sista = r.datum;
    k.lektioner += 1;
    if (idag !== undefined && r.datum < idag) k.varit += 1;
  }
  return ut.sort((x, y) => x.forsta.localeCompare(y.forsta));
}

/**
 * Ett utkast som är ämnets nuvarande planering från kapitlets första lektion och framåt — också när
 * kapitlet redan har börjat. Då visas lektionerna som har varit, och de kan ändras så att de följande
 * hamnar rätt; ändringen läggs in först när läraren bekräftar (tillampaUtkast med tillatGenomford).
 */
export function utkastForKapitel(s: Struktur, amneId: string, kapitel: number, idag?: string, namn?: string): PlanFranUtkast {
  const k = kapitelIPlan(s, amneId, idag).find((x) => x.nr === kapitel);
  if (k === undefined) throw new Error(`Kapitel ${kapitel} ligger inte i planeringen.`);
  const dag = idag !== undefined && k.forsta < idag ? undefined : idag;
  return utkastFranPlan(s, amneId, k.forsta, dag, namn ?? `Kapitel ${k.nr} · ${k.namn}`);
}

/** Ett pass som har varit och som får annat innehåll om utkastet läggs in. */
export interface GenomfordAndring { datum: string; start: string; fore: string | null; efter: string | null }

/**
 * Passen som har varit (före idag) där utkastet lägger något annat än det som står i planeringen nu.
 * Tom lista = det som har varit ändras inte, fast utkastet börjar tidigare.
 */
export function genomfordaAndringar(s: Struktur, amneId: string, utkast: PlanFranUtkast, idag: string): GenomfordAndring[] {
  if (utkast.fran >= idag) return [];
  const rader = amnesPlanFor(s, amneId, idag, false)?.a ?? [];
  // Ett delkapitel på flera lektioner: skriv ut vilken del det är, annars ser raderna likadana ut
  const antal = new Map<string, number>();
  for (const r of rader) { const n = `${r.kapitel}|${r.lektion.avsnitt}`; antal.set(n, (antal.get(n) ?? 0) + 1); }
  const namn = new Map<string, string>();
  for (const r of rader) if (r.nyckel !== undefined) namn.set(r.nyckel, (antal.get(`${r.kapitel}|${r.lektion.avsnitt}`) ?? 0) > 1 ? `${r.lektion.avsnitt} · del ${r.lektion.del}` : r.lektion.avsnitt);
  const nu = new Map<string, string>();
  for (const r of rader) {
    if (r.datum === null || r.datum < utkast.fran || r.datum >= idag || r.nyckel === undefined) continue;
    nu.set(passNyckelFor(r.datum, r.start), r.nyckel);
  }
  const ut: GenomfordAndring[] = [];
  for (const k of planeringstavla(s, amneId, utkast, undefined).kolumner) {
    if (k.datum === null || k.datum >= idag) continue;
    const fore = nu.get(passNyckelFor(k.datum, k.start)) ?? null;
    const efter = k.tom || k.radNyckel === null ? null : k.radNyckel;
    if (fore === efter) continue;
    ut.push({ datum: k.datum, start: k.start ?? '', fore: fore === null ? null : namn.get(fore) ?? null, efter: efter === null ? null : namn.get(efter) ?? k.rubrik });
  }
  return ut;
}

/** Tar bort det inlagda utkastet — planeringen följer boken igen (lektionsplanerna följer med). */
export function tabortInlagtUtkast(s: Struktur, amneId: string, idag?: string): Struktur {
  const a = hittaAmne(s, amneId);
  if (a.planFranUtkast === undefined) return s;
  if (idag !== undefined && a.planFranUtkast.fran < idag) throw new Error('Utkastet har redan börjat gälla — lägg in ett nytt utkast från idag i stället.');
  const fore = amnesPlanFor(s, amneId, idag, false)?.a ?? [];
  const ren = utanUtkast(s, amneId);
  return kopplaOmLektionsplaner(ren, amneId, fore, amnesPlanFor(ren, amneId, idag, false)?.a ?? []);
}

// ── Del 161 · Följ en annan klass planering ─────────────────────────────────

export interface FoljPlanering {
  s: Struktur;
  /** Del 174 · Veckovis: lektioner som ströks (övningslektioner) för att veckorna skulle gå ihop. */
  strukna?: string[];
  /** Antal teorilektioner och laborationer som lades in från startdatum. */
  teori: number;
  labbar: number;
  /** Lektioner som inte fanns i målämnets bokföljd (extra lektioner, egna rader) och blev egna kort. */
  egnaKort: number;
  /** Lektionskort (filmer, genomgång, BAM …) som fördes över. */
  kort: number;
  varningar: string[];
}

/** Ämnen som kan följas: samma ämnesnamn, samma bok, annan klass, med planering. */
export function foljbaraAmnen(s: Struktur, amneId: string): Amne[] {
  const a = s.amnen.find((x) => x.id === amneId);
  if (a === undefined) return [];
  return s.amnen.filter((x) => x.id !== a.id && x.klassId !== a.klassId && x.namn === a.namn && x.bokId !== undefined && x.bokId === a.bokId
    && s.planeringar.some((p) => p.amneId === x.id));
}

/**
 * Låter målämnet följa källämnets planering från `fran` (standard idag): samma lektioner
 * och laborationer i samma ordning som källans kommande lektioner, med källans lektionskort
 * (filmer, genomgång, uppgifter, BAM …). Målets genomförda lektioner ändras aldrig —
 * det är utkastsmekanismen (Del 158) som lägger in följden. Lektioner som inte finns i
 * målets bokföljd (källans extra lektioner och egna rader) blir egna kort med källans
 * innehåll. Socrative-rummen följer målets klass.
 */
export interface FoljAlternativ {
  /**
   * Del 174 · Veckovis: klasserna gör samma saker samma vecka. Källans lektioner läggs på målets pass i
   * samma vecka (inte bara i samma ordning); målets egna kort (prov, diagnoser, laborationer, egna rader) och
   * provdatum ligger kvar på sina datum. Har målet färre pass en vecka stryks i första hand en övningslektion
   * (repetition/övning) — i den veckan eller nästa — annars flyttas lektionen till veckan efter. Har målet fler
   * pass fylls de med en övningslektion.
   */
  veckovis?: boolean;
  /**
   * Del 175 · Följ källan bara till och med detta datum; därefter planeras målets pass utifrån bokens
   * ordning (nästa lektion i boken som målet inte gjort) på målets eget schema. Målets fasta kort ligger kvar.
   */
  till?: string;
  /**
   * Del 175 · Tillåt startdatum före idag: genomförda lektioner skrivs om så att de stämmer med källan
   * (t.ex. när båda klasserna faktiskt gjort samma saker). Används bara på lärarens uttryckliga val.
   */
  historik?: boolean;
}

/** Måndagen i datumets vecka — nyckel för "samma vecka". */
function veckoNyckel(datum: string): string {
  const d = new Date(`${datum}T12:00:00Z`);
  const dag = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dag);
  return d.toISOString().slice(0, 10);
}

export function foljPlanering(s: Struktur, malAmneId: string, kallAmneId: string, fran: string, idagIn?: string, alternativ: FoljAlternativ = {}): FoljPlanering {
  // Historik: utan "idag" fryses inget — genomförda pass får källans innehåll
  const idag = alternativ.historik === true ? undefined : idagIn;
  const till = alternativ.till;
  if (till !== undefined && !DATUM.test(till)) throw new Error('Ange ett slutdatum (ÅÅÅÅ-MM-DD).');
  if (till !== undefined && till < fran) throw new Error('Slutdatum ligger före startdatum.');
  const mal = hittaAmne(s, malAmneId);
  const kalla = hittaAmne(s, kallAmneId);
  if (mal.id === kalla.id) throw new Error('Välj ett annat ämne att följa.');
  if (mal.bokId === undefined || mal.bokId !== kalla.bokId) throw new Error('Ämnena måste använda samma bok.');
  if (!DATUM.test(fran)) throw new Error('Ange ett startdatum (ÅÅÅÅ-MM-DD).');
  const kallPlan = amnesPlanFor(s, kallAmneId, idag, false);
  if (kallPlan === null) throw new Error('Källämnet saknar planering.');
  const klassNamn = (a: Amne) => s.klasser.find((k) => k.id === a.klassId)?.namn ?? '';
  const varningar: string[] = [];

  // Källans laborationer som saknas hos målet läggs till, så 'lab:<id>' finns
  let ut = s;
  const malLabbar = mal.laborationer ?? [];
  const saknade = (kalla.laborationer ?? []).filter((l) => !malLabbar.some((x) => x.id === l.id));
  if (saknade.length > 0) ut = { ...ut, amnen: ut.amnen.map((a) => (a.id === malAmneId ? { ...a, laborationer: [...malLabbar, ...saknade] } : a)) };

  const malRader = new Map(bokensRader(ut, malAmneId).map((r) => [r.nyckel, r]));
  const kallRader = amnesPlanFor(s, kallAmneId, idag, false)!.a;
  const kallIndex = new Map<string, number>();
  kallRader.forEach((r, i) => { if (r.nyckel !== undefined && !kallIndex.has(r.nyckel)) kallIndex.set(r.nyckel, i); });
  const malHalvklass = harLaborationsstandard(mal);

  const u: PlanFranUtkast = { namn: `Följer ${klassNamn(kalla)} · ${kalla.namn}`, fran, teori: [], labbar: [], egna: [], detaljer: {} };
  let egnaKort = 0; let kort = 0; let tappadeLabbar = 0;
  // Källans teorikort i ordning med datum och sort (för veckovis läggning)
  const kallKort: Array<{ nyckel: string; datum: string | null; typ: UtkastKort['typ'] }> = [];
  const veckovis = alternativ.veckovis === true;
  // Målets egna fasta kort från startdatum (prov, diagnoser, laborationer, egna rader) — rörs inte i veckovis läge
  const malPlan = veckovis ? (amnesPlanFor(s, malAmneId, idag, false)?.a ?? []) : [];
  const malEgna = mal.planFranUtkast?.egna ?? [];
  const fastTyp = (n: string): UtkastKort['typ'] | null => {
    if (n.startsWith('er:')) return 'annat';
    const e = malEgna.find((x) => `u:${x.id}` === n);
    return e !== undefined && e.typ !== 'lektion' && e.typ !== 'ovning' && e.foljer !== true ? e.typ : null;
  };
  const fasta = new Map<string, { nyckel: string; typ: UtkastKort['typ'] }>();
  for (const r of malPlan) {
    if (r.datum === null || r.datum < fran || r.nyckel === undefined || arLab(r.nyckel) || arPass(r.nyckel)) continue;
    const typ = fastTyp(r.nyckel);
    if (typ !== null && !fasta.has(r.datum)) fasta.set(r.datum, { nyckel: r.nyckel, typ });
  }
  const fastaNycklar = new Set([...fasta.values()].map((f) => f.nyckel));
  const malHarProv = veckovis && ([...fasta.values()].some((f) => f.typ === 'prov') || (mal.planFranUtkast?.provDatum !== undefined && mal.planFranUtkast.provDatum >= fran));
  const detaljerFor = (r: PlaneradLektion, radNyckel: string): LektionsDetaljer => {
    const i = kallIndex.get(radNyckel);
    const lp = i === undefined ? null : hamtaLektionsplan(s, kallAmneId, i);
    if (lp === null) return {};
    const { id: _i, amneId: _a, lektionsIndex: _l, klar: _k, ...rest } = lp; void _i; void _a; void _l; void _k; void r;
    return rest;
  };
  for (const r of kallRader) {
    if ((r.datum !== null && r.datum < fran) || r.nyckel === undefined || arPass(r.nyckel)) continue;
    if (till !== undefined && (r.datum === null || r.datum > till)) continue;
    if (arLab(r.nyckel)) {
      const k = koNyckel(r.nyckel);
      if (k === null) continue;
      if (!malHalvklass) { tappadeLabbar += 1; continue; }
      if (k.startsWith('u:')) {
        const eget = kalla.planFranUtkast?.egna.find((x) => `u:${x.id}` === k);
        if (eget === undefined) continue;
        u.egna.push({ ...eget }); egnaKort += 1;
      }
      u.labbar.push(k);
      const d = detaljerFor(r, r.nyckel); if (Object.keys(d).length > 0) { u.detaljer![r.nyckel] = d; kort += 1; }
      continue;
    }
    let nyckel = r.nyckel;
    if (!malRader.has(nyckel)) {
      // Extra lektion ('4:1#2'), egen rad ('er:…') eller eget kort hos källan → eget kort med källans innehåll
      const eget = kalla.planFranUtkast?.egna.find((x) => `u:${x.id}` === nyckel);
      const id = `f-${nyckel.replace(/[^a-z0-9]/gi, '-')}`;
      const typ: UtkastKort['typ'] = eget?.typ ?? (r.lektion.typ === 'exam' ? 'prov' : r.lektion.typ === 'test' ? 'diagnos' : r.lektion.typ === 'repetition' ? 'ovning' : 'lektion');
      // Veckovis: målets eget prov ligger kvar — källans provkort hoppas över
      if (malHarProv && typ === 'prov') continue;
      // Del 269: en kopia (del 3, del 4 …) behåller bokens innehåll också i klassen som följer
      u.egna.push({ id, rubrik: r.lektion.avsnitt, typ, ...(r.lektion.genomgang !== '—' ? { beskrivning: r.lektion.genomgang } : {}), ...(eget?.kopia !== undefined ? { kopia: eget.kopia } : {}) });
      egnaKort += 1;
      const bas: LektionsDetaljer = {
        ...(r.lektion.begrepp !== '—' ? { begreppText: r.lektion.begrepp } : {}),
        ...(r.lektion.sidorTeori !== '—' ? { sidorTeori: r.lektion.sidorTeori } : {}),
        ...(r.lektion.niva1 !== '—' ? { uppgNiva1: r.lektion.niva1 } : {}),
        ...(r.lektion.niva2 !== '—' ? { uppgNiva2: r.lektion.niva2 } : {}),
        ...(r.lektion.niva3 !== '—' ? { uppgNiva3: r.lektion.niva3 } : {}),
        ...(r.lektion.ex !== '—' ? { exempelRakna: r.lektion.ex } : {}),
      };
      const d = { ...bas, ...detaljerFor(r, nyckel) };
      nyckel = `u:${id}`;
      if (Object.keys(d).length > 0) { u.detaljer![nyckel] = d; kort += 1; }
      kallKort.push({ nyckel, datum: r.datum, typ });
    } else {
      if (malHarProv && r.lektion.typ === 'exam') continue;
      const d = detaljerFor(r, nyckel); if (Object.keys(d).length > 0) { u.detaljer![nyckel] = d; kort += 1; }
      kallKort.push({ nyckel, datum: r.datum, typ: r.lektion.typ === 'exam' ? 'prov' : r.lektion.typ === 'test' ? 'diagnos' : r.lektion.typ === 'repetition' ? 'ovning' : 'lektion' });
    }
  }
  const strukna: string[] = [];
  if (!veckovis) {
    u.teori = kallKort.map((k) => k.nyckel);
    if (till !== undefined) {
      const gjorda = nycklarFore(ut, malAmneId, fran, idag).teori;
      const anvanda = new Set([...gjorda, ...u.teori]);
      for (const r of bokensRader(ut, malAmneId)) if (!anvanda.has(r.nyckel)) u.teori.push(r.nyckel);
    }
  }
  else {
    // Målets pass från startdatum (teoripassen), i datumordning
    const tomt = tomtUtkast(u.namn, fran);
    const pass = planeringstavla(ut, malAmneId, tomt, idag).kolumner.filter((k) => k.ko === 'teori' && k.datum !== null);
    // Lektioner målet redan gjort före startdatum läggs inte igen (passet blir en övning i stället)
    const gjorda = nycklarFore(ut, malAmneId, fran, idag).teori;
    for (let i = kallKort.length - 1; i >= 0; i -= 1) if (gjorda.has(kallKort[i].nyckel)) kallKort.splice(i, 1);
    const rubrikFor = (n: string) => malRader.get(n)?.lektion.avsnitt ?? u.egna.find((x) => `u:${x.id}` === n)?.rubrik ?? n;
    const ko: typeof kallKort = []; let idx = 0; let vecka: string | null = null;
    const malNamn = klassNamn(mal);
    const stryk = (lista: typeof kallKort, fran0: number): boolean => {
      const i = lista.findIndex((k, j) => j >= fran0 && k.typ === 'ovning');
      if (i < 0) return false;
      strukna.push(rubrikFor(lista[i].nyckel)); lista.splice(i, 1); return true;
    };
    let bokLage = false;
    for (const p of pass) {
      if (!bokLage && till !== undefined && p.datum! > till) {
        // Efter slutdatum: fortsätt med bokens ordning — nästa lektion målet inte gjort (före startdatum eller i följden)
        bokLage = true;
        const anvanda = new Set([...gjorda, ...u.teori, ...ko.map((k) => k.nyckel), ...kallKort.slice(idx).map((k) => k.nyckel)]);
        const rest = bokensRader(ut, malAmneId).filter((r) => !anvanda.has(r.nyckel) && !fastaNycklar.has(r.nyckel))
          .map((r) => ({ nyckel: r.nyckel, datum: null, typ: (r.lektion.typ === 'exam' ? 'prov' : r.lektion.typ === 'test' ? 'diagnos' : r.lektion.typ === 'repetition' ? 'ovning' : 'lektion') as UtkastKort['typ'] }));
        kallKort.splice(idx, kallKort.length - idx, ...kallKort.slice(idx), ...rest);
      }
      const w = veckoNyckel(p.datum!);
      if (w !== vecka && !bokLage) {
        // Ny vecka: det som inte fick plats förra veckan → stryk en övningslektion (i kön, annars nästa kommande)
        for (let n = ko.length; n > 0; n -= 1) {
          if (!stryk(ko, 0) && !stryk(kallKort, idx)) {
            varningar.push(`v. ${isoVecka(vecka!)}: ${ko.length} ${ko.length === 1 ? 'lektion fick' : 'lektioner fick'} inte plats i ${malNamn} och flyttas till veckan efter.`);
            break;
          }
        }
        vecka = w;
      }
      while (idx < kallKort.length && (kallKort[idx].datum === null || veckoNyckel(kallKort[idx].datum!) <= w)) ko.push(kallKort[idx++]);
      const fast = fasta.get(p.datum!);
      if (fast !== undefined) { u.teori.push(fast.nyckel); continue; }
      const k = ko.shift();
      if (k !== undefined) u.teori.push(k.nyckel);
      else if (idx >= kallKort.length && (till === undefined || bokLage)) break;   // källan (eller boken) är slut — inga fler övningar
      else {
        const id = `ov-${p.datum}`;
        u.egna.push({ id, rubrik: 'Övning', typ: 'ovning' }); egnaKort += 1;
        u.teori.push(`u:${id}`);
      }
    }
    for (const k of [...ko, ...kallKort.slice(idx)]) u.teori.push(k.nyckel);
    // Målets egna kort som ligger kvar måste finnas i utkastet
    for (const f of fasta.values()) {
      const e = malEgna.find((x) => `u:${x.id}` === f.nyckel);
      if (e !== undefined && !u.egna.some((x) => x.id === e.id)) u.egna.push({ ...e });
    }
    if (mal.planFranUtkast?.provDatum !== undefined && mal.planFranUtkast.provDatum >= fran) u.provDatum = mal.planFranUtkast.provDatum;
    if (mal.planFranUtkast !== undefined) {
      // Målets egna laborationer från startdatum ligger kvar
      const egnaLabbar = mal.planFranUtkast.labbar.filter((n) => n.startsWith('u:'));
      if (egnaLabbar.length > 0) u.labbar = [...new Set([...egnaLabbar, ...u.labbar])];
    }
    if (strukna.length > 0) varningar.push(`${strukna.length} ${strukna.length === 1 ? 'övningslektion ströks' : 'övningslektioner ströks'} för att veckorna skulle gå ihop: ${strukna.join(', ')}.`);
  }
  if (Object.keys(u.detaljer!).length === 0) delete u.detaljer;
  if (tappadeLabbar > 0) varningar.push(`${tappadeLabbar} laborationer hoppades över — ${klassNamn(mal)} har inte laborationer på halvklasspassen.`);
  if (!veckovis && u.provDatum === undefined && kalla.planFranUtkast?.provDatum !== undefined && kalla.planFranUtkast.provDatum >= fran) u.provDatum = kalla.planFranUtkast.provDatum;
  ut = tillampaUtkast(ut, malAmneId, u, idag);
  const efter = planeringstavla(ut, malAmneId, u, idag);
  if (efter.rymsEj.length > 0) varningar.push(`${efter.rymsEj.length} lektioner ryms inte före läsårets slut i ${klassNamn(mal)}.`);
  return { s: ut, teori: u.teori.length, labbar: u.labbar.length, egnaKort, kort, varningar, ...(veckovis ? { strukna } : {}) };
}

// ── Del 183 · Kapitlet börjar ett visst datum ───────────────────────────────

export interface KapitelStart {
  s: Struktur;
  /** Lektioner som flyttades fram till startdatumet. */
  flyttade: number;
  /** Pass före startdatumet som blev övningar. */
  ovningar: number;
  /** Egna kort (prov, diagnoser, laborationer, egna rader) som ligger kvar på sina datum. */
  fasta: number;
}

/**
 * Låter kapitel `kapitel` (och allt som följer i bokens ordning) börja på `datum`, även när planen
 * redan har lagt kapitlets lektioner tidigare och markerat dem som genomförda (planen var fel, inte
 * verkligheten). Lektionerna från kapitlet och framåt som ligger före datumet flyttas fram i samma
 * ordning; de pass som blir tomma före datumet blir övningar ("Övning" — byt till det som gjordes).
 * Egna kort (prov, diagnoser, laborationer, egna rader) ligger kvar på sina datum, före och efter.
 * Genomförda pass skrivs alltså om — bara på lärarens uttryckliga val.
 */
export function kapitelBorjar(s: Struktur, amneId: string, kapitel: number, datum: string): KapitelStart {
  if (!DATUM.test(datum)) throw new Error('Ange ett datum (ÅÅÅÅ-MM-DD).');
  const a = hittaAmne(s, amneId);
  if (a.bokId === undefined) throw new Error('Ämnet saknar bok.');
  const plan = amnesPlanFor(s, amneId, undefined, false);
  if (plan === null) throw new Error('Ämnet saknar bok eller skolår.');
  const rader = plan.a.filter((r) => r.datum !== null && r.nyckel !== undefined && !arPass(r.nyckel!) && !arLab(r.nyckel!));
  const egna = a.planFranUtkast?.egna ?? [];
  const arFast = (n: string): boolean => {
    if (n.startsWith('er:')) return true;
    const e = egna.find((x) => `u:${x.id}` === n);
    return e !== undefined && e.typ !== 'lektion' && e.typ !== 'ovning';
  };
  const attFlytta = (r: PlaneradLektion) => r.datum! < datum && r.kapitel >= kapitel && !arFast(r.nyckel!);
  const forsta = rader.find(attFlytta);
  if (forsta === undefined) throw new Error(`Inga lektioner ur kapitel ${kapitel} ligger före ${datum}.`);
  const fran = forsta.datum!;
  // Kön från startdatumet: det som flyttas (i ordning) följt av allt annat som redan låg efter datumet
  const flyttas = rader.filter(attFlytta).map((r) => r.nyckel!);
  const efter = rader.filter((r) => r.datum! >= datum && !arFast(r.nyckel!) && !flyttas.includes(r.nyckel!)).map((r) => r.nyckel!);
  const ko = [...flyttas, ...efter];
  const fasta = new Map(rader.filter((r) => r.datum! >= fran && arFast(r.nyckel!)).map((r) => [r.datum!, r.nyckel!]));
  const u: PlanFranUtkast = { namn: `Kapitel ${kapitel} från ${datum}`, fran, teori: [], labbar: [...(a.planFranUtkast?.labbar ?? [])], egna: [...egna] };
  const pass = planeringstavla(s, amneId, tomtUtkast(u.namn, fran)).kolumner.filter((k) => k.ko === 'teori' && k.datum !== null);
  let ovningar = 0; let idx = 0;
  for (const p of pass) {
    const fast = fasta.get(p.datum!);
    if (fast !== undefined) { u.teori.push(fast); continue; }
    if (p.datum! < datum) {
      const id = `ov-${p.datum}`;
      u.egna.push({ id, rubrik: 'Övning', typ: 'ovning' }); u.teori.push(`u:${id}`); ovningar += 1;
      continue;
    }
    if (idx >= ko.length) break;
    u.teori.push(ko[idx++]);
  }
  for (; idx < ko.length; idx += 1) u.teori.push(ko[idx]);
  if (a.planFranUtkast?.provDatum !== undefined && a.planFranUtkast.provDatum >= fran) u.provDatum = a.planFranUtkast.provDatum;
  const ut = tillampaUtkast(s, amneId, u);
  return { s: ut, flyttade: flyttas.length, ovningar, fasta: fasta.size };
}

// ── Del 185 · Ladda ett kapitel från ett pass · ta bort en lektion ─────────────
//
// Båda bygger på utkastsmekanismen: ett utkast från startdatumet (pass före rörs aldrig) där
// lärarens fasta kort — prov, diagnoser, laborationer och egna rader — ligger kvar på sina
// datum och allt annat läggs i kö på de lediga passen. Lektionskorten följer sina lektioner.

/** Nyckeln som anger ett pass: datum + starttid (två fasta kort samma dag hålls isär). */
const passNyckelFor = (datum: string, start: string | null) => `${datum}|${start ?? ''}`;

/** Lärarens fasta kort: egna kort som inte är lektion/övning, samt egna rader ('er:'). */
function arFastKort(a: Amne, nyckel: string): boolean {
  if (nyckel.startsWith('er:')) return true;
  const e = (a.planFranUtkast?.egna ?? []).find((x) => `u:${x.id}` === nyckel);
  return e !== undefined && e.typ !== 'lektion' && e.typ !== 'ovning' && e.foljer !== true;
}

/** De fasta korten från startdatumet med sina pass (datum|start → nyckel). */
function fastaKortFran(s: Struktur, amneId: string, fran: string, idag?: string): Map<string, string> {
  const a = hittaAmne(s, amneId);
  const ut = new Map<string, string>();
  for (const r of amnesPlanFor(s, amneId, idag, false)?.a ?? []) {
    if (r.datum === null || r.datum < fran || r.nyckel === undefined || arLab(r.nyckel) || arPass(r.nyckel)) continue;
    if (arFastKort(a, r.nyckel)) ut.set(passNyckelFor(r.datum, r.start), r.nyckel);
  }
  return ut;
}

/**
 * Lägger ut teorikön på passen från startdatumet: ett fast kort på sitt pass, annars nästa ur kön.
 * När kön är slut stannar utläggningen (inga fyllnadskort); fasta kort vars pass inte finns längre
 * läggs sist så att de inte tappas.
 */
function laggUtTeori(s: Struktur, amneId: string, fran: string, ko: string[], fasta: Map<string, string>, idag?: string): string[] {
  const pass = planeringstavla(s, amneId, tomtUtkast('—', fran), idag).kolumner.filter((k) => k.ko === 'teori' && k.datum !== null);
  const teori: string[] = []; const placerade = new Set<string>();
  let idx = 0;
  for (const p of pass) {
    const fast = fasta.get(passNyckelFor(p.datum!, p.start));
    if (fast !== undefined) { teori.push(fast); placerade.add(fast); continue; }
    if (idx >= ko.length) break;
    teori.push(ko[idx++]);
  }
  for (; idx < ko.length; idx += 1) teori.push(ko[idx]);
  for (const n of fasta.values()) if (!placerade.has(n)) teori.push(n);
  return teori;
}

export interface LaddatKapitel {
  s: Struktur;
  kapitel: number;
  namn: string;
  /** Första passet kapitlet lades på (första teoripasset på eller efter startdatumet). */
  forsta: string | null;
  /** Kapitlets sista lektion. */
  sista: string | null;
  /** Lektioner ur kapitlet som lades in. */
  inlagda: number;
  /** Kommande lektioner (andra kapitel) som flyttades senare. */
  framflyttade: number;
  /** Egna prov/diagnoser/laborationer/egna rader som ligger kvar på sina datum. */
  fasta: number;
  /** Lektioner ur kapitlet som var borttagna och nu lades in igen. */
  aterinforda: number;
  /** Lektioner ur kapitlet som redan var genomförda före startdatumet (läggs inte igen). */
  hoppade: number;
  /** Lektionskort som följde med sina lektioner. */
  kort: number;
  /** Lektioner som inte ryms före läsårets slut. */
  rymsEj: number;
  /** Del 186 · Egna kopior av kapitlets lektioner (t.ex. från 'Följ planering') som togs bort — boken ersätter dem. */
  kopior: number;
  varningar: string[];
}

/**
 * Lägger in ett helt kapitel ur boken från ett startdatum (första teoripasset på eller efter det):
 * kapitlets lektioner i bokens ordning först, därefter de kommande lektioner som redan låg där
 * (de flyttas senare). Lärarens fasta kort ligger kvar på sina datum. Lektioner ur kapitlet som
 * redan är genomförda före startdatumet läggs inte igen; borttagna läggs in igen. Pass före
 * startdatumet rörs aldrig; startdatum före idag avvisas.
 */
export function laddaKapitel(s: Struktur, amneId: string, kapitel: number, fran: string, idag?: string): LaddatKapitel {
  if (!DATUM.test(fran)) throw new Error('Ange ett startdatum (ÅÅÅÅ-MM-DD).');
  if (idag !== undefined && fran < idag) throw new Error('Startdatum ligger före idag — genomförda lektioner ändras aldrig. Välj idag eller senare.');
  const a = hittaAmne(s, amneId);
  const bok = s.bocker.find((b) => b.id === a.bokId);
  if (bok === undefined) throw new Error('Ämnet saknar bok.');
  const kap = bok.kapitel.find((k) => k.nr === kapitel);
  if (kap === undefined) throw new Error(`Kapitel ${kapitel} finns inte i ${bok.titel}.`);
  // Borttagna lektioner ur kapitlet läggs in igen
  const bortMarkerade = Object.entries(a.lektionsVal ?? {}).filter(([n, v]) => v.bort === true && n.startsWith(`${kapitel}:`)).map(([n]) => n);
  let st = s;
  if (bortMarkerade.length > 0) {
    const lv = { ...(a.lektionsVal ?? {}) };
    for (const n of bortMarkerade) { const { bort: _b, ...rest } = lv[n]; void _b; if (Object.keys(rest).length === 0) delete lv[n]; else lv[n] = rest; }
    st = andraPlanering(st, amneId, { lektionsVal: lv }, idag);
  }
  const kapNycklar = bokensRader(st, amneId).filter((r) => r.kapitel === kapitel).map((r) => r.nyckel);
  if (kapNycklar.length === 0) throw new Error(`Kapitel ${kapitel} har inga lektioner att lägga in.`);
  const gjorda = nycklarFore(st, amneId, fran, idag).teori;
  const fasta = fastaKortFran(st, amneId, fran, idag);
  const fastaNycklar = new Set(fasta.values());
  const u0 = utkastFranPlan(st, amneId, fran, idag, `Kapitel ${kapitel} från ${fran}`);
  const kapKo = kapNycklar.filter((n) => !gjorda.has(n) && !fastaNycklar.has(n));
  const hoppade = kapNycklar.filter((n) => gjorda.has(n)).length;
  const kapSet = new Set(kapKo);
  // Del 186 · Egna lektions-/övningskort som är kopior av kapitlets lektioner (skapade av 'Följ planering'
  // som f-<kap>-…, eller med samma rubrik som en lektion i kapitlet) ersätts av bokens rader — annars
  // hamnar de en gång till efter kapitlet. Fasta kort (prov, diagnoser, laborationer) rörs aldrig.
  const kapRubriker = new Set(bokensRader(st, amneId).filter((r) => r.kapitel === kapitel).map((r) => r.lektion.avsnitt.trim().toLowerCase()));
  const egnaAv = new Map(u0.egna.map((k) => [`u:${k.id}`, k]));
  const arKopia = (n: string): boolean => {
    const k = egnaAv.get(n);
    if (k === undefined || fastaNycklar.has(n) || (k.typ !== 'lektion' && k.typ !== 'ovning')) return false;
    return k.id.startsWith(`f-${kapitel}-`) || kapRubriker.has(k.rubrik.trim().toLowerCase());
  };
  const kopior = u0.teori.filter(arKopia);
  const ovriga = u0.teori.filter((n) => !kapSet.has(n) && !fastaNycklar.has(n) && !arKopia(n));
  const teori = laggUtTeori(st, amneId, fran, [...kapKo, ...ovriga], fasta, idag);
  const u: PlanFranUtkast = { ...u0, teori };
  const fore = amnesPlanFor(st, amneId, idag, false)?.a ?? [];
  const kortFore = fore.filter((r) => r.datum !== null && r.datum >= fran && r.nyckel !== undefined && kapSet.has(r.nyckel) && hamtaLektionsplan(st, amneId, fore.indexOf(r)) !== null).length;
  const ut = tillampaUtkast(st, amneId, u, idag);
  const efter = amnesPlanFor(ut, amneId, idag, false)?.a ?? [];
  const kapRader = efter.filter((r) => r.nyckel !== undefined && kapSet.has(r.nyckel));
  const tavla = planeringstavla(ut, amneId, u, idag);
  const varningar: string[] = [];
  if (tavla.rymsEj.length > 0) varningar.push(`${tavla.rymsEj.length} lektioner ryms inte före läsårets slut.`);
  if (hoppade > 0) varningar.push(`${hoppade} lektioner ur kapitlet var redan genomförda före ${fran} och lades inte igen.`);
  if (bortMarkerade.length > 0) varningar.push(`${bortMarkerade.length} borttagna lektioner ur kapitlet lades in igen.`);
  if (kopior.length > 0) varningar.push(`${kopior.length} egna kopior av kapitlets lektioner togs bort (boken ersätter dem).`);
  const provDatum = a.planFranUtkast?.provDatum;
  if (provDatum !== undefined && provDatum >= fran && kapRader.some((r) => r.datum !== null && r.datum > provDatum)) varningar.push(`Kapitlets sista lektion hamnar efter provdatumet ${provDatum}.`);
  return {
    s: ut, kapitel, namn: kap.namn,
    forsta: kapRader[0]?.datum ?? null, sista: kapRader[kapRader.length - 1]?.datum ?? null,
    inlagda: kapKo.length, framflyttade: ovriga.length, fasta: fasta.size, aterinforda: bortMarkerade.length, hoppade,
    kort: kortFore, rymsEj: tavla.rymsEj.length, kopior: kopior.length, varningar,
  };
}

export interface BorttagenLektion {
  s: Struktur;
  /** Lektionens rubrik och datum. */
  rubrik: string;
  datum: string;
  /** Lektioner efter som flyttades ett pass tidigare. */
  framflyttade: number;
  /** Fasta kort som ligger kvar på sina datum. */
  fasta: number;
  /** Lektionskortet (filmer, genomgång …) som försvann med lektionen, om det fanns. */
  hadeKort: boolean;
}

export interface BorttagnaLektioner {
  s: Struktur;
  /** Lektioner som togs bort, och hur många av dem som hade varit. */
  borttagna: number;
  genomforda: number;
  /** Första borttagna lektionens datum — härifrån läggs passen om. */
  fran: string;
  /** Lektioner efter som flyttades tidigare. */
  framflyttade: number;
  /** Fasta kort som ligger kvar på sina datum. */
  fasta: number;
  /** Lektionskort som försvann med lektionerna. */
  kort: number;
}

/**
 * Del 197 · Tar bort flera lektioner på en gång: passen från den första borttagna läggs om så att de
 * följande lektionerna flyttas tidigare medan lärarens fasta kort (prov, diagnoser, laborationer,
 * egna rader) ligger kvar på sina datum. Lektioner som har varit tas bara bort med `tillatGenomford`
 * — då skrivs passen om från det datumet (som ⏩ Kapitlet börjar), bara på lärarens uttryckliga val.
 * Nycklarna märks dessutom bort i lektionsVal så att ↺ Återställ kapitlet och 📥 Ladda kapitel hittar dem.
 */
export function taBortLektioner(s: Struktur, amneId: string, nycklar: string[], idag?: string, tillatGenomford = false): BorttagnaLektioner {
  const a = hittaAmne(s, amneId);
  const plan = amnesPlanFor(s, amneId, idag, false)?.a ?? [];
  const valda = new Set(nycklar);
  const rader = plan.filter((r) => r.nyckel !== undefined && valda.has(r.nyckel) && r.datum !== null);
  if (rader.length === 0) throw new Error('Lektionen finns inte i planeringen.');
  for (const r of rader) if (arLab(r.nyckel!) || arPass(r.nyckel!)) throw new Error('Laborationer och passlektioner ändras under 🧪 Laborationer.');
  const genomforda = idag === undefined ? 0 : rader.filter((r) => r.datum! < idag).length;
  if (genomforda > 0 && !tillatGenomford) throw new Error('Lektionen har varit och kan inte tas bort — då skulle alla genomförda lektioner efter den flyttas. Ersätt innehållet i stället.');
  const fran = rader.map((r) => r.datum!).sort()[0];
  // Skrivs det förflutna om läggs passen från det datumet — då får hjälpfunktionerna inget "idag"
  const dag = idag !== undefined && fran < idag ? undefined : idag;
  const u0 = utkastFranPlan(s, amneId, fran, dag, `Utan ${rader.length === 1 ? rader[0].lektion.avsnitt : `${rader.length} lektioner`} ${fran}`);
  const fasta = fastaKortFran(s, amneId, fran, dag);
  for (const [k, n] of [...fasta]) if (valda.has(n)) fasta.delete(k);
  const fastaNycklar = new Set(fasta.values());
  const ko = u0.teori.filter((n) => !valda.has(n) && !fastaNycklar.has(n));
  const teori = laggUtTeori(s, amneId, fran, ko, fasta, dag);
  const u: PlanFranUtkast = { ...u0, teori, egna: u0.egna.filter((k) => !valda.has(`u:${k.id}`)) };
  const kort = rader.filter((r) => hamtaLektionsplan(s, amneId, plan.indexOf(r)) !== null).length;
  let ut = tillampaUtkast(s, amneId, u, dag);
  const lv = { ...(a.lektionsVal ?? {}) };
  for (const r of rader) if (!r.nyckel!.startsWith('u:') && !r.nyckel!.startsWith('er:')) lv[r.nyckel!] = { ...(lv[r.nyckel!] ?? {}), bort: true };
  ut = andraPlanering(ut, amneId, { lektionsVal: lv }, dag);
  return { s: ut, borttagna: rader.length, genomforda, fran, framflyttade: ko.length, fasta: fasta.size, kort };
}

/**
 * Tar bort en lektion ur planeringen: de följande flyttas ett pass tidigare, lärarens fasta kort
 * ligger kvar på sina datum. Egna kort tas bort ur utkastet. Genomförda lektioner tas bara bort
 * med `tillatGenomford` (Del 197). Ångra = den vanliga ångra-funktionen (strukturen före).
 */
export function taBortLektion(s: Struktur, amneId: string, nyckel: string, idag?: string, tillatGenomford = false): BorttagenLektion {
  hittaAmne(s, amneId);
  const plan = amnesPlanFor(s, amneId, idag, false)?.a ?? [];
  const rad = plan.find((r) => r.nyckel === nyckel);
  if (rad === undefined || rad.datum === null) throw new Error('Lektionen finns inte i planeringen.');
  const b = taBortLektioner(s, amneId, [nyckel], idag, tillatGenomford);
  return { s: b.s, rubrik: rad.lektion.avsnitt, datum: b.fran, framflyttade: b.framflyttade, fasta: b.fasta, hadeKort: b.kort > 0 };
}

// ── Del 200 · Lägg till en lektion efter en rad ───────────────────────────────

export interface TillagdLektion {
  s: Struktur;
  /** Nyckeln till det nya kortet ('u:…'). */
  nyckel: string;
  /** Passet den hamnade på. */
  datum: string | null;
  /** Lektioner efter som flyttades ett pass senare. */
  senarelagda: number;
  fasta: number;
}

/**
 * Lägger in nycklar (bokens rader eller egna kort) direkt efter lektionen `efterNyckel`: det som låg efter
 * flyttas ett pass senare, fasta kort ligger kvar på sina datum. Ligger passet efter raden i det förflutna
 * krävs `tillatGenomford` — passen skrivs då om därifrån.
 */
function laggInEfter(s: Struktur, amneId: string, efterNyckel: string, nycklar: string[], egna: UtkastKort[], idag?: string, tillatGenomford = false, detaljer?: Record<string, LektionsDetaljer>): TillagdLektion {
  const plan = friaDaterade(s, amneId, idag);
  const i = plan.findIndex((r) => r.nyckel === efterNyckel);
  if (i === -1) throw new Error('Lektionen finns inte i planeringen.');
  return laggInVid(s, amneId, plan, i + 1, nycklar, egna, idag, tillatGenomford, 'Passet efter lektionen har varit — bekräfta att genomförda lektioner får skrivas om.', `Efter ${efterNyckel}`, detaljer);
}

/** Planens daterade rader som går att flytta (inte laborationer eller passlektioner). */
function friaDaterade(s: Struktur, amneId: string, idag?: string): PlaneradLektion[] {
  return (amnesPlanFor(s, amneId, idag, false)?.a ?? []).filter((r) => r.datum !== null && r.nyckel !== undefined && !arPass(r.nyckel) && !arLab(r.nyckel));
}

/**
 * Lägger in nycklarna på passet där `plan[j]` ligger (j = plan.length: sist). Raden som låg där och allt efter
 * flyttas ett pass senare; fasta kort ligger kvar på sina datum.
 */
function laggInVid(s: Struktur, amneId: string, plan: PlaneradLektion[], j: number, nycklar: string[], egna: UtkastKort[], idag: string | undefined, tillatGenomford: boolean, felVarit: string, namn: string, detaljer?: Record<string, LektionsDetaljer>): TillagdLektion {
  const nasta = plan[j];
  const fran = nasta?.datum ?? plan[j - 1].datum!;
  if (idag !== undefined && fran < idag && !tillatGenomford) throw new Error(felVarit);
  const dag = idag !== undefined && fran < idag ? undefined : idag;
  const u0 = utkastFranPlan(s, amneId, fran, dag, `${namn} ${fran}`);
  const fasta = fastaKortFran(s, amneId, fran, dag);
  const fastaNycklar = new Set(fasta.values());
  const nya = new Set(nycklar);
  const fria = u0.teori.filter((n) => !fastaNycklar.has(n) && !nya.has(n));
  const ko = nasta === undefined ? [...fria, ...nycklar] : [...nycklar, ...fria];
  const teori = laggUtTeori(s, amneId, fran, ko, fasta, dag);
  const u: PlanFranUtkast = { ...u0, teori, egna: [...u0.egna, ...egna.filter((k) => !u0.egna.some((x) => x.id === k.id))], ...(detaljer !== undefined && Object.keys(detaljer).length > 0 ? { detaljer: { ...(u0.detaljer ?? {}), ...detaljer } } : {}) };
  const ut = tillampaUtkast(s, amneId, u, dag);
  const efter = amnesPlanFor(ut, amneId, idag, false)?.a ?? [];
  return { s: ut, nyckel: nycklar[0] ?? '', datum: efter.find((r) => r.nyckel === nycklar[0])?.datum ?? null, senarelagda: nasta === undefined ? 0 : fria.length, fasta: fasta.size };
}

/**
 * Lägger in en egen lektion (övning, prov, diagnos …) direkt efter lektionen `efterNyckel`: det som
 * låg efter flyttas ett pass senare, fasta kort ligger kvar på sina datum. Fungerar både med och utan
 * inlagt utkast (laggTillEgenRad syns inte under ett utkast — det här är vägen som alltid fungerar).
 * Ligger passet efter raden i det förflutna krävs `tillatGenomford`.
 */
export function laggTillLektionEfter(s: Struktur, amneId: string, efterNyckel: string, kort: { rubrik: string; typ: Exclude<UtkastKort['typ'], 'lab'>; beskrivning?: string }, idag?: string, tillatGenomford = false): TillagdLektion {
  hittaAmne(s, amneId);
  if (kort.rubrik.trim() === '') throw new Error('Ge lektionen en rubrik.');
  const id = nyttId('eg');
  const egen: UtkastKort = { id, rubrik: kort.rubrik.trim(), typ: kort.typ, ...(kort.beskrivning !== undefined && kort.beskrivning.trim() !== '' ? { beskrivning: kort.beskrivning.trim() } : {}) };
  return laggInEfter(s, amneId, efterNyckel, [`u:${id}`], [egen], idag, tillatGenomford);
}

/**
 * Del 266 · Lägger in ett moment (en egen lektion) **på passet där lektionen `paNyckel` ligger**: den lektionen
 * och allt efter flyttas ett pass senare, fasta kort ligger kvar på sina datum. Det är så en lektion som har
 * varit rättas när passet blev något annat än planerat — då hamnar de kommande lektionerna rätt. Har passet
 * varit krävs `tillatGenomford`.
 */
export function laggTillLektionPa(s: Struktur, amneId: string, paNyckel: string, kort: { rubrik: string; typ: Exclude<UtkastKort['typ'], 'lab'>; beskrivning?: string }, idag?: string, tillatGenomford = false): TillagdLektion {
  hittaAmne(s, amneId);
  if (kort.rubrik.trim() === '') throw new Error('Ge momentet en rubrik.');
  const plan = friaDaterade(s, amneId, idag);
  const i = plan.findIndex((r) => r.nyckel === paNyckel);
  if (i === -1) throw new Error('Lektionen finns inte i planeringen.');
  const id = nyttId('eg');
  const egen: UtkastKort = { id, rubrik: kort.rubrik.trim(), typ: kort.typ, ...(kort.beskrivning !== undefined && kort.beskrivning.trim() !== '' ? { beskrivning: kort.beskrivning.trim() } : {}) };
  return laggInVid(s, amneId, plan, i, [`u:${id}`], [egen], idag, tillatGenomford, 'Passet har varit — bekräfta att genomförda lektioner får skrivas om.', `På ${paNyckel}`);
}

// ── Del 267 · Kopiera en lektion och klistra in den som en ny del ───────────────

/** En kopierad lektion: innehållet som det såg ut när den kopierades (en ögonblicksbild, inte en länk). */
export interface LektionsKopia {
  /** Boken lektionen kommer ur — kopian får bokens innehåll bara i ämnen med samma bok. */
  bokId: string | null;
  kapitel: number;
  /** Bokens lektions-id; null för egna lektioner (de kopieras med rubrik och beskrivning). */
  lektionId: number | null;
  rubrik: string;
  /** Delen som kopierades. */
  del: number;
  typ: Exclude<UtkastKort['typ'], 'lab'>;
  beskrivning?: string;
  /** Lektionskortet (genomgång, filmer, BAM …) — följer med kopian. */
  detaljer?: LektionsDetaljer;
  /** Del 268 · Sätts när lektionen klipps ut: avklarad-krysset följer med en flyttad lektion (men inte med en kopia). */
  klar?: boolean;
}

const TYP_UR_LEKTION: Record<string, Exclude<UtkastKort['typ'], 'lab'>> = { exam: 'prov', test: 'diagnos', repetition: 'ovning' };

/** Kopierar lektionen `nyckel` ur ämnets planering: bokens lektion (eller den egna rubriken) och lektionskortet. Ändrar ingenting. */
export function kopieraLektion(s: Struktur, amneId: string, nyckel: string, idag?: string): LektionsKopia {
  const a = hittaAmne(s, amneId);
  const plan = amnesPlanFor(s, amneId, idag, false)?.a ?? [];
  const i = plan.findIndex((r) => r.nyckel === nyckel);
  if (i === -1) throw new Error('Lektionen finns inte i planeringen.');
  const r = plan[i];
  if (arLab(nyckel) || arPass(nyckel)) throw new Error('Laborationer och schemalagda aktiviteter kopieras inte här.');
  const bok = s.bocker.find((b) => b.id === a.bokId);
  const iBoken = bok !== undefined && r.lektion.id > 0 && !nyckel.startsWith('er:') && bokLektioner(bok).some((x) => x.kapitel === r.kapitel && x.lektion.id === r.lektion.id && x.lektion.avsnitt === r.lektion.avsnitt);
  const lp = hamtaLektionsplan(s, amneId, i);
  let detaljer: LektionsDetaljer | undefined;
  if (lp !== null) {
    const { id: _i, amneId: _a, lektionsIndex: _l, klar: _k, ...rest } = lp; void _i; void _a; void _l; void _k;
    if (Object.keys(rest).length > 0) detaljer = rest;
  }
  return {
    bokId: a.bokId ?? null, kapitel: r.kapitel, lektionId: iBoken ? r.lektion.id : null, rubrik: r.lektion.avsnitt, del: r.lektion.del,
    typ: TYP_UR_LEKTION[r.lektion.typ] ?? 'lektion',
    ...(!iBoken && r.lektion.genomgang !== '—' && r.lektion.genomgang !== '' ? { beskrivning: r.lektion.genomgang } : {}),
    ...(detaljer !== undefined ? { detaljer } : {}),
  };
}

export interface InklistradLektion extends TillagdLektion {
  rubrik: string;
  /** Delnumret kopian fick (null = en egen lektion utan del). */
  del: number | null;
  /** Lektionskortet följde med. */
  medKort: boolean;
}

/** Delnumret en kopia får i ämnets planering: ett mer än den högsta delen av samma avsnitt (null = ingen bokkopia här). */
export function nastaDelFor(s: Struktur, amneId: string, kopia: LektionsKopia, idag?: string): number | null {
  const a = hittaAmne(s, amneId);
  const bok = s.bocker.find((b) => b.id === a.bokId);
  if (kopia.lektionId === null || bok === undefined || kopia.bokId !== bok.id || !bokLektioner(bok).some((x) => x.kapitel === kopia.kapitel && x.lektion.id === kopia.lektionId)) return null;
  const delar = (amnesPlanFor(s, amneId, idag, false)?.a ?? []).filter((r) => r.kapitel === kopia.kapitel && r.lektion.avsnitt === kopia.rubrik).map((r) => r.lektion.del);
  // Del 268: är kopians eget delnummer ledigt (lektionen är urklippt eller borttagen) behåller den det
  return !delar.includes(kopia.del) ? kopia.del : Math.max(...delar) + 1;
}

/**
 * Klistrar in en kopierad lektion direkt efter lektionen `efterNyckel`: det som låg efter flyttas ett pass
 * senare, fasta kort ligger kvar på sina datum. I ett ämne med samma bok blir kopian **nästa del** av
 * avsnittet (del 3, del 4 …) med bokens innehåll; annars en egen lektion med samma rubrik. Lektionskortet
 * följer med. Ligger passet efter raden i det förflutna krävs `tillatGenomford`.
 */
export function klistraInLektion(s: Struktur, amneId: string, efterNyckel: string, kopia: LektionsKopia, idag?: string, tillatGenomford = false): InklistradLektion {
  hittaAmne(s, amneId);
  if (kopia.rubrik.trim() === '') throw new Error('Kopian saknar rubrik.');
  const del = nastaDelFor(s, amneId, kopia, idag);
  const id = nyttId('eg');
  const egen: UtkastKort = {
    id, rubrik: kopia.rubrik.trim(), typ: kopia.typ,
    ...(del === null && kopia.beskrivning !== undefined && kopia.beskrivning.trim() !== '' ? { beskrivning: kopia.beskrivning.trim() } : {}),
    ...(del !== null ? { kopia: { kapitel: kopia.kapitel, lektionId: kopia.lektionId!, del } } : {}),
  };
  const nyckel = `u:${id}`;
  const r = laggInEfter(s, amneId, efterNyckel, [nyckel], [egen], idag, tillatGenomford, kopia.detaljer !== undefined ? { [nyckel]: kopia.detaljer } : undefined);
  let ut = r.s;
  if (kopia.klar === true) {
    // En urklippt lektion som var avklarad är det fortfarande där den klistras in
    const i = (amnesPlanFor(ut, amneId, idag, false)?.a ?? []).findIndex((x) => x.nyckel === nyckel);
    if (i !== -1) ut = sattLektionsplan(ut, { ...(hamtaLektionsplan(ut, amneId, i) ?? { id: nyttId('lp'), amneId, lektionsIndex: i }), klar: true });
  }
  return { ...r, s: ut, rubrik: egen.rubrik, del, medKort: kopia.detaljer !== undefined };
}

// ── Del 268 · Flera lektioner i urklippet, klipp ut, och antal lektioner på ett avsnitt ─────────

export interface InklistradeLektioner { s: Struktur; lektioner: Array<{ rubrik: string; del: number | null; datum: string | null }>; senarelagda: number }

/** Klistrar in flera kopierade lektioner i följd efter lektionen `efterNyckel` — i den ordning de kopierades. */
export function klistraInLektioner(s: Struktur, amneId: string, efterNyckel: string, kopior: LektionsKopia[], idag?: string, tillatGenomford = false): InklistradeLektioner {
  if (kopior.length === 0) throw new Error('Urklippet är tomt.');
  let ut = s; let efter = efterNyckel; let senarelagda = 0;
  const nycklar: Array<{ nyckel: string; rubrik: string; del: number | null }> = [];
  for (const k of kopior) {
    const r = klistraInLektion(ut, amneId, efter, k, idag, tillatGenomford);
    ut = r.s; efter = r.nyckel; senarelagda = Math.max(senarelagda, r.senarelagda - nycklar.length);
    nycklar.push({ nyckel: r.nyckel, rubrik: r.rubrik, del: r.del });
  }
  const plan = amnesPlanFor(ut, amneId, idag, false)?.a ?? [];
  return { s: ut, senarelagda, lektioner: nycklar.map((n) => ({ rubrik: n.rubrik, del: n.del, datum: plan.find((r) => r.nyckel === n.nyckel)?.datum ?? null })) };
}

export interface UrklipptaLektioner { s: Struktur; kopior: LektionsKopia[]; fran: string; framflyttade: number }

/**
 * Klipper ut lektioner: de kopieras (med lektionskort och avklarad-kryss) och tas bort ur planeringen, så att
 * lektionerna efter flyttas tidigare. Klistras de in igen behåller de sina delnummer. Lektioner som har varit
 * klipps bara ut med `tillatGenomford`.
 */
export function klippUtLektioner(s: Struktur, amneId: string, nycklar: string[], idag?: string, tillatGenomford = false): UrklipptaLektioner {
  const plan = amnesPlanFor(s, amneId, idag, false)?.a ?? [];
  const valda = new Set(nycklar);
  const rader = plan.map((r, i) => ({ r, i })).filter((x) => x.r.nyckel !== undefined && valda.has(x.r.nyckel));
  if (rader.length === 0) throw new Error('Välj minst en lektion att klippa ut.');
  const kopior = rader.map((x) => ({ ...kopieraLektion(s, amneId, x.r.nyckel!, idag), ...(hamtaLektionsplan(s, amneId, x.i)?.klar === true ? { klar: true } : {}) }));
  const b = taBortLektioner(s, amneId, rader.map((x) => x.r.nyckel!), idag, tillatGenomford);
  return { s: b.s, kopior, fran: b.fran, framflyttade: b.framflyttade };
}

/** Flest lektioner ett avsnitt kan ha. */
export const MAX_LEKTIONER_PA_AVSNITT = 8;

export interface AvsnittetsLektioner {
  kapitel: number;
  avsnitt: string;
  /** Avsnittets lektioner i planeringen, i ordning. */
  nycklar: string[];
  antal: number;
  /** Hur många av dem som har varit. */
  genomforda: number;
}

/** Avsnittet (delkapitlet) som lektionen `nyckel` hör till, och dess lektioner i planeringen. */
export function avsnittetsLektioner(s: Struktur, amneId: string, nyckel: string, idag?: string): AvsnittetsLektioner {
  const plan = friaDaterade(s, amneId, idag);
  const rad = plan.find((r) => r.nyckel === nyckel);
  if (rad === undefined) throw new Error('Lektionen finns inte i planeringen.');
  const rader = plan.filter((r) => r.kapitel === rad.kapitel && r.lektion.avsnitt === rad.lektion.avsnitt);
  return { kapitel: rad.kapitel, avsnitt: rad.lektion.avsnitt, nycklar: rader.map((r) => r.nyckel!), antal: rader.length, genomforda: idag === undefined ? 0 : rader.filter((r) => r.datum! < idag).length };
}

export interface AndratAntal { s: Struktur; avsnitt: string; fore: number; efter: number }

/**
 * Sätter hur många lektioner avsnittet har (1–8) — också när avsnittet har börjat eller är klart.
 * **Fler**: nya delar läggs direkt efter avsnittets sista lektion (bokens del om boken har en, annars en kopia av
 * sista delen utan lektionskort) och lektionerna efter flyttas senare. **Färre**: avsnittets sista lektioner tas
 * bort och lektionerna efter flyttas tidigare. Berörs pass som har varit krävs `tillatGenomford`.
 */
export function sattAntalPaAvsnitt(s: Struktur, amneId: string, nyckel: string, antal: number, idag?: string, tillatGenomford = false): AndratAntal {
  const a = hittaAmne(s, amneId);
  const nu = avsnittetsLektioner(s, amneId, nyckel, idag);
  const n = Math.round(antal);
  if (!(n >= 1 && n <= MAX_LEKTIONER_PA_AVSNITT)) throw new Error(`Ett avsnitt kan ha 1–${MAX_LEKTIONER_PA_AVSNITT} lektioner. Ta bort avsnittets lektioner med 🗑 om det inte ska vara med.`);
  if (n === nu.antal) return { s, avsnitt: nu.avsnitt, fore: nu.antal, efter: n };
  if (n < nu.antal) {
    const bort = nu.nycklar.slice(n);
    return { s: taBortLektioner(s, amneId, bort, idag, tillatGenomford).s, avsnitt: nu.avsnitt, fore: nu.antal, efter: n };
  }
  const bok = s.bocker.find((b) => b.id === a.bokId);
  let ut = s; let sista = nu.nycklar[nu.nycklar.length - 1];
  for (let j = nu.antal; j < n; j += 1) {
    const { detaljer: _d, ...kopia } = kopieraLektion(ut, amneId, sista, idag); void _d;
    const del = nastaDelFor(ut, amneId, kopia, idag);
    // Har boken en egen lektion för den delen (t.ex. del 2 som togs bort tidigare) används den
    const bokens = del === null || bok === undefined ? undefined : bokLektioner(bok).find((x) => x.kapitel === kopia.kapitel && x.lektion.avsnitt === kopia.rubrik && x.lektion.del === del);
    const r = klistraInLektion(ut, amneId, sista, bokens === undefined ? kopia : { ...kopia, lektionId: bokens.lektion.id }, idag, tillatGenomford);
    ut = r.s; sista = r.nyckel;
  }
  return { s: ut, avsnitt: nu.avsnitt, fore: nu.antal, efter: n };
}

/**
 * Del 268 · Samma ändring i ett utkast på Planeringstavlan: avsnittet som kortet `koNyckel` hör till får `antal`
 * lektioner. Fler läggs direkt efter avsnittets sista kort, färre tar bort de sista korten ur utkastet.
 * Planeringen ändras först när utkastet läggs in.
 */
export function sattAntalIUtkast(s: Struktur, amneId: string, utkast: PlanFranUtkast, koNyckel: string, antal: number, idag?: string): PlanFranUtkast {
  const a = hittaAmne(s, amneId);
  const n = Math.round(antal);
  if (!(n >= 1 && n <= MAX_LEKTIONER_PA_AVSNITT)) throw new Error(`Ett avsnitt kan ha 1–${MAX_LEKTIONER_PA_AVSNITT} lektioner. Ta bort avsnittets kort med 🗑 om det inte ska vara med.`);
  const u0 = rensaUtkast(s, amneId, utkast, idag);
  const plan = (amnesPlanFor(medUtkast(s, amneId, u0), amneId, idag, false)?.a ?? []).filter((r) => r.nyckel !== undefined);
  const iKo = new Set(u0.teori);
  const rad = plan.find((r) => koNyckel === r.nyckel! && iKo.has(koNyckel));
  if (rad === undefined) throw new Error('Kortet finns inte i utkastet.');
  const avsnittet = plan.filter((r) => r.kapitel === rad.kapitel && r.lektion.avsnitt === rad.lektion.avsnitt && !arLab(r.nyckel!) && !arPass(r.nyckel!));
  const samma = avsnittet.filter((r) => iKo.has(r.nyckel!)).sort((x, y) => u0.teori.indexOf(x.nyckel!) - u0.teori.indexOf(y.nyckel!));
  // Avsnittets lektioner före utkastets startdatum räknas med i antalet, men ändras inte av utkastet
  const fore = avsnittet.filter((r) => !iKo.has(r.nyckel!) && r.datum !== null && r.datum < u0.fran);
  if (n < fore.length) throw new Error(`${fore.length} av avsnittets lektioner ligger före utkastets startdatum. Öppna kapitlet från första lektionen för att ändra dem.`);
  const mal = n - fore.length;
  if (mal === samma.length) return utkast;
  if (mal < samma.length) return samma.slice(mal).reduce((u, r) => taBortUrUtkast(u, r.nyckel!), u0);
  const bok = s.bocker.find((b) => b.id === a.bokId);
  const iBoken = bok === undefined ? [] : bokLektioner(bok);
  const sista = samma[samma.length - 1];
  const delar = [...fore, ...samma].map((r) => r.lektion.del);
  let ut = u0; let efter = sista.nyckel!;
  for (let j = samma.length; j < mal; j += 1) {
    const del = Math.max(...delar) + 1; delar.push(del);
    const bokens = iBoken.find((x) => x.kapitel === sista.kapitel && x.lektion.avsnitt === sista.lektion.avsnitt && x.lektion.del === del)
      ?? (sista.lektion.id > 0 ? iBoken.find((x) => x.kapitel === sista.kapitel && x.lektion.id === sista.lektion.id && x.lektion.avsnitt === sista.lektion.avsnitt) : undefined);
    const r = nyttKortIUtkast(ut, {
      rubrik: sista.lektion.avsnitt, typ: TYP_UR_LEKTION[sista.lektion.typ] ?? 'lektion',
      ...(bokens !== undefined ? { kopia: { kapitel: sista.kapitel, lektionId: bokens.lektion.id, del } } : sista.lektion.genomgang !== '—' && sista.lektion.genomgang !== '' ? { beskrivning: sista.lektion.genomgang } : {}),
    }, 'teori', ut.teori.indexOf(efter) + 1);
    ut = r.utkast; efter = r.nyckel;
  }
  return ut;
}

/**
 * Del 202 · Flyttar en lektion så att den hamnar direkt efter `efterNyckel` (null = först bland passen
 * från den tidigaste berörda lektionen). De andra lektionerna behåller sin inbördes ordning, fasta
 * kort ligger kvar på sina datum. Berörs genomförda pass krävs `tillatGenomford`.
 */
export function flyttaLektionEfter(s: Struktur, amneId: string, nyckel: string, efterNyckel: string | null, idag?: string, tillatGenomford = false): { s: Struktur; fran: string; datum: string | null } {
  hittaAmne(s, amneId);
  if (nyckel === efterNyckel) throw new Error('Lektionen ligger redan där.');
  const plan = (amnesPlanFor(s, amneId, idag, false)?.a ?? []).filter((r) => r.datum !== null && r.nyckel !== undefined && !arPass(r.nyckel) && !arLab(r.nyckel));
  const i = plan.findIndex((r) => r.nyckel === nyckel);
  if (i === -1) throw new Error('Lektionen finns inte i planeringen.');
  const j = efterNyckel === null ? -1 : plan.findIndex((r) => r.nyckel === efterNyckel);
  if (efterNyckel !== null && j === -1) throw new Error('Lektionen att lägga efter finns inte i planeringen.');
  if (j === i - 1) return { s, fran: plan[i].datum!, datum: plan[i].datum };   // redan på plats
  const forstaBerord = Math.min(i, j + 1);
  const fran = plan[forstaBerord].datum!;
  if (idag !== undefined && fran < idag && !tillatGenomford) throw new Error('Flytten berör pass som har varit — bekräfta att genomförda lektioner får skrivas om.');
  const dag = idag !== undefined && fran < idag ? undefined : idag;
  const u0 = utkastFranPlan(s, amneId, fran, dag, `Flytt ${fran}`);
  const fasta = fastaKortFran(s, amneId, fran, dag);
  const fastaNycklar = new Set(fasta.values());
  // Den nya ordningen bland de fria korten från startpasset: som nu, men med lektionen efter målet
  const fria = u0.teori.filter((n) => !fastaNycklar.has(n) && n !== nyckel);
  const malIdx = efterNyckel === null ? -1 : fria.indexOf(efterNyckel);
  const ko = efterNyckel !== null && malIdx === -1 ? [nyckel, ...fria] : [...fria.slice(0, malIdx + 1), nyckel, ...fria.slice(malIdx + 1)];
  const teori = laggUtTeori(s, amneId, fran, ko, fasta, dag);
  const ut = tillampaUtkast(s, amneId, { ...u0, teori }, dag);
  const efter = amnesPlanFor(ut, amneId, idag, false)?.a ?? [];
  return { s: ut, fran, datum: efter.find((r) => r.nyckel === nyckel)?.datum ?? null };
}

// ── Del 259 · Dra och släpp: korten byter plats, också prov och diagnoser ─────────────────────────
//
// flyttaLektionEfter (Del 202) låter fasta kort ligga kvar på sina datum och de fria flyta runt dem. Det
// räcker inte när läraren drar ett kort förbi en diagnos eller drar själva diagnosen: då ska korten byta
// plats som de ligger på raden. Här flyttas korten positionsvis — bara passen mellan gammal och ny plats
// berörs, och varje kort där hamnar ett pass tidigare eller senare. Flyttas ett prov eller en diagnos med
// talas det om, så att gränssnittet kan fråga först.

/** Ett prov, en diagnos eller ett annat fast kort som fick ett nytt datum av en flytt. */
export interface FlyttatFastKort { nyckel: string; rubrik: string; fran: string | null; till: string | null }
export interface FlyttadeKort {
  s: Struktur;
  /** Första passet som berörs (null = korten låg redan där). */
  fran: string | null;
  /** Antal lektioner som fick ett nytt datum. */
  andrade: number;
  /** Prov, diagnoser och andra fasta kort — utöver de flyttade — som fick ett nytt datum. */
  flyttadeFasta: FlyttatFastKort[];
}

/** Planens daterade teorilektioner i ordning (utan laborationer och tomma pass). */
function dateradeKort(s: Struktur, amneId: string, idag?: string): PlaneradLektion[] {
  return (amnesPlanFor(s, amneId, idag, false)?.a ?? []).filter((r) => r.datum !== null && r.nyckel !== undefined && !arPass(r.nyckel) && !arLab(r.nyckel));
}

/**
 * Flyttar ett eller flera kort så att de hamnar direkt efter `efterNyckel` (null = först), i sin inbördes
 * ordning. Korten emellan flyttas ett pass; allt före och efter ligger kvar. Fungerar för alla kort — också
 * prov, diagnoser och egna rader. Berörs pass som har varit krävs `tillatGenomford`.
 */
export function flyttaKortTill(s: Struktur, amneId: string, nycklar: string[], efterNyckel: string | null, idag?: string, tillatGenomford = false): FlyttadeKort {
  const a = hittaAmne(s, amneId);
  const fore = dateradeKort(s, amneId, idag);
  const P = fore.map((r) => r.nyckel!);
  const flyttas = new Set(nycklar);
  const M = P.filter((n) => flyttas.has(n));
  if (M.length === 0) throw new Error('Lektionen finns inte i planeringen.');
  if (efterNyckel !== null && flyttas.has(efterNyckel)) throw new Error('Lektionen ligger redan där.');
  const O = P.filter((n) => !flyttas.has(n));
  const j = efterNyckel === null ? -1 : O.indexOf(efterNyckel);
  if (efterNyckel !== null && j === -1) throw new Error('Lektionen att lägga efter finns inte i planeringen.');
  const Q = [...O.slice(0, j + 1), ...M, ...O.slice(j + 1)];
  const d = P.findIndex((n, i) => n !== Q[i]);
  if (d === -1) return { s, fran: null, andrade: 0, flyttadeFasta: [] };
  const fran = fore[d].datum!;
  if (idag !== undefined && fran < idag && !tillatGenomford) throw new Error('Flytten berör pass som har varit — bekräfta att genomförda lektioner får skrivas om.');
  const dag = idag !== undefined && fran < idag ? undefined : idag;
  const u0 = utkastFranPlan(s, amneId, fran, dag, `Flytt ${fran}`);
  // Utkastet börjar vid dagens första pass: ta den nya ordningen därifrån, och behåll det som ligger efter läsårets slut
  const d0 = fore.findIndex((r) => r.datum! >= fran);
  const kvar = new Set(u0.teori);
  const iPlan = new Set(P);
  const teori = [...Q.slice(d0).filter((n) => kvar.has(n)), ...u0.teori.filter((n) => !iPlan.has(n))];
  const ut = tillampaUtkast(s, amneId, { ...u0, teori }, dag);
  const efter = new Map(dateradeKort(ut, amneId, idag).map((r) => [r.nyckel!, r.datum]));
  const andrade = fore.filter((r) => efter.get(r.nyckel!) !== r.datum).length;
  const flyttadeFasta = fore
    .filter((r) => !flyttas.has(r.nyckel!) && (arFastKort(a, r.nyckel!) || r.lektion.typ === 'exam' || r.lektion.typ === 'test') && (efter.get(r.nyckel!) ?? null) !== r.datum)
    .map((r) => ({ nyckel: r.nyckel!, rubrik: r.lektion.avsnitt, fran: r.datum, till: efter.get(r.nyckel!) ?? null }));
  return { s: ut, fran, andrade, flyttadeFasta };
}

/**
 * Flyttar ett helt avsnitt (ett delkapitels lektioner, eller ett enstaka kort) till höger om ett annat avsnitt —
 * så som rutorna dras i "Vägen till provet".
 *
 *  - Åt vänster: avsnittet läggs direkt efter målets sista lektion.
 *  - Åt höger: ligger en del av avsnittet redan efter målet samlas hela avsnittet där (lektionerna före målet
 *    hoppar över och ställer sig före sin första lektion efter målet); annars direkt efter målets sista lektion.
 */
export function flyttaAvsnittEfter(s: Struktur, amneId: string, nycklar: string[], malNycklar: string[], idag?: string, tillatGenomford = false): FlyttadeKort {
  hittaAmne(s, amneId);
  const P = dateradeKort(s, amneId, idag).map((r) => r.nyckel!);
  const plats = new Map(P.map((n, i) => [n, i]));
  const flyttas = new Set(nycklar);
  const M = P.filter((n) => flyttas.has(n));
  const T = malNycklar.filter((n) => plats.has(n) && !flyttas.has(n));
  if (M.length === 0) throw new Error('Avsnittet har inga daterade lektioner att flytta.');
  if (T.length === 0) throw new Error('Avsnittet att lägga efter har inga daterade lektioner.');
  const sistaT = Math.max(...T.map((n) => plats.get(n)!));
  const forstaT = Math.min(...T.map((n) => plats.get(n)!));
  let efter = P[sistaT];
  if (plats.get(M[0])! < forstaT) {
    const redanEfter = M.find((n) => plats.get(n)! > sistaT);
    if (redanEfter !== undefined) efter = P.slice(0, plats.get(redanEfter)!).filter((n) => !flyttas.has(n)).pop() ?? efter;
  }
  return flyttaKortTill(s, amneId, M, efter, idag, tillatGenomford);
}

// ── Del 259 · En egen rad syns också när en inlagd planering styr ─────────────────────────────────

/** Lägger in nycklar ur bokens följd som saknas i planen — var och en efter sin föregångare i följden. */
function laggInSaknade(s: Struktur, amneId: string, nycklar: string[], idag?: string): Struktur {
  const rader = bokensRader(s, amneId);
  let ut = s;
  for (const n of nycklar) {
    const iPlan = new Set((amnesPlanFor(ut, amneId, idag, false)?.a ?? []).map((r) => r.nyckel));
    if (iPlan.has(n)) continue;
    const pos = rader.findIndex((r) => r.nyckel === n);
    if (pos === -1) continue;
    const foregangare = [...rader.slice(0, pos)].reverse().find((r) => iPlan.has(r.nyckel));
    if (foregangare === undefined) continue;
    try { ut = laggInEfter(ut, amneId, foregangare.nyckel, [n], [], idag, true).s; } catch { /* ryms inte — lämnas */ }
  }
  return ut;
}

/**
 * Egna rader (prov, diagnos, övning) som finns i ämnet men inte syns i planeringen. Det händer när en inlagd
 * planering styr (t.ex. efter Följ en annan klass planering): den visar bara de lektioner den känner till.
 */
export function osynligaEgnaRader(s: Struktur, amneId: string, idag?: string): EgenRad[] {
  const a = hittaAmne(s, amneId);
  if (a.planFranUtkast === undefined || (a.egnaRader ?? []).length === 0) return [];
  const iPlan = new Set((amnesPlanFor(s, amneId, idag, false)?.a ?? []).map((r) => r.nyckel));
  return (a.egnaRader ?? []).filter((r) => !iPlan.has(`er:${r.id}`));
}

/** Lägger in en egen rad som inte syns i planeringen — efter sin föregångare i bokens följd. */
export function laggInEgenRadIPlan(s: Struktur, amneId: string, radId: string, idag?: string): Struktur {
  return laggInSaknade(s, amneId, [`er:${radId}`], idag);
}

/** Lägger till en egen rad (prov, diagnos, övning …) — syns också när en inlagd planering styr. */
export function laggTillEgenRadIPlan(s: Struktur, amneId: string, rad: EgenRad, idag?: string): Struktur {
  return laggInSaknade(laggTillEgenRad(s, amneId, rad, idag), amneId, [`er:${rad.id}`], idag);
}

/**
 * Del 200 · Rader som en inställning gav upphov till (fler lektioner på ett delkapitel) läggs in i ett
 * inlagt utkast — annars syns de inte, eftersom utkastet bara visar de nycklar det känner till. Varje ny
 * nyckel hamnar efter sin föregångare i bokens följd (sista lektionen på delkapitlet).
 */
function synkaNyaRader(fore: Struktur, efter: Struktur, amneId: string, idag?: string): Struktur {
  const a = hittaAmne(efter, amneId);
  if (a.planFranUtkast === undefined) return efter;
  const gamla = new Set(bokensRader(fore, amneId).map((r) => r.nyckel));
  const rader = bokensRader(efter, amneId);
  const nya = rader.filter((r) => !gamla.has(r.nyckel)).map((r) => r.nyckel);
  if (nya.length === 0) return efter;
  let ut = efter;
  for (const n of nya) {
    const iPlan = new Set((amnesPlanFor(ut, amneId, idag, false)?.a ?? []).map((r) => r.nyckel));
    if (iPlan.has(n)) continue;   // låg redan i den frysta delen
    const pos = rader.findIndex((r) => r.nyckel === n);
    const fore = [...rader.slice(0, pos)].reverse().find((r) => iPlan.has(r.nyckel));
    if (fore === undefined) continue;
    try { ut = laggInEfter(ut, amneId, fore.nyckel, [n], [], idag, true).s; } catch { /* ryms inte — lämnas */ }
  }
  return ut;
}

/** Antal lektioner (1–4) på ett delkapitel — fungerar även när ett utkast är inlagt. */
export function sattAntalLektionerIPlan(s: Struktur, amneId: string, grupp: string, antal: number | null, idag?: string): Struktur {
  return synkaNyaRader(s, sattAntalLektioner(s, amneId, grupp, antal, idag), amneId, idag);
}

/** Ämnets inställning 'lektioner per delkapitel' — fungerar även när ett utkast är inlagt. */
export function sattLektionerPerDelkapitelIPlan(s: Struktur, amneId: string, antal: number, fran?: string, idag?: string): Struktur {
  return synkaNyaRader(s, sattLektionerPerDelkapitel(s, amneId, antal, fran, idag), amneId, idag);
}

// ── Del 197 · Avsluta ett kapitel efter ett visst delkapitel ─────────────────

const kodTal = (kod: string): number => Number(kod.split('.')[1]);

/** Bokens lektioner (inklusive extra lektioner) i kapitlet som ligger efter delkapitlet `efterKod`, i bokens ordning. */
function lektionerEfterDelkapitel(s: Struktur, amneId: string, efterKod: string): Array<{ nyckel: string; kod: string }> {
  const a = hittaAmne(s, amneId);
  const bok = s.bocker.find((b) => b.id === a.bokId);
  if (bok === undefined) throw new Error('Ämnet saknar bok.');
  const kap = Number(efterKod.split('.')[0]);
  const grans = kodTal(efterKod);
  return planeringsRader(bok, { ...a, lektionsVal: undefined, planFranUtkast: undefined })
    .filter((r) => r.kapitel === kap && !r.nyckel.startsWith('er:'))
    .map((r) => ({ nyckel: r.nyckel, kod: delkapitelKod(r.lektion.avsnitt) }))
    .filter((x): x is { nyckel: string; kod: string } => x.kod !== null && Number(x.kod.split('.')[0]) === kap && kodTal(x.kod) > grans);
}

export interface KapitelSlut {
  kapitel: number;
  /** Sista delkapitlet som är med ('6.5'). */
  efter: string;
  /** Delkapitlen som tas bort ('6.6', '6.7', '6.8'). */
  bort: string[];
  /** Lektioner som tas bort (de som ligger i planeringen), och hur många av dem som har varit. */
  lektioner: number;
  genomforda: number;
}

/** Förhandsvisning: vad som tas bort om kapitlet avslutas efter `efterKod`. */
export function kapitelSlutFor(s: Struktur, amneId: string, efterKod: string, idag?: string): KapitelSlut {
  if (!/^\d+\.\d+$/.test(efterKod)) throw new Error('Ange ett delkapitel som 6.5.');
  const efter = lektionerEfterDelkapitel(s, amneId, efterKod);
  const p = amnesPlanFor(s, amneId, idag, false);
  const datum = new Map<string, string>();
  for (const r of [...(p?.a ?? []), ...(p?.b ?? [])]) if (r.nyckel !== undefined && r.datum !== null && (datum.get(r.nyckel) ?? '9999') > r.datum) datum.set(r.nyckel, r.datum);
  const iPlan = efter.filter((x) => datum.has(x.nyckel));
  const genomforda = idag === undefined ? 0 : iPlan.filter((x) => datum.get(x.nyckel)! < idag).length;
  return { kapitel: Number(efterKod.split('.')[0]), efter: efterKod, bort: [...new Set(iPlan.map((x) => x.kod))], lektioner: iPlan.length, genomforda };
}

/**
 * Avslutar kapitlet efter delkapitlet `efterKod` (t.ex. 6.5): alla lektioner på de följande
 * delkapitlen i samma kapitel (6.6, 6.7, 6.8 — även extra lektioner) tas bort och nästa kapitel
 * följer direkt; kapitlets prov, diagnoser och egna rader ligger kvar på sina datum. Har några av
 * lektionerna varit krävs `tillatGenomford` — de följande lektionerna flyttas då tidigare.
 */
export function avslutaKapitelEfter(s: Struktur, amneId: string, efterKod: string, idag?: string, tillatGenomford = false): BorttagnaLektioner {
  const info = kapitelSlutFor(s, amneId, efterKod, idag);
  if (info.lektioner === 0) throw new Error(`Kapitel ${info.kapitel} har inga delkapitel efter ${efterKod} i planeringen.`);
  if (info.genomforda > 0 && !tillatGenomford) throw new Error(`${info.genomforda} av lektionerna har varit — bekräfta att även genomförda lektioner får tas bort.`);
  const nycklar = lektionerEfterDelkapitel(s, amneId, efterKod).map((x) => x.nyckel);
  const r = taBortLektioner(s, amneId, nycklar, idag, tillatGenomford);
  // Lektioner som inte låg i planeringen (ryms ej) märks också bort, så att delkapitlet räknas som borttaget
  const a = hittaAmne(r.s, amneId);
  const lv = { ...(a.lektionsVal ?? {}) };
  let fler = false;
  for (const n of nycklar) if (lv[n]?.bort !== true) { lv[n] = { ...(lv[n] ?? {}), bort: true }; fler = true; }
  return fler ? { ...r, s: andraPlanering(r.s, amneId, { lektionsVal: lv }, idag) } : r;
}

/** Delkapitel i kapitlet som är borttagna ur planeringen (alla lektioner märkta bort), i ordning. */
export function borttagnaDelkapitel(s: Struktur, amneId: string, kapitel: number): string[] {
  const a = hittaAmne(s, amneId);
  const bok = s.bocker.find((b) => b.id === a.bokId);
  if (bok === undefined) return [];
  const per = new Map<string, { alla: number; borta: number }>();
  for (const r of planeringsRader(bok, { ...a, lektionsVal: undefined, planFranUtkast: undefined })) {
    if (r.kapitel !== kapitel || r.nyckel.startsWith('er:')) continue;
    const kod = delkapitelKod(r.lektion.avsnitt);
    if (kod === null) continue;
    const x = per.get(kod) ?? { alla: 0, borta: 0 };
    x.alla += 1; if (a.lektionsVal?.[r.nyckel]?.bort === true) x.borta += 1;
    per.set(kod, x);
  }
  return [...per.entries()].filter(([, x]) => x.alla > 0 && x.borta === x.alla).map(([k]) => k).sort((x, y) => kodTal(x) - kodTal(y));
}

export interface KapitelAterstallning {
  kapitel: number;
  koder: string[];
  lektioner: number;
  /** Passet de läggs in på (efter kapitlets sista kvarvarande lektion); null när inget ryms. */
  fran: string | null;
  /** Insättningspunkten ligger före idag — kräver tillatGenomford. */
  genomford: boolean;
  /** Datum för kapitlets sista kvarvarande delkapitel-lektion (de återställda läggs efter den). */
  sistaDatum: string | null;
}

/** Förhandsvisning av ↺ Återställ kapitlet: vilka delkapitel som läggs in igen och var (efter kapitlets sista kvarvarande delkapitel). */
export function kapitelAterstallningFor(s: Struktur, amneId: string, kapitel: number, idag?: string): KapitelAterstallning {
  const a = hittaAmne(s, amneId);
  const koder = borttagnaDelkapitel(s, amneId, kapitel);
  const bok = s.bocker.find((b) => b.id === a.bokId);
  const nycklar = bok === undefined ? [] : planeringsRader(bok, { ...a, lektionsVal: undefined, planFranUtkast: undefined })
    .filter((r) => r.kapitel === kapitel && a.lektionsVal?.[r.nyckel]?.bort === true).map((r) => r.nyckel);
  const plan = (amnesPlanFor(s, amneId, idag, false)?.a ?? []).filter((r) => r.datum !== null && r.nyckel !== undefined);
  // Insättningspunkt: efter kapitlets sista kvarvarande delkapitel-lektion (före Finalen, prov och andra
  // avslutande rader i kapitlet), på nästa teoripass som inte är ett fast kort
  let sista = -1;
  plan.forEach((r, i) => { if (r.kapitel === kapitel && !r.nyckel!.startsWith('u:') && !r.nyckel!.startsWith('er:') && delkapitelKod(r.lektion.avsnitt) !== null) sista = i; });
  const nasta = plan.slice(sista + 1).find((r) => !arLab(r.nyckel!) && !arPass(r.nyckel!) && !arFastKort(a, r.nyckel!));
  const sistaDatum = sista >= 0 ? plan[sista].datum : null;
  const fran = nasta?.datum ?? sistaDatum ?? plan[plan.length - 1]?.datum ?? null;
  return { kapitel, koder, lektioner: nycklar.length, fran, genomford: idag !== undefined && fran !== null && fran < idag, sistaDatum };
}

/**
 * Tar tillbaka kapitlets borttagna delkapitel: bort-märkningarna hävs och lektionerna läggs in i bokens
 * ordning direkt efter kapitlets sista kvarvarande delkapitel (före Finalen/prov); det som låg där
 * flyttas senare, fasta kort ligger kvar. Ligger insättningspunkten före idag krävs `tillatGenomford`.
 */
export function aterstallKapitel(s: Struktur, amneId: string, kapitel: number, idag?: string, tillatGenomford = false): Struktur {
  const a = hittaAmne(s, amneId);
  const bok = s.bocker.find((b) => b.id === a.bokId);
  if (bok === undefined) throw new Error('Ämnet saknar bok.');
  const info = kapitelAterstallningFor(s, amneId, kapitel, idag);
  if (info.lektioner === 0) return s;
  if (info.genomford && !tillatGenomford) throw new Error('Delkapitlen skulle läggas in på pass som har varit — bekräfta att genomförda lektioner får skrivas om.');
  const nycklar = planeringsRader(bok, { ...a, lektionsVal: undefined, planFranUtkast: undefined })
    .filter((r) => r.kapitel === kapitel && a.lektionsVal?.[r.nyckel]?.bort === true).map((r) => r.nyckel);
  const lv = { ...(a.lektionsVal ?? {}) };
  for (const n of nycklar) { const { bort: _b, ...rest } = lv[n]; void _b; if (Object.keys(rest).length === 0) delete lv[n]; else lv[n] = rest; }
  const st = andraPlanering(s, amneId, { lektionsVal: lv }, idag);
  if (hittaAmne(st, amneId).planFranUtkast === undefined || info.fran === null) return st;   // ingen utkastordning: boken styr igen
  const fran = info.fran;
  const dag = idag !== undefined && fran < idag ? undefined : idag;
  const u0 = utkastFranPlan(st, amneId, fran, dag, `Kapitel ${kapitel} återställt ${fran}`);
  const fasta = fastaKortFran(st, amneId, fran, dag);
  const fastaNycklar = new Set(fasta.values());
  const redan = new Set(u0.teori);
  // Kön: det som ligger på eller före insättningspunkten först (finns inget pass efter kapitlets sista
  // delkapitel är startpasset självt kvar i kön), sedan de återställda, sedan resten
  const datumAv = new Map((amnesPlanFor(st, amneId, dag, false)?.a ?? []).filter((r) => r.nyckel !== undefined && r.datum !== null).map((r) => [r.nyckel!, r.datum!]));
  const sistaDatum = info.sistaDatum ?? '';
  const fore = u0.teori.filter((n) => !fastaNycklar.has(n) && (datumAv.get(n) ?? '9999') <= sistaDatum);
  const efter = u0.teori.filter((n) => !fastaNycklar.has(n) && (datumAv.get(n) ?? '9999') > sistaDatum);
  const ko = [...fore, ...nycklar.filter((n) => !redan.has(n)), ...efter];
  const teori = laggUtTeori(st, amneId, fran, ko, fasta, dag);
  return tillampaUtkast(st, amneId, { ...u0, teori }, dag);
}

// ── Del 187 · Schemabrytande aktiviteter ─────────────────────

export interface AktivitetPaverkan {
  amneId: string;
  /** '8A Matematik'. */
  amne: string;
  /** Lektionspass som aktiviteten tar (eller lämnar tillbaka vid borttag). */
  pass: number;
  /** Lärarens fasta kort (prov, diagnoser, egna rader) som ligger kvar på sina pass. */
  fasta: number;
}

export interface AktivitetResultat {
  s: Struktur;
  /** Ämnen vars pass berörs. */
  berorda: AktivitetPaverkan[];
  varningar: string[];
}

/** Ämnen i skolåret som aktiviteten gäller (klassens ämnen, eller alla klassers). */
function aktivitetensAmnen(s: Struktur, skolarId: string, akt: SchemaAktivitet): Amne[] {
  const tjanster = new Set(s.tjanster.filter((t) => t.skolarId === skolarId).map((t) => t.id));
  const klasser = new Set(s.klasser.filter((k) => tjanster.has(k.tjanstId) && (akt.klassIds === undefined || akt.klassIds.length === 0 || akt.klassIds.includes(k.id))).map((k) => k.id));
  return s.amnen.filter((a) => klasser.has(a.klassId));
}

/** Ämnets veckopass den dagen som överlappar aktiviteten. */
function passSomTas(a: Amne, akt: SchemaAktivitet): Array<{ start: string; slut: string }> {
  const d = new Date(`${akt.datum}T00:00:00Z`).getUTCDay();
  const veckodag = d === 0 ? 7 : d;
  return [...a.schema, ...(a.schemaB ?? [])].filter((p) => p.dag === veckodag && p.start < akt.slut && p.slut > akt.start);
}

function bytAktiviteter(s: Struktur, skolarId: string, ny: Skolar, akt: SchemaAktivitet, idag: string | undefined, laggTill: boolean): AktivitetResultat {
  const klassNamn = new Map(s.klasser.map((k) => [k.id, k.namn]));
  const s2bas: Struktur = { ...s, skolar: s.skolar.map((x) => (x.id === skolarId ? ny : x)) };
  let ut = s2bas;
  const berorda: AktivitetPaverkan[] = []; const varningar: string[] = [];
  for (const a of aktivitetensAmnen(s, skolarId, akt)) {
    const pass = passSomTas(a, akt);
    if (pass.length === 0) continue;
    const namn = `${klassNamn.get(a.klassId) ?? ''} ${a.namn}`.trim();
    let fore: ReturnType<typeof amnesPlanFor> = null;
    try { fore = amnesPlanFor(s, a.id, idag, false); } catch { fore = null; }
    if (fore === null) { berorda.push({ amneId: a.id, amne: namn, pass: pass.length, fasta: 0 }); continue; }
    // Lärarens fasta kort ligger kvar på sina pass; ett fast kort på ett pass som aktiviteten tar flyttas till nästa pass
    const fasta = fastaKortFran(s, a.id, akt.datum, idag);
    const u0 = utkastFranPlan(s, a.id, akt.datum, idag, `${laggTill ? 'Med' : 'Utan'} ${akt.label} ${akt.datum}`);
    const tagna = new Set(laggTill ? pass.map((p) => passNyckelFor(akt.datum, p.start)) : []);
    const flyttas: string[] = [];
    for (const [k, n] of [...fasta]) if (tagna.has(k)) { fasta.delete(k); flyttas.push(n); }
    berorda.push({ amneId: a.id, amne: namn, pass: pass.length, fasta: fasta.size });
    if (fasta.size === 0 && flyttas.length === 0) continue;   // inga fasta kort: lektionerna flyttas av sig själva
    const fastaNycklar = new Set(fasta.values());
    const ko = u0.teori.filter((n) => !fastaNycklar.has(n));
    const teori = laggUtTeori(ut, a.id, akt.datum, ko, fasta, idag);
    ut = tillampaUtkast(ut, a.id, { ...u0, teori }, idag);
    for (const n of flyttas) {
      const rubrik = (fore.a.find((r) => r.nyckel === n)?.lektion.avsnitt) ?? n;
      varningar.push(`${namn}: "${rubrik}" låg på ett pass som ${akt.label} tar — kortet flyttades till nästa pass.`);
    }
  }
  return { s: ut, berorda, varningar };
}

/**
 * Del 187 · Lägger till en schemabrytande aktivitet (datum, från–till, valfria klasser). Pass som
 * överlappar tiden används inte; lektionerna flyttas till nästa pass, lärarens fasta kort (prov,
 * diagnoser, egna rader) ligger kvar på sina datum. Genomförda dagar ändras aldrig.
 */
export function laggTillSchemaAktivitet(s: Struktur, skolarId: string, akt: Omit<SchemaAktivitet, 'id'> & { id?: string }, idag?: string): AktivitetResultat {
  const la = s.skolar.find((x) => x.id === skolarId);
  if (la === undefined) throw new Error('Okänt skolår.');
  const ny = laggTillAktivitet(la, akt, idag);
  const lagd = (ny.aktiviteter ?? []).find((x) => x.datum === akt.datum && x.start === akt.start && x.label === akt.label.trim() && (akt.id === undefined || x.id === akt.id))!;
  return bytAktiviteter(s, skolarId, ny, lagd, idag, true);
}

export interface AktivitetsPeriod {
  fran: string; till: string;
  /** 'HH:MM' — SKOLDAG_START (00:00) betyder från skoldagens början. */
  start: string;
  /** 'HH:MM' — SKOLDAG_SLUT (23:59) betyder resten av skoldagen. */
  slut: string;
  label: string;
  klassIds?: string[];
}

export interface PeriodResultat extends AktivitetResultat { grupp: string; dagar: string[] }

/**
 * Del 204 · Tid som försvinner från schemat under en period: en aktivitet per skoldag (mån–fre, inte lov
 * eller röda dagar) från `fran` till `till`, mellan `start` och `slut` (hela dagen med SKOLDAG_START/SLUT).
 * Alla dagarna delar en grupp så att perioden kan tas bort i ett svep. Berörda lektioner flyttas till
 * nästa pass, fasta kort ligger kvar — som för en enskild aktivitet.
 */
export function laggTillSchemaPeriod(s: Struktur, skolarId: string, p: AktivitetsPeriod, idag?: string, tillatGenomford = false): PeriodResultat {
  // Del 205: med tillatGenomford skrivs även pass som varit om — lärarens uttryckliga val
  if (tillatGenomford) idag = undefined;
  const la = s.skolar.find((x) => x.id === skolarId);
  if (la === undefined) throw new Error('Okänt skolår.');
  if (!DATUM.test(p.fran) || !DATUM.test(p.till)) throw new Error('Ange datum (ÅÅÅÅ-MM-DD) för från och till.');
  if (p.till < p.fran) throw new Error('Slutdatumet ligger före startdatumet.');
  if (p.label.trim() === '') throw new Error('Ge aktiviteten ett namn.');
  if (idag !== undefined && p.fran < idag) throw new Error('Startdatumet har redan varit — genomförda lektioner ändras aldrig. Välj idag eller senare.');
  const dagar = skoldagarMellan(la, p.fran, p.till);
  if (dagar.length === 0) throw new Error('Inga skoldagar i perioden (helg, lov eller utanför skolåret).');
  const grupp = `per-${p.fran}-${p.till}-${p.start.replace(':', '')}-${((la.aktiviteter ?? []).length + 1).toString(36)}`;
  let ut = s; const berorda = new Map<string, AktivitetPaverkan>(); const varningar: string[] = [];
  for (const datum of dagar) {
    const r = laggTillSchemaAktivitet(ut, skolarId, { datum, start: p.start, slut: p.slut, label: p.label, grupp, ...(p.klassIds !== undefined && p.klassIds.length > 0 ? { klassIds: p.klassIds } : {}) }, idag);
    ut = r.s;
    for (const b of r.berorda) { const x = berorda.get(b.amneId); berorda.set(b.amneId, x === undefined ? { ...b } : { ...x, pass: x.pass + b.pass, fasta: Math.max(x.fasta, b.fasta) }); }
    varningar.push(...r.varningar);
  }
  return { s: ut, berorda: [...berorda.values()], varningar, grupp, dagar };
}

/** Del 204 · Tar bort alla aktiviteter i en grupp (en period) — bara kommande dagar; dagar som varit lämnas. */
export function taBortSchemaPeriod(s: Struktur, skolarId: string, grupp: string, idag?: string, tillatGenomford = false): AktivitetResultat & { borttagna: number; kvar: number } {
  if (tillatGenomford) idag = undefined;
  const la = s.skolar.find((x) => x.id === skolarId);
  if (la === undefined) throw new Error('Okänt skolår.');
  const mina = (la.aktiviteter ?? []).filter((a) => a.grupp === grupp);
  if (mina.length === 0) throw new Error('Perioden finns inte.');
  let ut = s; const berorda = new Map<string, AktivitetPaverkan>(); const varningar: string[] = []; let borttagna = 0; let kvar = 0;
  for (const a of mina) {
    if (idag !== undefined && a.datum < idag) { kvar += 1; continue; }
    const r = taBortSchemaAktivitet(ut, skolarId, a.id, idag);
    ut = r.s; borttagna += 1;
    for (const b of r.berorda) { const x = berorda.get(b.amneId); berorda.set(b.amneId, x === undefined ? { ...b } : { ...x, pass: x.pass + b.pass, fasta: Math.max(x.fasta, b.fasta) }); }
    varningar.push(...r.varningar);
  }
  return { s: ut, berorda: [...berorda.values()], varningar, borttagna, kvar };
}

/** Del 187 · Tar bort en kommande aktivitet: passen används igen, fasta kort ligger kvar. */
export function taBortSchemaAktivitet(s: Struktur, skolarId: string, id: string, idag?: string): AktivitetResultat {
  const la = s.skolar.find((x) => x.id === skolarId);
  if (la === undefined) throw new Error('Okänt skolår.');
  const akt = (la.aktiviteter ?? []).find((x) => x.id === id);
  if (akt === undefined) throw new Error('Aktiviteten finns inte.');
  const ny = taBortAktivitet(la, id, idag);
  return bytAktiviteter(s, skolarId, ny, akt, idag, false);
}

// ── Del 269 · Ett kapitels planering används i en annan klass ──────────────────

export interface KapitelIKlass {
  s: Struktur;
  kapitel: number;
  /** Något ändrades i målklassens planering. */
  andrad: boolean;
  /** Varför inget lades in (när `andrad` är false). */
  orsak: 'lika' | 'genomfort' | 'saknas' | null;
  /** Kapitlets kommande lektioner i målklassen efter överföringen: antal, första och sista pass. */
  lektioner: number;
  fran: string | null;
  till: string | null;
  /** Källans lektioner som målklassen redan har gjort — de hoppas över och ändras inte. */
  redanGjorda: number;
  /** Lektioner som inte fanns bland målklassens kommande lektioner (nya delar, egna moment). */
  nya: number;
  /** Målklassens kommande kapitellektioner som inte finns i källans planering — de tas bort. */
  borttagna: number;
  /** Lektionskort (genomgång, filmer, läxa, exit ticket, BAM …) som följde med. */
  kort: number;
}

/** Lektionskortets delar som hör till klassen och därför inte följer med till en annan klass. */
const KLASSENS_EGNA = ['id', 'amneId', 'lektionsIndex', 'klar', 'laxforhorRum', 'anteckning'] as const;

/**
 * Lägger in källämnets planering av ett kapitel i målämnet (samma ämne och bok, annan klass): lektionernas
 * ordning, antal delar, egna moment och lektionskort — utlagda på **målklassens egna pass**. Målklassens
 * lektioner som har varit ändras aldrig; lektioner den redan har gjort hoppas över. Kapitlet ligger kvar där
 * det ligger i målklassens planering, och allt annat (andra kapitel, egna prov och diagnoser, laborationer)
 * står kvar. Socrative-rum och anteckningar är klassens egna och följer inte med.
 */
export function anvandKapitelIKlass(s: Struktur, kallAmneId: string, malAmneId: string, kapitel: number, idag: string): KapitelIKlass {
  const kalla = hittaAmne(s, kallAmneId);
  const mal = hittaAmne(s, malAmneId);
  if (mal.id === kalla.id) throw new Error('Välj en annan klass.');
  if (mal.bokId === undefined || mal.bokId !== kalla.bokId) throw new Error('Klasserna måste använda samma bok i ämnet.');
  const bok = s.bocker.find((b) => b.id === mal.bokId);
  if (bok === undefined) throw new Error('Ämnet saknar bok.');
  const kallPlan = amnesPlanFor(s, kallAmneId, idag, false)?.a ?? [];
  const kallK = kallPlan.map((r, i) => ({ r, i })).filter((x) => x.r.kapitel === kapitel && x.r.nyckel !== undefined && !arLab(x.r.nyckel) && !arPass(x.r.nyckel));
  if (kallK.length === 0) throw new Error(`Kapitel ${kapitel} ligger inte i planeringen.`);
  const malPlan = (amnesPlanFor(s, malAmneId, idag, false)?.a ?? []).filter((r) => r.nyckel !== undefined && !arLab(r.nyckel) && !arPass(r.nyckel));
  const tom = (orsak: KapitelIKlass['orsak'], redanGjorda = 0): KapitelIKlass => ({ s, kapitel, andrad: false, orsak, lektioner: 0, fran: null, till: null, redanGjorda, nya: 0, borttagna: 0, kort: 0 });

  const gjorda = new Set(malPlan.filter((r) => r.datum !== null && r.datum < idag).map((r) => r.nyckel!));
  const kommande = malPlan.filter((r) => r.datum !== null && r.datum >= idag);
  const malK = kommande.filter((r) => r.kapitel === kapitel);
  if (malK.length === 0) return tom(malPlan.some((r) => r.kapitel === kapitel) ? 'genomfort' : 'saknas');
  const fran = kommande[0].datum!;

  // Källans lektioner översatta till målklassens nycklar: bokens rader har samma nyckel, allt annat blir egna kort
  const malBok = new Set(bokensRader(s, malAmneId).map((r) => r.nyckel));
  const iBoken = bokLektioner(bok);
  const u0 = utkastFranPlan(s, malAmneId, fran, idag, mal.planFranUtkast?.namn ?? `Kapitel ${kapitel}`);
  const fasta = fastaKortFran(s, malAmneId, fran, idag);
  const fastaNycklar = new Set(fasta.values());
  const egna = [...u0.egna];
  const detaljer: Record<string, LektionsDetaljer> = {};
  const nyK: string[] = []; let redanGjorda = 0;
  // Egna kort som målklassen redan har i kapitlet (från en tidigare överföring eller egna): samma rubrik, sort och
  // bokdel räknas som samma lektion, så att ett nytt tryck inte byter ut dem mot kopior
  const signatur = (k: Pick<UtkastKort, 'rubrik' | 'typ' | 'kopia'>) => `${k.rubrik}|${k.typ}|${k.kopia === undefined ? '' : `${k.kopia.kapitel}:${k.kopia.lektionId}:${k.kopia.del}`}`;
  const malEgna = new Map((mal.planFranUtkast?.egna ?? []).map((k) => [`u:${k.id}`, k]));
  const lediga = malPlan.filter((r) => r.kapitel === kapitel && malEgna.has(r.nyckel!)).map((r) => ({ nyckel: r.nyckel!, sig: signatur(malEgna.get(r.nyckel!)!) }));
  for (const { r, i } of kallK) {
    let nyckel = r.nyckel!;
    if (!malBok.has(nyckel)) {
      const eget = kalla.planFranUtkast?.egna.find((x) => `u:${x.id}` === nyckel);
      const bokens = eget?.kopia ?? (r.lektion.id > 0 && iBoken.some((x) => x.kapitel === r.kapitel && x.lektion.id === r.lektion.id && x.lektion.avsnitt === r.lektion.avsnitt) ? { kapitel: r.kapitel, lektionId: r.lektion.id, del: r.lektion.del } : undefined);
      const kort: UtkastKort = {
        id: `k${kapitel}-${nyckel.replace(/[^a-z0-9]/gi, '-')}`, rubrik: r.lektion.avsnitt, typ: eget?.typ === 'lab' ? 'lektion' : eget?.typ ?? TYP_UR_LEKTION[r.lektion.typ] ?? 'lektion',
        ...(bokens !== undefined ? { kopia: bokens } : r.lektion.genomgang !== '—' && r.lektion.genomgang !== '' ? { beskrivning: r.lektion.genomgang } : {}),
      };
      const j = lediga.findIndex((x) => x.sig === signatur(kort));
      if (j !== -1) { nyckel = lediga[j].nyckel; lediga.splice(j, 1); }
      else {
        nyckel = `u:${kort.id}`;
        if (!gjorda.has(nyckel) && !egna.some((x) => x.id === kort.id)) egna.push(kort);
      }
    }
    if (gjorda.has(nyckel)) { redanGjorda += 1; continue; }
    const lp = hamtaLektionsplan(s, kallAmneId, i);
    if (lp !== null) {
      const d = Object.fromEntries(Object.entries(lp).filter(([k]) => !(KLASSENS_EGNA as readonly string[]).includes(k))) as LektionsDetaljer;
      if (Object.keys(d).length > 0) detaljer[nyckel] = d;
    }
    if (!fastaNycklar.has(nyckel)) nyK.push(nyckel);          // målklassens fasta kort ligger kvar på sitt datum
  }

  // Kapitlet ligger kvar där det ligger i målklassens kö; lektionerna före och efter behåller sin ordning
  const kapitelAv = new Map(malPlan.map((r) => [r.nyckel!, r.kapitel]));
  const fria = u0.teori.filter((n) => !fastaNycklar.has(n));
  const forst = fria.findIndex((n) => kapitelAv.get(n) === kapitel);
  const gamlaK = fria.filter((n) => kapitelAv.get(n) === kapitel);
  const ovriga = fria.filter((n) => kapitelAv.get(n) !== kapitel);
  const plats = forst === -1 ? 0 : fria.slice(0, forst).filter((n) => kapitelAv.get(n) !== kapitel).length;
  const ko = [...ovriga.slice(0, plats), ...nyK, ...ovriga.slice(plats)];
  const nya = nyK.filter((n) => !gamlaK.includes(n)).length;
  const borttagna = gamlaK.filter((n) => !nyK.includes(n)).length;
  const sammaOrdning = nya === 0 && borttagna === 0 && gamlaK.every((n, j) => n === nyK[j]);
  // Lektionskort som redan är likadana räknas inte som en ändring
  const malIndex = new Map(malPlan.map((r) => [r.nyckel!, (amnesPlanFor(s, malAmneId, idag, false)?.a ?? []).findIndex((x) => x.nyckel === r.nyckel)]));
  const andradeKort = Object.entries(detaljer).filter(([n, d]) => {
    const j = malIndex.get(n);
    const nu = j === undefined || j === -1 ? null : hamtaLektionsplan(s, malAmneId, j);
    return Object.entries(d).some(([k, v]) => JSON.stringify((nu as Record<string, unknown> | null)?.[k]) !== JSON.stringify(v));
  });
  if (sammaOrdning && andradeKort.length === 0) return tom('lika', redanGjorda);

  const teori = laggUtTeori(s, malAmneId, fran, ko, fasta, idag);
  const u: PlanFranUtkast = { ...u0, teori, egna, ...(Object.keys(detaljer).length > 0 || u0.detaljer !== undefined ? { detaljer: { ...(u0.detaljer ?? {}), ...detaljer } } : {}) };
  const ut = tillampaUtkast(s, malAmneId, u, idag);
  const efter = (amnesPlanFor(ut, malAmneId, idag, false)?.a ?? []).filter((r) => r.kapitel === kapitel && r.datum !== null && r.datum >= idag && r.nyckel !== undefined && !arLab(r.nyckel) && !arPass(r.nyckel));
  return {
    s: ut, kapitel, andrad: true, orsak: null, lektioner: efter.length, fran: efter[0]?.datum ?? null, till: efter[efter.length - 1]?.datum ?? null,
    redanGjorda, nya, borttagna, kort: andradeKort.length,
  };
}

// ── Del 270 · Diagnosverktyget: diagnoser efter ett antal delkapitel ───────────

export interface DiagnosDelkapitel {
  /** Delkapitlets kod, t.ex. '3.2'. */
  kod: string;
  namn: string;
  /** Antal lektioner på delkapitlet och sista lektionens datum. */
  lektioner: number;
  sista: string | null;
  /** Delkapitlets sista lektion har varit — då läggs ingen diagnos in efter det. */
  harVarit: boolean;
  /** Diagnosen som ligger direkt efter delkapitlet, om det finns en. `auto` = inlagd av diagnosverktyget. */
  diagnos: { rubrik: string; datum: string | null; auto: boolean } | null;
}

export interface DiagnosOversikt {
  kapitel: number;
  namn: string;
  delkapitel: DiagnosDelkapitel[];
  /** En diagnos som redan ligger efter sista delkapitlet men inte direkt efter (t.ex. bokens Diagnos efter Blandade uppgifter). */
  slutdiagnos: { rubrik: string; datum: string | null } | null;
}

const autoDiagnosId = (kapitel: number, kod: string) => `dg${kapitel}-${kod.replace(/[^a-z0-9]/gi, '-')}`;
const arAutoDiagnos = (kapitel: number, nyckel: string) => nyckel.startsWith(`u:dg${kapitel}-`);

/** Kapitlets delkapitel i planeringens ordning, med sina lektioner och diagnosen direkt efter. */
export function diagnosOversikt(s: Struktur, amneId: string, kapitel: number, idag?: string): DiagnosOversikt {
  const a = hittaAmne(s, amneId);
  const bok = s.bocker.find((b) => b.id === a.bokId);
  const plan = (amnesPlanFor(s, amneId, idag, false)?.a ?? []).filter((r) => r.kapitel === kapitel && r.datum !== null && r.nyckel !== undefined && !arLab(r.nyckel) && !arPass(r.nyckel));
  const kodFor = (r: PlaneradLektion) => (r.lektion.typ === 'regular' ? delkapitelKod(r.lektion.avsnitt) : null);
  const delkapitel: DiagnosDelkapitel[] = [];
  const sistaIndex = new Map<string, number>();
  plan.forEach((r, i) => {
    const kod = kodFor(r);
    if (kod === null) return;
    let d = delkapitel.find((x) => x.kod === kod);
    if (d === undefined) { d = { kod, namn: r.lektion.avsnitt, lektioner: 0, sista: null, harVarit: false, diagnos: null }; delkapitel.push(d); }
    d.lektioner += 1; d.sista = r.datum; d.harVarit = idag !== undefined && r.datum! < idag;
    sistaIndex.set(kod, i);
  });
  for (const d of delkapitel) {
    const nasta = plan[sistaIndex.get(d.kod)! + 1];
    if (nasta !== undefined && nasta.lektion.typ === 'test') d.diagnos = { rubrik: nasta.lektion.avsnitt, datum: nasta.datum, auto: arAutoDiagnos(kapitel, nasta.nyckel!) };
  }
  const sist = delkapitel[delkapitel.length - 1];
  const efterSista = sist === undefined ? [] : plan.slice(sistaIndex.get(sist.kod)! + 1);
  const senare = sist?.diagnos === null ? efterSista.find((r) => r.lektion.typ === 'test') : undefined;
  return {
    kapitel, namn: bok?.kapitel.find((k) => k.nr === kapitel)?.namn ?? `Kapitel ${kapitel}`, delkapitel,
    slutdiagnos: senare === undefined ? null : { rubrik: senare.lektion.avsnitt, datum: senare.datum },
  };
}

/**
 * Förslaget: en diagnos efter vart `varje`:e delkapitel (0 = inga sådana) och — om `efterSista` — en efter det sista.
 * Svaret är delkapitlens koder som ska följas av en diagnos.
 */
export function forslagDiagnosPlatser(koder: string[], varje: number, efterSista: boolean): string[] {
  const n = Math.round(varje);
  const ut = new Set<string>();
  if (n >= 1) koder.forEach((k, i) => { if ((i + 1) % n === 0 && i < koder.length - 1) ut.add(k); });
  if (efterSista && koder.length > 0) ut.add(koder[koder.length - 1]);
  return koder.filter((k) => ut.has(k));
}

export interface InlagdaDiagnoser {
  s: Struktur;
  /** Diagnoserna som lades in, med passet de hamnade på. */
  inlagda: Array<{ rubrik: string; datum: string | null; efter: string }>;
  /** Verktygets tidigare diagnoser (kommande) som togs bort för att de inte längre är valda. */
  borttagna: number;
  /** Valda platser där ingen diagnos lades in, och varför. */
  hoppade: Array<{ kod: string; orsak: 'harVarit' | 'finns' | 'slutdiagnos' }>;
}

/**
 * Lägger in en diagnos direkt efter vart och ett av delkapitlen `efterKoder` — på passet efter delkapitlets sista
 * lektion, så att lektionerna efter flyttas ett pass senare. Diagnosen **följer lektionsföljden**: får delkapitlet
 * fler lektioner flyttas diagnosen med. Verktygets egna kommande diagnoser i kapitlet som inte längre är valda tas
 * bort; diagnoser som har varit, bokens diagnos och lärarens egna diagnoser rörs aldrig. Efter ett delkapitel som
 * har varit läggs ingen diagnos in, och inte heller där det redan ligger en diagnos.
 */
export function laggInDiagnoser(s: Struktur, amneId: string, kapitel: number, efterKoder: string[], idag: string): InlagdaDiagnoser {
  hittaAmne(s, amneId);
  const fore = diagnosOversikt(s, amneId, kapitel, idag);
  if (fore.delkapitel.length === 0) throw new Error(`Kapitel ${kapitel} har inga delkapitel i planeringen.`);
  const valda = new Set(efterKoder);
  for (const k of valda) if (!fore.delkapitel.some((d) => d.kod === k)) throw new Error(`Delkapitel ${k} finns inte i kapitel ${kapitel}.`);

  // 1. Verktygets kommande diagnoser som inte längre är valda tas bort
  let ut = s; let borttagna = 0;
  const planNu = () => (amnesPlanFor(ut, amneId, idag, false)?.a ?? []).filter((r) => r.kapitel === kapitel && r.datum !== null && r.nyckel !== undefined);
  const bort = planNu().filter((r) => arAutoDiagnos(kapitel, r.nyckel!) && r.datum! >= idag && ![...valda].some((k) => r.nyckel === `u:${autoDiagnosId(kapitel, k)}`)).map((r) => r.nyckel!);
  if (bort.length > 0) { ut = taBortLektioner(ut, amneId, bort, idag).s; borttagna = bort.length; }

  // 2. En diagnos efter varje valt delkapitel
  const inlagda: InlagdaDiagnoser['inlagda'] = []; const hoppade: InlagdaDiagnoser['hoppade'] = [];
  const koder = fore.delkapitel.map((d) => d.kod);
  let forra = -1;          // index för delkapitlet före den här diagnosens omfång
  for (const kod of koder) {
    const i = koder.indexOf(kod);
    if (!valda.has(kod)) continue;
    const nu = diagnosOversikt(ut, amneId, kapitel, idag);
    const d = nu.delkapitel.find((x) => x.kod === kod)!;
    const sist = i === koder.length - 1;
    const start = forra + 1; forra = i;
    const omfang = `${koder[start]}${start < i ? `–${kod}` : ''}`;
    const rubrik = sist ? `Diagnos kapitel ${kapitel}` : `Diagnos ${omfang}`;
    const beskrivning = sist ? `Diagnos på hela kapitel ${kapitel}: ${koder[0]}–${kod}.` : `Diagnos på ${omfang}.`;
    const id = autoDiagnosId(kapitel, kod);
    if (d.diagnos !== null) {
      // Verktygets egen kommande diagnos står kvar — men får rätt namn om omfånget har ändrats
      if (d.diagnos.auto && d.diagnos.datum !== null && d.diagnos.datum >= idag && d.diagnos.rubrik !== rubrik) {
        ut = { ...ut, amnen: ut.amnen.map((x) => (x.id !== amneId || x.planFranUtkast === undefined ? x : { ...x, planFranUtkast: { ...x.planFranUtkast, egna: x.planFranUtkast.egna.map((k) => (k.id === id ? { ...k, rubrik, beskrivning } : k)) } })) };
      }
      hoppade.push({ kod, orsak: 'finns' }); continue;
    }
    if (d.harVarit) { hoppade.push({ kod, orsak: 'harVarit' }); continue; }
    if (sist && nu.slutdiagnos !== null) { hoppade.push({ kod, orsak: 'slutdiagnos' }); continue; }
    const sistaRad = planNu().filter((r) => r.lektion.typ === 'regular' && delkapitelKod(r.lektion.avsnitt) === kod).pop()!;
    const kort: UtkastKort = { id, rubrik, typ: 'diagnos', foljer: true, kapitel, beskrivning };
    const r = laggInEfter(ut, amneId, sistaRad.nyckel!, [`u:${id}`], [kort], idag);
    ut = r.s; inlagda.push({ rubrik, datum: r.datum, efter: kod });
  }
  return { s: ut, inlagda, borttagna, hoppade };
}
