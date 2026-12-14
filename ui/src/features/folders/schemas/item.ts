import { z } from "zod"
export const itemSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(150),
  description: z.string().trim().max(500).optional(),
})
