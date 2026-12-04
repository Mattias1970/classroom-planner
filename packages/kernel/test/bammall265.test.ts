/**
 * Del 265 · BAM-mallar: matematik har en lista, NO-ämnena en annan. Läraren ställer in vilken mall som gäller
 * framöver från och med ett datum, och kan byta från ett senare datum. En del kan ta tiden som blir över,
 * så att samma mall passar pass som är olika långa.
 */
import { describe, expect, it } from 'vitest';
import {
  bamAvvikelse, bamGruppFor, bamMallarFor, bamMedResten, bamSammanfattning, bamValFor, exitStartFor, forslagBamMallar, gallandeBamVal, laggInBamForslag, lektionensBam,
  resetIdRaknare, sattBamVal, sparaBamMall, taBortBamMall, taBortBamVal, tavelTidslinje, tomStruktur, type BamDel, type Struktur,
} from '../src/index.js';

const DELAR: BamDel[] = [{ namn: 'Läxförhör', minuter: 10 }, { namn: 'Genomgång', minuter: 15 }, { namn: 'Arbete', minuter: 25, resten: true }, { namn: 'Exit ticket', minuter: 10 }];
const rad = (start: string, slut: string, bam: BamDel[]) => tavelTidslinje({ typ: 'regular' }, start, slut, bam).map((x) => `${x.namn} ${x.start}–${x.slut}`);

describe('Del 265 · en del tar resten av passet', () => {
  it('samma mall på pass om 50, 60 och 70 minuter: arbetet får tiden som blir över och exit ticket ligger sist', () => {
    expect(rad('08:25', '09:15', DELAR)).toEqual(['Läxförhör 08:25–08:35', 'Genomgång 08:35–08:50', 'Arbete 08:50–09:05', 'Exit ticket 09:05–09:15']);
    expect(rad('10:15', '11:15', DELAR)).toEqual(['Läxförhör 10:15–10:25', 'Genomgång 10:25–10:40', 'Arbete 10:40–11:05', 'Exit ticket 11:05–11:15']);
    expect(rad('10:50', '12:00', DELAR)).toEqual(['Läxförhör 10:50–11:00', 'Genomgång 11:00–11:15', 'Arbete 11:15–11:50', 'Exit ticket 11:50–12:00']);
    expect(exitStartFor({ typ: 'regular' }, '10:50', '12:00', DELAR)).toBe('11:50');
    expect([50, 60, 70].map((m) => bamMedResten(DELAR, m)[2].minuter)).toEqual([15, 25, 35]);
  });

  it('avvikelsen är noll så länge de fasta delarna ryms — annars så många minuter för mycket', () => {
    expect(bamAvvikelse('08:25', '09:15', DELAR)).toBe(0);
    expect(bamAvvikelse('10:50', '12:00', DELAR)).toBe(0);
    expect(bamAvvikelse('08:00', '08:30', DELAR)).toBe(5);          // 35 fasta minuter på ett pass om 30
    expect(rad('08:00', '08:30', DELAR)).toEqual(['Läxförhör 08:00–08:10', 'Genomgång 08:10–08:25', 'Exit ticket 08:25–08:35']);
    // Utan någon del som tar resten räknas som förut
    const fasta = DELAR.map(({ resten: _r, ...d }) => d);
    expect(bamAvvikelse('10:50', '12:00', fasta)).toBe(-10);
    expect(bamMedResten(fasta, 70)).toBe(fasta);
  });
});

