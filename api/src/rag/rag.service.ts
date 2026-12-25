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
import type {
  DocumentPart,
  EmbeddedPart,
  EnrichedContent,
} from './rag.types.js';
import {
  documentParts,
  documentSample,
  tableSample,
} from './utils/rag.util.js';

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
   * Prepares the overview and all vectors before the file activation transaction.
   * @param version Source version whose S3 metadata has been confirmed.
   * @returns Enriched records, the overview and vectors for this file version.
   * @throws If extraction, image storage or embedding generation fails.
   */
  async process(version: SourceVersion) {
    const bytes = await this.s3.read(version.s3Key, version.size);
    const contents = await this.extraction.extract(bytes, version.contentType);

    const records: EnrichedContent[] = [];

    for (const [index, { images, tables, ...content }] of contents.entries()) {
      const summarized = await this.summarizeTables(tables, index);
      const references = await this.uploadImages(version.s3Key, index, images);

      records.push({ ...content, tables: summarized, images: references });
    }

    const parts = documentParts(records);
    const [summary, embeddings] = await Promise.all([
      this.summarizeDocument(parts),
      this.generateEmbeddings(parts),
    ]);

    await this.debug.saveExtraction(version.s3Key, contents, records, summary);

    return { records, summary, embeddings };
  }

  /**
   * Assigns one index across all chunk types so each vector has a unique
   * position within its file version, even when several pages have tables.
   * @param parts Full document content in the order sent to Gemini.
   * @returns Validated vectors with their source content and model identifier.
   * @throws If Gemini fails or returns an invalid batch.
   */
  private async generateEmbeddings(
    parts: DocumentPart[],
  ): Promise<EmbeddedPart[]> {
    if (!parts.length) {
      return [];
    }

    const inputs = parts.map((part) => part.content);
    const { model, vectors } = await this.llm.embedDocuments(inputs);

    return parts.map((part, chunkIndex) => ({
      ...part,
      chunkIndex,
      metadata: { ...part.metadata, model },
      embedding: vectors[chunkIndex],
    }));
  }

  /**
   * Generates an overview without blocking upload completion if Gemini fails.
   * @param parts Searchable content before sampling.
   * @returns The overview, or null if there is no usable content or generation fails.
   */
  private async summarizeDocument(
    parts: DocumentPart[],
  ): Promise<string | null> {
    const sample = documentSample(parts);

    if (!sample) {
      return null;
    }

    try {
      return await this.llm.summarizeDocument(sample);
    } catch {
      this.logger.warn('Document summary unavailable');

      return null;
    }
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
