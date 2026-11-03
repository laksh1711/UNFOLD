import { useEffect, useState } from "react";
import { ArrowRight, Check, Circle, ExternalLink } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../services/api";
import { useAppStore } from "../store/useAppStore";
import type { SyllabusSection } from "../types";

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

  if (loading) return <Message>Building your repository roadmap…</Message>;
  if (error && sections.length === 0) return <Message error>{error}</Message>;

  const completed = sections.filter((section) => section.completed).length;
  return (
    <div className="h-full overflow-auto px-5 py-5">
      <div className="mx-auto max-w-4xl">
        <div data-guide-target="syllabus-intro" className="mb-5">
          <p className="font-mono text-[11px] text-[#666978]">REPOSITORY ONBOARDING</p>
          <h1 className="mt-1 text-xl font-semibold">Codebase learning roadmap</h1>
          <p className="mt-1 text-[12px] text-[#9294A3]">
            Explore actual files in a useful order. Sections are generated from analyzed paths, symbols, and imports.
          </p>
          <div data-guide-target="syllabus-progress" className="mt-3 flex items-center gap-2 text-[11px] text-[#9294A3]">
            <div className="h-1.5 flex-1 overflow-hidden rounded bg-[#191A22]">
              <div className="h-full bg-[#34D399] transition-all" style={{ width: `${sections.length ? completed / sections.length * 100 : 0}%` }} />
            </div>
            <span className="font-mono">{completed}/{sections.length} complete</span>
          </div>
        </div>
        {error ? <p role="alert" className="mb-3 text-[12px] text-[#FB7185]">{error}</p> : null}
        {sections.length ? (
          <ol data-guide-target="syllabus-modules" className="space-y-3">
            {sections.map((section, index) => (
              <li key={section.id} className="rounded-lg border border-[#292A35] bg-[#14151B] p-4">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 font-mono text-[11px] text-[#666978]">{String(index + 1).padStart(2, "0")}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-[13px] font-medium">{section.title}</h2>
                        <p className="mt-1 text-[12px] leading-5 text-[#9294A3]">{section.explanation}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggle(section)}
                        className={`flex shrink-0 items-center gap-1 rounded border px-2 py-1 text-[10px] ${
                          section.completed
                            ? "border-[#34D39955] bg-[#34D39910] text-[#34D399]"
                            : "border-[#292A35] text-[#9294A3] hover:text-white"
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
                          className="flex max-w-full items-center gap-1.5 rounded border border-[#292A35] bg-[#101116] px-2 py-1 text-left font-mono text-[10px] text-[#67E8F9] hover:border-[#67E8F955]"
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
          <div className="rounded-lg border border-[#292A35] bg-[#14151B] p-5 text-[12px] text-[#9294A3]">
            No roadmap sections could be derived from this repository.
          </div>
        )}
        <button
          type="button"
          onClick={() => navigate(`/r/${repoId}/graph`)}
          className="mt-4 flex items-center gap-1 text-[11px] text-[#A78BFA]"
        >
          Explore architecture <ArrowRight size={13} />
        </button>
      </div>
    </div>
  );
}

function Message({ children, error = false }: { children: React.ReactNode; error?: boolean }) {
  return <div className={`grid h-full place-items-center text-[13px] ${error ? "text-[#FB7185]" : "text-[#9294A3]"}`}>{children}</div>;
}
