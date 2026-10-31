import { lazy, Suspense, useEffect, useState } from "react";
import { Link, Outlet, useParams } from "react-router-dom";
import { api } from "../../services/api";
import { useAppStore } from "../../store/useAppStore";
import { TopNav } from "./TopNav";

const ChatDrawer = lazy(() =>
  import("../chat/ChatPanel").then((module) => ({ default: module.ChatDrawer })),
);
const CodeExplorer = lazy(() =>
  import("../explorer/CodeExplorer").then((module) => ({ default: module.CodeExplorer })),
);

export function AppShell() {
  const { repoId = "" } = useParams();
  const setRepo = useAppStore((s) => s.setRepo);
  const setSelectedFile = useAppStore((s) => s.setSelectedFile);
  const setSelectedFileId = useAppStore((s) => s.setSelectedFileId);
  const [loadError, setLoadError] = useState<{ repoId: string; message: string } | null>(null);
  const chatOpen = useAppStore((s) => s.chatOpen);
  const explorerOpen = useAppStore((s) => s.explorerOpen);
  const error = loadError?.repoId === repoId ? loadError.message : "";

  useEffect(() => {
    if (!repoId) return;
    let active = true;
    api.getRepo(repoId)
      .then((repo) => {
        if (!active) return;
        setSelectedFile(null);
        setSelectedFileId(null);
        setRepo(repo);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        const message = reason instanceof Error ? reason.message : "Could not load repository.";
        setLoadError({ repoId, message });
      });
    return () => {
      active = false;
    };
  }, [repoId, setRepo, setSelectedFile, setSelectedFileId]);

  return (
    <div className="flex h-screen flex-col bg-[#090A0D]">
      <TopNav repoId={repoId} />
      <div className="relative flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 overflow-hidden">
          {error ? (
            <div className="grid h-full place-items-center px-6 text-center">
              <div>
                <p role="alert" className="text-sm text-[#FB7185]">{error}</p>
                <Link to="/repositories" className="mt-3 inline-block text-[12px] text-[#67E8F9]">
                  Return to repositories
                </Link>
              </div>
            </div>
          ) : <Outlet />}
        </main>
        <Suspense fallback={null}>
          {explorerOpen ? <CodeExplorer repoId={repoId} /> : null}
          {chatOpen ? <ChatDrawer repoId={repoId} /> : null}
        </Suspense>
      </div>
    </div>
  );
}
