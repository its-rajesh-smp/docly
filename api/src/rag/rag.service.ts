import type { DocumentPart } from './rag.types.js';
import { buildDocumentSummary } from './ingestion/document-summary.js';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { extractDocument } from './ingestion/extract-document.js';
import { embed } from './ingestion/embeddings.js';
import { describeImage, summarizeTable } from './ingestion/image-caption.js';
import {
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';

import { S3Service } from '../storage/s3.service.js';

@Injectable()
export class RagService {
  private readonly logger = new Logger(RagService.name);

  constructor(private readonly s3: S3Service) {}

  private artifactPath(key: string) {
    return join('rag', basename(key) + '.md');
  }

  async remove(key: string) {
    await this.s3.removeImages(key);
    // Clean up legacy manifests too.
    await this.s3.remove(key + '/rag.json');
    await rm(this.artifactPath(key), { force: true });
  }

  /** Build searchable parts and the Markdown artifact from the same extraction. */
  async process(key: string, contentType: string) {
    const bytes = await this.s3.read(key);
    let result;
    try {
      result = await extractDocument(bytes, contentType);
    } catch (error) {
      this.logger.error({
        key,
        message: 'Document extraction failed',
        cause: error instanceof Error ? error.name : 'Unknown',
        location:
          error instanceof Error
            ? error.stack?.split('\n')[1]?.trim().split(' (')[0]
            : undefined,
      });
      throw new UnprocessableEntityException('Unable to parse document');
    }

    const chunks = result.chunks;
    const parts: DocumentPart[] = chunks
      .filter((c) => !c.table)
      .map((c) => ({
        kind: 'text',
        content: c.markdown,
        metadata: c.metadata,
      }));
    const tables = [];
    for (const { markdown, pageNumber } of result.tables) {
      const summary = await summarizeTable(markdown);
      tables.push({ markdown, pageNumber, summary });
      parts.push({
        kind: 'table',
        content: summary,
        metadata: { pageNumber, markdown },
      });
    }
    const images = [];
    // PDF extraction can return empty placeholders for undecodable images.
    const originals = result.images.filter(
      (image) => image.data.byteLength > 0,
    );
    for (const [index, { data, format, pageNumber }] of originals.entries()) {
      const type = format === 'jpg' ? 'jpeg' : format;
      const mimeType = 'image/' + type;
      const imageKey = key + '/images/' + index + '.' + type;
      const description = await describeImage(
        mimeType,
        Buffer.from(data).toString('base64'),
      );
      const original = originals[index];
      const drawing =
        'bounds' in original
          ? { source: 'vector', bounds: original.bounds }
          : {};
      images.push({
        ...drawing,
        imageKey,
        mimeType,
        pageNumber,
        description,
      });
      parts.push({
        kind: 'image',
        content: description,
        metadata: { imageKey, pageNumber, ...drawing },
      });
    }
    const [rows, summary] = await Promise.all([
      embed(parts),
      buildDocumentSummary(parts),
    ]);
    const artifact = this.artifactPath(key);
    const sections = ['# Document ' + basename(key)];
    let tableIndex = 0;
    for (const chunk of chunks) {
      const { pageNumber, chunkIndex } = chunk.metadata;
      const page = pageNumber ? ' ? Page ' + pageNumber : '';
      if (chunk.table) {
        const table = tables[tableIndex++];
        sections.push(
          '## Table ' + tableIndex + page,
          table.markdown,
          '**Summary** ' + table.summary,
        );
      } else {
        sections.push('## Chunk ' + (chunkIndex + 1) + page, chunk.markdown);
      }
    }
    for (const [index, image] of images.entries()) {
      const page = image.pageNumber ? ' ? Page ' + image.pageNumber : '';
      sections.push(
        '## Image ' + (index + 1) + page,
        image.description,
        'S3 key: ' + image.imageKey,
      );
    }
    await mkdir('rag', { recursive: true });
    await writeFile(artifact, sections.join('\n\n') + '\n', { mode: 0o600 });
    for (const [index, image] of images.entries()) {
      await this.s3.write(
        image.imageKey,
        Buffer.from(originals[index].data),
        image.mimeType,
      );
    }
    this.logger.log({
      artifact,
      chunks: chunks.length,
      tables: tables.length,
      images: images.length,
      vectors: rows.length,
    });
    return { rows, summary };
  }
}
