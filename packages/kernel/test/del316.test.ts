/**
 * Del 316 · Startuppgifter i datarepot: filnamnen läses (kapitel, lektion, version, facit), lektionen får sin
 * startuppgift ur planeringens lektionsnummer eller lärarens val, och antalet ex per version räknas ur grupperna.
 */
import { describe, expect, it } from 'vitest';
import {
  INGEN_STARTUPPGIFT, START_NIVA_FOR, amnesPlanFor, bokFromImport, importeraResultat, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, lasStartuppgiftFil,
  lektionensStartuppgift, lektionsnummerIKapitel, registreraPlanering, resetIdRaknare, sattStartuppgift, skapaRiskzonGrupp, sparaBok, sparaGrupp, startuppgiftAntal, startuppgiftMapp,
  startuppgiftNamn, startuppgiftSokvag, startuppgiftensFiler, tomStruktur, type StartuppgiftFil, type Struktur,
} from '../src/index.js';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'liber-matematik-y', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '2': { name: 'Samband', col: '#2f5aa8' }, '3': { name: 'Geometri', col: '#a82f2f' } } },
  lektioner: {
    '2': [
      { id: 1, type: 'regular', avsnitt: '2.1 Andelar', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
      { id: 2, type: 'regular', avsnitt: '2.2 Procent', del: 1, ett: '1–10', två: '11–20', tre: '21–30' },
      { id: 3, type: 'exam', avsnitt: 'Prov kapitel 2', del: 1 },
    ],
    '3': [{ id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '21–30' }],
  },
}));
const BI = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'bi', titel: 'Spektrum Biologi', förlag: 'Liber', ämne: 'Biologi', årskurs: 8, kapitelMeta: { '6': { name: 'Kroppen', col: '#2fa85a' } } },
  lektioner: { '6': [{ id: 1, type: 'regular', avsnitt: '6.1 Celler', del: 1 }] },
}));

