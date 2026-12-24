import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

const FileNameSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .refine((name) => !/[\\/]/.test(name), 'Name cannot contain slashes')
    .refine(
      (name) => !Array.from(name).some((c) => c.charCodeAt(0) < 32),
      'Name cannot contain control characters',
    ),
});

export const UpdateFileSchema = FileNameSchema;

export const UploadFileSchema = FileNameSchema.extend({
  replaceId: z.uuid().optional(),
  contentType: z.enum([
    'application/pdf',
    'text/plain',
    'text/csv',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ]),
  size: z.number().int().positive().max(MAX_FILE_SIZE),
});

export class UpdateFileDto extends createZodDto(UpdateFileSchema) {}
export class UploadFileDto extends createZodDto(UploadFileSchema) {}
