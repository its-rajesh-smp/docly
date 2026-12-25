import type {
  ExtractedBlock,
  ExtractedImage,
  ExtractedContent,
} from '../extraction.types.js';

/**
 * Preserves worksheet names, blank column positions and embedded images.
 * @param bytes Original XLSX bytes.
 */
export async function parseXlsx(bytes: Buffer): Promise<ExtractedContent[]> {
  const { default: Excel } = await import('exceljs');
  const book = new Excel.Workbook();

  await book.xlsx.load(new Uint8Array(bytes).buffer);

  return book.worksheets.map((sheet) => {
    const rows: string[][] = [];
    const images: ExtractedImage[] = [];
    const positioned: { row: number; col: number; block: ExtractedBlock }[] =
      [];

    sheet.eachRow((row) => {
      if (!rows.length) {
        positioned.push({
          row: row.number - 1,
          col: 0,
          block: { type: 'table', tableIndex: 0 },
        });
      }

      const values = Array<string>(row.cellCount).fill('');

      row.eachCell((cell, column) => {
        values[column - 1] = cell.text;
      });

      rows.push(values);
    });

    for (const ref of sheet.getImages()) {
      const image = book.getImage(Number(ref.imageId));

      if (image.buffer) {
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

    return {
      metadata: { sheetName: sheet.name },
      blocks: positioned.map(({ block }) => block),
      tables: rows.length ? [{ rows }] : [],
      images,
    };
  });
}
