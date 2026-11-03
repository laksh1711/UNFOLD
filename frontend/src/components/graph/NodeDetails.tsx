import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { api } from "../../services/api";
import { useAppStore } from "../../store/useAppStore";

export function NodeDetails({ repoId }: { repoId: string }) {
  const selectedFileId = useAppStore((s) => s.selectedFileId);
  const selectedFile = useAppStore((s) => s.selectedFile);
  const setSelectedFile = useAppStore((s) => s.setSelectedFile);
  const setSelectedFileId = useAppStore((s) => s.setSelectedFileId);
  const setExplorerOpen = useAppStore((s) => s.setExplorerOpen);
  const [summary, setSummary] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(0);
  const summaryInFlight = useRef(false);

  useEffect(() => {
    if (!selectedFileId) return;
    const currentRequestId = ++requestId.current;
    let active = true;
    summaryInFlight.current = false;
    setSummary("");
    setError("");
    setBusy(false);
    api
      .file(repoId, selectedFileId)
      .then((file) => {
        if (!active) return;
        setSelectedFile(file);
        setSummary(file.summary || "");
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load file details.");
      });
    return () => {
      active = false;
      if (requestId.current === currentRequestId) requestId.current++;
    };
  }, [repoId, selectedFileId, setSelectedFile]);

  if (!selectedFileId || !selectedFile || selectedFile.id !== selectedFileId) return null;

  async function summarize() {
    if (!selectedFileId || summaryInFlight.current) return;
    const fileId = selectedFileId;
    const currentRequestId = ++requestId.current;
    summaryInFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await api.summarizeFile(repoId, fileId);
      if (requestId.current === currentRequestId) setSummary(result.summary);
    } catch (err) {
      if (requestId.current === currentRequestId) {
        setError(err instanceof Error ? err.message : "Summary generation failed. Please try again.");
      }
    } finally {
      if (requestId.current === currentRequestId) {
        summaryInFlight.current = false;
        setBusy(false);
      }
    }
  }

  return (
    <aside data-guide-target="details-file" className="pointer-events-auto flex h-[min(72vh,640px)] w-[340px] flex-col overflow-hidden rounded-xl border border-[#292A35] bg-[#14151B]/95 shadow-[0_16px_50px_rgba(0,0,0,0.5)]">
      <header className="flex items-start justify-between border-b border-[#292A35] px-3 py-2.5">
        <div className="min-w-0">
          <div className="truncate font-medium">{selectedFile.name}</div>
          <div className="truncate font-mono text-[11px] text-[#666978]">{selectedFile.path}</div>
        </div>
        <button aria-label="Close file details" onClick={() => setSelectedFileId(null)} className="text-[#666978] hover:text-white">
          <X size={16} />
        </button>
      </header>
      <div className="flex-1 space-y-3 overflow-auto p-3 text-[12px]">
        <div data-guide-target="details-stats" className="grid grid-cols-2 gap-2">
          <Meta label="Type" value={selectedFile.category} />
          <Meta label="LOC" value={String(selectedFile.lines_of_code)} />
          <Meta label="Imports" value={String(selectedFile.import_count)} />
          <Meta label="Rank" value={String(selectedFile.rank)} />
        </div>
        {selectedFile.is_entry ? (
          <p className="rounded border border-[#60A5FA55] bg-[#60A5FA15] px-2 py-1 text-[#60A5FA]">
            Likely entry point
          </p>
        ) : null}
        <div data-guide-target="details-imports">
          <Section title="Imports" items={selectedFile.internal_dependencies} />
        </div>
        <Section title="Dependents" items={selectedFile.dependents} />
        <Section title="External" items={selectedFile.external_dependencies} />
        <div data-guide-target="details-exports">
          <Section title="Exports" items={selectedFile.exports} />
        </div>
        {selectedFile.parse_error ? <p className="text-[#FB7185]">{selectedFile.parse_error}</p> : null}
        <div data-guide-target="details-summary">
          <div className="mb-1 flex items-center justify-between">
            <h3 className="text-[10px] uppercase tracking-wider text-[#666978]">AI summary</h3>
            <button
              onClick={summarize}
              className="text-[11px] text-[#A78BFA]"
              disabled={busy}
              aria-busy={busy}
            >
              {busy ? "Generating…" : summary ? "Refresh" : "Generate with Gemma"}
            </button>
          </div>
          <p aria-live="polite" className="whitespace-pre-wrap text-[#9294A3]">
            {summary || "Not generated yet."}
          </p>
          {error ? (
            <p role="alert" className="mt-1 text-[#FB7185]">
              {error}
            </p>
          ) : null}
        </div>
        {selectedFile.content ? (
          <pre className="max-h-40 overflow-auto rounded border border-[#292A35] bg-[#101116] p-2 font-mono text-[10px] text-[#9294A3]">
            {selectedFile.content.slice(0, 1200)}
          </pre>
        ) : null}
      </div>
      <button
        data-guide-target="details-code-viewer"
        className="border-t border-[#292A35] px-3 py-2 text-left text-[12px] text-[#67E8F9]"
        onClick={() => setExplorerOpen(true)}
      >
        Open in code viewer
      </button>
    </aside>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-[#292A35] bg-[#101116] px-2 py-1.5">
      <div className="text-[9px] uppercase tracking-wider text-[#666978]">{label}</div>
      <div className="font-mono">{value}</div>
    </div>
  );
}

function Section({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h3 className="mb-1 text-[10px] uppercase tracking-wider text-[#666978]">{title}</h3>
      {items.length === 0 ? (
        <p className="text-[#666978]">None observed.</p>
      ) : (
        <ul className="space-y-0.5 font-mono text-[11px] text-[#9294A3]">
          {items.slice(0, 12).map((item) => (
            <li key={item} className="truncate">
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
