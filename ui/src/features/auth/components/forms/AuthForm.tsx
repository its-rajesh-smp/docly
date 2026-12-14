import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { authSchema } from "../../schemas/auth"
import { Button } from "@/components/ui/button"
import { useNavigate } from "react-router-dom"
export function AuthForm({ signup }: { signup: boolean }) {
  const navigate = useNavigate()
  const enter = () => navigate("/folders")
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(authSchema) })
  return (
    <form
      noValidate
      onSubmit={handleSubmit(enter)}
      className="rounded-2xl border bg-background p-7 shadow-sm"
    >
      <h1 className="text-center text-lg font-semibold">
        {signup ? "Create your account" : "Welcome back"}
      </h1>
      <p className="mb-6 mt-1 text-center text-[13px] text-muted-foreground">
        {signup ? "Sign up for Docly" : "Sign in to your Docly workspace"}
      </p>
      <Button
        type="button"
        onClick={enter}
        variant="outline"
        className="h-10 w-full"
      >
        <span aria-hidden className="text-lg font-bold text-blue-500">
          G
        </span>
        Continue with Google
      </Button>
      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
        or
      </div>
      {(["email", "password"] as const).map((key) => (
        <label key={key} className="mb-4 block text-[13px] font-medium">
          {key === "email" ? "Email address" : "Password"}
          <input
            {...register(key)}
            type={key}
            autoComplete="off"
            placeholder={
              key === "email" ? "you@example.com" : "Enter your password"
            }
            className="field mt-1.5"
          />
          {errors[key] && (
            <span role="alert" className="text-red-500">
              {errors[key].message}
            </span>
          )}
        </label>
      ))}
      <Button className="h-10 w-full bg-foreground text-background hover:bg-foreground/90">
        {signup ? "Create account" : "Sign in"}
      </Button>
    </form>
  )
}
