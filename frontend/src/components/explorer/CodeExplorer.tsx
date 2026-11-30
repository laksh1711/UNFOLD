import Editor, { type Monaco } from "@monaco-editor/react";
import { ChevronDown, ChevronRight, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api } from "../../services/api";
import { useTheme } from "../../context/ThemeContext";
import { useAppStore } from "../../store/useAppStore";
import type { FileRecord, TreeNode } from "../../types";

export function CodeExplorer({ repoId }: { repoId: string }) {
  const { theme } = useTheme();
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
  const contentFile = files.find((file) => file.id === contentFileId);

  function handleBeforeMount(monaco: Monaco) {
    monaco.editor.defineTheme("unfold-dark", {
      base: "vs-dark",
      inherit: true,
      rules: [],
      colors: {
        "editor.background": "#161B22",
        "editor.foreground": "#E6EDF3",
        "editor.lineHighlightBackground": "#1C2128",
        "editorLineNumber.foreground": "#7D8590",
        "editorLineNumber.activeForeground": "#E6EDF3",
        "editorIndentGuide.background": "#30363D",
        "editorIndentGuide.activeBackground": "#7D8590",
        "editor.selectionBackground": "#26354a",
        "editorCursor.foreground": "#8B7BFF",
      },
    });
  }

  return (
    <div className="flex min-h-0 flex-1 bg-surface">
      <div className="flex w-[38%] min-w-[120px] max-w-[190px] shrink-0 flex-col border-r border-border">
        <div className="flex items-center justify-between px-3 py-2 text-[12px] font-medium text-text">
          Explorer
          <button type="button" aria-label="Close code viewer" onClick={() => setExplorerOpen(false)} className="rounded-control p-1 text-muted hover:bg-surface-muted hover:text-text">
            <X size={14} />
          </button>
        </div>
        <div className="px-2 pb-2">
          <label className="flex items-center gap-1 rounded-control border border-border bg-surface px-2">
            <Search size={12} className="text-subtle" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full min-w-0 bg-transparent py-1 text-[12px] text-text outline-none placeholder:text-subtle"
              placeholder="Search files"
            />
          </label>
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-2 pb-3 text-[12px]">
          {error ? <p role="alert" className="px-2 py-2 text-[11px] text-danger">{error}</p> : null}
          {query ? (
            filtered.map((file) => (
              <button
                key={file.id}
                onClick={() => setSelectedFileId(file.id)}
                className={`block w-full truncate rounded-control px-2 py-1 text-left font-mono ${
                  file.id === selectedFileId ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-muted"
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
        <div className="truncate border-b border-border bg-surface px-3 py-2 font-mono text-[11px] text-muted">
          {selectedFile?.path || contentFile?.path || "Select a file"}
        </div>
        <div className="min-h-0 flex-1">
          <Editor
            height="100%"
            theme={theme === "dark" ? "unfold-dark" : "vs"}
            beforeMount={handleBeforeMount}
            language={languageFor(selectedFile?.extension || "")}
            value={contentFileId === selectedFileId ? content : ""}
            options={{
              readOnly: true,
              minimap: { enabled: false },
              fontSize: 12,
              scrollBeyondLastLine: false,
              theme: theme === "dark" ? "unfold-dark" : "vs",
            }}
          />
        </div>
      </div>
    </div>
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
        className={`block w-full truncate rounded-control px-2 py-0.5 text-left font-mono ${
          tree.id === selected ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-muted"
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
        className="flex w-full items-center gap-1 rounded-control px-1 py-1 text-left text-text hover:bg-surface-muted"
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
                  child.id === selected ? "text-accent" : "text-muted hover:bg-surface-muted"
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
