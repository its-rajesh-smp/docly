import { useEffect, useRef, useState } from "react"
import Markdown from "react-markdown"
import gfm from "remark-gfm"
import { Dialog, Popover } from "radix-ui"
import {
  Check,
  ChevronDown,
  Copy,
  FileText,
  RotateCcw,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from "lucide-react"
import { api } from "@/lib/api"
import type { Turn, Citation } from "../services/chat"

type Node = { type: string; value?: string; children?: Node[]; url?: string }
function citationLinks() {
  function visit(node: Node) {
    if (node.type === "link" || node.type === "linkReference") return
    if (node.children)
      node.children = node.children.flatMap((child) => {
        if (child.type !== "text") {
          visit(child)
          return [child]
        }
        return (child.value ?? "").split(/(\[\d+\])/g).map((value) =>
          /^\[\d+\]$/.test(value)
            ? {
                type: "link",
                url: "#source-" + value.slice(1, -1),
                children: [{ type: "text", value }],
              }
            : { type: "text", value },
        )
      })
  }
  return visit
}
function SourceInfo({ source }: { source: Citation }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2.5 text-[13px] leading-5">
      <FileText size={16} className="shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">
        {source.fileName}
      </span>
      {source.pageNumber != null && (
        <span className="shrink-0 text-xs text-muted-foreground">
          Page {source.pageNumber}
        </span>
      )}
    </span>
  )
}

function CitationBadge({ source }: { source: Citation }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") setOpen(true)
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setOpen(false)
          }}
          aria-label={[
            "Source " + source.id,
            source.fileName,
            source.pageNumber != null ? "Page " + source.pageNumber : null,
          ]
            .filter(Boolean)
            .join(", ")}
          className="mx-0.5 inline-block rounded-md bg-muted px-1.5 align-super text-[11px] font-semibold leading-4 hover:bg-primary hover:text-primary-foreground data-[state=open]:bg-primary data-[state=open]:text-primary-foreground"
        >
          {source.id}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label="Citation details"
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          side="top"
          sideOffset={6}
          collisionPadding={12}
          className="z-40 max-w-[min(340px,90vw)] rounded-xl border bg-popover px-3 py-2.5 text-popover-foreground shadow-lg"
        >
          <SourceInfo source={source} />
          <Popover.Arrow className="fill-popover" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

function Sources({ citations }: { citations: Citation[] }) {
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label="Show sources"
        className="group data-[state=open]:bg-muted"
      >
        <ChevronDown className="transition-transform group-data-[state=open]:rotate-180" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label="Sources"
          align="start"
          sideOffset={7}
          collisionPadding={12}
          className="z-40 w-[min(390px,92vw)] overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-lg"
        >
          <div className="border-b px-4 py-3 text-sm font-semibold">
            Sources
          </div>
          <ol
            tabIndex={0}
            className="max-h-[min(300px,calc(var(--radix-popover-content-available-height)-52px))] divide-y overflow-y-auto overscroll-contain px-4 outline-none"
          >
            {citations.map((source) => (
              <li key={source.id} className="flex items-center gap-2.5 py-3">
                <span className="min-w-5 rounded-md bg-muted px-1 text-center text-[11px] font-semibold leading-5 text-muted-foreground">
                  {source.id}
                </span>
                <SourceInfo source={source} />
              </li>
            ))}
          </ol>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

export function Answer({
  answer,
  citations = [],
}: {
  answer: string
  citations?: Citation[]
}) {
  return (
    <>
      <div className="chat-markdown">
        <Markdown
          remarkPlugins={[gfm, citationLinks]}
          skipHtml
          components={{
            img: () => null,
            a: ({ href, children }) => {
              const source = citations.find((s) => href === "#source-" + s.id)
              if (source) return <CitationBadge source={source} />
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
    </>
  )
}

export function Actions({
  turn,
  folderId,
  retry,
  rate,
  disabled,
}: {
  turn: Turn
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
      turn.answer.replace(/\[\d+\]|[*`#]/g, ""),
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
            await navigator.clipboard.writeText(turn.answer)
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
            disabled={disabled || turn.rating !== undefined}
            aria-pressed={turn.rating === v}
            onClick={() => {
              setFailed(false)
              setPositive(v)
            }}
          >
            {v ? <ThumbsUp /> : <ThumbsDown />}
          </button>
        )
      })}
      {!!turn.citations.length && <Sources citations={turn.citations} />}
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
        {error || (turn.rating !== undefined ? "Feedback saved" : "")}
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
                    turnId: turn.id,
                    positive,
                    details,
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
                Docly will save your question, this answer, your rating and any
                details you provide.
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
