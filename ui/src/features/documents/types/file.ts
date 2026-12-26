export type FileAction = "debug" | "reprocess" | "download" | "verify"

export interface DriveFile {
  id: string
  name: string
  contentType: string
  size: number
  uploadedAt: string | null
}
export interface UploadTicket {
  file: DriveFile
  url: string
  headers: Record<string, string>
}
