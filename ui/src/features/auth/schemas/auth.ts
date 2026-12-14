import { z } from "zod"
export const authSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Enter a password"),
})
