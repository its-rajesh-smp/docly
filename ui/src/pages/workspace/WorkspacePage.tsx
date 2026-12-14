import { useFileList } from "@/features/documents/hooks/useFiles"
import { useParams } from "react-router-dom"
import { AppHeader } from "@/components/layouts/AppHeader"
import { DocumentsPanel } from "@/features/documents/components/DocumentsPanel"
import { useFolder } from "@/features/folders/hooks/useFolders"
import { RequestError } from "@/components/ui/RequestError"
export function WorkspacePage() {
  const { id } = useParams()
  const query = useFolder(id!)
  const folder = query.data
  const files = useFileList(id!)
  if (!folder)
    return (
      <>
        <AppHeader />
        <main className="p-8">
          {query.isError ? (
            <RequestError error={query.error} retry={query.refetch} />
          ) : (
            "Opening folder..."
          )}
        </main>
      </>
    )
  return (
    <div key={id} className="flex min-h-dvh flex-col">
      <AppHeader name={folder.name} />
      <main className="mx-auto w-full max-w-4xl px-5 py-8 sm:px-8">
        <DocumentsPanel folder={folder} files={files} />
      </main>
    </div>
  )
}
