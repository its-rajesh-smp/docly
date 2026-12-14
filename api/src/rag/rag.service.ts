import { extractDocument } from './extract-document.js';
import { embed, type DocumentPart } from './embeddings.js';
import { describeImage, summarizeTable } from './image-caption.js';
import {
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';

import { S3Service } from '../files/s3.service.js';

@Injectable()
export class RagService {
  private readonly logger = new Logger(RagService.name);

  constructor(private readonly s3: S3Service) {}

  private artifactKey(key: string) {
    return key + '/rag.json';
  }

  async remove(key: string) {
    await this.s3.removeImages(key);
    return this.s3.remove(this.artifactKey(key));
  }

  async process(key: string, contentType: string) {
    const bytes = await this.s3.read(key);
    const result = await extractDocument(bytes, contentType).catch(
      (error: unknown) => {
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
      },
    );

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
        markdown:
          '![Image ' + (index + 1) + '](images/' + index + '.' + type + ')',
      });
      parts.push({
        kind: 'image',
        content: description,
        metadata: { imageKey, pageNumber, ...drawing },
      });
    }
    const rows = await embed(parts);
    const artifact = this.artifactKey(key);
    // Write the manifest first so deletion can clean up a partially uploaded set.
    await this.s3.writeJson(artifact, { chunks, tables, images });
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
    return rows;
  }
}
