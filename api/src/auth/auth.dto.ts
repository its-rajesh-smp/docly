import { z } from 'zod';

export class SignInDto {
  static readonly schema = z.strictObject({
    email: z.string().trim().toLowerCase().max(254).email(),
    password: z
      .string()
      .min(8)
      .refine(
        (value) => Buffer.byteLength(value, 'utf8') <= 72,
        'Password must be at most 72 bytes',
      ),
  });

  declare email: string;
  declare password: string;
}

export class SignUpDto extends SignInDto {
  static override readonly schema = SignInDto.schema.extend({
    name: z.string().trim().min(1).max(100).optional(),
  });

  declare name?: string;
}
