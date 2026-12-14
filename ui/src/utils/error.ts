import axios from "axios"
export function getAPIError(error: unknown) {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message
    if (typeof message === "string") return message
    if (Array.isArray(message))
      return message.map((item) => item.message ?? item).join(" ")
    return error.response
      ? "Request failed. Please try again."
      : "Cannot reach the server. Check your connection and try again."
  }
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again."
}
