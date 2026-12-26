import { z } from "zod"
const types: Record<string, string> = {
  pdf: "application/pdf",
  txt: "text/plain",
  csv: "text/csv",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}
export const accept = Object.keys(types)
  .map((ext) => "." + ext)
  .join(",")
export const uploadSchema = z
  .file()
  .min(1, "The file is empty")
  .max(50 * 1024 * 1024, "Maximum size is 50 MB")
  .transform((file, ctx) => {
    const extension = file.name.split(".").pop()?.toLowerCase() ?? ""
    if (
      !file.name.includes(".") ||
      !Object.hasOwn(types, extension) ||
      file.name.length > 255
    ) {
      ctx.addIssue({
        code: "custom",
        message:
          "Choose a PDF, TXT, CSV, DOCX or XLSX file with a name under 256 characters.",
      })
      return z.NEVER
    }
    return { name: file.name, size: file.size, contentType: types[extension] }
  })
