/**
 * SuperTeach · Digiexam-boken — en Excelfil per ämne och läsår med ett blad per
 * prov (Ring 1, I2: ingen fetch/DOM/lagring; xlsx läses och skrivs i ett yttre
 * lager som skickar in och tar emot bladen som cellmatriser).
 *
 * Filens uppbyggnad (format 'SuperTeach-Digiexam', version 2):
 *   Index      filuppgifter (nyckel i A, värde i B), tom rad, provtabell vars
 *              rubrikrad är raden där kolumn A = 'blad' — en rad per provtillfälle.
 *   <provblad> provets uppgifter (nyckel/värde), tom rad, resultattabell vars
 *              rubrikrad är raden där kolumn A = 'elev': elev, epost, deltog, E, C, A,
 *              raPoang och en kolumn per fråga (F1, F2 …) med Digiexams råpoäng.
 *              Raderna #maxE, #maxC, #maxA under rubrikraden anger max per fråga.
 *   Format     samma beskrivning i klartext.
 *
 * Poängkod (Mattias regel): E-prov: poängen är E-poäng. CA-prov: tiotal = C-poäng,
 * ental = A-poäng. ECA-prov: hundratal = E, tiotal = C, ental = A. Per fråga.
 *
 * Nytt eller redan sparat prov: 1) samma provId, 2) samma titel + datum + starttid,
 * 3) utan provtid: samma titel och identiskt innehåll. Samma titel räcker aldrig —
 * innehållet (innehallsId) avgör om provet är oförändrat, uppdaterat eller nytt.
 */
import type { DigiExamCell } from './digiexam.js';

export type DigiExamProvtyp = 'E' | 'CA' | 'ECA';
/** b = begrepp (beskriva och förklara), u = undersökning, r = resonemang. */
export type DigiExamFormaga = 'b' | 'u' | 'r';

export interface BokElev { namn: string; epost: string; /** Råpoäng per fråga; null = tom cell. */ ps: Array<number | null>; }

export interface BokProv {
  provId: string;
  titel: string;
  klass: string;
  /** YYYY-MM-DD respektive HH:MM; tom sträng när provtiden är okänd. */
  datum: string;
  starttid: string;
  status: string;
  provtyp: DigiExamProvtyp;
  formaga: DigiExamFormaga;
  omrade: string;
  omprov: boolean;
  enskilt: boolean;
  /** Börjar med 'härledd' när max är högsta uppnådda poäng och inte provets riktiga max. */
  maxKalla: string;
  hamtad: string;
  anmarkning: string;
  /** Frågornas nummer i filens ordning ('1', '2', '6', '5' …). */
  fragor: string[];
  /** Max [E, C, A] per fråga. */
  max: Array<[number, number, number]>;
  elever: BokElev[];
}

export interface DigiExamBok { fil: Record<string, string | number>; prov: BokProv[]; }

/** Ett hämtat prov: Digiexams blad Grades som cellmatris plus det man vet om provet. */
export interface InkommandeProv {
  provId?: string | number;
  titel: string;
  datum?: string;
  starttid?: string;
  status?: string;
  klass?: string;
  omrade?: string;
  hamtad?: string;
  /** Rubrikraden: First Name, Last Name, E-mail, Student Code, Final Grade, Fråga 1 … */
  rubriker: DigiExamCell[];
  rader: DigiExamCell[][];
}

export type BokUtfall = 'nytt' | 'oförändrat' | 'uppdaterat' | 'kontrollera';
export interface BokRapportRad { utfall: BokUtfall; titel: string; provId: string; datum: string; starttid: string; varfor: string; }

/** En cell att skriva: värde, eller formel med färdigräknat värde. */
export type BokCell = string | number | null | { f: string; v: string | number };
export interface BokBlad { namn: string; rader: BokCell[][]; }

export const HARLEDD_MAX = 'härledd (högsta poäng någon elev fått) – ersätt med provets riktiga max';
const POANGKOD: Record<DigiExamProvtyp, string> = {
  E: 'E: poäng = E-poäng',
  CA: 'CA: tiotal = C-poäng, ental = A-poäng',
  ECA: 'ECA: hundratal = E, tiotal = C, ental = A',
};

