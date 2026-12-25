import { Injectable, Logger } from '@nestjs/common';
import type { ExtractedContent } from '../extraction/extraction.types.js';
import { S3Service } from '../storage/s3.service.js';
import { renderExtraction, type DebugRecord } from './utils/debug.util.js';

@Injectable()
export class DebugService {
  private readonly logger = new Logger(DebugService.name);

  constructor(private readonly s3: S3Service) {}

  /**
   * Saves the Markdown report without blocking upload completion on failure.
   * @param versionKey S3 key of the original upload.
   * @param contents Original extraction with embedded image bytes.
   * @param records Table summaries and image references in extraction order.
   * @param summary Document overview generated from the enriched content, if available.
   */
  async saveExtraction(
    versionKey: string,
    contents: ExtractedContent[],
    records: DebugRecord[],
    summary: string | null,
  ) {
    try {
      const markdown = renderExtraction(contents, records, summary);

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
