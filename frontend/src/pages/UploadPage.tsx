import { motion } from "framer-motion";
import { GitBranch, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { GitHubLibrary } from "../components/GitHubLibrary";
import { Link, useNavigate } from "react-router-dom";
import { api, type Account } from "../services/api";
import type { Repository } from "../types";
import { ThemeToggle } from "../components/theme/ThemeToggle";

const STAGES = [
  { stage: "fetching", label: "Fetching GitHub repository" },
  { stage: "extracting", label: "Extracting repository files" },
  { stage: "scanning", label: "Scanning directory structure" },
  { stage: "detecting_imports", label: "Detecting imports and dependencies" },
  { stage: "identifying_entry_points", label: "Identifying entry points" },
  { stage: "building_graph", label: "Building architecture graph" },
];

export function UploadPage({ user }: { user?: Account }) {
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
        if (repo.status === "ready" || repo.stage === "preparing_sources") {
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
      const repo = await api.upload(file, setProgress, !!user);
      setActive(repo);
      setProgress(100);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    }
  }

  async function sample() {
    setError("");
    try {
      const repo = await api.loadSample(!!user);
      setActive(repo);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load the sample repository.");
    }
  }

  async function importGithub(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await selectRepository(githubUrl);
  }

  async function selectRepository(url: string) {
    setError("");
    setImportingGithub(true);
    try {
      const repo = await api.importGithub(url, !!user);
      setActive(repo);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not import this GitHub repository.");
    } finally {
      setImportingGithub(false);
    }
  }

  return (
    <div className="min-h-screen bg-bg px-6 py-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8 flex items-center justify-center gap-3">
          <img src="/unfold-logo.png" width="32" height="32" alt="" className="shrink-0" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-text">Unfold</h1>
            <p className="text-sm text-muted">Understand Any Codebase.</p>
          </div>
        </div>

        <div className="mb-6 flex items-center justify-between gap-4">
          <h2 className="min-w-0 truncate text-lg font-medium">{user ? user.name + "’s workspace" : "Shared guest workspace"}</h2>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            {user ? <button className="text-sm text-accent hover:underline" onClick={async () => {
              try { await api.logout(); window.location.assign("/login"); }
              catch { setError("Could not sign out. Please try again."); }
            }}>Sign out</button> : <Link className="text-sm text-accent hover:underline" to="/login">Sign in</Link>}
          </div>
        </div>
        {importingGithub && <p role="status" className="mb-3 text-sm text-muted">Starting GitHub import…</p>}
        {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
        {user?.provider === "github" && <GitHubLibrary select={selectRepository} busy={importingGithub || (!!active && active.status !== "failed" && active.status !== "ready")} />}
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
          className={`rounded-card border border-dashed p-8 text-center shadow-card transition-colors hover:border-accent/50 sm:p-10 ${
            drag ? "border-accent bg-accent-soft" : "border-border bg-surface"
          }`}
        >
          <Upload className="mx-auto mb-3 text-accent" />
          <p className="text-[15px] font-medium text-text">Drop a repository ZIP here</p>
          <p className="mt-1 text-[13px] text-muted">
            ZIP archives of source repositories. Python, JavaScript, and TypeScript are analyzed for imports.
          </p>
          <label className="mt-5 inline-block cursor-pointer rounded-control bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover">
            Select ZIP
            <input
              type="file"
              accept=".zip"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
            />
          </label>
          <button type="button" onClick={sample} className="ml-3 text-sm text-accent underline-offset-4 hover:underline">
            Load HelixBoard sample
          </button>
          <div className="my-6 flex items-center gap-3 text-[11px] uppercase tracking-wider text-subtle">
            <span className="h-px flex-1 bg-border" />
            or import from GitHub
            <span className="h-px flex-1 bg-border" />
          </div>
          <form onSubmit={importGithub} className="mx-auto flex max-w-xl flex-col gap-2 sm:flex-row">
            <label className="relative min-w-0 flex-1">
              <GitBranch size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-subtle" />
              <input
                type="url"
                required
                value={githubUrl}
                onChange={(event) => setGithubUrl(event.target.value)}
                placeholder="https://github.com/owner/repository"
                aria-label="GitHub repository URL"
                className="w-full rounded-control border border-border bg-surface py-2 pl-9 pr-3 text-[13px] text-text outline-none placeholder:text-subtle focus:border-accent"
              />
            </label>
            <button
              type="submit"
              disabled={importingGithub}
              className="rounded-control border border-accent/25 bg-accent-soft px-4 py-2 text-[13px] font-medium text-accent hover:bg-accent/10 disabled:cursor-wait disabled:opacity-60"
            >
              {importingGithub ? "Fetching…" : "Analyze Repository"}
            </button>
          </form>
          <p className="mt-2 text-[12px] text-subtle">
            {user?.provider === "github" ? "Public and authorized private repositories" : "Public GitHub repositories"} · {maxUploadMb === null ? "upload limit set by backend" : `max ${maxUploadMb} MB archive`}
          </p>
          {progress !== null && !active ? <p className="mt-3 text-xs text-muted">Uploading {progress}%</p> : null}
        </motion.div>

        {active ? (
          <div className="mt-6 rounded-card border border-border bg-surface p-4 shadow-card">
            <p className="text-[12px] uppercase tracking-wider text-subtle">Processing {active.name}</p>
            <ul className="mt-3 space-y-2">
              {STAGES.map(({ stage, label }, index) => {
                const stageIndex = STAGES.findIndex((item) => item.stage === active.stage);
                const done = active.status === "ready" || stageIndex > index;
                const isCurrent = active.stage === stage;
                return (
                  <li key={label} className="flex items-center gap-2 text-[13px]">
                    <span
                      className={`h-1.5 w-1.5 rounded-pill ${
                      done || isCurrent ? "bg-success" : "bg-border"
                      }`}
                    />
                  <span className={done || isCurrent ? "text-text" : "text-subtle"}>{label}</span>
                  </li>
                );
              })}
            </ul>
            {active.error ? <p className="mt-2 text-sm text-danger">{active.error}</p> : null}
          </div>
        ) : null}

        <section className="mt-10">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[12px] font-medium uppercase tracking-wider text-subtle">Recent repositories</h2>
            <div className="flex gap-4"><button type="button" onClick={() => navigate("/repositories?view=saved")} className="text-[13px] text-accent hover:underline">Saved projects</button>
            <button type="button" onClick={() => navigate("/repositories")} className="text-[13px] text-accent hover:underline">
              View all
            </button></div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {recent.length === 0 ? (
              <div className="col-span-full rounded-card border border-border bg-surface px-4 py-5 text-sm text-muted">
                {recentError || "No repositories yet. Upload a ZIP archive or load the sample to get started."}
              </div>
            ) : (
              recent.map((repo) => (
                <button
                  key={repo.id}
                  onClick={() => navigate((repo.status === "ready" || repo.stage === "preparing_sources") ? `/r/${repo.id}/graph` : "/")}
                  className="rounded-card border border-border bg-surface p-4 text-left shadow-card transition-colors hover:border-accent/40"
                >
                  <div className="text-sm font-medium text-text">{repo.name}</div>
                  <div className="mt-1 text-[12px] text-subtle">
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
