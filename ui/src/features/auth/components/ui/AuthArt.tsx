import { Layers } from "lucide-react";
export function Wordmark() {
  return (
    <div className="flex items-center gap-3 font-mono text-xs uppercase tracking-[.3em]">
      <Layers size={22} />
      Docly
    </div>
  );
}
export function AuthArt() {
  const scene = Number(new URLSearchParams(location.search).get("scene"));
  const index = [1, 2].includes(scene) ? scene : 0;
  return (
    <aside
      className="hidden min-h-0 flex-col text-stone-900 lg:flex"
      style={{ backgroundColor: ["#f2f1fa", "#f4fbfb", "#fefbee"][index] }}
    >
      <div className="px-12 pt-[min(7vh,60px)]">
        <Wordmark />
        <h2 className="mt-[5vh] max-w-[480px] text-[22px] font-medium leading-[1.45] tracking-[-0.02em]">
          Ask a question across a folder of documents and see where the answer
          came from.
        </h2>
        <p className="mt-3 text-[15px] text-stone-600">Folder chat in Docly</p>
        <div className="my-[min(4vh,36px)] h-px w-16 bg-stone-900/15" />
        <div className="space-y-4 pb-3 text-[15px] text-stone-600">
          <p>Keep related files together.</p>
          <p className="pl-6">Follow citations back to the original pages.</p>
        </div>
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <img
          alt=""
          fetchPriority="high"
          className="absolute inset-x-0 bottom-0 h-auto w-full"
          style={{
            maxHeight: "100%",
            maskImage: "linear-gradient(transparent,black 6%)",
          }}
          src={"/shore" + index + ".webp"}
        />
      </div>
    </aside>
  );
}
