// @vitest-environment jsdom
/**
 * Del 299 · Tavlan i mobilvyn: läxförhörets och exit ticketens rum och quiz, arbetet i NO och begreppen under
 * Genomgång.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  bokFromImport, laggInBamForslag, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, sattLektionsplan, sparaBok,
  tomStruktur, type Struktur,
} from '@planner/kernel';
import { Mobil } from '../src/mobil/Mobil';

const KE = bokFromImport(JSON.stringify({
  schema: 'classroom-planner-bok', version: 1,
  bok: { id: 'ke', titel: 'Spektrum Kemi', förlag: 'Sanoma', ämne: 'Kemi', årskurs: 8, kapitelMeta: { '7': { name: 'Organisk kemi', col: '#2e7d32' } } },
  lektioner: { '7': [
    { id: 1, type: 'regular', avsnitt: '7.1 Kolatomen', del: 1, sidor_teori: '158–160', begrepp: 'kolföreningar, organisk kemi', genomgang: 'Varför kol?', ex: 'Testa dig själv 7.1 · uppgift 1–3', soc_start: '—', exit: 'Kemi71 (exit ticket)' },
    { id: 2, type: 'regular', avsnitt: '7.2 Kolväten', del: 1, sidor_teori: '161–165', begrepp: 'kolväte, metan', genomgang: 'Metan och etan', ex: 'Testa dig själv 7.2 · uppgift 1–2', soc_start: 'Kemi71 (läxförhör)', exit: 'Kemi72 (exit ticket)' },
  ] },
}));

/** 8B Kemi mån och ons 13:00–14:10 från mån 30/11: 7.1 på måndagen, 7.2 på onsdagen. */
function bygg(): Struktur {
  resetIdRaknare();
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '2026/2027', start: '2026-11-30', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, KE);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO' });
  s = laggTillKlass(s, { id: 'b', tjanstId: 'tj', namn: '8B' });
  s = laggTillElev(s, { id: 'e1', klassId: 'b', namn: 'Anna Berg', grupp: 'A' });
  s = laggTillAmne(s, { id: 'keB', klassId: 'b', namn: 'Kemi', bokId: 'ke', schema: [{ dag: 1, start: '13:00', slut: '14:10' }, { dag: 3, start: '13:00', slut: '14:10' }] });
  s = registreraPlanering(s, { id: 'pk', amneId: 'keB', bokId: 'ke', skapad: '2026-11-01' });
  return laggInBamForslag(s, 'no');
}
const ONS = '2026-12-02';

describe('Del 299 · tavlan i mobilvyn', () => {
  let rot: ReturnType<typeof createRoot> | null = null;
  let div: HTMLElement;
  beforeEach(() => {
    localStorage.clear(); document.body.innerHTML = ''; div = document.createElement('div'); document.body.appendChild(div); rot = createRoot(div);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${ONS}T11:30:00Z`));
  });
  afterEach(() => { if (rot !== null) act(() => rot!.unmount()); rot = null; vi.useRealTimers(); });
  const q = (sel: string) => div.querySelector(sel) as HTMLElement | null;
  const alla = (sel: string) => [...div.querySelectorAll(sel)] as HTMLElement[];
  const oppna = async (s: Struktur) => {
    act(() => { rot!.render(<Mobil s={s} onDator={() => {}} klocka={() => ({ datum: ONS, tid: '12:30' })} />); });
    await act(async () => { ([...div.querySelectorAll('button')].find((b) => b.textContent === 'Visa tavlan och grupperna') as HTMLElement).click(); });
  };
  /** Varje rad på tavlan: delens namn och texterna under den. */
  const rader = () => alla('.mb-tavla li').map((li) => [li.querySelector('.mb-tavla-del > :first-child')!.textContent, ...[...li.querySelectorAll('.mb-tavla-del > small')].map((x) => x.textContent)]);

  it('läxförhöret och exit ticketen står med rum och quiz, arbetet med sidor och frågor, och begreppen under Genomgång', async () => {
    await oppna(bygg());
    const r = rader();
    expect(r.find((x) => x[0] === 'Läxförhör')).toEqual(['Läxförhör', 'socrative.com · Roomname: Kemi8BB · Quiz: Kemi71 (begrepp 7.1)']);
    expect(r.find((x) => x[0] === 'Genomgång')).toEqual(['Genomgång', 'Metan och etan', 'Begrepp: kolväte, metan']);
    expect(r.find((x) => x[0] === 'Arbete')).toEqual(['Arbete', 'Läs s. 161–165 och besvara skriftligt: Testa dig själv 7.2 · uppgift 1–2']);
    expect(r.find((x) => x[0] === 'Exit ticket')).toEqual(['Exit ticket', 'socrative.com · Roomname: Kemi8BB · Quiz: Kemi72 (begrepp 7.2)']);
    // Frågorna står under Arbete och upprepas inte som exempel under Genomgång; klassens arbete står också i Grupperna
    expect(q('[aria-label="Grupperna"]')!.textContent).toContain('Läs s. 161–165');
  });

  it('utan Genomgång på tavlan står begreppen sist på tavlan', async () => {
    const s = sattLektionsplan(bygg(), { id: 'k1', amneId: 'keB', lektionsIndex: 1, bam: [{ namn: 'Läxförhör', minuter: 10 }, { namn: 'Arbete', minuter: 50 }, { namn: 'Exit ticket', minuter: 10 }] });
    await oppna(s);
    expect(alla('.mb-tavla-begrepp')).toHaveLength(0);
    expect(alla('.mb-tavla-laxa').map((x) => x.textContent)).toContain('Begrepp · kolväte, metan');
  });
});
