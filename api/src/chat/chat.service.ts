import { Injectable } from '@nestjs/common';
import { AgentService, type AgentStream } from '../agent/agent.service.js';
import { ThreadService } from '../thread/thread.service.js';
import { ChatRepository } from './chat.repository.js';
import { toModelMessages } from './utils/chat.util.js';

@Injectable()
export class ChatService {
  constructor(
    private readonly repository: ChatRepository,
    private readonly threads: ThreadService,
    private readonly agent: AgentService,
  ) {}

  /**
   * Returns messages in conversation order, including an empty list for a new thread.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the requested thread.
   * @throws NotFoundException if the thread is missing or inaccessible.
   */
  async list(userId: string, folderId: string, threadId: string) {
    await this.threads.assertExists(userId, folderId, threadId);
    return this.repository.list(userId, folderId, threadId);
  }

  /**
   * Generates a reply from recent messages and saves both messages together.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the receiving thread.
   * @param question Trimmed question text.
   * @param stream Progress listener and client cancellation signal.
   * @returns The thread ID and the two newly saved messages in order.
   * @throws NotFoundException if the thread is missing or inaccessible.
   * @throws ServiceUnavailableException if the agent cannot generate a reply.
   */
  async create(
    userId: string,
    folderId: string,
    threadId: string,
    question: string,
    stream: AgentStream,
  ) {
    await this.threads.assertExists(userId, folderId, threadId);

    stream.emit('status', 'Thinking');

    const history = await this.repository.recentMessages(
      userId,
      folderId,
      threadId,
    );

    const formattedChatHistory = toModelMessages(history);

    stream.emit('status', 'Generating response');

    const { answer, sourceFileIds } = await this.agent.runAgent(
      { userId, folderId },
      question,
      formattedChatHistory,
      stream,
    );

    return this.repository.transaction(async (tx) => {
      await this.threads.recordActivity(userId, folderId, threadId, tx);

      const orderIndex = await this.repository.nextOrderIndex(threadId, tx);

      const scope = { userId, folderId, threadId };

      const human = await this.repository.create(
        { ...scope, orderIndex, role: 'HUMAN', body: question },
        tx,
      );

      const reply = await this.repository.create(
        {
          ...scope,
          orderIndex: orderIndex + 1,
          role: 'AI',
          body: answer,
          sourceFileIds,
        },
        tx,
      );

      // Throw inside the transaction so a disconnect during the writes rolls both back.
      stream.signal.throwIfAborted();

      return { threadId, messages: [human, reply] };
    });
  }
}
