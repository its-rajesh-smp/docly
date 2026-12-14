export interface DriveFile {
  id: string
  name: string
  size: number
  indexStatus: "NOT_INDEXED" | "INDEXING" | "FAILED" | "READY"
  indexError: string | null
  uploadedAt: string | null
}
export interface UploadTicket {
  file: DriveFile
  url: string
  headers: Record<string, string>
}
