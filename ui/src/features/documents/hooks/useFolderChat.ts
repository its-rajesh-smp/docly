import { useEffect, useRef, useState } from "react"
import { streamChat, type Transcript } from "../services/chat"

export function useFolderChat(
  folderId: string,
  thread: Transcript | undefined,
  save: (thread: Transcript) => void,
) {
  const history = thread?.messages ?? []
  const [draft, setDraft] = useState("")
  const [error, setError] = useState("")
  const [pending, setPending] = useState<{
    index: number
    question: string
    text: string
    status: string
  }>()
  const active = useRef<AbortController | null>(null)
  useEffect(
    () => () => {
      active.current?.abort()
      active.current = null
    },
    [],
  )
  async function send(target = history.length, edited?: string) {
    // Retrying an AI message shows its question while the new response streams.
    const index = history[target]?.role === "AI" ? target - 1 : target
    const retry = index < history.length
    const question = retry
      ? (edited ?? history[index].body).trim()
      : draft.trim()
    if (!question || active.current) return
    const controller = new AbortController()
    active.current = controller
    if (!retry) setDraft("")
    setError("")
    const update = (status: string, text: string) => {
      if (active.current === controller)
        setPending({ question, index, status, text })
    }
    update("Thinking", "")
    try {
      const result = await streamChat(
        folderId,
        question,
        thread,
        retry
          ? edited !== undefined
            ? { editId: history[index].id }
            : { regenerateId: history[target].id }
          : undefined,
        controller.signal,
        update,
      )
      if (!controller.signal.aborted)
        save({
          id: result.threadId,
          title: thread?.title ?? question.slice(0, 70),
          messages: [...history.slice(0, index), ...result.messages],
        })
    } catch {
      if (active.current !== controller) return
      if (!retry) setDraft(question)
      if (!controller.signal.aborted)
        setError("Could not finish the response. Please try again.")
    } finally {
      if (active.current === controller) {
        active.current = null
        setPending(undefined)
      }
    }
  }
  return {
    history,
    draft,
    setDraft,
    pending,
    error,
    send,
    stop: () => {
      active.current?.abort()
      active.current = null
      if (pending?.index === history.length) setDraft(pending.question)
      setPending(undefined)
    },
    rate: (index: number, rating: boolean) =>
      thread &&
      save({
        ...thread,
        messages: history.map((message, i) =>
          i === index ? { ...message, rating } : message,
        ),
      }),
  }
}
