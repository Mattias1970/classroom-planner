// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { beforeEach, describe, expect, it } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { bokFromImport, importeraResultat, laggTillAmne, laggTillElev, laggTillKlass, laggTillSkolar, laggTillTjanst, registreraPlanering, resetIdRaknare, sparaBok, tomStruktur, type Struktur } from '@planner/kernel';
import { saknadeText, VeckorapportLarm, Veckorapporter } from '../src/Veckorapporter';
import { sparaStruktur } from '../src/store';

function bygg(): Struktur {
  const BIO = bokFromImport(JSON.stringify({
    schema: 'classroom-planner-bok', version: 1,
    bok: { id: 'bio', titel: 'Spektrum Biologi', förlag: 'Liber', ämne: 'Biologi', årskurs: 8, kapitelMeta: { '4': { name: 'Ekologi', col: '#2f8f5a' } } },
    lektioner: { '4': [{ id: 1, type: 'regular', avsnitt: '4.1 Ekosystem', del: 1 }, { id: 2, type: 'regular', avsnitt: '4.1 Ekosystem', del: 2 }, { id: 3, type: 'regular', avsnitt: '4.2 Näringskedjor', del: 1 }] },
  }));
  let s = laggTillSkolar(tomStruktur(), { id: 'la', namn: '26/27', start: '2026-08-17', slut: '2027-06-11', dagar: [] });
  s = sparaBok(s, BIO);
  s = laggTillTjanst(s, { id: 'tj', skolarId: 'la', namn: 'NO' });
  s = laggTillKlass(s, { id: 'k', tjanstId: 'tj', namn: '8B' });
  s = laggTillAmne(s, { id: 'bi', klassId: 'k', namn: 'Biologi', bokId: 'bio', schema: [{ dag: 1, start: '08:10', slut: '09:10' }] });
  s = registreraPlanering(s, { id: 'pl', amneId: 'bi', bokId: 'bio', skapad: '2026-08-10' });
  s = laggTillElev(s, { id: 'e1', klassId: 'k', namn: 'Anna Berg', grupp: 'A' });
  s = importeraResultat(s, { klassId: 'k', amneId: 'bi', kalla: 'socrative-exit', prov: 'Biologi41', datum: '2026-08-17', rum: 'BIOLOGI41', rader: [{ namn: 'Anna Berg', poang: 7, maxPoang: 10 }] }).s;
  return s;
}
beforeEach(() => { localStorage.clear(); resetIdRaknare(); document.body.innerHTML = ''; });

