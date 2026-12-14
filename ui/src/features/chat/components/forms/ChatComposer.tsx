import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { questionSchema } from "../../schemas/question"
import { ArrowUp } from "lucide-react"
import { Button } from "@/components/ui/button"

export function ChatComposer({
  send,
  busy,
}: {
  busy: boolean
  send: (text: string) => void
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ resolver: zodResolver(questionSchema) })
  return (
    <form
      onSubmit={handleSubmit(({ question }) => {
        send(question)
        reset()
      })}
      className="mx-auto w-full max-w-3xl"
    >
      <div className="flex items-center gap-3 rounded-2xl border border-zinc-300 bg-white p-3 pl-5 shadow-[0_4px_20px_#2d18500a] focus-within:border-primary">
        <input
          maxLength={2000}
          {...register("question")}
          aria-label="Question"
          placeholder="Ask about your documents..."
          className="min-w-0 flex-1 outline-none placeholder:text-muted-foreground"
        />
        <Button
          disabled={busy}
          size="icon"
          aria-label="Send question"
          className="size-10 rounded-xl disabled:opacity-100"
        >
          <ArrowUp className="size-5" />
        </Button>
      </div>
      <p className="mt-3 text-center text-xs text-muted-foreground">
        {errors.question?.message ??
          "Each question stands alone. Check answers against the cited passages."}
      </p>
    </form>
  )
}
