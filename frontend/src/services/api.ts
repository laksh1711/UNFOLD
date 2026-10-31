import type {
  AnalysisOverview,
  FileRecord,
  GraphPayload,
  Repository,
  SyllabusSection,
  TreeNode,
} from "../types";

const json = async <T>(response: Response | Promise<Response>): Promise<T> => {
  const resolved = await response;
  if (!resolved.ok) {
    const body = await resolved.json().catch(() => ({ detail: resolved.statusText }));
    const detail = (body as { detail?: string }).detail || "Request failed";
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  return resolved.json() as Promise<T>;
};

export const api = {
  health: () => json<{ gemma_configured: boolean; model: string }>(fetch("/api/health")),
  listRepos: () => json<Repository[]>(fetch("/api/repositories")),
  getRepo: (id: string) => json<Repository>(fetch(`/api/repositories/${id}`)),
  deleteRepo: (id: string) => json<{ ok: boolean }>(fetch(`/api/repositories/${id}`, { method: "DELETE" })),
  reanalyze: (id: string) =>
    json<Repository>(fetch(`/api/repositories/${id}/analyze`, { method: "POST" })),
  upload: async (file: File, onProgress?: (pct: number) => void) => {
    return new Promise<Repository>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/repositories/upload");
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
      };
      xhr.onload = () => {
        try {
          const body = JSON.parse(xhr.responseText);
          if (xhr.status >= 400) reject(new Error(body.detail || "Upload failed"));
          else resolve(body);
        } catch {
          reject(new Error("Upload failed"));
        }
      };
      xhr.onerror = () => reject(new Error("Upload failed"));
      const data = new FormData();
      data.append("file", file);
      xhr.send(data);
    });
  },
  loadSample: () => json<Repository>(fetch("/api/repositories/sample", { method: "POST" })),
  importGithub: (url: string) =>
    json<Repository>(
      fetch("/api/repositories/import-github", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      }),
    ),
  analysis: (id: string) => json<AnalysisOverview>(fetch(`/api/repositories/${id}/analysis`)),
  graph: (id: string, mode: "files" | "overview" = "files") =>
    json<GraphPayload>(fetch(`/api/repositories/${id}/graph?mode=${mode}`)),
  files: (id: string) => json<{ tree: TreeNode; files: FileRecord[] }>(fetch(`/api/repositories/${id}/files`)),
  file: (id: string, fileId: string) =>
    json<FileRecord>(fetch(`/api/repositories/${id}/files/${fileId}`)),
  syllabus: (id: string) => json<{ sections: SyllabusSection[] }>(fetch(`/api/repositories/${id}/syllabus`)),
  toggleSyllabus: (id: string, sectionId: string) =>
    json<{ id: string; completed: boolean }>(
      fetch(`/api/repositories/${id}/syllabus/${sectionId}/toggle`, { method: "POST" }),
    ),
  summarizeRepo: (id: string) =>
    json<{ summary: string; cached: boolean; model: string }>(
      fetch(`/api/repositories/${id}/summarize`, { method: "POST" }),
    ),
  summarizeFile: (id: string, fileId: string) =>
    json<{ summary: string }>(fetch(`/api/repositories/${id}/files/${fileId}/summarize`, { method: "POST" })),
  impact: (id: string, fileId: string) =>
    json<{
      file: FileRecord;
      direct_dependents: FileRecord[];
      indirect_dependents: FileRecord[];
      direct_dependencies: FileRecord[];
      note: string;
    }>(
      fetch(`/api/repositories/${id}/impact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file_id: fileId }),
      }),
    ),
};
