import { AuthPage } from "@/pages/auth/AuthPage"
import {
  createBrowserRouter,

  Navigate,
  Link,
} from "react-router-dom"
export const router = createBrowserRouter([
  {
    path: "/",
    errorElement: (
      <main className="p-10">
        Could not open this page. <Link to="/folders">Return to folders</Link>
      </main>
    ),
    children: [
      { index: true, element: <Navigate replace to="/sign-in" /> },
      { path: "sign-in", element: <AuthPage /> },
      { path: "sign-up", element: <AuthPage signup /> },
      {
        path: "folders",
        lazy: async () => ({
          Component: (await import("@/pages/folders/FoldersPage")).FoldersPage,
        }),
      },
      {
        path: "folders/:id",
        lazy: async () => ({
          Component: (await import("@/pages/workspace/WorkspacePage"))
            .WorkspacePage,
        }),
      },
      { path: "*", element: <Navigate replace to="/" /> },
    ],
  },
])

