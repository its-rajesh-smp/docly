import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const NameSchema = z.strictObject({
  name: z.string().trim().min(1).max(150),
});

export class NameDto extends createZodDto(NameSchema) {}
