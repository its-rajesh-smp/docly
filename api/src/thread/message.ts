import type { ChatMessage } from '../generated/prisma/client.js';
import { publicAnswer } from '../rag/answer/public-answer.js';

export const messageFields = {
  id: true,
  role: true,
  body: true,
  orderIndex: true,
  isOutdated: true,
} as const;

export function publicMessage(
  message: Pick<ChatMessage, keyof typeof messageFields> & {
    feedback?: { isPositive: boolean } | null;
  },
) {
  const { feedback, ...row } = message;
  return {
    ...row,
    body: row.role === 'AI' ? publicAnswer(row.body) : row.body,
    rating: feedback?.isPositive,
  };
}
