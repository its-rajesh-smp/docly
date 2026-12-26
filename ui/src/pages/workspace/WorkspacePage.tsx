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
    <div key={id} className="flex h-dvh overflow-hidden flex-col">
      <AppHeader name={folder.name} />
      <main className="min-h-0 flex-1 overflow-y-auto bg-sidebar">
        <div className="mx-auto max-w-4xl px-5 py-6 md:px-8 md:py-10">
          <DocumentsPanel folder={folder} files={files} />
        </div>
      </main>
    </div>
  )
}
