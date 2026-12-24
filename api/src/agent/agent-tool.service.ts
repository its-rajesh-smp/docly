import { Injectable } from '@nestjs/common';
import { tool, type ToolSet } from 'ai';
import { z } from 'zod';
import { FileService } from '../file/file.service.js';
import { RagService } from '../rag/rag.service.js';
import type { FolderScope } from '../rag/rag.types.js';
import { CalculationSchema } from '../rag/calculation.schema.js';
import { TableService } from '../rag/table.service.js';
import { TableQuerySchema, TableRequestSchema } from '../rag/table.schema.js';

const fileInput = z.strictObject({ fileId: z.uuid() });

const searchInput = z.strictObject({
  query: z.string().trim().min(1).max(2000),
  fileId: z.uuid().optional(),
});

@Injectable()
export class AgentToolService {
  constructor(
    private readonly files: FileService,
    private readonly rag: RagService,
    private readonly tables: TableService,
  ) {}

  /**
   * Binds read-only document tools to the current request's verified folder.
   * @param scope Authenticated owner and folder from the thread.
   * @returns Tools and the file IDs that supplied evidence during this request.
   */
  create(scope: FolderScope): { tools: ToolSet; sourceFileIds: Set<string> } {
    // Keep sources local to this answer because concurrent requests share the service.
    const sourceFileIds = new Set<string>();

    const tools = {
      list_files: this.listFilesTool(scope),
      search_folder: this.searchTool(scope, sourceFileIds, false),
      read_page: this.readPageTool(scope, sourceFileIds),
      summarize_document: this.summaryTool(scope, sourceFileIds),
      list_tables: this.tableCatalogTool(scope, sourceFileIds, false),
      describe_tables: this.tableCatalogTool(scope, sourceFileIds, true),
      get_tables: this.getTablesTool(scope, sourceFileIds),
      query_table: this.queryTableTool(scope, sourceFileIds),
      search_table: this.searchTool(scope, sourceFileIds, true),
      calculate_from_documents: this.calculationTool(scope, sourceFileIds),
      gather_evidence: this.evidenceTool(scope, sourceFileIds),
    };

    return { tools, sourceFileIds };
  }

  /**
   * Lists active files so the agent can resolve names to file IDs.
   * @param scope Authenticated owner and folder from the thread.
   */
  private listFilesTool(scope: FolderScope): ToolSet[string] {
    return tool({
      description:
        'List active files in this folder. Use this to resolve a filename to a file ID.',
      inputSchema: z.strictObject({}),

      execute: async () => {
        const files = await this.files.list(scope.userId, scope.folderId);

        return files.map(({ id, name }) => ({ fileId: id, name }));
      },
    });
  }

  /**
   * Searches the requested content types for relevant passages.
   * @param scope Authenticated owner and folder from the thread.
   * @param sourceFileIds Files retrieved during this request.
   * @param tablesOnly Exclude prose when searching for table entries.
   */
  private searchTool(
    scope: FolderScope,
    sourceFileIds: Set<string>,
    tablesOnly: boolean,
  ): ToolSet[string] {
    return tool({
      description: tablesOnly
        ? 'Search only table excerpts for a specific row, label or value. Use query_table for complete results.'
        : 'Find relevant text and table excerpts. Use a standalone question and optionally restrict the search to one listed file.',
      inputSchema: searchInput,

      execute: async ({ query, fileId }) => {
        const hits = await this.rag.search(scope, query, fileId, tablesOnly);

        for (const hit of hits) sourceFileIds.add(hit.fileId);

        return hits;
      },
    });
  }

  /**
   * Reads a summary generated during file ingestion.
   * @param scope Verified thread owner and folder.
   * @param sourceFileIds Files retrieved during this request.
   */
  private summaryTool(
    scope: FolderScope,
    sourceFileIds: Set<string>,
  ): ToolSet[string] {
    return tool({
      description:
        'Get an overview of a file from its stored summary. Long documents are sampled.',
      inputSchema: fileInput,

      execute: async ({ fileId }) => {
        const result = await this.files.summary(
          scope.userId,
          scope.folderId,
          fileId,
        );

        if (!result) {
          return { error: 'Summary unavailable. Try search_folder.' };
        }

        sourceFileIds.add(fileId);

        return result;
      },
    });
  }

