import type { UpdateThreadDto } from './thread.dto.js';
import { Injectable, NotFoundException } from '@nestjs/common';
import { FolderService } from '../folder/folder.service.js';
import { ThreadRepository } from './thread.repository.js';

@Injectable()
export class ThreadService {
  constructor(
    private readonly repository: ThreadRepository,
    private readonly folder: FolderService,
  ) {}

  /**
   * Creates a thread titled "New Thread" after checking folder ownership.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @throws NotFoundException if the folder is missing or belongs to another user.
   */
  async create(userId: string, folderId: string) {
    await this.folder.assertExists(userId, folderId);
    return this.repository.create(userId, folderId, 'New Thread');
  }

  /**
   * Renames a thread owned by the user in the requested folder.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the thread to rename.
   * @param data Validated thread changes.
   * @throws NotFoundException if no thread matches the owner, folder and ID.
   */
  async update(
    userId: string,
    folderId: string,
    threadId: string,
    data: UpdateThreadDto,
  ) {
    const thread = await this.repository.update(
      userId,
      folderId,
      threadId,
      data,
    );
    if (!thread) throw new NotFoundException('Thread not found');
    return thread;
  }
}
