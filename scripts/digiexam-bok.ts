/**
 * Uppdaterar Digiexam-boken (en Excelfil per ämne och läsår, ett blad per prov).
 *
 *   npx vite-node scripts/digiexam-bok.ts -- uppdatera <bok.xlsx> <inkommande.json> [--amne Biologi] [--lasar 2026/2027] [--tid "2026-12-10 00:00"]
 *
 * inkommande.json: lista av { provId?, titel, datum?, starttid?, status?, klass?, rubriker, rader }
 * där rubriker/rader är Digiexams blad Grades. All logik ligger i kärnan
 * (packages/kernel/src/domain/digiexamBok.ts); här sker bara fil- och xlsx-hantering.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import * as XLSX from 'xlsx';
import {
  digiexamBokBlad, nyDigiExamBok, tolkaDigiExamBok, uppdateraDigiExamBok,
  type BokCell, type DigiExamCell, type InkommandeProv,
} from '../packages/kernel/src/index.js';

function lasBok(sokvag: string): Record<string, DigiExamCell[][]> {
  const wb = XLSX.read(readFileSync(sokvag), { type: 'buffer' });
  const blad: Record<string, DigiExamCell[][]> = {};
  for (const namn of wb.SheetNames) blad[namn] = XLSX.utils.sheet_to_json<DigiExamCell[]>(wb.Sheets[namn], { header: 1, defval: null, blankrows: true });
  return blad;
}

function cell(c: BokCell): XLSX.CellObject | null {
  if (c === null) return null;
  if (typeof c === 'number') return { t: 'n', v: c };
  if (typeof c === 'string') return { t: 's', v: c };
  return typeof c.v === 'number' ? { t: 'n', v: c.v, f: c.f } : { t: 's', v: c.v, f: c.f };
}

function skrivBok(sokvag: string, blad: ReturnType<typeof digiexamBokBlad>): void {
  const wb = XLSX.utils.book_new();
  for (const b of blad) {
    const ws: XLSX.WorkSheet = {};
    let bredd = 0;
    b.rader.forEach((rad, r) => rad.forEach((c, k) => {
      const co = cell(c); if (co === null) return;
      ws[XLSX.utils.encode_cell({ r, c: k })] = co; bredd = Math.max(bredd, k);
    }));
    ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, b.rader.length - 1), c: bredd } });
    ws['!cols'] = b.namn === 'Format' ? [{ wch: 160 }] : b.namn === 'Index' ? [{ wch: 26 }, { wch: 13 }, { wch: 7 }, { wch: 52 }, { wch: 12 }] : [{ wch: 30 }, { wch: 48 }];
    XLSX.utils.book_append_sheet(wb, ws, b.namn);
  }
  writeFileSync(sokvag, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer);
}

const arg = process.argv.slice(2).filter((a) => a !== '--');
const flagga = (namn: string): string | undefined => { const i = arg.indexOf(`--${namn}`); return i === -1 ? undefined : arg[i + 1]; };
const [kommando, bokfil, infil] = arg;
if (kommando !== 'uppdatera' || bokfil === undefined || infil === undefined) {
  console.error('Användning: npx vite-node scripts/digiexam-bok.ts -- uppdatera <bok.xlsx> <inkommande.json> [--amne Ä] [--lasar L] [--tid T]');
  process.exit(2);
}
const nu = new Date();
const tid = flagga('tid') ?? `${nu.getFullYear()}-${String(nu.getMonth() + 1).padStart(2, '0')}-${String(nu.getDate()).padStart(2, '0')} ${String(nu.getHours()).padStart(2, '0')}:${String(nu.getMinutes()).padStart(2, '0')}`;
const fore = existsSync(bokfil) ? tolkaDigiExamBok(lasBok(bokfil)) : nyDigiExamBok(flagga('amne') ?? '', flagga('lasar') ?? '', tid);
const inkommande = JSON.parse(readFileSync(infil, 'utf8')) as InkommandeProv[];
const { bok, rapport } = uppdateraDigiExamBok(fore, inkommande, tid);
skrivBok(bokfil, digiexamBokBlad(bok));
const antal: Record<string, number> = {};
for (const r of rapport) {
  antal[r.utfall] = (antal[r.utfall] ?? 0) + 1;
  console.log(`${r.utfall.padEnd(12)} ${r.datum} ${r.starttid} ${r.titel} (${r.provId}) – ${r.varfor}`);
}
console.log(JSON.stringify(antal));
