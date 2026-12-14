import { useMutation } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { streamAnswer, type Source } from "../services/stream"

export function useChat(folderId: string) {
  const [answer, setAnswer] = useState("")
  const [sources, setSources] = useState<Source[]>([])
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  const chat = useMutation({
    mutationFn: async (question: string) => {
      active.current?.abort()
      const controller = new AbortController()
      active.current = controller
      setAnswer("")
      setSources([])
      try {
        await streamAnswer(folderId, question, controller.signal, (event) => {
          if ("text" in event) setAnswer((text) => text + event.text)
          else setSources(event.sources)
        })
      } catch (error) {
        if (!controller.signal.aborted) throw error
      }
    },
  })
  return {
    chat,
    answer,
    sources,
    stop: () => {
      active.current?.abort()
      chat.reset()
      setAnswer("")
      setSources([])
    },
  }
}
