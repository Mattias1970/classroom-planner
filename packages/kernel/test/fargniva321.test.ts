import { describe, expect, it } from 'vitest';
import {
  avvecklaAutomatiskRiskzon, dagarEfter, elevTrend2v, elevensFarg, fargGrupper, fargPunkter, flyttaTillGron, forlangGron, gronStatus, gronUtvarderingar,
  importeraResultat, klassensGrupper, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, noteraGronSamtal, noteraRodSamtal,
  riskzonGronForslag, rodStatus, rodUtvarderingar, rullandeSnitt, sparaGrupp, synkaGronaFlyttar, tillbakaFranGron, tomStruktur,
  type Struktur,
} from '../src/index.js';

const IDAG = '2026-12-09';

/** 8B med matematik: Anna Berg, Omar Ali, Pia Provlund. */
function klass(): Struktur {
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '26/27', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'ma', klassId: 'k', namn: 'Matematik', schema: [{ dag: 1, start: '10:00', slut: '11:00' }] });
  for (const [id, namn] of [['e1', 'Anna Berg'], ['e2', 'Omar Ali'], ['e3', 'Pia Provlund']]) s = laggTillElev(s, { id, klassId: 'k', namn, grupp: 'A' });
  return s;
}
/** Ett Magma-test för en elev (procent av 10 uppgifter). */
function magma(s: Struktur, prov: string, datum: string, namn: string, procent: number): Struktur {
  return importeraResultat(s, { klassId: 'k', amneId: 'ma', kalla: 'magma', prov, datum, rader: [{ namn, poang: procent / 10, maxPoang: 10 }] }).s;
}

describe('Del 321 · elevens färg: Blå om inget annat gäller', () => {
  it('Blå utan grupp, Grön (Blå) i en grön grupp, Röd i en röd grupp; den temporärt gröna står också i Blå som Temp Grön', () => {
    let s = klass();
    expect(elevensFarg(s, 'e1')).toMatchObject({ farg: 'bla', grund: 'bla', etikett: 'Blå', temp: null });
    s = sparaGrupp(s, { klassId: 'k', namn: 'Grön', elevIds: ['e2'], niva: 'stod' }).s;
    s = sparaGrupp(s, { klassId: 'k', namn: 'Röd', elevIds: ['e3'], niva: 'hogre' }).s;
    expect(elevensFarg(s, 'e2')).toMatchObject({ farg: 'gron', grund: 'bla', etikett: 'Grön (Blå)' });
    expect(elevensFarg(s, 'e3')).toMatchObject({ farg: 'rod', etikett: 'Röd' });
    const fg = fargGrupper(s, 'k');
    expect(fg.gron.map((x) => x.elev.namn)).toEqual(['Omar Ali']);
    expect(fg.bla.map((x) => [x.elev.namn, x.tempGron])).toEqual([['Anna Berg', false], ['Omar Ali', true]]);
    expect(fg.rod.map((x) => x.elev.namn)).toEqual(['Pia Provlund']);
  });
  it('en ny grupp ändrar bara de valda: de byter färg, de andra ligger kvar i sina färggrupper', () => {
    let s = klass();
    s = sparaGrupp(s, { klassId: 'k', namn: 'Röd', elevIds: ['e1', 'e3'], niva: 'hogre' }).s;
    const r = sparaGrupp(s, { klassId: 'k', namn: 'Grön', elevIds: ['e3'], niva: 'stod' });
    const grupper = klassensGrupper(r.s, 'k');
    expect(grupper.find((g) => g.namn === 'Röd')!.elevIds).toEqual(['e1']);
    expect(grupper.find((g) => g.namn === 'Grön')!.elevIds).toEqual(['e3']);
    expect(elevensFarg(r.s, 'e1').farg).toBe('rod');
    expect(elevensFarg(r.s, 'e2').farg).toBe('bla');
  });
});

