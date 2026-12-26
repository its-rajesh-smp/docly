import { getAPIError } from "@/utils/error"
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
  submit: (name: string, description: string) => Promise<void>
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
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(itemSchema(kind)),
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
        if (!open && !isSubmitting) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/30" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 max-h-[95dvh] w-[min(92vw,420px)] -translate-1/2 overflow-auto rounded-2xl bg-popover text-popover-foreground p-6 shadow-xl"
        >
          <Dialog.Title className="mb-5 text-lg font-semibold">
            {title}
          </Dialog.Title>
          <form
            className="space-y-4 text-sm"
            onSubmit={handleSubmit(async (data) => {
              try {
                await submit(data.name, data.description ?? "")
                close()
              } catch (error) {
                setError("root", { message: getAPIError(error) })
              }
            })}
          >
            {deleting ? (
              <p className="break-words">
                Delete {name}?{" "}
                {kind === "folder"
                  ? "Remove all files before deleting this folder."
                  : "This permanently deletes the file from storage."}
              </p>
            ) : (
              <>
                <label className="block">
                  Name
                  <input className="field mt-2" {...register("name")} />
                  <span className="text-destructive">
                    {errors.name?.message}
                  </span>
                </label>
                {kind === "folder" && (
                  <label className="block">
                    Description
                    <textarea
                      className="field mt-2"
                      rows={3}
                      {...register("description")}
                    />
                    <span className="text-destructive">
                      {errors.description?.message}
                    </span>
                  </label>
                )}
              </>
            )}
            {errors.root && (
              <p role="alert" className="text-destructive">
                {errors.root.message}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                disabled={isSubmitting}
                type="button"
                variant="outline"
                onClick={close}
              >
                Cancel
              </Button>
              <Button
                disabled={isSubmitting}
                variant={deleting ? "destructive" : "default"}
              >
                {deleting ? "Delete" : name ? "Save changes" : "Create " + kind}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
