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
    const markdown = renderReport(name, pages);

    await this.publish(`${key}/file_debug.md`, markdown);
  }

  /**
   * Mark self-contained reports so later downloads require only a HEAD and signing.
   * @param reportKey Markdown object key.
   * @param markdown Portable report text.
   * @param ifMatch Original ETag when upgrading a legacy report.
   */
  private publish(reportKey: string, markdown: string, ifMatch?: string) {
    return this.s3.write(
      reportKey,
      Buffer.from(markdown),
      'text/markdown; charset=utf-8',
      { metadata: { 'report-version': '2' }, ifMatch },
    );
  }

  /**
   * Sign a report and upgrade older relative image links once if needed.
   * @param key Owned PDF object key.
   * @param name Download filename.
   */
  async download(key: string, name: string) {
    const reportKey = `${key}/file_debug.md`;
    const { metadata, etag } = await this.s3.artifactMetadata(reportKey);

    if (!metadata?.['report-version']) {
      const markdown = await this.embedLegacyImages(key, reportKey);

      await this.publish(reportKey, markdown, etag);
    }

    return this.s3.download(reportKey, name);
  }

  /**
   * Convert legacy reports using only images under this file's prefix.
   * @param key Owned PDF object key.
   * @param reportKey Legacy Markdown object key.
   */
  private async embedLegacyImages(key: string, reportKey: string) {
    const bytes = await this.s3.read(reportKey);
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

    return parts.join('');
  }
}
