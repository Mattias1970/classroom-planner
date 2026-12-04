/**
 * Del 271 · BAM-mallar per lektionstyp (teori, diagnos, prov, laboration), en standardmall per typ från ett datum,
 * och en mall för ett helt kapitel eller vissa delkapitel. En mall används aldrig på en annan lektionstyp eller i
 * ett ämne utanför ämnesgruppen.
 */
import { describe, expect, it } from 'vitest';
import {
  bamAvsnitt, bamAvvikelse, bamMallarFor, bamOmfangFor, bamTypFor, laggInBamForslag, lektionensBam, mallensTyp, resetIdRaknare, sattBamOmfang, sattBamVal, sparaBamMall,
  taBortBamMall, taBortBamOmfang, tavelTidslinje, tomStruktur, type BamTyp, type Struktur,
} from '../src/index.js';

function bygg(): { s: Struktur; ma: Record<BamTyp | 'rakna', string>; no: Record<BamTyp, string> } {
  resetIdRaknare();
  const s = laggInBamForslag(laggInBamForslag(tomStruktur(), 'matematik'), 'no');
  const id = (grupp: 'matematik' | 'no', namn: string) => bamMallarFor(s, grupp).find((m) => m.namn === namn)!.id;
  return {
    s,
    ma: { teori: id('matematik', 'Matematik – teorilektion'), rakna: id('matematik', 'Matematik – räknelektion'), diagnos: id('matematik', 'Matematik – diagnos'), prov: id('matematik', 'Matematik – prov'), laboration: id('matematik', 'Matematik – laboration') },
    no: { teori: id('no', 'NO – teorilektion'), diagnos: id('no', 'NO – diagnos'), prov: id('no', 'NO – prov'), laboration: id('no', 'NO – laboration') },
  };
}
const DATUM = '2026-12-07';
const PLATS = (avsnitt: string, kapitel = 3, bokId = 'ma') => ({ bokId, kapitel, avsnitt });
const namn = (b: ReturnType<typeof lektionensBam>) => `${b.kalla}:${b.mall?.namn ?? '–'}`;

describe('Del 271 · matematikens avsnitt och tider', () => {
  it('Startuppgift 10, Läxförhör 10, Film 10, Genomgång 15, Arbete resten, Exit ticket 10, Avslutning 5', () => {
    expect(bamAvsnitt('matematik').map((d) => `${d.namn} ${d.resten === true ? 'resten' : d.minuter}`)).toEqual(['Startuppgift 10', 'Läxförhör 10', 'Film 10', 'Genomgång 15', 'Arbete resten', 'Exit ticket 10', 'Avslutning 5']);
    const teori = bamMallarFor(bygg().s, 'matematik')[0];
    expect(teori).toMatchObject({ namn: 'Matematik – teorilektion', typ: 'teori' });
    // Alla sju avsnitt tar 60 minuter utan arbete: ett pass om 70 ger 10 minuters arbete, 60 ger inget och 50 räcker inte
    const arbete = (start: string, slut: string) => tavelTidslinje({ typ: 'regular' }, start, slut, teori.delar).find((x) => x.namn === 'Arbete');
    expect(`${arbete('10:50', '12:00')?.start}–${arbete('10:50', '12:00')?.slut}`).toBe('11:35–11:45');
    expect([bamAvvikelse('10:50', '12:00', teori.delar), bamAvvikelse('10:15', '11:15', teori.delar), bamAvvikelse('08:25', '09:15', teori.delar)]).toEqual([0, 0, 10]);
    // Tiderna går att ändra och avsnitt att ta bort: utan film och startuppgift ryms mallen på 50 minuter
    const kortare = teori.delar.filter((d) => d.namn !== 'Film' && d.namn !== 'Startuppgift');
    expect(bamAvvikelse('08:25', '09:15', kortare)).toBe(0);
    expect(tavelTidslinje({ typ: 'regular' }, '08:25', '09:15', kortare).map((x) => `${x.namn} ${x.start}`)).toEqual(['Läxförhör 08:25', 'Genomgång 08:35', 'Arbete 08:50', 'Exit ticket 09:00', 'Avslutning 09:10']);
  });

  it('varje lektionstyp har sin sorts mall', () => {
    expect((['regular', 'repetition', 'review', 'ovaformagor', 'test', 'exam', 'laboration'] as const).map(bamTypFor)).toEqual(['teori', 'teori', 'teori', 'teori', 'diagnos', 'prov', 'laboration']);
    const { s } = bygg();
    expect(bamMallarFor(s, 'matematik').map((m) => mallensTyp(m))).toEqual(['teori', 'teori', 'diagnos', 'prov', 'laboration', 'vikarie']);
    // En äldre mall utan typ: laboration om namnet säger det, annars teori
    expect([mallensTyp({ id: 'x', grupp: 'no', namn: 'NO – laboration', delar: [] }), mallensTyp({ id: 'y', grupp: 'no', namn: 'Min mall', delar: [] })]).toEqual(['laboration', 'teori']);
  });
});

