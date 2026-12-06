/**
 * Del 289 · Gesterna i trendmenyn — ren geometri, utan DOM, så att de går att testa.
 *
 * Svep: åt vilket håll fingret har dragits från där menyn öppnades.
 * Vridning: hur många varv fingret har ritat, medsols eller motsols. Varvet räknas på hur färdriktningen
 * vrider sig, så det spelar ingen roll var på skärmen cirkeln ritas eller hur stor den är.
 */

export type Svep = 'upp' | 'ned' | 'fram' | 'bak';

/** Så långt fingret ska dras för att ett håll ska väljas. */
export const SVEP_TROSKEL = 44;

/** Hållet fingret har dragits åt (skärmens y växer nedåt), eller null när det inte har dragits långt nog. */
export function svepRiktning(dx: number, dy: number, troskel: number = SVEP_TROSKEL): Svep | null {
  if (Math.hypot(dx, dy) < troskel) return null;
  return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'fram' : 'bak') : (dy > 0 ? 'ned' : 'upp');
}

/** Del 310 · Så många grader åt vardera hållet kring upp, ner, fram och bak som räknas som det hållet (60° var). */
export const SVEP_HUVUDVINKEL = 30;
const SVEP_ORDNING: Svep[] = ['upp', 'ned', 'fram', 'bak'];

/**
 * Del 310 · Svepets val: ett håll, eller två när fingret dras mellan två (diagonalt) — då visas båda grupperna.
 * Huvudhållen har 60° var och mellanlägena 30°. Tom lista när fingret inte har dragits långt nog.
 */
export function svepVal(dx: number, dy: number, troskel: number = SVEP_TROSKEL): Svep[] {
  if (Math.hypot(dx, dy) < troskel) return [];
  const vinkel = (Math.atan2(-dy, dx) * 180) / Math.PI;   // 0 = fram, 90 = upp
  const avstand = (mal: number) => { const d = Math.abs(vinkel - mal) % 360; return d > 180 ? 360 - d : d; };
  const hall: Array<[Svep, number]> = [['fram', 0], ['upp', 90], ['bak', 180], ['ned', -90]];
  const narmast = hall.map(([s, m]) => ({ s, d: avstand(m) })).sort((a, b) => a.d - b.d);
  if (narmast[0].d <= SVEP_HUVUDVINKEL) return [narmast[0].s];
  return [narmast[0].s, narmast[1].s].sort((a, b) => SVEP_ORDNING.indexOf(a) - SVEP_ORDNING.indexOf(b));
}

export interface Vridning {
  /** Senaste punkten som räknades. */
  punkt: { x: number; y: number } | null;
  /** Färdriktningen i det senaste steget (radianer), null före första steget. */
  riktning: number | null;
  /** Hur långt fingret har vridit sig medsols respektive motsols (radianer). Vridning åt andra hållet minskar summan, aldrig under noll. */
  medsols: number;
  motsols: number;
}

export const VRIDNING_START: Vridning = { punkt: null, riktning: null, medsols: 0, motsols: 0 };
/** Kortaste steget som räknas — kortare rörelser är darr. */
export const VRID_STEG = 8;
/** Så stor del av ett varv som räcker (ett finger ritar sällan en hel cirkel exakt). */
export const VRID_VARV = 0.85;

/**
 * För in en ny fingerpunkt. `varv`: 'medsols' eller 'motsols' när ett varv just blev fullt (räkningen börjar då om).
 * De två hållen räknas var för sig, så en sväng åt fel håll i början (t.ex. mellan svepet och cirkeln) förstör inte varvet.
 */
export function vrid(v: Vridning, x: number, y: number): { v: Vridning; varv: 'medsols' | 'motsols' | null } {
  if (v.punkt === null) return { v: { ...v, punkt: { x, y }, riktning: null }, varv: null };
  const dx = x - v.punkt.x; const dy = y - v.punkt.y;
  if (Math.hypot(dx, dy) < VRID_STEG) return { v, varv: null };
  const riktning = Math.atan2(dy, dx);
  let { medsols, motsols } = v;
  if (v.riktning !== null) {
    let d = riktning - v.riktning;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    // en tvär vändning (fingret byter håll) är ingen vridning
    if (Math.abs(d) < Math.PI * 0.75) { medsols = Math.max(0, medsols + d); motsols = Math.max(0, motsols - d); }
  }
  const grans = 2 * Math.PI * VRID_VARV;
  const nasta = { punkt: { x, y }, riktning };
  if (medsols >= grans) return { v: { ...nasta, medsols: 0, motsols: 0 }, varv: 'medsols' };
  if (motsols >= grans) return { v: { ...nasta, medsols: 0, motsols: 0 }, varv: 'motsols' };
  return { v: { ...nasta, medsols, motsols }, varv: null };
}

/** Del 306 · Knipzoomen: ett steg per så här många punkter som fingrarna dras isär eller ihop (inte en andel — då blev
 * stegen tätare ju längre isär fingrarna kom, och en vanlig knipning hoppade fem nivåer). */
