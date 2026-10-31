import type { GraphPayload } from "../../types";

export function StatsBar({
  stats,
  visibleNodes,
  visibleEdges,
  scope,
}: {
  stats: GraphPayload["stats"];
  visibleNodes: number;
  visibleEdges: number;
  scope: string;
}) {
  const items = [
    ["Nodes", String(stats.nodeCount)],
    ["Edges", String(stats.edgeCount)],
    ["Density", stats.density.toFixed(3)],
    ["Scope", scope],
    ["Visible nodes", String(visibleNodes)],
    ["Visible edges", String(visibleEdges)],
    ["Internal", String(stats.internalDependencies)],
    ["External", String(stats.externalDependencies)],
  ];
  return (
    <div className="pointer-events-auto flex flex-wrap items-center gap-4 rounded-lg border border-[#292A35] bg-[#14151B]/90 px-3 py-2 text-[11px] backdrop-blur">
      {items.map(([label, value]) => (
        <div key={label} className="flex items-center gap-2">
          <span className="uppercase tracking-wider text-[#666978]">{label}</span>
          <span className="font-mono text-[#E8E9F0]">{value}</span>
        </div>
      ))}
    </div>
  );
}
