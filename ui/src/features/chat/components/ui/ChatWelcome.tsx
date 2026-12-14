import { ListChecks, Lightbulb, ChartColumn } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PaperStack } from "./PaperStack"

const prompts = [
  { icon: ListChecks, label: "Summarize my files" },
  { icon: Lightbulb, label: "Find key insights" },
  { icon: ChartColumn, label: "Compare the numbers" },
]

export function ChatWelcome({ send }: { send: (text: string) => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
      <PaperStack />
      <h3 className="mt-5 text-3xl font-semibold tracking-tight lg:text-4xl">
        Chat with your documents
      </h3>
      <p className="mt-3 text-muted-foreground">
        Ask a question and get answers with sources.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-2">
        {prompts.map(({ icon: Icon, label }) => (
          <Button
            key={label}
            onClick={() => send(label)}
            variant="outline"
            className="h-10 rounded-full shadow-none disabled:opacity-100"
          >
            <Icon className="text-primary" />
            {label}
          </Button>
        ))}
      </div>
    </div>
  )
}