describe('Del 194 · Veckorapporter', () => {
  it('larm fredag 16:00 → skapa rapporten → att-göra-listan bockas → larmet försvinner', async () => {
    let s = bygg(); sparaStruktur(s);
    const div = document.createElement('div'); document.body.appendChild(div);
    const root = createRoot(div);
    let nu = { datum: '2026-08-21', tid: '15:00' };
    const kor = (fn: () => Struktur) => { s = fn(); sparaStruktur(s); rendera(); };
    const rendera = () => act(() => root.render(<Veckorapporter s={s} kor={kor} nu={nu} />));
    rendera();
    // Fredag 15:00: inget larm
    expect(div.querySelector('[role="alert"]')).toBeNull();
    expect(div.textContent).toContain('Inga veckorapporter än');
    nu = { datum: '2026-08-21', tid: '16:00' }; rendera();
    const larm = () => div.querySelector('[role="alert"]');
    // Del 323: larmet är stängt även på sidan Veckorapporter — en röd prick visar att det finns något att se
    expect(larm()!.textContent).toContain('Veckorapport för v.34 ska skapas och skickas');
    expect(larm()!.querySelector('.st-vecko-prick')).not.toBeNull();
    expect(larm()!.querySelector('[aria-label="Rapporter att skapa"]')).toBeNull();
    await act(async () => { (larm()!.querySelector('button.st-vecko-vaxla') as HTMLButtonElement).click(); });
    // Del 247: utfällt — rapporten att skapa är en knapp, att-göra en tabell
    expect(larm()!.querySelector('[aria-label="Rapporter att skapa"]')!.textContent).toContain('dags fredag 16:00');
    const skapaKnapp = larm()!.querySelector('button[aria-label="Skapa veckorapport v.34 (17–21 augusti 2026)"]') as HTMLButtonElement;
    expect(skapaKnapp.textContent).toBe('✍ v.34 17–21 augusti');
    await act(async () => { skapaKnapp.click(); });
    expect(s.veckorapporter).toHaveLength(1);
    expect(s.veckorapporter![0]).toMatchObject({ vecka: 34, skapad: '2026-08-21 16:00' });
    expect(s.veckorapporter![0].amnen[0].text).toContain('Vad vi gjort: kapitel 4 Ekologi — 4.1 Ekosystem (1 lektion).');
    expect(s.veckorapporter![0].amnen[0].text).toContain('Exit tickets: Biologi41 (mån 17 aug) snitt 70 %, 1 av 1 elever.');
    // Rapporten i listan, larmet visar att-göra-listan
    expect(div.textContent).toContain('8B · Biologi');
    expect(larm()!.textContent).toContain('Ladda upp inlämningar i Teams');
    const rutor = () => [...larm()!.querySelectorAll('input[type="checkbox"]')] as HTMLInputElement[];
    expect(rutor()).toHaveLength(3);
    for (let i = 0; i < 3; i += 1) await act(async () => { rutor()[i].click(); });
    expect(s.veckorapporter![0].todo.every((t) => t.klar)).toBe(true);
    expect(larm()).toBeNull();
    expect(div.textContent).toContain('3/3 klara');
    // Ta bort → veckan saknas igen
    window.confirm = () => true;
    await act(async () => { [...div.querySelectorAll('button')].find((b) => b.textContent?.includes('Ta bort'))!.click(); });
    expect(s.veckorapporter).toBeUndefined();
    expect(larm()!.textContent).toContain('v.34');
  });

  it('larmet ensamt: inget skolår → inget larm', () => {
    const div = document.createElement('div'); document.body.appendChild(div);
    act(() => createRoot(div).render(<VeckorapportLarm s={tomStruktur()} kor={() => {}} nu={{ datum: '2026-08-21', tid: '17:00' }} />));
    expect(div.querySelector('[role="alert"]')).toBeNull();
  });
});

