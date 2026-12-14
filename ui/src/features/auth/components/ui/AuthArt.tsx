import { Layers } from "lucide-react"
export function Wordmark() {
  return (
    <div className="flex items-center gap-3 font-mono text-xs uppercase tracking-[.3em]">
      <Layers size={22} />
      Docly
    </div>
  )
}
export function AuthArt() {
  const scene = Number(new URLSearchParams(location.search).get("scene"))
  const index = [1, 2].includes(scene) ? scene : 0
  return (
    <aside
      className={[
        "relative hidden overflow-hidden text-stone-900 lg:block",
        ["bg-[#ebe8fc]", "bg-[#e4f6f3]", "bg-[#fff1db]"][index],
      ].join(" ")}
    >
      <div className="px-12 pt-[min(7vh,60px)]">
        <Wordmark />
        <p className="mt-[6vh] max-w-lg text-[22px] font-medium leading-[1.45] tracking-tight">
          Your documents, organized in folders.
        </p>
        <p className="mt-3 text-[15px] text-stone-600">
          Upload your files and download them whenever you need them.
        </p>
      </div>
      <img
        alt=""
        fetchPriority="high"
        className="absolute inset-x-0 bottom-0 h-auto max-h-[45%] w-full"
        src={"/lake" + index + ".webp"}
      />
    </aside>
  )
}