describe('Del 321 · temporärt Grön och utvärderingen varannan vecka', () => {
  it('flytt till Grön: gruppen Grön skapas, utvärdering om två veckor; en elev från Röd går tillbaka till sin röda grupp', () => {
    let s = sparaGrupp(klass(), { klassId: 'k', namn: 'Röd', elevIds: ['e3'], niva: 'hogre' }).s;
    const fore = JSON.stringify(s);
    const r = flyttaTillGron(s, { elevId: 'e3', idag: IDAG });
    expect(JSON.stringify(s)).toBe(fore);
    expect(r.skapad).toBe(true);
    s = r.s;
    expect(klassensGrupper(s, 'k').map((g) => [g.namn, g.elevIds])).toEqual([['Grön', ['e3']], ['Röd', []]]);
    expect(s.tempGron).toMatchObject([{ elevId: 'e3', fran: IDAG, grund: 'rod', nasta: '2026-12-23' }]);
    expect(elevensFarg(s, 'e3').etikett).toBe('Grön (Röd)');
    s = tillbakaFranGron(s, 'e3', { datum: '2026-12-23', exitSnitt: 80, antalExit: 3, pratat: true, startuppgifter: 'bra' });
    expect(klassensGrupper(s, 'k').map((g) => [g.namn, g.elevIds])).toEqual([['Grön', []], ['Röd', ['e3']]]);
    expect(s.tempGron?.[0]).toMatchObject({ avslutad: '2026-12-23', utvarderingar: [{ beslut: 'tillbaka', exitSnitt: 80, pratat: true, startuppgifter: 'bra' }] });
    expect(elevensFarg(s, 'e3').farg).toBe('rod');
  });
  it('underlaget: exit tickets sedan flytten och snittet de senaste två veckorna — minst 70 % föreslår Blå', () => {
    let s = flyttaTillGron(klass(), { elevId: 'e2', idag: '2026-11-20' }).s;
    s = magma(s, 'Exit 2.1a', '2026-11-18', 'Omar Ali', 30);          // före flytten — räknas inte
    s = magma(s, 'Exit 2.3a', '2026-11-24', 'Omar Ali', 60);          // efter flytten men utanför två veckor
    s = magma(s, 'Exit 2.4a', '2026-11-30', 'Omar Ali', 70);
    s = magma(s, 'Exit 2.5b', '2026-12-04', 'Omar Ali', 80);
    s = magma(s, 'Öva efter avsnitt 2.5', '2026-12-05', 'Omar Ali', 0);   // övning — räknas inte
    const g = gronStatus(s, 'e2', IDAG)!;
    expect(g).toMatchObject({ fran: '2026-11-20', nasta: '2026-12-04', dags: true, snitt2v: 75, antal2v: 2, forslag: 'tillbaka', grund: 'bla' });
    expect(g.exitSedan.map((p) => p.procent)).toEqual([60, 70, 80]);
    // Två veckor till: nästa utvärdering om två veckor
    s = forlangGron(s, 'e2', { datum: IDAG, exitSnitt: 75, antalExit: 2, pratat: true });
    expect(gronStatus(s, 'e2', IDAG)).toMatchObject({ nasta: '2026-12-23', dags: false, senaste: { beslut: 'forlang' } });
    expect(gronUtvarderingar(s, IDAG, 'k').map((x) => x.namn)).toEqual(['Omar Ali']);
  });
  it('under 70 % föreslås två veckor till; utan exit tickets saknas underlag', () => {
    let s = flyttaTillGron(klass(), { elevId: 'e2', idag: '2026-11-20' }).s;
    expect(gronStatus(s, 'e2', IDAG)!.forslag).toBe('underlag');
    s = magma(s, 'Exit 2.5b', '2026-12-04', 'Omar Ali', 50);
    expect(gronStatus(s, 'e2', IDAG)).toMatchObject({ snitt2v: 50, forslag: 'stanna' });
  });
  it('flyttar i grupperna följs: in i en grön grupp öppnar en temporär plats, ut ur den avslutar den', () => {
    let s = sparaGrupp(klass(), { klassId: 'k', namn: 'Grön', elevIds: ['e1'], niva: 'stod' }).s;
    s = synkaGronaFlyttar(s, 'k', IDAG);
    expect(s.tempGron).toMatchObject([{ elevId: 'e1', fran: IDAG, grund: 'bla' }]);
    expect(synkaGronaFlyttar(s, 'k', IDAG)).toBe(s);   // idempotent
    const g = klassensGrupper(s, 'k')[0];
    s = sparaGrupp(s, { id: g.id, klassId: 'k', namn: 'Grön', elevIds: ['e2'] }).s;
    s = synkaGronaFlyttar(s, 'k', '2026-12-10');
    expect(s.tempGron?.map((t) => [t.elevId, t.avslutad])).toEqual([['e1', '2026-12-10'], ['e2', undefined]]);
  });
});

