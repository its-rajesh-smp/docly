import { FileText, Download, RefreshCw, LoaderCircle } from "lucide-react"
import { ItemMenu } from "@/components/ui/ItemMenu"
import { useNavigate } from "react-router-dom"
import type { DriveFile, FileAction } from "../../types/file"
interface Props {
  folderId: string
  files: DriveFile[]
  select: (file: DriveFile, deleting: boolean) => void
  act: (file: DriveFile, action: FileAction) => void
  active?: string
}
export function DocumentList({ folderId, files, select, act, active }: Props) {
  const navigate = useNavigate()

  return (
    <ul className="mt-2 divide-y">
      {files.map((file) => {
        const label = file.uploadedAt ? "Download" : "Verify"
        const canInspect =
          file.uploadedAt && file.contentType === "application/pdf"
        const Icon =
          active === file.id
            ? LoaderCircle
            : file.uploadedAt
              ? Download
              : RefreshCw
        return (
          <li key={file.id} className="flex items-center gap-1 py-3">
            <FileText className="mr-2 size-9 shrink-0 rounded-lg border bg-card p-2 text-primary" />
            <div className="min-w-0 flex-1">
              <p title={file.name} className="truncate text-[13px] font-medium">
                {file.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {file.size < 1048576
                  ? Math.ceil(file.size / 1024) + " KB"
                  : (file.size / 1048576).toFixed(1) + " MB"}
                {!file.uploadedAt && (
                  <span className="text-muted-foreground"> · Pending</span>
                )}
              </p>
            </div>
            <button
              disabled={!!active}
              aria-label={label + " " + file.name}
              title={label}
              onClick={() => act(file, file.uploadedAt ? "download" : "verify")}
              className="rounded-md p-2 hover:bg-muted"
            >
              <Icon
                size={17}
                className={active === file.id ? "animate-spin" : ""}
              />
            </button>
            <ItemMenu
              name={file.name}
              editLabel="Rename"
              disabled={!!active}
              extraActions={
                canInspect
                  ? [
                      {
                        label: "Preview",
                        run: () =>
                          navigate(
                            `/folders/${folderId}/files/${file.id}/preview`,
                          ),
                      },
                      { label: "Debug", run: () => act(file, "debug") },
                      {
                        label: "Re-Process",
                        run: () => act(file, "reprocess"),
                      },
                    ]
                  : []
              }
              onSelect={(action) => select(file, action === "delete")}
            />
          </li>
        )
      })}
    </ul>
  )
}