export const NYP_PX = 80;

/** Del 306 · Ett zoomsteg när fingrarnas avstånd har ändrats `NYP_PX` sedan förra steget: 1 = isär (färre dagar), -1 = ihop. */
export function nypSteg(bas: number, avstand: number, steg: number = NYP_PX): 1 | -1 | 0 {
  if (avstand - bas >= steg) return 1;
  if (bas - avstand >= steg) return -1;
  return 0;
}

/** Del 306 · Så långt ett finger ska dras åt sidan för att bläddra. */
export const BLADDER_PX = 56;

/**
 * Del 306 · Ett svep åt sidan: 1 = fingret drogs åt vänster (nästa), -1 = åt höger (föregående), null = inget svep.
 * Svepet ska gå tydligt åt sidan, och en båge (fingret började rita ett varv) räknas inte.
 */
export function sidsvep(dx: number, dy: number, v: Vridning = VRIDNING_START, troskel: number = BLADDER_PX): 1 | -1 | null {
  if (Math.abs(dx) < troskel || Math.abs(dx) < 1.6 * Math.abs(dy)) return null;
  if (Math.max(v.medsols, v.motsols) > Math.PI / 2) return null;
  return dx < 0 ? 1 : -1;
}

/** Del 306 · Ett mål för en stråle: menyvalets mitt och hur bred strålen ska vara där (halva bredden). */
export interface Stralmal { x: number; y: number; halv: number }

/** Strålens halva bredd vid fingret, och hur långt vid sidan av strålen fingret får vara och ändå följa den. */
export const STRALE_START_HALV = 9;
export const STRALE_MARGINAL = 16;
/** Så långt längs strålen fingret ska komma för att valet ska väljas. */
export const STRALE_VALJ = 0.8;
/**
 * Del 310 · Så långt längs strålen fingret ska ha kommit för att valet ska lysa — och väljas när fingret släpps.
 * Samma i alla svepmenyer: man ska ha svept så långt att man ser strålen.
 */
export const STRALE_LYS = 0.5;

/** Del 310 · Hur långt (0–1) fingrets drag `d` når längs strålen från menyns mitt mot målet `v` (båda relativt mitten). */
export function straleAndel(d: { x: number; y: number }, v: { x: number; y: number }): number {
  const L2 = v.x * v.x + v.y * v.y;
  if (L2 < 1) return 0;
  return Math.max(0, Math.min(1, (d.x * v.x + d.y * v.y) / L2));
}

/**
 * Del 306 · Vilken stråle fingret följer, och hur långt det har kommit (0–1). Strålarna går från där fingret var när
 * menyn öppnades till varje menyval och vidgas till valets bredd. Fingret följer den stråle det ligger inom och vars
 * riktning stämmer bäst med fingrets.
 */
export function straleTraff(start: { x: number; y: number }, mal: ReadonlyArray<Stralmal>, finger: { x: number; y: number }): { i: number; andel: number } | null {
  const fx = finger.x - start.x; const fy = finger.y - start.y;
  const r = Math.hypot(fx, fy);
  if (r < 12) return null;
  let bast: { i: number; andel: number } | null = null;
  let bastCos = -Infinity;
  mal.forEach((m, i) => {
    const vx = m.x - start.x; const vy = m.y - start.y;
    const L = Math.hypot(vx, vy);
    if (L < 1) return;
    const langs = (fx * vx + fy * vy) / L;
    if (langs <= 0) return;
    const andel = Math.min(1, langs / L);
    const tvars = Math.abs(fx * vy - fy * vx) / L;
    if (tvars > STRALE_START_HALV + (m.halv - STRALE_START_HALV) * andel + STRALE_MARGINAL) return;
    const cos = langs / r;
    if (cos > bastCos) { bastCos = cos; bast = { i, andel }; }
  });
  return bast;
}

/** Del 306 · Strålens hörn (fyra punkter) från start till `andel` av vägen mot målet — smal vid fingret, valets bredd vid målet. */
export function stralePunkter(start: { x: number; y: number }, m: Stralmal, andel = 1): Array<{ x: number; y: number }> {
  const vx = m.x - start.x; const vy = m.y - start.y;
  const L = Math.hypot(vx, vy) || 1;
  const nx = -vy / L; const ny = vx / L;
  const a = Math.max(0, Math.min(1, andel));
  const ex = start.x + vx * a; const ey = start.y + vy * a;
  const h0 = STRALE_START_HALV; const h1 = STRALE_START_HALV + (m.halv - STRALE_START_HALV) * a;
  return [
    { x: start.x + nx * h0, y: start.y + ny * h0 }, { x: ex + nx * h1, y: ey + ny * h1 },
    { x: ex - nx * h1, y: ey - ny * h1 }, { x: start.x - nx * h0, y: start.y - ny * h0 },
  ];
}
