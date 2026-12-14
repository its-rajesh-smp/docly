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
    refetchInterval: (query) =>
      query.state.data?.some((file) => file.indexStatus === "INDEXING")
        ? 2000
        : false,
    queryFn: async ({ signal }) =>
      (
        await api.get<DriveFile[]>("/folders/" + folderId + "/files", {
          signal,
        })
      ).data,
  })
}

export function useFiles(folderId: string) {
  const queryKey = ["files", folderId]
  const client = useQueryClient()
  const refresh = () => client.invalidateQueries({ queryKey })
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
      if (deleting) await api.delete("/files/" + id)
      else await api.patch("/files/" + id, { name })
    },
    onSuccess: refresh,
  })
  const action = useMutation({
    mutationFn: async (file: DriveFile) => {
      if (file.uploadedAt) await download(file.id)
      else {
        await complete(file.id)
        await refresh()
      }
    },
  })
  const index = useMutation({
    mutationFn: async (id: string) => {
      await api.post("/files/" + id + "/index")
    },
    onSuccess: refresh,
  })
  return { save, action, index }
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
          await upload(folderId, file, (percent) =>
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
    onSettled: () =>
      client.invalidateQueries({ queryKey: ["files", folderId] }),
  })
  return { batch, progress }
}
