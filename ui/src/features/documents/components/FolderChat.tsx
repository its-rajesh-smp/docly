import type { Transcript } from "../services/chat"
import { useEffect, useRef, useState } from "react"
import {
  ArrowUp,
  Files,
  Info,
  Pencil,
  LoaderCircle,
  Square,
} from "lucide-react"
import { Popover } from "radix-ui"
import { useFolderChat } from "../hooks/useFolderChat"
import { Answer, Actions } from "./ChatAnswer"
export function FolderChat({
  folderId,
  thread,
  save,
  ready,
}: {
  thread?: Transcript
  save: (thread: Transcript) => void
  folderId: string
  ready: boolean
}) {
  const { history, draft, setDraft, pending, error, send, stop, rate } =
    useFolderChat(folderId, thread, save)
  const [edit, setEdit] = useState<{ id: string; text: string }>()
  const editing =
    !!edit && history.some((turn) => turn.id === edit.id) && !pending
  const empty = !history.length && !pending
  const log = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  useEffect(() => {
    if (log.current && follow.current)
      log.current.scrollTop = log.current.scrollHeight
  }, [history, pending])
  const bubble =
    "whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-primary-foreground"
  return (
    <section aria-label="Folder chat" className="flex h-full flex-col">
      <div
        ref={log}
        onScroll={(event) => {
          const el = event.currentTarget
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 64
        }}
        role="log"
        aria-label="Conversation"
        hidden={empty}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto max-w-3xl space-y-8 px-5 py-10 text-[15px] leading-7 [overflow-wrap:anywhere]">
          {(pending
            ? [...history.slice(0, pending.index), pending]
            : history
          ).map((turn, index) => (
            <div key={index} className="space-y-3">
              {editing && edit && "id" in turn && edit.id === turn.id ? (
                <form
                  className="ml-auto flex max-w-full flex-col items-end sm:max-w-[90%]"
                  onSubmit={(event) => {
                    event.preventDefault()
                    if (!edit.text.trim() || edit.text.trim() === turn.question)
                      return
                    follow.current = true
                    setEdit(undefined)
                    void send(index, edit.text)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      event.stopPropagation()
                      setEdit(undefined)
                    }
                  }}
                >
                  <textarea
                    autoFocus
                    aria-label="Edit message"
                    rows={1}
                    maxLength={2000}
                    className="block max-h-[42dvh] min-h-12 min-w-[min(100%,14rem)] max-w-full resize-none rounded-2xl border border-input bg-background px-4 py-3 text-base leading-6 shadow-sm outline-none transition-shadow focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 sm:text-[15px] [field-sizing:content]"
                    value={edit.text}
                    onChange={(event) =>
                      setEdit({ ...edit, text: event.target.value })
                    }
                  />
                  {index < history.length - 1 && (
                    <p className="mt-2 text-right text-xs text-muted-foreground">
                      Saving will remove all later messages.
                    </p>
                  )}
                  <div className="mt-2 flex items-center gap-2 text-[13px] leading-5">
                    <Popover.Root>
                      <Popover.Trigger
                        type="button"
                        aria-label="About editing"
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Info size={16} />
                      </Popover.Trigger>
                      <Popover.Portal>
                        <Popover.Content
                          aria-label="About editing"
                          side="top"
                          sideOffset={6}
                          collisionPadding={12}
                          className="z-40 w-64 max-w-[90vw] rounded-xl border bg-popover px-4 py-3 text-sm leading-5 text-popover-foreground shadow-lg"
                        >
                          Saving sends this as your latest message and restarts
                          from here.
                        </Popover.Content>
                      </Popover.Portal>
                    </Popover.Root>
                    <button
                      type="button"
                      className="rounded-lg px-2.5 py-1 hover:bg-muted"
                      onClick={() => setEdit(undefined)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={
                        !edit.text.trim() || edit.text.trim() === turn.question
                      }
                      className="rounded-lg bg-primary px-2.5 py-1 font-medium text-primary-foreground hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground"
                    >
                      Save
                    </button>
                  </div>
                </form>
              ) : (
                <div className="group/message ml-auto w-fit max-w-[90%]">
                  <p className={bubble}>
                    {pending?.index === index
                      ? pending.question
                      : turn.question}
                  </p>
                  {!pending && !editing && "id" in turn && (
                    <div className="mt-1 flex justify-end transition-opacity [@media(hover:hover)]:opacity-0 group-hover/message:opacity-100 group-focus-within/message:opacity-100">
                      <button
                        type="button"
                        aria-label="Edit message"
                        title="Edit message"
                        onClick={() =>
                          setEdit({ id: turn.id, text: turn.question })
                        }
                        className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Pencil size={15} />
                      </button>
                    </div>
                  )}
                </div>
              )}
              {pending?.index === index ? (
                pending.status ? (
                  <p
                    role="status"
                    className="flex items-center gap-2 text-sm text-muted-foreground"
                  >
                    <LoaderCircle className="size-4 animate-spin" />
                    {pending.status}...
                  </p>
                ) : (
                  <Answer answer={pending.text} />
                )
              ) : (
                "answer" in turn && (
                  <>
                    {turn.outdated && (
                      <p className="rounded-lg border bg-muted px-3 py-2 text-xs text-muted-foreground">
                        <strong>Outdated source</strong> ? This answer uses an
                        older document version and is excluded from chat memory.
                      </p>
                    )}
                    <Answer {...turn} />
                    <Actions
                      folderId={folderId}
                      turn={turn}
                      disabled={!!pending || editing}
                      retry={
                        !pending && index === history.length - 1
                          ? () => {
                              follow.current = false
                              void send(index)
                            }
                          : undefined
                      }
                      rate={(v) => rate(index, v)}
                    />
                  </>
                )
              )}
            </div>
          ))}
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
                {ready ? "What would you like to know?" : "How can I help?"}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {ready
                  ? "Ask about this folder and check the sources in each reply."
                  : "Ask what I can do, or add files in the sidebar to get started."}
              </p>
            </div>
          )}
          {error && (
            <p role="alert" className="mb-2 text-sm text-destructive">
              {error}
            </p>
          )}
          <form
            className="flex items-end gap-2 rounded-2xl border border-input bg-card p-3 shadow-[0_4px_20px_rgb(0_0_0/0.045)] focus-within:ring-2 focus-within:ring-ring/40"
            onSubmit={(event) => {
              event.preventDefault()
              if (editing || !draft.trim() || !!pending) return
              follow.current = true
              void send()
            }}
          >
            <textarea
              rows={1}
              className="block max-h-[25dvh] min-h-9 min-w-0 flex-1 resize-none px-2 py-1 text-base outline-none [field-sizing:content] placeholder:text-muted-foreground"
              aria-label="Question"
              placeholder={ready ? "Ask about your files..." : "Ask Docly..."}
              maxLength={2000}
              value={draft}

              readOnly={!!pending || editing}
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

            {pending ? (
              <button
                type="button"
                aria-label="Stop response"
                onClick={(event) => {
                  event.preventDefault()
                  stop()
                }}
                className="rounded-full bg-primary p-2 text-primary-foreground"
              >
                <Square size={19} />
              </button>
            ) : (
              <button
                aria-label="Send question"
                disabled={editing || !draft.trim() || !!pending}
                className="rounded-full bg-primary p-2 text-primary-foreground disabled:opacity-35"
              >
                <ArrowUp size={19} />
              </button>
            )}
          </form>
        </div>
      </div>
    </section>
  )
}
