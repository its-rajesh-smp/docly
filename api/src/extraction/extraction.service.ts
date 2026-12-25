import {
  Injectable,
  UnprocessableEntityException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { ExtractedContent } from './extraction.types.js';
import { parseCsv } from './parsers/csv.parser.js';
import { parseDocx } from './parsers/docx.parser.js';
import { parsePdf } from './parsers/pdf.parser.js';
import { parseTxt } from './parsers/txt.parser.js';
import { parseXlsx } from './parsers/xlsx.parser.js';
import { recoverTableHeaders } from './helpers/recover-table-headers.js';

export type {
  ExtractedBlock,
  ExtractedImage,
  ExtractedContent,
  ExtractedTable,
} from './extraction.types.js';

type Parser = (
  bytes: Buffer,
) => ExtractedContent[] | Promise<ExtractedContent[]>;

const parsers = new Map<string, Parser>([
  ['application/pdf', parsePdf],
  ['text/plain', parseTxt],
  ['text/csv', parseCsv],
  [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    parseDocx,
  ],
  [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    parseXlsx,
  ],
]);

@Injectable()
export class ExtractionService {
  /**
   * Extracts content in memory while preserving source locations.
   * @param bytes Original file contents.
   * @param fileType MIME type of the uploaded file.
   * @returns Content in source order with tables and embedded image bytes.
   * @throws UnsupportedMediaTypeException for unsupported formats.
   * @throws UnprocessableEntityException for unreadable or empty documents.
   */
  async extract(bytes: Buffer, fileType: string): Promise<ExtractedContent[]> {
    const parse = parsers.get(fileType);

    if (!parse) {
      throw new UnsupportedMediaTypeException('Unsupported document type');
    }

    let contents: ExtractedContent[];

    try {
      contents = await parse(bytes);

      for (const content of contents) {
        recoverTableHeaders(content);
      }
    } catch (error) {
      throw new UnprocessableEntityException('Unable to parse document', {
        cause: error,
      });
    }

    const hasContent = contents.some(
      (content) =>
        content.blocks.some((block) => 'text' in block && block.text.trim()) ||
        content.images.length ||
        content.tables.some((table) => table.rows.length || table.headerRows) ||
        content.vectorGraphics?.shapes.length ||
        content.vectorGraphics?.lines.length,
    );

    if (!hasContent) {
      throw new UnprocessableEntityException(
        'Document has no extractable content',
      );
    }

    return contents;
  }
}
