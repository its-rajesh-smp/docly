import type { ReactNode } from "react"
import { Layers, LogOut } from "lucide-react"
import { Link } from "react-router-dom"
import { signOut } from "@/lib/api"
import { useProfile } from "@/features/auth/hooks/useAuth"
export function AppHeader({
  name,
  children,
}: {
  name?: string
  children?: ReactNode
}) {
  const { data: user } = useProfile()
  return (
    <header className="flex h-15 shrink-0 items-center gap-3 border-b px-4 md:px-6">
      {children}
      <Link to="/folders" className="flex items-center gap-2 text-xl font-bold">
        <Layers className="size-9 rounded-xl bg-primary p-2 text-primary-foreground" />
        <span className={name ? "hidden sm:inline" : ""}>Docly</span>
      </Link>
      {name && (
        <div className="flex min-w-0 items-center gap-3 text-sm">
          <Link
            className="hidden text-muted-foreground hover:underline sm:block"
            to="/folders"
          >
            Folders
          </Link>
          <span className="hidden text-muted-foreground sm:block">/</span>
          <h1 className="truncate font-medium">{name}</h1>
        </div>
      )}
      <span className="ml-auto hidden max-w-56 truncate text-sm text-muted-foreground md:block">
        {user?.name || user?.email}
      </span>
      <Link
        onClick={signOut}
        className="ml-auto md:ml-0 flex shrink-0 items-center gap-2 text-sm"
        to="/sign-in"
        aria-label="Sign out"
      >
        <LogOut size={17} />
        <span className="hidden sm:inline">Sign out</span>
      </Link>
    </header>
  )
}
