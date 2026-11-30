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
  Component: "var(--file-component)",
  Page: "var(--file-page)",
  Store: "var(--file-config)",
  API: "var(--file-api)",
  Utility: "var(--file-other)",
  Schema: "var(--file-page)",
  Config: "var(--file-config)",
  File: "var(--file-other)",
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
          className={`w-[220px] overflow-y-auto rounded-card border border-border bg-surface/85 p-3 shadow-card backdrop-blur-md transition-transform duration-200 ease-in-out ${
            collapsed ? "-translate-x-[232px]" : "translate-x-0"
          }`}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Type Filters</h2>
            <div className="flex shrink-0 items-center gap-2">
              <button onClick={reset} className="text-[11px] text-accent hover:underline">
                Reset: Show All
              </button>
              <button
                type="button"
                aria-label="Collapse Type Filters"
                title="Collapse Type Filters"
                onClick={onToggle}
                className="rounded-control p-1 text-muted hover:bg-surface-muted hover:text-text"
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
                  className="flex cursor-pointer items-center gap-2 rounded-control px-1.5 py-1.5 hover:bg-surface-muted"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-control border border-border bg-surface-muted">
                    <Icon size={13} color={COLORS[category] || "var(--accent)"} />
                  </span>
                  <span className="flex-1 text-[12px] text-text">{category}</span>
                  <span className="text-[11px] text-subtle">{counts[category]}</span>
                  <input type="checkbox" checked={on} onChange={() => toggle(category)} className="accent-accent" />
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
          className="absolute left-0 top-0 rounded-control border border-border bg-surface p-2 text-muted shadow-card hover:bg-surface-muted hover:text-text"
        >
          <PanelLeftOpen size={14} />
        </button>
      ) : null}
    </div>
  );
}
