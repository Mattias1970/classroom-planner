import { describe, expect, it } from 'vitest';
import {
  avkodaPoang, bokAndringar, bokTillstand, digiexamBokBlad, elevDeltog, elevNivaPoang, innehallsId, klassificeraProv, matchaProv, nyDigiExamBok,
  provUrGrades, tolkaDigiExamBok, uppdateraDigiExamBok, type BokCell, type DigiExamBok, type DigiExamCell, type InkommandeProv,
} from '../src/index.js';

// Fejkade namn — verkliga elevnamn hör inte hemma i kodrepot.
const RUBRIK = ['First Name', 'Last Name', 'E-mail', 'Student Code', 'Final Grade', 'Fråga 1', 'Fråga 2', 'Fråga 3'];
const rad = (f: string, e: string, ps: number[]): DigiExamCell[] => [f, e, `${f}.${e}@elevmail.test`.toLowerCase(), '', ps.reduce((a, b) => a + b, 0), ...ps];
const CA: InkommandeProv = {
  provId: 1001, titel: '8B CA-prov Kropp och Nervsystem', datum: '2026-11-06', starttid: '14:51', status: 'rättad', klass: '8B', rubriker: RUBRIK,
  rader: [rad('Anna', 'Berg', [10, 11, 0]), rad('Omar', 'Ali', [0, 12, 20]), rad('Pia', 'Provlund', [0, 0, 0])],
};
const bokMed = (...ink: InkommandeProv[]): DigiExamBok => uppdateraDigiExamBok(nyDigiExamBok('Biologi', '2026/2027', '2026-12-10 00:00'), ink, '2026-12-10 00:00').bok;
/** Skriver boken till blad och läser tillbaka den, som xlsx-lagret gör (formelceller blir sina värden). */
const rundtur = (bok: DigiExamBok): DigiExamBok => {
  const blad: Record<string, DigiExamCell[][]> = {};
  for (const b of digiexamBokBlad(bok)) blad[b.namn] = b.rader.map((r) => r.map((c: BokCell) => (c !== null && typeof c === 'object' ? c.v : c)));
  return tolkaDigiExamBok(blad);
};

describe('Del 322 · Digiexam-boken: poängkod', () => {
  it('avkodar råpoäng per provtyp: CA tiotal = C och ental = A, ECA hundratal = E', () => {
    expect(avkodaPoang('E', 0.5)).toEqual([0.5, 0, 0]);
    expect(avkodaPoang('CA', 42)).toEqual([0, 4, 2]);
    expect(avkodaPoang('ECA', 121)).toEqual([1, 2, 1]);
    expect(avkodaPoang('ECA', null)).toEqual([0, 0, 0]);
  });

  it('summerar elevens E/C/A per fråga och ser vem som inte deltog', () => {
    const p = provUrGrades(CA);
    expect(p.provtyp).toBe('CA'); expect(p.formaga).toBe('b');
    expect(p.elever.map((e) => elevNivaPoang(p, e))).toEqual([[0, 2, 1], [0, 3, 2], [0, 0, 0]]);
    expect(p.elever.map(elevDeltog)).toEqual([true, true, false]);
    expect(p.max).toEqual([[0, 1, 0], [0, 1, 2], [0, 2, 0]]);
  });

  it('klassificerar provtyp och förmåga ur titeln; CA-titel med E-poäng tolkas som E-prov', () => {
    expect(klassificeraProv('8A ECA Undersökning - Kropp', ['1'], [])).toMatchObject({ provtyp: 'ECA', formaga: 'u' });
    expect(klassificeraProv('ECA Resonemang', ['1'], [])).toMatchObject({ provtyp: 'ECA', formaga: 'r' });
    expect(klassificeraProv('8B E-prov Ekologi', ['1'], [])).toMatchObject({ provtyp: 'E', formaga: 'b' });
    const fragor = Array.from({ length: 12 }, (_, i) => String(i + 1));
    const k = klassificeraProv('Kalle CA-prov Kropp', fragor, [{ namn: 'Kalle Testsson', epost: 'k@elevmail.test', ps: fragor.map(() => 1) }]);
    expect(k.provtyp).toBe('E'); expect(k.anmarkning).toContain('tolkas som E-prov');
  });
});

