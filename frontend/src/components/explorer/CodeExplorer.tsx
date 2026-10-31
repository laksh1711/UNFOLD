import Editor from "@monaco-editor/react";
import { ChevronDown, ChevronRight, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api } from "../../services/api";
import { useAppStore } from "../../store/useAppStore";
import type { FileRecord, TreeNode } from "../../types";

export function CodeExplorer({ repoId }: { repoId: string }) {
  const setExplorerOpen = useAppStore((s) => s.setExplorerOpen);
  const selectedFileId = useAppStore((s) => s.selectedFileId);
  const setSelectedFileId = useAppStore((s) => s.setSelectedFileId);
  const selectedFile = useAppStore((s) => s.selectedFile);
  const [tree, setTree] = useState<TreeNode | null>(null);
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [query, setQuery] = useState("");
  const [content, setContent] = useState("");
  const [contentFileId, setContentFileId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api.files(repoId)
      .then((data) => {
        if (!active) return;
        setTree(data.tree);
        setFiles(data.files);
        setError("");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load repository files.");
      });
    return () => {
      active = false;
    };
  }, [repoId]);

  useEffect(() => {
    if (!selectedFileId) return;
    let active = true;
    api.file(repoId, selectedFileId)
      .then((file) => {
        if (active) {
          setContent(file.content || "");
          setContentFileId(file.id);
          setError("");
        }
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load file content.");
      });
    return () => {
      active = false;
    };
  }, [repoId, selectedFileId]);

  const filtered = useMemo(() => {
    if (!query.trim()) return files;
    const q = query.toLowerCase();
    return files.filter((file) => file.path.toLowerCase().includes(q));
  }, [files, query]);

  return (
    <aside className="fixed inset-0 z-40 flex h-screen w-full border-l border-[#292A35] bg-[#101116] sm:static sm:h-full sm:w-[min(46vw,720px)] sm:shrink-0">
      <div className="flex w-[min(40vw,240px)] shrink-0 flex-col border-r border-[#292A35] sm:w-[240px]">
        <div className="flex items-center justify-between px-3 py-2 text-[12px] text-[#9294A3]">
          Explorer
          <button aria-label="Close code explorer" onClick={() => setExplorerOpen(false)}>
            <X size={14} />
          </button>
        </div>
        <div className="px-2 pb-2">
          <label className="flex items-center gap-1 rounded border border-[#292A35] bg-[#14151B] px-2">
            <Search size={12} className="text-[#666978]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full bg-transparent py-1 text-[12px] outline-none"
              placeholder="Search files"
            />
          </label>
        </div>
        <div className="flex-1 overflow-auto px-2 pb-3 text-[12px]">
          {error ? <p role="alert" className="px-2 py-2 text-[11px] text-[#FB7185]">{error}</p> : null}
          {query ? (
            filtered.map((file) => (
              <button
                key={file.id}
                onClick={() => setSelectedFileId(file.id)}
                className={`block w-full truncate rounded px-2 py-1 text-left font-mono ${
                  file.id === selectedFileId ? "bg-[#191A22] text-[#67E8F9]" : "text-[#9294A3]"
                }`}
              >
                {file.path}
              </button>
            ))
          ) : tree ? (
            <Tree tree={tree} selected={selectedFileId} onSelect={setSelectedFileId} />
          ) : null}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="border-b border-[#292A35] px-3 py-2 font-mono text-[12px] text-[#9294A3]">
          {selectedFile?.path || "Select a file"}
        </div>
        <div className="min-h-0 flex-1">
          <Editor
            height="100%"
            theme="vs-dark"
            language={languageFor(selectedFile?.extension || "")}
            value={contentFileId === selectedFileId ? content : ""}
            options={{ readOnly: true, minimap: { enabled: false }, fontSize: 12, scrollBeyondLastLine: false }}
          />
        </div>
      </div>
    </aside>
  );
}

function Tree({
  tree,
  selected,
  onSelect,
}: {
  tree: TreeNode;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  if (tree.type === "file") {
    return (
      <button
        onClick={() => tree.id && onSelect(tree.id)}
        className={`block w-full truncate rounded px-2 py-0.5 text-left font-mono ${
          tree.id === selected ? "bg-[#191A22] text-[#67E8F9]" : "text-[#9294A3]"
        }`}
      >
        {tree.name}
      </button>
    );
  }
  return <Folder node={tree} selected={selected} onSelect={onSelect} depth={0} />;
}

function Folder({
  node,
  selected,
  onSelect,
  depth,
}: {
  node: TreeNode;
  selected: string | null;
  onSelect: (id: string) => void;
  depth: number;
}) {
  const [open, setOpen] = useState(depth < 2);
  return (
    <div>
      <button
        className="flex w-full items-center gap-1 rounded px-1 py-0.5 text-left text-[#E8E9F0]"
        style={{ paddingLeft: depth * 8 }}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        {node.name || "/"}
      </button>
      {open
        ? (node.children || []).map((child) =>
            child.type === "directory" ? (
              <Folder key={child.path} node={child} selected={selected} onSelect={onSelect} depth={depth + 1} />
            ) : (
              <button
                key={child.path}
                onClick={() => child.id && onSelect(child.id)}
                style={{ paddingLeft: (depth + 1) * 14 }}
                className={`block w-full truncate py-0.5 text-left font-mono ${
                  child.id === selected ? "text-[#67E8F9]" : "text-[#9294A3]"
                }`}
              >
                {child.name}
              </button>
            ),
          )
        : null}
    </div>
  );
}

function languageFor(ext: string) {
  const map: Record<string, string> = {
    ".ts": "typescript",
    ".tsx": "typescript",
    ".js": "javascript",
    ".jsx": "javascript",
    ".py": "python",
    ".json": "json",
    ".css": "css",
    ".html": "html",
    ".md": "markdown",
  };
  return map[ext] || "plaintext";
}
