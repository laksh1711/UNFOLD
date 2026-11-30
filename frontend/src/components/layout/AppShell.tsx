import { lazy, Suspense, useEffect, useState } from "react";
import { Link, Outlet, useLocation, useParams } from "react-router-dom";
import { api } from "../../services/api";
import { useAppStore } from "../../store/useAppStore";
import { TopNav } from "./TopNav";

const RepositoryDrawer = lazy(() =>
  import("./RepositoryDrawer").then((module) => ({ default: module.RepositoryDrawer })),
);

export function AppShell() {
  const { repoId = "" } = useParams();
  const repository = useAppStore((s) => s.repo);
  const repo = repository?.id === repoId ? repository : null;
  const graphPage = useLocation().pathname.endsWith("/graph");
  const setRepo = useAppStore((s) => s.setRepo);
  const setSelectedFile = useAppStore((s) => s.setSelectedFile);
  const setSelectedFileId = useAppStore((s) => s.setSelectedFileId);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [loadError, setLoadError] = useState<{ repoId: string; message: string } | null>(null);
  const chatOpen = useAppStore((s) => s.chatOpen);
  const explorerOpen = useAppStore((s) => s.explorerOpen);
  const selectedFileId = useAppStore((s) => s.selectedFileId);
  const drawerOpen = drawerVisible || chatOpen || explorerOpen || Boolean(selectedFileId);
  const error = loadError?.repoId === repoId ? loadError.message : "";

  useEffect(() => {
    if (!repoId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    setSelectedFile(null);
    setSelectedFileId(null);
    const refresh = () => api.getRepo(repoId)
      .then((repo) => {
        if (!active) return;
        setRepo(repo);
        if (repo.status === "failed") setLoadError({ repoId, message: repo.error || "Analysis failed." });
        else if (repo.status !== "ready") timer = setTimeout(refresh, 700);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        const message = reason instanceof Error ? reason.message : "Could not load repository.";
        setLoadError({ repoId, message });
      });
    void refresh();
    return () => {
      clearTimeout(timer);
      active = false;
    };
  }, [repoId, setRepo, setSelectedFile, setSelectedFileId]);

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col bg-bg">
      <TopNav repoId={repoId} />
      <div className="relative flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 overflow-hidden bg-bg">
          {error ? (
            <div className="grid h-full place-items-center px-6 text-center">
              <div>
                <p role="alert" className="text-sm text-danger">{error}</p>
                <Link to="/repositories" className="mt-3 inline-block text-[13px] text-accent hover:underline">
                  Return to repositories
                </Link>
              </div>
            </div>
          ) : repo?.status === "ready" || (graphPage && repo?.stage === "preparing_sources") ? <Outlet /> : <p className="p-4 text-sm text-muted">Loading repository…</p>}
        </main>
        <Suspense fallback={null}>
          {drawerOpen && repo?.status !== "ready" && !error ? <p className="p-4 text-sm text-muted">Preparing source files…</p> : null}
          {drawerOpen && repo?.status === "ready" ? <RepositoryDrawer repoId={repoId} onKeepOpen={() => setDrawerVisible(true)} onClose={() => setDrawerVisible(false)} /> : null}
        </Suspense>
      </div>
    </div>
  );
}
