/**
 * Del 278 · Gruppens egna dokument: en planering med samma mål och begrepp som klassen, gruppens arbete och BAM och
 * klassens innehåll som extra — och en provlapp med fokus på E-nivån.
 */
import { describe, expect, it } from 'vitest';
import {
  GRUPP_PROVLAPP_FOKUS, amnesPlanFor, bamMallarFor, bokFromImport, gruppPlaneringText, gruppensPlanering, gruppensProvlapp, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass,
  laggTillSkolar, laggTillTjanst, provlapp, provlappForGrupp, provlappText, registreraPlanering, resetIdRaknare, sattGruppBam, sattGruppLektion, sparaBok, sparaGrupp, tomStruktur, type Struktur,
} from '../src/index.js';

const MA = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ma', titel: 'Matematik Y', förlag: 'Liber', ämne: 'Matematik', årskurs: 8, kapitelMeta: { '3': { name: 'Geometri', col: '#2f5aa8', mal: ['beräkna omkrets och area', 'beräkna cirkelns area'] } } },
  lektioner: { '3': [
    { id: 1, type: 'regular', avsnitt: '3.1 Omkrets och area', del: 1, ett: '1–10', två: '11–20', tre: '21–30', begrepp: 'omkrets, area', sidor_teori: 's. 96–99' },
    { id: 2, type: 'regular', avsnitt: '3.2 Cirkelns area', del: 1, ett: '1–12', två: '13–24', tre: '25–30', begrepp: 'radie, diameter', sidor_teori: 's. 104–105' },
    { id: 3, type: 'exam', avsnitt: 'Prov kapitel 3', del: 1 },
  ] },
}));
/** 8B matematik mån 10:50–12:00 och ons 08:25–09:15 från mån 30/11: 3.1 (30/11), 3.2 (2/12), prov (7/12). Grupp 1 = en elev. */
function bygg(): { s: Struktur; g: string } {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, MA);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillElev(s, { id: 'e1', klassId: 'b', namn: 'Omar Ali', grupp: 'A' });
  s = laggTillAmne(s, { id: 'ma', klassId: 'b', namn: 'Matematik', bokId: 'ma', schema: [{ dag: 1, start: '10:50', slut: '12:00' }, { dag: 3, start: '08:25', slut: '09:15' }] });
  s = registreraPlanering(s, { id: 'p', amneId: 'ma', bokId: 'ma', skapad: '2026-11-01' });
  s = laggInBamForslag(s, 'matematik');
  const r = sparaGrupp(s, { klassId: 'b', namn: 'Grupp 1', elevIds: ['e1'] });
  return { s: r.s, g: r.id };
}
const IDAG = '2026-11-30';

describe('Del 278 · gruppens planering', () => {
  it('samma mål och begrepp som klassen; E-nivåns uppgifter som arbete och klassens övriga som extra', () => {
    const { s, g } = bygg();
    const p = gruppensPlanering(s, g, 'ma', 3, IDAG)!;
    expect(p).toMatchObject({ amne: 'Matematik', klass: '8B', grupp: 'Grupp 1', kapitelNr: 3, kapitelNamn: 'Geometri', mal: ['beräkna omkrets och area', 'beräkna cirkelns area'], begrepp: ['omkrets', 'area', 'radie', 'diameter'] });
    expect(p.lektioner.map((l) => `${l.datum} ${l.namn} | ${l.arbete} | ${l.extra ?? '–'} | ${l.bamKalla}`)).toEqual([
      '2026-11-30 3.1 Omkrets och area | ETT 1–10 | TVÅ 11–20 · TRE 21–30 | klassen',
      '2026-12-02 3.2 Cirkelns area | ETT 1–12 | TVÅ 13–24 · TRE 25–30 | klassen',
      '2026-12-07 Prov kapitel 3 |  | – | klassen',
    ]);
    expect(p.lektioner[0].klassensTider).toBeNull();          // gruppen följer klassens BAM
    expect(gruppensPlanering(s, g, 'ma', 9, IDAG)).toBeNull();
  });

  it('gruppens eget arbete och gruppens BAM står i planeringen — klassens tider visas bredvid när de skiljer sig', () => {
    const { s: s0, g } = bygg();
    const nyckel = amnesPlanFor(s0, 'ma', IDAG, false)!.a[1].nyckel!;
    let s = sattGruppLektion(s0, { gruppId: g, amneId: 'ma', nyckel, arbete: 'Uppgift 1–6 med stödmall' });
    s = sattGruppBam(s, g, { amneId: 'ma', typ: 'teori', mallId: bamMallarFor(s, 'matematik').find((m) => m.namn === 'Matematik – räknelektion')!.id, fran: '2026-12-01' });
    const l = gruppensPlanering(s, g, 'ma', 3, IDAG)!.lektioner[1];
    expect(l).toMatchObject({ arbete: 'Uppgift 1–6 med stödmall', egen: true, extra: 'ETT 1–12 · TVÅ 13–24 · TRE 25–30', bamKalla: 'gruppmall' });
    expect(l.tider).toEqual(['08:25–08:35 Läxförhör', '08:35–08:40 Kort repetition', '08:40–09:05 Arbete', '09:05–09:15 Exit ticket']);
    expect(l.klassensTider).not.toBeNull();
    const text = gruppPlaneringText(gruppensPlanering(s, g, 'ma', 3, IDAG)!).split('\n');
    expect(text.slice(0, 2)).toEqual(['PLANERING · Matematik 8B · Grupp 1', 'Kapitel 3: Geometri (Matematik Y)']);
    expect(text).toContain('  Arbete: Uppgift 1–6 med stödmall');
    expect(text).toContain('  Extra: ETT 1–12 · TVÅ 13–24 · TRE 25–30');
  });
});

