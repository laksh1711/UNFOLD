import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../services/api";
import type { Repository } from "../types";

export function RepositoriesPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const navigate = useNavigate();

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
    <div className="min-h-screen bg-[#090A0D] px-6 py-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold">Repositories</h1>
            <p className="text-sm text-[#9294A3]">Session-local analyzed archives.</p>
          </div>
          <button onClick={() => navigate("/")} className="rounded-md bg-[#A78BFA] px-3 py-1.5 text-sm text-[#090A0D]">
            Upload another
          </button>
        </div>
        {error ? <p role="alert" className="mb-3 text-[12px] text-[#FB7185]">{error}</p> : null}
        <div className="space-y-2">
          {repos.map((repo) => (
            <div key={repo.id} className="flex items-center justify-between rounded-xl border border-[#292A35] bg-[#14151B] px-4 py-3">
              <div>
                <div>{repo.name}</div>
                <div className="font-mono text-[11px] text-[#666978]">
                  {new Date(repo.created_at).toLocaleString()} · {repo.language || "—"} · {repo.file_count} files ·{" "}
                  {repo.status}
                </div>
              </div>
              <div className="flex gap-2 text-[12px]">
                <button
                  className="text-[#67E8F9]"
                  onClick={() => repo.status === "ready" && navigate(`/r/${repo.id}/graph`)}
                >
                  Open
                </button>
                <button
                  className="text-[#FBBF24]"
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
                  className="text-[#FB7185]"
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
          {!repos.length && !error ? (
            <div className="rounded-xl border border-[#292A35] bg-[#14151B] p-5 text-[13px] text-[#9294A3]">
              No repositories yet. Upload a ZIP archive or load the HelixBoard demo.
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
