import { renderTables } from './document-tables.js';
import { runAgent, type ChatOptions } from './chat-agent.js';
import { decisionRerank } from './rerank.js';
import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { S3Service } from '../files/s3.service.js';
import { embed } from './embeddings.js';
import { groundedAnswer } from './grounded-answer.js';
import { summaryCitations } from './document-summary.js';

interface Hit {
  distance?: number;
  fileId: string;
  name: string;
  position: number;
  kind: 'text' | 'table' | 'image';
  content: string;
  metadata: {
    imageKey?: string;
    markdown?: string;
    pageNumber?: number;
    firstPage?: number;
  };
}

@Injectable()
export class RetrieverService {
  constructor(
    private readonly db: PrismaService,
    private readonly s3: S3Service,
  ) {}

  async checkFolder(userId: string, folderId: string) {
    const folder = await this.db.folder.findUnique({
      where: { id: folderId, userId },
      select: { id: true, fileRevision: true },
    });
    if (!folder) throw new NotFoundException('Folder not found');
    return folder;
  }
  async ask(
    userId: string,
    folderId: string,
    question: string,
    options: ChatOptions = {},
  ) {
    await this.checkFolder(userId, folderId);
    // Retry terms may be shorter; evaluate all retrieved evidence against
    // the original request and the first context-resolved question.
    let requested = '';
    return runAgent(
      question,
      (query) => {
        requested ||= question + '\nResolved question: ' + query;
        return this.searchFolder(userId, folderId, query, requested);
      },
      options,
      {
        list: async () => {
          const rows = await this.db.file.findMany({
            where: {
              folderId,
              folder: { userId },
              OR: [{ active: true }, { uploadedAt: null }],
            },
            distinct: ['documentId'],
            select: { id: true, name: true, size: true, uploadedAt: true },
            orderBy: [{ active: 'desc' }, { version: 'desc' }],
          });
          return rows.map(({ id, name, size, uploadedAt }) => ({
            id,
            name,
            size,
            ready: !!uploadedAt,
          }));
        },
        tables: async (name, show, filter) => {
          const file = await this.db.file.findFirst({
            where: {
              folderId,
              folder: { userId },
              name,
              active: true,
              uploadedAt: { not: null },
            },
            select: {
              id: true,
              name: true,
              embeddings: {
                where: { kind: 'table' },
                orderBy: { position: 'asc' },
                select: { position: true, metadata: true },
              },
            },
          });
          return file ? renderTables(file, show, filter) : null;
        },
        summarize: (name) => this.summarizeDocument(userId, folderId, name),
      },
    );
  }

  private async summarizeDocument(
    userId: string,
    folderId: string,
    name: string,
  ) {
    const file = await this.db.file.findFirst({
      where: {
        folderId,
        folder: { userId },
        name,
        active: true,
        uploadedAt: { not: null },
      },
      select: {
        id: true,
        name: true,
        summary: { select: { answer: true, citations: true } },
      },
    });
    if (!file?.summary) return null;
    return {
      answer: file.summary.answer,
      citations: summaryCitations
        .parse(file.summary.citations)
        .map((source) => ({ ...source, fileId: file.id, fileName: file.name })),
    };
  }

  private async searchFolder(
    userId: string,
    folderId: string,
    question: string,
    requested: string,
  ) {
    const [query] = await embed(
      [{ kind: 'text', content: question, metadata: {} }],
      'RETRIEVAL_QUERY',
    );
    const candidates = await this.db.$queryRaw<(Hit & { distance: number })[]>`
      SELECT e."fileId",f.name,e.position,e.kind,e.content,e.metadata,
             e.embedding <=> ${query.embedding}::vector AS distance
      FROM document_embeddings e
      JOIN files f ON f.id=e."fileId"
      JOIN folders d ON d.id=f."folderId"
      WHERE d.id=${folderId}::uuid AND d."userId"=${userId}::uuid AND f.active AND f."uploadedAt" IS NOT NULL
      ORDER BY distance,e."fileId",e.position
      LIMIT 20`;
    const hits = await decisionRerank(question, candidates);
    return this.answerFromHits(userId, folderId, requested, hits);
  }

  private async answerFromHits(
    userId: string,
    folderId: string,
    question: string,
    hits: Hit[],
  ) {
    if (!hits.length) return null;
    const parts: object[] = [{ text: JSON.stringify({ question }) }];
    const sources = [];
    let remaining = 16_000_000;
    for (const hit of hits) {
      const { fileId, name, position, kind, metadata } = hit;
      const id: number = sources.length + 1;
      let evidence: object;
      if (kind === 'image') {
        const key = metadata.imageKey;
        const prefix = this.s3.key(userId, folderId, fileId) + '/images/';
        if (
          !key?.startsWith(prefix) ||
          !/^\d+\.(png|jpeg|webp|heic|heif)$/.test(key.slice(prefix.length))
        )
          continue;
        const bytes = await this.s3.read(key);
        evidence = {
          inlineData: {
            mimeType: 'image/' + key.split('.').pop(),
            data: bytes.toString('base64'),
          },
        };
      } else {
        const text = kind === 'table' ? metadata.markdown : hit.content;
        if (!text) continue;
        evidence = { text };
      }
      const size = Buffer.byteLength(JSON.stringify(evidence));
      if (size > remaining) continue;
      remaining -= size;
      parts.push({ text: 'Source [' + id + '] (' + kind + ')' }, evidence);
      sources.push({
        id,
        fileId,
        fileName: name,
        position,
        kind,
        pageNumber: metadata.pageNumber ?? metadata.firstPage ?? null,
      });
    }
    if (!sources.length) return null;
    const answer = await groundedAnswer(parts, sources.length, question);
    if (!answer) return null;
    const cited = new Set(
      Array.from(answer.matchAll(/\[(\d+)\]/g), (m) => Number(m[1])),
    );
    const citations = sources.filter((source) => cited.has(source.id));
    if (!citations.length || citations.length !== cited.size)
      throw new ServiceUnavailableException(
        'Answer lacked valid source citations. Please retry.',
      );
    return { answer, citations };
  }
}
