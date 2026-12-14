import { RouterProvider } from "react-router-dom"
import { Provider } from "react-redux"
import { QueryClientProvider } from "@tanstack/react-query"
import { store } from "@/stores/session"
import { queries } from "@/lib/api"
import { router } from "@/routes/router"
export default function App() {
  return (
    <Provider store={store}>
      <QueryClientProvider client={queries}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </Provider>
  )
}
