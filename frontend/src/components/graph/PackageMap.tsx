import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Folder } from "lucide-react";
import { api } from "../../services/api";
import type { GraphPayload } from "../../types";

type GraphNode = GraphPayload["nodes"][number];
type Step = { node: GraphNode; via: string; symbol?: boolean };
const button = "rounded-control border border-border bg-surface px-3 py-2 text-left text-sm hover:border-accent";
const manifests = new Set(["package.json", "pyproject.toml", "Cargo.toml", "go.mod", "pom.xml"]);

function groupPackages(nodes: GraphNode[]) {
  const roots = new Set(nodes.filter(n => manifests.has(n.data.name)).map(n => n.data.path.split("/").slice(0, -1).join("/")));
  const groups = new Map<string, GraphNode[]>();
  for (const node of nodes) {
    const parts = node.data.path.split("/").slice(0, -1);
    let group = parts[0] || ".";
    for (let depth = parts.length; depth > 0; depth--) {
      const path = parts.slice(0, depth).join("/");
      if (roots.has(path)) { group = path; break; }
    }
    const members = groups.get(group) ?? [];
    members.push(node);
    groups.set(group, members);
  }
  return [...groups].sort((a,b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
}

export function PackageMap({ repoId, openFile }: { repoId: string; openFile: (id: string) => void }) {
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [graph, setGraph] = useState<GraphPayload | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, retry] = useState(0);
  const [group, setGroup] = useState("");
  const browsing = Boolean(group);
  const requests = useRef(new Map<string, Promise<unknown>>());
  useEffect(() => {
    let active = true;
    const request = <T,>(key: string, load: () => Promise<T>, apply: (result: T) => void) => {
      const pending = requests.current.get(key) as Promise<T> | undefined ?? load();
      requests.current.set(key, pending);
      pending.then(value => { if (active) apply(value); }).catch((reason: Error) => {
        requests.current.delete(key);
        if (active) setLoadError(reason.message);
      });
    };
    setLoadError("");
    if (!counts) request("packages", () => api.packages(repoId), setCounts);
    else if (browsing && !graph) request("files", () => api.graph(repoId, "files"), setGraph);
    return () => { active = false; };
  }, [repoId, counts, browsing, graph, attempt]);
  const groups = useMemo(() => graph ? groupPackages(graph.nodes) : [], [graph]);
  const [steps, setSteps] = useState<Step[]>([]);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(6);
  const [symbols, setSymbols] = useState<GraphPayload | null>(null);
  const [error, setError] = useState("");
  const current = steps.at(-1);
  const python = !!current && (current.symbol || current.node.data.path.endsWith(".py"));
  useEffect(() => {
    if (!python || symbols) return;
    let active = true;
    setError("");
    api.graph(repoId, "symbols").then(result => { if (active) setSymbols(result); })
      .catch((reason: Error) => { if (active) setError(reason.message); });
    return () => { active = false; };
  }, [python, symbols, repoId]);

  function resetSearch() { setQuery(""); setLimit(6); }
  function follow(node: GraphNode, via: string, symbol = false) {
    setSteps([...steps, {node, via, symbol}]);
    resetSearch();
  }

  const fileIndex = useMemo(() => new Map(graph?.nodes.map(n => [n.id, n])), [graph]);
  const symbolIndex = useMemo(() => new Map(symbols?.nodes.map(n => [n.id, n])), [symbols]);
  const members = groups.find(([name]) => name === group)?.[1] ?? [];
  const options: { label: string; detail: string; select: () => void }[] = [];
  let heading = "Packages and folders";
  if (!group) {
    for (const [name, files] of Object.entries(counts ?? {}).sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0]))) options.push({
      label: name === "." ? "Repository root" : name, detail: `${files} files`,
      select: () => { setGroup(name); resetSearch(); }
    });
  } else if (!current) {
    heading = "Choose a starting file";
    const preferred = (n: GraphNode) => n.data.status === "entry" || /^(index\.[cm]?[jt]sx?|__main__\.py)$/.test(n.data.name);
    for (const node of [...members].sort((a,b) => Number(preferred(b)) - Number(preferred(a)) || a.data.path.length - b.data.path.length)) {
      options.push({ label: node.data.path, detail: preferred(node) ? "Possible entry point" : "", select: () => follow(node, "") });
    }
  } else {
    heading = current.symbol ? "Calls from this symbol" : "Explore this file";
    if (!current.symbol && python) {
      for (const node of symbols?.nodes ?? []) {
        if (node.data.fileId === current.node.id) options.push({label: node.data.name, detail: node.data.category, select: () => follow(node, "defines", true)});
      }
    }
    const edges = current.symbol ? symbols?.edges ?? [] : graph?.edges ?? [];
    const index = current.symbol ? symbolIndex : fileIndex;
    for (const edge of edges) {
      const relation = edge.data?.relationship ?? edge.label ?? "depends on";
      if (edge.source !== current.node.id || (current.symbol && relation !== "calls")) continue;
      const next = index.get(edge.target);
      if (next) options.push({label: current.symbol ? next.data.name : next.data.path, detail: relation, select: () => follow(next, relation, current.symbol)});
    }
  }
  const matches = options.filter(o => o.label.toLowerCase().includes(query.trim().toLowerCase()));
  if (loadError) return <div className="p-5"><p role="alert">{loadError}</p><button className={button} onClick={() => retry(attempt + 1)}>Try again</button></div>;
  if (!counts || (browsing && !graph)) return <p role="status" className="p-5 text-sm text-muted">{browsing ? "Loading package files…" : "Loading packages…"}</p>;
  return <div className="h-full overflow-auto bg-bg p-5 text-text"><div className="mx-auto max-w-4xl space-y-4">
    {group && <nav aria-label="Architecture path" className="flex flex-wrap items-center gap-2 text-sm">
      <button className="text-accent" onClick={() => {setGroup(""); setSteps([]); resetSearch();}}>Packages</button><ArrowRight size={14}/>
      <button className="text-accent" onClick={() => {setSteps([]); resetSearch();}}>{group === "." ? "Repository root" : group}</button>
      {steps.map((step,i) => <span className="inline-flex items-center gap-1" key={i}><ArrowRight size={14}/><span className="text-xs text-muted">{step.via}</span><button onClick={() => {setSteps(steps.slice(0,i+1)); resetSearch();}}>{step.node.data.name}</button></span>)}
    </nav>}
    {current && <div className="rounded-card border border-accent bg-surface p-4"><h2 className="font-semibold">{current.node.data.name}</h2><p className="break-all text-xs text-muted">{current.node.data.path}</p><button className="mt-2 text-sm text-accent" onClick={() => openFile(String(current.node.data.fileId ?? current.node.id))}>Open source</button></div>}
    <h2 className="text-lg font-semibold">{heading}</h2>
    {options.length > 6 && <input aria-label={`Search ${heading.toLowerCase()}`} placeholder="Filter by name or path" className={button} value={query} onChange={e => {setQuery(e.target.value); setLimit(6);}}/>}
    <div className="grid gap-2 sm:grid-cols-2">{matches.slice(0,limit).map((o,i) => <button key={i} className={button} onClick={o.select}>
      {!group && <Folder size={15} className="mr-2 inline text-accent"/>}<span className="break-all">{o.label}</span>{o.detail && <span className="block text-xs text-muted">{o.detail}</span>}
    </button>)}</div>
    {python && !symbols && <p className="text-sm text-muted">{error || "Loading Python symbols…"}</p>}
    {!matches.length && (!python || symbols || error) && <p className="text-sm text-muted">{query ? "No matches." : current?.symbol ? "No further calls resolved by static analysis." : "No internal dependencies detected."}</p>}
    {matches.length > limit && <button className="text-sm text-accent" onClick={() => setLimit(limit+6)}>Show more ({matches.length-limit})</button>}
  </div></div>;
}
