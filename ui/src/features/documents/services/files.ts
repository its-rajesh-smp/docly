import axios from "axios"
import { api } from "@/lib/api"
import { store } from "@/stores/session"
import { uploadSchema } from "../schemas/upload"
import type { DriveFile, UploadTicket } from "../types/file"

export async function reprocess(folderId: string, fileId: string) {
  await api.post(`/folders/${folderId}/files/${fileId}/reprocess`, undefined, {
    timeout: 300000,
  })
}

export async function downloadDebug(folderId: string, file: DriveFile) {
  const token = store.getState().token
  const { data } = await api.get<Blob>(
    `/folders/${folderId}/files/${file.id}/debug`,
    { responseType: "blob", timeout: 300000 },
  ).catch((error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      throw new Error("Report unavailable. Use Re-Process to generate it.")
    }
    throw error
  })
  if (token !== store.getState().token) return

  const link = document.createElement("a")
  const url = URL.createObjectURL(data)
  link.href = url
  link.download = file.name.replace(/\.pdf$/i, "") + "_debug.md"
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function complete(folderId: string, fileId: string) {
  await api.post("/folders/" + folderId + "/files/" + fileId + "/complete", undefined, {
    timeout: 300000,
  })
}
export async function upload(
  folderId: string,
  file: File,
  progress: (percent: number) => void,
) {
  const input = uploadSchema.safeParse(file)
  if (!input.success) throw new Error(input.error.issues[0].message)
  const token = store.getState().token
  const { data } = await api.post<UploadTicket>(
    "/folders/" + folderId + "/files/upload-url",
    input.data,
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
      "Upload interrupted. Verify the pending upload or delete it before retrying.",
    )
  }
  if (token !== store.getState().token) return
  try {
    await complete(folderId, data.file.id)
  } catch {
    throw new Error(
      "Upload sent. Use Verify to confirm it without uploading again.",
    )
  }
}
export async function download(folderId: string, fileId: string) {
  const { data } = await api.get<{ url: string }>(
    "/folders/" + folderId + "/files/" + fileId + "/download-url",
  )
  const link = document.createElement("a")
  link.href = data.url
  link.rel = "noreferrer"
  link.click()
}
