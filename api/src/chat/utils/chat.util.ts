import type { ModelMessage } from 'ai';
import type { ChatMessage } from '../../generated/prisma/client.js';

/**
 * Converts stored messages to the roles and content expected by the agent.
 * @param messages Thread history in chronological order.
 */
export function toModelMessages(
  messages: Pick<ChatMessage, 'role' | 'body'>[],
): ModelMessage[] {
  return messages.map(({ role, body }) => ({
    role: role === 'HUMAN' ? 'user' : 'assistant',
    content: body,
  }));
}
