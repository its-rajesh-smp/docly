import { S3Service } from '../storage/s3.service.js';
import { Injectable, Logger } from '@nestjs/common';
import { LlmService } from '../llm/llm.service.js';
import { RetrievalRepository } from './retrieval.repository.js';
import type {
  FolderScope,
  PageInput,
  SearchInput,
  TableInput,
} from './retrieval.types.js';
import { excerpt } from './utils/retrieval.util.js';

@Injectable()
export class RetrievalService {
  private readonly logger = new Logger(RetrievalService.name);

  constructor(
    private readonly repository: RetrievalRepository,
    private readonly llm: LlmService,
    private readonly storage: S3Service,
  ) {}

  /**
   * Combine semantic matches with keywords from passages and table cells.
   * @param scope Verified owner and folder.
   * @param input Search text and optional restrictions.
   * @param signal Request cancellation from the streaming agent.
   * @throws If the caller cancels or the database cannot be queried.
   */
  async search(scope: FolderScope, input: SearchInput, signal?: AbortSignal) {
    let vector: number[] | undefined;

    try {
      vector = await this.llm.embedQuery(input.query, signal);
    } catch {
      signal?.throwIfAborted();

      this.logger.warn('Query embedding unavailable. Using keyword search.');
    }

    signal?.throwIfAborted();

    const hits = await this.repository.search(scope, input, vector);

    return { results: hits.map((hit) => excerpt(hit)), keywordOnly: !vector };
  }

  /**
   * Bypass semantic ranking when the user specifies a page.
   * @param scope Verified owner and folder.
   * @param input File and page with an optional continuation offset.
   */
  async readPage(scope: FolderScope, input: PageInput) {
    const hits = await this.repository.readPage(scope, input);
    const results = hits
      .slice(0, 8)
      .map((hit) => excerpt(hit, input.pageNumber));

    return {
      results,
      nextOffset:
        hits.length > results.length
          ? (input.offset ?? 0) + results.length
          : null,
    };
  }

  /**
   * Return a contiguous row range so the model can follow up on a search hit.
   * @param scope Verified owner and folder.
   * @param input Table reference from search or page lookup.
   */
  async readTable(scope: FolderScope, input: TableInput) {
    const hits = await this.repository.readTable(scope, input);
    const last = hits[0]?.rows.at(-1)?.rowNumber;
    const total = hits[0]?.metadata.rowCount ?? 0;

    return {
      results: hits.map((hit) => excerpt(hit)),
      nextRow: last && last < total ? last + 1 : null,
    };
  }

  /**
   * Give each subquestion its own result budget so one file cannot crowd
   * out evidence from another. Share identical searches within the call.
   * @param scope Verified owner and folder.
   * @param queries Independent requests, optionally scoped to different files.
   * @param signal Cancellation shared by all provider requests.
   */
  async gather(
    scope: FolderScope,
    queries: SearchInput[],
    signal?: AbortSignal,
  ) {
    const unique = new Map(
      queries.map((input) => [JSON.stringify(input), input]),
    );

    return Promise.all(
      [...unique.values()].map(async (input) => {
        const { results, keywordOnly } = await this.search(
          scope,
          input,
          signal,
        );

        return {
          query: input.query,
          results: results.slice(0, 4),
          keywordOnly,
        };
      }),
    );
  }

  /**
   * Re-read the original figure for questions the ingestion caption omitted.
   * Only keys generated under the verified version can be downloaded.
   * @param scope Verified chat owner and folder.
   * @param input Search result and the visual detail to check.
   * @param signal Client cancellation shared with the visual model.
   */
  async inspectImage(
    scope: FolderScope,
    input: { fileId: string; chunkIndex: number; question: string },
    signal?: AbortSignal,
  ) {
    const image = await this.repository.image(scope, input);

    if (!image) return null;

    const metadata = image.metadata as {
      imageKey?: string;
      pageNumber?: number;
      sheetName?: string;
    };
    const prefix =
      this.storage.key(scope.userId, scope.folderId, image.fileVersionId) +
      '/images/';
    const key = metadata.imageKey;

    if (
      !key?.startsWith(prefix) ||
      !/^\d+\/\d+$/.test(key.slice(prefix.length))
    )
      return null;

    const object = await this.storage.readImage(key);

    if (!object) return null;

    signal?.throwIfAborted();

    const content = await this.llm.inspectImage(
      object.bytes,
      object.contentType,
      input.question,
      signal,
    );

    return {
      fileId: input.fileId,
      fileName: image.fileVersion.file.name,
      pageNumber: metadata.pageNumber,
      sheetName: metadata.sheetName,
      content,
    };
  }
}
