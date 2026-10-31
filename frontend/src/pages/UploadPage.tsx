import { motion } from "framer-motion";
import { GitBranch, Upload, Waypoints } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../services/api";
import type { Repository } from "../types";

const STAGES = [
  { stage: "fetching", label: "Fetching GitHub repository" },
  { stage: "extracting", label: "Extracting repository files" },
  { stage: "scanning", label: "Scanning directory structure" },
  { stage: "detecting_imports", label: "Detecting imports and dependencies" },
  { stage: "identifying_entry_points", label: "Identifying entry points" },
  { stage: "building_graph", label: "Building architecture graph" },
];

export function UploadPage() {
  const navigate = useNavigate();
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [githubUrl, setGithubUrl] = useState("");
  const [importingGithub, setImportingGithub] = useState(false);
  const [maxUploadMb, setMaxUploadMb] = useState<number | null>(null);
  const [active, setActive] = useState<Repository | null>(null);
  const [recent, setRecent] = useState<Repository[]>([]);
  const [recentError, setRecentError] = useState("");

  useEffect(() => {
    api.listRepos()
      .then(setRecent)
      .catch((reason: unknown) => setRecentError(reason instanceof Error ? reason.message : "Could not load recent repositories."));
  }, []);

  useEffect(() => {
    let active = true;
    api.health()
      .then(({ max_upload_mb }) => {
        if (active) setMaxUploadMb(max_upload_mb);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not read the backend upload limit.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!active || active.status === "ready" || active.status === "failed") return;
    let running = true;
    const timer = setInterval(async () => {
      try {
        const repo = await api.getRepo(active.id);
        if (!running) return;
        setActive(repo);
        if (repo.status === "ready") {
          clearInterval(timer);
          navigate(`/r/${repo.id}/graph`);
        }
        if (repo.status === "failed") clearInterval(timer);
      } catch (reason) {
        if (!running) return;
        clearInterval(timer);
        setError(reason instanceof Error ? reason.message : "Could not retrieve analysis status.");
      }
    }, 700);
    return () => {
      running = false;
      clearInterval(timer);
    };
  }, [active, navigate]);

  async function handleFile(file: File) {
    setError("");
    if (!file.name.toLowerCase().endsWith(".zip")) {
      setError("Only ZIP archives are accepted.");
      return;
    }
    if (maxUploadMb !== null && file.size > maxUploadMb * 1024 * 1024) {
      setError(`File exceeds the ${maxUploadMb} MB upload limit.`);
      return;
    }
    try {
      const repo = await api.upload(file, setProgress);
      setActive(repo);
      setProgress(100);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    }
  }

  async function sample() {
    setError("");
    try {
      const repo = await api.loadSample();
      setActive(repo);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load the sample repository.");
    }
  }

  async function importGithub(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setImportingGithub(true);
    try {
      const repo = await api.importGithub(githubUrl);
      setActive(repo);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not import this GitHub repository.");
    } finally {
      setImportingGithub(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#090A0D] px-6 py-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-10 flex items-center gap-3">
          <Waypoints className="text-[#A78BFA]" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Unfold</h1>
            <p className="text-sm text-[#9294A3]">Understand Any Codebase.</p>
          </div>
        </div>

        <motion.div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            const file = e.dataTransfer.files[0];
            if (file) handleFile(file);
          }}
          className={`rounded-2xl border border-dashed p-10 text-center ${
            drag ? "border-[#A78BFA] bg-[#A78BFA10]" : "border-[#292A35] bg-[#14151B]"
          }`}
        >
          <Upload className="mx-auto mb-3 text-[#A78BFA]" />
          <p className="text-[15px]">Drop a repository ZIP here</p>
          <p className="mt-1 text-[12px] text-[#666978]">
            ZIP archives of source repositories. Python, JavaScript, and TypeScript are analyzed for imports.
          </p>
          <label className="mt-4 inline-block cursor-pointer rounded-md bg-[#A78BFA] px-4 py-2 text-sm text-[#090A0D]">
            Select ZIP
            <input
              type="file"
              accept=".zip"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
            />
          </label>
          <button onClick={sample} className="ml-3 text-sm text-[#67E8F9]">
            Load HelixBoard sample
          </button>
          <div className="my-6 flex items-center gap-3 text-[10px] uppercase tracking-wider text-[#666978]">
            <span className="h-px flex-1 bg-[#292A35]" />
            or import from GitHub
            <span className="h-px flex-1 bg-[#292A35]" />
          </div>
          <form onSubmit={importGithub} className="mx-auto flex max-w-xl flex-col gap-2 sm:flex-row">
            <label className="relative min-w-0 flex-1">
              <GitBranch size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#666978]" />
              <input
                type="url"
                required
                value={githubUrl}
                onChange={(event) => setGithubUrl(event.target.value)}
                placeholder="https://github.com/owner/repository"
                aria-label="GitHub repository URL"
                className="w-full rounded-md border border-[#292A35] bg-[#090A0D] py-2 pl-9 pr-3 font-mono text-[12px] outline-none placeholder:text-[#666978] focus:border-[#A78BFA]"
              />
            </label>
            <button
              type="submit"
              disabled={importingGithub}
              className="rounded-md border border-[#A78BFA55] bg-[#A78BFA]/15 px-4 py-2 text-[12px] text-[#C4B5FD] hover:bg-[#A78BFA]/25 disabled:cursor-wait disabled:opacity-60"
            >
              {importingGithub ? "Fetching…" : "Analyze Repository"}
            </button>
          </form>
          <p className="mt-2 text-[10px] text-[#666978]">
            Public GitHub repositories · {maxUploadMb === null ? "upload limit set by backend" : `max ${maxUploadMb} MB archive`}
          </p>
          {progress !== null && !active ? <p className="mt-3 font-mono text-xs text-[#9294A3]">Uploading {progress}%</p> : null}
          {error ? <p className="mt-3 text-sm text-[#FB7185]">{error}</p> : null}
        </motion.div>

        {active ? (
          <div className="mt-6 rounded-xl border border-[#292A35] bg-[#14151B] p-4">
            <p className="text-[12px] uppercase tracking-wider text-[#666978]">Processing {active.name}</p>
            <ul className="mt-3 space-y-2">
              {STAGES.map(({ stage, label }, index) => {
                const stageIndex = STAGES.findIndex((item) => item.stage === active.stage);
                const done = active.status === "ready" || stageIndex > index;
                const isCurrent = active.stage === stage;
                return (
                  <li key={label} className="flex items-center gap-2 text-[13px]">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        done || isCurrent ? "bg-[#34D399]" : "bg-[#292A35]"
                      }`}
                    />
                    <span className={done || isCurrent ? "text-[#E8E9F0]" : "text-[#666978]"}>{label}</span>
                  </li>
                );
              })}
            </ul>
            {active.error ? <p className="mt-2 text-sm text-[#FB7185]">{active.error}</p> : null}
          </div>
        ) : null}

        <section className="mt-10">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[12px] uppercase tracking-wider text-[#666978]">Recent repositories</h2>
            <button onClick={() => navigate("/repositories")} className="text-[12px] text-[#67E8F9]">
              View all
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {recent.length === 0 ? (
              <p className="text-sm text-[#666978]">{recentError || "No repositories analyzed yet."}</p>
            ) : (
              recent.map((repo) => (
                <button
                  key={repo.id}
                  onClick={() => navigate(repo.status === "ready" ? `/r/${repo.id}/graph` : "/")}
                  className="rounded-xl border border-[#292A35] bg-[#14151B] p-3 text-left hover:border-[#A78BFA55]"
                >
                  <div className="text-sm">{repo.name}</div>
                  <div className="font-mono text-[11px] text-[#666978]">
                    {repo.language || "Unknown"} · {repo.file_count} files · {repo.status}
                  </div>
                </button>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
