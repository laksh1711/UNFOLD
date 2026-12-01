import { useEffect, useRef, useState } from "react";
import { BookOpen, FolderTree, Network } from "lucide-react";
import { useParams } from "react-router-dom";
import { ArchitectureGraph } from "../components/graph/ArchitectureGraph";
import { LoadingSkeleton } from "../components/layout/LoadingSkeleton";
import { api } from "../services/api";
import { useAppStore } from "../store/useAppStore";
import type { GraphPayload } from "../types";

export function GraphPage() {
  const { repoId = "" } = useParams();
  const mode = useAppStore((state) => state.graphMode);
  const setMode = useAppStore((state) => state.setGraphMode);
  const setSelectedFileId = useAppStore((state) => state.setSelectedFileId);
  const [graph, setGraph] = useState<GraphPayload | null>(null);
  const [loadedKey, setLoadedKey] = useState("");
  const [error, setError] = useState("");
  const cache = useRef(new Map<string, GraphPayload>());
  const version = useAppStore((state) => state.repo?.graph_version);
  const requestKey = `${repoId}:${version ?? "original"}:${mode}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    const cached = cache.current.get(requestKey);
    if (cached) {
      setGraph(cached);
      setError("");
      setLoadedKey(requestKey);
      return;
    }
    let active = true;
    api
      .graph(repoId, mode)
      .then((result) => {
        if (active) {
          cache.current.set(requestKey, result);
          setGraph(result);
          setError("");
        }
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load architecture graph.");
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });
    return () => {
      active = false;
    };
  }, [repoId, mode, requestKey]);

  function openModule(fileId: string) {
    setSelectedFileId(fileId);
    setMode("files");
  }

  return (
    <section className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-4 py-2">
        <div>
          <h1 className="text-[13px] font-semibold text-text">Architecture</h1>
          <p className="text-[12px] text-muted">{mode === "symbols" ? "Python functions, classes and methods · calls, containment and inheritance" : "Explore statically detected repository relationships."}</p>
        </div>
        <div className="flex items-center gap-1 rounded-control border border-border bg-surface-muted p-1">
          <ModeButton active={mode === "files"} onClick={() => {
            setSelectedFileId(null);
            setMode("files");
          }} icon={<Network size={13} />}>
            File graph
          </ModeButton>
          <ModeButton active={mode === "symbols"} onClick={() => {
            setSelectedFileId(null);
            setMode("symbols");
          }} icon={<Network size={13} />}>Functions &amp; classes</ModeButton>
          <ModeButton active={mode === "overview"} onClick={() => {
            setSelectedFileId(null);
            setMode("overview");
          }} icon={<FolderTree size={13} />}>
            Overview
          </ModeButton>
        </div>
      </header>
      <div className="relative min-h-0 flex-1">
        {loading ? (
          <div className="absolute inset-0 z-10 grid place-items-center bg-surface/90 p-6">
            <LoadingSkeleton label="Loading architecture" />
          </div>
        ) : null}
        {error ? (
          <div role="alert" className="absolute inset-0 z-10 grid place-items-center bg-bg px-6 text-center">
            <div>
              <p className="text-sm text-danger">{error}</p>
              <p className="mt-2 text-xs text-muted">Check that the backend is running and this repository is analyzed.</p>
            </div>
          </div>
        ) : !loading && mode === "symbols" && graph?.nodes.length === 0 ? (
          <p className="p-6 text-sm text-muted">No Python functions or classes found in this repository.</p>
        ) : graph && !loading ? (
          <>
            <ArchitectureGraph repoId={repoId} graph={graph} onModuleSelect={openModule} />
            {mode === "overview" ? (
              <div className="pointer-events-none absolute bottom-4 right-4 flex items-center gap-1 rounded-control border border-border bg-surface/95 px-2 py-1 text-[11px] text-muted shadow-card">
                <BookOpen size={12} />
                Select a module to open its files
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  );
}

function ModeButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-control px-2.5 py-1 text-[11px] ${
        active ? "bg-surface text-accent shadow-card" : "text-muted hover:text-text"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}
