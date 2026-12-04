/**
 * Del 272 · Vikarieplaneringen som Word-fil (.docx), byggd i webbläsaren ur kernelns vikarieplanering().
 * Layout: rubrik med dag och lärare, en översikt över dagens pass, och sedan ett block per pass — en färgad
 * rad med tid, klass och ämne, följd av det eleverna ska göra. Etiketter ('Eleverna ska:', 'Film:') står i
 * fetstil, länkar är klickbara, och lärarens OBS står i en ruta sist för dagen.
 */
import {
  AlignmentType, BorderStyle, Document, ExternalHyperlink, Footer, Packer, PageNumber, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType,
} from 'docx';
import { vikarieArRubrik, vikarieLankar, vikariePassRubrik, vikarieRad, type VikarieDag, type VikariePass, type VikariePlan } from '@planner/kernel';

const FONT = 'Calibri';
const BRED = 9638; // A4 minus 2 cm marginaler (DXA)
const FARG = '1F4E79';
const LJUS = 'DCE6F1';
const KANT = { style: BorderStyle.SINGLE, size: 4, color: 'BFBFBF' };
const KANTER = { top: KANT, bottom: KANT, left: KANT, right: KANT };
const INGEN = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const UTAN_KANT = { top: INGEN, bottom: INGEN, left: INGEN, right: INGEN };

const t = (text: string, o: { bold?: boolean; size?: number; color?: string; italics?: boolean } = {}) => new TextRun({ text, font: FONT, size: 22, ...o });

/** En textrad med klickbara länkar. */
function medLankar(text: string, o: { bold?: boolean } = {}): Array<TextRun | ExternalHyperlink> {
  return vikarieLankar(text).map((b) => (b.url === undefined ? t(b.text, o)
    : new ExternalHyperlink({ link: b.url, children: [new TextRun({ text: b.text, font: FONT, size: 22, style: 'Hyperlink', color: '0563C1', underline: {} })] })));
}

/** Passets text som stycken: lektionens rad, stegrubriker ('Visa film') och etiketter i fetstil, tomma rader blir luft. */
function textStycken(text: string): Paragraph[] {
  const rader = text.split('\n').map((r) => r.trimEnd());
  const ut: Paragraph[] = [];
  let forsta = true;
  for (const rad of rader) {
    if (rad.trim() === '') { ut.push(new Paragraph({ spacing: { after: 60 }, children: [] })); continue; }
    const { etikett, text: rest } = vikarieRad(rad);
    // keepLines + keepNext: passets rader hålls ihop med passets färgade rad, så ett pass inte delas mellan två sidor
    if (etikett !== null) ut.push(new Paragraph({ keepLines: true, keepNext: true, spacing: { after: 70 }, indent: { left: 120 }, children: [t(`${etikett}: `, { bold: true }), ...medLankar(rest)] }));
    // Del 277 · en stegrubrik ('Visa film') står i fetstil med lite luft över; lektionens rad står i vanlig stil
    else ut.push(new Paragraph({ keepLines: true, keepNext: true, spacing: { before: vikarieArRubrik(rad) && !forsta ? 80 : 0, after: 70 }, indent: { left: 120 }, children: medLankar(rad, vikarieArRubrik(rad) ? { bold: true } : {}) }));
    forsta = false;
  }
  return ut;
}

/** Den färgade raden överst i ett pass: tid till vänster, klass och ämne till höger. */
function passHuvud(p: VikariePass): Table {
  const v = 2300;
  const cell = (bredd: number, barn: Paragraph[], fill: string) => new TableCell({
    width: { size: bredd, type: WidthType.DXA }, borders: UTAN_KANT, margins: { top: 80, bottom: 80, left: 140, right: 140 },
    shading: { type: ShadingType.CLEAR, fill, color: 'auto' }, children: barn,
  });
  return new Table({
    width: { size: BRED, type: WidthType.DXA }, columnWidths: [v, BRED - v],
    rows: [new TableRow({ cantSplit: true, children: [
      cell(v, [new Paragraph({ keepNext: true, children: [t(`${p.start} – ${p.slut}`, { bold: true, color: 'FFFFFF', size: 24 })] })], FARG),
      cell(BRED - v, [new Paragraph({ keepNext: true, children: [
        t(`${p.klassNamn !== '' ? `${p.klassNamn} ` : ''}${p.amnesNamn}`, { bold: true, size: 24 }),
        ...(p.marke !== null ? [t(`   ${p.marke}`, { italics: true, color: '404040' })] : []),
      ] })], LJUS),
    ] })],
  });
}

/** Översikten över dagens pass. */
function oversikt(d: VikarieDag): Table {
  const bredder = [1700, 1100, 2100, BRED - 4900];
  const rad = (celler: string[], huvud: boolean) => new TableRow({
    tableHeader: huvud, cantSplit: true,
    children: celler.map((c, j) => new TableCell({
      width: { size: bredder[j], type: WidthType.DXA }, borders: KANTER, margins: { top: 50, bottom: 50, left: 100, right: 100 },
      shading: huvud ? { type: ShadingType.CLEAR, fill: 'F2F2F2', color: 'auto' } : undefined,
      children: [new Paragraph({ children: [t(c, { bold: huvud, size: 20 })] })],
    })),
  });
  return new Table({
    width: { size: BRED, type: WidthType.DXA }, columnWidths: bredder,
    rows: [rad(['Tid', 'Klass', 'Ämne', 'Lektion'], true), ...d.pass.map((p) => rad([`${p.start} – ${p.slut}`, p.klassNamn, `${p.amnesNamn}${p.marke !== null ? ` (${p.marke})` : ''}`, p.lektion], false))],
  });
}

