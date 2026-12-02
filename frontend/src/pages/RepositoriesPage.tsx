import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../services/api";
import type { Repository } from "../types";
import { ThemeToggle } from "../components/theme/ThemeToggle";

export function RepositoriesPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const navigate = useNavigate();

  const [params, setParams] = useSearchParams();
  const savedOnly = params.get("view") === "saved";
  const visible = savedOnly ? repos.filter((repo) => repo.saved) : repos;

  const refresh = async () => {
    try {
      setRepos(await api.listRepos());
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load repositories.");
    }
  };

  useEffect(() => {
    let active = true;
    api.listRepos()
      .then((items) => {
        if (active) setRepos(items);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load repositories.");
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-bg px-6 py-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-semibold text-text"><img src="/unfold-logo.png" width="32" height="32" alt="Unfold" className="shrink-0" />Repositories</h1>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button onClick={() => navigate("/")} className="rounded-control bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-hover">
              Upload another
            </button>
          </div>
        </div>
        <div className="mb-4 flex gap-4 text-sm">
          <button aria-pressed={!savedOnly} className={!savedOnly ? "text-accent" : "text-muted"} onClick={() => setParams({})}>All repositories</button>
          <button aria-pressed={savedOnly} className={savedOnly ? "text-accent" : "text-muted"} onClick={() => setParams({view: "saved"})}>Saved projects</button>
        </div>
        {error ? <p role="alert" className="mb-3 text-[12px] text-danger">{error}</p> : null}
        <div className="space-y-2">
          {visible.map((repo) => (
            <div key={repo.id} className="flex items-center justify-between rounded-card border border-border bg-surface px-4 py-3 shadow-card">
              <div>
                <div className="font-medium text-text">{repo.name}</div>
                <div className="text-[12px] text-subtle">
                  {new Date(repo.created_at).toLocaleString()} · {repo.language || "—"} · {repo.file_count} files ·{" "}
                  {repo.status}
                </div>
              </div>
              <div className="flex gap-2 text-[12px]">
                <button
                  className="text-accent hover:underline"
                  onClick={() => (repo.status === "ready" || repo.stage === "preparing_sources") && navigate(`/r/${repo.id}/graph`)}
                >
                  Open
                </button>
                <button
                  className="text-warning hover:underline"
                  disabled={busyId === repo.id}
                  onClick={async () => {
                    setBusyId(repo.id);
                    try {
                      await api.reanalyze(repo.id);
                      await refresh();
                    } catch (reason) {
                      setError(reason instanceof Error ? reason.message : "Could not reanalyze repository.");
                    } finally {
                      setBusyId("");
                    }
                  }}
                >
                  {busyId === repo.id ? "Working…" : "Reanalyze"}
                </button>
                <button
                  className="text-danger hover:underline"
                  disabled={busyId === repo.id}
                  onClick={async () => {
                    setBusyId(repo.id);
                    try {
                      await api.deleteRepo(repo.id);
                      await refresh();
                    } catch (reason) {
                      setError(reason instanceof Error ? reason.message : "Could not delete repository.");
                    } finally {
                      setBusyId("");
                    }
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
          {!visible.length && !error ? (
            <div className="rounded-card border border-border bg-surface p-5 text-[13px] text-muted shadow-card">
              {savedOnly ? "Open an analyzed repository and choose Save project to find it here." : "No repositories yet. Upload a ZIP archive or load the HelixBoard demo."}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
