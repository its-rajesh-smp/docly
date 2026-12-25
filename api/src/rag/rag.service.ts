import { Injectable } from '@nestjs/common';
import { DebugService } from '../debug/debug.service.js';
import {
  type ExtractedImage,
  ExtractionService,
} from '../extraction/extraction.service.js';
import type { FileVersion } from '../generated/prisma/client.js';
import { S3Service } from '../storage/s3.service.js';

type SourceVersion = Pick<FileVersion, 's3Key' | 'size' | 'contentType'>;

@Injectable()
export class RagService {
  constructor(
    private readonly extraction: ExtractionService,
    private readonly s3: S3Service,
    private readonly debug: DebugService,
  ) {}

  /**
   * Extracts a verified upload and stores images and a debug report in S3.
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
   * Uploads embedded images and rendered drawings sequentially to limit concurrent S3 requests.
   * @param versionKey S3 key of the original upload.
   * @param contentIndex Position of the extracted content in the source.
   * @param images Images in extraction order.
   * @returns Ordered image references with their MIME types and bounds.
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

      references.push({
        s3Key,
        mimeType: image.mimeType,
        source: image.source,
        bounds: image.bounds,
      });
    }

    return references;
  }
}
