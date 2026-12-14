import { useParams } from "react-router-dom"
import { AppHeader } from "@/components/layouts/AppHeader"
import { DocumentsPanel } from "@/features/documents/components/DocumentsPanel"
import { ChatPanel } from "@/features/chat/components/ChatPanel"
import { useFolder } from "@/features/folders/hooks/useFolders"
import { RequestError } from "@/components/ui/RequestError"
export function WorkspacePage() {
  const { id } = useParams()
  const query = useFolder(id!)
  const folder = query.data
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
      <main className="grid flex-1 md:h-[calc(100dvh-4.25rem)] md:flex-none md:grid-cols-[clamp(320px,28vw,410px)_1fr] md:[&>*]:overflow-auto">
        <DocumentsPanel folder={folder} />
        <ChatPanel />
      </main>
    </div>
  )
}
