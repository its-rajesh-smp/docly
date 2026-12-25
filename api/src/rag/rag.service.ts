import { Injectable, Logger } from '@nestjs/common';
import { DebugService } from '../debug/debug.service.js';
import {
  type ExtractedImage,
  type ExtractedTable,
  ExtractionService,
} from '../extraction/extraction.service.js';
import type { FileVersion } from '../generated/prisma/client.js';
import { LlmService } from '../llm/llm.service.js';
import { S3Service } from '../storage/s3.service.js';
import { tableSample } from './utils/rag.util.js';

type SourceVersion = Pick<FileVersion, 's3Key' | 'size' | 'contentType'>;

@Injectable()
export class RagService {
  private readonly logger = new Logger(RagService.name);

  constructor(
    private readonly extraction: ExtractionService,
    private readonly s3: S3Service,
    private readonly debug: DebugService,
    private readonly llm: LlmService,
  ) {}

  /**
   * Enriches extracted tables and images, then saves the debug report in S3.
   * @param version Source version whose S3 metadata has been confirmed.
   * @returns Full table rows with summaries and image references with descriptions.
   * @throws If extraction or an S3 operation fails.
   */
  async process(version: SourceVersion) {
    const bytes = await this.s3.read(version.s3Key, version.size);
    const contents = await this.extraction.extract(bytes, version.contentType);

    const records = [];

    for (const [index, { images, tables, ...content }] of contents.entries()) {
      const summarized = await this.summarizeTables(tables, index);
      const references = await this.uploadImages(version.s3Key, index, images);

      records.push({ ...content, tables: summarized, images: references });
    }

    await this.debug.saveExtraction(version.s3Key, contents, records);

    return records;
  }

  /**
   * Summarizes each merged table once. Continuation blocks refer to the original.
   * @param tables Normalized tables starting on this page or sheet.
   * @param contentIndex Source position for diagnostics without logging cell values.
   * @returns Tables in source order with a null summary when Gemini is unavailable.
   */
  private async summarizeTables(
    tables: ExtractedTable[],
    contentIndex: number,
  ) {
    const results = [];

    for (const [index, table] of tables.entries()) {
      let summary: string | null = null;

      if (table.columns.length) {
        try {
          summary = await this.llm.summarizeTable(tableSample(table));
        } catch {
          // A failed summary must not discard the extracted rows or block the upload.
          this.logger.warn(
            `Summary unavailable for content ${contentIndex}, table ${index}`,
          );
        }
      }

      results.push({ ...table, summary });
    }

    return results;
  }

  /**
   * Processes images sequentially so large documents cannot flood Gemini with requests.
   * @param versionKey S3 key of the original upload.
   * @param contentIndex Position of the extracted content in the source.
   * @param images Images in extraction order.
   * @returns Ordered references with a null description when captioning failed.
   * @throws If an S3 write fails.
   */
  private async uploadImages(
    versionKey: string,
    contentIndex: number,
    images: ExtractedImage[],
  ) {
    const references = [];

    for (const [imageIndex, image] of images.entries()) {
      // Retries of the same version reuse the same image keys.
      const s3Key = `${versionKey}/images/${contentIndex}/${imageIndex}`;

      await this.s3.write(s3Key, image.bytes, image.mimeType);

      let description: string | null = null;

      try {
        description = await this.llm.describeImage(image.bytes, image.mimeType);
      } catch {
        // The original is already stored. A missing caption should not reject the file.
        this.logger.warn(
          `Image description unavailable for content ${contentIndex}, image ${imageIndex}`,
        );
      }

      references.push({
        s3Key,
        description,
        mimeType: image.mimeType,
        source: image.source,
        bounds: image.bounds,
      });
    }

    return references;
  }
}
