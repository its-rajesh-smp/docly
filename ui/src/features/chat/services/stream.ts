import { api } from "@/lib/api"
import { z } from "zod"

const source = z.object({
  fileId: z.string(),
  name: z.string(),
  locator: z.string(),
  content: z.string(),
})
export type Source = z.infer<typeof source>
const message = z.union([
  z.object({ sources: z.array(source) }),
  z.object({ text: z.string() }),
  z.object({ error: z.string() }),
  z.object({ done: z.literal(true) }),
])

/** POST keeps the question out of the URL and supports the API bearer header. */
export async function streamAnswer(
  folderId: string,
  question: string,
  signal: AbortSignal,
  receive: (event: { text: string } | { sources: Source[] }) => void,
) {
  const { data, status } = await api.post<ReadableStream<Uint8Array>>(
    "/folders/" + folderId + "/chat",
    { question },
    {
      adapter: "fetch",
      responseType: "stream",
      timeout: 0,
      signal,
      headers: { Accept: "text/event-stream" },
      validateStatus: (code) => code === 200 || code === 409,
    },
  )
  if (status === 409) throw new Error((await new Response(data).json()).message)
  const reader = data.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) throw new Error("Answer interrupted. Please try again.")
      buffer += decoder.decode(value, { stream: true })
      const frames = buffer.split(/\r?\n\r?\n/)
      buffer = frames.pop() ?? ""
      for (const frame of frames) {
        if (!frame.startsWith("data:")) continue
        const event = message.parse(JSON.parse(frame.slice(5)))
        if ("done" in event) return
        if ("error" in event) throw new Error(event.error)
        receive(event)
      }
    }
  } finally {
    await reader.cancel()
  }
}
