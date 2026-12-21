import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const QuestionSchema = z.strictObject({
  question: z.string().trim().min(1).max(2000),
});

export const ChatSchema = QuestionSchema.extend({
  threadId: z.uuid().optional(),
  regenerateId: z.uuid().optional(),
  editId: z.uuid().optional(),
  revision: z.number().int().nonnegative().optional(),
}).refine((b) =>
  b.threadId
    ? b.revision !== undefined && !(b.editId && b.regenerateId)
    : !b.editId && !b.regenerateId && b.revision === undefined,
);

export const FeedbackSchema = z.strictObject({
  turnId: z.uuid(),
  positive: z.boolean(),
  details: z.string().trim().max(2000).default(''),
});

export class QuestionDto extends createZodDto(QuestionSchema) {}
export class ChatDto extends createZodDto(ChatSchema) {}
export class FeedbackDto extends createZodDto(FeedbackSchema) {}
