import { z } from 'zod';

export class CreateFolderDto {
  static readonly schema = z.strictObject({
    name: z.string().trim().min(1).max(150),
    description: z.string().trim().max(500).optional(),
  });

  declare name: string;
  declare description?: string;
}
