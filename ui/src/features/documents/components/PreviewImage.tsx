import { useState } from "react"
import { Dialog } from "radix-ui"
import { Expand, X } from "lucide-react"
import { RequestError } from "@/components/ui/RequestError"

interface Props {
  source: "embedded" | "vector"
  url: string
  label: string
  summary: string | null
  width: number
  height: number
  refresh: () => void
  expiresAt: number
}

export function PreviewImage({
  source,
  url,
  label,
  summary,
  width,
  height,
  refresh,
  expiresAt,
}: Props) {
  const [failed, setFailed] = useState(false)

  function handleError() {
    setFailed(true)
    if (Date.now() >= expiresAt) refresh()
  }

  return (
    <figure className="mt-2 min-h-32">
      {source === "vector" && (
        <span className="mb-2 block text-xs font-medium text-muted-foreground">
          Vector graphic
        </span>
      )}
      {failed ? (
        <RequestError
          error={new Error("Could not load this image.")}
          retry={refresh}
        />
      ) : (
        <Dialog.Root>
          <Dialog.Trigger
            className="group relative block w-full cursor-zoom-in overflow-hidden rounded-lg border bg-white p-2"
            aria-label={"Expand " + label}
          >
            <img
              className="mx-auto max-h-80 object-contain"
              src={url}
              loading="lazy"
              width={width}
              height={height}
              referrerPolicy="no-referrer"
              onError={handleError}
              alt={label}
            />
            <Expand className="absolute top-2 right-2 size-8 rounded-md border bg-background p-2 opacity-70 group-hover:opacity-100" />
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-black/75" />
            <Dialog.Content
              aria-describedby={undefined}
              className="fixed top-1/2 left-1/2 z-50 max-h-[95dvh] w-fit max-w-[96vw] -translate-1/2 overflow-auto rounded-xl bg-background p-4"
            >
              <div className="mb-3 flex items-center justify-between gap-6">
                <Dialog.Title className="text-sm font-medium">
                  {label}
                </Dialog.Title>
                <Dialog.Close aria-label="Close image">
                  <X size={18} />
                </Dialog.Close>
              </div>
              <img
                src={url}
                referrerPolicy="no-referrer"
                onError={handleError}
                alt={label}
                className="max-h-[80dvh] max-w-[88vw] bg-white object-contain"
              />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
      {summary && (
        <figcaption className="mt-3 mb-4 text-sm leading-6 wrap-anywhere">
          <span className="block text-xs font-medium text-muted-foreground">
            Image summary
          </span>
          {summary}
        </figcaption>
      )}
    </figure>
  )
}
