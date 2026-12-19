import { z } from 'zod';

export class QuestionDto {
  static readonly schema = z.strictObject({
    question: z.string().trim().min(1).max(2000),
  });
  declare question: string;
}

export class ChatDto {
  static readonly schema = QuestionDto.schema
    .extend({
      threadId: z.uuid().optional(),
      regenerateId: z.uuid().optional(),
      editId: z.uuid().optional(),
      revision: z.number().int().nonnegative().optional(),
    })
    .refine((b) =>
      b.threadId
        ? b.revision !== undefined && !(b.editId && b.regenerateId)
        : !b.editId && !b.regenerateId && b.revision === undefined,
    );
  declare question: string;
  declare threadId?: string;
  declare regenerateId?: string;
  declare editId?: string;
  declare revision?: number;
}

export class FeedbackDto {
  static readonly schema = z.strictObject({
    turnId: z.uuid(),
    positive: z.boolean(),
    details: z.string().trim().max(2000).default(''),
  });
  declare turnId: string;
  declare positive: boolean;
  declare details: string;
}