describe('Del 322 · Digiexam-boken: nytt eller redan sparat prov', () => {
  it('samma Prov-ID är samma prov: oförändrat när innehållet är detsamma, uppdaterat när en poäng ändrats', () => {
    const bok = bokMed(CA);
    expect(matchaProv(bok.prov, provUrGrades(CA)).utfall).toBe('oförändrat');
    const andrad = { ...CA, rader: [rad('Anna', 'Berg', [10, 11, 10]), ...CA.rader.slice(1)] };
    const u = uppdateraDigiExamBok(bok, [andrad], '2026-12-11 08:00');
    expect(u.rapport[0].utfall).toBe('uppdaterat'); expect(u.rapport[0].varfor).toContain('1 elevrader ändrade');
    expect(u.bok.prov).toHaveLength(1); expect(u.bok.prov[0].hamtad).toBe('2026-12-11 08:00'); expect(u.bok.fil['senastUppdaterad']).toBe('2026-12-11 08:00');
  });

  it('samma titel med annan provtid är ett nytt prov — titeln räcker aldrig', () => {
    const bok = bokMed(CA);
    const u = uppdateraDigiExamBok(bok, [{ ...CA, provId: 1002, datum: '2026-11-11', starttid: '10:50' }], '2026-12-11 08:00');
    expect(u.rapport[0].utfall).toBe('nytt'); expect(u.bok.prov).toHaveLength(2);
    const namn = digiexamBokBlad(u.bok).map((b) => b.namn);
    expect(namn).toEqual(['Index', '8B 2026-11-06 1451 CAb', '8B 2026-11-11 1050 CAb', 'Format']);
  });

  it('utan Prov-ID matchas titel + provtid; utan provtid avgör innehållet', () => {
    const bok = bokMed(CA);
    const utanId = { ...CA, provId: undefined };
    expect(matchaProv(bok.prov, provUrGrades(utanId))).toMatchObject({ index: 0, utfall: 'oförändrat', varfor: 'samma titel, datum och starttid' });
    const utanTid = { ...utanId, datum: undefined, starttid: undefined };
    expect(matchaProv(bok.prov, provUrGrades(utanTid))).toMatchObject({ index: 0, utfall: 'oförändrat' });
    const annatInnehall = { ...utanTid, rader: [rad('Kalle', 'Testsson', [10, 0, 0])] };
    const u = uppdateraDigiExamBok(bok, [annatInnehall], '2026-12-11 08:00');
    expect(u.rapport[0].utfall).toBe('kontrollera'); expect(u.bok.prov).toHaveLength(1);
    expect(u.bok.fil['senastUppdaterad']).toBe('2026-12-10 00:00');
  });

  it('innehallsId är oberoende av elevernas ordning men ändras med en enda poäng', () => {
    const a = provUrGrades(CA); const b = provUrGrades({ ...CA, rader: [...CA.rader].reverse() });
    expect(innehallsId(a)).toBe(innehallsId(b)); expect(innehallsId(a)).toHaveLength(12);
    expect(innehallsId(provUrGrades({ ...CA, rader: [rad('Anna', 'Berg', [10, 11, 1]), ...CA.rader.slice(1)] }))).not.toBe(innehallsId(a));
  });
});

