import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const RenameFileSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .refine(
      (name) =>
        !/[\\/]/.test(name) &&
        !Array.from(name).some((c) => c.charCodeAt(0) < 32),
    ),
});

export const UploadFileSchema = RenameFileSchema.extend({
  replaceId: z.uuid().optional(),
  contentType: z.enum([
    'application/pdf',
    'text/plain',
    'text/csv',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ]),
  size: z
    .number()
    .int()
    .positive()
    .max(50 * 1024 * 1024),
});

export class RenameFileDto extends createZodDto(RenameFileSchema) {}
export class UploadFileDto extends createZodDto(UploadFileSchema) {}
