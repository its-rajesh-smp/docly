import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { authSchema } from "../../schemas/auth"
import { Button } from "@/components/ui/button"
import { useAuth } from "../../hooks/useAuth"
import { RequestError } from "@/components/ui/RequestError"
export function AuthForm({ signup }: { signup: boolean }) {
  const auth = useAuth(signup)
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(authSchema) })
  return (
    <form
      noValidate
      onSubmit={handleSubmit((values) => auth.mutate(values))}
      className="rounded-2xl border bg-card text-card-foreground p-7 shadow-sm"
    >
      <h1 className="text-center text-lg font-semibold">
        {signup ? "Create your account" : "Welcome back"}
      </h1>
      <p className="mb-6 mt-1 text-center text-[13px] text-muted-foreground">
        {signup ? "Sign up for Docly" : "Sign in to your Docly workspace"}
      </p>
      {signup && (
        <label className="mb-4 block text-[13px] font-medium">
          Name (optional)
          <input
            autoComplete="name"
            className="field mt-1.5"
            {...register("name")}
          />
          <span className="text-destructive">{errors.name?.message}</span>
        </label>
      )}
      {(["email", "password"] as const).map((key) => (
        <label key={key} className="mb-4 block text-[13px] font-medium">
          {key === "email" ? "Email address" : "Password"}
          <input
            {...register(key)}
            type={key}
            autoComplete={
              key === "email"
                ? "email"
                : signup
                  ? "new-password"
                  : "current-password"
            }
            placeholder={
              key === "email" ? "you@example.com" : "Enter your password"
            }
            className="field mt-1.5"
          />
          {errors[key] && (
            <span role="alert" className="text-destructive">
              {errors[key].message}
            </span>
          )}
        </label>
      ))}
      {auth.isError && <RequestError error={auth.error} />}
      <Button
        disabled={auth.isPending}
        className="h-10 w-full bg-foreground text-background hover:bg-foreground/90"
      >
        {auth.isPending
          ? "Please wait..."
          : signup
            ? "Create account"
            : "Sign in"}
      </Button>
    </form>
  )
}
