import { CloudUpload } from "lucide-react"
export function UploadDropzone({ add }: { add: (files: FileList) => void }) {
  return (
    <label
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        add(e.dataTransfer.files)
      }}
      className="mt-5 flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-primary/40 bg-accent/60 p-6 text-sm focus-within:ring-2 hover:bg-accent"
    >
      <CloudUpload className="size-7 text-primary" />
      <span>
        Drop files or <strong className="text-primary">browse</strong>
      </span>
      <input
        className="sr-only"
        multiple
        type="file"
        onChange={(e) => {
          if (e.target.files) add(e.target.files)
          e.target.value = ""
        }}
      />
    </label>
  )
}
