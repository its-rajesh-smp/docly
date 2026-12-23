import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const TitleSchema = z.strictObject({
  title: z.string().trim().min(1).max(150),
});

export class TitleDto extends createZodDto(TitleSchema) {}
