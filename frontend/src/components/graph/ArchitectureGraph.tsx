import {
  Background,
  BackgroundVariant,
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

const nodeTypes = { fileNode: FileNode };
const TYPE_FILTERS_COLLAPSED_KEY = "unfold:graph-type-filters-collapsed";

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
  const chatOpen = useAppStore((s) => s.chatOpen);
  const explorerOpen = useAppStore((s) => s.explorerOpen);
  const setSelectedFileId = useAppStore((s) => s.setSelectedFileId);
  const resetFilters = useAppStore((s) => s.resetFilters);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [layoutVersion, setLayoutVersion] = useState(0);
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [showIsolated, setShowIsolated] = useState(false);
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
      type: "default",
      style: { stroke: "var(--border)", strokeWidth: 1.1 },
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

  const connectedIds = useMemo(() => {
    const connected = new Set<string>();
    for (const edge of edges) {
      connected.add(edge.source);
      connected.add(edge.target);
    }
    return connected;
  }, [edges]);

  const visibleIds = useMemo(() => {
    return new Set(
      laidOut.nodes
        .filter((node) => {
          const category = String(node.data.category);
          const hay = `${node.data.name} ${node.data.path}`.toLowerCase();
          const matchesSearch = !query || hay.includes(query.toLowerCase());
          const includeIsolated = showIsolated || Boolean(node.data.isModule) || connectedIds.has(node.id);
          return matchesSearch && !hidden.includes(category) && includeIsolated;
        })
        .map((node) => node.id),
    );
  }, [connectedIds, hidden, laidOut.nodes, query, showIsolated]);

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
          const directlyConnected =
            edge.source === selectedFileId || edge.target === selectedFileId;
          const active = !selectedFileId || directlyConnected || edge.id === hoveredEdgeId;
          const showLabel = directlyConnected || edge.id === hoveredEdgeId;
          return {
            ...edge,
            hidden: false,
            style: {
              stroke: active ? "var(--accent)" : "var(--border)",
              strokeWidth: active ? 1.7 : 1,
              opacity: active ? 0.9 : 0.25,
            },
            label: showLabel ? edge.label || String(edge.data?.relationship || "imports") : undefined,
            labelStyle: { fill: "var(--text-muted)", fontSize: 10 },
            labelBgStyle: { fill: "var(--surface)", fillOpacity: 0.95 },
            labelBgPadding: [4, 3] as [number, number],
          };
        }),
    [edges, hoveredEdgeId, selectedFileId, visibleIds],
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
    <div className="relative h-full min-h-[70vh] w-full bg-bg">
      <ReactFlow
        nodes={displayNodes}
        edges={displayEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        onEdgeMouseEnter={(_, edge) => setHoveredEdgeId(edge.id)}
        onEdgeMouseLeave={() => setHoveredEdgeId(null)}
        nodeTypes={nodeTypes}
        fitView
        minZoom={0.2}
        maxZoom={1.6}
        colorMode="light"
      >
        <Background variant={BackgroundVariant.Dots} color="var(--border)" gap={24} size={1} />
        <MiniMap
          nodeColor={(node) => {
            const category = String(node.data.category).toLowerCase();
            if (category.includes("component")) return "var(--file-component)";
            if (category.includes("page") || category.includes("route")) return "var(--file-page)";
            if (category.includes("api")) return "var(--file-api)";
            if (category.includes("config")) return "var(--file-config)";
            if (category.includes("style")) return "var(--file-style)";
            return "var(--file-other)";
          }}
          maskColor="var(--surface-mask)"
          pannable
          zoomable
        />
        <Controls showInteractive={false} position="bottom-left" />
      </ReactFlow>

      <div className="pointer-events-none absolute inset-0 p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-3">
            <div className="pointer-events-auto relative w-[min(260px,calc(100vw-32px))]">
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
                aria-label="Search graph files"
                className="w-full rounded-control border border-border bg-surface px-3 py-2 font-mono text-[12px] text-text shadow-card outline-none placeholder:text-subtle focus:border-accent"
              />
              {suggestions.length > 0 ? (
                <div className="absolute z-10 mt-1 w-full overflow-hidden rounded-control border border-border bg-surface shadow-card">
                  {suggestions.map((node) => (
                    <button
                      key={node.id}
                      className="block w-full truncate px-3 py-2 text-left font-mono text-[11px] text-text-muted hover:bg-surface-muted"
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
              <button
                type="button"
                aria-pressed={showIsolated}
                onClick={() => setShowIsolated((current) => !current)}
                className={`mt-2 flex items-center gap-2 rounded-control border px-2.5 py-1.5 text-[12px] shadow-card ${
                  showIsolated ? "border-accent/30 bg-accent-soft text-accent" : "border-border bg-surface text-muted"
                }`}
              >
                <span className={`h-3.5 w-3.5 rounded-control border ${showIsolated ? "border-accent bg-accent" : "border-subtle bg-surface"}`} />
                Show isolated files
              </button>
            </div>
            <TypeFilters
              counts={counts}
              collapsed={filtersCollapsed}
              onToggle={() => setFiltersCollapsed((collapsed) => !collapsed)}
            />
          </div>
          <GraphTools
            onRegenerate={() => setLayoutVersion((v) => v + 1)}
            focusNodeId={focusNodeId}
            onFocused={() => setFocusNodeId(null)}
            fitKey={`${repoId}:${graph.nodes.length}:${graph.nodes[0]?.id || ""}:${chatOpen || explorerOpen || selectedFileId ? "drawer" : "canvas"}`}
          />
        </div>
        <div className="absolute bottom-3 left-16 right-[220px] flex items-end justify-center gap-3">
          <StatsBar
            stats={graph.stats}
            visibleNodes={displayNodes.length}
            visibleEdges={displayEdges.length}
            scope={query ? `search: ${query}` : hidden.length ? "filtered" : showIsolated ? "all files" : "connected"}
          />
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
    <div className="pointer-events-auto flex items-center gap-1 rounded-card border border-border bg-surface/95 p-1 shadow-card backdrop-blur">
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
          setCenter((Math.min(...xs) + Math.max(...xs)) / 2 + 110, (Math.min(...ys) + Math.max(...ys)) / 2 + 41, {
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
    type="button"
      onClick={onClick}
    title={label === "More" ? "Fit the graph with extra canvas padding" : `${label} graph view`}
    className="flex items-center gap-1 rounded-control px-2 py-1.5 text-[11px] text-muted hover:bg-surface-muted hover:text-text"
    >
      {icon}
      {label}
    </button>
  );
}
