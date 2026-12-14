import { Navigate, useParams } from "react-router-dom"
import { AppHeader } from "@/components/layouts/AppHeader"
import { DocumentsPanel } from "@/features/documents/components/DocumentsPanel"
import { ChatPanel } from "@/features/chat/components/ChatPanel"
import { useDrive } from "@/features/folders/stores/drive"
export function WorkspacePage() {
  const { id } = useParams()
  const folder = useDrive((s) => s.folders.find((f) => f.id === id))
  if (!folder) return <Navigate replace to="/folders" />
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
