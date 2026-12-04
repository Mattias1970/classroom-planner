/**
 * Del 275 · Lektionskorten ligger lagrade per plats i planeringen. Ändringar som lägger om passen (schema, val av
 * teori/laboration på ett pass, laborationslistan, NO-period och -ordning, läsårets dagar) körs genom `korMedKort`,
 * som låter korten följa sina lektioner. Hörde ett kort till en lektion som inte längre finns säger meddelandet det.
 */
import { foljKortenMed, type Struktur } from '@planner/kernel';
import { lasStruktur } from './store.js';

const idagNu = () => new Date().toISOString().slice(0, 10);

export function korMedKort(kor: (fn: () => Struktur, m: string) => void, fn: () => Struktur, m: string, idag: string = idagNu()): void {
  let fel: unknown = null; let r: ReturnType<typeof foljKortenMed> | null = null;
  try { const fore = lasStruktur(); r = foljKortenMed(fore, fn(), idag); } catch (e) { fel = e; }
  // Ett fel visas som vanligt av kor (som fångar det och skriver ut meddelandet)
  if (r === null) { kor(() => { throw fel; }, m); return; }
  const svar = r;
  const tillagg = [
    ...(svar.flyttade > 0 ? [`${svar.flyttade} lektionskort följde med sina lektioner`] : []),
    ...(svar.borttagna > 0 ? [`${svar.borttagna} lektionskort hörde till lektioner som inte längre finns i planeringen och togs bort (ångra med ↩ om det blev fel)`] : []),
  ];
  kor(() => svar.s, tillagg.length > 0 && m !== '' ? `${m} ${tillagg.join('; ')}.` : m);
}
