import { useEffect, useState } from "react";
import { ArrowRight, Check, Circle, ExternalLink } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../services/api";
import { useAppStore } from "../store/useAppStore";
import type { SyllabusSection } from "../types";
import { LoadingSkeleton } from "../components/layout/LoadingSkeleton";

export function SyllabusPage() {
  const { repoId = "" } = useParams();
  const navigate = useNavigate();
  const setSelectedFileId = useAppStore((state) => state.setSelectedFileId);
  const setExplorerOpen = useAppStore((state) => state.setExplorerOpen);
  const [sections, setSections] = useState<SyllabusSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api.syllabus(repoId)
      .then((result) => {
        if (active) setSections(result.sections);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load repository roadmap.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repoId]);

  async function toggle(section: SyllabusSection) {
    setError("");
    try {
      const result = await api.toggleSyllabus(repoId, section.id);
      setSections((current) => current.map((item) => item.id === section.id ? { ...item, completed: result.completed } : item));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update roadmap progress.");
    }
  }

  function openFile(fileId: string) {
    setSelectedFileId(fileId);
    setExplorerOpen(true);
    navigate(`/r/${repoId}/graph`);
  }

  if (loading) return <div className="grid h-full place-items-center bg-bg p-6"><LoadingSkeleton label="Building your repository roadmap" /></div>;
  if (error && sections.length === 0) return <Message error>{error}</Message>;

  const completed = sections.filter((section) => section.completed).length;
  return (
    <div className="h-full overflow-auto px-5 py-5">
      <div className="mx-auto max-w-4xl">
        <div data-guide-target="syllabus-intro" className="mb-5">
          <p className="text-[11px] text-subtle">REPOSITORY ONBOARDING</p>
          <h1 className="mt-1 text-xl font-semibold text-text">Codebase learning roadmap</h1>
          <p className="mt-1 text-[13px] text-muted">
            Explore actual files in a useful order. Sections are generated from analyzed paths, symbols, and imports.
          </p>
          <div data-guide-target="syllabus-progress" className="mt-4 flex items-center gap-3 text-[12px] text-muted">
            <div className="h-2 flex-1 overflow-hidden rounded-pill bg-surface-muted">
              <div className="h-full rounded-pill bg-success transition-all" style={{ width: `${sections.length ? completed / sections.length * 100 : 0}%` }} />
            </div>
            <span className="font-medium text-text">{completed}/{sections.length} complete</span>
          </div>
        </div>
        {error ? <p role="alert" className="mb-3 text-[12px] text-danger">{error}</p> : null}
        {sections.length ? (
          <ol data-guide-target="syllabus-modules" className="relative space-y-3 before:absolute before:bottom-8 before:left-[19px] before:top-8 before:w-px before:bg-border">
            {sections.map((section, index) => (
              <li key={section.id} className={`relative rounded-card border p-4 shadow-card ${
                section.completed ? "border-success/25 bg-success/5" : "border-border bg-surface"
              }`}>
                <div className="flex items-start gap-3">
                  <span className={`z-10 grid h-10 w-10 shrink-0 place-items-center rounded-pill border text-[12px] ${
                    section.completed ? "border-success/25 bg-success/10 text-success-text" : "border-border bg-surface text-subtle"
                  }`}>{String(index + 1).padStart(2, "0")}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-[14px] font-semibold text-text">{section.title}</h2>
                        <p className="mt-1 text-[13px] leading-5 text-muted">{section.explanation}</p>
                      </div>
                      <button
                        type="button"
                        aria-pressed={Boolean(section.completed)}
                        onClick={() => toggle(section)}
                        className={`flex shrink-0 items-center gap-1 rounded-control border px-2.5 py-1.5 text-[12px] font-medium ${
                          section.completed
                            ? "border-success/25 bg-success/10 text-success-text"
                            : "border-border text-muted hover:border-accent/40 hover:text-accent"
                        }`}
                      >
                        {section.completed ? <Check size={12} /> : <Circle size={12} />}
                        {section.completed ? "Completed" : "Mark complete"}
                      </button>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {section.files.map((file) => (
                        <button
                          key={file.id}
                          type="button"
                          data-guide-target="syllabus-file"
                          onClick={() => openFile(file.id)}
                          className="flex max-w-full items-center gap-1.5 rounded-pill border border-border bg-surface-muted px-2.5 py-1.5 text-left font-mono text-[11px] text-accent hover:border-accent/40 hover:bg-accent-soft"
                          title={file.path}
                        >
                          <span className="truncate">{file.path}</span><ExternalLink size={10} className="shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <div className="rounded-card border border-border bg-surface p-5 text-[13px] text-muted shadow-card">
            No roadmap sections could be derived from this repository.
          </div>
        )}
        <button
          type="button"
          onClick={() => navigate(`/r/${repoId}/graph`)}
          className="mt-4 flex items-center gap-1 rounded-control px-2 py-1 text-[13px] font-medium text-accent hover:bg-accent-soft"
        >
          Explore architecture <ArrowRight size={13} />
        </button>
      </div>
    </div>
  );
}

function Message({ children, error = false }: { children: React.ReactNode; error?: boolean }) {
  return <div className={`grid h-full place-items-center text-[13px] ${error ? "text-danger" : "text-muted"}`}>{children}</div>;
}
