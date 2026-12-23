import axios from "axios"
import { api } from "@/lib/api"
import { store } from "@/stores/session"
import { uploadSchema } from "../schemas/upload"
import type { UploadTicket, DriveFile } from "../types/file"

export async function complete(versionId: string) {
  await api.post("/file-versions/" + versionId + "/complete", undefined, {
    timeout: 300000,
  })
}
export async function upload(
  folderId: string,
  file: File,
  progress: (percent: number) => void,
  target?: DriveFile,
) {
  const input = uploadSchema.safeParse(file)
  if (!input.success) throw new Error(input.error.issues[0].message)
  if (target && target.contentType !== input.data.contentType)
    throw new Error("Choose the same file type as the current document.")
  const token = store.getState().token
  const { data } = await api.post<UploadTicket>(
    "/folders/" + folderId + "/files/upload-url",
    { ...input.data, replaceId: target?.id },
  )
  if (token !== store.getState().token) return
  try {
    // Send raw bytes directly to S3 without the API client's bearer token.
    await axios.put(data.url, file, {
      headers: data.headers,
      timeout: 300000,
      onUploadProgress: ({ loaded }) =>
        progress(Math.round((100 * loaded) / file.size)),
    })
  } catch {
    throw new Error(
      "Upload interrupted. Verify the pending upload or try uploading again.",
    )
  }
  if (token !== store.getState().token) return
  try {
    await complete(data.file.versionId)
  } catch {
    throw new Error(
      "Upload sent. Use Verify to confirm it without uploading again.",
    )
  }
}
export async function download(versionId: string) {
  const { data } = await api.get<{ url: string }>(
    "/file-versions/" + versionId + "/download-url",
  )
  const link = document.createElement("a")
  link.href = data.url
  link.rel = "noreferrer"
  link.click()
}
