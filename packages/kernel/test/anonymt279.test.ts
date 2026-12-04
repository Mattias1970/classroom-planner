/**
 * Del 279 · Anonymt läge: strukturen som visas har elevernas namn utbytta, och det som sparas får de riktiga
 * värdena tillbaka — orörda fält exakt, ändrade texter med namnen där beteckningarna står kvar.
 */
import { describe, expect, it } from 'vitest';
import {
  ANONYM_DOMAN, anonymText, anonymisera, arAnonymKopia, avanonymisera, bytElevNamn, elevPseudonym, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, resetIdRaknare,
  sattVikarieText, sparaGrupp, tomStruktur, type Struktur,
} from '../src/index.js';

/** 8A: Anna Berg, Omar Ali, Anna Lind. 8B: Pia Provlund, Ted Testsson. Texter som nämner eleverna vid namn. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'MaNO' });
  s = laggTillKlass(laggTillKlass(s, { id: 'a', tjanstId: 'tj', namn: '8A' }), { id: 'b', tjanstId: 'tj', namn: '8B' });
  for (const [id, klassId, namn] of [['e1', 'a', 'Anna Berg'], ['e2', 'a', 'Omar Ali'], ['e3', 'a', 'Anna Lind'], ['e4', 'b', 'Pia Provlund'], ['e5', 'b', 'Ted Testsson']]) s = laggTillElev(s, { id, klassId, namn, grupp: 'A' });
  s = { ...s, elever: s.elever.map((e) => (e.id === 'e2' ? { ...e, epost: 'omar.ali@skola.se', socrativeId: '4711', tidigareNamn: ['Omar Alli'], vardnadshavare: [{ epost: 'far.ali@hem.se', namn: 'Hassan Ali' }, { epost: 'mor.ali@hem.se' }] } : e)) };
  s = sattVikarieText(s, '2026-12-04|obs', 'Omar och Pia sitter längst fram. Annas bok ligger i skåpet, liksom Omars. Ted Testsson har prov.');
  return {
    ...s,
    samtalsUtvarderingar: { 'e2|ma': { text: 'Omar räknar säkert. Ali behöver öva begrepp.' }, 'e1|ma': { text: 'Anna har gjort alla uppgifter.' } },
    samtalsArkiv: [{ id: 'sa1', amneId: 'ma', klassId: 'a', datum: '2026-11-10', fran: '2026-08-17', amne: 'Matematik', klassNamn: '8A', gemensam: 'Klassen har arbetat med geometri.',
      elever: [{ elevId: 'e2', namn: 'Omar Ali', status: 'ok' as never, text: 'Omar är på väg.' }, { elevId: 'e1', namn: 'Anna Berg', status: 'ok' as never, text: 'Anna Berg når målen.' }] }],
    sittplatser: [{ id: 'sp1', klassId: 'a', datum: '2026-08-20', kalla: 'Placering 8A.pptx', platser: [{ elevId: 'e2', text: 'Omar', rad: 0, kol: 0 } as never, { elevId: null, text: 'Kateder', rad: 0, kol: 1 } as never] }],
  };
}
const allText = (s: Struktur): string => JSON.stringify({ elever: s.elever, v: s.vikarieTexter, u: s.samtalsUtvarderingar, a: s.samtalsArkiv, p: s.sittplatser, g: s.planeringsGrupper });
const RIKTIGA = ['Anna', 'Berg', 'Omar', 'Lind', 'Pia', 'Provlund', 'Ted', 'Testsson', 'Hassan', 'skola.se', 'hem.se', '4711', 'Alli'];

describe('Del 279 · anonymisera', () => {
  it('eleverna får beteckningar i nummerordning; e-post, id och vårdnadshavare är utbytta och tidigare namn borta', () => {
    const s = bygg(); const a = anonymisera(s);
    expect(a.elever.map((e) => e.namn)).toEqual(['Elev 01', 'Elev 02', 'Elev 03', 'Elev 04', 'Elev 05']);
    // 8A får 01–03 och 8B 04–05, men inte i klasslistans ordning inom klassen
    expect(a.elever.map((e) => e.klassId)).toEqual(['a', 'a', 'a', 'b', 'b']);
    expect(new Set(a.elever.map((e) => e.id))).toEqual(new Set(['e1', 'e2', 'e3', 'e4', 'e5']));
    const omar = a.elever.find((e) => e.id === 'e2')!; const nr = omar.namn.slice(5);
    expect(omar).toEqual({ id: 'e2', klassId: 'a', grupp: 'A', namn: `Elev ${nr}`, epost: `elev${nr}@${ANONYM_DOMAN}`, socrativeId: `anonym-${nr}`,
      vardnadshavare: [{ epost: `vh1.elev${nr}@${ANONYM_DOMAN}`, namn: 'Vårdnadshavare 1' }, { epost: `vh2.elev${nr}@${ANONYM_DOMAN}` }] });
    expect(elevPseudonym(s, 'e2')).toBe(omar.namn);
    // Inget riktigt namn finns kvar någonstans i det som visas
    for (const ord of RIKTIGA) expect(allText(a)).not.toContain(ord);
    // Originalet är orört, och samma kopia lämnas ut igen
    expect(s.elever.map((e) => e.namn)).toEqual(['Anna Berg', 'Omar Ali', 'Anna Lind', 'Pia Provlund', 'Ted Testsson']);
    expect(anonymisera(s)).toBe(a);
    expect([arAnonymKopia(a), arAnonymKopia(s)]).toEqual([true, false]);
    // Resultat, klasser och annat delas med originalet
    expect(a.klasser).toBe(s.klasser);
  });

  it('namn i lärarens texter byts: hela namn, förnamn och genitiv — ett förnamn som två elever delar får en egen beteckning', () => {
    const s = bygg(); const a = anonymisera(s);
    const p = (id: string) => elevPseudonym(s, id)!;
    expect(a.vikarieTexter!['2026-12-04|obs']).toBe(`${p('e2')} och ${p('e4')} sitter längst fram. Elev As bok ligger i skåpet, liksom ${p('e2')}s. ${p('e5')} har prov.`);
    // Texten om en elev: alla delar av just den elevens namn byts, också efternamnet och ett delat förnamn
    expect(a.samtalsUtvarderingar!['e2|ma'].text).toBe(`${p('e2')} räknar säkert. ${p('e2')} behöver öva begrepp.`);
    expect(a.samtalsUtvarderingar!['e1|ma'].text).toBe(`${p('e1')} har gjort alla uppgifter.`);
    expect(a.samtalsArkiv![0].elever.map((e) => `${e.namn}: ${e.text}`)).toEqual([`${p('e2')}: ${p('e2')} är på väg.`, `${p('e1')}: ${p('e1')} når målen.`]);
    expect(a.samtalsArkiv![0].gemensam).toBe('Klassen har arbetat med geometri.');
    expect((a.sittplatser![0].platser as unknown as Array<{ text: string }>).map((x) => x.text)).toEqual([p('e2'), 'Kateder']);
    expect(anonymText(s, 'Omar Ali är tillagd i Grupp 1 — Pias grupp.')).toBe(`${p('e2')} är tillagd i Grupp 1 — ${p('e4')}s grupp.`);
    expect(anonymText(tomStruktur(), 'Inga elever än. Elev A står kvar.')).toBe('Inga elever än. Elev A står kvar.');
  });
});

describe('Del 279 · avanonymisera', () => {
  it('den anonyma kopian sparad som den är ger exakt den riktiga strukturen — och riktig data lämnas orörd', () => {
    const s = bygg(); const a = anonymisera(s);
    expect(avanonymisera(a, s)).toBe(s);
    expect(avanonymisera(s, s)).toBe(s);
    // En ändring gjord på riktig data (det vanliga): inget byts
    const bytt = bytElevNamn(s, 'e4', 'Pia Provlund-Ek');
    expect(avanonymisera(bytt, s)).toBe(bytt);
    // En kopia av den anonyma strukturen med en ändring vid sidan av: allt annat kommer tillbaka exakt
    const andrad = { ...a, klasser: a.klasser.map((k) => (k.id === 'a' ? { ...k, namn: '8A (ny)' } : k)) };
    const ut = avanonymisera(andrad, s);
    expect(ut.klasser[0].namn).toBe('8A (ny)');
    expect(ut.elever).toBe(s.elever);
    expect([ut.vikarieTexter, ut.samtalsUtvarderingar, ut.samtalsArkiv, ut.sittplatser]).toEqual([s.vikarieTexter, s.samtalsUtvarderingar, s.samtalsArkiv, s.sittplatser]);
  });

  it('elevposter ur den anonyma kopian får namn, e-post, tidigare namn och ordning tillbaka; ett nytt namn skrivet i anonymt läge gäller', () => {
    const s = bygg(); const a = anonymisera(s);
    // Hela elevlistan byggd om ur den anonyma (en ändring av gruppen på en elev)
    const ut = avanonymisera({ ...s, elever: a.elever.map((e) => (e.id === 'e5' ? { ...e, grupp: 'B' as const } : e)) }, s);
    expect(ut.elever.map((e) => `${e.namn} ${e.grupp}`)).toEqual(['Anna Berg A', 'Omar Ali A', 'Anna Lind A', 'Pia Provlund A', 'Ted Testsson B']);
    expect(ut.elever[1]).toEqual(s.elever[1]);                    // e-post, Socrative-id, tidigare namn och vårdnadshavare är tillbaka
    // Ett namn som läraren skriver in i anonymt läge är ett riktigt namn
    const nytt = avanonymisera({ ...s, elever: a.elever.map((e) => (e.id === 'e4' ? { ...e, namn: 'Pia Nyström' } : e)) }, s);
    expect(nytt.elever.find((e) => e.id === 'e4')!.namn).toBe('Pia Nyström');
    expect(nytt.elever.find((e) => e.id === 'e1')!.namn).toBe('Anna Berg');
    // En ny elev och en borttagen
    const fler = avanonymisera({ ...s, elever: [...a.elever.filter((e) => e.id !== 'e3'), { id: 'e9', klassId: 'b', namn: 'Örjan Övnegård', grupp: 'A' as const }] }, s);
    expect(fler.elever.map((e) => e.namn)).toEqual(['Anna Berg', 'Omar Ali', 'Pia Provlund', 'Ted Testsson', 'Örjan Övnegård']);
  });

  it('en text som är orörd kommer tillbaka exakt; en text ändrad i anonymt läge får namnen där beteckningarna står kvar', () => {
    const s = bygg(); const a = anonymisera(s);
    const p = (id: string) => elevPseudonym(s, id)!;
    // Orörd text sparad från ett fält (samma sträng som visades)
    const visad = a.vikarieTexter!['2026-12-04|obs'];
    expect(avanonymisera(sattVikarieText(s, '2026-12-04|obs', visad), s).vikarieTexter).toEqual(s.vikarieTexter);
    // Läraren lägger till en mening sist: förnamn, genitiv och det delade förnamnet står kvar som de var
    const ut = avanonymisera(sattVikarieText(s, '2026-12-04|obs', `${visad} ${p('e4')} hjälper till.`), s);
    expect(ut.vikarieTexter!['2026-12-04|obs']).toBe('Omar och Pia sitter längst fram. Annas bok ligger i skåpet, liksom Omars. Ted Testsson har prov. Pia Provlund hjälper till.');
    // En helt ny text med en beteckning: elevens hela namn sätts in
    expect(avanonymisera(sattVikarieText(s, '2026-12-07|obs', `${p('e5')} börjar.`), s).vikarieTexter!['2026-12-07|obs']).toBe('Ted Testsson börjar.');
    // En samtalstext ändrad i anonymt läge
    const samtal = avanonymisera({ ...s, samtalsUtvarderingar: { ...s.samtalsUtvarderingar, 'e2|ma': { text: `${a.samtalsUtvarderingar!['e2|ma'].text} Bra vecka.` } } }, s);
    expect(samtal.samtalsUtvarderingar!['e2|ma'].text).toBe('Omar räknar säkert. Ali behöver öva begrepp. Bra vecka.');
    expect(samtal.samtalsUtvarderingar!['e1|ma']).toBe(s.samtalsUtvarderingar!['e1|ma']);
  });

  it('en beteckning som står i den riktiga texten från början rörs inte, och en grupp skapad i anonymt läge sparas med riktiga elever', () => {
    let s = bygg();
    s = sattVikarieText(s, '2026-12-08|obs', 'Elev A och Elev 02 i uppgiften på tavlan — Omar visar.');
    const a = anonymisera(s);
    const visad = a.vikarieTexter!['2026-12-08|obs'];
    expect(visad).toBe(`Elev A och Elev 02 i uppgiften på tavlan — ${elevPseudonym(s, 'e2')!} visar.`);
    expect(avanonymisera(sattVikarieText(s, '2026-12-08|obs', `${visad} Klart.`), s).vikarieTexter!['2026-12-08|obs']).toBe('Elev A och Elev 02 i uppgiften på tavlan — Omar visar. Klart.');
    // Gruppen bär elevernas id — inget att byta
    const g = sparaGrupp(s, { klassId: 'a', namn: 'Grupp 1', elevIds: ['e2', 'e1'] }).s;
    expect(avanonymisera(g, s)).toBe(g);
    expect(anonymisera(g).planeringsGrupper![0]).toMatchObject({ namn: 'Grupp 1', elevIds: ['e2', 'e1'] });
  });
});
