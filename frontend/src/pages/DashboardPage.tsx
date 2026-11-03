import { useEffect, useState } from "react";
import { ArrowRight, Boxes, FileCode2, GitBranch, Languages, Sparkles } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../services/api";
import type { AnalysisOverview, FileRecord } from "../types";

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

  if (loading) return <PageMessage>Loading repository analysis…</PageMessage>;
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
    <div className="h-full overflow-auto px-5 py-5">
      <div className="mx-auto max-w-6xl space-y-5">
        <div data-guide-target="dashboard-intro" className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] text-[#666978]">REPOSITORY OVERVIEW</p>
            <h1 className="mt-1 text-xl font-semibold">Architecture at a glance</h1>
            <p className="mt-1 text-[12px] text-[#9294A3]">
              Static analysis identifies files and imports; runtime behavior is not inferred.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate(`/r/${repoId}/graph`)}
            className="flex items-center gap-2 rounded-md bg-[#A78BFA] px-3 py-2 text-[12px] font-medium text-[#090A0D]"
          >
            Explore graph <ArrowRight size={14} />
          </button>
        </div>

        <div data-guide-target="dashboard-stats" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => (
            <div key={card.label} className="rounded-lg border border-[#292A35] bg-[#14151B] p-3">
              <div className="flex items-center gap-2 text-[11px] text-[#9294A3]">{card.icon}{card.label}</div>
              <div className="mt-2 font-mono text-2xl">{card.value}</div>
            </div>
          ))}
        </div>

        <div data-guide-target="dashboard-insights" className="grid gap-4 xl:grid-cols-3">
          <section className="rounded-lg border border-[#292A35] bg-[#14151B] p-4 xl:col-span-2">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[13px] font-medium">Architecture summary</h2>
              <button
                type="button"
                onClick={generateSummary}
                disabled={busy}
                className="flex items-center gap-1.5 text-[11px] text-[#A78BFA] disabled:opacity-50"
              >
                <Sparkles size={13} /> {busy ? "Generating…" : summary ? "Refresh with Gemma" : "Generate with Gemma"}
              </button>
            </div>
            {summary ? (
              <p className="whitespace-pre-wrap text-[13px] leading-6 text-[#C9CBD6]">{summary}</p>
            ) : (
              <p className="text-[12px] leading-5 text-[#9294A3]">
                {analysis.frameworks.length
                  ? `Detected technologies include ${analysis.frameworks.join(", ")}. Generate a repository-specific overview with hosted Gemma.`
                  : "Generate a repository-specific architecture overview with hosted Gemma."}
              </p>
            )}
            {error ? <p role="alert" className="mt-2 text-[12px] text-[#FB7185]">{error}</p> : null}
            <div className="mt-4 flex flex-wrap gap-1.5">
              {analysis.frameworks.concat(analysis.libraries).slice(0, 18).map((technology) => (
                <span key={technology} className="rounded border border-[#292A35] bg-[#101116] px-2 py-1 font-mono text-[10px] text-[#9294A3]">
                  {technology}
                </span>
              ))}
            </div>
          </section>
          <section className="rounded-lg border border-[#292A35] bg-[#14151B] p-4">
            <h2 className="mb-3 text-[13px] font-medium">Languages</h2>
            {Object.entries(analysis.languages).length ? (
              <div className="space-y-2">
                {Object.entries(analysis.languages).sort((a, b) => b[1] - a[1]).map(([language, count]) => (
                  <div key={language} className="flex items-center justify-between text-[12px]">
                    <span className="text-[#C9CBD6]">{language}</span>
                    <span className="font-mono text-[#9294A3]">{count} files</span>
                  </div>
                ))}
              </div>
            ) : <p className="text-[12px] text-[#666978]">No supported source languages found.</p>}
            <p className="mt-4 border-t border-[#292A35] pt-3 text-[11px] text-[#666978]">
              {moduleCount} file categories · graph density {analysis.stats.density.toFixed(3)}
            </p>
          </section>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <FileList title="Most connected files" files={mostConnected} />
          <FileList title="Largest source files" files={largest} metric={(file) => `${file.lines_of_code} LOC`} />
        </div>

        <section className="rounded-lg border border-[#292A35] bg-[#14151B] p-4">
          <h2 className="mb-3 text-[13px] font-medium">Likely application entry points</h2>
          {analysis.entry_points.length ? (
            <div className="space-y-2">
              {analysis.entry_points.map((entry) => (
                <div key={entry.file_id} className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="font-mono text-[#67E8F9]">{entry.path}</span>
                  <span className="text-[#666978]">{entry.confidence} · {entry.reason}</span>
                </div>
              ))}
            </div>
          ) : <p className="text-[12px] text-[#666978]">No likely entry point was detected.</p>}
        </section>
      </div>
    </div>
  );
}

function FileList({
  title,
  files,
  metric = (file) => `rank ${file.rank}`,
}: {
  title: string;
  files: FileRecord[];
  metric?: (file: FileRecord) => string;
}) {
  return (
    <section className="rounded-lg border border-[#292A35] bg-[#14151B] p-4">
      <h2 className="mb-3 text-[13px] font-medium">{title}</h2>
      {files.length ? (
        <div className="space-y-2">
          {files.map((file) => (
            <div key={file.id} className="flex items-center justify-between gap-3 text-[11px]">
              <span className="truncate font-mono text-[#C9CBD6]">{file.path}</span>
              <span className="shrink-0 text-[#666978]">{metric(file)}</span>
            </div>
          ))}
        </div>
      ) : <p className="text-[12px] text-[#666978]">No source files found.</p>}
    </section>
  );
}

function PageMessage({ children, error = false }: { children: React.ReactNode; error?: boolean }) {
  return <div className={`grid h-full place-items-center text-[13px] ${error ? "text-[#FB7185]" : "text-[#9294A3]"}`}>{children}</div>;
}
