/**
 * Del 279 · Anonymt läge: appen visas med elevernas namn utbytta, så att den går att använda och visa för andra.
 *
 * `anonymisera(s)` ger en KOPIA av strukturen att visa: eleverna heter 'Elev 07', e-post, Socrative-id och
 * vårdnadshavare är utbytta, tidigare namn är borta, eleverna ligger i nummerordning (så att platsen i en lista
 * inte röjer vem det är), och namn som står i lärarens egna texter (samtalstexter, veckorapporter,
 * vikarietexter, lektionskort, gruppers arbete, sittplatser) är utbytta mot samma beteckningar. Resultat,
 * planeringar och böcker delas med originalet — de bär elevens id, inte namnet.
 *
 * Den riktiga strukturen ändras aldrig. Allt som sparas går genom `avanonymisera(ny, verklig)`, som sätter
 * tillbaka de riktiga värdena överallt där det som sparas bär en beteckning: ett fält som är orört får exakt
 * sitt riktiga värde tillbaka, och en text som har ändrats i anonymt läge får tillbaka namnen där beteckningarna
 * står kvar. På riktig data är funktionen en no-op.
 *
 * Beteckningarna sparas aldrig. De räknas ur elevernas id och klassernas ordning, så de är desamma tills
 * klasslistan ändras.
 */
import type { Elev, Klass, Struktur } from './typer.js';

/** Domänen i utbytta e-postadresser — `.invalid` går aldrig att skicka till (RFC 2606). */
export const ANONYM_DOMAN = 'anonym.invalid';

type Spar = Array<{ token: string; original: string }>;
/** Vad som gjordes med ett fält: hela värdet byttes, namn i texten byttes, eller fältet togs bort. */
type Falt = { typ: 'hel'; anon: unknown; real: unknown } | { typ: 'text'; spar: Spar } | { typ: 'bort'; real: unknown };

interface Nyckel {
  pseudonym: Map<string, string>;
  nummer: Map<string, string>;
  /** Text som byts i lärarens texter (helt namn, förnamn, e-post) → beteckning. */
  byt: Map<string, string>;
  /** Beteckning → det som sätts tillbaka när inget annat är känt. */
  tillbaka: Map<string, string>;
  re: RegExp;
  perElev: Map<string, { byt: Map<string, string>; re: RegExp }>;
  delar: Map<string, string[]>;
  /** Riktigt objekt → dess anonyma motsvarighet. */
  fram: WeakMap<object, object>;
  elever: Elev[];
}

/** Anonymt objekt → det riktiga det kom ur. Gäller alla nycklar: ett äldre anonymt objekt hittar ändå hem. */
const URSPRUNG = new WeakMap<object, object>();
/** Vad som gjordes med fälten i ett objekt (nyckeln är det anonyma objektet, eller det riktiga när inget byttes). */
const FALT = new WeakMap<object, Map<string, Falt>>();
const NYCKLAR = new WeakMap<Elev[], { klasser: Klass[]; n: Nyckel }>();
const ANONYMA = new WeakMap<Struktur, Struktur>();
const SAMLINGAR = new WeakMap<object, { n: Nyckel; anon: unknown }>();

/** Samlingarna där lärarens egna texter kan nämna elever vid namn. */
const TEXTSAMLINGAR = ['sittplatser', 'samtalsArkiv', 'samtalsUtvarderingar', 'veckorapporter', 'vikarieTexter', 'lektionsplaner', 'gruppLektioner', 'planeringsGrupper', 'studioStod', 'anpassningar'] as const;

const TOKEN = String.raw`Elev (?:\d+|[A-Z]{1,3})|(?:vh\d+\.)?elev\d+@anonym\.invalid`;
const FORE = String.raw`(?<![\p{L}\p{N}])`;
/** Efter namnet: slut på ordet, eller ett genitiv-s ('Omars'). */
const EFTER = String.raw`(?=s?(?![\p{L}\p{N}]))`;
const RE_TILLBAKA = new RegExp(`${FORE}(?:${TOKEN})${EFTER}`, 'gu');
const fly = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const arIdFalt = (k: string): boolean => k === 'id' || k === 'nyckel' || /Ids?$/.test(k);
const arObjekt = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function hash(t: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i += 1) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
const bokstav = (i: number): string => { let ut = ''; let n = i; do { ut = String.fromCharCode(65 + (n % 26)) + ut; n = Math.floor(n / 26) - 1; } while (n >= 0); return ut; };
const namnDelar = (namn: string): string[] => namn.split(/[\s,]+/).filter((d) => d !== '');
/** Förnamnet: första ordet, eller första ordet efter kommat i 'Efternamn, Förnamn'. */
function fornamn(namn: string): string {
  const t = namn.trim();
  return (t.includes(',') ? t.slice(t.indexOf(',') + 1).trim() : t).split(/\s+/)[0] ?? '';
}
function byggRe(byt: Map<string, string>): RegExp {
  const namn = [...byt.keys()].sort((a, b) => b.length - a.length).map(fly);
  // Utan namn: en grupp som aldrig träffar, så att bara beteckningar som redan står i texten hittas
  return new RegExp(`${FORE}(?:(${namn.length > 0 ? namn.join('|') : '(?!)'})|(${TOKEN}))${EFTER}`, 'gu');
}

