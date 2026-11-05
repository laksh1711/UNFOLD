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

export const api = {
  health: () =>
    json<{ gemma_configured: boolean; model: string; max_upload_mb: number }>(fetch(apiUrl("/api/health"))),
  listRepos: () => json<Repository[]>(fetch(apiUrl("/api/repositories"))),
  getRepo: (id: string) => json<Repository>(fetch(apiUrl(`/api/repositories/${id}`))),
  deleteRepo: (id: string) =>
    json<{ ok: boolean }>(fetch(apiUrl(`/api/repositories/${id}`), { method: "DELETE" })),
  reanalyze: (id: string) =>
    json<Repository>(fetch(apiUrl(`/api/repositories/${id}/analyze`), { method: "POST" })),
  upload: async (file: File, onProgress?: (pct: number) => void) => {
    if (BLOB_UPLOAD_URL) {
      const blob = await uploadBlob(`uploads/${crypto.randomUUID()}.zip`, file, {
        access: "private",
        contentType: "application/zip",
        handleUploadUrl: BLOB_UPLOAD_URL,
        multipart: true,
        onUploadProgress: ({ percentage }) => onProgress?.(Math.round(percentage)),
      });
      return json<Repository>(
        fetch(apiUrl("/api/repositories/upload/blob"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pathname: blob.pathname, filename: file.name }),
        }),
      );
    }

    return new Promise<Repository>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", apiUrl("/api/repositories/upload"));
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
  loadSample: () => json<Repository>(fetch(apiUrl("/api/repositories/sample"), { method: "POST" })),
  importGithub: (url: string) =>
    json<Repository>(
      fetch(apiUrl("/api/repositories/import-github"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      }),
    ),
  analysis: (id: string) => json<AnalysisOverview>(fetch(apiUrl(`/api/repositories/${id}/analysis`))),
  graph: (id: string, mode: "files" | "overview" = "files") =>
    json<GraphPayload>(fetch(apiUrl(`/api/repositories/${id}/graph?mode=${mode}`))),
  files: (id: string) =>
    json<{ tree: TreeNode; files: FileRecord[] }>(fetch(apiUrl(`/api/repositories/${id}/files`))),
  file: (id: string, fileId: string) =>
    json<FileRecord>(fetch(apiUrl(`/api/repositories/${id}/files/${fileId}`))),
  syllabus: (id: string) =>
    json<{ sections: SyllabusSection[] }>(fetch(apiUrl(`/api/repositories/${id}/syllabus`))),
  toggleSyllabus: (id: string, sectionId: string) =>
    json<{ id: string; completed: boolean }>(
      fetch(apiUrl(`/api/repositories/${id}/syllabus/${sectionId}/toggle`), { method: "POST" }),
    ),
  summarizeRepo: (id: string) =>
    json<{ summary: string; cached: boolean; model: string }>(
      fetch(apiUrl(`/api/repositories/${id}/summarize`), { method: "POST" }),
    ),
  summarizeFile: (id: string, fileId: string) =>
    json<{ summary: string }>(fetch(apiUrl(`/api/repositories/${id}/files/${fileId}/summarize`), { method: "POST" })),
  impact: (id: string, fileId: string) =>
    json<{
      file: FileRecord;
      direct_dependents: FileRecord[];
      indirect_dependents: FileRecord[];
      direct_dependencies: FileRecord[];
      note: string;
    }>(
      fetch(apiUrl(`/api/repositories/${id}/impact`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file_id: fileId }),
      }),
    ),
};