/** Rutan med lärarens OBS för dagen. */
function obsRuta(text: string): Table {
  return new Table({
    width: { size: BRED, type: WidthType.DXA }, columnWidths: [BRED],
    rows: [new TableRow({ cantSplit: true, children: [new TableCell({
      width: { size: BRED, type: WidthType.DXA }, margins: { top: 100, bottom: 100, left: 160, right: 160 },
      borders: { top: { style: BorderStyle.SINGLE, size: 8, color: 'BF8F00' }, bottom: { style: BorderStyle.SINGLE, size: 8, color: 'BF8F00' }, left: { style: BorderStyle.SINGLE, size: 8, color: 'BF8F00' }, right: { style: BorderStyle.SINGLE, size: 8, color: 'BF8F00' } },
      shading: { type: ShadingType.CLEAR, fill: 'FFF2CC', color: 'auto' },
      children: [new Paragraph({ spacing: { after: 60 }, children: [t('OBS!', { bold: true })] }), ...text.split('\n').map((r) => new Paragraph({ spacing: { after: 50 }, children: medLankar(r) }))],
    })] })],
  });
}

const ar = (p: VikariePlan) => p.fran.slice(0, 4);
const luft = (after = 120) => new Paragraph({ spacing: { after }, children: [] });

/** Dokumentet: rubrik, inledning och varje dag med översikt, pass och OBS. */
export function vikarieDokument(p: VikariePlan): Document {
  const ut: Array<Paragraph | Table> = [];
  const dagar = p.dagar.length === 0 ? '' : p.dagar.length === 1 ? `${p.dagar[0].rubrik} ${ar(p)}` : `${p.dagar[0].rubrik} – ${p.dagar[p.dagar.length - 1].rubrik} ${ar(p)}`;
  ut.push(new Paragraph({ spacing: { after: 40 }, children: [t('Vikarieplanering', { bold: true, size: 40, color: FARG })] }));
  ut.push(new Paragraph({ spacing: { after: 160 }, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: FARG, space: 4 } }, children: [t([dagar, p.larare !== null ? `Lärare: ${p.larare}` : ''].filter((x) => x !== '').join('   ·   '), { size: 24, color: '404040' })] }));
  for (const rad of p.intro.split('\n')) if (rad.trim() !== '') ut.push(new Paragraph({ spacing: { after: 120 }, children: medLankar(rad) }));
  if (p.dagar.length === 0) ut.push(new Paragraph({ children: [t('Inga lektioner de valda dagarna.', { italics: true })] }));
  p.dagar.forEach((d, i) => {
    ut.push(new Paragraph({ pageBreakBefore: i > 0, spacing: { before: 120, after: 100 }, keepNext: true, children: [t(d.rubrik, { bold: true, size: 32 })] }));
    ut.push(oversikt(d), luft(200));
    for (const x of d.pass) {
      ut.push(passHuvud(x), new Paragraph({ keepNext: true, spacing: { after: 60 }, children: [] }));
      // Del 274 · passets tider enligt ämnets vikariemall
      if (x.tider.length > 0) ut.push(new Paragraph({ keepLines: true, keepNext: true, spacing: { after: 90 }, indent: { left: 120 }, children: [t('Tider: ', { bold: true, color: '1F4E79' }), t(x.tider.join('   ·   '), { color: '1F4E79' })] }));
      ut.push(...(x.text.trim() === '' ? [new Paragraph({ spacing: { after: 70 }, indent: { left: 120 }, children: [t('—')] })] : textStycken(x.text.trim())));
      ut.push(luft(160));
    }
    if (d.obs.trim() !== '') ut.push(obsRuta(d.obs.trim()));
  });
  return new Document({
    styles: { default: { document: { run: { font: FONT, size: 22 } } } },
    sections: [{
      properties: { page: { margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [t(`Vikarieplanering${dagar !== '' ? ` · ${dagar}` : ''} · sida `, { size: 18, color: '808080' }), new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 18, color: '808080' })] })] }) },
      children: ut,
    }],
  });
}

/** 'Vikarieplanering 2026-12-03' eller 'Vikarieplanering 2026-12-03–2026-12-04'. */
export function vikarieFilnamn(p: VikariePlan): string {
  const forsta = p.dagar[0]?.datum ?? p.fran; const sista = p.dagar[p.dagar.length - 1]?.datum ?? p.till;
  return `Vikarieplanering ${forsta}${sista !== forsta ? `–${sista}` : ''}`;
}

/** Bygger och laddar ner vikarieplaneringen. */
export async function laddaNerVikarieplanering(p: VikariePlan): Promise<void> {
  const blob = await Packer.toBlob(vikarieDokument(p));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${vikarieFilnamn(p)}.docx`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Rubrikraden för ett pass, som i dokumentet — används också i appens förhandsvisning. */
export const passRubrik = vikariePassRubrik;
