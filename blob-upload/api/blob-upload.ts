import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";

const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB ?? "200");
const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
const ALLOWED_CONTENT_TYPES = [
  "application/zip",
  "application/x-zip-compressed",
  "application/octet-stream",
];

export async function POST(request: Request): Promise<Response> {
  if (!Number.isSafeInteger(MAX_UPLOAD_MB) || MAX_UPLOAD_MB < 1) {
    console.error("MAX_UPLOAD_MB must be a positive integer.");
    return Response.json({ error: "Blob upload is not configured correctly." }, { status: 503 });
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    console.error("BLOB_READ_WRITE_TOKEN is not configured for the upload service.");
    return Response.json({ error: "Blob upload is not configured correctly." }, { status: 503 });
  }

  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return Response.json({ error: "Invalid Blob upload request." }, { status: 400 });
  }

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const segments = pathname.split("/");
        if (
          segments.length !== 2 ||
          segments[0] !== "uploads" ||
          segments[1] === "" ||
          segments[1].includes("..") ||
          !segments[1].toLowerCase().endsWith(".zip")
        ) {
          throw new Error("Only repository ZIP uploads are accepted.");
        }
        return {
          allowedContentTypes: ALLOWED_CONTENT_TYPES,
          maximumSizeInBytes: MAX_UPLOAD_BYTES,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ purpose: "repository-archive" }),
        };
      },
      onUploadCompleted: async ({ blob }) => {
        console.info("Private repository ZIP upload completed", { pathname: blob.pathname });
      },
    });
    return Response.json(result);
  } catch {
    console.error("Could not issue or verify a repository Blob upload token.");
    return Response.json({ error: "Could not authorize this repository ZIP upload." }, { status: 400 });
  }
}
