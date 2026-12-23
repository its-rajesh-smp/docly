import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const SignInSchema = z.strictObject({
  email: z.email().trim().toLowerCase().max(254),
  password: z.string().min(8),
});

export const SignUpSchema = SignInSchema.extend({
  name: z.string().trim().min(1).max(100).optional(),
});

export class SignInDto extends createZodDto(SignInSchema) {}
export class SignUpDto extends createZodDto(SignUpSchema) {}
