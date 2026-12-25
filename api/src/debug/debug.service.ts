import { Injectable, Logger } from '@nestjs/common';
import type { ExtractedContent } from '../extraction/extraction.types.js';
import { S3Service } from '../storage/s3.service.js';
import { renderExtraction } from './utils/debug.util.js';

@Injectable()
export class DebugService {
  private readonly logger = new Logger(DebugService.name);

  constructor(private readonly s3: S3Service) {}

  /**
   * Saves the Markdown report without blocking upload completion on failure.
   * @param versionKey S3 key of the original upload.
   * @param contents Original extraction with embedded image bytes.
   * @param records Uploaded image references in extraction order.
   */
  async saveExtraction(
    versionKey: string,
    contents: ExtractedContent[],
    records: { images: { s3Key: string }[] }[],
  ) {
    try {
      const keys = records.map(({ images }) =>
        images.map(({ s3Key }) => s3Key),
      );

      const markdown = renderExtraction(contents, keys);

      await this.s3.write(
        `${versionKey}/extraction.md`,
        Buffer.from(markdown),
        'text/markdown; charset=utf-8',
      );
    } catch (error) {
      this.logger.warn(
        `Could not save extraction report for ${versionKey}`,
        error,
      );
    }
  }

  /**
   * Removes the Markdown report when its source version is deleted.
   * @param versionKey S3 key of the original upload.
   * @throws ServiceUnavailableException if S3 deletion fails.
   */
  removeExtraction(versionKey: string) {
    return this.s3.remove(`${versionKey}/extraction.md`);
  }
}
