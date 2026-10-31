import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { FileNodeData } from "../../types";

export function FileNode({ data, selected }: NodeProps) {
  const node = data as FileNodeData;
  const color = node.color || "#A78BFA";
  return (
    <div
      className="w-[228px] rounded-lg border bg-[#14151B]/95 px-3 py-2.5 shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
      style={{
        borderColor: selected ? color : "#292A35",
        boxShadow: selected ? `0 0 0 1px ${color}, 0 0 18px ${color}33` : undefined,
      }}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-0" style={{ background: color }} />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate font-mono text-[13px] text-[#E8E9F0]">{node.name}</div>
          <div className="truncate font-mono text-[10px] text-[#666978]">{node.path}</div>
        </div>
        <span
          className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide"
          style={{ color, background: `${color}22`, border: `1px solid ${color}55` }}
        >
          {node.category}
        </span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <Metric label="LOC" value={String(node.linesOfCode)} />
        <Metric label="Deps" value={String(node.dependencyCount)} />
        <Metric label="Rank" value={String(node.rank)} />
      </div>
      <div className="mt-2 flex items-center justify-between text-[10px] text-[#666978]">
        <span className="uppercase tracking-wide">{node.status}</span>
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: color, boxShadow: `0 0 8px ${color}` }} />
      </div>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-0" style={{ background: color }} />
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-[#292A35] bg-[#101116] px-1.5 py-1">
      <div className="font-mono text-[11px] text-[#E8E9F0]">{value}</div>
      <div className="text-[8px] uppercase tracking-wider text-[#666978]">{label}</div>
    </div>
  );
}
