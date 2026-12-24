import { Injectable } from '@nestjs/common';
import { tool, type ToolSet } from 'ai';
import { z } from 'zod';
import { FileService } from '../file/file.service.js';
import { RagService } from '../rag/rag.service.js';
import type { FolderScope } from '../rag/rag.types.js';

@Injectable()
export class AgentToolService {
  constructor(
    private readonly files: FileService,
    private readonly rag: RagService,
  ) {}

  /**
   * Binds read-only document tools to the current request's verified folder.
   * @param scope Authenticated owner and folder from the thread.
   * @returns Tools and the file IDs that supplied evidence during this request.
   */
  create(scope: FolderScope): { tools: ToolSet; sourceFileIds: Set<string> } {
    const sourceFileIds = new Set<string>();
    const tools = {
      list_files: this.listFilesTool(scope),
      search_folder: this.searchFolderTool(scope, sourceFileIds),
      read_page: this.readPageTool(scope, sourceFileIds),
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
   * Searches document text and tables for relevant passages.
   * @param scope Authenticated owner and folder from the thread.
   * @param sourceFileIds Files retrieved during this request.
   */
  private searchFolderTool(
    scope: FolderScope,
    sourceFileIds: Set<string>,
  ): ToolSet[string] {
    return tool({
      description:
        'Find relevant text and table excerpts. Use a standalone question and optionally restrict the search to one listed file.',
      inputSchema: z.strictObject({
        query: z.string().trim().min(1).max(2000),
        fileId: z.uuid().optional(),
      }),
      execute: async ({ query, fileId }) => {
        const hits = await this.rag.search(scope, query, fileId);
        for (const hit of hits) sourceFileIds.add(hit.fileId);
        return hits;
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