describe('Del 247 · larmet är en rad som fälls ut', () => {
  const nu = { datum: '2026-09-04', tid: '17:00' };   // v.34, v.35 och v.36 är dags
  function starta() {
    let s = bygg(); sparaStruktur(s);
    const div = document.createElement('div'); document.body.appendChild(div);
    const root = createRoot(div);
    const rendera = () => act(() => root.render(<VeckorapportLarm s={s} kor={kor} nu={nu} onOppna={() => {}} />));
    const kor = (fn: () => Struktur) => { s = fn(); sparaStruktur(s); rendera(); };
    rendera();
    const larm = () => div.querySelector('[role="alert"]')!;
    const vaxla = () => larm().querySelector('button.st-vecko-vaxla') as HTMLButtonElement;
    return { div, larm, vaxla, s: () => s, stang: () => act(() => root.unmount()) };
  }

  it('hopfälld från början: en rad med hur mycket som återstår — inga knappar per vecka, inga kryssrutor', () => {
    const { larm, vaxla, stang } = starta();
    expect(vaxla().getAttribute('aria-expanded')).toBe('false');
    expect([...larm().querySelectorAll('.st-vecko-bricka')].map((b) => b.textContent)).toEqual(['Veckorapporter för v.34, v.35 och v.36 ska skapas och skickas']);
    expect(larm().querySelector('[aria-label="Rapporter att skapa"]')).toBeNull();
    expect(larm().querySelectorAll('input[type="checkbox"]')).toHaveLength(0);
    expect([...larm().querySelectorAll('button')].map((b) => b.textContent!.trim())).toEqual(['▸ 🔔 Veckorapport', '📅 Veckorapporter']);
    stang();
  });

  it('utfälld: rapporterna skapas med en knapp per vecka eller alla på en gång; att-göra är en tabell med en rad per vecka', async () => {
    const { larm, vaxla, s, stang } = starta();
    await act(async () => { vaxla().click(); });
    expect(vaxla().getAttribute('aria-expanded')).toBe('true');
    const skapaDel = () => larm().querySelector('[aria-label="Rapporter att skapa"]');
    expect([...skapaDel()!.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['✍ v.34 17–21 augusti', '✍ v.35 24–28 augusti', '✍ v.36 31 augusti–4 september', 'Skapa alla 3']);
    await act(async () => { [...skapaDel()!.querySelectorAll('button')].find((b) => b.textContent === 'Skapa alla 3')!.click(); });
    expect(s().veckorapporter!.map((r) => r.vecka).sort()).toEqual([34, 35, 36]);
    expect(skapaDel()).toBeNull();
    expect([...larm().querySelectorAll('.st-vecko-bricka')].map((b) => b.textContent)).toEqual(['9 att göra · 3 veckor']);

    // Tabellen: en kolumn per punkt, en rad per vecka (senaste först)
    const tabell = larm().querySelector('table.st-vecko-matris')!;
    expect([...tabell.querySelectorAll('thead th')].map((th) => th.textContent)).toEqual(['Vecka', 'Ladda upp inlämningar i Teams', 'Spara inlämningar från Magma', 'Spara inlämningar från Socrative', '']);
    expect([...tabell.querySelectorAll('tbody th')].map((th) => th.textContent)).toEqual(['v.36 31 augusti–4 september', 'v.35 24–28 augusti', 'v.34 17–21 augusti']);
    expect(tabell.querySelectorAll('input[type="checkbox"]')).toHaveLength(9);

    // En punkt i taget …
    await act(async () => { (larm().querySelector('input[aria-label="Spara inlämningar från Magma v.35"]') as HTMLInputElement).click(); });
    expect(s().veckorapporter!.find((r) => r.vecka === 35)!.todo.map((t) => t.klar)).toEqual([false, true, false]);
    expect(larm().textContent).toContain('8 punkter kvar');
    // … eller hela veckan: raden försvinner när allt är klart
    await act(async () => { (larm().querySelector('button[aria-label="Bocka av allt för v.36"]') as HTMLButtonElement).click(); });
    expect(s().veckorapporter!.find((r) => r.vecka === 36)!.todo.every((t) => t.klar)).toBe(true);
    expect([...larm().querySelectorAll('tbody th')].map((th) => th.textContent)).toEqual(['v.35 24–28 augusti', 'v.34 17–21 augusti']);
    expect([...larm().querySelectorAll('.st-vecko-bricka')].map((b) => b.textContent)).toEqual(['5 att göra · 2 veckor']);
    stang();
  });

  it('Del 323: raden säger vilka veckor som ska skapas och skickas — många veckor blir ett spann', () => {
    const v = (vecka: number) => ({ ar: 2027, vecka, fran: '2027-01-11', till: '2027-01-15' });
    expect(saknadeText([v(2)])).toBe('Veckorapport för v.2 ska skapas och skickas');
    expect(saknadeText([v(2), v(3)])).toBe('Veckorapporter för v.2 och v.3 ska skapas och skickas');
    expect(saknadeText([v(2), v(3), v(4), v(5), v(6)])).toBe('Veckorapporter för v.2–v.6 (5 veckor) ska skapas och skickas');
  });

  it('Del 323: larmet är alltid stängt när appen öppnas igen, med röd prick', async () => {
    const forsta = starta();
    expect(forsta.larm().querySelector('.st-vecko-prick')).not.toBeNull();
    await act(async () => { forsta.vaxla().click(); });
    expect(forsta.vaxla().getAttribute('aria-expanded')).toBe('true');
    forsta.stang();
    const andra = starta();
    expect(andra.vaxla().getAttribute('aria-expanded')).toBe('false');
    expect(andra.larm().querySelector('[aria-label="Rapporter att skapa"]')).toBeNull();
    expect(andra.larm().querySelector('.st-vecko-prick')).not.toBeNull();
    andra.stang();
  });
});
