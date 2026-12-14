import { DropdownMenu as Menu } from "radix-ui"
import { Ellipsis } from "lucide-react"
export function ItemMenu({
  name,
  editLabel,
  onSelect,
}: {
  name: string
  editLabel: string
  onSelect: (action: "edit" | "delete") => void
}) {
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={"Actions for " + name}
        className="relative rounded-md p-2 hover:bg-accent"
      >
        <Ellipsis size={18} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="end"
          className="min-w-32 rounded-xl border bg-background p-1 text-sm shadow-lg"
        >
          <Menu.Item
            className="rounded-lg p-2 outline-none focus:bg-accent"
            onSelect={() => onSelect("edit")}
          >
            {editLabel}
          </Menu.Item>
          <Menu.Item
            className="rounded-lg p-2 text-red-600 outline-none focus:bg-red-50"
            onSelect={() => onSelect("delete")}
          >
            Delete
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}