describe('Del 271 · standardmall per lektionstyp', () => {
  it('teorimallen gäller teorilektioner i matematik — aldrig en diagnos, ett prov, en laboration eller ett annat ämne', () => {
    const { s: s0, ma } = bygg();
    const s = sattBamVal(s0, { grupp: 'matematik', fran: '2026-11-30', mallId: ma.teori });
    expect((['regular', 'repetition', 'test', 'exam', 'laboration'] as const).map((typ) => namn(lektionensBam(s, 'Matematik', DATUM, typ)))).toEqual([
      'mall:Matematik – teorilektion', 'mall:Matematik – teorilektion', 'standard:–', 'standard:–', 'standard:–',
    ]);
    expect(['Fysik', 'Kemi', 'Svenska'].map((amne) => namn(lektionensBam(s, amne, DATUM, 'regular')))).toEqual(['standard:–', 'standard:–', 'standard:–']);
  });

  it('diagnoser, prov och laborationer får sina egna standardmallar', () => {
    const { s: s0, ma } = bygg();
    const s = sattBamVal(s0, { grupp: 'matematik', fran: '2026-11-30', mallId: ma.teori, diagnosMallId: ma.diagnos, provMallId: ma.prov, labMallId: ma.laboration });
    expect((['regular', 'test', 'exam', 'laboration'] as const).map((typ) => { const b = lektionensBam(s, 'Matematik', DATUM, typ); return `${b.typ} ${b.mall?.namn} ${b.mallFran}`; })).toEqual([
      'teori Matematik – teorilektion 2026-11-30', 'diagnos Matematik – diagnos 2026-11-30', 'prov Matematik – prov 2026-11-30', 'laboration Matematik – laboration 2026-11-30',
    ]);
    expect(lektionensBam(s, 'Matematik', DATUM, 'exam').delar?.map((d) => `${d.namn} ${d.resten === true ? 'resten' : d.minuter}`)).toEqual(['Instruktion 5', 'Prov resten']);
  });

  it('en mall kan bara väljas för sin egen lektionstyp', () => {
    const { s, ma, no } = bygg();
    expect(() => sattBamVal(s, { grupp: 'matematik', fran: DATUM, mallId: ma.diagnos })).toThrow('”Matematik – diagnos” är en mall för diagnoser — välj en mall för teorilektioner.');
    expect(() => sattBamVal(s, { grupp: 'matematik', fran: DATUM, mallId: ma.teori, provMallId: ma.teori })).toThrow('”Matematik – teorilektion” är en mall för teorilektioner — välj en mall för prov.');
    expect(() => sattBamVal(s, { grupp: 'matematik', fran: DATUM, mallId: ma.teori, diagnosMallId: no.diagnos })).toThrow('Välj en diagnosmall ur ämnesgruppens lista.');
    // En mall som är vald kan inte byta lektionstyp
    const vald = sattBamVal(s, { grupp: 'matematik', fran: DATUM, mallId: ma.teori });
    const mall = bamMallarFor(vald, 'matematik')[0];
    expect(() => sparaBamMall(vald, { ...mall, typ: 'prov' })).toThrow('Mallen är vald att gälla (från 2026-12-07) — ta bort de valen innan den byter lektionstyp.');
    expect(sparaBamMall(s, { ...mall, typ: 'prov' }).s.bamMallar?.[0].typ).toBe('prov');
  });
});

