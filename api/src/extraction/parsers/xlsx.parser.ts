import type {
  ExtractedBlock,
  ExtractedImage,
  ParsedContent,
} from '../extraction.types.js';
import { normalizeTable } from '../utils/normalize-table.js';
import { normalizeWorkbook } from '../utils/normalize-workbook.js';

/**
 * Keeps each worksheet separate so columns and images retain their sheet
 * identity. Cell text preserves identifiers such as 001.
 * @param bytes Original workbook archive.
 * @returns Sheets in workbook order, with one table per populated sheet.
 * @throws If ExcelJS cannot read the workbook.
 */
export async function parseXlsx(bytes: Buffer): Promise<ParsedContent[]> {
  const { default: Excel } = await import('exceljs');
  const book = new Excel.Workbook();
  const workbook = await normalizeWorkbook(bytes);

  await book.xlsx.load(new Uint8Array(workbook).buffer);

  return book.worksheets.map((sheet, index) => {
    const rows: string[][] = [];
    const images: ExtractedImage[] = [];
    const blocks: ExtractedBlock[] = [];

    sheet.eachRow((row) => {
      // ExcelJS skips blank cells. Assign by source position to avoid shifting values.
      const values = Array<string>(row.cellCount).fill('');

      row.eachCell((cell, column) => {
        values[column - 1] = cell.text;
      });

      rows.push(values);
    });

    if (rows.length) {
      blocks.push({ type: 'table', tableIndex: 0 });
    }

    for (const ref of sheet.getImages()) {
      const image = book.getImage(Number(ref.imageId));

      if (!image?.buffer) {
        continue;
      }

      blocks.push({ type: 'image', imageIndex: images.length });
      images.push({
        bytes: Buffer.from(image.buffer),
        source: 'embedded',
        mimeType: 'image/' + image.extension,
      });
    }

    return {
      metadata: { sheetName: sheet.name, pageNumber: index + 1 },
      blocks,
      tables: rows.length ? [normalizeTable(rows)] : [],
      images,
    };
  });
}
