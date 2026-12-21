import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const CreateFolderSchema = z.strictObject({
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().max(500).optional(),
});

export const UpdateFolderSchema = CreateFolderSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  'Provide a name or description',
);

export class CreateFolderDto extends createZodDto(CreateFolderSchema) {}

export class UpdateFolderDto extends createZodDto(UpdateFolderSchema) {}
