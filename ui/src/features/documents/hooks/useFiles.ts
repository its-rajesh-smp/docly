import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { api } from "@/lib/api"
import { store } from "@/stores/session"
import { getAPIError } from "@/utils/error"
import { complete, download, downloadDebug, reprocess, upload } from "../services/files"
import type { DriveFile, FileAction } from "../types/file"

export function useFileList(folderId: string) {
  return useQuery<DriveFile[]>({
    queryKey: ["files", folderId],
    queryFn: async ({ signal }) =>
      (
        await api.get<DriveFile[]>("/folders/" + folderId + "/files", {
          signal,
        })
      ).data,
  })
}

function refreshFolder(
  client: ReturnType<typeof useQueryClient>,
  folderId: string,
) {
  return client.invalidateQueries({ queryKey: ["files", folderId] })
}
export function useFiles(folderId: string) {
  const client = useQueryClient()
  const refresh = () => refreshFolder(client, folderId)
  const save = useMutation({
    mutationFn: async ({
      id,
      name,
      deleting,
    }: {
      id: string
      name: string
      deleting: boolean
    }) => {
      if (deleting) await api.delete("/folders/" + folderId + "/files/" + id, { timeout: 125000 })
      else await api.patch("/folders/" + folderId + "/files/" + id, { name })
    },
    onSuccess: refresh,
  })
  const action = useMutation({
    mutationFn: async ({ file, kind }: { file: DriveFile; kind: FileAction }) => {
      if (kind === "debug") return downloadDebug(folderId, file)
      if (kind === "reprocess") {
        await reprocess(folderId, file.id)
        client.removeQueries({ queryKey: ["preview", folderId, file.id] })
        return
      }
      if (kind === "download") return download(folderId, file.id)

      await complete(folderId, file.id)
      await refresh()
    },
  })
  return { save, action }
}

export function useUploads(folderId: string) {
  const client = useQueryClient()
  const [progress, setProgress] = useState("")
  const batch = useMutation({
    mutationFn: async (files: File[]) => {
      const token = store.getState().token
      const failures: string[] = []
      for (const file of files) {
        if (token !== store.getState().token) break
        setProgress("Preparing " + file.name)
        try {
          await upload(
            folderId,
            file,
            (percent) =>
              setProgress(
                file.name +
                  " · " +
                  (percent === 100 ? "Verifying…" : percent + "%"),
              ),
          )
        } catch (error) {
          failures.push(file.name + ": " + getAPIError(error))
        }
      }
      if (failures.length) throw new Error(failures.join("\n"))
    },
    onSettled: () => refreshFolder(client, folderId),
  })
  return { batch, progress }
}
