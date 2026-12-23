import { useEffect, useRef, useState } from "react"
import Markdown from "react-markdown"
import gfm from "remark-gfm"
import { Dialog } from "radix-ui"
import {
  Check,
  Copy,
  RotateCcw,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from "lucide-react"
import { api } from "@/lib/api"
import type { ChatMessage } from "../services/chat"

export function Answer({ answer }: { answer: string }) {
  return (
    <div className="chat-markdown">
      <Markdown
        remarkPlugins={[gfm]}
        skipHtml
        components={{
          img: () => null,
          a: ({ href, children }) => {
            if (!href?.match(/^https?:\/\//)) return <>{children}</>
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                {children}
              </a>
            )
          },
        }}
      >
        {answer}
      </Markdown>
    </div>
  )
}

export function Actions({
  message,
  folderId,
  retry,
  rate,
  disabled,
}: {
  message: ChatMessage
  folderId: string
  retry?: () => void
  rate: (positive: boolean) => void
  disabled: boolean
}) {
  const [positive, setPositive] = useState<boolean>()
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)
  const [copied, setCopied] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [error, setError] = useState("")
  const voice = useRef<SpeechSynthesisUtterance | null>(null)
  useEffect(
    () => () => {
      if (voice.current) window.speechSynthesis.cancel()
    },
    [],
  )
  function read() {
    window.speechSynthesis.cancel()
    if (speaking) {
      setSpeaking(false)
      voice.current = null
      return
    }
    const utterance = new SpeechSynthesisUtterance(
      message.body.replace(/[*`#]/g, ""),
    )
    voice.current = utterance
    utterance.onend = utterance.onerror = () => {
      if (voice.current === utterance) {
        voice.current = null
        setSpeaking(false)
      }
    }
    setSpeaking(true)
    window.speechSynthesis.speak(utterance)
  }
  return (
    <div className="chat-actions flex items-center gap-0.5 text-muted-foreground">
      <button
        aria-label="Copy answer"
        title="Copy answer"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(message.body)
            setCopied(true)
            setTimeout(() => setCopied(false), 1800)
          } catch {
            setError("Copy failed")
          }
        }}
      >
        {copied ? <Check /> : <Copy />}
      </button>
      {"speechSynthesis" in window && (
        <button
          aria-label={speaking ? "Stop reading" : "Read aloud"}
          title={speaking ? "Stop reading" : "Read aloud"}
          onClick={read}
        >
          {speaking ? <Square /> : <Volume2 />}
        </button>
      )}
      {[true, false].map((v) => {
        const title = v ? "Positive feedback" : "Negative feedback"
        return (
          <button
            key={title}
            title={title}
            aria-label={title}
            disabled={disabled || message.rating !== undefined}
            aria-pressed={message.rating === v}
            onClick={() => {
              setFailed(false)
              setPositive(v)
            }}
          >
            {v ? <ThumbsUp /> : <ThumbsDown />}
          </button>
        )
      })}
      {retry && (
        <button
          disabled={disabled}
          aria-label="Regenerate answer"
          title="Regenerate answer"
          onClick={retry}
        >
          <RotateCcw />
        </button>
      )}
      <span role="status" className="text-xs">
        {error || (message.rating !== undefined ? "Feedback saved" : "")}
      </span>
      <Dialog.Root
        open={positive !== undefined}
        onOpenChange={(open) => {
          if (!open && !sending) setPositive(undefined)
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[min(480px,92vw)] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-2xl border bg-card p-6 text-card-foreground shadow-xl">
            <Dialog.Title className="text-lg font-semibold">
              Give {positive ? "positive" : "negative"} feedback
            </Dialog.Title>
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                if (positive === undefined || sending) return
                const details = new FormData(e.currentTarget).get("details")
                setSending(true)
                try {
                  await api.post("/folders/" + folderId + "/chat/feedback", {
                    messageId: message.id,
                    isPositive: positive,
                    feedback: details,
                  })
                  rate(positive)
                  setPositive(undefined)
                } catch {
                  setFailed(true)
                } finally {
                  setSending(false)
                }
              }}
            >
              <label className="mt-5 block text-sm">
                Details (optional)
                <textarea
                  name="details"
                  maxLength={2000}
                  rows={4}
                  placeholder={
                    positive ? "What worked well?" : "What could be improved?"
                  }
                  className="field mt-2"
                />
              </label>
              <Dialog.Description className="mt-3 text-xs leading-relaxed text-muted-foreground">
                Docly will save your rating and any written feedback with this
                reply.
              </Dialog.Description>
              {failed && (
                <p role="alert" className="text-sm text-destructive">
                  Could not save feedback. Try again.
                </p>
              )}
              <div className="mt-6 flex justify-end gap-2 text-sm">
                <Dialog.Close
                  disabled={sending}
                  type="button"
                  className="rounded-lg bg-muted px-4 py-2"
                >
                  Cancel
                </Dialog.Close>
                <button
                  disabled={sending}
                  className="rounded-lg bg-primary px-4 py-2 text-primary-foreground"
                >
                  {sending ? "Saving…" : "Submit"}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
