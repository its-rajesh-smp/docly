import { useEffect, useLayoutEffect, useRef, useState } from "react"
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
  const [fitWidth, setFitWidth] = useState(false)
  const viewport = useRef<HTMLDivElement>(null)
  const visiblePage = useRef(page)
  const viewportSize = useRef({ width: 0, height: 0 })

  function changeZoom(value: number) {
    setFitWidth(false)
    setZoom(value)
  }

  function stepZoom(direction: 1 | -1) {
    const container = viewport.current
    const slot = container?.children[page - 1]
    const canvas = slot?.querySelector("canvas")
    if (!fitWidth || !container || !slot || !canvas) {
      changeZoom(zoom + direction * 25)
      return
    }

    // Start from the displayed scale so zooming in from Fit width never shrinks the page.
    const padding = parseFloat(getComputedStyle(slot).paddingTop) * 2
    const fitHeight = Math.max(1, container.clientHeight - padding)
    const percent = Math.max(100, (canvas.clientHeight / fitHeight) * 100)
    const step =
      direction > 0 ? Math.floor(percent / 25) + 1 : Math.ceil(percent / 25) - 1
    if (direction > 0 && step > 10) return
    changeZoom(Math.min(250, step * 25))
  }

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

  // Only explicit navigation should reposition the viewport. Scrolling updates
  // the same page number without snapping the reader back to the page top.
  useLayoutEffect(() => {
    const container = viewport.current
    if (!pdf || !container) return

    function align() {
      if (!container) return
      const target = container.children[visiblePage.current - 1]
      if (!(target instanceof HTMLElement)) return
      viewportSize.current = {
        width: container.clientWidth,
        height: container.clientHeight,
      }
      container.scrollTo(0, target.offsetTop)
    }

    align()
    const observer = new ResizeObserver(align)
    observer.observe(container)
    return () => observer.disconnect()
  }, [pdf, zoom, fitWidth])

  useLayoutEffect(() => {
    if (visiblePage.current === page) return
    visiblePage.current = page
    const container = viewport.current
    const target = container?.children[page - 1]
    if (container && target instanceof HTMLElement) {
      container.scrollTo(0, target.offsetTop)
    }
  }, [page])

  function trackPage() {
    const container = viewport.current
    if (!pdf || !container || error) return
    // Resizing can fire a scroll event before the observer realigns the pages.
    const { width, height } = viewportSize.current
    if (height !== container.clientHeight || width !== container.clientWidth)
      return
    const center = container.scrollTop + container.clientHeight / 2
    // Fit width allows portrait and landscape pages to have different heights.
    let current = 1
    let last = pdf.numPages
    while (current < last) {
      const middle = Math.ceil((current + last) / 2)
      const slot = container.children[middle - 1] as HTMLElement
      if (slot.offsetTop <= center) current = middle
      else last = middle - 1
    }
    if (current === visiblePage.current) return

    visiblePage.current = current
    go(current)
  }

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
            onClick={() => stepZoom(-1)}
            aria-label="Zoom out"
          >
            <Minus size={15} />
          </button>
          <select
            aria-label="PDF zoom"
            className="w-21 cursor-pointer rounded-md bg-background px-1 py-1.5 text-xs tabular-nums hover:bg-muted"
            value={fitWidth ? "width" : zoom}
            onChange={(event) => {
              const value = event.target.value
              if (value === "width") {
                setZoom(100)
                setFitWidth(true)
              } else changeZoom(Number(value))
            }}
          >
            <option value="width">Fit width</option>
            {[50, 75, 100, 125, 150, 175, 200, 225, 250].map((value) => (
              <option key={value} value={value}>
                {value === 100 ? "Fit page" : value + "%"}
              </option>
            ))}
          </select>
          <button
            className={control}
            disabled={zoom >= 250}
            onClick={() => stepZoom(1)}
            aria-label="Zoom in"
          >
            <Plus size={15} />
          </button>
        </div>
      </div>
      <div
        ref={viewport}
        tabIndex={0}
        aria-label="Scrollable PDF pages"
        onScroll={trackPage}
        className="relative min-h-0 flex-1 overflow-auto overscroll-contain bg-muted [overflow-anchor:none] [scrollbar-width:thin]"
      >
        {error ? (
          <RequestError error={error} retry={refresh} />
        ) : pdf ? (
          Array.from({ length: pdf.numPages }, (_, index) => {
            const number = index + 1
            return (
              <div
                key={number}
                className="flex min-h-full w-full p-3 md:p-4"
                style={{
                  height: fitWidth ? "auto" : Math.max(100, zoom) + "%",
                }}
              >
                <div
                  className={
                    fitWidth
                      ? "my-auto w-full [aspect-ratio:var(--page-ratio,1/1.414)]"
                      : "flex h-full w-full"
                  }
                >
                  {Math.abs(number - page) <= 1 && (
                    <PdfPage
                      pdf={pdf}
                      page={number}
                      zoom={zoom}
                      fitWidth={fitWidth}
                      onError={setError}
                    />
                  )}
                </div>
              </div>
            )
          })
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

// Keep only the current page and its neighbors rendered for long PDFs.
function PdfPage({
  pdf,
  page,
  zoom,
  fitWidth,
  onError,
}: {
  pdf: PDFDocumentProxy
  page: number
  zoom: number
  fitWidth: boolean
  onError: (error: unknown) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const node = canvas.current
    if (!node) return

    let cancelled = false
    let render: RenderTask | undefined

    async function draw(target: HTMLCanvasElement) {
      const source = await pdf.getPage(page)
      if (cancelled) return
      const original = source.getViewport({ scale: 1 })
      // Retain each page's proportions when its canvas is virtualized away.
      const wrapper = target.parentElement
      const slot = wrapper?.parentElement
      const scroller = slot?.parentElement
      const previousHeight = slot?.offsetHeight ?? 0
      wrapper?.style.setProperty(
        "--page-ratio",
        String(original.width / original.height),
      )
      if (
        slot &&
        scroller &&
        slot.offsetTop + previousHeight <= scroller.scrollTop + 1
      ) {
        scroller.scrollTop += slot.offsetHeight - previousHeight
      }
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

    draw(node).catch((err) => {
      if (!cancelled) onError(err)
    })
    return () => {
      cancelled = true
      render?.cancel()
    }
  }, [pdf, page, zoom, onError])

  return (
    <canvas
      ref={canvas}
      aria-label={`PDF page ${page}`}
      className="m-auto block flex-none bg-white shadow-md"
      style={
        fitWidth
          ? { width: "100%", height: "auto" }
          : { maxWidth: zoom + "%", maxHeight: Math.min(100, zoom) + "%" }
      }
    />
  )
}