function reg<T extends object>(n: Nyckel, real: object, anon: T, falt?: Map<string, Falt>): T {
  n.fram.set(real, anon); URSPRUNG.set(anon, real);
  if (falt !== undefined && falt.size > 0) FALT.set(anon, falt);
  return anon;
}

function nyckelFor(s: Struktur): Nyckel {
  const sparad = NYCKLAR.get(s.elever);
  if (sparad !== undefined && sparad.klasser === s.klasser) return sparad.n;
  // Nummerordningen: klasserna i sin ordning, eleverna i varje klass efter en hash av sitt id (inte efter namnet)
  const klassPlats = new Map(s.klasser.map((k, i) => [k.id, i]));
  const ordning = [...s.elever].sort((a, b) => (klassPlats.get(a.klassId) ?? 1e9) - (klassPlats.get(b.klassId) ?? 1e9) || hash(a.id) - hash(b.id) || (a.id < b.id ? -1 : 1));
  const bredd = Math.max(2, String(ordning.length).length);
  const nummer = new Map(ordning.map((e, i) => [e.id, String(i + 1).padStart(bredd, '0')]));
  const pseudonym = new Map(ordning.map((e) => [e.id, `Elev ${nummer.get(e.id)!}`]));
  const byt = new Map<string, string>(); const tillbaka = new Map<string, string>();
  let bokstaver = 0;
  const flertydig = (text: string): void => { const t = `Elev ${bokstav(bokstaver)}`; bokstaver += 1; byt.set(text, t); tillbaka.set(t, text); };
  const grupper = (nyckel: (e: Elev) => string): Map<string, Elev[]> => {
    const ut = new Map<string, Elev[]>();
    for (const e of ordning) { const k = nyckel(e); if (k !== '') ut.set(k, [...(ut.get(k) ?? []), e]); }
    return ut;
  };
  for (const [namn, elever] of grupper((e) => e.namn.trim())) {
    if (elever.length === 1) { byt.set(namn, pseudonym.get(elever[0].id)!); tillbaka.set(pseudonym.get(elever[0].id)!, namn); } else flertydig(namn);
  }
  for (const e of ordning) for (const t of e.tidigareNamn ?? []) if (t.trim() !== '' && !byt.has(t.trim())) byt.set(t.trim(), pseudonym.get(e.id)!);
  for (const [forn, elever] of grupper((e) => fornamn(e.namn))) {
    if (byt.has(forn)) continue;
    if (elever.length === 1) byt.set(forn, pseudonym.get(elever[0].id)!); else flertydig(forn);
  }
  const epost = (e: Elev): string => `elev${nummer.get(e.id)!}@${ANONYM_DOMAN}`;
  const vhEpost = (e: Elev, i: number): string => `vh${i + 1}.elev${nummer.get(e.id)!}@${ANONYM_DOMAN}`;
  for (const e of ordning) {
    if (e.epost !== undefined && e.epost.trim() !== '') { if (!byt.has(e.epost)) byt.set(e.epost, epost(e)); tillbaka.set(epost(e), e.epost); }
    (e.vardnadshavare ?? []).forEach((v, i) => { if (v.epost.trim() !== '') { if (!byt.has(v.epost)) byt.set(v.epost, vhEpost(e, i)); tillbaka.set(vhEpost(e, i), v.epost); } });
  }
  const n: Nyckel = { pseudonym, nummer, byt, tillbaka, re: byggRe(byt), perElev: new Map(), delar: new Map(ordning.map((e) => [e.id, namnDelar(e.namn)])), fram: new WeakMap(), elever: [] };
  n.elever = ordning.map((e) => {
    const falt = new Map<string, Falt>();
    const { tidigareNamn, ...rest } = e;
    const anon: Elev = { ...rest, namn: pseudonym.get(e.id)! };
    falt.set('namn', { typ: 'hel', anon: anon.namn, real: e.namn });
    if (tidigareNamn !== undefined) falt.set('tidigareNamn', { typ: 'bort', real: tidigareNamn });
    if (e.epost !== undefined) { anon.epost = e.epost.trim() === '' ? e.epost : epost(e); falt.set('epost', { typ: 'hel', anon: anon.epost, real: e.epost }); }
    if (e.socrativeId !== undefined) { anon.socrativeId = `anonym-${nummer.get(e.id)!}`; falt.set('socrativeId', { typ: 'hel', anon: anon.socrativeId, real: e.socrativeId }); }
    if (e.vardnadshavare !== undefined) {
      anon.vardnadshavare = reg(n, e.vardnadshavare, e.vardnadshavare.map((v, i) => {
        const vf = new Map<string, Falt>();
        const va = { ...v, epost: v.epost.trim() === '' ? v.epost : vhEpost(e, i), ...(v.namn !== undefined ? { namn: `Vårdnadshavare ${i + 1}` } : {}) };
        vf.set('epost', { typ: 'hel', anon: va.epost, real: v.epost });
        if (v.namn !== undefined) vf.set('namn', { typ: 'hel', anon: va.namn, real: v.namn });
        return reg(n, v, va, vf);
      }));
    }
    return reg(n, e, anon, falt);
  });
  reg(n, s.elever, n.elever);
  NYCKLAR.set(s.elever, { klasser: s.klasser, n });
  return n;
}

