export interface DriveFile {
  id: string
  name: string
  size: string
}
export interface Folder {
  id: string
  name: string
  description: string
  files: DriveFile[]
}
