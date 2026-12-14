import { useState } from "react"
import { MessageSquareText } from "lucide-react"
import { ChatWelcome } from "./ui/ChatWelcome"
import { ChatComposer } from "./forms/ChatComposer"
export function ChatPanel() {
  const [questions, setQuestions] = useState<string[]>([])
  const send = (text: string) => setQuestions((q) => [...q, text])
  return (
    <section className="flex min-h-[580px] flex-col px-5 py-6 md:min-h-0 lg:px-9">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <MessageSquareText size={20} /> Chat
      </h2>
      <div className="flex flex-1 flex-col overflow-auto">
        {questions.length ? (
          <div className="mx-auto w-full max-w-3xl py-6" aria-live="polite">
            {questions.map((q, i) => (
              <div
                key={i}
                ref={(node) => {
                  if (node && i === questions.length - 1)
                    node.scrollIntoView({ block: "nearest" })
                }}
              >
                <p className="ml-auto w-fit max-w-[80%] rounded-xl bg-accent p-3 break-words">
                  {q}
                </p>
                <p className="my-5 text-sm text-muted-foreground">
                  This is a preview. I can’t read your files yet.
                </p>
              </div>
            ))}
          </div>
        ) : (
          <ChatWelcome send={send} />
        )}
      </div>
      <ChatComposer send={send} />
    </section>
  )
}
