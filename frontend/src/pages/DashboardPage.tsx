import { useEffect, useState } from "react";
import { ArrowRight, Boxes, FileCode2, GitBranch, Languages, Sparkles } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../services/api";
import type { AnalysisOverview, FileRecord } from "../types";
import { LoadingSkeleton } from "../components/layout/LoadingSkeleton";

export function DashboardPage() {
  const { repoId = "" } = useParams();
  const navigate = useNavigate();
  const [analysis, setAnalysis] = useState<AnalysisOverview | null>(null);
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([api.analysis(repoId), api.files(repoId)])
      .then(([overview, result]) => {
        if (!active) return;
        setAnalysis(overview);
        setFiles(result.files);
        setSummary(overview.repo_summary || "");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load repository analysis.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repoId]);

  async function generateSummary() {
    setBusy(true);
    setError("");
    try {
      const result = await api.summarizeRepo(repoId);
      setSummary(result.summary);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not generate repository summary.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="grid h-full place-items-center bg-bg p-6"><LoadingSkeleton label="Loading repository analysis" /></div>;
  if (error && !analysis) return <PageMessage error>{error}</PageMessage>;
  if (!analysis) return <PageMessage error>No analysis is available.</PageMessage>;

  const mostConnected = [...files].sort((a, b) => b.rank - a.rank).slice(0, 5);
  const largest = [...files].sort((a, b) => b.lines_of_code - a.lines_of_code).slice(0, 5);
  const moduleCount = Object.keys(analysis.categories).length;
  const cards = [
    { label: "Repository files", value: analysis.file_count, icon: <FileCode2 size={15} /> },
    { label: "Analyzed files", value: files.filter((file) => file.analyzed).length, icon: <Boxes size={15} /> },
    { label: "Internal dependencies", value: analysis.stats.edgeCount, icon: <GitBranch size={15} /> },
    { label: "Languages", value: Object.keys(analysis.languages).length, icon: <Languages size={15} /> },
  ];

  return (
    <div className="h-full overflow-auto bg-bg px-5 py-5">
      <div className="mx-auto max-w-6xl space-y-5">
        <div data-guide-target="dashboard-intro" className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] text-subtle">REPOSITORY OVERVIEW</p>
            <h1 className="mt-1 text-xl font-semibold text-text">Architecture at a glance</h1>
            <p className="mt-1 text-[13px] text-muted">
              Static analysis identifies files and imports; runtime behavior is not inferred.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate(`/r/${repoId}/graph`)}
            className="flex items-center gap-2 rounded-control bg-accent px-3 py-2 text-[13px] font-medium text-white hover:bg-accent-hover"
          >
            Explore graph <ArrowRight size={14} />
          </button>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-card border border-border bg-surface p-4 shadow-card">
            <h2 className="mb-3 text-[13px] font-semibold text-text">Detected technologies</h2>
            <div className="flex flex-wrap gap-2">
              {analysis.frameworks.concat(analysis.libraries).slice(0, 18).length ? (
                analysis.frameworks.concat(analysis.libraries).slice(0, 18).map((technology) => (
                  <span key={technology} className="rounded-pill border border-accent/15 bg-accent-soft px-2.5 py-1 text-[12px] font-medium text-accent">
                    {technology}
                  </span>
                ))
              ) : <p className="text-[13px] text-muted">No framework or library signals were detected.</p>}
            </div>
          </section>
          <section className="rounded-card border border-border bg-surface p-4 shadow-card">
            <h2 className="mb-3 text-[13px] font-semibold text-text">Likely application entry points</h2>
            {analysis.entry_points.length ? (
              <div className="space-y-2">
                {analysis.entry_points.map((entry) => (
                  <div key={entry.file_id} className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                    <span className="font-mono text-accent">{entry.path}</span>
                    <span className="text-muted">{entry.confidence} · {entry.reason}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-control bg-surface-muted px-3 py-2.5 text-[13px] text-muted">
                No likely entry point was detected. Explore the file graph to identify the modules with the most connections.
              </div>
            )}
          </section>
        </div>

        <div data-guide-target="dashboard-stats" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => (
            <div key={card.label} className="rounded-card border border-border bg-surface p-4 shadow-card">
              <div className="flex items-center gap-2 text-[12px] text-muted">{card.icon}{card.label}</div>
              <div className="mt-2 text-2xl font-semibold text-text">{card.value}</div>
            </div>
          ))}
        </div>

        <div data-guide-target="dashboard-insights" className="grid gap-4 xl:grid-cols-3">
          <section className="rounded-card border border-border bg-surface p-4 shadow-card xl:col-span-2">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-text">Architecture summary</h2>
              {summary ? (
                <button
                  type="button"
                  onClick={generateSummary}
                  disabled={busy}
                  className="flex items-center gap-1.5 rounded-control px-2 py-1 text-[12px] font-medium text-accent hover:bg-accent-soft disabled:opacity-50"
                >
                  <Sparkles size={13} /> {busy ? "Generating…" : "Refresh with Gemma"}
                </button>
              ) : null}
            </div>
            {summary ? (
              <p className="whitespace-pre-wrap text-[14px] leading-6 text-text-muted">{summary}</p>
            ) : (
              <div className="rounded-control bg-surface-muted p-3">
                <p className="text-[13px] leading-5 text-muted">
                  {analysis.frameworks.length
                    ? `Detected technologies include ${analysis.frameworks.join(", ")}. Generate a repository-specific overview with hosted Gemma.`
                    : "Generate a repository-specific architecture overview with hosted Gemma."}
                </p>
                <button type="button" onClick={generateSummary} disabled={busy} className="mt-3 flex items-center gap-1.5 rounded-control bg-accent px-3 py-1.5 text-[12px] font-medium text-white hover:bg-accent-hover disabled:opacity-50">
                  <Sparkles size={13} /> {busy ? "Generating…" : "Generate with Gemma"}
                </button>
              </div>
            )}
            {error ? <p role="alert" className="mt-2 text-[12px] text-danger">{error}</p> : null}
          </section>
          <section className="rounded-card border border-border bg-surface p-4 shadow-card">
            <h2 className="mb-3 text-[13px] font-semibold text-text">Languages</h2>
            {Object.entries(analysis.languages).length ? (
              <div>
                {(() => {
                  const languages = Object.entries(analysis.languages).sort((a, b) => b[1] - a[1]);
                  const total = languages.reduce((sum, [, count]) => sum + count, 0);
                  const colors = ["var(--accent)", "var(--file-page)", "var(--file-api)", "var(--file-config)", "var(--file-style)", "var(--text-subtle)"];
                  return (
                    <>
                      <div className="mb-4 flex h-2.5 overflow-hidden rounded-pill bg-surface-muted" aria-label="Language proportions">
                        {languages.map(([language, count], index) => (
                          <span key={language} style={{ width: `${total ? count / total * 100 : 0}%`, backgroundColor: colors[index % colors.length] }} title={`${language}: ${count} files`} />
                        ))}
                      </div>
                      <ul className="space-y-2">
                        {languages.map(([language, count], index) => (
                          <li key={language} className="flex items-center justify-between text-[12px]">
                            <span className="flex items-center gap-2 text-text-muted">
                              <span className="h-2 w-2 rounded-pill" style={{ backgroundColor: colors[index % colors.length] }} />
                              {language}
                            </span>
                            <span className="text-muted">{count} files · {total ? Math.round(count / total * 100) : 0}%</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  );
                })()}
              </div>
            ) : <p className="text-[13px] text-muted">No supported source languages found.</p>}
            <p className="mt-4 border-t border-border pt-3 text-[12px] text-subtle">
              {moduleCount} file categories · graph density {analysis.stats.density.toFixed(3)}
            </p>
          </section>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <FileList title="Most connected files" files={mostConnected} metric={(file) => `connectivity ${file.rank}`} />
          <FileList title="Largest source files" files={largest} metric={(file) => `${file.lines_of_code} LOC`} getValue={(file) => file.lines_of_code} />
        </div>
      </div>
    </div>
  );
}

function FileList({
  title,
  files,
  metric = (file) => `rank ${file.rank}`,
  getValue = (file) => file.rank,
}: {
  title: string;
  files: FileRecord[];
  metric?: (file: FileRecord) => string;
  getValue?: (file: FileRecord) => number;
}) {
  const maxValue = Math.max(1, ...files.map(getValue));
  return (
    <section className="rounded-card border border-border bg-surface p-4 shadow-card">
      <h2 className="mb-3 text-[13px] font-semibold text-text">{title}</h2>
      {files.length ? (
        <div className="space-y-2">
          {files.map((file) => (
            <div key={file.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-[12px]">
              <span className="truncate font-mono text-text-muted" title={file.path}>{file.path}</span>
              <span className="shrink-0 text-subtle" title={title === "Most connected files" ? "Higher connectivity rank means this file is more connected in the dependency graph" : undefined}>{metric(file)}</span>
              <div className="col-span-2 h-1 overflow-hidden rounded-pill bg-surface-muted">
                <div className="h-full rounded-pill bg-accent" style={{ width: `${Math.min(100, getValue(file) / maxValue * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
      ) : <p className="text-[13px] text-muted">No source files found.</p>}
    </section>
  );
}

function PageMessage({ children, error = false }: { children: React.ReactNode; error?: boolean }) {
  return <div className={`grid h-full place-items-center text-[13px] ${error ? "text-danger" : "text-muted"}`}>{children}</div>;
}