describe('Del 271 · en mall för ett helt kapitel eller vissa delkapitel', () => {
  it('hela kapitlet: kapitlets teorilektioner följer mallen — inte diagnosen, provet, ett annat kapitel eller en annan bok', () => {
    const { s: s0, ma } = bygg();
    const s = sattBamOmfang(sattBamVal(s0, { grupp: 'matematik', fran: '2026-11-30', mallId: ma.teori }), { grupp: 'matematik', bokId: 'ma', kapitel: 3, mallId: ma.rakna });
    const bam = (typ: 'regular' | 'repetition' | 'test' | 'exam', plats: ReturnType<typeof PLATS>) => namn(lektionensBam(s, 'Matematik', DATUM, typ, undefined, plats));
    expect(bam('regular', PLATS('3.1 Omkrets och area'))).toBe('mall:Matematik – räknelektion');
    expect(bam('repetition', PLATS('Blandade uppgifter'))).toBe('mall:Matematik – räknelektion');
    expect(bam('test', PLATS('Diagnos'))).toBe('standard:–');
    expect(bam('exam', PLATS('Prov'))).toBe('standard:–');
    expect(bam('regular', PLATS('4.1 Uttryck', 4))).toBe('mall:Matematik – teorilektion');          // standardmallen gäller utanför kapitlet
    expect(bam('regular', PLATS('3.1 Celler', 3, 'biologi'))).toBe('mall:Matematik – teorilektion');
    const b = lektionensBam(s, 'Matematik', DATUM, 'regular', undefined, PLATS('3.1 Omkrets och area'));
    expect({ kapitel: b.mallOmfang?.kapitel, mallFran: b.mallFran }).toEqual({ kapitel: 3, mallFran: null });
    expect(namn(lektionensBam(s, 'Matematik', DATUM, 'regular'))).toBe('mall:Matematik – teorilektion');          // utan uppgift om kapitel gäller standardmallen
  });

  it('vissa delkapitel: valet för delkapitlet går före valet för hela kapitlet', () => {
    const { s: s0, ma } = bygg();
    const egen = sparaBamMall(s0, { grupp: 'matematik', typ: 'teori', namn: 'Problemlösning', delar: [{ namn: 'Problem', minuter: 0, resten: true }] });
    let s = sattBamOmfang(egen.s, { grupp: 'matematik', bokId: 'ma', kapitel: 3, mallId: ma.rakna });
    s = sattBamOmfang(s, { grupp: 'matematik', bokId: 'ma', kapitel: 3, delkapitel: ['3.2', '3.1', '3.2'], mallId: egen.id });
    expect(bamOmfangFor(s, 'matematik', 'ma').map((o) => o.delkapitel ?? 'hela')).toEqual(['hela', ['3.1', '3.2']]);
    const bam = (avsnitt: string) => namn(lektionensBam(s, 'Matematik', DATUM, 'regular', undefined, PLATS(avsnitt)));
    expect(['3.1 Omkrets och area', '3.2 Cirkelns area', '3.3 Volym', 'Blandade uppgifter'].map(bam)).toEqual(['mall:Problemlösning', 'mall:Problemlösning', 'mall:Matematik – räknelektion', 'mall:Matematik – räknelektion']);
    // En diagnosmall för kapitlet gäller bara kapitlets diagnoser
    const medDiagnos = sattBamOmfang(s, { grupp: 'matematik', bokId: 'ma', kapitel: 3, mallId: ma.diagnos });
    expect(namn(lektionensBam(medDiagnos, 'Matematik', DATUM, 'test', undefined, PLATS('Diagnos')))).toBe('mall:Matematik – diagnos');
    expect(namn(lektionensBam(medDiagnos, 'Matematik', DATUM, 'regular', undefined, PLATS('3.3 Volym')))).toBe('mall:Matematik – räknelektion');
    expect(bamOmfangFor(medDiagnos, 'matematik')).toHaveLength(3);          // teori- och diagnosvalet för kapitlet finns sida vid sida
  });

  it('ett nytt val för samma kapitel, typ och delkapitel ersätter det gamla; valen går att ta bort', () => {
    const { s: s0, ma } = bygg();
    let s = sattBamOmfang(s0, { grupp: 'matematik', bokId: 'ma', kapitel: 3, mallId: ma.rakna });
    s = sattBamOmfang(s, { grupp: 'matematik', bokId: 'ma', kapitel: 3, mallId: ma.teori });
    expect(bamOmfangFor(s, 'matematik').map((o) => o.mallId)).toEqual([ma.teori]);
    expect(() => taBortBamMall(s, ma.teori)).toThrow('Mallen är vald att gälla i kapitel 3 — byt mall eller ta bort det valet först.');
    s = taBortBamOmfang(s, bamOmfangFor(s, 'matematik')[0].id);
    expect(namn(lektionensBam(s, 'Matematik', DATUM, 'regular', undefined, PLATS('3.1 Omkrets och area')))).toBe('standard:–');
    expect(() => sattBamOmfang(s, { grupp: 'matematik', bokId: 'ma', kapitel: 3, delkapitel: [], mallId: ma.teori })).toThrow('Välj minst ett delkapitel, eller hela kapitlet.');
    expect(() => sattBamOmfang(s, { grupp: 'no', bokId: 'ma', kapitel: 3, mallId: ma.teori })).toThrow('Välj en mall ur ämnesgruppens lista.');
  });

  it('lektionens egna delar går fortfarande först — men mallen som gäller syns', () => {
    const { s: s0, ma } = bygg();
    const s = sattBamOmfang(s0, { grupp: 'matematik', bokId: 'ma', kapitel: 3, delkapitel: ['3.1'], mallId: ma.rakna });
    const b = lektionensBam(s, 'Matematik', DATUM, 'regular', [{ namn: 'Allt', minuter: 0, resten: true }], PLATS('3.1 Omkrets och area'));
    expect({ kalla: b.kalla, mall: b.mall?.namn, delkapitel: b.mallOmfang?.delkapitel }).toEqual({ kalla: 'egen', mall: 'Matematik – räknelektion', delkapitel: ['3.1'] });
  });
});
