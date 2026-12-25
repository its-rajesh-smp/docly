import { LlamaCloud, toFile } from '@llamaindex/llama-cloud';
import {
  Injectable,
  ServiceUnavailableException,
  UnprocessableEntityException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import type { ExtractedContent } from './extraction.types.js';
import { mapExtraction } from './utils/extraction.util.js';

export type {
  ExtractedImage,
  ExtractedBlock,
  ExtractedContent,
  ExtractedTable,
} from './extraction.types.js';

const filenames = new Map([
  ['application/pdf', 'document.pdf'],
  ['text/plain', 'document.txt'],
  ['text/csv', 'document.csv'],
  [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'document.docx',
  ],
  [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'document.xlsx',
  ],
]);

@Injectable()
export class ExtractionService {
  private readonly cloud?: LlamaCloud;

  constructor(config: ConfigService<Env, true>) {
    const apiKey = config.get('LLAMA_CLOUD_API_KEY', { infer: true });

    if (apiKey) {
      this.cloud = new LlamaCloud({ apiKey });
    }
  }

  /**
   * Parses a verified upload with LlamaParse and splits its Markdown with LlamaIndex.
   * @param bytes Original file from S3.
   * @param fileType Verified MIME type used to select the upload extension.
   * @returns Ordered content with table rows, page references and image bytes.
   * @throws UnsupportedMediaTypeException for unsupported formats.
   * @throws UnprocessableEntityException for empty documents.
   * @throws ServiceUnavailableException if the job or image download fails.
   */
  async extract(bytes: Buffer, fileType: string): Promise<ExtractedContent[]> {
    const filename = filenames.get(fileType);

    if (!filename) {
      throw new UnsupportedMediaTypeException('Unsupported document type');
    }

    if (
      !bytes.length ||
      (fileType.startsWith('text/') && !bytes.toString().trim())
    ) {
      throw new UnprocessableEntityException('Document is empty');
    }

    if (!this.cloud) {
      throw new ServiceUnavailableException('LlamaParse is not configured');
    }

    const signal = AbortSignal.timeout(270_000);
    let contents: ExtractedContent[];

    try {
      const file = await toFile(bytes, filename, { type: fileType });
      const result = await this.cloud.parsing.parse(
        {
          upload_file: file,
          tier: 'agentic',
          version: 'latest',
          expand: ['markdown', 'items', 'images_content_metadata'],
          processing_options: { specialized_chart_parsing: 'agentic' },
          output_options: {
            markdown: {
              tables: { merge_continued_tables: true },
              inline_images: false,
            },
            images_to_save: ['embedded', 'layout'],
          },
        },
        { timeout: 240, signal },
      );

      contents = await mapExtraction(result, signal);
    } catch (error) {
      throw new ServiceUnavailableException(
        'Document extraction failed. Retry verification.',
        { cause: error },
      );
    }

    const hasContent = contents.some(
      (page) =>
        page.images.length ||
        page.tables.length ||
        page.blocks.some(
          (block) => block.type === 'markdown' && block.text.trim(),
        ),
    );

    if (!hasContent) {
      throw new UnprocessableEntityException(
        'Document has no extractable content',
      );
    }

    return contents;
  }
}
