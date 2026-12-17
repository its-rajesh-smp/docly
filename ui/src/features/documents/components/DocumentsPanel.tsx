import { Search } from "lucide-react"
import { useRef, useState } from "react"
import { RequestError } from "@/components/ui/RequestError"
import { ItemDialog } from "@/features/folders/components/forms/ItemDialog"
import type { Folder } from "@/features/folders/types/folder"
import { useFiles, useUploads, type useFileList } from "../hooks/useFiles"
import type { DriveFile } from "../types/file"
import { DocumentList } from "./ui/DocumentList"
import { UploadDropzone } from "./ui/UploadDropzone"

export function DocumentsPanel({
  folder,
  files,
}: {
  folder: Folder
  files: ReturnType<typeof useFileList>
}) {
  const { save, action } = useFiles(folder.id)
  const { batch, progress } = useUploads(folder.id)
  const picker = useRef<HTMLInputElement>(null)
  const replacement = useRef<DriveFile | null>(null)
  const [search, setSearch] = useState("")
  const query = search.trim().toLowerCase()
  const visibleFiles = (files.data ?? []).filter((file) =>
    file.name.toLowerCase().includes(query),
  )
  const [dialog, setDialog] = useState<{ file: DriveFile; deleting: boolean }>()
  return (
    <section>
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        Files{" "}
        {files.data && (
          <span className="text-xs font-medium text-muted-foreground">
            {files.data.length}
          </span>
        )}
      </h2>
      <UploadDropzone
        busy={batch.isPending}
        progress={progress}
        add={(items) => {
          action.reset()
          batch.mutate({ files: items })
        }}
      />
      <p className="mt-2 text-xs text-muted-foreground">
        Upload a file with the same name to add a new version.
      </p>
      {batch.isError && (
        <div className="whitespace-pre-line break-words">
          <RequestError error={batch.error} />
        </div>
      )}
      {action.isError && <RequestError error={action.error} />}
      {files.isPending && <p className="mt-4 text-sm">Loading files...</p>}
      {files.isError && (
        <RequestError error={files.error} retry={files.refetch} />
      )}
      {files.data?.length === 0 && (
        <p className="mt-6 text-center text-sm text-muted-foreground">
          No files in this folder yet.
        </p>
      )}
      {!!files.data?.length && (
        <>
          <label className="mt-5 flex items-center gap-2 rounded-lg border bg-card px-3 py-2 focus-within:ring-2 focus-within:ring-ring">
            <Search size={16} className="text-muted-foreground" />
            <input
              type="search"
              aria-label="Search files by name"
              placeholder="Search files by name"
              className="min-w-0 flex-1 text-sm outline-none"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && search) {
                  event.stopPropagation()
                  setSearch("")
                }
              }}
            />
          </label>
          {!visibleFiles.length && (
            <p
              role="status"
              className="mt-5 text-center text-sm text-muted-foreground"
            >
              No matching files
            </p>
          )}
        </>
      )}
      <input
        hidden
        type="file"
        ref={picker}
        aria-label="Choose new version"
        onChange={(event) => {
          const file = event.target.files?.[0]
          const target = replacement.current
          event.target.value = ""
          if (file && target) batch.mutate({ files: [file], target })
        }}
      />
      <DocumentList
        replace={
          batch.isPending
            ? undefined
            : (file) => {
                replacement.current = file
                if (picker.current) {
                  picker.current.accept = file.contentType
                  picker.current.click()
                }
              }
        }
        files={visibleFiles}
        active={action.isPending ? action.variables.id : undefined}
        act={(file) => {
          if (!batch.isPending) batch.reset()
          action.mutate(file)
        }}
        select={(file, deleting) => setDialog({ file, deleting })}
      />
      {dialog && (
        <ItemDialog
          kind="file"
          pendingFile={!dialog.file.uploadedAt}
          name={dialog.file.name}
          deleting={dialog.deleting}
          close={() => setDialog(undefined)}
          submit={async (name) => {
            await save.mutateAsync({
              name,
              id: dialog.file.id,
              deleting: dialog.deleting,
            })
            action.reset()
            if (!batch.isPending) batch.reset()
          }}
        />
      )}
    </section>
  )
}
