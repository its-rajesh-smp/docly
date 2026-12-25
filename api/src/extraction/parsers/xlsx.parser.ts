import type { ExtractedImage, ExtractedContent } from '../extraction.types.js';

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

    sheet.eachRow((row) => {
      const values = Array<string>(row.cellCount).fill('');

      row.eachCell((cell, column) => {
        values[column - 1] = cell.text;
      });

      rows.push(values);
    });

    for (const ref of sheet.getImages()) {
      const image = book.getImage(Number(ref.imageId));

      if (image.buffer) {
        images.push({
          bytes: Buffer.from(image.buffer),
          mimeType: 'image/' + image.extension,
        });
      }
    }

    return {
      metadata: { sheetName: sheet.name },
      text: '',
      tables: rows.length ? [{ rows }] : [],
      images,
    };
  });
}
