import { useState } from "react"
import { Link, useParams } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { Tabs } from "radix-ui"
import {
  ArrowLeft,
  ArrowUpLeft,
  ImageIcon,
  Table2,
  TextAlignStart,
} from "lucide-react"
import { AppHeader } from "@/components/layouts/AppHeader"
import { RequestError } from "@/components/ui/RequestError"
import { PdfViewer } from "@/features/documents/components/PdfViewer"
import { PreviewImage } from "@/features/documents/components/PreviewImage"
import { api } from "@/lib/api"

interface Preview {
  name: string
  pdfUrl: string
  expiresIn: number
  pages: {
    pageNumber: number
    text: string
    images: {
      source: "embedded" | "vector"
      hash: string
      url: string
      width: number
      height: number
      summary: string | null
    }[]
    tables: string[][][]
    tableSummaries?: (string | null)[]
  }[]
}

export function PreviewPage() {
  const { id, fileId } = useParams()
  return <DocumentPreview key={fileId} folderId={id!} fileId={fileId!} />
}

function DocumentPreview({
  folderId,
  fileId,
}: {
  folderId: string
  fileId: string
}) {
  const [page, setPage] = useState(1)
  const url = `/folders/${folderId}/files/${fileId}/preview`
  const query = useQuery({
    queryKey: ["preview", folderId, fileId],
    gcTime: 0,
    staleTime: Infinity,
    queryFn: async ({ signal }) =>
      (await api.get<Preview>(url, { signal })).data,
  })
  const pages = query.data?.pages ?? []
  const expiresAt =
    query.dataUpdatedAt + (query.data?.expiresIn ?? 0) * 1000 - 10000
  const refresh = () => void query.refetch({ cancelRefetch: false })
  const tabs = [
    {
      key: "images",
      label: "Images",
      icon: ImageIcon,
      count: pages.reduce((n, p) => n + p.images.length, 0),
    },
    {
      key: "text",
      label: "Text",
      icon: TextAlignStart,
      count: pages.filter((p) => p.text.trim()).length,
    },
    {
      key: "tables",
      label: "Tables",
      icon: Table2,
      count: pages.reduce((n, p) => n + p.tables.length, 0),
    },
  ] as const

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <AppHeader name={query.data?.name ?? "Preview"}>
        <Link
          to={`/folders/${folderId}`}
          className="rounded-md p-1.5 hover:bg-muted"
          aria-label="Back to folder"
          title="Back to folder"
        >
          <ArrowLeft size={18} />
        </Link>
      </AppHeader>
      <main className="grid min-h-0 flex-1 grid-rows-[45%_55%] md:grid-cols-[minmax(0,55fr)_minmax(0,45fr)] md:grid-rows-1">
        {query.data ? (
          <PdfViewer
            key={query.dataUpdatedAt}
            url={query.data.pdfUrl}
            page={page}
            go={setPage}
            refresh={refresh}
          />
        ) : (
          <div className="bg-muted" />
        )}
        <section
          aria-label="Extracted content"
          className="flex min-h-0 min-w-0 flex-col"
        >
          {query.isPending ? (
            <p role="status" className="p-6 text-sm">
              Loading extracted content…
            </p>
          ) : query.isError ? (
            <div className="px-6">
              <RequestError error={query.error} retry={query.refetch} />
            </div>
          ) : !pages.length ? (
            <p className="m-auto max-w-sm p-6 text-center text-sm text-muted-foreground">
              No extraction yet. Go back to the folder and choose Re-Process
              from the file menu.
            </p>
          ) : (
            <Tabs.Root
              className="flex min-h-0 flex-1 flex-col"
              defaultValue={tabs.find((tab) => tab.count)?.key ?? "text"}
            >
              <Tabs.List
                aria-label="Extracted content"
                className="flex h-13 shrink-0 items-stretch gap-4 border-b px-4 lg:gap-7 lg:px-6"
              >
                {tabs.map(({ key, label, icon: Icon, count }) => (
                  <Tabs.Trigger
                    key={key}
                    value={key}
                    className="flex items-center gap-1.5 border-b-2 border-transparent text-[13px] font-medium text-muted-foreground data-[state=active]:border-primary data-[state=active]:text-foreground"
                  >
                    <Icon size={15} />
                    {label}
                    <span
                      className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] tabular-nums"
                      title={key === "text" ? "Pages with text" : label}
                    >
                      {count}
                    </span>
                  </Tabs.Trigger>
                ))}
              </Tabs.List>
              {tabs.map(({ key, label, count }) => (
                <Tabs.Content
                  key={key}
                  value={key}
                  className="min-h-0 flex-1 overflow-y-auto px-4 lg:px-6"
                >
                  {!count && (
                    <p className="py-12 text-center text-sm text-muted-foreground">
                      No {label.toLowerCase()} extracted.
                    </p>
                  )}
                  {pages.map((item) => {
                    const number = item.pageNumber
                    if (key === "text" ? !item.text.trim() : !item[key].length)
                      return null
                    return (
                      <section
                        key={number}
                        className="min-w-0 border-b py-5 last:border-0"
                      >
                        <button
                          type="button"
                          onClick={() => setPage(number)}
                          aria-current={page === number ? "page" : undefined}
                          className="mb-2 inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs font-medium hover:underline aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
                          title={`Show page ${number} in the PDF`}
                        >
                          <ArrowUpLeft size={13} />
                          Page {number}
                        </button>
                        {key === "text" && (
                          <p className="mt-2 text-sm leading-6 whitespace-pre-wrap wrap-anywhere">
                            {item.text.trim()}
                          </p>
                        )}
                        {key === "images" &&
                          item.images.map((image, index) => (
                            <PreviewImage
                              key={`${image.hash}-${index}-${query.dataUpdatedAt}`}
                              {...image}
                              refresh={refresh}
                              expiresAt={expiresAt}
                              label={`Image ${index + 1} on page ${number}`}
                            />
                          ))}
                        {key === "tables" &&
                          item.tables.map((rows, index) => (
                            <figure key={index} className="mt-3 mb-4">
                              <div className="overflow-x-auto rounded-lg border">
                                <table
                                  aria-label={`Table ${index + 1} on page ${number}`}
                                  className="w-full text-left text-[13px] tabular-nums"
                                >
                                  <tbody className="divide-y">
                                    {rows.map((row, r) => (
                                      <tr
                                        key={r}
                                        className="even:bg-sidebar hover:bg-muted"
                                      >
                                        {row.map((cell, c) => (
                                          <td
                                            key={c}
                                            className="min-w-20 border-r px-3 py-2 align-top break-words last:border-r-0"
                                          >
                                            {cell}
                                          </td>
                                        ))}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                              {item.tableSummaries?.[index] && (
                                <figcaption className="mt-3 text-sm leading-6 wrap-anywhere">
                                  <span className="block text-xs font-medium text-muted-foreground">
                                    Table summary
                                  </span>
                                  {item.tableSummaries[index]}
                                </figcaption>
                              )}
                            </figure>
                          ))}
                      </section>
                    )
                  })}
                </Tabs.Content>
              ))}
            </Tabs.Root>
          )}
        </section>
      </main>
    </div>
  )
}
