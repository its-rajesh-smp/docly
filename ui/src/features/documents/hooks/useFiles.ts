import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { api } from "@/lib/api"
import { store } from "@/stores/session"
import { getAPIError } from "@/utils/error"
import { complete, download, upload } from "../services/files"
import type { DriveFile } from "../types/file"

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
  client.removeQueries({ queryKey: ["transcript", folderId], type: "inactive" })
  return Promise.all(
    ["files", "threads", "transcript"].map((key) =>
      client.invalidateQueries({ queryKey: [key, folderId] }),
    ),
  )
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
      if (deleting) await api.delete("/files/" + id, { timeout: 125000 })
      else await api.patch("/files/" + id, { name })
    },
    onSuccess: refresh,
  })
  const action = useMutation({
    mutationFn: async (file: DriveFile) => {
      if (file.uploadedAt) await download(file.versionId)
      else {
        await complete(file.versionId)
        await refresh()
      }
    },
  })
  return { save, action }
}

export function useUploads(folderId: string) {
  const client = useQueryClient()
  const [progress, setProgress] = useState("")
  const batch = useMutation({
    mutationFn: async ({
      files,
      target,
    }: {
      files: File[]
      target?: DriveFile
    }) => {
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
            target,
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
