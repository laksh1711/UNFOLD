import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { FileNodeData } from "../../types";

export function FileNode({ data, selected }: NodeProps) {
  const node = data as FileNodeData;
  const category = node.category.toLowerCase();
  const typeClass = category.includes("component")
    ? "file-node-type-component"
    : category.includes("page") || category.includes("route")
      ? "file-node-type-page"
      : category.includes("api")
        ? "file-node-type-api"
        : category.includes("config")
          ? "file-node-type-config"
          : category.includes("style")
            ? "file-node-type-style"
            : "file-node-type-other";

  return (
    <div
      className={`file-node ${typeClass} w-[220px] px-3 py-2.5 ${selected ? "is-selected" : ""}`}
      title={node.path}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-0" />
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 truncate text-[13px] font-medium text-text" title={node.name}>
          {node.name}
        </div>
        <span className="file-node-badge shrink-0 rounded-pill border px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide">
          {node.category}
        </span>
      </div>
      <div className="mt-1 truncate text-[11px] text-muted">
        {node.fileId ? node.path : `${node.linesOfCode} LOC · ${node.dependencyCount} internal imports`}
      </div>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-0" />
    </div>
  );
}
