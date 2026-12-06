/**
 * Del 305 · Förnamn utan namnkonflikt, ljudsignalen vid larm och krysslistan med vanliga anpassningar.
 */
import { describe, expect, it } from 'vitest';
import {
  MOBIL_LJUD, MOBIL_LJUDEN, MOBIL_STANDARD, VANLIGA_ANPASSNINGAR, aktivAnpassning, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, mobilInstallningar,
  resetIdRaknare, tomStruktur, unikaFornamn, vaxlaAnpassning, type Struktur,
} from '../src/index.js';

describe('Del 305 · förnamnen', () => {
  it('bara förnamnet när det är unikt — annars så mycket av efternamnet som behövs', () => {
    expect(unikaFornamn(['Anna Berg', 'Omar Ali', 'Pia Provlund'])).toEqual(['Anna', 'Omar', 'Pia']);
    expect(unikaFornamn(['Anna Berg', 'Anna Bengtsson', 'Anna Ek', 'Omar Ali'])).toEqual(['Anna Ber', 'Anna Ben', 'Anna E', 'Omar']);
    expect(unikaFornamn(['Ali, Omar', 'Berg, Anna'])).toEqual(['Omar', 'Anna']);
    expect(unikaFornamn(['Elev 01', 'Elev 02', 'Elev 03'])).toEqual(['Elev 01', 'Elev 02', 'Elev 03']);   // anonymt läge
    expect(unikaFornamn(['Anna Berg', 'Anna Berg'])).toEqual(['Anna', 'Anna']);                           // samma namn = samma text
  });
});

describe('Del 305 · ljudsignalen', () => {
  it('pip som standard; okända val blir standard; signalerna är korta', () => {
    expect(MOBIL_LJUDEN).toEqual(['av', 'pip', 'dubbelpip', 'ding', 'mjuk']);
    expect(MOBIL_STANDARD.ljud).toBe('pip');
    expect([mobilInstallningar({ ljud: 'ding' }).ljud, mobilInstallningar({ ljud: 'tuta' }).ljud, mobilInstallningar(null).ljud]).toEqual(['ding', 'pip', 'pip']);
    expect(MOBIL_LJUD.av.toner).toEqual([]);
    for (const l of MOBIL_LJUDEN) expect(MOBIL_LJUD[l].toner.reduce((a, t) => a + t.ms + t.paus, 0)).toBeLessThanOrEqual(1100);
  });
});

function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'Ma' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillElev(s, { id: 'e1', klassId: 'b', namn: 'Anna Berg', grupp: 'A' });
  return laggTillAmne(s, { id: 'maB', klassId: 'b', namn: 'Matematik', schema: [{ dag: 1, start: '10:50', slut: '12:00' }] });
}

describe('Del 305 · krysslistan med vanliga anpassningar', () => {
  it('kryssa i lägger in från i dag; kryssa ur samma dag tar bort; senare avslutas den och står kvar', () => {
    expect(VANLIGA_ANPASSNINGAR).toContain('Extra startstöd');
    let s = vaxlaAnpassning(bygg(), { elevId: 'e1', text: 'Extra startstöd', amneId: 'maB', idag: '2026-12-02' });
    expect(s.anpassningar!.map((a) => [a.text, a.amneId, a.datum, a.avslutad])).toEqual([['Extra startstöd', 'maB', '2026-12-02', undefined]]);
    expect(aktivAnpassning(s, 'e1', 'extra STARTSTÖD', 'maB', '2026-12-02')).not.toBeNull();     // samma text oavsett skiftläge
    expect(aktivAnpassning(s, 'e1', 'Extra startstöd', undefined, '2026-12-02')).toBeNull();     // gäller ämnet, inte alla ämnen
    expect(vaxlaAnpassning(s, { elevId: 'e1', text: 'Extra startstöd', amneId: 'maB', idag: '2026-12-02' }).anpassningar).toEqual([]);
    s = vaxlaAnpassning(s, { elevId: 'e1', text: 'Extra startstöd', amneId: 'maB', idag: '2026-12-09' });
    expect(s.anpassningar!.map((a) => [a.datum, a.avslutad])).toEqual([['2026-12-02', '2026-12-09']]);
    // samma dag i igen: den avslutade gäller igen — ingen dubblett
    s = vaxlaAnpassning(s, { elevId: 'e1', text: 'Extra startstöd', amneId: 'maB', idag: '2026-12-09' });
    expect(s.anpassningar!.map((a) => [a.datum, a.avslutad])).toEqual([['2026-12-02', undefined]]);
  });
});
