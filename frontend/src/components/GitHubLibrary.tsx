import { useEffect, useState } from "react";
import { ArrowUpRight, LockKeyhole, Search } from "lucide-react";
import { api, type GitHubRepo } from "../services/api";

type Kind = "owned" | "starred";
const labels = { owned: "Your repositories", starred: "Starred" };

function useRepositories(kind: Kind, attempt: number) {
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setRepos([]);
      setLoading(true);
      setError("");
      let page: number | null = 1;
      const seen = new Set<number>();
      try {
        while (page !== null) {
          const result = await api.githubRepos(kind, page, controller.signal);
          if (controller.signal.aborted) return;
          const batch = result.items.filter(repo => !seen.has(repo.id));
          batch.forEach(repo => seen.add(repo.id));
          setRepos(previous => [...previous, ...batch]);
          page = result.next;
        }
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Could not load repositories.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [kind, attempt]);
  return { repos, loading, error };
}

export function GitHubLibrary({ select, busy }: { select: (url: string) => void; busy: boolean }) {
  const [kind, setKind] = useState<Kind>("owned");
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const owned = useRepositories("owned", attempt);
  const starred = useRepositories("starred", attempt);
  const { repos, loading, error } = kind === "owned" ? owned : starred;
  const filtered = repos.filter(repo => repo.full_name.toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="mb-6 rounded-card border border-border bg-surface p-5 shadow-card">
    <h2 className="mb-4 text-xl font-semibold">GitHub repositories</h2>
    <div className="flex gap-2">{(["owned", "starred"] as const).map(tab => <button type="button" aria-pressed={tab === kind} key={tab} onClick={() => setKind(tab)}
      className={`rounded-control px-3 py-2 text-sm font-medium ${tab === kind ? "bg-accent-soft text-accent" : "text-muted"}`}>{labels[tab]}</button>)}</div>
    <label className="my-4 flex items-center gap-2 rounded-control border border-border px-3 py-2 text-muted"><Search size={16} /><input className="w-full text-sm" type="search" aria-label="Filter repositories" placeholder="Filter by owner or repository" value={query} onChange={e => setQuery(e.target.value)} /></label>
    <ul className="max-h-80 overflow-auto divide-y divide-border">{filtered.map(repo => <li key={repo.id}>
      <button type="button" disabled={busy} onClick={() => select(repo.html_url)} className="flex w-full items-center gap-2 py-3 text-left hover:text-accent disabled:opacity-50">
        <span className="min-w-0 flex-1 break-all text-sm font-medium">{repo.full_name}</span>
        {repo.private && <LockKeyhole size={14} aria-label="Private repository" />}
        <span className="text-xs text-muted">{repo.language}</span><ArrowUpRight size={16} aria-label="View architecture" />
      </button></li>)}</ul>
    {loading && <p role="status" className="text-sm text-muted">Loading repositories…</p>}
    {error && <p role="alert" className="text-sm text-danger">{error} <button onClick={() => setAttempt(n => n + 1)} className="underline">Retry</button></p>}
    {!loading && !error && !filtered.length && <p className="text-sm text-muted">{query ? "No repositories match your search." : kind === "starred" ? "Your starred repositories will appear here." : "No accessible repositories found."}</p>}
  </section>;
}