/** Byter namn i en text. `elevId`: texten handlar om den eleven — då byts alla delar av elevens namn. */
function maskera(text: string, n: Nyckel, elevId?: string): { text: string; spar: Spar } {
  let byt = n.byt; let re = n.re;
  const egen = elevId !== undefined ? n.pseudonym.get(elevId) : undefined;
  if (elevId !== undefined && egen !== undefined) {
    let p = n.perElev.get(elevId);
    if (p === undefined) {
      const b = new Map(n.byt);
      for (const d of n.delar.get(elevId) ?? []) b.set(d, egen);
      p = { byt: b, re: byggRe(b) }; n.perElev.set(elevId, p);
    }
    byt = p.byt; re = p.re;
  }
  const spar: Spar = [];
  re.lastIndex = 0;
  const ut = text.replace(re, (m: string, namn: string | undefined, bokstavlig: string | undefined) => {
    // En beteckning som redan står i den riktiga texten ('Elev A' i en uppgift) ska komma tillbaka som den är
    if (bokstavlig !== undefined || namn === undefined || namn === '') { spar.push({ token: m, original: m }); return m; }
    const t = byt.get(namn) ?? namn;
    spar.push({ token: t, original: namn });
    return t;
  });
  return { text: ut, spar };
}

/** Sätter tillbaka namnen i en text: först i den ordning de byttes (spåret), sedan beteckningens eget namn. */
function omvand(text: string, n: Nyckel, spar: Spar): string {
  const koer = new Map<string, string[]>();
  for (const sp of spar) koer.set(sp.token, [...(koer.get(sp.token) ?? []), sp.original]);
  RE_TILLBAKA.lastIndex = 0;
  return text.replace(RE_TILLBAKA, (m: string) => {
    const ko = koer.get(m);
    if (ko !== undefined && ko.length > 0) return ko.shift()!;
    return n.tillbaka.get(m) ?? m;
  });
}

function maskNod(v: unknown, n: Nyckel, elevId: string | undefined): unknown {
  if (Array.isArray(v)) {
    const falt = new Map<string, Falt>(); let andrad = false;
    const ut = v.map((x: unknown, i) => {
      if (typeof x === 'string') {
        const m = maskera(x, n, elevId);
        if (m.spar.length > 0) falt.set(String(i), { typ: 'text', spar: m.spar });
        if (m.text !== x) andrad = true;
        return m.text;
      }
      const y = maskNod(x, n, elevId);
      if (y !== x) andrad = true;
      return y;
    });
    if (!andrad) { if (falt.size > 0) FALT.set(v, falt); return v; }
    return reg(n, v, ut, falt);
  }
  if (!arObjekt(v)) return v;
  const egen = typeof v.elevId === 'string' && n.pseudonym.has(v.elevId) ? v.elevId : elevId;
  const egenElev = typeof v.elevId === 'string' ? n.pseudonym.get(v.elevId) : undefined;
  const falt = new Map<string, Falt>(); let andrad = false;
  const ut: Record<string, unknown> = {};
  for (const k of Object.keys(v)) {
    const x = v[k];
    if (arIdFalt(k)) { ut[k] = x; continue; }
    if (typeof x === 'string') {
      // Elevens namn i en arkiverad post och namnet i en sittplats byts helt mot elevens beteckning
      if (egenElev !== undefined && (k === 'namn' || (k === 'text' && typeof v.rad === 'number'))) {
        ut[k] = egenElev; falt.set(k, { typ: 'hel', anon: egenElev, real: x }); if (x !== egenElev) andrad = true;
        continue;
      }
      const m = maskera(x, n, egen);
      if (m.spar.length > 0) falt.set(k, { typ: 'text', spar: m.spar });
      if (m.text !== x) andrad = true;
      ut[k] = m.text; continue;
    }
    const y = maskNod(x, n, egen);
    if (y !== x) andrad = true;
    ut[k] = y;
  }
  if (!andrad) { if (falt.size > 0) FALT.set(v, falt); return v; }
  return reg(n, v, ut, falt);
}

