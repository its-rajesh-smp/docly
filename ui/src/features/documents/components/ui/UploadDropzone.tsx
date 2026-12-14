import { CloudUpload, LoaderCircle } from "lucide-react"
import { accept } from "../../schemas/upload"
export function UploadDropzone({
  add,
  busy,
  progress,
}: {
  add: (files: File[]) => void
  busy: boolean
  progress: string
}) {
  return (
    <label
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        if (!busy) add(Array.from(e.dataTransfer.files))
      }}
      className="mt-5 flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-primary/40 bg-accent/60 px-3 py-6 text-center text-sm focus-within:ring-2 hover:bg-accent"
    >
      {busy ? (
        <>
          <LoaderCircle className="animate-spin text-primary" />
          <span role="status" className="break-all">
            {progress}
          </span>
        </>
      ) : (
        <>
          <CloudUpload className="size-7 text-primary" />
          <span>
            Drop files or <strong className="text-primary">browse</strong>
          </span>
          <span className="text-xs text-muted-foreground">
            PDF, DOCX, XLSX, CSV, TXT · 50 MB each
          </span>
        </>
      )}
      <input
        type="file"
        className="sr-only"
        disabled={busy}
        accept={accept}
        multiple
        onChange={(e) => {
          if (e.target.files) add(Array.from(e.target.files))
          e.target.value = ""
        }}
      />
    </label>
  )
}
