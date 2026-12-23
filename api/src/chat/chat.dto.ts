import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const QuestionSchema = z.strictObject({
  question: z.string().trim().min(1).max(2000),
});

export const ChatSchema = QuestionSchema.extend({
  threadId: z.uuid().optional(),
  regenerateId: z.uuid().optional(),
  editId: z.uuid().optional(),
}).refine(({ threadId, editId, regenerateId }) => {
  if (editId && regenerateId) return false;
  if (editId || regenerateId) return Boolean(threadId);
  return true;
});

export const FeedbackSchema = z.strictObject({
  messageId: z.uuid(),
  isPositive: z.boolean(),
  feedback: z.string().trim().max(2000).optional(),
});

export class QuestionDto extends createZodDto(QuestionSchema) {}
export class ChatDto extends createZodDto(ChatSchema) {}
export class FeedbackDto extends createZodDto(FeedbackSchema) {}
