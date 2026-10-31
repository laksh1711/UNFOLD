import { useEffect, useState } from "react";
import { BookOpen, FolderTree, Network } from "lucide-react";
import { useParams } from "react-router-dom";
import { ArchitectureGraph } from "../components/graph/ArchitectureGraph";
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
  const requestKey = `${repoId}:${mode}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let active = true;
    api
      .graph(repoId, mode)
      .then((result) => {
        if (active) {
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
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#292A35] bg-[#101116] px-4 py-2">
        <div>
          <h1 className="text-[13px] font-medium">Architecture</h1>
          <p className="text-[11px] text-[#666978]">Explore statically detected repository relationships.</p>
        </div>
        <div className="flex items-center gap-1 rounded-md border border-[#292A35] bg-[#090A0D] p-1">
          <ModeButton active={mode === "files"} onClick={() => {
            setSelectedFileId(null);
            setMode("files");
          }} icon={<Network size={13} />}>
            File graph
          </ModeButton>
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
          <div className="absolute inset-0 z-10 grid place-items-center bg-[#090A0D]/80 text-[13px] text-[#9294A3]">
            Loading architecture…
          </div>
        ) : null}
        {error ? (
          <div role="alert" className="absolute inset-0 z-10 grid place-items-center bg-[#090A0D] px-6 text-center">
            <div>
              <p className="text-sm text-[#FB7185]">{error}</p>
              <p className="mt-2 text-xs text-[#666978]">Check that the backend is running and this repository is analyzed.</p>
            </div>
          </div>
        ) : graph ? (
          <>
            <ArchitectureGraph repoId={repoId} graph={graph} onModuleSelect={openModule} />
            {mode === "overview" ? (
              <div className="pointer-events-none absolute bottom-4 right-4 flex items-center gap-1 rounded-md border border-[#292A35] bg-[#14151B]/90 px-2 py-1 text-[10px] text-[#9294A3]">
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
      className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] ${
        active ? "bg-[#191A22] text-[#E8E9F0]" : "text-[#9294A3] hover:text-white"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}