describe('Del 321 · Röd nivå: över 90 % på exit tickets och diagnoser de senaste två veckorna', () => {
  const rod = () => sparaGrupp(klass(), { klassId: 'k', namn: 'Röd', elevIds: ['e3'], niva: 'hogre' }).s;
  it('lever upp till Röd nivå; exit tickets i Socrative räknas inte när Magma har exit tickets', () => {
    let s = magma(rod(), 'Exit 2.4a', '2026-12-01', 'Pia Provlund', 100);
    s = magma(s, 'Exit 2.5b', '2026-12-04', 'Pia Provlund', 90);
    s = importeraResultat(s, { klassId: 'k', amneId: 'ma', kalla: 'socrative-exit', prov: 'Matte8BB', datum: '2026-12-05', rader: [{ namn: 'Pia Provlund', poang: 1, maxPoang: 10 }] }).s;
    expect(fargPunkter(s, 'k', 'e3', 'ma').map((p) => p.prov)).toEqual(['Exit 2.4a', 'Exit 2.5b']);
    expect(rodStatus(s, 'e3', 'ma', IDAG)).toMatchObject({ lage: 'rod', exitSnitt: 95, antalExit: 2, sedan: null });
  });
  it('en diagnos på 90 % eller lägre: statusen ska utvärderas — efter två veckor under Röd nivå: prata med eleven', () => {
    let s = magma(rod(), 'Exit 2.4a', '2026-12-01', 'Pia Provlund', 100);
    s = magma(s, 'Kap 2 Diagnos', '2026-12-07', 'Pia Provlund', 80);
    expect(rodStatus(s, 'e3', 'ma', IDAG)).toMatchObject({ lage: 'utvardera', sedan: '2026-12-07', diagnosSnitt: 80 });
    s = magma(s, 'Exit 3.1 a', '2026-12-15', 'Pia Provlund', 85);
    expect(rodStatus(s, 'e3', 'ma', '2026-12-21')).toMatchObject({ lage: 'prata', sedan: '2026-12-07' });
    expect(rodUtvarderingar(s, '2026-12-21', 'k').map((r) => [r.namn, r.lage])).toEqual([['Pia Provlund', 'prata']]);
    s = noteraRodSamtal(s, 'e3', 'ma', '2026-12-21');
    expect(rodStatus(s, 'e3', 'ma', '2026-12-22')!.lage).toBe('pratat');
  });
  it('utan resultat de senaste två veckorna saknas underlag', () => {
    expect(rodStatus(rod(), 'e3', 'ma', IDAG)!.lage).toBe('underlag');
  });
});

