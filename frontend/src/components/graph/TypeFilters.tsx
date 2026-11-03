import {
  Boxes,
  FileCode,
  FileJson,
  Layout,
  PanelLeftClose,
  PanelLeftOpen,
  Puzzle,
  Server,
  Settings,
  Workflow,
} from "lucide-react";
import { useAppStore } from "../../store/useAppStore";

const ICONS: Record<string, typeof Puzzle> = {
  Component: Puzzle,
  Page: Layout,
  Store: Boxes,
  API: Server,
  Utility: Workflow,
  Schema: FileJson,
  Config: Settings,
  File: FileCode,
};

const COLORS: Record<string, string> = {
  Component: "#A78BFA",
  Page: "#60A5FA",
  Store: "#FBBF24",
  API: "#FB7185",
  Utility: "#67E8F9",
  Schema: "#2DD4BF",
  Config: "#9294A3",
  File: "#C4B5FD",
};

export function TypeFilters({
  counts,
  collapsed,
  onToggle,
}: {
  counts: Record<string, number>;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const hidden = useAppStore((s) => s.hiddenCategories);
  const toggle = useAppStore((s) => s.toggleCategory);
  const reset = useAppStore((s) => s.resetFilters);
  const categories = Object.keys(counts).sort();

  return (
    <div className="pointer-events-auto relative w-[220px]">
      <div
        aria-hidden={collapsed}
        className={`overflow-hidden transition-[max-height] duration-200 ease-in-out ${
          collapsed ? "max-h-0" : "max-h-[min(70vh,500px)]"
        }`}
      >
        <aside
          inert={collapsed}
          className={`w-[220px] overflow-y-auto rounded-xl border border-[#292A35] bg-[#14151B]/92 p-3 shadow-[0_12px_40px_rgba(0,0,0,0.45)] backdrop-blur transition-transform duration-200 ease-in-out ${
            collapsed ? "-translate-x-[232px]" : "translate-x-0"
          }`}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9294A3]">Type Filters</h2>
            <div className="flex shrink-0 items-center gap-2">
              <button onClick={reset} className="text-[10px] text-[#67E8F9] hover:underline">
                Reset: Show All
              </button>
              <button
                type="button"
                aria-label="Collapse Type Filters"
                title="Collapse Type Filters"
                onClick={onToggle}
                className="rounded p-1 text-[#9294A3] hover:bg-[#191A22] hover:text-white"
              >
                <PanelLeftClose size={14} />
              </button>
            </div>
          </div>
          <div className="space-y-1">
            {categories.map((category) => {
              const Icon = ICONS[category] ?? FileCode;
              const on = !hidden.includes(category);
              return (
                <label
                  key={category}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1.5 hover:bg-[#191A22]"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded border border-[#292A35] bg-[#101116]">
                    <Icon size={13} color={COLORS[category] || "#A78BFA"} />
                  </span>
                  <span className="flex-1 text-[12px] text-[#E8E9F0]">{category}</span>
                  <span className="font-mono text-[11px] text-[#666978]">{counts[category]}</span>
                  <input type="checkbox" checked={on} onChange={() => toggle(category)} className="accent-[#A78BFA]" />
                </label>
              );
            })}
          </div>
        </aside>
      </div>
      {collapsed ? (
        <button
          type="button"
          aria-label="Expand Type Filters"
          title="Expand Type Filters"
          onClick={onToggle}
          className="absolute left-0 top-0 rounded-lg border border-[#292A35] bg-[#14151B]/95 p-2 text-[#9294A3] shadow-lg hover:bg-[#191A22] hover:text-white"
        >
          <PanelLeftOpen size={14} />
        </button>
      ) : null}
    </div>
  );
}
