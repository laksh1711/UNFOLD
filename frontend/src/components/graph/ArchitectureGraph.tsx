import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Maximize2, MoreHorizontal, RotateCcw, Scan } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import type { GraphPayload } from "../../types";
import { FileNode } from "./FileNode";
import { layoutGraph } from "./layout";
import { StatsBar } from "./StatsBar";
import { TypeFilters } from "./TypeFilters";
import { NodeDetails } from "./NodeDetails";

const nodeTypes = { fileNode: FileNode };
const TYPE_FILTERS_COLLAPSED_KEY = "unfold:graph-type-filters-collapsed";

const EDGE_COLORS: Record<string, string> = {
  imports: "#60A5FA",
  extends: "#A78BFA",
  reexport: "#67E8F9",
};

export function ArchitectureGraph({
  repoId,
  graph,
  onModuleSelect,
}: {
  repoId: string;
  graph: GraphPayload;
  onModuleSelect: (fileId: string) => void;
}) {
  const hidden = useAppStore((s) => s.hiddenCategories);
  const selectedFileId = useAppStore((s) => s.selectedFileId);
  const setSelectedFileId = useAppStore((s) => s.setSelectedFileId);
  const resetFilters = useAppStore((s) => s.resetFilters);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [layoutVersion, setLayoutVersion] = useState(0);
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [filtersCollapsed, setFiltersCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(TYPE_FILTERS_COLLAPSED_KEY) === "true";
    } catch (error) {
      console.warn("Could not load the graph filter panel preference.", error);
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(TYPE_FILTERS_COLLAPSED_KEY, String(filtersCollapsed));
    } catch (error) {
      console.warn("Could not save the graph filter panel preference.", error);
    }
  }, [filtersCollapsed]);

  const laidOut = useMemo(() => {
    const nodes = graph.nodes.map((node) => ({
      ...node,
      type: "fileNode",
    })) as Node[];
    const edges = graph.edges.map((edge) => ({
      ...edge,
      animated: false,
      style: { stroke: EDGE_COLORS[edge.data?.relationship || "imports"] || "#60A5FA", strokeWidth: 1.1 },
    })) as Edge[];
    const rankdir = layoutVersion % 2 === 0 ? "LR" : "TB";
    return { nodes: layoutGraph(nodes, edges, rankdir), edges };
  }, [graph, layoutVersion]);

  const [nodes, setNodes, onNodesChange] = useNodesState(laidOut.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(laidOut.edges);

  useEffect(() => {
    setNodes(laidOut.nodes);
    setEdges(laidOut.edges);
  }, [laidOut, setEdges, setNodes]);

  const visibleIds = useMemo(() => {
    return new Set(
      laidOut.nodes
        .filter((node) => {
          const category = String(node.data.category);
          const hay = `${node.data.name} ${node.data.path}`.toLowerCase();
          const matchesSearch = !query || hay.includes(query.toLowerCase());
          return matchesSearch && !hidden.includes(category);
        })
        .map((node) => node.id),
    );
  }, [hidden, laidOut.nodes, query]);

  const displayNodes = useMemo(
    () =>
      nodes
        .filter((node) => visibleIds.has(node.id))
        .map((node) => {
          const related =
            !selectedFileId ||
            node.id === selectedFileId ||
            edges.some(
              (edge) =>
                (edge.source === selectedFileId && edge.target === node.id) ||
                (edge.target === selectedFileId && edge.source === node.id),
            );
          return {
            ...node,
            selected: node.id === selectedFileId,
            style: { opacity: related ? 1 : 0.28, transition: "opacity 180ms ease" },
          };
        }),
    [edges, nodes, selectedFileId, visibleIds],
  );

  const displayEdges = useMemo(
    () =>
      edges
        .filter((edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target))
        .map((edge) => {
          const active = !selectedFileId || edge.source === selectedFileId || edge.target === selectedFileId;
          return {
            ...edge,
            hidden: false,
            style: {
              stroke: EDGE_COLORS[String(edge.data?.relationship || "imports")] || "#60A5FA",
              strokeWidth: active ? 1.8 : 0.8,
              opacity: active ? 0.95 : 0.18,
            },
            labelStyle: { fill: "#9294A3", fontSize: 10 },
          };
        }),
    [edges, selectedFileId, visibleIds],
  );

  const counts = useMemo(() => {
    const result: Record<string, number> = {};
    for (const node of graph.nodes) {
      const cat = String(node.data.category);
      result[cat] = (result[cat] || 0) + 1;
    }
    return result;
  }, [graph.nodes]);

  const suggestions = useMemo(() => {
    if (!search.trim()) return [];
    const q = search.toLowerCase();
    return graph.nodes
      .filter((node) => `${node.data.name} ${node.data.path}`.toLowerCase().includes(q))
      .slice(0, 8);
  }, [graph.nodes, search]);

  const onNodeClick = useCallback(
    (_: unknown, node: Node) => {
      const fileIds = node.data.fileIds;
      if (node.data.isModule && Array.isArray(fileIds) && typeof fileIds[0] === "string") {
        onModuleSelect(fileIds[0]);
      } else {
        setSelectedFileId(node.id);
        setFocusNodeId(node.id);
      }
    },
    [onModuleSelect, setSelectedFileId],
  );

  return (
    <ReactFlowProvider>
    <div className="relative h-full min-h-[70vh] w-full">
      <ReactFlow
        nodes={displayNodes}
        edges={displayEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        nodeTypes={nodeTypes}
        fitView
        minZoom={0.2}
        maxZoom={1.6}
        colorMode="dark"
      >
        <Background color="#292A35" gap={22} size={1} />
        <MiniMap
          nodeColor={(node) => String(node.data.color || "#A78BFA")}
          maskColor="rgba(9,10,13,0.7)"
          pannable
          zoomable
        />
        <Controls showInteractive={false} />
      </ReactFlow>

      <div className="pointer-events-none absolute inset-0 p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-3">
            <TypeFilters
              counts={counts}
              collapsed={filtersCollapsed}
              onToggle={() => setFiltersCollapsed((collapsed) => !collapsed)}
            />
            <div className="pointer-events-auto relative w-[220px]">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    setQuery(search);
                    const match = suggestions[0];
                    if (match) {
                      resetFilters();
                      setSelectedFileId(match.id);
                      setFocusNodeId(match.id);
                    }
                  }
                }}
                placeholder="Search nodes"
                className="w-full rounded-lg border border-[#292A35] bg-[#14151B]/90 px-3 py-2 font-mono text-[12px] outline-none placeholder:text-[#666978]"
              />
              {suggestions.length > 0 ? (
                <div className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-[#292A35] bg-[#191A22]">
                  {suggestions.map((node) => (
                    <button
                      key={node.id}
                      className="block w-full truncate px-3 py-1.5 text-left font-mono text-[11px] hover:bg-[#14151B]"
                      onClick={() => {
                        resetFilters();
                        const fileIds = node.data.fileIds;
                        if (node.data.isModule && Array.isArray(fileIds) && typeof fileIds[0] === "string") {
                          onModuleSelect(fileIds[0]);
                        } else {
                          setSelectedFileId(node.id);
                          setFocusNodeId(node.id);
                        }
                        setSearch(String(node.data.name));
                        setQuery("");
                      }}
                    >
                      {String(node.data.path)}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
          <GraphTools
            onRegenerate={() => setLayoutVersion((v) => v + 1)}
            focusNodeId={focusNodeId}
            onFocused={() => setFocusNodeId(null)}
            fitKey={`${repoId}:${graph.nodes.length}:${graph.nodes[0]?.id || ""}`}
          />
        </div>
        <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-3">
          <StatsBar
            stats={graph.stats}
            visibleNodes={displayNodes.length}
            visibleEdges={displayEdges.length}
            scope={query ? `search:${query}` : hidden.length ? "filtered" : "all files"}
          />
          {graph.nodes.some((node) => node.data.isModule) ? null : <NodeDetails repoId={repoId} />}
        </div>
      </div>
    </div>
    </ReactFlowProvider>
  );
}

function GraphTools({
  onRegenerate,
  focusNodeId,
  onFocused,
  fitKey,
}: {
  onRegenerate: () => void;
  focusNodeId: string | null;
  onFocused: () => void;
  fitKey: string;
}) {
  const { fitView, setCenter, getNodes } = useReactFlow();
  useEffect(() => {
    const frame = requestAnimationFrame(() => fitView({ padding: 0.16, duration: 300 }));
    return () => cancelAnimationFrame(frame);
  }, [fitKey, fitView]);

  useEffect(() => {
    if (!focusNodeId) return;
    fitView({ nodes: [{ id: focusNodeId }], padding: 0.35, duration: 300, maxZoom: 1 });
    onFocused();
  }, [fitView, focusNodeId, onFocused]);

  return (
    <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-[#292A35] bg-[#14151B]/90 p-1">
      <Tool
        icon={<Scan size={14} />}
        label="Fit"
        onClick={() => fitView({ padding: 0.18, duration: 300 })}
      />
      <Tool
        icon={<Maximize2 size={14} />}
        label="Center"
        onClick={() => {
          const nodes = getNodes();
          if (!nodes.length) return;
          const xs = nodes.map((n) => n.position.x);
          const ys = nodes.map((n) => n.position.y);
          setCenter((Math.min(...xs) + Math.max(...xs)) / 2 + 118, (Math.min(...ys) + Math.max(...ys)) / 2 + 59, {
            zoom: 0.85,
            duration: 300,
          });
        }}
      />
      <Tool icon={<RotateCcw size={14} />} label="Regenerate" onClick={onRegenerate} />
      <Tool icon={<MoreHorizontal size={14} />} label="More" onClick={() => fitView({ padding: 0.3 })} />
    </div>
  );
}

function Tool({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1 rounded-md px-2 py-1.5 text-[11px] text-[#9294A3] hover:bg-[#191A22] hover:text-white"
    >
      {icon}
      {label}
    </button>
  );
}
