import { FileText, Download, RefreshCw, LoaderCircle } from "lucide-react"
import { ItemMenu } from "@/components/ui/ItemMenu"
import type { DriveFile } from "../../types/file"
interface Props {
  index: (id: string) => void
  indexing: boolean
  files: DriveFile[]
  select: (file: DriveFile, deleting: boolean) => void
  act: (file: DriveFile) => void
  active?: string
}
export function DocumentList({
  files,
  select,
  act,
  active,
  index,
  indexing,
}: Props) {
  return (
    <ul className="mt-5 space-y-2">
      {files.map((file) => {
        const label = file.uploadedAt ? "Download" : "Verify"
        const Icon =
          active === file.id
            ? LoaderCircle
            : file.uploadedAt
              ? Download
              : RefreshCw
        return (
          <li
            key={file.id}
            className="flex items-center gap-1 rounded-xl border bg-background p-3"
          >
            <FileText className="mr-2 size-5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="break-all text-sm font-medium">{file.name}</p>
              <p className="text-xs text-muted-foreground">
                {file.size < 1048576
                  ? Math.ceil(file.size / 1024) + " KB"
                  : (file.size / 1048576).toFixed(1) + " MB"}
                {!file.uploadedAt && (
                  <span className="text-amber-700"> · Pending</span>
                )}
                {file.uploadedAt && file.indexStatus === "READY" && (
                  <span className="text-emerald-700"> · Ready</span>
                )}
                {file.indexStatus === "INDEXING" && (
                  <span className="text-primary"> · Indexing…</span>
                )}
              </p>
              {file.uploadedAt &&
                ["FAILED", "NOT_INDEXED"].includes(file.indexStatus) && (
                  <>
                    {file.indexError && (
                      <p className="text-xs text-red-600">{file.indexError}</p>
                    )}
                    <button
                      disabled={indexing}
                      className="text-xs font-medium text-primary underline"
                      onClick={() => index(file.id)}
                    >
                      {file.indexStatus === "FAILED"
                        ? "Retry indexing"
                        : "Index for chat"}
                    </button>
                  </>
                )}
            </div>
            <button
              disabled={!!active}
              aria-label={label + " " + file.name}
              title={label}
              onClick={() => act(file)}
              className="rounded-md p-2 hover:bg-accent"
            >
              <Icon
                size={17}
                className={active === file.id ? "animate-spin" : ""}
              />
            </button>
            <ItemMenu
              name={file.name}
              editLabel="Rename"
              onSelect={(action) => select(file, action === "delete")}
            />
          </li>
        )
      })}
    </ul>
  )
}
