import { CITATION_CHECK_PROMPT } from '../rag.prompts.js';
import type { Hit, ChatOptions } from '../rag.types.js';
import { calculateFromEvidence } from './calculator.js';
import { generate } from '../ingestion/image-caption.js';
import type { SearchScope } from './search-scope.js';
import { renderTables } from '../ingestion/document-tables.js';
import { runAgent } from '../agents/chat-agent.js';
import { decisionRerank } from './rerank.js';
import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { S3Service } from '../../storage/s3.service.js';
import { embed } from '../ingestion/embeddings.js';
import { groundedAnswer } from '../answer/grounded-answer.js';
import { summaryCitations } from '../ingestion/document-summary.js';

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
      (query, scope) => {
        requested ||= question + '\nResolved question: ' + query;
        return this.searchFolder(
          userId,
          folderId,
          query,
          requested,
          scope,
          options.emit,
        );
      },
      options,
      {
        verified: true,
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
    scope: SearchScope = { fileIds: [] },
    emit?: ChatOptions['emit'],
  ) {
    const pages = scope.pages ?? (scope.pageNumber ? [scope.pageNumber] : []);
    if (pages.length > 8) return null;
    const hits = await this.collectHits(
      userId,
      folderId,
      question,
      scope,
      pages,
      emit,
    );
    if (!hits.length) return null;
    emit?.('status', 'Checking evidence');
    let partial = false;
    const initial = await this.answerFromHits(
      userId,
      folderId,
      requested,
      hits,
      scope.calculate,
      emit,
      () => {
        partial = true;
      },
    );
    if (!partial || pages.length || scope.calculate) return initial;
    // A label, value and qualification may have landed in separate chunks.
    // Expand the best candidate pages once; keep verified partial evidence if
    // the second check cannot complete the answer.
    const expanded: Hit[] = [];
    const read = new Set<string>();
    for (const hit of hits) {
      const page = hit.metadata.pageNumber ?? hit.metadata.firstPage;
      const key = hit.fileId + ':' + page;
      if (!page || read.has(key) || hit.kind === 'image') continue;
      if (read.size >= 3) break;
      read.add(key);
      emit?.('status', 'Checking page ' + page);
      const rows = await this.pageHits(userId, folderId, [hit.fileId], page);
      expanded.push(...rows.filter((r) => r.kind !== 'image'));
    }
    if (!expanded.length) return initial;
    let incomplete = false;
    const second = await this.answerFromHits(
      userId,
      folderId,
      requested,
      expanded,
      false,
      emit,
      () => {
        incomplete = true;
      },
    );
    return second && !incomplete ? second : initial;
  }

  /** Read addressed pages in order or rank candidates per query, keeping the first occurrence of each hit. */
  private async collectHits(
    userId: string,
    folderId: string,
    question: string,
    scope: SearchScope,
    pages: number[],
    emit?: ChatOptions['emit'],
  ): Promise<Hit[]> {
    const hits: Hit[] = [];
    const seen = new Set<string>();
    const append = (rows: Hit[]) => {
      for (const hit of rows) {
        const key =
          hit.fileId + ':' + hit.position + ':' + hit.metadata.pageNumber;
        if (!seen.has(key)) {
          hits.push(hit);
          seen.add(key);
        }
      }
    };
    if (pages.length && scope.fileIds.length) {
      // Explicit pages are an address, not a semantic top-k search. Read
      // totals and headers together even when extraction split the table.
      for (const page of pages) {
        emit?.('status', 'Reading page ' + page);
        const rows = await this.pageHits(
          userId,
          folderId,
          scope.fileIds,
          page,
          scope.kind,
        );
        if (!rows.length) return [];
        append(rows);
      }
    } else {
      // Give each explicitly requested file its own candidate budget.
      const separateFiles =
        scope.fileIds.length > 1 && scope.fileIds.length <= 4;
      const queries = separateFiles
        ? scope.fileIds.map(() => question)
        : scope.queries?.length
          ? scope.queries
          : [question];
      for (const [i, query] of queries.entries()) {
        if (queries.length > 1)
          emit?.(
            'status',
            'Finding evidence ' + (i + 1) + '/' + queries.length,
          );
        for (const pageNumber of pages.length ? pages : [undefined]) {
          const found = await this.rankedHits(userId, folderId, query, {
            ...scope,
            fileIds: separateFiles ? [scope.fileIds[i]] : scope.fileIds,
            pageNumber,
          });
          append(found);
        }
      }
    }
    return hits;
  }

  private async pageHits(
    userId: string,
    folderId: string,
    fileIds: string[],
    page: number,
    kind?: Hit['kind'],
  ) {
    const rows = await this.db.$queryRaw<Hit[]>`
      SELECT e."fileId",f.name,e.position,e.kind,e.content,e.metadata
      FROM document_embeddings e JOIN files f ON f.id=e."fileId"
      JOIN folders d ON d.id=f."folderId"
      WHERE d.id=${folderId}::uuid AND d."userId"=${userId}::uuid
        AND f.active AND f."uploadedAt" IS NOT NULL
        AND f.id=ANY(string_to_array(${fileIds.join(',')},',')::uuid[])
        AND COALESCE(e.metadata->>'pageNumber',e.metadata->>'firstPage')=${String(page)}
      ORDER BY e."fileId",e.position LIMIT 201`;
    if (
      rows.length > 200 ||
      rows.some(
        (r) =>
          !fileIds.includes(r.fileId) ||
          (r.metadata.pageNumber ?? r.metadata.firstPage) !== page,
      )
    )
      return [];
    const hits: Hit[] = [];
    for (const id of fileIds) {
      const selected = rows.filter((r) => r.fileId === id);
      const text = selected.filter((r) => r.kind !== 'image');
      if (
        text.length &&
        kind !== 'image' &&
        (!kind || text.some((r) => r.kind === kind))
      ) {
        const content = text
          .map((h) => (h.kind === 'table' ? h.metadata.markdown : h.content))
          .filter(Boolean)
          .join('\n\n');
        const first = text.find((r) => r.kind === kind) ?? text[0];
        hits.push({
          ...first,
          content,
          metadata: { ...first.metadata, markdown: content },
        });
      }
      if (kind !== 'table')
        hits.push(...selected.filter((r) => r.kind === 'image'));
    }
    return hits;
  }

  private async rankedHits(
    userId: string,
    folderId: string,
    question: string,
    scope: SearchScope,
  ) {
    const [query] = await embed(
      [{ kind: 'text', content: question, metadata: {} }],
      'RETRIEVAL_QUERY',
    );
    const ids = scope.fileIds.join(',');
    const terms = [
      ...new Set(question.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []),
    ]
      .filter((t) => t.length <= 80)
      .slice(0, 48);
    const lexical = terms.join(' | ');
    const identifiers = (
      question.match(/[\p{L}\p{N}]+(?:[-_.][\p{L}\p{N}]+)+|\b\d+\b/gu) ?? []
    )
      .filter((t) => t.length <= 80)
      .slice(0, 24);
    const candidates = await this.db.$queryRaw<(Hit & { distance: number })[]>`
      WITH eligible AS (
        SELECT e."fileId", f.name,e.position,e.kind,e.content,e.metadata,
          COALESCE(e.metadata->>'pageNumber',e.metadata->>'firstPage') AS page,
          e.embedding <=> ${query.embedding}::vector AS distance
        FROM document_embeddings e
        JOIN files f ON f.id=e."fileId"
        JOIN folders d ON d.id=f."folderId"
        WHERE d.id=${folderId}::uuid AND d."userId"=${userId}::uuid
          AND f.active AND f."uploadedAt" IS NOT NULL
          AND (${ids}='' OR f.id=ANY(string_to_array(${ids},',')::uuid[]))
          AND (${scope.pageNumber ?? null}::int IS NULL OR
            COALESCE(e.metadata->>'pageNumber',e.metadata->>'firstPage')=${String(scope.pageNumber)})
      ), contextual AS (
        SELECT *, CASE WHEN page IS NOT NULL AND kind='table' THEN
          right(string_agg(content,E'\\n') FILTER(WHERE kind='text')
            OVER (PARTITION BY "fileId",page ORDER BY position ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING),1200)
          END AS heading
        FROM eligible
      ), pool AS MATERIALIZED (
        SELECT *, concat_ws(' ',name,heading,content,metadata->>'markdown') AS body
        FROM contextual WHERE ${scope.kind ?? null}::text IS NULL OR kind=${scope.kind ?? null}::text
      ), scores AS (
        SELECT *,ts_rank_cd(to_tsvector('simple',left(body,100000)),to_tsquery('simple',${lexical})) AS lexical,
          (SELECT count(*) FROM jsonb_array_elements_text(${JSON.stringify(identifiers)}::jsonb) AS t(term)
            WHERE lower(body) ~ ('(^|[^[:alnum:]_])' || replace(lower(term),'.','[.]') || '([^[:alnum:]_]|$)')) AS exact
        FROM pool
      ), ranks AS (
        SELECT *,row_number() OVER(ORDER BY distance,"fileId",position) AS semantic_rank,
          rank() OVER(ORDER BY lexical DESC) AS word_rank,
          rank() OVER(ORDER BY exact DESC) AS exact_rank
        FROM scores
      )
      SELECT "fileId",name,position,kind,content,metadata,distance,heading FROM ranks
      ORDER BY 1.0/(60+semantic_rank)
        + CASE WHEN lexical>0 THEN 1.0/(60+word_rank) ELSE 0 END
        + CASE WHEN exact>0 THEN 1.0/(60+exact_rank) ELSE 0 END DESC,
        distance,"fileId",position
      LIMIT 24`;
    const hits = await decisionRerank(question, candidates);
    if (
      hits.some(
        (h) =>
          (scope.fileIds.length > 0 && !scope.fileIds.includes(h.fileId)) ||
          (scope.pageNumber !== undefined &&
            scope.pageNumber !==
              (h.metadata.pageNumber ?? h.metadata.firstPage)) ||
          (scope.kind !== undefined && scope.kind !== h.kind),
      )
    )
      return [];
    return hits;
  }

  private async answerFromHits(
    userId: string,
    folderId: string,
    question: string,
    hits: Hit[],
    calculate = false,
    emit?: ChatOptions['emit'],
    onPartial?: () => void,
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
        const text =
          kind === 'table'
            ? [hit.heading, metadata.markdown].filter(Boolean).join('\n')
            : hit.content;
        if (!text) continue;
        evidence = { text };
      }
      const size = Buffer.byteLength(JSON.stringify(evidence));
      if (size > remaining) continue;
      remaining -= size;
      parts.push(
        {
          text:
            'Source [' +
            id +
            '] (' +
            kind +
            ') ' +
            JSON.stringify({
              file: name,
              page: metadata.pageNumber ?? metadata.firstPage,
            }),
        },
        evidence,
      );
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
    if (calculate) {
      emit?.('status', 'Verifying calculation inputs');
      return calculateFromEvidence(parts, sources, question);
    }
    const answer = await groundedAnswer(
      parts,
      sources.length,
      question,
      'question',
      onPartial,
    );
    if (!answer) return null;
    const cited = new Set(
      Array.from(answer.matchAll(/\[(\d+)\]/g), (m) => Number(m[1])),
    );
    const citations = sources.filter((source) => cited.has(source.id));
    if (!citations.length || citations.length !== cited.size)
      throw new ServiceUnavailableException(
        'Answer lacked valid source citations. Please retry.',
      );

    const evidence = citations.flatMap((c) =>
      parts.slice(2 * c.id - 1, 2 * c.id + 1),
    );
    const verdict = await generate(
      [{ text: JSON.stringify({ question, answer }) }, ...evidence],
      'Citation verification',
      CITATION_CHECK_PROMPT,
    );
    if (!/^yes[.]?$/i.test(verdict.trim())) return null;
    return { answer, citations };
  }
}
