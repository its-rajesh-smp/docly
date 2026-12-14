import { z } from "zod"
export const itemSchema = (kind: "file" | "folder") =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, "Enter a name")
      .max(kind === "file" ? 255 : 150)
      .refine(
        (name) =>
          kind === "folder" || (!name.includes("/") && !name.includes("\\")),
        "Remove slashes from the file name",
      ),
    description: z.string().trim().max(500).optional(),
  })
