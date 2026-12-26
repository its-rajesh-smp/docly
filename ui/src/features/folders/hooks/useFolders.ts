import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "@/lib/api"
import type { Folder } from "../types/folder"

export function useFolders() {
  return useQuery({
    queryKey: ["folders"],
    queryFn: async ({ signal }) =>
      (await api.get<Folder[]>("/folders", { signal })).data,
  })
}
export function useFolder(id: string) {
  return useQuery({
    queryKey: ["folders", id],
    queryFn: async ({ signal }) =>
      (await api.get<Folder>("/folders/" + id, { signal })).data,
  })
}
export function useSaveFolder() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      deleting,
      ...data
    }: {
      id?: string
      deleting?: boolean
      name: string
      description: string
    }) => {
      if (!id) await api.post("/folders", data)
      else if (deleting) await api.delete("/folders/" + id)
      else await api.patch("/folders/" + id, data)
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["folders"] }),
  })
}