describe('Del 321 · Riskzon: prata med eleven om Grön — ingen automatisk flytt', () => {
  /** Omar hamnar i Riskzon (låga läxförhör och exit tickets i Socrative). */
  function riskzon(): Struktur {
    let s = klass();
    const imp = (kalla: 'socrative-laxforhor' | 'socrative-exit', prov: string, datum: string, p: number[]) => {
      s = importeraResultat(s, { klassId: 'k', amneId: 'ma', kalla, prov, datum, rader: [
        { namn: 'Anna Berg', poang: p[0], maxPoang: 10 }, { namn: 'Omar Ali', poang: p[1], maxPoang: 10 }, { namn: 'Pia Provlund', poang: p[2], maxPoang: 10 }] }).s;
    };
    imp('socrative-exit', 'E1', '2026-12-02', [6, 3, 9]);
    imp('socrative-laxforhor', 'L1', '2026-12-07', [7, 4, 10]);
    imp('socrative-exit', 'E2', '2026-12-07', [8, 4, 10]);
    imp('socrative-laxforhor', 'L2', '2026-12-09', [9, 5, 10]);
    imp('socrative-exit', 'E3', '2026-12-09', [10, 2, 10]);
    return s;
  }
  it('eleven i Riskzon föreslås ett samtal; stannar eleven vilar förslaget två veckor; flyttad till Grön föreslås hen inte', () => {
    const s = riskzon();
    const f = riskzonGronForslag(s, IDAG, 'k');
    expect(f.map((x) => [x.namn, x.amnen.map((a) => a.amnesNamn)])).toEqual([['Omar Ali', ['Matematik']]]);
    const stannar = noteraGronSamtal(s, 'e2', IDAG);
    expect(riskzonGronForslag(stannar, dagarEfter(IDAG, 13), 'k')).toEqual([]);
    expect(riskzonGronForslag(stannar, dagarEfter(IDAG, 14), 'k')).toHaveLength(1);
    expect(riskzonGronForslag(flyttaTillGron(s, { elevId: 'e2', idag: IDAG }).s, IDAG, 'k')).toEqual([]);
  });
  it('en grupp som tog med Riskzon automatiskt får eleverna som temporärt gröna och slutar ta med Riskzon (idempotent)', () => {
    const { s: s0, id } = sparaGrupp(riskzon(), { klassId: 'k', namn: 'Stödgruppen', elevIds: [], niva: 'stod', automatisk: 'riskzon' });
    const r = avvecklaAutomatiskRiskzon(s0, IDAG);
    expect(r.flyttade).toEqual([{ elevId: 'e2', gruppId: id }]);
    const g = klassensGrupper(r.s, 'k')[0];
    expect(g.automatisk).toBeUndefined();
    expect(g.elevIds).toEqual(['e2']);
    expect(r.s.tempGron).toMatchObject([{ elevId: 'e2', grund: 'bla' }]);
    expect(avvecklaAutomatiskRiskzon(r.s, IDAG).flyttade).toEqual([]);
  });
});

describe('Del 321 · rullande 2-veckorssnitt: på väg upp, kvar eller på väg ned', () => {
  it('snittet vid varje resultatdag räknas på de fjorton dagarna fram till dagen', () => {
    expect(rullandeSnitt([{ datum: '2026-11-01', procent: 50 }, { datum: '2026-11-10', procent: 70 }, { datum: '2026-11-20', procent: 90 }])).toEqual([
      { datum: '2026-11-01', snitt: 50, antal: 1 }, { datum: '2026-11-10', snitt: 60, antal: 2 }, { datum: '2026-11-20', snitt: 80, antal: 2 },
    ]);
  });
  it('Grön elev över 70 % är på väg upp mot Blå; Blå elev under 70 % på väg ned; Röd elev med diagnos under 90 % på väg ned', () => {
    let s = flyttaTillGron(klass(), { elevId: 'e2', idag: '2026-11-20' }).s;
    s = sparaGrupp(s, { klassId: 'k', namn: 'Röd', elevIds: ['e3'], niva: 'hogre' }).s;
    for (const [namn, p] of [['Omar Ali', 80], ['Anna Berg', 60], ['Pia Provlund', 100]] as const) {
      s = magma(s, 'Exit 2.4a', '2026-11-25', namn, p);
      s = magma(s, 'Exit 2.5b', '2026-12-04', namn, p);
    }
    expect(elevTrend2v(s, 'e2', IDAG)).toMatchObject({ nu: 80, band: 'bla', riktning: 'upp', text: 'På väg upp mot Blå', andring: 0 });
    expect(elevTrend2v(s, 'e1', IDAG)).toMatchObject({ nu: 60, band: 'gron', riktning: 'ned', text: 'På väg ned mot Grön' });
    expect(elevTrend2v(s, 'e3', IDAG)).toMatchObject({ nu: 100, riktning: 'kvar', text: 'Kvar i Röd' });
    s = magma(s, 'Kap 2 Diagnos', '2026-12-07', 'Pia Provlund', 85);
    expect(elevTrend2v(s, 'e3', IDAG)!.riktning).toBe('ned');
    expect(elevTrend2v(klass(), 'e1', IDAG)).toMatchObject({ riktning: 'underlag', text: 'Inga exit tickets de senaste två veckorna' });
  });
});
