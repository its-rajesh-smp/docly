import { Injectable } from '@nestjs/common';
import { tool, type ToolSet } from 'ai';
import { z } from 'zod';
import { FileService } from '../file/file.service.js';

const fileInput = z.strictObject({ fileId: z.uuid() });

export type FolderScope = {
  userId: string;
  folderId: string;
};

@Injectable()
export class AgentToolService {
  constructor(private readonly files: FileService) {}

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
      summarize_document: this.summaryTool(scope, sourceFileIds),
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
          return { error: 'Summary unavailable.' };
        }

        sourceFileIds.add(fileId);

        return result;
      },
    });
  }
}
