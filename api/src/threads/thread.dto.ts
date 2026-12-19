import { z } from 'zod';

export class NameDto {
  static readonly schema = z.strictObject({
    name: z.string().trim().min(1).max(150),
  });
  declare name: string;
}
