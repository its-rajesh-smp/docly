import {
  extractText,
  getDocumentProxy,
  inspectPages,
  type PageInspection,
} from 'unpdf';
import { PDFDocument } from 'pdf-lib';
import mammoth from 'mammoth';
import Excel from 'exceljs';

export class ExtractionError extends Error {}
export interface Passage {
  locator: string;
  content: string;
}

type OCR = (page: Uint8Array) => Promise<string>;

/** Skip blank pages, small logos and scans with usable text layers. */
export function needsOCR(text: string, page: PageInspection) {
  const chars = text.replace(/\s/g, '');
  const broken = chars.match(/[\uFFFD\uE000-\uF8FF]/g)?.length ?? 0;
  if (broken >= 3 && broken > chars.length * 0.1) return true;
  return (
    page.imageCoverage >= 0.05 &&
    (chars.length === 0 || (chars.length < 80 && page.imageCoverage >= 0.15))
  );
}

/** Split only selected pages, keeping native text and page order elsewhere. */
async function readPdf(
  bytes: Uint8Array,
  ocr: OCR,
  add: (text: string, locator: string) => void,
) {
  const pdf = await getDocumentProxy(Uint8Array.from(bytes));
  try {
    const { text } = await extractText(pdf, { mergePages: false });
    const { pages } = await inspectPages(pdf);
    const selected = text.map((t, i) => needsOCR(t, pages[i]));
    const original = selected.some(Boolean)
      ? await PDFDocument.load(bytes)
      : undefined;
    for (const [i, native] of text.entries()) {
      let content = native;
      if (original && selected[i]) {
        const single = await PDFDocument.create();
        const [page] = await single.copyPages(original, [i]);
        single.addPage(page);
        try {
          const result = await ocr(await single.save());
          if (result) content = result;
        } catch {
          throw new ExtractionError(
            'OCR failed on page ' +
              (i + 1) +
              '. Check Gemini availability or quota and retry.',
          );
        }
      }
      add(content, 'Page ' + (i + 1));
    }
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/** Keep PDF pages and worksheet rows identifiable after splitting. */
export async function extract(bytes: Uint8Array, type: string, ocr?: OCR) {
  const chunks: Passage[] = [];
  function add(raw: string, locator: string) {
    const text = raw
      .replaceAll('\0', '')
      .replace(/[^\S\n]+/g, ' ')
      .trim();
    let start = 0;
    while (start < text.length) {
      if (chunks.length >= 1500)
        throw new ExtractionError(
          'Document too long. Split it into smaller files.',
        );
      let end = Math.min(start + 1800, text.length);
      if (end < text.length) {
        const boundary = Math.max(
          text.lastIndexOf('\n', end),
          text.lastIndexOf(' ', end),
        );
        if (boundary > start + 1100) end = boundary;
      }
      const content = text.slice(start, end).trim();
      if (content)
        chunks.push({
          locator: locator || 'Section ' + (chunks.length + 1),
          content,
        });
      if (end === text.length) break;
      start = end - 220;
    }
  }
  if (type === 'application/pdf' && ocr) {
    await readPdf(bytes, ocr, add);
  } else if (type === 'application/pdf') {
    const { text } = await extractText(bytes, { mergePages: false });
    text.forEach((page, i) => add(page, 'Page ' + (i + 1)));
  } else if (type.endsWith('wordprocessingml.document')) {
    add(
      (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value,
      '',
    );
  } else if (type.endsWith('spreadsheetml.sheet')) {
    const workbook = new Excel.Workbook();
    await workbook.xlsx.load(Uint8Array.from(bytes).buffer);
    workbook.eachSheet((sheet) => {
      let header = '',
        block = '',
        start = 0;
      sheet.eachRow((row, n) => {
        const cells: string[] = [];
        row.eachCell((cell, col) => {
          cells.push(col + '=' + cell.text);
        });
        const line = n + ': ' + cells.join(' | ') + '\n';
        if (!header) {
          header = line;
          start = n;
        }
        if (block && block.length + line.length > 1700) {
          add(block, sheet.name + ' · row ' + start);
          block = header;
          start = n;
        }
        block += line;
      });
      add(block, sheet.name + ' · row ' + start);
    });
  } else add(new TextDecoder('utf-8', { fatal: true }).decode(bytes), '');
  if (!chunks.length)
    throw new ExtractionError('No readable text found in this document.');
  return chunks;
}
