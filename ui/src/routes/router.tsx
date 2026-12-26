import { createBrowserRouter, Navigate } from "react-router-dom"
import { PrivateRoutes, PublicRoutes, RouteError } from "./RouteGuards"

const authRoute = (signup: boolean) => async () => {
  const { AuthPage } = await import("@/pages/auth/AuthPage")
  return { element: <AuthPage signup={signup} /> }
}
export const router = createBrowserRouter([
  {
    path: "/",
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Navigate replace to="/folders" /> },
      {
        element: <PublicRoutes />,
        children: [
          { path: "sign-in", lazy: authRoute(false) },
          { path: "sign-up", lazy: authRoute(true) },
        ],
      },
      {
        element: <PrivateRoutes />,
        children: [
          {
            path: "folders",
            lazy: async () => ({
              Component: (await import("@/pages/folders/FoldersPage"))
                .FoldersPage,
            }),
          },
          {
            path: "folders/:id/files/:fileId/preview",
            lazy: async () => ({
              Component: (await import("@/pages/preview/PreviewPage"))
                .PreviewPage,
            }),
          },
          {
            path: "folders/:id",
            lazy: async () => ({
              Component: (await import("@/pages/workspace/WorkspacePage"))
                .WorkspacePage,
            }),
          },
        ],
      },
      { path: "*", element: <Navigate replace to="/" /> },
    ],
  },
])
