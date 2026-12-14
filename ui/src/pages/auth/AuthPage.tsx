import { Link } from "react-router-dom"
import { ArrowLeft } from "lucide-react"
import { AuthArt, Wordmark } from "@/features/auth/components/ui/AuthArt"
import { AuthForm } from "@/features/auth/components/forms/AuthForm"
export function AuthPage({ signup = false }: { signup?: boolean }) {
  return (
    <main className="auth grid min-h-dvh lg:grid-cols-[1.4fr_1fr]">
      <AuthArt />
      <section className="flex h-full flex-col overflow-hidden bg-background px-5 py-5 text-foreground">
        <div className="flex h-6 justify-between text-sm">
          <span className="lg:hidden">
            <Wordmark />
          </span>
          {signup && (
            <Link to="/sign-in" className="flex items-center gap-2">
              <ArrowLeft size={15} />
              Back
            </Link>
          )}
        </div>
        <div className="mx-auto flex w-full max-w-[390px] flex-1 flex-col justify-center py-3 text-center text-sm">
          <div className="text-left">
            <AuthForm key={String(signup)} signup={signup} />
          </div>
          <p className="mt-5">
            {signup ? "Already have an account?" : "New to Docly?"}{" "}
            <Link
              className="font-semibold underline underline-offset-4"
              to={signup ? "/sign-in" : "/sign-up"}
            >
              {signup ? "Sign in" : "Sign up"}
            </Link>
          </p>
        </div>
      </section>
    </main>
  )
}

