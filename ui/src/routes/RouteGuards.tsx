import { Navigate, Link, Outlet, useRouteError } from "react-router-dom"
import { useToken } from "@/stores/session"
import { useProfile } from "@/features/auth/hooks/useAuth"
import { RequestError } from "@/components/ui/RequestError"
import { signOut } from "@/lib/api"

function ProfileGate() {
  const profile = useProfile()
  if (profile.isPending)
    return <main className="p-10">Opening workspace...</main>
  if (profile.isError)
    return (
      <main className="p-10">
        <RequestError error={profile.error} retry={profile.refetch} />
        <button onClick={signOut}>Sign out</button>
      </main>
    )
  return <Outlet />
}
export function PrivateRoutes() {
  return useToken() ? <ProfileGate /> : <Navigate replace to="/sign-in" />
}
export function PublicRoutes() {
  return useToken() ? <Navigate replace to="/folders" /> : <Outlet />
}
export function RouteError() {
  const error = useRouteError()
  return (
    <main className="p-10">
      <RequestError error={error} retry={() => location.reload()} />
      <Link to="/">Return home</Link>
    </main>
  )
}
