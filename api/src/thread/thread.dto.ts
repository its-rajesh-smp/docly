import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const ThreadTitleSchema = z.strictObject({
  title: z.string().trim().min(1).max(150),
});

export class ThreadTitleDto extends createZodDto(ThreadTitleSchema) {}
