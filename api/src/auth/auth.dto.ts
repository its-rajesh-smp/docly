import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const SignInSchema = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).email(),
  password: z
    .string()
    .min(8)
    .refine(
      (value) => Buffer.byteLength(value, 'utf8') <= 72,
      'Password must be at most 72 bytes',
    ),
});

export const SignUpSchema = SignInSchema.extend({
  name: z.string().trim().min(1).max(100).optional(),
});

export class SignInDto extends createZodDto(SignInSchema) {}
export class SignUpDto extends createZodDto(SignUpSchema) {}
