import { DropdownMenu as Menu } from "radix-ui"
import { Ellipsis } from "lucide-react"
export function ItemMenu({
  name,
  editLabel,
  onReplace,
  onSelect,
}: {
  name: string
  onReplace?: () => void
  editLabel: string
  onSelect: (action: "edit" | "delete") => void
}) {
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={"Actions for " + name}
        className="relative rounded-md p-2 hover:bg-muted"
      >
        <Ellipsis size={18} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="end"
          className="min-w-32 rounded-xl border bg-popover text-popover-foreground p-1 text-sm shadow-lg"
        >
          <Menu.Item
            className="rounded-lg p-2 outline-none focus:bg-accent focus:text-accent-foreground"
            onSelect={() => onSelect("edit")}
          >
            {editLabel}
          </Menu.Item>
          {onReplace && (
            <Menu.Item
              className="rounded-lg p-2 outline-none focus:bg-accent focus:text-accent-foreground"
              onSelect={onReplace}
            >
              Upload new version
            </Menu.Item>
          )}
          <Menu.Item
            className="rounded-lg p-2 text-destructive outline-none focus:bg-destructive/10"
            onSelect={() => onSelect("delete")}
          >
            Delete
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}