describe('Del 322 · Digiexam-boken: filens blad och uppdaterad fil', () => {
  it('skriver Index först med filuppgifter och provtabell, och går att läsa tillbaka oförändrad', () => {
    const bok = bokMed(CA, { ...CA, provId: 1003, titel: '8B E-prov Ekologi', datum: '2026-09-14', starttid: '09:14', rader: [rad('Anna', 'Berg', [1, 0.5, 1])] });
    const blad = digiexamBokBlad(bok);
    expect(blad[0].namn).toBe('Index');
    expect(blad[0].rader.slice(0, 4)).toEqual([['format', 'SuperTeach-Digiexam'], ['version', 2], ['amne', 'Biologi'], ['lasar', '2026/2027']]);
    const rubrik = blad[0].rader.findIndex((r) => r[0] === 'blad');
    expect(blad[0].rader[rubrik + 1].slice(0, 6)).toEqual(['8B 2026-09-14 0914 Eb', '1003', '8B', '8B E-prov Ekologi', '2026-09-14', '09:14']);
    const ca = blad.find((b) => b.namn === '8B 2026-11-06 1451 CAb')!;
    const t = ca.rader.findIndex((r) => r[0] === 'elev');
    expect(ca.rader[t]).toEqual(['elev', 'epost', 'deltog', 'E', 'C', 'A', 'raPoang', 'F1', 'F2', 'F3']);
    expect(ca.rader[t + 4][4]).toEqual({ f: `SUMPRODUCT(INT(H${t + 5}:J${t + 5}/10))`, v: 2 });
    const igen = rundtur(bok);
    expect(igen.prov.map((p) => [p.provId, innehallsId(p)]).sort()).toEqual(bok.prov.map((p) => [p.provId, innehallsId(p)]).sort());
    expect(igen.fil['amne']).toBe('Biologi'); expect(igen.fil['lasar']).toBe('2026/2027');
  });

  it('riktiga maxvärden som läraren skrivit in behålls när provet hämtas om', () => {
    const bok = bokMed(CA);
    const medMax: DigiExamBok = { ...bok, prov: [{ ...bok.prov[0], max: [[0, 1, 0], [0, 1, 2], [0, 3, 0]], maxKalla: 'provets max (läraren)' }] };
    const u = uppdateraDigiExamBok(rundtur(medMax), [{ ...CA, rader: [rad('Anna', 'Berg', [10, 12, 0]), ...CA.rader.slice(1)] }], '2026-12-11 08:00');
    expect(u.rapport[0].utfall).toBe('uppdaterat');
    expect(u.bok.prov[0].max[2]).toEqual([0, 3, 0]); expect(u.bok.prov[0].maxKalla).toBe('provets max (läraren)');
  });

  it('appen ser om filen uppdaterats: nya, ändrade och borttagna prov jämfört med senaste inläsningen', () => {
    const bok = bokMed(CA);
    expect(bokAndringar(null, bok)).toMatchObject({ uppdaterad: true, oforandrade: 0 });
    const minne = bokTillstand(bok);
    expect(bokAndringar(minne, rundtur(bok))).toMatchObject({ uppdaterad: false, oforandrade: 1 });
    const senare = uppdateraDigiExamBok(bok, [
      { ...CA, rader: [rad('Anna', 'Berg', [10, 11, 10]), ...CA.rader.slice(1)] },
      { ...CA, provId: 1002, datum: '2026-11-11', starttid: '10:50' },
    ], '2026-12-11 08:00').bok;
    const a = bokAndringar(minne, senare);
    expect(a.uppdaterad).toBe(true);
    expect(a.andrade.map((p) => p.provId)).toEqual(['1001']); expect(a.nya.map((p) => p.provId)).toEqual(['1002']);
    expect(bokAndringar(bokTillstand(senare), bok).borttagna).toEqual(['1002']);
  });

  it('kastar svenska fel när filen inte är en Digiexam-bok', () => {
    expect(() => tolkaDigiExamBok({ Grades: [] })).toThrow(/Index/);
    expect(() => tolkaDigiExamBok({ Index: [['format', 'x']] })).toThrow(/provtabellen/);
  });
});
