import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  useViewport,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Maximize2, MoreHorizontal, RotateCcw, Scan } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";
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
  const fileSelection = useAppStore((s) => s.selectedFileId);
  const [symbolId, setSymbolId] = useState<string | null>(null);
  const symbols = useAppStore((s) => s.graphMode === "symbols");
  const selectedFileId = symbols ? (fileSelection ? symbolId : null) : fileSelection;
  const chatOpen = useAppStore((s) => s.chatOpen);
  const explorerOpen = useAppStore((s) => s.explorerOpen);
  const setSelectedFileId = useAppStore((s) => s.setSelectedFileId);
  const resetFilters = useAppStore((s) => s.resetFilters);
  const { theme } = useTheme();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [layoutVersion, setLayoutVersion] = useState(0);
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [includeIsolated, setShowIsolated] = useState(symbols);
  const noInternalEdges = graph.edges.length === 0;
  const showIsolated = includeIsolated || noInternalEdges;
  const [hideHubEdges, setHideHubEdges] = useState(false);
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
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
    })) as Node[];
    const edges = graph.edges.map((edge) => ({
      ...edge,
      animated: false,
      type: "smoothstep",
      pathOptions: { borderRadius: 6, offset: 20 },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
    })) as Edge[];
    const rankdir = "LR";
    void layoutVersion;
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

  // Identify high in-degree hub nodes (> 8 incoming edges, or top 3 if >= 3)
  const hubNodeIds = useMemo(() => {
    const inDegreeMap = new Map<string, number>();
    for (const edge of graph.edges) {
      inDegreeMap.set(edge.target, (inDegreeMap.get(edge.target) || 0) + 1);
    }
    const sorted = Array.from(inDegreeMap.entries()).sort((a, b) => b[1] - a[1]);
    const highInDegree = sorted.filter(([, count]) => count > 8).map(([id]) => id);
    const top3 = sorted.slice(0, 3).filter(([, count]) => count >= 3).map(([id]) => id);

    return new Set<string>([...highInDegree, ...top3]);
  }, [graph.edges]);

  // Direct connections for selected node (memoized for O(1) checks without re-rendering on hover)
  const directlyConnectedNodeIds = useMemo(() => {
    if (!selectedFileId) return null;
    const set = new Set<string>();
    set.add(selectedFileId);
    for (const edge of edges) {
      if (edge.source === selectedFileId) set.add(edge.target);
      else if (edge.target === selectedFileId) set.add(edge.source);
    }
    return set;
  }, [edges, selectedFileId]);

  const directlyConnectedEdgeIds = useMemo(() => {
    if (!selectedFileId) return null;
    const set = new Set<string>();
    for (const edge of edges) {
      if (edge.source === selectedFileId || edge.target === selectedFileId) {
        set.add(edge.id);
      }
    }
    return set;
  }, [edges, selectedFileId]);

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
          const isSelected = node.id === selectedFileId;
          const isRelated = !directlyConnectedNodeIds || directlyConnectedNodeIds.has(node.id);
          return {
            ...node,
            selected: isSelected,
            style: {
              opacity: isRelated ? 1 : 0.15,
              transition: "opacity 180ms ease",
            },
          };
        }),
    [directlyConnectedNodeIds, nodes, selectedFileId, visibleIds],
  );

  const displayEdges = useMemo(
    () =>
      edges
        .filter((edge) => {
          if (!visibleIds.has(edge.source) || !visibleIds.has(edge.target)) {
            return false;
          }
          if (hideHubEdges && hubNodeIds.has(edge.target)) {
            if (selectedFileId !== edge.target && selectedFileId !== edge.source) {
              return false;
            }
          }
          return true;
        })
        .map((edge) => {
          const isHovered = edge.id === hoveredEdgeId;
          const isSelectedConnection = directlyConnectedEdgeIds?.has(edge.id) ?? false;
          const isHighlighted = isHovered || isSelectedConnection;
          const isDimmed = Boolean(selectedFileId) && !isSelectedConnection;

          return {
            ...edge,
            hidden: false,
            type: "smoothstep",
            pathOptions: { borderRadius: 6, offset: 20 },
            zIndex: isHighlighted ? 20 : isDimmed ? 0 : 1,
            style: {
              stroke: isHighlighted ? "var(--edge-accent)" : "var(--edge-default)",
              strokeWidth: isHighlighted ? 1.75 : 1,
              opacity: isHighlighted ? 1 : isDimmed ? 0.15 : 0.6,
            },
            label: symbols ? edge.label : undefined,
          };
        }),
    [symbols, directlyConnectedEdgeIds, edges, hideHubEdges, hoveredEdgeId, hubNodeIds, selectedFileId, visibleIds],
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
        if (typeof node.data.fileId === "string") setSymbolId(node.id);
        setSelectedFileId(typeof node.data.fileId === "string" ? node.data.fileId : node.id);
        setFocusNodeId(node.id);
      }
    },
    [onModuleSelect, setSelectedFileId],
  );

  return (
    <ReactFlowProvider>
    <div className="relative h-full min-h-[70vh] w-full bg-[var(--graph-bg)]">
      <ReactFlow
        nodes={displayNodes}
        edges={displayEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        onEdgeMouseEnter={(_, edge) => setHoveredEdgeId(edge.id)}
        onEdgeMouseLeave={() => setHoveredEdgeId(null)}
        nodeTypes={nodeTypes}
        fitView={graph.nodes.length <= 500}
        onlyRenderVisibleElements={graph.nodes.length > 500}
        minZoom={0.01}
        maxZoom={1.6}
        colorMode={theme}
      >
        <Background variant={BackgroundVariant.Dots} color="var(--graph-dot)" gap={20} size={1.2} />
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
            <div className="pointer-events-auto relative w-[min(260px,calc(100vw-32px))] rounded-card border border-border bg-surface/85 p-2.5 shadow-card backdrop-blur-md">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    setQuery(search);
                    const match = suggestions[0];
                    if (match) {
                      resetFilters();
                      if (typeof match.data.fileId === "string") setSymbolId(match.id);
                      setSelectedFileId(typeof match.data.fileId === "string" ? match.data.fileId : match.id);
                      setFocusNodeId(match.id);
                    }
                  }
                }}
                placeholder="Search nodes"
                aria-label="Search graph files"
                className="w-full rounded-pill border border-border bg-surface/90 px-3.5 py-1.5 font-mono text-[12px] text-text shadow-sm outline-none placeholder:text-subtle focus:border-accent"
              />
              {suggestions.length > 0 ? (
                <div className="absolute z-10 mt-1 w-[calc(100%-1.25rem)] overflow-hidden rounded-card border border-border bg-surface/95 shadow-card backdrop-blur-md">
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
                          if (typeof node.data.fileId === "string") setSymbolId(node.id);
                          setSelectedFileId(typeof node.data.fileId === "string" ? node.data.fileId : node.id);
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
              <div className="mt-2 flex flex-col gap-1.5">
                <button
                  type="button"
                  disabled={noInternalEdges}
                  aria-pressed={showIsolated}
                  onClick={() => setShowIsolated((current) => !current)}
                  className={`flex items-center gap-2 rounded-pill border px-3 py-1.5 text-[12px] shadow-sm transition-colors ${
                    showIsolated ? "border-accent/30 bg-accent-soft text-accent" : "border-border bg-surface/80 text-muted hover:bg-surface"
                  }`}
                >
                  <span className={`h-3 w-3 rounded-full border ${showIsolated ? "border-accent bg-accent" : "border-subtle bg-surface"}`} />
                  {noInternalEdges && !symbols ? "No internal dependencies detected" : "Show isolated files"}
                </button>
                <button
                  type="button"
                  aria-pressed={hideHubEdges}
                  onClick={() => setHideHubEdges((current) => !current)}
                  className={`flex items-center justify-between gap-2 rounded-pill border px-3 py-1.5 text-[12px] shadow-sm transition-colors ${
                    hideHubEdges ? "border-accent/30 bg-accent-soft text-accent" : "border-border bg-surface/80 text-muted hover:bg-surface"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className={`h-3 w-3 rounded-full border ${hideHubEdges ? "border-accent bg-accent" : "border-subtle bg-surface"}`} />
                    <span>Hide hub edges</span>
                  </div>
                  {hubNodeIds.size > 0 ? (
                    <span className={`text-[10px] ${hideHubEdges ? "font-medium text-accent" : "text-subtle"}`}>
                      {hideHubEdges ? `${hubNodeIds.size} hidden` : `${hubNodeIds.size} hubs`}
                    </span>
                  ) : null}
                </button>
              </div>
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
            fitKey={`${repoId}:${visibleIds.size}:${graph.nodes.length}:${graph.nodes[0]?.id || ""}:${chatOpen || explorerOpen || selectedFileId ? "drawer" : "canvas"}`}
            hideHubEdges={hideHubEdges}
            onToggleHideHubEdges={() => setHideHubEdges((v) => !v)}
            hubCount={hubNodeIds.size}
          />
        </div>
        <div className="absolute bottom-3 left-16 right-[220px] flex items-end justify-center gap-3">
          <StatsBar
            stats={graph.stats}
            visibleNodes={displayNodes.length}
            visibleEdges={displayEdges.length}
            scope={
              query
                ? `search: ${query}`
                : hideHubEdges
                  ? `hubs hidden (${hubNodeIds.size})`
                  : hidden.length
                    ? "filtered"
                    : showIsolated
                      ? "all files"
                      : "connected"
            }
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
  hideHubEdges,
  onToggleHideHubEdges,
  hubCount,
}: {
  onRegenerate: () => void;
  focusNodeId: string | null;
  onFocused: () => void;
  fitKey: string;
  hideHubEdges: boolean;
  onToggleHideHubEdges: () => void;
  hubCount: number;
}) {
  const { fitView, setCenter, getNodes } = useReactFlow();
  const { zoom } = useViewport();
  const zoomPct = Math.round(zoom * 100);
  const centerOnNode = useCallback(() => {
    const visible = getNodes();
    const node = visible[Math.floor(visible.length / 2)];
    if (node) void setCenter(node.position.x + 110, node.position.y + 41, { zoom: 0.85 });
  }, [getNodes, setCenter]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (getNodes().length > 500) centerOnNode();
      else void fitView({ padding: 0.16, duration: 300 });
    });
    return () => cancelAnimationFrame(frame);
  }, [fitKey, fitView, getNodes, centerOnNode]);

  useEffect(() => {
    if (!focusNodeId) return;
    fitView({ nodes: [{ id: focusNodeId }], padding: 0.35, duration: 300, maxZoom: 1 });
    onFocused();
  }, [fitView, focusNodeId, onFocused]);

  return (
    <div className="pointer-events-auto flex items-center gap-1 rounded-pill border border-border bg-surface/85 p-1 shadow-card backdrop-blur-md">
      <Tool
        icon={<Scan size={14} />}
        label="Fit"
        onClick={() => fitView({ padding: 0.18, duration: 300 })}
      />
      <Tool
        icon={<Maximize2 size={14} />}
        label="Center"
        onClick={centerOnNode}
      />
      <span className="px-1.5 font-mono text-[11px] font-medium text-subtle" title="Current zoom level">
        {zoomPct}%
      </span>
      <Tool icon={<RotateCcw size={14} />} label="Regenerate" onClick={onRegenerate} />
      <div className="mx-0.5 h-3.5 w-px bg-border" />
      <button
        type="button"
        aria-pressed={hideHubEdges}
        onClick={onToggleHideHubEdges}
        title={
          hideHubEdges
            ? `Hub edges are hidden (${hubCount} files). Click to show all edges.`
            : `Hide edges into ${hubCount} high in-degree hub files to reduce congestion.`
        }
        className={`flex items-center gap-1.5 rounded-pill px-2.5 py-1 text-[11px] transition-colors ${
          hideHubEdges
            ? "bg-accent-soft font-medium text-accent"
            : "text-muted hover:bg-surface-muted hover:text-text"
        }`}
      >
        <span
          className={`h-2 w-2 rounded-full transition-colors ${
            hideHubEdges ? "bg-accent" : "bg-subtle"
          }`}
        />
        <span>Hide hub edges</span>
        {hideHubEdges && hubCount > 0 ? (
          <span className="rounded-pill bg-accent/15 px-1.5 py-0.2 text-[10px] font-medium text-accent">
            {hubCount} {hubCount === 1 ? "hub file hidden" : "hub files hidden"}
          </span>
        ) : null}
      </button>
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
      className="flex items-center gap-1 rounded-pill px-2 py-1 text-[11px] text-muted hover:bg-surface-muted hover:text-text"
    >
      {icon}
      {label}
    </button>
  );
}
