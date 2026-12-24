import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const CreateMessageSchema = z.strictObject({
  question: z.string().trim().min(1).max(2000),
});

export class CreateMessageDto extends createZodDto(CreateMessageSchema) {}
