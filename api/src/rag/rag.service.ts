import { Injectable } from '@nestjs/common';
import type { Calculation } from './calculation.schema.js';
import { LlmService } from '../llm/llm.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { ExtractionService } from './extraction.service.js';
import { RagRepository } from './rag.repository.js';
import { DOCUMENT_SUMMARY_PROMPT } from './rag.prompts.js';
import { calculate, summaryContent } from './utils/rag.util.js';
import type {
  FolderScope,
  IndexedChunk,
  Source,
  VersionScope,
} from './rag.types.js';

const PAGE_CHUNK_LIMIT = 12;

@Injectable()
export class RagService {
  constructor(
    private readonly extraction: ExtractionService,
    private readonly llm: LlmService,
    private readonly repository: RagRepository,
  ) {}

  /**
   * Checks each supplied operand against its active source before doing arithmetic.
   * @param scope Verified thread owner and folder.
   * @param request Operation and two cited values from document searches.
   */
  async calculate(scope: FolderScope, request: Calculation) {
    const sources = [];

    for (const { fileId, chunkIndex, value } of [request.left, request.right]) {
      const passage = await this.repository.findPassage(
        scope,
        fileId,
        chunkIndex,
      );

      if (!passage) return null;

      // Check whole numbers and decimals so a value like 12 cannot match part of 120.
      const numbers =
        passage.content.match(
          /(?:[-+−]?[$£€₹]?)(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/g,
        ) ?? [];

      const found = numbers.some(
        (number) => number.replace(/[,$£€₹+]/g, '').replace('−', '-') === value,
      );

      if (!found) return null;

      const { pageNumber, sheet } = passage.metadata as Source;

      sources.push({
        fileId,
        chunkIndex,
        pageNumber,
        sheet,
        value,
        name: passage.fileVersion.file.name,
        content: passage.content,
      });
    }

    const result = calculate(request);

    if (result === null) return null;

    return { operation: request.operation, result, sources };
  }

  /**
   * Finds passages and table rows relevant to a question.
   * @param scope Authenticated owner and folder from the thread.
   * @param query Question with any follow-up references resolved.
   * @param fileId Optional file to search within the folder.
   * @param tablesOnly Restrict results to table chunks.
   * @throws ServiceUnavailableException if query embedding fails.
   */
  async search(
    scope: FolderScope,
    query: string,
    fileId?: string,
    tablesOnly = false,
  ) {
    const vector = await this.llm.embedQuery(query);

    const hits = await this.repository.search(
      scope,
      vector,
      fileId,
      tablesOnly,
    );

    return hits.map(({ fileId, name, chunkIndex, content, metadata }) => ({
      fileId,
      name,
      chunkIndex,
      content,
      pageNumber: metadata.pageNumber,
      sheet: metadata.sheet,
      table: metadata.table,
      firstRow: metadata.firstRow,
      lastRow: metadata.lastRow,
    }));
  }

  /**
   * Reads page content and indicates whether the result was truncated.
   * @param scope Authenticated owner and folder from the thread.
   * @param fileId File selected by the agent.
   * @param pageNumber One-based PDF page number.
   */
  async readPage(scope: FolderScope, fileId: string, pageNumber: number) {
    // One extra chunk tells the agent when it has only a partial page.
    const chunks = await this.repository.readPage(
      scope,
      fileId,
      pageNumber,
      PAGE_CHUNK_LIMIT + 1,
    );

    if (!chunks.length) return null;

    return {
      fileId,
      name: chunks[0].fileVersion.file.name,
      pageNumber,
      truncated: chunks.length > PAGE_CHUNK_LIMIT,
      chunks: chunks
        .slice(0, PAGE_CHUNK_LIMIT)
        .map(({ chunkIndex, content }) => ({ chunkIndex, content })),
    };
  }

  /**
   * Extracts the document once and prepares its index and summary before the transaction.
   * @param bytes Verified S3 object bytes.
   * @param contentType MIME type recorded for the upload.
   * @returns Ordered chunks with their vectors and a summary of this version.
   * @throws UnprocessableEntityException if the document cannot be parsed.
   * @throws ServiceUnavailableException if embedding or summarization fails.
   */
  async prepare(bytes: Buffer, contentType: string) {
    const extracted = await this.extraction.extract(bytes, contentType);

    // Both requests use the extracted chunks, so neither needs to wait for the other.
    const [{ model, vectors }, summary] = await Promise.all([
      this.llm.embedDocuments(
        extracted.map((chunk) => chunk.image ?? chunk.content),
      ),
      this.llm.summarizeDocument(
        DOCUMENT_SUMMARY_PROMPT,
        summaryContent(extracted),
      ),
    ]);

    const chunks: IndexedChunk[] = extracted.map(
      ({ kind, content, metadata, rows }, index) => ({
        kind,
        content,
        metadata: { ...metadata, model },
        rows,
        embedding: vectors[index],
      }),
    );

    return { chunks, summary };
  }

  /**
   * Saves the index in the same transaction as file version activation.
   * @param scope Owner, folder and version of the confirmed upload.
   * @param chunks Ordered chunks with validated vectors.
   * @param tx File completion transaction.
   */
  store(
    scope: VersionScope,
    chunks: IndexedChunk[],
    tx: Prisma.TransactionClient,
  ) {
    return this.repository.store(scope, chunks, tx);
  }
}