describe('Del 265 · en lista för matematik och en för NO-ämnena', () => {
  it('ämnesgruppen: matematik för sig, NO-ämnena och teknik tillsammans, andra ämnen har ingen', () => {
    expect(['Matematik', ' matematik ', 'Fysik', 'Kemi', 'Biologi', 'Teknik', 'Svenska'].map(bamGruppFor)).toEqual(['matematik', 'matematik', 'no', 'no', 'no', 'no', null]);
  });

  it('förslagen läggs in en gång per grupp, och varje förslag har en del som tar resten', () => {
    resetIdRaknare();
    let s = laggInBamForslag(tomStruktur(), 'matematik');
    s = laggInBamForslag(s, 'matematik');
    s = laggInBamForslag(s, 'no');
    expect(bamMallarFor(s, 'matematik').map((m) => m.namn)).toEqual(['Matematik – teorilektion', 'Matematik – räknelektion', 'Matematik – diagnos', 'Matematik – prov', 'Matematik – laboration', 'Matematik – vikarie']);
    expect(bamMallarFor(s, 'no').map((m) => m.namn)).toEqual(['NO – teorilektion', 'NO – laboration', 'NO – diagnos', 'NO – prov', 'NO – vikarie']);
    for (const g of ['matematik', 'no'] as const) for (const f of forslagBamMallar(g)) expect(f.delar.filter((d) => d.resten === true)).toHaveLength(1);
    expect(bamSammanfattning(bamMallarFor(s, 'no')[1].delar)).toBe('📋 Instruktion 10 min · 🧪 Laboration resten · 💬 Sammanfattning 10 min');
  });

  it('spara, ändra och ta bort en mall — med tydliga fel', () => {
    resetIdRaknare();
    const a = sparaBamMall(tomStruktur(), { grupp: 'matematik', namn: '  Min mall ', delar: [{ namn: ' Start ', minuter: 5.4 }, { namn: 'Arbete', minuter: 0, resten: true }, { namn: 'Slut', minuter: 5, resten: true }] });
    expect(bamMallarFor(a.s, 'matematik')).toEqual([{ id: a.id, grupp: 'matematik', namn: 'Min mall', delar: [{ namn: 'Start', minuter: 5 }, { namn: 'Arbete', minuter: 0, resten: true }, { namn: 'Slut', minuter: 5 }] }]);   // högst en del tar resten
    expect(bamMallarFor(a.s, 'no')).toEqual([]);
    const b = sparaBamMall(a.s, { id: a.id, grupp: 'matematik', namn: 'Min mall', delar: [{ namn: 'Allt', minuter: 0, resten: true }] });
    expect(b.id).toBe(a.id);
    expect(bamMallarFor(b.s, 'matematik').map((m) => m.delar.length)).toEqual([1]);
    expect(() => sparaBamMall(b.s, { grupp: 'matematik', namn: 'min MALL', delar: DELAR })).toThrow('Det finns redan en mall som heter ”min MALL”.');
    expect(sparaBamMall(b.s, { grupp: 'no', namn: 'Min mall', delar: DELAR }).s.bamMallar).toHaveLength(2);        // samma namn går bra i den andra listan
    expect(() => sparaBamMall(b.s, { grupp: 'no', namn: ' ', delar: DELAR })).toThrow('Ge mallen ett namn.');
    expect(() => sparaBamMall(b.s, { grupp: 'no', namn: 'X', delar: [] })).toThrow('Mallen behöver minst en del.');
    expect(() => sparaBamMall(b.s, { grupp: 'no', namn: 'X', delar: [{ namn: ' ', minuter: 5 }] })).toThrow('Varje del behöver ett namn.');
    expect(taBortBamMall(b.s, a.id).bamMallar).toEqual([]);
  });
});

