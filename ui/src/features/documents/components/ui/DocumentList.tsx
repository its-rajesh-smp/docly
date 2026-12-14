import { FileText } from "lucide-react"
import { ItemMenu } from "@/components/ui/ItemMenu"
import type { DriveFile } from "@/features/folders/types/folder"
export function DocumentList({
  files,
  select,
}: {
  files: DriveFile[]
  select: (file: DriveFile, deleting: boolean) => void
}) {
  return (
    <ul className="mt-5 space-y-2">
      {files.map((file) => (
        <li
          className="flex items-center gap-3 rounded-xl border bg-background p-3"
          key={file.id}
        >
          <FileText className="shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="break-words text-sm font-medium">{file.name}</p>
            <span className="text-xs text-muted-foreground">{file.size}</span>
          </div>
          <ItemMenu
            name={file.name}
            editLabel="Rename"
            onSelect={(action) => select(file, action === "delete")}
          />
        </li>
      ))}
    </ul>
  )
}
