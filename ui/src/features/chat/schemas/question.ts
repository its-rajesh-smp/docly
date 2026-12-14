import { z } from "zod"
export const questionSchema = z.object({
  question: z.string().trim().min(1, "Type a question").max(2000),
})
