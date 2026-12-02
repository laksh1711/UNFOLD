import { useRef } from "react";
import { FileCode2, MessageSquare, X } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import { ChatPanel } from "../chat/ChatPanel";
import { CodeExplorer } from "../explorer/CodeExplorer";
import { NodeDetails } from "../graph/NodeDetails";

export function RepositoryDrawer({
  repoId,
  width,
  onResize,
  onKeepOpen,
  onClose,
}: {
  repoId: string;
  width: number;
  onResize: (width: number) => void;
  onKeepOpen: () => void;
  onClose: () => void;
}) {
  const dragStart = useRef<{ pointerX: number; width: number } | null>(null);
  const chatOpen = useAppStore((state) => state.chatOpen);
  const explorerOpen = useAppStore((state) => state.explorerOpen);
  const setChatOpen = useAppStore((state) => state.setChatOpen);
  const setExplorerOpen = useAppStore((state) => state.setExplorerOpen);
  const setSelectedFileId = useAppStore((state) => state.setSelectedFileId);
  const tab = explorerOpen ? "details" : chatOpen ? "chat" : "details";

  function closeDrawer() {
    onClose();
    setChatOpen(false);
    setExplorerOpen(false);
    setSelectedFileId(null);
  }

  return (
    <aside
      style={{ "--repository-drawer-width": `${width}px` } as React.CSSProperties}
      className="absolute inset-0 z-30 flex min-h-0 w-full flex-col border-l border-border bg-surface shadow-card md:relative md:z-auto md:h-full md:w-[var(--repository-drawer-width)] md:min-w-[320px] md:max-w-[calc(100%_-_320px)] md:shrink-0"
    >
      <div
        role="separator"
        aria-label="Resize repository panel"
        aria-orientation="vertical"
        aria-valuemin={320}
        aria-valuenow={Math.round(width)}
        tabIndex={0}
        onPointerDown={(event) => {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          dragStart.current = { pointerX: event.clientX, width };
        }}
        onPointerMove={(event) => {
          if (dragStart.current) {
            onResize(dragStart.current.width + dragStart.current.pointerX - event.clientX);
          }
        }}
        onPointerUp={() => {
          dragStart.current = null;
        }}
        onPointerCancel={() => {
          dragStart.current = null;
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            onResize(width + 24);
          } else if (event.key === "ArrowRight") {
            event.preventDefault();
            onResize(width - 24);
          }
        }}
        className="group absolute inset-y-0 -left-1 z-10 hidden w-2 cursor-col-resize touch-none md:block"
      >
        <span className="absolute inset-y-0 left-1/2 w-px bg-border group-hover:bg-accent group-focus-visible:bg-accent" />
      </div>
      <header className="shrink-0 border-b border-border bg-surface px-3 pt-3">
        <div className="mb-3 flex items-center justify-between">
          <div className="text-[13px] font-semibold text-text">Repository panel</div>
          <button
            type="button"
            aria-label="Close panel"
            onClick={closeDrawer}
            className="rounded-control p-1.5 text-muted hover:bg-surface-muted hover:text-text"
          >
            <X size={16} />
          </button>
        </div>
        <div className="flex gap-1" role="tablist" aria-label="Repository panel">
          <button
            id="drawer-tab-details"
            type="button"
            role="tab"
            aria-selected={tab === "details"}
            aria-controls="drawer-panel-details"
            onClick={() => {
              onKeepOpen();
              setExplorerOpen(false);
              setChatOpen(false);
            }}
            className={`flex items-center gap-1.5 rounded-t-control border-b-2 px-3 py-2 text-[13px] font-medium ${
              tab === "details" ? "border-accent text-accent" : "border-transparent text-muted hover:text-text"
            }`}
          >
            <FileCode2 size={14} /> Details
          </button>
          <button
            id="drawer-tab-chat"
            type="button"
            role="tab"
            aria-selected={tab === "chat"}
            aria-controls="drawer-panel-chat"
            onClick={() => {
              setExplorerOpen(false);
              setChatOpen(true);
            }}
            className={`flex items-center gap-1.5 rounded-t-control border-b-2 px-3 py-2 text-[13px] font-medium ${
              tab === "chat" ? "border-accent text-accent" : "border-transparent text-muted hover:text-text"
            }`}
          >
            <MessageSquare size={14} /> Chat
          </button>
        </div>
      </header>
      <div
        id={tab === "details" ? "drawer-panel-details" : "drawer-panel-chat"}
        role="tabpanel"
        aria-labelledby={tab === "details" ? "drawer-tab-details" : "drawer-tab-chat"}
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        {explorerOpen ? (
          <CodeExplorer repoId={repoId} />
        ) : tab === "details" ? (
            <div className="min-h-0 flex-1 overflow-auto p-4">
              <NodeDetails repoId={repoId} />
            </div>
          ) : <ChatPanel repoId={repoId} />}
      </div>
    </aside>
  );
}