function txt(c: DigiExamCell): string { return c === null || c === undefined ? '' : String(c).trim(); }
function tal(c: DigiExamCell): number | null {
  if (c === null || c === undefined || c === '') return null;
  if (typeof c === 'number') return Number.isFinite(c) ? c : null;
  if (typeof c === 'boolean') return c ? 1 : 0;
  const n = Number(String(c).trim().replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}
function norm(t: string): string { return t.toLowerCase().replace(/[^0-9a-zåäö]+/g, ' ').trim(); }

/** Råpoäng på en fråga → [E, C, A] enligt provtypens poängkod. */
export function avkodaPoang(typ: DigiExamProvtyp, p: number | null): [number, number, number] {
  if (p === null) return [0, 0, 0];
  if (typ === 'E') return [p, 0, 0];
  const h = Math.trunc(p);
  return typ === 'CA' ? [0, Math.floor(h / 10), h % 10] : [Math.floor(h / 100), Math.floor(h / 10) % 10, h % 10];
}

/** Elevens summa [E, C, A] — avkodat per fråga och sedan summerat. */
export function elevNivaPoang(prov: BokProv, elev: BokElev): [number, number, number] {
  const s: [number, number, number] = [0, 0, 0];
  for (const p of elev.ps) { const d = avkodaPoang(prov.provtyp, p); s[0] += d[0]; s[1] += d[1]; s[2] += d[2]; }
  return s;
}

/** Sant när eleven har poäng på någon fråga (0 på allt = troligen inte skrivit). */
export function elevDeltog(elev: BokElev): boolean { return elev.ps.some((p) => (p ?? 0) > 0); }

export function provKod(p: Pick<BokProv, 'provtyp' | 'formaga'>): string { return `${p.provtyp}${p.formaga}`; }

function hash53(s: string, seed: number): number {
  let h1 = 0xdeadbeef ^ seed; let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/**
 * Fingeravtryck av provets innehåll: varje elevs e-post och råpoäng per fråga
 * (oberoende av elevernas ordning). Samma innehallsId = exakt samma resultat.
 */
export function innehallsId(p: Pick<BokProv, 'fragor' | 'elever'>): string {
  const rader = p.elever.map((e) => `${e.epost}|${p.fragor.map((q, j) => `${q}:${e.ps[j] ?? ''}`).join(';')}`).sort();
  const s = rader.join('\n');
  return (hash53(s, 1).toString(16).padStart(14, '0') + hash53(s, 2).toString(16).padStart(14, '0')).slice(2, 14);
}

/** Provtyp och förmåga ur titeln; ett 'CA-prov' med 0–3 poäng per fråga på minst 12 frågor är i själva verket ett E-prov. */
export function klassificeraProv(titel: string, fragor: string[], elever: BokElev[]): { provtyp: DigiExamProvtyp; formaga: DigiExamFormaga; anmarkning: string } {
  const tl = titel.toLowerCase();
  let provtyp: DigiExamProvtyp = tl.includes('eca') ? 'ECA' : /(^|[^a-zåäö])ca([^a-zåäö]|$)/.test(tl) ? 'CA' : 'E';
  let anmarkning = '';
  const varden = elever.flatMap((e) => e.ps).filter((x): x is number => x !== null);
  if (provtyp === 'CA' && varden.length > 0 && Math.max(...varden) <= 3 && fragor.length >= 12) {
    provtyp = 'E'; anmarkning = 'Titeln säger CA-prov men poängen (0–3 per fråga) är ett E-prov; tolkas som E-prov';
  }
  const formaga: DigiExamFormaga = tl.includes('undersök') ? 'u' : tl.includes('resonem') ? 'r' : 'b';
  return { provtyp, formaga, anmarkning };
}

/** Ett hämtat Grades-blad → prov. `elevklass` (e-post → klass) används när klassen inte är angiven. */
export function provUrGrades(i: InkommandeProv, elevklass: Record<string, string> = {}): BokProv {
  const fragor = i.rubriker.slice(5).map((c) => txt(c).replace(/^(Fråga|Fraga|Question|Uppgift)\s*/i, '')).filter((q) => q !== '');
  const elever: BokElev[] = i.rader
    .filter((r) => txt(r[0]) !== '' || txt(r[2]) !== '')
    .map((r) => ({ namn: `${txt(r[0])} ${txt(r[1])}`.trim(), epost: txt(r[2]).toLowerCase(), ps: fragor.map((_, j) => tal(r[5 + j])) }));
  const { provtyp, formaga, anmarkning } = klassificeraProv(i.titel, fragor, elever);
  const tl = i.titel.toLowerCase();
  const iTitel = /(^|[^0-9a-zåäö])(\d[a-zåäö])([^0-9a-zåäö]|$)/i.exec(i.titel)?.[2]?.toUpperCase();
  const rostning = new Map<string, number>();
  for (const e of elever) { const k = elevklass[e.epost]; if (k !== undefined) rostning.set(k, (rostning.get(k) ?? 0) + 1); }
  const avElever = [...rostning.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const max: Array<[number, number, number]> = fragor.map((_, j) => {
    const m: [number, number, number] = [0, 0, 0];
    for (const e of elever) { const d = avkodaPoang(provtyp, e.ps[j] ?? null); m[0] = Math.max(m[0], d[0]); m[1] = Math.max(m[1], d[1]); m[2] = Math.max(m[2], d[2]); }
    return m;
  });
  return {
    provId: i.provId === undefined || i.provId === null ? '' : String(i.provId),
    titel: i.titel, klass: i.klass ?? avElever ?? iTitel ?? '?', datum: i.datum ?? '', starttid: i.starttid ?? '', status: i.status ?? 'okänd',
    provtyp, formaga,
    omrade: i.omrade ?? (tl.includes('ekologi') ? 'Ekologi' : tl.includes('kropp') || tl.includes('nerv') ? 'Kropp och nervsystem' : ''),
    omprov: tl.includes('omprov'), enskilt: elever.length <= 6 && !tl.includes('omprov'),
    maxKalla: HARLEDD_MAX, hamtad: i.hamtad ?? '', anmarkning, fragor, max, elever,
  };
}

function jaNej(c: DigiExamCell): boolean { return txt(c).toLowerCase() === 'ja'; }

/** Läser boken ur dess blad (bladnamn → cellmatris). Kastar svenska fel. */
export function tolkaDigiExamBok(blad: Record<string, DigiExamCell[][]>): DigiExamBok {
  const ix = blad['Index'];
  if (ix === undefined) throw new Error('Filen saknar bladet Index — är det en SuperTeach-Digiexam-fil?');
  const h = ix.findIndex((r) => txt(r?.[0]) === 'blad');
  if (h === -1) throw new Error('Bladet Index saknar provtabellen (raden där kolumn A är "blad").');
  const fil: Record<string, string | number> = {};
  for (const r of ix.slice(0, h)) { const k = txt(r?.[0]); const v = r?.[1]; if (k !== '' && (typeof v === 'string' || typeof v === 'number')) fil[k] = v; }
  const prov: BokProv[] = [];
  for (const r of ix.slice(h + 1)) {
    const namn = txt(r?.[0]); if (namn === '') continue;
    const rs = blad[namn];
    if (rs === undefined) throw new Error(`Index pekar på bladet "${namn}" som inte finns i filen.`);
    const t = rs.findIndex((x) => txt(x?.[0]) === 'elev');
    if (t === -1) throw new Error(`Bladet "${namn}" saknar resultattabellen (raden där kolumn A är "elev").`);
    const m = new Map<string, DigiExamCell>(); for (const x of rs.slice(0, t)) { const k = txt(x?.[0]); if (k !== '') m.set(k, x[1]); }
    const fragor = (rs[t] ?? []).slice(7).map((c) => txt(c)).filter((c) => c !== '').map((c) => c.replace(/^F/, ''));
    const max: Array<[number, number, number]> = fragor.map(() => [0, 0, 0]);
    const elever: BokElev[] = [];
    for (const x of rs.slice(t + 1)) {
      const a = txt(x?.[0]); if (a === '') continue;
      const niva = /^#max([ECA])$/.exec(a);
      if (niva !== null) { const k = 'ECA'.indexOf(niva[1]); fragor.forEach((_, j) => { max[j][k] = tal(x[7 + j]) ?? 0; }); }
      else if (!a.startsWith('#')) elever.push({ namn: a, epost: txt(x[1]).toLowerCase(), ps: fragor.map((_, j) => tal(x[7 + j])) });
    }
    const typ = txt(m.get('provtyp')); const fm = txt(m.get('formaga'));
    prov.push({
      provId: txt(m.get('provId')), titel: txt(m.get('titel')), klass: txt(m.get('klass')), datum: txt(m.get('datum')), starttid: txt(m.get('starttid')),
      status: txt(m.get('status')), provtyp: typ === 'CA' || typ === 'ECA' ? typ : 'E', formaga: fm === 'u' || fm === 'r' ? fm : 'b',
      omrade: txt(m.get('omrade')), omprov: jaNej(m.get('omprov')), enskilt: jaNej(m.get('enskilt')),
      maxKalla: txt(m.get('maxKalla')), hamtad: txt(m.get('hamtad')), anmarkning: txt(m.get('anmarkning')), fragor, max, elever,
    });
  }
  return { fil, prov };
}

/** Avgör om ett hämtat prov redan finns: index i `sparade` (eller null), utfall och förklaring. */
export function matchaProv(sparade: BokProv[], ny: BokProv): { index: number | null; utfall: BokUtfall; varfor: string } {
  const nid = innehallsId(ny);
  const jfr = (b: BokProv): BokUtfall => (innehallsId(b) === nid ? 'oförändrat' : 'uppdaterat');
  if (ny.provId !== '') {
    const i = sparade.findIndex((b) => b.provId === ny.provId);
    if (i !== -1) return { index: i, utfall: jfr(sparade[i]), varfor: 'samma Prov-ID' };
  }
  const samma = sparade.map((b, i) => ({ b, i })).filter(({ b }) => norm(b.titel) === norm(ny.titel));
  if (ny.datum !== '' && ny.starttid !== '') {
    const t = samma.find(({ b }) => b.datum === ny.datum && b.starttid === ny.starttid && (ny.provId === '' || b.provId === ''));
    if (t !== undefined) return { index: t.i, utfall: jfr(t.b), varfor: 'samma titel, datum och starttid' };
    return { index: null, utfall: 'nytt', varfor: samma.length > 0 ? `samma titel som ${samma.length} sparade prov men annan provtid` : 'ny titel' };
  }
  const identisk = samma.find(({ b }) => innehallsId(b) === nid);
  if (identisk !== undefined) return { index: identisk.i, utfall: 'oförändrat', varfor: 'samma titel och identiskt innehåll (provtid saknas)' };
  if (samma.length > 0) {
    const ep = ny.elever.map((e) => e.epost).sort().join('|'); const fr = ny.fragor.join('|');
    const kand = samma.filter(({ b }) => b.elever.map((e) => e.epost).sort().join('|') === ep && b.fragor.join('|') === fr);
    if (kand.length === 1) return { index: kand[0].i, utfall: 'uppdaterat', varfor: 'samma titel, samma elever och frågor, ändrade poäng (provtid saknas)' };
    return { index: null, utfall: 'kontrollera', varfor: 'samma titel som sparade prov, annat innehåll och ingen provtid – ange provtid eller Prov-ID' };
  }
  return { index: null, utfall: 'nytt', varfor: 'ny titel' };
}

/**
 * Lägger in hämtade prov i boken. Nya prov läggs till, ändrade ersätter det
 * sparade (riktiga maxvärden behålls), oförändrade rörs inte och prov som inte
 * går att avgöra ('kontrollera') läggs inte in. `tid` är hämtningstiden.
 */
export function uppdateraDigiExamBok(bok: DigiExamBok, inkommande: InkommandeProv[], tid: string): { bok: DigiExamBok; rapport: BokRapportRad[] } {
  const prov = [...bok.prov];
  const elevklass: Record<string, string> = {};
  for (const b of prov) if (b.elever.length > 6) for (const e of b.elever) elevklass[e.epost] = b.klass;
  const rapport: BokRapportRad[] = [];
  for (const i of inkommande) {
    let ny = provUrGrades(i, elevklass);
    ny = { ...ny, hamtad: i.hamtad ?? tid };
    const m = matchaProv(prov, ny);
    let varfor = m.varfor;
    if (m.utfall === 'nytt') prov.push(ny);
    else if (m.utfall === 'uppdaterat' && m.index !== null) {
      const g = prov[m.index];
      if (g.fragor.join('|') === ny.fragor.join('|') && !g.maxKalla.startsWith('härledd')) ny = { ...ny, max: g.max, maxKalla: g.maxKalla };
      ny = { ...ny, provId: ny.provId || g.provId, datum: ny.datum || g.datum, starttid: ny.starttid || g.starttid, klass: ny.klass === '?' ? g.klass : ny.klass };
      const andrade = ny.elever.filter((e) => (g.elever.find((x) => x.epost === e.epost)?.ps ?? []).join(';') !== e.ps.join(';')).length;
      varfor += `; ${andrade} elevrader ändrade`;
      prov[m.index] = ny;
    }
    rapport.push({ utfall: m.utfall, titel: ny.titel, provId: ny.provId, datum: ny.datum, starttid: ny.starttid, varfor });
  }
  const andrat = rapport.some((r) => r.utfall === 'nytt' || r.utfall === 'uppdaterat');
  const fil = { ...bok.fil, ...(andrat || bok.fil['senastUppdaterad'] === undefined ? { senastUppdaterad: tid } : {}) };
  return { bok: { fil, prov }, rapport };
}

/** En tom bok för ett ämne och läsår. */
export function nyDigiExamBok(amne: string, lasar: string, tid: string): DigiExamBok {
  return { fil: { format: 'SuperTeach-Digiexam', version: 2, amne, lasar, kalla: 'app.digiexam.com – kalkylblad med betyg per Prov-ID', skapad: tid }, prov: [] };
}

function kolumn(n: number): string { let s = ''; let x = n; while (x > 0) { const r = (x - 1) % 26; s = String.fromCharCode(65 + r) + s; x = Math.floor((x - 1) / 26); } return s; }

export const DIGIEXAM_BOK_FORMAT: string[] = [
  'SuperTeach-Digiexam, version 2 – så här är filen uppbyggd (för appen och för den som uppdaterar filen)',
  'En fil per ämne och läsår. Ämne och läsår står överst i bladet Index (nyckel i kolumn A, värde i kolumn B).',
  "Index: efter filuppgifterna kommer en tom rad och sedan provtabellen. Tabellens rubrikrad är raden där kolumn A = 'blad'. En rad per provtillfälle; kolumnen blad är namnet på provets blad.",
  "Provblad: bladnamn = klass datum starttid kod. Överst provets uppgifter (nyckel i A, värde i B), sedan en tom rad och resultattabellen. Tabellens rubrikrad är raden där kolumn A = 'elev'.",
  'Resultattabellens kolumner: elev, epost, deltog, E, C, A, raPoang och sedan en kolumn per fråga (F1, F2 …) med Digiexams råpoäng. Elevens nyckel är epost.',
  'Raderna #maxE, #maxC och #maxA direkt under rubrikraden anger max E-, C- och A-poäng per fråga. maxKalla säger om de är härledda eller riktiga. Riktiga maxvärden behålls när filen uppdateras.',
  'E, C, A, raPoang och deltog är formler som räknas ur frågornas råpoäng. deltog = nej när eleven har 0 på alla frågor. Appen räknar E/C/A ur råpoängen och litar inte på formlernas sparade värden.',
  'Poängkod: E-prov: poängen är E-poäng. CA-prov: tiotal = C-poäng, ental = A-poäng (42 = 4 C + 2 A). ECA-prov: hundratal = E, tiotal = C, ental = A. Avkodningen görs per fråga.',
  'kod = provtyp + förmåga: Eb, CAb (b = begrepp: beskriva och förklara), ECAu (u = undersökning), ECAr (r = resonemang).',
  'status: publicerad, rättad (ej publicerad) eller orättad (rättningen inte klar, poängen kan ändras).',
  'innehallsId: fingeravtryck av provets innehåll (varje elevs e-post och poäng per fråga). Två prov med samma innehallsId har exakt samma resultat.',
  'Nytt eller redan sparat prov avgörs så här: 1) samma provId = samma prov. 2) Saknas provId: samma titel + datum + starttid = samma prov. 3) Saknas även provtid: samma titel och samma innehallsId = samma prov.',
  'Samma titel räcker aldrig. Samma titel med annan provtid är ett nytt prov. Samma prov med annat innehallsId är ett uppdaterat prov: bladet ersätts och hamtad uppdateras.',
  "Samma titel, annat innehåll och ingen provtid kan inte avgöras: provet läggs inte in utan rapporteras som 'kontrollera'.",
];

/** Bokens blad i skrivordning: Index, ett blad per prov (äldst först) och Format. */
export function digiexamBokBlad(bok: DigiExamBok): BokBlad[] {
  const prov = [...bok.prov].sort((a, b) => a.datum.localeCompare(b.datum) || a.starttid.localeCompare(b.starttid) || a.klass.localeCompare(b.klass, 'sv') || a.provId.localeCompare(b.provId));
  const tagna = new Set<string>();
  const bladnamn = prov.map((p) => {
    let bn = `${p.klass} ${p.datum} ${p.starttid.replace(':', '')} ${provKod(p)}`.replace(/\s+/g, ' ').trim().slice(0, 31);
    for (let k = 2; tagna.has(bn); k++) bn = `${bn.slice(0, 28)} ${k}`;
    tagna.add(bn); return bn;
  });
  const ja = (b: boolean) => (b ? 'ja' : 'nej');
  const index: BokCell[][] = [];
  for (const [k, v] of Object.entries({ ...bok.fil, antalProv: prov.length })) index.push([k, v]);
  index.push([]);
  index.push(['blad', 'provId', 'klass', 'titel', 'datum', 'starttid', 'status', 'provtyp', 'formaga', 'kod', 'omrade', 'omprov', 'enskilt', 'antalElever', 'antalDeltog', 'antalFragor', 'innehallsId', 'poangkod', 'hamtad', 'anmarkning']);
  prov.forEach((p, i) => index.push([bladnamn[i], p.provId, p.klass, p.titel, p.datum, p.starttid, p.status, p.provtyp, p.formaga, provKod(p), p.omrade, ja(p.omprov), ja(p.enskilt),
    p.elever.length, p.elever.filter(elevDeltog).length, p.fragor.length, innehallsId(p), POANGKOD[p.provtyp], p.hamtad, p.anmarkning]));
  const ut: BokBlad[] = [{ namn: 'Index', rader: index }];
  prov.forEach((p, i) => {
    const rader: BokCell[][] = [
      ['provId', p.provId], ['titel', p.titel], ['amne', bok.fil['amne'] ?? ''], ['klass', p.klass], ['datum', p.datum], ['starttid', p.starttid], ['status', p.status],
      ['provtyp', p.provtyp], ['formaga', p.formaga], ['kod', provKod(p)], ['omrade', p.omrade], ['omprov', ja(p.omprov)], ['enskilt', ja(p.enskilt)],
      ['poangkod', POANGKOD[p.provtyp]], ['innehallsId', innehallsId(p)], ['maxKalla', p.maxKalla], ['hamtad', p.hamtad], ['anmarkning', p.anmarkning], [],
      ['elev', 'epost', 'deltog', 'E', 'C', 'A', 'raPoang', ...p.fragor.map((q) => `F${q}`)],
    ];
    const qa = kolumn(8); const qb = kolumn(7 + p.fragor.length);
    (['#maxE', '#maxC', '#maxA'] as const).forEach((etikett, k) => {
      const r = rader.length + 1; const summa: BokCell[] = [null, null, null];
      summa[k] = { f: `SUM(${qa}${r}:${qb}${r})`, v: p.max.reduce((a, m) => a + m[k], 0) };
      rader.push([etikett, null, null, ...summa, null, ...p.max.map((m) => m[k])]);
    });
    for (const e of p.elever) {
      const r = rader.length + 1; const rg = `${qa}${r}:${qb}${r}`; const [E, C, A] = elevNivaPoang(p, e);
      const f = p.provtyp === 'E' ? [`SUM(${rg})`, '0', '0']
        : p.provtyp === 'CA' ? ['0', `SUMPRODUCT(INT(${rg}/10))`, `SUMPRODUCT(MOD(${rg},10))`]
          : [`SUMPRODUCT(INT(${rg}/100))`, `SUMPRODUCT(INT(MOD(${rg},100)/10))`, `SUMPRODUCT(MOD(${rg},10))`];
      rader.push([e.namn, e.epost, { f: `IF(SUM(${rg})>0,"ja","nej")`, v: ja(elevDeltog(e)) }, { f: f[0], v: E }, { f: f[1], v: C }, { f: f[2], v: A },
        { f: `SUM(${rg})`, v: e.ps.reduce<number>((a, x) => a + (x ?? 0), 0) }, ...e.ps]);
    }
    ut.push({ namn: bladnamn[i], rader });
  });
  ut.push({ namn: 'Format', rader: DIGIEXAM_BOK_FORMAT.map((t) => [t]) });
  return ut;
}

// ── Har filen uppdaterats sedan appen senast läste den? ───────────────────────

/** Det appen minns om en inläst bok: när filen senast uppdaterades och varje provs innehallsId. */
export interface BokTillstand { senastUppdaterad: string; prov: Record<string, string>; }

/** Provets nyckel i tillståndet: Prov-ID, annars titel + datum + starttid. */
export function bokProvNyckel(p: Pick<BokProv, 'provId' | 'titel' | 'datum' | 'starttid'>): string {
  return p.provId !== '' ? p.provId : `${norm(p.titel)}|${p.datum}|${p.starttid}`;
}

export function bokTillstand(bok: DigiExamBok): BokTillstand {
  const prov: Record<string, string> = {};
  for (const p of bok.prov) prov[bokProvNyckel(p)] = innehallsId(p);
  return { senastUppdaterad: String(bok.fil['senastUppdaterad'] ?? ''), prov };
}

export interface BokAndringar {
  /** Prov som inte fanns när appen senast läste filen. */
  nya: BokProv[];
  /** Prov vars innehåll har ändrats — appens resultat för provet ska ersättas. */
  andrade: BokProv[];
  /** Nycklar för prov som appen har läst in men som inte längre finns i filen. */
  borttagna: string[];
  oforandrade: number;
  /** Sant när appens resultat behöver uppdateras. */
  uppdaterad: boolean;
}

/**
 * Jämför boken med det appen läste in senast (null = aldrig inläst). Innehållet
 * avgör, inte bara filens tidsstämpel: ett prov är ändrat när dess innehallsId är ett annat.
 */
export function bokAndringar(tidigare: BokTillstand | null, bok: DigiExamBok): BokAndringar {
  const fore = tidigare?.prov ?? {};
  const nya: BokProv[] = []; const andrade: BokProv[] = []; let oforandrade = 0;
  const kvar = new Set<string>();
  for (const p of bok.prov) {
    const k = bokProvNyckel(p); kvar.add(k);
    if (!(k in fore)) nya.push(p); else if (fore[k] !== innehallsId(p)) andrade.push(p); else oforandrade += 1;
  }
  const borttagna = Object.keys(fore).filter((k) => !kvar.has(k));
  return { nya, andrade, borttagna, oforandrade, uppdaterad: nya.length > 0 || andrade.length > 0 || borttagna.length > 0 };
}