function maskSamling(namn: (typeof TEXTSAMLINGAR)[number], v: object, n: Nyckel): unknown {
  const sparad = SAMLINGAR.get(v);
  if (sparad !== undefined && sparad.n === n) return sparad.anon;
  let anon: unknown;
  if (namn === 'samtalsUtvarderingar') {
    // Nyckeln är 'elevId|ämnesId' — texten handlar om den eleven
    const real = v as Record<string, unknown>; const ut: Record<string, unknown> = {}; let andrad = false;
    for (const k of Object.keys(real)) { ut[k] = maskNod(real[k], n, k.split('|')[0]); if (ut[k] !== real[k]) andrad = true; }
    anon = andrad ? reg(n, v, ut) : v;
  } else anon = maskNod(v, n, undefined);
  SAMLINGAR.set(v, { n, anon });
  return anon;
}

/** Strukturen att VISA i anonymt läge. Samma objekt lämnas ut så länge strukturen är densamma. */
export function anonymisera(s: Struktur): Struktur {
  const sparad = ANONYMA.get(s);
  if (sparad !== undefined) return sparad;
  const n = nyckelFor(s);
  const ut: Record<string, unknown> = { ...s, elever: n.elever };
  for (const k of TEXTSAMLINGAR) { const v = s[k]; if (v !== undefined) ut[k] = maskSamling(k, v, n); }
  const anon = ut as unknown as Struktur;
  ANONYMA.set(s, anon); URSPRUNG.set(anon, s);
  return anon;
}

/** Elevens beteckning i anonymt läge ('Elev 07'). */
export function elevPseudonym(s: Struktur, elevId: string): string | undefined {
  return nyckelFor(s).pseudonym.get(elevId);
}

/** En text (ett meddelande, en rubrik) med elevernas namn utbytta mot beteckningarna. `s` är den RIKTIGA strukturen. */
export function anonymText(s: Struktur, text: string): string {
  return maskera(text, nyckelFor(s)).text;
}

/** true = strukturen är en anonym kopia, orörd sedan `anonymisera`. */
export function arAnonymKopia(s: Struktur): boolean {
  return URSPRUNG.has(s);
}

function likaDjupt(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => likaDjupt(x, b[i]));
  if (arObjekt(a) && arObjekt(b)) { const ka = Object.keys(a); return ka.length === Object.keys(b).length && ka.every((k) => likaDjupt(a[k], b[k])); }
  return false;
}

/** Det riktiga elementet som ett element i en lista hör till: samma id (eller elev, eller grupp + ämne + lektion), annars samma plats. */
function kandidatSokare(real: unknown): (e: unknown, i: number, langd: number) => unknown {
  if (!Array.isArray(real)) return () => undefined;
  const nyckel = (x: unknown): string | null => {
    if (!arObjekt(x)) return null;
    if (typeof x.id === 'string') return `id:${x.id}`;
    if (typeof x.gruppId === 'string' && typeof x.nyckel === 'string') return `gl:${x.gruppId}|${String(x.amneId)}|${x.nyckel}`;
    if (typeof x.elevId === 'string') return `e:${x.elevId}`;
    if (typeof x.amneId === 'string') return `a:${x.amneId}`;
    return null;
  };
  const karta = new Map<string, unknown>();
  for (const x of real) { const k = nyckel(x); if (k !== null && !karta.has(k)) karta.set(k, x); }
  return (e, i, langd) => { const k = nyckel(e); return k !== null ? karta.get(k) : (langd === real.length ? real[i] : undefined); };
}

