/**
 * Del 324 · Facit i datarepot: filnamnen (delkapitel, hela kapitlet, laboration), vilket facit som gäller ett
 * delkapitel och översikten per kapitel som facit-menyn visar.
 */
import { describe, expect, it } from 'vitest';
import { bokFromImport, facitFilnamn, facitFor, facitMapp, facitOversikt, facitSokvag, facitTypFor, laborationsFacit, lasFacitFil, type FacitFil } from '../src/index.js';

const KE = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'spektrum-kemi', titel: 'Spektrum Kemi', förlag: 'Liber', ämne: 'Kemi', årskurs: 8, kapitelMeta: { '7': { name: 'Organisk kemi', col: '#2f5aa8' }, '10': { name: 'Kol och förbränning', col: '#a82f2f' } } },
  lektioner: {
    '7': [
      { id: 1, type: 'regular', avsnitt: '7.4 Alkoholer', del: 1 },
      { id: 2, type: 'regular', avsnitt: '7.5 Organiska syror', del: 1 },
      { id: 3, type: 'regular', avsnitt: '7.6 Estrar', del: 1 },
    ],
    '10': [{ id: 1, type: 'regular', avsnitt: '10.1 Kolets kretslopp', del: 1 }],
  },
}));
const M = 'material/facit/spektrum-kemi';
const fil = (sokvag: string): FacitFil => lasFacitFil(sokvag)!;

describe('Del 324 · facitets filnamn', () => {
  it('appen namnger facit efter vad det gäller, och läser tillbaka samma sak', () => {
    expect(facitMapp('spektrum-kemi', 7)).toBe(`${M}/kap7`);
    expect(facitFilnamn({ kapitel: 7, typ: 'fragor', delkapitel: '7.5' })).toBe('Kap 7 - Facit 7.5 Frågor.pdf');
    expect(facitFilnamn({ kapitel: 7, typ: 'fragor' })).toBe('Kap 7 - Facit Frågor.pdf');
    expect(facitFilnamn({ kapitel: 2, typ: 'uppgifter', delkapitel: '2.1' })).toBe('Kap 2 - Facit 2.1 Uppgifter.pdf');
    expect(facitFilnamn({ kapitel: 7, typ: 'laboration', laboration: 2 })).toBe('Kap 7 - Facit Laboration 2.pdf');
    expect(lasFacitFil(facitSokvag('spektrum-kemi', { kapitel: 7, typ: 'fragor', delkapitel: '7.5' }))).toEqual({
      sokvag: `${M}/kap7/Kap 7 - Facit 7.5 Frågor.pdf`, filnamn: 'Kap 7 - Facit 7.5 Frågor.pdf', bokId: 'spektrum-kemi', kapitel: 7, typ: 'fragor', delkapitel: '7.5', laboration: null,
    });
    expect(fil(facitSokvag('spektrum-kemi', { kapitel: 7, typ: 'fragor' }))).toMatchObject({ kapitel: 7, typ: 'fragor', delkapitel: null, laboration: null });
    expect(fil(facitSokvag('spektrum-kemi', { kapitel: 7, typ: 'laboration', laboration: 2 }))).toMatchObject({ typ: 'laboration', laboration: 2, delkapitel: null });
    expect(fil(facitSokvag('liber-matematik-y', { kapitel: 2, typ: 'uppgifter', delkapitel: '2.1' }))).toMatchObject({ bokId: 'liber-matematik-y', typ: 'uppgifter', delkapitel: '2.1' });
    // Tvåsiffriga kapitel och delkapitel
    expect(fil(`${M}/kap10/Kap 10 - Facit 10.1 Frågor.pdf`)).toMatchObject({ kapitel: 10, delkapitel: '10.1' });
  });

  it('annat än facit i pdf räknas inte', () => {
    expect(lasFacitFil(`${M}/kap7/Kap 7 - Facit 7.5 Frågor.docx`)).toBeNull();
    expect(lasFacitFil('material/startuppgifter/liber-matematik-y/kap2/Kap 2 - Start Lektion 5 - grön facit.pdf')).toBeNull();
    expect(lasFacitFil(`${M}/kap7/anteckningar.pdf`)).toBeNull();
  });

  it('matematik har facit till uppgifter, övriga ämnen till frågor', () => {
    expect(facitTypFor('Matematik', 'Matematik')).toBe('uppgifter');
    expect(facitTypFor('Kemi', 'Kemi')).toBe('fragor');
  });
});

describe('Del 324 · vilket facit som gäller', () => {
  const filer = [fil(`${M}/kap7/Kap 7 - Facit Frågor.pdf`), fil(`${M}/kap7/Kap 7 - Facit 7.5 Frågor.pdf`), fil(`${M}/kap7/Kap 7 - Facit Laboration 2.pdf`), fil('material/facit/annan-bok/kap7/Kap 7 - Facit 7.4 Frågor.pdf')];

  it('delkapitlets eget facit går före kapitlets; en annan boks facit gäller inte', () => {
    expect(facitFor(filer, 'spektrum-kemi', '7.5', 'fragor')?.filnamn).toBe('Kap 7 - Facit 7.5 Frågor.pdf');
    expect(facitFor(filer, 'spektrum-kemi', '7.4', 'fragor')?.filnamn).toBe('Kap 7 - Facit Frågor.pdf');
    expect(facitFor(filer, 'spektrum-kemi', '10.1', 'fragor')).toBeNull();
    expect(facitFor(filer, 'spektrum-kemi', '7.5', 'uppgifter')).toBeNull();
    expect(laborationsFacit(filer, 'spektrum-kemi', 7, 2)?.filnamn).toBe('Kap 7 - Facit Laboration 2.pdf');
    expect(laborationsFacit(filer, 'spektrum-kemi', 7, 1)).toBeNull();
  });

  it('översikten: kapitel och delkapitel med sina facit, laborationer och hur många delkapitel som är täckta', () => {
    const o = facitOversikt(KE, filer, 'fragor');
    expect(o.kapitel.map((k) => k.nr)).toEqual([7, 10]);
    const k7 = o.kapitel[0];
    expect(k7.hela?.filnamn).toBe('Kap 7 - Facit Frågor.pdf');
    expect(k7.delkapitel.map((d) => [d.kod, d.fil?.filnamn ?? null, d.viaKapitlet])).toEqual([
      ['7.4', null, true], ['7.5', 'Kap 7 - Facit 7.5 Frågor.pdf', false], ['7.6', null, true],
    ]);
    expect(k7.laborationer.map((f) => f.laboration)).toEqual([2]);
    expect(k7.nastaLaboration).toBe(3);
    expect(o.kapitel[1]).toMatchObject({ hela: null, laborationer: [], nastaLaboration: 1 });
    expect(o.kapitel[1].delkapitel).toEqual([{ kod: '10.1', namn: 'Kolets kretslopp', fil: null, viaKapitlet: false }]);
    expect([o.finns, o.totalt]).toEqual([3, 4]);
    // Utan filer: ingenting täckt
    expect(facitOversikt(KE, [], 'fragor')).toMatchObject({ finns: 0, totalt: 4 });
  });
});
