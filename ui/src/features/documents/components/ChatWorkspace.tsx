import { useState } from "react"
import { useSearchParams } from "react-router-dom"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { DropdownMenu as Menu } from "radix-ui"
import { Check, ChevronDown, MessagesSquare, SquarePen } from "lucide-react"
import { ItemMenu } from "@/components/ui/ItemMenu"
import { RequestError } from "@/components/ui/RequestError"
import { ItemDialog } from "@/features/folders/components/forms/ItemDialog"
import { api } from "@/lib/api"
import type { Thread, Transcript } from "../services/chat"
import { FolderChat } from "./FolderChat"

export function ChatWorkspace({
  folderId,
  ready,
}: {
  folderId: string
  ready: boolean
}) {
  const [params, setParams] = useSearchParams()
  const client = useQueryClient()
  const [dialog, setDialog] = useState<"new" | "edit" | "delete">()
  const url = "/folders/" + folderId + "/threads"
  const listKey = ["threads", folderId]
  const key = (id: string) => ["transcript", folderId, id]
  const list = useQuery({
    queryKey: listKey,
    queryFn: async ({ signal }) =>
      (await api.get<Thread[]>(url, { signal })).data,
  })
  const threads = list.data ?? []
  const current = threads.find((t) => t.id === params.get("chat")) ?? threads[0]
  const transcript = useQuery({
    queryKey: key(current?.id ?? ""),
    enabled: !!current,
    queryFn: async ({ signal }) =>
      (await api.get<Transcript>(url + "/" + current.id, { signal })).data,
  })
  function select(id?: string) {
    const next = new URLSearchParams(params)
    if (id) next.set("chat", id)
    else next.delete("chat")
    setParams(next, { replace: true })
  }
  function save(data: Transcript) {
    client.setQueryData(key(data.id), data)
    const { id, name, revision } = data
    client.setQueryData<Thread[]>(listKey, (old) => [
      { id, name, revision },
      ...(old ?? []).filter((t) => t.id !== id),
    ])
    if (params.get("chat") !== id) select(id)
  }
  if (list.isPending)
    return <p className="p-6 text-sm text-muted-foreground">Loading chats...</p>
  if (list.isError)
    return <RequestError error={list.error} retry={list.refetch} />
  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="flex h-14 shrink-0 items-center gap-1 px-3 sm:px-5">
        <Menu.Root>
          <Menu.Trigger
            disabled={!current}
            className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium enabled:hover:bg-muted"
            aria-label="Switch chat"
          >
            <MessagesSquare
              size={17}
              className="shrink-0 text-muted-foreground"
            />
            <span className="truncate">{current?.name ?? "Chats"}</span>
            {current && (
              <ChevronDown
                size={15}
                className="shrink-0 text-muted-foreground"
              />
            )}
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              align="start"
              sideOffset={6}
              className="z-20 max-h-[min(60dvh,440px)] w-[min(320px,90vw)] overflow-auto rounded-xl border bg-popover p-1.5 text-sm shadow-lg"
            >
              <Menu.Label className="px-3 py-2 text-xs text-muted-foreground">
                Chats in this folder
              </Menu.Label>
              {threads.map((t) => (
                <Menu.Item
                  key={t.id}
                  onSelect={() => select(t.id)}
                  className="flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 outline-none focus:bg-muted"
                >
                  <span className="truncate">{t.name}</span>
                  {current?.id === t.id && (
                    <Check size={15} className="shrink-0" />
                  )}
                </Menu.Item>
              ))}
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
        {current && (
          <ItemMenu
            name={current.name}
            editLabel="Rename"
            onSelect={setDialog}
          />
        )}
        <button
          onClick={() => setDialog("new")}
          className="ml-auto flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium hover:bg-muted"
        >
          <SquarePen size={15} />
          New chat
        </button>
      </div>
      <div className="min-h-0 flex-1">
        {current && transcript.isError ? (
          <RequestError error={transcript.error} retry={transcript.refetch} />
        ) : current && transcript.isPending ? (
          <p className="p-6 text-sm text-muted-foreground">
            Loading conversation...
          </p>
        ) : (
          <FolderChat
            key={current?.id ?? "new"}
            folderId={folderId}
            ready={ready}
            thread={current ? transcript.data : undefined}
            save={save}
          />
        )}
      </div>
      {dialog && (
        <ItemDialog
          kind="chat"
          name={dialog === "new" ? "" : current?.name}
          deleting={dialog === "delete"}
          close={() => setDialog(undefined)}
          submit={async (name) => {
            if (dialog === "new") {
              const { data } = await api.post<Thread>(url, { name })
              save({ ...data, turns: [] })
            } else if (current) {
              if (dialog === "delete") {
                await api.delete(url + "/" + current.id)
                client.removeQueries({ queryKey: key(current.id) })
                const rest = threads.filter((t) => t.id !== current.id)
                client.setQueryData(listKey, rest)
                select(rest[0]?.id)
              } else {
                await api.patch(url + "/" + current.id, { name })
                client.setQueryData<Transcript>(
                  key(current.id),
                  (old) => old && { ...old, name },
                )
                client.setQueryData(
                  listKey,
                  threads.map((t) =>
                    t.id === current.id ? { ...t, name } : t,
                  ),
                )
                select(current.id)
              }
            }
          }}
        />
      )}
    </div>
  )
}
