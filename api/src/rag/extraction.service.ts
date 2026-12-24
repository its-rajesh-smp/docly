import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { parse } from 'csv-parse/sync';
import type { Chunk } from './rag.types.js';
import {
  imageChunk,
  pdfChunks,
  tableChunks,
  textChunks,
} from './utils/rag.util.js';

@Injectable()
export class ExtractionService {
  /**
   * Extracts indexable content from one of the supported upload formats.
   * @param bytes Original file bytes.
   * @param contentType Verified upload MIME type.
   * @throws UnprocessableEntityException if parsing fails or no content is found.
   */
  async extract(bytes: Buffer, contentType: string): Promise<Chunk[]> {
    let chunks: Chunk[];

    try {
      if (contentType === 'text/plain') {
        chunks = textChunks(bytes.toString('utf8'));
      } else if (contentType === 'text/csv') {
        const rows = parse(bytes, {
          bom: true,
          skip_empty_lines: true,
          relax_column_count: true,
        }) as string[][];

        chunks = tableChunks(rows, { table: 1 });
      } else if (contentType === 'application/pdf') {
        chunks = await this.pdf(bytes);
      } else if (contentType.endsWith('wordprocessingml.document')) {
        chunks = await this.word(bytes);
      } else if (contentType.endsWith('spreadsheetml.sheet')) {
        chunks = await this.workbook(bytes);
      } else {
        throw new Error('Unsupported type');
      }
    } catch {
      throw new UnprocessableEntityException('Unable to parse document');
    }

    if (!chunks.length) {
      throw new UnprocessableEntityException(
        'Document has no indexable content',
      );
    }

    return chunks;
  }

  /**
   * Extracts page text and tables and renders pages containing images or drawings.
   * @param bytes Original PDF bytes.
   */
  private async pdf(bytes: Buffer) {
    const { getDocumentProxy, extractTextItems, renderPageAsImage } =
      await import('unpdf');
    const { OPS } = await import('unpdf/pdfjs');

    const doc = await getDocumentProxy({
      data: new Uint8Array(bytes),
      disableFontFace: true,
    });

    const chunks: Chunk[] = [];

    try {
      const { items } = await extractTextItems(doc);

      for (const [index, text] of items.entries()) {
        const pageNumber = index + 1;
        const pageChunks = pdfChunks(text, pageNumber);

        chunks.push(...pageChunks);

        const page = await doc.getPage(pageNumber);
        const ops = await page.getOperatorList();

        // Table borders are drawing paths too. Skip simple grid lines on parsed tables.
        const hasTable = pageChunks.some((chunk) => chunk.kind === 'TABLE');

        const hasGraphics = ops.fnArray.some((op, i) => {
          if (
            op === OPS.paintImageXObject ||
            op === OPS.paintInlineImageXObject
          ) {
            return true;
          }

          if (op !== OPS.constructPath) return false;
          if (!hasTable) return true;

          const bounds = ops.argsArray[i][2] as Float32Array | null;

          return (
            bounds && bounds[2] - bounds[0] > 50 && bounds[3] - bounds[1] > 50
          );
        });

        if (hasGraphics) {
          const image = await renderPageAsImage(doc, pageNumber, {
            canvasImport: () => import('@napi-rs/canvas'),
            width: 1280,
            format: 'jpeg',
            quality: 0.85,
          });

          chunks.push(imageChunk(image, 'image/jpeg', { pageNumber }));
        }

        page.cleanup();
      }

      return chunks;
    } finally {
      await doc.loadingTask.destroy();
    }
  }

  /**
   * Reads Word paragraphs, tables and embedded images in memory.
   * @param bytes Original DOCX bytes.
   */
  private async word(bytes: Buffer) {
    const { default: mammoth } = await import('mammoth');
    const { load } = await import('cheerio');

    const chunks: Chunk[] = [];

    const html = await mammoth.convertToHtml(
      { buffer: bytes },
      {
        convertImage: mammoth.images.imgElement(async (image) => {
          chunks.push(
            imageChunk(await image.read(), image.contentType, {
              image: chunks.length + 1,
            }),
          );

          return { src: '' };
        }),
      },
    );

    const $ = load(html.value);

    $('table').each((index, element) => {
      const rows = $(element)
        .find('tr')
        .toArray()
        .map((row) =>
          $(row)
            .children('td,th')
            .toArray()
            .map((cell) => $(cell).text()),
        );

      chunks.push(...tableChunks(rows, { table: index + 1 }));

      // Remove parsed tables so their paragraphs are not indexed again as prose.
      $(element).remove();
    });

    const text = $('p,h1,h2,h3,h4,h5,h6,li')
      .toArray()
      .map((el) => $(el).text())
      .join('\n');

    return chunks.concat(textChunks(text));
  }

  /**
   * Keeps worksheets separate and preserves sparse column positions.
   * @param bytes Original XLSX bytes.
   */
  private async workbook(bytes: Buffer) {
    const { default: Excel } = await import('exceljs');

    const book = new Excel.Workbook();

    await book.xlsx.load(new Uint8Array(bytes).buffer);

    const chunks: Chunk[] = [];

    for (const sheet of book.worksheets) {
      const rows: string[][] = [];

      sheet.eachRow((row) => {
        const values: string[] = [];

        // ExcelJS skips empty cells. Use the column index to keep values under the right headers.
        row.eachCell((cell, index) => {
          values[index - 1] = cell.text;
        });

        rows.push(values);
      });

      chunks.push(...tableChunks(rows, { sheet: sheet.name }));

      for (const ref of sheet.getImages()) {
        const image = book.getImage(Number(ref.imageId));

        if (image.buffer) {
          chunks.push(
            imageChunk(Buffer.from(image.buffer), 'image/' + image.extension, {
              sheet: sheet.name,
              image: Number(ref.imageId) + 1,
            }),
          );
        }
      }
    }

    return chunks;
  }
}
