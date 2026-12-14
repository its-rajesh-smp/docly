import { MessageSquareText, LoaderCircle, Square } from "lucide-react"
import { RequestError } from "@/components/ui/RequestError"
import { ChatWelcome } from "./ui/ChatWelcome"
import { Answer } from "./ui/Answer"
import { ChatComposer } from "./forms/ChatComposer"
import { useChat } from "../hooks/useChat"

export function ChatPanel({ folderId }: { folderId: string }) {
  const { chat, answer, sources, stop } = useChat(folderId)
  return (
    <section className="flex h-[80dvh] min-w-0 flex-col gap-4 px-5 py-6 md:h-full lg:px-9">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <MessageSquareText size={20} />
          Chat
        </h2>
        {!chat.isIdle && (
          <button
            onClick={stop}
            className="flex items-center gap-2 text-sm text-muted-foreground"
          >
            {chat.isPending ? (
              <>
                <Square size={14} />
                Stop
              </>
            ) : (
              "Clear"
            )}
          </button>
        )}
      </div>
      <div
        key={chat.submittedAt}
        className="flex min-h-0 flex-1 flex-col overflow-auto"
      >
        {chat.isIdle ? (
          <ChatWelcome send={chat.mutate} />
        ) : (
          <div className="mx-auto w-full max-w-3xl py-4">
            <p className="mb-7 ml-auto w-fit max-w-[90%] rounded-2xl bg-accent px-4 py-3 break-words">
              {chat.variables}
            </p>
            {chat.isPending && (
              <p
                role="status"
                className="mb-3 flex items-center gap-2 text-sm text-muted-foreground"
              >
                <LoaderCircle className="size-4 animate-spin" />
                {sources.length ? "Writing answer…" : "Searching files…"}
              </p>
            )}
            {chat.isError ? (
              <RequestError
                error={chat.error}
                retry={() => chat.mutate(chat.variables)}
              />
            ) : (
              <Answer text={answer} sources={sources} />
            )}
          </div>
        )}
      </div>
      <ChatComposer send={chat.mutate} busy={chat.isPending} />
    </section>
  )
}
