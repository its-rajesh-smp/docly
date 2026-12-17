import { z } from 'zod';

export class RenameFileDto {
  static readonly schema = z.strictObject({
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

  declare name: string;
}

export class UploadFileDto extends RenameFileDto {
  static override readonly schema = RenameFileDto.schema.extend({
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

  declare replaceId?: string;
  declare contentType: string;
  declare size: number;
}