/** `texter`: fälten utan känt ursprung får sina beteckningar tillbakabytta (lärarens texter) — elevposter får det inte. */
function aterstall(nod: unknown, real: unknown, n: Nyckel, texter: boolean): unknown {
  if (nod === real || typeof nod !== 'object' || nod === null) return nod;
  const urs = URSPRUNG.get(nod);
  if (urs !== undefined) return urs;
  const anonKand = typeof real === 'object' && real !== null ? (n.fram.get(real) ?? real) : undefined;
  const falt = anonKand !== undefined ? FALT.get(anonKand) : undefined;
  if (Array.isArray(nod)) {
    const sok = kandidatSokare(real); let andrad = false;
    const ut = nod.map((x: unknown, i) => {
      let y: unknown = x;
      if (typeof x === 'string') {
        // En text i en lista: samma som den anonyma på någon plats → den riktiga därifrån
        const j = Array.isArray(anonKand) ? anonKand.indexOf(x) : -1;
        y = j >= 0 && Array.isArray(real) ? real[j] : (texter ? omvand(x, n, []) : x);
      } else y = aterstall(x, sok(x, i, nod.length), n, texter);
      if (y !== x) andrad = true;
      return y;
    });
    return andrad ? ut : nod;
  }
  if (!arObjekt(nod)) return nod;
  const realObj = arObjekt(real) ? real : undefined;
  let andrad = false; let urAnonym = false;
  const ut: Record<string, unknown> = {};
  for (const k of Object.keys(nod)) {
    const x = nod[k]; let y: unknown = x;
    const f = falt?.get(k);
    if (arIdFalt(k)) y = x;
    else if (f?.typ === 'hel') { if (likaDjupt(x, f.anon) && !likaDjupt(x, f.real)) { y = f.real; urAnonym = true; } }
    else if (typeof x === 'string') {
      if (f?.typ === 'text') y = omvand(x, n, f.spar);
      else if (texter && x !== realObj?.[k]) y = omvand(x, n, []);
    } else y = aterstall(x, realObj?.[k], n, texter);
    if (y !== x) andrad = true;
    ut[k] = y;
  }
  // Fält som togs bort i den anonyma kopian (tidigare namn) kommer tillbaka när objektet kommer ur kopian
  if (urAnonym && falt !== undefined) for (const [k, f] of falt) if (f.typ === 'bort' && !(k in nod)) { ut[k] = f.real; andrad = true; }
  return andrad ? ut : nod;
}

/**
 * Det som ska SPARAS: `ny` med de riktiga värdena tillbaka överallt där den bär anonyma. `verklig` är den riktiga
 * strukturen som den anonyma kopian visades ur. Riktig data lämnas orörd (samma objekt tillbaka).
 */
export function avanonymisera(ny: Struktur, verklig: Struktur): Struktur {
  if (ny === verklig) return ny;
  const hel = URSPRUNG.get(ny);
  if (hel !== undefined) return hel as Struktur;
  const n = nyckelFor(verklig);
  const anon = anonymisera(verklig);
  let ut = ny;
  const satt = (k: string, v: unknown): void => { ut = { ...ut, [k]: v } as Struktur; };
  if (ny.elever !== verklig.elever) {
    let elever = aterstall(ny.elever, verklig.elever, n, false) as Elev[];
    // Den anonyma kopian har eleverna i nummerordning — kom listan därifrån får den sin riktiga ordning tillbaka
    const riktig = new Map(verklig.elever.map((e, i) => [e.id, i]));
    const gemensamma = elever.filter((e) => riktig.has(e.id)).map((e) => e.id);
    const anonOrdning = anon.elever.map((e) => e.id).filter((id) => gemensamma.includes(id));
    const riktigOrdning = verklig.elever.map((e) => e.id).filter((id) => gemensamma.includes(id));
    if (gemensamma.length > 1 && gemensamma.join('|') === anonOrdning.join('|') && gemensamma.join('|') !== riktigOrdning.join('|')) {
      elever = [...elever].map((e, i) => ({ e, i })).sort((a, b) => (riktig.get(a.e.id) ?? 1e9 + a.i) - (riktig.get(b.e.id) ?? 1e9 + b.i)).map((x) => x.e);
    }
    if (elever !== ny.elever) satt('elever', elever);
  }
  for (const k of TEXTSAMLINGAR) {
    const v = ny[k];
    if (v === undefined || v === verklig[k]) continue;
    const r = aterstall(v, verklig[k], n, true);
    if (r !== v) satt(k, r);
  }
  return ut;
}