  /**
   * Lists table locations or adds their headers and row counts.
   * @param scope Verified thread owner and folder.
   * @param sourceFileIds Files retrieved during this request.
   * @param describe Include the detailed table structure.
   */
  private tableCatalogTool(
    scope: FolderScope,
    sourceFileIds: Set<string>,
    describe: boolean,
  ): ToolSet[string] {
    return tool({
      description: describe
        ? 'Get table numbers, exact column names and row counts for query_table.'
        : 'List table numbers, pages and worksheets in a file.',
      inputSchema: fileInput,

      execute: async ({ fileId }) => {
        const catalog = await this.tables.list(scope, fileId, describe);

        if (!catalog) return { error: 'File unavailable.' };

        sourceFileIds.add(fileId);

        return catalog;
      },
    });
  }

  /**
   * Reads the original table cells in source order.
   * @param scope Verified thread owner and folder.
   * @param sourceFileIds Files retrieved during this request.
   */
  private getTablesTool(
    scope: FolderScope,
    sourceFileIds: Set<string>,
  ): ToolSet[string] {
    return tool({
      description:
        'Get original rows across a file or one numbered table. Pass nextOffset as offset to continue.',
      inputSchema: TableRequestSchema,

      execute: async (request) => {
        const result = await this.tables.read(scope, request);

        if (result && 'results' in result) sourceFileIds.add(request.fileId);

        return result ?? { error: 'File unavailable.' };
      },
    });
  }

  /**
   * Queries a table across all of its stored chunks.
   * @param scope Verified thread owner and folder.
   * @param sourceFileIds Files retrieved during this request.
   */
  private queryTableTool(
    scope: FolderScope,
    sourceFileIds: Set<string>,
  ): ToolSet[string] {
    return tool({
      description:
        'Filter, sort or aggregate one table using exact headers from describe_tables. eq matches text, other filters use decimals. Count counts rows. Report skippedRows for incomplete numeric results.',
      inputSchema: TableQuerySchema,

      execute: async (request) => {
        const result = await this.tables.read(scope, request);

        if (result && 'results' in result) sourceFileIds.add(request.fileId);

        return result ?? { error: 'File unavailable.' };
      },
    });
  }

  /**
   * Calculates a result from two document passages.
   * @param scope Verified thread owner and folder.
   * @param sourceFileIds Files retrieved during this request.
   */
  private calculationTool(
    scope: FolderScope,
    sourceFileIds: Set<string>,
  ): ToolSet[string] {
    return tool({
      description:
        'Calculate using two numeric values from retrieved chunks. Copy each value exactly without currency or thousands separators. Percent is left/right times 100. For growth use new on the left and original on the right.',
      inputSchema: CalculationSchema,

      execute: async (request) => {
        const result = await this.rag.calculate(scope, request);

        if (!result) {
          return {
            error: 'Check the cited values, chunk indices and denominator.',
          };
        }

        for (const source of result.sources) sourceFileIds.add(source.fileId);

        return result;
      },
    });
  }

  /**
   * Retrieves independent evidence for each part of a question.
   * @param scope Verified thread owner and folder.
   * @param sourceFileIds Files retrieved during this request.
   */
  private evidenceTool(
    scope: FolderScope,
    sourceFileIds: Set<string>,
  ): ToolSet[string] {
    return tool({
      description:
        'Compare documents or investigate multiple facts. Provide two to four standalone searches, each optionally scoped to a different file.',
      inputSchema: z.strictObject({
        queries: z.array(searchInput).min(2).max(4),
      }),

      execute: async ({ queries }) => {
        const evidence = [];

        for (const { query, fileId } of queries) {
          const matches = await this.rag.search(scope, query, fileId);

          // Limit each search so one query cannot crowd out the other evidence.
          const hits = matches.slice(0, 3);

          for (const hit of hits) sourceFileIds.add(hit.fileId);

          evidence.push({ query, hits });
        }

        return evidence;
      },
    });
  }

  /**
   * Reads a specific page of an active PDF.
   * @param scope Authenticated owner and folder from the thread.
   * @param sourceFileIds Files retrieved during this request.
   */
  private readPageTool(
    scope: FolderScope,
    sourceFileIds: Set<string>,
  ): ToolSet[string] {
    return tool({
      description:
        'Read extracted text and tables on a specific PDF page. Use a file ID from list_files or search_folder.',
      inputSchema: z.strictObject({
        fileId: z.uuid(),
        pageNumber: z.int().positive(),
      }),

      execute: async ({ fileId, pageNumber }) => {
        const page = await this.rag.readPage(scope, fileId, pageNumber);

        if (page) sourceFileIds.add(page.fileId);

        return page ?? { message: 'No readable content found for this page.' };
      },
    });
  }
}
