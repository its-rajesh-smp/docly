import { MessageSquareText } from "lucide-react"
import { PaperStack } from "./ui/PaperStack"
export function ChatPanel() {
  return (
    <section className="flex min-h-80 flex-col px-5 py-6 lg:px-9">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <MessageSquareText size={20} />
        Chat
      </h2>
      <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
        <PaperStack />
        <h3 className="mt-5 text-2xl font-semibold tracking-tight">
          Document chat is coming soon
        </h3>
        <p className="mt-3 text-muted-foreground">
          For now, you can upload and manage files in this folder.
        </p>
      </div>
    </section>
  )
}
