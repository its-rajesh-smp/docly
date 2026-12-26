import { Injectable } from '@nestjs/common';
import type { ExtractedPage } from '../ingestion/ingestion.types.js';
import { S3Service } from '../storage/s3.service.js';
import { renderReport, reportImage } from './utils/debug.util.js';

@Injectable()
export class DebugService {
  constructor(private readonly s3: S3Service) {}

  /**
   * Publish the report after its image references are available.
   * @param key Original PDF object key.
   * @param name Source display name at extraction time.
   * @param pages Extracted pages with image hashes and placement metadata.
   */
  async save(key: string, name: string, pages: ExtractedPage[]) {
    for (const page of pages) {
      for (const image of page.images) {
        if (image.status !== 'candidate' || !image.hash) continue;

        const bytes = Buffer.from(image.pngBase64, 'base64');

        await this.s3.write(
          `${key}/images/${image.hash}.png`,
          bytes,
          'image/png',
        );
      }
    }

    const markdown = renderReport(name, pages);

    await this.s3.write(
      `${key}/file_debug.md`,
      Buffer.from(markdown),
      'text/markdown; charset=utf-8',
    );
  }

  /**
   * Embed each private S3 image once so the download works without expiring URLs.
   * @param key Owned PDF object key.
   * @returns Self-contained UTF-8 Markdown.
   */
  async download(key: string) {
    const bytes = await this.s3.read(`${key}/file_debug.md`);
    const markdown = new TextDecoder().decode(bytes);

    // Resolve only generated image definitions within this PDF's prefix.
    const references = /^\[img-([a-f0-9]{64})\]: images\/\1\.png$/gm;
    const parts: string[] = [];
    let offset = 0;

    for (const match of markdown.matchAll(references)) {
      const hash = match[1];
      const image = await this.s3.read(`${key}/images/${hash}.png`);

      parts.push(markdown.slice(offset, match.index));
      parts.push(`[img-${hash}]: data:image/png;base64,${reportImage(image)}`);
      offset = match.index + match[0].length;
    }

    parts.push(markdown.slice(offset));

    return Buffer.from(parts.join(''));
  }
}
