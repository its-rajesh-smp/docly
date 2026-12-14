import { create } from "zustand"
import type { Folder } from "../types/folder"
interface Drive {
  folders: Folder[]
  save: (folder: Folder) => void
  remove: (id: string) => void
  reset: () => void
}
const initial: Folder[] = [
  {
    id: "reports",
    name: "Business reports",
    description: "Annual reports, financials and product plans.",
    files: [
      "Annual Report 2025.pdf",
      "Product Roadmap.docx",
      "Q4 Financials.xlsx",
    ].map((name, i) => ({
      name,
      id: String(i),
      size: ["2.4 MB", "856 KB", "1.2 MB"][i],
    })),
  },
  {
    id: "research",
    name: "Research",
    description: "Reading notes and reference material.",
    files: [],
  },
]
export const useDrive = create<Drive>((set) => ({
  folders: initial,
  reset: () => set({ folders: initial }),
  save: (folder) =>
    set(({ folders }) => ({
      folders: folders.some((f) => f.id === folder.id)
        ? folders.map((f) => (f.id === folder.id ? folder : f))
        : [folder, ...folders],
    })),
  remove: (id) =>
    set(({ folders }) => ({ folders: folders.filter((f) => f.id !== id) })),
}))
