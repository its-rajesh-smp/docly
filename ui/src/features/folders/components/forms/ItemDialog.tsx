import { Dialog } from "radix-ui"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { itemSchema } from "../../schemas/item"
import { Button } from "@/components/ui/button"
interface Props {
  kind: "folder" | "file"
  name?: string
  description?: string
  deleting?: boolean
  close: () => void
  submit: (name: string, description: string) => void
}
export function ItemDialog({
  kind,
  name = "",
  description = "",
  deleting,
  close,
  submit,
}: Props) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(itemSchema),
    defaultValues: { name, description },
  })
  const title =
    (deleting
      ? "Delete"
      : !name
        ? "New"
        : kind === "folder"
          ? "Edit"
          : "Rename") +
    " " +
    kind
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/30" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 max-h-[95dvh] w-[min(92vw,420px)] -translate-1/2 overflow-auto rounded-2xl bg-background p-6 shadow-xl"
        >
          <Dialog.Title className="mb-5 text-lg font-semibold">
            {title}
          </Dialog.Title>
          <form
            className="space-y-4 text-sm"
            onSubmit={
              deleting
                ? (e) => {
                    e.preventDefault()
                    submit(name, description)
                    close()
                  }
                : handleSubmit((data) => {
                    submit(data.name, data.description ?? "")
                    close()
                  })
            }
          >
            {deleting ? (
              <p className="break-words">
                Delete {name}
                {kind === "folder" ? " and all its files" : ""}?
              </p>
            ) : (
              <>
                <label className="block">
                  Name
                  <input className="field mt-2" {...register("name")} />
                  <span className="text-red-600">{errors.name?.message}</span>
                </label>
                {kind === "folder" && (
                  <label className="block">
                    Description
                    <textarea
                      className="field mt-2"
                      rows={3}
                      {...register("description")}
                    />
                    <span className="text-red-600">
                      {errors.description?.message}
                    </span>
                  </label>
                )}
              </>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button className={deleting ? "bg-red-600 hover:bg-red-700" : ""}>
                {deleting ? "Delete" : name ? "Save changes" : "Create folder"}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
