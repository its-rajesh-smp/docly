import { useMutation, useQuery } from "@tanstack/react-query"
import type { z } from "zod"
import type { authSchema } from "../schemas/auth"
import { api } from "@/lib/api"
import { setSession } from "@/stores/session"

export function useAuth(signup: boolean) {
  return useMutation({
    mutationFn: async (input: z.infer<typeof authSchema>) => {
      const { email, password } = input
      if (signup)
        await api.post("/auth/sign-up", {
          email,
          password,
          name: input.name || undefined,
        })
      const { data } = await api.post<{ accessToken: string }>(
        "/auth/sign-in",
        { email, password },
      )
      setSession(data.accessToken)
    },
  })
}
export function useProfile() {
  return useQuery({
    queryKey: ["profile"],
    queryFn: async ({ signal }) =>
      (
        await api.get<{ name: string | null; email: string }>("/auth/me", {
          signal,
        })
      ).data,
  })
}
