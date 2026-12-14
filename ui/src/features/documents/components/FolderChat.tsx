import { useEffect, useRef, useState } from "react"
import { useMutation } from "@tanstack/react-query"
import { ArrowUp, MessageSquareText, LoaderCircle } from "lucide-react"
import { api } from "@/lib/api"
import { RequestError } from "@/components/ui/RequestError"

type Reply = {
  answer: string
  citations: {
    id: number
    fileName: string
    kind: string
    pageNumber: number | null
  }[]
}

export function FolderChat({ folderId, ready }: { folderId: string; ready: boolean }) {
  const [draft, setDraft] = useState("")
  const [history, setHistory] = useState<(Reply & { question: string })[]>([])
  const log = useRef<HTMLDivElement>(null)
  const ask = useMutation({
    mutationFn: async (question: string) => {
      const { data } = await api.post<Reply>(
        "/folders/" + folderId + "/ask", { question }, { timeout: 120000 },
      )
      return data
    },
    onSuccess: (reply, question) => {
      setHistory(previous => [...previous, { question, ...reply }])
    },
    onError: (_, question) => setDraft(question),
  })

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [history, ask.isPending])

  const bubble = "ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-primary-foreground"
  return (
    <section className="min-w-0 lg:sticky lg:top-6">
      <h2 className="text-lg font-semibold">Chat with files</h2>
      <div className="mt-5 flex h-[65dvh] min-h-96 flex-col rounded-xl border bg-card shadow-sm">
        <div ref={log} role="log" aria-label="Folder chat" className="flex-1 space-y-6 overflow-y-auto p-5 text-sm leading-relaxed [overflow-wrap:anywhere]">
          {!history.length && !ask.isPending && (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
              <MessageSquareText className="size-10 rounded-xl bg-accent p-2 text-primary" />
              <p className="font-medium">Ask about this folder</p>
              <p className="max-w-xs text-muted-foreground">
                {ready ? "Ask a question about the text, tables or images in your files." : "Upload or verify a file to start chatting."}
              </p>
            </div>
          )}
          {history.map(({ question, answer, citations }, index) => (
            <div key={index} className="space-y-3">
              <p className={bubble}>{question}</p>
              <p className="whitespace-pre-wrap">{answer}</p>
              {!!citations.length && (
                <ul aria-label="Sources" className="flex flex-wrap gap-2">
                  {citations.map(source => (
                    <li key={source.id} className="rounded-md border bg-muted px-2 py-1 text-xs">
                      [{source.id}] {source.fileName} &middot; {source.kind}
                      {source.pageNumber && " / p. " + source.pageNumber}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
          {ask.isPending && (
            <>
              <p className={bubble}>{ask.variables}</p>
              <p className="flex items-center gap-2 text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin" /> Searching files...
              </p>
            </>
          )}
        </div>
        {ask.isError && <div className="px-4"><RequestError error={ask.error} /></div>}
        <form className="m-3 flex items-center gap-2 rounded-xl border p-2 focus-within:ring-2 focus-within:ring-primary"
          onSubmit={event => {
            event.preventDefault()
            if (!ready || !draft.trim() || ask.isPending) return
            ask.mutate(draft.trim())
            setDraft("")
          }}>
          <input className="min-w-0 flex-1 px-2 text-sm outline-none" aria-label="Question"
            placeholder="Ask a question..." maxLength={2000} value={draft}
            disabled={!ready} readOnly={ask.isPending}
            onChange={event => setDraft(event.target.value)} />
          <button aria-label="Send question" disabled={!ready || !draft.trim() || ask.isPending}
            className="rounded-lg bg-primary p-2 text-primary-foreground disabled:opacity-40">
            <ArrowUp className="size-5" />
          </button>
        </form>
      </div>
    </section>
  )
}