describe('Del 265 · vilken mall som gäller framöver', () => {
  function bygg(): { s: Struktur; ma: string[]; no: string[] } {
    resetIdRaknare();
    const s = laggInBamForslag(laggInBamForslag(tomStruktur(), 'matematik'), 'no');
    return { s, ma: bamMallarFor(s, 'matematik').map((m) => m.id), no: bamMallarFor(s, 'no').map((m) => m.id) };
  }

  it('mallen gäller från sitt datum och byts från ett senare datum — före det första datumet gäller standard', () => {
    const { s: s0, ma } = bygg();
    let s = sattBamVal(s0, { grupp: 'matematik', fran: '2026-11-30', mallId: ma[0] });
    s = sattBamVal(s, { grupp: 'matematik', fran: '2027-01-11', mallId: ma[1] });
    const namn = (datum: string) => { const b = lektionensBam(s, 'Matematik', datum, 'regular'); return `${b.kalla} ${b.mall?.namn ?? '–'} ${b.mallFran ?? '–'}`; };
    expect(namn('2026-11-27')).toBe('standard – –');
    expect(namn('2026-11-30')).toBe('mall Matematik – teorilektion 2026-11-30');
    expect(namn('2027-01-08')).toBe('mall Matematik – teorilektion 2026-11-30');
    expect(namn('2027-01-11')).toBe('mall Matematik – räknelektion 2027-01-11');
    expect(lektionensBam(s, 'Matematik', '2027-01-11', 'regular').delar).toEqual(bamMallarFor(s, 'matematik')[1].delar);
    // Valet gäller ämnesgruppen: NO-ämnena påverkas inte, och ämnen utan grupp följer standard
    expect(lektionensBam(s, 'Fysik', '2027-01-11', 'regular').kalla).toBe('standard');
    expect(lektionensBam(s, 'Svenska', '2027-01-11', 'regular').kalla).toBe('standard');
    expect(lektionensBam(s, 'Matematik', null, 'regular').kalla).toBe('standard');          // en lektion utan datum
    expect(gallandeBamVal(s, 'matematik', '2026-12-24')?.fran).toBe('2026-11-30');
    expect(bamValFor(s, 'matematik').map((v) => v.fran)).toEqual(['2026-11-30', '2027-01-11']);
  });

  it('ett nytt val på samma datum ersätter det gamla; ett borttaget val lämnar över till det föregående', () => {
    const { s: s0, ma } = bygg();
    let s = sattBamVal(s0, { grupp: 'matematik', fran: '2026-11-30', mallId: ma[0] });
    s = sattBamVal(s, { grupp: 'matematik', fran: '2026-11-30', mallId: ma[1] });
    expect(bamValFor(s, 'matematik').map((v) => v.mallId)).toEqual([ma[1]]);
    s = sattBamVal(s, { grupp: 'matematik', fran: '2027-01-11', mallId: ma[0] });
    s = taBortBamVal(s, bamValFor(s, 'matematik')[1].id);
    expect(lektionensBam(s, 'Matematik', '2027-02-01', 'regular').mall?.id).toBe(ma[1]);
  });

  it('NO: laborationer följer laborationsmallen om en är vald, annars standard; prov följer alltid standard', () => {
    const { s: s0, no } = bygg();
    const utan = sattBamVal(s0, { grupp: 'no', fran: '2026-11-30', mallId: no[0] });
    expect(lektionensBam(utan, 'Kemi', '2026-12-01', 'regular').mall?.namn).toBe('NO – teorilektion');
    expect(lektionensBam(utan, 'Kemi', '2026-12-01', 'laboration').kalla).toBe('standard');
    const med = sattBamVal(s0, { grupp: 'no', fran: '2026-11-30', mallId: no[0], labMallId: no[1] });
    expect(lektionensBam(med, 'Biologi', '2026-12-01', 'laboration').mall?.namn).toBe('NO – laboration');
    expect(lektionensBam(med, 'Teknik', '2026-12-01', 'repetition').mall?.namn).toBe('NO – teorilektion');
    expect(lektionensBam(med, 'Fysik', '2026-12-01', 'exam')).toEqual({ delar: undefined, kalla: 'standard', mall: null, mallFran: null, mallOmfang: null, typ: 'prov' });
  });

  it('lektionens egna delar går före mallen — men mallen som gäller går fortfarande att se', () => {
    const { s: s0, ma } = bygg();
    const s = sattBamVal(s0, { grupp: 'matematik', fran: '2026-11-30', mallId: ma[0] });
    const egen: BamDel[] = [{ namn: 'Prov tillbaka', minuter: 20 }, { namn: 'Arbete', minuter: 0, resten: true }];
    const b = lektionensBam(s, 'Matematik', '2026-12-01', 'regular', egen);
    expect(b.kalla).toBe('egen');
    expect(b.delar).toBe(egen);
    expect(b.mall?.id).toBe(ma[0]);
  });

  it('valet måste peka på en mall i ämnesgruppens lista, och en vald mall tas inte bort', () => {
    const { s: s0, ma, no } = bygg();
    expect(() => sattBamVal(s0, { grupp: 'matematik', fran: '30/11', mallId: ma[0] })).toThrow('Ange från vilket datum mallen ska gälla (ÅÅÅÅ-MM-DD).');
    expect(() => sattBamVal(s0, { grupp: 'matematik', fran: '2026-11-30', mallId: no[0] })).toThrow('Välj en mall ur ämnesgruppens lista.');
    expect(() => sattBamVal(s0, { grupp: 'no', fran: '2026-11-30', mallId: no[0], labMallId: ma[0] })).toThrow('Välj en laborationsmall ur ämnesgruppens lista.');
    const s = sattBamVal(sattBamVal(s0, { grupp: 'no', fran: '2026-11-30', mallId: no[0], labMallId: no[1] }), { grupp: 'no', fran: '2027-01-11', mallId: no[0], labMallId: no[1] });
    expect(() => taBortBamMall(s, no[1])).toThrow('Mallen är vald att gälla från 2026-11-30, 2027-01-11 — byt mall eller ta bort det valet först.');
    expect(taBortBamMall(s, ma[1]).bamMallar).toHaveLength(10);
  });

  it('en ändrad mall ändrar lektionerna som följer den', () => {
    const { s: s0, ma } = bygg();
    let s = sattBamVal(s0, { grupp: 'matematik', fran: '2026-11-30', mallId: ma[0] });
    const mall = bamMallarFor(s, 'matematik')[0];
    s = sparaBamMall(s, { ...mall, delar: [{ namn: 'Uppstart', minuter: 5 }, ...mall.delar] }).s;
    expect(lektionensBam(s, 'Matematik', '2026-12-01', 'regular').delar?.map((d) => d.namn)).toEqual(['Uppstart', 'Startuppgift', 'Läxförhör', 'Film', 'Genomgång', 'Arbete', 'Exit ticket', 'Avslutning']);
  });
});
