export interface DriveFile {
  /** Stable across all uploads of the same file. */
  id: string
  versionId: string
  isActive: boolean
  name: string
  version: number
  versions?: DriveFile[]
  contentType: string
  size: number
  uploadedAt: string | null
}
export interface UploadTicket {
  file: DriveFile
  url: string
  headers: Record<string, string>
}
