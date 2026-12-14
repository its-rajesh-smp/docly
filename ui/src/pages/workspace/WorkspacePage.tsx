import { FolderChat } from '@/features/documents/components/FolderChat'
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
      <main className="mx-auto grid w-full max-w-7xl items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] px-5 py-8 sm:px-8">
        <DocumentsPanel folder={folder} files={files} />
        <FolderChat folderId={folder.id} ready={!!files.data?.some(file => file.uploadedAt)} />
      </main>
    </div>
  )
}

