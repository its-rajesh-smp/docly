import { normalizeWorkbook } from '../utils/normalize-workbook.js';
import type {
  ExtractedBlock,
  ExtractedImage,
  ParsedContent,
  TableCell,
} from '../extraction.types.js';
import { normalizeTable } from '../utils/normalize-table.js';

/**
 * Preserves worksheet names, blank column positions and embedded images.
 * @param bytes Original XLSX bytes.
 */
export async function parseXlsx(bytes: Buffer): Promise<ParsedContent[]> {
  const { default: Excel } = await import('exceljs');
  const book = new Excel.Workbook();

  const workbook = await normalizeWorkbook(bytes);

  await book.xlsx.load(new Uint8Array(workbook).buffer);

  return book.worksheets.map((sheet) => {
    const rows: (string | TableCell)[][] = [];
    const merged = new Map<string, TableCell>();
    let firstRow = 0;
    const images: ExtractedImage[] = [];
    const positioned: { row: number; col: number; block: ExtractedBlock }[] =
      [];

    sheet.eachRow((row) => {
      if (!rows.length) {
        firstRow = row.number;

        positioned.push({
          row: row.number - 1,
          col: 0,
          block: { type: 'table', tableIndex: 0 },
        });
      }

      const values = Array<string | TableCell>(row.cellCount).fill('');

      row.eachCell((cell, column) => {
        if (!cell.isMerged) {
          values[column - 1] = cell.text;
          return;
        }

        // ExcelJS repeats the master value in every covered position.
        const master = cell.master;
        const origin = merged.get(master.address) ?? { text: master.text };

        origin.rowspan = row.number - Number(master.row) + 1;
        origin.colspan = Math.max(
          origin.colspan ?? 1,
          column - Number(master.col) + 1,
        );
        merged.set(master.address, origin);

        if (cell === master) {
          values[column - 1] = origin;
        }
      });

      rows.push(values);
    });

    for (const ref of sheet.getImages()) {
      const image = book.getImage(Number(ref.imageId));

      if (image?.buffer) {
        positioned.push({
          row: ref.range.tl.row,
          col: ref.range.tl.col,
          block: { type: 'image', imageIndex: images.length },
        });

        images.push({
          bytes: Buffer.from(image.buffer),
          mimeType: 'image/' + image.extension,
        });
      }
    }

    // Keep the worksheet as one table anchored at its first populated row.
    positioned.sort((a, b) => a.row - b.row || a.col - b.col);

    // Prefer Excel's declared columns when the named table starts at the data origin.
    const tables = sheet.getTables().flat();
    const table = tables.length === 1 ? tables[0] : undefined;
    const model =
      table && 'model' in table
        ? (table.model as { tableRef?: string })
        : undefined;
    const start = model?.tableRef?.split(':')[0];
    const headerRows = table?.headerRow && start === `A${firstRow}` ? 1 : 0;

    return {
      metadata: { sheetName: sheet.name },
      blocks: positioned.map(({ block }) => block),
      tables: rows.length ? [normalizeTable(rows, { headerRows })] : [],
      images,
    };
  });
}