/** 8B: fem elever, matematik måndag och onsdag, biologi tisdag. Omar i Riskzon i matematik. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(sparaBok(s, MA), BI);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'MaNO' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  for (const [id, namn] of [['e1', 'Anna Berg'], ['e2', 'Omar Ali'], ['e3', 'Pia Provlund'], ['e4', 'Ted Testsson'], ['e5', 'Olle Övnegård']]) s = laggTillElev(s, { id, klassId: 'b', namn, grupp: 'A' });
  s = laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', bokId: 'liber-matematik-y', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  s = laggTillAmne(s, { id: 'biB', klassId: 'b', namn: 'Biologi', bokId: 'bi', schema: [{ dag: 2, start: '10:00', slut: '11:00' }] });
  s = registreraPlanering(s, { id: 'p-ma', amneId: 'maB', bokId: 'liber-matematik-y', skapad: '2026-11-01' });
  s = registreraPlanering(s, { id: 'p-bi', amneId: 'biB', bokId: 'bi', skapad: '2026-11-01' });
  const imp = (kalla: 'socrative-laxforhor' | 'socrative-exit', prov: string, datum: string, p: number[]) => {
    s = importeraResultat(s, { klassId: 'b', amneId: 'maB', kalla, prov, datum, rader: [
      { namn: 'Anna Berg', poang: p[0], maxPoang: 10 }, { namn: 'Omar Ali', poang: p[1], maxPoang: 10 }, { namn: 'Pia Provlund', poang: p[2], maxPoang: 10 }] }).s;
  };
  imp('socrative-exit', 'E1', '2026-12-02', [6, 3, 9]);
  imp('socrative-laxforhor', 'L1', '2026-12-07', [7, 4, 10]);
  imp('socrative-exit', 'E2', '2026-12-07', [8, 4, 10]);
  imp('socrative-laxforhor', 'L2', '2026-12-09', [9, 5, 10]);
  imp('socrative-exit', 'E3', '2026-12-09', [10, 2, 10]);
  return s;
}
const IDAG = '2026-11-30';
const fil = (sokvag: string) => lasStartuppgiftFil(sokvag)!;

describe('Del 316 · filnamnen', () => {
  it('läser kapitel, lektion, version och facit — också med understreck, utan mellanslag och i andra skrivsätt', () => {
    expect(lasStartuppgiftFil('material/startuppgifter/liber-matematik-y/kap2/Kap 2 - Start Lektion 5 - grön.pdf')).toEqual({
      sokvag: 'material/startuppgifter/liber-matematik-y/kap2/Kap 2 - Start Lektion 5 - grön.pdf', filnamn: 'Kap 2 - Start Lektion 5 - grön.pdf', bokId: 'liber-matematik-y',
      kapitel: 2, lektion: 5, niva: 'gron', facit: false, typ: 'pdf',
    });
    expect(fil('Kap 2 - Start Lektion 5 - Blå facit.docx')).toMatchObject({ kapitel: 2, lektion: 5, niva: 'bla', facit: true, typ: 'docx', bokId: null });
    expect(fil('Kap2_Start_L12_rod.pdf')).toMatchObject({ kapitel: 2, lektion: 12, niva: 'rod', facit: false });
    expect(fil('Kapitel 3 – Startuppgift lektion 1 (RÖD) Facit.pdf')).toMatchObject({ kapitel: 3, lektion: 1, niva: 'rod', facit: true });
    expect(fil('Kap 2 - Start Lektion 5.pdf')).toMatchObject({ niva: null, facit: false });
    // Ett ord som bara innehåller färgen räknas inte
    expect(fil('Kap 2 - Start Lektion 5 - produktion.pdf').niva).toBeNull();
    expect(lasStartuppgiftFil('Provlapp kapitel 2.pdf')).toBeNull();
  });

  it('namnet, mappen och sökvägen för en uppladdad fil', () => {
    expect(startuppgiftNamn(2, 5)).toBe('Kap 2 - Start Lektion 5');
    expect(startuppgiftMapp('liber-matematik-y', 2)).toBe('material/startuppgifter/liber-matematik-y/kap2');
    expect(startuppgiftSokvag('liber-matematik-y', 'Kap 2 - Start Lektion 5 - grön.pdf')).toBe('material/startuppgifter/liber-matematik-y/kap2/Kap 2 - Start Lektion 5 - grön.pdf');
    expect(startuppgiftSokvag('liber-matematik-y', 'Diagnos.pdf')).toBeNull();
  });
});

describe('Del 316 · lektionens startuppgift', () => {
  it('lektionsnumret räknas inom kapitlet i planeringens ordning', () => {
    const plan = amnesPlanFor(bygg(), 'maB', IDAG, false)!.a;
    expect(plan.map((_, i) => `${plan[i].kapitel}:${lektionsnummerIKapitel(plan, i)}`)).toEqual(['2:1', '2:2', '2:3', '3:1']);
    expect(lektionsnummerIKapitel(plan, 99)).toBeNull();
  });

  it('matematiken förväntar sig startuppgifter utom på prov; biologin gör det inte', () => {
    const s = bygg();
    expect(lektionensStartuppgift(s, 'maB', 1, IDAG)).toMatchObject({ namn: 'Kap 2 - Start Lektion 2', kapitel: 2, lektion: 2, kalla: 'planering', vantas: true, bokId: 'liber-matematik-y' });
    expect(lektionensStartuppgift(s, 'maB', 2, IDAG)).toMatchObject({ namn: 'Kap 2 - Start Lektion 3', vantas: false });
    expect(lektionensStartuppgift(s, 'biB', 0, IDAG)).toMatchObject({ namn: 'Kap 6 - Start Lektion 1', vantas: false });
    expect(lektionensStartuppgift(s, 'maB', 42, IDAG)).toBeNull();
  });

  it('läraren kan välja en annan startuppgift eller ingen — valet följer lektionens nyckel', () => {
    const s0 = bygg();
    const nyckel = lektionensStartuppgift(s0, 'maB', 1, IDAG)!.nyckel;
    let s = sattStartuppgift(s0, 'maB', nyckel, 'kap 2 start lektion 7');
    expect(lektionensStartuppgift(s, 'maB', 1, IDAG)).toMatchObject({ namn: 'Kap 2 - Start Lektion 7', kalla: 'larare', vantas: true });
    s = sattStartuppgift(s, 'maB', nyckel, INGEN_STARTUPPGIFT);
    expect(lektionensStartuppgift(s, 'maB', 1, IDAG)).toMatchObject({ namn: null, kalla: 'ingen', vantas: false });
    s = sattStartuppgift(s, 'maB', nyckel, null);
    expect(lektionensStartuppgift(s, 'maB', 1, IDAG)?.kalla).toBe('planering');
    expect(s.startuppgiftVal).toBeUndefined();
    expect(() => sattStartuppgift(s0, 'maB', nyckel, 'Lektion fem')).toThrow('Kap 2 - Start Lektion 5');
    expect(s0.startuppgiftVal).toBeUndefined();
  });
});

describe('Del 316 · lektionens filer', () => {
  const filer: StartuppgiftFil[] = [
    'material/startuppgifter/liber-matematik-y/kap2/Kap 2 - Start Lektion 2 - grön.docx',
    'material/startuppgifter/liber-matematik-y/kap2/Kap 2 - Start Lektion 2 - grön.pdf',
    'material/startuppgifter/liber-matematik-y/kap2/Kap 2 - Start Lektion 2 - grön facit.pdf',
    'material/startuppgifter/liber-matematik-y/kap2/Kap 2 - Start Lektion 2 - blå.pdf',
    'material/startuppgifter/sanoma-prio-8/kap2/Kap 2 - Start Lektion 2 - röd.pdf',
    'material/startuppgifter/liber-matematik-y/kap2/Kap 2 - Start Lektion 3.pdf',
  ].map(fil);

  it('väljer bokens filer per version, pdf före Word, och säger vilka som saknas', () => {
    const f = startuppgiftensFiler('Kap 2 - Start Lektion 2', 'liber-matematik-y', filer);
    expect(f.uppgift.gron?.filnamn).toBe('Kap 2 - Start Lektion 2 - grön.pdf');
    expect(f.facit.gron?.filnamn).toBe('Kap 2 - Start Lektion 2 - grön facit.pdf');
    expect(f.uppgift.bla?.filnamn).toBe('Kap 2 - Start Lektion 2 - blå.pdf');
    expect(f.uppgift.rod).toBeNull();                 // den röda hör till en annan bok
    expect(f.saknas).toEqual(['rod']);
    expect(f.finns).toBe(true);
  });

  it('en fil utan färg gäller alla — då saknas ingenting', () => {
    const f = startuppgiftensFiler('Kap 2 - Start Lektion 3', 'liber-matematik-y', filer);
    expect(f.gemensamma.map((x) => x.filnamn)).toEqual(['Kap 2 - Start Lektion 3.pdf']);
    expect(f.saknas).toEqual([]);
    expect(startuppgiftensFiler('Kap 9 - Start Lektion 1', 'liber-matematik-y', filer)).toMatchObject({ finns: false, saknas: ['gron', 'bla', 'rod'] });
  });
});

describe('Del 316 · antal ex per version', () => {
  it('grön till stödgruppen med Riskzon, röd till högre nivå, blå till resten', () => {
    let s = skapaRiskzonGrupp(bygg(), 'b').s;
    s = sparaGrupp(s, { klassId: 'b', namn: 'Utmaning', elevIds: ['e3', 'e2'], niva: 'hogre' }).s;
    expect(START_NIVA_FOR).toEqual({ stod: 'gron', ordinarie: 'bla', hogre: 'rod' });
    const a = startuppgiftAntal(s, 'maB', IDAG);
    // Omar är både i Riskzon och i Utmaning: stödet går först
    expect(a.elever).toEqual({ gron: ['e2'], bla: ['e1', 'e5', 'e4'], rod: ['e3'] });
    expect(a.antal).toEqual({ gron: 1, bla: 3, rod: 1 });
    expect(a.text).toBe('grön 1 · blå 3 · röd 1');
    // I biologi är ingen i Riskzon: grön saknas i texten, och Omar får den röda med Utmaning
    expect(startuppgiftAntal(s, 'biB', IDAG).text).toBe('blå 3 · röd 2');
  });

  it('utan grupper får alla blå; ett okänt ämne ger ingenting', () => {
    const s = bygg();
    expect(startuppgiftAntal(s, 'maB', IDAG).text).toBe('blå 5');
    expect(startuppgiftAntal(s, 'finns-inte').text).toBe('');
  });
});
