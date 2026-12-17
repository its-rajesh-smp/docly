import axios from "axios"
import { QueryClient } from "@tanstack/react-query"
import { setSession, store } from "@/stores/session"

export const queries = new QueryClient({
  defaultOptions: {
    queries: { retry: false, staleTime: 15000 },
    mutations: { retry: false, gcTime: 0 },
  },
})
export function signOut() {
  for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith("docly.chat.")) sessionStorage.removeItem(key)
  }
  setSession(null)
  queries.clear()
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  timeout: 20000,
})
api.interceptors.request.use((config) => {
  const token = store.getState().token
  if (token) config.headers.Authorization = "Bearer " + token
  return config
})
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const token = store.getState().token
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      token &&
      error.config?.headers.Authorization === "Bearer " + token
    )
      signOut()
    return Promise.reject(error)
  },
)
