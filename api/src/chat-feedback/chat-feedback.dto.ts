import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UpsertChatFeedbackSchema = z.strictObject({
  isPositive: z.boolean(),
  feedback: z.string().trim().nullish(),
});

export class UpsertChatFeedbackDto extends createZodDto(
  UpsertChatFeedbackSchema,
) {}
