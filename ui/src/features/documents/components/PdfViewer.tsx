import { useEffect, useRef, useState } from "react"
import { ChevronLeft, ChevronRight, Minus, Plus, FileText } from "lucide-react"
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy,
  type RenderTask,
} from "pdfjs-dist"
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url"
import { RequestError } from "@/components/ui/RequestError"

GlobalWorkerOptions.workerSrc = worker

interface Props {
  url: string
  refresh: () => void
  page: number
  go: (page: number) => void
}

const control =
  "rounded-md p-1.5 hover:bg-muted disabled:opacity-30 disabled:pointer-events-none"

export function PdfViewer({ url, page, go, refresh }: Props) {
  const [pdf, setPdf] = useState<PDFDocumentProxy>()
  const [error, setError] = useState<unknown>()
  const [zoom, setZoom] = useState(100)
  const viewport = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    let task: ReturnType<typeof getDocument> | undefined

    async function load() {
      // S3 authenticates the signed URL. Keep the API bearer token on our own origin.
      const response = await fetch(url, {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: controller.signal,
      })
      if (!response.ok) throw new Error("Could not load the PDF.")
      const data = await response.arrayBuffer()
      if (controller.signal.aborted) return
      task = getDocument({ data })
      const doc = await task.promise
      if (!controller.signal.aborted) setPdf(doc)
    }

    load().catch((err) => {
      if (!controller.signal.aborted) setError(err)
    })
    return () => {
      controller.abort()
      void task?.destroy()
    }
  }, [url])

  useEffect(() => {
    const node = canvas.current
    const container = viewport.current
    if (!node || !container || !pdf) return

    let cancelled = false
    let render: RenderTask | undefined
    container.scrollTo(0, 0)

    async function draw(doc: PDFDocumentProxy, target: HTMLCanvasElement) {
      const source = await doc.getPage(page)
      if (cancelled) return
      const original = source.getViewport({ scale: 1 })
      const scale = Math.min(
        (2 * zoom) / 100,
        4096 / Math.max(original.width, original.height),
      )
      const view = source.getViewport({ scale })
      target.width = Math.ceil(view.width)
      target.height = Math.ceil(view.height)
      render = source.render({ canvas: target, viewport: view })
      await render.promise
    }

    draw(pdf, node).catch((err) => {
      if (!cancelled) setError(err)
    })
    return () => {
      cancelled = true
      render?.cancel()
    }
  }, [pdf, page, zoom])

  return (
    <section
      aria-label="Original PDF"
      className="flex min-h-0 min-w-0 flex-col border-b md:border-r md:border-b-0"
    >
      <div className="flex h-13 shrink-0 items-center justify-between gap-2 border-b px-3 text-xs">
        <span className="hidden items-center gap-2 font-medium lg:flex">
          <FileText size={16} />
          Original PDF
        </span>
        <div className="flex items-center gap-1">
          <button
            className={control}
            disabled={!pdf || page <= 1}
            onClick={() => go(page - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft size={16} />
          </button>
          <input
            key={page}
            aria-label="Page number"
            className="w-11 rounded-md border py-1 text-center tabular-nums"
            inputMode="numeric"
            defaultValue={page}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur()
            }}
            onBlur={(e) => {
              const value = Number(e.target.value)
              if (
                pdf &&
                Number.isInteger(value) &&
                value > 0 &&
                value <= pdf.numPages
              )
                go(value)
              else e.target.value = String(page)
            }}
          />
          <span className="text-muted-foreground">
            / {pdf?.numPages ?? "…"}
          </span>
          <button
            className={control}
            disabled={!pdf || page >= pdf.numPages}
            onClick={() => go(page + 1)}
            aria-label="Next page"
          >
            <ChevronRight size={16} />
          </button>
        </div>
        <div className="flex items-center gap-1">
          <button
            className={control}
            disabled={zoom <= 50}
            onClick={() => setZoom(zoom - 25)}
            aria-label="Zoom out"
          >
            <Minus size={15} />
          </button>
          <button
            title="Fit full page"
            className="w-12 tabular-nums"
            onClick={() => setZoom(100)}
          >
            {zoom}%
          </button>
          <button
            className={control}
            disabled={zoom >= 250}
            onClick={() => setZoom(zoom + 25)}
            aria-label="Zoom in"
          >
            <Plus size={15} />
          </button>
        </div>
      </div>
      <div
        ref={viewport}
        className="min-h-0 flex-1 overflow-auto bg-muted p-3 md:p-4"
      >
        {error ? (
          <RequestError error={error} retry={refresh} />
        ) : pdf ? (
          <div className="flex h-full w-full">
            <canvas
              key={page}
              ref={canvas}
              aria-label={`PDF page ${page}`}
              className="m-auto block flex-none bg-white shadow-md"
              style={{ maxWidth: zoom + "%", maxHeight: zoom + "%" }}
            />
          </div>
        ) : (
          <p
            role="status"
            className="p-6 text-center text-sm text-muted-foreground"
          >
            Opening PDF…
          </p>
        )}
      </div>
    </section>
  )
}
