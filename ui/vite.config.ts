import { fileURLToPath } from "node:url"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"

export default defineConfig(({ mode }) => {
  const { API_PORT } = loadEnv(mode, "..", "API_PORT")
  const proxy = {
    "/api": {
      target: "http://127.0.0.1:" + (API_PORT || 8080),
      rewrite: (path: string) => path.replace(/^\/api/, ""),
    },
  }
  return {
    plugins: [react()],
    server: { proxy },
    preview: { proxy },
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
  }
})