describe('Del 278 · gruppens provlapp', () => {
  it('samma mål och begrepp som klassens, med fokus på E-nivån — C- och A-nivån är märkt Extra', () => {
    const { s, g } = bygg();
    const klassens = provlapp(s, 'ma', 2, IDAG)!;
    const p = provlappForGrupp(s, g, 'ma', 3, IDAG)!;
    expect(p.klass).toBe('8B · Grupp 1');
    expect(p.notis).toBe(GRUPP_PROVLAPP_FOKUS);
    // Mål och begrepp är desamma
    expect([p.kapitelMal, p.begrepp, p.kapitelNamn, p.provNamn]).toEqual([klassens.kapitelMal, klassens.begrepp, klassens.kapitelNamn, klassens.provNamn]);
    // Matematiklappen: E-nivåns krav står som de är, C och A är märkta Extra
    const f = p.matte!.formagor[0]; const kf = klassens.matte!.formagor[0];
    expect([f.krav.E, f.krav.C, f.krav.A]).toEqual([kf.krav.E, `Extra – ${kf.krav.C}`, `Extra – ${kf.krav.A}`]);
    // Checklistan: rutorna med E-nivå först, de andra sist och märkta Extra
    const kryss = p.matte!.avsnitt[0].kryss.map((k) => `${k.namn} [${k.betyg.join('')}]`);
    expect(kryss).toEqual(['ETT [E]', 'Extra – TVÅ [C]', 'Extra – TRE [A]']);
    expect(provlappText(p)).toContain('PROVLAPP · Matematik 8B · Grupp 1 · Matematik Y');
    // En andra omgång märker inte om det som redan är märkt
    expect(gruppensProvlapp(p, 'Grupp 1').matte!.avsnitt[0].kryss.map((k) => k.namn)).toEqual(['ETT', 'Extra – TVÅ', 'Extra – TRE']);
    // Klassens provlapp är orörd
    expect(klassens.klass).toBe('8B');
    expect(klassens.matte!.avsnitt[0].kryss.map((k) => k.namn)).toEqual(['ETT', 'TVÅ', 'TRE']);
  });

  it('utan prov i planen byggs provlappen på kapitlets delkapitel', () => {
    const { s: s0, g } = bygg();
    const utanProv: Struktur = { ...s0, amnen: s0.amnen.map((a) => (a.id === 'ma' ? { ...a, lektionsVal: { '3:3': { bort: true } } } : a)) };
    expect(amnesPlanFor(utanProv, 'ma', IDAG, false)!.a.some((r) => r.lektion.typ === 'exam')).toBe(false);
    const p = provlappForGrupp(utanProv, g, 'ma', 3, IDAG)!;
    expect([p.provNamn, p.klass, p.provDatum]).toEqual(['Prov kapitel 3', '8B · Grupp 1', null]);
    expect(provlappForGrupp(utanProv, g, 'ma', 9, IDAG)).toBeNull();
  });
});
