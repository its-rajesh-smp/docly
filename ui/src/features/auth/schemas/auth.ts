import { z } from "zod"
export const authSchema = z.object({
  name: z.string().trim().max(100).optional(),
  email: z.string().trim().email("Enter a valid email address").max(254),
  password: z
    .string()
    .min(8, "Use at least 8 characters")
    .refine(
      (value) => new TextEncoder().encode(value).length <= 72,
      "Use at most 72 bytes",
    ),
})
