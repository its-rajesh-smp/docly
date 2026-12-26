import { useState } from "react"
import { Link } from "react-router-dom"
import { FolderClosed, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ItemMenu } from "@/components/ui/ItemMenu"
import { AppHeader } from "@/components/layouts/AppHeader"
import { ItemDialog } from "@/features/folders/components/forms/ItemDialog"
import type { Folder } from "@/features/folders/types/folder"
import { useFolders, useSaveFolder } from "@/features/folders/hooks/useFolders"
import { RequestError } from "@/components/ui/RequestError"
export function FoldersPage() {
  const query = useFolders()
  const folders = query.data ?? []
  const save = useSaveFolder()
  const [dialog, setDialog] = useState<{
    folder?: Folder
    deleting?: boolean
  }>()
  const current = dialog?.folder
  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-6xl px-6 py-12">
        <div className="mb-8 flex items-center justify-between">
          <h1 className="text-2xl font-semibold tracking-tight">My folders</h1>
          <Button onClick={() => setDialog({})}>
            <Plus />
            New folder
          </Button>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {folders.map((folder) => (
            <article
              key={folder.id}
              className="relative flex flex-col rounded-2xl border bg-card text-card-foreground p-5 hover:border-primary/50 hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <FolderClosed className="size-9 fill-violet-100 text-primary" />
                <div className="relative z-10">
                  <ItemMenu
                    name={folder.name}
                    editLabel="Edit"
                    onSelect={(action) =>
                      setDialog({ folder, deleting: action === "delete" })
                    }
                  />
                </div>
              </div>
              <Link
                className="mt-5 break-words font-semibold after:absolute after:inset-0"
                to={"/folders/" + folder.id}
              >
                {folder.name}
              </Link>
              <p className="mt-1 mb-6 break-words text-sm text-muted-foreground">
                {folder.description}
              </p>
              <span className="mt-auto text-xs text-muted-foreground">
                Updated {new Date(folder.updatedAt).toLocaleDateString()}
              </span>
            </article>
          ))}
        </div>
        {query.isPending && <p>Loading folders...</p>}
        {query.isError && (
          <RequestError error={query.error} retry={query.refetch} />
        )}
        {query.isSuccess && !folders.length && (
          <p>Create a folder to start organizing your documents.</p>
        )}
        {dialog && (
          <ItemDialog
            kind="folder"
            name={current?.name}
            description={current?.description}
            deleting={dialog.deleting}
            close={() => setDialog(undefined)}
            submit={(name, description) =>
              save.mutateAsync({
                id: current?.id,
                deleting: dialog.deleting,
                name,
                description,
              })
            }
          />
        )}
      </main>
    </>
  )
}
