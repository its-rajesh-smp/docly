import { FileText } from "lucide-react"
import type { Source } from "../../services/stream"

export function Answer({ text, sources }: { text: string; sources: Source[] }) {
  return (
    <>
      <div className="whitespace-pre-wrap break-words leading-7">
        {text.split(/(\[\d+\])/g).map((part, i) => {
          const number = Number(part.slice(1, -1))
          return /^\[\d+\]$/.test(part) && sources[number - 1] ? (
            <a
              key={i}
              href={"#source-" + number}
              className="font-semibold text-primary hover:underline"
            >
              {part}
            </a>
          ) : (
            part
          )
        })}
      </div>
      {!!sources.length && (
        <section className="mt-7 space-y-2">
          <h3 className="mb-3 text-sm font-semibold">Retrieved passages</h3>
          {sources.map((s, i) => (
            <details
              key={i}
              id={"source-" + (i + 1)}
              className="rounded-xl border px-4 py-3 text-sm target:border-primary"
            >
              <summary className="cursor-pointer break-words">
                <FileText className="mr-2 inline size-4 text-primary" />[{i + 1}
                ] {s.name} · {s.locator}
              </summary>
              <p className="mt-3 whitespace-pre-wrap break-words leading-6 text-muted-foreground">
                {s.content}
              </p>
            </details>
          ))}
        </section>
      )}
    </>
  )
}
