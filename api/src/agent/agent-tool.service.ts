import { tableAnswer } from './table-answer.js';
import { Evidence } from './evidence.js';
import { formula } from './calculation.schema.js';
import { TableRetrievalService } from '../retrieval/table-retrieval.service.js';
import { tableQuery } from '../retrieval/table.schema.js';
import { Injectable } from '@nestjs/common';
import { tool, type ToolSet } from 'ai';
import { z } from 'zod';
import { FileService } from '../file/file.service.js';
import { RetrievalService } from '../retrieval/retrieval.service.js';
import type { FolderScope } from '../retrieval/retrieval.types.js';

const fileInput = z.strictObject({ fileId: z.uuid() });

const searchInput = z.strictObject({
  query: z.string().trim().min(1).max(1000),
  fileId: z.uuid().optional(),
  kind: z.enum(['TEXT', 'TABLE', 'IMAGE']).optional(),
});

const position = z.int().min(0).max(2147483647);

@Injectable()
export class AgentToolService {
  constructor(
    private readonly files: FileService,
    private readonly retrieval: RetrievalService,
    private readonly tables: TableRetrievalService,
  ) {}

  /**
   * Resolve explicit filenames before a model can rewrite a search. Prefer the
   * longest name so annual-report.pdf cannot also select report.pdf.
   * @param scope Verified owner and folder.
   * @param question Original wording before tool planning.
   * @returns Null for a missing or ambiguous name, otherwise selected IDs.
   */
  async namedFiles(scope: FolderScope, question: string) {
    const suffix = /\S\.(pdf|docx|xlsx|csv|txt)\b/i;

    if (!suffix.test(question)) return [];

    const files = await this.files.list(scope.userId, scope.folderId);
    const ids: string[] = [];
    let remaining = question.normalize().toLowerCase();

    for (const file of files.sort((a, b) => b.name.length - a.name.length)) {
      const name = file.name.normalize().toLowerCase();

      if (!remaining.includes(name)) continue;

      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp(
        '(?<![\\p{L}\\p{N}_.-])' + escaped + '(?![\\p{L}\\p{N}_-])',
        'gu',
      );
      if (!pattern.test(remaining)) continue;
      if (
        files.filter((item) => item.name.normalize().toLowerCase() === name)
          .length !== 1
      )
        return null;

      remaining = remaining.replace(pattern, ' ');
      ids.push(file.id);
    }

    return suffix.test(remaining) ? null : ids;
  }

  /**
   * Binds read-only document tools to the current request's verified folder.
   * @param scope Authenticated owner and folder from the thread.
   * @returns Tools and the evidence collected during this request.
   */
  create(scope: FolderScope): { tools: ToolSet; evidence: Evidence } {
    // Keep sources local to this answer because concurrent requests share the service.
    const evidence = new Evidence();

    const tools = {
      list_files: this.listFilesTool(scope, evidence),
      summarize_document: this.summaryTool(scope, evidence),
      ...this.retrievalTools(scope, evidence),
      ...this.tableTools(scope, evidence),
      calculate_from_documents: tool({
        description:
          'Calculate using two signed values from numbered evidence sources. Supply decimal strings. For growth use new on the left and old on the right. Percent means left divided by right times 100.',
        inputSchema: formula,
        execute: async (input) => evidence.compute(input),
      }),
    };

    return { tools, evidence };
  }

  /**
   * Keep ownership outside model input and record only files returned to this turn.
   * @param scope Verified thread owner and folder.
   * @param evidence Request-local source registry.
   */
  private retrievalTools(scope: FolderScope, evidence: Evidence): ToolSet {
    return {
      search_folder: tool({
        description:
          'Find relevant passages, table rows or image descriptions. Use a standalone question or specific keywords. Optionally limit to a file or content kind.',
        inputSchema: searchInput,
        execute: async (input, { abortSignal }) => {
          const result = await this.retrieval.search(
            scope,
            evidence.restrict(input),
            abortSignal,
          );

          return evidence.record(result);
        },
      }),
      gather_evidence: tool({
        description:
          'Look up independent facts or compare files. Provide up to four focused searches with optional file IDs.',
        inputSchema: z.strictObject({
          queries: z.array(searchInput).min(1).max(4),
        }),
        execute: async ({ queries }, { abortSignal }) => {
          const groups = await this.retrieval.gather(
            scope,
            queries.map((query) => evidence.restrict(query)),
            abortSignal,
          );

          return groups.map((group) => evidence.record(group));
        },
      }),
      read_image: tool({
        description:
          'Inspect a specific original IMAGE search result for visual details.',
        inputSchema: fileInput.extend({
          chunkIndex: position,
          question: z.string().trim().min(1).max(1000),
        }),
        execute: async (input, { abortSignal }) => {
          const image = await this.retrieval.inspectImage(
            scope,
            input,
            abortSignal,
          );

          return image ? evidence.add(image) : { error: 'Image unavailable.' };
        },
      }),
      read_page: tool({
        description:
          'Read indexed excerpts on a specific page starting at page 1. Pass nextOffset as offset to continue.',
        inputSchema: fileInput.extend({
          pageNumber: position.min(1),
          offset: position.optional(),
        }),
        execute: async (input) => {
          const result = await this.retrieval.readPage(scope, input);

          return evidence.record(result);
        },
      }),
      read_table: tool({
        description:
          'Read up to ten original rows from a TABLE result using its chunkIndex. Rows start at 1. Pass nextRow as startRow to continue.',
        inputSchema: fileInput.extend({
          chunkIndex: position,
          startRow: position.min(1).optional(),
        }),
        execute: async (input) => {
          const result = await this.retrieval.readTable(scope, input);

          return evidence.record(result);
        },
      }),
    };
  }

