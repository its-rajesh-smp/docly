import { Injectable, Logger } from '@nestjs/common';
import { DebugService } from '../debug/debug.service.js';
import {
  type ExtractedImage,
  ExtractionService,
} from '../extraction/extraction.service.js';
import type { FileVersion } from '../generated/prisma/client.js';
import { LlmService } from '../llm/llm.service.js';
import { S3Service } from '../storage/s3.service.js';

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
   * Extracts a verified upload, describes its images and saves the originals and report in S3.
   * @param version Source version whose S3 metadata has been confirmed.
   * @returns In-memory content with S3 keys in place of image bytes.
   * @throws If extraction or an S3 operation fails.
   */
  async process(version: SourceVersion) {
    const bytes = await this.s3.read(version.s3Key, version.size);
    const contents = await this.extraction.extract(bytes, version.contentType);

    const records = [];

    for (const [index, { images, ...content }] of contents.entries()) {
      const references = await this.uploadImages(version.s3Key, index, images);
      records.push({ ...content, images: references });
    }

    await this.debug.saveExtraction(version.s3Key, contents, records);

    return records;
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
