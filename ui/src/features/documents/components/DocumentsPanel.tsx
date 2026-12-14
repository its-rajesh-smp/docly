import { useState } from "react"
import type { Folder, DriveFile } from "@/features/folders/types/folder"
import { useDrive } from "@/features/folders/stores/drive"
import { ItemDialog } from "@/features/folders/components/forms/ItemDialog"
import { DocumentList } from "./ui/DocumentList"
import { UploadDropzone } from "./ui/UploadDropzone"
export function DocumentsPanel({ folder }: { folder: Folder }) {
  const save = useDrive((s) => s.save)
  const [dialog, setDialog] = useState<{ file: DriveFile; deleting: boolean }>()
  const update = (files: DriveFile[]) => save({ ...folder, files })
  function add(list: FileList) {
    update([
      ...folder.files,
      ...Array.from(list, (file) => ({
        id: crypto.randomUUID(),
        name: file.name,
        size: Math.ceil(file.size / 1024) + " KB",
      })),
    ])
  }
  return (
    <aside className="border-b bg-zinc-50/70 p-5 md:border-r md:border-b-0 lg:p-7">
      <h2 className="text-lg font-semibold">Files ({folder.files.length})</h2>
      <UploadDropzone add={add} />
      <DocumentList
        files={folder.files}
        select={(file, deleting) => setDialog({ file, deleting })}
      />
      {dialog && (
        <ItemDialog
          kind="file"
          name={dialog.file.name}
          deleting={dialog.deleting}
          close={() => setDialog(undefined)}
          submit={(name) =>
            update(
              folder.files.flatMap((file) =>
                file.id !== dialog.file.id
                  ? [file]
                  : dialog.deleting
                    ? []
                    : [{ ...file, name }],
              ),
            )
          }
        />
      )}
    </aside>
  )
}
