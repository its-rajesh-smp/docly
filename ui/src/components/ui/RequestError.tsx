import { getAPIError } from "@/utils/error"
export function RequestError({
  error,
  retry,
}: {
  error: unknown
  retry?: () => void
}) {
  return (
    <div role="alert" className="my-3 text-sm text-destructive">
      {getAPIError(error)}{" "}
      {retry && (
        <button type="button" className="underline" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  )
}
