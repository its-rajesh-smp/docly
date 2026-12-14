import { useState } from "react"
import { RequestError } from "@/components/ui/RequestError"
import { ItemDialog } from "@/features/folders/components/forms/ItemDialog"
import type { Folder } from "@/features/folders/types/folder"
import { useFiles, useUploads } from "../hooks/useFiles"
import type { DriveFile } from "../types/file"
import { DocumentList } from "./ui/DocumentList"
import { UploadDropzone } from "./ui/UploadDropzone"

export function DocumentsPanel({ folder }: { folder: Folder }) {
  const { files, save, action } = useFiles(folder.id)
  const { batch, progress } = useUploads(folder.id)
  const [dialog, setDialog] = useState<{ file: DriveFile; deleting: boolean }>()
  return (
    <aside className="border-b bg-zinc-50/70 p-5 md:border-r md:border-b-0 lg:p-7">
      <h2 className="text-lg font-semibold">
        Files {files.data && "(" + files.data.length + ")"}
      </h2>
      <UploadDropzone
        busy={batch.isPending}
        progress={progress}
        add={(items) => {
          action.reset()
          batch.mutate(items)
        }}
      />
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
      <DocumentList
        files={files.data ?? []}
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
    </aside>
  )
}
