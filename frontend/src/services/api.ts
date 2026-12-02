import { upload as uploadBlob } from "@vercel/blob/client";
import type {
  AnalysisOverview,
  FileRecord,
  GraphPayload,
  Repository,
  SyllabusSection,
  TreeNode,
} from "../types";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");
const BLOB_UPLOAD_URL = import.meta.env.VITE_BLOB_UPLOAD_URL ?? "";

export const apiUrl = (path: string) => `${API_BASE_URL}${path}`;

export type Account = { name: string; provider: "google" | "github" };
export type GitHubRepo = { id: number; full_name: string; private: boolean; language: string | null; html_url: string };
function fetchApi(url: string, init?: RequestInit) {
  return fetch(url, { credentials: "include", ...init });
}

const json = async <T>(response: Response | Promise<Response>): Promise<T> => {
  let resolved: Response;
  try {
    resolved = await response;
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        "Cannot reach the Unfold backend. Check that it is running and that VITE_API_BASE_URL is configured correctly.",
      );
    }
    throw error;
  }
  if (!resolved.ok) {
    const responseText = await resolved.text();
    let body: { detail?: unknown; message?: unknown } = {};
    try {
      body = JSON.parse(responseText) as typeof body;
    } catch {
      body = {};
    }
    const detail = body.detail ?? body.message;
    const fallback =
      resolved.status >= 500
        ? "The server could not complete the request. Please try again."
        : resolved.statusText || "Request failed.";
    const message =
      typeof detail === "string"
        ? detail
        : detail !== undefined
          ? JSON.stringify(detail)
          : fallback;
    throw new Error(message || fallback);
  }
  return resolved.json() as Promise<T>;
};

function workspaceHeaders(signedIn: boolean): Record<string, string> {
  return signedIn ? { "X-Unfold-Workspace": "account" } : {};
}

export const api = {
  session: () => json<{ user: Account | null }>(fetchApi(apiUrl("/api/auth/session"))),
  logout: async () => {
    const response = await fetchApi(apiUrl("/api/auth/logout"), { method: "POST" });
    if (!response.ok) throw new Error("Could not sign out. Please try again.");
  },
  githubRepos: (kind: "owned" | "starred", page: number, signal: AbortSignal) =>
    json<{ items: GitHubRepo[]; next: number | null }>(fetchApi(apiUrl(`/api/auth/github/repositories?kind=${kind}&page=${page}`), { signal })),
  health: () =>
    json<{ gemma_configured: boolean; model: string; max_upload_mb: number }>(fetchApi(apiUrl("/api/health"))),
  saveRepo: (id: string) => json<{ saved: boolean }>(fetchApi(apiUrl(`/api/repositories/${id}/saved`), { method: "PUT" })),
  listRepos: () => json<Repository[]>(fetchApi(apiUrl("/api/repositories"))),
  getRepo: (id: string) => json<Repository>(fetchApi(apiUrl(`/api/repositories/${id}`))),
  deleteRepo: (id: string) =>
    json<{ ok: boolean }>(fetchApi(apiUrl(`/api/repositories/${id}`), { method: "DELETE" })),
  reanalyze: (id: string) =>
    json<Repository>(fetchApi(apiUrl(`/api/repositories/${id}/analyze`), { method: "POST" })),
  upload: async (file: File, onProgress?: (pct: number) => void, signedIn = false) => {
    if (BLOB_UPLOAD_URL) {
      const blob = await uploadBlob(`uploads/${crypto.randomUUID()}.zip`, file, {
        access: "private",
        contentType: "application/zip",
        handleUploadUrl: BLOB_UPLOAD_URL,
        multipart: true,
        onUploadProgress: ({ percentage }) => onProgress?.(Math.round(percentage)),
      });
      return json<Repository>(
        fetchApi(apiUrl("/api/repositories/upload/blob"), {
          method: "POST",
          headers: { "Content-Type": "application/json", ...workspaceHeaders(signedIn) },
          body: JSON.stringify({ pathname: blob.pathname, filename: file.name }),
        }),
      );
    }

    return new Promise<Repository>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", apiUrl("/api/repositories/upload"));
      if (signedIn) xhr.setRequestHeader("X-Unfold-Workspace", "account");
      xhr.withCredentials = true;
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
      };
      xhr.onload = () => {
        try {
          const body = JSON.parse(xhr.responseText);
          if (xhr.status >= 400) {
            reject(new Error(typeof body.detail === "string" ? body.detail : "Upload failed"));
          }
          else resolve(body);
        } catch {
          reject(new Error(xhr.status === 413 ? "Upload exceeds the configured backend limit." : "Upload failed"));
        }
      };
      xhr.onerror = () => reject(new Error("Upload failed"));
      const data = new FormData();
      data.append("file", file);
      xhr.send(data);
    });
  },
  loadSample: (signedIn = false) => json<Repository>(fetchApi(apiUrl("/api/repositories/sample"), { method: "POST", headers: workspaceHeaders(signedIn) })),
  importGithub: (url: string, signedIn = false) =>
    json<Repository>(
      fetchApi(apiUrl("/api/repositories/import-github"), {
        method: "POST",
        headers: { "Content-Type": "application/json", ...workspaceHeaders(signedIn) },
        body: JSON.stringify({ url }),
      }),
    ),
  analysis: (id: string) => json<AnalysisOverview>(fetchApi(apiUrl(`/api/repositories/${id}/analysis`))),
  packages: (id: string) => json<Record<string, number>>(fetchApi(apiUrl(`/api/repositories/${id}/packages`))),
  graph: (id: string, mode: "files" | "overview" | "symbols" = "files") =>
    json<GraphPayload>(fetchApi(apiUrl(`/api/repositories/${id}/graph?mode=${mode}`))),
  files: (id: string) =>
    json<{ tree: TreeNode; files: FileRecord[] }>(fetchApi(apiUrl(`/api/repositories/${id}/files`))),
  file: (id: string, fileId: string) =>
    json<FileRecord>(fetchApi(apiUrl(`/api/repositories/${id}/files/${fileId}`))),
  syllabus: (id: string) =>
    json<{ sections: SyllabusSection[] }>(fetchApi(apiUrl(`/api/repositories/${id}/syllabus`))),
  toggleSyllabus: (id: string, sectionId: string) =>
    json<{ id: string; completed: boolean }>(
      fetchApi(apiUrl(`/api/repositories/${id}/syllabus/${sectionId}/toggle`), { method: "POST" }),
    ),
  summarizeRepo: async (id: string, onText: (text: string) => void) => {
    const response = await fetchApi(apiUrl(`/api/repositories/${id}/summarize?stream=true`), { method: "POST" });
    if (!response.ok) await json(response);
    if (!response.body) throw new Error("Summary stream unavailable.");
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    let summary = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) throw new Error("Summary stream ended early. Please retry.");
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const event = JSON.parse(line);
          if (event.error) throw new Error(event.error);
          if (event.done) return;
          summary += event.text;
          onText(summary);
        }
      }
    } finally {
      await reader.cancel();
    }
  },
  summarizeFile: (id: string, fileId: string) =>
    json<{ summary: string }>(fetchApi(apiUrl(`/api/repositories/${id}/files/${fileId}/summarize`), { method: "POST" })),
  impact: (id: string, fileId: string) =>
    json<{
      file: FileRecord;
      direct_dependents: FileRecord[];
      indirect_dependents: FileRecord[];
      direct_dependencies: FileRecord[];
      note: string;
    }>(
      fetchApi(apiUrl(`/api/repositories/${id}/impact`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file_id: fileId }),
      }),
    ),
};
