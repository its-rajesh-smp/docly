import { useState, useEffect } from "react"
import { PanelLeftClose, PanelLeftOpen } from "lucide-react"
import { ChatWorkspace } from "@/features/documents/components/ChatWorkspace"
import { useFileList } from "@/features/documents/hooks/useFiles"
import { useParams } from "react-router-dom"
import { AppHeader } from "@/components/layouts/AppHeader"
import { DocumentsPanel } from "@/features/documents/components/DocumentsPanel"
import { useFolder } from "@/features/folders/hooks/useFolders"
import { RequestError } from "@/components/ui/RequestError"
export function WorkspacePage() {
  const [open, setOpen] = useState(
    () => window.matchMedia("(min-width: 768px)").matches,
  )
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)")
    function resize() {
      setOpen(desktop.matches)
    }
    desktop.addEventListener("change", resize)
    return () => desktop.removeEventListener("change", resize)
  }, [])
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
      <AppHeader name={folder.name}>
        <button
          aria-expanded={open}
          aria-controls="files-panel"
          title={open ? "Hide files" : "Show files"}
          aria-label={open ? "Hide files" : "Show files"}
          onClick={() => setOpen(!open)}
          className="rounded-lg p-2 hover:bg-muted"
        >
          {open ? <PanelLeftClose size={19} /> : <PanelLeftOpen size={19} />}
        </button>
      </AppHeader>
      <main
        className="flex min-h-0 flex-1"
        onKeyDown={(event) => {
          if (event.key === "Escape" && !event.defaultPrevented) setOpen(false)
        }}
      >
        <aside
          hidden={!open}
          id="files-panel"
          aria-label="Folder files"
          className="w-full shrink-0 overflow-y-auto border-r bg-sidebar px-5 py-6 md:w-[clamp(320px,26vw,392px)]"
        >
          <DocumentsPanel folder={folder} files={files} />
          <button
            onClick={() => setOpen(false)}
            className="mt-5 w-full rounded-lg bg-primary py-3 text-sm font-medium text-primary-foreground md:hidden"
          >
            Back to chat
          </button>
        </aside>
        <div
          className={open ? "hidden min-w-0 flex-1 md:block" : "min-w-0 flex-1"}
        >
          <ChatWorkspace
            folderId={folder.id}
            ready={!!files.data?.some((file) => file.uploadedAt)}
          />
        </div>
      </main>
    </div>
  )
}