  /**
   * Lists active files so the agent can resolve names to file IDs.
   * @param scope Authenticated owner and folder from the thread.
   * @param evidence Request-local source registry.
   */
  private listFilesTool(
    scope: FolderScope,
    evidence: Evidence,
  ): ToolSet[string] {
    return tool({
      description:
        'List active files in this folder. Use this to resolve a filename to a file ID.',
      inputSchema: z.strictObject({}),

      execute: async () => {
        const files = await this.files.list(scope.userId, scope.folderId);

        const inventory = files.map(({ id, name, size, version }) => ({
          fileId: id,
          name,
          size,
          version,
        }));

        return evidence.add({
          fileName: 'Folder inventory',
          content: JSON.stringify(inventory.map((file) => file.name)),
          count: files.length,
          files: inventory,
        });
      },
    });
  }

  /**
   * Reads a summary generated during file ingestion.
   * @param scope Verified thread owner and folder.
   * @param evidence Request-local source registry.
   */
  private summaryTool(scope: FolderScope, evidence: Evidence): ToolSet[string] {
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
          return { error: 'Summary unavailable.' };
        }

        return evidence.add({ ...result, fileName: result.name });
      },
    });
  }

  /**
   * Separate discovery, approximate search and full-table operations so an excerpt
   * cannot silently stand in for an aggregate over the entire table.
   * @param scope Verified chat folder.
   * @param evidence Request-local source registry.
   */
  private tableTools(scope: FolderScope, evidence: Evidence): ToolSet {
    const catalogInput = fileInput.extend({
      pageNumber: position.min(1).optional(),
      tableNumber: position.min(1).optional(),
      offset: position.optional(),
    });

    return {
      list_tables: tool({
        description:
          'Get exact table count, table numbers and source pages. Offset counts tables.',
        inputSchema: catalogInput,
        execute: async (input) => {
          const catalog = await this.tables.catalog(scope, input, 'list');

          // The agent may need the list first to identify a table for aggregation.
          if (
            evidence.fileIds.length &&
            !evidence.fileIds.includes(input.fileId)
          )
            return { error: 'Use the requested file.' };

          evidence.inventory = tableAnswer(catalog);

          return evidence.record(catalog);
        },
      }),
      describe_tables: tool({
        description:
          'Get exact columns, row counts and table numbers for query_table.',
        inputSchema: catalogInput,
        execute: async (input) =>
          evidence.record(await this.tables.catalog(scope, input, 'describe')),
      }),
      get_tables: tool({
        description:
          'Display original tables with consecutive rows. Start at row 1. Continue with nextRowOffset plus one as startRow.',
        inputSchema: catalogInput.extend({
          startRow: position.min(1).optional(),
        }),
        execute: async (input) =>
          evidence.table(await this.tables.catalog(scope, input, 'rows')),
      }),
      search_table: tool({
        description:
          'Look for table values by row labels or identifiers. Search results are samples.',
        inputSchema: searchInput.omit({ kind: true }),
        execute: async (input, { abortSignal }) => {
          const result = await this.retrieval.search(
            scope,
            { ...evidence.restrict(input), kind: 'TABLE' },
            abortSignal,
          );

          return evidence.record(result);
        },
      }),
      query_table: tool({
        description:
          'Use exact headers from describe_tables. Filter, group, count or aggregate over all matching rows. eq matches text, inequalities compare numbers. For rows specify column for numeric sorting. Continue with nextRowOffset as offset.',
        inputSchema: tableQuery,
        execute: async (input) =>
          evidence.table(await this.tables.query(scope, input)),
      }),
    };
  }
}
