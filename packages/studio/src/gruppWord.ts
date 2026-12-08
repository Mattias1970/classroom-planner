/**
 * Del 278 · Gruppens planering som Word-fil: samma mål och begrepp som klassen, och för varje lektion gruppens
 * arbete, klassens innehåll som extra och gruppens tider. Byggd i webbläsaren ur kernelns gruppensPlanering().
 */
import { AlignmentType, BorderStyle, Document, Footer, Packer, PageNumber, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';
import type { GruppPlanering } from '@planner/kernel';

const FONT = 'Calibri';
const BRED = 9638; // A4 minus 2 cm marginaler (DXA)
const FARG = '4B2E83';
const KANT = { style: BorderStyle.SINGLE, size: 4, color: 'BFBFBF' };
const KANTER = { top: KANT, bottom: KANT, left: KANT, right: KANT };
const DAG = ['sön', 'mån', 'tis', 'ons', 'tor', 'fre', 'lör'];

const t = (text: string, o: { bold?: boolean; size?: number; color?: string; italics?: boolean } = {}) => new TextRun({ text, font: FONT, size: 22, ...o });
const dagText = (d: string | null) => (d === null ? '—' : `${DAG[new Date(`${d}T00:00:00Z`).getUTCDay()]} ${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`);

function cell(bredd: number, barn: Paragraph[], fill?: string): TableCell {
  return new TableCell({
    width: { size: bredd, type: WidthType.DXA }, borders: KANTER, margins: { top: 60, bottom: 60, left: 100, right: 100 },
    ...(fill !== undefined ? { shading: { type: ShadingType.CLEAR, fill, color: 'auto' } } : {}), children: barn,
  });
}

export function gruppDokument(p: GruppPlanering): Document {
  const ut: Array<Paragraph | Table> = [];
  ut.push(new Paragraph({ spacing: { after: 40 }, children: [t(`Planering · ${p.grupp}`, { bold: true, size: 40, color: FARG })] }));
  ut.push(new Paragraph({ spacing: { after: 160 }, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: FARG, space: 4 } }, children: [t(`${p.amne} ${p.klass}   ·   Kapitel ${p.kapitelNr} ${p.kapitelNamn}   ·   ${p.bok}`, { size: 24, color: '404040' })] }));
  if (p.mal.length > 0) {
    ut.push(new Paragraph({ spacing: { before: 80, after: 60 }, children: [t('Det här får du lära dig', { bold: true, size: 26 })] }));
    for (const m of p.mal) ut.push(new Paragraph({ spacing: { after: 40 }, indent: { left: 240, hanging: 200 }, children: [t(`•  ${m}`)] }));
  }
  if (p.begrepp.length > 0) {
    ut.push(new Paragraph({ spacing: { before: 120, after: 60 }, children: [t('Begrepp du ska kunna', { bold: true, size: 26 })] }));
    ut.push(new Paragraph({ spacing: { after: 100 }, children: [t(p.begrepp.join(', '))] }));
  }
  ut.push(new Paragraph({ spacing: { before: 140, after: 80 }, children: [t('Lektionerna', { bold: true, size: 26 })] }));
  ut.push(new Paragraph({ spacing: { after: 100 }, children: [t('Arbete är det du gör på lektionen. Extra är klassens uppgifter — dem tar du när arbetet är klart.', { italics: true, color: '404040' })] }));
  const bredder = [1500, 2600, BRED - 4100];
  const huvud = new TableRow({ tableHeader: true, cantSplit: true, children: ['När', 'Lektion', 'Det här gör du'].map((x, j) => cell(bredder[j], [new Paragraph({ children: [t(x, { bold: true, color: 'FFFFFF' })] })], FARG)) });
  const rader = p.lektioner.map((l) => new TableRow({ cantSplit: true, children: [
    cell(bredder[0], [new Paragraph({ children: [t(dagText(l.datum), { bold: true })] }), ...(l.start !== null ? [new Paragraph({ children: [t(`${l.start}–${l.slut}`, { size: 20, color: '404040' })] })] : [])], 'F2F2F2'),
    cell(bredder[1], [new Paragraph({ children: [t(l.namn)] })]),
    cell(bredder[2], [
      // Del 313 · notisen om anpassad nivå, filmen i stället för genomgången och materialet
      ...(l.notis !== undefined && l.notis !== null ? [new Paragraph({ spacing: { after: 40 }, children: [t(l.notis, { italics: true, color: '595959' })] })] : []),
      ...(l.film !== undefined && l.film !== null ? [new Paragraph({ spacing: { after: 40 }, children: [t('Film i stället för genomgång: ', { bold: true }), t(l.film)] })] : []),
      new Paragraph({ spacing: { after: 40 }, children: [t('Arbete: ', { bold: true }), t(l.arbete !== '' ? l.arbete : '—')] }),
      ...(l.material !== undefined && l.material !== null ? [new Paragraph({ spacing: { after: 40 }, children: [t('Material: ', { bold: true }), t(l.material)] })] : []),
      ...(l.extra !== null ? [new Paragraph({ spacing: { after: 40 }, children: [t('Extra: ', { bold: true, color: '595959' }), t(l.extra, { color: '595959' })] })] : []),
      ...(l.tider.length > 0 ? [new Paragraph({ children: [t('Tider: ', { bold: true, size: 20 }), t(l.tider.join(' · '), { size: 20 })] })] : []),
    ]),
  ] }));
  ut.push(new Table({ width: { size: BRED, type: WidthType.DXA }, columnWidths: bredder, rows: [huvud, ...rader] }));
  return new Document({
    styles: { default: { document: { run: { font: FONT, size: 22 } } } },
    sections: [{
      properties: { page: { margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [t(`${p.amne} ${p.klass} · ${p.grupp} · kapitel ${p.kapitelNr} · sida `, { size: 18, color: '808080' }), new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 18, color: '808080' })] })] }) },
      children: ut,
    }],
  });
}

/** 'Planering Kemi 8B Grupp 1 kap 7' */
export function gruppFilnamn(p: GruppPlanering): string {
  return `Planering ${p.amne} ${p.klass} ${p.grupp} kap ${p.kapitelNr}`.replace(/[\\/:*?"<>|]/g, '').trim();
}

export async function laddaNerGruppPlanering(p: GruppPlanering): Promise<void> {
  const blob = await Packer.toBlob(gruppDokument(p));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${gruppFilnamn(p)}.docx`;
  a.click();
  URL.revokeObjectURL(a.href);
}
