import { createParser } from "eventsource-parser"
import { api } from "@/lib/api"

export type Citation = {
  id: number
  fileName: string
  kind: string
  pageNumber: number | null
}
export type Thread = { id: string; name: string; revision: number }
export type Transcript = Thread & { turns: Turn[] }
export type Turn = {
  id: string
  question: string
  answer: string
  citations: Citation[]
  outdated?: boolean
  rating?: boolean
}

export async function streamChat(
  folderId: string,
  question: string,
  thread: Transcript | undefined,
  replacement: { editId: string } | { regenerateId: string } | undefined,
  signal: AbortSignal,
  update: (status: string, text: string) => void,
) {
  const response = await api.post<ReadableStream<Uint8Array<ArrayBuffer>>>(
    "/folders/" + folderId + "/chat",
    {
      question,
      threadId: thread?.id,
      revision: thread?.revision,
      ...replacement,
    },
    {
      adapter: "fetch",
      responseType: "stream",
      timeout: 0,
      signal,
      headers: { Accept: "text/event-stream" },
    },
  )
  let result: (Turn & { threadId: string; revision: number }) | undefined
  let text = ""
  const parser = createParser({
    onEvent({ event, data }) {
      const value = JSON.parse(data)
      if (event === "status") {
        text = ""
        update(value, "")
      }
      if (event === "delta") {
        text += value
        update("", text)
      }
      if (event === "done") result = value
      if (event === "error") throw new Error(value)
    },
  })
  const reader = response.data.pipeThrough(new TextDecoderStream()).getReader()
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      parser.feed(value)
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  if (!result) throw new Error("Incomplete chat response")
  return result
}
