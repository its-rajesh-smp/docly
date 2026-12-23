import { Popover } from "radix-ui"
import { FileText, Download, RefreshCw, LoaderCircle } from "lucide-react"
import { ItemMenu } from "@/components/ui/ItemMenu"
import type { DriveFile } from "../../types/file"
interface Props {
  files: DriveFile[]
  select: (file: DriveFile, deleting: boolean) => void
  act: (file: DriveFile) => void
  replace?: (file: DriveFile) => void
  active?: string
}
export function DocumentList({ files, select, act, active, replace }: Props) {
  return (
    <ul className="mt-2 divide-y">
      {files.map((file) => {
        const label = file.uploadedAt ? "Download" : "Verify"
        const Icon =
          active === file.id
            ? LoaderCircle
            : file.uploadedAt
              ? Download
              : RefreshCw
        return (
          <li key={file.id} className="flex items-center gap-1 py-3">
            <FileText className="mr-2 size-9 shrink-0 rounded-lg border bg-card p-2 text-primary" />
            <div className="min-w-0 flex-1">
              <p title={file.name} className="truncate text-[13px] font-medium">
                {file.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {file.size < 1048576
                  ? Math.ceil(file.size / 1024) + " KB"
                  : (file.size / 1048576).toFixed(1) + " MB"}
                {" / "}
                {file.versions?.length ? (
                  <Popover.Root>
                    <Popover.Trigger
                      className="font-medium text-foreground underline decoration-border underline-offset-2"
                      aria-label={"Version history for " + file.name}
                    >
                      v{file.version}
                      {file.isActive &&
                        file.versions.some((v) => !v.uploadedAt) &&
                        " / Pending upload"}
                    </Popover.Trigger>
                    <Popover.Portal>
                      <Popover.Content
                        align="start"
                        sideOffset={8}
                        collisionPadding={12}
                        aria-label="Version history"
                        className="z-40 w-[min(300px,90vw)] rounded-xl border bg-popover p-3 text-sm text-popover-foreground shadow-lg"
                      >
                        <h3 className="mb-2 font-semibold">Version history</h3>
                        <ul className="max-h-[45dvh] divide-y overflow-auto">
                          {[file, ...file.versions].map((v) => (
                            <li
                              key={v.versionId}
                              className="flex items-center justify-between gap-2 py-2"
                            >
                              <div>
                                Version {v.version}{" "}
                                {v.isActive && (
                                  <span className="text-xs text-muted-foreground">
                                    {" "}
                                    Current
                                  </span>
                                )}
                                <div className="text-xs text-muted-foreground">
                                  {v.uploadedAt
                                    ? new Date(v.uploadedAt).toLocaleString()
                                    : "Pending"}
                                </div>
                              </div>
                              <button
                                disabled={!!active}
                                className="rounded-lg p-2 hover:bg-muted"
                                aria-label={
                                  (v.uploadedAt ? "Download" : "Verify") +
                                  " version " +
                                  v.version
                                }
                                onClick={() => act(v)}
                              >
                                {v.uploadedAt ? (
                                  <Download size={16} />
                                ) : (
                                  <RefreshCw size={16} />
                                )}
                              </button>
                            </li>
                          ))}
                        </ul>
                      </Popover.Content>
                    </Popover.Portal>
                  </Popover.Root>
                ) : (
                  "v" + file.version
                )}
                {!file.uploadedAt && (
                  <span className="text-muted-foreground"> · Pending</span>
                )}
              </p>
            </div>
            <button
              disabled={!!active}
              aria-label={label + " " + file.name}
              title={label}
              onClick={() => act(file)}
              className="rounded-md p-2 hover:bg-muted"
            >
              <Icon
                size={17}
                className={active === file.id ? "animate-spin" : ""}
              />
            </button>
            <ItemMenu
              name={file.name}
              editLabel="Rename"
              onReplace={
                file.uploadedAt && replace ? () => replace(file) : undefined
              }
              onSelect={(action) => select(file, action === "delete")}
            />
          </li>
        )
      })}
    </ul>
  )
}
