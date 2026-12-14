import { z } from 'zod';
export class ChatDto {
  static readonly schema = z.strictObject({
    question: z.string().trim().min(1).max(2000),
  });
  declare question: string;
}
