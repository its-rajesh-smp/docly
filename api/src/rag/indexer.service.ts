import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { S3Service } from '../files/s3.service.js';
import { GeminiService } from './gemini.service.js';
import { extract, ExtractionError } from './extract.js';

/** Single-process worker. Unfinished jobs remain queued across restarts. */
@Injectable()
export class IndexerService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(IndexerService.name);
  private timer?: NodeJS.Timeout;
  private busy = false;
  constructor(
    private db: PrismaService,
    private s3: S3Service,
    private gemini: GeminiService,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.work(), 2000);
  }
  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  private async work() {
    if (this.busy) return;
    this.busy = true;
    try {
      const file = await this.db.file.findFirst({
        where: { indexStatus: 'INDEXING', uploadedAt: { not: null } },
        include: { folder: { select: { userId: true } } },
        orderBy: { updatedAt: 'asc' },
      });
      if (!file) return;
      const {
        id,
        folderId,
        folder: { userId },
      } = file;
      let reason = 'Could not read the file from storage.';
      try {
        const bytes = await this.s3.read(this.s3.key(userId, folderId, id));
        reason = 'Could not extract text. Check the file format.';
        const chunks = await extract(bytes, file.contentType, async (page) => {
          if (!(await this.db.file.count({ where: { id } })))
            throw new Error('File removed');
          return this.gemini.transcribe(page);
        });
        reason =
          'Embedding failed. Check Gemini availability or quota and retry.';
        const rows: Prisma.Sql[] = [];
        for (let start = 0; start < chunks.length; start += 32) {
          if (start && !(await this.db.file.count({ where: { id } }))) return;
          const batch = chunks.slice(start, start + 32);
          const vectors = await this.gemini.vectors(
            batch.map((c) => c.content),
          );
          batch.forEach(({ locator, content }, i) =>
            rows.push(
              Prisma.sql`(${id}::uuid,${start + i},${locator},${content},${JSON.stringify(vectors[i])}::vector)`,
            ),
          );
        }
        reason = 'Could not store the document index.';
        await this.db.$transaction(
          async (tx) => {
            const changed = await tx.file.updateMany({
              where: { id, indexStatus: 'INDEXING' },
              data: { indexStatus: 'READY', indexError: null },
            });
            if (!changed.count) return;
            await tx.chunk.deleteMany({ where: { fileId: id } });
            for (let i = 0; i < rows.length; i += 100) {
              await tx.$executeRaw`INSERT INTO chunks ("fileId",position,locator,content,embedding) VALUES ${Prisma.join(rows.slice(i, i + 100))}`;
            }
          },
          { timeout: 30000 },
        );
      } catch (error) {
        const indexError =
          error instanceof ExtractionError ? error.message : reason;
        this.logger.warn(indexError);
        await this.db.file.updateMany({
          where: { id, indexStatus: 'INDEXING' },
          data: { indexStatus: 'FAILED', indexError },
        });
      }
    } catch {
      this.logger.error('Could not process the document queue');
    } finally {
      this.busy = false;
    }
  }
}
