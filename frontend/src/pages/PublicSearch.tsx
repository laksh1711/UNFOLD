import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { api, type GitHubRepo } from "../services/api";
import { ThemeToggle } from "../components/theme/ThemeToggle";

export function PublicSearchBar() {
  const navigate = useNavigate();
  const location = useLocation();
  const query = location.pathname === "/search" ? new URLSearchParams(location.search).get("q") ?? "" : "";
  return <header className="flex h-14 items-center justify-center gap-3 border-b border-border bg-surface px-4">
    <form key={query} role="search" className="flex w-full max-w-3xl items-center gap-2 rounded-control border border-border px-3" onSubmit={event => {
      event.preventDefault();
      const value = String(new FormData(event.currentTarget).get("query") ?? "").trim();
      if (/^\/profile(?:\s|$)/i.test(value)) {
        const username = value.replace(/^\/profile\s*/i, "").replace(/^@/, "");
        if (!/^[a-z\d]+(?:-[a-z\d]+)*$/i.test(username) || username.length > 39) {
          const input = event.currentTarget.elements.namedItem("query") as HTMLInputElement;
          input.setCustomValidity("Enter a GitHub username, for example /profile octocat.");
          input.reportValidity();
          return;
        }
        navigate(`/profile/${username}`);
        return;
      }
      if (value) navigate("/search?" + new URLSearchParams({ q: value }));
    }}>
      <Search size={16} className="text-muted" />
      <input name="query" type="search" defaultValue={query} required maxLength={240} onInput={event => event.currentTarget.setCustomValidity("")} aria-label="Search repositories or open a GitHub profile with /profile username" placeholder="Search repositories or type /profile username" className="min-w-0 flex-1 py-2 text-sm text-text outline-none placeholder:text-subtle" />
      <button className="text-sm font-medium text-accent">Search</button>
    </form>
    <ThemeToggle />
  </header>;
}

type Result = GitHubRepo & { description: string | null; stargazers_count: number };

export function PublicSearchPage() {
  const location = useLocation();
  return <SearchResults key={location.search} />;
}

function SearchResults() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q")?.trim() ?? "";
  const page = Math.max(1, Math.min(50, Number.parseInt(params.get("page") ?? "1", 10) || 1));
  const analysis = params.get("analysis");
  const navigate = useNavigate();
  const [result, setResult] = useState<{items: Result[]; total_count: number} | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [opening, setOpening] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    if (!query || analysis) return;
    async function search() {
      try {
        const args = new URLSearchParams({ q: query + " is:public", page: String(page), per_page: "20" });
        const response = await fetch("https://api.github.com/search/repositories?" + args, { signal: controller.signal, credentials: "omit" });
        if (!response.ok) throw new Error([403,429].includes(response.status) ? "GitHub’s search rate limit was reached. Try again in a minute." : response.status === 422 ? "GitHub could not process this search. Try a more specific query." : "GitHub search is unavailable. Please try again.");
        const data = await response.json();
        if (!controller.signal.aborted) setResult(data);
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Search failed.");
      }
    }
    void search();
    return () => controller.abort();
  }, [query, page, analysis]);

  useEffect(() => {
    if (!analysis) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll(id: string) {
      try {
        const repo = await api.getRepo(id);
        if (!active) return;
        if (repo.status === "ready" || repo.stage === "preparing_sources") return navigate(`/r/${id}/graph`, { replace: true });
        if (repo.status === "failed") throw new Error(repo.error || "Analysis failed.");
        setStatus(repo.stage_label || "Analyzing repository…");
        timer = setTimeout(() => void poll(id), 1000);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not open repository.");
      }
    }
    void poll(analysis);
    return () => { active = false; clearTimeout(timer); };
  }, [analysis, navigate]);
  async function open(repo: Result) {
    setOpening(true); setError("");
    try {
      const {user} = await api.session();
      const imported = await api.importGithub(repo.html_url, !!user);
      setParams({q: query, page: String(page), analysis: imported.id});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not import repository.");
    } finally { setOpening(false); }
  }
  return <main className="mx-auto max-w-3xl p-5">
    <button onClick={() => navigate("/")} className="mb-5 text-sm text-accent">← Unfold home</button>
    <h1 className="mb-4 text-xl font-semibold">{analysis ? "Opening architecture" : "Public GitHub repositories"}</h1>
    {error && <p role="alert" className="mb-4 text-danger">{error}</p>}
    {analysis ? <><p role="status">{!error && (status || "Fetching repository…")}</p><button className="mt-4 text-accent" onClick={() => setParams({q: query,page:String(page)})}>Back to results</button></> :
      !result ? <p role="status">{!error && (query ? "Searching GitHub…" : "Enter a repository name, owner, or keyword above.")}</p> :
      <>{!result.items.length && <p>No public repositories matched your search.</p>}
        <ul className="divide-y divide-border">{result.items.map(repo => <li key={repo.id} className="py-3">
          <button disabled={opening} onClick={() => void open(repo)} className="break-all text-left font-semibold text-accent hover:underline">{repo.full_name}</button>
          <p className="text-sm text-muted">{repo.description}</p><small>{repo.language} · ★ {repo.stargazers_count.toLocaleString()}</small>
        </li>)}</ul>
        <div className="mt-4 flex gap-6 text-accent">
          {page > 1 && <button onClick={() => setParams({q:query,page:String(page-1)})}>Previous</button>}
          {page * 20 < Math.min(result.total_count,1000) && <button onClick={() => setParams({q:query,page:String(page+1)})}>Next</button>}
        </div></>}
  </main>;
}
