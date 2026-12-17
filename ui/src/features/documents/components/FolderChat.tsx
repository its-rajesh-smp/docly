import { useEffect, useRef, useState } from "react"
import { useMutation } from "@tanstack/react-query"
import { ArrowUp, Files, LoaderCircle } from "lucide-react"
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

export function FolderChat({
  folderId,
  ready,
}: {
  folderId: string
  ready: boolean
}) {
  const [draft, setDraft] = useState("")
  const [history, setHistory] = useState<(Reply & { question: string })[]>([])

  const log = useRef<HTMLDivElement>(null)
  const ask = useMutation({
    mutationFn: async (question: string) => {
      const { data } = await api.post<Reply>(
        "/folders/" + folderId + "/ask",
        { question },
        { timeout: 120000 },
      )
      return data
    },
    onSuccess: (reply, question) => {
      setHistory((previous) => [...previous, { question, ...reply }])
    },
    onError: (_, question) => setDraft(question),
  })

  const empty = !history.length && !ask.isPending
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [history, ask.isPending])

  const bubble =
    "ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-primary-foreground"
  return (
    <section aria-label="Folder chat" className="flex h-full flex-col">
      <div
        ref={log}
        role="log"
        aria-label="Conversation"
        hidden={empty}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto max-w-3xl space-y-8 px-5 py-10 text-[15px] leading-7 [overflow-wrap:anywhere]">
          {history.map(({ question, answer, citations }, index) => (
            <div key={index} className="space-y-3">
              <p className={bubble}>{question}</p>
              <p className="whitespace-pre-wrap">{answer}</p>
              {!!citations.length && (
                <ul aria-label="Sources" className="flex flex-wrap gap-2">
                  {citations.map((source) => (
                    <li
                      key={source.id}
                      className="rounded-md border bg-muted px-2 py-1 text-xs"
                    >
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
                <LoaderCircle className="size-4 animate-spin" /> Searching
                files...
              </p>
            </>
          )}
        </div>
      </div>
      <div
        className={
          empty ? "flex min-h-0 flex-1 flex-col overflow-y-auto" : "shrink-0"
        }
      >
        <div className="mx-auto my-auto w-full max-w-3xl px-5 py-6">
          {empty && (
            <div className="mb-7 text-center">
              <Files className="mx-auto mb-5 size-8 text-muted-foreground" />
              <h2 className="text-2xl font-medium tracking-tight sm:text-3xl">
                {ready
                  ? "What would you like to know?"
                  : "Add files to start a conversation"}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {ready
                  ? "Ask about this folder and check the sources in each reply."
                  : "Upload documents to ask about their text, tables and images."}
              </p>
            </div>
          )}
          {ask.isError && <RequestError error={ask.error} />}
          <form
            className="flex items-end gap-2 rounded-2xl border border-input bg-card p-3 shadow-[0_4px_20px_rgb(0_0_0/0.045)] focus-within:ring-2 focus-within:ring-ring/40"
            onSubmit={(event) => {
              event.preventDefault()
              if (!ready || !draft.trim() || ask.isPending) return
              ask.mutate(draft.trim())
              setDraft("")
            }}
          >
            <textarea
              rows={1}
              className="block max-h-[25dvh] min-h-9 min-w-0 flex-1 resize-none px-2 py-1 text-base outline-none [field-sizing:content] placeholder:text-muted-foreground"
              aria-label="Question"
              placeholder={
                ready ? "Ask about your files..." : "Add a file to begin"
              }
              maxLength={2000}
              value={draft}
              disabled={!ready}
              readOnly={ask.isPending}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault()
                  event.currentTarget.form?.requestSubmit()
                }
              }}
            />

            <button
              aria-label="Send question"
              disabled={!ready || !draft.trim() || ask.isPending}
              className="rounded-full bg-primary p-2 text-primary-foreground disabled:opacity-35"
            >
              <ArrowUp size={19} />
            </button>
          </form>
        </div>
      </div>
    </section>
  )
}
