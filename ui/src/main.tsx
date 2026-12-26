import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "@fontsource-variable/inter"
import "./index.css"
import App from "./App"

const scheme = window.matchMedia("(prefers-color-scheme: dark)")
function syncTheme() {
  document.documentElement.classList.toggle("dark", scheme.matches)
}
syncTheme()
scheme.addEventListener("change", syncTheme)

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
